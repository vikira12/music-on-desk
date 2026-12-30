# 변경 내역

누가 무엇을 만들었는지 함께 적습니다. 날짜는 한국 시간입니다.

## [1.2.1](https://github.com/vikira12/music-on-desk/releases/tag/v1.2.1)

2026-12-31 · [vikira12](https://github.com/vikira12)

- Mac과 Ubuntu에서 **앱을 먼저 켜고 Chrome을 나중에 설치해도** 앱을 다시 켜지 않고 확장을 연결할 수 있습니다. 전에는 Chrome을 한 번도 켠 적이 없는 컴퓨터에서 앱을 먼저 켜면, 앱을 껐다 켤 때까지 확장이 앱을 찾지 못했습니다. Mac의 Edge도 같습니다.

## [1.2.0](https://github.com/vikira12/music-on-desk/releases/tag/v1.2.0)

2026-12-30 · [Heiji57](https://github.com/Heiji57) · [PR #13](https://github.com/vikira12/music-on-desk/pull/13), [PR #14](https://github.com/vikira12/music-on-desk/pull/14)

- YouTube Music에서도 큰 카드의 막대와 단축키로 **음량**을 바꾸고 음소거할 수 있습니다(Chrome 확장 필요). 음량은 YouTube Music 화면에 보이는 값과 같습니다.
- YouTube Music의 **긴 플레이리스트**를 나누어 받습니다. 누르면 다 받기를 기다리지 않고 바로 틀고, 받은 곡부터 보여 줍니다.
- Spotify를 듣다가 누른 YouTube Music 곡이 **재생되지 않으면** Spotify를 멈추지 않고 그대로 둡니다. 전에는 둘 다 조용해졌습니다.
- YouTube Music 곡을 누르고 바로 Spotify 곡으로 옮겨도, 늦게 시작한 앞의 곡이 겹쳐 들리지 않게 합니다.
- 음량과 나누어 받기는 Chrome 확장도 새것이어야 됩니다. 직접 넣은 확장은 열려 있는 YouTube Music 탭을 모두 닫으면 바뀌고, Fedora는 새 rpm을 설치하고 Chrome을 다시 켜야 바뀝니다.

[vikira12](https://github.com/vikira12)가 합치면서 고친 것

- 작은 바에서 긴 안내가 `Chrome 확장을 새로 …`처럼 잘려 읽을 수 없던 것을 고쳤습니다. 이제 두 줄로 보여 줍니다.
- 옛 확장이 연결되어 있어 음량을 바꿀 수 없으면, 그 확장을 새것으로 바꾸는 방법을 알려 줍니다. rpm으로 깐 확장이 옛것일 때는 설정에서도 알려 줍니다.
- Ubuntu와 Fedora는 실제로 쓰고 있어 **시험 중** 표시를 뺐습니다. Mac은 아직 시험 중입니다.

## [1.1.0](https://github.com/vikira12/music-on-desk/releases/tag/v1.1.0)

2026-12-30 · [vikira12](https://github.com/vikira12)

자동 업데이트

- **새 버전이 나오면 앱이 스스로 받아 두고, 다음에 켤 때 바뀝니다.** 설정 맨 아래의 **업데이트**에서 **지금 바꾸기**를 누르면 바로 바뀝니다. 싫으면 같은 곳에서 끕니다. 1.0.0까지는 이 기능이 없으므로 이번 한 번은 [직접 바꿔야](README.md#새-버전) 합니다.
- 앱 코드(2MB쯤)만 받고, 배포하는 사람의 키로 서명된 것만 씁니다. 새 버전이 켜지지 않거나 화면이 뜨지 않으면 쓰던 버전으로 저절로 돌아갑니다.
- 직접 넣은 Chrome 확장도 함께 바뀝니다. 열려 있는 YouTube Music 탭을 모두 닫으면 새 확장이 켜집니다. 1.0.0에서 넣은 확장은 이번 한 번만 `chrome://extensions`에서 **새로고침**(↻)을 눌러야 하고, 그래야 할 때는 앱의 설정에서 알려 줍니다.
- 설정의 **Chrome 확장** 옆 **폴더 열기**로 확장 폴더를 바로 찾을 수 있습니다.

Mac

- **Mac용 파일을 추가했습니다(시험 중).** macOS 13 이상에서 쓰고, Apple 칩용과 Intel용이 따로 있습니다. 설치 방법은 [README](README.md#2-d-mac)에 있습니다.
- Mac에서는 Dock이 아니라 메뉴 막대에 아이콘이 있습니다. 플레이어를 누르거나 검색 칸에 글자를 써도 쓰던 앱이 앞에 남습니다.
- Mac에서는 `config.json`을 고치지 않고 **설정 → Spotify Client ID → 붙여넣기**로 Client ID를 넣습니다.
- Mac의 YouTube Music은 Chrome 확장을 넣은 Chrome·Edge에서만 연결됩니다. 재생목록과 플레이리스트까지 Windows·Linux와 똑같이 볼 수 있습니다.
- 검색 칸에 한글을 쳐도 `하ㄴ글`처럼 깨지지 않습니다. Electron으로 만든 Mac 앱에서 흔한 문제라 따로 막았습니다.
- GitHub의 Mac(macOS 15·26·27)에서 켜기, 누르기, 단축키, 한글 검색, 전체 화면, Chrome·Edge 확장, 자동 업데이트를 확인했습니다. 실제 Spotify와 YouTube Music으로는 아직 써 보지 못했습니다.

고친 것

- 로그인하기 전에는 설정을 열 방법이 없던 것을 고쳤습니다. 트레이(Mac은 메뉴 막대) 아이콘의 메뉴에 **설정**이 생겼습니다.
- **멜론에서 가져오기의 붙여넣기 버튼**을 눌러도 아무 일도 일어나지 않던 것을 고쳤습니다. 지금까지의 모든 버전에서 그랬고, Ctrl+V로는 됐습니다.
- Linux에서 앱이 스스로 다시 켜질 때마다, 전에 열어 둔 파일과 연결이 닫히지 않고 쌓이던 것을 고쳤습니다.

## [1.0.0](https://github.com/vikira12/music-on-desk/releases/tag/v1.0.0)

2026-12-29 · [vikira12](https://github.com/vikira12)

첫 정식 버전입니다. 기능은 0.3.12와 같고, 처음 받은 사람이 막히던 곳을 고치고 안내를 새로 썼습니다.

- Client ID를 넣고 **앱을 한 번 더 실행하면** 바로 적용됩니다. 지금까지는 켜 둔 앱을 트레이에서 완전히 끄기 전에는 몇 번을 다시 실행해도 `Spotify 연결 안 함`으로 남아 있었습니다.
- `config.json`에서 따옴표를 빼먹거나 Client ID만 붙여넣어도 알아듣습니다.
- Premium이 아니거나 그 Client ID에 등록되지 않은 계정이면 `Spotify가 연결을 거절했어요`와 함께 까닭을 알려 줍니다. 지금까지는 잠깐 응답이 없는 것처럼 보였습니다. 설정에서 로그아웃하고 다른 계정으로 바꿀 수 있습니다.
- 처음 켤 때 쓰지도 않는 맞춤법 사전(11MB)을 Google에서 내려받던 것을 없앴습니다. 이제 앱이 스스로 연결하는 곳은 Spotify와 앨범 커버·프로필 사진이 있는 곳뿐입니다.
- [README](README.md#내려받기)의 Client ID 만드는 순서를 요즘 Spotify 대시보드에 맞추고, Windows 경고 창, 새 버전으로 바꾸기, 지우기, 잘 안 될 때, 개인정보를 더했습니다.
- 직접 넣은 Chrome 확장은 앱을 새 버전으로 바꾼 뒤 `chrome://extensions`에서 **새로고침**(↻)을 눌러야 새 코드로 바뀝니다. Chrome만 다시 켜면 버전 표시만 바뀌고 옛 코드가 계속 도는 것을 실제 Chrome 159에서 확인했습니다.
- 배포 파일에 이 프로젝트의 MIT 라이선스 글을 함께 넣습니다.

## [0.3.12](https://github.com/vikira12/music-on-desk/releases/tag/v0.3.12)

2026-12-28 · [Heiji57](https://github.com/Heiji57) · [PR #12](https://github.com/vikira12/music-on-desk/pull/12)

- YouTube Music의 **지금 재생목록**(이미 재생한 곡과 다음 곡)과 **내 플레이리스트**를 보고, 눌러서 바로 틀 수 있습니다. 함께 들어 있는 Chrome 확장이 이 일을 합니다. Fedora용 rpm은 확장까지 함께 설치하며, 설치한 뒤 Chrome을 한 번 다시 켜야 합니다. Windows와 Linux용 tar.gz는 `extension` 폴더를 브라우저에 한 번 직접 넣습니다. 방법은 [README](README.md#chrome-확장)에 있습니다.
- 확장이 연결된 동안에는 평소 쓰는 Chrome 탭이 그대로 연결되고, 그 브라우저의 다른 사이트 소리가 YouTube Music으로 보이지 않습니다. 확장이 없는 다른 브라우저에서 튼 것은 전처럼 보입니다. 확장은 `music.youtube.com`만 읽고, 읽은 것은 이 PC의 앱에만 보냅니다. 확장이 없으면 전과 같이 동작합니다.
- 설정에 **기본 앱**을 추가했습니다. 앱을 켰을 때 Spotify와 YouTube Music 가운데 어느 쪽을 보여 줄지 고릅니다.
- Spotify·YouTube Music 아이콘을 누르면 다른 쪽이 꺼져 있어도, Spotify Client ID를 넣지 않았어도 항상 바뀝니다. YouTube Music이 꺼져 있으면 **YouTube Music 열기** 버튼이, 탭은 열려 있는데 곡이 없으면 그 탭을 앞으로 가져오는 **보기** 버튼이 나옵니다. Client ID가 없으면 처음부터 YouTube Music 쪽을 보여 줍니다.
- 곡 하나만 틀었을 때도 YouTube Music이 자동재생으로 이어 갈 곡이 **다음 재생**에 보이고, 눌러서 틀 수 있습니다. YouTube Music에서 자동재생을 끄면 나오지 않습니다.
- YouTube Music에서도 **셔플**과 **반복**(전체 → 한 곡 → 꺼짐)을 Spotify와 같은 버튼으로 바꿉니다(Chrome 확장 필요). 작은 바에는 셔플, 큰 카드에는 둘 다 있습니다. YouTube Music에서 바꾼 것도 바로 따라옵니다.
- 플레이리스트의 재생할 수 없는 곡은 흐리게 보이고, 같은 곡이 두 번 들어 있으면 누른 자리의 곡이 나와 이어지는 곡도 맞습니다. 플레이리스트를 불러오지 못하면 자동으로 다시 불러옵니다.
- Windows에서 **YouTube Music 열기**를 누르면 Chrome·Edge로 설치한 YouTube Music 앱을 먼저 엽니다.
- YouTube Music을 쓰는 중에는 설정의 계정 칸에 Spotify 대신 YouTube Music 계정이 보입니다(Chrome 확장 필요).
- 작은 바의 펼치기·닫기 버튼을 오른쪽 위에 나란히 두고, YouTube Music 아이콘을 실제 로고로 바꿨습니다.
- 목록에서 지금 재생 중인 곡의 제목이 커버 색에 묻혀 안 읽히던 것을 고쳤습니다. 커버가 아주 어둡거나 밝아도 잘 보입니다.
- Windows에서는 실제 Chrome·Edge 159에 확장을 넣고 흉내 낸 YouTube Music 페이지로 확인했습니다. 실제 YouTube Music과 설치한 앱 열기는 Windows에서 아직 확인하지 못해 **시험 중**입니다.

[vikira12](https://github.com/vikira12)가 합치면서 고친 것

- 목록에서 곡을 누르고 바로 멈추면 저절로 다시 재생되던 것을 고쳤습니다.
- YouTube Music 창이 가려지거나 최소화되어 있으면 앱 화면이 1초쯤 늦게 바뀌던 것을 고쳤습니다.
- Windows에 YouTube Music을 앱으로 설치해 확장과 함께 쓸 때, 곡이 넘어가는 순간 열어 둔 목록이 닫힐 수 있던 것을 고쳤습니다.
- 자동 점검(`npm test`)이 Windows에서도 끝까지 돌고, 앱을 켜 둔 채로도 됩니다.
- 확장에 서명하는 키를 배포하는 쪽의 새 키로 바꿨습니다. 확장 ID가 달라졌으므로, 배포 전에 확장을 미리 넣어 본 사람은 지우고 다시 넣어야 합니다.

## [0.3.11](https://github.com/vikira12/music-on-desk/releases/tag/v0.3.11)

2026-12-25 · [vikira12](https://github.com/vikira12)

- Linux: Flatpak으로 설치한 Chrome 계열 브라우저(Chrome, Chromium, Brave, Edge, Vivaldi, Opera)도 연결됩니다. 탭과 거기에 설치한 YouTube Music 앱(PWA) 모두 되고 앨범 커버도 나옵니다. 지금까지는 곡을 틀어도 "재생 중인 곡 없음"으로 남아 있었습니다. Flatpak 앱은 중계 프로그램을 거쳐 재생 정보를 알리는데, 그 뒤의 브라우저를 알아보지 못했기 때문입니다.
- 설정에서 **Chrome 탭·앱도 연결**을 끄고 쓰는 전용 창도 Flatpak 브라우저로 띄울 수 있습니다. 명령은 [README](README.md#linux)에 있습니다. Opera는 전용 창을 지원하지 않아 안 됩니다.
- Fedora 45에서 실제 Flatpak 브라우저 여섯 가지와 Flatpak Firefox로 확인했습니다(주소만 `music.youtube.com`인 흉내 낸 페이지). PWA는 Flatpak Chrome으로 확인했습니다. rpm으로 설치한 Chrome과 Chromium도 전과 똑같이 연결됩니다.

## [0.3.10](https://github.com/vikira12/music-on-desk/releases/tag/v0.3.10)

2026-12-24 · [Heiji57](https://github.com/Heiji57) · [PR #11](https://github.com/vikira12/music-on-desk/pull/11)

- Linux: 평소 쓰는 Chrome 계열 브라우저의 탭과 설치한 YouTube Music 앱(PWA)을 처음부터 연결합니다. 0.3.9에서는 설정을 켜야 했습니다. 설정 이름은 **Chrome 탭·앱도 연결**로 바뀌었고 기본이 켜짐입니다. 그 브라우저에서 나는 다른 사이트의 소리도 YouTube Music으로 보이므로, 싫으면 끄고 전용 창을 쓰면 됩니다. 0.3.9에서 저장된 값은 이어받지 않고 켜진 채로 시작합니다.
- Spotify Client ID를 넣지 않았을 때 가짜 곡과 가짜 계정을 보여 주지 않습니다. "YouTube Music에서 곡을 틀어 주세요"라는 안내가 보이고, 설정의 계정 칸에는 "Spotify 연결 안 함"이라고 나옵니다. YouTube Music만 쓰는데 Spotify에 고정된 것처럼 보이던 문제를 고친 것입니다. 가짜 곡 화면은 `GYEOTNUN_DEMO=1`로 켰을 때만 나옵니다.
- YouTube Music을 듣는 중에는 큰 카드에 Spotify 플레이리스트·검색 버튼을 두지 않습니다. 곡 정보 옆의 표시를 눌러 Spotify로 바꾸면 다시 보입니다.
- 설정의 투명도 바가 숫자와 같은 자리에 옵니다(50%면 가운데). 40%보다 낮출 수 없는 것은 그대로입니다.
- Client ID가 없는 화면을 확인하는 화면 테스트(`app/test/nospotify.js`)를 추가했습니다.

## [0.3.9](https://github.com/vikira12/music-on-desk/releases/tag/v0.3.9)

2026-12-24 · [vikira12](https://github.com/vikira12)

- 앱 아이콘을 새로 그렸습니다. 앱 화면처럼 앨범 커버에서 레코드판이 나오는 모양이고, 작업 표시줄이 어둡든 밝든 잘 보이게 밝은 바탕을 깔았습니다. 바탕화면·시작 메뉴 바로가기, 트레이, 알림, Linux 앱 목록에 쓰입니다. 원본은 `app/assets/app.svg`입니다.
- Linux: 설정에 **Chrome 탭도 연결**을 추가했습니다. 켜면 평소 쓰는 Chrome 계열 브라우저(Chrome, Chromium, Brave, Edge, Vivaldi, Opera)의 탭과 거기에 설치한 YouTube Music 앱도 연결됩니다. Chrome은 어느 사이트를 재생하는지 알려 주지 않아서, 켜 두면 다른 사이트의 소리도 YouTube Music으로 보입니다. 그래서 기본은 꺼져 있습니다. Fedora에서 Chrome으로 YouTube Music을 틀었는데 연결되지 않는다는 제보로 만들었습니다.
- Fedora 45에서 실제 Firefox 162와 Chromium 159로 연결을 확인했습니다(주소만 `music.youtube.com`인 흉내 낸 페이지). Firefox 탭과 Chromium 전용 창은 그대로 연결되고, Chromium의 평소 탭은 새 설정을 켰을 때만 연결됩니다.

## [0.3.8](https://github.com/vikira12/music-on-desk/releases/tag/v0.3.8)

2026-12-23 · [vikira12](https://github.com/vikira12)

- 프로젝트 코드를 [MIT 라이선스](LICENSE)로 공개합니다. Fedora용 rpm에 적히는 라이선스도 여기에 맞췄습니다.
- Fedora용 `.rpm`이 처음부터 함께 나오는 첫 버전입니다. 0.3.7 rpm을 쓰고 있다면 새 rpm을 같은 `sudo dnf install` 명령으로 설치하면 되고, `/etc/music-on-desk/config.json`에 넣은 Client ID는 그대로 남습니다.
- 앱 동작은 0.3.7과 같습니다.

## [0.3.7](https://github.com/vikira12/music-on-desk/releases/tag/v0.3.7)

2026-12-23 · [vikira12](https://github.com/vikira12)

- 화면 오른쪽 끝에 둔 초소형을 펼칠 때 앨범 커버가 갑자기 왼쪽으로 튀던 것을 고쳤습니다. 커버가 늘어나는 틀과 함께 왼쪽 끝까지 이어서 움직이고, 접을 때도 같은 식으로 타일 자리로 돌아갑니다. 펼쳐진 뒤 창이 한 번 더 움직이던 것도 없앴습니다. 이 경우 바는 화면 오른쪽 끝에 여백 없이 붙습니다.
- 배포 뒤에 Fedora용 `.rpm`을 추가했습니다. `sudo dnf install ./music-on-desk-….x86_64.rpm` 한 줄로 설치되고, 필요한 라이브러리는 dnf가 알아서 받습니다. 앱 목록 아이콘과 `music-on-desk` 명령이 생기고, 보안 샌드박스 허용도 설치할 때 함께 됩니다. Client ID는 `/etc/music-on-desk/config.json`에 넣으며 업데이트해도 남습니다. 앱 자체는 Linux용 tar.gz와 같습니다. Fedora 44·45에 설치해 가상 화면에서 켜지는 것, 업데이트, 삭제까지 확인했고, 실제 바탕화면(GNOME Wayland)에서는 아직 써 보지 못했습니다.

## [0.3.6](https://github.com/vikira12/music-on-desk/releases/tag/v0.3.6)

2026-12-23 · [yunho09](https://github.com/yunho09) · [PR #10](https://github.com/vikira12/music-on-desk/pull/10)

- Linux에서도 YouTube Music을 조종할 수 있습니다. Firefox는 탭에서 틀어도 되고, Chrome 계열은 [README의 명령](README.md#linux)으로 띄운 YouTube Music 전용 창에서 틀면 됩니다. 평소 쓰는 Chrome의 탭과 거기에 설치한 앱은 다른 사이트와 구별할 수 없어 연결되지 않습니다. 실제 Chrome·Firefox에 흉내 낸 페이지를 띄워 확인했고, 실제 YouTube Music으로는 아직 확인하지 못했습니다.

## [0.3.5](https://github.com/vikira12/music-on-desk/releases/tag/v0.3.5)

2026-12-22 · [vikira12](https://github.com/vikira12)

- Windows에서 YouTube Music도 조종할 수 있습니다. YouTube Music을 앱으로 설치해 거기서 곡을 틀면 곡 제목·가수·커버가 보이고, 재생·멈춤, 이전·다음 곡, 재생 위치 옮기기, 단축키가 됩니다. 플레이리스트·검색·좋아요·셔플·음량은 YouTube Music이 다른 앱에 열어 두지 않아 YouTube Music 창에서 해야 합니다. 브라우저 탭으로 들을 때는 연결되지 않습니다. 실제 YouTube Music으로는 아직 확인하지 못한 시험 기능입니다.
- 단축키로 음량을 조절할 수 있습니다. `Ctrl+Alt+↑`, `Ctrl+Alt+↓`를 누를 때마다 5씩 바뀌고, 바뀐 음량이 플레이어에 잠깐 보입니다. 다른 프로그램이 그 키를 쓰고 있으면 `PgUp`·`PgDn`이나 `F8`·`F7`로 잡히며, 실제로 잡힌 키는 설정 화면에 나옵니다. Linux(Wayland)에서는 `--volup`, `--voldown` 명령을 시스템 단축키에 연결해 씁니다. Spotify 음량만 바뀌고 YouTube Music 음량은 바꿀 수 없습니다.
- Spotify와 YouTube Music 가운데 방금 재생을 시작한 쪽을 보여 줍니다. 둘 다 켜져 있으면 곡 정보 옆의 표시를 눌러 바꿉니다. 이 앱에서 Spotify 곡을 틀면 YouTube Music은 멈춥니다.

## [0.3.4](https://github.com/vikira12/music-on-desk/releases/tag/v0.3.4)

2026-12-18 · [yunho09](https://github.com/yunho09) · [PR #8](https://github.com/vikira12/music-on-desk/pull/8), [PR #9](https://github.com/vikira12/music-on-desk/pull/9)

- 가로 바의 펼치기·닫기 버튼을 다시 맨 오른쪽으로 옮겼습니다. 자리를 미리 잡아 두어 마우스를 올려도 재생 버튼과 제목이 밀리지 않습니다. 대신 바 오른쪽 끝에 그만큼 빈자리가 늘 있습니다.
- 정렬한 순서로 듣거나 「좋아요 표시한 곡」을 듣다가 플레이리스트 밖의 곡이 나오던 문제를 고쳤습니다. 대기열에 넣은 곡처럼 목록에 없는 곡이 한두 곡 끼어도 목록을 계속 이어 틉니다. 목록에 없는 곡이 세 곡 이어지거나 Spotify 앱에서 다른 목록을 틀면 그만둡니다.

### 다듬음 ([vikira12](https://github.com/vikira12))

- 로그인·오류 안내 화면에서 버튼과 닫기 버튼이 붙지 않게 했습니다.

## [0.3.3](https://github.com/vikira12/music-on-desk/releases/tag/v0.3.3)

2026-12-18 · [vikira12](https://github.com/vikira12)

- Spotify 앱에서 스마트 셔플을 켜 두면 셔플 버튼이 스마트 셔플 모양으로 바뀝니다. 스마트 셔플을 켜고 끄는 것은 Spotify가 다른 앱에 열어 두지 않아 Spotify 앱에서 해야 합니다. 셔플 버튼으로 끄기가 듣지 않으면 그렇게 알려 줍니다.

## [0.3.2](https://github.com/vikira12/music-on-desk/releases/tag/v0.3.2)

2026-12-18 · [yunho09](https://github.com/yunho09) · [PR #7](https://github.com/vikira12/music-on-desk/pull/7)

- 버튼 클릭이 씹히지 않습니다. 누르는 사이 화면이 바뀌거나, 초소형이 펼쳐지는 중에 눌러도 들어갑니다.
- 가로 바의 펼치기·닫기 버튼을 재생 버튼들의 왼쪽으로 옮겼습니다. 마우스를 올려도 재생 버튼이 밀리지 않습니다.
- 좋아요 하트가 Spotify의 응답을 기다리지 않고 바로 바뀌고, 방금 누른 재생·셔플·반복이 잠깐 되돌아가지 않습니다. 실패하면 원래대로 돌아갑니다.
- Spotify가 재생을 거절하면 다른 방법으로 다시 시도하고, 그래도 안 되면 이유를 알려 줍니다.
- 화면을 잠그거나 절전에 들어가면 재생 상태 확인을 멈춥니다.
- Linux에서는 Spotify 앱에서 재생 상태를 바로 받아(MPRIS) Spotify 서버에 보내는 요청을 줄였습니다.
- 트레이 아이콘을 앱 아이콘으로 바꿨습니다.

### 다듬음 ([vikira12](https://github.com/vikira12))

- 셔플 중 이전 곡으로 돌아간 직후에도 다음 곡이 바로 바뀌게 했습니다.
- 100곡이 넘는 목록을 정렬한 순서로 듣거나 「좋아요 표시한 곡」을 들을 때, 화면을 잠가도 음악이 이어지게 했습니다.

## [0.3.1](https://github.com/vikira12/music-on-desk/releases/tag/v0.3.1)

2026-12-17 · [yunho09](https://github.com/yunho09) · [PR #5](https://github.com/vikira12/music-on-desk/pull/5), [PR #6](https://github.com/vikira12/music-on-desk/pull/6)

- 보고 있는 플레이리스트에 지금 곡이 없어도, 초소형·바 목록 맨 위에 「지금 재생 중」 곡과 「다음 재생」 곡(최대 5개)이 보입니다.
- 셔플 중에도 초소형·바 목록의 「다음 재생」에 실제로 이어질 곡이 보입니다.
- 화면 오른쪽 끝에서도 가로 바가 뒤집히지 않아 앨범 커버가 항상 왼쪽에 있습니다.
- 곡이 바뀌면 커버 색과 좋아요를 기다리지 않고 새 곡부터 보여 줍니다. 곡 목록을 받는 중에도 넘기기가 바로 됩니다. (PR #6)
- 커버 모양 초소형에 마우스를 올리면 구석에 멈춤·재생 버튼이 나옵니다. 펼치지 않고 바로 멈추거나 재생합니다. (PR #6)

### 다듬음 ([vikira12](https://github.com/vikira12))

- 다음 곡으로 넘긴 직후 「다음 재생」에 지금 곡이 다시 나오지 않게 했습니다.
- 화면 오른쪽 끝에 둔 초소형은 바로 펼쳤다 접어도 제자리로 돌아옵니다.
- 목록이나 검색 결과에서 곡을 누르면 Spotify의 응답을 기다리지 않고 화면이 바로 그 곡으로 바뀝니다. 재생하지 못하면 듣던 곡으로 돌아갑니다.
- 새 곡이 뜨자마자 누른 하트가 다시 꺼지지 않고, 커버 색을 얻지 못한 곡에 직전 곡의 색이 남지 않게 했습니다.
- 초소형의 멈춤 버튼을 누른 뒤 마우스를 떼면 버튼이 사라지게 했습니다.
- 곡 넘김을 빠르고 가볍게 했습니다. 앨범이나 셔플을 들을 때도, 연달아 넘겨도 응답을 기다리지 않고 바로 바뀝니다. Spotify와의 연결을 유지해 쉬었다 눌러도 늦지 않고, 무거운 전환 효과(글자별 흐림, 배경색 서서히 바뀜)를 뺐습니다.

## [0.3.0](https://github.com/vikira12/music-on-desk/releases/tag/v0.3.0)

2026-12-16 ~ 12-17 · [yunho09](https://github.com/yunho09) · [PR #1](https://github.com/vikira12/music-on-desk/pull/1), [PR #2](https://github.com/vikira12/music-on-desk/pull/2), [PR #3](https://github.com/vikira12/music-on-desk/pull/3), [PR #4](https://github.com/vikira12/music-on-desk/pull/4)

### 추가

- **곡 정렬:** 플레이리스트 안의 곡을 기본, 최신(담은 때), 제목, 가수, 길이로 정렬합니다. 정렬해 두고 곡이나 플레이리스트를 누르면 보이는 순서대로 이어서 재생됩니다. 셔플 중에는 셔플 순서를 따릅니다. (PR #1, 재생 순서는 PR #4)
- **플레이리스트 순서 바꾸기:** 내 플레이리스트 화면에서 끌어서 옮깁니다. 이 앱에만 저장되고 Spotify에는 반영되지 않습니다. 「좋아요 표시한 곡」은 항상 맨 위에 있습니다.
- **가로 바 목록:** 작은 바에서도 앨범 커버에 마우스를 올리면 플레이리스트와 곡 목록이 뜹니다.
- **지금 재생 중 · 다음 재생:** 초소형·바 목록에서 재생 중인 플레이리스트를 열면 지금 곡이 맨 위에 오고 나머지 곡이 그 아래로 이어집니다. (PR #2)
- **셔플:** 작은 바에 셔플 버튼이 생겼습니다. 셔플을 켜면 초소형·바 목록의 「셔플」 칸에서 셔플된 순서를 볼 수 있습니다. (PR #2)

### 바뀜

- 초소형·바의 왼쪽 목록에서 플레이리스트를 누르면 바로 재생됩니다.
- 초소형·바 목록을 닫았다가 다시 열어도 마지막에 고른 플레이리스트와 정렬이 유지됩니다.
- 초소형 목록 위쪽의 빈 공간을 없앴습니다. (PR #2)
- 재생 중 GPU를 덜 쓰도록 LP 원판, 이퀄라이저, 배경 글로우 애니메이션의 프레임 수를 줄였습니다. Ubuntu 데모 모드에서 GPU 프로세스가 약 14%에서 7%로 줄었고, Windows에서는 재 보지 않았습니다. (PR #3)
- 다음 곡으로 넘기거나 플레이리스트를 바꾸면 Spotify의 응답을 기다리지 않고 화면이 먼저 바뀝니다. (PR #4)

### 고침

- 버튼을 누르는 사이 아이콘이 바뀌면 클릭이 사라지던 문제를 고쳤습니다. (PR #4)
- 처음에 플레이리스트를 불러오지 못하면 마우스를 올려도 목록이 열리지 않던 문제를 고쳤습니다. (PR #4)
- 초소형에서 재생이 거절되면 목록 머리에 알려 줍니다. (PR #4)
- 곡이 500곡을 넘는 플레이리스트에서 뒤쪽 곡이 빠지던 문제를 고쳤습니다. 이제 2000곡 정도까지 읽습니다.
- Linux(GNOME): 워크스페이스를 옮겨도 창이 따라옵니다.
- Linux(GNOME): 플레이어를 상단 패널 위, 화면 맨 위까지 올릴 수 있습니다.
- 로그인이 풀리는 경우를 줄이려고 로그인 갱신과 저장 방식을 보강하고, 풀린 이유를 로그에 남깁니다. 원인은 아직 확정하지 못했습니다. (PR #2)

### 다듬음 ([vikira12](https://github.com/vikira12))

- 작은 바에 마우스를 올렸을 때 곡명과 가수 이름이 덜 잘리도록 버튼 간격을 줄였습니다.
- 목록에 보이는 순서가 실제 재생 순서와 다를 때는 「다음 재생」 대신 「이 목록의 다른 곡」이라고 표시합니다.
- 앱에서 방금 담은 곡이 「최신」 정렬에서 바로 맨 위에 보입니다.
- 정렬한 순서로 재생할 때(PR #4) 생기던 문제를 고쳤습니다: 일시정지했는데 저절로 재생되거나, Spotify 앱에서 튼 다른 앨범·목록을 뺏거나, 셔플 중이나 짧은 목록에서 소리가 끊기던 것.
- 다음 곡으로 넘긴 뒤 좋아요 표시와 색이 이전 곡의 것으로 남던 문제를 고쳤습니다.

### 알아둘 점

- 100곡이 넘는 목록을 정렬한 순서나 「좋아요 표시한 곡」으로 들으면, 약 50곡마다 다음 곡들을 이어 붙이면서 소리가 잠깐 끊길 수 있습니다.

## [0.2.0](https://github.com/vikira12/music-on-desk/releases/tag/v0.2.0)

2026-12-16 · [vikira12](https://github.com/vikira12)

### 처음 만든 기능 (`1c4db64`)

- 항상 위에 떠 있는 Spotify 미니 플레이어: 초소형, 작은 바, 큰 카드 세 가지 크기와 LP·글래스·미니멀 스타일
- Spotify 로그인과 재생, 검색, 좋아요, 플레이리스트 만들기·삭제, 곡 추가·빼기
- 멜론 곡 목록을 붙여넣어 Spotify 플레이리스트로 옮기기
- 구독료 비교와 결제일 알림
- 다른 앱을 쓰는 중에도 되는 단축키
- 화면 디자인 원본(`design/`)과 자동 점검(`app/test/`)

### Linux 지원과 배포 (`24f95cc`)

- Ubuntu 지원: 클릭 통과, 항상 위에 표시, 앱 목록 아이콘과 자동 시작
- 단축키가 막히는 Wayland를 위한 명령: `--toggle`, `--next`, `--prev`, `--fold`
- Windows·Linux 배포 파일과 이를 만드는 `release.sh`
