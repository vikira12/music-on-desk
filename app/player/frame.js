// 확장과 앱이 주고받는 메시지의 꼴(Chrome Native Messaging과 같다: 4바이트 길이 + JSON)과 만나는 자리
const crypto = require('node:crypto');
const os = require('node:os');
const path = require('node:path');

const MAX = 4 * 1024 * 1024;

function encode(obj) {
  const body = Buffer.from(JSON.stringify(obj)), b = Buffer.allocUnsafe(4 + body.length);
  b.writeUInt32LE(body.length); body.copy(b, 4);
  return b;
}
// 나뉘거나 붙어 온 조각을 메시지로 잇는다. 너무 크거나 JSON이 아니면 onError를 한 번 부르고 그만 읽는다
function decoder(onMessage, onError) {
  let buf = Buffer.alloc(0), dead = false;
  return (chunk) => {
    if (dead) return;
    buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
    while (!dead && buf.length >= 4) {
      const n = buf.readUInt32LE(0);
      if (n > MAX) { dead = true; return onError(new Error('메시지가 너무 큼')); }
      if (buf.length < 4 + n) return;
      let m; try { m = JSON.parse(buf.toString('utf8', 4, 4 + n)); } catch (e) { dead = true; return onError(e); }
      buf = buf.subarray(4 + n);
      onMessage(m);
    }
  };
}
// 리눅스와 Mac은 나만 들어가는 폴더의 소켓, Windows는 사용자마다 다른 파이프. ythost.cs의 규칙과 같아야 한다
function endpoint({ platform = process.platform, env = process.env, home = os.homedir(), user } = {}) {
  if (env.MOD_LINK) return env.MOD_LINK;
  if (platform === 'win32') return `\\\\.\\pipe\\music-on-desk-${crypto.createHash('sha256').update(user || os.userInfo().username).digest('hex').slice(0, 12)}`;
  if (platform === 'darwin') return path.posix.join(home, 'Library', 'Application Support', 'music on desk', 'link.sock');
  return env.XDG_RUNTIME_DIR ? path.posix.join(env.XDG_RUNTIME_DIR, 'music-on-desk.sock') : path.posix.join(home, '.config', 'music-on-desk', 'link.sock');
}
module.exports = { encode, decoder, endpoint };
