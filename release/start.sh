#!/usr/bin/env bash
# ./start.sh          실행
# ./start.sh --install  앱 목록 아이콘과 자동 시작 설정
exec "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/music-on-desk" --ozone-platform=x11 "$@"
