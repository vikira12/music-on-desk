// 커버에서 배경용 색 두 개를 고른다. 흐릿한 색보다 또렷하고 넓은 색을 우선한다
function pick(bitmap) { // BGRA
  const bins = new Map();
  for (let i = 0; i < bitmap.length; i += 4) {
    const b = bitmap[i], g = bitmap[i + 1], r = bitmap[i + 2], k = (r >> 5) << 6 | (g >> 5) << 3 | b >> 5;
    const x = bins.get(k) || [0, 0, 0, 0]; x[0] += r; x[1] += g; x[2] += b; x[3]++; bins.set(k, x);
  }
  const list = [...bins.values()].map(([r, g, b, n]) => {
    const c = [r / n, g / n, b / n], max = Math.max(...c), min = Math.min(...c), light = (max + min) / 510;
    return { c, score: n * (0.15 + (max ? (max - min) / max : 0)) * (light < 0.08 || light > 0.94 ? 0.2 : 1) };
  }).sort((a, b) => b.score - a.score);
  if (!list.length) return null;
  const far = list.find((x) => Math.hypot(...x.c.map((v, i) => v - list[0].c[i])) > 70) || list[0];
  return [list[0], far].map((x) => '#' + x.c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''));
}
module.exports = { pick };
