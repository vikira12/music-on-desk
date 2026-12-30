// Chrome이 앱의 중계를 찾을 수 있게 등록하는 것을 확인한다. 실제 레지스트리나 홈 폴더는 건드리지 않는다
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { register, watch, place: placeExtension, byRpm, EXT_ID, HOST } = require('../player/ytregister');
const { extensionId } = require('../../release/crx');

const root = fs.mkdtempSync(path.join(os.tmpdir(), "mod reg '한글' "));
let n = 0;
function place(chrome = true) { const d = path.join(root, String(++n)), home = path.join(d, 'home'), userData = path.join(d, '곁눈 data'); fs.mkdirSync(userData, { recursive: true }); fs.mkdirSync(chrome ? path.join(home, '.config', 'google-chrome') : home, { recursive: true }); return { home, userData, system: path.join(d, 'etc.json'), execPath: process.execPath, appDir: path.join(__dirname, '..') }; }
const json = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

function runs(file, p) {
  assert.equal(fs.statSync(file).mode & 0o777, 0o755);
  assert.throws(() => execFileSync(file, ['chrome-extension://x/'], { env: { ...process.env, MOD_LINK: path.join(p.userData, 'none.sock') }, stdio: 'ignore', timeout: 5000 }), (e) => e.status === 1, '앱이 꺼져 있을 때의 중계와 같게 끝난다');
}

const tests = {
  '확장 ID가 manifest.json의 key와 맞는다'() { const m = json(path.join(__dirname, '../../extension/manifest.json')); assert.equal(EXT_ID, extensionId(Buffer.from(m.key, 'base64'))); assert.ok(fs.readFileSync(path.join(__dirname, '../../extension/worker.js'), 'utf8').includes(`'${HOST}'`)); },
  async 'Windows: 중계를 만들고 현재 사용자의 레지스트리에 등록한다'() {
    const p = place(), ran = [], built = [];
    assert.equal(await register({ ...p, platform: 'win32', build: async (dir, o) => { built.push([dir, path.basename(o.source), o.name]); return path.join(dir, 'ythost-1.exe'); }, run: async (cmd, args) => { ran.push([path.basename(cmd.replace(/\\/g, '/')), ...args]); } }), 'user');
    const file = path.join(p.userData, HOST + '.json'), m = json(file);
    assert.deepEqual(built, [[p.userData, 'ythost.cs', 'ythost']]);
    assert.deepEqual([m.name, m.type, m.path, m.allowed_origins], [HOST, 'stdio', path.join(p.userData, 'ythost-1.exe'), [`chrome-extension://${EXT_ID}/`]]);
    assert.deepEqual(ran, [['reg.exe', 'add', `HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\${HOST}`, '/ve', '/t', 'REG_SZ', '/d', file, '/f']]);
  },
  async 'Linux: rpm이 등록해 두었으면 손대지 않는다'() { const p = place(); fs.writeFileSync(p.system, '{}'); assert.equal(await register({ ...p, platform: 'linux' }), 'system'); assert.ok(!fs.existsSync(path.join(p.home, '.config/google-chrome/NativeMessagingHosts'))); assert.deepEqual([byRpm('linux', p.system), byRpm('win32', p.system), byRpm('linux', p.system + 'x')], [true, false, false]); },
  async 'Linux: 전에 사용자 폴더에 등록한 것이 있으면 rpm의 것을 가리지 않게 지운다'() {
    const p = place(), dir = path.join(p.home, '.config/google-chrome/NativeMessagingHosts'); await register({ ...p, platform: 'linux' }); fs.writeFileSync(path.join(dir, 'com.other.json'), '{}');
    fs.writeFileSync(p.system, '{}'); assert.equal(await register({ ...p, platform: 'linux' }), 'system'); assert.deepEqual([fs.readdirSync(dir), fs.existsSync(path.join(p.userData, 'ythost'))], [['com.other.json'], false]);
  },
  async 'Linux: 사용자 폴더에 등록하고, 띄우면 중계가 돈다'() {
    const p = place(); assert.equal(await register({ ...p, platform: 'linux' }), 'user');
    const m = json(path.join(p.home, '.config/google-chrome/NativeMessagingHosts', HOST + '.json')); assert.deepEqual(m.allowed_origins, [`chrome-extension://${EXT_ID}/`]); assert.ok(path.isAbsolute(m.path));
    if (process.platform !== 'win32') runs(m.path, p); // 실행 권한과 셸 스크립트는 Windows에서 확인할 수 없다
    const at = fs.statSync(m.path).mtimeMs; await register({ ...p, platform: 'linux' }); assert.equal(fs.statSync(m.path).mtimeMs, at, '같으면 다시 쓰지 않는다');
  },
  async 'Linux: Chrome을 쓴 적이 없으면 건너뛴다'() { const p = place(false); assert.equal(await register({ ...p, platform: 'linux' }), 'skipped'); assert.ok(!fs.existsSync(path.join(p.home, '.config'))); },
  async 'Mac: 쓰는 브라우저(Chrome, Edge)마다 등록하고, 띄우면 중계가 돈다'() {
    const p = place(false), lib = path.join(p.home, 'Library', 'Application Support'), at = (d) => path.join(lib, d, 'NativeMessagingHosts', HOST + '.json');
    assert.equal(await register({ ...p, platform: 'darwin' }), 'skipped'); assert.ok(!fs.existsSync(path.join(p.home, 'Library')) && !fs.existsSync(path.join(p.userData, 'ythost')), '둘 다 없으면 아무것도 만들지 않는다');
    fs.mkdirSync(path.join(lib, 'Google', 'Chrome'), { recursive: true });
    assert.equal(await register({ ...p, platform: 'darwin' }), 'user'); assert.ok(fs.existsSync(at('Google/Chrome')) && !fs.existsSync(path.join(lib, 'Microsoft Edge')), '쓰지 않는 브라우저의 폴더는 만들지 않는다');
    fs.mkdirSync(path.join(lib, 'Microsoft Edge')); await register({ ...p, platform: 'darwin' });
    const m = json(at('Microsoft Edge')); assert.deepEqual(m, json(at('Google/Chrome'))); assert.deepEqual([m.path, m.allowed_origins], [path.join(p.userData, 'ythost'), [`chrome-extension://${EXT_ID}/`]]);
    if (process.platform !== 'win32') runs(m.path, p);
  },
  async '앱을 켠 뒤에 Chrome을 설치해도 등록한다'() {
    const p = place(false), wait = (ms) => new Promise((r) => setTimeout(r, ms));
    for (const [platform, dir] of [['darwin', path.join(p.home, 'Library', 'Application Support', 'Google', 'Chrome')], ['linux', path.join(p.home, '.config', 'google-chrome')]]) {
      const file = path.join(dir, 'NativeMessagingHosts', HOST + '.json'), timer = watch({ ...p, platform }, 20);
      try {
        await wait(100); assert.ok(!fs.existsSync(dir), 'Chrome을 켜기 전에는 폴더를 만들지 않는다');
        fs.mkdirSync(dir, { recursive: true }); for (let i = 0; i < 200 && !fs.existsSync(file); i++) await wait(20);
        assert.equal(json(file).path, path.join(p.userData, 'ythost'));
      } finally { clearInterval(timer); }
    }
    let ran = 0; assert.equal(watch({ ...p, platform: 'win32', build: async (d) => path.join(d, 'x.exe'), run: async () => { ran++; } }, 20), null, 'Windows는 한 번이면 된다'); await wait(150); assert.equal(ran, 1);
  },
  '직접 넣는 확장 폴더를 앱에 든 확장과 같게 맞춘다'() {
    const p = place(), from = path.join(p.userData, 'from'), to = path.join(p.userData, 'to'), save = (d, v, code) => { fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'manifest.json'), JSON.stringify({ version: v })); fs.writeFileSync(path.join(d, 'worker.js'), code); };
    const o = { platform: 'win32', system: p.system }; assert.equal(placeExtension(from, to, o), null, '둘 다 없으면'); assert.ok(!fs.existsSync(to));
    save(to, '1.0.0', 'old'); fs.writeFileSync(path.join(to, '메모.txt'), 'x'); assert.equal(placeExtension(from, to, o), '1.0.0', '앱에 든 것이 없으면(직접 깐 버전) 폴더의 것 그대로');
    save(from, '1.0.1', 'new'); assert.equal(placeExtension(from, to, o), '1.0.1'); assert.deepEqual([fs.readFileSync(path.join(to, 'worker.js'), 'utf8'), fs.existsSync(path.join(to, '메모.txt'))], ['new', true]);
    const at = fs.statSync(path.join(to, 'worker.js')).mtimeMs; placeExtension(from, to, o); assert.equal(fs.statSync(path.join(to, 'worker.js')).mtimeMs, at, '같으면 다시 쓰지 않는다');
    fs.rmSync(to, { recursive: true }); assert.equal(placeExtension(from, to, o), '1.0.1', '폴더가 없으면 만든다(Mac)');
    fs.rmSync(to, { recursive: true }); fs.writeFileSync(p.system, '{}'); assert.equal(placeExtension(from, to, { ...o, platform: 'linux' }), null, 'rpm은 확장까지 깔아 준다'); assert.ok(!fs.existsSync(to));
  },
  async '다른 운영체제는 건너뛴다'() { assert.equal(await register({ ...place(), platform: 'freebsd' }), 'skipped'); }
};
(async () => {
  let bad = 0;
  for (const [name, fn] of Object.entries(tests)) { try { await fn(); } catch (e) { bad++; console.error('FAIL ', name, '\n     ', e.stack.split('\n').slice(0, 12).join('\n      ')); } }
  fs.rmSync(root, { recursive: true, force: true });
  if (bad) process.exitCode = 1; else console.log(`PASS  확장 연결 등록 (${Object.keys(tests).length}개)`);
})();
