// YouTube Music 리모컨을 확인한다. 실제 YouTube Music 없이 흉내 낸 도우미·플레이어로 본다.
// Windows에서는 도우미(smtc.cs)가 실제로 만들어지고, 맞는 앱이 없을 때 조용히 있다가 입력이 닫히면 끝나는지도 본다(재생은 건드리지 않는다)
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawn } = require('node:child_process');
const { Smtc, YT_MUSIC, build } = require('../player/smtc');
const { YtMusicPlayer } = require('../player/ytmusic');
const { Hub } = require('../player/hub');
const { MockPlayer } = require('../player/mock');
const { NoSpotify } = require('../player/none');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// 흉내 낸 도우미 프로세스
class FakeChild extends EventEmitter {
  constructor() { super(); this.stdout = new EventEmitter(); this.sent = []; this.stdin = Object.assign(new EventEmitter(), { write: (t) => this.sent.push(t), end: () => { this.ended = true; } }); }
  say(...objs) { this.stdout.emit('data', Buffer.from(objs.map((o) => JSON.stringify(o) + '\n').join(''))); }
}
// 흉내 낸 연결(Smtc 자리)
class FakeBridge extends EventEmitter { constructor() { super(); this.sent = []; } start() {} stop() {} send(c, a) { this.sent.push(a == null ? c : `${c} ${a}`); } }
// 흉내 낸 Spotify 쪽
class FakeMain extends EventEmitter {
  constructor() { super(); this.demo = false; this.calls = []; this.s = { status: 'ready', playing: false, track: { id: 'spotify:track:1', title: '스포티파이 곡' }, user: { name: '하늘' } }; for (const c of CMDS) this[c] = (...a) => { this.calls.push([c, ...a]); return c; }; }
  state() { return { ...this.s }; }
  set(p) { Object.assign(this.s, p); this.emit('state', this.state()); }
}
const CMDS = ['toggle', 'next', 'prev', 'seek', 'shuffle', 'like', 'playList', 'playTrack', 'playlists', 'search'];
const sess = (x) => ({ app: 'Chrome._crx_cinhimbnkkghhklpknlkffjgod', status: 'Playing', title: '밤 산책', artist: '하늘정원', album: '', pos: 10000, end: 200000, at: Date.now(), next: true, prev: true, seek: true, ...x });

(async () => {
  // ---- 어떤 앱을 YouTube Music으로 보는지 ----
  const re = new RegExp(YT_MUSIC, 'i');
  // Chrome은 긴 앱 이름의 가운데를 잘라 낸다. 기본 프로필 · 다른 프로필 · 자르지 않은 꼴
  for (const id of ['Chrome._crx_cinhimbnkkghhklpknlkffjgod', 'Chrome._crx_cinhiknlkffjgod.Profile_1', 'MSEdge._crx_cinhimbnkkghhklpknlkffjgod', 'Chrome._crx_cinhimbnkkaeohfgghhklpknlkffjgod', 'music.youtube.com-5E0E2C5F_sx9b7sc5wn1wy!App', 'com.github.th-ch.youtube-music']) assert.ok(re.test(id), id);
  for (const id of ['Chrome', 'MSEdge', 'Chrome._crx_agimnkijcamfeangaknmldooml', 'Chrome._crx_agimnaknmldooml.Profile_1', 'SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify', 'www.youtube.com-54E21B02_pd8mbgmqs65xy!App', '308046B0AF4A39CB']) assert.ok(!re.test(id), '브라우저 전체나 다른 앱은 다루지 않는다: ' + id);

  // ---- 도우미와 주고받기 ----
  { const kids = [], b = new Smtc({ launch: async () => { const c = new FakeChild(); kids.push(c); return c; } }), got = [];
    b.on('state', (s) => got.push(['state', s])); b.on('thumb', (t) => got.push(['thumb', t]));
    assert.throws(() => b.send('next'), /켜져 있지 않아요/, '도우미가 없으면 명령을 보내지 않는다');
    await b.start(); await b.start();
    assert.equal(kids.length, 1, '두 번 불러도 하나만 띄운다');
    const line = JSON.stringify({ t: 'state', s: sess() }) + '\n';
    kids[0].stdout.emit('data', Buffer.from(line.slice(0, 30))); assert.equal(got.length, 0, '줄이 다 오기 전에는 기다린다');
    kids[0].stdout.emit('data', Buffer.from(line.slice(30) + 'garbage\n'));
    assert.ok(got.length === 1 && got[0][1].title === '밤 산책', '나눠 온 줄을 이어 읽고, 읽을 수 없는 줄은 넘긴다');
    kids[0].say({ t: 'thumb', key: 'k', b64: 'QUJD' }, { t: 'state', s: null });
    assert.deepEqual(got.slice(1), [['thumb', { key: 'k', b64: 'QUJD' }], ['state', null]]);
    b.send('next'); b.send('seek', 1234.6);
    assert.deepEqual(kids[0].sent, ['next\n', 'seek 1235\n']);
    got.length = 0; kids[0].emit('exit', 1);
    assert.deepEqual(got, [['state', null]], '도우미가 꺼지면 YouTube Music이 없는 것으로 알린다');
    assert.throws(() => b.send('next'), /켜져 있지 않아요/);
    b.stop(); assert.ok(!b.child); }
  { const b = new Smtc({ launch: async () => { throw new Error('만들 수 없음'); } }), err = console.error; console.error = () => {};
    await b.start(); console.error = err;
    assert.ok(!b.child && !b.starting, '도우미를 만들지 못해도 앱은 그대로 돈다'); b.stop(); }

  // ---- YouTube Music 플레이어 ----
  { const br = new FakeBridge(), y = new YtMusicPlayer({ bridge: br, image: (buf) => ({ cover: 'data:image/jpeg;base64,' + buf.toString('base64'), colors: ['#111111', '#222222'] }) }), seen = [];
    y.on('state', (s) => seen.push(s)); y.start();
    assert.ok(!y.present && !y.playing);
    assert.throws(() => y.toggle(), /곡을 틀어 주세요/, '곡이 없으면 명령을 보내지 않는다');
    br.emit('state', sess({ at: Date.now() - 3000 }));
    let s = y.state();
    assert.ok(y.present && y.playing && s.source === 'ytmusic' && s.status === 'ready' && s.track.title === '밤 산책' && s.track.durationMs === 200000);
    assert.ok(Math.abs(s.progressMs - 13000) < 300, '위치를 잰 때부터 흐른 시간을 더한다: ' + s.progressMs);
    assert.deepEqual(s.can, { lists: false, queue: false, shuffle: false, repeat: false, volume: false, next: true, prev: true, seek: true });
    br.emit('thumb', { key: 'k', b64: 'QUJD' });
    assert.ok(y.state().track.cover === 'data:image/jpeg;base64,QUJD' && y.state().track.colors[0] === '#111111', '커버와 색');
    // 곡이 바뀌어도 새 커버가 오기 전에는 보이던 커버를 둔다
    br.emit('state', sess({ title: '물결 소리', artist: '윤슬', pos: 0 }));
    assert.ok(y.state().track.title === '물결 소리' && y.state().track.cover === 'data:image/jpeg;base64,QUJD');
    br.emit('thumb', { key: 'k2', b64: '' });
    assert.equal(y.state().track.cover, null, '커버가 없는 곡');
    // 누르면 화면을 먼저 바꾸고, Windows가 아직 옛 상태를 알려 줘도 되돌리지 않는다
    y.toggle();
    assert.ok(!y.state().playing && br.sent.at(-1) === 'pause');
    br.emit('state', sess({ title: '물결 소리', artist: '윤슬', pos: 500 }));
    assert.ok(!y.state().playing, '방금 누른 멈춤을 되돌리지 않는다');
    br.emit('state', sess({ title: '물결 소리', artist: '윤슬', pos: 600, status: 'Paused' }));
    br.emit('state', sess({ title: '물결 소리', artist: '윤슬', pos: 600, status: 'Playing' }));
    assert.ok(y.state().playing, '확인된 뒤에 온 변화는 그대로 따른다(다른 데서 다시 재생)');
    y.seek(90000.4);
    assert.ok(br.sent.at(-1) === 'seek 90000' && Math.abs(y.state().progressMs - 90000) < 200);
    br.emit('state', sess({ title: '물결 소리', artist: '윤슬', pos: 700 }));
    assert.ok(Math.abs(y.state().progressMs - 90000) < 300, '옮긴 직후 옛 위치가 와도 되돌아가지 않는다: ' + y.state().progressMs);
    br.emit('state', sess({ title: '물결 소리', artist: '윤슬', pos: 90100 }));
    br.emit('state', sess({ title: '물결 소리', artist: '윤슬', pos: 30000 }));
    assert.ok(Math.abs(y.state().progressMs - 30000) < 300, '옮긴 것이 확인된 뒤에는 YouTube Music 쪽에서 옮긴 위치를 따른다');
    y.next(); y.prev();
    assert.deepEqual(br.sent.slice(-2), ['next', 'prev']);
    for (const c of ['shuffle', 'repeat', 'volume', 'mute', 'like']) assert.throws(() => y[c](), /쓸 수 없어요/, c);
    // 길이나 위치를 알려 주지 않는 경우
    br.emit('state', sess({ end: 0, at: -11644473600000, pos: 0, seek: false }));
    s = y.state();
    assert.ok(s.track.durationMs === 0 && s.progressMs < 100 && !s.can.seek, '길이를 모르면 옮길 수 없다: ' + s.progressMs); // 재생 중이라 받은 뒤로 흐른 시간(1ms쯤)이 더해질 수 있다
    // 앱이 꺼지면
    const n = seen.length; br.emit('state', null);
    assert.ok(!y.present && seen.length === n + 1 && y.state().track === null);
    br.emit('state', null); assert.equal(seen.length, n + 1, '없는 상태가 거듭 와도 한 번만 알린다');
    br.emit('state', sess({ title: '' })); assert.ok(!y.present, '곡 제목이 없으면 없는 것으로 본다'); }

  // ---- Spotify와 묶기 ----
  { const br = new FakeBridge(), y = new YtMusicPlayer({ bridge: br }), m = new FakeMain(), h = new Hub(m, y, [...CMDS, 'source']), seen = [];
    h.on('state', (s) => seen.push(s)); h.start();
    assert.ok(h.state().source === 'spotify' && !h.state().ytmOn);
    h.source('ytmusic'); assert.ok(h.state().status === 'ytoff' && !m.calls.length, '꺼져 있어도 고를 수 있다'); h.source('spotify');
    br.emit('state', sess());
    assert.ok(seen.at(-1).source === 'ytmusic' && seen.at(-1).ytmOn && seen.at(-1).user.name === '하늘' && seen.at(-1).spotify.status === 'ready', 'YouTube Music이 재생을 시작하면 그쪽을 보여 준다');
    h.toggle(); h.next();
    assert.ok(br.sent.join() === 'pause,next' && !m.calls.length, '재생 조작은 보이는 쪽으로 간다');
    assert.throws(() => h.like('x', true), /쓸 수 없어요/);
    assert.equal(h.search('q'), 'search', '검색·플레이리스트는 늘 Spotify');
    // Spotify가 재생을 시작하면 Spotify로
    br.emit('state', sess({ status: 'Paused' }));
    m.set({ playing: true });
    assert.equal(seen.at(-1).source, 'spotify');
    h.toggle(); assert.deepEqual(m.calls.at(-1), ['toggle']);
    // 둘 다 재생 중이면 나중에 시작한 쪽
    br.emit('state', sess());
    assert.equal(seen.at(-1).source, 'ytmusic');
    m.set({ playing: false }); m.set({ playing: true });
    assert.equal(seen.at(-1).source, 'spotify');
    // 직접 고르면 다음 재생 시작 때까지 유지
    h.source('ytmusic'); m.set({ progressMs: 1 });
    assert.equal(seen.at(-1).source, 'ytmusic', '고른 쪽을 그대로 둔다');
    // 이 앱에서 Spotify 곡을 틀면 YouTube Music을 멈추고 Spotify로
    br.sent.length = 0; m.set({ playing: false });
    assert.equal(h.playTrack('spotify:track:9'), 'playTrack');
    assert.ok(br.sent.join() === 'pause' && h.state().source === 'spotify' && m.calls.at(-1)[0] === 'playTrack');
    // Spotify를 쓸 수 없는 상태(로그인 전)에서 YouTube Music이 켜져 있으면 멈춰 있어도 그쪽을 보여 준다
    br.emit('state', sess({ status: 'Paused' }));
    h.manual = false; m.set({ status: 'login', playing: false });
    assert.ok(seen.at(-1).source === 'ytmusic' && seen.at(-1).spotify.status === 'login');
    // YouTube Music이 꺼지면 Spotify로 돌아간다
    br.emit('state', null);
    assert.ok(seen.at(-1).source === 'spotify' && !seen.at(-1).ytmOn && seen.at(-1).status === 'login'); }
  // 가짜 플레이어(Spotify 연결 전)는 늘 재생 중이지만 YouTube Music을 가리지 않는다
  { const br = new FakeBridge(), y = new YtMusicPlayer({ bridge: br }), m = new FakeMain(); m.demo = true; m.s.playing = true;
    const h = new Hub(m, y, [...CMDS, 'source']); h.start();
    br.emit('state', sess({ status: 'Paused' })); m.set({});
    assert.equal(h.state().source, 'ytmusic');
    h.source('spotify'); m.set({});
    assert.equal(h.state().source, 'spotify', '직접 고르면 가짜 곡으로도 돌아갈 수 있다'); }

  // Client ID가 없을 때: 가짜 곡 없이 비어 있다가 YouTube Music을 틀면 그쪽만 보여 준다
  { const br = new FakeBridge(), y = new YtMusicPlayer({ bridge: br }), h = new Hub(new NoSpotify(), y, [...MockPlayer.COMMANDS, 'source']); h.start();
    let s = h.state(); assert.ok(s.source === 'ytmusic' && s.status === 'ytoff' && !s.track && !s.demo && !s.user && s.spotify.status === 'off' && s.sources.length === 2);
    h.source('spotify'); assert.equal(h.state().status, 'off'); assert.deepEqual(h.playlists(), []); assert.throws(() => h.search('q'), /Client ID/); assert.throws(() => h.toggle(), /Client ID/);
    h.source('ytmusic'); br.emit('state', sess({ status: 'Paused' })); s = h.state();
    assert.ok(s.source === 'ytmusic' && s.status === 'ready' && s.sources.length === 2, '멈춰 있어도 보여 준다');
    h.toggle(); assert.equal(br.sent.at(-1), 'play');
    br.emit('state', null); assert.equal(h.state().status, 'ytoff'); }

  // ---- 실제 도우미 (Windows만) ----
  if (process.platform === 'win32') {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mod-smtc-'));
    try {
      const exe = await build(dir);
      assert.ok(fs.statSync(exe).size > 4000 && (await build(dir)) === exe, '만들어 둔 도우미는 다시 만들지 않는다');
      fs.writeFileSync(path.join(dir, 'smtc-000000000000.exe'), 'old'); fs.rmSync(exe); await build(dir);
      assert.ok(!fs.existsSync(path.join(dir, 'smtc-000000000000.exe')), '옛 도우미는 지운다');
      const c = spawn(exe, ['no-such-app-zzz'], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
      let out = ''; c.stdout.on('data', (d) => { out += d; });
      const code = new Promise((r) => c.on('exit', r));
      await wait(1500); c.stdin.write('next\n'); await wait(300); // 맞는 앱이 없으면 명령도 아무 데도 가지 않는다
      assert.equal(c.exitCode, null, '켜져 있다');
      assert.ok(!/"t":"(state|thumb)"/.test(out), '맞는 앱이 없으면 알릴 것이 없다: ' + out.slice(0, 200));
      c.stdin.end();
      assert.equal(await Promise.race([code, wait(5000).then(() => 'timeout')]), 0, '입력이 닫히면 스스로 끝난다');
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
  console.log('PASS  YouTube Music 리모컨 · Spotify와 묶기' + (process.platform === 'win32' ? ' · Windows 도우미' : ''));
  if (process.platform === 'win32') { // 확장의 중계(ythost.cs)를 만들어 실제 파이프로 주고받는다. 켜져 있는 앱에 붙지 않게 다른 이름을 쓴다
    const { YtLink } = require('../player/ytlink'), { encode, decoder, endpoint } = require('../player/frame');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mod-ythost-')), MOD_LINK = `\\\\.\\pipe\\mod-test-${process.pid}`, env = { ...process.env, MOD_LINK }, link = new YtLink({ path: MOD_LINK, art: async () => null });
    try {
      const exe = await build(dir, { source: path.join(__dirname, '../player/ythost.cs'), name: 'ythost', refs: [] }), go = () => spawn(exe, ['chrome-extension://x/'], { env, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
      assert.equal('\\\\.\\pipe\\' + execFileSync(exe, ['--pipe'], { env: { ...process.env, MOD_LINK: '' }, windowsHide: true }), endpoint({ env: {} }), '앱과 중계가 같은 이름을 쓴다');
      assert.equal(await new Promise((r) => go().on('exit', r)), 1, '앱이 꺼져 있으면 1로 끝난다');
      await link.start(); const c = go(), got = [], code = new Promise((r) => c.on('exit', r)); c.stdout.on('data', decoder((m) => got.push(m), () => assert.fail()));
      c.stdin.write(encode({ t: 'hello', protocol: 1, version: '1', can: {} })); for (let i = 0; i < 100 && link.status !== 'ok'; i++) await wait(50); assert.equal(link.status, 'ok');
      link.send('pause'); for (let i = 0; i < 100 && !got.length; i++) await wait(50); assert.equal(got[0]?.cmd, 'pause');
      c.stdin.end(); assert.equal(await Promise.race([code, wait(5000).then(() => 'timeout')]), 0);
    } finally { link.stop(); fs.rmSync(dir, { recursive: true, force: true }); }
  }
  process.exit(0);
})().catch((e) => { console.error('FAIL ', e); process.exit(1); });
