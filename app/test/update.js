// 자동 업데이트를 확인한다: 받아 둔 버전 고르기(versions.js), 찾아서 받기(update.js와 release/update.js), 켜고 되돌리기(boot.js)
// 배포 페이지는 이 PC에 잠깐 띄운 서버로 흉내 내고 서명도 시험용 키로 한다
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const http = require('node:http');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const versions = require('../versions');
const { Updater, KEY } = require('../update');
const release = require('../../release/update');

const APP = path.join(__dirname, '..'), REPO = path.join(APP, '..');
const top = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mod update '한글' "))); // Mac의 임시 폴더는 다른 자리를 가리키는 링크다
let n = 0;
const room = (name) => { const d = path.join(top, String(++n), name); fs.mkdirSync(d, { recursive: true }); return d; };
const put = (dir, files) => { for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); } return dir; };
const code = (version, runtimes = [45], more = {}) => ({ 'package.json': JSON.stringify({ version, runtimes }), 'main.js': '// ' + version, ...more });
const have = (root, ...list) => { for (const v of list) put(path.join(root, v), code(v)); return root; };
const quiet = async (fn) => { const { error } = console, said = []; console.error = (...a) => said.push(a.join(' ')); try { await fn(); } finally { console.error = error; } return said.join('\n'); };

const keys = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }), PEM = keys.privateKey.export({ type: 'pkcs8', format: 'pem' }), PUB = keys.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
// 흉내 낸 배포 페이지. files: 주소 → 내용
async function site(files = {}) {
  const asked = [], s = http.createServer((q, r) => { asked.push(q.url); const b = files[q.url]; r.writeHead(b === undefined ? 404 : typeof b === 'number' ? b : 200); r.end(typeof b === 'number' ? '' : b); });
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
  live.push(s);
  return { files, asked, base: `http://127.0.0.1:${s.address().port}` };
}
const live = [];
// 한 버전을 배포한다
function publish(web, version, { runtimes, more, pem = PEM } = {}) {
  const out = room('out'), r = release.build(put(room('app'), code(version, runtimes, more)), pem, out);
  web.files['/latest/download/update.json'] = fs.readFileSync(path.join(out, 'update.json'));
  web.files[`/download/v${version}/${r.file}`] = fs.readFileSync(path.join(out, r.file));
  return r;
}
// 서명은 맞지만 묶음의 내용이 이상한 것
function publishRaw(web, version, files, info = {}) {
  const buf = zlib.gzipSync(JSON.stringify(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, Buffer.from(v).toString('base64')])))), file = `update-${version}.gz`;
  web.files['/latest/download/update.json'] = release.sign({ version, file, sha256: crypto.createHash('sha256').update(buf).digest('hex'), runtimes: [45], ...info }, PEM);
  web.files[`/download/v${version}/${file}`] = buf;
}
function updater(web, version = '1.0.0', more = {}) {
  const u = new Updater({ root: path.join(room('data'), 'update'), version, base: web.base, key: PUB, major: 45, ...more });
  u.seen = []; u.on('change', (s) => u.seen.push(s.state));
  return u;
}

const stop = global.clearInterval; global.clearInterval = (x) => (x?.stop ? x.stop() : stop(x)); // 아래의 흉내 낸 시계도 멈출 수 있게
// boot.js를 흉내 낸 Electron으로 켠다. main.js가 하는 일은 global.booted에 적힌다. 다시 켜기는 운영체제마다 다르므로(리눅스는 셸을 띄운다) 어디서 시험하든 끝까지 Mac인 척한다
// 진짜로 다시 켜면 이 시험이 스스로를 끝없이 띄우므로 프로그램도 띄우지 못하게 막는다. shell: 막지 않음
const OS = process.platform, only = (os) => Object.defineProperty(process, 'platform', { value: os });
function start(place, { packaged = true, main = '', lock = true, platform = 'darwin', shell = false } = {}) {
  const app = Object.assign(new EventEmitter(), { isPackaged: packaged, dir: place.data, log: [], getPath: (k) => (k === 'userData' ? app.dir : place.appData), setPath: (k, v) => { app.dir = v; }, whenReady: () => Promise.resolve(), hasSingleInstanceLock: () => lock, relaunch: () => app.log.push('relaunch'), quit: () => { app.log.push('quit'); app.emit('quit'); } });
  const load = Module._load, every = global.setInterval, res = process.resourcesPath, t = { app, tick: null };
  Module._load = (id, ...r) => (id === 'electron' ? { app, shell: {} } : id === 'node:child_process' && !shell ? { spawn() { throw new Error('시험이 프로그램을 띄우려 함'); } } : load(id, ...r));
  only(platform); process.resourcesPath = place.app;
  global.setInterval = (f) => { t.tick = f; return { stop: () => { t.tick = null; } }; };
  global.booted = [];
  put(place.app, { 'main.js': 'global.booted.push("깔린 것");' + main });
  for (const f of Object.keys(require.cache)) if (f.startsWith(top)) delete require.cache[f];
  t.end = () => { Module._load = load; global.setInterval = every; process.resourcesPath = res; };
  const before = process.listeners('uncaughtException');
  t.crash = () => process.listeners('uncaughtException').filter((f) => !before.includes(f));
  try { require(path.join(place.app, 'boot.js')); } catch (e) { t.end(); throw e; }
  return new Promise((ok) => setImmediate(() => ok(t)));
}
function installed(version = '1.0.0') {
  const appData = room('appData'), dir = path.join(appData, '..', 'app'), data = path.join(appData, 'music on desk');
  put(dir, code(version)); for (const f of ['boot.js', 'versions.js', 'desktop.js']) fs.copyFileSync(path.join(APP, f), path.join(dir, f));
  return { app: dir, appData, data, root: (d = data) => path.join(d, 'update') };
}
const NOW = parseInt(process.versions.electron || '45', 10), realElectron = Object.getOwnPropertyDescriptor(process.versions, 'electron');
const say = (v) => `global.booted.push("${v}");`;

const tests = {
  '버전을 숫자로 견준다'() {
    for (const [a, b] of [['1.0.1', '1.0.0'], ['1.10.0', '1.9.9'], ['2.0.0', '1.99.99'], ['0.3.9.1', '0.3.9']]) assert.deepEqual([versions.newer(a, b), versions.newer(b, a)], [true, false], `${a} > ${b}`);
    assert.equal(versions.newer('1.0.0', '1.0.0'), false);
  },
  '켤 버전: 깔린 것보다 새것 가운데 가장 새것'() {
    const root = have(room('update'), '0.9.0', '1.0.0', '1.0.9', '1.0.10');
    assert.equal(versions.pick(root, '1.0.0', 45), '1.0.10'); assert.equal(versions.pick(root, '1.0.10', 45), null, '직접 새로 깔면 깔린 것'); assert.equal(versions.pick(path.join(root, '없음'), '1.0.0', 45), null);
    assert.equal(versions.pick(root, '1.0.0', 46), null, '이 Electron에서 돌 수 없는 것은 켜지 않는다');
  },
  '온전하지 않은 버전은 켜지 않는다'() {
    const root = have(room('update'), '1.0.1'); put(path.join(root, '1.0.5'), code('1.0.4')); put(path.join(root, '1.0.6'), { 'package.json': '{' }); put(path.join(root, '1.0.7'), { ...code('1.0.7'), 'main.js': '' }); put(path.join(root, '.new-1.0.8'), code('1.0.8')); put(path.join(root, '1.0.9'), { 'package.json': JSON.stringify({ version: '1.0.9' }), 'main.js': '//' });
    assert.equal(versions.pick(root, '1.0.0', 45), '1.0.1');
  },
  '두 번 켜 봐도 안 되면 치우고 그다음 것을 켠다'() {
    const root = have(room('update'), '1.0.1', '1.0.2');
    versions.begin(root, '1.0.2'); assert.equal(versions.pick(root, '1.0.0', 45), '1.0.2', '한 번은 다시 해 본다'); versions.begin(root, '1.0.2');
    assert.equal(versions.pick(root, '1.0.0', 45), '1.0.1'); assert.deepEqual([versions.isBad(root, '1.0.2'), fs.existsSync(path.join(root, '1.0.2')), versions.tried(root, '1.0.2')], [true, false, 0]);
  },
  '잘 켜졌으면 옛 버전과 받다 만 것을 지운다'() {
    const root = have(room('update'), '1.0.1', '1.0.2', '1.0.3'); fs.mkdirSync(path.join(root, '1.0.0.bad')); fs.mkdirSync(path.join(root, '1.0.4.bad')); fs.mkdirSync(path.join(root, '.new-1.0.3')); versions.begin(root, '1.0.2'); versions.settle(root); versions.tidy(root, '1.0.2');
    assert.deepEqual(fs.readdirSync(root).sort(), ['1.0.2', '1.0.3', '1.0.4.bad']);
    versions.tidy(path.join(root, '없음'), '1.0.2');
  },
  '확장과 같은 키로 서명을 확인하고, 지금 쓰는 Electron에서 돌 수 있다고 적혀 있다'() {
    const p = require('../package.json'); assert.equal(KEY, JSON.parse(fs.readFileSync(path.join(REPO, 'extension/manifest.json'), 'utf8')).key); assert.ok(p.runtimes.includes(parseInt(p.devDependencies.electron, 10))); assert.equal(p.main, 'boot.js');
  },
  '새로 만든 파일이 꾸러미에서 빠지지 않는다'() {
    const files = fs.readdirSync(APP).filter((f) => f.endsWith('.js'));
    for (const s of ['release.sh', 'app/run.sh']) { const list = /for f in (main\.js[^;]*);/.exec(fs.readFileSync(path.join(REPO, s), 'utf8'))[1].split(' '); assert.deepEqual(files.filter((f) => !list.includes(f)), [], s); }
  },
  async '새 버전을 받아 둔다'() {
    const web = await site(), u = updater(web); publish(web, '1.0.1', { more: { 'player/a-b.js': '한글', 'renderer/fonts/x.woff2': Buffer.from([0, 255, 1]), 'assets/tray@2x.png': 'png', 'extension/manifest.json': '{}' } });
    await u.check(); assert.deepEqual([u.state, u.seen], [{ state: 'ready', version: '1.0.1' }, ['checking', 'loading', 'ready']]);
    const dir = path.join(u.root, '1.0.1'); assert.deepEqual(fs.readdirSync(u.root), ['1.0.1']); assert.equal(fs.readFileSync(path.join(dir, 'player/a-b.js'), 'utf8'), '한글'); assert.deepEqual([...fs.readFileSync(path.join(dir, 'renderer/fonts/x.woff2'))], [0, 255, 1]);
    assert.equal(versions.pick(u.root, '1.0.0', 45), '1.0.1');
    const asked = web.asked.length; await u.check(); assert.deepEqual([web.asked.length - asked, u.seen.length], [1, 3], '받아 둔 것은 다시 받지 않고 화면도 그대로');
    const again = new Updater({ root: u.root, version: '1.0.0', base: web.base, key: PUB, major: 45 }); await again.check(); assert.deepEqual([again.state.state, web.asked.filter((x) => x.endsWith('.gz')).length], ['ready', 1], '앱을 다시 켜도 마찬가지');
  },
  async '받아 둔 뒤에 더 새것이 나오면 그것도 받는다'() {
    const web = await site(), u = updater(web); publish(web, '1.0.1'); await u.check(); publish(web, '1.0.2'); await u.check(); assert.deepEqual([u.state, versions.pick(u.root, '1.0.0', 45)], [{ state: 'ready', version: '1.0.2' }, '1.0.2']);
    web.files['/latest/download/update.json'] = 500; await quiet(() => u.check()); assert.equal(u.state.state, 'ready', '그 뒤에 못 찾아도 받아 둔 것은 그대로');
  },
  async '새 버전이 없으면 최신'() {
    const web = await site(); for (const v of [null, '0.9.9', '1.0.0']) { if (v) publish(web, v); const u = updater(web); await u.check(); assert.deepEqual([u.state.state, fs.existsSync(u.root), u.at > 0], ['latest', false, true], String(v)); }
  },
  async '직접 받아야 하는 버전과 켜지지 않던 버전은 받지 않는다'() {
    const web = await site(); publish(web, '1.1.0', { runtimes: [46] }); const u = updater(web); await u.check(); assert.deepEqual([u.state, web.asked.length], [{ state: 'manual', version: '1.1.0' }, 1]);
    publish(web, '1.0.1'); const w = updater(web); versions.fail(w.root, '1.0.1'); await w.check(); assert.deepEqual([w.state, web.asked.length], [{ state: 'failed', version: '1.0.1' }, 2]);
  },
  async '서명이 다르거나 내용이 바뀌었으면 쓰지 않는다'() {
    const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }), at = '/latest/download/update.json';
    const cases = {
      '다른 키': (w) => publish(w, '1.0.1', { pem: other }),
      '버전만 고침': (w) => { publish(w, '1.0.1'); w.files[at] = String(w.files[at]).replace('1.0.1', '1.0.2'); },
      '서명 없음': (w) => { publish(w, '1.0.1'); w.files[at] = JSON.stringify({ body: JSON.parse(w.files[at]).body, sig: '' }); },
      '묶음을 고침': (w) => { publish(w, '1.0.1'); const b = Buffer.from(w.files['/download/v1.0.1/update-1.0.1.gz']); b[b.length - 9] ^= 1; w.files['/download/v1.0.1/update-1.0.1.gz'] = b; },
      '묶음이 없음': (w) => { publish(w, '1.0.1'); delete w.files['/download/v1.0.1/update-1.0.1.gz']; },
      'JSON이 아님': (w) => { w.files[at] = '<html>'; },
      '서버 오류': (w) => { w.files[at] = 503; }
    };
    for (const [name, make] of Object.entries(cases)) { const web = await site(); make(web); const u = updater(web); const said = await quiet(() => u.check()); assert.deepEqual([u.state.state, versions.pick(u.root, '1.0.0', 45)], ['error', null], name); assert.match(said, /업데이트 확인/, name); }
    const u = updater({ base: 'http://127.0.0.1:1' }); await quiet(() => u.check()); assert.deepEqual([u.state.state, u.at], ['error', 0], '인터넷이 끊김');
  },
  async '폴더 밖에 쓰려는 이름과 온전하지 않은 묶음은 쓰지 않는다'() {
    for (const bad of ['../evil.js', 'a/../../evil.js', '/evil.js', 'C:/evil.js', 'a\\..\\..\\evil.js', '.hidden', 'a//b', '']) {
      const web = await site(), u = updater(web); publishRaw(web, '1.0.1', { ...code('1.0.1'), [bad]: 'x' }); await quiet(() => u.check());
      assert.deepEqual([u.state.state, versions.pick(u.root, '1.0.0', 45), fs.existsSync(path.join(u.root, '..', 'evil.js')), fs.existsSync(path.join(u.root, 'evil.js'))], ['error', null, false, false], bad);
    }
    for (const files of [code('1.0.3'), code('1.0.1', [44]), { 'main.js': '//' }]) { const web = await site(), u = updater(web); publishRaw(web, '1.0.1', files); await quiet(() => u.check()); assert.deepEqual([u.state.state, versions.pick(u.root, '1.0.0', 45)], ['error', null]); }
    for (const info of [{ file: '../x.gz' }, { version: '1.0' }, { version: '1.0.1/..' }, { sha256: 'x' }, { runtimes: 45 }]) { const web = await site(), u = updater(web); publishRaw(web, '1.0.1', code('1.0.1'), info); await quiet(() => u.check()); assert.deepEqual([u.state.state, web.asked.length], ['error', 1], JSON.stringify(info)); }
  },
  async '한꺼번에 여러 번 불러도 한 번만 확인한다'() { const web = await site(); publish(web, '1.0.1'); const u = updater(web); await Promise.all([u.check(), u.check(), u.check()]); assert.equal(web.asked.length, 2); },

  async '켜기: 받아 둔 것이 없거나 소스로 실행하면 함께 있는 것'() {
    const a = installed(), t = await start(a); t.end(); assert.deepEqual([global.booted, t.tick], [['깔린 것'], null]);
    const b = installed(); put(b.root(), Object.fromEntries(Object.entries(code('1.0.1', [NOW], { 'main.js': say('1.0.1') })).map(([k, v]) => ['1.0.1/' + k, v])));
    const u = await start(b, { packaged: false }); u.end(); assert.deepEqual(global.booted, ['깔린 것']);
  },
  async '켜기: 받아 둔 새 버전, 화면이 뜨면 그대로 둔다'() {
    const p = installed(), root = p.root(); put(path.join(root, '1.0.1'), code('1.0.1', [NOW], { 'main.js': say('1.0.1') }));
    const t = await start(p); t.end(); assert.deepEqual([global.booted, versions.tried(root, '1.0.1'), t.crash().length], [['1.0.1'], 1, 1]);
    t.tick(); assert.ok(t.tick); versions.settle(root); t.tick(); assert.deepEqual([t.tick, t.crash().length, t.app.log, versions.isBad(root, '1.0.1')], [null, 0, [], false]);
  },
  async '켜기: Windows의 저장 폴더는 옛 이름을 쓴다'() {
    const p = installed(), old = path.join(p.appData, '곁눈'); put(path.join(p.root(old), '1.0.1'), code('1.0.1', [NOW], { 'main.js': say('1.0.1') }));
    const t = await start(p, { platform: 'win32' }); t.end(); versions.settle(p.root(old)); t.tick(); assert.deepEqual([t.app.dir, global.booted], [old, ['1.0.1']]);
    const u = await start(p); u.end(); assert.deepEqual([u.app.dir, global.booted], [p.data, ['깔린 것']]);
  },
  async '켜기: 새 버전이 오류로 켜지지 않으면 치우고 쓰던 것으로 다시 켠다'() {
    const p = installed(), root = p.root(); put(path.join(root, '1.0.1'), code('1.0.1', [NOW], { 'main.js': say('1.0.1') + 'throw new Error("고장");' }));
    let t; const said = await quiet(async () => { t = await start(p); t.end(); }); assert.match(said, /1\.0\.1.*고장/s); assert.deepEqual([t.app.log, versions.isBad(root, '1.0.1')], [['relaunch', 'quit'], true]);
    const u = await start(p); u.end(); assert.deepEqual(global.booted, ['깔린 것']);
  },
  async '켜기: 켜진 뒤 오류가 나거나 90초 동안 화면이 안 떠도 돌아간다'() {
    for (const how of ['오류', '멈춤', '잠깐']) {
      const p = installed(), root = p.root(); put(path.join(root, '1.0.1'), code('1.0.1', [NOW], { 'main.js': say('1.0.1') })); const t = await start(p); t.end();
      await quiet(() => { if (how === '오류') t.crash()[0](new Error('고장')); else for (let i = 0; i < (how === '멈춤' ? 90 : 89); i++) t.tick(); });
      const back = how !== '잠깐'; assert.deepEqual([t.app.log, versions.isBad(root, '1.0.1'), t.crash().length], [back ? ['relaunch', 'quit'] : [], back, back ? 0 : 1], how); if (!back) { versions.settle(root); t.tick(); }
    }
  },
  async '켜기: 확인하는 사이 사용자가 끈 것은 고장이 아니고, 갑자기 꺼진 것은 센다'() {
    const p = installed(), root = p.root(); put(path.join(root, '1.0.1'), code('1.0.1', [NOW], { 'main.js': say('1.0.1') }));
    for (let i = 0; i < 4; i++) { const t = await start(p); t.end(); t.app.quit(); assert.deepEqual([global.booted, versions.tried(root, '1.0.1')], [['1.0.1'], 0]); t.tick(); }
    for (const v of ['1.0.1', '1.0.1', '깔린 것']) { const t = await start(p); t.end(); assert.deepEqual(global.booted, [v]); for (const f of t.crash()) process.off('uncaughtException', f); }
  },
  // 받아 둔 새 버전으로 바뀔 때마다 앱이 스스로 다시 켜지므로, 물려준 것이 쌓이면 언젠가 더 열지 못한다
  async '다시 켜기(리눅스): 꺼지기를 기다렸다 켜고, 앱이 열어 둔 것은 물려주지 않는다'() {
    if (process.platform !== 'linux' || !fs.existsSync('/bin/bash')) return;
    const p = installed(), t = await start(p, { shell: true }); t.end(); const { again } = require(path.join(p.app, 'desktop.js'));
    const old = spawn('/bin/sleep', ['0.6']), files = Array.from({ length: 20 }, () => fs.openSync(__filename)), at = Date.now();
    const c = again(old.pid, ['/bin/ls', '/proc/self/fd'], ['ignore', 'pipe', 'ignore', ...files]); let out = ''; c.stdout.on('data', (d) => { out += d; });
    await new Promise((ok) => c.on('close', ok)); files.forEach((f) => fs.closeSync(f));
    assert.deepEqual([out.trim().split(/\s+/).join(), Date.now() - at >= 500], ['0,1,2,3', true]); // 3은 ls가 목록을 읽느라 연 것
  },
  async '켜기: 켜져 있는 앱에 명령만 전할 때는 세지 않는다'() {
    const p = installed(), root = p.root(); put(path.join(root, '1.0.1'), code('1.0.1', [NOW], { 'main.js': say('1.0.1') })); const t = await start(p, { lock: false }); t.end(); assert.deepEqual([global.booted, versions.tried(root, '1.0.1'), t.tick], [['1.0.1'], 0, null]);
  }
};
(async () => {
  if (!realElectron) Object.defineProperty(process.versions, 'electron', { value: NOW + '.0.0', configurable: true });
  let bad = 0;
  for (const [name, fn] of Object.entries(tests)) { try { await fn(); } catch (e) { bad++; console.error('FAIL ', name, '\n     ', e.stack.split('\n').slice(0, 24).join('\n      ')); } only(OS); }
  for (const s of live) { s.closeAllConnections(); s.close(); }
  fs.rmSync(top, { recursive: true, force: true });
  if (bad) process.exitCode = 1; else console.log(`PASS  자동 업데이트 (${Object.keys(tests).length}개)`);
})();
