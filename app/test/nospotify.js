// Spotify Client ID 없이 YouTube Music만 쓰는 화면을 실제 창으로 확인한다. 가짜 곡·가짜 계정이나 Spotify 목록이 나오면 안 된다
const { app } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const data = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gyeotnun-test-')), 'data');
fs.mkdirSync(data);
fs.writeFileSync(path.join(data, 'settings.json'), JSON.stringify({ ytmChrome: false, mode: 'light' })); // 0.3.9를 쓰던 사람
app.setPath('userData', data);
const shots = path.join(__dirname, 'shots');
fs.mkdirSync(shots, { recursive: true });
process.env.GYEOTNUN_DEMO = 'off';
const MAC = process.platform === 'darwin';
const ctx = require('../main.js');
ctx.hooks.notify = () => {};

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  ' + extra}`); };
const js = (code) => ctx.win.webContents.executeJavaScript(code);
const has = (sel) => js(`!!document.querySelector(${JSON.stringify(sel)})`);
const text = () => js(`document.getElementById('stage').textContent.replace(/\\u00a0/g, ' ')`);
const press = async (sel) => { await js(`document.querySelector(${JSON.stringify(sel)}).click()`); await wait(600); };
const shot = async (name) => fs.writeFileSync(path.join(shots, name + '.png'), (await ctx.win.webContents.capturePage()).toPNG());

async function main() {
  await app.whenReady();
  while (!ctx.win) await wait(50);
  const errors = [];
  ctx.win.webContents.on('console-message', (e) => { if (e.level === 'error') errors.push(e.message); });
  await wait(2000);
  ok('0.3.9 설정을 이어받고 Chrome 연결은 새 기본값(켜짐)', ctx.settings.mode === 'light' && ctx.settings.chromeTabs === true && !('ytmChrome' in ctx.settings));

  // ---- 아무것도 틀지 않았을 때 ----
  let t = await text();
  ok('작은 바: 가짜 곡 대신 YouTube Music을 여는 화면', t.includes('YouTube Music이 꺼져 있어요') && !(await has('.bar [data-act="toggle"]')) && !(await has('.sp-icon')), t);
  await shot('20-off-bar');
  await press('.bar .src-switch'); t = await text();
  ok('아이콘을 누르면 Spotify로 바뀌고 까닭을 알려 줌', t.includes('Spotify 연결 안 함') && t.includes(MAC ? '설정에서 Client ID를 넣어 주세요' : 'Client ID를 넣고 다시 켜 주세요') && (await has('.bar .src-switch .sp-icon')), t);
  await shot('20-off-bar-spotify');
  await press('.bar [data-act="action"]');
  t = await text();
  ok('설정 버튼으로 설정이 열리고 가짜 계정이 없음', t.includes('Spotify 연결 안 함') && !/가짜|하늘/.test(t) && !(await has('[data-act="login"], [data-act="logout"]')), t.slice(-200));
  ok('Client ID 붙여넣기는 Mac에만 있음', (await has('[data-act="client-id"]')) === MAC);
  await js(`document.querySelector('.p-body').scrollTop = 9999`); await shot('20-off-settings');
  await press('.p-head [data-act="back"]');
  ok('큰 카드: 안내만 있고 플레이리스트 버튼이 없음', (await text()).includes('Spotify를 연결하지 않았어요') && (await has('.src-switch .sp-logo')) && !(await has('[data-to="lists"]')) && (await has('.card [data-to="settings"]')));
  await shot('20-off-card');
  await press('.card .src-switch'); ok('다시 누르면 YouTube Music', (await text()).includes('YouTube Music이 꺼져 있어요') && (await has('.src-switch .yt-logo')));

  // ---- YouTube Music을 틀면 ----
  const y = ctx.ytm, sent = [];
  y.bridge = { send: (c) => sent.push(c), stop() {} };
  y.feed({ app: 'org.mpris.MediaPlayer2.chromium.instance1', status: 'Playing', title: '유튜브 곡', artist: '유튜브 가수', album: '', pos: 1000, end: 180000, at: Date.now(), next: true, prev: true, seek: true });
  await wait(500);
  t = await text();
  ok('큰 카드: 곡과 바꾸는 아이콘을 보여 주고 플레이리스트·검색이 없음', t.includes('유튜브 곡') && (await has('.src-switch')) && !(await has('[data-to="lists"]')) && !(await has('[data-to="search"]')) && !(await has('.sp-logo, .sp-icon')), t);
  await shot('20-off-card-ytm');
  await press('.card [data-act="toggle"]');
  ok('멈춤이 YouTube Music으로 감', sent.join() === 'pause', sent.join());
  y.feed(null); await wait(400);
  ok('끄면 다시 안내로', (await text()).includes('YouTube Music이 꺼져 있어요'));
  await press('.card [data-act="collapse"]'); await press('.bar [data-act="cover"]'); await wait(500);
  ok('초소형에도 안내', (await js(`document.querySelector('[data-mini]')?.getAttribute('aria-label') || ''`)).startsWith('YouTube Music이 꺼져 있어요'));
  await shot('20-off-mini');
  ok('콘솔 오류 없음', errors.length === 0, errors.join(' | '));
  console.log(failed ? `\n실패 ${failed}건` : '\n모두 통과');
}
main().catch((e) => { failed++; console.error('중단:', e); }).finally(() => app.exit(failed ? 1 : 0));
setTimeout(() => { console.error('시간 초과'); app.exit(2); }, 60000);
