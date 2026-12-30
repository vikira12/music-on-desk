// YouTube Music 페이지 안에서 돈다. adapter.js로 읽은 것을 바뀔 때마다 content.js에 넘기고, 앱이 시킨 일을 한다
function musicOnDeskPage(win, make) {
  const a = make(win), say = (m) => win.postMessage({ mod: 1, to: 'ext', m }, win.location.origin);
  const DO = new Map(Object.entries({
    account: () => a.account(), lists: () => a.lists(), listTracks: (x) => (x.page === true ? a.listPage(String(x.listId), x.next ? String(x.next) : null) : a.listTracks(String(x.listId))), // page: 한 묶음씩. 옛 앱은 한꺼번에 받는다
    playQueue: (x) => a.playQueue({ index: Number(x.index), trackId: String(x.trackId) }), playList: (x) => a.playList({ listId: String(x.listId), trackId: String(x.trackId), ...(x.setId && { setId: String(x.setId) }) }),
    play: () => a.play(), pause: () => a.pause(), next: () => a.next(), prev: () => a.prev(), seek: (x) => a.seek(Number(x.ms)),
    shuffle: (x) => a.shuffle(x.on === true), repeat: (x) => a.repeat(String(x.mode)),
    volume: (x) => a.volume(Number(x.value)), mute: (x) => a.mute(x.on === true)
  }));
  let can = '', queue = '', last = null, off = null, at = [];
  const safe = (f, or) => { try { return f(); } catch { return or; } };
  // all이 아니면 달라진 것만 보낸다. 재생 위치는 앱이 스스로 세므로 1초 넘게 어긋날 때만
  function push(all) {
    const c = a.can(), q = safe(a.queue, { index: -1, items: [] }), s = safe(a.state, { track: null, playing: false, positionMs: 0 }), cj = JSON.stringify(c), qj = JSON.stringify(q), now = Date.now();
    if (all || cj !== can) { can = cj; say({ t: 'can', can: c }); }
    if (all || qj !== queue) { queue = qj; say({ t: 'queue', ...q }); }
    const key = JSON.stringify([s.track, s.playing, s.shuffle, s.repeat, s.volume, s.muted]), guess = last ? last.pos + (s.playing ? now - last.now : 0) : 0;
    if (all || !last || key !== last.key || Math.abs(s.positionMs - guess) > 1000) { last = { key, pos: s.positionMs, now }; say({ t: 'state', ...s }); }
  }
  // 플레이어나 대기열이 늦게 생기거나 새로 만들어지면 다시 지켜본다
  function watch() {
    const t = a.targets();
    if (t.every((x, i) => x === at[i]) && off) return;
    at = t; off?.(); off = a.subscribe(() => push()); push(true);
  }
  win.addEventListener('message', async (e) => {
    if (e.source !== win || e.data?.mod !== 1 || e.data.to !== 'page') return;
    const { id, cmd, args } = e.data.m;
    if (cmd === 'sync') return push(true);
    try {
      const f = DO.get(cmd); if (!f) throw new Error('모르는 명령: ' + cmd);
      say({ t: 'reply', id, ok: true, data: (await f(args || {})) ?? null });
    } catch (err) { say({ t: 'reply', id, ok: false, error: String(err?.message || err).slice(0, 200) }); }
  });
  watch();
  win.setInterval(watch, 2000);
}
if (typeof window === 'undefined') module.exports = { startPage: musicOnDeskPage };
else musicOnDeskPage(window, musicOnDeskAdapter);
