// 계정 서버 검사: 구글 id 토큰 확인(진짜처럼 RS256으로 서명한 시험 토큰) · 가짜 토큰 거절 · 클라우드 저장 · 다른 기기 충돌 · 로그아웃
// 사용법: node tests/auth_server.js   → 문제가 없으면 "no errors" (처음 한 번 cd server && npm install)
const { spawn } = require('child_process'), crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path');
const errs = [], fail = m => errs.push(m);
const PORT = 19900 + Math.floor(Math.random() * 90), BASE = `http://127.0.0.1:${PORT}`, CID = 'test-client.apps.googleusercontent.com';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dotauth-'));
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };
fs.writeFileSync(path.join(dir, 'jwks.json'), JSON.stringify({ keys: [jwk] }));
const b64u = b => Buffer.from(b).toString('base64url');
function idToken(o = {}, key = privateKey, hdr = {}) {
  const now = Math.floor(Date.now() / 1000);
  const h = b64u(JSON.stringify({ alg: 'RS256', kid: 'k1', typ: 'JWT', ...hdr })), p = b64u(JSON.stringify({ iss: 'https://accounts.google.com', aud: CID, sub: '1234567890', email: 'player@example.com', name: '도트 플레이어', iat: now, exp: now + 3600, ...o }));
  return h + '.' + p + '.' + b64u(crypto.sign('RSA-SHA256', Buffer.from(h + '.' + p), key));
}
const call = async (method, url, body, token) => {
  const r = await fetch(BASE + url, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body == null ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
  let j = null; try { j = await r.json(); } catch (e) {}
  return { s: r.status, j, h: r.headers };
};
(async () => {
  const srv = spawn('node', [path.join(__dirname, '..', 'server', 'index.js')], { env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, GOOGLE_CLIENT_ID: CID, GOOGLE_JWKS_FILE: path.join(dir, 'jwks.json'), AUTH_TEST: '1' }, stdio: 'pipe' });
  let out = ''; srv.stdout.on('data', d => out += d); srv.stderr.on('data', d => out += d);
  try {
    for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch (e) {} await new Promise(r => setTimeout(r, 100)); }
    // 1) 진짜처럼 서명한 토큰 → 세션
    const a = await call('POST', '/auth/google', { idToken: idToken() });
    if (a.s !== 200 || !a.j.token || a.j.account.name !== '도트 플레이어' || a.j.save !== null) fail('구글 로그인 ' + JSON.stringify(a));
    if (a.j && a.j.account && a.j.account.email !== 'pl***@example.com') fail('이메일 가리기 ' + (a.j.account && a.j.account.email));
    // 2) 가짜 토큰은 모두 거절
    const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
    const bad = {
      '다른 열쇠로 서명': idToken({}, other), '받는 곳(aud) 다름': idToken({ aud: 'someone-else' }), '만료': idToken({ exp: Math.floor(Date.now() / 1000) - 3600, iat: Math.floor(Date.now() / 1000) - 7200 }),
      '발급자 다름': idToken({ iss: 'https://evil.example' }), '없는 열쇠 번호': idToken({}, privateKey, { kid: 'nope' }), 'alg none': (() => { const t = idToken().split('.'); return b64u(JSON.stringify({ alg: 'none', kid: 'k1' })) + '.' + t[1] + '.'; })(),
      '내용 바꿔치기': (() => { const t = idToken().split('.'); return t[0] + '.' + b64u(JSON.stringify({ ...JSON.parse(Buffer.from(t[1], 'base64url')), sub: '999' })) + '.' + t[2]; })(),
      '빈 값': '', '숫자': 12345, '아주 긴 값': 'x'.repeat(10000),
    };
    for (const [k, t] of Object.entries(bad)) { const r = await call('POST', '/auth/google', { idToken: t }); if (r.s !== 401 && r.s !== 413) fail(`가짜 토큰(${k})이 통과함 ${r.s}`); }
    // 3) 클라우드 저장
    const T = a.j.token, code = 'DOTCLOUD1.' + 'A'.repeat(500);
    if ((await call('GET', '/save')).s !== 401) fail('로그인 없이 저장을 읽음');
    if ((await call('GET', '/save', null, 'x'.repeat(30))).s !== 401) fail('가짜 세션으로 저장을 읽음');
    if ((await call('PUT', '/save', { code: 'hello' }, T)).s !== 400) fail('이상한 저장 형식을 받음');
    const p1 = await call('PUT', '/save', { code, base: 0 }, T); if (p1.s !== 200 || !p1.j.at) fail('저장 실패 ' + JSON.stringify(p1));
    const g1 = await call('GET', '/save', null, T); if (g1.j.code !== code || g1.j.at !== p1.j.at) fail('저장을 다시 못 읽음');
    // 다른 기기(같은 계정으로 또 로그인)가 더 새로 올리면, 오래된 기기의 저장은 409
    const b = await call('POST', '/auth/google', { idToken: idToken() }); if (!b.j.save || b.j.save.at !== p1.j.at) fail('같은 계정 두 번째 로그인에 저장 정보가 없음');
    const p2 = await call('PUT', '/save', { code: code + 'B', base: p1.j.at }, b.j.token); if (p2.s !== 200) fail('두 번째 기기 저장 실패');
    const stale = await call('PUT', '/save', { code: code + 'C', base: p1.j.at }, T); if (stale.s !== 409) fail('오래된 기기가 새 저장을 덮어씀 ' + stale.s);
    const forced = await call('PUT', '/save', { code: code + 'D', base: p1.j.at, force: true }, T); if (forced.s !== 200) fail('고른 뒤 덮어쓰기(force)가 안 됨');
    // 다른 계정은 남의 저장을 못 봐요
    const c = await call('POST', '/auth/google', { idToken: idToken({ sub: '555' }) }); const gc = await call('GET', '/save', null, c.j.token); if (gc.j.code !== null) fail('다른 계정의 저장이 보임');
    // 테스트 토큰 (AUTH_TEST=1)
    const t = await call('POST', '/auth/google', { idToken: 'test-abcdef' }); if (t.s !== 200 || t.j.account.provider !== 'test') fail('테스트 토큰');
    // 너무 큰 저장
    const big = await call('PUT', '/save', JSON.stringify({ code: 'DOTCLOUD1.' + 'A'.repeat(3.2 * 1024 * 1024), base: 0, force: true }), T); if (big.s !== 413 && big.s !== 400) fail('너무 큰 저장을 받음 ' + big.s);
    // CORS 미리 묻기
    const o = await fetch(BASE + '/save', { method: 'OPTIONS' }); if (o.status !== 204 || !/authorization/.test(o.headers.get('access-control-allow-headers') || '')) fail('CORS 미리 묻기');
    // 로그아웃하면 그 세션은 끝
    if ((await call('POST', '/logout', {}, T)).s !== 200) fail('로그아웃 실패');
    if ((await call('GET', '/save', null, T)).s !== 401) fail('로그아웃한 세션으로 저장을 읽음');
    if ((await call('GET', '/save', null, b.j.token)).s !== 200) fail('다른 기기 세션까지 끊김');
    // 서버가 살아 있고 경쟁전 쪽도 그대로
    if (!(await fetch(BASE + '/health')).ok) fail('서버가 죽음');
    if (!(await fetch(BASE + '/top')).ok) fail('/top 이 안 됨');
  } catch (e) { fail('예외 ' + e.stack); }
  srv.kill();
  if (errs.length) { console.log(out.slice(-1500)); console.log(errs.join('\n')); process.exit(1); }
  console.log('no errors');
})();
