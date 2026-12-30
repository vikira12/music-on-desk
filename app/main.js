const { app, BrowserWindow, Menu, Notification, Tray, clipboard, globalShortcut, ipcMain, nativeImage, net, nativeTheme, powerMonitor, safeStorage, screen, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const layout = require('./layout');
const { MockPlayer } = require('./player/mock');
const { NoSpotify } = require('./player/none');
const { SpotifyPlayer, clientIdFrom } = require('./player/spotify');
const { Mpris } = require('./player/mpris');
const { Smtc } = require('./player/smtc');
const { YtMpris } = require('./player/ytmpris');
const { YtMusicPlayer } = require('./player/ytmusic');
const { YtBridge } = require('./player/ytbridge');
const { YtLink } = require('./player/ytlink');
const { register, place: placeExtension, byRpm } = require('./player/ytregister');
const { Hub } = require('./player/hub');
const { openYtm } = require('./player/ytopen');
const { pick } = require('./colors');
const { matchSong } = require('./match');
const Subs = require('./renderer/subs');
const versions = require('./versions');
const { Updater, PAGE } = require('./update');

const desktop = require('./desktop');
const { NAME, APP_ID, restart } = desktop, VERSION = require('./package.json').version;
// 리눅스: 창이 스스로 위치를 정하고 항상 위에 있으려면 X11(Wayland에서는 XWayland)로 떠야 한다
const LINUX = process.platform === 'linux', MAC = process.platform === 'darwin';
if (LINUX) app.commandLine.appendSwitch('ozone-platform', 'x11');

const SCALES = { s: 0.9, m: 1, l: 1.15 };
const DEFAULTS = { skin: 'vinyl', mode: 'dark', shape: 'tile', size: 'm', alpha: 100, onTop: true, defaultSource: 'spotify', chromeTabs: true, listOrder: [], trackSort: 'default', view: 'bar', anchor: null, flip: false, home: null, autoUpdate: true, version: '', recentSearches: [], drafts: [], subs: [], notified: {} };
const VALID = {
  skin: (v) => ['vinyl', 'glass', 'mono'].includes(v), mode: (v) => ['system', 'light', 'dark'].includes(v),
  shape: (v) => ['tile', 'lp'].includes(v), size: (v) => v in SCALES, alpha: (v) => v >= 40 && v <= 100,
  onTop: (v) => typeof v === 'boolean', autoUpdate: (v) => typeof v === 'boolean', chromeTabs: (v) => typeof v === 'boolean', defaultSource: (v) => ['spotify', 'ytmusic'].includes(v),
  trackSort: (v) => ['default', 'recent', 'title', 'artist', 'length'].includes(v),
  listOrder: (v) => Array.isArray(v) && v.length <= 1000 && v.every((x) => typeof x === 'string' && x.length <= 64), view: (v) => ['mini', 'bar'].includes(v),
  recentSearches: (v) => Array.isArray(v) && v.every((x) => typeof x === 'string'),
  drafts: (v) => Array.isArray(v) && v.every((d) => typeof d.name === 'string' && Array.isArray(d.songs)),
  subs: (v) => Array.isArray(v) && v.every((s) => typeof s.name === 'string' && Number.isInteger(s.price) && s.price >= 0 && Subs.isDate(s.date))
};

let win, tray, player, settings, place, drag, saveTimer, updater, extension, keys = {};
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
const uiSettings = () => ({ ...settings, dark: isDark(), version: VERSION, linux: LINUX, mac: MAC, keys, autoStart: desktop.autoStarts(), update: updater?.state || null, extension: !!extension });

// ---------- 플레이어 ----------
// 로그인 정보는 운영체제의 저장소(Windows 계정, Mac 키체인, gnome-keyring)로 암호화해 저장한다
const tokenFile = () => path.join(app.getPath('userData'), 'spotify.bin');
const store = {
  load() { try { return JSON.parse(safeStorage.decryptString(fs.readFileSync(tokenFile()))); } catch (e) { if (e.code !== 'ENOENT') console.error('저장된 로그인 정보를 읽지 못했어요 —', e.message); return null; } },
  save(t) { if (safeStorage.isEncryptionAvailable()) { const tmp = tokenFile() + '.tmp'; fs.writeFileSync(tmp, safeStorage.encryptString(JSON.stringify(t)), { mode: 0o600 }); fs.renameSync(tmp, tokenFile()); } else console.error('암호화 저장소(Mac 키체인, gnome-keyring)를 쓸 수 없어 로그인을 저장하지 못했어요. 다음에 켜면 다시 로그인해야 해요.'); },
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
// Spotify와 YouTube Music을 한 플레이어로 묶는다. YouTube Music은 앱이나 브라우저가 운영체제(Windows는 SMTC, 리눅스는 MPRIS)에 알려 주는 재생 상태로 조종한다. Mac은 다른 앱의 재생 상태를 읽게 해 주지 않아 Chrome 확장으로만 잇는다
const COMMANDS = [...MockPlayer.COMMANDS, 'source', 'openYtm', 'spotifyLists'];
function createPlayer() {
  const fallback = process.env.GYEOTNUN_DEMO ? null : process.platform === 'win32' ? new Smtc({ dir: app.getPath('userData') }) : LINUX ? new YtMpris({ anyChrome: settings.chromeTabs === true }) : null;
  const bridge = process.env.GYEOTNUN_DEMO ? null : new YtBridge({ link: new YtLink({ extension, rpm: app.isPackaged && byRpm() ? VERSION : null }), fallback }); // 확장이 있으면 다음 곡과 플레이리스트까지, 없으면 fallback으로 기본 조작만
  return new Hub(createSpotify(), new YtMusicPlayer({ bridge, image: ytmImage }), COMMANDS, { preferred: settings.defaultSource, open: () => openYtm({ openExternal: (u) => shell.openExternal(u), openPath: (f) => shell.openPath(f) }) });
}
// 내려받은 버전은 실행 파일 옆의 config.json, 소스로 실행할 때는 app/config.json. Mac은 앱 안을 고치면 서명이 깨지므로 저장 폴더에 두고 설정 화면에서 넣는다
let clientId = '';
const configFile = () => path.join(!app.isPackaged ? __dirname : MAC ? app.getPath('userData') : path.dirname(process.execPath), 'config.json');
function readClientId() {
  try { return clientIdFrom(fs.readFileSync(configFile(), 'utf8')); }
  catch (e) { console.error('config.json을 읽지 못했어요. Spotify 없이 시작합니다.', e.message); return ''; }
}
// 켜 둔 채로 Client ID를 넣거나 고쳤는지. 앱을 다시 켜면(second-instance) 켜져 있던 앱이 새 값으로 다시 시작한다
const newClientId = () => { const id = process.env.GYEOTNUN_DEMO ? '' : readClientId(); return !!id && id !== clientId; };
// 복사해 둔 HTML과 글. '붙여넣기' 버튼을 눌렀을 때만 읽는다. Electron 45부터는 브라우저의 clipboard처럼 기다려야 한다
async function copied() {
  const out = { html: '', text: '' };
  try {
    for (const item of await clipboard.read()) for (const [k, type] of [['html', 'text/html'], ['text', 'text/plain']]) if (item.types.includes(type)) out[k] = await (await item.getType(type)).text();
  } catch (e) { console.error('클립보드를 읽지 못했어요', e.message); }
  return out;
}
// 복사해 둔 Client ID를 저장하고 새 값으로 다시 시작한다. 화면에 보여 줄 말을 돌려준다
async function pasteClientId() {
  const id = clientIdFrom((await copied()).text);
  if (!id) return '복사한 글에 Client ID가 없어요';
  if (id === clientId) return '이미 넣은 Client ID예요';
  fs.writeFileSync(configFile(), JSON.stringify({ spotifyClientId: id }, null, 2) + '\n');
  setTimeout(restart, 900); // 알림을 읽을 틈을 준다
  return 'Client ID를 저장했어요. 다시 켤게요';
}
function createSpotify() {
  if (process.env.GYEOTNUN_DEMO) return process.env.GYEOTNUN_DEMO === 'off' ? new NoSpotify() : new MockPlayer(); // off: Client ID가 없는 화면 (시험용)
  clientId = readClientId();
  if (!clientId) return new NoSpotify();
  // 리눅스는 데스크톱 Spotify 앱이 알려 주는 재생 상태(MPRIS)를 받아 Web API 요청을 줄인다
  return new SpotifyPlayer({ clientId, store,
    // Node의 fetch는 4초만 쉬어도 연결을 끊는다. Chromium 쪽은 연결을 오래 유지해 쉬었다 눌러도 빠르다
    fetch: (url, o) => net.fetch(url, { ...o, cache: 'no-store', credentials: 'omit' }),
    colors: coverColors, mpris: LINUX ? new Mpris() : null, open: (url) => { if (/^(https:\/\/accounts\.spotify\.com\/|spotify:)/.test(url)) shell.openExternal(url); } });
}
const key = (cmd) => () => Promise.resolve().then(() => player[cmd]()).catch((e) => console.error(cmd, e.message)); // 단축키. 바로 실패하는 명령(YouTube Music 앱이 꺼진 때 등)도 여기서 받는다

// ---------- 자동 업데이트 ----------
// 화면이 뜨고 5초 동안 탈이 없으면 이 버전은 잘 켜진 것이다. boot.js가 그 표시를 기다린다. 새 버전은 그 뒤에 찾는다
let alive = false;
function settled() {
  if (alive) return;
  alive = true;
  setTimeout(() => {
    if (settings.version && versions.newer(VERSION, settings.version)) send('notice', `새 버전으로 바뀌었어요 · ${VERSION}`);
    settings.version = VERSION;
    saveSettings();
    if (!app.isPackaged) return; // 소스로 실행할 때는 소스를 바꾸지 않는다
    const root = path.join(app.getPath('userData'), 'update'), base = process.env.MOD_UPDATE; // MOD_UPDATE: 시험용 주소. 서명은 그대로 확인한다
    versions.settle(root);
    versions.tidy(root, VERSION);
    if (base || !process.env.GYEOTNUN_DEMO) startUpdater({ root, base });
  }, 5000);
}
function startUpdater(deps) {
  updater = new Updater({ version: VERSION, fetch: (url, o) => net.fetch(url, { ...o, cache: 'no-store', credentials: 'omit' }), ...deps });
  updater.on('change', (s) => { send('settings', uiSettings()); if (s.state === 'ready') send('notice', `새 버전을 받아 두었어요 · ${s.version}`); });
  const auto = () => { if (settings.autoUpdate && Date.now() - updater.at > 6 * 3600000) updater.check(); }; // 못 했으면 한 시간 뒤에 다시 한다
  auto();
  setInterval(auto, 3600000);
  return updater;
}
// 설정의 업데이트 버튼. 하는 일은 지금 상태에 따라 다르다
function updateButton() {
  const s = updater?.state.state;
  if (s === 'ready') restart(); // 다시 켜지면 boot.js가 받아 둔 것을 켠다
  else if (s === 'manual' || s === 'failed') shell.openExternal(PAGE + '/latest');
  else updater?.check();
}

// ---------- 구독 알림 ----------
const hooks = {
  notify({ title, body }) {
    const n = new Notification({ title, body, ...(MAC ? {} : { icon: desktop.ICON }) }); // Mac은 앱 아이콘을 알아서 붙인다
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
    hasShadow: false, skipTaskbar: true, focusable: LINUX, alwaysOnTop: MAC || settings.onTop, title: NAME,
    // 리눅스(GNOME)는 일반 창을 상단 패널 아래로 밀어 넣으므로, 패널 위까지 올라가도록 dock 유형으로 만든다
    ...(LINUX ? { type: 'dock' } : {}),
    // Mac: panel이면 누르거나 글자를 써도 쓰던 앱이 앞에 남는다(Spotlight와 같은 방식). 첫 클릭부터 듣고, 투명한 여백은 화면 밖과 메뉴 막대 위로도 나갈 수 있어야 한다
    ...(MAC ? { type: 'panel', acceptFirstMouse: true, enableLargerThanScreen: true, roundedCorners: false } : {}),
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
  // Mac은 앱이 앞에 있지 않으면 '항상 위' 창에만 마우스 움직임을 알려 준다. 그 움직임으로 누를 수 있는지를 정하므로 늘 켜 둔다. 메뉴와 Dock은 가리지 않는 높이에 둔다
  win.setAlwaysOnTop(MAC || settings.onTop, MAC ? 'floating' : 'screen-saver');
  // 리눅스와 Mac은 작업 공간을 옮겨도 창이 따라오게 한다 (리눅스는 창이 뜬 뒤에도 다시 적용해야 한다)
  if (LINUX || MAC) win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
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
  if (on) win.focus(); else { win.blur(); if (MAC) win.moveTop(); } // Mac의 blur는 쓰던 앱에 키보드를 돌려주면서 창을 맨 뒤로 보낸다
}

function buildTray() {
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'assets', MAC ? 'trayTemplate.png' : 'tray.png')));
  tray.setToolTip(NAME);
  if (!MAC) tray.on('click', toggleWindow); // Mac은 누르면 메뉴가 열린다
  const items = [
    { label: '보이기 / 숨기기', click: toggleWindow },
    { label: '설정', click: () => { showWindow(); send('open', 'settings'); } }, // 로그인하기 전의 작은 바에는 설정으로 가는 버튼이 없다
    { label: '화면 오른쪽 아래로 되돌리기', click: () => { settings.anchor = null; resetPosition(); } }
  ];
  if (player.demo) {
    const states = [['ready', '재생'], ['loading', '불러오는 중'], ['login', '로그인 전'], ['nodevice', '기기 없음'], ['offline', '인터넷 끊김'], ['error', '오류'], ['denied', '연결 거절']];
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

// 단축키로 음량을 5씩 올리고 내린다(5의 배수에 맞춘다). 꾹 누르면 잇달아 들어오므로 화면은 바로 바꾸고, 플레이어에는 0.22초에 한 번만 마지막 값을 보낸다
let vol = null;
function nudgeVolume(dir) {
  const s = player.state();
  if (s.status !== 'ready' || !s.track) return;
  if (s.source === 'ytmusic' && !s.can.volume) return send('volume', null); // YouTube Music 음량은 확장이 있어야 바꿀 수 있다
  const held = vol?.src === s.source ? vol : null; // 누르는 사이 Spotify와 YouTube Music이 바뀌면 새로 센다
  const from = held ? held.to : s.muted ? 0 : s.volume;
  const to = Math.max(0, Math.min(100, dir > 0 ? Math.floor(from / 5) * 5 + 5 : Math.ceil(from / 5) * 5 - 5));
  send('volume', to);
  if (held) { held.to = to; return; }
  const mine = vol = { to, src: s.source }, done = () => { if (vol === mine) vol = null; };
  const flush = () => {
    if (player.state().source !== mine.src) return done(); // 남은 값을 다른 쪽에 보내지 않는다
    const v = mine.to;
    Promise.resolve().then(() => player.volume(v)).catch((e) => console.error('volume', e.message));
    setTimeout(() => { if (mine.to !== v) flush(); else done(); }, 220);
  };
  flush();
}

function registerShortcuts() {
  // 다른 앱이 이미 쓰는 키면 다음 후보를 쓰고, 실제로 등록된 키를 설정 화면에 보여준다
  // Mac은 다른 앱이 쓰는 키도 등록에 성공해 둘 다 움직이므로, 입력 소스를 바꾸는 Space와 창 정리 앱(Rectangle, Magnet)이 쓰는 화살표를 처음부터 피한다
  const cands = MAC
    ? { toggle: ['P', 'F9'], next: ['.', 'F11'], prev: [',', 'F10'], fold: ['M', 'F12'], volUp: [']', 'F8'], volDown: ['[', 'F7'] }
    : { toggle: ['Space', 'P', 'F9'], next: ['Right', 'F11'], prev: ['Left', 'F10'], fold: ['M', 'F12'], volUp: ['Up', 'PageUp', 'F8'], volDown: ['Down', 'PageDown', 'F7'] };
  const jobs = { toggle: key('toggle'), next: key('next'), prev: key('prev'), fold: () => send('fold'), volUp: () => nudgeVolume(1), volDown: () => nudgeVolume(-1) };
  for (const [name, fn] of Object.entries(jobs)) keys[name] = cands[name].find((k) => globalShortcut.register('Control+Alt+' + k, fn)) || null;
}

function registerIpc() {
  const fromUs = (e) => e.sender === win.webContents;
  ipcMain.handle('init', (e) => { if (!fromUs(e)) return false; settled(); return { settings: uiSettings(), layout: place, state: player.state() }; });
  ipcMain.handle('player', async (e, cmd, args) => {
    if (!fromUs(e) || !COMMANDS.includes(cmd)) throw new Error('알 수 없는 명령: ' + cmd);
    return player[cmd](...args);
  });
  ipcMain.handle('match', (e, song) => fromUs(e) && matchSong((q) => player.search(q), { title: String(song.title), artist: String(song.artist) }));
  ipcMain.handle('client-id', (e) => fromUs(e) && pasteClientId()); // 설정의 '붙여넣기'
  ipcMain.handle('clipboard', (e) => fromUs(e) && copied()); // 가져오기 화면의 '붙여넣기'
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
    else if (cmd === 'update') updateButton();
    else if (cmd === 'extension') { if (extension) shell.showItemInFolder(desktop.extensionDir()); }
    else if (cmd === 'set' && VALID[a]?.(b)) {
      settings[a] = b;
      saveSettings();
      if (a === 'view' && b === 'mini' && settings.home) { Object.assign(settings, { anchor: settings.home, flip: true, home: null }); relayout(); } // 오른쪽 끝에서 펼쳤던 초소형은 접을 때 제자리로
      if (a === 'view' && b === 'bar' && settings.flip) relayout(); // 뒤집힌 타일에서 바로 펼쳐도 앨범 커버가 왼쪽에 오게
      if (a === 'size') { win.webContents.setZoomFactor(scale()); relayout(); }
      if (a === 'onTop') applyOnTop();
      if (a === 'autoUpdate' && b) updater?.check();
      if (a === 'defaultSource') player.setPreferred(b);
      if (a === 'chromeTabs') player.ytm.bridge?.setAnyChrome?.(b);
      if (MAC && a === 'subs' && b.length) Notification.isSupported(); // Mac은 알림을 처음 쓰려 할 때 허락을 묻는다. 첫 알림을 놓치지 않게 구독을 적을 때 미리 묻는다
      if (a === 'subs') checkSubs(); else send('settings', uiSettings());
    }
  });
}

app.setAppUserModelId(APP_ID);
if (process.argv.includes('--install')) {
  app.whenReady().then(() => { const done = desktop.install(); console.log(done ? '바로가기와 자동 시작을 설정했어요.' : '바로가기나 자동 시작 설정에 실패했어요.'); app.exit(done ? 0 : 1); });
} else if (!app.requestSingleInstanceLock() || process.argv.includes('--quit')) app.quit(); // --quit은 켜져 있는 앱을 끈다
else {
  const again = () => { if (win) newClientId() ? restart() : showWindow(); }; // 켜져 있는데 또 켰을 때
  if (MAC) app.on('activate', again); // Mac은 앱을 또 열면 새로 켜지 않고 켜져 있던 앱에 알린다
  app.on('second-instance', (_e, argv) => {
    // 리눅스(Wayland)에서는 전역 단축키가 막히므로, 시스템 단축키에 이 명령을 연결해 쓸 수 있게 한다
    const cmd = ['toggle', 'next', 'prev', 'fold', 'volup', 'voldown'].find((c) => argv.includes('--' + c));
    if (argv.includes('--quit')) app.quit();
    else if (cmd === 'volup' || cmd === 'voldown') nudgeVolume(cmd === 'volup' ? 1 : -1);
    else if (cmd) cmd === 'fold' ? send('fold') : key(cmd)();
    else again();
  });
  app.whenReady().then(() => {
    if (MAC) {
      // Dock과 앱 전환기에 나오지 않고, 눌러도 앞으로 나오지 않는다. accessory로 두면 macOS 27에서 플레이어를 누를 때마다 쓰던 앱이 밀려난다(electron#53889)
      app.setActivationPolicy('prohibited');
      // 앱을 또 열면 macOS가 accessory로 되돌리고 앞으로 내보낸다. 앱을 숨겨야 쓰던 앱이 앞으로 돌아온다(정책만 되돌리면 Finder가 나온다). 창은 다시 보여 준다
      app.on('did-become-active', () => {
        const shown = win?.isVisible();
        app.hide(); app.setActivationPolicy('prohibited');
        if (shown) { win.showInactive(); win.moveTop(); }
      });
      Menu.setApplicationMenu(Menu.buildFromTemplate([{ label: NAME, submenu: [{ label: `${NAME} 종료`, click: () => app.quit() }] }, { role: 'editMenu' }])); // 메뉴 막대에는 보이지 않지만, 있어야 검색 칸에서 ⌘C·⌘V가 된다
    }
    session.defaultSession.setSpellCheckerLanguages([]); // 쓰지 않는 맞춤법 검사가 켤 때 Google에서 사전(11MB)을 내려받지 않게 한다
    settings = loadSettings();
    if (app.isPackaged) extension = placeExtension(path.join(__dirname, 'extension'), desktop.extensionDir());
    player = createPlayer();
    player.on('state', (s) => send('state', s));
    player.on('tracks', (x) => send('tracks', x));
    player.start?.();
    if (!process.env.GYEOTNUN_DEMO) register({ userData: app.getPath('userData') }).catch((e) => console.error('확장 연결 등록', e.message)); // 못 해도 앱은 그대로 쓴다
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

module.exports = { hooks, checkSubs, startUpdater, get win() { return win; }, get player() { return player.main; }, get hub() { return player; }, get ytm() { return player.ytm; }, get settings() { return settings; }, get place() { return place; } };
