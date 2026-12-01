'use strict';
/* Reads names, pictures and lengths from music files: MP3, FLAC, M4A, OGG/Opus and WAV. Reads only the parts it needs, and never writes. */
const fs = require('fs'), path = require('path');
const read = (fd, at, n) => { const b = Buffer.alloc(Math.max(0, n)); const got = n > 0 ? fs.readSync(fd, b, 0, n, at) : 0; return got < n ? b.subarray(0, got) : b; };
const num = v => { const m = /\d+/.exec(String(v || '')); return m ? +m[0] : 0; }, year = v => { const m = /\b(1[89]\d\d|20\d\d)\b/.exec(String(v || '')); return m ? +m[1] : 0; };
const clean = v => String(v || '').replace(/\0+$/g, '').split('\0')[0].trim();
function text(b) {
  if (!b.length) return ''; const enc = b[0], d = b.subarray(1);
  if (enc === 1 || enc === 2) { let x = d, be = enc === 2; if (x[0] === 0xff && x[1] === 0xfe) x = x.subarray(2); else if (x[0] === 0xfe && x[1] === 0xff) { x = x.subarray(2); be = true; } x = Buffer.from(x.subarray(0, x.length & ~1)); if (be) x.swap16(); return clean(x.toString('utf16le')); }
  return clean(enc === 3 ? d.toString('utf8') : d.toString('latin1'));
}
function picture(d) { // APIC / PIC body after its encoding byte
  const enc = d[0]; let at = d.indexOf(0, 1); if (at < 0) return null; const mime = d.toString('latin1', 1, at); at += 2;
  if (enc === 1 || enc === 2) { while (at + 1 < d.length && (d[at] || d[at + 1])) at += 2; at += 2; } else { at = d.indexOf(0, at); if (at < 0) return null; at++; }
  return /^-->$/.test(mime) ? null : d.subarray(at);
}
function id3(buf, t) {
  if (buf.toString('latin1', 0, 3) !== 'ID3') return 0; const v = buf[3], size = (buf[6] & 127) << 21 | (buf[7] & 127) << 14 | (buf[8] & 127) << 7 | (buf[9] & 127), end = Math.min(buf.length, size + 10); let at = 10;
  let body = buf; if (buf[5] & 128 && v < 4) { const out = []; for (let i = 10; i < end; i++) { out.push(buf[i]); if (buf[i] === 0xff && buf[i + 1] === 0) i++; } body = Buffer.concat([buf.subarray(0, 10), Buffer.from(out)]); }
  if (buf[5] & 64 && v > 2) at += v === 4 ? (body[10] & 127) << 21 | (body[11] & 127) << 14 | (body[12] & 127) << 7 | (body[13] & 127) : body.readUInt32BE(10) + 4;
  const stop = Math.min(body.length, end), map = { TIT2: 'title', TT2: 'title', TPE1: 'artist', TP1: 'artist', TPE2: 'albumArtist', TP2: 'albumArtist', TALB: 'album', TAL: 'album', TCON: 'genre', TCO: 'genre' };
  while (at + (v === 2 ? 6 : 10) < stop) {
    const id = body.toString('latin1', at, at + (v === 2 ? 3 : 4)); if (!/^[A-Z0-9]{3,4}$/.test(id)) break;
    const n = v === 2 ? body.readUIntBE(at + 3, 3) : v === 4 ? (body[at + 4] & 127) << 21 | (body[at + 5] & 127) << 14 | (body[at + 6] & 127) << 7 | (body[at + 7] & 127) : body.readUInt32BE(at + 4), flags = v === 2 ? 0 : body[at + 9]; at += v === 2 ? 6 : 10; if (n <= 0 || at + n > stop + 1) break;
    let d = body.subarray(at, at + n); at += n; if (v === 4 && flags & 1) d = d.subarray(4); if (v === 4 && flags & 2) { const o = []; for (let i = 0; i < d.length; i++) { o.push(d[i]); if (d[i] === 0xff && d[i + 1] === 0) i++; } d = Buffer.from(o); }
    if (map[id]) t[map[id]] = t[map[id]] || text(d); else if (/^(TRCK|TRK)$/.test(id)) t.track = num(text(d)); else if (/^(TPOS|TPA)$/.test(id)) t.disc = num(text(d)); else if (/^(TDRC|TYER|TYE|TDOR|TORY)$/.test(id)) t.year = t.year || year(text(d)); else if (id === 'TLEN' || id === 'TLE') t.tlen = num(text(d)) / 1000; else if (id === 'APIC' && !t.picture) t.picture = picture(d); else if (id === 'PIC' && !t.picture) { let k = 5; if (d[0] === 1 || d[0] === 2) { while (k + 1 < d.length && (d[k] || d[k + 1])) k += 2; k += 2; } else k = d.indexOf(0, 5) + 1; if (k > 0) t.picture = d.subarray(k); }
  }
  return size + 10;
}
const BR = [[0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]];
function mp3(fd, size, t) {
  const head = read(fd, 0, 10); let start = 0; if (head.toString('latin1', 0, 3) === 'ID3') { const n = (head[6] & 127) << 21 | (head[7] & 127) << 14 | (head[8] & 127) << 7 | (head[9] & 127); start = id3(read(fd, 0, Math.min(n + 10, 24 * 1024 * 1024)), t) || 0; }
  if (!t.title || !t.artist) { const tail = read(fd, Math.max(0, size - 128), 128); if (tail.toString('latin1', 0, 3) === 'TAG') { const g = (a, n) => clean(tail.toString('latin1', a, a + n)); t.title = t.title || g(3, 30); t.artist = t.artist || g(33, 30); t.album = t.album || g(63, 30); t.year = t.year || year(g(93, 4)); if (!t.track && tail[125] === 0) t.track = tail[126]; } }
  const b = read(fd, start, 65536); for (let i = 0; i + 4 < b.length; i++) {
    if (b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) continue; const ver = b[i + 1] >> 3 & 3, layer = b[i + 1] >> 1 & 3, bi = b[i + 2] >> 4, si = b[i + 2] >> 2 & 3; if (ver === 1 || layer !== 1 || bi === 0 || bi === 15 || si === 3) continue;
    const v1 = ver === 3, rate = [44100, 48000, 32000][si] / (v1 ? 1 : ver === 2 ? 2 : 4), kbps = BR[v1 ? 0 : 1][bi], per = v1 ? 1152 : 576, len = Math.floor(per / 8 * kbps * 1000 / rate) + (b[i + 2] >> 1 & 1), mono = b[i + 3] >> 6 === 3;
    if (i + len + 1 < b.length && (b[i + len] !== 0xff || (b[i + len + 1] & 0xe0) !== 0xe0)) continue;
    const x = i + 4 + (v1 ? (mono ? 17 : 32) : (mono ? 9 : 17)), tag = b.toString('latin1', x, x + 4); if ((tag === 'Xing' || tag === 'Info') && b.readUInt32BE(x + 4) & 1) t.duration = b.readUInt32BE(x + 8) * per / rate; else if (b.toString('latin1', i + 36, i + 40) === 'VBRI') t.duration = b.readUInt32BE(i + 50) * per / rate; else t.duration = (size - start - i) * 8 / (kbps * 1000); return;
  }
  t.duration = t.tlen || 0;
}
function vorbis(d, t) {
  try { let at = 4 + d.readUInt32LE(0), n = d.readUInt32LE(at); at += 4; while (n-- > 0 && at + 4 <= d.length) { const l = d.readUInt32LE(at); at += 4; const s = d.toString('utf8', at, at + l); at += l; const e = s.indexOf('='), k = s.slice(0, e).toUpperCase(), v = s.slice(e + 1).trim(); if (k === 'TITLE') t.title = t.title || v; else if (k === 'ARTIST') t.artist = t.artist || v; else if (k === 'ALBUM') t.album = t.album || v; else if (/^ALBUM ?ARTIST$/.test(k)) t.albumArtist = t.albumArtist || v; else if (k === 'TRACKNUMBER') t.track = num(v); else if (k === 'DISCNUMBER') t.disc = num(v); else if (/^(DATE|YEAR)$/.test(k)) t.year = t.year || year(v); else if (k === 'GENRE') t.genre = t.genre || v; else if (k === 'METADATA_BLOCK_PICTURE' && !t.picture) t.picture = block(Buffer.from(v, 'base64')); } } catch (e) {}
}
function block(d) { try { let at = 4; at += 4 + d.readUInt32BE(at); at += 4 + d.readUInt32BE(at); at += 16; const n = d.readUInt32BE(at); return d.subarray(at + 4, at + 4 + n); } catch (e) { return null; } }
function flac(fd, size, t) { let at = 4; for (;;) { const h = read(fd, at, 4); if (h.length < 4) return; const kind = h[0] & 127, n = h.readUIntBE(1, 3); at += 4; if (kind === 0) { const s = read(fd, at, 18), rate = s[10] << 12 | s[11] << 4 | s[12] >> 4, total = (s[13] & 15) * 4294967296 + s.readUInt32BE(14); if (rate) t.duration = total / rate; } else if (kind === 4) vorbis(read(fd, at, Math.min(n, 4e6)), t); else if (kind === 6 && !t.picture) t.picture = block(read(fd, at, Math.min(n, 24e6))); at += n; if (h[0] & 128 || at >= size) return; } }
function mp4(fd, size, t) {
  const kids = (from, to, fn) => { let at = from; while (at + 8 <= to) { const h = read(fd, at, 16); if (h.length < 8) return; let n = h.readUInt32BE(0), head = 8; if (n === 1) { n = Number(h.readBigUInt64BE(8)); head = 16; } else if (n === 0) n = to - at; if (n < head) return; fn(h.toString('latin1', 4, 8), at + head, at + n); at += n; } };
  const value = (a, b) => { let out = null; kids(a, b, (k, x, y) => { if (k === 'data') out = read(fd, x + 8, Math.min(y - x - 8, 24e6)); }); return out; };
  kids(0, size, (k, a, b) => { if (k === 'moov') kids(a, b, (k2, a2, b2) => {
    if (k2 === 'mvhd') { const m = read(fd, a2, 32), v = m[0]; const scale = m.readUInt32BE(v ? 20 : 12), d = v ? Number(m.readBigUInt64BE(24)) : m.readUInt32BE(16); if (scale) t.duration = d / scale; }
    if (k2 === 'udta') kids(a2, b2, (k3, a3, b3) => { if (k3 === 'meta') kids(a3 + 4, b3, (k4, a4, b4) => { if (k4 === 'ilst') kids(a4, b4, (k5, a5, b5) => { const s = () => clean((value(a5, b5) || '').toString('utf8')), n = () => { const d = value(a5, b5); return d && d.length >= 4 ? d.readUInt16BE(2) : 0; }; if (k5 === '\xa9nam') t.title = s(); else if (k5 === '\xa9ART') t.artist = s(); else if (k5 === 'aART') t.albumArtist = s(); else if (k5 === '\xa9alb') t.album = s(); else if (k5 === '\xa9day') t.year = year(s()); else if (k5 === '\xa9gen') t.genre = s(); else if (k5 === 'trkn') t.track = n(); else if (k5 === 'disk') t.disc = n(); else if (k5 === 'covr' && !t.picture) t.picture = value(a5, b5); }); }); });
  }); });
}
function ogg(fd, size, t) {
  let data = Buffer.alloc(0), at = 0, rate = 48000, packets = [], part = []; while (packets.length < 2 && at < Math.min(size, 24e6)) { const h = read(fd, at, 27); if (h.length < 27 || h.toString('latin1', 0, 4) !== 'OggS') break; const n = h[26], seg = read(fd, at + 27, n); let len = 0; const sizes = [...seg]; sizes.forEach(x => { len += x; }); const b = read(fd, at + 27 + n, len); let k = 0; for (const x of sizes) { part.push(b.subarray(k, k + x)); k += x; if (x < 255) { packets.push(Buffer.concat(part)); part = []; } } at += 27 + n + len; } void data;
  if (packets[0] && packets[0].toString('latin1', 1, 7) === 'vorbis') rate = packets[0].readUInt32LE(12); const c = packets[1]; if (c) vorbis(c.toString('latin1', 0, 8) === 'OpusTags' ? c.subarray(8) : c.subarray(7), t);
  const tail = read(fd, Math.max(0, size - 65536), 65536), i = tail.lastIndexOf('OggS'); if (i >= 0 && i + 14 <= tail.length) t.duration = Number(tail.readBigUInt64LE(i + 6)) / rate;
}
function wav(fd, size, t) { let at = 12, rate = 0; while (at + 8 < size) { const h = read(fd, at, 8); if (h.length < 8) return; const k = h.toString('latin1', 0, 4), n = h.readUInt32LE(4); if (k === 'fmt ') rate = read(fd, at + 8, 16).readUInt32LE(8); else if (k === 'data' && rate) t.duration = n / rate; else if (/^id3 $/i.test(k)) id3(read(fd, at + 8, Math.min(n, 24e6)), t); else if (k === 'LIST') { const b = read(fd, at + 8, Math.min(n, 65536)); if (b.toString('latin1', 0, 4) === 'INFO') { let p = 4; while (p + 8 < b.length) { const id = b.toString('latin1', p, p + 4), l = b.readUInt32LE(p + 4), v = clean(b.toString('utf8', p + 8, p + 8 + l)); if (id === 'INAM') t.title = t.title || v; if (id === 'IART') t.artist = t.artist || v; if (id === 'IPRD') t.album = t.album || v; p += 8 + l + (l & 1); } } } at += 8 + n + (n & 1); } }
const KINDS = { '.mp3': mp3, '.flac': flac, '.m4a': mp4, '.m4b': mp4, '.aac': () => {}, '.ogg': ogg, '.oga': ogg, '.opus': ogg, '.wav': wav };
/* { title, artist, albumArtist, album, track, disc, year, genre, duration, picture } — whatever the file knows. */
function readTags(file) { const t = {}, ext = path.extname(file).toLowerCase(); let fd; try { fd = fs.openSync(file, 'r'); const size = fs.fstatSync(fd).size; KINDS[ext](fd, size, t); } catch (e) { t.error = e.message; } finally { if (fd !== undefined) try { fs.closeSync(fd); } catch (e) {} } if (!(t.duration > 0 && t.duration < 86400)) t.duration = 0; if (t.picture && t.picture.length < 100) t.picture = null; delete t.tlen; return t; }
module.exports = { readTags, isMusic: f => !!KINDS[path.extname(f).toLowerCase()] };
