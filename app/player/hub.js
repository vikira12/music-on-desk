// Spotify(Client ID가 없으면 빈 플레이어)와 YouTube Music을 한 플레이어처럼 묶는다. 방금 재생을 시작한 쪽을 화면에 보여 주고 조종한다.
// 둘 다 쉬면 설정에서 고른 기본 앱을 보여 준다.
// 플레이리스트와 다음 곡은 Chrome 확장이 있으면 보이는 쪽 것을 쓴다. 검색·담기 같은 나머지 명령은 늘 Spotify로 간다
const { EventEmitter } = require('node:events');

const PLAYBACK = ['toggle', 'next', 'prev', 'seek'], SPOTIFY_ONLY = ['shuffle', 'repeat', 'volume', 'mute', 'like'], STARTS = ['playSorted', 'playTrack'], LISTS = ['playlists', 'nextTracks', 'upNext'];
const ofYtm = (id) => typeof id === 'string' && id.startsWith('ytm:'); // YouTube Music의 목록 id

class Hub extends EventEmitter {
  // main: SpotifyPlayer, NoSpotify 또는 MockPlayer, ytm: YtMusicPlayer, commands: 화면에서 부를 수 있는 메서드 이름
  // opts: preferred(기본 앱: 'spotify' 또는 'ytmusic'), open(YouTube Music을 여는 함수)
  constructor(main, ytm, commands, opts = {}) {
    super();
    Object.assign(this, { main, ytm, preferred: opts.preferred, manual: false, was: { main: false, ytm: false }, had: { main: false, ytm: false }, rest: 0, open: opts.open });
    this.cur = this.home;
    for (const c of commands) {
      if (c in this) continue; // source처럼 여기서 직접 하는 명령
      if (PLAYBACK.includes(c)) this[c] = (...a) => this[this.cur][c](...a);
      else if (SPOTIFY_ONLY.includes(c)) this[c] = (...a) => (this.cur === 'ytm' ? this.ytm : this.main)[c](...a); // YouTube Music 쪽은 확장이 있을 때 셔플·반복·음량만 되고, 나머지는 '쓸 수 없어요'라고 알려 준다
      else if (LISTS.includes(c)) this[c] = (...a) => (this.listsFrom === 'ytmusic' ? this.ytm : this.main)[c](...a);
      else if (c === 'playlistTracks') this[c] = (id, ...a) => (ofYtm(id) ? this.ytm : this.main)[c](id, ...a);
      else if (c === 'playList') this[c] = (id, ...a) => { ofYtm(id) ? this.toYtm() : this.toSpotify(); return (ofYtm(id) ? this.ytm : this.main)[c](id, ...a); };
      else if (STARTS.includes(c)) this[c] = (...a) => { this.toSpotify(); return this.main[c](...a); };
      else this[c] = (...a) => this.main[c](...a);
    }
    main.on('state', () => this.changed());
    ytm.on('state', () => this.changed());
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
    try { this.ytm.pause(); } catch (e) { console.error('YouTube Music 멈춤', e.message); }
    if (this.cur !== 'main') this.source('spotify');
  }
  // 반대로 YouTube Music 곡을 틀면 Spotify를 멈춘다
  toYtm() {
    if (this.mainOn(this.main.state())) Promise.resolve().then(() => this.main.toggle()).catch((e) => console.error('Spotify 멈춤', e.message));
    if (this.cur !== 'ytm') this.source('ytmusic');
  }
}
module.exports = { Hub };
