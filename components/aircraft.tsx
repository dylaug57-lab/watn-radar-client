export interface Aircraft {
  id: string; callsign: string; pilotName: string; pilotId: string;
  airline: string; aircraftType: string; registration: string; status: string;
  departure: string; destination: string; alternate: string; eta: string;
  latitude: number; longitude: number; groundspeed: number; altitude: number;
  heading: number; squawk: string; com1: string; route: string;
}

function flight(id: string, callsign: string, airline: string, aircraftType: string,
  departure: string, destination: string, latitude: number, longitude: number,
  eta: string, groundspeed = 420, altitude = 30000): Aircraft {
  return {
    id, callsign, airline, aircraftType, departure, destination, latitude, longitude,
    eta, groundspeed, altitude, pilotName: "Demo Pilot", pilotId: `100000${id}`,
    registration: "DEMO", status: "Cruising", alternate: "EGGP", heading: 0,
    squawk: `220${id}`, com1: "127.805", route: `${departure} DCT ${destination}`,
  };
}

export const aircraftData: Aircraft[] = [
  { ...flight("1", "DHK123", "DHL Air (UK)", "B763", "EGSS", "EFHK", 53.2, -1.2, "23:47z", 505, 38964),
    pilotName: "Joshua Baxter", pilotId: "1666747", registration: "G-DHKK", alternate: "EFTP" },
  flight("2", "BAW123", "British Airways", "A320", "EGLL", "EGCC", 51.9, -0.8, "22:35z"),
  flight("3", "EZY456", "easyJet", "A319", "EGCC", "EGKK", 53.0, -1.9, "22:55z", 390, 28000),
  flight("4", "RYR22", "Ryanair", "B738", "EGSS", "EGCC", 52.6, -1.0, "22:50z"),
  flight("5", "BAW45", "British Airways", "A320", "EGCC", "EGLL", 52.4, -1.3, "23:05z"),
  flight("6", "EZY88", "easyJet", "A320", "EGKK", "EGCC", 52.2, -1.4, "23:10z"),
  flight("7", "FIN1332", "Finnair", "A321", "EGLL", "EFHK", 54.5, 8.0, "23:55z", 460, 36000),
  flight("8", "BAW7", "British Airways", "A319", "EGCC", "EGSS", 52.7, -0.9, "22:45z"),
];