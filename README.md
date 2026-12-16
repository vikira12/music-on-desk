# music on desk

바탕화면 위에 항상 떠 있는 작은 Spotify 플레이어입니다. 소리는 Spotify 앱이 내고, 이 앱은 리모컨 역할을 합니다.

![Windows](https://img.shields.io/badge/Windows-11-informational)

- 초소형, 작은 바, 큰 카드 세 가지 크기와 LP·글래스·미니멀 스타일
- 재생, 검색, 좋아요, 플레이리스트 만들기·삭제, 곡 추가·빼기
- 멜론 곡 목록을 붙여넣어 Spotify 플레이리스트로 옮기기
- 구독료 비교와 결제일 알림
- 다른 앱을 쓰는 중에도 되는 단축키

## 필요한 것

- Windows 11 (다른 환경에서는 시험하지 않았습니다)
- [Node.js](https://nodejs.org) 22 이상
- Spotify **Premium** 계정과 Spotify 앱

## 설치

### 1. 내려받기

```powershell
git clone https://github.com/vikira12/music-on-desk.git
cd music-on-desk\app
npm install
copy config.example.json config.json
```

### 2. Spotify Client ID 넣기

1. [Spotify 개발자 대시보드](https://developer.spotify.com/dashboard)에서 **Create app**을 누릅니다.
2. Redirect URI에 `http://127.0.0.1:8888/callback`을 넣고, **Web API**를 체크한 뒤 저장합니다.
3. 앱 설정에 나오는 **Client ID**를 `config.json`에 넣습니다.

```json
{
  "spotifyClientId": "여기에 Client ID"
}
```

Client secret은 쓰지 않습니다. 어디에도 넣지 마세요. Client ID가 비어 있으면 가짜 곡으로 화면만 볼 수 있습니다.

### 3. 실행

```powershell
npm start        # 실행
npm run setup    # 바탕화면·시작 메뉴 아이콘과 자동 시작 설정 (한 번만)
```

화면의 **로그인**을 눌러 Spotify에 연결합니다. 로그인 정보는 그 PC에만 암호화해 저장하며, Spotify 규칙에 따라 6개월마다 다시 로그인해야 합니다.

## 다른 기기, 다른 계정

- **내 다른 PC:** 같은 Client ID를 넣고 같은 계정으로 로그인하면 됩니다. 구독 메모와 멜론에서 가져온 목록은 PC마다 따로 저장됩니다.
- **다른 사람:** 각자 자기 Client ID를 만드는 방법을 권합니다. 내 Client ID를 같이 쓰려면 대시보드의 **User Management**에 그 사람의 Spotify 이메일을 먼저 등록해야 하고, 인원 제한(5명)이 있습니다.

## 개발

```powershell
npm test         # 자동 점검 (가짜 데이터와 흉내 서버만 사용)
```

WSL에서는 `app/run.sh`를 쓰면 Windows 쪽으로 복사해 실행합니다(`./run.sh`, `./run.sh install`, `./run.sh test`).

| 위치 | 내용 |
|---|---|
| `design/` | 화면 디자인 원본 |
| `app/main.js` | 창, 트레이, 단축키, 알림 |
| `app/player/` | Spotify 연결(`spotify.js`)과 가짜 플레이어(`mock.js`) |
| `app/renderer/` | 화면 |

## 알아둘 점

- Spotify, 멜론과 관계없는 개인 프로젝트입니다. Spotify 로고와 이름은 Spotify AB의 상표이며 [디자인 가이드라인](https://developer.spotify.com/documentation/design)을 따릅니다.
- 글꼴 Pretendard는 SIL Open Font License 1.1을 따릅니다(`app/renderer/fonts/LICENSE.txt`).
- 요금표는 2026-12-16에 조사한 값이며 자동으로 바뀌지 않습니다.
