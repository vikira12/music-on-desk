// YouTube Music 페이지 내부를 읽는 확장의 adapter.js를 확인한다
const assert = require('node:assert/strict');
const { createAdapter } = require('../../extension/adapter');
const { page, plain, marked, wrapped, row, more } = require('./fixtures/ytm');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const tests = {
  '대기열의 두 항목 종류를 모두 읽는다'() {
    const q = createAdapter(page()).queue();
    assert.deepEqual(q.items.map((t) => [t.id, t.title, t.artist, t.durationMs]), [['a', '밤 산책', '하늘정원', 245000], ['b', '물결 소리', '윤슬', 3723000], ['c', '느린 오후', '하늘정원', 245000]]);
    assert.equal(q.items[0].cover, 'https://i.ytimg.com/vi/a/120.jpg');
    assert.equal(q.index, 0);
  },
  '선택된 번호가 옛 값이어도 재생 중인 곡으로 위치를 찾는다'() {
    assert.equal(createAdapter(page({ selected: 0, video: 'c' })).queue().index, 2);
    assert.equal(createAdapter(page({ selected: 0, video: 'b-mv' })).queue().index, 1, '짝으로 묶인 뮤직비디오를 재생 중');
    assert.equal(createAdapter(page({ selected: 2, video: '' })).queue().index, 2, '모르면 선택된 번호');
  },
  '같은 곡이 여러 번 있으면 선택된 자리를 믿는다'() { assert.equal(createAdapter(page({ items: [plain('x', '1'), plain('y', '2'), plain('x', '3')], selected: 2, video: 'x' })).queue().index, 2); },
  '번호가 옛 값이어도 페이지가 표시해 둔 자리를 먼저 믿는다'() {
    const items = () => [plain('x', '1'), plain('y', '2'), marked(plain('x', '3'), 'S3')], q = createAdapter(page({ items: items(), selected: 0, video: 'x' })).queue();
    assert.deepEqual([q.index, q.items[2].set, q.items[0].set], [2, 'S3', undefined]); assert.equal(createAdapter(page({ items: items(), selected: 0, video: 'x' })).state().track.title, '3');
    assert.equal(createAdapter(page({ items: items(), selected: 0, video: 'y' })).queue().index, 1, '표시가 늦으면 재생 중인 곡');
  },
  '읽을 수 없는 항목이 섞여도 번호가 밀리지 않는다'() {
    const w = page({ items: [plain('a', '1'), { somethingNew: {} }, plain('c', '3')], video: 'c' }), a = createAdapter(w), q = a.queue();
    assert.deepEqual([q.items.map((t) => t.id), q.items.map((t) => t.at), q.index], [['a', 'c'], [0, 2], 1]);
    a.playQueue({ index: 2, trackId: 'c' }); assert.deepEqual(w.log[0], { type: 'SET_INDEX', payload: 2 });
  },
  '지금 곡과 재생 위치'() {
    const w = page({ video: 'b-mv' }), s = createAdapter(w).state();
    assert.deepEqual([s.track.id, s.track.title, s.track.durationMs, s.track.cover, s.playing, s.positionMs], ['b', '물결 소리', 245000, 'https://i.ytimg.com/vi/b/544.jpg', true, 12500]);
    w.player.state = 2; assert.equal(createAdapter(w).state().playing, false);
    w.player.state = 3; assert.equal(createAdapter(w).state().playing, true, '잠깐 끊겨 받는 중');
    w.player.video = 'zz'; assert.deepEqual([createAdapter(w).state().track.id, createAdapter(w).state().track.title, createAdapter(w).state().track.artist], ['zz', '영상 제목', '영상 가수']);
    w.player.video = ''; assert.equal(createAdapter(w).state().track, null);
  },
  async '플레이리스트 목록'() {
    assert.deepEqual((await createAdapter(page()).lists()).map((l) => [l.id, l.name, l.count, l.liked]), [['LM', '좋아요 표시한 음악', null, true], ['PLwork', '작업할 때', 139, false], ['RDmix', '윤슬 10 라디오', null, false]]);
  },
  async '긴 플레이리스트는 끝까지 이어받고, 추천 곡은 빼고, 재생할 수 없는 곡은 표시해서 둔다'() {
    const w = page(), t = await createAdapter(w).listTracks('PLwork');
    assert.equal(t.length, 138); assert.deepEqual([t[137].id, t[137].off, t[136].off, t[3].set], ['v138', true, undefined, 'S3']);
    assert.deepEqual([t[0].id, t[0].title, t[0].artist, t[0].durationMs, t[136].id], ['v0', '곡 0', '하늘정원', 198000, 'v136']);
    assert.deepEqual(w.asked, [['/browse', { browseId: 'VLPLwork' }], ['/browse', { continuation: 'T1' }]]);
  },
  async '곡 목록을 한 묶음씩 준다'() {
    const w = page(), a = createAdapter(w), one = await a.listPage('PLwork'); assert.deepEqual([one.tracks.length, one.tracks[0].id, one.next, w.asked.length], [100, 'v0', 'T1', 1]);
    const two = await a.listPage('PLwork', one.next); assert.deepEqual([two.tracks.length, two.tracks[0].id, two.next], [38, 'v100', null]); assert.deepEqual(w.asked[1], ['/browse', { continuation: 'T1' }]);
    const end = createAdapter(page({ fetch: () => ({ responseContext: {} }) })); assert.deepEqual(await end.listPage('RDx', 'T'), { tracks: [], next: null }, '라디오의 끝'); await assert.rejects(end.listPage('RDx'), /shape/);
  },
  async '로그인하지 않았으면 그렇다고 알린다'() { const w = page({ loggedIn: false }); await assert.rejects(createAdapter(w).lists(), /^Error: login/); assert.equal(w.asked.length, 0); },
  async '같은 이어받기 표시가 거듭 와도 멈춘다'() {
    const w = page({ fetch: () => ({ onResponseReceivedActions: [{ appendContinuationItemsAction: { continuationItems: [row(1), more('SAME')] } }] }) });
    assert.equal((await createAdapter(w).listTracks('PLx')).length, 2);
  },
  async '라디오처럼 이어받다가 빈 응답이 오면 받은 데까지 준다'() {
    const w = page({ fetch: (u, b) => (b.browseId ? { contents: { musicPlaylistShelfRenderer: { contents: [row(1), more('T')] } } } : { responseContext: {}, trackingParams: '' }) });
    assert.equal((await createAdapter(w).listTracks('RDx')).length, 1);
  },
  async '모르는 꼴의 응답은 빈 목록이 아니라 오류'() {
    const a = createAdapter(page({ fetch: () => ({ contents: {} }) }));
    await assert.rejects(a.lists(), /shape/); await assert.rejects(a.listTracks('PLx'), /shape/);
  },
  '대기열에서 누른 자리로 넘어간다'() { const w = page(); assert.deepEqual(createAdapter(w).playQueue({ index: 2, trackId: 'c' }), { ok: true }); assert.deepEqual(w.log, [{ type: 'SET_INDEX', payload: 2 }]); },
  '같은 곡이 두 번 있으면 누른 자리, 밀렸으면 가장 가까운 같은 곡'() {
    const items = 'mnxopx'.split('').map((c) => plain(c, c)), go = (index, trackId, list = items) => { const w = page({ items: list }); const r = createAdapter(w).playQueue({ index, trackId }); return [r.ok, w.log[0]?.payload]; };
    assert.deepEqual(go(5, 'x'), [true, 5]); assert.deepEqual(go(2, 'x'), [true, 2]);
    assert.deepEqual(go(4, 'x'), [true, 5]); assert.deepEqual(go(1, 'x'), [true, 2]);
    assert.deepEqual(go(0, 'zz'), [false, undefined], '없으면 아무것도 틀지 않는다');
  },
  '한 곡만 틀어도 자동재생으로 이어질 곡을 다음 곡으로 보여 준다'() {
    const auto = () => [wrapped('r', 'r-mv', '이어질 곡 1', '윤슬', '3:00'), { automixPreviewVideoRenderer: {} }, plain('s', '이어질 곡 2')], items = () => [plain('a', '1'), plain('b', '2')];
    const q = createAdapter(page({ items: items(), auto: auto(), selected: 1, video: 'b' })).queue();
    assert.deepEqual([q.items.map((t) => t.id), q.items.map((t) => t.at), q.index], [['a', 'b', 'r', 's'], [0, 1, 2, 4], 1]);
    assert.deepEqual(createAdapter(page({ items: items(), auto: auto(), autoplay: false })).queue().items.map((t) => t.id), ['a', 'b'], '자동재생을 끄면 이어지지 않는다');
  },
  '자동재생 곡을 누르면 대기열로 옮긴 뒤 튼다'() {
    const auto = [plain('r', '1'), plain('s', '2'), plain('a', '3')], w = page({ items: [plain('a', '1'), plain('b', '2')], auto }), a = createAdapter(w);
    assert.deepEqual(a.playQueue({ index: 3, trackId: 's' }), { ok: true });
    assert.deepEqual(w.log, [{ type: 'SHIFT_AUTOPLAY_ITEMS', payload: [auto[1]] }, { type: 'SET_INDEX', payload: 2 }]);
    w.log.length = 0; a.playQueue({ index: 4, trackId: 'a' }); assert.deepEqual(w.log, [{ type: 'SHIFT_AUTOPLAY_ITEMS', payload: [auto[2]] }, { type: 'SET_INDEX', payload: 3 }], '대기열에도 있는 곡이면 누른 쪽을 튼다');
    w.log.length = 0; a.playQueue({ index: 1, trackId: 'b' }); assert.deepEqual(w.log, [{ type: 'SET_INDEX', payload: 1 }]);
  },
  '플레이리스트 재생에는 두 값만 넘긴다'() { const w = page(); createAdapter(w).playList({ listId: 'PLwork', trackId: 'v3', index: 3 }); assert.deepEqual(w.log, [{ watchEndpoint: { videoId: 'v3', playlistId: 'PLwork' } }]); },
  '두 번 든 곡은 누른 자리까지 알려 준다'() { const w = page(); createAdapter(w).playList({ listId: 'PLwork', trackId: 'v3', setId: 'S3' }); assert.deepEqual(w.log, [{ watchEndpoint: { videoId: 'v3', playlistId: 'PLwork', playlistSetVideoId: 'S3' } }]); },
  async '누른 뒤 소리가 나지 않으면 재생을 한 번 더 부른다'() {
    const w = page({ state: -1 }), a = createAdapter(w, { kick: 20 }); a.playQueue({ index: 1, trackId: 'b' }); await wait(50); assert.equal(w.log.at(-1), 'play');
    const p = page({ state: 1 }), b = createAdapter(p, { kick: 20 }); b.playQueue({ index: 1, trackId: 'b' }); await wait(50); assert.equal(p.log.length, 1);
  },
  '셔플과 반복을 읽고 바꾼다'() {
    const w = page(), a = createAdapter(w), now = () => { const s = a.state(); return [s.shuffle, s.repeat]; };
    assert.deepEqual(now(), [false, 'off']);
    a.shuffle(true); a.shuffle(true); assert.deepEqual([now()[0], w.log], [true, ['shuffle']], '이미 켜져 있으면 다시 누르지 않는다');
    a.shuffle(false); assert.equal(now()[0], false); w.log.length = 0;
    for (const m of ['all', 'one', 'off']) { a.repeat(m); assert.equal(now()[1], m); }
    assert.deepEqual(w.log, ['ALL', 'ONE', 'NONE'].map((payload) => ({ type: 'SET_REPEAT', payload }))); assert.throws(() => a.repeat('constructor'));
    assert.deepEqual([createAdapter(page({ drop: ['ytmusic-player-bar .shuffle'] })).can().shuffle, createAdapter(page({ drop: ['ytmusic-player-bar .shuffle'] })).can().repeat], [false, true], '셔플 단추가 없어져도 반복은 된다');
  },
  '음량과 음소거를 읽고 바꾼다'() {
    const w = page(), a = createAdapter(w), now = () => { const s = a.state(); return [s.volume, s.muted]; };
    assert.deepEqual(now(), [31, false]);
    a.volume(60); assert.deepEqual([now(), w.log], [[60, false], ['volume 60']]);
    a.mute(true); a.mute(true); assert.deepEqual([now(), w.log.slice(1)], [[60, true], ['mute']], '이미 꺼져 있으면 다시 누르지 않는다'); a.mute(false); assert.deepEqual(now(), [60, false]);
    a.volume(0); assert.deepEqual(now(), [60, true], '0이면 음소거'); a.volume(140.4); assert.deepEqual(now(), [100, false]); assert.throws(() => a.volume(NaN)); assert.deepEqual(now(), [100, false]);
    for (const drop of ['#volume-slider', 'ytmusic-player-bar .volume']) assert.equal(createAdapter(page({ drop: [drop] })).can().volume, false, drop);
    const x = page(); delete x.st.player; const b = createAdapter(x); assert.deepEqual([b.can().volume, b.state().track.id, b.state().volume, b.state().muted], [false, 'a', 0, false], '음량을 못 읽어도 곡은 보인다');
  },
  '전체 반복이면 처음으로 돌아가므로 자동재생 곡을 보여 주지 않는다'() {
    const w = page({ auto: [plain('r', '1')] }), a = createAdapter(w), n = () => a.queue().items.length;
    assert.equal(n(), 4); a.repeat('all'); assert.equal(n(), 3); a.repeat('one'); assert.equal(n(), 4);
  },
  async '누르고 바로 멈추면 다시 틀지 않는다'() {
    for (const go of [(a) => a.playQueue({ index: 1, trackId: 'b' }), (a) => a.playList({ listId: 'PLwork', trackId: 'v3' })]) { const w = page({ state: 2 }), a = createAdapter(w, { kick: 20 }); go(a); a.pause(); await wait(50); assert.equal(w.log.at(-1), 'pause'); }
  },
  async '창이 가려지면 기다리지 않고 바로 알린다'() {
    const w = page(), a = createAdapter(w, { settle: 20 }); let n = 0; const off = a.subscribe(() => n++), change = () => w.subs.forEach((f) => f());
    change(); change(); assert.equal(n, 0); await wait(50); assert.equal(n, 1, '보이는 창에서는 모아서 한 번'); change(); w.document.hidden = true; change(); assert.equal(n, 2); await wait(50); assert.equal(n, 2); off(); change(); assert.equal(n, 2);
  },
  '재생 조작'() { const w = page(), a = createAdapter(w); a.play(); a.pause(); a.next(); a.prev(); a.seek(61500); assert.deepEqual(w.log, ['play', 'pause', 'next', 'prev', 'seek 61.5']); },
  '기능을 따로 점검한다'() {
    const can = (o) => createAdapter(page(o)).can();
    assert.deepEqual(can(), { queue: true, playQueue: true, lists: true, playList: true, shuffle: true, repeat: true, volume: true });
    assert.deepEqual(can({ drop: ['#queue'] }), { queue: false, playQueue: false, lists: true, playList: true, shuffle: false, repeat: false, volume: false });
    const w = page(); w.els['ytmusic-app'].networkManager = undefined; assert.deepEqual(createAdapter(w).can(), { queue: true, playQueue: true, lists: false, playList: true, shuffle: true, repeat: true, volume: true });
    const x = page({ drop: ['#queue'] }); assert.deepEqual([createAdapter(x).queue(), createAdapter(x).state().track.title], [{ index: -1, items: [] }, '영상 제목'], '대기열이 깨져도 지금 곡은 나온다');
  },
  async '바뀐 것을 한꺼번에 모아 알리고, 그만둘 수 있다'() {
    const w = page(); let n = 0; const off = createAdapter(w, { settle: 10 }).subscribe(() => n++);
    for (const f of w.subs) { f(); f(); } w.player.on[0][1](1); w.videoEl.dispatchEvent(new Event('seeked')); await wait(30); assert.equal(n, 1);
    off(); assert.equal(w.subs.size + w.player.on.length, 0); w.videoEl.dispatchEvent(new Event('seeked')); await wait(30); assert.equal(n, 1);
  }
};
(async () => {
  let bad = 0;
  for (const [name, fn] of Object.entries(tests)) { try { await fn(); } catch (e) { bad++; console.error('FAIL ', name, '\n     ', e.message.split('\n').slice(0, 14).join('\n      ')); } }
  if (bad) process.exitCode = 1; else console.log(`PASS  YouTube Music 페이지 읽기 (${Object.keys(tests).length}개)`);
})();
