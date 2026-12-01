"""Independent reference values for src/lib/sun.ts, from PyEphem (VSOP87 + IAU models).
Run: python3 -m venv .venv && .venv/bin/pip install ephem && .venv/bin/python scripts/sun_fixtures.py
"""
import json, math
import ephem

LAT, LON = "37.8216", "-121.9999"
out = []
for day in ["2026/12/1", "2026/6/21", "2026/3/20", "2026/9/23"]:
    obs = ephem.Observer(); obs.lat, obs.lon, obs.elevation = LAT, LON, 0
    obs.date = ephem.Date(day + " 08:00")  # 00:00 Pacific-ish, start of the local day
    sun = ephem.Sun()
    rise = obs.next_rising(sun); noon = obs.next_transit(sun); setting = obs.next_setting(sun)
    for label, d in [("sunrise", rise), ("noon", noon), ("1h before sunset", ephem.Date(setting - ephem.hour)), ("10am", None)]:
        if d is None:
            continue
        obs.date = d; sun.compute(obs)
        out.append({"label": f"{day} {label}", "iso": d.datetime().isoformat() + "Z",
                    "elevation": round(math.degrees(sun.alt), 4), "azimuth": round(math.degrees(sun.az), 4)})
print(json.dumps(out, indent=2))
