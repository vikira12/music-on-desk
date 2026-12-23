#!/usr/bin/env bash
# Windows용 zip, Linux용 tar.gz, Fedora용 rpm을 따로 만든다: ./release.sh  →  dist/
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
get() { python3 -c "import json,sys; d=json.load(open('app/package.json')); print(d['version'] if sys.argv[1]=='v' else d['devDependencies']['electron'])" "$1"; }
ver="$(get v)"; el="$(get e)"; url="https://github.com/electron/electron/releases/download/v$el"
mkdir -p dist/cache; rm -rf dist/work; curl -sfL "$url/SHASUMS256.txt" -o dist/cache/SHASUMS256.txt
for os in win32 linux; do
  zip="electron-v$el-$os-x64.zip"
  [ -f "dist/cache/$zip" ] || curl -fL --no-progress-meter "$url/$zip" -o "dist/cache/$zip"
  (cd dist/cache && grep -F "$zip" SHASUMS256.txt | grep -E "[ *]$zip\$" | sha256sum -c -)
  label=$([ $os = win32 ] && echo windows || echo linux)
  name="music-on-desk-$ver-$label-x64"; out="dist/work/$name"
  mkdir -p "$out"
  python3 - "dist/cache/$zip" "$out" <<'PY'
import os,sys,zipfile
z=zipfile.ZipFile(sys.argv[1])
for i in z.infolist():
    p=z.extract(i,sys.argv[2]); m=i.external_attr>>16
    if m and not i.is_dir(): os.chmod(p,m&0o777)
PY
  rm -f "$out/resources/default_app.asar"
  mkdir -p "$out/resources/app"
  # 개인 config.json과 테스트는 넣지 않는다
  for f in main.js desktop.js match.js colors.js layout.js preload.js package.json player renderer assets; do cp -r "app/$f" "$out/resources/app/"; done
  cp app/config.example.json "$out/config.json"
  cp "release/$label.txt" "$out/읽어주세요.txt"
  if [ $os = win32 ]; then
    mv "$out/electron.exe" "$out/music on desk.exe"
    sed -i 's/\r*$/\r/' "$out/읽어주세요.txt" "$out/config.json"
    python3 -c "import shutil,sys; shutil.make_archive('dist/'+sys.argv[1],'zip','dist/work',sys.argv[1])" "$name"
  else
    mv "$out/electron" "$out/music-on-desk"
    cp release/start.sh "$out/start.sh"; chmod 755 "$out/start.sh" "$out/music-on-desk"
    tar -C dist/work -czf "dist/$name.tar.gz" --owner=0 --group=0 "$name"
    # rpm은 같은 폴더를 /opt/music-on-desk에 깔도록 싼다
    if command -v rpmbuild >/dev/null; then
      rpmbuild -bb --quiet release/music-on-desk.spec --define "_topdir $PWD/dist/work/rpm" --define "_dbpath $PWD/dist/work/rpm/db" --define "ver $ver" --define "app $PWD/$out" --define "txt $PWD/release/fedora.txt"
      mv dist/work/rpm/RPMS/x86_64/music-on-desk-"$ver"-*.rpm dist/
    else echo "rpmbuild가 없어 .rpm은 건너뜁니다 (sudo apt install rpm)" >&2; fi
  fi
done
(cd dist && sha256sum music-on-desk-"$ver"-* | tee SHA256SUMS.txt)
