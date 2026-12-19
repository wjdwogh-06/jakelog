// ===== 도트로그 화면 =====
const E = ENGINE;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const chip = t => `<span class="chip" style="background:${TYPES[t].color}"><img alt="" src="${typeIconURL(t)}">${TYPES[t].name}</span>`;
// ---------- 설정 (이 기기에 저장) ----------
const GAME_VER = 'v0.51';
DotSafe.setVer(GAME_VER);
// 출시 정보: 스토어에 올리기 전에 채워요 (mail 이 비어 있으면 '메일 보내기' 버튼이 안 보여요)
const STORE_INFO = { dev: TS('도트로그 개발팀'), mail: '', privacy: 'privacy.html' };
// 저장이 안 되면(저장 공간 꽉 참·비공개 모드) 한 번만 알려요
let saveWarned = false;
function saveFail() { if (saveWarned) return; saveWarned = true; setTimeout(() => toast(TS('저장하지 못했어요. 저장 공간이 꽉 찼거나 비공개(시크릿) 모드인지 확인해 주세요'), true), 0); }
const CFG_KEY = 'dotrogue_cfg';
// 새 기술 배울 때: 좋을 때만 묻기(기본) · 늘 묻기 · 알아서
const learnOpt = () => (cfg.learn === 'auto' ? false : cfg.learn === 'ask' ? true : 'good');
const cfg = Object.assign({ speed: 1, text: 'normal', fx: true, vib: true, dice: 'full' }, (() => { try { return JSON.parse(localStorage.getItem(CFG_KEY)) || {}; } catch (e) { return {}; } })());
const saveCfg = () => { try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (e) { saveFail(); } };
let speed = [1, 2, 3].includes(cfg.speed) ? cfg.speed : 1;
const buzz = ms => { if (cfg.vib && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) {} };
const wait = ms => new Promise(r => setTimeout(r, ms / speed));
// clamp 은 engine.js 것을 같이 써요 (한 스크립트 안이라 이름이 겹치면 안 돼요)
const hex = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };

// ---------- 저장 ----------
const SAVE_KEY = 'dotrogue_v1';
let meta = { unlocked: START_UNLOCKED.slice(), seen: [], caught: [], best: 0, bestEndless: 0, mode: 'classic', runs: 0, wins: 0, biomes: [0], tickets: { t1: 0, t5: 0, t10: 0 }, shards: 0, gift: false, stones: {}, shinyOpen: [], shinyOn: [] };
try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && s.unlocked) meta = Object.assign(meta, s); }
catch (e) { try { localStorage.setItem('dotrogue-meta-broken', localStorage.getItem(SAVE_KEY)); } catch (e2) {} DotSafe.note('bug', TS('기록을 읽지 못해 새로 시작 (원본은 dotrogue-meta-broken에 보관)')); }
// 모양 맞추기: 저장이 망가져서 목록·묶음 자리에 다른 값(글자·숫자·{})이 있어도 켜져야 해요 (값이 말이 되는지는 아래 GUARD 가)
{
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const ARR = { unlocked: () => START_UNLOCKED.slice(), biomes: () => [0], seen: () => [], caught: () => [], shinyOpen: () => [], shinyOn: () => [], sparkOpen: () => [], awakeOpen: () => [], awake3Open: () => [], artGot: () => [], events: () => [], buys: () => [] };
  const OBJ = { tickets: () => ({ t1: 0, t5: 0, t10: 0 }), stones: () => ({}), shinyLv: () => ({}) };
  const bad = [];
  if (Object.getPrototypeOf(meta) !== Object.prototype) { Object.setPrototypeOf(meta, Object.prototype); bad.push('__proto__'); }   // 저장의 "__proto__" 키
  for (const [k, mk] of Object.entries(ARR)) if (meta[k] !== undefined && !Array.isArray(meta[k])) { meta[k] = mk(); bad.push(k); }
  for (const [k, mk] of Object.entries(OBJ)) if (meta[k] !== undefined && !isObj(meta[k])) { meta[k] = mk(); bad.push(k); }
  if (bad.length) DotSafe.note('bug', TS('기록 모양이 이상해서 비움: ') + bad.join(', '));
}
// 씨앗 섞기 (같은 기록·같은 순번이면 같은 값)
const seedMix = (...a) => { let h = 2166136261; for (const v of a) { const s = String(v); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= 0x9e37; h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); } return ((h ^ (h >>> 15)) >>> 0) || 1; };
// ---------- 기록 장부 (강화석·뽑기권·해금) ----------
// 이 값들은 정해진 곳(잡기·보상·뽑기·해방·상점)에서만 바뀌고, 바꾼 곳이 ledgerOk() 로 알려 줘요.
// 저장할 때 알려 주지 않은 변화가 있으면(메모리를 직접 고침·버그) 마지막으로 맞던 값으로 되돌리고 오류 기록에 남겨요.
// 기록에는 이 값들의 확인값(lg, 저장 서명과 다른 방식)도 같이 넣어서, 게임 밖에서 서명까지 다시 맞춰 고쳐도 켤 때 알아차려요
// rank(경쟁전 점수)도 지켜요: 점수로 선물 상자 등급이 정해져서, 고치면 일반 판 보상이 좋아지거든요 (점수는 서버가 주는 값만)
// shards: 없앤 조각(늘 0). 예전 기록의 장부 확인값(lg)이 맞게 목록에는 남겨요
const PROT_KEYS = ['stones', 'tickets', 'shards', 'unlocked', 'shinyOpen', 'sparkOpen', 'awakeOpen', 'rank', 'awake3Open'];
const LG_KEYS = PROT_KEYS.slice(0, 7);   // lg 확인값은 예전 기록과 맞게 이 7개만 (rank 는 lr, awake3Open 은 l3 로 따로)
const protOf = m => JSON.stringify(PROT_KEYS.map(k => m[k]));
const lgOf = m => seedMix('ledger', m.gs, JSON.stringify(LG_KEYS.map(k => m[k])), 'dot-rogue');
const lrOf = m => seedMix('rank', m.gs, JSON.stringify(m.rank || null), 'dot-rogue');
const l3Of = m => seedMix('awake3', m.gs, JSON.stringify(m.awake3Open || []), 'dot-rogue');   // 전설 세 번째 패시브 해방
let lastGood = null;
function ledgerOk() { lastGood = protOf(meta); }
function ledgerCheck() {
  if (lastGood == null || protOf(meta) === lastGood) return true;
  const good = JSON.parse(lastGood); PROT_KEYS.forEach((k, i) => { meta[k] = good[i]; });
  DotSafe.note('tamper', TS('강화석·뽑기권·해금이 정해진 곳이 아닌 데서 바뀌어서 되돌렸어요'));
  ledgerBad++;
  return false;
}
let ledgerBad = 0;
if (meta.lg != null && Number.isInteger(meta.gs) && meta.lg !== lgOf(meta)) { DotSafe.note('tamper', TS('기록 장부가 맞지 않아요 (게임 밖에서 강화석·뽑기권·해금을 고친 흔적)')); meta.tamper = (meta.tamper | 0) + 1; }
// 경쟁전 점수를 게임 밖에서 고쳤으면 지워요 (서버에 다시 붙으면 진짜 점수가 와요)
if (meta.l3 != null && Number.isInteger(meta.gs) && meta.l3 !== l3Of(meta)) { DotSafe.note('tamper', TS('전설 세 번째 패시브 해방이 게임 밖에서 바뀌어서 지웠어요')); meta.tamper = (meta.tamper | 0) + 1; meta.awake3Open = []; }
if (meta.lr != null && Number.isInteger(meta.gs) && meta.lr !== lrOf(meta)) { DotSafe.note('tamper', TS('경쟁전 점수가 게임 밖에서 바뀌어서 지웠어요')); meta.tamper = (meta.tamper | 0) + 1; meta.rank = null; }
// sg: 서명을 쓰는 버전이 저장했다는 표시 (DotSafe 조작 감지) · lg: 장부 확인값
const saveMeta = () => { try { ledgerCheck(); meta.sg = 1; if (Number.isInteger(meta.gs)) { meta.lg = lgOf(meta); meta.lr = lrOf(meta); meta.l3 = l3Of(meta); } DotSafe.put(SAVE_KEY, JSON.stringify(meta)); } catch (e) { saveFail(); } };
if (!meta.tickets) meta.tickets = { t1: 0, t5: 0, t10: 0 };
if (!meta.stones) meta.stones = {}; if (!meta.shinyOpen) meta.shinyOpen = []; if (!meta.shinyOn) meta.shinyOn = [];   // 강화석 · 이로치 해방
// sparkOpen: 반짝이 이로치를 얻은 캐릭터(뽑기) · shinyLv: 켤 때 쓸 이로치(1 반짝이 · 2 색) · awakeOpen: 두 번째 패시브를 영구 해방한 캐릭터
if (!meta.sparkOpen) meta.sparkOpen = []; if (!meta.shinyLv || typeof meta.shinyLv !== 'object') meta.shinyLv = {}; if (!meta.awakeOpen) meta.awakeOpen = [];
// gs: 이 기록의 씨앗(뽑기·판 씨앗을 여기서 만들어서, 백업을 되돌리거나 판을 버리고 다시 해도 같은 결과) · gn: 뽑기 횟수 · rs: 판 순번(10층에 닿거나 끝나야 다음 씨앗)
if (!Number.isInteger(meta.gs) || meta.gs <= 0) meta.gs = (Math.floor(Math.random() * 4294967295) >>> 0) || 1;
if (!Number.isInteger(meta.gn) || meta.gn < 0) meta.gn = 0; if (!Number.isInteger(meta.rs) || meta.rs < 0) meta.rs = 0;
if (!meta.events) meta.events = [];   // 처음 만난 특별 층 (돼지마차·상자)
if (!meta.gift) { meta.tickets.t1 += 3; meta.gift = true; saveMeta(); }
const pullsLeft = () => meta.tickets.t1 + meta.tickets.t5 * 5 + meta.tickets.t10 * 10;
const addUniq = (arr, v) => { if (!arr.includes(v)) arr.push(v); };
// 강화석: 캐릭터(라인)마다 따로 쌓여요. 이름은 첫 모습 이름으로
const stoneName = line => TL`${LINES[line].forms[0].name} 강화석`;
const stoneIcon = line => iconURL('cs_' + LINES[line].types[0]);
// 기술 노트 보상 칸: 등급 표시 + 배울 수 있는 동료
const noteTag = mv => { const M = MOVES[mv], G = MOVE_GRADES[M.grade]; return `<span class="tier" style="background:${G.color}">${G.name}·Lv${G.lv}</span><span class="tier" style="background:${TYPES[M.type].color}">${TYPES[M.type].name}</span>`; };
const noteWho = mv => { const ok = run.party.filter(m => !E.noteWhy(m, mv)).map(m => E.formOf(m).name); return TL`<br><b style="color:#2c8a4e">배울 수 있는 동료: ${ok.length ? esc(ok.join(', ')) : TS('없음')}</b>`; };

function show(id) { document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === id)); requestAnimationFrame(fitAll); }
function toast(t, bad) { const el = $('toast'); el.textContent = t; el.style.display = 'block'; if (bad) SFX.play('error'); clearTimeout(toast.t); toast.t = setTimeout(() => el.style.display = 'none', 1700); }
let sheetLocked = false;
// 창 열기. 전투 밖(로비·뽑기·경쟁전·결과 화면)에서 여는 창은 '페이지': 화면 전체를 덮는 새 화면(뒤 화면이 안 보임) + 위에 ◀ 뒤로.
// 전투 중에는 아래에서 올라오는 창(전투가 보여야 해서). 페이지 안에서 이어 여는 창(확인·고르기)도 페이지 그대로.
// mode: 'dialog' = 로비에서 띄우는 짧은 확인 창(뒤 화면 위에 작게) · 'page' = 늘 페이지
const inPage = () => $('ov').classList.contains('on') && $('ov').classList.contains('page');
function openSheet(html, locked, mode) {
  const page = mode === 'page' || inPage() || (mode !== 'dialog' && !$('sBattle').classList.contains('on'));
  const wasPage = inPage();
  sheetLocked = !!locked; $('sheet').innerHTML = html; $('ov').classList.add('on'); $('ov').classList.toggle('page', page); $('sheet').scrollTop = 0;
  if (page) {
    // 위쪽 막대: ◀ 뒤로 + 첫 제목(h3)을 막대로 옮겨요
    const bar = document.createElement('div'); bar.className = 'pgBar nt';
    if (!locked) { const b = document.createElement('button'); b.className = 'pgBack nt'; b.id = 'pgBack'; b.textContent = '◀'; b.setAttribute('aria-label', TS('뒤로')); b.onclick = () => { SFX.play('back'); sheetBack(); }; bar.appendChild(b); }
    const h = $('sheet').querySelector('h3'); if (h && $('sheet').firstElementChild === h) bar.appendChild(h); else bar.appendChild(Object.assign(document.createElement('h3'), { innerHTML: '&nbsp;' }));
    $('sheet').prepend(bar);
    if (!wasPage) { $('sheet').classList.remove('pgIn'); void $('sheet').offsetWidth; $('sheet').classList.add('pgIn'); }   // 새 화면으로 넘어가는 느낌 (처음 열 때만)
  }
}
function closeSheet() { $('ov').classList.remove('on', 'page'); sheetLocked = false; }
// 뒤로: 창 안의 돌아가기·닫기·취소 버튼이 있으면 그걸 누르고(그 창이 정한 대로 돌아가요), 없으면 닫기
function sheetBack() {
  if (sheetLocked) return;
  const sh = $('sheet'), ok = b => b && !b.disabled && b.offsetParent !== null;
  const byId = ['pBack', 'shBack', 'shNo', 'pClose', 'shClose', 'shOk'].map(id => sh.querySelector('#' + id)).find(ok);
  const byText = [...sh.querySelectorAll('button')].find(b => b.id !== 'pgBack' && ok(b) && /^(돌아가기|닫기|취소|확인)$/.test(b.textContent.trim()));
  const b = byId || byText;
  if (b) b.click(); else closeSheet();
}
$('ov').addEventListener('click', e => { if (e.target.id === 'ov' && !sheetLocked) { SFX.play('back'); closeSheet(); } });

// ---------- 소리 ----------
document.addEventListener('pointerdown', () => SFX.unlock(), { passive: true });
document.addEventListener('click', e => { if (e.target.closest('.pb:not(.mv):not(.rwi), .cell, .ft, .ib')) SFX.play('blip'); });
// 전투 화면 오른쪽 위 ⚙: 설정 + 타이틀로 나가기
$('bSnd').onclick = () => { if (busy || $('ov').classList.contains('on')) return; SFX.play('select'); openSettings(true); };
$('bSet').onclick = () => { SFX.play('select'); openSettings(false); };
SFX.bgm('title');

// ---------- 정수배 픽셀 캔버스 ----------
// hi: 화면 실제 픽셀 해상도로 그린다 (도트 한 칸 = K×K 실제 픽셀). 캐릭터 그림을 줄여도 픽셀이 뭉개지지 않게
function fitCanvas(cv, box, target, hi) {
  const cw = box.clientWidth, ch = box.clientHeight;
  if (!cw || !ch) return null;
  const s = Math.max(2, Math.round(cw / target));
  const W = Math.ceil(cw / s), H = Math.ceil(ch / s);
  const K = hi ? Math.max(4, Math.round(s * (window.devicePixelRatio || 1))) : 1;
  if (cv.width !== W * K || cv.height !== H * K) { cv.width = W * K; cv.height = H * K; }
  cv.style.width = W * s + 'px'; cv.style.height = H * s + 'px';
  return { W, H, s, K };
}
let stageDim = { W: 190, H: 240, s: 2, K: 4 }, titleDim = { W: 150, H: 100, s: 3 };
function fitAll() {
  const a = fitCanvas($('cv'), $('stage'), 190, true); if (a) stageDim = a;
  const b = fitCanvas($('titleCv'), $('tStage'), 180); if (b) titleDim = b;
}
{ const ro = new ResizeObserver(fitAll); ro.observe($('stage')); ro.observe($('tStage')); }

// ---------- 배경 배치 ----------
function layout(W, H) {
  return { hz: Math.round(H * 0.4), 1: { x: Math.round(W * 0.72), y: Math.round(H * 0.57), s: 2 }, 0: { x: Math.round(W * 0.25), y: Math.round(H * 0.95), s: 2.5 } };
}

// ---------- 타이틀 ----------
// 캐릭터 목록을 새로 짠 뒤(로스터 2) 예전 번호의 해금·도감 기록은 정리
if (meta.rosterV !== 2) { meta.unlocked = START_UNLOCKED.slice(); meta.seen = []; meta.caught = []; meta.artGot = []; meta.rosterV = 2; saveMeta(); }
// 지운 캐릭터(번호만 남은 빈자리)의 해금·강화석·이로치·도감 기록은 지워요. 기본 스타터는 늘 해금
{
  const ok = id => Number.isInteger(id) && !!LINES[id], okF = id => typeof id === 'string' && !!FORMS[id];   // 번호·이름이 아닌 값('__proto__' 같은)은 버려요
  const ids = a => a.map(x => typeof x === 'string' && /^\d{1,4}$/.test(x) ? +x : x).filter(ok);   // 혹시 글자로 된 번호("12")는 숫자로
  meta.unlocked = ids(meta.unlocked); for (const id of START_UNLOCKED) addUniq(meta.unlocked, id);
  meta.artGot = ids(meta.artGot || []); meta.shinyOpen = ids(meta.shinyOpen); meta.shinyOn = ids(meta.shinyOn);
  meta.sparkOpen = ids(meta.sparkOpen); meta.awakeOpen = ids(meta.awakeOpen);
  meta.awake3Open = ids(meta.awake3Open || []).filter(id => LINES[id].kind === 'L' && meta.awakeOpen.includes(id));   // 세 번째 패시브: 전설만, 두 번째를 연 뒤
  for (const k of Object.keys(meta.shinyLv)) if (!ok(+k) || ![1, 2].includes(meta.shinyLv[k])) delete meta.shinyLv[k];
  for (const k of Object.keys(meta.stones)) if (!ok(+k)) delete meta.stones[k];
  meta.seen = meta.seen.filter(okF); meta.caught = meta.caught.filter(okF);
  const fixed = GUARD.checkMeta(meta);                 // 있을 수 없는 값(숫자 아님·음수·말이 안 되는 크기)은 고치고 기록
  if (fixed.length) DotSafe.note('bug', fixed.join(', '));
  saveMeta();
}
// 직접 그린 캐릭터는 처음 한 번 선물로 해금
// 처음엔 기본 캐릭터 3종(START_UNLOCKED)만. 나머지는 잡거나 뽑아야 해금 (예전엔 그림 있는 캐릭터를 선물로 다 풀어 줬어요)
meta.artGot = meta.artGot || [];
// 예전 기록(선물로 다 풀린 것): 기본 3종 + 실제로 잡은 캐릭터 + 강화석이 있거나 해방한 캐릭터만 남겨요 (한 번만)
if (meta.unlockV !== 2) {
  const got = new Set(START_UNLOCKED);
  for (const f of meta.caught || []) if (FORMS[f] && LINES[FORMS[f].line]) got.add(FORMS[f].line);
  for (const [k, v] of Object.entries(meta.stones || {})) if (v > 0 && LINES[+k]) got.add(+k);
  for (const k of ['shinyOpen', 'sparkOpen', 'awakeOpen', 'awake3Open']) for (const id of meta[k] || []) if (LINES[id]) got.add(id);
  meta.unlocked = meta.unlocked.filter(id => got.has(id)); for (const id of START_UNLOCKED) addUniq(meta.unlocked, id);
  meta.unlockV = 2; saveMeta();
}
// 조각은 없앴어요: 남은 조각은 1회 뽑기권으로 바꿔 드려요 (10개에 1장, 남는 건 올림)
if (meta.shards > 0) { const n = Math.ceil(meta.shards / 10); meta.tickets.t1 += n; meta.shards = 0; saveMeta(); setTimeout(() => toast(TL`조각이 없어져서 1회 뽑기권 ${n}장으로 바꿨어요`), 1500); }
ledgerOk();   // 켤 때 정리가 끝난 값이 장부의 출발점
// 타이틀 아래 한 줄 팁 (드문 일들 귀띔)
const TIPS = [TS('아주 드물게 돼지마차 상점이 길가에 멈춰 서요'), TS('보물상자 층에서는 돈이 쏟아져요. 황금 상자는 대박!'), TS('높은 층에서는 야생 무리가 몰려올 때가 있어요'),
  TS('잡을 때마다 그 캐릭터의 강화석이 쌓여요'), TS('이로치를 잡으면 강화석을 더 많이 줘요'), TS('기술 노트로 동료에게 새 기술을 가르칠 수 있어요'),
  TS('잿빛 마을의 시계탑 아래에는… 지하 미궁으로 가는 길이 있대요'), TS('보스를 이기면 좋은 보상이 나와요'), TS('보스도 체력을 많이 깎으면 잡을 수 있어요'), TS('한 상대와 너무 오래 싸우면 모두 지쳐서 회복이 안 돼요'), TS('정보 버튼을 누르면 상대가 쓴 기술과 걸린 효과를 볼 수 있어요')];
let tipI = Math.floor(Math.random() * TIPS.length);
function showTip() { const el = $('tTip'); if (!el) return; el.textContent = TL`팁 · ${TIPS[tipI++ % TIPS.length]}`; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; }
setInterval(() => { if ($('sTitle').classList.contains('on')) showTip(); }, 6000);
function renderTitle() {
  showTip();
  $('metaLine').innerHTML = TL`<div><b>${meta.best}<small style="font-size:12px">/200</small></b><span>일반 최고 · 무한 ${meta.bestEndless || 0}</span></div><div><b>${meta.unlocked.length}<small style="font-size:12px">/${LINE_LIST.length}</small></b><span>보유 스타터</span></div><div><b>${pullsLeft()}</b><span>뽑기 가능 횟수</span></div>`;
  $('tixBadge').textContent = pullsLeft() ? pullsLeft() : '';
  const sv = savedRun();
  $('bCont').hidden = !sv;
  if (sv) $('bCont').innerHTML = TL`<span class="cpt">${sv.party.slice(0, 3).map(m => `<img class="pix" alt="" src="${spriteURL(m.formId, false, m.shiny)}">`).join('')}</span><span><b>▶ 이어하기</b><small>${sv.wave + 1}층부터 · ${esc(BIOMES[sv.biome].name)} · ${sv.mode === 'classic' ? TS('일반 모드') : TS('엔드리스')}</small></span>`;
  $('bNew').textContent = sv ? TS('새 모험') : TS('새 모험 시작');
  if (sv && sv.mode !== 'ranked') { const sm = $('bCont').querySelector('small'); if (sm) sm.textContent = TL`칸 ${curSlot()}` + ' · ' + sm.textContent; }
  if (DotSafe.ready) renderTitleRank();   // 경쟁전 버튼 (rank.js 는 화면 코드 뒤에 실행돼서, 켜지는 중에는 rank.js 가 직접 그려요)
  $('bNew').classList.toggle('go', !sv);
}
$('bCont').onclick = () => continueRun();
const tcx = $('titleCv').getContext('2d', { alpha: false });
// 타이틀 배경: 들판 풍경만 (캐릭터는 빼고, 가운데 아래에 경쟁전 랭킹 1위 카드 — rank.js renderTitleTop)
function drawTitle(t) {
  const { W, H } = titleDim, c = tcx; c.imageSmoothingEnabled = false;
  const bg = getScene(0, W, H, []);   // 빈 목록 = 발판 없이 (null 이면 전투 발판 둘을 그려요)
  c.drawImage(bg.c, 0, 0); sceneAnim(c, 0, W, H, t, bg.anim);
}

// ---------- 스타터 선택 ----------
let picks = [], infoLine = START_UNLOCKED[0], filter = 'all';
const lineUnlocked = id => meta.unlocked.includes(id);
// 모드: '새 모험'은 일반·엔드리스만, 경쟁전 화면의 '경쟁전 시작'으로 왔을 때만 경쟁전(50층) 하나만 보여요
// meta.mode 는 새 모험에서 마지막으로 고른 모드(일반·엔드리스). 경쟁전은 startKind 로만 정해요
let startKind = 'adv';
const advMode = () => meta.mode === 'endless' ? 'endless' : 'classic';
const startMode = () => startKind === 'ranked' ? 'ranked' : advMode();
function renderModes() {
  const cur = startMode(); let n = 0;
  document.querySelectorAll('#modes .md').forEach(b => { const show = (b.dataset.m === 'ranked') === (startKind === 'ranked'); b.hidden = !show; if (show) n++; b.classList.toggle('on', b.dataset.m === cur); });
  $('modes').style.gridTemplateColumns = `repeat(${Math.max(1, n)},1fr)`;
}
$('modes').addEventListener('click', e => { const b = e.target.closest('.md'); if (!b || b.hidden || startKind === 'ranked' || b.dataset.m === 'ranked') return; meta.mode = b.dataset.m; saveMeta(); renderModes(); SFX.play('select'); });
function renderFilters() {
  $('filters').innerHTML = ['all', ...ATK_TYPES, 'normal'].map(t => `<button class="ft nt ${filter === t ? 'on' : ''}" data-f="${t}">${t === 'all' ? TS('전체') : `<img alt="" src="${typeIconURL(t)}" style="background:${TYPES[t].color}">${TYPES[t].name}`}</button>`).join('');
}
$('filters').addEventListener('click', e => { const b = e.target.closest('.ft'); if (!b) return; filter = b.dataset.f; renderFilters(); renderStart(); });
function renderStart() {
  const used = picks.reduce((a, id) => a + LINES[id].cost, 0);
  $('budget').textContent = used;
  $('blocks').innerHTML = Array.from({ length: 10 }, (_, i) => `<i class="${i < used ? 'on' : ''}"></i>`).join('');
  $('startGrid').innerHTML = DEX_LIST.filter(L => filter === 'all' || L.types.includes(filter)).map(L => {
    const un = lineUnlocked(L.id), sel = picks.includes(L.id);
    return `<button class="cell ${sel ? 'sel' : ''} ${un ? '' : 'lock'} ${infoLine === L.id ? 'ins' : ''}" data-l="${L.id}"><span class="cs" style="${lineGrade(L) ? `background:${GACHA_GRADES[lineGrade(L)].color};color:#fff` : ''}">${L.cost}</span>${un && shinyOn(L.id) ? '<b class="shyc">★</b>' : ''}<img class="pix" alt="" src="${spriteURL(L.forms[0].id, !un, un && shinyOn(L.id))}"><div class="nm">${un ? esc(L.forms[0].name) : '???'}</div></button>`;
  }).join('');
  renderInfo();
  $('slots').innerHTML = Array.from({ length: E.BAL.party }, (_, i) => picks[i] != null ? `<div class="f${spk(shinyOn(picks[i]))}"><img class="pix" alt="" src="${spriteURL(LINES[picks[i]].forms[0].id, false, shinyOn(picks[i]))}"></div>` : '<div></div>').join('');
  $('bGo').disabled = !picks.length;
}
const dexBtn = TS('<button class="pb nt dxInfo" id="bDexInfo">도감</button>');
const bindDexBtn = line => { $('bDexInfo').onclick = e => { e.stopPropagation(); SFX.play('select'); openDexLine(line); }; };
function renderInfo() {
  const L = LINES[infoLine], un = lineUnlocked(L.id), f = L.forms[L.forms.length - 1];
  if (!un) { $('startInfo').innerHTML = TL`<div class="portrait"><img class="pix" alt="" src="${spriteURL(L.forms[0].id, true)}"></div><div><h3>??? <span class="cbadge">코스트 ${L.cost}</span>${dexBtn}</h3><p style="margin:6px 0 0">${GACHA_GRADES[lineGrade(L)].name} 등급 · 타이틀의 뽑기에서 나와요.</p>${stoneRow(L.id)}</div>`; bindStoneRow(L.id); bindDexBtn(L.id); return; }
  const b = L.forms[0].base;
  const kinds = { '3': TS('3단 진화'), '2': TS('2단 진화'), '1': TS('단일형'), 'L': TS('전설') };
  const sum = Object.values(f.base).reduce((a, v) => a + v, 0);
  $('startInfo').innerHTML = TL`<div class="portrait ${shinyOn(L.id) ? 'shy' : ''}${spk(shinyOn(L.id))}"><img class="pix" alt="" src="${spriteURL(L.forms[0].id, false, shinyOn(L.id))}"></div><div>
    <h3>${esc(L.forms[0].name)} <span class="cbadge">코스트 ${L.cost}</span>${dexBtn}</h3>
    <div style="margin:3px 0">${L.types.map(chip).join('')}<span class="mut" style="color:#6b5d44">${kinds[L.kind]}${L.evo.length ? ' · Lv' + L.evo.join('/') : ''}</span></div>
    ${[[TS('체력'), 'hp'], [TS('공격'), 'atk'], [TS('방어'), 'def'], [TS('속도'), 'spd']].map(([n, k]) => `<div class="st"><span>${n}</span><div class="seg"><i style="width:${Math.min(100, b[k] / 180 * 100)}%"></i></div><span>${b[k]}</span></div>`).join('')}
    <div class="chain">${L.forms.map((x, i) => `${i ? '▸' : ''}<img class="pix" alt="${esc(x.name)}" title="${esc(x.name)}" src="${spriteURL(x.id, !meta.seen.includes(x.id) && x.stage > 0)}">`).join('')}<span class="grow" style="text-align:right;color:#6b5d44">최종 합계 ${sum}</span></div>
    ${stoneRow(L.id)}
  </div>`;
  bindStoneRow(L.id); bindDexBtn(L.id);
}
// ---------- 강화석 · 해방 ----------
const SHINY_COST = 999, AWAKE_COST = 99, AWAKE3_COST = 99;   // 강화석: 색 이로치 해방 · 두 번째 패시브 영구 해방 · (전설만) 세 번째 패시브 — 두 번째를 연 뒤 한 번 더
// 이로치: 가진 단계(0 없음 · 1 반짝이 · 2 색) / 켠 단계(시작할 때 쓰는 것, 끄면 0)
const shinyOpenLv = line => (meta.shinyOpen.includes(line) ? 2 : meta.sparkOpen.includes(line) ? 1 : 0);
const shinyOn = line => { const o = shinyOpenLv(line); return o && meta.shinyOn.includes(line) ? Math.min(o, meta.shinyLv[line] || o) : 0; };
const awakeOn = line => meta.awakeOpen.includes(line);
const awake3On = line => awakeOn(line) && (meta.awake3Open || []).includes(line);
const SHY_NAME = ['', TS('반짝이 이로치'), TS('색 이로치')];
// 이로치 표시: ✦ 반짝이 · ★ 색
const shyMark = lv => (lv >= 2 || lv === true ? '<b class="shy">★</b>' : lv >= 1 ? '<b class="shy sp1">✦</b>' : '');
const spk = lv => (lv >= 1 || lv === true ? ` spk${lv >= 2 || lv === true ? ' spk2' : ''}` : '');
function stoneRow(line) {
  const n = meta.stones[line] || 0, o = shinyOpenLv(line), on = shinyOn(line), aw = awakeOn(line);
  const t3 = LINES[line].kind === 'L' && aw && !awake3On(line), goal = !aw ? AWAKE_COST : t3 ? AWAKE3_COST : SHINY_COST, bar = !aw || t3 || o < 2 ? TL`<span class="stBar" title="${!aw ? TS('두 번째 패시브') : t3 ? TS('세 번째 패시브') : TS('색 이로치')} 해방까지"><i style="width:${Math.min(100, n / goal * 100)}%"></i></span>` : '';
  return TL`<div class="stRow"><img class="pix" alt="" src="${stoneIcon(line)}"><b>강화석 ${n}</b>
    <button class="pb nt" id="bStone">해방</button>${awake3On(line) ? TS('<small class="awk">★★★ 패시브 3개</small>') : aw ? TS('<small class="awk">★★ 패시브 2개</small>') : ''}${o ? TL`<span class="shySeg" title="게임 시작할 때 모습">${[0, ...Array.from({ length: o }, (_, k) => k + 1)].map(v => `<button class="nt ${on === v ? 'on' : ''}" data-shy="${v}">${v === 2 ? TS('★ 색') : v === 1 ? TS('✦ 반짝이') : TS('일반')}</button>`).join('')}</span>` : ''}${bar}</div>`;
}
function bindStoneRow(line) {
  $('bStone').onclick = e => { e.stopPropagation(); SFX.play('select'); openStoneSheet(line); };
  document.querySelectorAll('#startInfo [data-shy]').forEach(b => b.onclick = e => {   // 시작할 때 모습: 일반 · 반짝이 · 색 (가진 것만)
    e.stopPropagation();
    const o = shinyOpenLv(line), nx = Math.min(o, +b.dataset.shy || 0);
    if (nx) { addUniq(meta.shinyOn, line); meta.shinyLv[line] = nx; } else meta.shinyOn = meta.shinyOn.filter(x => x !== line);
    saveMeta(); SFX.play(nx ? 'sparkle' : 'back'); renderStart();
  });
}
function stoneHowHtml() {
  const S = E.BAL.stones;
  return TL`<div class="stHow"><b>얻는 법</b> 그 캐릭터를 잡거나 뽑으면 쌓여요. 이로치면 더 많이!</div>`;
}
function openStoneSheet(line, back, backLabel) {
  const L = LINES[line], n = meta.stones[line] || 0, open = meta.shinyOpen.includes(line), f0 = L.forms[0].id, aw = awakeOn(line), T = PASSIVES[line];
  const bar = c => `<span class="stBar big"><i style="width:${Math.min(100, n / c * 100)}%"></i><em>${n} / ${c}</em></span>`;
  openSheet(TL`<h3><img class="ico" alt="" src="${stoneIcon(line)}">${esc(stoneName(line))} <span style="font-size:13px;color:#2a7ab0">${n}개</span></h3>
    <div class="ul">
      <div class="uli done"><div class="ulp"><span>★</span></div><div><b>첫 번째 패시브${T ? ` · ${esc(T.p1[0])}` : ''}</b><small>늘 켜져 있어요</small></div><span class="ulc ok">적용 중</span></div>
      <div class="uli ${aw ? 'done' : ''}"><div class="ulp aw"><span>★★</span></div><div><b>두 번째 패시브 영구 해방${T ? ` · ${esc(T.p2[0])}` : ''}</b><small>모든 판에서 패시브 2개</small>${aw ? '' : bar(AWAKE_COST)}</div>
        ${aw ? TS('<span class="ulc ok">해방함</span>') : TL`<button class="pb gold nt" id="bUnAw" ${n < AWAKE_COST ? 'disabled' : ''}>강화석 ${AWAKE_COST}</button>`}</div>
      ${T && T.p3 ? TL`<div class="uli ${awake3On(line) ? 'done' : ''}"><div class="ulp aw"><span>★★★</span></div><div><b>세 번째 패시브 영구 해방 · ${esc(T.p3[0])}</b><small>${esc(T.p3[1])}</small></div>
        ${awake3On(line) ? TS('<span class="ulc ok">해방함</span>') : `<button class="pb gold nt" id="bUnAw3" ${n < AWAKE3_COST || !aw ? 'disabled' : ''}>${aw ? TL`강화석 ${AWAKE3_COST}` : TS('두 번째 먼저')}</button>`}</div>` : ''}
      <div class="uli ${open ? 'done' : ''}"><div class="ulp sh spk spk2"><img class="pix" alt="" src="${spriteURL(f0, false, 2)}"></div><div><b>★ 색 이로치 해방</b><small>색이 바뀐 모습으로 시작해요</small>${open ? '' : bar(SHINY_COST)}</div>
        ${open ? TS('<span class="ulc ok">해방함</span>') : TL`<button class="pb gold nt" id="bUnShy" ${n < SHINY_COST ? 'disabled' : ''}>강화석 ${SHINY_COST}</button>`}</div>
    </div>
    ${stoneHowHtml()}
    <button class="pb dk nt" id="pClose" style="width:100%">${back ? backLabel || TS('목록으로') : TS('닫기')}</button>`);
  $('pClose').onclick = () => { if (back) back(); else closeSheet(); };
  if ($('bUnShy')) $('bUnShy').onclick = () => {
    if ((meta.stones[line] || 0) < SHINY_COST || meta.shinyOpen.includes(line)) return toast(TS('강화석이 모자라요'), true);
    meta.stones[line] -= SHINY_COST; addUniq(meta.shinyOpen, line); addUniq(meta.shinyOn, line); meta.shinyLv[line] = 2; ledgerOk(); saveMeta();
    shinyReveal(line, back);
  };
  if ($('bUnAw3')) $('bUnAw3').onclick = () => {
    if (LINES[line].kind !== 'L' || !awakeOn(line) || awake3On(line) || (meta.stones[line] || 0) < AWAKE3_COST) return toast(TS('강화석이 모자라요'), true);
    meta.stones[line] -= AWAKE3_COST; addUniq(meta.awake3Open, line); ledgerOk(); saveMeta();
    SFX.play('unlock'); buzz(90); toast(TL`★★★ ${L.forms[0].name}의 세 번째 패시브를 해방했어요!`);
    openStoneSheet(line, back, backLabel); renderStart();
  };
  if ($('bUnAw')) $('bUnAw').onclick = () => {
    if ((meta.stones[line] || 0) < AWAKE_COST || meta.awakeOpen.includes(line)) return toast(TS('강화석이 모자라요'), true);
    meta.stones[line] -= AWAKE_COST; addUniq(meta.awakeOpen, line); ledgerOk(); saveMeta();
    SFX.play('unlock'); buzz(60); toast(TL`★★ ${L.forms[0].name}의 두 번째 패시브를 해방했어요!`);
    openStoneSheet(line, back, backLabel); renderStart();
  };
}
// 이로치 해방 연출: 원래 모습 → 번쩍 → 반짝이는 색이 다른 모습
function shinyReveal(line, back) {
  const L = LINES[line], f0 = L.forms[0].id;
  openSheet(TL`<div class="shRev"><div class="shStage"><img class="pix a" alt="" src="${spriteURL(f0)}"><img class="pix b" alt="" src="${spriteURL(f0, false, 2)}">${Array.from({ length: 14 }, (_, i) => `<i style="--a:${i * 360 / 14}deg;--d:${(i % 4) * 0.08}s">★</i>`).join('')}</div>
    <b>★ 이로치 해방! ★</b><small>${esc(L.forms[0].name)}${L.forms.length > 1 ? TS('부터 진화한 모습까지') : ''} 색이 다른 모습으로 시작해요</small>
    <div class="shChain">${L.forms.map(x => `<img class="pix" alt="" src="${spriteURL(x.id, !meta.seen.includes(x.id) && x.stage > 0, 2)}">`).join('')}</div></div>
    <button class="pb gold nt" id="pClose" style="width:100%">좋아요!</button>`, true);
  SFX.play('unlock'); buzz(60);
  $('pClose').onclick = () => { closeSheet(); renderStart(); if (back) back(); };
}
// ---------- 도감 (타이틀 → 도감, 동료 고르기 → 자세히) ----------
// 만난 적 있는 캐릭터만 자세히 보여요(스타터로 가진 것·강화석이 있는 것도). 진화 모습은 본 적 있는 것만 공개
const ROLE_NAMES = { bal: TS('균형형'), atk: TS('공격형'), tank: TS('탱커'), spd: TS('스피드형'), bulk: TS('체력형') };
const KIND_NAMES = { '3': TS('3단 진화'), '2': TS('2단 진화'), '1': TS('단일형'), 'L': TS('전설') };
const POOL_NAMES = { c: TS('자주'), u: TS('가끔'), r: TS('드물게') };
const STAT_NAMES = [[TS('체력'), 'hp'], [TS('공격'), 'atk'], [TS('방어'), 'def'], [TS('속도'), 'spd']];
const formSeen = f => meta.seen.includes(f.id) || meta.caught.includes(f.id) || (f.stage === 0 && lineUnlocked(f.line));
const lineKnown = L => lineUnlocked(L.id) || (meta.stones[L.id] || 0) > 0 || L.forms.some(formSeen);
const lineCaught = L => L.forms.some(f => meta.caught.includes(f.id));
let dexSort = 'no', dexScroll = 0;
function openDex(keepScroll) {
  const all = DEX_LIST, total = all.reduce((a, L) => a + (meta.stones[L.id] || 0), 0);   // 도감 순서: 전설은 맨 뒤
  const rows = dexSort === 'stone' ? all.slice().sort((a, b) => (meta.stones[b.id] || 0) - (meta.stones[a.id] || 0) || DEX_NO[a.id] - DEX_NO[b.id]) : all;
  openSheet(TL`<h3>도감 <span class="dxSum">만남 ${all.filter(lineKnown).length}/${all.length} · 잡음 ${all.filter(lineCaught).length}</span></h3>
    <div class="dxBar"><span><img class="pix" alt="" src="${iconURL('cs_elec')}">강화석 모두 <b>${total}</b> · 이로치 ${meta.shinyOpen.length + meta.sparkOpen.filter(id => !meta.shinyOpen.includes(id)).length} · 패시브 해방 ${meta.awakeOpen.length}</span>
      <div class="opt3 dxSort">${[['no', TS('번호순')], ['stone', TS('강화석순')]].map(([k, t]) => `<button class="${dexSort === k ? 'on' : ''}" data-s="${k}">${t}</button>`).join('')}</div></div>
    <div class="dxGrid">${rows.map(L => {
      const k = lineKnown(L), n = meta.stones[L.id] || 0;
      return TL`<button class="dxC nt ${k ? '' : 'unk'}" data-l="${L.id}"><span class="no">${DEX_NO[L.id]}</span>${shinyOpenLv(L.id) ? `<b class="shyc">${shinyOpenLv(L.id) === 2 ? '★' : '✦'}</b>` : ''}${awakeOn(L.id) ? '<b class="awc">★★</b>' : ''}<img class="pix" alt="" src="${spriteURL(L.forms[0].id, !k, k && shinyOn(L.id))}"><span class="nm">${k ? esc(L.forms[0].name) : '???'}</span><small><img class="pix" alt="강화석" src="${stoneIcon(L.id)}">${n}</small></button>`;
    }).join('')}</div>
    <button class="pb dk nt" id="pClose" style="width:100%">닫기</button>`);
  if (keepScroll) $('sheet').scrollTop = dexScroll;
  $('pClose').onclick = closeSheet;
  $('sheet').querySelectorAll('.dxSort button').forEach(b => b.onclick = () => { dexSort = b.dataset.s; SFX.play('select'); openDex(); });
  $('sheet').querySelectorAll('.dxC').forEach(b => b.onclick = () => { dexScroll = $('sheet').scrollTop; SFX.play('select'); openDexLine(+b.dataset.l, () => openDex(true)); });
}
// 첫 번째 패시브의 진화 단계별 값: 'A → B → C'가 모습 수와 같으면 지금 보는 모습의 값을 칠해요
function dexEvoHtml(L, e, stage) {
  if (!e) return '';
  const parts = e.split('→').map(s => s.trim());
  if (parts.length === L.forms.length) return TL`<div class="dxEvo"><em>진화 단계별</em>${parts.map((p, i) => `<span class="${i === stage ? 'on' : ''}">${esc(p)}</span>`).join('<i>▸</i>')}</div>`;
  return TL`<div class="dxEvo"><em>진화하면</em><span class="${stage > 0 ? 'on' : ''}">${esc(e)}</span></div>`;
}
function dexWhereHtml(L) {
  const at = [], hidden = [];
  BIOMES.forEach((B, i) => {
    for (const t of ['c', 'u', 'r']) if ((B.pool[t] || []).includes(L.id)) (biomeKnown(i) ? at : hidden).push(biomeKnown(i) ? `${esc(B.name)} <small>${POOL_NAMES[t]}</small>` : 1);
    if ((B.legend || []).includes(L.id)) (biomeKnown(i) ? at : hidden).push(biomeKnown(i) ? TL`${esc(B.name)} <small>아주 드물게</small>` : 1);
  });
  const g = lineGrade(L);
  return TL`<div class="dxWhere">${at.length ? at.join(' · ') : hidden.length ? '' : TS('야생에서는 안 나와요')}${hidden.length ? TL`${at.length ? ' · ' : ''}아직 못 가 본 지역 ${hidden.length}곳` : ''}</div>
    <div class="dxWhere">뽑기: <b style="color:${GACHA_GRADES[g].color}">${GACHA_GRADES[g].name}</b> 등급</div>`;
}
function openDexLine(line, back, stage) {
  const L = LINES[line], known = lineKnown(L), n = meta.stones[line] || 0, open = meta.shinyOpen.includes(line);
  const seenF = L.forms.filter(formSeen);
  if (stage == null || !L.forms[stage]) stage = (seenF.length ? seenF[seenF.length - 1] : L.forms[0]).stage;
  const f = L.forms[stage], fk = known && formSeen(f), P = PASSIVES[line];
  const again = st => openDexLine(line, back, st);
  const head = TL`<div class="dxHead"><div class="portrait ${fk && shinyOn(line) ? 'shy' : ''}${fk ? spk(shinyOn(line)) : ''}"><img class="pix" alt="" src="${spriteURL(f.id, !fk, fk && shinyOn(line))}"></div><div>
      <h3 class="dxT"><span class="cbadge">No.${DEX_NO[line]}</span>${fk ? esc(f.name) : '???'}${open ? ' <b class="dxShy">★</b>' : ''}</h3>
      <div class="dxTags"><span class="cbadge">코스트 ${L.cost}</span>${lineUnlocked(line) ? TS('<span class="dxOwn">스타터 보유</span>') : ''}${lineCaught(L) ? TS('<span class="dxOwn c">잡은 적 있음</span>') : ''}</div>
      ${known ? `<div style="margin:4px 0 2px">${L.types.map(chip).join('')}</div><div class="dxSub">${KIND_NAMES[L.kind]}${L.evo.length ? ' · ' + TL`Lv${L.evo.join('/')}에 진화` : ''} · ${ROLE_NAMES[L.role] || ''}</div>` : TS('<div class="dxSub">아직 만나지 못했어요</div>')}
    </div></div>`;
  const forms = known && L.forms.length > 1 ? `<div class="dxForms">${L.forms.map(x => `<button class="nt ${x.stage === stage ? 'on' : ''}" data-st="${x.stage}"><img class="pix" alt="" src="${spriteURL(x.id, !formSeen(x), formSeen(x) && shinyOn(line))}"><small>${x.stage === L.forms.length - 1 ? TS('최종') : TL`${x.stage + 1}단`}</small></button>`).join('')}</div>` : '';
  let body = '';
  if (known) {
    const b = f.base, sum = Object.values(b).reduce((a, v) => a + v, 0);
    body += TL`<div class="ist">능력치 <small>${fk ? TL`${esc(f.name)} · 합계 ${sum}` : TS('아직 못 본 모습')}</small></div>
      <div class="dxStats">${STAT_NAMES.map(([nm, k]) => `<div class="st"><span>${nm}</span><div class="seg"><i style="width:${fk ? Math.min(100, b[k] / BST_RULE.stat[1] * 100) : 0}%"></i></div><span>${fk ? b[k] : '?'}</span></div>`).join('')}</div>
      <div class="ist">패시브</div>
      <div class="dxP"><div class="dxPh"><span class="dxN">1</span><b>${esc(P.p1[0])}</b></div><div class="dxPd">${esc(P.p1[1])}</div>${dexEvoHtml(L, P.p1[2], stage)}</div>
      <div class="dxP lk"><div class="dxPh"><span class="dxN">2</span><b>${esc(P.p2[0])}</b><span class="dxKey">강화석 ${AWAKE_COST}개</span></div><div class="dxPd">${esc(P.p2[1])}</div></div>${P.p3 ? TL`
      <div class="dxP lk"><div class="dxPh"><span class="dxN">3</span><b>${esc(P.p3[0])}</b><span class="dxKey">두 번째 뒤 ${AWAKE3_COST}개</span></div><div class="dxPd">${esc(P.p3[1])}</div></div>` : ''}`;
    const ls = E.learnset(f), have = new Set(ls.map(([, id]) => id));
    const any = line === 69, lt = L.learn || L.types, notes = Object.keys(MOVES).filter(id => { const mv = MOVES[id]; return !mv.hidden && !have.has(id) && (any || lt.includes(mv.type) || mv.type === 'normal') && (mv.grade !== 'legend' || L.kind === 'L'); }).length;
    body += TL`<div class="ist">배울 수 있는 속성</div>
      <div class="dxLearn">${lt.map(t => `${chip(t)}${L.types.includes(t) ? '' : TS('<small>컨셉</small>')}`).join('')}${lt.includes('normal') ? '' : `<span class="dxNrm">+ ${chip('normal')}</span>`}${any ? TS('<span class="dxNrm">+ 금서 탐독: 노트로는 모든 속성</span>') : ''}</div>
      <div class="ist">기술 <small>눌러서 설명</small></div>
      <div class="dxMoves">${ls.map(([lv, id]) => { const mv = MOVES[id], G = MOVE_GRADES[mv.grade]; return `<button class="dxMv nt" data-mv="${id}"><span class="lv">Lv${lv}</span><span class="ti" style="background:${TYPES[mv.type].color}"><img alt="" src="${typeIconURL(mv.type)}"></span><span class="t"><b>${esc(mv.name)}</b><span class="gt" style="background:${G.color}">${G.name}</span><small>${moveSub(mv)}</small></span><span class="mvd">${esc(mv.desc)}</span></button>`; }).join('')}</div>`;
  }
  body += TL`<div class="ist">강화석</div>
    <div class="stRow dxStone"><img class="pix" alt="" src="${stoneIcon(line)}"><b>${n}개</b>${open ? TS('<span class="ulc ok">★ 이로치 해방함</span>') : TL`<span class="stBar" title="이로치 해방까지"><i style="width:${Math.min(100, n / SHINY_COST * 100)}%"></i></span><small>${n}/${SHINY_COST}</small>`}<button class="pb nt" id="bDexStone">해방</button></div>
    <div class="ist">나오는 곳</div>${dexWhereHtml(L)}`;
  openSheet(TL`${head}${forms}${body}
    <div class="row2">${back ? TS('<button class="pb nt" id="pBack">◀ 도감</button>') : ''}<button class="pb dk nt" id="pClose" ${back ? '' : 'style="grid-column:span 2"'}>닫기</button></div>`);
  $('pClose').onclick = closeSheet;
  if (back) $('pBack').onclick = () => { SFX.play('back'); back(); };
  $('bDexStone').onclick = () => { SFX.play('select'); openStoneSheet(line, () => again(stage), TS('돌아가기')); };
  $('sheet').querySelectorAll('.dxForms button').forEach(x => x.onclick = () => { SFX.play('select'); again(+x.dataset.st); });
  $('sheet').querySelectorAll('.dxMv').forEach(x => x.onclick = () => x.classList.toggle('on'));
}
$('startGrid').addEventListener('click', e => {
  const b = e.target.closest('.cell'); if (!b) return;
  const id = +b.dataset.l; infoLine = id;
  if (lineUnlocked(id)) {
    if (picks.includes(id)) { picks = picks.filter(x => x !== id); SFX.play('back'); }
    else {
      const used = picks.reduce((a, x) => a + LINES[x].cost, 0);
      if (picks.length >= E.BAL.party) toast(TL`파티는 최대 ${E.BAL.party}마리!`, true);
      else if (used + LINES[id].cost > E.BAL.budget) toast(TS('코스트가 부족해요'), true);
      else { picks.push(id); SFX.play('select'); }
    }
  }
  const st = $('startGrid').scrollTop; renderStart(); $('startGrid').scrollTop = st;
});

// ---------- 전투 무대 ----------
const cv = $('cv'), cx = cv.getContext('2d', { alpha: false });
const scene = { enemy: null, player: null, ev: true, pv: true, anims: [], fx: [], floats: [], cube: null, biome: 0, shake: null, flash: null, wipe: null, warn: null };
let run = null, busy = false;
// 오류 창·정보 창의 '판 기록'이 지금 하고 있는 판을 쓰게 (저장 전 행동까지 담겨서 버그 재현에 좋아요)
DotSafe.setLive(() => (run && Array.isArray(run.rec) && run.recStart ? { start: run.recStart, rec: run.rec, wave: run.wave, state: E.packRun(run) } : null));
// ---------- 판 이어하기: 층을 시작할 때마다 이 기기에 저장 ----------
const RUN_KEY = 'dotrogue_run';
// 새로 저장할 때 바로 전 층 저장은 한 칸 남겨 둬요(이어하기 직후 오류가 나면 오류 창에서 되돌릴 수 있게)
// 층 시작 저장(스냅샷) 뒤에 그 층에서 한 행동은 할 때마다 TAIL 에 바로 적어요 (아래 commit). 다시 켜면 스냅샷 + 행동 = 마지막 행동 바로 뒤
const TAIL_KEY = DotSafe.keys.TAIL;
let snapHash = null, tailBase = 0, resumeN = 0;
const saveRunNow = () => {
  try {
    const old = localStorage.getItem(RUN_KEY), str = E.packRun(run);
    if (old && old !== str) DotSafe.put(DotSafe.keys.PREV, old);
    DotSafe.put(RUN_KEY, str); DotSafe.drop(TAIL_KEY);
    snapHash = DotSafe.hash(str); tailBase = Array.isArray(run.rec) ? run.rec.length : 0;
  } catch (e) { saveFail(); }
};
const clearRunSave = () => { snapHash = null; try { DotSafe.drop(RUN_KEY); DotSafe.drop(DotSafe.keys.PREV); DotSafe.drop(TAIL_KEY); } catch (e) {} };
// ---------- 저장 칸 6개 (일반·무한 판. 경쟁전은 칸에 안 들어가요) ----------
// 지금 하는 판은 늘 RUN_KEY·PREV·TAIL 에 있어요(이어하기·오류 창·기록 대조가 그대로 써요). 다른 칸의 판은 'dotrogue-slot-N…'에 빼 둬요.
// 빼 둔 판도 서명해서(safety.js SIGNED) 게임 밖에서 고치면 켤 때 빼 둬요. 하이픈 키라 백업 코드에는 안 들어가요(진행 중인 판처럼).
// 'dotrogue-slot' = 지금 판이 몇 번 칸인지. 칸끼리는 옮기기만 하고 복사는 안 해요(같은 판 두 벌로 되돌려 하기 막기)
const SLOTS = 6, SLOT_PTR = 'dotrogue-slot';
const parkKeys = n => ({ run: `dotrogue-slot-${n}`, prev: `dotrogue-slot-${n}-prev`, tail: `dotrogue-slot-${n}-tail` });
const liveKeys = () => ({ run: RUN_KEY, prev: DotSafe.keys.PREV, tail: TAIL_KEY });
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
function curSlot() { const v = parseInt(lsGet(SLOT_PTR), 10); return v >= 1 && v <= SLOTS ? v : 1; }
function setSlot(n) { try { localStorage.setItem(SLOT_PTR, String(n)); } catch (e) {} }
function moveSave(from, to) {   // 판 저장 세 칸(층 저장·한 층 전·층 안 행동)을 통째로 옮겨요
  for (const k of ['run', 'prev', 'tail']) { const v = lsGet(from[k]); if (v != null) DotSafe.put(to[k], v); else DotSafe.drop(to[k]); }
  for (const k of ['run', 'prev', 'tail']) DotSafe.drop(from[k]);
  snapHash = null;
}
// 칸 n 의 판 (요약 보기용, 층 안 행동 없이). live: 지금 판(경쟁전이면 칸 판이 아님)
function slotRun(n, live) {
  if (live && live.mode !== 'ranked' && n === curSlot()) return live;
  const str = lsGet(parkKeys(n).run); return str ? unpackSafe(str) : null;
}
const slotTxt = r => TL`${r.mode === 'endless' ? TS('무한') : TS('일반')} · ${r.wave + 1}층부터 · ${esc(BIOMES[r.biome] ? BIOMES[r.biome].name : '')}`;
const slotPics = r => r.party.slice(0, 6).map(m => `<img class="pix" alt="" src="${spriteURL(m.formId, false, m.shiny)}">`).join('');
// 불러오기: 칸 6개 · 불러오기(지금 판은 자기 칸으로 빼 둬요) · 지우기
function openLoad() {
  const live = savedRun(false), lr = live && live.mode === 'ranked', cs = curSlot();
  const row = n => {
    const r = slotRun(n, live), now = r && !lr && live && n === cs;
    return TL`<div class="slt ${r ? '' : 'emp'}"><div class="sltH"><b>칸 ${n}</b>${now ? TS('<small class="sltNow">지금 판</small>') : ''}</div>
      ${r ? TL`<div class="sltP">${slotPics(r)}</div><div class="sltT">${slotTxt(r)}</div>
      <div class="row2"><button class="pb dk nt" data-del="${n}">지우기</button><button class="pb go nt" data-load="${n}" ${lr ? 'disabled' : ''}>${now ? TS('이어하기') : TS('불러오기')}</button></div>` : TS('<div class="sltT dim">빈 칸</div>')}</div>`;
  };
  openSheet(TL`<h3>불러오기</h3>
    ${lr ? TS('<p class="dim"><b>경쟁전 판이 진행 중이에요.</b> 끝내야 다른 칸을 불러올 수 있어요.</p>') : ''}
    <div class="slts">${Array.from({ length: SLOTS }, (_, i) => row(i + 1)).join('')}</div>
    <button class="pb dk nt" id="ldClose" style="width:100%">닫기</button>`);
  $('ldClose').onclick = () => { SFX.play('back'); closeSheet(); renderTitle(); };
  for (const b of document.querySelectorAll('#sheet [data-load]')) b.onclick = () => loadSlot(+b.dataset.load);
  for (const b of document.querySelectorAll('#sheet [data-del]')) b.onclick = async () => {
    const n = +b.dataset.del;
    if (!(await askYesNo(TL`${n}번 칸을 지울까요?`, TS('이 칸의 판이 사라져요. 되돌릴 수 없어요.'), TS('지우기'), TS('취소')))) return openLoad();
    const lv = savedRun(false);
    if (lv && lv.mode !== 'ranked' && n === curSlot()) clearRunSave(); else for (const k of Object.values(parkKeys(n))) DotSafe.drop(k);
    toast(TL`${n}번 칸을 지웠어요`); openLoad();
  };
}
function loadSlot(n) {
  const live = savedRun(false);
  if (live && live.mode === 'ranked') return toast(TS('경쟁전 판이 진행 중이에요'), true);
  if (!(live && n === curSlot())) {
    if (!lsGet(parkKeys(n).run)) return toast(TS('빈 칸이에요'), true);
    try { if (live) moveSave(liveKeys(), parkKeys(curSlot())); else clearRunSave(); moveSave(parkKeys(n), liveKeys()); setSlot(n); }
    catch (e) { saveFail(); return; }
  }
  closeSheet(); continueRun();
}
// 새 모험: 어느 칸에 저장할지 (지금 판은 자기 칸으로 빼 둬요. 고른 칸에 판이 있으면 지워도 되는지 물어요)
async function openSlotPick() {
  let live = savedRun(false);
  if (live && live.mode === 'ranked') {
    if (!(await askYesNo(TS('새 모험을 시작할까요?'), TL`진행 중인 경쟁전 판(${live.wave + 1}층부터)은 사라져요.`, TS('새로 시작'), TS('취소')))) return;
    clearRunSave(); live = null;
  }
  const cs = curSlot(), any = Array.from({ length: SLOTS }, (_, i) => slotRun(i + 1, live)).some(Boolean);
  if (!any) { setSlot(1); return goStart(); }   // 저장이 하나도 없으면 바로 1번 칸
  openSheet(TL`<h3>어느 칸에 저장할까요?</h3>
    <div class="slts">${Array.from({ length: SLOTS }, (_, i) => { const n = i + 1, r = slotRun(n, live); return TL`<button class="slt pick nt ${r ? '' : 'emp'}" data-pick="${n}"><div class="sltH"><b>칸 ${n}</b>${r && live && n === cs ? TS('<small class="sltNow">지금 판</small>') : ''}</div>${r ? TL`<div class="sltP">${slotPics(r)}</div><div class="sltT">${slotTxt(r)} · 덮어쓰기</div>` : TS('<div class="sltT">빈 칸</div>')}</button>`; }).join('')}</div>
    <button class="pb dk nt" id="spClose" style="width:100%">취소</button>`);
  $('spClose').onclick = () => { SFX.play('back'); closeSheet(); };
  for (const b of document.querySelectorAll('#sheet [data-pick]')) b.onclick = async () => {
    const n = +b.dataset.pick, lv = savedRun(false), r = slotRun(n, lv);
    if (r && !(await askYesNo(TL`칸 ${n}에 덮어쓸까요?`, TL`칸 ${n}의 판(${r.wave + 1}층부터)이 사라져요.`, TS('덮어쓰기'), TS('취소')))) return openSlotPick();
    try {
      if (lv && lv.mode !== 'ranked' && n !== curSlot()) moveSave(liveKeys(), parkKeys(curSlot()));   // 지금 판은 자기 칸으로
      else clearRunSave();
      for (const k of Object.values(parkKeys(n))) DotSafe.drop(k);
      setSlot(n);
    } catch (e) { saveFail(); return; }
    closeSheet(); goStart();
  };
}
// 판에서 나갈 때: 어느 칸에 저장할지. 지금 칸이면 그대로, 다른 칸이면 그 칸으로 옮겨요(원래 칸은 비어요 — 복사는 안 해요).
// 지금 판은 늘 RUN_KEY 에 있으니 칸 번호만 바꾸면 돼요. 고른 칸에 다른 판이 있으면 덮어써도 되는지 물어요. 경쟁전 판은 칸이 없어서 바로 나가요
function leaveRun() { closeSheet(); SFX.bgm('title'); renderTitle(); show('sTitle'); }
async function openExitSlot() {
  const live = savedRun(false);
  if (!live || live.mode === 'ranked' || (run && run.mode === 'ranked')) return leaveRun();
  const cs = curSlot();
  openSheet(TL`<h3>어느 칸에 저장하고 나갈까요?</h3><p class="dim">다른 칸을 고르면 그 칸으로 옮겨요.</p>
    <div class="slts">${Array.from({ length: SLOTS }, (_, i) => { const n = i + 1, r = n === cs ? live : slotRun(n, live); return TL`<button class="slt pick nt ${r ? '' : 'emp'}" data-out="${n}"><div class="sltH"><b>칸 ${n}</b>${n === cs ? TS('<small class="sltNow">지금 판</small>') : ''}</div>${r ? `<div class="sltP">${slotPics(r)}</div><div class="sltT">${slotTxt(r)}${n === cs ? '' : TS(' · <b>덮어써요</b>')}</div>` : TS('<div class="sltT dim">빈 칸</div>')}</button>`; }).join('')}</div>
    <button class="pb dk nt" id="soCancel" style="width:100%">계속하기</button>`);
  $('soCancel').onclick = () => { SFX.play('back'); closeSheet(); };
  for (const b of document.querySelectorAll('#sheet [data-out]')) b.onclick = async () => {
    const n = +b.dataset.out, lv = savedRun(false);
    if (!lv || lv.mode === 'ranked') return leaveRun();
    if (n === curSlot()) { SFX.play('select'); toast(TL`칸 ${n}에 저장했어요`); return leaveRun(); }
    const r = slotRun(n, lv);
    if (r && !(await askYesNo(TL`칸 ${n}에 덮어쓸까요?`, TL`칸 ${n}의 판(${r.wave + 1}층부터)이 사라져요.`, TS('덮어쓰기'), TS('취소')))) return openExitSlot();
    try { for (const k of Object.values(parkKeys(n))) DotSafe.drop(k); setSlot(n); }
    catch (e) { saveFail(); return; }
    SFX.play('select'); toast(TL`칸 ${n}에 저장했어요`); leaveRun();
  };
}
// 판을 바꾸는 엔진 함수가 끝날 때마다(화면이 결과를 보여 주기 전에) 바로:
//  ① 그 행동으로 생긴 영구 기록(잡은 캐릭터 강화석·뽑기권)을 기록에 넣고 ② 이번 층 행동 목록을 저장하고 ③ 기록도 저장
// 셋 다 한 번에(중간에 화면을 그리지 않고) 해서, 결과를 본 뒤 앱을 꺼도 되돌릴 수 없고 두 번 받을 수도 없어요
function commit(r, name, res) {
  if (!run || r !== run || run.pvp || !Array.isArray(run.rec) || snapHash == null) return;
  let g = false;
  if (Array.isArray(res)) for (const ev of res) {
    if (!ev || typeof ev !== 'object') continue;
    if (ev.t === 'caught') { grantCatch(ev); g = true; }
    else if (ev.t === 'ticket' && !ev.granted) { if (meta.tickets['t' + ev.n] != null) meta.tickets['t' + ev.n]++; ev.granted = true; g = true; }
  }
  try { DotSafe.put(TAIL_KEY, JSON.stringify({ h: snapHash, w: run.wave, rec: run.rec.slice(tailBase) })); } catch (e) { saveFail(); }
  if (g) { ledgerOk(); saveMeta(); }
}
E.onCommit = commit;
// 잡았을 때 강화석·도감 (commit 에서 한 번만). 화면은 ev 에 적어 둔 값으로 보여 줘요
function grantCatch(ev) {
  const first = !meta.caught.includes(ev.formId), n = E.stoneYield(ev.formId, ev.shiny);
  addUniq(meta.caught, ev.formId); noteSeen(ev.formId);
  ev.first = first; ev.stoneN = 0;
  if (ev.line >= 0 && LINES[ev.line] && !meta.unlocked.includes(ev.line)) { meta.unlocked.push(ev.line); ev.unlock = true; }   // 잡으면 스타터로 해금
  if (n > 0 && ev.line >= 0) {
    const was = meta.stones[ev.line] || 0;
    meta.stones[ev.line] = was + n; ev.stoneN = n; ev.stoneTotal = was + n;
    ev.readyShiny = was < SHINY_COST && was + n >= SHINY_COST && !meta.shinyOpen.includes(ev.line);
    ev.readyAwake = was < AWAKE_COST && was + n >= AWAKE_COST && !meta.awakeOpen.includes(ev.line);
  }
}
const unpackSafe = str => { try { return E.unpackRun(str); } catch (e) { DotSafe.note('bug', TS('판 불러오기 실패: ') + e.message); return null; } };
function savedRun(withTail) {
  let str = null; try { str = localStorage.getItem(RUN_KEY); } catch (e) {}
  if (!str) return null;
  let r = unpackSafe(str);
  if (r && withTail) r = withTailOf(r, str);
  if (!r) {   // 못 쓰는 저장(버전이 바뀜·망가짐)은 따로 빼 두고, 한 층 전 저장이 멀쩡하면 그걸로 이어가요
    try { localStorage.setItem(DotSafe.keys.ASIDE, str); } catch (e) {}
    let prev = null; try { prev = localStorage.getItem(DotSafe.keys.PREV); } catch (e) {}
    r = prev && unpackSafe(prev);
    if (r) { try { DotSafe.put(RUN_KEY, prev); DotSafe.drop(DotSafe.keys.PREV); } catch (e) {} DotSafe.note('bug', TS('망가진 판 저장 대신 한 층 전 저장으로 이어감')); }
    else { clearRunSave(); return null; }
  }
  const fixed = GUARD.checkRun(r);
  if (fixed.length) DotSafe.note('bug', TS('판 값 고침: ') + fixed.slice(0, 8).join(', '));
  return r;
}
// 층 저장 + 그 층에서 한 행동 → 지금 상태. 행동 목록이 이 층 저장 것이 아니거나 다시 돌리다 오류가 나면 층 처음으로 (오류는 기록)
function withTailOf(r, str) {
  resumeN = 0; snapHash = DotSafe.hash(str); tailBase = Array.isArray(r.rec) ? r.rec.length : 0;
  if (!r.strict) r.strict = true;   // 예전 판도 이제부터 엔진이 순서를 확인해요
  let t = null; try { t = JSON.parse(localStorage.getItem(TAIL_KEY) || 'null'); } catch (e) {}
  if (!t || t.h !== snapHash || !Array.isArray(t.rec) || !t.rec.length || !Array.isArray(r.rec)) return r;
  try { E.replayOn(r, t.rec); resumeN = t.rec.length; return r; }
  catch (e) {
    DotSafe.note('bug', TS('이어하기: 층 안 행동을 다시 돌리다 오류 → 층 처음부터 (') + e.message + ')');
    const r2 = unpackSafe(str); if (r2) { r2.strict = true; tailBase = Array.isArray(r2.rec) ? r2.rec.length : 0; } return r2 || r;
  }
}
// 판 값 검사 (행동·보상 뒤). 버그로 생긴 이상한 값이나 메모리를 건드린 값을 고치고 기록
function guardRun() {
  if (!run) return;
  const fixed = GUARD.checkRun(run);
  if (fixed.length) { DotSafe.note('bug', TS('판 값 고침: ') + fixed.slice(0, 8).join(', ')); renderHud(); }
}
const L_ = () => layout(stageDim.W, stageDim.H);
// 전투 장면 시계: 타격 정지(히트스톱) 동안에는 흐르지 않아요. 체력바·진화 연출은 실제 시간을 써요.
const fz = { acc: 0, from: 0, to: 0 };
const now = () => { const r = performance.now(); return r - fz.acc - (r < fz.from ? 0 : Math.min(r, fz.to) - fz.from); };
function hitStop(ms) {
  if (!cfg.fx || ms <= 0) return;
  const r = performance.now();
  if (r >= fz.to) { fz.acc += fz.to - fz.from; fz.from = r; fz.to = r + ms; } else fz.to = Math.max(fz.to, r + ms);
}
function anim(side, type, dur) { scene.anims.push({ side, type, t0: now(), dur: dur / speed }); }
// 등장 연출: 캐릭터(fx.js fxEnter)와 정보 칸이 같이 들어와요. 내 쪽은 큐브를 던져서. 끝나는 시각(ms) 돌려줌
const monFxType = m => ((m && E.typesOf(m)) || []).find(t => t !== 'normal') || 'normal';
function cardIn(side, delay) { const el = $(side ? 'eCard' : 'pCard'); el.classList.remove('in'); void el.offsetWidth; el.style.animationDelay = Math.round((delay || 0) / speed) + 'ms'; el.classList.add('in'); el.addEventListener('animationend', () => { el.classList.remove('in'); el.style.animationDelay = ''; }, { once: true }); }   // 끝나면 빼요 (차례 표시 깜빡임과 안 겹치게)
function enterMon(side, o = {}) {
  const m = side ? E.enemyMon(run) : E.playerMon(run);
  const end = fxEnter(side, { ...o, type: monFxType(m), img: o.toss ? cubeImg('cube') : null });
  cardIn(side, (o.delay || 0) + (o.toss ? 300 : 0) + 140);
  if (!side) { scene.shownUid = m && m.uid; scene.shownRun = run; }
  return end;
}
// 황금 너클: 맞은 쪽에서 동전이 튀고 내 쪽에 +돈
function lootPop(side, n) {
  const P = target(side);
  for (let i = 0; i < Math.min(8, 3 + Math.floor(n / 40)); i++) fxAdd({ kind: 'part', x: P.x + (Math.random() - 0.5) * 16, y: P.y, vx: (Math.random() - 0.5) * 110, vy: -60 - Math.random() * 90, g: 320, shape: 'coin', sz: 2, col: i % 3 ? '#f2c230' : '#fff0a0', delay: i * 10, dur: 700 });
  floatText(1 - side, '+' + n + 'G', '#f2c230', -10); SFX.play('coin'); renderHud();
}
function floatText(side, text, color, dy = 0) { const p = L_()[side]; scene.floats.push({ x: p.x, y: p.y - 32 * p.s - 6 + dy, text, color, t0: now(), dur: 950 / speed }); }
function shake(mag, dur, dir = 0) { if (!cfg.fx) return; scene.shake = { t0: now(), dur: dur / speed, mag, dir }; }
function flash(col, dur) { if (!cfg.fx) return; scene.flash = { t0: now(), dur: dur / speed, col }; }
function target(side) { const p = L_()[side]; return { x: p.x, y: p.y - 16 * p.s }; }
function fxSparkleUp(side) { const p = target(side); for (let i = 0; i < 10; i++) scene.fx.push({ kind: 'part', t0: now() + i * 40 / speed, dur: 600 / speed, x: p.x + (Math.random() - 0.5) * 30, y: p.y + 14, vx: 0, vy: -50, g: 0, sz: 2, col: i % 2 ? '#4fd6c0' : '#ffffff', star: 1 }); }
// 그림 크기: 직접 그린 96칸 캐릭터는 원본의 약 2/3~4/5 크기로, 실제 픽셀 정수배로만 줄인다
const ART_SCALE = { 1: 0.68, 0: 0.8 };
// ---------- 캐릭터가 글자 칸에 가리지 않게 ----------
// 무대 위 글자 칸(정보 칸·주사위·장판 칩)과 겹치면 발밑을 기준으로 그림을 줄여요(최소 0.6배). 발판 자리는 그대로.
// 칸 자리는 offset 값(들어오는 연출의 이동은 빼고)으로 재고 0.25초마다 새로. 그림의 실제 그려진 칸(투명 빼고)으로 겹침을 봐요.
const obsCache = { t: -1, list: [] };
function stageObstacles() {
  const tn = performance.now(); if (tn - obsCache.t < 250) return obsCache.list;
  const stg = $('stage'), k = stageDim.W / Math.max(1, stg.clientWidth), list = [];
  for (const id of ['eCard', 'pCard', 'bDice', 'fChip']) {
    const el = $(id); if (!el || !el.offsetWidth || !el.offsetHeight || el.style.visibility === 'hidden' || getComputedStyle(el).display === 'none') continue;
    list.push({ id, x0: el.offsetLeft * k, y0: el.offsetTop * k, x1: (el.offsetLeft + el.offsetWidth) * k, y1: (el.offsetTop + el.offsetHeight) * k });
  }
  obsCache.t = tn; obsCache.list = list; return list;
}
function spriteBB(s) {
  if (s.bb) return s.bb;
  let bb = { x0: 0.15, y0: 0.1, x1: 0.85, y1: 0.95 };
  try {
    const f = s.frames[0], d = f.getContext('2d').getImageData(0, 0, f.width, f.height).data; let x0 = f.width, y0 = f.height, x1 = -1, y1 = -1;
    for (let y = 0; y < f.height; y++) for (let x = 0; x < f.width; x++) if (d[(y * f.width + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 >= 0) bb = { x0: x0 / f.width, y0: y0 / f.height, x1: (x1 + 1) / f.width, y1: (y1 + 1) / f.height };
  } catch (e) {}
  return s.bb = bb;
}
function monFit(side, p, s, per) {
  if (!$('sBattle').classList.contains('on')) return 1;
  const w = s.size * per, bb = spriteBB(s), ax = p.x, ay = p.y + 2;   // 발밑(그림 아래 가운데)을 기준으로
  const l = -w / 2 + (side === 0 ? 1 - bb.x1 : bb.x0) * w, r = -w / 2 + (side === 0 ? 1 - bb.x0 : bb.x1) * w, t = -w + bb.y0 * w, b = -w + bb.y1 * w;   // 내 쪽은 좌우가 뒤집혀요
  let f = 1;
  for (const o of stageObstacles()) {
    const ox0 = o.x0 - ax, ox1 = o.x1 - ax, oy0 = o.y0 - ay, oy1 = o.y1 - ay;
    if (!(l < ox1 && r > ox0 && t < oy1 && b > oy0)) continue;   // 안 겹치면 그대로
    let best = 0;                                                 // 이 칸에서 벗어나는 가장 덜 줄인 배율
    if (ox0 > 0 && r > 0) best = Math.max(best, ox0 / r);
    if (ox1 < 0 && l < 0) best = Math.max(best, ox1 / l);
    if (oy1 < 0 && t < 0) best = Math.max(best, oy1 / t);
    f = Math.min(f, best);
  }
  return f >= 1 ? 1 : Math.max(0.6, f * 0.97);
}
function monShiny(side, formId) { const m = run && (side ? E.enemyMon(run) : E.playerMon(run)); return m && m.formId === formId ? E.shinyLv(m) : 0; }
// 동작(공격·기술·맞기·쓰러짐·승리)을 그 자리 캐릭터에 걸기. 리그가 없는 그림이면 false (예전처럼 통째로 움직임)
function playMotion(side, name, mana) {
  const formId = side ? scene.enemy : scene.player, m = run && (side ? E.enemyMon(run) : E.playerMon(run));
  const R = formId && rigFor(formId, m && m.formId === formId ? m.shiny : 0), M = R && rigMotion(R, name, mana);
  if (!M) return false;
  scene.motion = scene.motion || {};
  scene.motion[side] = { name, mana, form: formId, t0: now(), ms: M.ms, n: M.frames.length };
  if (window.__dot) { const k = formId + ':' + name; window.__dot.motionSeen[k] = (window.__dot.motionSeen[k] || 0) + 1; }   // 자동 테스트: 실제 전투에서 나온 동작 세기
  return true;
}
// 싸울 캐릭터가 나오면 쉬는 틈에 대기·공격·맞기 프레임을 미리 만들어 둠 (처음 때릴 때 멈칫 없게)
function warmMotion(formId, shiny) {
  const R = rigFor(formId, shiny); if (!R) return;
  const jobs = [];
  for (let i = 0; i < IDLE_LEN; i++) jobs.push(() => rigIdle(R, i));
  const f = FORMS[formId], own = f && (f.types || []).filter(t => t !== 'normal')[0];
  for (const n of ['attack', 'hit', 'cast', 'faint']) jobs.push(() => rigMotion(R, n, n === 'attack' || n === 'cast' ? own || 'normal' : undefined));
  warm(jobs);
}
function drawMon(c, formId, side, t, L) {
  const p = L[side], s = sprite(formId, monShiny(side, formId)), R = rigFor(formId, monShiny(side, formId));
  let mo = R && scene.motion && scene.motion[side];
  if (mo && (mo.form !== formId || (t - mo.t0) / (mo.ms / speed) >= mo.n)) { if (mo.name === 'faint' && mo.form === formId) return; scene.motion[side] = null; mo = null; }
  const ENTER = { appear: 1, shrink: 1, enter: 1, drop: 1 };
  if (mo && scene.anims.some(a => a.side === side && ENTER[a.type])) mo = null;
  let ox = 0, oy = R ? 0 : Math.round(Math.sin(t / 320 + side * 2) * 1), alpha = 1, white = false, scl = 1, wa = 0;   // 리그가 있으면 숨쉬기가 따로 있어서 통째로 들썩이지 않음 · wa: 하얀 빛 덮기(0~1)
  for (const a of scene.anims) {
    if (a.side !== side) continue;
    if (mo && !ENTER[a.type]) continue;      // 동작 중에는 통째 이동 대신 동작 프레임
    const k = Math.min(1, (t - a.t0) / a.dur);
    if (k < 0) { if (a.type === 'enter' || a.type === 'drop') return; continue; }   // 등장 전에는 안 보여요 (큐브가 날아오는 중)
    if (a.type === 'enter') { const b = k - 1; scl = 0.2 + 0.8 * (1 + 2.4 * b * b * b + 1.4 * b * b); wa = Math.max(wa, k < 0.3 ? 1 : 1 - (k - 0.3) / 0.45); }   // 살짝 넘치게 커졌다 자리 잡기
    if (a.type === 'drop') { const e = Math.min(1, k / 0.55); oy -= Math.round((1 - e * e) * 110); if (k > 0.55) oy += Math.round(Math.sin((k - 0.55) / 0.45 * Math.PI) * 3); wa = Math.max(wa, k < 0.55 ? 0.35 : 0.35 * (1 - (k - 0.55) / 0.3)); }
    if (a.type === 'lunge') { const d = side === 0 ? 1 : -1; ox += Math.round(d * (k < 0.25 ? -4 * (k / 0.25) : k < 0.5 ? -4 + 20 * ((k - 0.25) / 0.25) : 16 * (1 - (k - 0.5) / 0.5) ** 2)); }
    if (a.type === 'knock') ox += Math.round((side === 1 ? 1 : -1) * 8 * (1 - k) ** 2);
    if (a.type === 'flash') white = true;
    if (a.type === 'shake') { ox += Math.round(Math.sin(k * 30) * 3 * (1 - k)); white = k < 0.5 && Math.floor(k * 8) % 2 === 0; }
    if (a.type === 'faint') { oy += Math.round(k * 26); alpha = 1 - k; }
    if (a.type === 'appear') { scl = 0.3 + 0.7 * k; wa = Math.max(wa, 1 - k / 0.75); }
    if (a.type === 'shrink') { scl = 1 - k; white = true; }
  }
  if (alpha <= 0 || scl <= 0) return;
  const bossNow = side === 1 && run && E.enemyMon(run) && E.enemyMon(run).boss;
  const big = bossNow ? (formId === 'boss' ? 3 : 2.5) : p.s;
  const K = stageDim.K;
  const per = s.size > SP ? ART_SCALE[side] * (96 / s.size) * (bossNow ? 1.2 : 1) : big;     // 그림 한 칸이 화면 몇 칸인지 (96칸 기준, 더 큰 그림은 같은 크기로 맞춤)
  const ap = Math.max(1, Math.round(K * per * scl * monFit(side, p, s, per)));   // 그림 한 칸 = 실제 픽셀 ap개 (글자 칸에 가리면 줄여요)
  const wd = s.size * ap, w = wd / K;
  const art = FORMS[formId].art || FORMS[formId].img || formId === 'boss';
  const frame = R ? rigIdle(R, Math.floor((t + side * 1700) / IDLE_MS) % IDLE_LEN) : s.frames[art ? Math.floor(t / 400) % 2 : ((t + side * 900) % 3400 < 150 ? 1 : 0)];
  const mf = mo && rigMotion(R, mo.name, mo.mana).frames[Math.min(mo.n - 1, Math.floor((t - mo.t0) / (mo.ms / speed)))];
  const x = p.x - w / 2 + ox, y = p.y - w + 2 + oy;
  const m = c.getTransform();
  c.save(); c.globalAlpha = alpha;
  c.setTransform(1, 0, 0, 1, m.e, m.f);
  const X = Math.round(x * K), Y = Math.round(y * K);
  if (side === 0) { c.translate(X + wd, Y); c.scale(-1, 1); } else c.translate(X, Y);
  if (mf && !white) c.drawImage(mf, (mf.ox - MOT.OX) * ap, (mf.oy - MOT.OY) * ap, mf.width * ap, mf.height * ap);    // 동작 무대는 원본 그림보다 넓음 (돌진·점프·쓰러짐 자리). 프레임은 그림 있는 부분만 잘라 둠
  else c.drawImage(white ? s.white : frame, 0, 0, wd, wd);
  if (wa > 0 && !white) { c.globalAlpha = alpha * Math.min(1, wa); c.drawImage(s.white, 0, 0, wd, wd); }   // 하얀 빛에서 색이 서서히 돌아와요
  c.restore();
  scene.monBox = scene.monBox || {}; scene.monBox[side] = { x: x + w / 2, y: y + w * 0.45, w };
}
// 색이 다른 형태가 나오면 잠깐 반짝임
function shinyFx(side) { scene.shinyFx = { side, t0: now(), dur: 1400 }; SFX.play('level'); }
function drawShinySparkle(c, t, L) {
  const f = scene.shinyFx; if (!f) return;
  const k = (t - f.t0) / f.dur; if (k >= 1) { scene.shinyFx = null; return; }
  const b = (scene.monBox && scene.monBox[f.side]) || { x: L[f.side].x, y: L[f.side].y - 30, w: 60 };
  const lv = monShiny(f.side, f.side ? scene.enemy : scene.player), pal = lv >= 2 ? ['#fff6b0', '#ffffff'] : ['#7ff0ff', '#d8fcff'];
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2 + k * 3, r = b.w * (0.3 + 0.25 * Math.sin(k * 6 + i));
    const x = Math.round(b.x + Math.cos(a) * r), y = Math.round(b.y + Math.sin(a) * r * 0.8), on = Math.floor(t / 90 + i) % 3;
    if (!on) continue;
    c.fillStyle = pal[i % 2];
    c.fillRect(x - 1, y, 3, 1); c.fillRect(x, y - 1, 1, 3);
    if (on === 2) { c.fillRect(x - 2, y, 1, 1); c.fillRect(x + 2, y, 1, 1); c.fillRect(x, y - 2, 1, 1); c.fillRect(x, y + 2, 1, 1); }
  }
}
// 이로치는 싸우는 동안 몸 둘레에서 반짝이가 계속 났다 사라져요 (반짝이 이로치 4개·물빛 · 색 이로치는 5개·금색·분홍)
const twk = n => { n = Math.imul(n ^ 0x2c1b3c6d, 0x297a2d39); n ^= n >>> 15; return (n >>> 0) / 4294967296; };
function drawShinyAura(c, t) {
  if (!run || !cfg.fx) return;
  for (const side of [0, 1]) {
    const id = side ? scene.enemy : scene.player, on = side ? scene.ev : scene.pv, lv = monShiny(side, id), b = scene.monBox && scene.monBox[side];
    if (!id || !on || !lv || !b) continue;
    const n = lv >= 2 ? 5 : 4, cols = lv >= 2 ? ['#fff6b0', '#ffffff', '#ffc8ee', '#b8f0ff', '#fff6b0'] : ['#7ff0ff', '#d8fcff', '#4fd8f0', '#aef6ff'];   // 반짝이 이로치는 물빛 (배경 반짝임과 헷갈리지 않게)
    for (let i = 0; i < n; i++) {
      const per = 1500 + i * 260, tt = t + i * 977 + side * 431, cyc = Math.floor(tt / per), ph = (tt % per) / per;
      if (ph > 0.5) continue;
      const k = ph / 0.5, sz = k < 0.5 ? k * 2 : (1 - k) * 2, seed = cyc * 31 + i * 7 + side * 101;
      const x = Math.round(b.x + (twk(seed) - 0.5) * b.w * 0.9), y = Math.round(b.y + (twk(seed + 3) - 0.62) * b.w * 0.95), arm = Math.round(sz * (lv >= 2 ? 3 : 2));
      c.fillStyle = cols[i % cols.length];
      c.fillRect(x, y, 1, 1);
      if (arm > 0) { c.fillRect(x - arm, y, arm * 2 + 1, 1); c.fillRect(x, y - arm, 1, arm * 2 + 1); }
      if (arm > 1) { c.globalAlpha = 0.6; c.fillRect(x - 1, y - 1, 1, 1); c.fillRect(x + 1, y - 1, 1, 1); c.fillRect(x - 1, y + 1, 1, 1); c.fillRect(x + 1, y + 1, 1, 1); c.globalAlpha = 1; }
    }
  }
}
function flashFill(c, col) { c.fillStyle = col; c.fillRect(0, 0, c.canvas.width, c.canvas.height); }
function drawScene(t) {
  const { W, H, K } = stageDim, c = cx, L = L_();
  c.setTransform(K, 0, 0, K, 0, 0);
  c.imageSmoothingEnabled = false;
  let sx = 0, sy = 0;
  if (scene.shake) { const k = (t - scene.shake.t0) / scene.shake.dur; if (k < 1) { const m = scene.shake.mag * (1 - k); sx = Math.round((Math.random() - 0.5) * 2 * m + scene.shake.dir * m * (1 - k)); sy = Math.round((Math.random() - 0.5) * m); } else scene.shake = null; }
  c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
  c.save(); c.translate(sx, sy);
  const bg = getScene(scene.biome, W, H);
  c.drawImage(bg.c, 0, 0); sceneAnim(c, scene.biome, W, H, t, bg.anim);
  drawFx(c, t, 'under');
  if (scene.special) drawSpecial(c, t, L);
  if (scene.enemy && scene.ev) drawMon(c, scene.enemy, 1, t, L);
  if (scene.player && scene.pv) drawMon(c, scene.player, 0, t, L);
  drawShinySparkle(c, t, L); drawShinyAura(c, t);
  drawSummons(c, t);
  c.drawImage(bg.fg, 0, 0);
  drawFieldAmbient(c, t);
  drawFx(c, t, 'over');
  if (scene.toss) {   // 등장: 내 쪽으로 큐브가 날아와 터져요
    const q = scene.toss, k = (t - q.t0) / q.dur;
    if (k >= 1) scene.toss = null;
    else if (k >= 0 && q.img && q.img.complete) {
      const x = q.from.x + (q.to.x - q.from.x) * k, y = q.from.y + (q.to.y - q.from.y) * k - Math.sin(k * Math.PI) * 46, sz = k > 0.8 ? 16 : 14;
      c.drawImage(q.img, Math.round(x - sz / 2), Math.round(y - sz / 2), sz, sz);
    }
  }
  if (scene.cube) {
    const cb = scene.cube, k = Math.min(1, (t - cb.t0) / cb.dur), tg = target(1);
    let x = L[0].x + 10 + (tg.x - L[0].x - 10) * k, y = L[0].y - 50 + (tg.y + 8 - L[0].y + 50) * k - Math.sin(k * Math.PI) * 40;
    if (k >= 1 && cb.shake) x += Math.round(Math.sin((t - cb.t0) / 55)) * (Math.floor((t - cb.t0) / 420) % 2 ? 0 : 2);
    const img = cb.img; c.drawImage(img, Math.round(x) - 7, Math.round(y) - 7, 14, 14);
  }
  c.restore();
  scene.floats = scene.floats.filter(f => t - f.t0 < f.dur);
  for (const f of scene.floats) {
    const k = (t - f.t0) / f.dur; if (k < 0 || (k > 0.75 && Math.floor(t / 60) % 2)) continue;
    const sc = f.sc || 2, ps = f.pop && sc < 3 && k < 0.09 ? sc + 1 : sc, w = textWidth35(f.text, ps);
    const rise = f.pop ? (1 - (1 - Math.min(1, k * 2.5)) ** 3) * 16 : Math.min(1, k * 3) * 10;
    drawText35(c, f.text, Math.round(f.x + (f.vx || 0) * k - w / 2), Math.round(f.y - rise - (ps - sc) * 3), ps, f.color);
  }
  drawDanger(c, t);
  if (scene.warn) {
    const k = (t - scene.warn.t0) / scene.warn.dur;
    if (k < 1) {
      for (let x = -8; x < W + 8; x++) for (const yb of [0, H - 8]) { const ph = Math.floor((x + Math.floor(t / 40) + (yb ? 0 : 8)) / 4) % 2; c.fillStyle = ph ? '#f2c230' : '#1b1726'; c.fillRect(x, yb, 1, 8); }
      if (Math.floor(t / 180) % 2 === 0) { const w = textWidth35('WARNING', 3); drawText35(c, 'WARNING', Math.round(W / 2 - w / 2), Math.round(H * 0.6), 3, '#e0544c'); }
    } else scene.warn = null;
  }
  if (scene.flash) { const k = (t - scene.flash.t0) / scene.flash.dur; if (k < 1) { c.globalAlpha = 1 - k; flashFill(c, scene.flash.col); c.globalAlpha = 1; } else scene.flash = null; }
  if (scene.wipe) {
    const k = (t - scene.wipe.t0) / scene.wipe.dur;
    if (k < 1) { c.fillStyle = '#1b1726'; for (let y = 0, i = 0; y < H; y += 6, i++) { const w = Math.round(W * (1 - clamp(k * 1.4 - (i % 5) * 0.08, 0, 1))); c.fillRect(i % 2 ? W - w : 0, y, w, 6); } }
    else scene.wipe = null;
  }
  scene.anims = scene.anims.filter(a => t - a.t0 < a.dur + 30 || a.type === 'shrink');
}
// 그리기 횟수: 연출이 없을 땐 초당 30번, 연출·날씨가 있을 땐 60번까지만 (120Hz 폰에서 최대 4배 덜 그림. 캐릭터 대기 움직임은 100ms 단위라 충분)
const FAST_BG = { ruins: 1, pass: 1, ashtown: 1 }, lastDraw = {};
function due(key, t, full) {
  const gap = full ? 15.5 : 31;
  if (lastDraw[key] != null && t - lastDraw[key] < gap && t >= lastDraw[key]) return false;
  lastDraw[key] = t; return true;
}
function battleBusy() {
  return scene.anims.length || scene.fx.length || scene.floats.length || scene.shake || scene.flash || scene.wipe || scene.warn || scene.cube || scene.toss || scene.shinyFx ||
    (scene.motion && (scene.motion[0] || scene.motion[1])) || (run && (run.field || run.warp)) || FAST_BG[BIOMES[scene.biome].art];
}
function loop(t) {
  const evoOn = $('evo').classList.contains('on');   // 진화 연출은 화면 전체를 덮어서 뒤의 전투는 안 그려요
  if ($('sTitle').classList.contains('on') && due('title', t, false)) drawTitle(t);
  if ($('sBattle').classList.contains('on') && !evoOn && due('battle', t, battleBusy())) drawScene(now());   // 전투는 타격 정지 시계로
  if (evoOn && due('evo', t, true)) drawEvoBg(t);
  if ($('sGacha').classList.contains('on') && due('gacha', t, !!gAnim)) drawGacha(t);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
// 쉬는 틈에 조금씩(한 번에 12ms 이하) 미리 만들기: 캐릭터 목록 그림·아이콘
const idleRun = window.requestIdleCallback ? f => requestIdleCallback(f) : f => setTimeout(f, 120);
function warm(jobs) {
  const step = () => { const t0 = performance.now(); while (jobs.length && performance.now() - t0 < 12) jobs.shift()(); if (jobs.length) idleRun(step); };
  idleRun(step);
}
function warmStart() {
  const jobs = [];
  for (const L of LINES) for (const f of (L && L.forms) || []) { jobs.push(() => spriteURL(f.id)); jobs.push(() => spriteURL(f.id, true)); }
  for (const t of Object.keys(TYPES)) jobs.push(() => typeIconURL(t));
  for (const k of Object.keys(ITEMS)) jobs.push(() => iconURL(k));
  warm(jobs);
}
setTimeout(warmStart, 400);

// ---------- 전투 UI ----------
const disp = { 0: 0, 1: 0 }, hpRaf = {};
const hpCls = r => r > 0.5 ? '' : r > 0.2 ? 'mid' : 'low';
function heldIcons(m) { return Object.entries(m.held).map(([k, n]) => `<img class="ico" alt="${esc(ITEMS[k].name)}" title="${esc(ITEMS[k].name)}" src="${iconURL(k)}">${n > 1 ? '×' + n : ''}`).join(' '); }
const statusChip = m => m.status ? `<span class="stc" style="background:${STATUS[m.status].color}">${STATUS[m.status].name}</span>` : '';
const lum = h => { const [r, g, b] = hex(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
// 카드 아래 효과 칩: 능력 단계(공+2) + 걸린 효과(출혈3)
function fxChips(side) {
  if (!run || !run.stages) return '';
  const st = run.stages[side] || {}, out = [];
  for (const k of ['atk', 'def', 'spd']) { const v = st[k] || 0; if (v) out.push(`<span class="ec ${v > 0 ? 'up' : 'dn'}">${{ atk: TS('공'), def: TS('방'), spd: TS('속') }[k]}${v > 0 ? '+' : ''}${v}</span>`); }
  for (const e of E.effectsOf(run, side)) { const X = EFFECTS[e.key]; if (!X || !X.name) continue; out.push(`<span class="ec" style="background:${X.color};color:${lum(X.color) > 0.62 ? '#1b1726' : '#fff'}">${esc(X.name)}${e.n ? e.n : ''}</span>`); }
  if (!out.length) return '';
  const max = 6;
  return `<div class="fxr">${out.slice(0, max).join('')}${out.length > max ? `<span class="ec more">+${out.length - max}</span>` : ''}</div>`;
}
// 장판 칩 (화면 오른쪽 위, 주사위 칩 아래)
function renderField() {
  const el = $('fChip'); if (!el) return;
  const parts = [];
  if (run && run.field) { const F = FIELDS[run.field.id]; parts.push(`<span style="background:${F.color}"></span>${esc(F.name)} ${run.field.map ? TS('지역') : run.field.turns}`); }
  const str = run && E.mapGim(run) === 'strings';
  if (run && run.warp) parts.push(`<span style="background:${WARP.color}"></span>${str ? TS('줄 풀림') : esc(WARP.name)} ${run.warp}`);
  else if (str && run.enemy && run.enemy.length) parts.push(TL`<span style="background:${WARP.color}"></span>꼭두각시 줄 지역`);
  const g = run && run.enemy && run.enemy.length ? E.mapGim(run) : null, t = run ? run.turn || 0 : 0;
  if (g === 'tide') { const n = E.BAL.gim.tide[0], hi = E.tideHigh(run, t + 1); parts.push(`<span style="background:${hi ? '#3d8fe0' : '#8a9aa8'}"></span>${hi ? TS('밀물') : TS('썰물')} ${n - t % n}`); }
  if (g === 'bell') { const n = E.BAL.gim.bell; parts.push(TL`<span style="background:#c9a86a"></span>종까지 ${n - t % n}`); }
  if (run && E.tired(run)) parts.push(TL`<span style="background:#8a3a4a"></span>긴 싸움`);
  else if (run && run.enemy && run.enemy.length && !run.battleOver && t >= E.BAL.tired.turn - 5) parts.push(TL`<span style="background:#8a6a7a"></span>지치기까지 ${E.BAL.tired.turn - t}`);
  el.innerHTML = parts.join('<i></i>'); el.style.display = parts.length ? 'flex' : 'none';
}
function renderCard(side) {
  const m = side === 0 ? E.playerMon(run) : E.enemyMon(run), f = E.formOf(m), mx = E.maxHp(m);
  disp[side] = m.hp;
  const r = Math.max(0, m.hp) / mx;
  let tag = '';
  if (side === 1) {
    if (m.boss) tag = `<span class="boss">BOSS${run.enemy.length > 1 ? ` ${run.ei + 1}/${run.enemy.length}` : ''}</span>`;
    else if (run.kind === 'trainer') tag = `<span style="font-size:11px">${run.ei + 1}/${run.enemy.length}</span>`;
    else if (run.group) tag = TL`<span class="grp">무리 ${run.ei + 1}/${run.enemy.length}</span>`;
    else if (f.line >= 0 && meta.caught.includes(f.id)) tag = TL`<img class="ico" style="width:14px;height:14px" alt="잡은 적 있음" src="${iconURL('cube')}">`;
  }
  $(side ? 'eCard' : 'pCard').innerHTML = `<div class="nm"><span>${shyMark(m.shiny)}${esc(f.name)}${m.awake && m.awake3 ? TS('<b class="awk2" title="세 번째 패시브까지 깨어 있음">★★★</b>') : m.awake ? TS('<b class="awk2" title="두 번째 패시브까지 깨어 있음">★★</b>') : ''}${statusChip(m)}</span><span>Lv${m.level}</span></div>
    <div class="tp"><span>${E.typesOf(m).map(chip).join('')}${side ? tag : ''}</span><span class="hpn">${Math.max(0, m.hp)}/${mx}</span></div>
    ${side && m.boss ? bossBar(m, r) : `<div class="hp"><b>HP</b><div class="bar"><s style="width:${r * 100}%"></s><i class="${hpCls(r)}" style="width:${r * 100}%"></i></div></div>`}
    ${fxChips(side)}
    ${side === 0 ? `<div class="xp"><i style="width:${Math.min(100, m.xp / E.BAL.xpNeed(m.level) * 100)}%"></i></div>` : ''}`;
  renderField();
}
// 보스 체력바: 굵은 바 + 50% 눈금 + 남은 %, 눈금 아래로 깎으면 '잡을 수 있어요' (최종보스는 눈금 없음)
function bossBar(m, r) {
  const can = E.formOf(m).line >= 0 && run.kind !== 'final', at = E.BAL.bossCatchAt;
  return `<div class="hp bhp"><b>HP</b><div class="bar"><s style="width:${r * 100}%"></s><i class="${hpCls(r)}" style="width:${r * 100}%"></i>${segTicks(m)}${can ? `<u style="left:${at * 100}%"></u>` : ''}</div></div>
    ${can ? `<div class="bnote${r > 0 && r <= at ? ' on' : ''}">${bossNote(r > 0 && r <= at)}</div>` : ''}`;
}
// 보스 구간 선 (2/3·1/3). 이미 깨진 구간 선은 흐리게
const segTicks = m => { const n = E.BAL.bossSeg.n; let h = ''; for (let k = 1; k < n; k++) h += `<em class="seg${(m.seg || 0) >= n - k ? ' gone' : ''}" style="left:${k / n * 100}%"></em>`; return h; };
const bossNote = on => on ? TL`<img class="ico" alt="" src="${iconURL('cube')}">지금 볼로 잡을 수 있어요!` : TL`▲ ${Math.round(E.BAL.bossCatchAt * 100)}% 아래로 깎으면 잡을 수 있어요`;
function setHpView(side, v, mx) {
  disp[side] = v;
  const card = $(side ? 'eCard' : 'pCard'), i = card.querySelector('.bar i'), r = Math.max(0, v) / mx;
  i.style.width = (Math.ceil(r * 40) / 40 * 100) + '%'; i.className = hpCls(r);
  const n = card.querySelector('.hpn'); if (n) n.textContent = `${Math.max(0, v)}/${mx}`;
  const pp = card.querySelector('.hpp'); if (pp) pp.textContent = Math.ceil(r * 100) + '%';
  const bn = card.querySelector('.bnote'); if (bn) { const on = r > 0 && r <= E.BAL.bossCatchAt; if (on !== bn.classList.contains('on')) { bn.classList.toggle('on', on); bn.innerHTML = bossNote(on); } }
}
function tweenHp(side, to) {
  return new Promise(res => {
    const m = side === 0 ? E.playerMon(run) : E.enemyMon(run), mx = E.maxHp(m), from = disp[side];
    const dur = clamp(Math.abs(to - from) / mx * 900, 220, 750) / speed, t0 = performance.now();
    const gh = $(side ? 'eCard' : 'pCard').querySelector('.bar s');
    if (gh) { gh.style.transition = to < from ? '' : 'none'; gh.style.width = (Math.max(0, to) / mx * 100) + '%'; }
    cancelAnimationFrame(hpRaf[side]);
    const st = t => { const k = Math.min(1, (t - t0) / dur); setHpView(side, Math.round(from + (to - from) * k), mx); if (k < 1) hpRaf[side] = requestAnimationFrame(st); else res(); };
    hpRaf[side] = requestAnimationFrame(st);
  });
}
function renderHud() {
  if (run && run.pvp && typeof PVP !== 'undefined' && PVP.on) return PVP.refresh();
  $('hWave').textContent = run.wave; $('hMax').textContent = run.mode === 'classic' ? '/200' : run.mode === 'ranked' ? '/' + E.BAL.ranked.maxWave : '/∞'; $('hBiome').textContent = E.curBiome(run).name;
  $('hMoney').textContent = run.money; $('hCube').textContent = run.bag.cube + run.bag.gcube + run.bag.mcube;
  const lk = E.luckOf(run), le = $('hLuck');   // 행운력 (파티 이로치)
  if (le) { le.hidden = !lk; le.innerHTML = `✦<b>${lk}</b>`; le.title = TL`행운력 ${lk}: 좋은 보상이 나올 확률이 올라가요`; }
  const st = Math.floor((run.wave - 1) / 10) * 10 + 1;
  if (typeof renderDiceChip === 'function') renderDiceChip();
  $('pips').innerHTML = Array.from({ length: 10 }, (_, i) => { const w = st + i; return `<i class="${w < run.wave ? 'd' : w === run.wave ? 'c' : run.mode === 'classic' && w === E.BAL.rush.wave ? 'g' : w % 10 === 0 ? 'b' : w % 10 === 5 ? 't' : ''}"></i>`; }).join('');
}
$('icCoin').src = iconURL('coin'); $('icCube').src = iconURL('cube'); $('icTicket').src = iconURL('ticket10');
// 기술 버튼 아래 작은 글
function moveSub(mv) {
  if (mv.cat === 'atk') return TL`위력 ${typeof mv.pow === 'number' ? mv.pow : mv.pow === 'fix' ? TS('고정') : TS('변동')} · 명중 ${mv.acc === true ? TS('필중') : mv.acc}`;
  return typeof mv.acc === 'number' ? TL`변화 · 명중 ${mv.acc}` : TS('변화');
}
function moveBtn(id, i, p, e) {
  const mv = MOVES[id], why = E.moveBlock(run, 0, p, id), G = MOVE_GRADES[mv.grade];
  let ef = '';
  if (mv.cat === 'atk' && !why && e) { const m = E.effMult(run, mv.type, E.typesOf(e)); ef = m > 1 ? TS('<span class="ef" style="background:#2c8a4e">유리</span>') : m < 1 ? TS('<span class="ef" style="background:#8a7f9a">불리</span>') : ''; }
  return `<button class="pb mv nt" data-i="${i}" style="--tc:${TYPES[mv.type].color}" ${why ? 'disabled' : ''}><i class="gd" style="background:${G.color}"></i><span class="ti" style="background:${TYPES[mv.type].color}"><img alt="" src="${typeIconURL(mv.type)}"></span><span class="t">${esc(mv.name)}<small>${why ? `<b class="why">${esc(why)}</b>` : moveSub(mv)}</small></span>${ef}</button>`;
}
function renderMoves() {
  const p = E.playerMon(run), e = E.enemyMon(run), forced = E.forcedMove(run, 0);
  if (forced) {
    const mv = MOVES[forced], label = forced === '_rest' ? TS('숨 고르기') : forced === '_cower' ? TS('떨기') : forced === 'struggle' ? TS('몸부림') : TL`${mv.name} (계속)`;
    const note = forced === '_rest' ? TS('큰 기술을 쓴 뒤라 쉬어야 해요') : forced === 'struggle' || forced === '_cower' ? TS('쓸 수 있는 기술이 없어요') : TS('이번 턴은 이 기술을 이어서 써요');
    $('moves').innerHTML = `<button class="pb mv nt wide" data-i="0" style="--tc:${TYPES[mv.type].color}"><span class="ti" style="background:${TYPES[mv.type].color}"><img alt="" src="${typeIconURL(mv.type)}"></span><span class="t">${esc(label)}<small>${note}</small></span></button>`;
  } else {
    const ms = E.movesOf(p), slots = ms.length > 4 ? ms : (ms.length <= 2 ? [0, 1] : [0, 1, 2, 3]).map(i => ms[i]);   // 기술이 둘 이하면 한 줄만 (전투 화면을 넓게)
    $('moves').innerHTML = slots.map((id, i) => id ? moveBtn(id, i, p, e) : TL`<div class="mv nt mvE">빈 기술 칸</div>`).join('');
  }
  const wild = run.kind === 'wild';
  $('bBag').disabled = !!E.ballBlock(run) || run.fx === 'noball'; $('bRun').disabled = !wild;
  renderField();   // 밀물·종 같은 턴 표시
}
function setEnabled(on) {
  document.querySelectorAll('#moves .pb, .acts .pb').forEach(b => { if (b.id !== 'bSpeed') b.disabled = !on; });
  if (on) renderMoves();
  setTurn(on && run && !run.battleOver && !run.over ? 0 : null);
}
// 차례 표시: 지금 고르거나 움직이는 쪽 정보 칸에 테두리 + 작은 꼬리표 (내 차례 금색 · 상대 차례 빨강)
function setTurn(side) {
  for (const [id, sd] of [['pCard', 0], ['eCard', 1]]) {
    const el = $(id); if (!el) continue;
    if (side === sd) el.dataset.turn = sd ? TS('상대 차례') : TS('내 차례'); else delete el.dataset.turn;
  }
}

// ---------- 대사창 (타자기) ----------
let typing = null;
function say(text) {
  return new Promise(res => {
    const el = $('logText'); $('dlg').classList.remove('idle');
    if (typing) typing.finish();
    const ch = [...text];
    if (speed >= 3 || !text || cfg.text === 'instant') { el.textContent = text; res(); return; }
    let i = 0; el.textContent = '';
    const id = setInterval(() => { i++; el.textContent = ch.slice(0, i).join(''); if (i % 2 === 0) SFX.play('text'); if (i >= ch.length) done(); }, 22 / speed / (cfg.text === 'fast' ? 2.5 : 1));
    const done = () => { clearInterval(id); el.textContent = text; typing = null; res(); };
    typing = { finish: done };
  });
}
function prompt_() { say(run.turn === 0 ? TL`${josa(E.formOf(E.playerMon(run)).name, '은', '는')} 무엇을 할까? (첫 턴 교체 공짜)` : TL`${josa(E.formOf(E.playerMon(run)).name, '은', '는')} 무엇을 할까?`).then(() => $('dlg').classList.add('idle')); }
$('dlg').onclick = () => typing && typing.finish();

// ---------- 기술·효과 정보 ----------
const dotColor = k => (STATUS[k] || EFFECTS[k] || { color: '#ffffff' }).color;
function moveCard(id, m, side) {
  const mv = MOVES[id], G = MOVE_GRADES[mv.grade];
  const pw = mv.cat === 'atk' ? TL`위력 ${typeof mv.pow === 'number' ? mv.pow : mv.pow === 'fix' ? TS('고정') : TS('변동')}` : TS('변화');
  const info = [pw, mv.acc === true ? TS('반드시 맞음') : typeof mv.acc === 'number' ? TL`명중 ${mv.acc}` : '', mv.pri ? (mv.pri > 0 ? TL`선공 +${mv.pri}` : TS('항상 마지막')) : '', mv.cool ? TL`쿨타임 ${mv.cool}` : '', mv.once ? TS('한 전투 1번') : ''].filter(Boolean).join(' · ');
  const why = m ? E.moveBlock(run, side, m, id) : '';
  return `<div class="mvc"><div class="mvh">${chip(mv.type)}<b>${esc(mv.name)}</b><span class="gt" style="background:${G.color}">${G.name}${mv.grade === 'legend' ? '' : ' Lv' + G.lv}</span></div><div class="mvs">${info}${why ? ` · <b class="why">${esc(why)}</b>` : ''}</div><div class="mvd">${esc(mv.desc)}</div></div>`;
}
function effList(side) {
  const m = side === 0 ? E.playerMon(run) : E.enemyMon(run), rows = [];
  if (m.status) rows.push([m.status, STATUS[m.status].name, EFFECTS[m.status].desc]);
  for (const e of E.effectsOf(run, side)) { const X = EFFECTS[e.key]; if (X && X.name) rows.push([e.key, X.name + (e.n ? ' ' + e.n : ''), X.desc]); }
  const st = run.stages[side] || {}, sv = ['atk', 'def', 'spd'].filter(k => st[k]).map(k => `${{ atk: TS('공격'), def: TS('방어'), spd: TS('속도') }[k]} ${st[k] > 0 ? '+' : ''}${st[k]}`);
  const net = ['atk', 'def', 'spd'].reduce((a, k) => a + (st[k] || 0), 0);
  return (sv.length ? TL`<div class="efr"><span class="ec ${net >= 0 ? 'up' : 'dn'}">능력</span><span>${sv.join(' · ')} <small>(교체하면 원래대로)</small></span></div>` : '') +
    rows.map(([k, n, d]) => `<div class="efr"><span class="ec" style="background:${dotColor(k)};color:${lum(dotColor(k)) > 0.62 ? '#1b1726' : '#fff'}">${esc(n)}</span><span>${esc(d)}</span></div>`).join('');
}
function openInfo() {
  if (!run || !E.enemyMon(run)) return;
  const p = E.playerMon(run), e = E.enemyMon(run);
  const used = Object.keys((e.bp && e.bp.used) || {}).filter(id => MOVES[id] && !MOVES[id].hidden);
  const G = GIMMICKS[E.mapGim(run)];
  const fld = (run.field ? `<div class="efr"><span class="ec" style="background:${FIELDS[run.field.id].color};color:#fff">${esc(FIELDS[run.field.id].name)} ${run.field.map ? TS('지역 효과') : TL`${run.field.turns}턴`}</span><span>${esc(FIELDS[run.field.id].desc)}</span></div>` : '') +
    (run.warp ? TL`<div class="efr"><span class="ec" style="background:${WARP.color};color:#fff">${esc(WARP.name)} ${run.warp}턴</span><span>${esc(WARP.desc)}</span></div>` : '') +
    (G ? TL`<div class="efr"><span class="ec" style="background:#f2c230;color:#1b1726">${esc(G.name)}</span><span>지역 기믹 · ${esc(G.desc)}</span></div>` : '');
  // 패시브: 첫 번째는 늘, 두 번째는 해방한 캐릭터만 (적은 BAL.foePas: 높은 층에서 두 번째, 더 높은 층 전설은 세 번째까지)
  const pasRow = (m, two) => { const T = PASSIVES[E.lineOf(m)]; if (!T || (two === 3 && !T.p3)) return ''; const on = two === 3 ? !!(m.awake && m.awake3) : two ? m.awake : true, P = two === 3 ? T.p3 : two ? T.p2 : T.p1;
    const dev = two === 3 && E.lineOf(m) === 81 && m.grow && m.grow.dev ? TL` <small>(지금까지 ${['hp', 'atk', 'def', 'spd'].map(k => `${{ hp: TS('체'), atk: TS('공'), def: TS('방'), spd: TS('속') }[k]}+${((m.grow.dev[k] || 0) / 10).toFixed(1)}`).join(' ')})</small>` : '';
    const lock = !on ? TL` <small class="dim">(잠김)</small>` : '';
    const tier = !two && P[2] && P[2] !== TS('진화해도 같아요') ? (() => { const parts = P[2].split('→').map(x => x.trim()), st = FORMS[m.formId] ? FORMS[m.formId].stage : 0;   // 진화 단계별 수치: 지금 단계 것만 (엔진 bySt 와 같은 칸)
      return parts.length > 1 ? TL` <small>(지금 ${esc(parts[Math.min(parts.length - 1, st)])})</small>` : ` <small>(${esc(P[2])}${st > 0 ? TS(' · 적용 중') : ''})</small>`; })() : '';
    return `<div class="efr"><span class="ec" style="background:${on ? '#ffd24a' : '#d8d0c0'};color:#1b1726">${two === 3 ? '3' : two ? '2' : '1'} ${esc(P[0])}</span><span>${esc(P[1])}${tier}${dev}${two && lock ? lock : ''}</span></div>`; };
  openSheet(TL`<h3>기술 · 효과</h3>
    <div class="ist">내 기술 <small>${esc(E.formOf(p).name)} Lv${p.level}</small></div>${E.movesOf(p).map(id => moveCard(id, p, 0)).join('')}
    <div class="ist">패시브 <small>${esc(E.formOf(p).name)}${p.awake && p.awake3 ? TS(' ★★★ 각성') : p.awake ? TS(' ★★ 각성') : ''} · 상대 ${esc(E.formOf(e).name)}${e.awake && e.awake3 ? ' ★★★' : e.awake ? ' ★★' : ''}</small></div>${pasRow(p, false)}${pasRow(p, true)}${pasRow(p, 3)}${pasRow(e, false)}${e.awake ? pasRow(e, true) : ''}${e.awake && e.awake3 ? pasRow(e, 3) : ''}
    ${fld ? TL`<div class="ist">장판 · 지역</div>${fld}` : ''}
    <div class="ist">${esc(E.formOf(p).name)}</div>${effList(0) || TS('<p class="dim">걸린 효과 없음</p>')}
    <div class="ist">상대 ${esc(E.formOf(e).name)} <small>Lv${e.level}</small></div>${effList(1) || TS('<p class="dim">걸린 효과 없음</p>')}
    ${used.length ? TL`<div class="ist">상대가 쓴 기술</div>${used.map(id => moveCard(id)).join('')}` : ''}
    <p class="dim">기술 등급과 배울 수 있는 레벨: ${GRADE_ORDER.map(g => `<b style="color:${MOVE_GRADES[g].color}">${MOVE_GRADES[g].name}</b> ${MOVE_GRADES[g].lv}`).join(' · ')}. 전설 기술은 전설 캐릭터만 써요.</p>
    <button class="pb dk nt" id="pClose" style="width:100%">닫기</button>`);
  $('pClose').onclick = closeSheet;
}
// 레벨 업으로 새 기술: 잊을 기술 고르기
async function askLearn(ev) {
  const m = run.party.find(x => x.uid === ev.uid); if (!m || m.moves.includes(ev.move)) return;
  const nm = ev.name || E.formOf(m).name;
  SFX.play('level');
  const slot = await new Promise(res => {
    openSheet(TL`<h3>${esc(josa(nm, '이', '가'))} 새 기술을 배우려고 해요!</h3><div class="ist">새 기술</div>${moveCard(ev.move)}
      <div class="ist">잊을 기술을 골라요 <small>기술은 4개까지</small></div>${m.moves.map((id, i) => `<button class="pb nt lm" data-l="${i}">${moveCard(id)}</button>`).join('')}
      <button class="pb dk nt" id="pClose" style="width:100%">배우지 않기</button>`, true);
    $('pClose').onclick = () => res(-1);
    $('sheet').querySelectorAll('[data-l]').forEach(b => b.onclick = () => res(+b.dataset.l));
  });
  closeSheet();
  for (const x of E.chooseLearn(run, ev.uid, ev.move, slot, nm)) { SFX.play(slot >= 0 ? 'buff' : 'back'); await say(x.text); await wait(350); }
}
// 신경 조종: 상대가 다음 턴 쓸 기술 고르기
async function pickFoeMove() {
  const e = E.enemyMon(run);
  if (!e || e.hp <= 0 || !e.bt || !e.bt.ctrl) return;   // 같은 턴에 쓰러졌으면 묻지 않아요
  const ms = E.movesOf(e).filter(id => !E.moveBlock(run, 1, e, id));
  if (ms.length < 2) return;
  const id = await new Promise(res => {
    openSheet(TL`<h3>상대가 쓸 기술을 골라요</h3><p>다음 턴 ${esc(josa(E.formOf(e).name, '은', '는'))} 고른 기술을 써요.</p>${ms.map(id => `<button class="pb nt lm" data-c="${id}">${moveCard(id)}</button>`).join('')}
      <button class="pb dk nt" id="pClose" style="width:100%">알아서 골라 줘</button>`, true);
    $('pClose').onclick = () => res(null);
    $('sheet').querySelectorAll('[data-c]').forEach(b => b.onclick = () => res(b.dataset.c));
  });
  closeSheet();
  if (id) { E.setControl(run, id); SFX.play('select'); }
}

// ---------- 이벤트 재생 ----------
// 도박 주사위 결과: 주사위가 굴러가다 멈추고 대성공(반짝) 또는 꽝
function gambleReveal(ev) {
  return new Promise(res => {
    const m = run.party.find(x => x.uid === ev.uid), f = m && E.formOf(m);
    openSheet(TL`<div class="gmb"><div class="gmbS ${ev.win ? 'win' : 'lose'}"><img class="pix d" alt="" src="${iconURL('gamble')}">${f ? `<img class="pix c" alt="" src="${spriteURL(f.id, false, m.shiny)}">` : ''}</div>
      <b class="gmbT">…</b><small class="gmbD"></small></div><button class="pb go nt" id="gmbOk" style="width:100%" disabled>확인</button>`, true);
    SFX.play('diceRoll'); setTimeout(() => SFX.play('diceRoll'), 300);
    setTimeout(() => {
      $('sheet').querySelector('.gmb').classList.add('done');
      $('sheet').querySelector('.gmbT').textContent = ev.win ? TS('★ 대성공! ★') : TS('꽝…');
      $('sheet').querySelector('.gmbD').textContent = ev.text;
      SFX.play(ev.win ? 'gLegend' : 'debuff'); buzz(ev.win ? 120 : 60);
      $('gmbOk').disabled = false;
    }, 1100);
    $('gmbOk').onclick = () => { closeSheet(); res(); };
  });
}
async function playEvents(evs) {
  let end = null; const r0 = run;
  for (const ev of evs) {
    if (!run || run !== r0) return end;   // 보는 중에 판이 바뀌거나 끝났으면(나가기·항복) 남은 연출은 버려요
    try { switch (ev.t) {
      case 'msg': await say(ev.text); await wait(420); break;
      case 'use': {
        const mv = MOVES[ev.move], tier = Math.max(1, moveTier(ev.move));
        setTurn(ev.side === 0 ? 0 : 1);
        if (ev.text && !ev.silent) await say(ev.text);
        SFX.play('move');
        if (mv.cat === 'atk') { if (!ev.silent && !playMotion(ev.side, 'attack', mv.type)) anim(ev.side, 'lunge', 320); scene.lastType = mv.type; scene.lastTier = tier; fxCast(mv.type, ev.side, tier); }
        else { playMotion(ev.side, 'cast', mv.type); fxCastStatus(mv.type, ev.side, mv.tgt === 'foe'); }
        await wait(mv.cat === 'atk' ? 350 : 280);
        break;
      }
      case 'miss': floatText(ev.side, 'MISS', '#b9b3c6'); SFX.play('miss'); await wait(250); break;
      case 'status':
        if (ev.text) await say(ev.text); renderCard(ev.side);
        if (ev.st) { SFX.play('status'); fxStatus(ev.side, ev.st); floatText(ev.side, ({ psn: 'PSN', brn: 'BRN', par: 'PAR', slp: 'SLP', rot: 'ROT', fbt: 'FBT' })[ev.st], STATUS[ev.st].color); anim(ev.side, 'shake', 300); }
        await wait(380); break;
      case 'hit': {
        if (ev.dot) { anim(ev.side, 'shake', 300); SFX.play('weak'); fxStatus(ev.side, ev.dot); floatText(ev.side, '-' + ev.dmg, dotColor(ev.dot)); await tweenHp(ev.side, ev.hp); await wait(100); break; }
        if (ev.sub) { floatText(ev.side, TS('분신!'), '#e2f8ff'); SFX.play('weak'); fxGuard(ev.side, 'sub'); renderCard(ev.side); await wait(260); break; }
        if (!ev.dmg) { floatText(ev.side, TS('막음!'), '#8fd0ff'); SFX.play('miss'); renderCard(ev.side); await wait(220); break; }
        const big = ev.eff > 1 || ev.crit, type = scene.lastType || 'normal', tier = ev.multi ? 1 : scene.lastTier || 1;
        fxHit(type, ev.side, tier, big, ev.crit);
        if (!playMotion(ev.side, 'hit')) { anim(ev.side, 'flash', 120); anim(ev.side, 'knock', 420); anim(ev.side, 'shake', 420); }
        SFX.play(ev.eff > 1 ? 'super' : ev.eff < 1 ? 'weak' : 'hit'); SFX.play(HIT_SFX[type] || 'hitNormal');
        if (tier === 3 || ev.crit) SFX.play('heavy');
        if (ev.crit) { SFX.play('crit'); flash('#ffffff', 160); }
        shake(ev.eff > 1 ? 5 : ev.crit ? 4 : tier === 3 ? 4 : 2, ev.eff > 1 || tier === 3 ? 420 : 260, ev.side === 1 ? 1 : -1);
        if (big || tier === 3) buzz(ev.side === 0 ? 50 : 25);
        if (ev.side === 0) fxAdd({ kind: 'tint', col: '#ff2a2a', a: big ? 0.2 : 0.1, dur: 280 });
        dmgNum(ev.side, ev.dmg, ev.eff, ev.crit);
        if (ev.crit) floatText(ev.side, 'CRIT!', '#ff8a5a', -18);
        if (ev.loot) lootPop(ev.side, ev.loot);
        const stop = cfg.fx ? Math.round((ev.crit ? 150 : ev.eff > 1 ? 120 : tier === 3 ? 100 : ev.multi ? 35 : 55) / Math.sqrt(speed)) : 0;
        hitStop(stop); if (stop) await new Promise(r => setTimeout(r, stop));
        await tweenHp(ev.side, ev.hp); renderCard(ev.side); await wait(ev.multi ? 60 : 120); break;
      }
      case 'buff': await say(ev.text); SFX.play('buff'); fxBuff(ev.side); floatText(ev.side, 'UP!', '#4fd6c0'); await wait(500); break;
      case 'stage':
        if (ev.text) await say(ev.text);
        if (!ev.quiet) { SFX.play(ev.up ? 'buff' : 'debuff'); if (ev.up) fxBuff(ev.side); else fxDebuff(ev.side); floatText(ev.side, ev.up ? 'UP!' : 'DOWN', ev.up ? '#4fd6c0' : '#ff8a7a'); }
        renderCard(ev.side); await wait(ev.text ? 380 : 120); break;
      case 'vol':
        if (ev.text) await say(ev.text);
        SFX.play(ev.end ? 'heal' : 'status'); fxVol(ev.side, ev.key, ev.end); if (!ev.end) anim(ev.side, 'shake', 260);
        renderCard(ev.side); await wait(360); break;
      case 'guard':
        if (ev.text) await say(ev.text);
        SFX.play(ev.end ? 'weak' : 'guard'); fxGuard(ev.side, ev.key, ev.end);
        renderCard(ev.side); await wait(360); break;
      case 'bossSeg':   // 보스 구간이 깨짐: 분노(붉게) 또는 방어막(푸르게)
        shake(5, 260); flash(ev.kind === 'rage' ? '#ff5040' : '#8fd0ff', 260); anim(ev.side, 'shake', 300);
        SFX.play(ev.kind === 'rage' ? 'status' : 'guard'); floatText(ev.side, ev.kind === 'rage' ? TS('분노!') : TS('방어막!'), ev.kind === 'rage' ? '#ff6050' : '#8fd0ff');
        if (ev.kind === 'shield') fxGuard(ev.side, 'shield');
        renderCard(ev.side); await say(ev.text); await wait(300); break;
      case 'field':
        if (ev.text) await say(ev.text);
        SFX.play(ev.end ? 'back' : 'field'); fxField(ev.id, ev.end); renderField(); await wait(420); break;
      case 'xform':
        if (ev.side === 0) { scene.player = ev.formId || E.playerMon(run).formId; renderCard(0); } else { scene.enemy = ev.formId || E.enemyMon(run).formId; renderCard(1); }
        if (ev.formId) { flash('#ffffff', 200); anim(ev.side, 'appear', 380); SFX.play('appear'); }
        if (ev.text) await say(ev.text); await wait(300); break;
      case 'money': if (ev.text) await say(ev.text); SFX.play('coin'); renderHud(); await wait(300); break;
      case 'bolt': flash('#fffbe0', 160); shake(3, 260); SFX.play('thunder'); await wait(120); break;
      case 'tide': SFX.play('field'); flash(ev.high ? '#9fd4ff' : '#cfd8e0', 140); renderField(); await say(ev.text); break;
      case 'tired': SFX.play('debuff'); flash('#3a2a3a', 200); renderField(); await say(ev.text); break;
      case 'bell': SFX.play('bell'); shake(2, 300); await say(ev.text); renderCard(0); renderCard(1); break;
      case 'learned': SFX.play('buff'); if (ev.text) await say(ev.text); await wait(350); break;
      case 'gamble': await gambleReveal(ev); break;
      case 'pas': floatText(ev.side, ev.name, '#ffd24a'); SFX.play('buff'); if (ev.text) { await say(ev.text); await wait(300); } else await wait(260); break;
      case 'awake': flash('#fff2c0', 220); SFX.play('gLegend'); buzz(100); await say(ev.text); await wait(500); renderCard(0); break;
      case 'learn': await askLearn(ev); break;
      case 'pickFoe': if (ev.text) await say(ev.text); await pickFoeMove(); break;
      case 'heal':
        if (ev.text) await say(ev.text);
        SFX.play('heal'); if (ev.time) fxTime(ev.side); else fxHeal(ev.side); floatText(ev.side, '+', '#5fd38a'); await tweenHp(ev.side, ev.hp); renderCard(ev.side); await wait(200); break;
      case 'faint': if (ev.side === 0) buzz(90); await say(ev.text); SFX.play('faint'); if (!playMotion(ev.side, 'faint')) anim(ev.side, 'faint', 600); fxFaint(ev.side); shake(2, 300); await wait(750); if (ev.side === 1) scene.ev = false; else scene.pv = false; break;
      case 'level': await say(ev.text); SFX.play('level'); if (E.playerMon(run).uid === ev.uid) { renderCard(0); floatText(0, 'LV UP!', '#f2c230'); } await wait(450); break;
      case 'xp': if (E.playerMon(run).hp > 0) renderCard(0); break;
      case 'send':
        if (ev.rushLast) { scene.warn = { t0: now(), dur: 1500 }; SFX.play('boss'); shake(3, 600); flash('#fff4c8', 200); }   // 백 층의 관문 마지막 상대
        await say(ev.text); SFX.play('send');
        if (ev.side === 1) { scene.enemy = E.enemyMon(run).formId; scene.ev = true; noteSeen(scene.enemy); renderCard(1); warmMotion(scene.enemy, E.enemyMon(run).shiny); }
        else { scene.player = E.playerMon(run).formId; scene.pv = true; renderCard(0); renderMoves(); warmMotion(scene.player, E.playerMon(run).shiny); }
        await wait(enterMon(ev.side, { toss: ev.side === 0 }) + 80);                     // 내 쪽은 큐브를 던져서, 상대는 빛 속에서
        if ((ev.side ? E.enemyMon(run) : E.playerMon(run)).shiny) { shinyFx(ev.side); await wait(500); }
        break;
      case 'needSwitch': end = end || 'switch'; break;
      case 'lose': end = 'lose'; await wait(500); break;
      case 'win': SFX.play('win'); if (scene.pv && E.playerMon(run) && E.playerMon(run).hp > 0) playMotion(0, 'win'); await say(ev.text); if (ev.money) SFX.play('coin'); end = end === 'victory' ? end : 'win'; renderHud(); await wait(700); break;
      case 'victory': end = 'victory'; break;
      case 'fled': end = 'fled'; break;
      case 'throw':
        await say(ev.text); SFX.play('throw');
        scene.cube = { t0: now(), dur: 520 / speed, img: cubeImg(ev.ball), shake: false };
        await wait(540); anim(1, 'shrink', 280); flash('#ffffff', 160); await wait(300); scene.ev = false; break;
      case 'shake':
        scene.cube.shake = true; scene.cube.t0 = now() - scene.cube.dur;
        for (let i = 0; i < Math.max(1, ev.n); i++) { await wait(200); SFX.play('shake'); await wait(250); }
        if (!ev.ok) { scene.cube = null; scene.ev = true; scene.anims = scene.anims.filter(a => a.side !== 1); anim(1, 'appear', 300); SFX.play('appear'); await wait(300); }
        break;
      case 'caught': {
        SFX.play('catch'); floatText(1, 'CATCH!', '#f2c230'); fxSparkleUp(1);
        await say(ev.text); await wait(700); scene.cube = null;
        // 강화석은 잡은 순간(commit) 이미 기록에 들어갔어요. 여기서는 보여 주기만
        const n = ev.stoneN || 0;
        if (n > 0 && ev.line >= 0) {
          SFX.play('stone'); floatText(1, '+' + n, '#7ce0ff');
          await say(TL`${stoneName(ev.line)} +${n}${ev.shiny >= 2 ? TS(' (색까지 다른 이로치!)') : ev.shiny ? TS(' (반짝이 이로치!)') : ''} · 모두 ${ev.stoneTotal}개`); await wait(350);
          if (ev.unlock) { SFX.play('sparkle'); await say(TL`${LINES[ev.line].forms[0].name} 해금! 이제 스타터로 고를 수 있어요`); await wait(350); }
          if (ev.readyAwake) { SFX.play('sparkle'); await say(TL`★★ ${LINES[ev.line].forms[0].name} 두 번째 패시브 해방 가능! (타이틀 → 도감)`); await wait(400); }
          if (ev.readyShiny) { SFX.play('sparkle'); await say(TL`★ ${LINES[ev.line].forms[0].name} 이로치 해방 가능! (타이틀 → 도감)`); await wait(400); }
        }
        if (!ev.cont) end = end || 'caught';   // 무리면 다음 상대가 이어서 나와요
        break;
      }
      case 'evolve': await playEvolution(ev); break;
    } } catch (e) { if (run !== r0) return end; throw e; }   // 연출 도중에 판이 사라진 경우만 조용히 멈춰요
  }
  return end;
}
const cubeImgs = {};
function cubeImg(b) { if (cubeImgs[b]) return cubeImgs[b]; const im = new Image(); im.src = iconURL(b); return cubeImgs[b] = im; }

// ---------- 진화 ----------
const ebx = $('evoBg').getContext('2d');
let evoDim = { W: 120, H: 200 };
function drawEvoBg(t) {
  const cvE = $('evoBg'), W = Math.ceil(innerWidth / 4), H = Math.ceil(innerHeight / 4);
  if (cvE.width !== W || cvE.height !== H) { cvE.width = W; cvE.height = H; }
  const img = ebx.createImageData(W, H), d = img.data, cx0 = W / 2, cy0 = H * 0.42, rot = t * 0.0005;
  const A = [43, 38, 64], B = [61, 54, 88], C = [242, 194, 48];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = x - cx0, dy = y - cy0, r = Math.sqrt(dx * dx + dy * dy);
    const sec = Math.floor(((Math.atan2(dy, dx) + rot) / (Math.PI * 2)) * 16 + 16) % 2;
    let col = sec ? A : B;
    if (r < 26 && dither(x, y, 1 - r / 26)) col = C;
    const i = (y * W + x) * 4; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
  }
  ebx.putImageData(img, 0, 0);
}
function playEvolution(ev) {
  return new Promise(res => {
    const box = $('evo'), c = $('evoCv').getContext('2d'); c.imageSmoothingEnabled = false;
    const mm = run && run.party.find(x => x.uid === ev.uid), sh = mm ? mm.shiny : 0;
    const A = sprite(ev.from, sh), B = sprite(ev.to, sh), N = Math.max(A.size, B.size), ecv = $('evoCv');
    if (ecv.width !== N) { ecv.width = ecv.height = N; }
    c.imageSmoothingEnabled = false;
    box.classList.add('on'); $('evoOk').style.display = 'none';
    $('evoTxt').textContent = TL`어라…? ${FORMS[ev.from].name}의 모습이…!`;
    SFX.bgm(null);
    const t0 = performance.now(), dur = 2400 / Math.sqrt(speed); let last = -1;
    const step = t => {
      const k = (t - t0) / dur; c.clearRect(0, 0, N, N);
      if (k < 1) {
        const period = 0.5 - k * 0.42, ph = Math.floor(k / period), showB = ph % 2 === 1;
        if (ph !== last) { last = ph; SFX.play('evoTick'); }
        c.drawImage((showB ? B : A).white, 0, 0, N, N); requestAnimationFrame(step);
      } else {
        c.drawImage(B.frames[0], 0, 0, N, N); $('evoTxt').textContent = ev.text; SFX.play('evolve');
        noteSeen(ev.to); addUniq(meta.caught, ev.to); saveMeta();
        $('evoOk').style.display = 'flex';
        $('evoOk').onclick = () => { box.classList.remove('on'); SFX.bgm(bgmFor()); res(); };
        if (run && E.playerMon(run) && E.playerMon(run).uid === ev.uid) scene.player = E.playerMon(run).formId;
      }
    };
    requestAnimationFrame(step);
  });
}
function noteSeen(id) { if (id && id !== 'boss') addUniq(meta.seen, id); }
const bgmFor = () => run && (run.kind === 'boss' || run.kind === 'final') ? 'boss' : run && run.kind === 'shop' ? 'shop' : 'battle';
async function biomeBanner(ev, newBiome) {
  const st = ev.secret ? '★★' : ev.rare ? '★' : '', G = GIMMICKS[ev.gim];
  const b = $('banner'); b.innerHTML = TL`${st ? st + ' ' : ''}${esc(ev.name)}${st ? ' ' + st : ''}<small>${newBiome ? TS('새 지역 발견! · ') : ''}${ev.secret ? TS('비밀 지역 · ') : ev.rare ? TS('희귀 지역 · ') : ''}파티 전원 회복!</small>${G ? TL`<small class="bGim">지역 기믹 [${esc(G.name)}] ${esc(G.desc)}</small>` : ''}`;
  b.style.display = 'block'; SFX.play(ev.secret ? 'gLegend' : 'heal'); await wait(G ? 2600 : 1500); b.style.display = 'none'; renderCard(0);
}
// 전설 등장: 화면이 번쩍이고 배너
async function legendBanner(ev) {
  const b = $('banner'); b.innerHTML = TL`전설 출현!<small>${ev.top ? TS('200층의 마지막 전설 · 못 잡아요') : ev.final ? TS('마지막 관문의 주인 · 못 잡아요') : ev.boss ? TS('전설이 이 지역의 주인으로 나타났어요 · 이기면 보상이 모두 레전더리') : TS('아주 드문 만남!')}</small>`;
  b.classList.add('lg'); b.style.display = 'block'; flash('#fff2c0', 260); shake(4, 600); SFX.play('gLegend'); buzz(150);
  await wait(1700); b.style.display = 'none'; b.classList.remove('lg');
  await say(ev.text); await wait(500);
}

// ---------- 특별 층: 돼지마차 상점 · 보물상자 ----------
async function specialFloor(evs, newBiome) {
  scene.enemy = null; scene.ev = false; scene.player = E.playerMon(run).formId; scene.pv = true;
  scene.anims = []; scene.cube = null; scene.fx = [];
  if (scene.monBox) scene.monBox[1] = null;   // 동전·반짝이는 상자 자리에서 터져요
  scene.special = { kind: run.kind, t0: now(), grade: run.chest ? run.chest.grade : 0, opened: !!(run.chest && run.chest.opened), ot: 0, shakeT: 0 };
  if (run.mode === 'classic') meta.best = Math.max(meta.best, run.wave); else meta.bestEndless = Math.max(meta.bestEndless || 0, run.wave);
  saveMeta();
  renderHud(); renderCard(0); $('eCard').style.visibility = 'hidden'; setEnabled(false);
  $('moves').innerHTML = `<div class="spMsg">${run.kind === 'shop' ? TS('돼지마차 상점에 들렀어요') : TS('보물상자를 찾았어요')}</div>`;
  scene.wipe = { t0: now(), dur: 520 };
  SFX.bgm(bgmFor());
  for (const ev of evs) {
    if (ev.t === 'biome') await biomeBanner(ev, newBiome);
    else if (ev.t === 'pas') { if (ev.text) { await say(ev.text); await wait(400); } }
    else if (ev.t === 'special') {
      const key = ev.kind === 'shop' ? 'wagon' : 'chest' + ev.grade, firstTime = !meta.events.includes(key);
      if (firstTime) { meta.events.push(key); saveMeta(); const b = $('banner'); b.innerHTML = TL`${ev.kind === 'shop' ? TS('돼지마차 상점') : E.CHEST_NAMES[ev.grade]}<small>처음 발견! · ${ev.kind === 'shop' ? TS('1000층에 한 번꼴') : [TS('드물게'), TS('아주 드물게'), TS('아주아주 드물게')][ev.grade]} 만나요</small>`; b.style.display = 'block'; setTimeout(() => b.style.display = 'none', 1800); }
      if (ev.kind === 'shop') { SFX.play('bell'); await say(ev.text); await wait(900); SFX.play('oink'); }
      else { SFX.play('sparkle'); await say(ev.text); }
      await wait(450);
    }
  }
  if (run.kind === 'shop') { await say(pickLine(PIG_HELLO)); return openWagon(); }
  return chestPrompt();
}
// 보물상자: 열기 → 덜컹덜컹 → 펑! 돈이 쏟아져요
function chestPrompt() {
  const g = run.chest.grade, nm = E.CHEST_NAMES[g];
  if (run.chest.opened) return showRewards();
  openSheet(TL`<h3>${icon('coin')}${nm}</h3><p>${[TS('낡았지만 묵직하다. 뭐가 들었을까?'), TS('은빛이 반짝인다. 꽤 들어 있을 것 같다!'), TS('눈부신 황금 상자다! 대박의 냄새가 난다!')][g]}</p><button class="pb nt" id="cOpen" style="width:100%">상자 열기</button>`, true);
  $('cOpen').onclick = async () => {
    closeSheet(); SFX.play('select');
    scene.special.shakeT = now();
    for (let i = 0; i < 3; i++) { SFX.play('shake'); await wait(320); }
    const before = run.money, evs = E.openChest(run);
    scene.special.opened = true; scene.special.ot = now();
    SFX.play('chest'); if (g === 2) setTimeout(() => SFX.play('victory'), 250);
    flash(g === 2 ? '#fff6c8' : '#ffffff', 220); shake(g + 1, 260); chestBurst(g);
    for (const e of evs) { floatText(1, '+' + e.amount, '#f2c230'); countMoney(before, run.money); await say(e.text); await wait(500); }
    if (g === 2) { await say(TS('황금 상자다! 오늘은 운이 좋다!')); await wait(300); }
    showRewards();
  };
}
function chestBurst(g) {
  const P = monPt(1, 0.75), n = [14, 22, 34][g];
  for (let i = 0; i < n; i++) fxAdd({ kind: 'part', x: P.x + rnd(-6, 6), y: P.y, vx: rnd(-70, 70), vy: -rnd(70, 150), g: 320, shape: 'coin', sz: 2, col: i % 4 ? '#f2c230' : '#fff0a0', delay: i * 12, dur: 900 });
  for (let i = 0; i < 8; i++) fxAdd({ kind: 'part', x: P.x + rnd(-14, 14), y: P.y - rnd(0, 16), vx: 0, vy: -rnd(20, 40), shape: 'star', sz: 2, col: '#ffffff', delay: 200 + i * 60, dur: 600 });
}
// 돈 숫자가 올라가는 연출
function countMoney(from, to) {
  const t0 = now(), el = $('hMoney');
  const step = () => { const k = Math.min(1, (now() - t0) / 700); el.textContent = Math.round(from + (to - from) * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(step); else renderHud(); };
  step();
}
// 돼지 상인 말
const PIG_HELLO = [TS('돼지 상인: 꿀꿀! 어서 오세요~ 없는 것 빼고 다 있어요!'), TS('돼지 상인: 꿀! 길에서 손님을 만나다니 행운이에요!'), TS('돼지 상인: 비싸다고요? 꿀꿀, 그만큼 귀한 물건이에요!')];
const PIG_BUY = [TS('꿀꿀! 좋은 선택이에요!'), TS('꿀! 눈이 높으시네요~'), TS('감사합니다, 꿀꿀!'), TS('이거 진짜 귀한 거예요, 꿀!')];
const PIG_BYE = [TS('돼지 상인: 꿀꿀~ 또 만나요! (언제가 될지는 몰라요)'), TS('돼지 상인: 다음에 또 들를게요, 꿀!')];
const pickLine = arr => arr[Math.floor(Math.random() * arr.length)];
function openWagon(keepScroll) {
  const top = keepScroll ? $('sheet').scrollTop : 0, st = run.wagon.stock;
  const row = id => {
    const it = ITEMS[id], left = E.wagonLeft(run, id), pr = E.wagonPrice(run, id), bought = run.wagon.bought[id] || 0;
    const why = left <= 0 ? (bought >= E.BAL.wagonMax ? TS('다 팔림') : TS('쓸 데 없음')) : run.money < pr ? TS('돈 부족') : '';
    return TL`<button class="pb nt wgi ${left <= 0 ? 'off' : ''}" data-w="${id}"><span class="ic" style="background:${mix(TIER_COLORS[it.tier], '#ffffff', 0.55)}"><img class="pix" alt="" src="${iconURL(id)}"></span><span class="wt"><b>${esc(it.name)}</b>${it.move ? noteTag(it.move) : ''}<small>${esc(it.desc)}${it.party ? TL` (지금 ${run.perks[id] || 0}/${it.party})` : ''}</small></span><span class="wp"><b class="${run.money < pr ? 'no' : ''}">${pr}원</b><small>${why || TL`${left}개 남음`}</small></span></button>`;
  };
  openSheet(TL`<div class="wgHead"><img class="pix" alt="" src="${wagonIconURL()}"><div><b>돼지마차 상점</b><small>무엇이든 팔지만 아주 비싸요 · 물건마다 이번에 ${E.BAL.wagonMax}개까지</small></div><span class="row"><img class="ico" alt="" src="${iconURL('coin')}"><b id="wMoney">${run.money}</b></span></div>
    ${[0, 1, 2].map(tier => { const ids = st.filter(id => ITEMS[id].tier === tier); return ids.length ? `<div class="wgT" style="border-color:${TIER_COLORS[tier]}"><span style="background:${TIER_COLORS[tier]}">${TIER_NAMES[tier]}</span></div><div class="wg">${ids.map(row).join('')}</div>` : ''; }).join('')}
    <button class="pb dk nt" id="wLeave" style="width:100%;margin-top:8px">돼지마차 떠나기</button>`, true);
  $('sheet').scrollTop = top;
  $('wLeave').onclick = async () => { closeSheet(); SFX.play('oink'); await say(pickLine(PIG_BYE)); await wait(300); showRewards(); };
  $('sheet').querySelectorAll('[data-w]').forEach(b => b.onclick = () => wagonPick(b.dataset.w));
}
async function wagonPick(id) {
  const it = ITEMS[id], left = E.wagonLeft(run, id), pr = E.wagonPrice(run, id);
  if (left <= 0) return toast((run.wagon.bought[id] || 0) >= E.BAL.wagonMax ? TL`이번엔 ${E.BAL.wagonMax}개까지만 팔아요` : TS('지금은 쓸 데가 없어요'), true);
  if (run.money < pr) return toast(TL`돈이 모자라요 (${pr - run.money}원 부족)`, true);
  let idx = null, slot = null;
  let pick = null;
  if (id.startsWith('tm_') || id === 'recall') { const sel = id === 'recall' ? await chooseRecall() : await chooseNote(id); if (!sel) return openWagon(true); idx = sel.idx; slot = sel.slot; pick = sel.pick; }
  else if (it.target) { idx = await wagonTarget(id); if (idx == null) return openWagon(true); }
  const r = E.wagonBuy(run, id, idx, slot, pick);
  if (typeof r === 'string') { toast(r, true); return openWagon(true); }
  SFX.play('coin'); renderHud(); toast(TL`${it.name} 샀어요! · ${pickLine(PIG_BUY)}`);
  const rest = r.filter(e => e.t !== 'ticket');   // 뽑기권은 산 순간(commit) 기록에 들어갔어요
  if (rest.length) { closeSheet(); await playEvents(rest); renderCard(0); }
  if (run.party[run.active] && idx === run.active) { scene.player = E.playerMon(run).formId; renderCard(0); }
  openWagon(!rest.length);
}
function wagonTarget(id) {
  const it = ITEMS[id];
  return new Promise(res => {
    openSheet(TL`<h3>${icon(id)}${esc(it.name)} · 누구에게?</h3><p>${esc(it.desc)} · <b>${E.wagonPrice(run, id)}원</b></p>${partyHtml()}<button class="pb dk nt" id="pBack" style="width:100%">돌아가기</button>`, true);
    $('pBack').onclick = () => { SFX.play('back'); res(null); };
    $('sheet').querySelectorAll('.pm[data-i]').forEach(b => b.onclick = () => res(+b.dataset.i));
  });
}
// 상점 머리 아이콘: 마차 그림을 작게
let wagonIcon = null;
function wagonIconURL() { if (!wagonIcon) { const f = wagonFrame(0), c = document.createElement('canvas'); c.width = 46; c.height = 31; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(f, 0, 0, 46, 31); wagonIcon = c.toDataURL(); } return wagonIcon; }
// 무대에 마차·상자 그리기
function drawSpecial(c, t, L) {
  const sp = scene.special, p = L[1];
  if (sp.kind === 'shop') {
    const k = Math.min(1, (t - sp.t0) / 1700), e = 1 - (1 - k) ** 3, rolling = k < 1;
    const f = wagonFrame(rolling ? Math.floor(t / 100) % 4 : 0);
    const x = Math.round(p.x - 48 + (1 - e) * 150), y = Math.round(p.y - WAGON.H + 7 - (rolling && Math.floor(t / 100) % 2 ? 1 : 0));
    c.fillStyle = 'rgba(10,8,16,0.35)'; c.fillRect(x + 6, y + WAGON.H - 6, WAGON.W - 12, 3);
    c.drawImage(f, x, y);
    c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.45 + Math.sin(t / 230) * 0.08; c.drawImage(glowSprite('#ffb347', 9), x + WAGON.lantern[0] - 9, y + WAGON.lantern[1] - 9); c.restore();
    if (!rolling) {
      if (t % 3300 < 130) { c.fillStyle = '#f5a6b8'; c.fillRect(x + 6, y + 36, 2, 2); c.fillStyle = PROP_INK; c.fillRect(x + 6, y + 37, 2, 1); }   // 눈 깜빡
      if (t % 2100 < 300) { c.fillStyle = '#fff6c8'; c.fillRect(x + WAGON.bell[0], y + WAGON.bell[1] - 1, 1, 1); }   // 방울 반짝
      const tw = Math.floor(t / 260) % 7; if (tw < 3) { const gx = x + 47 + tw * 9, gy = y + 36; c.fillStyle = '#ffffff'; c.fillRect(gx, gy - 1, 1, 3); c.fillRect(gx - 1, gy, 3, 1); }   // 물건 반짝
    } else if (Math.floor(t / 100) % 3 === 0) { c.fillStyle = 'rgba(200,180,150,0.5)'; c.fillRect(x + 70 + Math.round(Math.random() * 10), y + WAGON.H - 4, 2, 1); }   // 흙먼지
  } else if (sp.kind === 'chest') {
    const g = sp.grade, f = chestFrame(g, sp.opened);
    let ox = 0, oy = 0;
    if (!sp.opened && sp.shakeT) { const d = t - sp.shakeT; if (d < 1000) ox = Math.round(Math.sin(d / 28) * 2 * (1 - d / 1100)); }
    else if (!sp.opened && t % 2600 < 220) oy = -Math.round(Math.sin((t % 2600) / 220 * Math.PI) * 2);
    const x = Math.round(p.x - CHEST.W / 2 + ox), y = Math.round(p.y - CHEST.H + 5 + oy);
    c.fillStyle = 'rgba(10,8,16,0.35)'; c.fillRect(x + 4, y + CHEST.H - 3, CHEST.W - 8, 2);
    if (sp.opened) {   // 빛줄기
      const d = t - sp.ot, a = d < 1500 ? 0.55 * (1 - d / 1500) + 0.15 : 0.15 + Math.sin(t / 400) * 0.05, cx0 = x + 17, cy0 = y + 12;
      c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = a; c.fillStyle = ['#fff0c0', '#e8f4ff', '#fff6a0'][g];
      for (let i = 0; i < 9; i++) { const an = -Math.PI / 2 + (i - 4) * 0.28 + Math.sin(t / 900 + i) * 0.05, len = 26 + (i % 3) * 8; for (let r = 4; r < len; r++) c.fillRect(Math.round(cx0 + Math.cos(an) * r), Math.round(cy0 + Math.sin(an) * r), 1, 1); }
      c.globalAlpha = a * 0.9; c.drawImage(glowSprite(['#ffb347', '#9fd4ff', '#ffe45c'][g], 14), cx0 - 14, cy0 - 12);
      c.restore();
    }
    c.drawImage(f, x, y);
    if (!sp.opened && t % 1900 < 260) { const gx = x + 17, gy = y + 14; c.fillStyle = '#ffffff'; c.fillRect(gx, gy - 2, 1, 5); c.fillRect(gx - 2, gy, 5, 1); }   // 자물쇠 반짝
  }
}


// ---------- 지도 ----------
const edgeCol = p => p >= 1 ? '#f4e9cf' : p >= 0.5 ? '#5aa8f0' : '#f2c230';
const biomeKnown = id => !BIOMES[id].rare || meta.biomes.includes(id);
// 지역 이름 글: 한국어는 그대로(글씨 12). 다른 언어는 칸 폭(w)을 넘으면 빈칸에서 두 줄·작은 글씨, 그래도 넘치면 폭에 맞게 줄여요
const txtW = (s, fs) => [...s].reduce((a, c) => a + (/[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(c) ? fs : fs * 0.62), 0);
function mapLabel(x, y, name, w) {
  const st = 'text-anchor="middle" fill="#fffaf0" stroke="#1b1726" paint-order="stroke"';
  const fit = (t, fs) => (txtW(t, fs) > w ? ` textLength="${w}" lengthAdjust="spacingAndGlyphs"` : '');
  if (I18N.ko || txtW(name, 12) <= w) return `<text x="${x}" y="${y + 4}" font-size="12" stroke-width="3" ${st}>${esc(name)}</text>`;
  const sp = [...name].map((c, i) => (c === ' ' ? i : -1)).filter(i => i > 0);
  if (sp.length) {
    const mid = name.length / 2, at = sp.reduce((a, b) => (Math.abs(b - mid) < Math.abs(a - mid) ? b : a)), l1 = name.slice(0, at), l2 = name.slice(at + 1);
    return `<text x="${x}" y="${y - 1}" font-size="10" stroke-width="2.5" ${st}${fit(l1, 10)}>${esc(l1)}</text><text x="${x}" y="${y + 9}" font-size="10" stroke-width="2.5" ${st}${fit(l2, 10)}>${esc(l2)}</text>`;
  }
  const fs = Math.max(9, Math.min(12, Math.floor(w / txtW(name, 1))));
  return `<text x="${x}" y="${y + 4}" font-size="${fs}" stroke-width="2.5" ${st}${fit(name, fs)}>${esc(name)}</text>`;
}
function mapSvg(cur, path) {
  const NW = 80, NH = 28;
  let edges = '', labels = '', nodes = '';
  BIOMES.forEach((B, i) => B.next.forEach(([j, p, bend]) => {
    const [x1, y1] = B.pos, [x2, y2] = BIOMES[j].pos, dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    const off = bend != null ? bend : len > 160 ? 46 : 16, mx = (x1 + x2) / 2 + (-dy / len) * off, my = (y1 + y2) / 2 + (dx / len) * off;
    const at = t => [(1 - t) ** 2 * x1 + 2 * (1 - t) * t * mx + t * t * x2, (1 - t) ** 2 * y1 + 2 * (1 - t) * t * my + t * t * y2];
    const col = edgeCol(p), used = path && path.some((b, k) => k > 0 && path[k - 1] === i && b === j);
    edges += `<path d="M${x1} ${y1}Q${mx.toFixed(1)} ${my.toFixed(1)} ${x2} ${y2}" fill="none" stroke="${col}" stroke-width="${used ? 4 : 2}" ${p < 0.5 ? 'stroke-dasharray="3 3"' : p < 1 ? 'stroke-dasharray="6 3"' : ''} opacity="${used || !path ? 1 : 0.75}"/>`;
    const [ax, ay] = at(0.62), [bx, by] = at(0.66), an = Math.atan2(by - ay, bx - ax);
    const tri = [[7, 0], [-4, -5], [-4, 5]].map(([u, v]) => `${(bx + u * Math.cos(an) - v * Math.sin(an)).toFixed(1)},${(by + u * Math.sin(an) + v * Math.cos(an)).toFixed(1)}`).join(' ');
    edges += `<polygon points="${tri}" fill="${col}" stroke="#1b1726" stroke-width="1"/>`;
    if (p < 0.5) { const [lx, ly] = at(0.5); labels += `<text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" text-anchor="middle" font-size="10" fill="${col}" stroke="#1b1726" stroke-width="3" paint-order="stroke">${Math.round(p * 100)}%</text>`; }   // 50%는 파란 점선이라 숫자 생략
  }));
  BIOMES.forEach((B, i) => {
    const [x, y] = B.pos, known = biomeKnown(i), isCur = i === cur, vis = path && path.includes(i);
    nodes += `<g>${isCur ? `<rect class="curNode" x="${x - NW / 2 - 4}" y="${y - NH / 2 - 4}" width="${NW + 8}" height="${NH + 8}" fill="none" stroke="#f2c230" stroke-width="2" stroke-dasharray="4 2"/>` : ''}<rect x="${x - NW / 2}" y="${y - NH / 2}" width="${NW}" height="${NH}" fill="${known ? B.ground2 : '#2b2640'}" stroke="${isCur ? '#f2c230' : vis ? '#4fd6c0' : '#1b1726'}" stroke-width="${isCur || vis ? 3 : 2}"/>`
      + (known ? `<rect x="${x - NW / 2 + 2}" y="${y - NH / 2 + 2}" width="${NW - 4}" height="${NH / 2 - 2}" fill="${B.sky[0]}"/><rect x="${x - NW / 2 + 2}" y="${y}" width="${NW - 4}" height="${NH / 2 - 2}" fill="${B.ground}"/>` : '')
      + mapLabel(x, y, known ? B.name : '???', NW - 6)
      + (B.rare ? `<text x="${x + NW / 2 - 2}" y="${y - NH / 2 - 2}" text-anchor="end" font-size="10" fill="#f2c230">${B.secret ? TS('★★비밀') : TS('★희귀')}</text>` : '')
      + (B.gim && known ? `<circle cx="${x - NW / 2 + 6}" cy="${y + NH / 2 - 6}" r="3.5" fill="#f2c230" stroke="#1b1726"/>` : '')
      + (i === 0 ? `<text x="${x - NW / 2}" y="${y - NH / 2 - 3}" font-size="10" fill="#4fd6c0">START</text>` : '') + '</g>';
  });
  return TL`<svg viewBox="0 -8 300 418" font-family="Galmuri11, sans-serif" role="img" aria-label="지역 지도"><style>.curNode{animation:blink .8s steps(1) infinite}</style>${edges}${nodes}${labels}</svg>`;
}
function openMap() {
  const inRun = run && $('sBattle').classList.contains('on');
  const path = inRun ? run.path : null;
  openSheet(TL`<h3><img class="ico" alt="" src="${iconURL('map')}">지역 지도</h3>
    <div class="legend"><span><i style="background:#f4e9cf"></i>항상 열린 길</span><span><i style="background:#5aa8f0"></i>가끔 열림</span><span><i style="background:#f2c230"></i>잘 안 열리는 길</span><span><i style="background:#f2c230;border-radius:50%"></i>기믹 있는 지역</span></div>
    <div class="mapbox nt">${mapSvg(inRun ? run.biome : -1, path)}</div>
    ${inRun ? TL`<p>지나온 길: ${run.path.map(b => esc(BIOMES[b].name)).join(' → ')}</p><p>지도 아이템 ×${run.bag.map} · 지도가 있으면 갈 곳을 직접 골라요.</p>`
      : TL`<p>새벽 들판에서 시작해 10층마다 다음 지역으로 가요.</p>`}
    <p class="dim">★★ 비밀 지역은 아주 가끔 어디서든 길이 열려요.</p>
    <div class="ist">지역 기믹</div>${BIOMES.map((B, i) => B.gim && biomeKnown(i) ? `<div class="efr"><span class="ec" style="background:#f2c230;color:#1b1726">${esc(GIMMICKS[B.gim].name)}</span><span><b>${esc(B.name)}</b> · ${esc(GIMMICKS[B.gim].desc)}</span></div>` : '').join('') || TS('<p class="dim">아직 기믹이 있는 지역에 가 보지 않았어요</p>')}
    <button class="pb dk nt" id="pClose" style="width:100%">닫기</button>`);
  $('pClose').onclick = closeSheet;
}
$('bMap').onclick = () => { if (!busy && !(run && run.pvp)) openMap(); };
$('bMap0').onclick = () => openMap();
$('bDex').onclick = () => { SFX.play('select'); openDex(); };
function biomeOptHtml(id) {
  const B = BIOMES[id], known = biomeKnown(id);
  const G = GIMMICKS[B.gim];
  return `<button class="pb opt nt" data-b="${id}"><span class="sw" style="background:linear-gradient(${B.sky[0]} 50%,${B.ground} 50%)"></span><span><b>${known ? esc(B.name) : '???'}</b><small>${known ? (B.secret ? TS('잘 안 나오는 캐릭터가 나와요') : TL`${B.types.map(t => TYPES[t].name).join('·')} 속성이 많이 나와요`) : B.secret ? TS('별빛이 길을 비춘다…') : TS('처음 가 보는 곳')}${known && G ? TL`<br>기믹 [${esc(G.name)}]` : ''}</small></span>${B.secret ? TS('<span class="rareTag">비밀</span>') : B.rare ? TS('<span class="rareTag">희귀</span>') : ''}</button>`;
}
function chooseNextBiome() {
  return new Promise(res => {
    const opts = E.biomeOptions(run), scout = opts.length > 1 && run.bag.map <= 0 && E.scoutPick(run);   // 지름길 감각(새싹 모험가)
    if ((run.bag.map > 0 || scout) && opts.length > 1) {
      SFX.play('select');
      openSheet(scout ? TL`<h3>지름길 감각! 어디로 갈까?</h3><p>새싹 모험가가 지름길을 찾았어요. 지도 없이 다음 지역을 직접 골라요.</p><div class="opts">${opts.map(biomeOptHtml).join('')}</div>`
        : TL`<h3><img class="ico" alt="" src="${iconURL('map')}">지도를 펼쳤다! 어디로 갈까?</h3><p>지도 1장을 써서 다음 지역을 직접 골라요. (남은 지도 ${run.bag.map})</p><div class="opts">${opts.map(biomeOptHtml).join('')}</div>`, true);
      $('sheet').querySelectorAll('.opt').forEach(b => b.onclick = () => { E.chooseBiome(run, +b.dataset.b, !scout); SFX.play('select'); closeSheet(); res(); });
      return;
    }
    const chosen = E.pickBiome(run, opts), idx = opts.indexOf(chosen);
    openSheet(TL`<h3>다음 지역으로 이동!</h3><p>${opts.length > 1 ? TL`이번에 열린 길은 ${opts.length}개. 어디로 가게 될까…` : TS('이번엔 길이 하나뿐이에요.')}</p><div class="opts">${opts.map(biomeOptHtml).join('')}</div>`, true);
    const btns = [...$('sheet').querySelectorAll('.opt')];
    btns.forEach(b => b.style.pointerEvents = 'none');
    const total = opts.length > 1 ? opts.length * 3 + idx : 0;
    let k = 0;
    const tick = () => {
      btns.forEach((b, i) => b.classList.toggle('hl', i === k % opts.length));
      SFX.play('blip');
      if (k >= total) { btns[idx].classList.remove('hl'); btns[idx].classList.add('win'); SFX.play(BIOMES[chosen].rare ? 'catch' : 'select'); E.chooseBiome(run, chosen, false); setTimeout(() => { closeSheet(); res(); }, 800 / speed); return; }
      k++; setTimeout(tick, (70 + (k / Math.max(1, total)) ** 2 * 260) / speed);
    };
    setTimeout(tick, 300 / speed);
  });
}

// ---------- 진행 ----------
// 판 씨앗: 이 기록의 씨앗(gs) + 판 순번(rs) + 모드. 순번은 판이 10층에 닿거나 끝나야 넘어가서, 1층부터 마음에 들 때까지 버리고 다시 하기(선물 상자·첫 층 고르기)가 안 돼요
// 경쟁전은 서버가 씨앗을 줘요 (연결이 안 되면 연습 경쟁전: 점수 없이 연습 대전만)
let starting = false;
async function beginRun() {
  if (starting) return; starting = true;
  try {
    const mode = startMode();
    let seed = seedMix('run', meta.gs, meta.rs, mode), practice = false;
    if (mode === 'ranked') {
      const s = await rankedSeed();
      if (s && s.err) { toast(s.err, true); return; }   // 서버가 막음 (잠금·너무 자주 새로 시작)
      if (s) seed = s;
      else if (!(await askYesNo(TS('서버에 연결할 수 없어요'), TS('연습 경쟁전으로 할까요? 50층을 깨면 연습 대전만 할 수 있어요 (점수 없음).'), TS('연습으로 시작'), TS('취소')))) return;
      else practice = true;
    }
    { const lv = mode === 'ranked' && lsGet(RUN_KEY) != null ? savedRun(false) : null; if (lv && lv.mode !== 'ranked') moveSave(liveKeys(), parkKeys(curSlot())); }   // 경쟁전은 칸에 안 들어가서, 하던 일반 판은 자기 칸으로 빼 둬요
    clearRunSave();
    const gifts = mode === 'ranked' ? 0 : tierGifts();
    run = E.newRun(picks.slice(), seed, mode, { shiny: picks.filter(id => shinyOn(id) === 2), spark: picks.filter(id => shinyOn(id) === 1), awake: picks.filter(awakeOn), awake3: picks.filter(awake3On), askLearn: learnOpt(), strict: true, gifts, giftTier: gifts ? myTier() : 0 });
    run.recStart.ver = GAME_VER;   // 행동 기록: 어느 버전 규칙으로 한 판인지
    if (practice) run.recStart.practice = true;
    meta.runs++; saveMeta();
    show('sBattle'); SFX.play('select');
    if (gifts) { scene.biome = run.biome; renderHud(); await openGifts(E.startGifts(run)); }
  } finally { starting = false; }
  await nextWave();
}
async function rankedSeed() {
  if (!rankUrl()) return null;
  openSheet(TS('<div class="qBox"><h3>경쟁전 준비 중…</h3><p class="dim">서버에서 이번 판 씨앗을 받고 있어요</p></div>'), true);
  try { await NET.ready(20000); } catch (e) { closeSheet(); return null; }   // 잠든 무료 서버가 깨는 시간까지
  try { const m = await NET.ask({ t: 'seed' }, 'seed', 10000); closeSheet(); if (m.sig) try { DotSafe.put(RANK_SEED_KEY, JSON.stringify({ seed: m.seed >>> 0, sig: m.sig })); } catch (e) {} return m.seed >>> 0; }
  catch (e) { closeSheet(); return NET.st === 'on' ? { err: e.message } : null; }
}
function askYesNo(title, body, yes, no) {
  return new Promise(res => {
    openSheet(`<h3>${esc(title)}</h3><p>${esc(body)}</p><div class="row2"><button class="pb dk nt" id="ynNo">${esc(no)}</button><button class="pb go nt" id="ynYes">${esc(yes)}</button></div>`, true);
    $('ynNo').onclick = () => { closeSheet(); SFX.play('back'); res(false); };
    $('ynYes').onclick = () => { closeSheet(); SFX.play('select'); res(true); };
  });
}
// ---------- 기록 대조 ----------
// 층이 끝날 때마다: 층 저장 + 이번 층 행동을 엔진으로 다시 돌린 판이 지금 판과 같아야 해요.
// 다르면(메모리를 직접 고쳤거나 화면이 판을 몰래 바꾼 버그) 기록 쪽이 맞아요. 기록대로 맞추고 오류 기록에 남겨요
const verifyStat = { n: 0, bad: 0, last: '' };
function verifyFloor() {
  if (!run || run.pvp || snapHash == null || !Array.isArray(run.rec) || run.rec.length <= tailBase) return true;
  let str = null; try { str = localStorage.getItem(RUN_KEY); } catch (e) {}
  if (!str || DotSafe.hash(str) !== snapHash) return true;
  let r2;
  try { r2 = E.unpackRun(str); r2.strict = run.strict; E.replayOn(r2, run.rec.slice(tailBase)); }
  catch (e) { DotSafe.note('bug', TS('기록 대조: 다시 돌리다 오류 (') + e.message + ')'); return true; }
  verifyStat.n++;
  const d = E.runDiff(run, r2);
  if (!d) return true;
  verifyStat.bad++; verifyStat.last = d; if (DotSafe.testMode) verifyStat.pair = [E.packRun(run), E.packRun(r2), run.rec.slice(tailBase)];   // 테스트: 무엇이 다른지 보려고
  // 테스트(?test)는 판 값을 일부러 고쳐서 빨리 진행하는 게 많아서, 세기만 하고 되돌리지는 않아요 (__dot.verifyFix 를 켜면 실제처럼 되돌림)
  if (DotSafe.testMode && !(window.__dot && window.__dot.verifyFix)) return true;
  DotSafe.note('tamper', TL`기록 대조: 판 값(${d})이 행동 기록과 달라서 기록대로 맞췄어요`);
  r2.askLearn = run.askLearn; r2.diceShown = run.diceShown;
  run = r2;
  toast(TS('판 값이 행동 기록과 달라서 기록대로 맞췄어요'), true);
  return false;
}
// 판 순번 넘기기 (10층에 닿았거나 판이 끝났을 때 한 번)
function bumpRunSeq() { if (run && !run.pvp && meta.rsAt !== run.recStart.seed) { meta.rs++; meta.rsAt = run.recStart.seed; saveMeta(); } }
async function nextWave() {
  closeSheet();
  verifyFloor();   // 지난 층: 행동 기록과 같은지 (값 검사보다 먼저)
  guardRun();
  saveRunNow();
  const rankDone = run.mode === 'ranked' && run.wave >= E.BAL.ranked.maxWave;   // 경쟁전 마지막 층 보상까지 받음 → 끝내고 1대1로
  if (E.isTransition(run.wave + 1) && !rankDone) await chooseNextBiome();
  if (E.playerMon(run).hp <= 0) E.setLead(run, run.party.findIndex(m => m.hp > 0));
  const evs = E.startWave(run);
  if (run.over) return gameOver(run.won);
  if (run.wave >= 10) bumpRunSeq();
  DotSafe.floorOk();
  const newBiome = !meta.biomes.includes(run.biome);
  scene.biome = run.biome; addUniq(meta.biomes, run.biome);
  scene.special = null; $('eCard').style.visibility = '';
  if (run.kind === 'shop' || run.kind === 'chest') return specialFloor(evs, newBiome);
  scene.enemy = E.enemyMon(run).formId; scene.player = E.playerMon(run).formId; scene.ev = scene.pv = true;
  scene.motion = null; warmMotion(scene.player, E.playerMon(run).shiny); warmMotion(scene.enemy, E.enemyMon(run).shiny);
  scene.anims = []; scene.cube = null; scene.fx = [];
  noteSeen(scene.enemy);
  if (run.mode === 'classic') meta.best = Math.max(meta.best, run.wave); else meta.bestEndless = Math.max(meta.bestEndless || 0, run.wave); saveMeta();
  renderHud(); renderCard(0); renderCard(1); renderMoves(); setEnabled(false);
  scene.wipe = { t0: now(), dur: 520 };
  SFX.bgm(bgmFor());
  const bossy = run.kind === 'boss' || run.kind === 'final';
  enterMon(1, { delay: 300, drop: bossy });                                          // 막이 걷히면서 상대가 나와요 (보스는 위에서 쿵)
  if (scene.shownRun !== run || scene.shownUid !== E.playerMon(run).uid) enterMon(0, { delay: 520, toss: true });   // 판 처음·이어하기: 내 캐릭터도 큐브로
  if (bossy) { scene.warn = { t0: now(), dur: 1500 }; SFX.play('boss'); }
  else if (run.group) { SFX.play('horde'); shake(2, 500); flash('#3a2030', 180); }
  else SFX.play('appear');
  if (E.enemyMon(run).shiny) { await wait(450); shinyFx(1); await say(TL`반짝! ${E.enemyMon(run).shiny >= 2 ? TS('색까지 다른 ') : ''}이로치 ${josa(E.formOf(E.enemyMon(run)).name, '이', '가')} 나타났다!`); await wait(500); }
  for (const ev of evs) {
    if (ev.t === 'biome') await biomeBanner(ev, newBiome);
    else if (ev.t === 'legend') await legendBanner(ev);
    else if (ev.t === 'msg') { await say(ev.text); await wait(450); }
    else if (ev.t === 'dice') { $('bDice').style.display = 'none'; await say(TS('주사위를 굴린다!')); await rollDice(ev.face, ev.fx); if (ev.oz) { floatText(0, TS('위대한 사기꾼'), '#ffd24a'); await say(TS('위대한 사기꾼이 나쁜 면을 몰래 바꿔치기했다!')); } await say(TL`주사위 ${ev.face} · [${DICE_FX[ev.fx].name}] ${DICE_FX[ev.fx].desc}`); await wait(350); }
    else if (ev.t === 'heal') { renderCard(0); SFX.play('heal'); if (ev.text) await say(ev.text); await wait(350); }
    else if (ev.t === 'status') { renderCard(ev.side); if (ev.st) SFX.play('status'); if (ev.text) await say(ev.text); await wait(350); }
    else if (['stage', 'vol', 'field', 'hit', 'pas', 'guard'].includes(ev.t)) await playEvents([ev]);
  }
  renderCard(0); renderCard(1); renderField();
  renderMoves();
  prompt_();
  setEnabled(true);
}
async function continueRun() {
  const r = savedRun(true);
  if (!r) { toast(TS('이어할 판이 없어요'), true); renderTitle(); return; }
  run = r; { const lm = cfg.learn || 'good'; if (run.askLearn !== (lm === 'auto' ? false : lm === 'ask' ? true : 'good')) E.setLearnMode(run, lm); }   // 설정과 다를 때만 (이어하기마다 기록이 쌓이지 않게)
  busy = false; SFX.play('select'); DotSafe.markContinue();
  show('sBattle');
  if (!resumeN || run.wave === 0) return nextWave();
  return resumeRun();
}
// 층 중간에서 이어가기: 엔진 상태를 보고 하던 자리로 (전투 · 다음 동료 고르기 · 배울 기술 · 잡은 캐릭터 넣기 · 보상 · 상점 · 상자)
async function resumeRun() {
  closeSheet();
  if (run.over) return gameOver(run.won);
  scene.biome = run.biome; scene.anims = []; scene.cube = null; scene.fx = []; scene.motion = null;
  if (run.kind === 'shop' || run.kind === 'chest') {
    await specialFloor([], false);
    return;
  }
  scene.special = null; $('eCard').style.visibility = '';
  const e = E.enemyMon(run);
  scene.enemy = e && e.hp > 0 && !run.battleOver ? e.formId : null; scene.ev = !!scene.enemy;
  scene.player = E.playerMon(run).formId; scene.pv = E.playerMon(run).hp > 0;
  warmMotion(scene.player, E.playerMon(run).shiny); if (scene.enemy) warmMotion(scene.enemy, e.shiny);
  renderHud(); renderCard(0); if (scene.enemy) renderCard(1); else $('eCard').style.visibility = 'hidden';
  renderMoves(); setEnabled(false);
  scene.wipe = { t0: now(), dur: 520 };
  SFX.bgm(bgmFor());
  if (scene.enemy) enterMon(1, { delay: 300 });
  if (scene.pv) enterMon(0, { delay: 460, toss: true });
  await say(TS('저장한 곳부터 이어서 해요.')); await wait(300);
  for (const q of (run.learnQ || []).slice()) { const m = run.party.find(x => x.uid === q[0]); if (m) await askLearn({ uid: q[0], move: q[1], name: E.formOf(m).name }); }
  if (!run.battleOver) {
    if (run.needSwitch) return openParty(true);
    renderCard(0); renderCard(1); renderMoves(); prompt_(); setEnabled(true);
    return;
  }
  return afterBattle();
}
// 전투가 끝난 뒤: 잡은 캐릭터 넣기 → 보상 (도망쳤으면 보상 없이 다음 층). 받은 보상이 이미 있으면 바로 다음 층
function afterBattle() {
  const next = () => {
    if (run.fled || run.offerDone) return nextWave();
    if (run.offerUsed) { afterReward(null); return nextWave(); }
    return showRewards();
  };
  return placeCatches(next);
}
async function doAction(a) {
  if (typeof PVP !== 'undefined' && PVP.on) return PVP.act(a);   // 경쟁전 1대1: 서버(또는 연습 엔진)로
  if (busy) return; busy = true; setEnabled(false); closeSheet();
  const evs = E.act(run, a);
  const end = await playEvents(evs);
  guardRun();
  renderHud();
  busy = false;
  if (end === 'lose') return gameOver(false);
  if (end === 'victory') return gameOver(true);
  if (end === 'fled' || end === 'caught' || end === 'win') return afterBattle();
  if (end === 'switch') return openParty(true);
  renderCard(0); renderCard(1);
  prompt_();
  setEnabled(true);
}
$('moves').addEventListener('click', e => { const b = e.target.closest('.mv'); if (b && b.dataset.i != null) { SFX.play('select'); doAction({ kind: 'move', i: +b.dataset.i }); } });
$('bRun').onclick = () => { if (!busy && !E.canSwitch(run, 0)) return toast(TS('묶여 있어서 도망칠 수 없어요'), true); doAction({ kind: 'run' }); };
$('bInfo').onclick = () => { if (!busy) { SFX.play('select'); openInfo(); } };
$('pCard').onclick = $('eCard').onclick = $('fChip').onclick = () => { if (!busy && !$('ov').classList.contains('on')) { SFX.play('select'); openInfo(); } };
const renderSpeed = () => { $('bSpeed').textContent = TL`속도${speed}`; };
$('bSpeed').onclick = () => { speed = speed === 1 ? 2 : speed === 2 ? 3 : 1; cfg.speed = speed; saveCfg(); renderSpeed(); };
renderSpeed();

// ---------- 파티 · 볼 ----------
function partyHtml(noteMove, item) {
  return run.party.map((m, i) => {
    const f = E.formOf(m), mx = E.maxHp(m), r = Math.max(0, m.hp) / mx, why = noteMove ? E.noteWhy(m, noteMove) : item === 'gamble' && m.gamble ? TS('이미 썼어요') : null;
    return `<button class="pb pm nt ${m.hp <= 0 && !noteMove ? 'dead' : ''} ${why ? 'dim' : ''} ${i === run.active ? 'act' : ''}" data-i="${i}"><div class="sp${spk(m.shiny)}"><img class="pix" alt="" src="${spriteURL(f.id, false, m.shiny)}"></div><div>
      <div class="nm"><span>${shyMark(m.shiny)}${esc(f.name)}${m.gamble ? TL` <small class="gbt ${m.gamble > 1 ? 'up' : 'dn'}">종족값 ×${m.gamble}</small>` : ''}${m.awake && m.awake3 ? TS(' <small class="gbt aw" title="세 번째 패시브 각성">★★★</small>') : m.awake ? TS(' <small class="gbt aw" title="두 번째 패시브 각성">★★</small>') : ''}${noteMove || why ? (why ? ` <small class="nok">${esc(why)}</small>` : TS(' <small class="ok">배울 수 있어요</small>')) : m.hp <= 0 ? TS(' <small style="color:var(--red2)">기절</small>') : statusChip(m)}</span><span>Lv${m.level}</span></div>
      <div class="hp"><b>HP</b><div class="bar"><i class="${hpCls(r)}" style="width:${r * 100}%"></i></div><span style="font-size:11px">${Math.max(0, m.hp)}/${mx}</span></div>
      <div class="ml">${f.types.map(chip).join('')} ${m.moves.map(id => `<b style="color:${MOVE_GRADES[MOVES[id].grade].color}">${esc(MOVES[id].name)}</b>`).join(' · ')}</div>
      ${Object.keys(m.held).length ? `<div class="hd">${heldIcons(m)}</div>` : ''}
    </div></button>`;
  }).join('');
}
function perksHtml() {
  const P = run.perks, ks = Object.keys(P).filter(k => P[k] > 0 && ITEMS[k]);
  const extra = run.bag.map ? [TL`<span class="row" style="gap:2px"><img class="ico" alt="" src="${iconURL('map')}">지도×${run.bag.map}</span>`] : [];
  if (!ks.length && !extra.length) return '';
  return TL`<div class="pm perkbox" style="display:flex!important;flex-wrap:wrap;gap:8px;align-items:center;cursor:default;background:#fff6e0;border:2px dashed var(--cr3);padding:6px 8px;font-size:12px"><b>파티 효과</b>${ks.map(k => `<span class="row" style="gap:2px"><img class="ico" alt="" src="${iconURL(k)}">${esc(ITEMS[k].name)}×${P[k]}</span>`).concat(extra).join('')}</div>`;
}
function openParty(forced) {
  if (!forced && run && E.enemyMon(run) && !E.canSwitch(run, 0)) return toast(TS('묶여 있어서 교체할 수 없어요'), true);
  openSheet(`<h3>${forced ? (run.needSwitch === 'pivot' ? TS('교체할 동료를 골라요!') : TS('다음 동료를 골라요!')) : TS('누구로 교체할까?')}</h3>${perksHtml()}${partyHtml()}${forced ? '' : TS('<button class="pb dk nt" id="pClose" style="width:100%">닫기</button>')}`, forced);
  if (!forced) $('pClose').onclick = closeSheet;
  $('sheet').querySelectorAll('.pm[data-i]').forEach(b => b.onclick = () => {
    const i = +b.dataset.i, m = run.party[i];
    if (m.hp <= 0) return toast(TS('기절해서 싸울 수 없어요'), true);
    if (i === run.active) return toast(TS('이미 싸우는 중이에요'), true);
    sheetLocked = false; doAction({ kind: 'switch', i });
  });
}
$('bParty').onclick = () => { if (!busy) openParty(false); };
$('bBag').onclick = () => {
  if (busy) return;
  const balls = [['cube', TS('일반볼'), TS('기본')], ['gcube', TS('에픽볼'), TS('잘 잡혀요')], ['mcube', TS('레전더리볼'), TS('거의 확실')]];
  openSheet(TL`<h3><img class="ico" alt="" src="${iconURL('cube')}">볼 던지기</h3><p>체력을 많이 깎을수록 잘 잡혀요. 잡은 캐릭터는 동료가 되고, 다음 판부터 스타터로도 고를 수 있어요.</p>
    ${balls.map(([k, n, d]) => `<button class="pb pm nt" data-b="${k}" ${run.bag[k] ? '' : 'disabled'}><div class="sp" style="display:grid;place-items:center;background:#fff6e0"><img class="pix" alt="" style="width:30px;height:30px" src="${iconURL(k)}"></div><div><div class="nm"><span>${n}</span><span>×${run.bag[k]}</span></div><div class="ml">${d}</div></div></button>`).join('')}
    <button class="pb dk nt" id="pClose" style="width:100%">닫기</button>`);
  $('pClose').onclick = closeSheet;
  $('sheet').querySelectorAll('[data-b]').forEach(b => b.onclick = () => doAction({ kind: 'ball', ball: b.dataset.b }));
};
// 잡은 캐릭터를 하나씩 파티에 넣어요 (무리에서 여럿 잡을 수도 있어요). 다 넣으면 done()
function placeCatches(done) {
  // 바뀌는 게 없으면 엔진을 부르지 않아요 (이어하기마다 같은 행동이 기록에 쌓이지 않게)
  const m = run.pendingCatch || (run.caughtQ && run.caughtQ.length ? E.nextCatch(run) : null);
  if (!m) return done();
  if (run.party.length < E.BAL.party) { E.addCaught(run); return placeCatches(done); }
  const nf = E.formOf(m);
  openSheet(TL`<h3>파티가 가득 찼어요</h3><p>${josa(esc(nf.name), '과', '와')} 바꿀 동료를 고르거나 놓아주세요.</p>${partyHtml()}<button class="pb warn nt" id="pRelease" style="width:100%">${esc(nf.name)} 놓아주기</button>`, true);
  const feast = t => { if (t) { toast(t); SFX.play('status'); } };   // 피의 만찬: 꼬마흡혈귀가 떠나는 캐릭터의 피를 마셔요
  $('pRelease').onclick = () => { feast(E.addCaught(run, -1)); placeCatches(done); };
  $('sheet').querySelectorAll('.pm[data-i]').forEach(b => b.onclick = () => {
    const i = +b.dataset.i; feast(E.addCaught(run, i));
    if (run.party[run.active].hp <= 0) E.setLead(run, run.party.findIndex(m => m.hp > 0));
    placeCatches(done);
  });
}

// ---------- 보상 ----------
let rewards = [];
function showRewards(regen = true) {
  // 이미 정해진 보상은 그대로 보여 줘요 (엔진을 다시 부르면 이어하기마다 같은 행동이 기록에 쌓여요)
  if (regen) { rewards = run.strict && run.offer && !run.rerollOK ? run.offer.slice() : E.genRewards(run); if (rewards.some(id => ITEMS[id].tier >= 2)) setTimeout(() => SFX.play('level'), 200); }
  const w = run.wave, free = run.fxFree || 0, rc = free ? 0 : E.shopPrice(run, 'reroll');
  const SHOP = [['potion', TS('반창고')], ['gpotion', TS('붕대')], ['revive', TS('기상 알람')], ['salve', TS('만능 연고')], ['firstaid', TS('구급 상자')], ['cube1', TS('일반볼')]];
  const hurt = run.party.some(m => m.hp > 0 && m.hp < E.maxHp(m)), dead = run.party.some(m => m.hp <= 0);
  openSheet(TL`<div class="rwHead"><b>${w}층 클리어!</b><span class="row"><img class="ico" alt="" src="${iconURL('coin')}"><b style="font-size:15px">${run.money}</b></span></div>
    <p style="margin:-4px 0 8px;color:#6b5d44">보상 ${rewards.length}개 중 1개를 골라요${E.luckOf(run) ? TL` · <b style="color:#3d7fc4">✦ 행운 ${E.luckOf(run)}</b>` : ''}${run.rush ? TS(' · <b style="color:#b07a00">백 층의 관문: 모두 레전더리 + 1칸</b>') : run.legendBoss ? TS(' · <b style="color:#b07a00">전설을 이긴 보상: 모두 레전더리</b>') : run.wave % 10 === 0 ? TS(' · <b style="color:#b07a00">보스 보상: 레전더리 1칸 확정</b>') : run.kind === 'chest' && run.chest && run.chest.grade ? ` · <b style="color:#b07a00">${run.chest.grade === 2 ? TS('황금 상자: 레전더리 1칸 확정') : TS('은 상자: 첫 칸 에픽 이상')}</b>` : ''}${E.mapGim(run) === 'star' && !run.rush && !run.legendBoss ? TS(' · <b style="color:#7a4fc0">★★ 별똥별 정원: ★ 칸 +1</b>') : ''}${!run.rush && !run.legendBoss && E.mapGim(run) !== 'star' && run.party.some(x => x.hp > 0 && E.P1(x, 73)) ? TS(' · <b style="color:#c0569a">🧚 요정의 소원: 에픽 ↑</b>') : ''}</p>
    <div class="rw">${rewards.map((id, i) => { const it = ITEMS[id], col = TIER_COLORS[it.tier]; return `<button class="pb rwi nt ${it.tier === 2 ? 'leg' : ''}" data-r="${i}" style="box-shadow:inset 0 var(--p) 0 var(--wh),inset 0 calc(-2*var(--p)) 0 ${col}"><span class="ic" style="background:${mix(col, '#ffffff', 0.55)}"><img class="pix" alt="" src="${iconURL(id)}"></span><span><b>${esc(it.name)}</b><span class="tier" style="background:${col}">${TIER_NAMES[it.tier]}</span>${i === run.starIdx ? TS('<span class="tier" style="background:#7a4fc0">★ 별똥별</span>') : ''}${it.move ? noteTag(it.move) : ''}<small>${esc(it.desc)}${it.party ? TL` (지금 ${run.perks[id] || 0}/${it.party})` : ''}${it.move ? noteWho(it.move) : ''}</small></span></button>`; }).join('')}</div>
    <div class="shop">
      <button class="pb nt" id="rReroll" ${run.money < rc ? 'disabled' : ''}>${free ? TL`<img class="pix" alt="" src="${iconURL('freeroll')}">무료 리롤 ×${free}` : TL`리롤 ${rc}원`}</button>
      <button class="pb nt" id="rParty">파티 보기</button>
    </div>
    <div class="shopT">상점 <small>회복·부활은 돈으로 살 수 있어요 · 몇 번이든 구매 가능</small></div>
    <div class="shopG">${SHOP.map(([id, nm]) => { const pr = E.shopPrice(run, id), need = id === 'revive' ? dead : ['potion', 'gpotion'].includes(id) ? hurt : true; return TL`<button class="pb nt sbuy ${need ? '' : 'dim'}" data-buy="${id}" ${run.money < pr ? 'disabled' : ''}><img class="pix" alt="" src="${iconURL(id === 'cube1' ? 'cube' : id)}"><span><b>${nm}</b><small>${pr}원</small></span></button>`; }).join('')}</div>
    <button class="pb dk nt" id="rSkip" style="width:100%;margin-top:6px">보상 없이 다음 층으로</button>`, true);
  $('sheet').querySelectorAll('[data-r]').forEach(b => b.onclick = () => { SFX.play('select'); takeReward(rewards[+b.dataset.r]); });
  $('rReroll').onclick = () => { if (!E.reroll(run)) return toast(TS('돈이 모자라요'), true); renderHud(); SFX.play('reroll'); showRewards(true); };
  $('sheet').querySelectorAll('[data-buy]').forEach(b => b.onclick = () => {
    const id = b.dataset.buy, pr = E.shopPrice(run, id);
    if (run.money < pr) return toast(TS('돈이 모자라요'), true);
    if (id === 'cube1') { const r = E.buy(run, 'cube1'); if (typeof r === 'string') return toast(r, true); renderHud(); SFX.play('coin'); toast(TS('일반볼 +1')); return showRewards(false); }
    if (id === 'firstaid') { const r = E.buy(run, 'firstaid'); if (typeof r === 'string') return toast(r, true); renderHud(); renderCard(0); SFX.play('heal'); toast(TS('파티 전원의 상태이상을 고쳤어요')); return showRewards(false); }
    pickTarget(id, false, pr);
  });
  $('rParty').onclick = () => {
    openSheet(TL`<h3>파티 <span style="font-size:12px;color:#6b5d44">누르면 다음 전투 선두</span></h3>${perksHtml()}${partyHtml()}<button class="pb dk nt" id="pBack" style="width:100%">돌아가기</button>`, true);
    $('pBack').onclick = () => showRewards(false);
    $('sheet').querySelectorAll('.pm[data-i]').forEach(b => b.onclick = () => { const i = +b.dataset.i; if (run.party[i].hp <= 0) return toast(TS('기절한 동료는 선두가 될 수 없어요'), true); E.setLead(run, i); SFX.play('select'); toast(TL`${josa(E.formOf(run.party[i]).name, '이', '가')} 선두!`); showRewards(false); });
  };
  $('rSkip').onclick = () => { afterReward(null); nextWave(); };
}
function fxLearnNote() { fxBuff(0); SFX.play('stone'); }
// 기술 노트: 누구에게 가르칠지 → 기술이 4개면 잊을 기술 고르기. 취소하면 null
function chooseNote(id) {
  const mv = ITEMS[id].move;
  return new Promise(res => {
    const who = () => {
      openSheet(TL`<h3>${icon(id)}누구에게 가르칠까?</h3>${moveCard(mv)}${partyHtml(mv)}<button class="pb dk nt" id="pBack" style="width:100%">돌아가기</button>`, true);
      $('pBack').onclick = () => { SFX.play('back'); res(null); };
      $('sheet').querySelectorAll('.pm[data-i]').forEach(b => b.onclick = () => {
        const i = +b.dataset.i, m = run.party[i], why = E.noteWhy(m, mv);
        if (why) return toast(why, true);
        if (m.moves.length < 4) return res({ idx: i, slot: null });
        SFX.play('select');
        openSheet(TL`<h3>${esc(josa(E.formOf(m).name, '이', '가'))} 잊을 기술을 골라요</h3><div class="ist">새 기술</div>${moveCard(mv)}<div class="ist">지금 기술</div>${m.moves.map((x, k) => `<button class="pb nt lm" data-l="${k}">${moveCard(x)}</button>`).join('')}<button class="pb dk nt" id="pBack" style="width:100%">다른 동료 고르기</button>`, true);
        $('pBack').onclick = () => { SFX.play('back'); who(); };
        $('sheet').querySelectorAll('[data-l]').forEach(x => x.onclick = () => res({ idx: i, slot: +x.dataset.l }));
      });
    };
    who();
  });
}
// 추억의 일기장: 누구 → 다시 배울 기술 → (기술이 4개면) 잊을 기술. 취소하면 null
function chooseRecall() {
  return new Promise(res => {
    const who = () => {
      openSheet(TL`<h3>${icon('recall')}누가 기술을 떠올릴까?</h3><p>${esc(ITEMS.recall.desc)}</p>${run.party.map((m, i) => {
        const n = E.recallMoves(m).length, f = E.formOf(m);
        return `<button class="pb pm nt ${n ? '' : 'dim'}" data-i="${i}"><div class="sp${spk(m.shiny)}"><img class="pix" alt="" src="${spriteURL(f.id, false, m.shiny)}"></div><div><div class="nm"><span>${esc(f.name)} ${n ? TL`<small class="ok">${n}개 떠올릴 수 있어요</small>` : TS('<small class="nok">떠올릴 기술 없음</small>')}</span><span>Lv${m.level}</span></div><div class="ml">${m.moves.map(id => `<b style="color:${MOVE_GRADES[MOVES[id].grade].color}">${esc(MOVES[id].name)}</b>`).join(' · ')}</div></div></button>`;
      }).join('')}<button class="pb dk nt" id="pBack" style="width:100%">돌아가기</button>`, true);
      $('pBack').onclick = () => { SFX.play('back'); res(null); };
      $('sheet').querySelectorAll('.pm[data-i]').forEach(b => b.onclick = () => {
        const i = +b.dataset.i, m = run.party[i], list = E.recallMoves(m);
        if (!list.length) return toast(TS('떠올릴 기술이 없어요'), true);
        SFX.play('select'); pickMove(i, m, list);
      });
    };
    const pickMove = (i, m, list) => {
      const past = m.past || [];
      openSheet(TL`<h3>${esc(josa(E.formOf(m).name, '이', '가'))} 다시 배울 기술</h3>${list.map(id => `<button class="pb nt lm" data-rc="${id}">${past.includes(id) ? TS('<div class="ist">예전에 잊은 기술</div>') : ''}${moveCard(id)}</button>`).join('')}<button class="pb dk nt" id="pBack" style="width:100%">다른 동료 고르기</button>`, true);
      $('pBack').onclick = () => { SFX.play('back'); who(); };
      $('sheet').querySelectorAll('[data-rc]').forEach(x => x.onclick = () => {
        const mv = x.dataset.rc;
        if (m.moves.length < 4) return res({ idx: i, slot: null, pick: mv });
        SFX.play('select');
        openSheet(TL`<h3>${esc(josa(E.formOf(m).name, '이', '가'))} 잊을 기술을 골라요</h3><div class="ist">다시 배울 기술</div>${moveCard(mv)}<div class="ist">지금 기술</div>${m.moves.map((y, k) => `<button class="pb nt lm" data-l="${k}">${moveCard(y)}</button>`).join('')}<button class="pb dk nt" id="pBack" style="width:100%">다른 기술 고르기</button>`, true);
        $('pBack').onclick = () => { SFX.play('back'); pickMove(i, m, list); };
        $('sheet').querySelectorAll('[data-l]').forEach(y => y.onclick = () => res({ idx: i, slot: +y.dataset.l, pick: mv }));
      });
    };
    who();
  });
}
// 보상을 정말로 받은 뒤(또는 넘긴 뒤): 미믹(보물 삼키기)이 고르지 않은 칸 하나를 삼켜요
function afterReward(id) { const sw = E.rewardDone(run, rewards, id); if (sw) toast(TL`미믹이 ${josa(ITEMS[sw].name, '을', '를')} 삼켰어요. 다음 보상에 다시 나와요`); }
async function takeReward(id) {
  if (id.startsWith('tm_') || id === 'recall') {
    const sel = id === 'recall' ? await chooseRecall() : await chooseNote(id);
    if (!sel) return showRewards(false);
    const r = E.applyItem(run, id, sel.idx, sel.slot, sel.pick);
    if (typeof r === 'string') { toast(r, true); return showRewards(false); }
    afterReward(id);   // 받은 즉시 보상 끝 (연출 중에 앱을 꺼도 보상을 또 고를 수 없게)
    closeSheet(); SFX.play('buff'); fxLearnNote(); for (const e of r) { await say(e.text); await wait(400); }
    renderCard(0); renderMoves(); return nextWave();
  }
  if (ITEMS[id].target) return pickTarget(id, true, 0);
  const r = E.applyItem(run, id, null);
  if (typeof r === 'string') return toast(r, true);
  afterReward(id);
  const tk = r.find(e => e.t === 'ticket');   // 뽑기권은 받은 순간(commit) 기록에 들어갔어요
  if (tk) { SFX.play(tk.n >= 5 ? 'victory' : 'catch'); toast(TL`${ITEMS[id].name} 획득! 타이틀의 뽑기에서 써요`); }
  else { SFX.play(id === 'fullheal' || id === 'rest' ? 'heal' : 'coin'); toast(TL`${ITEMS[id].name} 획득!`); }
  renderHud(); renderCard(0); nextWave();
}
function pickTarget(id, isReward, price) {
  const it = ITEMS[id];
  openSheet(TL`<h3><img class="ico" alt="" src="${iconURL(id)}">${esc(it.name)} · 누구에게?</h3><p>${esc(it.desc)}</p>${partyHtml(null, id)}<button class="pb dk nt" id="pBack" style="width:100%">돌아가기</button>`, true);
  $('pBack').onclick = () => { SFX.play('back'); showRewards(false); };
  $('sheet').querySelectorAll('.pm[data-i]').forEach(b => b.onclick = async () => {
    const i = +b.dataset.i;
    const r = price ? E.buy(run, id, i) : E.applyItem(run, id, i);   // 상점에서 산 것은 돈까지 엔진이 (행동 기록에 남게)
    if (typeof r === 'string') return toast(r, true);
    if (isReward) afterReward(id);
    SFX.play(['potion', 'gpotion', 'spotion', 'revive'].includes(id) ? 'heal' : ITEMS[id].held ? 'buff' : 'select');
    renderHud(); closeSheet();
    if (r.length) await playEvents(r);
    if (run.party[run.active] === run.party[i]) { scene.player = E.playerMon(run).formId; renderCard(0); }
    if (isReward) nextWave(); else showRewards(false);
  });
}

// ---------- 끝 ----------
function gameOver(won) {
  verifyFloor();
  bumpRunSeq();
  if (run.mode === 'ranked' && won) {   // 경쟁전 50층 돌파: 판 기록을 남겨 두고(서버가 다시 돌려 검사) 그 파티로 대전
    const team = E.pvpTeam(run);
    meta.lastTeam = team; meta.bestRanked = Math.max(meta.bestRanked || 0, run.wave);
    try { DotSafe.put(RANK_RUN_KEY, JSON.stringify({ start: run.recStart, rec: run.rec, team, practice: !!run.recStart.practice, at: Date.now() })); } catch (e) { saveFail(); }
  }
  clearRunSave();
  if (run.mode === 'classic') meta.best = Math.max(meta.best, run.wave); else if (run.mode === 'endless') meta.bestEndless = Math.max(meta.bestEndless || 0, run.wave); if (won) meta.wins++; saveMeta();
  SFX.bgm(null); SFX.play(won ? 'victory' : 'lose');
  $('bRankGo').hidden = !(run.mode === 'ranked' && won);
  const rk = run.mode === 'ranked';
  $('endTitle').textContent = won ? (rk ? TL`${run.wave}층 돌파!` : TS('엔딩!')) : run.mode === 'endless' ? TL`${run.wave}층에서 끝` : TS('게임 오버');
  $('endTitle').style.color = won ? 'var(--gold)' : 'var(--red)';
  $('endBody').innerHTML = TL`<div class="big">${won ? (rk ? (run.recStart.practice || !rankUrl() ? TS('경쟁전을 모두 깼어요! 이 파티로 1대1 대전을 해요. (서버를 열기 전까지는 연습 상대와 싸워요)<br>') : TS('경쟁전을 모두 깼어요! 이 파티로 다른 플레이어와 1대1 대전을 해요.<br>')) : TS('200층을 모두 돌파했어요! 수고했어요.<br>')) : ''}${run.mode === 'classic' ? TS('일반 모드') : rk ? TS('경쟁전') : TS('엔드리스')} · 도달 <b>${run.wave}</b>층 · ${esc(E.curBiome(run).name)}${run.mode === 'endless' ? TL` · 최고 ${meta.bestEndless}층` : ''}</div>
    <div class="party6">${run.party.map(m => `<div><img class="pix" alt="" src="${spriteURL(m.formId, false, m.shiny)}">${m.shiny >= 2 ? '★' : m.shiny ? '✦' : ''}${esc(E.formOf(m).name)}<br>Lv${m.level}</div>`).join('')}</div>
    <p style="margin:0">${run.tickets ? TL`이번 판에서 뽑기 ${run.tickets}회분을 얻었어요. 타이틀의 뽑기에서 새 스타터를 뽑아보세요!` : TS('이번 판엔 뽑기권을 못 얻었어요. 보상에서 뽑기권을 골라 모아보세요.')}</p>`;
  if (won && run.mode === 'classic') playEnding(run).then(() => show('sEnd'));   // 200층: 엔딩을 먼저
  else show('sEnd');
}

// ---------- 엔딩 (일반 200층) ----------
// 검은 화면에 글 → 밤하늘이 밝아지고 쓰러뜨린 전설이 별자리처럼 → 동료들이 왼쪽에서 걸어 들어와 한 줄로 → 불꽃놀이 → '끝'.
// 아무 데나 누르면 바로 끝 장면으로, '계속'을 누르면 결과 화면. 그림은 그대로 쓰고(동작 프레임 안 씀) 통째로 걷기·뛰기만 해요.
const ED_T = { l1: 400, sky: 2200, l2: 2700, star: 3000, walk: 4200, step: 300, wdur: 1500, fire: 7000, end: 8200, btn: 9000 };
function playEnding(r) {
  return new Promise(done => {
    const cv = $('edCv'), cx = cv.getContext('2d'), box = $('sEnding'), txt = $('edText'), go = $('edGo'), fin = $('edEnd');
    const legM = r.enemy && r.enemy[0] && FORMS[r.enemy[0].formId] ? r.enemy[0] : null;
    const party = r.party.slice(0, 6), lead = E.formOf(party[0]).name, n = party.length;
    const lines = [legM ? TL`마지막 전설 ${E.josa(FORMS[legM.formId].name, '이', '가')} 쓰러졌다.` : TS('마지막 전설이 쓰러졌다.'), TS('200층의 끝, 긴 여행이 끝났다.'), TL`${E.josa(lead, '와', '과')} 동료들, 수고했어!`];
    const lineAt = [ED_T.l1, ED_T.l2, ED_T.walk + ED_T.step * (n - 1) + ED_T.wdur];
    txt.innerHTML = lines.map(t => `<div>${esc(t)}</div>`).join('');
    $('edNth').textContent = TL`${meta.wins || 1}번째 엔딩`;
    fin.classList.remove('on'); go.classList.remove('on');
    const rnd = (a, b) => a + Math.random() * (b - a);
    const stars = Array.from({ length: 110 }, () => ({ x: Math.random(), y: Math.random() * 0.72, s: Math.random() < 0.15 ? 2 : 1, ph: rnd(0, 6.3) }));
    const sprs = party.map(m => sprite(m.formId, m.shiny)), legS = legM ? sprite(legM.formId, legM.shiny) : null;
    let t0 = performance.now(), skip = 0, raf = 0, sparks = [], nextFire = ED_T.fire, shoot = null, bgm = false, pops = 0;
    const T = () => performance.now() - t0 + skip;
    const ease = k => 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 3);
    function fire(W, H) {
      const x = rnd(0.15, 0.85) * W, y = rnd(0.1, 0.36) * H, pal = [['#f2c230', '#fff0a0'], ['#ff7aa8', '#ffd0e0'], ['#5fd3ff', '#d0f4ff'], ['#7dff9a', '#e0ffe6'], ['#c69cff', '#efe0ff']][Math.floor(rnd(0, 5))];
      for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2 + rnd(-0.05, 0.05), v = rnd(70, 120) * (i % 3 ? 1 : 0.6); sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: T(), life: rnd(1100, 1700), c: pal[i % 2], sz: i % 4 ? 3 : 2 }); }
      sparks.push({ x, y, vx: 0, vy: 0, t: T(), life: 220, c: '#ffffff', flash: 1 });
      if (pops++ < 12) SFX.play('pop');
    }
    function frame() {
      if (!box.classList.contains('on')) return;
      const t = T(), dpr = window.devicePixelRatio || 1, W = box.clientWidth, H = box.clientHeight;
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
      cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.imageSmoothingEnabled = false;
      cx.fillStyle = '#05040c'; cx.fillRect(0, 0, W, H);
      // 밤하늘
      const sa = ease((t - ED_T.sky) / 1500);
      if (sa > 0) {
        cx.globalAlpha = sa; const g = cx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0b0820'); g.addColorStop(0.6, '#22184a'); g.addColorStop(1, '#3a2a62'); cx.fillStyle = g; cx.fillRect(0, 0, W, H);
        for (const s of stars) { cx.globalAlpha = sa * (0.45 + 0.55 * Math.abs(Math.sin(t / 700 + s.ph))); cx.fillStyle = s.s > 1 ? '#fff6d0' : '#cfd6ff'; cx.fillRect(Math.round(s.x * W), Math.round(s.y * H), s.s * 2, s.s * 2); }
        cx.globalAlpha = sa; const mx = Math.round(W * 0.8), my = Math.round(H * 0.1);   // 도트 초승달
        for (let yy = -12; yy <= 12; yy += 2) for (let xx = -12; xx <= 12; xx += 2) { const a = xx * xx + yy * yy <= 144, b = (xx - 6) * (xx - 6) + (yy + 3) * (yy + 3) <= 110; if (a && !b) { cx.fillStyle = xx < -6 ? '#fff3c8' : '#f2dc9a'; cx.fillRect(mx + xx, my + yy, 2, 2); } }
        // 별똥별
        if (!shoot && Math.random() < 0.006) shoot = { x: rnd(0.2, 0.9) * W, y: rnd(0.04, 0.25) * H, t };
        if (shoot) { const k = (t - shoot.t) / 700; if (k > 1) shoot = null; else for (let i = 0; i < 8; i++) { cx.globalAlpha = sa * (1 - k) * (1 - i / 8); cx.fillStyle = '#ffffff'; cx.fillRect(Math.round(shoot.x - k * 120 - i * 4), Math.round(shoot.y + k * 50 + i * 1.7), 2, 2); } }
        // 쓰러뜨린 전설이 별자리처럼
        const la = ease((t - ED_T.star) / 1500);
        if (legS && la > 0) { const sz = Math.min(W * 0.55, 200); cx.save(); cx.globalAlpha = la * (0.13 + 0.05 * Math.sin(t / 600)); cx.globalCompositeOperation = 'lighter'; cx.drawImage(legS.white, Math.round(W / 2 - sz / 2), Math.round(H * 0.2), sz, sz); cx.restore(); }
        // 언덕
        const gy = Math.round(H * 0.78); cx.globalAlpha = sa; cx.fillStyle = '#120d22'; cx.fillRect(0, gy, W, H - gy); cx.fillStyle = '#2e2550'; cx.fillRect(0, gy, W, 3);
        for (let x = 0; x < W; x += 6) { const hgt = 2 + ((x * 7) % 5); cx.fillRect(x, gy - hgt, 2, hgt); }
        // 동료들이 걸어 들어와요
        const slot = Math.min(110, (W - 16) / Math.max(1, n)), sz = Math.round(Math.min(100, slot * 1.18));
        sprs.forEach((S, i) => {
          const st = ED_T.walk + ED_T.step * i, k = (t - st) / ED_T.wdur; if (k <= 0) return;
          const tx = W / 2 + (i - (n - 1) / 2) * slot, x = -sz + (tx + sz) * ease(k), walking = k < 1;
          const y = gy - sz * 0.94 - (walking ? Math.abs(Math.sin(k * Math.PI * 7)) * 5 : Math.max(0, Math.sin(t / 380 + i * 1.3)) * 1.5);
          cx.globalAlpha = sa * 0.35; cx.fillStyle = '#000'; cx.fillRect(Math.round(x - sz * 0.22), gy - 2, Math.round(sz * 0.44), 3);
          cx.globalAlpha = sa; cx.save(); cx.translate(Math.round(x + sz / 2), Math.round(y)); cx.scale(-1, 1); cx.drawImage(S.frames[0], 0, 0, sz, sz); cx.restore();
        });
        // 불꽃놀이
        if (t > nextFire) { fire(W, H); nextFire = t + rnd(420, 900); }
        sparks = sparks.filter(p => t - p.t < p.life);
        for (const p of sparks) {
          const k = (t - p.t) / 1000, a = 1 - (t - p.t) / p.life; cx.globalAlpha = Math.max(0, a) * sa;
          if (p.flash) { cx.fillStyle = p.c; const rr = 6 + k * 40; cx.fillRect(Math.round(p.x - rr / 2), Math.round(p.y - rr / 2), Math.round(rr), Math.round(rr)); continue; }
          const px = p.x + p.vx * k * (1 - k * 0.35), py = p.y + p.vy * k * (1 - k * 0.35) + 26 * k * k;   // 퍼지다 느려지고 살짝 떨어져요 + 꼬리
          cx.fillStyle = p.c; cx.fillRect(Math.round(px), Math.round(py), p.sz, p.sz);
          cx.globalAlpha *= 0.4; cx.fillRect(Math.round(px - p.vx * 0.04), Math.round(py - p.vy * 0.04), 2, 2);
        }
        cx.globalAlpha = 1;
      }
      if (!bgm && t > ED_T.sky) { bgm = true; SFX.bgm('title'); }
      lineAt.forEach((at, i) => { const el = txt.children[i]; if (el) { el.classList.toggle('on', t > at); el.classList.toggle('dim', i < 2 && t > lineAt[2]); } });
      fin.classList.toggle('on', t > ED_T.end); go.classList.toggle('on', t > ED_T.btn);
      raf = requestAnimationFrame(frame);
    }
    box.onpointerdown = e => { if (e.target === go) return; const t = T(); if (t < ED_T.btn) skip += ED_T.btn - t; };   // 누르면 바로 끝 장면
    go.onclick = () => { SFX.play('select'); cancelAnimationFrame(raf); box.onpointerdown = null; go.onclick = null; done(); };
    show('sEnding'); raf = requestAnimationFrame(frame);
  });
}
$('bAgain').onclick = () => { startKind = run && run.mode === 'ranked' ? 'ranked' : 'adv'; picks = picks.filter(lineUnlocked); infoLine = picks[0] != null ? picks[0] : START_UNLOCKED[0]; renderModes(); renderFilters(); renderStart(); show('sStart'); SFX.bgm('title'); };
$('bHome').onclick = () => { renderTitle(); show('sTitle'); SFX.bgm('title'); };
// 1대1 대전 시작: 서버가 있으면 이 파티를 확인받는 대로 바로 상대 찾기, 없으면 이 파티로 연습 상대와 바로
$('bRankGo').onclick = async () => {
  SFX.play('select'); const practice = !rankUrl() || (savedRankRun() && savedRankRun().practice);
  openRank();
  if (practice) return startPractice();
  for (let i = 0; i < 60 && !(NET.me && NET.me.hasTeam); i++) { await new Promise(r => setTimeout(r, 250)); if (!$('sRank').classList.contains('on')) return; }
  if (NET.me && NET.me.hasTeam && $('sRank').classList.contains('on')) startQueue();
};


// ---------- 뽑기: 자판기 ----------
const gcv = $('gCv'), gcx = gcv.getContext('2d');
let gDim = { W: 120, H: 140, s: 3 }, gAnim = null, gSlots = [];
const GRADE_NAMES = GACHA_GRADES.map(g => g.name);
const GRADE_CAP = ['#c8ccd6', '#5fd38a', '#5aa8f0', '#b36cf0', '#f2c230'];   // 어두운 화면에서 잘 보이는 등급 색
const GRADE_SPARK = [['#c8ccd6', '#ffffff'], ['#5fd38a', '#c8ffd8', '#ffffff'], ['#5aa8f0', '#c8e6ff', '#ffffff'], ['#b36cf0', '#e6c8ff', '#ff9ad6', '#ffffff'],
  ['#e0544c', '#f2c230', '#fff0a0', '#5fd38a', '#3d8fe0', '#b36cf0', '#ffffff']];   // 전설은 무지개
// 뽑기 연출 시간표(ms): 뽑기권 넣기 → 번호 누르기 → 나선이 돌아 상자가 밀려 나옴 → 쿵! 떨어짐 → 꺼내는 곳이 빛남 → 가운데로 떠올라 커짐 → 펑! → 결과 카드
const GT = { insert: 450, keys: 900, coil: 1200, fall: 1500, glow: 1850, rise: 2400, pop: 2420, end: 2850 };
const BOX_COLS = ['#e0544c', '#3d8fe0', '#f2c230', '#5fd38a', '#e477b4', '#9b59d6', '#f08a3a', '#4fd6c0'];
const shadeHex = (h, f) => '#' + [1, 3, 5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(h.slice(i, i + 2), 16) * f))).toString(16).padStart(2, '0')).join('');
function fitGacha() { const d = fitCanvas(gcv, $('gStage'), 130); if (d) { gDim = d; if (gSlots.W !== d.W || gSlots.H !== d.H) seedSlots(); } }
// 자판기 크기: 화면에 맞춰 정하고, 부품끼리 겹치지 않게 칸을 나눠요
function vmLayout() {
  const { W, H } = gDim;
  const mw = Math.min(Math.round(W * 0.82), Math.round(H * 0.6)), mh = Math.min(Math.round(H * 0.8), Math.round(mw * 1.5));
  const floor = Math.round(H * 0.9), x0 = Math.round((W - mw) / 2), y0 = floor - 3 - mh;
  const sign = Math.max(10, Math.round(mh * 0.1)), pw = Math.max(18, Math.round(mw * 0.28));
  const gx = x0 + 4, gy = y0 + sign + 4, gw = mw - pw - 11, gh = Math.round(mh * 0.55);
  const bh = Math.max(9, Math.round(mh * 0.13)), by = gy + gh + 5;
  const rows = gh >= 66 ? 4 : 3, cols = 3, cw = gw / cols, ch = gh / rows, bs = Math.max(7, Math.min(Math.floor(cw) - 6, Math.floor(ch) - 7));
  return { W, H, mw, mh, floor, x0, y0, sign, pw, gx, gy, gw, gh, bx: gx, by, bw: gw, bh, px: x0 + mw - pw - 3, rows, cols, cw, ch, bs };
}
function seedSlots() {
  const L = vmLayout(), rng = mulberry32(7);
  gSlots = []; gSlots.W = gDim.W; gSlots.H = gDim.H;
  for (let r = 0; r < L.rows; r++) for (let k = 0; k < L.cols; k++) gSlots.push({ r, k, col: BOX_COLS[Math.floor(rng() * BOX_COLS.length)] });
}
// 선물 상자 (아래 가운데 기준). lid = 뚜껑이 위로 떨어진 거리
function giftBox(c, x, bottom, s, col, lid = 0, alpha = 1) {
  const lh = Math.max(2, Math.round(s * 0.3)), bw = s, l = Math.round(x - bw / 2), bt = Math.round(bottom - (s - lh));
  const dk = shadeHex(col, 0.65), rb = Math.max(1, Math.round(s / 6)), rx = Math.round(x - rb / 2);
  c.globalAlpha = alpha;
  c.fillStyle = '#1b1726'; c.fillRect(l - 1, bt - 1, bw + 2, s - lh + 2);
  c.fillStyle = col; c.fillRect(l, bt, bw, s - lh); c.fillStyle = dk; c.fillRect(l + bw - Math.max(1, Math.round(s / 7)), bt, Math.max(1, Math.round(s / 7)), s - lh);
  c.fillStyle = '#fff6e0'; c.fillRect(rx, bt, rb, s - lh);
  const lt = Math.round(bt - lh - lid);
  c.fillStyle = '#1b1726'; c.fillRect(l - 2, lt - 1, bw + 4, lh + 2);
  c.fillStyle = shadeHex(col, 1.15); c.fillRect(l - 1, lt, bw + 2, lh); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(l - 1, lt, bw + 2, 1);
  c.fillStyle = '#fff6e0'; c.fillRect(rx, lt, rb, lh);
  if (s >= 16) { c.fillStyle = '#fff6e0'; c.fillRect(rx - rb * 2, lt - rb * 2, rb * 2, rb * 2); c.fillRect(rx + rb, lt - rb * 2, rb * 2, rb * 2); c.fillStyle = '#1b1726'; c.fillRect(rx, lt - rb, rb, rb); }
  c.globalAlpha = 1;
}
// 뒤에서 도는 빛줄기
function gRays(c, x, y, len, n, rot, col, alpha) {
  if (alpha <= 0) return;
  c.save(); c.globalAlpha = alpha; c.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const a0 = rot + i * Math.PI * 2 / n, a1 = a0 + Math.PI / n * 0.6;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a0) * len, y + Math.sin(a0) * len); c.lineTo(x + Math.cos(a1) * len, y + Math.sin(a1) * len); c.closePath(); c.fill();
  }
  c.restore();
}
function drawGacha(t) {
  const { W, H } = gDim, c = gcx; c.imageSmoothingEnabled = false;
  const img = c.createImageData(W, H), d = img.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sx = Math.abs(x - W / 2) / (W * (0.2 + y / H * 0.35)), spot = y < H * 0.9 && sx < 1 && dither(x, y, (1 - sx) * 0.35);
    const col = y > H * 0.9 ? (spot ? [74, 62, 104] : [43, 38, 64]) : (spot ? [61, 54, 88] : [27, 23, 38]);
    const i = (y * W + x) * 4; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  const a = gAnim, e = a ? (a.at != null ? a.at : t - a.t0) : 1e9, fx = cfg.fx, best = a ? a.best : 0, gc = GRADE_CAP[best];   // a.at: 테스트에서 연출 시각을 고정
  // 쿵! 떨어질 때와 펑! 할 때 흔들려요
  let ox = 0, oy = 0;
  if (a && fx && e >= GT.fall && e < GT.fall + 200) oy = Math.round(Math.sin((e - GT.fall) / 16) * 2 * (1 - (e - GT.fall) / 200));
  if (a && fx && e >= GT.pop && e < GT.pop + 260) ox = Math.round(Math.sin(t / 14) * 3 * (1 - (e - GT.pop) / 260));
  const L0 = vmLayout(), L = { ...L0, x0: L0.x0 + ox, y0: L0.y0 + oy, gx: L0.gx + ox, gy: L0.gy + oy, bx: L0.bx + ox, by: L0.by + oy, px: L0.px + ox };
  const { x0, y0, mw, mh, sign, pw, gx, gy, gw, gh, bx, by, bw, bh, px } = L;
  // 그림자 · 다리
  c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x0 - 2, L0.floor, mw + 4, 3);
  c.fillStyle = '#1b1726'; c.fillRect(x0 + 3, y0 + mh, 5, L0.floor - y0 - mh); c.fillRect(x0 + mw - 8, y0 + mh, 5, L0.floor - y0 - mh);
  // 몸통 (청록)
  c.fillStyle = '#1b1726'; c.fillRect(x0 - 1, y0 - 1, mw + 2, mh + 2);
  c.fillStyle = '#2a9c8c'; c.fillRect(x0, y0, mw, mh);
  c.fillStyle = '#4fd6c0'; c.fillRect(x0, y0, 2, mh); c.fillRect(x0, y0, mw, 1);
  c.fillStyle = '#1d6f64'; c.fillRect(x0 + mw - 3, y0, 3, mh); c.fillRect(x0, y0 + mh - 3, mw, 3);
  // 간판: 노란 판 + 깜빡이는 전구 (좋은 등급이 나오면 그 색으로)
  const sx0 = x0 + 3, sy0 = y0 + 3, sw = mw - 6, sh = sign - 2;
  c.fillStyle = '#1b1726'; c.fillRect(sx0 - 1, sy0 - 1, sw + 2, sh + 2);
  c.fillStyle = '#f2c230'; c.fillRect(sx0, sy0, sw, sh); c.fillStyle = '#fff0a0'; c.fillRect(sx0, sy0, sw, 1); c.fillStyle = '#b58612'; c.fillRect(sx0, sy0 + sh - 1, sw, 1);
  const hot = a && best >= 3 && e > GT.insert && e < GT.rise, bulbs = Math.floor((sw - 2) / 4);
  for (let i = 0; i < bulbs; i++) {
    const on = (i + Math.floor(t / (hot ? 70 : 220))) % 3 === 0;
    c.fillStyle = on ? (hot ? (best === 4 ? GRADE_SPARK[4][i % 6] : gc) : '#ffffff') : '#e0544c';
    c.fillRect(sx0 + 2 + i * 4, sy0 + 1, 2, 1); c.fillRect(sx0 + 2 + i * 4, sy0 + sh - 2, 2, 1);
  }
  // 간판 가운데: 작은 선물 상자 세 개
  [-1, 0, 1].forEach(k => giftBox(c, Math.round(x0 + mw / 2 + k * (sh + 3)), sy0 + sh - 3, Math.max(5, sh - 6), ['#3d8fe0', '#e0544c', '#5fd38a'][k + 1]));
  // 유리창 + 진열대
  c.fillStyle = '#1b1726'; c.fillRect(gx - 1, gy - 1, gw + 2, gh + 2);
  c.fillStyle = '#14263f'; c.fillRect(gx, gy, gw, gh); c.fillStyle = '#1b3354'; c.fillRect(gx, gy, gw, Math.round(gh * 0.5));
  const sel = a ? a.sel : -1;
  for (const sl of gSlots) {
    const shelfY = Math.round(gy + (sl.r + 1) * L.ch) - 3, cx = Math.round(gx + (sl.k + 0.5) * L.cw);
    c.fillStyle = '#8a8f99'; c.fillRect(gx, shelfY, gw, 2); c.fillStyle = '#c8ccd6'; c.fillRect(gx, shelfY, gw, 1);
    // 나선(코일): 선반 앞쪽 점선이 돌아가요
    const turning = gSlots.indexOf(sl) === sel && e >= GT.keys && e < GT.fall;
    c.fillStyle = '#d9dde6';
    for (let j = -Math.floor(L.bs / 2); j < Math.ceil(L.bs / 2); j += 2) if ((j + (turning ? Math.floor(t / 60) : 0)) % 4 === 0) c.fillRect(cx + j, shelfY + 1, 1, 1);
    if (gSlots.indexOf(sl) === sel && e >= GT.keys) continue;   // 뽑히는 상자는 따로 그려요
    giftBox(c, cx, shelfY - 1, L.bs, sl.col);
  }
  // 뽑히는 상자: 번호를 누르면 테두리가 빛나고(좋은 등급이면 그 색), 나선이 돌면 앞으로 밀려 떨어져요
  if (a && sel >= 0) {
    const sl = gSlots[sel], shelfY = Math.round(gy + (sl.r + 1) * L.ch) - 3, cx = Math.round(gx + (sl.k + 0.5) * L.cw);
    if (e >= GT.insert && e < GT.coil) {
      const lit = best >= 2 && e > GT.insert + 200 ? gc : '#ffffff', pulse = 0.5 + 0.5 * Math.abs(Math.sin(t / 80));
      c.globalAlpha = pulse; c.fillStyle = lit; c.fillRect(cx - L.bs / 2 - 3, shelfY - L.bs - 3, L.bs + 6, 1); c.fillRect(cx - L.bs / 2 - 3, shelfY, L.bs + 6, 1); c.fillRect(cx - L.bs / 2 - 3, shelfY - L.bs - 3, 1, L.bs + 4); c.fillRect(cx + L.bs / 2 + 2, shelfY - L.bs - 3, 1, L.bs + 4); c.globalAlpha = 1;
    }
    if (e < GT.coil) giftBox(c, cx + (e >= GT.keys ? Math.round(Math.sin(t / 30)) : 0), shelfY - 1, L.bs, sl.col);
    else if (e < GT.fall) {
      const q = (e - GT.coil) / (GT.fall - GT.coil), yb = shelfY - 1 + (by + bh - 3 - (shelfY - 1)) * q * q;
      c.save(); c.beginPath(); c.rect(gx, gy, gw, gh); c.clip();   // 유리창 안에서만 보이고, 아래로 빠지면 꺼내는 곳으로
      giftBox(c, cx, Math.round(yb), L.bs, sl.col); c.restore();
    }
  }
  // 유리 반사
  c.globalAlpha = 0.18; c.fillStyle = '#ffffff';
  for (let j = 0; j < Math.min(gw, gh) * 0.8; j++) { c.fillRect(gx + 4 + j, gy + gh - 6 - j, 1, 1); c.fillRect(gx + 9 + j, gy + gh - 6 - j, 1, 1); }
  c.globalAlpha = 1;
  // 꺼내는 곳: 덮개 + 떨어진 뒤 그 등급 색 빛이 새어 나와요
  c.fillStyle = '#1b1726'; c.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
  c.fillStyle = '#0b0812'; c.fillRect(bx, by, bw, bh);
  const flapH = Math.round(bh * 0.55);
  c.fillStyle = '#6d7280'; c.fillRect(bx + 1, by + 1, bw - 2, flapH); c.fillStyle = '#9aa0ad'; c.fillRect(bx + 1, by + 1, bw - 2, 1); c.fillStyle = '#4a4f5c'; c.fillRect(bx + 1, by + flapH, bw - 2, 1);
  if (a && e >= GT.fall && e < GT.rise) {
    const k = Math.min(1, (e - GT.fall) / 250), pulse = 0.55 + 0.45 * Math.abs(Math.sin(t / 70));
    c.globalAlpha = k * pulse; c.fillStyle = gc; c.fillRect(bx + 1, by + flapH + 1, bw - 2, bh - flapH - 2);
    gRays(c, bx + bw / 2, by + flapH + 2, bh * 1.6, 9, -Math.PI / 2 - 0.9 + Math.sin(t / 300) * 0.1, gc, 0.2 * k);
    c.globalAlpha = 1;
    for (let i = 0; i < 10; i++) { const ph = ((t / 700) + i / 10) % 1, x = bx + 3 + ((i * 37) % (bw - 6)), y = by + flapH - ph * bh * 1.4; c.globalAlpha = (1 - ph) * k; c.fillStyle = GRADE_SPARK[best][i % GRADE_SPARK[best].length]; c.fillRect(Math.round(x), Math.round(y), 1, 1); }
    c.globalAlpha = 1;
  }
  // 오른쪽 판: 화면 · 뽑기권 넣는 곳 · 번호판 · 버튼 · 돈 나오는 곳
  c.fillStyle = '#1b1726'; c.fillRect(px - 1, gy - 1, pw + 2, by + bh - gy + 2);
  c.fillStyle = '#d9dde6'; c.fillRect(px, gy, pw, by + bh - gy); c.fillStyle = '#ffffff'; c.fillRect(px, gy, pw, 1); c.fillStyle = '#9aa0ad'; c.fillRect(px + pw - 1, gy, 1, by + bh - gy);
  const dW = pw - 6, dH = Math.max(6, Math.round(gh * 0.12));
  c.fillStyle = '#1b1726'; c.fillRect(px + 3, gy + 3, dW, dH); c.fillStyle = '#123a24'; c.fillRect(px + 4, gy + 4, dW - 2, dH - 2);
  const blink = Math.floor(t / 400) % 2 === 0;
  c.fillStyle = '#5fd38a';
  if (a && e < GT.fall) { const n = Math.min(3, Math.floor(Math.max(0, e - GT.insert) / 150)); for (let i = 0; i < n; i++) c.fillRect(px + 6 + i * 4, gy + 4 + Math.floor((dH - 2) / 2) - 1, 2, 2); }
  else if (blink) for (let i = 0; i < 3; i++) c.fillRect(px + 6 + i * 4, gy + 4 + Math.floor((dH - 2) / 2) - 1, 2, 1);
  const slotY = gy + dH + 7;
  c.fillStyle = '#b58612'; c.fillRect(px + 4, slotY - 1, pw - 8, 4); c.fillStyle = '#1b1726'; c.fillRect(px + 5, slotY, pw - 10, 2);
  const kS = Math.max(3, Math.floor((pw - 10) / 3) - 1), kx0 = Math.round(px + (pw - (kS * 3 + 4)) / 2), ky0 = slotY + 6;
  for (let i = 0; i < 9; i++) {
    const kx = kx0 + (i % 3) * (kS + 2), ky = ky0 + Math.floor(i / 3) * (kS + 1);
    const press = a && e >= GT.insert && e < GT.keys && [4, 1, 7][Math.min(2, Math.floor((e - GT.insert) / 150))] === i && (e - GT.insert) % 150 < 100;
    c.fillStyle = '#1b1726'; c.fillRect(kx - 1, ky - 1, kS + 2, kS + 1); c.fillStyle = press ? '#fff0a0' : '#f4f6fa'; c.fillRect(kx, ky, kS, kS - 1);
  }
  const btY = ky0 + 3 * (kS + 1) + 3, lit = a && e >= GT.keys - 120 && e < GT.fall;
  c.fillStyle = '#1b1726'; c.fillRect(px + 4, btY - 1, pw - 8, 6); c.fillStyle = lit ? (best >= 2 ? gc : '#ff8a7a') : '#e0544c'; c.fillRect(px + 5, btY, pw - 10, 4); c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(px + 5, btY, pw - 10, 1);
  c.fillStyle = '#1b1726'; c.fillRect(px + Math.round(pw / 2) - 4, by + 2, 8, Math.max(4, bh - 5)); c.fillStyle = '#3a3448'; c.fillRect(px + Math.round(pw / 2) - 3, by + 3, 6, Math.max(2, bh - 7));
  // 뽑기권이 옆에서 들어가요
  if (a && e < GT.insert) {
    const q = e / GT.insert, tx = Math.round(W + 4 + (px + pw / 2 - 3 - W - 4) * Math.min(1, q * 1.25)), tc = ['#6fd6c0', '#9b59d6', '#f2c230'][[1, 5, 10].indexOf(a.n)] || '#6fd6c0';
    c.fillStyle = '#1b1726'; c.fillRect(tx - 1, slotY - 3, 8, 6); c.fillStyle = tc; c.fillRect(tx, slotY - 2, 6, 4); c.fillStyle = '#ffffff'; c.fillRect(tx, slotY - 2, 6, 1);
  }
  // 반짝이 배경
  for (let i = 0; i < 8; i++) if ((Math.floor(t / 300) + i) % 4 === 0) { const x = (i * 37 + 11) % W, y = (i * 23 + 7) % Math.max(10, y0 - 2); c.fillStyle = '#fff0a0'; c.fillRect(x - 1, y, 3, 1); c.fillRect(x, y - 1, 1, 3); }
  if (!a) return;
  // 화면이 어두워지고(자판기는 뒤로 숨어요), 상자가 가운데로 떠올라 커지며 빛줄기가 돌아요
  const mx = Math.round(W / 2), my = Math.round(H * 0.46), R = Math.max(14, Math.round(Math.min(W, H) * 0.24));
  const dim = e < GT.glow ? 0 : e < GT.rise ? (e - GT.glow) / (GT.rise - GT.glow) : 1;
  if (dim > 0) { c.globalAlpha = 0.9 * dim; c.fillStyle = '#0e0b16'; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
  if (e >= GT.glow && e < GT.pop) {
    const q = Math.min(1, (e - GT.glow) / (GT.rise - GT.glow - 120)), qe = 1 - (1 - q) ** 3;
    const wob = e > GT.rise - 300 ? Math.round(Math.sin(t / 22) * 2) : 0;
    const x = bx + bw / 2 + (mx - bx - bw / 2) * qe + wob, yb = by + bh / 2 + (my + R / 2 - by - bh / 2) * qe, s = Math.round(L0.bs + (R - L0.bs) * qe);
    gRays(c, x, yb - s / 2, Math.max(W, H), best === 4 ? 16 : 12, t / 900, gc, 0.3 * qe);
    if (best === 4) gRays(c, x, yb - s / 2, Math.max(W, H), 16, -t / 700, '#ffffff', 0.14 * qe);
    c.save(); c.globalAlpha = 0.5 + 0.3 * Math.sin(t / 70); c.globalCompositeOperation = 'lighter'; const gs = Math.round(s * 1.4); c.drawImage(glowSprite(gc, gs), Math.round(x - gs), Math.round(yb - s / 2 - gs)); c.restore();
    giftBox(c, Math.round(x), Math.round(yb), s, gc);
  }
  // 펑! 뚜껑이 날아가고 반짝이가 사방으로 튀어요
  if (e >= GT.pop) {
    const k = (e - GT.pop) / 1000;
    gRays(c, mx, my, Math.max(W, H), best === 4 ? 16 : 12, t / 900, gc, Math.max(0, 0.32 - k * 0.5));
    if (k < 0.45) giftBox(c, mx, my + R / 2, R, gc, Math.round(k * R * 6), Math.max(0, 1 - k * 2.3));
    for (const p of a.parts) {
      if (k > p.life) continue;
      const dist = k * p.v * 120, x = mx + Math.cos(p.a) * dist, y = my + Math.sin(p.a) * dist + 70 * k * k;
      c.globalAlpha = Math.max(0, 1 - k / p.life); c.fillStyle = p.c;
      if (p.s > 1) { c.fillRect(Math.round(x) - 1, Math.round(y), 3, 1); c.fillRect(Math.round(x), Math.round(y) - 1, 1, 3); } else c.fillRect(Math.round(x), Math.round(y), 1 + (p.i % 2), 1 + (p.i % 2));
    }
    c.globalAlpha = 1;
    if (fx && e < GT.pop + 280) { c.globalAlpha = 0.95 * (1 - (e - GT.pop) / 280); c.fillStyle = best === 4 ? '#fff4c8' : best === 3 ? '#f3dcff' : '#ffffff'; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
    if (best === 4 && e < GT.pop + 600) { const rr = Math.round(R / 2 + (e - GT.pop) / 600 * W * 0.7); c.globalAlpha = 1 - (e - GT.pop) / 600; GRADE_SPARK[4].slice(0, 6).forEach((col, i) => { c.strokeStyle = col; c.lineWidth = 1; c.beginPath(); c.arc(mx, my, rr + i * 2, 0, Math.PI * 2); c.stroke(); }); c.globalAlpha = 1; }
  }
}
function renderGacha() {
  $('gOwned').textContent = meta.unlocked.filter(id => LINES[id]).length; $('gTot').textContent = LINE_LIST.length;
  $('gOdds').innerHTML = `${GACHA_GRADES.map(G => `<b style="color:${G.color}">${G.name} ${G.odds}%</b>`).join(' · ')} <u>▸</u>`;
  const T = meta.tickets;
  $('tix').innerHTML = TL`<div><img class="pix" alt="" src="${iconURL('ticket1')}"><b>${T.t1}</b>1회권</div><div><img class="pix" alt="" src="${iconURL('ticket5')}"><b>${T.t5}</b>5회권</div><div><img class="pix" alt="" src="${iconURL('ticket10')}"><b>${T.t10}</b>10회권</div>
`;
  $('g1').disabled = !T.t1 || !!gAnim; $('g5').disabled = !T.t5 || !!gAnim; $('g10').disabled = !T.t10 || !!gAnim;
}
// 확률표: 등급마다 확률·캐릭터 수·한 캐릭터가 나올 확률. 빈 등급은 바로 아래 등급으로 내려가요
function gachaPools() { return GRADE_NAMES.map((_, g) => LINE_LIST.filter(L => lineGrade(L) === g)); }
function gachaEffOdds() {
  const pools = gachaPools(), eff = GACHA_ODDS.slice();
  for (let g = eff.length - 1; g > 0; g--) if (!pools[g].length) { eff[g - 1] += eff[g]; eff[g] = 0; }
  return eff.map(v => +v.toFixed(2));
}
function openGachaOdds() {
  const pools = gachaPools(), eff = gachaEffOdds();
  openSheet(TL`<h3>뽑기 확률</h3>
    <table class="gOddT"><tr><th>등급</th><th>확률</th><th>캐릭터</th><th>한 캐릭터</th></tr>
    ${GACHA_GRADES.map((G, g) => TL`<tr><td><span class="gtg" style="background:${G.color}">${G.name}</span></td><td><b>${G.odds}%</b></td><td>${pools[g].length}종 <small>코스트 ${G.cost}</small></td><td>${pools[g].length ? (eff[g] / pools[g].length).toFixed(2) + '%' : '-'}</td></tr>`).join('')}</table>
    ${pools.some((p, g) => !p.length && GACHA_ODDS[g]) ? TL`<p class="dim">${GRADE_NAMES.filter((_, g) => !pools[g].length).join('·')} 캐릭터가 아직 없어서, 그 등급이 뽑히면 한 단계 아래 등급 캐릭터가 나와요.</p>` : ''}
    <p class="dim">처음 나온 캐릭터는 스타터로 해금돼요. 나올 때마다 <b>그 캐릭터의 강화석 ${E.BAL.stones.base}개</b> (반짝이 이로치 ${E.BAL.stones.sparkle}개 · 색까지 다른 이로치 ${E.BAL.stones.color}개).</p>
    <button class="pb dk nt" id="pClose" style="width:100%">닫기</button>`);
  $('pClose').onclick = closeSheet;
}
$('gOdds').onclick = () => { SFX.play('select'); openGachaOdds(); };
function rollGrade(rng) { let r = rng() * 100; for (let g = GACHA_ODDS.length - 1; g > 0; g--) { if (r < GACHA_ODDS[g]) return g; r -= GACHA_ODDS[g]; } return 0; }
// 뽑기 주사위: 이 기록의 씨앗(gs)과 뽑은 횟수(gn)로만 정해요. 백업을 되돌리거나 앱을 꺼도 같은 순서라 '좋은 게 나올 때까지 되돌리기'가 안 돼요
const gachaRng = () => mulberry32(seedMix('gacha', meta.gs, meta.gn));
function pull(n) {
  const key = 't' + n; if (gAnim || !(meta.tickets[key] >= 1)) return;
  const rng = gachaRng();
  meta.tickets[key]--; meta.gn++;
  const res = [];
  for (let i = 0; i < n; i++) {
    let g = rollGrade(rng), pool = LINE_LIST.filter(L => lineGrade(L) === g);
    while (!pool.length && g > 0) { g--; pool = LINE_LIST.filter(L => lineGrade(L) === g); }
    const L = pool[Math.floor(rng() * pool.length)];
    const isNew = !meta.unlocked.includes(L.id);
    const shy = E.shinyOf(rng(), E.BAL.gachaShiny);   // 이로치: 1 반짝이 · 2 색까지 (그 캐릭터의 이로치 모습이 풀려요)
    let ready = false, shyNew = 0;
    if (isNew) meta.unlocked.push(L.id);
    // 나올 때마다 그 캐릭터 강화석: 1개 · 반짝이 5개 · 색까지 다른 이로치 10개 (처음 나와도)
    const st = E.stoneYield(L.forms[0].id, shy), was = meta.stones[L.id] || 0;
    meta.stones[L.id] = was + st;
    ready = was < SHINY_COST && was + st >= SHINY_COST && !meta.shinyOpen.includes(L.id);
    if (shy === 2 && !meta.shinyOpen.includes(L.id)) { meta.shinyOpen.push(L.id); shyNew = 2; }
    else if (shy >= 1 && !meta.shinyOpen.includes(L.id) && !meta.sparkOpen.includes(L.id)) { meta.sparkOpen.push(L.id); shyNew = 1; }
    if (shyNew) { addUniq(meta.shinyOn, L.id); meta.shinyLv[L.id] = shyNew; }
    res.push({ L, g, isNew, st, ready, shy, shyNew });
  }
  ledgerOk(); saveMeta();   // 뽑기권·결과를 연출 전에 한 번에 저장 (연출 중에 앱을 꺼도 결과는 그대로)
  const best = Math.max(...res.map(r => r.g)), vr = mulberry32(Date.now() & 0xffff), cols = GRADE_SPARK[best];   // 연출용 (결과와 상관없음)
  const parts = Array.from({ length: [24, 30, 40, 52, 72][best] }, (_, i) => ({ i, a: vr() * Math.PI * 2, v: 0.6 + vr() * 1.2, life: 0.5 + vr() * 0.5, s: vr() < 0.35 ? 2 : 1, c: cols[i % cols.length] }));
  gAnim = { t0: performance.now(), best, res, parts, n, sel: Math.floor(vr() * gSlots.length), timers: [] };
  renderGacha(); $('gRes').classList.remove('on');
  const at = (ms, f) => gAnim.timers.push(setTimeout(f, ms));
  SFX.play('select'); at(GT.insert - 120, () => SFX.play('coin'));
  [0, 150, 300].forEach(d => at(GT.insert + d, () => SFX.play('gKey')));
  at(GT.keys, () => SFX.play('gCrank')); at(GT.keys + 140, () => SFX.play('gCrank'));
  at(GT.fall - 30, () => SFX.play('gDrop'));
  at(GT.glow, () => SFX.play('gRise'));
  at(GT.pop, () => { SFX.play('gPop'); buzz(best === 4 ? 120 : 40); if (best >= 2) at(120, () => SFX.play(best === 4 ? 'gLegend' : 'gEpic')); });
  at(GT.end, finishPull);
}
// 연출을 끝까지 보거나, 화면을 눌러 건너뛰면 결과 카드
function finishPull() {
  if (!gAnim) return;
  const { res, timers } = gAnim; timers.forEach(clearTimeout);
  gAnim = null; showPull(res); renderGacha(); renderTitle();
}
$('gStage').addEventListener('click', e => { if (gAnim && !e.target.closest('#gRes')) finishPull(); });
function showPull(res) {
  const g = $('gRes'), one = res.length === 1, best = Math.max(...res.map(r => r.g));
  g.className = `gRes on gr${best} ${one ? 'one' : ''}`;
  g.innerHTML = TL`<div class="gGrid n${res.length}">${res.map((r, i) => TL`<div class="gCard g${r.g}" data-i="${i}" style="--gc:${GRADE_CAP[r.g]}">
      <div class="gIn"><div class="gBack"><i></i></div>
        <div class="gFront">${r.isNew ? '<span class="nw">NEW</span>' : ''}<img class="pix" alt="" src="${spriteURL(r.L.forms[0].id)}"><span class="gt" style="background:${GACHA_GRADES[r.g].color}">${GRADE_NAMES[r.g]}</span><b>${esc(r.L.forms[0].name)}</b>${r.isNew ? TS('<small class="nwT">새 스타터!</small>') : ''}<small class="dup"><img class="pix" alt="" src="${stoneIcon(r.L.id)}"><span class="lb">강화석 </span>+${r.st}</small>${r.ready ? TS('<small class="rdy">★ 이로치 해방 가능</small>') : ''}</div></div>
      <div class="gBurst"></div></div>`).join('')}</div>
    <div class="gSum">${[res.filter(r => r.isNew).length ? TL`새 스타터 ${res.filter(r => r.isNew).length}` : '', TL`강화석 +${res.reduce((a, r) => a + r.st, 0)}`].filter(Boolean).join(' · ')}</div>
    <div class="gFoot"><button class="pb nt" id="gOpenAll">모두 열기</button><button class="pb go nt" id="gOk">확인</button></div>`;
  const cards = [...g.querySelectorAll('.gCard')], gap = one ? 0 : res.length > 5 ? 170 : 240, timers = [];
  const open = (el, quiet) => {
    if (el.classList.contains('open')) return;
    el.classList.add('open');
    const r = res[+el.dataset.i];
    const nb = [0, 7, 9, 11, 14][r.g] || (r.isNew ? 7 : 0);
    if (nb) el.querySelector('.gBurst').innerHTML = Array.from({ length: nb }, (_, k) => `<i style="--a:${k * 360 / nb}deg;--d:${(k % 3) * 0.05}s;color:${GRADE_SPARK[Math.max(1, r.g)][k % GRADE_SPARK[Math.max(1, r.g)].length]}">★</i>`).join('');
    if (!quiet) SFX.play(r.g === 4 ? 'gLegend' : r.g === 3 ? 'gEpic' : r.g === 2 ? 'sparkle' : r.isNew || r.g === 1 ? 'coin' : 'blip');
    if (cards.every(c => c.classList.contains('open'))) $('gOpenAll').hidden = true;
  };
  cards.forEach((el, i) => { timers.push(setTimeout(() => open(el), 250 + i * gap)); el.onclick = () => open(el); });
  $('gOpenAll').onclick = () => { timers.forEach(clearTimeout); cards.forEach(el => open(el, true)); SFX.play(best === 4 ? 'gLegend' : best === 3 ? 'gEpic' : 'sparkle'); };
  $('gOk').onclick = () => { timers.forEach(clearTimeout); g.classList.remove('on'); };
  if (one) $('gOpenAll').hidden = true;
}
$('g1').onclick = () => pull(1); $('g5').onclick = () => pull(5); $('g10').onclick = () => pull(10);
$('bGacha').onclick = () => { SFX.play('select'); renderGacha(); show('sGacha'); requestAnimationFrame(fitGacha); };
$('bBack2').onclick = () => { if (gAnim) finishPull(); $('gRes').classList.remove('on'); renderTitle(); show('sTitle'); };
{ const ro2 = new ResizeObserver(fitGacha); ro2.observe($('gStage')); }

// ---------- 타이틀 버튼 ----------
function goStart(kind) { startKind = kind === 'ranked' ? 'ranked' : 'adv'; if (meta.mode === 'ranked') { meta.mode = 'classic'; saveMeta(); } picks = picks.filter(id => LINES[id] && lineUnlocked(id)); if (!picks.length) picks = START_UNLOCKED.slice(); SFX.play('select'); renderModes(); renderFilters(); renderStart(); show('sStart'); }
$('bNew').onclick = () => { SFX.play('select'); openSlotPick(); };
$('bLoad').onclick = () => { SFX.play('select'); openLoad(); };
$('bBack1').onclick = () => { if (startKind === 'ranked') return openRank(); renderTitle(); show('sTitle'); };
$('bGo').onclick = () => beginRun();
// ---------- 설정 ----------
const seg = (k, opts, cur) => `<div class="opt3" data-k="${k}">${opts.map(([v, l]) => `<button class="nt ${String(v) === String(cur) ? 'on' : ''}" data-v="${v}">${l}</button>`).join('')}</div>`;
// ---------- 전체화면 ----------
// 브라우저는 누를 때만 전체화면을 허락해요. 켜 둔 사람은 다음에 켰을 때 첫 터치에서 다시 전체화면으로.
// 아이폰 사파리는 페이지 전체화면이 없어서 '홈 화면에 추가'로 안내해요. 아이폰 홈 화면 앱은 이미 꽉 차서 버튼을 숨겨요.
const FS = {
  el: () => document.fullscreenElement || document.webkitFullscreenElement || null,
  can: () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled),
  ios: /iPhone|iPod/.test(navigator.userAgent),
  app: () => { try { return matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true; } catch (e) { return false; } },   // 아이폰 홈 화면 앱·이미 꽉 찬 앱 (안드로이드 앱은 위 상태 막대를 숨길 수 있어서 버튼을 둬요)
  on: () => !!FS.el(),
  show: () => !FS.app() || FS.on(),
  async enter() {
    const d = document.documentElement, f = d.requestFullscreen || d.webkitRequestFullscreen;
    if (!f || !FS.can()) return false;
    try { const r = f.call(d, { navigationUI: 'hide' }); if (r && r.then) await r; } catch (e) { return false; }
    if (!FS.on()) await new Promise(r => setTimeout(r, 250));
    try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('portrait').catch(() => {}); } catch (e) {}
    return FS.on();
  },
  async exit() { const f = document.exitFullscreen || document.webkitExitFullscreen; if (f && FS.el()) { try { const r = f.call(document); if (r && r.then) await r; } catch (e) {} } },
};
async function setFull(want) {
  if (want) {
    if (!(await FS.enter())) { toast(FS.ios ? TS('아이폰은 공유 → 홈 화면에 추가로 열면 꽉 찬 화면이에요') : TS('여기서는 전체화면을 쓸 수 없어요 · 브라우저로 열어 주세요'), true); renderFull(); return false; }
  } else await FS.exit();
  cfg.full = !!want; saveCfg(); renderFull(); return true;
}
const FS_ICON = on => `<svg viewBox="0 0 10 10" width="20" height="20" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true">${on
  ? '<rect x="2" y="0" width="1" height="3"/><rect x="0" y="2" width="3" height="1"/><rect x="7" y="0" width="1" height="3"/><rect x="7" y="2" width="3" height="1"/><rect x="2" y="7" width="1" height="3"/><rect x="0" y="7" width="3" height="1"/><rect x="7" y="7" width="1" height="3"/><rect x="7" y="7" width="3" height="1"/>'
  : '<rect x="0" y="0" width="3" height="1"/><rect x="0" y="0" width="1" height="3"/><rect x="7" y="0" width="3" height="1"/><rect x="9" y="0" width="1" height="3"/><rect x="0" y="9" width="3" height="1"/><rect x="0" y="7" width="1" height="3"/><rect x="7" y="9" width="3" height="1"/><rect x="9" y="7" width="1" height="3"/>'}</svg>`;
function renderFull() {
  const b = $('bFull'); if (!b) return;
  b.hidden = !FS.show(); b.innerHTML = FS_ICON(FS.on()); b.setAttribute('aria-label', FS.on() ? TS('전체화면 끄기') : TS('전체화면'));
  const o = document.querySelector('#sheet .opt3[data-k="full"]');
  if (o) o.querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.v === (FS.on() ? '1' : '0')));
}
$('bFull').onclick = () => { SFX.play('select'); setFull(!FS.on()); };
document.addEventListener('fullscreenchange', renderFull); document.addEventListener('webkitfullscreenchange', renderFull);
if (cfg.full && FS.can() && !FS.app()) document.addEventListener('click', function again() { document.removeEventListener('click', again, true); if (!FS.on()) FS.enter().then(renderFull); }, true);
renderFull();

function openSettings(inBattle) {
  const rows = [
    [TS('소리'), seg('snd', [[2, TS('켬')], [1, TS('효과음만')], [0, TS('끔')]], SFX.mode)],
    [TS('전투 속도'), seg('speed', [[1, TS('1배')], [2, TS('2배')], [3, TS('3배')]], speed)],
    [TS('글자 속도'), seg('text', [['normal', TS('보통')], ['fast', TS('빠름')], ['instant', TS('바로')]], cfg.text)],
    [TS('주사위 연출'), seg('dice', [['full', TS('전부 보기')], ['short', TS('짧게')]], cfg.dice)],
    [TS('화면 흔들림·번쩍임'), seg('fx', [[1, TS('켬')], [0, TS('끔')]], cfg.fx ? 1 : 0)],
    [TS('진동'), seg('vib', [[1, TS('켬')], [0, TS('끔')]], cfg.vib ? 1 : 0)],
    ...(FS.show() ? [[TS('전체화면'), seg('full', [[1, TS('켬')], [0, TS('끔')]], FS.on() ? 1 : 0)]] : []),
    [TS('새 기술 배울 때'), seg('learn', [['good', TS('좋을 때만')], ['ask', TS('늘 묻기')], ['auto', TS('알아서')]], cfg.learn || 'good')],
  ];
  if (!inBattle && I18N.avail().length > 1) rows.unshift([TS('언어') + (I18N.lang === 'en' ? '' : ' · Language'), `<button class="pb nt" id="sLang" style="min-height:34px;padding:2px 12px">${esc((I18N.LANGS.find(x => x[0] === I18N.lang) || I18N.LANGS[0])[1])} ▸</button>`]);   // 언어는 로비에서만 (바꾸면 다시 켜요)
  openSheet(TL`<h3>설정</h3>${inBattle ? '' : ACCT.row()}<div class="setT">${rows.map(([l, h]) => `<div class="setR"><span>${l}</span>${h}</div>`).join('')}</div>
    ${inBattle ? TL`<button class="pb nt" id="sOut" style="width:100%;margin-top:10px">${run && run.mode !== 'ranked' && !run.pvp ? TS('저장하고 나가기') : TS('타이틀로 나가기')}</button><p class="sNote">판은 자동 저장돼요.</p>`
      : TL`<div class="bkRow" style="margin-top:10px"><button class="pb nt" id="sBackup">세이브 백업</button><button class="pb nt" id="sAbout">정보·문의</button></div>
         <button class="pb dk nt" id="sReset" style="width:100%;margin-top:8px">기록 모두 지우기</button><p class="sNote">스타터·최고 기록·뽑기권·진행 중인 판이 모두 지워져요. 지우기 전에 세이브 백업을 해 두세요.</p>`}
    <p class="sNote">도트로그 ${GAME_VER}</p>
    <button class="pb dk nt" id="pClose" style="width:100%">닫기</button>`);
  $('sheet').querySelectorAll('.opt3 button').forEach(b => b.onclick = () => {
    const k = b.parentNode.dataset.k, v = b.dataset.v;
    if (k === 'full') { SFX.play('select'); setFull(v === '1'); return; }
    if (k === 'snd') SFX.setMode(+v);
    else if (k === 'speed') { speed = +v; cfg.speed = speed; renderSpeed(); }
    else if (k === 'fx' || k === 'vib') cfg[k] = v === '1';
    else if (k === 'learn') { cfg.learn = v; if (run && !run.over && !run.pvp) E.setLearnMode(run, v); }
    else cfg[k] = v;
    saveCfg(); SFX.play('select'); if (k === 'vib' && cfg.vib) buzz(30);
    b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
  });
  $('pClose').onclick = () => { SFX.play('back'); closeSheet(); };
  if (inBattle && run && run.pvp) { $('sOut').textContent = TS('항복하기'); $('sOut').nextElementSibling.textContent = TS('항복하면 이번 대전은 진 것으로 해요.'); $('sOut').onclick = () => { closeSheet(); PVP.forfeit(); }; }
  else if (inBattle) $('sOut').onclick = () => { SFX.play('select'); openExitSlot(); };   // 일반·무한 판은 저장할 칸을 고르고 나가요
  else { $('sBackup').onclick = () => { SFX.play('select'); openBackup(); }; $('sAbout').onclick = () => { SFX.play('select'); openAbout(); }; ACCT.bindRow(); if ($('sLang')) $('sLang').onclick = () => { SFX.play('select'); openLang(); }; }
  if (!inBattle) $('sReset').onclick = function () {
    if (!this.dataset.armed) { this.dataset.armed = 1; this.textContent = TS('한 번 더 누르면 지워져요'); this.classList.remove('dk'); this.style.background = 'var(--red)'; this.style.color = '#fff'; SFX.play('error'); return; }
    DotSafe.wipe();
    DotSafe.reloadSoon();
  };
}
// ---------- 언어 고르기: 고르면 저장하고 다시 켜요 (I18N.setLang) ----------
function openLang() {
  openSheet(`<h3>${esc(TS('언어'))} · Language</h3><div class="langL">${I18N.avail().map(([id, nm]) => `<button class="pb nt ${id === I18N.lang ? 'go' : ''}" data-lang="${id}">${esc(nm)}</button>`).join('')}</div>
    <button class="pb dk nt" id="pBack" style="width:100%;margin-top:10px">${esc(TS('돌아가기'))}</button>`);
  $('sheet').querySelectorAll('[data-lang]').forEach(b => b.onclick = () => {
    if (b.dataset.lang === I18N.lang) { SFX.play('back'); openSettings(false); return; }
    SFX.play('select'); $('sheet').querySelectorAll('[data-lang]').forEach(x => { x.disabled = true; });
    I18N.setLang(b.dataset.lang);
  });
  $('pBack').onclick = () => { SFX.play('back'); openSettings(false); };
}
// ---------- 세이브 백업: 코드(글자)나 파일로 꺼내고, 다른 기기·브라우저에서 불러오기 ----------
const fmtDate = t => { const d = new Date(t), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
function backupSummary(p) {
  let m = {}, r = null; try { m = JSON.parse(p.d[SAVE_KEY] || '{}') || {}; } catch (e) {}
  try { r = p.d[RUN_KEY] ? JSON.parse(p.d[RUN_KEY]) : null; } catch (e) {}
  const t = m.tickets || {}, n = (t.t1 || 0) + (t.t5 || 0) * 5 + (t.t10 || 0) * 10;
  return TL`<div class="bkSum"><b>백업한 때</b> ${p.at ? fmtDate(p.at) : '?'} · ${esc(p.ver || '')}<br><b>스타터</b> ${(m.unlocked || []).length}명 · <b>도감</b> 만남 ${(m.seen || []).length}<br>
    <b>최고</b> 일반 ${m.best || 0}층 · 무한 ${m.bestEndless || 0}층 · <b>뽑기</b> ${n}회분<br><b>진행 중인 판</b> ${r && Array.isArray(r.party) ? TL`${(r.wave || 0) + 1}층 (${r.party.length}마리)` : TS('없음')}</div>`;
}
function openBackup() {
  const u = DotSafe.undoInfo();
  openSheet(TL`<h3>세이브 백업</h3>
    <p class="sNote" style="opacity:1">스타터·도감·강화석·뽑기권·설정·진행 중인 판까지 코드 하나로 꺼내요. 폰을 바꾸거나 브라우저·앱 데이터를 지우기 전에 꼭 백업해 두세요.</p>
    <button class="pb go nt" id="bkMake" style="width:100%">백업 코드 만들기</button>
    <div id="bkOut" hidden><textarea class="bkTa nt" id="bkCode" readonly></textarea>
      <div class="bkRow"><button class="pb nt" id="bkCopy">복사하기</button><button class="pb nt" id="bkSave">파일로 저장</button></div>
      <p class="sNote">카톡 '나와의 채팅'이나 메모에 붙여 두면 안전해요.</p></div>
    <div class="bkLine"></div>
    <button class="pb nt" id="bkLoadOpen" style="width:100%">백업 불러오기</button>
    <div id="bkIn" hidden><textarea class="bkTa nt" id="bkPaste" placeholder="DOTROGUE로 시작하는 백업 코드를 붙여 넣어 주세요"></textarea>
      <div class="bkRow"><button class="pb nt" id="bkFile">파일에서 열기</button><button class="pb nt" id="bkCheck">확인</button></div>
      <input type="file" id="bkFileIn" accept=".txt,text/plain" hidden><div id="bkInfo"></div></div>
    ${u ? TL`<button class="pb dk nt" id="bkUndo" style="width:100%;margin-top:8px">불러오기 전으로 되돌리기 (${fmtDate(u.at)})</button>` : ''}
    <button class="pb dk nt" id="pClose" style="width:100%;margin-top:8px">닫기</button>`);
  $('pClose').onclick = () => { SFX.play('back'); openSettings(false); };
  let code = '';
  $('bkMake').onclick = async () => {
    try { code = await DotSafe.exportCode(GAME_VER); } catch (e) { return toast(TS('백업 코드를 만들지 못했어요'), true); }
    $('bkCode').value = code; $('bkOut').hidden = false; SFX.play('select');
  };
  $('bkCopy').onclick = async () => { const ok = await DotSafe.copyText(code); if (!ok) { $('bkCode').select(); } toast(ok ? TS('복사했어요') : TS('코드를 길게 눌러 직접 복사해 주세요'), !ok); };
  $('bkSave').onclick = () => {
    const d = new Date(), p = n => String(n).padStart(2, '0'), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([code], { type: 'text/plain' }));
    a.download = `dotrogue-backup-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.txt`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast(TS('파일로 저장했어요'));
  };
  $('bkLoadOpen').onclick = () => { $('bkIn').hidden = false; $('bkPaste').focus(); };
  $('bkFile').onclick = () => $('bkFileIn').click();
  $('bkFileIn').onchange = async ev => { const f = ev.target.files && ev.target.files[0]; if (!f) return; if (f.size > 2e6) return toast(TS('파일이 너무 커요'), true); $('bkPaste').value = await f.text(); $('bkCheck').click(); };
  $('bkCheck').onclick = async () => {
    let p; try { p = await DotSafe.readCode($('bkPaste').value); } catch (e) { $('bkInfo').innerHTML = `<p class="bkErr">${esc(e.message)}</p>`; SFX.play('error'); return; }
    $('bkInfo').innerHTML = TL`${backupSummary(p)}<button class="pb nt" id="bkApply" style="width:100%">이 백업으로 덮어쓰기</button><p class="sNote">지금 이 기기의 기록은 이 백업으로 바뀌어요. 바로 전 기록은 한 번 되돌릴 수 있게 남겨 둬요.</p>`;
    $('bkApply').onclick = function () {
      if (!this.dataset.armed) { this.dataset.armed = 1; this.textContent = TS('한 번 더 누르면 덮어써요'); this.classList.add('warn'); SFX.play('error'); return; }
      try { DotSafe.applyBackup(p); } catch (e) { return toast(e.message, true); }
      DotSafe.reloadSoon();
    };
  };
  if (u) $('bkUndo').onclick = function () {
    if (!this.dataset.armed) { this.dataset.armed = 1; this.textContent = TS('한 번 더 누르면 되돌려요'); SFX.play('error'); return; }
    try { DotSafe.undo(); } catch (e) { return toast(e.message, true); }
    DotSafe.reloadSoon();
  };
}
// ---------- 정보·문의: 버전, 버그 신고(오류 기록 + 기기 정보), 개인정보 처리방침, 글꼴 라이선스 ----------
function bugReport() {
  const nav = navigator, scr = window.screen || {};
  return TL`도트로그 ${GAME_VER} 버그 신고\n기기: ${nav.userAgent}\n화면: ${scr.width}x${scr.height} @${window.devicePixelRatio || 1}\n언어: ${nav.language}\n시각: ${new Date().toISOString()}\n\n[최근 기록]\n${DotSafe.logText()}`;
}
function openAbout() {
  const L = DotSafe.log(), n = { error: 0, bug: 0, tamper: 0 }; L.forEach(e => { n[e.kind || 'error'] = (n[e.kind || 'error'] || 0) + 1; });
  openSheet(TL`<h3>정보·문의</h3>
    <div class="bkSum"><b>도트로그</b> ${GAME_VER}<br>만든 곳: ${esc(STORE_INFO.dev)}<br>이 게임은 인터넷 없이 이 기기 안에서만 돌아가고, 개인정보를 모으거나 보내지 않아요.</div>
    <p class="sNote" style="opacity:1">문제가 생기면 아래 '버그 신고 내용 복사'를 눌러 보내 주세요. 기기 정보와 최근 오류 기록만 담겨요 (이 기기에 남은 기록: 오류 ${n.error} · 값 고침 ${n.bug} · 조작 감지 ${n.tamper}).</p>
    <div class="bkRow"><button class="pb nt" id="abCopy">버그 신고 내용 복사</button>${STORE_INFO.mail ? TS('<button class="pb nt" id="abMail">메일 보내기</button>') : ''}</div>
    <button class="pb nt" id="abRec" style="width:100%;margin-top:8px">판 행동 기록 복사 (버그 재현용)</button>
    <div class="bkRow" style="margin-top:8px"><button class="pb nt" id="abPriv">개인정보 처리방침</button><button class="pb nt" id="abLic">글꼴·라이선스</button></div>
    <div id="abMore"></div>
    <button class="pb dk nt" id="pClose" style="width:100%;margin-top:8px">닫기</button>`);
  $('pClose').onclick = () => { SFX.play('back'); openSettings(false); };
  $('abCopy').onclick = async () => toast((await DotSafe.copyText(bugReport())) ? TS('복사했어요. 메일이나 메시지에 붙여 보내 주세요') : TS('복사하지 못했어요'), false);
  if (STORE_INFO.mail) $('abMail').onclick = () => { location.href = `mailto:${STORE_INFO.mail}?subject=${encodeURIComponent(TL`도트로그 ${GAME_VER} 문의`)}&body=${encodeURIComponent(bugReport().slice(0, 1800))}`; };
  $('abRec').onclick = async () => {
    let c = null; try { c = await DotSafe.replayCode(); } catch (e) {}
    if (!c) return toast(TS('기록된 판이 없어요 (이번 버전부터 시작한 판만 기록돼요)'), true);
    toast((await DotSafe.copyText(c)) ? TS('판 기록을 복사했어요. 버그 신고와 같이 보내 주세요') : TS('복사하지 못했어요'), false);
  };
  $('abPriv').onclick = () => { window.open(STORE_INFO.privacy, '_blank', 'noopener'); };
  $('abLic').onclick = () => {
    $('abMore').innerHTML = TL`<div class="bkSum">글꼴 <b>Galmuri</b> © 이민서(quiple) — SIL Open Font License 1.1<br>(https://github.com/quiple/galmuri)<br>그림·소리·코드: ${esc(STORE_INFO.dev)}. 소리는 게임 안에서 바로 만들어요(외부 음원 없음).</div>`;
  };
}
$('bHow').onclick = () => {
  openSheet(TL`<h3>게임 방법</h3><div class="how">
    <p>① 코스트 10 안에서 동료를 골라 출발해요. 강한 캐릭터일수록 비싸요.</p>
    <p>② 일반 모드는 200층을 넘으면 엔딩, 엔드리스는 끝없이 이어져요. 10층마다 보스가 나오고 다음 지역으로 가요.</p>
    <p>③ 싸우고 나면 보상 중 하나를 골라요. 돈으로 회복 도구도 살 수 있어요.</p>
    <p>④ 야생 캐릭터는 볼로 잡아 동료로 만들어요(최대 6마리). 잡거나 뽑은 캐릭터는 다음 판부터 고를 수 있어요.</p>
    <p>⑤ 층마다 주사위를 굴려요. 좋은 일도, 나쁜 일도 생겨요.</p>
    <p>⑥ 잡을 때마다 강화석이 쌓여요. 도감에서 패시브와 이로치를 해방해요.</p>
    <p>⑦ 첫 턴 교체는 공짜예요. 상성을 보고 바꾸세요. '정보' 버튼으로 기술과 걸린 효과를 볼 수 있어요.</p>
    <p>⑧ 판은 자동 저장돼요. 저장 칸 6개 · 타이틀의 '불러오기'.</p></div>
    <button class="pb dk nt" id="pClose" style="width:100%">닫기</button>`);
  $('pClose').onclick = closeSheet;
};
renderTitle();
fitAll();
if (DotSafe.testMode) window.__dot = { get run() { return run; }, get meta() { return meta; }, get acct() { return ACCT; }, saveMeta, metaEdit: f => { f(meta); ledgerOk(); saveMeta(); }, get ledgerBad() { return ledgerBad; }, get verify() { return verifyStat; }, spriteURL, LINE_LIST, motion: { rigFor, rigMotion, rigIdle, playMotion, drawScene, IDLE_LEN, MOT, get stage() { return stageDim; }, now }, motionSeen: {}, gacha: { get anim() { return gAnim; }, finish: () => finishPull(), GT }, E, SFX, scene, openInfo, FORMS, LINES, battle: { playEvents: evs => playEvents(evs), setTurn, setEnabled, monFit }, fx: { fxCast, fxHit, fxStatus, fxBuff, fxHeal, fxFaint, dmgNum, anim, hitStop, shake, fxAdd, now, fxCastStatus, fxDebuff, fxVol, fxGuard, fxField, fxTime } };
