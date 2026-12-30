// YouTube Music 페이지의 내부를 아는 유일한 파일. YouTube Music이 바뀌어 목록이나 재생이 안 되면 여기만 고친다.
// 공식으로 약속된 이름이 아니므로 하나가 없어져도 나머지는 되도록 따로따로 찾는다. 2026-12-28에 실제 페이지로 확인했다
function musicOnDeskAdapter(win, { kick = 700, settle = 100 } = {}) {
  const $ = (s) => win.document.querySelector(s);
  const app = () => $('ytmusic-app'), player = () => $('#movie_player'), queueEl = () => $('#queue');
  const store = () => queueEl()?.queue?.store?.store;
  const rawQueue = () => { const q = store()?.getState?.()?.queue; return Array.isArray(q?.items) ? q : null; };

  const text = (t) => (t?.runs ? t.runs.map((r) => r.text).join('') : t?.simpleText || '').trim();
  const ms = (t) => (/^\d+(:\d\d)+$/.test(t) ? t.split(':').reduce((m, v) => m * 60 + Number(v), 0) * 1000 : 0);
  // 목록에는 작은 그림, 지금 곡에는 가장 큰 그림
  const picture = (thumbnail, big) => { const l = thumbnail?.thumbnails || []; return (big ? l.at(-1) : l.find((x) => x.width >= 100) || l.at(-1))?.url || null; };
  // 응답 깊은 곳에서 이름으로 찾는다. 감싼 껍데기가 바뀌어도 견딘다
  function find(o, key, out = [], depth = 0) {
    if (o && typeof o === 'object' && depth < 40) for (const [k, v] of Object.entries(o)) { if (k === key) out.push(v); else find(v, key, out, depth + 1); }
    return out;
  }

  // ---- 대기열 ----
  const panel = (i) => i?.playlistPanelVideoRenderer || i?.playlistPanelVideoWrapperRenderer?.primaryRenderer?.playlistPanelVideoRenderer || null;
  const ids = (i) => { const p = panel(i); return p ? [p.videoId, ...find(i.playlistPanelVideoWrapperRenderer?.counterpart, 'playlistPanelVideoRenderer').map((x) => x.videoId)] : []; }; // 노래와 짝인 뮤직비디오도 같은 곡이다
  const track = (p, big) => ({ id: p.videoId, title: text(p.title), artist: text(p.shortBylineText) || text(p.longBylineText), durationMs: ms(text(p.lengthText)), cover: picture(p.thumbnail, big) });
  const seat = (i) => { const set = panel(i)?.playlistSetVideoId; return set ? { set } : {}; }; // 플레이리스트 안의 자리. 같은 곡이 두 번 들어 있어도 서로 다르다
  const nearest = (items, id, from) => items.reduce((best, i, k) => (ids(i).includes(id) && (best < 0 || Math.abs(k - from) < Math.abs(best - from)) ? k : best), -1);
  // 플레이리스트를 튼 직후에는 selectedItemIndex가 옛 값이다. 항목에 붙은 selected 표시와 재생 중인 곡으로 찾는다
  function locate(q, id) { const at = q.items.findIndex((i) => panel(i)?.selected === true); return at >= 0 && ids(q.items[at]).includes(id) ? at : nearest(q.items, id, q.selectedItemIndex); }
  function position(q) { const id = player()?.getVideoData?.()?.video_id, at = id ? locate(q, id) : -1; return at < 0 ? q.selectedItemIndex : at; }
  // 자동재생으로 이어질 곡은 대기열과 따로 들어 있다. 화면에는 대기열 뒤에 이어 붙인 번호로 다룬다. 전체 반복이면 끝에서 처음으로 돌아가 이어지지 않는다
  const auto = (q) => (q.autoplay !== false && q.repeatMode !== 'ALL' && Array.isArray(q.automixItems) ? q.automixItems : []);
  const joined = (q) => [...q.items, ...auto(q)];
  // at: 이어 붙인 번호. 읽을 수 없는 항목은 빼므로 보이는 순서와 다를 수 있다
  function queue() {
    const q = rawQueue();
    if (!q) return { index: -1, items: [] };
    const now = position(q), items = joined(q).flatMap((i, at) => { const p = panel(i); return p?.videoId ? [{ ...track(p), ...seat(i), at }] : []; });
    return { index: items.findIndex((t) => t.at === now), items };
  }
  const MODES = [['off', 'NONE'], ['all', 'ALL'], ['one', 'ONE']], shuffleBtn = () => $('ytmusic-player-bar .shuffle');
  const sound = () => store()?.getState?.()?.player, slider = () => $('#volume-slider'), muteBtn = () => $('ytmusic-player-bar .volume'); // 화면에 보이는 음량. 플레이어의 getVolume은 이 값을 환산한 것이라 다르다
  function state() {
    const p = player(), v = p?.getVideoData?.(), q = rawQueue(), modes = { shuffle: q?.shuffleEnabled === true, repeat: MODES.find((m) => m[1] === q?.repeatMode)?.[0] || 'off', volume: Math.round(sound()?.volume) || 0, muted: sound()?.muted === true };
    if (!v?.video_id) return { track: null, playing: false, positionMs: 0, ...modes };
    const at = q ? locate(q, v.video_id) : -1;
    const t = at >= 0 ? track(panel(q.items[at]), true) : { id: v.video_id, title: v.title || '', artist: v.author || '', durationMs: 0, cover: null };
    return { track: { ...t, durationMs: Math.round((p.getDuration?.() || 0) * 1000) || t.durationMs }, playing: [1, 3].includes(p.getPlayerState?.()), positionMs: Math.round((p.getCurrentTime?.() || 0) * 1000), ...modes };
  }

  // ---- 플레이리스트 ----
  const browse = (body) => app().networkManager.fetch('/browse', body);
  // 첫 응답과 이어받은 응답에서 항목과 다음 표시를 꺼낸다
  function chunk(r, names) {
    const box = names.map((n) => find(r, n)[0]).find(Boolean), items = box?.contents || box?.items || find(r, 'appendContinuationItemsAction')[0]?.continuationItems;
    if (!Array.isArray(items)) return null;
    return { items, next: find(items, 'continuationCommand')[0]?.token || box?.continuations?.[0]?.nextContinuationData?.continuation || null };
  }
  async function all(browseId, names) {
    const out = [], seen = new Set();
    let c = chunk(await browse({ browseId }), names);
    if (!c) throw new Error('shape: ' + names[0]); // 빈 목록과 구별한다
    while (c) { // 끝없는 라디오는 어느 순간 빈 응답이 온다
      out.push(...c.items);
      if (!c.next || seen.has(c.next) || out.length >= 5000) return out;
      seen.add(c.next);
      c = chunk(await browse({ continuation: c.next }), names);
    }
    return out;
  }
  async function lists() {
    if (win.ytcfg?.get?.('LOGGED_IN') === false) throw new Error('login');
    return (await all('FEmusic_liked_playlists', ['gridRenderer', 'gridContinuation'])).flatMap((i) => {
      const c = i.musicTwoRowItemRenderer, id = c?.navigationEndpoint?.browseEndpoint?.browseId;
      if (!id?.startsWith('VL') || id === 'VLSS') return []; // '새 재생목록' 버튼과 '나중에 들을 에피소드'는 곡 목록이 아니다
      const sub = c.subtitle?.runs || [], n = id.startsWith('VLRD') || sub.length < 2 ? null : /^\D*([\d,.]+)\D*$/.exec(sub.at(-1).text)?.[1]; // '노래 139곡'. 라디오에는 곡 수가 없다
      return [{ id: id.slice(2), name: text(c.title), count: n ? Number(n.replace(/\D/g, '')) : null, cover: picture(c.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail), liked: id === 'VLLM' }];
    });
  }
  const SHELF = ['musicPlaylistShelfRenderer', 'musicPlaylistShelfContinuation'];
  const songs = (items) => items.flatMap((i) => {
    const r = i.musicResponsiveListItemRenderer, id = r?.playlistItemData?.videoId, col = (k) => text(r.flexColumns?.[k]?.musicResponsiveListItemFlexColumnRenderer?.text);
    if (!id) return [];
    const set = r.playlistItemData.playlistSetVideoId, off = /GREY_OUT/.test(r.musicItemRendererDisplayPolicy || ''); // off: 재생할 수 없는 곡
    return [{ ...(set && { set }), ...(off && { off }), id, title: col(0), artist: col(1), durationMs: ms(text(r.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text)), cover: picture(r.thumbnail?.musicThumbnailRenderer?.thumbnail) }];
  });
  const listTracks = async (listId) => songs(await all('VL' + listId, SHELF));
  // 한 묶음(100곡쯤)만 준다. next: 앞에서 받은 다음 표시. 없으면 처음부터
  async function listPage(listId, next) {
    const c = chunk(await browse(next ? { continuation: next } : { browseId: 'VL' + listId }), SHELF);
    if (!c && !next) throw new Error('shape: ' + SHELF[0]);
    return { tracks: songs(c?.items || []), next: c?.next || null }; // 끝없는 라디오는 어느 순간 빈 응답이 온다
  }

  // 지금 로그인한 계정의 이름과 사진. 로그인하지 않았으면 null
  async function account() {
    const a = find(await app().networkManager.fetch('/account/account_menu', {}), 'activeAccountHeaderRenderer')[0], name = text(a?.accountName);
    return name ? { name, handle: text(a.channelHandle), photo: picture(a.accountPhoto) } : null;
  }

  // ---- 재생 ----
  // 막 연 탭에서는 곡만 바뀌고 소리가 나지 않아 한 번 더 부른다
  let again = 0;
  const ensure = () => { win.clearTimeout(again); again = win.setTimeout(() => { if (![1, 3].includes(player()?.getPlayerState?.())) player()?.playVideo?.(); }, kick); };
  const pause = () => { win.clearTimeout(again); player().pauseVideo(); }; // 그새 멈췄으면 다시 틀지 않는다
  function playQueue({ index, trackId }) {
    const q = rawQueue(), all = q ? joined(q) : [];
    let at = ids(all[index]).includes(trackId) ? index : nearest(all, trackId, index); // 그새 대기열이 바뀌었으면 가장 가까운 같은 곡
    if (at < 0) return { ok: false };
    if (at >= q.items.length) { // 자동재생 곡은 번호만 바꾸면 소리가 나지 않는다. 페이지가 하듯 대기열로 옮긴 뒤 고른다
      queueEl().dispatch({ type: 'SHIFT_AUTOPLAY_ITEMS', payload: [all[at]] });
      at = rawQueue().items.findLastIndex((i) => ids(i).includes(trackId));
      if (at < 0) return { ok: false };
    }
    queueEl().dispatch({ type: 'SET_INDEX', payload: at });
    ensure();
    return { ok: true };
  }
  // 필요한 값만 넘긴다. 응답에 든 이동 정보를 그대로 넘기면 대기열이 비었다. setId가 없으면 같은 곡 가운데 첫 번째가 나온다
  function playList({ listId, trackId, setId }) { app().handleNavigationEndpoint({ watchEndpoint: { videoId: trackId, playlistId: listId, ...(setId && { playlistSetVideoId: setId }) } }); ensure(); }

  // 곡을 섞고 되돌리는 일은 페이지의 단추가 한다. 누를 때마다 뒤집히므로 다를 때만 누른다
  function shuffle(on) { if ((rawQueue()?.shuffleEnabled === true) !== on) shuffleBtn().click(); }
  function repeat(mode) { const m = MODES.find((x) => x[0] === mode); if (!m) throw new Error('모르는 반복: ' + mode); queueEl().dispatch({ type: 'SET_REPEAT', payload: m[1] }); }

  // 막대를 움직인 것처럼 해야 화면과 소리가 함께 바뀐다. 0이면 페이지가 음소거로 바꾸고 전의 음량을 기억한다
  function volume(v) { if (!Number.isFinite(v)) throw new Error('모르는 음량: ' + v); const s = slider(); s.value = Math.max(0, Math.min(100, Math.round(v))); s.dispatchEvent(new Event('change', { bubbles: true })); }
  function mute(on) { if ((sound()?.muted === true) !== on) muteBtn().click(); }

  function can() {
    const q = rawQueue();
    return { queue: !!rawQueue(), playQueue: !!rawQueue() && typeof queueEl().dispatch === 'function', lists: typeof app()?.networkManager?.fetch === 'function', playList: typeof app()?.handleNavigationEndpoint === 'function',
      shuffle: typeof q?.shuffleEnabled === 'boolean' && !!shuffleBtn(), repeat: typeof q?.repeatMode === 'string' && typeof queueEl().dispatch === 'function',
      volume: Number.isFinite(sound()?.volume) && !!slider() && !!muteBtn() };
  }
  // 곡·대기열·재생 상태가 바뀌면 알린다. 돌려주는 함수를 부르면 그만둔다
  function subscribe(fn) {
    let t = 0;
    // 창이 가려지거나 최소화되면 Chrome이 타이머를 1초 단위로 늦춘다. 그때는 기다리지 않고 바로 알린다
    const run = () => { win.clearTimeout(t); t = 0; fn(); }, hit = () => { if (win.document.hidden) run(); else if (!t) t = win.setTimeout(run, settle); };
    const p = player(), v = $('video'), off = store()?.subscribe?.(hit), events = ['seeked', 'durationchange', 'play', 'pause'];
    p?.addEventListener?.('onStateChange', hit);
    for (const e of events) v?.addEventListener(e, hit);
    return () => { win.clearTimeout(t); if (typeof off === 'function') off(); p?.removeEventListener?.('onStateChange', hit); for (const e of events) v?.removeEventListener(e, hit); };
  }
  // 지켜보는 대상. 새로 만들어졌는지 알아볼 때 쓴다
  const targets = () => [player(), queueEl(), store(), $('video')];
  return { can, targets, state, queue, lists, listTracks, listPage, account, playQueue, playList, shuffle, repeat, volume, mute, subscribe,
    play: () => player().playVideo(), pause, seek: (to) => player().seekTo(to / 1000, true),
    next: () => $('.next-button.ytmusic-player-bar').click(), prev: () => $('.previous-button.ytmusic-player-bar').click() };
}
// 페이지에 module이라는 이름이 있어도 헷갈리지 않게 window로 가린다 (Node 시험에는 window가 없다)
if (typeof window === 'undefined') module.exports = { createAdapter: musicOnDeskAdapter };
