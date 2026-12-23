// 투명 창 하나의 크기는 고정하고, 그 안에서 플레이어 위치(ox, oy)를 정한다.
// 창 크기를 화면마다 바꾸면 Windows에서 깜빡이기 때문. 모든 값은 CSS px, scale은 설정의 '크기'.
const M = 24, MINI = 72, GAP = 12, PAN_L = 196, PAN_R = 276, PAN_H = 236, BAR = 360, CARD_H = 480, EDGE = 8;
const WIN = { width: M + PAN_L + GAP + MINI + GAP + PAN_R + M, height: 620 };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// anchor: 초소형 타일(72×72)의 화면 좌표. flip: 바·카드가 왼쪽으로 펼쳐짐
function compute(anchor, flip, area, scale) {
  const left = area.x, right = area.x + area.width, top = area.y, bottom = area.y + area.height;
  const x = clamp(anchor.x, left, right - MINI * scale);
  const y = clamp(anchor.y, top, bottom - MINI * scale);
  const side = flip ? 'end' : (x - (GAP + PAN_L + EDGE) * scale < left ? 'start' : 'mid');
  const ox = { end: WIN.width - M - MINI, start: M, mid: M + PAN_L + GAP }[side];
  // 카드가 화면 아래로 넘치는 만큼 위로 올림
  const cardUp = clamp((y - bottom) / scale + CARD_H + EDGE, 0, CARD_H - MINI + EDGE);
  const panTop = clamp(MINI / 2 - PAN_H / 2, (top - y) / scale + 4, (bottom - y) / scale - PAN_H - 4);
  const oy = Math.max(M + cardUp, M - Math.min(0, panTop));
  return {
    anchor: { x, y }, flip, side, ox, oy, cardUp, panTop,
    bounds: { x: Math.round(x - ox * scale), y: Math.round(y - oy * scale), width: Math.round(WIN.width * scale), height: Math.round(WIN.height * scale) }
  };
}

// 내용 상자(화면 좌표)에서 anchor와 flip을 되구한다: 오른쪽 끝이면 반전
function fromBox(box, area, scale) {
  const flip = box.x + (BAR + EDGE) * scale > area.x + area.width;
  return { flip, anchor: { x: flip ? box.x + box.width - MINI * scale : box.x, y: box.y } };
}

function clampBox(box, area) {
  return { ...box, x: clamp(box.x, area.x, area.x + area.width - box.width), y: clamp(box.y, area.y, area.y + area.height - box.height) };
}
// 가로 바 모드에서는 뒤집지 않는다: 화면 오른쪽 끝이면 바 전체가 들어가도록 왼쪽으로 밀어 넣어 앨범 커버가 항상 왼쪽에 있게 한다
function unflip(anchor, flip, area, scale) {
  const x = flip ? anchor.x + (MINI - BAR) * scale : anchor.x; // 뒤집힌 상태의 anchor는 오른쪽 끝 타일이라 바의 왼쪽 끝으로 환산
  // 오른쪽 끝 타일에서 펼친 바는 타일의 오른쪽 끝에 맞춘 그 자리에 둔다. 여백(EDGE)만큼 다시 밀면 펼쳐진 뒤에 창이 한 번 더 움직여 튀어 보인다
  return { flip: false, anchor: { x: clamp(x, area.x, area.x + area.width - (BAR + (flip ? 0 : EDGE)) * scale), y: anchor.y } };
}

module.exports = { compute, fromBox, clampBox, unflip, WIN, MINI };
