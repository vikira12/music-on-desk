// 리눅스: 데스크톱 Spotify 앱이 D-Bus(MPRIS)로 알려 주는 재생 상태를 받고 재생·멈춤·넘기기·이동을 보낸다.
// 새 의존성 없이 gdbus 명령을 쓴다. 'change' 이벤트가 오면 read()로 지금 상태를 읽는다
const { EventEmitter } = require('node:events');
const { execFile, spawn } = require('node:child_process');
const fs = require('node:fs');

const NAME = 'org.mpris.MediaPlayer2.spotify', PATH = '/org/mpris/MediaPlayer2', PLAYER = 'org.mpris.MediaPlayer2.Player';
const GDBUS = fs.existsSync('/usr/bin/gdbus') ? '/usr/bin/gdbus' : 'gdbus';
const ENV = { ...process.env, LC_ALL: 'C' }; // '이름의 주인이 없음' 같은 문장을 영어로 받아야 알아볼 수 있다

const gdbus = (args) => new Promise((ok, no) => execFile(GDBUS, args, { env: ENV, timeout: 3000 }, (e, out) => (e ? no(e) : ok(out))));
// 줄이 찍힐 때마다 onLine을 부른다
function watch(args, onLine) {
  const c = spawn(GDBUS, args, { env: ENV, stdio: ['ignore', 'pipe', 'ignore'] });
  let buf = '';
  c.stdout.setEncoding('utf8').on('data', (d) => { buf += d; const lines = buf.split('\n'); buf = lines.pop(); lines.forEach(onLine); });
  return c;
}

// gdbus가 찍는 GVariant 글자를 JS 값으로 바꾼다 ({'a': <'b'>, 'n': <uint64 5>} 등)
function parse(text) {
  let i = 0;
  const ws = () => { while (/[\s,]/.test(text[i] || '')) i++; };
  const value = () => {
    ws();
    const c = text[i];
    if (c === '@') { i = text.indexOf(' ', i) + 1; return value(); } // @as [] 같은 형식 표시는 건너뛴다
    if (c === '(' || c === '[') { const end = c === '(' ? ')' : ']', out = []; i++; for (ws(); text[i] !== end; ws()) out.push(value()); i++; return out; }
    if (c === '{') { const out = {}; i++; for (ws(); text[i] !== '}'; ws()) { const k = value(); ws(); i++; out[k] = value(); } i++; return out; }
    if (c === '<') { i++; const v = value(); ws(); i++; return v; }
    if (c === "'" || c === '"') {
      let s = ''; i++;
      for (; text[i] !== c; i++) {
        const u = text.slice(i).match(/^\\(?:u([\da-f]{4})|U([\da-f]{8}))/); // 이모지를 잇는 글자처럼 보이지 않는 글자는 \u200d 꼴로 찍힌다
        if (u) { s += String.fromCodePoint(parseInt(u[1] || u[2], 16)); i += u[0].length - 1; }
        else s += text[i] === '\\' ? { n: '\n', t: '\t' }[text[++i]] ?? text[i] : text[i];
      }
      i++; return s;
    }
    const word = text.slice(i).match(/^[\w.+-]+/)?.[0] || '';
    i += word.length;
    if (/^(u?int\d+|byte|double|objectpath|signature|handle|just)$/.test(word)) return value(); // 형식 이름 뒤의 값을 읽는다
    if (word === 'true' || word === 'false') return word === 'true';
    if (word === 'nothing') return null;
    const n = Number(word);
    if (!word || Number.isNaN(n)) throw new Error('읽을 수 없는 값: ' + text.slice(i - word.length, i + 20));
    return n;
  };
  return value();
}

// GetAll 결과 → 재생 상태. 곡을 모르거나 멈춤(Stopped)이면 null
function toState(props) {
  const m = props?.Metadata || {}, id = String(m['mpris:trackid'] || '').match(/^\/com\/spotify\/(track|episode)\/(\w+)$/);
  if (!id || !['Playing', 'Paused'].includes(props.PlaybackStatus)) return null;
  const artist = m['xesam:artist'];
  return {
    playing: props.PlaybackStatus === 'Playing', positionMs: Math.round((props.Position || 0) / 1000),
    shuffle: !!props.Shuffle, repeat: { Playlist: 'all', Track: 'one' }[props.LoopStatus] || 'off',
    volume: Number.isFinite(props.Volume) ? Math.round(props.Volume * 100) : null,
    track: { id: `spotify:${id[1]}:${id[2]}`, title: m['xesam:title'] || '', artist: (Array.isArray(artist) ? artist : [artist]).filter(Boolean).join(', '), durationMs: Math.round((m['mpris:length'] || 1000) / 1000), cover: m['mpris:artUrl'] || null, explicit: false }
  };
}

class Mpris extends EventEmitter {
  // deps(시험용): run(args) → stdout, watch(args) → 줄마다 부르는 자식 프로세스
  constructor(deps = {}) {
    super();
    this.run = deps.run || gdbus;
    this.watch = deps.watch || watch;
    this.present = false;
  }
  // 신호가 오거나 앱이 켜지고 꺼질 때 'change'를 알린다. gdbus가 없으면 아무것도 하지 않는다(그대로 폴링)
  start() {
    if (this.child || this.stopped) return;
    const c = this.child = this.watch(['monitor', '--session', '--dest', NAME, '--object-path', PATH], (line) => {
      if (/does not have an owner/.test(line)) this.present = false;
      else if (/is owned by|PropertiesChanged|Seeked/.test(line)) this.present = true;
      else return;
      clearTimeout(this.soon); this.soon = setTimeout(() => this.emit('change'), 30); // 한꺼번에 오는 신호는 한 번에 읽는다
    });
    c.on('error', (e) => { this.gone(); if (e.code === 'ENOENT') this.stopped = true; });
    c.on('exit', () => { this.gone(); if (!this.stopped) this.retry = setTimeout(() => this.start(), 30000); });
  }
  gone() { this.child = null; if (this.present) { this.present = false; this.emit('change'); } }
  stop() { this.stopped = true; clearTimeout(this.retry); clearTimeout(this.soon); this.child?.kill(); this.child = null; }
  async read() {
    if (!this.present) return null;
    try { return toState(parse(await this.run(['call', '--session', '--dest', NAME, '--object-path', PATH, '--method', 'org.freedesktop.DBus.Properties.GetAll', PLAYER]))[0]); }
    catch { return null; }
  }
  // method: Play, Pause, Next, Previous, SetPosition
  async call(method, trackId, positionMs) {
    const args = ['call', '--session', '--dest', NAME, '--object-path', PATH, '--method', `${PLAYER}.${method}`];
    if (method === 'SetPosition') {
      const m = String(trackId).match(/^spotify:(track|episode):(\w+)$/);
      if (!m) throw new Error('곡 id를 모름');
      args.push(`'/com/spotify/${m[1]}/${m[2]}'`, String(Math.max(0, Math.round(positionMs)) * 1000));
    }
    await this.run(args);
  }
}
module.exports = { Mpris, PATH, PLAYER, gdbus, watch, parse, toState };
