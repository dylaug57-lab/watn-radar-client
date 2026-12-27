"""WATN Pilot Client for Microsoft Flight Simulator (Windows)."""
import ctypes, json, os, re, sys, queue, threading, time, webbrowser, datetime
import urllib.error, urllib.parse, urllib.request
import tkinter as tk
from tkinter import ttk, messagebox, simpledialog
from websockets.sync.client import connect

try:
    from SimConnect import SimConnect, AircraftRequests
except ImportError:
    SimConnect = None

CFG = os.path.join(os.path.expanduser("~"), ".watn_pilot.json")
BG, PANEL, FG, CYAN, YELLOW, ACCENT = "#0b1a3a", "#061027", "#dbe6ff", "#6fb4ff", "#e8e840", "#1f4fb0"
BTN = "#132a5c"
UI, MONO = ("Bahnschrift", 9), ("Consolas", 10)


def read_simbrief(data):
    """Pick out the fields the WATN Scope and radar show."""
    general, aircraft = data.get("general") or {}, data.get("aircraft") or {}
    plan = {"departure": (data.get("origin") or {}).get("icao_code"),
            "arrival": (data.get("destination") or {}).get("icao_code"),
            "aircraft": aircraft.get("icaocode") or aircraft.get("icao_code"),
            "altitude": general.get("initial_altitude"),
            "route": general.get("route")}
    if not (plan["departure"] and plan["arrival"]):
        raise ValueError("SimBrief sent no flight plan")
    return {k: str(v) for k, v in plan.items() if v}


class App:
    def __init__(self, root):
        self.root, self.q, self.ws = root, queue.Queue(), None
        self.cfg = {"server": "ws://localhost:8765", "website": "", "callsign": "N925RC",
                    "name": "", "plan": {},
                    "simbrief": "", "aircraft": "", "selcal": ""}
        try:
            with open(CFG) as f:
                self.cfg.update(json.load(f))
        except (OSError, ValueError):
            pass
        self.sim = {"com1": 122.800, "com2": 121.500}
        self.sim_ok = False
        self.mode_c = False
        self.ident_until = 0
        self.traffic = self.voice = None
        self.capturing = False
        self.want = self.welcomed = False  # for reconnecting after a dropped connection
        self.tries, self.retry = 0, None
        self.build()
        threading.Thread(target=self.sim_loop, daemon=True).start()
        self.start_traffic()
        self.start_voice()
        self.tick()
        self.log("Set your server address in Settings, then press Connect.")

    def button(self, parent, text, cmd, width=10, bg=BTN, fg=FG):
        b = tk.Button(parent, text=text, command=cmd, width=width, bg=bg, fg=fg, font=UI,
                      activebackground=ACCENT, activeforeground="white", relief="solid", bd=1)
        b.pack(side="left", padx=3)
        return b

    def build(self):
        r = self.root
        r.title("WATN Pilot Client")
        folder = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
        try:
            r.iconbitmap(default=os.path.join(folder, "logo.ico"))
        except tk.TclError:
            pass  # no logo file, keep the standard icon
        r.geometry("740x290")
        r.minsize(700, 260)
        r.configure(bg=BG)
        for option, value in (("*Font", UI), ("*Background", BG), ("*Foreground", FG),
                              ("*Button.background", BTN), ("*Entry.background", PANEL),
                              ("*Entry.insertBackground", FG)):
            r.option_add(option, value)
        self.title_bar()
        top = tk.Frame(r, bg=BG)
        top.pack(fill="x", padx=4, pady=5)
        self.b_conn = self.button(top, "Connect", self.toggle_connect, bg=ACCENT)
        self.b_modec = self.button(top, "Standby", self.toggle_modec)
        self.button(top, "Ident", self.ident)
        self.button(top, "Flight Plan", self.flight_plan)
        self.button(top, "Settings", self.settings)
        self.button(top, "X", self.close, width=2, bg="black", fg="#ff3030")
        self.l_call = tk.Label(top, text=self.cfg["callsign"], bg=BG, fg=FG, font=("Bahnschrift", 13))
        self.l_call.pack(side="left", padx=12)
        self.l_com = tk.Label(top, bg=BG, fg=FG, font=MONO, justify="right")
        self.l_com.pack(side="right", padx=6)

        body = tk.Frame(r, bg=BG)
        body.pack(fill="both", expand=True, padx=6, pady=(0, 20))
        left = tk.Frame(body, bg=BG, width=200)
        left.pack(side="left", fill="y")
        left.pack_propagate(False)
        tk.Label(left, text="Controllers Online:", bg=BG, fg=FG, font=UI).pack()
        st = ttk.Style()
        st.theme_use("clam")
        st.configure("Treeview", background=PANEL, fieldbackground=PANEL, foreground=FG, rowheight=17)
        st.configure("Treeview", font=UI, bordercolor=ACCENT)
        st.configure("TNotebook", background=BG, bordercolor=ACCENT)
        st.configure("TNotebook.Tab", background=BTN, foreground=FG, font=UI)
        st.map("TNotebook.Tab", background=[("selected", ACCENT)])
        self.tree = ttk.Treeview(left, show="tree")
        self.tree.tag_configure("group", foreground=CYAN)
        self.tree.pack(fill="both", expand=True)
        self.tree.bind("<Double-1>", self.pick_controller)

        right = tk.Frame(body, bg=BG)
        right.pack(side="left", fill="both", expand=True, padx=(6, 0))
        nb = ttk.Notebook(right)
        nb.pack(fill="both", expand=True)
        self.text = tk.Text(nb, bg=PANEL, fg=YELLOW, font=MONO, wrap="word", state="disabled", height=6)
        nb.add(self.text, text="Messages")
        self.entry = tk.Entry(right, bg=PANEL, fg="white", insertbackground="white", font=MONO)
        self.entry.pack(fill="x", pady=(4, 0), ipady=3)
        self.entry.bind("<Return>", self.send_chat)
        st.configure("TSizegrip", background=BG)
        ttk.Sizegrip(r).place(relx=1, rely=1, anchor="se")
        try:
            with open(os.path.join(folder, "version.txt")) as f:
                version = f.read().strip()
        except OSError:
            version = "1"
        tk.Label(r, text="V" + version).place(relx=1, rely=1, x=-18, anchor="se")

    def title_bar(self):
        """Our own dark blue title bar, used in place of the white Windows one."""
        if os.name != "nt":
            return
        bar = tk.Frame(self.root, bg=BG)
        bar.pack(fill="x")
        for text, color, cmd in (("\u2715", "#ff3030", self.close), ("\u2014", "white", self.root.iconify)):
            tk.Button(bar, text=text, command=cmd, width=4, bg="black", fg=color, relief="flat", bd=0,
                      activebackground="#222222", activeforeground=color).pack(side="right", padx=(1, 0))
        title = tk.Label(bar, text="WATN Pilot Client", bg=BG, fg=FG, anchor="w", padx=8, pady=4)
        title.pack(side="left", fill="x", expand=True)

        def grab(e):
            self.offset = e.x_root - self.root.winfo_x(), e.y_root - self.root.winfo_y()

        def drag(e):
            self.root.geometry(f"+{e.x_root - self.offset[0]}+{e.y_root - self.offset[1]}")

        for w in (bar, title):
            w.bind("<Button-1>", grab)
            w.bind("<B1-Motion>", drag)
        self.root.bind("<Map>", lambda e: e.widget is self.root and self.root.after(10, self.hide_frame), add="+")

    def hide_frame(self):
        """Remove the Windows title bar but keep the taskbar button and minimise."""
        user32 = ctypes.windll.user32
        hwnd = user32.GetParent(self.root.winfo_id())
        style = user32.GetWindowLongW(hwnd, -16)
        style = style & ~(0x00C00000 | 0x00040000) | 0x00080000 | 0x00020000
        user32.SetWindowLongW(hwnd, -16, style)
        user32.SetWindowPos(hwnd, 0, 0, 0, 0, 0, 0x0027)

    def log(self, msg):
        self.text.config(state="normal")
        self.text.insert("end", f"[{datetime.datetime.utcnow():%H:%M:%S}] {msg}\n")
        self.text.config(state="disabled")
        self.text.see("end")

    def start_voice(self):
        if self.voice:
            self.voice.close()
            self.voice = None
        try:
            import voice
            self.vm = voice
            self.voice = voice.Voice(self.send_audio, self.cfg.get("mic", ""), self.cfg.get("speaker", ""))
        except Exception as e:
            self.log(f"Voice is off: {e}")

    def send_audio(self, data):
        try:
            if self.ws:
                self.ws.send(data)
        except Exception:
            pass

    def ptt(self):
        return self.cfg.get("ptt") or ["key", 0xA3]

    def start_traffic(self):
        if SimConnect and self.cfg.get("fsltl") and not self.traffic:
            from traffic import Traffic
            self.traffic = Traffic(self.cfg["fsltl"], lambda m: self.q.put(("log", m)))
            self.traffic.start()

    def sim_loop(self):
        """Read aircraft data from MSFS, retrying until the sim is running."""
        while SimConnect:
            try:
                sm = SimConnect()
                aq = AircraftRequests(sm, _time=100)
                names = {"lat": "PLANE_LATITUDE", "lon": "PLANE_LONGITUDE", "alt": "PLANE_ALTITUDE",
                         "gs": "GROUND_VELOCITY", "hdg": "PLANE_HEADING_DEGREES_TRUE",
                         "pitch": "PLANE_PITCH_DEGREES", "bank": "PLANE_BANK_DEGREES", "ground": "SIM_ON_GROUND",
                         "com1": "COM_ACTIVE_FREQUENCY:1", "com2": "COM_ACTIVE_FREQUENCY:2",
                         "squawk": "TRANSPONDER_CODE:1"}
                while True:
                    data = {k: aq.get(v) for k, v in names.items()}
                    self.q.put(("sim", {k: v for k, v in data.items() if v is not None}))
                    time.sleep(0.2)
            except Exception:
                self.q.put(("nosim", None))
                time.sleep(5)

    def net_loop(self):
        try:
            with connect(self.cfg["server"], open_timeout=8) as ws:
                ws.send(json.dumps({"type": "hello", "role": "pilot",
                                    "callsign": self.cfg["callsign"], "name": self.cfg["name"],
                                    "plan": self.cfg["plan"],
                                    "aircraft": self.cfg["aircraft"], "selcal": self.cfg["selcal"], "airline": self.cfg.get("airline", "")}))
                self.q.put(("open", ws))
                for raw in ws:
                    if isinstance(raw, bytes):
                        who = self.voice.receive(raw) if self.voice else None
                        if who:
                            self.q.put(("log", f"Receiving {who}"))
                    else:
                        self.q.put(("net", json.loads(raw)))
        except Exception as e:
            self.q.put(("log", f"Connection error: {e}"))
        self.q.put(("closed", None))

    def send(self, data):
        if self.ws:
            try:
                self.ws.send(json.dumps(data))
                return True
            except Exception:
                pass
        return False

    def tick(self):
        while not self.q.empty():
            kind, data = self.q.get()
            if kind == "sim":
                if not self.sim_ok:
                    self.log("Connected to Microsoft Flight Simulator.")
                self.sim_ok = True
                self.sim.update(data)
            elif kind == "nosim":
                self.sim_ok = False
            elif kind == "open":
                self.ws = data
                self.b_conn.config(text="Disconnect", state="normal")
                self.log("Connected to WATN.")
            elif kind == "closed":
                self.ws = None
                if self.traffic:
                    self.traffic.latest = []
                self.b_conn.config(text="Connect", state="normal")
                self.tree.delete(*self.tree.get_children())
                self.log("Disconnected.")
                if self.want and self.welcomed and self.tries < 10:
                    self.tries += 1
                    self.log(f"Reconnecting in 5 seconds (try {self.tries} of 10)...")
                    self.b_conn.config(text="Cancel")
                    self.retry = self.root.after(5000, self.start_net)
                else:
                    self.want = False
            elif kind == "log":
                self.log(data)
            elif kind == "plan":
                if data[0] == self.cfg["simbrief"]:
                    self.cfg["plan"] = data[1]
                    self.save()
                    self.log("Flight plan loaded:")
                    self.show_plan()
                    self.send({"type": "plan", "plan": data[1]})
            elif kind == "net":
                self.on_net(data)
        if self.voice:
            on = bool(self.ws) and not self.capturing and self.vm.is_down(self.ptt())
            if on != self.voice.talking:
                self.voice.talk(on)
                self.l_call.config(fg="#ff4040" if on else FG,
                                   text=self.cfg["callsign"] + (" TX" if on else ""))
        com1, com2 = round(self.sim["com1"], 3), round(self.sim["com2"], 3)
        self.l_com.config(text=f"COM1: {com1:.3f}\nCOM2: {com2:.3f}")
        if time.time() - getattr(self, "last_pos", 0) >= 0.25:
            self.last_pos = time.time()
            pos = {k: self.sim[k] for k in ("lat", "lon", "alt", "gs", "hdg", "pitch", "bank", "ground") if k in self.sim}
            self.send({"type": "position", "freqs": [com1, com2], "pos": pos,
                       "squawk": self.squawk(), "modec": self.mode_c, "ident": time.time() < self.ident_until})
        self.root.after(50, self.tick)

    def squawk(self):
        """The sim sends the code as BCD (7000 arrives as 0x7000)."""
        code = self.sim.get("squawk")
        if isinstance(code, str):
            return code  # typed with .squawk
        return None if code is None else f"{int(code):04X}"

    def on_net(self, m):
        if m["type"] == "traffic" and self.traffic:
            self.traffic.latest = [a for a in m["list"] if a["callsign"] != self.cfg["callsign"]]
        elif m["type"] == "controllers":
            self.tree.delete(*self.tree.get_children())
            groups = {}
            for c in m["list"]:
                g = c.get("facility", "Center")
                if g not in groups:
                    groups[g] = self.tree.insert("", "end", text=g, open=True, tags="group")
                self.tree.insert(groups[g], "end", text=f"{c['callsign']} - {c['freq']:.3f}",
                                 values=(c["callsign"],))
        elif m["type"] == "chat":
            where = "PRIVATE" if m.get("to") else f"{m['freq']:.3f}"
            self.log(f"{m['from']} ({where}): {m['text']}")
            self.root.bell()
        elif m["type"] == "server":
            if m["text"] == "Welcome to WATN.":
                self.welcomed, self.tries = True, 0
            self.log(f"SERVER: {m['text']}")

    def send_chat(self, _=None):
        s = self.entry.get().strip()
        if not s:
            return
        p = s.split(maxsplit=2)
        if p[0] in (".com1", ".com2") and len(p) == 2 and not self.sim_ok:
            try:
                self.sim[p[0][1:]] = float(p[1])
            except ValueError:
                self.log("Use a number, for example .com1 128.300")
        elif p[0] == ".squawk" and len(p) == 2 and not self.sim_ok:
            if not re.fullmatch("[0-7]{4}", p[1]):
                self.log("A squawk is 4 digits from 0 to 7, for example .squawk 7000")
                return
            self.sim["squawk"] = p[1]
        elif p[0] == ".web" and self.cfg["website"].startswith("http"):
            webbrowser.open(self.cfg["website"])
        else:
            msg = {"type": "chat", "text": s, "freq": round(self.sim["com1"], 3)}
            if p[0] == ".msg" and len(p) == 3:
                msg.update(to=p[1].upper(), text=p[2])
            if not self.send(msg):
                self.log("Not sent. Press Connect first.")
                return
            self.log(f"{self.cfg['callsign']}: {s}")
        self.entry.delete(0, "end")

    def pick_controller(self, _):
        values = self.tree.item(self.tree.focus(), "values")
        if values:
            self.entry.delete(0, "end")
            self.entry.insert(0, f".msg {values[0]} ")
            self.entry.focus()

    def toggle_connect(self):
        if self.ws or self.retry:
            self.want = False
            if self.retry:
                self.root.after_cancel(self.retry)
                self.retry = None
                self.b_conn.config(text="Connect")
            if self.ws:
                self.ws.close()
        elif self.missing():
            self.settings()
        else:
            self.want, self.welcomed, self.tries = True, False, 0
            self.start_net()

    def start_net(self):
        self.retry = None
        self.b_conn.config(state="disabled")
        threading.Thread(target=self.net_loop, daemon=True).start()

    def toggle_modec(self):
        self.mode_c = not self.mode_c
        self.b_modec.config(text="Mode C" if self.mode_c else "Standby",
                            bg=ACCENT if self.mode_c else BTN)

    def ident(self):
        self.ident_until = time.time() + 10
        self.log("Ident sent." if self.ws else "Not connected.")

    def save(self):
        with open(CFG, "w") as f:
            json.dump(self.cfg, f)

    def fetch_plan(self):
        """Get the latest SimBrief flight plan for the saved ID or username."""
        user = self.cfg["simbrief"]
        self.log("Getting your flight plan from SimBrief...")

        def work():
            try:
                key = "userid" if user.isdigit() else "username"
                url = ("https://www.simbrief.com/api/xml.fetcher.php?"
                       + urllib.parse.urlencode({key: user, "json": "v2"}))
                req = urllib.request.Request(url, headers={"User-Agent": "WATNPilot"})
                with urllib.request.urlopen(req, timeout=15) as r:
                    self.q.put(("plan", (user, read_simbrief(json.load(r)))))
            except urllib.error.HTTPError as e:
                why = ("check your SimBrief ID and that you have generated a flight plan"
                       if e.code == 400 else str(e))
                self.q.put(("log", f"Could not get your flight plan: {why}"))
            except Exception as e:
                self.q.put(("log", f"Could not get your flight plan: {e}"))

        threading.Thread(target=work, daemon=True).start()

    def show_plan(self):
        for k, v in self.cfg["plan"].items():
            self.log(f"  {k.title()}: {v}")

    def flight_plan(self):
        user = simpledialog.askstring("SimBrief", "Enter your SimBrief Pilot ID or username:",
                                      initialvalue=self.cfg["simbrief"], parent=self.root)
        if user and user.strip():
            user = user.strip()
            if user != self.cfg["simbrief"]:
                self.cfg.update(simbrief=user, plan={})
                self.save()
                self.send({"type": "plan", "plan": {}})
            self.fetch_plan()

    def missing(self):
        return not all(self.cfg.get(k) for k in ("callsign", "aircraft", "selcal"))

    def settings(self):
        if self.ws:
            messagebox.showinfo("Settings", "Disconnect before changing settings.")
            return
        win = tk.Toplevel(self.root, bg=BG)
        win.title("Settings")
        win.grab_set()
        fields = (("callsign", "Callsign *"), ("aircraft", "Aircraft type *"),
                  ("selcal", "SELCAL * (AB-CD)"), ("name", "Your name"),
                  ("airline", "Airline code, e.g. EZY"), ("fsltl", "FSLTL folder"),
                  ("website", "Website URL"), ("server", "Server address"))
        boxes = {}
        for i, (key, label) in enumerate(fields):
            tk.Label(win, text=label, bg=BG, fg=FG).grid(row=i, column=0, sticky="w", padx=8, pady=3)
            boxes[key] = tk.Entry(win, width=36)
            boxes[key].insert(0, self.cfg.get(key, ""))
            boxes[key].grid(row=i, column=1, padx=8)

        row = len(fields)
        combos, chosen = {}, [self.ptt()]
        if self.voice:
            for key, label, kind in (("mic", "Microphone", "input"), ("speaker", "Speaker", "output")):
                tk.Label(win, text=label, bg=BG, fg=FG).grid(row=row, column=0, sticky="w", padx=8, pady=3)
                combos[key] = ttk.Combobox(win, width=33, state="readonly", values=list(self.vm.devices(kind)))
                combos[key].set(self.cfg.get(key, ""))
                combos[key].grid(row=row, column=1, padx=8)
                row += 1

            def capture(left=100):
                if not win.winfo_exists():
                    self.capturing = False
                    return
                found = self.vm.pressed()
                new = [p for p in found if p not in held]
                if new or left == 0:
                    chosen[0] = new[0] if new else chosen[0]
                    self.capturing = False
                    b_ptt.config(text=self.vm.describe(chosen[0]))
                else:
                    win.after(50, capture, left - 1)

            held = []

            def start_capture():
                if self.capturing:
                    return
                self.capturing = True
                b_ptt.config(text="Press a key or button...")

                def begin():
                    held[:] = self.vm.pressed()  # ignore switches that are already on
                    capture()

                win.after(300, begin)

            tk.Label(win, text="Push to talk", bg=BG, fg=FG).grid(row=row, column=0, sticky="w", padx=8)
            b_ptt = tk.Button(win, text=self.vm.describe(chosen[0]), width=30, command=start_capture)
            b_ptt.grid(row=row, column=1, padx=8, pady=3)
            row += 1

        def ok():
            v = {k: e.get().strip() for k, e in boxes.items()}
            v["callsign"] = v["callsign"].upper()
            v["aircraft"] = v["aircraft"].upper()
            code = v["selcal"].upper().replace("-", "")
            if not v["callsign"] or not v["aircraft"]:
                messagebox.showerror("Settings", "Enter a callsign and aircraft type.", parent=win)
                return
            if not (re.fullmatch("[A-HJ-MP-Z1-9]{4}", code) and len(set(code)) == 4):
                messagebox.showerror("Settings", "SELCAL needs 4 different characters, like AB-CD. "
                                     "I, N, O and 0 are not used.", parent=win)
                return
            v["selcal"] = f"{code[:2]}-{code[2:]}"
            self.capturing = False
            v.update({k: c.get() for k, c in combos.items()}, ptt=chosen[0])
            self.cfg.update(v)
            self.l_call.config(text=v["callsign"])
            self.save()
            win.destroy()
            self.start_traffic()
            self.start_voice()

        tk.Button(win, text="Save", command=ok).grid(row=row, column=1, sticky="e", padx=8, pady=8)

    def close(self):
        if self.ws:
            self.ws.close()
        self.root.destroy()


if __name__ == "__main__":
    root = tk.Tk()
    App(root)
    root.mainloop()
