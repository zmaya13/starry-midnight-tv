/* Optional add-ons, off until someone turns them on in Settings. Two parts, both using only what the person brings:
   - a debrid account (their own key) to play files already in their own cloud, and
   - add-on links they type in themselves. This app comes with no sources, no links and no accounts. Written for Chromium 47. */
window.StarryDebrid = (function () {
  'use strict';
  var http = window.StarryServers.http, read = window.StarryServers.read, write = window.StarryServers.write, VIDEO = /\.(mkv|mp4|m4v|avi|mov|ts|m2ts|webm|wmv|mpg|mpeg)$/i;
  var BASE = window.STARRY_DEBRID || { rd: 'https://api.real-debrid.com/rest/1.0', ad: 'https://api.alldebrid.com', pm: 'https://www.premiumize.me/api', dl: 'https://debrid-link.com/api/v2', tb: 'https://api.torbox.app/v1/api' };
  function bearer(k) { return { Authorization: 'Bearer ' + k, Accept: 'application/json' }; }
  function form(o) { return Object.keys(o).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(o[k]); }).join('&'); }
  function post(url, k, o) { var head = bearer(k); head['Content-Type'] = 'application/x-www-form-urlencoded'; return http('POST', url, { headers: head, body: form(o || {}) }); }
  function days(unix) { var d = Math.round((unix * 1000 - Date.now()) / 86400000); return d > 0 ? d + ' days left' : ''; }
  function bad(name) { return function (e) { if (e.status === 401 || e.status === 403) { e.message = 'That key was not accepted by ' + name + '.'; e.rejected = true; } throw e; }; }
  function refused(name) { var e = new Error('That key was not accepted by ' + name + '.'); e.rejected = true; return e; }
  function leaf(p) { return String(p || '').split('/').pop(); }
  function flat(list, out, path) { (list || []).forEach(function (f) { if (f.e) flat(f.e, out, path + f.n + '/'); else if (f.l) out.push({ name: f.n, size: f.s || 0, link: f.l }); }); return out; }
  /* Each service: check(key) says whose account it is; list(key) gives what is ready in their cloud; a file's open() gives its address. */
  var services = {
    rd: { name: 'Real-Debrid', where: 'real-debrid.com/apitoken',
      check: function (k) { return http('GET', BASE.rd + '/user', { headers: bearer(k) }).then(function (u) { return { user: u.username || '', plan: u.type === 'premium' ? Math.round((u.premium || 0) / 86400) + ' days left' : 'Free' }; }).catch(bad('Real-Debrid')); },
      list: function (k) { return http('GET', BASE.rd + '/torrents?limit=200', { headers: bearer(k) }).then(function (l) { return (l || []).filter(function (t) { return t.status === 'downloaded'; }).map(function (t) { return { id: t.id, name: t.filename, size: t.bytes || 0, files: function () { return http('GET', BASE.rd + '/torrents/info/' + encodeURIComponent(t.id), { headers: bearer(k) }).then(function (d) { var picked = (d.files || []).filter(function (f) { return f.selected; }); return picked.map(function (f, n) { return { name: leaf(f.path), size: f.bytes || 0, link: (d.links || [])[n] }; }).filter(function (f) { return f.link; }).map(function (f) { f.open = function () { return post(BASE.rd + '/unrestrict/link', k, { link: f.link }).then(function (x) { return x.download; }); }; return f; }); }); } }; }); }); } },
    ad: { name: 'AllDebrid', where: 'alldebrid.com/apikeys',
      ok: function (d) { if (!d || d.status !== 'success') { var e = new Error((d && d.error && d.error.message) || 'AllDebrid could not answer.'); if (d && d.error && /AUTH/.test(d.error.code || '')) e = refused('AllDebrid'); throw e; } return d.data; },
      check: function (k) { return http('GET', BASE.ad + '/v4/user', { headers: bearer(k) }).then(services.ad.ok).then(function (d) { var u = d.user || {}; return { user: u.username || '', plan: u.isPremium ? days(u.premiumUntil) || 'Premium' : 'Free' }; }).catch(bad('AllDebrid')); },
      list: function (k) { return post(BASE.ad + '/v4.1/magnet/status', k).then(services.ad.ok).then(function (d) { var l = d.magnets || []; if (!Array.isArray(l)) l = Object.keys(l).map(function (x) { return l[x]; }); return l.filter(function (m) { return m.statusCode === 4 || m.status === 'Ready'; }).map(function (m) { return { id: String(m.id), name: m.filename, size: m.size || 0, files: function () { return post(BASE.ad + '/v4/magnet/files', k, { 'id[]': m.id }).then(services.ad.ok).then(function (x) { var one = (x.magnets || [])[0] || {}; return flat(one.files, [], '').map(function (f) { f.open = function () { return post(BASE.ad + '/v4/link/unlock', k, { link: f.link }).then(services.ad.ok).then(function (y) { return y.link; }); }; return f; }); }); } }; }); }); } },
    pm: { name: 'Premiumize', where: 'premiumize.me/account',
      ok: function (d) { if (!d || d.status !== 'success') { var t = (d && d.message) || 'Premiumize could not answer.'; if (/auth|log|key/i.test(t)) throw refused('Premiumize'); throw new Error(t); } return d; },
      check: function (k) { return http('GET', BASE.pm + '/account/info?apikey=' + encodeURIComponent(k)).then(services.pm.ok).then(function (d) { return { user: String(d.customer_id || ''), plan: d.premium_until ? days(d.premium_until) || 'Expired' : 'Free' }; }).catch(bad('Premiumize')); },
      list: function (k) { return services.pm.folder(k, ''); },
      folder: function (k, id) { return http('GET', BASE.pm + '/folder/list?apikey=' + encodeURIComponent(k) + (id ? '&id=' + encodeURIComponent(id) : '')).then(services.pm.ok).then(function (d) { return (d.content || []).map(function (x) { var one = { name: x.name, size: x.size || 0, open: function () { return Promise.resolve(x.link || x.stream_link); } }; return x.type === 'folder' ? { id: x.id, name: x.name, size: 0, files: function () { return services.pm.folder(k, x.id).then(function (l) { return Promise.all(l.map(function (i) { return i.open ? [i] : i.files(); })).then(function (a) { return [].concat.apply([], a); }); }); } } : { id: x.id, name: x.name, size: x.size || 0, open: one.open, files: function () { return Promise.resolve([one]); } }; }); }); } },
    dl: { name: 'Debrid-Link', where: 'debrid-link.com/webapp/apikey',
      ok: function (d) { if (!d || d.success === false) { if (/token|auth/i.test((d && d.error) || '')) throw refused('Debrid-Link'); throw new Error('Debrid-Link could not answer.'); } return d.value; },
      check: function (k) { return http('GET', BASE.dl + '/account/infos', { headers: bearer(k) }).then(services.dl.ok).then(function (u) { return { user: u.pseudo || u.email || '', plan: u.premiumLeft > 0 ? Math.round(u.premiumLeft / 86400) + ' days left' : 'Free' }; }).catch(bad('Debrid-Link')); },
      list: function (k) { return http('GET', BASE.dl + '/seedbox/list?perPage=50', { headers: bearer(k) }).then(services.dl.ok).then(function (l) { return (l || []).filter(function (t) { return t.downloadPercent === 100; }).map(function (t) { return { id: t.id, name: t.name, size: t.totalSize || 0, files: function () { return Promise.resolve((t.files || []).map(function (f) { return { name: f.name, size: f.size || 0, open: function () { return Promise.resolve(f.downloadUrl); } }; })); } }; }); }); } },
    tb: { name: 'TorBox', where: 'torbox.app/settings',
      ok: function (d) { if (!d || d.success === false) { if (/token|auth/i.test(((d && d.error) || '') + ((d && d.detail) || ''))) throw refused('TorBox'); throw new Error((d && d.detail) || 'TorBox could not answer.'); } return d.data; },
      check: function (k) { return http('GET', BASE.tb + '/user/me', { headers: bearer(k) }).then(services.tb.ok).then(function (u) { return { user: u.email ? u.email.replace(/(.).*(@.*)/, '$1…$2') : '', plan: ['Free', 'Essential', 'Pro', 'Standard'][u.plan] || '' }; }).catch(bad('TorBox')); },
      list: function (k) { return http('GET', BASE.tb + '/torrents/mylist', { headers: bearer(k) }).then(services.tb.ok).then(function (l) { return (l || []).filter(function (t) { return t.download_finished || t.cached; }).map(function (t) { return { id: String(t.id), name: t.name, size: t.size || 0, files: function () { return Promise.resolve((t.files || []).map(function (f) { return { name: f.short_name || leaf(f.name), size: f.size || 0, open: function () { return http('GET', BASE.tb + '/torrents/requestdl?token=' + encodeURIComponent(k) + '&torrent_id=' + encodeURIComponent(t.id) + '&file_id=' + encodeURIComponent(f.id), { headers: bearer(k) }).then(services.tb.ok); } }; })); } }; }); }); } }
  };
  function accounts() { return read('starry-tv-debrid', {}); }
  function save(id, key, info) { var a = accounts(); if (key) a[id] = { key: key, user: (info && info.user) || '', plan: (info && info.plan) || '' }; else delete a[id]; write('starry-tv-debrid', a); }
  /* Everything playable in every connected cloud. One service being down never hides the others. */
  function cloud() {
    var a = accounts(), ids = Object.keys(a).filter(function (id) { return services[id]; });
    return Promise.all(ids.map(function (id) { return services[id].list(a[id].key).then(function (l) { return { id: id, name: services[id].name, list: l.filter(function (x) { return x.name; }) }; }, function (e) { return { id: id, name: services[id].name, list: [], error: e.message }; }); }));
  }
  function videos(files) { return files.filter(function (f) { return VIDEO.test(f.name); }).sort(function (x, y) { return x.name.toLowerCase() < y.name.toLowerCase() ? -1 : 1; }); }
  /* Add-on links: a manifest the person types in. */
  function addons() { return read('starry-tv-addons', []); }
  function addAddon(url) {
    url = String(url || '').trim().replace(/^stremio:\/\//i, 'https://'); if (!/^https?:\/\//i.test(url)) url = 'https://' + url; if (!/manifest\.json$/i.test(url)) url = url.replace(/\/+$/, '') + '/manifest.json';
    return http('GET', url, { headers: { Accept: 'application/json' } }).then(function (m) { if (!m || !m.id || !m.resources) throw new Error('That link is not an add-on.'); var l = addons().filter(function (x) { return x.url !== url; }); l.push({ url: url, manifest: { id: m.id, name: m.name || 'Add-on', resources: m.resources, types: m.types || [], idPrefixes: m.idPrefixes || [] } }); write('starry-tv-addons', l); return m.name || 'Add-on'; });
  }
  function removeAddon(url) { write('starry-tv-addons', addons().filter(function (x) { return x.url !== url; })); }
  return { services: services, accounts: accounts, save: save, cloud: cloud, videos: videos, addons: addons, addAddon: addAddon, removeAddon: removeAddon, on: function () { return read('starry-tv-addons-on', false) === true; }, set: function (v) { write('starry-tv-addons-on', !!v); } };
}());
