// YouTube Music과 잇는 두 길을 하나로 묶는다: Chrome 확장(ytlink.js)과 운영체제가 알려 주는 재생 상태(리눅스 ytmpris.js, Windows smtc.js).
// 확장이 붙어 있으면 확장을 쓰고, 없거나 끊기면 기존 길로 돌아간다. 목록과 대기열은 확장에만 있다
const { EventEmitter } = require('node:events');

// 운영체제가 알려 주는 것 가운데 Chrome 계열 브라우저의 것. 확장이 도는 브라우저라면 볼 필요가 없다
const BROWSER = /\.instance\d+$|_crx_|music\.youtube\.com/i;

class YtBridge extends EventEmitter {
  // hold(시험용): 확장이 멈췄다고 할 때 운영체제 쪽으로 옮겨 가기까지 기다리는 ms
  constructor({ link, fallback, hold = 1500 }) {
    super();
    Object.assign(this, { link, fallback, hold, since: 0, timer: 0, sess: { link: null, back: null }, art: { link: null, back: null }, cur: 'back' });
    for (const [k, b] of [['link', link], ['back', fallback]]) {
      b?.on('state', (s) => { this.sess[k] = s; this.choose(k); });
      b?.on('thumb', (t) => { this.art[k] = t; if (this.cur === k) this.emit('thumb', t); });
    }
    if (fallback) fallback.hide = (app) => this.hidden(app);
    link.on('link', () => { this.choose(); this.emit('link'); fallback?.changed?.(); });
    link.on('queue', () => { if (this.cur === 'link') this.emit('queue'); });
  }
  start() { this.link.start(); this.fallback?.start(); }
  stop() { clearTimeout(this.timer); this.link.stop(); this.fallback?.stop(); }
  setAnyChrome(on) { this.fallback?.setAnyChrome?.(on); }
  // 확장의 상태: ok(붙음), old(버전이 다름), none
  get status() { return this.link.status; }
  get stale() { return this.link.stale || ''; }
  // 지금 보여 주는 곡이 확장에서 온 것일 때만 목록을 쓸 수 있다
  get lists() { return this.cur === 'link' && this.link.status === 'ok' ? this.link : null; }

  async account() { return this.link.status === 'ok' ? this.link.request('account') : null; }

  show() { return this.link.request('show'); }

  // 확장이 이미 알려 주는 브라우저의 것인지. 확장이 없는 다른 브라우저나 프로필에서 튼 것은 보여 준다
  hidden(app, title) {
    if (this.link.status !== 'ok' || !BROWSER.test(app || '')) return false;
    if (title && title === this.sess.link?.title) return true;
    const pid = /\.instance(\d+)$/.exec(app)?.[1], pids = this.link.pids || [];
    return !!pid && (!pids.length || pids.includes(Number(pid))); // Windows는 프로세스 번호를 몰라 제목으로만 가린다
  }
  choose(from) {
    const ok = this.link.status === 'ok', l = this.sess.link, b = this.hidden(this.sess.back?.app, this.sess.back?.title) ? null : this.sess.back;
    let to = !ok ? 'back' : l?.status === 'Playing' ? 'link' : b?.status === 'Playing' ? 'back' : l || !b ? 'link' : 'back';
    // Windows에 설치한 앱은 제목으로만 가리는데, 곡이 넘어가는 순간에는 확장이 새 곡을 '아직 멈춤'으로, 운영체제가 앞 곡을 '재생 중'으로 알려 다른 곳에서 튼 것처럼 보인다. 조금 기다려 보고 옮겨 간다
    clearTimeout(this.timer); this.timer = 0;
    if (to === 'back' && this.cur === 'link' && ok && l && BROWSER.test(b.app || '') && !/\.instance\d+$/.test(b.app)) {
      const left = (this.since ||= Date.now()) + this.hold - Date.now();
      if (left > 0) { to = 'link'; this.timer = setTimeout(() => this.choose(), left); }
    } else this.since = 0;
    const moved = to !== this.cur, s = to === 'link' ? l : b;
    this.cur = to;
    if (moved || from === to || s !== this.shown) { this.shown = s; this.emit('state', s); }
    if (moved && s) this.emit('thumb', this.art[to] || { b64: '' });
  }
  send(cmd, arg) {
    const b = this.cur === 'link' ? this.link : this.fallback;
    if (!b || !this.shown) throw new Error('!YouTube Music이 켜져 있지 않아요');
    b.send(cmd, arg);
  }
}
module.exports = { YtBridge };
