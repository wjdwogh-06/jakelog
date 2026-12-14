// ===== 도트로그 경쟁전 서버 =====
// 하는 일
//  1) 플레이어 확인: 기기마다 만든 번호(pid)와 비밀값(key). 비밀값은 해시로만 저장해요
//  2) 경쟁전 씨앗: 50층 판을 시작할 때 서버가 씨앗을 줘요(좋은 씨앗을 골라 오는 것 막기)
//  3) 팀 검사: 50층을 깬 판 기록(시작 정보 + 행동)을 서버가 같은 엔진으로 처음부터 다시 돌려서, 정말 그 팀이 나오는지 확인해요
//  4) 매칭: 점수가 비슷한 사람끼리 (기다릴수록 범위가 넓어져요). 오래 기다리면 다른 플레이어의 팀(기록 상대, 봇이 조종)과 싸울 수도 있어요
//  5) 실시간 1대1: 전투는 서버가 엔진으로 판정하고, 두 화면에는 결과(이벤트)와 상태만 보내요. 시간이 다 되면 자동으로 골라요
//  6) 점수·티어: 랭크 대전만 점수가 바뀌어요. 친구 대전은 점수와 상관없어요
// 실행: cd server && npm install && npm start   (PORT 환경 변수, 기본 8787)
// 설정(환경 변수): PORT · DATA_DIR(저장 폴더, 기본 ./data) · TURN_SEC(한 턴 시간, 기본 40) · GHOST_WAIT(기록 상대를 고를 수 있기까지 초, 기본 40)
//                  RANKED_WAVES(테스트용: 경쟁전 층 수를 줄임. 게임 쪽도 같은 값이어야 해요)
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { WebSocketServer } = require('ws');
const E = require('../src/engine.js'), D = require('../src/data.js');

const PORT = +process.env.PORT || 8787;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const TURN_SEC = +process.env.TURN_SEC || 40;
const GHOST_WAIT = process.env.GHOST_WAIT != null ? +process.env.GHOST_WAIT : 40;
if (process.env.RANKED_WAVES) E.BAL.ranked.maxWave = +process.env.RANKED_WAVES;
const MAX_MSG = 3 * 1024 * 1024, MAX_REC = 40000, ROOM_SEC = 600, RECONNECT_SEC = 60;
const log = (...a) => console.log(new Date().toISOString(), ...a);

// ---------- 저장 (JSON 파일 하나. 사람이 많아지면 DB로 옮겨요) ----------
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_FILE = path.join(DATA_DIR, 'db.json');
let db = { players: {}, ghosts: [] };
try { db = Object.assign(db, JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))); } catch (e) { if (e.code !== 'ENOENT') log('db 읽기 실패', e.message); }
let dirty = false;
function saveDb() {
  if (!dirty) return; dirty = false;
  const tmp = DB_FILE + '.tmp';
  try { fs.writeFileSync(tmp, JSON.stringify(db)); fs.renameSync(tmp, DB_FILE); } catch (e) { log('db 저장 실패', e.message); dirty = true; }
}
setInterval(saveDb, 5000).unref();
process.on('SIGINT', () => { dirty = true; saveDb(); process.exit(0); });
process.on('SIGTERM', () => { dirty = true; saveDb(); process.exit(0); });

const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const okId = s => typeof s === 'string' && /^[A-Za-z0-9_-]{16,40}$/.test(s);
// 이름: 앞뒤 공백·제어 문자·꺾쇠 빼고 2~10자
function cleanName(s) {
  const n = String(s || '').replace(/[\u0000-\u001f\u007f<>&"'`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 10);
  return n.length >= 2 ? n : '';
}
function profile(p) {
  const t = D.rankTier(p.pts);
  return { t: 'me', name: p.name, pts: p.pts, tier: t, w: p.w, l: p.l, d: p.d || 0, best: p.best || 0, hasTeam: !!p.team, hasLast: !!p.lastTeam, team: summary((p.team || {}).team || p.lastTeam) };
}
const summary = team => (team || []).map(m => ({ f: m.formId, lv: m.level, s: m.shiny || 0 }));

// ---------- 접속 ----------
const socks = new Map();     // pid → ws
const queue = new Map();     // pid → { since, pts }
const rooms = new Map();     // 코드 → { pid, at }
const matches = new Map();   // 매치 id → 매치
const inMatch = new Map();   // pid → 매치 id

function send(pid, msg) { const ws = socks.get(pid); if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); }
const err = (ws, code, msg) => ws.readyState === 1 && ws.send(JSON.stringify({ t: 'error', code, msg }));

const server = http.createServer((req, res) => {
  if (req.url === '/health') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok'); }
  res.writeHead(404); res.end();
});
const wss = new WebSocketServer({ server, maxPayload: MAX_MSG });
wss.on('connection', ws => {
  ws.pid = null; ws.bucket = { n: 0, t: Date.now() };
  ws.on('message', data => {
    const b = ws.bucket, t = Date.now(); if (t - b.t > 1000) { b.t = t; b.n = 0; }
    if (++b.n > 30) return err(ws, 'slow', '너무 빨라요');   // 1초에 30개까지
    let m; try { m = JSON.parse(data); } catch (e) { return err(ws, 'bad', '이상한 메시지'); }
    if (!m || typeof m.t !== 'string') return;
    try { handle(ws, m); } catch (e) { log('처리 오류', m.t, e.stack); err(ws, 'server', '서버 오류'); }
  });
  ws.on('close', () => { if (ws.pid && socks.get(ws.pid) === ws) { socks.delete(ws.pid); queue.delete(ws.pid); } });
});

function handle(ws, m) {
  if (m.t === 'hello') return hello(ws, m);
  if (m.t === 'ping') return ws.send(JSON.stringify({ t: 'pong' }));
  const pid = ws.pid; if (!pid) return err(ws, 'auth', '먼저 인사(hello)');
  const p = db.players[pid];
  switch (m.t) {
    case 'name': { const n = cleanName(m.name); if (!n) return err(ws, 'name', '이름은 2~10자'); p.name = n; dirty = true; return send(pid, profile(p)); }
    case 'seed': {   // 경쟁전 50층 판 시작: 씨앗을 서버가 정해요
      p.pending = { seed: (crypto.randomBytes(4).readUInt32LE(0) >>> 0) || 1, at: Date.now() }; dirty = true;
      return send(pid, { t: 'seed', seed: p.pending.seed, waves: E.BAL.ranked.maxWave });
    }
    case 'submit': return submit(pid, p, m);
    case 'queue': {
      if (!p.team) return err(ws, 'team', '경쟁전 50층을 먼저 깨야 해요');
      if (inMatch.has(pid)) return err(ws, 'busy', '이미 대전 중이에요');
      queue.set(pid, { since: Date.now(), pts: p.pts }); return send(pid, { t: 'wait', sec: 0, ghost: false });
    }
    case 'cancel': queue.delete(pid); for (const [c, r] of rooms) if (r.pid === pid) rooms.delete(c); return send(pid, { t: 'cancelled' });
    case 'ghost': {   // 오래 기다렸으면 기록 상대(다른 플레이어의 팀, 봇이 조종)와
      const q = queue.get(pid); if (!q || Date.now() - q.since < GHOST_WAIT * 1000) return err(ws, 'wait', '조금 더 기다려 주세요');
      const g = pickGhost(pid, p.pts); if (!g) return err(ws, 'ghost', '아직 기록 상대가 없어요');
      queue.delete(pid); return startMatch([pid, null], { ranked: true, ghost: g });
    }
    case 'room': {   // 친구 대전 방 (점수 없음): 마지막으로 깬 팀으로
      if (!p.lastTeam) return err(ws, 'team', '경쟁전 50층을 한 번은 깨야 친구 대전을 할 수 있어요');
      for (const [c, r] of rooms) if (r.pid === pid) rooms.delete(c);
      let code; do code = String(100000 + crypto.randomInt(900000)); while (rooms.has(code));
      rooms.set(code, { pid, at: Date.now() }); return send(pid, { t: 'room', code });
    }
    case 'join': {
      const r = rooms.get(String(m.code || '').trim());
      if (!r || Date.now() - r.at > ROOM_SEC * 1000) return err(ws, 'room', '없는 방 코드예요');
      if (r.pid === pid) return err(ws, 'room', '내가 만든 방이에요');
      if (!p.lastTeam) return err(ws, 'team', '경쟁전 50층을 한 번은 깨야 친구 대전을 할 수 있어요');
      if (inMatch.has(r.pid) || inMatch.has(pid)) return err(ws, 'busy', '대전 중이에요');
      rooms.delete(String(m.code).trim());
      return startMatch([r.pid, pid], { friendly: true });
    }
    case 'act': return act(pid, m);
    case 'forfeit': { const id = inMatch.get(pid); const M = id && matches.get(id); if (M) finish(M, M.p.indexOf(pid) === 0 ? 1 : 0, 'forfeit'); return; }
  }
}

function hello(ws, m) {
  if (m.ever !== E.ENGINE_VER) return err(ws, 'ver', '게임을 최신 버전으로 업데이트해 주세요');
  if (!okId(m.pid) || !okId(m.key)) return err(ws, 'auth', '이상한 플레이어 번호');
  let p = db.players[m.pid];
  if (!p) { p = db.players[m.pid] = { key: sha(m.key), name: cleanName(m.name) || '도트' + crypto.randomInt(1000, 9999), pts: 0, w: 0, l: 0, d: 0, best: 0, made: Date.now() }; dirty = true; }
  else if (p.key !== sha(m.key)) return err(ws, 'auth', '이 기록의 주인이 아니에요');
  const old = socks.get(m.pid); if (old && old !== ws) { try { old.close(4000, '다른 곳에서 접속'); } catch (e) {} }
  ws.pid = m.pid; socks.set(m.pid, ws);
  send(m.pid, profile(p));
  const id = inMatch.get(m.pid), M = id && matches.get(id);
  if (M) { const s = M.p.indexOf(m.pid); M.gone[s] = 0; sendStart(M, s, true); }   // 대전 중에 끊겼다가 다시 들어옴
}

// ---------- 50층 판 기록 검사 ----------
function submit(pid, p, m) {
  const st = m.start, rec = m.rec;
  const no = why => { log('팀 거절', pid.slice(0, 6), why); return send(pid, { t: 'team', ok: false, why }); };
  if (!st || typeof st !== 'object' || !Array.isArray(rec) || rec.length > MAX_REC) return no('기록 모양이 이상해요');
  if (!p.pending || st.seed !== p.pending.seed) return no('서버가 준 씨앗으로 한 판이 아니에요');
  if (st.mode !== 'ranked' || !st.opts || !st.opts.strict) return no('경쟁전 판이 아니에요');
  if (!Array.isArray(st.lineIds) || !st.lineIds.length || st.lineIds.length > E.BAL.party || st.lineIds.some(id => !D.LINES[id])) return no('스타터가 이상해요');
  if (st.lineIds.reduce((a, id) => a + D.LINES[id].cost, 0) > E.BAL.budget) return no('코스트를 넘었어요');
  if (st.opts.gifts) return no('경쟁전은 선물 상자 없이 시작해요');
  let run;
  const t0 = Date.now();
  try { run = E.replayRun({ lineIds: st.lineIds, seed: st.seed, mode: 'ranked', opts: { shiny: arr(st.opts.shiny), spark: arr(st.opts.spark), awake: arr(st.opts.awake), askLearn: !!st.opts.askLearn, strict: true } }, rec); }
  catch (e) { return no('기록을 다시 돌리다 멈췄어요: ' + e.message.slice(0, 80)); }
  if (!(run.over && run.won && run.mode === 'ranked' && run.wave >= E.BAL.ranked.maxWave)) return no(`${run.wave}층에서 끝난 판이에요`);
  const team = E.pvpTeam(run), bad = E.pvpCheckTeam(team);
  if (bad) return no(bad);
  p.pending = null; p.team = { team, at: Date.now() }; p.lastTeam = team; p.best = Math.max(p.best || 0, run.wave); dirty = true;
  db.ghosts.push({ pid, name: p.name, pts: p.pts, team, at: Date.now() });
  if (db.ghosts.length > 500) db.ghosts.splice(0, db.ghosts.length - 500);
  log('팀 확인', pid.slice(0, 6), team.length + '마리', (Date.now() - t0) + 'ms');
  send(pid, { t: 'team', ok: true, team: summary(team) });
  return send(pid, profile(p));
}
// 시작 이로치·해방 목록은 스타터 중에서만 의미가 있어요 (그 밖의 값은 버려요)
const arr = a => (Array.isArray(a) ? a.filter(x => Number.isInteger(x) && D.LINES[x]).slice(0, 7) : []);

function pickGhost(pid, pts) {
  const c = db.ghosts.filter(g => g.pid !== pid);
  if (!c.length) return null;
  c.sort((a, b) => Math.abs(a.pts - pts) - Math.abs(b.pts - pts));
  return c[Math.floor(Math.random() * Math.min(5, c.length))];
}

// ---------- 매칭 (1초마다) ----------
setInterval(() => {
  const now = Date.now(), list = [...queue.entries()].sort((a, b) => a[1].since - b[1].since), used = new Set();
  const range = q => Math.min(1000, 100 + 15 * (now - q.since) / 1000);
  for (const [a, qa] of list) {
    if (used.has(a)) continue;
    for (const [b, qb] of list) {
      if (a === b || used.has(b)) continue;
      const d = Math.abs(qa.pts - qb.pts);
      if (d <= range(qa) && d <= range(qb)) { used.add(a); used.add(b); queue.delete(a); queue.delete(b); startMatch([a, b], { ranked: true }); break; }
    }
  }
  for (const [pid, q] of queue) {
    const sec = Math.floor((now - q.since) / 1000);
    if (sec % 2 === 0) send(pid, { t: 'wait', sec, range: Math.round(range(q)), ghost: sec >= GHOST_WAIT && db.ghosts.some(g => g.pid !== pid) });
  }
  for (const [c, r] of rooms) if (now - r.at > ROOM_SEC * 1000) rooms.delete(c);
}, 1000).unref();

// ---------- 대전 ----------
// p: [0쪽 플레이어, 1쪽 플레이어 또는 null(기록 상대 봇)]. 누가 0쪽인지는 무작위 (엔진의 작은 0쪽 차이가 한쪽에 몰리지 않게)
function startMatch(pids, o) {
  if (pids[1] && Math.random() < 0.5) pids = [pids[1], pids[0]];
  const team = (pid, s) => (pid ? (o.friendly ? db.players[pid].lastTeam : db.players[pid].team.team) : o.ghost.team);
  const seed = crypto.randomBytes(4).readUInt32LE(0) >>> 0;
  const { run, ev } = E.pvpNew(team(pids[0], 0), team(pids[1], 1), seed);
  const M = { id: crypto.randomBytes(6).toString('hex'), p: pids, run, ranked: !!o.ranked, friendly: !!o.friendly, ghost: o.ghost || null, n: 0, acts: [null, null], timer: null, gone: [0, 0], start: ev, pts: pids.map(id => (id ? db.players[id].pts : o.ghost.pts)) };
  matches.set(M.id, M);
  for (const pid of pids) if (pid) { inMatch.set(pid, M.id); queue.delete(pid); if (o.ranked && db.players[pid].team) { db.players[pid].team = null; dirty = true; } }   // 랭크 대전은 50층 한 판에 한 번
  log('대전 시작', M.id, M.friendly ? '친구' : M.ghost ? '기록 상대' : '랭크', pids.map(x => (x || 'bot').slice(0, 6)).join(' vs '));
  for (const s of [0, 1]) if (pids[s]) sendStart(M, s, false);
  arm(M);
}
function foeInfo(M, s) {
  const o = 1 - s, pid = M.p[o];
  if (!pid) return { name: M.ghost.name + ' (기록)', pts: M.ghost.pts, tier: D.rankTier(M.ghost.pts), bot: true };
  const q = db.players[pid]; return { name: q.name, pts: q.pts, tier: D.rankTier(q.pts) };
}
function sendStart(M, s, resume) {
  const v = E.pvpView(M.run, s);
  send(M.p[s], { t: 'match', id: M.id, resume, kind: M.friendly ? 'friend' : M.ghost ? 'ghost' : 'ranked', foe: foeInfo(M, s), view: v, ev: resume ? [] : E.pvpEvents(M.start, s), n: M.n, sec: TURN_SEC, left: M.deadline ? Math.max(0, Math.round((M.deadline - Date.now()) / 1000)) : TURN_SEC });
}
// 턴 시간: 고를 사람이 다 고르거나 시간이 다 되면 처리
function arm(M) {
  clearTimeout(M.timer);
  M.deadline = Date.now() + TURN_SEC * 1000;
  M.timer = setTimeout(() => resolve(M, true), TURN_SEC * 1000);
  if (!M.p[1] || !M.p[0]) botActs(M);
  for (const s of [0, 1]) if (M.p[s] && M.gone[s] && Date.now() - M.gone[s] > RECONNECT_SEC * 1000) { finish(M, 1 - s, 'left'); return; }
}
function botActs(M) { for (const s of [0, 1]) if (!M.p[s]) { const need = E.pvpNeeds(M.run); if (need[s]) M.acts[s] = E.pvpAuto(M.run, s); } }
function act(pid, m) {
  const id = inMatch.get(pid), M = id && matches.get(id); if (!M) return;
  const s = M.p.indexOf(pid);
  if (m.n !== M.n) return;   // 지난 턴 것
  const need = E.pvpNeeds(M.run); if (!need[s]) return;
  if (!m.a || !E.pvpValid(M.run, s, m.a)) return send(pid, { t: 'error', code: 'act', msg: '지금 할 수 없는 행동이에요' });
  M.acts[s] = { kind: m.a.kind, i: m.a.i };
  const other = M.p[1 - s];
  if (other) send(other, { t: 'foeReady' });
  if ((!need[0] || M.acts[0]) && (!need[1] || M.acts[1])) resolve(M, false);
}
function resolve(M, timeout) {
  if (!matches.has(M.id)) return;
  const need = E.pvpNeeds(M.run);
  for (const s of [0, 1]) if (need[s] && !M.acts[s]) { M.acts[s] = E.pvpAuto(M.run, s); if (M.p[s] && timeout) send(M.p[s], { t: 'auto' }); }
  const ev = E.pvpTurn(M.run, M.acts[0], M.acts[1]);
  M.acts = [null, null]; M.n++;
  for (const s of [0, 1]) if (M.p[s]) send(M.p[s], { t: 'res', n: M.n, ev: E.pvpEvents(ev, s), view: E.pvpView(M.run, s), sec: TURN_SEC });
  if (M.run.over) return finish(M, M.run.winner, 'ko');
  if (M.n > 400) return finish(M, -1, 'long');   // 너무 길면 비김
  arm(M);
}
// winner: 0쪽·1쪽·-1(비김)
function finish(M, winner, why) {
  if (!matches.has(M.id)) return;
  clearTimeout(M.timer); matches.delete(M.id);
  const res = [null, null];
  for (const s of [0, 1]) {
    const pid = M.p[s]; if (!pid) continue;
    inMatch.delete(pid);
    const p = db.players[pid], win = winner < 0 ? null : winner === s;
    let delta = 0;
    if (!M.friendly) {
      delta = D.rankDelta(p.pts, M.pts[1 - s], win, !!M.ghost);
      p.pts += delta;
      if (win === true) p.w++; else if (win === false) p.l++; else p.d = (p.d || 0) + 1;
      dirty = true;
    }
    res[s] = { pid, win, delta };
    send(pid, { ...profile(p), t: 'end', win, delta, why, kind: M.friendly ? 'friend' : M.ghost ? 'ghost' : 'ranked' });
    send(pid, profile(p));
  }
  log('대전 끝', M.id, why, winner, res.map(r => r && `${r.pid.slice(0, 6)} ${r.delta >= 0 ? '+' : ''}${r.delta}`).join(' / '));
}
// 끊긴 사람 표시 (다시 들어오면 0)
setInterval(() => { for (const M of matches.values()) for (const s of [0, 1]) { const pid = M.p[s]; if (pid && !socks.has(pid) && !M.gone[s]) M.gone[s] = Date.now(); } }, 1000).unref();

server.listen(PORT, () => log(`도트로그 서버 ${PORT} · 엔진 ${E.ENGINE_VER} · 경쟁전 ${E.BAL.ranked.maxWave}층 · 턴 ${TURN_SEC}초`));
module.exports = { server, db };
