/* Fishing App front end: renders the saved snapshot, and Refresh pulls live data in the browser. */
(function () {
  'use strict';
  var C = window.FishingCore;
  var ROOT = window.FISHING_DATA || null;
  var DATA = ROOT && ROOT.version >= 3 ? (ROOT.linton || null) : ROOT; // Linton dashboard data (v2 shape)
  var RDATA = ROOT && ROOT.version >= 3 ? (ROOT.rhine || null) : null; // Rhine hunting data
  var selected = 0;
  var rselected = 0;
  var refreshing = false;
  var refreshingR = false;
  var page = 'home';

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
    if (page !== 'linton') { route(); return; }
    setHeader('linton');
    var app = document.getElementById('app');
    if (!DATA || !DATA.days) { app.innerHTML = '<p class="err">Data did not load. Tap Refresh.</p>'; return; }
    if (selected >= DATA.days.length) selected = 0;
    document.getElementById('updated').textContent = 'Updated ' + DATA.updated_label + (DATA.refreshed_label ? ' · Refreshed ' + DATA.refreshed_label : '');
    app.innerHTML = renderReport(DATA) + renderTabs(DATA) + '<div id="summary-wrap">' + renderSummary(DATA) + '</div>'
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

  // ---------------- v3: landing page, routing, Rhine hunting page ----------------
  ICONS.deer = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3c0 4 1 6 3 7M17 3c0 4-1 6-3 7M4 5c1 1 2 2 3 3M20 5c-1 1-2 2-3 3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M8 10h8l-1.5 6L12 21l-2.5-5z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="10.3" cy="12.5" r=".9" fill="currentColor"/><circle cx="13.7" cy="12.5" r=".9" fill="currentColor"/></svg>';
  ICONS.fish = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12c3-4.5 7-6.5 11-6.5 3 0 5.5 2.5 7 6.5-1.5 4-4 6.5-7 6.5-4 0-8-2-11-6.5z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M3 12l-1.5-3.5M3 12l-1.5 3.5M16 9.5v5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="18" cy="11" r="1" fill="currentColor"/></svg>';

  function route() {
    var h = (location.hash || '').replace('#', '').toLowerCase();
    page = (h === 'linton' || h === 'rhine' || h === 'cheatham') ? h : 'home';
    window.scrollTo(0, 0);
    document.getElementById('refresh-status').textContent = '';
    if (page === 'linton') { C.withTZ('America/Chicago', render); }
    else if (page === 'rhine') renderRhine();
    else if (page === 'cheatham') C.withTZ('America/Chicago', renderCheatham);
    else renderHome();
  }

  function setHeader(which) {
    var back = document.getElementById('back');
    var title = document.getElementById('title');
    var sub = document.getElementById('sub');
    var btn = document.getElementById('refresh');
    var upd = document.getElementById('updated');
    back.hidden = which === 'home';
    var ver = document.getElementById('ver'); if (ver) ver.hidden = which !== 'home';
    btn.hidden = which === 'home';
    document.title = which === 'home' ? 'Forecasts - Linton, TN, Rhine, GA and Cheatham Dam, TN' : (which === 'linton' ? 'Fishing App - Linton Park, Lake Barkley' : (which === 'cheatham' ? 'Fishing Forecast - Cheatham Dam, TN, Cumberland River' : 'Hunting Forecast - Rhine, GA, Ocmulgee River'));
    if (which === 'home') {
      title.textContent = 'Forecasts';
      sub.innerHTML = 'Choose a location';
      upd.textContent = ROOT && ROOT.updated_label ? 'Saved update ' + ROOT.updated_label : '';
    } else if (which === 'linton') {
      title.textContent = 'Fishing App';
      sub.innerHTML = 'Linton Park boat ramp &middot; Lake Barkley &middot; Cadiz, KY';
    } else if (which === 'cheatham') {
      title.textContent = 'Cheatham Dam, TN';
      sub.innerHTML = 'Cumberland River &middot; Fishing Forecast &middot; Striped &amp; White Bass';
      if (CDATA) upd.textContent = 'Updated ' + CDATA.updated_label + (CDATA.refreshed_label ? ' · Refreshed ' + CDATA.refreshed_label : '');
      else upd.textContent = 'Data did not load';
    } else {
      title.textContent = 'Rhine, GA';
      sub.innerHTML = 'Ocmulgee River &middot; Hunting Forecast';
      if (RDATA) upd.textContent = 'Updated ' + RDATA.updated_label + (RDATA.refreshed_label ? ' · Refreshed ' + RDATA.refreshed_label : '');
      else upd.textContent = 'Data did not load';
    }
  }

  function scorePill(name, sc) {
    if (!sc) return '';
    return '<span class="gpill"><span class="gp-k">' + esc(name) + '</span> <b>' + sc.score + '</b> <span class="badge ' + scoreCls(sc.label) + '">' + esc(sc.label) + '</span></span>';
  }

  function renderHome() {
    setHeader('home');
    var app = document.getElementById('app');
    var h = '';
    // Linton card
    var ld = DATA && DATA.days ? DATA.days[0] : null;
    h += '<a class="loc-card" href="#linton" id="card-linton"><div class="loc-top"><div>'
      + '<div class="loc-name">Linton, TN</div><div class="loc-place">Lake Barkley</div></div>'
      + '<span class="loc-kind">' + ICONS.fish + 'Fishing Forecast</span></div>';
    if (ld) {
      var wt = DATA.water, wa = DATA.water_assessment;
      h += '<div class="loc-day">Today, ' + esc(ld.label.short) + '</div><div class="gpills">' + scorePill('Comfort', ld.comfort) + scorePill('Fishing', ld.fish) + '</div>';
      h += '<div class="loc-glance">' + ICONS.level + 'Pool ' + num(wt.lake_pool_ft, 2) + ' ft (' + esc(wa.level_status) + ', ' + esc(wa.clarity_risk) + ') &middot; '
        + esc(ld.weather.sky) + ', ' + num(ld.weather.low_f) + '&deg; to ' + num(ld.weather.high_f) + '&deg;F &middot; Wind ' + esc(ld.weather.daylight_wind_dir) + ' ' + num(ld.weather.daylight_wind_kt) + ' kt</div>';
    } else h += '<div class="loc-glance">Data did not load</div>';
    h += '<div class="loc-go">Open fishing forecast &#8250;</div></a>';

    // Cheatham Dam card
    var cd = CDATA && CDATA.days ? CDATA.days[0] : null;
    h += '<a class="loc-card" href="#cheatham" id="card-cheatham"><div class="loc-top"><div>'
      + '<div class="loc-name">Cheatham Dam, TN</div><div class="loc-place">Cumberland River &middot; Striped &amp; White Bass &middot; Lock A &amp; Tailwater</div></div>'
      + '<span class="loc-kind">' + ICONS.fish + 'Fishing Forecast</span></div>';
    if (cd) {
      var cdm = CDATA.dam;
      h += '<div class="loc-day">Today, ' + esc(cd.label.short) + '</div><div class="gpills">' + scorePill('Comfort', cd.comfort) + scorePill('Fishing', cd.fish) + '</div>';
      h += '<div class="loc-glance">' + ICONS.level + 'Pool ' + num(cdm.pool_ft, 2) + ' ft &middot; Tailwater ' + num(cdm.tailwater_ft, 2) + ' ft &middot; Discharge ' + comma(cdm.discharge_cfs) + ' cfs<br>'
        + esc(cd.weather.sky) + ', ' + num(cd.weather.low_f) + '&deg; to ' + num(cd.weather.high_f) + '&deg;F &middot; Wind ' + esc(cd.weather.daylight_wind_dir) + ' ' + num(cd.weather.daylight_wind_kt) + ' kt</div>';
    } else h += '<div class="loc-glance">Data did not load</div>';
    h += '<div class="loc-go">Open fishing forecast &#8250;</div></a>';

    // Rhine card
    var rd = RDATA && RDATA.days ? RDATA.days[0] : null;
    h += '<a class="loc-card hunt" href="#rhine" id="card-rhine"><div class="loc-top"><div>'
      + '<div class="loc-name">Rhine, GA</div><div class="loc-place">Ocmulgee River</div></div>'
      + '<span class="loc-kind">' + ICONS.deer + 'Hunting Forecast</span></div>';
    if (rd) {
      var rv = RDATA.river, rs = RDATA.river_status;
      h += '<div class="loc-day">Today, ' + esc(rd.label.short) + '</div><div class="gpills">' + scorePill('Comfort', rd.comfort) + scorePill('Hunting', rd.hunt) + '</div>';
      h += '<div class="loc-glance">' + ICONS.level + 'River ' + num(rv.stage_ft, 2) + ' ft (' + esc(rs.status) + ') &middot; '
        + esc(rd.weather.sky) + ', ' + num(rd.weather.low_f) + '&deg; to ' + num(rd.weather.high_f) + '&deg;F &middot; Wind ' + esc(rd.weather.daylight_wind_text_ktmph).replace(/, gusts.*$/, '') + '</div>';
    } else h += '<div class="loc-glance">Data did not load</div>';
    h += '<div class="loc-go">Open hunting forecast &#8250;</div></a>';

    app.innerHTML = h;

    var f = '<h2>About</h2><ul><li>Each location opens its own forecast. Tap Refresh on a location page to pull live data.</li>';
    if (DATA) f += '<li>Linton: saved update ' + esc(DATA.updated_label) + (DATA.refreshed_label ? ', refreshed ' + esc(DATA.refreshed_label) : '') + '.</li>';
    if (RDATA) f += '<li>Rhine: saved update ' + esc(RDATA.updated_label) + (RDATA.refreshed_label ? ', refreshed ' + esc(RDATA.refreshed_label) : '') + '.</li>';
    if (CDATA) f += '<li>Cheatham Dam: saved update ' + esc(CDATA.updated_label) + (CDATA.refreshed_label ? ', refreshed ' + esc(CDATA.refreshed_label) : '') + '.</li>';
    f += '</ul>';
    document.getElementById('foot').innerHTML = f;
  }

  // ---------- Rhine rendering (Eastern Time) ----------
  function etWhen(iso) {
    if (!iso) return 'n/a';
    return C.withTZ('America/New_York', function () { return C.fmtDayTime(iso); }) + ' ET';
  }
  function riverBadge(st) {
    var cls = st === 'Normal' ? 'b-good' : (st === 'High' ? 'b-warn' : (st === 'Flood' ? 'b-bad' : 'b-info'));
    return '<span class="badge ' + cls + '">' + esc(st) + '</span>';
  }
  function ktMph(kt) { return kt === null || kt === undefined || isNaN(kt) ? 'n/a' : Math.round(kt) + ' kt (' + Math.round(kt * 1.150779) + ' mph)'; }

  function renderRhineTabs(d) {
    var h = '<div class="tabs" role="tablist">';
    d.days.forEach(function (day, i) {
      h += '<button class="tab" role="tab" type="button" data-i="' + i + '" aria-selected="' + (i === rselected) + '">' + esc(day.label.weekday) + '<small>' + esc(day.label.date) + '</small></button>';
    });
    return h + '</div>';
  }

  function renderRhineSummary(d) {
    var day = d.days[rselected], w = day.weather, s = day.solunar;
    var rv = d.river, rs = d.river_status;
    var h = '<section class="card summary" id="summary"><h2>' + esc(day.label.weekday) + ', ' + esc(day.label.date) + ' Summary</h2>';
    h += '<div class="scores">'
      + '<div class="score"><div class="t">Comfortability</div><div class="n">' + day.comfort.score + '<small>/100</small></div><div class="l badge ' + scoreCls(day.comfort.label) + '">' + esc(day.comfort.label) + '</div></div>'
      + '<div class="score"><div class="t">Huntability</div><div class="n">' + day.hunt.score + '<small>/100</small></div><div class="l badge ' + scoreCls(day.hunt.label) + '">' + esc(day.hunt.label) + '</div></div>'
      + '</div>';
    h += '<p class="bottom">' + esc(day.bottom_line) + '</p>';
    function chip(icon, k, v, extra) {
      return '<div class="chip"><div class="k">' + ICONS[icon] + esc(k) + '</div><div class="v">' + v + '</div>' + (extra || '') + '</div>';
    }
    h += '<div class="chips">';
    h += chip('level', 'River level', num(rv.stage_ft, 2) + ' ft', '<div class="chip-badges">' + riverBadge(rs.status) + '</div><div class="chip-note">' + trendBadge(rv.trend_24h) + ' 24 hrs</div>');
    h += chip('temp', 'Air high / low', num(w.high_f) + '&deg; / ' + num(w.low_f) + '&deg;F', '<div class="chip-note">Feels ' + num(w.feels_high_f) + '&deg; / ' + num(w.feels_low_f) + '&deg;</div>');
    h += chip('wind', 'Wind', esc(w.daylight_wind_dir) + ' ' + ktMph(w.daylight_wind_kt), '<div class="chip-note">Gusts ' + ktMph(w.daylight_gust_kt) + '</div>');
    h += chip('baro', 'Pressure', num(w.pressure.midday_inhg, 2) + ' inHg', '<div class="chip-note">' + trendBadge(w.pressure.trend) + ' (' + signed(w.pressure.change_6a_6p_inhg) + ')</div>');
    h += chip('moon', 'Best solunar', s.best ? esc(s.best.label) : 'n/a', '<div class="chip-note">' + (s.best ? esc(s.best.cause) + ' &middot; ' : '') + esc(s.rating) + '</div>');
    h += chip('rain', 'Rain chance', num(w.pop_max) + '%', '<div class="chip-note">' + esc(w.sky) + '</div>');
    h += '</div>';
    var rs2 = [];
    if (day.comfort.reasons.length) rs2.push('Comfort: ' + day.comfort.reasons.join(', '));
    if (day.hunt.reasons.length) rs2.push('Hunting: ' + day.hunt.reasons.join(', '));
    if (rs2.length) { h += '<ul class="why">' + rs2.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'; }
    h += '</section>';
    return h;
  }

  function renderRhineSolunarBar(d) {
    var day = d.days[rselected], s = day.solunar;
    function wins(list) {
      if (!list.length) return '<span class="sb-none">none</span>';
      return list.map(function (m) { return '<span class="sb-win' + (s.best && s.best.label === m.label ? ' best' : '') + '">' + esc(m.label) + '</span>'; }).join('');
    }
    return '<section class="solbar" id="solbar" aria-label="Solunar major and minor times">'
      + '<div class="sb-row"><span class="sb-k major">Major</span><span class="sb-v">' + wins(s.majors) + '</span></div>'
      + '<div class="sb-row"><span class="sb-k minor">Minor</span><span class="sb-v">' + wins(s.minors) + '</span></div>'
      + '<div class="sb-meta">' + ICONS.moon + esc(day.label.short) + ' &middot; ' + esc(s.rating) + ' &middot; ' + esc(s.phase_name) + ' &middot; ET</div>'
      + '</section>';
  }

  function renderRhineSolunar(d) {
    var day = d.days[rselected], s = day.solunar;
    var h = '<section class="card" id="solunar"><h2>' + ICONS.moon + 'Solunar &amp; Light &middot; ' + esc(day.label.short) + '</h2>';
    h += '<div class="sol-row"><span class="lab">Solunar rating</span><span class="val">' + esc(s.rating) + ' (' + s.score + '/100)</span></div>';
    h += '<h3>Major periods (about 2 hrs)</h3>';
    if (!s.majors.length) h += '<p class="src">None in this day</p>';
    s.majors.forEach(function (m) { h += '<div class="win major' + (s.best && s.best.label === m.label ? ' best' : '') + '"><span>' + esc(m.cause) + (s.best && s.best.label === m.label ? ' &middot; best' : '') + '</span><span class="val">' + esc(m.label) + '</span></div>'; });
    h += '<h3>Minor periods (about 1 hr)</h3>';
    if (!s.minors.length) h += '<p class="src">None in this day</p>';
    s.minors.forEach(function (m) { h += '<div class="win minor' + (s.best && s.best.label === m.label ? ' best' : '') + '"><span>' + esc(m.cause) + (s.best && s.best.label === m.label ? ' &middot; best' : '') + '</span><span class="val">' + esc(m.label) + '</span></div>'; });
    h += '<h3>Moon &amp; sun times</h3>';
    h += '<div class="sol-row"><span class="lab">Moon phase</span><span class="val">' + esc(s.phase_name) + ' &middot; ' + num(s.illum_pct) + '% lit</span></div>';
    if (s.phase_note) h += '<div class="sol-row"><span class="lab">Next phase</span><span class="val">' + esc(s.phase_note) + ' ET</span></div>';
    h += '<div class="sol-row"><span class="lab">Moonrise / Moonset</span><span class="val">' + esc(s.moonrise_label) + ' / ' + esc(s.moonset_label) + '</span></div>';
    h += '<div class="sol-row"><span class="lab">First light / Sunrise</span><span class="val">' + esc(s.first_light_label) + ' / ' + esc(s.sunrise_label) + '</span></div>';
    h += '<div class="sol-row"><span class="lab">Sunset / Last light</span><span class="val">' + esc(s.sunset_label) + ' / ' + esc(s.last_light_label) + '</span></div>';
    h += '<p class="src">All times Eastern. First light and last light are civil twilight. Computed for the hunting property at Adam Springs on the Ocmulgee River.</p></section>';
    return h;
  }

  function renderRhineWeather(d) {
    var day = d.days[rselected], w = day.weather;
    var h = '<section class="card" id="weather"><h2>' + ICONS.temp + 'Weather &middot; ' + esc(day.label.short) + '</h2><div class="grid2">';
    function kv(icon, k, v) { return '<div class="kv"><div class="k">' + ICONS[icon] + esc(k) + '</div><div class="v">' + v + '</div></div>'; }
    h += kv('cloud', 'Sky', esc(w.sky));
    h += kv('temp', 'High / Low', num(w.high_f) + '&deg;F / ' + num(w.low_f) + '&deg;F');
    h += kv('temp', 'Feels like high / low', num(w.feels_high_f) + '&deg;F / ' + num(w.feels_low_f) + '&deg;F');
    h += kv('wind', 'Wind (daylight max)', esc(w.daylight_wind_text_ktmph));
    h += kv('baro', 'Pressure midday', num(w.pressure.midday_inhg, 2) + ' inHg');
    h += kv('baro', 'Pressure trend 6 AM - 6 PM', trendBadge(w.pressure.trend) + ' (' + signed(w.pressure.change_6a_6p_inhg) + ')');
    h += kv('rain', 'Rain chance / amount', num(w.pop_max) + '% / ' + num(w.precip_in, 2) + ' in');
    h += kv('cloud', 'Cloud cover / humidity', num(w.cloud_avg) + '% / ' + num(w.humidity_avg) + '%');
    h += '</div>';
    h += '<h3>Morning &middot; Midday &middot; Evening</h3><table><thead><tr><th>Time</th><th>Air / Feels</th><th>Wind</th><th>Rain</th></tr></thead><tbody>';
    w.snapshots.forEach(function (x) {
      h += '<tr><td class="k">' + esc(x.label) + '<br><span class="src">' + esc(x.sky) + '</span></td><td class="v">' + num(x.temp_f) + '&deg; / ' + num(x.feels_f) + '&deg;</td><td class="v">' + esc(x.wind_dir) + ' ' + ktMph(x.wind_kt) + '<br><span class="src">gusts ' + ktMph(x.gust_kt) + '</span></td><td class="v">' + num(x.pop) + '%</td></tr>';
    });
    h += '</tbody></table>';
    if (d.nws && d.nws.length) {
      h += '<h3>National Weather Service forecast</h3><ul class="why">';
      d.nws.forEach(function (p) { h += '<li><b>' + esc(p.name) + ':</b> ' + esc(p.short) + ', ' + num(p.temp_f) + '&deg;F, wind ' + esc((p.wind || '').trim()) + (p.pop !== null && p.pop !== undefined ? ', ' + p.pop + '% rain' : '') + '</li>'; });
      h += '</ul>';
    }
    h += '<p class="src">Wind in knots (kt) with mph. Forecast: Open-Meteo and NWS.</p></section>';
    return h;
  }

  function renderRhineRiver(d) {
    var rv = d.river, rs = d.river_status, rain = d.rain, fl = rv.flood || {};
    var h = '<section class="card water" id="river"><h2>' + ICONS.level + 'Ocmulgee River Conditions</h2>';
    h += '<div class="pool-row"><div><div class="pool">' + num(rv.stage_ft, 2) + '<small> ft</small></div>'
      + '<p class="src">River stage &middot; ' + esc(rv.gauge_name || '') + ' &middot; ' + esc(etWhen(rv.stage_time)) + '</p></div></div>';
    h += '<div class="badges">' + riverBadge(rs.status)
      + '<span class="badge b-info">' + trendBadge(rv.trend_24h) + ' 24 hrs</span>'
      + '<span class="badge b-info">' + trendBadge(rv.trend_7d) + ' 7 days</span></div>';
    h += '<p class="src">' + esc(rs.status_text) + (rs.to_flood_ft !== undefined && rs.to_flood_ft !== null && rs.status !== 'Flood' ? ' &middot; ' + num(rs.to_flood_ft, 2) + ' ft below flood stage' : '') + '</p>';
    h += '<table><tbody>';
    h += row('level', 'Change past 24 hrs', signed(rv.change_24h_ft) + ' ft &middot; ' + trendBadge(rv.trend_24h));
    h += row('level', 'Change past 7 days', signed(rv.change_7d_ft) + ' ft &middot; ' + trendBadge(rv.trend_7d) + (rv.stage_7d_ago_ft !== undefined && rv.stage_7d_ago_ft !== null ? '<br><span class="src">7 days ago ' + num(rv.stage_7d_ago_ft, 2) + ' ft</span>' : ''));
    h += row('level', 'NWS flood stages', 'Action ' + num(fl.action, 1) + ' ft &middot; Minor ' + num(fl.minor, 1) + ' ft<br>Moderate ' + num(fl.moderate, 1) + ' ft &middot; Major ' + num(fl.major, 1) + ' ft');
    h += row('flow', 'Discharge', rv.discharge_cfs !== undefined && rv.discharge_cfs !== null ? comma(rv.discharge_cfs) + ' cfs<br><span class="src">' + esc(etWhen(rv.discharge_time)) + '</span>' : 'Unavailable');
    h += row('temp', 'Water temp', rv.water_temp_f !== null && rv.water_temp_f !== undefined ? num(rv.water_temp_f, 1) + '&deg;F' : 'Not measured at this gauge');
    h += row('rain', 'Rain near property, 72 hrs', num(rain.total_72h_in, 2) + ' in<br><span class="src">' + rain.days.map(function (x) { return esc(x.label) + ' ' + num(x.precip_in, 2) + ' in'; }).join(' &middot; ') + '</span>');
    h += row('rain', 'Rain today so far / next 3 days', num(rain.today_so_far_in, 2) + ' in / ' + num(rain.forecast_next_3d_in, 2) + ' in');
    h += row('level', 'Gauge', esc(rv.gauge_name || '') + '<br><span class="src">' + num(rv.distance_mi, 1) + ' mi from the hunting property (Adam Springs)</span>');
    h += '</tbody></table></section>';
    return h;
  }

  function renderRhineFoot(d) {
    var rv = d.river;
    var h = '<h2>Data Sources &amp; Notes</h2><ul>';
    h += '<li>River stage and discharge: <a href="https://waterdata.usgs.gov/monitoring-location/' + esc(rv.gauge_id) + '/" target="_blank" rel="noopener">' + esc(rv.gauge_name) + '</a>, ' + num(rv.distance_mi, 1) + ' mi from the property. No live water temperature sensor is published at this gauge.</li>';
    h += '<li>Flood stages: NOAA National Water Prediction Service, <a href="https://water.noaa.gov/gauges/' + esc(rv.nwps_lid) + '" target="_blank" rel="noopener">' + esc(rv.nwps_name || rv.nwps_lid) + '</a>. Status: Normal below action stage, High from action to minor flood stage, Flood at minor flood stage or above.</li>';
    h += '<li>Weather, pressure and rainfall: Open-Meteo and National Weather Service forecast for ' + d.location.lat.toFixed(4) + ', ' + d.location.lon.toFixed(4) + '.</li>';
    h += '<li>Sun, moon and solunar: computed with Astronomy Engine for the hunting property at Adam Springs, Georgia 31077, the spring on the northwest corner of the property on the Ocmulgee River (Google Maps pin).</li>';
    h += '<li>Scores are guides built from temperature, wind, pressure, rain, solunar timing and river level.</li>';
    h += '<li>Snapshot built ' + esc(d.updated_label) + '.' + (d.refreshed_label ? ' Last browser refresh ' + esc(d.refreshed_label) + '.' : '') + '</li>';
    h += '</ul>';
    document.getElementById('foot').innerHTML = h;
  }


  // ---------------- Deer Stands: wind & scent ----------------
  var standPeriod = 'morning';
  var standFocus = -1; // default: All Stands
  var standMap = null, standLayers = [];
  var STAND_COLORS = { Good: '#1d8a45', Caution: '#e0a100', Bad: '#d62828', Neutral: '#3b6ea5', Unknown: '#3b6ea5' };
  var STAND_HALF_ANGLE = 22.5, STAND_RADIUS_M = 146; // ~160 yards

  function destPoint(lat, lon, bearingDeg, distM) {
    var R = 6371000, b = bearingDeg * Math.PI / 180, d = distM / R;
    var p1 = lat * Math.PI / 180, l1 = lon * Math.PI / 180;
    var p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b));
    var l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
    return [p2 * 180 / Math.PI, l2 * 180 / Math.PI];
  }
  function kt1(x) { return (x === null || x === undefined || isNaN(x)) ? 'n/a' : (Math.round(x * 10) / 10).toFixed(1).replace(/\.0$/, ''); }
  function windKtMph(w) { return w ? kt1(w.avg_kt) + ' kt (' + kt1(w.avg_mph) + ' mph)' : 'n/a'; }
  function standStatusCls(st) { return st === 'Good' ? 'b-good' : (st === 'Caution' ? 'b-warn' : (st === 'Bad' ? 'b-bad' : 'b-info')); }
  function standStatusText(st) { return st === 'Neutral' ? 'MULTI' : (st === 'Unknown' ? 'No data' : st.toUpperCase()); }
  function uniqDirs(a) { var o = []; (a || []).forEach(function (x) { if (o.indexOf(x) < 0) o.push(x); }); return o; }
  function standWin(stand, ds, key) { return stand.days && stand.days[ds] ? stand.days[ds][key] : null; }
  function avoidText(stand) {
    var f = stand.shortNote || (stand.fieldDir ? 'Field ' + stand.fieldDir : (stand.note || ''));
    if (stand.avoidText) return (f ? f + ' · ' : '') + stand.avoidText;
    var bad = stand.badWinds || [];
    if (!bad.length) return f;
    var compact = bad.length > 3 ? bad[0] + ', ' + bad[Math.floor(bad.length / 2)] + ', ' + bad[bad.length - 1] : bad.join(', ');
    return (f ? f + ' · ' : '') + 'Avoid ' + compact;
  }

  // Sit window label for a day, e.g. "Morning (6:29\u201310:29 AM)", from the first stand's computed window.
  function sitLabel(d, ds, key, sep) {
    var st = (d.stands || [])[0];
    var w = st ? standWin(st, ds, key) : null;
    var name = key === 'morning' ? 'Morning' : 'Afternoon / Eve';
    return w && w.window_text ? name + (sep || ' ') + '(' + w.window_text + ')' : name;
  }

  function renderStands(d) {
    var stands = d.stands || [];
    if (!stands.length) return '';
    var day = d.days[rselected], ds = day.date;
    if (standFocus >= stands.length) standFocus = -1;
    var h = '<section class="card stands" id="stands"><h2>' + ICONS.deer + 'Deer Stands &mdash; Wind &amp; Scent</h2>';
    h += '<p class="src stands-day">' + esc(day.label.weekday) + ', ' + esc(day.label.date) + ' &middot; wind averaged over the period &middot; times Eastern</p>';
    h += '<div class="ptoggle" role="tablist">';
    ['morning', 'evening'].forEach(function (k) {
      h += '<button class="ptab" type="button" role="tab" data-p="' + k + '" aria-selected="' + (k === standPeriod) + '">' + esc(sitLabel(d, ds, k)) + '</button>';
    });
    h += '</div>';
    if (stands.length > 1) {
      h += '<div class="stand-jump"><button type="button" class="jbtn" data-i="-1" aria-pressed="' + (standFocus === -1) + '">All Stands</button>'
        + stands.map(function (st, i) { return '<button type="button" class="jbtn" data-i="' + i + '" aria-pressed="' + (standFocus === i) + '">' + esc(st.name) + '</button>'; }).join('')
        + '</div>';
    }
    h += '<div class="map-readout map-readout-top" id="map-readout"></div>';
    h += '<div class="map-wrap"><div id="stand-map" aria-label="Satellite map of deer stands"></div>'
      + '<div class="map-north" aria-hidden="true"><span>N</span><svg viewBox="0 0 20 26"><path d="M10 2 L16 22 L10 17 L4 22 Z" fill="#fff" stroke="#000" stroke-width="1.5" stroke-linejoin="round"/></svg></div>'
      + '<div class="map-legend"><span><i class="lg lg-good"></i>Good</span><span><i class="lg lg-caut"></i>Caution</span><span><i class="lg lg-bad"></i>Bad</span><span><i class="lg lg-neu"></i>Multi</span><span><i class="lg lg-face"></i>Stand faces</span></div>'
      + '</div>';
    h += '<div class="map-readout map-readout-all" id="map-readout-all" hidden></div>';
    h += '<div class="basemap-row"><span class="bm-k">Satellite</span><div class="basemap-switch" role="group" aria-label="Satellite imagery source">'
      + ['google', 'usgs', 'esri'].map(function (k) { return '<button type="button" class="blbtn" data-bl="' + k + '" aria-pressed="' + (k === baseLayerKey) + '">' + BASE_LAYERS[k].name + '</button>'; }).join('')
      + '</div></div>';
    h += '<p class="src map-note">Scent cone fans out downwind from the stand (wind FROM direction + 180&deg;).</p>';
    h += '<div class="stand-list">';
    stands.forEach(function (st, i) {
      h += '<div class="stand-card' + (i === standFocus ? ' focused' : '') + '" data-i="' + i + '">';
      h += '<button class="stand-head" type="button" data-i="' + i + '"><span class="stand-name">' + esc(st.name) + '</span><span class="stand-note">' + esc(avoidText(st)) + '</span></button>';
      h += '<div class="stand-periods">';
      ['morning', 'evening'].map(function (k) { return [k, sitLabel(d, ds, k)]; }).forEach(function (pk) {
        var w = standWin(st, ds, pk[0]);
        h += '<button type="button" class="spbox' + (pk[0] === standPeriod ? ' active' : '') + '" data-p="' + pk[0] + '" data-i="' + i + '">'
          + '<span class="sp-t">' + pk[1] + '</span>'
          + '<span class="sp-d">' + (w ? 'FROM ' + esc(w.dir) + ' ' + w.dir_deg + '&deg;' : 'n/a') + '</span>'
          + '<span class="sp-s">' + windKtMph(w) + '</span>'
          + (w && w.gust_kt !== null ? '<span class="sp-g">Gusts ' + kt1(w.gust_kt) + ' kt (' + kt1(w.gust_mph) + ' mph)</span>' : '')
          + '<span class="sp-c">' + (w ? 'Scent &rarr; ' + esc(w.downwind) : '') + '</span>'
          + '<span class="badge ' + standStatusCls(w ? w.status : 'Unknown') + '">' + standStatusText(w ? w.status : 'Unknown') + '</span>'
          + (w && w.shift && w.shift.shift ? '<span class="sp-shift">' + esc(w.shift.text) + '</span>' : '')
          + (w && w.bad_hours_warning ? '<span class="sp-badhrs">Bad wind part of sit (' + esc(uniqDirs(w.bad_hours).join(', ')) + ')</span>' : '')
          + '</button>';
      });
      h += '</div>';
      var windy = 'https://www.windy.com/' + st.lat.toFixed(3) + '/' + st.lon.toFixed(3) + '?wind,' + st.lat.toFixed(3) + ',' + st.lon.toFixed(3) + ',15';
      h += '<div class="stand-actions"><a class="sbtn" href="' + windy + '" target="_blank" rel="noopener">Open in Windy</a>'
        + '<a class="sbtn sbtn-alt" href="' + esc(st.mapsUrl || ('https://www.google.com/maps?q=' + st.lat + ',' + st.lon)) + '" target="_blank" rel="noopener">Google Maps</a></div>';
      if ((st.badWinds || []).length || (st.cautionWinds || []).length) {
        h += '<p class="src stand-flags">Bad winds (from): ' + esc((st.badWinds || []).join(', ') || 'none')
          + ((st.cautionWinds || []).length ? ' &middot; Caution: ' + esc(st.cautionWinds.join(', ')) : '')
          + ((st.facingDegs && st.facingDegs.length) ? ' &middot; Faces ' + st.facingDegs.map(function (fd) { return RC.compass16(fd) + ' (' + fd + '&deg;)'; }).join(', ') : (st.facingDeg !== undefined && st.facingDeg !== null ? ' &middot; Faces ' + RC.compass16(st.facingDeg) + ' (' + st.facingDeg + '&deg;)' : '')) + '</p>';
      }
      h += '</div>';
    });
    h += '</div></section>';
    return h;
  }

  function updateReadout() {
    var el = document.getElementById('map-readout');
    var allEl = document.getElementById('map-readout-all');
    if (!el || !RDATA || !RDATA.stands || !RDATA.stands.length) return;
    el.hidden = standFocus === -1;
    if (allEl) allEl.hidden = standFocus !== -1;
    if (standFocus === -1 && allEl) el = allEl;
    var ds = RDATA.days[rselected].date;
    if (standFocus === -1) {
      el.innerHTML = RDATA.stands.map(function (s) {
        var ww = standWin(s, ds, standPeriod);
        return '<div class="mr-line"><b>' + esc(s.name) + ':</b> ' + (ww ? 'FROM ' + esc(ww.dir) + ' &middot; ' + windKtMph(ww) + ' &rarr; Scent ' + esc(ww.downwind) + ' <span class="badge ' + standStatusCls(ww.status) + '">' + standStatusText(ww.status) + '</span>' + (ww.shift && ww.shift.shift ? ' <span class="mr-shift">' + esc(ww.shift.text) + '</span>' : '') + (ww.bad_hours_warning ? ' <span class="mr-shift">Bad part of sit</span>' : '') : 'n/a') + '</div>';
      }).join('');
      return;
    }
    var st = RDATA.stands[standFocus];
    var w = standWin(st, ds, standPeriod);
    var selWin = standWin(st, ds, standPeriod);
    var pl = (standPeriod === 'morning' ? 'Morning' : 'Aft / Eve') + (selWin && selWin.window_text ? ' ' + selWin.window_text : '');
    if (!w) { el.innerHTML = '<b>' + esc(st.name) + '</b> &middot; ' + pl + ': no wind data'; return; }
    el.innerHTML = '<div class="mr-top"><b>' + esc(st.name) + '</b> &middot; ' + pl + ' <span class="badge ' + standStatusCls(w.status) + '">' + standStatusText(w.status) + '</span></div>'
      + '<div class="mr-main">Wind FROM ' + esc(w.dir) + ' &middot; ' + windKtMph(w) + ' &rarr; Scent ' + esc(w.downwind) + '</div>'
      + ((w.shift && w.shift.shift) || w.bad_hours_warning ? '<div class="mr-note">' + (w.shift && w.shift.shift ? esc(w.shift.text) : '') + (w.bad_hours_warning ? (w.shift && w.shift.shift ? ' &middot; ' : '') + 'Bad wind part of sit (' + esc(uniqDirs(w.bad_hours).join(', ')) + ')' : '') + '</div>' : '');
  }

  function drawStandLayers() {
    if (!standMap || !window.L) return;
    var L = window.L;
    standLayers.forEach(function (l) { standMap.removeLayer(l); });
    standLayers = [];
    var ds = RDATA.days[rselected].date;
    RDATA.stands.forEach(function (st, i) {
      if (standFocus !== -1 && i !== standFocus) return; // single-stand view: hide neighboring stands entirely
      var w = standWin(st, ds, standPeriod);
      var focus = i === standFocus;
      // facing sightline (dashed white), drawn first so it sits under the cone
      var facings = (st.facingDegs && st.facingDegs.length) ? st.facingDegs : ((st.facingDeg !== undefined && st.facingDeg !== null) ? [st.facingDeg] : []);
      if (st.facingArc && facings.length > 1) {
        var arc = [];
        var a0 = facings[0], a1 = facings[facings.length - 1];
        var span = ((a1 - a0) % 360 + 360) % 360;
        for (var aa = 0; aa <= span + 0.01; aa += 4) arc.push(destPoint(st.lat, st.lon, a0 + aa, STAND_RADIUS_M + 22));
        if (span % 4 > 0.01) arc.push(destPoint(st.lat, st.lon, a1, STAND_RADIUS_M + 22)); // end the arc exactly on the last facing
        standLayers.push(L.polyline(arc, { color: '#000000', weight: 5, opacity: 0.55, dashArray: '7 6' }).addTo(standMap));
        standLayers.push(L.polyline(arc, { color: '#ffffff', weight: 3, opacity: 0.95, dashArray: '7 6' }).addTo(standMap));
        facings = [];
      }
      facings.forEach(function (fd) {
        var facingDeg = fd;
        var fEnd = destPoint(st.lat, st.lon, facingDeg, STAND_RADIUS_M + 25);
        var fl = L.polyline([[st.lat, st.lon], fEnd], { color: '#ffffff', weight: 3, dashArray: '8 7', opacity: 0.95 }).addTo(standMap);
        var fa = L.marker(fEnd, { interactive: false, icon: L.divIcon({ className: 'face-arrow', iconSize: [18, 18], iconAnchor: [9, 9],
          html: '<svg viewBox="0 0 18 18" style="transform:rotate(' + facingDeg + 'deg)"><path d="M9 1 L16 16 L9 12 L2 16 Z" fill="#fff" stroke="#000" stroke-width="1.4" stroke-linejoin="round"/></svg>' }) }).addTo(standMap);
        standLayers.push(fl, fa);
      });
      if (w && w.downwind_deg !== null && w.downwind_deg !== undefined) {
        var col = STAND_COLORS[w.status] || STAND_COLORS.Neutral;
        var pts = [[st.lat, st.lon]];
        for (var a = -STAND_HALF_ANGLE; a <= STAND_HALF_ANGLE + 0.01; a += 2.5) pts.push(destPoint(st.lat, st.lon, w.downwind_deg + a, STAND_RADIUS_M));
        pts.push([st.lat, st.lon]);
        standLayers.push(L.polygon(pts, { color: '#ffffff', weight: 4, opacity: 0.95, fill: false }).addTo(standMap));
        standLayers.push(L.polygon(pts, { color: col, weight: 2.5, opacity: 1, fillColor: col, fillOpacity: focus ? 0.5 : 0.35 }).addTo(standMap));
        var cEnd = destPoint(st.lat, st.lon, w.downwind_deg, STAND_RADIUS_M - 8);
        standLayers.push(L.polyline([[st.lat, st.lon], cEnd], { color: '#ffffff', weight: 5, opacity: 0.95 }).addTo(standMap));
        standLayers.push(L.polyline([[st.lat, st.lon], cEnd], { color: col, weight: 2.5, opacity: 1 }).addTo(standMap));
        standLayers.push(L.marker(cEnd, { interactive: false, icon: L.divIcon({ className: 'cone-arrow', iconSize: [20, 20], iconAnchor: [10, 10],
          html: '<svg viewBox="0 0 20 20" style="transform:rotate(' + w.downwind_deg + 'deg)"><path d="M10 1 L18 18 L10 13.5 L2 18 Z" fill="' + col + '" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>' }) }).addTo(standMap));
      }
      // Stand dot as a circleMarker on the same vector layer/projection as the cone and sightlines: exact GPS point.
      var dot = L.circleMarker([st.lat, st.lon], { radius: 9, color: '#ffd23f', weight: 3,
        fillColor: '#ffffff', fillOpacity: 1, className: 'stand-dot' }).addTo(standMap);
      var lab = L.marker([st.lat, st.lon], { interactive: false, keyboard: false, icon: L.divIcon({ className: 'stand-label-anchor', iconSize: [0, 0], iconAnchor: [0, 0],
        html: '<span class="pin-label sel pos-' + labelPos(st, i) + '">' + esc(st.name) + '</span>' }) }).addTo(standMap);
      (function (idx) { dot.on('click', function () { focusStand(idx); }); })(i);
      standLayers.push(dot, lab);
    });
    updateReadout();
    if (standFocus === -1) fitAllStands();
  }

  function labelPos(st, i) {
    if (standFocus !== -1) return i === standFocus ? 'right' : 'right';
    return st.labelPos || 'right';
  }
  function standView(st) { return [st.lat, st.lon]; } // selected stand dead center, zoom 17 (~400 yd wide)
  function fitAllStands() {
    var L = window.L;
    var b = L.latLngBounds(RDATA.stands.map(function (s) { return [s.lat, s.lon]; }));
    var lg = document.querySelector('.map-legend');
    var bottom = (lg ? lg.offsetHeight + 26 : 70) + 40;
    // integer zoom so tiles stay sharp; labels need room on every side
    standMap.fitBounds(b, { paddingTopLeft: [70, 50], paddingBottomRight: [70, bottom], animate: false });
  }
  function labelsOverlapPanels() {
    var panels = [document.getElementById('map-readout'), document.querySelector('.map-legend')].filter(Boolean).map(function (e) { return e.getBoundingClientRect(); });
    var labs = Array.prototype.map.call(document.querySelectorAll('#stand-map .pin-label, #stand-map .pin-dot'), function (e) { return e.getBoundingClientRect(); });
    return labs.some(function (a) { return panels.some(function (p) { return !(a.right < p.left || a.left > p.right || a.bottom < p.top || a.top > p.bottom); }); });
  }
  function applyStandView() {
    if (!standMap || !window.L) return;
    standMap.invalidateSize(false);
    if (standFocus === -1) {
      // provisional fit; refined after labels are drawn (see drawStandLayers)
      var ro = null;
      standMap.fitBounds(window.L.latLngBounds(RDATA.stands.map(function (s) { return [s.lat, s.lon]; })), { paddingTopLeft: [44, (ro ? ro.offsetHeight : 120) + 42], paddingBottomRight: [44, 104], animate: false });
    } else {
      standMap.invalidateSize(false);
      // frame ~400 yd x 400 yd: +/-200 yd (182.88 m) from the stand in every direction
      var stf = RDATA.stands[standFocus];
      var fb = window.L.latLngBounds([destPoint(stf.lat, stf.lon, 0, 182.88), destPoint(stf.lat, stf.lon, 90, 182.88),
        destPoint(stf.lat, stf.lon, 180, 182.88), destPoint(stf.lat, stf.lon, 270, 182.88)]);
      standMap.fitBounds(fb, { padding: [0, 0], animate: false });
    }
  }
  function focusStand(i) {
    standFocus = i;
    applyStandView();
    Array.prototype.forEach.call(document.querySelectorAll('.jbtn'), function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-i') === i)); });
    Array.prototype.forEach.call(document.querySelectorAll('.stand-card'), function (c) { c.classList.toggle('focused', +c.getAttribute('data-i') === i); });
    drawStandLayers();
  }

  function setStandPeriod(p) {
    standPeriod = p;
    Array.prototype.forEach.call(document.querySelectorAll('.ptab'), function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-p') === p)); });
    Array.prototype.forEach.call(document.querySelectorAll('.spbox'), function (b) { b.classList.toggle('active', b.getAttribute('data-p') === p); });
    drawStandLayers();
  }

  // Satellite base layers: Google Satellite by default, USGS and Esri as backups
  var BASE_LAYERS = {
    google: { name: 'Google', url: 'https://mt{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}', opts: { subdomains: ['0', '1', '2', '3'], maxZoom: 20, maxNativeZoom: 20, attribution: 'Imagery &copy; Google' } },
    usgs: { name: 'USGS', url: 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}', opts: { maxZoom: 20, maxNativeZoom: 16, attribution: 'Imagery &copy; USGS National Map' } },
    esri: { name: 'Esri', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', opts: { maxZoom: 20, maxNativeZoom: 19, attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics' } }
  };
  var baseLayerKey = 'google';
  try { var savedBase = localStorage.getItem('fa-basemap'); if (savedBase && BASE_LAYERS[savedBase]) baseLayerKey = savedBase; } catch (e) {}
  var baseLayer = null;
  function setBaseLayer(key) {
    if (!standMap || !window.L || !BASE_LAYERS[key]) return;
    if (baseLayer) standMap.removeLayer(baseLayer);
    baseLayerKey = key;
    try { localStorage.setItem('fa-basemap', key); } catch (e) {}
    window.__standTilesLoaded = false;
    window.__standBaseLayer = key;
    baseLayer = window.L.tileLayer(BASE_LAYERS[key].url, BASE_LAYERS[key].opts).addTo(standMap);
    baseLayer.on('load', function () { window.__standTilesLoaded = true; });
    Array.prototype.forEach.call(document.querySelectorAll('.blbtn'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-bl') === key)); });
  }

  function initStands() {
    var el = document.getElementById('stand-map');
    if (standMap) { standMap.remove(); standMap = null; standLayers = []; }
    if (!el || !RDATA.stands || !RDATA.stands.length) return;
    if (!window.L) { el.innerHTML = '<p class="err">Map library did not load. Stand wind data is listed below.</p>'; return; }
    var L = window.L;
    standMap = L.map(el, { zoomControl: false, attributionControl: true, scrollWheelZoom: false, zoomSnap: 0.1 });
    applyStandView();
    setBaseLayer(baseLayerKey);
    drawStandLayers();
    Array.prototype.forEach.call(document.querySelectorAll('.ptab'), function (b) {
      b.addEventListener('click', function () { setStandPeriod(b.getAttribute('data-p')); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('.blbtn'), function (b) {
      b.addEventListener('click', function () { setBaseLayer(b.getAttribute('data-bl')); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('.spbox'), function (b) {
      b.addEventListener('click', function () { standFocus = +b.getAttribute('data-i'); setStandPeriod(b.getAttribute('data-p')); focusStand(standFocus); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('.jbtn'), function (b) {
      b.addEventListener('click', function () { focusStand(+b.getAttribute('data-i')); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('.stand-head'), function (b) {
      b.addEventListener('click', function () { focusStand(+b.getAttribute('data-i')); var m = document.getElementById('stand-map'); if (m) m.scrollIntoView({ block: 'center' }); });
    });
  }

  function renderStandsSection() {
    var wrap = document.getElementById('stands-wrap');
    if (!wrap) return;
    wrap.innerHTML = renderStands(RDATA);
    initStands();
  }

  function renderRhine() {
    setHeader('rhine');
    var app = document.getElementById('app');
    if (!RDATA || !RDATA.days) { app.innerHTML = '<p class="err">Data did not load. Tap Refresh.</p>'; return; }
    if (rselected >= RDATA.days.length) rselected = 0;
    app.innerHTML = renderRhineTabs(RDATA) + '<div id="solbar-wrap">' + renderRhineSolunarBar(RDATA) + '</div>'
      + '<div id="stands-wrap"></div>'
      + '<div id="summary-wrap">' + renderRhineSummary(RDATA) + '</div>'
      + '<div id="details">' + renderRhineSolunar(RDATA) + renderRhineWeather(RDATA) + renderRhineRiver(RDATA) + '</div>';
    Array.prototype.forEach.call(app.querySelectorAll('.tab'), function (b) {
      b.addEventListener('click', function () {
        rselected = +b.getAttribute('data-i');
        Array.prototype.forEach.call(app.querySelectorAll('.tab'), function (x) { x.setAttribute('aria-selected', String(+x.getAttribute('data-i') === rselected)); });
        document.getElementById('solbar-wrap').innerHTML = renderRhineSolunarBar(RDATA);
        document.getElementById('summary-wrap').innerHTML = renderRhineSummary(RDATA);
        document.getElementById('details').innerHTML = renderRhineSolunar(RDATA) + renderRhineWeather(RDATA) + renderRhineRiver(RDATA);
        renderStandsSection();
      });
    });
    renderStandsSection();
    renderRhineFoot(RDATA);
  }

  // ---------- Rhine refresh ----------
  var RC = window.RhineCore;
  function isoET(ms) {
    var d = new Date(ms);
    var p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d);
    var o = {}; p.forEach(function (x) { o[x.type] = x.value; });
    var hh = o.hour === '24' ? '00' : o.hour;
    var probe = new Date(Date.UTC(+o.year, +o.month - 1, +o.day, 17));
    var ph = +new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', hour12: false }).format(probe) % 24;
    var off = ph - 17;
    return o.year + '-' + o.month + '-' + o.day + 'T' + hh + ':' + o.minute + (off === -4 ? '-04:00' : '-05:00');
  }
  function etLabel(d) {
    var p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).formatToParts(d);
    var o = {}; p.forEach(function (x) { o[x.type] = x.value; });
    return o.weekday + ' ' + o.month + ' ' + o.day + ', ' + o.year + ' ' + o.hour + ':' + o.minute + ' ' + o.dayPeriod.toUpperCase() + ' ET';
  }
  function etMidnight(ds) {
    var g = new Date(ds + 'T00:00:00-05:00');
    var chk = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', hour12: false }).format(g);
    if ((+chk % 24) !== 0) g = new Date(ds + 'T00:00:00-04:00');
    return g;
  }
  function rhineAstroDays(dates) {
    var A = window.Astronomy;
    var obs = new A.Observer(RC.LAT, RC.LON, 56);
    return dates.map(function (ds) {
      var start = etMidnight(ds);
      var nextMid = etMidnight(C.addDays(ds, 1)).getTime();
      function within(t) { var d = t ? t.date : null; return d && d.getTime() < nextMid ? d.toISOString() : null; }
      var st = new Date(start.getTime());
      var noon = new Date(start.getTime() + 12 * 3600000);
      var rs = function (body, dir) { return within(A.SearchRiseSet(body, obs, dir, st, 1.2)); };
      var al = function (dir, a) { return within(A.SearchAltitude(A.Body.Sun, obs, dir, st, 1.2, a)); };
      var ha = function (hh) { var r = A.SearchHourAngle(A.Body.Moon, obs, hh, st, 1); return within(r ? r.time : null); };
      var illum = A.Illumination(A.Body.Moon, noon).phase_fraction * 100;
      var pa = A.MoonPhase(noon);
      function phaseTime(angle) { var t = A.SearchMoonPhase(angle, noon, 40); return t ? t.date.toISOString() : null; }
      return {
        date: ds,
        sunrise: rs(A.Body.Sun, +1), sunset: rs(A.Body.Sun, -1),
        first_light: al(+1, -6), last_light: al(-1, -6),
        moonrise: rs(A.Body.Moon, +1), moonset: rs(A.Body.Moon, -1),
        moon_overhead: ha(0), moon_underfoot: ha(12),
        illum_pct: Math.round(illum * 10) / 10, phase_angle: Math.round(pa * 100) / 100,
        next_full_moon: phaseTime(180), next_new_moon: phaseTime(0),
        prev_full_moon: null, prev_new_moon: null
      };
    });
  }
  function usgsValues(j, param) {
    var list = (j.value && j.value.timeSeries) || [];
    for (var i = 0; i < list.length; i++) {
      var ts = list[i];
      if (ts.variable.variableCode[0].value !== param) continue;
      var out = [];
      ts.values[0].value.forEach(function (v) {
        var val = parseFloat(v.value);
        if (isNaN(val) || val <= -999999) return;
        out.push([new Date(v.dateTime).getTime(), val, v.dateTime]);
      });
      return out;
    }
    return [];
  }

  function refreshRhine() {
    if (refreshingR) return;
    refreshingR = true;
    var btn = document.getElementById('refresh');
    var status = document.getElementById('refresh-status');
    btn.disabled = true;
    status.textContent = 'Refreshing live data...';
    var base = RDATA && RDATA.inputs ? JSON.parse(JSON.stringify(RDATA.inputs)) : null;
    if (!base) { status.textContent = 'Refresh unavailable: saved data missing.'; btn.disabled = false; refreshingR = false; return; }
    var today = RC.dateInTZ(new Date());
    var dates = [today, C.addDays(today, 1), C.addDays(today, 2)];
    var omUrl = 'https://api.open-meteo.com/v1/forecast?latitude=' + RC.LAT + '&longitude=' + RC.LON + '&timezone=America%2FNew_York'
      + '&past_days=4&forecast_days=3&wind_speed_unit=kn&temperature_unit=fahrenheit&precipitation_unit=inch'
      + '&daily=sunrise,sunset,weather_code'
      + '&hourly=temperature_2m,apparent_temperature,precipitation_probability,precipitation,wind_speed_10m,wind_gusts_10m,wind_direction_10m,pressure_msl,cloud_cover,relative_humidity_2m,weather_code';
    var usgs = 'https://waterservices.usgs.gov/nwis/iv/?format=json&sites=02215260&period=P9D&parameterCd=';
    var ok = [], kept = [];
    var jobs = [];
    jobs.push(fetchJson(omUrl).then(function (j) { base.raw.open_meteo = j; ok.push('weather'); }, function () { kept.push('weather'); }));
    var river = base.raw.river;
    jobs.push(fetchJson(usgs + '00065').then(function (j) {
      var vals = usgsValues(j, '00065');
      if (!vals.length) throw new Error('no stage');
      var last = vals[vals.length - 1];
      var pairs = vals.map(function (v) { return [v[0], v[1]]; });
      river.stage_ft = r2(last[1]);
      river.stage_time = isoET(last[0]);
      var p24 = atOrBefore(pairs, last[0] - 86400000), p7 = atOrBefore(pairs, last[0] - 7 * 86400000);
      river.change_24h_ft = p24 ? r2(last[1] - p24[1]) : null;
      river.change_7d_ft = p7 ? r2(last[1] - p7[1]) : null;
      river.stage_7d_ago_ft = p7 ? r2(p7[1]) : null;
      river.trend_24h = trendWord(river.change_24h_ft, 0.10);
      river.trend_7d = trendWord(river.change_7d_ft, 0.30);
      ok.push('USGS river gauge');
    }, function () { kept.push('USGS river gauge'); }).catch(function () { kept.push('USGS river gauge'); }));
    jobs.push(fetchJson(usgs + '00060').then(function (j) {
      var q = usgsValues(j, '00060');
      if (q.length) { river.discharge_cfs = Math.round(q[q.length - 1][1]); river.discharge_time = isoET(q[q.length - 1][0]); }
    }, function () {}).catch(function () {}));
    jobs.push(fetchJson(usgs + '00010').then(function (j) {
      var t = usgsValues(j, '00010');
      if (t.length) { river.water_temp_f = Math.round((t[t.length - 1][1] * 9 / 5 + 32) * 10) / 10; river.water_temp_time = isoET(t[t.length - 1][0]); }
    }, function () {}).catch(function () {}));
    jobs.push(fetchJson('https://api.water.noaa.gov/nwps/v1/gauges/ABBG1').then(function (n) {
      var f = n.flood && n.flood.categories ? n.flood.categories : null;
      if (f) {
        ['action', 'minor', 'moderate', 'major'].forEach(function (k) { if (f[k] && typeof f[k].stage === 'number' && f[k].stage > -999) river.flood[k] = f[k].stage; });
      }
      river.nwps_category = n.status && n.status.observed ? n.status.observed.floodCategory : river.nwps_category;
      if (n.name) river.nwps_name = n.name;
      ok.push('NWS flood stages');
    }, function () { kept.push('NWS flood stages'); }));
    jobs.push(fetch('https://api.weather.gov/points/' + RC.LAT.toFixed(4) + ',' + RC.LON.toFixed(4), { cache: 'no-store' }).then(function (r) { return r.json(); })
      .then(function (p) { return fetchJson(p.properties.forecast); })
      .then(function (f) {
        base.raw.nws = f.properties.periods.slice(0, 6).map(function (x) {
          return { name: x.name, start: x.startTime, temp_f: x.temperature, wind: x.windDirection + ' ' + x.windSpeed, short: x.shortForecast, pop: x.probabilityOfPrecipitation ? x.probabilityOfPrecipitation.value : null };
        });
        ok.push('NWS forecast');
      }, function () { kept.push('NWS forecast'); }));

    Promise.all(jobs).then(function () {
      base.raw.dates = dates;
      try { base.raw.astro = rhineAstroDays(dates); ok.push('sun and moon'); } catch (e) { kept.push('sun and moon'); }
      var built = RC.buildRhine({ raw: base.raw, updated_iso: base.updated_iso, updated_label: base.updated_label });
      built.inputs = base;
      built.refreshed_label = etLabel(new Date());
      RDATA = built;
      renderRhine();
      var msg = 'Refreshed ' + built.refreshed_label + '. Live: ' + ok.join(', ') + '.';
      if (kept.length) msg += ' Kept from saved update: ' + kept.join(', ') + '.';
      status.textContent = msg;
      window.__rhineRefreshResult = { ok: ok, kept: kept, at: built.refreshed_label };
    }).catch(function (e) {
      status.textContent = 'Refresh failed: ' + (e && e.message ? e.message : e) + '. Showing saved data.';
    }).then(function () {
      btn.disabled = false;
      refreshingR = false;
    });
  }

  // ---------------- v2.1: Cheatham Dam, TN fishing page ----------------
  var CDATA = ROOT && ROOT.cheatham ? ROOT.cheatham : null;
  var cselected = 0;
  var refreshingC = false;
  var CC = window.CheathamCore;
  ICONS.ramp = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4v9l9 7h7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 4v7M12 4v9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  ICONS.dam = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18M5 5v14M19 5v14M5 12h14M9 12v7M15 12v7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';

  function cBadge(st) {
    var cls = st === 'Good' || st === 'Normal' ? 'b-good' : (st === 'Caution' || st === 'Low' || st === 'Above full pool' ? 'b-warn' : (st === 'Bad' || st === 'High' || st === 'Very low' ? 'b-bad' : 'b-info'));
    return '<span class="badge ' + cls + '">' + esc(st) + '</span>';
  }
  function cClarityBadge(st) {
    var cls = /clear/.test(st) ? 'b-good' : (/stained/.test(st) ? 'b-warn' : (/muddy/.test(st) ? 'b-bad' : 'b-info'));
    return '<span class="badge ' + cls + '">' + esc(st) + '</span>';
  }
  function flowBadge(lv) {
    var cls = lv === 'Low' || lv === 'Light' || lv === 'Moderate' ? 'b-good' : (lv === 'Strong' ? 'b-warn' : (lv === 'Very strong' ? 'b-bad' : 'b-info'));
    return '<span class="badge ' + cls + '">' + esc(lv) + ' flow</span>';
  }

  function renderCheathamTabs(d) {
    var h = '<div class="tabs" role="tablist">';
    d.days.forEach(function (day, i) {
      h += '<button class="tab" role="tab" type="button" data-i="' + i + '" aria-selected="' + (i === cselected) + '">' + esc(day.label.weekday) + '<small>' + esc(day.label.date) + '</small></button>';
    });
    return h + '</div>';
  }

  function renderCheathamSummary(d) {
    var day = d.days[cselected], w = day.weather, s = day.solunar;
    var dam = d.dam, ps = d.pool_status, fl = d.flow_level, sc = day.schedule || {};
    var h = '<section class="card summary" id="summary"><h2>' + esc(day.label.weekday) + ', ' + esc(day.label.date) + ' Summary</h2>';
    h += '<div class="scores">'
      + '<div class="score"><div class="t">Comfortability</div><div class="n">' + day.comfort.score + '<small>/100</small></div><div class="l badge ' + scoreCls(day.comfort.label) + '">' + esc(day.comfort.label) + '</div></div>'
      + '<div class="score"><div class="t">Fishability</div><div class="n">' + day.fish.score + '<small>/100</small></div><div class="l badge ' + scoreCls(day.fish.label) + '">' + esc(day.fish.label) + '</div></div>'
      + '</div>';
    h += '<p class="ch-target">Striped bass &amp; white bass &middot; Cheatham Dam</p>';
    h += '<p class="bottom">' + esc(day.bottom_line) + '</p>';
    function chip(icon, k, v, extra) {
      return '<div class="chip"><div class="k">' + ICONS[icon] + esc(k) + '</div><div class="v">' + v + '</div>' + (extra || '') + '</div>';
    }
    h += '<div class="chips">';
    h += chip('level', 'Pool (upriver)', num(dam.pool_ft, 2) + ' ft', '<div class="chip-badges">' + cBadge(ps.status) + '</div>');
    h += chip('level', 'Tailwater (below)', num(dam.tailwater_ft, 2) + ' ft', '<div class="chip-note">24 hrs ' + signed(dam.tailwater_change_24h_ft) + ' ft</div>');
    h += chip('flow', 'Discharge', comma(dam.discharge_cfs) + ' cfs', '<div class="chip-badges">' + flowBadge(fl.level) + '</div>');
    h += chip('flow', 'Scheduled release', sc.min_cfs !== null && sc.min_cfs !== undefined ? comma(sc.min_cfs) + '-' + comma(sc.max_cfs) + ' cfs' : 'n/a', '<div class="chip-note">' + (sc.spill_max_cfs ? 'Spillway up to ' + comma(sc.spill_max_cfs) + ' cfs' : 'No spill scheduled') + '</div>');
    h += chip('temp', 'Water temp', dam.water_temp_f !== null && dam.water_temp_f !== undefined ? num(dam.water_temp_f, 1) + '&deg;F' : 'n/a', '<div class="chip-note">USGS Bordeaux, upriver</div>');
    h += chip('wind', 'Wind', esc(w.daylight_wind_dir) + ' ' + num(w.daylight_wind_kt) + ' kt', '<div class="chip-note">Gusts ' + num(w.daylight_gust_kt) + ' kt</div>');
    h += chip('temp', 'Air high / low', num(w.high_f) + '&deg; / ' + num(w.low_f) + '&deg;F', '<div class="chip-note">Feels ' + num(w.feels_high_f) + '&deg; / ' + num(w.feels_low_f) + '&deg;</div>');
    h += chip('moon', 'Best solunar', s.best ? esc(s.best.label) : 'n/a', '<div class="chip-note">' + esc(s.rating) + ' &middot; ' + esc(s.phase_name) + '</div>');
    h += '</div>';
    var rs = [];
    if (day.comfort.reasons.length) rs.push('Comfort: ' + day.comfort.reasons.join(', '));
    if (day.fish.reasons.length) rs.push('Fishing: ' + day.fish.reasons.join(', '));
    if (rs.length) { h += '<ul class="why">' + rs.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'; }
    h += '</section>';
    return h;
  }

  function renderRampDecision(d) {
    var dam = d.dam, rd = d.ramp_decision, ramps = d.ramps || {}, fl = d.flow_level;
    var up = ramps.up || {}, dn = ramps.down || {}, alt = ramps.alt_up;
    var h = '<section class="card ramp" id="ramp-decision"><h2>' + ICONS.ramp + 'Dam &amp; Ramp Decision</h2>';
    h += '<p class="ramp-pick"><b>' + (rd.pick === 'either' ? 'Either ramp' : (rd.pick === 'up' ? 'Lock A (upriver)' : 'North Side (downriver)')) + ':</b> ' + esc(rd.why) + '</p>';
    h += '<div class="ramp-grid">';
    // Upriver
    h += '<div class="ramp-card up' + (rd.pick === 'up' ? ' pick' : '') + '" id="ramp-up"><div class="rc-side">Upriver &middot; Lock A (Pool)</div>'
      + '<div class="rc-name">' + esc(up.name) + '</div><div class="rc-status">' + cBadge(rd.up.status) + '</div>'
      + '<div class="rc-big">' + num(dam.pool_ft, 2) + '<small> ft</small></div><div class="rc-lab">Pool elevation</div>'
      + '<ul class="rc-list"><li>Normal pool 385.0 ft (' + signed(dam.pool_ft !== null && dam.pool_ft !== undefined ? dam.pool_ft - 385 : null) + ' ft)</li>'
      + '<li>Pool 24 hrs ' + signed(dam.pool_change_24h_ft) + ' ft &middot; 7 days ' + signed(dam.pool_change_7d_ft) + ' ft</li>'
      + '<li>Inflow ' + comma(dam.inflow_cfs) + ' cfs</li></ul>'
      + '<ul class="rc-call">' + rd.up.callouts.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'
      + '<a class="sbtn rc-btn" id="map-locka" href="' + esc(up.maps) + '" target="_blank" rel="noopener">Google Maps: Lock A</a>'
      + '<p class="src rc-coord">' + num(up.lat, 5) + ', ' + num(up.lon, 5) + ' &middot; north bank</p>'
      + (alt ? '<p class="src rc-alt">Also upriver: <a href="' + esc(alt.maps) + '" target="_blank" rel="noopener">' + esc(alt.name) + '</a>, closer to the dam.</p>' : '')
      + '</div>';
    // Downriver
    h += '<div class="ramp-card down' + (rd.pick === 'down' ? ' pick' : '') + '" id="ramp-down"><div class="rc-side">Downriver &middot; North Side (Tailwater)</div>'
      + '<div class="rc-name">North Side Tailwater Ramp</div><div class="rc-status">' + cBadge(rd.down.status) + '</div>'
      + '<div class="rc-big">' + num(dam.tailwater_ft, 2) + '<small> ft</small></div><div class="rc-lab">Tailwater elevation</div>'
      + '<ul class="rc-list"><li>Discharge ' + comma(dam.discharge_cfs) + ' cfs</li>'
      + '<li>Turbines ' + comma(dam.turbine_cfs) + ' &middot; spillway ' + comma(dam.spillway_cfs) + ' cfs</li>'
      + '<li>Tailwater 24 hr range ' + num(dam.tailwater_24h_min_ft, 2) + '-' + num(dam.tailwater_24h_max_ft, 2) + ' ft</li></ul>'
      + '<ul class="rc-call">' + rd.down.callouts.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'
      + '<a class="sbtn rc-btn" id="map-northside" href="' + esc(dn.maps) + '" target="_blank" rel="noopener">Google Maps: North Side</a>'
      + '<p class="src rc-coord">' + num(dn.lat, 5) + ', ' + num(dn.lon, 5) + ' &middot; north (right) bank below dam</p>'
      + '<p class="src rc-alt">Listed as &ldquo;' + esc(dn.name) + '&rdquo; on onWater.</p>'
      + '</div>';
    h += '</div>';
    h += '<p class="src">Dam readings: USACE CWMS Cheatham, ' + esc(when(dam.discharge_time)) + '. Flow: ' + esc(fl.level) + '. Water can rise quickly below the dam when generation starts.</p>';
    h += '</section>';
    return h;
  }

  function renderCheathamReport(d) {
    var h = '<section class="card report" id="report"><h2>Cheatham Dam Fishing Report</h2>';
    h += '<p style="margin:0 0 6px">No recent Cheatham Dam or Cheatham Reservoir fishing report is posted right now. TWRA&rsquo;s weekly fishing report for this week lists other lakes and has no Cheatham entry.</p>';
    h += '<p class="src" style="margin:0 0 6px">Striped bass or hybrid: 2 per day, 15-inch minimum. White bass: 15 per day, no length limit (TWRA Cheatham Reservoir regulations).</p>';
    h += '<p style="margin:0"><a href="https://www.tn.gov/twra/fishing/weekly-fishing-report.html" target="_blank" rel="noopener">TWRA weekly fishing report</a> &middot; '
      + '<a href="https://www.tn.gov/twra/fishing/where-to-fish/middle-tennessee-r2/cheatham-reservoir.html" target="_blank" rel="noopener">TWRA Cheatham Reservoir</a> &middot; '
      + '<a href="https://water.usace.army.mil/overview/lrn/locations/chpt1" target="_blank" rel="noopener">USACE Cheatham water data</a></p></section>';
    return h;
  }

  function renderCheathamSolunar(d) {
    var day = d.days[cselected], s = day.solunar;
    var h = '<section class="card" id="solunar"><h2>' + ICONS.moon + 'Solunar &amp; Moon &middot; ' + esc(day.label.short) + '</h2>';
    h += '<div class="sol-row"><span class="lab">Solunar rating</span><span class="val">' + esc(s.rating) + ' (' + s.score + '/100)</span></div>';
    h += '<h3>Major periods (about 2 hrs)</h3>';
    if (!s.majors.length) h += '<p class="src">None in this day</p>';
    s.majors.forEach(function (m) { h += '<div class="win major' + (s.best && s.best.label === m.label ? ' best' : '') + '"><span>' + esc(m.cause) + (s.best && s.best.label === m.label ? ' &middot; best' : '') + '</span><span class="val">' + esc(m.label) + '</span></div>'; });
    h += '<h3>Minor periods (about 1 hr)</h3>';
    if (!s.minors.length) h += '<p class="src">None in this day</p>';
    s.minors.forEach(function (m) { h += '<div class="win minor' + (s.best && s.best.label === m.label ? ' best' : '') + '"><span>' + esc(m.cause) + (s.best && s.best.label === m.label ? ' &middot; best' : '') + '</span><span class="val">' + esc(m.label) + '</span></div>'; });
    h += '<h3>Moon &amp; sun times</h3>';
    h += '<div class="sol-row"><span class="lab">Moon phase</span><span class="val">' + esc(s.phase_name) + ' &middot; ' + num(s.illum_pct) + '% lit</span></div>';
    if (s.phase_note) h += '<div class="sol-row"><span class="lab">Next phase</span><span class="val">' + esc(s.phase_note) + ' CT</span></div>';
    h += '<div class="sol-row"><span class="lab">Moonrise / Moonset</span><span class="val">' + esc(s.moonrise_label) + ' / ' + esc(s.moonset_label) + '</span></div>';
    h += '<div class="sol-row"><span class="lab">First light / Sunrise</span><span class="val">' + esc(s.first_light_label) + ' / ' + esc(s.sunrise_label) + '</span></div>';
    h += '<div class="sol-row"><span class="lab">Sunset / Last light</span><span class="val">' + esc(s.sunset_label) + ' / ' + esc(s.last_light_label) + '</span></div>';
    h += '<p class="src">All times Central. First light and last light are civil twilight. Computed for Cheatham Lock and Dam.</p></section>';
    return h;
  }

  function renderCheathamWeather(d) {
    var day = d.days[cselected], w = day.weather;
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
    h += '</tbody></table>';
    if (Array.isArray(d.nws) && d.nws.length && cselected === 0) {
      h += '<h3>National Weather Service</h3><ul class="why">';
      d.nws.forEach(function (p) { h += '<li><b>' + esc(p.name) + ':</b> ' + esc(p.short) + ', ' + num(p.temp_f) + '&deg;F, wind ' + esc((p.wind || '').trim()) + (p.pop !== null && p.pop !== undefined ? ', ' + p.pop + '% rain' : '') + '</li>'; });
      h += '</ul>';
    }
    h += '<p class="src">Wind in knots (kt). Forecast: Open-Meteo for Cheatham Dam.</p></section>';
    return h;
  }

  function renderCheathamWater(d) {
    var dam = d.dam, ps = d.pool_status, fl = d.flow_level, cl = d.clarity, rain = d.rain;
    var day = d.days[cselected], sc = day.schedule || {};
    var g = dam.gauges || {};
    var h = '<section class="card water" id="water"><h2>' + ICONS.dam + 'Water &amp; Dam Conditions</h2>';
    h += '<div class="dam-two"><div><div class="pool">' + num(dam.pool_ft, 2) + '<small> ft</small></div><p class="src">Headwater / pool (upriver)</p></div>'
      + '<div><div class="pool">' + num(dam.tailwater_ft, 2) + '<small> ft</small></div><p class="src">Tailwater (below dam)</p></div></div>';
    h += '<div class="badges">' + cBadge(ps.status) + flowBadge(fl.level) + cClarityBadge(cl.risk) + '</div>';
    h += '<p class="src">' + esc(ps.text) + '. Head ' + num(dam.head_ft, 2) + ' ft (pool minus tailwater).</p>';
    h += '<table><tbody>';
    h += row('level', 'Pool vs full pool 385.0 ft', signed(dam.pool_ft !== null && dam.pool_ft !== undefined ? dam.pool_ft - 385 : null) + ' ft<br><span class="src">' + esc(when(dam.pool_time)) + ' &middot; 24 hrs ' + signed(dam.pool_change_24h_ft) + ' ft &middot; 7 days ' + signed(dam.pool_change_7d_ft) + ' ft</span>');
    h += row('level', 'Pool vs winter pool 384.0 ft', signed(dam.pool_ft !== null && dam.pool_ft !== undefined ? dam.pool_ft - 384 : null) + ' ft');
    h += row('level', 'Tailwater elevation', num(dam.tailwater_ft, 2) + ' ft<br><span class="src">' + esc(when(dam.tailwater_time)) + ' &middot; 24 hrs ' + signed(dam.tailwater_change_24h_ft) + ' ft &middot; 24 hr range ' + num(dam.tailwater_24h_min_ft, 2) + '-' + num(dam.tailwater_24h_max_ft, 2) + ' ft</span>');
    h += row('flow', 'Total discharge', comma(dam.discharge_cfs) + ' cfs<br><span class="src">' + esc(when(dam.discharge_time)) + ' &middot; 24 hr avg ' + comma(dam.discharge_24h_avg_cfs) + ' cfs</span>');
    h += row('flow', 'Turbine release', comma(dam.turbine_cfs) + ' cfs');
    h += row('flow', 'Spillway release', comma(dam.spillway_cfs) + ' cfs');
    h += row('flow', 'Inflow to pool', comma(dam.inflow_cfs) + ' cfs<br><span class="src">24 hr avg ' + comma(dam.inflow_24h_avg_cfs) + ' cfs</span>');
    h += row('temp', 'Water temp', dam.water_temp_f !== null && dam.water_temp_f !== undefined
      ? num(dam.water_temp_f, 1) + '&deg;F' + (dam.water_temp_change_24h_f !== null && dam.water_temp_change_24h_f !== undefined ? ' &middot; 24 hrs ' + signed(dam.water_temp_change_24h_f, 1) + '&deg;F' : '')
        + '<br><span class="src">' + esc(dam.water_temp_source) + ', ' + num(dam.water_temp_distance_mi, 1) + ' mi upriver &middot; ' + esc(when(dam.water_temp_time)) + '</span>'
      : 'Unavailable');
    h += row('rain', 'Rain near dam, 72 hrs', num(rain.total_72h_in, 2) + ' in<br><span class="src">' + rain.days.map(function (x) { return esc(x.label) + ' ' + num(x.precip_in, 2) + ' in'; }).join(' &middot; ') + '</span>');
    h += '</tbody></table>';

    h += '<h3>' + ICONS.flow + ' Generation &amp; release schedule &middot; ' + esc(day.label.short) + '</h3>';
    if (sc.blocks && sc.blocks.length) {
      h += '<table class="sched"><thead><tr><th>Time (CT)</th><th>Release</th><th>Units</th><th>MW</th></tr></thead><tbody>';
      sc.blocks.forEach(function (b) {
        h += '<tr><td class="k">' + esc(b.range) + '</td><td class="v">' + comma(b.flow_cfs) + ' cfs' + (b.spill_cfs ? ' + spill ' + comma(b.spill_cfs) : '') + '</td><td class="v">' + (b.units !== null && b.units !== undefined ? b.units : 'n/a') + '</td><td class="v">' + (b.mw !== null && b.mw !== undefined ? b.mw : '&ndash;') + '</td></tr>';
      });
      h += '</tbody></table><p class="src">USACE CWMS scheduled turbine release and TVA generation forecast. Schedules can change without notice. Units estimated from release.</p>';
    } else h += '<p class="src">No schedule published for this day.</p>';
    h += '<p style="margin:6px 0 0"><a href="https://www.lrn-wc.usace.army.mil/preschedule.shtml" target="_blank" rel="noopener">USACE Nashville generation schedule</a></p>';

    h += '<h3>' + ICONS.eye + ' Clarity: ' + esc(cl.risk) + '</h3><ul class="why">';
    (cl.why || []).forEach(function (x) { h += '<li>' + esc(x) + '</li>'; });
    h += '</ul>';

    h += '<h3>' + ICONS.level + ' Cumberland River gauges</h3><table><tbody>';
    if (g.ashland) h += row('level', 'Ashland City (upriver, ' + num(g.ashland.distance_mi, 1) + ' mi)', g.ashland.gage_height_ft !== undefined ? 'Gage ' + num(g.ashland.gage_height_ft, 2) + ' ft<br><span class="src">USGS 03431790 &middot; ' + esc(when(g.ashland.gage_height_time)) + ' &middot; 24 hrs ' + signed(g.ashland.gage_change_24h_ft) + ' ft</span>' : 'No recent data');
    if (g.bordeaux) h += row('level', 'Bordeaux (upriver, ' + num(g.bordeaux.distance_mi, 1) + ' mi)', (g.bordeaux.gage_height_ft !== undefined ? 'Gage ' + num(g.bordeaux.gage_height_ft, 2) + ' ft' : 'Gage n/a') + (g.bordeaux.elevation_ft !== undefined ? ' &middot; elev ' + num(g.bordeaux.elevation_ft, 2) + ' ft' : '') + '<br><span class="src">USGS 03431514 &middot; ' + esc(when(g.bordeaux.gage_height_time)) + (g.bordeaux.water_temp_f !== undefined ? ' &middot; water ' + num(g.bordeaux.water_temp_f, 1) + '&deg;F' : '') + '</span>');
    if (g.below) h += row('level', 'Below Cheatham Dam (' + num(g.below.distance_mi, 1) + ' mi)', (g.below.gage_height_ft !== undefined ? 'Gage ' + num(g.below.gage_height_ft, 2) + ' ft' : 'No recent data') + '<br><span class="src">USGS 03435000</span>');
    h += '</tbody></table></section>';
    return h;
  }

  function renderCheathamFoot(d) {
    var h = '<h2>Data Sources &amp; Notes</h2><ul>';
    h += '<li>Pool, tailwater, discharge, turbine and spillway flow, inflow: USACE CWMS Nashville District, Cheatham Lock &amp; Dam (CHPT1 / ASHT1), hourly.</li>';
    h += '<li>Release and generation schedule: USACE CWMS scheduled turbine flow and <a href="https://www.lrn-wc.usace.army.mil/preschedule.shtml" target="_blank" rel="noopener">USACE LRN generation schedule</a>.</li>';
    h += '<li>Normal pool: full pool 385.0 ft (USACE and TWRA); winter pool 384.0 ft (TWRA).</li>';
    h += '<li>Water temperature and river gauges: USGS <a href="https://waterdata.usgs.gov/monitoring-location/03431514/" target="_blank" rel="noopener">03431514 Bordeaux</a> and <a href="https://waterdata.usgs.gov/monitoring-location/03431790/" target="_blank" rel="noopener">03431790 Ashland City</a>. The Cheatham tailwater temperature sensor is not reporting.</li>';
    h += '<li>Ramps: Lock A ramp GPS from the cheatham.uslakes.info ramp listing; North Side tailwater ramp from the onWater &ldquo;Cheatham Dam boat ramp&rdquo; listing and OpenStreetMap.</li>';
    h += '<li>Weather: Open-Meteo and National Weather Service. Sun, moon and solunar: Astronomy Engine.</li>';
    h += '<li>Snapshot built ' + esc(d.updated_label) + '.' + (d.refreshed_label ? ' Last browser refresh ' + esc(d.refreshed_label) + '.' : '') + '</li>';
    h += '</ul>';
    document.getElementById('foot').innerHTML = h;
  }

  function renderCheatham() {
    setHeader('cheatham');
    var app = document.getElementById('app');
    if (!CDATA || !CDATA.days) { app.innerHTML = '<p class="err">Data did not load. Tap Refresh.</p>'; return; }
    if (cselected >= CDATA.days.length) cselected = 0;
    document.getElementById('updated').textContent = 'Updated ' + CDATA.updated_label + (CDATA.refreshed_label ? ' · Refreshed ' + CDATA.refreshed_label : '');
    function body() {
      return '<div id="summary-wrap">' + renderCheathamSummary(CDATA) + '</div>' + renderRampDecision(CDATA)
        + '<div id="details">' + renderCheathamSolunar(CDATA) + renderCheathamWeather(CDATA) + renderCheathamWater(CDATA) + '</div>';
    }
    app.innerHTML = renderCheathamReport(CDATA) + renderCheathamTabs(CDATA) + body();
    Array.prototype.forEach.call(app.querySelectorAll('.tab'), function (b) {
      b.addEventListener('click', function () {
        cselected = +b.getAttribute('data-i');
        renderCheatham();
        window.scrollTo(0, 0);
      });
    });
    renderCheathamFoot(CDATA);
  }

  // ---------- Cheatham refresh (live in the browser) ----------
  var CH_SERIES = {
    pool: 'CHPT1-CHEATHAM.Elev-Pool.Inst.1Hour.0.man-rev',
    tailwater: 'ASHT1-CHEATHAM.Elev-Tail.Inst.1Hour.0.man-rev',
    discharge: 'ASHT1-CHEATHAM.Flow.Ave.1Hour.1Hour.man-rev',
    turbine: 'ASHT1-CHEATHAM.Flow-Turbine.Ave.1Hour.1Hour.man-rev',
    spillway: 'ASHT1-CHEATHAM.Flow-Spillway.Ave.1Hour.1Hour.man-rev',
    inflow: 'CHPT1-CHEATHAM.Flow-In.Ave.1Hour.1Hour.man-rev'
  };
  var CH_FORECAST = {
    flow: 'Cheatham Dam-Turbines.Flow.Ave.1Hour.1Hour.celrn-cwms-forecast',
    spill: 'Cheatham Dam-Spillway.Flow.Ave.1Hour.1Hour.celrn-cwms-forecast',
    gen_mw: 'ASHT1-CHEATHAM.Energy.Total.1Hour.1Hour.tva-fct'
  };
  function cwmsVals(j) { return (j.values || []).filter(function (v) { return v[1] !== null; }).map(function (v) { return [v[0], v[1]]; }); }
  function usgsLive(site, param) {
    return fetchJson('https://waterservices.usgs.gov/nwis/iv/?format=json&sites=' + site + '&parameterCd=' + param + '&period=P9D').then(function (j) {
      var list = (j.value && j.value.timeSeries) || [];
      for (var i = 0; i < list.length; i++) {
        if (list[i].variable.variableCode[0].value !== param) continue;
        var out = [];
        list[i].values[0].value.forEach(function (v) { var x = parseFloat(v.value); if (!isNaN(x) && x > -999999) out.push([new Date(v.dateTime).getTime(), x]); });
        return out;
      }
      return [];
    });
  }
  function chAstroDays(dates) {
    var A = window.Astronomy;
    var obs = new A.Observer(CC.LAT, CC.LON, 117);
    return dates.map(function (ds) {
      var start = ctMidnightLocal(ds);
      var nextMid = ctMidnightLocal(C.addDays(ds, 1)).getTime();
      function within(t) { return t && t.date && t.date.getTime() < nextMid ? t.date.toISOString() : null; }
      var noon = new Date(start.getTime() + 12 * 3600000);
      var rs = function (body, dir) { return within(A.SearchRiseSet(body, obs, dir, start, 1.2)); };
      var al = function (dir, a) { return within(A.SearchAltitude(A.Body.Sun, obs, dir, start, 1.2, a)); };
      var ha = function (h) { var r = A.SearchHourAngle(A.Body.Moon, obs, h, start, 1); return within(r ? r.time : null); };
      function phaseTime(angle) { var t = A.SearchMoonPhase(angle, noon, 40); return t ? t.date.toISOString() : null; }
      return {
        date: ds,
        sunrise: rs(A.Body.Sun, +1), sunset: rs(A.Body.Sun, -1),
        first_light: al(+1, -6), last_light: al(-1, -6),
        moonrise: rs(A.Body.Moon, +1), moonset: rs(A.Body.Moon, -1),
        moon_overhead: ha(0), moon_underfoot: ha(12),
        illum_pct: Math.round(A.Illumination(A.Body.Moon, noon).phase_fraction * 1000) / 10,
        phase_angle: Math.round(A.MoonPhase(noon) * 100) / 100,
        next_full_moon: phaseTime(180), next_new_moon: phaseTime(0), prev_full_moon: null, prev_new_moon: null
      };
    });
  }
  function avg24(s) { var l = s.filter(function (v) { return v[0] > s[s.length - 1][0] - 86400000; }); return l.length ? Math.round(l.reduce(function (a, v) { return a + v[1]; }, 0) / l.length) : null; }

  function refreshCheatham() {
    if (refreshingC) return;
    refreshingC = true;
    var btn = document.getElementById('refresh');
    var status = document.getElementById('refresh-status');
    btn.disabled = true;
    status.textContent = 'Refreshing live data...';
    var base = CDATA && CDATA.inputs ? JSON.parse(JSON.stringify(CDATA.inputs)) : null;
    if (!base) { status.textContent = 'Refresh unavailable: saved data missing.'; btn.disabled = false; refreshingC = false; return; }
    var today = C.ctDateStr(new Date());
    var dates = [today, C.addDays(today, 1), C.addDays(today, 2)];
    var omUrl = 'https://api.open-meteo.com/v1/forecast?latitude=' + CC.LAT + '&longitude=' + CC.LON + '&timezone=America%2FChicago'
      + '&past_days=4&forecast_days=3&wind_speed_unit=kn&temperature_unit=fahrenheit&precipitation_unit=inch'
      + '&daily=sunrise,sunset,weather_code'
      + '&hourly=temperature_2m,apparent_temperature,precipitation_probability,precipitation,wind_speed_10m,wind_gusts_10m,wind_direction_10m,pressure_msl,cloud_cover,relative_humidity_2m,weather_code';
    var begin = new Date(Date.now() - 9 * 86400000).toISOString().replace(/\.\d{3}Z$/, 'Z');
    var end = new Date(Date.now() + 4 * 86400000).toISOString().replace(/\.\d{3}Z$/, 'Z');
    var ok = [], kept = [];
    var jobs = [];
    jobs.push(fetchJson(omUrl).then(function (j) { base.raw.open_meteo = j; ok.push('weather'); }, function () { kept.push('weather'); }));
    jobs.push(fetch('https://api.weather.gov/points/' + CC.LAT + ',' + CC.LON, { cache: 'no-store' }).then(function (r) { return r.json(); })
      .then(function (p) { return fetchJson(p.properties.forecast); })
      .then(function (f) {
        base.raw.nws = f.properties.periods.slice(0, 6).map(function (x) { return { name: x.name, start: x.startTime, temp_f: x.temperature, wind: x.windDirection + ' ' + x.windSpeed, short: x.shortForecast, pop: x.probabilityOfPrecipitation ? x.probabilityOfPrecipitation.value : null }; });
        ok.push('NWS forecast');
      }, function () { kept.push('NWS forecast'); }));
    var series = {};
    Object.keys(CH_SERIES).forEach(function (k) {
      jobs.push(fetchJson(CWMS + encodeURIComponent(CH_SERIES[k]) + '&begin=' + begin).then(function (j) { series[k] = cwmsVals(j); }, function () { series[k] = null; }));
    });
    var fc = {};
    Object.keys(CH_FORECAST).forEach(function (k) {
      jobs.push(fetchJson(CWMS + encodeURIComponent(CH_FORECAST[k]) + '&begin=' + begin + '&end=' + end).then(function (j) { fc[k] = cwmsVals(j); }, function () { fc[k] = null; }));
    });
    var ug = {};
    jobs.push(usgsLive('03431790', '00065').then(function (v) { ug.ashland = v; }, function () { ug.ashland = null; }));
    jobs.push(usgsLive('03431514', '00065').then(function (v) { ug.bord_gh = v; }, function () { ug.bord_gh = null; }));
    jobs.push(usgsLive('03431514', '00010').then(function (v) { ug.bord_t = v; }, function () { ug.bord_t = null; }));
    jobs.push(usgsLive('03431514', '63160').then(function (v) { ug.bord_e = v; }, function () { ug.bord_e = null; }));

    Promise.all(jobs).then(function () {
      var dam = base.raw.dam;
      var cwmsOk = false;
      function vals(k) { return series[k] && series[k].length ? series[k] : null; }
      var pool = vals('pool');
      if (pool) {
        cwmsOk = true;
        var last = pool[pool.length - 1];
        dam.pool_ft = r2(last[1]); dam.pool_time = isoCT(last[0]);
        var p24 = atOrBefore(pool, last[0] - 86400000), p7 = atOrBefore(pool, last[0] - 7 * 86400000);
        dam.pool_change_24h_ft = p24 ? r2(last[1] - p24[1]) : null;
        dam.pool_change_7d_ft = p7 ? r2(last[1] - p7[1]) : null;
        dam.trend_24h = trendWord(dam.pool_change_24h_ft);
      }
      var tw = vals('tailwater');
      if (tw) {
        cwmsOk = true;
        var l2 = tw[tw.length - 1];
        dam.tailwater_ft = r2(l2[1]); dam.tailwater_time = isoCT(l2[0]);
        var t24 = atOrBefore(tw, l2[0] - 86400000);
        dam.tailwater_change_24h_ft = t24 ? r2(l2[1] - t24[1]) : null;
        var l24 = tw.filter(function (v) { return v[0] > l2[0] - 86400000; }).map(function (v) { return v[1]; });
        dam.tailwater_24h_min_ft = r2(Math.min.apply(null, l24)); dam.tailwater_24h_max_ft = r2(Math.max.apply(null, l24));
      }
      [['discharge', 'discharge'], ['turbine', 'turbine'], ['spillway', 'spillway'], ['inflow', 'inflow']].forEach(function (p) {
        var s = vals(p[0]);
        if (s) {
          cwmsOk = true;
          dam[p[1] + '_cfs'] = Math.round(s[s.length - 1][1]);
          dam[p[1] + '_time'] = isoCT(s[s.length - 1][0]);
          dam[p[1] + '_24h_avg_cfs'] = avg24(s);
        }
      });
      if (dam.pool_ft !== null && dam.pool_ft !== undefined && dam.tailwater_ft !== null && dam.tailwater_ft !== undefined) dam.head_ft = r2(dam.pool_ft - dam.tailwater_ft);
      if (cwmsOk) ok.push('USACE dam readings'); else kept.push('USACE dam readings');
      var fcOk = false;
      Object.keys(fc).forEach(function (k) { if (fc[k] && fc[k].length) { base.raw.forecast[k] = fc[k]; fcOk = true; } });
      if (fcOk) ok.push('generation schedule'); else kept.push('generation schedule');
      var g = dam.gauges || (dam.gauges = {});
      var ugOk = false;
      if (ug.ashland && ug.ashland.length) {
        ugOk = true;
        var a = ug.ashland[ug.ashland.length - 1];
        g.ashland = g.ashland || { site: '03431790' };
        g.ashland.gage_height_ft = r2(a[1]); g.ashland.gage_height_time = isoCT(a[0]);
        var a24 = atOrBefore(ug.ashland, a[0] - 86400000);
        g.ashland.gage_change_24h_ft = a24 ? r2(a[1] - a24[1]) : null;
      }
      g.bordeaux = g.bordeaux || { site: '03431514' };
      if (ug.bord_gh && ug.bord_gh.length) {
        ugOk = true;
        var b = ug.bord_gh[ug.bord_gh.length - 1];
        g.bordeaux.gage_height_ft = r2(b[1]); g.bordeaux.gage_height_time = isoCT(b[0]);
        var b24 = atOrBefore(ug.bord_gh, b[0] - 86400000);
        g.bordeaux.gage_change_24h_ft = b24 ? r2(b[1] - b24[1]) : null;
      }
      if (ug.bord_e && ug.bord_e.length) g.bordeaux.elevation_ft = r2(ug.bord_e[ug.bord_e.length - 1][1]);
      if (ug.bord_t && ug.bord_t.length) {
        ugOk = true;
        var c = ug.bord_t[ug.bord_t.length - 1];
        var tf = Math.round((c[1] * 9 / 5 + 32) * 10) / 10;
        g.bordeaux.water_temp_f = tf; g.bordeaux.water_temp_time = isoCT(c[0]);
        var c24 = atOrBefore(ug.bord_t, c[0] - 86400000);
        g.bordeaux.water_temp_change_24h_f = c24 ? Math.round((c[1] - c24[1]) * 9 / 5 * 10) / 10 : null;
        dam.water_temp_f = tf; dam.water_temp_time = g.bordeaux.water_temp_time; dam.water_temp_change_24h_f = g.bordeaux.water_temp_change_24h_f;
      }
      if (ugOk) ok.push('USGS gauges'); else kept.push('USGS gauges');
      kept.push('USACE schedule page link only');

      base.raw.dates = dates;
      try { base.raw.astro = chAstroDays(dates); ok.push('sun and moon'); } catch (e) { kept.push('sun and moon'); }
      var built = CC.buildCheatham({ raw: base.raw, updated_iso: base.updated_iso, updated_label: base.updated_label });
      built.inputs = base;
      built.refreshed_label = ctLabel(new Date());
      CDATA = built;
      renderCheatham();
      var msg = 'Refreshed ' + built.refreshed_label + '. Live: ' + ok.join(', ') + '.';
      if (kept.length) msg += ' Kept from saved update: ' + kept.join(', ') + '.';
      status.textContent = msg;
      window.__cheathamRefreshResult = { ok: ok, kept: kept, at: built.refreshed_label };
    }).catch(function (e) {
      status.textContent = 'Refresh failed: ' + (e && e.message ? e.message : e) + '. Showing saved data.';
    }).then(function () {
      btn.disabled = false;
      refreshingC = false;
    });
  }

  // ---------------- Light / Dark mode (dark by default, saved in localStorage) ----------------
  function currentTheme() { return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark'; }
  function paintThemeButton() {
    var b = document.getElementById('theme-toggle');
    if (!b) return;
    var dark = currentTheme() === 'dark';
    var icon = dark
      ? '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>'
      : '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>';
    b.innerHTML = icon + '<span>' + (dark ? 'Light' : 'Dark') + '</span>';
    b.setAttribute('aria-pressed', String(dark));
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', dark ? '#0b1117' : '#0f2a3d');
  }
  function setTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('fa-theme', t); } catch (e) {}
    paintThemeButton();
  }
  if (document.getElementById('theme-toggle')) {
    document.getElementById('theme-toggle').addEventListener('click', function () { setTheme(currentTheme() === 'dark' ? 'light' : 'dark'); });
  }
  paintThemeButton();

  document.getElementById('refresh').addEventListener('click', function () {
    if (page === 'rhine') refreshRhine(); else if (page === 'cheatham') refreshCheatham(); else refresh();
  });
  document.getElementById('back').addEventListener('click', function () { location.hash = ''; });
  window.addEventListener('hashchange', route);

  function start() {
    if (ROOT && ROOT.version >= 3) { DATA = ROOT.linton || null; RDATA = ROOT.rhine || null; CDATA = ROOT.cheatham || CDATA; }
    route();
  }
  if (!ROOT) {
    fetch('data.json', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) { ROOT = j; start(); }).catch(function () { start(); });
  } else {
    start();
  }
})();
