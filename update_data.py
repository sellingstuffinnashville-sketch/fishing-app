#!/usr/bin/env python3
"""
Fishing App data builder - Linton Park, Lake Barkley (CT) and Rhine, GA, Ocmulgee River (ET).

One run refreshes BOTH locations into site/data.json and site/data.js.

Fetches live data, computes the 3-day forecast profile (weather, solunar,
Comfortability and Fishability) and writes site/data.json and site/data.js
(window.FISHING_DATA snapshot so the page loads instantly, even offline).

Run:  /workspace/fishing-app/.venv/bin/python /workspace/fishing-app/update_data.py
Needs: astronomy-engine (pip). Standard library otherwise.

The scoring / solunar / weather logic lives in fishing_core.js, which is shared
verbatim with the browser Refresh button, so both always use the same formulas.
"""
import datetime as dt
import json
import math
import os
import re
import subprocess
import sys
import urllib.request
import html as htmlmod
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.join(HERE, "site")
CT = ZoneInfo("America/Chicago")
UTC = dt.timezone.utc

LAT = 36.6875625   # Google Maps plus code M3QQ+2Q, Linton Park / Linton Public Use Area
LON = -87.9105625
ELEV_M = 119

CWMS = "https://cwms-data.usace.army.mil/cwms-data/timeseries?office=LRN&unit=EN&name="
TS_POOL = "BAHK2-BARKLEY.Elev-Pool.Inst.1Hour.0.man-rev"
TS_OUT = "BAHK2-BARKLEY.Flow.Ave.1Hour.1Hour.man-rev"
TS_IN = "BAHK2-BARKLEY.Flow-In.Ave.1Hour.1Hour.man-rev"
TS_TAIL = "BAHK2-BARKLEY.Elev-Tail.Inst.1Hour.0.man-rev"
TS_DOVER_ELEV = "DOVT1-CumberlandR-DoverTN.Elev.Inst.30Minutes.0.dcp-rev"
TS_DOVER_TEMP = "DOVT1-CumberlandR-DoverTN.Temp-Water.Inst.30Minutes.0.dcp-rev"
EKL_URL = "https://www.explorekentuckylake.com/lake-levels/"
REPORTS_URL = "https://www.explorekentuckylake.com/fishing/reports/"

UA = {"User-Agent": "Mozilla/5.0 (FishingApp data updater)"}


def get(url, accept=None, timeout=60):
    h = dict(UA)
    if accept:
        h["Accept"] = accept
    req = urllib.request.Request(url, headers=h)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8", "replace")


def get_json(url, accept=None):
    return json.loads(get(url, accept))


def iso_ct(ms):
    return dt.datetime.fromtimestamp(ms / 1000, CT).isoformat(timespec="minutes")


def cwms_series(name, days=9):
    begin = (dt.datetime.now(UTC) - dt.timedelta(days=days)).strftime("%Y-%m-%dT%H:%M:%SZ")
    d = get_json(CWMS + urllib.request.quote(name) + "&begin=" + begin, "application/json;version=2")
    vals = [[v[0], v[1]] for v in d.get("values", []) if v[1] is not None]
    return {"name": name, "units": d.get("units"), "values": vals}


def value_at_or_before(series, target_ms):
    best = None
    for t, v in series:
        if t <= target_ms:
            best = (t, v)
        else:
            break
    return best


def trend_word(change, steady=0.10):
    if change is None:
        return "Unknown"
    if change > steady:
        return "Rising"
    if change < -steady:
        return "Falling"
    return "Steady"


def haversine_mi(a, b, c, d):
    R = 3958.8
    p1, p2 = math.radians(a), math.radians(c)
    dp = p2 - p1
    dl = math.radians(d - b)
    return 2 * R * math.asin(math.sqrt(math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2))


def text_of(fragment):
    t = htmlmod.unescape(re.sub(r"<[^>]+>", " | ", fragment))
    t = re.sub(r"\s+", " ", t)
    t = re.sub(r"(\|\s*)+", "| ", t)
    return t


def parse_ekl(page):
    """Parse the Lake Barkley panel on Explore Kentucky Lake's Lake Levels page (TVA data)."""
    out = {}
    i = page.find('ekl-lake-conditions__conditions-lake">Lake Barkley')
    if i < 0:
        raise ValueError("Lake Barkley panel not found")
    seg = page[i:i + 12000]
    txt = text_of(seg)
    m = re.search(r"Lake Barkley \| ([\d.]+)", txt)
    if m:
        out["pool_ft"] = float(m.group(1))
    m = re.search(r"Lake Barkley \| [\d.]+\S* \| ([^\|]+) \| ([\d.]+)\S* past 24 hrs", txt)
    if m:
        ch = float(m.group(2))
        arrow = m.group(1).strip()
        out["change_24h_ft"] = -ch if "▼" in arrow else (ch if "▲" in arrow else 0.0)
    m = re.search(r"past 24 hrs \| ([\d.]+)\S* \| ([^\|]+) \| ([\d.]+)\S* past 24 hrs", txt)
    if m:
        out["tailwater_ft"] = float(m.group(1))
        ch = float(m.group(3))
        arrow = m.group(2).strip()
        out["tailwater_change_24h_ft"] = -ch if "▼" in arrow else (ch if "▲" in arrow else 0.0)
    m = re.search(r"Normal: \| ([\d.]+)", txt)
    if m:
        out["normal_pool_ft"] = float(m.group(1))
    gens = re.findall(r"(\d+/\d+), ([^|]+?) - ([^|]+?) - ([^|]+?generator[^|]*?) \|", txt)
    out["generation"] = [f"{d}, {a} - {b}: {g.strip()}" for d, a, b, g in gens]
    m = re.search(r"Current Strength \|[^|]*\| ([\d,]+) \| cfs \| ([^|]+) \|", txt)
    if m:
        out["discharge_cfs"] = int(m.group(1).replace(",", ""))
        out["discharge_rating"] = m.group(2).strip()
    m = re.search(r"Water Clarity \|[^|]*\| ([^|]+) \|", txt)
    if m:
        out["clarity"] = m.group(1).strip()
    m = re.search(r"From TVA as of ([^|<]+)", txt)
    if m:
        out["as_of"] = m.group(1).strip()
    return out


def report_detail(url):
    try:
        page = get(url)
    except Exception:
        return None
    page = re.sub(r"<script.*?</script>|<style.*?</style>", "", page, flags=re.S)
    t = htmlmod.unescape(re.sub(r"<[^>]+>", " ", page))
    t = re.sub(r"\s+", " ", t)
    sents = re.split(r"(?<=[.!])\s+", t)
    keys = ("muddy", "stain", "clear", "discharge", "temperature", "pool", "level", "crappie", "bass", "catfish")
    keep = [x.strip() for x in sents if "Barkley" in x and len(x) < 300 and any(k in x.lower() for k in keys)
            and not x.strip().startswith("Looking Ahead")]
    cond = [x for x in keep if any(k in x.lower() for k in ("muddy", "stain", "discharge", "pool", "level", "temperature"))]
    pick = cond or keep
    return " ".join(pick[:2]) if pick else None


def parse_reports(page, today):
    """Latest report listed on Explore Kentucky Lake fishing reports page, if recent (<= 14 days)."""
    txt = text_of(page)
    m = re.search(r"Fishing Report Summaries \| (.+?) \| (.+?) \| ([A-Z][a-z]+ \d{1,2}, \d{4}) \| (.+?) \| Read Report", txt)
    if not m:
        return None
    title, author, date_s, summary = [x.strip() for x in m.groups()]
    try:
        d = dt.datetime.strptime(date_s, "%B %d, %Y").date()
    except ValueError:
        return None
    age = (today - d).days
    if age > 14 or age < 0:
        return None
    links = re.findall(r'href="(https://www\.explorekentuckylake\.com/fishing/reports/[^"]+/)"', page)
    url = REPORTS_URL
    key = re.sub(r"[^a-z]", "", author.lower().replace("the ", ""))
    for l in links:
        if key and key[:8] in l.replace("-", ""):
            url = l
            break
    detail = report_detail(url)
    summ = detail or summary
    summ = summ.replace("…", "").rstrip(". ")
    author = author.replace("|", "").replace("·", "").strip()
    return {"title": title, "author": author, "date": d.isoformat(), "date_label": date_s,
            "age_days": age, "summary": summ,
            "url": url, "source": "Explore Kentucky Lake fishing reports"}


def open_meteo():
    url = ("https://api.open-meteo.com/v1/forecast?latitude=%s&longitude=%s&timezone=America%%2FChicago"
           "&past_days=4&forecast_days=3&wind_speed_unit=kn&temperature_unit=fahrenheit&precipitation_unit=inch"
           "&daily=sunrise,sunset,weather_code"
           "&hourly=temperature_2m,apparent_temperature,precipitation_probability,precipitation,wind_speed_10m,"
           "wind_gusts_10m,wind_direction_10m,pressure_msl,cloud_cover,relative_humidity_2m,weather_code") % (LAT, LON)
    return get_json(url)


def nws_forecast():
    try:
        p = get_json("https://api.weather.gov/points/%s,%s" % (LAT, LON))
        f = get_json(p["properties"]["forecast"])
        return [{"name": x["name"], "start": x["startTime"], "temp_f": x["temperature"],
                 "wind": f'{x["windDirection"]} {x["windSpeed"]}', "short": x["shortForecast"],
                 "pop": (x.get("probabilityOfPrecipitation") or {}).get("value")}
                for x in f["properties"]["periods"][:6]]
    except Exception as e:
        return {"error": str(e)}


def astro_days(dates):
    import astronomy
    obs = astronomy.Observer(LAT, LON, ELEV_M)

    def ct_of(t):
        if t is None:
            return None
        return t.Utc().replace(tzinfo=UTC).astimezone(CT)

    out = []
    for ds in dates:
        d = dt.date.fromisoformat(ds)
        start_local = dt.datetime(d.year, d.month, d.day, 0, 0, tzinfo=CT)
        end_local = start_local + dt.timedelta(days=1)
        start = astronomy.Time(start_local.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"))
        end_ms = end_local.timestamp()

        def within(t):
            c = ct_of(t)
            return c if (c is not None and c.timestamp() < end_ms) else None

        def rs(body, direction):
            return within(astronomy.SearchRiseSet(body, obs, direction, start, 1.2))

        def alt(body, direction, altitude):
            return within(astronomy.SearchAltitude(body, obs, direction, start, 1.2, altitude))

        def ha(hours):
            r = astronomy.SearchHourAngle(astronomy.Body.Moon, obs, hours, start, 1)
            return within(r.time if r else None)

        noon = astronomy.Time((start_local + dt.timedelta(hours=12)).astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"))
        illum = astronomy.Illumination(astronomy.Body.Moon, noon).phase_fraction * 100
        phase_angle = astronomy.MoonPhase(noon)
        nxt_full = ct_of(astronomy.SearchMoonPhase(180, noon, 40))
        nxt_new = ct_of(astronomy.SearchMoonPhase(0, noon, 40))
        prv_full = ct_of(astronomy.SearchMoonPhase(180, noon.AddDays(-40), 40))
        prv_new = ct_of(astronomy.SearchMoonPhase(0, noon.AddDays(-40), 40))

        def fmt(c):
            return c.isoformat(timespec="minutes") if c else None

        out.append({
            "date": ds,
            "sunrise": fmt(rs(astronomy.Body.Sun, astronomy.Direction.Rise)),
            "sunset": fmt(rs(astronomy.Body.Sun, astronomy.Direction.Set)),
            "first_light": fmt(alt(astronomy.Body.Sun, astronomy.Direction.Rise, -6)),
            "last_light": fmt(alt(astronomy.Body.Sun, astronomy.Direction.Set, -6)),
            "moonrise": fmt(rs(astronomy.Body.Moon, astronomy.Direction.Rise)),
            "moonset": fmt(rs(astronomy.Body.Moon, astronomy.Direction.Set)),
            "moon_overhead": fmt(ha(0)),
            "moon_underfoot": fmt(ha(12)),
            "illum_pct": round(illum, 1),
            "phase_angle": round(phase_angle, 2),
            "next_full_moon": fmt(nxt_full),
            "next_new_moon": fmt(nxt_new),
            "prev_full_moon": fmt(prv_full),
            "prev_new_moon": fmt(prv_new),
        })
    return out


# ======================= Rhine, GA / Ocmulgee River (hunting) =======================
ET = ZoneInfo("America/New_York")
RHINE_LAT = 31.9674011   # Adam Springs, from Brian's Google Maps pin (NW corner of the hunting property on the Ocmulgee River)
RHINE_LON = -83.2754341
RHINE_ELEV_M = 56
USGS_SITE = "02215260"    # Ocmulgee River at Abbeville, GA
NWPS_LID = "ABBG1"


def iso_et(t):
    if t.tzinfo is None:
        t = t.replace(tzinfo=UTC)
    return t.astimezone(ET).isoformat(timespec="minutes")


def rhine_open_meteo():
    url = ("https://api.open-meteo.com/v1/forecast?latitude=%s&longitude=%s&timezone=America%%2FNew_York"
           "&past_days=4&forecast_days=3&wind_speed_unit=kn&temperature_unit=fahrenheit&precipitation_unit=inch"
           "&daily=sunrise,sunset,weather_code"
           "&hourly=temperature_2m,apparent_temperature,precipitation_probability,precipitation,wind_speed_10m,"
           "wind_gusts_10m,wind_direction_10m,pressure_msl,cloud_cover,relative_humidity_2m,weather_code") % (RHINE_LAT, RHINE_LON)
    return get_json(url)


def rhine_nws():
    try:
        p = get_json("https://api.weather.gov/points/%s,%s" % (RHINE_LAT, RHINE_LON))
        f = get_json(p["properties"]["forecast"])
        return [{"name": x["name"], "start": x["startTime"], "temp_f": x["temperature"],
                 "wind": f'{x["windDirection"]} {x["windSpeed"]}', "short": x["shortForecast"],
                 "pop": (x.get("probabilityOfPrecipitation") or {}).get("value")}
                for x in f["properties"]["periods"][:6]]
    except Exception as e:
        return {"error": str(e)}


def rhine_astro(dates):
    import astronomy
    obs = astronomy.Observer(RHINE_LAT, RHINE_LON, RHINE_ELEV_M)

    def et_of(t):
        if t is None:
            return None
        return t.Utc().replace(tzinfo=UTC).astimezone(ET)

    out = []
    for ds in dates:
        d = dt.date.fromisoformat(ds)
        start_local = dt.datetime(d.year, d.month, d.day, 0, 0, tzinfo=ET)
        end_ms = (start_local + dt.timedelta(days=1)).timestamp()
        start = astronomy.Time(start_local.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"))

        def within(t):
            c = et_of(t)
            return c if (c is not None and c.timestamp() < end_ms) else None

        def rs(body, direction):
            return within(astronomy.SearchRiseSet(body, obs, direction, start, 1.2))

        def alt(direction, altitude):
            return within(astronomy.SearchAltitude(astronomy.Body.Sun, obs, direction, start, 1.2, altitude))

        def ha(hours):
            r = astronomy.SearchHourAngle(astronomy.Body.Moon, obs, hours, start, 1)
            return within(r.time if r else None)

        noon = astronomy.Time((start_local + dt.timedelta(hours=12)).astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"))
        illum = astronomy.Illumination(astronomy.Body.Moon, noon).phase_fraction * 100
        phase_angle = astronomy.MoonPhase(noon)

        def fmt(c):
            return c.isoformat(timespec="minutes") if c else None

        out.append({
            "date": ds,
            "sunrise": fmt(rs(astronomy.Body.Sun, astronomy.Direction.Rise)),
            "sunset": fmt(rs(astronomy.Body.Sun, astronomy.Direction.Set)),
            "first_light": fmt(alt(astronomy.Direction.Rise, -6)),
            "last_light": fmt(alt(astronomy.Direction.Set, -6)),
            "moonrise": fmt(rs(astronomy.Body.Moon, astronomy.Direction.Rise)),
            "moonset": fmt(rs(astronomy.Body.Moon, astronomy.Direction.Set)),
            "moon_overhead": fmt(ha(0)),
            "moon_underfoot": fmt(ha(12)),
            "illum_pct": round(illum, 1),
            "phase_angle": round(phase_angle, 2),
            "next_full_moon": fmt(et_of(astronomy.SearchMoonPhase(180, noon, 40))),
            "next_new_moon": fmt(et_of(astronomy.SearchMoonPhase(0, noon, 40))),
            "prev_full_moon": fmt(et_of(astronomy.SearchMoonPhase(180, noon.AddDays(-40), 40))),
            "prev_new_moon": fmt(et_of(astronomy.SearchMoonPhase(0, noon.AddDays(-40), 40))),
        })
    return out


def usgs_series(param, days=9):
    url = ("https://waterservices.usgs.gov/nwis/iv/?format=json&sites=%s&parameterCd=%s&period=P%dD" % (USGS_SITE, param, days))
    d = get_json(url)
    for ts in d["value"]["timeSeries"]:
        if ts["variable"]["variableCode"][0]["value"] != param:
            continue
        out = []
        for v in ts["values"][0]["value"]:
            try:
                val = float(v["value"])
            except (TypeError, ValueError):
                continue
            if val <= -999999:
                continue
            t = dt.datetime.fromisoformat(v["dateTime"]).timestamp() * 1000
            out.append([t, val, v["dateTime"]])
        return {"site_name": ts["sourceInfo"]["siteName"], "unit": ts["variable"]["unit"].get("unitCode"),
                "lat": ts["sourceInfo"]["geoLocation"]["geogLocation"]["latitude"],
                "lon": ts["sourceInfo"]["geoLocation"]["geogLocation"]["longitude"], "values": out}
    return {"values": []}


def build_rhine(now):
    notes = []
    today = now.astimezone(ET).date()
    dates = [(today + dt.timedelta(days=i)).isoformat() for i in range(3)]
    raw = {"location": {
        "name": "Rhine, GA",
        "river": "Ocmulgee River",
        "pin": "Adam Springs, Georgia 31077 (Google Maps pin shared by Brian), NW corner of the hunting property on the Ocmulgee River",
        "lat": RHINE_LAT, "lon": RHINE_LON,
        "tz": "America/New_York"}}
    raw["open_meteo"] = rhine_open_meteo()
    raw["nws"] = rhine_nws()
    raw["astro"] = rhine_astro(dates)
    raw["dates"] = dates

    river = {"gauge_id": USGS_SITE, "nwps_lid": NWPS_LID}
    try:
        st = usgs_series("00065")
        river["gauge_name"] = "USGS " + USGS_SITE + " " + st.get("site_name", "").title().replace("Ga", "GA").replace("At ", "at ")
        if st.get("lat") is not None:
            river["gauge_lat"], river["gauge_lon"] = st["lat"], st["lon"]
            river["distance_mi"] = round(haversine_mi(RHINE_LAT, RHINE_LON, st["lat"], st["lon"]), 1)
        vals = st["values"]
        if vals:
            t_last, v_last, iso_last = vals[-1]
            river["stage_ft"] = round(v_last, 2)
            river["stage_time"] = dt.datetime.fromisoformat(iso_last).astimezone(ET).isoformat(timespec="minutes")
            pairs = [[v[0], v[1]] for v in vals]
            p24 = value_at_or_before(pairs, t_last - 24 * 3600 * 1000)
            p7 = value_at_or_before(pairs, t_last - 7 * 24 * 3600 * 1000)
            river["change_24h_ft"] = round(v_last - p24[1], 2) if p24 else None
            river["change_7d_ft"] = round(v_last - p7[1], 2) if p7 else None
            river["stage_7d_ago_ft"] = round(p7[1], 2) if p7 else None
    except Exception as e:
        notes.append(f"USGS stage unavailable: {e}")
    river["trend_24h"] = trend_word(river.get("change_24h_ft"), 0.10)
    river["trend_7d"] = trend_word(river.get("change_7d_ft"), 0.30)
    try:
        q = usgs_series("00060")
        if q["values"]:
            river["discharge_cfs"] = round(q["values"][-1][1])
            river["discharge_time"] = dt.datetime.fromisoformat(q["values"][-1][2]).astimezone(ET).isoformat(timespec="minutes")
    except Exception as e:
        notes.append(f"USGS discharge unavailable: {e}")
    try:
        wt = usgs_series("00010")
        if wt["values"]:
            c = wt["values"][-1][1]
            river["water_temp_f"] = round(c * 9 / 5 + 32, 1)
            river["water_temp_time"] = dt.datetime.fromisoformat(wt["values"][-1][2]).astimezone(ET).isoformat(timespec="minutes")
        else:
            river["water_temp_f"] = None
    except Exception as e:
        river["water_temp_f"] = None
        notes.append(f"USGS water temp unavailable: {e}")
    try:
        n = get_json("https://api.water.noaa.gov/nwps/v1/gauges/%s" % NWPS_LID)
        cats = n.get("flood", {}).get("categories", {})
        river["flood"] = {k: (cats.get(k) or {}).get("stage") for k in ("action", "minor", "moderate", "major")}
        river["flood"] = {k: v for k, v in river["flood"].items() if v is not None and v > -999}
        river["nwps_category"] = ((n.get("status") or {}).get("observed") or {}).get("floodCategory")
        river["nwps_name"] = n.get("name")
    except Exception as e:
        notes.append(f"NOAA NWPS flood stages unavailable: {e}")
    raw["river"] = river
    raw["notes"] = notes

    stamp = now.astimezone(ET)
    label = stamp.strftime("%a %b ") + str(stamp.day) + stamp.strftime(", %Y ") + stamp.strftime("%I:%M %p").lstrip("0") + " ET"
    return {"raw": raw, "updated_iso": stamp.isoformat(timespec="seconds"), "updated_label": label}


def main_v3():
    main()


def main():
    now = dt.datetime.now(CT)
    today = now.date()
    dates = [(today + dt.timedelta(days=i)).isoformat() for i in range(3)]
    notes = []
    raw = {"fetched_at": now.isoformat(timespec="seconds"), "location": {
        "name": "Linton Park (Linton Public Use Area) boat ramp",
        "address": "6511 Linton Rd, Cadiz, KY 42211",
        "water": "Lake Barkley",
        "lat": LAT, "lon": LON,
        "coords_source": "Google Maps pin shared by Brian (Linton Park), plus code M3QQ+2Q Cadiz, Kentucky"}}

    # ---- Open-Meteo
    om = open_meteo()
    raw["open_meteo"] = om

    # ---- USACE CWMS
    series = {}
    for key, name in [("pool", TS_POOL), ("outflow", TS_OUT), ("inflow", TS_IN), ("tailwater", TS_TAIL),
                      ("dover_elev", TS_DOVER_ELEV), ("dover_temp", TS_DOVER_TEMP)]:
        try:
            series[key] = cwms_series(name)
        except Exception as e:
            series[key] = {"name": name, "units": None, "values": [], "error": str(e)}
            notes.append(f"CWMS {name} unavailable: {e}")
    raw["cwms"] = series

    water = {"sources": []}
    pool = series["pool"]["values"]
    if pool:
        t_last, v_last = pool[-1]
        water["dam_pool_ft"] = round(v_last, 2)
        water["dam_pool_time"] = iso_ct(t_last)
        p24 = value_at_or_before(pool, t_last - 24 * 3600 * 1000)
        p7 = value_at_or_before(pool, t_last - 7 * 24 * 3600 * 1000)
        water["dam_change_24h_ft"] = round(v_last - p24[1], 2) if p24 else None
        water["dam_change_7d_ft"] = round(v_last - p7[1], 2) if p7 else None
        water["dam_7d_ago_ft"] = round(p7[1], 2) if p7 else None
        water["sources"].append("USACE CWMS Barkley Lock & Dam hourly pool (BAHK2)")

    dov = series["dover_elev"]["values"]
    if dov:
        t_last, v_last = dov[-1]
        water["dover_elev_ft"] = round(v_last, 2)
        water["dover_elev_time"] = iso_ct(t_last)
        p24 = value_at_or_before(dov, t_last - 24 * 3600 * 1000)
        p7 = value_at_or_before(dov, t_last - 7 * 24 * 3600 * 1000)
        water["dover_change_24h_ft"] = round(v_last - p24[1], 2) if p24 else None
        water["dover_change_7d_ft"] = round(v_last - p7[1], 2) if p7 else None
        water["dover_7d_ago_ft"] = round(p7[1], 2) if p7 else None
        water["dover_distance_mi"] = round(haversine_mi(LAT, LON, 36.489722, -87.838889), 1)
        water["sources"].append("USACE CWMS Cumberland River at Dover TN gauge (DOVT1)")

    tmp = series["dover_temp"]["values"]
    if tmp:
        t_last, v_last = tmp[-1]
        water["water_temp_f"] = round(v_last, 1)
        water["water_temp_time"] = iso_ct(t_last)
        p24 = value_at_or_before(tmp, t_last - 24 * 3600 * 1000)
        water["water_temp_change_24h_f"] = round(v_last - p24[1], 1) if p24 else None
        water["water_temp_source"] = "USACE CWMS, Cumberland River at Dover, TN (DOVT1)"
        water["water_temp_distance_mi"] = round(haversine_mi(LAT, LON, 36.489722, -87.838889), 1)
    else:
        water["water_temp_f"] = None
        water["water_temp_source"] = "Unavailable"

    out = series["outflow"]["values"]
    if out:
        water["outflow_cfs"] = round(out[-1][1])
        water["outflow_time"] = iso_ct(out[-1][0])
        last24 = [v for t, v in out if t > out[-1][0] - 24 * 3600 * 1000]
        water["outflow_24h_avg_cfs"] = round(sum(last24) / len(last24)) if last24 else None
    inf = series["inflow"]["values"]
    if inf:
        last24 = [v for t, v in inf if t > inf[-1][0] - 24 * 3600 * 1000]
        water["inflow_24h_avg_cfs"] = round(sum(last24) / len(last24)) if last24 else None
        water["inflow_time"] = iso_ct(inf[-1][0])
    tw = series["tailwater"]["values"]
    if tw:
        water["tailwater_ft"] = round(tw[-1][1], 2)
        water["tailwater_time"] = iso_ct(tw[-1][0])

    # ---- Explore Kentucky Lake (TVA figures: pool, discharge, clarity, generation)
    water["ekl"] = None
    try:
        water["ekl"] = parse_ekl(get(EKL_URL))
        water["ekl"]["url"] = EKL_URL
        water["ekl"]["fetched_at"] = now.isoformat(timespec="minutes")
    except Exception as e:
        notes.append(f"Explore Kentucky Lake page unavailable: {e}")

    # ---- Choose headline pool: Dover gauge is closest to Linton and most current when fresh
    def age_h(iso):
        return (now - dt.datetime.fromisoformat(iso)).total_seconds() / 3600 if iso else 1e9

    if water.get("dover_elev_ft") is not None and age_h(water.get("dover_elev_time")) <= 12:
        water["pool_ft"] = water["dover_elev_ft"]
        water["pool_time"] = water["dover_elev_time"]
        water["pool_source"] = "USACE CWMS Cumberland River at Dover, TN gauge (DOVT1), Lake Barkley pool"
        water["pool_source_short"] = "Dover gauge, %.1f mi from Linton" % water["dover_distance_mi"]
        water["change_24h_ft"] = water.get("dover_change_24h_ft")
        water["change_7d_ft"] = water.get("dover_change_7d_ft")
    elif water.get("dam_pool_ft") is not None:
        water["pool_ft"] = water["dam_pool_ft"]
        water["pool_time"] = water["dam_pool_time"]
        water["pool_source"] = "USACE CWMS Barkley Lock & Dam (BAHK2)"
        water["pool_source_short"] = "Barkley Lock & Dam"
        water["change_24h_ft"] = water.get("dam_change_24h_ft")
        water["change_7d_ft"] = water.get("dam_change_7d_ft")
    ekl = water.get("ekl") or {}
    if ekl.get("pool_ft") is not None:
        water["lake_pool_ft"] = ekl["pool_ft"]
        water["lake_pool_source"] = "TVA reading via Explore Kentucky Lake" + (" (as of " + ekl["as_of"] + ")" if ekl.get("as_of") else "")
        water["lake_change_24h_ft"] = ekl.get("change_24h_ft")
        water["lake_trend_24h"] = trend_word(ekl.get("change_24h_ft"), 0.05)
    elif water.get("dam_pool_ft") is not None:
        water["lake_pool_ft"] = water["dam_pool_ft"]
        water["lake_pool_source"] = "USACE CWMS Barkley Lock & Dam (BAHK2)"
        water["lake_change_24h_ft"] = water.get("dam_change_24h_ft")
        water["lake_trend_24h"] = trend_word(water.get("dam_change_24h_ft"), 0.05)
    water["trend_24h"] = trend_word(water.get("change_24h_ft"))
    water["trend_7d"] = trend_word(water.get("change_7d_ft"), 0.3)

    # ---- Rainfall
    raw["nws"] = nws_forecast()

    # ---- Astronomy
    raw["astro"] = astro_days(dates)
    raw["dates"] = dates
    raw["cwms_water"] = water

    # ---- Fishing report (only if recent)
    report = None
    try:
        report = parse_reports(get(REPORTS_URL), today)
    except Exception as e:
        notes.append(f"Fishing reports page unavailable: {e}")

    raw["notes"] = notes
    os.makedirs(os.path.join(HERE, "raw"), exist_ok=True)
    with open(os.path.join(HERE, "raw", "last_raw.json"), "w") as f:
        json.dump(raw, f, indent=1)

    rhine_payload = build_rhine(dt.datetime.now(UTC))

    # ---- Run shared core in Node
    stamp = now.strftime("%a %b ") + str(now.day) + now.strftime(", %Y ") + now.strftime("%I:%M %p").lstrip("0") + " CT"
    payload = {"raw": raw, "report": report, "updated_iso": now.isoformat(timespec="seconds"), "updated_label": stamp}
    tmp_in = os.path.join(HERE, "raw", "core_in.json")
    with open(tmp_in, "w") as f:
        json.dump(payload, f)
    res = subprocess.run(["node", os.path.join(HERE, "run_core.js"), tmp_in], capture_output=True, text=True)
    if res.returncode != 0:
        print(res.stderr)
        sys.exit(1)
    data = json.loads(res.stdout)

    os.makedirs(os.path.join(HERE, "raw"), exist_ok=True)
    with open(os.path.join(HERE, "raw", "rhine_core_in.json"), "w") as f:
        json.dump(rhine_payload, f)
    res = subprocess.run(["node", os.path.join(HERE, "run_rhine_core.js"), os.path.join(HERE, "raw", "rhine_core_in.json")],
                         capture_output=True, text=True)
    if res.returncode != 0:
        print(res.stderr)
        sys.exit(1)
    rhine = json.loads(res.stdout)

    combined = {
        "app": "Fishing App",
        "version": 3,
        "updated_label": data["updated_label"],
        "linton": data,
        "rhine": rhine,
    }
    os.makedirs(SITE, exist_ok=True)
    js = json.dumps(combined, indent=1, ensure_ascii=False)
    with open(os.path.join(SITE, "data.json"), "w") as f:
        f.write(js + "\n")
    with open(os.path.join(SITE, "data.js"), "w") as f:
        f.write("window.FISHING_DATA = " + js + ";\n")
    print("Rhine updated", rhine["updated_label"])
    print(json.dumps(rhine["river"], indent=1))
    print(json.dumps(rhine["river_status"], indent=1))
    for d in rhine["days"]:
        print(d["date"], "comfort", d["comfort"]["score"], d["comfort"]["label"], "| hunt", d["hunt"]["score"], d["hunt"]["label"])
        print("   ", d["bottom_line"])


if __name__ == "__main__":
    main()
