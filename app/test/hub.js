// Spotify와 YouTube Music 가운데 어느 쪽을 보여 주고 조종하는지 확인한다
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { Hub } = require('../player/hub');
const { openYtm } = require('../player/ytopen');

const COMMANDS = ['toggle', 'next', 'playList', 'playlists', 'like', 'source', 'openYtm'];
function make(preferred, spotify = {}) {
  const calls = [];
  const main = Object.assign(new EventEmitter(), { demo: false, s: { status: 'ready', playing: false, track: null, user: { name: '하늘' }, ...spotify }, state() { return { ...this.s }; } });
  const ytm = new (class extends EventEmitter { track = null; run = false; get present() { return !!this.track; } link = 'none'; async show() { if (this.stuck) throw new Error('x'); calls.push('show'); } get playing() { return this.present && this.run; } state() { return { source: 'ytmusic', status: 'ready', track: this.track, playing: this.run }; } })();
  for (const c of [...COMMANDS, 'pause']) { main[c] = () => { calls.push('main.' + c); }; ytm[c] = () => { calls.push('ytm.' + c); }; }
  ytm.toggle = () => { if (!ytm.present) throw new Error('!YouTube Music 앱에서 곡을 틀어 주세요'); calls.push('ytm.toggle'); };
  const hub = new Hub(main, ytm, COMMANDS, { preferred, open: () => calls.push('open') });
  const sp = (x) => { Object.assign(main.s, x); main.emit('state'); }, yt = (track, run = false) => { Object.assign(ytm, { track, run }); ytm.emit('state'); };
  return { hub, main, ytm, sp, yt, calls, src: () => hub.state().source };
}
const T = { id: 't', title: '밤 산책' };
const tests = {
  '기본 앱이 YouTube Music이면 둘 다 쉴 때 여는 화면을 보여 준다'() {
    const h = make('ytmusic'); h.sp({});
    const s = h.hub.state();
    assert.deepEqual([s.source, s.status, s.track, s.playing, s.ytmOn, s.sources], ['ytmusic', 'ytoff', null, false, false, ['spotify', 'ytmusic']]);
  },
  '켤 때 Spotify에 멈춘 곡이 있어도 기본 앱을 먼저 보여 준다'() { const h = make('ytmusic', { track: T }); h.sp({}); assert.equal(h.src(), 'ytmusic'); },
  '기본 앱이 Spotify면 Spotify를 보여 준다'() { const h = make('spotify'); h.sp({}); assert.equal(h.src(), 'spotify'); },
  '정하지 않으면 Spotify가 기본이다'() { const h = make(undefined); h.sp({}); assert.equal(h.src(), 'spotify'); },
  'YouTube Music이 꺼져 있어도 아이콘으로 바꿀 수 있고 듣던 곡은 멈추지 않는다'() {
    const h = make('spotify', { track: T, playing: true }); h.sp({});
    h.hub.source('ytmusic');
    assert.deepEqual([h.src(), h.hub.state().status, h.calls], ['ytmusic', 'ytoff', []]);
    h.sp({ progressMs: 1000 }); assert.equal(h.src(), 'ytmusic'); // 재생 중이던 상태가 또 와도 되돌리지 않는다
    h.hub.source('spotify'); assert.equal(h.src(), 'spotify');
  },
  '아이콘으로 바꾼 뒤 다른 쪽이 재생을 시작하면 그쪽으로 넘어간다'() { const h = make('spotify'); h.hub.source('ytmusic'); h.sp({ track: T, playing: true }); assert.equal(h.src(), 'spotify'); },
  'Spotify를 골라 둔 동안 YouTube Music이 곡 사이에서 잠깐 끊겨도 되돌리지 않는다'() {
    const real = Date.now; let now = 1e12; Date.now = () => now;
    try {
      const h = make('spotify', { track: T }); h.yt(T, true); h.hub.source('spotify');
      h.yt(T, false); now += 400; h.yt({ id: 'u', title: '다음 곡' }, true); assert.equal(h.src(), 'spotify', '곡이 넘어간 것');
      h.yt(T, false); now += 5000; h.yt(T, true); assert.equal(h.src(), 'ytmusic', '한참 멈췄다 다시 튼 것');
      h.sp({ playing: true }); h.yt(T, false); now += 400; h.yt(T, true); assert.equal(h.src(), 'ytmusic', '직접 고르지 않았으면 전과 같다');
    } finally { Date.now = real; }
  },
  '잠깐 멈춘 곡은 그대로 보여 준다'() { const h = make('ytmusic'); h.sp({ track: T, playing: true }); h.sp({ playing: false }); assert.equal(h.src(), 'spotify'); },
  '보던 쪽의 곡이 없어지면 기본 앱으로 돌아간다'() {
    const a = make('spotify'); a.yt(T, true); assert.equal(a.src(), 'ytmusic'); a.yt(null); assert.equal(a.src(), 'spotify');
    const b = make('ytmusic'); b.sp({ track: T, playing: true }); b.sp({ track: null, playing: false }); assert.deepEqual([b.src(), b.hub.state().status], ['ytmusic', 'ytoff']);
  },
  '직접 고른 YouTube Music이 꺼져도 기본 앱으로 돌아간다'() { const h = make('spotify', { track: T }); h.yt(T, false); h.hub.source('ytmusic'); h.yt(null); assert.equal(h.src(), 'spotify'); },
  '기본 앱을 바꾸면 쉬고 있을 때는 바로, 재생 중이면 그대로'() {
    const a = make('spotify', { track: T }); a.sp({}); let sent = 0; a.hub.on('state', () => sent++);
    a.hub.setPreferred('ytmusic'); assert.deepEqual([a.src(), sent], ['ytmusic', 1]);
    const b = make('spotify'); b.sp({ track: T, playing: true }); b.hub.setPreferred('ytmusic'); assert.equal(b.src(), 'spotify');
  },
  '가짜 플레이어는 곡이 없는 것으로 친다'() { const h = make('ytmusic', { track: T, playing: true }); h.main.demo = true; h.sp({}); assert.equal(h.hub.state().status, 'ytoff'); },
  '꺼진 YouTube Music에 재생을 누르면 이유를 알려 준다'() { const h = make('ytmusic'); assert.throws(() => h.hub.toggle(), /^Error: !YouTube Music 앱에서 곡을 틀어 주세요$/); },
  'YouTube Music 열기 명령'() { const h = make('ytmusic'); h.hub.openYtm(); assert.deepEqual(h.calls, ['open']); },
  'Spotify Client ID가 없어도 늘 바꿀 수 있고, 처음에는 YouTube Music을 보여 준다'() {
    const h = make('spotify', { status: 'off' }); h.sp({}); assert.deepEqual([h.src(), h.hub.state().status, h.hub.state().sources], ['ytmusic', 'ytoff', ['spotify', 'ytmusic']]);
    h.hub.source('spotify'); h.sp({}); assert.deepEqual([h.src(), h.hub.state().status, h.hub.state().sources.length], ['spotify', 'off', 2]); h.hub.source('ytmusic'); assert.equal(h.src(), 'ytmusic');
    h.hub.source('spotify'); h.yt(T, true); assert.equal(h.src(), 'ytmusic'); h.yt(null); assert.equal(h.src(), 'ytmusic');
  },
  async '탭은 열려 있고 곡이 없으면 꺼졌다고 하지 않고, 누르면 그 탭을 보여 준다'() {
    const h = make('ytmusic'); h.ytm.link = 'ok'; h.yt(null); assert.equal(h.hub.state().status, 'ytidle'); await h.hub.openYtm(); assert.deepEqual(h.calls, ['show']);
    h.calls.length = 0; h.ytm.stuck = true; await h.hub.openYtm(); assert.deepEqual(h.calls, ['open'], '보여 주지 못하면 새로 연다'); h.ytm.link = 'none'; h.yt(null); assert.equal(h.hub.state().status, 'ytoff');
  },
  // ---- 열기 ----
  async '리눅스: 설치한 YouTube Music 앱이 있으면 그것을 연다'() {
    const ran = []; await openYtm({ platform: 'linux', data: '/home/a/.local/share', list: async () => ['firefox.desktop', 'chrome-cinhimbnkkaeohfgghhklpknlkffjgod-Default.desktop'], run: async (...a) => { ran.push(a); }, openExternal: async (u) => { ran.push([u]); } });
    assert.deepEqual(ran, [['gio', ['launch', path.join('/home/a/.local/share', 'applications', 'chrome-cinhimbnkkaeohfgghhklpknlkffjgod-Default.desktop')]]]);
  },
  async '리눅스: 없으면 Chrome, Chrome도 없으면 기본 브라우저'() {
    const ran = [], d = { platform: 'linux', data: '/x', list: async () => { throw new Error('ENOENT'); }, run: async (...a) => { ran.push(a); }, openExternal: async (u) => { ran.push([u]); } };
    await openYtm(d); assert.deepEqual(ran, [['google-chrome', ['https://music.youtube.com/']]]);
    ran.length = 0; await openYtm({ ...d, run: async () => { throw new Error('ENOENT'); } }); assert.deepEqual(ran, [['https://music.youtube.com/']]);
  },
  async 'Mac: 설치한 앱(Chrome, Edge) → Chrome → Edge → 기본 브라우저 순으로 연다'() {
    const U = 'https://music.youtube.com/', A = 'cinhimbnkkaeohfgghhklpknlkffjgod', all = [['-b', 'com.google.Chrome.app.' + A], ['-b', 'com.microsoft.edgemac.app.' + A], ['-b', 'com.google.Chrome', U], ['-b', 'com.microsoft.edgemac', U]];
    for (let have = 0; have <= all.length; have++) {
      const ran = []; await openYtm({ platform: 'darwin', run: async (cmd, args) => { assert.equal(cmd, '/usr/bin/open'); ran.push(args); if (ran.length <= have) throw new Error('없는 앱'); }, openExternal: async (u) => { ran.push(u); } });
      assert.deepEqual(ran, have < all.length ? all.slice(0, have + 1) : [...all, U]);
    }
  },
  async 'Windows: 설치한 YouTube Music 앱의 바로가기가 있으면 그것을 연다'() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mod-lnk-')), sub = path.join(dir, 'Chrome Apps'), lnk = (id) => Buffer.concat([Buffer.from([0x4c, 0, 0]), Buffer.from(' --profile-directory=Default --app-id=' + id, 'utf16le')]);
    try {
      fs.mkdirSync(sub); fs.writeFileSync(path.join(sub, '가 다른 앱.lnk'), lnk('agimnkijcaahngcdmfeangaknmldooml')); fs.writeFileSync(path.join(sub, '이름을 바꾼 앱.lnk'), lnk('cinhimbnkkaeohfgghhklpknlkffjgod')); fs.writeFileSync(path.join(dir, 'cinhi.txt'), lnk('cinhimbnkkaeohfgghhklpknlkffjgod'));
      const ran = [], d = { platform: 'win32', menus: [path.join(dir, '없는 폴더'), dir], openPath: async (p) => { ran.push(path.basename(p)); return ''; }, openExternal: async (u) => { ran.push(u); } };
      await openYtm(d); assert.deepEqual(ran, ['이름을 바꾼 앱.lnk']);
      ran.length = 0; await openYtm({ ...d, openPath: async () => '열 수 없음' }); assert.deepEqual(ran, ['https://music.youtube.com/'], '바로가기가 깨졌으면 브라우저로');
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  },
  async 'Windows: 설치한 앱이 없으면 기본 브라우저로 연다'() { const ran = []; await openYtm({ platform: 'win32', menus: [], run: async () => ran.push('x'), openExternal: async (u) => { ran.push(u); } }); assert.deepEqual(ran, ['https://music.youtube.com/']); }
};
(async () => {
  let bad = 0;
  for (const [name, fn] of Object.entries(tests)) { try { await fn(); } catch (e) { bad++; console.error('FAIL ', name, '\n     ', e.message.split('\n').slice(0, 12).join('\n      ')); } }
  if (bad) process.exitCode = 1; else console.log(`PASS  보여 줄 곳 고르기 · YouTube Music 열기 (${Object.keys(tests).length}개)`);
})();
