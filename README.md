# music on desk

바탕화면 위에 항상 떠 있는 작은 Spotify 플레이어입니다. 소리는 Spotify 앱이 내고, 이 앱은 리모컨 역할을 합니다. YouTube Music도 조종할 수 있습니다.

![Windows](https://img.shields.io/badge/Windows-11-informational) ![Ubuntu](https://img.shields.io/badge/Ubuntu-시험_중-orange) ![Fedora](https://img.shields.io/badge/Fedora-시험_중-orange)

![문서 창 위에 떠 있는 초소형, 작은 바, 큰 카드](docs/hero.png)

- 초소형, 작은 바, 큰 카드 세 가지 크기와 LP·글래스·미니멀 스타일
- 재생, 검색, 좋아요, 플레이리스트 만들기·삭제, 곡 추가·빼기
- 플레이리스트 안 곡 정렬과 정렬한 순서대로 재생, 끌어서 플레이리스트 순서 바꾸기
- 멜론 곡 목록을 붙여넣어 Spotify 플레이리스트로 옮기기
- 구독료 비교와 결제일 알림
- 다른 앱을 쓰는 중에도 되는 단축키 (재생·멈춤, 이전·다음 곡, 음량, 접기·펼치기)
- YouTube Music 리모컨 ([아래 설명](#youtube-music))

## 화면

**스타일 세 가지.** 배경색은 앨범 커버에 맞춰 바뀌고, 라이트·다크 테마를 고를 수 있습니다.

![LP, 글래스, 미니멀 스타일의 큰 카드](docs/styles.png)

**마우스만 올리면 플레이리스트.** 초소형이나 작은 바의 커버에 마우스를 올리면 플레이리스트와 다음 곡이 펼쳐집니다.

![초소형 양옆에 펼쳐진 플레이리스트와 곡 목록](docs/playlists.png)

**곡 정렬, 멜론에서 옮기기, 구독 관리.**

![곡 정렬, 멜론 가져오기, 구독료 화면](docs/features.png)

화면 속 곡과 커버는 데모용으로 지어낸 것입니다.

## 내려받기

| 운영체제 | 파일 | 상태 |
|---|---|---|
| **Windows 11** | [`music-on-desk-…-windows-x64.zip`](https://github.com/vikira12/music-on-desk/releases/latest) | 사용 중 |
| **Ubuntu** | [`music-on-desk-…-linux-x64.tar.gz`](https://github.com/vikira12/music-on-desk/releases/latest) | 시험 중 (Ubuntu 24 GNOME X11에서 써 봄) |
| **Fedora** | [`music-on-desk-…-1.x86_64.rpm`](https://github.com/vikira12/music-on-desk/releases/latest) | 시험 중 (Fedora 44·45에 설치해 가상 화면에서 켜지는 것까지 확인) |

Spotify **Premium** 계정과 Spotify 앱이 필요합니다.

### 1. Client ID 만들기 (공통)

1. [Spotify 개발자 대시보드](https://developer.spotify.com/dashboard)에서 **Create app**을 누릅니다.
2. Redirect URI에 `http://127.0.0.1:8888/callback`을 넣고, **Web API**를 체크한 뒤 저장합니다.
3. 앱 설정에 나오는 **Client ID**를, 압축을 푼 폴더의 `config.json`에 넣습니다. Fedora용 rpm은 `/etc/music-on-desk/config.json`에 넣습니다.

```json
{
  "spotifyClientId": "여기에 Client ID"
}
```

Client secret은 쓰지 않습니다. 어디에도 넣지 마세요. Client ID가 비어 있으면 Spotify 없이 YouTube Music 리모컨으로만 쓸 수 있습니다.

### 2-A. Windows

`music on desk.exe`를 실행하고 **로그인**을 누릅니다. 서명하지 않은 프로그램이라 Windows가 경고를 띄울 수 있습니다.

바탕화면·시작 메뉴 아이콘과 자동 시작은 그 폴더의 PowerShell에서 한 번만 설정합니다.

```powershell
& ".\music on desk.exe" --install
```

### 2-B. Ubuntu

```bash
tar xzf music-on-desk-*-linux-x64.tar.gz && cd music-on-desk-*-linux-x64
# 최근 Ubuntu는 Electron의 보안 샌드박스를 막으므로 한 번 허용해 줍니다
sudo chown root:root chrome-sandbox && sudo chmod 4755 chrome-sandbox
./start.sh              # 실행
./start.sh --install    # 앱 목록 아이콘과 자동 시작 (한 번만)
```

### 2-C. Fedora

```bash
sudo dnf install ./music-on-desk-*.x86_64.rpm
sudo nano /etc/music-on-desk/config.json    # Client ID 넣기. 업데이트해도 그대로 남습니다
music-on-desk                                # 실행. 앱 목록에도 music on desk가 생깁니다
```

보안 샌드박스 허용은 설치할 때 함께 되므로 따로 할 것이 없습니다. 자동 시작은 앱의 설정에서 켜고, 아래 단축키 명령은 `music-on-desk --toggle`처럼 씁니다. 새 버전은 같은 명령으로 새 rpm을 설치하면 되고, 지울 때는 `sudo dnf remove music-on-desk`입니다. 서명하지 않은 꾸러미라 dnf가 서명 확인을 건너뛰었다고 알려 줍니다.

Fedora의 실제 바탕화면(GNOME Wayland)에서는 아직 써 보지 못했습니다. 써 보고 되는지, 안 되는지 [이슈](https://github.com/vikira12/music-on-desk/issues)로 알려 주시면 고치겠습니다.

로그인 정보는 그 PC에만 암호화해 저장하며, Spotify 규칙에 따라 6개월마다 다시 로그인해야 합니다.

### Ubuntu·Fedora에서 다른 점

- **단축키:** Wayland에서는 다른 앱을 쓰는 중에 앱 단축키가 안 될 수 있습니다. 앱을 켜 둔 채 **설정 → 키보드 → 사용자 지정 단축키**에 아래 명령을 등록하세요. `--toggle` 대신 `--next`, `--prev`, `--fold`, `--volup`, `--voldown`도 됩니다.
  ```
  /압축을/푼/위치/start.sh --toggle
  ```
- **로그인 저장:** `gnome-keyring`으로 암호화합니다. 없으면 켤 때마다 로그인해야 합니다.
- **화면:** 바깥 그림자가 없고, 누르면 다른 창처럼 포커스를 가져갑니다.

## YouTube Music

YouTube Music에서 곡을 틀면 music on desk가 그 곡을 보여 주고 조종합니다. music on desk에 따로 로그인하거나 설정할 것은 없습니다. 연결되는 조건이 [Windows](#windows)와 [Linux](#linux)에서 다릅니다.

> **시험 중:** 만든 사람이 YouTube Music 구독이 없어 실제 YouTube Music으로는 아직 확인하지 못했습니다. Windows는 흉내 낸 재생 상태로, Linux는 실제 Chrome·Firefox에 흉내 낸 페이지를 띄워 시험했습니다. 써 보고 되는지, 안 되는지 [이슈](https://github.com/vikira12/music-on-desk/issues)로 알려 주시면 고치겠습니다.

### Windows

YouTube Music을 **앱으로 설치**해 두고 거기서 곡을 틉니다.

1. Chrome이나 Edge에서 `music.youtube.com`을 엽니다.
2. Chrome은 주소창 오른쪽의 설치 아이콘(또는 ⋮ → 전송, 저장, 공유 → 페이지를 앱으로 설치), Edge는 ⋯ → 앱 → 이 사이트를 앱으로 설치를 누릅니다.
3. 설치된 YouTube Music 창에서 곡을 틉니다.

**브라우저 탭으로 들으면 연결되지 않습니다.** 탭은 브라우저 전체가 한 덩어리로 잡혀 YouTube Music인지 알 수 없기 때문입니다.

### Linux

| 듣는 곳 | 연결 |
|---|---|
| **Firefox** 탭 | 됩니다. `music.youtube.com`에서 곡을 틀면 됩니다. (사생활 보호 창은 안 됨) |
| **Chrome 계열**의 탭, 설치한 YouTube Music 앱(PWA) | 됩니다. 다른 사이트의 소리도 함께 잡힙니다. (아래) |
| **Chrome 계열** 전용 창 | 아래 명령으로 띄우면 됩니다. YouTube Music만 잡힙니다. |

Flatpak으로 설치한 브라우저도 똑같이 연결됩니다.

Chrome 계열 브라우저(Chrome, Chromium, Brave, Edge, Vivaldi, Opera)는 브라우저 전체를 한 덩어리로 알려 주고 어느 사이트나 앱인지는 알려 주지 않습니다. 그래서 그 브라우저에서 나는 **다른 사이트의 소리도 YouTube Music으로 보이고**, 거기서 재생을 시작하면 화면이 그쪽으로 넘어갑니다.

YouTube Music만 연결하고 싶으면 설정 맨 아래의 **Chrome 탭·앱도 연결**을 끄고, 아래처럼 프로필을 따로 둔 전용 창에서 들으세요. 처음 한 번은 그 창에서 YouTube Music에 로그인해야 합니다. Opera는 이런 전용 창을 지원하지 않습니다.

```bash
google-chrome --user-data-dir="$HOME/.config/youtube-music" --app=https://music.youtube.com
```

Flatpak으로 설치한 Chrome은 이 명령을 씁니다.

```bash
flatpak run --command=sh com.google.Chrome -c 'chrome --user-data-dir="$XDG_CONFIG_HOME/youtube-music" --app=https://music.youtube.com & wait'
```

다른 브라우저는 `com.google.Chrome`과 `chrome`을 그 브라우저의 앱 id와 명령으로 바꾸세요. Brave는 `com.brave.Browser`와 `brave`, Edge는 `com.microsoft.Edge`와 `edge`, Vivaldi는 `com.vivaldi.Vivaldi`와 `vivaldi`입니다. 명령 끝의 `& wait`을 빼면 평소 쓰는 창과 시스템에 알리는 이름이 같아져서, 둘 중 먼저 소리를 낸 쪽만 연결됩니다.

전용 창에서 연 링크처럼 같은 프로필로 다른 사이트를 재생하면 그것도 YouTube Music으로 보입니다.

### 되는 것과 안 되는 것

| 되는 것 | 안 되는 것 |
|---|---|
| 곡 제목·가수·커버 보기, 재생·멈춤, 이전·다음 곡, 재생 위치 옮기기, 재생 단축키 | 플레이리스트 보기, 검색, 좋아요, 셔플·반복, 음량 |

- YouTube Music에는 다른 앱이 재생을 조종하는 공식 방법이 없습니다. 그래서 앱이나 브라우저가 운영체제에 알려 주는 재생 정보(Windows의 미디어 제어, Linux의 MPRIS)를 받아 씁니다. 안 되는 것들은 YouTube Music 창에서 하면 됩니다.
- Spotify와 YouTube Music 가운데 **방금 재생을 시작한 쪽**을 보여 줍니다. 둘 다 켜져 있으면 곡 정보 옆의 표시를 눌러 바꿀 수 있습니다. 이 앱에서 Spotify 곡을 틀면 YouTube Music은 멈춥니다.
- Windows에서는 처음 켤 때 Windows에 들어 있는 C# 컴파일러로 작은 도우미 프로그램(`app/player/smtc.cs`)을 한 번 만들어 씁니다. 메모리는 30MB쯤 씁니다.
- Spotify Client ID 없이 YouTube Music만 써도 됩니다. YouTube Music을 틀지 않는 동안에는 곡을 틀어 달라는 안내가 보입니다.

## 다른 기기, 다른 계정

- **내 다른 PC:** 같은 Client ID를 넣고 같은 계정으로 로그인하면 됩니다. 구독 메모와 멜론에서 가져온 목록은 PC마다 따로 저장됩니다.
- **다른 사람:** 각자 자기 Client ID를 만드는 방법을 권합니다. 내 Client ID를 같이 쓰려면 대시보드의 **User Management**에 그 사람의 Spotify 이메일을 먼저 등록해야 하고, 인원 제한(5명)이 있습니다.

## 소스로 실행하기

[Node.js](https://nodejs.org) 22 이상이 필요합니다. Windows와 Linux가 같은 코드를 씁니다.

```bash
git clone https://github.com/vikira12/music-on-desk.git
cd music-on-desk/app
npm install
npx install-electron
# config.example.json을 config.json으로 복사하고 Client ID를 넣은 뒤
npm start
npm test         # 자동 점검 (가짜 데이터와 흉내 서버만 사용)
```

`./release.sh`(Linux·WSL)는 운영체제별 배포 파일을 `dist/`에 만듭니다. Fedora용 rpm은 `rpmbuild`가 있을 때만 만듭니다(Ubuntu: `sudo apt install rpm`).

Windows의 Git Bash나 WSL에서는 `app/run.sh`를 쓰면 Windows 쪽으로 복사해 실행합니다(`./run.sh`, `./run.sh install`, `./run.sh test`).

| 위치 | 내용 |
|---|---|
| `design/` | 화면 디자인 원본 |
| `app/main.js` | 창, 트레이, 단축키, 알림 |
| `app/desktop.js` | Windows·Linux별 아이콘과 자동 시작 |
| `app/player/` | Spotify 연결(`spotify.js`), YouTube Music 리모컨(`ytmusic.js`, Windows는 `smtc.js`·`smtc.cs`, Linux는 `ytmpris.js`), 둘을 묶는 `hub.js`, Client ID가 없을 때의 빈 플레이어(`none.js`), 자동 점검용 가짜 플레이어(`mock.js`, `GYEOTNUN_DEMO=1`로 켜면 볼 수 있음) |
| `app/renderer/` | 화면 |
| `release/` | 배포 파일에 넣는 안내문과 실행 스크립트, rpm 설계도(`music-on-desk.spec`) |

## 만든 사람

| 사람 | 한 일 |
|---|---|
| [vikira12](https://github.com/vikira12) | 앱 기획과 개발, 화면 디자인, Spotify 연결, 멜론 가져오기, 구독 알림, YouTube Music 리모컨(Windows), 음량 단축키, Windows·Linux 지원과 배포 |
| [yunho09](https://github.com/yunho09) | Linux(GNOME) 창 동작 개선, 곡 정렬, 플레이리스트 순서 바꾸기, 가로 바 목록, 긴 플레이리스트 읽기, 바 셔플 버튼, 로그인 유지 보강, 재생 중 GPU 사용 줄이기, 정렬한 순서대로 재생, 실제 다음 곡 표시, 곡 넘김 반응 개선, 초소형 멈춤 버튼, 버튼 클릭 씹힘 수정, 재생 오류 대처, Linux 요청 줄이기, 정렬 재생 중 목록 이탈 수정, Linux에서 YouTube Music 조종 ([PR #1](https://github.com/vikira12/music-on-desk/pull/1), [PR #2](https://github.com/vikira12/music-on-desk/pull/2), [PR #3](https://github.com/vikira12/music-on-desk/pull/3), [PR #4](https://github.com/vikira12/music-on-desk/pull/4), [PR #5](https://github.com/vikira12/music-on-desk/pull/5), [PR #6](https://github.com/vikira12/music-on-desk/pull/6), [PR #7](https://github.com/vikira12/music-on-desk/pull/7), [PR #8](https://github.com/vikira12/music-on-desk/pull/8), [PR #9](https://github.com/vikira12/music-on-desk/pull/9), [PR #10](https://github.com/vikira12/music-on-desk/pull/10)) |
| [Heiji57](https://github.com/Heiji57) | Spotify 없이 YouTube Music만 쓰는 화면(가짜 곡 대신 안내), Linux에서 Chrome 탭·설치한 앱 기본 연결, 투명도 바 위치 맞춤 |

버전별 자세한 내용은 [변경 내역](CHANGELOG.md)에 있습니다.

## 알아둘 점

- Spotify, YouTube Music, 멜론과 관계없는 개인 프로젝트입니다. Spotify 로고와 이름은 Spotify AB의 상표이며 [디자인 가이드라인](https://developer.spotify.com/documentation/design)을 따릅니다.
- 이 프로젝트의 코드는 [MIT 라이선스](LICENSE)를 따릅니다.
- 글꼴 Pretendard는 SIL Open Font License 1.1을 따릅니다(`app/renderer/fonts/LICENSE.txt`).
- 요금표는 2026-12-16에 조사한 값이며 자동으로 바뀌지 않습니다.
