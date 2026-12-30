// 새 버전을 찾아 받아 둔다. 켜는 것은 다음에 앱을 켤 때 boot.js가 한다
// 받는 것은 앱 코드뿐이라 2MB쯤이다. 앱의 바탕인 Electron이 바뀌는 버전은 직접 받아야 한다
// 배포 페이지의 update.json에 버전, 파일 이름, 해시가 있고 배포하는 사람의 키로 서명되어 있다(release/update.js). 서명과 해시가 모두 맞는 것만 쓴다
const { EventEmitter } = require('node:events');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const versions = require('./versions');

const PAGE = 'https://github.com/vikira12/music-on-desk/releases';
// 확장에 서명하는 키의 짝(공개 키). extension/manifest.json의 key와 같다
const KEY = 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAw9/2fe47BhRfauKyAIoge/T19F7LZiY0TG6J+hwbGqcTcIrnfkzvepzRNfH+uZZkVnXUBXdQYhzbH10LQStB+cNg0jM1xb5LYkbs+TIlFJNieLSkOQaqkNFvK80pl7+vTBZF9h4Mg1vN/3y1uoZ16Uvi1Ei2BhXdzSeuOnsIRa7D+GocXOsGjJ0vY+rbjvAsCEQsy8/P+/LHj8M6lpBgv+Qzgt7oYJVZ3M3I/i4szVlMuSgEQgq2WFEUOothAT9snRW4rT7zNUcBTVoxcdRz9+XcvNYt49o0hoAvbGOglLDREJ02XvV/XXYmU0i3g6XvNAGU1yN2e5lp+OhOFnYOpwIDAQAB';

// 서명을 확인하고 내용을 꺼낸다
function read(text, key = KEY) {
  const { body, sig } = JSON.parse(text);
  if (!crypto.verify('sha256', Buffer.from(body), { key: Buffer.from(key, 'base64'), format: 'der', type: 'spki' }, Buffer.from(sig, 'base64'))) throw new Error('서명이 맞지 않습니다');
  const m = JSON.parse(body);
  if (!/^\d+\.\d+\.\d+$/.test(m.version) || !/^[\w.-]+$/.test(m.file) || !/^[0-9a-f]{64}$/.test(m.sha256) || !Array.isArray(m.runtimes)) throw new Error('update.json의 형식이 다릅니다');
  return m;
}
// 받은 묶음({ 이름: base64 }를 gzip으로 누른 것)을 <root>/<버전>에 푼다. 다 쓴 뒤에 이름을 바꾸므로 도중에 꺼져도 반쪽이 남지 않는다
async function unpack(buf, root, v, major) {
  const files = JSON.parse(zlib.gunzipSync(buf, { maxOutputLength: 1 << 28 })), tmp = path.join(root, '.new-' + v), dir = path.join(root, v);
  for (const d of [tmp, dir]) fs.rmSync(d, { recursive: true, force: true });
  for (const [name, data] of Object.entries(files)) {
    const parts = name.split('/');
    if (!parts.every((p) => /^[\w@-][\w.@-]*$/.test(p))) throw new Error('쓸 수 없는 파일 이름: ' + name);
    const f = path.join(tmp, ...parts);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, Buffer.from(data, 'base64'), { flush: true });
  }
  if (!versions.fits(tmp, v, major)) throw new Error('받은 파일에 앱이 온전히 들어 있지 않습니다');
  for (let i = 0; ; i++) try { return fs.renameSync(tmp, dir); } catch (e) { if (i > 9) throw e; await new Promise((r) => setTimeout(r, 300)); } // Windows의 백신이 막 쓴 파일을 잠깐 쥐고 있을 수 있다
}

// 'change'로 상태를 알린다. state: idle, checking, latest, loading, ready(받아 둠), manual(직접 받아야 함), failed(켜지지 않아 돌아옴), error
class Updater extends EventEmitter {
  // root: 받아 둘 폴더, version: 지금 켜진 버전. 나머지는 시험용
  constructor({ root, version, base, key, major = parseInt(process.versions.electron, 10), fetch = globalThis.fetch }) {
    super();
    Object.assign(this, { root, version, base: base || PAGE, key, major, fetch, at: 0, state: { state: 'idle' } });
  }
  set(state, version) { this.state = { state, version }; this.emit('change', this.state); }
  async get(file, ms) {
    const r = await this.fetch(`${this.base}/${file}`, { signal: AbortSignal.timeout(ms) });
    if (!r.ok) throw Object.assign(new Error(`${file}: HTTP ${r.status}`), { status: r.status });
    return Buffer.from(await r.arrayBuffer());
  }
  check() { return (this.busy ||= this.run().finally(() => { this.busy = null; })); }
  async run() {
    const kept = this.state.state === 'ready' ? this.state : null; // 받아 둔 것이 있으면 더 새것이 준비될 때까지 그대로 보여 준다
    const show = (...s) => { if (!kept) this.set(...s); };
    show('checking');
    try {
      const m = await this.get('latest/download/update.json', 30000).then((b) => read(b.toString(), this.key), (e) => { if (e.status === 404) return null; throw e; }); // 자동 업데이트 파일 없이 배포한 버전
      this.at = Date.now();
      if (!m || !versions.newer(m.version, this.version)) return show('latest');
      if (versions.isBad(this.root, m.version)) return show('failed', m.version);
      if (!m.runtimes.includes(this.major)) return show('manual', m.version);
      if (kept?.version === m.version) return;
      if (!versions.fits(path.join(this.root, m.version), m.version, this.major)) {
        show('loading', m.version);
        const buf = await this.get(`download/v${m.version}/${m.file}`, 600000);
        if (crypto.createHash('sha256').update(buf).digest('hex') !== m.sha256) throw new Error('받은 파일이 서명된 것과 다릅니다');
        await unpack(buf, this.root, m.version, this.major);
      }
      this.set('ready', m.version);
    } catch (e) { console.error('업데이트 확인', e.message); show('error'); }
  }
}
module.exports = { Updater, read, unpack, PAGE, KEY };
