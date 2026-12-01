'use strict';
/* The music library: walks the chosen folders, reads what changed, groups songs into records and keeps small covers. Music files are only read. */
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { readTags, isMusic } = require('./tags');
const id = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16), low = s => String(s || '').trim().toLowerCase(), base = f => path.basename(f, path.extname(f));
const VAGUE = /^(unknown( album| artist)?|singles?|untitled|various|music|downloads?|<unknown>|\[unknown album\])$/i;
class Library {
  constructor(dir, shrink) { this.dir = dir; this.shrink = shrink; this.file = path.join(dir, 'library.json'); this.covers = path.join(dir, 'covers2'); fs.mkdirSync(this.covers, { recursive: true }); this.data = { folders: [], files: {}, liked: {} }; try { Object.assign(this.data, JSON.parse(fs.readFileSync(this.file, 'utf8'))); } catch (e) {} if (this.data.v !== 2) { this.data.v = 2; this.data.files = {}; } this.build(); }
  save() { const t = this.file + '.tmp'; fs.writeFileSync(t, JSON.stringify(this.data)); fs.renameSync(t, this.file); }
  addFolder(f) { f = path.resolve(f); if (!fs.existsSync(f) || !fs.statSync(f).isDirectory()) return false; const inside = this.data.folders.some(x => low(f + path.sep).startsWith(low(x + path.sep))); if (inside) return true; this.data.folders = this.data.folders.filter(x => !low(x + path.sep).startsWith(low(f + path.sep))).concat(f); this.save(); return true; }
  removeFolder(f) { this.data.folders = this.data.folders.filter(x => x !== f); Object.keys(this.data.files).forEach(p => { if (!this.data.folders.some(x => low(p).startsWith(low(x + path.sep)))) delete this.data.files[p]; }); this.save(); this.build(); }
  /* Walks and reads a little at a time so the window stays smooth. A folder that cannot be reached keeps its songs. */
  async scan(progress) {
    if (this.scanning) return this.scanning; this.scanning = (async () => {
      const found = [], dead = []; for (const root of this.data.folders) { if (!fs.existsSync(root)) { dead.push(root); continue; } const todo = [root]; while (todo.length) { const d = todo.pop(); let list; try { list = await fs.promises.readdir(d, { withFileTypes: true }); } catch (e) { dead.push(d); continue; } for (const e of list) { if (e.name.startsWith('.') || e.name.startsWith('$')) continue; const p = path.join(d, e.name); if (e.isDirectory()) todo.push(p); else if (e.isFile() && isMusic(p)) found.push(p); } } }
      const keep = {}; let n = 0, fresh = 0; for (const p of found) {
        n++; let st; try { st = await fs.promises.stat(p); } catch (e) { continue; } const was = this.data.files[p]; if (was && was.m === Math.floor(st.mtimeMs) && was.s === st.size) { keep[p] = was; continue; }
        const t = readTags(p), rec = { m: Math.floor(st.mtimeMs), s: st.size, a: was ? was.a : Math.floor(st.birthtimeMs || st.mtimeMs), t: t.title || '', ar: t.artist || '', aa: t.albumArtist || '', al: t.album || '', n: t.track || 0, d: t.disc || 0, y: t.year || 0, g: t.genre || '', l: Math.round((t.duration || 0) * 10) / 10 }; fresh++;
        if (t.picture) { rec.p = t.picture.length; const c = id(t.picture.subarray(0, 4096).toString('latin1') + t.picture.length); rec.c = c; const f = path.join(this.covers, c + '.jpg'); if (!fs.existsSync(f)) try { const j = this.shrink(t.picture); if (j) fs.writeFileSync(f, j); else delete rec.c; } catch (e) { delete rec.c; } }
        keep[p] = rec; if (fresh % 20 === 0) { progress && progress(n, found.length); await new Promise(r => setImmediate(r)); }
      }
      Object.keys(this.data.files).forEach(p => { if (!keep[p] && dead.some(x => low(p).startsWith(low(x + path.sep)))) keep[p] = this.data.files[p]; });
      this.data.files = keep; this.save(); this.build(); progress && progress(found.length, found.length); return { songs: found.length, fresh, missing: dead.length };
    })().finally(() => { this.scanning = null; }); return this.scanning;
  }
  /* Songs into records. No album name (or a vague one like "Singles") makes a song its own 45. Several artists in one folder's album make it Various Artists. */
  build() {
    const songs = [], groups = new Map(), byFolder = new Map(); this.paths = new Map(); this.folderArt = new Map(); this.beside = null;
    for (const [p, r] of Object.entries(this.data.files)) {
      const folder = path.dirname(p), name = base(p), guess = /^(?:\d{1,3}[\s._-]+)?(?:(.+?)\s+-\s+)?(.+)$/.exec(name), inRoot = this.data.folders.some(f => low(f) === low(folder)), song = { id: id(low(p)), title: r.t || (guess ? guess[2] : name), artist: r.ar || (guess && guess[1]) || (!inRoot && !this.data.folders.some(f => low(f) === low(path.dirname(folder))) ? path.basename(path.dirname(folder)) : '') || 'Unknown artist', n: r.n, d: r.d || 1, y: r.y, g: r.g, len: r.l, added: r.a, c: r.c || '', _p: r.p || 0, liked: !!this.data.liked[id(low(p))] };
      const album = VAGUE.test(r.al) ? '' : r.al, key = album ? low(folder) + '|' + low(album) : 'song|' + song.id; song._al = album || song.title; song._aa = r.aa; song._folder = folder; song._key = key; songs.push(song); this.paths.set(song.id, p); if (!byFolder.has(key)) byFolder.set(key, []); byFolder.get(key).push(song);
    }
    for (const [key, l] of byFolder) { const artists = new Set(l.map(s => low(s.artist))), aa = l.map(s => s._aa).find(a => a && !VAGUE.test(a)), who = aa || (artists.size > 2 ? 'Various Artists' : l[0].artist), k = key.startsWith('song|') ? key : low(who) + '|' + low(l[0]._al); if (!groups.has(k)) groups.set(k, { who, songs: [] }); groups.get(k).songs.push(...l); }
    const albums = []; for (const [k, g] of groups) {
      g.songs.sort((a, b) => a.d - b.d || (a.n || 999) - (b.n || 999) || a.title.localeCompare(b.title)); const seen = new Set(), list = g.songs.filter(s => { const x = low(s.title) + '|' + low(s.artist) + '|' + Math.round(s.len); if (seen.has(x)) return false; seen.add(x); return true; });
      const al = { id: id('album|' + k), name: g.songs[0]._al, artist: g.who, year: Math.max(0, ...list.map(s => s.y || 0)), added: Math.max(...list.map(s => s.added || 0)), c: (list.filter(s => s.c).sort((a, b) => b._p - a._p)[0] || {}).c || '', _p: Math.max(0, ...list.map(s => s._p)), songs: list.map(s => s.id), folder: g.songs[0]._folder }; al.len = list.reduce((t, s) => t + s.len, 0); list.forEach(s => { s.album = al.id; }); if (!k.startsWith('song|') && (!al.c || al._p < 25000)) { this.folderArt.set(al.id, al.folder); if (this.picture(al.folder, al._p)) al.c = ''; } delete al._p; albums.push(al);
    }
    const inAlbum = new Set(albums.flatMap(a => a.songs)); this.songs = songs.filter(s => inAlbum.has(s.id)).map(({ _al, _aa, _folder, _key, _p, ...s }) => s); this.albums = albums.map(({ folder, ...a }) => a);
  }
  view() { return { folders: this.data.folders.map(f => ({ path: f, ok: fs.existsSync(f) })), albums: this.albums, songs: this.songs, scanning: !!this.scanning }; }
  like(i, on) { if (on) this.data.liked[i] = Date.now(); else delete this.data.liked[i]; const s = this.songs.find(x => x.id === i); if (s) s.liked = !!on; this.save(); }
  /* The best picture standing beside the songs: the biggest, never Windows' small copies, and only when bigger than the one inside them. */
  picture(dir, over) { this.beside = this.beside || new Map(); if (!this.beside.has(dir)) { let best = null; try { for (const x of fs.readdirSync(dir)) { if (!/\.(jpe?g|png|webp)$/i.test(x) || /small|thumb/i.test(x)) continue; const f = path.join(dir, x), n = fs.statSync(f).size + (/^(cover|folder|front)/i.test(x) ? 2e6 : 0); if (!best || n > best.n) best = { f, n }; } } catch (e) {} this.beside.set(dir, best); } const b = this.beside.get(dir); return b && b.n % 2e6 > (over || 0) ? b.f : b && b.n > 2e6 && !over ? b.f : null; }
  /* A cover kept from the file, or a picture standing next to the songs. */
  cover(name) {
    if (/^[0-9a-f]{16}$/.test(name)) { const f = path.join(this.covers, name + '.jpg'); if (fs.existsSync(f)) return f; const dir = this.folderArt.get(name); if (dir) { const out = path.join(this.covers, 'f' + name + '.jpg'); if (fs.existsSync(out)) return out; const pick = this.picture(dir, 0); if (pick) try { const j = this.shrink(fs.readFileSync(pick)); if (j) { fs.writeFileSync(out, j); return out; } } catch (e) {} } } return null;
  }
}
module.exports = { Library };
