// 확장과 기존 연결(MPRIS·SMTC) 가운데 고르기, YouTube Music 목록 명령, 명령을 보낼 곳을 확인한다
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { YtBridge } = require('../player/ytbridge');
const { YtMusicPlayer } = require('../player/ytmusic');
const { Hub } = require('../player/hub');

const CAN = { queue: true, playQueue: true, lists: true, playList: true, shuffle: true, repeat: true, volume: true };
class Back extends EventEmitter { sent = []; start() {} stop() { this.stopped = true; } send(...a) { this.sent.push(a[0]); } setAnyChrome(v) { this.any = v; } }
class Link extends Back {
  status = 'none'; can = {}; items = []; index = -1; asked = []; from = []; answers = {};
  async request(cmd, args, from) { if (cmd !== 'account') { this.asked.push([cmd, args]); this.from.push(from); } const a = this.answers[cmd]; if (a instanceof Error) throw a; return typeof a === 'function' ? a(args) : a; }
  up(can = CAN) { this.status = 'ok'; this.can = can; this.emit('link'); }
  down() { this.status = 'none'; this.can = {}; this.items = []; this.index = -1; this.emit('state', null); this.emit('queue'); this.emit('link'); }
}
const sess = (app, x = {}) => ({ app, id: app === 'extension' ? 'a' : undefined, status: 'Playing', title: app, artist: '가수', pos: 0, end: 200000, at: Date.now(), next: true, prev: true, seek: true, ...x });
const CHROME = 'org.mpris.MediaPlayer2.chromium.instance4242', FIREFOX = 'org.mpris.MediaPlayer2.firefox.instance_1_23', PWA = 'Chrome._crx_cinhimbnkkghhklpknlkffjgod';
const song = (id, at) => ({ id, title: '곡 ' + id, artist: '가수', durationMs: 1000, cover: null, at });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function make(retry = [], hold = 30) {
  const link = new Link(), back = new Back(), b = new YtBridge({ link, fallback: back, hold }), y = new YtMusicPlayer({ bridge: b, retry }), seen = [];
  b.on('state', (s) => seen.push(s)); y.start();
  return { link, back, b, y, seen, now: () => seen.at(-1)?.title ?? null };
}
const queued = (h, ids = 'abcde', index = 1) => { h.link.up(); h.link.items = ids.split('').map((c, i) => song(c, i + 10)); h.link.index = index; h.link.emit('queue'); h.link.emit('state', sess('extension', { id: ids[index] })); };
class Main extends EventEmitter { demo = false; calls = []; s = { status: 'ready', playing: false, track: { id: 's' }, user: null }; state() { return { ...this.s }; } }
for (const c of ['toggle', 'playlists', 'playlistTracks', 'nextTracks', 'upNext', 'playList', 'add', 'like', 'search']) Main.prototype[c] = function (...a) { this.calls.push([c, ...a]); return c; };
const CMDS = ['toggle', 'playlists', 'playlistTracks', 'nextTracks', 'upNext', 'playList', 'add', 'like', 'search'];

// Spotify를 듣는 중이고 YouTube Music은 멈춰 있다
function over() {
  const h = make(), m = new Main(); queued(h); h.link.emit('state', sess('extension', { id: 'b', status: 'Paused' })); h.link.answers.playQueue = { ok: true }; const hub = new Hub(m, h.y, CMDS, { begin: 40 }); m.s.playing = true; m.emit('state'); hub.source('ytmusic');
  return Object.assign(h, { m, hub, play: (id) => h.link.emit('state', sess('extension', { id })) });
}
const tests = {
  '확장이 붙으면 같은 브라우저가 운영체제에 알려 준 것은 무시한다'() {
    for (const pids of [[], [4242]]) { const h = make(); h.back.emit('state', sess(CHROME)); assert.equal(h.now(), CHROME); h.link.pids = pids; h.link.up(); assert.equal(h.now(), null); h.link.emit('state', sess('extension')); assert.equal(h.now(), 'extension'); h.link.emit('state', sess('extension', { status: 'Paused' })); h.back.emit('state', sess(CHROME, { title: '다른 사이트' })); assert.equal(h.now(), 'extension'); }
  },
  '확장이 없는 다른 Chrome에서 튼 것은 보여 준다'() {
    const h = make(); h.link.pids = [1]; h.link.up(); h.back.emit('state', sess(CHROME)); assert.equal(h.now(), CHROME); h.link.emit('state', sess('extension', { status: 'Paused' })); assert.equal(h.now(), CHROME); h.link.emit('state', sess('extension')); assert.equal(h.now(), 'extension');
    assert.deepEqual([h.back.hide(CHROME), h.back.hide(CHROME.replace('4242', '1')), h.back.hide(FIREFOX)], [false, true, false]); h.link.down(); assert.equal(h.back.hide(CHROME.replace('4242', '1')), false);
  },
  async 'Windows: 제목이 같으면 같은 곡으로 보고, 다르면 조금 뒤 다른 프로필의 것으로 본다'() {
    const h = make(); h.link.up(); h.link.emit('state', sess('extension', { title: '밤 산책', status: 'Paused' })); h.back.emit('state', sess(PWA, { title: '밤 산책' })); assert.equal(h.seen.at(-1).app, 'extension'); h.back.emit('state', sess(PWA, { title: '다른 곡' })); assert.equal(h.now(), '밤 산책'); await wait(60); assert.equal(h.now(), '다른 곡');
  },
  async 'Windows: 곡이 넘어가는 순간에는 확장을 계속 본다'() {
    const h = make(), A = { id: 'a', title: '곡 a' }, B = { id: 'b', title: '곡 b' }, from = []; h.link.up(); h.link.emit('state', sess('extension', A)); h.back.emit('state', sess(PWA, A)); h.b.on('state', (s) => from.push([s.app, s.title, s.status]));
    h.link.emit('state', sess('extension', { ...B, status: 'Paused' })); h.back.emit('state', sess(PWA, { ...A, pos: 1 })); await wait(10); h.link.emit('state', sess('extension', B)); await wait(60); h.back.emit('state', sess(PWA, B));
    assert.deepEqual(from, [['extension', '곡 b', 'Paused'], ['extension', '곡 b', 'Playing']]); assert.ok(h.b.lists);
  },
  'Firefox가 재생 중이고 확장 쪽이 쉬면 Firefox'() {
    const h = make(); h.link.up(); h.link.emit('state', sess('extension', { status: 'Paused' })); h.back.emit('state', sess(FIREFOX)); assert.equal(h.now(), FIREFOX); h.b.send('pause'); assert.deepEqual([h.back.sent, h.link.sent], [['pause'], []]); assert.equal(h.y.state().can.lists, false, 'Firefox의 대기열은 모른다');
    h.link.emit('state', sess('extension')); assert.equal(h.now(), 'extension'); h.b.send('pause'); assert.deepEqual(h.link.sent, ['pause']);
  },
  '확장이 끊기면 기존 연결로 돌아간다'() { const h = make(); h.back.emit('state', sess(CHROME)); h.link.up(); h.link.emit('state', sess('extension')); h.link.down(); assert.equal(h.now(), CHROME); assert.equal(h.y.state().link, 'none'); },
  '옛 확장이면 기존 연결을 쓰고 알려 준다'() { const h = make(); h.back.emit('state', sess(CHROME)); h.link.status = 'old'; h.link.emit('link'); assert.equal(h.now(), CHROME); assert.equal(h.y.state().link, 'old'); },
  '커버는 고른 쪽 것을 쓴다'() {
    const h = make(), got = []; h.b.on('thumb', (t) => got.push(t.b64)); h.link.up(); h.link.emit('state', sess('extension')); h.link.emit('thumb', { b64: 'L' }); h.back.emit('state', sess(FIREFOX, { status: 'Paused' })); h.back.emit('thumb', { b64: 'F' }); assert.deepEqual(got, ['L']);
    h.link.emit('state', sess('extension', { status: 'Paused' })); h.back.emit('state', sess(FIREFOX)); assert.deepEqual(got, ['L', 'F']);
  },
  '기존 연결만 있어도, 아무것도 없어도 된다'() {
    const back = new Back(), b = new YtBridge({ link: new Link(), fallback: back }); b.setAnyChrome(true); assert.equal(back.any, true); assert.throws(() => b.send('play'), /!YouTube Music이 켜져 있지 않아요/); b.stop(); assert.ok(back.stopped);
    const c = new YtBridge({ link: new Link(), fallback: null }); c.start(); c.setAnyChrome(true); c.stop();
  },
  async '다음 재생이 맨 앞에 오고 그 뒤에 플레이리스트'() {
    const h = make(); queued(h); h.link.answers.lists = [{ id: 'LM', name: '좋아요 표시한 음악', count: null, cover: null, liked: true }, { id: 'PL1', name: '작업할 때', count: 139, cover: 'https://evil.test/x', liked: false }, { nope: 1 }];
    assert.deepEqual((await h.y.playlists()).map((l) => [l.id, l.name, l.count, l.own, !!l.pinned, l.cover]), [['ytm:queue', '지금 재생목록', 5, false, true, null], ['ytm:LM', '좋아요 표시한 음악', null, false, true, null], ['ytm:PL1', '작업할 때', 139, false, false, null]]);
    await h.y.playlists(); assert.equal(h.link.asked.length, 1, '잠깐은 받아 둔 것을 쓴다'); await h.y.playlists(null, true); assert.equal(h.link.asked.length, 2);
  },
  async '지금 재생목록은 이미 재생한 곡까지, 이어질 곡은 지금 곡 뒤만'() {
    const h = make(); queued(h); assert.deepEqual((await h.y.playlistTracks('ytm:queue')).map((t) => t.id), ['a', 'b', 'c', 'd', 'e']); assert.deepEqual([(await h.y.nextTracks()).map((t) => t.id), await h.y.upNext()], [['c', 'd', 'e'], ['c', 'd', 'e']]);
    const s = h.y.state(); assert.deepEqual([s.track.id, s.queueAt, s.context.listId, s.can.lists, s.can.queue, s.link], ['b', 1, 'ytm:queue', true, true, 'ok']);
    h.link.items[1].set = 'S1'; assert.equal(h.y.state().trackSet, 'S1');
  },
  async '대기열이 바뀌면 번호가 오른다'() { const h = make(); queued(h); const r = h.y.state().queueRev; let n = 0; h.y.on('state', () => n++); h.link.items = [song('z', 0)]; h.link.emit('queue'); assert.ok(h.y.state().queueRev > r && n === 1); },
  async '다음 재생을 누르면 대기열의 그 자리로'() {
    const h = make(); queued(h); h.link.answers.playQueue = { ok: true }; await h.y.playList('ytm:queue', 0, undefined, 'a'); assert.deepEqual(h.link.asked.pop(), ['playQueue', { index: 10, trackId: 'a' }], '이미 재생한 곡'); await h.y.playList('ytm:queue', 3, undefined, 'd'); assert.deepEqual(h.link.asked, [['playQueue', { index: 13, trackId: 'd' }]]);
    h.link.items = 'abxde'.split('').map((c, i) => song(c, i + 20)); await h.y.playList('ytm:queue', 0, undefined, 'e'); assert.deepEqual(h.link.asked.at(-1), ['playQueue', { index: 24, trackId: 'e' }], '화면을 본 뒤 바뀌었으면 그 곡을 찾는다');
  },
  async '그새 없어진 곡은 틀지 않고 알린다'() {
    const h = make(); queued(h); await assert.rejects(async () => h.y.playList('ytm:queue', 0, undefined, 'zz'), /^Error: !목록이 바뀌었어요. 다시 눌러 주세요$/); assert.equal(h.link.asked.length, 0);
    h.link.answers.playQueue = { ok: false }; await assert.rejects(async () => h.y.playList('ytm:queue', 1, undefined, 'c'), /목록이 바뀌었어요/);
  },
  async '플레이리스트의 곡을 튼다'() {
    const h = make(); queued(h); h.link.answers.listTracks = [song('p0'), song('p1'), { bad: 1 }]; assert.deepEqual((await h.y.playlistTracks('ytm:PL1')).map((t) => t.id), ['p0', 'p1']);
    await h.y.playList('ytm:PL1', 1, undefined, 'p1'); assert.deepEqual(h.link.asked.at(-1), ['playList', { listId: 'PL1', trackId: 'p1' }]);
    await h.y.playList('ytm:PL1', 0); assert.deepEqual(h.link.asked.at(-1), ['playList', { listId: 'PL1', trackId: 'p0' }], '곡을 모르면 첫 곡'); assert.equal(h.link.asked.filter((x) => x[0] === 'listTracks').length, 1);
    h.link.answers.listTracks = []; await assert.rejects(async () => h.y.playList('ytm:PL2', 0), /!재생할 수 있는 곡이 없어요/);
  },
  async '긴 플레이리스트는 나누어 받고, 첫 묶음이 오면 바로 튼다'() {
    const h = make(), seen = [], gate = {}; queued(h); h.y.on('tracks', (x) => seen.push([x.id, x.tracks.length]));
    h.link.answers.listTracks = ({ next }) => (next ? new Promise((ok) => { gate[next] = ok; }) : { tracks: [{ ...song('x'), off: true }, song('p1')], next: 'A' });
    const all = h.y.playlistTracks('ytm:PL1'); await h.y.playList('ytm:PL1', 0); assert.deepEqual(h.link.asked.map((x) => [x[0], x[1].next, x[1].trackId]), [['listTracks', undefined, undefined], ['listTracks', 'A', undefined], ['playList', undefined, 'p1']], '같은 묶음을 두 번 받지 않는다');
    assert.equal(h.link.asked[0][1].page, true); assert.deepEqual(seen, [['ytm:PL1', 2]]);
    gate.A({ tracks: [song('p2')], next: 'B' }); await wait(5); assert.equal(seen.length, 1, '두 배로 늘 때만 화면에 알린다'); gate.B({ tracks: [song('p3'), song('p4')], next: null });
    assert.deepEqual((await all).map((t) => t.id), ['x', 'p1', 'p2', 'p3', 'p4']); assert.equal((await h.y.playlistTracks('ytm:PL1')).length, 5); assert.equal(h.link.asked.filter((x) => x[0] === 'listTracks').length, 3);
  },
  async '첫 묶음에 재생할 수 있는 곡이 없으면 다음 묶음에서 찾는다'() {
    const h = make(); queued(h); h.link.answers.listTracks = ({ next }) => (next ? { tracks: [song('p1')], next: null } : { tracks: [{ ...song('x'), off: true }], next: 'A' }); await h.y.playList('ytm:PL1', 0); assert.equal(h.link.asked.at(-1)[1].trackId, 'p1');
  },
  async '이어받다 실패하면 한 번 더 해 보고, 그래도 안 되면 알리고 다음에 처음부터 받는다'() {
    const h = make(); queued(h); let bad = 1; h.link.answers.listTracks = ({ next }) => { if (next && bad-- > 0) throw new Error('!YouTube Music이 응답하지 않아요'); return next ? { tracks: [song('b')], next: null } : { tracks: [song('a')], next: 'A' }; };
    assert.equal((await h.y.playlistTracks('ytm:PL1')).length, 2); bad = 2; await assert.rejects(h.y.playlistTracks('ytm:PL2'), /^Error: !플레이리스트를 끝까지 받지 못했어요$/); assert.equal((await h.y.playlistTracks('ytm:PL2')).length, 2);
  },
  async '같은 이어받기 표시가 거듭 와도 멈춘다'() { const h = make(); queued(h); h.link.answers.listTracks = { tracks: [song('a')], next: 'A' }; assert.equal((await h.y.playlistTracks('ytm:PL1')).length, 2); },
  async '받는 중인 목록을 다시 물으면 받은 데까지 바로 알린다'() {
    const h = make(), seen = []; queued(h); h.link.answers.listTracks = ({ next }) => (next ? new Promise(() => {}) : { tracks: [song('a'), song('b')], next: 'A' }); h.y.playlistTracks('ytm:PL1'); await wait(5); h.y.on('tracks', (x) => seen.push([x.id, x.tracks.length])); h.y.playlistTracks('ytm:PL1'); assert.deepEqual(seen, [['ytm:PL1', 2]]);
  },
  async '받다가 끊기면 그때까지 받은 곡을 모두 알린다'() {
    for (const off of [false, true]) { // off: 연결이 끊기며 받아 둔 것이 지워진 때
      const h = make(), seen = []; queued(h); h.y.on('tracks', (x) => seen.push(x.tracks.length));
      h.link.answers.listTracks = ({ next }) => { if (next === 'B') { if (off) h.link.down(); throw new Error('!YouTube Music이 응답하지 않아요'); } return next ? { tracks: [song('c')], next: 'B' } : { tracks: [song('a'), song('b')], next: 'A' }; };
      await assert.rejects(h.y.playlistTracks('ytm:PL1'), /끝까지 받지 못했어요/); assert.deepEqual(seen, [2, 3], '끊김 ' + off);
    }
  },
  async '이어받는 동안 다른 브라우저로 옮겨 가도 처음 받던 곳에서 받고, 새로 받는 목록과 섞지 않는다'() {
    const h = make(), seen = [], gate = []; queued(h); h.link.cur = 'A'; h.y.on('tracks', (x) => seen.push(x.tracks[0].id));
    h.link.answers.listTracks = ({ next }) => (next ? new Promise((ok) => gate.push(ok)) : { tracks: [song(h.link.cur + '1')], next: 'n' });
    const a = h.y.playlistTracks('ytm:LM'); await wait(5); h.link.cur = 'B'; h.link.emit('link'); const b = h.y.playlistTracks('ytm:LM'); await wait(5);
    gate[0]({ tracks: [song('A2')], next: 'm' }); await wait(5); gate[2]({ tracks: [song('A3')], next: null }); gate[1]({ tracks: [song('B2')], next: null });
    assert.deepEqual([(await a).map((t) => t.id), (await b).map((t) => t.id)], [['A1', 'A2', 'A3'], ['B1', 'B2']]); assert.deepEqual(h.link.from, ['A', 'A', 'B', 'B', 'A']); assert.deepEqual(seen, ['A1', 'B1'], '밀려난 쪽은 화면에 알리지 않는다');
  },
  '받는 중인 목록을 화면에 넘긴다'() { const h = make(), hub = new Hub(new Main(), h.y, CMDS), got = []; hub.on('tracks', (x) => got.push(x)); h.y.emit('tracks', { id: 'ytm:PL1', tracks: [] }); assert.deepEqual(got, [{ id: 'ytm:PL1', tracks: [] }]); },
  async '두 번 든 곡은 누른 자리를, 곡을 모르면 재생할 수 있는 첫 곡을 튼다'() {
    const h = make(); queued(h); h.link.answers.listTracks = [{ ...song('x'), off: true, set: 'S0' }, { ...song('p1'), set: 'S1' }, { ...song('p1'), set: 'S2' }]; assert.deepEqual((await h.y.playlistTracks('ytm:PL1')).map((t) => [t.id, t.off, t.set]), [['x', true, 'S0'], ['p1', undefined, 'S1'], ['p1', undefined, 'S2']]);
    await h.y.playList('ytm:PL1', 2, undefined, 'p1', 'S2'); assert.deepEqual(h.link.asked.at(-1), ['playList', { listId: 'PL1', trackId: 'p1', setId: 'S2' }]); await h.y.playList('ytm:PL1', 0); assert.deepEqual(h.link.asked.at(-1), ['playList', { listId: 'PL1', trackId: 'p1', setId: 'S1' }]);
  },
  async '플레이리스트를 못 불러오면 전에 받은 것을 보여 주고, 뒤에서 다시 불러온다'() {
    const h = make([10, 10]); queued(h); h.link.answers.lists = [{ id: 'PL1', name: '작업할 때' }]; await h.y.playlists(); const e = h.link.answers.lists = new Error('!YouTube Music이 응답하지 않아요'); assert.equal((await h.y.playlists(null, true)).length, 2); assert.equal(h.y.state().listsFailed, '');
    const g = make([10, 10]); queued(g); g.link.answers.lists = e; await g.y.playlists(); assert.equal(g.y.state().listsFailed, 'silent'); g.link.answers.lists = [{ id: 'PL1', name: '작업할 때' }]; await new Promise((r) => setTimeout(r, 40)); assert.equal(g.y.state().listsFailed, ''); assert.equal((await g.y.playlists()).length, 2);
    const k = make([5, 5]); queued(k); k.link.answers.lists = e; await k.y.playlists(); await new Promise((r) => setTimeout(r, 60)); assert.equal(k.link.asked.length, 3, '두 번만 다시 부른다'); h.y.stop();
  },
  async '로그인하지 않았으면 그렇다고 알린다'() { const h = make(); queued(h); h.link.answers.lists = new Error('!YouTube Music에 로그인하면 플레이리스트가 보여요'); assert.equal((await h.y.playlists()).length, 1); assert.deepEqual([h.y.state().listsFailed, h.y.state().can.lists], ['login', true]); },
  async '플레이리스트를 못 읽어도 다음 재생은 나온다'() {
    const h = make(); queued(h); h.link.answers.lists = new Error('!YouTube Music이 바뀌어 목록을 읽지 못해요'); assert.deepEqual((await h.y.playlists()).map((l) => l.id), ['ytm:queue']); assert.equal(h.y.state().can.lists, false);
    h.link.answers.lists = []; await h.y.playlists(null, true); assert.equal(h.y.state().can.lists, true, '되면 다시 켠다');
    const g = make(); g.link.up({ ...CAN, lists: false, queue: false }); g.link.emit('state', sess('extension')); await assert.rejects(async () => g.y.playlists(), /!YouTube Music이 바뀌어 목록을 읽지 못해요/); assert.equal(g.link.asked.length, 0);
  },
  async '플레이리스트가 대답하지 않으면 못 불러왔다고 알리고, 다시 부르면 된다'() {
    const h = make(); queued(h); h.link.answers.lists = new Error('!YouTube Music이 응답하지 않아요'); assert.deepEqual((await h.y.playlists()).map((l) => l.id), ['ytm:queue']);
    assert.deepEqual([h.y.state().listsFailed, h.y.state().can.lists], ['silent', true]);
    h.link.answers.lists = [{ id: 'PL1', name: '작업할 때' }]; assert.equal((await h.y.playlists()).length, 2); assert.equal(h.y.state().listsFailed, '');
  },
  async '확장이 붙으면 계정을 알아 오고, 끊기면 지운다'() {
    const h = make(), m = new Main(), hub = new Hub(m, h.y, CMDS); h.link.answers.account = { name: '하늘', handle: '@haneul', photo: 'https://yt3.ggpht.com/a', email: 'x@y' }; h.link.up(); await new Promise(setImmediate);
    assert.deepEqual(h.y.state().account, { name: '하늘', handle: '@haneul', photo: 'https://yt3.ggpht.com/a' }); hub.source('ytmusic'); assert.equal(hub.state().account.name, '하늘', '곡을 틀기 전에도');
    h.link.answers.account = { name: '하늘', photo: 'https://evil.test/a' }; h.link.up(); await new Promise(setImmediate); assert.equal(h.y.state().account.photo, null);
    h.link.down(); assert.equal(h.y.state().account, null); h.link.answers.account = new Error('!옛 확장'); h.link.up(); await new Promise(setImmediate); assert.equal(h.y.state().account, null);
  },
  // ---- 명령을 보낼 곳 ----
  async '확장이 있으면 목록은 YouTube Music, 없으면 지금처럼 Spotify'() {
    const h = make(), m = new Main(), hub = new Hub(m, h.y, CMDS); h.back.emit('state', sess(FIREFOX)); assert.equal(hub.state().listsFrom, 'spotify'); assert.equal(hub.playlists('t'), 'playlists'); h.back.emit('state', null);
    queued(h); h.link.answers.lists = []; assert.equal(hub.state().listsFrom, 'ytmusic'); assert.deepEqual((await hub.playlists()).map((l) => l.id), ['ytm:queue']); hub.add('x'); hub.search('q'); assert.deepEqual(m.calls.map((c) => c[0]), ['playlists', 'add', 'search']); assert.throws(() => hub.like(), /쓸 수 없어요/);
    hub.source('spotify'); assert.equal(hub.state().listsFrom, 'spotify'); assert.equal(hub.playlists(), 'playlists');
  },
  '셔플과 반복은 확장이 할 수 있을 때만, 누르면 바로 바뀐 모양'() {
    const h = make(), get = () => { const s = h.y.state(); return [s.shuffle, s.repeat, s.can.shuffle, s.can.repeat]; }, say = (x) => h.link.emit('state', sess('extension', { id: 'b', shuffle: false, repeat: 'off', ...x }));
    queued(h); assert.deepEqual(get(), [false, 'off', true, true]);
    h.y.shuffle(true); h.y.repeat('all'); assert.deepEqual([get().slice(0, 2), h.link.sent], [[true, 'all'], ['shuffle', 'repeat']]);
    say(); assert.deepEqual(get().slice(0, 2), [true, 'all'], '방금 누른 것은 옛 상태가 되돌리지 않는다'); say({ shuffle: true, repeat: 'all' }); say({ repeat: 'one' }); assert.deepEqual(get().slice(0, 2), [false, 'one'], '확인된 뒤에는 YouTube Music에서 바꾼 것을 따른다');
    h.link.up({ queue: true, playQueue: true, lists: true, playList: true }); assert.deepEqual(get().slice(2), [false, false], '옛 확장'); assert.throws(() => h.y.shuffle(true), /쓸 수 없어요/); assert.throws(() => h.y.repeat('all'), /쓸 수 없어요/);
    h.link.down(); h.back.emit('state', sess(FIREFOX)); assert.deepEqual(get(), [false, 'off', false, false]);
  },
  '음량은 확장이 할 수 있을 때만, 바꾸면 바로 바뀐 모양'() {
    const h = make(), get = () => { const s = h.y.state(); return [s.volume, s.muted]; }, say = (x) => h.link.emit('state', sess('extension', { id: 'b', volume: 31, muted: false, ...x }));
    queued(h); say(); assert.deepEqual([get(), h.y.state().can.volume], [[31, false], true]);
    h.y.volume(60.4); assert.deepEqual([get(), h.link.sent], [[60, false], ['volume']]); say(); assert.deepEqual(get(), [60, false], '방금 바꾼 것은 옛 상태가 되돌리지 않는다');
    say({ volume: 60 }); say({ volume: 20 }); assert.deepEqual(get(), [20, false], '확인된 뒤에는 YouTube Music에서 바꾼 것을 따른다');
    h.y.mute(true); assert.deepEqual(get(), [20, true]); h.y.mute(false); assert.deepEqual(get(), [20, false]);
    h.y.volume(0); assert.deepEqual(get(), [20, true], '0은 음소거. 전의 음량은 남는다'); say({ volume: 20, muted: true }); h.y.volume(500); assert.deepEqual(get(), [100, false]);
    h.link.up({ ...CAN, volume: false }); assert.equal(h.y.state().can.volume, false, '옛 확장'); assert.throws(() => h.y.volume(5), /쓸 수 없어요/); assert.throws(() => h.y.mute(true), /쓸 수 없어요/);
    h.link.down(); assert.deepEqual(get(), [0, false]);
  },
  async '위치를 옮긴 직후 셔플을 눌러도 옮긴 위치가 유지된다'() {
    const h = make(); queued(h); h.y.seek(90000); await new Promise((r) => setTimeout(r, 300)); h.y.shuffle(true); h.link.emit('state', sess('extension', { id: 'b', pos: 500 }));
    const at = h.y.state().progressMs; assert.ok(at >= 90290 && at < 91000, String(at));
  },
  async '늦게 누른 목록은 id를 보고 제 서비스로 간다'() {
    const h = make(), m = new Main(), hub = new Hub(m, h.y, CMDS); queued(h); h.link.answers.playQueue = { ok: true }; hub.source('spotify');
    m.s.playing = true; m.emit('state'); const go = hub.playList('ytm:queue', 1, undefined, 'c'); await wait(5); h.link.emit('state', sess('extension', { id: 'c' })); await go; assert.deepEqual([m.calls.map((c) => c[0]), h.link.asked.at(-1)[0], hub.state().source], [['toggle'], 'playQueue', 'ytmusic'], 'YouTube Music을 틀면 Spotify를 멈춘다');
    m.s.playing = false; m.emit('state'); m.calls.length = 0; hub.playList('work', 0); assert.deepEqual([m.calls[0][0], h.link.sent, hub.state().source], ['playList', ['pause'], 'spotify']);
  },
  async 'YouTube Music이 재생을 시작한 뒤에야 Spotify를 멈춘다'() {
    const h = over(), go = h.hub.playList('ytm:queue', 2, undefined, 'c'); await wait(10); assert.deepEqual([h.m.calls, h.hub.state().source], [[], 'ytmusic'], '아직 소리가 안 난다');
    h.play('c'); await go; assert.deepEqual([h.m.calls, h.link.sent], [[['toggle']], []]);
  },
  async '재생에 실패하면 YouTube Music을 멈추고 Spotify는 그대로 둔다'() {
    for (const [answer, why] of [[{ ok: false }, /목록이 바뀌었어요/], [new Error('!YouTube Music이 응답하지 않아요'), /응답하지 않아요/], [{ ok: true }, /^Error: !YouTube Music에서 재생하지 못했어요$/]]) {
      const h = over(); h.link.answers.playQueue = answer; h.hub.source('spotify'); await assert.rejects(h.hub.playList('ytm:queue', 2, undefined, 'c'), why); assert.deepEqual([h.m.calls, h.link.sent, h.hub.state().source], [[], ['pause'], 'spotify'], String(why));
    }
  },
  async 'YouTube Music을 듣던 중이면 실패해도 듣던 곡을 멈추지 않는다'() {
    const h = over(); h.m.s.playing = false; h.m.emit('state'); h.play('b'); h.link.answers.playQueue = { ok: false }; await assert.rejects(h.hub.playList('ytm:queue', 2, undefined, 'c'), /목록이 바뀌었어요/); assert.deepEqual([h.link.sent, h.y.playing, h.hub.state().source], [[], true, 'ytmusic']);
  },
  async '기다리는 사이 다른 YouTube Music 곡을 누르면 앞의 실패가 뒤의 곡을 멈추지 않는다'() {
    const h = over(); h.link.answers.playQueue = ({ trackId }) => (trackId === 'c' ? wait(20).then(() => ({ ok: false })) : { ok: true }); const one = h.hub.playList('ytm:queue', 2, undefined, 'c'), two = h.hub.playList('ytm:queue', 3, undefined, 'd'); await wait(5); h.play('d'); await two; await one; assert.deepEqual([h.link.sent, h.m.calls], [[], [['toggle']]]);
  },
  async '기다리는 사이 Spotify 곡을 틀면 YouTube Music을 멈추고 Spotify는 멈추지 않는다'() {
    const h = over(), go = h.hub.playList('ytm:queue', 2, undefined, 'c'); await wait(5); h.hub.playList('work', 0); await go; assert.deepEqual([h.link.sent, h.m.calls.map((c) => c[0]), h.hub.state().source], [['pause'], ['playList'], 'spotify']);
  },
  async '첫 곡을 알아내는 사이 다른 곡을 틀면 앞의 곡은 틀라고 하지 않는다'() {
    for (const on of [true, false]) for (const then of ['work', 'ytm:PL2']) { // on: Spotify를 듣는 중인지
      const h = over(); if (!on) { h.m.s.playing = false; h.m.emit('state'); } let gate; h.link.answers.listTracks = ({ listId }) => (listId === 'PL1' ? new Promise((ok) => { gate = ok; }) : [song('z')]);
      const one = h.hub.playList('ytm:PL1', 0), two = h.hub.playList(then, 0); await wait(5); h.play('z'); await two; gate([song('p')]); await one;
      assert.deepEqual(h.link.asked.filter((x) => x[0] === 'playList').map((x) => x[1].listId), then === 'work' ? [] : ['PL2'], on + ' ' + then);
    }
  },
  async '듣던 곡으로 시작하는 플레이리스트를 틀어도 실패로 보지 않는다'() {
    const h = over(); h.play('b'); h.link.answers.listTracks = [song('b'), song('c')]; await h.hub.playList('ytm:PL1', 0); assert.deepEqual([h.link.sent, h.m.calls], [[], [['toggle']]]);
  },
  async '포기한 곡이 늦게 시작되면 다시 한 번 멈춘다'() {
    const fail = async () => { const h = over(); await assert.rejects(h.hub.playList('ytm:queue', 2, undefined, 'c'), /재생하지 못했어요/); assert.deepEqual(h.link.sent, ['pause']); return h; };
    let h = await fail(); h.play('c'); assert.deepEqual([h.link.sent, h.y.playing, h.m.calls], [['pause', 'pause'], false, []]); h.link.emit('state', sess('extension', { id: 'c', status: 'Paused' })); h.play('c'); assert.equal(h.link.sent.length, 2, '한 번만');
    h = await fail(); h.play('e'); assert.equal(h.link.sent.length, 1, 'YouTube Music에서 직접 튼 다른 곡은 그대로 둔다');
    h = await fail(); h.hub.source('ytmusic'); h.hub.toggle(); h.play('c'); assert.deepEqual(h.link.sent, ['pause', 'play'], '여기서 다시 재생을 누르면 그대로 둔다');
    h = await fail(); await wait(150); h.play('c'); assert.equal(h.link.sent.length, 1, '한참 뒤의 것은 직접 튼 것이다');
    h = over(); const go = h.hub.playList('ytm:queue', 2, undefined, 'c'); await wait(5); h.hub.playList('work', 0); await go; h.play('c'); assert.deepEqual(h.link.sent, ['pause', 'pause'], 'Spotify로 옮겨 간 뒤');
  },
  async 'Spotify를 듣지 않을 때 튼 곡도, 시작하기 전에 Spotify로 옮기면 겹치지 않는다'() {
    for (const on of [false, true]) { // on: 다른 YouTube Music 곡을 듣던 중인지
      const h = over(); h.m.s.playing = false; h.m.emit('state'); if (on) h.play('b'); await h.hub.playList('ytm:queue', 2, undefined, 'c'); h.hub.playList('work', 0); h.play('c'); assert.deepEqual([h.link.sent, h.y.playing], [['pause', 'pause'], false], String(on));
    }
    const h = over(); h.m.s.playing = false; h.m.emit('state'); await h.hub.playList('ytm:queue', 2, undefined, 'c'); h.play('c'); h.hub.playList('work', 0); assert.deepEqual(h.link.sent, ['pause'], '이미 시작했으면 한 번이면 된다'); h.link.emit('state', sess('extension', { id: 'c', status: 'Paused' })); h.play('c'); assert.equal(h.link.sent.length, 1, '직접 다시 튼 것은 그대로 둔다');
  },
  async '이미 다른 곡을 틀었으면 앞에 누른 것의 오류는 알리지 않는다'() {
    const h = over(); h.m.s.playing = false; h.m.emit('state'); let no; h.link.answers.listTracks = () => new Promise((_, r) => { no = r; }); const one = h.hub.playList('ytm:PL1', 0); await wait(5); await h.hub.playList('ytm:queue', 2, undefined, 'c'); no(new Error('!YouTube Music이 응답하지 않아요')); await one;
  }
};
(async () => {
  let bad = 0;
  for (const [name, fn] of Object.entries(tests)) { try { await fn(); } catch (e) { bad++; console.error('FAIL ', name, '\n     ', e.stack.split('\n').slice(0, 14).join('\n      ')); } }
  if (bad) process.exitCode = 1; else console.log(`PASS  확장·기존 연결 고르기 · YouTube Music 목록 (${Object.keys(tests).length}개)`);
})();
