// Windows: 작은 도우미(smtc.cs)를 띄워 다른 앱이 Windows에 알려 주는 재생 상태를 받고 재생·멈춤·넘기기·이동을 보낸다.
// 새 의존성 없이 Windows에 들어 있는 C# 컴파일러(csc.exe)로 처음 한 번 도우미를 만들어 둔다. 'state'(세션 또는 null)와 'thumb'({key, b64})을 알린다
const { EventEmitter } = require('node:events');
const { execFile, spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

// YouTube Music을 앱으로 설치(PWA)하면 Windows에 이 id가 든 이름으로 잡힌다(Chrome·Edge 등 Chromium 브라우저 공통). Edge 방식 이름과 따로 만든 데스크톱 앱 이름도 함께 본다
// 브라우저 탭으로 들으면 브라우저 전체가 한 이름으로 잡혀 YouTube Music인지 알 수 없으므로 다루지 않는다
// Chrome 계열은 설치한 앱의 이름을 '_crx_' + 앱 id로 짓는데, 길어서 가운데를 잘라 낸다(실제로 본 것: YouTube 앱 agimnkijcaahngcdmfeangaknmldooml → Chrome._crx_agimnkijcamfeangaknmldooml).
// YouTube Music(cinhimbnkkaeohfgghhklpknlkffjgod)은 기본 프로필에서 _crx_cinhimbnkkghhklpknlkffjgod, 다른 프로필에서 _crx_cinhiknlkffjgod.Profile_1 꼴이 되므로 앞 5자와 끝 10자로 알아본다
const YT_MUSIC = '_crx_cinhi[a-p]*knlkffjgod|music\\.youtube\\.com|youtube.?music|ytmdesktop';
const ROOT = process.env.SystemRoot || 'C:\\Windows';
const NET = ['Framework64', 'Framework'].map((d) => path.join(ROOT, 'Microsoft.NET', d, 'v4.0.30319')).find((d) => fs.existsSync(path.join(d, 'csc.exe')));
const SOURCE = path.join(__dirname, 'smtc.cs');

// 도우미를 만든다. 소스가 그대로면 만들어 둔 것을 다시 쓴다
function build(dir) {
  return new Promise((ok, no) => {
    if (!NET) return no(new Error('.NET Framework의 csc.exe를 찾지 못했어요'));
    const exe = path.join(dir, `smtc-${crypto.createHash('sha256').update(fs.readFileSync(SOURCE)).digest('hex').slice(0, 12)}.exe`);
    if (fs.existsSync(exe)) return ok(exe);
    for (const f of fs.readdirSync(dir)) if (/^smtc-[0-9a-f]{12}\.exe$/.test(f)) fs.rmSync(path.join(dir, f), { force: true }); // 옛 버전
    const meta = path.join(ROOT, 'System32', 'WinMetadata'), refs = [...['Media', 'Foundation', 'Storage'].map((n) => path.join(meta, `Windows.${n}.winmd`)), ...['System.Runtime.dll', 'System.Runtime.InteropServices.WindowsRuntime.dll'].map((n) => path.join(NET, n))];
    // winexe: 까만 창이 뜨지 않는다
    execFile(path.join(NET, 'csc.exe'), ['/nologo', '/optimize+', '/target:winexe', '/platform:anycpu', `/out:${exe}`, ...refs.map((r) => `/r:${r}`), SOURCE], { windowsHide: true, timeout: 60000 },
      (e, out) => (e ? no(new Error('도우미를 만들지 못했어요: ' + String(out || e.message).trim().split('\n')[0])) : ok(exe)));
  });
}

class Smtc extends EventEmitter {
  // deps: dir(도우미를 둘 폴더), match(앱 이름 정규식), launch(match) → 자식 프로세스(시험용)
  constructor(deps = {}) {
    super();
    this.match = deps.match || YT_MUSIC;
    this.launch = deps.launch || (async (match) => spawn(await build(deps.dir), [match], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] }));
    this.fails = 0;
  }
  async start() {
    if (this.child || this.starting || this.stopped) return;
    this.starting = true;
    let c;
    try { c = await this.launch(this.match); } catch (e) { console.error('YouTube Music 연결', e.message); this.starting = false; return; } // 만들 수 없으면 YouTube Music 없이 그대로 쓴다
    this.starting = false;
    if (this.stopped) return c.kill();
    this.child = c;
    const since = Date.now();
    let buf = '';
    c.stdout.on('data', (d) => {
      buf += d;
      const lines = buf.split('\n'); buf = lines.pop();
      for (const l of lines) {
        let m; try { m = JSON.parse(l); } catch { continue; }
        if (m.t === 'state') this.emit('state', m.s || null);
        else if (m.t === 'thumb') this.emit('thumb', { key: m.key, b64: m.b64 });
        else if (m.t === 'error') console.error('YouTube Music 연결', m.m);
      }
    });
    c.stdin.on('error', () => {}); // 도우미가 먼저 꺼졌을 때
    const gone = () => {
      if (this.child !== c) return;
      this.child = null;
      this.emit('state', null);
      // 켜자마자 꺼지기를 거듭하면(백신이 막는 등) 그만둔다
      this.fails = Date.now() - since < 10000 ? this.fails + 1 : 0;
      if (!this.stopped && this.fails < 4) this.retry = setTimeout(() => this.start(), 30000);
    };
    c.on('error', gone); c.on('exit', gone);
  }
  stop() { this.stopped = true; clearTimeout(this.retry); const c = this.child; this.child = null; c?.stdin.end(); } // 입력을 닫으면 도우미가 스스로 끝난다
  // cmd: toggle, play, pause, next, prev, seek(ms)
  send(cmd, arg) {
    if (!this.child) throw new Error('!YouTube Music 앱이 켜져 있지 않아요');
    this.child.stdin.write(arg == null ? `${cmd}\n` : `${cmd} ${Math.max(0, Math.round(arg))}\n`);
  }
}
module.exports = { Smtc, YT_MUSIC, build };
