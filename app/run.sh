#!/usr/bin/env bash
# Windows의 Git Bash나 WSL에서 실행: 앱을 Windows 폴더로 복사하고 Windows용 Electron으로 띄운다.
#   ./run.sh          앱 실행
#   ./run.sh install  바탕화면·시작 메뉴 아이콘과 자동 시작 설정 (한 번만)
#   ./run.sh test     자동 점검
set -euo pipefail
src="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
case "$(uname -s)" in
  MINGW*|MSYS*) # Git Bash
    base="$(cygpath -u "$LOCALAPPDATA")"
    win() { "$@"; } ;;
  *) # WSL
    base="$(wslpath "$(cd /mnt/c && cmd.exe /c 'echo %LOCALAPPDATA%' 2>/dev/null | tr -d '\r')")"
    win() { cmd.exe /c "$*"; } ;;
esac
[ -d "$base" ] || { echo "Windows 사용자 폴더를 찾지 못했어요: $base" >&2; exit 1; }
dst="$base/Gyeotnun-dev"
mkdir -p "$dst"
# 켜져 있으면 끄고 새 버전으로 바꾼다
(cd "$dst" && [ -f main.js ] && [ -f node_modules/electron/dist/electron.exe ] && timeout 10 ./node_modules/electron/dist/electron.exe . --quit >/dev/null 2>&1) || true
for f in main.js boot.js versions.js update.js desktop.js match.js colors.js config.json config.example.json layout.js preload.js package.json player renderer assets test; do
  [ -e "$src/$f" ] || continue # config.json은 없을 수 있다
  rm -rf "${dst:?}/$f"
  cp -r "$src/$f" "$dst/$f"
done
cd "$dst"
electron="node_modules/electron/dist/electron.exe"
want="$(grep -oP '"electron": "\K[^"]+' package.json)"
if [ ! -f "$electron" ] || [ "$(cat node_modules/electron/dist/version 2>/dev/null)" != "$want" ]; then
  echo "Electron $want 설치 중 (처음 한 번만)..."
  win npm install --no-audit --no-fund
  [ -f "$electron" ] || win npx install-electron
fi
if [ "${1:-}" = test ]; then
  for t in unit spotify; do ELECTRON_RUN_AS_NODE=1 WSLENV=ELECTRON_RUN_AS_NODE "./$electron" test/$t.js; done
  "./$electron" test/smoke.js
elif [ "${1:-}" = install ]; then
  "./$electron" . --install
else
  nohup "./$electron" . >/dev/null 2>&1 &
  echo "music on desk를 켰어요. 안 보이면 작업 표시줄 오른쪽 숨겨진 아이콘(^)을 확인하세요."
fi
