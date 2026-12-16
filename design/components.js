/* 곁눈 — 화면 렌더 함수 모음 (프레임워크 없음)
   각 함수는 HTML 문자열을 돌려줍니다. 버튼에는 data-act 속성이 붙어 있어
   app.js 가 한 곳에서 이벤트를 받아 처리합니다. 스타일은 player.css 를 씁니다. */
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
    repeat: S('<path d="M4 11V9.5A3.5 3.5 0 0 1 7.5 6H20M17 3l3 3-3 3M20 13v1.5a3.5 3.5 0 0 1-3.5 3.5H4M7 21l-3-3 3-3"/>'),
    repeatOne: S('<path d="M4 11V9.5A3.5 3.5 0 0 1 7.5 6H20M17 3l3 3-3 3M20 13v1.5a3.5 3.5 0 0 1-3.5 3.5H4M7 21l-3-3 3-3"/><path d="M11 10.6l1.3-.9v4.6" stroke-width="1.6"/>'),
    volume: S('<path d="M4 9.5h3l4.5-4v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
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
    emptySearch: S('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.3-4.3M8.5 11h5"/>')
  };

  /* ---------- 예시 데이터 ---------- */
  const PLAYLISTS = [
    { name: '작업할 때', count: 36, cover: 'c3', songs: [['물결 소리', '윤슬', '4:05', 'c3'], ['Glass Hours', 'Nora Vale', '3:18', 'c6'], ['밤 산책', '하늘정원', '3:42', 'c1'], ['느린 오후', '소란한 정원', '2:56', 'c4'], ['Paper Lanterns', 'The Midnight Orchestra', '4:21', 'c7', 1], ['오후의 서랍', '바다새', '3:05', 'c5'], ['Low Tide', 'Nora Vale', '3:50', 'c3'], ['창가의 고양이', '윤슬', '2:44', 'c2']] },
    { name: '새벽 드라이브', count: 21, cover: 'c1', songs: [['Summer Static', 'The Midnight Orchestra', '3:31', 'c7', 1], ['가로등 아래', '하늘정원', '3:12', 'c1'], ['Night Bus', 'Nora Vale', '4:40', 'c6'], ['고속도로 끝에서', '바다새', '3:58', 'c4'], ['Neon Rain', 'The Midnight Orchestra', '3:27', 'c5'], ['새벽 세 시', '소란한 정원', '2:49', 'c2']] },
    { name: '비 오는 날', count: 18, cover: 'c6', songs: [['비의 노래', '윤슬', '3:33', 'c6'], ['Umbrella Days', 'Nora Vale', '3:01', 'c3'], ['젖은 운동화', '하늘정원', '2:58', 'c4'], ['Grey Window', 'The Midnight Orchestra', '4:12', 'c1'], ['빗소리 일기', '바다새', '3:44', 'c5']] },
    { name: '2026 여름', count: 42, cover: 'c2', songs: [['여름밤의 꿈', '하늘정원', '3:26', 'c1'], ['여름 안에서 (Remastered)', '바다새', '4:02', 'c4'], ['늦여름', '윤슬', '3:39', 'c3'], ['우리가 처음 만났던 그 여름날의 바닷가에서 (Live Version)', 'The Midnight Orchestra', '5:08', 'c2', 1], ['Late Summer Drive', 'Nora Vale', '3:15', 'c7']] },
    { name: '좋아요 표시한 곡', count: 248, cover: 'c5', songs: [['밤 산책', '하늘정원', '3:42', 'c1'], ['Summer Static', 'The Midnight Orchestra', '3:31', 'c7', 1], ['늦여름', '윤슬', '3:39', 'c3'], ['Glass Hours', 'Nora Vale', '3:18', 'c6'], ['비의 노래', '윤슬', '3:33', 'c6']] }
  ];
  const toSec = (t) => t.split(':').reduce((m, v) => m * 60 + Number(v), 0);
  const fmt = (s) => Math.floor(s / 60) + ':' + String(Math.round(s) % 60).padStart(2, '0');
  const song = (row, cur = '1:24') => ({ title: row[0], artist: row[1], total: row[2], sec: toSec(row[2]), cover: row[3], explicit: !!row[4], cur, pct: (toSec(cur) / toSec(row[2]) * 100).toFixed(1) + '%', long: row[0].length > 18 });
  const SAMPLE = {
    short: song(['밤 산책', '하늘정원', '3:42', 'c1']),
    long: song(['우리가 처음 만났던 그 여름날의 바닷가에서 (Live Version)', 'The Midnight Orchestra', '5:08', 'c2', 1], '2:10'),
    t3: song(['물결 소리', '윤슬', '4:05', 'c3'], '0:12'),
    t4: song(['Summer Static', 'The Midnight Orchestra', '3:31', 'c7', 1], '0:05')
  };
  const MSG = {
    login: { title: 'Spotify 계정 연결', sub: '로그인하면 듣는 곡이 보여요', btn: '로그인', ghost: false, icon: 'login',
      cTitle: 'Spotify 계정을 연결해 주세요', cSub: '지금 듣는 곡을 여기서 보고<br>바로 조작할 수 있어요.', cBtn: 'Spotify로 로그인', cNote: '브라우저에서 로그인 창이 열려요' },
    nodevice: { title: '재생 중인 기기 없음', sub: 'Spotify 앱을 켜주세요', btn: '앱 열기', ghost: false, icon: 'device',
      cTitle: '재생 중인 기기가 없어요', cSub: 'Spotify 앱을 켜고<br>아무 곡이나 재생해 주세요.', cBtn: 'Spotify 앱 열기', cNote: '앱이 켜지면 자동으로 연결돼요' },
    offline: { title: '인터넷 연결 끊김', sub: '연결되면 자동으로 이어져요', btn: '다시 시도', ghost: true, icon: 'offline',
      cTitle: '인터넷에 연결되어 있지 않아요', cSub: '연결이 돌아오면<br>자동으로 다시 불러올게요.', cBtn: '다시 시도', cNote: '' },
    error: { title: 'Spotify 응답 없음', sub: '잠시 후 다시 시도 · 오류 503', btn: '다시 시도', ghost: true, icon: 'error',
      cTitle: 'Spotify가 응답하지 않아요', cSub: '잠시 후 다시 시도해 주세요.<br>오류 코드 503', cBtn: '다시 시도', cNote: '' }
  };

  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const cls = (...a) => a.filter(Boolean).join(' ');
  const base = (o, cover) => `skin-${o.skin || 'vinyl'} mode-${o.mode || 'dark'} track-${o.fail ? 'fail' : cover}`;
  const sparks = '<i class="spark"></i>'.repeat(8);
  const half = (slide) => slide ? (slide.endsWith('a') ? 'a' : 'b') : '';

  /* 곡명: 곡이 바뀐 직후(slide)에는 한 글자씩 */
  function titleText(t, slide, scrolled) {
    if (scrolled && t.long) return `<span class="title-text marquee"><span style="transform: translateX(-178px)">${esc(t.title)}</span></span>`;
    const cl = 'title-text' + (t.long ? ' marquee can-scroll' : '');
    if (!slide) return `<span class="${cl}"><span>${esc(t.title)}</span></span>`;
    const h = half(slide);
    const chars = Array.from(t.title).map((c, i) => `<span class="ch-${h}" style="animation-delay:${Math.min(i, 24) * 24}ms">${c === ' ' ? '&nbsp;' : esc(c)}</span>`).join('');
    return `<span class="${cl}"><span>${chars}</span></span>`;
  }
  const badge = (t) => t.explicit ? '<span class="badge-19" title="19세 이상 (Explicit)" aria-label="19세 이상">19</span>' : '';
  const eq = (on) => on ? '<span class="eq live" aria-label="재생 중"><i style="height:60%"></i><i style="height:100%"></i><i style="height:45%"></i></span>' : '';
  const likeBtn = (liked, size) => liked
    ? `<button class="ib ${size} added" data-act="like" aria-label="좋아요 표시한 곡에 추가됨 (누르면 취소)" title="추가됨">${I.added}${sparks}</button>`
    : `<button class="ib ${size} like" data-act="like" aria-label="좋아요 표시한 곡에 추가" title="좋아요 표시한 곡에 추가">${I.plus}</button>`;

  /* ---------- 작은 바 (360×72) ---------- */
  function miniBar(o = {}) {
    const t = o.song || SAMPLE[o.track || 'short'];
    const state = o.state || 'playing';
    const m = MSG[state];
    const playing = state === 'playing';
    const root = cls('gp bar', base(o, t.cover), 'alpha-' + (o.alpha || '100'), playing && 'is-playing',
      o.enter && 'enter-' + o.enter, o.flip && 'flip', o.hover && 'is-hover', o.drag && 'show-drag');
    let body = '';
    if (state === 'playing' || state === 'paused') {
      const toast = o.toast && o.toast !== 'none' ? o.toast : '';
      const meta = toast
        ? `<div class="inline-toast txt">${I.added.replace('r="9"', 'r="10"')}<span>${toast === 'added' ? '‘작업할 때’에 담았어요' : '좋아요에 추가했어요'}</span></div>
           <div class="sub txt"><span class="sp-icon" title="Spotify"></span><span>${esc(t.title)} · ${esc(t.artist)}</span></div>`
        : `<div class="title txt" title="${esc(t.title)}">${titleText(t, o.slide, o.scrolled)}${badge(t)}</div>
           <div class="sub txt"><span class="sp-icon" title="Spotify"></span>${eq(playing)}<span>${esc(t.artist)}</span></div>`;
      const scrub = typeof o.scrub === 'number';
      body = `
        <button class="art${o.slide ? ' swap-' + half(o.slide) : ''}" data-act="cover" aria-label="${o.coverAction ? '초소형으로 접기' : '앨범 커버'}" title="${o.coverAction ? '누르면 초소형으로 접기' : ''}" style="padding:0;border:0;background:none;cursor:${o.coverAction ? 'pointer' : 'default'}">
          <span class="disc-wrap" aria-hidden="true"><span class="disc"></span><span class="disc-sheen"></span></span>
          <div class="cover ${t.cover}" role="img" aria-label="앨범 커버: ${esc(t.title)}"></div>
        </button>
        <div class="meta${o.slide ? ' slide-' + o.slide : ''}">${meta}</div>
        <div class="ctrls">
          <button class="ib" data-act="prev" aria-label="이전 곡">${I.prev}</button>
          <button class="ib play" data-act="toggle" aria-label="${playing ? '일시정지' : '재생'}">${playing ? I.pause : I.play}</button>
          <button class="ib" data-act="next" aria-label="다음 곡">${I.next}</button>
          ${likeBtn(o.liked, '')}
        </div>
        <div class="hov">
          <button class="ib xs" data-act="expand" aria-label="큰 카드로 펼치기" title="펼치기">${I.expand}</button>
          <button class="ib xs" data-act="close" aria-label="닫기" title="닫기">${I.close}</button>
        </div>
        <div class="prog-line${scrub ? ' is-scrub' : ''}" data-scrub="${t.sec}" role="slider" aria-label="재생 위치" aria-valuetext="${t.cur} / ${t.total}" tabindex="0">
          <i style="width:${t.pct}"></i>${scrub ? `<s style="width:${o.scrub}%"></s><span class="scrub-tip" style="left:${o.scrub}%">${fmt(o.scrub / 100 * t.sec)}</span>` : ''}
        </div>`;
    } else if (state === 'loading') {
      body = `
        <div class="sk" style="width:48px;height:48px;flex:none"></div>
        <div class="meta" aria-label="곡 정보를 불러오는 중"><div class="sk" style="width:72%;height:12px"></div><div class="sk" style="width:44%;height:10px;margin-top:4px"></div></div>
        <div class="ctrls">
          <button class="ib" disabled aria-label="이전 곡">${I.prev}</button>
          <button class="ib play" disabled aria-label="불러오는 중" style="opacity:1">${I.spinner}</button>
          <button class="ib" disabled aria-label="다음 곡">${I.next}</button>
          <button class="ib" disabled aria-label="좋아요">${I.plus}</button>
        </div>
        <div class="prog-line" aria-hidden="true"><i class="sk" style="width:30%;border-radius:0"></i></div>`;
    } else if (m) {
      body = `
        <div class="tile">${I[m.icon]}</div>
        <div class="meta"><div class="title txt"><span class="title-text">${m.title}</span></div><div class="sub txt" style="min-height:15px"><span>${m.sub}</span></div></div>
        <button class="btn${m.ghost ? ' ghost' : ''}" data-act="action">${m.btn}</button>
        <div class="hov always"><button class="ib xs" data-act="close" aria-label="닫기" title="닫기">${I.close}</button></div>`;
    }
    return `<div class="${root}" role="region" aria-label="미니 플레이어"><span class="aura" aria-hidden="true"><i></i><i></i></span>${body}</div>`;
  }

  /* ---------- 큰 카드 (320×480) ---------- */
  function card(o = {}) {
    const t = o.song || SAMPLE[o.track || 'short'];
    const state = o.state || 'playing';
    const m = MSG[state];
    const playing = state === 'playing';
    const repeat = o.repeat || 'off';
    const shuffle = o.shuffle !== false;
    const root = cls('gp card', base(o, t.cover), 'alpha-' + (o.alpha || '100'), playing && 'is-playing', o.enter && 'enter-' + o.enter, o.drag && 'show-drag');
    const head = `
      <div class="head">
        <span class="sp-logo" title="Spotify 로고 (공식 단색 로고, 너비 70px 이상)">Spotify 로고</span><span class="grow"></span>
        <button class="ib sm" data-act="nav" data-to="settings" aria-label="설정" title="설정">${I.settings}</button>
        <button class="ib sm" data-act="collapse" aria-label="작은 바로 접기" title="접기">${I.collapse}</button>
        <button class="ib sm" data-act="close" aria-label="닫기" title="닫기">${I.close}</button>
      </div>`;
    let body = '';
    if (state === 'playing' || state === 'paused') {
      const scrub = typeof o.scrub === 'number';
      const total = o.rollTotal != null ? fmt(o.rollTotal) : t.total;
      body = `
        <div class="stage${o.slide ? ' swap-' + half(o.slide) : ''}">
          <span class="disc-wrap" aria-hidden="true"><span class="disc"></span><span class="disc-sheen"></span></span>
          <div class="cover lg ${t.cover}" role="img" aria-label="앨범 커버: ${esc(t.title)}"></div>
        </div>
        <div class="info">
          <div class="meta${o.slide ? ' slide-' + o.slide : ''}">
            <div class="title txt" title="${esc(t.title)}">${titleText(t, o.slide)}${badge(t)}</div>
            <div class="sub txt"><span class="sp-icon" title="Spotify"></span>${eq(playing)}<span>${esc(t.artist)}</span></div>
          </div>
          ${likeBtn(o.liked, 'md')}
        </div>
        <div class="prog">
          <div class="track-bar${scrub ? ' is-scrub' : ''}" data-scrub="${t.sec}" role="slider" aria-label="재생 위치" aria-valuetext="${t.cur} / ${t.total}" tabindex="0">
            <i style="width:${t.pct}"></i>${scrub ? `<s style="width:${o.scrub}%"></s><span class="scrub-tip" style="left:${o.scrub}%">${fmt(o.scrub / 100 * t.sec)}</span>` : ''}<b style="left:${scrub ? o.scrub + '%' : t.pct}"></b>
          </div>
          <div class="times num"><span>${t.cur}</span><span data-total>${total}</span></div>
        </div>
        <div class="main-ctrls">
          <button class="ib md${shuffle ? ' on' : ''}" data-act="shuffle" aria-label="셔플" aria-pressed="${shuffle}" title="셔플">${I.shuffle}</button>
          <button class="ib md" data-act="prev" aria-label="이전 곡">${I.prev}</button>
          <button class="ib play lg" data-act="toggle" aria-label="${playing ? '일시정지' : '재생'}">${playing ? I.pause : I.play}</button>
          <button class="ib md" data-act="next" aria-label="다음 곡">${I.next}</button>
          <button class="ib md${repeat !== 'off' ? ' on' : ''}" data-act="repeat" aria-label="${repeat === 'one' ? '한 곡 반복' : repeat === 'all' ? '전체 반복' : '반복 꺼짐'}" title="반복">${repeat === 'one' ? I.repeatOne : I.repeat}</button>
        </div>`;
    } else if (state === 'loading') {
      body = `
        <div class="stage"><div class="sk" style="width:208px;height:208px;border-radius:8px"></div></div>
        <div class="info"><div class="meta"><div class="sk" style="width:70%;height:16px"></div><div class="sk" style="width:42%;height:12px;margin-top:6px"></div></div></div>
        <div class="prog"><div class="track-bar"></div><div class="times num"><span>-:--</span><span>-:--</span></div></div>
        <div class="main-ctrls"><span style="width:40px"></span>
          <button class="ib md" disabled aria-label="이전 곡">${I.prev}</button>
          <button class="ib play lg" disabled aria-label="불러오는 중" style="opacity:1">${I.spinner}</button>
          <button class="ib md" disabled aria-label="다음 곡">${I.next}</button><span style="width:40px"></span></div>`;
    } else if (m) {
      body = `
        <div class="empty">
          <div class="tile">${I[m.icon]}</div>
          <h3 class="txt">${m.cTitle}</h3><p class="txt">${m.cSub}</p>
          <button class="btn lg${m.ghost ? ' ghost' : ''}" data-act="action">${m.cBtn}</button>
          ${m.cNote ? `<span class="cap" style="margin-top:4px">${m.cNote}</span>` : ''}
        </div>`;
    }
    const foot = m ? '' : `
      <div class="foot">
        <div class="vol">
          <button class="ib sm" data-act="mute" aria-label="음량 (누르면 음소거)" title="음량">${I.volume}</button>
          <div class="track-bar" role="slider" aria-label="음량" aria-valuenow="64" tabindex="0"><i style="width:64%"></i><b style="left:64%"></b></div>
        </div>
        <button class="ib sm" data-act="nav" data-to="library" aria-label="내 플레이리스트" title="내 플레이리스트">${I.library}</button>
        <button class="ib sm" data-act="nav" data-to="add" aria-label="플레이리스트에 담기" title="플레이리스트에 담기">${I.addList}</button>
        <button class="ib sm" data-act="nav" data-to="search" aria-label="검색" title="검색">${I.search}</button>
        <button class="ib sm" data-act="open-spotify" aria-label="Spotify에서 열기" title="Spotify에서 열기">${I.external}</button>
      </div>`;
    const toast = o.toast && o.toast !== 'none'
      ? `<div class="toast" role="status">${I.check}<span>${o.toast === 'added' ? '‘작업할 때’에 담았어요' : '좋아요 표시한 곡에 추가됨'}</span><button class="undo" data-act="undo">실행 취소</button></div>` : '';
    return `<div class="${root}" role="region" aria-label="플레이어 카드"><span class="aura" aria-hidden="true"><i></i><i></i></span>${head}${body}${foot}${toast}</div>`;
  }

  /* ---------- 패널 공통 ---------- */
  const nowStrip = (t = SAMPLE.short) => `
    <div class="now-strip">
      <div class="cover ${t.cover}" role="img" aria-label="앨범 커버: ${esc(t.title)}"></div>
      <div class="meta"><div class="title txt"><span class="title-text">${esc(t.title)}</span></div><div class="sub txt"><span>${esc(t.artist)}</span></div></div>
      <button class="ib" data-act="toggle" aria-label="일시정지">${I.pause}</button>
      <button class="ib" data-act="next" aria-label="다음 곡">${I.next}</button>
    </div>`;
  const panelRoot = (o, label) => `gp panel ${base(o, 'c1')}`;

  /* ---------- 플레이리스트 패널 (목록 · 곡 목록 · 담기) ---------- */
  function library(o = {}) {
    const view = o.view || 'lists';
    const hv = o.hoverRow ?? -1;
    const heading = { lists: '내 플레이리스트', tracks: '작업할 때', add: '플레이리스트에 담기' }[view];
    let body = '';
    if (view === 'lists') {
      const rows = [['좋아요 표시한 곡', 248, 'c5'], ['작업할 때', 36, 'c3'], ['새벽 드라이브', 21, 'c1'], ['비 오는 날', 18, 'c6'], ['2026 여름', 42, 'c2'], ['오래된 노래들', 57, 'c4']];
      body = `<div class="p-body${o.back ? ' pop' : ''}"><p class="sec-label">내 플레이리스트 · 6개</p>${rows.map((r, i) => `
        <button class="row${i === hv ? ' is-hover' : ''}" data-act="lib-open">
          <div class="cover ${r[2]}" role="img" aria-label="플레이리스트 커버"></div>
          <div class="meta"><div class="title txt"><span class="title-text">${r[0]}</span></div><div class="sub txt"><span>곡 ${r[1]}개</span></div></div>
          <span class="end">${I.chevron}</span></button>`).join('')}</div>`;
    } else if (view === 'tracks') {
      const songs = [['밤 산책', '하늘정원', '3:42', 'c1'], ['물결 소리', '윤슬', '4:05', 'c3'], ['Glass Hours', 'Nora Vale', '3:18', 'c6'], ['느린 오후', '소란한 정원', '2:56', 'c4'], ['Paper Lanterns', 'The Midnight Orchestra', '4:21', 'c7', 1]];
      body = `<div class="p-body${o.moved ? ' push' : ''}">
        <div style="display:flex;align-items:center;gap:12px;padding:8px 8px 12px">
          <div class="cover c3" style="width:56px;height:56px" role="img" aria-label="플레이리스트 커버"></div>
          <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px"><div class="title txt" style="font-size:16px"><span class="title-text">작업할 때</span></div><div class="cap txt">곡 36개 · 2시간 4분</div></div>
          <button class="ib play" aria-label="이 플레이리스트 재생">${I.play}</button>
        </div>
        ${songs.map((s, i) => `
        <div class="row${i === 0 ? ' is-current' : ''}${i === hv ? ' is-hover' : ''}" role="button" tabindex="0" aria-label="${s[0]} 재생">
          <div class="cover ${s[3]}" role="img" aria-label="앨범 커버"></div>
          <div class="meta"><div class="title txt"><span class="title-text">${s[0]}</span>${s[4] ? '<span class="badge-19" aria-label="19세 이상">19</span>' : ''}</div>
            <div class="sub txt">${i === 0 ? eq(true) : ''}<span>${s[1]}</span></div></div>
          <span class="end num"><button class="ib sm hover-only" aria-label="플레이리스트에 담기" title="담기">${I.addList}</button><span style="width:30px;text-align:right">${s[2]}</span></span>
        </div>`).join('')}</div>`;
    } else {
      const targets = [['작업할 때', 'c3', '곡 36개', false], ['새벽 드라이브', 'c1', '이미 담긴 곡', true], ['비 오는 날', 'c6', '곡 18개', false], ['2026 여름', 'c2', '곡 42개', false]];
      body = `<div class="p-body">
        <div style="display:flex;align-items:center;gap:10px;margin:4px 4px 10px;padding:8px;border-radius:10px;background:var(--hover)">
          <div class="cover c1" style="width:40px;height:40px" role="img" aria-label="앨범 커버: 밤 산책"></div>
          <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:3px"><div class="cap txt">담을 곡</div><div class="title txt" style="font-size:13px"><span class="title-text">밤 산책 · 하늘정원</span></div></div>
        </div>
        <div style="display:flex;padding:0 4px 6px"><label class="field">${I.search}<input type="text" placeholder="플레이리스트 찾기" aria-label="플레이리스트 찾기"></label></div>
        <button class="row"><span class="tile" style="width:40px;height:40px;border-radius:4px">${I.newItem}</span><div class="meta"><div class="title txt">새 플레이리스트</div></div></button>
        ${targets.map((x, i) => `
        <button class="row${x[3] ? ' is-disabled' : ''}${i === hv ? ' is-hover' : ''}" data-act="lib-pick" ${x[3] ? 'disabled' : ''}>
          <div class="cover ${x[1]}" role="img" aria-label="플레이리스트 커버"></div>
          <div class="meta"><div class="title txt"><span class="title-text">${x[0]}</span></div><div class="sub txt"><span>${x[2]}</span></div></div>
          ${x[3] ? `<span class="end" style="color:var(--accent)">${I.check}</span>` : ''}
        </button>`).join('')}</div>`;
    }
    return `<div class="${panelRoot(o)}" role="region" aria-label="${heading}">
      <div class="p-head"><button class="ib sm" data-act="${view === 'tracks' ? 'lib-lists' : 'back'}" aria-label="${view === 'tracks' ? '플레이리스트 목록으로' : '카드로 돌아가기'}">${I.back}</button><h2 class="txt">${heading}</h2><span class="sp-icon" title="Spotify"></span></div>
      ${body}${view === 'add' ? '' : nowStrip()}</div>`;
  }

  /* ---------- 검색 패널 ---------- */
  function search(o = {}) {
    const state = o.state || 'results';
    const hv = o.hoverRow ?? -1;
    const q = state === 'empty' ? '여룸빔' : state === 'recent' ? '' : '여름';
    const results = [['여름밤의 꿈', '하늘정원', 'c1'], ['Summer Static', 'The Midnight Orchestra', 'c2', 1], ['여름 안에서 (Remastered)', '바다새', 'c4'], ['늦여름', '윤슬', 'c3'], ['여름비 내리던 골목에서 우리는 (Acoustic Ver.)', '소란한 정원', 'c6'], ['Late Summer Drive', 'Nora Vale', 'c7']];
    let body = '';
    if (state === 'results') {
      body = `<div class="p-body"><p class="sec-label">곡 · 결과 24개</p>${results.map((r, i) => `
        <div class="row${i === hv ? ' is-hover' : ''}">
          <div class="cover ${r[2]}" role="img" aria-label="앨범 커버"></div>
          <div class="meta"><div class="title txt" title="${r[0]}"><span class="title-text">${r[0]}</span>${r[3] ? '<span class="badge-19" aria-label="19세 이상">19</span>' : ''}</div><div class="sub txt"><span>${r[1]}</span></div></div>
          <span class="end"><button class="ib sm" aria-label="${r[0]} 재생" title="재생">${I.play}</button><button class="ib sm" data-act="nav" data-to="add" aria-label="${r[0]} 플레이리스트에 담기" title="담기">${I.addList}</button></span>
        </div>`).join('')}</div>`;
    } else if (state === 'loading') {
      body = `<div class="p-body" aria-label="검색 중"><p class="sec-label">찾는 중…</p>${[['62%', '38%'], ['74%', '46%'], ['55%', '30%'], ['68%', '42%'], ['60%', '36%']].map((w) => `
        <div class="row" style="cursor:default"><div class="sk" style="width:40px;height:40px"></div><div class="meta"><div class="sk" style="width:${w[0]};height:11px"></div><div class="sk" style="width:${w[1]};height:9px;margin-top:4px"></div></div></div>`).join('')}</div>`;
    } else if (state === 'empty') {
      body = `<div class="empty"><div class="tile">${I.emptySearch}</div><h3 class="txt">‘여룸빔’에 대한 결과가 없어요</h3><p class="txt">철자를 확인하거나<br>다른 단어로 찾아보세요.</p></div>`;
    } else {
      body = `<div class="p-body"><p class="sec-label">최근 검색</p>
        <div style="display:flex;flex-wrap:wrap;gap:6px;padding:2px 8px 8px"><button class="chip">하늘정원</button><button class="chip">여름</button><button class="chip">The Midnight Orchestra</button><button class="chip">비 오는 날</button></div>
        <p class="sec-label">최근 들은 곡</p>${[['밤 산책', '하늘정원', 'c1'], ['Glass Hours', 'Nora Vale', 'c6'], ['물결 소리', '윤슬', 'c3']].map((r) => `
        <div class="row"><div class="cover ${r[2]}" role="img" aria-label="앨범 커버"></div><div class="meta"><div class="title txt"><span class="title-text">${r[0]}</span></div><div class="sub txt"><span>${r[1]}</span></div></div><span class="end"><button class="ib sm" aria-label="${r[0]} 재생">${I.play}</button></span></div>`).join('')}</div>`;
    }
    return `<div class="${panelRoot(o)}" role="region" aria-label="검색">
      <div class="p-head"><button class="ib sm" data-act="back" aria-label="카드로 돌아가기">${I.back}</button>
        <label class="field${state === 'recent' ? ' is-focus' : ''}">${I.search}<input type="search" value="${q}" placeholder="곡, 가수 검색" aria-label="곡, 가수 검색">${q ? `<button class="ib xs" aria-label="검색어 지우기">${I.xSmall}</button>` : ''}</label>
        <span class="sp-icon" title="Spotify" style="margin-left:4px"></span></div>
      ${body}${state === 'empty' ? '' : ''}${nowStrip()}</div>`;
  }

  /* ---------- 설정 패널 ---------- */
  function settings(o = {}) {
    const skin = o.skin || 'vinyl', mode = o.mode || 'dark', shape = o.shape || 'tile';
    const seg = (name, list, cur, act) => `<div class="seg" role="radiogroup" aria-label="${name}">${list.map(([v, l]) => `<button class="${v === cur ? 'sel' : ''}" role="radio" aria-checked="${v === cur}" ${act ? `data-act="${act}" data-val="${v}"` : ''}>${l}</button>`).join('')}</div>`;
    return `<div class="${panelRoot(o)}" role="region" aria-label="설정">
      <div class="p-head"><button class="ib sm" data-act="back" aria-label="카드로 돌아가기">${I.back}</button><h2 class="txt">설정</h2><span class="cap num">곁눈 0.1.0</span></div>
      <div class="p-body" style="padding:4px 8px 8px">
        <p class="sec-label" style="margin-top:6px">화면</p>
        <div class="set-row" style="min-height:36px"><span class="lbl">스타일</span>${seg('스타일', [['vinyl', 'LP'], ['glass', '글래스'], ['mono', '미니멀']], skin, 'set-skin')}</div>
        <div class="set-row" style="min-height:36px"><span class="lbl">테마</span>${seg('테마', [['system', '시스템'], ['light', '라이트'], ['dark', '다크']], mode, 'set-mode')}</div>
        <div class="set-row" style="min-height:36px"><span class="lbl">초소형 모양</span>${seg('초소형 모양', [['tile', '커버 타일'], ['lp', 'LP']], shape, 'set-shape')}</div>
        <div class="set-row" style="min-height:36px"><span class="lbl">크기</span>${seg('크기', [['s', '작게'], ['m', '보통'], ['l', '크게']], 'm')}</div>
        <div class="set-row" style="min-height:40px"><span class="lbl">투명도</span><div style="display:flex;align-items:center;gap:12px;flex:1;justify-content:flex-end"><div class="range" role="slider" aria-label="배경 투명도" aria-valuemin="40" aria-valuemax="100" aria-valuenow="85" tabindex="0" style="max-width:128px"><i style="width:75%"></i><b style="left:75%"></b></div><span class="cap num" style="width:30px;text-align:right">85%</span></div></div>
        <div class="set-row" style="min-height:36px"><span class="lbl">항상 위에 표시</span><button class="switch on" role="switch" aria-checked="true" aria-label="항상 위에 표시"></button></div>
        <p class="sec-label">단축키 <span style="font-weight:450">· 다른 앱을 쓰는 중에도 작동</span></p>
        <div class="set-row" style="min-height:28px;font-size:12px"><span class="lbl">재생 / 일시정지</span><span class="kbd"><kbd>Ctrl</kbd><kbd>Alt</kbd><kbd>Space</kbd></span></div>
        <div class="set-row" style="min-height:28px;font-size:12px"><span class="lbl">다음·이전 · 접기/펼치기</span><span class="kbd"><kbd>Ctrl</kbd><kbd>Alt</kbd><kbd>→</kbd><kbd>←</kbd><kbd>M</kbd></span></div>
        <p class="sec-label">계정</p>
        <div class="set-row" style="min-height:48px"><div style="display:flex;align-items:center;gap:10px;min-width:0"><span class="avatar">하</span><div style="display:flex;flex-direction:column;gap:2px;min-width:0"><span class="txt" style="font-weight:650">하늘</span><span class="cap">Spotify 계정 연결됨</span></div></div><button class="btn ghost">로그아웃</button></div>
      </div></div>`;
  }

  /* ---------- 초소형 (커버 타일 72×72 / LP 64×64) ---------- */
  function mini(o = {}) {
    const shape = o.shape || 'tile', state = o.state || 'playing', cover = o.cover || 'c1';
    const m = { login: ['login', 'Spotify에 로그인해 주세요'], nodevice: ['device', 'Spotify 앱을 켜주세요'], offline: ['offline', '인터넷 연결이 끊겼어요'] }[state];
    const pct = m ? '0%' : '38%';
    const root = cls('mini', shape === 'tile' ? 'tile gp' : 'lp', base(o, cover), state === 'playing' ? 'is-playing' : 'is-paused', m && 'is-idle', o.dragging && 'is-dragging', o.enter && 'enter-' + o.enter);
    const status = m ? `<span class="mini-status" aria-hidden="true">${I[m[0]]}</span>` : '';
    const label = m ? m[1] + '. 누르면 작은 바 열기' : (o.title ? '지금 재생 중: ' + esc(o.title) + '. ' : '') + '누르면 작은 바, 끌면 이동';
    if (shape === 'tile') {
      return `<button class="${root}" data-mini aria-label="${label}" title="${m ? m[1] : '누르면 작은 바, 끌면 이동'}">${m ? status : `<span class="cover ${cover}" role="img" aria-label="앨범 커버"></span><span class="mini-prog" aria-hidden="true"><i style="width:${pct}"></i></span>`}</button>`;
    }
    return `<button class="${root}" data-mini aria-label="${label}" title="${m ? m[1] : '누르면 작은 바, 끌면 이동'}" style="background:conic-gradient(var(--accent) 0 ${pct}, var(--track) 0)"><span class="mini-disc" aria-hidden="true"></span><span class="mini-sheen" aria-hidden="true"></span>${status}</button>`;
  }

  /* 초소형에 마우스를 올렸을 때 양옆 패널 */
  function miniPanels(o) {
    const pl = PLAYLISTS[o.pl];
    const b = `gp mini-pan ${base(o, o.cover)}${o.flip ? ' flip-list' : ''}`;
    const left = `<div class="${b} left"><p class="cap" style="margin:6px 8px 6px">플레이리스트</p>${PLAYLISTS.map((p, i) => `
      <button class="mini-row${i === o.pl ? ' ctr' : ''}" data-act="mini-pl" data-i="${i}"><span class="cover ${p.cover}" role="img" aria-label="플레이리스트 커버"></span>
        <span class="in" style="animation-delay:${i * 35}ms"><span style="flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:13px;font-weight:600">${p.name}</span><span style="font-size:11px;color:var(--text-3)">${p.count}</span></span></button>`).join('')}</div>`;
    const right = `<div class="${b} right"><div class="mini-pan-head"><span style="flex:1;min-width:0;font-size:13px;font-weight:700;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${pl.name}</span><span class="cap">곡 ${pl.count}개</span><span class="sp-icon" title="Spotify"></span></div>
      <div class="mini-wheel" data-wheel>${pl.songs.map((s, i) => `
        <button class="mini-row${i === o.center ? ' ctr' : ''}" data-act="mini-song" data-i="${i}" aria-label="${esc(s[0])} 재생"><span class="cover ${s[3]}" role="img" aria-label="앨범 커버"></span>
          <span class="in" style="animation-delay:${Math.min(i, 7) * 30}ms"><span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px">
            <span style="display:flex;align-items:center;gap:5px;min-width:0;font-size:13px;font-weight:650"><span style="min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${esc(s[0])}</span>${s[4] ? '<span class="badge-19" aria-label="19세 이상">19</span>' : ''}</span>
            <span style="display:flex;align-items:center;gap:5px;min-width:0;font-size:11px;color:var(--text-3)">${o.playingId === o.pl + '-' + i ? '<span class="eq live" style="height:9px;width:11px"><i style="height:100%"></i><i style="height:100%"></i><i style="height:100%"></i></span>' : ''}<span style="overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${esc(s[1])}</span></span>
          </span><span class="num" style="font-size:11px;color:var(--text-3)">${s[2]}</span></span></button>`).join('')}</div></div>`;
    return left + right;
  }

  global.Gyeotnun = { I, PLAYLISTS, SAMPLE, song, fmt, toSec, miniBar, card, library, search, settings, mini, miniPanels };
})(window);
