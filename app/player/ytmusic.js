// YouTube Music 리모컨. YouTube Music에는 재생을 조종하는 공식 API가 없어, YouTube Music을 튼 앱이나 브라우저가 운영체제에 알려 주는 재생 상태를 받아 쓴다.
// 그래서 곡 정보와 재생·멈춤·이전·다음·이동만 된다. Chrome 확장(extension/)이 붙어 있으면 다음 곡과 플레이리스트도 보고 틀고 셔플·반복·음량도 바꾼다. 좋아요는 YouTube Music 앱에서 한다
const { EventEmitter } = require('node:events');
const { track, list, account, LOGIN } = require('./ytlink');

const NO = '!YouTube Music에서는 쓸 수 없어요', BROKEN = '!YouTube Music이 바뀌어 목록을 읽지 못해요', MOVED = '!목록이 바뀌었어요. 다시 눌러 주세요';
// 목록 id에는 앞에 이것을 붙인다. 화면을 바꾸는 사이 늦게 누른 것도 id만 보고 제 서비스로 보낸다
const PRE = 'ytm:', QUEUE = PRE + 'queue', KEEP = 120000, RETRY = [3000, 10000, 30000];
const MODES = { shuffle: false, repeat: 'off', volume: 0, muted: false }; // 확장이 있을 때만 아는 것

class YtMusicPlayer extends EventEmitter {
  // deps: bridge(YtBridge. 그 밑의 Smtc·YtMpris·YtLink도 쓰는 법이 같다: 'state'·'thumb' 이벤트, start, stop, send), image(Buffer) → { cover, colors } | null
  constructor(deps = {}) {
    super();
    this.bridge = deps.bridge || null;
    this.image = deps.image || (() => null);
    this.retry = deps.retry || RETRY; this.tried = 0; this.good = null; // 플레이리스트를 못 받았을 때: 다시 부를 때까지의 ms들, 부른 횟수, 마지막으로 잘 받은 것
    this.sess = null; this.art = null; this.pin = null; this.rev = 0; this.failed = ''; this.account = null; this.cache = new Map(); // failed: 플레이리스트를 못 받은 까닭('broken' 페이지가 바뀜, 'silent' 대답 없음, 'login' 로그인 안 함), cache: 받아 둔 플레이리스트와 곡
    this.s = { track: null, playing: false, ...MODES, progressMs: 0, at: Date.now() };
  }
  start() {
    if (!this.bridge) return;
    this.bridge.on('state', (s) => this.feed(s));
    this.bridge.on('thumb', (t) => this.thumb(t));
    this.bridge.on('queue', () => { this.rev++; if (this.present) this.emit('state', this.state()); });
    this.bridge.on('link', () => { this.cache.clear(); this.failed = ''; this.good = null; this.settle(); this.rev++; this.whoami(); this.emit('state', this.state()); });
    this.bridge.start();
  }
  stop() { this.stopped = true; this.settle(); this.bridge?.stop(); }
  show() { return this.bridge.show(); } // 열려 있는 YouTube Music 탭을 앞으로 가져온다
  // 설정 화면에 보여 줄 계정. 확장이 붙을 때마다 다시 묻는다
  async whoami() {
    if (this.link !== 'ok') { this.account = null; return; }
    const n = this.asked = (this.asked || 0) + 1, a = account(await this.bridge.account().catch(() => null));
    if (n !== this.asked || this.link !== 'ok') return;
    this.account = a; this.emit('state', this.state());
  }
  get present() { return !!this.s.track; }
  get playing() { return this.present && this.s.playing; }

  position() { const s = this.s, d = s.track?.durationMs || Infinity; return s.track ? Math.max(0, Math.min(d, s.progressMs + (s.playing ? Date.now() - s.at : 0))) : 0; }
  state() {
    const s = this.s, l = this.lists;
    return { source: 'ytmusic', status: 'ready', demo: false, track: s.track, playing: s.playing, progressMs: this.position(), at: Date.now(),
      shuffle: s.shuffle, smart: false, repeat: s.repeat, volume: s.volume, muted: s.muted, liked: false, context: { listId: l?.items.length ? QUEUE : null }, queueAt: l ? l.index : -1, trackSet: l?.items[l.index]?.set || null, link: this.link, account: this.account, queueRev: this.rev, listsFailed: this.failed === 'broken' ? '' : this.failed, can: { lists: !!l?.can.lists && this.failed !== 'broken', queue: !!l?.can.queue, shuffle: !!l?.can.shuffle, repeat: !!l?.can.repeat, volume: !!l?.can.volume, next: !!this.sess?.next, prev: !!this.sess?.prev, seek: !!(this.sess?.seek && s.track?.durationMs) } };
  }
  // 운영체제가 알려 준 상태. 앱이 꺼졌거나 아직 곡이 없으면 null
  feed(sess) {
    const now = Date.now(), was = this.s.track;
    this.sess = sess && sess.title ? sess : null;
    if (!this.sess) { this.art = null; this.pin = null; Object.assign(this.s, { track: null, playing: false, ...MODES, progressMs: 0, at: now }); if (was) this.emit('state', this.state()); return; }
    const playing = sess.status === 'Playing', fresh = sess.at > 0 && sess.at <= now + 5000 && now - sess.at < 6 * 3600000; // 위치를 잰 때를 알려 주지 않는 앱도 있다
    const id = sess.id || `ytm:${sess.title}\n${sess.artist}`, // 확장은 곡 id를 알려 준다. 목록의 곡과 맞춰 볼 수 있다
      same = was?.id === id;
    const next = {
      // 커버는 곡 제목보다 늦게 온다. 새 커버가 올 때까지는 보이던 것을 둔다(같은 앨범이면 그대로 맞다)
      track: { id, title: sess.title, artist: sess.artist || '', durationMs: sess.end > 0 ? sess.end : 0, cover: this.art?.cover || null, colors: this.art?.colors || null, explicit: false },
      playing, shuffle: !!sess.shuffle, repeat: sess.repeat || 'off', volume: sess.volume || 0, muted: !!sess.muted, progressMs: Math.max(0, sess.pos + (playing && fresh ? now - sess.at : 0)), at: now
    };
    // 방금 누른 것은 운영체제가 아직 옛 상태를 알려 줘도 되돌리지 않는다
    const p = this.pin;
    if (p && now < p.until && same) {
      for (const k of ['playing', 'shuffle', 'repeat', 'volume', 'muted']) if (p[k] !== undefined) { if (p[k] === next[k]) delete p[k]; else next[k] = p[k]; }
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
    const old = this.pin && Date.now() < this.pin.until ? this.pin : {}; // 아직 확인되지 않은 앞의 것도 이어서 지킨다
    this.pin = { ...old, ...(old.progressMs !== undefined && { progressMs: this.position() }), ...patch, at: Date.now(), until: Date.now() + 2500 };
    Object.assign(this.s, { progressMs: this.position(), at: Date.now() }, patch);
    this.emit('state', this.state());
  }

  // ---- 목록 (확장이 있을 때만) ----
  get lists() { return this.bridge?.lists || null; }
  get link() { return this.bridge?.status || 'none'; } // 확장의 상태: ok, old, none
  // 지금 곡부터 뒤로. '지금 재생목록'은 이미 재생한 곡까지 모두 보여 준다
  upcoming() { const l = this.lists; return l ? l.items.slice(Math.max(0, l.index)) : []; }
  keep(key, fresh, get) { // 잠깐은 받아 둔 것을 쓴다
    const c = this.cache.get(key);
    if (c && !fresh && Date.now() - c.at < KEEP) return c.p;
    const p = get(); this.cache.set(key, { at: Date.now(), p });
    p.catch(() => { if (this.cache.get(key)?.p === p) this.cache.delete(key); });
    return p;
  }
  setFailed(why) { if (this.failed !== why) { this.failed = why; this.emit('state', this.state()); } }
  settle() { clearTimeout(this.soon); this.soon = 0; this.tried = 0; }
  // 잠깐 못 받은 것일 수 있어 뒤에서 몇 번 더 불러 본다. 되면 failed가 지워지고 화면이 다시 가져간다
  again() {
    if (this.soon || this.stopped || this.tried >= this.retry.length) return;
    this.soon = setTimeout(() => { this.soon = 0; if (this.lists) this.playlists(null, true).catch(() => {}); }, this.retry[this.tried++]);
  }
  async playlists(_trackId, fresh) {
    const l = this.lists, all = l ? l.items : [], queue = all.length ? [{ id: QUEUE, name: '지금 재생목록', count: all.length, cover: (all[l.index] || all[0]).cover, own: false, pinned: true }] : [];
    if (!l?.can.lists) { if (queue.length) return queue; throw new Error(BROKEN); }
    const show = (mine) => [...queue, ...mine.map(({ liked, ...x }) => ({ ...x, id: PRE + x.id, own: false, pinned: liked }))];
    try {
      const mine = await this.keep('lists', fresh, async () => { const r = await l.request('lists'); if (!Array.isArray(r)) throw new Error(BROKEN); return r.map(list).filter(Boolean); });
      this.good = mine; this.settle(); this.setFailed('');
      return show(mine);
    } catch (e) {
      if (e.message !== LOGIN) this.again();
      if (this.good && e.message !== LOGIN) return show(this.good); // 전에 받은 것이 있으면 그것을 보여 준다
      this.setFailed(e.message === BROKEN ? 'broken' : e.message === LOGIN ? 'login' : 'silent');
      if (!queue.length) throw e;
      return queue; // 플레이리스트가 안 돼도 다음 곡은 보여 준다
    }
  }
  async playlistTracks(id) {
    if (id === QUEUE) return this.lists?.items || [];
    const l = this.lists;
    if (!l) throw new Error('!YouTube Music이 응답하지 않아요');
    return this.keep(id, false, async () => { const r = await l.request('listTracks', { listId: id.slice(PRE.length) }); if (!Array.isArray(r)) throw new Error(BROKEN); return r.map(track).filter(Boolean); });
  }
  async nextTracks() { return this.upcoming().slice(1); }
  async upNext() { return (await this.nextTracks()).map((t) => t.id); }
  // index: 화면에 보인 순서의 번호, trackId: 그 자리의 곡, setId: 플레이리스트 안의 자리(같은 곡이 두 번 있을 때)
  async playList(id, index = 0, _posMs, trackId, setId) {
    const l = this.lists;
    if (!l) throw new Error('!YouTube Music이 응답하지 않아요');
    if (id !== QUEUE) {
      const want = trackId ? { id: trackId, set: setId } : (await this.playlistTracks(id)).slice(index).find((t) => !t.off);
      if (!want) throw new Error('!재생할 수 있는 곡이 없어요');
      return l.request('playList', { listId: id.slice(PRE.length), trackId: want.id, ...(want.set && { setId: want.set }) });
    }
    const same = l.items.map((t, i) => [t, i]).filter(([t]) => t.id === trackId).sort((a, b) => Math.abs(a[1] - index) - Math.abs(b[1] - index))[0];
    if (!same || (await l.request('playQueue', { index: same[0].at, trackId }))?.ok === false) throw new Error(MOVED);
  }

  // ---- 조작 ----
  toggle() { const on = !this.s.playing; this.act(on ? 'play' : 'pause', null, { playing: on }); }
  pause() { if (this.playing) this.act('pause', null, { playing: false }); }
  next() { this.act('next'); }
  prev() { this.act('prev'); }
  seek(ms) { const v = Math.max(0, Math.round(ms)); this.act('seek', v, { progressMs: v }); }
  shuffle(on) { if (!this.lists?.can.shuffle) throw new Error(NO); this.act('shuffle', !!on, { shuffle: !!on }); }
  repeat(mode) { if (!this.lists?.can.repeat) throw new Error(NO); this.act('repeat', mode, { repeat: mode }); }
  // 0으로 내리면 YouTube Music은 음소거로 바꾸고 전의 음량을 기억한다
  volume(v) { if (!this.lists?.can.volume) throw new Error(NO); const n = Math.max(0, Math.min(100, Math.round(v))); this.act('volume', n, n ? { volume: n, muted: false } : { muted: true }); }
  mute(on) { if (!this.lists?.can.volume) throw new Error(NO); this.act('mute', !!on, { muted: !!on }); }
  like() { throw new Error(NO); }
}
module.exports = { YtMusicPlayer };
