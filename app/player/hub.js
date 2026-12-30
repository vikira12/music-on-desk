// Spotify(Client ID가 없으면 빈 플레이어)와 YouTube Music을 한 플레이어처럼 묶는다. 방금 재생을 시작한 쪽을 화면에 보여 주고 조종한다.
// 둘 다 쉬면 설정에서 고른 기본 앱을 보여 준다.
// 플레이리스트와 다음 곡은 Chrome 확장이 있으면 보이는 쪽 것을 쓴다. 검색·담기 같은 나머지 명령은 늘 Spotify로 간다
const { EventEmitter } = require('node:events');

const PLAYBACK = ['toggle', 'next', 'prev', 'seek'], SPOTIFY_ONLY = ['shuffle', 'repeat', 'volume', 'mute', 'like'], STARTS = ['playSorted', 'playTrack'], LISTS = ['playlists', 'nextTracks', 'upNext'];
const ofYtm = (id) => typeof id === 'string' && id.startsWith('ytm:'); // YouTube Music의 목록 id

class Hub extends EventEmitter {
  // main: SpotifyPlayer, NoSpotify 또는 MockPlayer, ytm: YtMusicPlayer, commands: 화면에서 부를 수 있는 메서드 이름
  // opts: preferred(기본 앱: 'spotify' 또는 'ytmusic'), open(YouTube Music을 여는 함수), begin(시험용: YouTube Music이 재생을 시작하기를 기다리는 ms)
  constructor(main, ytm, commands, opts = {}) {
    super();
    Object.assign(this, { main, ytm, preferred: opts.preferred, manual: false, was: { main: false, ytm: false }, had: { main: false, ytm: false }, rest: 0, open: opts.open, begin: opts.begin || 5000, trying: null, asked: null, given: null }); // trying: 시작하기를 기다리는 곡, asked: 기다리지 않고 틀라고만 한 곡, given: 그만둔 곡
    this.cur = this.home;
    for (const c of commands) {
      if (c in this) continue; // source처럼 여기서 직접 하는 명령
      if (PLAYBACK.includes(c)) this[c] = (...a) => { if (this.cur === 'ytm') this.asked = this.given = null; return this[this.cur][c](...a); };
      else if (SPOTIFY_ONLY.includes(c)) this[c] = (...a) => (this.cur === 'ytm' ? this.ytm : this.main)[c](...a); // YouTube Music 쪽은 확장이 있을 때 셔플·반복·음량만 되고, 나머지는 '쓸 수 없어요'라고 알려 준다
      else if (LISTS.includes(c)) this[c] = (...a) => (this.listsFrom === 'ytmusic' ? this.ytm : this.main)[c](...a);
      else if (c === 'playlistTracks') this[c] = (id, ...a) => (ofYtm(id) ? this.ytm : this.main)[c](id, ...a);
      else if (c === 'playList') this[c] = (id, ...a) => { if (ofYtm(id)) return this.startYtm(id, ...a); this.toSpotify(); return this.main[c](id, ...a); };
      else if (STARTS.includes(c)) this[c] = (...a) => { this.toSpotify(); return this.main[c](...a); };
      else this[c] = (...a) => this.main[c](...a);
    }
    main.on('state', () => this.changed());
    ytm.on('state', () => { this.changed(); this.late(); });
    ytm.on('tracks', (x) => this.emit('tracks', x)); // 받는 중인 플레이리스트의 곡
  }
  // 둘 다 쉴 때 보여 줄 곳. Client ID가 없으면 Spotify를 쓸 수 없으므로 YouTube Music
  get home() { return this.preferred === 'ytmusic' || this.main.state().status === 'off' ? 'ytm' : 'main'; }
  get demo() { return this.main.demo; }
  get visible() { return this.main.visible; }
  set visible(v) { this.main.visible = v; }
  start() { this.main.start?.(); this.ytm.start(); }
  stop() { this.main.stop?.(); this.ytm.stop(); }
  poll(...a) { this.main.poll?.(...a); }
  sleep(on) { this.main.sleep?.(on); }
  simulate(s) { this.main.simulate(s); }

  // 목록 화면에 보여 줄 플레이리스트가 어느 쪽 것인지
  get listsFrom() { return this.cur === 'ytm' && this.ytm.present && this.ytm.lists ? 'ytmusic' : 'spotify'; }
  // 재생 중인지. 가짜 플레이어는 늘 재생 중이라 치지 않는다
  mainOn(m) { return !this.main.demo && m.status === 'ready' && !!m.playing; }
  changed() {
    const m = this.main.state(), on = { main: this.mainOn(m), ytm: this.ytm.playing };
    const started = { main: on.main && !this.was.main, ytm: on.ytm && !this.was.ytm };
    const has = { main: !this.main.demo && !!m.track, ytm: this.ytm.present };
    // 곡이 넘어갈 때 잠깐 끊기는 것은 다시 튼 것이 아니다. 아이콘으로 골라 둔 쪽을 그대로 둔다
    if (this.was.ytm && !on.ytm) this.rest = Date.now();
    if (started.ytm && this.manual && this.cur === 'main' && Date.now() - this.rest < 2000) started.ytm = false;
    this.was = on;
    if (this.had[this.cur] && !has[this.cur]) this.manual = false; // 직접 골라 보던 쪽이 꺼졌다
    this.had = has;
    // 방금 재생을 시작한 쪽으로 넘어간다
    if (started.ytm || started.main) { this.cur = started.ytm ? 'ytm' : 'main'; this.manual = false; }
    if (!this.manual) {
      // Spotify가 쉬거나 아직 쓸 수 없는데 YouTube Music이 켜져 있으면 그쪽을, YouTube Music이 멈췄는데 Spotify가 재생 중이면 Spotify를 보여 준다
      if (this.cur === 'main' && !on.main && this.ytm.present && (on.ytm || this.main.demo || m.status !== 'ready')) this.cur = 'ytm';
      else if (this.cur === 'ytm' && !on.ytm && on.main) this.cur = 'main';
      else if (!has[this.cur]) this.cur = this.home; // 잠깐 멈춘 곡은 두고, 곡이 아예 없을 때만 기본 앱으로
    }
    this.emit('state', this.state(m));
  }
  state(m = this.main.state()) {
    const both = { listsFrom: this.listsFrom, sources: ['spotify', 'ytmusic'], ytmOn: this.ytm.present, link: this.ytm.link || 'none', linkStale: this.ytm.bridge?.stale || '', account: this.ytm.account || null };
    if (this.cur !== 'ytm') return { ...m, source: 'spotify', ...both };
    return { ...this.ytm.state(), ...(this.ytm.present ? {} : { status: both.link === 'ok' ? 'ytidle' : 'ytoff', track: null, playing: false }), user: m.user, spotify: { status: m.status, demo: !!m.demo }, ...both };
  }
  // 기본 앱을 바꾼다. 재생 중이면 보던 것을 그대로 둔다
  setPreferred(name) {
    this.preferred = name;
    if (!this.was.main && !this.was.ytm) Object.assign(this, { cur: this.home, manual: false });
    this.emit('state', this.state());
  }
  spotifyLists(...a) { return this.main.playlists(...a); } // 검색·담기 화면은 늘 Spotify 플레이리스트를 쓴다
  // 탭이 이미 열려 있으면 그 탭을 보여 주고, 안 되면 새로 연다
  async openYtm() {
    if (this.ytm.link === 'ok') try { return await this.ytm.show(); } catch (e) { console.error('YouTube Music 탭 보기', e.message); }
    return this.open?.();
  }
  // 화면에서 조종할 곳을 직접 고른다. 다음에 어느 쪽이든 재생을 시작할 때까지 유지된다. 꺼져 있는 YouTube Music도 고를 수 있다(여는 버튼을 보여 준다)
  source(name) {
    Object.assign(this, { cur: name === 'ytmusic' ? 'ytm' : 'main', manual: true });
    this.emit('state', this.state());
  }
  // 이 앱에서 Spotify 곡을 틀면 두 곳에서 한꺼번에 소리가 나지 않게 YouTube Music을 멈춘다
  toSpotify() {
    const late = this.trying || (this.asked && Date.now() < this.asked.until && !(this.ytm.playing && this.ytm.state().track?.id === this.asked.track) ? this.asked : null);
    this.trying = this.asked = null;
    if (late) this.giveUp(late.track); // 틀라고 했지만 아직 시작하지 않은 곡도 그만둔다
    else try { this.ytm.pause(); } catch (e) { console.error('YouTube Music 멈춤', e.message); }
    if (this.cur !== 'main') this.source('spotify');
  }
  // 반대로 YouTube Music 곡을 틀면 Spotify를 멈춘다. 못 틀면 둘 다 조용해지지 않게, 재생이 시작된 것을 보고 나서 멈춘다.
  // 실패하면 YouTube Music을 멈춘다(늦게 시작해 두 소리가 겹치지 않게). Spotify를 듣던 중이 아니면 듣던 곡을 그대로 둔다
  async startYtm(id, index, posMs, trackId, setId) {
    const { cur, manual } = this, me = this.trying = { track: null }, mine = () => this.trying === me;
    const play = () => this.ytm.playList(id, index, posMs, trackId, setId, (track) => { if (mine()) me.track = track; return mine(); });
    this.asked = this.given = null;
    if (cur !== 'ytm') this.source('ytmusic');
    try {
      if (!this.mainOn(this.main.state())) {
        try { await play(); if (mine()) this.asked = { track: me.track, until: Date.now() + this.begin }; } catch (e) { if (mine()) throw e; }
        return;
      }
      const was = { on: this.ytm.playing, id: this.ytm.state().track?.id };
      try {
        await play();
        await this.began(mine, was, me.track);
      } catch (e) {
        if (!mine()) return; // 그새 다른 곡을 틀었다
        this.giveUp(me.track);
        if (cur !== 'ytm' && this.cur === 'ytm') { Object.assign(this, { cur, manual }); this.emit('state', this.state()); }
        throw e;
      }
      if (mine() && this.mainOn(this.main.state())) Promise.resolve().then(() => this.main.toggle()).catch((e) => console.error('Spotify 멈춤', e.message));
    } finally { if (mine()) this.trying = null; }
  }
  // 틀라고 한 곡을 그만둔다. 멈추라고 한 뒤에 늦게 시작될 수 있어 잠시 지켜보다 한 번 더 멈춘다
  giveUp(track) { this.given = track && { track, until: Date.now() + this.begin * 3 }; this.ytm.halt(); }
  late() {
    const g = this.given;
    if (!g || !this.ytm.playing || this.ytm.state().track?.id !== g.track) return;
    this.given = null;
    if (Date.now() < g.until) this.ytm.halt();
  }
  // YouTube Music이 새 곡을 재생하기 시작할 때까지 기다린다. was: 누르기 전의 상태
  began(mine, was, trackId) {
    return new Promise((ok, no) => {
      const end = (f, x) => { clearTimeout(t); this.ytm.off('state', look); f(x); };
      const look = () => { const now = this.ytm.state().track?.id; if (!mine() || (this.ytm.playing && (!was.on || now !== was.id || now === trackId))) end(ok); };
      const t = setTimeout(() => end(no, new Error('!YouTube Music에서 재생하지 못했어요')), this.begin);
      this.ytm.on('state', look); look();
    });
  }
}
module.exports = { Hub };
