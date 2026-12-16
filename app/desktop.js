// 운영체제마다 다른 부분: 바로가기와 자동 시작
const { app, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const NAME = 'music on desk', APP_ID = 'personal.gyeotnun';
const ICON = path.join(__dirname, 'assets', process.platform === 'win32' ? 'app.ico' : 'app.png');

// ---------- Windows ----------
const OLD_NAME = '곁눈', OLD_LOGIN = 'Gyeotnun';
const loginItem = () => ({ path: process.execPath, args: [__dirname], name: NAME });
// openAtLogin은 name을 지정한 항목을 찾지 못하므로 목록에서 직접 확인한다
const loginEntry = (name) => (app.getLoginItemSettings(loginItem()).launchItems || []).find((i) => i.name === name);
const windows = {
  autoStarts: () => !!loginEntry(NAME)?.enabled,
  setAutoStart: (on) => app.setLoginItemSettings({ ...loginItem(), openAtLogin: on }),
  // 시작 메뉴 바로가기의 appUserModelId가 있어야 Windows 알림이 앱 이름으로 뜬다
  install() {
    const link = { target: process.execPath, args: `"${__dirname}"`, cwd: __dirname, icon: ICON, iconIndex: 0, description: 'music on desk 음악 플레이어', appUserModelId: APP_ID };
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
  `Exec=${quote(process.execPath)} ${quote(__dirname)} --ozone-platform=x11`, 'Icon=' + ICON.replace(/\\/g, '\\\\'), 'Terminal=false', 'Categories=AudioVideo;Audio;', ''].join('\n');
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
const none = { autoStarts: () => false, setAutoStart() {}, install: () => false };

module.exports = { NAME, OLD_NAME, APP_ID, ICON, ...({ win32: windows, linux }[process.platform] || none) };
