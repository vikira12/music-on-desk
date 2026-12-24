// 가짜 플레이어. GYEOTNUN_DEMO=1로 켰을 때(자동 점검, 화면 구경) 화면을 움직이게 하는 용도.
// Spotify 플레이어도 같은 메서드와 'state' 이벤트를 제공하면 그대로 교체할 수 있다.
const { EventEmitter } = require('node:events');

const RAW = [
  ['work', '작업할 때', 'c3', [['물결 소리', '윤슬', '4:05', 'c3'], ['Glass Hours', 'Nora Vale', '3:18', 'c6'], ['밤 산책', '하늘정원', '3:42', 'c1'], ['느린 오후', '소란한 정원', '2:56', 'c4'], ['Paper Lanterns', 'The Midnight Orchestra', '4:21', 'c7', 1], ['오후의 서랍', '바다새', '3:05', 'c5'], ['Low Tide', 'Nora Vale', '3:50', 'c3'], ['창가의 고양이', '윤슬', '2:44', 'c2']]],
  ['drive', '새벽 드라이브', 'c1', [['Summer Static', 'The Midnight Orchestra', '3:31', 'c7', 1], ['가로등 아래', '하늘정원', '3:12', 'c1'], ['Night Bus', 'Nora Vale', '4:40', 'c6'], ['고속도로 끝에서', '바다새', '3:58', 'c4'], ['Neon Rain', 'The Midnight Orchestra', '3:27', 'c5'], ['새벽 세 시', '소란한 정원', '2:49', 'c2']]],
  ['rain', '비 오는 날', 'c6', [['비의 노래', '윤슬', '3:33', 'c6'], ['Umbrella Days', 'Nora Vale', '3:01', 'c3'], ['젖은 운동화', '하늘정원', '2:58', 'c4'], ['Grey Window', 'The Midnight Orchestra', '4:12', 'c1'], ['빗소리 일기', '바다새', '3:44', 'c5']]],
  ['summer', '2026 여름', 'c2', [['여름밤의 꿈', '하늘정원', '3:26', 'c1'], ['여름 안에서 (Remastered)', '바다새', '4:02', 'c4'], ['늦여름', '윤슬', '3:39', 'c3'], ['우리가 처음 만났던 그 여름날의 바닷가에서 (Live Version)', 'The Midnight Orchestra', '5:08', 'c2', 1], ['Late Summer Drive', 'Nora Vale', '3:15', 'c7']]]
];
const ms = (t) => t.split(':').reduce((m, v) => m * 60 + Number(v), 0) * 1000;
const toTrack = ([title, artist, len, cover, explicit]) =>
  ({ id: `${title}|${artist}`, title, artist, durationMs: ms(len), cover, explicit: !!explicit });

const LIKED = 'liked';

class MockPlayer extends EventEmitter {
  constructor() {
    super();
    this.demo = true;
    this.lists = RAW.map(([id, name, cover, songs]) => ({ id, name, cover, tracks: songs.map((s, i) => ({ ...toTrack(s), addedAt: i + 1 })) })); // 뒤에 있을수록 나중에 담은 곡
    this.tracks = new Map(this.lists.flatMap((l) => l.tracks).map((t) => [t.id, t]));
    const pick = (...ids) => ids.map((id) => this.tracks.get(id));
    this.lists.unshift({ id: LIKED, name: '좋아요 표시한 곡', cover: 'c5', tracks: pick('Summer Static|The Midnight Orchestra', '늦여름|윤슬', 'Glass Hours|Nora Vale', '비의 노래|윤슬') });
    this.history = pick('Glass Hours|Nora Vale', '물결 소리|윤슬');
    this.s = {
      status: 'ready', playing: true, progressMs: 84000, at: Date.now(),
      shuffle: false, smart: false, repeat: 'all', volume: 64, muted: false, user: { name: '하늘' }
    };
    this.queue = { listId: 'work', tracks: this.list('work').tracks.slice(), index: 2 };
    this.schedule();
  }

  list(id) {
    const l = this.lists.find((x) => x.id === id);
    if (!l) throw new Error('플레이리스트를 찾을 수 없어요');
    return l;
  }
  get track() { return this.queue.tracks[this.queue.index]; }
  position() {
    const { playing, progressMs, at } = this.s;
    return Math.min(this.track.durationMs, progressMs + (playing ? Date.now() - at : 0));
  }
  state() {
    const track = this.track;
    return {
      ...this.s, demo: true, track, progressMs: this.position(), at: Date.now(),
      liked: this.list(LIKED).tracks.some((t) => t.id === track.id),
      context: { listId: this.queue.listId || this.queue.from || null, index: this.queue.index }
    };
  }
  set(patch) {
    Object.assign(this.s, { progressMs: this.position(), at: Date.now() }, patch);
    this.schedule();
    this.emit('state', this.state());
  }
  schedule() {
    clearTimeout(this.timer);
    if (this.s.playing && this.s.status === 'ready') {
      this.timer = setTimeout(() => this.ended(), this.track.durationMs - this.position() + 30);
    }
  }
  ended() {
    if (this.s.repeat === 'one') return this.seek(0);
    const last = this.queue.index === this.queue.tracks.length - 1;
    if (last && this.s.repeat === 'off' && !this.s.shuffle) return this.set({ playing: false, progressMs: 0 });
    this.go(1);
  }
  go(dir) {
    const n = this.queue.tracks.length;
    this.remember();
    let i = (this.queue.index + dir + n) % n;
    if (this.s.shuffle && dir > 0 && n > 1) do { i = Math.floor(Math.random() * n); } while (i === this.queue.index);
    this.queue.index = i;
    this.set({ progressMs: 0 });
  }
  remember() {
    const t = this.track;
    this.history = [t, ...this.history.filter((x) => x.id !== t.id)].slice(0, 10);
  }

  // ---- 조작 ----
  toggle() { this.set({ playing: !this.s.playing }); }
  next() { this.go(1); }
  prev() { this.position() > 3000 ? this.seek(0) : this.go(-1); }
  seek(progressMs) { this.set({ progressMs: Math.max(0, Math.min(this.track.durationMs, progressMs)) }); }
  shuffle(on) { this.set({ shuffle: !!on, smart: false }); }
  repeat(mode) { this.set({ repeat: mode }); }
  volume(v) { this.set({ volume: Math.max(0, Math.min(100, Math.round(v))), muted: false }); }
  mute(on) { this.set({ muted: !!on }); }
  playSorted(listId, ids, _posMs) {
    const all = this.list(listId).tracks, tracks = (Array.isArray(ids) ? ids : []).map((id) => all.find((t) => t.id === id)).filter(Boolean);
    if (!tracks.length) return;
    this.remember();
    this.queue = { listId: null, from: listId, tracks, index: 0 }; // 곡만 따로 넘겨 튼 것이라 플레이리스트와는 이어지지 않는다
    this.set({ progressMs: 0, playing: true });
  }
  playList(listId, index = 0, _posMs) {
    const tracks = this.list(listId).tracks.slice();
    if (!tracks[index]) return;
    this.remember();
    this.queue = { listId, tracks, index };
    this.set({ progressMs: 0, playing: true });
  }
  playTrack(id) {
    const t = this.tracks.get(id);
    if (!t) return;
    this.remember();
    this.queue = { listId: null, tracks: [t], index: 0 };
    this.set({ progressMs: 0, playing: true });
  }
  like(id, on) { on ? this.add(LIKED, id) : this.remove(LIKED, id); }
  add(listId, id, at) {
    const l = this.list(listId), t = this.tracks.get(id);
    if (t && !l.tracks.some((x) => x.id === id)) l.tracks.splice(at ?? (listId === LIKED ? 0 : l.tracks.length), 0, { ...t, addedAt: Date.now() });
    this.set({});
  }
  remove(listId, id) {
    const l = this.list(listId);
    l.tracks = l.tracks.filter((x) => x.id !== id);
    this.set({});
  }
  createPlaylist(name) {
    const l = { id: 'new-' + Date.now(), name, cover: 'c' + (1 + this.lists.length % 7), tracks: [] };
    this.lists.splice(1, 0, l);
    return { id: l.id, name };
  }

  createWith(name, ids) {
    const l = this.createPlaylist(name);
    this.list(l.id).tracks = ids.map((id) => this.tracks.get(id)).filter(Boolean);
    return { ...l, count: this.list(l.id).tracks.length };
  }

  updateWith(id, name, ids) {
    const l = this.list(id), before = l.tracks.length;
    l.name = name;
    for (const x of ids) this.add(id, x);
    return { id, name, count: l.tracks.length - before };
  }
  deletePlaylist(id) { const i = this.lists.findIndex((l) => l.id === id); this.deleted = { i, l: this.lists.splice(i, 1)[0] }; }
  restorePlaylist() { this.lists.splice(this.deleted.i, 0, this.deleted.l); }

  // ---- 조회 ----
  playlists(trackId) {
    return this.lists.map((l) => ({ id: l.id, name: l.name, cover: l.cover, count: l.tracks.length, liked: l.id === LIKED, has: l.tracks.some((t) => t.id === trackId) }));
  }
  playlistTracks(id) { return this.list(id).tracks; }
  nextTracks() { const q = this.queue, rest = q.tracks.filter((_, i) => i !== q.index); return this.s.shuffle ? rest.reverse() : [...q.tracks.slice(q.index + 1), ...q.tracks.slice(0, q.index)]; }
  upNext() { return this.nextTracks().map((t) => t.id); }
  recent() { return this.history.slice(0, 4); }
  async search(q) {
    await new Promise((r) => setTimeout(r, 250)); // 실제 검색처럼 잠깐 기다림
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return [...this.tracks.values()].filter((t) => { const s = `${t.title} ${t.artist}`.toLowerCase(); return words.every((w) => s.includes(w)); });
  }

  // ---- 연결 상태 ----
  login() { this.set({ status: 'ready' }); }
  logout() { this.set({ status: 'login', playing: false }); }
  retry() { this.set({ status: 'ready' }); }
  openTrack() { throw new Error('!Spotify를 연결하면 열 수 있어요'); }
  openApp() { this.set({ status: 'ready' }); }
  simulate(status) { this.set({ status }); }
}

// 화면에서 부를 수 있는 메서드
MockPlayer.COMMANDS = ['toggle', 'next', 'prev', 'seek', 'shuffle', 'repeat', 'volume', 'mute', 'playList', 'playSorted', 'playTrack', 'nextTracks', 'like', 'add', 'remove',
  'createPlaylist', 'createWith', 'updateWith', 'deletePlaylist', 'restorePlaylist', 'playlists', 'playlistTracks', 'upNext', 'recent', 'search', 'login', 'logout', 'retry', 'openApp', 'openTrack'];
module.exports = { MockPlayer };
