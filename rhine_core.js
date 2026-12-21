/*
 * Rhine, GA / Ocmulgee River hunting forecast core.
 * Reuses the Linton weather, rainfall, solunar and comfort formulas from fishing_core.js
 * (with the time zone switched to America/New_York) and adds river status and Huntability.
 * Shared by update_data.py (via Node) and the browser Refresh button.
 */
(function (root) {
  'use strict';

  var C = (typeof module !== 'undefined' && module.exports) ? require('./fishing_core.js') : root.FishingCore;
  var TZ = 'America/New_York';
  var LAT = 31.9674011, LON = -83.2754341; // Adam Springs, from Brian's Google Maps pin
  var KT_TO_MPH = 1.150779;

  function r0(x) { return (x === null || x === undefined || isNaN(x)) ? null : Math.round(x); }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function mph(kt) { return (kt === null || kt === undefined || isNaN(kt)) ? null : Math.round(kt * KT_TO_MPH); }
  function ktMph(kt) { return kt === null || kt === undefined ? 'n/a' : Math.round(kt) + ' kt (' + mph(kt) + ' mph)'; }

  function dateInTZ(d) {
    var p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
    var o = {}; p.forEach(function (x) { o[x.type] = x.value; });
    return o.year + '-' + o.month + '-' + o.day;
  }

  // ---------- River ----------
  function riverStatus(river) {
    var f = river.flood || {};
    var s = river.stage_ft;
    var out = {};
    if (s === null || s === undefined) { out.status = 'Unknown'; out.status_text = 'River stage unavailable'; return out; }
    var action = f.action, minor = f.minor, moderate = f.moderate, major = f.major;
    if (minor !== undefined && minor !== null && s >= minor) {
      out.status = 'Flood';
      out.status_text = s >= (major || 1e9) ? 'Major flood stage' : (s >= (moderate || 1e9) ? 'Moderate flood stage' : 'Minor flood stage');
    } else if (action !== undefined && action !== null && s >= action) {
      out.status = 'High';
      out.status_text = 'At or above action stage (' + action.toFixed(1) + ' ft), below flood stage';
    } else {
      out.status = 'Normal';
      out.status_text = action !== undefined && action !== null
        ? 'Below action stage (' + action.toFixed(1) + ' ft) by ' + (action - s).toFixed(2) + ' ft'
        : 'No flood stage published';
    }
    if (minor !== undefined && minor !== null) out.to_flood_ft = Math.round((minor - s) * 100) / 100;
    return out;
  }

  // ---------- Huntability ----------
  function huntScore(wd, sol, river, rs, prevHigh) {
    var s = 70, reasons = [];
    var hi = wd.high_f;
    // temperature / cold front
    if (prevHigh !== null && prevHigh !== undefined) {
      var drop = prevHigh - hi;
      if (drop >= 8) { s += 8; reasons.push('cold front, high ' + Math.round(drop) + '°F lower than yesterday'); }
      else if (drop >= 4) { s += 4; reasons.push('cooler than yesterday'); }
    }
    if (hi >= 80) { s -= 10; reasons.push('hot, high ' + hi + '°F'); }
    else if (hi >= 72) { s -= 5; reasons.push('warm, high ' + hi + '°F'); }
    else if (hi <= 55) { s += 4; reasons.push('cool, high ' + hi + '°F'); }
    // wind speed and steadiness
    var w = wd.daylight_wind_kt, g = wd.daylight_gust_kt;
    if (w < 2) { s -= 3; reasons.push('calm wind, scent spreads'); }
    else if (w <= 10) { s += 5; reasons.push('steady light wind ' + w + ' kt'); }
    else if (w <= 15) { s -= 2; reasons.push('wind ' + w + ' kt'); }
    else if (w <= 20) { s -= 10; reasons.push('strong wind ' + w + ' kt'); }
    else { s -= 18; reasons.push('very strong wind ' + w + ' kt'); }
    var spread = (g !== null && w !== null) ? g - w : 0;
    if (g > 30) { s -= 10; reasons.push('gusts ' + g + ' kt'); }
    else if (g > 22 || spread > 14) { s -= 5; reasons.push('gusty, gusts ' + g + ' kt'); }
    // pressure trend
    var pt = wd.pressure.trend, pc = wd.pressure.change_6a_6p_inhg;
    if (pt === 'Falling') { if (pc <= -0.15) { s += 2; reasons.push('barometer falling fast'); } else { s += 4; reasons.push('barometer falling'); } }
    else if (pt === 'Rising') { if (pc >= 0.15) { s += 4; reasons.push('barometer rising fast behind front'); } else { s += 1; } }
    else if (pt === 'Steady') { s += 1; }
    // rain
    var p = wd.pop_max, amt = wd.precip_in;
    if (p >= 70 || amt >= 0.5) { s -= 12; reasons.push(p + '% rain chance'); }
    else if (p >= 40 || amt >= 0.2) { s -= 6; reasons.push(p + '% rain chance'); }
    if (wd.worst_code >= 95) { s -= 8; reasons.push('thunderstorms'); }
    // solunar game movement
    s += Math.round((sol.score - 60) * 0.3);
    if (sol.rating === 'Excellent') reasons.push('strong solunar');
    // river / bottomland access
    if (rs.status === 'Flood') { s -= 25; reasons.push('river at flood stage, bottomlands flooded'); }
    else if (rs.status === 'High') { s -= 10; reasons.push('river high, bottomland access limited'); }
    else if (rs.status === 'Normal') { s += 3; reasons.push('river normal, bottomlands accessible'); }
    s = Math.round(clamp(s, 0, 100));
    var label = s >= 85 ? 'Prime' : s >= 70 ? 'Good' : s >= 55 ? 'Fair' : 'Tough';
    return { score: s, label: label, reasons: reasons };
  }

  function bottomLine(day, river, rs) {
    var wd = day.weather, sol = day.solunar;
    var parts = [];
    var lvl = river.stage_ft !== null && river.stage_ft !== undefined ? river.stage_ft.toFixed(2) + ' ft' : 'unavailable';
    var access = rs.status === 'Flood' ? 'bottomlands flooded' : (rs.status === 'High' ? 'bottomland access limited' : 'bottomlands accessible');
    parts.push('Ocmulgee River ' + lvl + ' and ' + (river.trend_24h || '').toLowerCase() + ' (' + (rs.status || '').toLowerCase() + '), ' + access + '.');
    var wx = wd.sky + ', ' + wd.low_f + '°F to ' + wd.high_f + '°F, wind ' + wd.daylight_wind_dir + ' ' + ktMph(wd.daylight_wind_kt) + ', gusts ' + ktMph(wd.daylight_gust_kt);
    if (wd.pop_max >= 20) wx += ', ' + wd.pop_max + '% rain chance';
    parts.push(wx + '.');
    if (sol.best) parts.push('Best solunar window ' + sol.best.label + ' (' + sol.best.cause.toLowerCase() + ').');
    parts.push('Comfort ' + day.comfort.label.toLowerCase() + ' and hunting ' + day.hunt.label.toLowerCase() + '.');
    return parts.join(' ');
  }


  // ---------- Deer stands: wind windows and scent direction ----------
  // Wind direction is meteorological: degrees the wind blows FROM. Scent travels downwind: (windDeg + 180) % 360.
  var STANDS = [
    {
      id: 'bent-pine',
      name: 'Bent Pine',
      lat: 31.970293, lon: -83.259761,
      mapsUrl: 'https://goo.gl/maps/3KVHzUU9jGX8SkLm6?g_st=ac',
      note: 'Field NE of stand', shortNote: 'Field NE',
      fieldDir: 'NE',
      facingDeg: 40,
      badWinds: ['S', 'SSW', 'SW', 'WSW', 'W'],
      cautionWinds: ['SSE', 'WNW']
    },
    {
      id: 'quad',
      name: 'Quad', labelPos: 'left',
      lat: 31.964705, lon: -83.263309,
      mapsUrl: 'https://goo.gl/maps/1Ydt7atbcCTVrpnG7?g_st=ac',
      note: 'Plot WNW of stand', shortNote: 'Plot WNW',
      fieldDir: 'WNW',
      facingDeg: 285,
      badWinds: ['E', 'ESE', 'SE'],
      cautionWinds: ['ENE', 'SSE']
    },
    {
      id: 'river-plot',
      name: 'River Plot', labelPos: 'left',
      lat: 31.961737, lon: -83.268571,
      mapsUrl: 'https://goo.gl/maps/K6BdVZ3ALnJevPzt5?g_st=ac',
      note: 'Lane NW of stand',
      shortNote: 'Lane NW',
      fieldDir: 'NW',
      facingDeg: 325,
      badWinds: ['ESE', 'SE', 'SSE'],
      cautionWinds: ['E', 'S']
    },
    {
      id: 'the-strip',
      name: 'The Strip', labelPos: 'below',
      lat: 31.960720, lon: -83.261209,
      mapsUrl: 'https://goo.gl/maps/RrUuU6j9bBKvkGNX6?g_st=ac',
      note: 'Strip WSW to N of stand',
      shortNote: 'Strip WSW–N', avoidText: 'Avoid E–S winds',
      fieldDir: 'WNW',
      facingDeg: 290,
      facingDegs: [245, 290, 0],
      facingArc: true,
      badWinds: ['ENE', 'E', 'ESE', 'SE', 'SSE', 'S'],
      cautionWinds: ['NE', 'SSW']
    },
    {
      id: 'exposed-stand',
      name: 'Exposed Stand', labelPos: 'right',
      lat: 31.962423, lon: -83.262304,
      mapsUrl: 'https://goo.gl/maps/69Xazqipw6RhQJN5A?g_st=ac',
      note: 'Open SW\u2013E \u00b7 Backed to tree SE',
      shortNote: 'Open SW\u2013E \u00b7 Backed to tree SE',
      fieldDir: 'NNW',
      facingDeg: 355,
      facingDegs: [225, 270, 355, 30, 85],
      facingArc: true,
      badWinds: [],
      cautionWinds: []
    },
    {
      id: 'bret-stand',
      name: "Bret's Stand", labelPos: 'right',
      lat: 31.9709107, lon: -83.2708524,
      mapsUrl: 'https://maps.app.goo.gl/1N76wzwvRhkDzBtv9',
      note: 'Lanes NNE & SW \u00b7 Avoid NE, ENE, S, SSW',
      shortNote: 'Lanes NNE & SW', avoidText: 'Avoid NE, ENE, S, SSW',
      fieldDir: 'NNE',
      facingDeg: 10,
      facingDegs: [10, 225],
      badWinds: ['NE', 'ENE', 'S', 'SSW'],
      cautionWinds: ['NNE', 'E', 'SW']
    },
    {
      id: 'tin-can',
      name: 'Tin Can', labelPos: 'above',
      lat: 31.96511, lon: -83.270265,
      mapsUrl: 'https://maps.app.goo.gl/GSTqhwrXSoKZpaLn9',
      note: 'Woods lanes ENE, SSE & SW \u00b7 Multi',
      shortNote: 'Woods lanes ENE, SSE & SW \u00b7 Multi',
      fieldDir: 'ENE',
      facingDeg: 155,
      facingDegs: [60, 155, 225],
      facingArc: true,
      badWinds: [],
      cautionWinds: []
    },
    {
      id: 'new-stand',
      name: 'New Stand', labelPos: 'right',
      lat: 31.9690064, lon: -83.2643281,
      mapsUrl: 'https://maps.app.goo.gl/fYRaza6mJVtPid52A',
      note: 'Open WNW\u2013ESE \u00b7 Avoid S/SW winds',
      shortNote: 'Open WNW\u2013ESE', avoidText: 'Avoid S/SW winds',
      fieldDir: 'N',
      facingDeg: 345,
      facingDegs: [280, 345, 65, 115],
      facingArc: true,
      badWinds: ['SE', 'SSE', 'S', 'SSW', 'SW', 'WSW'],
      cautionWinds: ['ESE', 'E', 'W', 'WNW']
    }
  ];
  var PERIODS = [
    { key: 'morning', name: 'Morning' },
    { key: 'evening', name: 'Afternoon / Eve' }
  ];
  // Sit windows tied to each day's sunrise/sunset (Astronomy Engine, local ET):
  // Morning = sunrise - 1h .. sunrise + 3h; Afternoon/Eve = sunset - 3h .. sunset + 1h.
  function fmtClock(ms) {
    var p = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true }).formatToParts(new Date(ms));
    var o = {}; p.forEach(function (x) { o[x.type] = x.value; });
    return { text: o.hour + ':' + o.minute, ap: o.dayPeriod.toUpperCase() };
  }
  function rangeText(a, b) {
    var x = fmtClock(a), y = fmtClock(b);
    return x.ap === y.ap ? x.text + '\u2013' + y.text + ' ' + y.ap : x.text + ' ' + x.ap + '\u2013' + y.text + ' ' + y.ap;
  }
  function sitWindows(a) {
    var sr = new Date(a.sunrise).getTime(), ss = new Date(a.sunset).getTime();
    return {
      morning: { start: sr - 3600000, end: sr + 3 * 3600000 },
      evening: { start: ss - 3 * 3600000, end: ss + 3600000 }
    };
  }
  // local wall-clock ms for an Open-Meteo hourly stamp "YYYY-MM-DDTHH:MM" (already in ET)
  function localStampMs(t) { return Date.parse(t + ':00Z'); }
  function localMsOf(ms) {
    var p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(ms));
    var o = {}; p.forEach(function (x) { o[x.type] = x.value; });
    return Date.parse(o.year + '-' + o.month + '-' + o.day + 'T' + (o.hour === '24' ? '00' : o.hour) + ':' + o.minute + ':00Z');
  }

  var COMPASS16 = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  function compass16(deg) { return (deg === null || deg === undefined || isNaN(deg)) ? '' : COMPASS16[Math.round(((deg % 360) + 360) % 360 / 22.5) % 16]; }

  // Speed-weighted vector mean of wind direction (350 and 10 average to 0). Falls back to plain circular mean if calm.
  function vectorMeanDir(samples) {
    var x = 0, y = 0, ux = 0, uy = 0, n = 0;
    samples.forEach(function (s) {
      if (s.dir === null || s.dir === undefined || isNaN(s.dir)) return;
      var w = (s.speed !== null && s.speed !== undefined && !isNaN(s.speed)) ? s.speed : 0;
      var a = s.dir * Math.PI / 180;
      x += w * Math.sin(a); y += w * Math.cos(a);
      ux += Math.sin(a); uy += Math.cos(a); n++;
    });
    if (!n) return null;
    if (Math.abs(x) < 1e-9 && Math.abs(y) < 1e-9) { x = ux; y = uy; }
    return (Math.atan2(x, y) * 180 / Math.PI + 360) % 360;
  }

  function windWindow(rows, ds, win) {
    var s0 = localMsOf(win.start), e0 = localMsOf(win.end);
    var sel = rows.filter(function (r) { var t = localStampMs(r.t); return t >= s0 && t <= e0; });
    if (!sel.length) return null;
    var dir = vectorMeanDir(sel.map(function (r) { return { dir: r.dir, speed: r.wind }; }));
    var speeds = sel.map(function (r) { return r.wind; }).filter(function (v) { return v !== null && v !== undefined; });
    var gusts = sel.map(function (r) { return r.gust; }).filter(function (v) { return v !== null && v !== undefined; });
    var avg = speeds.length ? speeds.reduce(function (a, b) { return a + b; }, 0) / speeds.length : null;
    var gust = gusts.length ? Math.max.apply(null, gusts) : null;
    var down = dir === null ? null : (dir + 180) % 360;
    return {
      dir_deg: dir === null ? null : Math.round(dir),
      dir: compass16(dir),
      downwind_deg: down === null ? null : Math.round(down),
      downwind: compass16(down),
      avg_kt: avg === null ? null : Math.round(avg * 10) / 10,
      avg_mph: avg === null ? null : Math.round(avg * KT_TO_MPH * 10) / 10,
      gust_kt: gust === null ? null : Math.round(gust * 10) / 10,
      gust_mph: gust === null ? null : Math.round(gust * KT_TO_MPH * 10) / 10,
      hours: sel.length,
      hourly: sel.map(function (r) { return { hour: r.hour, dir_deg: (r.dir === null || r.dir === undefined) ? null : Math.round(r.dir), dir: compass16(r.dir), kt: r.wind }; })
    };
  }
  function angDiff(a, b) { var d = Math.abs(((a - b) % 360 + 360) % 360); return d > 180 ? 360 - d : d; }
  // Wind shift across a sit: largest circular difference between any two hourly directions in the window.
  function windShift(win) {
    var hs = (win.hourly || []).filter(function (h) { return h.dir_deg !== null && h.dir_deg !== undefined; });
    if (hs.length < 2) return null;
    var best = 0, bi = 0, bj = 0;
    for (var i = 0; i < hs.length; i++) for (var j = i + 1; j < hs.length; j++) {
      var d = angDiff(hs[i].dir_deg, hs[j].dir_deg);
      if (d > best + 1e-9) { best = d; bi = i; bj = j; }
    }
    var ends = angDiff(hs[0].dir_deg, hs[hs.length - 1].dir_deg);
    var out = { max_change_deg: Math.round(best), start_end_change_deg: Math.round(ends), shift: best >= 45 || ends >= 45 };
    if (out.shift) { out.from = hs[bi].dir; out.to = hs[bj].dir; out.text = 'Shifts ' + hs[bi].dir + ' → ' + hs[bj].dir; }
    return out;
  }

  function standStatus(stand, win) {
    var bad = stand.badWinds || [], caut = stand.cautionWinds || [];
    if (!bad.length && !caut.length) return 'Neutral';
    if (!win || !win.dir) return 'Unknown';
    if (bad.indexOf(win.dir) >= 0) return 'Bad';
    if (caut.indexOf(win.dir) >= 0) return 'Caution';
    return 'Good';
  }

  var astroByDate = {};
  function buildStands(rows, dates, astro) {
    astroByDate = {};
    (astro || []).forEach(function (a) { astroByDate[a.date] = a; });
    return STANDS.map(function (st) {
      var out = JSON.parse(JSON.stringify(st));
      out.days = {};
      dates.forEach(function (ds) {
        out.days[ds] = {};
        var a = astroByDate[ds];
        var wins = sitWindows(a);
        PERIODS.forEach(function (p) {
          var w = windWindow(rows, ds, wins[p.key]);
          if (w) {
            w.status = standStatus(st, w);
            w.base_status = w.status;
            var sh = windShift(w);
            w.shift = sh;
            var bad = st.badWinds || [];
            w.bad_hours = bad.length ? w.hourly.filter(function (h) { return bad.indexOf(h.dir) >= 0; }).map(function (h) { return h.dir; }) : [];
            w.bad_hours_warning = w.bad_hours.length > 0 && w.status !== 'Bad' && w.status !== 'Neutral';
            if (w.bad_hours_warning) w.status = 'Bad';
          }
          if (w) {
            w.window_start = new Date(wins[p.key].start).toISOString();
            w.window_end = new Date(wins[p.key].end).toISOString();
            w.window_text = rangeText(wins[p.key].start, wins[p.key].end);
          }
          out.days[ds][p.key] = w;
        });
      });
      return out;
    });
  }

  function buildRhine(input) {
    return C.withTZ(TZ, function () {
      var raw = input.raw;
      var rows = C.hourlyRows(raw.open_meteo);
      var dates = raw.dates;
      var today = dates[0];
      var rain = C.rainfall(rows, today);
      var river = JSON.parse(JSON.stringify(raw.river || {}));
      var rs = riverStatus(river);
      var days = dates.map(function (ds) {
        var a = raw.astro.filter(function (x) { return x.date === ds; })[0];
        var wd = C.weatherDay(rows, ds, a);
        var sol = C.solunarDay(a);
        var day = { date: ds, label: C.dayLabel(ds), weather: wd, solunar: sol, astro: a };
        // previous day's high for cold-front check
        var prev = rows.filter(function (r) { return r.date === C.addDays(ds, -1); }).map(function (r) { return r.temp; });
        var prevHigh = prev.length ? Math.max.apply(null, prev) : null;
        day.prev_high_f = prevHigh !== null ? Math.round(prevHigh) : null;
        day.comfort = C.comfortScore(wd);
        day.hunt = huntScore(wd, sol, river, rs, prevHigh);
        wd.daylight_wind_mph = mph(wd.daylight_wind_kt);
        wd.daylight_gust_mph = mph(wd.daylight_gust_kt);
        wd.daylight_wind_text_ktmph = wd.daylight_wind_dir + ' ' + ktMph(wd.daylight_wind_kt) + ', gusts ' + ktMph(wd.daylight_gust_kt);
        day.bottom_line = bottomLine(day, river, rs);
        return day;
      });
      return {
        location: raw.location,
        updated_iso: input.updated_iso,
        updated_label: input.updated_label,
        river: river,
        river_status: rs,
        rain: rain,
        days: days,
        nws: raw.nws,
        notes: raw.notes || [],
        tz: TZ,
        stands: buildStands(rows, dates, raw.astro),
        stand_periods: PERIODS.map(function (p) { return { key: p.key, name: p.name }; })
      };
    });
  }

  var api = { buildRhine: buildRhine, riverStatus: riverStatus, LAT: LAT, LON: LON, TZ: TZ, STANDS: STANDS, compass16: compass16, vectorMeanDir: vectorMeanDir, dateInTZ: dateInTZ, mph: mph };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.RhineCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
