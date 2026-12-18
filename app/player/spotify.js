// Spotify Web API로 공식 앱을 조종하는 플레이어. mock.js와 같은 메서드와 'state' 이벤트를 제공한다.
const { EventEmitter } = require('node:events');
const crypto = require('node:crypto');
const http = require('node:http');

const API = 'https://api.spotify.com/v1', ACCOUNTS = 'https://accounts.spotify.com';
const SCOPES = ['user-read-playback-state', 'user-modify-playback-state', 'user-read-recently-played', 'user-library-read', 'user-library-modify',
  'playlist-read-private', 'playlist-read-collaborative', 'playlist-modify-private', 'playlist-modify-public'].join(' ');
const LIKED = 'liked', MAX_TRACKS = 500, VIEW_MAX = 2000; // MAX_TRACKS: 담겨 있는지 확인하는 한도, VIEW_MAX: 목록을 보여 줄 때 읽는 한도
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// message가 '!'로 시작하면 화면에 그대로 보여준다
class ApiError extends Error { constructor(status, message, reason) { super(message); this.status = status; this.reason = reason; } }

const image = (list, want) => { const s = (list || []).slice().sort((a, b) => (a.width || 999) - (b.width || 999)); return (s.find((i) => (i.width || 999) >= want) || s.at(-1))?.url || null; };
const wrapSlice = (a, from, n) => Array.from({ length: Math.min(n, a.length) }, (_, k) => a[(from + k) % a.length]); // from부터 n개, 끝에 닿으면 처음으로 돌아간다
function toTrack(t) {
  if (!t?.uri || !t.name) return null;
  const imgs = t.album?.images || t.images || t.show?.images;
  return { id: t.uri, title: t.name, artist: (t.artists || []).map((a) => a.name).join(', ') || t.show?.name || '', durationMs: t.duration_ms || 1, cover: image(imgs, 300), explicit: !!t.explicit };
}

class SpotifyPlayer extends EventEmitter {
  // deps: clientId, store{load,save,clear}, open(url), colors(url) → [c1, c2] | null, fetch, mpris(리눅스, 없으면 null)
  constructor(deps) {
    super();
    Object.assign(this, { fetch: globalThis.fetch, colors: async () => null, mpris: null, smartWait: 2500, ...deps });
    this.demo = false;
    this.visible = true;
    this.cache = new Map();
    this.known = new Map(); // 본 적 있는 곡
    this.snaps = new Map(); // 플레이리스트 버전
    this.deleted = new Map();
    this.past = []; // 이전 곡으로 돌아갈 때 바로 보여 줄, 지나온 곡
    this.tokens = this.store.load();
    this.user = null;
    this.s = { status: this.tokens ? 'loading' : 'login', playing: false, progressMs: 0, at: Date.now(), shuffle: false, smart: false, repeat: 'off', volume: 50, muted: false, track: null, liked: false, listId: null };
  }
  start() {
    if (this.mpris) { this.mpris.on('change', () => this.fromMpris()); this.mpris.start(); }
    if (this.tokens) this.poll();
  }
  stop() { clearTimeout(this.timer); clearTimeout(this.ctxTimer); this.mpris?.stop(); this.server?.close(); }

  // ---- 상태 ----
  position() { const s = this.s; return s.track ? Math.min(s.track.durationMs, s.progressMs + (s.playing ? Date.now() - s.at : 0)) : 0; }
  state() {
    const { listId, ...s } = this.s;
    return { ...s, demo: false, user: this.user, nextCover: this.queued?.for === s.track?.id ? this.known.get(this.queued?.ids[0])?.cover : null, progressMs: this.position(), at: Date.now(), context: { listId } };
  }
  set(patch) {
    Object.assign(this.s, { progressMs: this.position(), at: Date.now() }, patch);
    this.emit('state', this.state());
  }

  // ---- 로그인 (PKCE, 비밀 키 없음) ----
  async login() {
    this.server?.close();
    const verifier = crypto.randomBytes(48).toString('base64url'), state = crypto.randomBytes(16).toString('hex');
    const server = this.server = http.createServer();
    const listen = (port) => new Promise((ok, no) => { server.once('error', no); server.listen(port, '127.0.0.1', () => { server.off('error', no); ok(); }); });
    await listen(8888).catch(() => listen(0)); // PKCE의 127.0.0.1 주소는 포트가 달라도 된다
    const redirect = `http://127.0.0.1:${server.address().port}/callback`;
    const timer = setTimeout(() => server.close(), 300000);
    server.on('close', () => clearTimeout(timer));
    server.on('request', async (req, res) => {
      const url = new URL(req.url, redirect);
      const page = (code, text) => { res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close' }); res.end(`<!doctype html><meta charset="utf-8"><title>music on desk</title><body style="font:18px system-ui;display:grid;place-items:center;height:90vh;background:#17120F;color:#F5EDE2"><p>${text}</p>`); };
      if (url.pathname !== '/callback' || url.searchParams.get('state') !== state) return page(404, '잘못된 요청이에요.');
      const code = url.searchParams.get('code');
      if (!code) { page(200, '로그인을 취소했어요. 이 창을 닫아도 돼요.'); return server.close(); }
      try {
        await this.token({ grant_type: 'authorization_code', code, redirect_uri: redirect, code_verifier: verifier });
        page(200, '연결했어요! 이 창을 닫고 music on desk를 확인하세요.');
        this.set({ status: 'loading' });
        this.poll();
      } catch (e) { console.error('로그인', e.message); page(500, '연결하지 못했어요. music on desk에서 다시 로그인해 주세요.'); }
      server.close();
    });
    this.open(`${ACCOUNTS}/authorize?` + new URLSearchParams({ client_id: this.clientId, response_type: 'code', redirect_uri: redirect, state, scope: SCOPES, code_challenge_method: 'S256', code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url') }));
  }
  logout() {
    clearTimeout(this.timer);
    this.tokens = null; this.user = null; this.cache.clear(); this.store.clear();
    this.set({ status: 'login', playing: false, track: null });
  }
  async token(params) {
    const r = await this.fetch(`${ACCOUNTS}/api/token`, { method: 'POST', signal: AbortSignal.timeout(15000), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ ...params, client_id: this.clientId }).toString() });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new ApiError(r.status, d.error_description || d.error || '토큰 오류', d.error);
    this.tokens = { access: d.access_token, refresh: d.refresh_token || this.tokens?.refresh, expires: Date.now() + d.expires_in * 1000 };
    this.store.save(this.tokens);
  }
  async access() {
    if (!this.tokens) throw new ApiError(401, '!먼저 Spotify에 로그인해 주세요');
    if (Date.now() > this.tokens.expires - 60000) {
      // 갱신 토큰은 한 번 쓰면 바뀔 수 있으므로 동시에 두 번 요청하지 않는다
      this.refreshing ||= this.token({ grant_type: 'refresh_token', refresh_token: this.tokens.refresh }).finally(() => { this.refreshing = null; });
      try { await this.refreshing; } catch (e) {
        if (e.reason !== 'invalid_grant') throw e;
        // 거절당했어도 저장소에 더 새로운 갱신 토큰이 있으면 그것으로 한 번 더 해 본다
        const disk = this.store.load?.();
        if (disk?.refresh && disk.refresh !== this.tokens.refresh) { this.tokens = { ...disk, expires: 0 }; return this.access(); }
        console.error('로그아웃: 갱신 토큰을 Spotify가 거절했어요 —', e.message);
        this.logout(); throw new ApiError(401, '!로그인이 만료됐어요. 다시 로그인해 주세요');
      }
    }
    return this.tokens.access;
  }
  async api(method, path, body, tries = 0) {
    const token = await this.access();
    if (Date.now() < (this.blockedUntil || 0)) throw new ApiError(429, '!Spotify 요청이 많아 잠시 쉬는 중이에요');
    // 조회는 잠깐 끊기거나 Spotify가 502 등을 주면 한 번 더 해 본다 (명령은 두 번 실행될 수 있어 다시 보내지 않는다)
    const again = !tries && method === 'GET';
    const r = await this.fetch(path.startsWith('http') ? path : API + path, {
      method, signal: AbortSignal.timeout(15000),
      headers: { Authorization: `Bearer ${token}`, 'Accept-Language': 'ko-KR,ko;q=0.9', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined
    }).catch((e) => { if (!again || e.name === 'TimeoutError') throw e; return null; });
    if (!r || (r.status >= 500 && again)) { await wait(500); return this.api(method, path, body, 1); }
    const text = await r.text();
    let d = null; try { d = text ? JSON.parse(text) : null; } catch { /* 재생 명령은 JSON이 아닌 본문을 주기도 한다 */ }
    if (r.ok) return r.status === 204 ? null : d;
    const reason = d?.error?.reason || d?.reason;
    if (r.status === 401 && !tries && this.tokens) { this.tokens.expires = 0; return this.api(method, path, body, 1); }
    if (r.status === 429) {
      const sec = Number(r.headers.get('retry-after')) || 5;
      if (reason !== 'QUOTA_EXCEEDED' && sec <= 20 && tries < 3) { await wait(sec * 1000); return this.api(method, path, body, tries + 1); }
      this.blockedUntil = Date.now() + Math.max(sec, reason === 'QUOTA_EXCEEDED' ? 300 : 0) * 1000;
      throw new ApiError(429, reason === 'QUOTA_EXCEEDED' ? '!Spotify 사용 한도에 닿았어요. 나중에 다시 해 주세요' : '!Spotify 요청이 많아 잠시 쉬는 중이에요', reason);
    }
    if (r.status === 403 && /premium/i.test(`${reason} ${d?.error?.message}`)) throw new ApiError(403, '!이 기능은 Spotify Premium이 필요해요', reason);
    if (r.status >= 500) throw new ApiError(r.status, '!Spotify가 잠시 응답하지 않아요. 조금 뒤 다시 눌러 주세요', reason);
    throw new ApiError(r.status, d?.error?.message || `HTTP ${r.status}`, reason);
  }

  // ---- 재생 상태 확인 ----
  // local: 데스크톱 앱(MPRIS)에서 읽는다. 그 앱이 재생 중이면 Web API로 확인하지 않는다
  poll(delay = 0, local = false) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { if (!this.resting()) local || this.live() ? this.fromMpris(true) : this.refresh(); }, delay);
  }
  // 화면 잠금·절전 중에는 확인하지 않고, 풀리면 한 번 바로 확인한 뒤 이어 간다
  sleep(on) {
    if (!!this.asleep === !!on) return;
    this.asleep = !!on;
    if (this.resting()) { clearTimeout(this.timer); clearTimeout(this.ctxTimer); } else if (!on && this.tokens) this.poll();
  }
  // 100곡씩 이어 붙이며 트는 긴 목록은 확인을 멈추면 음악이 끊기므로 잠금 중에도 계속 확인한다
  resting() { return !!this.asleep && !(this.chain?.ids.length > 100); }
  live() { return !!(this.tokens && this.user && this.mp?.playing); }
  // MPRIS 상태를 Web API 응답과 같은 모양으로 바꿔 apply에 넘긴다. 멈춘 동안에는 다른 기기에서 틀 수 있으므로 원래대로 Web API로 확인한다
  async fromMpris(timed) {
    const acts = this.acts, was = this.live(), st = await this.mpris?.read();
    this.mp = st;
    if (this.resting()) return; // 풀리면 다시 읽는다
    if (!this.tokens || !this.user) { if (timed && this.tokens) this.poll(500); return; }
    if (acts !== this.acts) return; // 읽는 사이 조작했으면 옛 상태일 수 있어 버린다(조작한 뒤 다시 읽는다)
    if (st && (st.playing || was)) {
      this.seq = (this.seq || 0) + 1; // 이미 보낸 Web API 확인의 (더 늦은) 결과는 버린다
      const fresh = st.track.id !== this.s.track?.id || this.guessed === st.track.id || this.later;
      await this.apply({ track: { ...(this.known.get(st.track.id) || this.know(st.track)) }, is_playing: st.playing, progress_ms: st.positionMs, shuffle_state: st.shuffle, repeat_state: { all: 'context', one: 'track' }[st.repeat] || 'off', context: this.ctx, ...(st.volume == null ? {} : { device: { volume_percent: st.volume } }) });
      if (fresh && st.playing && !this.later && this.s.track?.id === st.track.id && !(await this.inList(st.track.id))) { clearTimeout(this.ctxTimer); this.ctxTimer = setTimeout(() => this.fetchContext(), 1500); }
    }
    // 신호를 놓쳐도(한 곡 반복 등) 곡이 끝날 즈음과 가끔 데스크톱 앱에서 다시 읽는다. Web API 요청은 아니다
    if (this.live()) this.poll(this.skipping ? 250 : Math.min(this.visible ? 15000 : 60000, Math.max(800, this.s.track.durationMs - this.position() + 600)), true);
    else if (timed) this.poll(this.nextDelay() || 10000);
    else if (was) this.poll(st ? this.nextDelay() || 10000 : 500); // 멈췄거나 앱이 꺼졌으면 Web API 확인으로 돌아간다
  }
  // 듣던 목록(받아 둔 곡 목록)에 있는 곡으로 넘어갔으면 목록이 그대로이므로 다시 묻지 않는다
  async inList(id) {
    if (this.chain) return this.chainAt(this.known.get(id) || { id }) >= 0;
    const l = this.s.listId, tracks = l && await this.ready(this.cache.get('t:' + l)?.value);
    return !!tracks?.some((t) => t.id === id);
  }
  // MPRIS는 어느 목록을 트는지 알려 주지 않으므로 곡이 바뀔 때만 한 번 Web API로 확인한다
  async fetchContext(tries = 0) {
    const id = this.s.track?.id;
    if (!this.live() || this.resting()) return;
    const p = await this.api('GET', '/me/player?additional_types=track,episode').catch(() => null);
    if (!this.live() || this.s.track?.id !== id) return;
    if (p?.item?.uri === id) { await this.apply(p); return this.fromMpris(); } // 진행 위치는 데스크톱 앱 값이 더 정확하다
    if (tries < 2) this.ctxTimer = setTimeout(() => this.fetchContext(tries + 1), 2000); // Spotify가 아직 옛 곡을 알려 주면 잠시 뒤 다시
  }
  nextDelay() {
    const s = this.s;
    if (s.status === 'login') return null;
    if (this.blockedUntil > Date.now()) return this.blockedUntil - Date.now() + 500;
    if (this.skipping && s.status === 'ready') return 250; // 곡을 넘긴 직후엔 새 곡이 올 때까지 짧게 다시 확인한다
    if (s.status !== 'ready') return 10000;
    if (!s.playing) return this.visible ? 10000 : 60000;
    return Math.min(this.visible ? 5000 : 30000, Math.max(800, s.track.durationMs - this.position() + 600)); // 곡이 끝나면 바로 확인
  }
  async refresh() {
    const seq = this.seq = (this.seq || 0) + 1;
    try {
      if (!this.user) { const me = await this.api('GET', '/me'); this.user = { id: me.id, name: me.display_name || me.id }; }
      const p = await this.api('GET', '/me/player?additional_types=track,episode');
      if (seq !== this.seq || !this.tokens) return; // 그 사이 다른 조작이 있었으면 버린다
      if (p?.item) await this.apply(p);
      else if (!(this.skipping && Date.now() < this.skipping.until)) { this.skipping = null; await this.idle(); } // 방금 튼 곡이 아직 안 잡혔을 뿐이면 멈춘 것으로 보지 않는다
    } catch (e) {
      if (!this.tokens) return;
      console.error('상태 확인', e.status || '', e.message);
      if (seq === this.seq && !(e.status === 429 && this.s.track)) this.set({ status: e.status ? 'error' : 'offline' });
    }
    if (seq === this.seq) { const d = this.nextDelay(); if (d) this.poll(d); }
  }
  async apply(p) {
    const seen = this.known.get(p.track?.id || p.item.uri)?.colors, track = p.track || this.know(toTrack(p.item)), old = this.s.track, same = old?.id === track.id;
    if (this.skipping) { // 곡을 넘긴 직후 아직 옛 곡이 오면 건너뛰고 곧 다시 확인한다
      if (this.skipping.from.has(track.id) && Date.now() < this.skipping.until) return;
      this.skipping = null;
    }
    if (!same && old && !this.wentBack) this.past = [...this.past, old].slice(-20);
    this.wentBack = false;
    if (!p.track) this.ctx = p.context || null; // MPRIS로 받은 상태(p.track)에는 목록 정보가 없어 마지막으로 안 것을 쓴다
    // 창을 숨긴 채 데스크톱 앱으로 들을 때는 색·좋아요·다음 곡 확인을 미뤘다가 다시 보일 때 한 번에 받는다
    const quiet = !this.visible && !!this.mp?.playing;
    const fresh = !same || this.guessed === track.id || (this.later && !quiet); // 넘기면서 미리 바꿔 둔 곡은 색과 좋아요를 아직 모른다
    this.later = quiet && (fresh || !!this.later);
    this.guessed = null;
    if (!fresh) track.colors = old.colors;
    // 곡만 따로 튼 동안에는 Spotify가 목록을 알려 주지 않는다(context 없음). 목록이 오거나 목록 밖 곡이 세 곡 이어지면 다른 데서 새로 튼 것이므로 이어 붙이지 않는다
    // 대기열에 넣은 곡이나 Spotify가 다른 판으로 바꿔 튼 곡이 한두 곡 끼는 것만으로는 그만두지 않는다
    const linked = p.item?.linked_from, from = linked && (linked.uri || `spotify:track:${linked.id}`);
    if (from && from !== track.id) track.linkedFrom = from; // MPRIS로 같은 곡을 다시 받아도 알 수 있게 곡 정보에 남긴다
    const c = this.chain, at = this.chainAt(track);
    if (c && Date.now() > c.until) {
      if (at >= 0) c.out = 0; else if (c.last !== track.id) c.out = (c.out || 0) + 1;
      c.last = track.id;
      if (p.context?.uri || c.out >= 3) this.chain = null;
    }
    const listId = this.chain && (at >= 0 || Date.now() <= c.until) ? this.chain.listId : p.context?.uri?.match(/^spotify:playlist:(\w+)$/)?.[1] || (/:collection$/.test(p.context?.uri || '') ? LIKED : null);
    const vol = p.device?.volume_percent;
    Object.assign(this.s, { progressMs: p.progress_ms || 0, at: Date.now() });
    if (fresh && !same) this.s.liked = !!track.liked;
    if (fresh && !quiet) { // 새 곡은 색·좋아요를 기다리지 않고 먼저 보여 주고, 받으면 채운다
      const likeNo = this.likeNo, k = this.known.get(track.id), sure = k?.checked > Date.now() - 600000; // 다음 곡으로 미리 확인해 둔 좋아요는 다시 묻지 않는다
      Promise.all([seen || this.colors(track.cover).catch(() => null), sure ? k.liked : this.isLiked(track.id).catch(() => false)]).then(([colors, liked]) => {
        const own = colors || seen || null, known = this.known.get(track.id);
        if (known) { known.colors = own; if (likeNo === this.likeNo) known.liked = liked; }
        if (this.s.track?.id !== track.id) return; // 그 사이 다른 곡으로 바뀌었으면 화면은 건드리지 않는다
        this.set({ track: { ...this.s.track, colors: own }, ...(likeNo === this.likeNo ? { liked } : {}) }); // 그 사이 하트를 눌렀으면 누른 대로 둔다
      });
    }
    this.set({
      status: 'ready', track: fresh ? { ...track, colors: seen || old?.colors || null } : track, playing: p.is_playing, listId, shuffle: !!p.shuffle_state, smart: !!p.shuffle_state && (p.track ? this.s.smart : !!p.smart_shuffle), repeat: { context: 'all', track: 'one' }[p.repeat_state] || 'off',
      ...(vol == null ? {} : vol === 0 && this.s.muted ? {} : { volume: vol, muted: false }),
      ...(Date.now() < this.pin?.until ? this.pin.keep : {}) // 방금 누른 것은 Spotify가 아직 옛 상태를 알려 줘도 되돌리지 않는다
    });
    if (this.chain && p.is_playing && !p.shuffle_state) this.extendChain(track, p.progress_ms || 0).catch((e) => console.error('다음 곡 이어 붙이기', e.message));
    if (!quiet && (fresh || this.queued?.for !== track.id)) this.upNext().then(() => this.warmNext()).catch(() => {}); // 곡이 바뀔 때마다 다음 곡을 미리 받아 둔다
  }
  // 다음 곡의 색과 좋아요까지 미리 알아 두면 넘기는 순간 한 번에 바뀐다
  async warmNext() {
    const id = this.queued?.ids[0], t = this.known.get(id);
    if (!t || this.queued.for !== this.s.track?.id) return;
    this.set({}); // 화면이 다음 커버를 미리 받게 한다
    const sure = t.checked > Date.now() - 600000;
    const [colors, liked] = await Promise.all([t.colors || this.colors(t.cover).catch(() => null), sure ? t.liked : this.isLiked(id).catch(() => null)]);
    const k = this.known.get(id); if (k) { k.colors ||= colors; if (!sure && liked != null) Object.assign(k, { liked, checked: Date.now() }); }
  }
  // 재생 중인 곳이 없을 때: 켜진 앱이 있으면 마지막 곡을 멈춘 상태로 보여준다
  async idle() {
    const { devices } = await this.api('GET', '/me/player/devices');
    if (!devices.length) return this.set({ status: 'nodevice', playing: false });
    if (!this.s.track) {
      const [t] = await this.recent();
      if (!t) return this.set({ status: 'nodevice', playing: false });
      t.colors = await this.colors(t.cover).catch(() => null);
      this.set({ status: 'ready', playing: false, track: t, progressMs: 0, liked: await this.isLiked(t.id).catch(() => false) });
    } else this.set({ status: 'ready', playing: false });
  }
  // 이미 받아 둔 값만 돌려준다. 아직 받는 중이거나 실패했으면 null
  async ready(p) { try { return await Promise.race([p, Promise.resolve(null)]); } catch { return null; } }
  async isLiked(id) { return /^spotify:(track|episode):/.test(id) ? !!(await this.api('GET', `/me/library/contains?uris=${encodeURIComponent(id)}`))?.[0] : false; }

  // ---- 조작 ----
  // 화면을 먼저 바꾸고 명령을 보낸다. 활성 기기가 없으면 켜져 있는 앱(PC 우선)에 보낸다
  // bus: 데스크톱 앱이 같은 곡을 틀고 있으면 Web API 대신 MPRIS로 보낼 명령 [메서드, ...인자]
  async control(method, path, body, patch, bus) {
    const local = !!(bus && this.mpris && this.mp && this.mp.track.id === this.s.track?.id);
    this.seq = (this.seq || 0) + 1; this.acts = (this.acts || 0) + 1;
    if (patch) this.set(patch);
    const keep = !local && patch && Object.fromEntries(Object.entries(patch).filter(([k]) => ['playing', 'shuffle', 'smart', 'repeat'].includes(k)));
    if (keep) this.pin = { keep, until: Date.now() + 2500 };
    try {
      if (local) { try { return await this.mpris.call(...bus); } catch (e) { console.error('MPRIS', e.message); } } // 실패하면 Web API로 보낸다
      await this.api(method, path, body).catch(async (e) => {
        // 403 Restriction violated: 막 켜졌거나 쉬고 있는 기기는 명령을 거절하기도 한다. 기기를 깨운 뒤 한 번 더 보낸다
        const stuck = e.status === 403 && /restrict/i.test(e.message);
        if (e.status !== 404 && !stuck) throw e;
        const { devices } = await this.api('GET', '/me/player/devices');
        const d = (stuck && devices.find((x) => x.is_active)) || devices.find((x) => x.type === 'Computer') || devices[0];
        if (!d) { this.set({ status: 'nodevice', playing: false }); throw new ApiError(404, '!Spotify 앱을 켜주세요'); }
        if (stuck) await this.api('PUT', '/me/player', { device_ids: [d.id], play: false }).catch(() => {});
        else if (path === '/me/player/play' && !body && this.s.track) body = { uris: [this.s.track.id], position_ms: Math.round(this.position()) };
        await this.api(method, `${path}${path.includes('?') ? '&' : '?'}device_id=${d.id}`, body).catch((e2) => {
          if (!(e2.status === 403 && /restrict/i.test(e2.message))) throw e2;
          if (!body && /\/(play|pause)$/.test(path)) return; // 이미 그 상태라 거절한 것일 수 있다. 곧 다시 확인해 화면을 맞춘다
          throw Object.assign(new ApiError(403, '!지금은 Spotify가 그 곡을 바로 틀지 못해요. Spotify 앱에서 한 번 재생한 뒤 다시 눌러 보세요', e2.reason), { restricted: true });
        });
      });
    } catch (e) {
      this.pin = null;
      // 다음에 원인을 찾을 수 있게 명령의 모양만 남긴다 (토큰·곡 id·기기 id는 남기지 않는다)
      const shape = body ? Object.entries(body).map(([k, v]) => (Array.isArray(v) ? `${k}×${v.length}` : k === 'context_uri' ? `${k}(${String(v).split(':')[1]})` : k)).join(',') : '-';
      console.error('재생 명령 실패', method, path.split('?')[0], shape, e.status || '', e.reason || '', e.message);
      throw e;
    } finally { this.poll(/\/(next|previous)$/.test(path) || (body && this.skipping?.play) ? 150 : 500, local); }
  }
  toggle() { const on = !this.s.playing; return this.control('PUT', `/me/player/${on ? 'play' : 'pause'}`, null, { playing: on }, [on ? 'Play' : 'Pause']); }
  next() { return this.skip(1, '/me/player/next', 'Next'); }
  prev() { return this.position() > 3000 ? this.seek(0) : this.skip(-1, '/me/player/previous', 'Previous'); }
  // 다음·이전 곡을 미리 알 수 있으면(셔플·한 곡 반복이 아닐 때) 응답을 기다리지 않고 화면부터 바꾼다. 실제 상태가 오면 그걸로 바로잡는다
  async skip(step, path, bus) {
    const cur = this.s.track, ctx = this.s.listId;
    let guess = null;
    // Spotify가 알려 준 대기열이 가장 정확하다 (앨범·셔플·직접 넣은 곡 모두). 없으면 목록 순서로 짐작한다
    const q = this.queued?.for === cur?.id ? this.queued.ids : null;
    if (step === 1 && cur && this.s.repeat !== 'one' && q?.[0] !== cur.id) guess = this.known.get(q?.[0]) || null;
    if (!guess && cur && !this.s.shuffle && this.s.repeat !== 'one') {
      const list = this.chain ? this.chain.ids.map((id) => this.known.get(id)) : ctx ? await this.ready(this.cache.get('t:' + ctx)?.value) : null; // 목록을 아직 받는 중이면 기다리지 않고 바로 보낸다
      const at = list ? list.findIndex((t) => t?.id === cur.id) : -1;
      const to = at + step, inside = to >= 0 && to < list?.length;
      if (at >= 0 && list.length > 1 && (inside || this.s.repeat === 'all')) guess = list[(to + list.length) % list.length]; // 목록 끝에서는 반복일 때만 처음으로 돌아간다
    }
    if (!guess && step === -1 && this.s.repeat !== 'one') guess = this.past.at(-1) || null;
    if (guess?.id === cur?.id) guess = null;
    if (step === 1 && guess) this.past = [...this.past, cur].slice(-20);
    if (step === -1) { this.past = this.past.slice(0, -1); this.wentBack = !guess; }
    this.queued = guess && q ? { for: guess.id, ids: step === 1 ? q.slice(1) : [cur.id, ...q] } : null; // 연달아 눌러도 계속 바로 바뀐다
    if (guess) { this.skipping = { from: this.olds(guess.id), until: Date.now() + 2500 }; this.guessed = guess.id; } // 그 사이 옛 곡이 담긴 상태가 와도 화면을 되돌리지 않는다
    const patch = guess ? { track: { ...guess, colors: guess.colors || this.known.get(guess.id)?.colors || cur.colors }, progressMs: 0, playing: true, liked: ctx === LIKED || !!this.known.get(guess.id)?.liked } : undefined;
    try { await this.control('POST', path, undefined, patch, [bus]); } catch (e) { this.skipping = null; throw e; }
  }
  // 화면을 먼저 바꾼 뒤 잠시 무시할 옛 곡들. 연달아 누르면 앞서 누른 곡도 옛 곡이다
  olds(to) { const s = new Set(this.skipping?.from).add(this.s.track?.id); s.delete(to); return s; }
  // 고른 곡을 화면에 먼저 보여 주고 튼다(send). 실패하면 듣던 곡으로 되돌린다
  async playNow(to, listId, posMs, send) {
    const { track, playing, liked, listId: oldList } = this.s, before = { track, playing, liked, listId: oldList, progressMs: this.position() };
    const no = this.playNo = (this.playNo || 0) + 1, moved = !!to && to.id !== track?.id;
    const from = to && this.olds(to.id), mine = from?.size ? { from, until: Date.now() + 15000, play: true } : null; // 같은 곡을 두 번 눌러도 옛 곡은 계속 무시한다
    this.skipping = mine; this.chain = null; this.queued = null; this.nextReq = null; this.past = [];
    if (to) {
      clearTimeout(this.timer); this.seq = (this.seq || 0) + 1; this.acts = (this.acts || 0) + 1; // 명령을 보낼 때까지는 옛 상태를 확인하지 않는다
      if (moved) this.guessed = to.id;
      this.set({ progressMs: Number.isFinite(posMs) ? Math.max(0, Math.round(posMs)) : 0, playing: true, listId, ...(moved ? { track: { ...to, colors: to.colors || this.known.get(to.id)?.colors || track?.colors }, liked: listId === LIKED || !!this.known.get(to.id)?.liked } : {}) });
    }
    try {
      await send(() => no === this.playNo);
      if (mine) mine.until = Date.now() + 2500;
    } catch (e) {
      if (mine && this.skipping === mine) { this.skipping = null; this.guessed = track?.id; this.set({ ...before, playing: before.playing && this.s.status === 'ready' }); }
      if (no === this.playNo) this.poll(500);
      throw e;
    }
  }
  seek(ms) { const v = Math.max(0, Math.round(ms)); return this.control('PUT', `/me/player/seek?position_ms=${v}`, null, { progressMs: v }, ['SetPosition', this.s.track?.id, v]); }
  // 스마트 셔플(Spotify 앱에서만 켜고 끈다)은 재생 상태의 smart_shuffle로 알 수 있을 뿐, 바꾸는 명령이 없다
  async shuffle(on) {
    const smart = this.s.smart && !on;
    this.queued = null; this.nextReq = null;
    await this.control('PUT', `/me/player/shuffle?state=${!!on}`, null, { shuffle: !!on, smart: false });
    if (!smart) return;
    // 스마트 셔플 중에는 끄기 명령이 듣지 않을 수 있다. 잠시 뒤에도 그대로면 버튼을 되돌리고 알려 준다
    const acts = this.acts; await wait(this.smartWait);
    const p = acts === this.acts ? await this.api('GET', '/me/player?additional_types=track,episode').catch(() => null) : null;
    if (acts !== this.acts || !(p?.shuffle_state && p.smart_shuffle)) return;
    this.pin = null; this.set({ shuffle: true, smart: true });
    throw new ApiError(409, '!스마트 셔플은 Spotify 앱에서 꺼 주세요');
  }
  repeat(mode) { this.queued = null; this.nextReq = null; return this.control('PUT', `/me/player/repeat?state=${{ all: 'context', one: 'track' }[mode] || 'off'}`, null, { repeat: mode }); }
  volume(v) { const n = Math.max(0, Math.min(100, Math.round(v))); return this.control('PUT', `/me/player/volume?volume_percent=${n}`, null, { volume: n, muted: false }); }
  mute(on) { return this.control('PUT', `/me/player/volume?volume_percent=${on ? 0 : this.s.volume}`, null, { muted: !!on }); }
  // id: 누른 곡. 알면 목록을 다시 받는 중이어도 기다리지 않는다
  async playList(listId, index = 0, posMs, id) {
    const t = this.known.get(id) || (await this.playlistTracks(listId))[index];
    if (!t) return;
    return this.playNow(t, listId, posMs, async (latest) => {
      const byUris = async () => { // 곡을 따로 넘겨 튼다(이어 붙이며 계속 틀어진다)
        const ids = (await this.playlistTracks(listId)).map((x) => x.id), at = ids.indexOf(t.id);
        if (latest()) return this.sendUris(at < 0 ? [t.id] : [...ids.slice(at), ...ids.slice(0, at)], posMs, listId); // 받는 사이 다른 곡을 눌렀으면 그만둔다
      };
      if (listId === LIKED) return byUris(); // 좋아요 목록은 목록(context)으로 틀 수 없다
      this.ctx = { uri: `spotify:playlist:${listId}` };
      // 목록째로 틀기를 거절하면(403 Restriction violated) 곡을 따로 넘겨 한 번 더 틀어 본다
      return this.control('PUT', '/me/player/play', { context_uri: `spotify:playlist:${listId}`, offset: { uri: t.id }, ...(Number.isFinite(posMs) ? { position_ms: Math.max(0, Math.round(posMs)) } : {}) })
        .catch((e) => { if (!e.restricted || !latest()) throw e; return byUris(); });
    });
  }
  // 보이는 정렬 순서대로 튼다 (renderer가 순서대로 만든 곡 id)
  playSorted(listId, ids, posMs) { return this.playUris(Array.isArray(ids) ? ids.filter((x) => typeof x === 'string') : [], posMs, listId); }
  // Spotify는 한 번에 곡 100개까지만 따로 받는다. 그래서 100곡을 틀다가 절반쯤 지나면 지금 곡부터 다음 100곡으로 이어 붙인다
  // until: 방금 튼 직후에는 Spotify가 옛 곡을 알려 줄 수 있으므로 그때까지는 이어 붙이거나 그만두지 않는다
  async playUris(ids, posMs, listId = null) {
    if (ids.length) return this.playNow(this.known.get(ids[0]), listId, posMs, () => this.sendUris(ids, posMs, listId));
  }
  async sendUris(ids, posMs, listId) {
    const c = this.chain = { listId, ids, start: 0, busy: false, until: Date.now() + 3000 };
    this.ctx = null; // 곡을 따로 넘겨 틀면 Spotify가 목록(context)을 알려 주지 않는다
    try {
      await this.control('PUT', '/me/player/play', { uris: wrapSlice(ids, 0, 100), ...(Number.isFinite(posMs) ? { position_ms: Math.max(0, Math.round(posMs)) } : {}) });
      c.until = Date.now() + 3000;
    } catch (e) { if (this.chain === c) this.chain = null; throw e; }
  }
  // (같은 곡을 그 자리부터 다시 틀어서 소리가 잠깐 끊길 수 있다. 멈춰 있거나 셔플 중이거나 다른 목록을 틀었으면 하지 않는다)
  async extendChain(track, progressMs) {
    const c = this.chain;
    if (!c || c.busy || c.ids.length <= 100 || Date.now() <= c.until) return; // 100곡까지는 처음에 전부 넘겼으므로 다시 틀 필요가 없다
    const at = this.chainAt(track);
    if (at < 0 || (at - c.start + c.ids.length) % c.ids.length < 50) return;
    c.busy = true; c.until = Date.now() + 30000; // 실패하면 30초 뒤에 다시 해 본다
    try { await this.control('PUT', '/me/player/play', { uris: wrapSlice(c.ids, at, 100), position_ms: progressMs }); c.start = at; c.until = Date.now() + 3000; }
    finally { c.busy = false; }
  }
  // 이어 붙이는 목록에서 이 곡의 자리. Spotify가 다른 판으로 바꿔 튼 곡(linkedFrom)은 원래 곡의 자리로 친다. 없으면 -1
  chainAt(track) { const ids = this.chain?.ids || [], at = ids.indexOf(track.id); return at < 0 && track.linkedFrom ? ids.indexOf(track.linkedFrom) : at; }
  // 셔플 중에는 플레이리스트 순서가 아니라 Spotify가 실제로 이어 틀 곡 순서를 쓴다
  async upNext() { return (await this.nextTracks()).map((t) => t.id); }
  // 지금 곡 뒤에 Spotify가 실제로 이어 틀 곡들(곡 정보 포함). 보고 있는 목록에 지금 곡이 없을 때 '다음 재생'으로 보여 주고, 셔플 중 다음 곡을 미리 알아 두는 데도 쓴다
  // 곡이 바뀔 때 앱(다음 곡 미리 받기)과 화면(목록)이 함께 물어도 한 번만 보낸다
  nextTracks() {
    const id = this.s.track?.id, q = this.nextReq;
    // 함께 쓴 답이 옛 곡의 대기열이었으면(넘긴 직후) 새로 묻는다
    if (q?.for === id && Date.now() - q.at < 3000) return q.p.then((r) => (q.stale && this.s.track?.id === id ? this.nextTracks() : r));
    const req = this.nextReq = { for: id, at: Date.now() }, drop = () => { req.stale = true; if (this.nextReq === req) this.nextReq = null; };
    req.p = this.loadNext().then((r) => { if (this.queued?.for !== id) drop(); return r; }, (e) => { drop(); throw e; });
    return req.p;
  }
  async loadNext() {
    while (this.skipping?.play && Date.now() < this.skipping.until) await wait(100); // 방금 고른 곡을 Spotify가 틀기 전에는 대기열이 옛 곡 것이다
    const d = await this.api('GET', '/me/player/queue');
    let tracks = (d?.queue || []).map((t) => this.know(toTrack(t))).filter(Boolean), now = d?.currently_playing ? this.know(toTrack(d.currently_playing))?.id : this.s.track?.id;
    // 넘긴 직후에는 화면이 Spotify보다 앞서 있어 지금 곡이 아직 대기열에 있다. 지금 곡까지는 빼야 '다음 재생'에 다시 나오지 않는다
    const cur = this.s.track?.id, at = now === cur ? -1 : tracks.findIndex((t) => t.id === cur);
    if (at >= 0) { tracks = tracks.slice(at + 1); now = cur; }
    this.queued = { for: now, ids: tracks.map((t) => t.id) };
    return tracks;
  }
  playTrack(id) { return this.playNow(this.known.get(id), null, 0, () => { this.ctx = null; return this.control('PUT', '/me/player/play', { uris: [id] }); }); }
  // 응답을 기다리지 않고 하트부터 바꾸고, 실패하면 되돌린다
  async like(id, on) {
    const cur = this.s.track?.id === id, was = this.s.liked, mark = (v) => { this.likeNo = (this.likeNo || 0) + 1; this.set({ liked: v }); };
    if (cur) mark(!!on);
    try { await this.api(on ? 'PUT' : 'DELETE', `/me/library?uris=${encodeURIComponent(id)}`); } catch (e) { if (cur && this.s.track?.id === id) mark(was); throw e; }
    await this.edited(LIKED, id, on, 0);
    if (this.known.has(id)) Object.assign(this.known.get(id), { liked: !!on, checked: Date.now() });
  }
  // at: 되돌릴 때 원래 자리. 이미 있는 곡은 또 담지 않는다
  async add(listId, id, at) {
    if (listId === LIKED) return (await this.isLiked(id)) ? undefined : this.like(id, true);
    if ((await this.playlistTracks(listId)).some((t) => t.id === id)) return;
    const r = await this.api('POST', `/playlists/${listId}/items`, { uris: [id], ...(Number.isInteger(at) ? { position: at } : {}) });
    await this.edited(listId, id, true, at, r);
  }
  async remove(listId, id) {
    if (listId === LIKED) return this.like(id, false);
    const r = await this.api('DELETE', `/playlists/${listId}/items`, { items: [{ uri: id }] });
    await this.edited(listId, id, false, null, r);
  }
  // Spotify는 바꾼 직후 예전 목록을 돌려줄 수 있으므로, 가지고 있는 목록을 직접 고친다
  async edited(listId, id, on, at, r) {
    this.lastEdit = Date.now();
    if (r?.snapshot_id) this.snaps.set(listId, r.snapshot_id);
    const held = (k) => this.cache.get(k)?.value.catch(() => null);
    const tracks = await held('t:' + listId), l = (await held('lists'))?.find((x) => x.id === listId);
    let diff = on ? 1 : -1;
    if (tracks) {
      const before = tracks.length, rest = tracks.filter((t) => t.id !== id);
      if (on && this.known.has(id)) rest.splice(at ?? rest.length, 0, { ...this.known.get(id), addedAt: Date.now() }); // 담은 때가 있어야 '최신' 정렬에서 맨 위로 온다
      tracks.splice(0, before, ...rest);
      diff = rest.length - before;
      if (on && !this.known.has(id)) this.cache.delete('t:' + listId);
    }
    if (l) l.count = Math.max(0, l.count + diff);
  }
  async createPlaylist(name) {
    const p = await this.api('POST', '/me/playlists', { name, public: false });
    this.lastEdit = Date.now();
    const lists = await this.cache.get('lists')?.value.catch(() => null);
    lists?.splice(1, 0, { id: p.id, name: p.name, cover: null, count: 0, own: true });
    this.cache.set('t:' + p.id, { until: Date.now() + 300000, value: Promise.resolve([]) });
    return { id: p.id, name: p.name };
  }
  async fill(id, ids) {
    let count = 0;
    try { for (; count < ids.length; count += 100) await this.api('POST', `/playlists/${id}/items`, { uris: ids.slice(count, count + 100) }); }
    catch (e) { if (count) throw new ApiError(e.status, `!${ids.length}곡 중 ${count}곡만 담고 멈췄어요. 다시 누르면 이어서 담아요`); throw e; }
    finally {
      this.lastEdit = Date.now();
      this.cache.delete('t:' + id);
      const l = (await this.cache.get('lists')?.value.catch(() => null))?.find((x) => x.id === id);
      if (l) l.count += Math.min(count, ids.length);
    }
  }
  async createWith(name, ids) {
    const l = await this.createPlaylist(name);
    try { await this.fill(l.id, ids); } catch (e) {
      if (!/곡만 담고/.test(e.message)) await this.deletePlaylist(l.id).catch(() => {}); // 빈 플레이리스트를 남기지 않는다
      throw e;
    }
    return { ...l, count: ids.length };
  }
  // 이미 만든 플레이리스트: 이름을 맞추고 빠진 곡만 더 담는다
  async updateWith(id, name, ids) {
    const l = (await this.playlists()).find((x) => x.id === id);
    if (l && l.name !== name) {
      await this.api('PUT', `/playlists/${id}`, { name });
      this.lastEdit = Date.now();
      const c = (await this.cache.get('lists').value).find((x) => x.id === id); if (c) c.name = name;
    }
    const have = new Set((await this.playlistTracks(id, Infinity)).map((t) => t.id)), more = ids.filter((x) => !have.has(x));
    await this.fill(id, more);
    return { id, name, count: more.length };
  }
  // Spotify에서는 '내 라이브러리에서 빼기'가 삭제다
  async deletePlaylist(id) {
    await this.api('DELETE', `/me/library?uris=${encodeURIComponent('spotify:playlist:' + id)}`);
    this.lastEdit = Date.now();
    const lists = await this.cache.get('lists')?.value.catch(() => null), i = lists ? lists.findIndex((l) => l.id === id) : -1;
    if (i >= 0) this.deleted.set(id, { i, l: lists.splice(i, 1)[0] });
  }
  async restorePlaylist(id) {
    await this.api('PUT', `/me/library?uris=${encodeURIComponent('spotify:playlist:' + id)}`);
    this.lastEdit = Date.now();
    const lists = await this.cache.get('lists')?.value.catch(() => null), d = this.deleted.get(id);
    if (lists && d && !lists.some((l) => l.id === id)) lists.splice(d.i, 0, d.l);
  }

  // ---- 조회 ----
  async cached(key, ms, load) {
    const c = this.cache.get(key);
    if (c && Date.now() < c.until) return c.value;
    const value = load();
    this.cache.set(key, { until: Date.now() + ms, value });
    value.catch(() => this.cache.delete(key));
    return value;
  }
  async pages(path, max) {
    const out = [];
    // next만 믿지 않는다: Spotify가 limit을 줄여 주거나 next를 안 줘도 total까지 offset으로 이어 읽는다
    const q = (n) => path + (path.includes('?') ? '&' : '?') + 'offset=' + n;
    for (let url = path, seen = 0; url && out.length < max;) {
      const d = await this.api('GET', url), got = d.items || [];
      out.push(...got); seen += got.length;
      url = d.next || (got.length && Number.isFinite(d.total) && seen < d.total ? q(seen) : null);
    }
    return out;
  }
  // fresh: Spotify 앱에서 바꾼 것까지 다시 확인. deep: 곡이 담겨 있는지 목록마다 확인
  async playlists(trackId, fresh, deep) {
    if (!this.tokens) return [];
    if (fresh && Date.now() - (this.lastEdit || 0) > 15000) this.cache.delete('lists');
    const lists = await this.cached('lists', 120000, async () => {
      if (!this.user) { const me = await this.api('GET', '/me'); this.user = { id: me.id, name: me.display_name || me.id }; }
      const [mine, liked] = await Promise.all([this.pages('/me/playlists?limit=50', 200), this.api('GET', '/me/tracks?limit=1')]);
      for (const p of mine.filter(Boolean)) {
        if (this.snaps.get(p.id) !== p.snapshot_id) this.cache.delete('t:' + p.id); // 다른 곳에서 바뀐 목록은 다시 읽는다
        this.snaps.set(p.id, p.snapshot_id);
      }
      this.cache.delete('t:' + LIKED);
      return [{ id: LIKED, name: '좋아요 표시한 곡', cover: 'c5', count: liked.total, liked: true, own: true },
        ...mine.filter(Boolean).map((p) => ({ id: p.id, name: p.name, cover: image(p.images, 60), count: (p.items || p.tracks)?.total ?? 0, own: p.owner?.id === this.user.id || !!p.collaborative }))];
    });
    const check = new Set(deep ? lists.filter((l) => l.own && l.id !== LIKED && l.count <= MAX_TRACKS).slice(0, 15).map((l) => l.id) : []);
    return Promise.all(lists.map(async (l) => {
      const held = check.has(l.id) ? this.playlistTracks(l.id) : this.cache.get('t:' + l.id)?.value;
      const has = l.id === LIKED ? (trackId === this.s.track?.id ? this.s.liked : !!deep && !!trackId && await this.isLiked(trackId).catch(() => false)) : !!held && (await held.catch(() => [])).some((t) => t.id === trackId);
      return { ...l, has };
    }));
  }
  async playlistTracks(id, max = VIEW_MAX) {
    const load = async () => {
      const rows = await this.pages(id === LIKED ? '/me/tracks?limit=50' : `/playlists/${id}/items?limit=50`, max);
      // added_at(담은 때)을 같이 들고 있어야 '최신순'으로 정렬할 수 있다
      return rows.filter((r) => !r.is_local).map((r) => { const t = toTrack(r.item || r.track); return t && this.know({ ...t, addedAt: Date.parse(r.added_at) || 0 }); }).filter(Boolean);
    };
    return max === VIEW_MAX ? this.cached('t:' + id, 300000, load) : load();
  }
  know(t) { if (t) { const k = this.known.get(t.id); if (k) { t.colors ||= k.colors; t.liked ??= k.liked; t.checked ??= k.checked; t.linkedFrom ??= k.linkedFrom; } this.known.set(t.id, t); } return t; }
  async recent() {
    const d = await this.api('GET', '/me/player/recently-played?limit=20');
    return [...new Map(d.items.map((i) => this.know(toTrack(i.track))).filter(Boolean).map((t) => [t.id, t])).values()].slice(0, 4);
  }
  async search(q) {
    const d = await this.api('GET', '/search?' + new URLSearchParams({ q: q.slice(0, 250), type: 'track', limit: '10' }));
    return (d.tracks?.items || []).map((t) => this.know(toTrack(t))).filter(Boolean);
  }

  // ---- 연결 ----
  retry() { this.blockedUntil = 0; this.set({ status: 'loading' }); this.poll(); }
  async openApp() {
    this.open('spotify:');
    for (let i = 0; i < 12; i++) {
      await wait(2000);
      const { devices } = await this.api('GET', '/me/player/devices');
      const d = devices.find((x) => x.type === 'Computer');
      if (!d) continue;
      if (!d.is_active) await this.api('PUT', '/me/player', { device_ids: [d.id], play: false }).catch(() => {});
      break;
    }
    this.poll(500);
  }
  openTrack() { const id = this.s.track?.id; this.open(/^spotify:[a-z]+:\w+$/.test(id || '') ? id : 'spotify:'); }
}
module.exports = { SpotifyPlayer, toTrack };
