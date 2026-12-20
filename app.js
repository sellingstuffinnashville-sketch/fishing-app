/* Fishing App front end: renders the saved snapshot, and Refresh pulls live data in the browser. */
(function () {
  'use strict';
  var C = window.FishingCore;
  var DATA = window.FISHING_DATA || null;
  var selected = 0;
  var refreshing = false;

  var ICONS = {
    level: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 15c3-3 6-3 9 0s6 3 9 0" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M3 20c3-3 6-3 9 0s6 3 9 0" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M12 3v8m-3-3 3 3 3-3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    temp: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14.5V5a2 2 0 1 1 4 0v9.5a4 4 0 1 1-4 0z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="12" cy="18" r="1.8" fill="currentColor"/></svg>',
    wind: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21V3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M5 4h13l-3 4 3 4H5z" fill="currentColor"/></svg>',
    baro: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 12l4.5-4.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><path d="M6.5 15.5h1M16.5 15.5h1M12 5v1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    sun: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    moon: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>',
    rain: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 15a4 4 0 0 1 .6-7.95A5.5 5.5 0 0 1 18 9a3.5 3.5 0 0 1-.5 6z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M8 18l-1 3M12 18l-1 3M16 18l-1 3" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    flow: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h13a3 3 0 1 0-3-3M3 12h17M3 16h13a3 3 0 1 1-3 3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    eye: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>',
    cloud: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 18a4 4 0 0 1 .6-7.95A5.5 5.5 0 0 1 18 12a3.5 3.5 0 0 1-.5 6z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>'
  };

  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(x, d) {
    if (x === null || x === undefined || isNaN(x)) return 'n/a';
    return Number(x).toFixed(d === undefined ? 0 : d);
  }
  function comma(x) { return (x === null || x === undefined || isNaN(x)) ? 'n/a' : Math.round(x).toLocaleString('en-US'); }
  function signed(x, d) {
    if (x === null || x === undefined || isNaN(x)) return 'n/a';
    d = d === undefined ? 2 : d;
    return (x > 0 ? '+' : (x < 0 ? '&minus;' : '')) + Math.abs(x).toFixed(d);
  }
  function when(iso) { return iso ? C.fmtDayTime(iso) + ' CT' : 'n/a'; }

  function levelBadge(st) {
    var cls = st === 'Normal' ? 'b-good' : (st === 'Low' || st === 'High' ? 'b-bad' : 'b-info');
    return '<span class="badge ' + cls + '">' + esc(st) + '</span>';
  }
  function clarityBadge(st) {
    var cls = st === 'Clear' ? 'b-good' : (st === 'Stained' ? 'b-warn' : (st === 'Muddy' ? 'b-bad' : 'b-info'));
    return '<span class="badge ' + cls + '">' + esc(st) + '</span>';
  }
  function trendBadge(t) {
    var arrow = t === 'Rising' ? '&#9650; ' : (t === 'Falling' ? '&#9660; ' : '&#8226; ');
    return arrow + esc(t || 'Unknown');
  }
  function scoreCls(label) {
    if (['Great', 'Good', 'Prime'].indexOf(label) >= 0) return 'b-good';
    if (['Fair', 'Bundle Up'].indexOf(label) >= 0) return 'b-warn';
    return 'b-bad';
  }

  function row(icon, k, v) {
    return '<tr><td class="k">' + (icon ? ICONS[icon] : '') + esc(k) + '</td><td class="v">' + v + '</td></tr>';
  }

  function renderWater(d) {
    var w = d.water, wa = d.water_assessment, ekl = w.ekl || {}, rain = d.rain;
    var h = '<section class="card water"><h2>' + ICONS.level + 'Water Conditions</h2>';
    h += '<div class="pool-row"><div><div class="pool">' + num(w.lake_pool_ft, 2) + '<small> ft</small></div>'
      + '<p class="src">Lake Barkley pool elevation &middot; ' + esc(w.lake_pool_source || '') + '</p></div></div>';
    h += '<div class="badges">' + levelBadge(wa.level_status) + clarityBadge(wa.clarity_risk)
      + '<span class="badge b-info">' + trendBadge(w.lake_trend_24h) + ' 24 hrs</span></div>';
    h += '<p class="src">' + esc(wa.level_text) + '</p>';
    h += '<table><tbody>';
    h += row('level', 'Change past 24 hrs', signed(w.lake_change_24h_ft) + ' ft');
    h += row('level', 'Normal ' + esc(wa.normal_pool_name), wa.normal_pool_ft !== null ? num(wa.normal_pool_ft, 1) + ' ft (' + signed(wa.diff_from_normal_ft) + ' ft)' : 'Transition');
    if (w.dover_elev_ft !== undefined && w.dover_elev_ft !== null) {
      h += row('level', 'Dover gauge (' + num(w.dover_distance_mi, 1) + ' mi)', num(w.dover_elev_ft, 2) + ' ft<br><span class="src">' + esc(when(w.dover_elev_time)) + ' &middot; 24 hrs ' + signed(w.dover_change_24h_ft) + ' ft</span>');
    }
    if (w.dam_pool_ft !== undefined && w.dam_pool_ft !== null) {
      h += row('level', 'Barkley Dam pool', num(w.dam_pool_ft, 2) + ' ft<br><span class="src">' + esc(when(w.dam_pool_time)) + ' &middot; 7 days ' + signed(w.dam_change_7d_ft) + ' ft (' + esc((trend_word_safe(w.dam_change_7d_ft))) + ')</span>');
    }
    if (w.dover_change_7d_ft !== undefined && w.dover_change_7d_ft !== null) {
      h += row('level', '7-day trend (Dover)', signed(w.dover_change_7d_ft) + ' ft &middot; ' + trendBadge(w.trend_7d));
    }
    var tw = ekl.tailwater_ft !== undefined ? ekl.tailwater_ft : w.tailwater_ft;
    if (tw !== undefined && tw !== null) {
      h += row('level', 'Tailwater below dam', num(tw, 1) + ' ft' + (ekl.tailwater_change_24h_ft !== undefined ? ' &middot; 24 hrs ' + signed(ekl.tailwater_change_24h_ft, 1) + ' ft' : ''));
    }
    if (ekl.discharge_cfs !== undefined) {
      h += row('flow', 'Discharge (TVA)', comma(ekl.discharge_cfs) + ' cfs' + (ekl.discharge_rating ? ' &middot; ' + esc(ekl.discharge_rating) : ''));
    }
    if (w.outflow_cfs !== undefined && w.outflow_cfs !== null) {
      h += row('flow', 'Dam outflow, hourly', comma(w.outflow_cfs) + ' cfs<br><span class="src">' + esc(when(w.outflow_time)) + ' &middot; 24 hr avg ' + comma(w.outflow_24h_avg_cfs) + ' cfs</span>');
    }
    if (w.inflow_24h_avg_cfs !== undefined && w.inflow_24h_avg_cfs !== null) {
      h += row('flow', 'Inflow, 24 hr avg', comma(w.inflow_24h_avg_cfs) + ' cfs');
    }
    h += row('temp', 'Water temp', w.water_temp_f !== null && w.water_temp_f !== undefined
      ? num(w.water_temp_f, 1) + '&deg;F' + (w.water_temp_change_24h_f !== null && w.water_temp_change_24h_f !== undefined ? ' &middot; 24 hrs ' + signed(w.water_temp_change_24h_f, 1) + '&deg;F' : '')
        + '<br><span class="src">' + esc(w.water_temp_source) + ', ' + num(w.water_temp_distance_mi, 1) + ' mi from Linton &middot; ' + esc(when(w.water_temp_time)) + '</span>'
      : 'Unavailable');
    h += row('rain', 'Rain near Linton, 72 hrs', num(rain.total_72h_in, 2) + ' in<br><span class="src">' + rain.days.map(function (x) { return esc(x.label) + ' ' + num(x.precip_in, 2) + ' in'; }).join(' &middot; ') + '</span>');
    h += '</tbody></table>';
    h += '<h3>' + ICONS.eye + ' Clarity &amp; mud risk: ' + esc(wa.clarity_risk) + '</h3><ul class="why">';
    (wa.clarity_why || []).forEach(function (x) { h += '<li>' + esc(x) + '</li>'; });
    h += '</ul>';
    if (ekl.generation && ekl.generation.length) {
      h += '<h3>Barkley generation schedule</h3><ul class="why">';
      ekl.generation.forEach(function (g) { h += '<li>' + esc(g) + '</li>'; });
      h += '</ul><p class="src">From TVA via Explore Kentucky Lake' + (ekl.as_of ? ', as of ' + esc(ekl.as_of) : '') + '</p>';
    }
    h += '</section>';
    return h;
  }
  function trend_word_safe(x) {
    if (x === null || x === undefined) return 'unknown';
    return x > 0.3 ? 'rising' : (x < -0.3 ? 'falling' : 'steady');
  }

  function renderTabs(d) {
    var h = '<div class="tabs" role="tablist">';
    d.days.forEach(function (day, i) {
      h += '<button class="tab" role="tab" type="button" data-i="' + i + '" aria-selected="' + (i === selected) + '">' + esc(day.label.weekday) + '<small>' + esc(day.label.date) + '</small></button>';
    });
    return h + '</div>';
  }

  function renderSummary(d) {
    var day = d.days[selected], w = day.weather, s = day.solunar;
    var wt = d.water, wa = d.water_assessment;
    var h = '<section class="card summary" id="summary"><h2>' + esc(day.label.weekday) + ', ' + esc(day.label.date) + ' Summary</h2>';
    h += '<div class="scores">'
      + '<div class="score"><div class="t">Comfortability</div><div class="n">' + day.comfort.score + '<small>/100</small></div><div class="l badge ' + scoreCls(day.comfort.label) + '">' + esc(day.comfort.label) + '</div></div>'
      + '<div class="score"><div class="t">Fishability</div><div class="n">' + day.fish.score + '<small>/100</small></div><div class="l badge ' + scoreCls(day.fish.label) + '">' + esc(day.fish.label) + '</div></div>'
      + '</div>';
    h += '<p class="bottom">' + esc(day.bottom_line) + '</p>';
    function chip(icon, k, v, extra) {
      return '<div class="chip"><div class="k">' + ICONS[icon] + esc(k) + '</div><div class="v">' + v + '</div>' + (extra || '') + '</div>';
    }
    h += '<div class="chips">';
    h += chip('level', 'Pool level', num(wt.lake_pool_ft, 2) + ' ft', '<div class="chip-badges">' + levelBadge(wa.level_status) + clarityBadge(wa.clarity_risk) + '</div>');
    h += chip('temp', 'Water temp', wt.water_temp_f !== null && wt.water_temp_f !== undefined ? num(wt.water_temp_f, 1) + '&deg;F' : 'n/a', '<div class="chip-note">Dover gauge</div>');
    h += chip('temp', 'Air high / low', num(w.high_f) + '&deg; / ' + num(w.low_f) + '&deg;F', '<div class="chip-note">Feels ' + num(w.feels_high_f) + '&deg; / ' + num(w.feels_low_f) + '&deg;</div>');
    h += chip('wind', 'Wind', esc(w.daylight_wind_dir) + ' ' + num(w.daylight_wind_kt) + ' kt', '<div class="chip-note">Gusts ' + num(w.daylight_gust_kt) + ' kt</div>');
    h += chip('moon', 'Best solunar', s.best ? esc(s.best.label) : 'n/a', '<div class="chip-note">' + esc(s.rating) + ' &middot; ' + esc(s.phase_name) + '</div>');
    h += chip('rain', 'Rain chance', num(w.pop_max) + '%', '<div class="chip-note">' + esc(w.sky) + '</div>');
    h += '</div>';
    var rs = [];
    if (day.comfort.reasons.length) rs.push('Comfort: ' + day.comfort.reasons.join(', '));
    if (day.fish.reasons.length) rs.push('Fishing: ' + day.fish.reasons.join(', '));
    if (rs.length) { h += '<ul class="why">' + rs.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'; }
    h += '</section>';
    return h;
  }

  function renderWeather(d) {
    var day = d.days[selected], w = day.weather, s = day.solunar;
    var h = '<section class="card" id="weather"><h2>' + ICONS.temp + 'Weather &middot; ' + esc(day.label.short) + '</h2><div class="grid2">';
    function kv(icon, k, v) { return '<div class="kv"><div class="k">' + ICONS[icon] + esc(k) + '</div><div class="v">' + v + '</div></div>'; }
    h += kv('cloud', 'Sky', esc(w.sky));
    h += kv('temp', 'High / Low', num(w.high_f) + '&deg;F / ' + num(w.low_f) + '&deg;F');
    h += kv('temp', 'Feels like high / low', num(w.feels_high_f) + '&deg;F / ' + num(w.feels_low_f) + '&deg;F');
    h += kv('wind', 'Wind (daylight max)', esc(w.daylight_wind_text));
    h += kv('baro', 'Pressure midday', num(w.pressure.midday_inhg, 2) + ' inHg');
    h += kv('baro', 'Pressure trend 6 AM - 6 PM', trendBadge(w.pressure.trend) + ' (' + signed(w.pressure.change_6a_6p_inhg) + ')');
    h += kv('rain', 'Rain chance / amount', num(w.pop_max) + '% / ' + num(w.precip_in, 2) + ' in');
    h += kv('cloud', 'Cloud cover / humidity', num(w.cloud_avg) + '% / ' + num(w.humidity_avg) + '%');
    h += '</div>';
    h += '<h3>Morning &middot; Midday &middot; Evening</h3><table><thead><tr><th>Time</th><th>Air / Feels</th><th>Wind</th><th>Rain</th></tr></thead><tbody>';
    w.snapshots.forEach(function (x) {
      h += '<tr><td class="k">' + esc(x.label) + '<br><span class="src">' + esc(x.sky) + '</span></td><td class="v">' + num(x.temp_f) + '&deg; / ' + num(x.feels_f) + '&deg;</td><td class="v">' + esc(x.wind_text) + '</td><td class="v">' + num(x.pop) + '%</td></tr>';
    });
    h += '</tbody></table><p class="src">Wind in knots (kt). Forecast: Open-Meteo.</p></section>';
    return h;
  }

  function renderSolunar(d) {
    var day = d.days[selected], s = day.solunar;
    var h = '<section class="card" id="solunar"><h2>' + ICONS.moon + 'Solunar &amp; Moon &middot; ' + esc(day.label.short) + '</h2>';
    h += '<div class="sol-row"><span class="lab">Solunar rating</span><span class="val">' + esc(s.rating) + ' (' + s.score + '/100)</span></div>';
    h += '<h3>Major periods (about 2 hrs)</h3>';
    if (!s.majors.length) h += '<p class="src">None in this day</p>';
    s.majors.forEach(function (m) { h += '<div class="win major"><span>' + esc(m.cause) + '</span><span class="val">' + esc(m.label) + '</span></div>'; });
    h += '<h3>Minor periods (about 1 hr)</h3>';
    if (!s.minors.length) h += '<p class="src">None in this day</p>';
    s.minors.forEach(function (m) { h += '<div class="win minor"><span>' + esc(m.cause) + '</span><span class="val">' + esc(m.label) + '</span></div>'; });
    h += '<h3>Moon &amp; sun times</h3>';
    h += '<div class="sol-row"><span class="lab">Moon phase</span><span class="val">' + esc(s.phase_name) + ' &middot; ' + num(s.illum_pct) + '% lit</span></div>';
    if (s.phase_note) h += '<div class="sol-row"><span class="lab">Next phase</span><span class="val">' + esc(s.phase_note) + ' CT</span></div>';
    h += '<div class="sol-row"><span class="lab">Moonrise / Moonset</span><span class="val">' + esc(s.moonrise_label) + ' / ' + esc(s.moonset_label) + '</span></div>';
    h += '<div class="sol-row"><span class="lab">First light / Sunrise</span><span class="val">' + esc(s.first_light_label) + ' / ' + esc(s.sunrise_label) + '</span></div>';
    h += '<div class="sol-row"><span class="lab">Sunset / Last light</span><span class="val">' + esc(s.sunset_label) + ' / ' + esc(s.last_light_label) + '</span></div>';
    h += '<p class="src">All times Central. First light and last light are civil twilight.</p></section>';
    return h;
  }

  function renderDetails(d) {
    return renderSolunar(d) + renderWeather(d) + renderWater(d);
  }

  function renderReport(d) {
    var r = d.report;
    if (!r) return '';
    return '<section class="card report"><h2>Recent Lake Barkley Fishing Report</h2>'
      + '<p style="margin:0 0 6px;font-weight:800">' + esc(r.title) + '</p>'
      + '<p class="src" style="margin:0 0 6px">' + esc(r.author) + ' &middot; ' + esc(r.date_label) + ' &middot; ' + esc(r.source) + '</p>'
      + '<p style="margin:0 0 6px">' + esc(r.summary) + '.</p>'
      + '<p style="margin:0"><a href="' + esc(r.url) + '" target="_blank" rel="noopener">Read the report</a></p></section>';
  }

  function renderFoot(d) {
    var w = d.water, ekl = w.ekl || {}, src = d.source_status || {};
    var h = '<h2>Data Sources &amp; Notes</h2><ul>';
    h += '<li>Lake Barkley pool, discharge, clarity, generation: TVA figures published by <a href="https://www.explorekentuckylake.com/lake-levels/" target="_blank" rel="noopener">Explore Kentucky Lake</a>' + (ekl.as_of ? ' (as of ' + esc(ekl.as_of) + ')' : '') + (src.ekl ? ' &middot; ' + esc(src.ekl) : '') + '.</li>';
    h += '<li>Dam pool, outflow, inflow, tailwater: USACE CWMS, Barkley Lock &amp; Dam (BAHK2), hourly.</li>';
    h += '<li>Dover gauge elevation and water temperature: USACE CWMS, Cumberland River at Dover, TN (DOVT1), ' + num(w.dover_distance_mi, 1) + ' mi from Linton. No live water temperature sensor is published at Linton.</li>';
    h += '<li>Weather and rainfall: Open-Meteo forecast for ' + d.location.lat.toFixed(4) + ', ' + d.location.lon.toFixed(4) + '.</li>';
    h += '<li>Sun, moon and solunar: computed for the Linton Park ramp with Astronomy Engine. Location from the Google Maps pin for Linton Park (plus code M3QQ+2Q).</li>';
    h += '<li>Seasonal normal: winter pool 354.0 ft (Dec 1 - Mar 31), summer pool 359.0 ft (May 1 - Jul 4).</li>';
    h += '<li>Snapshot built ' + esc(d.updated_label) + '.' + (d.refreshed_label ? ' Last browser refresh ' + esc(d.refreshed_label) + '.' : '') + '</li>';
    h += '</ul>';
    document.getElementById('foot').innerHTML = h;
  }

  function render() {
    var app = document.getElementById('app');
    if (!DATA || !DATA.days) { app.innerHTML = '<p class="err">Data did not load. Tap Refresh.</p>'; return; }
    if (selected >= DATA.days.length) selected = 0;
    document.getElementById('updated').textContent = 'Updated ' + DATA.updated_label + (DATA.refreshed_label ? ' · Refreshed ' + DATA.refreshed_label : '');
    app.innerHTML = renderTabs(DATA) + '<div id="summary-wrap">' + renderSummary(DATA) + '</div>' + renderReport(DATA)
      + '<div id="details">' + renderDetails(DATA) + '</div>';
    Array.prototype.forEach.call(app.querySelectorAll('.tab'), function (b) {
      b.addEventListener('click', function () {
        selected = +b.getAttribute('data-i');
        Array.prototype.forEach.call(app.querySelectorAll('.tab'), function (x) { x.setAttribute('aria-selected', String(+x.getAttribute('data-i') === selected)); });
        document.getElementById('summary-wrap').innerHTML = renderSummary(DATA);
        document.getElementById('details').innerHTML = renderDetails(DATA);
      });
    });
    renderFoot(DATA);
  }

  // ---------------- Refresh ----------------
  var CWMS = 'https://cwms-data.usace.army.mil/cwms-data/timeseries?office=LRN&unit=EN&name=';
  var SERIES = {
    pool: 'BAHK2-BARKLEY.Elev-Pool.Inst.1Hour.0.man-rev',
    outflow: 'BAHK2-BARKLEY.Flow.Ave.1Hour.1Hour.man-rev',
    inflow: 'BAHK2-BARKLEY.Flow-In.Ave.1Hour.1Hour.man-rev',
    tailwater: 'BAHK2-BARKLEY.Elev-Tail.Inst.1Hour.0.man-rev',
    dover_elev: 'DOVT1-CumberlandR-DoverTN.Elev.Inst.30Minutes.0.dcp-rev',
    dover_temp: 'DOVT1-CumberlandR-DoverTN.Temp-Water.Inst.30Minutes.0.dcp-rev'
  };

  function fetchJson(url, ms) {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var t = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms || 25000);
    return fetch(url, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined, headers: { 'Accept': 'application/json' } })
      .then(function (r) { clearTimeout(t); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .catch(function (e) { clearTimeout(t); throw e; });
  }

  function isoCT(ms) {
    var d = new Date(ms);
    var p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d);
    var o = {}; p.forEach(function (x) { o[x.type] = x.value; });
    var hh = o.hour === '24' ? '00' : o.hour;
    // offset
    var off = -6;
    var probe = new Date(Date.UTC(+o.year, +o.month - 1, +o.day, 18));
    var ph = +new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: '2-digit', hour12: false }).format(probe) % 24;
    off = ph - 18;
    return o.year + '-' + o.month + '-' + o.day + 'T' + hh + ':' + o.minute + (off === -5 ? '-05:00' : '-06:00');
  }

  function atOrBefore(series, target) {
    var best = null;
    for (var i = 0; i < series.length; i++) { if (series[i][0] <= target) best = series[i]; else break; }
    return best;
  }
  function trendWord(c, steady) { if (c === null || c === undefined) return 'Unknown'; steady = steady || 0.10; return c > steady ? 'Rising' : (c < -steady ? 'Falling' : 'Steady'); }
  function r2(x) { return Math.round(x * 100) / 100; }

  function ctLabel(d) {
    var p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).formatToParts(d);
    var o = {}; p.forEach(function (x) { o[x.type] = x.value; });
    return o.weekday + ' ' + o.month + ' ' + o.day + ', ' + o.year + ' ' + o.hour + ':' + o.minute + ' ' + o.dayPeriod.toUpperCase() + ' CT';
  }

  function ctIso(d) {
    return isoCT(d.getTime());
  }

  // Astronomy for each date, same definitions as update_data.py
  function astroDays(dates) {
    var A = window.Astronomy;
    var obs = new A.Observer(C.LAT, C.LON, 119);
    function ctDate(t) { return t ? t.date : null; }
    return dates.map(function (ds) {
      var start = ctMidnightLocal(ds);
      var end = new Date(start.getTime() + 26 * 3600000); // generous, filtered below
      var nextMid = ctMidnightLocal(C.addDays(ds, 1)).getTime();
      function within(t) { var d = ctDate(t); return d && d.getTime() < nextMid ? d.toISOString() : null; }
      var st = new Date(start.getTime());
      var noon = new Date(start.getTime() + 12 * 3600000);
      var rs = function (body, dir) { return within(A.SearchRiseSet(body, obs, dir, st, 1.2)); };
      var al = function (dir, a) { return within(A.SearchAltitude(body_sun(), obs, dir, st, 1.2, a)); };
      function body_sun() { return A.Body.Sun; }
      var ha = function (h) { var r = A.SearchHourAngle(A.Body.Moon, obs, h, st, 1); return within(r ? r.time : null); };
      var illum = A.Illumination(A.Body.Moon, noon).phase_fraction * 100;
      var pa = A.MoonPhase(noon);
      function phaseTime(angle, from, limit) { var t = A.SearchMoonPhase(angle, from, limit); return t ? t.date.toISOString() : null; }
      return {
        date: ds,
        sunrise: rs(A.Body.Sun, +1), sunset: rs(A.Body.Sun, -1),
        first_light: al(+1, -6), last_light: al(-1, -6),
        moonrise: rs(A.Body.Moon, +1), moonset: rs(A.Body.Moon, -1),
        moon_overhead: ha(0), moon_underfoot: ha(12),
        illum_pct: Math.round(illum * 10) / 10, phase_angle: Math.round(pa * 100) / 100,
        next_full_moon: phaseTime(180, noon, 40), next_new_moon: phaseTime(0, noon, 40),
        prev_full_moon: null, prev_new_moon: null
      };
    });
  }
  function ctMidnightLocal(ds) {
    var g = new Date(ds + 'T00:00:00-06:00');
    var chk = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: '2-digit', hour12: false }).format(g);
    if ((+chk % 24) !== 0) g = new Date(ds + 'T00:00:00-05:00');
    return g;
  }

  function refresh() {
    if (refreshing) return;
    refreshing = true;
    var btn = document.getElementById('refresh');
    var status = document.getElementById('refresh-status');
    btn.disabled = true;
    status.textContent = 'Refreshing live data...';
    var base = DATA && DATA.inputs ? JSON.parse(JSON.stringify(DATA.inputs)) : null;
    if (!base) { status.textContent = 'Refresh unavailable: saved data missing.'; btn.disabled = false; refreshing = false; return; }

    var today = C.ctDateStr(new Date());
    var dates = [today, C.addDays(today, 1), C.addDays(today, 2)];
    var omUrl = 'https://api.open-meteo.com/v1/forecast?latitude=' + C.LAT + '&longitude=' + C.LON + '&timezone=America%2FChicago'
      + '&past_days=4&forecast_days=3&wind_speed_unit=kn&temperature_unit=fahrenheit&precipitation_unit=inch'
      + '&daily=sunrise,sunset,weather_code'
      + '&hourly=temperature_2m,apparent_temperature,precipitation_probability,precipitation,wind_speed_10m,wind_gusts_10m,wind_direction_10m,pressure_msl,cloud_cover,relative_humidity_2m,weather_code';
    var begin = new Date(Date.now() - 9 * 86400000).toISOString().replace(/\.\d{3}Z$/, 'Z');

    var ok = [], kept = [];
    var jobs = [];
    jobs.push(fetchJson(omUrl).then(function (j) { base.raw.open_meteo = j; ok.push('weather'); }, function () { kept.push('weather'); }));
    var series = {};
    Object.keys(SERIES).forEach(function (k) {
      jobs.push(fetchJson(CWMS + encodeURIComponent(SERIES[k]) + '&begin=' + begin).then(function (j) {
        series[k] = { name: SERIES[k], units: j.units, values: (j.values || []).filter(function (v) { return v[1] !== null; }).map(function (v) { return [v[0], v[1]]; }) };
      }, function () { series[k] = null; }));
    });

    Promise.all(jobs).then(function () {
      var w = base.raw.cwms_water;
      var cwmsOk = false;
      function vals(k) { return series[k] && series[k].values && series[k].values.length ? series[k].values : null; }
      var pool = vals('pool');
      if (pool) {
        cwmsOk = true;
        var last = pool[pool.length - 1];
        w.dam_pool_ft = r2(last[1]); w.dam_pool_time = isoCT(last[0]);
        var p24 = atOrBefore(pool, last[0] - 86400000), p7 = atOrBefore(pool, last[0] - 7 * 86400000);
        w.dam_change_24h_ft = p24 ? r2(last[1] - p24[1]) : null;
        w.dam_change_7d_ft = p7 ? r2(last[1] - p7[1]) : null;
      }
      var dov = vals('dover_elev');
      if (dov) {
        cwmsOk = true;
        var l2 = dov[dov.length - 1];
        w.dover_elev_ft = r2(l2[1]); w.dover_elev_time = isoCT(l2[0]);
        var q24 = atOrBefore(dov, l2[0] - 86400000), q7 = atOrBefore(dov, l2[0] - 7 * 86400000);
        w.dover_change_24h_ft = q24 ? r2(l2[1] - q24[1]) : null;
        w.dover_change_7d_ft = q7 ? r2(l2[1] - q7[1]) : null;
        w.pool_ft = w.dover_elev_ft; w.pool_time = w.dover_elev_time;
        w.change_24h_ft = w.dover_change_24h_ft; w.change_7d_ft = w.dover_change_7d_ft;
        w.trend_24h = trendWord(w.change_24h_ft); w.trend_7d = trendWord(w.change_7d_ft, 0.3);
      }
      var tp = vals('dover_temp');
      if (tp) {
        cwmsOk = true;
        var l3 = tp[tp.length - 1];
        w.water_temp_f = Math.round(l3[1] * 10) / 10; w.water_temp_time = isoCT(l3[0]);
        var t24 = atOrBefore(tp, l3[0] - 86400000);
        w.water_temp_change_24h_f = t24 ? Math.round((l3[1] - t24[1]) * 10) / 10 : null;
      }
      var of = vals('outflow');
      if (of) {
        cwmsOk = true;
        w.outflow_cfs = Math.round(of[of.length - 1][1]); w.outflow_time = isoCT(of[of.length - 1][0]);
        var o24 = of.filter(function (v) { return v[0] > of[of.length - 1][0] - 86400000; });
        w.outflow_24h_avg_cfs = Math.round(o24.reduce(function (a, v) { return a + v[1]; }, 0) / o24.length);
      }
      var inf = vals('inflow');
      if (inf) {
        var i24 = inf.filter(function (v) { return v[0] > inf[inf.length - 1][0] - 86400000; });
        w.inflow_24h_avg_cfs = Math.round(i24.reduce(function (a, v) { return a + v[1]; }, 0) / i24.length);
      }
      var tw = vals('tailwater');
      if (tw) { w.tailwater_ft = r2(tw[tw.length - 1][1]); w.tailwater_time = isoCT(tw[tw.length - 1][0]); }
      if (cwmsOk) ok.push('USACE water gauges'); else kept.push('USACE water gauges');

      // TVA / Explore Kentucky Lake page does not allow browser cross-site reads; keep saved values.
      kept.push('TVA lake readings (pool, discharge, clarity, generation)');
      base.source_status_note = true;

      // If the saved TVA reading is older than the dam reading, still show TVA as headline; it is the official published pool.
      base.raw.dates = dates;
      try { base.raw.astro = astroDays(dates); ok.push('sun and moon'); } catch (e) { kept.push('sun and moon'); }

      var now = new Date();
      var built = C.build({ raw: base.raw, report: base.report, updated_iso: base.updated_iso, updated_label: base.updated_label });
      built.inputs = base;
      built.refreshed_label = ctLabel(now);
      built.source_status = { ekl: 'kept from saved snapshot on Refresh (site blocks browser reads)' };
      DATA = built;
      render();
      var msg = 'Refreshed ' + built.refreshed_label + '. Live: ' + ok.join(', ') + '.';
      if (kept.length) msg += ' Kept from saved update: ' + kept.join(', ') + '.';
      status.textContent = msg;
      window.__refreshResult = { ok: ok, kept: kept, at: built.refreshed_label };
    }).catch(function (e) {
      status.textContent = 'Refresh failed: ' + (e && e.message ? e.message : e) + '. Showing saved data.';
    }).then(function () {
      btn.disabled = false;
      refreshing = false;
    });
  }

  document.getElementById('refresh').addEventListener('click', refresh);

  if (!DATA) {
    fetch('data.json', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) { DATA = j; render(); }).catch(function () { render(); });
  } else {
    render();
  }
})();
