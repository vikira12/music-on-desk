// Spotify(Client ID가 없으면 빈 플레이어)와 YouTube Music을 한 플레이어처럼 묶는다. 방금 재생을 시작한 쪽을 화면에 보여 주고 조종한다.
// YouTube Music은 재생·멈춤·이전·다음·이동만 되므로, 플레이리스트·검색 같은 나머지 명령은 늘 Spotify로 간다
const { EventEmitter } = require('node:events');

const PLAYBACK = ['toggle', 'next', 'prev', 'seek'], SPOTIFY_ONLY = ['shuffle', 'repeat', 'volume', 'mute', 'like'], STARTS = ['playList', 'playSorted', 'playTrack'];

class Hub extends EventEmitter {
  // main: SpotifyPlayer, NoSpotify 또는 MockPlayer, ytm: YtMusicPlayer, commands: 화면에서 부를 수 있는 메서드 이름
  constructor(main, ytm, commands) {
    super();
    Object.assign(this, { main, ytm, cur: 'main', manual: false, was: { main: false, ytm: false } });
    for (const c of commands) {
      if (c in this) continue; // source처럼 여기서 직접 하는 명령
      if (PLAYBACK.includes(c)) this[c] = (...a) => this[this.cur][c](...a);
      else if (SPOTIFY_ONLY.includes(c)) this[c] = (...a) => (this.cur === 'ytm' ? this.ytm : this.main)[c](...a); // YouTube Music 쪽은 '쓸 수 없어요'라고 알려 준다
      else if (STARTS.includes(c)) this[c] = (...a) => { this.toSpotify(); return this.main[c](...a); };
      else this[c] = (...a) => this.main[c](...a);
    }
    main.on('state', () => this.changed());
    ytm.on('state', () => this.changed());
  }
  get demo() { return this.main.demo; }
  get visible() { return this.main.visible; }
  set visible(v) { this.main.visible = v; }
  start() { this.main.start?.(); this.ytm.start(); }
  stop() { this.main.stop?.(); this.ytm.stop(); }
  poll(...a) { this.main.poll?.(...a); }
  sleep(on) { this.main.sleep?.(on); }
  simulate(s) { this.main.simulate(s); }

  // 재생 중인지. 가짜 플레이어는 늘 재생 중이라 치지 않는다
  mainOn(m) { return !this.main.demo && m.status === 'ready' && !!m.playing; }
  changed() {
    const m = this.main.state(), on = { main: this.mainOn(m), ytm: this.ytm.playing };
    const started = { main: on.main && !this.was.main, ytm: on.ytm && !this.was.ytm };
    this.was = on;
    // 방금 재생을 시작한 쪽으로 넘어간다
    if (started.ytm || started.main) { this.cur = started.ytm ? 'ytm' : 'main'; this.manual = false; }
    if (!this.manual) {
      // Spotify가 쉬거나 아직 쓸 수 없는데 YouTube Music이 켜져 있으면 그쪽을, YouTube Music이 멈췄는데 Spotify가 재생 중이면 Spotify를 보여 준다
      if (this.cur === 'main' && !on.main && this.ytm.present && (on.ytm || this.main.demo || m.status !== 'ready')) this.cur = 'ytm';
      else if (this.cur === 'ytm' && !on.ytm && on.main) this.cur = 'main';
    }
    if (!this.ytm.present) this.cur = 'main';
    this.emit('state', this.state(m));
  }
  state(m = this.main.state()) {
    const sources = [...(m.status === 'off' ? [] : ['spotify']), ...(this.ytm.present ? ['ytmusic'] : [])]; // 쓸 수 없는 Spotify로는 바꾸는 버튼을 두지 않는다
    if (this.cur !== 'ytm' || !this.ytm.present) return { ...m, source: 'spotify', sources };
    // 설정 화면의 계정 칸은 YouTube Music을 듣는 중에도 Spotify 연결 상태를 보여 준다
    return { ...this.ytm.state(), user: m.user, spotify: { status: m.status, demo: !!m.demo }, sources };
  }
  // 화면에서 조종할 곳을 직접 고른다. 다음에 어느 쪽이든 재생을 시작할 때까지 유지된다
  source(name) {
    const to = name === 'ytmusic' ? 'ytm' : 'main';
    if (to === 'ytm' && !this.ytm.present) throw new Error('!YouTube Music 앱에서 곡을 틀어 주세요');
    Object.assign(this, { cur: to, manual: true });
    this.emit('state', this.state());
  }
  // 이 앱에서 Spotify 곡을 틀면 두 곳에서 한꺼번에 소리가 나지 않게 YouTube Music을 멈춘다
  toSpotify() {
    try { this.ytm.pause(); } catch (e) { console.error('YouTube Music 멈춤', e.message); }
    if (this.cur !== 'main') this.source('spotify');
  }
}
module.exports = { Hub };
