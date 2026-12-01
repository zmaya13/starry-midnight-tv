/* The Record player look for Music: shelves of records in order, a page for each record, and a turntable seen from above that plays them. Albums of one to
   three songs are 45s, bigger ones are LPs with sides of up to eight songs. Written for Chromium 47. tv.js hands over what it needs in `c`. */
window.StarryVinyl = function (c) {
  'use strict';
  var h = c.h, api = c.api, safe = c.safe, LITE = c.tools.lite, pen = document.createElement('canvas').getContext('2d'), FONT = 'Georgia, serif';
  var AMBER = '255,176,84', LETTERS = 'ABCDEFGH', s = null, shelf = null, ac = null;
  function div(cls, x, y, w, hh) { var el = h('div', cls); el.style.left = x + 'px'; el.style.top = y + 'px'; if (w) el.style.width = w + 'px'; if (hh) el.style.height = hh + 'px'; return el; }
  function text(cls, x, y, w, t) { var el = div(cls, x, y, w, 0); el.textContent = t; return el; }
  function pic(src, cls, x, y, w) { var i = h('img', cls); i.alt = ''; i.src = 'img/' + src; i.style.left = x + 'px'; i.style.top = y + 'px'; if (w) i.style.width = w + 'px'; return i; }
  // The server draws a letter on purple when an album has no cover; that becomes a plain paper sleeve with the title on it.
  function standIn(img) {
    try { var pad = document.createElement('canvas'), q; pad.width = pad.height = 8; q = pad.getContext('2d'); q.drawImage(img, 0, 0, 8, 8); return [[0, 0], [7, 0], [0, 7], [7, 7]].every(function (p) { var d = q.getImageData(p[0], p[1], 1, 1).data; return d[0] < 45 && d[1] < 40 && d[2] > d[0] + 12 && d[2] < 90; }); } catch (e) { return false; }
  }
  function cover(id, w, box, title) { var i = h('img'); i.alt = ''; i.crossOrigin = 'anonymous'; if (title) i.addEventListener('load', function () { if (!box.querySelector('.vy-plain') && standIn(i)) { i.style.visibility = 'hidden'; box.classList.add('bare'); box.insertBefore(h('span', 'vy-plain', title), i); } }); i.onerror = function () { i.style.visibility = 'hidden'; }; box.appendChild(i); c.art.set(i, api.picture(id, 'Primary', 600), w); return i; }
  function secs(t) { return (t.RunTimeTicks || 0) / 10000000; }
  function mm(v) { v = Math.max(0, Math.floor(v)); return Math.floor(v / 60) + ':' + ('0' + v % 60).slice(-2); }
  function plural(n, one) { return n + ' ' + one + (n === 1 ? '' : 's'); }
  function artistOf(i) { return i.AlbumArtist || (i.Artists || []).join(', ') || ''; }
  function sidesOf(n) { if (n < 2) return [[0]]; var count = n <= 3 ? 2 : 2 * Math.ceil(n / 16), per = Math.ceil(n / count), out = [], i, k, one; for (i = 0; i < n; i += per) { one = []; for (k = i; k < Math.min(n, i + per); k++) one.push(k); out.push(one); } return out; }
  function fit(t, sizes, width) { var i; for (i = 0; i < sizes.length; i++) { pen.font = 'bold ' + sizes[i] + 'px ' + FONT; if (pen.measureText(t).width <= width) return sizes[i]; } return sizes[sizes.length - 1]; }

  /* ── the sound of the needle, made here: a thump, then soft crackle ── */
  function crackle(seconds, thump) {
    if (c.prefs.crackle === false) return;
    try {
      var A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = ac || new A(); if (ac.state === 'suspended' && ac.resume) ac.resume();
      var n = Math.floor(ac.sampleRate * seconds), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0), i, k, p, a, l;
      for (i = 0; i < n; i++) d[i] = (Math.random() - 0.5) * 0.01;
      for (k = 0; k < seconds * 14; k++) { p = Math.floor(Math.random() * n); a = 0.04 + Math.random() * Math.random() * 0.3; l = 20 + Math.random() * 90; for (i = 0; i < l && p + i < n; i++) d[p + i] += a * (Math.random() - 0.5) * Math.exp(-i / (l / 4)); }
      if (thump) for (i = 0; i < 500 && i < n; i++) d[i] += Math.sin(i / 14) * 0.3 * Math.exp(-i / 120);
      var src = ac.createBufferSource(), f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 6200; src.buffer = b; src.connect(f); f.connect(ac.destination); src.start(0);
    } catch (e) {}
  }

  /* ── the turntable ── s: { album, tracks, sides, side, at (song), cur (highlight), small, rest (records still to come), el, busy, token } */
  // The arm's angle for the needle to be that far from the middle: pivot 1106,232, platter 540,540, needle 650 from the pivot.
  function angle(r) { var dx = 566, dy = 308, d = Math.sqrt(dx * dx + dy * dy), k = (d * d + 650 * 650 - r * r) / (2 * d * 650); return (Math.atan2(dx, dy) - Math.acos(Math.max(-1, Math.min(1, k)))) * 180 / Math.PI + 0.8; }
  var REST = -3;
  function spot() {
    var side = s.sides[s.side], whole = 0, done = 0; side.forEach(function (i) { var l = secs(s.tracks[i]) || 200; whole += l; if (i < s.at) done += l; });
    done += c.player.item && c.player.item.Id === s.tracks[s.at].Id ? c.player.seconds || 0 : 0; var p = whole ? Math.max(0, Math.min(1, done / whole)) : 0; return s.small ? angle(222 - 110 * p) : angle(364 - 206 * p);
  }
  function arm(deg, quick) { if (!s || !s.el) return; [s.arm, s.armShadow].forEach(function (a) { a.className = 'vy-arm' + (quick ? ' quick' : ''); a.style.transform = 'rotate(' + deg.toFixed(2) + 'deg)'; }); }
  function run(on) { if (!s || !s.el) return; s.el.classList.toggle('run', on); s.start.textContent = on ? 'Stop' : 'Start'; }
  function here(token) { return s && s.token === token && s.el && document.body.contains(s.el); }
  function later(ms, fn) { var token = s.token; setTimeout(function () { if (here(token)) fn(); }, ms); }

  function build() {
    var old = document.querySelector('#app .player'); if (old) old.parentNode.removeChild(old); c.hideStage();
    var el = h('div', 'player audio vy vy-deck' + (LITE ? ' lite' : '')), halo = div('vy-halo', 60, 60, 960, 960), a1 = h('div'), a2 = h('div', 'two'); s.el = el; s.halo = [a1, a2];
    el.appendChild(pic('vy-table.jpg', 'vy-a vy-full', 0, 0, 1920)); halo.appendChild(a1); halo.appendChild(a2); el.appendChild(halo);
    s.platter = h('div', 'vy-a'); el.appendChild(s.platter);
    s.armShadow = pic('vy-arm-shadow.png', 'vy-arm', 964, 16); s.armShadow.style.transformOrigin = '130px 230px'; s.arm = pic('vy-arm.png', 'vy-arm', 1016, 42); s.arm.style.transformOrigin = '90px 190px'; el.appendChild(s.armShadow); el.appendChild(s.arm);
    if (!LITE) [[1250, 700, 0], [1400, 460, 2.5], [1660, 520, 5], [1010, 880, 1.4], [300, 980, 3.6], [1560, 300, 6.4], [1240, 320, 7.5]].forEach(function (m) { var d = div('vy-mote', m[0], m[1]); d.style.animationDelay = '-' + m[2] + 's'; el.appendChild(d); });
    el.appendChild(div('vy-lamp', 980, 922, 18, 18)); s.speed = text('vy-plate', 960, 978, 200, ''); el.appendChild(s.speed);
    s.start = key('Start', 112, 932, 152, function () { if (s.busy) return; if (c.player.ready) c.player.toggle(); else play(s.at); }, 'vy:start'); s.flip = key('Flip', 816, 932, 152, function () { if (!s.busy) flip(); }, 'vy:flip'); el.appendChild(s.start); el.appendChild(s.flip);
    el.appendChild(pic('vy-mug.png', 'vy-a', 1700, 24, 210)); s.sleeve = div('vy-sleeve', 1300, 70, 360, 360); s.sleeve.style.transform = 'rotate(-2.5deg)'; el.appendChild(s.sleeve);
    s.paper = div('vy-paper', 1286, 470, 580, 560); el.appendChild(s.paper); el.appendChild(h('div', 'vy-a vy-full vy-light')); el.move = move; document.getElementById('app').appendChild(el); document.body.classList.add('playing'); dress();
  }
  function key(label, x, y, w, fn, name) { var b = c.focusable(h('button', 'vy-key', label)); b.style.left = x + 'px'; b.style.top = y + 'px'; b.style.width = w + 'px'; b.onclick = fn; b.setAttribute('data-key', name); return b; }
  // Puts this record's own label, sleeve, songs and glow in place.
  function dress() {
    var R = s.small ? 230 : 376, L = s.small ? 92 : 138, kind = s.small ? 'single' : 'lp', rec = div('vy-rec' + (s.small ? ' r45' : ''), 540 - R, 540 - R, R * 2, R * 2), spin = h('div', 'vy-spin'), label = div('vy-label', R - L, R - L, L * 2, L * 2);
    spin.appendChild(pic('vy-' + kind + '.png', 'vy-a', 0, 0, R * 2)); cover(s.album.Id, 300, label, s.album.Name || ' '); s.cap = h('div', 'vy-cap'); label.appendChild(s.cap); spin.appendChild(label); if (s.small) spin.appendChild(div('vy-adapter', R - 34, R - 34, 68, 68)); spin.appendChild(div('vy-hole', R - 10, R - 10, 20, 20));
    rec.appendChild(spin); rec.appendChild(pic('vy-' + kind + '-sheen.png', 'vy-a', 0, 0, R * 2)); s.platter.textContent = ''; s.platter.appendChild(rec); s.rec = rec;
    s.sleeve.textContent = ''; var face = cover(s.album.Id, 360, s.sleeve, s.album.Name || ' '); s.sleeve.appendChild(h('div', 'vy-wear')); s.speed.textContent = s.small ? '45' : '33'; s.flip.style.display = s.sides.length > 1 ? '' : 'none';
    glow(AMBER); face.addEventListener('load', function () { var token = s && s.token; glow(tone(face)); void token; }); sheet();
  }
  function tone(img) {
    try {
      var pad = document.createElement('canvas'), q, d, i, r = 0, g = 0, b = 0, w = 0, hi, k; pad.width = pad.height = 24; q = pad.getContext('2d'); q.drawImage(img, 0, 0, 24, 24); d = q.getImageData(0, 0, 24, 24).data;
      for (i = 0; i < d.length; i += 4) { hi = Math.max(d[i], d[i + 1], d[i + 2]); if (hi < 60) continue; k = Math.pow(hi - Math.min(d[i], d[i + 1], d[i + 2]) + 4, 2); r += d[i] * k; g += d[i + 1] * k; b += d[i + 2] * k; w += k; }
      if (!w) return AMBER; hi = Math.max(r, g, b) || 1; return [r / hi * 255 * 0.38 + 255 * 0.62, g / hi * 255 * 0.38 + 176 * 0.62, b / hi * 255 * 0.38 + 84 * 0.62].map(Math.round).join(',');
    } catch (e) { return AMBER; }
  }
  function glow(g) {
    if (!s || !s.halo) return;
    s.halo[0].style.background = 'radial-gradient(circle, rgba(0,0,0,0) 56%, rgba(' + g + ',.07) 60%, rgba(' + g + ',.55) 61%, rgba(' + g + ',.18) 64%, rgba(' + g + ',0) 70%)';
    s.halo[1].style.background = 'radial-gradient(circle, rgba(0,0,0,0) 60%, rgba(' + g + ',.42) 60.6%, rgba(' + g + ',.10) 65%, rgba(' + g + ',0) 70%)';
  }
  // The inner sleeve: the songs of this side, or for a single what comes next.
  function sheet() {
    var side = s.sides[s.side], p = s.paper, name = s.album.Name || '', size = fit(name, [34, 30, 26, 23], 516); p.textContent = ''; s.rows = []; s.cap.textContent = s.sides.length > 1 ? 'SIDE ' + (LETTERS.charAt(s.side) || s.side + 1) : '';
    var t = text('vy-name', 30, 24, 520, name); t.style.fontSize = size + 'px'; p.appendChild(t); p.appendChild(text('vy-by', 30, 68, 390, [artistOf(s.album), s.album.ProductionYear].filter(Boolean).join(', '))); var tag = h('div', 'vy-side', s.sides.length > 1 ? 'Side ' + (LETTERS.charAt(s.side) || s.side + 1) : 'Single'); p.appendChild(tag); p.appendChild(div('vy-rule', 30, 112, 520, 2));
    var first = Math.max(0, Math.min(s.cur - 3, side.length - 7)), k;
    for (k = first; k < Math.min(side.length, first + 7); k++) (function (k) {
      var i = side[k], tr = s.tracks[i], b = c.focusable(h('button', 'vy-song' + (i === s.at ? ' now' : '')));
      b.style.top = 124 + (k - first) * 58 + 'px'; b.setAttribute('data-key', 'vy:song:' + k); b.appendChild(h('i', '', String(i + 1))); b.appendChild(h('span', '', tr.Name || '')); var d = h('em', '', mm(secs(tr))); b.appendChild(d);
      b.onclick = function () { if (!s.busy) play(i); }; b.addEventListener('focus', function () { s.cur = k; }); p.appendChild(b); s.rows.push({ i: i, k: k, el: b, time: d });
    }(k));
    if (side.length < 4 && s.rest.length) {
      var y = 140 + side.length * 58; p.appendChild(text('vy-by next', 30, y, 400, 'Next record')); s.rest.slice(0, 4).forEach(function (a, n) { if (y + 46 + n * 56 > 500) return; var r = div('vy-next', 30, y + 44 + n * 56, 520, 44); cover(a.Id, 90, r); r.appendChild(h('span', '', a.Name || '')); p.appendChild(r); });
    }
  }
  function redraw() { var a = document.activeElement, on = s.el.contains(a) && a.classList.contains('vy-song'); sheet(); if (on) row(s.cur).focus(); }
  function row(k) { var m = s.rows.filter(function (r) { return r.k === k; })[0]; if (!m) { sheet(); m = s.rows.filter(function (r) { return r.k === k; })[0] || s.rows[0]; } return m.el; }

  /* Put a record on. tracks: its songs; at: which one to start with; rest: the records after it. */
  function load(album, tracks, at, rest) {
    var fresh = !s || !s.el || !document.body.contains(s.el); if (fresh) s = {}; var sides = sidesOf(tracks.length), side = 0; sides.forEach(function (l, n) { if (l.indexOf(at) >= 0) side = n; });
    s.album = album; s.tracks = tracks; s.sides = sides; s.side = side; s.at = at; s.cur = sides[side].indexOf(at); s.small = tracks.length <= 3; s.rest = rest || []; s.busy = true; s.token = (s.token || 0) + 1 + Math.random();
    if (fresh) { build(); arm(REST, true); } else dress();
    run(false); row(s.cur).focus();
    s.rec.style.transition = 'none'; s.rec.style.transform = 'translate(900px,-250px) scale(.62) rotate(-30deg)'; void s.rec.offsetWidth; later(90, function () { s.rec.style.transition = ''; s.rec.style.transform = 'none'; });
  }
  function begin(tracks, at, o) {
    o = o || {}; tracks = tracks.filter(Boolean); if (!tracks.length) { c.toast('There are no songs on this record.'); return; } at = Math.max(0, Math.min(at || 0, tracks.length - 1)); var t = tracks[at];
    load(o.album || { Id: t.AlbumId || t.ParentId || t.Id, Name: t.Album || t.Name, AlbumArtist: artistOf(t), ProductionYear: t.ProductionYear }, tracks, at, o.rest); later(950, drop);
  }
  function drop() { arm(spot()); run(true); later(850, function () { crackle(2.2, true); }); later(1350, function () { play(s.at); }); }
  function play(i) {
    var token = s.token; s.sides.forEach(function (l, n) { if (l.indexOf(i) >= 0) s.side = n; }); s.at = i; s.cur = s.sides[s.side].indexOf(i); redraw(); s.busy = true; setTimeout(function () { if (here(token)) s.busy = false; }, 600); c.start(s.tracks[i], s.tracks, i);
  }
  function flip(then) {
    if (s.sides.length < 2) return; var to = (s.side + 1) % s.sides.length; c.player.stop(); s.busy = true; crackle(1, false); run(false); arm(REST);
    later(1150, function () { s.rec.style.transform = 'scaleX(0)'; });
    later(1950, function () { s.side = to; s.at = s.sides[to][0]; s.cur = 0; redraw(); s.rec.style.transform = 'none'; });
    later(2800, function () { drop(); if (then) then(); });
  }
  // A song finished: the next one on this side, the other side, the next record, or the end.
  function ended() {
    var side = s.sides[s.side], k = side.indexOf(s.at); if (k + 1 < side.length) { play(side[k + 1]); return; }
    if (s.side + 1 < s.sides.length) { flip(); return; }
    crackle(1.2, false); run(false); arm(REST); if (s.rest.length) { s.busy = true; later(1300, nextRecord); } else later(1800, function () { c.leave(); });
  }
  function nextRecord() {
    var a = s.rest[0], rest = s.rest.slice(1), token = s.token;
    songs(a).then(function (t) { if (!here(token)) return; if (!t.length) { s.rest = rest; if (rest.length) nextRecord(); else c.leave(); return; } load(a, t, 0, rest); later(950, drop); });
  }
  function move(from, dir) {
    var i = s.rows.map(function (r) { return r.el; }).indexOf(from), n = s.sides[s.side].length;
    if (i >= 0) { if (dir === 37) return s.sides.length > 1 ? s.flip : s.start; if (dir === 39) return true; var to = s.rows[i].k + (dir === 40 ? 1 : -1); if (to < 0 || to >= n) return true; s.cur = to; if (!s.rows.some(function (r) { return r.k === to; }) || n > 7) sheet(); return row(to); }
    if (from === s.start) return dir === 39 ? s.sides.length > 1 ? s.flip : row(s.cur) : true; if (from === s.flip) return dir === 37 ? s.start : dir === 39 ? row(s.cur) : true; return row(s.cur);
  }
  function time(seconds, duration, paused) {
    if (!s || !s.el || !document.body.contains(s.el)) return; if (s.busy && !c.player.ready) return; run(!paused); arm(spot(), true);
    s.rows.forEach(function (r) { var now = r.i === s.at; r.el.classList.toggle('now', now); r.time.textContent = now && duration ? mm(seconds) + ' / ' + mm(duration) : mm(secs(s.tracks[r.i])); });
  }
  setInterval(function () { if (!LITE && s && s.halo && s.el && s.el.classList.contains('run') && document.body.contains(s.el)) s.halo[1].style.opacity = (0.12 + Math.random() * 0.6).toFixed(2); }, 420);

  /* ── the record shelves ── what: albums | singles | songs | artists. Everything is read once and kept for ten minutes. */
  function order(l) { return l.map(function (t, n) { return [t, n]; }).sort(function (a, b) { return (a[0].ParentIndexNumber || 1) - (b[0].ParentIndexNumber || 1) || (a[0].IndexNumber || 999) - (b[0].IndexNumber || 999) || a[1] - b[1]; }).map(function (x) { return x[0]; }); }
  function songs(album) {
    if (shelf && shelf.by && shelf.by[album.Id]) return Promise.resolve(shelf.by[album.Id]);
    return safe(api.list({ ParentId: album.Id, IncludeItemTypes: 'Audio', SortBy: 'IndexNumber', Limit: 500 }), []).then(order);
  }
  function records() {
    if (shelf && Date.now() - shelf.at < 600000 && shelf.server === api.server) return Promise.resolve(shelf);
    return Promise.all([
      api.list({ IncludeItemTypes: 'MusicAlbum', SortBy: 'DateCreated', SortOrder: 'Descending', Limit: 5000, Fields: 'ProductionYear,UserData' }),
      api.list({ IncludeItemTypes: 'Audio', SortBy: 'SortName', Limit: 20000, Fields: '' })
    ]).then(function (d) {
      var by = {}, album = {}, artists = {}, out = { at: Date.now(), server: api.server, all: d[0], songs: once(d[1]), by: by, album: album, albums: [], singles: [], artists: [] };
      d[1].forEach(function (t) { var k = t.AlbumId || t.ParentId; (by[k] = by[k] || []).push(t); }); Object.keys(by).forEach(function (k) { by[k] = order(by[k]); });
      d[0].forEach(function (a, n) { a._n = n; album[a.Id] = a; var c = (by[a.Id] || []).length; if (c) (c > 3 ? out.albums : out.singles).push(a); var who = artistOf(a) || 'Unknown artist', key = who.toLowerCase(); (artists[key] = artists[key] || { Id: key, Name: who, records: [] }).records.push(a); });
      out.artists = Object.keys(artists).map(function (k) { return artists[k]; }); shelf = out; return out;
    });
  }
  // The same song saved more than once (same name, artist, album and length) is listed once.
  function once(l) { var seen = {}; return l.filter(function (t) { var k = [plain(t.Name), plain(artistOf(t)), plain(t.Album), Math.round(secs(t))].join('|'); if (seen[k]) return false; seen[k] = 1; return true; }); }
  function plain(t) { return String(t || '').replace(/^(the|a|an) /i, '').replace(/^[^a-z0-9]+/i, '').toLowerCase(); }
  function letter(t) { var l = plain(t).charAt(0).toUpperCase(); return /[A-Z]/.test(l) ? l : '#'; }
  function by(f) { return function (a, b) { var x = f(a), y = f(b); return x < y ? -1 : x > y ? 1 : 0; }; }
  var VIEWS = [['albums', 'Albums'], ['singles', 'Singles'], ['songs', 'Songs'], ['artists', 'Artists']], SORTS = { artist: 'Artist', name: 'A to Z', newest: 'Newest', year: 'Year' };
  // The list in its order, and the group each entry belongs to (a letter, or a decade), for the strip down the right.
  function sorted(sh, view, sort, artist) {
    var l = artist ? sh.all.filter(function (a) { return (artistOf(a) || 'Unknown artist').toLowerCase() === artist; }) : sh[view], title = function (i) { return plain(i.Name); }, group = null;
    if (view === 'artists' && !artist) { l = l.slice().sort(by(title)); group = function (i) { return letter(i.Name); }; }
    else if (artist) l = l.slice().sort(function (a, b) { return (a.ProductionYear || 9999) - (b.ProductionYear || 9999) || by(title)(a, b); });
    else if (sort === 'newest') { l = l.slice(); if (view === 'songs') l.sort(function (a, b) { var x = sh.album[a.AlbumId || a.ParentId], y = sh.album[b.AlbumId || b.ParentId]; return (x ? x._n : 1e6) - (y ? y._n : 1e6); }); }
    else if (sort === 'year') { l = l.slice().sort(function (a, b) { return (b.ProductionYear || 0) - (a.ProductionYear || 0) || by(title)(a, b); }); group = function (i) { return i.ProductionYear ? String(Math.floor(i.ProductionYear / 10) * 10).slice(2) + 's' : '?'; }; }
    else if (sort === 'name') { l = l.slice().sort(by(title)); group = function (i) { return letter(i.Name); }; }
    else { l = l.slice().sort(function (a, b) { return by(function (i) { return plain(artistOf(i)); })(a, b) || (a.ProductionYear || 0) - (b.ProductionYear || 0) || by(title)(a, b); }); group = function (i) { return letter(artistOf(i)); }; }
    return { list: l, group: group };
  }
  function pages(p, token) {
    if (p.album) return sleevePage(p, token);
    return records().then(function (sh) {
      if (token !== c.epoch()) return null; if (!sh.all.length) return null;
      p.view = p.view || (sh.albums.length ? 'albums' : 'singles'); p.sort = p.sort || 'artist'; p.at = p.at || {};
      var page = h('div', 'page vy vy-shelves' + (LITE ? ' lite' : '')), view = p.artist ? 'artist' : p.view, made = sorted(sh, p.view, p.sort, p.artist), list = made.list, SONGS = view === 'songs', PER = SONGS ? 1 : 7, PITCH = SONGS ? 76 : 300, FIT = SONGS ? 11 : 3, nodes = {}, rows = {}, at = 0, top = 0, strip = [], groups = [];
      page.addEventListener('scroll', function () { page.scrollTop = page.scrollLeft = 0; }); page.appendChild(pic('vy-room.jpg', 'vy-a vy-full', 0, 0, 1920)); page.appendChild(h('div', 'vy-a vy-full vy-dim'));
      /* along the top */
      var bar = h('div', 'vy-tabs'), right = h('div', 'vy-tools'), head = [];
      function tab(label, name, on, fn, into) { var b = c.focusable(h('button', 'vy-tab' + (on ? ' cur' : ''), label)); b.setAttribute('data-key', 'vy:' + name); b.onclick = fn; into.appendChild(b); head.push(b); return b; }
      function show(over, key) { return function () { var next = { kind: 'music', view: p.view, sort: p.sort, at: p.at }; Object.keys(over).forEach(function (k) { next[k] = over[k]; }); c.replace({ name: 'library', params: next }, key); }; }
      if (p.artist) { bar.appendChild(h('span', 'vy-heading', (list[0] && artistOf(list[0])) || 'Unknown artist')); bar.appendChild(h('span', 'vy-count', plural(list.length, 'record'))); }
      else VIEWS.forEach(function (v) { var b = tab(v[1], 'tab:' + v[0], v[0] === p.view, show({ view: v[0] }, 'vy:tab:' + v[0]), bar); b.appendChild(h('small', '', String(sh[v[0]].length))); });
      if (!p.artist && p.view !== 'artists') { var keys = SONGS ? ['artist', 'name', 'newest'] : ['artist', 'name', 'newest', 'year'], now = keys.indexOf(p.sort) < 0 ? 0 : keys.indexOf(p.sort); tab('Sort: ' + SORTS[keys[now]], 'sort', false, show({ sort: keys[(now + 1) % keys.length], at: {} }, 'vy:sort'), right); }
      if (view !== 'artists') { tab('Play all', 'all', false, function () { playFrom(0, list); }, right); tab('Shuffle', 'shuffle', false, function () { var mixed = list.slice(), i, j, t; for (i = mixed.length - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); t = mixed[i]; mixed[i] = mixed[j]; mixed[j] = t; } playFrom(0, mixed); }, right); }
      page.appendChild(bar); page.appendChild(right);
      var wall = div('vy-wall' + (SONGS ? ' songs' : ''), 96, 130, 1824, 950), inner = h('div', 'vy-a vy-inner'); wall.addEventListener('scroll', function () { wall.scrollTop = wall.scrollLeft = 0; }); wall.appendChild(inner); page.appendChild(wall);
      var keep = p.at[view + (p.artist || '')]; if (keep) list.forEach(function (i, n) { if (i.Id === keep) at = n; });

      function albumsOf(l) { if (!SONGS) return l; var seen = {}, out = []; l.forEach(function (t) { var k = t.AlbumId || t.ParentId; if (seen[k] || !sh.album[k]) return; seen[k] = 1; out.push(sh.album[k]); }); return out; }
      // Plays entry n of a list, with the records after it waiting their turn.
      function playFrom(n, l) {
        var t = l[n]; if (!t) return; if (SONGS) { var k = t.AlbumId || t.ParentId, tracks = sh.by[k] || [t], rest = albumsOf(l.slice(n + 1)).filter(function (a) { return a.Id !== k; }).slice(0, 200); begin(tracks, tracks.map(function (x) { return x.Id; }).indexOf(t.Id), { album: sh.album[k], rest: rest }); return; }
        songs(t).then(function (tracks) { if (document.body.contains(page)) begin(tracks, 0, { album: t, rest: l.slice(n + 1, n + 201) }); });
      }
      function open(n) { var i = list[n]; if (SONGS) playFrom(n, list); else if (view === 'artists') c.go('library', { kind: 'music', artist: i.Id, at: {} }); else if ((sh.by[i.Id] || []).length === 1) playFrom(n, list); else c.go('library', { kind: 'music', album: i.Id }); }
      function shelfRow(r) { var b = div('vy-board', 0, 40 + r * 300 + 204, 1824, 78); inner.appendChild(b); rows[r] = b; }
      function build(k) {
        var i = list[k], el = c.focusable(h('button', SONGS ? 'vy-line' : 'vy-jacket')); el.setAttribute('data-key', 'vy:it:' + i.Id); el.setAttribute('aria-label', i.Name || '');
        if (SONGS) {
          el.style.top = 14 + k * 76 + 'px'; var art = h('span', 'vy-a thumb'); cover(i.AlbumId || i.ParentId || i.Id, 90, art, ' '); el.appendChild(art); el.appendChild(h('b', '', i.Name || '')); el.appendChild(h('span', 'who', artistOf(i))); el.appendChild(h('span', 'on', (sh.album[i.AlbumId || i.ParentId] || {}).Name || i.Album || '')); el.appendChild(h('em', '', secs(i) ? mm(secs(i)) : ''));
        } else {
          el.style.left = 54 + (k % 7) * 240 + 'px'; el.style.top = 40 + Math.floor(k / 7) * 300 + 'px'; var face = view === 'artists' ? i.records[0] : i, n = view === 'artists' ? 0 : (sh.by[i.Id] || []).length;
          el.appendChild(pic(n > 3 || view === 'artists' ? 'vy-lp.png' : 'vy-single.png', 'vy-a disc', 8, 8, 188)); var box = h('span', 'vy-a face'); cover(face.Id, 300, box, view === 'artists' ? i.Name : i.Name || ''); box.appendChild(h('span', 'vy-wear')); el.appendChild(box);
          if (made.group && (k === 0 || made.group(list[k - 1]) !== made.group(i))) el.appendChild(h('span', 'vy-a vy-letter', made.group(i)));
          var tag = h('span', 'vy-a tag'); tag.appendChild(h('b', '', i.Name || '')); tag.appendChild(h('small', '', view === 'artists' ? plural(i.records.length, 'record') : view === 'artist' ? [i.ProductionYear, plural(n, 'song')].filter(Boolean).join(', ') : artistOf(i) || String(i.ProductionYear || ''))); el.appendChild(tag);
        }
        el.onclick = function () { open(k); }; el.addEventListener('focus', function () { at = k; p.at[view + (p.artist || '')] = i.Id; lay(); }); inner.appendChild(el); nodes[k] = el;
      }
      function lay() {
        var r = Math.floor(at / PER), last = Math.max(0, Math.ceil(list.length / PER) - FIT), lo, hi, k; if (r < top) top = r; if (r > top + FIT - 1) top = r - FIT + 1; top = Math.max(0, Math.min(top, last)); lo = Math.max(0, (top - 1) * PER); hi = Math.min(list.length, (top + FIT + 1) * PER);
        inner.style.transform = 'translateY(' + (-top * PITCH) + 'px)';
        for (k in nodes) if ((k < lo || k >= hi) && nodes[k] !== document.activeElement) { inner.removeChild(nodes[k]); delete nodes[k]; }
        if (!SONGS) { for (k in rows) if (k < top - 1 || k > top + FIT) { inner.removeChild(rows[k]); delete rows[k]; } for (k = Math.max(0, top - 1); k <= top + FIT; k++) if (!rows[k]) shelfRow(k); }
        for (k = lo; k < hi; k++) if (!nodes[k]) build(k); mark();
      }
      function select(k) { at = Math.max(0, Math.min(list.length - 1, k)); lay(); nodes[at].focus(); return true; }
      /* the letters down the right */
      if (made.group && list.length > 20) { list.forEach(function (i, n) { var g = made.group(i); if (!groups.length || groups[groups.length - 1].name !== g) groups.push({ name: g, at: n }); }); var edge = h('div', 'vy-strip'), tall = Math.min(34, Math.floor(900 / groups.length)); groups.forEach(function (g, n) { var b = c.focusable(h('button', 'vy-jump', g.name)); b.style.height = b.style.lineHeight = tall + 'px'; b.setAttribute('data-key', 'vy:letter:' + g.name); b.onclick = function () { top = Math.floor(g.at / PER); select(g.at); }; b.addEventListener('focus', function () { at = g.at; top = Math.floor(g.at / PER); lay(); }); strip.push(b); edge.appendChild(b); }); page.appendChild(edge); }
      function mark() { if (!strip.length) return; var g = made.group(list[at]); strip.forEach(function (b) { b.classList.toggle('cur', b.textContent === g); }); }
      page.move = function (from, dir) {
        var i = head.indexOf(from), j = strip.indexOf(from); if (i >= 0) return dir === 37 ? head[i - 1] || 'rail' : dir === 39 ? head[i + 1] || true : dir === 40 && list.length ? select(at) : true;
        if (j >= 0) return dir === 37 ? select(at) : dir === 38 ? strip[j - 1] || true : dir === 40 ? strip[j + 1] || true : true;
        if (dir === 37) return at % PER ? select(at - 1) : 'rail';
        if (dir === 39) { if (at % PER < PER - 1 && at + 1 < list.length) return select(at + 1); return strip.length ? strip.filter(function (b) { return b.classList.contains('cur'); })[0] || strip[0] : true; }
        if (dir === 40) return Math.floor(at / PER) < Math.floor((list.length - 1) / PER) ? select(Math.min(at + PER, list.length - 1)) : true;
        if (at >= PER) return select(at - PER); return head.filter(function (b) { return b.classList.contains('cur'); })[0] || head[0] || true;
      };
      top = Math.max(0, Math.floor(at / PER) - 1); if (list.length) lay(); else wall.appendChild(h('p', 'vy-none', 'Nothing here yet.'));
      return { page: page, focus: nodes[at] || head[0] };
    });
  }

  /* ── one record: its sleeve, and every song on it ── */
  function sleevePage(p, token) {
    return records().then(function (sh) { return sh.album[p.album] || api.item(p.album); }).then(function (a) { return songs(a).then(function (tracks) {
      if (token !== c.epoch()) return null; var page = h('div', 'page vy vy-one' + (LITE ? ' lite' : '')), sides = sidesOf(tracks.length), lines = [], keys = [], y = 0, whole = 0, at = Math.max(0, Math.min(p.song || 0, tracks.length - 1));
      page.addEventListener('scroll', function () { page.scrollTop = page.scrollLeft = 0; }); page.appendChild(pic('vy-table.jpg', 'vy-a vy-full blank', 0, 0, 1920)); page.appendChild(h('div', 'vy-a vy-full vy-dim')); tracks.forEach(function (t) { whole += secs(t); });
      page.appendChild(pic(tracks.length > 3 ? 'vy-lp.png' : 'vy-single.png', 'vy-a', 390, 152, 470)); var face = div('vy-sleeve', 150, 130, 520, 520); cover(a.Id, 560, face, a.Name || ' '); face.appendChild(h('div', 'vy-wear')); page.appendChild(face);
      var name = text('vy-title one', 150, 676, 730, a.Name || ''); name.style.fontSize = fit(a.Name || '', [46, 40, 34, 30], 720) + 'px'; page.appendChild(name); page.appendChild(text('vy-who', 150, 748, 730, artistOf(a))); page.appendChild(text('vy-meta', 150, 796, 730, [a.ProductionYear, plural(tracks.length, 'song'), whole ? Math.max(1, Math.round(whole / 60)) + ' min' : ''].filter(Boolean).join('  ·  ')));
      function like() { var on = !(a.UserData && a.UserData.IsFavorite); api.favorite(a, on).then(function () { a.UserData = a.UserData || {}; a.UserData.IsFavorite = on; fav.textContent = on ? '✓ My List' : '+ My List'; }).catch(function (e) { c.toast(e.message); }); }
      var play = key('Play record', 150, 866, 240, function () { begin(tracks, 0, { album: a }); }, 'vy:play'), fav = key(a.UserData && a.UserData.IsFavorite ? '✓ My List' : '+ My List', 410, 866, 220, like, 'vy:fav'); [play, fav].forEach(function (b) { keys.push(b); page.appendChild(b); });
      var paper = div('vy-paper big', 930, 70, 920, 950), clip = div('vy-clip', 30, 24, 860, 902), inner = h('div', 'vy-a vy-inner'); clip.addEventListener('scroll', function () { clip.scrollTop = 0; }); clip.appendChild(inner); paper.appendChild(clip); page.appendChild(paper);
      sides.forEach(function (l, n) {
        if (sides.length > 1) { inner.appendChild(text('vy-side left', 10, y + 8, 300, 'Side ' + (LETTERS.charAt(n) || n + 1))); y += 54; }
        l.forEach(function (i) { var t = tracks[i]; if (!t) return; var b = c.focusable(h('button', 'vy-song wide')); b.style.top = y + 'px'; b.setAttribute('data-key', 'vy:song:' + i); b.appendChild(h('i', '', String(i + 1))); b.appendChild(h('span', '', t.Name || '')); b.appendChild(h('em', '', secs(t) ? mm(secs(t)) : '')); b._y = y; b.onclick = function () { begin(tracks, i, { album: a }); }; b.addEventListener('focus', function () { at = lines.indexOf(b); p.song = at; inner.style.transform = 'translateY(' + (-Math.max(0, Math.min(b._y - 360, y - 902))) + 'px)'; }); lines.push(b); inner.appendChild(b); y += 60; });
        y += 14;
      });
      if (!tracks.length) paper.appendChild(text('vy-by', 40, 40, 700, 'There are no songs on this record.'));
      page.move = function (from, dir) {
        var k = keys.indexOf(from), n = lines.indexOf(from); if (k >= 0) return dir === 37 ? keys[k - 1] || 'rail' : dir === 39 ? keys[k + 1] || lines[at] || true : true;
        if (dir === 37) return fav; if (dir === 39) return true; return lines[n + (dir === 40 ? 1 : -1)] || true;
      };
      return { page: page, focus: lines[at] || play };
    }); });
  }
  return {
    on: function () { return c.prefs.musicLook !== 'classic'; }, pages: pages, begin: begin, ended: ended, time: time, next: function () { if (s && !s.busy) ended(); },
    active: function () { return !!(s && s.el && document.body.contains(s.el)); },
    loading: function (item) { if (s && s.el && document.body.contains(s.el) && s.tracks[s.at] && s.tracks[s.at].Id === item.Id) return; load({ Id: item.AlbumId || item.ParentId || item.Id, Name: item.Album || item.Name, AlbumArtist: artistOf(item), ProductionYear: item.ProductionYear }, [item], 0, []); later(950, function () { s.busy = false; arm(spot()); run(true); crackle(1.6, true); }); },
    forget: function () { shelf = null; }, state: function () { return s && { album: s.album.Name, at: s.at, side: s.side, sides: s.sides.length, small: s.small, busy: s.busy, rest: s.rest.length, run: !!s.el && s.el.classList.contains('run'), arm: s.arm && s.arm.style.transform }; },
    move: function (from, dir) { var v = from.closest('.vy'); return v && v.move ? v.move(from, dir) : true; }
  };
};
