// Chrome(과 Edge)이 확장의 부름에 띄울 중계(ythost)를 찾을 수 있게 적어 둔다. rpm은 설치할 때 /etc에 적어 두므로 따로 적지 않는다
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { build: compile } = require('./smtc');

const HOST = 'io.github.music_on_desk';
const EXT_ID = 'okidomppepfamfccgicmhmgfhciddadc'; // extension/manifest.json의 key에서 나온 확장 ID
const SYSTEM = `/etc/opt/chrome/native-messaging-hosts/${HOST}.json`;

// 확장까지 깔아 주는 rpm으로 설치했는지. 그 확장은 앱이 스스로 바뀌어도 그대로 있다가 새 rpm을 설치할 때 바뀐다
const byRpm = (platform = process.platform, system = SYSTEM) => platform === 'linux' && fs.existsSync(system);
const card = (exe) => JSON.stringify({ name: HOST, description: 'music on desk', path: exe, type: 'stdio', allowed_origins: [`chrome-extension://${EXT_ID}/`] }, null, 2) + '\n';
function write(file, text, mode) {
  try { if (fs.readFileSync(file, 'utf8') === text) return; } catch { /* 아직 없음 */ }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  if (mode) fs.chmodSync(file, mode);
}
const exec = (cmd, args) => new Promise((ok, no) => execFile(cmd, args, { windowsHide: true, timeout: 10000 }, (e) => (e ? no(e) : ok())));
const quote = (s) => `'${s.replace(/'/g, `'\\''`)}'`;

// deps: userData, 시험용: platform, home, system, execPath, appDir, build, run. 돌려주는 값: system(rpm이 해 둠), user(여기서 함), skipped
async function register({ userData, platform = process.platform, home = os.homedir(), system = SYSTEM, execPath = process.execPath, appDir = path.join(__dirname, '..'), build = compile, run = exec }) {
  if (platform === 'win32') { // Edge도 Chrome의 자리를 함께 찾는다. 관리자 권한은 필요 없다
    const exe = await build(userData, { source: path.join(appDir, 'player', 'ythost.cs'), name: 'ythost', refs: [] }), file = path.join(userData, HOST + '.json');
    write(file, card(exe));
    await run(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe'), ['add', `HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\${HOST}`, '/ve', '/t', 'REG_SZ', '/d', file, '/f']);
    return 'user';
  }
  const sh = path.join(userData, 'ythost'), relay = () => write(sh, `#!/bin/sh\n# music on desk가 만든 파일: Chrome 확장과 앱을 잇는다\nELECTRON_RUN_AS_NODE=1 exec ${quote(execPath)} ${quote(path.join(appDir, 'player', 'ythost.js'))} "$@"\n`, 0o755);
  if (platform === 'darwin') { // Mac의 Edge는 Chrome의 자리를 보지 않아 따로 적는다
    const found = ['Google/Chrome', 'Microsoft Edge'].map((d) => path.join(home, 'Library', 'Application Support', d)).filter((d) => fs.existsSync(d));
    if (!found.length) return 'skipped';
    relay();
    for (const d of found) write(path.join(d, 'NativeMessagingHosts', HOST + '.json'), card(sh));
    return 'user';
  }
  if (platform !== 'linux') return 'skipped';
  const chrome = path.join(home, '.config', 'google-chrome'), mine = path.join(chrome, 'NativeMessagingHosts', HOST + '.json');
  if (fs.existsSync(system)) { // Chrome은 사용자 폴더를 먼저 본다. tar.gz를 쓰다 rpm으로 바꾼 경우 옛 것이 rpm의 것을 가리지 않게 지운다
    for (const f of [mine, sh]) fs.rmSync(f, { force: true });
    return 'system';
  }
  if (!fs.existsSync(chrome)) return 'skipped';
  relay();
  write(mine, card(sh));
  return 'user';
}
// 앱을 켤 때와 그 뒤로 20초마다 적어 둔다(같으면 다시 쓰지 않는다). Mac과 Linux는 브라우저를 한 번이라도 켠 뒤라야 적을 자리가 생기므로, 앱을 먼저 켜고 Chrome을 나중에 설치해도 확장이 앱을 찾게 한다
// Windows는 Chrome이 없어도 적어 둘 수 있어 한 번이면 된다. 돌려주는 값: 되풀이하는 타이머
function watch(deps, every = 20000) {
  const go = () => register(deps).catch((e) => console.error('확장 연결 등록', e.message)); // 못 해도 앱은 그대로 쓴다
  go();
  return (deps.platform || process.platform) === 'win32' ? null : setInterval(go, every);
}
// 사용자가 Chrome에 직접 넣는 확장 폴더(to)를 앱 코드에 함께 든 확장(from)과 같게 맞춘다. 앱만 새 버전으로 바뀌면 그 폴더는 옛것으로 남기 때문이다
// 돌려주는 값: 폴더에 있는 확장의 버전. 직접 넣을 폴더가 없으면 null
function place(from, to, { platform = process.platform, system = SYSTEM } = {}) {
  if (byRpm(platform, system)) return null;
  try {
    for (const f of fs.existsSync(from) ? fs.readdirSync(from) : []) {
      const now = fs.readFileSync(path.join(from, f)), file = path.join(to, f);
      if (fs.existsSync(file) && fs.readFileSync(file).equals(now)) continue;
      fs.mkdirSync(to, { recursive: true });
      fs.writeFileSync(file, now);
    }
  } catch (e) { console.error('Chrome 확장 폴더를 고치지 못했어요', e.message); } // 고칠 수 없는 자리에 앱을 둔 경우
  try { return JSON.parse(fs.readFileSync(path.join(to, 'manifest.json'), 'utf8')).version; } catch { return null; }
}
module.exports = { register, watch, place, byRpm, EXT_ID, HOST };
