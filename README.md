# music on desk

바탕화면 위에 항상 떠 있는 작은 Spotify 플레이어입니다. 소리는 Spotify 앱이 내고, 이 앱은 리모컨 역할을 합니다. YouTube Music도 조종할 수 있습니다.

![Windows](https://img.shields.io/badge/Windows-11-informational) ![Ubuntu](https://img.shields.io/badge/Ubuntu-24-informational) ![Fedora](https://img.shields.io/badge/Fedora-44-informational) ![macOS](https://img.shields.io/badge/macOS-시험_중-orange)

![문서 창 위에 떠 있는 초소형, 작은 바, 큰 카드](docs/hero.png)

- 초소형, 작은 바, 큰 카드 세 가지 크기와 LP·글래스·미니멀 스타일
- 재생, 검색, 좋아요, 플레이리스트 만들기·삭제, 곡 추가·빼기
- 플레이리스트 안 곡 정렬과 정렬한 순서대로 재생, 끌어서 플레이리스트 순서 바꾸기
- 멜론 곡 목록을 붙여넣어 Spotify 플레이리스트로 옮기기
- 구독료 비교와 결제일 알림
- 다른 앱을 쓰는 중에도 되는 단축키 (재생·멈춤, 이전·다음 곡, 음량, 접기·펼치기)
- YouTube Music 리모컨과, Chrome 확장으로 보는 재생목록·플레이리스트 ([아래 설명](#youtube-music))
- 새 버전을 스스로 받아 두었다가 다음에 켤 때 바꾸는 자동 업데이트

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
| **Ubuntu** | [`music-on-desk-…-linux-x64.tar.gz`](https://github.com/vikira12/music-on-desk/releases/latest) | 사용 중 (Ubuntu 24 GNOME X11) |
| **Fedora** | [`music-on-desk-…-1.x86_64.rpm`](https://github.com/vikira12/music-on-desk/releases/latest) | 사용 중 (Fedora 44. 45는 가상 화면에서 설치와 실행만 확인) |
| **Mac** (Apple 칩) | [`music-on-desk-…-mac-arm64.zip`](https://github.com/vikira12/music-on-desk/releases/latest) | 시험 중 (macOS 15·26·27에서 시험함. 실제 Spotify와 YouTube Music으로는 아직 써 보지 못함) |
| **Mac** (Intel) | [`music-on-desk-…-mac-x64.zip`](https://github.com/vikira12/music-on-desk/releases/latest) | 시험 중 (macOS 26에서 켜기, 화면, 자동 업데이트만 확인) |

Spotify를 조종하려면 Spotify **Premium** 계정과 Spotify 앱이 필요합니다. Spotify는 개인이 만든 앱을 몇 명에게만 열어 주기 때문에, 처음 한 번은 각자 자기 **Client ID**를 만들어 넣어야 합니다. YouTube Music만 쓸 때는 1번을 건너뜁니다.

### 1. Client ID 만들기 (공통)

1. [Spotify 개발자 대시보드](https://developer.spotify.com/dashboard)에 내 Spotify 계정으로 로그인하고 **Create app**을 누릅니다.
2. App name과 App description은 자유롭게 적습니다. Redirect URI에는 `http://127.0.0.1:8888/callback`을 똑같이 넣습니다. 쓸 API를 고르는 칸이 보이면 **Web API**를 고릅니다.
3. 약관에 동의하고 **Save**를 누릅니다.
4. 만든 앱의 화면에 나오는 **Client ID**를, 압축을 푼 폴더의 `config.json`에 넣고 저장합니다. Fedora용 rpm은 `/etc/music-on-desk/config.json`에 넣습니다. Mac은 파일을 고치지 않고 [앱의 설정에서 붙여넣습니다](#2-d-mac).

```json
{
  "spotifyClientId": "여기에 Client ID"
}
```

Client secret은 쓰지 않습니다. 어디에도 넣지 마세요. 앱을 켜 둔 채로 `config.json`을 고쳤으면 앱을 한 번 더 실행하세요. 켜져 있던 앱이 새 값으로 다시 시작합니다.

### 2-A. Windows

1. 압축을 풀고, 폴더를 앞으로 옮기지 않을 곳에 둡니다.
2. `config.json`을 메모장으로 열어 Client ID를 넣습니다.
3. `music on desk.exe`를 실행하고 **로그인**을 누릅니다.

서명하지 않은 프로그램이라 처음에 `Windows의 PC 보호` 창이 나올 수 있습니다. **추가 정보 → 실행**을 누르면 켜집니다. **스마트 앱 컨트롤**이 켜진 PC에서는 아예 막힐 수 있는데, Windows에는 앱 하나만 따로 허용하는 방법이 없습니다.

바탕화면·시작 메뉴 아이콘과 자동 시작은 그 폴더의 PowerShell에서 한 번만 설정합니다. 폴더 창의 주소 칸에 `powershell`을 넣고 Enter를 누르면 그 자리에서 열립니다.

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

폴더는 앞으로 옮기지 않을 곳에 두세요. 경로에 빈칸이 있으면 켜지지 않을 수 있습니다.

### 2-C. Fedora

```bash
sudo dnf install ./music-on-desk-*.x86_64.rpm
sudo nano /etc/music-on-desk/config.json    # Client ID 넣기. 업데이트해도 그대로 남습니다
music-on-desk                                # 실행. 앱 목록에도 music on desk가 생깁니다
```

보안 샌드박스 허용은 설치할 때 함께 되므로 따로 할 것이 없습니다. 자동 시작은 앱의 설정에서 켜고, 아래 단축키 명령은 `music-on-desk --toggle`처럼 씁니다. 서명하지 않은 꾸러미라 dnf가 서명 확인을 건너뛰었다고 알려 줍니다.

Fedora 44 PC의 Chrome에서 실제 YouTube Music으로 써 봤습니다. 다른 환경에서 되는지, 안 되는지 [이슈](https://github.com/vikira12/music-on-desk/issues)로 알려 주시면 고치겠습니다.

### 2-D. Mac

macOS 13 Ventura 이상이 필요합니다. Apple 칩(M1 이후)은 `mac-arm64`, Intel Mac은 `mac-x64` 파일을 받습니다.

1. 압축을 풀고 `music on desk`를 **응용 프로그램** 폴더로 옮긴 뒤 엽니다.
2. Apple에 등록하지 않은 개인 프로그램이라 처음에는 경고만 나오고 열리지 않습니다. **완료**를 누르고 **시스템 설정 → 개인정보 보호 및 보안**을 열어, 아래쪽 **보안**에서 **그래도 열기**를 누릅니다([Apple의 안내](https://support.apple.com/ko-kr/102445)). 다음부터는 그냥 열립니다.
3. 메뉴 막대(화면 위쪽)에 생긴 아이콘을 눌러 **설정**을 엽니다. 복사해 둔 Client ID를 **Spotify Client ID** 옆의 **붙여넣기**로 넣으면 앱이 다시 켜집니다. 이제 **로그인**을 누릅니다.

- **아이콘:** Dock이 아니라 메뉴 막대(화면 위쪽)에 있습니다. 눌러서 메뉴를 엽니다.
- **단축키:** `Control+Option`과 함께 `P`(재생·멈춤), `.`·`,`(다음·이전 곡), `]`·`[`(음량), `M`(접기·펼치기)을 누릅니다.
- **자동 시작:** 앱의 설정에서 켭니다.
- **항상 위:** 늘 다른 창 위에 보이고, 끄는 설정은 없습니다. 필요 없을 때는 닫기(✕)로 숨깁니다.
- **YouTube Music:** [Chrome 확장](#chrome-확장)을 넣은 Chrome이나 Edge에서만 연결됩니다.

### Ubuntu·Fedora에서 다른 점

- **단축키:** Wayland에서는 다른 앱을 쓰는 중에 앱 단축키가 안 될 수 있습니다. 앱을 켜 둔 채 **설정 → 키보드 → 사용자 지정 단축키**에 아래 명령을 등록하세요. `--toggle` 대신 `--next`, `--prev`, `--fold`, `--volup`, `--voldown`도 됩니다.
  ```
  /압축을/푼/위치/start.sh --toggle
  ```
- **로그인 저장:** `gnome-keyring`으로 암호화합니다. 없으면 켤 때마다 로그인해야 합니다.
- **화면:** 바깥 그림자가 없고, 누르면 다른 창처럼 포커스를 가져갑니다.

### 닫기와 종료

닫기(✕)를 누르면 앱이 꺼지지 않고 숨습니다. 다시 보려면 트레이 아이콘을 누르거나(Mac은 메뉴 막대 아이콘의 **보이기 / 숨기기**) 앱을 한 번 더 실행하세요. 완전히 끄려면 그 아이콘 메뉴의 **music on desk 종료**를 누릅니다. **설정**도 같은 메뉴에 있어서 로그인하기 전에도 열 수 있습니다. 트레이가 없는 Linux 바탕화면에서는 `./start.sh --quit`(Fedora는 `music-on-desk --quit`)으로 끕니다.

### 새 버전

새 버전이 나오면 앱이 스스로 받아 두고, 다음에 앱을 켤 때 바뀝니다. 바로 바꾸려면 설정 맨 아래의 **업데이트**에서 **지금 바꾸기**를 누릅니다. 로그인과 설정은 그대로 남습니다.

- 새 버전이 제대로 켜지지 않으면 쓰던 버전으로 저절로 돌아갑니다.
- 저절로 바뀌는 것이 싫으면 같은 곳에서 **자동 업데이트**를 끕니다. 꺼 둔 채로도 **확인**을 눌러 바꿀 수 있습니다.
- 직접 넣은 Chrome 확장도 함께 바뀝니다. 새 확장은 열려 있는 YouTube Music 탭을 모두 닫고 5초쯤 지나면 켜지므로, 10초쯤 뒤에 다시 엽니다. 다시 열어도 연결되지 않으면 그 탭을 새로고침합니다. Fedora용 rpm에 든 확장은 새 rpm을 설치할 때 바뀝니다.
- **받으러 가기**가 나오는 버전은 앱의 바탕 프로그램(Electron)까지 바뀐 것이라 스스로 바꾸지 못합니다. 아래처럼 직접 바꿉니다.

**1.0.0까지는 이 기능이 없습니다.** 1.0.0이나 그 전 버전을 쓰고 있으면 이번 한 번은 직접 바꿔 주세요.

#### 직접 바꾸기

1. [배포 페이지](https://github.com/vikira12/music-on-desk/releases/latest)에서 새 파일을 받고, 앱을 종료합니다.
2. 새 버전을 깝니다.
   - **Windows:** 새로 받은 압축을 풀고, 새 폴더의 `config.json`을 지운 뒤 나머지를 모두 지금 쓰는 폴더에 덮어씁니다. 아이콘과 자동 시작이 그대로 이어집니다. 파일이 사용 중이라고 나오면 앱이 아직 꺼지는 중이니 몇 초 뒤 다시 시도합니다.
   - **Ubuntu:** 지금 쓰는 폴더에서 아래처럼 합니다.
     ```bash
     tar xzf 새로-받은-파일.tar.gz --strip-components=1 --exclude=config.json
     sudo chown root:root chrome-sandbox && sudo chmod 4755 chrome-sandbox
     ```
   - **Fedora:** 새로 받은 rpm을 처음과 같은 명령으로 설치하고, Chrome을 완전히 닫았다가 다시 엽니다. 같은 폴더에 옛 rpm이 남아 있으면 오류가 나므로 먼저 지웁니다.
   - **Mac:** 새로 받은 `music on desk`를 **응용 프로그램** 폴더에 덮어쓰고, 처음처럼 **그래도 열기**를 한 번 더 합니다. 키체인 암호를 묻는 창이 나오면 Mac의 로그인 암호를 넣고 **항상 허용**을 누릅니다. 저장해 둔 로그인을 새 앱이 읽으려는 것입니다.
3. 1.0.0이나 그 전 버전의 Chrome 확장을 직접 넣어 쓰고 있었으면, 이번 한 번만 `chrome://extensions`에서 music on desk의 **새로고침**(↻)을 누르고 열려 있던 YouTube Music 탭도 새로 고칩니다. Chrome을 다시 켜기만 해서는 새 확장으로 바뀌지 않습니다.

### 지우기

1. 앱의 설정에서 **로그아웃**하고 **PC(Mac)를 켤 때 자동 시작**을 끈 뒤, 앱을 종료합니다.
2. 앱을 지웁니다.
   - **Windows:** 앱 폴더와 바탕화면·시작 메뉴의 아이콘을 지웁니다.
   - **Ubuntu:** 앱 폴더와 `~/.local/share/applications/music-on-desk.desktop`을 지웁니다.
   - **Fedora:** `sudo dnf remove music-on-desk`를 실행합니다.
   - **Mac:** 응용 프로그램 폴더의 `music on desk`를 휴지통에 넣습니다.
3. 설정이 저장된 폴더를 지웁니다. Windows는 `%APPDATA%\곁눈`(앱의 옛 이름), Linux는 `~/.config/music on desk`, Mac은 `~/Library/Application Support/music on desk`입니다.
4. 확장을 직접 넣었으면 `chrome://extensions`에서 지웁니다.

Chrome에 앱의 위치를 알려 주던 등록 한 줄은 남습니다. 그대로 두어도 되지만, 지우려면 Windows는 `reg delete "HKCU\Software\Google\Chrome\NativeMessagingHosts\io.github.music_on_desk" /f`를 실행하고, Ubuntu는 `~/.config/google-chrome/NativeMessagingHosts/io.github.music_on_desk.json`을, Mac은 `~/Library/Application Support`의 `Google/Chrome`과 `Microsoft Edge`에 있는 `NativeMessagingHosts/io.github.music_on_desk.json`을 지웁니다.

### 잘 안 될 때

| 보이는 것 | 할 일 |
|---|---|
| 브라우저에 `INVALID_CLIENT` | 대시보드의 Redirect URI가 `http://127.0.0.1:8888/callback`과 똑같은지, `config.json`에 Client secret이 아니라 **Client ID**를 넣었는지 봅니다. Mac은 메뉴 막대 아이콘의 **설정**에서 다시 붙여넣습니다. |
| `Spotify 연결 안 함` | `config.json`에서 Client ID를 찾지 못했습니다. 넣고 저장한 뒤 앱을 한 번 더 실행합니다. Mac은 앱의 설정에서 붙여넣습니다. |
| `Spotify가 연결을 거절했어요` | Premium 계정인지 봅니다. 다른 사람의 Client ID를 쓴다면 [그 사람이 내 계정을 등록](#다른-기기-다른-계정)해야 합니다. |
| `재생 중인 기기 없음` | Spotify 앱을 켜고 아무 곡이나 한 번 틉니다. |
| YouTube Music이 안 보임 | 확장을 쓰면 앱 설정 아래쪽의 **Chrome 확장**에서 연결됐는지 보고, 안 쓰면 [Windows](#windows)·[Linux](#linux)의 조건을 봅니다. Mac은 확장이 꼭 있어야 합니다. |

그래도 안 되면 [이슈](https://github.com/vikira12/music-on-desk/issues)에 운영체제와 화면에 나온 글을 적어 주세요.

## YouTube Music

YouTube Music에서 곡을 틀면 music on desk가 그 곡을 보여 주고 조종합니다. music on desk에 따로 로그인할 것은 없습니다.

**Chrome 확장**을 함께 쓰면 지금 재생목록(이미 재생한 곡과 다음 곡)과 내 플레이리스트를 보고, 눌러서 바로 틀 수 있습니다. 확장이 없어도 지금 곡 보기와 재생·멈춤·이전·다음은 됩니다. [Mac](#mac)에서는 확장이 있어야만 연결됩니다.

### Chrome 확장

| 받은 파일 | 확장 넣는 법 |
|---|---|
| **Fedora `.rpm`** + Google Chrome | 함께 설치됩니다. 설치한 뒤 Chrome을 완전히 닫았다가 다시 엽니다. |
| **Windows `.zip`** + Chrome·Edge (**시험 중**) | 아래처럼 한 번 직접 넣습니다. |
| **Linux `.tar.gz`** + Google Chrome | 아래처럼 한 번 직접 넣습니다. |
| **Mac `.zip`** + Chrome·Edge (**시험 중**) | 아래처럼 한 번 직접 넣습니다. |

직접 넣을 때는 이렇게 합니다. Chrome이 웹스토어 밖의 확장을 자동으로 설치하지 못하게 막기 때문입니다.

1. music on desk를 켜 둡니다. 브라우저가 앱을 찾을 수 있게 앱이 스스로 등록합니다.
2. 주소창에 `chrome://extensions`(Edge는 `edge://extensions`)를 넣고 **개발자 모드**를 켭니다.
3. **압축해제된 확장 프로그램을 로드**를 누르고, 압축을 푼 폴더 안의 `extension` 폴더를 고릅니다. 이 폴더를 옮기거나 지우면 확장도 없어집니다.
   - **Mac**에서는 이 폴더가 평소 보이지 않는 곳에 있습니다. 앱 설정의 **Chrome 확장** 옆 **폴더 열기**를 누르고, 열린 Finder 창의 `extension` 폴더를 `chrome://extensions` 화면으로 끌어다 놓습니다.
4. 열려 있던 YouTube Music 탭을 새로 고칩니다. **개발자 모드**는 켜 둔 채로 둡니다. 끄면 Chrome이 이 확장도 끕니다.

연결되었는지는 앱 설정 아래쪽의 **Chrome 확장**에서 볼 수 있습니다. 앱이나 Chrome을 다시 켜면 30초 안에 다시 연결됩니다.

- **읽는 것:** `music.youtube.com`의 지금 곡과 재생 상태(셔플·반복·음량), 재생목록, 내 플레이리스트의 이름과 곡, 설정에 보여 줄 계정 이름·핸들·사진뿐입니다. 다른 사이트는 읽지 않습니다. 쿠키나 로그인 정보도 꺼내지 않고, 읽은 것은 이 PC의 music on desk에만 보냅니다.
- **확장이 연결된 동안**에는 평소 쓰는 탭이 그대로 연결되고, 그 브라우저의 다른 사이트 소리는 YouTube Music으로 보이지 않습니다. 확장이 없는 **다른 브라우저**에서 튼 것은 아래 [Windows](#windows)·[Linux](#linux)의 조건대로 보입니다. 같은 Chrome에서 프로필을 여럿 쓰면 프로필마다 확장을 켜 두세요. 확장이 없는 프로필은 Linux에서 구별할 수 없어 보이지 않습니다.
- **갑자기 목록이 안 보이면:** YouTube Music에는 이런 목록을 주는 공식 방법이 없어 페이지 내부의 데이터를 씁니다. YouTube Music이 내부를 바꾸면 `YouTube Music이 바뀌어 목록을 읽지 못해요`가 나올 수 있습니다. 고칠 곳은 내부 이름을 아는 유일한 파일인 `extension/adapter.js`입니다.
- YouTube Music에서 회색으로 나오는 **재생할 수 없는 곡**은 여기서도 흐리게 보이고 눌리지 않습니다. 플레이리스트를 틀면 재생할 수 있는 첫 곡부터 나옵니다.
- **플레이리스트를 불러오지 못하면** 몇 초 뒤 자동으로 다시 불러옵니다(세 번까지). 그동안 지금 재생목록은 그대로 쓸 수 있습니다.

> **Windows와 Mac은 시험 중:** Fedora의 Chrome에서는 실제 YouTube Music으로 확인했습니다. Windows와 Mac에서는 실제 Chrome·Edge에 흉내 낸 페이지를 띄워 확인했고, 실제 YouTube Music으로는 아직 확인하지 못했습니다. 써 보고 되는지, 안 되는지 [이슈](https://github.com/vikira12/music-on-desk/issues)로 알려 주시면 고치겠습니다.

### 기본 앱과 전환

- 곡 정보 옆의 Spotify·YouTube Music **아이콘을 누르면** 다른 쪽으로 바뀝니다. 다른 쪽이 꺼져 있어도 바뀌고, 그때는 **YouTube Music 열기** 버튼이 나옵니다. 설치한 YouTube Music 앱이 있으면 그 앱을, 없으면 브라우저를 엽니다. 확장이 연결되어 있고 탭이 이미 열려 있으면 **보기** 버튼이 나오고, 누르면 그 탭이 앞으로 옵니다.
- Client ID를 넣지 않았어도 바뀝니다. 그때 Spotify 쪽에는 Client ID가 필요하다는 안내가 보입니다.
- 앱을 켰을 때 어느 쪽을 보여 줄지는 설정의 **기본 앱**에서 고릅니다. 처음 값은 Spotify이고, Client ID를 넣지 않았으면 YouTube Music을 보여 줍니다.
- 어느 쪽에서든 재생을 시작하면 그쪽을 보여 줍니다.

확장을 쓰지 않을 때 연결되는 조건은 [Windows](#windows)와 [Linux](#linux)에서 다릅니다.

> **참고:** 만든 사람이 YouTube Music 구독이 없어, 확장 없이 쓰는 방식은 실제 YouTube Music으로 아직 확인하지 못했습니다. Windows는 흉내 낸 재생 상태로, Linux는 실제 Chrome·Firefox에 흉내 낸 페이지를 띄워 시험했습니다.

### Windows

YouTube Music을 **앱으로 설치**해 두고 거기서 곡을 틉니다.

1. Chrome이나 Edge에서 `music.youtube.com`을 엽니다.
2. Chrome은 주소창 오른쪽의 설치 아이콘(또는 ⋮ → 전송, 저장, 공유 → 페이지를 앱으로 설치), Edge는 ⋯ → 앱 → 이 사이트를 앱으로 설치를 누릅니다.
3. 설치된 YouTube Music 창에서 곡을 틉니다.

**확장 없이 브라우저 탭으로 들으면 연결되지 않습니다.** 탭은 브라우저 전체가 한 덩어리로 잡혀 YouTube Music인지 알 수 없기 때문입니다.

### Linux

| 듣는 곳 | 연결 |
|---|---|
| **Firefox** 탭 | 됩니다. `music.youtube.com`에서 곡을 틀면 됩니다. (사생활 보호 창은 안 됨) |
| **Chrome 계열**의 탭, 설치한 YouTube Music 앱(PWA) | 됩니다. 다른 사이트의 소리도 함께 잡힙니다. (아래) |
| **Chrome 계열** 전용 창 | 아래 명령으로 띄우면 됩니다. YouTube Music만 잡힙니다. |

Flatpak으로 설치한 브라우저도 똑같이 연결됩니다.

Chrome 계열 브라우저(Chrome, Chromium, Brave, Edge, Vivaldi, Opera)는 브라우저 전체를 한 덩어리로 알려 주고 어느 사이트나 앱인지는 알려 주지 않습니다. 그래서 그 브라우저에서 나는 **다른 사이트의 소리도 YouTube Music으로 보이고**, 거기서 재생을 시작하면 화면이 그쪽으로 넘어갑니다.

YouTube Music만 연결하고 싶으면 설정 아래쪽의 **Chrome 탭·앱도 연결**을 끄고, 아래처럼 프로필을 따로 둔 전용 창에서 들으세요. 처음 한 번은 그 창에서 YouTube Music에 로그인해야 합니다. Opera는 이런 전용 창을 지원하지 않습니다.

```bash
google-chrome --user-data-dir="$HOME/.config/youtube-music" --app=https://music.youtube.com
```

Flatpak으로 설치한 Chrome은 이 명령을 씁니다.

```bash
flatpak run --command=sh com.google.Chrome -c 'chrome --user-data-dir="$XDG_CONFIG_HOME/youtube-music" --app=https://music.youtube.com & wait'
```

다른 브라우저는 `com.google.Chrome`과 `chrome`을 그 브라우저의 앱 id와 명령으로 바꾸세요. Brave는 `com.brave.Browser`와 `brave`, Edge는 `com.microsoft.Edge`와 `edge`, Vivaldi는 `com.vivaldi.Vivaldi`와 `vivaldi`입니다. 명령 끝의 `& wait`을 빼면 평소 쓰는 창과 시스템에 알리는 이름이 같아져서, 둘 중 먼저 소리를 낸 쪽만 연결됩니다.

전용 창에서 연 링크처럼 같은 프로필로 다른 사이트를 재생하면 그것도 YouTube Music으로 보입니다.

### Mac

Chrome이나 Edge에 [Chrome 확장](#chrome-확장)을 넣고 거기서 곡을 틉니다. Chrome·Edge로 설치한 YouTube Music 앱도 같은 확장으로 연결됩니다.

Safari와 Firefox에서 튼 곡은 보이지 않습니다. macOS에는 다른 앱이 무엇을 재생하는지 읽는 공식 방법이 없어, 확장이 알려 주는 것만 볼 수 있습니다.

### 되는 것과 안 되는 것

| | 되는 것 |
|---|---|
| 확장 없이 (Windows·Linux) | 곡 제목·가수·커버 보기, 재생·멈춤, 이전·다음 곡, 재생 위치 옮기기, 재생 단축키 |
| Chrome 확장과 함께 | 위의 것에 더해 지금 재생목록 보기(이미 재생한 곡 포함), 내 플레이리스트와 그 안의 곡 보기, 눌러서 재생, 셔플·반복, 음량과 음량 단축키 |
| 안 되는 것 | 검색, 좋아요, 플레이리스트에 담기·빼기·정렬 |

- YouTube Music에는 다른 앱이 재생을 조종하는 공식 방법이 없습니다. 그래서 확장이 없으면 앱이나 브라우저가 운영체제에 알려 주는 재생 정보(Windows의 미디어 제어, Linux의 MPRIS)를 받아 씁니다. 안 되는 것들은 YouTube Music 창에서 하면 됩니다.
- Spotify와 YouTube Music 가운데 **방금 재생을 시작한 쪽**을 보여 줍니다. 이 앱에서 Spotify 곡을 틀면 YouTube Music은 멈춥니다. 반대로 YouTube Music 곡을 틀면 그 곡이 시작된 뒤에 Spotify를 멈추고, 시작되지 않으면 Spotify를 그대로 둡니다.
- Windows에서는 처음 켤 때 Windows에 들어 있는 C# 컴파일러로 작은 도우미 프로그램(`app/player/smtc.cs`, 확장용 `ythost.cs`)을 한 번 만들어 씁니다. 메모리는 30MB쯤 씁니다.
- Spotify Client ID 없이 YouTube Music만 써도 됩니다. YouTube Music을 틀지 않는 동안에는 **YouTube Music 열기** 버튼이 보입니다.

## 다른 기기, 다른 계정

- **내 다른 PC:** 같은 Client ID를 넣고 같은 계정으로 로그인하면 됩니다. 구독 메모와 멜론에서 가져온 목록은 PC마다 따로 저장됩니다.
- **다른 사람:** 각자 자기 Client ID를 만드는 방법을 권합니다. 내 Client ID를 같이 쓰려면 대시보드의 **User Management**에 그 사람의 Spotify 이메일을 먼저 등록해야 하고, 나를 뺀 5명까지만 됩니다. 그 사람도 Premium이어야 합니다.

## 개인정보

- music on desk에는 서버가 없습니다. 쓰는 사람의 정보를 모으거나 만든 사람에게 보내지 않습니다.
- 앱이 스스로 연결하는 곳은 Spotify, 앨범 커버·프로필 사진이 올라 있는 곳(Spotify와 Google의 이미지 서버), 새 버전을 확인하고 받는 GitHub뿐입니다. GitHub에는 파일을 달라는 요청만 보내고, 계정이나 듣는 곡에 관한 것은 보내지 않습니다. 자동 업데이트를 끄면 스스로 연결하지 않습니다. Chrome 확장이 읽는 것은 [위에](#chrome-확장) 적었습니다.
- Spotify 비밀번호는 앱이 보지 않습니다. 로그인은 브라우저의 Spotify 페이지에서 하고, 앱은 거기서 받은 로그인 정보를 이 PC에만 암호화해 저장합니다. Spotify 규칙에 따라 6개월마다 다시 로그인해야 합니다.
- 설정, 구독 메모, 멜론에서 가져온 목록도 이 PC에만 있습니다.
- **연결을 끊으려면** 앱의 설정에서 **로그아웃**을 누릅니다. 저장한 로그인 정보가 지워집니다. Spotify 쪽 허락까지 거두려면 [Spotify 계정의 앱 관리](https://www.spotify.com/account/apps/)에서 이 앱의 액세스 권한을 없앱니다.

## 소스로 실행하기

[Node.js](https://nodejs.org) 22 이상이 필요합니다. Windows, Linux, Mac이 같은 코드를 씁니다.

```bash
git clone https://github.com/vikira12/music-on-desk.git
cd music-on-desk/app
npm install
npx install-electron
# config.example.json을 config.json으로 복사하고 Client ID를 넣은 뒤
npm start
npm test         # 자동 점검 (가짜 데이터와 흉내 서버만 사용)
```

`./release.sh`(Linux·WSL)는 운영체제별 배포 파일을 `dist/`에 만듭니다. Fedora용 rpm은 `rpmbuild`가 있을 때만 만듭니다(Ubuntu: `sudo apt install rpm`). Mac용은 Mac 없이도 만들어지도록 [rcodesign](https://github.com/indygreg/apple-platform-rs)을 내려받아 임시 서명(ad-hoc)을 합니다. Apple 개발자 인증서로 서명한 것이 아니라서, 받은 사람이 **그래도 열기**를 눌러야 합니다.

rpm에 Chrome 확장을 넣고 자동 업데이트 파일을 만들려면 서명하는 개인 키가 필요합니다. `~/.config/music-on-desk-release/extension.pem`에 두거나 `EXT_KEY=/키/위치 ./release.sh`로 알려 줍니다. 키가 없으면 확장이 자동으로 설치되지 않는 rpm을 만들고, 자동 업데이트 파일은 만들지 않습니다. **키는 저장소에 올리지 마세요.** 다른 키로 서명하면 확장 ID가 달라지고 이미 깔린 앱이 새 버전을 받지 않으므로, 배포하는 사람끼리 같은 키를 안전하게 나눠 가져야 합니다. 확장 버전은 앱 버전을 따라가므로, 확장을 고쳤으면 앱 버전도 올려야 새 확장으로 바뀝니다. 앱 버전을 올릴 때는 `extension/manifest.json`의 버전과 `extension/worker.js`의 `CODE`도 똑같이 적습니다. 다르면 자동 점검(`npm test`)이 알려 줍니다.

배포할 때는 `dist/`의 `update.json`과 `update-<버전>.gz`도 함께 올립니다. 깔려 있는 앱은 가장 최근 배포의 `update.json`을 보고 서명을 확인한 뒤, 앱 코드(2MB쯤)만 받습니다. Electron의 큰 번호(45 등)를 올릴 때는 `app/package.json`의 `runtimes`도 새 번호로 바꿉니다. 그러면 옛 Electron을 쓰는 앱에는 직접 받으라고 나옵니다. `app/boot.js`와 거기서 부르는 `versions.js`, `desktop.js`의 시작 부분은 자동 업데이트로 바뀌지 않으므로, 받아 둔 코드와 늘 함께 쓸 수 있게 고칩니다.

Windows의 Git Bash나 WSL에서는 `app/run.sh`를 쓰면 Windows 쪽으로 복사해 실행합니다(`./run.sh`, `./run.sh install`, `./run.sh test`).

| 위치 | 내용 |
|---|---|
| `design/` | 화면 디자인 원본 |
| `app/main.js` | 창, 트레이, 단축키, 알림 |
| `app/desktop.js` | Windows·Linux·Mac별 아이콘과 자동 시작 |
| `app/boot.js`, `app/versions.js`, `app/update.js` | 자동 업데이트. 받아 둔 새 버전 켜기와 되돌리기, 버전 폴더 관리, 찾아서 받기 |
| `app/player/` | Spotify 연결(`spotify.js`), YouTube Music 리모컨(`ytmusic.js`, Windows는 `smtc.js`·`smtc.cs`, Linux는 `ytmpris.js`, Chrome 확장과의 연결은 `ytbridge.js`·`ytlink.js`·`ythost.js`·`ythost.cs`), 둘을 묶는 `hub.js`, Client ID가 없을 때의 빈 플레이어(`none.js`), 자동 점검용 가짜 플레이어(`mock.js`, `GYEOTNUN_DEMO=1`로 켜면 볼 수 있음) |
| `app/renderer/` | 화면 |
| `extension/` | Chrome 확장. YouTube Music의 내부 이름은 `adapter.js`에만 있습니다 |
| `release/` | 배포 파일에 넣는 안내문과 실행 스크립트, rpm 설계도(`music-on-desk.spec`), Mac 앱 만들기(`mac.py`, `app.icns`), 확장 서명(`crx.js`), 자동 업데이트 파일 만들기(`update.js`) |

## 만든 사람

| 사람 | 한 일 |
|---|---|
| [vikira12](https://github.com/vikira12) | 앱 기획과 개발, 화면 디자인, Spotify 연결, 멜론 가져오기, 구독 알림, YouTube Music 리모컨(Windows), 음량 단축키, Windows·Linux·Mac 지원과 배포, 자동 업데이트 |
| [yunho09](https://github.com/yunho09) | Linux(GNOME) 창 동작 개선, 곡 정렬, 플레이리스트 순서 바꾸기, 가로 바 목록, 긴 플레이리스트 읽기, 바 셔플 버튼, 로그인 유지 보강, 재생 중 GPU 사용 줄이기, 정렬한 순서대로 재생, 실제 다음 곡 표시, 곡 넘김 반응 개선, 초소형 멈춤 버튼, 버튼 클릭 씹힘 수정, 재생 오류 대처, Linux 요청 줄이기, 정렬 재생 중 목록 이탈 수정, Linux에서 YouTube Music 조종 ([PR #1](https://github.com/vikira12/music-on-desk/pull/1), [PR #2](https://github.com/vikira12/music-on-desk/pull/2), [PR #3](https://github.com/vikira12/music-on-desk/pull/3), [PR #4](https://github.com/vikira12/music-on-desk/pull/4), [PR #5](https://github.com/vikira12/music-on-desk/pull/5), [PR #6](https://github.com/vikira12/music-on-desk/pull/6), [PR #7](https://github.com/vikira12/music-on-desk/pull/7), [PR #8](https://github.com/vikira12/music-on-desk/pull/8), [PR #9](https://github.com/vikira12/music-on-desk/pull/9), [PR #10](https://github.com/vikira12/music-on-desk/pull/10)) |
| [Heiji57](https://github.com/Heiji57) | Spotify 없이 YouTube Music만 쓰는 화면(가짜 곡 대신 안내), Linux에서 Chrome 탭·설치한 앱 기본 연결, 투명도 바 위치 맞춤, Chrome 확장으로 YouTube Music의 재생목록·플레이리스트·셔플·반복·음량, 긴 플레이리스트 나누어 받기, 재생 실패 때 Spotify 유지, 기본 앱 설정과 아이콘 전환 ([PR #11](https://github.com/vikira12/music-on-desk/pull/11), [PR #12](https://github.com/vikira12/music-on-desk/pull/12), [PR #13](https://github.com/vikira12/music-on-desk/pull/13), [PR #14](https://github.com/vikira12/music-on-desk/pull/14)) |

버전별 자세한 내용은 [변경 내역](CHANGELOG.md)에 있습니다.

## 알아둘 점

- Spotify, YouTube Music, 멜론과 관계없는 개인 프로젝트입니다. Spotify 로고와 이름은 Spotify AB의 상표이며 [디자인 가이드라인](https://developer.spotify.com/documentation/design)을 따릅니다.
- 이 프로젝트의 코드는 [MIT 라이선스](LICENSE)를 따릅니다.
- 글꼴 Pretendard는 SIL Open Font License 1.1을 따릅니다(`app/renderer/fonts/LICENSE.txt`).
- 요금표는 2026-12-16에 조사한 값이며 자동으로 바뀌지 않습니다.
