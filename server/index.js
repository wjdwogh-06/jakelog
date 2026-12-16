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
//                  ADMIN_KEY(관리 주소 /admin 열쇠, 없으면 관리 주소 끔) · PAIR_WAIT(같은 상대를 다시 붙이기 전 기다리는 초, 기본 60)
//                  RANKED_WAVES(테스트용: 경쟁전 층 수를 줄임. 게임 쪽도 같은 값이어야 해요)
//                  RANK_SECRET(서명 열쇠: 씨앗·플레이어 기록 표. 없으면 켤 때마다 새로 만들어서, 다시 켜면 예전 표는 못 써요)
// 잠들어도 안전하게 (무료 서버는 잠들거나 다시 켜질 때 파일이 지워져요)
//  - 경쟁전 씨앗은 서버 서명(sig)과 같이 줘요. 서버가 다시 켜져서 '받은 씨앗' 기록이 없어도 서명이 맞으면 그 판을 받아요(24시간 안, 한 씨앗 한 번)
//  - 플레이어 기록(이름·점수·전적·파티)은 서명한 표(tok)로 게임에도 맡겨요. 서버에 그 플레이어가 없으면(다시 켜짐) 표로 되살려요
// 게임 화면: 이 서버 주소로 들어오면 index.html 을 보여 줘요(같은 주소라 게임이 이 서버에 바로 붙어요)
// 핵·어뷰징 막기
//  - 가짜 판 기록: 다시 돌려 보면 걸러져요. 24시간에 3번 걸리면 24시간 동안 경쟁전 잠금
//  - 씨앗 낚시(판을 계속 새로 받아 좋은 판만 하기): 씨앗은 1시간에 SEED_PER_HOUR번까지
//  - 계정 여러 개 만들기: 한 주소(IP)에서 새 계정은 1시간에 NEW_PER_HOUR개까지
//  - 짜고 지기(같은 두 사람이 계속 붙기): 같은 상대와는 PAIR_WAIT초 안에 다시 안 붙이고, 24시간 안에 3번째 판부터는 점수 0
//  - 잠수(시간만 보내기): 연달아 3번 시간 초과면 그 판은 짐. 끊고 60초 안에 안 돌아와도 짐
//  - 모든 거절·잠금·의심은 DATA_DIR/audit.log 에 한 줄씩 남아요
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
const ADMIN_KEY = process.env.ADMIN_KEY || '', PAIR_WAIT = process.env.PAIR_WAIT != null ? +process.env.PAIR_WAIT : 60;
const SEED_PER_HOUR = +process.env.SEED_PER_HOUR || 15, NEW_PER_HOUR = +process.env.NEW_PER_HOUR || 5, BAD_LIMIT = 3, LOCK_HOURS = 24, AFK_LIMIT = 3, PAIR_DAY_FREE = 2;
const HOUR = 3600e3, DAY = 24 * HOUR;
const log = (...a) => console.log(new Date().toISOString(), ...a);

// ---------- 저장 (JSON 파일 하나. 사람이 많아지면 DB로 옮겨요) ----------
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_FILE = path.join(DATA_DIR, 'db.json');
let db = { players: {}, ghosts: [], pairs: {}, receipts: {} };
try { db = Object.assign(db, JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))); } catch (e) { if (e.code !== 'ENOENT') log('db 읽기 실패', e.message); }
if (!db.receipts || typeof db.receipts !== 'object') db.receipts = {};
// ---------- 상점 결제 확인 ----------
// PAY_TEST=1 이면 'test-' 로 시작하는 가짜 영수증을 받아요(개발·테스트용). 실제 결제는 verifyReceipt 에 결제사 확인을 붙여요:
//   구글 플레이 결제: purchaseToken 을 Google Play Developer API(purchases.products.get)로 확인 → purchaseState 0 이고 상품 번호가 같으면 ok, 그다음 소비(consume)
//   토스페이먼츠: paymentKey·orderId·amount 를 결제 승인 API로 확인 → 금액이 상품표 가격과 같으면 ok
// 같은 영수증은 한 번만 (db.receipts), 주문은 플레이어 기록(orders)에 남아 다른 기기에서 되찾을 수 있어요
const PAY_TEST = process.env.PAY_TEST === '1';
function verifyReceipt(receipt, it) {
  if (typeof receipt !== 'string' || receipt.length < 6 || receipt.length > 2000) return { ok: false, why: '영수증이 이상해요' };
  if (PAY_TEST && /^test-[A-Za-z0-9_-]{4,80}$/.test(receipt)) return { ok: true, key: receipt };
  return { ok: false, why: '결제 확인이 아직 준비 중이에요' };   // 결제사 확인을 붙이기 전까지는 진짜 결제도 받지 않아요
}
let dirty = false;
function saveDb() {
  if (!dirty) return; dirty = false;
  const tmp = DB_FILE + '.tmp';
  try { fs.writeFileSync(tmp, JSON.stringify(db)); fs.renameSync(tmp, DB_FILE); } catch (e) { log('db 저장 실패', e.message); dirty = true; }
}
setInterval(saveDb, 5000).unref();
// 감사 기록: 거절·잠금·의심을 한 줄씩 (사람이 읽고 판단하게)
const AUDIT = path.join(DATA_DIR, 'audit.log');
function audit(kind, pid, info) {
  const line = JSON.stringify({ t: new Date().toISOString(), kind, pid: pid ? pid.slice(0, 10) : null, ...info });
  fs.appendFile(AUDIT, line + '\n', () => {});
}
const recent = (arr, ms) => (arr || []).filter(t => Date.now() - t < ms);
function locked(p) { return p.lockUntil && Date.now() < p.lockUntil ? Math.ceil((p.lockUntil - Date.now()) / HOUR) : 0; }
process.on('SIGINT', () => { dirty = true; saveDb(); process.exit(0); });
// 예상 못 한 오류가 나도 서버 전체가 꺼지지 않게: 기록하고 저장하고 계속 (어떤 오류였는지 audit.log 에 남겨서 고쳐요)
process.on('uncaughtException', e => { log('예상 못 한 오류', e.stack); audit('crash', null, { msg: String(e.message).slice(0, 200) }); dirty = true; saveDb(); });
process.on('unhandledRejection', e => { log('예상 못 한 오류(약속)', e && e.stack); audit('crash', null, { msg: String(e && e.message).slice(0, 200) }); });
process.on('SIGTERM', () => { dirty = true; saveDb(); process.exit(0); });

const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const okId = s => typeof s === 'string' && /^[A-Za-z0-9_-]{16,40}$/.test(s);
// ---------- 서명 (서버가 잠들었다 깨도 씨앗·플레이어 기록을 되살리려고) ----------
const SECRET = process.env.RANK_SECRET || crypto.randomBytes(32).toString('hex');
if (!process.env.RANK_SECRET) log('RANK_SECRET 이 없어서 임시 열쇠를 써요 (다시 켜면 예전 표는 못 써요)');
const hmac = s => crypto.createHmac('sha256', SECRET).update(String(s)).digest('base64url');
const sameSig = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const seedSig = (pid, seed, at) => at + '.' + hmac(`seed:${pid}:${seed}:${at}`);
function seedSigOk(pid, seed, sig) {
  if (typeof sig !== 'string' || sig.length > 120) return false;
  const i = sig.indexOf('.'), at = +sig.slice(0, i);
  return i > 0 && Number.isFinite(at) && Date.now() - at < DAY && at <= Date.now() + 60e3 && sameSig(sig, seedSig(pid, seed, at));
}
// 플레이어 기록 표: 이름·점수·전적·최고층·파티(랭크 한 판 · 친구 대전용). 비밀값 해시(kh)가 같아야 되살려요
const TOK_KEYS = ['name', 'pts', 'w', 'l', 'd', 'best', 'team', 'lastTeam', 'ptsAt'];
function playerTok(pid, p) {
  const o = { pid, kh: p.key, at: Date.now() }; for (const k of TOK_KEYS) if (p[k] != null) o[k] = p[k];
  const b = Buffer.from(JSON.stringify(o)).toString('base64url'); return b + '.' + hmac('tok:' + b);
}
function readTok(tok, pid, key) {
  if (typeof tok !== 'string' || tok.length > 200000) return null;
  const i = tok.lastIndexOf('.'); if (i < 1) return null;
  const b = tok.slice(0, i); if (!sameSig(tok.slice(i + 1), hmac('tok:' + b))) return null;
  let o; try { o = JSON.parse(Buffer.from(b, 'base64url').toString('utf8')); } catch (e) { return null; }
  if (!o || o.pid !== pid || o.kh !== sha(key)) return null;
  const okTeam = t => t == null || (Array.isArray(t) && !E.pvpCheckTeam(t));
  const p = { key: o.kh, name: cleanName(o.name) || '도트' + crypto.randomInt(1000, 9999), pts: Math.max(0, Math.floor(+o.pts || 0)), w: Math.max(0, Math.floor(+o.w || 0)), l: Math.max(0, Math.floor(+o.l || 0)), d: Math.max(0, Math.floor(+o.d || 0)), best: Math.max(0, Math.floor(+o.best || 0)), made: Date.now(), restored: o.at };
  if (o.ptsAt) p.ptsAt = +o.ptsAt || 0;
  if (o.team && o.team.team && okTeam(o.team.team)) p.team = { team: o.team.team, at: +o.team.at || 0 };
  if (okTeam(o.lastTeam) && o.lastTeam) p.lastTeam = o.lastTeam;
  return p;
}
const usedSeeds = new Map();   // 씨앗 → 받은 시각 (한 씨앗 한 번. 다시 켜지면 비지만 서명 24시간 제한이 있어요)
// 이름: 글자·숫자·빈칸·몇몇 기호만 (꺾쇠·제어 문자·글자 방향을 뒤집는 문자·안 보이는 문자는 빼서 다른 사람 이름 흉내 막기), 2~10자
function cleanName(s) {
  const n = String(s || '').normalize('NFC').replace(/[^\p{L}\p{N} ._\-~!?★☆♥♡♪]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 10);
  return [...n].length >= 2 ? n : '';
}
function profile(p, pid) {
  const t = D.rankTier(p.pts);
  return { t: 'me', name: p.name, pts: p.pts, tier: t, w: p.w, l: p.l, d: p.d || 0, best: p.best || 0, hasTeam: !!p.team, hasLast: !!p.lastTeam, team: summary((p.team || {}).team || p.lastTeam), tok: pid ? playerTok(pid, p) : undefined };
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

// 랭킹: 로비의 1위 카드와 랭킹 화면(1~200위). 한 판이라도 대전한, 잠기지 않은 플레이어만 · 점수 → 승 → 먼저 그 점수에 온 사람 순. 30초마다 다시 계산
// /top?me=플레이어번호 → 내 순위도 (200위 밖이어도). 이름·점수·티어·전적만 공개, 플레이어 번호는 안 보내요
const TOP_N = 200;
let topCache = { at: 0, ids: [], list: [] };
function topNow() {
  if (Date.now() - topCache.at < 30e3) return topCache;
  const all = Object.entries(db.players).filter(([, p]) => p && (p.w || 0) + (p.l || 0) + (p.d || 0) > 0 && !locked(p) && cleanName(p.name))
    .sort(([, a], [, b]) => (b.pts || 0) - (a.pts || 0) || (b.w || 0) - (a.w || 0) || (a.ptsAt || 0) - (b.ptsAt || 0));
  topCache = { at: Date.now(), ids: all.map(([id]) => id), list: all.slice(0, TOP_N).map(([, p], i) => ({ rank: i + 1, name: cleanName(p.name), pts: p.pts || 0, tier: D.rankTier(p.pts || 0), w: p.w || 0, l: p.l || 0 })) };
  return topCache;
}
function topBody(me) {
  const T = topNow(), out = { top: T.list, total: T.ids.length, at: T.at };
  if (okId(me)) { const i = T.ids.indexOf(me), p = db.players[me]; out.me = i >= 0 ? { rank: i + 1, pts: p.pts || 0 } : null; }
  return JSON.stringify(out);
}
// ---------- 계정: 구글 로그인 · 클라우드 저장 (게스트는 서버를 안 써요) ----------
// POST /auth/google {idToken} → 구글이 서명한 id 토큰을 확인(RS256, aud=GOOGLE_CLIENT_ID)하고 세션 토큰을 줘요. AUTH_TEST=1 이면 'test-…' 가짜 토큰도(개발·테스트용)
// GET /save · PUT /save {code, base} (Authorization: Bearer 세션) → 그 계정의 저장(게임이 만든 'DOTCLOUD…' 코드). base 는 기기가 마지막으로 본 서버 저장 시각:
//   다른 기기가 그사이 더 새로 올렸으면 409 로 거절해요(오래된 기기가 새 기록을 덮어쓰지 않게). POST /logout → 세션 지움
// 저장은 계정마다 DATA_DIR/saves/계정.json 파일 하나. 구글 계정 번호(sub)는 해시로만 남겨요
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '', AUTH_TEST = process.env.AUTH_TEST === '1';
const SAVE_DIR = path.join(DATA_DIR, 'saves'), SAVE_MAX = 3 * 1024 * 1024, SESSION_DAYS = 60;
fs.mkdirSync(SAVE_DIR, { recursive: true });
if (!db.accounts || typeof db.accounts !== 'object') db.accounts = {};
if (!db.sessions || typeof db.sessions !== 'object') db.sessions = {};
const b64u = s => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');
let googleJwks = { at: 0, keys: {} };
async function googleKeys(kid) {
  if (googleJwks.keys[kid] && Date.now() - googleJwks.at < 3600e3) return googleJwks.keys[kid];
  let list;
  if (process.env.GOOGLE_JWKS_FILE) list = JSON.parse(fs.readFileSync(process.env.GOOGLE_JWKS_FILE, 'utf8')).keys;   // 테스트용 열쇠 파일
  else { const r = await fetch('https://www.googleapis.com/oauth2/v3/certs'); if (!r.ok) throw new Error('구글 열쇠를 못 받았어요'); list = (await r.json()).keys; }
  googleJwks = { at: Date.now(), keys: Object.fromEntries((list || []).map(k => [k.kid, k])) };
  return googleJwks.keys[kid];
}
async function verifyGoogle(tok) {
  if (typeof tok !== 'string' || tok.length > 4096) return null;
  if (AUTH_TEST && /^test-[A-Za-z0-9_-]{4,60}$/.test(tok)) return { provider: 'test', sub: tok.slice(5), name: '테스트 ' + tok.slice(5, 11), email: '' };
  if (!GOOGLE_CLIENT_ID) return null;
  const parts = tok.split('.'); if (parts.length !== 3) return null;
  let h, p; try { h = JSON.parse(b64u(parts[0]).toString('utf8')); p = JSON.parse(b64u(parts[1]).toString('utf8')); } catch (e) { return null; }
  if (!h || h.alg !== 'RS256' || typeof h.kid !== 'string') return null;
  const jwk = await googleKeys(h.kid); if (!jwk) return null;
  let ok = false; try { ok = crypto.verify('RSA-SHA256', Buffer.from(parts[0] + '.' + parts[1]), crypto.createPublicKey({ key: jwk, format: 'jwk' }), b64u(parts[2])); } catch (e) { return null; }
  if (!ok) return null;
  const now = Date.now() / 1000;
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(p.iss) || p.aud !== GOOGLE_CLIENT_ID || !(p.exp > now - 60) || !(p.iat < now + 300) || typeof p.sub !== 'string') return null;
  return { provider: 'google', sub: p.sub, name: typeof p.name === 'string' ? p.name.slice(0, 30) : '', email: typeof p.email === 'string' ? p.email.slice(0, 80) : '' };
}
const maskEmail = e => { const m = /^([^@]{1,2})[^@]*(@.+)$/.exec(e || ''); return m ? m[1] + '***' + m[2] : ''; };
const savePath = aid => path.join(SAVE_DIR, aid + '.json');
function saveInfo(aid) { try { const o = JSON.parse(fs.readFileSync(savePath(aid), 'utf8')); return o && o.code ? o : null; } catch (e) { return null; } }
function sessionOf(req) {
  const m = /^Bearer ([A-Za-z0-9_-]{20,80})$/.exec(req.headers.authorization || ''); if (!m) return null;
  const s = db.sessions[sha(m[1])]; if (!s || Date.now() - s.at > SESSION_DAYS * 864e5 || !db.accounts[s.aid]) return null;
  return { key: sha(m[1]), aid: s.aid, acc: db.accounts[s.aid] };
}
const httpHits = new Map();   // 주소 → [시각…] (1분에 너무 많이 부르면 거절)
function tooMany(req, kind, n) {
  const ip = String((req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || ''), k = kind + ip, t = Date.now();
  const a = (httpHits.get(k) || []).filter(x => t - x < 60e3); a.push(t); httpHits.set(k, a); return a.length > n;
}
setInterval(() => { const t = Date.now(); for (const [k, a] of httpHits) if (!a.some(x => t - x < 60e3)) httpHits.delete(k); for (const [k, s] of Object.entries(db.sessions)) if (t - s.at > SESSION_DAYS * 864e5) { delete db.sessions[k]; dirty = true; } }, 60e3).unref();
function readBody(req, max) {
  return new Promise((ok, no) => {
    let n = 0; const ch = [];
    let over = false;
    req.on('data', c => { if (over) return; n += c.length; if (n > max) { over = true; ch.length = 0; no(Object.assign(new Error('too big'), { code: 413 })); } else ch.push(c); });   // 넘치면 나머지는 버리면서 413으로 답해요(연결은 안 끊어요)
    req.on('end', () => { if (over) return; try { ok(JSON.parse(Buffer.concat(ch).toString('utf8') || '{}')); } catch (e) { no(Object.assign(new Error('bad json'), { code: 400 })); } });
    req.on('error', no);
  });
}
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, PUT, POST, OPTIONS', 'access-control-max-age': '600' };
const json = (res, code, o) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...CORS }); res.end(JSON.stringify(o)); };
async function accountRoute(req, res, u) {
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }
  if (u.pathname === '/auth/google' && req.method === 'POST') {
    if (tooMany(req, 'auth', 20)) return json(res, 429, { error: '잠시 뒤에 다시 해 주세요' });
    const b = await readBody(req, 8192), who = await verifyGoogle(b.idToken);
    if (!who) { audit('auth-bad', null, {}); return json(res, 401, { error: '로그인을 확인하지 못했어요' }); }
    const aid = 'a' + sha(who.provider + ':' + who.sub).slice(0, 23);
    const acc = db.accounts[aid] = Object.assign(db.accounts[aid] || { made: Date.now(), provider: who.provider }, { name: who.name, email: maskEmail(who.email), last: Date.now() });
    const token = crypto.randomBytes(24).toString('base64url'); db.sessions[sha(token)] = { aid, at: Date.now() }; dirty = true;
    const sv = saveInfo(aid);
    return json(res, 200, { token, account: { name: acc.name, email: acc.email, provider: acc.provider }, save: sv ? { at: sv.at, size: sv.code.length } : null });
  }
  const S = sessionOf(req);
  if (!S) return json(res, 401, { error: '다시 로그인해 주세요' });
  if (tooMany(req, 'save', 60)) return json(res, 429, { error: '잠시 뒤에 다시 해 주세요' });
  if (u.pathname === '/save' && req.method === 'GET') { const sv = saveInfo(S.aid); return json(res, 200, sv ? { code: sv.code, at: sv.at } : { code: null, at: 0 }); }
  if (u.pathname === '/save' && req.method === 'PUT') {
    const b = await readBody(req, SAVE_MAX + 4096);
    if (typeof b.code !== 'string' || !/^DOTCLOUD[01]\.[A-Za-z0-9_-]+$/.test(b.code) || b.code.length > SAVE_MAX) return json(res, 400, { error: '저장 형식이 이상해요' });
    const cur = saveInfo(S.aid);
    if (cur && b.force !== true && Number(b.base) !== cur.at) return json(res, 409, { error: '다른 기기에서 더 새로 저장했어요', at: cur.at });
    const at = Math.max(Date.now(), cur ? cur.at + 1 : 0), tmp = savePath(S.aid) + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ code: b.code, at })); fs.renameSync(tmp, savePath(S.aid));
    return json(res, 200, { at });
  }
  if (u.pathname === '/logout' && req.method === 'POST') { delete db.sessions[S.key]; dirty = true; return json(res, 200, { ok: true }); }
  return json(res, 404, { error: '없는 주소' });
}

// ---------- 게임 화면 (정해 둔 파일만. 저장소 맨 위 index.html 과 앱 곁 파일) ----------
// index.html 에는 '이 서버에서 왔다'는 표시(meta dot-server)를 넣어요 → 게임이 같은 주소의 서버에 바로 붙어요
const ROOT = path.join(__dirname, '..'), zlib = require('zlib');
const STATIC_FILES = { '/index.html': ['index.html', 'text/html; charset=utf-8', 'no-cache'], '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json', 'no-cache'],
  '/sw.js': ['sw.js', 'text/javascript; charset=utf-8', 'no-cache'], '/privacy.html': ['privacy.html', 'text/html; charset=utf-8', 'no-cache'],
  '/icons/icon-180.png': ['icons/icon-180.png', 'image/png', 'max-age=86400'], '/icons/icon-192.png': ['icons/icon-192.png', 'image/png', 'max-age=86400'],
  '/icons/icon-512.png': ['icons/icon-512.png', 'image/png', 'max-age=86400'], '/icons/icon-maskable-512.png': ['icons/icon-maskable-512.png', 'image/png', 'max-age=86400'] };
STATIC_FILES['/'] = STATIC_FILES['/index.html'];
const staticCache = new Map();
function staticFile(rel) {
  if (staticCache.has(rel)) return staticCache.get(rel);
  let body; try { body = fs.readFileSync(path.join(ROOT, rel)); } catch (e) { return null; }
  if (rel === 'index.html') body = Buffer.from(body.toString('utf8').replace('<meta charset="utf-8">', '<meta charset="utf-8"><meta name="dot-server" content="1">'));
  const o = { body, gz: /\.(html|js|webmanifest)$/.test(rel) ? zlib.gzipSync(body) : null, etag: '"' + sha(body).slice(0, 16) + '"' };
  staticCache.set(rel, o); return o;
}
function serveStatic(req, res, [rel, type, cache]) {
  const f = staticFile(rel); if (!f) { res.writeHead(404); return res.end(); }
  if (req.headers['if-none-match'] === f.etag) { res.writeHead(304, { etag: f.etag, 'cache-control': cache }); return res.end(); }
  const gz = f.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || ''), body = gz ? f.gz : f.body;
  res.writeHead(200, { 'content-type': type, 'cache-control': cache, etag: f.etag, 'content-length': body.length, ...(gz ? { 'content-encoding': 'gzip', vary: 'accept-encoding' } : {}), 'x-content-type-options': 'nosniff' });
  return res.end(req.method === 'HEAD' ? undefined : body);
}

const server = http.createServer((req, res) => {
  if (req.url === '/health') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok'); }
  if (req.method === 'GET' && (req.url === '/top' || req.url.startsWith('/top?'))) {   // 누구나 읽는 공개 정보 (이름·점수·전적만)
    let me = null; try { me = new URL(req.url, 'http://x').searchParams.get('me'); } catch (e) {}
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'cache-control': me ? 'no-store' : 'max-age=30' });
    return res.end(topBody(me));
  }
  // 관리: /admin?key=…           → 의심 플레이어 목록 (가짜 기록·잠금·짜고 지기·잠수)
  //       /admin?key=…&lock=번호&hours=N  → 잠금 (0이면 풀기)
  const u = new URL(req.url, 'http://x');
  if (/^\/(auth\/google|save|logout)$/.test(u.pathname)) return accountRoute(req, res, u).catch(e => { if (!res.headersSent) json(res, e.code === 413 ? 413 : e.code === 400 ? 400 : 500, { error: e.code === 413 ? '저장이 너무 커요' : '서버 오류' }); if (!e.code) log('계정 오류', e.stack); });
  if (u.pathname === '/admin') {
    if (!ADMIN_KEY || u.searchParams.get('key') !== ADMIN_KEY) { res.writeHead(403); return res.end(); }
    const lk = u.searchParams.get('lock');
    if (lk) {
      const p = Object.entries(db.players).find(([id]) => id.startsWith(lk));
      if (!p) { res.writeHead(404); return res.end('없음'); }
      const h = +u.searchParams.get('hours') || 0; p[1].lockUntil = h ? Date.now() + h * HOUR : 0; dirty = true; audit('admin-lock', p[0], { hours: h });
    }
    const sus = Object.entries(db.players).filter(([, p]) => (p.bad || []).length || p.lockUntil || p.afk || p.pairZero).map(([id, p]) => ({ id: id.slice(0, 10), name: p.name, pts: p.pts, w: p.w, l: p.l, bad: (p.bad || []).length, lock: locked(p), afk: p.afk || 0, pairZero: p.pairZero || 0 }));
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' }); return res.end(JSON.stringify({ players: Object.keys(db.players).length, matches: matches.size, queue: queue.size, suspects: sus }, null, 1));
  }
  if ((req.method === 'GET' || req.method === 'HEAD') && STATIC_FILES[u.pathname]) return serveStatic(req, res, STATIC_FILES[u.pathname]);
  res.writeHead(404); res.end();
});
const wss = new WebSocketServer({ server, maxPayload: MAX_MSG });
wss.on('error', e => log('웹소켓 서버 오류', e.message));
const newAcc = new Map();   // 주소 → 새 계정 만든 시각들
wss.on('connection', (ws, req) => {
  ws.pid = null; ws.bucket = { n: 0, t: Date.now() };
  ws.ip = String((req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '');
  ws.on('message', data => {
    const b = ws.bucket, t = Date.now(); if (t - b.t > 1000) { b.t = t; b.n = 0; }
    if (++b.n > 30) return err(ws, 'slow', '너무 빨라요');   // 1초에 30개까지
    let m; try { m = JSON.parse(data); } catch (e) { return err(ws, 'bad', '이상한 메시지'); }
    if (!m || typeof m.t !== 'string') return;
    try { handle(ws, m); } catch (e) { log('처리 오류', m.t, e.stack); err(ws, 'server', '서버 오류'); }
  });
  ws.on('error', e => { log('접속 오류', e.message); audit('ws-error', ws.pid, { msg: e.message.slice(0, 80) }); try { ws.terminate(); } catch (e2) {} });   // 너무 큰 메시지 등: 그 접속만 끊고 서버는 계속
  ws.on('close', () => { if (ws.pid && socks.get(ws.pid) === ws) { socks.delete(ws.pid); queue.delete(ws.pid); } });
});

function handle(ws, m) {
  if (m.t === 'hello') return hello(ws, m);
  if (m.t === 'ping') return ws.send(JSON.stringify({ t: 'pong' }));
  const pid = ws.pid; if (!pid) return err(ws, 'auth', '먼저 인사(hello)');
  const p = db.players[pid];
  switch (m.t) {
    case 'buy': {   // 상점 결제: 영수증 확인 → 주문 기록 → 받을 것(grant). 구성은 클라이언트도 상품표로 다시 확인해요
      const it = D.shopItem(String(m.id || ''));
      if (!it) return err(ws, 'buy', '없는 상품이에요');
      p.orders = Array.isArray(p.orders) ? p.orders : [];
      if (it.once && p.orders.some(o => o.id === it.id)) return err(ws, 'buy', '한 번만 살 수 있는 상품이에요');
      const line = it.give.stones ? m.line : null;
      if (it.give.stones && !(Number.isInteger(line) && D.LINES[line])) return err(ws, 'buy', '강화석을 받을 캐릭터가 이상해요');
      const v = verifyReceipt(m.receipt, it);
      if (!v.ok) { audit('buy-reject', pid, { id: it.id, why: v.why }); return err(ws, 'buy', v.why); }
      if (db.receipts[v.key]) { audit('buy-dup', pid, { id: it.id }); return err(ws, 'buy', '이미 처리한 결제예요'); }
      const o = { oid: crypto.randomBytes(9).toString('hex'), id: it.id, line, price: it.price, at: Date.now(), test: PAY_TEST ? 1 : 0 };
      db.receipts[v.key] = { pid, oid: o.oid, at: o.at }; p.orders.push(o); dirty = true;
      audit('buy', pid, { id: it.id, price: it.price, oid: o.oid });
      return send(pid, { t: 'grant', oid: o.oid, id: it.id, give: it.give, line });
    }
    case 'orders': return send(pid, { t: 'orders', list: (p.orders || []).map(o => ({ oid: o.oid, id: o.id, line: o.line })) });   // 산 것 되찾기
    case 'name': { const n = cleanName(m.name); if (!n) return err(ws, 'name', '이름은 2~10자'); p.name = n; dirty = true; return send(pid, profile(p, pid)); }
    case 'seed': {   // 경쟁전 50층 판 시작: 씨앗을 서버가 정해요
      const lk = locked(p); if (lk) return err(ws, 'lock', `의심 기록이 많아 경쟁전을 ${lk}시간 쉬어요`);
      p.seeds = recent(p.seeds, HOUR);
      if (p.seeds.length >= SEED_PER_HOUR) { audit('seed-limit', pid, { n: p.seeds.length }); return err(ws, 'seed', '경쟁전을 너무 자주 새로 시작했어요. 잠시 뒤에 다시 해요'); }
      p.seeds.push(Date.now());
      if (p.pending) audit('seed-drop', pid, { after: Math.round((Date.now() - p.pending.at) / 1000) });   // 앞 판을 버리고 새로 시작
      p.pending = { seed: (crypto.randomBytes(4).readUInt32LE(0) >>> 0) || 1, at: Date.now() }; dirty = true;
      return send(pid, { t: 'seed', seed: p.pending.seed, waves: E.BAL.ranked.maxWave, sig: seedSig(pid, p.pending.seed, p.pending.at) });
    }
    case 'submit': return submit(pid, p, m);
    case 'queue': {
      const lk = locked(p); if (lk) return err(ws, 'lock', `의심 기록이 많아 경쟁전을 ${lk}시간 쉬어요`);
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
  if (!p && m.tok) {   // 서버가 다시 켜져서 기록이 없으면: 게임이 맡아 둔 서명 표로 되살려요
    const r = readTok(m.tok, m.pid, m.key);
    if (r) { p = db.players[m.pid] = r; dirty = true; log('기록 되살림', m.pid.slice(0, 6), r.pts + '점'); audit('restore', m.pid, { pts: r.pts, team: !!r.team, last: !!r.lastTeam }); }
  }
  if (!p) {
    const made = recent(newAcc.get(ws.ip), HOUR);
    if (made.length >= NEW_PER_HOUR) { audit('acc-limit', m.pid, { ip: ws.ip }); return err(ws, 'acc', '이 연결에서 새 기록을 너무 많이 만들었어요. 잠시 뒤에 다시 해요'); }
    made.push(Date.now()); newAcc.set(ws.ip, made);
    p = db.players[m.pid] = { key: sha(m.key), name: cleanName(m.name) || '도트' + crypto.randomInt(1000, 9999), pts: 0, w: 0, l: 0, d: 0, best: 0, made: Date.now() }; dirty = true;
  }
  else if (p.key !== sha(m.key)) return err(ws, 'auth', '이 기록의 주인이 아니에요');
  const old = socks.get(m.pid); if (old && old !== ws) { try { old.close(4000, '다른 곳에서 접속'); } catch (e) {} }
  ws.pid = m.pid; socks.set(m.pid, ws);
  send(m.pid, profile(p, m.pid));
  const id = inMatch.get(m.pid), M = id && matches.get(id);
  if (M) { const s = M.p.indexOf(m.pid); M.gone[s] = 0; sendStart(M, s, true); }   // 대전 중에 끊겼다가 다시 들어옴
}

// ---------- 50층 판 기록 검사 ----------
function submit(pid, p, m) {
  const st = m.start, rec = m.rec;
  // 거절: 가짜·고친 기록으로 보이면 의심 횟수 +1 (24시간에 3번이면 잠금). 씨앗이 없거나 다른 건 의심만 기록
  const no = (why, sus = true) => {
    log('팀 거절', pid.slice(0, 6), why); audit('reject', pid, { why, sus });
    if (sus) {
      p.bad = recent(p.bad, DAY); p.bad.push(Date.now()); dirty = true;
      if (p.bad.length >= BAD_LIMIT && !locked(p)) { p.lockUntil = Date.now() + LOCK_HOURS * HOUR; audit('lock', pid, { bad: p.bad.length }); }
    }
    return send(pid, { t: 'team', ok: false, why: why + (locked(p) ? ` (의심 기록이 많아 경쟁전을 ${locked(p)}시간 쉬어요)` : '') });
  };
  if (!st || typeof st !== 'object' || !Array.isArray(rec) || rec.length > MAX_REC) return no('기록 모양이 이상해요');
  if (locked(p)) return no('경쟁전 잠금 중이에요', false);
  const signed = seedSigOk(pid, st.seed, m.sig);   // 서버가 다시 켜져서 받은 씨앗 기록이 없어도 서명이 맞으면
  if (!p.pending && !signed) return no('서버에서 시작한 경쟁전 판이 아니에요', false);
  if (!(p.pending && st.seed === p.pending.seed) && !signed) return no('서버가 준 씨앗으로 한 판이 아니에요');
  if (usedSeeds.has(pid + ':' + st.seed)) return no('이미 확인한 판이에요', false);
  if (st.mode !== 'ranked' || !st.opts || !st.opts.strict) return no('경쟁전 판이 아니에요');
  if (!Array.isArray(st.lineIds) || !st.lineIds.length || st.lineIds.length > E.BAL.party || st.lineIds.some(id => !D.LINES[id])) return no('스타터가 이상해요');
  if (st.lineIds.reduce((a, id) => a + D.LINES[id].cost, 0) > E.BAL.budget) return no('코스트를 넘었어요');
  if (st.opts.gifts) return no('경쟁전은 선물 상자 없이 시작해요');
  // 이로치·해방은 고른 스타터에만 (게임은 스타터 것만 보내요). 같은 캐릭터가 색·반짝이 둘 다이거나 이상한 값이 섞이면 고친 기록
  const claims = ['shiny', 'spark', 'awake', 'awake3'].map(k => st.opts[k] == null ? [] : st.opts[k]);
  if (claims.some(a => !Array.isArray(a) || a.length > E.BAL.party || a.some(x => !Number.isInteger(x) || !st.lineIds.includes(x)) || new Set(a).size !== a.length)) return no('스타터가 아닌 캐릭터의 이로치·해방을 보냈어요');
  if (claims[0].some(x => claims[1].includes(x))) return no('한 캐릭터가 이로치 두 가지를 같이 켰어요');
  if (claims[3].some(x => !claims[2].includes(x) || D.LINES[x].kind !== 'L')) return no('세 번째 패시브는 두 번째를 연 전설만이에요');
  let run;
  const t0 = Date.now();
  try { run = E.replayRun({ lineIds: st.lineIds, seed: st.seed, mode: 'ranked', opts: { shiny: arr(st.opts.shiny), spark: arr(st.opts.spark), awake: arr(st.opts.awake), awake3: arr(st.opts.awake3), askLearn: !!st.opts.askLearn, strict: true } }, rec); }
  catch (e) { return no('기록을 다시 돌리다 멈췄어요: ' + e.message.slice(0, 80)); }
  if (!(run.over && run.won && run.mode === 'ranked' && run.wave >= E.BAL.ranked.maxWave)) return no(`${run.wave}층에서 끝난 판이에요`);
  const team = E.pvpTeam(run), bad = E.pvpCheckTeam(team);
  if (bad) return no(bad);
  p.pending = null; p.team = { team, at: Date.now() }; p.lastTeam = team; p.best = Math.max(p.best || 0, run.wave); dirty = true;
  usedSeeds.set(pid + ':' + st.seed, Date.now()); for (const [k, t] of usedSeeds) if (Date.now() - t > DAY) usedSeeds.delete(k);
  db.ghosts.push({ pid, name: p.name, pts: p.pts, team, at: Date.now() });
  if (db.ghosts.length > 500) db.ghosts.splice(0, db.ghosts.length - 500);
  log('팀 확인', pid.slice(0, 6), team.length + '마리', (Date.now() - t0) + 'ms');
  send(pid, { t: 'team', ok: true, team: summary(team) });
  return send(pid, profile(p, pid));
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
      const d = Math.abs(qa.pts - qb.pts), pk = [a, b].sort().join(':'), lastPair = (db.pairs[pk] || []).slice(-1)[0] || 0;
      const fresh = Date.now() - lastPair < PAIR_WAIT * 1000 && (now - qa.since < PAIR_WAIT * 1000 || now - qb.since < PAIR_WAIT * 1000);   // 방금 붙은 둘은 바로 다시 안 붙여요
      if (!fresh && d <= range(qa) && d <= range(qb)) { used.add(a); used.add(b); queue.delete(a); queue.delete(b); startMatch([a, b], { ranked: true }); break; }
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
  M.afk = [0, 0];
  if (M.ranked && !M.ghost && pids[0] && pids[1]) { const pk = pids.slice().sort().join(':'); db.pairs[pk] = recent(db.pairs[pk], DAY); db.pairs[pk].push(Date.now()); M.pairN = db.pairs[pk].length; dirty = true; }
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
  M.acts[s] = { kind: m.a.kind, i: m.a.i }; M.afk[s] = 0;
  const other = M.p[1 - s];
  if (other) send(other, { t: 'foeReady' });
  if ((!need[0] || M.acts[0]) && (!need[1] || M.acts[1])) resolve(M, false);
}
function resolve(M, timeout) {
  if (!matches.has(M.id)) return;
  const need = E.pvpNeeds(M.run);
  for (const s of [0, 1]) if (need[s] && !M.acts[s]) {
    M.acts[s] = E.pvpAuto(M.run, s);
    if (M.p[s] && timeout) {
      send(M.p[s], { t: 'auto' });
      if (++M.afk[s] >= AFK_LIMIT) { const p = db.players[M.p[s]]; p.afk = (p.afk || 0) + 1; dirty = true; audit('afk', M.p[s], { match: M.id }); return finish(M, 1 - s, 'afk'); }   // 잠수: 연달아 시간 초과
    }
  }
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
      if (M.pairN > PAIR_DAY_FREE) { if (delta > 0) { p.pairZero = (p.pairZero || 0) + 1; audit('pair', pid, { n: M.pairN, foe: (M.p[1 - s] || '').slice(0, 10) }); } delta = 0; }   // 같은 상대와 하루 3번째 판부터 점수 없음
      p.pts += delta; if (delta) p.ptsAt = Date.now();   // 같은 점수면 먼저 온 사람이 위 (랭킹)
      if (win === true) p.w++; else if (win === false) p.l++; else p.d = (p.d || 0) + 1;
      dirty = true;
    }
    res[s] = { pid, win, delta };
    send(pid, { ...profile(p, pid), t: 'end', win, delta, why, kind: M.friendly ? 'friend' : M.ghost ? 'ghost' : 'ranked', same: M.pairN > PAIR_DAY_FREE });
    send(pid, profile(p, pid));
  }
  log('대전 끝', M.id, why, winner, res.map(r => r && `${r.pid.slice(0, 6)} ${r.delta >= 0 ? '+' : ''}${r.delta}`).join(' / '));
}
// 끊긴 사람 표시 (다시 들어오면 0)
setInterval(() => { for (const M of matches.values()) for (const s of [0, 1]) { const pid = M.p[s]; if (pid && !socks.has(pid) && !M.gone[s]) M.gone[s] = Date.now(); } }, 1000).unref();

server.listen(PORT, () => log(`도트로그 서버 ${PORT} · 엔진 ${E.ENGINE_VER} · 경쟁전 ${E.BAL.ranked.maxWave}층 · 턴 ${TURN_SEC}초`));
module.exports = { server, db };
