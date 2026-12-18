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
    const v = await (typeof r === 'function' ? r(log.at(-1)) : r);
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

  // 정렬한 순서로 튼 목록은 100곡씩 이어 붙인다 (끝나서 플레이리스트 밖으로 나가지 않게)
  { const ids = Array.from({ length: 250 }, (_, i) => `spotify:track:${i + 1}`), plays = () => log.filter((r) => r.k === 'PUT /me/player/play'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const alone = (n, x) => playing(n, { context: null, ...x }), start = async () => { await p.playSorted('abc', ids); p.chain.until = 0; p.skipping = null; }; // 곡만 따로 틀면 context가 없다. until = 0: 튼 지 3초가 지난 것으로 친다
    routes['PUT /me/player/play'] = () => null; routes['GET /me/player'] = alone(1); let n0 = plays().length;
    await start();
    const first = JSON.parse(plays().at(-1).body);
    assert.ok(plays().length === n0 + 1 && first.uris.length === 100 && first.uris[0] === ids[0] && first.uris[99] === ids[99], '처음 100곡을 넘긴다');
    await p.apply(alone(10)); await wait(20);
    assert.equal(p.state().context.listId, 'abc', '어느 목록을 튼 것인지 알려 준다');
    assert.equal(plays().length, n0 + 1, '절반 전에는 그대로 둔다');
    await p.apply(alone(60)); await wait(20);
    const ext = JSON.parse(plays().at(-1).body);
    assert.ok(plays().length === n0 + 2 && ext.uris.length === 100 && ext.uris[0] === ids[59] && ext.uris[99] === ids[158] && ext.position_ms === 5000, '절반쯤 지나면 지금 곡부터 다음 100곡을 이어 붙인다: ' + JSON.stringify([ext.uris[0], ext.uris[99], ext.position_ms]));
    // 대기열에 넣은 곡이나 Spotify가 다른 판으로 바꿔 튼 곡이 한두 곡 끼어도 이어 붙이기를 계속한다
    p.chain.until = 0; await p.apply(alone(998)); await wait(20);
    assert.ok(p.chain && p.state().context.listId !== 'abc', '목록 밖 곡 한 곡이 끼어도 이어 붙이기를 멈추지 않는다');
    await p.apply(alone(110)); await wait(20);
    assert.ok(plays().length === n0 + 3 && JSON.parse(plays().at(-1).body).uris[0] === ids[109] && p.state().context.listId === 'abc', '끼어든 곡이 지나가면 다시 이어 붙인다');
    p.chain.until = 0; await p.apply(alone('R', { item: { ...T('R'), linked_from: { id: '120', uri: ids[119] } } })); await wait(20);
    assert.ok(p.chain && p.state().context.listId === 'abc', 'Spotify가 다른 판으로 바꿔 튼 곡은 목록 안의 곡으로 친다');
    for (const n of [997, 998]) await p.apply(alone(n));
    assert.ok(p.chain, '목록 밖 곡 두 곡까지는 기다린다');
    await p.apply(alone(999)); await wait(20);
    assert.ok(!p.chain, '목록 밖 곡이 세 곡 이어지면 이어 붙이기를 멈춘다');
    // 이어 붙이면 안 되는 때: 듣던 것을 뺏거나 저절로 재생되지 않아야 한다
    for (const [why, state, keep] of [['일시정지', { is_playing: false }, true], ['셔플', { shuffle_state: true }, true], ['다른 목록', { context: { uri: 'spotify:playlist:other' } }, false], ['앨범', { context: { uri: 'spotify:album:zz' } }, false]]) {
      await start(); n0 = plays().length; await p.apply(alone(120, state)); await wait(20);
      assert.ok(plays().length === n0 && !!p.chain === keep, why + ' 중에는 다시 틀지 않는다');
    }
    await p.playSorted('abc', ids); n0 = plays().length; await p.apply(playing(200)); await wait(20);
    assert.ok(plays().length === n0 && p.chain, '방금 튼 직후 옛 곡이 와도 그 곡으로 되돌아가지 않는다');
    await p.playSorted('abc', ids.slice(0, 10)); p.chain.until = 0; p.skipping = null; n0 = plays().length;
    for (let n = 1; n <= 10; n++) await p.apply(alone(n));
    await wait(20); assert.equal(plays().length, n0, '100곡까지는 다시 틀지 않는다'); p.chain = null; }
  // 다음 곡을 미리 알 수 있으면 응답을 기다리지 않고 화면부터 바꾼다
  { const wait = (ms) => new Promise((r) => setTimeout(r, ms)); let gate;
    p.chain = null; p.skipping = null;
    p.cache.set('t:abc', { until: Date.now() + 300000, value: Promise.resolve([1, 2, 3].map((n) => p.know({ id: 'spotify:track:' + n, title: '곡' + n, artist: '가', cover: 'c', durationMs: 200000 }))) });
    routes['GET /me/player'] = playing(1); await p.apply(playing(1));
    routes['POST /me/player/next'] = () => new Promise((r) => { gate = r; }); // 응답을 늦게 준다
    const done = p.next(); await wait(30);
    assert.equal(p.state().track.id, 'spotify:track:2', '응답이 오기 전에 다음 곡으로 바뀜');
    const liked0 = routes['GET /me/library/contains']; p.s.liked = true; routes['GET /me/library/contains'] = [false];
    routes['GET /me/player'] = playing(1); // 아직 옛 곡이 오는 상태 → 화면을 되돌리지 않는다
    gate(null); await done; await wait(350);
    assert.equal(p.state().track.id, 'spotify:track:2', '옛 곡이 와도 되돌리지 않는다');
    routes['GET /me/player'] = playing(2); await wait(350);
    assert.equal(p.state().track.id, 'spotify:track:2'); assert.equal(p.state().liked, false, '미리 바꾼 곡의 좋아요도 새로 확인한다'); routes['GET /me/library/contains'] = liked0; p.skipping = null; }
  // 목록에서 곡을 누르면 응답을 기다리지 않고 바로 바뀐다
  { const id = (n) => T(n).uri, now = () => p.state().track.id, keep = { ...routes }; let gates = [];
    const reset = async () => { clearTimeout(p.timer); p.chain = null; p.skipping = null; p.guessed = null; gates = []; routes['GET /me/player'] = playing(1); await p.apply(playing(1)); };
    p.cache.set('t:abc', { until: Date.now() + 300000, value: Promise.resolve([1, 2, 3].map((n) => p.know({ id: id(n), title: '곡' + n, artist: '가', cover: 'c', durationMs: 200000 }))) });
    routes['GET /me/library/contains'] = [false]; routes['PUT /me/player/play'] = () => new Promise((r) => gates.push(r));
    routes['GET /me/player/queue'] = () => ({ currently_playing: routes['GET /me/player'].item, queue: routes['GET /me/player'].item.name === '곡3' ? [T(1)] : [T(2), T(3)] });
    for (const [why, go] of [['플레이리스트', () => p.playList('abc', 2, undefined, id(3))], ['정렬한 목록', () => p.playSorted('abc', [3, 1, 2].map(id))], ['검색', () => p.playTrack(id(3))]]) {
      await reset(); const done = go(); await wait(30);
      assert.deepEqual([now(), p.state().playing, p.state().progressMs < 1000], [id(3), true, true], why + ': 응답 전에 누른 곡으로 바뀜');
      const next = p.nextTracks(); gates[0](null); await done; await wait(350);
      assert.equal(now(), id(3), why + ': 옛 곡이 와도 되돌리지 않는다');
      routes['GET /me/player'] = playing(3, why === '플레이리스트' ? {} : { context: null });
      assert.deepEqual((await next).map((t) => t.id), [id(1)], why + ': 다음 재생은 누른 곡이 나온 뒤의 대기열이다');
      assert.deepEqual([now(), p.state().context.listId], [id(3), why === '검색' ? null : 'abc']); }
    // 연달아 누르면(같은 곡을 두 번 눌러도) 마지막에 누른 곡이 남는다
    for (const last of [3, 2]) {
      await reset(); const a = p.playList('abc', 1, undefined, id(2)), b = p.playList('abc', last - 1, undefined, id(last)); await wait(10); gates.forEach((g) => g(null)); await a; await b;
      for (let i = 0; i < 4; i++) { await wait(100); assert.equal(now(), id(last), '연달아 눌러도 옛 곡으로 되돌아가지 않는다'); } }
    // 커버 색을 받는 사이 다른 곡을 누르면 늦게 온 결과가 덮지 않는다
    await reset(); { const colors = p.colors; let give; p.known.delete(id(2)); p.colors = () => new Promise((r) => { give = r; });
      const late = p.apply(playing(2)); await wait(10); const b = p.playList('abc', 2, undefined, id(3)); await wait(10); give(null); await late; p.colors = colors;
      assert.equal(now(), id(3), '늦게 온 결과가 누른 곡을 덮지 않는다'); gates[0](null); await b; }
    // 색과 좋아요는 새 곡을 먼저 보여 준 뒤 채운다
    await reset(); { const colors = p.colors; let give, heart; p.colors = () => new Promise((r) => { give = r; }); routes['GET /me/library/contains'] = () => new Promise((r) => { heart = r; }); routes['PUT /me/library'] = () => null;
      p.known.delete(id(7)); await p.apply(playing(7)); await wait(10); assert.equal(now(), id(7), '색과 좋아요를 기다리지 않는다');
      await p.like(id(7), true); heart([false]); give(null); await wait(20);
      assert.equal(p.state().liked, true, '그 사이 누른 하트를 늦은 응답이 되돌리지 않는다');
      assert.deepEqual([p.state().track.colors, p.known.get(id(7)).colors], [null, null], '색을 얻지 못하면 직전 곡의 색을 남기지 않는다');
      await wait(20); routes['GET /me/player/queue'] = { queue: [] }; p.known.delete(id(2)); p.known.delete(id(3)); p.colors = async () => ['#111111']; routes['GET /me/library/contains'] = [false]; await p.apply(playing(2)); await wait(20); p.colors = async () => ['#222222']; await p.apply(playing(3)); await wait(20);
      assert.deepEqual([p.known.get(id(2)).colors, p.known.get(id(3)).colors], [['#111111'], ['#222222']], '곡마다 제 색을 기억한다'); p.colors = colors; }
    // 좋아요 목록을 다시 받아야 해도 화면은 바로 바뀌고, 재생은 누른 곡부터다
    await reset(); { let list; p.cache.delete('t:liked'); routes['GET /me/tracks'] = () => new Promise((r) => { list = r; }); const n0 = log.length, a = p.playList('liked', 0, undefined, id(2)); await wait(20);
      assert.ok(now() === id(2) && p.state().liked && !log.slice(n0).some((l) => l.k === 'PUT /me/player/play')); list({ total: 3, items: [3, 2, 1].map((n) => ({ track: T(n) })) }); await wait(20);
      assert.deepEqual(JSON.parse(log.findLast((l) => l.k === 'PUT /me/player/play').body).uris, [2, 1, 3].map(id)); gates[0](null); await a; }
    // 재생하지 못하면 듣던 곡으로 돌아간다
    await reset(); routes['PUT /me/player/play'] = () => err(403, { message: 'x' }); await assert.rejects(p.playList('abc', 2, undefined, id(3)));
    assert.deepEqual([now(), p.state().playing, p.skipping], [id(1), true, null], '실패하면 듣던 곡으로 되돌린다');
    routes = keep; p.chain = null; p.skipping = null; p.guessed = null; p.cache.delete('t:liked'); clearTimeout(p.timer); await p.apply(playing(2)); }
  // 셔플 중에도 미리 받아 둔 대기열 덕분에 다음 곡으로 바로 바뀐다
  { const wait = (ms) => new Promise((r) => setTimeout(r, ms)); let gate;
    p.chain = null; p.skipping = null; p.cache.delete('t:abc');
    routes['GET /me/player/queue'] = { currently_playing: T(1), queue: [T(7), T(8)] };
    routes['GET /me/player'] = playing(1, { shuffle_state: true }); await p.apply(playing(1, { shuffle_state: true })); await wait(50);
    routes['POST /me/player/next'] = () => new Promise((r) => { gate = r; });
    const done = p.next(); await wait(30);
    assert.equal(p.state().track.id, 'spotify:track:7', '셔플 중에도 응답 전에 다음 곡으로 바뀜');
    gate(null); await done; routes['GET /me/player'] = playing(7, { shuffle_state: true }); await wait(350); p.skipping = null; }
  // 앨범이나 셔플을 들을 때도, 연달아 눌러도 응답 전에 바로 바뀐다
  await wait(700); // 앞에서 실패한 대기열 조회의 재시도(0.5초 뒤)가 끼어들지 않게 한다
  for (const shuffle_state of [false, true]) { const id = (n) => T(n).uri, album = { context: { uri: 'spotify:album:zz' }, shuffle_state }; let gates = [];
    const seenShots = []; const spy = (s) => seenShots.push(s); clearTimeout(p.timer); Object.assign(p, { chain: null, skipping: null, guessed: null, queued: null, past: [] }); [11, 12, 13, 14].forEach((n) => p.known.delete(id(n)));
    const color0 = p.colors; p.colors = async () => ['#abcdef', '#abcdef']; routes['GET /me/library/contains'] = (l) => [l.q.uris === id(12)];
    routes['GET /me/player/queue'] = { currently_playing: T(11), queue: [T(12), T(13), T(14)] }; routes['GET /me/player'] = playing(11, album);
    await p.apply(playing(11, album)); await wait(50);
    assert.equal(p.state().nextCover, T(12).album.images[1].url, '다음 커버를 미리 알려 준다');
    routes['POST /me/player/next'] = routes['POST /me/player/previous'] = () => new Promise((r) => gates.push(r));
    p.on('state', spy); const a = p.next(); await wait(5);
    assert.deepEqual([p.state().track.id, p.state().liked, p.state().track.colors[0]], [id(12), true, '#abcdef'], '앨범: 곡·하트·색이 한 번에 바뀐다');
    const b = p.next(); await wait(5); assert.equal(p.state().track.id, id(13), '연달아 눌러도 바로 바뀐다');
    const c = p.prev(); await wait(5); assert.equal(p.state().track.id, id(12), '이전 곡도 바로 바뀐다');
    assert.equal(seenShots.length, 3, '누를 때마다 화면은 한 번만 바뀐다'); p.off('state', spy);
    routes['GET /me/player/queue'] = { currently_playing: T(12), queue: [T(13)] }; routes['GET /me/player'] = playing(12, album);
    gates.forEach((g) => g(null)); await Promise.all([a, b, c]); await wait(400); assert.equal(p.state().track.id, id(12)); p.colors = color0; p.skipping = null; clearTimeout(p.timer); }
  // 좋아요·셔플은 응답 전에 바로 바뀌고, 그 직후 Spotify가 옛 상태를 알려 줘도 되돌아가지 않는다. 실패하면 되돌린다
  { const keep = { ...routes }; let gate; Object.assign(p, { chain: null, skipping: null, guessed: null }); clearTimeout(p.timer);
    routes['GET /me/player'] = playing(1); await p.apply(playing(1)); p.s.liked = false;
    routes['PUT /me/library'] = () => new Promise((r) => { gate = r; });
    const a = p.like(T(1).uri, true); await wait(5);
    assert.equal(p.state().liked, true, '하트가 응답 전에 바뀐다'); gate(null); await a;
    routes['DELETE /me/library'] = () => err(500, { message: 'x' }); await assert.rejects(p.like(T(1).uri, false));
    assert.equal(p.state().liked, true, '실패하면 하트를 되돌린다');
    routes['PUT /me/player/shuffle'] = () => null; await p.shuffle(true);
    await p.apply(playing(1)); assert.equal(p.state().shuffle, true, '방금 켠 셔플을 옛 상태가 되돌리지 않는다');
    routes['PUT /me/player/shuffle'] = () => err(400, { message: 'x' }); await assert.rejects(p.shuffle(false));
    await p.apply(playing(1, { shuffle_state: true })); assert.equal(p.state().shuffle, true, '실패하면 실제 상태를 따른다');
    routes = keep; clearTimeout(p.timer); p.pin = null; }
  // 스마트 셔플: 켜져 있으면 알려 주고, 끄기가 듣지 않으면 버튼을 되돌리며 이유를 알린다
  { const keep = { ...routes }, smart = { shuffle_state: true, smart_shuffle: true }; Object.assign(p, { chain: null, skipping: null, guessed: null, pin: null, smartWait: 60 }); clearTimeout(p.timer);
    await p.apply(playing(1, smart)); assert.deepEqual([p.state().shuffle, p.state().smart], [true, true]);
    await p.apply(playing(1, { shuffle_state: false, smart_shuffle: true })); assert.equal(p.state().smart, false, '셔플이 꺼져 있으면 스마트 셔플도 아니다');
    await p.apply(playing(1, smart)); routes['PUT /me/player/shuffle'] = () => null; routes['GET /me/player'] = playing(1, smart);
    const off = p.shuffle(false); await wait(5); assert.deepEqual([p.state().shuffle, p.state().smart], [false, false], '누르면 바로 꺼진 모양');
    await assert.rejects(off, /!스마트 셔플은 Spotify 앱에서 꺼 주세요/); assert.deepEqual([p.state().shuffle, p.state().smart], [true, true], '듣지 않으면 되돌린다');
    clearTimeout(p.timer); routes['GET /me/player'] = playing(1); await p.shuffle(false); assert.deepEqual([p.state().shuffle, p.state().smart], [false, false], '꺼졌으면 조용히 넘어간다');
    routes = keep; clearTimeout(p.timer); p.pin = null; }
  // 403 Restriction violated: 기기를 깨운 뒤 한 번 더, 목록째로 계속 거절하면 곡을 따로 넘겨 틀고, 끝까지 안 되면 이유를 알린다
  { const id = (n) => T(n).uri, keep = { ...routes }, errs = [], err0 = console.error; console.error = (...a) => errs.push(a.join(' '));
    const no = () => err(403, { message: 'Player command failed: Restriction violated', reason: 'UNKNOWN' });
    Object.assign(p, { chain: null, skipping: null, guessed: null }); clearTimeout(p.timer);
    p.cache.set('t:abc', { until: Date.now() + 300000, value: Promise.resolve([1, 2, 3].map((n) => p.know({ id: id(n), title: '곡' + n, artist: '가', cover: 'c', durationMs: 200000 }))) });
    routes['GET /me/player/devices'] = { devices: [{ id: 'pc', type: 'Computer', is_active: true }] }; routes['PUT /me/player'] = () => null;
    routes['PUT /me/player/play'] = (l) => (l.q.device_id ? null : no()); log.length = 0;
    await p.playList('abc', 1, undefined, id(2));
    assert.deepEqual(log.filter((l) => /^PUT \/me\/player(\/play)?$/.test(l.k)).map((l) => [l.k, l.q.device_id || '', JSON.parse(l.body).context_uri || JSON.parse(l.body).device_ids?.[0]]),
      [['PUT /me/player/play', '', 'spotify:playlist:abc'], ['PUT /me/player', '', 'pc'], ['PUT /me/player/play', 'pc', 'spotify:playlist:abc']], '기기를 깨운 뒤 같은 명령을 한 번 더 보낸다');
    routes['PUT /me/player/play'] = (l) => (JSON.parse(l.body).context_uri ? no() : null); log.length = 0; p.skipping = null;
    await p.playList('abc', 2, undefined, id(3));
    assert.deepEqual(JSON.parse(log.findLast((l) => l.k === 'PUT /me/player/play').body).uris, [3, 1, 2].map(id), '목록째로 안 되면 누른 곡부터 따로 넘겨 튼다');
    assert.deepEqual([p.state().track.id, p.state().context.listId], [id(3), 'abc']);
    routes['PUT /me/player/play'] = no; p.skipping = null; p.chain = null;
    await assert.rejects(p.playTrack(id(1)), /!지금은 Spotify가 그 곡을 바로 틀지 못해요/, '끝까지 거절하면 이유를 알린다');
    const line = errs.findLast((e) => e.startsWith('재생 명령 실패'));
    assert.ok(line.includes('PUT /me/player/play uris×1 403') && !line.includes('spotify:track') && !line.includes('pc'), '로그에는 명령 모양만 남긴다: ' + line);
    routes['PUT /me/player/pause'] = no; await p.control('PUT', '/me/player/pause', null, { playing: false }); // 이미 멈춰 있어 거절한 것이면 조용히 넘어간다
    // 조회가 502로 실패하면 한 번 더 해 본다
    let n = 0; routes['GET /search'] = () => (n++ ? { tracks: { items: [T(4)] } } : err(502, { message: 'Bad gateway.' }));
    assert.equal((await p.search('a')).length, 1);
    routes['POST /me/player/next'] = () => err(502, { message: 'Bad gateway.' }); n = log.length;
    await assert.rejects(p.control('POST', '/me/player/next'), /!Spotify가 잠시 응답하지 않아요/);
    assert.equal(log.slice(n).filter((l) => l.k === 'POST /me/player/next').length, 1, '명령은 두 번 보내지 않는다');
    console.error = err0; routes = keep; Object.assign(p, { chain: null, skipping: null, guessed: null }); clearTimeout(p.timer); }
  // 넘긴 직후 받은 옛 곡의 대기열은 다시 쓰지 않는다 (셔플 중 이전 곡으로 돌아간 뒤에도 다음 곡이 바로 바뀌게)
  { const keep = { ...routes }, id = (n) => T(n).uri, shuf = { shuffle_state: true, context: null }; Object.assign(p, { chain: null, skipping: null, guessed: null, queued: null, nextReq: null, past: [] }); clearTimeout(p.timer);
    routes['GET /me/player/queue'] = { currently_playing: T(22), queue: [T(23)] }; routes['GET /me/player'] = playing(21, shuf); routes['POST /me/player/previous'] = routes['POST /me/player/next'] = () => null;
    await p.apply(playing(21, shuf)); await p.apply(playing(22, shuf)); await wait(30); clearTimeout(p.timer); p.s.progressMs = 0; p.s.at = Date.now();
    const back = p.prev(), seen = p.nextTracks(); await Promise.all([back, seen]); clearTimeout(p.timer); assert.equal(p.state().track.id, id(21));
    routes['GET /me/player/queue'] = { currently_playing: T(21), queue: [T(22), T(23)] }; await p.apply(playing(21, shuf)); await wait(30);
    assert.deepEqual([p.queued.for, p.queued.ids], [id(21), [id(22), id(23)]], '확인되면 대기열을 새로 받는다');
    const go = p.next(); assert.equal(p.state().track.id, id(22), '다음 곡이 바로 바뀐다'); await go;
    routes = keep; Object.assign(p, { skipping: null, guessed: null, queued: null, nextReq: null, past: [] }); clearTimeout(p.timer); }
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
  p.s.track = p.know({ ...p.s.track, id: T(1).uri }); // 화면과 Spotify가 같은 곡(곡1)일 때
  assert.deepEqual(await p.upNext(), [T(7), T(3), T(9)].map((t) => t.uri || t.id), '재생목록 순서대로 id를 돌려준다');
  // 화면은 이미 곡7로 넘겼는데 Spotify는 아직 곡1이라고 답할 때
  { const t0 = p.s.track; p.s.track = p.know({ ...t0, id: T(7).uri });
    assert.deepEqual(await p.upNext(), [T(3).uri, T(9).uri], '지금 곡이 다음 재생에 다시 나오지 않는다'); assert.equal(p.queued.for, T(7).uri); p.s.track = t0; }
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
