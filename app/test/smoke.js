// 실제 창을 띄워 주요 동작을 확인한다. 사용자 설정과 섞이지 않게 임시 폴더를 쓴다.
const { app, globalShortcut } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const layout = require('../layout');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gyeotnun-test-'));
app.setPath('userData', path.join(tmp, 'data'));
const shots = path.join(__dirname, 'shots');
fs.mkdirSync(shots, { recursive: true });
process.env.GYEOTNUN_DEMO = '1';
const LINUX = process.platform === 'linux';
const ctx = require('../main.js');
const noticed = [];
ctx.hooks.notify = (n) => noticed.push(n); // 테스트 중에는 실제 알림을 띄우지 않는다

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
function ok(name, cond, extra = '') { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  ' + extra}`); }
const js = (code) => ctx.win.webContents.executeJavaScript(code);
const has = (sel) => js(`!!document.querySelector(${JSON.stringify(sel)})`);
const text = (sel) => js(`document.querySelector(${JSON.stringify(sel)})?.textContent.replace(/\\u00a0/g, ' ').trim() ?? null`);
async function at(sel) {
  const r = await js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (!r) throw new Error('요소 없음: ' + sel);
  const z = ctx.win.webContents.getZoomFactor();
  return { x: Math.round(r.x * z), y: Math.round(r.y * z) };
}
async function move(sel) { ctx.win.webContents.sendInputEvent({ type: 'mouseMove', ...(await at(sel)) }); await wait(60); }
async function click(sel, after = 120) {
  const p = await at(sel), w = ctx.win.webContents;
  w.sendInputEvent({ type: 'mouseMove', ...p });
  w.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, ...p });
  w.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, ...p });
  await wait(after);
}
// 누른 채 change()로 상태를 바꾼 뒤 뗀다 (누르는 사이 화면이 새로 그려지는 경우)
async function hold(q, change, gap = 50) {
  const w = ctx.win.webContents, ev = (type) => w.sendInputEvent({ type, button: 'left', clickCount: 1, ...q });
  ev('mouseMove'); await wait(20); ev('mouseDown'); await wait(gap); change?.(); await wait(gap); ev('mouseUp'); await wait(200);
}
async function shot(name) { fs.writeFileSync(path.join(shots, name + '.png'), (await ctx.win.webContents.capturePage()).toPNG()); }

function layoutTests() {
  const area = { x: 0, y: 0, width: 1536, height: 816 };
  let bad = 0;
  for (const z of [0.9, 1, 1.15]) for (let x = 0; x <= 1464; x += 61) for (let y = 0; y <= 744; y += 31) {
    const r = layout.fromBox(layout.clampBox({ x, y, width: 72 * z, height: 72 * z }, area), area, z);
    const p = layout.compute(r.anchor, r.flip, area, z);
    const boxes = [[p.flip ? p.ox - 288 : p.ox, p.oy, 360, 72], [p.flip ? p.ox - 248 : p.ox, p.oy - p.cardUp, 320, 480],
      [p.side === 'start' ? p.ox + 84 : p.side === 'mid' ? p.ox - 208 : p.ox - 496, p.oy + p.panTop, 196, 236], [p.side === 'start' ? p.ox + 292 : p.side === 'mid' ? p.ox + 84 : p.ox - 288, p.oy + p.panTop, 276, 236]];
    for (const [l, t, w, h] of boxes) {
      const inWin = l >= 0 && t >= 0 && l + w <= layout.WIN.width && t + h <= layout.WIN.height;
      const sx = p.bounds.x + l * z, sy = p.bounds.y + t * z;
      const inScreen = sx >= -1 && sy >= -1 && sx + w * z <= area.width + 1 && sy + h * z <= area.height + 1;
      if (!inWin || !inScreen) { if (!bad++) console.log('  예:', { z, x, y, side: p.side, box: [l, t, w, h], inWin, inScreen }); }
    }
  }
  ok('어느 위치·크기에서도 바·카드·목록이 화면 안에 들어옴', bad === 0, bad + '건');
}

async function main() {
  layoutTests();
  await app.whenReady();
  const errors = [];
  while (!ctx.win) await wait(50);
  const win = ctx.win, p = ctx.player;
  let shape; if (LINUX) { const real = win.setShape.bind(win); win.setShape = (r) => { shape = r; real(r); }; }
  // 테스트 중 실제 마우스가 지나가도 영향을 받지 않게 막는다. 흉내 낸 입력은 그대로 들어간다
  const ignore = win.setIgnoreMouseEvents.bind(win);
  win.setIgnoreMouseEvents = () => ignore(true);
  ignore(true);
  win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 'warning') errors.push(e.message); });
  await wait(1500);

  ok('항상 위에 표시', win.isAlwaysOnTop());
  ok('포커스를 뺏지 않음', LINUX || (!win.isFocusable() && !win.isFocused()));
  const { keys } = await js('gyeot.init().then((d) => d.settings)');
  console.log('      단축키:', JSON.stringify(keys));
  ok('전역 단축키 6개 등록', ['toggle', 'next', 'prev', 'fold', 'volUp', 'volDown'].every((k) => keys[k] && globalShortcut.isRegistered('Control+Alt+' + keys[k])));
  ok('작은 바로 시작', (await has('.bar')) && (await text('.bar .title-text')) === '밤 산책');
  // 음량 단축키. 실제 키 대신 같은 일을 하는 명령(--volup, --voldown)으로 누른 것처럼 한다
  { const press = (k) => app.emit('second-instance', {}, ['x', '--' + k]), sent = [], real = p.volume;
    p.volume = (v) => { sent.push(v); return real.call(p, v); };
    p.volume(43); sent.length = 0;
    press('volup'); await wait(150);
    ok('음량 올리기: 5의 배수로 맞춰 올리고 바에 잠깐 보여 줌', p.state().volume === 45 && (await text('.bar .inline-toast')) === '음량 45%', p.state().volume + ' ' + (await text('.bar .inline-toast')));
    await wait(300); sent.length = 0;
    for (let i = 0; i < 6; i++) { press('voldown'); await wait(15); } // 꾹 누른 것처럼 잇달아
    ok('잇달아 눌러도 화면은 바로 바뀜', (await text('.bar .inline-toast')) === '음량 15%', await text('.bar .inline-toast'));
    await wait(600);
    ok('잇달아 누르면 마지막 값만 몇 번에 나눠 보냄', p.state().volume === 15 && sent.length <= 3 && sent.at(-1) === 15, JSON.stringify(sent));
    for (let i = 0; i < 5; i++) press('voldown'); await wait(500);
    ok('0 아래로 내려가지 않음', p.state().volume === 0 && (await text('.bar .inline-toast')) === '음량 0%', String(p.state().volume));
    p.mute(true); p.volume(98); await wait(50); press('volup'); press('volup'); await wait(500);
    ok('100 위로 올라가지 않음', p.state().volume === 100 && !p.state().muted, String(p.state().volume));
    await wait(1500);
    ok('음량 표시는 잠깐 뒤 사라짐', !(await has('.bar .inline-toast')) && (await text('.bar .title-text')) === '밤 산책');
    p.volume = real; p.volume(64); await wait(100); }
  ok('글꼴 로드', await js(`document.fonts.check("14px 'Pretendard Variable'")`));
  await shot('01-bar');
  const w0 = await js(`document.querySelector('[data-fill]').style.width`);
  await wait(1200);
  ok('진행 바가 움직임', w0 !== await js(`document.querySelector('[data-fill]').style.width`));
  // 펼치기·닫기는 자리를 늘 차지하므로 폭이 아니라 보이는지(투명도)를 본다
  const hovShown = () => js(`+getComputedStyle(document.querySelector('.bar .hov')).opacity`);
  win.webContents.sendInputEvent({ type: 'mouseMove', x: 3, y: 3 }); await wait(500);
  ok('마우스를 올리기 전에는 펼치기·닫기 숨김', (await hovShown()) === 0, String(await hovShown()));
  await move('.bar .title'); await wait(500);
  ok('마우스를 올리면 펼치기·닫기 표시', (await hovShown()) > 0.95 && (await js(`document.querySelector('.hov').offsetWidth`)) >= 20, String(await hovShown()));
  await shot('02-bar-hover');

  // 마우스를 막 올리자마자 누른 버튼도 들어간다 (올릴 때 컨트롤이 밀리지 않는다)
  { const x0 = await at('.bar [data-act="toggle"]'); win.webContents.sendInputEvent({ type: 'mouseMove', x: 3, y: 3 }); await wait(500);
    const was = p.state().playing; await hold(await at('.bar [data-act="toggle"]'));
    ok('마우스를 올리자마자 누른 버튼이 들어가고 컨트롤이 밀리지 않음', p.state().playing === !was && JSON.stringify(x0) === JSON.stringify(await at('.bar [data-act="toggle"]')), JSON.stringify([x0, await at('.bar [data-act="toggle"]')]));
    await click('[data-act="toggle"]'); }
  await click('[data-act="toggle"]');
  ok('일시정지', !p.state().playing && !(await has('.bar.is-playing')));
  await click('[data-act="toggle"]');
  // 재생 버튼을 누르고 떼는 사이에 재생 상태가 바뀌어(Spotify 상태 확인 등) 아이콘이 새로 그려져도 클릭이 들어가야 한다
  { const q = await at('.bar [data-act="toggle"] svg'), w = win.webContents, was = p.state().playing;
    w.sendInputEvent({ type: 'mouseMove', ...q }); w.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, ...q }); await wait(60);
    p.set({ playing: !was }); await wait(60);
    w.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, ...q }); await wait(150);
    ok('누르는 사이 아이콘이 바뀌어도 재생 버튼 클릭이 들어감', p.state().playing === was); }
  // 누르고 떼는 사이 곡·좋아요·셔플·연결 상태가 바뀌어도 바의 주요 버튼 클릭이 한 번씩 들어간다
  { const calls = [], real = {}, q0 = { ...p.queue }, s0 = { ...p.s }, liked0 = p.list('liked').tracks.slice(), h0 = p.history.slice(), bad = [];
    for (const m of ['toggle', 'next', 'prev', 'like', 'shuffle']) { real[m] = p[m]; p[m] = (...a) => { calls.push(m); return real[m].apply(p, a); }; }
    const changes = { 아이콘: () => p.set({ playing: !p.state().playing }), 곡: () => { p.queue.index = (p.queue.index + 1) % p.queue.tracks.length; p.set({ progressMs: 0 }); },
      좋아요: () => { const l = p.list('liked'), id = p.track.id; l.tracks = l.tracks.some((t) => t.id === id) ? l.tracks.filter((t) => t.id !== id) : [...l.tracks, p.track]; p.set({}); },
      셔플: () => p.set({ shuffle: !p.state().shuffle }), 상태: () => { p.set({ status: 'loading' }); setTimeout(() => p.set({ status: 'ready' }), 20); } };
    for (const act of ['shuffle', 'prev', 'toggle', 'next', 'like']) for (const [name, change] of Object.entries(changes)) {
      const n = calls.length; await hold(await at(`.bar [data-act="${act}"]`), change);
      if (calls.slice(n).filter((c) => c === act).length !== 1) bad.push(`${act}+${name}`);
    }
    for (const m in real) delete p[m];
    p.queue = q0; p.list('liked').tracks = liked0; p.history = h0; p.set({ ...s0, at: Date.now() }); await wait(300);
    ok('누르는 사이 곡·좋아요·셔플·상태가 바뀌어도 바 버튼 클릭이 들어감 (5×5)', !bad.length, bad.join(', ')); }
  await click('.bar [data-act="like"]', 400);
  ok('좋아요', p.state().liked && (await has('.ib.added')) && (await text('.inline-toast')) === '좋아요 추가됨');
  await shot('03-bar-liked');
  await click('[data-act="next"]', 700);
  ok('다음 곡', p.state().track.title === '느린 오후' && (await text('.bar .title-text')) === '느린 오후');
  const seek = await js(`(() => { const r = document.querySelector('.prog-line').getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + 1) }; })()`);
  for (const type of ['mouseMove', 'mouseDown', 'mouseUp']) win.webContents.sendInputEvent({ type, button: 'left', clickCount: 1, ...seek });
  await wait(150);
  ok('진행 바를 눌러 이동', Math.abs(p.position() / p.track.durationMs - 0.5) < 0.03, String(p.position() / p.track.durationMs));

  await move('.bar .title'); await wait(250);
  await click('[data-act="expand"]', 500);
  ok('큰 카드로 펼침', await has('.card .main-ctrls'));
  ok('펼침 효과 정리', !(await has('.enter-expand')));
  await shot('04-card');
  await click('[data-act="shuffle"]'); ok('셔플', p.state().shuffle); await click('[data-act="shuffle"]');
  { p.set({ shuffle: true, smart: true }); await wait(150); await shot('smart-shuffle');
    const lab = () => js(`[...document.querySelectorAll('[data-act="shuffle"]')].map((b) => b.getAttribute('aria-label') + (b.querySelector('path[fill]') ? '*' : '')).join()`), on = await lab();
    p.set({ smart: false }); await wait(150); const plain = await lab(); p.set({ shuffle: false }); await wait(150);
    ok('스마트 셔플이면 셔플 버튼이 스마트 셔플 모양', /^(스마트 셔플\*,?)+$/.test(on) && /^(셔플,?)+$/.test(plain), on + ' / ' + plain); }
  await click('[data-act="repeat"]'); ok('한 곡 반복', p.state().repeat === 'one'); await click('[data-act="repeat"]');
  await click('[data-slide="volume"]'); ok('음량', Math.abs(p.state().volume - 50) <= 2, String(p.state().volume));
  await click('[data-act="mute"]'); ok('음소거', p.state().muted); await click('[data-act="mute"]');

  await click('[data-to="lists"]', 500);
  ok('플레이리스트 5개', (await js(`document.querySelectorAll('[data-act="list-open"]').length`)) === 5);
  // 끌어서 순서 바꾸기: 마지막 목록을 맨 앞(좋아요 다음)으로 옮기면 그 순서가 저장된다 (초소형 왼쪽 목록도 같은 순서)
  const ids = () => js(`[...document.querySelectorAll('[data-drag-id]')].map((e) => e.dataset.dragId)`);
  const order0 = await ids(), moved = order0.at(-1);
  await js(`(() => { const q = (id) => document.querySelector('[data-drag-id="' + id + '"]'), dt = new DataTransfer(), a = q(${JSON.stringify(moved)}), b = q(${JSON.stringify(order0[0])}), r = b.getBoundingClientRect();
    a.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
    b.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt, clientY: r.top + 1 }));
    b.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt, clientY: r.top + 1 })); })()`);
  await wait(400);
  const order1 = await ids();
  ok('끌어서 순서 바꾸기', order1[0] === moved && order1.length === order0.length && ctx.settings.listOrder[0] === moved && (await has('[data-drag-id]')), order1.join(','));
  await shot('05-lists');
  await click('[data-id="summer"]', 500);
  ok('곡 목록', (await text('h2')) === '2026 여름' && (await js(`document.querySelectorAll('[role="button"].row').length`)) === 5);
  // 곡 정렬: 제목순으로 바꿔도 누른 곡이 원래 번호로 재생된다
  const titles = () => js(`[...document.querySelectorAll('[role="button"].row .title-text')].map((e) => e.textContent)`);
  const orig = await titles();
  await click('[data-act="set"][data-name="trackSort"][data-val="title"]', 400);
  const sortedTitles = await titles();
  ok('곡 제목순 정렬', sortedTitles.length === orig.length && sortedTitles.every((n, i, a) => !i || a[i - 1].localeCompare(n, 'ko', { numeric: true, sensitivity: 'base' }) <= 0), sortedTitles.join(','));
  await click('[data-act="set"][data-name="trackSort"][data-val="recent"]', 400);
  ok('곡 최신순 정렬', (await titles()).join() === [...orig].reverse().join(), (await titles()).join());
  await click('[data-act="set"][data-name="trackSort"][data-val="default"]', 400);
  ok('곡 기본 순서로 되돌림', (await titles()).join() === orig.join());
  await click('[role="button"][data-i="3"] .meta', 300);
  ok('곡 눌러 재생', p.track.title.startsWith('우리가 처음') && (await has('.row.is-current')));
  await shot('06-tracks');
  await click('[data-act="to-lists"]', 400); await click('[data-act="back"]', 500);
  ok('긴 곡명은 스크롤 준비', await has('.title-text.can-scroll'));
  await shot('07-card-long');

  await click('[data-act="add-current"]', 500);
  ok('담기 화면에서 입력 가능', win.isFocusable() && (await js(`document.activeElement.dataset.input`)) === 'filter');
  ok('이미 담긴 곡 표시', await has('[data-id="summer"][data-has="1"]'));
  await shot('08-add');
  await click('[data-act="add-pick"][data-id="rain"]', 500);
  ok('담기', p.list('rain').tracks.some((t) => t.id === p.track.id) && (await text('.toast span')) === '‘비 오는 날’에 담았어요');
  ok('입력이 끝나면 포커스 해제', LINUX || !win.isFocusable());
  await shot('09-card-added');
  await click('[data-act="undo"]', 300);
  ok('담기 취소', !p.list('rain').tracks.some((t) => t.id === p.track.id));

  await click('[data-to="search"]', 500);
  await win.webContents.insertText('여름'); await wait(900);
  ok('검색 결과', (await text('.sec-label')) === '곡 · 결과 5개' || (await js(`document.querySelectorAll('.p-body .row').length`)) >= 3, await text('.sec-label'));
  await shot('10-search');
  await click('[data-act="song-play"]', 300);
  ok('검색에서 재생', p.track.title.includes('여름'));
  await click('[data-act="back"]', 400);

  await click('[data-to="settings"]', 500);
  ok('최근 검색 저장', ctx.settings.recentSearches[0] === '여름');
  await shot('11-settings');
  for (const [skin, mode] of [['glass', 'dark'], ['mono', 'light'], ['vinyl', 'light']]) {
    await click(`[data-val="${skin}"]`); await click(`[data-val="${mode}"]`, 700);
    ok(`스킨 ${skin}/${mode}`, await has(`.skin-${skin}.mode-${mode}`));
    await click('[data-act="back"]', 900); await shot(`12-card-${skin}-${mode}`); await click('[data-to="settings"]', 400);
  }
  await click('[data-val="l"]', 400);
  ok('크기 크게', Math.abs(win.webContents.getZoomFactor() - 1.15) < 0.01 && Math.abs(win.getBounds().width - layout.WIN.width * 1.15) < 3);
  await click('[data-val="m"]', 400);
  { const at100 = async (x) => { const r = await js(`(() => { const r = document.querySelector('[data-slide="alpha"]').getBoundingClientRect(); return { x: r.x, w: r.width, y: r.y + r.height / 2 }; })()`), q = { x: Math.round(r.x + r.w * x), y: Math.round(r.y) }; for (const type of ['mouseMove', 'mouseDown', 'mouseUp']) win.webContents.sendInputEvent({ type, button: 'left', clickCount: 1, ...q }); await wait(200); return js(`document.querySelector('[data-slide="alpha"] [data-fill]').style.width`); };
    let w = await at100(0.5); ok('투명도: 바의 가운데가 50%', Math.abs(ctx.settings.alpha - 50) <= 2 && w === ctx.settings.alpha + '%', `${ctx.settings.alpha} ${w}`);
    w = await at100(0.1); ok('투명도: 40%보다 낮아지지 않고 바도 거기서 멈춤', ctx.settings.alpha === 40 && w === '40%', `${ctx.settings.alpha} ${w}`);
    w = await at100(0.7); ok('투명도: 70%', Math.abs(ctx.settings.alpha - 70) <= 2 && w === ctx.settings.alpha + '%', `${ctx.settings.alpha} ${w}`); }
  await click('[data-act="on-top"]'); ok('항상 위 끄기', !win.isAlwaysOnTop()); await click('[data-act="on-top"]');
  if (LINUX) {
    const on = []; ctx.ytm.bridge = { setAnyChrome: (v) => on.push(v), send() {}, stop() {} };
    ok('Chrome 탭·앱도 연결: 처음부터 켜져 있음', ctx.settings.chromeTabs === true && (await has('[data-act="chrome-tabs"].on')) && (await js(`document.querySelector('.panel').textContent`)).includes('Firefox나 Chrome에서 곡을 틀면 연결돼요'));
    await click('[data-act="chrome-tabs"]', 300);
    ok('Chrome 탭·앱도 연결: 끄면 저장하고 연결 쪽에 알림', ctx.settings.chromeTabs === false && on.join() === 'false' && !(await has('[data-act="chrome-tabs"].on')), on.join());
    await click('[data-act="chrome-tabs"]', 300);
    ok('Chrome 탭·앱도 연결: 켜기', ctx.settings.chromeTabs === true && on.join() === 'false,true' && (await has('[data-act="chrome-tabs"].on')));
  } else ok('Chrome 탭·앱도 연결은 Linux 설정에만 있음', !(await has('[data-act="chrome-tabs"]')));
  await click('[data-val="dark"]'); await click('[data-act="back"]', 400);
  await shot('13-card-alpha70');

  // ---- 멜론에서 가져오기 ----
  const row = (n, t, a) => `<tr><td>${n}</td><td><a href="javascript:melon.link.goSongDetail('1');" title="${t} 곡정보">곡정보</a></td><td><div class="rank01"><a href="javascript:melon.play.playSong('1',1);" title="${t} 재생">${t.replace(/ /g, '&nbsp;')}</a></div><div class="rank02">${a.map((x) => `<a href="javascript:melon.link.goArtistDetail('1');" title="${x} - 페이지 이동">${x}</a>`).join(' , ')}<span class="checkEllipsis">${a.map((x) => `<a href="javascript:melon.link.goArtistDetail('1');">${x}</a>`).join(' , ')}</span></div></td><td><a href="javascript:melon.link.goAlbumDetail('1');" title="앨범 - 페이지 이동">앨범</a></td></tr>`;
  const paste = (html, text = 'a\nb', sel = 'body') => js(`(() => { const d = new DataTransfer(); d.setData('text/html', ${JSON.stringify(html)}); d.setData('text/plain', ${JSON.stringify(text)}); document.querySelector(${JSON.stringify(sel)}).dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); })()`);
  await click('[data-to="lists"]', 400); await click('[data-to="imports"]', 400);
  ok('가져오기 화면에서 Ctrl+V를 받을 수 있음', win.isFocusable());
  await shot('20-imports');
  await paste('<p>상관없는 내용</p>', '그냥 글'); await wait(150);
  ok('곡이 없는 내용은 안내만', (await text('.toast span')) === '곡 목록을 찾지 못했어요' && !ctx.settings.drafts.length);
  await paste('<table>' + row(1, 'Glass Hours', ['Nora Vale']) + row(2, '비의 노래', ['윤슬', '바다새']) + row(3, '여름 안에서', ['바다새']) + row(4, '&lt;img src=x onerror=alert(1)&gt;', ['없는 가수']) + '</table>'); await wait(400);
  const d0 = () => ctx.settings.drafts[0];
  ok('멜론 표에서 곡명·가수 읽기', d0().songs[0].title === 'Glass Hours' && d0().songs[1].artist === '윤슬, 바다새', JSON.stringify(d0()));
  await paste('', '1\n\nNight Bus\nNora Vale\n앨범\n좋아요 10\n2\n\nGlass Hours\nNora Vale\n앨범\n좋아요 3', '[data-input="draft-name"]'); await wait(200);
  ok('이어 붙이기와 중복 제거', d0().songs.filter((x) => x.title === 'Glass Hours').length === 1 && d0().songs.at(-1).title === 'Night Bus', JSON.stringify(d0()));
  await shot('21-draft');
  const total = d0().songs.length;
  await click('[data-act="match"]', 600 + total * 900);
  ok('찾기 완료', !(await has('[data-act="match-stop"]')) && (await has('[data-act="draft-make"]')));
  const before = await text('[data-act="draft-make"]');
  await shot('22-draft-matched');
  await click('[data-act="fix"] .warn', 300);
  ok('고르기 펼침', await has('.fix'));
  await js(`(() => { const i = document.querySelector('[data-input="fix"]'); i.focus(); i.select(); })()`);
  await win.webContents.insertText('umbrella');
  for (const type of ['keyDown', 'keyUp']) win.webContents.sendInputEvent({ type, keyCode: 'Return' });
  await wait(600);
  await shot('23-draft-fix');
  await click('[data-act="fix-pick"]', 300);
  ok('직접 고르면 곡 수가 늘어남', parseInt(await text('[data-act="draft-make"]')) === parseInt(before) + 1, before + ' → ' + await text('[data-act="draft-make"]'));
  const want = parseInt(await text('[data-act="draft-make"]'));
  await click('[data-act="draft-make"]', 800);
  ok('플레이리스트로 만들기', p.lists.some((l) => l.name === '멜론 플레이리스트 1' && l.tracks.length === want) && (await text('h2')) === '멜론 플레이리스트 1');
  await click('[data-act="to-lists"]', 300); await click('[data-act="back"]', 400);

  // ---- 목록에서 곡 빼기·추가, 플레이리스트 삭제 ----
  await click('[data-to="lists"]', 400); await click('[data-act="list-open"][data-id="rain"]', 500);
  const rain = () => p.list('rain').tracks.map((t) => t.id), r0 = rain();
  await click('[data-act="track-remove"][data-i="1"]', 400);
  ok('목록에서 곡 빼기', rain().length === r0.length - 1 && !rain().includes(r0[1]));
  await shot('27-track-removed');
  await click('[data-act="undo"]', 400); ok('뺀 곡을 원래 자리로 되돌리기', rain().join() === r0.join());
  await click('[data-act="track-add"]', 400);
  const other = [...p.tracks.values()].find((t) => !r0.includes(t.id));
  await win.webContents.insertText(other.title); await wait(900);
  await click(`[data-act="into-add"][data-id="${other.id}"]`, 400); ok('목록 안에서 바로 곡 추가', rain().includes(other.id));
  await shot('28-into');
  await click(`[data-act="into-remove"][data-id="${other.id}"]`, 400); ok('방금 담은 곡 다시 빼기', !rain().includes(other.id));
  await click('[data-act="back"]', 400); ok('추가 화면에서 목록으로 돌아옴', await has('[data-act="track-add"]'));
  await click('[data-act="to-lists"]', 400);
  const made = p.lists.find((l) => l.name === '멜론 플레이리스트 1').id, n0 = p.lists.length;
  await click(`[data-act="list-ask"][data-id="${made}"]`, 300); ok('삭제 전에 한 번 물어봄', p.lists.length === n0 && (await has('[data-act="list-del"]')));
  await shot('29-list-delete');
  await click('[data-act="list-del"]', 500); ok('플레이리스트 삭제', p.lists.length === n0 - 1 && !(await has(`[data-id="${made}"]`)));
  await click('[data-act="undo"]', 500); ok('삭제 되돌리기', p.lists.length === n0 && (await has(`[data-id="${made}"]`)));
  ok('좋아요 목록은 삭제 버튼 없음', !(await has('[data-act="list-ask"][data-id="liked"]')));
  // 이름을 바꿔 다시 만들어도 하나만 있어야 한다
  await click('[data-to="imports"]', 400); await click('[data-act="draft-open"]', 400);
  await js(`(() => { const i = document.querySelector('[data-input="draft-name"]'); i.value = '새 이름'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await click('[data-act="match"]', 600 + total * 900); await click('[data-act="draft-make"]', 800);
  ok('이름을 바꿔 다시 만들어도 플레이리스트가 늘지 않음', p.lists.length === n0 && p.list(made).name === '새 이름', JSON.stringify(p.lists.map((l) => l.name)));
  await click('[data-act="to-lists"]', 300); await click('[data-act="back"]', 400);

  // ---- 구독 ----
  await click('[data-to="settings"]', 400); await click('[data-to="subs"]', 400);
  await click('[data-act="sub-new"]', 400);
  await click('[data-act="sub-save"]', 200); ok('빈 구독은 저장 안 됨', (await has('.p-body .warn')) && !ctx.settings.subs.length);
  const plan = (n, l) => `[data-act="sub-plan"][data-i="${require('../renderer/subs').PRICES.findIndex((x) => x.name === n && x.plan === l)}"]`;
  await click(plan('멜론', '모바일'), 200);
  await shot('24-sub-form');
  await click('[data-act="sub-save"]', 500);
  ok('구독 저장', ctx.settings.subs[0]?.name === '멜론 모바일' && ctx.settings.subs[0].price === 7590 && (await text('.sec-label')).includes('7,590원'), JSON.stringify(ctx.settings.subs));
  await click('[data-act="sub-new"]', 400);
  await click(plan('Spotify', '개인')); await click('[data-act="sub-trial"]');
  await js(`(() => { const i = document.querySelector('[data-input="f-date"]'); i.value = Subs.ymd(new Date(Date.now() + 2 * 86400000)); i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await click('[data-act="sub-save"]', 500);
  ok('무료 종료 알림 1회', noticed.length === 1 && noticed[0].title.includes('무료 체험이 2일 뒤'), JSON.stringify(noticed));
  ok('절약 금액은 실제로 내는 요금 기준', (await text('.save')) === '2,690원 절약', await text('.save'));
  ctx.checkSubs(); ok('같은 알림은 반복하지 않음', noticed.length === 1);
  await wait(2200); await shot('25-subs');
  await click('[data-act="to-settings"]', 400); await shot('26-settings'); await click('[data-act="back"]', 400);

  if (LINUX) { const r = await js(`(() => { const r = document.querySelector('.gp').getBoundingClientRect(); return [r.width, r.height].map(Math.round); })()`); ok('창 모양이 플레이어 크기와 같음', shape?.length === 1 && Math.abs(shape[0].width - r[0]) <= 1 && Math.abs(shape[0].height - r[1]) <= 1, JSON.stringify([shape, r])); }
  await click('[data-act="collapse"]', 400); ok('작은 바로 접기', await has('.bar'));
  await click('[data-act="cover"]', 600); ok('초소형으로 접기', await has('.mini.tile'));
  ok('초소형 배경이 바와 같음', !(await js(`getComputedStyle(document.querySelector('.mini.tile')).backgroundColor`)).startsWith('rgba(245'));
  await move('[data-mini]'); await wait(700);
  ok('마우스를 올리면 목록 두 개', (await js(`document.querySelectorAll('.mini-pan').length`)) === 2);
  ok('처음엔 지금 재생 중인 목록', (await has('.mini-pan.left .mini-row.ctr')) && (await has('.mini-pan.right .mini-row')));
  await shot('14-mini-panels');
  // 왼쪽 순서는 내 플레이리스트 화면과 같고(끌어서 정한 순서), 누르면 바로 재생된다
  const leftIds = await js(`[...document.querySelectorAll('.mini-pan.left .mini-row')].map((e) => e.dataset.id)`);
  ok('왼쪽 첫 줄은 좋아요 목록', leftIds[0] === 'liked', leftIds.join(','));
  ok('왼쪽 순서가 끌어서 정한 순서와 같음', leftIds.slice(1, 1 + ctx.settings.listOrder.length).join() === ctx.settings.listOrder.join(), leftIds.join() + ' / ' + ctx.settings.listOrder.join()); // 그 뒤에 만든 새 목록은 맨 뒤에 붙는다
  { const other = leftIds.find((id) => id !== 'liked' && id !== 'drive'), name = await js(`document.querySelector('.mini-pan.left [data-act="pan-list"][data-id="${other}"] .in > span:first-child').textContent`);
    await js(`document.querySelector('.mini-pan.left [data-act="pan-list"][data-id="${other}"]').click()`); await wait(40);
    ok('다른 플레이리스트를 누르면 곧바로 이름이 바뀜', (await text('.mini-pan.right .mini-pan-head span')) === name, await text('.mini-pan.right .mini-pan-head span') + ' / ' + name); }
  await click('[data-act="pan-list"][data-id="drive"]', 400);
  ok('왼쪽 목록을 누르면 바로 재생', p.queue.listId === 'drive' && p.queue.index === 0, JSON.stringify({ listId: p.queue.listId, index: p.queue.index }));
  // 정렬을 바꿔 둔 채 다른 목록을 누르면, 보이는 순서(제목순)의 첫 곡부터 재생된다
  { await js(`window.gyeot.ui('set', 'trackSort', 'title')`); await wait(300);
    const other = leftIds.find((id) => id !== 'liked' && id !== 'drive');
    await click(`[data-act="pan-list"][data-id="${other}"]`, 600);
    const q = p.queue, want = [...p.list(other).tracks].sort((a, b) => String(a.title).localeCompare(String(b.title), 'ko', { numeric: true, sensitivity: 'base' })).map((t) => t.title);
    ok('정렬해 둔 채 목록을 누르면 보이는 순서대로 첫 곡부터 재생', q.listId === null && q.index === 0 && q.tracks.map((t) => t.title).join('|') === want.join('|'), JSON.stringify({ list: q.listId, index: q.index, want: want[0], got: q.tracks[0]?.title }));
    await js(`window.gyeot.ui('set', 'trackSort', 'default')`); await wait(300);
    await click('[data-act="pan-list"][data-id="drive"]', 400); }
  // 재생 중인 목록은 '지금 곡 → 다음 곡들' 순서로 보인다(셔플이 아닐 때 플레이리스트 순서대로 이어짐)
  { const st = p.state(), rows = await js(`[...document.querySelectorAll('.mini-pan.right .mini-wheel .mini-row .in span span:first-child span:first-child')].slice(0, 3).map((e) => e.textContent)`);
    const q = p.queue, want = [0, 1, 2].map((k) => q.tracks[(q.index + k) % q.tracks.length].title);
    ok('목록은 지금 곡이 맨 위, 그 아래는 다음에 나올 곡', rows.join('|') === want.join('|') && !st.shuffle, rows.join('|') + ' / ' + want.join('|')); }
  const rest = () => js(`document.querySelectorAll('.mini-pan.right .pan-sec')[1]?.textContent`);
  ok('기본 순서는 다음 재생', (await rest()) === '다음 재생', await rest());
  // 셔플을 켜도 목록은 재생목록 순서 그대로이고, 셔플한 순서는 '셔플' 칸에서만 보인다
  { const titles = () => js(`[...document.querySelectorAll('.mini-pan.right .mini-wheel .mini-row .in span span:first-child span:first-child')].slice(0, 4).map((e) => e.textContent)`);
    const before = (await titles()).join('|'); p.shuffle(true); await wait(500);
    ok('셔플을 켜도 목록 순서는 그대로', (await titles()).join('|') === before && (await has('.mini-pan.right .pan-chips [data-val="shuffle"]')));
    ok('셔플 중 재생목록 순서에는 다음 재생이라고 하지 않음', (await rest()) === '이 목록의 다른 곡', await rest());
    await click('.mini-pan.right .pan-chips [data-val="shuffle"]', 500);
    ok('셔플 칸은 다음 재생', (await rest()) === '다음 재생', await rest());
    ok('셔플 칸은 지금 곡 다음에 셔플한 순서', (await text('.mini-pan.right .pan-chips .sel')) === '셔플' && (await titles())[0] === before.split('|')[0] && (await titles()).join('|') !== before, (await titles()).join('|'));
    p.shuffle(false); await wait(500);
    ok('셔플을 끄면 셔플 칸이 사라지고 기본 순서로', !(await has('.pan-chips [data-val="shuffle"]')) && (await titles()).join('|') === before); }
  // Spotify가 재생을 거절하면(403 Restriction violated) 초소형에서도 거절됐다는 것이 보여야 한다
  // (누르려는 줄이 목록 아래로 밀려 있을 수 있으니, 제목으로 그 줄을 찾아 눌러서 위치에 상관없이 처리만 본다)
  const rowClick = (title) => js(`(() => { const r = [...document.querySelectorAll('.mini-pan.right [data-act="pan-song"]')].find((x) => x.textContent.replace(/\\u00a0/g, ' ').includes(${JSON.stringify(title)})); r?.click(); return !!r; })()`);
  { const real = p.playList, n = errors.length;
    p.playList = async () => { throw new Error('Player command failed: Restriction violated'); };
    ok('목록에서 줄을 찾음', await rowClick('Night Bus')); await wait(300);
    ok('초소형: 재생이 거절되면 목록 머리에 이유를 알림', /^지금은 그 곡을 바로 틀 수 없어요/.test(await text('.mini-pan.right .mini-pan-head [role="status"]')), await text('.mini-pan.right .mini-pan-head'));
    p.playList = real; errors.length = n; await wait(2000); }
  ok('목록에서 줄을 찾아 누름', await rowClick('Summer Static')); await wait(400);
  ok('목록에서 바로 재생', p.track.title === 'Summer Static');
  { // 누르는 사이 곡이 바뀌어 목록 순서가 돌아가도 누른 곡이 재생된다
    const aim = await js(`(() => { const r = [...document.querySelectorAll('.mini-pan.right [data-act="pan-song"]')].filter((x) => !x.classList.contains('ctr'))[1], wl = r.closest('[data-wheel]'); wl.scrollTop += r.getBoundingClientRect().top - wl.getBoundingClientRect().top - 4; r.id = 'aim'; return r.textContent.replace(/\\s+/g, ' '); })()`);
    await hold(await at('#aim'), () => { p.queue.index = (p.queue.index + 1) % p.queue.tracks.length; p.set({ progressMs: 0 }); }); await wait(300);
    ok('목록: 누르는 사이 곡이 바뀌어도 누른 곡이 재생됨', aim.includes(p.track.title), aim + ' / ' + p.track.title);
    await rowClick('Summer Static'); await wait(400); }
  // 보고 있는 목록에 지금 곡이 없으면 맨 위에 '지금 재생 중'과 '다음 재생'(Spotify가 실제로 이어 틀 곡)이 따로 보인다
  { const have = await js(`[...document.querySelectorAll('.mini-pan.right [data-act="pan-song"]')].map((r) => r.textContent.replace(/\\u00a0/g, ' '))`);
    const others = [...p.tracks.values()].filter((t) => !have.some((h) => h.includes(t.title))).slice(0, 3);
    ok('시험에 쓸 다른 곡이 있음', others.length === 3);
    if (others.length === 3) {
      p.queue = { listId: null, tracks: others, index: 0 }; p.set({ progressMs: 0, playing: true }); await wait(800);
      const secs = await js(`[...document.querySelectorAll('.mini-pan.right .pan-sec')].map((e) => e.textContent)`);
      const qs = await js(`[...document.querySelectorAll('.mini-pan.right .qrow')].map((r) => r.textContent.replace(/\\u00a0/g, ' '))`);
      ok('목록에 지금 곡이 없으면 지금 곡·다음 곡 블록이 보임', secs[0] === '지금 재생 중' && secs[1] === '다음 재생' && qs.length === 3 && qs[0].includes(others[0].title) && qs[1].includes(others[1].title), JSON.stringify({ secs, qs, want: others.map((t) => t.title) }));
      // 셔플 중에도 목록의 '다음 재생'은 Spotify가 실제로 이어 틀 곡(대기열)과 같다
      await js(`document.querySelector('.mini-pan.right [data-act="pan-sort"][data-val="default"]')?.click()`); await wait(200);
      p.queue = { listId: p.queue.listId, tracks: [...p.tracks.values()].slice(0, 6), index: 0 }; p.set({ shuffle: true, playing: true }); await wait(1300);
      const realIds = p.nextTracks().map((t) => t.title);
      const shownRows = await js(`[...document.querySelectorAll('.mini-pan.right .qrow, .mini-pan.right [data-act="pan-song"]')].map((r) => r.textContent.replace(/\\s+/g, ' '))`);
      const pos = realIds.slice(0, 2).map((t) => shownRows.findIndex((r) => r.includes(t)));
      ok('셔플 중에도 목록의 다음 곡이 실제 대기열 순서와 같음', realIds.length > 1 && pos[0] >= 0 && pos[1] === pos[0] + 1, JSON.stringify({ realIds: realIds.slice(0, 3), shownRows: shownRows.slice(0, 5), pos }));
      p.set({ shuffle: false }); await wait(300);
      await rowClick('Summer Static'); await wait(500); } }
  // 초소형 오른쪽 목록의 곡 정렬 칩: 대기열에는 없고, 플레이리스트를 열면 나타난다
  ok('초소형: 곡 정렬 칩', (await has('.mini-pan.right .pan-chips')) && (await text('.mini-pan.right .pan-chips .sel')) === '기본', await text('.mini-pan.right .pan-chips .sel'));
  const rowTitles = () => js(`[...document.querySelectorAll('.mini-pan.right .mini-row .in > span:first-child > span:first-child > span:first-child')].map((e) => e.textContent)`);
  const t0 = await rowTitles();
  await click('.mini-pan.right .pan-chips [data-val="recent"]', 400);
  ok('초소형: 최신순으로 바뀜', (await text('.mini-pan.right .pan-chips .sel')) === '최신' && (await rowTitles()).join() === [t0[0], ...t0.slice(1).reverse()].join(), (await rowTitles()).join() + ' / ' + t0.join()); // 최신순으로 바꿔도 지금 곡이 맨 위, 그 아래는 최신순으로 이어짐
  // 재생 중에 정렬을 바꾸면 Spotify도 그 순서로 이어 틀도록 바꾸므로, 보이는 '다음 재생'이 실제로 이어질 곡과 같다
  { const q = p.queue;
    ok('정렬을 바꾸면 재생도 그 순서로 이어짐', (await rest()) === '다음 재생' && q.listId === null && q.tracks[0].title === t0[0] && q.tracks.slice(1).map((t) => t.title).join() === t0.slice(1).reverse().join(), JSON.stringify({ rest: await rest(), listId: q.listId, order: q.tracks.map((t) => t.title) })); }
  await shot('14c-mini-chips');
  // 마우스를 내렸다가 다시 올려도 방금 고른 플레이리스트와 정렬이 그대로여야 한다
  const picked = await text('.mini-pan.left .mini-row.ctr .in > span:first-child');
  win.webContents.sendInputEvent({ type: 'mouseMove', x: 3, y: 3 }); await wait(600);
  await move('[data-mini]'); await wait(700);
  ok('마우스를 떼고 다시 올려도 고른 플레이리스트·정렬(최신)이 그대로', picked && (await text('.mini-pan.right .mini-pan-head span')) === picked && (await text('.mini-pan.right .pan-chips .sel')) === '최신', `${picked} / ${await text('.mini-pan.right .mini-pan-head span')} / ${await text('.mini-pan.right .pan-chips .sel')}`);
  await js(`window.gyeot.ui('set', 'trackSort', 'default')`); await wait(300);
  win.webContents.sendInputEvent({ type: 'mouseMove', x: 3, y: 3 }); await wait(600);
  ok('벗어나면 목록 닫힘', !(await has('.mini-pan')));
  { // 초소형 타일: 마우스를 올리면 나오는 구석 버튼으로 펼치지 않고 바로 멈춤·재생
    const was = p.state().playing;
    await move('[data-mini]'); await wait(500);
    const shown = await js(`getComputedStyle(document.querySelector('.mini-toggle')).opacity`);
    const tap = async () => { const q = await at('.mini-toggle'), c = q, w = ctx.win.webContents; // at()은 한가운데를 돌려준다
      w.sendInputEvent({ type: 'mouseMove', ...c }); w.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, ...c }); w.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, ...c }); await wait(700); };
    await tap();
    ok('초소형 타일에 올리면 멈춤 버튼이 보이고, 누르면 펼치지 않고 재생이 바뀜', Number(shown) > 0.9 && p.state().playing === !was && !(await has('.bar')) && (await has('[data-mini]')), `${shown} ${was} ${p.state().playing}`);
    await tap();
    ok('한 번 더 누르면 원래대로', p.state().playing === was && !(await has('.bar')));
    for (const [name, change] of [['아이콘이', () => p.set({ playing: !p.state().playing })], ['연결 상태가', () => { p.set({ status: 'loading' }); setTimeout(() => p.set({ status: 'ready' }), 20); }]]) {
      await move('[data-mini]'); await wait(300);
      let n = 0; const real = p.toggle; p.toggle = () => { n++; return real.call(p); };
      await hold(await at('.mini-toggle'), change); delete p.toggle;
      ok(`초소형 멈춤 버튼: 누르는 사이 ${name} 바뀌어도 들어감`, n === 1 && !(await has('.bar')), String(n));
    }
    await shot('mini-toggle');
    win.webContents.sendInputEvent({ type: 'mouseMove', x: 3, y: 3 }); await wait(600);
    const left = await js(`getComputedStyle(document.querySelector('.mini-toggle')).opacity`);
    ok('누른 뒤 마우스를 떼면 멈춤 버튼이 사라짐', Number(left) < 0.1, left);
  }
  await click('[data-mini]', 800); ok('초소형 눌러 펼치기', await has('.bar'));
  { // 펼치는 효과(0.4초) 중에 누른 바 버튼도 들어간다
    const q = await at('.bar [data-act="toggle"]'), was = p.state().playing;
    await click('[data-act="cover"]', 700); await click('[data-mini]', 120); await hold(q, null, 150);
    ok('펼치는 중에 누른 재생 버튼이 들어감', p.state().playing === !was && (await has('.bar')), `${was} → ${p.state().playing}`);
    p.set({ playing: was }); win.webContents.sendInputEvent({ type: 'mouseMove', x: 3, y: 3 }); await wait(400); }
  // 가로 바: 앨범 커버에 마우스를 올리면 목록 두 개가 바 위나 아래에 뜨고, 창 밖으로 나가지 않는다
  await move('.bar .art'); await wait(700);
  ok('바: 커버에 올리면 목록 두 개', (await js(`document.querySelectorAll('.bar-pan .mini-pan').length`)) === 2);
  ok('바: 목록이 창 안에 들어옴', await js(`(() => { const r = document.querySelector('.bar-pan')?.getBoundingClientRect(); return !!r && r.x >= 0 && r.y >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; })()`));
  { const w = await js(`document.querySelector('.bar .meta').getBoundingClientRect().width`); ok('바: 마우스를 올려도 곡명 자리가 남음', w >= 90, w); }
  await shot('14b-bar-panels');
  // 셔플: 바 컨트롤의 버튼이 셔플을 켜고 끈다(목록 머리에는 따로 두지 않는다)
  const sh0 = p.state().shuffle;
  await click('.bar .ctrls [data-act="shuffle"]', 300);
  ok('바 컨트롤의 셔플 버튼', p.state().shuffle === !sh0);
  ok('목록 머리에는 셔플 버튼이 없음', !(await has('.bar-pan .mini-pan-head [data-act="shuffle"]')));
  await click('.bar .ctrls [data-act="shuffle"]', 300);
  win.webContents.sendInputEvent({ type: 'mouseMove', x: 3, y: 3 }); await wait(600);
  ok('바: 벗어나면 목록 닫힘', !(await has('.bar-pan')));

  // 끌어서 옮기기: 실제 마우스 대신 커서 위치를 흉내 낸다
  const { screen } = require('electron'), real = screen.getCursorScreenPoint;
  let cur = { x: 700, y: 400 };
  screen.getCursorScreenPoint = () => cur;
  const wa = screen.getPrimaryDisplay().workArea;
  async function drag(sel, dx, dy) {
    const q = await at(sel), w = win.webContents, ev = (type, o) => w.sendInputEvent({ type, button: 'left', clickCount: 1, ...q, ...o });
    ev('mouseMove'); ev('mouseDown'); await wait(30);
    ev('mouseMove', { x: q.x + 10, modifiers: ['leftButtonDown'], globalX: q.x + 10, globalY: q.y }); await wait(60);
    cur = { x: cur.x + dx, y: cur.y + dy }; await wait(80);
    ev('mouseUp', { x: q.x + 10 }); await wait(250);
  }
  const a0 = { ...ctx.place.anchor };
  await drag('.bar .meta', -200, -150);
  const a1 = ctx.place.anchor;
  ok('바를 끌어 옮김', Math.abs((a1.y - a0.y) + 150) <= 2 && (await has('.bar')), JSON.stringify([a0, a1]));
  await drag('.bar .art', -5000, -5000);
  ok('커버를 끌어도 접히지 않고 왼쪽 위 끝에서 멈춤', (await has('.bar')) && ctx.place.anchor.x === wa.x && ctx.place.anchor.y === wa.y, JSON.stringify(ctx.place.anchor));
  const corners = [['left-top', 0, 0], ['right-top', 5000, 0], ['right-bottom', 0, 5000], ['left-bottom', -5000, 0]];
  await click('[data-act="cover"]', 700);
  for (const [name, dx, dy] of corners) {
    if (dx || dy) await drag('[data-mini]', dx, dy);
    win.webContents.sendInputEvent({ type: 'mouseMove', x: 2, y: 2 }); await wait(500);
    await move('[data-mini]'); await wait(700);
    const out = await js(`[...document.querySelectorAll('.mini-pan')].map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.right, r.bottom]; })`);
    const b = win.getBounds();
    ok('모서리에서 목록이 화면 안에: ' + name, out.length === 2 && out.every(([l, t, r, d]) => b.x + l >= wa.x - 1 && b.y + t >= wa.y - 1 && b.x + r <= wa.x + wa.width + 1 && b.y + d <= wa.y + wa.height + 1), JSON.stringify([b, out]));
    await shot('16-corner-' + name);
  }
  let misses = 0;
  for (let i = 0; i < 8; i++) {
    await click('[data-mini]', 750); await click('[data-act="cover"]', 500);
    await move('[data-mini]'); await wait(600);
    if (!(await has('.mini-pan'))) misses++;
  }
  ok('접고 바로 올려도 목록이 열림 (8회)', misses === 0, misses + '회 안 열림');
  await drag('[data-mini]', 5000, 5000);
  { const home = { ...ctx.place.anchor };
    await click('[data-mini]', 800); const bar = ctx.place.anchor.x;
    await click('[data-act="cover"]', 700);
    ok('오른쪽 끝의 초소형은 펼쳤다 접어도 제자리', bar < home.x && ctx.place.anchor.x === home.x && ctx.place.anchor.y === home.y && (await has('[data-mini]')), JSON.stringify({ home, bar, now: ctx.place.anchor })); }
  // 오른쪽 끝 타일을 펼치고 접는 동안 커버와 창이 튀지 않는지: 화면 좌표로 커버의 자리를 따라가 본다
  { const watch = async (ms) => { const out = []; for (const t0 = Date.now(); Date.now() - t0 < ms;) { const b = win.getBounds();
        const r = await js(`(() => { const c = document.querySelector('.mini-morph .cover, .bar .art .cover, [data-mini] .cover'), h = document.querySelector('.bar'); if (!c) return null; const q = c.getBoundingClientRect(); return { x: q.left, flip: !!h && h.classList.contains('flip') }; })()`);
        if (r) out.push({ x: Math.round(b.x + r.x * win.webContents.getZoomFactor()), win: b.x, flip: r.flip }); await wait(8); } return out; };
    const jumps = (a) => a.slice(1).map((p, i) => Math.abs(p.x - a[i].x)), tileX = (await watch(60)).at(-1).x, winX = win.getBounds().x;
    await click('[data-mini]', 0); const g = await watch(900);
    const barX = g.at(-1).x;
    ok('오른쪽 끝에서 펼칠 때 커버가 왼쪽 끝까지 이어서 움직임(튀지 않음)', tileX - barX > 250 && Math.max(...jumps(g)) < 110 && g.filter((p) => p.x < tileX - 20 && p.x > barX + 20).length >= 3, JSON.stringify({ tileX, barX, max: Math.max(...jumps(g)), n: g.length }));
    ok('펼치는 동안 바가 뒤집힌 모습으로 그려지지 않고 창도 움직이지 않음', g.every((p) => !p.flip && p.win === winX) && !(await has('.bar.flip')), JSON.stringify({ flip: g.filter((p) => p.flip).length, wins: [...new Set(g.map((p) => p.win))] }));
    await click('[data-act="cover"]', 0); const k = await watch(700);
    ok('접을 때도 커버가 타일 자리로 이어서 돌아감', Math.abs(k.at(-1).x - tileX) <= 1 && Math.max(...jumps(k)) < 150 && k.every((p) => p.win === winX) && k.filter((p) => p.x < tileX - 20 && p.x > barX + 20).length >= 2, JSON.stringify({ end: k.at(-1).x, tileX, max: Math.max(...jumps(k)), n: k.length, wins: [...new Set(k.map((p) => p.win))] })); }
  await click('[data-mini]', 800);
  ok('오른쪽 끝에서도 가로 바는 뒤집히지 않고 앨범 커버가 왼쪽', (await has('.bar')) && !(await has('.bar.flip'))); await shot('17-bar-flip');
  // 바 안의 요소끼리 겹치거나 밖으로 나가지 않는지, 스킨 × 방향 × 긴 곡명으로 확인
  const overlaps = `(() => { const b = document.querySelector('.bar'), B = b.getBoundingClientRect(), bad = [];
    const box = (s) => b.querySelector(s).getBoundingClientRect();
    const hit = (p, q) => p.left < q.right - 1 && q.left < p.right - 1;
    for (const s of ['.title', '.sub']) for (const o of ['.ctrls', '.art .cover']) if (hit(box(s), box(o))) bad.push(s + '×' + o);
    if (box('.art .cover').right > B.right - 11 || box('.art .cover').left < B.left + 11) bad.push('커버가 가장자리에 붙음');
    return bad.join(', '); })()`;
  for (const edge of [5000, -5000]) {
    await drag('.bar .meta', edge, 0);
    for (const skin of ['vinyl', 'glass', 'mono']) for (const [list, i] of [['summer', 3], ['drive', 0]]) {
      await js(`gyeot.ui('set', 'skin', '${skin}')`); p.playList(list, i); await move('.bar .play'); await wait(900);
      const bad = await js(overlaps);
      ok(`바 겹침 없음: ${edge > 0 ? '오른쪽 끝' : '왼쪽 끝'} ${skin} ${list}`, !bad, bad);
      if (skin !== 'mono') await shot(`18-${edge > 0 ? 'flip' : 'normal'}-${skin}-${list}`);
    }
  }
  await js(`gyeot.ui('set', 'skin', 'vinyl')`);
  screen.getCursorScreenPoint = real;

  for (const s of ['loading', 'login', 'nodevice', 'offline', 'error']) { p.simulate(s); await wait(250); await shot('15-bar-' + s);
    if (s === 'login') ok('안내 화면의 버튼과 닫기가 붙지 않음', (await js(`document.querySelector('.bar .hov').getBoundingClientRect().left - document.querySelector('.bar .btn').getBoundingClientRect().right`)) >= 8); }
  ok('오류 상태 화면', (await text('.bar .title-text')) === 'Spotify 응답 없음');
  await click('[data-act="action"]', 300); ok('다시 시도', (await has('.bar .ctrls')) && p.state().status === 'ready');
  // 켤 때 플레이리스트를 못 불러왔어도(네트워크·로그인 전) 나중에 커버에 올리면 다시 불러와 목록이 열려야 한다
  { const real = p.playlists, n = errors.length;
    p.playlists = async () => { throw new Error('fetch failed'); };
    win.webContents.reload(); await wait(2500);
    p.playlists = real;
    win.webContents.sendInputEvent({ type: 'mouseMove', x: 3, y: 3 }); await wait(300);
    await move('.bar .art'); await wait(800);
    ok('처음 목록 불러오기에 실패해도 커버에 올리면 목록이 열림', await has('.bar-pan .mini-pan'));
    errors.length = n;
    win.webContents.sendInputEvent({ type: 'mouseMove', x: 3, y: 3 }); await wait(600); }

  // ---- YouTube Music (흉내 낸 재생 상태. 실제로는 Windows에서 설치한 YouTube Music 앱이 알려 준다) ----
  { const y = ctx.ytm, sent = [], away = async () => { win.webContents.sendInputEvent({ type: 'mouseMove', x: 3, y: 3 }); await wait(400); };
    y.bridge = { send: (c, a) => sent.push(a == null ? c : `${c} ${a}`), stop() {} };
    const ys = (x) => ({ app: 'Chrome._crx_cinhimbnkkghhklpknlkffjgod', status: 'Playing', title: '유튜브에서 듣는 곡', artist: '유튜브 가수', album: '', pos: 30000, end: 180000, at: Date.now(), next: true, prev: true, seek: true, ...x });
    const spTitle = p.track.title;
    ok('YouTube Music이 없으면 조종할 곳을 바꾸는 버튼이 없음', !(await has('.src-switch')) && (await has('.bar .sp-icon')));
    y.feed(ys()); await wait(400);
    ok('YouTube Music이 재생을 시작하면 그 곡을 보여 줌', (await text('.bar .title-text')) === '유튜브에서 듣는 곡' && (await has('.bar .yt-icon')) && !(await has('.bar .sp-icon')), await text('.bar .title-text'));
    ok('YouTube Music에서는 셔플·좋아요 버튼을 두지 않음', !(await has('.bar [data-act="shuffle"]')) && !(await has('.bar [data-act="like"]')) && (await has('.bar [data-act="prev"]')) && (await has('.bar [data-act="next"]')));
    // Windows에서 받은 커버 그림(data: 주소)이 실제로 그려진다
    y.thumb({ b64: require('electron').nativeImage.createFromBitmap(Buffer.alloc(96 * 64 * 4, 0x90), { width: 96, height: 64 }).toPNG().toString('base64') }); await wait(400);
    ok('YouTube Music 커버 표시', await js(`(() => { const i = document.querySelector('.bar img.cover'); return !!i && i.src.startsWith('data:image/') && i.naturalWidth === 64 && i.naturalHeight === 64; })()`));
    ok('커버에서 고른 색을 배경에 씀', /--cover:#[0-9a-f]{6}/i.test(await js(`document.querySelector('.bar').getAttribute('style')`)));
    await shot('19-ytm-bar');
    await click('.bar [data-act="toggle"]'); ok('멈춤이 YouTube Music으로 가고 화면이 바로 바뀜', sent.at(-1) === 'pause' && !(await has('.bar.is-playing')), sent.join());
    y.feed(ys({ status: 'Paused' })); await click('.bar [data-act="toggle"]'); ok('다시 재생', sent.at(-1) === 'play' && (await has('.bar.is-playing')));
    y.feed(ys());
    await click('.bar [data-act="next"]'); await click('.bar [data-act="prev"]'); ok('다음·이전 곡 명령', sent.slice(-2).join() === 'next,prev');
    await move('.bar .art'); await wait(700);
    ok('커버에 올려도 Spotify 목록을 띄우지 않음', !(await has('.bar-pan')));
    { const before = p.state().volume; app.emit('second-instance', {}, ['x', '--volup']); await wait(200);
      ok('YouTube Music을 듣는 중 음량 단축키: Spotify 음량을 건드리지 않고 안내만 함', p.state().volume === before && (await text('.bar .inline-toast')) === 'YouTube Music 음량은 그 앱에서 바꿔요', await text('.bar .inline-toast'));
      await wait(1500); }
    await away();
    await click('[data-act="expand"]', 600);
    ok('큰 카드: YouTube Music 표시, 좋아요·셔플·반복·음량 없음', (await has('.card .yt-logo')) && !(await has('.card .sp-logo')) && !(await has('.card [data-act="like"]')) && !(await has('.card [data-act="shuffle"]')) && !(await has('.card [data-act="repeat"]')) && !(await has('.card .vol')) && (await text('.card .times span:last-child')) === '3:00');
    ok('YouTube Music을 듣는 중에는 Spotify 플레이리스트·검색 버튼을 두지 않음', !(await has('.card [data-to="lists"]')) && !(await has('.card [data-to="search"]')) && !(await has('.card [data-act="open-spotify"]')));
    await shot('19-ytm-card');
    { const q = await at('.card [data-slide="seek"]'); win.webContents.sendInputEvent({ type: 'mouseMove', ...q }); win.webContents.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, ...q }); win.webContents.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, ...q }); await wait(200);
      ok('진행 바를 누르면 YouTube Music의 재생 위치를 옮김', /^seek \d+$/.test(sent.at(-1)) && Math.abs(Number(sent.at(-1).split(' ')[1]) - 90000) < 5000, sent.at(-1)); }
    y.feed(ys({ end: 0, seek: false, title: '길이를 모르는 곡' })); await wait(300);
    ok('길이를 모르는 곡은 진행 바를 누를 수 없고 시간 자리를 비워 둠', !(await has('.card [data-slide="seek"]')) && (await text('.card .times span:last-child')) === '-:--' && (await js(`document.querySelector('.card .track-bar [data-fill]').style.width`)) === '0%');
    y.feed(ys()); await wait(300);
    // 둘 다 켜져 있으면 표시를 눌러 조종할 곳을 바꾼다
    await click('.card .head .src-switch', 400);
    ok('표시를 누르면 Spotify로 바뀌고 플레이리스트 버튼도 돌아옴', (await has('.card .sp-logo')) && (await has('.card [data-to="lists"]')) && (await text('.card .title-text')) === spTitle && (await has('.card [data-act="like"]')) && ctx.hub.state().source === 'spotify', await text('.card .title-text'));
    await click('.card .head .src-switch', 400);
    ok('다시 누르면 YouTube Music으로', (await has('.card .yt-logo')) && (await text('.card .title-text')) === '유튜브에서 듣는 곡');
    // 설정의 계정 칸은 YouTube Music을 듣는 중에도 Spotify 연결 상태를 보여 준다
    await click('[data-act="nav"][data-to="settings"]', 400);
    { const t = await js(`document.querySelector('.panel').textContent`);
      ok('설정: YouTube Music을 듣는 중에도 Spotify 계정 상태를 보여 줌', t.includes('가짜 데이터로 체험 중') && t.includes('연결됨 · 재생·멈춤·이전·다음만 돼요'), t.slice(-120)); }
    await click('.p-head [data-act="back"]', 400);
    // 이 앱에서 Spotify 곡을 틀면 YouTube Music을 멈추고 Spotify로 넘어간다
    sent.length = 0; await js(`gyeot.player('playList', 'drive', 0)`); await wait(400);
    ok('Spotify 곡을 틀면 YouTube Music을 멈추고 Spotify로', sent.join() === 'pause' && ctx.hub.state().source === 'spotify' && (await text('.card .title-text')) === p.track.title, sent.join());
    y.feed(null); await wait(300);
    ok('YouTube Music 앱이 꺼지면 바꾸는 버튼이 사라짐', !(await has('.src-switch')) && (await has('.card .sp-logo')));
    await click('[data-act="collapse"]', 500); await away(); }

  await js(`document.querySelector('[data-act="close"]').click()`); await wait(200);
  ok('닫으면 숨김', !win.isVisible());
  ok('콘솔 오류 없음', errors.length === 0, errors.join(' | '));
  console.log(failed ? `\n실패 ${failed}건` : '\n모두 통과');
}
main().catch((e) => { failed++; console.error('중단:', e); }).finally(() => { app.exit(failed ? 1 : 0); });
setTimeout(() => { console.error('시간 초과'); app.exit(2); }, 240000);
