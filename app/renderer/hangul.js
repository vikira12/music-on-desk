// Mac의 한글 입력기가 떨어뜨린 낱자를 앞 글자에 붙인다(하ㄴ글 → 한글)
// 입력기는 로그인한 뒤 처음 보는 앱에서 글자를 바로 넣고 되읽어 본다. Chromium은 그때 옛 글을 돌려주므로, 입력기는 넣지 못한 줄 알고 셋째 낱자부터 방식을 바꾸면서 새 글자로 시작한다. 로그인할 때마다 첫 낱말에서 한 번 일어난다
(function (root) {
  'use strict';
  const VOWELS = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ', FINALS = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'; // 유니코드의 차례
  const PAIRS = { ㅗㅏ: 'ㅘ', ㅗㅐ: 'ㅙ', ㅗㅣ: 'ㅚ', ㅜㅓ: 'ㅝ', ㅜㅔ: 'ㅞ', ㅜㅣ: 'ㅟ', ㅡㅣ: 'ㅢ', ㄱㅅ: 'ㄳ', ㄴㅈ: 'ㄵ', ㄴㅎ: 'ㄶ', ㄹㄱ: 'ㄺ', ㄹㅁ: 'ㄻ', ㄹㅂ: 'ㄼ', ㄹㅅ: 'ㄽ', ㄹㅌ: 'ㄾ', ㄹㅍ: 'ㄿ', ㄹㅎ: 'ㅀ', ㅂㅅ: 'ㅄ' };

  // 글자 c에 낱자 j를 붙인 글자. 붙일 수 없으면 ''
  function join(c, j) {
    const n = c.charCodeAt(0) - 0xac00;
    if (!(n >= 0 && n < 11172)) return '';
    const f = n % 28, v = Math.floor(n / 28) % 21, both = PAIRS[(f ? FINALS[f] : VOWELS[v]) + j];
    const more = f ? (both ? FINALS.indexOf(both) - f : 0) : both ? (VOWELS.indexOf(both) - v) * 28 : Math.max(0, FINALS.indexOf(j));
    return more ? String.fromCharCode(0xac00 + n + more) : '';
  }
  const mend = (text) => [...text].reduce((done, c) => { const one = done && join(done.at(-1), c); return one ? done.slice(0, -1) + one : done + c; }, '');

  // 붙여서 줄어든 자리를 채우는 보이지 않는 글자. 글자 수가 달라지면 입력기가 자리를 잘못 알아 다음 글자를 깨뜨린다
  const GAP = '\u200b', bare = (text) => text.replaceAll(GAP, '');
  let loose = null; // 입력기가 조합하지 않고 바로 넣은 글자의 칸과 자리. 바로 뒤에 이어지는 낱자는 떨어진 것이다

  // 칸 i에 글자가 들어올 때마다
  function typed(i, e) { if (!e.isComposing && /^[ㄱ-ㅣ가-힣]$/.test(e.data || '')) loose = { i, at: i.selectionStart - 1 }; }
  // 조합이 끝날 때마다
  function settled(i) {
    if (loose?.i !== i) return;
    const { at } = loose, to = i.selectionStart, was = i.value.slice(at, to), now = mend(bare(was));
    if (now.length < bare(was).length) { i.value = i.value.slice(0, at) + now.padEnd(was.length, GAP) + i.value.slice(to); i.setSelectionRange(to, to); }
    if (now.length !== 1) loose = null;
  }
  // 칸에 쓴 글. 아직 조합 중인 낱자도 붙여서 읽는다
  function read(i) {
    if (loose?.i !== i) return bare(i.value);
    const to = i.selectionStart;
    return bare(i.value.slice(0, loose.at) + mend(bare(i.value.slice(loose.at, to))) + i.value.slice(to));
  }
  const reset = () => { loose = null; };

  const api = { mend, typed, settled, read, reset };
  if (typeof module !== 'undefined') module.exports = api; else root.Hangul = api;
})(globalThis);
