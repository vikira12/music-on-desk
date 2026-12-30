/* 화면 렌더 함수 모음. design/components.js를 실제 데이터로 그리도록 옮긴 것.
   각 함수는 HTML 문자열을 돌려주고, data-act 버튼은 app.js가 한 곳에서 처리한다.
   data-key가 달라지면 app.js가 그 부분을 새로 그려 등장 애니메이션이 다시 재생된다. */
(function (global) {
  'use strict';

  /* ---------- 아이콘 (SVG) ---------- */
  const S = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
  const F = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${d}"/></svg>`;
  const I = {
    prev: F('M6 5.5h2v13H6zM19 6.2v11.6c0 .8-.9 1.3-1.6.8l-8.3-5.8a1 1 0 0 1 0-1.6l8.3-5.8c.7-.5 1.6 0 1.6.8z'),
    next: F('M16 5.5h2v13h-2zM5 6.2v11.6c0 .8.9 1.3 1.6.8l8.3-5.8a1 1 0 0 0 0-1.6L6.6 5.4C5.9 4.9 5 5.4 5 6.2z'),
    play: F('M8 5.6v12.8c0 .8.9 1.3 1.6.9l10.2-6.4a1 1 0 0 0 0-1.8L9.6 4.7C8.9 4.3 8 4.8 8 5.6z'),
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor"/><rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor"/></svg>',
    plus: S('<circle cx="12" cy="12" r="8.5"/><path d="M12 8.3v7.4M8.3 12h7.4"/>'),
    added: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor"/><path d="M8.2 12.3l2.6 2.6 5-5.4" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="stroke: var(--base)"/></svg>',
    expand: S('<path d="M14 4h6v6M10 20H4v-6M20 4l-6.5 6.5M4 20l6.5-6.5"/>', 'stroke-width="2"'),
    collapse: S('<path d="M4 14h6v6M20 10h-6V4M14 10l6.5-6.5M10 14l-6.5 6.5"/>'),
    close: S('<path d="M6 6l12 12M18 6L6 18"/>', 'stroke-width="2"'),
    settings: S('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
    shuffle: S('<path d="M3 7h3.2c2 0 3.2 1 4.3 2.8l2.6 4.6c1 1.7 2.3 2.6 4.3 2.6H20M3 17h3.2c1.3 0 2.3-.4 3.1-1.2M14.1 8.2C14.9 7.4 15.9 7 17.2 7H20M17.5 4.5L20 7l-2.5 2.5M17.5 14.5L20 17l-2.5 2.5"/>'),
    smart: S('<path d="M10.6 10l2.5 4.4c1 1.7 2.3 2.6 4.3 2.6H20M3 17h3.2c1.3 0 2.3-.4 3.1-1.2M14.1 8.2C14.9 7.4 15.9 7 17.2 7H20M17.5 4.5L20 7l-2.5 2.5M17.5 14.5L20 17l-2.5 2.5"/><path d="M5.6 2.2l1 2.9 2.9 1-2.9 1-1 2.9-1-2.9-2.9-1 2.9-1z" fill="currentColor" stroke="none"/>'),
    repeat: S('<path d="M4 11V9.5A3.5 3.5 0 0 1 7.5 6H20M17 3l3 3-3 3M20 13v1.5a3.5 3.5 0 0 1-3.5 3.5H4M7 21l-3-3 3-3"/>'),
    repeatOne: S('<path d="M4 11V9.5A3.5 3.5 0 0 1 7.5 6H20M17 3l3 3-3 3M20 13v1.5a3.5 3.5 0 0 1-3.5 3.5H4M7 21l-3-3 3-3"/><path d="M11 10.6l1.3-.9v4.6" stroke-width="1.6"/>'),
    volume: S('<path d="M4 9.5h3l4.5-4v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
    muted: S('<path d="M4 9.5h3l4.5-4v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'),
    library: S('<path d="M4 6h12M4 11h12M4 16h7"/><circle cx="16.5" cy="17.5" r="2.2"/><path d="M18.7 17.5V9.5l2.3.8"/>'),
    addList: S('<path d="M4 6h12M4 11h12M4 16h7M18 13.5v7M14.5 17h7"/>'),
    search: S('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.3-4.3"/>'),
    external: S('<path d="M14 4h6v6M20 4l-8.5 8.5M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>'),
    back: S('<path d="M15 5l-7 7 7 7"/>', 'stroke-width="2"'),
    chevron: S('<path d="M9 5l7 7-7 7"/>', 'stroke-width="2" width="16" height="16"'),
    check: S('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 'stroke-width="2.2"'),
    xSmall: S('<path d="M7 7l10 10M17 7L7 17"/>', 'stroke-width="2.2"'),
    newItem: S('<path d="M12 5v14M5 12h14"/>'),
    login: S('<circle cx="12" cy="12" r="8.5"/><circle cx="15" cy="10" r="3.2" fill="currentColor" stroke="none"/>'),
    device: S('<rect x="6" y="3" width="12" height="18" rx="2.5"/><circle cx="12" cy="14" r="3"/><circle cx="12" cy="7.5" r=".9" fill="currentColor" stroke="none"/>'),
    offline: S('<path d="M3 3l18 18M8.6 16.4a4.8 4.8 0 0 1 6.2-.5M5.2 12.9a9.6 9.6 0 0 1 4.6-2.6M18.8 12.9a9.7 9.7 0 0 0-2.4-1.7M2 9.3a14.6 14.6 0 0 1 4.2-2.5M22 9.3a14.6 14.6 0 0 0-11.5-3.7"/><circle cx="12" cy="19.6" r="1" fill="currentColor" stroke="none"/>'),
    error: S('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5.5"/><circle cx="12" cy="16.3" r="1" fill="currentColor" stroke="none"/>'),
    spinner: '<svg class="spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="7.5" stroke-opacity=".25"/><path d="M19.5 12A7.5 7.5 0 0 0 12 4.5"/></svg>',
    emptySearch: S('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.3-4.3M8.5 11h5"/>'),
    // YouTube Music 로고: 색을 바꾸지 않고 그대로 쓴다
    ytm: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#fff"/><path fill="#f00" d="M12 0C5.376 0 0 5.376 0 12s5.376 12 12 12 12-5.376 12-12S18.624 0 12 0zm0 19.104c-3.924 0-7.104-3.18-7.104-7.104S8.076 4.896 12 4.896s7.104 3.18 7.104 7.104-3.18 7.104-7.104 7.104zm0-13.332c-3.432 0-6.228 2.796-6.228 6.228S8.568 18.228 12 18.228s6.228-2.796 6.228-6.228S15.432 5.772 12 5.772zM9.684 15.54V8.46L15.816 12l-6.132 3.54z"/></svg>'
  };

  const MSG = {
    login: { title: 'Spotify 계정 연결', sub: '로그인하면 듣는 곡이 보여요', btn: '로그인', ghost: false, icon: 'login',
      cTitle: 'Spotify 계정을 연결해 주세요', cSub: '지금 듣는 곡을 여기서 보고<br>바로 조작할 수 있어요.', cBtn: 'Spotify로 로그인', cNote: '브라우저에서 로그인 창이 열려요' },
    nodevice: { title: '재생 중인 기기 없음', sub: 'Spotify 앱을 켜주세요', btn: '앱 열기', ghost: false, icon: 'device',
      cTitle: '재생 중인 기기가 없어요', cSub: 'Spotify 앱을 켜고<br>아무 곡이나 재생해 주세요.', cBtn: 'Spotify 앱 열기', cNote: '앱이 켜지면 자동으로 연결돼요' },
    off: { title: 'Spotify 연결 안 함', sub: 'Client ID를 넣고 다시 켜 주세요', btn: '설정', ghost: true, icon: 'login',
      cTitle: 'Spotify를 연결하지 않았어요', cSub: 'config.json에 Client ID를 넣고<br>앱을 다시 켜 주세요.', cBtn: '설정 열기', cNote: '위의 로고를 누르면 YouTube Music으로 바뀌어요' },
    offline: { title: '인터넷 연결 끊김', sub: '연결되면 자동으로 이어져요', btn: '다시 시도', ghost: true, icon: 'offline',
      cTitle: '인터넷에 연결되어 있지 않아요', cSub: '연결이 돌아오면<br>자동으로 다시 불러올게요.', cBtn: '다시 시도', cNote: '' },
    error: { title: 'Spotify 응답 없음', sub: '잠시 후 다시 시도해 주세요', btn: '다시 시도', ghost: true, icon: 'error',
      cTitle: 'Spotify가 응답하지 않아요', cSub: '잠시 후 다시 시도해 주세요.', cBtn: '다시 시도', cNote: '' },
    // 다른 계정으로 바꿀 수 있게 로그아웃이 있는 설정으로 보낸다. 다시 연결하는 것은 10초마다 저절로 한다
    denied: { title: 'Spotify가 연결을 거절했어요', sub: 'Premium인지 확인해 주세요', btn: '설정', ghost: true, icon: 'error',
      cTitle: 'Spotify가 연결을 거절했어요', cSub: 'Premium 계정이어야 해요.<br>다른 사람의 Client ID를 쓴다면<br>그 사람이 내 계정을 등록해야 해요.', cBtn: '설정 열기', cNote: '다른 계정으로 바꾸려면 설정에서 로그아웃하세요' },
    ytoff: { title: 'YouTube Music이 꺼져 있어요', sub: '열어서 곡을 틀면 여기에 보여요', btn: '열기', ghost: false, icon: 'ytm',
      cTitle: 'YouTube Music이 꺼져 있어요', cSub: '열어서 곡을 틀면<br>여기에 보여요.', cBtn: 'YouTube Music 열기', cNote: '곡을 틀면 자동으로 연결돼요' },
    ytidle: { title: '재생 중인 곡이 없어요', sub: 'YouTube Music에서 곡을 틀어 주세요', btn: '보기', ghost: false, icon: 'ytm',
      cTitle: '재생 중인 곡이 없어요', cSub: 'YouTube Music이 열려 있어요.<br>곡을 틀면 여기에 보여요.', cBtn: 'YouTube Music 보기', cNote: '' }
  };
  // Mac에서 다른 것: Client ID는 설정에서 붙여넣고, YouTube Music은 Chrome 확장으로만 이어진다
  const MAC_MSG = {
    off: { sub: '설정에서 Client ID를 넣어 주세요', cSub: '설정에서 Client ID를 넣으면<br>쓸 수 있어요.' },
    ytoff: { sub: 'Chrome 확장을 넣으면 보여요', cSub: 'Chrome 확장을 넣고<br>곡을 틀면 여기에 보여요.' }
  };
  const msg = (o) => (o.settings.mac && MAC_MSG[o.status] ? { ...MSG[o.status], ...MAC_MSG[o.status] } : MSG[o.status]);


  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const cls = (...a) => a.filter(Boolean).join(' ');
  const fmt = (ms) => { const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const pctOf = (o) => (o.track?.durationMs ? Math.min(100, o.progress / o.track.durationMs * 100).toFixed(2) : 0) + '%'; // 길이를 모르는 곡(YouTube Music이 알려 주지 않을 때)은 0%

  /* 커버: 'c1' 같은 예시 색 또는 이미지 주소 (YouTube Music 커버는 운영체제에서 받은 그림이라 data: 주소) */
  const isUrl = (c) => /^(https:|data:image\/)/.test(c || '');
  function cover(c0, label, extra = '', style = '') {
    const c = c0 || 'c6';
    const at = `aria-label="${esc(label)}"${style ? ` style="${style}"` : ''}`;
    return isUrl(c) ? `<img class="${cls('cover', extra)}" src="${esc(c)}" alt="" draggable="false" ${at}>` : `<span class="${cls('cover', extra, esc(c || ''))}" role="img" ${at}></span>`;
  }
  /* 스킨·모드·곡 색·투명도를 루트에 붙인다 */
  function look(o) {
    const t = o.track, s = o.settings;
    const hex = (v) => (/^#[0-9a-f]{6}$/i.test(v) ? v : '#191414');
    const colors = t?.colors ? `--cover:${hex(t.colors[0])};--cover2:${hex(t.colors[1])};` : '';
    return {
      cls: cls(`skin-${s.skin}`, `mode-${s.dark ? 'dark' : 'light'}`, colors ? '' : 'track-' + (t?.cover && !isUrl(t.cover) ? esc(t.cover) : 'fail'), s.alpha <= 55 ? 'alpha-40' : s.alpha <= 80 ? 'alpha-70' : ''),
      style: `${colors}--bg-alpha:${s.alpha / 100}`
    };
  }
  const sparks = '<i class="spark"></i>'.repeat(8);
  // 스마트 셔플은 Spotify 앱에서만 켜고 끌 수 있어 모양으로만 알려 준다
  const shufBtn = (o, size) => { const smart = !!(o.shuffle && o.smart), name = smart ? '스마트 셔플' : '셔플';
    return `<button class="ib${size}${o.shuffle ? ' on' : ''}" data-act="shuffle" aria-label="${name}" aria-pressed="${!!o.shuffle}" title="${smart ? '스마트 셔플 (Spotify 앱에서 켠 상태)' : name}">${smart ? I.smart : I.shuffle}</button>`; };
  const half = (slide) => (slide ? slide.slice(-1) : '');
  const LOGO = '<span class="sp-icon" title="Spotify"></span>';
  /* 지금 조종하는 곳(Spotify 또는 YouTube Music). 누르면 다른 쪽으로 넘어간다 */
  const ytm = (o) => o.source === 'ytmusic';
  const NAMES = { spotify: 'Spotify', ytmusic: 'YouTube Music' };
  /* 목록이 어느 쪽 것인지. YouTube Music 목록은 보고 틀기만 한다(정렬·편집 없음) */
  const isYtm = (id) => typeof id === 'string' && id.startsWith('ytm:');
  const ytLists = (o) => o.listsFrom === 'ytmusic';
  const sortOf = (id, mode) => (isYtm(id) ? 'default' : mode);
  const listMark = (y) => (y ? `<span class="yt-icon" title="YouTube Music">${I.ytm}</span>` : LOGO);
  /* 목록에서 지금 재생 중인 줄. 같은 곡이 두 번 들어 있으면 곡 id만으로는 알 수 없어 자리까지 본다 */
  const QUEUE = 'ytm:queue';
  function nowIn(o, id, ts) {
    const c = o.track?.id, has = (t) => t.id === c;
    if (!c || !ts) return () => false;
    if (id === QUEUE && ts[o.queueAt]?.id === c) return (t, i) => i === o.queueAt;
    const seat = isYtm(id) && o.trackSet && ts.some((t) => has(t) && t.set === o.trackSet);
    return (t) => has(t) && (!seat || t.set === o.trackSet);
  }
  /* '지금 재생목록'은 이미 재생한 곡, 지금 곡, 이어질 곡으로 나눠 보여 준다 */
  function parts(o, id, ts, isNow) {
    const at = id === QUEUE && ts ? ts.findIndex(isNow) : -1;
    const label = (i) => (at < 0 ? '' : i === at ? '지금 재생 중' : i === at + 1 ? '다음 재생' : i === 0 ? '이미 재생한 곡' : '');
    return { at, played: (i) => i < at, head: (i, cl) => (label(i) ? `<p class="${cl}"${i === at ? ' data-now' : ''}>${label(i)}</p>` : '') };
  }
  const OFF = '재생할 수 없어요';
  const songs = (n) => (n == null ? '' : `곡 ${n}개`);
  // 목록의 곡 수. 덜 받았으면 받은 수를 전체처럼 보여 주지 않는다. len: 곡 길이의 합
  const total = (o, l, ts, len) => (!ts?.length ? songs(l.count) : o.parts?.[l.id] === 'cut' ? `${songs(ts.length)}까지 받았어요` : o.parts?.[l.id] ? [songs(l.count), '받는 중'].filter(Boolean).join(' · ') : songs(ts.length) + (len ? ' · ' + len : ''));
  function srcMark(o, big) {
    const y = ytm(o), other = (o.sources || []).find((x) => x !== (o.source || 'spotify'));
    const mark = y ? (big ? `<span class="yt-logo">${I.ytm}<span>YouTube Music</span></span>` : `<span class="yt-icon" title="YouTube Music">${I.ytm}</span>`)
      : big ? '<span class="sp-logo" role="img" aria-label="Spotify" title="Spotify"></span>' : LOGO;
    return other ? `<button class="src-switch" data-act="source" data-to="${other}" aria-label="지금 ${NAMES[o.source || 'spotify']} · 누르면 ${NAMES[other]}(으)로 바꾸기" title="누르면 ${NAMES[other]}(으)로 바꾸기">${mark}</button>` : mark;
  }

  /* 곡명: 곡이 바뀐 직후(slide)에는 한 글자씩. 넘치는 곡명은 shift만큼 왕복 스크롤 */
  function titleText(t, slide, shift) {
    const cl = 'title-text' + (shift ? ' marquee can-scroll' : '');
    const h = half(slide);
    const inner = !slide ? esc(t.title) : Array.from(t.title).map((c, i) => `<span class="ch-${h}" style="animation-delay:${Math.min(i, 24) * 24}ms">${c === ' ' ? '&nbsp;' : esc(c)}</span>`).join('');
    return `<span class="${cl}" data-title><span${shift ? ` style="--max-shift:-${shift}px"` : ''}>${inner}</span></span>`;
  }
  const badge = (t) => (t.explicit ? '<span class="badge-19" title="19세 이상 (Explicit)" aria-label="19세 이상">19</span>' : '');
  const eq = (on, style = '') => (on ? `<span class="eq live" aria-label="재생 중"${style}><i style="height:60%"></i><i style="height:100%"></i><i style="height:45%"></i></span>` : '');
  const likeBtn = (liked, size) => (liked
    ? `<button class="ib ${size} added" data-act="like" aria-label="좋아요 표시한 곡에 추가됨 (누르면 취소)" title="추가됨">${I.added}${sparks}</button>`
    : `<button class="ib ${size} like" data-act="like" aria-label="좋아요 표시한 곡에 추가" title="좋아요 표시한 곡에 추가">${I.plus}</button>`);
  const aura = '<span class="aura" aria-hidden="true"><i></i><i></i></span>';
  const disc = '<span class="disc-wrap" aria-hidden="true"><span class="disc"></span><span class="disc-sheen"></span></span>';

  /* ---------- 작은 바 (360×72) ---------- */
  function miniBar(o) {
    const t = o.track, m = msg(o), lk = look(o);
    const root = cls('gp bar', lk.cls, o.status === 'ready' && o.playing && 'is-playing', o.enter && 'enter-' + o.enter, o.flip && 'flip');
    let body;
    if (m) {
      body = `
        <button class="tile art" data-act="cover" aria-label="초소형으로 접기" style="border:0;width:48px">${I[m.icon]}</button>
        <div class="meta"><div class="title txt"><span class="title-text">${m.title}</span></div><div class="sub txt" style="min-height:15px">${srcMark(o)}<span>${m.sub}</span></div></div>
        <button class="btn${m.ghost ? ' ghost' : ''}" data-act="action">${m.btn}</button>
        <div class="hov always"><button class="ib xs" data-act="close" aria-label="닫기" title="닫기">${I.close}</button></div>`;
    } else if (o.status === 'loading' || !t) {
      body = `
        <div class="sk" style="width:48px;height:48px;flex:none"></div>
        <div class="meta" aria-label="곡 정보를 불러오는 중"><div class="sk" style="width:72%;height:12px"></div><div class="sk" style="width:44%;height:10px;margin-top:4px"></div></div>
        <div class="ctrls"><button class="ib" disabled aria-label="이전 곡">${I.prev}</button><button class="ib play" disabled aria-label="불러오는 중" style="opacity:1">${I.spinner}</button><button class="ib" disabled aria-label="다음 곡">${I.next}</button><button class="ib" disabled aria-label="좋아요">${I.plus}</button></div>`;
    } else {
      const meta = o.toast?.text.length > 13 ? `<div class="inline-toast long txt"><span>${esc(o.toast.text)}</span></div>` // 한 줄에 다 안 들어가는 안내는 두 줄로
        : o.toast ? `<div class="inline-toast txt">${I[o.toast.icon] || I.added}<span>${esc(o.toast.text)}</span></div><div class="sub txt">${srcMark(o)}<span>${esc(t.title)} · ${esc(t.artist)}</span></div>`
        : `<div class="title txt" title="${esc(t.title)}">${titleText(t, o.slide, o.shift)}${badge(t)}</div><div class="sub txt">${srcMark(o)}${eq(o.playing)}<span>${esc(t.artist)}</span></div>`;
      const y = ytm(o), seek = y && !o.can?.seek ? '' : ' data-slide="seek" role="slider" aria-label="재생 위치"'; // YouTube Music은 셔플·좋아요를 다른 앱에서 바꿀 수 없어 버튼을 두지 않는다
      // 펼치기·닫기(.hov)는 오른쪽 위에 나란히. 컨트롤과 따로 떠 있어 마우스를 올려도 컨트롤이 밀리지 않는다
      body = `
        <button class="art${o.slide ? ' swap-' + half(o.slide) : ''}" data-act="cover" aria-label="초소형으로 접기" title="누르면 초소형으로 접기" style="padding:0;border:0;background:none;cursor:pointer">${disc}${cover(t.cover, '앨범 커버: ' + t.title)}</button>
        <div class="meta${o.slide ? ' slide-' + o.slide : ''}" data-key="${o.toast ? 'toast' : 'song'}">${meta}</div>
        <div class="ctrls">
          ${y && !o.can?.shuffle ? '' : shufBtn(o, '')}
          <button class="ib" data-act="prev" aria-label="이전 곡">${I.prev}</button>
          <button class="ib play" data-act="toggle" aria-label="${o.playing ? '일시정지' : '재생'}">${o.playing ? I.pause : I.play}</button>
          <button class="ib" data-act="next" aria-label="다음 곡">${I.next}</button>
          ${y ? '' : likeBtn(o.liked, '')}
        </div>
        <div class="hov">
          <button class="ib xs" data-act="expand" aria-label="큰 카드로 펼치기" title="펼치기">${I.expand}</button>
          <button class="ib xs" data-act="close" aria-label="닫기" title="닫기">${I.close}</button>
        </div>
        <div class="prog-line"${seek}><i data-fill style="width:${pctOf(o)}"></i></div>`;
    }
    return `<div class="${root}" style="${lk.style}" role="region" aria-label="미니 플레이어">${aura}${body}</div>`;
  }

  /* ---------- 큰 카드 (320×480) ---------- */
  function card(o) {
    const t = o.track, m = msg(o), lk = look(o);
    const root = cls('gp card', lk.cls, o.status === 'ready' && o.playing && 'is-playing', o.enter && 'enter-' + o.enter);
    const head = `
      <div class="head">
        ${srcMark(o, true)}<span class="grow"></span>
        <button class="ib sm${['ready', 'manual', 'failed'].includes(o.settings.update?.state) ? ' new' : ''}" data-act="nav" data-to="settings" aria-label="설정" title="설정">${I.settings}</button>
        <button class="ib sm" data-act="collapse" aria-label="작은 바로 접기" title="접기">${I.collapse}</button>
        <button class="ib sm" data-act="close" aria-label="닫기" title="닫기">${I.close}</button>
      </div>`;
    let body;
    if (m) {
      body = `
        <div class="empty"><div class="tile">${I[m.icon]}</div><h3 class="txt">${m.cTitle}</h3><p class="txt">${m.cSub}</p>
          <button class="btn lg${m.ghost ? ' ghost' : ''}" data-act="action">${m.cBtn}</button>
          ${m.cNote ? `<span class="cap" style="margin-top:4px">${m.cNote}</span>` : ''}</div>`;
    } else if (o.status === 'loading' || !t) {
      body = `
        <div class="stage"><div class="sk" style="width:208px;height:208px;border-radius:8px"></div></div>
        <div class="info"><div class="meta"><div class="sk" style="width:70%;height:16px"></div><div class="sk" style="width:42%;height:12px;margin-top:6px"></div></div></div>
        <div class="prog"><div class="track-bar"></div><div class="times num"><span>-:--</span><span>-:--</span></div></div>
        <div class="main-ctrls"><span style="width:40px"></span><button class="ib md" disabled aria-label="이전 곡">${I.prev}</button><button class="ib play lg" disabled aria-label="불러오는 중" style="opacity:1">${I.spinner}</button><button class="ib md" disabled aria-label="다음 곡">${I.next}</button><span style="width:40px"></span></div>`;
    } else {
      const p = pctOf(o), rep = o.repeat, y = ytm(o), gap = '<span style="width:40px"></span>';
      body = `
        <div class="stage${o.slide ? ' swap-' + half(o.slide) : ''}">${disc}${cover(t.cover, '앨범 커버: ' + t.title, 'lg')}</div>
        <div class="info">
          <div class="meta${o.slide ? ' slide-' + o.slide : ''}">
            <div class="title txt" title="${esc(t.title)}">${titleText(t, o.slide, o.shift)}${badge(t)}</div>
            <div class="sub txt">${srcMark(o)}${eq(o.playing)}<span>${esc(t.artist)}</span></div>
          </div>
          ${y ? '' : likeBtn(o.liked, 'md')}
        </div>
        <div class="prog">
          <div class="track-bar"${y && !o.can?.seek ? '' : ' data-slide="seek" role="slider" aria-label="재생 위치"'}><i data-fill style="width:${p}"></i><b data-knob style="left:${p}"></b></div>
          <div class="times num"><span data-cur>${fmt(o.progress)}</span><span>${t.durationMs ? fmt(t.durationMs) : '-:--'}</span></div>
        </div>
        <div class="main-ctrls">
          ${y && !o.can?.shuffle ? gap : shufBtn(o, ' md')}
          <button class="ib md" data-act="prev" aria-label="이전 곡">${I.prev}</button>
          <button class="ib play lg" data-act="toggle" aria-label="${o.playing ? '일시정지' : '재생'}">${o.playing ? I.pause : I.play}</button>
          <button class="ib md" data-act="next" aria-label="다음 곡">${I.next}</button>
          ${y && !o.can?.repeat ? gap : `<button class="ib md${rep !== 'off' ? ' on' : ''}" data-act="repeat" aria-label="${rep === 'one' ? '한 곡 반복' : rep === 'all' ? '전체 반복' : '반복 꺼짐'}" title="반복">${rep === 'one' ? I.repeatOne : I.repeat}</button>`}
        </div>`;
    }
    const vol = o.muted ? 0 : o.volume, volBar = `<div class="vol">
          <button class="ib sm" data-act="mute" aria-label="${o.muted ? '음소거 해제' : '음소거'}" title="음량">${o.muted ? I.muted : I.volume}</button>
          <div class="track-bar" data-slide="volume" role="slider" aria-label="음량" aria-valuenow="${vol}"><i data-fill style="width:${vol}%"></i><b data-knob style="left:${vol}%"></b></div>
        </div>`;
    // YouTube Music을 듣는 중: 좋아요는 YouTube Music 앱에서 한다. 음량은 확장이 있을 때만 둔다. 플레이리스트는 확장이 있을 때 YouTube Music 것만 둔다. Spotify의 플레이리스트와 검색은 Spotify로 바꾸면 보인다
    const foot = m || !t || o.status === 'loading' ? '' : ytm(o) ? `
      <div class="foot">
        ${o.can?.volume ? volBar : '<span class="cap txt" style="flex:1;min-width:0">음량·좋아요는 YouTube Music 앱에서</span>'}
        ${ytLists(o) ? `<button class="ib sm" data-act="nav" data-to="lists" aria-label="YouTube Music 플레이리스트" title="YouTube Music 플레이리스트">${I.library}</button>` : ''}
      </div>` : `
      <div class="foot">
        ${volBar}
        <button class="ib sm" data-act="nav" data-to="lists" aria-label="내 플레이리스트" title="내 플레이리스트">${I.library}</button>
        <button class="ib sm" data-act="add-current" aria-label="플레이리스트에 담기" title="플레이리스트에 담기">${I.addList}</button>
        <button class="ib sm" data-act="nav" data-to="search" aria-label="검색" title="검색">${I.search}</button>
        <button class="ib sm" data-act="open-spotify" aria-label="Spotify에서 열기" title="Spotify에서 열기">${I.external}</button>
      </div>`;
    return `<div class="${root}" style="${lk.style}" role="region" aria-label="플레이어 카드">${aura}${head}${body}${foot}${toastHtml(o.toast)}</div>`;
  }

  const toastHtml = (t) => (t ? `<div class="toast" role="status" data-key="${t.id}">${I[t.icon] || I.check}<span>${esc(t.text)}</span>${t.undo ? '<button class="undo" data-act="undo">실행 취소</button>' : ''}</div>` : '');
  const won = (n) => n.toLocaleString('ko-KR') + '원';

  /* ---------- 패널 공통 ---------- */
  function panel(o, label, head, body, strip = true) {
    const lk = look(o), t = o.track;
    const now = strip && t && o.status === 'ready' ? `
      <div class="now-strip">${cover(t.cover, '앨범 커버: ' + t.title)}
        <div class="meta"><div class="title txt"><span class="title-text">${esc(t.title)}</span></div><div class="sub txt"><span>${esc(t.artist)}</span></div></div>
        <button class="ib" data-act="toggle" aria-label="${o.playing ? '일시정지' : '재생'}">${o.playing ? I.pause : I.play}</button>
        <button class="ib" data-act="next" aria-label="다음 곡">${I.next}</button>
      </div>` : '';
    return `<div class="gp panel ${lk.cls}" style="${lk.style}" role="region" aria-label="${label}"><div class="p-head">${head}</div>${body}${now}${toastHtml(o.toast)}</div>`;
  }
  const backBtn = (act = 'back', label = '돌아가기') => `<button class="ib sm" data-act="${act}" aria-label="${label}">${I.back}</button>`;
  const skeletonRows = [['62%', '38%'], ['74%', '46%'], ['55%', '30%'], ['68%', '42%'], ['60%', '36%']].map((w) => `
    <div class="row" style="cursor:default"><div class="sk" style="width:40px;height:40px"></div><div class="meta"><div class="sk" style="width:${w[0]};height:11px"></div><div class="sk" style="width:${w[1]};height:9px;margin-top:4px"></div></div></div>`).join('');
  const songMeta = (t, now) => `<div class="meta"><div class="title txt" title="${esc(t.title)}"><span class="title-text">${esc(t.title)}</span>${badge(t)}</div><div class="sub txt">${now}<span>${esc(t.artist)}</span></div></div>`;

  /* ---------- 플레이리스트 (목록 · 곡 목록 · 담기) ---------- */
  /* 플레이리스트 순서: '좋아요 표시한 곡'(YouTube Music은 '다음 재생'도)은 항상 맨 위, 나머지는 끌어서 정한 순서(listOrder). 정해 둔 적 없는 목록은 뒤에 Spotify 순서대로 */
  const sortLists = (lists, order = []) => {
    const at = (l) => { const i = order.indexOf(l.id); return i < 0 ? order.length : i; };
    const top = (l) => l.liked || l.pinned;
    return [...lists.filter(top), ...lists.filter((l) => !top(l)).sort((a, b) => at(a) - at(b))]; // sort는 안정 정렬
  };
  const segBar = (label, key, cur, list) => `<div class="set-row" style="min-height:36px;padding:0 8px"><span class="lbl">정렬</span><div class="seg" role="radiogroup" aria-label="${label}">${list.map(([v, l]) => `<button class="${v === cur ? 'sel' : ''}" role="radio" aria-checked="${v === cur}" data-act="set" data-name="${key}" data-val="${v}">${l}</button>`).join('')}</div></div>`;
  /* 플레이리스트 안의 곡 정렬. 원래 번호(i)를 같이 들고 다녀서 재생·빼기는 원래 자리 기준으로 동작한다 */
  const TRACK_SORTS = [['default', '기본'], ['recent', '최신'], ['title', '제목'], ['artist', '가수'], ['length', '길이']];
  const byText = (a, b) => String(a).localeCompare(String(b), 'ko', { numeric: true, sensitivity: 'base' });
  // newestFirst: 원래 순서가 이미 최신이 위인 목록(좋아요 표시한 곡)
  const sortTracks = (ts, mode, newestFirst = false) => {
    const rows = ts.map((t, i) => [t, i]);
    // 나중에 담은 곡이 위로. 같은 때 담은 곡은 Spotify처럼 뒤에 있는 곡이 위로 (담은 때를 모르는 곡은 맨 뒤)
    if (mode === 'recent') rows.sort((a, b) => (b[0].addedAt || 0) - (a[0].addedAt || 0) || (newestFirst ? a[1] - b[1] : b[1] - a[1]));
    else if (mode === 'title') rows.sort((a, b) => byText(a[0].title, b[0].title));
    else if (mode === 'artist') rows.sort((a, b) => byText(a[0].artist, b[0].artist) || byText(a[0].title, b[0].title));
    else if (mode === 'length') rows.sort((a, b) => a[0].durationMs - b[0].durationMs);
    return rows;
  };
  function lists(o) {
    if (ytLists(o)) return ytmLists(o);
    const rows = !o.lists ? skeletonRows : `<p class="sec-label">내 플레이리스트 · ${o.lists.length}개 · 끌어서 순서 바꾸기</p>` + sortLists(o.lists, o.settings.listOrder).map((l) => (o.confirm === l.id ? `
      <div class="row is-hover" style="cursor:default" data-key="del-${esc(l.id)}"><div class="meta"><div class="title txt"><span class="title-text">${esc(l.name)}</span></div><div class="sub txt"><span>삭제할까요?</span></div></div>
        <span class="end" style="gap:6px"><button class="btn ghost" data-act="list-keep">취소</button><button class="btn" data-act="list-del" data-id="${esc(l.id)}">삭제</button></span></div>` : `
      <div class="row" role="button" data-key="l-${esc(l.id)}" data-act="list-open" data-id="${esc(l.id)}"${l.liked ? '' : ` draggable="true" data-drag-id="${esc(l.id)}"`}>${cover(l.cover, '플레이리스트 커버')}
        <div class="meta"><div class="title txt"><span class="title-text">${esc(l.name)}</span></div><div class="sub txt"><span>곡 ${l.count}개</span></div></div>
        <span class="end">${l.liked ? '' : `<button class="ib sm hover-only" data-act="list-ask" data-id="${esc(l.id)}" aria-label="${esc(l.name)} 삭제" title="플레이리스트 삭제">${I.xSmall}</button>`}${I.chevron}</span></div>`)).join('') + `
      <button class="row" data-act="nav" data-to="imports"><span class="tile" style="width:40px;height:40px;border-radius:4px">${I.newItem}</span>
        <div class="meta"><div class="title txt">멜론에서 가져오기</div><div class="sub txt"><span>곡 목록을 복사해 붙여넣기</span></div></div><span class="end">${I.chevron}</span></button>`;
    return panel(o, '내 플레이리스트', `${backBtn()}<h2 class="txt">내 플레이리스트</h2>${LOGO}`, `<div class="p-body${o.back ? ' pop' : ''}" data-key="lists">${rows}</div>`);
  }
  const ytmNote = (o) => (o.can?.lists === false ? 'YouTube Music이 바뀌어 목록을 읽지 못해요.<br>앱과 확장을 새 버전으로 바꿔 보세요.' : o.listsFailed === 'login' ? 'YouTube Music에 로그인하면<br>내 플레이리스트가 보여요.' : o.listsFailed ? '플레이리스트를 불러오지 못했어요.<br>잠시 뒤 자동으로 다시 불러와요.' : '');
  function ytmLists(o) {
    const rows = !o.lists ? skeletonRows : sortLists(o.lists).map((l) => `
      <div class="row" role="button" data-key="l-${esc(l.id)}" data-act="list-open" data-id="${esc(l.id)}">${cover(l.cover, '플레이리스트 커버')}
        <div class="meta"><div class="title txt"><span class="title-text">${esc(l.name)}</span></div><div class="sub txt"><span>${songs(l.count)}</span></div></div><span class="end">${I.chevron}</span></div>`).join('') + (ytmNote(o) && `<p class="p-note">${ytmNote(o)}</p>`);
    return panel(o, 'YouTube Music 플레이리스트', `${backBtn()}<h2 class="txt">내 플레이리스트</h2>${listMark(true)}`, `<div class="p-body${o.back ? ' pop' : ''}" data-key="lists">${rows}</div>`);
  }
  function tracks(o) {
    const l = o.list, ts = o.tracks, y = isYtm(l.id), sort = sortOf(l.id, o.settings.trackSort);
    const min = ts ? Math.round(ts.reduce((s, t) => s + t.durationMs, 0) / 60000) : 0;
    const len = min >= 60 ? `${Math.floor(min / 60)}시간 ${min % 60}분` : `${min}분`;
    const isNow = nowIn(o, l.id, ts), part = parts(o, l.id, ts, isNow);
    const rows = !ts ? skeletonRows : !ts.length ? `<p class="p-note">${y ? '재생할 수 있는 곡이 없어요.' : '아직 담긴 곡이 없어요.<br>위의 + 버튼으로 곡을 담아 보세요.'}</p>` : sortTracks(ts, sort, !!l.liked).map(([t, i]) => {
      const now = isNow(t, i);
      return `${part.head(i, 'sec-label')}
      <div class="row${now ? ' is-current' : ''}${t.off ? ' is-disabled' : part.played(i) ? ' is-played' : ''}" ${t.off ? `aria-disabled="true" title="${OFF}" aria-label="${esc(t.title)} ${OFF}"` : `role="button" data-act="track-play" data-i="${i}" aria-label="${esc(t.title)} 재생"`}>${cover(t.cover, '앨범 커버')}${songMeta(t, eq(now && o.playing))}
        <span class="end num">${y ? '' : `<button class="ib sm hover-only" data-act="add" data-id="${esc(t.id)}" aria-label="플레이리스트에 담기" title="다른 플레이리스트에 담기">${I.addList}</button>`}${l.own === false ? '' : `<button class="ib sm hover-only" data-act="track-remove" data-i="${i}" aria-label="${esc(t.title)} 이 목록에서 빼기" title="이 목록에서 빼기">${I.xSmall}</button>`}<span style="width:30px;text-align:right">${fmt(t.durationMs)}</span></span></div>`;
    }).join('');
    return panel(o, l.name, `${backBtn('to-lists', '플레이리스트 목록으로')}<h2 class="txt">${esc(l.name)}</h2>${listMark(y)}`, `
      <div class="p-body push" data-key="tracks-${esc(l.id)}">
        <div style="display:flex;align-items:center;gap:12px;padding:8px 8px 12px">${cover(l.cover, '플레이리스트 커버', '', 'width:56px;height:56px')}
          <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px"><div class="title txt" style="font-size:16px"><span class="title-text">${esc(l.name)}</span></div><div class="cap txt">${y ? total(o, l, ts, len) : `곡 ${Math.max(l.count, ts?.length || 0)}개${ts && ts.length >= l.count && ts.length ? ' · ' + len : ''}`}</div></div>
          ${l.own === false ? '' : `<button class="ib" data-act="track-add" aria-label="이 목록에 곡 추가" title="곡 추가">${I.newItem}</button>`}
          <button class="ib play" data-act="track-play" data-i="0" ${ts?.some((t) => !t.off) ? '' : 'disabled'} aria-label="이 플레이리스트 재생">${I.play}</button>
        </div>${!y && ts && ts.length > 1 ? segBar('곡 정렬', 'trackSort', o.settings.trackSort, TRACK_SORTS) : ''}${rows}</div>`);
  }
  function add(o) {
    const t = o.target, f = o.filter.trim();
    const shown = sortLists(o.lists || [], o.settings.listOrder).filter((l) => l.own !== false && l.name.toLowerCase().includes(f.toLowerCase()));
    const body = `
      <div class="p-body" data-key="add">
        <div style="display:flex;align-items:center;gap:10px;margin:4px 4px 10px;padding:8px;border-radius:10px;background:var(--hover)">${cover(t.cover, '앨범 커버: ' + t.title, '', 'width:40px;height:40px')}
          <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:3px"><div class="cap txt">담을 곡</div><div class="title txt" style="font-size:13px"><span class="title-text">${esc(t.title)} · ${esc(t.artist)}</span></div></div></div>
        <div style="display:flex;padding:0 4px 6px"><label class="field">${I.search}<input type="text" data-input="filter" value="${esc(o.filter)}" maxlength="80" placeholder="찾기 또는 새 이름 입력" aria-label="플레이리스트 찾기 또는 새 이름 입력"></label></div>
        <button class="row" data-act="add-new"><span class="tile" style="width:40px;height:40px;border-radius:4px">${I.newItem}</span><div class="meta"><div class="title txt"><span class="title-text">${f ? `‘${esc(f)}’ 새로 만들기` : '새 플레이리스트'}</span></div></div></button>
        ${!o.lists ? skeletonRows : shown.map((l) => `
        <button class="row" data-act="add-pick" data-id="${esc(l.id)}" data-name="${esc(l.name)}" data-has="${l.has ? 1 : ''}">${cover(l.cover, '플레이리스트 커버')}
          <div class="meta"><div class="title txt"><span class="title-text">${esc(l.name)}</span></div><div class="sub txt"><span>${l.has ? '담겨 있어요 · 누르면 빼기' : `곡 ${l.count}개`}</span></div></div>
          ${l.has ? `<span class="end" style="color:var(--accent)">${I.check}</span>` : ''}</button>`).join('')}
      </div>`;
    return panel(o, '플레이리스트에 담기', `${backBtn()}<h2 class="txt">플레이리스트에 담기</h2>${LOGO}`, body, false);
  }

  /* ---------- 검색 ---------- */
  function search(o) {
    const q = o.query.trim(), res = o.results, into = o.into && o.list, held = new Set(into ? (o.tracks || []).map((t) => t.id) : []);
    const addBtn = (t) => (!into ? `<button class="ib sm" data-act="add" data-id="${esc(t.id)}" aria-label="${esc(t.title)} 플레이리스트에 담기" title="담기">${I.addList}</button>`
      : held.has(t.id) ? `<button class="ib sm" data-act="into-remove" data-id="${esc(t.id)}" aria-label="${esc(t.title)} 빼기" title="담겨 있어요. 누르면 빼기" style="color:var(--accent)">${I.check}</button>`
        : `<button class="ib sm" data-act="into-add" data-id="${esc(t.id)}" aria-label="${esc(t.title)} 담기" title="‘${esc(into.name)}’에 담기">${I.newItem}</button>`);
    const songRow = (t) => `
      <div class="row">${cover(t.cover, '앨범 커버')}${songMeta(t, '')}
        <span class="end"><button class="ib sm" data-act="song-play" data-id="${esc(t.id)}" aria-label="${esc(t.title)} 재생" title="재생">${I.play}</button>${addBtn(t)}</span></div>`;
    let body;
    if (!q) {
      const rs = o.settings.recentSearches;
      body = `<div class="p-body" data-key="recent">
        ${rs.length ? `<p class="sec-label">최근 검색</p><div style="display:flex;flex-wrap:wrap;gap:6px;padding:2px 8px 8px">${rs.map((r) => `<button class="chip" data-act="query" data-q="${esc(r)}">${esc(r)}</button>`).join('')}</div>` : ''}
        ${o.recent?.length ? `<p class="sec-label">최근 들은 곡</p>${o.recent.map(songRow).join('')}` : ''}</div>`;
    } else if (!res) body = `<div class="p-body" data-key="loading" aria-label="검색 중"><p class="sec-label">찾는 중…</p>${skeletonRows}</div>`;
    else if (!res.length) body = `<div class="empty" data-key="empty"><div class="tile">${I.emptySearch}</div><h3 class="txt">‘${esc(q)}’에 대한 결과가 없어요</h3><p class="txt">철자를 확인하거나<br>다른 단어로 찾아보세요.</p></div>`;
    else body = `<div class="p-body" data-key="results"><p class="sec-label">곡 · 결과 ${res.length}개</p>${res.map(songRow).join('')}</div>`;
    return panel(o, '검색', `${backBtn()}
      <label class="field">${I.search}<input type="text" data-input="query" value="${esc(o.query)}" maxlength="100" placeholder="${into ? `‘${esc(into.name)}’에 담을 곡` : '곡, 가수 검색'}" aria-label="곡, 가수 검색"><button class="ib xs" data-act="query" data-q="" aria-label="검색어 지우기" style="${o.query ? '' : 'visibility:hidden'}">${I.xSmall}</button></label>
      <span class="sp-icon" title="Spotify" style="margin-left:4px"></span>`, body);
  }

  /* ---------- 설정 ---------- */
  // YouTube Music을 쓰는 중에는 그쪽 계정을 보여 준다. 로그인과 로그아웃은 브라우저에서 한다
  function ytmAccount(o) {
    const a = o.account, sub = a ? [a.handle, 'YouTube Music 계정'].filter(Boolean).join(' · ') : o.link === 'ok' ? '계정을 확인하지 못했어요' : 'Chrome 확장을 연결하면 계정 이름이 보여요';
    return `<div class="set-row" style="min-height:48px"><div style="display:flex;align-items:center;gap:10px;min-width:0">${a?.photo ? `<img class="avatar" src="${esc(a.photo)}" alt="" style="object-fit:cover">` : `<span class="avatar">${a ? esc(Array.from(a.name)[0]) : I.ytm}</span>`}<div style="display:flex;flex-direction:column;gap:2px;min-width:0"><span class="txt" style="font-weight:650">${esc(a ? a.name : 'YouTube Music')}</span><span class="cap">${esc(sub)}</span></div></div></div>`;
  }
  // 업데이트 상태마다 보여 줄 말과 버튼. 누르면 무엇을 하는지는 main.js의 updateButton이 정한다
  const UPDATE = { idle: ['아직 확인하지 않았어요', '확인'], checking: ['확인하는 중…'], latest: ['최신 버전이에요', '확인'], error: ['지금은 확인하지 못했어요', '다시 확인'], loading: ['받는 중…'],
    ready: ['받아 두었어요 · 다시 켜면 바뀌어요', '지금 바꾸기'], manual: ['이번에는 직접 받아서 바꿔야 해요', '받으러 가기'], failed: ['켜지지 않아 쓰던 버전으로 돌아왔어요', '받으러 가기'] };
  function update(s) {
    if (!s.update) return ''; // 소스로 실행할 때
    const [text, button] = UPDATE[s.update.state];
    return `
        <p class="sec-label">업데이트</p>
        <div class="set-row" style="min-height:36px"><span class="lbl">자동 업데이트</span><button class="switch${s.autoUpdate ? ' on' : ''}" data-act="auto-update" role="switch" aria-checked="${s.autoUpdate}" aria-label="자동 업데이트"></button></div>
        <div class="set-row" style="min-height:44px"><div style="display:flex;flex-direction:column;gap:2px;min-width:0"><span class="lbl">${s.update.version ? `새 버전 ${esc(s.update.version)}` : `지금 버전 ${esc(s.version)}`}</span><span class="cap">${text}</span></div>${button ? `<button class="btn ghost" data-act="update">${button}</button>` : ''}</div>`;
  }
  function settings(o) {
    const s = o.settings, sp = o.spotify || o, off = sp.status === 'off', no = sp.status === 'denied', inUse = !off && sp.status !== 'login', has = !!o.ytmOn;
    const seg = (name, key, list) => `<div class="set-row" style="min-height:36px"><span class="lbl">${name}</span><div class="seg" role="radiogroup" aria-label="${name}">${list.map(([v, l]) => `<button class="${v === s[key] ? 'sel' : ''}" role="radio" aria-checked="${v === s[key]}" data-act="set" data-name="${key}" data-val="${v}">${l}</button>`).join('')}</div></div>`;
    const kbd = (label, keys) => `<div class="set-row kbd-row"><span class="lbl">${label}</span><span class="kbd">${[...(s.mac ? ['⌃', '⌥'] : ['Ctrl', 'Alt']), ...keys.map((k) => ({ Right: '→', Left: '←', Up: '↑', Down: '↓', PageUp: 'PgUp', PageDown: 'PgDn' }[k] || k || '없음'))].map((k) => `<kbd>${k}</kbd>`).join('')}</span></div>`;
    const name = o.user?.name || '', boot = `${s.mac ? 'Mac을' : 'PC를'} 켤 때 자동 시작`, spRow = !ytm(o) || off;
    return panel(o, '설정', `${backBtn()}<h2 class="txt">설정</h2><span class="cap num">music on desk ${esc(s.version)}</span>`, `
      <div class="p-body" data-key="settings" style="padding:4px 8px 8px">
        <p class="sec-label" style="margin-top:6px">화면</p>
        ${seg('스타일', 'skin', [['vinyl', 'LP'], ['glass', '글래스'], ['mono', '미니멀']])}
        ${seg('테마', 'mode', [['system', '시스템'], ['light', '라이트'], ['dark', '다크']])}
        ${seg('초소형 모양', 'shape', [['tile', '커버 타일'], ['lp', 'LP']])}
        ${seg('크기', 'size', [['s', '작게'], ['m', '보통'], ['l', '크게']])}
        <div class="set-row" style="min-height:40px"><span class="lbl">투명도</span><div style="display:flex;align-items:center;gap:12px;flex:1;justify-content:flex-end"><div class="range" data-slide="alpha" role="slider" aria-label="배경 투명도" aria-valuemin="40" aria-valuemax="100" aria-valuenow="${s.alpha}" style="max-width:128px"><i data-fill style="width:${s.alpha}%"></i><b data-knob style="left:${s.alpha}%"></b></div><span class="cap num" style="width:30px;text-align:right">${s.alpha}%</span></div></div>
        ${s.mac ? '' : `<div class="set-row" style="min-height:36px"><span class="lbl">항상 위에 표시</span><button class="switch${s.onTop ? ' on' : ''}" data-act="on-top" role="switch" aria-checked="${s.onTop}" aria-label="항상 위에 표시"></button></div>`}
        <div class="set-row" style="min-height:36px"><span class="lbl">${boot}</span><button class="switch${s.autoStart ? ' on' : ''}" data-act="auto-start" role="switch" aria-checked="${s.autoStart}" aria-label="${boot}"></button></div>
        <button class="row" data-act="nav" data-to="subs" style="min-height:40px"><span class="meta" style="font-size:13px;font-weight:540">구독료 · 결제일</span><span class="end">${I.chevron}</span></button>
        <p class="sec-label">단축키 <span style="font-weight:450">· 다른 앱을 쓰는 중에도 작동</span></p>
        ${kbd('재생 / 일시정지', [s.keys.toggle])}${kbd('다음·이전 · 접기/펼치기', [s.keys.next, s.keys.prev, s.keys.fold])}${kbd('음량 올리기·내리기', [s.keys.volUp, s.keys.volDown])}
        <p class="sec-label">계정</p>
        ${seg('기본 앱', 'defaultSource', [['spotify', 'Spotify'], ['ytmusic', 'YouTube Music']])}
        ${ytm(o) || (off && o.account) ? ytmAccount(o) : ''}${!spRow ? '' : `<div class="set-row" style="min-height:48px"><div style="display:flex;align-items:center;gap:10px;min-width:0"><span class="avatar">${inUse ? esc(Array.from(name)[0] || '?') : '–'}</span><div style="display:flex;flex-direction:column;gap:2px;min-width:0"><span class="txt" style="font-weight:650">${off ? 'Spotify 연결 안 함' : inUse ? esc(name) || (no ? '거절된 계정' : '') : '로그인 전'}</span><span class="cap">${off ? (s.mac ? '아래에서 Client ID를 넣어 주세요' : 'config.json에 Client ID를 넣고 다시 켜 주세요') : no ? 'Premium이 아니거나 등록되지 않은 계정이에요' : sp.demo ? '가짜 데이터로 체험 중' : inUse ? 'Spotify 계정 연결됨' : 'Spotify 계정을 연결해 주세요'}</span></div></div>${off ? '' : `<button class="btn ghost" data-act="${inUse ? 'logout' : 'login'}">${inUse ? '로그아웃' : '로그인'}</button>`}</div>`}
        ${s.mac && spRow && !sp.demo && !inUse ? `<div class="set-row" style="min-height:44px"><div style="display:flex;flex-direction:column;gap:2px;min-width:0"><span class="lbl">Spotify Client ID</span><span class="cap">${off ? '복사한 뒤 붙여넣기를 눌러 주세요' : '바꾸려면 새로 복사해서 붙여넣어 주세요'}</span></div><button class="btn ghost" data-act="client-id">붙여넣기</button></div>` : ''}
        <div class="set-row" style="min-height:44px"><div style="display:flex;flex-direction:column;gap:2px;min-width:0"><span class="lbl">YouTube Music</span><span class="cap">${has ? (o.link === 'ok' ? '연결됨' : '연결됨 · 재생·멈춤·이전·다음만 돼요') : o.link === 'ok' ? '열려 있어요 · 곡을 틀면 보여요' : s.mac ? '아래의 Chrome 확장을 연결하면 쓸 수 있어요' : s.linux ? (s.chromeTabs ? 'Firefox나 Chrome에서 곡을 틀면 연결돼요' : 'Firefox나 전용 창에서 곡을 틀면 연결돼요') : '설치한 YouTube Music 앱에서 곡을 틀면 연결돼요'}</span></div>${has ? `<span class="end" style="color:var(--accent)">${I.check}</span>` : ''}</div>
        <div class="set-row" style="min-height:44px"><div style="display:flex;flex-direction:column;gap:2px;min-width:0"><span class="lbl">Chrome 확장</span><span class="cap">${o.link === 'ok' ? { self: '새 버전이 있어요 · YouTube Music 탭을 닫으면 바뀌어요', hand: 'Chrome의 확장 화면에서 새로고침(↻)을 눌러 주세요', rpm: '새 rpm을 설치하고 Chrome을 다시 켜면 바뀌어요' }[o.linkStale] || '연결됨 · 다음 곡과 플레이리스트를 볼 수 있어요' : o.link === 'old' ? '확장을 새 버전으로 바꿔 주세요' : s.mac ? 'YouTube Music을 쓰려면 필요해요' : '다음 곡과 플레이리스트를 보려면 필요해요'}</span></div>${o.link === 'ok' ? `<span class="end" style="color:var(--accent)">${I.check}</span>` : s.extension ? '<button class="btn ghost" data-act="extension">폴더 열기</button>' : ''}</div>
        ${s.linux ? `<div class="set-row" style="min-height:44px"><div style="display:flex;flex-direction:column;gap:2px;min-width:0"><span class="lbl">Chrome 탭·앱도 연결</span><span class="cap">다른 사이트 소리도 YouTube Music으로 보여요</span></div><button class="switch${s.chromeTabs ? ' on' : ''}" data-act="chrome-tabs" role="switch" aria-checked="${!!s.chromeTabs}" aria-label="Chrome 탭·앱도 연결"></button></div>` : ''}${update(s)}
      </div>`, false);
  }

  /* ---------- 멜론에서 가져오기 ---------- */
  function imports(o) {
    const ds = o.settings.drafts, mac = o.settings.mac, cmd = mac ? '⌘' : 'Ctrl+';
    return panel(o, '멜론에서 가져오기', `${backBtn('to-lists', '플레이리스트 목록으로')}<h2 class="txt">멜론에서 가져오기</h2>`, `
      <div class="p-body" data-key="imports">
        <ol class="steps"><li>${mac ? 'Mac' : 'PC'} 브라우저로 멜론에서 플레이리스트를 열어요.</li><li>첫 곡부터 마지막 곡까지 끌어서 선택하고 <b>${cmd}C</b></li><li>여기로 돌아와 <b>${cmd}V</b> 또는 아래 버튼을 눌러요.</li></ol>
        <div style="padding:0 8px 8px"><button class="btn lg" data-act="paste" style="width:100%">붙여넣기</button></div>
        ${ds.length ? `<p class="sec-label">가져온 목록 · ${ds.length}개</p>` : '<p class="p-note">곡이 여러 쪽이면 한 쪽씩 이어서 붙여넣을 수 있어요.</p>'}
        ${ds.map((d) => `<div class="row" role="button" data-act="draft-open" data-id="${esc(d.id)}"><div class="meta"><div class="title txt"><span class="title-text">${esc(d.name)}</span></div><div class="sub txt"><span>곡 ${d.songs.length}개</span></div></div>
          <span class="end"><button class="ib sm hover-only" data-act="draft-del" data-id="${esc(d.id)}" aria-label="삭제" title="삭제">${I.xSmall}</button>${I.chevron}</span></div>`).join('')}
      </div>`, false);
  }
  function draft(o) {
    const d = o.draft, songs = d.songs.map((s, i) => ({ ...s, i }));
    const tried = songs.some((s) => s.m), picked = songs.filter((s) => s.m?.pick), left = songs.filter((s) => !s.m).length;
    const row = (s) => {
      const c = s.m?.cands.find((x) => x.id === s.m.pick), open = o.fix === s.i;
      const note = !s.m ? '' : c ? `→ ${esc(c.title)} · ${esc(c.artist)}` : s.m.status === 'check' ? '비슷한 곡이 있어요. 눌러서 골라 주세요' : '못 찾았어요. 눌러서 직접 찾아보세요';
      return `<div class="row${open ? ' is-hover' : ''}"${s.m ? ` role="button" data-act="fix" data-i="${s.i}"` : ' style="cursor:default"'}>
          <div class="meta"><div class="title txt" title="${esc(s.title)}"><span class="title-text">${esc(s.title)}</span></div><div class="sub txt"><span>${esc(s.artist)}</span></div>${note ? `<div class="cap txt note${c ? '' : ' warn'}">${note}</div>` : ''}</div>
          <span class="end"><button class="ib sm hover-only" data-act="song-drop" data-i="${s.i}" aria-label="목록에서 빼기" title="목록에서 빼기">${I.xSmall}</button></span></div>` + (!open ? '' : `
        <div class="fix">${s.m.cands.map((t) => `<button class="row" data-act="fix-pick" data-id="${esc(t.id)}">${cover(t.cover, '앨범 커버')}${songMeta(t, '')}${t.id === s.m.pick ? `<span class="end" style="color:var(--accent)">${I.check}</span>` : `<span class="end num">${fmt(t.durationMs)}</span>`}</button>`).join('')}
          <div style="display:flex;padding:4px"><label class="field">${I.search}<input type="text" data-input="fix" maxlength="100" value="${esc(s.title)}" aria-label="직접 찾기"></label></div><p class="cap" style="margin:2px 10px 6px">이름을 고치고 Enter를 누르면 다시 찾아요</p></div>`);
    };
    const todo = songs.filter((s) => s.m && !s.m.pick), rest = songs.filter((s) => !s.m), done = picked;
    const made = global.Gyeotnun.madeList(o.lists, d);
    const part = (label, list) => (list.length ? `<p class="sec-label">${label} · ${list.length}곡</p>${list.map(row).join('')}` : '');
    const foot = o.matching ? `<button class="btn ghost lg" data-act="match-stop">찾는 중 ${songs.length - left}/${songs.length} · 멈추기</button>`
      : left || !tried ? `<button class="btn lg" data-act="match" ${songs.length ? '' : 'disabled'}>${tried ? `나머지 ${left}곡 찾기` : 'Spotify에서 곡 찾기'}</button>`
        : `<button class="btn lg" data-act="draft-make" ${picked.length && !o.making ? '' : 'disabled'}>${o.making ? '담는 중…' : made ? `‘${esc(made.name)}’에 반영하기` : `${picked.length}곡으로 플레이리스트 만들기`}</button>`;
    return panel(o, '가져온 목록', `${backBtn('to-imports', '가져오기로 돌아가기')}<label class="field"><input type="text" data-input="draft-name" value="${esc(d.name)}" maxlength="80" aria-label="플레이리스트 이름"></label>`, `
      <div class="p-body" data-key="draft-${esc(d.id)}">${tried ? part('골라 주세요', todo) + part('찾은 곡', done) + part('아직 안 찾은 곡', rest) : `<p class="sec-label">곡 ${songs.length}개 · 더 붙여넣으면 이어져요</p>${songs.map(row).join('')}`}</div>
      <div class="p-foot">${foot}${o.demo ? '<span class="cap">지금은 가짜 곡에서만 찾아요. Spotify를 연결하면 실제 곡을 찾아요.</span>' : ''}</div>`, false);
  }

  /* ---------- 구독료 · 결제일 ---------- */
  function subs(o) {
    const list = [...o.settings.subs].sort((a, b) => (a.date < b.date ? -1 : 1)), D = global.Subs, today = D.ymd(new Date());
    const total = list.reduce((s, x) => s + (x.trial ? 0 : x.price), 0);
    const when = (s) => { const n = D.daysUntil(s.date, today), [, m, d] = s.date.split('-').map(Number); return `${m}월 ${d}일 ${s.trial ? '무료 끝' : '결제'} · ${n ? 'D-' + n : '오늘'}`; };
    const music = list.filter((s) => D.PRICES.some((p) => s.name.startsWith(p.name))), paid = music.filter((s) => !s.trial);
    const mine = Math.max(0, ...(paid.length ? paid : music).map((s) => s.price)); // 실제로 내는 요금 기준
    return panel(o, '구독료 · 결제일', `${backBtn('to-settings', '설정으로 돌아가기')}<h2 class="txt">구독료 · 결제일</h2><button class="ib sm" data-act="sub-new" aria-label="구독 추가" title="구독 추가">${I.newItem}</button>`, `
      <div class="p-body" data-key="subs">
        ${list.length ? `<p class="sec-label">내 구독 · 한 달 ${won(total)}</p>${list.map((s) => `<button class="row" data-act="sub-edit" data-id="${esc(s.id)}"><div class="meta"><div class="title txt"><span class="title-text">${esc(s.name)}</span></div><div class="sub txt"><span>${when(s)}</span></div></div><span class="end num" style="font-size:12px;color:var(--text)">${s.trial ? '지금 0원' : won(s.price)}</span></button>`).join('')}`
          : `<p class="p-note">구독을 적어 두면 결제일 3일 전,<br>무료 체험은 7일 전부터 알려드려요.</p><div style="padding:0 8px 8px"><button class="btn lg" data-act="sub-new" style="width:100%">구독 추가</button></div>`}
        <p class="sec-label">음악 서비스 요금 (월)</p>
        ${D.PRICES.map((p) => `<div class="set-row price"><span class="lbl">${esc(p.name)} <span class="cap">${esc(p.plan)}${p.sure ? '' : ' *'}</span></span><span class="num">${mine > p.price ? `<span class="save">${won(mine - p.price)} 절약</span>` : ''}${won(p.price)}</span></div>`).join('')}
        <p class="cap" style="margin:8px;line-height:1.5">${D.CHECKED} 확인한 정가예요. * 표시는 공식 페이지가 아닌 글을 기준으로 했어요. 옮기기 전에 현재 요금을 확인하세요.</p>
      </div>`, false);
  }
  function sub(o) {
    const f = o.form, D = global.Subs;
    const field = (label, inner) => `<div class="set-row"><span class="lbl">${label}</span><label class="field" style="max-width:176px">${inner}</label></div>`;
    return panel(o, '구독', `${backBtn('to-subs', '구독 목록으로')}<h2 class="txt">${f.id ? '구독 고치기' : '구독 추가'}</h2>`, `
      <div class="p-body" data-key="sub">
        <div style="display:flex;flex-wrap:wrap;gap:6px;padding:8px 8px 10px">${D.PRICES.map((p, i) => `<button class="chip" data-act="sub-plan" data-i="${i}">${esc(p.name)} ${esc(p.plan)}</button>`).join('')}</div>
        ${field('이름', `<input type="text" data-input="f-name" value="${esc(f.name)}" maxlength="40" aria-label="이름">`)}
        ${field('월 요금 (원)', `<input type="text" inputmode="numeric" data-input="f-price" value="${esc(f.price)}" maxlength="8" aria-label="월 요금">`)}
        ${field(f.trial ? '무료가 끝나는 날' : '다음 결제일', `<input type="date" data-input="f-date" value="${esc(f.date)}" aria-label="날짜">`)}
        <div class="set-row"><span class="lbl">지금은 무료 체험 중</span><button class="switch${f.trial ? ' on' : ''}" data-act="sub-trial" role="switch" aria-checked="${f.trial}" aria-label="무료 체험 중"></button></div>
        ${f.error ? `<p class="cap warn" style="margin:8px">${esc(f.error)}</p>` : ''}
      </div>
      <div class="p-foot"><div style="display:flex;gap:8px">${f.id ? '<button class="btn ghost lg" data-act="sub-del">삭제</button>' : ''}<button class="btn lg" data-act="sub-save" style="flex:1">저장</button></div></div>`, false);
  }

  /* ---------- 초소형 (커버 타일 72×72 / LP 64×64) ---------- */
  function mini(o) {
    const t = o.track, lk = look(o), tile = o.settings.shape === 'tile';
    const m = { login: ['login', 'Spotify에 로그인해 주세요'], nodevice: ['device', 'Spotify 앱을 켜주세요'], off: ['login', 'Spotify 연결 안 함'], offline: ['offline', '인터넷 연결이 끊겼어요'], error: ['error', 'Spotify가 응답하지 않아요'], denied: ['error', 'Spotify가 연결을 거절했어요'], ytoff: ['ytm', 'YouTube Music이 꺼져 있어요'], ytidle: ['ytm', '재생 중인 곡이 없어요'], loading: ['spinner', '불러오는 중'] }[o.status] || (t ? null : ['spinner', '불러오는 중']);
    const p = m ? '0%' : pctOf(o);
    const root = cls('mini', tile ? 'tile gp' : 'lp', lk.cls, !m && o.playing ? 'is-playing' : 'is-paused', m && 'is-idle', o.enter && 'enter-' + o.enter);
    const status = m ? `<span class="mini-status" aria-hidden="true">${I[m[0]]}</span>` : '';
    const label = m ? m[1] : `${esc(t.title)} · ${esc(t.artist)}`;
    const inner = !tile ? `<span class="mini-disc" aria-hidden="true"></span><span class="mini-sheen" aria-hidden="true"></span>${status}`
      : m ? status : `${cover(t.cover, '앨범 커버')}<span class="mini-toggle" data-mini-toggle role="button" aria-label="${o.playing ? '일시정지' : '재생'}">${o.playing ? I.pause : I.play}</span><span class="mini-prog" aria-hidden="true"><i data-fill style="width:${p}"></i></span>`;
    const ring = tile ? '' : `;--p:${p};background:conic-gradient(var(--accent) 0 var(--p), var(--track) 0)`;
    return `<button class="${root}" style="${lk.style}${ring}" data-mini aria-label="${label}. 누르면 작은 바, 끌면 이동">${inner}</button>`;
  }

  /* 가로로 긴 바: 앨범 커버에 마우스를 올리면 바 아래(자리가 없으면 위)에 목록 두 개를 놓는다 */
  function barPanelBox(o, html) {
    const { ox, oy, flip, cardUp } = o.layout, WINW = 616, W = 196 + 8 + 276, BAR_W = 360, MAX = 236;
    const room = { below: 404 - cardUp, above: oy - 12 }; // 바 아래·위에 놓을 수 있는 높이 (창 안에서 화면에 보이는 만큼)
    const h = Math.max(120, Math.min(MAX, room.below >= MAX ? MAX : Math.max(room.below, room.above)));
    const below = room.below >= h, barLeft = flip ? ox + 72 - BAR_W : ox;
    const left = Math.min(Math.max(barLeft + BAR_W / 2 - W / 2, 24), WINW - 24 - W) - barLeft;
    return `<div class="bar-pan" style="width:${W}px;--h:${h}px;left:${left}px;top:${below ? 72 + 12 : -(h + 12)}px">${html}</div>`;
  }
  /* 초소형에 마우스를 올렸을 때 목록 두 개. 화면 끝에서는 둘 다 안쪽에 놓는다 */
  function miniPanels(o, bar) {
    const lk = look(o), { side, panTop } = o.layout;
    const pos = bar ? [] : {
      mid: ['right:calc(100% + 12px)', 'left:calc(100% + 12px)'],
      start: ['left:calc(100% + 12px);right:auto', 'left:calc(100% + 220px)'],
      end: ['right:calc(100% + 300px)', 'right:calc(100% + 12px);left:auto']
    }[side];
    const at = (i) => (bar ? lk.style : `${lk.style};top:${panTop}px;${pos[i]}`);
    const b = `gp mini-pan ${lk.cls}${o.panFlip ? ' flip-list' : ''}`;
    const one = 'min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis';
    const rows = sortLists(o.lists, o.settings.listOrder); // 왼쪽 순서는 내 플레이리스트 화면과 같다
    const l = rows.find((x) => x.id === o.panList) || rows[0];
    // 곡 정렬: 설정의 곡 정렬(큰 화면과 같이 씀)을 따른다
    const canShuf = !!(o.shuffle && o.panOrder && o.panShuf), mode = o.panSort === 'shuffle' && canShuf ? 'shuffle' : sortOf(l.id, o.settings.trackSort), y = isYtm(l.id), all = o.panTracks || [], base = mode === 'shuffle' ? o.panShuf.map((i) => [all[i], i]).filter(([t]) => t) : sortTracks(all, mode, o.panList === 'liked');
    // Spotify 재생목록처럼: 지금 재생 중인 목록이면 고른 정렬 순서에서 지금 곡이 맨 위, 그 아래가 다음에 나올 곡
    const cur = o.panOrder && mode !== 'shuffle' ? base.findIndex(([t]) => t.id === o.track?.id) : -1, playing = o.panOrder && (cur > 0 ? base[cur] : base[0])?.[0].id === o.track?.id;
    let shown = cur > 0 ? [...base.slice(cur), ...base.slice(0, cur)] : base, real = false;
    // Spotify가 실제로 이어 틀 곡(셔플·직접 넣은 대기열)이 알려져 있으면 그 곡들을 지금 곡 바로 아래에 올려, '다음 재생'과 넘겼을 때 나오는 곡이 같게 한다
    const sortedMatch = !!(o.sortedPlay && o.sortedPlay.id === o.panList && o.sortedPlay.mode === mode); // 이 정렬 순서대로 따로 틀어 둔 경우
    // YouTube Music의 '다음 재생'은 이미 그 순서다. id로 맞추면 두 번 든 곡의 자리가 뒤바뀐다
    if (!y && playing && mode !== 'shuffle' && (o.shuffle || mode === 'default' || sortedMatch) && o.panReal?.for === o.track?.id) { // 셔플 중에도 Spotify가 실제로 이어 틀 곡을 그대로 보여 준다
      const byId = new Map(shown.slice(1).map((r) => [r[0].id, r])), q = [...new Set(o.panReal.ids.map((id) => byId.get(id)).filter(Boolean))];
      if (q.length) { const used = new Set(q); shown = [shown[0], ...q, ...shown.slice(1).filter((r) => !used.has(r))]; real = true; }
    }
    // Spotify는 원래 순서(셔플 중에는 셔플 순서)로 이어 튼다. 보이는 순서가 그와 다르면 '다음 재생'이라고 하지 않는다
    const restLabel = real || mode === 'shuffle' || ((mode === 'default' || sortedMatch) && !o.shuffle) ? '다음 재생' : '이 목록의 다른 곡';
    const isNow = nowIn(o, l.id, all), part = parts(o, l.id, all, isNow);
    // 보고 있는 목록에 지금 곡이 없으면(다른 곳에서 틀었을 때) 맨 위에 '지금 재생 중'과 Spotify가 실제로 이어 틀 '다음 재생'을 따로 보여 준다
    const qrow = (t) => `<div class="mini-row qrow">${cover(t.cover, '앨범 커버')}<span class="in"><span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px"><span style="display:flex;align-items:center;gap:5px;min-width:0;font-size:13px;font-weight:650"><span style="${one}">${esc(t.title)}</span>${badge(t)}</span><span style="font-size:11px;color:var(--text-3);${one}">${esc(t.artist)}</span></span><span class="num" style="font-size:11px;color:var(--text-3)">${fmt(t.durationMs)}</span></span></div>`;
    const nowBlock = !playing && part.at < 0 && o.track && o.panReal?.for === o.track.id && o.panReal.tracks?.length
      ? `<p class="cap pan-sec">지금 재생 중</p>${qrow(o.track)}<p class="cap pan-sec">다음 재생</p>${o.panReal.tracks.slice(0, 5).map(qrow).join('')}<p class="cap pan-sec">${esc(l.name)}</p>` : '';
    const chips = y ? '' : `<div class="pan-chips" role="radiogroup" aria-label="곡 정렬">${[...TRACK_SORTS, ...(o.shuffle && o.panOrder ? [['shuffle', '셔플']] : [])].map(([v, lb]) => `<button class="${v === mode ? 'sel' : ''}" role="radio" aria-checked="${v === mode}" data-act="pan-sort" data-val="${v}">${lb}</button>`).join('')}</div>`;
    const html = `<div class="${b} left" style="${at(0)}"><p class="cap" style="margin:6px 8px 6px">플레이리스트</p><div class="pan-lists">${rows.map((p, i) => `
      <button class="mini-row${p.id === l.id ? ' ctr' : ''}" data-act="pan-list" data-id="${esc(p.id)}">${cover(p.cover, '플레이리스트 커버')}
        <span class="in" style="animation-delay:${Math.min(i, 7) * 35}ms"><span style="flex:1;${one};font-size:13px;font-weight:600">${esc(p.name)}</span><span style="font-size:11px;color:var(--text-3)">${p.count ?? ''}</span></span></button>`).join('')}${y && ytmNote(o) ? `<p class="cap" style="margin:8px">${ytmNote(o)}</p>` : ''}</div></div>
    <div class="${b} right" style="${at(1)}"><div class="mini-pan-head"><span style="flex:1;${one};font-size:13px;font-weight:700"${!bar && o.toast ? ' role="status"' : ''}>${esc(!bar && o.toast ? o.toast.text : l.name)}</span><span class="cap">${y ? total(o, l, all) : songs(l.count)}</span>${listMark(y)}</div>${chips}
      <div class="mini-wheel ${y ? 'no-chips' : 'has-chips'}" data-wheel data-key="${esc(l.id)}">${nowBlock}${shown.map(([t, i], k) => `${playing && k < 2 ? `<p class="cap pan-sec">${k ? restLabel : '지금 재생 중'}</p>` : part.head(i, 'cap pan-sec')}
        <button class="mini-row${isNow(t, i) ? ' ctr' : ''}${t.off ? ' is-disabled' : part.played(i) ? ' is-played' : ''}" ${t.off ? `disabled title="${OFF}" aria-label="${esc(t.title)} ${OFF}"` : `data-act="pan-song" data-i="${i}" aria-label="${esc(t.title)} 재생"`}>${cover(t.cover, '앨범 커버')}
          <span class="in" style="animation-delay:${Math.min(i, 7) * 30}ms"><span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px">
            <span style="display:flex;align-items:center;gap:5px;min-width:0;font-size:13px;font-weight:650"><span style="${one}">${esc(t.title)}</span>${badge(t)}</span>
            <span style="display:flex;align-items:center;gap:5px;min-width:0;font-size:11px;color:var(--text-3)">${eq(o.playing && isNow(t, i), ' style="height:9px;width:11px"')}<span style="${one}">${esc(t.artist)}</span></span>
          </span><span class="num" style="font-size:11px;color:var(--text-3)">${fmt(t.durationMs)}</span></span></button>`).join('')}</div></div>`;
    return bar ? barPanelBox(o, html) : html;
  }

  /* 초소형 ↔ 작은 바: 빈 틀이 늘어나고 줄어드는 중간 장면 */
  function morphing(o, kind) {
    // 오른쪽 끝 타일: 틀은 타일 자리(오른쪽)에 붙은 채 왼쪽으로 늘어나고 줄어든다. 접을 때는 창 배치가 오기 전이어도 돌아갈 자리(home)가 있으면 오른쪽으로 접는다
    const lk = look(o), tile = o.settings.shape === 'tile', side = o.flip || (kind === 'shrink' && o.settings.home) ? 'right' : 'left';
    // 타일의 커버는 늘 틀의 왼쪽 끝에 둔다. 가로 바는 뒤집지 않아 커버가 왼쪽이므로, 오른쪽 끝에서는 커버가 틀과 함께 미끄러져 바에서의 자리로 간다(끝에서 튀지 않게)
    const ghost = !tile ? `<span class="mini-disc" style="${side}:3px"></span>` : o.track && o.status === 'ready' ? cover(o.track.cover, '', '', 'left:12px') : '';
    return `<div class="gp mini-morph ${lk.cls} ${kind}-${o.settings.shape}" style="${lk.style};position:absolute;${side}:0">${ghost}</div>`;
  }

  // 가져온 목록으로 이미 만든 플레이리스트. 예전에 만든 것은 이름으로 찾는다
  const madeList = (lists, d) => (lists || []).find((l) => l.id === d.listId) || (lists || []).find((l) => !l.liked && l.own !== false && l.name === d.name.trim());
  global.Gyeotnun = { madeList, I, fmt, miniBar, card, lists, tracks, add, search, settings, imports, draft, subs, sub, mini, miniPanels, morphing, sortTracks, isYtm, sortOf };
})(window);
