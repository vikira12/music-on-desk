// 구독 결제일 계산과 요금표. 날짜는 모두 'YYYY-MM-DD' (내 PC 기준 날짜)
(function (root) {
  'use strict';
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const utc = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const daysUntil = (date, today) => Math.round((utc(date) - utc(today)) / 86400000);
  const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(utc(s)).toISOString().slice(0, 10) === s;

  // 결제일이 지나면 다음 달로. 31일 결제는 짧은 달에 말일이 되었다가 다시 31일로 돌아온다
  function advance(sub, today) {
    const day = sub.day || Number(sub.date.slice(8));
    let { date, trial } = sub;
    while (daysUntil(date, today) < 0) {
      const [y, m] = date.split('-').map(Number);
      const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1;
      date = `${ny}-${pad(nm)}-${pad(Math.min(day, new Date(Date.UTC(ny, nm, 0)).getUTCDate()))}`;
      trial = false; // 무료 기간이 끝나면 일반 결제로
    }
    return { ...sub, day, date, trial };
  }
  // 아직 알리지 않은 가장 가까운 알림. 며칠 꺼져 있었어도 놓친 알림 하나는 보낸다
  function reminder(sub, today, done) {
    const left = daysUntil(sub.date, today);
    const step = (sub.trial ? [0, 1, 3, 7] : [0, 1, 3]).find((n) => left >= 0 && left <= n);
    if (step === undefined) return null;
    const key = `${sub.date}:${step}`;
    if (done === key) return null;
    const when = left === 0 ? '오늘' : left === 1 ? '내일' : `${left}일 뒤`;
    const price = sub.price.toLocaleString('ko-KR') + '원';
    return sub.trial
      ? { key, title: `${sub.name} 무료 체험이 ${when} 끝나요`, body: `그대로 두면 ${price}이 결제돼요. 계속 쓸지 확인해 보세요.` }
      : { key, title: `${sub.name} 결제일이 ${when}이에요`, body: `${price}이 결제될 예정이에요.` };
  }

  const CHECKED = '2026-12-16';
  // sure: 공식 페이지에서 확인한 정가. 나머지는 블로그·뉴스 기준
  const PRICES = [
    { name: '네이버플러스', plan: 'Spotify 포함', price: 4900 },
    { name: '멜론', plan: '모바일', price: 7590, sure: true }, { name: '멜론', plan: '스트리밍클럽', price: 8690, sure: true },
    { name: 'FLO', plan: '모바일', price: 7590 }, { name: '벅스', plan: '모바일', price: 7590 },
    { name: '지니', plan: '모바일', price: 8140, sure: true }, { name: '지니', plan: '전체 기기', price: 9240, sure: true },
    { name: 'Spotify', plan: '베이직', price: 8690, sure: true }, { name: 'Spotify', plan: '개인', price: 11990, sure: true },
    { name: 'Apple Music', plan: '개인', price: 8900, sure: true }, { name: 'YouTube Music', plan: '개인', price: 11990 }
  ].sort((a, b) => a.price - b.price);

  const api = { ymd, daysUntil, isDate, advance, reminder, PRICES, CHECKED };
  if (typeof module !== 'undefined') module.exports = api; else root.Subs = api;
})(globalThis);
