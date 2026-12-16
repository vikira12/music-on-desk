/* 곁눈 — 전체 흐름 데모 (초소형 → 작은 바 → 큰 카드 → 패널)
   브라우저에서는 데스크 위에 창을 흉내 내어 보여 줍니다.
   Electron에서는 view 가 바뀔 때마다 창 크기를 바꾸면 됩니다 (README 참고). */
(function () {
  'use strict';
  const G = window.Gyeotnun;
  const stage = document.getElementById('stage');

  const st = {
    view: 'mini', enter: '', slide: '', open: false,
    shape: 'tile', skin: 'vinyl', mode: 'dark',
    x: Math.round(innerWidth / 2 - 36), y: Math.round(innerHeight / 2 - 60),
    pl: 0, plFlip: false, playing: [0, 2], center: 2,
    isPlaying: true, liked: false, toast: 'none', shuffle: true, repeat: 'all',
    libView: 'lists', libMoved: false, libBack: false
  };
  const W = () => stage.clientWidth, H = () => stage.clientHeight;
  const cur = () => G.PLAYLISTS[st.playing[0]].songs[st.playing[1]];
  const curSong = () => G.song(cur(), '1:05');
  const tile = () => st.shape === 'tile';
  const pw = () => (tile() ? 72 : 64);
  const atRight = () => st.x + 360 > W() - 8;
  let tHover, tMorph, tToast, raf, flipAB = false;

  /* ---------- 그리기 ---------- */
  function anchor() { return atRight() ? `right:${W() - st.x - pw()}px` : `left:${st.x}px`; }
  function render() {
    const s = curSong();
    const o = { skin: st.skin, mode: st.mode };
    const enter = st.enter, slide = st.slide;
    st.enter = ''; st.slide = '';
    let html = '';
    if (st.view === 'mini') {
      html = `<div class="mini-host" style="position:absolute;left:${st.x}px;top:${tile() ? st.y : st.y + 4}px;width:${pw()}px;height:${pw()}px">${G.mini({ ...o, shape: st.shape, state: st.isPlaying ? 'playing' : 'paused', cover: s.cover, title: s.title, enter })}</div>`;
    } else if (st.view === 'grow' || st.view === 'shrink') {
      const side = atRight() ? 'right' : 'left';
      const ghost = tile() ? `<span class="cover ${s.cover}" style="${side}:12px"></span>` : `<span class="mini-disc" style="${side}:3px"></span>`;
      html = `<div class="gp mini-morph skin-${st.skin} mode-${st.mode} track-${s.cover} ${st.view}-${st.shape}" style="${anchor()};top:${st.y}px">${ghost}</div>`;
    } else if (st.view === 'bar') {
      html = `<div style="position:absolute;${anchor()};top:${st.y}px">${G.miniBar({ ...o, song: s, state: st.isPlaying ? 'playing' : 'paused', liked: st.liked, toast: st.toast, slide, enter, flip: tile() && atRight(), coverAction: true })}</div>`;
    } else if (st.view === 'closed') {
      html = `<button class="reopen" data-act="reopen">작업 표시줄 아이콘 눌러 다시 열기</button>`;
    } else {
      const cx = Math.max(20, Math.min(W() - 340, st.x)), cy = Math.max(20, Math.min(H() - 500, st.y));
      let inner = '';
      if (st.view === 'card') inner = G.card({ ...o, song: s, state: st.isPlaying ? 'playing' : 'paused', liked: st.liked, toast: st.toast, slide, enter, shuffle: st.shuffle, repeat: st.repeat });
      if (st.view === 'library') inner = G.library({ ...o, view: st.libView, moved: st.libMoved, back: st.libBack });
      if (st.view === 'add') inner = G.library({ ...o, view: 'add' });
      if (st.view === 'search') inner = G.search({ ...o, state: 'results' });
      if (st.view === 'settings') inner = G.settings({ ...o, shape: st.shape });
      html = `<div style="position:absolute;left:${cx}px;top:${cy}px">${inner}</div>`;
      if (st.view === 'card' && slide) rollTotal(s.sec);
    }
    stage.innerHTML = html;
    if (st.view === 'mini' && st.open) openPanels(false);
  }

  function rollTotal(T) {
    cancelAnimationFrame(raf);
    const t0 = performance.now();
    const step = (now) => {
      const el = stage.querySelector('[data-total]'); if (!el) return;
      const f = Math.min(1, (now - t0) / 600);
      el.textContent = G.fmt(T * f * (2 - f));
      if (f < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }

  /* ---------- 초소형: 마우스 올림 패널 ---------- */
  function openPanels(animate = true) {
    const host = stage.querySelector('.mini-host'); if (!host) return;
    host.querySelectorAll('.mini-pan').forEach((n) => n.remove());
    host.insertAdjacentHTML('beforeend', G.miniPanels({ skin: st.skin, mode: st.mode, cover: curSong().cover, pl: st.pl, flip: st.plFlip, center: st.center, playingId: st.playing.join('-') }));
    const wheel = host.querySelector('[data-wheel]');
    wheel.scrollTop = st.center * 44;
    wheel.addEventListener('scroll', () => {
      const c = Math.round(wheel.scrollTop / 44);
      if (c === st.center) return;
      st.center = c;
      wheel.querySelectorAll('.mini-row').forEach((r, i) => r.classList.toggle('ctr', i === c));
    });
  }
  function closePanels() { stage.querySelectorAll('.mini-pan').forEach((n) => n.remove()); }
  stage.addEventListener('mouseover', (e) => {
    const host = e.target.closest('.mini-host'); if (!host) return;
    clearTimeout(tHover);
    if (!st.open && !dragging) tHover = setTimeout(() => { st.open = true; openPanels(); }, 150);
  });
  stage.addEventListener('mouseout', (e) => {
    const host = e.target.closest('.mini-host'); if (!host || host.contains(e.relatedTarget)) return;
    clearTimeout(tHover);
    tHover = setTimeout(() => { st.open = false; closePanels(); }, 300);
  });

  /* ---------- 초소형: 끌기 vs 누르기 ---------- */
  let dragging = false, moved = false;
  stage.addEventListener('mousedown', (e) => {
    const m = e.target.closest('[data-mini]'); if (!m || e.button !== 0) return;
    const sx = e.clientX, sy = e.clientY, ox = st.x, oy = st.y;
    moved = false;
    const host = m.closest('.mini-host');
    const mv = (ev) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 5) return;
      if (!moved) { moved = true; dragging = true; closePanels(); m.classList.add('is-dragging'); }
      st.x = Math.max(8, Math.min(W() - pw() - 8, ox + dx));
      st.y = Math.max(130, Math.min(H() - 140, oy + dy));
      host.style.left = st.x + 'px'; host.style.top = (tile() ? st.y : st.y + 4) + 'px';
    };
    const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); dragging = false; m.classList.remove('is-dragging'); };
    addEventListener('mousemove', mv); addEventListener('mouseup', up);
  });

  function morph(kind, next) {
    clearTimeout(tMorph); clearTimeout(tHover);
    st.open = false; st.view = kind; render();
    tMorph = setTimeout(() => {
      st.view = next;
      st.enter = next === 'bar' ? (tile() ? 'unfold-tile' : 'unfold') : (tile() ? '' : 'in');
      render();
    }, kind === 'grow' ? 420 : 240);
  }
  function flash(kind) { clearTimeout(tToast); st.toast = kind; render(); tToast = setTimeout(() => { st.toast = 'none'; render(); }, 2000); }
  function step(dir) {
    const list = G.PLAYLISTS[st.playing[0]].songs;
    const i = (st.playing[1] + dir + list.length) % list.length;
    st.playing = [st.playing[0], i];
    if (st.playing[0] === st.pl) st.center = i;
    flipAB = !flipAB;
    st.slide = (dir > 0 ? 'next-' : 'prev-') + (flipAB ? 'a' : 'b');
    st.liked = false; st.toast = 'none'; render();
  }

  /* ---------- 진행 바 위 마우스: 시간 미리보기 ---------- */
  stage.addEventListener('mousemove', (e) => {
    const bar = e.target.closest('[data-scrub]');
    stage.querySelectorAll('.is-scrub').forEach((n) => { if (n !== bar) clearScrub(n); });
    if (!bar) return;
    const r = bar.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const pct = (f * 100).toFixed(1) + '%';
    bar.classList.add('is-scrub');
    let s = bar.querySelector('s'), tip = bar.querySelector('.scrub-tip');
    if (!s) { s = document.createElement('s'); bar.appendChild(s); }
    if (!tip) { tip = document.createElement('span'); tip.className = 'scrub-tip'; bar.appendChild(tip); }
    s.style.width = pct; tip.style.left = pct; tip.textContent = G.fmt(f * Number(bar.dataset.scrub));
    const knob = bar.querySelector('b'); if (knob) knob.style.left = pct;
  });
  function clearScrub(n) { n.classList.remove('is-scrub'); n.querySelectorAll('s,.scrub-tip').forEach((x) => x.remove()); }

  /* ---------- 클릭 ---------- */
  stage.addEventListener('click', (e) => {
    const mini = e.target.closest('[data-mini]');
    if (mini) { if (moved) { moved = false; return; } morph('grow', 'bar'); return; }
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act;
    switch (a) {
      case 'toggle': st.isPlaying = !st.isPlaying; render(); break;
      case 'like': st.liked = !st.liked; st.liked ? flash('liked') : (st.toast = 'none', render()); break;
      case 'undo': st.liked = false; clearTimeout(tToast); st.toast = 'none'; render(); break;
      case 'next': step(1); break;
      case 'prev': step(-1); break;
      case 'cover': if (st.view === 'bar') morph('shrink', 'mini'); break;
      case 'expand': st.view = 'card'; st.enter = 'expand'; st.toast = 'none'; render(); break;
      case 'collapse': st.view = 'bar'; st.enter = 'collapse'; st.toast = 'none'; render(); break;
      case 'close': st.view = 'closed'; render(); break;
      case 'reopen': st.view = 'mini'; render(); break;
      case 'shuffle': st.shuffle = !st.shuffle; render(); break;
      case 'repeat': st.repeat = { off: 'all', all: 'one', one: 'off' }[st.repeat]; render(); break;
      case 'nav': st.view = b.dataset.to; st.libView = 'lists'; st.libMoved = false; st.libBack = false; st.toast = 'none'; render(); break;
      case 'back': st.view = 'card'; st.enter = 'back'; render(); break;
      case 'lib-open': st.libView = 'tracks'; st.libMoved = true; render(); break;
      case 'lib-lists': st.libView = 'lists'; st.libBack = true; render(); break;
      case 'lib-pick': st.view = 'card'; st.enter = 'back'; flash('added'); break;
      case 'set-skin': st.skin = b.dataset.val; render(); break;
      case 'set-mode': if (b.dataset.val !== 'system') { st.mode = b.dataset.val; document.body.dataset.mode = st.mode; render(); } break;
      case 'set-shape': st.shape = b.dataset.val; render(); break;
      case 'mini-pl': st.pl = Number(b.dataset.i); st.plFlip = !st.plFlip; st.center = 0; openPanels(); break;
      case 'mini-song': {
        const i = Number(b.dataset.i);
        st.playing = [st.pl, i]; st.center = i; st.isPlaying = true; st.liked = false;
        const host = stage.querySelector('.mini-host');
        host.querySelector('[data-mini]').outerHTML = G.mini({ skin: st.skin, mode: st.mode, shape: st.shape, state: 'playing', cover: curSong().cover, title: curSong().title });
        host.querySelectorAll('.mini-pan').forEach((p) => p.className = p.className.replace(/track-\S+/, 'track-' + curSong().cover));
        openPanels(false);
        break;
      }
    }
  });

  /* 데모 화면 위 컨트롤 (모양 전환) */
  document.querySelectorAll('[data-shape]').forEach((btn) => btn.addEventListener('click', () => {
    st.shape = btn.dataset.shape;
    document.querySelectorAll('[data-shape]').forEach((x) => x.classList.toggle('on', x === btn));
    render();
  }));
  addEventListener('resize', () => { st.x = Math.min(st.x, W() - 80); st.y = Math.min(st.y, H() - 140); render(); });
  render();
})();
