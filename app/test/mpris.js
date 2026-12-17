// 리눅스 데스크톱 앱(MPRIS)에서 재생 상태를 받아 Web API 요청을 줄이는지 확인한다. 실제 Spotify 없이 흉내 낸 MPRIS로 본다
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { mock } = require('node:test');
const { Mpris, parse, toState } = require('../player/mpris');
const { SpotifyPlayer } = require('../player/spotify');
const flush = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setImmediate(r)); };

const SAMPLE = "({'PlaybackStatus': <'Playing'>, 'LoopStatus': <'Playlist'>, 'Rate': <1.0>, 'Shuffle': <false>, 'Metadata': <{'mpris:trackid': <'/com/spotify/track/abc123'>, 'mpris:length': <uint64 182346000>, 'mpris:artUrl': <'https://i.scdn.co/image/x'>, 'xesam:album': <'앨범'>, 'xesam:artist': <['가', \"나's\"]>, 'xesam:title': <'Right Now (Feat. Crush)'>, 'xesam:url': <'https://open.spotify.com/track/abc123'>}>, 'Volume': <0.30644693675135426>, 'Position': <int64 1365000>, 'CanSeek': <true>, 'Empty': <@as []>},)";
const T = (n) => ({ uri: 'spotify:track:' + n, name: '곡' + n, artists: [{ name: '가' }], duration_ms: 200000, album: { images: [{ url: 'https://i.scdn.co/300', width: 300 }] } });
// 흉내 낸 데스크톱 앱
class FakeBus extends EventEmitter {
  constructor() { super(); this.st = null; this.calls = []; this.present = true; }
  start() {} stop() {}
  async read() { return this.st && JSON.parse(JSON.stringify(this.st)); }
  async call(...a) { this.calls.push(a); }
  set(st) { this.st = st; this.emit('change'); }
}
const mp = (n, x) => ({ playing: true, positionMs: 5000, shuffle: false, repeat: 'off', volume: 40, track: { id: 'spotify:track:' + n, title: '곡' + n, artist: '가', durationMs: 200000, cover: 'https://i.scdn.co/640', explicit: false }, ...x });

(async () => {
  // ---- GVariant 읽기 · 상태 변환 ----
  const st = toState(parse(SAMPLE)[0]);
  assert.deepEqual(st, { playing: true, positionMs: 1365, shuffle: false, repeat: 'all', volume: 31, track: { id: 'spotify:track:abc123', title: 'Right Now (Feat. Crush)', artist: "가, 나's", durationMs: 182346, cover: 'https://i.scdn.co/image/x', explicit: false } });
  assert.equal(toState({ PlaybackStatus: 'Stopped', Metadata: { 'mpris:trackid': '/com/spotify/track/a' } }), null, '멈춤(Stopped)이면 MPRIS를 쓰지 않는다');
  assert.equal(toState({ PlaybackStatus: 'Playing', Metadata: { 'mpris:trackid': '/com/spotify/ad/a' } }), null, '광고 등 모르는 곡이면 쓰지 않는다');
  assert.equal(toState(parse("({'PlaybackStatus': <'Paused'>, 'LoopStatus': <'Track'>, 'Metadata': <{'mpris:trackid': <'/com/spotify/episode/e1'>}>},)")[0]).repeat, 'one');

  // ---- gdbus 감시: 앱이 켜지고 꺼지는 것을 알아챈다 ----
  { let onLine, args = [];
    const child = new EventEmitter(); child.kill = () => {};
    const bus = new Mpris({ watch: (a, f) => { onLine = f; return child; }, run: async (a) => { args.push(a); return SAMPLE; } });
    let changes = 0; bus.on('change', () => changes++);
    assert.equal(await bus.read(), null, '앱이 없으면 읽지 않는다');
    bus.start(); onLine('The name org.mpris.MediaPlayer2.spotify is owned by :1.5'); await new Promise((r) => setTimeout(r, 60));
    assert.ok(bus.present && changes === 1);
    assert.equal((await bus.read()).track.id, 'spotify:track:abc123');
    await bus.call('SetPosition', 'spotify:track:abc123', 61000);
    assert.deepEqual(args.at(-1).slice(-3), ['org.mpris.MediaPlayer2.Player.SetPosition', "'/com/spotify/track/abc123'", '61000000']);
    await assert.rejects(bus.call('SetPosition', "x'; evil", 0));
    onLine('The name org.mpris.MediaPlayer2.spotify does not have an owner'); await new Promise((r) => setTimeout(r, 60));
    assert.ok(!bus.present && changes === 2);
    bus.stop(); }

  // ---- 플레이어: 흉내 서버 + 흉내 MPRIS, 시계를 빨리 돌려 60초 동안 보낸 요청을 센다 ----
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_700_000_000_000 });
  const run = async (ms) => { for (let t = 0; t < ms; t += 100) { mock.timers.tick(100); await flush(); } };
  const make = (bus) => {
    const log = [], routes = { 'GET /me': { id: 'me', display_name: '나' }, 'GET /me/player': { item: T(1), is_playing: true, progress_ms: 5000, shuffle_state: false, repeat_state: 'off', device: { volume_percent: 40 }, context: { uri: 'spotify:playlist:abc' } }, 'GET /me/library/contains': [false], 'PUT /me/player/play': null, 'PUT /me/player/pause': null, 'POST /me/player/next': null, 'PUT /me/player/seek': null, 'PUT /me/player/shuffle': null };
    const fetch = async (url, o = {}) => {
      const u = new URL(url), k = `${o.method || 'GET'} ${u.pathname.replace('/v1', '')}`; log.push({ k, body: o.body });
      const v = typeof routes[k] === 'function' ? routes[k]() : routes[k];
      return new Response(v == null ? null : JSON.stringify(v), { status: v == null ? 204 : 200 });
    };
    const p = new SpotifyPlayer({ clientId: 'c', fetch, mpris: bus, colors: async () => null, open: () => {}, store: { load: () => ({ access: 'A', refresh: 'R', expires: Date.now() + 3600000 }), save() {}, clear() {} } });
    return { p, log, routes, count: () => log.length };
  };
  const minute = async (bus) => { const m = make(bus); m.p.start(); if (bus) bus.set(mp(1)); await run(60000); m.p.stop(); return m; };
  const before = await minute(null), after = await minute(new FakeBus());
  const player = (m) => m.log.filter((l) => l.k === 'GET /me/player').length;
  console.log(`      재생 60초 동안 Web API 요청: MPRIS 없음 ${before.count()}개(재생 상태 ${player(before)}) → MPRIS ${after.count()}개(재생 상태 ${player(after)})`);
  assert.ok(player(before) >= 12, '지금처럼 5초마다 확인한다');
  assert.ok(player(after) <= 2, 'MPRIS로 받는 동안에는 재생 상태를 Web API로 확인하지 않는다');
  assert.equal(after.p.state().track.id, 'spotify:track:1');

  { const bus = new FakeBus(), m = make(bus); m.p.start(); bus.set(mp(1)); await run(3000);
    assert.equal(m.p.state().context.listId, 'abc', '어느 목록인지는 Web API로 알아 둔다');
    // 곡이 바뀌면 바로 보여 주고, 목록 확인은 곡마다 한 번만 한다
    let n = m.count(); m.routes['GET /me/player'] = { ...m.routes['GET /me/player'], item: T(2) }; bus.set(mp(2, { positionMs: 0 })); await flush();
    assert.equal(m.p.state().track.id, 'spotify:track:2', '곡이 바뀐 것을 신호로 바로 받는다');
    await run(10000);
    assert.deepEqual(m.log.slice(n).map((l) => l.k).sort(), ['GET /me/library/contains', 'GET /me/player', 'GET /me/player/queue'], '새 곡의 좋아요·목록·다음 곡 대기열만 확인한다'); // 대기열은 다음 곡 미리 받기 때문
    // 재생·멈춤·다음·이동은 데스크톱 앱으로 보내고 Web API는 쓰지 않는다
    n = m.count();
    await m.p.seek(30000); await m.p.toggle(); bus.set(mp(2, { playing: false, positionMs: 30000 })); await m.p.toggle(); bus.set(mp(2, { positionMs: 30000 })); await m.p.next();
    assert.deepEqual(bus.calls, [['SetPosition', 'spotify:track:2', 30000], ['Pause'], ['Play'], ['Next']]);
    assert.ok(!m.log.slice(n).some((l) => /^(PUT|POST) \/me\/player/.test(l.k)), '조작에 Web API를 쓰지 않는다: ' + m.log.slice(n).map((l) => l.k));
    // 셔플처럼 MPRIS로 바꾸지 않는 조작은 그대로 Web API로 보낸다
    await m.p.shuffle(true); assert.ok(m.log.some((l) => l.k === 'PUT /me/player/shuffle'));
    bus.set(mp(3)); await run(5000);
    // 데스크톱 앱이 꺼지면 폴링으로 돌아가고, 다시 켜지면 멈춘다
    n = m.count(); bus.set(null); await run(12000);
    assert.ok(m.log.slice(n).filter((l) => l.k === 'GET /me/player').length >= 2, 'MPRIS가 사라지면 다시 Web API로 확인한다');
    m.routes['GET /me/player'] = { ...m.routes['GET /me/player'], item: T(1) }; bus.set(mp(1)); await run(3000); n = m.count(); await run(30000);
    assert.equal(m.log.slice(n).filter((l) => l.k === 'GET /me/player').length, 0, 'MPRIS가 다시 생기면 폴링을 멈춘다');
    // 멈추면 다른 기기에서 틀 수도 있으므로 원래 간격(10초)으로 확인한다
    m.routes['GET /me/player'] = { ...m.routes['GET /me/player'], is_playing: false }; bus.set(mp(1, { playing: false })); await run(1000); n = m.count(); await run(30000);
    const paused = m.log.slice(n).filter((l) => l.k === 'GET /me/player').length;
    assert.ok(paused >= 2 && paused <= 4, '멈춘 동안은 10초마다 확인: ' + paused);
    m.p.stop(); }

  // 곡이 바뀔 때 요청 줄이기: 다음 곡으로 미리 확인한 좋아요는 다시 묻지 않고, 받아 둔 목록 안에서 넘어가면 목록을 다시 묻지 않는다
  { const bus = new FakeBus(), m = make(bus), keys = (n) => m.log.slice(n).map((l) => l.k).sort();
    m.routes['GET /me/player/queue'] = () => ({ currently_playing: m.routes['GET /me/player'].item, queue: [T(Number(m.routes['GET /me/player'].item.uri.split(':')[2]) + 1)] });
    m.routes['GET /playlists/abc/items'] = { items: [1, 2, 3, 4].map((n) => ({ item: T(n) })), next: null };
    m.p.start(); bus.set(mp(1)); await run(3000); await m.p.playlistTracks('abc');
    let n = m.count(); m.routes['GET /me/player'] = { ...m.routes['GET /me/player'], item: T(2) }; bus.set(mp(2, { positionMs: 0 })); await run(10000);
    assert.deepEqual(keys(n), ['GET /me/library/contains', 'GET /me/player/queue'], '좋아요는 다음 곡(곡3) 것만, 목록 확인 없음: ' + keys(n));
    // 창을 숨긴 동안에는 곡이 바뀌어도 Web API를 쓰지 않고, 다시 보이면 한 번에 받는다
    m.p.visible = false; n = m.count(); m.routes['GET /me/player'] = { ...m.routes['GET /me/player'], item: T(9) }; bus.set(mp(9, { positionMs: 0 })); await run(70000);
    assert.equal(m.p.state().track.id, 'spotify:track:9', '숨겨도 곡은 바로 바뀐다');
    assert.deepEqual(keys(n), [], '숨긴 동안 Web API 0개: ' + keys(n));
    m.p.visible = true; m.p.poll(); await run(3000);
    assert.deepEqual(keys(n), ['GET /me/library/contains', 'GET /me/library/contains', 'GET /me/player', 'GET /me/player/queue'], '다시 보이면 좋아요·목록·대기열을 받는다: ' + keys(n));
    assert.equal(m.p.state().context.listId, 'abc');
    m.p.stop(); }

  // 정렬한 순서로 틀기(100곡씩 이어 붙이기)는 MPRIS로 받아도 그대로 된다
  { const bus = new FakeBus(), m = make(bus); m.p.start(); bus.set(mp(1)); await run(3000);
    const ids = Array.from({ length: 250 }, (_, i) => `spotify:track:${i + 1}`), plays = () => m.log.filter((l) => l.k === 'PUT /me/player/play');
    m.routes['GET /me/player'] = { ...m.routes['GET /me/player'], context: null };
    await m.p.playSorted('abc', ids); bus.set(mp(1)); await run(4000);
    const n = plays().length; bus.set(mp(60)); await run(3000);
    assert.equal(plays().length, n + 1, '절반쯤 지나면 이어 붙인다');
    assert.equal(JSON.parse(plays().at(-1).body).uris[0], ids[59]);
    assert.ok(m.p.chain && m.p.state().context.listId === 'abc');
    m.p.stop(); }

  // ---- 화면 잠금·절전 중에는 확인하지 않는다 ----
  for (const bus of [null, new FakeBus()]) {
    const m = make(bus); m.p.start(); await run(2000);
    m.p.sleep(true); const n = m.count(); if (bus) bus.set(mp(5)); await run(120000);
    assert.equal(m.count(), n, '잠금·절전 중 요청 0개' + (bus ? ' (MPRIS)' : ''));
    m.p.sleep(false); await run(200);
    assert.ok(m.count() > n, '풀리면 바로 한 번 확인한다');
    if (bus) assert.equal(m.p.state().track.id, 'spotify:track:5', '풀리면 그동안 바뀐 곡을 보여 준다');
    m.p.stop(); }
  // 100곡이 넘는 목록을 이어 붙이며 트는 중이면 잠가도 이어 붙인다 (아니면 처음 넘긴 100곡 뒤에 음악이 끊긴다)
  for (const bus of [null, new FakeBus()]) {
    const m = make(bus), plays = () => m.log.filter((l) => l.k === 'PUT /me/player/play').length, at = (n) => { m.routes['GET /me/player'] = { ...m.routes['GET /me/player'], item: T(n), context: null }; bus?.set(mp(n)); };
    m.p.start(); at(1); await run(3000); await m.p.playSorted('abc', Array.from({ length: 250 }, (_, i) => `spotify:track:${i + 1}`)); await run(4000);
    m.p.sleep(true); const n = plays(); at(60); await run(70000);
    assert.equal(plays(), n + 1, '잠금 중에도 긴 목록을 이어 붙인다' + (bus ? ' (MPRIS)' : ''));
    m.p.stop(); }
  mock.timers.reset();
  console.log('PASS  MPRIS 연동 · 폴링 줄이기 · 잠금 중 멈춤');
  process.exit(0);
})().catch((e) => { console.error('FAIL ', e); process.exit(1); });
