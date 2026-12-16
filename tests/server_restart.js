// 무료 서버처럼 잠들었다 깨도(서버 파일이 지워지고 다시 켜짐) 경쟁전이 이어지는지 + 서버가 게임 화면을 보여 주는지
//  1) 게임 화면: / · /index.html (dot-server 표시가 들어감, gzip) · /sw.js · 아이콘. 정해 둔 파일 말고는 404 (../ 로 다른 파일 못 봄)
//  2) 씨앗을 받은 뒤 서버가 다시 켜지고 파일이 지워져도: 서명(sig)이 맞으면 50층(테스트 2층) 판을 받아요. 서명 없거나 틀리면 거절
//  3) 플레이어 기록(점수·파티)은 서버가 준 서명 표(tok)로 되살아나요 → 다시 켜진 뒤에도 친구 대전·랭크 대전이 돼요. 남의 표·고친 표는 안 통해요
//  4) 같은 씨앗 판을 두 번 보내면 거절
// 사용법: (cd server && npm install) 한 번, 그다음 node tests/server_restart.js → "no errors"
const { spawn } = require('child_process'), path = require('path'), os = require('os'), fs = require('fs'), http = require('http'), zlib = require('zlib');
const WebSocket = require('../server/node_modules/ws');
const E = require('../src/engine.js'), D = require('../src/data.js');
const WAVES = 2, PORT = 17000 + Math.floor(Math.random() * 900), SECRET = 'test-secret-' + Math.random();
E.BAL.ranked.maxWave = WAVES;
const errs = [], fail = m => { errs.push(m); console.log('FAIL', m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const rid = () => require('crypto').randomBytes(16).toString('base64url');
let srv = null, srvLog = '';
function start() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dotrs-'));   // 켤 때마다 빈 폴더 = 파일이 지워진 서버
  srv = spawn('node', [path.join(__dirname, '../server/index.js')], { env: { ...process.env, PORT, DATA_DIR: dir, RANKED_WAVES: WAVES, TURN_SEC: 3, RANK_SECRET: SECRET, PAIR_WAIT: 0, NEW_PER_HOUR: 20 }, stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stdout.on('data', d => { srvLog += d; }); srv.stderr.on('data', d => { srvLog += d; });
}
async function stop() { if (!srv) return; const s = srv; srv = null; s.kill('SIGKILL'); await new Promise(r => s.on('exit', r)); }
function get(p, hdr = {}) {
  return new Promise((ok, no) => {
    const go = n => http.get({ host: '127.0.0.1', port: PORT, path: p, headers: hdr }, res => { const ch = []; res.on('data', c => ch.push(c)); res.on('end', () => ok({ code: res.statusCode, h: res.headers, body: Buffer.concat(ch) })); })
      .on('error', e => n > 0 ? setTimeout(() => go(n - 1), 100) : no(e));
    go(50);
  });
}
class Cli {
  constructor(name) { this.name = name; this.pid = rid(); this.key = rid(); this.box = []; this.waiters = []; this.tok = null; }
  async open() { for (let i = 0; i < 60; i++) { try { await this._open(); return this; } catch (e) { await sleep(100); } } throw new Error('서버에 못 붙음'); }
  _open() {
    return new Promise((res, rej) => {
      const ws = new WebSocket('ws://127.0.0.1:' + PORT); this.ws = ws;
      ws.on('open', () => { ws.send(JSON.stringify({ t: 'hello', pid: this.pid, key: this.key, name: this.name, ever: E.ENGINE_VER, tok: this.tok || undefined })); res(); });
      ws.on('error', rej);
      ws.on('message', d => { const m = JSON.parse(d); if (m.tok) this.tok = m.tok; this.box.push(m); this.waiters = this.waiters.filter(w => !w(m)); });
    });
  }
  close() { try { this.ws.terminate(); } catch (e) {} }
  send(m) { const now = Date.now(), at = Math.max(now, this.next || 0); this.next = at + 50; const ws = this.ws; setTimeout(() => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); }, at - now); }
  wait(f, ms = 15000) {
    const i = this.box.findIndex(f); if (i >= 0) return Promise.resolve(this.box.splice(i, 1)[0]);
    return new Promise((res, rej) => {
      const to = setTimeout(() => rej(new Error(`${this.name}: 기다리던 메시지가 안 옴 (받은 것: ${this.box.slice(-6).map(m => m.t + (m.code ? ':' + m.code : '')).join(' ')})`)), ms);
      this.waiters.push(m => { if (!f(m)) return false; clearTimeout(to); const k = this.box.indexOf(m); if (k >= 0) this.box.splice(k, 1); res(m); return true; });
    });
  }
}
// 봇이 경쟁전(서버 씨앗)을 깨요. 마지막 층도 보상을 받은 뒤 다음으로 가면 끝
const lines = D.LINE_LIST.filter(L => L.cost >= 2 && L.cost <= 4 && L.kind !== 'L').map(L => L.id);
function botRun(seed, k) {
  const run = E.newRun([lines[k % lines.length], lines[(k * 5 + 3) % lines.length]], seed, 'ranked', { strict: true, askLearn: true });
  let g = 0;
  while (!run.over && g++ < 50) {
    if (E.isTransition(run.wave + 1) && run.wave < WAVES) { const o = E.biomeOptions(run); E.chooseBiome(run, E.pickBiome(run, o), false); }
    E.startWave(run); if (run.over) break;
    if (run.kind === 'chest') E.openChest(run);
    let t = 0;
    while (!run.battleOver && !run.over && t++ < 300) { const ev = E.act(run, E.botAction(run)); for (const x of ev) if (x.t === 'learn') E.chooseLearn(run, x.uid, x.move, -1); }
    if (run.over) break;
    while (E.nextCatch(run)) E.addCaught(run, run.party.length < E.BAL.party ? undefined : -1);
    if (run.fled) continue;
    const rw = E.genRewards(run), id = rw.find(x => !D.ITEMS[x].target && !x.startsWith('tm_') && x !== 'recall');
    if (id) E.applyItem(run, id); E.rewardDone(run, rw, id || null);
  }
  return run;
}
// 서버 씨앗으로 이길 때까지
async function earn(c, k, restartBetween) {
  for (let i = 0; i < 25; i++) {
    await sleep(60); c.send({ t: 'seed' }); const s = await c.wait(m => m.t === 'seed');
    if (typeof s.sig !== 'string') fail('씨앗에 서명이 없음');
    const run = botRun(s.seed, k + i); if (!run.won) continue;
    return { run, sig: s.sig };
  }
  fail(c.name + ' 판을 못 깸'); return null;
}
async function play(c) {
  const start = await c.wait(m => m.t === 'match', 20000);
  let view = start.view, n = start.n, end = null;
  const choose = () => { if (!(view.need && view.need[0])) return; const a = view.needSwitch ? { kind: 'switch', i: view.party.findIndex((m, i) => m.hp > 0 && i !== view.active) } : { kind: 'move', i: 0 }; c.send({ t: 'act', n, a }); };
  choose();
  while (!end) { const m = await c.wait(x => x.t === 'res' || x.t === 'end' || x.t === 'auto', 30000); if (m.t === 'auto') continue; if (m.t === 'end') { end = m; break; } view = m.view; n = m.n; choose(); }
  return { start, end };
}

(async () => {
  start();
  try {
    // 1) 게임 화면
    const idx = await get('/', { 'accept-encoding': 'gzip' });
    const html = idx.h['content-encoding'] === 'gzip' ? zlib.gunzipSync(idx.body).toString('utf8') : idx.body.toString('utf8');
    if (idx.code !== 200 || !/text\/html/.test(idx.h['content-type'])) fail('게임 화면 ' + idx.code);
    if (idx.h['content-encoding'] !== 'gzip') fail('게임 화면을 압축해서 안 보냄');
    if (!html.includes('<meta name="dot-server" content="1">')) fail('게임 화면에 서버 표시가 없음');
    if (!html.includes(E.ENGINE_VER)) fail('게임 화면이 지금 엔진 버전이 아님');
    const plain = await get('/index.html'); if (plain.code !== 200 || plain.h['content-encoding'] || !plain.body.toString('utf8').includes('dot-server')) fail('/index.html (압축 없이)');
    const again = await get('/index.html', { 'if-none-match': plain.h.etag }); if (again.code !== 304) fail('같은 화면인데 다시 보냄 ' + again.code);
    for (const p of ['/sw.js', '/manifest.webmanifest', '/icons/icon-192.png', '/privacy.html']) { const r = await get(p); if (r.code !== 200 || !r.body.length) fail(p + ' ' + r.code); }
    for (const p of ['/server/index.js', '/../server/index.js', '/%2e%2e/server/index.js', '/src/engine.js', '/data/db.json', '/README.md', '/.git/config']) { const r = await get(p); if (r.code !== 404) fail(`${p} 가 열림 (${r.code})`); }
    if ((await get('/health')).body.toString() !== 'ok') fail('/health');

    // 2) 씨앗을 받고 → 서버가 다시 켜지고 파일이 지워짐 → 서명으로 판을 받아요
    const A = await new Cli('하나').open(), B = await new Cli('둘이').open();
    await A.wait(m => m.t === 'me'); await B.wait(m => m.t === 'me');
    const ea = await earn(A, 1), eb = await earn(B, 7);
    A.close(); B.close(); await stop(); start();    // 잠들었다 깸 (서버 파일 없음)
    await A.open(); await B.open();
    await A.wait(m => m.t === 'me'); await B.wait(m => m.t === 'me');
    A.send({ t: 'submit', start: ea.run.recStart, rec: ea.run.rec }); let r = await A.wait(m => m.t === 'team');
    if (r.ok) fail('서명 없이 다시 켜진 서버가 판을 받음');
    A.send({ t: 'submit', start: ea.run.recStart, rec: ea.run.rec, sig: eb.sig }); r = await A.wait(m => m.t === 'team');
    if (r.ok) fail('남의 씨앗 서명이 통함');
    A.send({ t: 'submit', start: ea.run.recStart, rec: ea.run.rec, sig: ea.sig.replace(/.$/, c => c === 'A' ? 'B' : 'A') }); r = await A.wait(m => m.t === 'team');
    if (r.ok) fail('고친 서명이 통함');
    A.send({ t: 'submit', start: ea.run.recStart, rec: ea.run.rec, sig: ea.sig }); r = await A.wait(m => m.t === 'team');
    if (!r.ok) fail('서명이 맞는데 판을 못 받음: ' + r.why);
    B.send({ t: 'submit', start: eb.run.recStart, rec: eb.run.rec, sig: eb.sig }); r = await B.wait(m => m.t === 'team');
    if (!r.ok) fail('B 판을 못 받음: ' + r.why);
    // 4) 같은 씨앗 두 번
    A.send({ t: 'submit', start: ea.run.recStart, rec: ea.run.rec, sig: ea.sig }); r = await A.wait(m => m.t === 'team');
    if (r.ok) fail('같은 판을 두 번 받음');
    const pa = await A.wait(m => m.t === 'me' && m.hasTeam); await B.wait(m => m.t === 'me' && m.hasTeam);
    if (!pa.tok) fail('기록 표(tok)가 없음');

    // 3) 파티를 받은 뒤 서버가 또 다시 켜짐 → 표로 되살려서 랭크 대전 → 점수
    A.close(); B.close(); await stop(); start();
    await A.open(); await B.open();
    const ra = await A.wait(m => m.t === 'me'), rb = await B.wait(m => m.t === 'me');
    if (!ra.hasTeam || !ra.hasLast || !rb.hasTeam) fail('다시 켜진 뒤 파티가 안 되살아남 ' + JSON.stringify({ a: [ra.hasTeam, ra.hasLast], b: [rb.hasTeam, rb.hasLast] }));
    if (ra.name !== '하나') fail('이름이 안 되살아남 ' + ra.name);
    A.send({ t: 'queue' }); B.send({ t: 'queue' });
    const [ga, gb] = await Promise.all([play(A), play(B)]);
    if (ga.start.kind !== 'ranked') fail('랭크 대전이 아님 ' + ga.start.kind);
    const pts = [ga.end.pts, gb.end.pts].sort((x, y) => x - y).join();
    if (pts !== '0,30' && !(ga.end.win == null && gb.end.win == null)) fail('점수 ' + pts);
    await A.wait(m => m.t === 'me'); await B.wait(m => m.t === 'me');

    // 또 다시 켜짐 → 점수·전적이 되살아나고, 친구 대전(방 코드)도 돼요
    const winTok = ga.end.pts > gb.end.pts ? A : B;
    A.close(); B.close(); await stop(); start();
    await A.open(); await B.open();
    const ma = await A.wait(m => m.t === 'me'), mb = await B.wait(m => m.t === 'me');
    if ([ma.pts, mb.pts].sort((x, y) => x - y).join() !== pts) fail('다시 켜진 뒤 점수 ' + ma.pts + ' ' + mb.pts);
    if (ma.w + ma.l + mb.w + mb.l < 2) fail('다시 켜진 뒤 전적이 사라짐');
    if (ma.hasTeam || mb.hasTeam) fail('랭크 대전에 쓴 파티가 또 랭크 대전에 쓰임');
    A.send({ t: 'room' }); const room = await A.wait(m => m.t === 'room');
    B.send({ t: 'join', code: room.code });
    const [fa] = await Promise.all([play(A), play(B)]);
    if (fa.start.kind !== 'friend' || fa.end.delta !== 0) fail('친구 대전 ' + fa.start.kind);
    void winTok;

    // 남의 표로 되살리기 · 고친 표 → 안 통해요 (새 기록으로 시작)
    A.close(); B.close(); await stop(); start();
    const X = new Cli('남의표'); X.tok = A.tok; await X.open();
    const mx = await X.wait(m => m.t === 'me');
    if (mx.pts || mx.hasLast) fail('남의 표로 기록을 가져감');
    const Y = new Cli('고친표'); Y.pid = A.pid; Y.key = A.key;
    const [b64, sig] = A.tok.split('.'); const o = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8')); o.pts = 9999;
    Y.tok = Buffer.from(JSON.stringify(o)).toString('base64url') + '.' + sig; await Y.open();
    const my = await Y.wait(m => m.t === 'me');
    if (my.pts === 9999) fail('고친 표가 통함');
    X.close(); Y.close();
  } catch (e) { fail('테스트 멈춤: ' + e.message); }
  await stop();
  if (errs.length) console.log(srvLog.slice(-2000));
  console.log(errs.length ? `${errs.length} errors` : 'no errors');
  process.exit(errs.length ? 1 : 0);
})();
