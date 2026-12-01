/* The Manga look for the Anime section: Home, All anime, the show page and its episodes, laid out like the pages of a comic.
   Written for Chromium 47: no arrow functions, no CSS variables, no clip-path in CSS. Each panel is a button holding its own small
   drawing, so moving the highlight redraws two panels and nothing else. tv.js hands over what it needs in `c`. */
window.StarryManga = function (c) {
  'use strict';
  var h = c.h, api = c.api, safe = c.safe, uid = 0, pen = document.createElement('canvas').getContext('2d');
  var BLACK = '"Arial Black", Arial, sans-serif';
  function esc(t) { return String(t === undefined || t === null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }
  function wide(text, size, heavy) { pen.font = (heavy ? '900 ' : '') + size + 'px ' + (heavy ? BLACK : 'Arial, sans-serif'); return pen.measureText(text).width; }
  function clip(text, size, heavy, width) { text = String(text); if (wide(text, size, heavy) <= width) return text; while (text.length > 1 && wide(text + '…', size, heavy) > width) text = text.slice(0, -1); return text.replace(/[\s,.:;–-]+$/, '') + '…'; }
  function lines(text, size, heavy, width, max) {
    var out = [], line = '', words = String(text).split(/\s+/), i;
    for (i = 0; i < words.length; i++) { var next = line ? line + ' ' + words[i] : words[i]; if (line && wide(next, size, heavy) > width) { out.push(line); line = words[i]; } else line = next; }
    if (line) out.push(line);
    if (out.length > max) { out[max - 1] = out.slice(max - 1).join(' '); out.length = max; }
    return out.map(function (l) { return clip(l, size, heavy, width); });
  }
  function bounds(p) { var xs = p.map(function (a) { return a[0]; }), ys = p.map(function (a) { return a[1]; }), x = Math.min.apply(null, xs), y = Math.min.apply(null, ys); return { x: x, y: y, w: Math.max.apply(null, xs) - x, h: Math.max.apply(null, ys) - y }; }
  function pts(p) { return p.map(function (a) { return a[0] + ',' + a[1]; }).join(' '); }

  /* ── drawing ── */
  function rays(b) {
    var s = '', cx = b.x + b.w / 2, cy = b.y + b.h / 2, R = Math.max(b.w, b.h), n = 48, i;
    for (i = 0; i < n; i++) {
      var a = i / n * Math.PI * 2 + (i % 3) * 0.02, len = 0.47 + ((i * 37) % 17) / 17 * 0.14, d = 0.011 + ((i * 13) % 5) * 0.003;
      s += '<polygon points="' + (cx + Math.cos(a) * b.w * len * 1.12).toFixed(0) + ',' + (cy + Math.sin(a) * b.h * len * 1.12).toFixed(0) + ' ' + (cx + Math.cos(a - d) * R).toFixed(0) + ',' + (cy + Math.sin(a - d) * R).toFixed(0) + ' ' + (cx + Math.cos(a + d) * R).toFixed(0) + ',' + (cy + Math.sin(a + d) * R).toFixed(0) + '" fill="#fff"/>';
    }
    return s;
  }
  // A narration box. (x, y) is its top-left corner; right / bottom pin it by the other edge. max is the widest the words may be.
  function caption(x, y, title, sub, o) {
    o = o || {}; var size = o.size || 36, small = o.small || 28, max = o.max || 620, t = lines(title, size, true, max, o.lines || 2); if (sub) sub = clip(sub, small, false, max);
    var w = Math.max.apply(null, t.map(function (l) { return wide(l, size, true); }).concat(sub ? [wide(sub, small)] : [0])) + 52, hh = t.length * size * 1.14 + (sub ? small + 14 : 0) + 26, s;
    if (o.right) x -= w; if (o.bottom) y -= hh;
    s = '<polygon class="' + (o.red ? 'mg-red' : 'mg-box') + '" points="' + pts([[x + 6, y], [x + w, y + 3], [x + w - 6, y + hh], [x, y + hh - 3]]) + '"/>';
    t.forEach(function (l, i) { s += '<text class="' + (o.red ? 'mg-on' : 'mg-bt') + ' mg-k" x="' + (x + 26) + '" y="' + (y + 14 + size * (0.92 + i * 1.14)).toFixed(1) + '" font-size="' + size + '">' + esc(l) + '</text>'; });
    if (sub) s += '<text class="' + (o.red ? 'mg-on' : 'mg-bt') + '" x="' + (x + 26) + '" y="' + (y + hh - 19).toFixed(1) + '" font-size="' + small + '">' + esc(sub) + '</text>';
    return s;
  }
  function burst(x, y, r, text, under) {
    var p = [], i; for (i = 0; i < 32; i++) { var a = i / 32 * Math.PI * 2, k = i % 2 ? r * 0.78 : r * (1 + ((i * 7) % 5) * 0.035); p.push((x + Math.cos(a) * k * 1.12).toFixed(0) + ',' + (y + Math.sin(a) * k).toFixed(0)); }
    return '<polygon class="mg-red mg-edge" points="' + p.join(' ') + '"/><text class="mg-on mg-k" x="' + x + '" y="' + (y + (under ? 0 : 12)) + '" text-anchor="middle" font-size="' + Math.round(r * 0.48) + '">' + esc(text) + '</text>' + (under ? '<text class="mg-on" x="' + x + '" y="' + (y + r * 0.36).toFixed(0) + '" text-anchor="middle" font-size="' + Math.round(r * 0.27) + '">' + esc(under) + '</text>' : '');
  }
  function bar(x, y, w, pct) { return pct > 0 && pct < 100 ? '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="12" fill="#fff" stroke="#14121a" stroke-width="3"/><rect class="mg-red" x="' + x + '" y="' + y + '" width="' + (w * pct / 100).toFixed(1) + '" height="12" stroke="#14121a" stroke-width="3"/>' : ''; }
  function panel(p, o) {
    var b = bounds(p), id = 'mg' + (++uid), el = h(o.still ? 'div' : 'button', 'mg-p' + (o.seen ? ' seen' : '')), rect = 'x="' + b.x + '" y="' + b.y + '" width="' + b.w + '" height="' + b.h + '"';
    if (!o.still) { c.focusable(el); el.onclick = o.fn; if (o.key) el.setAttribute('data-key', o.key); el.setAttribute('aria-label', o.label || ''); }
    el.style.left = b.x + 'px'; el.style.top = b.y + 'px'; el.style.width = b.w + 'px'; el.style.height = b.h + 'px';
    el.innerHTML = '<svg viewBox="' + b.x + ' ' + b.y + ' ' + b.w + ' ' + b.h + '" width="' + b.w + '" height="' + b.h + '" aria-hidden="true"><defs><clipPath id="' + id + '"><polygon points="' + pts(p) + '"/></clipPath></defs><g clip-path="url(#' + id + ')"><rect ' + rect + ' class="mg-fill"/>'
      + (o.art ? '<image xlink:href="' + esc(o.art) + '" ' + rect + ' preserveAspectRatio="' + (o.fit || 'xMidYMid') + ' slice"/>' : '') + (o.extra || '')
      + (o.seen ? '<rect ' + rect + ' fill="#14121a" opacity="0.5"/>' : '') + (o.still ? '' : '<g class="mg-rays">' + rays(b) + '</g>') + '</g><polygon class="mg-line" points="' + pts(p) + '"/>' + (o.top || '') + '</svg>';
    // An episode's own frame replaces the series picture once it has arrived and is a real widescreen still (the server's stand-in is a letter).
    if (o.frame) { var probe = new Image(); probe.onload = function () { var pic = el.querySelector('image'); if (pic && probe.naturalWidth >= probe.naturalHeight * 1.3) pic.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', o.frame); }; probe.src = o.frame; }
    return el;
  }
  function slab(x, y, w, hh, text, fn, main, key) {
    var el = c.focusable(h('button', 'mg-b' + (main ? ' main' : ''))), size = hh > 70 ? 33 : 28; el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.width = w + 'px'; el.style.height = hh + 'px'; el.onclick = fn; if (key) el.setAttribute('data-key', key);
    el.innerHTML = '<svg viewBox="0 0 ' + w + ' ' + hh + '" width="' + w + '" height="' + hh + '" aria-hidden="true"><polygon class="' + (main ? 'mg-red' : 'mg-box') + '" points="8,0 ' + w + ',0 ' + (w - 8) + ',' + hh + ' 0,' + hh + '"/><polygon class="mg-line" points="8,0 ' + w + ',0 ' + (w - 8) + ',' + hh + ' 0,' + hh + '"/><text class="' + (main ? 'mg-on' : 'mg-bt') + ' mg-k" x="' + w / 2 + '" y="' + (hh / 2 + size * 0.36) + '" text-anchor="middle" font-size="' + size + '"></text></svg>';
    el.say = function (t) { el.querySelector('text').textContent = clip(t, size, true, w - 40); el.setAttribute('aria-label', t); }; el.say(text); return el;
  }
  function label(x, y, text, cls, end) { var el = h('div', 'mg-t ' + (cls || ''), text); el.style.top = y + 'px'; if (end) el.style.right = x + 'px'; else el.style.left = x + 'px'; return el; }
  function newPage() { return h('div', 'page mg ' + (c.prefs.animeLook === 'paper' ? 'paper' : 'ink')); }

  /* ── pictures ── */
  function picture(id, type, width) { return api.picture(id, type, width); }
  function wideArt(item, width) { if (item._backdrop || item._poster) return item._backdrop || item._poster; return picture(item.Type === 'Episode' ? (item.SeriesId || item.Id) : item.Id, !item.BackdropImageTags || c.hasBackdrop(item) || item.Type === 'Episode' ? 'Backdrop' : 'Primary', width); }
  function shortName(name) { return String(name || '').split(/:\s/)[0]; }
  function epCode(e) { return (e.ParentIndexNumber > 1 ? 'S' + e.ParentIndexNumber + ' E' : 'Episode ') + (e.IndexNumber || '?'); }
  function left(e) { var u = e.UserData || {}, ticks = (e.RunTimeTicks || 0) - (u.PlaybackPositionTicks || 0); return u.PlaybackPositionTicks > 0 && ticks > 0 ? Math.max(1, Math.round(ticks / 600000000)) + ' min left' : ''; }

  /* ── moving between panels ── */
  function move(from, dir) {
    var root = from.closest('.mg'), all = [].slice.call(root.querySelectorAll('.mg-p.f, .mg-b')), f = from.getBoundingClientRect(), cx = f.left + f.width / 2, cy = f.top + f.height / 2, best = null, score = 1e9, dx = dir === 39 ? 1 : dir === 37 ? -1 : 0, dy = dir === 40 ? 1 : dir === 38 ? -1 : 0;
    all.forEach(function (el) {
      if (el === from) return; var b = el.getBoundingClientRect(), x = b.left + b.width / 2 - cx, y = b.top + b.height / 2 - cy, along = dx ? x * dx : y * dy, across = Math.abs(dx ? y : x); if (along < 30) return;
      var over = dx ? Math.min(b.bottom, f.bottom) - Math.max(b.top, f.top) : Math.min(b.right, f.right) - Math.max(b.left, f.left), need = 0.35 * Math.min(dx ? b.height : b.width, dx ? f.height : f.width);
      if (dx && over <= 0) return; var s = along + across * (over > need ? 0.5 : 4); if (s < score) { score = s; best = el; }
    });
    if (best) return best;
    if (root.turn && root.turn(dir, from)) return true;
    if (dir === 38) { var chips = [].slice.call(root.querySelectorAll('.chip')), near = null, d = 1e9; chips.forEach(function (el) { var b = el.getBoundingClientRect(), k = Math.abs(b.left + b.width / 2 - cx); if (k < d) { d = k; near = el; } }); return near; }
    return dir === 37 ? 'rail' : null;
  }

  /* ── Anime Home ── */
  // d: all shows, this profile's unfinished anime, newest episode of each show, and a test for "has been started"
  function home(d, openTab) {
    var byId = {}; d.all.forEach(function (s) { byId[s.Id] = s; });
    var used = {}, showOf = function (i) { return i.SeriesId || i.Id; };
    function take(list, ok) { for (var i = 0; i < list.length; i++) { var k = showOf(list[i]); if (!used[k] && (!ok || ok(list[i]))) { used[k] = 1; return list[i]; } } return null; }
    var rated = d.all.slice().sort(c.byRating), fresh = rated.filter(function (s) { return !d.started(s); });
    var cont = take(d.watching), finish = null;
    var recent = function (e) { var t = Date.parse(e.DateCreated || ''); return !!t && Date.now() - t < 8 * 86400000; };
    var latest = take(d.newest, recent) || take(d.newest);
    // a season with only a few episodes to go is worth its own panel
    return Promise.all(d.watching.filter(function (w) { return w.SeriesId && !w._discover && w.SeasonId && !used[w.SeriesId]; }).slice(0, 5).map(function (w) {
      return safe(api.episodes(w.SeriesId, w.SeasonId).then(function (eps) { var n = eps.filter(function (e) { return (e.IndexNumber || 0) >= (w.IndexNumber || 0); }).length; return { item: w, left: n }; }), null);
    })).then(function (counts) {
      counts = counts.filter(function (x) { return x && x.left > 0 && x.left <= 6; }).sort(function (a, b) { return a.left - b.left; });
      if (counts[0]) { finish = counts[0]; used[showOf(finish.item)] = 1; }
      var next = take(d.watching), page = newPage(), A = [[126, 24], [1190, 24], [1054, 694], [126, 642]], first;
      function open(i) { return function () { c.openItem(i); }; }
      function nameOf(i) { return shortName(i.Type === 'Episode' ? (i.SeriesName || (byId[i.SeriesId] || {}).Name || i.Name) : i.Name); }
      function facts(i) { return [i.ProductionYear, i.CommunityRating ? '★ ' + Number(i.CommunityRating).toFixed(1) : '', (i.Genres || [])[1] || (i.Genres || [])[0]].filter(Boolean).join(' · '); }
      // each slot falls back to a good show you have not used yet
      function spare(want) { var s = take(fresh) || take(rated); return { item: s, tag: want, name: s ? nameOf(s) : '', sub: s ? facts(s) : '' }; }
      var one = cont ? { item: cont, tag: 'Continue', name: nameOf(cont), sub: epCode(cont) + (left(cont) ? ' · ' + left(cont) : '') } : spare('Start here');
      var two = latest ? { item: latest, name: nameOf(latest), sub: epCode(latest), isNew: recent(latest) } : spare('');
      var three = next ? { item: next, name: nameOf(next), sub: (left(next) ? 'Continue' : 'Up next') + ' · ' + epCode(next) } : spare('');
      var four = finish ? { item: finish.item, name: nameOf(finish.item), sub: 'Finish the season · ' + finish.left + ' left' } : spare('');
      var pool = fresh.filter(function (s) { return !used[s.Id]; }); if (!pool.length) pool = d.all; var lucky = pool[Math.floor(Math.random() * pool.length)];
      function art(i, w) { return i ? wideArt(i.Type === 'Episode' && byId[i.SeriesId] ? byId[i.SeriesId] : i, w) : ''; }
      function put(slot, shape, o) { if (!slot.item) return null; var el = panel(shape, { art: art(slot.item, o.w), fit: o.fit, top: o.top, key: 'mg:' + o.at, label: slot.name + ', ' + slot.sub, fn: open(slot.item) }); page.appendChild(el); return el; }
      first = put(one, A, { at: 'a', w: 1280, top: (one.tag ? caption(156, 60, one.tag, '', { red: true, size: 30 }) : '') + caption(156, 600, one.name, one.sub, { bottom: true, size: 54, max: 560 }) + bar(760, 598, 250, (one.item && one.item.UserData && one.item.UserData.PlayedPercentage) || 0) });
      put(two, [[1212, 24], [1896, 24], [1896, 470], [1121, 470]], { at: 'b', w: 960, top: caption(1250, 440, two.name, two.sub, { bottom: true, size: 36, max: 520 }) + (two.isNew ? burst(1775, 128, 92, 'NEW', 'this week') : '') });
      put(three, [[1117, 492], [1896, 492], [1896, 740], [1076, 694]], { at: 'c', w: 960, fit: 'xMidYMin', top: caption(1870, 704, three.name, three.sub, { right: true, bottom: true, size: 32, max: 460, lines: 1 }) });
      put(four, [[126, 665], [660, 695], [715, 1056], [126, 1056]], { at: 'd', w: 860, top: caption(152, 1030, four.name, four.sub, { bottom: true, size: 34, max: 400 }) });
      if (lucky) page.appendChild(panel([[682, 697], [1270, 730], [1225, 1056], [737, 1056]], { art: wideArt(lucky, 860), key: 'mg:e', label: 'Surprise me', fn: open(lucky), top: caption(780, 1030, 'Surprise me', 'Press OK to open it', { red: true, bottom: true, size: 38, max: 400 }) }));
      var seen = {}, posters = d.all.slice().sort(c.byAdded).filter(function (s) { if (seen[s.Name]) return false; seen[s.Name] = 1; return true; }).slice(0, 6), total = d.all.reduce(function (n, s) { return n + (s.RecursiveItemCount || 0); }, 0);
      page.appendChild(panel([[1292, 731], [1896, 763], [1896, 1056], [1247, 1056]], { key: 'mg:f', label: 'All anime', fn: function () { openTab('all'); },
        extra: posters.map(function (s, i) { var x = 1345 + i * 88; return '<g transform="rotate(' + (i % 2 ? 3 : -3) + ' ' + (x + 40) + ' 852)"><rect x="' + (x - 3) + '" y="793" width="86" height="126" fill="#14121a"/><image xlink:href="' + esc(picture(s.Id, 'Primary', 180)) + '" x="' + x + '" y="796" width="80" height="120" preserveAspectRatio="xMidYMid slice"/></g>'; }).join(''),
        top: caption(1866, 1040, 'All anime', d.all.length + (d.all.length === 1 ? ' show' : ' shows') + (total ? ' · ' + total + ' episodes' : ''), { right: true, bottom: true, size: 38, max: 420 }) }));
      return { page: page, focus: first || page.querySelector('.f') };
    });
  }

  /* ── All anime: pages of seven ── */
  var SHAPES = [
    [[[126, 124], [820, 124], [760, 566], [126, 566]], [[842, 124], [1380, 124], [1340, 566], [782, 566]], [[1402, 124], [1896, 124], [1896, 566], [1362, 566]], [[126, 588], [520, 588], [560, 1030], [126, 1030]], [[542, 588], [960, 588], [1000, 1030], [582, 1030]], [[982, 588], [1420, 588], [1460, 1030], [1022, 1030]], [[1442, 588], [1896, 588], [1896, 1030], [1482, 1030]]],
    [[[126, 124], [560, 124], [600, 566], [126, 566]], [[582, 124], [1000, 124], [1040, 566], [622, 566]], [[1022, 124], [1440, 124], [1480, 566], [1062, 566]], [[1462, 124], [1896, 124], [1896, 566], [1502, 566]], [[126, 588], [600, 588], [560, 1030], [126, 1030]], [[622, 588], [1180, 588], [1140, 1030], [582, 1030]], [[1202, 588], [1896, 588], [1896, 1030], [1162, 1030]]]
  ];
  function library(list, title, chips, params) {
    var page = newPage(), holder = h('div'), foot = label(0, 1042, '', 'foot'), head = label(126, 24, title, 'title'), bar2 = h('div', 'mg-chips'), PER = 7, count = Math.max(1, Math.ceil(list.length / PER));
    chips.forEach(function (x) { bar2.appendChild(x); }); page.appendChild(head); page.appendChild(bar2); page.appendChild(holder); page.appendChild(foot);
    function draw(n, at) {
      params.page = n; holder.textContent = ''; foot.textContent = count > 1 ? 'Page ' + (n + 1) + ' of ' + count + '   ·   Left and Right turn the page' : '';
      list.slice(n * PER, n * PER + PER).forEach(function (s, i) {
        var shape = SHAPES[n % 2][i], b = bounds(shape), lean = shape[3][0] > shape[0][0], landscape = b.w > b.h * 1.15 && c.hasBackdrop(s), count2 = s.RecursiveItemCount;
        holder.appendChild(panel(shape, { art: landscape ? wideArt(s, 960) : picture(s.Id, 'Primary', 520), fit: landscape ? 'xMidYMid' : 'xMidYMin', key: 'mg:' + s.Id, label: s.Name, fn: function () { c.openItem(s); },
          top: caption(b.x + (lean ? 48 : 22), b.y + b.h - 20, shortName(s.Name), [count2 ? count2 + (count2 === 1 ? ' episode' : ' episodes') : s.ProductionYear, s.CommunityRating ? '★ ' + Number(s.CommunityRating).toFixed(1) : ''].filter(Boolean).join(' · '), { bottom: true, size: 28, small: 25, max: b.w - 170 }) }));
      });
      if (at !== undefined) { var now = holder.children; if (now.length) now[Math.min(at, now.length - 1)].focus(); }
    }
    page.turn = function (dir, from) {
      var n = params.page, at = [].indexOf.call(holder.children, from), low = at >= (n % 2 ? 4 : 3); if (at < 0) return false;
      if ((dir === 39 || dir === 40) && n + 1 < count) { draw(n + 1, dir === 39 && low ? ((n + 1) % 2 ? 4 : 3) : 0); return true; }
      if (dir === 37 && n > 0) { draw(n - 1, low ? 6 : ((n - 1) % 2 ? 3 : 2)); return true; }
      return dir === 39 || dir === 40;
    };
    draw(Math.min(params.page || 0, count - 1));
    return { page: page, focus: holder.querySelector('.f') || bar2.querySelector('.f') };
  }

  /* ── A show ── */
  function show(full, p, token) {
    var seriesId = full.Type === 'Episode' ? full.SeriesId : full.Id;
    return Promise.all([full.Type === 'Series' ? full : api.item(seriesId), safe(api.seasons(seriesId), [])]).then(function (r) {
      var series = r[0], seasons = r[1];
      return (full.Type === 'Episode' ? Promise.resolve(full) : safe(c.nextFor(series), null)).then(function (next) {
        var season = full.Type === 'Episode' ? full.SeasonId : p.season || (next && next.SeasonId) || (seasons[0] && seasons[0].Id) || '';
        return safe(api.episodes(seriesId, season), []).then(function (eps) { return c.scopedEpisodes(seriesId, eps); }).then(function (eps) {
          if (token !== c.epoch()) return null;
          var page = newPage(), at = 0, i; for (i = 0; i < eps.length; i++) if (next && eps[i].Id === next.Id) at = i;
          var strip = eps.slice(Math.max(0, Math.min(at, eps.length - 4)), Math.max(0, Math.min(at, eps.length - 4)) + 4), real = seasons.filter(function (s) { return s.IndexNumber > 0; }).length || seasons.length;
          page.appendChild(panel([[126, 24], [1300, 24], [1180, 720], [126, 720]], { still: true, art: wideArt(series, 1280),
            top: caption(160, 690, [real ? real + (real === 1 ? ' season' : ' seasons') : '', series.ProductionYear, series.CommunityRating ? '★ ' + Number(series.CommunityRating).toFixed(1) : ''].filter(Boolean).join(' · ') || 'Series', '', { bottom: true, size: 28, max: 800 }) + caption(160, 608, shortName(series.Name), '', { bottom: true, size: 66, max: 820 }) }));
          var target = next || eps[0] || null, saved = target ? c.resumeSeconds(target) : 0;
          var play = slab(126, 746, 430, 80, target ? (saved > 5 ? 'Continue ' : 'Play ') + (target.ParentIndexNumber > 1 ? 'S' + target.ParentIndexNumber + ' ' : '') + 'E' + (target.IndexNumber || '?') : 'Nothing to play', function () { if (target) c.playItem(target, saved); }, true, 'mg:play'); page.appendChild(play);
          page.appendChild(slab(578, 746, 300, 80, 'All episodes', function () { c.go('episodes', { id: seriesId, season: season, rail: 'anime' }); }, false, 'mg:all'));
          var AUDIO = { auto: 'Audio: file', sub: 'Audio: SUB', dub: 'Audio: DUB' }, sound = slab(900, 746, 262, 80, AUDIO[c.prefs.animeAudio || 'auto'], function () { var order = ['auto', 'sub', 'dub']; c.prefs.animeAudio = order[(order.indexOf(c.prefs.animeAudio || 'auto') + 1) % 3]; c.savePrefs(); sound.say(AUDIO[c.prefs.animeAudio]); }, false, 'mg:audio'); page.appendChild(sound);
          var liked = !!(series.UserData && series.UserData.IsFavorite), fav = slab(126, 844, 220, 62, liked ? '✓ My List' : '+ My List', function () { api.favorite(series, !liked).then(function () { liked = !liked; fav.say(liked ? '✓ My List' : '+ My List'); }).catch(function (e) { c.toast(e.message); }); }, false, 'mg:fav'); page.appendChild(fav);
          var x = 368; if (saved > 5) { page.appendChild(slab(x, 844, 220, 62, 'Start over', function () { c.playItem(target, 0); }, false, 'mg:over')); x += 242; }
          if (api.viewer() === 'default') { var done = !!(series.UserData && series.UserData.Played), seen = slab(x, 844, 260, 62, done ? 'Watched ✓' : 'Mark watched', function () { c.markWatched(series, !done).then(function () { done = !done; seen.say(done ? 'Watched ✓' : 'Mark watched'); }).catch(function (e) { c.toast(e.message); }); }, false, 'mg:seen'); page.appendChild(seen); x += 282; }
          safe(c.trailerSources(series), null).then(function (src) {
            if (!src || token !== c.epoch() || !document.body.contains(page) || !(src.local || (src.ids && src.ids.length))) return;
            page.appendChild(slab(x, 844, 200, 62, 'Trailer', function () { c.playTrailer(src.local ? { local: series } : { ids: src.ids }, series.Name); }, false, 'mg:trailer'));
          });
          lines(series.Overview || '', 27, false, 1010, 3).forEach(function (l, n) { page.appendChild(label(126, 924 + n * 38, l, 'over')); });
          page.appendChild(label(126, 1044, (series.Genres || []).slice(0, 3).join(' · '), 'soft'));
          strip.forEach(function (e, n) {
            var y = 24 + n * 260, edge = function (yy) { return Math.max(1200, Math.round(1322 - (yy - 24) * 0.1724)); }, pct = (e.UserData && e.UserData.PlayedPercentage) || 0, done2 = !!(e.UserData && e.UserData.Played);
            page.appendChild(panel([[edge(y), y], [1896, y], [1896, y + 238], [edge(y + 238), y + 238]], { art: wideArt(series, 640), frame: picture(e.Id, 'Primary', 640), key: 'ep:' + e.Id, label: 'Episode ' + e.IndexNumber, seen: done2, fn: function () { c.playItem(e, c.resumeSeconds(e)); },
              top: caption(1872, y + 222, 'Episode ' + (e.IndexNumber || '?'), done2 ? 'Seen' : left(e), { right: true, bottom: true, size: 28, small: 25, max: 300 }) + bar(1390, y + 206, 200, pct) }));
          });
          return { page: page, focus: full.Type === 'Episode' ? page.querySelector('[data-key="ep:' + full.Id + '"]') || play : play };
        });
      });
    });
  }

  /* ── Episodes: sixteen to a page, read down each column ── */
  function episodes(p, token) {
    return Promise.all([api.item(p.id), safe(api.seasons(p.id), [])]).then(function (r) {
      var series = r[0], seasons = r[1], season = seasons.some(function (s) { return s.Id === p.season; }) ? p.season : seasons[0] && seasons[0].Id;
      return Promise.all([safe(api.episodes(p.id, season || ''), []).then(function (eps) { return c.scopedEpisodes(p.id, eps); }), safe(c.nextFor(series), null)]).then(function (d) {
        if (token !== c.epoch()) return null;
        var eps = d[0], next = d[1], PER = 16, count = Math.max(1, Math.ceil(eps.length / PER)), page = newPage(), holder = h('div'), foot = label(0, 1046, '', 'foot'), chips = h('div', 'mg-chips'), done = eps.filter(function (e) { return e.UserData && e.UserData.Played; }).length;
        page.appendChild(label(126, 24, clip(shortName(series.Name), 50, true, 620), 'title'));
        if (seasons.length > 1) seasons.forEach(function (s) { chips.appendChild(c.chip(s.Name, s.Id === season, function () { c.replace({ name: 'episodes', params: { id: p.id, season: s.Id, rail: 'anime', onSeason: true } }); }, 'season:' + s.Id)); });
        else chips.appendChild(h('span', 'mg-count', done ? done + ' of ' + eps.length + ' watched' : eps.length + ' episodes'));
        page.appendChild(chips); page.appendChild(holder); page.appendChild(foot);
        function say(e) { foot.textContent = e ? 'Episode ' + (e.IndexNumber || '?') + (e.Name && !/^episode \d+$/i.test(e.Name) ? '   ·   ' + clip(e.Name, 24, false, 900) : '') + (e.RunTimeTicks ? '   ·   ' + Math.round(e.RunTimeTicks / 600000000) + ' min' : '') + (count > 1 ? '   ·   Page ' + (p.page + 1) + ' of ' + count : '') : ''; }
        function draw(n, at) {
          p.page = n; holder.textContent = '';
          eps.slice(n * PER, n * PER + PER).forEach(function (e, i) {
            var x = 126 + Math.floor(i / 4) * 446, y = 120 + (i % 4) * 231, pct = (e.UserData && e.UserData.PlayedPercentage) || 0, seen = !!(e.UserData && e.UserData.Played);
            var el = panel([[x, y], [x + 428, y], [x + 428, y + 213], [x, y + 213]], { art: wideArt(series, 480), frame: picture(e.Id, 'Primary', 480), key: 'ep:' + e.Id, label: 'Episode ' + e.IndexNumber, seen: seen, fn: function () { c.playItem(e, c.resumeSeconds(e)); },
              top: caption(x + 16, y + 198, String(e.IndexNumber || '?'), '', { bottom: true, size: 30, max: 120 }) + bar(x + 120, y + 182, 284, pct)
                + (seen ? '<g transform="rotate(-12 ' + (x + 350) + ' ' + (y + 50) + ')"><rect x="' + (x + 284) + '" y="' + (y + 24) + '" width="126" height="50" fill="none" stroke="#ff5a70" stroke-width="5"/><text class="mg-k" x="' + (x + 347) + '" y="' + (y + 60) + '" text-anchor="middle" font-size="28" fill="#ff5a70">SEEN</text></g>' : '') });
            el.addEventListener('focus', function () { say(e); }); holder.appendChild(el);
          });
          if (at !== undefined && holder.children.length) holder.children[Math.min(at, holder.children.length - 1)].focus();
        }
        page.turn = function (dir, from) {
          var at = [].indexOf.call(holder.children, from), n = p.page; if (at < 0) return false;
          if (dir === 39) { if (n + 1 < count) draw(n + 1, at % 4); return true; }
          if (dir === 37 && n > 0) { draw(n - 1, 12 + at % 4); return true; }
          if (dir === 40) { if (at + 1 < holder.children.length) holder.children[at + 1].focus(); else if (n + 1 < count) draw(n + 1, 0); return true; }
          return false;
        };
        var i, start = -1; for (i = 0; i < eps.length; i++) if (next && eps[i].Id === next.Id) start = i;
        if (p.page === undefined) p.page = start < 0 ? 0 : Math.floor(start / PER);
        draw(Math.min(p.page, count - 1));
        if (!eps.length) holder.appendChild(label(126, 160, 'No episodes found. Scan this library on your PC.', 'over'));
        var onNext = start >= 0 && holder.querySelector('[data-key="ep:' + eps[start].Id + '"]');
        return { page: page, focus: p.onSeason ? chips.querySelector('.chip.on') : onNext || holder.querySelector('.f') || chips.querySelector('.f') };
      });
    });
  }
  return { on: function () { return c.prefs.animeLook !== 'classic'; }, home: home, library: library, show: show, episodes: episodes, move: move };
};
