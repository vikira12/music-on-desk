// 시작점. 받아 둔 새 버전이 있으면 그것을, 없으면 함께 깔린 것을 켠다. 새 버전이 켜지지 않으면 치우고 쓰던 것으로 돌아간다
// 이 파일과 여기서 부르는 versions.js·desktop.js는 앱을 직접 새로 깔 때만 바뀐다. 자동 업데이트로는 고칠 수 없으므로 단순하게 둔다
const { app } = require('electron');
const path = require('node:path');
const versions = require('./versions');
const { NAME, OLD_NAME, restart } = require('./desktop');

// 이름을 바꾸기 전의 로그인·설정을 그대로 쓰려고 Windows의 저장 폴더는 옛 이름을 유지한다
if (process.platform === 'win32' && path.basename(app.getPath('userData')) === NAME) app.setPath('userData', path.join(app.getPath('appData'), OLD_NAME));

const root = path.join(app.getPath('userData'), 'update');
const found = app.isPackaged ? versions.pick(root, require('./package.json').version, parseInt(process.versions.electron, 10)) : null; // 소스로 실행할 때는 늘 소스를 켠다
function giveUp(why) {
  console.error(`새 버전 ${found}이(가) 켜지지 않아 쓰던 버전으로 돌아갑니다.`, why);
  versions.fail(root, found);
  restart();
}

if (!found) require('./main.js');
else {
  let ok = false;
  try { require(path.join(root, found, 'main.js')); ok = true; } catch (e) { giveUp(e); }
  if (ok) app.whenReady().then(() => {
    if (!app.hasSingleInstanceLock()) return; // 이미 켜져 있는 앱에 명령만 전하고 꺼진다
    versions.begin(root, found);
    // 화면이 뜨면 main.js가 표시를 지운다. 90초(PC가 잠든 동안은 빼고) 안에 지우지 않거나 그 전에 오류가 나면 돌아간다
    let left = 90;
    const end = () => { clearInterval(watch); process.off('uncaughtException', crash); }, crash = (e) => { end(); giveUp(e); };
    const watch = setInterval(() => { if (!versions.tried(root, found)) end(); else if (--left <= 0) crash('화면이 뜨지 않음'); }, 1000);
    process.on('uncaughtException', crash);
    app.on('quit', () => { if (left > 0) versions.settle(root); }); // 그 사이 사용자가 끈 것은 켜지지 않은 것이 아니다
  });
}
