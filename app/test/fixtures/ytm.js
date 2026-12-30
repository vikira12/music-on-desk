// YouTube Music 페이지를 흉내 낸 자료. 2026-12-28에 실제 페이지에서 본 꼴에 가짜 곡 이름만 넣었다
const runs = (...t) => ({ runs: t.map((text) => ({ text })) });
const thumbs = (id) => ({ thumbnails: [60, 120, 544].map((w) => ({ url: `https://i.ytimg.com/vi/${id}/${w}.jpg`, width: w, height: w })) });
const panel = (id, title, artist = '하늘정원', len = '4:05') => ({ videoId: id, title: runs(title), shortBylineText: runs(artist), longBylineText: runs(artist, ' • ', '앨범'), lengthText: runs(len), thumbnail: thumbs(id), navigationEndpoint: { clickTrackingParams: 'x', watchEndpoint: { videoId: id, playlistId: 'PLold', params: 'zzz' } } });
const plain = (...a) => ({ playlistPanelVideoRenderer: panel(...a) });
// 지금 재생 중이라고 페이지가 표시한 항목
const marked = (i, set) => { Object.assign(i.playlistPanelVideoRenderer, { selected: true, playlistSetVideoId: set }); return i; };
// 노래와 뮤직비디오가 짝으로 묶인 항목
const wrapped = (id, other, ...a) => ({ playlistPanelVideoWrapperRenderer: { primaryRenderer: { playlistPanelVideoRenderer: panel(id, ...a) }, counterpart: [{ counterpartRenderer: { playlistPanelVideoRenderer: panel(other, ...a) } }] } });

const card = (browseId, name, ...sub) => ({ musicTwoRowItemRenderer: { title: runs(name), subtitle: runs(...sub), thumbnailRenderer: { musicThumbnailRenderer: { thumbnail: thumbs(browseId) } }, navigationEndpoint: { browseEndpoint: { browseId } } } });
const NEW = { musicTwoRowItemRenderer: { title: runs('새 재생목록'), navigationEndpoint: { createPlaylistEndpoint: {} } } };
const LISTS = { responseContext: {}, contents: { singleColumnBrowseResultsRenderer: { tabs: [{ tabRenderer: { content: { sectionListRenderer: { contents: [{ gridRenderer: { items: [NEW,
  card('VLLM', '좋아요 표시한 음악', '자동 재생목록'), card('VLPLwork', '작업할 때', '하늘', ' • ', '노래 139곡'), card('VLRDmix', '윤슬 10 라디오', '윤슬 10, 바다새 등'), card('VLSS', '나중에 들을 에피소드', '자동', ' • ', '3개')] } }] } } } }] } } };

const row = (i, extra = {}) => ({ musicResponsiveListItemRenderer: { playlistItemData: { videoId: 'v' + i, playlistSetVideoId: 'S' + i }, thumbnail: { musicThumbnailRenderer: { thumbnail: thumbs('v' + i) } },
  flexColumns: [`곡 ${i}`, '하늘정원', '앨범'].map((t) => ({ musicResponsiveListItemFlexColumnRenderer: { text: runs(t) } })), fixedColumns: [{ musicResponsiveListItemFixedColumnRenderer: { text: runs('3:18') } }], ...extra } });
const more = (token) => ({ continuationItemRenderer: { continuationEndpoint: { continuationCommand: { token } } } });
const range = (a, b) => Array.from({ length: b - a }, (_, i) => row(a + i));
const PAGE1 = { contents: { twoColumnBrowseResultsRenderer: { secondaryContents: { sectionListRenderer: { contents: [{ musicPlaylistShelfRenderer: { contents: [...range(0, 100), more('T1')] } }, { musicShelfRenderer: { title: runs('추천'), contents: [row(900)] } }] } } } } };
const PAGE2 = { onResponseReceivedActions: [{ appendContinuationItemsAction: { continuationItems: [...range(100, 137), { musicResponsiveListItemRenderer: { ...row(137).musicResponsiveListItemRenderer, playlistItemData: undefined } }, row(138, { musicItemRendererDisplayPolicy: 'MUSIC_ITEM_RENDERER_DISPLAY_POLICY_GREY_OUT' })] } }] };

// 흉내 낸 window. log: 페이지에 보낸 명령
function page({ loggedIn = true, items = [plain('a', '밤 산책'), wrapped('b', 'b-mv', '물결 소리', '윤슬', '1:02:03'), plain('c', '느린 오후')], auto, autoplay = true, selected = 0, video = 'a', state = 1, fetch, drop = [], late = false } = {}) {
  const log = [], st = { queue: { items, selectedItemIndex: selected, repeatMode: 'NONE', shuffleEnabled: false, ...(auto && { automixItems: auto, autoplay }) }, player: { volume: 31, muted: false } }, subs = new Set();
  const store = { getState: () => st, dispatch: (a) => log.push(a), subscribe: (f) => { subs.add(f); return () => subs.delete(f); } };
  // 자동재생 곡을 고르면 실제 페이지도 그 곡을 대기열 끝으로 옮긴다
  const dispatch = (a) => { log.push(a); const q = st.queue; if (a.type === 'SET_REPEAT') st.queue = { ...q, repeatMode: a.payload }; if (a.type === 'SHIFT_AUTOPLAY_ITEMS') st.queue = { ...q, items: [...q.items, ...a.payload], automixItems: q.automixItems.filter((i) => !a.payload.includes(i)) }; };
  const videoEl = Object.assign(new EventTarget(), {});
  const player = { state, video, time: 12.5, duration: 245, on: [], getPlayerState() { return this.state; }, getVideoData() { return { video_id: this.video, title: '영상 제목', author: '영상 가수' }; }, getCurrentTime() { return this.time; }, getDuration() { return this.duration; },
    playVideo() { log.push('play'); }, pauseVideo() { log.push('pause'); }, seekTo(s) { log.push('seek ' + s); }, addEventListener(n, f) { this.on.push([n, f]); }, removeEventListener(n, f) { this.on = this.on.filter((x) => x[1] !== f); } };
  // 실제 페이지처럼 막대가 바뀌면 소리도 바뀐다. 0으로 내리면 음소거가 되고 전의 음량은 남는다
  const slider = Object.assign(new EventTarget(), { value: 31 });
  slider.addEventListener('change', () => { log.push('volume ' + slider.value); st.player = slider.value > 0 ? { volume: slider.value, muted: false } : { ...st.player, muted: true }; });
  const asked = [];
  const els = {
    '#queue': { queue: { store: { store } }, dispatch },
    'ytmusic-app': { networkManager: { fetch: async (url, body) => { asked.push([url, body]); return (fetch || defaults)(url, body); } }, handleNavigationEndpoint: (e) => log.push(e) },
    '#movie_player': player, video: videoEl,
    'ytmusic-player-bar .shuffle': { click: () => { log.push('shuffle'); st.queue = { ...st.queue, shuffleEnabled: !st.queue.shuffleEnabled }; } },
    '#volume-slider': slider, 'ytmusic-player-bar .volume': { click: () => { log.push('mute'); st.player = { ...st.player, muted: !st.player.muted }; } },
    '.next-button.ytmusic-player-bar': { click: () => log.push('next') }, '.previous-button.ytmusic-player-bar': { click: () => log.push('prev') }
  };
  for (const d of drop) delete els[d];
  const q = els['#queue'], ready = () => { q.queue = { store: { store } }; }; if (late) q.queue = undefined; // late: 대기열 칸은 있는데 속은 ready()를 부를 때 생긴다
  return { ytcfg: { get: (k) => (k === 'LOGGED_IN' ? loggedIn : undefined) }, document: { querySelector: (s) => els[s] || null }, setTimeout, clearTimeout, log, asked, st, subs, player, videoEl, els, ready };
}
const ACCOUNT = { actions: [{ openPopupAction: { popup: { multiPageMenuRenderer: { header: { activeAccountHeaderRenderer: { accountName: runs('하늘'), channelHandle: runs('@haneul'), accountPhoto: { thumbnails: [{ url: 'https://yt3.ggpht.com/a', width: 108, height: 108 }] } } } } } } }] };
function defaults(url, body) {
  if (url === '/account/account_menu') return ACCOUNT;
  if (url !== '/browse') throw new Error('쓰지 않는 주소: ' + url);
  if (body.browseId === 'FEmusic_liked_playlists') return LISTS;
  if (body.browseId === 'VLPLwork') return PAGE1;
  if (body.continuation === 'T1') return PAGE2;
  throw new Error('404');
}
module.exports = { page, plain, marked, wrapped, row, more, PAGE1 };
