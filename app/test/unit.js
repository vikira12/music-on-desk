const assert = require('node:assert/strict');
const Melon = require('../renderer/melon'), Subs = require('../renderer/subs');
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
  console.log('PASS  목록 읽기 · 곡 매칭 · 결제일 계산');
})().catch((e) => { console.error('FAIL ', e.message); process.exitCode = 1; });
