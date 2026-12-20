/*
 * Fishing App shared core: weather summary, solunar tables, water assessment,
 * Comfortability and Fishability. Used by update_data.py (via Node) and by the
 * Refresh button in the browser. Keep both paths identical.
 */
(function (root) {
  'use strict';

  var LAT = 36.6875625, LON = -87.9105625, ELEV = 119;
  var TZ = 'America/Chicago';
  var WINTER_POOL = 354.0; // Dec 1 - Mar 31 normal winter pool, Lake Barkley
  var SUMMER_POOL = 359.0; // May 1 - Jul 4 summer pool

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // Local Central parts of an instant
  function ctParts(d) {
    var f = new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'short' });
    var o = {};
    f.formatToParts(d).forEach(function (p) { o[p.type] = p.value; });
    var h = parseInt(o.hour, 10); if (h === 24) h = 0;
    return { y: +o.year, m: +o.month, d: +o.day, h: h, min: +o.minute, wd: o.weekday,
      date: o.year + '-' + o.month + '-' + o.day };
  }
  function ctDateStr(d) { return ctParts(d).date; }
  function addDays(ds, n) {
    var p = ds.split('-').map(Number);
    var t = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
    return t.getUTCFullYear() + '-' + pad(t.getUTCMonth() + 1) + '-' + pad(t.getUTCDate());
  }
  // Instant of local midnight CT for a date string (CST = UTC-6, CDT = UTC-5)
  function ctMidnight(ds) {
    var guess = new Date(ds + 'T00:00:00-06:00');
    var p = ctParts(guess);
    if (p.date !== ds || p.h !== 0) guess = new Date(ds + 'T00:00:00-05:00');
    // handle DST start day where midnight is CST
    p = ctParts(guess);
    if (p.h !== 0) guess = new Date(guess.getTime() - p.h * 3600000);
    return guess;
  }
  function fmtTime(iso) {
    if (!iso) return 'None';
    var p = ctParts(new Date(iso));
    var h = p.h % 12; if (h === 0) h = 12;
    return h + ':' + pad(p.min) + ' ' + (p.h < 12 ? 'AM' : 'PM');
  }
  function fmtDayTime(iso) {
    if (!iso) return 'n/a';
    var p = ctParts(new Date(iso));
    return p.wd + ' ' + p.m + '/' + p.d + ' ' + fmtTime(iso);
  }
  function fmtShortDate(iso) {
    if (!iso) return 'n/a';
    var p = ctParts(new Date(iso));
    return p.wd + ' ' + p.m + '/' + p.d;
  }
  function dayLabel(ds) {
    var d = ctMidnight(ds);
    var p = ctParts(new Date(d.getTime() + 12 * 3600000));
    var names = { Sun: 'Sunday', Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday' };
    var mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][p.m - 1];
    return { weekday: names[p.wd], short: p.wd + ' ' + mon + ' ' + p.d, date: mon + ' ' + p.d };
  }

  var COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  function compass(deg) {
    if (deg === null || deg === undefined || isNaN(deg)) return '';
    return COMPASS[Math.round(deg / 22.5) % 16];
  }
  function r0(x) { return (x === null || x === undefined || isNaN(x)) ? null : Math.round(x); }
  function r1(x) { return (x === null || x === undefined || isNaN(x)) ? null : Math.round(x * 10) / 10; }
  function hpaToInhg(h) { return h * 0.0295299830714; }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }

  var WMO = { 0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Freezing fog',
    51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle',
    61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain',
    71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains', 80: 'Light showers', 81: 'Showers',
    82: 'Heavy showers', 85: 'Snow showers', 86: 'Snow showers', 95: 'Thunderstorms', 96: 'Thunderstorms with hail',
    99: 'Thunderstorms with hail' };
  function wmo(c) { return WMO[c] || 'Unknown'; }

  // ---------- Weather ----------
  function hourlyRows(om) {
    var H = om.hourly, rows = [];
    for (var i = 0; i < H.time.length; i++) {
      rows.push({ t: H.time[i], date: H.time[i].slice(0, 10), hour: +H.time[i].slice(11, 13),
        temp: H.temperature_2m[i], feels: H.apparent_temperature[i], pop: H.precipitation_probability[i],
        precip: H.precipitation[i], wind: H.wind_speed_10m[i], gust: H.wind_gusts_10m[i], dir: H.wind_direction_10m[i],
        hpa: H.pressure_msl[i], cloud: H.cloud_cover[i], rh: H.relative_humidity_2m[i], code: H.weather_code[i] });
    }
    return rows;
  }

  function circMean(degs) {
    var x = 0, y = 0;
    degs.forEach(function (d) { if (d !== null && d !== undefined) { x += Math.cos(d * Math.PI / 180); y += Math.sin(d * Math.PI / 180); } });
    var a = Math.atan2(y, x) * 180 / Math.PI;
    return (a + 360) % 360;
  }

  function snapshot(rows, hours, label) {
    var sel = rows.filter(function (r) { return hours.indexOf(r.hour) >= 0; });
    if (!sel.length) return null;
    var mid = sel[Math.floor(sel.length / 2)];
    var maxWind = Math.max.apply(null, sel.map(function (r) { return r.wind; }));
    var maxGust = Math.max.apply(null, sel.map(function (r) { return r.gust; }));
    var windiest = sel.reduce(function (a, b) { return b.wind > a.wind ? b : a; }, sel[0]);
    var pops = sel.map(function (r) { return r.pop || 0; });
    return {
      label: label,
      temp_f: r0(sel.reduce(function (a, r) { return a + r.temp; }, 0) / sel.length),
      feels_f: r0(sel.reduce(function (a, r) { return a + r.feels; }, 0) / sel.length),
      wind_kt: r0(maxWind), gust_kt: r0(maxGust), wind_dir: compass(windiest.dir),
      wind_text: compass(windiest.dir) + ' ' + r0(maxWind) + ' kt, gusts ' + r0(maxGust) + ' kt',
      pop: Math.max.apply(null, pops),
      cloud: r0(sel.reduce(function (a, r) { return a + (r.cloud || 0); }, 0) / sel.length),
      pressure_inhg: Math.round(hpaToInhg(mid.hpa) * 100) / 100,
      sky: wmo(mid.code)
    };
  }

  function skyText(top, worst, pop) {
    var base = wmo(top);
    if (worst >= 51 && worst > top && pop >= 30) {
      var later = wmo(worst).toLowerCase();
      return base + ', ' + later + ' later';
    }
    return base;
  }

  function weatherDay(rows, ds, astro) {
    var day = rows.filter(function (r) { return r.date === ds; });
    var temps = day.map(function (r) { return r.temp; });
    var feels = day.map(function (r) { return r.feels; });
    var light = day.filter(function (r) { return r.hour >= 6 && r.hour <= 18; });
    var windMaxRow = day.reduce(function (a, b) { return b.wind > a.wind ? b : a; }, day[0]);
    var gustMax = Math.max.apply(null, day.map(function (r) { return r.gust; }));
    var dayWind = light.reduce(function (a, b) { return b.wind > a.wind ? b : a; }, light[0]);
    var dayGust = Math.max.apply(null, light.map(function (r) { return r.gust; }));
    var precip = day.reduce(function (a, r) { return a + (r.precip || 0); }, 0);
    var pop = Math.max.apply(null, day.map(function (r) { return r.pop || 0; }));
    var codes = {};
    light.forEach(function (r) { codes[r.code] = (codes[r.code] || 0) + 1; });
    var topCode = Object.keys(codes).sort(function (a, b) { return codes[b] - codes[a]; })[0];
    var worst = Math.max.apply(null, day.map(function (r) { return r.code; }));
    function at(hour) { return day.filter(function (r) { return r.hour === hour; })[0]; }
    var p6 = at(6), p18 = at(18), p0 = at(0);
    var nextMid = rows.filter(function (r) { return r.date === addDays(ds, 1) && r.hour === 0; })[0];
    function inhg(r) { return r ? Math.round(hpaToInhg(r.hpa) * 100) / 100 : null; }
    var change = (p6 && p18) ? Math.round((hpaToInhg(p18.hpa) - hpaToInhg(p6.hpa)) * 100) / 100 : null;
    var trend = change === null ? 'Unknown' : (change >= 0.03 ? 'Rising' : (change <= -0.03 ? 'Falling' : 'Steady'));
    var dayChange = (p0 && nextMid) ? Math.round((hpaToInhg(nextMid.hpa) - hpaToInhg(p0.hpa)) * 100) / 100 : null;
    return {
      high_f: r0(Math.max.apply(null, temps)), low_f: r0(Math.min.apply(null, temps)),
      feels_high_f: r0(Math.max.apply(null, feels)), feels_low_f: r0(Math.min.apply(null, feels)),
      sky: skyText(+topCode, worst, pop), sky_worst: wmo(worst), worst_code: worst,
      wind_max_kt: r0(windMaxRow.wind), gust_max_kt: r0(gustMax), wind_dir: compass(windMaxRow.dir),
      wind_text: compass(windMaxRow.dir) + ' ' + r0(windMaxRow.wind) + ' kt, gusts ' + r0(gustMax) + ' kt',
      daylight_wind_kt: r0(dayWind.wind), daylight_gust_kt: r0(dayGust), daylight_wind_dir: compass(dayWind.dir),
      daylight_wind_text: compass(dayWind.dir) + ' ' + r0(dayWind.wind) + ' kt, gusts ' + r0(dayGust) + ' kt',
      precip_in: Math.round(precip * 100) / 100, pop_max: pop,
      cloud_avg: r0(light.reduce(function (a, r) { return a + (r.cloud || 0); }, 0) / light.length),
      humidity_avg: r0(day.reduce(function (a, r) { return a + (r.rh || 0); }, 0) / day.length),
      pressure: { morning_inhg: inhg(p6), midday_inhg: inhg(at(12)), evening_inhg: inhg(p18),
        change_6a_6p_inhg: change, trend: trend, change_24h_inhg: dayChange },
      snapshots: [snapshot(day, [6, 7, 8], 'Morning'), snapshot(day, [11, 12, 13], 'Midday'), snapshot(day, [16, 17, 18], 'Evening')].filter(Boolean),
      sunrise: astro ? astro.sunrise : null, sunset: astro ? astro.sunset : null
    };
  }

  function rainfall(rows, today) {
    // previous 72 hours = the 3 full days before today plus today's hours already elapsed
    var out = { days: [], total_72h_in: 0 };
    for (var i = 3; i >= 1; i--) {
      var ds = addDays(today, -i);
      var sum = rows.filter(function (r) { return r.date === ds; }).reduce(function (a, r) { return a + (r.precip || 0); }, 0);
      out.days.push({ date: ds, label: dayLabel(ds).short, precip_in: Math.round(sum * 100) / 100 });
      out.total_72h_in += sum;
    }
    var todaySum = rows.filter(function (r) { return r.date === today; }).reduce(function (a, r) { return a + (r.precip || 0); }, 0);
    out.today_so_far_in = Math.round(todaySum * 100) / 100;
    out.total_72h_in = Math.round(out.total_72h_in * 100) / 100;
    // next 3 days forecast rain
    out.forecast_next_3d_in = Math.round(rows.filter(function (r) { return r.date >= today && r.date <= addDays(today, 2); })
      .reduce(function (a, r) { return a + (r.precip || 0); }, 0) * 100) / 100;
    return out;
  }

  // ---------- Solunar ----------
  function phaseName(angle) {
    var a = ((angle % 360) + 360) % 360;
    if (a < 11.25 || a >= 348.75) return 'New Moon';
    if (a < 78.75) return 'Waxing Crescent';
    if (a < 101.25) return 'First Quarter';
    if (a < 168.75) return 'Waxing Gibbous';
    if (a < 191.25) return 'Full Moon';
    if (a < 258.75) return 'Waning Gibbous';
    if (a < 281.25) return 'Last Quarter';
    return 'Waning Crescent';
  }

  function windowAround(centerIso, halfMinutes, ds) {
    if (!centerIso) return null;
    var c = new Date(centerIso).getTime();
    var s = new Date(c - halfMinutes * 60000), e = new Date(c + halfMinutes * 60000);
    return { center: centerIso, start: s.toISOString(), end: e.toISOString(),
      label: fmtTime(s.toISOString()) + ' - ' + fmtTime(e.toISOString()),
      center_label: fmtTime(centerIso) };
  }

  function overlapMinutes(a, b) {
    if (!a || !b) return 0;
    var s = Math.max(new Date(a.start).getTime(), new Date(b.start).getTime());
    var e = Math.min(new Date(a.end).getTime(), new Date(b.end).getTime());
    return Math.max(0, (e - s) / 60000);
  }

  function solunarDay(a) {
    var majors = [], minors = [];
    if (a.moon_overhead) majors.push(Object.assign({ type: 'Major', cause: 'Moon overhead' }, windowAround(a.moon_overhead, 60)));
    if (a.moon_underfoot) majors.push(Object.assign({ type: 'Major', cause: 'Moon underfoot' }, windowAround(a.moon_underfoot, 60)));
    if (a.moonrise) minors.push(Object.assign({ type: 'Minor', cause: 'Moonrise' }, windowAround(a.moonrise, 30)));
    if (a.moonset) minors.push(Object.assign({ type: 'Minor', cause: 'Moonset' }, windowAround(a.moonset, 30)));
    majors.sort(function (x, y) { return new Date(x.center) - new Date(y.center); });
    minors.sort(function (x, y) { return new Date(x.center) - new Date(y.center); });

    var illum = a.illum_pct;
    var score = 40 + 40 * Math.abs(illum / 100 - 0.5) * 2 * 0.9; // new/full higher
    score = 40 + 36 * Math.pow(Math.abs(illum / 100 - 0.5) * 2, 1.5);
    var lowLight = [];
    if (a.sunrise) lowLight.push({ start: new Date(new Date(a.sunrise).getTime() - 45 * 60000).toISOString(), end: new Date(new Date(a.sunrise).getTime() + 60 * 60000).toISOString() });
    if (a.sunset) lowLight.push({ start: new Date(new Date(a.sunset).getTime() - 60 * 60000).toISOString(), end: new Date(new Date(a.sunset).getTime() + 30 * 60000).toISOString() });
    var overlap = 0;
    majors.forEach(function (m) { lowLight.forEach(function (l) { overlap += overlapMinutes(m, l); }); });
    if (overlap >= 45) score += 12; else if (overlap > 0) score += 6;
    score = Math.round(clamp(score, 0, 100));
    var rating = score >= 80 ? 'Excellent' : score >= 65 ? 'Good' : score >= 50 ? 'Fair' : 'Slow';

    // best window: prefer a major overlapping low light, else the major closest to sunrise/sunset, during daylight-ish hours
    var best = null;
    var all = majors.concat(minors);
    majors.forEach(function (m) {
      var ov = 0; lowLight.forEach(function (l) { ov += overlapMinutes(m, l); });
      if (!best || ov > best.ov) best = { w: m, ov: ov };
    });

    var phase = phaseName(a.phase_angle);
    var note = '';
    var nf = a.next_full_moon ? new Date(a.next_full_moon) : null;
    var nn = a.next_new_moon ? new Date(a.next_new_moon) : null;
    if (nf && (!nn || nf < nn)) note = 'Full moon ' + fmtDayTime(a.next_full_moon);
    else if (nn) note = 'New moon ' + fmtDayTime(a.next_new_moon);

    return {
      phase_name: phase, illum_pct: Math.round(illum), phase_note: note,
      moonrise: a.moonrise, moonset: a.moonset,
      moonrise_label: a.moonrise ? fmtTime(a.moonrise) : 'No moonrise',
      moonset_label: a.moonset ? fmtTime(a.moonset) : 'No moonset',
      sunrise_label: fmtTime(a.sunrise), sunset_label: fmtTime(a.sunset),
      first_light_label: fmtTime(a.first_light), last_light_label: fmtTime(a.last_light),
      majors: majors, minors: minors,
      score: score, rating: rating,
      best: best ? { label: best.w.label, cause: best.w.cause, overlaps_low_light: best.ov > 0 } : null
    };
  }

  // ---------- Water ----------
  function normalPool(ds) {
    var md = ds.slice(5);
    if (md >= '12-01' || md <= '03-31') return { ft: WINTER_POOL, name: 'winter pool' };
    if (md >= '05-01' && md <= '07-04') return { ft: SUMMER_POOL, name: 'summer pool' };
    return { ft: null, name: 'transition (pool moving between winter and summer levels)' };
  }

  function assessWater(w, rain, today) {
    var np = normalPool(today);
    var res = {};
    var pool = (w.lake_pool_ft !== undefined && w.lake_pool_ft !== null) ? w.lake_pool_ft : w.pool_ft;
    res.normal_pool_ft = np.ft; res.normal_pool_name = np.name;
    if (pool !== null && pool !== undefined && np.ft !== null) {
      var diff = Math.round((pool - np.ft) * 100) / 100;
      res.diff_from_normal_ft = diff;
      if (diff <= -1.0) res.level_status = 'Low';
      else if (diff >= 2.0) res.level_status = 'High';
      else res.level_status = 'Normal';
      var sign = diff > 0 ? '+' : (diff < 0 ? '-' : '');
      res.level_text = res.level_status + ' for ' + np.name + ' (' + sign + Math.abs(diff).toFixed(2) + ' ft vs ' + np.ft.toFixed(1) + ' ft)';
    } else {
      res.level_status = 'Unknown';
      res.level_text = 'Normal pool comparison unavailable';
    }
    // clarity
    var ekl = w.ekl || {};
    var disch = ekl.discharge_cfs !== undefined ? ekl.discharge_cfs : (w.outflow_24h_avg_cfs || null);
    res.discharge_cfs = disch;
    var r72 = rain.total_72h_in;
    var fut = rain.forecast_next_3d_in;
    var clarity, why = [];
    if (ekl.clarity) {
      clarity = ekl.clarity;
      why.push('TVA clarity reading via Explore Kentucky Lake: ' + ekl.clarity + (ekl.as_of ? ' (as of ' + ekl.as_of + ')' : ''));
    } else {
      clarity = null;
    }
    why.push('Rain near Linton past 72 hrs: ' + r72.toFixed(2) + ' in');
    if (disch !== null) why.push('Barkley discharge ' + Number(disch).toLocaleString('en-US') + ' cfs' + (ekl.discharge_rating ? ' (' + ekl.discharge_rating.toLowerCase() + ')' : ''));
    var risk;
    var c = (clarity || '').toLowerCase();
    if (c.indexOf('muddy') >= 0 || c.indexOf('chocolate') >= 0) risk = 'Muddy';
    else if (c.indexOf('stain') >= 0) risk = 'Stained';
    else if (c === 'normal' || c === 'clear') risk = 'Clear';
    else {
      risk = (r72 >= 1.5 || (disch !== null && disch >= 60000)) ? 'Muddy' : ((r72 >= 0.5 || (disch !== null && disch >= 30000)) ? 'Stained' : 'Clear');
      why.push('No official clarity reading available, estimated from rainfall and discharge');
    }
    if (fut >= 0.75 && risk !== 'Muddy') { risk = risk === 'Clear' ? 'Stained' : 'Muddy'; why.push('Rain forecast next 3 days: ' + fut.toFixed(2) + ' in, runoff may add stain'); }
    else if (fut >= 0.25) { why.push('Rain forecast next 3 days: ' + fut.toFixed(2) + ' in'); }
    res.clarity_official = clarity;
    res.clarity_risk = risk;
    res.clarity_why = why;
    return res;
  }

  // ---------- Scores ----------
  function comfortScore(wd) {
    var s = 100, reasons = [];
    var fl = wd.feels_low_f, fh = wd.feels_high_f;
    if (fl < 20) { s -= 35; reasons.push('feels like ' + fl + '°F early'); }
    else if (fl < 32) { s -= 25; reasons.push('feels like ' + fl + '°F early'); }
    else if (fl < 40) { s -= 12; reasons.push('cold start, feels like ' + fl + '°F'); }
    else if (fl < 50) { s -= 5; }
    if (fh >= 95) { s -= 25; reasons.push('hot'); }
    else if (fh >= 88) { s -= 12; reasons.push('warm'); }
    var w = wd.daylight_wind_kt, g = wd.daylight_gust_kt;
    if (w > 25) { s -= 40; reasons.push('strong wind ' + w + ' kt'); }
    else if (w > 20) { s -= 30; reasons.push('strong wind ' + w + ' kt'); }
    else if (w > 15) { s -= 20; reasons.push('wind ' + w + ' kt'); }
    else if (w > 10) { s -= 10; reasons.push('breeze ' + w + ' kt'); }
    if (g > 35) { s -= 25; reasons.push('gusts ' + g + ' kt'); }
    else if (g > 28) { s -= 15; reasons.push('gusts ' + g + ' kt'); }
    else if (g > 22) { s -= 8; reasons.push('gusts ' + g + ' kt'); }
    var p = wd.pop_max, amt = wd.precip_in;
    if (p >= 70 || amt >= 0.5) { s -= 25; reasons.push(p + '% rain chance'); }
    else if (p >= 40 || amt >= 0.2) { s -= 12; reasons.push(p + '% rain chance'); }
    else if (p >= 20) { s -= 5; }
    if (wd.worst_code >= 95) { s -= 15; reasons.push('thunderstorms'); }
    s = Math.round(clamp(s, 0, 100));
    var label = s >= 85 ? 'Great' : s >= 70 ? 'Good' : s >= 55 ? 'Fair' : s >= 40 ? 'Bundle Up' : 'Rough';
    if (label === 'Bundle Up' && fl >= 50) label = 'Fair';
    return { score: s, label: label, reasons: reasons };
  }

  function fishScore(wd, sol, w, wa, dayIndex) {
    var s = 70, reasons = [];
    var diff = wa.diff_from_normal_ft;
    if (diff !== undefined && diff !== null) {
      var ad = Math.abs(diff);
      if (ad <= 1.0) { s += 8; reasons.push('level near ' + wa.normal_pool_name); }
      else if (ad <= 2.0) { s += 2; }
      else if (ad <= 3.0) { s -= 8; reasons.push('level ' + Math.abs(diff).toFixed(1) + ' ft off normal'); }
      else { s -= 18; reasons.push('level ' + Math.abs(diff).toFixed(1) + ' ft off normal'); }
    }
    var c24 = w.change_24h_ft;
    if (c24 !== null && c24 !== undefined) {
      var a24 = Math.abs(c24);
      if (a24 <= 0.2) { s += 6; reasons.push('level steady'); }
      else if (a24 <= 0.5) { s += 2; }
      else if (a24 <= 1.0) { s -= 6; reasons.push('level moving ' + a24.toFixed(2) + ' ft/day'); }
      else { s -= 14; reasons.push('level moving ' + a24.toFixed(2) + ' ft/day'); }
    }
    var d = wa.discharge_cfs;
    if (d !== null && d !== undefined) {
      if (d < 15000) { s += 4; }
      else if (d < 30000) { s += 0; }
      else if (d < 50000) { s -= 6; reasons.push('above-average current'); }
      else { s -= 14; reasons.push('strong current'); }
    }
    var cr = wa.clarity_risk;
    if (cr === 'Clear') { s += 6; }
    else if (cr === 'Stained') { s -= 2; reasons.push('stained water'); }
    else if (cr === 'Muddy') { s -= 10; reasons.push('muddy water'); }
    var pt = wd.pressure.trend, pc = wd.pressure.change_6a_6p_inhg;
    if (pt === 'Steady') { s += 4; reasons.push('steady barometer'); }
    else if (pt === 'Falling') { if (pc <= -0.15) { s -= 4; reasons.push('barometer falling fast'); } else { s += 3; reasons.push('barometer falling slowly'); } }
    else if (pt === 'Rising') { if (pc >= 0.15) { s -= 6; reasons.push('barometer rising fast'); } else { s -= 2; } }
    var wt = w.water_temp_f;
    if (wt !== null && wt !== undefined) {
      if (wt >= 45 && wt <= 75) { s += 3; }
      else if (wt < 40) { s -= 5; reasons.push('cold water ' + r0(wt) + '°F'); }
    }
    s += Math.round((sol.score - 60) * 0.25);
    if (sol.rating === 'Excellent') reasons.push('strong solunar');
    var g = wd.daylight_gust_kt;
    if (g > 30) { s -= 12; reasons.push('gusts ' + g + ' kt'); }
    else if (g > 22) { s -= 6; reasons.push('gusts ' + g + ' kt'); }
    if (wd.worst_code >= 95) { s -= 8; reasons.push('thunderstorms'); }
    else if (wd.precip_in >= 0.5) { s -= 5; reasons.push('heavy rain'); }
    s = Math.round(clamp(s, 0, 100));
    var label = s >= 85 ? 'Prime' : s >= 70 ? 'Good' : s >= 55 ? 'Fair' : 'Tough';
    return { score: s, label: label, reasons: reasons };
  }

  function signed(x, digits) {
    if (x === null || x === undefined) return 'n/a';
    return (x > 0 ? '+' : (x < 0 ? '-' : '')) + Math.abs(x).toFixed(digits === undefined ? 2 : digits);
  }

  function bottomLine(day, w, wa) {
    var wd = day.weather, sol = day.solunar;
    var parts = [];
    var pv = (w.lake_pool_ft !== undefined && w.lake_pool_ft !== null) ? w.lake_pool_ft : w.pool_ft;
    var lvl = pv !== null && pv !== undefined ? pv.toFixed(2) + ' ft' : 'unavailable';
    var tr = (w.lake_trend_24h || w.trend_24h || '').toLowerCase();
    parts.push('Water ' + lvl + ' and ' + tr + ' (' + (wa.level_status || '').toLowerCase() + ' for ' + wa.normal_pool_name + ')' + (wa.clarity_risk ? ' and ' + wa.clarity_risk.toLowerCase() : '') + '.');
    var wx = wd.sky + ', ' + wd.low_f + '°F to ' + wd.high_f + '°F, wind ' + wd.daylight_wind_text;
    if (wd.pop_max >= 20) wx += ', ' + wd.pop_max + '% rain chance';
    parts.push(wx + '.');
    if (sol.best) parts.push('Best solunar window ' + sol.best.label + ' (' + sol.best.cause.toLowerCase() + ').');
    parts.push('Comfort ' + day.comfort.label.toLowerCase() + ' and fishing ' + day.fish.label.toLowerCase() + '.');
    return parts.join(' ');
  }

  // ---------- Build ----------
  function build(input) {
    var raw = input.raw;
    var om = raw.open_meteo;
    var rows = hourlyRows(om);
    var dates = raw.dates;
    var today = dates[0];
    var rain = rainfall(rows, today);
    var water = JSON.parse(JSON.stringify(raw.cwms_water || {}));
    var wa = assessWater(water, rain, today);
    var days = dates.map(function (ds, i) {
      var a = raw.astro.filter(function (x) { return x.date === ds; })[0];
      var wd = weatherDay(rows, ds, a);
      var sol = solunarDay(a);
      var day = { date: ds, label: dayLabel(ds), weather: wd, solunar: sol, astro: a };
      day.comfort = comfortScore(wd);
      day.fish = fishScore(wd, sol, water, wa, i);
      day.bottom_line = bottomLine(day, water, wa);
      return day;
    });
    return {
      app: 'Fishing App',
      location: raw.location,
      updated_iso: input.updated_iso,
      updated_label: input.updated_label,
      water: water,
      water_assessment: wa,
      rain: rain,
      days: days,
      nws: raw.nws,
      report: input.report || null,
      notes: raw.notes || [],
      units: { wind: 'kt' }
    };
  }

  function withTZ(tz, fn) {
    var prev = TZ;
    TZ = tz || prev;
    try { return fn(); } finally { TZ = prev; }
  }

  var api = { withTZ: withTZ, hourlyRows: hourlyRows, weatherDay: weatherDay, rainfall: rainfall,
    solunarDay: solunarDay, comfortScore: comfortScore, build: build, fmtTime: fmtTime, fmtDayTime: fmtDayTime, fmtShortDate: fmtShortDate, ctDateStr: ctDateStr,
    addDays: addDays, LAT: LAT, LON: LON, compass: compass, signed: signed, phaseName: phaseName, dayLabel: dayLabel };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FishingCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
