const { app, BrowserWindow, Menu, Tray, ipcMain, dialog, shell, net, screen, globalShortcut, nativeImage } = require('electron');
const path = require('path'), fs = require('fs'), crypto = require('crypto');
const { spawn } = require('child_process'), { pathToFileURL } = require('url');
let win, tray = null, quitting = false;
const running = new Map(); // game id -> { pid }
const playArg = (process.argv.find(a => a.startsWith('--play=')) || '').slice(7);
let headless = !!playArg; // started from a "through Bolt" shortcut: launch the game without opening the window

/* ---------- storage ---------- */
const dbFile = () => path.join(app.getPath('userData'), 'library.json');
const pluginDir = () => {
  const d = path.join(app.isPackaged ? app.getPath('userData') : __dirname, 'plugins');
  fs.mkdirSync(d, { recursive: true });
  if (app.isPackaged && !fs.readdirSync(d).some(f => f.endsWith('.js'))) {
    const bundled = path.join(process.resourcesPath, 'plugins');
    try { for (const f of fs.readdirSync(bundled).filter(x => x.endsWith('.js'))) fs.copyFileSync(path.join(bundled, f), path.join(d, f)); } catch { }
  }
  return d;
};
const coverDir = () => { const d = path.join(app.getPath('userData'), 'covers'); fs.mkdirSync(d, { recursive: true }); return d; };
const load = () => { try { return JSON.parse(fs.readFileSync(dbFile(), 'utf8')); } catch { return []; } };
const save = db => fs.writeFileSync(dbFile(), JSON.stringify(db, null, 1));
const view = g => ({
  id: g.id, title: g.title, exe: g.exe, added: g.added, lastPlayed: g.lastPlayed || 0, playMs: g.playMs || 0,
  fav: !!g.fav, folder: g.folder || null, args: g.args || '', admin: !!g.admin, running: running.has(g.id), rating: g.rating || 0, notes: g.notes || '', launches: g.launches || 0, missing: !fs.existsSync(g.exe),
  cover: g.coverFile && fs.existsSync(g.coverFile) ? pathToFileURL(g.coverFile).href + '?v=' + (g.rev || 0) : null
});

/* ---------- name guessing ---------- */
const GENERIC = /^(game|launcher|start|run|play|main|app|client|bin|binaries|win64|win32|x64|x86|shipping|release|retail|common|steamapps|program files|games)$/i;
const cleanName = s => s.replace(/\.(exe|lnk|bat)$/i, '')
  .replace(/[-_.]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2')
  .replace(/\b(win ?(32|64)|x ?(86|64)|shipping|launcher|setup|installer|release|retail|portable|v?\d+(\.\d+)+|gog|repack)\b/gi, ' ')
  .replace(/\s+/g, ' ').trim();
function candidates(file) {
  const out = [], base = cleanName(path.basename(file));
  if (base && !GENERIC.test(base)) out.push(base);
  let dir = path.dirname(file);
  for (let i = 0; i < 3; i++) {
    const n = cleanName(path.basename(dir));
    if (n && !GENERIC.test(n) && !out.includes(n)) out.push(n);
    dir = path.dirname(dir);
  }
  return out;
}

/* ---------- cover art (Steam store, no API key needed) ---------- */
const norm = s => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
function score(a, b) {
  a = norm(a); b = norm(b); if (a === b) return 1;
  const A = new Set(a.split(' ')), B = new Set(b.split(' ')); let n = 0; A.forEach(x => B.has(x) && n++);
  const j = n / (A.size + B.size - n);
  return (a.startsWith(b) || b.startsWith(a)) ? Math.max(j, 0.8) : j;
}
async function findCover(terms) {
  for (const t of terms) {
    let items = [];
    try {
      const r = await net.fetch(`https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(t)}&l=english&cc=US`);
      if (r.ok) items = (await r.json()).items || [];
    } catch { continue; }
    const best = items.map(i => ({ i, s: score(t, i.name) })).sort((a, b) => b.s - a.s)[0];
    if (!best || best.s < 0.5) continue;
    for (const f of ['library_600x900_2x.jpg', 'library_600x900.jpg', 'header.jpg']) {
      try {
        const r = await net.fetch(`https://cdn.cloudflare.steamstatic.com/steam/apps/${best.i.id}/${f}`);
        if (r.ok) return { buf: Buffer.from(await r.arrayBuffer()), title: best.i.name.replace(/[™®]/g, '').trim() };
      } catch { /* try next size */ }
    }
  }
  return null;
}

/* ---------- IPC ---------- */
ipcMain.handle('lib:get', () => load().map(view));

ipcMain.handle('lib:pick', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Games', extensions: ['exe', 'lnk', 'bat'] }] });
  return r.canceled ? [] : r.filePaths;
});

const SKIP = /unins|setup|crash|redist|vcredist|dxsetup|dotnet|installer|update|helper|report|cefsub|notification|easyanticheat|battleye|vc_|ue4prereq/i;
function exesIn(dir, depth = 0, out = []) {
  let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of ents) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (depth < 2) exesIn(p, depth + 1, out); }
    else if (/\.exe$/i.test(e.name) && !SKIP.test(e.name)) { try { out.push({ p, size: fs.statSync(p).size }); } catch { } }
  }
  return out;
}
const biggest = l => l.sort((a, b) => b.size - a.size)[0].p;
function scanFolder(root) {
  const direct = exesIn(root, 2);                       // exes sitting right in this folder
  if (direct.length) return [biggest(direct)];          // a single game's folder
  const res = []; let ents; try { ents = fs.readdirSync(root, { withFileTypes: true }); } catch { return res; }
  for (const e of ents) if (e.isDirectory()) { const l = exesIn(path.join(root, e.name)); if (l.length) res.push(biggest(l)); }
  return res;                                           // a library of game folders
}
ipcMain.handle('lib:add', (_, paths, folder) => {
  const files = [];
  for (const p of paths) {
    try { fs.statSync(p).isDirectory() ? files.push(...scanFolder(p)) : files.push(p); } catch { }
  }
  const db = load(), added = []; let skipped = 0;
  for (const p of files) {
    if (!/\.(exe|lnk|bat)$/i.test(p)) continue;
    if (db.some(g => g.exe.toLowerCase() === p.toLowerCase())) { skipped++; continue; }
    const g = { id: crypto.randomUUID(), exe: p, added: Date.now(), folder: folder || null, title: candidates(p)[0] || cleanName(path.basename(p)) || path.basename(p) };
    db.push(g); added.push(view(g));
  }
  save(db); return { added, skipped };
});

ipcMain.handle('cover:fetch', async (_, id, title) => {
  const db = load(), g = db.find(x => x.id === id); if (!g) return null;
  const terms = title ? [title] : candidates(g.exe);
  if (!terms.length) terms.push(g.title);
  const hit = await findCover(terms);
  if (title) g.title = title;
  if (hit) {
    const f = path.join(coverDir(), g.id + '.jpg'); fs.writeFileSync(f, hit.buf);
    g.coverFile = f; g.rev = (g.rev || 0) + 1; if (!title) g.title = hit.title;
  }
  save(db); return { game: view(g), found: !!hit };
});

ipcMain.handle('plugins:list', () => {
  const folder = pluginDir();
  const items = fs.readdirSync(folder, { withFileTypes: true }).filter(e => e.isFile() && e.name.toLowerCase().endsWith('.js')).map(e => {
    const file = path.join(folder, e.name), stat = fs.statSync(file);
    if (stat.size > 262144) return { file: e.name, error: 'Plugin files must be 256 KB or smaller.' };
    return { file: e.name, code: fs.readFileSync(file, 'utf8') };
  });
  return { folder, items };
});
ipcMain.handle('plugins:open-folder', () => shell.openPath(pluginDir()));
ipcMain.handle('media:pick', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Video files', extensions: ['mp4', 'm4v', 'webm', 'mov', 'mkv', 'avi', 'mpg', 'mpeg', 'wmv', 'ogv', 'ts'] }] });
  if (r.canceled) return [];
  return r.filePaths.map(file => ({ path: file, url: pathToFileURL(file).href, name: path.basename(file) }));
});

ipcMain.handle('theme:pick', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Bolt CSS themes', extensions: ['css'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  const file = r.filePaths[0], css = fs.readFileSync(file, 'utf8');
  if (Buffer.byteLength(css, 'utf8') > 65536) return { error: 'Theme files must be 64 KB or smaller.' };
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  if (/@import|@font-face|@namespace|url\s*\(|expression\s*\(|javascript:|file:|https?:|behavior\s*:|-webkit-app-region/i.test(clean))
    return { error: 'This theme uses a blocked external resource or unsafe CSS feature. Remove imports, URLs and behavior rules, then try again.' };
  let depth = 0;
  for (const c of clean) { if (c === '{') depth++; if (c === '}' && --depth < 0) return { error: 'The CSS braces are unbalanced.' }; }
  if (depth !== 0) return { error: 'The CSS braces are unbalanced.' };
  const declared = css.match(/\/\*\s*theme\s*:\s*([^*]+?)\s*\*\//i);
  const name = (declared ? declared[1] : path.basename(file, '.css')).trim().slice(0, 40) || 'Imported theme';
  return { name, css };
});

ipcMain.handle('cover:custom', async (_, id) => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp'] }] });
  if (r.canceled) return null;
  const db = load(), g = db.find(x => x.id === id); if (!g) return null;
  const f = path.join(coverDir(), `${g.id}-custom${path.extname(r.filePaths[0])}`);
  fs.copyFileSync(r.filePaths[0], f);
  g.coverFile = f; g.rev = (g.rev || 0) + 1; save(db); return view(g);
});

const trash = new Map();
ipcMain.handle('game:remove', (_, id) => {
  const db = load(), g = db.find(x => x.id === id); if (g) { trash.set(id, g); ignoreExe(g.exe, true); }
  save(db.filter(x => x.id !== id)); return true;
});
ipcMain.handle('game:restore', (_, id) => {
  const g = trash.get(id); if (!g) return null;
  const db = load(); db.push(g); save(db); trash.delete(id); ignoreExe(g.exe, false); return view(g);
});
ipcMain.handle('game:relocate', async (_, id) => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Games', extensions: ['exe', 'lnk', 'bat'] }] });
  if (r.canceled) return null;
  const db = load(), g = db.find(x => x.id === id); if (!g) return null;
  g.exe = r.filePaths[0]; save(db); return view(g);
});
ipcMain.handle('lib:prune', () => {
  const db = load(), gone = db.filter(g => !fs.existsSync(g.exe));
  gone.forEach(g => { if (g.coverFile) try { fs.unlinkSync(g.coverFile); } catch { } });
  save(db.filter(g => fs.existsSync(g.exe))); return gone.map(g => g.id);
});
ipcMain.handle('lib:export', async () => {
  const r = await dialog.showSaveDialog(win, { defaultPath: 'bolt-backup.json', filters: [{ name: 'Bolt backup', extensions: ['json'] }] });
  if (r.canceled) return null;
  const s = getSet(), games = load().map(({ coverFile, ...g }) => g);
  fs.writeFileSync(r.filePath, JSON.stringify({ bolt: 1, games, settings: { folders: s.folders, theme: s.theme, sort: s.sort, size: s.size } }, null, 1));
  return r.filePath;
});
ipcMain.handle('lib:import', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Bolt backup', extensions: ['json'] }] });
  if (r.canceled) return null;
  let data; try { data = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8')); } catch { return { error: 'That file is not a valid Bolt backup.' }; }
  if (!data || data.bolt !== 1 || !Array.isArray(data.games)) return { error: 'That file is not a valid Bolt backup.' };
  const db = load(); let added = 0;
  for (const g of data.games) {
    if (!g || typeof g.exe !== 'string' || typeof g.title !== 'string') continue;
    if (db.some(x => x.exe.toLowerCase() === g.exe.toLowerCase())) continue;
    db.push({ id: crypto.randomUUID(), exe: g.exe, title: g.title.slice(0, 200), added: +g.added || Date.now(), lastPlayed: +g.lastPlayed || 0, playMs: +g.playMs || 0, fav: !!g.fav, folder: typeof g.folder === 'string' ? g.folder : null, args: typeof g.args === 'string' ? g.args : '', admin: !!g.admin });
    added++;
  }
  save(db);
  const s = getSet(), have = new Set((s.folders || []).map(f => f.id));
  const fresh = (data.settings && Array.isArray(data.settings.folders) ? data.settings.folders : []).filter(f => f && typeof f.id === 'string' && typeof f.name === 'string' && !have.has(f.id)).map(f => ({ id: f.id, name: f.name.slice(0, 60) }));
  s.folders = [...(s.folders || []), ...fresh]; writeSet(s);
  return { added, settings: s, games: db.map(view) };
});

function launchGame(id, notify = false) {
  const db = load(), g = db.find(x => x.id === id);
  if (!g) return { ok: false, error: 'Game not found in your library.' };
  if (!fs.existsSync(g.exe)) return { ok: false, error: 'The file was moved or deleted: ' + g.exe };
  if (running.has(id)) return { ok: false, error: g.title + ' is already running.' };
  g.lastPlayed = Date.now(); g.launches = (g.launches || 0) + 1; save(db);
  const t0 = Date.now(), noWin = () => !win || win.isDestroyed();
  const args = (g.args || '').match(/"[^"]*"|\S+/g)?.map(x => x.replace(/^"|"$/g, '')) || [];
  const quitSoon = ms => { if (headless && noWin()) setTimeout(() => app.quit(), ms); };
  if (path.extname(g.exe).toLowerCase() !== '.exe') { shell.openPath(g.exe); quitSoon(2500); }
  else if (g.admin) {
    const q = v => "'" + String(v).replace(/'/g, "''") + "'";
    const ps = `Start-Process -FilePath ${q(g.exe)} ${args.length ? '-ArgumentList ' + args.map(q).join(',') + ' ' : ''}-WorkingDirectory ${q(path.dirname(g.exe))} -Verb RunAs`;
    spawn('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', ps], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    quitSoon(4000);
  } else {
    const p = spawn(g.exe, args, { cwd: path.dirname(g.exe), detached: true, stdio: 'ignore' });
    running.set(id, { pid: p.pid });
    p.on('error', () => { running.delete(id); shell.openPath(g.exe); quitSoon(3000); }); // e.g. needs admin rights -> let Windows ask
    p.on('exit', () => {
      running.delete(id);
      const d = load(), y = d.find(x => x.id === id); if (y) { y.playMs = (y.playMs || 0) + Date.now() - t0; save(d); }
      if (!noWin() && y) { win.webContents.send('game:updated', view(y)); if (win.isMinimized()) { win.restore(); win.focus(); } }
      buildTray(); if (headless && noWin()) app.quit();
    });
    p.unref();
    if (!headless && !noWin() && getSet().minimize) setTimeout(() => { if (!noWin()) win.minimize(); }, 2700);
  }
  if (notify && !noWin()) win.webContents.send('game:updated', view(g));
  buildTray();
  return { ok: true, game: view(g) };
}
ipcMain.handle('game:launch', (_, id) => launchGame(id));

/* ---------- shortcuts ---------- */
const safeName = t => String(t).replace(/[<>:"/\\|?*\x00-\x1f]/g, '').trim().slice(0, 80) || 'Game';
function makeLnk(g, kind, dir) {
  const file = path.join(dir, safeName(g.title) + '.lnk');
  const isExe = path.extname(g.exe).toLowerCase() === '.exe';
  const self = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;   // portable builds run from a temp folder
  const opts = kind === 'bolt'
    ? { target: self, args: (app.isPackaged ? '' : `"${app.getAppPath()}" `) + `--play=${g.id}`, cwd: path.dirname(self), icon: isExe ? g.exe : self, iconIndex: 0, description: `Play ${g.title} with Bolt` }
    : { target: g.exe, args: g.args || '', cwd: path.dirname(g.exe), description: g.title, ...(isExe ? { icon: g.exe, iconIndex: 0 } : {}) };
  fs.mkdirSync(dir, { recursive: true });
  return shell.writeShortcutLink(file, 'replace', opts) ? file : null;
}
ipcMain.handle('game:shortcut', (_, id, kind) => {
  const g = load().find(x => x.id === id); if (!g) return { ok: false, error: 'Game not found.' };
  const dir = kind === 'start' ? path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs') : app.getPath('desktop');
  try { const file = makeLnk(g, kind === 'bolt' ? 'bolt' : 'direct', dir); return file ? { ok: true, file } : { ok: false, error: 'Windows would not create the shortcut.' }; }
  catch (e) { return { ok: false, error: 'Could not create the shortcut: ' + e.message }; }
});
ipcMain.on('drag:shortcut', (e, id) => {          // Alt + drag a card onto the desktop or any folder
  const g = load().find(x => x.id === id); if (!g) return;
  try {
    const file = makeLnk(g, 'direct', path.join(app.getPath('temp'), 'bolt-shortcuts'));
    if (file) e.sender.startDrag({ file, icon: nativeImage.createFromPath(path.join(__dirname, 'icon.png')).resize({ width: 64, height: 64 }) });
  } catch { }
});
ipcMain.handle('app:showFile', (_, f) => { if (typeof f === 'string' && f.toLowerCase().endsWith('.lnk')) shell.showItemInFolder(f); });

ipcMain.on('win', (_, a) => {
  if (a === 'min') win.minimize();
  else if (a === 'max') win.isMaximized() ? win.unmaximize() : win.maximize();
  else if (a === 'full') win.setFullScreen(!win.isFullScreen());
  else win.close();
});

/* ---------- settings & extras ---------- */
const setFile = () => path.join(app.getPath('userData'), 'settings.json');
const DEF = { sort: 'recent', size: 168, minimize: false, startup: false, theme: 'bolt', importedThemes: [], pluginData: {}, cur: 'all', folders: [], tray: false, hotkey: true, bounds: null, watch: [], ignored: [], fastStart: false, potato: false, highAnimation: false, quick: [null, null], sounds: true, autoCM: false };
const writeSet = s => fs.writeFileSync(setFile(), JSON.stringify(s, null, 1));
const getSet = () => { try { return { ...DEF, ...JSON.parse(fs.readFileSync(setFile(), 'utf8')) }; } catch { return { ...DEF }; } };
ipcMain.handle('set:get', () => getSet());
ipcMain.handle('plugin:data:get', (_, id) => {
  if (typeof id !== 'string' || !/^[a-z0-9._-]{1,64}$/i.test(id)) return null;
  return getSet().pluginData?.[id] ?? null;
});
ipcMain.handle('plugin:data:save', (_, id, data) => {
  if (typeof id !== 'string' || !/^[a-z0-9._-]{1,64}$/i.test(id)) throw new Error('Invalid plugin ID.');
  const value = JSON.stringify(data);
  if (Buffer.byteLength(value, 'utf8') > 2097152) throw new Error('Plugin data must be 2 MB or smaller.');
  const s = getSet(); s.pluginData = { ...(s.pluginData || {}), [id]: data };
  fs.writeFileSync(setFile(), JSON.stringify(s, null, 1)); return true;
});
ipcMain.handle('set:save', (_, p) => {
  const s = { ...getSet(), ...p }; fs.writeFileSync(setFile(), JSON.stringify(s, null, 1));
  if ('startup' in p) app.setLoginItemSettings({ openAtLogin: !!s.startup });
  if ('tray' in p) buildTray();
  if ('hotkey' in p) registerHotkey();
  return s;
});
ipcMain.handle('game:patch', (_, id, p) => {
  const db = load(), g = db.find(x => x.id === id); if (!g) return null;
  for (const k of ['fav', 'folder', 'args', 'admin', 'rating', 'notes']) if (k in p) g[k] = p[k];
  if ('rating' in p) g.rating = Math.max(0, Math.min(5, Math.round(+p.rating) || 0));
  if ('notes' in p) g.notes = String(p.notes || '').slice(0, 2000);
  save(db); return view(g);
});
ipcMain.handle('game:reveal', (_, id) => { const g = load().find(x => x.id === id); if (g) shell.showItemInFolder(g.exe); });
ipcMain.handle('lib:pickFolder', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
  return r.canceled ? [] : r.filePaths;
});
ipcMain.handle('app:openData', () => shell.openPath(app.getPath('userData')));

/* ---------- quick shortcut buttons (web page, app, file, folder, any link) ---------- */
const QDENY = /^(javascript|data|vbscript|file|blob):/i;
const normTarget = t => String(t || '').trim().replace(/^"(.*)"$/, '$1').replace(/%([^%]+)%/g, (m, n) => process.env[n] || m);
const isUrl = t => /^[a-z][a-z0-9+.-]*:\/\//i.test(t) || /^(mailto|tel):/i.test(t);
const looksDomain = t => /^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(t);
function quickKind(t) {
  if (!t) return 'missing';
  if (QDENY.test(t)) return 'blocked';
  if (isUrl(t)) return QDENY.test(t) ? 'blocked' : /^https?:/i.test(t) ? 'web' : 'link';
  try { if (fs.existsSync(t)) return fs.statSync(t).isDirectory() ? 'folder' : /\.exe$/i.test(t) ? 'app' : 'file'; } catch { }
  if (/\.(exe|bat|cmd|lnk|msc|cpl)$/i.test(t) && /^[\w .\-]+$/.test(t)) return 'cmd';
  if (looksDomain(t)) return 'web';
  if (/^[\w .\-]+$/.test(t)) return 'cmd';   // e.g. notepad, calc, mspaint
  return 'missing';
}
ipcMain.handle('quick:browse', async (_, type) => {
  const r = await dialog.showOpenDialog(win, { properties: [type === 'folder' ? 'openDirectory' : 'openFile'] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('quick:resolve', async (_, raw) => {
  const t = normTarget(raw), kind = quickKind(t); let icon = null, label = '';
  try {
    if (kind === 'web') {
      const u = new URL(/^https?:/i.test(t) ? t : 'https://' + t); label = u.hostname.replace(/^www\./, '');
      const r = await net.fetch(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(u.hostname)}&sz=64`);
      if (r.ok) { const b = Buffer.from(await r.arrayBuffer()); if (b.length < 40000) icon = 'data:image/png;base64,' + b.toString('base64'); }
    } else if (kind === 'app' || kind === 'file') {
      label = path.basename(t).replace(/\.[^.]+$/, ''); icon = (await app.getFileIcon(t, { size: 'large' })).toDataURL();
    } else if (kind === 'folder') label = path.basename(t) || t;
    else if (kind === 'link') label = t.split(':')[0];
    else if (kind === 'cmd') label = t.replace(/\.[^.]+$/, '');
  } catch { }
  return { kind, icon, label };
});
ipcMain.handle('quick:run', async (_, i) => {
  const c = (getSet().quick || [])[i]; if (!c || !c.target) return { ok: false, error: 'This shortcut is empty.' };
  const t = normTarget(c.target), kind = quickKind(t);
  const args = (c.args || '').match(/"[^"]*"|\S+/g)?.map(x => x.replace(/^"|"$/g, '')) || [];
  try {
    if (kind === 'blocked') return { ok: false, error: 'That kind of link is not allowed.' };
    if (kind === 'web') { await shell.openExternal(/^https?:/i.test(t) ? t : 'https://' + t); return { ok: true }; }
    if (kind === 'link') { await shell.openExternal(t); return { ok: true }; }
    if (kind === 'app' && args.length) {
      const p = spawn(t, args, { cwd: path.dirname(t), detached: true, stdio: 'ignore' });
      p.on('error', () => shell.openPath(t)); p.unref(); return { ok: true };
    }
    if (kind === 'app' || kind === 'file' || kind === 'folder') { const err = await shell.openPath(t); return err ? { ok: false, error: err } : { ok: true }; }
    if (kind === 'cmd') {
      if (args.some(a => /[&|<>^%"]/.test(a))) return { ok: false, error: 'Those arguments contain characters Bolt will not pass to a command.' };
      const p = spawn('cmd.exe', ['/c', 'start', '', t, ...args], { detached: true, stdio: 'ignore', windowsHide: true });
      p.on('error', () => { }); p.unref(); return { ok: true };
    }
    return { ok: false, error: "Bolt can't find " + t };
  } catch (e) { return { ok: false, error: e.message }; }
});

/* ---------- running games, watched folders ---------- */
ipcMain.handle('game:stop', (_, id) => {
  const r = running.get(id); if (!r) return false;
  try { spawn('taskkill', ['/pid', String(r.pid), '/t', '/f'], { windowsHide: true, stdio: 'ignore' }).unref(); return true; } catch { return false; }
});
function ignoreExe(exe, on) {   // games you removed are not re-added by watched folders
  const s = getSet(), k = exe.toLowerCase(), set = new Set(s.ignored || []);
  on ? set.add(k) : set.delete(k); s.ignored = [...set].slice(-1000); writeSet(s);
}
function scanWatched() {
  const s = getSet(), db = load(), added = [], ign = new Set(s.ignored || []);
  for (const dir of s.watch || []) {
    if (!fs.existsSync(dir)) continue;
    for (const p of scanFolder(dir)) {
      const k = p.toLowerCase();
      if (!/\.(exe|lnk|bat)$/i.test(p) || ign.has(k) || db.some(g => g.exe.toLowerCase() === k)) continue;
      const g = { id: crypto.randomUUID(), exe: p, added: Date.now(), folder: null, title: candidates(p)[0] || cleanName(path.basename(p)) || path.basename(p) };
      db.push(g); added.push(view(g));
    }
  }
  if (added.length) save(db);
  return added;
}
ipcMain.handle('watch:add', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'], title: 'Choose a folder to watch for new games' });
  if (r.canceled) return null;
  const s = getSet(); s.watch = [...new Set([...(s.watch || []), r.filePaths[0]])]; writeSet(s);
  return { watch: s.watch, added: scanWatched() };
});
ipcMain.handle('watch:clear', () => { const s = getSet(); s.watch = []; writeSet(s); return []; });
ipcMain.handle('watch:scan', () => scanWatched());

/* ---------- tray & hotkey ---------- */
function showWin() {
  if (!win || win.isDestroyed()) return createWindow();
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
}
function buildTray() {
  if (headless || !getSet().tray) { if (tray) { tray.destroy(); tray = null; } return; }
  if (!tray) {
    tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'icon.png')).resize({ width: 16, height: 16 }));
    tray.setToolTip('Bolt'); tray.on('click', showWin);
  }
  const recent = load().sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0)).slice(0, 6)
    .map(g => ({ label: g.title, click: () => { const r = launchGame(g.id, true); if (!r.ok) dialog.showErrorBox('Bolt', r.error); } }));
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Bolt', click: showWin },
    ...(recent.length ? [{ type: 'separator' }, { label: 'Recent games', enabled: false }, ...recent] : []),
    { type: 'separator' }, { label: 'Quit Bolt', click: () => app.quit() }]));
}
function registerHotkey() {
  globalShortcut.unregisterAll();
  if (headless || !getSet().hotkey) return;
  try {
    globalShortcut.register('CommandOrControl+Shift+B', () => {
      if (win && !win.isDestroyed() && win.isVisible() && win.isFocused()) getSet().tray ? win.hide() : win.minimize();
      else showWin();
    });
  } catch { }
}

/* ---------- window ---------- */
function saveBounds() {
  if (!win || win.isDestroyed()) return;
  const s = getSet(); s.bounds = { ...win.getNormalBounds(), max: win.isMaximized() }; writeSet(s);
}
function createWindow() {
  headless = false;
  const b = getSet().bounds || {};
  const onScreen = b.x != null && screen.getAllDisplays().some(d => b.x + 60 >= d.bounds.x && b.x + 60 <= d.bounds.x + d.bounds.width && b.y >= d.bounds.y && b.y <= d.bounds.y + d.bounds.height - 60);
  win = new BrowserWindow({
    width: b.width || 1280, height: b.height || 800, ...(onScreen ? { x: b.x, y: b.y } : {}),
    minWidth: 900, minHeight: 600, frame: false, show: false,
    backgroundColor: '#090615', icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, autoplayPolicy: 'no-user-gesture-required' }
  });
  if (b.max) win.maximize();
  win.loadFile('index.html');
  win.once('ready-to-show', () => win.show());
  win.on('close', e => { saveBounds(); if (!quitting && getSet().tray) { e.preventDefault(); win.hide(); } });
  win.on('closed', () => { win = null; });
  buildTray(); registerHotkey();
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();
else {
  app.on('second-instance', (_, argv) => {          // a shortcut was clicked while Bolt is already running
    const a = argv.find(x => x.startsWith('--play='));
    if (a) { const r = launchGame(a.slice(7), true); if (!r.ok) dialog.showErrorBox('Bolt', r.error); }
    else showWin();
  });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    if (playArg) { const r = launchGame(playArg); if (!r.ok) { dialog.showErrorBox('Bolt', r.error); app.quit(); } return; }
    createWindow();
  });
}
app.on('before-quit', () => { quitting = true; for (const g of trash.values()) if (g.coverFile) try { fs.unlinkSync(g.coverFile); } catch { } });
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => { if (!headless) app.quit(); });
