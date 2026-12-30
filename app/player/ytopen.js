// YouTube Music을 연다. 리눅스는 설치해 둔 YouTube Music 앱 → Chrome → 기본 브라우저 순, Windows는 설치해 둔 앱 → 기본 브라우저 순. Mac은 확장을 쓸 수 있는 Chrome·Edge를 Safari보다 먼저 연다
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const URL = 'https://music.youtube.com/';
const APP = 'cinhimbnkkaeohfgghhklpknlkffjgod', PWA = new RegExp(`^chrome-${APP}-.*\\.desktop$`); // Chrome이 설치한 YouTube Music 앱의 바로가기

// 켜진 것이 확인되면 끝낸다. 브라우저는 꺼질 때까지 끝나지 않으므로 잠깐만 지켜본다
function run(cmd, args, ms = 1500) {
  return new Promise((ok, no) => {
    const c = spawn(cmd, args, { detached: true, stdio: 'ignore' }), t = setTimeout(ok, ms);
    c.on('error', (e) => { clearTimeout(t); no(e); });
    c.on('exit', (code) => { clearTimeout(t); code ? no(new Error(`${cmd} 종료 ${code}`)) : ok(); });
    c.unref();
  });
}
// Windows: Chrome·Edge가 앱을 설치하며 시작 메뉴에 만든 바로가기. 이름은 바꿀 수 있어 안에 적힌 앱 id로 찾는다
async function shortcut(dirs) {
  const marks = [Buffer.from(APP, 'utf16le'), Buffer.from(APP)];
  for (const dir of dirs) for (const f of (await fs.promises.readdir(dir, { recursive: true }).catch(() => [])).filter((x) => /\.lnk$/i.test(x))) {
    const file = path.join(dir, f), b = await fs.promises.readFile(file).catch(() => null);
    if (b && marks.some((m) => b.includes(m))) return file;
  }
  return null;
}
const menus = () => [path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Microsoft', 'Windows', 'Start Menu', 'Programs')];
// deps: openExternal(url), openPath(파일) → 오류 글(되면 빈 글), 시험용: platform, menus(Windows 바로가기 폴더들), data(바로가기가 있는 폴더), list(폴더) → 파일 이름들, run
async function openYtm(deps) {
  const go = deps.run || run;
  if ((deps.platform || process.platform) === 'linux') {
    const dir = path.join(deps.data || process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'), 'applications');
    const file = (await (deps.list || fs.promises.readdir)(dir).catch(() => [])).find((f) => PWA.test(f));
    if (file) try { return await go('gio', ['launch', path.join(dir, file)]); } catch (e) { console.error('YouTube Music 열기', e.message); }
    try { return await go('google-chrome', [URL]); } catch { /* Chrome이 없음 */ }
  }
  if ((deps.platform || process.platform) === 'darwin') {
    const ids = ['com.google.Chrome', 'com.microsoft.edgemac'];
    for (const args of [...ids.map((id) => ['-b', `${id}.app.${APP}`]), ...ids.map((id) => ['-b', id, URL])]) try { return await go('/usr/bin/open', args); } catch { /* 설치하지 않음 */ }
  }
  if ((deps.platform || process.platform) === 'win32') {
    const file = await shortcut(deps.menus || menus()), bad = file ? await deps.openPath(file) : '';
    if (file && !bad) return;
    if (bad) console.error('YouTube Music 열기', bad);
  }
  await deps.openExternal(URL);
}
module.exports = { openYtm };
