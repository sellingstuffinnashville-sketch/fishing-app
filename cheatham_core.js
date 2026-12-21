/*
 * Cheatham Dam, TN / Cumberland River fishing forecast core (striped bass and white bass).
 * Reuses the Linton weather, rainfall, solunar and comfort formulas from fishing_core.js (Central Time)
 * and adds dam conditions (pool, tailwater, discharge, generation), clarity estimate and the
 * Lock A (upriver) vs North Side tailwater (downriver) ramp decision.
 * Shared by update_data.py (via Node) and the browser Refresh button.
 */
(function (root) {
  'use strict';

  var C = (typeof module !== 'undefined' && module.exports) ? require('./fishing_core.js') : root.FishingCore;
  var TZ = 'America/Chicago';
  var FULL_POOL = 385.0;    // USACE / TWRA full (normal) pool, ft
  var WINTER_POOL = 384.0;  // TWRA Cheatham Reservoir page: winter pool 384 ft

  function r0(x) { return (x === null || x === undefined || isNaN(x)) ? null : Math.round(x); }
  function r1(x) { return (x === null || x === undefined || isNaN(x)) ? null : Math.round(x * 10) / 10; }
  function r2(x) { return (x === null || x === undefined || isNaN(x)) ? null : Math.round(x * 100) / 100; }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function comma(x) { return (x === null || x === undefined || isNaN(x)) ? 'n/a' : Math.round(x).toLocaleString('en-US'); }

  // Local CT date and hour of an epoch ms
  function ctDH(ms) {
    var f = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false });
    var o = {};
    f.formatToParts(new Date(ms)).forEach(function (p) { o[p.type] = p.value; });
    var h = parseInt(o.hour, 10); if (h === 24) h = 0;
    return { date: o.year + '-' + o.month + '-' + o.day, hour: h };
  }
  function h12(h) { var x = h % 12; if (x === 0) x = 12; return x + (h < 12 || h === 24 ? ' AM' : ' PM'); }
  // CWMS hourly values are stamped at the end of the hour: stamp 07:00 = hour 6 AM - 7 AM
  function hourRange(endHour) {
    var s = endHour - 1, e = endHour;
    var sa = s < 12 ? 'AM' : 'PM', ea = (e % 24) < 12 ? 'AM' : 'PM';
    var s12 = s % 12 === 0 ? 12 : s % 12, e12 = e % 12 === 0 ? 12 : e % 12;
    return sa === ea ? s12 + '-' + e12 + ' ' + ea : s12 + ' ' + sa + '-' + e12 + ' ' + ea;
  }
  function unitsFromFlow(cfs) {
    if (cfs === null || cfs === undefined) return null;
    if (cfs < 3500) return 0;
    if (cfs < 10500) return 1;
    if (cfs < 17500) return 2;
    return 3;
  }

  // ---------- Dam assessment ----------
  function poolStatus(pool) {
    if (pool === null || pool === undefined) return { status: 'Unknown', text: 'Pool elevation unavailable' };
    var d = pool - FULL_POOL;
    if (pool >= FULL_POOL + 3) return { status: 'High', text: r1(d) + ' ft above full pool' };
    if (pool > FULL_POOL + 0.75) return { status: 'Above full pool', text: r1(d) + ' ft above full pool' };
    if (pool >= WINTER_POOL - 0.75) return { status: 'Normal', text: (d >= 0 ? '+' : '') + r2(d) + ' ft vs full pool ' + FULL_POOL.toFixed(1) + ' ft (winter pool ' + WINTER_POOL.toFixed(1) + ' ft)' };
    if (pool >= WINTER_POOL - 2.5) return { status: 'Low', text: r2(WINTER_POOL - pool) + ' ft below winter pool ' + WINTER_POOL.toFixed(1) + ' ft' };
    return { status: 'Very low', text: r2(WINTER_POOL - pool) + ' ft below winter pool ' + WINTER_POOL.toFixed(1) + ' ft' };
  }

  function flowLevel(q) {
    if (q === null || q === undefined) return { level: 'Unknown', text: 'Discharge unavailable' };
    if (q < 3000) return { level: 'Low', text: 'Little or no generation, light current below the dam' };
    if (q < 12000) return { level: 'Light', text: 'About one unit of generation, moderate current below the dam' };
    if (q < 25000) return { level: 'Moderate', text: 'About two to three units of generation, steady current below the dam' };
    if (q < 45000) return { level: 'Strong', text: 'Heavy generation, strong current below the dam' };
    return { level: 'Very strong', text: 'Very high discharge, heavy current below the dam' };
  }

  function clarityEstimate(rain, dam) {
    var why = [];
    var total = rain ? rain.total_72h_in : null;
    var risk;
    if (total === null || total === undefined) { risk = 'Unknown'; why.push('Rainfall data unavailable.'); }
    else if (total < 0.5) { risk = 'Likely clear to light stain'; why.push(total.toFixed(2) + ' in of rain near the dam in the past 72 hrs.'); }
    else if (total < 1.5) { risk = 'Likely stained'; why.push(total.toFixed(2) + ' in of rain near the dam in the past 72 hrs.'); }
    else { risk = 'Likely muddy'; why.push(total.toFixed(2) + ' in of rain near the dam in the past 72 hrs.'); }
    var q = dam.discharge_cfs;
    if (q !== null && q !== undefined && q >= 45000) { why.push('High discharge (' + comma(q) + ' cfs) keeps silt stirred up.'); if (risk === 'Likely clear to light stain') risk = 'Likely stained'; }
    if (dam.inflow_24h_avg_cfs !== null && dam.inflow_24h_avg_cfs !== undefined && dam.inflow_24h_avg_cfs >= 45000) {
      why.push('High inflow (' + comma(dam.inflow_24h_avg_cfs) + ' cfs 24 hr avg) brings runoff into the pool.');
      if (risk === 'Likely clear to light stain') risk = 'Likely stained';
    }
    if (dam.spillway_cfs !== null && dam.spillway_cfs !== undefined && dam.spillway_cfs > 0) why.push('Spillway is passing ' + comma(dam.spillway_cfs) + ' cfs.');
    why.push('Estimate only: no live clarity or turbidity sensor is published at Cheatham Dam.');
    return { risk: risk, why: why };
  }

  // ---------- Hourly generation / release schedule ----------
  function scheduleDays(fc, dates) {
    var flow = (fc && fc.flow) || [], spill = (fc && fc.spill) || [], gen = (fc && fc.gen_mw) || [];
    var spillMap = {}, genMap = {};
    spill.forEach(function (v) { spillMap[v[0]] = v[1]; });
    gen.forEach(function (v) { genMap[v[0]] = v[1]; });
    return dates.map(function (ds) {
      var hours = [];
      flow.forEach(function (v) {
        var p = ctDH(v[0]);
        var d = p.date, endH = p.hour;
        if (endH === 0) { d = C.addDays(p.date, -1); endH = 24; }
        if (d !== ds) return;
        hours.push({ end_hour: endH, range: hourRange(endH), flow_cfs: r0(v[1]),
          spill_cfs: spillMap[v[0]] !== undefined ? r0(spillMap[v[0]]) : null,
          mw: genMap[v[0]] !== undefined ? r0(genMap[v[0]]) : null,
          units: unitsFromFlow(v[1]) });
      });
      hours.sort(function (a, b) { return a.end_hour - b.end_hour; });
      var blocks = [];
      hours.forEach(function (h) {
        var last = blocks[blocks.length - 1];
        if (last && last.flow_cfs === h.flow_cfs && last.spill_cfs === h.spill_cfs && last.end_hour === h.end_hour - 1) {
          if (last.mw !== h.mw) last.mw = null;
          last.end_hour = h.end_hour;
          last.range = hourRange2(last.start_hour, last.end_hour);
        } else {
          blocks.push({ start_hour: h.end_hour - 1, end_hour: h.end_hour, range: h.range, flow_cfs: h.flow_cfs, spill_cfs: h.spill_cfs, mw: h.mw, units: h.units });
        }
      });
      var flows = hours.map(function (h) { return h.flow_cfs; }).filter(function (x) { return x !== null; });
      var daylight = hours.filter(function (h) { return h.end_hour >= 7 && h.end_hour <= 18; });
      var changes = [];
      for (var i = 1; i < blocks.length; i++) {
        if (blocks[i].flow_cfs !== null && blocks[i - 1].flow_cfs !== null && blocks[i].flow_cfs !== blocks[i - 1].flow_cfs) {
          changes.push({ at: h12(blocks[i].start_hour), from_cfs: blocks[i - 1].flow_cfs, to_cfs: blocks[i].flow_cfs, up: blocks[i].flow_cfs > blocks[i - 1].flow_cfs });
        }
      }
      return {
        date: ds, hours: hours, blocks: blocks, changes: changes,
        min_cfs: flows.length ? Math.min.apply(null, flows) : null,
        max_cfs: flows.length ? Math.max.apply(null, flows) : null,
        daylight_min_cfs: daylight.length ? Math.min.apply(null, daylight.map(function (h) { return h.flow_cfs; })) : null,
        daylight_max_cfs: daylight.length ? Math.max.apply(null, daylight.map(function (h) { return h.flow_cfs; })) : null,
        spill_max_cfs: hours.length ? Math.max.apply(null, hours.map(function (h) { return h.spill_cfs || 0; })) : null,
        mw_total: hours.length ? hours.reduce(function (a, h) { return a + (h.mw || 0); }, 0) : null
      };
    });
  }
  function hourRange2(s, e) {
    var sa = s < 12 ? 'AM' : 'PM', ea = (e === 24 || e < 12) ? 'AM' : 'PM';
    var s12 = s % 12 === 0 ? 12 : s % 12, e12 = e % 12 === 0 ? 12 : e % 12;
    return sa === ea && e !== 24 ? s12 + '-' + e12 + ' ' + ea : s12 + ' ' + sa + '-' + e12 + ' ' + ea;
  }

  // ---------- Ramp decision ----------
  function rampDecision(dam, ps, fl, cl, schedToday) {
    var q = dam.discharge_cfs;
    var spill = dam.spillway_cfs || 0;
    var up = { callouts: [], status: 'Good' }, down = { callouts: [], status: 'Good' };
    // Upriver pool side (Lock A)
    up.callouts.push(ps.status === 'Normal' ? 'Pool at normal level (' + (dam.pool_ft !== null && dam.pool_ft !== undefined ? dam.pool_ft.toFixed(2) : 'n/a') + ' ft), ramp usable.'
      : (ps.status === 'Unknown' ? 'Pool level unavailable.' : 'Pool ' + ps.status.toLowerCase() + ': ' + ps.text + '.'));
    if (ps.status === 'Low' || ps.status === 'Very low') up.status = ps.status === 'Low' ? 'Caution' : 'Bad';
    if (ps.status === 'High') up.status = 'Caution';
    up.callouts.push('Pool side: current is slower than the tailwater. Generation pulls water toward the dam.');
    if (dam.pool_change_24h_ft !== null && dam.pool_change_24h_ft !== undefined && Math.abs(dam.pool_change_24h_ft) >= 1) {
      up.callouts.push('Pool moved ' + C.signed(dam.pool_change_24h_ft) + ' ft in 24 hrs.');
      if (up.status === 'Good') up.status = 'Caution';
    }
    // Downriver tailwater side (North Side)
    if (dam.tailwater_ft !== null && dam.tailwater_ft !== undefined) {
      var tw = 'Tailwater ' + dam.tailwater_ft.toFixed(2) + ' ft';
      if (dam.tailwater_change_24h_ft !== null && dam.tailwater_change_24h_ft !== undefined) tw += ' (' + C.signed(dam.tailwater_change_24h_ft) + ' ft in 24 hrs)';
      down.callouts.push(tw + '.');
    } else down.callouts.push('Tailwater elevation unavailable.');
    if (q !== null && q !== undefined) down.callouts.push('Discharge ' + comma(q) + ' cfs: ' + fl.text + '.');
    if (spill > 0) {
      down.callouts.push('Spillway open (' + comma(spill) + ' cfs): turbulent water and heavy current below the dam. Use extra caution.');
      down.status = 'Caution';
    } else down.callouts.push('No spillway release: all discharge is passing through the turbines.');
    if (fl.level === 'Strong') { if (down.status === 'Good') down.status = 'Caution'; }
    if (fl.level === 'Very strong') down.status = 'Bad';
    if (dam.tailwater_change_24h_ft !== null && dam.tailwater_change_24h_ft !== undefined && Math.abs(dam.tailwater_change_24h_ft) >= 1.5) {
      down.callouts.push('Tailwater moved ' + C.signed(dam.tailwater_change_24h_ft) + ' ft in 24 hrs as generation changed.');
      if (down.status === 'Good') down.status = 'Caution';
    }
    if (schedToday && schedToday.changes && schedToday.changes.length) {
      var ups = schedToday.changes.filter(function (c) { return c.up; });
      if (ups.length) down.callouts.push('Scheduled flow increases today at ' + ups.map(function (c) { return c.at + ' (' + comma(c.from_cfs) + ' to ' + comma(c.to_cfs) + ' cfs)'; }).join(', ') + '. Current picks up below the dam then.');
    }
    if (/muddy/.test(cl.risk)) { down.callouts.push('Muddy water likely.'); up.callouts.push('Muddy water likely.'); }

    var pick, why;
    if (down.status === 'Bad' || ps.status === 'High') { pick = 'up'; why = 'Heavy water below the dam: the pool side at Lock A is the calmer launch.'; }
    else if (up.status === 'Bad') { pick = 'down'; why = 'Pool is low for the Lock A ramp; check depth before launching there.'; }
    else { pick = 'either'; why = 'Both ramps look usable. Pick by where you plan to fish: Lock A for the pool above the dam, North Side for the tailwater below it.'; }
    return { up: up, down: down, pick: pick, why: why };
  }

  // ---------- Fishability for striped bass and white bass at the dam ----------
  function fishScore(wd, sol, dam, cl, dayIndex, sched) {
    var s = 68, reasons = [];
    var q = dam.discharge_cfs;
    if (q !== null && q !== undefined) {
      if (q >= 5000 && q < 30000) { s += 8; reasons.push('generation current moving (' + comma(q) + ' cfs)'); }
      else if (q < 5000) { s -= 2; reasons.push('little current (' + comma(q) + ' cfs)'); }
      else if (q < 50000) { s += 2; reasons.push('strong current (' + comma(q) + ' cfs)'); }
      else { s -= 8; reasons.push('very strong current (' + comma(q) + ' cfs)'); }
    }
    if (sched && sched.daylight_max_cfs !== null && sched.daylight_min_cfs !== null && sched.daylight_max_cfs > sched.daylight_min_cfs) {
      s += 3; reasons.push('scheduled generation changes in daylight');
    }
    var pd = dam.pool_ft !== null && dam.pool_ft !== undefined ? dam.pool_ft - FULL_POOL : null;
    if (pd !== null) {
      if (Math.abs(pd) <= 1.0) { s += 4; reasons.push('pool near normal'); }
      else if (Math.abs(pd) > 3) { s -= 8; reasons.push('pool ' + Math.abs(pd).toFixed(1) + ' ft off normal'); }
    }
    var cr = cl.risk;
    if (/clear/.test(cr)) { s += 4; }
    else if (/stained/.test(cr)) { s += 1; }
    else if (/muddy/.test(cr)) { s -= 6; reasons.push('muddy water likely'); }
    var pt = wd.pressure.trend, pc = wd.pressure.change_6a_6p_inhg;
    if (pt === 'Steady') { s += 3; reasons.push('steady barometer'); }
    else if (pt === 'Falling') { if (pc <= -0.15) { s -= 3; reasons.push('barometer falling fast'); } else { s += 3; reasons.push('barometer falling slowly'); } }
    else if (pt === 'Rising') { if (pc >= 0.15) { s -= 5; reasons.push('barometer rising fast'); } else { s -= 2; } }
    var wt = dam.water_temp_f;
    if (wt !== null && wt !== undefined) {
      if (wt >= 45 && wt <= 70) { s += 4; reasons.push('water ' + r0(wt) + '°F suits winter stripers and whites'); }
      else if (wt >= 40 && wt < 45) { s += 1; }
      else if (wt < 40) { s -= 5; reasons.push('cold water ' + r0(wt) + '°F'); }
      else if (wt > 80) { s -= 8; reasons.push('warm water ' + r0(wt) + '°F'); }
    }
    s += Math.round((sol.score - 60) * 0.25);
    if (sol.rating === 'Excellent') reasons.push('strong solunar');
    var g = wd.daylight_gust_kt;
    if (g > 30) { s -= 12; reasons.push('gusts ' + g + ' kt'); }
    else if (g > 22) { s -= 6; reasons.push('gusts ' + g + ' kt'); }
    if (wd.worst_code >= 95) { s -= 8; reasons.push('thunderstorms'); }
    else if (wd.precip_in >= 0.5) { s -= 4; reasons.push('heavy rain'); }
    s = Math.round(clamp(s, 0, 100));
    var label = s >= 85 ? 'Prime' : s >= 70 ? 'Good' : s >= 55 ? 'Fair' : 'Tough';
    return { score: s, label: label, reasons: reasons };
  }

  function bottomLine(day, dam, fl, ramp, sched) {
    var wd = day.weather, sol = day.solunar;
    var parts = [];
    parts.push('Pool ' + (dam.pool_ft !== null && dam.pool_ft !== undefined ? dam.pool_ft.toFixed(2) : 'n/a') + ' ft, tailwater '
      + (dam.tailwater_ft !== null && dam.tailwater_ft !== undefined ? dam.tailwater_ft.toFixed(2) : 'n/a') + ' ft, discharge '
      + comma(dam.discharge_cfs) + ' cfs (' + fl.level.toLowerCase() + ' flow).');
    if (sched && sched.max_cfs !== null) parts.push('Scheduled release ' + comma(sched.min_cfs) + ' to ' + comma(sched.max_cfs) + ' cfs.');
    parts.push('Wind ' + wd.daylight_wind_text + ' in daylight.');
    if (sol.best) parts.push('Best solunar window ' + sol.best.label + ' (' + sol.best.cause.toLowerCase() + ').');
    parts.push(ramp.pick === 'either' ? 'Both ramps usable.' : (ramp.pick === 'up' ? 'Lock A (pool) is the calmer launch.' : 'North Side tailwater ramp favored.'));
    return parts.join(' ');
  }

  function buildCheatham(input) {
    return C.withTZ(TZ, function () {
      var raw = input.raw;
      var rows = C.hourlyRows(raw.open_meteo);
      var dates = raw.dates;
      var today = dates[0];
      var rain = C.rainfall(rows, today);
      var dam = JSON.parse(JSON.stringify(raw.dam || {}));
      var ps = poolStatus(dam.pool_ft);
      var fl = flowLevel(dam.discharge_cfs);
      var cl = clarityEstimate(rain, dam);
      var sched = scheduleDays(raw.forecast || {}, dates);
      var ramp = rampDecision(dam, ps, fl, cl, sched[0]);
      var days = dates.map(function (ds, i) {
        var a = raw.astro.filter(function (x) { return x.date === ds; })[0];
        var wd = C.weatherDay(rows, ds, a);
        var sol = C.solunarDay(a);
        var day = { date: ds, label: C.dayLabel(ds), weather: wd, solunar: sol, astro: a, schedule: sched[i] };
        day.comfort = C.comfortScore(wd);
        day.fish = fishScore(wd, sol, dam, cl, i, sched[i]);
        day.bottom_line = bottomLine(day, dam, fl, ramp, sched[i]);
        return day;
      });
      return {
        location: raw.location,
        ramps: raw.ramps,
        updated_iso: input.updated_iso,
        updated_label: input.updated_label,
        dam: dam,
        pool_status: ps,
        flow_level: fl,
        clarity: cl,
        ramp_decision: ramp,
        schedule: sched,
        rain: rain,
        days: days,
        nws: raw.nws,
        notes: raw.notes || [],
        tz: TZ,
        benchmarks: { full_pool_ft: FULL_POOL, winter_pool_ft: WINTER_POOL }
      };
    });
  }

  var api = { buildCheatham: buildCheatham, poolStatus: poolStatus, flowLevel: flowLevel, scheduleDays: scheduleDays, rampDecision: rampDecision, LAT: 36.3203039, LON: -87.2220163, TZ: TZ };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CheathamCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
