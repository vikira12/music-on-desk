// YouTube Music 리모컨. YouTube Music에는 재생을 조종하는 공식 API가 없어, YouTube Music을 튼 앱이나 브라우저가 운영체제에 알려 주는 재생 상태를 받아 쓴다.
// 그래서 곡 정보와 재생·멈춤·이전·다음·이동만 된다. 플레이리스트·좋아요·셔플·음량은 YouTube Music 앱에서 한다
const { EventEmitter } = require('node:events');

const NO = '!YouTube Music에서는 쓸 수 없어요';

class YtMusicPlayer extends EventEmitter {
  // deps: bridge(Windows는 Smtc, 리눅스는 YtMpris: 'state'·'thumb' 이벤트, start, stop, send), image(Buffer) → { cover, colors } | null
  constructor(deps = {}) {
    super();
    this.bridge = deps.bridge || null;
    this.image = deps.image || (() => null);
    this.sess = null; this.art = null; this.pin = null;
    this.s = { track: null, playing: false, progressMs: 0, at: Date.now() };
  }
  start() {
    if (!this.bridge) return;
    this.bridge.on('state', (s) => this.feed(s));
    this.bridge.on('thumb', (t) => this.thumb(t));
    this.bridge.start();
  }
  stop() { this.bridge?.stop(); }
  get present() { return !!this.s.track; }
  get playing() { return this.present && this.s.playing; }

  position() { const s = this.s, d = s.track?.durationMs || Infinity; return s.track ? Math.max(0, Math.min(d, s.progressMs + (s.playing ? Date.now() - s.at : 0))) : 0; }
  state() {
    const s = this.s;
    return { source: 'ytmusic', status: 'ready', demo: false, track: s.track, playing: s.playing, progressMs: this.position(), at: Date.now(),
      shuffle: false, smart: false, repeat: 'off', volume: 0, muted: false, liked: false, context: { listId: null }, can: { next: !!this.sess?.next, prev: !!this.sess?.prev, seek: !!(this.sess?.seek && s.track?.durationMs) } };
  }
  // 운영체제가 알려 준 상태. 앱이 꺼졌거나 아직 곡이 없으면 null
  feed(sess) {
    const now = Date.now(), was = this.s.track;
    this.sess = sess && sess.title ? sess : null;
    if (!this.sess) { this.art = null; this.pin = null; Object.assign(this.s, { track: null, playing: false, progressMs: 0, at: now }); if (was) this.emit('state', this.state()); return; }
    const playing = sess.status === 'Playing', fresh = sess.at > 0 && sess.at <= now + 5000 && now - sess.at < 6 * 3600000; // 위치를 잰 때를 알려 주지 않는 앱도 있다
    const id = `ytm:${sess.title}\n${sess.artist}`, same = was?.id === id;
    const next = {
      // 커버는 곡 제목보다 늦게 온다. 새 커버가 올 때까지는 보이던 것을 둔다(같은 앨범이면 그대로 맞다)
      track: { id, title: sess.title, artist: sess.artist || '', durationMs: sess.end > 0 ? sess.end : 0, cover: this.art?.cover || null, colors: this.art?.colors || null, explicit: false },
      playing, progressMs: Math.max(0, sess.pos + (playing && fresh ? now - sess.at : 0)), at: now
    };
    // 방금 누른 것은 운영체제가 아직 옛 상태를 알려 줘도 되돌리지 않는다
    const p = this.pin;
    if (p && now < p.until && same) {
      if (p.playing !== undefined) { if (p.playing === playing) delete p.playing; else next.playing = p.playing; }
      if (p.progressMs !== undefined) { if (Math.abs(next.progressMs - (p.progressMs + (next.playing ? now - p.at : 0))) < 2000) delete p.progressMs; else Object.assign(next, { progressMs: p.progressMs + (next.playing ? now - p.at : 0) }); }
    } else this.pin = null;
    Object.assign(this.s, next);
    this.emit('state', this.state());
  }
  thumb({ b64 }) {
    let art = null;
    try { art = b64 ? this.image(Buffer.from(b64, 'base64')) : null; } catch (e) { console.error('YouTube Music 커버', e.message); }
    this.art = art;
    if (!this.s.track) return;
    this.s.track = { ...this.s.track, cover: art?.cover || null, colors: art?.colors || null };
    this.emit('state', this.state());
  }
  // 화면을 먼저 바꾸고 명령을 보낸다
  act(cmd, arg, patch) {
    if (!this.present) throw new Error('!YouTube Music 앱에서 곡을 틀어 주세요');
    this.bridge.send(cmd, arg);
    if (!patch) return;
    this.pin = { ...patch, at: Date.now(), until: Date.now() + 2500 };
    Object.assign(this.s, { progressMs: this.position(), at: Date.now() }, patch);
    this.emit('state', this.state());
  }

  // ---- 조작 ----
  toggle() { const on = !this.s.playing; this.act(on ? 'play' : 'pause', null, { playing: on }); }
  pause() { if (this.playing) this.act('pause', null, { playing: false }); }
  next() { this.act('next'); }
  prev() { this.act('prev'); }
  seek(ms) { const v = Math.max(0, Math.round(ms)); this.act('seek', v, { progressMs: v }); }
  shuffle() { throw new Error(NO); }
  repeat() { throw new Error(NO); }
  volume() { throw new Error(NO); }
  mute() { throw new Error(NO); }
  like() { throw new Error(NO); }
}
module.exports = { YtMusicPlayer };
