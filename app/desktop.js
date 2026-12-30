// 운영체제마다 다른 부분: 바로가기, 자동 시작, 다시 켜기
const { app, shell } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const NAME = 'music on desk', APP_ID = 'personal.gyeotnun';
// 앱이 깔린 자리. 자동 업데이트로 받은 코드는 저장 폴더에서 돌고 버전마다 폴더가 바뀌므로, 바로가기에는 __dirname 대신 이것을 적는다
const HERE = app.isPackaged ? path.join(process.resourcesPath, 'app') : __dirname;
const ICON = path.join(HERE, 'assets', process.platform === 'win32' ? 'app.ico' : 'app.png');

// 앱을 끄고 다시 켠다
// 리눅스에서 app.relaunch()로 켠 앱은 권한을 높일 수 없어, 보안 샌드박스 도우미(chrome-sandbox)를 쓰는 Ubuntu 등에서는 켜지자마자 죽는다. 그래서 이 앱이 꺼지기를 기다렸다가 켜는 셸을 따로 띄운다
// 셸은 이 앱이 열어 둔 파일과 연결을 물려받는다. 그대로 켜면 다시 켤 때마다 쌓이므로 먼저 닫는다. dash는 9번까지만 닫을 수 있어 bash를 쓴다
const AGAIN = '[ -n "$BASH_VERSION" ] && for f in /proc/$$/fd/*; do n=${f##*/}; [ "$n" -gt 2 ] && eval "exec $n>&-"; done; for i in $(seq 100); do kill -0 "$0" 2>/dev/null || break; sleep 0.1; done; exec "$@"';
const again = (pid, command, stdio = 'ignore') => spawn(fs.existsSync('/bin/bash') ? '/bin/bash' : '/bin/sh', ['-c', AGAIN, String(pid), ...command], { detached: true, stdio });
function restart() {
  if (process.platform === 'linux') again(process.pid, [process.execPath, ...process.argv.slice(1)]).unref();
  else app.relaunch();
  app.quit();
}
// 사용자가 Chrome에 직접 넣는 확장 폴더. Mac은 Chrome의 창에서 앱 안을 고를 수 없어 저장 폴더에 꺼내 둔다
const extensionDir = () => path.join(process.platform === 'darwin' ? app.getPath('userData') : path.dirname(process.execPath), 'extension');

// ---------- Windows ----------
const OLD_NAME = '곁눈', OLD_LOGIN = 'Gyeotnun';
const loginItem = () => ({ path: process.execPath, args: [HERE], name: NAME });
// openAtLogin은 name을 지정한 항목을 찾지 못하므로 목록에서 직접 확인한다
const loginEntry = (name) => (app.getLoginItemSettings(loginItem()).launchItems || []).find((i) => i.name === name);
const windows = {
  autoStarts: () => !!loginEntry(NAME)?.enabled,
  setAutoStart: (on) => app.setLoginItemSettings({ ...loginItem(), openAtLogin: on }),
  // 시작 메뉴 바로가기의 appUserModelId가 있어야 Windows 알림이 앱 이름으로 뜬다
  install() {
    const link = { target: process.execPath, args: `"${HERE}"`, cwd: HERE, icon: ICON, iconIndex: 0, description: 'music on desk 음악 플레이어', appUserModelId: APP_ID };
    const dirs = [app.getPath('desktop'), path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs')];
    const done = dirs.every((d) => shell.writeShortcutLink(path.join(d, NAME + '.lnk'), link));
    // 이미 정해 둔 자동 시작 여부는 지키고, 옛 이름의 항목은 정리한다
    const prev = loginEntry(NAME) || loginEntry(OLD_LOGIN), on = prev ? prev.enabled : true;
    this.setAutoStart(on);
    app.setLoginItemSettings({ ...loginItem(), name: OLD_LOGIN, openAtLogin: false });
    if (done) for (const d of dirs) fs.rmSync(path.join(d, OLD_NAME + '.lnk'), { force: true });
    return done && this.autoStarts() === on;
  }
};

// ---------- Linux ----------
const quote = (s) => '"' + s.replace(/[\\"`$]/g, '\\$&').replace(/\\/g, '\\\\').replace(/%/g, '%%') + '"';
const entry = () => ['[Desktop Entry]', 'Type=Application', 'Name=' + NAME, 'Comment=항상 위에 떠 있는 Spotify 미니 플레이어',
  `Exec=${quote(process.execPath)} ${quote(HERE)} --ozone-platform=x11`, 'Icon=' + ICON.replace(/\\/g, '\\\\'), 'Terminal=false', 'Categories=AudioVideo;Audio;', ''].join('\n');
const write = (file) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, entry()); };
const config = () => process.env.XDG_CONFIG_HOME || path.join(app.getPath('home'), '.config');
const data = () => process.env.XDG_DATA_HOME || path.join(app.getPath('home'), '.local', 'share');
const autoFile = () => path.join(config(), 'autostart', 'music-on-desk.desktop');
const linux = {
  autoStarts: () => fs.existsSync(autoFile()),
  setAutoStart: (on) => (on ? write(autoFile()) : fs.rmSync(autoFile(), { force: true })),
  install() {
    const menu = path.join(data(), 'applications', 'music-on-desk.desktop');
    const first = !fs.existsSync(menu);
    write(menu);
    if (first || this.autoStarts()) this.setAutoStart(true);
    return true;
  }
};
// ---------- Mac ----------
// 앱을 응용 프로그램 폴더에 넣는 것이 설치다. 자동 시작은 설정에서 켠다. 소스로 실행할 때는 Electron 자체가 등록되므로 켜지 않는다
const mac = {
  autoStarts: () => app.isPackaged && app.getLoginItemSettings().openAtLogin,
  setAutoStart: (on) => { if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: on }); },
  install: () => false
};
const none = { autoStarts: () => false, setAutoStart() {}, install: () => false };

module.exports = { NAME, OLD_NAME, APP_ID, ICON, again, restart, extensionDir, ...({ win32: windows, linux, darwin: mac }[process.platform] || none) };
