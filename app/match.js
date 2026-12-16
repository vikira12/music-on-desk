// 멜론 곡 하나를 플레이어의 검색 결과와 맞춰 본다.
// ok: 자동으로 확정 / check: 후보는 있지만 확인 필요 / none: 못 찾음
const FEAT = /[([]\s*(feat|ft|with|prod)\b[^)\]]*[)\]]|\s(feat|ft)\.\s.*$/gi;
const squash = (s) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const full = (t) => squash(t.replace(FEAT, ''));
const bare = (t) => squash(t.replace(FEAT, '').replace(/[([][^)\]]*[)\]]/g, '').replace(/\s[-–]\s.*$/, '')) || full(t);

// 원곡과 다른 녹음. 한쪽에만 있으면 자동으로 확정하지 않는다
const VERSIONS = [/\blive\b|라이브/i, /remix|리믹스/i, /\binst(\.|rumental)?\b|반주/i, /acoustic|어쿠스틱/i, /\bmr\b/i, /sped ?up/i, /slowed/i, /karaoke|노래방/i, /\bcover\b|커버/i, /japanese|일본어/i, /english|영어/i, /piano|피아노/i];
const versions = (t) => VERSIONS.map((r) => r.test(t)).join();

// '아일릿(ILLIT)' → 아일릿, ILLIT
function names(artist) {
  const out = new Set();
  for (const a of artist.split(/\s*[,&]\s*/)) for (const part of [a, a.replace(/\([^)]*\)/g, ''), ...(a.match(/\(([^)]*)\)/g) || [])]) { const s = squash(part); if (s) out.add(s); }
  return out;
}
function dice(a, b) {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const grams = (s) => Array.from({ length: s.length - 1 }, (_, i) => s.slice(i, i + 2));
  const left = grams(b), total = a.length + b.length - 2;
  let n = 0;
  for (const g of grams(a)) { const i = left.indexOf(g); if (i >= 0) { n++; left.splice(i, 1); } }
  return 2 * n / total;
}
function score(song, t) {
  const title = full(song.title) === full(t.title) ? 1 : bare(song.title) === bare(t.title) ? 0.9 : dice(bare(song.title), bare(t.title)) * 0.8;
  const mine = names(song.artist), artist = [...names(t.artist)].some((n) => mine.has(n));
  const same = versions(song.title) === versions(t.title);
  return { sure: title >= 0.9 && artist && same, value: title * 0.6 + (artist ? 0.4 : 0) - (same ? 0 : 0.15) };
}

async function matchSong(search, song) {
  const found = new Map();
  const base = song.title.replace(FEAT, '').replace(/[([][^)\]]*[)\]]/g, '').trim() || song.title;
  const first = song.artist.split(',')[0].replace(/\([^)]*\)/g, '').trim();
  // 정확한 검색부터 점점 넓게. 확실한 곡이 나오면 멈춘다
  for (const q of new Set([`${song.title} ${first}`, `${base} ${first}`, base].map((x) => x.trim()))) {
    for (const t of await search(q)) if (!found.has(t.id)) found.set(t.id, { t, ...score(song, t) });
    if ([...found.values()].some((x) => x.sure)) break;
  }
  const ranked = [...found.values()].sort((a, b) => b.sure - a.sure || b.value - a.value);
  const cands = ranked.filter((x) => x.value >= 0.35).slice(0, 4).map((x) => x.t);
  const sure = ranked[0]?.sure;
  return { status: sure ? 'ok' : cands.length ? 'check' : 'none', pick: sure ? cands[0].id : null, cands };
}
module.exports = { matchSong };
