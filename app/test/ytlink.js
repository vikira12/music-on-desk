// 확장과 앱을 잇는 연결부(ytlink.js)와 중계(ythost.js)를 실제 소켓과 자식 프로세스로 확인한다
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { encode, decoder, endpoint } = require('../player/frame');
const { YtLink, track } = require('../player/ytlink');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, what) => { for (let i = 0; i < 200; i++) { if (f()) return; await wait(10); } throw new Error('기다려도 안 됨: ' + what); };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mod-link-'));
const WIN = process.platform === 'win32';
let n = 0;
const place = () => (WIN ? `\\\\.\\pipe\\mod-test-${process.pid}-${++n}` : path.join(dir, `s${++n}.sock`));
const CAN = { queue: true, playQueue: true, lists: true, playList: true, shuffle: true, repeat: true, volume: true };
const T = { id: 'a', title: '밤 산책', artist: '하늘정원', durationMs: 245000, cover: 'https://i.ytimg.com/vi/a/544.jpg' };

// 확장 흉내
async function join(at, hello = { t: 'hello', protocol: 1, version: '1.0.0', can: CAN }) {
  const c = net.connect(at), got = []; c.on('error', () => {});
  await new Promise((ok, no) => { c.once('connect', ok); c.once('error', no); });
  c.on('data', decoder((m) => { got.push(m); c.answer?.(m); }, () => {}));
  const say = (m) => c.write(encode(m));
  if (hello) say(hello);
  return { c, got, say };
}
async function make(opts = {}) {
  const at = opts.path || place(), art = [], link = new YtLink({ path: at, timeout: 80, resync: 60, art: async (u) => { art.push(u); return Buffer.from('ABC'); }, ...opts }), ev = [];
  for (const e of ['state', 'thumb', 'queue', 'link']) link.on(e, (x) => ev.push([e, x]));
  await link.start();
  return { at, link, ev, art, last: (e) => ev.filter((x) => x[0] === e).at(-1)?.[1] };
}
const live = new Set();
const tests = {
  '나뉘거나 붙어 온 메시지를 읽는다'() {
    const got = [], d = decoder((m) => got.push(m), () => assert.fail()), b = Buffer.concat([encode({ a: '가' }), encode({ b: 2 }), encode({ c: 3 })]);
    for (const x of [b.subarray(0, 2), b.subarray(2, 7), b.subarray(7)]) d(x);
    assert.deepEqual(got, [{ a: '가' }, { b: 2 }, { c: 3 }]);
  },
  '너무 큰 메시지와 JSON이 아닌 것은 오류'() {
    let e = 0; const big = Buffer.alloc(4); big.writeUInt32LE(4 * 1024 * 1024 + 1); decoder(() => assert.fail(), () => e++)(big);
    decoder(() => assert.fail(), () => e++)(Buffer.from([2, 0, 0, 0, 0x7b, 0x7b])); assert.equal(e, 2);
  },
  '연결할 자리'() {
    assert.equal(endpoint({ platform: 'linux', env: { XDG_RUNTIME_DIR: '/run/user/1000' }, home: '/home/a' }), '/run/user/1000/music-on-desk.sock');
    assert.equal(endpoint({ platform: 'linux', env: {}, home: '/home/a' }), '/home/a/.config/music-on-desk/link.sock');
    assert.equal(endpoint({ platform: 'darwin', env: { XDG_RUNTIME_DIR: '/x' }, home: '/Users/a' }), '/Users/a/Library/Application Support/music on desk/link.sock');
    assert.match(endpoint({ platform: 'win32', env: {}, user: '하늘' }), /^\\\\\.\\pipe\\music-on-desk-[0-9a-f]{12}$/);
  },
  async '붙으면 상태와 대기열과 커버를 알린다'() {
    const h = await make(); live.add(h.link); assert.equal(h.link.status, 'none');
    const x = await join(h.at); await until(() => h.link.status === 'ok', 'hello'); assert.deepEqual(h.link.can, CAN);
    x.say({ t: 'state', track: T, playing: true, positionMs: 3000 }); await until(() => h.last('thumb'), '커버');
    const s = h.last('state');
    assert.deepEqual([s.id, s.status, s.title, s.artist, s.pos, s.end, s.next, s.prev, s.seek, s.app], ['a', 'Playing', '밤 산책', '하늘정원', 3000, 245000, true, true, true, 'extension']);
    assert.ok(Math.abs(Date.now() - s.at) < 1000); assert.equal(h.last('thumb').b64, 'QUJD'); assert.deepEqual(h.art, [T.cover]);
    x.say({ t: 'state', track: T, playing: false, positionMs: 4000 }); await until(() => h.last('state').status === 'Paused', '멈춤'); assert.equal(h.art.length, 1, '같은 커버는 다시 받지 않는다');
    x.say({ t: 'queue', index: 1, items: [{ ...T, at: 0 }, { ...T, id: 'b', at: 1 }] }); await until(() => h.link.items.length === 2, '대기열'); assert.deepEqual([h.link.index, h.link.items[1].id, h.link.items[1].at], [1, 'b', 1]);
    x.say({ t: 'state', track: null, playing: false, positionMs: 0 }); await until(() => h.last('state') === null, '곡 없음');
  },
  async '음량을 받고 바꾸라고 시킨다'() {
    const h = await make(); live.add(h.link); const x = await join(h.at); const st = async (extra) => { x.say({ t: 'state', track: { ...T, title: JSON.stringify(extra) }, playing: true, positionMs: 0, ...extra }); await until(() => h.last('state')?.title === JSON.stringify(extra), '상태'); return [h.last('state').volume, h.last('state').muted]; };
    assert.deepEqual(await st({ volume: 31, muted: true }), [31, true]); assert.deepEqual(await st({ volume: 0 }), [0, false]); assert.deepEqual(await st({}), [0, false], '옛 확장'); assert.deepEqual(await st({ volume: '9', muted: 'x' }), [0, false]); assert.deepEqual(await st({ volume: 900 }), [100, false]);
    x.c.answer = (m) => x.say({ t: 'reply', id: m.id, ok: true }); h.link.send('volume', 45); h.link.send('mute', true); h.link.send('mute', false); await until(() => x.got.length === 3, '명령'); assert.deepEqual(x.got.map((m) => [m.cmd, m.args]), [['volume', { value: 45 }], ['mute', { on: true }], ['mute', { on: false }]]);
  },
  async '셔플과 반복 상태를 받고 바꾸라고 시킨다'() {
    const h = await make(); live.add(h.link); const x = await join(h.at); const st = async (extra) => { x.say({ t: 'state', track: { ...T, title: JSON.stringify(extra) }, playing: true, positionMs: 0, ...extra }); await until(() => h.last('state')?.title === JSON.stringify(extra), '상태'); return [h.last('state').shuffle, h.last('state').repeat]; };
    assert.deepEqual(await st({ shuffle: true, repeat: 'one' }), [true, 'one']); assert.deepEqual(await st({}), [false, 'off'], '옛 확장'); assert.deepEqual(await st({ shuffle: 'x', repeat: 'constructor' }), [false, 'off']);
    x.c.answer = (m) => x.say({ t: 'reply', id: m.id, ok: true }); h.link.send('shuffle', true); h.link.send('repeat', 'all'); h.link.send('seek', 5); await until(() => x.got.length === 3, '명령'); assert.deepEqual(x.got.map((m) => [m.cmd, m.args]), [['shuffle', { on: true }], ['repeat', { mode: 'all' }], ['seek', { ms: 5 }]]);
  },
  async '커버는 유튜브 그림 주소만 받는다'() {
    const h = await make(); live.add(h.link); const x = await join(h.at);
    for (const cover of ['http://i.ytimg.com/a.jpg', 'https://evil.test/a.jpg', 'https://ytimg.com.evil.test/a.jpg', 'file:///etc/passwd', 'https://lh3.googleusercontent.com/z=w544']) x.say({ t: 'state', track: { ...T, id: cover, cover }, playing: true, positionMs: 0 });
    await until(() => h.art.length, '커버'); await wait(30); assert.deepEqual(h.art, ['https://lh3.googleusercontent.com/z=w544']);
  },
  async '요청과 응답을 짝짓는다'() {
    const h = await make(); live.add(h.link); const x = await join(h.at); await until(() => h.link.status === 'ok', 'hello');
    x.c.answer = (m) => setTimeout(() => x.say({ t: 'reply', id: m.id, ok: true, data: m.args.listId }), m.args.listId === 'A' ? 30 : 1);
    assert.deepEqual(await Promise.all([h.link.request('listTracks', { listId: 'A' }), h.link.request('listTracks', { listId: 'B' })]), ['A', 'B']);
    x.c.answer = (m) => x.say({ t: 'reply', id: m.id, ok: false, error: 'shape: gridRenderer' });
    await assert.rejects(h.link.request('lists'), /^Error: !YouTube Music이 바뀌어 목록을 읽지 못해요$/);
  },
  async '브라우저를 정해 시키면 그 브라우저에만 묻고, 끊겼으면 바로 알린다'() {
    const h = await make({ timeout: 5000 }); live.add(h.link); const x = await join(h.at); await until(() => h.link.status === 'ok', 'hello'); const c = h.link.cur, y = await join(h.at); await until(() => [...h.link.conns].filter((k) => k.ok).length === 2, '둘째'); y.say({ t: 'state', track: T, playing: true, positionMs: 0 }); await until(() => h.link.cur !== c, '옮겨 감');
    x.c.answer = (m) => x.say({ t: 'reply', id: m.id, ok: true, data: 'x' }); assert.equal(await h.link.request('listTracks', { next: 'A' }, c), 'x'); assert.equal(y.got.length, 0);
    x.c.destroy(); await until(() => h.link.conns.size === 1, '끊김'); const t0 = Date.now(); await assert.rejects(h.link.request('listTracks', { next: 'A' }, c), /응답하지 않아요/); assert.ok(Date.now() - t0 < 1000);
  },
  async '로그인하지 않았으면 그렇다고 알린다'() { const h = await make(); live.add(h.link); const x = await join(h.at); await until(() => h.link.status === 'ok', 'hello'); x.c.answer = (m) => x.say({ t: 'reply', id: m.id, ok: false, error: 'login' }); await assert.rejects(h.link.request('lists'), /^Error: !YouTube Music에 로그인하면 플레이리스트가 보여요$/); },
  '재생할 수 없는 곡과 플레이리스트 안의 자리를 함께 받는다'() { const t = (x) => track({ id: 'a', title: 'b', ...x }); assert.deepEqual([t({ off: true, set: 'S1' }).off, t({ off: true, set: 'S1' }).set, 'off' in t({ off: 1 }), 'set' in t({ set: 5 })], [true, 'S1', false, false]); },
  async '브라우저의 번호는 붙어 있는 동안만 안다'() {
    const h = await make(); live.add(h.link); const x = await join(h.at, { t: 'relay', pid: 4242 }); await wait(20); assert.deepEqual(h.link.pids, []); x.say({ t: 'hello', protocol: 1, version: '1', can: CAN }); await until(() => h.link.status === 'ok', 'hello'); assert.deepEqual(h.link.pids, [4242]);
    const y = await join(h.at, { t: 'relay', pid: 'x' }); y.say({ t: 'hello', protocol: 1, version: '1', can: CAN }); await wait(20); assert.deepEqual(h.link.pids, [4242]); x.c.destroy(); await until(() => !h.link.pids.length, '끊김');
  },
  async '대답이 없거나 끊기면 알려 준다'() {
    const h = await make(); live.add(h.link); await assert.rejects(h.link.request('lists'), /!YouTube Music이 응답하지 않아요/);
    const x = await join(h.at); await until(() => h.link.status === 'ok', 'hello');
    await assert.rejects(h.link.request('lists'), /!YouTube Music이 응답하지 않아요/);
    const long = h.link.request('listTracks', { listId: 'PL' }); setTimeout(() => x.say({ t: 'reply', id: x.got.at(-1).id, ok: true, data: [1] }), 200); assert.deepEqual(await long, [1], '긴 플레이리스트는 더 오래 기다린다');
    const t0 = Date.now(); await assert.rejects(h.link.request('listTracks', { listId: 'PL', next: 'A' }), /응답하지 않아요/); assert.ok(Date.now() - t0 < 300, '이어받는 한 묶음은 오래 기다리지 않는다');
    const p = h.link.request('lists'); x.c.destroy(); await assert.rejects(p, /!YouTube Music이 응답하지 않아요/);
  },
  async '끊기면 곡을 지우고, 다시 붙으면 이어진다'() {
    const h = await make(); live.add(h.link); let x = await join(h.at); x.say({ t: 'state', track: T, playing: true, positionMs: 0 }); await until(() => h.last('state'), '상태');
    x.c.destroy(); await until(() => h.last('state') === null && h.link.status === 'none', '끊김'); assert.deepEqual([h.link.items, h.link.can.lists], [[], false]);
    x = await join(h.at); x.say({ t: 'state', track: T, playing: true, positionMs: 0 }); await until(() => h.last('state')?.id === 'a' && h.link.status === 'ok', '다시 붙음');
  },
  async '브라우저가 둘이면 재생 중인 쪽을 따른다'() {
    const h = await make(); live.add(h.link); const a = await join(h.at), b = await join(h.at);
    a.say({ t: 'state', track: T, playing: true, positionMs: 0 }); await until(() => h.last('state')?.id === 'a', 'a');
    b.say({ t: 'state', track: { ...T, id: 'b' }, playing: false, positionMs: 0 }); await wait(40); assert.equal(h.last('state').id, 'a');
    h.link.send('pause'); await until(() => a.got.length === 1, '명령'); assert.equal(b.got.length, 0);
    b.say({ t: 'state', track: { ...T, id: 'b' }, playing: true, positionMs: 0 }); a.say({ t: 'state', track: T, playing: false, positionMs: 0 }); await until(() => h.last('state').id === 'b', 'b');
    b.c.destroy(); await until(() => h.last('state')?.id === 'a', '남은 쪽');
  },
  async '규격 버전이 다르면 쓰지 않고 알린다'() {
    const h = await make(); live.add(h.link); const x = await join(h.at, { t: 'hello', protocol: 2, version: '9', can: CAN }); await until(() => h.link.status === 'old', 'old');
    x.say({ t: 'state', track: T, playing: true, positionMs: 0 }); await wait(40); assert.deepEqual([h.link.can.lists, h.last('state')], [false, undefined]); await assert.rejects(h.link.request('lists'));
  },
  async '폴더의 확장보다 옛 코드가 돌고 있으면 알리고, 스스로 바꿀 수 있는 것에는 바꾸라고 한다'() {
    const run = async (extension, more, rpm) => { const h = await make({ extension, rpm }); live.add(h.link); const x = await join(h.at, { t: 'hello', protocol: 1, version: '1.1.0', can: CAN, ...more }); await until(() => h.link.status === 'ok', 'hello'); await wait(20); return [h.link.stale, x.got.map((m) => m.cmd)]; };
    assert.deepEqual(await run('1.1.0', { code: '1.0.9' }), ['self', ['update']]); assert.deepEqual(await run('1.1.0', {}), ['hand', []], '1.0.0까지는 코드의 버전을 알려 주지 않았고 바꾸라는 말도 모른다');
    for (const [folder, more] of [['1.1.0', { code: '1.1.0' }], ['1.1.0', { code: '1.2.0' }], ['1.0.0', {}], [null, { code: '1.0.0' }], [undefined, {}]]) assert.deepEqual(await run(folder, more), ['', []], `${folder} ${more.code}`);
    // rpm이 깔아 준 확장은 탭을 닫아도 새로 고쳐도 바뀌지 않는다
    for (const [code, want] of [['1.1.0', 'rpm'], [undefined, 'rpm'], ['1.2.0', ''], ['1.2.0.1', ''], ['1.3.0', '']]) assert.deepEqual(await run(null, { code }, '1.2.0'), [want, []], `rpm ${code}`);
    assert.deepEqual(await run('1.1.0', { code: { a: 1 } }), ['hand', []]); const h = await make({ extension: '1.1.0' }); live.add(h.link); assert.equal(h.link.stale, '', '아무도 안 붙었을 때');
  },
  async '모르는 메시지와 잘못된 형식은 버린다'() {
    const h = await make(); live.add(h.link); const x = await join(h.at); await until(() => h.link.status === 'ok', 'hello');
    for (const m of [null, 3, [], { t: 'what' }, { t: 'state', track: 'x' }, { t: 'state', track: { id: 5, title: {} }, playing: 1 }, { t: 'queue', items: 'no' }, { t: 'reply', id: 999, ok: true }]) x.say(m);
    x.say({ t: 'queue', index: 0, items: [{ id: 'q', title: 'ok', at: 0, cover: 'javascript:1', durationMs: 'x' }, { nope: 1 }] }); await until(() => h.link.items.length, '대기열');
    assert.deepEqual(h.link.items, [{ id: 'q', title: 'ok', artist: '', durationMs: 0, cover: null, at: 0 }]); assert.equal(h.link.status, 'ok');
    x.c.write(Buffer.from([255, 255, 255, 255])); await until(() => h.link.status === 'none', '너무 큰 메시지면 끊는다');
  },
  async '재생 조작을 보내고, 듣지 않으면 실제 상태로 되돌린다'() {
    const h = await make(); live.add(h.link); assert.throws(() => h.link.send('play'), /!YouTube Music이 켜져 있지 않아요/);
    const x = await join(h.at); x.say({ t: 'state', track: T, playing: true, positionMs: 0 }); await until(() => h.last('state'), '상태'); const k = h.ev.length;
    h.link.send('seek', 5000); h.link.send('next'); await until(() => x.got.length === 2, '명령'); assert.deepEqual(x.got.map((m) => [m.cmd, m.args]), [['seek', { ms: 5000 }], ['next', {}]]);
    await until(() => h.ev.length > k && h.ev.at(-1)[0] === 'state', '되돌림');
  },
  async '비정상으로 꺼져 남은 소켓이 있어도 켜지고, 나만 쓸 수 있다'() {
    if (WIN) return;
    const at = place(); const c = spawn(process.execPath, ['-e', `require('net').createServer().listen(${JSON.stringify(at)}, () => process.kill(process.pid, 'SIGKILL'))`]); await new Promise((r) => c.on('exit', r)); assert.ok(fs.existsSync(at));
    const h = await make({ path: at }); live.add(h.link); await join(at); assert.equal(fs.statSync(at).mode & 0o777, 0o600);
    const other = await make({ path: at }); live.add(other.link); await join(at); await until(() => h.link.conns.size === 2, '이미 켜진 앱의 자리는 뺏지 않는다'); assert.equal(other.link.conns.size, 0);
  },
  async '끄면 자리를 비운다'() { const h = await make(); await join(h.at); h.link.stop(); await assert.rejects(join(h.at)); },
  async '중계는 받은 바이트를 양쪽으로 그대로 넘긴다'() {
    const h = await make(); live.add(h.link);
    const c = spawn(process.execPath, [path.join(__dirname, '../player/ythost.js'), 'chrome-extension://x/'], { env: { ...process.env, MOD_LINK: h.at } }); const got = []; c.stdout.on('data', decoder((m) => got.push(m), () => assert.fail()));
    c.stdin.write(encode({ t: 'hello', protocol: 1, version: '1', can: CAN })); c.stdin.write(encode({ t: 'state', track: { ...T, title: '큰'.repeat(400) }, playing: true, positionMs: 0 })); await until(() => h.last('state'), '중계 상태'); assert.deepEqual(h.link.pids, [process.pid], '어느 브라우저가 띄웠는지 알려 준다');
    h.link.send('pause'); await until(() => got.length === 1, '중계 명령'); assert.equal(got[0].cmd, 'pause');
    const out = new Promise((r) => c.on('exit', r)); c.stdin.end(); assert.equal(await out, 0); await until(() => h.link.status === 'none', '끊김');
  },
  async '앱이 꺼져 있으면 중계는 바로 끝나고, 앱이 꺼지면 따라 꺼진다'() {
    const go = (at) => spawn(process.execPath, [path.join(__dirname, '../player/ythost.js')], { env: { ...process.env, MOD_LINK: at } });
    assert.equal(await new Promise((r) => go(place()).on('exit', r)), 1);
    const h = await make(), c = go(h.at), out = new Promise((r) => c.on('exit', r)); await until(() => h.link.conns.size, '붙음'); h.link.stop(); assert.equal(await out, 0);
  }
};
(async () => {
  let bad = 0;
  for (const [name, fn] of Object.entries(tests)) { try { await fn(); } catch (e) { bad++; console.error('FAIL ', name, '\n     ', e.message.split('\n').slice(0, 14).join('\n      ')); } }
  for (const l of live) l.stop();
  fs.rmSync(dir, { recursive: true, force: true });
  if (!bad) console.log(`PASS  확장 연결 · 중계 (${Object.keys(tests).length}개)`);
  process.exit(bad ? 1 : 0);
})();
