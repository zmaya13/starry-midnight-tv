/* The Night sky look for Home, and Settings. Home: tonight's pick in the moon with the two cats, what you were watching as large pictures,
   then what is new and a door to each section. Settings: groups on the left, their options on the right. Written for Chromium 47.
   Pages carry the class `mp` so palace.js hands the remote keys to page.move. tv.js hands over what it needs in `c`. */
window.StarrySky = function (c) {
  'use strict';
  var h = c.h, api = c.api, safe = c.safe, T = c.tools, div = T.div;
  var STARS = [[84, 120, 4], [204, 44, 5], [424, 90, 3], [604, 40, 4], [784, 130, 3], [914, 56, 5], [1024, 250, 3], [1034, 470, 4], [1784, 180, 4], [1754, 420, 3], [524, 250, 3], [964, 360, 3], [64, 330, 3], [864, 560, 3], [324, 620, 3], [724, 620, 4], [1794, 600, 3]];
  var FIELDS = 'Overview,Genres,UserData,ProviderIds,CommunityRating,OfficialRating,RunTimeTicks,ProductionYear,IsAnime,DateCreated';
  function sky(page) { STARS.forEach(function (s) { var i = div('sk-star', s[0] + 96, s[1], s[2], s[2]); i.style.opacity = String(0.35 + s[2] / 8); page.appendChild(i); }); }
  function newPage(cls) { return T.still(h('div', 'page mp sk ' + cls + (T.lite ? ' lite' : ''))); }
  function text(cls, x, y, w, t) { var el = div(cls, x, y, w, 0); el.textContent = t; return el; }
  function image(src, x, y, w) { var i = h('img', 'sk-a'); i.alt = ''; i.src = src; i.style.left = x + 'px'; i.style.top = y + 'px'; i.style.width = w + 'px'; return i; }
  function hash(t) { var n = 7, i; t = String(t); for (i = 0; i < t.length; i++) n = (n * 31 + t.charCodeAt(i)) % 999983; return n; }
  function artImg(url, w, box) { var i = h('img'); i.alt = ''; i.onerror = function () { i.style.visibility = 'hidden'; }; box.appendChild(i); if (url) c.art.set(i, url, w); else i.style.visibility = 'hidden'; return i; }
  function titleOf(i) { return i.Type === 'Episode' ? (i.SeriesName || i.Name || '') : (i.Name || ''); }
  function timeLeft(i) {
    var t = ((i.RunTimeTicks || 0) - ((i.UserData || {}).PlaybackPositionTicks || 0)) / 600000000; if (!i.RunTimeTicks || t <= 0) return ''; t = Math.max(1, Math.round(t));
    return t >= 60 ? Math.floor(t / 60) + ' h ' + (t % 60 ? t % 60 + ' min ' : '') + 'left' : t + ' min left';
  }
  function place(i) { return 'Season ' + (i.ParentIndexNumber === undefined || i.ParentIndexNumber === null ? 1 : i.ParentIndexNumber) + (i.IndexNumber ? ', episode ' + i.IndexNumber : ''); }
  function widePicture(i) { return i._backdrop || i._poster || ((i.Type === 'Movie' || i.Type === 'Series') && !c.hasBackdrop(i) ? api.image(i) : api.landscape(i, 640)); }

  /* A row that slides; only the cards near the highlight exist. o: key, list, top, w, h, pitch, fit, art(item), url(item), name(item), sub(item), bar, open(item), at, wide */
  function line(o, focused) {
    var el = div('mp-row', 0, o.top, 1920, 0), nodes = {}, n = o.list.length, me = { el: el, at: Math.max(0, Math.min(o.at || 0, n - 1)) };
    function build(k) {
      var item = o.list[k], b = c.focusable(h('button', 'sk-card')), pic = h('span', 'sk-a pic'), under = h('span', 'sk-a under'), sub = o.sub(item), pct = o.bar && item.UserData && item.UserData.PlayedPercentage;
      b.style.left = 150 + k * o.pitch + 'px'; b.style.width = o.w + 'px'; b.style.height = o.h + 'px'; b.setAttribute('data-key', 'sk:' + o.key + ':' + item.Id); b.setAttribute('aria-label', o.name(item));
      artImg(o.url(item), o.art, pic); if (pct > 0 && pct < 100) { var bar = h('span', 'sk-a pg'), done = h('i'); done.style.width = Math.round(pct) + '%'; bar.appendChild(done); pic.appendChild(bar); }
      under.style.top = o.h + 15 + 'px'; under.appendChild(h('b', '', o.name(item))); if (sub) under.appendChild(h('small', '', sub));
      b.appendChild(pic); b.appendChild(under); b.onclick = function () { o.open(item); };
      b.addEventListener('focus', function () { me.at = k; me.layout(); focused(k); }); el.appendChild(b); nodes[k] = b;
    }
    me.layout = function () {
      var first = Math.max(0, Math.min(me.at - Math.floor(o.fit / 2), n - o.fit)), k;
      el.style.transform = 'translateX(' + (-first * o.pitch) + 'px)';
      for (k in nodes) if ((k < first - 2 || k > first + o.fit + 1) && nodes[k] !== document.activeElement) { el.removeChild(nodes[k]); delete nodes[k]; }
      for (k = Math.max(0, first - 1); k < Math.min(n, first + o.fit + 1); k++) if (!nodes[k]) build(k);
    };
    me.select = function () { me.layout(); nodes[me.at].focus(); return true; };
    me.node = function () { return nodes[me.at]; };
    me.side = function (dir) { if (dir === 39) { if (me.at + 1 < n) { me.at++; me.select(); } return true; } if (me.at > 0) { me.at--; return me.select(); } return 'rail'; };
    me.layout(); return me;
  }

  /* ── what Home shows ── */
  function tonight(top, busy) {
    var d = new Date(), seed = api.viewer() + d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
    var fresh = top.filter(function (i) { var u = i.UserData || {}; return c.hasBackdrop(i) && i.Overview && !u.Played && !(u.PlayedPercentage > 0) && !busy[i.Id]; });
    if (!fresh.length) fresh = top.filter(c.hasBackdrop);
    return fresh.sort(function (a, b) { return hash(seed + a.Id) - hash(seed + b.Id); })[0] || null;
  }
  // Films, shows, and shows that got episodes, newest first, each once.
  function newest(titles, episodes) {
    var shows = {}, out = [], seen = {};
    episodes.forEach(function (e) { if (!e.SeriesId) return; var s = shows[e.SeriesId] = shows[e.SeriesId] || { n: 0, first: e }; s.n++; });
    titles.forEach(function (i) { if (seen[i.Id]) return; seen[i.Id] = 1; out.push({ item: i, at: i.DateCreated || '', sub: i.Type === 'Series' ? 'New show' : String(i.ProductionYear || '') }); });
    Object.keys(shows).forEach(function (id) {
      var s = shows[id]; if (seen[id]) return; seen[id] = 1;
      out.push({ item: { Id: id, Type: 'Series', Name: s.first.SeriesName || s.first.Name }, at: s.first.DateCreated || '', sub: s.n > 1 ? s.n + ' new episodes' : place(s.first) });
    });
    if (out.every(function (x) { return x.at; })) out.sort(function (a, b) { return a.at < b.at ? 1 : a.at > b.at ? -1 : 0; });
    return out.slice(0, 20).map(function (x) { x.item._note = x.sub; return x.item; });
  }
  function doorPicture(kind, list) {
    var box = h('span', 'sk-a pic sk-door ' + kind), many = kind === 'music' ? 6 : 3;
    list.slice(0, many).forEach(function (i, n) { var cell = h('span', 'sk-a d d' + n); artImg(api.image(i), 180, cell); box.appendChild(cell); });
    if (kind === 'tv') box.appendChild(h('span', 'sk-a board')); return box;
  }

  function home(p, token) {
    var doorKinds = c.sections();
    return Promise.all([
      safe(c.continueRow(), []),
      safe(api.list({ IncludeItemTypes: 'Movie,Series', SortBy: 'DateCreated', SortOrder: 'Descending', Limit: 20, Fields: FIELDS }), []),
      safe(api.list({ IncludeItemTypes: 'Episode', SortBy: 'DateCreated', SortOrder: 'Descending', Limit: 60, Fields: 'DateCreated' }), []),
      safe(api.list({ IncludeItemTypes: 'Movie,Series', SortBy: 'CommunityRating', SortOrder: 'Descending', MinCommunityRating: 7, Limit: 80 }), []),
      Promise.all(doorKinds.map(function (d) {
        var ask = { IncludeItemTypes: d.types, SortBy: d.kind === 'music' ? 'DateCreated' : 'CommunityRating', SortOrder: 'Descending', Limit: d.kind === 'music' ? 24 : 3 }; if (d.parent) ask.ParentId = d.parent;
        return safe(api.list(ask), []).then(function (l) { if (d.kind !== 'music') return l; var withArt = l.filter(function (i) { return i.ImageTags && i.ImageTags.Primary; }); return (withArt.length >= 6 ? withArt : l).slice(0, 6); });
      })),
      safe(api.history(), [])
    ]).then(function (d) {
      if (token !== c.epoch()) return null;
      var seen = {}, busy = {}; (d[5] || []).forEach(function (e) { busy[e.id] = 1; }); var keep = d[0].filter(function (i) { var k = i.SeriesId || i.Id; busy[k] = 1; if (seen[k]) return false; seen[k] = 1; return true; }).slice(0, 14);
      var pick = tonight(d[3].length ? d[3] : d[1], busy), fresh = newest(d[1], d[2]), start = keep.length ? keep : d[3].filter(function (i) { return c.hasBackdrop(i) && (!pick || i.Id !== pick.Id); }).slice(0, 12);
      if (!pick && !start.length && !fresh.length) return null;
      p.at = p.at || {};
      var page = newPage('sk-home'), upper = h('div', 'sk-view'), lower = h('div', 'sk-view'), now = text('sk-soft sk-clock', 0, 46, 0, ''), hello = text('sk-soft', 150, 46, 800, ''), rows = [], shown = '';
      sky(page);
      function tick() { var t = new Date(), hr = t.getHours(), mn = t.getMinutes(); now.textContent = (hr % 12 || 12) + ':' + (mn < 10 ? '0' : '') + mn; hello.textContent = hr < 5 ? 'Good night' : hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening'; }
      tick(); var timer = setInterval(function () { if (!document.body.contains(page)) clearInterval(timer); else tick(); }, 15000);

      /* the top: the pick in the moon, and carrying on */
      var buttons = [];
      if (pick) {
        var fit = T.nameFit(String(pick.Name || '').toUpperCase(), [72, 60, 50, 42, 34], 5, 1000), moon = div('sk-moon', 1200, 60, 600, 600), name = text('mp-name', 150, 212, 1010, fit.text), bar = div('mp-acts', 150, 520, 0, 0);
        upper.appendChild(div('sk-halo', 1140, 0, 720, 720)); artImg(api.image(pick, true), 1100, moon); upper.appendChild(moon); upper.appendChild(div('sk-ground', -240, 610, 2640, 1500)); upper.appendChild(image('img/sk-cats-rim.png', 1236, 430, 248));
        name.style.fontSize = fit.size + 'px'; name.style.lineHeight = '92px'; upper.appendChild(text('sk-cap', 150, 166, 0, 'Tonight’s pick')); upper.appendChild(name); upper.appendChild(text('mp-fact', 150, 314, 980, T.facts(pick))); upper.appendChild(text('mp-desc', 150, 364, 880, T.lines(pick.Overview, 27, 860, 3)));
        [['Play', function () { c.quickPlay(pick); }, 'sk:play'], ['More info', function () { c.openItem(pick); }, 'sk:info']].forEach(function (b, n) { var el = c.focusable(h('button', 'mp-act', b[0])); el.onclick = b[1]; el.setAttribute('data-key', b[2]); el.addEventListener('focus', function () { lit(0); p.row = 0; p.btn = n; }); buttons.push(el); bar.appendChild(el); });
        upper.appendChild(bar); rows.push({ view: 'upper', enter: function () { buttons[p.btn || 0].focus(); return true; }, side: function (dir) { var i = buttons.indexOf(document.activeElement); return dir === 39 ? buttons[i + 1] || true : buttons[i - 1] || 'rail'; } });
      } else { upper.appendChild(div('sk-ground', -240, 610, 2640, 1500)); upper.appendChild(image('img/sk-cats-rim.png', 1236, 430, 248)); }
      upper.appendChild(hello); upper.appendChild(now);
      function rowOf(view, into, label, o, y) {
        var tag = text('mp-label', 150, y, 0, label), at = rows.length; o.at = p.at[o.key] || 0; into.appendChild(tag);
        var l = line(o, function (k) { p.row = at; p.at[o.key] = k; lit(at); }); into.appendChild(l.el);
        rows.push({ view: view, label: tag, enter: l.select, side: l.side, node: l.node });
      }
      var main = -1;
      if (start.length) {
        main = rows.length;
        rowOf('upper', upper, keep.length ? 'Continue watching' : 'Start something', { key: 'cw', list: start, top: 746, w: 414, h: 233, pitch: 444, fit: 4, art: 460, url: widePicture, name: titleOf, bar: !!keep.length,
          sub: function (i) { return i.Type === 'Episode' ? place(i) : timeLeft(i) && keep.length ? timeLeft(i) : String(i.ProductionYear || ''); }, open: function (i) { if (keep.length) c.quickPlay(i); else c.openItem(i); } }, 680);
      }
      var upperRows = rows.length;

      /* further down: what is new, and a door to each section */
      function buildLower() {
        if (lower.firstChild) return; lower.appendChild(div('sk-ground', -240, 560, 2640, 1500));
        if (fresh.length) rowOf('lower', lower, 'New on your server', { key: 'new', list: fresh, top: 108, w: 252, h: 378, pitch: 282, fit: 6, art: 300, url: function (i) { return api.image(i); }, name: titleOf, sub: function (i) { return i._note; }, open: c.openItem }, 46);
        if (doorKinds.length) {
          var tag = text('mp-label', 150, 608, 0, 'Go to'), at = rows.length, doors = []; lower.appendChild(tag);
          doorKinds.forEach(function (d, n) {
            var el = c.focusable(h('button', 'sk-card')), under = h('span', 'sk-a under'); el.style.left = 150 + n * 444 + 'px'; el.style.top = '664px'; el.style.width = '414px'; el.style.height = '259px'; el.setAttribute('data-key', 'sk:door:' + d.kind); el.setAttribute('aria-label', d.title);
            el.appendChild(doorPicture(d.kind, doorsArt[n])); under.style.top = '272px'; under.appendChild(h('b', '', d.title)); el.appendChild(under);
            el.onclick = function () { c.go('library', { kind: d.kind }); }; el.addEventListener('focus', function () { p.row = at; p.at.door = n; lit(at); }); doors.push(el); lower.appendChild(el);
          });
          rows.push({ view: 'lower', label: tag, enter: function () { doors[Math.min(p.at.door || 0, doors.length - 1)].focus(); return true; }, node: function () { return doors[Math.min(p.at.door || 0, doors.length - 1)]; }, side: function (dir) { var i = doors.indexOf(document.activeElement); return dir === 39 ? doors[i + 1] || true : doors[i - 1] || 'rail'; } });
        }
      }
      var doorsArt = d[4], total = upperRows + (fresh.length ? 1 : 0) + (doorKinds.length ? 1 : 0);
      function lit(at) { rows.forEach(function (r, i) { if (r.label) r.label.className = 'mp-label' + (i === at ? ' on' : ''); }); }
      function show(view) {
        if (shown === view) return; shown = view; if (view === 'lower') buildLower();
        upper.style.display = view === 'upper' ? '' : 'none'; lower.style.display = view === 'lower' ? '' : 'none';
      }
      function enter(at) { show(at < upperRows ? 'upper' : 'lower'); return rows[at].enter(); }
      page.appendChild(upper); page.appendChild(lower);
      page.move = function (from, dir) {
        var at = p.row || 0; if (dir === 37 || dir === 39) return rows[at].side(dir);
        if (dir === 40) return at + 1 < total ? enter(at + 1) : true;
        return at > 0 ? enter(at - 1) : true;
      };
      // Back from further down returns to what you were watching before it leaves the app.
      page.back = function () { if (shown !== 'lower' || main < 0) return false; enter(main); return true; };
      if (p.row === undefined || p.row >= total) p.row = main >= 0 ? main : 0;
      show(p.row < upperRows ? 'upper' : 'lower'); lit(p.row);
      var first = p.row < upperRows ? (rows[p.row].node ? rows[p.row].node() : buttons[p.btn || 0]) : rows[p.row].node();
      return { page: page, focus: first };
    });
  }

  /* ── Settings ── groups: [{ name, rows: [{ title, help, options, get, set }|{ title, help, value, open }] }] or { name, looks: [{ title, get, set, options: [[value, label, picture]] }] } */
  function settings(p, groups, preview) {
    var page = newPage('sk-set'), side = [], panel = h('div', 'sk-panel'), help = text('sk-help', 650, 990, 1150, ''), title = text('mp-name', 150, 50, 480, 'SETTINGS'), shown = -1, items = [], grid = null, words = null;
    sky(page); page.appendChild(div('sk-halo faint', 132, 588, 436, 436)); page.appendChild(div('sk-moon plain', 170, 626, 360, 360)); page.appendChild(div('sk-ground', -500, 862, 1800, 900)); page.appendChild(image('img/sk-cats.png', 228, 686, 250));
    title.style.fontSize = '54px'; title.style.lineHeight = '70px'; page.appendChild(title); page.appendChild(panel); page.appendChild(help);
    groups.forEach(function (g, n) {
      var b = c.focusable(h('button', 'sk-grp', g.name)); b.style.top = 148 + n * 78 + 'px'; b.setAttribute('data-key', 'set:' + n); b.onclick = function () { inside(); };
      b.addEventListener('focus', function () { p.group = n; p.at = -1; show(n); help.textContent = g.help || ''; }); side.push(b); page.appendChild(b);
    });
    function mark() { side.forEach(function (b, n) { b.classList.toggle('cur', n === shown); }); }
    function paint() { if (words && preview) preview(words); }
    function show(n) {
      mark(); if (n === shown) return; shown = n; mark(); panel.textContent = ''; items = []; grid = null; words = null; var g = groups[n], top = 158;
      if (g.looks) { looks(g); return; }
      if (g.preview) { top = 420; var box = div('sk-prev', 620, 84, 1180, 300); g.preview(box); words = h('div', 'subtitle'); box.appendChild(words); panel.appendChild(box); paint(); }
      g.rows.forEach(function (r, k) {
        var b = c.focusable(h('button', 'sk-opt')), v = h('em', '', label(r)); b.style.top = top + k * 84 + 'px'; b.setAttribute('data-key', 'set:' + n + ':' + k); b.appendChild(h('span', '', r.title)); b.appendChild(v); b._row = r; b._v = v;
        b.onclick = function () { if (r.options) step(b, 1); else if (r.open) r.open(); };
        b.addEventListener('focus', function () { p.group = n; p.at = k; help.textContent = r.help || ''; arrows(b, true); }); b.addEventListener('blur', function () { arrows(b, false); }); items.push(b); panel.appendChild(b);
      });
    }
    function label(r) { return r.options ? r.options.filter(function (o) { return o[0] === r.get(); }).map(function (o) { return o[1]; })[0] || r.options[0][1] : r.value || ''; }
    function spot(r) { var at = 0; r.options.forEach(function (o, k) { if (o[0] === r.get()) at = k; }); return at; }
    function arrows(b, on) { b._v.textContent = on && b._row.options ? '‹  ' + label(b._row) + '  ›' : label(b._row); }
    function step(b, by) { var r = b._row, n = r.options.length; r.set(r.options[(spot(r) + by + n) % n][0]); arrows(b, b === document.activeElement); paint(); }
    function looks(g) {
      grid = g.looks.map(function (l, k) {
        var y = 44 + k * 188, tag = text('mp-label', 620, y + 46, 0, l.title), tiles; panel.appendChild(tag);
        tiles = l.options.map(function (o, n) {
          var b = c.focusable(h('button', 'sk-card sk-look')), pic = h('span', 'sk-a pic'), under = h('span', 'sk-a under'), img = h('img'); b.style.left = 800 + n * 290 + 'px'; b.style.top = y + 'px'; b.style.width = '236px'; b.style.height = '133px'; b.setAttribute('data-key', 'set:1:' + l.title + ':' + o[0]); b.setAttribute('aria-label', l.title + ': ' + o[1]);
          img.alt = ''; img.src = o[2]; img.onerror = function () { img.style.visibility = 'hidden'; }; pic.appendChild(img); under.style.top = '141px'; b.appendChild(pic); b.appendChild(under); b._under = under; b._name = o[1];
          b.onclick = function () { l.set(o[0]); ticks(); };
          b.addEventListener('focus', function () { p.at = [k, n]; tag.className = 'mp-label on'; help.textContent = l.get() === o[0] ? o[1] + ' is in use for ' + l.title + '.' : 'Press OK to use ' + o[1] + ' for ' + l.title + '.'; }); b.addEventListener('blur', function () { tag.className = 'mp-label'; });
          panel.appendChild(b); return b;
        });
        function ticks() { tiles.forEach(function (b, n) { var on = l.get() === l.options[n][0]; b.classList.toggle('sel', on); b._under.textContent = b._name + (on ? '  ✓' : ''); }); if (tiles.indexOf(document.activeElement) >= 0) help.textContent = document.activeElement._name + ' is in use for ' + l.title + '.'; }
        ticks(); return tiles;
      });
    }
    function inside() { if (grid) { grid[0][0].focus(); return true; } if (items[0]) items[0].focus(); return true; }
    function out() { side[shown].focus(); return true; }
    page.move = function (from, dir) {
      var i = side.indexOf(from), k, n;
      if (i >= 0) { if (dir === 37) return 'rail'; if (dir === 39) return inside(); return side[i + (dir === 40 ? 1 : -1)] || true; }
      if (grid) {
        for (k = 0; k < grid.length; k++) { n = grid[k].indexOf(from); if (n < 0) continue; if (dir === 37) return grid[k][n - 1] || out(); if (dir === 39) return grid[k][n + 1] || true; var to = grid[k + (dir === 40 ? 1 : -1)]; return to ? to[Math.min(n, to.length - 1)] : true; }
        return true;
      }
      k = items.indexOf(from); if (k < 0) return out();
      if (dir === 38 || dir === 40) return items[k + (dir === 40 ? 1 : -1)] || true;
      if (dir === 39) { if (from._row.options) step(from, 1); return true; }
      if (from._row.options && spot(from._row) > 0) { step(from, -1); return true; } return out();
    };
    page.back = function () { if (side.indexOf(document.activeElement) >= 0 || !page.contains(document.activeElement)) return false; return out(); };
    var keepAt = p.at; show(Math.min(p.group || 0, groups.length - 1)); p.at = keepAt;
    return { page: page, focus: side[shown] };
  }
  return { on: function () { return c.prefs.homeLook !== 'classic'; }, home: home, settings: settings };
};
