// 받아 둔 새 버전들이 있는 폴더(<저장 폴더>/update)를 다룬다. 시작점(boot.js)과 앱(main.js, update.js)이 함께 쓴다
//   1.2.3/      받아 둔 앱 코드
//   1.2.3.bad/  켜지지 않아 치운 버전. 같은 것을 다시 받지 않으려고 이름만 남긴다
//   trying      지금 켜 보는 버전과 켜 본 횟수. 잘 켜지면 지운다
const fs = require('node:fs');
const path = require('node:path');

// a가 b보다 새 버전인지
function newer(a, b) {
  const [x, y] = [a, b].map((v) => String(v).split('.').map(Number));
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}
const ls = (root) => { try { return fs.readdirSync(root); } catch { return []; } };
const isBad = (root, v) => fs.existsSync(path.join(root, v + '.bad'));
// 앱 코드가 온전하고 이 Electron(major: 큰 번호)에서 돌 수 있는지
function fits(dir, v, major) {
  try { const p = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')); return p.version === v && p.runtimes.includes(major) && fs.statSync(path.join(dir, 'main.js')).size > 0; } catch { return false; }
}

const note = (root) => path.join(root, 'trying');
function tried(root, v) { try { const [name, n] = fs.readFileSync(note(root), 'utf8').split(' '); return name === v ? Number(n) : 0; } catch { return 0; } }
const begin = (root, v) => fs.writeFileSync(note(root), `${v} ${tried(root, v) + 1}`);
const settle = (root) => fs.rmSync(note(root), { force: true });
function fail(root, v) {
  fs.mkdirSync(path.join(root, v + '.bad'), { recursive: true });
  settle(root);
  try { fs.rmSync(path.join(root, v), { recursive: true, force: true }); } catch { /* 못 지워도 .bad가 있으면 쓰지 않는다 */ }
}

// 함께 깔린 버전(now)보다 새것 가운데 가장 새것. 두 번 켜 봤는데 잘 켜졌다는 표시가 없으면 치우고 그다음 것을 본다
function pick(root, now, major) {
  for (const v of ls(root).filter((n) => /^\d+\.\d+\.\d+$/.test(n) && newer(n, now)).sort((a, b) => (newer(a, b) ? -1 : 1))) {
    if (tried(root, v) >= 2) fail(root, v);
    if (!isBad(root, v) && fits(path.join(root, v), v, major)) return v;
  }
  return null;
}
// 지금 켜진 버전(now)보다 오래된 것과 받다 만 것을 지운다
function tidy(root, now) {
  for (const n of ls(root)) {
    const [, v, bad] = /^(\d+\.\d+\.\d+)(\.bad)?$/.exec(n) || [];
    if (v ? !newer(v, now) && (bad || v !== now) : n.startsWith('.new-')) try { fs.rmSync(path.join(root, n), { recursive: true, force: true }); } catch { /* 다음에 켤 때 지운다 */ }
  }
}
module.exports = { newer, isBad, fits, tried, begin, settle, fail, pick, tidy };
