const assert = require('node:assert/strict');
const Hangul = require('../renderer/hangul'), Melon = require('../renderer/melon'), Subs = require('../renderer/subs');
const { matchSong } = require('../match');
(async () => {
  // 실제 멜론 DJ 플레이리스트에서 선택했을 때 나온 글자 그대로
  const real = '\t\n1\n\nHappy Xmas (War Is Over) (Ultimate Mix)\nJohn Lennon , Yoko Ono\nGIMME SOME TRUTH. (Deluxe)\n좋아요 90\n\n\n\n\n\n2\n\nSparks\nColdplay\nParachutes\n좋아요 12,544\n\n\n\n\n\n3\n\nLast Christmas\nWHAM!\nLast Christmas (Single)\n좋아요 4,994\n\n';
  assert.deepEqual(Melon.parseText(real), [{ title: 'Happy Xmas (War Is Over) (Ultimate Mix)', artist: 'John Lennon, Yoko Ono' }, { title: 'Sparks', artist: 'Coldplay' }, { title: 'Last Christmas', artist: 'WHAM!' }]);
  assert.deepEqual(Melon.parseText('번호\n곡정보\n앨범\n좋아요\n듣기\n5\n2002\nAnne-Marie\nSpeak Your Mind\n좋아요 1,000'), [{ title: '2002', artist: 'Anne-Marie' }]);
  assert.deepEqual(Melon.parseText('2002\nAnne-Marie\nSpeak Your Mind\n좋아요 1,000'), [{ title: '2002', artist: 'Anne-Marie' }]);
  assert.deepEqual(Melon.parseText('1. 밤편지 - 아이유\n좋은 날\t아이유\n그냥 글'), [{ title: '밤편지', artist: '아이유' }, { title: '좋은 날', artist: '아이유' }]);
  assert.equal(Melon.merge([{ title: 'A', artist: 'b' }], [{ title: 'a', artist: 'B' }, { title: 'C', artist: 'd' }]).length, 2);

  const lib = [['1', 'Magnetic', 'ILLIT'], ['2', '밤편지 (Live)', '아이유'], ['3', '밤편지', '아이유'], ['4', 'Through the Night', 'IU'], ['5', '좋은 날', 'IU'], ['6', 'Ditto', 'NewJeans'], ['7', 'Sparks - Remastered 2020', 'Coldplay']].map(([id, title, artist]) => ({ id, title, artist }));
  const m = (title, artist, list = lib) => matchSong(async () => list, { title, artist });
  assert.deepEqual([(await m('Magnetic', '아일릿(ILLIT)')).status, (await m('Magnetic', '아일릿(ILLIT)')).pick], ['ok', '1']);
  assert.equal((await m('밤편지', '아이유')).pick, '3');                       // 라이브 말고 원곡
  assert.equal((await m('밤편지', '아이유', [lib[1]])).status, 'check');        // 라이브뿐이면 확인 요청
  assert.equal((await m('좋은 날 (Feat. 누구)', '아이유')).status, 'check');     // 가수 표기가 다르면 확인 요청
  assert.equal((await m('좋은 날', '아이유')).cands[0].id, '5');
  assert.equal((await m('Sparks', 'Coldplay')).pick, '7');
  assert.equal((await m('전혀 없는 노래', '모르는 가수')).status, 'none');

  const s = { name: 'Spotify', price: 11990, date: '2027-01-31', trial: true };
  assert.equal(Subs.daysUntil('2027-01-01', '2026-12-31'), 1);
  assert.deepEqual([Subs.advance(s, '2027-02-01').date, Subs.advance(s, '2027-02-01').trial], ['2027-02-28', false]);
  assert.equal(Subs.advance(Subs.advance(s, '2027-02-01'), '2027-03-01').date, '2027-03-31');
  assert.equal(Subs.advance(s, '2027-01-31').date, '2027-01-31');
  assert.equal(Subs.reminder(s, '2027-01-20'), null);
  const r = Subs.reminder(s, '2027-01-26');
  assert.ok(r.title.includes('5일 뒤') && Subs.reminder(s, '2027-01-27', r.key) === null && Subs.reminder(s, '2027-01-28', r.key));
  assert.equal(Subs.reminder({ ...s, trial: false }, '2027-01-26'), null);
  assert.ok(!Subs.isDate('2027-02-30') && Subs.isDate('2028-02-29'));
  // Mac의 한글 입력기가 떨어뜨린 낱자 붙이기
  for (const [broken, whole] of [['하ㄴ글', '한글'], ['바ㅇ탄소년단', '방탄소년단'], ['우ㅓㄴ위', '원위'], ['오ㅐ', '왜'], ['으ㅣ자', '의자'], ['이ㄺ었다', '읽었다'], ['이ㄹㄱ었다', '읽었다'], ['꼬ㅊ길', '꽃길'], ['사랑', '사랑'], ['ㅋㅋㅋ', 'ㅋㅋㅋ'], ['하ㄸ', '하ㄸ'], ['한ㄱ', '한ㄱ'], ['BTS 보ㅁ', 'BTS 봄']]) assert.equal(Hangul.mend(broken), whole);
  // 입력기가 하는 대로 흉내 낸다: 둘째 낱자까지는 바로 넣고, 그다음부터는 조합한다. 칸의 글자 수는 입력기가 아는 것과 늘 같아야 한다
  const box = (value = '') => ({ value, selectionStart: value.length, setSelectionRange(a) { this.selectionStart = a; } });
  function write(i, direct, parts) {
    const start = i.value, seen = [], put = (text) => { i.value = text; i.selectionStart = text.length; };
    for (const c of direct) { put(start + c); Hangul.typed(i, { data: c, isComposing: false }); seen.push(Hangul.read(i)); }
    for (const p of parts) { const before = i.value; for (const c of p) { put(before + c); Hangul.typed(i, { data: c, isComposing: true }); seen.push(Hangul.read(i)); } const n = i.value.length; Hangul.settled(i); assert.deepEqual([i.value.length, i.selectionStart], [n, n]); seen.push(Hangul.read(i)); }
    return seen.join(' ');
  }
  assert.equal(write(box(), ['ㅎ', '하'], [['ㄴ'], ['ㄱ', '그', '글']]), 'ㅎ 하 한 한 한ㄱ 한그 한글 한글');
  assert.equal(write(box('BTS '), ['ㅇ', '우'], [['ㅓ'], ['ㄴ'], ['ㅇ', '위'], [' ']]), 'BTS ㅇ BTS 우 BTS 워 BTS 워 BTS 원 BTS 원 BTS 원ㅇ BTS 원위 BTS 원위 BTS 원위  BTS 원위 ');
  assert.equal(write(box(), ['ㅅ', '사'], [['ㄹ', '라', '랑'], ['ㅎ', '해']]), 'ㅅ 사 살 사라 사랑 사랑 사랑ㅎ 사랑해 사랑해');
  { const i = box(); write(i, ['ㅂ', '보'], [['ㅁ ']]); assert.equal(i.value, '봄 \u200b'); assert.equal(Hangul.read(i), '봄 '); Hangul.reset(); assert.equal(Hangul.read(i), '봄 '); }
  console.log('PASS  목록 읽기 · 곡 매칭 · 결제일 계산 · 한글 낱자 붙이기');
})().catch((e) => { console.error('FAIL ', e.message); process.exitCode = 1; });
