// 탭들과 앱 사이를 잇는다. 앱에는 한 번만 붙고, 조종할 탭 하나의 소식만 넘긴다. YouTube Music 안쪽 일은 모른다
const HOST = 'io.github.music_on_desk', PROTOCOL = 1;
// 이 코드의 버전. 폴더의 파일만 새것으로 바뀌면 Chrome은 manifest.json의 버전만 새로 읽고 이 코드는 옛것을 계속 돌리므로 따로 적는다
const CODE = '1.2.1';

// 재생 중인 탭, 없으면 마지막에 쓴 탭
function pickTab(tabs) {
  let best = null;
  for (const [id, t] of tabs) { const b = best && tabs.get(best); if (!b || t.playing > b.playing || (t.playing === b.playing && t.at > b.at)) best = id; }
  return best;
}
function startWorker(chrome, calm = 5000) {
  const tabs = new Map(); // 포트 → { playing, at, can, queue, state }
  let app = null, active = null, tried = 0, clock = 0, stale = false;
  const tell = (m) => { try { app?.postMessage(m); } catch { /* 막 끊겼다 */ } };
  const hello = (t) => tell({ t: 'hello', protocol: PROTOCOL, version: chrome.runtime.getManifest().version, code: CODE, can: t.can });
  function intro() { const t = tabs.get(active); if (!t?.can) return; hello(t); if (t.queue) tell(t.queue); if (t.state) tell(t.state); }
  // 앱에서 '보기'를 누르면 그 탭을 앞으로 가져온다
  async function show(port, id) {
    try { const t = await chrome.tabs.update(port.sender.tab.id, { active: true }); await chrome.windows.update(t.windowId, { focused: true }); tell({ t: 'reply', id, ok: true, data: null }); }
    catch (e) { tell({ t: 'reply', id, ok: false, error: String(e?.message || e) }); }
  }
  function dial() {
    if (app || !tabs.size) return;
    chrome.alarms.clear('retry'); tried = Date.now();
    const p = app = chrome.runtime.connectNative(HOST);
    p.onMessage.addListener((m) => { const port = active; if (m?.cmd === 'update') stale = true; else if (port && m?.cmd === 'show') show(port, m.id); else if (port) port.postMessage(m); else tell({ t: 'reply', id: m?.id, ok: false, error: '탭 없음' }); });
    p.onDisconnect.addListener(() => {
      void chrome.runtime.lastError; // 앱이 꺼져 있거나 연결 등록이 없다. 읽어 두지 않으면 오류로 남는다
      if (app !== p) return;
      app = null; if (tabs.size) chrome.alarms.create('retry', { periodInMinutes: 0.5 });
    });
    intro();
  }
  const repick = () => { const next = pickTab(tabs); if (next === active) return false; active = next; intro(); return true; };
  chrome.runtime.onConnect.addListener((port) => {
    if (port.name && port.name !== 'ytm') return;
    const t = { playing: false, at: 0, can: null, queue: null, state: null };
    tabs.set(port, t);
    port.onMessage.addListener((m) => {
      if (m.t === 'reply') return tell(m);
      if (m.t === 'can') { t.can = m.can; if (active === port) hello(t); return; }
      if (m.t === 'queue') { t.queue = m; if (active === port) tell(m); return; }
      if (m.t !== 'state') return;
      Object.assign(t, { state: m, playing: !!m.playing, at: ++clock });
      if (!repick() && active === port) tell(m);
      if (!app && Date.now() - tried > 10000) dial();
    });
    port.onDisconnect.addListener(() => {
      tabs.delete(port); repick();
      if (tabs.size) return;
      chrome.alarms.clear('retry'); const p = app; app = null; p?.disconnect(); // 앱이 곡을 지운다
      if (stale) setTimeout(() => { if (!tabs.size) chrome.runtime.reload(); }, calm); // 폴더에 새 확장이 와 있다. 열려 있는 탭은 끊기므로 다 닫힌 뒤에 바꾼다(새로고침한 것이면 곧 다시 붙는다)
    });
    repick(); dial();
  });
  chrome.alarms.onAlarm.addListener((x) => { if (x.name === 'retry') dial(); });
}
if (typeof module !== 'undefined') module.exports = { startWorker, pickTab, CODE };
else startWorker(chrome);
