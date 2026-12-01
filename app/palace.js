/* The Quiet lobby look for the Movies section: the film in focus has its picture, name and two lines of its story across the top, with
   large posters under it; a film is a plain cinema whose curtains open when it plays; Collections are wide pictures. Written for
   Chromium 47 (no arrow functions, no CSS variables). Only the posters near the highlight exist. tv.js hands over what it needs in `c`. */
window.StarryPalace = function (c) {
  'use strict';
  var h = c.h, api = c.api, safe = c.safe, pen = document.createElement('canvas').getContext('2d');
  var chrome = /Chrome\/(\d+)/.exec(navigator.userAgent), LITE = chrome ? Number(chrome[1]) < 60 : /Tizen [23]./.test(navigator.userAgent), FONT = 'Arial, sans-serif';
  function esc(t) { return String(t === undefined || t === null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }
  function hash(t) { var n = 7, i; t = String(t); for (i = 0; i < t.length; i++) n = (n * 31 + t.charCodeAt(i)) % 99991; return n; }
  function picture(id, type, width) { return api.picture(id, type, width); }
  function trim(t) { return t.replace(/[\s,.:;–-]+$/, '') + '…'; }
  // The biggest of `sizes` at which the name fits, spaced out as it is on screen; cut short only at the smallest.
  function nameFit(text, sizes, space, width) {
    var i, size; function wide(t) { return pen.measureText(t).width + t.length * space; }
    for (i = 0; i < sizes.length; i++) { size = sizes[i]; pen.font = 'bold ' + size + 'px ' + FONT; if (wide(text) <= width) return { size: size, text: text }; }
    while (text && wide(text + '…') > width) text = text.slice(0, -1); return { size: size, text: trim(text) };
  }
  // As much of the text as fits on that many lines, ending at a whole sentence when one ends far enough along.
  function lines(text, size, width, most) {
    pen.font = size + 'px ' + FONT; var words = String(text || '').split(/\s+/), line = 1, x = 0, out = [], i, m, all, end, hit;
    for (i = 0; i < words.length; i++) {
      m = pen.measureText(words[i] + ' ').width; if (x + m > width) { line++; x = 0; }
      if (line > most) { all = out.join(' '); end = -1; hit = /[.!?]["'”’)]?(?=\s)/g; var got; while ((got = hit.exec(all + ' ')) !== null) end = got.index + got[0].length; if (end > all.length * 0.45) return all.slice(0, end); out.pop(); return trim(out.join(' ')); }
      x += m; out.push(words[i]);
    }
    return out.join(' ');
  }
  function div(cls, x, y, w, hh) { var el = h('div', cls); el.style.left = x + 'px'; el.style.top = y + 'px'; if (w) el.style.width = w + 'px'; if (hh) el.style.height = hh + 'px'; return el; }
  // Highlighting a poster that is still sliding in makes the browser scroll these boxes sideways; they never scroll.
  function still(el) { el.addEventListener('scroll', function () { if (el.scrollLeft) el.scrollLeft = 0; if (el.scrollTop) el.scrollTop = 0; }); return el; }
  function newPage(cls) { return still(h('div', 'page mp ' + cls + (LITE ? ' lite' : ''))); }
  function plural(n, one) { return n + ' ' + one + (n === 1 ? '' : 's'); }
  function pct(i) { var v = i.UserData && i.UserData.PlayedPercentage; return v > 0 && v < 100 ? v : 0; }
  function minutes(i) { var u = i.UserData || {}, t = (i.RunTimeTicks || 0) - (u.PlaybackPositionTicks || 0); return i.RunTimeTicks && t > 0 ? Math.max(1, Math.round(t / 600000000)) : 0; }
  function left(i) { return i.UserData && i.UserData.PlaybackPositionTicks > 0 && minutes(i) ? minutes(i) + ' min left' : ''; }
  function facts(i) { return [left(i) || (minutes(i) ? minutes(i) + ' min' : ''), i.ProductionYear, i.OfficialRating, (i.Genres || []).slice(0, 2).join(' and '), i.CommunityRating ? Number(i.CommunityRating).toFixed(1) + ' stars' : ''].filter(Boolean).join('  ·  '); }
  function link(text, fn, key) { var el = c.focusable(h('button', 'mp-link', text)); el.onclick = fn; el.setAttribute('data-key', key); return el; }

  /* ── the top of the screen: picture, name, facts, two lines, links ── */
  function header(page, links) {
    var banner = div('mp-banner', 820, 0, 1100, 560), img = h('img'), name = div('mp-name', 150, 44, 1150, 0), fact = div('mp-fact', 150, 122, 1150, 0), desc = div('mp-desc', 150, 172, 960, 76), bar = h('div', 'mp-links'), timer = null, now = null;
    img.alt = ''; banner.appendChild(img); banner.appendChild(h('div', 'mp-a side')); banner.appendChild(h('div', 'mp-a foot')); banner.appendChild(h('div', 'mp-a top')); page.appendChild(banner); page.appendChild(name); page.appendChild(fact); page.appendChild(desc); links.forEach(function (l) { bar.appendChild(l); }); page.appendChild(bar);
    img.onload = function () { img.style.opacity = ''; }; img.onerror = function () { img.style.opacity = '0'; };
    img.style.opacity = '0';
    function show(item) {
      if (now === item.Id) return; now = item.Id; var fit = nameFit(String(item.Name || '').toUpperCase(), [58, 50, 43, 37, 31], 5, 1140); name.style.fontSize = fit.size + 'px'; name.textContent = fit.text; fact.textContent = facts(item); desc.textContent = lines(item.Overview, 26, 950, 2);
      clearTimeout(timer); img.style.opacity = '0'; timer = setTimeout(function () { if (now !== item.Id || !document.body.contains(page)) return; img.removeAttribute('src'); if (c.hasBackdrop(item)) c.art.set(img, picture(item.Id, 'Backdrop', 960), 960); else img.setAttribute('data-art', ''); }, 320);
    }
    return {
      show: show, has: function (el) { return links.indexOf(el) >= 0; }, last: function () { return links[links.length - 1] || true; },
      move: function (el, dir, down) { var i = links.indexOf(el); if (dir === 37) return links[i - 1] || 'rail'; if (dir === 39) return links[i + 1] || true; return dir === 40 ? down() : true; }
    };
  }
  // A poster with its name under it.
  function poster(item, w, o) {
    var el = c.focusable(h('button', 'mp-case' + (o.quietName ? ' shy' : ''))), hh = Math.round(w * 1.5), p = o.progress ? pct(item) : 0, label = (o.number ? o.number + '  ' : '') + (item.Name || '') + (o.seen ? '  ✓' : '');
    el.style.width = w + 'px'; el.style.height = hh + 'px'; el.setAttribute('data-key', o.key); el.setAttribute('aria-label', item.Name || '');
    el.innerHTML = '<span class="mp-a pic"><img alt="" data-art="' + esc(picture(item.Id, 'Primary', 300)) + '" data-w="300">' + (p ? '<span class="mp-a pg"><i style="width:' + Math.round(p) + '%"></i></span>' : '') + '</span><span class="mp-a under" style="top:' + (hh + 18) + 'px">' + esc(label) + '</span>';
    var img = el.querySelector('img'); img.onerror = function () { img.style.visibility = 'hidden'; };
    c.art.fill(el); el.onclick = function () { c.openItem(item); }; return el;
  }

  /* ── a row of posters ── */
  function strip(row, top, o, focused) {
    var el = div('mp-row', 0, top, 1920, 0), nodes = {}, n = row.list.length, me = { row: row, el: el };
    row.at = Math.max(0, Math.min(row.at || 0, n - 1));
    function build(k) {
      var item = row.list[k], node = poster(item, o.w, { key: 'mp:' + row.key + ':' + item.Id, progress: row.progress, number: o.number ? k + 1 : 0, seen: o.seen && o.seen(item), quietName: o.quietName }); node.style.left = o.left + k * o.pitch + 'px';
      node.addEventListener('focus', function () { row.at = k; me.layout(); focused(me, k); }); el.appendChild(node); nodes[k] = node;
    }
    me.layout = function () {
      var first = Math.max(0, Math.min(row.at - Math.floor(o.fit / 2), n - o.fit)), k;
      el.style.transform = 'translateX(' + (-first * o.pitch) + 'px)';
      for (k in nodes) if ((k < first - 2 || k > first + o.fit + 1) && nodes[k] !== document.activeElement) { el.removeChild(nodes[k]); delete nodes[k]; }
      for (k = Math.max(0, first - (o.tight ? 0 : 1)); k < Math.min(n, first + o.fit + (o.tight ? 0 : 1)); k++) if (!nodes[k]) build(k);
      if (o.tight) for (k in nodes) nodes[k].style.visibility = k < first || k >= first + o.fit ? 'hidden' : '';
    };
    me.select = function (k) { row.at = k; me.layout(); nodes[k].focus(); };
    me.node = function () { return nodes[row.at]; };
    me.side = function (dir) { if (dir === 39) { if (row.at + 1 < n) me.select(row.at + 1); return true; } if (row.at > 0) { me.select(row.at - 1); return true; } return 'rail'; };
    me.layout(); return me;
  }

  /* ── Movies ── */
  function home(d, go, params) {
    var rows = [], byId = {}, watching = {}; function add(title, key, list, progress) { if (list.length) rows.push({ title: title, key: key, list: list, progress: progress }); }
    d.all.forEach(function (i) { byId[i.Id] = i; });
    d.watching.forEach(function (w) { watching[w.Id] = 1; var whole = byId[w.Id]; if (whole) ['Overview', 'Genres', 'OfficialRating', 'CommunityRating', 'ProductionYear', 'RunTimeTicks'].forEach(function (k) { if (!w[k] || (k === 'Genres' && !w[k].length)) w[k] = whole[k]; }); });
    add('Continue watching', 'cw', d.watching, true);
    add('Just arrived', 'new', d.all.slice().sort(c.byAdded).slice(0, 20));
    add('Not seen yet', 'fresh', d.all.filter(function (i) { return !d.started(i) && !watching[i.Id]; }).sort(c.byRating).slice(0, 24));
    add('Top rated', 'top', d.all.filter(function (i) { return i.CommunityRating; }).sort(c.byRating).slice(0, 24));
    var counts = {}; d.all.forEach(function (i) { (i.Genres || []).forEach(function (g) { counts[g] = (counts[g] || 0) + 1; }); });
    Object.keys(counts).filter(function (g) { return counts[g] >= 4; }).sort(function (a, b) { return counts[b] - counts[a]; }).slice(0, 7).forEach(function (g) { add(g, 'g:' + g, d.all.filter(function (i) { return (i.Genres || []).indexOf(g) >= 0; }).sort(c.byRating).slice(0, 24)); });
    if (!rows.length) add('All films', 'all', d.all);
    var page = newPage('lobby'), head = header(page, [link('All films', function () { go('all'); }, 'mpb:all'), link('Collections', function () { go('collections'); }, 'mpb:sets')]), holder = h('div', 'mp-holder'), strips = [], first = -1, last = null; page.appendChild(holder);
    params.rows = params.rows || {}; rows.forEach(function (r) { r.at = params.rows[r.key] || 0; });
    function focused(me, k) {
      last = me; params.row = me.index; params.rows[me.row.key] = k; head.show(me.row.list[k]);
    }
    function show(n) {
      if (n === first) return; first = n; holder.textContent = ''; strips = [];
      [n, n + 1].forEach(function (r, i) {
        if (!rows[r]) return; var top = [346, 866][i], s = strip(rows[r], top, { w: 256, pitch: 292, fit: 6, left: 150 }, focused), label = div('mp-label' + (i ? '' : ' on'), 150, top - 54, 0, 0); label.textContent = rows[r].title;
        s.index = r; strips.push(s); holder.appendChild(s.el); holder.appendChild(label);
      });
    }
    function enter(r) { show(r); strips[0].select(strips[0].row.at); return true; }
    page.move = function (from, dir) {
      if (head.has(from)) return head.move(from, dir, function () { return enter(params.row || 0); });
      if (!last) return true; if (dir === 37 || dir === 39) return last.side(dir);
      if (dir === 40) return last.index + 1 < rows.length ? enter(last.index + 1) : true;
      return last.index > 0 ? enter(last.index - 1) : head.last();
    };
    show(Math.min(params.row || 0, rows.length - 1)); last = strips[0]; head.show(last.row.list[last.row.at]);
    return { page: page, focus: last.node() };
  }

  /* ── every film ── */
  function library(list, sort, links, params, started) {
    if (!list.length) return null;
    if (sort === 'name') list = list.slice().sort(function (a, b) { var x = (a.Name || '').replace(/^(the|a|an) /i, '').toLowerCase(), y = (b.Name || '').replace(/^(the|a|an) /i, '').toLowerCase(); return x < y ? -1 : x > y ? 1 : 0; });
    var PER = 8, page = newPage('lobby'), head = header(page, links), view = still(div('mp-wall', 96, 270, 1824, 810)), inner = h('div', 'mp-row'), nodes = {}, lastRow = Math.ceil(list.length / PER) - 1, at = Math.min(params.at || 0, list.length - 1); view.appendChild(inner); page.appendChild(view);
    function layout() {
      var top = Math.floor(at / PER), k, lo = Math.max(0, (top - 1) * PER), hi = Math.min(list.length, (top + 4) * PER); inner.style.transform = 'translateY(' + (-top * 356) + 'px)';
      for (k in nodes) if ((k < lo || k >= hi) && nodes[k] !== document.activeElement) { inner.removeChild(nodes[k]); delete nodes[k]; }
      for (k = lo; k < hi; k++) if (!nodes[k]) (function (k) {
        var node = poster(list[k], 188, { key: 'mp:all:' + list[k].Id, progress: true, seen: started(list[k]) && !pct(list[k]) }); node.style.left = 54 + (k % PER) * 219 + 'px'; node.style.top = 26 + Math.floor(k / PER) * 356 + 'px';
        node.addEventListener('focus', function () { at = k; params.at = k; layout(); head.show(list[k]); }); inner.appendChild(node); nodes[k] = node;
      }(k));
    }
    function select(k) { at = k; layout(); nodes[k].focus(); return true; }
    page.move = function (from, dir) {
      if (head.has(from)) return head.move(from, dir, function () { return select(at); });
      if (dir === 39) return at % PER < PER - 1 && at + 1 < list.length ? select(at + 1) : true;
      if (dir === 37) return at % PER ? select(at - 1) : 'rail';
      if (dir === 40) return Math.floor(at / PER) < lastRow ? select(Math.min(at + PER, list.length - 1)) : true;
      return at >= PER ? select(at - PER) : head.last();
    };
    layout(); head.show(list[at]); return { page: page, focus: nodes[at] };
  }

  /* ── a film ── */
  function film(full, p, token) {
    var genre = (full.Genres || [])[0];
    return safe(genre ? api.list({ IncludeItemTypes: 'Movie', Genres: genre, SortBy: 'CommunityRating', SortOrder: 'Descending', Limit: 60 }) : Promise.resolve([]), []).then(function (found) {
      if (token !== c.epoch()) return null;
      var mine = hash(full.Id), alike = found.filter(function (i) { return i.Id !== full.Id; }).sort(function (a, b) { return hash(a.Id + mine) - hash(b.Id + mine); }).slice(0, 16);
      var page = newPage('hall'), wide = c.hasBackdrop(full), saved = c.resumeSeconds(full), busy = false, menu = false, trailer = null;
      var pic = div('mp-scene', 96, 0, 1824, 760), img = h('img'); img.alt = ''; pic.appendChild(img); pic.appendChild(h('div', 'mp-a shade')); page.appendChild(pic); img.onerror = function () { img.style.visibility = 'hidden'; };
      if (wide) c.art.set(img, picture(full.Id, 'Backdrop', 1280), 1280); else img.style.visibility = 'hidden';
      [['l', 96], ['r', 1710]].forEach(function (s) { var cur = div('mp-curtain ' + s[0], s[1], 0, 0, 0); cur.appendChild(h('div', 'mp-a foot')); page.appendChild(cur); });
      var ui = h('div', 'mp-a mp-ui'), art = div('mp-poster', 330, 300, 264, 396), face = h('img'), fit = nameFit(String(full.Name || '').toUpperCase(), [60, 52, 45, 38, 31], 5, 1040), name = div('mp-name', 640, 316, 1060, 0), fact = div('mp-fact', 640, 400, 1060, 0), desc = div('mp-desc', 640, 452, 1010, 112), bar = div('mp-acts', 640, 604, 1150, 0); page.appendChild(ui);
      face.alt = ''; face.onerror = function () { face.style.visibility = 'hidden'; }; art.appendChild(face); c.art.set(face, picture(full.Id, 'Primary', 300), 300); name.style.fontSize = fit.size + 'px'; name.textContent = fit.text; fact.textContent = facts(full); desc.textContent = lines(full.Overview, 26, 1000, 3);
      [art, name, fact, desc, bar].forEach(function (e) { ui.appendChild(e); });
      function start(seconds) {
        if (busy) return; busy = true; function go() { if (token !== c.epoch() || !document.body.contains(page)) return; c.playItem(full, seconds); setTimeout(function () { busy = false; page.classList.remove('go'); }, 1500); }
        if (LITE) go(); else { page.classList.add('go'); setTimeout(go, 1150); }
      }
      function act(text, fn, key) { var el = c.focusable(h('button', 'mp-act', text)); el.setAttribute('data-key', key); el.onclick = fn; return el; }
      var play = act(saved > 5 ? 'Resume' : 'Play', function () { start(saved); }, 'mp:play'), more = act('More', function () { open(true); }, 'mp:more');
      var liked = !!(full.UserData && full.UserData.IsFavorite), fav = act(liked ? '✓ My List' : '+ My List', function () { api.favorite(full, !liked).then(function () { liked = !liked; fav.textContent = liked ? '✓ My List' : '+ My List'; }).catch(function (e) { c.toast(e.message); }); }, 'mp:fav');
      var done = !!(full.UserData && full.UserData.Played), seen = act(done ? '✓ Seen' : 'Mark as seen', function () { c.markWatched(full, !done).then(function () { done = !done; seen.textContent = done ? '✓ Seen' : 'Mark as seen'; }).catch(function (e) { c.toast(e.message); }); }, 'mp:seen');
      var over = act('Start over', function () { start(0); }, 'mp:over'), close = act('Back', function () { open(false); }, 'mp:close');
      function buttons() { return menu ? (saved > 5 ? [over] : []).concat([fav, seen, close]) : [play].concat(trailer ? [trailer] : [], [more]); }
      function lay() { var keep = document.activeElement; bar.textContent = ''; buttons().forEach(function (b) { bar.appendChild(b); }); if (keep && bar.contains(keep)) keep.focus(); }
      function open(on) { menu = on; lay(); (on ? bar.firstChild : more).focus(); }
      lay(); page.back = function () { if (busy || !menu) return false; open(false); return true; };
      safe(c.trailerSources(full), null).then(function (src) { if (!src || token !== c.epoch() || !document.body.contains(page) || !(src.local || (src.ids && src.ids.length))) return; trailer = act('Trailer', function () { c.playTrailer(src.local ? { local: full } : { ids: src.ids }, full.Name); }, 'mp:trailer'); if (!menu) { var was = document.activeElement; lay(); if (was && bar.contains(was)) was.focus(); } });
      var row = null, label = null;
      if (alike.length) { label = div('mp-label', 330, 748, 0, 0); label.textContent = 'More like this'; ui.appendChild(label); row = strip({ key: 'like', list: alike, at: p.like || 0 }, 800, { w: 150, pitch: 178, fit: 8, left: 330, quietName: true, tight: true }, function (me, k) { p.like = k; }); ui.appendChild(row.el); }
      page.move = function (from, dir) {
        if (busy) return true; var list = buttons(), i = list.indexOf(from); if (label) label.classList.toggle('on', false);
        if (i >= 0) { if (dir === 37) return list[i - 1] || 'rail'; if (dir === 39) return list[i + 1] || true; if (dir === 40 && row) { label.classList.add('on'); row.select(row.row.at); } return true; }
        if (dir === 38) return menu ? bar.firstChild : play; label.classList.add('on'); if (dir === 37 || dir === 39) return row.side(dir); return true;
      };
      return { page: page, focus: play };
    });
  }

  /* ── Collections ── */
  function street(sets, go, params) {
    if (!sets.length) return null;
    var page = newPage('lobby street'), name = div('mp-name', 150, 54, 1150, 0), sub = div('mp-fact', 150, 134, 1150, 0), view = still(div('mp-wall', 96, 200, 1824, 880)), inner = h('div', 'mp-row'), tiles = [], start = 0; name.style.fontSize = '58px'; name.textContent = 'COLLECTIONS'; sub.textContent = plural(sets.length, 'series').replace(/ss$/, 's') + ' from your films'; view.appendChild(inner); [name, sub, view].forEach(function (e) { page.appendChild(e); });
    function on(k) { params.at = sets[k].name; inner.style.transform = 'translateY(' + (-Math.max(0, Math.min(Math.floor(k / 3) - 1, Math.ceil(sets.length / 3) - 2)) * 344) + 'px)'; }
    sets.forEach(function (s, n) {
      if (s.name === params.at) start = n; var el = c.focusable(h('button', 'mp-tile')), face = s.items.filter(c.hasBackdrop).sort(c.byRating)[0], fit = nameFit(s.name.toUpperCase(), [32, 28, 24], 3, 480); el.style.left = 54 + (n % 3) * 580 + 'px'; el.style.top = 26 + Math.floor(n / 3) * 344 + 'px'; el.setAttribute('data-key', 'mp:set:' + s.name); el.setAttribute('aria-label', s.name);
      el.innerHTML = '<span class="mp-a pic"><img alt="" data-art="' + esc(face ? picture(face.Id, 'Backdrop', 640) : picture(s.items[0].Id, 'Primary', 640)) + '" data-w="640"><span class="mp-a shade"></span><span class="mp-a t" style="font-size:' + fit.size + 'px">' + esc(fit.text) + '</span><span class="mp-a c">' + plural(s.items.length, 'film') + '</span></span>';
      var img = el.querySelector('img'); img.onerror = function () { img.style.visibility = 'hidden'; }; c.art.fill(el);
      el.addEventListener('focus', function () { on(n); }); el.onclick = function () { go(s.name); }; tiles.push(el); inner.appendChild(el);
    });
    page.move = function (from, dir) { var i = tiles.indexOf(from); if (dir === 37) return i % 3 ? tiles[i - 1] : 'rail'; if (dir === 39) return i % 3 < 2 && tiles[i + 1] || true; if (dir === 38) return tiles[i - 3] || true; return tiles[i + 3] || (Math.floor(i / 3) < Math.floor((tiles.length - 1) / 3) ? tiles[tiles.length - 1] : true); };
    on(start); return { page: page, focus: tiles[start] };
  }
  function collection(set, params, started) {
    var items = set.items; function seen(i) { return started(i) && !pct(i); }
    var done = items.filter(seen).length, next = 0; while (next < items.length && seen(items[next])) next++; if (next >= items.length) next = 0;
    var page = newPage('lobby carpeted'), play = link(done >= items.length ? 'Watch again' : done || pct(items[next]) ? 'Carry on' : 'Play in order', function () { c.playQueue(items.slice(next)); }, 'mpb:play'), head = header(page, [play]), label = div('mp-label on', 150, 322, 0, 0);
    label.innerHTML = esc(set.name) + '<span>' + (done ? done + ' of ' + items.length + ' seen' : plural(items.length, 'film')) + '</span>'; page.appendChild(label);
    var row = { key: 'set', list: items, at: params.pos === undefined ? next : params.pos, progress: true }, s = strip(row, 390, { w: 256, pitch: 292, fit: 6, left: 150, number: true, seen: seen }, function (me, k) { params.pos = k; head.show(items[k]); }); page.appendChild(s.el); head.show(items[row.at]);
    page.move = function (from, dir) { if (from === play) return dir === 40 ? (s.select(row.at), true) : dir === 37 ? 'rail' : true; if (dir === 37 || dir === 39) return s.side(dir); return dir === 38 ? play : true; };
    return { page: page, focus: s.node() };
  }
  return { tools: { lite: LITE, div: div, still: still, nameFit: nameFit, lines: lines, facts: facts }, on: function () { return c.prefs.movieLook !== 'classic'; }, home: home, library: library, film: film, street: street, collection: collection, button: link, move: function (from, dir) { var page = from.closest('.mp'); return page && page.move ? page.move(from, dir) : true; } };
};
