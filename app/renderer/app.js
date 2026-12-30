/* 화면 상태, 마우스 처리, 그리기. 재생 정보는 main 프로세스의 플레이어에서 받는다. */
(function () {
  'use strict';
  const G = window.Gyeotnun, api = window.gyeot;
  const stage = document.getElementById('stage');
  const MINI = 72, BAR = 360, CARD = 320;

  const ui = {
    view: 'bar', enter: '', slide: '', toast: null, back: false,
    open: false, panList: null, panTracks: null, panOrder: null, panShuf: null, panSort: '', panReal: null, sortedPlay: null, panFlip: false, center: 0,
    lists: null, list: null, tracks: null, parts: {}, target: null, filter: '', from: 'card',
    query: '', results: null, recent: null,
    draft: null, fix: -1, matching: false, making: false, picking: false, confirm: '', into: false, form: null
  };
  let S, L, P;                       // 설정, 창 안 배치, 재생 상태
  const nextImg = new Image();
  let shownKey = '', ab = false, dir = 'next', scrub = null;
  let tHover, tMorph, tToast, tSearch, toastId = 0;
  const shifts = new Map();          // 곡명이 넘치는 길이 (화면별)

  const TYPING = ['search', 'add', 'imports', 'draft', 'sub'];
  const progress = () => {
    if (!P.track) return 0;
    if (scrub?.kind === 'seek') return scrub.f * P.track.durationMs;
    return Math.min(P.track.durationMs || Infinity, P.progressMs + (P.playing && P.status === 'ready' ? Date.now() - P.at : 0)); // 길이를 모르는 곡은 막지 않는다
  };
  const reason = (e) => /Error: !(.+)$/.exec(e.message)?.[1]
    || (/Restriction violated/i.test(e.message) ? '지금은 그 곡을 바로 틀 수 없어요. Spotify 앱에서 한 번 재생한 뒤 다시 눌러 보세요'
      : /fetch failed|Failed to fetch|net::ERR_/i.test(e.message) ? '인터넷 연결을 확인해 주세요' : '요청을 처리하지 못했어요');
  async function call(cmd, ...args) {
    try { return await api.player(cmd, ...args); } catch (e) { console.error(cmd, e); flash(reason(e)); throw e; }
  }
  const run = (cmd, ...args) => call(cmd, ...args).catch(() => {});

  /* ---------- 그리기 ---------- */
  const shiftKey = () => ui.view + '|' + P.track?.id;
  function model() {
    // 가로 바는 뒤집지 않는다. 오른쪽 끝 타일에서 막 펼친 순간에는 창 배치(L)가 아직 뒤집힌 채라, 그대로 쓰면 커버가 오른쪽에 한 번 그려졌다 왼쪽으로 튄다
    return { ...P, ...ui, settings: S, layout: L, flip: L.flip && ui.view !== 'bar', progress: progress(), shift: shifts.get(shiftKey()) || 0 };
  }
  // 버튼을 누르고 있는 동안에는 다시 그리지 않고 뗀 뒤에 그린다. 누른 버튼이 새로 그려지거나 다른 곡으로 바뀌면 클릭이 사라진다
  let hold = 0, owed = false;
  function unhold() { clearTimeout(hold); hold = 0; if (owed) render(); }
  function render() {
    if (hold) { owed = true; return; }
    owed = false;
    const o = model(), v = ui.view, tile = S.shape === 'tile';
    let html, w;
    if (v === 'mini') {
      w = tile ? 72 : 64;
      html = G.mini(o) + (ui.open && ui.lists ? G.miniPanels(o) : '');
    } else if (v === 'grow' || v === 'shrink') { w = BAR; html = G.morphing(o, v); }
    else if (v === 'bar') { w = BAR; html = G.miniBar(o) + (ui.open && ui.lists ? G.miniPanels(o, true) : ''); }
    else { w = CARD; html = G[v](o); }
    const left = L.flip ? L.ox + MINI - w : L.ox;
    const top = v === 'mini' ? L.oy + (tile ? 0 : 4) : w === CARD ? L.oy - L.cardUp : L.oy;
    const box = v === 'mini' ? `width:${w}px;height:${w}px;` : w === BAR ? 'width:360px;height:72px;' : '';
    const full = `<div class="${v === 'mini' ? 'mini-host' : 'host'}" style="${box}left:${left}px;top:${top}px">${html}</div>`;

    // 화면 종류가 바뀌면 새로 그리고, 같으면 달라진 곳만 고쳐 애니메이션이 끊기지 않게 한다
    const key = [v, v === 'tracks' ? ui.list.id : '', ['mini', 'bar', 'card'].includes(v) ? P.status : ''].join(':');
    if (key !== shownKey || !stage.firstElementChild) { stage.innerHTML = full; shownKey = key; }
    else {
      const tpl = document.createElement('template');
      tpl.innerHTML = full;
      patch(stage.firstElementChild, tpl.content.firstElementChild);
    }
    measureTitle();
    trackShape();
  }
  function patch(a, b) {
    if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName || (a.nodeType === 1 && a.dataset.key !== b.dataset.key)) return a.replaceWith(b);
    if (a.nodeType === 3) { if (a.data !== b.data) a.data = b.data; return; }
    if (a.nodeName === 'svg') { if (a.outerHTML !== b.outerHTML) a.replaceWith(b); return; }
    if (a.nodeName === 'INPUT') { if (document.activeElement !== a && a.value !== b.getAttribute('value')) a.value = b.getAttribute('value'); return; }
    for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
    for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
    const ac = [...a.childNodes], bc = [...b.childNodes];
    bc.forEach((n, i) => (ac[i] ? patch(ac[i], n) : a.appendChild(n)));
    ac.slice(bc.length).forEach((n) => n.remove());
  }
  function measureTitle() {
    if (ui.view !== 'bar' && ui.view !== 'card') return;
    const el = stage.querySelector('[data-title]');
    if (!el || shifts.has(shiftKey())) return;
    const over = el.firstElementChild.offsetWidth - el.clientWidth;
    shifts.set(shiftKey(), over > 1 ? over + 24 : 0);
    if (over > 1) render();
  }
  function tick() {
    if (!P?.track || P.status !== 'ready') return;
    const ms = progress(), pct = (P.track.durationMs ? Math.min(100, ms / P.track.durationMs * 100) : 0).toFixed(2) + '%';
    const bar = stage.querySelector('[data-slide="seek"], .mini-prog');
    if (bar) { bar.querySelector('[data-fill]').style.width = pct; const k = bar.querySelector('[data-knob]'); if (k) k.style.left = pct; }
    const cur = stage.querySelector('[data-cur]'); if (cur) cur.textContent = G.fmt(ms);
    const lp = stage.querySelector('.mini.lp'); if (lp) lp.style.setProperty('--p', pct);
  }

  /* ---------- 화면 이동 ---------- */
  function go(view, enter = '') {
    clearTimeout(tMorph); clearTimeout(tHover);
    const typing = TYPING.includes(view);
    if (typing !== TYPING.includes(ui.view)) api.ui('typing', typing);
    Object.assign(ui, { view, enter, open: false, slide: '' });
    if (foreign()) ui.lists = null; // 담기 화면의 Spotify 목록이 YouTube Music 자리에 남지 않게
    if (view !== 'card' && view !== 'bar') ui.toast = null;
    if (view === 'mini' || view === 'bar') api.ui('set', 'view', view);
    render();
    if (view === 'search' || view === 'add') {
      const i = stage.querySelector('input');
      if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); tell(i); } // 쓰던 글이 남아 있으면 그 끝에서 이어 쓴다
      setTimeout(() => stage.querySelector('input')?.focus(), 60); // 창이 키보드를 받은 다음에 한 번 더 넣는다
    }
  }
  // Mac의 한글 입력기는 페이지가 알려 온 커서 자리를 믿는다. 그런데 Chromium은 누른 것을 처리하는 동안 바뀐 커서만 알리고, 빈 칸에서 빈 칸으로 가면 같은 자리로 보고 건너뛴다.
  // 그러면 입력기가 앞서 쓰던 자리로 알아 첫 낱말의 글자가 사라진다. 그래서 빈 칸에 들어갈 때마다 빈칸 하나를 넣었다 빼서 꼭 알리게 한다
  function tell(i) { if (S.mac && i?.type === 'text' && !i.value) { i.value = ' '; getSelection().removeAllRanges(); i.value = ''; } }
  function morph(kind) {
    if (kind === 'shrink') api.ui('set', 'view', 'mini'); // 접히는 쪽(왼쪽·오른쪽)이 먼저 정해지게
    go(kind);
    tMorph = setTimeout(() => endMorph(kind), kind === 'grow' ? 420 : 240);
  }
  function endMorph(kind) { const tile = S.shape === 'tile'; kind === 'grow' ? go('bar', tile ? 'unfold-tile' : 'unfold') : go('mini', tile ? '' : 'in'); }
  function fold() {
    if (ui.view === 'mini') morph('grow');
    else if (ui.view === 'bar') morph('shrink');
    else if (ui.view !== 'grow' && ui.view !== 'shrink') go('bar', 'collapse');
  }
  function flash(text, undo, icon, ms) {
    clearTimeout(tToast);
    ui.toast = { id: icon && ui.toast?.icon === icon ? ui.toast.id : 't' + ++toastId, text, undo, icon }; // 음량처럼 잇달아 바뀌는 알림은 같은 자리에서 글자만 바꾼다
    render();
    tToast = setTimeout(() => { ui.toast = null; render(); }, ms || (undo ? 3500 : icon ? 1400 : 2000));
  }

  /* ---------- 데이터 ---------- */
  const SP_VIEWS = ['search', 'add', 'imports', 'draft']; // YouTube Music을 듣는 중에도 Spotify 플레이리스트를 쓰는 화면
  const QUEUE = 'ytm:queue', isYtm = G.isYtm, sortOf = (id) => G.sortOf(id, S.trackSort);
  let listSeq = 0;
  // 받아 둔 목록이 그 화면에서 보여 줄 서비스의 것이 아닌지
  const foreign = (view = ui.view) => !!ui.lists?.length && ui.lists.some((l) => isYtm(l.id)) !== (P.listsFrom === 'ytmusic' && !SP_VIEWS.includes(view));
  const listsStale = () => !ui.lists?.length || foreign();
  // Spotify와 YouTube Music을 오가면 앞에서 받은 목록을 모두 버린다
  function resetLists() {
    panCache.clear(); openSeq++; realFor = ''; ui.parts = {};
    Object.assign(ui, { open: false, panList: null, panTracks: null, panOrder: null, panShuf: null, panSort: '', panReal: null, sortedPlay: null });
    if (SP_VIEWS.includes(ui.view)) return;
    Object.assign(ui, { lists: null, list: null, tracks: null, confirm: '' });
    if (ui.view === 'tracks') go('lists');
    loadLists();
  }
  // YouTube Music의 대기열이 바뀌면 보고 있는 '지금 재생목록'을 고친다
  async function refreshQueue() {
    panCache.delete(QUEUE);
    const t = await api.player('playlistTracks', QUEUE).catch(() => null), l = ui.lists?.find((x) => x.id === QUEUE);
    if (!t || P.listsFrom !== 'ytmusic') return;
    if (!!l !== !!t.length && ui.lists && !SP_VIEWS.includes(ui.view)) loadLists();
    if (l && t.length) Object.assign(l, { count: t.length, cover: (t[P.queueAt] || t[0]).cover });
    if (ui.view === 'tracks' && ui.list?.id === QUEUE) ui.tracks = t;
    if (ui.open) { if (ui.panList === QUEUE) Object.assign(ui, { panTracks: t, panOrder: playOrder(QUEUE, t) }); realFor = ''; syncNext(); }
    render();
    if (nowAt !== P.queueAt) scrollNow();
  }
  // '지금 재생목록'은 이미 재생한 곡부터 있으므로 지금 곡이 보이게 내린다
  let nowAt = -1;
  function scrollNow() {
    const el = stage.querySelector('[data-now]'), box = el?.closest('[data-wheel], .p-body');
    nowAt = P.queueAt;
    if (box && P.queueAt > 0) box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - 4;
  }
  async function loadLists(trackId = P.track?.id, fresh = false, deep = false) {
    const seq = ++listSeq, r = await call(SP_VIEWS.includes(ui.view) ? 'spotifyLists' : 'playlists', trackId, fresh, deep).catch(() => (foreign() ? [] : ui.lists || []));
    if (seq !== listSeq) return; // 늦게 온 예전 결과는 버린다
    ui.lists = r;
    if (ui.list) ui.list = r.find((l) => l.id === ui.list.id) || ui.list;
    render();
  }
  // 목록의 곡을 모두 받는다. parts에는 덜 받은 목록을 적어 둔다: 'load' 받는 중, 'cut' 받다가 끊김
  async function tracksOf(id) {
    try { const t = await call('playlistTracks', id); delete ui.parts[id]; return t; } catch (e) { if (ui.parts[id]) ui.parts[id] = 'cut'; throw e; }
  }
  async function reloadTracks() {
    const id = ui.list.id, t = await tracksOf(id).catch(() => null);
    if (t && ui.list?.id === id) { ui.tracks = t; render(); }
    loadLists();
  }
  // 열려 있는 목록에 바로 담고 뺀다
  async function editList(cmd, id, at) {
    const list = ui.list.id;
    try { await call(cmd, list, id, at); } catch { return false; }
    if (ui.list?.id === list) await reloadTracks();
    return true;
  }
  async function openList(id) {
    ui.list = ui.lists.find((l) => l.id === id); ui.tracks = null;
    go('tracks');
    const t = await tracksOf(id).catch(() => (ui.list?.id === id && ui.tracks) || []); // 받다가 끊겼으면 받은 데까지 둔다
    if (ui.list?.id === id) { ui.tracks = t; render(); if (id === QUEUE) scrollNow(); }
  }
  async function openAdd(track) {
    if (ui.view !== 'add') ui.from = ui.view;
    ui.target = track; ui.filter = ''; ui.lists = null;
    go('add');
    loadLists(track.id, true).then(() => ui.view === 'add' && ui.target === track && loadLists(track.id, false, true));
  }
  async function pickList(id, name, has) {
    const t = ui.target;
    if (ui.picking) return; // 두 번 눌러도 한 번만
    ui.picking = true;
    try { await call(has ? 'remove' : 'add', id, t.id); } catch { return; } finally { ui.picking = false; }
    leaveAdd();
    flash(has ? `‘${name}’에서 뺐어요` : `‘${name}’에 담았어요`, () => run(has ? 'add' : 'remove', id, t.id).then(() => (ui.view === 'tracks' ? reloadTracks() : loadLists())));
  }
  function leaveAdd() {
    // 담기를 연 곳으로 돌아간다
    ui.lists = null;
    if (ui.from === 'tracks' && !ui.list) go('card', 'back');
    else if (ui.from === 'tracks') { go('tracks'); tracksOf(ui.list.id).catch(() => null).then((t) => { if (t) { ui.tracks = t; render(); } }); } else go(ui.from === 'search' ? 'search' : 'card', ui.from === 'search' ? '' : 'back');
    loadLists(); // 화면을 옮긴 뒤에: 어느 쪽 목록을 받을지가 화면에 달려 있다
  }
  function setQuery(q, now) {
    clearTimeout(tSearch);
    ui.query = q; ui.results = null;
    const key = q.trim();
    if (key) tSearch = setTimeout(async () => {
      const r = await call('search', key).catch(() => []);
      if (ui.query.trim() === key) { ui.results = r; render(); }
    }, now ? 0 : 300);
    render();
  }
  function rememberQuery() {
    const q = ui.query.trim();
    if (q) api.ui('set', 'recentSearches', [q, ...S.recentSearches.filter((x) => x !== q)].slice(0, 6));
  }
  function allSongs() { return [...(ui.tracks || []), ...(ui.results || []), ...(ui.recent || [])]; }

  /* ---------- 멜론에서 가져오기 ---------- */
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function saveDrafts(list) { S = { ...S, drafts: list }; api.ui('set', 'drafts', list); }
  function keepDraft() {
    // 찾은 결과도 저장해 껐다 켜도 이어서 한다. 가짜 곡에서 찾은 결과는 저장하지 않는다
    const kept = (m) => ({ ...m, cands: m.status === 'ok' ? m.cands.filter((c) => c.id === m.pick) : m.cands });
    const d = { id: ui.draft.id, listId: ui.draft.listId, name: ui.draft.name.trim() || '멜론 플레이리스트', songs: ui.draft.songs.map(({ title, artist, m }) => (m && !P.demo ? { title, artist, m: kept(m) } : { title, artist })) };
    saveDrafts(S.drafts.some((x) => x.id === d.id) ? S.drafts.map((x) => (x.id === d.id ? d : x)) : [d, ...S.drafts]);
  }
  function openDraft(d) { loadLists(undefined, true); Object.assign(ui, { draft: { ...d, songs: d.songs.map((s) => ({ ...s })) }, fix: -1, matching: false }); go('draft'); }
  function takePaste(data) {
    const songs = Melon.parse(data);
    if (!songs.length) return flash('곡 목록을 찾지 못했어요');
    if (ui.view === 'draft') {
      const before = ui.draft.songs.length;
      ui.draft.songs = Melon.merge(ui.draft.songs, songs);
      keepDraft();
      const n = ui.draft.songs.length - before;
      return flash(n ? `${n}곡을 이어 붙였어요` : '이미 있는 곡이에요');
    }
    const used = new Set(S.drafts.map((d) => d.name)); let n = 1;
    while (used.has(`멜론 플레이리스트 ${n}`)) n++;
    openDraft({ id: newId(), name: `멜론 플레이리스트 ${n}`, songs });
    keepDraft();
    flash(`${songs.length}곡을 가져왔어요`);
  }
  document.addEventListener('paste', (e) => {
    if (ui.view !== 'imports' && ui.view !== 'draft') return;
    const data = { html: e.clipboardData.getData('text/html'), text: e.clipboardData.getData('text/plain') };
    // 이름 칸에 한 줄을 붙여넣을 때는 평소처럼
    if (e.target.matches?.('input') && !data.text.trim().includes('\n')) return;
    e.preventDefault();
    takePaste(data);
  });
  async function findSongs() {
    const d = ui.draft;
    ui.matching = true; ui.fix = -1; render();
    let n = 0;
    for (const s of d.songs.slice()) {
      if (!ui.matching || ui.draft !== d) break;
      if (s.m || !d.songs.includes(s)) continue;
      try { s.m = await api.match({ title: s.title, artist: s.artist }); } catch (e) { console.error(e); flash(/Error: !/.test(e.message) ? reason(e) : '찾다가 멈췄어요. 다시 눌러 주세요'); break; }
      if (ui.draft === d && ++n % 20 === 0) keepDraft();
      if (ui.draft === d && ui.view === 'draft') render();
    }
    if (ui.draft === d) { ui.matching = false; keepDraft(); if (ui.view === 'draft') render(); }
  }
  async function refind(q) {
    const s = ui.draft.songs[ui.fix];
    const r = await call('search', q).catch(() => null);
    if (!r) return;
    s.m = { status: r.length ? 'check' : 'none', pick: null, cands: r.slice(0, 6) };
    keepDraft();
    r.length ? render() : flash('결과가 없어요');
  }

  /* ---------- 구독 ---------- */
  const monthLater = () => { const d = new Date(); return Subs.advance({ date: Subs.ymd(d) }, Subs.ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1))).date; };
  function saveSubs(list) { S = { ...S, subs: list }; api.ui('set', 'subs', list); }
  function saveForm() {
    const f = ui.form, name = f.name.trim(), price = Number(String(f.price).replace(/[,\s원]/g, ''));
    f.error = !name ? '이름을 적어 주세요.' : !String(f.price).trim() || !Number.isInteger(price) || price < 0 ? '요금을 숫자로 적어 주세요.' : !Subs.isDate(f.date) ? '날짜를 골라 주세요.' : Subs.daysUntil(f.date, Subs.ymd(new Date())) < 0 ? '오늘이나 앞으로의 날짜를 골라 주세요.' : '';
    if (f.error) return render();
    const s = { id: f.id || newId(), name, price, date: f.date, day: Number(f.date.slice(8)), trial: f.trial };
    saveSubs(f.id ? S.subs.map((x) => (x.id === f.id ? s : x)) : [...S.subs, s]);
    go('subs'); flash('저장했어요');
  }

  /* ---------- 초소형: 마우스를 올리면 목록 ---------- */
  // 지금 재생 중인 목록이면 '지금 곡 → 다음 곡들' 순서(셔플과 상관없이 재생목록 순서 그대로). 아니면 null
  // 지금 재생 중인 목록의 정렬을 바꾸면, 지금 곡을 그 자리에서 이어서 틀면서 다음 곡들을 새 정렬 순서로 바꾼다 (Spotify처럼 보이는 순서 = 재생 순서)
  function resortPlayback() {
    if (!ui.panOrder || !P.track || !P.playing || P.shuffle || !ui.panTracks || P.context?.listId !== ui.panList) return; // 다른 앨범 등을 듣는 중이면 정렬만 바꾼다
    const at = ui.panTracks.findIndex((t) => t.id === P.track.id);
    if (at < 0) return;
    ui.panReal = null; realFor = ''; // 재생 순서가 바뀌므로 이전 대기열 정보는 버리고 새로 받는다
    Promise.resolve(playShown(ui.panList, ui.panTracks, at, P.progressMs + (Date.now() - P.at))).then(() => syncNext());
  }
  // 정렬을 바꿔 뒀으면 보이는 순서대로, 기본 순서거나 셔플 중이면 플레이리스트 그대로 튼다
  function playShown(listId, tracks, at, posMs) {
    if (tracks?.[at]?.off) at = tracks.findIndex((t, i) => i > at && !t.off); // 재생할 수 없는 곡은 건너뛴다
    if (sortOf(listId) === 'default' || P.shuffle || !tracks?.length) { ui.sortedPlay = null; return run('playList', listId, at, posMs, tracks?.[at]?.id, tracks?.[at]?.set); }
    const rows = G.sortTracks(tracks, S.trackSort, listId === 'liked'), k = Math.max(0, rows.findIndex(([, i]) => i === at));
    ui.sortedPlay = { id: listId, mode: S.trackSort };
    return run('playSorted', listId, [...rows.slice(k), ...rows.slice(0, k)].map(([t]) => t.id), posMs); // 전부 넘기면 앱이 100곡씩 이어 붙인다
  }
  // 지금 곡이 이 목록에 있으면 '지금 곡부터' 보인다. Spotify가 다른 플레이리스트를 틀고 있다고 알려 줄 때만 뺀다
  // (재생 정보가 비어 있거나 곡만 따로 튼 경우에도 구분이 풀리지 않게 한다)
  function playOrder(id, tracks) {
    if (!P.track || !tracks || id === QUEUE) return null; // '지금 재생목록'은 이미 재생 순서대로다
    const ctx = P.context?.listId;
    if (ctx && ctx !== id) return null;
    const at = tracks.findIndex((t) => t.id === P.track.id);
    if (at < 0) return null;
    const ks = [...tracks.keys()];
    return [at, ...ks.slice(at + 1), ...ks.slice(0, at)];
  }
  // Spotify가 실제로 이어 틀 곡(셔플·직접 넣은 대기열 반영)을 가져와, 목록의 '다음 재생'이 넘겼을 때 나오는 곡과 같게 한다
  let realFor = '';
  async function syncNext() {
    const id = P.track?.id;
    if (!ui.open || !id || realFor === id) return;
    realFor = id;
    const tracks = await call('nextTracks').catch(() => null);
    if (!tracks) { realFor = ''; return; }
    if (P.track?.id !== id || !ui.open) return;
    ui.panReal = { for: id, ids: tracks.map((t) => t.id), tracks };
    render();
  }
  // 본 목록은 기억해 두었다가 바로 보여 주고, 뒤에서 새로 받아 달라졌을 때만 고친다 (플레이리스트를 바꿀 때 기다리지 않게)
  const panCache = new Map(), warming = new Set();
  const sameTracks = (a, b) => a.length === b.length && a.every((t, i) => t.id === b[i].id);
  function warm(id) { // 마우스를 올린 목록을 미리 받아 둔다 (같은 요청은 앱이 한 번만 보낸다)
    if (!id || panCache.has(id) || warming.has(id)) return;
    warming.add(id);
    tracksOf(id).then((t) => { if (t) panCache.set(id, t); }).catch(() => {}).finally(() => warming.delete(id));
  }
  let openSeq = 0, opening = null; // opening: 곡을 기다리느라 아직 열지 못한 목록
  async function openPan(listId) {
    const view = ui.view, seq = ++openSeq; // 불러오는 사이 화면이 바뀌면(커버를 눌러 접는 등) 열지 않는다
    if (listsStale()) await loadLists(); // 불러오기에 실패해 빈 목록이면 다시 불러온다
    else if (P.listsFailed) loadLists(); // '지금 재생목록'만 있으면 그것부터 보여 주고 나머지를 다시 불러온다
    if (seq !== openSeq || !ui.lists) return;
    // 처음엔 지금 재생 중인 목록, 한 번 고른 뒤에는 다시 올려도 그 목록을 그대로 보여 준다
    const has = (x) => x && ui.lists.some((l) => l.id === x), id = listId || (has(ui.panList) ? ui.panList : has(P.context?.listId) ? P.context.listId : ui.lists[0]?.id);
    if (!id) return;
    let flipped = false;
    const show = (tracks) => {
      // 지금 재생 중인 목록이면 Spotify의 재생목록처럼 '지금 곡 → 다음에 나올 곡' 순서로 보여 준다
      const order = playOrder(id, tracks);
      if (seq !== openSeq || ui.view !== view || !['mini', 'bar'].includes(view) || (listId && !ui.open)) return false; // 그 사이 다른 목록을 눌렀거나 화면이 바뀜
      if (!flipped) { ui.panFlip = !!listId && !ui.panFlip; flipped = true; }
      const shown = G.sortTracks(tracks, sortOf(id), id === 'liked'); // center는 화면에 보이는 순서의 번호
      Object.assign(ui, { panList: id, panTracks: tracks, panOrder: order, panShuf: null, open: true, center: order ? 0 : Math.max(0, shown.findIndex(([t]) => t.id === P.track?.id)) });
      render();
      const wheel = stage.querySelector('[data-wheel]');
      if (wheel) wheel.scrollTop = Math.max(0, (ui.center - 1) * 44);
      if (id === QUEUE) scrollNow();
      realFor = ''; syncNext();
      return true;
    };
    const cached = panCache.get(id);
    let drawn = cached ? show(cached) : false;
    if (!cached && listId && ui.open && seq === openSeq) { // 처음 보는 목록도 이름부터 바로 바꾼다 (곡은 받아 오는 대로 채움)
      Object.assign(ui, { panList: id, panTracks: [], panOrder: null, panShuf: null, panReal: null }); realFor = ''; render(); drawn = true;
    }
    const wait = opening = drawn ? null : { id, show: (t) => { drawn = show(t); } };
    const part = () => (!cached && ui.open && ui.panList === id && ui.panTracks?.length ? ui.panTracks : null); // 받는 중에 먼저 보여 준 곡
    const fresh = await tracksOf(id).catch(() => null);
    if (opening === wait) opening = null;
    if (!fresh) { if (!cached && !part()) show([]); return; }
    panCache.set(id, fresh);
    if (part()) return fillPan(id, fresh); // 보던 자리를 지키며 나머지를 채운다
    if (!drawn || !cached || !sameTracks(cached, fresh)) show(fresh);
  }
  function fillPan(id, tracks) { Object.assign(ui, { panTracks: tracks, panOrder: playOrder(id, tracks) }); render(); syncNext(); }
  // 긴 플레이리스트는 받은 데까지 먼저 온다
  api.on('tracks', ({ id, tracks }) => {
    if (!S) return;
    const load = (show) => { ui.parts[id] = 'load'; show(); };
    if (ui.view === 'tracks' && ui.list?.id === id && !(ui.tracks?.length >= tracks.length)) load(() => { ui.tracks = tracks; render(); });
    if (ui.open && ui.panList === id && !(ui.panTracks?.length >= tracks.length)) load(() => fillPan(id, tracks));
    else if (!ui.open && opening?.id === id) load(() => opening.show(tracks));
  });
  // 확장 없이 YouTube Music을 듣는 중에는 띄울 목록이 없다(Spotify 플레이리스트를 띄우면 헷갈린다)
  const canPan = () => P.status === 'ready' && (P.source !== 'ytmusic' || P.listsFrom === 'ytmusic');
  let tWarm;
  stage.addEventListener('mouseover', (e) => {
    const row = e.target.closest?.('[data-act="pan-list"]'); // 목록 위에 잠깐 머물면 그 곡들을 미리 받아 둔다
    clearTimeout(tWarm); if (row) tWarm = setTimeout(() => warm(row.dataset.id), 120);
  });
  stage.addEventListener('mouseover', (e) => {
    if (ui.view === 'bar') { // 바: 앨범 커버나 목록 위에 있을 때만 열어 둔다
      clearTimeout(tHover);
      if (e.target.closest('.art, .bar-pan')) { if (!ui.open && !press && canPan()) tHover = setTimeout(() => openPan(), 150); }
      else if (ui.open) closePanSoon();
      return;
    }
    if (!e.target.closest('.mini-host')) return;
    clearTimeout(tHover);
    if (!ui.open && !press && canPan()) tHover = setTimeout(() => openPan(), 150);
  });
  stage.addEventListener('mouseout', (e) => {
    if (ui.view === 'bar') { if (!e.relatedTarget?.closest?.('.art, .bar-pan')) closePanSoon(); return; }
    const host = e.target.closest('.mini-host');
    if (host && !host.contains(e.relatedTarget)) closePanSoon();
  });
  function closePanSoon() { clearTimeout(tHover); tHover = setTimeout(() => { openSeq++; opening = null; if (ui.open) { ui.open = false; render(); } }, 300); }

  /* ---------- 플레이리스트 끌어서 순서 바꾸기 (Spotify는 보관함 순서를 못 바꾸므로 이 앱에만 저장) ---------- */
  let dragList = null;
  const dropMark = (row, before) => {
    stage.querySelectorAll('.drop-before, .drop-after').forEach((r) => r.classList.remove('drop-before', 'drop-after'));
    if (row) row.classList.add(before ? 'drop-before' : 'drop-after');
  };
  const isBefore = (e, row) => { const r = row.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; };
  stage.addEventListener('dragstart', (e) => {
    const row = e.target.closest?.('[data-drag-id]');
    if (!row) return;
    dragList = row.dataset.dragId;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dragList);
    row.classList.add('is-dragging');
  });
  stage.addEventListener('dragover', (e) => {
    const row = dragList && e.target.closest?.('[data-drag-id]');
    if (!row || row.dataset.dragId === dragList) return;
    e.preventDefault();
    dropMark(row, isBefore(e, row));
  });
  stage.addEventListener('drop', (e) => {
    const row = dragList && e.target.closest?.('[data-drag-id]');
    if (!row || row.dataset.dragId === dragList) return;
    e.preventDefault();
    const order = [...stage.querySelectorAll('[data-drag-id]')].map((r) => r.dataset.dragId).filter((id) => id !== dragList);
    order.splice(order.indexOf(row.dataset.dragId) + (isBefore(e, row) ? 0 : 1), 0, dragList);
    S = { ...S, listOrder: order };
    api.ui('set', 'listOrder', order);
    dragList = null; render();
  });
  stage.addEventListener('dragend', () => { dragList = null; dropMark(null); stage.querySelectorAll('.is-dragging').forEach((r) => r.classList.remove('is-dragging')); });

  /* ---------- 빈 곳은 클릭이 뒤로 통과 ---------- */
  // 리눅스: 플레이어가 차지한 영역을 알려 창 모양을 맞춘다. 펼침 효과 동안은 따라가며 보낸다
  let shapeKey = '', shapeUntil = 0, shapeRaf = 0;
  function sendShape() {
    shapeRaf = 0;
    const rects = [...stage.querySelectorAll('.gp, .mini')].map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.height).map((r) => ({ x: r.x, y: r.y, width: r.width, height: r.height }));
    const key = JSON.stringify(rects) + S.size;
    if (key !== shapeKey) { shapeKey = key; api.ui('shape', rects); }
    if (Date.now() < shapeUntil) shapeRaf = requestAnimationFrame(sendShape);
  }
  function trackShape() {
    if (!S?.linux) return;
    shapeUntil = Date.now() + 700;
    shapeRaf ||= requestAnimationFrame(sendShape);
  }
  let through = true;
  function setThrough(on) { if (on !== through) { through = on; api.ui('through', on); } }
  addEventListener('mousemove', (e) => { if (!press && !scrub) setThrough(!e.target.closest?.('.gp, .mini')); });
  document.documentElement.addEventListener('mouseleave', () => { if (!press && !scrub) setThrough(true); if (ui.view === 'mini' || ui.view === 'bar') closePanSoon(); });

  /* ---------- 끌기: 5px 넘게 움직이면 창 이동, 아니면 클릭 ---------- */
  const FIXED = 'button:not([data-mini]):not(.art), input, label, [data-slide], .row, .p-body, .mini-pan';
  const PRESSABLE = '[data-act], [data-mini]';
  let press = null, dragged = false, late = null, synth = false;
  stage.addEventListener('pointerdown', (e) => {
    dragged = false; late = null;
    if (e.button !== 0) return;
    // 펼치는·접는 효과 중에 누르면 효과를 바로 끝내고, 그 자리에 생긴 버튼을 누른 것으로 본다 (뗄 때 그 버튼 위면 클릭)
    if (ui.view === 'grow' || ui.view === 'shrink') { endMorph(ui.view); late = document.elementFromPoint(e.clientX, e.clientY)?.closest(PRESSABLE) || null; return; }
    if (e.target.closest(PRESSABLE)) { clearTimeout(hold); hold = setTimeout(unhold, 1500); }
    const sl = e.target.closest('[data-slide]');
    if (sl) return startSlide(sl, e);
    if (!e.target.closest('.gp, .mini') || e.target.closest(FIXED)) return;
    press = { x: e.screenX, y: e.screenY, id: e.pointerId, el: e.target };
  });
  addEventListener('pointermove', (e) => {
    if (scrub) return moveSlide(e);
    if (!press || dragged || Math.abs(e.screenX - press.x) + Math.abs(e.screenY - press.y) < 5) return;
    dragged = true;
    clearTimeout(tHover); unhold();
    if (ui.open) { ui.open = false; render(); }
    if (press.el.isConnected) press.el.setPointerCapture(press.id);
    stage.querySelector('[data-mini]')?.classList.add('is-dragging');
    const host = stage.firstElementChild, r = host.getBoundingClientRect();
    api.ui('drag-start', ui.view === 'mini' ? { x: L.ox, y: L.oy, width: MINI, height: MINI } : { x: r.x, y: r.y, width: r.width, height: r.height });
  });
  function release(e) {
    setTimeout(unhold);
    if (late && e.type === 'pointerup' && document.elementFromPoint(e.clientX, e.clientY)?.closest(PRESSABLE) === late) { synth = true; setTimeout(() => { synth = false; }); late.click(); }
    late = null;
    if (scrub) return endSlide();
    if (!press) return;
    press = null;
    if (dragged) { api.ui('drag-end'); render(); }
  }
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);

  /* ---------- 진행 바 · 음량 · 투명도 ---------- */
  const fraction = (el, e) => { const r = el.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); };
  function startSlide(el, e) {
    el.setPointerCapture(e.pointerId);
    scrub = { el, kind: el.dataset.slide, f: fraction(el, e) };
    applySlide();
  }
  function moveSlide(e) { scrub.f = fraction(scrub.el, e); applySlide(); }
  function applySlide() {
    if (scrub.kind === 'alpha') scrub.f = Math.max(0.4, scrub.f); // 40%보다 흐리면 글자를 읽을 수 없다
    const { el, kind, f } = scrub, pct = f * 100 + '%';
    el.querySelector('[data-fill]').style.width = pct;
    const knob = el.querySelector('[data-knob]'); if (knob) knob.style.left = pct;
    if (kind === 'seek') { hint(el, f); tick(); }
    if (kind === 'volume') { P.volume = Math.round(f * 100); P.muted = false; }
    if (kind === 'alpha') { S = { ...S, alpha: Math.round(f * 100) }; render(); }
  }
  function endSlide() {
    const { el, kind, f } = scrub;
    if (kind === 'seek') { P.progressMs = f * P.track.durationMs; P.at = Date.now(); unhint(el); run('seek', P.progressMs); }
    if (kind === 'volume') run('volume', f * 100);
    if (kind === 'alpha') api.ui('set', 'alpha', S.alpha);
    scrub = null;
    render();
  }
  function hint(bar, f) {
    bar.classList.add('is-scrub');
    let s = bar.querySelector('s'), tip = bar.querySelector('.scrub-tip');
    if (!s) { s = document.createElement('s'); bar.appendChild(s); tip = document.createElement('span'); tip.className = 'scrub-tip'; bar.appendChild(tip); }
    s.style.width = tip.style.left = f * 100 + '%';
    tip.textContent = G.fmt(f * P.track.durationMs);
  }
  function unhint(bar) { bar.classList.remove('is-scrub'); bar.querySelectorAll('s, .scrub-tip').forEach((n) => n.remove()); }
  stage.addEventListener('mousemove', (e) => {
    if (scrub) return;
    const bar = e.target.closest('[data-slide="seek"]');
    stage.querySelectorAll('.is-scrub').forEach((n) => n !== bar && unhint(n));
    if (bar && P.track) hint(bar, fraction(bar, e));
  });
  stage.addEventListener('mouseleave', () => { if (!scrub) stage.querySelectorAll('.is-scrub').forEach(unhint); });

  /* ---------- 클릭 ---------- */
  const acts = {
    toggle: () => run('toggle'),
    next: () => { dir = 'next'; run('next'); },
    prev: () => { dir = 'prev'; run('prev'); },
    shuffle: () => run('shuffle', !P.shuffle),
    repeat: () => run('repeat', { off: 'all', all: 'one', one: 'off' }[P.repeat]),
    mute: () => run('mute', !P.muted),
    like: async () => {
      const id = P.track.id, on = !P.liked; // 하트는 앱이 바로 바꾸고, 알림도 응답을 기다리지 않는다 (실패하면 이유로 바뀐다)
      if (on) flash('좋아요 추가됨', () => run('like', id, false).then(() => loadLists()));
      else { ui.toast = null; render(); }
      try { await call('like', id, on); } catch { return; }
      loadLists();
    },
    source: (d) => run('source', d.to),
    undo: () => { const u = ui.toast?.undo; clearTimeout(tToast); ui.toast = null; render(); u?.(); },
    cover: () => morph('shrink'),
    expand: () => go('card', 'expand'),
    collapse: () => go('bar', 'collapse'),
    close: () => api.ui('hide'),
    back: () => {
      if (ui.view === 'add') return leaveAdd();
      if (ui.view === 'search') rememberQuery();
      if (ui.view === 'search' && ui.into) { ui.into = false; go('tracks'); return reloadTracks(); }
      go('card', 'back');
    },
    nav: (d) => {
      ui.back = false; ui.into = false; ui.confirm = '';
      if (d.to === 'lists') loadLists(undefined, true);
      if (d.to === 'search') { setQuery(''); run('recent').then((r) => { ui.recent = r || []; render(); }); }
      go(d.to);
    },
    'list-open': (d) => openList(d.id),
    'to-lists': () => { ui.back = true; ui.confirm = ''; go('lists'); loadLists(undefined, true); },
    'list-ask': (d) => { ui.confirm = d.id; render(); },
    'list-keep': () => { ui.confirm = ''; render(); },
    'list-del': async (d) => {
      const l = ui.lists.find((x) => x.id === d.id);
      ui.confirm = '';
      try { await call('deletePlaylist', d.id); } catch { return; }
      await loadLists();
      flash(`‘${l.name}’ 삭제했어요`, () => run('restorePlaylist', d.id).then(() => loadLists()));
    },
    'track-remove': async (d) => {
      const i = Number(d.i), t = ui.tracks[i], list = ui.list.id;
      if (await editList('remove', t.id)) flash('목록에서 뺐어요', () => run('add', list, t.id, i).then(() => (ui.list?.id === list ? reloadTracks() : loadLists())));
    },
    'track-add': () => { ui.into = true; setQuery(''); run('recent').then((r) => { ui.recent = r || []; render(); }); go('search'); },
    'into-add': (d) => editList('add', d.id),
    'into-remove': (d) => editList('remove', d.id),
    'track-play': (d) => playShown(ui.list.id, ui.tracks, Number(d.i)),
    'song-play': (d) => { rememberQuery(); run('playTrack', d.id); },
    'add-current': () => openAdd(P.track),
    add: (d) => { const t = allSongs().find((x) => x.id === d.id); if (t) { if (ui.view === 'search') rememberQuery(); openAdd(t); } },
    'add-pick': (d) => pickList(d.id, d.name, !!d.has),
    'add-new': async () => {
      if (ui.picking) return;
      let name = ui.filter.trim();
      if (!name) { const used = new Set(ui.lists?.map((l) => l.name)); let n = 1; while (used.has(`새 플레이리스트 ${n}`)) n++; name = `새 플레이리스트 ${n}`; }
      ui.picking = true;
      const l = await call('createPlaylist', name).catch(() => null);
      ui.picking = false;
      if (l) await pickList(l.id, l.name);
    },
    query: (d) => { const i = stage.querySelector('[data-input="query"]'); if (i) { i.value = d.q; i.focus(); } setQuery(d.q, true); },
    set: (d) => api.ui('set', d.name, d.val),
    'auto-start': () => api.ui('auto-start', !S.autoStart),
    'auto-update': () => api.ui('set', 'autoUpdate', !S.autoUpdate),
    update: () => api.ui('update'),
    extension: () => api.ui('extension'),
    paste: async () => takePaste(await api.clipboard()),
    'client-id': async () => flash(await api.clientId()),
    'to-imports': () => { ui.matching = false; go('imports'); },
    'draft-open': (d) => openDraft(S.drafts.find((x) => x.id === d.id)),
    'draft-del': (d) => { const old = S.drafts; saveDrafts(old.filter((x) => x.id !== d.id)); flash('목록을 삭제했어요', () => { saveDrafts(old); render(); }); },
    'song-drop': (d) => {
      const i = Number(d.i), s = ui.draft.songs[i], into = ui.draft;
      into.songs.splice(i, 1); ui.fix = -1; keepDraft();
      flash('목록에서 뺐어요', () => { if (ui.draft === into) { into.songs.splice(i, 0, s); keepDraft(); render(); } });
    },
    match: findSongs,
    'match-stop': () => { ui.matching = false; render(); },
    fix: (d) => { ui.fix = ui.fix === Number(d.i) ? -1 : Number(d.i); render(); },
    'fix-pick': (d) => { const m = ui.draft.songs[ui.fix].m; m.pick = d.id; m.status = 'ok'; ui.fix = -1; keepDraft(); render(); },
    'draft-make': async () => {
      const d = ui.draft, ids = [...new Set(d.songs.map((s) => s.m?.pick).filter(Boolean))], name = d.name.trim() || '멜론 플레이리스트';
      if (ui.making) return;
      ui.making = true; render();
      try {
        const made = G.madeList(ui.lists, d); // 버튼에 보인 그 플레이리스트
        const l = made ? await call('updateWith', made.id, name, ids) : await call('createWith', name, ids);
        d.listId = l.id; keepDraft();
        await loadLists();
        if (ui.view !== 'draft' || ui.draft !== d) return;
        await openList(l.id);
        flash(!made ? `${l.count}곡을 담았어요` : l.count ? `새로 ${l.count}곡을 담았어요` : '이미 모두 담겨 있어요');
      } catch { await loadLists(); } finally { ui.making = false; render(); }
    },
    'to-settings': () => go('settings'),
    'to-subs': () => go('subs'),
    'sub-new': () => { ui.form = { id: '', name: '', price: '', date: monthLater(), trial: false, error: '' }; go('sub'); },
    'sub-edit': (d) => { ui.form = { ...S.subs.find((s) => s.id === d.id), error: '' }; go('sub'); },
    'sub-plan': (d) => { const p = Subs.PRICES[d.i]; Object.assign(ui.form, { name: `${p.name} ${p.plan}`, price: p.price, error: '' }); render(); },
    'sub-trial': () => { ui.form.trial = !ui.form.trial; render(); },
    'sub-save': saveForm,
    'sub-del': () => { const old = S.subs; saveSubs(old.filter((s) => s.id !== ui.form.id)); go('subs'); flash('구독을 삭제했어요', () => { saveSubs(old); render(); }); },
    'on-top': () => api.ui('set', 'onTop', !S.onTop),
    'chrome-tabs': () => api.ui('set', 'chromeTabs', !S.chromeTabs),
    login: () => run('login'),
    logout: () => run('logout'),
    action: () => (['off', 'denied'].includes(P.status) ? go('settings') : run({ login: 'login', nodevice: 'openApp', ytoff: 'openYtm', ytidle: 'openYtm' }[P.status] || 'retry')),
    'open-spotify': () => run('openTrack'),
    // 누르면 그 플레이리스트를 바로 재생한다. 정렬을 바꿔 뒀으면 보이는 순서의 첫 곡부터 튼다
    'pan-list': async (d) => {
      if (d.id === QUEUE) return openPan(d.id); // 지금 곡부터 다시 틀 까닭이 없다
      if (sortOf(d.id) === 'default') { openPan(d.id); return playShown(d.id, panCache.get(d.id), 0); }
      openPan(d.id); // 화면부터 바꾸고
      const tracks = panCache.get(d.id) || await call('playlistTracks', d.id).catch(() => null); // 받아 둔 목록이 있으면 기다리지 않고 바로 튼다
      const first = tracks?.length ? G.sortTracks(tracks, S.trackSort, d.id === 'liked')[0] : null;
      playShown(d.id, tracks, first ? first[1] : 0);
    },
    'pan-sort': async (d) => {
      if (d.val === 'shuffle') { // 셔플 칸: Spotify가 셔플로 이어 틀 순서(지금 곡 → 다음 곡들)
        const at = ui.panOrder?.[0], byId = new Map((ui.panTracks || []).map((t, i) => [t.id, i]));
        const ids = await call('upNext').catch(() => []), next = ids.map((x) => byId.get(x)).filter((i) => i !== undefined && i !== at);
        ui.panShuf = [at, ...new Set(next)];
      }
      if (d.val !== 'shuffle') { ui.panSort = ''; S = { ...S, trackSort: d.val }; api.ui('set', 'trackSort', d.val); resortPlayback(); ui.panOrder = playOrder(ui.panList, ui.panTracks); } else ui.panSort = 'shuffle'; // 고른 정렬은 마우스를 떼도 남는다(큰 화면과 같은 설정)
      render(); const w = stage.querySelector('[data-wheel]'); if (w) w.scrollTop = 0; },
    'pan-song': (d) => playShown(ui.panList, ui.panTracks, Number(d.i))
  };
  stage.addEventListener('click', (e) => {
    if (e.isTrusted && synth) return; // 펼치는 중에 누른 것은 이미 대신 눌렀다
    if (hold) { clearTimeout(hold); hold = 0; } // 누른 것을 처리하며 바로 다시 그린다
    if (dragged) { dragged = false; return; }
    if (e.target.closest('[data-mini-toggle]')) return acts.toggle(); // 초소형 타일에서 커버 구석 버튼으로 바로 멈춤·재생
    if (e.target.closest('[data-mini]')) return morph('grow');
    const b = e.target.closest('[data-act]');
    if (b && !b.disabled) acts[b.dataset.act]?.(b.dataset);
  });
  stage.addEventListener('input', (e) => {
    if (S.mac) Hangul.typed(e.target, e);
    const name = e.target.dataset.input, text = Hangul.read(e.target);
    if (name === 'query') setQuery(text);
    if (name === 'filter') { ui.filter = text; render(); }
    if (name === 'draft-name') { ui.draft.name = text; keepDraft(); }
    if (name?.startsWith('f-')) ui.form[name.slice(2)] = text;
  });
  stage.addEventListener('compositionend', (e) => Hangul.settled(e.target));
  stage.addEventListener('focusin', (e) => { Hangul.reset(); tell(e.target); }); // 검색을 열 때는 창이 아직 키보드를 받기 전이라 이 신호가 나오지 않아 go()에서 따로 부른다
  addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Escape' && TYPING.includes(ui.view)) (stage.querySelector('.p-head [data-act]') || stage).click();
    if (e.key === 'Enter' && e.target.dataset?.input === 'fix' && Hangul.read(e.target).trim()) refind(Hangul.read(e.target).trim());
    if (e.key === 'Enter' && e.target.dataset?.input?.startsWith('f-')) saveForm();
    if (e.key === 'Enter' && e.target.dataset?.input === 'query') { rememberQuery(); setQuery(Hangul.read(e.target), true); }
  });
  stage.addEventListener('animationend', (e) => {
    // 펼침 효과의 clip-path가 남으면 그림자가 잘리므로 끝나면 뗀다
    if (['gp-unfold', 'gp-fold'].includes(e.animationName)) { ui.enter = ''; render(); }
  });

  /* ---------- 시작 ---------- */
  api.on('state', (s) => {
    if (!S) return;
    const changed = P.track && s.track && P.track.id !== s.track.id;
    const shufChanged = P.shuffle !== undefined && s.shuffle !== undefined && P.shuffle !== s.shuffle;
    const other = P.listsFrom !== s.listsFrom, queued = P.queueRev !== s.queueRev && s.listsFrom === 'ytmusic';
    const lost = (x) => !!x.listsFailed || x.can?.lists === false, healed = !other && s.listsFrom === 'ytmusic' && lost(P) && !lost(s);
    P = s;
    if (other) resetLists();
    if (s.nextCover && nextImg.src !== s.nextCover && /^https:/.test(s.nextCover)) nextImg.src = s.nextCover; // 다음 커버를 미리 받아 둔다
    if (!canPan()) ui.open = false;
    if (shufChanged) { ui.panReal = null; realFor = ''; setTimeout(() => ui.open && syncNext(), 700); } // 셔플을 켜고 끄면 이어 틀 곡이 바뀌므로 대기열을 다시 받는다 (Spotify가 섞는 시간을 잠깐 기다린다)
    if (changed) { ab = !ab; ui.slide = `${dir}-${ab ? 'a' : 'b'}`; dir = 'next'; if (!scrub) ui.toast = null; }
    if (ui.open && ui.panTracks) { // 곡이 바뀌면(목록을 눌러 재생을 시작한 때도) 목록이 '지금 곡부터'를 따라간다
      ui.panOrder = playOrder(ui.panList, ui.panTracks);
      if (changed) { ui.panShuf = null; ui.panReal = null; if (ui.panSort === 'shuffle') ui.panSort = ''; }
    }
    render();
    if (changed && ui.open) syncNext();
    if (queued && !other) refreshQueue();
    if (healed && !SP_VIEWS.includes(ui.view)) loadLists(); // 뒤에서 다시 부른 플레이리스트가 왔다
  });
  api.on('layout', (l) => { L = l; if (S) render(); });
  api.on('settings', (s) => { if (S) { S = s; shifts.clear(); render(); } });
  api.on('visible', (v) => { document.body.style.display = v ? '' : 'none'; if (v && S) render(); });
  api.on('fold', fold);
  // 단축키로 음량을 바꿨을 때: 소리 말고도 눈으로 알 수 있게 잠깐 보여 준다
  api.on('volume', (v) => {
    if (!S || !P.track) return;
    if (v == null) { // 연결됐는데 음량을 모르면 대개 옛 확장이다
      const how = P.link === 'ok' && { self: '탭을 잠시 닫았다 열면 음량을 바꿀 수 있어요', hand: 'Chrome 확장을 새로 고치면 음량을 바꿀 수 있어요', rpm: '새 rpm을 설치하면 음량을 바꿀 수 있어요' }[P.linkStale];
      return flash(how || 'YouTube Music 음량은 그 앱에서 바꿔요', null, 'muted', 4000);
    }
    P.volume = v; P.muted = false;
    flash(`음량 ${v}%`, null, v ? 'volume' : 'muted');
  });
  api.on('notice', (text) => S && flash(text, null, null, 4000));
  api.on('open', (v) => S && go(v));
  api.init().then(async (d) => {
    S = d.settings; L = d.layout; P = d.state;
    ui.view = S.view;
    document.documentElement.classList.toggle('linux', !!S.linux);
    await document.fonts.ready;
    render();
    setInterval(tick, 250);
    loadLists();
  });
})();
