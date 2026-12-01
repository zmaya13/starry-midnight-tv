'use strict';
const { app, BrowserWindow, protocol, ipcMain, dialog, nativeImage, shell, Menu } = require('electron'), fs = require('fs'), path = require('path'), { Readable } = require('stream');
if (process.env.RECORD_PLAYER_DATA) app.setPath('userData', process.env.RECORD_PLAYER_DATA);
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
if (!app.requestSingleInstanceLock()) app.quit();
const { Library } = require('./library'); let win, lib;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.flac': 'audio/flac', '.m4a': 'audio/mp4', '.mp4': 'audio/mp4', '.m4b': 'audio/mp4', '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.opus': 'audio/ogg', '.wav': 'audio/wav' };
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self'; connect-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'";
function shrink(buf) { const i = nativeImage.createFromBuffer(Buffer.from(buf)); if (i.isEmpty()) return null; const s = i.getSize(), k = Math.min(1, 1000 / Math.max(s.width, s.height)); return (k < 1 ? i.resize({ width: Math.round(s.width * k), height: Math.round(s.height * k), quality: 'best' }) : i).toJPEG(90); }
function send(file, req, extra) {
  let st; try { st = fs.statSync(file); } catch (e) { return new Response('Not found', { status: 404 }); } const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', head = { 'Content-Type': type, 'Accept-Ranges': 'bytes', ...extra }, m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || '');
  let a = 0, b = st.size - 1, status = 200; if (m && (m[1] || m[2])) { if (m[1]) { a = +m[1]; if (m[2]) b = Math.min(b, +m[2]); } else a = Math.max(0, st.size - +m[2]); if (a > b) return new Response('', { status: 416, headers: { 'Content-Range': 'bytes */' + st.size } }); status = 206; head['Content-Range'] = `bytes ${a}-${b}/${st.size}`; } head['Content-Length'] = String(Math.max(0, b - a + 1)); if (!st.size) return new Response('', { status: 200, headers: head });
  return new Response(Readable.toWeb(fs.createReadStream(file, { start: a, end: b })), { status, headers: head });
}
app.whenReady().then(() => {
  lib = new Library(app.getPath('userData'), shrink);
  protocol.handle('app', req => {
    const u = new URL(req.url), p = decodeURIComponent(u.pathname); let m; if (u.host !== 'player') return new Response('', { status: 404 });
    if ((m = /^\/track\/([0-9a-f]{16})$/.exec(p))) { const f = lib.paths.get(m[1]); return f ? send(f, req) : new Response('', { status: 404 }); }
    if ((m = /^\/cover\/([0-9a-f]{16})$/.exec(p))) { const f = lib.cover(m[1]); return f ? send(f, req, { 'Cache-Control': 'max-age=86400' }) : new Response('', { status: 404 }); }
    const root = path.join(__dirname, 'ui'), f = path.join(root, p === '/' ? 'index.html' : p); if (!f.startsWith(root + path.sep)) return new Response('', { status: 404 }); return send(f, req, { 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff' });
  });
  Menu.setApplicationMenu(null); open();
});
const boundsFile = () => path.join(app.getPath('userData'), 'window.json');
function open() {
  let b = {}; try { b = JSON.parse(fs.readFileSync(boundsFile(), 'utf8')); } catch (e) {}
  win = new BrowserWindow({ width: b.width || 1440, height: b.height || 860, x: b.x, y: b.y, minWidth: 820, minHeight: 560, show: false, backgroundColor: '#1a0d06', title: 'Starry & Midnight Record Player', icon: path.join(__dirname, 'ui', 'icon.png'), webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false } });
  if (b.max) win.maximize(); win.once('ready-to-show', () => win.show()); win.loadURL('app://player/'); win.on('close', () => { try { fs.writeFileSync(boundsFile(), JSON.stringify({ ...win.getNormalBounds(), max: win.isMaximized() })); } catch (e) {} });
  win.webContents.setWindowOpenHandler(({ url }) => { if (url === 'https://ko-fi.com/starrymidnightcinema') shell.openExternal(url); return { action: 'deny' }; }); win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://player/')) e.preventDefault(); });
  win.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); } });
}
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } }); app.on('window-all-closed', () => app.quit());
const mine = e => e.senderFrame && e.senderFrame.url.startsWith('app://player/'), tell = (k, d) => { if (win && !win.isDestroyed()) win.webContents.send('lib', k, d); };
function scan() { tell('scan', [0, 0]); return lib.scan((a, b) => tell('scan', [a, b])).then(r => { tell('done', r); return r; }, e => { tell('done', { error: e.message }); }); }
ipcMain.handle('get', e => mine(e) && lib.view()); ipcMain.handle('scan', e => mine(e) && scan());
ipcMain.handle('choose', async e => { if (!mine(e)) return null; const r = await dialog.showOpenDialog(win, { title: 'Choose a music folder', properties: ['openDirectory', 'multiSelections'], defaultPath: app.getPath('music') }); if (r.canceled) return null; r.filePaths.forEach(f => lib.addFolder(f)); scan(); return true; });
ipcMain.handle('drop', (e, list) => { if (!mine(e) || !Array.isArray(list)) return false; let any = false; list.slice(0, 50).forEach(p => { try { if (typeof p === 'string' && fs.statSync(p).isDirectory()) any = lib.addFolder(p) || any; else if (typeof p === 'string') any = lib.addFolder(path.dirname(p)) || any; } catch (x) {} }); if (any) scan(); return any; });
ipcMain.handle('remove', (e, f) => { if (mine(e) && lib.data.folders.includes(f)) { lib.removeFolder(f); tell('done', {}); } }); ipcMain.handle('like', (e, i, on) => { if (mine(e) && lib.paths.has(i)) lib.like(i, !!on); }); ipcMain.handle('show', (e, i) => { const f = mine(e) && lib.paths.get(i); if (f) shell.showItemInFolder(f); }); ipcMain.handle('full', e => { if (mine(e)) win.setFullScreen(!win.isFullScreen()); });
