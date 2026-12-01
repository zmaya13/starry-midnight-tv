(function (root) {
  'use strict';
  function normalize(value) {
    var text = String(value || '').trim().replace(/\/+$/, '');
    if (!/^https?:\/\//i.test(text)) text = 'http://' + text;
    var parsed;
    try { parsed = new URL(text); } catch (_) { throw new Error('Enter a valid server address, including its port.'); }
    if (!/^https?:$/.test(parsed.protocol) || !parsed.hostname || parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error('Use an HTTP or HTTPS server address without a password or query.');
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  }
  function query(values) {
    return Object.keys(values).filter(function (key) { return values[key] !== undefined && values[key] !== null; }).map(function (key) { return encodeURIComponent(key) + '=' + encodeURIComponent(values[key]); }).join('&');
  }
  function Client() {
    this.server = ''; this.token = ''; this.user = null;
    this.deviceId = localStorage.getItem('starry-tv-device') || ('tv-' + Date.now().toString(36) + Math.random().toString(36).slice(2));
    localStorage.setItem('starry-tv-device', this.deviceId);
    try {
      var saved = JSON.parse(localStorage.getItem('starry-tv-session') || 'null');
      if (saved && saved.server && saved.token && saved.user) { this.server = normalize(saved.server); this.token = saved.token; this.user = saved.user; }
    } catch (_) { localStorage.removeItem('starry-tv-session'); }
    if (!this.server) { try { var remembered = localStorage.getItem('starry-tv-server'); if (remembered) this.server = normalize(remembered); } catch (_) {} }
  }
  Client.prototype.request = function (route, method, body, timeout) {
    var self = this;
    return new Promise(function (resolve, reject) {
      if (!self.server) return reject(new Error('Connect to your Starry server first.'));
      var xhr = new XMLHttpRequest();
      xhr.open(method || 'GET', self.server + route); xhr.timeout = timeout || 25000;
      xhr.setRequestHeader('X-Emby-Authorization', 'MediaBrowser Client="Starry & Midnight", Device="Samsung Tizen", DeviceId="' + self.deviceId + '", Version="1.0.0"');
      xhr.setRequestHeader('X-Starry-Client', 'tv');
      var viewer = self.viewer ? self.viewer() : 'default';
      if (viewer && viewer !== 'default') xhr.setRequestHeader('X-Starry-Profile', viewer);
      if (self.token) xhr.setRequestHeader('X-Emby-Token', self.token);
      if (body !== undefined) xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.onload = function () {
        if (xhr.status < 200 || xhr.status >= 300) {
          var message = xhr.status === 401 ? 'Your sign-in expired or the password is incorrect. Sign in again.' : 'The server could not complete this request (' + xhr.status + ').';
          var error = new Error(message); error.status = xhr.status; reject(error); return;
        }
        if (!xhr.responseText) return resolve(null);
        try { resolve(JSON.parse(xhr.responseText)); } catch (_) { reject(new Error('This address did not return a Starry API response. Check the server address and port.')); }
      };
      xhr.onerror = function () { reject(new Error('Cannot reach Starry. Keep the PC running and connect both devices to your home network.')); };
      xhr.ontimeout = function () { reject(new Error('Starry took too long to respond. Try again.')); };
      xhr.send(body === undefined ? null : JSON.stringify(body));
    });
  };
  Client.prototype.login = function (server, username, password) {
    var self = this; self.server = normalize(server); self.token = ''; self.user = null;
    return self.request('/Users/AuthenticateByName', 'POST', { Username: username.trim(), Pw: password }).then(function (data) {
      if (!data || !data.AccessToken || !data.User) throw new Error('The server returned an incomplete sign-in.');
      self.token = data.AccessToken; self.user = data.User;
      localStorage.setItem('starry-tv-session', JSON.stringify({ server: self.server, token: self.token, user: self.user }));
      return data.User;
    });
  };
  Client.prototype.logout = function () { this.token = ''; this.user = null; localStorage.removeItem('starry-tv-session'); localStorage.removeItem('starry-tv-profile'); };
  Client.prototype.items = function (values) { return this.request('/Users/' + encodeURIComponent(this.user.Id) + '/Items?' + query(values)); };
  Client.prototype.item = function (id) { return this.request('/Users/' + encodeURIComponent(this.user.Id) + '/Items/' + encodeURIComponent(id)); };
  Client.prototype.views = function () { return this.request('/Users/' + encodeURIComponent(this.user.Id) + '/Views'); };
  Client.prototype.resume = function () { return this.request('/Users/' + encodeURIComponent(this.user.Id) + '/Items/Resume?Limit=12&MediaTypes=Video'); };
  Client.prototype.latest = function () { return this.request('/Users/' + encodeURIComponent(this.user.Id) + '/Items/Latest?Limit=18&IncludeItemTypes=Movie,Series,MusicAlbum'); };
  Client.prototype.image = function (item, backdrop) {
    var id = backdrop ? (item.ParentBackdropItemId || item.Id) : (item.SeriesId && item.Type === 'Episode' ? item.SeriesId : item.Id);
    return this.server + '/Items/' + encodeURIComponent(id) + '/Images/' + (backdrop ? 'Backdrop' : 'Primary') + '?' + query({ maxWidth: backdrop ? 1920 : 420, quality: 85, api_key: this.token });
  };
  Client.prototype.mediaUrl = function (route) {
    var url = new URL(route, this.server + '/');
    if (url.origin !== new URL(this.server).origin) throw new Error('The server returned a stream from an unexpected address.');
    // Older Tizen browsers implement URL but not URLSearchParams.
    var pairs = url.search.replace(/^\?/, '').split('&').filter(function (pair) { return pair && !/^api_key=/i.test(pair); });
    pairs.push('api_key=' + encodeURIComponent(this.token)); url.search = '?' + pairs.join('&');
    return url.href;
  };
  Client.prototype.report = function (kind, item, seconds, paused, duration) {
    if (item.directUrl) return Promise.resolve();
    var runTicks = duration > 0 ? Math.round(duration * 10000000) : (item.RunTimeTicks || 0);
    var body = { ItemId: item.Id, PositionTicks: Math.round(Math.max(0, seconds) * 10000000), RunTimeTicks: runTicks, IsPaused: !!paused, CanSeek: true };
    if (item.remote) { body.ItemName = item.Name || ''; body.ItemType = item.Type || ''; body.SeriesName = item.SeriesName || ''; }
    return this.request('/Sessions/Playing' + (kind ? '/' + kind : ''), 'POST', body);
  };
  Client.prototype.favorite = function (item, on) { return this.request('/Users/' + encodeURIComponent(this.user.Id) + '/FavoriteItems/' + encodeURIComponent(item.Id), on ? 'POST' : 'DELETE'); };
  var ITEM_FIELDS = 'Overview,Genres,UserData,ProviderIds,CommunityRating,OfficialRating,RunTimeTicks,ProductionYear,IsAnime';
  Client.prototype.uid = function () { return encodeURIComponent(this.user.Id); };
  Client.prototype.list = function (values) {
    var params = { Recursive: true, Limit: 24, Fields: ITEM_FIELDS }; Object.keys(values || {}).forEach(function (key) { params[key] = values[key]; });
    return this.items(params).then(function (data) { return (data && data.Items) || []; });
  };
  Client.prototype.popular = function () { return this.request('/Starry/Home/Popular?Limit=12').then(function (d) { return (d && d.Items) || []; }); };
  Client.prototype.homeGenres = function (limit) { return this.request('/Starry/Home/Genres?Limit=' + (limit || 3)); };
  Client.prototype.nextUp = function (seriesId) { return this.request('/Shows/NextUp?Limit=12' + (seriesId ? '&SeriesId=' + encodeURIComponent(seriesId) : '')).then(function (d) { return (d && d.Items) || []; }); };
  Client.prototype.seasons = function (seriesId) { return this.request('/Shows/' + encodeURIComponent(seriesId) + '/Seasons').then(function (d) { return (d && d.Items) || []; }); };
  Client.prototype.episodes = function (seriesId, seasonId) { return this.request('/Shows/' + encodeURIComponent(seriesId) + '/Episodes?Fields=Overview,UserData,RunTimeTicks' + (seasonId ? '&SeasonId=' + encodeURIComponent(seasonId) : '')).then(function (d) { return (d && d.Items) || []; }); };
  Client.prototype.introSkip = function (id) { return this.request('/Starry/IntroSkip/' + encodeURIComponent(id)).catch(function () { return null; }); };
  // Public catalogues (Discover) come through the server, which keeps its own copy for when the internet is down.
  Client.prototype.catalog = function (url) { return this.request('/Metadata/Fetch', 'POST', { url: url }); };
  Client.prototype.watched = function (item, on) { return this.request('/Users/' + this.uid() + '/PlayedItems/' + encodeURIComponent(item.Id), on ? 'POST' : 'DELETE'); };
  Client.prototype.landscape = function (item, width) {
    // An episode's own picture when it has a real widescreen still; otherwise the show's backdrop (the server's stand-in is a square letter).
    var wide = item.PrimaryImageAspectRatio === undefined || item.PrimaryImageAspectRatio >= 1.3;
    var useStill = (item.Type === 'Episode' && wide) || item.Type === 'Audio' || item.Type === 'Photo';
    var id = useStill ? item.Id : (item.ParentBackdropItemId || item.SeriesId || item.Id);
    return this.server + '/Items/' + encodeURIComponent(id) + '/Images/' + (useStill ? 'Primary' : 'Backdrop') + '?' + query({ maxWidth: width || 640, quality: 80, api_key: this.token });
  };
  // Streaming sources (the same settings the PC app saves on the server): Real-Debrid key and plugins.
  Client.prototype.sync = function () { return this.request('/Starry/Sync'); };
  // Changes when the server's library gained or lost titles (files added to or deleted from the PC's folders).
  Client.prototype.revision = function () { return this.request('/Starry/Library/Revision', 'GET', null, 8000).then(function (d) { return (d && d.revision) || ''; }); };
  Client.prototype.addon = function (url) { return this.request('/Streaming/Addon', 'POST', { url: url }, 30000); };
  Client.prototype.remoteSession = function (url) { return this.request('/Playback/Remote', 'POST', { url: url }, 70000); };
  Client.prototype.setServer = function (value) {
    var self = this; self.server = normalize(value);
    try {
      localStorage.setItem('starry-tv-server', self.server);
      var list = JSON.parse(localStorage.getItem('starry-tv-servers') || '[]');
      list = [self.server].concat((list || []).filter(function (u) { return u !== self.server; })).slice(0, 6);
      localStorage.setItem('starry-tv-servers', JSON.stringify(list));
      if (self.token && self.user) localStorage.setItem('starry-tv-session', JSON.stringify({ server: self.server, token: self.token, user: self.user }));
    } catch (_) {}
  };
  // Profiles ("Who's watching"): listed without a password, opened with the profile's PIN when it has one.
  Client.prototype.profiles = function () { return this.request('/Web/Profiles'); };
  Client.prototype.selectProfile = function (id, pin) { return this.request('/Web/Profiles/Select', 'POST', { id: id, pin: pin || '' }); };
  Client.prototype.adopt = function (data, profile) {
    this.token = data.AccessToken; this.user = data.User;
    localStorage.setItem('starry-tv-session', JSON.stringify({ server: this.server, token: this.token, user: this.user })); try { localStorage.setItem('starry-tv-server', this.server); } catch (_) {}
    localStorage.setItem('starry-tv-profile', JSON.stringify(profile ? { id: profile.id, name: profile.name, emoji: profile.emoji || '', accent: profile.accent || '', avatar: profile.avatar || 0, isKids: !!profile.isKids } : {}));
  };
  Client.prototype.profile = function () { try { return JSON.parse(localStorage.getItem('starry-tv-profile') || 'null'); } catch (_) { return null; } };
  /* Watch history belongs to the profile: two people on the same account each have their own Continue Watching, resume points and watched marks. */
  Client.prototype.viewer = function () { var p = this.profile(); return p && p.id ? p.id : 'default'; };
  Client.prototype.keyOf = function (item) {
    if (!item) return null;
    if (item.remote && item.remote.meta && item.remote.meta.id) {
      var mid = item.remote.meta.id;
      if (item.remote.type === 'movie') return { show: 'movie:' + mid, key: 'movie' };
      var v = item.remote.video;
      if (v) return { show: mid, key: mid + ':' + (v.season != null ? v.season : 1) + ':' + (v.episode || v.number || 1) };
      return null;
    }
    if (item.Type === 'Movie') return { show: 'movie:' + item.Id, key: 'movie' };
    if (item.Type === 'Episode' && item.SeriesId) return { show: item.SeriesId, key: item.SeriesId + ':' + (item.ParentIndexNumber != null ? item.ParentIndexNumber : 1) + ':' + item.IndexNumber };
    return null;
  };
  Client.prototype.progressFor = function (show) { return this.request('/Starry/Viewing/Progress?' + query({ profileId: this.viewer(), show: show })).then(function (d) { return (d && d.progress) || {}; }); };
  Client.prototype.saveProgress = function (show, key, seconds, duration, played) {
    return this.request('/Starry/Viewing/Progress', 'POST', { profileId: this.viewer(), show: show, key: key, positionTicks: Math.round(Math.max(0, seconds) * 10000000), runTimeTicks: Math.round(Math.max(0, duration || 0) * 10000000), updatedAt: Date.now(), played: !!played });
  };
  Client.prototype.history = function () { return this.request('/Starry/History?' + query({ profileId: this.viewer() })).then(function (d) { return (d && d.entries) || []; }); };
  Client.prototype.remember = function (item) {
    if (item && item.remote && item.remote.meta && item.remote.meta.id) {
      var m = item.remote.meta, isSeries = item.remote.type === 'series', yr = parseInt(m.year || m.releaseInfo, 10) || null;
      return this.request('/Starry/History', 'POST', { profileId: this.viewer(), entries: [{
        id: m.id, name: m.name || 'Untitled', kind: isSeries ? 'Series' : 'Movie', source: 'stremio', year: yr, ts: Date.now(), providerId: m.imdb_id || m.id, poster: m.poster || '',
        stremio: { id: m.id, imdb_id: m.imdb_id || '', name: m.name || '', type: isSeries ? 'series' : 'movie', year: String(m.year || m.releaseInfo || ''), poster: m.poster || '', background: m.background || '', imdbRating: String(m.imdbRating || ''), description: m.description || '', genres: m.genres || [] }
      }] });
    }
    var movie = item.Type === 'Movie', id = movie ? item.Id : item.SeriesId; if (!id) return Promise.resolve();
    return this.request('/Starry/History', 'POST', { profileId: this.viewer(), entries: [{ id: id, name: (movie ? item.Name : item.SeriesName) || 'Untitled', kind: movie ? 'Movie' : 'Series', source: 'emby', year: item.ProductionYear || null, ts: Date.now() }] });
  };
  Client.prototype.watchlist = function () { return this.request('/Starry/Watchlist?' + query({ profileId: this.viewer() })).then(function (d) { return (d && d.entries) || []; }); };
  Client.prototype.saveWatchlist = function (entries, remove) { return this.request('/Starry/Watchlist', 'POST', { profileId: this.viewer(), entries: entries || [], remove: remove || [] }).then(function (d) { return (d && d.entries) || []; }); };
  Client.prototype.continueShow = function (seriesId) { return this.request('/Starry/Shows/' + encodeURIComponent(seriesId) + '/Continue?' + query({ profileId: this.viewer() })); };
  root.StarryAPI = Client; root.StarryURL = normalize; root.StarryQuery = query;
}(window));
