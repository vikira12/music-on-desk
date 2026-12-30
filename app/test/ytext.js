// Chrome 확장의 이어 주기(page·content·worker)와 .crx 묶기를 확인한다. Chrome은 흉내 낸다
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const EXT = path.join(__dirname, '../../extension');
const { createAdapter } = require('../../extension/adapter');
const { startPage } = require('../../extension/page');
const { startContent } = require('../../extension/content');
const { startWorker, pickTab, CODE } = require('../../extension/worker');
const { buildCrx, extensionId } = require('../../release/crx');
const { page, plain } = require('./fixtures/ytm');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const event = () => { const f = []; return { addListener: (x) => f.push(x), fire: (...a) => f.slice().forEach((x) => x(...a)) }; };
function pipe() { // 이어진 포트 한 쌍
  const mk = () => ({ onMessage: event(), onDisconnect: event(), dead: false }), a = mk(), b = mk();
  for (const [x, y] of [[a, b], [b, a]]) { x.postMessage = (m) => { if (x.dead) throw new Error('끊긴 포트'); const c = structuredClone(m); queueMicrotask(() => !y.dead && y.onMessage.fire(c)); }; x.disconnect = () => { if (x.dead) return; x.dead = y.dead = true; queueMicrotask(() => y.onDisconnect.fire(y)); }; }
  return [a, b];
}
// 흉내 낸 Chrome. app: 앱 쪽에서 본 네이티브 연결들. up: 앱이 켜져 있는지
function browser() {
  const b = { shown: [], renewed: 0, tabs: 0, up: true, app: [], tries: 0, alarms: new Map(), onAlarm: event(), onConnect: event() };
  b.chrome = { runtime: { id: 'x', lastError: undefined, getManifest: () => ({ version: '1.2.3' }), reload: () => { b.renewed++; }, onConnect: b.onConnect,
    connectNative: (name) => { assert.equal(name, 'io.github.music_on_desk'); b.tries++; const [w, app] = pipe(); app.got = []; app.onMessage.addListener((m) => app.got.push(m)); if (b.up) b.app.push(app); else app.disconnect(); return w; } },
    alarms: { create: (n, o) => b.alarms.set(n, o), clear: (n) => b.alarms.delete(n), onAlarm: b.onAlarm },
    tabs: { update: async (id, o) => { if (b.gone) throw new Error('No tab'); b.shown.push(['tab', id, o]); return { id, windowId: 70 + id }; } }, windows: { update: async (id, o) => { b.shown.push(['window', id, o]); } } };
  startWorker(b.chrome, 30);
  // 탭 하나: 페이지 → content → worker
  b.tab = (opts) => {
    const w = page(opts), bus = new EventTarget(), win = Object.assign(w, { location: { origin: 'https://music.youtube.com' }, setInterval: (f) => { w.tick = f; return 0; }, addEventListener: (n, f) => bus.addEventListener(n, f), postMessage: (data, origin) => { assert.equal(origin, 'https://music.youtube.com'); queueMicrotask(() => bus.dispatchEvent(Object.assign(new Event('message'), { data: structuredClone(data), source: win, origin }))); } });
    const rt = { id: 'x', connect: () => { const [c, k] = pipe(); k.sender = { tab: { id: w.tabId = w.tabId || ++b.tabs } }; w.port = c; queueMicrotask(() => b.onConnect.fire(k)); return c; } };
    startContent(win, { runtime: rt }, 5); startPage(win, (x) => createAdapter(x, { settle: 1, kick: 1 }));
    w.poke = () => { for (const f of w.subs) f(); }; w.rt = rt; w.close = () => { rt.id = undefined; w.port.disconnect(); };
    return w;
  };
  b.last = (t) => b.app.at(-1).got.filter((m) => m.t === t).at(-1);
  return b;
}
const manifest = () => JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));
const tests = {
  '조종할 탭: 재생 중인 탭, 없으면 마지막에 쓴 탭'() {
    assert.equal(pickTab(new Map()), null);
    assert.equal(pickTab(new Map([['a', { playing: false, at: 9 }], ['b', { playing: true, at: 1 }]])), 'b');
    assert.equal(pickTab(new Map([['a', { playing: false, at: 1 }], ['b', { playing: false, at: 2 }]])), 'b');
  },
  async '페이지를 열면 앱에 인사, 상태, 대기열을 보낸다'() {
    const b = browser(); b.tab(); await wait(20);
    assert.deepEqual(b.last('hello'), { t: 'hello', protocol: 1, version: '1.2.3', code: CODE, can: { queue: true, playQueue: true, lists: true, playList: true, shuffle: true, repeat: true, volume: true } });
    assert.deepEqual([b.last('state').track.id, b.last('state').playing, b.last('queue').index, b.last('queue').items.length], ['a', true, 0, 3]);
    assert.equal(b.app.at(-1).got[0].t, 'hello');
  },
  async '바뀔 때만 대기열을 다시 보낸다'() {
    const b = browser(), w = b.tab(); await wait(20); const count = () => b.app[0].got.filter((m) => m.t === 'queue').length, n = count();
    w.poke(); await wait(10); assert.equal(count(), n); w.st.queue.items = [plain('z', '새 곡')]; w.poke(); await wait(10); assert.deepEqual([count(), b.last('queue').items[0].id], [n + 1, 'z']);
  },
  async '앱이 시킨 일을 하고 대답한다'() {
    const b = browser(), w = b.tab(); await wait(20); const app = b.app[0];
    app.postMessage({ id: 1, cmd: 'playQueue', args: { index: 2, trackId: 'c' } }); app.postMessage({ id: 2, cmd: 'lists', args: {} }); app.postMessage({ id: 3, cmd: 'seek', args: { ms: 2000 } }); await wait(20);
    const r = Object.fromEntries(app.got.filter((m) => m.t === 'reply').map((m) => [m.id, m]));
    assert.deepEqual([r[1].ok, r[1].data, r[2].data.length, r[3].ok], [true, { ok: true }, 3, true]); assert.ok(w.log.includes('seek 2') && w.log.some((x) => x.payload === 2));
  },
  async '곡 목록은 앱이 바라면 한 묶음씩, 아니면 전처럼 한꺼번에 준다'() {
    const b = browser(); b.tab(); await wait(20); const ask = async (args) => { b.app[0].postMessage({ id: 1, cmd: 'listTracks', args: { listId: 'PLwork', ...args } }); await wait(20); return b.last('reply').data; };
    const one = await ask({ page: true }), two = await ask({ page: true, next: one.next }); assert.deepEqual([one.tracks.length, one.next, two.tracks.length, two.next], [100, 'T1', 38, null]); assert.equal((await ask({})).length, 138);
  },
  async '계정 이름을 알려 주고, 로그인하지 않았으면 비운다'() {
    const ask = async (opts) => { const b = browser(); b.tab(opts); await wait(20); b.app[0].postMessage({ id: 1, cmd: 'account', args: {} }); await wait(20); return b.last('reply'); };
    assert.deepEqual((await ask()).data, { name: '하늘', handle: '@haneul', photo: 'https://yt3.ggpht.com/a' }); const out = await ask({ fetch: () => ({ actions: [] }) }); assert.deepEqual([out.ok, out.data], [true, null]);
  },
  async '열려 있는 탭을 앞으로 가져온다'() {
    const b = browser(), w = b.tab(); await wait(20); b.app[0].postMessage({ id: 1, cmd: 'show', args: {} }); await wait(20); assert.deepEqual([b.shown, b.last('reply'), w.log], [[['tab', 1, { active: true }], ['window', 71, { focused: true }]], { t: 'reply', id: 1, ok: true, data: null }, []]);
    b.gone = true; b.app[0].postMessage({ id: 2, cmd: 'show', args: {} }); await wait(20); assert.deepEqual([b.last('reply').id, b.last('reply').ok], [2, false]);
  },
  async '플레이리스트를 틀 때 누른 자리를 넘긴다'() { const b = browser(), w = b.tab(); await wait(20); b.app[0].postMessage({ id: 1, cmd: 'playList', args: { listId: 'PL', trackId: 'v1', setId: 'S1' } }); await wait(20); assert.equal(w.log[0].watchEndpoint.playlistSetVideoId, 'S1'); },
  async '음량과 음소거를 바꾸면 바로 알린다'() {
    const b = browser(), w = b.tab(); await wait(20); assert.deepEqual([b.last('state').volume, b.last('state').muted], [31, false]);
    b.app[0].postMessage({ id: 1, cmd: 'volume', args: { value: 45 } }); await wait(20); w.poke(); await wait(10); assert.deepEqual([b.last('state').volume, b.last('state').muted], [45, false]);
    b.app[0].postMessage({ id: 2, cmd: 'mute', args: { on: true } }); await wait(20); w.poke(); await wait(10); assert.deepEqual([b.last('state').volume, b.last('state').muted, b.last('reply').ok], [45, true, true]);
  },
  async '대기열의 속이 늦게 생겨도 그때부터 바뀐 것을 알린다'() {
    const b = browser(), w = b.tab({ late: true }); await wait(20); assert.equal(b.last('hello').can.volume, false);
    w.ready(); w.tick(); await wait(20); assert.deepEqual([b.last('hello').can.volume, b.last('state').volume, w.subs.size], [true, 31, 1]);
    w.st.player = { volume: 45, muted: false }; w.poke(); await wait(20); assert.equal(b.last('state').volume, 45);
    w.tick(); assert.equal(w.subs.size, 1, '그대로면 다시 붙지 않는다');
  },
  async '셔플과 반복을 바꾸면 바로 알린다'() {
    const b = browser(), w = b.tab(); await wait(20); assert.deepEqual([b.last('state').shuffle, b.last('state').repeat], [false, 'off']);
    b.app[0].postMessage({ id: 1, cmd: 'shuffle', args: { on: true } }); b.app[0].postMessage({ id: 2, cmd: 'repeat', args: { mode: 'one' } }); await wait(20); w.poke(); await wait(10);
    assert.deepEqual([b.last('state').shuffle, b.last('state').repeat, b.last('reply').ok], [true, 'one', true]);
  },
  async '모르는 명령과 실패는 오류로 대답한다'() {
    const b = browser(); b.tab({ fetch: () => ({}) }); await wait(20); const app = b.app[0];
    app.postMessage({ id: 1, cmd: 'constructor', args: {} }); app.postMessage({ id: 2, cmd: 'lists', args: {} }); app.postMessage({ id: 3, cmd: 'subscribe', args: {} }); await wait(20);
    const r = app.got.filter((m) => m.t === 'reply'); assert.equal(r.length, 3); assert.ok(r.every((m) => m.ok === false)); assert.match(r.find((m) => m.id === 2).error, /^shape/);
  },
  async '탭이 둘이면 재생 중인 탭에만 시킨다'() {
    const b = browser(), one = b.tab({ state: 2 }), two = b.tab({ state: 1, video: 'c' }); await wait(20); const app = b.app[0];
    assert.equal(b.app.length, 1, '앱과의 연결은 하나'); assert.equal(b.last('state').track.id, 'c');
    app.postMessage({ id: 1, cmd: 'pause', args: {} }); await wait(10); assert.deepEqual([one.log.includes('pause'), two.log.includes('pause')], [false, true]);
    two.player.state = 2; two.poke(); await wait(10); one.player.state = 1; one.poke(); await wait(10); assert.equal(b.last('state').track.id, 'a');
    one.close(); await wait(10); assert.equal(b.last('state').track.id, 'c', '닫으면 남은 탭');
  },
  async '앱이 꺼졌다 켜지면 다시 붙어 처음부터 알려 준다'() {
    const b = browser(); b.up = false; b.tab(); await wait(20); assert.equal(b.app.length, 0); assert.deepEqual([...b.alarms.values()], [{ periodInMinutes: 0.5 }]);
    b.up = true; b.onAlarm.fire({ name: 'retry' }); await wait(20); assert.deepEqual([...new Set(b.app[0].got.map((m) => m.t))], ['hello', 'queue', 'state']); assert.equal(b.alarms.size, 0);
    b.app[0].disconnect(); await wait(10); assert.equal(b.alarms.size, 1); b.onAlarm.fire({ name: 'retry' }); await wait(20); assert.equal(b.app[1].got[0].t, 'hello');
  },
  async '탭이 모두 닫히면 연결을 끊고 다시 시도하지 않는다'() {
    const b = browser(), w = b.tab(); await wait(20); w.close(); await wait(20); assert.ok(b.app[0].dead); assert.equal(b.alarms.size, 0); const n = b.tries; b.onAlarm.fire({ name: 'retry' }); await wait(10); assert.equal(b.tries, n);
  },
  async '확장의 뒤쪽이 쉬었다 깨어나도 탭이 다시 붙는다'() {
    const b = browser(), w = b.tab(); await wait(20); const old = w.port; old.disconnect(); old.onDisconnect.fire(old); await wait(30); assert.notEqual(w.port, old); assert.equal(b.last('state').track.id, 'a');
  },
  async '폴더에 새 확장이 오면 탭이 모두 닫힌 뒤에 새로 읽는다'() {
    const b = browser(), w = b.tab(), v = b.tab(); await wait(20); b.app[0].postMessage({ cmd: 'update' }); await wait(60); assert.equal(b.renewed, 0, '열려 있는 탭은 끊지 않는다'); assert.ok(!b.last('reply') && !w.log.length);
    w.close(); await wait(60); assert.equal(b.renewed, 0, '하나가 남았다'); v.close(); await wait(10); const x = b.tab(); await wait(60); assert.equal(b.renewed, 0, '새로고침이면 곧 다시 붙는다'); x.close(); await wait(60); assert.equal(b.renewed, 1);
    const c = browser(), y = c.tab(); await wait(20); y.close(); await wait(60); assert.equal(c.renewed, 0, '새 확장이 없으면 그대로');
  },
  '확장 코드에 적힌 버전을 배포할 때 앱 버전으로 바꾼다'() {
    const sh = fs.readFileSync(path.join(EXT, '..', 'release.sh'), 'utf8'), text = fs.readFileSync(path.join(EXT, 'worker.js'), 'utf8'); assert.deepEqual([manifest().version, CODE], Array(2).fill(require('../package.json').version), '소스의 확장도 앱과 같은 버전으로 적는다'); assert.ok(text.includes(`\nconst CODE = '${CODE}';\n`)); assert.ok(sh.includes(`"s/^const CODE = '.*'/const CODE = '$ext_ver'/"`));
  },
  '권한은 두 가지, 사이트는 하나뿐'() {
    const m = manifest(); assert.deepEqual([m.manifest_version, m.permissions, m.host_permissions, m.optional_permissions, m.minimum_chrome_version], [3, ['nativeMessaging', 'alarms'], undefined, undefined, '111']);
    assert.deepEqual([...new Set(m.content_scripts.flatMap((c) => c.matches))], ['https://music.youtube.com/*']);
    for (const f of [...m.content_scripts.flatMap((c) => c.js), m.background.service_worker, ...Object.values(m.icons)]) assert.ok(fs.existsSync(path.join(EXT, f)), f);
  },
  '.crx를 묶으면 서명이 맞고 ID가 같다'() {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }), der = publicKey.export({ type: 'spki', format: 'der' }), zip = Buffer.from('PK 흉내');
    const crx = buildCrx(zip, privateKey.export({ type: 'pkcs8', format: 'pem' }));
    assert.deepEqual([crx.toString('latin1', 0, 4), crx.readUInt32LE(4)], ['Cr24', 3]); const h = crx.subarray(12, 12 + crx.readUInt32LE(8)); assert.deepEqual(crx.subarray(12 + h.length), zip);
    // protobuf를 다시 읽는다
    const read = (b) => { const out = {}; let i = 0; const v = () => { let r = 0, s = 0, x; do { x = b[i++]; r += (x & 127) * 2 ** s; s += 7; } while (x & 128); return r; }; while (i < b.length) { const k = v(), n = v(); out[k >> 3] = b.subarray(i, i + n); i += n; } return out; };
    const top = read(h), proof = read(top[2]), signed = top[10000], len = Buffer.alloc(4); len.writeUInt32LE(signed.length);
    assert.deepEqual(proof[1], der); assert.ok(crypto.verify('sha256', Buffer.concat([Buffer.from('CRX3 SignedData\0'), len, signed, zip]), publicKey, proof[2]));
    const id = read(signed)[1].toString('hex').replace(/./g, (c) => String.fromCharCode(97 + parseInt(c, 16))); assert.equal(id, extensionId(der)); assert.match(id, /^[a-p]{32}$/);
  }
};
(async () => {
  let bad = 0;
  for (const [name, fn] of Object.entries(tests)) { try { await fn(); } catch (e) { bad++; console.error('FAIL ', name, '\n     ', e.stack.split('\n').slice(0, 14).join('\n      ')); } }
  if (!bad) console.log(`PASS  Chrome 확장 · .crx (${Object.keys(tests).length}개)`);
  process.exit(bad ? 1 : 0);
})();
