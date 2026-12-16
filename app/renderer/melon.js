// 멜론 웹에서 복사한 내용(HTML 또는 글자)에서 곡명과 가수를 뽑는다. 화면과 테스트에서 함께 쓴다.
(function (root) {
  'use strict';
  const clean = (s) => String(s || '').replace(/[ \s]+/g, ' ').trim();

  function parseHtml(html, Parser = root.DOMParser) {
    if (!html || !Parser) return [];
    const doc = new Parser().parseFromString(html, 'text/html');
    const songs = [];
    for (const tr of doc.querySelectorAll('tr')) {
      const links = [...tr.querySelectorAll('a')];
      const title = links.find((a) => /playSong/.test(a.getAttribute('href') || '') || / 재생$/.test(a.title));
      if (!title || !clean(title.textContent)) continue;
      const artists = links.filter((a) => /goArtistDetail|artistId=/.test(a.getAttribute('href') || '') || (a.closest('.rank02') && / 페이지 이동$/.test(a.title)));
      songs.push({ title: clean(title.textContent), artist: [...new Set(artists.map((a) => clean(a.textContent)).filter(Boolean))].join(', ') });
    }
    return songs;
  }

  function parseText(text) {
    const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const isLike = (l) => /^좋아요\s*(총건수)?\s*[\d,]+\+?$/.test(clean(l));
    const songs = [];
    if (lines.some(isLike)) {
      // 멜론 표: 번호 / 곡명 / 가수 / 앨범 / 좋아요 수
      let block = [];
      for (const raw of lines) {
        const l = clean(raw);
        if (!isLike(l)) { block.push(l); continue; }
        if (block.length > 3) block = block.slice(-4); // 앞에 딸려온 표 머리글 제거
        if (block.length === 4) block.shift();         // 번호. '2002' 같은 숫자 곡명은 남는다
        if (block.length >= 2) songs.push({ title: block[0], artist: block[1].replace(/ , /g, ', ') });
        block = [];
      }
      return songs;
    }
    // 직접 적은 목록: "곡명 - 가수" 또는 탭으로 구분
    for (const l of lines) {
      const m = l.includes('\t') ? l.split('\t').map(clean).filter(Boolean) : l.split(/\s+[-–—]\s+/).map(clean);
      if (m.length > 2 && /^\d+$/.test(m[0])) m.shift();
      if (m.length < 2) continue;
      songs.push(l.includes('\t') ? { title: m[0], artist: m[1] } : { title: m.slice(0, -1).join(' - ').replace(/^\d{1,3}[.)]\s+/, ''), artist: m.at(-1) });
    }
    return songs;
  }

  const key = (s) => (s.title + '|' + s.artist).toLowerCase();
  function merge(old, add) {
    const seen = new Set(old.map(key)), out = old.slice();
    for (const s of add) if (!seen.has(key(s))) { seen.add(key(s)); out.push(s); }
    return out;
  }
  function parse({ html, text }) {
    const h = parseHtml(html);
    return merge([], h.length ? h : parseText(text));
  }
  const api = { parse, parseHtml, parseText, merge };
  if (typeof module !== 'undefined') module.exports = api; else root.Melon = api;
})(globalThis);
