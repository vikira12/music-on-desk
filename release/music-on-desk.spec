# Fedora용 .rpm. ./release.sh가 Linux 꾸러미 폴더를 만든 뒤 부른다 (rpmbuild 필요: sudo apt install rpm)
# 넘겨받는 값: ver(버전), app(Linux 꾸러미 폴더), txt(안내문)

# Electron 실행 파일은 건드리지 않는다: 디버그 정보 분리, strip, build-id 링크 모두 끔
%global debug_package %{nil}
%global __os_install_post %{nil}
%global _build_id_links none
# rpm 6은 기본이 v6 형식인데 옛 rpm이 못 읽으므로 v4로 만든다. 만든 PC 이름도 넣지 않는다
%global _rpmformat 4
%global _binary_payload w19T0.zstdio
%global _buildhost music-on-desk
# Electron에 든 라이브러리는 밖에 내놓지도, 밖에서 찾지도 않는다
%global __provides_exclude_from ^/opt/music-on-desk/
%global __requires_exclude ^lib(ffmpeg|EGL|GLESv2|vk_swiftshader|vulkan)\\.so

Name:           music-on-desk
Version:        %{ver}
Release:        1
Summary:        항상 위에 떠 있는 Spotify·YouTube Music 미니 플레이어
# 앱과 Electron은 MIT, 안에 든 Chromium은 BSD, 글꼴 Pretendard는 OFL
License:        MIT AND BSD-3-Clause AND OFL-1.1
URL:            https://github.com/vikira12/music-on-desk
ExclusiveArch:  x86_64
# 재생 정보(MPRIS)는 gdbus로 주고받고, Spotify 로그인은 xdg-open으로 브라우저를 연다
Requires:       /usr/bin/gdbus
Requires:       xdg-utils
# 실행 중에 불러 쓰는 라이브러리라 자동으로 잡히지 않는다: 알림, 로그인 정보 암호화(gnome-keyring)
Requires:       libnotify.so.4()(64bit)
Requires:       libsecret-1.so.0()(64bit)

%description
바탕화면 위에 항상 떠 있는 작은 Spotify 플레이어입니다. 소리는 Spotify 앱이 내고,
이 앱은 리모컨 역할을 합니다. YouTube Music도 조종할 수 있습니다.
처음 쓸 때는 /opt/music-on-desk/읽어주세요.txt 를 따라 /etc/music-on-desk/config.json 에
Client ID를 넣어야 합니다.

%install
d="%{buildroot}/opt/%{name}"
mkdir -p "%{buildroot}/opt" "%{buildroot}%{_sysconfdir}/%{name}" "%{buildroot}%{_bindir}" "%{buildroot}%{_datadir}/applications" "%{buildroot}%{_datadir}/icons/hicolor/256x256/apps"
cp -a "%{app}" "$d"
rm "$d/start.sh"
# 앱은 실행 파일 옆의 config.json을 읽는다. 진짜 파일은 /etc에 두고 그리로 잇는다
mv "$d/config.json" "%{buildroot}%{_sysconfdir}/%{name}/config.json"
ln -s ../..%{_sysconfdir}/%{name}/config.json "$d/config.json"
# 보안 샌드박스 도우미는 root 소유 setuid여야 한다 (tar.gz에서는 사용자가 직접 chown·chmod)
chmod 4755 "$d/chrome-sandbox"
cp "%{txt}" "$d/읽어주세요.txt"
cp "$d/resources/app/assets/app.png" "%{buildroot}%{_datadir}/icons/hicolor/256x256/apps/%{name}.png"
cat > "%{buildroot}%{_bindir}/%{name}" <<'EOF'
#!/bin/sh
exec /opt/%{name}/%{name} --ozone-platform=x11 "$@"
EOF
cat > "%{buildroot}%{_datadir}/applications/%{name}.desktop" <<'EOF'
[Desktop Entry]
Type=Application
Name=music on desk
Comment=항상 위에 떠 있는 Spotify 미니 플레이어
Exec=%{name}
Icon=%{name}
Terminal=false
Categories=AudioVideo;Audio;
EOF

%files
%defattr(-,root,root,-)
/opt/%{name}
# Client ID를 넣는 파일: 업데이트해도 덮어쓰지 않는다
%dir %{_sysconfdir}/%{name}
%config(noreplace) %{_sysconfdir}/%{name}/config.json
%attr(755,root,root) %{_bindir}/%{name}
%{_datadir}/applications/%{name}.desktop
%{_datadir}/icons/hicolor/256x256/apps/%{name}.png
