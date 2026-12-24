// 리눅스: 브라우저 등이 D-Bus(MPRIS)로 알려 주는 재생 상태 가운데 YouTube Music 것만 골라 받고 재생·멈춤·넘기기·이동을 보낸다.
// Windows의 Smtc와 쓰는 법이 같다. 'state'(세션 또는 null)와 'thumb'({key, b64})을 알린다
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const { PATH, PLAYER, gdbus, watch, parse } = require('./mpris');

const BUS = 'org.freedesktop.DBus', PREFIX = 'org.mpris.MediaPlayer2.';
// YouTube Music 전용 데스크톱 앱의 이름
const APP = /you.?tube.?music|ytmdesktop/i;
// Firefox(와 KDE의 브라우저 연동)는 곡마다 페이지 주소(xesam:url)를 알려 줘서 탭으로 들어도 가려낼 수 있다
const WITH_URL = /^(firefox|plasma-browser-integration)(\.|$)/;
// Chrome 계열은 브라우저 전체가 한 이름으로 잡히고 주소를 알려 주지 않는다. 따로 둔 프로필로 YouTube Music만 띄운 브라우저인지를 실행 명령으로 알아본다.
// 프로필을 따로 두지 않으면 평소 쓰는 브라우저와 한 프로세스가 되어 다른 사이트의 소리가 섞이므로 다루지 않는다. cinhi…는 설치한 YouTube Music 앱의 id
const ONLY_YTM = /\s--app(=https:\/\/music\.youtube\.com(?=[/\s]|$)|-id=cinhimbnkkaeohfgghhklpknlkffjgod(?=\s|$))/;
const exe = (cmdline) => cmdline.split(' ')[0].split('/').pop();
// app은 Flatpak으로 설치한 앱일 때의 앱 id
const isYtmBrowser = (cmdline, app = '') => (/\s--user-data-dir=/.test(cmdline) && ONLY_YTM.test(cmdline)) || APP.test(exe(cmdline)) || APP.test(app);
// 설정에서 'Chrome 탭·앱도 연결'을 켜면 평소 쓰는 Chrome 계열 브라우저도 통째로 YouTube Music으로 본다. 다른 사이트의 소리도 같이 잡힌다. Chromium으로 만든 다른 앱(Discord 등)은 빼려고 브라우저 이름만 본다
const BROWSER = /^(google-chrome|chrome|chromium|brave|msedge|microsoft-edge|vivaldi|opera|thorium)/i;
const BROWSER_ID = /^(com\.google\.Chrome|org\.chromium\.Chromium|com\.brave\.|com\.microsoft\.Edge|com\.vivaldi\.|com\.opera\.)|ungoogled.?chromium/i;
const isBrowser = (cmdline, app = '') => BROWSER.test(exe(cmdline)) || BROWSER_ID.test(app);
const isYtmUrl = (url) => { try { return new URL(url).hostname === 'music.youtube.com'; } catch { return false; } };
const MAX_ART = 4 * 1024 * 1024;

// GetAll 결과 → 세션. 곡을 모르거나 멈춤(Stopped)이면 null. byUrl이면 YouTube Music 페이지일 때만
function toSession(props, app, byUrl) {
  const m = props?.Metadata || {}, artist = m['xesam:artist'], end = Math.round((m['mpris:length'] || 0) / 1000);
  if (!m['xesam:title'] || !['Playing', 'Paused'].includes(props.PlaybackStatus) || (byUrl && !isYtmUrl(m['xesam:url']))) return null;
  return {
    app, status: props.PlaybackStatus, title: m['xesam:title'], artist: (Array.isArray(artist) ? artist : [artist]).filter(Boolean).join(', '), album: m['xesam:album'] || '',
    pos: Math.round((props.Position || 0) / 1000), end: end < 86400000 ? end : 0, at: Date.now(), // 끝이 없는 방송은 길이가 아주 큰 수로 온다
    next: !!props.CanGoNext, prev: !!props.CanGoPrevious, seek: !!props.CanSeek, trackId: m['mpris:trackid'] || '', art: m['mpris:artUrl'] || ''
  };
}

// 커버: 브라우저는 임시 파일로, 전용 앱은 웹 주소로 알려 준다. root는 Flatpak 앱에게 보이는 최상위 폴더
async function readArt(url, root = '') {
  if (/^file:/.test(url)) {
    const file = root + decodeURIComponent(new URL(url).pathname), st = await fs.promises.stat(file);
    return st.isFile() && st.size <= MAX_ART ? fs.promises.readFile(file) : null;
  }
  if (!/^https:/.test(url)) return null;
  const r = await fetch(url, { signal: AbortSignal.timeout(5000) });
  return r.ok && Number(r.headers.get('content-length')) <= MAX_ART ? Buffer.from(await r.arrayBuffer()) : null;
}

class YtMpris extends EventEmitter {
  // deps: anyChrome(평소 쓰는 Chrome 계열도 연결), 시험용: run(args) → stdout, watch(args, onLine) → 자식 프로세스, read(파일) → 글, art(url, root) → Buffer
  constructor(deps = {}) {
    super();
    this.anyChrome = !!deps.anyChrome;
    this.run = deps.run || gdbus;
    this.watch = deps.watch || watch;
    this.read = deps.read || ((file) => fs.promises.readFile(file, 'utf8'));
    this.readArt = deps.art || readArt;
    this.players = new Map(); // 이름 → { byUrl, root, child }
    this.cur = null; this.artUrl = null; this.queue = Promise.resolve();
  }
  // 플레이어가 켜지고 꺼지는 것을 지켜본다. gdbus가 없으면 YouTube Music 없이 그대로 쓴다
  start() {
    if (this.child || this.stopped) return;
    const c = this.child = this.watch(['monitor', '--session', '--dest', BUS], (line) => {
      if (this.child !== c) return;
      if (/^The name .* is owned by/.test(line)) return this.scan();
      const m = line.match(/NameOwnerChanged \('(org\.mpris\.MediaPlayer2\.[\w.-]+)', '[^']*', '([^']*)'\)/);
      if (m) { this.remove(m[1]); if (m[2]) this.add(m[1]); }
    });
    c.on('error', (e) => { if (e.code === 'ENOENT') this.stopped = true; this.gone(c); });
    c.on('exit', () => this.gone(c));
  }
  gone(c) {
    if (this.child !== c) return;
    this.child = null;
    for (const name of [...this.players.keys()]) this.remove(name);
    if (!this.stopped) this.retry = setTimeout(() => this.start(), 30000);
  }
  stop() {
    this.stopped = true;
    clearTimeout(this.retry); clearTimeout(this.soon); clearTimeout(this.later);
    for (const p of this.players.values()) p.child?.kill();
    this.players.clear();
    const c = this.child; this.child = null; c?.kill();
  }
  ask(method, ...args) { return this.run(['call', '--session', '--dest', BUS, '--object-path', '/org/freedesktop/DBus', '--method', `${BUS}.${method}`, ...args]).then((out) => parse(out)[0]); }
  async scan() {
    try { for (const name of await this.ask('ListNames')) if (name.startsWith(PREFIX)) this.add(name); } catch (e) { console.error('YouTube Music 연결', e.message); }
  }
  // 버스 이름의 주인 → { cmd: 실행 명령, app·root: Flatpak 앱이면 앱 id와 그 앱에게 보이는 최상위 폴더 }
  async owner(name) {
    const pid = await this.ask('GetConnectionUnixProcessID', `'${name}'`), cmd = async (n) => (await this.read(`/proc/${n}/cmdline`)).replace(/\0/g, ' ');
    // Flatpak 앱은 중계 프로그램(xdg-dbus-proxy)을 거쳐 버스에 붙어서 pid가 그 앱이 아니다. 어느 앱인지는 중계 프로그램에게 보이는 /.flatpak-info에 적혀 있다
    const info = await this.read(`/proc/${pid}/root/.flatpak-info`).catch(() => ''), app = info.match(/^name=(.+)$/m)?.[1] || '';
    if (!app) return { cmd: await cmd(pid), app, root: '' };
    try {
      const box = JSON.parse(await this.read(`${process.env.XDG_RUNTIME_DIR}/.flatpak/${info.match(/^instance-id=(.+)$/m)[1]}/bwrapinfo.json`))['child-pid'];
      return { cmd: await cmd(box), app, root: `/proc/${box}/root` };
    } catch { return { cmd: '', app, root: '' }; } // 앱의 프로세스를 못 찾으면 커버 없이 쓴다
  }
  async add(name) {
    if (this.stopped || this.players.has(name)) return;
    const id = name.slice(PREFIX.length), p = { byUrl: WITH_URL.test(id), root: '', child: null };
    this.players.set(name, p);
    let ok = p.byUrl || APP.test(id);
    if (!ok && /\.instance\d+$/.test(id)) { // Chrome 계열
      try { const { cmd, app, root } = await this.owner(name); p.root = root; ok = isYtmBrowser(cmd, app) || (this.anyChrome && isBrowser(cmd, app)); } catch { /* 그새 꺼졌거나 볼 수 없는 프로세스 */ }
    }
    if (!ok || this.players.get(name) !== p) return; // 다른 앱이거나, 알아보는 사이 꺼졌다
    p.child = this.watch(['monitor', '--session', '--dest', name, '--object-path', PATH], (line) => { if (/is owned by|PropertiesChanged|Seeked/.test(line)) this.changed(); });
    const lost = () => { if (this.players.get(name) === p) this.child?.kill(); }; // 지켜보던 명령이 꺼지면 처음부터 다시 시작한다
    p.child.on('error', lost); p.child.on('exit', lost);
  }
  // 설정이 바뀌면 켜져 있는 Chrome 계열을 다시 알아본다
  setAnyChrome(on) {
    if (this.anyChrome === !!on) return;
    this.anyChrome = !!on;
    for (const name of [...this.players.keys()]) if (/\.instance\d+$/.test(name)) { this.remove(name); this.add(name); }
  }
  remove(name) {
    const p = this.players.get(name);
    this.players.delete(name);
    if (p?.child) { p.child.kill(); this.changed(); }
  }
  // 한꺼번에 오는 신호는 한 번에 읽는다
  changed() { clearTimeout(this.soon); if (!this.stopped) this.soon = setTimeout(() => { this.queue = this.queue.then(() => this.publish()); }, 30); }

  // YouTube Music 가운데 재생 중인 것을 먼저 고른다
  async pick() {
    let first = null;
    for (const [name, p] of [...this.players]) {
      if (!p.child) continue;
      let s = null;
      try { s = toSession(parse(await this.run(['call', '--session', '--dest', name, '--object-path', PATH, '--method', `${BUS}.Properties.GetAll`, PLAYER]))[0], name, p.byUrl); } catch { continue; }
      if (s?.status === 'Playing') return s;
      first = first || s;
    }
    return first;
  }
  async publish() {
    const s = await this.pick();
    if (this.stopped) return;
    this.cur = s;
    this.emit('state', s);
    if ((s ? s.art : null) === this.artUrl) return;
    this.artUrl = s ? s.art : null;
    if (s) this.cover(s); // 커버를 받는 동안에도 상태와 명령은 오간다
  }
  async cover(s) {
    let buf = null;
    try { buf = s.art ? await this.readArt(s.art, this.players.get(s.app)?.root) : null; } catch (e) { console.error('YouTube Music 커버', e.message); }
    if (!this.stopped && this.artUrl === s.art) this.emit('thumb', { key: `${s.app}\n${s.title}\n${s.artist}`, b64: buf ? buf.toString('base64') : '' });
  }
  // cmd: play, pause, next, prev, seek(ms)
  send(cmd, arg) {
    if (!this.cur) throw new Error('!YouTube Music이 켜져 있지 않아요');
    this.queue = this.queue.then(() => this.command(cmd, arg)).catch((e) => console.error('YouTube Music 연결', `${cmd}: ${e.message}`));
    // 누른 것이 듣지 않았으면 화면을 실제 상태로 되돌린다
    clearTimeout(this.later); this.later = setTimeout(() => this.changed(), 2600);
  }
  async command(cmd, arg) {
    const s = await this.pick(); // 그새 브라우저가 다른 사이트를 재생하고 있으면 건드리지 않는다
    if (!s || this.stopped) return;
    const args = [];
    if (cmd === 'seek') {
      if (!/^\/[\w/]*$/.test(s.trackId)) throw new Error('곡 id를 모름');
      args.push(`objectpath '${s.trackId}'`, `int64 ${Math.max(0, Math.round(arg)) * 1000}`); // Chrome은 인자 형식을 알려 주지 않아 직접 적어야 한다
    }
    await this.run(['call', '--session', '--dest', s.app, '--object-path', PATH, '--method', `${PLAYER}.${{ play: 'Play', pause: 'Pause', next: 'Next', prev: 'Previous', seek: 'SetPosition' }[cmd]}`, ...args]);
  }
}
module.exports = { YtMpris, isYtmBrowser, isBrowser, isYtmUrl, toSession };
