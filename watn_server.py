"""WATN relay server. Passes messages between pilots and controllers."""
import asyncio, json, os, re, urllib.parse, urllib.request
from websockets.datastructures import Headers
from websockets.http11 import Response
from websockets.asyncio.server import serve, broadcast

clients = {}  # websocket -> info
atis = {}  # airport code -> ATIS, removed when its controller leaves


def roster():
    return json.dumps({"type": "controllers", "list": [
        {k: c[k] for k in ("callsign", "freq", "facility")}
        for c in clients.values() if c["role"] == "atc"]})


def note(text):
    return json.dumps({"type": "server", "text": text})


async def handler(ws):
    try:
        hello = json.loads(await ws.recv())
        call = str(hello["callsign"]).upper()[:12]
        if not call or any(c["callsign"] == call for c in clients.values()):
            await ws.send(note("That callsign is empty or already in use."))
            return
        me = {"callsign": call, "role": hello.get("role", "pilot"), "freqs": []}
        if me["role"] == "atc":
            me.update(freq=round(float(hello["freq"]), 3), facility=str(hello.get("facility", "Center")))
            me["freqs"] = [me["freq"]]
        me.update({k: hello.get(k) for k in ("aircraft", "selcal", "plan", "airline")})
        clients[ws] = me
        await ws.send(note("Welcome to WATN."))
        broadcast(clients, roster())
        async for raw in ws:
            if isinstance(raw, bytes):  # voice: pass to everyone on the talker's frequency
                if me["freqs"]:
                    broadcast([w for w, c in clients.items() if w is not ws and me["freqs"][0] in c["freqs"]],
                              call.encode("ascii", "replace")[:12].ljust(12) + raw)
                continue
            m = json.loads(raw)
            if m["type"] == "position":
                me.update(pos=m.get("pos"), modec=m.get("modec"), ident=m.get("ident"),
                          squawk=str(m.get("squawk") or "")[:4])
                me["freqs"] = [round(float(f), 3) for f in m["freqs"]]
            elif m["type"] == "atis" and me["role"] == "atc":
                icao = str(m["icao"]).upper()
                text = str(m.get("text", "")).strip()[:600]
                letter = str(m.get("letter", "A")).upper()[:1]
                if not re.fullmatch("[A-Z0-9]{4}", icao):
                    await ws.send(note("An ATIS needs a 4-letter airport code."))
                elif icao in atis and atis[icao]["by"] != call:
                    await ws.send(note(f"{atis[icao]['by']} already runs the {icao} ATIS."))
                elif text:
                    atis[icao] = {"icao": icao, "letter": letter, "text": text, "by": call}
                    await ws.send(note(f"{icao} ATIS {letter} published."))
                elif atis.pop(icao, None):
                    await ws.send(note(f"{icao} ATIS removed."))
            elif m["type"] == "plan":
                me["plan"] = m["plan"]
            elif m["type"] == "chat":
                to, freq = m.get("to"), round(float(m.get("freq", 0)), 3)
                out = json.dumps({"type": "chat", "from": call, "to": to, "freq": freq,
                                  "text": str(m["text"])[:500]})
                targets = [w for w, c in clients.items() if w is not ws and
                           (c["callsign"] == to if to else freq in c["freqs"])]
                broadcast(targets, out)
                if to and not targets:
                    await ws.send(note(f"{to} is not online."))
    except (ValueError, KeyError, TypeError):
        await ws.close(1003, "Bad message")
    finally:
        gone = clients.pop(ws, None)
        if gone:
            for icao in [k for k, a in atis.items() if a["by"] == gone["callsign"]]:
                del atis[icao]
            broadcast(clients, roster())


async def traffic():
    """Send every pilot's latest data to the radar pages once a second."""
    keys = ("callsign", "aircraft", "selcal", "plan", "freqs", "pos", "modec", "ident", "aircraft", "airline", "squawk")
    while True:
        out = json.dumps({"type": "traffic", "atis": list(atis.values()), "list": [
            {k: c.get(k) for k in keys} for c in clients.values() if c["role"] == "pilot"]})
        broadcast([w for w, c in clients.items() if c["role"] in ("radar", "atc", "pilot")], out)
        await asyncio.sleep(0.25)


HERE = os.path.dirname(os.path.abspath(__file__))
PAGES = {"/": "scope.html", "/scope.html": "scope.html", "/radar.html": "radar.html", "/atc.html": "atc.html"}


def reply(status, reason, body, kind="text/plain"):
    headers = Headers([("Content-Type", kind + "; charset=utf-8"),
                       ("Content-Length", str(len(body))), ("Connection", "close")])
    return Response(status, reason, headers, body)


def get_metar(code):
    url = "https://aviationweather.gov/api/data/metar?ids=" + code
    req = urllib.request.Request(url, headers={"User-Agent": "WATN"})
    with urllib.request.urlopen(req, timeout=10) as r:
        return r.read().strip()


async def web(connection, request):
    """Answer ordinary browser visits. Returning None carries on as a WebSocket."""
    if request.headers.get("Upgrade", "").lower() == "websocket":
        return None
    url = urllib.parse.urlsplit(request.path)
    if url.path == "/metar":
        code = urllib.parse.parse_qs(url.query).get("ids", [""])[0].upper()
        if not re.fullmatch("[A-Z0-9]{4}", code):
            return reply(400, "Bad Request", b"Bad airport code")
        try:
            return reply(200, "OK", await asyncio.to_thread(get_metar, code))
        except OSError:
            return reply(502, "Bad Gateway", b"Weather service unavailable")
    name = PAGES.get(url.path)
    if name and os.path.isfile(os.path.join(HERE, name)):
        with open(os.path.join(HERE, name), "rb") as f:
            return reply(200, "OK", f.read(), "text/html")
    return reply(404, "Not Found", b"Page not found")


async def main():
    port = int(os.environ.get("PORT", 8765))  # Render sets PORT
    async with serve(handler, "0.0.0.0", port, process_request=web):
        print(f"WATN server running on port {port}", flush=True)
        await traffic()


asyncio.run(main())
