"""METAR and TAF of the airports flown, from the NOAA Aviation Weather Center (public data), written to weather.json.
The NOAA service cannot be read by a web page, so GitHub reads it on a schedule and the app reads this copy."""
import json, sys, time, urllib.request
IDS = ("DAAG DAOO DABC DABB DAUH DAFH DAUO DAUA DAAS DAAE DAUK DAUZ DAUE DAUG DAUL DAOR DAOF DAAT DAUT DATM DAAY DAAJ DAUI "
       "DAON DAUU DAAP DABT DAAV DAOY DABS DAOB DAUB DAOV DAOI DAEF DAEK DAEN LFMT LFBO LFML LFLL LFPO LFPG LEAL LEMD DTTA").split()
def get(ids):
    u = "https://aviationweather.gov/api/data/metar?format=json&taf=true&ids=" + ",".join(ids)
    for n in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "DAL-CCO crew control (github.com/chinouneredouane/DAL-CCO)"}), timeout=30) as r:
                return json.loads(r.read() or b"[]")
        except Exception as e: print("retry", n, e, file=sys.stderr); time.sleep(5 * (n + 1))
    return []
rec = [x for i in range(0, len(IDS), 15) for x in get(IDS[i:i + 15])]
out = {"at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "m": {}, "t": {}, "p": {}}
for x in rec:
    k = x["icaoId"]
    if x.get("rawOb"): out["m"][k] = " ".join(x["rawOb"].split())
    if x.get("rawTaf"): out["t"][k] = " ".join(x["rawTaf"].split())
    out["p"][k] = [round(x["lat"], 3), round(x["lon"], 3)]
print(len(out["m"]), "METAR,", len(out["t"]), "TAF")
if len(out["m"]) < 8: sys.exit("too few reports: the previous file is kept")
json.dump(out, open("weather.json", "w"), separators=(",", ":"))
