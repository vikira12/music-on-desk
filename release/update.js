// 자동 업데이트 파일을 만든다: node release/update.js <앱 코드 폴더> <개인 키 pem> <결과 폴더>
//   update-<버전>.gz  앱 코드를 { 이름: base64 }로 묶어 누른 것
//   update.json       그 버전과 해시. 개인 키로 서명한다. 앱(app/update.js)은 서명이 맞는 것만 쓴다
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

function pack(dir) {
  const files = {};
  (function walk(at) {
    for (const e of fs.readdirSync(path.join(dir, at), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const name = at ? `${at}/${e.name}` : e.name;
      if (e.isDirectory()) walk(name); else files[name] = fs.readFileSync(path.join(dir, name)).toString('base64');
    }
  })('');
  return zlib.gzipSync(JSON.stringify(files), { level: 9 });
}
function sign(info, pem) {
  const body = JSON.stringify(info);
  return JSON.stringify({ body, sig: crypto.sign('sha256', Buffer.from(body), pem).toString('base64') }, null, 1) + '\n';
}
// 돌려주는 값: 버전과 만든 파일의 크기
function build(dir, pem, out) {
  const { version, runtimes } = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')), buf = pack(dir), file = `update-${version}.gz`;
  fs.writeFileSync(path.join(out, file), buf);
  fs.writeFileSync(path.join(out, 'update.json'), sign({ version, file, sha256: crypto.createHash('sha256').update(buf).digest('hex'), runtimes }, pem));
  return { version, file, size: buf.length };
}
module.exports = { pack, sign, build };
if (require.main === module) {
  const [dir, pem, out] = process.argv.slice(2), r = build(dir, fs.readFileSync(pem, 'utf8'), out);
  console.log(`자동 업데이트 파일: ${r.file} (${(r.size / 1e6).toFixed(1)} MB)`);
}
