// Chrome 확장과 잇는다. 확장이 보내는 정해진 메시지만 알고 YouTube Music 페이지 안은 모른다(그쪽은 extension/adapter.js).
// Smtc·YtMpris와 쓰는 법이 같고('state'·'thumb', start, stop, send), 대기열('queue')과 연결 상태('link')를 더 알린다
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { encode, decoder, endpoint } = require('./frame');
const { readArt } = require('./ytmpris');
const { newer } = require('../versions');

const PROTOCOL = 1, NONE = { queue: false, playQueue: false, lists: false, playList: false, shuffle: false, repeat: false, volume: false };
const SILENT = '!YouTube Music이 응답하지 않아요', LOGIN = '!YouTube Music에 로그인하면 플레이리스트가 보여요';
const str = (v, max = 300) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v) => (Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
const obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
// 그림은 유튜브 것만 받는다
function picture(url) {
  try { const u = new URL(url); return u.protocol === 'https:' && /\.(ytimg|googleusercontent|ggpht)\.com$/.test(u.hostname) ? u.href : null; } catch { return null; }
}
// set: 플레이리스트 안의 자리, off: 재생할 수 없는 곡. 없으면 넣지 않는다
const track = (t) => (obj(t) && typeof t.id === 'string' && t.id && typeof t.title === 'string' ? { id: str(t.id, 64), title: str(t.title), artist: str(t.artist), durationMs: num(t.durationMs), cover: picture(t.cover), ...(typeof t.set === 'string' && t.set && { set: str(t.set, 64) }), ...(t.off === true && { off: true }) } : null);

// 확장이 준 플레이리스트 하나
const list = (l) => (obj(l) && typeof l.id === 'string' && l.id && typeof l.name === 'string' ? { id: str(l.id, 128), name: str(l.name), count: Number.isInteger(l.count) && l.count >= 0 ? l.count : null, cover: picture(l.cover), liked: l.liked === true } : null);

// 확장이 준 계정. 이름·핸들·사진만 받는다
const account = (a) => (obj(a) && str(a.name, 100) ? { name: str(a.name, 100), handle: str(a.handle, 100), photo: picture(a.photo) } : null);

class YtLink extends EventEmitter {
  // extension: 이 PC의 확장 폴더에 있는 확장의 버전, rpm: rpm이 확장을 깔아 준 PC면 앱의 버전(확장도 같은 번호를 쓴다). 나머지는 시험용: path, timeout(대답을 기다리는 ms), resync(명령 뒤 상태를 되돌리는 ms), art(url) → Buffer
  constructor(deps = {}) {
    super();
    Object.assign(this, { path: deps.path || endpoint(), timeout: deps.timeout || 10000, resync: deps.resync || 2600, readArt: deps.art || readArt, extension: deps.extension || null, rpm: deps.rpm || null });
    this.conns = new Set(); this.asks = new Map(); this.seq = 0; this.artUrl = null; this.shown = null;
  }
  // 브라우저가 여럿 붙으면 재생 중인 쪽, 없으면 마지막에 소식을 준 쪽
  get cur() { let best = null; for (const c of this.conns) if (c.ok && (!best || c.playing > best.playing || (c.playing === best.playing && c.at > best.at))) best = c; return best; }
  get status() { return this.cur ? 'ok' : [...this.conns].some((c) => c.old) ? 'old' : 'none'; }
  // 새 확장이 있는데 브라우저에서는 아직 옛것이 도는지. self: 탭을 닫으면 스스로 바뀐다, hand: 직접 새로 고쳐야 한다(1.0.0까지), rpm: 새 rpm을 설치하고 Chrome을 다시 켜야 한다
  get stale() { return this.cur?.stale || ''; }
  get can() { return this.cur?.can || NONE; }
  get items() { return this.cur?.items || []; }
  get index() { return this.cur ? this.cur.index : -1; }

  // 확장이 붙은 브라우저들의 프로세스 번호(리눅스). 운영체제가 알려 주는 재생 상태가 같은 브라우저의 것인지 가려낼 때 쓴다
  get pids() { return [...this.conns].filter((c) => c.ok && c.pid).map((c) => c.pid); }

  async start() {
    if (this.server || this.stopped) return;
    const file = !this.path.startsWith('\\\\');
    try {
      if (file) {
        fs.mkdirSync(path.dirname(this.path), { recursive: true, mode: 0o700 });
        if (await this.taken()) return console.error('YouTube Music 확장 연결', '다른 music on desk가 쓰는 중');
        fs.rmSync(this.path, { force: true }); // 비정상으로 꺼지며 남은 것
      }
      const s = this.server = net.createServer((c) => this.accept(c));
      await new Promise((ok, no) => { s.once('error', no); s.listen(this.path, ok); });
      s.on('error', (e) => console.error('YouTube Music 확장 연결', e.message));
      if (file) fs.chmodSync(this.path, 0o600);
      if (this.stopped) s.close();
    } catch (e) { this.server = null; console.error('YouTube Music 확장 연결', e.message); } // 확장 없이 그대로 쓴다
  }
  taken() { return new Promise((ok) => { const c = net.connect(this.path); c.on('connect', () => { c.destroy(); ok(true); }); c.on('error', () => ok(false)); }); }
  stop() {
    this.stopped = true; clearTimeout(this.later);
    for (const c of this.conns) c.sock.destroy();
    this.server?.close(); this.server = null;
  }

  accept(sock) {
    const c = { sock, ok: false, old: false, can: NONE, sess: null, playing: false, at: 0, items: [], index: -1 };
    this.conns.add(c);
    sock.on('data', decoder((m) => { if (obj(m)) this.hear(c, m); }, (e) => { console.error('YouTube Music 확장 연결', e.message); sock.destroy(); }));
    sock.on('error', () => {});
    sock.on('close', () => {
      this.conns.delete(c);
      for (const [id, a] of this.asks) if (a.c === c) { this.asks.delete(id); clearTimeout(a.t); a.no(new Error(SILENT)); }
      this.publish(); this.emit('queue'); this.emit('link');
    });
  }
  hear(c, m) {
    if (m.t === 'relay') { if (Number.isInteger(m.pid) && m.pid > 1) c.pid = m.pid; return; }
    if (m.t === 'hello') {
      c.old = m.protocol !== PROTOCOL; c.ok = !c.old;
      c.can = c.ok ? Object.fromEntries(Object.keys(NONE).map((k) => [k, !!obj(m.can) && m.can[k] === true])) : NONE;
      const code = str(m.code, 20), old = (v) => !!v && newer(v, code || '1.0.0');
      c.stale = old(this.extension) ? (code ? 'self' : 'hand') : old(this.rpm) ? 'rpm' : '';
      if (c.stale === 'self') c.sock.write(encode({ cmd: 'update' }));
      return this.emit('link');
    }
    if (!c.ok) return;
    if (m.t === 'state') {
      const t = m.track === null ? null : track(m.track);
      if (m.track !== null && !t) return;
      c.at = Date.now(); c.playing = !!t && m.playing === true;
      c.sess = t && { app: 'extension', id: t.id, status: c.playing ? 'Playing' : 'Paused', title: t.title, artist: t.artist, album: '', pos: num(m.positionMs), end: t.durationMs, at: c.at, next: true, prev: true, seek: t.durationMs > 0, art: t.cover,
        shuffle: m.shuffle === true, repeat: ['all', 'one'].includes(m.repeat) ? m.repeat : 'off', volume: Math.min(100, num(m.volume)), muted: m.muted === true };
      this.publish();
    } else if (m.t === 'queue' && Array.isArray(m.items)) {
      c.items = m.items.slice(0, 5000).flatMap((x) => { const t = track(x); return t && Number.isInteger(x.at) ? [{ ...t, at: x.at }] : []; });
      c.index = Number.isInteger(m.index) && m.index < c.items.length ? m.index : -1;
      if (c === this.cur) this.emit('queue');
    } else if (m.t === 'reply') {
      const a = this.asks.get(m.id);
      if (!a || a.c !== c) return;
      this.asks.delete(m.id); clearTimeout(a.t);
      if (m.ok === true) return a.ok(m.data);
      console.error('YouTube Music 확장', a.cmd, str(m.error));
      a.no(new Error(/^login/.test(str(m.error)) ? LOGIN : /^shape/.test(str(m.error)) ? '!YouTube Music이 바뀌어 목록을 읽지 못해요' : SILENT));
    }
  }
  publish() {
    const c = this.cur, s = c?.sess || null;
    if (this.who !== c) { this.who = c; this.emit('queue'); this.emit('link'); } // 따르는 브라우저가 바뀌었다
    if (!s && !this.shown) return;
    this.shown = s;
    this.emit('state', s);
    const url = s ? s.art : null;
    if (url === this.artUrl) return;
    this.artUrl = url;
    if (s) this.cover(s, url);
  }
  async cover(s, url) {
    let buf = null;
    try { buf = url ? await this.readArt(url) : null; } catch (e) { console.error('YouTube Music 커버', e.message); }
    if (!this.stopped && this.artUrl === url) this.emit('thumb', { key: `${s.app}\n${s.title}\n${s.artist}`, b64: buf ? buf.toString('base64') : '' });
  }

  // 확장에 시키고 대답을 기다린다. c: 시킬 브라우저. 나누어 받는 것은 처음 받던 곳에서 이어받아야 한다
  request(cmd, args = {}, c = this.cur) {
    if (!c || !this.conns.has(c)) return Promise.reject(new Error(SILENT));
    return new Promise((ok, no) => {
      const id = ++this.seq, t = setTimeout(() => { this.asks.delete(id); no(new Error(SILENT)); }, this.timeout * (cmd === 'listTracks' && !args.next ? 6 : 1)); // 옛 확장은 긴 플레이리스트를 한꺼번에 준다
      this.asks.set(id, { c, cmd, ok, no, t });
      c.sock.write(encode({ id, cmd, args }));
    });
  }
  // cmd: play, pause, next, prev, seek(ms), shuffle(켤지), repeat('off'·'all'·'one'), volume(0~100), mute(끌지). 화면은 이미 바뀌었으므로 기다리지 않는다
  send(cmd, arg) {
    if (!this.cur) throw new Error('!YouTube Music이 켜져 있지 않아요');
    this.request(cmd, cmd === 'seek' ? { ms: Math.max(0, Math.round(arg)) } : cmd === 'shuffle' || cmd === 'mute' ? { on: !!arg } : cmd === 'repeat' ? { mode: arg } : cmd === 'volume' ? { value: arg } : {}).catch((e) => console.error('YouTube Music 확장', cmd, e.message));
    clearTimeout(this.later); this.later = setTimeout(() => this.publish(), this.resync); // 듣지 않았으면 화면을 실제 상태로 되돌린다
  }
}
module.exports = { YtLink, LOGIN, track, list, account };
