// 리눅스의 YouTube Music 연결(MPRIS)을 확인한다. 실제 브라우저 없이 흉내 낸 gdbus로 본다. 값은 Chrome 158과 Firefox 162가 실제로 준 꼴이다
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { parse } = require('../player/mpris');
const { YtMpris, isYtmBrowser, isBrowser, isYtmUrl, toSession } = require('../player/ytmpris');
const { YtMusicPlayer } = require('../player/ytmusic');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const P = 'org.mpris.MediaPlayer2.', FF = P + 'firefox.instance_1_23', CR = P + 'chromium.instance4242', APPWIN = '/opt/google/chrome/chrome --user-data-dir=/home/a/.config/youtube-music --app=https://music.youtube.com';
const props = ({ title = '밤 산책', status = 'Playing', url, art = 'file:///tmp/cover1', pos = 7737952, track = '/org/chromium/MediaPlayer2/TrackList/Track7C07' } = {}) => `({'CanControl': <true>, 'CanGoNext': <true>, 'CanGoPrevious': <false>, 'CanSeek': <true>, 'Metadata': <{'mpris:artUrl': <'${art}'>, 'mpris:length': <int64 200000000>, 'mpris:trackid': <objectpath '${track}'>, 'xesam:album': <'앨범'>, 'xesam:artist': <['하늘정원']>, 'xesam:title': <'${title}'>${url ? `, 'xesam:url': <'${url}'>` : ''}}>, 'PlaybackStatus': <'${status}'>, 'Position': <int64 ${pos}>},)`;

// 흉내 낸 세션 버스. on: 이름 → { props, cmd, flatpak: Flatpak으로 설치한 앱이면 앱 id }
function fake(on) {
  const bus = { on, watches: [], calls: [], art: [] };
  bus.deps = {
    watch: (args, onLine) => { const c = Object.assign(new EventEmitter(), { name: args[3], onLine, kill() { if (!c.dead) { c.dead = true; c.emit('exit'); } } }); bus.watches.push(c); setTimeout(() => !c.dead && onLine(`The name ${args[3]} is owned by :1.5`), 1); return c; },
    run: async (args) => {
      const dest = args[3], method = args[7], name = String(args[8]).replace(/'/g, '');
      if (method.endsWith('.ListNames')) return `(['org.freedesktop.DBus', ':1.5'${Object.keys(on).map((n) => `, '${n}'`).join('')}],)`;
      if (method.endsWith('.GetConnectionUnixProcessID')) return `(uint32 ${Object.keys(on).indexOf(name) + 1},)`;
      if (method.endsWith('.GetAll')) { if (!on[dest]) throw new Error('이름의 주인이 없음'); return on[dest].props; }
      bus.calls.push([dest, method.split('.').pop(), ...args.slice(8)]); return '()';
    },
    // Flatpak 앱은 중계 프로그램이 이름의 주인이다. 앱의 프로세스 번호는 거기에 100을 더한 것으로 둔다
    read: async (file) => {
      const n = Number(file.match(/(\d+)\D*$/)[1]), { cmd, flatpak } = Object.values(on)[n % 100 - 1];
      if (file === `/proc/${n}/cmdline`) return (flatpak && n < 100 ? '/usr/bin/xdg-dbus-proxy --args=73' : cmd).replace(/ /g, '\0');
      if (flatpak && file === `/proc/${n}/root/.flatpak-info`) return `[Application]\nname=${flatpak}\nruntime=runtime/org.freedesktop.Platform/x86_64/26.08\n\n[Instance]\ninstance-id=${n}\ninstance-path=/home/a/.var/app/${flatpak}\n`;
      if (cmd && file.endsWith(`/.flatpak/${n}/bwrapinfo.json`)) return `{\n    "child-pid": ${n + 100},\n    "mnt-namespace": 4026532230\n}`;
      throw new Error('없는 파일: ' + file);
    },
    art: async (url, root) => { bus.art.push(root + url); if (/none/.test(url)) throw new Error('없음'); return Buffer.from('ABC'); }
  };
  bus.of = (name) => bus.watches.filter((w) => !w.dead && w.name === name);
  bus.set = async (name, p) => { on[name].props = p; for (const w of bus.of(name)) w.onLine("/org/mpris/MediaPlayer2: org.freedesktop.DBus.Properties.PropertiesChanged ('org.mpris.MediaPlayer2.Player', {}, @as [])"); await wait(60); };
  bus.owner = async (name, o) => { if (o) on[name] = o; else delete on[name]; bus.of('org.freedesktop.DBus')[0].onLine(`/org/freedesktop/DBus: org.freedesktop.DBus.NameOwnerChanged ('${name}', '${o ? '' : ':1.9'}', '${o ? ':1.9' : ''}')`); await wait(60); };
  return bus;
}
const open = async (on) => { const bus = fake(on), b = new YtMpris(bus.deps), got = []; b.on('state', (s) => got.push(s)); b.on('thumb', (t) => got.push(t)); b.start(); await wait(80); return { bus, b, got }; };

(async () => {
  // ---- 무엇을 YouTube Music으로 보는지 ----
  for (const u of ['https://music.youtube.com/', 'https://music.youtube.com/watch?v=x']) assert.ok(isYtmUrl(u), u);
  for (const u of ['https://www.youtube.com/watch?v=x', 'https://music.youtube.com.evil.com/', 'https://a.com/?u=https://music.youtube.com/', '', undefined]) assert.ok(!isYtmUrl(u), String(u));
  for (const c of [APPWIN, APPWIN + '/ --mute-audio', '/usr/bin/chrome --user-data-dir=/x --profile-directory=Default --app-id=cinhimbnkkaeohfgghhklpknlkffjgod', '/opt/apps/youtube-music-desktop-app --x']) assert.ok(isYtmBrowser(c), c);
  for (const c of ['/opt/google/chrome/chrome', '/opt/google/chrome/chrome --app=https://music.youtube.com', '/opt/google/chrome/chrome --user-data-dir=/home/a/youtube-music', '/usr/bin/chrome --user-data-dir=/x --app=https://music.youtube.com.evil.com', '/usr/bin/chrome --user-data-dir=/x --app-id=agimnkijcaahngcdmfeangaknmldooml', '/opt/music-on-desk/music-on-desk']) assert.ok(!isYtmBrowser(c), '평소 쓰는 브라우저나 다른 앱은 다루지 않는다: ' + c);

  // ---- 상태 변환 ----
  const s0 = toSession(parse(props())[0], CR, false);
  assert.ok(Math.abs(s0.at - Date.now()) < 1000); delete s0.at;
  assert.deepEqual(s0, { app: CR, status: 'Playing', title: '밤 산책', artist: '하늘정원', album: '앨범', pos: 7738, end: 200000, next: true, prev: false, seek: true, trackId: '/org/chromium/MediaPlayer2/TrackList/Track7C07', art: 'file:///tmp/cover1' });
  assert.equal(toSession(parse("({'PlaybackStatus': <'Stopped'>, 'Metadata': <{'mpris:artUrl': <'file:///tmp/x'>, 'mpris:length': <int64 0>}>},)")[0], CR, false), null, '아무것도 틀지 않은 Chrome');
  assert.equal(toSession(parse(props().replace('int64 200000000', 'int64 9223372036854775807'))[0], CR, false).end, 0, '끝이 없는 방송');
  assert.deepEqual(parse("('가\\u200d나 \\U0001f3b5',)"), ['가\u200d나 \u{1f3b5}'], '보이지 않는 글자');

  // ---- Firefox: 곡마다 주소를 보고 가려낸다 ----
  { const { bus, b, got } = await open({ [FF]: { props: props({ url: 'https://www.youtube.com/watch?v=x' }) }, [P + 'vlc']: { props: props() }, [P + 'spotify']: { props: props() } });
    assert.deepEqual(got, [null], '일반 유튜브는 보여 주지 않는다');
    assert.ok(!bus.of(P + 'vlc').length && !bus.of(P + 'spotify').length, '다른 플레이어는 지켜보지도 않는다');
    assert.throws(() => b.send('pause'), /켜져 있지 않아요/);
    const ytm = (x) => props({ url: 'https://music.youtube.com/watch?v=x', track: '/org/mpris/MediaPlayer2/firefox', ...x });
    await bus.set(FF, ytm());
    assert.ok(got[1].title === '밤 산책' && got[2].b64 === 'QUJD' && got.length === 3, '상태 다음에 커버를 알린다');
    await bus.set(FF, ytm({ status: 'Paused' }));
    assert.ok(got.length === 4 && got[3].status === 'Paused' && bus.art.length === 1, '같은 커버는 다시 읽지 않는다');
    const err = console.error; console.error = () => {};
    await bus.set(FF, ytm({ art: 'file:///none' })); console.error = err;
    assert.equal(got.at(-1).b64, '', '커버를 읽을 수 없으면 없는 것으로 알린다');
    b.send('play'); b.send('next'); b.send('seek', 90000.4); await wait(30);
    assert.deepEqual(bus.calls, [[FF, 'Play'], [FF, 'Next'], [FF, 'SetPosition', "objectpath '/org/mpris/MediaPlayer2/firefox'", 'int64 90000000']], '누른 차례대로, 형식을 적어 보낸다');
    // 신호가 닿기 전에 다른 탭이 재생을 가져갔으면 그 탭을 건드리지 않는다
    bus.calls.length = 0; bus.on[FF].props = props({ url: 'https://video.example.com/' });
    b.send('pause'); await wait(30); assert.deepEqual(bus.calls, []);
    await bus.set(FF, bus.on[FF].props); assert.equal(got.at(-1), null);
    b.stop(); assert.ok(bus.watches.every((w) => w.dead), '끌 때 지켜보던 명령도 끈다'); }

  // ---- Chrome: 따로 띄운 YouTube Music 창만 ----
  { const { bus, b, got } = await open({ [CR]: { props: props(), cmd: '/opt/google/chrome/chrome --ozone-platform=wayland' } });
    assert.ok(!got.length && !bus.of(CR).length, '평소 쓰는 Chrome은 무엇을 틀든 다루지 않는다');
    const own = P + 'chromium.instance5000';
    await bus.owner(own, { props: props({ status: 'Paused', title: '물결 소리' }), cmd: APPWIN });
    assert.ok(got[0].app === own && got[0].title === '물결 소리', '나중에 켠 창도 알아챈다');
    // 둘이면 재생 중인 쪽
    await bus.owner(FF, { props: props({ url: 'https://music.youtube.com/' }) });
    assert.equal(b.cur.app, FF);
    await bus.owner(FF, null); assert.equal(b.cur.app, own);
    await bus.owner(own, null); assert.ok(b.cur === null && got.at(-1) === null, '창을 닫으면 없는 것으로 알린다');
    b.stop(); }

  // ---- 설정에서 'Chrome 탭·앱도 연결'을 켰을 때: 평소 쓰는 Chrome 계열 브라우저도 ----
  for (const c of ['/opt/google/chrome/chrome --ozone-platform=wayland', '/usr/lib64/chromium-browser/chromium-browser --enable-features=X', '/app/extra/chrome', '/opt/brave.com/brave/brave', '/opt/microsoft/msedge/msedge', '/opt/vivaldi/vivaldi-bin', '/usr/bin/google-chrome-stable']) assert.ok(isBrowser(c), c);
  for (const c of ['/usr/share/discord/Discord', '/opt/music-on-desk/music-on-desk --ozone-platform=x11', '/usr/lib/slack/slack', '/usr/share/code/code', '']) assert.ok(!isBrowser(c), '브라우저가 아닌 앱: ' + c);
  { const DC = P + 'chromium.instance7000', bus = fake({ [CR]: { props: props(), cmd: '/opt/google/chrome/chrome --ozone-platform=wayland' }, [DC]: { props: props({ title: '통화' }), cmd: '/usr/share/discord/Discord' } }), b = new YtMpris({ ...bus.deps, anyChrome: true }), got = [];
    b.on('state', (s) => got.push(s)); b.start(); await wait(80);
    assert.ok(got.at(-1)?.app === CR && got.at(-1).title === '밤 산책' && !bus.of(DC).length, '켜 두면 평소 쓰는 Chrome의 탭도 잡고, 브라우저가 아닌 앱은 그대로 둔다');
    b.send('pause'); await wait(30); assert.deepEqual(bus.calls, [[CR, 'Pause']]);
    b.setAnyChrome(false); await wait(80);
    assert.ok(got.at(-1) === null && b.cur === null && !bus.of(CR).length, '끄면 바로 놓는다');
    b.setAnyChrome(true); await wait(80);
    assert.ok(b.cur?.app === CR && bus.of(CR).length === 1 && !bus.of(DC).length, '켜면 이미 재생 중이던 탭을 바로 잡는다');
    // 전용 창은 설정과 상관없이 남는다
    const own = P + 'chromium.instance5000';
    await bus.owner(own, { props: props({ title: '물결 소리' }), cmd: APPWIN });
    b.setAnyChrome(false); await wait(80);
    assert.ok(b.cur?.app === own && bus.of(own).length === 1 && !bus.of(CR).length, '꺼도 전용 창은 그대로 연결된다');
    b.stop(); assert.ok(bus.watches.every((w) => w.dead)); }

  // ---- Flatpak으로 설치한 브라우저: 버스에는 중계 프로그램만 보여서 앱 id로 알아본다. 이름과 실행 명령은 실제 Flatpak Chrome 159가 준 꼴이다 ----
  for (const id of ['com.google.Chrome', 'com.google.ChromeDev', 'org.chromium.Chromium', 'io.github.ungoogled_software.ungoogled_chromium', 'com.brave.Browser', 'com.microsoft.Edge', 'com.vivaldi.Vivaldi', 'com.opera.Opera', 'com.opera.opera-gx']) assert.ok(isBrowser('', id) && !isYtmBrowser('', id), id);
  for (const id of ['com.discordapp.Discord', 'com.slack.Slack', 'com.visualstudio.code', 'com.spotify.Client', 'org.mozilla.firefox', 'com.google.EarthPro', '']) assert.ok(!isBrowser('', id), '브라우저가 아닌 앱: ' + id);
  for (const id of ['app.ytmdesktop.ytmdesktop', 'com.github.th_ch.youtube_music']) assert.ok(isYtmBrowser('', id), 'YouTube Music 전용 앱: ' + id);
  { const FP = P + 'chromium.instance2', DC = P + 'chromium.instance13', RUN = '/usr/bin/bwrap --args 71 -- ', bus = fake({ [FP]: { props: props(), cmd: RUN + 'chrome https://music.youtube.com/', flatpak: 'com.google.Chrome' }, [DC]: { props: props({ title: '통화' }), cmd: RUN + 'discord', flatpak: 'com.discordapp.Discord' } }), b = new YtMpris({ ...bus.deps, anyChrome: true });
    b.start(); await wait(80);
    assert.ok(b.cur?.app === FP && !bus.of(DC).length, '설정이 켜져 있으면 잡고, 브라우저가 아닌 앱은 그대로 둔다');
    assert.deepEqual(bus.art, ['/proc/101/rootfile:///tmp/cover1'], '커버는 그 앱에게 보이는 폴더에서 읽는다');
    b.send('pause'); await wait(30); assert.deepEqual(bus.calls, [[FP, 'Pause']]);
    b.setAnyChrome(false); await wait(80); assert.ok(b.cur === null && !bus.of(FP).length, '끄면 놓는다');
    // 전용 창은 꺼도 남는다. 명령에 적은 것은 샌드박스 프로세스에서 본다
    await bus.owner(FP, null); await bus.owner(FP, { props: props({ title: '물결 소리' }), cmd: RUN + 'chrome --user-data-dir=/home/a/.var/app/com.google.Chrome/config/youtube-music --app=https://music.youtube.com', flatpak: 'com.google.Chrome' });
    assert.ok(b.cur?.title === '물결 소리');
    // 앱의 프로세스를 찾지 못해도 연결은 된다
    b.setAnyChrome(true); await bus.owner(FP, null); await bus.owner(FP, { props: props(), flatpak: 'com.google.Chrome' });
    assert.ok(b.cur?.app === FP && bus.art.at(-1) === 'file:///tmp/cover1'); b.stop(); }
  { const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ytmpris-')), b = new YtMpris();
    fs.mkdirSync(path.join(root, 'tmp')); fs.writeFileSync(path.join(root, 'tmp', '커버 1'), 'ABC');
    assert.equal(String(await b.readArt('file:///tmp/%EC%BB%A4%EB%B2%84%201', root)), 'ABC');
    fs.rmSync(root, { recursive: true }); }

  // ---- 지켜보던 명령이 꺼지거나 gdbus가 없을 때 ----
  { const { bus, b, got } = await open({ [FF]: { props: props({ url: 'https://music.youtube.com/' }) } });
    bus.of(FF)[0].kill(); await wait(60);
    assert.ok(got.at(-1) === null && !b.child && b.retry && !b.stopped, '없는 것으로 알리고 조금 뒤 다시 시작한다'); b.stop(); }
  { const c = Object.assign(new EventEmitter(), { kill() {} }), b = new YtMpris({ watch: () => c });
    b.start(); c.emit('error', Object.assign(new Error('없음'), { code: 'ENOENT' }));
    assert.ok(b.stopped && !b.child && !b.retry, 'gdbus가 없으면 그만둔다'); }

  // ---- 플레이어와 이어서: 누른 것이 듣지 않으면 실제 상태로 돌아간다 ----
  { const bus = fake({ [FF]: { props: props({ url: 'https://music.youtube.com/' }) } }), y = new YtMusicPlayer({ bridge: new YtMpris(bus.deps), image: () => ({ cover: 'data:x', colors: ['#111111', '#222222'] }) });
    y.start(); await wait(80);
    assert.ok(y.present && y.playing && y.state().track.cover === 'data:x' && y.state().track.durationMs === 200000);
    y.toggle(); assert.ok(!y.playing); await wait(30); assert.deepEqual(bus.calls, [[FF, 'Pause']]);
    await wait(2800); assert.ok(y.playing); y.stop(); }

  console.log('PASS  YouTube Music 연결 (리눅스 MPRIS)');
  process.exit(0);
})().catch((e) => { console.error('FAIL ', e); process.exit(1); });
