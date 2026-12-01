/* Starry & Midnight for Samsung TV: rail, pages, search, player and settings, for Starry, Jellyfin, Emby and Plex servers.
   Written for Chromium 69: no optional chaining, no ??, no flex gap, no :focus-visible. */
(function () {
  'use strict';
  var VERSION = '1.0.0', CINEMETA = 'https://v3-cinemeta.strem.io', KITSU = 'https://anime-kitsu.strem.fun';
  var DEFAULT_SERVER = '', S = window.StarryServers, D = window.StarryDebrid;
  var api = window.StarryServers.create(), app = document.getElementById('app');
  var rail = null, stage = null, epoch = 0, route = null, stack = [], libs = [], lastContent = null, memoryX = null, openDialog = null, restoring = null;
  var queue = [], queueAt = -1, controlsTimer = null, introRange = null, lastItem = null, localIndex = null;
  var prefs = {}; try { prefs = JSON.parse(localStorage.getItem('starry-tv-prefs') || '{}') || {}; } catch (e) { prefs = {}; }
  function savePrefs() { try { localStorage.setItem('starry-tv-prefs', JSON.stringify(prefs)); } catch (e) {} }

  /* ── small helpers ── */
  function h(tag, cls, text) { var el = document.createElement(tag); if (cls) el.className = cls; if (text !== undefined && text !== null) el.textContent = text; return el; }
  function focusable(el) { el.classList.add('f'); el.tabIndex = 0; return el; }
  function clock(seconds) { var v = Math.max(0, Math.floor(seconds || 0)), hr = Math.floor(v / 3600), mn = Math.floor(v % 3600 / 60), sc = v % 60; return (hr ? hr + ':' + (mn < 10 ? '0' : '') : '') + mn + ':' + (sc < 10 ? '0' : '') + sc; }
  function toast(text) { var el = document.getElementById('toast'); el.textContent = text; el.className = 'visible'; clearTimeout(el.timer); el.timer = setTimeout(function () { el.className = ''; }, 4200); }
  function safe(promise, fallback) { return promise.catch(function () { return fallback; }); }
  var ICONS = {
    home: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z', movies: 'M4 4h16v16H4z M8 4v16 M16 4v16 M4 9h4 M4 15h4 M16 9h4 M16 15h4', tv: 'M3 6h18v12H3z M8 21h8',
    anime: 'M12 3l2.2 6.3L21 12l-6.8 2.7L12 21l-2.2-6.3L3 12l6.8-2.7z', music: 'M9 18V5l11-2v13 M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0z M20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
    discover: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M15.5 8.5l-2 5-5 2 2-5z', search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M20 20l-4-4',
    favorites: 'M12 20s-7-4.6-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.4-7 10-7 10z', lock: 'M6 11h12v9H6z M8 11V8a4 4 0 0 1 8 0v3',
    cloud: 'M7 18a4 4 0 0 1-.6-8A6 6 0 0 1 18 9.5 4.3 4.3 0 0 1 17.5 18z',
    settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z M4 12h2 M18 12h2 M12 4v2 M12 18v2 M6.3 6.3l1.4 1.4 M16.3 16.3l1.4 1.4 M6.3 17.7l1.4-1.4 M16.3 7.7l1.4-1.4'
  };
  function svg(name) { var span = h('span'); span.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICONS[name] + '"/></svg>'; return span.firstChild; }
  function playIcon() { var span = h('span'); span.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>'; return span.firstChild; }

  /* ── pictures ── */
  function pictureBox(url, title, cls) {
    var box = h('span', cls || 'poster'); box.appendChild(h('span', 'fallback', title || ''));
    if (url) { var img = h('img'); img.alt = ''; img.onerror = function () { img.style.display = 'none'; }; img.src = url; box.appendChild(img); }
    return box;
  }
  function hasBackdrop(item) { return !!(item.BackdropImageTags && item.BackdropImageTags.length); }
  function isSquare(item) { return item.Type === 'MusicAlbum' || item.Type === 'MusicArtist' || item.Type === 'Audio'; }

  /* ── cards and shelves ── */
  function subtitleOf(item) {
    if (item.Type === 'Episode') return 'S' + (item.ParentIndexNumber || 1) + ' E' + (item.IndexNumber || '?') + ' · ' + item.Name;
    if (item.Type === 'MusicAlbum' || item.Type === 'Audio') return item.AlbumArtist || (item.Artists || []).join(', ') || String(item.ProductionYear || '');
    if (item.Type === 'Series') return [item.ProductionYear, 'Series'].filter(Boolean).join(' · ');
    return item.ProductionYear ? String(item.ProductionYear) : '';
  }
  function card(item, opts) {
    opts = opts || {};
    var el = focusable(h('button', 'card' + (opts.wide ? ' wide' : '') + (opts.rank ? ' rank' : '')));
    el.setAttribute('data-key', (opts.key || 'c') + ':' + item.Id);
    var title = item.Type === 'Episode' ? (item.SeriesName || item.Name) : item.Name;
    if (opts.wide) {
      var thumb = pictureBox(item._backdrop || item._poster || ((item.Type === 'Movie' || item.Type === 'Series') && !hasBackdrop(item) ? api.image(item) : api.landscape(item, 640)), title, 'thumb'); el.appendChild(thumb);
      var pct = item.UserData && item.UserData.PlayedPercentage;
      if (pct > 0 && pct < 100) { var bar = h('span', 'progress'), fill = h('i'); fill.style.width = Math.min(100, pct) + '%'; bar.appendChild(fill); thumb.appendChild(bar); }
      if (opts.badge) thumb.appendChild(h('span', 'badge', opts.badge));
    } else {
      var square = isSquare(item), box = pictureBox(item._poster || api.image(item), title, 'poster'); if (square) box.style.height = '236px'; el.appendChild(box);
      if (opts.rank) el.insertBefore(h('span', 'rank-n', String(opts.rank)), box);
      if (opts.badge) box.appendChild(h('span', 'badge', opts.badge));
    }
    el.appendChild(h('span', 'card-title', title)); el.appendChild(h('span', 'card-sub', subtitleOf(item)));
    el.onclick = function () { openItem(item); };
    return el;
  }
  function shelf(title, nodes, cls) {
    if (!nodes || !nodes.length) return null;
    var section = h('section', 'shelf'); section.appendChild(h('h2', 'shelf-title', title));
    var row = h('div', 'row' + (cls ? ' ' + cls : '')); nodes.forEach(function (node) { row.appendChild(node); }); section.appendChild(row); return section;
  }
  function add(parent, node) { if (node) parent.appendChild(node); return node; }
  function metaLine(item) {
    return [item.ProductionYear, item.OfficialRating, item.CommunityRating ? '★ ' + Number(item.CommunityRating).toFixed(1) : '', item.RunTimeTicks ? Math.round(item.RunTimeTicks / 600000000) + ' min' : '', (item.Genres || []).slice(0, 3).join(' · ')].filter(Boolean).join('   ·   ');
  }

  /* ── routing ── */
  var pages = {};
  function snapshot() { var key = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-key'); return { route: route, scroll: stage ? stage.scrollTop : 0, key: key }; }
  function go(name, params, replace) {
    if (route && !replace) stack.push(snapshot());
    route = { name: name, params: params || {} }; render();
  }
  function railName(r) {
    if (r.name === 'library') return r.params.kind; if (r.name === 'detail' || r.name === 'episodes' || r.name === 'evening') return r.params.rail || ''; return r.name;
  }
  function render() {
    var token = ++epoch, r = route, again = restoring; restoring = null;
    stage.textContent = ''; stage.scrollTop = 0; stage.appendChild(h('div', 'loading', 'Loading…'));
    var active = railName(r); [].forEach.call(rail.querySelectorAll('.rail-btn'), function (b) { b.classList.toggle('active', b.getAttribute('data-nav') === active); });
    Promise.resolve().then(function () { return pages[r.name](r.params, token); }).then(function (built) {
      if (token !== epoch) return;
      stage.textContent = ''; stage.appendChild(built.page); document.body.classList.toggle('mg-paper', built.page.classList.contains('paper')); document.body.classList.toggle('bx-wood', built.page.classList.contains('bx')); document.body.classList.toggle('mp-night', built.page.classList.contains('mp')); document.body.classList.toggle('vy-warm', built.page.classList.contains('vy'));
      var target = null;
      if (again && again.key) target = stage.querySelector('[data-key="' + again.key.replace(/"/g, '\\"') + '"]');
      if (again) stage.scrollTop = again.scroll || 0;
      target = target || built.focus || stage.querySelector('.f');
      if (target) { memoryX = null; target.focus(); }
    }).catch(function (error) {
      if (token !== epoch) return;
      stage.textContent = ''; var box = h('div', 'page page-pad'); box.appendChild(h('h1', 'page-title', 'Something interrupted that.'));
      box.appendChild(h('p', 'page-blurb', error && error.message ? error.message : 'Please try again.'));
      var row = h('div', 'toolbar'); row.appendChild(button('Try again', function () { render(); }, 'primary')); row.appendChild(button('Back', back)); box.appendChild(row);
      if (error && error.status === 401) { api.logout(); openProfiles('Your sign-in expired. Choose who is watching.', false); return; }
      stage.appendChild(box); row.firstChild.focus();
    });
  }
  function back() {
    if (document.getElementById('trailer')) { closeTrailer(); return true; }
    if (openDialog) { closeDialog(); return true; }
    var hall = stage && stage.querySelector('.mp.hall, .mp.sk'); if (hall && hall.back && !document.body.classList.contains('playing') && hall.back()) return true;
    if (document.body.classList.contains('playing')) { stopPlayback(); return true; }
    if (!api.user) { exitDialog(); return true; }
    var previous = stack.pop();
    if (previous) { route = previous.route; restoring = previous; render(); return true; }
    if (route && route.name !== 'home') { route = { name: 'home', params: {} }; render(); return true; }
    exitDialog(); return true;
  }
  function openItem(item) {
    if (item._discover) { go('dxdetail', { tab: item._discover.tab, id: item._discover.id, rail: 'discover' }); return; }
    if (item.Type === 'Season' && item.SeriesId) go('detail', { id: item.SeriesId, season: item.Id, rail: railFor(item) });
    else go('detail', { id: item.Id, rail: railFor(item) });
  }
  function railFor(item) {
    if (item.Type === 'MusicAlbum' || item.Type === 'MusicArtist' || item.Type === 'Audio') return 'music';
    if (item.IsAnime) return 'anime'; return item.Type === 'Movie' ? 'movies' : 'tv';
  }
  function button(text, fn, cls, icon) {
    var el = focusable(h('button', 'btn' + (cls ? ' ' + cls : ''))); if (icon === 'play') el.appendChild(playIcon());
    el.appendChild(document.createTextNode(text)); el.onclick = fn; return el;
  }
  function chip(text, selected, fn, key) { var el = focusable(h('button', 'chip' + (selected ? ' on' : ''), text)); if (key) el.setAttribute('data-key', key); el.onclick = fn; return el; }

  /* ── dialogs ── */
  function showDialog(title, entries, focusIndex) {
    closeDialog(); var wrap = h('div', 'dialog-wrap'), box = h('div', 'dialog'); box.appendChild(h('h2', '', title));
    entries.forEach(function (entry) {
      var b; if (entry.text) b = h('p', 'dlg-text', entry.text);
      else b = button(entry.label, function () { if (entry.keepOpen !== true) closeDialog(); if (entry.fn) entry.fn(b); }, entry.primary ? 'primary' : '');
      box.appendChild(b);
    });
    wrap.appendChild(box); app.appendChild(wrap); openDialog = { wrap: wrap, returnTo: document.activeElement, onclose: null };
    var buttons = box.querySelectorAll('.f'), at = buttons[Math.min(focusIndex || 0, buttons.length - 1)]; if (at) { at.focus(); at.scrollIntoView({ block: 'center' }); } return box;
  }
  function closeDialog() {
    if (!openDialog) return; var d = openDialog; openDialog = null; d.wrap.remove(); if (d.onclose) d.onclose();
    if (d.returnTo && document.body.contains(d.returnTo)) d.returnTo.focus();
  }
  function exitDialog() {
    showDialog('Leave Starry?', [{ label: 'Keep watching' }, { label: 'Exit', fn: function () { try { tizen.application.getCurrentApplication().exit(); } catch (e) { toast('Close this tab to exit.'); } } }]);
  }

  /* ── shell: rail + stage ── */
  function refreshRail() { var at = document.activeElement && document.activeElement.getAttribute('data-key'), old = stage, page = stage.firstChild; buildShell(); stage.appendChild(page); void old; [].forEach.call(rail.querySelectorAll('.rail-btn'), function (b) { b.classList.toggle('active', b.getAttribute('data-nav') === 'settings'); }); var el = at && stage.querySelector('[data-key="' + at + '"]'); if (el) el.focus(); }
  function buildShell() {
    app.textContent = ''; rail = h('nav'); rail.id = 'rail'; stage = h('main'); stage.id = 'stage'; app.appendChild(rail); app.appendChild(stage);
    var top = h('div', 'rail-group'), bottom = h('div', 'rail-group'), brand = h('div', 'rail-brand'), logo = h('img'); logo.src = 'icon.png'; logo.alt = '';
    brand.appendChild(logo); brand.appendChild(h('span', '', 'Starry')); top.appendChild(brand);
    function item(group, name, label, target) {
      var b = focusable(h('button', 'rail-btn')); b.setAttribute('data-nav', name); b.setAttribute('aria-label', label); b.appendChild(svg(name)); b.appendChild(h('span', '', label));
      b.onclick = function () { stack = []; if (!(route && route.name === target.name && railName(route) === name)) go(target.name, target.params); else render(); }; group.appendChild(b);
    }
    var have = function (type) { return libs.some(function (l) { return libType(l) === type; }); };
    item(top, 'home', 'Home', { name: 'home' });
    if (have('movies')) item(top, 'movies', 'Movies', { name: 'library', params: { kind: 'movies' } });
    if (have('tvshows')) item(top, 'tv', 'TV Shows', { name: 'library', params: { kind: 'tv' } });
    if (have('anime')) item(top, 'anime', 'Anime', { name: 'library', params: { kind: 'anime' } });
    if (have('music')) item(top, 'music', 'Music', { name: 'library', params: { kind: 'music' } });
    if (D.on()) { item(top, 'discover', 'Discover', { name: 'discover', params: {} }); if (Object.keys(D.accounts()).length) item(top, 'cloud', 'My cloud', { name: 'cloud', params: {} }); }
    item(top, 'favorites', 'My List', { name: 'favorites' });
    var who = api.profile() || { name: api.user ? api.user.Name : '' }, whoBtn = focusable(h('button', 'rail-btn')); whoBtn.setAttribute('aria-label', 'Switch profile');
    whoBtn.appendChild(pfAvatar(who, 'rail-avatar')); whoBtn.appendChild(h('span', '', who.name || 'Profile')); whoBtn.onclick = function () { openProfiles('', false); }; bottom.appendChild(whoBtn);
    item(bottom, 'search', 'Search', { name: 'search' }); item(bottom, 'settings', 'Settings', { name: 'settings' });
    rail.appendChild(top); rail.appendChild(bottom);
  }
  function libType(view) { return view.StarryLibraryType || view.CollectionType || ''; }

  /* ── Each profile's own watch history ── */
  function withProgress(item, p) {
    var was = item.UserData || {}, pos = p ? p.positionTicks || 0 : 0, run = (p && p.runTimeTicks) || item.RunTimeTicks || 0;
    item.UserData = { IsFavorite: !!was.IsFavorite, Played: !!(p && p.played), PlaybackPositionTicks: pos, PlayedPercentage: run && pos ? Math.min(100, pos / run * 100) : 0 };
    return item;
  }
  function applyScope(item) {
    var id = api.keyOf(item); if (!id || api.viewer() === 'default') return item;
    return api.progressFor(id.show).then(function (map) { return withProgress(item, map[id.key]); }).catch(function () { return item; });
  }
  function scopedEpisodes(seriesId, eps) {
    if (api.viewer() === 'default') return eps;
    return api.progressFor(seriesId).then(function (map) {
      eps.forEach(function (e) { withProgress(e, map[seriesId + ':' + (e.ParentIndexNumber != null ? e.ParentIndexNumber : 1) + ':' + e.IndexNumber]); }); return eps;
    }).catch(function () { return eps; });
  }
  /* Titles to carry on with: this profile's, from its history. (The account's own history is used only with no profile.) */
  function continueRow() {
    if (api.viewer() === 'default') return Promise.all([safe(api.resume().then(function (d) { return (d && d.Items) || []; }), []), safe(api.nextUp(), [])]).then(function (d) { return d[0].concat(d[1]); });
    return api.history().then(function (entries) {
      return Promise.all(entries.slice(0, 14).map(function (e) {
        if (e.source === 'stremio') {
          var s = e.stremio || {}, tab = /^kitsu:/.test(e.id) ? 'anime' : (e.kind === 'Series' || s.type === 'series' ? 'series' : 'movie');
          if (e.kind === 'Movie') {
            return api.progressFor('movie:' + e.id).then(function (map) {
              var q = map.movie; if (!q || q.played || !(q.positionTicks > 0)) return null;
              return withProgress({ Id: 'dx:' + e.id, Name: e.name || s.name || 'Untitled', Type: 'Movie', ProductionYear: e.year || s.year || null, RunTimeTicks: q.runTimeTicks || 0, _poster: s.poster || e.poster || '', _backdrop: s.background || s.poster || e.poster || '', _discover: { id: e.id, tab: tab } }, q);
            }).catch(function () { return null; });
          }
          if (e.kind !== 'Series') return Promise.resolve(null);
          return api.progressFor(e.id).then(function (map) {
            var bestKey = '', bestAt = 0;
            Object.keys(map || {}).forEach(function (k) { var r = map[k]; if (r && (r.updatedAt || 0) > bestAt) { bestAt = r.updatedAt || 0; bestKey = k; } });
            if (!bestKey) return null;
            var q = map[bestKey], parts = bestKey.split(':'), epNum = parseInt(parts[parts.length - 1], 10) || 1, seasonNum = parseInt(parts[parts.length - 2], 10) || 1;
            if (!q || (!q.played && !(q.positionTicks > 0))) return null;
            var targetEp = q.played ? epNum + 1 : epNum;
            return withProgress({
              Id: 'dx:' + e.id, SeriesId: 'dx:' + e.id, SeriesName: e.name || s.name || 'Untitled', Name: q.played ? 'Next episode' : 'Episode ' + targetEp,
              Type: 'Episode', ParentIndexNumber: seasonNum, IndexNumber: targetEp, RunTimeTicks: q.runTimeTicks || 0,
              _poster: s.poster || e.poster || '', _backdrop: s.background || s.poster || e.poster || '', _discover: { id: e.id, tab: tab }
            }, q.played ? { positionTicks: 0, runTimeTicks: q.runTimeTicks || 0, played: false } : q);
          }).catch(function () { return null; });
        }
        if (e.kind === 'Movie') return Promise.all([api.item(e.id), api.progressFor('movie:' + e.id)]).then(function (r) { var q = r[1].movie; return !q || q.played || !(q.positionTicks > 0) ? null : withProgress(r[0], q); }).catch(function () { return null; });
        if (e.kind !== 'Series') return Promise.resolve(null);
        return Promise.all([api.continueShow(e.id), api.progressFor(e.id)]).then(function (r) {
          var c = r[0]; if (!c || !c.item || (c.state !== 'resume' && c.state !== 'next')) return null; return withProgress(c.item, c.episode && c.episode.key ? r[1][c.episode.key] : null);
        }).catch(function () { return null; });
      })).then(function (list) { return list.filter(Boolean); });
    });
  }
  /* The episode to play for a show: where this profile left off. */
  function nextFor(series) {
    if (api.viewer() === 'default') return safe(api.nextUp(series.Id), []).then(function (l) { return l[0] || null; });
    return Promise.all([safe(api.continueShow(series.Id), null), safe(api.progressFor(series.Id), {})]).then(function (r) {
      var c = r[0]; if (!c || !c.item) return null; return withProgress(c.item, c.episode && c.episode.key ? r[1][c.episode.key] : null);
    });
  }
  function markWatched(item, on) {
    if (api.viewer() === 'default') return api.watched(item, on);
    var id = api.keyOf(item); return id ? api.saveProgress(id.show, id.key, 0, (item.RunTimeTicks || 0) / 10000000, on) : Promise.resolve();
  }

  /* ── Home ── */
  /* The Night sky look (sky.js), or the ordinary page. An empty library always gets the ordinary page. */
  var vinyl = null, MUSIC_LOOKS = { vinyl: 'Record player', classic: 'Classic' };
  var night = null, HOME_LOOKS = { sky: 'Night sky', classic: 'Classic' };
  pages.home = function (p, token) {
    if (!night || !night.on()) return classicHome(p, token);
    return night.home(p, token).then(function (built) { return built || (token === epoch ? classicHome(p, token) : null); });
  };
  function sections() {
    return ['movies', 'tv', 'anime', 'music'].map(function (k) { var kind = KINDS[k], mine = libs.filter(function (l) { return libType(l) === kind.lib; }); return mine.length ? { kind: k, title: kind.title, types: kind.types, parent: mine.length === 1 ? mine[0].Id : '' } : null; }).filter(Boolean);
  }
  function classicHome(p, token) {
    return Promise.all([
      safe(continueRow(), []), Promise.resolve([]), safe(api.popular(), []),
      safe(api.list({ IncludeItemTypes: 'Movie,Series', SortBy: 'DateCreated', SortOrder: 'Descending', Limit: 20 }), []),
      safe(api.list({ IncludeItemTypes: 'Movie,Series', SortBy: 'CommunityRating', SortOrder: 'Descending', MinCommunityRating: 7, Limit: 20 }), []),
      safe(api.homeGenres(3), [])
    ]).then(function (d) {
      var resume = d[0], nextUp = d[1], popular = d[2], recent = d[3], top = d[4], genres = d[5] || [];
      var seen = {}; var keep = resume.concat(nextUp).filter(function (i) { var k = i.SeriesId || i.Id; if (seen[k]) return false; seen[k] = 1; return true; }).slice(0, 14);
      return Promise.all(genres.map(function (g) { return safe(api.list({ IncludeItemTypes: 'Movie,Series', Genres: g.Name, SortBy: 'Random', Limit: 20 }), []); })).then(function (genreRows) {
        if (token !== epoch) return null;
        var page = h('div', 'page'), picks = [], used = {};
        popular.slice(0, 2).concat(top.slice(0, 2), recent.slice(0, 3)).forEach(function (i) { if (!used[i.Id] && picks.length < 5) { used[i.Id] = 1; picks.push(i); } });
        var bb = billboard(picks, keep[0]); page.appendChild(bb.node);
        if (keep.length) add(page, shelf('Continue watching', keep.map(function (i) { return card(i, { wide: true, key: 'cw' }); })));
        else if (api.viewer() !== 'default' && picks.length) { var cw = h('section', 'shelf'); cw.appendChild(h('h2', 'shelf-title', 'Continue watching')); cw.appendChild(h('p', 'empty-note', 'Nothing yet. What you start watching shows up here.')); page.appendChild(cw); }
        add(page, shelf('Popular in your home', popular.map(function (i, n) { return card(i, { rank: n + 1, key: 'pop' }); }), 'ranks'));
        add(page, shelf('Recently added', recent.map(function (i) { return card(i, { key: 'ra' }); })));
        add(page, shelf('Top rated', top.map(function (i) { return card(i, { key: 'tr' }); })));
        genreRows.forEach(function (items, n) { add(page, shelf(genres[n].Name, items.map(function (i) { return card(i, { key: 'g' + n }); }))); });
        if (!picks.length && !keep.length) page.appendChild(emptyBlock('Your library is ready for its first title', 'Add folders in Starry on your PC, then scan them. New titles show up here.'));
        return { page: page, focus: bb.play || page.querySelector('.f') };
      });
    });
  }
  function emptyBlock(title, text) { var box = h('div', 'page-pad'); box.appendChild(h('h1', 'page-title', title)); box.appendChild(h('p', 'page-blurb', text)); return box; }
  function billboard(picks, resumeItem, kicker) {
    var withArt = picks.filter(hasBackdrop); if (withArt.length) picks = withArt;
    var node = h('section', 'bb'), art = h('img', 'bb-art'), body = h('div', 'bb-body'), dots = h('div', 'bb-dots'), playBtn = null, current = 0;
    node.appendChild(art); node.appendChild(body); node.appendChild(dots);
    function show(index) {
      current = index; var item = picks[index]; if (!item) return; var hadFocus = body.contains(document.activeElement);
      art.onerror = function () { art.style.visibility = 'hidden'; }; art.style.visibility = 'visible'; art.src = api.image(item, !(item.Type === 'Movie' || item.Type === 'Series') || hasBackdrop(item));
      body.textContent = ''; body.appendChild(h('div', 'bb-kicker', kicker || (item.Type === 'Movie' ? 'Movie' : 'Series')));
      body.appendChild(h('h1', 'bb-title', item.Name)); body.appendChild(h('div', 'bb-meta', metaLine(item)));
      if (item.Overview) body.appendChild(h('p', 'bb-over', item.Overview));
      var actions = h('div', 'bb-actions'); playBtn = button(resumeSeconds(item) > 5 ? 'Resume' : 'Play', function () { quickPlay(item); }, 'primary', 'play'); actions.appendChild(playBtn);
      actions.appendChild(button('More info', function () { openItem(item); })); body.appendChild(actions); addTrailerButton(actions, item, function () { return current === index; });
      [].forEach.call(dots.children, function (d, n) { d.classList.toggle('on', n === index); });
      result.play = playBtn; if (hadFocus) playBtn.focus();
      liveHero(node, trailerSourcesFor(item));
    }
    var result = { node: node, play: null };
    picks.forEach(function (item, n) { dots.appendChild(h('i', 'bb-dot' + (n === 0 ? ' on' : ''))); });
    if (picks.length) show(0); else node.style.height = '120px';
    // The featured title changes every 12 seconds while you are looking at the top of Home.
    if (picks.length > 1) {
      var timer = setInterval(function () {
        if (!document.body.contains(node)) { clearInterval(timer); return; }
        if (document.body.classList.contains('playing') || openDialog || (stage && stage.scrollTop > 40)) return;
        if (live.host === node && live.box) return;                 // its trailer is starting or playing: let it finish
        show((current + 1) % picks.length);
      }, 12000);
    }
    return result;
  }
  function quickPlay(item) {
    if (item._discover) { openItem(item); return; }
    if (item.Type === 'Movie' || item.Type === 'Episode') { playItem(item, resumeSeconds(item)); return; }
    nextFor(item).then(function (next) { if (next) playItem(next, resumeSeconds(next)); else openItem(item); }).catch(function () { openItem(item); });
  }
  function resumeSeconds(item) { var t = item.UserData && item.UserData.PlaybackPositionTicks; return t ? t / 10000000 : 0; }

  /* ── Libraries: Movies, TV, Anime, Music ── */
  var KINDS = { movies: { title: 'Movies', types: 'Movie', lib: 'movies' }, tv: { title: 'TV Shows', types: 'Series', lib: 'tvshows' }, anime: { title: 'Anime', types: 'Series', lib: 'anime' }, music: { title: 'Music', types: 'MusicAlbum', lib: 'music' } };
  function plainLibrary(p, token) {
    var kind = KINDS[p.kind], parents = libs.filter(function (l) { return libType(l) === kind.lib; }), parent = parents.length === 1 ? parents[0].Id : '';
    var base = { IncludeItemTypes: kind.types }; if (parent) base.ParentId = parent;
    function q(extra) { var o = {}; Object.keys(base).forEach(function (k) { o[k] = base[k]; }); Object.keys(extra).forEach(function (k) { o[k] = extra[k]; }); return o; }
    return Promise.all([
      safe(api.list(q({ SortBy: 'DateCreated', SortOrder: 'Descending', Limit: 20 })), []),
      safe(api.list(q({ SortBy: 'SortName', Limit: 2000, Fields: 'Genres,UserData,CommunityRating,ProductionYear,IsAnime' })), [])
    ]).then(function (d) {
      if (token !== epoch) return null;
      var recent = d[0], all = d[1], page = h('div', 'page'), head = h('div', 'page-pad'), wrap = h('div', 'page-head');
      wrap.appendChild(h('h1', 'page-title', kind.title)); wrap.appendChild(h('p', 'page-blurb', all.length + (all.length === 1 ? ' title' : ' titles') + ' on your server')); head.appendChild(wrap);
      head.style.paddingBottom = '0'; page.appendChild(head);
      add(page, shelf(p.kind === 'music' ? 'Recently added albums' : 'Recently added', recent.map(function (i) { return card(i, { key: 'ra' }); })));
      if (p.kind !== 'music') {
        var rated = all.filter(function (i) { return i.CommunityRating; }).sort(function (a, b) { return b.CommunityRating - a.CommunityRating; }).slice(0, 20);
        add(page, shelf('Top rated', rated.map(function (i) { return card(i, { key: 'tr' }); })));
        var counts = {}; all.forEach(function (i) { (i.Genres || []).forEach(function (g) { counts[g] = (counts[g] || 0) + 1; }); });
        Object.keys(counts).filter(function (g) { return counts[g] >= 4; }).sort(function (a, b) { return counts[b] - counts[a]; }).slice(0, 6).forEach(function (g, n) {
          var items = all.filter(function (i) { return (i.Genres || []).indexOf(g) >= 0; }).sort(function (a, b) { return (b.CommunityRating || 0) - (a.CommunityRating || 0); }).slice(0, 20);
          add(page, shelf(g, items.map(function (i) { return card(i, { key: 'g' + n }); })));
        });
      }
      add(page, allGrid(kind.title, all));
      if (!all.length) page.appendChild(emptyBlock('Nothing here yet', 'Add a ' + kind.title + ' folder in Starry on your PC and scan it.'));
      return { page: page, focus: page.querySelector('.f') };
    });
  };
  /* Movies, TV and Anime each work like a streaming service of their own: tabs, a featured banner, Top 10 and rows,
     all worked out on the TV from what the server already sends. */
  var FRANCHISES = [
    ['James Bond 007', /^(dr\.? no|from russia with love|goldfinger|thunderball|you only live twice|on her majesty|diamonds are forever|live and let die|the man with the golden gun|the spy who loved me|moonraker|for your eyes only|octopussy|a view to a kill|the living daylights|licence to kill|goldeneye|tomorrow never dies|the world is not enough|die another day|casino royale|quantum of solace|skyfall|spectre|no time to die)\b/i],
    ['Spider-Man', /spider-man/i], ['Star Wars', /^star wars/i], ['Batman', /batman|dark knight/i], ['Scream', /^scream\b/i],
    ['Fast & Furious', /fast (&|and the) furious|^2 fast 2|^fast five\b|^furious 7\b|^f9\b|^fast x\b/i], ['Harry Potter', /^harry potter/i], ['Resident Evil', /^resident evil/i], ['Futurama', /^futurama/i], ['Scary Movie', /^scary movie/i], ['Jumanji', /^jumanji/i],
    ['A Quiet Place', /^a quiet place/i], ['Cloverfield', /cloverfield/i], ['Kingsman', /^kingsman|^the king.s man$/i], ['Marvel', /^(iron man|the avengers|avengers:|thor\b|guardians of the galaxy|captain america|captain marvel|deadpool|thunderbolts|ant-man|black panther|black widow|doctor strange|eternals|shang-chi|x-men)/i],
    ['Jurassic Park', /jurassic (park|world)/i], ['The Lord of the Rings', /lord of the rings|^the hobbit/i], ['Mission: Impossible', /^mission:? impossible/i], ['Pirates of the Caribbean', /^pirates of the caribbean/i], ['The Hunger Games', /hunger games/i], ['Transformers', /^transformers|^bumblebee$/i],
    ['John Wick', /^john wick/i], ['The Matrix', /^the matrix/i], ['Toy Story', /^toy story/i], ['Shrek', /^shrek|^puss in boots/i], ['Ice Age', /^ice age/i], ['Despicable Me', /^despicable me|^minions/i], ['How to Train Your Dragon', /^how to train your dragon/i], ['Alien', /^aliens?\b|^prometheus$/i],
    ['Terminator', /terminator/i], ['Rocky and Creed', /^rocky\b|^creed\b/i], ['Die Hard', /die hard/i], ['The Conjuring', /^the conjuring|^annabelle|^the nun\b/i], ['Saw', /^saw( |$)|^jigsaw$|^spiral: from/i], ['Final Destination', /final destination/i], ['Planet of the Apes', /planet of the apes/i], ['Pokémon', /^pok[eé]mon/i]
  ];
  var SECTION_TABS = {
    movies: [['foryou', 'For you'], ['all', 'All movies'], ['collections', 'Collections'], ['genres', 'Genres'], ['unwatched', 'Not watched']],
    tv: [['foryou', 'For you'], ['all', 'All shows'], ['new', 'New episodes'], ['genres', 'Genres'], ['unwatched', 'Not watched']],
    anime: [['foryou', 'For you'], ['all', 'All anime'], ['new', 'New episodes'], ['genres', 'Genres'], ['unwatched', 'Not watched']]
  };
  var SORTS = { name: 'A–Z', rating: 'Top rated', added: 'Newest' };
  var ANIME_AUDIO = { auto: 'As encoded', sub: 'SUB', dub: 'DUB' };
  function byRating(a, b) { return (b.CommunityRating || 0) - (a.CommunityRating || 0); }
  var addedOrder = {};
  function byAdded(a, b) { var x = addedOrder[a.Id], y = addedOrder[b.Id]; return (x === undefined ? 1e9 : x) - (y === undefined ? 1e9 : y); }
  function yearBadge(item) { return item.ProductionYear === new Date().getFullYear() ? String(item.ProductionYear) : ''; }
  function collectionsOf(all) {
    return FRANCHISES.map(function (f) { return { name: f[0], items: all.filter(function (i) { return f[1].test(i.Name || ''); }).sort(function (a, b) { return (a.ProductionYear || 0) - (b.ProductionYear || 0); }) }; }).filter(function (c) { return c.items.length >= 3; });
  }
  function genresOf(all) {
    var counts = {}; all.forEach(function (i) { (i.Genres || []).forEach(function (g) { counts[g] = (counts[g] || 0) + 1; }); });
    return Object.keys(counts).filter(function (g) { return counts[g] >= 3; }).sort(function (a, b) { return counts[b] - counts[a]; }).map(function (g) { return { name: g, count: counts[g] }; });
  }
  // What this profile has already started: its own history, or the account's watched marks when no profile is chosen.
  function startedTest() {
    if (api.viewer() === 'default') return Promise.resolve(function (i) { return !!(i.UserData && i.UserData.Played); });
    return safe(api.history(), []).then(function (entries) { var seen = {}; entries.forEach(function (e) { seen[e.id] = 1; }); return function (i) { return !!seen[i.Id]; }; });
  }
  function tile(name, sub, item, fn, key) {
    var el = focusable(h('button', 'tile')); el.setAttribute('data-key', key); if (item) el.appendChild(pictureBox(api.landscape(item, 640), '', 'thumb'));
    var label = h('span', 'tile-label'); label.appendChild(h('b', '', name)); label.appendChild(h('small', '', sub)); el.appendChild(label); el.onclick = fn; return el;
  }
  /* The Manga look (manga.js): Anime Home and All anime as comic pages. Genres and New episodes keep the ordinary pages. */
  var manga = null, MANGA_LOOKS = { ink: 'Manga · Ink', paper: 'Manga · Paper', classic: 'Classic' };
  function mangaSection(p, tab, d, oneFolder) {
    var all = d[0], started = d[3], ids = {}, seen = {}; all.forEach(function (i) { ids[i.Id] = 1; });
    function once(list) { var got = {}; return list.filter(function (i) { var k = i.SeriesId || i.Id; if (got[k]) return false; got[k] = 1; return true; }); }
    function open(over) { var next = { kind: 'anime', tab: tab, sort: p.sort, genre: p.genre }; Object.keys(over).forEach(function (k) { next[k] = over[k]; }); return next; }
    if (tab === 'foryou') return manga.home({ all: all, started: started, watching: once(d[1].filter(function (i) { return ids[i.SeriesId || i.Id]; })), newest: once(d[2].filter(function (e) { return e.SeriesId && (oneFolder || ids[e.SeriesId]); })) }, function (to) { go('library', { kind: 'anime', tab: to }); });
    var sort = p.sort || 'name', list = tab === 'unwatched' ? all.filter(function (i) { return !started(i); }) : all.slice();
    if (p.genre) list = list.filter(function (i) { return (i.Genres || []).indexOf(p.genre) >= 0; });
    if (sort === 'rating') list.sort(byRating); else if (sort === 'added') list.sort(byAdded);
    function swap(over) { return function () { var next = open(over); next.page = 0; route = { name: 'library', params: next }; restoring = { key: over.key, scroll: 0 }; render(); }; }
    var order = ['name', 'rating', 'added'], chips = [
      chip('Sort: ' + SORTS[sort], false, swap({ sort: order[(order.indexOf(sort) + 1) % 3], key: 'sort' }), 'sort'),
      chip('Not watched', tab === 'unwatched', swap({ tab: tab === 'unwatched' ? 'all' : 'unwatched', key: 'unwatched' }), 'unwatched'),
      chip('New episodes', false, function () { go('library', { kind: 'anime', tab: 'new' }); }, 'tonew')];
    chips.push(p.genre ? chip('Clear ' + p.genre, true, swap({ genre: '', key: 'sort' }), 'clear-genre') : chip('Genres', false, function () { go('library', { kind: 'anime', tab: 'genres' }); }, 'togenres'));
    return manga.library(list, (p.genre ? p.genre : tab === 'unwatched' ? 'Not watched' : 'All anime') + (list.length ? '' : ' · nothing here'), chips, p);
  }
  pages.episodes = function (p, token) { return manga.episodes(p, token); };
  /* The Box sets look (boxsets.js): TV Shows as cases on shelves. Genres and New episodes keep the ordinary pages. */
  var boxes = null, TV_LOOKS = { boxes: 'Box sets', classic: 'Classic' };
  function boxSection(p, tab, d, oneFolder) {
    var all = d[0], started = d[3], ids = {}; all.forEach(function (i) { ids[i.Id] = 1; });
    function once(list) { var got = {}; return list.filter(function (i) { var k = i.SeriesId || i.Id; if (got[k]) return false; got[k] = 1; return true; }); }
    if (tab === 'foryou') return boxes.home({ all: all, started: started, watching: once(d[1].filter(function (i) { return ids[i.SeriesId]; })), newest: once(d[2].filter(function (e) { return e.SeriesId && (oneFolder || ids[e.SeriesId]); })) }, function (to) { go('library', { kind: 'tv', tab: to }); }, p);
    var sort = p.sort || 'name', order = ['name', 'rating', 'added'], list = tab === 'unwatched' ? all.filter(function (i) { return !started(i); }) : all.slice();
    if (p.genre) list = list.filter(function (i) { return (i.Genres || []).indexOf(p.genre) >= 0; });
    if (sort === 'rating') list.sort(byRating); else if (sort === 'added') list.sort(byAdded);
    function swap(over, key) { return function () { var next = { kind: 'tv', tab: tab, sort: p.sort, genre: p.genre }; Object.keys(over).forEach(function (k) { next[k] = over[k]; }); route = { name: 'library', params: next }; restoring = { key: key, scroll: 0 }; render(); }; }
    var buttons = [boxes.slab('Sort: ' + SORTS[sort], swap({ sort: order[(order.indexOf(sort) + 1) % 3] }, 'bxb:sort'), false, 'bxb:sort'), boxes.slab(tab === 'unwatched' ? '✓ Not watched' : 'Not watched', swap({ tab: tab === 'unwatched' ? 'all' : 'unwatched' }, 'bxb:un'), false, 'bxb:un')];
    buttons.push(p.genre ? boxes.slab('Clear ' + p.genre, swap({ genre: '' }, 'bxb:sort'), false, 'bxb:clear') : boxes.slab('Genres', function () { go('library', { kind: 'tv', tab: 'genres' }); }, false, 'bxb:genres'));
    return boxes.library(list, sort, buttons, p);
  }
  pages.evening = function (p, token) { return boxes.evening(p, token); };
  /* The Quiet lobby look (palace.js): large posters under the film in focus, and Collections as wide pictures. Genres keeps the ordinary page. */
  var palace = null, MOVIE_LOOKS = { palace: 'Quiet lobby', classic: 'Classic' };
  function palaceSection(p, tab, d) {
    var all = d[0], started = d[3], ids = {}, once = {}; all.forEach(function (i) { ids[i.Id] = 1; });
    function to(tab2) { go('library', { kind: 'movies', tab: tab2 }); }
    if (tab === 'foryou') return palace.home({ all: all, started: started, watching: d[1].filter(function (i) { if (!ids[i.Id] || once[i.Id]) return false; once[i.Id] = 1; return true; }) }, to, p);
    if (tab === 'collections') {
      var sets = collectionsOf(all), one = p.set && sets.filter(function (s) { return s.name === p.set; })[0];
      return one ? palace.collection(one, p, started) : palace.street(sets, function (name) { go('library', { kind: 'movies', tab: 'collections', set: name }); }, p);
    }
    var sort = p.sort || 'name', order = ['name', 'rating', 'added'], list = tab === 'unwatched' ? all.filter(function (i) { return !started(i); }) : all.slice();
    if (p.genre) list = list.filter(function (i) { return (i.Genres || []).indexOf(p.genre) >= 0; });
    if (sort === 'rating') list.sort(byRating); else if (sort === 'added') list.sort(byAdded);
    function swap(over, key) { return function () { var next = { kind: 'movies', tab: tab, sort: p.sort, genre: p.genre }; Object.keys(over).forEach(function (k) { next[k] = over[k]; }); route = { name: 'library', params: next }; restoring = { key: key, scroll: 0 }; render(); }; }
    var links = [palace.button('Sort: ' + SORTS[sort], swap({ sort: order[(order.indexOf(sort) + 1) % 3] }, 'mpb:sort'), 'mpb:sort'), palace.button(tab === 'unwatched' ? '✓ Not seen' : 'Not seen', swap({ tab: tab === 'unwatched' ? 'all' : 'unwatched' }, 'mpb:un'), 'mpb:un')];
    links.push(p.genre ? palace.button('✕ ' + p.genre, swap({ genre: '' }, 'mpb:sort'), 'mpb:clear') : palace.button('Genres', function () { to('genres'); }, 'mpb:genres'));
    return palace.library(list, sort, links, p, started);
  }
  pages.library = function (p, token) {
    if (p.kind === 'music') return vinyl && vinyl.on() ? vinyl.pages(p, token).then(function (built) { return built || (token === epoch ? plainLibrary(p, token) : null); }) : plainLibrary(p, token);
    var kind = KINDS[p.kind], parents = libs.filter(function (l) { return libType(l) === kind.lib; }), tab = p.tab || 'foryou', base = { IncludeItemTypes: kind.types, SortBy: 'SortName', Limit: 3000, Fields: 'Overview,Genres,UserData,ProviderIds,CommunityRating,OfficialRating,RunTimeTicks,ProductionYear,IsAnime,DateCreated' };
    if (parents.length === 1) base.ParentId = parents[0].Id;
    var wantsEpisodes = p.kind !== 'movies' && (tab === 'foryou' || tab === 'new'), episodes = { IncludeItemTypes: 'Episode', SortBy: 'DateCreated', SortOrder: 'Descending', Limit: 120, Fields: 'Overview,UserData,RunTimeTicks,DateCreated' };
    if (parents.length === 1) episodes.ParentId = parents[0].Id;
    var newest = { IncludeItemTypes: kind.types, SortBy: 'DateCreated', SortOrder: 'Descending', Limit: 3000, Fields: 'ProductionYear' }; if (base.ParentId) newest.ParentId = base.ParentId;
    return Promise.all([safe(api.list(base), []), tab === 'foryou' ? safe(continueRow(), []) : [], wantsEpisodes ? safe(api.list(episodes), []) : [], startedTest(), safe(api.list(newest), [])]).then(function (d) {
      if (token !== epoch) return null;
      addedOrder = {}; d[4].forEach(function (i, n) { addedOrder[i.Id] = n; });
      if (p.kind === 'anime' && manga && manga.on() && d[0].length && (tab === 'foryou' || tab === 'all' || tab === 'unwatched')) return mangaSection(p, tab, d, parents.length === 1);
      if (p.kind === 'tv' && boxes && boxes.on() && d[0].length && (tab === 'foryou' || tab === 'all' || tab === 'unwatched')) { var boxed = boxSection(p, tab, d, parents.length === 1); if (boxed) return boxed; }
      if (p.kind === 'movies' && palace && palace.on() && d[0].length && tab !== 'genres') { var lit = palaceSection(p, tab, d); if (lit) return lit; }
      var all = d[0], started = d[3], ids = {}, page = h('div', 'page section-page'), focus = null; all.forEach(function (i) { ids[i.Id] = 1; });
      function setTab(over) { var next = { kind: p.kind, tab: tab, sort: p.sort, genre: p.genre, focusTab: true }; Object.keys(over).forEach(function (k) { next[k] = over[k]; }); route = { name: 'library', params: next }; render(); }
      var tabs = h('div', 'tabs');
      SECTION_TABS[p.kind].forEach(function (t) {
        var c = chip(t[1], t[0] === tab, function () { setTab({ tab: t[0], genre: '', sort: '' }); }, 'tab:' + t[0]); tabs.appendChild(c); if (t[0] === tab && (p.focusTab || tab !== 'foryou')) focus = c;
      });
      if (p.kind === 'anime') {
        var audioChip = chip('Audio: ' + ANIME_AUDIO[prefs.animeAudio || 'auto'], !!prefs.animeAudio && prefs.animeAudio !== 'auto', function () {
          var order = ['auto', 'sub', 'dub']; prefs.animeAudio = order[(order.indexOf(prefs.animeAudio || 'auto') + 1) % 3]; savePrefs();
          audioChip.textContent = 'Audio: ' + ANIME_AUDIO[prefs.animeAudio]; audioChip.classList.toggle('on', prefs.animeAudio !== 'auto');
          toast(prefs.animeAudio === 'sub' ? 'Anime plays in Japanese with subtitles when it has that track.' : prefs.animeAudio === 'dub' ? 'Anime plays in English when it has a dub.' : 'Anime plays the way each file is encoded.');
        }, 'anime-audio');
        audioChip.classList.add('audio-chip'); tabs.appendChild(audioChip);
      }
      function newEpisodes() {
        var seen = {}; return d[2].filter(function (e) { if (!e.SeriesId || seen[e.SeriesId]) return false; seen[e.SeriesId] = 1; return parents.length === 1 || ids[e.SeriesId]; }).slice(0, 20);
      }
      function episodeCard(e, key) { return card(e, { wide: true, key: key, badge: 'S' + (e.ParentIndexNumber || 1) + ' E' + (e.IndexNumber || '?') }); }
      function headed(title) { var head = h('div', 'page-pad section-head'); head.appendChild(tabs); head.appendChild(h('h1', 'page-title', title)); page.appendChild(head); return head; }

      if (tab === 'foryou') {
        var fresh = all.filter(function (i) { return !started(i) && (i.CommunityRating || 0) >= 7; }), picks = fresh.slice().sort(byAdded).slice(0, 2).concat(fresh.slice().sort(byRating).slice(0, 4)), seenPick = {};
        picks = picks.filter(function (i) { if (seenPick[i.Id]) return false; seenPick[i.Id] = 1; return true; }).slice(0, 5);
        if (!picks.length) picks = all.slice().sort(byRating).slice(0, 5);
        var bb = billboard(picks, null, p.kind === 'movies' ? 'Featured tonight' : p.kind === 'tv' ? 'Ready to binge' : 'Featured anime'); bb.node.classList.add('with-tabs'); bb.node.appendChild(tabs); page.appendChild(bb.node);
        focus = focus || bb.play;
        var cw = d[1].filter(function (i) { return ids[i.SeriesId || i.Id]; }), seen = {}; cw = cw.filter(function (i) { var k = i.SeriesId || i.Id; if (seen[k]) return false; seen[k] = 1; return true; });
        add(page, shelf('Continue watching', cw.map(function (i) { return card(i, { wide: true, key: 'cw' }); })));
        add(page, shelf('Top 10 ' + (p.kind === 'movies' ? 'movies' : p.kind === 'tv' ? 'shows' : 'anime'), all.filter(function (i) { return i.CommunityRating; }).sort(byRating).slice(0, 10).map(function (i, n) { return card(i, { rank: n + 1, key: 'top' }); }), 'ranks'));
        if (p.kind !== 'movies') add(page, shelf('New episodes', newEpisodes().map(function (e) { return episodeCard(e, 'ne'); })));
        add(page, shelf('Recently added', all.slice().sort(byAdded).slice(0, 20).map(function (i) { return card(i, { key: 'ra', badge: yearBadge(i) }); })));
        if (p.kind === 'movies') collectionsOf(all).slice(0, 3).forEach(function (c, n) { add(page, shelf(c.name, c.items.map(function (i) { return card(i, { wide: true, key: 'co' + n }); }))); });
        var because = cw.filter(function (i) { return i.Type === 'Movie'; })[0] || null;
        if (because && (because.Genres || []).length) add(page, shelf('Because you watched ' + because.Name, all.filter(function (i) { return i.Id !== because.Id && (i.Genres || []).indexOf(because.Genres[0]) >= 0; }).sort(byRating).slice(0, 20).map(function (i) { return card(i, { key: 'by' }); })));
        if (p.kind !== 'movies') add(page, shelf('Ready to binge', all.filter(function (i) { return !started(i); }).sort(byRating).slice(0, 20).map(function (i) { return card(i, { key: 'rb' }); })));
        genresOf(all).slice(0, 4).forEach(function (g, n) { add(page, shelf(g.name, all.filter(function (i) { return (i.Genres || []).indexOf(g.name) >= 0; }).sort(byRating).slice(0, 20).map(function (i) { return card(i, { key: 'g' + n }); }))); });
      } else if (tab === 'collections') {
        headed('Collections'); var cols = collectionsOf(all);
        cols.forEach(function (c, n) { add(page, shelf(c.name + ' · ' + c.items.length + ' films', c.items.map(function (i) { return card(i, { key: 'co' + n }); }))); });
        if (!cols.length) page.appendChild(emptyBlock('No collections yet', 'Series of films you own are grouped here.'));
      } else if (tab === 'genres') {
        var head = headed('Genres'), wall = h('div', 'tile-grid');
        genresOf(all).forEach(function (g) { var inGenre = all.filter(function (i) { return (i.Genres || []).indexOf(g.name) >= 0; }).sort(byRating), top = inGenre.filter(hasBackdrop)[0] || inGenre[0]; wall.appendChild(tile(g.name, g.count + ' titles', top, function () { setTab({ tab: 'all', genre: g.name, sort: 'rating', focusTab: false }); }, 'genre:' + g.name)); });
        head.appendChild(wall);
      } else if (tab === 'new') {
        headed('New episodes'); var fresh2 = newEpisodes(), grid2 = h('div', 'grid');
        fresh2.forEach(function (e) { grid2.appendChild(episodeCard(e, 'ne')); });
        if (fresh2.length) { var holder = h('section', 'shelf'); holder.appendChild(grid2); page.appendChild(holder); } else page.appendChild(emptyBlock('No new episodes', 'Episodes added to your server show up here.'));
      } else {
        var sort = p.sort || 'name', list = tab === 'unwatched' ? all.filter(function (i) { return !started(i); }) : all.slice();
        if (p.genre) list = list.filter(function (i) { return (i.Genres || []).indexOf(p.genre) >= 0; });
        if (sort === 'rating') list.sort(byRating); else if (sort === 'added') list.sort(byAdded);
        var label = (p.genre ? p.genre + ' · ' : '') + (tab === 'unwatched' ? 'Not watched' : kind.title), top2 = headed(label), tools = h('div', 'toolbar');
        tools.appendChild(chip('Sort: ' + SORTS[sort], false, function () { var order = ['name', 'rating', 'added']; setTab({ sort: order[(order.indexOf(sort) + 1) % 3], focusTab: false, focusSort: true }); }, 'sort'));
        if (p.genre) tools.appendChild(chip('Clear ' + p.genre, true, function () { setTab({ genre: '', focusTab: false, focusSort: true }); }, 'clear-genre'));
        top2.appendChild(tools); add(page, allGrid(kind.title, list));
        if (!list.length) page.appendChild(emptyBlock('Nothing here', tab === 'unwatched' ? 'You have started everything in this section.' : 'Add a ' + kind.title + ' folder in Starry on your PC and scan it.'));
        if (p.focusSort) focus = tools.firstChild; else if (p.genre && p.focusTab === false) focus = page.querySelector('.card') || focus;
      }
      if (!all.length && tab === 'foryou') page.appendChild(emptyBlock('Nothing here yet', 'Add a ' + kind.title + ' folder in Starry on your PC and scan it.'));
      return { page: page, focus: focus || page.querySelector('.card') || page.querySelector('.f') };
    });
  };
  function allGrid(title, items) {
    if (!items.length) return null;
    var section = h('section', 'shelf'), grid = h('div', 'grid'), shown = 0, more = null;
    section.appendChild(h('h2', 'shelf-title', 'All ' + title.toLowerCase() + ' · A–Z')); section.appendChild(grid);
    function fill() {
      var next = items.slice(shown, shown + 48); next.forEach(function (i) { grid.insertBefore(card(i, { key: 'all' }), more); }); shown += next.length;
      if (more && shown >= items.length) { more.remove(); more = null; }
    }
    if (items.length > 48) { more = focusable(h('button', 'btn', 'Show 48 more')); more.setAttribute('data-key', 'more'); more.style.margin = '60px 0 0 0'; more.onclick = function () { fill(); toast(shown + ' of ' + items.length + ' shown'); }; grid.appendChild(more); }
    fill(); return section;
  }

  /* ── Detail ── */
  pages.detail = function (p, token) {
    return api.item(p.id).then(applyScope).then(function (full) {
      if (token !== epoch) return null;
      lastItem = full;
      if (!(manga && manga.on()) && boxes && boxes.on() && (full.Type === 'Series' || (full.Type === 'Episode' && full.SeriesId))) return animeIds().then(function (map) { return token !== epoch ? null : map[full.Type === 'Series' ? full.Id : full.SeriesId] ? detailPage(full, p, token) : boxes.show(full, p, token); });
      if (manga && manga.on() && (full.Type === 'Series' || (full.Type === 'Episode' && full.SeriesId))) return animeIds().then(function (map) {
        if (token !== epoch) return null; if (!map[full.Type === 'Series' ? full.Id : full.SeriesId]) return boxes && boxes.on() ? boxes.show(full, p, token) : detailPage(full, p, token);
        p.rail = 'anime'; return manga.show(full, p, token);
      });
      if (full.Type === 'Movie' && palace && palace.on()) return palace.film(full, p, token);
      if (full.Type === 'MusicAlbum' && vinyl && vinyl.on()) { p.album = full.Id; return vinyl.pages(p, token).then(function (built) { return built || (token === epoch ? detailPage(full, p, token) : null); }); }
      return detailPage(full, p, token);
    });
  };
  function detailPage(full, p, token) {
      var page = h('div', 'page'), hero = h('section', 'hero'), art = h('img', 'bb-art'), body = h('div', 'hero-body'); hero.appendChild(art); hero.appendChild(body); page.appendChild(hero);
      var split = full.Type === 'Series' || full.Type === 'Episode', panel = null; if (split) { page.classList.add('split'); panel = h('aside', 'ep-panel'); hero.appendChild(panel); }
      art.onerror = function () { art.style.visibility = 'hidden'; }; art.src = api.image(full, !(full.Type === 'Movie' || full.Type === 'Series') || hasBackdrop(full));
      liveHero(hero, full.Type === 'Movie' || full.Type === 'Series' ? trailerSourcesFor(full) : null);
      var crumb = full.Type === 'Episode' ? (full.SeriesName || '') + ' · Season ' + (full.ParentIndexNumber || 1) : full.Type === 'MusicAlbum' ? (full.AlbumArtist || 'Album') : full.Type === 'Series' ? 'Series' : full.Type === 'Movie' ? 'Movie' : full.Type === 'MusicArtist' ? 'Artist' : full.Type;
      body.appendChild(h('div', 'crumb', crumb)); body.appendChild(h('h1', 'detail-title', full.Name)); var metaEl = h('div', 'detail-meta', metaLine(full)); body.appendChild(metaEl);
      if (full.Type === 'Series') safe(api.seasons(full.Id), []).then(function (list) {
        var real = list.filter(function (x) { return x.IndexNumber > 0; }).length || list.length;
        if (token === epoch && real) metaEl.textContent = [metaLine(full), real + (real === 1 ? ' season' : ' seasons')].filter(Boolean).join('   ·   ');
      });
      hero.appendChild(h('div', 'key-hint', 'Press Back to return'));
      if (full.Overview) body.appendChild(h('p', 'detail-over', full.Overview));
      var actions = h('div', 'bb-actions'), first = null, saved = resumeSeconds(full);
      if (['Movie', 'Episode', 'Audio'].indexOf(full.Type) >= 0) {
        first = button(saved > 5 ? 'Resume from ' + clock(saved) : 'Play', function () { playItem(full, saved); }, 'primary', 'play'); actions.appendChild(first);
        if (saved > 5) actions.appendChild(button('Start over', function () { playItem(full, 0); }));
      } else if (full.Type === 'Series') {
        first = button('Play', function () { quickPlay(full); }, 'primary', 'play'); actions.appendChild(first);
        nextFor(full).then(function (n) { if (n && token === epoch) first.lastChild.textContent = (resumeSeconds(n) > 5 ? 'Resume' : 'Play') + ' S' + (n.ParentIndexNumber || 1) + ' E' + (n.IndexNumber || '?'); });
      } else if (full.Type === 'MusicAlbum') {
        first = button('Play album', function () { playTracks(tracksCache, 0); }, 'primary', 'play'); actions.appendChild(first);
      }
      if (split) actions.appendChild(button('Episodes', function () { focusEpisodes(panel); }));
      if (['Movie', 'Episode', 'Series'].indexOf(full.Type) >= 0 && !(full.Type === 'Series' && api.viewer() !== 'default')) {
        var played = !!(full.UserData && full.UserData.Played), watched = button(played ? 'Watched ✓' : 'Mark watched', function () {
          markWatched(full, !played).then(function () { played = !played; watched.lastChild.textContent = played ? 'Watched ✓' : 'Mark watched'; }).catch(function (e) { toast(e.message); });
        }); actions.appendChild(watched);
      }
      var liked = !!(full.UserData && full.UserData.IsFavorite), fav = button(liked ? '✓ My List' : '+ My List', function () {
        api.favorite(full, !liked).then(function () { liked = !liked; fav.lastChild.textContent = liked ? '✓ My List' : '+ My List'; }).catch(function (e) { toast(e.message); });
      }); actions.appendChild(fav); body.appendChild(actions); if (full.Type === 'Movie' || full.Type === 'Series') addTrailerButton(actions, full);
      var tracksCache = [], below = h('div'); page.appendChild(below);
      if (full.Type === 'Series') safe(nextFor(full), null).then(function (n) { if (token === epoch) seasonsAndEpisodes(panel, full, p.season || (n && n.SeasonId), token, n && n.Id); });
      else if (full.Type === 'Episode') seasonsAndEpisodes(panel, { Id: full.SeriesId, Name: full.SeriesName }, full.SeasonId, token, full.Id);
      else if (full.Type === 'MusicAlbum') api.list({ ParentId: full.Id, IncludeItemTypes: 'Audio', SortBy: 'IndexNumber', Limit: 500 }).then(function (tracks) { tracksCache = tracks; if (token === epoch) trackList(below, tracks); });
      else if (full.Type === 'MusicArtist') api.list({ ArtistIds: full.Id, IncludeItemTypes: 'MusicAlbum', SortBy: 'ProductionYear', Limit: 100 }).then(function (albums) { if (token === epoch) add(below, shelf('Albums', albums.map(function (a) { return card(a, { key: 'al' }); }))); });
      else if (full.Type === 'Movie' && (full.Genres || []).length) api.list({ IncludeItemTypes: 'Movie', Genres: full.Genres[0], SortBy: 'Random', Limit: 16 }).then(function (more) {
        if (token === epoch) add(below, shelf('More like this', more.filter(function (m) { return m.Id !== full.Id; }).map(function (m) { return card(m, { key: 'mg' }); })));
      });
      if (full.Type === 'Series' && (full.Genres || []).length) api.list({ IncludeItemTypes: 'Series', Genres: full.Genres[0], SortBy: 'CommunityRating', SortOrder: 'Descending', Limit: 16 }).then(function (more) {
        if (token === epoch) add(below, shelf('More like this', more.filter(function (m) { return m.Id !== full.Id; }).map(function (m) { return card(m, { key: 'ml' }); })));
      }).catch(function () {});
      return { page: page, focus: first || actions.firstChild };
  }
  function seasonsAndEpisodes(into, series, seasonId, token, highlightId) {
    safe(api.seasons(series.Id), []).then(function (seasons) {
      if (token !== epoch) return;
      var holder = h('div', 'ep-list'), bar = h('div', 'toolbar'), chosen = seasons.some(function (s) { return s.Id === seasonId; }) ? seasonId : (seasons[0] && seasons[0].Id);
      var section = h('section', 'shelf'); section.appendChild(h('h2', 'shelf-title', 'Episodes')); into.appendChild(section);
      var chipRow = h('div', 'row'); chipRow.style.paddingTop = '14px'; chipRow.style.paddingBottom = '14px';
      section.appendChild(chipRow); into.appendChild(holder);
      function load(id) {
        [].forEach.call(chipRow.children, function (c) { c.classList.toggle('on', c.getAttribute('data-season') === id); });
        holder.textContent = ''; holder.appendChild(h('p', 'empty', 'Loading episodes…'));
        safe(api.episodes(series.Id, id), []).then(function (eps) { return scopedEpisodes(series.Id, eps); }).then(function (eps) {
          if (token !== epoch) return; holder.textContent = '';
          if (!eps.length) holder.appendChild(h('p', 'empty', 'No episodes found. Scan this library on your PC.'));
          eps.forEach(function (ep) { holder.appendChild(episodeRow(ep, ep.Id === highlightId)); });
          if (highlightId) { var cur = holder.querySelector('[data-key="ep:' + highlightId + '"]'); if (cur && !lastContent) cur = null; }
        });
      }
      if (!seasons.length) { load(''); return; }
      seasons.forEach(function (s) { var c = chip(s.Name, s.Id === chosen, function () { load(s.Id); }, 'season:' + s.Id); c.setAttribute('data-season', s.Id); chipRow.appendChild(c); });
      load(chosen);
    });
  }
  function episodeRow(ep, current) {
    var row = focusable(h('button', 'ep' + (ep.UserData && ep.UserData.Played ? ' done' : '') + (current ? ' current' : ''))); row.setAttribute('data-key', 'ep:' + ep.Id);
    var thumb = pictureBox(api.landscape(ep, 480), ep.Name, 'thumb'), pct = ep.UserData && ep.UserData.PlayedPercentage;
    if (pct > 0 && pct < 100) { var bar = h('span', 'progress'), fill = h('i'); fill.style.width = pct + '%'; bar.appendChild(fill); thumb.appendChild(bar); }
    row.appendChild(thumb); row.appendChild(h('span', 'ep-num', (current ? '▶ ' : '') + 'EPISODE ' + (ep.IndexNumber || '?') + (ep.RunTimeTicks ? '   ·   ' + Math.round(ep.RunTimeTicks / 600000000) + ' min' : '')));
    var info = h('span', 'ep-body'); var name = h('span', 'ep-name', ep.Name); if (ep.UserData && ep.UserData.Played) name.appendChild(h('span', 'tick', '  ✓')); info.appendChild(name);
    info.appendChild(h('span', 'ep-over', ep.Overview || '')); row.appendChild(info); row.onclick = function () { playItem(ep, resumeSeconds(ep)); }; return row;
  }
  function trackList(into, tracks) {
    var holder = h('div', 'ep-list'); holder.style.paddingTop = '24px';
    tracks.forEach(function (t, n) {
      var row = focusable(h('button', 'ep')); row.style.height = '84px'; row.setAttribute('data-key', 'tr:' + t.Id);
      row.appendChild(h('span', 'ep-num', String(t.IndexNumber || n + 1))); row.lastChild.style.left = '30px'; row.lastChild.style.top = '24px';
      var info = h('span', 'ep-body'); info.style.left = '110px'; info.style.top = '16px'; info.appendChild(h('span', 'ep-name', t.Name)); info.appendChild(h('span', 'ep-over', clock((t.RunTimeTicks || 0) / 10000000))); info.lastChild.style.marginTop = '2px';
      row.appendChild(info); row.onclick = function () { playTracks(tracks, n); }; holder.appendChild(row);
    });
    if (!tracks.length) holder.appendChild(h('p', 'empty', 'No tracks found in this album.'));
    into.appendChild(holder);
  }

  /* ── Discover (public catalogues, with a badge on what you already own) ── */
  var DX_TABS = [['movie', 'Movies'], ['series', 'Series'], ['anime', 'Anime']];
  var DX_LISTS = { movie: [['top', 'Popular'], ['imdbRating', 'Featured'], ['year', 'New this year']], series: [['top', 'Popular'], ['imdbRating', 'Featured'], ['year', 'New this year']],
    anime: [['kitsu-anime-trending', 'Trending'], ['kitsu-anime-airing', 'Airing now'], ['kitsu-anime-popular', 'Most popular'], ['kitsu-anime-rating', 'Top rated']] };
  var DX_GENRES = ['Action', 'Adventure', 'Animation', 'Comedy', 'Crime', 'Documentary', 'Drama', 'Family', 'Fantasy', 'Horror', 'Mystery', 'Romance', 'Sci-Fi', 'Thriller'];
  var AN_GENRES = ['Action', 'Adventure', 'Comedy', 'Drama', 'Fantasy', 'Romance', 'Sci-Fi', 'Slice of Life', 'Supernatural', 'Mystery', 'Sports', 'Horror', 'Mecha', 'Music'];
  function catalogUrl(tab, list, genre) {
    var extra = genre && list !== 'year' ? '/genre=' + encodeURIComponent(genre) : '';
    return tab === 'anime' ? KITSU + '/catalog/series/' + list + extra + '.json' : CINEMETA + '/catalog/' + tab + '/' + list + extra + '.json';
  }
  function norm(text) { return String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  function loadLocalIndex() {
    if (localIndex) return localIndex;
    localIndex = safe(api.list({ IncludeItemTypes: 'Movie,Series', Limit: 3000, Fields: 'ProviderIds,ProductionYear,IsAnime' }), []).then(function (items) {
      var byImdb = {}, byName = {}; items.forEach(function (i) { var id = i.ProviderIds && (i.ProviderIds.Imdb || i.ProviderIds.imdb); if (id) byImdb[id] = i; byName[norm(i.Name)] = byName[norm(i.Name)] || i; });
      return { byImdb: byImdb, byName: byName };
    });
    return localIndex;
  }
  function findLocal(index, meta) { return index.byImdb[meta.imdb_id || meta.id] || index.byName[norm(meta.name)] || null; }
  function discoverCard(meta, index, tab) {
    var el = focusable(h('button', 'card')), local = findLocal(index, meta); el.setAttribute('data-key', 'dx:' + meta.id);
    var box = pictureBox(meta.poster, meta.name, 'poster'); if (local) box.appendChild(h('span', 'badge', 'ON YOUR SERVER')); el.appendChild(box);
    el.appendChild(h('span', 'card-title', meta.name)); el.appendChild(h('span', 'card-sub', [meta.releaseInfo || meta.year, meta.imdbRating ? '★ ' + meta.imdbRating : ''].filter(Boolean).join('  ·  ')));
    el.onclick = function () { go('dxdetail', { tab: tab, id: meta.id, rail: 'discover' }); }; return el;
  }
  pages.discover = function (p, token) {
    var tab = p.tab || 'movie', list = p.list || DX_LISTS[tab][0][0], genre = p.genre || '';
    return Promise.all([safe(api.catalog(catalogUrl(tab, list, genre)), null), loadLocalIndex()]).then(function (d) {
      if (token !== epoch) return null;
      var metas = (d[0] && d[0].metas) || [], index = d[1], page = h('div', 'page'), head = h('div', 'page-pad'), first = null;
      head.style.paddingBottom = '10px'; head.appendChild(h('h1', 'page-title', 'Discover')); head.appendChild(h('p', 'page-blurb', 'Browse what is popular and new. Titles you already own are marked, and open straight from here.'));
      var bar = h('div', 'toolbar');
      function setRoute(over) { var next = { tab: tab, list: list, genre: genre, rail: 'discover' }; Object.keys(over).forEach(function (k) { next[k] = over[k]; }); stack.length && 0; route = { name: 'discover', params: next }; render(); }
      DX_TABS.forEach(function (t) { var c = chip(t[1], t[0] === tab, function () { setRoute({ tab: t[0], list: DX_LISTS[t[0]][0][0], genre: '' }); }, 'tab:' + t[0]); if (t[0] === tab) first = c; bar.appendChild(c); });
      bar.appendChild(h('span', 'chip-sep'));
      DX_LISTS[tab].forEach(function (l) { bar.appendChild(chip(l[1], l[0] === list, function () { setRoute({ list: l[0], genre: l[0] === 'year' ? '' : genre }); }, 'list:' + l[0])); });
      if (list !== 'year') {
        var genres = tab === 'anime' ? AN_GENRES : DX_GENRES;
        bar.appendChild(h('span', 'chip-sep'));
        bar.appendChild(chip(genre ? 'Genre: ' + genre : 'All genres', !!genre, function () {
          var entries = [{ label: 'All genres', fn: function () { setRoute({ genre: '' }); } }];
          genres.forEach(function (g) { entries.push({ label: g, fn: function () { setRoute({ genre: g }); } }); });
          showDialog('Choose a genre', entries, genre ? genres.indexOf(genre) + 1 : 0);
        }, 'genre-pick'));
      }
      head.appendChild(bar); page.appendChild(head);
      var shelfEl = h('section', 'shelf'), grid = h('div', 'grid'); shelfEl.appendChild(h('h2', 'shelf-title', (genre ? genre + ' · ' : '') + (DX_LISTS[tab].filter(function (l) { return l[0] === list; })[0] || ['', ''])[1]));
      metas.slice(0, 60).forEach(function (m) { grid.appendChild(discoverCard(m, index, tab)); }); shelfEl.appendChild(grid); page.appendChild(shelfEl);
      if (!metas.length) page.appendChild(h('p', 'empty', 'Discover could not load right now. It needs the internet, and your PC may be offline.'));
      return { page: page, focus: page.querySelector('[data-key="tab:' + tab + '"]') || first };
    });
  };
  /* ── Add-ons: finding something to play, only through links the person added (Settings, Add-ons) ── */
  function loadStreaming() { return Promise.resolve({ addons: D.on() ? D.addons() : [] }); }
  function addonBase(addon) { return String(addon.url || '').replace(/\/manifest\.json$/, '').replace(/\/+$/, ''); }
  function supports(manifest, resource, type, id) {
    if (!manifest) return false;
    var entry = (manifest.resources || []).filter(function (r) { return (typeof r === 'string' ? r : r.name) === resource; })[0];
    if (!entry) return false;
    var types = (typeof entry === 'object' && entry.types) || manifest.types || [], prefixes = (typeof entry === 'object' && entry.idPrefixes) || manifest.idPrefixes || [];
    if (types.length && types.indexOf(type) < 0) return false;
    if (prefixes.length && !prefixes.some(function (p) { return String(id).indexOf(p) === 0; })) return false;
    return true;
  }
  function parseStream(stream) {
    var lines = String(stream.name || '').split('\n'), text = [stream.title, stream.description].filter(Boolean).join(' '), size = text.match(/(\d+(?:\.\d+)?)\s*(GB|MB)/i);
    var quality = (lines[1] || '').trim() || ((text.match(/\b(4K|2160p|1080p|720p|480p)\b/i) || [])[1] || '').toUpperCase() || (lines[0] || '').trim();
    return {
      quality: quality, size: size ? size[1] + ' ' + size[2].toUpperCase() : '',
      cached: !/\bun-?cached\b|\bnot\s+cached\b/i.test(text) && /cached|⚡|RD\+/i.test(text + ' ' + (stream.name || '')),
      peers: parseInt((text.match(/👤\s*(\d+)/) || [])[1] || 0, 10),
      filename: (stream.behaviorHints && stream.behaviorHints.filename) || String(stream.title || stream.description || '').split('\n')[0].trim() || stream.name || ''
    };
  }
  function qualityRank(q) { q = String(q).toUpperCase(); return /1080/.test(q) ? 0 : /720/.test(q) ? 1 : /4K|2160/.test(q) ? 2 : /480/.test(q) ? 3 : 4; }
  /* Sources that can play right now: cached on Real-Debrid or direct links. Best first for a TV: 1080p, 720p, 4K, then the rest. */
  function findStreams(type, id) {
    return loadStreaming().then(function (cfg) {
      var sources = cfg.addons.filter(function (a) { return supports(a.manifest, 'stream', type, id); }).map(function (a) { return { url: addonBase(a), name: (a.manifest && a.manifest.name) || 'Add-on' }; });
      if (!sources.length) return { setup: true, streams: [] };
      return Promise.all(sources.map(function (src) {
        return safe(api.addon(src.url + '/stream/' + encodeURIComponent(type) + '/' + encodeURIComponent(id) + '.json'), null).then(function (data) {
          return ((data && data.streams) || []).map(function (s) { s._source = src.name; return s; });
        });
      })).then(function (lists) {
        var seen = {}, all = [].concat.apply([], lists).filter(function (s) {
          var text = [s.name, s.title, s.description].join(' ');
          if (!/^https?:\/\//i.test(s.url || '') || seen[s.url]) return false; seen[s.url] = 1; return true;
        });
        all.forEach(function (s) { s._info = parseStream(s); });
        all.sort(function (a, b) { return (b._info.cached - a._info.cached) || (qualityRank(a._info.quality) - qualityRank(b._info.quality)) || (b._info.peers - a._info.peers); });
        return { setup: false, streams: all.slice(0, 40) };
      });
    });
  }
  function busy(text) {
    var wrap = h('div', 'dialog-wrap'), box = h('div', 'busy'), spin = h('div', 'spinner'); spin.style.display = 'block'; box.appendChild(spin); box.appendChild(h('p', 'busy-text', text)); wrap.appendChild(box); app.appendChild(wrap);
    return function () { wrap.remove(); };
  }
  function remoteItem(meta, tab, video) {
    var series = tab !== 'movie', number = video ? (video.episode || video.number || 0) : 0;
    return {
      Id: 'remote:' + (video ? video.id : meta.id), Type: series ? 'Episode' : 'Movie', Name: video ? (video.title || video.name || 'Episode ' + number) : meta.name, SeriesName: series ? meta.name : '',
      ParentIndexNumber: video ? video.season || 1 : 0, IndexNumber: number, RunTimeTicks: 0, UserData: {},
      remote: { url: '', type: series ? 'series' : 'movie', id: video ? video.id : (meta.imdb_id || meta.id), meta: meta, tab: tab, video: video || null, streams: [], attempt: 0 }
    };
  }
  function sourceLabel(s) { var i = s._info; return (i.cached ? '⚡ ' : '') + (i.quality || 'Source') + (i.size ? '  ·  ' + i.size : '') + '  ·  ' + String(i.filename || s._source).replace(/\s+/g, ' ').slice(0, 42); }
  function noSource(found) {
    if (document.body.classList.contains('playing')) leavePlayer(false);
    if (found.setup) showDialog('Set up playback', [{ text: 'Nothing is set up to play this. Add your own add-on link in Settings, Add-ons.' }, { label: 'OK' }]);
    else showDialog('No source found', [{ text: 'Nothing playable was found for this title right now. Try another title, or check your add-ons in Settings.' }, { label: 'OK' }]);
  }
  function discoverPlay(meta, tab, video, attempt, known, seekSeconds) {
    var item = remoteItem(meta, tab, video), done = busy('Finding the best source…');
    var getStart = seekSeconds !== undefined ? Promise.resolve(seekSeconds) : (function () {
      var k = api.keyOf(item); if (!k) return Promise.resolve(0);
      return safe(api.progressFor(k.show), {}).then(function (map) { var r = map[k.key]; return r && !r.played && r.positionTicks > 50000000 ? r.positionTicks / 10000000 : 0; });
    }());
    Promise.all([known ? Promise.resolve({ streams: known }) : findStreams(item.remote.type, item.remote.id), getStart]).then(function (res) {
      var found = res[0], startAt = res[1] || 0;
      done(); if (!found.streams.length) { noSource(found); return; }
      var r = item.remote; r.streams = found.streams; r.attempt = attempt || 0; r.url = r.streams[r.attempt].url; finalUrl(r.url).then(function (u) { item.directUrl = u; startPlayback(item, startAt); });
    }).catch(function () { done(); noSource({ streams: [] }); });
  }
  /* A play link often leads on to the real file; follow it here so the TV's player gets the final address. */
  function finalUrl(url) { return S.http('GET', url, { raw: true, headers: { Range: 'bytes=0-0' }, timeout: 15000 }).then(function (x) { return x.responseURL && /^https?:/.test(x.responseURL) ? x.responseURL : url; }, function () { return url; }); }
  function retryRemote() {
    var item = lastItem; if (!item || !item.remote) return false;
    var r = item.remote; if (r.attempt + 1 >= Math.min(4, r.streams.length)) return false;
    r.attempt++; r.url = r.streams[r.attempt].url; toast('Trying another source…'); finalUrl(r.url).then(function (u) { item.directUrl = u; startPlayback(item, 0); }); return true;
  }
  function sourcesDialog(meta, tab, video) {
    var type = tab === 'movie' ? 'movie' : 'series', id = video ? video.id : (meta.imdb_id || meta.id), done = busy('Looking for sources…');
    findStreams(type, id).then(function (found) {
      done(); if (!found.streams.length) { noSource(found); return; }
      showDialog('Choose a source', found.streams.slice(0, 30).map(function (s, n) { return { label: sourceLabel(s), primary: n === 0, fn: function () { discoverPlay(meta, tab, video, n, found.streams); } }; }).concat([{ label: 'Close' }]));
    }).catch(function () { done(); noSource({ streams: [] }); });
  }
  function sortedVideos(meta) {
    return (meta.videos || []).filter(function (v) { return v && v.id && (v.season !== undefined || v.episode !== undefined || v.number !== undefined); })
      .sort(function (a, b) { return ((a.season || 0) === 0) - ((b.season || 0) === 0) || (a.season || 0) - (b.season || 0) || (a.episode || a.number || 0) - (b.episode || b.number || 0); });
  }
  function dxKeyOf(meta, v) { return meta.id + ':' + (v.season != null ? v.season : 1) + ':' + (v.episode || v.number || 1); }
  function dxEpisodeRow(meta, tab, v, progressMap) {
    var rec = progressMap && progressMap[dxKeyOf(meta, v)], played = !!(rec && rec.played), pos = rec && !played ? (rec.positionTicks || 0) : 0, run = rec ? (rec.runTimeTicks || 0) : 0;
    var row = focusable(h('button', 'ep' + (played ? ' done' : ''))), number = v.episode || v.number || '?', when = v.released || v.firstAired || '', future = when && Date.parse(when) > Date.now();
    row.setAttribute('data-key', 'dxe:' + v.id);
    var thumb = pictureBox(v.thumbnail || meta.background || meta.poster, v.title || v.name || '', 'thumb');
    if (pos > 0 && run > 0) { var pct = Math.min(100, pos / run * 100), bar = h('span', 'progress'), fill = h('i'); fill.style.width = pct + '%'; bar.appendChild(fill); thumb.appendChild(bar); }
    row.appendChild(thumb);
    row.appendChild(h('span', 'ep-num', 'EPISODE ' + number + (when ? '   ·   ' + (future ? 'Coming ' : '') + String(when).slice(0, 10) : '')));
    var info = h('span', 'ep-body'), name = h('span', 'ep-name', v.title || v.name || 'Episode ' + number);
    if (played) name.appendChild(h('span', 'tick', '  ✓'));
    info.appendChild(name); info.appendChild(h('span', 'ep-over', v.overview || v.description || '')); row.appendChild(info);
    row.onclick = function () { if (future) toast('Not released yet · ' + String(when).slice(0, 10)); else discoverPlay(meta, tab, v, 0, null, pos > 50000000 ? pos / 10000000 : 0); }; return row;
  }
  function dxEpisodes(into, meta, tab, token, progressMap) {
    var videos = sortedVideos(meta); if (!videos.length) return;
    var seasons = []; videos.forEach(function (v) { var s = v.season || 0; if (seasons.indexOf(s) < 0) seasons.push(s); });
    var section = h('section', 'shelf'), chips = h('div', 'row'), holder = h('div', 'ep-list'); section.appendChild(h('h2', 'shelf-title', 'Episodes')); chips.style.paddingTop = '14px'; chips.style.paddingBottom = '14px'; section.appendChild(chips); into.appendChild(section); into.appendChild(holder);
    function load(season) {
      [].forEach.call(chips.children, function (c) { c.classList.toggle('on', c.getAttribute('data-season') === String(season)); });
      holder.textContent = ''; videos.filter(function (v) { return (v.season || 0) === season; }).forEach(function (v) { holder.appendChild(dxEpisodeRow(meta, tab, v, progressMap)); });
    }
    if (seasons.length > 1) seasons.forEach(function (s) { var c = chip(s === 0 ? 'Specials' : 'Season ' + s, false, function () { load(s); }, 'dxs:' + s); c.setAttribute('data-season', String(s)); chips.appendChild(c); }); else chips.style.display = 'none';
    load(seasons[0] === 0 && seasons.length > 1 ? seasons[1] : seasons[0]);
  }
  pages.dxdetail = function (p, token) {
    var url = (p.tab === 'anime' ? KITSU : CINEMETA) + '/meta/' + (p.tab === 'movie' ? 'movie' : 'series') + '/' + encodeURIComponent(p.id) + '.json';
    var showKey = p.tab === 'movie' ? 'movie:' + p.id : p.id;
    return Promise.all([api.catalog(url), loadLocalIndex(), safe(api.progressFor(showKey), {}), safe(api.watchlist(), [])]).then(function (d) {
      if (token !== epoch) return null;
      var meta = (d[0] && d[0].meta) || {}, local = findLocal(d[1], meta), prog = d[2] || {}, wl = d[3] || [], page = h('div', 'page'), hero = h('section', 'hero'), art = h('img', 'bb-art'), body = h('div', 'hero-body');
      meta.id = meta.id || p.id;
      hero.appendChild(art); hero.appendChild(body); page.appendChild(hero); art.onerror = function () { art.style.visibility = 'hidden'; }; art.src = meta.background || meta.poster || ''; liveHero(hero, Promise.resolve({ ids: trailerIdsFrom(meta) }));
      body.appendChild(h('div', 'crumb', p.tab === 'movie' ? 'Movie · Discover' : p.tab === 'anime' ? 'Anime · Discover' : 'Series · Discover')); body.appendChild(h('h1', 'detail-title', meta.name || 'Unknown title'));
      body.appendChild(h('div', 'detail-meta', [meta.releaseInfo || meta.year, meta.imdbRating ? '★ ' + meta.imdbRating : '', meta.runtime, (meta.genres || []).slice(0, 3).join(' · ')].filter(Boolean).join('   ·   ')));
      if (meta.description) body.appendChild(h('p', 'detail-over', meta.description));
      var actions = h('div', 'bb-actions'), main, videos = p.tab === 'movie' ? [] : sortedVideos(meta), firstVideo = videos.filter(function (v) { return (v.season || 0) > 0; })[0] || videos[0];
      if (local) { main = button('Open on your server', function () { go('detail', { id: local.Id, rail: railFor(local) }); }, 'primary', 'play'); actions.appendChild(main); actions.appendChild(button('Back', back)); }
      else {
        var targetVideo = firstVideo, resumeSec = 0, label = 'Play';
        if (p.tab === 'movie') {
          var mRec = prog.movie;
          if (mRec && !mRec.played && mRec.positionTicks > 50000000) { resumeSec = mRec.positionTicks / 10000000; label = 'Resume from ' + clock(resumeSec); }
        } else if (videos.length) {
          var lastVid = null, lastAt = 0;
          videos.forEach(function (v) { var r = prog[dxKeyOf(meta, v)]; if (r && (r.updatedAt || 0) > lastAt) { lastAt = r.updatedAt || 0; lastVid = v; } });
          if (lastVid) {
            var lRec = prog[dxKeyOf(meta, lastVid)];
            if (lRec && !lRec.played && lRec.positionTicks > 50000000) { targetVideo = lastVid; resumeSec = lRec.positionTicks / 10000000; }
            else if (lRec && lRec.played) { var idx = videos.indexOf(lastVid); targetVideo = videos[idx + 1] || lastVid; }
          }
          if (targetVideo) label = (resumeSec > 5 ? 'Resume' : 'Play') + ' S' + (targetVideo.season || 1) + ' E' + (targetVideo.episode || targetVideo.number || 1);
        }
        main = button(label, function () { if (p.tab !== 'movie' && !targetVideo) { toast('No episodes listed yet.'); return; } discoverPlay(meta, p.tab, p.tab === 'movie' ? null : targetVideo, 0, null, resumeSec); }, 'primary', 'play');
        actions.appendChild(main);
        if (p.tab === 'movie' && resumeSec > 5) actions.appendChild(button('Start over', function () { discoverPlay(meta, p.tab, null, 0, null, 0); }));
        if (p.tab === 'movie' || targetVideo) actions.appendChild(button('Choose a source', function () { sourcesDialog(meta, p.tab, p.tab === 'movie' ? null : targetVideo); }));
        var inWl = wl.some(function (w) { return w.id === meta.id; });
        var favBtn = button(inWl ? '✓ My List' : '+ My List', function () {
          var nextOn = !inWl, isSeries = p.tab !== 'movie', yr = parseInt(meta.year || meta.releaseInfo, 10) || null;
          var entry = nextOn ? [{ id: meta.id, name: meta.name || 'Untitled', kind: isSeries ? 'Series' : 'Movie', source: 'stremio', year: yr, ts: Date.now(), providerId: meta.imdb_id || meta.id, poster: meta.poster || '',
            stremio: { id: meta.id, imdb_id: meta.imdb_id || '', name: meta.name || '', type: isSeries ? 'series' : 'movie', year: String(meta.year || meta.releaseInfo || ''), poster: meta.poster || '', background: meta.background || '', imdbRating: String(meta.imdbRating || ''), description: meta.description || '', genres: meta.genres || [] } }] : [];
          api.saveWatchlist(entry, nextOn ? [] : [meta.id]).then(function () { inWl = nextOn; favBtn.lastChild.textContent = inWl ? '✓ My List' : '+ My List'; }).catch(function (e) { toast(e.message); });
        });
        actions.appendChild(favBtn);
        actions.appendChild(button('Back', back));
      }
      body.appendChild(actions); addTrailerIds(actions, trailerIdsFrom(meta), meta.name);
      if (!local && p.tab !== 'movie') dxEpisodes(page, meta, p.tab, token, prog);
      if (meta.cast && meta.cast.length) { var cast = h('section', 'shelf'); cast.appendChild(h('h2', 'shelf-title', 'Cast')); cast.appendChild(h('p', 'empty', meta.cast.slice(0, 12).join('  ·  '))); page.appendChild(cast); }
      return { page: page, focus: main };
    });
  };

  /* ── Favorites ── */
  pages.favorites = function (p, token) {
    return Promise.all([
      safe(api.list({ Filters: 'IsFavorite', IncludeItemTypes: 'Movie,Series,MusicAlbum', SortBy: 'SortName', Limit: 300 }), []),
      safe(api.watchlist(), []),
      loadLocalIndex()
    ]).then(function (d) {
      if (token !== epoch) return null;
      var items = (d[0] || []).filter(function (i) { return i.UserData && i.UserData.IsFavorite; }), wl = d[1] || [], index = d[2] || { byImdb: {}, byName: {} };
      var seenLocal = {}; items.forEach(function (i) { seenLocal[i.Id] = 1; });
      var dxSaved = wl.filter(function (e) { return e.source === 'stremio' && !seenLocal[e.id]; });
      var total = items.length + dxSaved.length;
      var page = h('div', 'page'), head = h('div', 'page-pad'); head.style.paddingBottom = '0';
      head.appendChild(h('h1', 'page-title', 'My List')); head.appendChild(h('p', 'page-blurb', total ? total + (total === 1 ? ' title' : ' titles') + ' you saved.' : 'Titles you add to My List show up here.')); page.appendChild(head);
      if (total) {
        var section = h('section', 'shelf'), grid = h('div', 'grid');
        items.forEach(function (i) { grid.appendChild(card(i, { key: 'fv' })); });
        dxSaved.forEach(function (e) {
          var s = e.stremio || {}, tab = /^kitsu:/.test(e.id) ? 'anime' : (e.kind === 'Series' || s.type === 'series' ? 'series' : 'movie');
          grid.appendChild(discoverCard({ id: e.id, imdb_id: s.imdb_id || e.providerId || e.id, name: e.name || s.name || 'Untitled', poster: s.poster || e.poster || '', year: e.year || s.year || '', imdbRating: s.imdbRating || '' }, index, tab));
        });
        section.appendChild(grid); page.appendChild(section);
      }
      else page.appendChild(emptyBlock('Nothing saved yet', 'Open a movie or show and choose My List. It will be waiting here.'));
      return { page: page, focus: page.querySelector('.f') };
    });
  };

  /* ── Search ── */
  var searchTimer = null, searchSeq = 0;
  pages.search = function (p, token) {
    var page = h('div', 'page page-pad'), input = h('input', 'search-box f'); input.type = 'search'; input.placeholder = D.on() ? 'Search your library and Discover' : 'Search your library'; input.setAttribute('aria-label', 'Search'); input.value = p.q || '';
    page.appendChild(h('h1', 'page-title', 'Search')); page.appendChild(input);
    var results = h('div'); page.appendChild(results);
    function recents() { try { return JSON.parse(localStorage.getItem('starry-tv-recent') || '[]'); } catch (_) { return []; } }
    function remember(text) { try { var list = recents().filter(function (t) { return t.toLowerCase() !== text.toLowerCase(); }); list.unshift(text); localStorage.setItem('starry-tv-recent', JSON.stringify(list.slice(0, 6))); } catch (_) {} }
    function showRecents() {
      var list = recents(); if (!list.length) { results.appendChild(h('p', 'empty', 'Type a title, then press OK or Enter. Your library is searched.')); return; }
      results.appendChild(h('h2', 'shelf-title', 'Recent searches')); var bar = h('div', 'toolbar');
      list.forEach(function (t) { bar.appendChild(chip(t, false, function () { input.value = t; run(); }, 'recent:' + t)); }); results.appendChild(bar);
    }
    function run() {
      var text = input.value.trim(), mine = ++searchSeq; route.params.q = text; results.textContent = '';
      if (!text) { showRecents(); return; }
      if (text.length >= 3) remember(text);
      results.appendChild(h('p', 'empty', 'Searching…'));
      var local = safe(api.list({ SearchTerm: text, IncludeItemTypes: 'Movie,Series,MusicAlbum,MusicArtist,Audio', Limit: 36 }), []);
      var online = D.on() && text.length >= 3 ? Promise.all([safe(api.catalog(CINEMETA + '/catalog/movie/top/search=' + encodeURIComponent(text) + '.json'), null), safe(api.catalog(CINEMETA + '/catalog/series/top/search=' + encodeURIComponent(text) + '.json'), null)]) : Promise.resolve([null, null]);
      Promise.all([local, online, loadLocalIndex()]).then(function (d) {
        if (mine !== searchSeq || token !== epoch) return; results.textContent = '';
        [['Movies', ['Movie']], ['Series', ['Series']], ['Albums and artists', ['MusicAlbum', 'MusicArtist']], ['Songs', ['Audio']]].forEach(function (g) {
          add(results, shelf(g[0] + ' on your server', d[0].filter(function (i) { return g[1].indexOf(i.Type) >= 0; }).map(function (i) { return card(i, { key: 'sr' }); })));
        });
        var seen = {}, rows = [];
        [['movie', d[1][0]], ['series', d[1][1]]].forEach(function (pair) { ((pair[1] && pair[1].metas) || []).slice(0, 14).forEach(function (m) { if (!seen[m.id]) { seen[m.id] = 1; rows.push(discoverCard(m, d[2], pair[0])); } }); });
        add(results, shelf('From the catalogues', rows));
        if (!d[0].length && !rows.length) results.appendChild(h('p', 'empty', 'No matches. Try another title.'));
      });
    }
    input.oninput = function () { clearTimeout(searchTimer); searchTimer = setTimeout(run, 450); };
    input.onkeydown = function (e) { if (e.keyCode === 13) { clearTimeout(searchTimer); run(); } };
    setTimeout(run, 0);
    return { page: page, focus: input };
  };

  /* ── Settings ── */
  pages.settings = function (p) {
    function pref(key, usual, options, after) { return { options: options, get: function () { return prefs[key] === undefined ? usual : prefs[key]; }, set: function (v) { prefs[key] = v; savePrefs(); if (after) after(v); } }; }
    function row(title, help, rest) { rest.title = title; rest.help = help; return rest; }
    function look(title, key, usual, options) { var l = pref(key, usual, options); l.title = title; return l; }
    function cap(list) { return list.map(function (v) { return [v, CAP[v]]; }); }
    var LANG_CHOICES = ['eng', 'spa', 'fre', 'ger', 'ita', 'por', 'jpn', 'kor', 'chi'].map(function (l) { return [l, langName(l)]; }), me = (api.profile() && api.profile().name) || (api.user ? api.user.Name : '');
    var ONOFF = [[true, 'On'], [false, 'Off']], tizenName = (navigator.userAgent.match(/Tizen [\d.]+/) || ['browser preview'])[0];
    var groups = [
      { name: 'Profile', help: 'Who is watching on this TV.', rows: [
        row(api.starry ? 'Switch profile' : 'Signed in as', api.starry ? 'Choose who is watching. A profile with a PIN asks for it.' : 'Sign in as someone else.', { value: me, open: function () { if (api.starry) openProfiles('', false); else showDialog('Sign in as someone else?', [{ label: 'Stay' }, { label: 'Sign in again', fn: function () { api.logout(); stack = []; if (api.kind === 'plex') signIn(''); else account(''); } }]); } }),
        row('Sign out', 'This TV forgets your sign-in. Your library and progress stay on your server.', { open: function () { showDialog('Sign out of this TV?', [{ label: 'Stay signed in' }, { label: 'Sign out', fn: function () { player.stop(); api.logout(); stack = []; loginPage(''); } }]); } })
      ] },
      { name: 'Looks', help: 'Choose how each part of Starry looks on this TV.', looks: [
        look('Home', 'homeLook', 'sky', [['sky', HOME_LOOKS.sky, 'img/look-home-sky.jpg'], ['classic', HOME_LOOKS.classic, 'img/look-home-classic.jpg']]),
        look('Movies', 'movieLook', 'palace', [['palace', MOVIE_LOOKS.palace, 'img/look-movies-palace.jpg'], ['classic', MOVIE_LOOKS.classic, 'img/look-movies-classic.jpg']]),
        look('TV Shows', 'tvLook', 'boxes', [['boxes', TV_LOOKS.boxes, 'img/look-tv-boxes.jpg'], ['classic', TV_LOOKS.classic, 'img/look-tv-classic.jpg']]),
        look('Anime', 'animeLook', 'ink', [['ink', MANGA_LOOKS.ink, 'img/look-anime-ink.jpg'], ['paper', MANGA_LOOKS.paper, 'img/look-anime-paper.jpg'], ['classic', MANGA_LOOKS.classic, 'img/look-anime-classic.jpg']]),
        look('Music', 'musicLook', 'vinyl', [['vinyl', MUSIC_LOOKS.vinyl, 'img/look-music-vinyl.jpg'], ['classic', MUSIC_LOOKS.classic, 'img/look-music-classic.jpg']])
      ] },
      { name: 'Playback', help: 'How videos play on this TV.', rows: [
        row('Play next episode', 'Start the next episode after a short countdown.', pref('autoplay', true, ONOFF)),
        row('Live previews', 'Trailers play silently behind a title after a moment. Turn off on a slower TV.', pref('livePreview', true, ONOFF, function (on) { if (!on) liveClear(); })),
        row('Anime audio', 'SUB plays Japanese with subtitles, DUB plays English, when a title has that track.', pref('animeAudio', 'auto', Object.keys(ANIME_AUDIO).map(function (k) { return [k, ANIME_AUDIO[k]]; }))),
        row('Vinyl crackle', 'A soft needle sound when a record starts and ends.', pref('crackle', true, ONOFF)),
        row('Convert video', 'Always is slower to start but plays almost anything.', { options: [[false, 'When needed'], [true, 'Always']], get: function () { return !!prefs.compat; }, set: function (v) { prefs.compat = v; savePrefs(); } })
      ] },
      { name: 'Subtitles', help: 'When subtitles appear and how they look.', preview: function (box) {
        var img = h('img'); img.alt = ''; img.onerror = function () { img.style.visibility = 'hidden'; }; box.appendChild(img);
        safe(api.list({ IncludeItemTypes: 'Movie', SortBy: 'CommunityRating', SortOrder: 'Descending', Limit: 12 }), []).then(function (l) { var one = l.filter(hasBackdrop)[0]; if (one && document.body.contains(img)) art.set(img, api.image(one, true), 1180); });
      }, rows: [
        row('Subtitles', 'Automatic turns them on when the spoken language is not yours.', pref('subMode', 'auto', [['auto', 'Automatic'], ['always', 'Always on'], ['off', 'Off']])),
        row('Language', 'The language Starry looks for first.', pref('subLang', 'eng', LANG_CHOICES)),
        row('Size', 'How large the words appear.', pref('subSize', 'medium', cap(['small', 'medium', 'large', 'huge']))),
        row('Background', 'What sits behind the words.', pref('subBack', 'shadow', cap(['shadow', 'box', 'none']))),
        row('Colour', 'The colour of the words.', pref('subColor', 'white', cap(['white', 'yellow']))),
        row('Height', 'How high the words sit on the screen.', pref('subRaise', 'low', cap(['low', 'mid', 'high'])))
      ] },
      { name: 'Server and about', help: 'Your Starry server and this app.', rows: [
        row('Kind of server', 'Starry, Jellyfin, Emby or Plex.', { value: api.kindName(), open: function () { showDialog('Use another kind of server?', [{ label: 'Stay here' }, { label: 'Choose again', fn: otherKind }]); } }),
        row('Server', 'Connect this TV to a different server.', { value: api.server.replace(/^https?:\/\//, '').slice(0, 44), open: function () { showDialog('Connect to a different server?', [{ label: 'Stay here' }, { label: 'Change server', fn: function () { stack = []; changeServer(); } }]); } }),
        row('Refresh library', 'Reload Home and clear what this TV remembers about your server.', { open: function () { localIndex = null; if (vinyl) vinyl.forget(); stack = []; route = { name: 'home', params: {} }; render(); toast('Refreshed.'); } }),
        row('Starry & Midnight', 'Designed by Starry & Midnight. Arrows move, OK selects, Back goes back. ' + tizenName + '.', { value: VERSION })
      ] },
      { name: 'Add-ons', help: 'Extra ways to watch from the internet. Off unless you turn them on.', rows: [
        row('Internet streaming', 'Uses only accounts and links you add yourself. This app comes with none.', { options: [[false, 'Off'], [true, 'On']], get: function () { return D.on(); }, set: function (v) { D.set(v); refreshRail(); } }),
        row('Debrid accounts', 'Real-Debrid, AllDebrid, Premiumize, Debrid-Link and TorBox.', { value: Object.keys(D.accounts()).length ? Object.keys(D.accounts()).length + ' connected' : 'None', open: function () { if (!D.on()) { toast('Turn Internet streaming on first.'); return; } debridDialog(); } }),
        row('Add-on links', 'Links to add-ons you choose yourself.', { value: D.addons().length ? D.addons().length + ' added' : 'None', open: function () { if (!D.on()) { toast('Turn Internet streaming on first.'); return; } addonDialog(); } })
      ] }
    ];
    // The sample line uses the player's own subtitle styles, at the size of the small picture.
    function sample(el) {
      el.className = 'subtitle back-' + (prefs.subBack || 'shadow') + ' color-' + (prefs.subColor || 'white'); el.textContent = ''; el.style.fontSize = Math.round(SUB_SIZES[prefs.subSize || 'medium'] * 0.75) + 'px'; el.style.bottom = { low: 26, mid: 84, high: 150 }[prefs.subRaise || 'low'] + 'px';
      if (prefs.subMode !== 'off') el.appendChild(cueNode({ spa: 'Así se ven tus subtítulos.', fre: 'Voici vos sous-titres.', ger: 'So sehen deine Untertitel aus.', ita: 'Ecco i tuoi sottotitoli.', por: 'É assim que ficam suas legendas.', jpn: '字幕はこのように見えます。', kor: '자막은 이렇게 보입니다.', chi: '字幕看起来是这样的。' }[prefs.subLang] || 'This is how your subtitles look.', 'center'));
    }
    return night.settings(p, groups, sample);
  };

  /* ── Sign-in ── */
  /* Signing in is by profile only (and a PIN where the profile has one). There is no password screen. */
  function loginPage(message) { if (!api.starry) signIn(message || ''); else if (api.server) openProfiles(message || '', false); else serverScreen(message || ''); }
  function serverScreen(message) {
    epoch++; app.textContent = ''; rail = stage = null; window.__discoverMode = false; pinState = null;
    var wrap = h('div', 'login'), box = h('div', 'login-card'), logo = h('img'); logo.src = 'icon.png'; logo.alt = '';
    box.appendChild(logo); box.appendChild(h('h1', '', 'A good night starts here.')); box.appendChild(h('p', '', 'Enter the address of Starry on your PC, then choose who is watching.'));
    var label = h('label', '', 'Starry server address'), input = h('input', 'f'); input.type = 'url'; input.value = api.server || DEFAULT_SERVER; input.setAttribute('autocomplete', 'off'); input.setAttribute('spellcheck', 'false'); input.setAttribute('aria-label', 'Starry server address');
    var err = h('p', 'form-error', message || ''), connect = button('Connect', function () {
      err.textContent = ''; try { api.setServer(input.value); } catch (e) { err.textContent = e.message; input.focus(); return; }
      var done = busy('Connecting…'); findReachableServer(api.server, 6000).then(function (found) { done(); if (found) openProfiles('', false); else { err.textContent = 'Cannot reach Starry there. Keep the PC on and check the address.'; input.focus(); } });
    }, 'primary');
    input.onkeydown = function (e) { if (e.keyCode === 13) connect.onclick(); };
    box.appendChild(label); box.appendChild(input); box.appendChild(err); var actions = h('div'); actions.appendChild(connect); actions.appendChild(button('Another kind of server', otherKind)); actions.appendChild(button('Find my PC', function () {
      err.textContent = ''; var done = busy('Looking for your PC on the network…'); findOnNetwork(homeNetworks(true)).then(function (found) { done(); if (found) openProfiles('', false); else { err.textContent = 'No Starry server found. Keep the PC on and on the same network as this TV.'; input.focus(); } });
    }));  box.appendChild(actions);
    wrap.appendChild(box); app.appendChild(wrap); input.focus();
  }
  /* Profiles could not be opened: say why, and offer a retry, another server, or Discover. */
  function profileProblem(message) {
    if (!api.starry) { serverProblem(message); return; }
    var box = pfScreen(function (b) { b.appendChild(h('h1', 'pf-title', 'Cannot open profiles')); b.appendChild(h('p', 'pf-wait', message)); });
    var actions = h('div', 'pf-actions'), first = button('Try again', function () { openProfiles('', false); }, 'primary'); actions.appendChild(first);
    actions.appendChild(button('Change server', function () { serverScreen(''); }));  box.appendChild(actions); first.focus();
  }

  /* ── Subtitles: fetched from the server as WebVTT and drawn by the app, so every format looks the same ── */
  var LANGS = { eng: 'English', jpn: 'Japanese', spa: 'Spanish', fre: 'French', fra: 'French', ger: 'German', deu: 'German', ita: 'Italian', por: 'Portuguese', rus: 'Russian', kor: 'Korean', chi: 'Chinese', zho: 'Chinese', ara: 'Arabic', hin: 'Hindi', tur: 'Turkish', pol: 'Polish', dut: 'Dutch', nld: 'Dutch', swe: 'Swedish', nor: 'Norwegian', dan: 'Danish', fin: 'Finnish', heb: 'Hebrew', tha: 'Thai', vie: 'Vietnamese', ind: 'Indonesian', und: 'Unknown', ell: 'Greek', gre: 'Greek', hun: 'Hungarian', ces: 'Czech', cze: 'Czech', ron: 'Romanian', rum: 'Romanian', bul: 'Bulgarian', hrv: 'Croatian', srp: 'Serbian', slv: 'Slovenian', ukr: 'Ukrainian', fas: 'Persian', per: 'Persian', urd: 'Urdu', ben: 'Bengali', msa: 'Malay', may: 'Malay', fil: 'Filipino', tgl: 'Filipino', cat: 'Catalan', slk: 'Slovak', slo: 'Slovak', est: 'Estonian', lav: 'Latvian', lit: 'Lithuanian', isl: 'Icelandic', ice: 'Icelandic', afr: 'Afrikaans', sqi: 'Albanian', alb: 'Albanian', bos: 'Bosnian', mkd: 'Macedonian', mac: 'Macedonian', tam: 'Tamil', tel: 'Telugu', mal: 'Malayalam', pob: 'Portuguese (Brazil)', zht: 'Chinese (Traditional)', zhc: 'Chinese' };
  var TEXT_CODECS = /^(subrip|srt|ass|ssa|webvtt|mov_text|text|ttml|subviewer|microdvd)$/i;
  var SUB_SIZES = { small: 38, medium: 46, large: 56, huge: 68 }, SUB_RAISE = { low: 92, mid: 170, high: 260 };
  var subs = { cues: [], lo: 0, stream: null, cache: {}, signature: '', seq: 0, preview: false, delay: 0 };
  function langName(code) { var c = String(code || '').toLowerCase(); return LANGS[c] || (c ? c.toUpperCase() : 'Unknown language'); }
  function isTextSub(s) { return s.IsTextSubtitleStream === true || s.IsExternal === true || TEXT_CODECS.test(s.Codec || ''); }
  function subLabel(s) {
    var title = String(s.Title || ''), extra = [];
    if (s.IsForced || /forced/i.test(title)) extra.push('Forced'); if (/sdh|hearing/i.test(title)) extra.push('SDH'); if (/sign|song/i.test(title)) extra.push('Signs & songs'); if (s._url && title) extra.push(title.replace(/\.(srt|ass|vtt)$/i, '').replace(/[._]+/g, ' ').slice(0, 30)); else if (s.IsExternal) extra.push('File');
    return langName(s.Language) + (extra.length ? '  ·  ' + extra.join('  ·  ') : '');
  }
  function toSeconds(stamp) { var p = stamp.replace(',', '.').split(':').map(Number), n = p.length; return (n === 3 ? p[0] * 3600 : 0) + p[n - 2] * 60 + p[n - 1]; }
  function parseVtt(text) {
    var cues = [], blocks = String(text || '').replace(/\r/g, '').split(/\n\n+/);
    blocks.forEach(function (block) {
      var lines = block.split('\n'), at = lines[0].indexOf('-->') < 0 ? 1 : 0, m = /((?:\d+:)?\d+:\d+[.,]\d+)\s+-->\s+((?:\d+:)?\d+:\d+[.,]\d+)(.*)/.exec(lines[at] || '');
      if (!m) return; var body = lines.slice(at + 1).join('\n').trim(); if (!body) return;
      var cue = { s: toSeconds(m[1]), e: toSeconds(m[2]), t: body, top: false, align: 'center' }, line = /line:(\d+)%/.exec(m[3]), align = /align:(\w+)/.exec(m[3]);
      if (line && +line[1] <= 40) cue.top = true; if (align) cue.align = /left|start/.test(align[1]) ? 'left' : /right|end/.test(align[1]) ? 'right' : 'center';
      cues.push(cue);
    });
    return cues.sort(function (a, b) { return a.s - b.s; });
  }
  function cueNode(text, align) {
    var box = h('div', 'cue'), current = box, trail = [];
    box.style.textAlign = align;
    String(text).split(/(<\/?[a-zA-Z][^>]*>|\n)/).forEach(function (part) {
      if (!part) return;
      if (part === '\n') { current.appendChild(document.createElement('br')); return; }
      var tag = /^<(\/?)([a-zA-Z]+)/.exec(part);
      if (tag) {
        var name = tag[2].toLowerCase(); if (!/^(i|b|u)$/.test(name)) return;
        if (tag[1]) { if (trail.length) { trail.pop(); current = trail.length ? trail[trail.length - 1] : box; } }
        else { var span = document.createElement(name); current.appendChild(span); trail.push(span); current = span; }
        return;
      }
      current.appendChild(document.createTextNode(part.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')));
    });
    return box;
  }
  function styleSubs() {
    var low = document.getElementById('p-sub'), top = document.getElementById('p-sub-top'); if (!low) return;
    var size = SUB_SIZES[prefs.subSize || 'medium'], cls = ' back-' + (prefs.subBack || 'shadow') + ' color-' + (prefs.subColor || 'white');
    low.className = 'subtitle' + cls; top.className = 'subtitle sub-top' + cls; low.style.fontSize = top.style.fontSize = size + 'px'; placeSubs();
  }
  function placeSubs() {
    var low = document.getElementById('p-sub'), top = document.getElementById('p-sub-top'); if (!low) return;
    var base = SUB_RAISE[prefs.subRaise || 'low'];
    low.style.bottom = (P.uiOn ? Math.max(base, 330) : base) + 'px'; top.style.top = (P.uiOn ? 200 : 80) + 'px';
  }
  function paintSubs() {
    var low = document.getElementById('p-sub'), top = document.getElementById('p-sub-top'); if (!low) return;
    var active = [], t = player.now() - subs.delay;
    if (subs.preview) active = [{ s: 0, e: 1, t: 'This is how subtitles will look.\nYou can change the size, colour and height.', top: false, align: 'center' }];
    else if (subs.cues.length) {
      if (t < subs.lastT - 1) subs.lo = 0; subs.lastT = t;
      while (subs.lo < subs.cues.length && subs.cues[subs.lo].e <= t) subs.lo++;
      for (var i = subs.lo; i < subs.cues.length && subs.cues[i].s <= t; i++) if (subs.cues[i].e > t) active.push(subs.cues[i]);
    }
    var signature = active.map(function (c) { return c.s + c.t; }).join('|');
    if (signature === subs.signature) return; subs.signature = signature; low.textContent = ''; top.textContent = '';
    active.forEach(function (c) { (c.top ? top : low).appendChild(cueNode(c.t, c.align)); });
  }
  // Pulling the words out of a big file can outlast one request; the server keeps working, so ask again before giving up.
  function fetchSubs(item, stream, done, tries) {
    var key = item.Id + ':' + stream.Index; if (subs.cache[key]) { done(null, subs.cache[key]); return; }
    var xhr = new XMLHttpRequest(); xhr.timeout = 40000;
    if (stream._url) xhr.open('GET', stream._url);   // an online subtitle file (the plugin's host allows direct download)
    else { xhr.open('GET', api.subtitleUrl(item, stream, player.source)); if (api.starry) xhr.setRequestHeader('X-Emby-Token', api.token); }
    xhr.onload = function () { if (xhr.status !== 200) { done(new Error('status ' + xhr.status)); return; } subs.cache[key] = parseVtt(xhr.responseText); done(null, subs.cache[key]); };
    xhr.onerror = xhr.ontimeout = function () { if ((tries || 0) < 3 && lastItem === item) setTimeout(function () { if (lastItem === item) fetchSubs(item, stream, done, (tries || 0) + 1); }, 1500); else done(new Error('network')); }; xhr.send();
  }
  function chooseSubtitle(stream, quiet) {
    var item = lastItem, mine = ++subs.seq; subs.stream = stream; subs.cues = []; subs.lo = 0; subs.signature = ''; paintSubs(); refreshButtons();
    if (!stream) { if (!quiet) toast('Subtitles off'); return; }
    prefs.lastSubLang = stream.Language || ''; savePrefs();
    fetchSubs(item, stream, function (error, cues) {
      if (mine !== subs.seq) return;
      if (error) { subs.stream = null; refreshButtons(); toast('Those subtitles could not be loaded.'); return; }
      subs.cues = cues; subs.lo = 0; if (!quiet) toast('Subtitles: ' + subLabel(stream));
      if (!cues.length) toast('This subtitle track has no text.');
    });
  }
  /* SUB / DUB: anime plays the track you chose in the Anime section. A title without that track plays as it is. */
  var animeSeries = null;
  function animeIds() {
    if (animeSeries) return animeSeries; var parents = libs.filter(function (l) { return libType(l) === 'anime'; });
    animeSeries = Promise.all(parents.map(function (l) { return safe(api.list({ ParentId: l.Id, IncludeItemTypes: 'Series', Limit: 1000, Fields: 'IsAnime' }), []); })).then(function (lists) { var map = {}; [].concat.apply([], lists).forEach(function (s) { map[s.Id] = 1; }); return map; });
    return animeSeries;
  }
  function applyAnimeAudio(source, item) {
    var want = prefs.animeAudio; if ((want !== 'sub' && want !== 'dub') || !item.SeriesId || player.audioIndex !== null) return;
    animeIds().then(function (map) {
      if (!map[item.SeriesId] || player.item !== item || player.audioIndex !== null) return;
      var tracks = (source.MediaStreams || []).filter(function (s) { return s.Type === 'Audio'; }); if (tracks.length < 2) return;
      var test = want === 'sub' ? /^(ja|jpn)/i : /^(en|eng)/i, match = tracks.filter(function (s) { return test.test(s.Language || ''); })[0], playing = tracks.filter(function (s) { return s.IsDefault; })[0] || tracks[0];
      if (match && match.Index !== playing.Index) setTimeout(function () { if (player.item === item) player.setAudio(match.Index); }, 0);
    });
  }
  function audioOf(source) {
    var audio = (source.MediaStreams || []).filter(function (s) { return s.Type === 'Audio'; });
    if (player.audioIndex !== null) { var chosen = audio.filter(function (s) { return s.Index === player.audioIndex; })[0]; if (chosen) return chosen; }
    return audio.filter(function (s) { return /^(en|eng)/i.test(s.Language || ''); })[0] || audio.filter(function (s) { return s.IsDefault; })[0] || audio[0] || null;
  }
  /* Subtitles on their own: when the language you hear is not your language, pick yours; forced-only otherwise. */
  function autoSubtitle(source) {
    var mode = prefs.subMode || 'auto', want = prefs.subLang || 'eng', all = (source.MediaStreams || []).filter(function (s) { return s.Type === 'Subtitle' && isTextSub(s); });
    if (mode === 'off' || !all.length) { chooseSubtitle(null, true); return; }
    var mine = all.filter(function (s) { return s.Language === want || (want === 'eng' && /^en/i.test(s.Language || '')); });
    var full = mine.filter(function (s) { return !s.IsForced && !/forced|sign|song/i.test(s.Title || ''); })[0] || mine.filter(function (s) { return !s.IsForced; })[0] || mine[0];
    var forced = mine.filter(function (s) { return s.IsForced || /forced/i.test(s.Title || ''); })[0];
    var heard = audioOf(source), sameLanguage = heard && (heard.Language === want || (want === 'eng' && /^en/i.test(heard.Language || '')));
    if (mode === 'always') chooseSubtitle(full || mine[0] || all[0], true);
    else if (!sameLanguage && heard) chooseSubtitle(full || all[0] && null, true);
    else chooseSubtitle(forced || null, true);
  }

  /* ── The player screen ── */
  var PICON = {
    play: 'M8 5v14l11-7z', pause: 'M7 5h3.5v14H7z M13.5 5H17v14h-3.5z', rew: 'M12 5L4 12l8 7V5z M20 5l-8 7 8 7V5z', fwd: 'M12 5l8 7-8 7V5z M4 5l8 7-8 7V5z',
    next: 'M6 5l9 7-9 7V5z M17 5h2.5v14H17z', list: 'M4 7h16 M4 12h16 M4 17h10', audio: 'M5 9v6h3.5l5 4V5l-5 4H5z M17 8.5a5 5 0 0 1 0 7', cc: 'M3 6h18v12H3z M8 11.5a2 2 0 1 0 0 1 M15 11.5a2 2 0 1 0 0 1',
    speed: 'M4 17a8 8 0 1 1 16 0 M12 17l4-5', info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 11v5 M12 8v.5', stop: 'M6 6h12v12H6z'
  };
  var FILLED = { play: 1, pause: 1, next: 1, rew: 1, fwd: 1, stop: 1 };
  function pbtn(name, label, fn, id, large) {
    var b = focusable(h('button', 'pbtn' + (large ? ' big' : ''))); if (id) b.id = id; b.setAttribute('aria-label', label);
    var span = h('span'); span.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"' + (FILLED[name] ? ' class="fill"' : '') + '><path d="' + PICON[name] + '"/></svg>'; b.appendChild(span.firstChild); b.appendChild(h('span', 'pl', label));
    b.onclick = fn; return b;
  }
  function setIcon(button, name) { var p = button.querySelector('path'); if (p) p.setAttribute('d', PICON[name]); }
  var P = { uiOn: true, item: null, next: null, nextTimer: null, nextDismissed: false, trick: null, pending: null, pendingTimer: null, lastScrub: 0, introDone: false, creditsDone: false, credits: null };
  var player = new StarryPlayer(api, {
    loading: function (item) {
      document.body.classList.add('playing');
      if (item.Type === 'Audio' && vinyl && vinyl.on()) { P.item = item.Id; vinyl.loading(item); return; }
      if (!app.querySelector('.player') || P.item !== item.Id) { P.item = item.Id; playerScreen(item); status(item.Type === 'Audio' ? 'Getting your music ready…' : 'Getting your video ready…', true); }
      else status('', true);   // seeking or switching audio: just the spinner
    },
    source: function (source, item) { if (!P.sourceSeen || P.sourceSeen !== item.Id) { P.sourceSeen = item.Id; if (item.directUrl) { if (item.remote) remoteSubtitles(source, item); } else { autoSubtitle(source); applyAnimeAudio(source, item); } } refreshButtons(); },
    ready: function () { status('', false); showControls(); lookForExtras(); refreshButtons(); },
    buffering: function (on) { var s = document.getElementById('p-spin'); if (s) s.style.display = on ? 'block' : 'none'; },
    time: function (seconds, duration, paused) { if (vinyl && vinyl.active()) vinyl.time(seconds, duration, paused); paintTime(seconds, duration, paused); paintSubs(); },
    ended: function () { if (vinyl && vinyl.active()) vinyl.ended(); else playNext(); },
    error: function (text) { if (retryRemote()) return; leavePlayer(); showDialog('That did not play', [{ text: text }, { label: 'Try compatibility playback', primary: true, fn: function () { playItem(lastItem, 0, true); } }, { label: 'Back' }]); },
    notice: toast
  });
  setInterval(function () { if (!window.__discoverMode && document.body.classList.contains('playing')) { paintSubs(); if (player.ready) paintNow(); } }, 120);
  function status(text, spin) { var el = document.getElementById('p-status'), s = document.getElementById('p-spin'); if (el) el.textContent = text; if (s) s.style.display = spin || player.waiting ? 'block' : 'none'; }
  function playItem(item, seconds, compat) { queue = []; queueAt = -1; startPlayback(item, seconds, compat); }
  function playTracks(tracks, at) { if (vinyl && vinyl.on()) { vinyl.begin(tracks, at); return; } queue = tracks.slice(); queueAt = at; startPlayback(queue[at], 0); }
  function startPlayback(item, seconds, compat) {
    lastItem = item; P.item = null; P.sourceSeen = null; P.next = null; P.nextDismissed = false; P.credits = null; P.introDone = false; P.trick = null; P.pending = null; introRange = null; subs.cache = {}; subs.delay = 0; hideNext();
    player.open(item, seconds || 0, compat || prefs.compat);
  }
  function playNext() {
    var item = lastItem; hideNext();
    if (queue.length && queueAt + 1 < queue.length) { queueAt++; startPlayback(queue[queueAt], queue.resume ? resumeSeconds(queue[queueAt]) : 0); return; }
    if (item && item.Type === 'Episode' && P.next && prefs.autoplay !== false) { startNext(P.next); return; }
    leavePlayer(true);
  }
  function playQueue(items) { queue = items.slice(); queue.resume = true; queueAt = 0; startPlayback(queue[0], resumeSeconds(queue[0])); }
  function startNext(next) {
    if (queue.resume && queue[queueAt + 1] === next) { playNext(); return; }
    toast('Next: ' + next.Name);
    if (next.remoteNext) { var r = lastItem.remote; discoverPlay(r.meta, r.tab, next.remoteNext); } else startPlayback(next, 0);
  }
  /* Subtitles for a Discover title come from your OpenSubtitles plugin; your language first, then English, then a few others. */
  function remoteSubtitles(source, item) {
    autoSubtitle(source);
    loadStreaming().then(function (cfg) {
      var r = item.remote, addons = cfg.addons.filter(function (a) { return supports(a.manifest, 'subtitles', r.type, r.id); }).slice(0, 2);
      if (!addons.length) return null;
      return Promise.all(addons.map(function (a) { return safe(api.addon(addonBase(a) + '/subtitles/' + encodeURIComponent(r.type) + '/' + encodeURIComponent(r.id) + '.json'), null); })).then(function (lists) {
        if (lastItem !== item) return;
        var want = prefs.subLang || 'eng', perLanguage = {}, found = [];
        lists.forEach(function (l) { ((l && l.subtitles) || []).forEach(function (e) { if (e && e.url && e.lang) found.push(e); }); });
        found.sort(function (a, b) { return (b.lang === want) - (a.lang === want) || (b.lang === 'eng') - (a.lang === 'eng'); });
        var out = []; found.forEach(function (e) {
          var limit = e.lang === want || e.lang === 'eng' ? 8 : 2; perLanguage[e.lang] = (perLanguage[e.lang] || 0) + 1; if (perLanguage[e.lang] > limit || out.length >= 40) return;
          out.push({ Index: 'x' + out.length, Type: 'Subtitle', Language: e.lang, Title: e.subtitleFileName || e.movieReleaseName || '', Codec: 'subrip', IsExternal: true, IsForced: false, _url: e.url });
        });
        if (!out.length) return;
        source.MediaStreams = (source.MediaStreams || []).concat(out); if (!subs.stream) autoSubtitle(source); refreshButtons();
      });
    }).catch(function () {});
  }
  function lookForExtras() {
    var item = lastItem; if (!item) return;
    if (item.directUrl && !item.remote) return;
    if (item.remote) {
      var list = item.remote.video ? sortedVideos(item.remote.meta) : [], at = -1; list.forEach(function (v, n) { if (item.remote.video && v.id === item.remote.video.id) at = n; });
      var nv = at >= 0 ? list[at + 1] : null; if (nv && !(nv.released && Date.parse(nv.released) > Date.now())) P.next = { Name: nv.title || nv.name || 'Episode ' + (nv.episode || nv.number), ParentIndexNumber: nv.season || 1, IndexNumber: nv.episode || nv.number || 0, remoteNext: nv };
      refreshButtons(); return;
    }
    if (item.Type === 'Episode') {
      api.introSkip(item.Id).then(function (info) { if (lastItem === item && info) { introRange = info.intro || null; P.credits = info.credits || null; } });
      if (item.SeriesId) safe(api.episodes(item.SeriesId), []).then(function (eps) { if (lastItem !== item) return; var at = -1; eps.forEach(function (e, n) { if (e.Id === item.Id) at = n; }); P.next = queue.resume && queue[queueAt] === item ? queue[queueAt + 1] || null : at >= 0 && eps[at + 1] ? eps[at + 1] : null; refreshButtons(); });
    }
    if (item.Type !== 'Audio' && api.starry && !item.directUrl) safe(api.request('/Starry/Trickplay/' + encodeURIComponent(item.Id)), null).then(function (plan) { if (lastItem === item && plan && plan.state === 'ready' && plan.url) P.trick = plan; });
  }
  function leavePlayer(reopen) {
    clearTimeout(controlsTimer); clearInterval(P.nextTimer); document.body.classList.remove('playing'); closeDialog();
    var p = app.querySelector('.player'); if (p) p.remove(); P.item = null;
    if (stage) { stage.style.display = ''; rail.style.display = ''; if (reopen && route) render(); else { if (route && (route.name === 'detail' || route.name === 'episodes' || route.name === 'evening' || (route.name === 'home' && stage.querySelector('.sk-home')) || (route.name === 'library' && route.params.set && stage.querySelector('.mp')))) { if (lastContent && (route.name === 'episodes' || (lastContent.closest('.bx') && /^ep:/.test(lastContent.getAttribute('data-key') || '')))) restoring = { key: lastContent.getAttribute('data-key'), scroll: 0 }; render(); } else { var again = stage.querySelector('.vy') && lastContent && stage.contains(lastContent) ? lastContent : stage.querySelector('.f'); if (again) again.focus(); } } }
  }
  function stopPlayback() { player.stop(); leavePlayer(false); }
  function playerScreen(item) {
    var old = app.querySelector('.player'); if (old) old.remove(); closeDialog(); if (stage) { stage.style.display = 'none'; rail.style.display = 'none'; }
    var screen = h('div', 'player' + (item.Type === 'Audio' ? ' audio' : ''));
    var low = h('div', 'subtitle'), top = h('div', 'subtitle sub-top'); low.id = 'p-sub'; top.id = 'p-sub-top'; screen.appendChild(top); screen.appendChild(low);
    if (item.Type === 'Audio') {
      var art = h('div', 'audio-art'); art.appendChild(pictureBox(api.image(item), item.Name, 'poster')); art.lastChild.style.height = '420px'; art.lastChild.style.width = '420px';
      art.appendChild(h('h1', '', item.Name)); art.appendChild(h('p', '', item.AlbumArtist || (item.Artists || []).join(', '))); screen.appendChild(art);
    }
    var center = h('div', 'p-center'), spin = h('div', 'spinner'); spin.id = 'p-spin'; var st = h('div', 'p-status'); st.id = 'p-status'; center.appendChild(spin); center.appendChild(st); screen.appendChild(center);
    /* top: what you are watching */
    var topbar = h('div', 'p-top'); topbar.id = 'p-top'; var head = h('div');
    head.appendChild(h('div', 'kicker', item.SeriesName ? item.SeriesName : item.Type === 'Audio' ? 'Now playing' : 'Movie'));
    head.appendChild(h('h2', '', item.Type === 'Episode' ? 'S' + (item.ParentIndexNumber || 1) + ' E' + (item.IndexNumber || '?') + ' · ' + item.Name : item.Name)); topbar.appendChild(head);
    var ends = h('div', 'p-ends'); ends.id = 'p-ends'; topbar.appendChild(ends); screen.appendChild(topbar);
    /* extras: skip intro, up next */
    var skip = button('Skip intro', function () { if (introRange) player.seekTo(introRange.end + 0.2); }, 'primary'); skip.id = 'p-skip'; skip.classList.add('skip'); skip.hidden = true; screen.appendChild(skip);
    var next = h('div', 'upnext'); next.id = 'p-next'; next.hidden = true; screen.appendChild(next);
    /* bottom: scrub bar and buttons */
    var controls = h('div', 'controls'); controls.id = 'p-controls';
    var seek = focusable(h('div', 'scrub')); seek.id = 'p-seek'; seek.setAttribute('role', 'slider'); seek.setAttribute('aria-label', 'Seek');
    var track = h('div', 'scrub-track'), fill = h('i', 'scrub-fill'), knob = h('b', 'scrub-knob'), bubble = h('div', 'bubble'), thumb = h('div', 'bubble-thumb'), btime = h('div', 'bubble-time');
    fill.id = 'p-bar'; knob.id = 'p-knob'; bubble.id = 'p-bubble'; thumb.id = 'p-thumb'; btime.id = 'p-btime'; bubble.hidden = true; bubble.appendChild(thumb); bubble.appendChild(btime);
    track.appendChild(fill); track.appendChild(knob); seek.appendChild(track); seek.appendChild(bubble); controls.appendChild(seek);
    var times = h('div', 'scrub-times'), elapsed = h('span', '', '0:00'), left = h('span', '', ''); elapsed.id = 'p-elapsed'; left.id = 'p-left'; times.appendChild(elapsed); times.appendChild(left); controls.appendChild(times);
    var row = h('div', 'p-row'), a = h('div', 'p-left-group'), b = h('div', 'p-right-group');
    var pause = pbtn('pause', 'Pause', function () { player.toggle(); showControls(); }, 'p-pause', true); a.appendChild(pause);
    a.appendChild(pbtn('rew', '10 sec', function () { player.seek(-10); showControls(); }, 'p-rew')); a.appendChild(pbtn('fwd', '10 sec', function () { player.seek(10); showControls(); }, 'p-fwd'));
    var nextBtn = pbtn('next', 'Next', function () { if (P.next) startNext(P.next); else if (queue.length && queueAt + 1 < queue.length) playNext(); }, 'p-nextbtn'); nextBtn.hidden = true; a.appendChild(nextBtn);
    if (item.Type === 'Episode') b.appendChild(pbtn('list', 'Episodes', episodesDialog, 'p-eps'));
    if (item.Type !== 'Audio') { b.appendChild(pbtn('audio', 'Audio', audioDialog, 'p-audio')); b.appendChild(pbtn('cc', 'Subtitles', subtitleDialog, 'p-cc')); b.appendChild(pbtn('speed', 'Speed', speedDialog, 'p-speed')); }
    b.appendChild(pbtn('info', 'Info', infoDialog, 'p-info')); b.appendChild(pbtn('stop', 'Stop', stopPlayback, 'p-stop'));
    row.appendChild(a); row.appendChild(b); controls.appendChild(row); screen.appendChild(controls); app.appendChild(screen); styleSubs(); pause.focus();
  }
  function refreshButtons() {
    var nextBtn = document.getElementById('p-nextbtn'); if (nextBtn) nextBtn.hidden = !(P.next || (queue.length && queueAt + 1 < queue.length));
    var cc = document.getElementById('p-cc'); if (cc) cc.classList.toggle('lit', !!subs.stream);
    var pause = document.getElementById('p-pause'); if (pause) { setIcon(pause, player.paused ? 'play' : 'pause'); pause.lastChild.textContent = player.paused ? 'Play' : 'Pause'; }
  }
  function paintTime(seconds, duration, paused) {
    var pause = document.getElementById('p-pause'); if (pause) { setIcon(pause, paused ? 'play' : 'pause'); pause.lastChild.textContent = paused ? 'Play' : 'Pause'; }
    if (paused) showControls();
    paintNow();
    // skip intro, and up next near the end
    var skip = document.getElementById('p-skip'); if (skip) { var inside = introRange && seconds >= introRange.start && seconds < introRange.end - 1; skip.hidden = !inside; }
    if (P.next && !P.nextDismissed && duration > 0 && lastItem && lastItem.Type === 'Episode') {
      var begins = P.credits && P.credits.start > duration * 0.5 ? P.credits.start : duration - 28;
      if (seconds >= begins && seconds < duration - 1 && !P.nextTimer) showNext();
    }
  }
  function paintNow() {
    var t = P.pending !== null ? P.pending : player.now(), duration = player.duration || 0;
    var bar = document.getElementById('p-bar'), knob = document.getElementById('p-knob'), pct = duration ? Math.max(0, Math.min(100, t / duration * 100)) : 0;
    if (bar) bar.style.width = pct + '%'; if (knob) knob.style.left = pct + '%';
    var el = document.getElementById('p-elapsed'), left = document.getElementById('p-left'), ends = document.getElementById('p-ends');
    if (el) el.textContent = clock(t); if (left) left.textContent = duration ? '-' + clock(Math.max(0, duration - t)) : '';
    if (ends && duration) { var done = new Date(Date.now() + Math.max(0, duration - t) * 1000 / (player.rate || 1)); ends.textContent = 'Ends at ' + done.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
    var bubble = document.getElementById('p-bubble');
    if (bubble && !bubble.hidden && duration) {
      bubble.style.left = Math.max(5, Math.min(95, pct)) + '%'; document.getElementById('p-btime').textContent = clock(t);
      var thumb = document.getElementById('p-thumb'), plan = P.trick;
      if (thumb && plan) {
        var index = Math.min(plan.count - 1, Math.max(0, Math.floor(t / plan.interval))), col = index % plan.columns, rowIndex = Math.floor(index / plan.columns);
        thumb.style.display = 'block'; thumb.style.width = plan.width + 'px'; thumb.style.height = plan.height + 'px';
        thumb.style.backgroundImage = 'url(' + api.server + plan.url + '?api_key=' + encodeURIComponent(api.token) + ')'; thumb.style.backgroundPosition = '-' + col * plan.width + 'px -' + rowIndex * plan.height + 'px';
      } else if (thumb) thumb.style.display = 'none';
    }
  }
  function scrub(direction) {
    var duration = player.duration; if (!duration || !player.ready) return;
    var quick = Date.now() - P.lastScrub < 380; P.lastScrub = Date.now();
    var base = P.pending !== null ? P.pending : player.now(); P.pending = Math.max(0, Math.min(duration - 1, base + direction * (quick ? 30 : 10)));
    var bubble = document.getElementById('p-bubble'); if (bubble) bubble.hidden = false; paintNow(); showControls();
    clearTimeout(P.pendingTimer); P.pendingTimer = setTimeout(commitScrub, 900);
  }
  function commitScrub() {
    clearTimeout(P.pendingTimer); var target = P.pending; P.pending = null; var bubble = document.getElementById('p-bubble'); if (bubble) bubble.hidden = true;
    if (target !== null) { subs.lo = 0; player.seekTo(target); }
  }
  function showNext() {
    var box = document.getElementById('p-next'); if (!box || !P.next) return; var left = 10, ep = P.next;
    box.hidden = false; box.textContent = '';
    box.appendChild(h('div', 'kicker', 'Up next')); box.appendChild(h('div', 'un-title', 'S' + (ep.ParentIndexNumber || 1) + ' E' + (ep.IndexNumber || '?') + ' · ' + ep.Name));
    var count = h('div', 'un-count'); box.appendChild(count); var actions = h('div');
    actions.appendChild(button('Play now', function () { hideNext(); startNext(ep); }, 'primary')); actions.appendChild(button('Cancel', function () { P.nextDismissed = true; hideNext(); }));
    box.appendChild(actions); count.textContent = 'Starting in ' + left + 's';
    if (prefs.autoplay === false) count.textContent = ''; else P.nextTimer = setInterval(function () { left--; count.textContent = 'Starting in ' + left + 's'; if (left <= 0) { clearInterval(P.nextTimer); P.nextTimer = null; hideNext(); playNext(); } }, 1000);
    if (!P.nextTimer) P.nextTimer = -1; showControls();
  }
  function hideNext() { clearInterval(P.nextTimer); P.nextTimer = null; var box = document.getElementById('p-next'); if (box) box.hidden = true; }
  function showControls() {
    var el = document.getElementById('p-controls'), top = document.getElementById('p-top'); if (!el) return; el.classList.remove('hide'); if (top) top.classList.remove('hide'); P.uiOn = true; placeSubs(); clearTimeout(controlsTimer);
    if (player.ready && !player.paused && !openDialog && P.pending === null) controlsTimer = setTimeout(function () { el.classList.add('hide'); if (top) top.classList.add('hide'); P.uiOn = false; placeSubs(); var s = document.getElementById('p-skip'), n = document.getElementById('p-next'); if (s && !s.hidden) s.focus(); else if (n && !n.hidden) n.querySelector('.f').focus(); }, 5500);
  }

  /* ── Player menus ── */
  function audioDialog() {
    var source = player.source; if (!source) return; var audio = (source.MediaStreams || []).filter(function (s) { return s.Type === 'Audio'; }), heard = audioOf(source), entries = [];
    audio.forEach(function (s) {
      var label = langName(s.Language) + (s.Title && !/^(und|unknown)$/i.test(s.Title) && s.Title.toLowerCase() !== langName(s.Language).toLowerCase() ? '  ·  ' + s.Title : '') + '  ·  ' + String(s.Codec || '').toUpperCase() + (s.Channels ? ' ' + (s.Channels > 2 ? s.Channels - 1 + '.1' : s.Channels === 2 ? 'Stereo' : 'Mono') : '');
      entries.push({ label: (heard && heard.Index === s.Index ? '✓  ' : '') + label, primary: heard && heard.Index === s.Index, fn: function () { if (heard && heard.Index === s.Index) return; toast('Audio: ' + langName(s.Language)); player.setAudio(s.Index); } });
    });
    if (!audio.length) entries.push({ text: 'This video has one audio track.' }); entries.push({ label: 'Close' });
    showDialog('Audio', entries, Math.max(0, audio.indexOf(heard)));
  }
  function subtitleDialog() {
    var source = player.source; if (!source) return; var all = (source.MediaStreams || []).filter(function (s) { return s.Type === 'Subtitle'; }), text = all.filter(isTextSub), images = all.length - text.length, entries = [];
    entries.push({ label: (!subs.stream ? '✓  ' : '') + 'Off', primary: !subs.stream, fn: function () { chooseSubtitle(null); } });
    var seenLabels = {};
    text.forEach(function (s) { var on = subs.stream && subs.stream.Index === s.Index, name = subLabel(s); seenLabels[name] = (seenLabels[name] || 0) + 1; if (seenLabels[name] > 1) name += '  (' + seenLabels[name] + ')'; entries.push({ label: (on ? '✓  ' : '') + name, primary: on, fn: function () { chooseSubtitle(s); } }); });
    if (images) entries.push({ text: images + (images === 1 ? ' picture-based track is' : ' picture-based tracks are') + ' not available on the TV.' });
    entries.push({ label: 'Timing…', fn: timingDialog, keepOpen: true }); entries.push({ label: 'Appearance…', fn: appearanceDialog, keepOpen: true }); entries.push({ label: 'Close' });
    var at = 0; text.forEach(function (t, n) { if (subs.stream && subs.stream.Index === t.Index) at = n + 1; }); showDialog('Subtitles', entries, at);
  }
  function cycle(list, key, fallback) { var at = list.indexOf(prefs[key] || fallback); prefs[key] = list[(at + 1) % list.length]; savePrefs(); styleSubs(); subs.signature = ''; paintSubs(); }
  var CAP = { small: 'Small', medium: 'Medium', large: 'Large', huge: 'Extra large', shadow: 'Shadow', box: 'Dark box', none: 'Plain', white: 'White', yellow: 'Yellow', low: 'Low', mid: 'Raised', high: 'High' };
  function appearanceDialog() {
    subs.preview = true; subs.signature = ''; paintSubs();
    var rows = [['Size', 'subSize', ['small', 'medium', 'large', 'huge'], 'medium'], ['Background', 'subBack', ['shadow', 'box', 'none'], 'shadow'], ['Colour', 'subColor', ['white', 'yellow'], 'white'], ['Height', 'subRaise', ['low', 'mid', 'high'], 'low']];
    var entries = rows.map(function (r) { return { label: r[0] + ':  ' + CAP[prefs[r[1]] || r[3]], keepOpen: true, fn: function (b) { cycle(r[2], r[1], r[3]); b.textContent = r[0] + ':  ' + CAP[prefs[r[1]] || r[3]]; } }; });
    entries.push({ label: 'Done', primary: true, fn: function () { subs.preview = false; subs.signature = ''; paintSubs(); subtitleDialog(); } });
    var box = showDialog('Subtitle appearance', entries, 0); box.parentNode.classList.add('see-through'); openDialog.onclose = function () { subs.preview = false; subs.signature = ''; paintSubs(); };
  }
  function timingDialog() {
    function label() { return 'Subtitles show ' + (subs.delay === 0 ? 'on time' : Math.abs(subs.delay).toFixed(1) + ' s ' + (subs.delay > 0 ? 'later' : 'earlier')) + '.'; }
    function bump(by, reset) { return function (b) { subs.delay = reset ? 0 : Math.round((subs.delay + by) * 10) / 10; subs.signature = ''; paintSubs(); var t = b.parentNode.querySelector('.dlg-text'); if (t) t.textContent = label(); }; }
    showDialog('Subtitle timing', [{ text: label() }, { label: 'Show later  (+0.5 s)', keepOpen: true, fn: bump(0.5) }, { label: 'Show earlier  (−0.5 s)', keepOpen: true, fn: bump(-0.5) }, { label: 'Reset', keepOpen: true, fn: bump(0, true) }, { label: 'Done', primary: true, fn: subtitleDialog }], 0);
  }
  function speedDialog() {
    var speeds = player.native ? [1, 2] : [0.75, 1, 1.25, 1.5, 2], entries = speeds.map(function (s) {
      return { label: (player.rate === s ? '✓  ' : '') + (s === 1 ? 'Normal' : s + '×'), primary: player.rate === s, fn: function () { if (!player.setRate(s)) toast('This stream cannot change speed.'); else toast(s === 1 ? 'Normal speed' : s + '× speed'); } };
    }); entries.push({ label: 'Close' }); showDialog('Playback speed', entries, speeds.indexOf(player.rate));
  }
  function episodesDialog() {
    var item = lastItem;
    if (item && item.remote && item.remote.video) {
      var r = item.remote, season = r.video.season || 0, ofSeason = sortedVideos(r.meta).filter(function (v) { return (v.season || 0) === season; });
      safe(api.progressFor(r.meta.id), {}).then(function (prog) {
        var entries = ofSeason.map(function (v) {
          var future = v.released && Date.parse(v.released) > Date.now(), rec = prog && prog[dxKeyOf(r.meta, v)], done = !!(rec && rec.played);
          return { label: (v.id === r.video.id ? '▶  ' : (done ? '✓  ' : '')) + 'E' + (v.episode || v.number || '?') + '  ·  ' + (v.title || v.name || 'Episode') + (future ? '  ·  coming' : ''), primary: v.id === r.video.id, fn: function () { if (future) toast('Not released yet'); else if (v.id !== r.video.id) discoverPlay(r.meta, r.tab, v); } };
        });
        entries.push({ label: 'Close' }); showDialog('Episodes', entries, Math.max(0, ofSeason.map(function (v) { return v.id; }).indexOf(r.video.id)));
      });
      return;
    }
    if (!item || !item.SeriesId) return;
    safe(api.episodes(item.SeriesId, item.SeasonId), []).then(function (eps) { return scopedEpisodes(item.SeriesId, eps); }).then(function (eps) {
      var entries = eps.map(function (e) { return { label: (e.Id === item.Id ? '▶  ' : (e.UserData && e.UserData.Played ? '✓  ' : '')) + 'E' + (e.IndexNumber || '?') + '  ·  ' + e.Name, primary: e.Id === item.Id, fn: function () { if (e.Id !== item.Id) startPlayback(e, resumeSeconds(e)); } }; });
      entries.push({ label: 'Close' }); showDialog('Episodes', entries, Math.max(0, eps.map(function (e) { return e.Id; }).indexOf(item.Id)));
    });
  }
  function infoDialog() {
    var s = player.source, item = lastItem; if (!item) return; var streams = (s && s.MediaStreams) || [], video = streams.filter(function (x) { return x.Type === 'Video'; })[0], heard = s ? audioOf(s) : null, lines = [];
    if (video) lines.push('Video:  ' + String(video.Codec || '').toUpperCase() + (video.Width ? '  ' + video.Width + '×' + video.Height : '') + (video.AverageFrameRate ? '  ' + Math.round(video.AverageFrameRate) + ' fps' : ''));
    if (heard) lines.push('Audio:  ' + langName(heard.Language) + '  ' + String(heard.Codec || '').toUpperCase() + (heard.Channels ? '  ' + heard.Channels + ' ch' : ''));
    if (s && s.Container) lines.push('File:  ' + s.Container.toUpperCase() + (s.Bitrate ? '  ·  ' + (s.Bitrate / 1000000).toFixed(1) + ' Mbps' : ''));
    lines.push('Playing:  ' + (player.plan && player.plan.method !== 'DirectPlay' ? 'converted by Starry for this TV' : 'straight from your server'));
    lines.push('Subtitles:  ' + (subs.stream ? subLabel(subs.stream) : 'off'));
    var entries = lines.map(function (l) { return { text: l }; }); entries.push({ label: 'Close' }); showDialog(item.Name, entries);
  }

  /* ── Remote control: spatial focus movement ── */
  var FOCUS = '.f, button:not([disabled]), input';
  function visible(el) { var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !el.hidden && el.offsetParent !== null; }
  function typing(el) { return el && el.tagName === 'INPUT' && /^(text|search|password|url|email)$/i.test(el.type || 'text'); }
  function move(dir) {
    var scope = openDialog ? openDialog.wrap : document.body.classList.contains('playing') ? app.querySelector('.player') : app;
    if (!scope) return false;
    var from = document.activeElement && scope.contains(document.activeElement) && document.activeElement !== document.body ? document.activeElement : null;
    var inRail = !!(from && rail && rail.contains(from));
    var all = [].slice.call(scope.querySelectorAll(FOCUS)).filter(function (el) { return el !== from && visible(el); });
    if (!from) { var first = all.filter(function (el) { return !(rail && rail.contains(el)); })[0] || all[0]; if (first) { first.focus(); return true; } return false; }
    if (!openDialog && rail && !document.body.classList.contains('playing')) {
      if (inRail && dir === 39) { var back = lastContent && document.body.contains(lastContent) && visible(lastContent) ? lastContent : stage.querySelector('.f'); if (back) { back.focus(); return true; } return false; }
      all = all.filter(function (el) { return inRail ? rail.contains(el) : !rail.contains(el); });
    }
    if (manga && !inRail && !openDialog && from.closest('.mg') && !from.classList.contains('chip')) {
      var to = manga.move(from, dir); if (to === true) return true;
      if (to === 'rail') { to = rail && (rail.querySelector('.rail-btn.active') || rail.querySelector('.rail-btn')); }
      if (to) { to.focus(); return true; } return false;
    }
    if (vinyl && !inRail && !openDialog && from.closest('.vy')) {
      var groove = vinyl.move(from, dir); if (groove === true) return true;
      if (groove === 'rail') groove = rail && (rail.querySelector('.rail-btn.active') || rail.querySelector('.rail-btn'));
      if (groove) { groove.focus(); return true; } return false;
    }
    if (palace && !inRail && !openDialog && from.closest('.mp')) {
      var seat = palace.move(from, dir); if (seat === true) return true;
      if (seat === 'rail') seat = rail && (rail.querySelector('.rail-btn.active') || rail.querySelector('.rail-btn'));
      if (seat) { seat.focus(); return true; } return false;
    }
    if (boxes && !inRail && !openDialog && from.closest('.bx')) {
      var spot = boxes.move(from, dir); if (spot === true) return true;
      if (spot === 'rail') spot = rail && (rail.querySelector('.rail-btn.active') || rail.querySelector('.rail-btn'));
      if (spot) { spot.focus(); return true; } return false;
    }
    var inPanel = from.closest && from.closest('.ep-panel'), pagePanel = stage && !openDialog && !inRail ? stage.querySelector('.ep-panel') : null;
    if (inPanel && dir === 37 && !(from.closest('.row') && from.previousElementSibling)) { var main = stage.querySelector('.hero-body .btn'); if (main) { main.focus(); return true; } }
    if (inPanel && (dir === 38 || dir === 40)) all = all.filter(function (el) { return inPanel.contains(el); });
    else if (pagePanel && !inPanel) all = all.filter(function (el) { return !pagePanel.contains(el); });
    var a = from.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2, best = null, bestScore = Infinity;
    if (dir === 37 || dir === 39) memoryX = null; else if (memoryX === null) memoryX = ax;
    var cands = all.map(function (el) { var r = el.getBoundingClientRect(); return { el: el, cx: r.left + r.width / 2, cy: r.top + r.height / 2, h: r.height }; });
    if (dir === 37 || dir === 39) {
      cands.forEach(function (c) {
        var along = dir === 39 ? c.cx - ax : ax - c.cx; if (along <= 4) return; if (Math.abs(c.cy - ay) > Math.max(a.height, c.h) * 0.6) return;
        if (along < bestScore) { bestScore = along; best = c.el; }
      });
      if (!best && dir === 39 && pagePanel && !inPanel && from.closest('.hero-body') && focusEpisodes(pagePanel)) return true;
      if (!best && dir === 37 && !inRail && !openDialog && rail && !document.body.classList.contains('playing')) { best = rail.querySelector('.rail-btn.active') || rail.querySelector('.rail-btn'); }
    } else {
      var fromRow = from.closest && from.closest('.row');
      var ahead = cands.filter(function (c) {
        if (fromRow && c.el.closest && c.el.closest('.row') === fromRow) return false;
        return dir === 40 ? c.cy - ay > 28 : ay - c.cy > 28;
      });
      if (ahead.length) {
        var nearest = Math.min.apply(null, ahead.map(function (c) { return Math.abs(c.cy - ay); }));
        ahead.filter(function (c) { return Math.abs(c.cy - ay) <= nearest + 110; }).forEach(function (c) { var d = Math.abs(c.cx - memoryX); if (d < bestScore) { bestScore = d; best = c.el; } });
      }
    }
    if (best) { best.focus(); return true; } return false;
  }
  function focusEpisodes(panel) {
    var target = panel.querySelector('.ep.current') || panel.querySelector('.ep:not(.done)') || panel.querySelector('.ep') || panel.querySelector('.f');
    if (target) target.focus(); return !!target;
  }
  function reveal(el) {
    var row = el.closest && el.closest('.row');
    if (row && el.offsetParent) {
      var left = el.offsetLeft, right = left + el.offsetWidth;
      if (left - row.scrollLeft < 70) row.scrollLeft = Math.max(0, left - 70); else if (right - row.scrollLeft > row.clientWidth - 90) row.scrollLeft = right - row.clientWidth + 90;
    }
    if (!stage || !stage.contains(el)) return;
    var side = el.closest('.ep-panel');
    if (side) { stage.scrollTop = 0; var er = el.getBoundingClientRect(), sr = side.getBoundingClientRect(); if (er.top < sr.top + 20) side.scrollTop -= sr.top + 20 - er.top; else if (er.bottom > sr.bottom - 20) side.scrollTop += er.bottom - sr.bottom + 20; return; }
    if (el.closest('.bb, .hero')) { stage.scrollTop = 0; return; }
    var box = el.closest('.shelf, .ep') || el, r = box.getBoundingClientRect(), tall = r.height > 760;
    if (tall) { var e = el.getBoundingClientRect(); if (e.top < 120) stage.scrollTop += e.top - 160; else if (e.bottom > 1020) stage.scrollTop += e.bottom - 980; }
    else if (r.top < 60 || r.bottom > 1030) stage.scrollTop += r.top - (box.classList.contains('ep') ? 180 : 140);
  }
  document.addEventListener('focusin', function (e) {
    if (window.__discoverMode) return;
    var el = e.target; if (!el || !el.closest || !rail) return;
    if (rail.contains(el)) rail.classList.add('open'); else { rail.classList.remove('open'); if (stage && stage.contains(el)) { lastContent = el; reveal(el); } }
  });
  document.addEventListener('keydown', function (e) {
    if (window.__discoverMode) return; if (handlePinKey(e)) return;
    var k = e.keyCode, editing = typing(document.activeElement);
    if (k === 10009 || k === 27 || (k === 8 && !editing)) { e.preventDefault(); back(); return; }
    if (document.body.classList.contains('playing') && !openDialog) {
      var controls = document.getElementById('p-controls'), hidden = controls && controls.classList.contains('hide'), onSeek = document.activeElement && document.activeElement.id === 'p-seek';
      if (k === 415) { e.preventDefault(); if (player.paused) player.toggle(); showControls(); return; }
      if (k === 19) { e.preventDefault(); if (!player.paused) player.toggle(); showControls(); return; }
      if (k === 10252) { e.preventDefault(); player.toggle(); showControls(); return; }
      if (k === 413) { e.preventDefault(); stopPlayback(); return; }
      if (k === 417 || k === 412) { e.preventDefault(); scrub(k === 417 ? 3 : -3); return; }
      if (hidden && (k === 37 || k === 39)) { e.preventDefault(); scrub(k === 37 ? -1 : 1); return; }
      if (hidden && k === 13) { e.preventDefault(); player.toggle(); showControls(); return; }
      if (hidden && (k === 38 || k === 40)) { e.preventDefault(); showControls(); var sk = document.getElementById('p-seek'); if (sk) sk.focus(); return; }
      if (onSeek && (k === 37 || k === 39)) { e.preventDefault(); scrub(k === 39 ? 1 : -1); return; }
      if (onSeek && k === 13) { e.preventDefault(); if (P.pending !== null) commitScrub(); else player.toggle(); showControls(); return; }
      showControls();
    }
    if (k >= 37 && k <= 40) {
      if (editing && (k === 37 || k === 39)) return;
      if (editing && k === 40 && document.activeElement.type === 'search') { /* leave the search box downward */ }
      e.preventDefault(); move(k);
    }
  });
  window.addEventListener('beforeunload', function () { player.stop(); });
  document.addEventListener('visibilitychange', function () { if (!window.__discoverMode && document.hidden && player.ready && !player.paused) player.toggle(); });
  /* Titles added to or deleted from the PC's folders appear and disappear here without reopening the app: every minute the server
     says whether its library changed, and Home, the libraries and My List are drawn again, keeping your place. Never mid-film,
     over a dialog or a trailer; that waits for the next check. */
  var libRevision = null, libRedraw = false;
  function libraryIdle() { return !document.body.classList.contains('playing') && !openDialog && !document.getElementById('trailer'); }
  function redrawLists() {
    libRedraw = false;
    if (!route || ['home', 'library', 'favorites'].indexOf(route.name) < 0) return;
    if (vinyl) vinyl.forget(); restoring = snapshot(); render();
  }
  function checkLibrary() {
    if (window.__discoverMode || !api.user || document.hidden) return;
    if (libRedraw && libraryIdle()) redrawLists();
    api.revision().then(function (next) {
      if (!next) return;
      var changed = libRevision !== null && next !== libRevision; libRevision = next;
      if (!changed) return;
      if (libraryIdle()) redrawLists(); else libRedraw = true;
    }).catch(function () {});
  }
  setInterval(checkLibrary, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) checkLibrary(); });
  try { ['MediaPlayPause', 'MediaPlay', 'MediaPause', 'MediaStop', 'MediaFastForward', 'MediaRewind'].forEach(function (key) { try { tizen.tvinputdevice.registerKey(key); } catch (e) {} }); } catch (e) {}

  /* ── Phone control: Starry Companion on the same account can see what this TV is doing and send it commands through the server. ── */
  var phone = { waiting: false, sent: '' }, PHONE_KEYS = { up: 38, down: 40, left: 37, right: 39 };
  function phoneReady() { return api.starry && !!(api.user && api.token) && !window.__discoverMode && !document.hidden; }
  function phoneName() { try { return localStorage.getItem('starry-tv-name') || 'Living room TV'; } catch (e) { return 'Living room TV'; } }
  function phoneState() {
    var playing = document.body.classList.contains('playing'), item = playing ? player.item : null;
    if (!item) return { screen: 'browsing', paused: false, seconds: 0, duration: 0 };
    var episode = item.Type === 'Episode', label = episode ? 'S' + (item.ParentIndexNumber || 1) + ' E' + (item.IndexNumber || 1) + (item.Name ? ' · ' + item.Name : '') : (item.ProductionYear ? String(item.ProductionYear) : '');
    return { screen: 'playing', itemId: item.remote ? '' : item.Id, name: episode ? (item.SeriesName || item.Name || '') : (item.Name || ''), subtitle: label, paused: !!player.paused, seconds: Math.floor(player.now ? player.now() : player.seconds), duration: Math.floor(player.duration || 0) };
  }
  function phoneSync(wait) { var state = phoneState(); phone.sent = JSON.stringify(state); return api.request('/Starry/TvControl/Sync', 'POST', { deviceId: api.deviceId, name: phoneName(), state: state, wait: !!wait }, 26000); }
  function phoneKey(code) { var e = document.createEvent('Event'); e.initEvent('keydown', true, true); e.keyCode = code; (document.activeElement || document.body).dispatchEvent(e); }
  function phoneVolume(type) { try { var audio = tizen.tvaudiocontrol; if (type === 'volumeUp') audio.setVolumeUp(); else if (type === 'volumeDown') audio.setVolumeDown(); else audio.setMute(!audio.isMute()); } catch (e) {} }
  function phonePlay(command) {
    api.item(command.itemId).then(function (full) {
      if (!full) return null;
      if (full.Type !== 'Series') return { item: full, seconds: command.seconds || ((full.UserData && full.UserData.PlaybackPositionTicks) || 0) / 10000000 };
      return nextFor(full).then(function (next) {
        if (next) return { item: next, seconds: command.seconds || ((next.UserData && next.UserData.PlaybackPositionTicks) || 0) / 10000000 };
        return api.episodes(full.Id).then(function (list) { return list && list[0] ? { item: list[0], seconds: 0 } : null; });
      });
    }).then(function (pick) { if (pick) { closeDialogForPhone(); playItem(pick.item, pick.seconds); } }).catch(function () {});
  }
  function closeDialogForPhone() { if (openDialog) { try { back(); } catch (e) {} } }
  function phoneCommand(c) {
    var playing = document.body.classList.contains('playing');
    if (c.type === 'playItem') return phonePlay(c);
    if (c.type === 'volumeUp' || c.type === 'volumeDown' || c.type === 'mute') return phoneVolume(c.type);
    if (c.type === 'key') {
      if (c.key === 'home') { if (playing) stopPlayback(); closeDialogForPhone(); go('home', {}); return; }
      if (c.key === 'back') { back(); return; }
      if (c.key === 'ok') { if (playing) { phoneKey(13); return; } var el = document.activeElement; if (el && el !== document.body && el.click) el.click(); return; }
      phoneKey(PHONE_KEYS[c.key]); return;
    }
    if (!playing) return;
    if (c.type === 'toggle') player.toggle();
    else if (c.type === 'play') { if (player.paused) player.toggle(); }
    else if (c.type === 'pause') { if (!player.paused) player.toggle(); }
    else if (c.type === 'seek') player.seekTo(c.seconds);
    else if (c.type === 'seekBy') player.seek(c.seconds);
    else if (c.type === 'stop') { stopPlayback(); return; }
    showControls();
  }
  function phoneRun(data) { ((data && data.commands) || []).forEach(function (c) { try { phoneCommand(c); } catch (e) {} }); phoneReport(); }
  function phoneLoop() {
    if (phone.waiting) return;
    if (!phoneReady()) { setTimeout(phoneLoop, 3000); return; }
    phone.waiting = true;
    phoneSync(true).then(function (data) { phone.waiting = false; phoneRun(data); setTimeout(phoneLoop, 60); }).catch(function () { phone.waiting = false; setTimeout(phoneLoop, 4000); });
  }
  function phoneReport() { if (phoneReady() && JSON.stringify(phoneState()) !== phone.sent) phoneSync(false).then(function (data) { if (data && data.commands && data.commands.length) phoneRun(data); }).catch(function () {}); }
  setInterval(phoneReport, 2500);
  setTimeout(phoneLoop, 2000);

  /* ── start ── */
  function start() {
    app.textContent = ''; app.appendChild(h('div', 'loading', 'Welcome back…'));
    api.views().then(function (d) { libs = (d && d.Items) || []; buildShell(); stack = []; route = null; go('home', {}); }).catch(function (error) {
      if (error.status === 401) { api.logout(); openProfiles('Your sign-in expired. Choose who is watching.', false); } else profileProblem(error.message || 'Could not reach your library.');
    });
  }
  function pingServer(base, ms) {
    return new Promise(function (resolve) {
      var xhr = new XMLHttpRequest(); try { xhr.open('GET', base + '/System/Info/Public'); xhr.timeout = ms || 6000; xhr.onload = function () { resolve(xhr.status === 200); }; xhr.onerror = xhr.ontimeout = function () { resolve(false); }; xhr.send(); } catch (e) { resolve(false); }
    });
  }
  /* Who answers at an address: the Starry server's own id, '' when it is something else, null when nobody does. */
  function serverAt(base, ms) { return api.identify(base, ms || 6000); }
  function knownId() { try { return localStorage.getItem('starry-tv-server-id') || ''; } catch (e) { return ''; } }
  function keepId(id) { try { if (id) localStorage.setItem('starry-tv-server-id', id); } catch (e) {} }
  /* Looks along the home networks for the PC when its address has changed. Only a server with the id this TV knows keeps the sign-in;
     if this TV never learned an id, what it finds is used only after choosing a profile again, so a sign-in never goes to a stranger. */
  function findOnNetwork(prefixes, port) {
    var todo = [], found = '', foundId = '', busyNow = 0, at = 0, want = knownId();
    prefixes.forEach(function (p) { for (var i = 1; i < 255; i++) todo.push('http://' + p + '.' + i + ':' + (port || 7359)); });
    return new Promise(function (resolve) {
      function next() {
        if (found || (at >= todo.length && !busyNow)) { if (resolve) { var r = resolve; resolve = null; r(found); } return; }
        while (!found && busyNow < 60 && at < todo.length) look(todo[at++]);
      }
      function look(u) { busyNow++; serverAt(u, 1500).then(function (id) { busyNow--; if (!found && id && (!want || id === want)) { found = u; foundId = id; } next(); }); }
      next();
    }).then(function (u) {
      if (!u) return ''; if (!want) api.logout(); keepId(foundId); api.setServer(u); return u;
    });
  }
  function homeNetworks(all) {
    var out = []; function put(u) { var m = /(\d+\.\d+\.\d+)\.\d+/.exec(u || ''); if (m && /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(m[1] + '.') && out.indexOf(m[1]) < 0) out.push(m[1]); }
    put(api.server); try { (JSON.parse(localStorage.getItem('starry-tv-servers') || '[]') || []).forEach(put); } catch (e) {}
    put('192.168.1.1'); put('192.168.0.1'); if (all) ['192.168.68.1', '10.0.0.1', '192.168.4.1', '192.168.86.1', '192.168.50.1'].forEach(put); return out;
  }
  function findReachableServer(primary, ms) {
    var base = primary || api.server || DEFAULT_SERVER;
    return serverAt(base, ms || 5000).then(function (id) {
      if (id !== null) { keepId(id); if (api.server !== base) api.setServer(base); return base; }
      var seen = {}, cands = [], want = knownId(); seen[base] = 1;
      function addCand(u) { if (!u) return; try { var n = StarryURL(u); if (!seen[n]) { seen[n] = 1; cands.push(n); } } catch (e) {} }
      try { (JSON.parse(localStorage.getItem('starry-tv-servers') || '[]') || []).forEach(addCand); } catch (e) {}
      return Promise.all(cands.map(function (u) { return serverAt(u, 2500).then(function (id) { return id !== null && (!want || id === want) ? u : ''; }); })).then(function (results) {
        var found = results.filter(Boolean)[0] || '';
        if (found) { api.setServer(found); return found; }
        var note = app.querySelector('.loading'); if (note) note.textContent = 'Looking for your server on the network…';
        return api.kind === 'plex' ? '' : findOnNetwork(homeNetworks(false), api.starry ? 7359 : 8096);
      });
    });
  }
  function changeServer() { api.logout(); if (api.starry) serverScreen(''); else signIn(''); }
  function otherKind() { player.stop(); S.choose(''); location.reload(); }
  function boot() {
    app.textContent = ''; if (!S.kind()) { kindScreen(); return; }
    if (!api.server) { if (api.starry) serverScreen(''); else signIn(''); return; }
    app.appendChild(h('div', 'loading', 'Connecting to your ' + api.kindName() + ' server…'));
    findReachableServer(api.server, 5000).then(function (found) {
      if (!found) { serverProblem('Your ' + api.kindName() + ' server is not answering. Check that it is on and on the same network.'); return; }
      if (api.token && api.user) start(); else openProfiles('', false);
    });
  }
  function serverProblem(message) {
    var box = pfScreen(function (b) { b.appendChild(h('h1', 'pf-title', 'Cannot reach your server')); b.appendChild(h('p', 'pf-wait', message)); }), actions = h('div', 'pf-actions'), first = button('Try again', function () { boot(); }, 'primary');
    actions.appendChild(first); actions.appendChild(button('Change server', changeServer)); actions.appendChild(button('Another kind of server', otherKind)); box.appendChild(actions); first.focus();
  }

  /* ── first screen: what kind of server ── */
  function kindScreen() {
    var box = pfScreen(function (b) { b.appendChild(h('h1', 'pf-title', 'Where is your library?')); b.appendChild(h('p', 'pf-wait', 'Choose the kind of server you have. You can change it later in Settings.')); }), grid = h('div', 'pf-grid'), about = { starry: 'Starry & Midnight on your PC', jellyfin: 'Address, then a code', emby: 'Address and password', plex: 'A code at plex.tv/link' };
    Object.keys(S.kinds).forEach(function (k) { var t = focusable(h('button', 'pf-tile kind')); t.setAttribute('data-kind', k); t.appendChild(h('span', 'pf-avatar', S.kinds[k].charAt(0))); t.appendChild(h('span', 'pf-name', S.kinds[k])); t.appendChild(h('span', 'pf-sub', about[k])); t.onclick = function () { S.choose(k); location.reload(); }; grid.appendChild(t); });
    box.appendChild(grid); grid.querySelector('.f').focus();
  }
  function signCard(title, text) { epoch++; app.textContent = ''; rail = stage = null; pinState = null; var wrap = h('div', 'login'), box = h('div', 'login-card'), logo = h('img'); logo.src = 'icon.png'; logo.alt = ''; box.appendChild(logo); box.appendChild(h('h1', '', title)); box.appendChild(h('p', '', text)); wrap.appendChild(box); app.appendChild(wrap); return box; }
  function field(box, label, type, value) { var i = h('input', 'f'); i.type = type; i.value = value || ''; i.setAttribute('autocomplete', 'off'); i.setAttribute('spellcheck', 'false'); i.setAttribute('aria-label', label); box.appendChild(h('label', '', label)); box.appendChild(i); return i; }
  function ask(title, text, label, type, value, ok, cancel) { var box = signCard(title, text), i = field(box, label, type, value), err = h('p', 'form-error', ''), row = h('div'); box.appendChild(err); row.appendChild(button('Save', function () { err.textContent = ''; ok(i.value.trim(), function (m) { err.textContent = m; i.focus(); }); }, 'primary')); row.appendChild(button('Back', cancel)); box.appendChild(row); i.onkeydown = function (e) { if (e.keyCode === 13) row.firstChild.onclick(); }; i.focus(); }

  /* ── signing in to Jellyfin, Emby and Plex ── */
  function signIn(message) {
    if (api.kind === 'plex') { plexSignIn(message); return; }
    var box = signCard('Connect to ' + api.kindName(), 'Type the address of your server, such as 192.168.1.20:8096.'), i = field(box, 'Server address', 'url', api.server || ''), err = h('p', 'form-error', message || ''), row = h('div');
    function next() { err.textContent = ''; try { api.setServer(i.value); } catch (e) { err.textContent = e.message; i.focus(); return; } var done = busy('Connecting…'), at = api.server; api.identify(at, 8000).then(function (id) { done(); if (id === null || id === '') { err.textContent = 'No ' + api.kindName() + ' server answered there. Check the address and port.'; i.focus(); return; } keepId(id); account(''); }); }
    box.appendChild(err); row.appendChild(button('Connect', next, 'primary')); row.appendChild(button('Find it for me', function () { var done = busy('Looking on your network…'); try { localStorage.removeItem('starry-tv-server-id'); } catch (e) {} findOnNetwork(homeNetworks(true), 8096).then(function (u) { done(); if (u) { i.value = u; account(''); } else { err.textContent = 'No server found. Type its address instead.'; i.focus(); } }); })); row.appendChild(button('Another kind of server', otherKind)); box.appendChild(row); i.onkeydown = function (e) { if (e.keyCode === 13) next(); }; i.focus();
  }
  function account(message) {
    var box = signCard('Sign in to ' + api.kindName(), 'Use the name and password you have on that server.'), name = field(box, 'Username', 'text', ''), pass = field(box, 'Password', 'password', ''), err = h('p', 'form-error', message || ''), row = h('div');
    function go1() { err.textContent = ''; var done = busy('Signing in…'); api.login(api.server, name.value, pass.value).then(function () { done(); pass.value = ''; start(); }, function (e) { done(); err.textContent = e.message; pass.focus(); }); }
    box.appendChild(err); row.appendChild(button('Sign in', go1, 'primary')); if (api.kind === 'jellyfin') row.appendChild(button('Use a code instead', quickConnect)); row.appendChild(button('Back', function () { signIn(''); })); box.appendChild(row); name.onkeydown = function (e) { if (e.keyCode === 13) pass.focus(); }; pass.onkeydown = function (e) { if (e.keyCode === 13) go1(); }; name.focus();
  }
  function codeScreen(title, text, code, cancel) { var box = signCard(title, text); box.appendChild(h('div', 'big-code', code)); box.appendChild(h('p', 'pf-wait', 'Waiting for you…')); var b = button('Back', cancel); box.appendChild(b); b.focus(); return epoch; }
  function quickConnect() {
    var done = busy('Asking for a code…'); api.quickStart().then(function (q) { done(); var mine = codeScreen('Sign in with a code', 'On your phone or computer, open Jellyfin, go to your profile, choose Quick Connect and type this code.', q.Code, function () { account(''); }); poll(mine, function () { return api.quickCheck(q.Secret); }, function () { start(); }, function () { account('That code ran out. Try again.'); }); }, function () { done(); account('Quick Connect is turned off on that server. Use your password.'); });
  }
  function poll(mine, check, ok, over) { var tries = 0; (function again() { setTimeout(function () { if (epoch !== mine) return; check().then(function (v) { if (epoch !== mine) return; if (v) ok(v); else if (++tries > 100) over(); else again(); }, function () { if (epoch === mine) { if (++tries > 100) over(); else again(); } }); }, 3000); }()); }
  function plexSignIn(message) {
    var done = busy('Asking Plex for a code…');
    api.pinStart().then(function (pin) { done(); var mine = codeScreen('Sign in to Plex', (message ? message + ' ' : '') + 'On your phone or computer, go to plex.tv/link and type this code.', String(pin.code || '').toUpperCase(), otherKind); poll(mine, function () { return api.pinCheck(pin.id); }, plexChoose, function () { plexSignIn('That code ran out.'); }); }, function (e) { done(); serverProblem('Plex could not be reached. ' + e.message); });
  }
  function plexChoose(token) {
    var done = busy('Finding your Plex servers…'); api.plexServers(token).then(function (d) {
      done(); if (!d.servers.length) { serverProblem('That Plex account has no servers.'); return; }
      function connect(s) { var wait = busy('Connecting to ' + s.name + '…'); api.plexConnect(s, d.user).then(function () { wait(); return api.identify(api.server).then(keepId); }).then(function () { start(); }, function (e) { wait(); serverProblem(e.message); }); }
      if (d.servers.length === 1) { connect(d.servers[0]); return; } signCard('Choose a server', 'Your Plex account has more than one.'); showDialog('Choose a server', d.servers.map(function (s) { return { label: s.name, fn: function () { connect(s); } }; }));
    }, function (e) { done(); serverProblem(e.message); });
  }

  /* ── My cloud: files already in the person's own debrid account ── */
  function size(b) { return !b ? '' : b > 1e9 ? (b / 1e9).toFixed(1) + ' GB' : Math.round(b / 1e6) + ' MB'; }
  pages.cloud = function (p, token) {
    return D.cloud().then(function (all) {
      if (token !== epoch) return null; var page = h('div', 'page page-pad'), list = h('div', 'ep-list'); page.appendChild(h('h1', 'page-title', 'My cloud')); page.appendChild(h('p', 'page-blurb', 'Files in your own debrid accounts.')); page.appendChild(list);
      all.forEach(function (s) {
        list.appendChild(h('h2', 'shelf-title', s.name)); if (s.error) list.appendChild(h('p', 'empty', s.error)); else if (!s.list.length) list.appendChild(h('p', 'empty', 'Nothing ready to play here.'));
        s.list.slice(0, 120).forEach(function (f) { var row = focusable(h('button', 'ep cloud')); row.setAttribute('data-key', 'cloud:' + s.id + ':' + f.id); row.appendChild(h('b', '', f.name)); row.appendChild(h('small', '', size(f.size))); row.onclick = function () { openCloud(s, f); }; list.appendChild(row); });
      });
      if (!all.length) list.appendChild(h('p', 'empty', 'Connect a debrid account in Settings, Add-ons.')); return { page: page, focus: page.querySelector('.f') };
    });
  };
  function openCloud(s, f) {
    var done = busy('Opening…'); f.files().then(function (l) {
      done(); l = D.videos(l); if (!l.length) { toast('There is no video in that one.'); return; }
      function play(x) { var wait = busy('Getting the file…'); x.open().then(function (u) { wait(); if (!u) throw new Error('No link was given.'); playItem({ Id: 'cloud:' + s.id + ':' + f.id + ':' + x.name, Type: 'Movie', Name: x.name.replace(/\.[^.]+$/, ''), RunTimeTicks: 0, UserData: {}, directUrl: u }, 0); }).catch(function (e) { wait(); toast(e.message || 'That file could not be opened.'); }); }
      if (l.length === 1) play(l[0]); else showDialog(f.name.slice(0, 60), l.slice(0, 200).map(function (x) { return { label: x.name.slice(0, 70) + (x.size ? '  ·  ' + size(x.size) : ''), fn: function () { play(x); } }; }).concat([{ label: 'Close' }]));
    }).catch(function (e) { done(); toast(e.message || 'That could not be opened.'); });
  }
  function toSettings() { buildShell(); stack = []; go('settings', { group: 5 }); }
  function debridDialog() {
    var a = D.accounts(); showDialog('Debrid accounts', Object.keys(D.services).map(function (id) { var x = D.services[id]; return { label: x.name + (a[id] ? '  ·  ' + [a[id].user, a[id].plan].filter(Boolean).join(', ') : ''), fn: function () { debridKey(id); } }; }).concat([{ label: 'Close' }]));
  }
  function debridKey(id) {
    var x = D.services[id], have = D.accounts()[id];
    function enter() { ask(x.name, 'Your own key, from ' + x.where + '. It is kept on this TV only.', x.name + ' key', 'text', '', function (k, bad) { k = k.replace(/\s+/g, ''); if (k.length < 8) { bad('That looks too short.'); return; } var done = busy('Checking with ' + x.name + '…'); x.check(k).then(function (info) { done(); D.save(id, k, info); toast(x.name + ' connected.'); toSettings(); }, function (e) { done(); bad(e.message); }); }, toSettings); }
    if (!have) { enter(); return; } showDialog(x.name, [{ label: 'Change the key', fn: enter }, { label: 'Disconnect', fn: function () { D.save(id, ''); toast(x.name + ' disconnected.'); toSettings(); } }, { label: 'Close' }]);
  }
  function addonDialog() {
    showDialog('Add-on links', [{ label: 'Add a link', primary: true, fn: function () { ask('Add an add-on', 'Type the address of an add-on you want to use. Only use ones you have the right to watch from.', 'Add-on link', 'url', '', function (u, bad) { if (!u) { bad('Type a link first.'); return; } var done = busy('Checking the add-on…'); D.addAddon(u).then(function (n) { done(); toast(n + ' added.'); toSettings(); }, function (e) { done(); bad(e.message); }); }, toSettings); } }].concat(D.addons().map(function (a) { return { label: 'Remove ' + a.manifest.name, fn: function () { D.removeAddon(a.url); toast(a.manifest.name + ' removed.'); toSettings(); } }; })).concat([{ label: 'Close' }]));
  }

  /* ── Who's watching: profiles from your Starry server, opened with a PIN when the profile has one (no password) ── */
  var PF_COLORS = ['#c8b9f2', '#f2b9c8', '#b9d8f2', '#f2e3b9', '#b9f2d0', '#f2c9b9', '#d9b9f2', '#b9f2f0'], pinState = null;
  function pfAvatar(p, cls) {
    var a = h('span', cls || 'pf-avatar'); a.style.background = p.accent && /^#[0-9a-f]{3,8}$/i.test(p.accent) ? p.accent : PF_COLORS[(p.avatar || 0) % PF_COLORS.length];
    if (p.photoUrl && api.server) { var img = h('img'); img.alt = ''; img.src = api.server + p.photoUrl; img.onerror = function () { img.style.display = 'none'; }; a.appendChild(img); }
    a.appendChild(document.createTextNode(p.emoji || String(p.name || '?').charAt(0).toUpperCase())); return a;
  }
  function pfScreen(inner) {
    epoch++; app.textContent = ''; rail = stage = null; pinState = null; window.__discoverMode = false;
    var wrap = h('div', 'login'), box = h('div', 'pf-box'); inner(box); wrap.appendChild(box); app.appendChild(wrap); return box;
  }
  function openProfiles(message, fromApp) {
    if (!api.starry) { signIn(message || ''); return; }
    if (!api.server) { serverScreen(message || ''); return; }
    var box = pfScreen(function (b) { b.appendChild(h('h1', 'pf-title', 'Who\u2019s watching?')); b.appendChild(h('p', 'pf-wait', 'Opening profiles…')); });
    api.profiles().then(function (list) {
      list = list || []; if (!list.length) { profileProblem('No profiles were found on that Starry server. Open Starry on the PC and set up a profile.'); return; }
      box = pfScreen(function (b) { b.appendChild(h('h1', 'pf-title', 'Who\u2019s watching?')); });
      var grid = h('div', 'pf-grid'); box.appendChild(grid);
      list.forEach(function (p) {
        var tile = focusable(h('button', 'pf-tile')); tile.appendChild(pfAvatar(p)); tile.appendChild(h('span', 'pf-name', p.name)); var sub = h('span', 'pf-sub'); if (p.isKids) sub.appendChild(document.createTextNode('KIDS' + (p.hasPin ? '  ·  ' : ''))); if (p.hasPin) { var lock = svg('lock'); lock.setAttribute('class', 'pf-lock'); sub.appendChild(lock); sub.appendChild(document.createTextNode('PIN')); } if (!p.isKids && !p.hasPin) sub.appendChild(document.createTextNode(' ')); tile.appendChild(sub);
        tile.onclick = function () { chooseProfile(p, fromApp); }; grid.appendChild(tile);
      });
      var actions = h('div', 'pf-actions'); actions.appendChild(button('Change server', function () { serverScreen(''); })); 
      if (fromApp && api.user) actions.appendChild(button('Back', function () { start(); })); box.appendChild(actions);
      if (message) box.insertBefore(h('p', 'form-error', message), grid); grid.querySelector('.f').focus();
    }).catch(function (e) {
      if (e && e.status === 403) profileProblem('Starry on your PC did not allow this TV to open profiles. Update Starry on the PC, then try again.');
      else if (!e || e.status === undefined) serverProblem('Your Starry server is not answering.');
      else profileProblem(e.message || 'Could not open profiles.');
    });
  }
  function chooseProfile(p, fromApp) {
    if (p.hasPin) pinEntry('Enter PIN for ' + p.name, p, function (pin) { submitProfile(p, pin, fromApp); }, function () { openProfiles('', fromApp); }); else submitProfile(p, '', fromApp);
  }
  function submitProfile(p, pin, fromApp) {
    var done = busy('Signing in…');
    api.selectProfile(p.id, pin).then(function (data) { done(); pinState = null; api.adopt(data, p); start(); }).catch(function (e) {
      done();
      if (e && e.status === 401 && pinState) pinFail('That PIN is not right.'); else if (e && e.status === 429 && pinState) pinFail('Too many tries. Wait a few minutes.');
      else if (e && e.status === 403) profileProblem(e.message && !/sign-in expired/.test(e.message) ? e.message : 'Starry on your PC did not allow this TV to open that profile. Update Starry on the PC, then try again.'); else { toast(e && e.message || 'Could not sign in.'); openProfiles('', fromApp); }
    });
  }
  function pinEntry(title, p, onComplete, onCancel) {
    var box = pfScreen(function (b) { b.appendChild(pfAvatar(p, 'pf-avatar small')); b.appendChild(h('h1', 'pf-title', title)); });
    var dots = h('div', 'pin-dots'), i; for (i = 0; i < 4; i++) dots.appendChild(h('i')); box.appendChild(dots);
    var err = h('p', 'form-error pin-error', ''); box.appendChild(err); var pad = h('div', 'pin-pad'); box.appendChild(pad);
    pinState = { pin: '', dots: dots, err: err, onComplete: onComplete, onCancel: onCancel, lockedUntil: 0, fails: 0 };
    function key(label, fn, cls) { var k = focusable(h('button', 'pin-key' + (cls ? ' ' + cls : ''), label)); k.onclick = fn; pad.appendChild(k); return k; }
    var first; for (i = 1; i <= 9; i++) (function (d) { var k = key(String(d), function () { pinPush(d); }); if (d === 1) first = k; }(i));
    key('Back', function () { if (pinState && pinState.pin) pinBack(); else if (onCancel) onCancel(); }, 'pin-small'); key('0', function () { pinPush(0); }); key('Cancel', function () { if (onCancel) onCancel(); }, 'pin-small'); first.focus();
  }
  function pinPaint() { if (pinState) [].forEach.call(pinState.dots.children, function (d, n) { d.className = n < pinState.pin.length ? 'on' : ''; }); }
  function pinPush(d) {
    if (!pinState) return; if (Date.now() < pinState.lockedUntil) { pinState.err.textContent = 'Too many tries. Wait a moment.'; return; }
    if (pinState.pin.length >= 4) return; pinState.err.textContent = ''; pinState.pin += String(d); pinPaint();
    if (pinState.pin.length === 4) { var s = pinState, value = s.pin; setTimeout(function () { if (pinState === s) s.onComplete(value); }, 120); }
  }
  function pinBack() { if (pinState && pinState.pin) { pinState.pin = pinState.pin.slice(0, -1); pinPaint(); } }
  function pinFail(message) {
    if (!pinState) return; pinState.fails++; pinState.pin = ''; pinPaint(); pinState.err.textContent = message;
    if (pinState.fails >= 5) { pinState.lockedUntil = Date.now() + 30000; pinState.fails = 0; pinState.err.textContent = 'Too many tries. Wait 30 seconds.'; }
    var d = pinState.dots; d.classList.add('shake'); setTimeout(function () { d.classList.remove('shake'); }, 400);
  }
  function handlePinKey(e) {
    if (!pinState) return false; var k = e.keyCode;
    if (k >= 48 && k <= 57) { e.preventDefault(); pinPush(k - 48); return true; } if (k >= 96 && k <= 105) { e.preventDefault(); pinPush(k - 96); return true; }
    if (k === 8 || k === 10009 || k === 27) { e.preventDefault(); if (pinState.pin) pinBack(); else if (pinState.onCancel) pinState.onCancel(); return true; }
    return false;
  }

  /* ── Trailers: a video preview link in the hero ── */
  var trailerCache = {};
  function trailerIdsFrom(meta) {
    var ids = []; ((meta && meta.trailers) || []).forEach(function (t) { if (t && t.source) ids.push(t.source); }); ((meta && meta.trailerStreams) || []).forEach(function (t) { if (t && t.ytId) ids.push(t.ytId); });
    return ids.filter(function (id, n) { return /^[\w-]{11}$/.test(id) && ids.indexOf(id) === n; });
  }
  function trailerSourcesFor(item) {
    if (api.starry && Number(item.LocalTrailerCount) > 0) return Promise.resolve({ local: item });
    var imdb = item.ProviderIds && (item.ProviderIds.Imdb || item.ProviderIds.imdb); if (!imdb) return Promise.resolve({});
    var key = (item.Type === 'Movie' ? 'm:' : 's:') + imdb; if (!trailerCache[key]) trailerCache[key] = safe(api.catalog(CINEMETA + '/meta/' + (item.Type === 'Movie' ? 'movie' : 'series') + '/' + imdb + '.json'), null).then(function (d) { return { ids: trailerIdsFrom(d && d.meta) }; });
    return trailerCache[key];
  }
  function trailerButton(play) {
    var b = button('Trailer', play); var icon = h('span'); icon.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 9.2v5.6l4.6-2.8z"/></svg>'; b.insertBefore(icon.firstChild, b.firstChild); return b;
  }
  function addTrailerButton(actions, item, stillCurrent) {
    trailerSourcesFor(item).then(function (src) {
      if (stillCurrent && !stillCurrent()) return; if (!document.body.contains(actions) || actions.querySelector('.tr-btn')) return;
      if (src.local) { var l = trailerButton(function () { playTrailer({ local: item }, item.Name); }); l.classList.add('tr-btn'); actions.appendChild(l); }
      else if (src.ids && src.ids.length) addTrailerIds(actions, src.ids, item.Name);
    });
  }
  function addTrailerIds(actions, ids, title) {
    if (!ids || !ids.length || actions.querySelector('.tr-btn')) return; var b = trailerButton(function () { playTrailer({ ids: ids }, title); }); b.classList.add('tr-btn'); actions.appendChild(b);
  }
  function playTrailer(src, title) {
    closeTrailer(); var box = h('div'); box.id = 'trailer'; box.appendChild(h('div', 'tr-title', 'Trailer  ·  ' + (title || '')));
    if (src.local) {
      var v = h('video'); v.id = 'trailer-video'; v.autoplay = true; v.controls = false; v.src = api.server + '/Videos/' + encodeURIComponent(src.local.Id) + '/LocalTrailer/0?api_key=' + encodeURIComponent(api.token);
      v.onended = closeTrailer; v.onerror = function () { closeTrailer(); toast('This trailer cannot play on the TV.'); }; box.appendChild(v);
    } else {
      var f = h('iframe'); f.setAttribute('allow', 'autoplay; encrypted-media; fullscreen'); f.setAttribute('allowfullscreen', 'true'); f.src = 'https://www.youtube.com/embed/' + src.ids[0] + '?autoplay=1&rel=0&modestbranding=1&playsinline=1&controls=1&iv_load_policy=3'; box.appendChild(f);
    }
    box.appendChild(h('div', 'tr-hint', 'Press Back to close')); app.appendChild(box);
  }
  /* ── Live hero: after a moment on a banner, its trailer plays silently behind the artwork (Home, title pages, Discover titles).
     It hides while you scroll down, watch something, or have a menu or trailer open, and comes back when you return. A trailer that
     does not start within a few seconds (no internet, blocked) is dropped and the still picture stays. Settings can turn it off. ── */
  var live = { host: null, source: null, box: null, frame: null, timer: null, fade: null, playing: false, ended: false, startedAt: 0 };
  function liveAllowed() {
    return prefs.livePreview !== false && !window.__discoverMode && !document.hidden && !document.body.classList.contains('playing') && !openDialog && !document.getElementById('trailer') && !(stage && stage.scrollTop > 40);
  }
  function liveClear() {
    clearTimeout(live.timer); live.timer = null; clearTimeout(live.fade);
    if (live.box) { var v = live.box.querySelector('video'); if (v) { try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {} } if (live.box.parentNode) live.box.parentNode.removeChild(live.box); }
    if (live.host) live.host.classList.remove('live-on');
    live.box = null; live.frame = null; live.playing = false;
  }
  // host: the banner section (.bb or .hero); source: a promise of { local: item } or { ids: [YouTube ids] }
  function liveHero(host, source) {
    liveClear(); live.host = host; live.source = source || Promise.resolve({}); live.ended = false; liveSchedule(3000);
  }
  function liveSchedule(ms) {
    clearTimeout(live.timer); var host = live.host;
    live.timer = setTimeout(function () {
      live.timer = null;
      if (live.host !== host || live.box || live.ended || !document.body.contains(host) || !liveAllowed()) return;
      live.source.then(function (src) { if (live.host === host && !live.box && !live.ended && document.body.contains(host) && liveAllowed()) liveMount(host, src || {}); });
    }, ms);
  }
  function liveMount(host, src) {
    var box = h('div', 'live'), art = host.querySelector('.bb-art');
    if (src.local) {
      var v = h('video'); v.muted = true; v.setAttribute('muted', ''); v.autoplay = true; v.setAttribute('playsinline', '');
      v.onplaying = livePlaying; v.onended = liveEnded; v.onerror = liveEnded;
      v.src = api.server + '/Videos/' + encodeURIComponent(src.local.Id) + '/LocalTrailer/0?api_key=' + encodeURIComponent(api.token); box.appendChild(v);
    } else if (src.ids && src.ids.length) {
      var f = h('iframe'); f.setAttribute('tabindex', '-1'); f.setAttribute('aria-hidden', 'true'); f.setAttribute('allow', 'autoplay; encrypted-media');
      f.src = 'https://www.youtube.com/embed/' + src.ids[0] + '?autoplay=1&mute=1&controls=0&disablekb=1&fs=0&rel=0&modestbranding=1&iv_load_policy=3&playsinline=1&enablejsapi=1';
      f.onload = function () { liveListen(f); setTimeout(function () { liveListen(f); }, 1500); }; live.frame = f; box.appendChild(f);
    } else { live.ended = true; return; }
    host.insertBefore(box, art ? art.nextSibling : host.firstChild); live.box = box; live.startedAt = Date.now();
  }
  // The YouTube player reports when it is playing or has finished once it is asked to (no extra script needed).
  function liveListen(f) {
    try { f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 'live', channel: 'widget' }), '*'); f.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'mute', args: [] }), '*'); } catch (e) {}
  }
  window.addEventListener('message', function (e) {
    if (!live.frame || e.source !== live.frame.contentWindow) return;
    var d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (x) { return; }
    var state = d && d.info && typeof d.info === 'object' ? d.info.playerState : (d && d.event === 'onStateChange' ? d.info : undefined);
    if (state === 1) livePlaying(); else if (state === 0) liveEnded();
  });
  // Many trailers open on a few seconds of black or a rating card: fade in a moment after the player starts, not at once.
  function livePlaying() { if (!live.box || live.playing) return; live.playing = true; var box = live.box; live.fade = setTimeout(function () { if (live.box === box && live.host) live.host.classList.add('live-on'); }, 2500); }
  function liveEnded() { live.ended = true; liveClear(); }
  setInterval(function () {
    if (!live.host) return;
    if (!document.body.contains(live.host)) { liveClear(); live.host = null; return; }
    if (live.box) {
      if (!liveAllowed()) liveClear();                                                   // comes back once allowed again
      else if (!live.playing && Date.now() - live.startedAt > 12000) liveEnded();        // never started: keep the picture
      else if (live.playing && Date.now() - live.startedAt > 180000) liveEnded();        // a very long video: stop after three minutes
    } else if (!live.timer && !live.ended && liveAllowed()) liveSchedule(1500);
  }, 700);
  function closeTrailer() { var t = document.getElementById('trailer'); if (!t) return; var v = t.querySelector('video'); if (v) { try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {} } t.remove(); }

  if (window.StarryManga) manga = window.StarryManga({ h: h, api: api, prefs: prefs, savePrefs: savePrefs, safe: safe, focusable: focusable, chip: chip, toast: toast, go: go, openItem: openItem, playItem: playItem, nextFor: nextFor, resumeSeconds: resumeSeconds, scopedEpisodes: scopedEpisodes, hasBackdrop: hasBackdrop, byRating: byRating, byAdded: byAdded, markWatched: markWatched, trailerSources: trailerSourcesFor, playTrailer: playTrailer, epoch: function () { return epoch; }, replace: function (r) { route = r; render(); } });
  var art = window.StarryArt();
  if (window.StarryBoxSets) boxes = window.StarryBoxSets({ art: art, h: h, api: api, prefs: prefs, safe: safe, focusable: focusable, toast: toast, go: go, openItem: openItem, playItem: playItem, playQueue: playQueue, nextFor: nextFor, resumeSeconds: resumeSeconds, scopedEpisodes: scopedEpisodes, hasBackdrop: hasBackdrop, byRating: byRating, byAdded: byAdded, markWatched: markWatched, trailerSources: trailerSourcesFor, playTrailer: playTrailer, epoch: function () { return epoch; } });
  if (window.StarryPalace) palace = window.StarryPalace({ art: art, h: h, api: api, prefs: prefs, safe: safe, focusable: focusable, toast: toast, openItem: openItem, playItem: playItem, playQueue: playQueue, resumeSeconds: resumeSeconds, hasBackdrop: hasBackdrop, byRating: byRating, byAdded: byAdded, markWatched: markWatched, trailerSources: trailerSourcesFor, playTrailer: playTrailer, epoch: function () { return epoch; } });
  night = window.StarrySky({ tools: palace.tools, art: art, h: h, api: api, prefs: prefs, safe: safe, focusable: focusable, go: go, openItem: openItem, quickPlay: quickPlay, continueRow: continueRow, sections: sections, hasBackdrop: hasBackdrop, epoch: function () { return epoch; } });
  vinyl = window.StarryVinyl({ tools: palace.tools, art: art, h: h, api: api, player: player, prefs: prefs, safe: safe, focusable: focusable, toast: toast, go: go, replace: function (r, key) { route = r; restoring = { key: key, scroll: 0 }; render(); }, epoch: function () { return epoch; }, start: function (item, tracks, at) { queue = tracks.slice(); queueAt = at; startPlayback(item, 0); }, hideStage: function () { closeDialog(); if (stage) { stage.style.display = 'none'; rail.style.display = 'none'; } }, leave: function () { player.stop(); leavePlayer(false); } });
  boot();
  window.starryTvDebug = { vinyl: vinyl, art: art, prefs: prefs, savePrefs: savePrefs, findOnNetwork: findOnNetwork, openProfiles: openProfiles, pingServer: pingServer, start: start, go: go, api: api, play: playItem, player: player, subs: subs, choose: chooseSubtitle, P: P, showNext: showNext, showControls: showControls, checkLibrary: checkLibrary, live: live, liveHero: liveHero };
}());
