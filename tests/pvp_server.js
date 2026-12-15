// 경쟁전 서버: 씨앗 → 50층(테스트는 3층) 판 기록 검사 → 매칭 → 실시간 1대1 → 점수 · 친구 대전 · 기록 상대 · 다시 접속 · 시간 초과 · 가짜 기록 거절
// 사용법: (cd server && npm install) 한 번, 그다음 node tests/pvp_server.js  → "no errors"
const { spawn } = require('child_process'), path = require('path'), os = require('os'), fs = require('fs');
const WebSocket = require('../server/node_modules/ws');
const E = require('../src/engine.js'), D = require('../src/data.js');
const WAVES = 3, PORT = 18000 + Math.floor(Math.random() * 1000);
E.BAL.ranked.maxWave = WAVES;
const errs = [], fail = m => { errs.push(m); console.log('FAIL', m); };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dotsv-'));
const srv = spawn('node', [path.join(__dirname, '../server/index.js')], { env: { ...process.env, PORT, DATA_DIR: dir, RANKED_WAVES: WAVES, TURN_SEC: 3, GHOST_WAIT: 1, SEED_PER_HOUR: 60, NEW_PER_HOUR: 7, PAY_TEST: '1', PAIR_WAIT: 1, ADMIN_KEY: 'k3y' }, stdio: ['ignore', 'pipe', 'pipe'] });
let srvLog = ''; srv.stdout.on('data', d => { srvLog += d; }); srv.stderr.on('data', d => { srvLog += d; });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const rid = () => require('crypto').randomBytes(16).toString('base64url');

class Cli {
  constructor(name) { this.name = name; this.pid = rid(); this.key = rid(); this.box = []; this.waiters = []; }
  async open() {
    for (let i = 0; i < 50; i++) { try { await this._open(); return this; } catch (e) { await sleep(100); } }
    throw new Error('서버에 못 붙음');
  }
  _open() {
    return new Promise((res, rej) => {
      const ws = new WebSocket('ws://127.0.0.1:' + PORT); this.ws = ws;
      ws.on('open', () => { ws.send(JSON.stringify({ t: 'hello', pid: this.pid, key: this.key, name: this.name, ever: E.ENGINE_VER })); res(); });
      ws.on('error', rej);
      ws.on('message', d => { const m = JSON.parse(d); this.box.push(m); this.waiters = this.waiters.filter(w => !w(m)); });
    });
  }
  // 사람처럼 1초에 20개 아래로 보내요 (서버는 1초 30개 넘으면 '너무 빨라요'로 버려요. 순서는 그대로)
  send(m) { const now = Date.now(), at = Math.max(now, this.next || 0); this.next = at + 50; const ws = this.ws; setTimeout(() => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); }, at - now); }
  // 조건에 맞는 메시지가 올 때까지 (이미 온 것부터 봐요)
  wait(f, ms = 15000) {
    const i = this.box.findIndex(f); if (i >= 0) return Promise.resolve(this.box.splice(i, 1)[0]);
    const at = (new Error().stack.split('\n')[2] || '').trim();   // 어디서 기다렸는지 (실패할 때 보여요)
    return new Promise((res, rej) => {
      const to = setTimeout(() => rej(new Error(`${this.name}: 기다리던 메시지가 안 옴 ${at} (받은 것: ${this.box.slice(-6).map(m => m.t + (m.code ? ":" + m.code : "")).join(" ")})`)), ms);
      this.waiters.push(m => { if (!f(m)) return false; clearTimeout(to); const k = this.box.indexOf(m); if (k >= 0) this.box.splice(k, 1); res(m); return true; });
    });
  }
}
// 봇으로 경쟁전 판 (서버 씨앗). 이길 때까지 새 씨앗
const lines = D.LINE_LIST.filter(L => L.cost >= 2 && L.cost <= 4 && L.kind !== 'L').map(L => L.id);
// lose: 일부러 지는 봇 (공격하지 않고 교체만 해요) — '진 판에 다음 층을 덧붙인 가짜 기록' 검사용
function botRun(seed, k, lose) {
  const pick = [lines[k % lines.length], lines[(k * 5 + 3) % lines.length]];
  const run = E.newRun(pick, seed, 'ranked', { strict: true, askLearn: true });
  let g = 0;
  while (!run.over && g++ < 50) {
    if (E.isTransition(run.wave + 1)) { const o = E.biomeOptions(run); E.chooseBiome(run, E.pickBiome(run, o), false); }
    E.startWave(run);
    if (run.kind === 'chest') E.openChest(run);
    let t = 0;
    while (!run.battleOver && !run.over && t++ < 300) {
      const alt = run.party.findIndex((m, i) => m.hp > 0 && i !== run.active);
      const ev = E.act(run, lose && (alt >= 0 || run.needSwitch) ? { kind: 'switch', i: alt } : lose ? { kind: 'move', i: 3 } : E.botAction(run)); for (const x of ev) if (x.t === 'learn') E.chooseLearn(run, x.uid, x.move, -1); }
    if (run.over) break;
    while (E.nextCatch(run)) E.addCaught(run, run.party.length < E.BAL.party ? undefined : -1);
    if (run.fled) continue;
    const rw = E.genRewards(run), id = rw.find(x => !D.ITEMS[x].target && !x.startsWith('tm_') && x !== 'recall');
    if (id) E.applyItem(run, id); E.rewardDone(run, rw, id || null);
  }
  return run;
}
async function earnTeam(c, k) {
  for (let i = 0; i < 20; i++) {
    await sleep(60); c.send({ t: 'seed' }); const s = await c.wait(m => m.t === 'seed');
    if (s.waves !== WAVES) fail('서버 층 수 ' + s.waves);
    const run = botRun(s.seed, k + i);
    if (!run.won) continue;
    c.send({ t: 'submit', start: run.recStart, rec: run.rec });
    const r = await c.wait(m => m.t === 'team');
    if (!r.ok) { fail(`${c.name} 진짜 판이 거절됨: ${r.why}`); return null; }
    return run;
  }
  fail(c.name + ' 3층을 못 깸'); return null;
}
// 대전 하나를 끝까지: 내 차례면 기술 0(또는 다음 동료). skip=true 면 한 번 안 골라서 시간 초과
async function play(c, opts = {}) {
  const start = await c.wait(m => m.t === 'match', 20000);
  let view = start.view, n = start.n, end = null, turns = 0, skipped = false, auto = false;
  const mine = () => view.need && view.need[0];
  const choose = () => {
    if (!mine()) return;
    if (opts.skip && !skipped) { skipped = true; return; }
    const party = view.party, a = view.needSwitch ? { kind: 'switch', i: party.findIndex((m, i) => m.hp > 0 && i !== view.active) } : { kind: 'move', i: 0 };
    c.send({ t: 'act', n, a });
  };
  choose();
  while (!end) {
    const m = await c.wait(x => x.t === 'res' || x.t === 'end' || x.t === 'auto', 30000);
    if (m.t === 'auto') { auto = true; continue; }
    if (m.t === 'end') { end = m; break; }
    view = m.view; n = m.n; turns++;
    if (!Array.isArray(m.ev)) fail('이벤트가 없음');
    if (view.party.length === 0 || !view.party[view.active]) fail('내 팀 상태가 이상함');
    choose();
  }
  return { start, end, turns, auto };
}

(async () => {
  try {
    const A = await new Cli('하나').open(), B = await new Cli('둘이').open();
    const ma = await A.wait(m => m.t === 'me'); if (ma.pts !== 0 || ma.name !== '하나') fail('처음 기록 ' + JSON.stringify(ma));
    // 다른 비밀값으로 같은 번호 → 거절
    const X = new Cli('가짜'); X.pid = A.pid; await X.open();
    if ((await X.wait(m => m.t === 'error' || m.t === 'me')).t !== 'error') fail('남의 번호로 접속됨');
    // 옛 엔진 버전 → 거절
    const V = new Cli('옛날'); await new Promise(r => { V.ws = new WebSocket('ws://127.0.0.1:' + PORT); V.ws.on('open', () => { V.ws.send(JSON.stringify({ t: 'hello', pid: V.pid, key: V.key, ever: 'e0' })); }); V.ws.on('message', d => { const m = JSON.parse(d); if (m.code !== 'ver') fail('옛 버전이 통함'); r(); }); });
    // 판 없이 매칭 → 거절
    A.send({ t: 'queue' }); if ((await A.wait(m => m.t === 'error' || m.t === 'wait')).t !== 'error') fail('팀 없이 매칭됨');
    // 가짜 기록들 (다른 기록으로: 3번 걸리면 잠겨요)
    const F = await new Cli('검사용').open(); await F.wait(m => m.t === 'me');
    // 진 판(또는 끝까지 못 간 판)에 '다음 층' 행동을 덧붙여도 서버가 다시 돌리면 그 층에서 끝나요
    let real = null, s0 = null;
    for (let i = 0; i < 30 && !(real && !real.won); i++) { await sleep(60); F.send({ t: 'seed' }); s0 = await F.wait(m => m.t === 'seed'); real = botRun(s0.seed, 100 + i * 3, true); }
    if (real.won) fail('지는 판을 못 만듦 (테스트 다시)');
    const fake = real.rec.concat([['startWave'], ['startWave'], ['startWave'], ['applyItem', 'mcube'], ['startWave']]);
    F.send({ t: 'submit', start: real.recStart, rec: fake }); const rf = await F.wait(m => m.t === 'team'); if (rf.ok || !/층에서 끝난/.test(rf.why)) fail('층 건너뛰기 가짜 기록: ' + rf.why);
    console.log('가짜 기록 거절:', rf.why);
    F.send({ t: 'submit', start: { ...real.recStart, seed: s0.seed + 1 }, rec: real.rec }); if ((await F.wait(m => m.t === 'team')).ok) fail('다른 씨앗 판이 통함');
    F.send({ t: 'submit', start: { ...real.recStart, mode: 'classic' }, rec: real.rec }); if ((await F.wait(m => m.t === 'team')).ok) fail('일반 모드 판이 통함');
    F.send({ t: 'submit', start: real.recStart, rec: real.rec.slice(0, Math.floor(real.rec.length / 2)) }); if ((await F.wait(m => m.t === 'team')).ok) fail('중간까지만 한 판이 통함');
    // 이로치·해방을 스타터 밖의 캐릭터로 보내거나 같은 캐릭터에 두 가지 이로치 → 거절 (다른 기록으로)
    const G = await new Cli('해방검사').open(); await G.wait(m => m.t === 'me');
    await sleep(60); G.send({ t: 'seed' }); const sg = await G.wait(m => m.t === 'seed'); const rg = botRun(sg.seed, 7, true), L0 = rg.recStart.lineIds;
    const notStarter = [...Array(200).keys()].find(x => x > 0 && !L0.includes(x));
    G.send({ t: 'submit', start: { ...rg.recStart, opts: { ...rg.recStart.opts, awake: [notStarter] } }, rec: rg.rec }); let rr = await G.wait(m => m.t === 'team');
    if (rr.ok || !/스타터가 아닌/.test(rr.why)) fail('스타터 밖 해방이 통함: ' + rr.why);
    G.send({ t: 'submit', start: { ...rg.recStart, opts: { ...rg.recStart.opts, shiny: [L0[0]], spark: [L0[0]] } }, rec: rg.rec }); rr = await G.wait(m => m.t === 'team');
    if (rr.ok || !/두 가지/.test(rr.why)) fail('이로치 두 가지가 통함: ' + rr.why);
    G.send({ t: 'submit', start: { ...rg.recStart, opts: { ...rg.recStart.opts, awake3: [L0[0]] } }, rec: rg.rec }); rr = await G.wait(m => m.t === 'team');   // 두 번째를 안 연(또는 전설 아닌) 세 번째
    if (rr.ok || !/세 번째/.test(rr.why)) fail('두 번째 없이 세 번째 패시브가 통함: ' + rr.why);
    // 상점 결제 (PAY_TEST): 영수증 확인 → 받을 것, 같은 영수증 두 번·한 번만 상품 두 번·없는 상품·이상한 영수증·강화석 캐릭터 없음 → 거절
    const buy = async (m, want) => { G.send({ t: 'buy', ...m }); const r = await G.wait(x => x.t === 'grant' || (x.t === 'error' && x.code === 'buy')); if (want && r.t !== 'grant') fail('결제가 안 됨 ' + JSON.stringify(m) + ' ' + r.msg); if (!want && r.t === 'grant') fail('결제가 통함 ' + JSON.stringify(m)); return r; };
    const g1 = await buy({ id: 'tk10', receipt: 'test-aaaa1111' }, true);
    if (g1.t === 'grant' && (!g1.oid || g1.id !== 'tk10')) fail('받을 것 모양 ' + JSON.stringify(g1));
    await buy({ id: 'tk10', receipt: 'test-aaaa1111' }, false);                    // 같은 영수증
    await buy({ id: 'first', receipt: 'test-bbbb2222' }, true);
    await buy({ id: 'first', receipt: 'test-cccc3333' }, false);                   // 한 번만 상품
    await buy({ id: 'nope', receipt: 'test-dddd4444' }, false);                    // 없는 상품
    await buy({ id: 'tk10', receipt: 'real-receipt-xyz' }, false);                 // 확인 못 하는 영수증
    await buy({ id: 'stone100', receipt: 'test-eeee5555' }, false);                // 강화석 받을 캐릭터 없음
    await buy({ id: 'stone100', receipt: 'test-ffff6666', line: L0[0] }, true);
    G.send({ t: 'orders' }); const od = await G.wait(x => x.t === 'orders');
    if ((od.list || []).length !== 3) fail('주문 되찾기 ' + JSON.stringify(od.list));
    console.log('상점 결제: 주문', (od.list || []).length, '건');
    // 진짜 판 → 랭크 대전
    const ra = await earnTeam(A, 3), rb = await earnTeam(B, 40);
    if (!ra || !rb) throw new Error('팀 없음');
    A.send({ t: 'queue' }); B.send({ t: 'queue' });
    const [pa, pb] = await Promise.all([play(A), play(B, { skip: true })]);
    if (pa.start.kind !== 'ranked' || pa.start.foe.name !== '둘이') fail('매칭 정보 ' + JSON.stringify(pa.start.foe));
    if (!pb.auto) fail('시간 초과 자동 고르기가 안 옴');
    const wa = pa.end.win, wb = pb.end.win;
    if (wa === wb && wa !== null) fail('둘 다 ' + wa);
    const win = wa ? pa : pb, lose = wa ? pb : pa;
    if (win.end.delta !== 30 || lose.end.delta !== 0 || win.end.w !== 1 || lose.end.l !== 1) fail(`점수 ${win.end.delta}/${lose.end.delta} ${win.end.w}/${lose.end.l}`);
    console.log('랭크 대전:', pa.turns, '턴 ·', wa ? '하나 승' : '둘이 승', `+${win.end.delta}`);
    // 랭크 대전은 판 하나에 한 번
    A.box = A.box.filter(m => m.t !== 'wait');   // 지난번 기다림 알림은 버려요
    A.send({ t: 'queue' }); if ((await A.wait(m => m.t === 'error' || m.t === 'wait')).t !== 'error') fail('같은 팀으로 또 랭크 대전');
    // 친구 대전: 점수 그대로
    const before = [win.end.pts, lose.end.pts];
    A.send({ t: 'room' }); const room = await A.wait(m => m.t === 'room');
    B.send({ t: 'join', code: room.code });
    const [fa, fb] = await Promise.all([play(A), play(B)]);
    if (fa.start.kind !== 'friend' || fa.end.delta !== 0 || fb.end.delta !== 0) fail('친구 대전 점수가 바뀜');
    if ([fa.end, fb.end].map(e => e.pts).sort().join() !== before.slice().sort().join()) fail('친구 대전 뒤 점수 ' + fa.end.pts + ' ' + fb.end.pts);
    B.send({ t: 'join', code: room.code }); if ((await B.wait(m => m.t === 'error' || m.t === 'match')).t !== 'error') fail('쓴 방 코드로 또 들어감');
    // 다시 접속: 대전 중 끊었다가 들어오면 이어서
    A.send({ t: 'room' }); const room2 = await A.wait(m => m.t === 'room');
    B.send({ t: 'join', code: room2.code });
    await A.wait(m => m.t === 'match'); const bStart = await B.wait(m => m.t === 'match');
    A.ws.close(); await sleep(300);
    const A2 = new Cli('하나'); A2.pid = A.pid; A2.key = A.key; await A2.open();
    const back = await A2.wait(m => m.t === 'match');
    if (!back.resume || back.id !== bStart.id) fail('다시 접속해도 대전이 안 이어짐');
    A2.send({ t: 'forfeit' });
    const ea = await A2.wait(m => m.t === 'end'), eb = await B.wait(m => m.t === 'end');
    if (ea.win !== false || eb.win !== true || ea.delta !== 0) fail('항복 결과 ' + ea.win + ' ' + eb.win);
    // 기록 상대: 혼자 기다리면 다른 플레이어의 팀(봇)과, 점수 절반
    await earnTeam(B, 77);
    B.send({ t: 'queue' });
    await B.wait(m => m.t === 'wait' && m.ghost, 8000);
    B.send({ t: 'ghost' });
    const gb = await play(B);
    if (gb.start.kind !== 'ghost' || !gb.start.foe.bot) fail('기록 상대가 아님');
    if (gb.end.win && gb.end.delta !== 15) fail('기록 상대 이긴 점수 ' + gb.end.delta);
    console.log('기록 상대:', gb.end.win ? '이김' : gb.end.win === false ? '짐' : '비김', gb.end.delta);
    // ---- 핵·어뷰징 막기 ----
    // 잠수: 친구 대전에서 한 사람이 계속 안 고르면 3번째 시간 초과에 짐
    A2.box = []; B.box = [];
    A2.send({ t: 'room' }); const room3 = await A2.wait(m => m.t === 'room');
    B.send({ t: 'join', code: room3.code });
    const [afkA, afkB] = await Promise.all([play(A2), (async () => { await B.wait(m => m.t === 'match'); return B.wait(m => m.t === 'end', 40000); })()]);
    if (afkB.why !== 'afk' || afkB.win !== false || afkA.end.win !== true) fail('잠수한 쪽이 지지 않음 ' + afkB.why + ' ' + afkB.win);
    console.log('잠수:', afkB.why, '→ 짐');
    // 짜고 지기: 같은 두 사람의 랭크 대전은 하루 3번째부터 점수 0
    const deltas = [];
    for (let k = 0; k < 2; k++) {
      await earnTeam(A2, 200 + k * 7); await earnTeam(B, 300 + k * 7);
      A2.box = A2.box.filter(m => m.t !== 'wait'); B.box = B.box.filter(m => m.t !== 'wait');
      A2.send({ t: 'queue' }); B.send({ t: 'queue' });
      const [x, y] = await Promise.all([play(A2), play(B)]);
      deltas.push([x.end.delta, y.end.delta, !!x.end.same]);
    }
    if (deltas[0][2] || !deltas[1][2] || deltas[1][0] !== 0 || deltas[1][1] !== 0) fail('같은 상대 세 번째 판 점수 ' + JSON.stringify(deltas));
    console.log('같은 상대 2·3번째 판 점수:', JSON.stringify(deltas));
    // 가짜 기록을 계속 보내면 잠금
    const Dd = await new Cli('가짜왕').open(); await Dd.wait(m => m.t === 'me');
    let lastWhy = '';
    for (let k = 0; k < 3; k++) { Dd.send({ t: 'seed' }); const sd = await Dd.wait(m => m.t === 'seed'); Dd.send({ t: 'submit', start: { ...real.recStart, seed: sd.seed + 1 }, rec: real.rec }); lastWhy = (await Dd.wait(m => m.t === 'team')).why; }
    Dd.send({ t: 'seed' }); const lk = await Dd.wait(m => m.t === 'seed' || m.t === 'error');
    if (lk.t !== 'error' || lk.code !== 'lock') fail('가짜 기록 3번에도 잠기지 않음');
    console.log('가짜 기록 3번:', lastWhy);
    // 씨앗 낚시: 1시간에 정해진 수까지만
    const Cc = await new Cli('낚시꾼').open(); await Cc.wait(m => m.t === 'me');
    let seedErr = null;
    for (let k = 0; k < 61 && !seedErr; k++) { await sleep(40); Cc.send({ t: 'seed' }); const r = await Cc.wait(m => m.t === 'seed' || m.t === 'error'); if (r.t === 'error') seedErr = r; }
    if (!seedErr || seedErr.code !== 'seed') fail('씨앗을 끝없이 받음');
    // 계정 여러 개: 한 주소에서 1시간에 정해진 수까지만
    let accErr = null;
    for (let k = 0; k < 8 && !accErr; k++) { const n = new Cli('부계정' + k); await n.open(); const r = await n.wait(m => m.t === 'me' || m.t === 'error'); if (r.t === 'error') accErr = r; }
    if (!accErr || accErr.code !== 'acc') fail('새 계정을 끝없이 만듦');
    // 관리 주소: 열쇠가 있어야 하고, 의심 목록에 잠긴 사람이 보여요
    const get = url => new Promise(r => require('http').get(url, res => { let b = ''; res.on('data', d => (b += d)); res.on('end', () => r({ code: res.statusCode, body: b })); }));
    if ((await get(`http://127.0.0.1:${PORT}/admin?key=no`)).code !== 403) fail('관리 주소가 열쇠 없이 열림');
    const adm = JSON.parse((await get(`http://127.0.0.1:${PORT}/admin?key=k3y`)).body);
    if (!adm.suspects.some(x => x.name === '가짜왕' && x.lock > 0 && x.bad >= 3)) fail('의심 목록에 잠긴 사람이 없음 ' + JSON.stringify(adm.suspects));
    if (!adm.suspects.some(x => x.afk >= 1)) fail('의심 목록에 잠수가 없음');
    console.log('의심 목록:', adm.suspects.map(x => `${x.name}(가짜 ${x.bad}·잠금 ${x.lock}시간·잠수 ${x.afk}·같은 상대 ${x.pairZero})`).join(', '));
    // 이름 바꾸기 (꺾쇠 빼기)
    B.send({ t: 'name', name: '<b>새이름</b>' }); const nm = await B.wait(m => m.t === 'me');
    if (/[<>]/.test(nm.name)) fail('이름에 꺾쇠: ' + nm.name);
  } catch (e) { fail(e.stack); }
  srv.kill('SIGTERM'); await sleep(300);
  const dbf = path.join(dir, 'db.json'); if (!fs.existsSync(dbf)) fail('서버가 기록을 저장하지 않음');
  else { const d = JSON.parse(fs.readFileSync(dbf, 'utf8')); if (Object.values(d.players).some(p => /^[0-9a-f]{64}$/.test(p.key) === false)) fail('비밀값을 그대로 저장함'); }
  const au = path.join(dir, 'audit.log'); if (!fs.existsSync(au) || !/"kind":"lock"/.test(fs.readFileSync(au, 'utf8'))) fail('감사 기록에 잠금이 없음');
  if (errs.length) console.log(srvLog.split('\n').slice(-15).join('\n'));
  console.log(errs.join('\n') || 'no errors');
  process.exit(0);
})();
