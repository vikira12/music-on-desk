// 진짜 Spotify 대신 흉내 낸 서버로 로그인·재생·오류 처리를 확인한다
const assert = require('node:assert/strict');
const { SpotifyPlayer } = require('../player/spotify');
const { pick } = require('../colors');
const real = globalThis.fetch, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const T = (n) => ({ uri: 'spotify:track:' + n, name: '곡' + n, artists: [{ name: '가' }, { name: '나' }], duration_ms: 200000, explicit: n === 1, album: { images: [{ url: 'https://i.scdn.co/640', width: 640 }, { url: 'https://i.scdn.co/300', width: 300 }, { url: 'https://i.scdn.co/64', width: 64 }] } });
(async () => {
  const log = []; let saved = null, opened = '', routes = {};
  const fetch = async (url, o = {}) => {
    const u = new URL(url), k = `${o.method || 'GET'} ${u.pathname.replace('/v1', '')}`;
    log.push({ k, q: Object.fromEntries(u.searchParams), body: o.body, auth: o.headers?.Authorization });
    const r = routes[k]; if (!r) return new Response(JSON.stringify({ error: { message: 'no route ' + k } }), { status: 500 });
    const v = typeof r === 'function' ? r(log.at(-1)) : r;
    return v instanceof Response ? v : new Response(v === null ? null : JSON.stringify(v), { status: v === null ? 204 : 200 });
  };
  const err = (status, error, headers) => new Response(JSON.stringify({ error }), { status, headers });
  const p = new SpotifyPlayer({ clientId: 'cid', fetch, open: (u) => { opened = u; }, colors: async () => ['#112233', '#445566'], store: { load: () => null, save: (t) => { saved = { ...t }; }, clear: () => { saved = null; } } });
  assert.equal(p.state().status, 'login');

  const playing = (n, x) => ({ item: T(n), is_playing: true, progress_ms: 5000, shuffle_state: false, repeat_state: 'context', device: { volume_percent: 40 }, context: { uri: 'spotify:playlist:abc' }, ...x });
  routes = { 'POST /api/token': { access_token: 'A1', refresh_token: 'R1', expires_in: 3600 }, 'GET /me': { id: 'me', display_name: '나' }, 'GET /me/player': playing(1), 'GET /me/library/contains': [true] };
  await p.login();
  const a = new URL(opened), back = a.searchParams.get('redirect_uri');
  assert.match(back, /^http:\/\/127\.0\.0\.1:\d+\/callback$/);
  assert.equal((await real(`${back}?code=x&state=wrong`)).status, 404);
  assert.equal(saved, null);
  assert.equal((await real(`${back}?code=x&state=${a.searchParams.get('state')}`)).status, 200);
  await wait(150);
  const s = p.state();
  assert.deepEqual([s.status, s.track.title, s.track.artist, s.track.cover, s.liked, s.repeat, s.volume, s.context.listId, s.user.name], ['ready', '곡1', '가, 나', 'https://i.scdn.co/300', true, 'all', 40, 'abc', '나']);
  assert.ok(new URLSearchParams(log.find((l) => l.k === 'POST /api/token').body).get('code_verifier') && saved.refresh === 'R1');

  // 활성 기기가 없으면 켜진 PC 앱에 다시 보낸다
  routes['PUT /me/player/pause'] = (l) => (l.q.device_id ? null : err(404, { message: 'x', reason: 'NO_ACTIVE_DEVICE' }));
  routes['GET /me/player/devices'] = { devices: [{ id: 'ph', type: 'Smartphone' }, { id: 'pc', type: 'Computer' }] };
  await p.toggle();
  assert.ok(!p.state().playing && log.some((l) => l.k === 'PUT /me/player/pause' && l.q.device_id === 'pc'));
  routes['GET /me/player/devices'] = { devices: [] };
  await assert.rejects(p.control('PUT', '/me/player/pause'), /!Spotify 앱/);
  assert.equal(p.state().status, 'nodevice');

  // 만료된 토큰은 동시에 여러 번 요청해도 한 번만 갱신하고, 바뀐 갱신 토큰을 저장한다
  p.tokens.expires = 0; routes['POST /api/token'] = { access_token: 'A2', refresh_token: 'R2', expires_in: 3600 }; log.length = 0;
  routes['GET /search'] = { tracks: { items: [T(2), null] } };
  await Promise.all([p.search('a'), p.search('b')]);
  assert.equal(log.filter((l) => l.k === 'POST /api/token').length, 1);
  assert.ok(saved.refresh === 'R2' && log.at(-1).auth === 'Bearer A2');

  // 321곡은 100곡씩 순서대로 담는다
  routes['POST /me/playlists'] = { id: 'new', name: '발라드' }; routes['POST /playlists/new/items'] = { snapshot_id: 'x' }; log.length = 0;
  const ids = Array.from({ length: 321 }, (_, i) => 'spotify:track:' + i);
  assert.equal((await p.createWith('발라드', ids)).count, 321);
  assert.deepEqual(log.filter((l) => l.k.endsWith('/items')).flatMap((l) => JSON.parse(l.body).uris), ids);
  assert.equal(JSON.parse(log[0].body).public, false);

  // 목록: 새 필드(items, item)와 로컬 파일 제외
  routes['GET /me/playlists'] = { items: [{ id: 'abc', name: 'L', images: null, items: { total: 2 }, owner: { id: 'me' } }, { id: 'o', name: 'O', images: [], items: { total: 1 }, owner: { id: 'x' } }], next: null };
  routes['GET /me/tracks'] = { total: 7, items: [] }; routes['GET /playlists/abc/items'] = { items: [{ item: T(1) }, { is_local: true, item: T(9) }, { item: null }], next: null };
  assert.equal((await p.playlistTracks('abc')).length, 1);
  assert.deepEqual((await p.playlists('spotify:track:1')).map((l) => [l.count, l.own, l.has]), [[7, true, true], [2, true, true], [1, false, false]]);

  // 담기·빼기·삭제는 다시 읽지 않아도 바로 반영되고, 같은 곡은 두 번 담지 않는다
  routes['POST /playlists/abc/items'] = { snapshot_id: 's2' }; routes['DELETE /playlists/abc/items'] = { snapshot_id: 's3' };
  const names = async () => (await p.playlistTracks('abc')).map((t) => t.title), one = async () => (await p.playlists('spotify:track:2', true)).find((l) => l.id === 'abc');
  await p.add('abc', 'spotify:track:2', 0); await p.add('abc', 'spotify:track:2');
  assert.equal(log.filter((l) => l.k === 'POST /playlists/abc/items').length, 1);
  assert.deepEqual([await names(), (await one()).count, (await one()).has], [['곡2', '곡1'], 3, true]);
  assert.ok((await p.playlistTracks('abc'))[0].addedAt > Date.now() - 60000, '방금 담은 곡에도 담은 때가 있다');
  await p.remove('abc', 'spotify:track:2');
  assert.deepEqual([await names(), (await one()).count, (await one()).has], [['곡1'], 2, false]);
  routes['DELETE /me/library'] = routes['PUT /me/library'] = () => null;
  await p.deletePlaylist('abc');
  assert.ok(!(await one()) && log.at(-1).k === 'DELETE /me/library' && log.at(-1).q.uris === 'spotify:playlist:abc');
  await p.restorePlaylist('abc'); assert.equal((await p.playlists())[1].id, 'abc');
  // 이미 만든 것은 빠진 곡만 담고 이름을 바꾼다
  routes['PUT /playlists/abc'] = () => null; log.length = 0;
  assert.equal((await p.updateWith('abc', '새 이름', ['spotify:track:1', 'spotify:track:7'])).count, 1);
  assert.deepEqual(JSON.parse(log.find((l) => l.k === 'POST /playlists/abc/items').body).uris, ['spotify:track:7']);
  assert.ok(log.some((l) => l.k === 'PUT /playlists/abc') && !log.some((l) => l.k === 'POST /me/playlists'));
  // 담기가 처음부터 실패하면 빈 플레이리스트를 남기지 않는다
  routes['POST /playlists/new/items'] = () => err(500, { message: 'x' }); log.length = 0;
  await assert.rejects(p.createWith('실패', ids)); assert.ok(log.some((l) => l.k === 'DELETE /me/library' && l.q.uris === 'spotify:playlist:new'));
  // 다른 곳에서 바뀌면 다시 읽는다
  p.lastEdit = 0; routes['GET /me/playlists'].items[0].snapshot_id = 's9'; routes['GET /playlists/abc/items'] = { items: [{ item: T(8) }], next: null };
  await p.playlists(null, true); assert.deepEqual(await names(), ['곡8']);

  // 요청 제한: 짧으면 기다렸다 재시도, 한도 초과면 멈추고 알려준다
  let n = 0; routes['GET /search'] = () => (n++ ? { tracks: { items: [T(3)] } } : err(429, { message: 'x' }, { 'retry-after': '1' }));
  assert.equal((await p.search('a')).length, 1);
  routes['GET /search'] = () => err(429, { message: 'x', reason: 'QUOTA_EXCEEDED' });
  await assert.rejects(p.search('a'), /!Spotify 사용 한도/);
  p.blockedUntil = 0;
  routes['PUT /me/player/play'] = () => err(403, { message: 'x', reason: 'PREMIUM_REQUIRED' });
  await assert.rejects(p.playTrack('spotify:track:1'), /Premium/);

  // 갱신 토큰이 만료되면 로그인 화면으로
  routes['GET /playlists/abc/items'] = { items: [{ added_at: '2026-01-01T00:00:00Z', item: T(1) }, { added_at: '2026-03-01T00:00:00Z', item: T(2) }] }; p.cache.delete('t:abc');
  assert.deepEqual((await p.playlistTracks('abc')).map((t) => t.addedAt > 0), [true, true]); assert.ok((await p.playlistTracks('abc'))[1].addedAt > (await p.playlistTracks('abc'))[0].addedAt, '담은 때(addedAt)를 읽는다');
  routes['GET /playlists/big/items'] = (l) => { const o = Number(l.q.offset || 0), n = Math.min(100, 650 - o); return { items: Array.from({ length: n }, (_, i) => ({ added_at: '2026-01-01T00:00:00Z', item: T(1000 + o + i) })), next: o + 100 < 650 ? `https://api.spotify.com/v1/playlists/big/items?offset=${o + 100}&limit=100` : null }; };
  assert.equal((await p.playlistTracks('big')).length, 650, '500곡이 넘는 목록도 끝까지 읽는다');
  // 다음에 나올 곡: Spotify의 재생목록(/me/player/queue) 순서 그대로
  routes['GET /me/player/queue'] = () => ({ currently_playing: T(1), queue: [T(7), T(3), T(9)] });
  assert.deepEqual(await p.upNext(), [T(7), T(3), T(9)].map((t) => t.uri || t.id), '재생목록 순서대로 id를 돌려준다');
  // next를 안 주고 limit도 50으로 줄여 주는 서버에서도 끝까지 읽는다
  routes['GET /playlists/cap/items'] = (l) => { const o = Number(l.q.offset || 0), n = Math.max(0, Math.min(50, 599 - o)); return { total: 599, items: Array.from({ length: n }, (_, i) => ({ added_at: '2026-01-01T00:00:00Z', item: T(5000 + o + i) })), next: null }; };
  assert.equal((await p.playlistTracks('cap')).length, 599, 'next가 없어도 total까지 읽는다');
  // 갱신이 거절돼도 저장소에 더 새로운 갱신 토큰이 있으면 로그아웃하지 않고 그것으로 이어 간다
  { let n = 0; const seen = [], load0 = p.store.load; p.tokens.expires = 0; p.tokens.refresh = 'old';
    p.store.load = () => ({ access: 'a2', refresh: 'newer', expires: 0 });
    routes['POST /api/token'] = (l) => { seen.push(String(l.body ?? '')); n++; return n === 1 ? new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 }) : { access_token: 'a3', refresh_token: 'newer2', expires_in: 3600 }; };
    await p.search('a').catch(() => {}); p.store.load = load0;
    assert.ok(n === 2 && p.state().status !== 'login', '새 갱신 토큰으로 이어 감: ' + n + ' / ' + p.state().status); }
  p.tokens.expires = 0; routes['POST /api/token'] = () => new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 });
  await assert.rejects(p.search('a'), /다시 로그인/);
  assert.ok(p.state().status === 'login' && saved === null);
  p.stop();
  assert.deepEqual(pick(Buffer.from([0, 0, 200, 255, 0, 0, 200, 255, 200, 0, 0, 255])), ['#c80000', '#0000c8']);
  console.log('PASS  Spotify 로그인 · 재생 · 담기 · 오류 처리 (흉내 서버)');
  process.exit(0);
})().catch((e) => { console.error('FAIL ', e); process.exit(1); });
