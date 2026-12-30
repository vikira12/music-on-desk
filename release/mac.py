# Mac용 꾸러미. release.sh가 부른다
#   mac.py app <Electron zip> <폴더> <버전>   Electron.app을 music on desk.app으로 바꿔 폴더에 푼다
#   mac.py zip <폴더> <zip>                  앱 코드를 넣고 서명까지 마친 폴더를 묶는다
# 프레임워크 안의 심볼릭 링크와 실행 권한이 그대로 남아야 앱이 켜지고 서명도 맞는다
import os, plistlib, stat, sys, zipfile

NAME, ID = 'music on desk', 'io.github.vikira12.music-on-desk'


def rename(old, new, **info):
    """번들과 그 안의 실행 파일 이름을 함께 바꾸고 Info.plist를 고친다"""
    was, now = (os.path.basename(p)[:-len('.app')] for p in (old, new))
    os.rename(old, new)
    os.rename(f'{new}/Contents/MacOS/{was}', f'{new}/Contents/MacOS/{now}')
    file = f'{new}/Contents/Info.plist'
    with open(file, 'rb') as f: d = plistlib.load(f)
    d.pop('ElectronAsarIntegrity', None)  # 쓰지 않는 default_app.asar의 것
    d.update(CFBundleName=now, CFBundleDisplayName=now, CFBundleExecutable=now, **info)
    with open(file, 'wb') as f: plistlib.dump(d, f)


def app(src, out, ver):
    with zipfile.ZipFile(src) as z:
        for i in z.infolist():
            mode, p = i.external_attr >> 16, os.path.join(out, i.filename)
            if stat.S_ISLNK(mode):
                os.makedirs(os.path.dirname(p), exist_ok=True)
                os.symlink(z.read(i).decode(), p)
            else:
                z.extract(i, out)
                if mode and not i.is_dir(): os.chmod(p, mode & 0o777)
    top = f'{out}/{NAME}.app'
    # LSUIElement: Dock과 앱 전환기에 나오지 않고 메뉴 막대에만 있다
    rename(f'{out}/Electron.app', top, CFBundleIdentifier=ID, CFBundleIconFile='app.icns', CFBundleShortVersionString=ver, CFBundleVersion=ver,
           LSUIElement=True, LSApplicationCategoryType='public.app-category.music')
    parts = f'{top}/Contents/Frameworks'
    for h in os.listdir(parts):
        if h.startswith('Electron Helper'): rename(f'{parts}/{h}', f'{parts}/{h.replace("Electron", NAME, 1)}', CFBundleIdentifier=ID + '.helper')
    for f in ('default_app.asar', 'electron.icns'): os.remove(f'{top}/Contents/Resources/{f}')


def pack(out, dst):
    out = out.rstrip('/')
    with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED) as z:
        for root, dirs, files in os.walk(out):
            for n in sorted(dirs + files):  # 빈 폴더(*.lproj)도 앱이 쓰는 언어를 정하므로 넣는다
                p = os.path.join(root, n)
                rel = os.path.relpath(p, os.path.dirname(out))
                if os.path.islink(p):
                    i = zipfile.ZipInfo(rel)
                    i.create_system, i.external_attr = 3, (stat.S_IFLNK | 0o755) << 16
                    z.writestr(i, os.readlink(p))
                else: z.write(p, rel)


{'app': app, 'zip': pack}[sys.argv[1]](*sys.argv[2:])
