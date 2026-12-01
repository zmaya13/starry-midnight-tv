/* The Box sets look for the TV Shows section: shows are keep-cases standing on walnut shelves, a show is an open case with a disc for
   each season, and Play the evening lines up what you are part-way through. Written for Chromium 47 (no arrow functions, no CSS
   variables). Only the cases near the highlight exist, and moving the highlight changes two of them. tv.js hands over what it needs in `c`. */
window.StarryBoxSets = function (c) {
  'use strict';
  var h = c.h, api = c.api, safe = c.safe, pen = document.createElement('canvas').getContext('2d');
  var chrome = /Chrome\/(\d+)/.exec(navigator.userAgent), LITE = chrome ? Number(chrome[1]) < 60 : /Tizen [23]./.test(navigator.userAgent), watchingNow = [], freshNow = [], casts = 0;
  var COLORS = ['#7d3b2e', '#31524a', '#80612a', '#3d4468', '#54415e', '#2f5a6b', '#6b4a2a', '#375238', '#6a2f48', '#2e4a7a', '#735a3f', '#8a4a2a'];
  var BLACK = 'linear-gradient(90deg,#17171a,#2c2c31 50%,#101012)';
  var SHELLS = [[BLACK, '#b3121f'], ['linear-gradient(90deg,#123a74,#2f6fc0 45%,#0f2f60)', '#12407e'], [BLACK, '#1d1d22'], ['linear-gradient(90deg,#4d5158,#a5abb5 45%,#4a4e55)', '#343a44'], [BLACK, '#0d5a5f']];
  var CATS = '<svg class="bx-cats" width="178" height="196" viewBox="0 0 178 196" aria-hidden="true"><defs><linearGradient id="bxbz" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3d999"/><stop offset=".32" stop-color="#9a6d2b"/><stop offset=".6" stop-color="#5b3b14"/><stop offset="1" stop-color="#b98b42"/></linearGradient></defs><rect x="0" y="176" width="178" height="20" rx="3" fill="url(#bxbz)"/><rect x="0" y="0" width="9" height="180" rx="3" fill="url(#bxbz)"/><circle cx="104" cy="62" r="58" fill="none" stroke="url(#bxbz)" stroke-width="9"/><path d="M46 178c-6-34 2-58 20-70l-3-26 14 13h12l13-13-2 27c14 12 19 34 15 69zM112 178c-3-26 2-44 14-54l-3-22 12 11h10l12-11-2 23c12 10 16 30 12 53z" fill="url(#bxbz)"/><path d="M70 100c4 3 14 3 18 0M60 120c-6 16-8 34-6 52M132 120c3 2 10 2 13 0" fill="none" stroke="#f7e3b2" stroke-opacity=".6" stroke-width="2.5"/></svg>';

  function esc(t) { return String(t === undefined || t === null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }
  function hash(t) { var n = 7, i; t = String(t); for (i = 0; i < t.length; i++) n = (n * 31 + t.charCodeAt(i)) % 9973; return n; }
  function picture(id, type, width) { return api.picture(id, type, width); }
  function poster(x, width) { return x.art || picture(x.id, 'Primary', width); }
  function fits(text, size, width, lines) {
    pen.font = 'bold ' + size + 'px Arial, sans-serif'; if (lines === 1) return pen.measureText(text).width <= width - 4;
    var used = 1, x = 0, ok = true; text.split(/\s+/).forEach(function (w) { var m = pen.measureText(w + ' ').width; if (m > width - 2) ok = false; if (x + m > width) { used++; x = m; } else x += m; }); return ok && used <= lines;
  }
  function sayFit(text, size, width) { pen.font = size + 'px Arial, sans-serif'; if (pen.measureText(text).width <= width) return text; while (text && pen.measureText(text + '…').width > width) text = text.slice(0, -1); return text.replace(/[\s,.:;–-]+$/, '') + '…'; }
  // As much of the text as fits on three lines, ending in … when there is more.
  function threeLines(text, size, width) {
    pen.font = size + 'px Arial, sans-serif'; var words = text.split(/\s+/), line = 1, x = 0, out = [], i;
    for (i = 0; i < words.length; i++) { var m = pen.measureText(words[i] + ' ').width; if (x + m > width) { line++; x = 0; } if (line > 3) { out.length = Math.max(0, out.length - 1); return out.join(' ').replace(/[\s,.:;–-]+$/, '') + '…'; } x += m; out.push(words[i]); }
    return out.join(' ');
  }
  function div(cls, x, y, w, hh, html) { var el = h('div', cls); el.style.left = x + 'px'; el.style.top = y + 'px'; if (w) el.style.width = w + 'px'; if (hh) el.style.height = hh + 'px'; if (html) el.innerHTML = html; return el; }
  function newPage() { var el = h('div', 'page bx' + (LITE ? ' lite' : '')); el.addEventListener('scroll', function () { if (el.scrollLeft) el.scrollLeft = 0; if (el.scrollTop) el.scrollTop = 0; }); return el; }   // it never scrolls, even when the browser wants to follow the highlight
  function plural(n, one) { return n + ' ' + one + (n === 1 ? '' : 's'); }
  function code(e) { return 'S' + (e.ParentIndexNumber === 0 ? 0 : e.ParentIndexNumber || 1) + ' E' + (e.IndexNumber || '?'); }
  function minutes(e) { var u = e.UserData || {}, t = (e.RunTimeTicks || 0) - (u.PlaybackPositionTicks || 0); return e.RunTimeTicks && t > 0 ? Math.max(1, Math.round(t / 600000000)) : 0; }
  function leftText(e) { return e.UserData && e.UserData.PlaybackPositionTicks > 0 && minutes(e) ? minutes(e) + ' min left' : ''; }
  function slab(text, fn, main, key) { var el = c.focusable(h('button', 'bx-btn' + (main ? ' main' : ''), text)); el.onclick = fn; el.setAttribute('data-key', key); return el; }

  /* ── a case ── */
  // One entry on a shelf: the show, how many seasons it has, and (when you are part-way through) the episode to carry on with.
  function entry(show, ep) { return { id: show.Id, show: show, ep: ep || null, name: show.Name || '', seasons: show.ChildCount || 0, art: show._poster || '' }; }
  function shellOf(x) { return SHELLS[hash(x.name) % SHELLS.length]; }
  function spineWidth(x) { return 66 + Math.min(x.seasons || 1, 12) * 4; }
  // The side: moulded shell, hinge grooves, and a paper insert under clear film with the art, the name and the season count.
  function side(x, w, hh) {
    var n = hash(x.name), sl = shellOf(x), edge = w < 60 ? 8 : 10, iw = w - edge * 2, ih = hh - 26, paper = n % 3, artH = Math.min(94, Math.round(iw * 1.2)), pw = Math.round(Math.max(iw * 2.1, ih * 0.34)), light = paper === 1, ink = light ? '#17171a' : '#fff';
    var top = paper === 2 ? 38 : 32 + artH, room = ih - top - 74, size = 30, lines = 1, most = Math.floor(iw * 0.62), k, src = esc(poster(x, 300));
    for (k = Math.min(30, most); k >= 18 && !fits(x.name, k, room, 1); k--); size = k;
    if (size < 18) { lines = 2; for (k = Math.min(22, Math.floor(iw / 2.25)); k >= 13 && !fits(x.name, k, room, 2); k--); size = Math.max(13, k); }
    var lh = Math.round(size * 1.1), art = paper === 2 ? '<img data-art="' + src + '" data-w="300" alt="" style="height:' + ih + 'px;width:' + Math.round(ih * 0.667) + 'px;top:0;left:' + (-Math.round((ih * 0.667 - iw) * (0.3 + n % 40 / 100))) + 'px"><div class="bx-a bx-dark"></div>'
      : '<div class="bx-a" style="left:0;top:25px;width:' + iw + 'px;height:' + artH + 'px;overflow:hidden"><img data-art="' + src + '" data-w="300" alt="" style="width:' + pw + 'px;left:' + (-Math.round((pw - iw) / 2)) + 'px;top:' + (-Math.round(pw * 0.2)) + 'px"></div>';
    return '<div class="bx-a bx-full" style="background:' + sl[0] + '"></div><div class="bx-a bx-full bx-round"></div><div class="bx-a bx-groove" style="left:' + (edge - 5) + 'px"></div><div class="bx-a bx-groove" style="right:' + (edge - 5) + 'px"></div><div class="bx-a bx-lip t"></div><div class="bx-a bx-lip u"></div>'
      + '<div class="bx-a bx-insert" style="left:' + edge + 'px;width:' + iw + 'px;background:' + (light ? '#ece9e2' : COLORS[n % COLORS.length]) + '">' + art + '<div class="bx-a bx-band" style="background:' + sl[1] + '">' + (iw >= 70 ? 'TV SERIES' : 'TV') + '</div>'
      + '<div class="bx-a bx-nm' + (lines === 1 ? ' one' : '') + (light ? '' : ' lit') + '" style="top:' + top + 'px;width:' + room + 'px;font-size:' + size + 'px;line-height:' + lh + 'px;color:' + ink + ';max-height:' + lh * lines + 'px;margin-left:' + Math.round((fits(x.name, size, room, 1) ? lh : lh * lines) / 2) + 'px">' + esc(x.name) + '</div>'
      + (x.seasons ? '<div class="bx-a bx-num" style="color:' + ink + '">' + x.seasons + '<div>' + (x.seasons === 1 ? 'season' : 'seasons') + '</div></div>' : '') + '<div class="bx-a bx-emb"></div><div class="bx-a bx-film"></div></div>';
  }
  function spine(x, w, hh) { var el = h('div', 'bx-sp bx-spine'); el.style.width = w + 'px'; el.style.height = hh + 'px'; el.innerHTML = side(x, w, hh); return c.art.fill(el); }
  // The whole case, turned a little so its side shows.
  function whole(x, w, hh, thick, extra) {
    var el = h('div', 'bx-case'); el.style.width = w + 'px'; el.style.height = hh + 'px';
    el.innerHTML = '<div class="bx-a bx-rot"><div class="bx-a bx-edge bx-sp" style="width:' + thick + 'px">' + side(x, thick, hh) + '</div><div class="bx-a bx-face" style="background:' + shellOf(x)[0] + '"><div class="bx-a bx-pic"><img data-art="' + esc(poster(x, 300)) + '" data-w="' + (w > 300 ? 440 : 300) + '" alt="">' + (extra || '') + '</div><div class="bx-a bx-hinge"></div><div class="bx-a bx-notch" style="top:24%"></div><div class="bx-a bx-notch" style="bottom:24%"></div><div class="bx-a bx-gloss"></div></div></div>';
    return c.art.fill(el);
  }
  function progress(e) { var pct = e && e.UserData && e.UserData.PlayedPercentage; return pct > 0 && pct < 100 ? '<div class="bx-a bx-pg"><i style="width:' + Math.round(pct) + '%"></i></div>' : ''; }

  /* ── a shelf ── */
  var HH = 360, OUT = Math.round(HH * 0.68), STEP = 296, ROOM = 1770;
  function shelf(row, y, page) {
    var el = div('bx-shelf', 96, y - 30, 1824, HH + 70), inner = div('bx-row', 30, 30, 1780, HH), nodes = {}, cats = null;
    el.innerHTML = '<div class="bx-a bx-back" style="height:' + (HH + 30) + 'px"></div><div class="bx-a bx-board" style="top:' + (HH + 30) + 'px"></div>'; el.appendChild(inner);
    var plate = div('bx-plate', 50, HH + 32, 0, 0); plate.textContent = row.title; el.appendChild(plate);
    if (row.at === undefined) row.at = 0; row.at = Math.min(row.at, row.list.length - 1);
    var me = { row: row, el: el, on: false };
    function build(k) {
      var x = row.list[k], node = c.focusable(h('button', 'bx-i')); node.setAttribute('data-key', 'bx:' + row.key + ':' + x.id); node.setAttribute('aria-label', x.name);
      node.onclick = function () { c.openItem(x.ep && x.ep._discover ? x.ep : x.show._discover ? x.show : x.show); };
      node.addEventListener('focus', function () { if (page.focusRow) page.focusRow(me, k); });
      inner.appendChild(node); nodes[k] = node; return node;
    }
    function dress(node, k, held) {
      var x = row.list[k], want = row.face ? 'face' : held ? 'held' : 'spine'; if (node.look === want) { node.classList.toggle('foc', held); return; }
      node.look = want; node.textContent = ''; node.className = 'bx-i f ' + want + (held ? ' foc' : '');
      node.appendChild(want === 'spine' ? spine(x, spineWidth(x), HH - 6 - (hash(x.name) % 5) * 8) : want === 'face' ? whole(x, 232, 348, Math.max(48, spineWidth(x) - 14), progress(x.ep)) : whole(x, OUT, HH + 4, spineWidth(x), progress(x.ep)));
    }
    me.layout = function (on) {
      me.on = on; var xs = [], x = 0, n = row.list.length, k, shift;
      for (k = 0; k < n; k++) { xs.push(x); x += row.face ? STEP : on && k === row.at ? OUT + 96 : spineWidth(row.list[k]) + 2; }
      var mid = xs[row.at] + (row.face ? STEP : OUT) / 2; shift = Math.max(0, Math.min(mid - ROOM / 2, Math.max(0, x - ROOM)));
      if (!on && me.shift !== undefined) shift = Math.min(me.shift, Math.max(0, x - ROOM)); me.shift = shift;
      for (k = 0; k < n; k++) {
        var left = xs[k] - shift, near = left > -700 && left < ROOM + 500, node = nodes[k], held = on && k === row.at;
        if (!near && !held) { if (node && node !== document.activeElement) { inner.removeChild(node); delete nodes[k]; } continue; }
        if (!node) node = build(k);
        dress(node, k, held); node.style.zIndex = held ? 6 : 1; node.style.transform = 'translateX(' + Math.round(left + (row.face ? 40 : held ? 52 : 0)) + 'px)';
      }
      var end = x - shift + 12; if (end < 1560) { if (!cats) { cats = h('div', 'bx-a bx-cathold'); cats.innerHTML = CATS.replace(/bxbz/g, 'bxbz' + (++casts)); inner.appendChild(cats); } cats.style.transform = 'translateX(' + Math.round(end) + 'px)'; cats.style.display = ''; } else if (cats) cats.style.display = 'none';
    };
    me.select = function (k) { row.at = k; me.layout(true); if (nodes[k] !== document.activeElement) nodes[k].focus(); };
    me.node = function () { return nodes[row.at]; };
    me.layout(false); return me;
  }
  // Two shelves at a time, with the highlighted show's name across the top and buttons beside it.
  function room(rows, buttons, params, aside) {
    var page = newPage(), title = h('div', 'bx-h'), sub = h('div', 'bx-s'), holder = h('div'), tools = h('div', 'bx-tools'), shelves = [], first = -1, last = null;
    page.appendChild(holder); page.appendChild(title); page.appendChild(sub); page.appendChild(tools); buttons.forEach(function (b) { tools.appendChild(b); });
    if (aside) page.appendChild(h('div', 'bx-aside', aside));
    params.rows = params.rows || {}; rows.forEach(function (r) { r.at = params.rows[r.key] || 0; });
    function describe(x) {
      var s = x.show, e = x.ep; title.textContent = sayFit(x.name, 54, 1080);
      sub.textContent = sayFit([e ? (leftText(e) ? 'Continue ' : 'Next: ') + code(e) : '', e ? leftText(e) : '', s.ProductionYear, x.seasons ? plural(x.seasons, 'season') : '', s.CommunityRating ? '★ ' + Number(s.CommunityRating).toFixed(1) : '', (s.Genres || [])[0]].filter(Boolean).join('  ·  '), 27, 1100);
    }
    function show(n) {
      n = Math.max(0, Math.min(n, rows.length - 2)); if (n === first) return; first = n; holder.textContent = ''; shelves = [];
      [n, n + 1].forEach(function (r, i) { if (rows[r]) { var s = shelf(rows[r], [206, 656][i], page); s.index = r; shelves.push(s); holder.appendChild(s.el); } });
    }
    page.focusRow = function (me, k) { if (last !== me || me.row.at !== k || !me.on) { shelves.forEach(function (s) { if (s !== me && s.on) s.layout(false); }); last = me; me.select(k); } params.row = me.index; params.rows[me.row.key] = k; describe(me.row.list[k]); };
    function enterRow(r) { if (r < first || r > first + 1) show(r < first ? r : r - 1); var s = shelves.filter(function (q) { return q.index === r; })[0]; if (s) s.select(s.row.at); }
    page.move = function (from, dir) {
      if (tools.contains(from)) {
        var list = [].slice.call(tools.children), i = list.indexOf(from); if (dir === 37) return list[i - 1] || 'rail'; if (dir === 39) return list[i + 1] || true; if (dir === 40) { enterRow(params.row || 0); return true; } return true;
      }
      var me = last; if (!me) return true;
      if (dir === 39) { if (me.row.at + 1 < me.row.list.length) me.select(me.row.at + 1); return true; }
      if (dir === 37) { if (me.row.at > 0) { me.select(me.row.at - 1); return true; } return 'rail'; }
      if (dir === 40) { if (me.index + 1 < rows.length) enterRow(me.index + 1); return true; }
      if (me.index > 0) { enterRow(me.index - 1); return true; } return tools.lastChild || true;
    };
    var start = Math.min(params.row || 0, rows.length - 1); show(start); describe(rows[start].list[rows[start].at]);
    var at = shelves.filter(function (s) { return s.index === start; })[0]; return { page: page, focus: at.node() };
  }

  /* ── TV Shows home ── */
  function home(d, go, params) {
    var byId = {}, rows = [], used = {}; d.all.forEach(function (s) { byId[s.Id] = s; });
    function add(title, key, list, face) { if (list.length) rows.push({ title: title, key: key, list: list, face: face }); }
    watchingNow = d.watching; freshNow = d.all.filter(function (s) { return !d.started(s); }).sort(c.byRating);
    add('Continue watching', 'cw', d.watching.map(function (w) { used[w.SeriesId] = 1; return entry(byId[w.SeriesId] || { Id: w.SeriesId || w.Id, Name: w.SeriesName || w.Name, _poster: w._poster, _discover: w._discover }, w); }), true);
    var seen = {}, fresh = []; d.newest.forEach(function (e) { if (byId[e.SeriesId] && !seen[e.SeriesId]) { seen[e.SeriesId] = 1; fresh.push(entry(byId[e.SeriesId])); } });
    d.all.slice().sort(c.byAdded).forEach(function (s) { if (!seen[s.Id]) { seen[s.Id] = 1; fresh.push(entry(s)); } });
    add('New on the shelf', 'new', fresh.slice(0, 18));
    add('Not opened yet', 'fresh', freshNow.slice(0, 24).map(function (s) { return entry(s); }));
    var counts = {}; d.all.forEach(function (s) { (s.Genres || []).forEach(function (g) { counts[g] = (counts[g] || 0) + 1; }); });
    Object.keys(counts).filter(function (g) { return counts[g] >= 4; }).sort(function (a, b) { return counts[b] - counts[a]; }).slice(0, 7).forEach(function (g) { add(g, 'g:' + g, d.all.filter(function (s) { return (s.Genres || []).indexOf(g) >= 0; }).sort(c.byRating).map(function (s) { return entry(s); })); });
    if (rows.length < 2) add('All shows', 'all', d.all.map(function (s) { return entry(s); }));
    return room(rows, [slab('All shows', function () { go('all'); }, false, 'bxb:all'), slab('Genres', function () { go('genres'); }, false, 'bxb:genres'), slab('New episodes', function () { go('new'); }, false, 'bxb:new'), slab('Play the evening', function () { c.go('evening', { rail: 'tv' }); }, true, 'bxb:eve')], params);
  }
  function library(list, sort, buttons, params, aside) {
    var rows = [], PER = 18, i; if (!list.length) return null;
    function letter(s) { return (s.SortName || s.Name || '').replace(/^(the|a|an) /i, '').charAt(0).toUpperCase(); }
    if (sort === 'name') list = list.slice().sort(function (a, b) { var x = (a.Name || '').replace(/^(the|a|an) /i, '').toLowerCase(), y = (b.Name || '').replace(/^(the|a|an) /i, '').toLowerCase(); return x < y ? -1 : x > y ? 1 : 0; });
    for (i = 0; i < list.length; i += PER) { var part = list.slice(i, i + PER), a = letter(part[0]), b = letter(part[part.length - 1]); rows.push({ title: sort === 'name' ? (a === b ? a : a + ' to ' + b) : (i + 1) + ' to ' + (i + part.length), key: 'p' + i, list: part.map(function (s) { return entry(s); }) }); }
    return room(rows, buttons, params, aside);
  }

  /* ── an open case ── */
  function show(full, p, token) {
    var seriesId = full.Type === 'Episode' ? full.SeriesId : full.Id;
    return Promise.all([full.Type === 'Series' ? full : api.item(seriesId), safe(api.seasons(seriesId), [])]).then(function (r) {
      var series = r[0], seasons = r[1], x = entry(series); x.seasons = seasons.length;
      return (full.Type === 'Episode' ? Promise.resolve(full) : safe(c.nextFor(series), null)).then(function (next) {
        var wanted = p.season || (full.Type === 'Episode' ? full.SeasonId : next && next.SeasonId), at = 0; seasons.forEach(function (s, n) { if (s.Id === wanted) at = n; });
        var cache = {}; function load(n) { var id = seasons[n] ? seasons[n].Id : ''; if (!cache[id]) cache[id] = safe(api.episodes(seriesId, id), []).then(function (eps) { return c.scopedEpisodes(seriesId, eps); }); return cache[id]; }
        return load(at).then(function (eps) {
          if (token !== c.epoch()) return null;
          var page = newPage(), target = next || eps.filter(function (e) { return e.IndexNumber; })[0] || eps[0] || null, saved = target ? c.resumeSeconds(target) : 0, wide = c.hasBackdrop(series);
          page.classList.add('open');
          var lid = div('bx-lidwrap', 126, 40, 800, 1000), half = div('bx-lid bx-plastic', 0, 0, 800, 1000), sleeve = div('bx-sleeve', 34, 34, 732, 932); lid.appendChild(half); half.appendChild(sleeve); half.appendChild(div('bx-clip', 9, 150, 0, 0)); half.appendChild(div('bx-clip', 9, 730, 0, 0)); page.appendChild(lid);
          sleeve.innerHTML = '<img data-art="' + esc(picture(seriesId, wide ? 'Backdrop' : 'Primary', wide ? 960 : 600)) + '" data-w="' + (wide ? 960 : 600) + '" alt=""><div class="bx-a bx-fade"></div>'; c.art.fill(sleeve);
          var name = div('bx-h in', 34, 506, 664, 0); name.textContent = sayFit(series.Name, 52, 664); sleeve.appendChild(name);
          var facts = div('bx-s in', 34, 576, 664, 0); facts.textContent = sayFit([series.ProductionYear, plural(seasons.length, 'season'), series.CommunityRating ? '★ ' + Number(series.CommunityRating).toFixed(1) : '', (series.Genres || []).slice(0, 2).join(', ')].filter(Boolean).join('  ·  '), 27, 664); sleeve.appendChild(facts);
          var over = div('bx-over', 34, 626, 664, 111); over.textContent = threeLines(series.Overview || '', 25, 660); sleeve.appendChild(over);
          sleeve.appendChild(div('bx-filmwide', 0, 0, 732, 932));
          var buttons = h('div', 'bx-acts'); sleeve.appendChild(buttons);
          var play = slab(target ? (saved > 5 ? 'Continue' : 'Play') + (target.IndexNumber ? ' ' + code(target) : '') : 'Nothing to play', function () { if (target) c.playItem(target, saved); }, true, 'bx:play'); buttons.appendChild(play);
          if (saved > 5) buttons.appendChild(slab('Start over', function () { c.playItem(target, 0); }, false, 'bx:over'));
          var liked = !!(series.UserData && series.UserData.IsFavorite), fav = slab(liked ? '✓ My List' : '+ My List', function () { api.favorite(series, !liked).then(function () { liked = !liked; fav.textContent = liked ? '✓ My List' : '+ My List'; }).catch(function (e) { c.toast(e.message); }); }, false, 'bx:fav'); buttons.appendChild(fav);
          if (api.viewer() === 'default') { var done = !!(series.UserData && series.UserData.Played), seen = slab(done ? 'Watched ✓' : 'Mark watched', function () { c.markWatched(series, !done).then(function () { done = !done; seen.textContent = done ? 'Watched ✓' : 'Mark watched'; }).catch(function (e) { c.toast(e.message); }); }, false, 'bx:seen'); buttons.appendChild(seen); }
          safe(c.trailerSources(series), null).then(function (src) { if (!src || token !== c.epoch() || !document.body.contains(page) || !(src.local || (src.ids && src.ids.length))) return; buttons.appendChild(slab('Trailer', function () { c.playTrailer(src.local ? { local: series } : { ids: src.ids }, series.Name); }, false, 'bx:trailer')); });

          page.appendChild(div('bx-spinehinge', 926, 60, 26, 960)); page.appendChild(div('bx-plastic', 952, 40, 940, 1000));
          var N = seasons.length, step = Math.min(176, N > 1 ? 680 / (N - 1) : 176), discs = [];
          seasons.forEach(function (s, k) { page.appendChild(div('bx-well', Math.round(980 + k * step) - 6, 56, 212, 212)); });
          seasons.forEach(function (s, k) {
            var el = c.focusable(h('button', 'bx-disc')); el.setAttribute('data-key', 'disc:' + s.Id); el.setAttribute('aria-label', s.Name); el.style.left = Math.round(980 + k * step) + 'px';
            el.innerHTML = '<img class="art" data-art="' + esc(picture(s.Id, 'Primary', 300)) + '" data-w="300" alt=""><div class="bx-a bx-full" style="background:' + COLORS[(k * 5 + hash(series.Name)) % COLORS.length] + ';opacity:.36"></div><div class="bx-a bx-full bx-sheen"></div><div class="bx-a bx-full bx-dim"></div><div class="bx-a bx-hub"></div><div class="bx-a bx-lab">' + (s.IndexNumber > 0 ? s.IndexNumber : 'Extras') + '</div>'; c.art.fill(el);
            el.addEventListener('focus', function () { pick(k); }); el.onclick = function () { focusEps(); }; discs.push(el); page.appendChild(el);
          });
          var book = div('bx-book', 972, 286, 900, 734), head = div('bx-bookh', 44, 14, 820, 0), view = div('bx-view', 30, 72, 870, 655), strip = h('div', 'bx-strip'), rows = [], shown = -1, epsNow = [];
          book.appendChild(div('bx-staple', 10, 150, 0, 0)); book.appendChild(div('bx-staple', 10, 540, 0, 0)); book.appendChild(head); view.appendChild(strip); book.appendChild(view); page.appendChild(book);
          function scroll(n) {
            var top = Math.max(0, Math.min(n - 2, rows.length - 5)); strip.style.transform = 'translateY(' + (-top * 131) + 'px)';
            for (var k = Math.max(0, top - 2); k < Math.min(rows.length, top + 8); k++) if (!rows[k].lit) {
              rows[k].lit = true; (function (img, e) { c.art.set(img, wide ? picture(seriesId, 'Backdrop', 320) : picture(seriesId, 'Primary', 300), wide ? 320 : 300); var probe = new Image(); probe.onload = function () { if (probe.naturalWidth >= probe.naturalHeight * 1.3) c.art.set(img, probe.src, 320); }; probe.src = picture(e.Id, 'Primary', 320); }(rows[k].querySelector('img'), epsNow[k]));
            }
          }
          function fill(n, list) {
            shown = n; epsNow = list; strip.textContent = ''; rows = []; var s = seasons[n], watched = list.filter(function (e) { return e.UserData && e.UserData.Played; }).length;
            head.innerHTML = esc(s ? s.Name : 'Episodes') + '<span>' + plural(list.length, 'episode') + (watched ? '  ·  ' + watched + ' watched' : '') + '</span>';
            list.forEach(function (e, k) {
              var el = c.focusable(h('button', 'bx-ep' + (e.UserData && e.UserData.Played ? ' done' : ''))), pct = (e.UserData && e.UserData.PlayedPercentage) || 0; el.setAttribute('data-key', 'ep:' + e.Id); el.style.top = k * 131 + 'px';
              el.innerHTML = '<span class="n">' + (e.IndexNumber || k + 1) + '</span><img alt=""><span class="t">' + esc(sayFit(e.Name || 'Episode ' + (e.IndexNumber || k + 1), 28, 430)) + '</span><span class="m">' + esc([e.RunTimeTicks ? Math.round(e.RunTimeTicks / 600000000) + ' min' : '', leftText(e)].filter(Boolean).join('  ·  ')) + '</span>' + (e.UserData && e.UserData.Played ? '<span class="d">Seen ✓</span>' : '') + (pct > 0 && pct < 100 ? '<span class="p"><i style="width:' + Math.round(pct) + '%"></i></span>' : '');
              el.addEventListener('focus', function () { p.season = seasons[n] ? seasons[n].Id : ''; scroll(k); }); el.onclick = function () { c.playItem(e, c.resumeSeconds(e)); }; rows.push(el); strip.appendChild(el);
            });
            if (!list.length) strip.appendChild(h('div', 'bx-none', 'No episodes found. Scan this library on your PC.'));
            var go2 = 0; list.forEach(function (e, k) { if (next && e.Id === next.Id) go2 = k; }); scroll(go2); strip.start = go2;
          }
          function stack(n) { discs.forEach(function (el, k) { el.style.zIndex = k === n ? 19 : N - Math.abs(k - n); el.classList.toggle('cur', k === n); }); }
          var timer = null; function pick(n) { if (at === n && shown === n) return; at = n; p.season = seasons[n].Id; stack(n); clearTimeout(timer); timer = setTimeout(function () { load(n).then(function (list) { if (at === n && document.body.contains(page)) fill(n, list); }); }, 180); }
          function focusEps() { if (shown !== at) { load(at).then(function (list) { if (document.body.contains(page)) { fill(at, list); if (rows[strip.start]) rows[strip.start].focus(); } }); return; } if (rows.length) rows[strip.start || 0].focus(); }
          stack(at); fill(at, eps);
          page.move = function (from, dir) {
            var k;
            if (buttons.contains(from)) {
              var list = [].slice.call(buttons.children), r0 = from.offsetTop, i = list.indexOf(from);
              if (dir === 37) return list[i - 1] && list[i - 1].offsetTop === r0 ? list[i - 1] : 'rail';
              if (dir === 39) { if (list[i + 1] && list[i + 1].offsetTop === r0) return list[i + 1]; focusEps(); return true; }
              var other = list.filter(function (b) { return dir === 40 ? b.offsetTop > r0 : b.offsetTop < r0; }); if (other.length) { other.sort(function (a, b) { return Math.abs(a.offsetLeft - from.offsetLeft) - Math.abs(b.offsetLeft - from.offsetLeft); }); return other[0]; }
              if (dir === 38 && discs.length) return discs[at]; return true;
            }
            k = discs.indexOf(from); if (k >= 0) { if (dir === 37) return discs[k - 1] || play; if (dir === 39) return discs[k + 1] || true; if (dir === 40) { focusEps(); return true; } return true; }
            k = rows.indexOf(from); if (k >= 0) { if (dir === 37) return play; if (dir === 40) return rows[k + 1] || true; if (dir === 38) return rows[k - 1] || discs[at] || play; }
            return true;
          };
          return { page: page, focus: full.Type === 'Episode' ? page.querySelector('[data-key="ep:' + full.Id + '"]') || play : play };
        });
      });
    });
  }

  /* ── Play the evening ── */
  function clock(ms) { var d = new Date(ms), hr = d.getHours() % 12 || 12, m = d.getMinutes(); return hr + ':' + (m < 10 ? '0' : '') + m; }
  function evening(p, token) {
    var items = watchingNow.filter(function (w) { return !w._discover && w.Type === 'Episode'; }).slice(0, 3), have = {}; items.forEach(function (e) { have[e.SeriesId] = 1; });
    var spare = freshNow.filter(function (s) { return !have[s.Id]; }).slice(0, 3 - items.length);
    return Promise.all(spare.map(function (s) { return safe(c.nextFor(s).then(function (n) { return n || api.episodes(s.Id, '').then(function (eps) { return eps.filter(function (e) { return e.ParentIndexNumber !== 0; })[0] || null; }); }), null); })).then(function (more) {
      if (token !== c.epoch()) return null; items = items.concat(more.filter(Boolean));
      var page = newPage(), head = h('div', 'bx-h', 'Tonight’s line-up'), sub = h('div', 'bx-s'); page.appendChild(head); page.appendChild(sub); page.appendChild(div('bx-board', 96, 820, 1824, 0));
      if (!items.length) { sub.textContent = 'Start a show first, then come back for an evening of it.'; var none = slab('Back to your shelves', function () { c.go('library', { kind: 'tv' }); }, true, 'bx:none'); none.style.left = '140px'; none.style.top = '220px'; none.classList.add('loose'); page.appendChild(none); return { page: page, focus: none }; }
      var now = Date.now(), t = now, guess = false, cases = [];
      items.forEach(function (e, k) {
        var X = 190 + k * 560, x = entry({ Id: e.SeriesId, Name: e.SeriesName || '' }, e), el = c.focusable(h('button', 'bx-i face eve')), len = minutes(e); if (!len) { len = 45; guess = true; }
        el.setAttribute('data-key', 'eve:' + e.Id); el.setAttribute('aria-label', x.name); el.style.transform = 'translateX(' + X + 'px)'; el.appendChild(whole(x, 400, 580, 86, progress(e))); el.onclick = function () { c.playItem(e, c.resumeSeconds(e)); }; cases.push(el); page.appendChild(el);
        var when = div('bx-when', X, 878, 500, 0); when.textContent = clock(t); page.appendChild(when); var what = div('bx-s in', X, 944, 520, 0); what.textContent = sayFit((x.name ? x.name + '  ' : '') + code(e), 27, 500); page.appendChild(what); t += len * 60000;
      });
      sub.textContent = 'Plays in this order, one after the other. Done ' + (guess ? 'around ' : 'by ') + clock(t) + '.';
      var start = slab('Start the evening', function () { c.playQueue(items); }, true, 'bx:start'); start.classList.add('loose'); start.style.right = '60px'; start.style.top = '42px'; page.appendChild(start);
      page.move = function (from, dir) { if (from === start) return dir === 37 ? 'rail' : dir === 40 ? cases[cases.length - 1] : true; var k = cases.indexOf(from); if (dir === 37) return cases[k - 1] || 'rail'; if (dir === 39) return cases[k + 1] || true; return dir === 38 ? start : true; };
      return { page: page, focus: start };
    });
  }
  return { on: function () { return c.prefs.tvLook !== 'classic'; }, home: home, library: library, show: show, evening: evening, slab: slab, move: function (from, dir) { var page = from.closest('.bx'); return page && page.move ? page.move(from, dir) : true; } };
};
