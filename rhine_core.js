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
        tz: TZ
      };
    });
  }

  var api = { buildRhine: buildRhine, riverStatus: riverStatus, LAT: LAT, LON: LON, TZ: TZ, dateInTZ: dateInTZ, mph: mph };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.RhineCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
