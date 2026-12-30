#!/usr/bin/env bash
# Windows용 zip, Linux용 tar.gz, Fedora용 rpm, Mac용 zip을 따로 만든다: ./release.sh  →  dist/
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
get() { python3 -c "import json,sys; d=json.load(open('app/package.json')); print(d['version'] if sys.argv[1]=='v' else d['devDependencies']['electron'])" "$1"; }
ver="$(get v)"; el="$(get e)"; url="https://github.com/electron/electron/releases/download/v$el"
# 확장에 서명하는 개인 키. 저장소에 넣지 않는다. 키가 바뀌면 확장 ID도 바뀌므로 잃어버리지 않게 따로 보관한다
key="${EXT_KEY:-$HOME/.config/music-on-desk-release/extension.pem}"
dl() { curl -fL --retry 5 --no-progress-meter "$1" -o "$2"; } # GitHub가 가끔 502를 준다
mkdir -p dist/cache; rm -rf dist/work; dl "$url/SHASUMS256.txt" dist/cache/SHASUMS256.txt
# rpm에 넣을 확장(.crx). 키가 없으면 rpm에서만 빠지고, 확장 폴더는 어느 꾸러미에나 들어간다
# 확장 버전은 앱 버전을 따른다. 버전이 그대로면 Chrome이 새 rpm의 확장으로 바꾸지 않는다
# 배포 전에 같은 앱 버전으로 다시 시험할 때는 EXT_VER=0.3.9.1처럼 올려 준다
ext_ver="${EXT_VER:-$ver}"
mkdir -p dist/work; crx=(); cp -r extension dist/work/extension; sed -i "s/^  \"version\": \".*\"/  \"version\": \"$ext_ver\"/" dist/work/extension/manifest.json; grep -qF "\"version\": \"$ext_ver\"" dist/work/extension/manifest.json
sed -i "s/^const CODE = '.*'/const CODE = '$ext_ver'/" dist/work/extension/worker.js; grep -qF "const CODE = '$ext_ver'" dist/work/extension/worker.js
ext_id="$(node -p "require('./app/player/ytregister').EXT_ID")"
if [ -f "$key" ]; then
  python3 - dist/work/extension.zip <<'PY'
import os,sys,zipfile
with zipfile.ZipFile(sys.argv[1],'w',zipfile.ZIP_DEFLATED) as z:
    for f in sorted(os.listdir('dist/work/extension')): z.write('dist/work/extension/'+f,f)
PY
  got="$(node release/crx.js dist/work/extension.zip "$key" dist/work/extension.crx)"
  [ "$got" = "$ext_id" ] || { echo "서명 키가 다릅니다: 이 키의 확장 ID는 $got 인데 앱은 $ext_id 를 기다립니다" >&2; exit 1; }
  crx=(--define "crx $PWD/dist/work/extension.crx" --define "crx_ver $ext_ver")
else echo "서명 키가 없어 확장을 뺀 rpm을 만듭니다 ($key)" >&2; fi
# Electron의 zip을 받아 확인한다: fetch win32-x64  →  $zip
fetch() {
  zip="electron-v$el-$1.zip"
  [ -f "dist/cache/$zip" ] || dl "$url/$zip" "dist/cache/$zip"
  (cd dist/cache && grep -F "$zip" SHASUMS256.txt | grep -E "[ *]$zip\$" | sha256sum -c -)
}
# 앱 코드를 넣는다. 개인 config.json과 테스트는 넣지 않는다
code() {
  mkdir -p "$1"
  for f in main.js boot.js versions.js update.js desktop.js match.js colors.js layout.js preload.js package.json player renderer assets; do cp -r "app/$f" "$1/"; done
  cp LICENSE "$1/LICENSE" # 꾸러미 맨 위의 LICENSE는 Electron의 것
}
for os in win32 linux; do
  fetch $os-x64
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
  code "$out/resources/app"
  cp -r dist/work/extension "$out/extension"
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
      rpmbuild -bb --quiet release/music-on-desk.spec --define "_topdir $PWD/dist/work/rpm" --define "_dbpath $PWD/dist/work/rpm/db" --define "ver $ver" --define "app $PWD/$out" --define "txt $PWD/release/fedora.txt" --define "ext_id $ext_id" "${crx[@]}"
      mv dist/work/rpm/RPMS/x86_64/music-on-desk-"$ver"-*.rpm dist/
    else echo "rpmbuild가 없어 .rpm은 건너뜁니다 (sudo apt install rpm)" >&2; fi
  fi
done
# Mac용. Apple 인증서가 없어 임시 서명(ad-hoc)만 한다. 이것도 없으면 macOS가 '손상되었다'며 열지 못하게 한다
rcs="apple-codesign-0.29.0-x86_64-unknown-linux-musl"
[ -f "dist/cache/$rcs.tar.gz" ] || dl "https://github.com/indygreg/apple-platform-rs/releases/download/apple-codesign%2F0.29.0/$rcs.tar.gz" "dist/cache/$rcs.tar.gz"
echo "dbe85cedd8ee4217b64e9a0e4c2aef92ab8bcaaa41f20bde99781ff02e600002  dist/cache/$rcs.tar.gz" | sha256sum -c -
tar -C dist/work -xzf "dist/cache/$rcs.tar.gz"
for arch in arm64 x64; do
  fetch darwin-$arch
  name="music-on-desk-$ver-mac-$arch"; out="dist/work/$name"; res="$out/music on desk.app/Contents/Resources"
  mkdir -p "$out"
  python3 release/mac.py app "dist/cache/$zip" "$out" "$ver"
  code "$res/app"
  cp -r dist/work/extension "$res/app/extension" # 앱이 켜질 때 저장 폴더에 꺼내 둔다
  cp release/app.icns "$res/app.icns"
  "dist/work/$rcs/rcodesign" sign "$out/music on desk.app" 2>&1 | tail -n 1
  cp release/mac.txt "$out/읽어주세요.txt"
  python3 release/mac.py zip "$out" "dist/$name.zip"
done
(cd dist && sha256sum music-on-desk-"$ver"-* | tee SHA256SUMS.txt)
# 자동 업데이트용: 앱 코드와 확장만 담은 update-<버전>.gz와, 그것을 가리키는 서명된 update.json. 배포할 때 함께 올린다
# Electron의 큰 번호가 바뀌는 버전은 app/package.json의 runtimes에 새 번호만 적는다. 그러면 앱이 직접 받으라고 알린다
if [ -f "$key" ]; then
  code dist/work/update; cp -r dist/work/extension dist/work/update/extension
  node release/update.js dist/work/update "$key" dist
else echo "서명 키가 없어 자동 업데이트 파일은 건너뜁니다 ($key)" >&2; fi
