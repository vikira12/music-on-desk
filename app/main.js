const { app, BrowserWindow, Menu, Notification, Tray, clipboard, globalShortcut, ipcMain, nativeImage, net, nativeTheme, powerMonitor, safeStorage, screen, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const layout = require('./layout');
const { MockPlayer } = require('./player/mock');
const { NoSpotify } = require('./player/none');
const { SpotifyPlayer } = require('./player/spotify');
const { Mpris } = require('./player/mpris');
const { Smtc } = require('./player/smtc');
const { YtMpris } = require('./player/ytmpris');
const { YtMusicPlayer } = require('./player/ytmusic');
const { Hub } = require('./player/hub');
const { pick } = require('./colors');
const { matchSong } = require('./match');
const Subs = require('./renderer/subs');

const desktop = require('./desktop');
const { NAME, OLD_NAME, APP_ID } = desktop;
// 리눅스: 창이 스스로 위치를 정하고 항상 위에 있으려면 X11(Wayland에서는 XWayland)로 떠야 한다
const LINUX = process.platform === 'linux';
if (LINUX) app.commandLine.appendSwitch('ozone-platform', 'x11');
// 이름을 바꾸기 전의 로그인·설정을 그대로 쓰려고 Windows의 저장 폴더는 옛 이름을 유지한다
if (!LINUX && path.basename(app.getPath('userData')) === NAME) app.setPath('userData', path.join(app.getPath('appData'), OLD_NAME));

const SCALES = { s: 0.9, m: 1, l: 1.15 };
const DEFAULTS = { skin: 'vinyl', mode: 'dark', shape: 'tile', size: 'm', alpha: 100, onTop: true, chromeTabs: true, listOrder: [], trackSort: 'default', view: 'bar', anchor: null, flip: false, home: null, recentSearches: [], drafts: [], subs: [], notified: {} };
const VALID = {
  skin: (v) => ['vinyl', 'glass', 'mono'].includes(v), mode: (v) => ['system', 'light', 'dark'].includes(v),
  shape: (v) => ['tile', 'lp'].includes(v), size: (v) => v in SCALES, alpha: (v) => v >= 40 && v <= 100,
  onTop: (v) => typeof v === 'boolean', chromeTabs: (v) => typeof v === 'boolean',
  trackSort: (v) => ['default', 'recent', 'title', 'artist', 'length'].includes(v),
  listOrder: (v) => Array.isArray(v) && v.length <= 1000 && v.every((x) => typeof x === 'string' && x.length <= 64), view: (v) => ['mini', 'bar'].includes(v),
  recentSearches: (v) => Array.isArray(v) && v.every((x) => typeof x === 'string'),
  drafts: (v) => Array.isArray(v) && v.every((d) => typeof d.name === 'string' && Array.isArray(d.songs)),
  subs: (v) => Array.isArray(v) && v.every((s) => typeof s.name === 'string' && Number.isInteger(s.price) && s.price >= 0 && Subs.isDate(s.date))
};

let win, tray, player, settings, place, drag, saveTimer, keys = {};
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');

function loadSettings() {
  // 0.3.9의 ytmChrome은 기본값(꺼짐)도 파일에 남아 직접 끈 것인지 알 수 없으므로 버리고, 새 기본값(켜짐)의 chromeTabs를 쓴다
  try { const { ytmChrome, ...saved } = JSON.parse(fs.readFileSync(settingsFile(), 'utf8')); return { ...DEFAULTS, ...saved }; } catch { return { ...DEFAULTS }; }
}
function writeSettings() { clearTimeout(saveTimer); fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2)); }
function saveSettings() { clearTimeout(saveTimer); saveTimer = setTimeout(writeSettings, 300); }

const scale = () => SCALES[settings.size] || 1;
const send = (ch, data) => { if (win && !win.isDestroyed()) win.webContents.send(ch, data); };
const isDark = () => (settings.mode === 'system' ? nativeTheme.shouldUseDarkColors : settings.mode === 'dark');
const uiSettings = () => ({ ...settings, dark: isDark(), version: require('./package.json').version, linux: LINUX, keys, autoStart: desktop.autoStarts() });

// ---------- 플레이어 ----------
// 로그인 정보는 Windows 계정으로 암호화해 저장한다
const tokenFile = () => path.join(app.getPath('userData'), 'spotify.bin');
const store = {
  load() { try { return JSON.parse(safeStorage.decryptString(fs.readFileSync(tokenFile()))); } catch (e) { if (e.code !== 'ENOENT') console.error('저장된 로그인 정보를 읽지 못했어요 —', e.message); return null; } },
  save(t) { if (safeStorage.isEncryptionAvailable()) { const tmp = tokenFile() + '.tmp'; fs.writeFileSync(tmp, safeStorage.encryptString(JSON.stringify(t)), { mode: 0o600 }); fs.renameSync(tmp, tokenFile()); } else console.error('암호화 저장소(gnome-keyring)가 없어 로그인을 저장하지 못했어요. 다음에 켜면 다시 로그인해야 해요.'); },
  clear() { fs.rmSync(tokenFile(), { force: true }); }
};
async function coverColors(url) {
  if (!/^https:\/\//.test(url || '')) return null;
  const r = await net.fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(5000) });
  const img = nativeImage.createFromBuffer(Buffer.from(await r.arrayBuffer()));
  return img.isEmpty() ? null : pick(img.resize({ width: 48, height: 48 }).toBitmap());
}
// YouTube Music 커버: 받은 그림을 화면에 넣을 크기로 줄이고 배경에 쓸 색을 고른다
function ytmImage(buf) {
  const img = nativeImage.createFromBuffer(buf);
  if (img.isEmpty()) return null;
  const { width, height } = img.getSize(), side = Math.min(width, height), box = img.crop({ x: Math.round((width - side) / 2), y: Math.round((height - side) / 2), width: side, height: side }); // 영상 썸네일(16:9)은 가운데만
  return { cover: 'data:image/jpeg;base64,' + (side > 320 ? box.resize({ width: 320, height: 320, quality: 'good' }) : box).toJPEG(86).toString('base64'), colors: pick(box.resize({ width: 48, height: 48 }).toBitmap()) };
}
// Spotify와 YouTube Music을 한 플레이어로 묶는다. YouTube Music은 앱이나 브라우저가 운영체제(Windows는 SMTC, 리눅스는 MPRIS)에 알려 주는 재생 상태로 조종한다
function createPlayer() {
  const bridge = process.env.GYEOTNUN_DEMO ? null : process.platform === 'win32' ? new Smtc({ dir: app.getPath('userData') }) : LINUX ? new YtMpris({ anyChrome: settings.chromeTabs === true }) : null;
  return new Hub(createSpotify(), new YtMusicPlayer({ bridge, image: ytmImage }), [...MockPlayer.COMMANDS, 'source']);
}
function createSpotify() {
  if (process.env.GYEOTNUN_DEMO) return process.env.GYEOTNUN_DEMO === 'off' ? new NoSpotify() : new MockPlayer(); // off: Client ID가 없는 화면 (시험용)
  let clientId = '';
  // 내려받은 버전은 실행 파일 옆의 config.json, 소스로 실행할 때는 app/config.json
  const file = path.join(app.isPackaged ? path.dirname(process.execPath) : __dirname, 'config.json');
  try { clientId = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')).spotifyClientId; } catch (e) { console.error('config.json이 없거나 잘못됐어요. Spotify 없이 시작합니다.', e.message); }
  if (!clientId) return new NoSpotify();
  // 리눅스는 데스크톱 Spotify 앱이 알려 주는 재생 상태(MPRIS)를 받아 Web API 요청을 줄인다
  return new SpotifyPlayer({ clientId, store,
    // Node의 fetch는 4초만 쉬어도 연결을 끊는다. Chromium 쪽은 연결을 오래 유지해 쉬었다 눌러도 빠르다
    fetch: (url, o) => net.fetch(url, { ...o, cache: 'no-store', credentials: 'omit' }),
    colors: coverColors, mpris: LINUX ? new Mpris() : null, open: (url) => { if (/^(https:\/\/accounts\.spotify\.com\/|spotify:)/.test(url)) shell.openExternal(url); } });
}
const key = (cmd) => () => Promise.resolve().then(() => player[cmd]()).catch((e) => console.error(cmd, e.message)); // 단축키. 바로 실패하는 명령(YouTube Music 앱이 꺼진 때 등)도 여기서 받는다

// ---------- 구독 알림 ----------
const hooks = {
  notify({ title, body }) {
    const n = new Notification({ title, body, icon: desktop.ICON });
    n.on('click', () => { showWindow(); send('open', 'subs'); });
    n.show();
  }
};
function checkSubs(now = new Date()) {
  const today = Subs.ymd(now);
  settings.subs = settings.subs.map((s) => Subs.advance(s, today));
  const kept = {};
  for (const s of settings.subs) {
    const r = Subs.reminder(s, today, settings.notified[s.id]);
    if (r) hooks.notify(r);
    if (r || settings.notified[s.id]) kept[s.id] = r ? r.key : settings.notified[s.id];
  }
  settings.notified = kept;
  saveSettings();
  send('settings', uiSettings());
}

// ---------- 창 위치 ----------
function relayout() {
  let a = settings.anchor;
  const area = screen.getDisplayNearestPoint({ x: Math.round(a.x + 36), y: Math.round(a.y + 36) }).workArea;
  if (settings.view === 'bar' && settings.flip) { Object.assign(settings, layout.unflip(a, true, area, scale()), { home: a }); a = settings.anchor; } // 가로 바는 뒤집지 않는다. home: 접으면 돌아갈 초소형 자리
  place = layout.compute(a, settings.flip, area, scale());
  settings.anchor = place.anchor;
  win.setBounds(place.bounds);
  send('layout', place);
  saveSettings();
}
function dropAt(box) {
  const area = screen.getDisplayMatching(roundRect(box)).workArea, b = layout.clampBox(box, area);
  Object.assign(settings, settings.view === 'bar' ? layout.unflip(b, false, area, scale()) : layout.fromBox(b, area, scale()), { home: null });
  relayout();
}
const roundRect = (r) => ({ x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) });

function startDrag(rect) {
  stopDrag(false);
  const b = win.getBounds(), z = scale(), from = screen.getCursorScreenPoint();
  const off = { x: rect.x * z, y: rect.y * z };
  const box0 = { x: b.x + off.x, y: b.y + off.y, width: rect.width * z, height: rect.height * z };
  drag = { box: box0 };
  drag.timer = setInterval(() => {
    const c = screen.getCursorScreenPoint();
    const area = screen.getDisplayNearestPoint(c).workArea;
    drag.box = layout.clampBox({ ...box0, x: box0.x + c.x - from.x, y: box0.y + c.y - from.y }, area);
    win.setBounds({ ...place.bounds, x: Math.round(drag.box.x - off.x), y: Math.round(drag.box.y - off.y) });
  }, 8);
}
function stopDrag(apply = true) {
  if (!drag) return;
  clearInterval(drag.timer);
  const { box } = drag;
  drag = null;
  if (apply) dropAt(box);
}

// ---------- 창 ----------
function createWindow() {
  if (!settings.anchor) {
    const a = screen.getPrimaryDisplay().workArea;
    Object.assign(settings, layout.fromBox({ x: a.x + a.width - 360 - 24, y: a.y + a.height - 72 - 24, width: 360, height: 72 }, a, 1));
  }
  win = new BrowserWindow({
    ...layout.WIN, show: false, frame: false, transparent: true, resizable: false, maximizable: false, minimizable: false, fullscreenable: false,
    hasShadow: false, skipTaskbar: true, focusable: LINUX, alwaysOnTop: settings.onTop, title: NAME,
    // 리눅스(GNOME)는 일반 창을 상단 패널 아래로 밀어 넣으므로, 패널 위까지 올라가도록 dock 유형으로 만든다
    ...(LINUX ? { type: 'dock' } : {}),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false }
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('did-finish-load', () => win.webContents.setZoomFactor(scale()));
  if (!LINUX) win.setIgnoreMouseEvents(true, { forward: true });
  applyOnTop();
  relayout();
  win.once('ready-to-show', () => { win.showInactive(); topAfterShow(); });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}
function setShape(rects) {
  const z = scale(), list = rects.slice(0, 20).map((r) => ({ x: Math.max(0, Math.floor(r.x * z)), y: Math.max(0, Math.floor(r.y * z)), width: Math.ceil(r.width * z), height: Math.ceil(r.height * z) })).filter((r) => r.width > 0 && r.height > 0);
  if (list.length) win.setShape(list);
}
function applyOnTop() {
  win.setAlwaysOnTop(settings.onTop, 'screen-saver');
  // 리눅스는 워크스페이스를 옮겨도 창이 따라오게 한다 (창이 뜬 뒤에도 다시 적용해야 한다)
  if (LINUX) win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
}
// 리눅스는 창이 실제로 뜬 뒤에 설정해야 적용된다
function topAfterShow() { if (LINUX) for (const ms of [200, 1000]) setTimeout(() => !win.isDestroyed() && applyOnTop(), ms); }
function showWindow() { player.visible = true; player.poll?.(); win.showInactive(); topAfterShow(); win.moveTop(); send('visible', true); }
function hideWindow() { player.visible = false; win.hide(); send('visible', false); }
function toggleWindow() { win.isVisible() ? hideWindow() : showWindow(); }

// 평소에는 눌러도 작업 중인 창의 포커스를 뺏지 않고, 글자를 입력할 때만 포커스를 받는다
function setTyping(on) {
  if (LINUX) { if (on) win.focus(); return; } // 리눅스는 실행 중에 포커스 가능 여부를 바꿀 수 없다
  win.setFocusable(on);
  win.setSkipTaskbar(true);
  if (on) win.focus(); else win.blur();
}

function buildTray() {
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'assets', 'tray.png')));
  tray.setToolTip(NAME);
  tray.on('click', toggleWindow);
  const items = [
    { label: '보이기 / 숨기기', click: toggleWindow },
    { label: '화면 오른쪽 아래로 되돌리기', click: () => { settings.anchor = null; resetPosition(); } }
  ];
  if (player.demo) {
    const states = [['ready', '재생'], ['loading', '불러오는 중'], ['login', '로그인 전'], ['nodevice', '기기 없음'], ['offline', '인터넷 끊김'], ['error', '오류']];
    items.push({ type: 'separator' }, { label: '상태 미리보기 (가짜 데이터)', submenu: states.map(([s, label]) => ({ label, click: () => player.simulate(s) })) });
  }
  items.push({ type: 'separator' }, { label: `${NAME} 종료`, click: () => app.quit() });
  tray.setContextMenu(Menu.buildFromTemplate(items));
}
function resetPosition() {
  const a = screen.getPrimaryDisplay().workArea, z = scale();
  dropAt({ x: a.x + a.width - (360 + 24) * z, y: a.y + a.height - (72 + 24) * z, width: 360 * z, height: 72 * z });
  showWindow();
}

// 단축키로 음량을 5씩 올리고 내린다(5의 배수에 맞춘다). 꾹 누르면 잇달아 들어오므로 화면은 바로 바꾸고, Spotify에는 0.22초에 한 번만 마지막 값을 보낸다
let vol = null;
function nudgeVolume(dir) {
  const s = player.state();
  if (s.status !== 'ready' || !s.track) return;
  if (s.source === 'ytmusic') return send('volume', null); // YouTube Music은 다른 앱에서 음량을 바꿀 수 없다
  const from = vol ? vol.to : s.muted ? 0 : s.volume;
  const to = Math.max(0, Math.min(100, dir > 0 ? Math.floor(from / 5) * 5 + 5 : Math.ceil(from / 5) * 5 - 5));
  send('volume', to);
  if (vol) { vol.to = to; return; }
  vol = { to };
  const flush = () => {
    const v = vol.to;
    Promise.resolve().then(() => player.volume(v)).catch((e) => console.error('volume', e.message));
    setTimeout(() => { if (vol.to !== v) flush(); else vol = null; }, 220);
  };
  flush();
}

function registerShortcuts() {
  // 다른 앱이 이미 쓰는 키면 다음 후보를 쓰고, 실제로 등록된 키를 설정 화면에 보여준다
  const map = {
    toggle: [['Space', 'P', 'F9'], key('toggle')], next: [['Right', 'F11'], key('next')],
    prev: [['Left', 'F10'], key('prev')], fold: [['M', 'F12'], () => send('fold')],
    volUp: [['Up', 'PageUp', 'F8'], () => nudgeVolume(1)], volDown: [['Down', 'PageDown', 'F7'], () => nudgeVolume(-1)]
  };
  for (const [name, [cands, fn]] of Object.entries(map)) keys[name] = cands.find((k) => globalShortcut.register('Control+Alt+' + k, fn)) || null;
}

function registerIpc() {
  const fromUs = (e) => e.sender === win.webContents;
  ipcMain.handle('init', (e) => fromUs(e) && ({ settings: uiSettings(), layout: place, state: player.state() }));
  ipcMain.handle('player', async (e, cmd, args) => {
    if (!fromUs(e) || ![...MockPlayer.COMMANDS, 'source'].includes(cmd)) throw new Error('알 수 없는 명령: ' + cmd);
    return player[cmd](...args);
  });
  ipcMain.handle('match', (e, song) => fromUs(e) && matchSong((q) => player.search(q), { title: String(song.title), artist: String(song.artist) }));
  ipcMain.handle('clipboard', (e) => fromUs(e) && ({ html: clipboard.readHTML(), text: clipboard.readText() })); // '붙여넣기' 버튼을 눌렀을 때만
  ipcMain.on('ui', (e, cmd, a, b) => {
    if (!fromUs(e)) return;
    if (cmd === 'through') { if (!LINUX) win.setIgnoreMouseEvents(!!a, { forward: true }); }
    // 리눅스는 forward가 없어 창 모양 자체를 플레이어만큼으로 줄인다
    else if (cmd === 'shape') { if (LINUX && Array.isArray(a)) setShape(a); }
    else if (cmd === 'drag-start') startDrag(a);
    else if (cmd === 'drag-end') stopDrag();
    else if (cmd === 'typing') setTyping(!!a);
    else if (cmd === 'hide') hideWindow();
    else if (cmd === 'auto-start') { desktop.setAutoStart(!!a); send('settings', uiSettings()); }
    else if (cmd === 'set' && VALID[a]?.(b)) {
      settings[a] = b;
      saveSettings();
      if (a === 'view' && b === 'mini' && settings.home) { Object.assign(settings, { anchor: settings.home, flip: true, home: null }); relayout(); } // 오른쪽 끝에서 펼쳤던 초소형은 접을 때 제자리로
      if (a === 'view' && b === 'bar' && settings.flip) relayout(); // 뒤집힌 타일에서 바로 펼쳐도 앨범 커버가 왼쪽에 오게
      if (a === 'size') { win.webContents.setZoomFactor(scale()); relayout(); }
      if (a === 'onTop') applyOnTop();
      if (a === 'chromeTabs') player.ytm.bridge?.setAnyChrome?.(b);
      if (a === 'subs') checkSubs(); else send('settings', uiSettings());
    }
  });
}

app.setAppUserModelId(APP_ID);
if (process.argv.includes('--install')) {
  app.whenReady().then(() => { const done = desktop.install(); console.log(done ? '바로가기와 자동 시작을 설정했어요.' : '바로가기나 자동 시작 설정에 실패했어요.'); app.exit(done ? 0 : 1); });
} else if (!app.requestSingleInstanceLock() || process.argv.includes('--quit')) app.quit(); // --quit은 켜져 있는 앱을 끈다
else {
  app.on('second-instance', (_e, argv) => {
    // 리눅스(Wayland)에서는 전역 단축키가 막히므로, 시스템 단축키에 이 명령을 연결해 쓸 수 있게 한다
    const cmd = ['toggle', 'next', 'prev', 'fold', 'volup', 'voldown'].find((c) => argv.includes('--' + c));
    if (argv.includes('--quit')) app.quit();
    else if (cmd === 'volup' || cmd === 'voldown') nudgeVolume(cmd === 'volup' ? 1 : -1);
    else if (cmd) cmd === 'fold' ? send('fold') : key(cmd)();
    else if (win) showWindow();
  });
  app.whenReady().then(() => {
    settings = loadSettings();
    player = createPlayer();
    player.on('state', (s) => send('state', s));
    player.start?.();
    registerShortcuts();
    registerIpc();
    createWindow();
    buildTray();
    win.webContents.once('did-finish-load', () => setTimeout(checkSubs, 3000));
    setInterval(checkSubs, 3600000);
    // 화면 잠금·절전 중에는 재생 상태를 확인하지 않는다
    const away = { lock: false, suspend: false }, sleep = (k, on) => { away[k] = on; player.sleep?.(away.lock || away.suspend); };
    powerMonitor.on('lock-screen', () => sleep('lock', true));
    powerMonitor.on('unlock-screen', () => sleep('lock', false));
    powerMonitor.on('suspend', () => sleep('suspend', true));
    powerMonitor.on('resume', () => { sleep('suspend', false); checkSubs(); });
    nativeTheme.on('updated', () => send('settings', uiSettings()));
    for (const ev of ['display-removed', 'display-metrics-changed']) screen.on(ev, () => !drag && relayout());
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => { if (settings) writeSettings(); });
  app.on('will-quit', () => { globalShortcut.unregisterAll(); player?.stop(); });
}

module.exports = { hooks, checkSubs, get win() { return win; }, get player() { return player.main; }, get hub() { return player; }, get ytm() { return player.ytm; }, get settings() { return settings; }, get place() { return place; } };
