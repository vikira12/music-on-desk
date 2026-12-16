# 곁눈 — 플로팅 미니 음악 플레이어 (HTML/CSS 목업)

설치하지 않고 브라우저로 바로 열 수 있습니다.

| 파일 | 내용 |
|---|---|
| `index.html` | 전체 흐름 데모: 초소형 → 작은 바 → 큰 카드 → 패널. 눌러서 써 볼 수 있습니다 |
| `screens.html` | 모든 화면과 상태를 한 페이지에 모은 것. 스타일(LP·글래스·미니멀)과 테마(다크·라이트)를 바꿀 수 있습니다 |
| `player.css` | 디자인 토큰(CSS 변수), 컴포넌트, 애니메이션 전부 |
| `components.js` | 화면을 HTML 문자열로 만드는 함수 (`Gyeotnun.miniBar()`, `.card()`, `.library()`, `.search()`, `.settings()`, `.mini()`, `.miniPanels()`) |
| `app.js` | 데모용 상태 관리와 이벤트 처리 |
| `fonts/PretendardVariable.woff2` | Pretendard (SIL OFL) |

## Electron으로 옮길 때

- **창**: `frame: false`, `transparent: true`, `resizable: false`, `alwaysOnTop: true`.
  Windows 11에서는 `backgroundMaterial: 'acrylic'`을 함께 쓰면 글래스 스타일이 더 자연스럽습니다.
- **창 크기**: 화면마다 크기가 다르니 `view`가 바뀔 때 `win.setBounds()`로 맞춥니다.
  - 초소형 72×72(타일) / 64×64(LP)
  - 작은 바 360×72
  - 카드·패널 320×480
  - 그림자와 펼침 애니메이션이 잘리지 않도록 창은 사방 24px씩 크게 잡고, 투명 영역은 `win.setIgnoreMouseEvents(true, { forward: true })`로 클릭이 통과하게 합니다.
- **초소형에 마우스 올림**: 양옆 패널(약 180px씩)이 나와야 하므로 창을 그만큼 넓히거나, 패널을 별도 창으로 띄웁니다.
- **끌어서 이동**:
  - 바와 카드는 CSS의 `-webkit-app-region: drag`(버튼은 `no-drag`)로 이미 처리되어 있습니다.
  - 초소형은 누르기와 끌기를 구분해야 하므로 `app.js`처럼 5px 이상 움직였을 때만 끌기로 보고, `win.setPosition()`을 직접 호출합니다.
- **투명도 설정**: `BrowserWindow.setOpacity()`는 글자까지 흐려지니 쓰지 마세요. 루트에 `alpha-85 / alpha-70 / alpha-40` 클래스를 붙여 배경만 투명하게 합니다.
- **커버 색**: 커버에서 뽑은 색을 `.gp`의 `--cover`, `--cover2`에 넣으면 배경과 앰비언트 글로우가 따라 바뀝니다. 추출에 실패하면 `track-fail` 클래스(#191414)를 붙입니다.
- **움직임 줄이기**: `prefers-reduced-motion`을 켜면 애니메이션이 대부분 꺼집니다.

## Spotify 규칙 (목업에 반영됨)

- 앨범 커버는 자르거나 돌리거나 흐리게 하지 않으며, 위에 아무것도 올리지 않습니다. 모서리는 작게 4px, 크게 8px입니다.
- LP 디스크가 도는 효과는 커버 *뒤*의 판에만 들어갑니다.
- 좋아요 아이콘은 "+"이며, 누르면 체크 표시(추가됨)로 바뀝니다.
- 긴 곡명은 마우스를 올리면 왕복 스크롤로 전체가 보입니다.
- Spotify 로고 자리는 점선 플레이스홀더입니다. 실제 로고는 Spotify 디자인 가이드에서 받아 넣으세요. 아이콘은 21px 이상, 전체 로고는 70px 이상입니다.
- 커버도 지금은 그라데이션 플레이스홀더입니다. 실제 앱에서는 `.cover` 안에 `<img>`를 넣으면 됩니다.
