/* One way to talk to every kind of server. The app was written for Starry, which speaks the Jellyfin language; here Jellyfin, Emby and Plex
   answer the same questions. A server kind is chosen on the first screen and remembered on the TV. Written for Chromium 47. */
(function (root) {
  'use strict';
  var Base = root.StarryAPI, KINDS = { starry: 'Starry', jellyfin: 'Jellyfin', emby: 'Emby', plex: 'Plex' }, APP = 'Starry & Midnight', VERSION = '1.0.0';
  function read(key, usual) { try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : usual; } catch (e) { return usual; } }
  function write(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) {} }
  function enc(v) { return encodeURIComponent(v === undefined || v === null ? '' : v); }
  function later(v) { return Promise.resolve(v); }
  function extend(Child, parts) { Child.prototype = Object.create(Base.prototype); Child.prototype.constructor = Child; Object.keys(parts).forEach(function (k) { Child.prototype[k] = parts[k]; }); return Child; }

  /* A plain request to any address: the TV app may reach every site (see config.xml). */
  function http(method, url, o) {
    o = o || {};
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest(); xhr.open(method, url); xhr.timeout = o.timeout || 20000; Object.keys(o.headers || {}).forEach(function (k) { xhr.setRequestHeader(k, o.headers[k]); });
      xhr.onload = function () { if (xhr.status < 200 || xhr.status >= 300) { var e = new Error(xhr.status === 401 ? 'Your sign-in expired. Sign in again.' : 'The server could not complete this request (' + xhr.status + ').'); e.status = xhr.status; reject(e); return; } if (o.raw) { resolve(xhr); return; } if (!xhr.responseText) { resolve(null); return; } try { resolve(JSON.parse(xhr.responseText)); } catch (e2) { reject(new Error('That address did not answer like a media server. Check the address and port.')); } };
      xhr.onerror = function () { reject(new Error('Cannot reach that address. Check that it is on and on the same network.')); }; xhr.ontimeout = function () { reject(new Error('The server took too long to answer. Try again.')); };
      xhr.send(o.body === undefined ? null : o.body);
    });
  }

  /* What every server needs and only Starry provides itself: progress, history and My List of add-on titles, kept on this TV. */
  var local = {
    starry: false, viewer: function () { return 'default'; }, profile: function () { return null; }, profiles: function () { return later([]); }, sync: function () { return later({}); }, revision: function () { return later(''); },
    history: function () { return later([]); }, remember: function () { return later(); }, homeGenres: function () { return later([]); }, introSkip: function () { return later(null); }, remoteSession: function () { return Promise.reject(new Error('Not available.')); },
    progressFor: function (show) { return later((read('starry-tv-progress', {}))[show] || {}); },
    saveProgress: function (show, key, seconds, duration, played) { if (!/^(movie:)?(tt|kitsu|cloud)/.test(show)) return later(); var all = read('starry-tv-progress', {}); all[show] = all[show] || {}; all[show][key] = { positionTicks: Math.round(Math.max(0, seconds) * 1e7), runTimeTicks: Math.round((duration || 0) * 1e7), updatedAt: Date.now(), played: !!played }; write('starry-tv-progress', all); return later(); },
    watchlist: function () { return later(read('starry-tv-watchlist', [])); },
    saveWatchlist: function (entries, remove) { var gone = {}; (remove || []).concat((entries || []).map(function (e) { return e.id; })).forEach(function (id) { gone[id] = 1; }); var list = (entries || []).concat(read('starry-tv-watchlist', []).filter(function (e) { return !gone[e.id]; })); write('starry-tv-watchlist', list); return later(list); },
    continueShow: function (id) { return this.nextUp(id).then(function (l) { return l[0] ? { item: l[0], state: 'next' } : null; }); }
  };
  function mix(parts) { var out = {}; Object.keys(local).forEach(function (k) { out[k] = local[k]; }); Object.keys(parts).forEach(function (k) { out[k] = parts[k]; }); return out; }

  /* Every kind: catalogues and add-ons are asked directly by the TV. */
  Base.prototype.kind = 'starry'; Base.prototype.starry = true; Base.prototype.kindName = function () { return KINDS[this.kind]; };
  Base.prototype.catalog = function (url) { return http('GET', url, { headers: { Accept: 'application/json' } }); };
  Base.prototype.addon = Base.prototype.catalog;
  Base.prototype.picture = function (id, type, width) { return this.server + '/Items/' + enc(id) + '/Images/' + type + '?maxWidth=' + width + '&quality=80&' + (this.keyName || 'api_key') + '=' + enc(this.token); };
  Base.prototype.subtitleUrl = function (item, stream, source) { return this.server + '/Videos/' + enc(item.Id) + '/' + enc((source && source.Id) || item.Id) + '/Subtitles/' + stream.Index + '/0/Stream.vtt?' + (this.keyName || 'api_key') + '=' + enc(this.token); };
  Base.prototype.identify = function (base, ms) { return http('GET', base + '/System/Info/Public', { timeout: ms || 6000 }).then(function (d) { return d && d.Id ? String(d.Id) : ''; }, function (e) { return e.status ? '' : null; }); };
  Base.prototype.mediaUrl = (function (old) { return function (route) { return /^https?:/i.test(route) ? route : old.call(this, route); }; }(Base.prototype.mediaUrl));
  /* A file with its own address (an add-on or a debrid file) plays the same way whatever the server is. */
  Base.prototype.stream = function (item, o) {
    var self = this;
    if (item.directUrl) return later({ url: item.directUrl, start: 0, method: 'DirectPlay', source: { Id: 'direct', MediaStreams: [], RunTimeTicks: item.RunTimeTicks || 0, StarryRemote: true } });
    if (item.Type === 'Audio') return later(self.audio(item));
    return self.video(item, o);
  };
  Base.prototype.audio = function (item) { return { path: '/Audio/' + enc(item.Id) + '/stream', start: 0, method: 'DirectPlay' }; };
  /* Starry itself. */
  Base.prototype.video = function (item, o) {
    var self = this;
    return self.request('/Items/' + enc(item.Id) + '/PlaybackInfo', 'POST', { UserId: self.user.Id }).then(function (info) {
      var source = info.MediaSources && info.MediaSources[0]; if (!source) throw new Error('This title has no playable file.');
      if (!o.native) {
        var converted = !!source.StarryCompatStream || o.audioIndex !== null, parts = []; if (converted) parts.push('StartTimeTicks=' + Math.round((o.seconds || 0) * 1e7)); if (o.audioIndex !== null) parts.push('AudioStreamIndex=' + o.audioIndex);
        return { source: source, path: '/Videos/' + enc(item.Id) + '/play.mp4' + (parts.length ? '?' + parts.join('&') : ''), start: converted ? o.seconds || 0 : 0, method: converted ? 'Transcode' : 'DirectPlay' };
      }
      var body = { Device: { name: APP, manufacturer: 'Samsung', modelName: 'Tizen' }, Mode: o.compat ? 'compatibility' : 'auto', StartSeconds: o.seconds || 0 }; if (o.audioIndex !== null) body.AudioStreamIndex = o.audioIndex;
      return self.request('/Dlna/' + enc(item.Id) + '/Prepare', 'POST', body).then(function (plan) { plan.source = source; return plan; });
    });
  };

  /* ── Jellyfin and Emby ── */
  var PROFILE = {
    MaxStreamingBitrate: 60000000, MaxStaticBitrate: 100000000, MusicStreamingTranscodingBitrate: 320000,
    DirectPlayProfiles: [{ Type: 'Video', Container: 'mp4,m4v,mkv,mov,ts,m2ts,webm', VideoCodec: 'h264,hevc,vp9,mpeg4', AudioCodec: 'aac,mp3,ac3,eac3,flac,opus,vorbis,pcm' }, { Type: 'Audio', Container: 'mp3,aac,m4a,flac,ogg,wav' }],
    TranscodingProfiles: [{ Type: 'Video', Container: 'ts', Protocol: 'hls', VideoCodec: 'h264', AudioCodec: 'aac,ac3', Context: 'Streaming', MaxAudioChannels: '6', MinSegments: 1, BreakOnNonKeyFrames: false }, { Type: 'Audio', Container: 'mp3', Protocol: 'http', AudioCodec: 'mp3', Context: 'Streaming' }],
    CodecProfiles: [{ Type: 'Video', Codec: 'h264', Conditions: [{ Condition: 'LessThanEqual', Property: 'VideoLevel', Value: '52', IsRequired: false }] }], SubtitleProfiles: [{ Format: 'vtt', Method: 'External' }, { Format: 'srt', Method: 'External' }, { Format: 'ass', Method: 'External' }]
  };
  var PREVIEW = { MaxStreamingBitrate: 20000000, DirectPlayProfiles: [{ Type: 'Video', Container: 'mp4,m4v,webm', VideoCodec: 'h264,vp9', AudioCodec: 'aac,mp3,opus' }, { Type: 'Audio', Container: 'mp3,aac,m4a,flac,ogg,wav' }], TranscodingProfiles: [{ Type: 'Video', Container: 'mp4', Protocol: 'http', VideoCodec: 'h264', AudioCodec: 'aac', Context: 'Streaming' }], CodecProfiles: [], SubtitleProfiles: PROFILE.SubtitleProfiles };
  function Media() { Base.call(this); }
  extend(Media, mix({
    kind: 'jellyfin', keyName: 'ApiKey',
    authHeader: function () { return 'MediaBrowser Client="' + APP + '", Device="Samsung TV", DeviceId="' + this.deviceId + '", Version="' + VERSION + '"' + (this.token ? ', Token="' + this.token + '"' : ''); },
    request: function (route, method, body, timeout) {
      var head = { Accept: 'application/json' }, self = this; if (!self.server) return Promise.reject(new Error('Connect to your server first.'));
      head[self.kind === 'emby' ? 'X-Emby-Authorization' : 'Authorization'] = self.authHeader(); if (self.kind === 'emby' && self.token) head['X-Emby-Token'] = self.token; if (body !== undefined && body !== null) head['Content-Type'] = 'application/json';
      return http(method || 'GET', self.server + route, { headers: head, timeout: timeout || 25000, body: body === undefined || body === null ? undefined : JSON.stringify(body) });
    },
    keep: function (data) { if (!data || !data.AccessToken || !data.User) throw new Error('The server returned an incomplete sign-in.'); this.token = data.AccessToken; this.user = data.User; write('starry-tv-session', { server: this.server, token: this.token, user: { Id: this.user.Id, Name: this.user.Name } }); return data.User; },
    login: function (server, name, password) { var self = this; self.setServer(server); self.token = ''; self.user = null; return self.request('/Users/AuthenticateByName', 'POST', { Username: String(name || '').trim(), Pw: password || '' }).then(function (d) { return self.keep(d); }, function (e) { if (e.status === 401 || e.status === 403) e.message = 'That username or password is not right.'; throw e; }); },
    publicUsers: function () { return this.request('/Users/Public').then(function (l) { return l || []; }); },
    /* Jellyfin Quick Connect: the TV shows a code, the person types it in Jellyfin on their phone. */
    quickStart: function () { var self = this; return self.request('/QuickConnect/Initiate', 'POST').catch(function (e) { if (e.status === 405) return self.request('/QuickConnect/Initiate'); throw e; }); },
    quickCheck: function (secret) { var self = this; return self.request('/QuickConnect/Connect?secret=' + enc(secret)).then(function (d) { return d && d.Authenticated ? self.request('/Users/AuthenticateWithQuickConnect', 'POST', { Secret: secret }).then(function (x) { return self.keep(x); }) : null; }); },
    views: function () { return this.request('/Users/' + this.uid() + '/Views').then(function (d) { ((d && d.Items) || []).forEach(function (v) { if (v.CollectionType === 'tvshows' && /anime/i.test(v.Name || '')) v.StarryLibraryType = 'anime'; }); return d; }); },
    popular: function () { return this.list({ IncludeItemTypes: 'Movie,Series', SortBy: 'PlayCount,CommunityRating', SortOrder: 'Descending', Limit: 12 }); },
    nextUp: function (id) { return this.request('/Shows/NextUp?Limit=12&UserId=' + this.uid() + '&Fields=Overview' + (id ? '&SeriesId=' + enc(id) : '')).then(function (d) { return (d && d.Items) || []; }); },
    seasons: function (id) { return this.request('/Shows/' + enc(id) + '/Seasons?UserId=' + this.uid()).then(function (d) { return (d && d.Items) || []; }); },
    episodes: function (id, season) { return this.request('/Shows/' + enc(id) + '/Episodes?UserId=' + this.uid() + '&Fields=Overview' + (season ? '&SeasonId=' + enc(season) : '')).then(function (d) { return (d && d.Items) || []; }); },
    introSkip: function (id) {
      return this.request('/MediaSegments/' + enc(id) + '?includeSegmentTypes=Intro&includeSegmentTypes=Outro').then(function (d) { var out = {}; ((d && d.Items) || []).forEach(function (s) { out[s.Type === 'Outro' ? 'credits' : 'intro'] = { start: s.StartTicks / 1e7, end: s.EndTicks / 1e7 }; }); return out.intro || out.credits ? out : null; }).catch(function () { return null; });
    },
    audio: function (item) { return { path: '/Audio/' + enc(item.Id) + '/stream?static=true', start: 0, method: 'DirectPlay' }; },
    mediaUrl: function (route) { if (/^https?:/i.test(route)) return route; return this.server + route + (/[?&](api_key|ApiKey)=/i.test(route) ? '' : (route.indexOf('?') < 0 ? '?' : '&') + this.keyName + '=' + enc(this.token)); },
    video: function (item, o) {
      var self = this, audio = o.audioIndex !== null && o.audioIndex !== undefined, body = { UserId: self.user.Id, DeviceProfile: o.native ? PROFILE : PREVIEW, MaxStreamingBitrate: PROFILE.MaxStreamingBitrate, AutoOpenLiveStream: true, EnableDirectPlay: !o.compat && !audio, EnableDirectStream: !o.compat, EnableTranscoding: true, StartTimeTicks: Math.round((o.seconds || 0) * 1e7) };
      if (audio) body.AudioStreamIndex = o.audioIndex;
      return self.request('/Items/' + enc(item.Id) + '/PlaybackInfo?UserId=' + self.uid(), 'POST', body).then(function (info) {
        var s = info && info.MediaSources && info.MediaSources[0]; if (!s) throw new Error('This title has no playable file.'); self.session = { PlaySessionId: info.PlaySessionId, MediaSourceId: s.Id, PlayMethod: s.SupportsDirectPlay && !audio && !o.compat ? 'DirectPlay' : 'Transcode' };
        if (s.SupportsDirectPlay && !audio && !o.compat) return { source: s, path: '/Videos/' + enc(item.Id) + '/stream?static=true&MediaSourceId=' + enc(s.Id) + '&PlaySessionId=' + enc(info.PlaySessionId) + (s.Container ? '&Container=' + enc(s.Container.split(',')[0]) : ''), start: 0, method: 'DirectPlay' };
        if (!s.TranscodingUrl) throw new Error('The server cannot convert this title for the TV.');
        // an HLS conversion covers the whole film, so it can be moved around in; a plain one starts where it was asked to
        var hls = /m3u8/i.test(s.TranscodingUrl); return { source: s, path: s.TranscodingUrl, start: hls ? 0 : o.seconds || 0, method: hls ? 'HLS' : 'Transcode' };
      });
    },
    report: function (kind, item, seconds, paused) { var b = { ItemId: item.Id, PositionTicks: Math.round(Math.max(0, seconds) * 1e7), IsPaused: !!paused, CanSeek: true }, x = this.session || {}; if (item.directUrl) return later(); Object.keys(x).forEach(function (k) { if (x[k]) b[k] = x[k]; }); return this.request('/Sessions/Playing' + (kind ? '/' + kind : ''), 'POST', b); }
  }));
  function Emby() { Media.call(this); } Emby.prototype = Object.create(Media.prototype); Emby.prototype.constructor = Emby; Emby.prototype.kind = 'emby'; Emby.prototype.keyName = 'api_key'; Emby.prototype.introSkip = function () { return later(null); };

  /* ── Plex ── answers are turned into the same shape as everyone else's. */
  var TYPE = { movie: 'Movie', show: 'Series', season: 'Season', episode: 'Episode', artist: 'MusicArtist', album: 'MusicAlbum', track: 'Audio' }, NUMBER = { Movie: 1, Series: 2, Season: 3, Episode: 4, MusicArtist: 8, MusicAlbum: 9, Audio: 10 }, SECTION = { Movie: 'movie', Series: 'show', Season: 'show', Episode: 'show', MusicArtist: 'artist', MusicAlbum: 'artist', Audio: 'artist' };
  var ORDER = { SortName: 'titleSort', DateCreated: 'addedAt', CommunityRating: 'audienceRating', Random: 'random', ProductionYear: 'year', PlayCount: 'viewCount', IndexNumber: 'index', DatePlayed: 'lastViewedAt' }, PLEXTV = 'https://plex.tv/api/v2';
  function tags(l) { return (l || []).map(function (t) { return t.tag; }); }
  function Plex() { Base.call(this); this.cloud = root.STARRY_PLEX_TV || PLEXTV; }
  extend(Plex, mix({
    kind: 'plex',
    identity: function () { return { 'X-Plex-Client-Identifier': this.deviceId, 'X-Plex-Product': APP, 'X-Plex-Version': VERSION, 'X-Plex-Platform': 'Tizen', 'X-Plex-Device': 'Samsung TV', 'X-Plex-Device-Name': APP }; },
    identityQuery: function () { var i = this.identity(); return Object.keys(i).map(function (k) { return k + '=' + enc(i[k]); }).join('&') + '&X-Plex-Token=' + enc(this.token); },
    request: function (route, method, body, timeout) { var head = this.identity(); head.Accept = 'application/json'; if (this.token) head['X-Plex-Token'] = this.token; if (!this.server) return Promise.reject(new Error('Connect to your Plex server first.')); return http(method || 'GET', this.server + route, { headers: head, timeout: timeout || 25000 }); },
    box: function (route) { return this.request(route).then(function (d) { return (d && d.MediaContainer) || {}; }); },
    /* Signing in: a code to type at plex.tv/link, then a choice of this account's servers. */
    pinStart: function () { var h = this.identity(); h.Accept = 'application/json'; return http('POST', this.cloud + '/pins', { headers: h }); },
    pinCheck: function (id) { var h = this.identity(); h.Accept = 'application/json'; return http('GET', this.cloud + '/pins/' + enc(id), { headers: h }).then(function (d) { return (d && d.authToken) || ''; }); },
    plexServers: function (account) { var h = this.identity(); h.Accept = 'application/json'; h['X-Plex-Token'] = account; return Promise.all([http('GET', this.cloud + '/resources?includeHttps=1&includeRelay=1', { headers: h }), http('GET', this.cloud + '/user', { headers: h }).catch(function () { return null; })]).then(function (d) { return { user: d[1], servers: (d[0] || []).filter(function (r) { return /server/.test(r.provides || ''); }) }; }); },
    /* The first of a server's addresses that answers, home ones before away ones. */
    plexConnect: function (server, user) {
      var self = this, h = self.identity(); h.Accept = 'application/json'; h['X-Plex-Token'] = server.accessToken;
      var list = (server.connections || []).slice().sort(function (a, b) { return (a.relay ? 2 : a.local ? 0 : 1) - (b.relay ? 2 : b.local ? 0 : 1); }), tries = []; list.forEach(function (c) { if (c.local && c.address) tries.push('http://' + c.address + ':' + c.port); tries.push(c.uri); });
      return tries.reduce(function (before, uri) { return before.then(function (found) { return found || http('GET', uri + '/identity', { headers: h, timeout: 5000 }).then(function () { return uri; }, function () { return ''; }); }); }, later('')).then(function (uri) {
        if (!uri) throw new Error('Your Plex server did not answer. Check that it is on.'); self.token = server.accessToken; self.user = { Id: String((user && user.id) || server.clientIdentifier), Name: (user && (user.friendlyName || user.title || user.username)) || server.name }; self.setServer(uri); write('starry-tv-session', { server: self.server, token: self.token, user: self.user }); return self.user;
      });
    },
    identify: function (base, ms) { return http('GET', base + '/identity', { timeout: ms || 6000, headers: { Accept: 'application/json' } }).then(function (d) { return (d && d.MediaContainer && d.MediaContainer.machineIdentifier) || ''; }, function (e) { return e.status ? '' : null; }); },
    views: function () { var self = this; return self.box('/library/sections').then(function (b) { self.sections = b.Directory || []; return { Items: self.sections.map(function (d) { var v = { Id: String(d.key), Name: d.title, CollectionType: { movie: 'movies', show: 'tvshows', artist: 'music' }[d.type] || d.type }; if (d.type === 'show' && /anime/i.test(d.title || '')) v.StarryLibraryType = 'anime'; return v; }) }; }); },
    getSections: function () { var self = this; return self.sections ? later(self.sections) : self.views().then(function () { return self.sections; }); },
    toItem: function (m) {
      var t = TYPE[m.type] || m.type, whole = m.leafCount || 0, seen = m.viewedLeafCount || 0, group = t === 'Series' || t === 'Season' || t === 'MusicAlbum', run = (m.duration || 0) * 10000, pos = (m.viewOffset || 0) * 10000, guid = {}, liked = read('starry-tv-favorites', {});
      (m.Guid || []).forEach(function (g) { var x = /^(\w+):\/\/(.+)$/.exec(g.id || ''); if (x) guid[x[1].charAt(0).toUpperCase() + x[1].slice(1)] = x[2]; });
      var i = { Id: String(m.ratingKey), Name: m.title || '', Type: t, Overview: m.summary || '', ProductionYear: m.year || m.parentYear || null, OfficialRating: m.contentRating || '', CommunityRating: m.audienceRating || m.rating || null, Genres: tags(m.Genre), RunTimeTicks: t === 'Series' || t === 'Season' ? 0 : run, ProviderIds: guid, DateCreated: m.addedAt ? new Date(m.addedAt * 1000).toISOString() : '',
        BackdropImageTags: m.art ? ['plex'] : [], ImageTags: m.thumb ? { Primary: 'plex' } : {}, ParentIndexNumber: m.parentIndex, IndexNumber: m.index, People: (m.Role || []).slice(0, 20).map(function (r) { return { Name: r.tag, Role: r.role || '', Type: 'Actor' }; }), ChildCount: m.childCount || m.leafCount || 0,
        UserData: { Played: group ? whole > 0 && seen >= whole : (m.viewCount || 0) > 0 && !m.viewOffset, PlaybackPositionTicks: group ? 0 : pos, PlayedPercentage: group ? 0 : run && pos ? Math.min(100, pos / run * 100) : 0, UnplayedItemCount: group ? Math.max(0, whole - seen) : 0, IsFavorite: !!liked[m.ratingKey] } };
      if (t === 'Episode') { i.SeriesId = String(m.grandparentRatingKey || ''); i.SeriesName = m.grandparentTitle || ''; i.SeasonId = String(m.parentRatingKey || ''); i.ParentBackdropItemId = i.SeriesId; i.PrimaryImageAspectRatio = 1.78; }
      if (t === 'Season') { i.SeriesId = String(m.parentRatingKey || ''); i.SeriesName = m.parentTitle || ''; }
      if (t === 'MusicAlbum') { i.AlbumArtist = m.parentTitle || ''; i.ParentId = String(m.parentRatingKey || ''); }
      if (t === 'Audio') { i.AlbumId = i.ParentId = String(m.parentRatingKey || ''); i.Album = m.parentTitle || ''; i.AlbumArtist = m.originalTitle || m.grandparentTitle || ''; i.ParentIndexNumber = m.parentIndex; }
      if (m.Media && m.Media[0]) i._media = m.Media; return i;
    },
    items: function (route) { var self = this; return self.box(route).then(function (b) { return (b.Metadata || []).map(function (m) { return self.toItem(m); }); }); },
    item: function (id) { return this.items('/library/metadata/' + enc(id) + '?includeGuids=1').then(function (l) { if (!l[0]) { var e = new Error('That title is not on your server any more.'); e.status = 404; throw e; } return l[0]; }); },
    list: function (v) {
      var self = this, limit = v.Limit || 24, want = String(v.IncludeItemTypes || 'Movie,Series').split(',').filter(function (t) { return NUMBER[t]; }), liked = read('starry-tv-favorites', {});
      function keep(i) { return want.indexOf(i.Type) >= 0 && (!v.MinCommunityRating || (i.CommunityRating || 0) >= v.MinCommunityRating) && (!v.Genres || (i.Genres || []).indexOf(v.Genres) >= 0); }
      if (v.Filters === 'IsFavorite') { var ids = Object.keys(liked); return ids.length ? self.items('/library/metadata/' + ids.slice(0, 200).join(',')).then(function (l) { return l.filter(keep).slice(0, limit); }, function () { return []; }) : later([]); }
      if (v.ArtistIds) return self.items('/library/metadata/' + enc(v.ArtistIds) + '/children');
      if (v.SearchTerm) return self.box('/hubs/search?limit=' + Math.min(limit, 40) + '&query=' + enc(v.SearchTerm)).then(function (b) { var out = []; (b.Hub || []).forEach(function (x) { (x.Metadata || []).forEach(function (m) { var i = self.toItem(m); if (keep(i)) out.push(i); }); }); return out.slice(0, limit); });
      return self.getSections().then(function (all) {
        var inside = v.ParentId && all.filter(function (s) { return String(s.key) === String(v.ParentId); })[0];
        if (v.ParentId && !inside) return self.items('/library/metadata/' + enc(v.ParentId) + '/children').then(function (l) { return l.filter(function (i) { return want.indexOf(i.Type) >= 0; }); });
        var sort = String(v.SortBy || 'SortName').split(',')[0], key = ORDER[sort] || 'titleSort', down = /desc/i.test(v.SortOrder || ''), most = v.Genres || v.MinCommunityRating ? 3000 : limit, asks = [];
        want.forEach(function (t) { all.forEach(function (s) { if (s.type !== SECTION[t] || (inside && s !== inside)) return; asks.push(self.items('/library/sections/' + enc(s.key) + '/all?type=' + NUMBER[t] + '&sort=' + key + (down ? ':desc' : '') + (t === 'Movie' || t === 'Series' ? '&includeGuids=1' : '') + '&X-Plex-Container-Start=0&X-Plex-Container-Size=' + most).catch(function () { return []; })); }); });
        return Promise.all(asks).then(function (lists) {
          var out = [].concat.apply([], lists).filter(keep); function val(i) { return sort === 'DateCreated' ? i.DateCreated : sort === 'CommunityRating' ? i.CommunityRating || 0 : sort === 'ProductionYear' ? i.ProductionYear || 0 : sort === 'IndexNumber' ? i.IndexNumber || 0 : (i.Name || '').toLowerCase(); }
          if (lists.length > 1) { if (sort === 'Random') out.sort(function () { return Math.random() - 0.5; }); else if (sort !== 'PlayCount' && sort !== 'DatePlayed') out.sort(function (a, b) { var x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : 0) * (down ? -1 : 1); }); }
          return out.slice(0, limit);
        });
      });
    },
    popular: function () { return this.list({ IncludeItemTypes: 'Movie,Series', SortBy: 'CommunityRating', SortOrder: 'Descending', Limit: 12 }); },
    latest: function () { return this.list({ IncludeItemTypes: 'Movie,Series', SortBy: 'DateCreated', SortOrder: 'Descending', Limit: 18 }).then(function (l) { return { Items: l }; }); },
    resume: function () { return this.items('/library/onDeck').then(function (l) { return { Items: l.filter(function (i) { return i.UserData.PlaybackPositionTicks > 0; }) }; }); },
    nextUp: function (id) { var self = this; if (!id) return self.items('/library/onDeck').then(function (l) { return l.filter(function (i) { return i.Type === 'Episode' && !(i.UserData.PlaybackPositionTicks > 0); }); }); return self.box('/library/metadata/' + enc(id) + '?includeOnDeck=1').then(function (b) { var m = b.Metadata && b.Metadata[0], d = m && m.OnDeck && m.OnDeck.Metadata; d = d && (d.length ? d[0] : d); return d && d.ratingKey ? [self.toItem(d)] : self.episodes(id).then(function (l) { var one = l.filter(function (e) { return !e.UserData.Played; })[0] || l[0]; return one ? [one] : []; }); }); },
    seasons: function (id) { return this.items('/library/metadata/' + enc(id) + '/children').then(function (l) { return l.filter(function (i) { return i.Type === 'Season'; }); }); },
    episodes: function (id, season) { return this.items('/library/metadata/' + enc(season || id) + (season ? '/children' : '/allLeaves')); },
    favorite: function (item, on) { var l = read('starry-tv-favorites', {}); if (on) l[item.Id] = Date.now(); else delete l[item.Id]; write('starry-tv-favorites', l); return later(); },
    watched: function (item, on) { return this.request('/:/' + (on ? 'scrobble' : 'unscrobble') + '?identifier=com.plexapp.plugins.library&key=' + enc(item.Id), 'GET', null).catch(function (e) { if (!e.status) throw e; }); },
    photo: function (path, w, hh) { return this.server + '/photo/:/transcode?width=' + w + '&height=' + hh + '&minSize=1&upscale=0&url=' + enc(path) + '&X-Plex-Token=' + enc(this.token); },
    picture: function (id, type, w) { return this.photo('/library/metadata/' + id + (type === 'Backdrop' ? '/art' : '/thumb'), w, Math.round(type === 'Backdrop' ? w * 0.5625 : w * 1.5)); },
    image: function (item, wide) { var id = wide ? item.ParentBackdropItemId || item.Id : item.SeriesId && item.Type === 'Episode' ? item.SeriesId : item.Id; return this.picture(id, wide ? 'Backdrop' : 'Primary', wide ? 1920 : 420); },
    landscape: function (item, w) { return item.Type === 'Episode' ? this.photo('/library/metadata/' + item.Id + '/thumb', w || 640, Math.round((w || 640) * 0.5625)) : this.picture(item.ParentBackdropItemId || item.SeriesId || item.Id, 'Backdrop', w || 640); },
    subtitleUrl: function (item, stream) { return this.server + stream._key + (stream._key.indexOf('?') < 0 ? '?' : '&') + 'X-Plex-Token=' + enc(this.token); },
    mediaUrl: function (route) { return /^https?:/i.test(route) ? route : this.server + route; },
    part: function (item) { var self = this; return (item._media && item._media[0].Part && item._media[0].Part[0].Stream ? later(item) : self.item(item.Id)).then(function (i) { var m = i._media && i._media[0], p = m && m.Part && m.Part[0]; if (!p) throw new Error('This title has no playable file.'); return { media: m, part: p }; }); },
    audio: function (item) { var self = this; return self.part(item).then(function (x) { return { path: x.part.key + '?X-Plex-Token=' + enc(self.token), start: 0, method: 'DirectPlay' }; }); },
    video: function (item, o) {
      var self = this, pick = o.audioIndex !== null && o.audioIndex !== undefined;
      return self.part(item).then(function (x) {
        var streams = (x.part.Stream || []).map(function (s) { return { Type: { 1: 'Video', 2: 'Audio', 3: 'Subtitle' }[s.streamType] || 'Data', Index: s.id, Language: s.languageCode || s.languageTag || '', Codec: s.codec || '', Title: s.title || '', DisplayTitle: s.displayTitle || '', IsDefault: !!(s.selected || s.default), IsForced: !!s.forced, IsExternal: !!s.key, IsTextSubtitleStream: s.streamType === 3 && !!s.key, Channels: s.channels, Height: s.height, Width: s.width, BitRate: s.bitrate ? s.bitrate * 1000 : undefined, _key: s.key || '' }; }).filter(function (s) { return s.Type !== 'Subtitle' || s._key; });
        var source = { Id: String(x.part.id), Container: x.media.container || x.part.container || '', RunTimeTicks: (x.media.duration || x.part.duration || 0) * 10000, Size: x.part.size, Path: x.part.file || '', MediaStreams: streams };
        var direct = !o.compat && !pick && (o.native ? /^(mp4|m4v|mov|mkv|mpegts|ts|webm)$/i.test(source.Container) : /^(mp4|m4v|webm)$/i.test(source.Container) && /^(h264|vp9|vp8)$/i.test(x.media.videoCodec || '') && /^(aac|mp3|opus)$/i.test(x.media.audioCodec || ''));
        if (direct) return { source: source, path: x.part.key + '?X-Plex-Token=' + enc(self.token), start: 0, method: 'DirectPlay' };
        var ready = pick ? self.request('/library/parts/' + enc(x.part.id) + '?audioStreamID=' + enc(o.audioIndex) + '&allParts=1', 'PUT').catch(function () {}) : later();
        return ready.then(function () { self.run = self.deviceId + '-' + Date.now().toString(36); return { source: source, path: '/video/:/transcode/universal/start.m3u8?path=' + enc('/library/metadata/' + item.Id) + '&mediaIndex=0&partIndex=0&protocol=hls&fastSeek=1&directPlay=0&directStream=' + (o.compat ? 0 : 1) + '&directStreamAudio=1&videoQuality=100&videoResolution=1920x1080&maxVideoBitrate=20000&subtitles=none&copyts=1&offset=' + Math.round(o.seconds || 0) + '&session=' + enc(self.run) + '&X-Plex-Session-Identifier=' + enc(self.run) + '&' + self.identityQuery(), start: 0, method: 'HLS' }; });
      });
    },
    report: function (kind, item, seconds, paused, duration) { if (item.directUrl) return later(); return this.request('/:/timeline?ratingKey=' + enc(item.Id) + '&key=' + enc('/library/metadata/' + item.Id) + '&state=' + (kind === 'Stopped' ? 'stopped' : paused ? 'paused' : 'playing') + '&time=' + Math.round(Math.max(0, seconds) * 1000) + '&duration=' + Math.round((duration || 0) * 1000) + '&' + this.identityQuery()).catch(function () {}); }
  }));

  root.StarryServers = {
    kinds: KINDS, http: http, read: read, write: write, kind: function () { var k = read('starry-tv-kind', ''); return KINDS[k] ? k : ''; },
    choose: function (k) { write('starry-tv-kind', k); try { ['starry-tv-session', 'starry-tv-profile', 'starry-tv-server', 'starry-tv-server-id', 'starry-tv-servers'].forEach(function (x) { localStorage.removeItem(x); }); } catch (e) {} },
    create: function (k) { k = k || this.kind(); return k === 'plex' ? new Plex() : k === 'emby' ? new Emby() : k === 'jellyfin' ? new Media() : new Base(); }
  };
}(window));
