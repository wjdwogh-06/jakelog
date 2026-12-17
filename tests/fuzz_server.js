// 서버 퍼징: 이상한 메시지(모양·종류·크기·순서)를 마구 보내고, 접속을 끊었다 붙이고, 같은 번호로 여러 곳에서 붙어 봐요.
// 찾는 것: 서버가 죽음 · 처리 중 예외('처리 오류' 로그) · 이상한 값이 점수에 들어감 · 정상 플레이어가 더는 못 씀
// 사용법: (cd server && npm install) 한 번, node tests/fuzz_server.js [접속 수=40] [씨앗]  → "no errors"
const { spawn } = require('child_process'), path = require('path'), os = require('os'), fs = require('fs'), http = require('http'), crypto = require('crypto');
const WebSocket = require('../server/node_modules/ws');
const E = require('../src/engine.js');
const PORT = 20000 + Math.floor(Math.random() * 900), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dotfz-'));
const srv = spawn('node', [path.join(__dirname, '../server/index.js')], { env: { ...process.env, PORT, DATA_DIR: dir, RANKED_WAVES: 3, TURN_SEC: 2, GHOST_WAIT: 1, NEW_PER_HOUR: 1000, SEED_PER_HOUR: 1000 }, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; srv.stdout.on('data', d => (log += d)); srv.stderr.on('data', d => (log += d));
let died = false; srv.on('exit', c => { died = true; });
const errs = [], fail = m => { errs.push(m); console.log('FAIL', m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const rid = () => crypto.randomBytes(16).toString('base64url');
let rs = +process.argv[3] || 99; const R = () => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; return (rs >>> 0) / 4294967296; };
const pick = a => a[Math.floor(R() * a.length)];
const VALS = [null, true, false, 0, -1, 1, 1e308, -1e308, 'x', '', 'a'.repeat(5000), [], {}, [1, 2, 3], { a: { b: { c: {} } } }, '__proto__', 'constructor', '<script>alert(1)</script>', '‮evil', NaN];
const TYPES = ['hello', 'ping', 'name', 'seed', 'submit', 'queue', 'cancel', 'ghost', 'room', 'join', 'act', 'forfeit', 'zzz', '__proto__', 'constructor', 'toString'];
function randomMsg(pid, key) {
  const t = pick(TYPES), m = { t };
  if (R() < 0.3) Object.assign(m, { pid, key, ever: E.ENGINE_VER });
  for (let k = 0; k < 3; k++) m[pick(['name', 'code', 'n', 'a', 'start', 'rec', 'pid', 'key', 'ever', 'i', '__proto__'])] = pick(VALS);
  if (t === 'act') m.a = pick([{ kind: 'move', i: pick(VALS) }, { kind: 'switch', i: pick(VALS) }, pick(VALS)]);
  if (t === 'submit') { m.start = pick([{ lineIds: pick(VALS), seed: pick(VALS), mode: 'ranked', opts: { strict: true, shiny: pick(VALS), gifts: pick(VALS) } }, { lineIds: ['constructor'], seed: 1, mode: 'ranked', opts: { strict: true } }, { lineIds: [1, 2], seed: 1, mode: 'ranked', opts: { strict: true } }, pick(VALS)]); m.rec = pick([[['act', { kind: 'move', i: 0 }]], [['__proto__']], [['startWave'], ['constructor', 1]], Array.from({ length: 3000 }, () => ['startWave']), [[1, 2, 3]], pick(VALS)]); }
  return m;
}
const health = () => new Promise(r => { http.get(`http://127.0.0.1:${PORT}/health`, res => { let b = ''; res.on('data', d => (b += d)); res.on('end', () => r(b)); }).on('error', () => r('down')); });
function client(pid, key) {
  return new Promise(res => {
    const ws = new WebSocket('ws://127.0.0.1:' + PORT); const box = [];
    ws.on('open', () => res({ ws, box }));
    ws.on('message', d => { try { box.push(JSON.parse(d)); } catch (e) { box.push({ bad: String(d).slice(0, 50) }); } });
    ws.on('error', () => res({ ws, box, err: true }));
  });
}
(async () => {
  for (let i = 0; i < 50 && (await health()) !== 'ok'; i++) await sleep(100);
  const t0 = Date.now(), ids = Array.from({ length: 6 }, () => [rid(), rid()]);
  let sent = 0;
  // 1) 무작위 메시지 폭탄 (여러 접속, 같은 번호 여러 접속 포함)
  for (let round = 0; round < (+process.argv[2] || 40); round++) {
    const [pid, key] = pick(ids), c = await client(pid, key);
    if (c.err) { fail('접속 실패'); break; }
    if (R() < 0.7) c.ws.send(JSON.stringify({ t: 'hello', pid, key, name: pick(['좋은이름', '<b>x</b>', '‮abc', 'a'.repeat(50)]), ever: E.ENGINE_VER }));
    for (let k = 0; k < 25; k++) {
      const kind = R();
      if (kind < 0.08) c.ws.send('{"t":');                                  // 깨진 JSON
      else if (kind < 0.12) c.ws.send(Buffer.from([0, 1, 2, 255]));        // 이진
      else if (kind < 0.14) c.ws.send(JSON.stringify([1, 2, 3]));           // 배열
      else if (kind < 0.16) c.ws.send('"hello"');                            // 문자열
      else if (kind < 0.18) c.ws.send(JSON.stringify({ t: 'hello', pid: '__proto__', key: 'x'.repeat(20) }));
      else c.ws.send(JSON.stringify(randomMsg(pid, key)));
      sent++;
      if (R() < 0.1) await sleep(5);
    }
    await sleep(R() < 0.5 ? 20 : 120);
    if (R() < 0.8) c.ws.close(); else c.ws.terminate();
    if (died) break;
  }
  // 2) 아주 큰 메시지
  { const c = await client(rid(), rid()); try { c.ws.send('x'.repeat(4 * 1024 * 1024)); } catch (e) {} await sleep(300); c.ws.terminate(); }
  await sleep(500);
  if (died) fail('서버가 죽었어요');
  if ((await health()) !== 'ok') fail('서버가 응답하지 않아요');
  // 3) 폭탄 뒤에도 새 플레이어가 정상으로 쓸 수 있어야 해요
  const [pid, key] = [rid(), rid()], c = await client(pid, key);
  c.ws.send(JSON.stringify({ t: 'hello', pid, key, name: '정상', ever: E.ENGINE_VER })); await sleep(300);
  const me = c.box.find(m => m.t === 'me'); if (!me || me.name !== '정상' || me.pts !== 0) fail('폭탄 뒤 새 플레이어 접속 이상 ' + JSON.stringify(c.box.slice(0, 2)));
  c.ws.send(JSON.stringify({ t: 'seed' })); await sleep(200);
  if (!c.box.some(m => m.t === 'seed' && Number.isInteger(m.seed))) fail('폭탄 뒤 씨앗 못 받음');
  c.ws.close();
  // 3-1) 대전 중 난장판: 진짜 팀으로 대전을 붙인 뒤, 이상한 행동·지난 턴 번호·대전 중 매칭/방/씨앗·끊고 다시 붙기·두 곳 동시 접속
  {
    E.BAL.ranked.maxWave = 3;
    const D = require('../src/data.js'), lines = D.LINE_LIST.filter(L => L.cost >= 2 && L.cost <= 4).map(L => L.id);
    const botRun = (seed, k) => {
      const run = E.newRun([lines[k % lines.length], lines[(k * 5 + 3) % lines.length]], seed, 'ranked', { strict: true });
      for (let g = 0; !run.over && g < 20; g++) {
        if (E.isTransition(run.wave + 1)) { const o = E.biomeOptions(run); E.chooseBiome(run, E.pickBiome(run, o), false); }
        E.startWave(run); if (run.kind === 'chest') E.openChest(run);
        for (let t = 0; !run.battleOver && !run.over && t < 300; t++) E.act(run, E.botAction(run));
        if (run.over) break;
        while (E.nextCatch(run)) E.addCaught(run, run.party.length < 7 ? undefined : -1);
        if (!run.fled) { const l = E.genRewards(run); E.rewardDone(run, l, null); }
      }
      return run;
    };
    const P = [], conn = async (pid, key) => { const c = await client(pid, key); c.ws.send(JSON.stringify({ t: 'hello', pid, key, name: '난장' + P.length, ever: E.ENGINE_VER })); await sleep(120); return c; };
    for (let k = 0; k < 2; k++) {
      const id = [rid(), rid()], c = await conn(...id);
      let ok = false;
      for (let i = 0; i < 25 && !ok; i++) {
        c.box.length = 0; c.ws.send(JSON.stringify({ t: 'seed' })); await sleep(80);
        const sd = c.box.find(m => m.t === 'seed'); if (!sd) continue;
        const run = botRun(sd.seed, k * 11 + i); if (!run.won) continue;
        c.ws.send(JSON.stringify({ t: 'submit', start: run.recStart, rec: run.rec })); await sleep(400);
        ok = c.box.some(m => m.t === 'team' && m.ok);
      }
      if (!ok) fail('난장판용 팀을 못 만듦');
      P.push({ id, c, all: [c] });   // all: 끊고 다시 붙은 접속까지 다 (대전이 시작됐는지 볼 때 예전 접속이 받은 것도 봐요)
    }
    for (const p of P) p.c.ws.send(JSON.stringify({ t: 'queue' }));
    await sleep(1500);
    let ended = 0;
    for (let step = 0; step < 220 && ended < 2; step++) {
      const p = pick(P), c = p.c;
      const last = [...c.box].reverse().find(m => m.t === 'res' || m.t === 'match'), n = last ? last.n : 0;
      const r = R();
      if (r < 0.45) c.ws.send(JSON.stringify({ t: 'act', n, a: { kind: 'move', i: Math.floor(R() * 4) } }));
      else if (r < 0.55) c.ws.send(JSON.stringify({ t: 'act', n: n + pick([-1, 1, 100]), a: { kind: 'switch', i: Math.floor(R() * 7) } }));
      else if (r < 0.62) c.ws.send(JSON.stringify({ t: 'act', n, a: pick([{ kind: 'switch', i: 'constructor' }, { kind: 'move', i: NaN }, null, { kind: 'ball' }]) }));
      else if (r < 0.72) c.ws.send(JSON.stringify({ t: pick(['queue', 'ghost', 'room', 'seed', 'cancel', 'join']), code: '000000' }));
      else if (r < 0.78) { c.ws.terminate(); await sleep(50); p.c = await conn(...p.id); p.all.push(p.c); }   // 끊고 다시
      else if (r < 0.81) { const dup = await conn(...p.id); await sleep(50); dup.ws.close(); }   // 같은 번호로 또 접속
      else if (r < 0.82) c.ws.send(JSON.stringify({ t: 'forfeit' }));
      await sleep(30 + R() * 60);
      ended = P.filter(q => q.all.some(x => x.box.some(m => m.t === 'end'))).length;
    }
    await sleep(3000);
    for (const p of P) { const e = p.c.box.filter(m => m.t === 'end').slice(-1)[0]; if (e && (!Number.isInteger(e.pts) || e.pts < 0)) fail('대전 뒤 점수 이상 ' + e.pts); }
    const got = P.map(p => p.all.reduce((k, x) => k + x.box.filter(m => m.t === 'res').length, 0));
    console.log('난장판 대전: 받은 턴 결과', got.join('/'), '· 끝남', P.filter(q => q.all.some(x => x.box.some(m => m.t === 'end'))).length, '· 다시 붙음', P.map(p => p.all.length - 1).join('/'));
    if (!P.some(p => p.all.some(x => x.box.some(m => m.t === 'match' || m.t === 'res')))) fail('난장판 대전이 시작되지 않음');
    for (const p of P) for (const x of p.all) try { x.ws.close(); } catch (e) {}
  }
  // 4) 서버 기록 점검: 이름에 꺾쇠·방향 바꾸는 글자 없음, 점수는 0 이상 정수
  await sleep(200); srv.kill('SIGTERM'); await sleep(400);
  try {
    const db = JSON.parse(fs.readFileSync(path.join(dir, 'db.json'), 'utf8'));
    for (const [id, p] of Object.entries(db.players)) {
      if (/[<>‪-‮⁦-⁩​-‏]/.test(p.name)) fail('이상한 글자가 든 이름: ' + JSON.stringify(p.name));
      if (!Number.isInteger(p.pts) || p.pts < 0) fail('이상한 점수: ' + p.pts);
      if (!/^[A-Za-z0-9_-]{16,40}$/.test(id)) fail('이상한 플레이어 번호: ' + id);
    }
    if (Object.getPrototypeOf(db.players) && db.players.__proto__ !== Object.prototype) fail('players 프로토타입이 바뀜');
  } catch (e) { fail('기록 읽기 실패 ' + e.message); }
  const crashes = log.split('\n').filter(l => /처리 오류|TypeError|RangeError|Uncaught/.test(l));
  if (crashes.length) fail('처리 중 예외 ' + crashes.length + '번:\n' + [...new Set(crashes.map(l => l.replace(/^\S+ /, '').slice(0, 160)))].slice(0, 6).join('\n'));
  console.log(`메시지 ${sent}개 · ${((Date.now() - t0) / 1000).toFixed(1)}초`);
  console.log(errs.join('\n') || 'no errors');
  process.exit(0);
})();
