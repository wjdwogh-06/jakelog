// ===== 도트로그 엔진 (화면과 분리된 게임 규칙) =====
if (typeof TL === 'undefined' && typeof require !== 'undefined') require('./i18n.js');   // node(서버·테스트): 한국어 그대로
const ENGINE_DATA = (typeof module !== 'undefined') ? require('./data.js') : null;
const PAS_TEXT = (typeof module !== 'undefined') ? require('./passives.js').PASSIVES : PASSIVES;
const D = ENGINE_DATA || { ATK_TYPES, DICE_FX, DICE_MIX, DICE_KIND, STATUS, TYPES, STRONG, typeMult, MOVES, MOVE_GRADES, GRADE_ORDER, EFFECTS, FIELDS, WARP, LINES, LINE_LIST, LINE_MOVES, FORMS, START_UNLOCKED, BIOMES, GIMMICKS, ITEMS, TIER_ODDS, NOTE_TIER };

const BAL = {
  maxWave: 200, startLevel: 5, budget: 10, party: 6, levelCap: 99999,   // party: 파티 최대 마릿수
  // levelCap: 레벨은 사실상 끝이 없어요(무한 모드에서 야생이 999를 넘어가니까). 대신 적보다 5 이상 높으면 경험치 0이라
  // 레벨은 층을 따라 올라가요(포케로그의 층별 상한과 비슷한 역할). 이 숫자는 메모리를 건드린 값 검사용
  wildLevel: w => Math.max(2, Math.round(1 + w * 1.05 + w * w * 0.0006)),
  // enemyScale: 적 전용 층 배율(공격·방어·속도). 200층까지 ×1.2, 무한 모드는 그 뒤 층마다 +0.004(1000층 ×4.4). 잡으면 지워져요
  trained: 1.1, enemyScale: w => 1 + Math.min(w, 200) * 0.001 + Math.max(0, w - 200) * 0.004,
  gang: { lead: 2 },
  // 적 패시브 단계 (층이 오를수록 1개 → 2개 → 전설은 3개). p2 층부터 보스(층 주인·관문)와 전설은 두 번째 패시브, 야생·패거리는 확률이 점점 올라 all 층부터 모두.
  // p3 층부터 전설 적은 세 번째 패시브까지. 잡으면 그 판 동안 깨어난 패시브 그대로. 경쟁전(50층)은 없음
  foePas: { classic: { p2: 120, all: 180, p3: 150 }, endless: { p2: 150, all: 201, p3: 250 } },   // 이 층부터 적(야생·보스·패거리)도 두 번째 패시브까지 써요. 잡으면 그 판 동안 두 패시브 그대로   // 패거리: 마지막에 나오는 대장만 레벨 +2 · 단련(×trained)
  // bossSeg: 보스 체력은 3구간. 2/3·1/3 선을 넘을 때마다(살아 있으면) 분노(공격 +1) 또는 방어막(최대 체력 1/8) — 첫 구간은 반반, 다음은 다른 쪽
  bossSeg: { n: 3, shield: 1 / 8, rage: { atk: 1 } },
  bossStat: 1,   // 보스 능력치 배율 (공격·방어·속도). 구간 분노가 생겨서 1.1 → 1
  final: { legend: 0.15, lv: 6, topLv: 9, topHp: 3.0 },   // topLv·topHp: 일반 200층 마지막 전설만 (레벨 +topLv, 체력 ×topHp)   // 마지막 층: 일반 200층은 늘 전설 8종 중 하나. 엔드리스 50층마다·경쟁전 50층은 낮은 확률(legend)로 전설, 아니면 강해진 지역 주인(최종 모습, 레벨 +lv)
  bossHp: w => 0.75 * Math.min(2.6, 1.2 + w / 60), finalHp: 2.6, endlessBossHp: w => 2.6 + (w - 200) / 100,   // 10층 보스는 구간 방어막·분노가 생겨서 ×0.75
  xpNeed: L => 6 * L + 6,
  stageExp: [40, 65, 90], singleExp: 75, legendExp: 110,
  benchShare: 0.5, benchUp: 0.15,   // 싸우지 않은 동료 경험치 비율 · 응원 깃발 1개당 +15%p
  money: w => 15 + w * 3,
  rerollCost: (w, n) => (10 + 2 * w) * (1 + n),
  interestCap: w => 60 + w * 12,
  // 이로치: 야생·스타터는 shinyRate, 뽑기는 gachaShiny. 이로치 중 shinyColor 만큼은 색까지 바뀐 이로치(행운 +2), 나머지는 반짝이만(행운 +1)
  shinyRate: 1 / 1029, gachaShiny: 1 / 500, shinyColor: 0.2,
  // 행운력: 파티 이로치 합(반짝이 1 · 색 2, 최대 14). 1당 에픽 보상 확률 ×(1+ep), 레전더리 ×(1+leg)
  luck: { ep: 0.08, leg: 0.15, max: 14 },
  // 경쟁전: 50층까지 (10층마다 보스, 50층은 대형 보스). 다 깨면 그 파티로 다른 플레이어와 1대1
  // ranked: 경쟁전(50층). 다양하게 — 야생·패거리의 mix 비율은 모든 지역 캐릭터에서 뽑고, 최근 recent층에 나온 종류는 ×recentW로 덜 나와요.
  //   전설은 어느 지역에서든: 야생 legend.wild(wildFrom층부터, 무리 아닐 때) · 지역 보스 legend.boss(bossFrom층부터)
  ranked: { maxWave: 50, mix: 0.35, recent: 6, recentW: 0.25, legend: { wild: 0.01, boss: 0.15, wildFrom: 11, bossFrom: 20 } },
  // 티어 선물 상자: 일반·엔드리스를 시작할 때 티어만큼(최대 max개) 보상을 무작위로 받아요
  // 등급은 티어로만 (이로치 행운력과 상관없음). boost: 티어별(브론즈~마스터) 기본 확률에서 에픽·레전더리 ×(1+boost) · sure: 티어별로 꼭 나오는 등급(상자 하나에 하나씩, 1 에픽 · 2 레전더리)
  gifts: { max: 5, boost: [0, 0.3, 0.6, 1, 1.4, 2], sure: [[], [], [1], [1, 1], [2, 1], [2, 1, 1]] },
  price: { potion: w => 25 + 2 * w, gpotion: w => 45 + 3 * w, revive: w => 60 + 4 * w, salve: w => 20 + w, firstaid: w => 40 + 2 * w, cube1: w => 10 + w },
  catchBase: [0.6, 0.42, 0.28], catchSingle: 0.32, catchLegend: 0.08,
  bossCatchAt: 0.5,   // 보스는 체력이 이 비율 이하일 때부터 볼을 던질 수 있어요 (최종보스·패거리는 못 잡아요)
  stageCap: 6,                       // 능력 단계 한도 ±6
  tired: { turn: 30, dmg: 1 / 16 },  // 긴 싸움: 한 상대와 30턴이 지나면 양쪽 다 회복이 안 되고 턴마다 체력 1/16씩 잃어요 (끝없는 싸움 방지)
  multiHit: [[2, 0.35], [3, 0.35], [4, 0.15], [5, 0.15]],   // 연속 기술 횟수 확률
  // 강화석: 그 캐릭터를 잡거나 뽑으면 얻어요(판이 끝나도 남음). 한 번에 1개, 반짝이 이로치면 5개, 색까지 다른 이로치면 10개
  stones: { base: 1, sparkle: 5, color: 10 },
  // 특별 층: 야생 층 대신 돼지마차 상점 0.1% · 보물상자 0.5% (1층 제외)
  special: { wagon: 0.001, chest: 0.005 },
  // 일반 모드 100층 '백 층의 관문': 지나온 지역의 주인 둘 + 전설 하나와 연달아 싸워요. hp·lv는 순서대로, 돈은 승리 돈 ×money, 보상은 전부 레전더리 + extra칸
  rush: { wave: 100, hp: [1.5, 1.5, 2.1], lv: [1, 1, 2], money: 5, extra: 1 },
  wagonPrice: [10, 30, 90],   // 돼지마차 값 = 그 층 기본 승리 돈 × 등급별 배수(일반·에픽·레전더리)
  wagonMax: 9,                // 한 번 들를 때 물건마다 최대 9개 (겹치기 한도가 더 작으면 그만큼)
  // 보물상자: [확률, 최소, 최대] × 그 층 기본 승리 돈 — 나무 상자 · 은 상자 · 황금 상자
  chest: [[0.7, 5, 10], [0.25, 12, 20], [0.05, 35, 50]],
  // 야생 무리: 21층부터 야생 층의 5%. 마릿수 [수, 비중] — 보통 2마리, 6마리(파티 최대와 같음)는 아주 드묾
  group: { from: 21, rate: 0.05, sizes: [[2, 64], [3, 23], [4, 8.5], [5, 3.5], [6, 1]], money: 0.6, bonusAt: 4 },
  // 지닌 도구 수치 (설명은 src/data.js ITEMS의 desc와 같게)
  // stat: 공격반지·방어망토·신속깃털 1개당 · coin: 황금동전 1개당 승리 돈(파티 합쳐 coinMax개까지)
  // boss: 용사의 방패 1개당 보스에게 받는 피해 감소 · knuckle: 황금 너클 1개당 입힌 피해 → 돈
  held: { stat: 0.05, coin: 0.15, coinMax: 3, boss: 0.05, knuckle: 0.5 },
  // 전설: 자기 지역(BIOMES legend)에서만. 야생 층 wild 확률로 단독 등장(21층부터), 보스 층은 boss 확률로 전설이 지역의 주인(20층부터)
  legend: { wild: 0.001, boss: 0.03, wildFrom: 21, bossFrom: 20 },
  // ★★ 별똥별 정원: 지역을 옮길 때마다 secret 확률로 길이 열려요(21층부터). 이로치 ×shiny, 전설 wild 확률, 보상 등급이 일반·에픽·레전더리 같은 확률 + extra칸
  secret: 0.02, star: { shiny: 10, legend: 0.005, extra: 1 },
  // 지역 기믹 수치 (설명은 src/data.js GIMMICKS와 같게)
  gim: { fish: [0.3, 0.5], nest: 1.5, bolt: [0.25, 1 / 8, 0.3], books: 1.2, rust: 0.8,
    market: [0.75, 0.5],   // 광산 장터: 상점 값 ×0.75, 리롤 값 ×0.5
    ore: 0.1,              // 반짝이는 광맥: 급소 확률 +10%p
    tide: [3, 1.3, 0.7],   // 밀물과 썰물: 몇 턴마다 바뀌는지, 밀물·썰물 물 기술 배율
    haunt: 1,              // 홀리는 숲: 잠·어지러움 +턴
    forge: 2,              // 담금질: 능력 도구·급소 안경 효과 배율
    frost: 0.5,            // 언 숨결: 전투 중 회복량 배율
    banner: 1,             // 옛 군기: 능력 변화 +단계
    bell: 4,               // 시계탑 종: 몇 턴마다 능력 변화 초기화
    trap: 1 / 8 },         // 미궁의 덫: 교체·다음 상대로 나올 때 체력 비율
};

function mulberry32(a) {
  const f = function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  f.state = v => (v === undefined ? a | 0 : (a = v | 0));   // 저장·불러오기용
  return f;
}
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
function wpick(rng, items, wfn) {
  const ws = items.map(wfn), tot = ws.reduce((a, b) => a + b, 0);
  let r = rng() * tot;
  for (let i = 0; i < items.length; i++) { r -= ws[i]; if (r <= 0) return items[i]; }
  return items[items.length - 1];
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 한국어 조사: 받침이 있으면 a, 없으면 b (ro: ㄹ받침·받침 없음은 '로')
const jong = w => { w = String(w); const ch = w[w.length - 1], c = w.charCodeAt(w.length - 1); if (ch >= '0' && ch <= '9') return [21, 8, 0, 16, 0, 0, 1, 8, 8, 0][+ch]; return c >= 0xAC00 && c <= 0xD7A3 ? (c - 0xAC00) % 28 : 0; };   // 숫자는 읽는 소리로 (영·일·삼·육·칠·팔은 받침)
// 다른 언어(i18n)에서는 조사를 붙이지 않아요 — 번역 글이 이름 자리({0})만 받아요
const KO = () => typeof I18N === 'undefined' || I18N.ko;
const josa = (w, a, b) => String(w) + (!KO() ? '' : jong(w) ? a : b);
const ro = w => String(w) + (!KO() ? '' : jong(w) === 0 || jong(w) === 8 ? '로' : '으로');
// 문자열 → 0~1 (캐릭터마다 배울 기술을 늘 같게 고르려고)
function hash01(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

// 이로치 굴리기: 주사위 한 번(r)으로 0 보통 · 1 반짝이만 · 2 색까지 (예전 저장의 true 는 색 이로치)
const shinyOf = (r, rate) => (r < rate ? (r < rate * BAL.shinyColor ? 2 : 1) : 0);
const shinyLv = m => (m && m.shiny ? (m.shiny === true ? 2 : Math.max(0, Math.min(2, m.shiny | 0))) : 0);
// 행운력: 파티(기절한 동료 포함)의 이로치 합
const luckOf = run => Math.min(BAL.luck.max, ((run && run.party) || []).reduce((a, m) => a + shinyLv(m), 0));

// ---------- 기술 ----------
const MV = id => D.MOVES[id];
const formOf = m => D.FORMS[m.formId];
const isLegendMon = m => { const f = formOf(m); return f.line >= 0 && D.LINES[f.line].kind === 'L'; };
// 등급 레벨 제한: 레벨이 모자라거나 전설 기술인데 전설 캐릭터가 아니면 배울 수도 쓸 수도 없어요
function gradeOK(m, id) {
  const mv = MV(id); if (!mv) return false;
  if (mv.hidden) return true;
  const g = D.MOVE_GRADES[mv.grade];
  return m.level >= g.lv && (!g.legendOnly || isLegendMon(m));
}
const gradeLv = id => D.MOVE_GRADES[MV(id).grade].lv;
// 등급 순서 번호 (고유 기술은 희귀와 영웅 사이)
const gradeIdx = mv => mv.grade === 'sig' ? 2.5 : D.GRADE_ORDER.indexOf(mv.grade);
// 기술 종류(배울 기술 고르기·AI용)
function moveKind(mv) {
  if (mv.cat === 'atk') return 'atk';
  const sp = mv.sp, self = (mv.self || []).map(x => x[0]);
  if (mv.heal || mv.lonely || ['sun', 'rest', 'bandage', 'swallow', 'worldtree', 'rewind', 'wish'].includes(sp) || self.includes('regen') || self.includes('rooted')) return 'heal';
  if (sp === 'protect' || mv.shield || sp === 'substitute' || self.some(k => ['bubble', 'aegis', 'mirrorSea', 'thorns', 'flameMantle', 'frostMantle', 'soul'].includes(k))) return 'guard';
  if (mv.field) return 'field';
  if (mv.boost && !mv.drop) return 'buff';
  if (mv.st) return 'status';
  if (mv.vol || mv.drop) return 'debuff';
  return 'util';
}
const SINGLE = { fire: 'fire_fist', water: 'water_ram', leaf: 'leaf_ram', elec: 'elec_ram', metal: 'metal_ram', ice: 'ice_ram', shadow: 'shadow_ram', normal: 'tackle' };
const MULTI = { fire: 'fire_flurry', water: 'water_flurry', leaf: 'leaf_flurry', elec: 'elec_flurry', metal: 'metal_flurry', ice: 'ice_flurry', shadow: 'shadow_flurry', normal: 'normal2' };
// 대충 얼마나 센 공격인지 (위력 × 자속 × 명중)
function estPow(id, types) {
  const mv = MV(id); if (!mv || mv.cat !== 'atk') return 0;
  let p = typeof mv.pow === 'number' ? mv.pow : mv.pow === 'fix' ? 70 : 75;
  if (mv.hits === 'multi') p *= 3.1; else if (typeof mv.hits === 'number') p *= mv.hits;
  if (mv.when) p *= 1 + ((mv.whenX || 2) - 1) * 0.4;   // 조건이 맞을 때 세지는 기술은 대충 40%쯤 맞는다고 봐요
  if (types && types.includes(mv.type)) p *= 1.5;
  const acc = mv.acc === true || mv.acc == null ? 100 : mv.acc;
  p *= acc / 100;
  if (mv.recoil) p *= 0.85; if (mv.sp === 'recharge') p *= 0.7; if (mv.cool) p *= 0.8;
  if (mv.sp === 'focus') p *= 0.85;
  if (['selfKO', 'finalGambit', 'sucker', 'fakeOut', 'spitUp', 'statusBurst', 'ohko', 'falseSwipe'].includes(mv.sp)) p *= 0.4;
  return p;
}

// ---------- 캐릭터가 배우는 기술 (라인마다 자동으로, 늘 같게) ----------
const LS = {};
function learnset(form) {
  const key = form.line >= 0 ? 'L' + form.line : 'F' + form.id;
  if (LS[key]) return LS[key];
  const own = form.line >= 0 && D.LINE_MOVES && D.LINE_MOVES[form.line];   // 계열마다 직접 짠 기술표
  if (own) return LS[key] = own.filter(([, id]) => MV(id)).map(([lv, id]) => [Math.max(lv, gradeLv(id)), id]).sort((a, b) => a[0] - b[0]);
  const L = form.line >= 0 ? D.LINES[form.line] : { types: form.types, role: 'bal', kind: '1' };
  const [t1, t2] = L.types, legend = L.kind === 'L', role = L.role;
  const extra = (L.learn || []).filter(t => !L.types.includes(t) && t !== 'normal');   // 컨셉으로 더 배우는 속성
  const out = [], have = {};
  const add = (lv, id) => { if (!id || !MV(id) || have[id]) return; have[id] = 1; out.push([Math.max(lv, gradeLv(id)), id]); };
  // 뼈대: 주 속성 기본기 + 둘째 속성 기본기
  if (t1 === 'normal') { add(1, 'tackle'); add(1, 'normal1'); add(6, 'normal2'); add(15, 'slam'); add(30, 'normal3'); }
  else { add(1, 'tackle'); add(1, t1 + '1'); add(6, SINGLE[t1]); add(15, t1 + '2'); add(18, MULTI[t1]); add(30, t1 + '3'); }
  if (t2 && t2 !== 'normal') { add(9, t2 + '1'); add(20, t2 + '2'); add(36, t2 + '3'); }
  extra.forEach((t, i) => { add(12 + i * 3, t + '1'); add(26 + i * 4, t + '2'); });   // 다른 속성은 기본기 두 개만 확정
  // 나머지는 역할에 맞는 기술을 점수로 골라요
  const RW = { atk: { atk: 1.2, buff: 1 }, tank: { guard: 1.4, heal: 1, buff: 0.5 }, spd: { buff: 0.8, debuff: 0.6, atk: 0.5 }, bulk: { heal: 1.3, guard: 0.6 }, bal: { atk: 0.5, buff: 0.5, debuff: 0.5, status: 0.5 } };
  const score = id => {
    const mv = MV(id);
    let s = mv.type === t1 ? 3 : mv.type === t2 ? 2.2 : extra.includes(mv.type) ? 1.3 : 1;
    s += (RW[role] || RW.bal)[moveKind(mv)] || 0;
    if (role === 'spd' && (mv.pri || 0) > 0) s += 1.2;
    if (mv.sp === 'nothing') s -= 1.5;
    return s + hash01(key + id) * 2.6;
  };
  const pool = Object.keys(D.MOVES).filter(id => { const mv = MV(id); return !mv.hidden && !have[id] && (mv.type === t1 || mv.type === t2 || mv.type === 'normal' || extra.includes(mv.type)) && (mv.grade !== 'legend' || legend); });
  const SLOTS = { common: [3, 11], uncommon: [16, 21, 25, 28], rare: [32, 38, 43, 47], epic: [52, 58, 64], legend: legend ? [70, 78] : [] };
  for (const g of D.GRADE_ORDER) {
    const cand = pool.filter(id => MV(id).grade === g && !have[id]).sort((a, b) => score(b) - score(a));
    let sta = false;
    SLOTS[g].forEach((lv, i) => {
      if (!cand.length) return;
      let id = cand[0];
      if (i === SLOTS[g].length - 1 && !sta) { const s = cand.find(x => MV(x).cat === 'sta'); if (s) id = s; }
      cand.splice(cand.indexOf(id), 1);
      if (MV(id).cat === 'sta') sta = true;
      add(lv, id);
    });
  }
  out.sort((a, b) => a[0] - b[0]);
  return LS[key] = out;
}
// 레벨에 맞는 기술 4개 (적·새 동료): 센 자속 공격 + 다른 속성 공격 + 변화 기술 하나
function pickMoves(form, level, seed, loose) {
  const L = form.line >= 0 ? D.LINES[form.line] : null, legend = L && L.kind === 'L';
  const ls = learnset(form).filter(([lv, id]) => lv <= level && (MV(id).grade !== 'legend' || legend)).map(([, id]) => id);
  const h = id => hash01(String(seed) + id);
  const atks = ls.filter(id => MV(id).cat === 'atk' && !['selfKO', 'finalGambit'].includes(MV(id).sp)).sort((a, b) => estPow(b, form.types) - estPow(a, form.types));
  const stas = ls.filter(id => MV(id).cat === 'sta').sort((a, b) => (h(b) + gradeIdx(MV(b)) * 0.35 - (MV(b).sp === 'nothing' ? 1 : 0)) - (h(a) + gradeIdx(MV(a)) * 0.35 - (MV(a).sp === 'nothing' ? 1 : 0)));
  const out = [];
  if (atks[0]) out.push(atks[0]);
  if (loose) {   // 야생: 가장 센 기술 하나 + 나머지는 배운 것 중 아무거나
    const rest = ls.filter(id => !out.includes(id) && !['selfKO', 'finalGambit'].includes(MV(id).sp)).sort((a, b) => h(a) - h(b));
    for (const id of rest) { if (out.length >= 4) break; out.push(id); }
    return out.length ? out : ['tackle'];
  }
  const cov = atks.find(id => !out.includes(id) && out[0] && MV(id).type !== MV(out[0]).type && estPow(id, form.types) >= estPow(out[0], form.types) * 0.55);
  if (cov) out.push(cov);
  if (stas[0]) out.push(stas[0]);
  for (const id of [...atks, ...stas]) { if (out.length >= 4) break; if (!out.includes(id)) out.push(id); }
  if (!out.length) out.push('tackle');
  return out.slice(0, 4);
}
// 기술의 대략적인 값어치 (봇·적이 자동으로 바꿀 때)
function moveValue(m, id) {
  const mv = MV(id); if (!mv) return 0;
  const gi = gradeIdx(mv);
  if (mv.cat === 'atk') return estPow(id, formOf(m).types) * 0.6 + gi * 12;
  return 35 + gi * 14 - (mv.sp === 'nothing' ? 40 : 0);
}
// 새 기술 배우기. 칸이 차 있으면: 화면이 물어보거나(run.askLearn) 가장 약한 기술을 잊어요
// ---------- 기술 노트 ----------
// 노트로 배울 수 있는 기술: 그 캐릭터가 배울 수 있는 속성(LINE_LEARN, 1~3개) + 노말(누구나 배우는 기본기) + 원래 배우는 기술. 레벨·전설 제한은 noteWhy에서
const learnTypes = f => { const L = f.line >= 0 ? D.LINES[f.line] : null; return L && L.learn ? L.learn : f.types; };
function noteCompat(m, id) {
  const mv = MV(id), f = formOf(m);
  if (!mv || mv.hidden) return false;
  if (mv.sig) return f.line === mv.sig;   // 고유 기술은 그 계열만
  if (mv.type === 'normal' || learnTypes(f).includes(mv.type) || P1(m, 69)) return true;   // 금서 탐독: 어떤 속성이든
  return learnset(f).some(([, x]) => x === id);
}
function noteWhy(m, id) {   // 지금 못 배우면 이유, 배울 수 있으면 ''
  if (!noteCompat(m, id)) return TS('못 배우는 속성이에요');
  if (m.moves.includes(id)) return TS('이미 알아요');
  const g = D.MOVE_GRADES[MV(id).grade];
  if (g.legendOnly && !isLegendMon(m)) return TS('전설 캐릭터만');
  if (m.level < g.lv) return TL`Lv${g.lv}부터`;
  return '';
}
// 이 보상 등급에서 나올 수 있는 노트 기술: 파티의 누군가가 지금 배울 수 있는 것만
function noteCands(run, tier, skip = []) {
  return Object.keys(D.MOVES).filter(id => { const mv = MV(id); return !mv.hidden && D.NOTE_TIER[mv.grade] === tier && !skip.includes('tm_' + id) && run.party.some(m => !noteWhy(m, id)); });
}
// 노트 기술 하나 고르기: 속성을 먼저 고르고(파티가 배울 수 있는 속성끼리 똑같이) 그 속성 안에서 기술 하나. 노말이 너무 자주 나오지 않게
function pickNote(run, tier, skip = []) {
  const c = noteCands(run, tier, skip); if (!c.length) return null;
  const types = [...new Set(c.map(id => MV(id).type))], t = pick(run.rng, types);
  return pick(run.rng, c.filter(id => MV(id).type === t));
}
function learnMove(run, mon, id, ev) {
  if (mon.moves.includes(id) || !gradeOK(mon, id)) return false;
  const nm = formOf(mon).name;
  if (mon.moves.length < 4) { mon.moves.push(id); if (ev) ev.push({ t: 'msg', text: TL`${josa(nm, '은', '는')} ${josa(MV(id).name, '을', '를')} 배웠다!` }); return true; }
  if (run && run.askLearn && run.party.includes(mon) && ev) {
    // 'good'(기본): 지금 기술 중 가장 약한 것보다 나을 때와 고유 기술만 물어요. 아니면 넘어가요(추억의 일기장으로 다시 배울 수 있어요)
    const worst = Math.min(...mon.moves.map(x => moveValue(mon, x)));
    if (run.askLearn === 'good' && !MV(id).sig && moveValue(mon, id) <= worst) { ev.push({ t: 'msg', text: TL`${josa(nm, '은', '는')} ${josa(MV(id).name, '을', '를')} 배울 수 있었지만 지금 기술이 더 좋아서 넘어갔다.` }); return false; }
    ev.push({ t: 'learn', uid: mon.uid, move: id, name: nm }); (run.learnQ = run.learnQ || []).push([mon.uid, id]); return 'ask';
  }
  let wi = 0;
  mon.moves.forEach((x, i) => { if (moveValue(mon, x) < moveValue(mon, mon.moves[wi])) wi = i; });
  if (moveValue(mon, mon.moves[wi]) >= moveValue(mon, id)) return false;
  const old = mon.moves[wi]; mon.moves[wi] = id; forget(mon, old);
  if (ev) ev.push({ t: 'msg', text: TL`${josa(nm, '은', '는')} ${josa(MV(old).name, '을', '를')} 잊고 ${josa(MV(id).name, '을', '를')} 배웠다!` });
  return old;
}
// 새 기술을 물어보는 방식: 'ask' 늘 묻기 · 'good' 좋을 때만(기본) · 'auto' 안 묻고 알아서
function setLearnMode(run, mode) { run.askLearn = mode === 'auto' ? false : mode === 'ask' ? true : 'good'; }
// 화면에서 고른 결과: slot = 잊을 칸 (-1 이면 안 배움)
// 잊은 기술 기록: 추억의 일기장으로 다시 배워요 (최근 24개까지)
function forget(m, id) {
  if (!id) return;
  m.past = (m.past || []).filter(x => x !== id); m.past.push(id);
  if (m.past.length > 24) m.past.shift();
}
// 다시 배울 수 있는 기술: 예전에 잊은 기술 + 지금 레벨까지 원래 배우는 기술 (지금 아는 것·등급 레벨 제한 빼고)
function recallMoves(m) {
  const ls = learnset(formOf(m)).filter(([lv]) => lv <= m.level).map(([, id]) => id);
  const all = [...(m.past || []).slice().reverse(), ...ls];
  return all.filter((id, i) => all.indexOf(id) === i && MV(id) && !MV(id).hidden && !m.moves.includes(id) && gradeOK(m, id));
}
function chooseLearn(run, uid, id, slot, name) {
  const m = run.party.find(x => x.uid === uid), ev = [];
  const q = (run.learnQ || []).findIndex(x => x[0] === uid && x[1] === id);   // 물어본 기술만 (판을 껐다 켜도 남아 있어서 다시 물어봐요)
  if (q >= 0) run.learnQ.splice(q, 1); else if (run.strict) return ev;
  if (!m || !MV(id) || m.moves.includes(id)) return ev;
  const nm = typeof name === 'string' && name && name.length <= 20 ? name : formOf(m).name;   // 진화 장면 전이면 진화 전 이름으로
  if (!Number.isInteger(slot) || slot < 0 || slot >= m.moves.length) { ev.push({ t: 'msg', text: TL`${josa(nm, '은', '는')} ${josa(MV(id).name, '을', '를')} 배우지 않았다.` }); return ev; }
  const old = m.moves[slot]; m.moves[slot] = id; forget(m, old);
  ev.push({ t: 'msg', text: TL`${josa(nm, '은', '는')} ${josa(MV(old).name, '을', '를')} 잊고 ${josa(MV(id).name, '을', '를')} 배웠다!` });
  return ev;
}

// ---------- 몬스터 ----------
let UID = 1;
function newMon(formId, level, opts = {}) {
  const form = D.FORMS[formId];
  const mon = { uid: UID++, formId, level, xp: 0, moves: [], held: {}, hpMul: opts.hpMul || 1, boss: !!opts.boss, hp: 0, shiny: opts.shiny === true ? 2 : Math.max(0, Math.min(2, opts.shiny | 0)), grow: {}, bt: {}, bp: {} };
  mon.moves = opts.moves ? opts.moves.slice() : pickMoves(form, level, opts.seed != null ? opts.seed : mon.uid, opts.wild);
  mon.hp = maxHp(mon);
  return mon;
}
// 포식(잠든 해를 진 거인 세 번째 패시브): 쓰러뜨릴 때마다 무작위 능력치 종족값 +0.1 — m.grow.dev[능력] = 0.1 단위 개수
function devOf(m, k) { const d = m && m.grow && m.grow.dev, v = d && Number.isFinite(d[k]) ? d[k] : 0; return Math.max(0, Math.min(100000, v)) / 10; }
function maxHp(m) {
  const b = (formOf(m).base.hp + (m.bt && m.bt.xform ? 0 : devOf(m, 'hp'))) * (m.gamble || 1);   // 도박 주사위: 종족값 ×1.5 또는 ×0.5
  return Math.floor((Math.floor(b * 2 * m.level / 100) + m.level + 20) * m.hpMul * (m.trained ? BAL.trained : 1) * (1 + (m.hpUp || 0) + (m.aura || 0)));
}
// 지닌 도구 (도구 털기에 맞으면 그 전투 동안 0)
const H = (m, k) => (m.bp && m.bp.noItems) ? 0 : (m.held[k] || 0);
const typesOf = m => (m.bt && m.bt.camo) ? [m.bt.camo] : (m.bt && m.bt.xform) ? D.FORMS[m.bt.xform.formId].types : formOf(m).types;
// ---------- 캐릭터 패시브 (글은 src/passives.js와 같게) ----------
// 첫 번째(p1)는 늘 켜져 있어요 — 적도 써요. 두 번째(p2)는 m.awake인 캐릭터만: 강화석 99개로 영구 해방한 캐릭터(판에서 잡은 같은 캐릭터도),
// 그리고 일반 모드 180층·무한 모드 201층부터 나오는 적(잡으면 그 판 동안만 두 패시브).
// 진화 단계별 값: bySt(m, [1단, 2단, 3단])
const lineOf = m => { const f = m && D.FORMS[m.formId]; return f ? f.line : -1; };
// 리본 매듭(89)에 묶인 동안(m.bt.tied 턴)은 패시브가 둘 다 꺼져요
const tied = m => !!(m && m.bt && m.bt.tied > 0);
const pasOff = (k, id) => !!(BAL.pasOff && BAL.pasOff[k + ':' + id]);   // 점검용(tools/pas_live.js): 이 패시브만 끈 판과 비교. 게임에선 늘 비어 있어요
const P1 = (m, id) => !!m && (lineOf(m) === id || (!!m.bt && m.bt.trace === id)) && !tied(m) && !pasOff('p1', id);   // bt.trace: 월척 낚기로 낚은 상대 첫 패시브
// 월척 낚기로 못 낚는 패시브: 전투 밖(골드·보상·지도·경험치·상자·주사위)이거나 판 전체 값에 묶인 것
const TRACE_NO = [2, 14, 19, 23, 25, 29, 39, 57, 69, 70, 73, 80, 83];
// 숙박부: 예전 전투에서 이 동료가 만나 본 종류(이번 전투에서 처음 적은 건 빼고)
const innKnows = (a, f) => Array.isArray(a.book) && a.book.includes(lineOf(f)) && !((a.bp && a.bp.fresh) || []).includes(lineOf(f));
const P2 = (m, id) => !!(m && m.awake) && lineOf(m) === id && !tied(m) && !pasOff('p2', id);
// 세 번째(p3)는 전설만: 두 번째를 해방한 뒤 강화석 99개를 한 번 더 쓴 캐릭터(m.awake3). 아주 높은 층(BAL.foePas.p3)의 전설 적도 써요
const P3 = (m, id) => !!(m && m.awake3 && m.awake) && lineOf(m) === id && !tied(m) && !pasOff('p3', id);
// 밤의 귀족(90 두 번째): 회복 도구로는 체력이 안 차요 (묶여 있어도 대가는 그대로)
const nightNoble = m => !!(m && m.awake) && lineOf(m) === 90;
// 적도 두 번째 패시브를 쓰는 층인지 (일반 모드 180층부터 · 무한 모드 201층부터)
// 적 패시브 단계: 이번 층 적마다 두 번째(awake)·세 번째(awake3, 전설만)를 깨워요. 확률은 층 생성 주사위(run.rng)로 — 다시 돌려도 같아요
function wakeFoes(run, ev) {
  const FP = BAL.foePas[run.mode], w = run.wave; if (!FP || w < FP.p2) return;
  const k = Math.min(1, (w - FP.p2 + 1) / Math.max(1, FP.all - FP.p2));
  let n3 = 0;
  for (const m of run.enemy) {
    if (lineOf(m) < 0) continue;   // 최종보스(캐릭터 계열 없음)
    const leg = isLegendMon(m);
    if (m.boss || leg || k >= 1 || run.rng() < k) m.awake = true;
    if (leg && m.awake && w >= FP.p3) { m.awake3 = true; n3++; }
  }
  if (w === FP.p2) ev.push({ t: 'msg', text: TS('적들이 두 번째 패시브에 눈을 뜨기 시작했다!') });
  else if (w === FP.all) ev.push({ t: 'msg', text: TS('이제 모든 적이 두 번째 패시브를 쓴다!') });
  if (n3) ev.push({ t: 'msg', text: TS('전설이 세 번째 패시브까지 깨어났다!') });
}
const bySt = (m, a) => a[Math.min(a.length - 1, D.FORMS[m.formId].stage)];
const teamOf = (run, s) => s === 0 ? run.party : run.enemy.slice(run.ei);
const teamHas = (run, s, id, two) => teamOf(run, s).some(x => x.hp > 0 && (two ? P2(x, id) : P1(x, id)));
const holder = (run, s, id, two) => teamOf(run, s).find(x => x.hp > 0 && (two ? P2(x, id) : P1(x, id)));
// 패시브가 터졌다는 표시 (화면이 이름을 띄워요). text가 있으면 대사로도
// 조용한 패시브(피해·속도 배율 같은)가 이번 전투에서 처음 실제로 먹었을 때 한 번만 이름을 띄워요. keys: '쪽:p1:번호'
function pasSeen(run, ev, keys) {
  const b = run.btl || (run.btl = {}), seen = b.pseen || (b.pseen = {});
  for (const k of keys) { if (seen[k]) continue; seen[k] = 1; const [sd, sl, id] = k.split(':'); pas(ev, +sd, +id, sl === 'p3' ? 3 : sl === 'p2'); }
}
function pas(ev, s, id, two, text) { const T = PAS_TEXT[id], k = two === 3 ? 'p3' : two ? 'p2' : 'p1'; ev.push({ t: 'pas', side: s, name: T && T[k] ? T[k][0] : '', text: text || '' }); }   // two: true = 두 번째, 3 = 세 번째
function stat(m, key, stages) {
  const x = m.bt && m.bt.xform, f = x ? D.FORMS[x.formId] : formOf(m);
  let k = key;
  if (m.bt && m.bt.trick && (key === 'atk' || key === 'def')) k = key === 'atk' ? 'def' : 'atk';
  let v = Math.floor((f.base[k] + (x ? 0 : devOf(m, k))) * (m.gamble || 1) * 2 * m.level / 100) + 5;
  const bonus = { atk: 'ring', def: 'cloak', spd: 'feather' }[key];
  v *= 1 + BAL.held.stat * H(m, bonus) + 0.2 * H(m, 'legend');
  if (m.boss) v *= BAL.bossStat;
  if (key === 'atk' && m.status === 'brn') v *= 0.7;
  if (key === 'spd' && m.status === 'par' && !P2(m, 14)) v *= 0.5;
  if (key === 'spd' && m.status && P2(m, 14)) v *= 1.5;
  if ((key === 'atk' || key === 'def') && m.bp && m.bp.grave) v *= (2 + m.bp.grave) / 2;
  if (key === 'spd' && m.status === 'fbt') v *= 0.75;
  if (m.scale) v *= m.scale;
  if (key === 'atk' && m.grow && m.grow.blood && P1(m, 90)) v *= 1 + bySt(m, [0.03, 0.04, 0.05]) * m.grow.blood;   // 피의 만찬
  if (m.trained) v *= BAL.trained;
  const s = stages ? (stages[key] || 0) : 0;
  return v * (s >= 0 ? (2 + s) / 2 : 2 / (2 - s));
}
function nextForm(m) {
  const f = formOf(m);
  if (f.line < 0) return null;
  const L = D.LINES[f.line];
  if (f.stage + 1 >= L.forms.length) return null;
  return L.forms[f.stage + 1];
}
function canEvolve(m) {
  const nf = nextForm(m);
  if (!nf) return false;
  return m.level >= D.LINES[formOf(m).line].evo[formOf(m).stage];
}
function evolve(m) {
  const nf = nextForm(m); if (!nf) return null;
  const before = maxHp(m);
  m.formId = nf.id;
  if (m.hp > 0) m.hp += maxHp(m) - before;
  return nf;
}
function wildForm(line, level) {
  const L = D.LINES[line];
  let st = 0;
  if (L.kind === '3') st = level >= L.evo[1] + 2 ? 2 : level >= L.evo[0] + 1 ? 1 : 0;
  if (L.kind === '2') st = level >= L.evo[0] + 1 ? 1 : 0;
  return L.forms[st].id;
}

// ---------- 런 ----------
function newRun(lineIds, seed, mode = 'classic', opts = {}) {
  const sd = seed || (Date.now() & 0xffffffff), rng = mulberry32(sd), shinyPick = opts.shiny || [], sparkPick = opts.spark || [], awake = opts.awake || [], awake3 = (opts.awake3 || []).filter(id => awake.includes(id));
  UID = 1;   // 캐릭터 번호(uid)는 판마다 1부터 (기술을 고를 때 씨앗으로도 써서, 다시 돌려도 같게)   // shinyPick: 강화석으로 해방한 이로치를 켠 캐릭터
  // 스타터는 진화가 있어도 늘 1단(stage 0) 모습으로 시작해요 (저장 번호가 바뀐 캐릭터는 '-0'이 1단이 아닐 수 있어서 stage로 찾아요)
  // shiny: 색 이로치를 켠 캐릭터 · spark: 반짝이 이로치를 켠 캐릭터 · awake: 강화석으로 두 번째 패시브를 영구 해방한 캐릭터
  const party = lineIds.map(id => {
    const lv = Math.max(shinyOf(rng(), BAL.shinyRate), shinyPick.includes(id) ? 2 : sparkPick.includes(id) ? 1 : 0);
    const m = newMon(D.LINES[id].forms.find(f => f.stage === 0).id, BAL.startLevel, { shiny: lv, seed: rng() }); m.trained = true; if (awake.includes(id)) m.awake = true; if (awake3.includes(id)) m.awake3 = true; m.hp = maxHp(m); return m;
  });
  return { rng, seed, mode, wave: 0, party, active: 0, money: 100, bag: { cube: 5, gcube: 0, mcube: 0, map: 0 }, perks: {}, biome: 0, path: [0], nextBiome: null,
    rerolls: 0, enemy: [], ei: 0, kind: 'wild', stages: [{}, {}], log: [], over: false, won: false, caughtLines: [],
    die: buildDie(rng), face: 0, fx: null, fxFree: 0, caughtQ: [], group: 0, chest: null, wagon: null,
    askLearn: opts.askLearn === 'good' ? 'good' : !!opts.askLearn,   // 'good' = 좋을 때만 묻기 (true/false 로 바꾸면 설정의 기본값이 처음부터 안 먹어요)   // 기술이 4개일 때 새 기술을 물어볼지 (화면은 늘 true, 봇은 자동)
    // strict: 화면에서 하는 판. 보여 준 보상만 받기·물어본 기술만 배우기·열린 길로만 가기·싸우는 중엔 다음 층 못 가기 등 순서를 엔진이 확인해요
    // (판 기록을 고쳐 만든 가짜 판을 서버가 다시 돌려 볼 때 걸러지게). 보상·길 후보는 한 번 정하면 리롤 전까지 같아요(앱을 껐다 켜도)
    strict: !!opts.strict, awakeLines: awake.slice(), awake3Lines: awake3.slice(), awakeRule: 1, offer: null, offerUsed: false, offerDone: false, rerollOK: false, fled: false, learnQ: [],
    recStart: { lineIds: lineIds.slice(), seed: sd, mode, opts: JSON.parse(JSON.stringify(opts)) }, rec: [], uidNext: UID };
}
// ---------- 16면 주사위 ----------
// 판마다 32종 효과 중 좋음 8·나쁨 4·필드 4를 뽑아 1~16번 면에 배치
function buildDie(rng) {
  const out = [];
  for (const kind of ['good', 'bad', 'field']) {
    const pool = Object.keys(D.DICE_FX).filter(k => D.DICE_FX[k].kind === kind);
    for (let i = 0; i < D.DICE_MIX[kind]; i++) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  }
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
const fx = (run, id) => run.fx === id;
function rollDie(run) {
  const i = Math.floor(run.rng() * run.die.length);
  run.face = i + 1; run.fx = run.die[i];
  return run.face;
}
// 주사위 효과까지 반영한 상성 배율
function effMult(run, type, types) {
  if (!fx(run, 'reverse')) return D.typeMult(type, types);
  return types.reduce((a, t) => { const m = D.typeMult(type, [t]); return a * (m > 1 ? 0.7 : m < 1 ? 1.5 : 1); }, 1);
}
const curBiome = run => D.BIOMES[run.biome];
// 다음 지역 후보: 각 길이 확률로 열린다 (항상 열린 길은 1)
function biomeOptions(run) {
  if (run.strict && run.bOpts && run.bOptsW === run.wave) return run.bOpts.slice();   // 한 번 열린 길은 그대로
  const B = D.BIOMES[run.biome], out = [];
  for (const [id, p] of B.next) if (p >= 1 || run.rng() < p) out.push(id);
  if (!out.length) out.push(B.next[0][0]);
  // ★★ 비밀 지역: 어느 지역에서든 아주 가끔 길이 하나 더 열려요 (21층부터)
  const sec = D.BIOMES.findIndex(b => b.secret);
  if (sec >= 0 && run.biome !== sec && !out.includes(sec) && run.wave + 1 >= 21 && run.rng() < BAL.secret) out.push(sec);
  if (run.strict) { run.bOpts = out.slice(); run.bOptsW = run.wave; }
  return out;
}
function pickBiome(run, opts) {
  if (!run.strict) return opts[Math.floor(run.rng() * opts.length)];
  if (run.bPickW === run.wave) return run.bPick;   // 룰렛 결과도 한 번만
  const o = biomeOptions(run);
  run.bPick = o[Math.floor(run.rng() * o.length)]; run.bPickW = run.wave;
  return run.bPick;
}
const isTransition = w => w > 1 && (w - 1) % 10 === 0;
const waveKind = (w, mode = 'classic') => (mode === 'classic' ? w === BAL.maxWave : w % 50 === 0) ? 'final' : w % 10 === 0 ? 'boss' : w % 10 === 5 ? 'trainer' : 'wild';
const alive = run => run.party.filter(m => m.hp > 0);

const TIER_W = { c: 10, u: 4, r: 1.5 };
function biomeEntries(biome, w, tiers = 'cur') {
  const out = [];
  for (const t of tiers) for (const id of biome.pool[t] || []) {
    const wt = TIER_W[t];
    if (wt > 0 && D.LINES[id] && D.LINES[id].kind !== 'L') out.push({ id, wt });   // 지운 캐릭터 번호·전설은 건너뛰어요(전설은 legend로만)
  }
  return out;
}
// 지역 기믹 (지금 지역). 싸우지 않는 층에도 그대로
const mapGim = run => (D.BIOMES[run.biome] && D.BIOMES[run.biome].gim) || null;
const shinyRate = run => BAL.shinyRate * (mapGim(run) === 'star' ? BAL.star.shiny : 1);
// 이 지역에서 나올 수 있는 전설
const legendsHere = biome => (biome.legend || []).map(id => D.LINES[id]).filter(L => L && L.kind === 'L');
function chooseLine(rng, biome, w, tiers = 'cur', filter, wmul) {
  let pool = biomeEntries(biome, w, tiers).filter(e => !filter || filter(D.LINES[e.id]));
  if (!pool.length) pool = biomeEntries(biome, w, 'cur');
  return D.LINES[wpick(rng, pool, e => e.wt * (wmul ? wmul(e.id) : 1)).id];
}
// 모든 지역을 합친 등장표 (경쟁전 섞기용). 같은 캐릭터는 가장 흔한 등급 하나로
let ALL_BIOME = null;
function allBiome() {
  if (ALL_BIOME) return ALL_BIOME;
  const best = {};
  for (const b of D.BIOMES) for (const t of 'cur') for (const id of (b.pool && b.pool[t]) || []) if (!best[id] || TIER_W[t] > TIER_W[best[id]]) best[id] = t;
  const pool = { c: [], u: [], r: [] };
  for (const [id, t] of Object.entries(best)) pool[t].push(+id);
  return (ALL_BIOME = { name: TS('모든 지역'), pool });
}
// 야생·패거리 캐릭터 고르기: 경쟁전은 일정 비율을 모든 지역에서, 최근에 나온 종류는 덜 나오게
function pickFoeLine(run, biome, w, tiers = 'cur', filter) {
  if (run.mode !== 'ranked') return chooseLine(run.rng, biome, w, tiers, filter);
  const R = BAL.ranked, recent = run.recentLines || [];
  const src = run.rng() < R.mix ? allBiome() : biome;
  const line = chooseLine(run.rng, src, w, tiers, filter, id => recent.includes(id) ? R.recentW : 1);
  run.recentLines = recent.filter(id => id !== line.id).concat([line.id]).slice(-R.recent);
  return line;
}
// 이 판에서 전설이 나올 수 있는 곳: 경쟁전은 어느 지역에서든, 나머지는 자기 지역에서만
const legendsFor = (run, biome) => run.mode === 'ranked' ? D.LINE_LIST.filter(L => L.kind === 'L') : legendsHere(biome);
function startWave(run) {
  if (run.strict && (run.over || run.pvp || (run.wave > 0 && !run.battleOver))) return [];   // 싸우는 중·끝난 판은 다음 층으로 못 가요
  if (run.mode === 'ranked' && run.wave >= BAL.ranked.maxWave) {   // 경쟁전: 마지막 층 보상까지 받고 다음으로 가면 끝 → 그 파티로 1대1
    if (run.over || !run.battleOver || run.fled) return [];
    run.over = true; run.won = true; return [{ t: 'victory', ranked: true }];
  }
  run.wave++;
  run.rerolls = 0;
  const w = run.wave, rng = run.rng;
  const ev = [];
  if (isTransition(w)) {
    if (run.nextBiome == null) run.nextBiome = pickBiome(run, biomeOptions(run));
    run.biome = run.nextBiome; run.nextBiome = null; run.path.push(run.biome);
    for (const m of run.party) if (P1(m, 39)) m.hpUp = Math.min(0.2, (m.hpUp || 0) + bySt(m, [0.01, 0.02, 0.03]));   // 가을걷이
    for (const m of run.party) { m.hp = maxHp(m); m.status = null; m.sleep = 0; }
    const B = D.BIOMES[run.biome];
    ev.push({ t: 'biome', id: run.biome, name: B.name, rare: !!B.rare, secret: !!B.secret, gim: B.gim || null });
  }
  const lead = run.party[0];   // 왕의 위엄: 대장이 거위 국왕(각성)이면 다른 동료 최대 체력 +10%
  for (const m of run.party) { const a = lead && lead !== m && lead.hp > 0 && P2(lead, 19) ? 0.1 : 0; if ((m.aura || 0) !== a) { const before = maxHp(m); m.aura = a; if (m.hp > 0) m.hp = Math.max(1, Math.min(maxHp(m), m.hp + maxHp(m) - before)); } }
  const biome = curBiome(run);
  run.kind = waveKind(w, run.mode);
  run.offer = null; run.offerUsed = false; run.offerDone = false; run.rerollOK = false; run.fled = false; run.learnQ = [];
  run.group = 0; run.chest = null; run.wagon = null; run.caughtQ = []; run.rush = false;
  if (run.kind === 'wild' && w > 1) {   // 특별 층은 야생 층 대신 나와요
    const r = rng();
    if (r < BAL.special.wagon) run.kind = 'shop';
    else if (r < BAL.special.wagon + BAL.special.chest * (teamHas(run, 0, 70) ? 2 : 1)) run.kind = 'chest';
  }
  if (run.kind === 'shop' || run.kind === 'chest') { run.face = 0; run.fx = null; }   // 싸우지 않는 층은 주사위도 없어요
  else { rollDie(run); if (D.DICE_FX[run.fx].kind === 'bad' && teamHas(run, 0, 80)) { rollDie(run); run.oz = 1; } else run.oz = 0; }   // 위대한 사기꾼: 나쁜 면이면 한 번 다시
  run.fxFree = fx(run, 'reroll') ? 1 : 0;
  run.battleOver = false;
  run.stages = [{}, {}];
  run.ei = 0;
  run.berryUsed = {}; run.bandUsed = {}; run.transUsed = {}; run.turn = 0;
  run.needSwitch = false; run.pivot = null; run.queue = null;
  run.field = null; run.warp = 0; run.fuse = [null, null]; run.turret = [null, null]; run.btl = {}; run.legendBoss = false;
  mapField(run);
  for (const m of run.party) { m.bt = {}; m.bp = {}; if (!m.grow) m.grow = {}; }
  if (playerMon(run).hp <= 0) run.active = Math.max(0, run.party.findIndex(m => m.hp > 0));
  const L = Math.max(2, BAL.wildLevel(w) + (fx(run, 'weak') ? -3 : fx(run, 'strong') ? 3 : 0));
  if (run.kind === 'shop') {
    run.enemy = []; run.battleOver = true;
    run.wagon = { bought: {}, stock: wagonStock(run) };
    ev.push({ t: 'special', kind: 'shop', text: TS('딸랑딸랑… 돼지마차 상점이 길가에 멈춰 섰다!') });
    return ev;
  }
  if (run.kind === 'chest') {
    run.enemy = []; run.battleOver = true;
    let r = rng(), g = 0;
    while (g < BAL.chest.length - 1 && r >= BAL.chest[g][0]) { r -= BAL.chest[g][0]; g++; }
    const crow = teamHas(run, 0, 23);
    if (crow && g < BAL.chest.length - 1 && rng() < 0.2) { g++; pas(ev, 0, 23, false, TS('반짝이 수집! 상자가 한 단계 좋아졌다!')); }
    const [, lo, hi] = BAL.chest[g];
    run.chest = { grade: g, gold: Math.round(BAL.money(w) * (lo + rng() * (hi - lo)) * (crow ? 1.5 : 1)), opened: false };
    ev.push({ t: 'special', kind: 'chest', grade: g, text: TL`길 한가운데 ${CHEST_NAMES[g]}가 놓여 있다!` });
    return ev;
  }
  if (run.kind === 'wild') {
    // 전설: 자기 지역에서만, 아주 낮은 확률로 단독 등장 (무리에는 안 섞여요)
    const RL = run.mode === 'ranked' ? BAL.ranked.legend : BAL.legend;
    const legs = legendsFor(run, biome), lr = mapGim(run) === 'star' ? Math.max(BAL.star.legend, RL.wild) : RL.wild;
    if (legs.length && w >= RL.wildFrom && rng() < lr) {
      const LL = pick(rng, legs), lv = L + 2;
      run.enemy = [newMon(LL.forms[0].id, lv, { shiny: shinyOf(rng(), shinyRate(run)), seed: rng(), wild: true })];
      ev.push({ t: 'legend', line: LL.id, text: TL`땅이 울린다… 전설의 ${josa(LL.forms[0].name, '이', '가')} 모습을 드러냈다!` });
    } else {
    let n = 1;
    if (w >= BAL.group.from && rng() < BAL.group.rate) n = wpick(rng, BAL.group.sizes, x => x[1])[0];
    const lead = pickFoeLine(run, biome, w).id;
    run.enemy = [];
    for (let i = 0; i < n; i++) {
      const lineId = i === 0 || rng() < 0.5 ? lead : pickFoeLine(run, biome, w).id;   // 무리는 절반쯤 같은 종류
      const lv = L + Math.floor(rng() * 3) - 1 - (n >= 4 ? 1 : 0);
      run.enemy.push(newMon(wildForm(lineId, lv), lv, { shiny: shinyOf(rng(), shinyRate(run)), seed: rng(), wild: true }));
    }
    run.group = n > 1 ? n : 0;
    if (n > 1) ev.push({ t: 'msg', text: TL`야생 무리다! ${josa(formOf(run.enemy[0]).name, '이', '가')} 앞장선 ${n}마리가 나타났다!` });
    else ev.push({ t: 'msg', text: TL`야생 ${josa(formOf(run.enemy[0]).name, '이', '가')} 나타났다!` });
    }
  } else if (run.kind === 'trainer') {
    // 패거리 전투(5·15·25…층): 사람 트레이너 대신 그 지역 캐릭터들이 무리를 지어 덤벼요. 마지막에 나오는 대장은 레벨 +2
    const n = w < 15 ? 2 : 3;
    run.enemy = [];
    for (let i = 0; i < n; i++) {
      const lv = L + Math.floor(rng() * 3) - 1;
      const lead = i === n - 1, tl = lv + (lead ? BAL.gang.lead : 0), tm = newMon(wildForm(pickFoeLine(run, biome, w, lead ? 'ur' : 'cu').id, tl), tl, { shiny: shinyOf(rng(), shinyRate(run)), seed: rng() }); tm.trained = lead; tm.hp = maxHp(tm);
      run.enemy.push(tm);
    }
    run.trainer = TL`${formOf(run.enemy[n - 1]).name} 패거리`;
    ev.push({ t: 'msg', text: TL`${josa(run.trainer, '이', '가')} 길을 막는다! (모두 ${n}마리)` });
  } else if (run.kind === 'boss' && run.mode === 'classic' && w === BAL.rush.wave) {
    // 백 층의 관문: 지나온 지역(지금 지역 빼고)의 주인 둘 → 마지막에 전설. 전설이 없으면 지금 지역의 주인
    const R = BAL.rush, past = [...new Set(run.path.slice(0, -1))].filter(b => b !== run.biome);
    const from = [];
    while (from.length < 2) { const opts = past.filter(b => !from.includes(b)); from.push(opts.length ? pick(rng, opts) : run.biome); }
    const legends = D.LINE_LIST.filter(x => x.kind === 'L'), home = legendsHere(biome);
    const lines = from.map(b => chooseLine(rng, D.BIOMES[b], w, 'cur', x => x.kind === '3' || x.kind === '1'));
    lines.push(legends.length ? pick(rng, home.length ? home : legends) : chooseLine(rng, biome, w, 'cur', x => x.kind === '3' || x.kind === '1'));
    run.enemy = lines.map((line, i) => { const lv = L + R.lv[i]; return newMon(line.forms[line.forms.length - 1].id, lv, { hpMul: R.hp[i], boss: true, shiny: shinyOf(rng(), shinyRate(run)), seed: rng() }); });
    run.rush = true;
    ev.push({ t: 'msg', text: TL`${w}층 · 백 층의 관문! 지나온 지역의 주인들과 전설이 길을 막는다!` });
    ev.push({ t: 'msg', text: TL`첫 번째로 ${josa(formOf(run.enemy[0]).name, '이', '가')} 나섰다! (모두 ${run.enemy.length}마리)` });
  } else if (run.kind === 'boss') {
    const RL = run.mode === 'ranked' ? BAL.ranked.legend : BAL.legend, legs = legendsFor(run, biome);
    if (legs.length && w >= RL.bossFrom && rng() < RL.boss) {   // 낮은 확률로 전설이 이 지역의 주인. 이기면 보상이 전부 레전더리
      const LL = pick(rng, legs), lv = L + 2;
      run.enemy = [newMon(LL.forms[0].id, lv, { hpMul: BAL.bossHp(w), boss: true, shiny: shinyOf(rng(), shinyRate(run)), seed: rng() })];
      run.legendBoss = true;
      ev.push({ t: 'legend', line: LL.id, boss: true, text: TL`하늘이 어두워진다… 전설의 ${josa(LL.forms[0].name, '이', '가')} ${biome.name}의 주인으로 나타났다!` });
    } else {
    const line = chooseLine(rng, biome, w, 'cur', x => x.kind === '3' || x.kind === '1');
    const lv = L + 2;
    const nat = D.FORMS[wildForm(line.id, lv)].stage;
    const f = line.forms[Math.min(line.forms.length - 1, nat + (w >= 20 ? 1 : 0))];
    run.enemy = [newMon(f.id, lv, { hpMul: BAL.bossHp(w), boss: true, shiny: shinyOf(rng(), shinyRate(run)), seed: rng() })];
    ev.push({ t: 'msg', text: TL`${biome.name}의 주인 ${josa(f.name, '이', '가')} 길을 막는다!` });
    }
  } else {
    // 마지막 층: 일반 200층은 늘 전설 8종 중 하나(지역 상관없이). 엔드리스 50층마다·경쟁전 50층은 낮은 확률로 전설(그 지역 전설, 없으면 아무 전설),
    // 아니면 강해진 지역 주인 (최종 모습 · 레벨 +BAL.final.lv · 체력 배율 큼). 못 잡아요
    const top = run.mode === 'classic', F = BAL.final, lv = L + (top ? F.topLv : F.lv), hpMul = top ? F.topHp : BAL.endlessBossHp(w);
    const legs = D.LINE_LIST.filter(x => x.kind === 'L'), home = legendsFor(run, biome);
    if (legs.length && (top || rng() < F.legend)) {
      const LL = pick(rng, top || !home.length ? legs : home), f = LL.forms[LL.forms.length - 1];
      run.enemy = [newMon(f.id, lv, { hpMul, boss: true, shiny: shinyOf(rng(), shinyRate(run)), seed: rng() })];
      run.legendBoss = true;
      ev.push({ t: 'legend', line: LL.id, boss: true, final: true, top, text: top ? TL`200층 꼭대기… 마지막 전설 ${josa(f.name, '이', '가')} 기다리고 있었다!` : TL`${w}층의 마지막 관문… 전설의 ${josa(f.name, '이', '가')} 기다리고 있었다!` });
    } else {
      const line = chooseLine(rng, biome, w, 'cur', x => x.kind === '3' || x.kind === '1'), f = line.forms[line.forms.length - 1];
      run.enemy = [newMon(f.id, lv, { hpMul, boss: true, shiny: shinyOf(rng(), shinyRate(run)), seed: rng() })];
      ev.push({ t: 'msg', text: TL`${w}층의 마지막 관문! 한층 강해진 ${biome.name}의 주인 ${josa(f.name, '이', '가')} 길을 막는다!` });
    }
  }
  for (const m of run.enemy) { m.scale = BAL.enemyScale(w); m.bt = {}; m.bp = {}; }
  wakeFoes(run, ev);
  ev.push({ t: 'dice', face: run.face, fx: run.fx, oz: run.oz || 0 });
  if (fx(run, 'fresh')) {
    for (const m of run.party) if (m.hp > 0) { m.hp = Math.min(maxHp(m), m.hp + Math.ceil(maxHp(m) * 0.3)); m.status = null; m.sleep = 0; }
    const a = playerMon(run); ev.push({ t: 'heal', side: 0, hp: a.hp, max: maxHp(a), text: TS('상쾌한 바람! 파티 전원이 기운을 차렸다.') });
  }
  if (fx(run, 'cursed') && !playerMon(run).status) inflict(run, playerMon(run), 0, 'psn', ev);
  run.cur = null;
  if (run.kind !== 'shop' && run.kind !== 'chest') {
    onEnter(run, 0, ev); onEnter(run, 1, ev);
    if (run.fx && D.DICE_FX[run.fx].kind === 'bad' && teamHas(run, 0, 80, true)) { pas(ev, 0, 80, true, TS('커튼 뒤의 마법사가 몰래 도와준다!')); addStages(run, 0, { def: 1 }, ev); }
  }
  return ev;
}

// ---------- 전투 ----------
const enemyMon = run => run.enemy[run.ei];
const playerMon = run => run.party[run.active];
const sideMon = (run, s) => s === 0 ? playerMon(run) : enemyMon(run);
const nameOf = (run, s, m) => (s === 1 && run.kind === 'wild' ? TL`야생 ${formOf(m).name}` : formOf(m).name);
const roll = (run, ch, m) => ch >= 100 || (m && m.bt && m.bt.fate) || run.rng() * 100 < ch * (P2(m, 89) ? 2 : 1);   // 짓궂은 행운: 추가 효과 확률 2배
const msg = (ev, text) => ev.push({ t: 'msg', text });
const bt = m => m.bt || (m.bt = {});
const bp = m => m.bp || (m.bp = {});
const STAT_NAME = { atk: TS('공격'), def: TS('방어'), spd: TS('속도') };
// 나쁜 효과(씻어내기로 지워지는 것)
const BAD = ['heat', 'bleed', 'chill', 'frozen', 'seed', 'bind', 'cage', 'shock', 'soak', 'corrode', 'mark', 'blind', 'confuse', 'drowsy', 'fear', 'hush', 'disable', 'trap', 'gas', 'nightmare', 'encore', 'torment', 'fever', 'etch', 'siphon', 'ctrl', 'grudge', 'quash', 'powder', 'stop', 'knell'];
const hasBad = m => BAD.some(k => m.bt && m.bt[k]) || (m.bp && (m.bp.crack || m.bp.doom));
function clearBad(m) { for (const k of BAD) delete m.bt[k]; m.bp.crack = 0; m.bp.doom = 0; }
const ST_IMMUNE = { brn: ['fire'], psn: ['metal'], rot: ['metal'], par: ['elec'], fbt: ['ice'] };

// 내가 지금 가진 기술 (모습 베끼기·멍때리기·빼앗은 기술 반영)
function movesOf(m) {
  const b = m.bt || {}, p = m.bp || {};
  const ms = b.xform ? b.xform.moves.slice() : m.moves.slice();
  if (p.forgot && p.forgot.n > 0 && ms[p.forgot.slot]) ms[p.forgot.slot] = 'blank';
  if (b.stolen) ms.push(b.stolen);
  return ms;
}
// 지금 이 기술을 못 쓰는 이유 ('' 이면 쓸 수 있음)
function moveBlock(run, s, m, id) {
  const mv = MV(id), b = m.bt || {}, p = m.bp || {};
  if (!mv) return TS('없음');
  if (!gradeOK(m, id)) return TS('레벨 부족');
  if (b.cool && b.cool[id] > 0) return TL`쿨타임 ${b.cool[id]}`;
  if (mv.once && p.once && p.once[id]) return TS('이번 전투 사용함');
  if (p.banned === id) return TS('빼앗김');
  if (b.disable && b.disable.id === id) return TS('봉쇄');
  if (b.encore && b.encore.id !== id) return TS('회로 고장');
  if (b.torment && b.last === id) return TS('꼬투리');
  if (b.hush && mv.cat === 'sta' && id !== 'blank') return TS('입막음');
  if (b.fear === 1 && mv.cat === 'atk') return TS('겁먹음');
  if (b.lockBy) { const o = sideMon(run, 1 - s); if (o && o.uid === b.lockBy && movesOf(o).includes(id)) return TS('자물쇠'); }
  // 몽유병: 깨어 있어도 쓸 수 있어요(졸면서 회복)
  return '';
}
const usableList = (run, s) => { const m = sideMon(run, s); return movesOf(m).filter(id => !moveBlock(run, s, m, id)); };
// 고를 수 없이 정해진 행동 (쉼·모으기·광란·앙심, 쓸 기술이 없을 때)
function forcedMove(run, s) {
  const m = sideMon(run, s); if (!m) return null;
  const b = m.bt || {};
  if (b.recharge > 0) return '_rest';
  if (b.charging) return b.charging.id;
  if (b.rampage) return b.rampage.id;
  if (b.bide) return 'metal_bide';
  if (!usableList(run, s).length) return b.fear === 1 ? '_cower' : 'struggle';
  return null;
}
// 교체·도망이 막혔는지
function canSwitch(run, s = 0) {
  const m = sideMon(run, s), b = m.bt || {}, o = sideMon(run, 1 - s);
  if (b.trap || b.rooted) return false;
  if ((b.bind || b.cage) && o && o.hp > 0 && o.uid === b.bindBy) return false;
  return true;
}
const hasAlly = run => run.party.some((m, i) => m.hp > 0 && i !== run.active);

function fieldMult(run, type) {
  if (!run.field) return 1;
  const F = D.FIELDS[run.field.id];
  if (F.boost === type) return 1.3;
  if (run.field.id === 'rain' && type === 'fire') return 0.7;
  return 1;
}
function speedOf(run, s) {
  const m = sideMon(run, s);
  let v = stat(m, 'spd', run.stages[s]);
  if (run.field && run.field.id === 'snow' && !typesOf(m).includes('ice') && !P2(m, 42)) v *= 0.8;
  if (mapGim(run) === 'rust' && typesOf(m).includes('metal')) v *= BAL.gim.rust;
  v *= forgeMul(run, m, 'spd');
  if (P1(m, 28) && run.field && run.field.id === 'rain') v *= 2;                // 비 오는 날
  if (P1(m, 85) && run.field && run.field.id === 'snow') v *= 1.3;              // 긴 겨울밤
  if (P1(m, 45)) { const o = sideMon(run, 1 - s); if (o && o.hp > 0) { const r = o.hp / maxHp(o), k = bySt(m, [r <= 0.25 ? 1 : 0, r <= 0.5 ? 1 : 0, r <= 0.25 ? 2 : r <= 0.5 ? 1 : 0]); v *= (2 + k) / 2; } }   // 피 냄새
  const drum = teamOf(run, s).find(x => x !== m && x.hp > 0 && P1(x, 66)); if (drum) v *= 1 + bySt(drum, [0.1, 0.15]);   // 행진 북소리
  return v;
}

// 패시브 위력 배율: 공격하는 쪽
function pasAtk(run, att, def, mv, as, ds, eff, tg) {
  const tm = (v, key) => { if (tg && v !== 1) tg.push(as + ':' + key); return v; };   // tg: 이번 피해에 실제로 보탠 패시브 (화면에 이름을 띄우려고)
  let k = 1; const ab = att.bt || {}, ap = att.bp || {}, db = def.bt || {}, ty = mv.type;
  if (P1(att, 1) && att.hp <= maxHp(att) / 3) k *= tm(1.3, 'p1:1');
  if (P2(att, 1) && eff > 1) k *= tm(1.25, 'p2:1');
  if (P2(att, 2) && (mv.pri || 0) > 0) k *= tm(1.5, 'p2:2');
  if (P2(att, 11) && typesOf(def).includes('shadow')) k *= tm(1.3, 'p2:11');
  if (P2(att, 62) && run.turn % 2 === 0) k *= tm(1.25, 'p2:62');   // 셈여림: 짝수 턴(세게)
  if (P3(att, 83) && ab.nibUse > 0) k *= tm(1 + 0.5 * ab.nibUse, 'p3:83');   // 기다림의 미학: 입질 1개당 +50%
  if (P1(att, 65) && innKnows(att, def)) k *= tm(1 + bySt(att, [0.15, 0.25]), 'p1:65');   // 숙박부
  if (P1(att, 12) && ty === 'fire') k *= tm(1 + Math.min(bySt(att, [0.15, 0.25, 0.4]), 0.05 * (ap.crown || 0)), 'p1:12');
  if (P2(att, 15)) k *= tm(1 + 0.08 * Math.max(0, run.stages[as].spd || 0), 'p2:15');
  if (P1(att, 21) && ab.lab) k *= tm(ab.lab, 'p1:21');
  if (P2(att, 27) && speedOf(run, as) < speedOf(run, ds)) k *= tm(1.2, 'p2:27');
  if (P2(att, 30) && def.level < att.level) k *= tm(1.15, 'p2:30');
  if (P1(att, 31) && ab.ram && ab.ram.id === mv.id) k *= tm(1 + bySt(att, [0.1, 0.15, 0.2]) * ab.ram.n, 'p1:31');
  if (P1(att, 34) && (ty === 'shadow' || ty === 'fire')) k *= tm(1 + 0.04 * (ap.souls || 0), 'p1:34');
  if (P2(att, 37) && (run.stages[ds].spd || 0) <= -1) k *= tm(1.25, 'p2:37');
  if (P1(att, 38) && def.hp <= maxHp(def) / 2) k *= tm(1 + bySt(att, [0.15, 0.25, 0.35]), 'p1:38');
  if (P2(att, 38) && run.group) k *= tm(1 + 0.1 * (run.enemy.length - run.ei), 'p2:38');
  if (P1(att, 42) && speedOf(run, as) > speedOf(run, ds)) k *= tm(1 + bySt(att, [0.1, 0.15, 0.2]), 'p1:42');
  if (P2(att, 47) && (db.bind || db.cage || db.trap)) k *= tm(1.25, 'p2:47');
  if (P2(att, 48) && ab.hammer) k *= tm(2, 'p2:48');
  if (P1(att, 50) && ab.fall) k *= tm(bySt(att, [1.3, 1.6]), 'p1:50');
  if (P2(att, 52) && ab.lantern && (ty === 'fire' || ty === 'leaf')) k *= tm(1.5, 'p2:52');
  if (P2(att, 53) && (db.blind || db.confuse || db.fear)) k *= tm(1.3, 'p2:53');
  if (P2(att, 59) && run.field) k *= tm(1.1, 'p2:59');
  if (P2(att, 61) && ab.prev && MV(ab.prev) && MV(ab.prev).type !== ty) k *= tm(1.25, 'p2:61');
  if (P2(att, 63) && def.status === 'slp') k *= tm(1.5, 'p2:63');
  if (P2(att, 66) && stat(def, 'def', run.stages[ds]) > stat(def, 'atk', run.stages[ds])) k *= tm(1.25, 'p2:66');
  if (P2(att, 69) && !formOf(att).types.includes(ty)) k *= tm(1.3, 'p2:69');
  if (P2(att, 87) && ty === 'metal' && db.acted) k *= tm(1.25, 'p2:87');
  if (P1(att, 88) && ab.sky) k *= tm(1.3, 'p1:88');
  if (P2(att, 90)) k *= tm(1.3, 'p2:90');   // 밤의 귀족 (대가: 회복 도구로 회복 못 함)
  return k;
}
// 패시브 피해 배율: 맞는 쪽
function pasDef(run, att, def, mv, as, ds, eff, tg) {
  const tm = (v, key) => { if (tg && v !== 1) tg.push(ds + ':' + key); return v; };   // tg: 이번 피해에 실제로 보탠 패시브 (화면에 이름을 띄우려고)
  let k = 1; const db = def.bt || {}, ab = att.bt || {}, mx = maxHp(def);
  if (P2(def, 11) && typesOf(att).includes('shadow')) k *= tm(0.85, 'p2:11');
  if (P2(def, 62) && run.turn % 2 === 1) k *= tm(0.8, 'p2:62');   // 셈여림: 홀수 턴(여리게)
  if (P3(def, 84) && db.fore && db.fore.uid === att.uid && db.fore.id === mv.id) k *= tm(0.4, 'p3:84');   // 복선
  if (P3(def, 86) && db.ring > 0) k *= tm(1 - 0.04 * Math.min(10, db.ring), 'p3:86');   // 나이테
  if (P1(def, 65) && innKnows(def, att)) k *= tm(1 - bySt(def, [0.15, 0.25]), 'p1:65');   // 숙박부
  if (P1(def, 17) && def.status === 'slp') k *= tm(0.7, 'p1:17');
  if (P2(def, 25) && ds === 0) k *= tm(1 - Math.min(0.15, 0.03 * Math.floor(run.money / 1000)), 'p2:25');
  if (P1(def, 26) && def.hp <= mx / 2) k *= tm(1 - bySt(def, [0.2, 0.35]), 'p1:26');
  if (P2(def, 31) && db.ram && db.ram.n >= 1) k *= tm(0.8, 'p2:31');
  if (P1(def, 35) && eff > 1) k *= tm(1 - bySt(def, [0.15, 0.2, 0.25]), 'p1:35');
  if (P1(def, 36) && att.level > def.level) k *= tm(1 - bySt(def, [0.15, 0.2, 0.25]), 'p1:36');
  if (P2(def, 60) && def.hp >= mx) k *= tm(0.6, 'p2:60');
  if (P2(def, 64)) k *= tm(1 - 0.05 * Math.max(0, run.stages[ds].spd || 0), 'p2:64');
  if (db.gate) k *= 0.7;
  if (P2(def, 78) && typesOf(def).some(t => typesOf(att).includes(t))) k *= tm(0.8, 'p2:78');
  if (P1(def, 81) && def.hp >= mx / 2) k *= tm(0.85, 'p1:81');
  if (P1(def, 82) && ab.prev === mv.id) k *= tm(0.75, 'p1:82');
  if (P2(def, 85) && ab.chill > 0) k *= tm(0.8, 'p2:85');
  if (P1(def, 91)) { const miss = Math.min(5, BAL.party - teamAll(run, ds).filter(x => x.hp > 0).length); if (miss > 0) k *= 1 - bySt(def, [0.04, 0.05, 0.06]) * miss; }   // 외로운 종탑
  if (db.hair) k *= 1 - db.hair;
  return k;
}
const stageSum = st => (st.atk || 0) + (st.def || 0) + (st.spd || 0);
function calcDamage(run, att, def, move, as, ds, o = {}) {
  const rng = run.rng;
  const am = o.foul ? def : att, aside = o.foul ? ds : as;
  const dst = P2(att, 41) && !o.ignore ? Object.assign({}, run.stages[ds], { def: Math.min(0, run.stages[ds].def || 0) }) : run.stages[ds];   // 들배지기: 올린 방어 무시
  if (o.tags && P2(att, 41) && !o.ignore && (run.stages[ds].def || 0) > 0) o.tags.push(as + ':p2:41');
  const ak = move.sp === 'press' ? 'def' : 'atk';   // 방패 밀치기: 내 방어로
  const A = stat(am, ak, run.stages[aside]) * forgeMul(run, am, ak), Df = stat(def, 'def', o.ignore ? null : dst) * forgeMul(run, def, 'def');
  const pow = o.pow || move.pow || 40;
  const base = ((2 * att.level / 5 + 2) * pow * A / Df) / 50 + 2;
  const stab = typesOf(att).includes(move.type) ? 1.5 : 1;
  let eff = effMult(run, move.type, typesOf(def));
  if (o.ignore && eff < 1) eff = 1;
  const tg = o.tags;
  if (P2(att, 34) && eff < 1) { eff = 1; if (tg) tg.push(as + ':p2:34'); }   // 길 밝히는 등불
  const db = def.bt || {}, ab = att.bt || {};
  let wet = 1;
  if (db.soak) { if (move.type === 'elec' || move.type === 'ice') wet = 1.5; else if (move.type === 'fire') wet = 0.5; }
  let crit;
  if (ab.aim) { crit = true; ab.aim = 0; }
  else if (ab.fate || move.crit >= 2) crit = true;
  else if (P2(att, 46) && stageSum(run.stages[ds]) > stageSum(run.stages[as])) { crit = true; if (tg) tg.push(as + ':p2:46'); }   // 판결
  else if (P2(att, 88) && move.type === 'elec' && def.status === 'par') { crit = true; if (tg) tg.push(as + ':p2:88'); }   // 왕의 낙뢰
  else crit = rng() < (move.crit ? 1 / 8 : 1 / 16) + 0.08 * H(att, 'glasses') * (mapGim(run) === 'forge' ? BAL.gim.forge : 1) + (as === 0 && fx(run, 'crit') ? 0.25 : 0) + (P1(att, 79) ? 0.05 : 0) + (mapGim(run) === 'ore' ? BAL.gim.ore : 0);
  const ts = H(att, 'ts_' + move.type) ? 1.5 : 1;
  let dice = 1;
  if (as === 0 && fx(run, 'rage')) dice *= 1.3;
  if (ds === 0 && fx(run, 'wall')) dice *= 0.7;
  if (fx(run, 'glass')) dice *= 1.5;
  if (run.fx && D.DICE_FX[run.fx].type === move.type) dice *= 1.5;
  const field = fieldMult(run, move.type) * gimMult(run, move.type);
  const mark = db.mark ? 1.3 : 1;
  const crack = 1 + 0.1 * ((def.bp && def.bp.crack) || 0);
  let charge = 1;
  if (move.type === 'elec' && ab.charge && !o.est) { charge = 2; ab.charge = 0; }
  const pact = move.type === 'shadow' && att.bp && att.bp.pact ? 1.5 : 1;
  const half = o.half ? 0.5 : 1;
  const pk = pasAtk(run, att, def, move, as, ds, eff, tg) * pasDef(run, att, def, move, as, ds, eff, tg);
  if (tg && crit && P1(att, 79)) tg.push(as + ':p1:79');   // 흑요석 부리: 급소 2배
  const dmg = Math.max(1, Math.floor(base * stab * eff * wet * ts * dice * field * mark * crack * charge * pact * half * pk * (crit ? (P1(att, 79) ? 2 : 1.5) : 1) * (0.85 + rng() * 0.15)));
  return { dmg, eff: eff * wet, crit };
}

// ----- 상태이상 · 효과 -----
function inflict(run, m, side, st, ev, quiet) {
  if (!m || m.hp <= 0) return false;
  const nm = nameOf(run, side, m), b = bt(m);
  if (side === 0 && fx(run, 'immune')) { if (!quiet) msg(ev, TL`주사위 효과 [면역]! ${josa(nm, '은', '는')} 멀쩡하다.`); return false; }
  if (b.bubble || b.aegis) { if (!quiet) msg(ev, TL`${josa(nm, '은', '는')} ${b.aegis ? TS('절대 영역') : TS('보호 거품')}에 지켜지고 있다!`); return false; }
  if (st === 'slp' && run.field && run.field.id === 'bustle') { if (!quiet) msg(ev, TL`왁자지껄해서 ${josa(nm, '은', '는')} 잠들지 못한다!`); return false; }
  if ((ST_IMMUNE[st] || []).some(t => typesOf(m).includes(t))) { if (!quiet) msg(ev, TL`${nm}에게는 효과가 없는 것 같다…`); return false; }
  if ((st === 'brn' && P1(m, 61)) || (st === 'slp' && P2(m, 32)) || (typesOf(m).includes('leaf') && teamHas(run, side, 58, true))) {   // 타는 수염 · 늦잠 금지 · 고대신의 가호
    if (!quiet) pas(ev, side, P1(m, 61) ? 61 : P2(m, 32) ? 32 : 58, !P1(m, 61), TL`${josa(nm, '은', '는')} 멀쩡하다!`);
    return false;
  }
  if (m.status) {
    const swap = (st === 'brn' && m.status === 'fbt') || (st === 'fbt' && m.status === 'brn');
    if (!swap) { if (!quiet) msg(ev, TL`${josa(nm, '은', '는')} 이미 ${D.STATUS[m.status].name} 상태다.`); return false; }
  }
  m.status = st; m.sleep = st === 'slp' ? 1 + Math.floor(run.rng() * 3) + (mapGim(run) === 'haunt' ? BAL.gim.haunt : 0) : 0;
  if (st === 'slp' && teamHas(run, side, 75)) m.sleep = Math.min(m.sleep, 1);   // 딸랑 방울: 1턴 만에 깨요
  if (st === 'slp' && P2(m, 17)) { const sg = run.stages[side]; for (const k of ['atk', 'def', 'spd']) if ((sg[k] || 0) < 0) sg[k] = 0; }   // 깊은 잠
  if (st === 'rot') b.rotN = 0;
  b.drowsy = 0;
  const actor = run.cur === 1 - side ? sideMon(run, 1 - side) : null;
  if (actor && P2(actor, 43) && st === 'psn') b.plague = 2;   // 역병 확산
  const txt = { psn: TL`${josa(nm, '은', '는')} 독에 걸렸다!`, brn: TL`${josa(nm, '은', '는')} 화상을 입었다!`, par: TL`${josa(nm, '은', '는')} 마비되었다!`, slp: TL`${josa(nm, '은', '는')} 잠들어 버렸다!`, rot: TL`${josa(nm, '은', '는')} 몸이 썩어 들어간다!`, fbt: TL`${josa(nm, '은', '는')} 동상에 걸렸다!` }[st];
  ev.push({ t: 'status', side, st, text: txt });
  if (actor && P2(actor, 40)) { pas(ev, 1 - side, 40, true); const k = pick(run.rng, ['mark', 'heat', 'chill']); addVol(run, m, side, k, k === 'mark' ? 3 : 1, ev, 1 - side); }   // 마녀의 솥
  return true;
}
function addStages(run, s, ch, ev, quiet) {
  const m = sideMon(run, s); if (!m || m.hp <= 0) return false;
  const st = run.stages[s], nm = nameOf(run, s, m), byFoe = run.cur === 1 - s, w = sideMon(run, 1 - s), watch = !run.noWatch && w && w.hp > 0 && P1(w, 46);
  let did = false; const took = {};
  for (const k of Object.keys(ch)) {
    let d = ch[k]; if (!d) continue;
    if (mapGim(run) === 'banner') d += Math.sign(d) * BAL.gim.banner;   // 옛 군기: 1단계 더
    if (d < 0 && (bt(m).aegis)) { if (!quiet) msg(ev, TL`${josa(nm, '은', '는')} 절대 영역에 지켜지고 있다!`); continue; }
    if (d < 0 && byFoe && P1(m, 55) && (k === 'def' || D.FORMS[m.formId].stage >= 1)) { if (!quiet) pas(ev, s, 55, false, TL`${nm}의 능력은 떨어지지 않는다!`); continue; }   // 압력 적응
    if (d < 0 && byFoe && P2(m, 22) && (bp(m).laugh || 0) < 2) { bp(m).laugh = (bp(m).laugh || 0) + 1; d = -d; if (!quiet) pas(ev, s, 22, true, TL`${josa(nm, '은', '는')} 울다가 웃어 버렸다!`); }   // 눈물 뒤의 웃음
    if (d > 0 && watch) { d--; took[k] = 1; pas(ev, 1 - s, 46, false, TL`감시하는 눈이 ${nm}의 ${STAT_NAME[k]} 상승을 1단계 지웠다!`); if (!d) continue; }   // 감시하는 눈
    const cur = st[k] || 0, nv = clamp(cur + d, -BAL.stageCap, BAL.stageCap);
    if (nv === cur) { if (!quiet) msg(ev, d > 0 ? TL`${nm}의 ${josa(STAT_NAME[k], '은', '는')} 더 이상 오르지 않는다!` : TL`${nm}의 ${josa(STAT_NAME[k], '은', '는')} 더 이상 떨어지지 않는다!`); continue; }
    st[k] = nv; did = true;
    if (k === 'def' && nv > cur && P2(m, 24) && m.hp < maxHp(m)) heal(run, s, m, maxHp(m) / 10, ev, TL`이끼 담요가 ${josa(nm, '을', '를')} 감쌌다.`);
    const a = Math.abs(nv - cur), sn = josa(STAT_NAME[k], '이', '가');   // 언어마다 문장 통째로 (정도·오름/내림)
    const text = d > 0 ? (a >= 3 ? TL`${nm}의 ${sn} 엄청나게 올랐다!` : a === 2 ? TL`${nm}의 ${sn} 크게 올랐다!` : TL`${nm}의 ${sn} 올랐다!`)
      : (a >= 3 ? TL`${nm}의 ${sn} 엄청나게 떨어졌다!` : a === 2 ? TL`${nm}의 ${sn} 크게 떨어졌다!` : TL`${nm}의 ${sn} 떨어졌다!`);
    ev.push({ t: 'stage', side: s, up: d > 0, stat: k, text, quiet });
  }
  if (Object.keys(took).length && D.FORMS[w.formId].stage >= 1) { run.noWatch = true; addStages(run, 1 - s, took, ev); run.noWatch = false; }   // 진화 후: 지운 단계를 내가 가져와요
  return did;
}
// 상대에게 효과 걸기 (n: 개수나 턴)
function addVol(run, m, s, key, n, ev, by) {
  if (!m || m.hp <= 0) return false;
  const b = bt(m), p = bp(m), nm = nameOf(run, s, m), T = typesOf(m);
  const E = D.EFFECTS[key], push = text => ev.push({ t: 'vol', side: s, key, text });
  if (BAD.includes(key) || key === 'crack' || key === 'doom') {
    if (b.bubble || b.aegis) { msg(ev, TL`${josa(nm, '은', '는')} ${b.aegis ? TS('절대 영역') : TS('보호 거품')}에 지켜지고 있다!`); return false; }
    if (b.sub && by != null && key !== 'powder') { msg(ev, TL`분신이 대신 막았다!`); return false; }
  }
  const o = by != null ? sideMon(run, by) : null;
  const team75 = teamOf(run, s).some(x => x.hp > 0 && P1(x, 75) && D.FORMS[x.formId].stage >= 1);
  if ((key === 'fear' && P1(m, 26)) || (key === 'drowsy' && (P2(m, 32) || team75)) || (key === 'blind' && P1(m, 40)) || (key === 'heat' && P1(m, 61) && D.FORMS[m.formId].stage >= 1)) {   // 겁쟁이 몸집 · 늦잠 금지 · 딸랑 방울 · 모자 속 눈 · 타는 수염
    msg(ev, TL`${josa(nm, '은', '는')} 아무렇지도 않다!`); return false;
  }
  switch (key) {
    case 'heat': {
      b.heat = (b.heat || 0) + n;
      if (b.heat >= 3) {
        b.heat = 0; push(TL`${nm}의 과열이 폭발했다!`);
        hurt(run, s, m, maxHp(m) / 4 * (T.includes('fire') ? 0.5 : 1) * (o && P2(o, 74) ? 2 : 1), ev, 'heat');
      } else push(TL`${nm}에게 과열이 쌓였다! (${b.heat}/3)`);
      return true;
    }
    case 'bleed': b.bleed = Math.min(o && P2(o, 45) ? 8 : 5, (b.bleed || 0) + n); push(TL`${josa(nm, '은', '는')} 피를 흘린다! (출혈 ${b.bleed})`); return true;
    case 'chill': {
      if (T.includes('ice')) { msg(ev, TL`${josa(nm, '은', '는')} 추위를 타지 않는다.`); return false; }
      if (b.frozen) return false;
      b.chill = (b.chill || 0) + n;
      if (b.chill >= (o && P2(o, 72) ? 1 : 2)) { b.chill = 0; b.frozen = 1; push(TL`${josa(nm, '은', '는')} 꽁꽁 얼어붙었다!`); }
      else push(TL`${nm}에게 냉기가 스민다! (${b.chill}/2)`);
      return true;
    }
    case 'crack': { const cr = o && P2(o, 35); p.crack = Math.min(cr ? 8 : 5, (p.crack || 0) + n * (cr ? 2 : 1)); } push(TL`${nm}에게 금이 갔다! (균열 ${p.crack})`); return true;
    case 'seed':
      if (T.includes('leaf')) { msg(ev, TL`${nm}에게는 씨앗이 뿌리내리지 못한다.`); return false; }
      if (b.seed) { msg(ev, TL`${josa(nm, '은', '는')} 이미 씨앗이 심겨 있다.`); return false; }
      b.seed = 1; push(TL`${nm}에게 기생 씨앗을 심었다!`); return true;
    case 'bind': case 'cage':
      if (b[key]) return false;
      b[key] = n * (o && P2(o, 47) ? 2 : 1); b.bindBy = o ? o.uid : 0; push(key === 'bind' ? TL`${josa(nm, '은', '는')} 덩굴에 휘감겼다!` : TL`${josa(nm, '은', '는')} 불길 감옥에 갇혔다!`); return true;
    case 'confuse':
      if (b.confuse) { msg(ev, TL`${josa(nm, '은', '는')} 이미 어지러워하고 있다.`); return false; }
      b.confuse = 2 + Math.floor(run.rng() * 3) + (mapGim(run) === 'haunt' ? BAL.gim.haunt : 0); push(TL`${josa(nm, '은', '는')} 어지러워졌다!`); return true;
    case 'drowsy':
      if (m.status || b.drowsy) { msg(ev, TL`${nm}에게는 효과가 없다.`); return false; }
      if (run.field && run.field.id === 'bustle') { msg(ev, TL`왁자지껄해서 졸지 않는다!`); return false; }
      b.drowsy = 2; push(TL`${josa(nm, '은', '는')} 꾸벅꾸벅 졸기 시작했다…`); return true;
    case 'encore': case 'disable':
      if (!b.last || MV(b.last).hidden || b[key]) { msg(ev, TS('하지만 실패했다!')); return false; }
      b[key] = { id: b.last, n }; push(key === 'encore' ? TL`${nm}의 회로가 고장 났다! ${MV(b.last).name}만 쓸 수 있다!` : TL`${nm}의 ${josa(MV(b.last).name, '이', '가')} 봉쇄되었다!`); return true;
    case 'doom':
      if (p.doom) { msg(ev, TS('이미 낙인이 찍혀 있다.')); return false; }
      p.doom = Math.max(1, n - (o && P2(o, 56) ? 1 : 0)); push(TL`${nm}에게 파멸의 낙인이 찍혔다! ${p.doom}턴 뒤…`); return true;
    case 'etch': b.etch = { n: Math.max(1, n - (o && P2(o, 56) ? 1 : 0)), sum: 0 }; push(TL`${nm}의 상처가 얼음에 새겨지기 시작했다!`); return true;
    case 'siphon': b.siphon = { n, uid: o ? o.uid : 0 }; push(TL`${nm}의 생기를 빼돌린다!`); return true;
    case 'quash': b.quash = n; push(TL`${nm}의 발이 얼어붙었다! 늦게 움직인다!`); return true;
    case 'powder': b.powder = 1; push(TL`인화성 꽃가루가 ${josa(nm, '을', '를')} 뒤덮었다!`); return true;
    default: {
      if (b[key]) { msg(ev, TL`${josa(nm, '은', '는')} 이미 ${E.name} 상태다.`); return false; }
      b[key] = key === 'trap' && o && P2(o, 47) ? n * 2 : n;
      const TXT = { shock: TS('감전되었다'), soak: TS('흠뻑 젖었다'), corrode: TS('녹슬기 시작했다'), mark: TS('사냥감으로 표시되었다'), blind: TS('눈이 부셔서 잘 안 보인다'), fear: TS('겁에 질렸다'), hush: TS('입이 막혔다'), trap: TS('도망칠 수 없게 되었다'), gas: TS('가스를 들이마셨다'), fever: TS('열병에 걸렸다'), torment: TS('꼬투리를 잡혔다') };
      push(TL`${josa(nm, '은', '는')} ${TXT[key] || TL`${E.name} 상태가 되었다`}!`);   // 번역: '{0} {1}!' ({1}은 뒷말)
      return true;
    }
  }
}
// 나에게 거는 효과
function addSelf(run, m, s, key, n, ev) {
  const b = bt(m), nm = nameOf(run, s, m), E = D.EFFECTS[key];
  if (key === 'regen') { if (b.regen) { msg(ev, TS('이미 새살이 돋고 있다.')); return false; } b.regen = { n, f: 1 / 10 }; }
  else if (key === 'rooted') { if (b.rooted) { msg(ev, TS('이미 뿌리를 내렸다.')); return false; } b.rooted = 1; }
  else if (key === 'charge' || key === 'aim' || key === 'twin') { if (b[key]) { msg(ev, TL`이미 ${E.name} 상태다.`); return false; } b[key] = 1; }
  else { if (b[key]) { msg(ev, TL`이미 ${E.name} 상태다.`); return false; } b[key] = n; }
  ev.push({ t: 'guard', side: s, key, text: TL`${nm}에게 ${E.name}!` });
  return true;
}
// 기술이 아닌 피해 (지속 피해·반동 등). dot: 화면 색 이름
function hurt(run, s, m, amt, ev, dot, text, by) {
  if (!m || m.hp <= 0) return 0;
  let a = Math.min(m.hp, Math.max(1, Math.floor(amt)));
  if (a >= m.hp && m.hp > 1 && dot !== 'self' && P2(m, 84) && !bp(m).rewrite) { a = m.hp - 1; bp(m).rewrite = 1; pas(ev, s, 84, true, TL`다시 쓴 결말! ${josa(nameOf(run, s, m), '은', '는')} 체력 1로 버텼다!`); }   // 다시 쓴 결말: 공격 말고 지속 피해 등도
  m.hp -= a;
  if (text) msg(ev, text);
  ev.push({ t: 'hit', side: s, dmg: a, eff: 1, crit: false, hp: m.hp, max: maxHp(m), dot: dot || 'self' });
  afterDamaged(run, s, m, ev, by);
  if (m.hp > 0) { bossSeg(run, s, m, ev); pasHp(run, s, m, ev); }
  return a;
}
// 보스 구간: 체력이 2/3·1/3 선 아래로 처음 내려갈 때마다 분노 또는 방어막 (한 번에 두 선을 넘으면 둘 다)
function bossSeg(run, s, m, ev) {
  if (!m || !m.boss || m.hp <= 0 || run.pvp) return;
  const S = BAL.bossSeg, mx = maxHp(m), broken = Math.min(S.n - 1, Math.floor((mx - m.hp) * S.n / mx));
  while ((m.seg || 0) < broken) {
    m.seg = (m.seg || 0) + 1;
    const nm = nameOf(run, s, m), left = S.n - m.seg;
    const rage = m.segK ? m.segK === 'shield' : run.rng() < 0.5;   // 첫 구간은 반반, 다음 구간은 다른 쪽 (분노만 두 번 쌓이지 않게)
    m.segK = rage ? 'rage' : 'shield';
    if (rage) {
      ev.push({ t: 'bossSeg', side: s, kind: 'rage', seg: m.seg, text: TL`${josa(nm, '이', '가')} 분노했다! (남은 구간 ${left})` });
      addStages(run, s, S.rage, ev);
    } else {
      const b = bt(m); b.shield = Math.max(b.shield || 0, Math.floor(mx * S.shield));
      ev.push({ t: 'bossSeg', side: s, kind: 'shield', seg: m.seg, text: TL`${josa(nm, '이', '가')} 방어막을 둘렀다! (남은 구간 ${left})` });
    }
  }
}
// 체력이 줄어든 뒤: 절반·1/3 문턱에서 한 번씩 터지는 패시브
function pasHp(run, s, m, ev) {
  if (!run.stages || !sideMon(run, s) || sideMon(run, s).uid !== m.uid) return;
  const p = bp(m), mx = maxHp(m), half = m.hp <= mx / 2;
  if (P1(m, 16) && half && !p.unmask) { p.unmask = 1; pas(ev, s, 16, false, TS('할머니 분장을 벗어 던졌다! 정체를 드러냈다!')); addStages(run, s, { atk: 2 }, ev); }
  if (P1(m, 81) && half && P2(m, 81) && !p.sunrise) { p.sunrise = 1; pas(ev, s, 81, true, TS('깨어난 태양! 잠든 해가 눈을 떴다!')); addStages(run, s, { atk: 2 }, ev); }
  if (P1(m, 11) && half && m.hp > 0 && (p.bread == null ? 1 : p.bread) > 0) { p.bread = 0; pas(ev, s, 11, false, TS('바구니 속 빵을 꺼내 먹었다!')); heal(run, s, m, mx / 4, ev); }   // 바구니 속 빵 (전투마다 1개)
  if (P2(m, 83) && half && !p.dawn && (m.status || BAD.some(k => bt(m)[k]))) { p.dawn = 1; m.status = null; m.sleep = 0; clearBad(m); pas(ev, s, 83, true, TS('낚아 올린 아침! 나쁜 상태가 모두 풀렸다.')); ev.push({ t: 'status', side: s, st: null, text: '' }); }
  const o = sideMon(run, 1 - s);
  if (o && o.hp > 0 && P3(o, 82) && m.hp > 0 && m.hp <= mx / 3 && !bt(m).puppet) { bt(m).puppet = { by: o.uid, n: m.boss ? 2 : 999 }; pas(ev, 1 - s, 82, 3, TL`조종 실! ${josa(nameOf(run, s, m), '은', '는')} 이제 실에 매달린 꼭두각시다!`); }
  if (o && o.hp > 0 && P2(o, 51) && m.hp < mx / 3 && !bp(o).wail) { bp(o).wail = 1; pas(ev, 1 - s, 51, true); addVol(run, m, s, 'fear', 2, ev, 1 - s); }
}
function heal(run, s, m, amt, ev, text, depth = 0) {
  if (!m || m.hp <= 0) return 0;
  amt = Math.floor(amt); if (amt <= 0) return 0;
  const b = bt(m);
  if (b.siphon && depth === 0) { const o = sideMon(run, 1 - s); if (o && o.hp > 0 && o.uid === b.siphon.uid) { msg(ev, TL`${nameOf(run, s, m)}의 회복을 ${josa(nameOf(run, 1 - s, o), '이', '가')} 빼돌렸다!`); return heal(run, 1 - s, o, amt, ev, null, 1); } }
  { const o = run.stages && !run.battleOver ? sideMon(run, 1 - s) : null; if (o && o !== m && o.hp > 0 && P3(o, 85)) { msg(ev, TL`${josa(nameOf(run, s, m), '은', '는')} 극야에 가려 회복하지 못한다!`); return 0; } }   // 극야
  if (P1(m, 3)) { amt = Math.floor(amt * 1.3); if (ev) pasSeen(run, ev, [s + ':p1:3']); }   // 유자청 한 잔
  if (b.bite > 0) amt = Math.floor(amt / 2);   // 이빨 자국
  if (mapGim(run) === 'frost') amt = Math.floor(amt * BAL.gim.frost);   // 언 숨결
  if (tired(run) && run.turn > BAL.tired.turn) return 0;   // 긴 싸움: 지친 다음 턴부터 회복 안 됨
  const h = Math.min(maxHp(m) - m.hp, amt);
  if (P2(m, 3) && amt > h && run.stages) {   // 넘치는 상큼함: 넘친 회복 → 보호막 (최대 체력 25%까지)
    const cap = Math.floor(maxHp(m) / 4), add = Math.min(cap - (b.shield || 0), amt - Math.max(0, h));
    if (add > 0) { b.shield = (b.shield || 0) + add; pas(ev, s, 3, true); ev.push({ t: 'guard', side: s, key: 'shield', text: TS('넘친 상큼함이 보호막이 되었다!') }); }
  }
  if (h <= 0) return 0;
  m.hp += h;
  ev.push({ t: 'heal', side: s, hp: m.hp, max: maxHp(m), text: text || TL`${nameOf(run, s, m)}의 체력이 회복됐다!` });
  return h;
}
// 체력이 0이 되는 순간: 보험·저승길 동행
function afterDamaged(run, s, m, ev, by) {
  if (m.hp > 0) return;
  const p = bp(m), b = bt(m), nm = nameOf(run, s, m);
  if (p.insured === 1) {
    p.insured = 2; m.hp = Math.max(1, Math.floor(maxHp(m) / 4));
    ev.push({ t: 'heal', side: s, hp: m.hp, max: maxHp(m), text: TL`보험 덕분에 ${josa(nm, '이', '가')} 다시 일어났다!` });
    return;
  }
  if (b.bond && by != null && by !== s) {
    b.bond = false;
    const o = sideMon(run, by);
    if (o && o.hp > 0) {
      msg(ev, TL`${josa(nm, '은', '는')} ${josa(nameOf(run, by, o), '을', '를')} 저승길로 데려갔다!`);
      if (o.boss) hurt(run, by, o, maxHp(o) / 3, ev, 'knell');
      else { const d = o.hp; o.hp = 0; ev.push({ t: 'hit', side: by, dmg: d, eff: 1, crit: false, hp: 0, max: maxHp(o), dot: 'knell' }); }
    }
  }
}
const MAP_FIELD = { heat: 'hot', rust: 'rain' };
function mapField(run, ev) {
  const id = MAP_FIELD[mapGim(run)];
  if (!id || run.field) return;
  run.field = { id, turns: 0, map: 1 };
  if (ev) ev.push({ t: 'field', id, text: TL`다시 ${josa(D.FIELDS[id].name, '이', '가')} 이 땅을 덮었다! (지역 효과)` });
}
// 꼭두각시 줄(인형 극장): 늘 느린 쪽이 먼저. 뒤틀린 시간을 쓰면 그동안 원래대로
const slowFirst = run => !!run.warp !== (mapGim(run) === 'strings');
// 밀물과 썰물(안개 항구): 이번(다음) 턴이 밀물인지. 전투는 밀물로 시작해 BAL.gim.tide[0]턴마다 바뀌어요
const tideHigh = (run, t = run.turn) => Math.floor(Math.max(0, t - 1) / BAL.gim.tide[0]) % 2 === 0;
const gimMult = (run, type) => mapGim(run) === 'tide' && type === 'water' ? (tideHigh(run) ? BAL.gim.tide[1] : BAL.gim.tide[2]) : 1;
// 담금질(대장간 협곡): 능력 도구 효과 배율 → stat()에 한 번 더 곱해요
function forgeMul(run, m, key) {
  if (mapGim(run) !== 'forge' || !m) return 1;
  const n = H(m, { atk: 'ring', def: 'cloak', spd: 'feather' }[key]); if (!n) return 1;
  const L = 0.2 * H(m, 'legend'), k = BAL.held.stat;
  return (1 + BAL.gim.forge * k * n + L) / (1 + k * n + L);
}
// 미궁의 덫(지하 미궁): 전투 중 교체해 들어오거나 다음 상대로 나오면 체력 1/8 (덫으로는 쓰러지지 않아요)
function trapStep(run, s, m, ev) {
  if (mapGim(run) !== 'trap' || !m || m.hp <= 1) return;
  hurt(run, s, m, Math.min(m.hp - 1, Math.max(1, maxHp(m) * BAL.gim.trap)), ev, 'self', TL`${josa(nameOf(run, s, m), '이', '가')} 미궁의 덫을 밟았다!`);
}
// 긴 싸움: 한 상대와 오래 싸우면(BAL.tired.turn턴부터) 회복이 막히고 턴마다 지쳐요
const tired = run => !run.battleOver && !!(run.enemy && run.enemy.length) && run.turn >= BAL.tired.turn;
// 시계탑 종(잿빛 마을): 몇 턴마다 양쪽 능력 변화를 지워요
function bellToll(run, ev) {
  const had = [0, 1].some(s => Object.values(run.stages[s]).some(v => v));
  run.stages = [{}, {}];
  ev.push({ t: 'bell', text: had ? TS('시계탑 종이 울렸다! 양쪽의 능력 변화가 모두 사라졌다.') : TS('시계탑 종이 울렸다… 댕, 댕.') });
}
function setField(run, id, ev, turns = 5, by) {
  if (run.field && run.field.id === id && !run.field.map) { msg(ev, TL`이미 ${josa(D.FIELDS[id].name, '이', '가')} 펼쳐져 있다.`); return false; }
  const who = by != null ? by : run.cur, star = who != null ? holder(run, who, 59) : null;
  const n = turns + (star ? bySt(star, [2, 3]) : 0);   // 별자리 계산
  run.field = { id, turns: n };
  ev.push({ t: 'field', id, text: TL`${josa(D.FIELDS[id].name, '이', '가')} 펼쳐졌다! (${n}턴)` });
  if (id === 'bustle') for (const s of [0, 1]) { const m = sideMon(run, s); if (m && m.status === 'slp') { m.status = null; m.sleep = 0; ev.push({ t: 'status', side: s, st: null, text: TL`시끄러워서 ${josa(nameOf(run, s, m), '이', '가')} 깼다!` }); } }
  return true;
}

// ----- 위력 -----
// 고유 기술의 덤 효과: 골드(우리 편만, 이기면 받음) · 빵 채우기 · 숙박부 · 종소리 회복 · 공격 기술의 장판
function sigExtras(run, s, me, mv, ev) {
  let did = false;
  if (mv.goldHit && s === 0) { run.btl.payday = (run.btl.payday || 0) + me.level * mv.goldHit; msg(ev, TL`반짝이는 게 떨어졌다! (이기면 +${me.level * mv.goldHit}원)`); did = true; }
  if (mv.bread && me.hp > 0) {   // 심부름 바구니: 빵 채우기 → 체력이 절반 이하면 바로 먹어요
    const p = bp(me);
    if ((p.bread == null ? 1 : p.bread) < 1) { p.bread = 1; msg(ev, TL`${josa(nameOf(run, s, me), '은', '는')} 바구니에 빵을 채웠다!`); did = true; }
    pasHp(run, s, me, ev);
  }
  if (mv.book) {   // 손님맞이: 지금 상대를 숙박부에 적어 이 전투에서도 숙박부 효과
    const o = sideMon(run, 1 - s);
    if (o && o.hp > 0) { const L = lineOf(o); if (!Array.isArray(me.book)) me.book = []; if (!me.book.includes(L)) me.book.push(L); const p = bp(me); if (p.fresh) p.fresh = p.fresh.filter(x => x !== L); msg(ev, TL`${josa(nameOf(run, 1 - s, o), '을', '를')} 숙박부에 적었다!`); did = true; }
  }
  if (mv.lonely) {   // 성녀의 종소리: 내 상태이상 치료 + 살아 있는 우리 편이 적을수록 더 회복
    if (me.status) { me.status = null; me.sleep = 0; ev.push({ t: 'status', side: s, st: null, text: TL`${josa(nameOf(run, s, me), '은', '는')} 상태이상이 나았다!` }); did = true; }
    const miss = Math.max(0, Math.min(5, BAL.party - teamAll(run, s).filter(x => x.hp > 0).length));
    did = heal(run, s, me, maxHp(me) * (1 / 8 + miss / 24), ev) > 0 || did;
  }
  if (mv.field && mv.cat === 'atk' && me.hp > 0) did = setField(run, mv.field, ev, 5, s) || did;
  return did;
}
// 고유 기술의 조건 (맞으면 위력 ×whenX)
function whenOk(run, w, s, me, foe) {
  switch (w) {
    case 'meHalf': return me.hp <= maxHp(me) / 2;
    case 'foeHalf': return foe.hp <= maxHp(foe) / 2;
    case 'faster': return speedOf(run, s) > speedOf(run, 1 - s);
    case 'slower': return speedOf(run, s) < speedOf(run, 1 - s);
    case 'rain': return !!run.field && run.field.id === 'rain';
    case 'snow': return !!run.field && run.field.id === 'snow';
    case 'field': return !!run.field;
    case 'foeBoost': return Object.values(run.stages[1 - s] || {}).some(v => v > 0);
    case 'first': return !((foe.bt && foe.bt.out) > 0);
    case 'stronger': return foe.level > me.level || !!foe.boss;
    case 'allyDown': return teamAll(run, s).some(m => m !== me && m.hp <= 0);
    case 'turn3': return run.turn > 0 && run.turn % 3 === 0;
  }
  return false;
}
// 우리 편 전부 (대기·기절 포함): 우리는 파티, 적은 이번 전투의 적 전부
const teamAll = (run, s) => s === 0 ? run.party : (run.enemy || []);
function powerOf(run, s, me, foe, id, opt = {}) {
  const p = powerBase(run, s, me, foe, id, opt), mv = MV(id);
  return mv.when && whenOk(run, mv.when, s, me, foe) ? Math.floor(p * (mv.whenX || 2)) : p;
}
function powerBase(run, s, me, foe, id, opt = {}) {
  const mv = MV(id), b = me.bt || {}, fb = foe.bt || {};
  if (opt.pow) return opt.pow;
  switch (mv.sp) {
    case 'ignite': return 50 + 40 * (fb.heat || 0);
    case 'lava': return Math.max(20, Math.floor(150 * me.hp / maxHp(me)));
    case 'stoke': return foe.status === 'brn' ? 120 : 60;
    case 'avalanche': return b.hitN > 0 ? 100 : 50;
    case 'tide': return ((me.bp && me.bp.tide) || 0) % 2 === 0 ? 60 : 120;
    case 'brine': return foe.hp * 2 <= maxHp(foe) ? 130 : 65;
    case 'depth': return Math.min(150, 40 + run.wave);
    case 'flush': return Math.min(150, 70 + (run.field ? run.field.turns * 20 : 0));
    case 'rings': return Math.min(150, 50 + 15 * (run.turn || 0));
    case 'flail': { const r = me.hp / maxHp(me); return r >= 0.7 ? 20 : r >= 0.35 ? 40 : r >= 0.2 ? 80 : r >= 0.1 ? 100 : r >= 0.04 ? 150 : 200; }
    case 'vine': return Math.min(150, 50 + 5 * ((me.grow && me.grow.leaf_vine) || 0));
    case 'electroBall': { const r = speedOf(run, s) / Math.max(1, speedOf(run, 1 - s)); return r >= 4 ? 150 : r >= 3 ? 120 : r >= 2 ? 80 : r >= 1 ? 60 : 40; }
    case 'chain': return b.chainOK ? 100 : 50;
    case 'gyro': return clamp(Math.floor(50 * speedOf(run, 1 - s) / Math.max(1, speedOf(run, s))), 30, 150);
    case 'heavy': { const r = stat(me, 'def', run.stages[s]) / Math.max(1, stat(foe, 'def', run.stages[1 - s])); return r >= 3 ? 120 : r >= 2 ? 100 : r >= 1.5 ? 80 : r >= 1 ? 60 : 40; }
    case 'crackSplit': return 70 + 30 * ((foe.bp && foe.bp.crack) || 0);
    case 'reap': return Math.min(150, 70 + 5 * ((me.grow && me.grow.metal_reap) || 0));
    case 'shatter': return fb.frozen ? 180 : 60;
    case 'snowball': return [30, 60, 120, 160][Math.min(3, b.prev === id ? (b.snowN || 0) : 0)];
    case 'freezeDry': return fb.soak ? 120 : 60;
    case 'hex': return (foe.status || hasBad(foe)) ? 100 : 50;
    case 'rage': return Math.min(150, 50 + 20 * ((me.bp && me.bp.hits) || 0));
    case 'storedPower': return Math.min(200, 40 + 20 * Object.values(run.stages[s]).reduce((a, v) => a + Math.max(0, v), 0));
    case 'echoVoice': return Math.min(140, 40 + 25 * (b.prev === id ? (b.echoN || 0) : 0));
    case 'bag': return Math.min(150, 40 + 20 * Object.keys(me.held).filter(k => H(me, k) > 0).length);
    case 'cash': return s === 0 ? Math.min(150, 40 + 10 * Math.floor(run.money / 100)) : 60;
    case 'focus': return b.hitN > 0 ? 110 : 150;
    case 'knockOff': return Object.keys(foe.held).some(k => foe.held[k] > 0) && !(foe.bp && foe.bp.noItems) ? Math.floor(mv.pow * 1.5) : mv.pow;
    case 'spitUp': return 100 * (b.stock || 0);
    case 'execute': return foe.boss ? 120 : 60;
  }
  return typeof mv.pow === 'number' ? mv.pow : 50;
}
// 고정 피해 기술 (상성·능력치 무시). 해당 없으면 null
function fixedDamage(run, s, me, foe, mv) {
  const mx = maxHp(foe);
  switch (mv.sp) {
    case 'execute': return !foe.boss && foe.hp * 4 <= mx ? foe.hp : null;
    case 'statusBurst': return foe.status ? Math.max(1, Math.floor(mx * (foe.status === 'rot' ? 1 / 3 : 1 / 4) * (foe.boss ? 0.5 : 1))) : 0;
    case 'levelDmg': return Math.max(1, Math.floor(me.level * 3 / 4));
    case 'endeavor': return Math.max(0, Math.min(foe.hp - me.hp, foe.boss ? Math.floor(mx / 3) : 1e9));
    case 'superFang': return Math.max(1, Math.floor(foe.hp / (foe.boss ? 4 : 2)));
    case 'finalGambit': return me.hp;
    case 'judgment': return Math.max(1, Math.floor(mx / (foe.boss ? 5 : 2)));
    case 'ohko': return foe.boss ? Math.floor(mx / 4) : foe.hp;
  }
  return null;
}
function hitCheck(run, s, me, foe, mv) {
  if (mv.acc === true || mv.acc == null) return true;
  const b = me.bt || {};
  if (b.lockon || b.fate) return true;
  if (P1(me, 84) && mv.cat === 'atk' && !bp(me).story) return true;   // 첫 문장
  if (mv.sp === 'thunder' && run.field && run.field.id === 'rain') return true;
  let acc = mv.acc;
  if (run.field && run.field.id === 'storm') acc += 10;
  if (run.field && run.field.id === 'dust' && !typesOf(me).includes('metal') && !P2(me, 42)) acc -= 10;
  if (b.blind) acc -= 30;
  if (P1(me, 40)) acc += bySt(me, [10, 15, 20]);
  if (P2(me, 59) && run.field) acc += 15;
  if (s === 0 && fx(run, 'dark')) acc -= 20;
  return run.rng() * 100 < acc;
}

// ----- 기술 쓰기 -----
const SNATCH = mv => mv.cat === 'sta' && mv.tgt === 'self' && (mv.boost || mv.heal || mv.shield || mv.self || ['sun', 'rest', 'bandage', 'stockpile', 'swallow', 'substitute', 'worldtree'].includes(mv.sp));
function useMove(run, s, id, ev, opt = {}) {
  const me = sideMon(run, s);
  if (!me || me.hp <= 0) return;
  const b = bt(me), p = bp(me), mv = MV(id) ? Object.assign({ id }, MV(id)) : MV(id), who = nameOf(run, s, me), rng = run.rng;   // id를 붙여야 외곬 돌진(같은 기술 연달아)이 맞게 세어요
  if (!opt.sub) {
    b.acted = true;
    if (b.bond) b.bond = false;
    if (id === '_rest') { b.recharge = Math.max(0, (b.recharge || 1) - 1); msg(ev, TL`${josa(who, '은', '는')} 숨을 고르고 있다…`); return; }
    if (b.stop > 0) { b.stop--; msg(ev, TL`${josa(who, '은', '는')} 시간이 멈춰서 움직이지 못한다!`); return; }
    if (b.stone > 0) { b.stone--; msg(ev, TL`${josa(who, '은', '는')} 돌처럼 굳어서 움직이지 못한다!`); return; }
    if (b.frozen) { b.frozen = 0; ev.push({ t: 'vol', side: s, key: 'frozen', text: TL`${josa(who, '은', '는')} 꽁꽁 얼어서 움직이지 못했다!`, end: 1 }); return; }
    if (me.status === 'slp' && mv.sp !== 'sleepTalk') {
      if (me.sleep > 0) {
        me.sleep--;
        if (P1(me, 41) && rng() < bySt(me, [0.3, 0.4, 0.5])) pas(ev, s, 41, false, TS('자는 동안 다른 머리가 대신 움직인다!'));   // 머리 둘
        else { msg(ev, TL`${josa(who, '은', '는')} 쿨쿨 자고 있다…`); return; }
      } else {
        me.status = null; b.nightmare = 0; ev.push({ t: 'status', side: s, st: null, text: TL`${josa(who, '은', '는')} 잠에서 깼다!` });
        if (P2(me, 17)) { pas(ev, s, 17, true); addStages(run, s, { atk: 1, def: 1 }, ev); }   // 깊은 잠
      }
    }
    if (b.flinch) { b.flinch = false; msg(ev, TL`${josa(who, '은', '는')} 움찔해서 움직이지 못했다!`); return; }
    if (b.scare) { b.scare = 0; msg(ev, TL`${josa(who, '은', '는')} 돌아가는 풍차 날개에 놀라 움직이지 못했다!`); return; }
    if (me.status === 'par' && rng() < 0.25) { msg(ev, TL`${josa(who, '은', '는')} 몸이 저려서 움직일 수 없다!`); return; }
    if (b.confuse > 0) {
      msg(ev, TL`${josa(who, '은', '는')} 어지러워하고 있다!`);
      if (rng() < 0.33) {
        if (P1(me, 41) && rng() < bySt(me, [0.3, 0.4, 0.5])) pas(ev, s, 41, false, TS('다른 머리가 정신을 차리고 대신 움직인다!'));
        else {
          const A = stat(me, 'atk', run.stages[s]), Df = stat(me, 'def', run.stages[s]), o = sideMon(run, 1 - s), k = o && o.hp > 0 && P2(o, 68) ? 2 : 1;   // 비명의 메아리
          const d = Math.max(1, Math.floor(((2 * me.level / 5 + 2) * 40 * A / Df / 50 + 2) * (0.85 + rng() * 0.15)));
          if (k > 1) pas(ev, 1 - s, 68, true);
          hurt(run, s, me, d * k, ev, 'confuse', TS('어지러워서 자기를 때렸다!'));
          return;
        }
      }
    }
    if (id === '_cower') { msg(ev, TL`${josa(who, '은', '는')} 겁에 질려 아무것도 못 한다!`); return; }
    if (forcedMove(run, s) !== id) { const why = moveBlock(run, s, me, id); if (why) { msg(ev, TL`${josa(who, '은', '는')} ${josa(mv.name, '을', '를')} 쓸 수 없다! (${why})`); return; } }
    if (b.shock && mv.cat === 'atk') { b.shock = 0; hurt(run, s, me, maxHp(me) / 8, ev, 'shock', TL`${josa(who, '은', '는')} 감전돼서 찌릿했다!`); if (me.hp <= 0) return; }
    if (b.powder && mv.type === 'fire') { b.powder = 0; ev.push({ t: 'use', side: s, text: TL`${who}의 ${mv.name}!`, move: id }); hurt(run, s, me, maxHp(me) / 4, ev, 'heat', TS('꽃가루에 불이 붙어 펑! 터졌다!')); return; }
    b.prev = b.last; b.last = id;
    p.used = p.used || {}; p.used[id] = (p.used[id] || 0) + 1;
    if (mv.once) { p.once = p.once || {}; p.once[id] = 1; }
    if (mv.cool) { b.cool = b.cool || {}; b.cool[id] = mv.cool + 1; }
    if (b.ctrlNote) { b.ctrlNote = 0; msg(ev, TL`${josa(who, '은', '는')} 조종당하고 있다!`); }
    if (s === 0) p.fought = 1;
  }
  ev.push({ t: 'use', side: s, text: opt.called || TL`${who}의 ${mv.name}!`, move: id });
  if (!opt.sub) pasBeforeMove(run, s, me, mv, ev);
  const res = runMove(run, s, id, ev, opt);
  if (!opt.sub) pasAfterMove(run, s, me, mv, res, ev);
  b.chainOK = mv.type === 'elec' && mv.cat === 'atk' && res === 'hit';
  if (!opt.sub && b.twin && res !== 'charge' && res !== 'fail' && id !== 'normal_twin' && !mv.once && mv.grade !== 'legend' && !mv.hidden && me.hp > 0 && !run.battleOver) {
    b.twin = 0; msg(ev, TS('쌍둥이 주문! 한 번 더!'));
    const f = sideMon(run, 1 - s);
    if (mv.cat !== 'atk' || (f && f.hp > 0)) runMove(run, s, id, ev, { sub: true, half: true });
  }
}
// 전투에 나올 때 (전투 시작 · 교체 · 다음 상대)
function onEnter(run, s, ev) {
  const m = sideMon(run, s); if (!m || m.hp <= 0) return;
  const o = sideMon(run, 1 - s), b = bt(m), p = bp(m), nm = nameOf(run, s, m), keep = run.cur;
  run.cur = s;
  if (lineOf(m) === 83 && !tied(m) && !pasOff('p1', 83) && o && o.hp > 0) {   // 월척 낚기: 나올 때마다 상대 첫 패시브를 낚아요
    const L = lineOf(o), T = PAS_TEXT[L];
    b.trace = null;
    if (T && !TRACE_NO.includes(L)) { b.trace = L; pas(ev, s, 83, false, TL`월척! ${nameOf(run, 1 - s, o)}의 패시브 ${josa(T.p1[0], "을", "를")} 낚아 올렸다!`); }
    else msg(ev, TL`${nm}의 낚싯바늘에 아무것도 걸리지 않았다.`);
  }
  const meet = (a, f) => {   // 숙박부: 처음 만난 종류는 적어 두고, 이번 전투에서는 아직 효과 없음
    if (!P1(a, 65) || !f || f.hp <= 0) return;
    const L = lineOf(f); if (!Array.isArray(a.book)) a.book = [];
    if (!a.book.includes(L)) { a.book.push(L); const q = bp(a); q.fresh = (q.fresh || []).concat(L); }
  };
  meet(m, o); if (o) meet(o, m);
  const fore = (a, as, f, fs) => {   // 복선: 상대의 가장 센 공격 기술을 읽어 둬요
    if (!P3(a, 84) || !f || f.hp <= 0) return;
    const atk = movesOf(f).filter(id => MV(id) && MV(id).cat === 'atk'); if (!atk.length) return;
    const id = atk.slice().sort((x, y) => harmOf(run, fs, y) - harmOf(run, fs, x))[0];
    bt(a).fore = { uid: f.uid, id }; pas(ev, as, 84, 3, TL`복선! ${nameOf(run, fs, f)}의 ${josa(MV(id).name, '을', '를')} 미리 읽어 두었다!`);
  };
  fore(m, s, o, 1 - s); if (o) fore(o, 1 - s, m, s);
  if (P1(m, 64)) { pas(ev, s, 64, false); addStages(run, s, { spd: bySt(m, [1, 2]) }, ev); }   // 무도회 스텝 (들어올 때마다)
  if (P1(m, 44)) { b.statue = 2; b.statueDmg = 0; pas(ev, s, 44, false, TL`${josa(nm, '은', '는')} 돌이 되어 몸을 굳혔다!`); addStages(run, s, { def: 1 }, ev); }   // 낮의 석상
  if (P2(m, 36) && s === 0 && run.party.filter(x => x.hp > 0).every(x => x.level >= m.level)) { pas(ev, s, 36, true); addStages(run, s, { atk: 1, def: 1 }, ev); }   // 작은 영웅
  if (!p.entered) {   // 전투에서 처음 나올 때 (전투당 한 번)
    p.entered = 1;
    if (s === 1 && run.kind === 'wild' && !m.boss && mapGim(run) === 'scare') b.scare = 1;   // 돌아가는 풍차: 첫 턴에 놀라서 못 움직여요
    if (o && o.hp > 0) {
      const on = nameOf(run, 1 - s, o);
      if (P1(m, 89)) { const n = o.boss ? 1 : bySt(m, [2, 3, 4]), ob = bt(o); ob.tied = n; ob.tiedT = run.turn; pas(ev, s, 89, false, TL`${josa(on, '을', '를')} 리본으로 꽁꽁 묶었다! ${n}턴 동안 패시브가 꺼진다!`); ev.push({ t: 'vol', side: 1 - s, key: 'tied', text: '' }); }   // 리본 매듭
      if (P1(m, 16)) { pas(ev, s, 16, false, TL`${josa(on, '이', '가')} 할머니인 줄 알고 방심했다!`); addStages(run, 1 - s, { atk: -1 }, ev); }
      if (P1(m, 37)) { pas(ev, s, 37, false); addStages(run, 1 - s, { spd: -1 }, ev); if (!o.boss && run.rng() < bySt(m, [0.1, 0.2, 0.3])) { bt(o).stone = 1; ev.push({ t: 'vol', side: 1 - s, key: 'stop', text: TL`${josa(on, '은', '는')} 돌처럼 굳어 버렸다!` }); } }
      if (P1(m, 68) && !o.boss) { pas(ev, s, 68, false, TS('뽑히자마자 비명을 질렀다!')); addVol(run, o, 1 - s, 'confuse', 0, ev, s); }
      if (P1(m, 74)) { pas(ev, s, 74, false); addVol(run, o, 1 - s, 'blind', bySt(m, [2, 3]), ev, s); }
    }
    if (P1(m, 20)) { pas(ev, s, 20, false, TS('피의 계약서! 체력을 바치고 힘을 얻었다!')); if (m.hp > 1) hurt(run, s, m, Math.min(m.hp - 1, maxHp(m) * bySt(m, [1 / 10, 1 / 6])), ev, 'self'); addStages(run, s, { atk: bySt(m, [1, 2]) }, ev); }   // 계약으로는 쓰러지지 않아요(체력 1은 남겨요)
    if (P1(m, 49)) { pas(ev, s, 49, false); setField(run, 'rain', ev, bySt(m, [3, 5]), s); }
    if (P1(m, 60)) { pas(ev, s, 60, false); setField(run, 'meadow', ev, bySt(m, [3, 5]), s); }
    if (P1(m, 72)) { pas(ev, s, 72, false); setField(run, 'snow', ev, bySt(m, [2, 2, 3]), s); }
    if (s === 0 && m.capt) { m.capt = 0; pas(ev, s, 54, true, TS('선장의 호령! 기세를 몰아 시작한다!')); addStages(run, s, { atk: 1 }, ev); }
    if (s === 0 && m.boost21) { const k = m.boost21; m.boost21 = null; pas(ev, s, 21, true, TS('광기의 처방이 효과를 냈다!')); addStages(run, s, k, ev); }
  }
  const g = run.btl && run.btl.ghost && run.btl.ghost[s];
  if (g) { run.btl.ghost[s] = null; pas(ev, s, 54, false, TS('유령 선원이 힘을 보탠다!')); addStages(run, s, g, ev); }   // 쓰러진 선장의 힘을 이어받아요
  run.cur = keep;
}
// 기술을 쓰기 직전 · 쓴 뒤의 패시브 (처음 한 번 · 연달아 · 횟수 세기)
function pasBeforeMove(run, s, me, mv, ev) {
  const b = bt(me), p = bp(me), rng = run.rng, nm = nameOf(run, s, me);
  if (P3(me, 83) && mv.cat === 'atk') { b.atkT = run.turn; b.nibUse = b.nib || 0; b.nib = 0; if (b.nibUse) pas(ev, s, 83, 3, TL`기다림의 미학! 입질 ${b.nibUse}개를 한 번에 낚아챘다!`); }   // 기다림의 미학: 쓰는 순간 입질을 다 써요
  if (P1(me, 78) && !b.camoDone) { b.camoDone = 1; if (typesOf(me).length > 1 || typesOf(me)[0] !== mv.type) { b.camo = mv.type; pas(ev, s, 78, false, TL`보호색 변신! ${josa(nm, '은', '는')} ${D.TYPES[mv.type].name} 속성이 되었다!`); } }
  if (P1(me, 21) && !p.labDone) { p.labDone = 1; if (mv.cat === 'atk') { const [lo, hi] = bySt(me, [[0.5, 2], [0.8, 2.2]]); b.lab = Math.round((lo + rng() * (hi - lo)) * 10) / 10; pas(ev, s, 21, false, TL`실험 정신! 이번 기술 위력 ×${b.lab}`); } }
  if (P1(me, 31) && mv.cat === 'atk') b.ram = b.ram && b.ram.id === mv.id && b.prev === mv.id ? { id: mv.id, n: Math.min(3, b.ram.n + 1) } : { id: mv.id, n: 0 };
  if (P2(me, 48) && mv.cat === 'atk') { p.atkN = (p.atkN || 0) + 1; b.hammer = p.atkN % 3 === 0 ? 1 : 0; if (b.hammer) pas(ev, s, 48, true); }
  if (P1(me, 50) && mv.cat === 'atk' && !b.fallUsed) { b.fall = 1; pas(ev, s, 50, false); }
  if (P1(me, 88) && mv.cat === 'atk' && mv.type === 'elec' && !p.skyUsed) { b.sky = 1; pas(ev, s, 88, false); }
}
function pasAfterMove(run, s, me, mv, res, ev) {
  const b = bt(me), p = bp(me), foe = sideMon(run, 1 - s);
  b.lab = 0; b.hammer = 0;
  if (b.fall) { b.fall = 0; b.fallUsed = 1; if (P2(me, 50) && foe && foe.hp <= 0) { b.fallUsed = 0; pas(ev, s, 50, true); } }
  if (b.sky) { b.sky = 0; p.skyUsed = 1; }
  if (P1(me, 84) && mv.cat === 'atk') p.story = 1;
  if (P1(me, 12) && mv.type === 'fire') p.crown = (p.crown || 0) + 1;
  if (b.lantern && mv.cat === 'atk' && (mv.type === 'fire' || mv.type === 'leaf')) b.lantern = 0;
  if (P1(me, 18) && mv.cat === 'sta' && res !== 'fail' && (p.nose || 0) < 2 && me.hp > 0) { p.nose = (p.nose || 0) + 1; pas(ev, s, 18, false, TS('코가 쭉 자랐다!')); addStages(run, s, { atk: 1 }, ev); }
}
function postMiss(run, s, me, mv, ev) {
  const b = bt(me);
  if (mv.sp === 'selfKO' && me.hp > 0) { const d = me.hp; me.hp = 0; ev.push({ t: 'hit', side: s, dmg: d, eff: 1, crit: false, hp: 0, max: maxHp(me), dot: 'heat' }); msg(ev, TL`${josa(nameOf(run, s, me), '은', '는')} 불꽃이 되어 사라졌다!`); }
  if (mv.sp === 'recharge') b.recharge = mv.rest || 1;
  const roll2 = P2(me, 26);   // 굴러가는 눈덩이
  if (mv.sp === 'snowball') b.snowN = roll2 ? Math.max(0, (b.snowN || 0) - 1) : 0;
  if (mv.sp === 'echoVoice') b.echoN = roll2 ? Math.max(0, (b.echoN || 0) - 1) : 0;
  if (b.rampage && b.rampage.id === mv.id) b.rampage = null;
}
function runMove(run, s, id, ev, opt = {}) {
  run.cur = s;
  const me = sideMon(run, s), foe = sideMon(run, 1 - s), mv = Object.assign({ id }, MV(id)), b = bt(me), fb = foe ? bt(foe) : {};
  const sp = mv.sp, who = nameOf(run, s, me);
  if (sp === 'dive' || sp === 'charge2') {
    if (!b.charging) {
      b.charging = { id };
      if (sp === 'dive') { b.dive = 1; ev.push({ t: 'guard', side: s, key: 'dive', text: TL`${josa(who, '은', '는')} 물속 깊이 숨었다!` }); }
      else { ev.push({ t: 'guard', side: s, key: 'charging', text: TL`${josa(who, '은', '는')} 머리 위에 빙하를 만들기 시작했다!` }); addStages(run, s, { def: 1 }, ev); }
      return 'charge';
    }
    b.charging = null; b.dive = 0;
  }
  if (sp === 'bide') return bideMove(run, s, me, foe, mv, ev);
  const atFoe = mv.cat === 'atk' || mv.tgt === 'foe';
  if (atFoe) {
    if (!foe || foe.hp <= 0) { msg(ev, TS('하지만 상대가 없다!')); return 'fail'; }
    const fn = nameOf(run, 1 - s, foe);
    if (fb.dive && !mv.pierce) { ev.push({ t: 'miss', side: 1 - s }); msg(ev, TL`${josa(fn, '은', '는')} 물속에 있어서 닿지 않는다!`); postMiss(run, s, me, mv, ev); return 'miss'; }
    if (fb.protect && !mv.pierce && sp !== 'feint' && (fb.protect === 'block' || fb.protect === 'nest' || (fb.protect === 'king' && mv.cat === 'atk'))) {
      ev.push({ t: 'guard', side: 1 - s, key: 'protect', text: TL`${josa(fn, '은', '는')} 몸을 지켰다!` });
      if (fb.protect === 'king') addStages(run, s, { atk: -1 }, ev);
      if (fb.protect === 'nest' && mv.cat === 'atk' && me.hp > 0) hurt(run, s, me, maxHp(me) / 8, ev, 'bleed', TL`둥지의 새들이 ${josa(nameOf(run, s, me), '을', '를')} 마구 쪼았다!`, 1 - s);   // 둥지 품기
      postMiss(run, s, me, mv, ev); return 'fail';
    }
    if (P2(foe, 39) && mv.cat === 'atk' && priOf(id) > 0) { pas(ev, 1 - s, 39, true, TL`까마귀 쫓기! ${fn}에게는 선공 기술이 통하지 않는다!`); postMiss(run, s, me, mv, ev); return 'fail'; }
    const lie = mv.cat === 'sta' && !opt.reflected && P2(foe, 18) && run.rng() < 0.3;   // 거짓말 탐지기
    if (lie) { pas(ev, 1 - s, 18, true, TL`거짓말 탐지기! ${josa(mv.name, '이', '가')} 되돌아갔다!`); return runMove(run, 1 - s, id, ev, Object.assign({}, opt, { reflected: true, sub: true })); }
    if (mv.cat === 'sta' && fb.mcoat && !opt.reflected) {
      msg(ev, TL`${fn}의 물거울이 ${josa(mv.name, '을', '를')} 되돌렸다!`);
      return runMove(run, 1 - s, id, ev, Object.assign({}, opt, { reflected: true, sub: true }));
    }
    const ghost = mv.cat === 'atk' && !mv.pierce && P1(foe, 67) ? ((fb.out || 0) === 0 ? 0.5 : D.FORMS[foe.formId].stage >= 1 ? 0.1 : 0) : 0;   // 보이지 않는 신사
    const hitOK = hitCheck(run, s, me, foe, mv), ghostMiss = hitOK && ghost > 0 && run.rng() < ghost;
    if (ghostMiss || !hitOK) {
      ev.push({ t: 'miss', side: 1 - s }); if (ghostMiss) pas(ev, 1 - s, 67, false, TL`${josa(fn, '은', '는')} 보이지 않아서 공격이 빗나갔다!`); else msg(ev, TS('하지만 빗나갔다!'));
      if (mv.cat === 'atk' && P2(foe, 67) && (bp(foe).brush || 0) < 3) { bp(foe).brush = (bp(foe).brush || 0) + 1; pas(ev, 1 - s, 67, true); addStages(run, 1 - s, { def: 1 }, ev); }   // 스쳐 지나가기
      postMiss(run, s, me, mv, ev); return 'miss';
    }
    if (mv.cat === 'atk' && !mv.pierce && H(foe, 'stealth') && run.rng() < 0.1 * H(foe, 'stealth')) { ev.push({ t: 'miss', side: 1 - s }); msg(ev, TL`${josa(fn, '은', '는')} 은신망토로 몸을 숨겼다!`); postMiss(run, s, me, mv, ev); return 'miss'; }
    if (mv.cat === 'sta' && fb.sub && !mv.pierce && sp !== 'painSplit') { msg(ev, TS('분신이 대신 막았다!')); return 'fail'; }
  }
  const tongue = SNATCH(mv) && foe && foe.hp > 0 && !fb.snatch && !opt.snatched && P2(foe, 28) && run.rng() < 0.25;   // 혀로 낚아채기
  if (SNATCH(mv) && foe && foe.hp > 0 && (fb.snatch || tongue) && !opt.snatched) {
    fb.snatch = 0; if (tongue) pas(ev, 1 - s, 28, true, TL`${josa(nameOf(run, 1 - s, foe), '이', '가')} 혀로 효과를 낚아챘다!`); else msg(ev, TL`${josa(nameOf(run, 1 - s, foe), '이', '가')} 신호를 낚아챘다!`);
    return runMove(run, 1 - s, id, ev, Object.assign({}, opt, { snatched: true, sub: true }));
  }
  return mv.cat === 'atk' ? attackMove(run, s, me, foe, mv, ev, opt) : statusMove(run, s, me, foe, mv, ev, opt);
}
function rollHits(run, me) {
  if (me.bt && me.bt.fate) return 5;
  let r = run.rng();
  for (const [n, p] of BAL.multiHit) { if (r < p) return n; r -= p; }
  return 2;
}
function attackMove(run, s, me, foe, mv, ev, opt) {
  if (mv.sp === 'grimoire' || mv.sp === 'camo') {   // 금서 펼치기: 무작위 속성 · 보호색 기습: 가장 잘 듣는 속성
    const ty = mv.sp === 'grimoire' ? pick(run.rng, D.ATK_TYPES.filter(t => t !== 'normal'))
      : learnTypes(formOf(me)).slice().sort((a, c) => effMult(run, c, typesOf(foe)) - effMult(run, a, typesOf(foe)))[0];
    mv = Object.assign({}, mv, { type: ty });
    msg(ev, TL`${D.TYPES[ty].name} 속성으로 바뀌었다!`);
  }
  const b = bt(me), fb = bt(foe), sp = mv.sp, who = nameOf(run, s, me), fn = nameOf(run, 1 - s, foe), rng = run.rng;
  const fail = t => { msg(ev, t || TS('하지만 실패했다!')); postMiss(run, s, me, mv, ev); return 'fail'; };
  if (sp === 'fakeOut' && (b.out || 0) > 0) return fail();
  if (sp === 'sucker' && !(fb.chose && MV(fb.chose).cat === 'atk' && !fb.acted)) return fail();
  if (sp === 'focus' && b.hitN > 0) msg(ev, TL`${josa(who, '은', '는')} 맞아서 기가 조금 흩어졌다!`);
  if (sp === 'spitUp' && !b.stock) return fail(TS('모은 기운이 없다!'));
  if (sp === 'statusBurst' && !foe.status) return fail(TS('터뜨릴 상태이상이 없다!'));
  if (sp === 'ohko' && foe.level > me.level) return fail(TS('레벨이 더 높은 상대에게는 통하지 않는다!'));
  if (sp === 'endeavor' && foe.hp <= me.hp) return fail();
  if (sp === 'feint' && fb.protect) { fb.protect = null; msg(ev, TL`${fn}의 방어를 뚫었다!`); }
  if (sp === 'fuse') {
    if (run.fuse[1 - s]) return fail(TS('이미 화약이 설치돼 있다!'));
    const fast = P2(me, 56) ? 1 : 0;   // 삼킨 시계
    run.fuse[1 - s] = { n: 3 - fast, uid: me.uid, side: s };
    ev.push({ t: 'guard', side: 1 - s, key: 'fuse', text: TL`${fn} 쪽에 시한 화약을 설치했다! ${2 - fast ? TL`${2 - fast}턴 뒤` : TS('이번 턴 끝에')} 터진다!` });
    return 'ok';
  }
  const o = { half: opt.half };
  if (sp === 'diceRoll') { const r = b.fate ? 16 : 1 + Math.floor(rng() * 16); o.pow = r * 10; msg(ev, TL`주사위 ${r}! (위력 ${r * 10})`); }
  if (sp === 'coinFlip') {
    if (!(b.fate || rng() < 0.5)) {
      msg(ev, TS('동전 뒷면! 아무 일도 일어나지 않았다…'));
      if (s === 0) { const lose = Math.min(run.money, me.level); run.money -= lose; if (lose) ev.push({ t: 'money', amount: -lose, text: TL`${lose}원을 잃었다…` }); }
      return 'fail';
    }
    o.pow = 120; msg(ev, TS('동전 앞면!'));
  }
  if (sp === 'spectral') {
    const gain = {};
    for (const k of ['atk', 'def', 'spd']) { const v = run.stages[1 - s][k] || 0; if (v > 0) { gain[k] = v; run.stages[1 - s][k] = 0; } }
    if (Object.keys(gain).length) { msg(ev, TL`${fn}의 기운을 빼앗았다!`); addStages(run, s, gain, ev, true); ev.push({ t: 'stage', side: 1 - s, up: false, text: '' }); }
  }
  if (sp === 'rampage' && !b.rampage) b.rampage = { id: mv.id, n: rng() < 0.5 ? 1 : 2 };
  else if (sp === 'rampage' && b.rampage) { b.rampage.n--; }
  let n = mv.hits === 'multi' ? rollHits(run, me) : typeof mv.hits === 'number' ? mv.hits : 1;
  if (n > 1 && P1(foe, 77)) { n = 1; pas(ev, 1 - s, 77, false, TS('닫힌 철문! 첫 타격만 들어왔다!')); if (D.FORMS[foe.formId].stage >= 1) fb.gate = 1; }
  let total = 0, hits = 0, last = null, over = 0;
  for (let i = 0; i < n; i++) {
    if (foe.hp <= 0 || me.hp <= 0) break;
    const r = hitOnce(run, s, me, foe, mv, ev, o, n > 1);
    total += r.dmg; hits++; last = r; over = r.over;
    if (r.reflected && me.hp <= 0) break;
  }
  fb.gate = 0;
  if (n > 1) msg(ev, TL`${hits}번 맞았다!`);
  if (last && !last.fixed) { if (last.eff > 1) msg(ev, TS('효과가 굉장했다!')); else if (last.eff < 1) msg(ev, TS('효과가 별로인 듯하다…')); }
  // ── 맞힌 뒤 ──
  const subHit = last && last.sub;
  if (hits && foe.hp > 0 && !subHit) {
    if (mv.st && roll(run, mv.st[1], me)) inflict(run, foe, 1 - s, mv.st[0], ev, mv.st[1] < 100);
    for (const [k, ch, cnt] of (mv.vol || [])) if (roll(run, ch, me)) addVol(run, foe, 1 - s, k, cnt, ev, s);
    if (mv.drop && roll(run, mv.dropCh || 100, me)) addStages(run, 1 - s, mv.drop, ev);
    if (mv.flinch && !fb.acted && roll(run, mv.flinch, me)) fb.flinch = true;
    if (sp === 'clearBuffs') {
      const st = run.stages[1 - s]; let did = false;
      for (const k of ['atk', 'def', 'spd']) if ((st[k] || 0) > 0) { st[k] = 0; did = true; }
      for (const k of ['shield', 'sub', 'charge', 'aim']) if (fb[k]) { fb[k] = 0; did = true; }
      if (did) ev.push({ t: 'stage', side: 1 - s, up: false, text: TL`합선! ${fn}의 강화 효과가 모두 사라졌다!` });
    }
    if (sp === 'knockOff' && !bp(foe).noItems && Object.keys(foe.held).some(k => foe.held[k] > 0)) { bp(foe).noItems = 1; msg(ev, TL`${fn}의 도구를 털어냈다! 이 전투 동안 도구가 듣지 않는다!`); }
    if (sp === 'shatter' && fb.frozen) { fb.frozen = 0; ev.push({ t: 'vol', side: 1 - s, key: 'frozen', end: 1, text: TS('얼음이 산산조각 났다!') }); }
    if (sp === 'freezeDry' && fb.soak) addVol(run, foe, 1 - s, 'chill', 2, ev, s);
    if (sp === 'ignite' && fb.heat) { fb.heat = 0; ev.push({ t: 'vol', side: 1 - s, key: 'heat', end: 1, text: TS('과열이 모두 타 버렸다!') }); }
    if (sp === 'crackSplit' && bp(foe).crack) { bp(foe).crack = 0; ev.push({ t: 'vol', side: 1 - s, key: 'crack', end: 1, text: TS('균열이 갈라지며 사라졌다!') }); }
    if (sp === 'statusBurst' && foe.status) { foe.status = null; foe.sleep = 0; ev.push({ t: 'status', side: 1 - s, st: null, text: TL`${fn}의 상태이상이 터져서 사라졌다!` }); }
  }
  if (mv.boost && me.hp > 0) addStages(run, s, mv.boost, ev);
  if (mv.recoil && total > 0 && me.hp > 0) hurt(run, s, me, total * mv.recoil, ev, 'self', TL`${josa(who, '은', '는')} 반동으로 다쳤다!`);
  if (sp === 'selfKO' || (sp === 'finalGambit' && hits)) { if (me.hp > 0) { const d = me.hp; me.hp = 0; ev.push({ t: 'hit', side: s, dmg: d, eff: 1, crit: false, hp: 0, max: maxHp(me), dot: sp === 'selfKO' ? 'heat' : 'self' }); } }
  if (sp === 'recharge' && !(mv.koFree && foe && foe.hp <= 0)) b.recharge = mv.rest || 1;   // 철포 발사: 쓰러뜨리면 안 쉼
  if (sp === 'rampage' && b.rampage && b.rampage.n <= 0) { b.rampage = null; if (me.hp > 0) addVol(run, me, s, 'confuse', 0, ev); }
  if (sp === 'payday' && s === 0) { run.btl.payday = (run.btl.payday || 0) + me.level * 3; msg(ev, TS('동전이 여기저기 흩어졌다!')); }
  if (sp === 'tide') { bp(me).tide = (bp(me).tide || 0) + 1; }
  const keepRoll = P2(me, 26);
  if (sp === 'snowball') b.snowN = (b.prev === mv.id ? (b.snowN || 0) : keepRoll ? Math.max(0, (b.snowN || 0) - 1) : 0) + 1;
  if (sp === 'echoVoice') b.echoN = (b.prev === mv.id ? (b.echoN || 0) : keepRoll ? Math.max(0, (b.echoN || 0) - 1) : 0) + 1;
  if (sp === 'vine') { me.grow = me.grow || {}; me.grow.leaf_vine = Math.min(40, (me.grow.leaf_vine || 0) + 1); }
  if (sp === 'reap' && foe.hp <= 0) { me.grow = me.grow || {}; if ((me.grow.metal_reap || 0) < 20) { me.grow.metal_reap = (me.grow.metal_reap || 0) + 1; msg(ev, TL`피 먹는 칼날이 강해졌다! (위력 ${Math.min(140, 40 + 5 * me.grow.metal_reap)})`); } }
  if (sp === 'spitUp') { addStages(run, s, { def: -(b.stockDef || 0) }, ev, true); b.stock = 0; b.stockDef = 0; }
  if (sp === 'trample' && foe.hp <= 0 && over > 0 && run.ei + 1 < run.enemy.length && s === 0) run.btl.trample = Math.floor(over / 2);
  if (hits) sigExtras(run, s, me, mv, ev);
  if (sp === 'pivot' && s === 0 && me.hp > 0 && hasAlly(run)) run.pivot = { rider: mv.rider };
  return hits ? 'hit' : 'fail';
}
// 한 번 때리기 (연속 기술은 여러 번)
function hitOnce(run, s, me, foe, mv, ev, o, multi) {
  if (P1(foe, 52) && mv.type === 'fire') {   // 속 빈 호박등: 불꽃 기술은 피해 대신 회복
    pas(ev, 1 - s, 52, false, TL`속 빈 호박등이 불꽃을 삼켰다!`);
    heal(run, 1 - s, foe, maxHp(foe) * bySt(foe, [1 / 8, 1 / 4]), ev);
    if (P2(foe, 52)) bt(foe).lantern = 1;
    return { dmg: 0, eff: 1, crit: false, sub: true, over: 0, fixed: true };
  }
  const fixed = fixedDamage(run, s, me, foe, mv);
  let dmg, eff = 1, crit = false;
  if (fixed != null) dmg = fixed;
  else {
    const pow = powerOf(run, s, me, foe, mv.id, o);
    ({ dmg, eff, crit } = calcDamage(run, me, foe, mv, s, 1 - s, { pow, half: o.half, foul: mv.sp === 'foul', ignore: mv.sp === 'rend', tags: o.tags = [] }));
  }
  const r = dealHit(run, s, me, foe, mv, dmg, ev, { eff, crit, fixed: fixed != null, multi });
  if (o.tags && r.dmg > 0) pasSeen(run, ev, o.tags);
  const b = bt(me), fb = bt(foe), who = nameOf(run, s, me);
  if (r.dmg > 0 && !r.sub) {
    if (mv.type === 'fire' && (fb.frozen || fb.chill)) { fb.frozen = 0; fb.chill = 0; ev.push({ t: 'vol', side: 1 - s, key: 'chill', end: 1, text: TL`${nameOf(run, 1 - s, foe)}의 얼음이 녹았다!` }); }
    if (mv.type === 'fire' && fb.gas && foe.hp > 0) { fb.gas = 0; hurt(run, 1 - s, foe, maxHp(foe) / 4 * (P2(me, 74) ? 2 : 1), ev, 'heat', P2(me, 74) ? TS('늪 가스 폭발! 가스가 크게 터졌다!') : TS('가스에 불이 붙어 폭발했다!'), s); }
    if (mv.sp === 'lance' && r.crit && foe.hp > 0) addVol(run, foe, 1 - s, 'chill', 1, ev, s);
    // 흡수
    const dr = mv.sp === 'leechLife' && (foe.status === 'psn' || foe.status === 'rot') ? 1 : (mv.drain || 0);
    if (dr && me.hp > 0) {
      const want = Math.max(1, Math.floor(r.dmg * dr)), room = maxHp(me) - me.hp;
      heal(run, s, me, want, ev, TL`${josa(who, '은', '는')} 체력을 흡수했다!`);
      if (mv.sp === 'overheal' && want > room) { b.shield = (b.shield || 0) + (want - room); ev.push({ t: 'guard', side: s, key: 'shield', text: TL`넘친 양분이 보호막이 되었다!` }); }
    }
    if (H(me, 'fang') && me.hp > 0) heal(run, s, me, Math.max(1, Math.floor(r.dmg * 0.1 * H(me, 'fang'))), ev, TL`${josa(who, '은', '는')} 체력을 흡수했다!`);
    if (s === 0 && fx(run, 'vamp') && me.hp > 0 && me.hp < maxHp(me)) heal(run, s, me, Math.max(1, Math.floor(r.dmg * 0.25)), ev, TL`흡혈의 밤! ${josa(who, '은', '는')} 체력을 빨아들였다.`);
    // 맞은 쪽의 반격 효과
    if (me.hp > 0) {
      if (fb.thorns) hurt(run, s, me, r.dmg / 4, ev, 'bleed', TL`${josa(who, '은', '는')} 가시 갑옷에 찔렸다!`, 1 - s);
      if (me.hp > 0 && H(foe, 'thorn')) hurt(run, s, me, r.dmg * 0.15 * H(foe, 'thorn'), ev, 'self', TL`${josa(who, '은', '는')} 가시 조끼에 찔렸다!`, 1 - s);
      if (me.hp > 0 && fb.flameMantle && !me.status && run.rng() < 0.3) inflict(run, me, s, 'brn', ev, true);
      if (me.hp > 0 && fb.frostMantle) addVol(run, me, s, 'chill', 1, ev, 1 - s);
    }
    pasOnHit(run, s, me, foe, mv, r, ev);
    if (!multi && P3(me, 88) && mv.type === 'elec' && foe.hp > 0 && me.hp > 0 && fixed == null) {   // 번개는 두 번 친다
      pas(ev, s, 88, 3, TS('번개는 두 번 친다!'));
      const e3 = calcDamage(run, me, foe, mv, s, 1 - s, { pow: powerOf(run, s, me, foe, mv.id, o) / 3 });
      dealHit(run, s, me, foe, mv, e3.dmg, ev, { eff: e3.eff, crit: false });
    }
    if (!multi && H(me, 'echo') && foe.hp > 0 && me.hp > 0 && fixed == null && run.rng() < 0.25 * H(me, 'echo')) {
      msg(ev, TS('메아리 장갑으로 한 번 더!'));
      const e2 = calcDamage(run, me, foe, mv, s, 1 - s, { pow: powerOf(run, s, me, foe, mv.id, o) / 2 });
      dealHit(run, s, me, foe, mv, e2.dmg, ev, { eff: e2.eff, crit: false });
    }
  }
  if (foe.hp > 0 && H(foe, 'berry') && !nightNoble(foe) && foe.hp <= maxHp(foe) / 2 && !run.berryUsed[foe.uid]) {
    run.berryUsed[foe.uid] = true;
    heal(run, 1 - s, foe, maxHp(foe) * 0.25 * H(foe, 'berry'), ev, TL`${josa(nameOf(run, 1 - s, foe), '은', '는')} 생명열매를 먹었다!`);
  }
  return Object.assign(r, { fixed: fixed != null });
}
// 공격이 맞은 뒤: 때린 쪽 패시브 → 맞은 쪽 반격 패시브
function pasOnHit(run, s, me, foe, mv, r, ev) {
  const fs = 1 - s, fb = bt(foe), rng = run.rng;
  if (foe.hp > 0) {
    if (P3(me, 87)) { pas(ev, s, 87, 3); addStages(run, fs, { def: -1 }, ev); }   // 도끼날
    if (P2(me, 12) && mv.type === 'fire') addVol(run, foe, fs, 'heat', 1, ev, s);
    if (P2(me, 16)) { fb.bite = 3; pasSeen(run, ev, [s + ':p2:16']); }
    if (P2(me, 33) && rng() < 0.2) addVol(run, foe, fs, 'bind', 4, ev, s);
    if (P2(me, 45) && fb.bleed > 0) addVol(run, foe, fs, 'bleed', 1, ev, s);
    if (P2(me, 49) && mv.type === 'elec' && run.field && run.field.id === 'rain' && !fb.soak) addVol(run, foe, fs, 'soak', 3, ev, s);
    if (P1(me, 63) && !foe.status && !fb.drowsy && rng() < bySt(me, [0.1, 0.2])) { pas(ev, s, 63, false); addVol(run, foe, fs, 'drowsy', 2, ev, s); }
    if (P2(me, 79) && r.crit) addVol(run, foe, fs, 'bleed', 1, ev, s);
    if (P2(foe, 71) && r.crit) { pas(ev, fs, 71, true, TS('성난 비늘! 급소를 맞고 더 사나워졌다!')); addStages(run, fs, { atk: 2 }, ev); }
  }
  if (P2(me, 63) && foe.status === 'slp' && me.hp > 0) heal(run, s, me, Math.max(1, Math.floor(r.dmg / 4)), ev, TL`${josa(nameOf(run, s, me), '은', '는')} 잠든 틈에 기운을 빼앗았다!`);
  if (P1(foe, 86) && mv.cat === 'atk' && me.hp > 0) { pas(ev, fs, 86, false); hurt(run, s, me, maxHp(me) / 12, ev, 'bleed', TL`둥지의 새들이 ${josa(nameOf(run, s, me), '을', '를')} 쪼았다!`, fs); }   // 둥지 지키기 (맞을 때마다)
  if (me.hp > 0 && foe.hp > 0) {
    if (P1(foe, 58) && mv.cat === 'atk' && !bt(me).disable && bt(me).last && !MV(bt(me).last).hidden && rng() < bySt(foe, [0.25, 0.4])) { pas(ev, fs, 58, false); addVol(run, me, s, 'disable', 3, ev, fs); }   // 신목의 저주
    if (P1(foe, 22) && rng() < bySt(foe, [0.3, 0.5])) { pas(ev, fs, 22, false, TL`눈물 연기에 ${nameOf(run, s, me)}의 마음이 약해졌다!`); addStages(run, s, { atk: -1 }, ev); }
    if (P1(foe, 47) && rng() < bySt(foe, [0.3, 0.5])) { pas(ev, fs, 47, false, TL`끈끈한 털이 ${josa(nameOf(run, s, me), '을', '를')} 붙잡았다!`); addStages(run, s, { spd: -1 }, ev); }
    if (P2(foe, 75) && !typesOf(me).includes('elec') && !me.status && rng() < 0.2) { pas(ev, fs, 75, true); inflict(run, me, s, 'par', ev); }
  }
}
// 피해 주기: 보호막·분신·반사·버티기를 거쳐 체력을 깎아요
function dealHit(run, s, me, foe, mv, dmg, ev, o) {
  const ds = 1 - s, fb = bt(foe), fn = nameOf(run, ds, foe);
  let reflect = 0, soul = 0, sub = false;
  if (me.boss && H(foe, 'bshield') && dmg > 0) dmg = Math.max(1, Math.floor(dmg * (1 - BAL.held.boss * H(foe, 'bshield'))));   // 용사의 방패
  const fp = bp(foe);
  if (P1(foe, 87) && !fp.shoulder && dmg > 0 && !o.fixed) { fp.shoulder = 1; dmg = Math.max(1, Math.floor(dmg / 2)); pas(ev, ds, 87, false); }   // 무쇠 어깨
  if (P1(foe, 13) && dmg > Math.floor(maxHp(foe) / 2)) { dmg = Math.floor(maxHp(foe) / 2); pas(ev, ds, 13, false); }   // 포동포동 지방
  const cut = P1(me, 53);   // 그림자 가위: 보호막(진화 후 분신도) 무시
  if (!mv.pierce) {
    if (fb.mirrorSea) {
      if (me.boss) { reflect = Math.floor(dmg / 2); dmg -= reflect; } else { reflect = dmg; dmg = 0; }
      msg(ev, TS('거울 바다가 공격을 되돌렸다!'));
    }
    if (fb.aegis) dmg = Math.floor(dmg / 2);
    if (fb.protect === 'mirror' && dmg > 0) { const h = Math.floor(dmg / 2); dmg -= h; reflect += h; msg(ev, TS('반사 장갑이 피해를 되돌렸다!')); }
    if (fb.bide) dmg = Math.floor(dmg * 0.7);
    if (fb.soul && dmg > 0) { soul = Math.floor(dmg / 2); dmg -= soul; }
    if (fb.shield > 0 && dmg > 0 && !cut) { const a = Math.min(fb.shield, dmg); fb.shield -= a; dmg -= a; ev.push({ t: 'guard', side: ds, key: 'shield', text: fb.shield > 0 ? TS('보호막이 피해를 막았다!') : TS('보호막이 깨졌다!'), end: fb.shield > 0 ? 0 : 1 }); }
    if (fb.sub > 0 && dmg > 0 && !(cut && D.FORMS[me.formId].stage >= 1)) { fb.sub = Math.max(0, fb.sub - dmg); dmg = 0; sub = true; ev.push({ t: 'guard', side: ds, key: 'sub', text: fb.sub > 0 ? TS('분신이 대신 맞았다!') : TS('분신이 대신 맞고 무너졌다!'), end: fb.sub > 0 ? 0 : 1 }); }
  }
  let over = 0;
  if (dmg >= foe.hp) {
    over = dmg - foe.hp;
    if (fb.protect === 'endure') { dmg = foe.hp - 1; msg(ev, TL`${josa(fn, '은', '는')} 이를 악물고 버텼다!`); over = 0; }
    else if (mv.sp === 'falseSwipe') { dmg = foe.hp - 1; over = 0; }
    else if (H(foe, 'transcend') && !run.transUsed[foe.uid]) { dmg = Math.max(0, foe.hp - 1); run.transUsed[foe.uid] = true; over = 0; msg(ev, TL`${josa(fn, '은', '는')} 초월자의 힘으로 버텼다!`); }
    else if (H(foe, 'band') && foe.hp === maxHp(foe) && !run.bandUsed[foe.uid]) { dmg = foe.hp - 1; run.bandUsed[foe.uid] = true; over = 0; msg(ev, TL`${josa(fn, '은', '는')} 버팀띠로 버텼다!`); }
    else if (P2(foe, 84) && !fp.rewrite) { dmg = foe.hp - 1; fp.rewrite = 1; over = 0; pas(ev, ds, 84, true, TL`다시 쓴 결말! ${josa(fn, '은', '는')} 체력 1로 버텼다!`); }
    else if (P1(foe, 48) && (foe.rats || 0) < (run.pvp ? 1 : bySt(foe, [2, 3]))) {   // 1대1 대전은 1번 (대전마다 새 캐릭터라 판 제한이 안 걸려서)
      dmg = foe.hp - 1; foe.rats = (foe.rats || 0) + 1; over = 0; pas(ev, ds, 48, false, TL`셋이 한 몸! 쥐 하나가 떨어져 나가며 버텼다! (남은 쥐 ${bySt(foe, [2, 3]) - foe.rats})`); }
  }
  dmg = Math.max(0, Math.min(dmg, foe.hp));
  foe.hp -= dmg;
  let loot = 0;
  if (s === 0 && dmg > 0 && H(me, 'knuckle')) {   // 황금 너클: 실제로 깎은 체력만큼
    loot = Math.floor(dmg * BAL.held.knuckle * H(me, 'knuckle'));
    if (loot > 0) { run.money += loot; run.btl.loot = (run.btl.loot || 0) + loot; }
  }
  fb.hitN = (fb.hitN || 0) + 1; fb.dmgIn = (fb.dmgIn || 0) + dmg;
  const p = bp(foe); p.hits = (p.hits || 0) + 1;
  if (fb.etch) fb.etch.sum += dmg;
  if (fb.bide) fb.bide.sum += dmg;
  if (fb.statue > 0 && P2(foe, 44)) fb.statueDmg = (fb.statueDmg || 0) + dmg;   // 석상의 기억
  ev.push({ t: 'hit', side: ds, dmg, eff: o.eff, crit: o.crit, hp: foe.hp, max: maxHp(foe), multi: o.multi, sub, fixed: o.fixed, loot });
  if (o.crit) msg(ev, TS('급소에 맞았다!'));
  afterDamaged(run, ds, foe, ev, s);
  if (foe.hp > 0 && dmg > 0) { bossSeg(run, ds, foe, ev); pasHp(run, ds, foe, ev); }
  if (reflect > 0 && me.hp > 0) hurt(run, s, me, reflect, ev, 'self', TL`${josa(nameOf(run, s, me), '은', '는')} 되돌아온 피해를 받았다!`, ds);
  if (soul > 0 && me.hp > 0) hurt(run, s, me, soul, ev, 'self', TL`영혼 사슬! 피해의 절반이 ${nameOf(run, s, me)}에게 돌아갔다!`, ds);
  return { dmg, eff: o.eff, crit: o.crit, sub, over, reflected: reflect > 0 };
}
// 앙심 품기: 2턴 버티고 3턴째 받은 피해 2배로 돌려주기
function bideMove(run, s, me, foe, mv, ev) {
  const b = bt(me), who = nameOf(run, s, me);
  if (!b.bide) { b.bide = { left: 2, sum: 0 }; ev.push({ t: 'guard', side: s, key: 'bide', text: TL`${josa(who, '은', '는')} 앙심을 품고 버티기 시작했다!` }); return 'charge'; }
  if (b.bide.left > 1) { b.bide.left--; msg(ev, TL`${josa(who, '은', '는')} 꾹 참고 있다…`); return 'charge'; }
  const sum = b.bide.sum; b.bide = null;
  if (!sum || !foe || foe.hp <= 0) { msg(ev, TS('하지만 돌려줄 피해가 없다!')); return 'fail'; }
  msg(ev, TL`${who}의 앙심이 폭발했다!`);
  const fb = bt(foe);
  if (fb.protect && fb.protect !== 'mirror' && fb.protect !== 'endure') { ev.push({ t: 'guard', side: 1 - s, key: 'protect', text: TL`${josa(nameOf(run, 1 - s, foe), '은', '는')} 몸을 지켰다!` }); return 'fail'; }
  dealHit(run, s, me, foe, mv, sum * 2, ev, { eff: 1, crit: false, fixed: true });
  return 'hit';
}
// 변화 기술
function statusMove(run, s, me, foe, mv, ev, opt) {
  const b = bt(me), fb = foe ? bt(foe) : {}, sp = mv.sp, who = nameOf(run, s, me), fn = foe ? nameOf(run, 1 - s, foe) : '', rng = run.rng, mx = maxHp(me);
  const fail = t => { msg(ev, t || TS('하지만 실패했다!')); return 'fail'; };
  const P = run.stages[s], Q = run.stages[1 - s];
  let did = false;
  switch (sp) {
    case 'nothing':
      msg(ev, mv.id === 'glare' ? TL`${josa(who, '은', '는')} ${josa(fn, '을', '를')} 째려봤다! …아무 일도 없었다.` : mv.id === 'wary' ? TL`${josa(who, '은', '는')} 주위를 경계하고 있다! …아무 일도 없었다.` : TL`${josa(who, '은', '는')} 멍하니 있다…`);
      return 'ok';
    case 'hpcost': { const c = Math.floor(mx * mv.cost); if (me.hp <= c) return fail(TS('체력이 모자라다!')); hurt(run, s, me, c, ev, 'self', TL`${josa(who, '은', '는')} 피를 끓였다!`); break; }
    case 'protect': {
      if (b.protTurn !== run.turn - 1) b.protN = 0;
      const ok = b.fate || rng() < 1 / Math.pow(2, b.protN || 0);
      b.protTurn = run.turn;
      if (!ok) { b.protN = 0; return fail(); }
      b.protN = (b.protN || 0) + 1; b.protect = mv.kind;
      ev.push({ t: 'guard', side: s, key: 'protect', kind: mv.kind, text: { block: TL`${josa(who, '은', '는')} 몸을 웅크려 막을 준비를 했다!`, king: TL`${josa(who, '은', '는')} 방패를 세웠다!`, mirror: TL`${josa(who, '은', '는')} 반사 장갑을 끼었다!`, endure: TL`${josa(who, '은', '는')} 이를 악물었다!`, nest: TL`${josa(who, '은', '는')} 둥지를 꼭 품었다!` }[mv.kind] });
      return 'ok';
    }
    case 'magicCoat': case 'snatch': {
      const k = sp === 'magicCoat' ? 'mcoat' : 'snatch';
      if (b[k + 'Turn'] === run.turn - 1) { b[k + 'Turn'] = 0; return fail(); }
      b[k + 'Turn'] = run.turn; b[k] = 1;
      ev.push({ t: 'guard', side: s, key: sp === 'magicCoat' ? 'mirror' : 'snatch', text: sp === 'magicCoat' ? TL`${josa(who, '은', '는')} 물거울을 펼쳤다!` : TL`${josa(who, '은', '는')} 상대의 신호를 노린다!` });
      return 'ok';
    }
    case 'cleanse': {
      const had = me.status || hasBad(me) || Object.values(P).some(v => v < 0);
      if (!had) return fail(TS('씻어낼 것이 없다!'));
      me.status = null; me.sleep = 0; clearBad(me);
      for (const k of Object.keys(P)) if (P[k] < 0) P[k] = 0;
      ev.push({ t: 'status', side: s, st: null, text: TL`${josa(who, '은', '는')} 나쁜 것을 모두 씻어냈다!` });
      return 'ok';
    }
    case 'sun': { const f = run.field && run.field.id === 'meadow' ? 2 / 3 : 1 / 2; if (me.hp >= mx) return fail(TS('체력이 가득하다!')); heal(run, s, me, mx * f * (opt.half ? 0.5 : 1), ev, TL`${josa(who, '은', '는')} 햇빛을 쬐었다!`); return 'ok'; }
    case 'rest': {
      if (me.hp >= mx && !me.status) return fail(TS('체력이 가득하다!'));
      if (run.field && run.field.id === 'bustle') return fail(TS('너무 시끄러워서 잘 수 없다!'));
      heal(run, s, me, mx, ev, TL`${josa(who, '은', '는')} 푹 자서 체력을 모두 회복했다!`);
      me.status = 'slp'; me.sleep = 2; b.drowsy = 0;
      ev.push({ t: 'status', side: s, st: 'slp', text: TL`${josa(who, '은', '는')} 잠들었다!` });
      return 'ok';
    }
    case 'bandage': {
      if (me.hp >= mx && !b.bleed) return fail(TS('감을 곳이 없다!'));
      if (b.bleed) { b.bleed = 0; ev.push({ t: 'vol', side: s, key: 'bleed', end: 1, text: TS('출혈이 멈췄다!') }); }
      heal(run, s, me, mx / 3 * (opt.half ? 0.5 : 1), ev, TL`${josa(who, '은', '는')} 붕대를 감았다!`);
      return 'ok';
    }
    case 'feed':
      if (s !== 0 || run.kind !== 'wild') return fail(TS('야생 상대에게만 줄 수 있다!'));
      run.btl.feed = 1; msg(ev, TL`${fn}에게 먹이를 주었다! 잡기 쉬워졌다!`); addStages(run, 1 - s, { atk: -1 }, ev); return 'ok';
    case 'train': if (s !== 0) return fail(); bp(me).train = 1; ev.push({ t: 'guard', side: s, key: 'train', text: TL`${josa(who, '은', '는')} 실전 수련에 들어갔다! (경험치 ×1.5)` }); return 'ok';
    case 'sniff': if (s !== 0) return fail(); run.btl.sniff = 1; msg(ev, TL`${josa(who, '은', '는')} 보물 냄새를 맡았다! 이기면 보상이 하나 늘어난다!`); return 'ok';
    case 'metronome': {
      const NO = ['normal_random', 'normal_sketch', 'normal_copyform', 'normal_sleepwalk', 'normal_bide', 'metal_bide'];
      const pool = Object.keys(D.MOVES).filter(id => { const x = MV(id); return !x.hidden && !x.once && x.grade !== 'legend' && gradeOK(me, id) && !NO.includes(id) && x.sp !== 'dive' && x.sp !== 'charge2'; });
      const id = pick(rng, pool);
      ev.push({ t: 'use', side: s, text: TL`${josa(MV(id).name, '이', '가')} 나왔다!`, move: id });
      runMove(run, s, id, ev, { sub: true });
      return 'ok';
    }
    case 'sleepTalk': {
      if (me.status !== 'slp') {   // 깨어 있으면 꾸벅꾸벅 졸면서 조금 회복
        if (me.hp >= maxHp(me)) return fail(TS('잠들어 있지 않다! 졸 필요도 없다.'));
        heal(run, s, me, maxHp(me) / 8, ev, TL`${josa(who, '은', '는')} 꾸벅꾸벅 졸며 기운을 차렸다!`); return 'ok';
      }
      const NO = ['normal_sleepwalk', 'normal_sleep', 'metal_bide'];
      const pool = movesOf(me).filter(id => { const x = MV(id); return !x.hidden && !NO.includes(id) && x.grade !== 'legend' && x.sp !== 'dive' && x.sp !== 'charge2' && !(x.once && bp(me).once && bp(me).once[id]); });
      if (me.sleep > 0) me.sleep--;
      if (!pool.length) return fail();
      const id = pick(rng, pool);
      ev.push({ t: 'use', side: s, text: TL`잠결에 ${MV(id).name}!`, move: id });
      runMove(run, s, id, ev, { sub: true });
      return 'ok';
    }
    case 'sketch': {
      const t = fb.last, slot = me.moves.indexOf(mv.id);
      if (!t || slot < 0 || b.xform || MV(t).hidden || MV(t).grade === 'legend' || !gradeOK(me, t) || me.moves.includes(t)) return fail();
      if (s === 0) forget(me, mv.id);
      me.moves[slot] = t;
      ev.push({ t: 'learned', side: s, text: TL`${josa(who, '은', '는')} ${josa(MV(t).name, '을', '를')} 베껴 썼다! (이번 판 동안)` });
      return 'ok';
    }
    case 'transform': {
      if (b.xform || fb.xform || !foe) return fail();
      b.xform = { formId: foe.formId, moves: movesOf(foe).filter(x => x !== 'blank').slice(0, 4).map(x => (MV(x).hidden || MV(x).grade === 'legend' || !gradeOK(me, x)) ? 'tackle' : x) };
      run.stages[s] = Object.assign({}, Q);
      ev.push({ t: 'xform', side: s, formId: foe.formId, text: TL`${josa(who, '은', '는')} ${fn}의 모습을 베꼈다!` });
      return 'ok';
    }
    case 'counter': {
      const d = 2 * (b.dmgIn || 0);
      if (!d) return fail(TS('되받아칠 피해가 없다!'));
      dealHit(run, s, me, foe, Object.assign({}, mv, { type: 'normal' }), d, ev, { eff: 1, crit: false, fixed: true });
      return 'hit';
    }
    case 'batonPass':
      if (s !== 0 || !hasAlly(run)) return fail(TS('넘겨줄 동료가 없다!'));
      run.pivot = { baton: 1 }; msg(ev, TL`${josa(who, '은', '는')} 기세를 물려줄 준비를 했다!`); return 'ok';
    case 'bluff':
      if (b.fate || rng() < 0.5) { addStages(run, s, { atk: 2 }, ev); return 'ok'; }
      msg(ev, TL`${josa(who, '은', '는')} 허세를 부렸지만… 창피해서 아무 일도 없었다.`); return 'ok';
    case 'yawnBoth': { const a = addVol(run, foe, 1 - s, 'drowsy', 2, ev, s); const c = rng() < 0.3 ? addVol(run, me, s, 'drowsy', 2, ev) : false; return a || c ? 'ok' : 'fail'; }   // 나는 30%만 같이 졸아요
    case 'psychUp': run.stages[s] = Object.assign({}, Q); ev.push({ t: 'stage', side: s, up: true, text: TL`${josa(who, '은', '는')} ${fn}의 기세를 따라 했다!` }); return 'ok';
    case 'stockpile':
      if ((b.stock || 0) >= 3) return fail(TS('더 모을 수 없다!'));
      b.stock = (b.stock || 0) + 1; { const before = P.def || 0; addStages(run, s, { def: 1 }, ev, true); b.stockDef = (b.stockDef || 0) + ((P.def || 0) - before); }
      ev.push({ t: 'guard', side: s, key: 'stock', text: TL`${josa(who, '은', '는')} 기운을 모았다! (${b.stock}/3)` }); return 'ok';
    case 'swallow': {
      if (!b.stock) return fail(TS('모은 기운이 없다!'));
      const f = [0, 1 / 4, 1 / 2, 1][b.stock];
      addStages(run, s, { def: -(b.stockDef || 0) }, ev, true); b.stock = 0; b.stockDef = 0;
      heal(run, s, me, mx * f, ev, TL`${josa(who, '은', '는')} 모은 기운을 삼켰다!`);
      return 'ok';
    }
    case 'insure':
      if (s === 0) { const c = me.level * 10; if (run.money < c) return fail(TL`보험료 ${c}원이 모자라다!`); run.money -= c; ev.push({ t: 'money', amount: -c, text: TL`보험료 ${c}원을 냈다.` }); }
      bp(me).insured = 1; ev.push({ t: 'guard', side: s, key: 'insured', text: TL`${josa(who, '은', '는')} 목숨 보험에 들었다!` }); return 'ok';
    case 'dare':
      if (s !== 0) return fail();
      run.btl.dare = 1; msg(ev, TL`${josa(who, '은', '는')} 도전장을 던졌다! 이기면 경험치·돈 2배!`); addStages(run, 1 - s, { atk: 1, def: 1, spd: 1 }, ev); return 'ok';
    case 'roulette': {
      let r = Math.floor(rng() * 6);
      if (b.fate) r = me.hp < mx / 2 ? 0 : 3;
      msg(ev, TL`룰렛이 돈다… [${[TS('체력 회복'), TS('공격 +2'), TS('상대 잠듦'), TS('위력 150'), TS('꽝'), TS('체력 절반 잃음')][r]}]!`);
      if (r === 0) heal(run, s, me, mx, ev, TL`${who}의 체력이 모두 회복됐다!`);
      if (r === 1) addStages(run, s, { atk: 2 }, ev);
      if (r === 2) inflict(run, foe, 1 - s, 'slp', ev);
      if (r === 3 && foe && foe.hp > 0) { const nmv = { id: mv.id, type: 'normal', cat: 'atk', pow: 150 }; const c = calcDamage(run, me, foe, nmv, s, 1 - s, { pow: 150 }); dealHit(run, s, me, foe, nmv, c.dmg, ev, c); }
      if (r === 4) msg(ev, TS('아무 일도 일어나지 않았다…'));
      if (r === 5) hurt(run, s, me, me.hp / 2, ev, 'self');
      return 'ok';
    }
    case 'bellyDrum':
      if (me.hp <= mx / 2 || (P.atk || 0) >= BAL.stageCap) return fail();
      hurt(run, s, me, mx / 2, ev, 'self', TL`${josa(who, '은', '는')} 벼랑 끝에서 기합을 넣었다!`);
      P.atk = BAL.stageCap; ev.push({ t: 'stage', side: s, up: true, stat: 'atk', text: TL`${who}의 공격이 최대로 올랐다!` }); return 'ok';
    case 'heartSwap': run.stages[s] = Object.assign({}, Q); run.stages[1 - s] = Object.assign({}, P); ev.push({ t: 'stage', side: s, up: true, text: TL`${josa(who, '과', '와')} ${fn}의 능력 변화가 뒤바뀌었다!` }); return 'ok';
    case 'invert': {
      if (!Object.values(Q).some(v => v)) return fail();
      for (const k of Object.keys(Q)) Q[k] = -Q[k];
      ev.push({ t: 'stage', side: 1 - s, up: false, text: TL`${fn}의 능력 변화가 뒤집혔다!` }); return 'ok';
    }
    case 'forget': {
      const fp = bp(foe);
      if (fp.forgotDone) return fail(TS('이미 한 번 씻어냈다!'));
      const ms = movesOf(foe), idx = ms.map((x, i) => i).filter(i => ms[i] !== 'blank' && i < (fb.xform ? fb.xform.moves.length : foe.moves.length));
      if (!idx.length) return fail();
      const slot = pick(rng, idx);
      fp.forgot = { slot, n: foe.boss ? 3 : 99 }; fp.forgotDone = 1;
      ev.push({ t: 'vol', side: 1 - s, key: 'forgot', text: TL`${josa(fn, '은', '는')} ${josa(MV(ms[slot]).name, '을', '를')} 잊어버렸다!` }); return 'ok';
    }
    case 'psychoShift': {
      if (!me.status) return fail(TS('옮길 상태이상이 없다!'));
      const st = me.status;
      if (!inflict(run, foe, 1 - s, st, ev)) return 'fail';
      me.status = null; me.sleep = 0; ev.push({ t: 'status', side: s, st: null, text: TL`${who}의 ${josa(D.STATUS[st].name, '이', '가')} 옮겨 갔다!` }); return 'ok';
    }
    case 'worldtree':
      heal(run, s, me, mx, ev, TL`세계수의 축복! ${who}의 체력이 모두 회복됐다!`);
      if (me.status || hasBad(me)) { me.status = null; me.sleep = 0; clearBad(me); ev.push({ t: 'status', side: s, st: null, text: TS('나쁜 것이 모두 사라졌다!') }); }
      b.regen = { n: 3, f: 1 / 8 }; ev.push({ t: 'guard', side: s, key: 'regen', text: TS('새살이 돋기 시작했다!') }); return 'ok';
    case 'therapy': {
      if (me.status === 'par' || me.status === 'fbt') { const st = me.status; me.status = null; ev.push({ t: 'status', side: s, st: null, text: TL`${who}의 ${josa(D.STATUS[st].name, '이', '가')} 나았다!` }); }
      if (b.chill || b.frozen || b.shock) { b.chill = 0; b.frozen = 0; b.shock = 0; ev.push({ t: 'vol', side: s, key: 'chill', end: 1, text: TS('몸이 개운해졌다!') }); }
      break;
    }
    case 'control':
      if (fb.ctrlCD) return fail(TS('같은 상대에게 연달아 쓸 수 없다!'));
      fb.ctrlCD = 3;
      if (s === 0) { fb.ctrl = { id: weakestMove(run, 1 - s) }; ev.push({ t: 'pickFoe', text: TL`${fn}의 신경을 조종한다! 다음 턴 쓸 기술을 골라요.` }); }
      else { fb.ctrl = { random: 1 }; ev.push({ t: 'vol', side: 1 - s, key: 'ctrl', text: TL`${josa(fn, '은', '는')} 신경을 조종당했다!` }); }
      return 'ok';
    case 'powerTrick': b.trick = b.trick ? 0 : 1; ev.push({ t: 'guard', side: s, key: 'trick', text: TL`${josa(who, '은', '는')} 공격과 방어를 맞바꿨다!` }); return 'ok';
    case 'imprison': fb.lockBy = me.uid; ev.push({ t: 'vol', side: 1 - s, key: 'lock', text: TL`${josa(who, '은', '는')} 자물쇠를 채웠다! ${josa(fn, '은', '는')} 같은 기술을 쓸 수 없다!` }); return 'ok';
    case 'turret': run.turret[s] = { n: 3, uid: me.uid }; ev.push({ t: 'guard', side: s, key: 'turret', text: TL`${josa(who, '은', '는')} 쇠 수호상을 세웠다!` }); return 'ok';
    case 'substitute': {
      const c = Math.floor(mx / 4);
      if (b.sub > 0) return fail(TS('이미 분신이 있다!'));
      if (me.hp <= c) return fail(TS('체력이 모자라다!'));
      hurt(run, s, me, c, ev, 'self');
      b.sub = c; ev.push({ t: 'guard', side: s, key: 'sub', text: TL`${josa(who, '은', '는')} 눈사람을 만들었다!` }); return 'ok';
    }
    case 'rewind': {
      const hs = b.hist || [];
      if (hs.length < 2) return fail(TS('되감을 시간이 없다!'));
      const h = hs[hs.length - 2];
      me.hp = Math.max(1, Math.min(mx, h.hp)); me.status = h.status; me.sleep = h.sleep || 0;
      for (const k of BAD) delete b[k];
      ev.push({ t: 'heal', side: s, hp: me.hp, max: mx, text: TL`시간이 되감겼다! ${josa(who, '은', '는')} 2턴 전으로 돌아갔다!`, time: 1 });
      ev.push({ t: 'status', side: s, st: me.status, text: '' });
      return 'ok';
    }
    case 'timestop': fb.stop = foe.boss ? 1 : 2; ev.push({ t: 'vol', side: 1 - s, key: 'stop', text: TL`시간이 멈췄다! ${josa(fn, '은', '는')} 움직일 수 없다!`, time: 1 }); return 'ok';
    case 'curse': {
      if (fb.grudge) return fail(TS('이미 원념이 걸려 있다!'));
      hurt(run, s, me, mx / 2, ev, 'grudge', TL`${josa(who, '은', '는')} 자기 체력을 깎아 원념을 걸었다!`);
      fb.grudge = 1; ev.push({ t: 'vol', side: 1 - s, key: 'grudge', text: TL`${fn}에게 원념이 걸렸다!` }); return 'ok';
    }
    case 'destinyBond':
      if (b.bondTurn === run.turn - 1) { b.bondTurn = 0; return fail(); }
      b.bondTurn = run.turn; b.bond = 1; ev.push({ t: 'guard', side: s, key: 'bond', text: TL`${josa(who, '은', '는')} 상대를 저승길로 데려가려 한다…` }); return 'ok';
    case 'perish': {
      let any = false;
      for (const x of [0, 1]) { const m = sideMon(run, x); if (m && m.hp > 0 && bt(m).knell == null) { bt(m).knell = x !== s && P2(me, 56) ? 2 : 3; any = true; } }   // 삼킨 시계: 상대 쪽 종은 1턴 빨리
      if (!any) return fail();
      ev.push({ t: 'vol', side: 1 - s, key: 'knell', text: TS('마지막 종소리가 울린다… 3턴 뒤 둘 다 쓰러진다!') }); return 'ok';
    }
    case 'pact':
      hurt(run, s, me, mx / 4, ev, 'grudge', TL`${josa(who, '은', '는')} 체력을 바쳐 어둠과 계약했다!`);
      if (me.hp > 0) { bp(me).pact = 1; ev.push({ t: 'guard', side: s, key: 'pact', text: TS('그림자 기술 위력이 1.5배가 되었다!') }); }
      return 'ok';
    case 'trickRoom':
      const str = mapGim(run) === 'strings';
      if (run.warp) { run.warp = 0; ev.push({ t: 'field', id: 'warp', end: 1, text: str ? TS('꼭두각시 줄이 다시 당겨졌다! 느린 쪽이 먼저 움직인다!') : TS('뒤틀린 시간이 원래대로 돌아왔다!') }); }
      else { run.warp = 5; ev.push({ t: 'field', id: 'warp', text: str ? TS('시간이 뒤틀려 꼭두각시 줄이 풀렸다! 빠른 쪽이 먼저 움직인다! (5턴)') : TS('시간이 뒤틀렸다! 느린 쪽이 먼저 움직인다! (5턴)') }); }
      return 'ok';
    case 'painSplit': {
      const fm = maxHp(foe), avg = Math.floor((me.hp + foe.hp) / 2);
      const nf = foe.boss ? clamp(avg, foe.hp - Math.floor(fm / 6), foe.hp + Math.floor(fm / 6)) : avg;
      const fd = foe.hp - nf, myNew = foe.boss ? me.hp + fd : avg;
      foe.hp = clamp(nf, 1, fm); me.hp = clamp(myNew, 1, mx);
      msg(ev, TS('서로의 생명을 저울질해서 나눴다!'));
      ev.push({ t: fd > 0 ? 'hit' : 'heal', side: 1 - s, dmg: Math.abs(fd), eff: 1, crit: false, hp: foe.hp, max: fm, dot: 'self', text: '' });
      ev.push({ t: 'heal', side: s, hp: me.hp, max: mx, text: '' });
      return 'ok';
    }
    case 'nightmare':
      if (foe.status !== 'slp') return fail(TS('잠든 상대에게만 통한다!'));
      if (fb.nightmare) return fail(TS('이미 가위에 눌리고 있다!'));
      fb.nightmare = 1; ev.push({ t: 'vol', side: 1 - s, key: 'nightmare', text: TL`${josa(fn, '은', '는')} 가위에 눌리기 시작했다!` }); return 'ok';
    case 'bloodgold': {
      if (s !== 0) return fail();
      hurt(run, s, me, mx / 4, ev, 'bleed', TL`${josa(who, '은', '는')} 피로 값을 치렀다!`);
      const g = me.level * 5; run.money += g; ev.push({ t: 'money', amount: g, text: TL`${g}원을 얻었다!` }); return 'ok';
    }
    case 'soulChain': b.soul = 3; ev.push({ t: 'guard', side: s, key: 'soul', text: TL`${josa(who, '은', '는')} ${josa(fn, '과', '와')} 영혼을 사슬로 이었다!` }); return 'ok';
    case 'fateSwap': {
      const fm = maxHp(foe), ra = me.hp / mx, rd = foe.hp / fm;
      let nf = Math.round(ra * fm); if (foe.boss) nf = clamp(nf, foe.hp - Math.floor(fm / 3), foe.hp + Math.floor(fm / 3));
      const fd = foe.hp - Math.max(1, nf);
      foe.hp = Math.max(1, Math.min(fm, nf)); me.hp = Math.max(1, Math.min(mx, Math.round(rd * mx)));
      msg(ev, TS('운명이 뒤바뀌었다!'));
      ev.push({ t: fd > 0 ? 'hit' : 'heal', side: 1 - s, dmg: Math.abs(fd), eff: 1, crit: false, hp: foe.hp, max: fm, dot: 'self', text: '' });
      ev.push({ t: 'heal', side: s, hp: me.hp, max: mx, text: '', time: 1 });
      return 'ok';
    }
    case 'soulSteal': {
      const used = bp(foe).used || {}, ms = movesOf(foe).filter(x => !MV(x).hidden && MV(x).grade !== 'legend' && x !== b.stolen);
      if (!ms.length) return fail();
      const id = ms.slice().sort((a, c) => (used[c] || 0) - (used[a] || 0))[0];
      b.stolen = id; bp(foe).banned = id;
      ev.push({ t: 'learned', side: s, text: TL`${josa(who, '은', '는')} ${fn}의 ${josa(MV(id).name, '을', '를')} 빼앗았다!` }); return 'ok';
    }
  }
  // ── 보통 변화 기술 ──
  const n0 = ev.length, tgt = mv.tgt === 'foe' ? foe : me, ts = mv.tgt === 'foe' ? 1 - s : s;
  if (mv.st) did = inflict(run, tgt, ts, mv.st[0], ev) || did;
  for (const [k, ch, cnt] of (mv.vol || [])) if (roll(run, ch, me)) did = addVol(run, foe, 1 - s, k, cnt, ev, s) || did;
  if (mv.drop) did = addStages(run, 1 - s, mv.drop, ev) || did;
  if (mv.boost) did = addStages(run, s, opt.half ? halfStages(mv.boost) : mv.boost, ev) || did;
  for (const [k, n] of (mv.self || [])) did = addSelf(run, me, s, k, n, ev) || did;
  if (mv.heal) did = heal(run, s, me, mx * mv.heal * (opt.half ? 0.5 : 1), ev) > 0 || did;
  if (mv.shield) { b.shield = Math.max(b.shield || 0, Math.floor(mx * mv.shield * (opt.half ? 0.5 : 1))); ev.push({ t: 'guard', side: s, key: 'shield', text: TL`${josa(who, '은', '는')} 보호막을 둘렀다!` }); did = true; }
  if (mv.field) did = setField(run, mv.field, ev) || did;
  if (sp === 'wish') {   // 요정의 소원: 넷 중 하나
    const k = Math.floor(rng() * 4);
    msg(ev, TS('소원이 이루어졌다!'));
    if (k === 0) did = heal(run, s, me, mx / 2, ev) > 0 || true;
    else if (k === 1) did = addStages(run, s, { atk: 2 }, ev) || true;
    else if (k === 2) did = addStages(run, s, { def: 2 }, ev) || true;
    else { b.shield = Math.max(b.shield || 0, Math.floor(mx / 3)); ev.push({ t: 'guard', side: s, key: 'shield', text: TL`${josa(who, '은', '는')} 요정의 보호막에 싸였다!` }); did = true; }
  }
  if (mv.bread || mv.book || mv.lonely || mv.goldHit) did = sigExtras(run, s, me, mv, ev) || did;
  if (sp === 'hpcost' || sp === 'therapy') did = true;
  if (!did) { if (ev.length === n0) msg(ev, TS('하지만 아무 일도 일어나지 않았다!')); return 'fail'; }
  return 'ok';
}
const halfStages = o => { const r = {}; for (const k in o) r[k] = o[k] > 0 ? Math.max(1, Math.floor(o[k] / 2)) : o[k]; return r; };
function harmOf(run, s, id) {
  const m = sideMon(run, s), o = sideMon(run, 1 - s), mv = MV(id);
  if (mv.cat === 'atk') return estDamage(run, s, m, o, id) / Math.max(1, o.hp) * 100;
  const k = moveKind(mv);
  return k === 'status' || k === 'debuff' ? 25 : k === 'buff' ? 12 : k === 'field' ? 8 : 2;
}
function weakestMove(run, s) {
  const opts = usableList(run, s);
  if (!opts.length) return null;
  return opts.slice().sort((a, b) => harmOf(run, s, a) - harmOf(run, s, b))[0];
}
// 신경 조종: 화면에서 고른 상대 기술
function setControl(run, id) { const e = enemyMon(run); if (e && e.bt && e.bt.ctrl && movesOf(e).includes(id)) e.bt.ctrl.id = id; }

// ----- 턴이 끝날 때 -----
// 턴 끝: 싸우는 캐릭터 하나의 패시브
function pasTurnEnd(run, s, m, ev) {
  const b = bt(m), p = bp(m), mx = maxHp(m), nm = nameOf(run, s, m), o = sideMon(run, 1 - s), rng = run.rng;
  b.hair = 0;
  if (b.tied > 0 && b.tiedT !== run.turn && --b.tied === 0) ev.push({ t: 'vol', side: s, key: 'tied', end: true, text: TL`${josa(nm, '을', '를')} 묶던 리본이 풀렸다!` });   // 리본 매듭
  if (b.puppet && (!o || o.hp <= 0 || o.uid !== b.puppet.by || --b.puppet.n <= 0)) b.puppet = null;   // 조종 실: 건 쪽이 나가거나(보스는 2턴) 끝나면 풀려요
  if (m.hp <= 0) return;
  if (P3(m, 83)) { if (b.atkT !== run.turn && (b.nib || 0) < 3) { b.nib = (b.nib || 0) + 1; pas(ev, s, 83, 3, TL`입질이 왔다! (${b.nib}개)`); } b.nibUse = 0; }   // 기다림의 미학
  if (P3(m, 86)) b.ring = Math.min(10, (b.ring || 0) + 1);   // 나이테
  if (P1(m, 15) && (b.moonUp || 0) < 3) { b.moon = (b.moon || 0) + 1; if (b.moon % 2 === 0) { b.moonUp = (b.moonUp || 0) + 1; pas(ev, s, 15, false); addStages(run, s, { spd: 1 }, ev); } }
  if (P1(m, 17) && m.status === 'slp' && m.hp < mx) heal(run, s, m, mx / 8, ev, TL`${josa(nm, '은', '는')} 선잠 속에서 기운을 차렸다.`);
  if (P1(m, 24) && m.hp < mx) heal(run, s, m, mx * bySt(m, [1 / 28, 1 / 20]), ev, TL`광합성 이끼가 ${nm}의 체력을 채웠다.`);
  if (P1(m, 28) && D.FORMS[m.formId].stage >= 1 && run.field && run.field.id === 'rain' && m.hp < mx) heal(run, s, m, mx / 16, ev, TL`${josa(nm, '은', '는')} 빗물을 마시고 기운을 차렸다.`);
  if (P1(m, 44) && b.statue > 0 && --b.statue === 0) {   // 낮의 석상: 깨어나요
    pas(ev, s, 44, false, TL`${josa(nm, '이', '가')} 석상에서 깨어났다!`);
    addStages(run, s, { def: -1 }, ev, true);
    addStages(run, s, { atk: 1 }, ev);
    if (P2(m, 44) && b.statueDmg > 0 && o && o.hp > 0) { pas(ev, s, 44, true); hurt(run, 1 - s, o, b.statueDmg / 2, ev, 'self', TS('석상의 기억! 받은 피해의 절반을 돌려준다!'), s); }
  }
  if (P1(m, 56) && o && o.hp > 0) { b.clock = (b.clock || 0) + 1; if (b.clock % 3 === 0) { pas(ev, s, 56, false); hurt(run, 1 - s, o, maxHp(o) * bySt(m, [1 / 12, 1 / 9]), ev, 'self', TS('째깍째깍… 따르릉! 시계가 울렸다!'), s); } }
  if (P1(m, 71) && (p.nonsense || 0) < bySt(m, [2, 3, 4])) { p.nonsense = (p.nonsense || 0) + 1; pas(ev, s, 71, false); addStages(run, s, { [pick(rng, ['atk', 'def', 'spd'])]: 1 }, ev); }
  if (P1(m, 76) && o && o.hp > 0 && o.status === 'slp') { pas(ev, s, 76, false); hurt(run, 1 - s, o, maxHp(o) * bySt(m, [1 / 8, 1 / 6]), ev, 'nightmare', TL`${josa(nameOf(run, 1 - s, o), '은', '는')} 악몽에 시달린다!`, s); }
  if (P2(m, 86)) { b.root = (b.root || 0) + 1; if (b.root % 3 === 0) { pas(ev, s, 86, true); addStages(run, s, { def: 1 }, ev); } }
  if (b.plague && --b.plague <= 0) { b.plague = 0; if (m.status === 'psn') { m.status = 'rot'; b.rotN = 0; ev.push({ t: 'status', side: s, st: 'rot', text: TL`${nm}의 독이 부패로 악화됐다!` }); } }
}
// 턴 끝: 대기 중인 동료 · 파티 전체 패시브
function pasTeamTurnEnd(run, ev) {
  for (const s of [0, 1]) {
    const act = sideMon(run, s); if (!act || act.hp <= 0) continue;
    const mx = maxHp(act), nm = nameOf(run, s, act), ab = bt(act);
    if (s === 0 && run.party.some(x => x !== act && x.hp > 0 && P2(x, 57))) {   // 물 나르기
      if (act.status === 'brn') { act.status = null; pas(ev, s, 57, true); ev.push({ t: 'status', side: s, st: null, text: TL`물 나르기! ${nm}의 화상을 식혀 줬다.` }); }
      else if (ab.heat > 0) { ab.heat--; pas(ev, s, 57, true, TL`물 나르기! ${nm}의 과열을 식혀 줬다.`); }
    }
  }
}
function endOfTurn(run, ev) {
  if (run.battleOver || run.over) return;
  run.cur = null;
  const SIDES = [0, 1];
  // 장판
  if (run.field) {
    const F = run.field.id;
    for (const s of SIDES) {
      const m = sideMon(run, s); if (!m || m.hp <= 0) continue;
      if (F === 'hot' && !typesOf(m).includes('fire') && !P2(m, 42)) hurt(run, s, m, maxHp(m) / 16, ev, 'heat', TL`${josa(nameOf(run, s, m), '은', '는')} 뜨거운 땅에 데었다!`);
      if (F === 'meadow' && m.hp < maxHp(m)) heal(run, s, m, maxHp(m) / 16, ev, TL`${josa(nameOf(run, s, m), '은', '는')} 꽃밭에서 기운을 차렸다.`);
    }
  }
  for (const s of SIDES) {
    const m = sideMon(run, s); if (!m || m.hp <= 0) continue;
    const b = bt(m), p = bp(m), nm = nameOf(run, s, m), mx = maxHp(m), fv = b.fever ? 2 : 1;
    const dot = (f, key, text) => { if (m.hp > 0) hurt(run, s, m, mx * f * fv, ev, key, text); };
    pasTurnEnd(run, s, m, ev); if (m.hp <= 0) continue;
    const tank = P2(m, 55);   // 산소 탱크: 독·화상·동상·부패 피해 없음
    const bones = P1(m, 62), boneHeal = t => { pas(ev, s, 62, false); heal(run, s, m, mx * t, ev, TL`${josa(nm, '은', '는')} 뼛속까지 스민 ${t === 1 / 8 ? TS('독을') : TS('피를')} 오히려 힘으로 삼았다!`); };   // 뼈만 남은 몸
    if (m.status === 'psn' && !tank) { if (bones) boneHeal(1 / 8); else dot(1 / 8, 'psn', TL`${josa(nm, '은', '는')} 독 때문에 아파한다!`); }
    if (m.status === 'brn' && !tank) dot(1 / 16, 'brn', TL`${josa(nm, '은', '는')} 화상 때문에 아파한다!`);
    if (m.status === 'fbt' && !tank) dot(1 / 16, 'fbt', TL`${josa(nm, '은', '는')} 동상 때문에 아파한다!`);
    if (m.status === 'rot' && !tank) { b.rotN = Math.min(8, (b.rotN || 0) + 1); if (bones) boneHeal(1 / 8); else dot(b.rotN / 16, 'rot', TL`${josa(nm, '은', '는')} 몸이 썩어 들어간다! (${b.rotN}/16)`); }
    if (b.bleed) { const n = b.bleed; b.bleed = n - 1; if (bones && D.FORMS[m.formId].stage >= 1) boneHeal(0.03 * n); else dot(0.03 * n, 'bleed', TL`${josa(nm, '은', '는')} 피를 흘린다!`); }   // 먼저 줄여요: 피해로 '나쁜 상태 모두 풀림'(낚아 올린 아침 등)이 켜지면 지워진 값을 또 빼서 NaN이 됐어요
    if (b.seed && m.hp > 0) {
      const o = sideMon(run, 1 - s), d = hurt(run, s, m, mx / 10 * fv, ev, 'seed', TL`기생 씨앗이 ${nm}의 체력을 빼앗는다!`);
      if (o && o.hp > 0 && d) heal(run, 1 - s, o, d, ev, TL`${josa(nameOf(run, 1 - s, o), '은', '는')} 체력을 돌려받았다.`);
    }
    const o = sideMon(run, 1 - s);
    if ((b.bind || b.cage) && !(o && o.hp > 0 && o.uid === b.bindBy)) { b.bind = 0; b.cage = 0; }
    if (b.bind) { b.bind--; dot(1 / 12, 'bind', TL`${josa(nm, '은', '는')} 덩굴에 조여지고 있다!`); }
    if (b.cage && m.hp > 0) { b.cage--; addVol(run, m, s, 'heat', 1, ev); }
    if (b.grudge) dot(m.boss ? 1 / 8 : 1 / 4, 'grudge', TL`${josa(nm, '은', '는')} 원념에 시달린다!`);
    if (b.gas) { b.gas--; dot(1 / 16, 'gas', TL`${josa(nm, '은', '는')} 가스에 콜록거린다!`); }
    if (b.nightmare) { if (m.status === 'slp') dot(1 / 4, 'nightmare', TL`${josa(nm, '은', '는')} 가위에 눌려 괴로워한다!`); else b.nightmare = 0; }
    if (b.corrode && m.hp > 0) { addStages(run, s, { def: -1 }, ev); b.corrode--; }
    if (m.hp > 0 && b.regen) { heal(run, s, m, mx * b.regen.f, ev, TL`${nm}에게 새살이 돋는다.`); if (--b.regen.n <= 0) b.regen = null; }
    if (m.hp > 0 && b.rooted) heal(run, s, m, mx / 10, ev, TL`${josa(nm, '은', '는')} 뿌리로 양분을 빨아올렸다.`);
    if (m.hp > 0 && b.drowsy) { b.drowsy--; if (!b.drowsy) inflict(run, m, s, 'slp', ev); }
    if (m.hp > 0 && p.doom) { p.doom--; if (!p.doom) hurt(run, s, m, mx / (m.boss ? 6 : 3), ev, 'doom', TL`파멸의 낙인이 ${josa(nm, '을', '를')} 덮쳤다!`); }
    if (m.hp > 0 && b.knell != null) {
      b.knell--;
      if (b.knell <= 0) { b.knell = null; if (m.boss) hurt(run, s, m, mx / 3, ev, 'knell', TL`마지막 종소리! ${josa(nm, '은', '는')} 크게 흔들렸다!`); else hurt(run, s, m, m.hp, ev, 'knell', TL`마지막 종소리! ${josa(nm, '은', '는')} 쓰러졌다!`); }
      else msg(ev, TL`${nm}의 종소리 카운트 ${b.knell}`);
    }
    if (m.hp > 0 && b.etch) { if (--b.etch.n <= 0) { const d = Math.floor(b.etch.sum / (m.boss ? 4 : 2)); b.etch = null; if (d > 0) hurt(run, s, m, d, ev, 'etch', TL`새겨진 상처가 깨지며 ${josa(nm, '을', '를')} 덮쳤다!`); } }
    if (m.hp > 0 && b.debt) { if (--b.debt <= 0) { b.debt = 0; msg(ev, TL`${josa(nm, '은', '는')} 외상값을 치렀다!`); addStages(run, s, { atk: -3 }, ev); } }
    // 턴이 지나면 줄어드는 것
    for (const k of ['shock', 'soak', 'mark', 'blind', 'hush', 'torment', 'trap', 'fever', 'lockon', 'quash', 'soul', 'thorns', 'flameMantle', 'frostMantle', 'bubble', 'mirrorSea', 'aegis', 'fate', 'fear', 'ctrlCD', 'bite']) if (b[k] > 0) b[k]--;
    for (const k of ['encore', 'disable', 'siphon']) if (b[k] && --b[k].n <= 0) b[k] = null;
    if (b.confuse > 0) b.confuse--;
    if (b.cool) for (const id in b.cool) if (b.cool[id] > 0) b.cool[id]--;
    if (p.forgot && p.forgot.n < 90 && --p.forgot.n <= 0) p.forgot = null;
    b.protect = null; b.mcoat = 0; b.snatch = 0; b.powder = 0; b.flinch = false; b.hitN = 0; b.dmgIn = 0; b.acted = false; b.chose = null;
    b.out = (b.out || 0) + 1;
    b.hist = (b.hist || []).concat([{ hp: m.hp, status: m.status || null, sleep: m.sleep || 0 }]).slice(-3);
  }
  // 시한 화약 · 쇠 수호상
  for (const s of SIDES) {
    const f = run.fuse[s];
    if (f && --f.n <= 0) {
      run.fuse[s] = null;
      const t = sideMon(run, s), src = findMon(run, f.uid);
      if (t && t.hp > 0 && src) { msg(ev, TS('시한 화약이 터졌다!')); const c = calcDamage(run, src, t, { type: 'fire', pow: 120 }, f.side, s, { pow: 120 }); ev.push({ t: 'use', side: f.side, text: '', move: 'fire_fuse', silent: 1 }); dealHit(run, f.side, src, t, MV('fire_fuse'), c.dmg, ev, c); }
    }
    const tr = run.turret[s];
    if (tr) {
      const src = findMon(run, tr.uid), t = sideMon(run, 1 - s);
      if (src && t && t.hp > 0) { msg(ev, TS('쇠 수호상이 공격했다!')); const mv = { id: 'metal_turret', type: 'metal', cat: 'atk', pow: 30 }; const c = calcDamage(run, src, t, mv, s, 1 - s, { pow: 30 }); ev.push({ t: 'use', side: s, text: '', move: 'metal1', silent: 1 }); dealHit(run, s, src, t, mv, c.dmg, ev, c); }
      if (--tr.n <= 0) { run.turret[s] = null; ev.push({ t: 'guard', side: s, key: 'turret', end: 1, text: TS('쇠 수호상이 무너졌다.') }); }
    }
  }
  pasTeamTurnEnd(run, ev);
  if (run.field && !run.field.map && --run.field.turns <= 0) { ev.push({ t: 'field', id: run.field.id, end: 1, text: TL`${josa(D.FIELDS[run.field.id].name, '이', '가')} 사라졌다.` }); run.field = null; mapField(run, ev); }
  if (run.warp && --run.warp <= 0) { run.warp = 0; ev.push({ t: 'field', id: 'warp', end: 1, text: mapGim(run) === 'strings' ? TS('꼭두각시 줄이 다시 당겨졌다! 느린 쪽이 먼저 움직인다!') : TS('뒤틀린 시간이 원래대로 돌아왔다!') }); }
  if (mapGim(run) === 'bolt') thunderStrike(run, ev);
  if (mapGim(run) === 'tide' && run.turn > 0 && run.turn % BAL.gim.tide[0] === 0) {
    const hi = tideHigh(run, run.turn + 1);
    ev.push({ t: 'tide', high: hi, text: hi ? TL`물이 차오른다! 밀물이다! (물 기술 ×${BAL.gim.tide[1]})` : TL`물이 빠져나간다… 썰물이다. (물 기술 ×${BAL.gim.tide[2]})` });
  }
  if (mapGim(run) === 'bell' && run.turn > 0 && run.turn % BAL.gim.bell === 0) bellToll(run, ev);
  if (tired(run)) {   // 긴 싸움
    if (run.turn === BAL.tired.turn) ev.push({ t: 'tired', text: TL`싸움이 너무 길어져 모두 지쳤다! 이제 회복이 안 되고 턴마다 체력이 깎인다!` });
    for (const s of [0, 1]) { const m = sideMon(run, s); if (m && m.hp > 0) hurt(run, s, m, Math.max(1, maxHp(m) * BAL.tired.dmg), ev, 'self', TL`${josa(nameOf(run, s, m), '은', '는')} 지쳐서 체력이 깎였다!`); }
  }
  for (const [s, on, txt] of [[0, fx(run, 'spring'), TS('회복의 샘')], [1, fx(run, 'regen'), TS('적 재생')]]) {
    const m = sideMon(run, s);
    if (!on || !m || m.hp <= 0 || m.hp >= maxHp(m)) continue;
    heal(run, s, m, Math.max(1, maxHp(m) * 0.06), ev, TL`${txt}! ${formOf(m).name}의 체력이 조금 회복됐다.`);
  }
  checkFaints(run, ev);
}
const findMon = (run, uid) => run.party.find(m => m.uid === uid) || run.enemy.find(m => m.uid === uid);
// 낙뢰(천둥 고원): 턴 끝마다 확률로 전기 속성이 아닌 쪽에 벼락
function thunderStrike(run, ev) {
  const [ch, dmg, par] = BAL.gim.bolt;
  const sides = [0, 1].filter(s => { const m = sideMon(run, s); return m && m.hp > 0 && !typesOf(m).includes('elec'); });
  if (!sides.length || run.rng() >= ch) return;
  const s = pick(run.rng, sides), m = sideMon(run, s);
  ev.push({ t: 'bolt', side: s });
  hurt(run, s, m, Math.max(1, maxHp(m) * dmg), ev, 'bolt', TL`하늘에서 벼락이 떨어졌다! ${josa(nameOf(run, s, m), '이', '가')} 맞았다!`);
  if (m.hp > 0 && !m.status && run.rng() < par) inflict(run, m, s, 'par', ev);
}

// ----- AI (적, 그리고 봇) -----
function estDamage(run, s, me, foe, id) {
  const mv = MV(id);
  const fixed = fixedDamage(run, s, me, foe, Object.assign({ id }, mv));
  if (fixed != null) return fixed;
  const pow = mv.sp === 'diceRoll' ? 85 : mv.sp === 'coinFlip' ? 60 : powerOf(run, s, me, foe, id, {});
  const am = mv.sp === 'foul' ? foe : me, as = mv.sp === 'foul' ? 1 - s : s;
  const A = stat(am, mv.sp === 'press' ? 'def' : 'atk', run.stages[as]), Df = stat(foe, 'def', mv.sp === 'rend' ? null : run.stages[1 - s]);
  let d = ((2 * me.level / 5 + 2) * pow * A / Df) / 50 + 2;
  d *= typesOf(me).includes(mv.type) ? 1.5 : 1;
  d *= effMult(run, mv.type, typesOf(foe)) * fieldMult(run, mv.type) * gimMult(run, mv.type) * forgeMul(run, am, 'atk') / forgeMul(run, foe, 'def');
  if (foe.bt && foe.bt.soak) d *= mv.type === 'elec' || mv.type === 'ice' ? 1.5 : mv.type === 'fire' ? 0.5 : 1;
  if (mv.hits === 'multi') d *= 3.1; else if (typeof mv.hits === 'number') d *= mv.hits;
  if (P1(foe, 52) && mv.type === 'fire') return 0;   // 속 빈 호박등: 불꽃은 오히려 회복시켜요
  const eff = effMult(run, mv.type, typesOf(foe));
  d *= pasAtk(run, me, foe, mv, s, 1 - s, eff) * pasDef(run, me, foe, mv, s, 1 - s, eff);   // 패시브까지 따져서 (둘 다 상태를 안 바꿔요)
  return d * 0.925;
}
let AI_R = 0;   // 지금 가장 센 공격이 상대 체력의 몇 배를 깎는지 (aiChoice가 채워요)
function aiValue(run, s, me, foe, id) {
  const mv = MV(id), sp = mv.sp, mx = maxHp(me), hpR = me.hp / mx, b = me.bt || {}, fb = (foe && foe.bt) || {};
  if (!foe || foe.hp <= 0) return mv.cat === 'atk' ? 0 : 5;
  const P = run.stages[s], Q = run.stages[1 - s];
  if (mv.cat === 'atk') {
    const est = estDamage(run, s, me, foe, id);
    let v = Math.min(1.2, est / Math.max(1, foe.hp)) * 100;
    if (est >= foe.hp) v += 40;
    const acc = mv.acc === true || mv.acc == null ? 100 : mv.acc;
    v *= (b.lockon ? 100 : acc) / 100;
    if (mv.recoil) v -= 10;
    if (sp === 'selfKO' || sp === 'finalGambit') v = hpR < 0.25 ? v : v - 70;
    if (sp === 'recharge') v -= 15;
    if (sp === 'fakeOut') v = (b.out || 0) > 0 ? -50 : v + 15;
    if (sp === 'sucker') v *= 0.7;
    if (sp === 'focus') v *= 0.85;
    if (sp === 'spitUp' && !b.stock) v = -50;
    if (sp === 'statusBurst' && !foe.status) v = -50;
    if (sp === 'ohko') v = foe.level > me.level ? -50 : 30;
    if (sp === 'dive' || sp === 'charge2') v *= 0.75;
    if (sp === 'falseSwipe' && s === 1 && est >= foe.hp) v *= 0.5;
    if (sp === 'endeavor' && foe.hp <= me.hp) v = -50;
    if (sp === 'pivot' && s === 1) v *= 0.95;
    return v;
  }
  if (sp === 'nothing') return 1;
  if (['dare', 'feed', 'train', 'sniff', 'insure', 'bloodgold', 'batonPass', 'sketch'].includes(sp) && s === 1) return -50;
  let v = 10;
  const k = moveKind(mv);
  if (mv.st) v = (!foe.status && !(ST_IMMUNE[mv.st[0]] || []).some(t => typesOf(foe).includes(t)) && !fb.bubble && !fb.aegis) ? (mv.st[0] === 'slp' ? 55 : mv.st[0] === 'par' ? 45 : 40) : -20;
  else if (mv.vol) { const key = mv.vol[0][0]; v = (key === 'crack' ? (foe.bp && foe.bp.crack >= 5) : key === 'doom' ? (foe.bp && foe.bp.doom) : fb[key]) ? -15 : 28; if (fb.bubble || fb.aegis) v = -15; if ((key === 'encore' || key === 'disable') && !fb.last) v = -20; if (key === 'drowsy' && foe.status) v = -20; }
  else if (mv.drop && !mv.boost) v = 22 - 6 * Math.max(0, -(Q[Object.keys(mv.drop)[0]] || 0));
  else if (k === 'buff') { const key = Object.keys(mv.boost).find(x => mv.boost[x] > 0) || 'atk'; v = hpR > 0.5 && (P[key] || 0) < 2 ? 38 : Object.keys(mv.boost).every(x => mv.boost[x] <= 0 || (P[x] || 0) >= BAL.stageCap) ? -30 : 6; }   // 다 올랐으면 안 써요
  else if (k === 'heal') v = hpR < 0.45 ? 75 - hpR * 50 : -10;
  else if (k === 'field') v = (run.field && run.field.id === mv.field) ? -20 : typesOf(me).includes(D.FIELDS[mv.field].boost) ? 32 : 15;
  else if (k === 'guard') { const key = mv.self ? mv.self[0][0] : sp === 'substitute' ? 'sub' : 'shield'; v = sp === 'protect' ? (b.protTurn === run.turn - 1 ? -20 : 10) : b[key] ? -10 : hpR > 0.4 ? 28 : 10; }
  if (k !== 'heal' && v > 0) v *= AI_R >= 1 ? 0.3 : AI_R >= 0.5 ? 0.6 : 1;   // 한두 방이면 끝날 싸움에선 준비 기술이 덜 중요
  switch (sp) {
    case 'destinyBond': v = hpR < 0.3 ? 45 : 2; break;
    case 'perish': v = s === 1 && !me.boss ? 6 : 15; break;
    case 'curse': v = hpR > 0.6 && !fb.grudge ? 30 : -20; break;
    case 'bellyDrum': v = hpR > 0.8 && (P.atk || 0) < 3 ? 42 : -20; break;
    case 'transform': v = b.xform ? -20 : 15; break;
    case 'metronome': v = 20; break;
    case 'roulette': case 'bluff': v = 16; break;
    case 'control': v = fb.ctrlCD ? -20 : 25; break;
    case 'heartSwap': v = Object.values(Q).reduce((a, x) => a + x, 0) - Object.values(P).reduce((a, x) => a + x, 0) >= 2 ? 35 : -10; break;
    case 'invert': v = Object.values(Q).reduce((a, x) => a + Math.max(0, x), 0) >= 2 ? 35 : -10; break;
    case 'psychUp': v = Object.values(Q).reduce((a, x) => a + x, 0) >= 2 ? 30 : -10; break;
    case 'forget': v = foe.bp && foe.bp.forgotDone ? -20 : 25; break;
    case 'painSplit': v = me.hp < foe.hp * 0.8 ? 40 : -20; break;
    case 'fateSwap': v = hpR < foe.hp / maxHp(foe) - 0.2 ? 60 : -20; break;
    case 'timestop': v = 48; break;
    case 'nightmare': v = foe.status === 'slp' && !fb.nightmare ? 40 : -20; break;
    case 'psychoShift': v = me.status && !foe.status ? 35 : -20; break;
    case 'therapy': v = me.status === 'par' || me.status === 'fbt' || b.chill || b.frozen ? 35 : 3; break;
    case 'cleanse': v = me.status || hasBad(me) ? 35 : -10; break;
    case 'trickRoom': v = !slowFirst(run) && speedOf(run, s) < speedOf(run, 1 - s) ? 30 : slowFirst(run) && speedOf(run, s) > speedOf(run, 1 - s) ? 30 : -10; break;
    case 'magicCoat': case 'snatch': v = 8; break;
    case 'imprison': v = fb.lockBy ? -10 : 10; break;
    case 'turret': v = run.turret[s] ? -10 : 28; break;
    case 'stockpile': v = (b.stock || 0) < 3 && hpR > 0.5 ? 24 : 0; break;
    case 'swallow': v = b.stock && hpR < 0.5 ? 50 : -20; break;
    case 'soulSteal': v = b.stolen ? -20 : 35; break;
    case 'rewind': v = hpR < 0.4 && (b.hist || []).length >= 2 ? 50 : -10; break;
    case 'yawnBoth': v = foe.status ? -10 : 18; break;
    case 'sleepTalk': v = me.status === 'slp' ? 50 : me.hp < maxHp(me) * 0.6 ? 8 : -50; break;
    case 'counter': v = 5; break;
    case 'soulChain': v = b.soul ? -10 : 22; break;
    case 'powerTrick': v = 4; break;
    case 'pact': v = hpR > 0.6 && typesOf(me).includes('shadow') ? 28 : -10; break;
  }
  return v;
}
function aiChoice(run, s, greedy) {
  const f = forcedMove(run, s); if (f) return f;
  const me = sideMon(run, s), foe = sideMon(run, 1 - s), rng = run.rng;
  const opts = usableList(run, s);
  AI_R = foe && foe.hp > 0 ? Math.max(0, ...opts.filter(id => MV(id).cat === 'atk').map(id => estDamage(run, s, me, foe, id) / foe.hp)) : 0;
  if (!greedy && rng() < (s === 1 && run.kind === 'wild' ? 0.2 : 0.1)) return pick(rng, opts);   // 야생은 조금 더 제멋대로
  let best = opts[0], bv = -1e9;
  for (const id of opts) { const v = aiValue(run, s, me, foe, id) + (greedy ? 0 : rng() * 12); if (v > bv) { bv = v; best = id; } }
  return best;
}
function enemyChoice(run) {
  const e = enemyMon(run), b = bt(e);
  const f = forcedMove(run, 1); if (f) return f;
  if (b.puppet) { const w = weakestMove(run, 1); if (w) { b.ctrlNote = 1; return w; } }   // 조종 실
  if (b.ctrl) { const c = b.ctrl; b.ctrl = null; if (c.id && !moveBlock(run, 1, e, c.id)) { b.ctrlNote = 1; return c.id; } }
  return aiChoice(run, 1);
}
function playerMoveId(run, i) {
  const p = playerMon(run), b = bt(p);
  const f = forcedMove(run, 0); if (f) return f;
  if (b.puppet) { const w = weakestMove(run, 0); if (w) { b.ctrlNote = 1; return w; } }   // 조종 실(적 전설): 가장 약한 기술만
  if (b.ctrl) { b.ctrl = null; const u = usableList(run, 0); if (u.length) { b.ctrlNote = 1; return pick(run.rng, u); } }
  const id = movesOf(p)[i];
  if (!id || moveBlock(run, 0, p, id)) return usableList(run, 0)[0] || 'struggle';
  return id;
}
// 봇·테스트용: 플레이어 쪽 행동 하나
function botAction(run) {
  if (run.needSwitch) {
    const e = enemyMon(run); let bi = -1, bv = -1e9;
    run.party.forEach((m, i) => { if (m.hp <= 0 || i === run.active) return; const v = m.level * 10 + m.hp / maxHp(m) * 20 + Math.max(...formOf(m).types.map(t => D.typeMult(t, formOf(e).types))) * 30; if (v > bv) { bv = v; bi = i; } });
    return { kind: 'switch', i: bi };
  }
  const id = aiChoice(run, 0, true), ms = movesOf(playerMon(run));
  return { kind: 'move', i: Math.max(0, ms.indexOf(id)) };
}

// ----- 턴 순서 · 행동 -----
function priOf(id) { return MV(id).pri || 0; }
function playerFirst(run, pid, eid) {
  const p = playerMon(run), e = enemyMon(run), pb = bt(p), eb = bt(e);
  if (pb.quash && !eb.quash) return false;
  if (eb.quash && !pb.quash) return true;
  const pr = P1(p, 32) && (pb.out || 0) < bySt(p, [1, 2, 3]), er = P1(e, 32) && (eb.out || 0) < bySt(e, [1, 2, 3]);   // 늦었다 늦었어
  if (pr !== er) return pr;
  const pp = priOf(pid), ep = priOf(eid);
  if (pp !== ep) return pp > ep;
  if (fx(run, 'swift')) return true;
  if (fx(run, 'slow')) return false;
  const sneak = H(p, 'sneaker');
  if (sneak && run.rng() < 0.2 * sneak) return true;
  const ps = speedOf(run, 0), es = speedOf(run, 1);
  if (ps === es) return run.rng() < 0.5;
  return slowFirst(run) ? ps < es : ps > es;
}
function checkFaints(run, ev) {
  let f = false;
  if (enemyMon(run).hp <= 0 && !run.battleOver && !(run.pvp && run.need[1])) { onEnemyFaint(run, ev); f = true; }
  if (playerMon(run).hp <= 0 && !run.over && run.needSwitch !== true) { onPlayerFaint(run, ev); f = true; }
  return f;
}
function drainQueue(run, ev) {
  while (run.queue && run.queue.length) {
    const [s, id, uid] = run.queue.shift();
    if (run.battleOver || run.over || playerMon(run).hp <= 0 || enemyMon(run).hp <= 0) break;
    if (sideMon(run, s).uid !== uid) continue;
    useMove(run, s, id, ev);
    if (s === 0 && fx(run, 'combo') && MV(id).cat === 'atk' && enemyMon(run).hp > 0 && playerMon(run).hp > 0 && run.rng() < 0.3) {
      msg(ev, TS('주사위 효과 [연속 공격]! 한 번 더!'));
      useMove(run, 0, id, ev, { sub: true });
    }
    const fainted = checkFaints(run, ev);
    if (run.pivot) {
      if (run.battleOver || run.over || playerMon(run).hp <= 0) run.pivot = null;
      else { if (fainted) run.queue = []; run.needSwitch = 'pivot'; ev.push({ t: 'needSwitch', pivot: true }); return false; }
    }
    if (fainted) { run.queue = null; return true; }
  }
  run.queue = null;
  return true;
}
const endTurnIfAlive = (run, ev) => { if (!run.needSwitch && !run.battleOver && !run.over && playerMon(run).hp > 0 && enemyMon(run).hp > 0) endOfTurn(run, ev); };
function doSwitch(run, i, ev, pv) {
  const out = playerMon(run), keep = pv && pv.baton;
  if (P2(out, 13) && out.hp > 0 && out.hp < maxHp(out)) { out.hp = Math.min(maxHp(out), out.hp + Math.ceil(maxHp(out) / 3)); pas(ev, 0, 13, true, TL`${josa(formOf(out).name, '은', '는')} 쏙 들어가서 기운을 차렸다.`); }   // 쏙 들어가기
  const hair = P1(out, 33) && out.hp > 0 ? bySt(out, [0.3, 0.4, 0.5]) : 0;
  const carry = keep ? { shield: out.bt.shield, sub: out.bt.sub, charge: out.bt.charge, aim: out.bt.aim } : null;
  if (out.bt && out.bt.xform) ev.push({ t: 'xform', side: 0, formId: null, text: '' });
  out.bt = {};
  if (!keep) run.stages[0] = {};
  run.active = i;
  const nw = playerMon(run); nw.bt = {}; if (!nw.bp) nw.bp = {};
  if (carry) for (const k in carry) if (carry[k]) nw.bt[k] = carry[k];
  ev.push({ t: 'send', side: 0, text: TL`가랏, ${formOf(nw).name}!` });
  if (pv && pv.rider === 'cleanse' && (nw.bp.crack || nw.bp.doom)) { nw.bp.crack = 0; nw.bp.doom = 0; msg(ev, TL`${formOf(nw).name}의 나쁜 효과가 씻겨 나갔다!`); }
  if (pv && pv.rider === 'spd') addStages(run, 0, { spd: 1 }, ev);
  if (keep && Object.values(run.stages[0]).some(v => v)) msg(ev, TL`${josa(formOf(nw).name, '이', '가')} 기세를 물려받았다!`);
  if (hair) { nw.bt.hair = hair; pas(ev, 0, 33, false, TS('머리카락 밧줄이 들어오는 동료를 받쳐 준다!')); }   // 그 턴 받는 피해 감소
  trapStep(run, 0, nw, ev);
  onEnter(run, 0, ev);
}

// action: {kind:'move', i} | {kind:'switch', i} | {kind:'ball', ball} | {kind:'run'}
// 화면에서 할 수 있는 행동인지 (strict 판)
function actBad(run, a) {
  if (!a || run.over || run.battleOver || run.pvp || !enemyMon(run) || !playerMon(run)) return TS('지금은 할 수 없어요');
  if (a.kind === 'switch') { const m = Number.isInteger(a.i) ? run.party[a.i] : null; return m && m.hp > 0 && a.i !== run.active ? null : TS('그 동료로는 바꿀 수 없어요'); }
  if (run.needSwitch) return TS('먼저 다음 동료를 골라야 해요');
  if (a.kind === 'move') return Number.isInteger(a.i) && a.i >= 0 && a.i < 4 ? null : TS('없는 기술이에요');
  if (a.kind === 'ball') return ballBlock(run) || (['cube', 'gcube', 'mcube'].includes(a.ball) && run.bag[a.ball] > 0 ? null : TS('볼이 없어요'));   // 야생 · 체력이 줄어든 보스
  if (a.kind === 'run') return run.kind === 'wild' && !(run.mode === 'ranked' && run.wave >= BAL.ranked.maxWave) ? null : TS('도망칠 수 없어요');
  return TS('모르는 행동이에요');
}
function act(run, action) {
  const ev = [];
  if (run.strict) { const bad = actBad(run, action); if (bad) { msg(ev, bad); return ev; } }
  if (action && action.kind === 'ball' && !(run.bag[action.ball] > 0)) { msg(ev, TS('볼이 없어요')); return ev; }
  const p = playerMon(run), e = enemyMon(run);
  run.stagesUsed = true;
  const enemyOnly = () => {
    if (enemyMon(run).hp <= 0 || playerMon(run).hp <= 0) return;
    const eb = bt(enemyMon(run)); eb.acted = false; eb.chose = null;
    const eid = enemyChoice(run); eb.chose = eid;
    run.queue = [[1, eid, enemyMon(run).uid]];
    if (drainQueue(run, ev)) endTurnIfAlive(run, ev);
  };
  if (action.kind === 'switch') {
    if (!Number.isInteger(action.i) || !run.party[action.i] || run.party[action.i].hp <= 0 || action.i === run.active) { msg(ev, TS('그 동료로는 바꿀 수 없어요')); return ev; }
    const forced = run.needSwitch, pv = run.pivot;
    run.needSwitch = false; run.pivot = null;
    if (!forced && !canSwitch(run, 0)) { msg(ev, TL`${josa(formOf(p).name, '은', '는')} 묶여 있어서 교체할 수 없다!`); return ev; }
    doSwitch(run, action.i, ev, pv);
    if (playerMon(run).hp <= 0) { onPlayerFaint(run, ev); return ev; }   // 들어오자마자 쓰러지면 다시 고르기
    if (forced === 'pivot') { if (drainQueue(run, ev)) endTurnIfAlive(run, ev); return ev; }
    if (!forced && run.turn > 0) enemyOnly();
    else if (!forced) msg(ev, TS('(첫 턴 교체는 공짜!)'));
    run.turn++;
    return ev;
  }
  if (action.kind === 'run') {
    if (!canSwitch(run, 0)) { msg(ev, TS('묶여 있어서 도망칠 수 없다!')); return ev; }
    msg(ev, TS('무사히 도망쳤다!'));
    ev.push({ t: 'fled' }); run.battleOver = true; run.fled = true;
    return ev;
  }
  if (action.kind === 'ball' && fx(run, 'noball')) { msg(ev, TS('주사위 효과 [볼 금지]! 이번 층은 볼을 던질 수 없다.')); return ev; }
  if (action.kind === 'ball' && ballBlock(run)) { msg(ev, ballBlock(run)); return ev; }
  if (action.kind === 'ball') {
    const b = action.ball;
    run.turn++;
    run.bag[b]--;
    ev.push({ t: 'throw', ball: b, text: TL`${{ cube: TS('일반볼'), gcube: TS('에픽볼'), mcube: TS('레전더리볼') }[b]}을 던졌다!` });
    const f = formOf(e), L = D.LINES[f.line];
    let base = L.kind === 'L' ? BAL.catchLegend : L.kind === '1' ? BAL.catchSingle : BAL.catchBase[f.stage];
    const stB = e.status === 'slp' || e.status === 'par' || e.status === 'fbt' ? 1.5 : e.status ? 1.2 : 1;
    const chance = b === 'mcube' ? 0.99 : Math.min(1, base * (1 - 0.75 * e.hp / maxHp(e)) * (b === 'gcube' ? 2 : 1) * stB * (fx(run, 'catch') ? 2 : 1) * (run.btl && run.btl.feed ? 1.5 : 1) * (mapGim(run) === 'nest' ? BAL.gim.nest : 1) * (P1(p, 27) ? bySt(p, [1.3, 1.6]) : 1) + 0.03);
    const ok = run.rng() < chance;
    const shakes = ok ? 3 : Math.min(2, Math.floor(run.rng() * 3 * chance + chance * 2));
    ev.push({ t: 'shake', n: shakes, ok });
    if (ok) {
      const wasBoss = e.boss, more = (run.group || wasBoss) && run.ei + 1 < run.enemy.length;
      ev.push({ t: 'caught', text: TL`${josa(f.name, '을', '를')} 잡았다!`, line: f.line, formId: f.id, shiny: shinyLv(e), cont: !!more, boss: !!wasBoss });
      const r = Math.max(0, e.hp) / maxHp(e);
      e.boss = false; e.hpMul = 1; delete e.scale;   // 보스로 늘었던 체력·층 배율(적 전용)은 동료가 되면 원래대로 (남은 체력 비율은 그대로)
      e.xp = 0; e.held = {}; e.trained = true; e.hp = Math.max(1, Math.min(maxHp(e), Math.floor(maxHp(e) * r) + Math.floor(maxHp(e) * 0.1)));
      e.bt = {}; e.bp = {}; e.grow = {};
      run.caughtLines.push(f.line);
      e.status = null; e.sleep = 0;
      (run.caughtQ = run.caughtQ || []).push(e);   // 전투가 끝나면 하나씩 파티에 넣어요
      if (more) sendNextFoe(run, ev);
      else if (run.group || wasBoss) winBattle(run, ev);   // 무리의 마지막·보스를 잡으면 이긴 것으로 (보스 층 보상 그대로)
      else { run.battleOver = true; battleEndPerks(run, ev); checkEvolutions(run, ev); }
    } else {
      msg(ev, TS('앗! 볼에서 빠져나왔다!'));
      enemyOnly();
    }
    return ev;
  }
  run.turn++;
  for (const m of [p, e]) { const b = bt(m); b.acted = false; b.hitN = 0; b.dmgIn = 0; }
  const pid = playerMoveId(run, action.i);
  const eid = enemyChoice(run);
  bt(p).chose = pid; bt(e).chose = eid;
  const pf = playerFirst(run, pid, eid);
  run.queue = pf ? [[0, pid, p.uid], [1, eid, e.uid]] : [[1, eid, e.uid], [0, pid, p.uid]];
  if (drainQueue(run, ev)) endTurnIfAlive(run, ev);
  return ev;
}

function gainXp(run, mon, amount, ev) {
  mon.xp += amount;
  while (mon.xp >= BAL.xpNeed(mon.level) && mon.level < BAL.levelCap) {
    mon.xp -= BAL.xpNeed(mon.level);
    const before = maxHp(mon);
    mon.level++;
    if (mon.hp > 0) mon.hp += maxHp(mon) - before;
    ev.push({ t: 'level', uid: mon.uid, text: TL`${formOf(mon).name}의 레벨이 ${ro(mon.level)} 올랐다!` });
    for (const [lv, id] of learnset(formOf(mon))) if (lv === mon.level) learnMove(run, mon, id, ev);
  }
}
function expValue(mon) {
  const f = formOf(mon);
  if (f.line < 0) return 200;
  const L = D.LINES[f.line];
  return L.kind === 'L' ? BAL.legendExp : L.kind === '1' ? BAL.singleExp : BAL.stageExp[Math.min(2, f.stage + (L.kind === '2' ? 1 : 0))];
}
// 한쪽이 쓰러졌을 때의 패시브. s = 쓰러진 쪽
function pasFaint(run, s, dead, ev) {
  const k = sideMon(run, 1 - s), c = run.cur;
  run.cur = 1 - s;
  if (k && k.hp > 0) {   // 쓰러뜨린 쪽 (지금 싸우는 캐릭터)
    if (P2(k, 20)) { pas(ev, 1 - s, 20, true); addStages(run, 1 - s, { atk: 1 }, ev); }
    if (P3(k, 81)) {   // 포식: 무작위 능력 종족값 +0.1 (이번 판 끝까지)
      const key = pick(run.rng, ['hp', 'atk', 'def', 'spd']), g = k.grow = (k.grow && typeof k.grow === 'object') ? k.grow : {}, d = g.dev = Object.assign({}, g.dev);
      d[key] = (Number.isFinite(d[key]) ? d[key] : 0) + 1;
      pas(ev, 1 - s, 81, 3, TL`포식! ${({ hp: TS('체력'), atk: TS('공격'), def: TS('방어'), spd: TS('속도') })[key]} 종족값 +0.1 (지금까지 +${(d[key] / 10).toFixed(1)})`);
    }
    if (P1(k, 30) && k.hp < maxHp(k)) { pas(ev, 1 - s, 30, false); heal(run, 1 - s, k, maxHp(k) * bySt(k, [1 / 8, 1 / 6, 1 / 5]), ev); }
    if (1 - s === 0 && P2(k, 76)) run.btl.dream = 1;
    if (1 - s === 0 && P2(k, 82)) run.btl.cut = 1;
  }
  for (const x of teamOf(run, 1 - s)) if (x.hp > 0 && P1(x, 34)) bp(x).souls = Math.min(bySt(x, [5, 8, 10]), (bp(x).souls || 0) + 1);   // 영혼 등불
  // 쓰러진 쪽의 패시브
  if (P1(dead, 51) && k && k.hp > 0) { pas(ev, s, 51, false, TS('죽음의 울음이 울려 퍼진다…')); run.cur = s; addVol(run, k, 1 - s, 'doom', 3, ev, s); if (D.FORMS[dead.formId].stage >= 1) addStages(run, 1 - s, { atk: -1 }, ev); }
  if (P1(dead, 54)) { run.btl.ghost = run.btl.ghost || [null, null]; run.btl.ghost[s] = bySt(dead, [{ atk: 1 }, { atk: 1, spd: 1 }]); }
  if (s === 0) for (const x of run.party) if (x !== dead && x.hp > 0 && P2(x, 77)) { bp(x).grave = (bp(x).grave || 0) + 1; pas(ev, 0, 77, true, TL`${josa(formOf(x).name, '이', '가')} 열린 묘지에서 힘을 얻었다!`); }
  run.cur = c;
}
function onEnemyFaint(run, ev) {
  if (run.pvp) return pvpFaint(run, 1, ev);
  const e = enemyMon(run);
  ev.push({ t: 'faint', side: 1, text: TL`${josa(run.kind === 'wild' ? TL`야생 ${formOf(e).name}` : formOf(e).name, '은', '는')} 쓰러졌다!` });
  pasFaint(run, 1, e, ev);
  const mult = run.kind === 'wild' ? 1 : run.kind === 'trainer' ? 1.3 : 1.8;
  const base = expValue(e) * (e.level + 4) / 5 * mult * (run.btl && run.btl.dare ? 2 : 1);
  for (const m of run.party) {
    if (m.hp <= 0) continue;
    let x = base * (m === playerMon(run) ? 1 : (P1(m, 57) ? bySt(m, [0.75, 1]) : BAL.benchShare) + BAL.benchUp * (run.perks.cheer || 0)) * (1 + 0.1 * (run.perks.expboost || 0)) * (fx(run, 'xp') ? 2 : 1) * (m.bp && m.bp.train ? 1.5 : 1) * (mapGim(run) === 'books' ? BAL.gim.books : 1);
    if (m.level < e.level) x *= Math.min(2.5, 1 + 0.12 * (e.level - m.level));
    if (m.level > e.level + 4) x = 0;
    else if (m.level > e.level + 2) x *= 0.25;
    x = Math.max(1, Math.floor(x));
    if (m === playerMon(run)) msg(ev, TL`${josa(formOf(m).name, '은', '는')} 경험치 ${josa(x, '을', '를')} 얻었다!`);
    gainXp(run, m, x, ev);
  }
  ev.push({ t: 'xp' });
  if (run.ei + 1 < run.enemy.length) sendNextFoe(run, ev);
  else winBattle(run, ev);
}
function sendNextFoe(run, ev) {
  run.ei++;
  run.stages[1] = {}; run.turn = 0;
  const ne = enemyMon(run); ne.bt = {}; if (!ne.bp) ne.bp = {};
  const left = run.enemy.length - run.ei;
  const last = run.rush && left === 1, legend = last && D.LINES[formOf(ne).line] && D.LINES[formOf(ne).line].kind === 'L';
  ev.push({ t: 'send', side: 1, rushLast: last, text: run.rush ? (legend ? TL`마지막으로 전설 ${josa(formOf(ne).name, '이', '가')} 모습을 드러냈다!` : TL`${josa(formOf(ne).name, '이', '가')} 뒤이어 길을 막는다! (남은 ${left}마리)`)
    : run.group ? TL`무리에서 ${josa(formOf(ne).name, '이', '가')} 뛰쳐나왔다! (남은 ${left}마리)` : left === 1 ? TL`마지막으로 대장 ${josa(formOf(ne).name, '이', '가')} 나섰다!` : TL`패거리에서 ${josa(formOf(ne).name, '이', '가')} 나섰다! (남은 ${left}마리)` });
  trapStep(run, 1, ne, ev);
  if (run.btl.trample) { const d = run.btl.trample; run.btl.trample = 0; hurt(run, 1, ne, d, ev, 'self', TS('넘친 번개가 다음 상대에게 꽂혔다!'), 0); }
  if (run.btl.dream && ne.hp > 0) { run.btl.dream = 0; pas(ev, 0, 76, true); addVol(run, ne, 1, 'drowsy', 2, ev, 0); }   // 악몽의 기수
  if (run.btl.cut && ne.hp > 0) { run.btl.cut = 0; pas(ev, 0, 82, true); const c = run.cur; run.cur = 0; addStages(run, 1, { atk: -1 }, ev); run.cur = c; }   // 끊어진 실
  onEnter(run, 1, ev);
}
// 황금동전은 파티 합쳐 coinMax개까지만 효과가 있어요
const coinCount = run => Math.min(BAL.held.coinMax, run.party.reduce((a, m) => a + (m.held.coin || 0), 0));
// 볼을 던질 수 없는 이유 (던질 수 있으면 null): 야생은 언제나, 보스는 체력 절반 이하부터. 패거리·최종보스는 못 잡아요
function ballBlock(run) {
  const e = enemyMon(run);
  if (!e || e.hp <= 0) return TS('던질 상대가 없다!');
  if (run.kind === 'wild') return null;
  if (e.boss && lineOf(e) >= 0 && D.LINES[lineOf(e)] && run.kind !== 'final') return e.hp <= maxHp(e) * BAL.bossCatchAt ? null : TL`보스는 체력이 ${Math.round(BAL.bossCatchAt * 100)}% 이하일 때 잡을 수 있다!`;
  return TS('이 전투에서는 볼을 던질 수 없다!');
}
function winBattle(run, ev) {
  const coins = coinCount(run);
  const mult = run.rush ? BAL.rush.money : { wild: 1 + BAL.group.money * Math.max(0, (run.group || 1) - 1), trainer: 2.5, boss: 3, final: 5 }[run.kind];
  const gem = run.party.filter(x => x.hp > 0 && P1(x, 25)).reduce((a, x) => Math.max(a, bySt(x, [0.15, 0.3])), 0);   // 보석 감정사
  const money = fx(run, 'poor') ? 0 : Math.floor(BAL.money(run.wave) * mult * (1 + BAL.held.coin * coins + gem) * (fx(run, 'gold') ? 2 : 1) * (run.btl && run.btl.dare ? 2 : 1)) + ((run.btl && run.btl.payday) || 0);
  run.money += money;
  ev.push({ t: 'win', money, text: TL`승리! ${money}원을 얻었다.` });
  if (run.btl && run.btl.loot) { msg(ev, TL`황금 너클로 이번 전투에서 ${run.btl.loot}원을 벌었다!`); run.btl.loot = 0; }
  if (mapGim(run) === 'fish' && run.rng() < BAL.gim.fish[0]) {   // 새벽 낚시
    const fish = Math.floor(BAL.money(run.wave) * mult * BAL.gim.fish[1]);
    if (fish > 0) { run.money += fish; ev.push({ t: 'money', amount: fish, text: TL`낚싯대가 휘었다! 금화 꾸러미를 낚아 올렸다! +${fish}원` }); }
  }
  pasWin(run, ev);
  battleEndPerks(run, ev);
  checkEvolutions(run, ev);
  run.battleOver = true;
  if (run.kind === 'final' && run.mode === 'classic') { run.over = true; run.won = true; ev.push({ t: 'victory' }); }
  // 경쟁전 50층은 여기서 끝내지 않아요: 마지막 보상을 받고 다음으로 가면(startWave) 끝
}
// 이긴 뒤의 패시브 (우리 파티)
function pasWin(run, ev) {
  const all = run.party, alive = all.filter(x => x.hp > 0), rng = run.rng, low = () => alive.slice().sort((a, b) => a.hp / maxHp(a) - b.hp / maxHp(b))[0];
  if (alive.some(x => P1(x, 2) && bp(x).fought) && rng() < 0.1) { run.btl.sock = 1; pas(ev, 0, 2, false, TS('한 짝 슬쩍! 보상 하나를 덤으로 챙겼다!')); }
  if (alive.some(x => P1(x, 19)) && rng() < 0.1) { const g = 120 + run.wave * 18; run.money += g; pas(ev, 0, 19, false); ev.push({ t: 'money', amount: g, text: TL`황금알을 주웠다! +${g}원` }); }
  let cured = false;
  for (const x of alive.filter(y => P1(y, 43))) { const st = D.FORMS[x.formId].stage, l = low(); for (const t of st >= 2 ? alive : st === 1 ? [x, l] : [x]) if (t && t.status) { t.status = null; t.sleep = 0; cured = true; } }
  if (cured) pas(ev, 0, 43, false, TS('검역 완료! 상태이상을 고쳤다.'));
  for (const x of alive) if (P2(x, 54) && bp(x).fought) x.capt = 1;   // 선장의 호령: 다음 전투에서
}
function battleEndPerks(run, ev) {
  const P = run.perks;
  if (P.lunch) {
    for (const m of run.party) if (m.hp > 0 && !nightNoble(m)) m.hp = Math.min(maxHp(m), m.hp + Math.ceil(maxHp(m) * 0.1 * P.lunch));
    const a = playerMon(run);
    ev.push({ t: 'heal', side: 0, hp: Math.max(0, a.hp), max: maxHp(a), text: TL`따뜻한 도시락을 나눠 먹었다! (전원 체력 +${10 * P.lunch}%)` });
  }
  const rate = 5 * (P.piggy1 || 0);
  if (rate) {
    const cap = BAL.interestCap(run.wave), raw = Math.floor(run.money * rate / 100), it = Math.min(raw, cap);
    if (it > 0) { run.money += it; msg(ev, TL`이자 ${rate}% · ${it}원이 들어왔다!${raw > cap ? TS(' (한도)') : ''}`); }
  }
}
function checkEvolutions(run, ev) {
  for (const m of run.party) {
    while (canEvolve(m)) {
      const from = formOf(m).name, fromId = m.formId;
      const nf = evolve(m);
      ev.push({ t: 'evolve', uid: m.uid, from: fromId, to: nf.id, text: TL`${josa(from, '은', '는')} ${ro(nf.name)} 진화했다!` });
    }
  }
}
function onPlayerFaint(run, ev) {
  if (run.pvp) return pvpFaint(run, 0, ev);
  ev.push({ t: 'faint', side: 0, text: TL`${josa(formOf(playerMon(run)).name, '은', '는')} 쓰러졌다!` });
  const out = playerMon(run);
  pasFaint(run, 0, out, ev);
  out.bt = {};
  const bell = !alive(run).length && !run.dawnUsed && run.party.find(m => P2(m, 91));   // 새벽을 부르는 종 (판에 한 번)
  if (bell) {
    run.dawnUsed = true; bell.hp = Math.ceil(maxHp(bell) / 3); bell.status = null; bell.sleep = 0; bell.bt = {};
    pas(ev, 0, 91, true, TL`새벽을 부르는 종이 울린다! ${josa(formOf(bell).name, '이', '가')} 다시 일어났다!`);
  }
  if (!alive(run).length) { run.over = true; ev.push({ t: 'lose' }); }
  else if (playerMon(run).hp > 0) ev.push({ t: 'send', side: 0, text: TL`${josa(formOf(playerMon(run)).name, '이', '가')} 다시 싸운다!` });   // 종이 방금 쓰러진 캐릭터를 일으켰으면 교체 없이 그대로 (예전엔 바꿀 동료가 없는데 교체를 기다려 멈췄어요)
  else { run.needSwitch = true; ev.push({ t: 'needSwitch' }); }
}
// 잡은 캐릭터를 하나씩 꺼내 파티에 넣어요: nextCatch로 꺼내고 addCaught로 넣기
function nextCatch(run) {
  if (!run.pendingCatch && run.caughtQ && run.caughtQ.length) run.pendingCatch = run.caughtQ.shift();
  return run.pendingCatch || null;
}
function addCaught(run, replaceIdx) {
  if (!run.pendingCatch) nextCatch(run);
  const m = run.pendingCatch;
  if (!m) return;   // 넣을 캐릭터가 없으면 아무것도 안 바꿔요
  run.pendingCatch = null;
  if (run.awakeLines && run.awakeLines.includes(lineOf(m))) m.awake = true;
  if (run.awake3Lines && run.awake3Lines.includes(lineOf(m)) && m.awake) m.awake3 = true;   // 세 번째 패시브도   // 두 번째 패시브를 해방한 캐릭터는 잡아도 깨어 있어요
  let gone = null;
  if (run.party.length < BAL.party) run.party.push(m);
  else if (replaceIdx != null && replaceIdx >= 0) { gone = run.party[replaceIdx]; run.party[replaceIdx] = m; }
  else gone = m;
  return gone ? bloodFeast(run, gone) : null;
}
// 피의 만찬(90 첫 번째): 파티를 떠나는 캐릭터(놓아준 새 캐릭터·자리를 내준 동료)의 피를 마셔 이번 판 동안 공격 +3/4/5% (최대 10번)
function bloodFeast(run, gone) {
  let text = null;
  for (const v of run.party) {
    if (v === gone || lineOf(v) !== 90) continue;   // 전투 밖이라 리본 묶임과 상관없이
    v.grow = v.grow || {};
    if ((v.grow.blood || 0) >= 10) continue;
    v.grow.blood = (v.grow.blood || 0) + 1;
    text = TL`${josa(formOf(v).name, '이', '가')} ${formOf(gone).name}의 피를 마셨다! 공격 +${Math.round(bySt(v, [3, 4, 5]) * v.grow.blood)}% (${v.grow.blood}/10)`;
  }
  return text;
}

// ----- 화면용: 지금 걸린 효과 목록 -----
function effectsOf(run, s) {
  const m = sideMon(run, s); if (!m) return [];
  const b = m.bt || {}, p = m.bp || {}, out = [];
  const add = (key, n) => out.push({ key, n: n > 1 ? n : 0 });
  if (b.heat) add('heat', b.heat); if (b.bleed) add('bleed', b.bleed); if (b.chill) add('chill', b.chill); if (b.frozen) add('frozen');
  if (p.crack) add('crack', p.crack);
  for (const k of ['seed', 'bind', 'cage', 'shock', 'soak', 'corrode', 'mark', 'blind', 'confuse', 'drowsy', 'hush', 'trap', 'gas', 'nightmare', 'torment', 'fever', 'grudge', 'quash', 'powder', 'stop']) if (b[k]) add(k);
  if (b.fear === 1) add('fear');
  if (b.encore) add('encore'); if (b.disable) add('disable'); if (b.siphon) add('siphon'); if (b.etch) add('etch'); if (b.ctrl) add('ctrl'); if (b.puppet) add('puppet');
  if (b.lockBy) { const o = sideMon(run, 1 - s); if (o && o.uid === b.lockBy) add('lock'); }
  if (p.forgot) add('forgot'); if (p.doom) add('doom', p.doom); if (b.knell != null) add('knell', b.knell);
  if (b.debt) add('debt'); if (b.tied) add('tied', b.tied);
  for (const k of ['shield', 'sub', 'regen', 'rooted', 'charge', 'aim', 'thorns', 'flameMantle', 'frostMantle', 'bubble', 'lockon', 'twin', 'soul', 'bide', 'trick', 'mirrorSea', 'aegis', 'fate', 'bond', 'rampage', 'recharge', 'charging', 'dive', 'xform']) if (b[k]) add(k);
  if (b.stock) add('stock', b.stock);
  if (p.pact) add('pact'); if (p.insured === 1) add('insured');
  return out;
}

// ---------- 보상 ----------
function tierOdds(run) {
  const o = (D.TIER_ODDS || [91.7, 8, 0.3]), lk = fx(run, 'lucky') ? 3 : 1;
  const wish = run.party.filter(x => x.hp > 0 && P1(x, 73)).reduce((a, x) => Math.max(a, bySt(x, [1.2, 1.35, 1.5])), 1);   // 요정의 소원
  const luck = luckOf(run);   // 행운력 (파티 이로치)
  const leg = (o[2] + 0.2 * ((run.perks && run.perks.clover) || 0)) * lk * (1 + BAL.luck.leg * luck), ep = o[1] * lk * wish * (1 + BAL.luck.ep * luck);
  return [100 - ep - leg, ep, leg];
}
function rollTier(run, star) {
  if (star) return Math.min(2, Math.floor(run.rng() * 3));   // ★★ 별똥별 칸: 일반·에픽·레전더리가 같은 확률 (행운 상관없이)
  const r = run.rng() * 100, o = tierOdds(run);
  return r < o[2] ? 2 : r < o[2] + o[1] ? 1 : 0;
}
function rewardCount(run) { return Math.max(2, 3 + Math.min(3, run.perks.basket || 0) + (fx(run, 'bonus') ? 1 : 0) - (fx(run, 'stingy') ? 1 : 0) + (run.btl && run.btl.sniff ? 1 : 0) + (run.group >= BAL.group.bonusAt ? 1 : 0) + (run.rush ? BAL.rush.extra : 0) + (mapGim(run) === 'books' ? 1 : 0) + (mapGim(run) === 'star' ? BAL.star.extra : 0) + (run.btl && run.btl.sock ? 1 : 0) + (run.kind === 'trainer' && teamHas(run, 0, 29, true) ? 1 : 0)); }
// 보상이 전부 레전더리인 층: 백 층의 관문 · 전설 보스
// ★★ 별똥별 정원(v0.49~): 정원 덕에 더 붙은 칸 하나만 '별똥별 칸'(등급 1/3씩), 나머지 칸은 평소 확률. 덤 칸(한 짝 슬쩍)이 마지막이면 그 앞 칸
const starSlot = (run, n) => mapGim(run) === 'star' && run.kind !== 'shop' && !allLegendReward(run) ? n - 1 - (run.btl && run.btl.sock ? 1 : 0) : -1;
const allLegendReward = run => !!(run.rush || run.legendBoss);
// 지금 쓸 대상이 없는 회복 도구는 보상에 안 나와요 (예: 상태이상이 없는데 만능 연고)
const NEEDS = {
  salve: m => m.hp > 0 && m.status, firstaid: m => m.hp > 0 && m.status, revive: m => m.hp <= 0,
  potion: m => m.hp > 0 && m.hp < maxHp(m), gpotion: m => m.hp > 0 && m.hp < maxHp(m), spotion: m => m.hp > 0 && m.hp < maxHp(m),
  rest: m => m.hp > 0 && m.hp < maxHp(m), fullheal: m => m.hp > 0 && m.hp < maxHp(m),
};
function itemAvailable(run, id, taken = []) {
  const it = D.ITEMS[id];
  if (it.noPool) return false;
  if (it.note != null) return noteCands(run, it.note, taken).length > 0;
  if (it.party && (run.perks[id] || 0) >= it.party) return false;
  if (NEEDS[id] && !run.party.some(NEEDS[id])) return false;
  if (id === 'coin' && run.party.reduce((a, m) => a + (m.held.coin || 0), 0) >= BAL.held.coinMax) return false;
  if (id === 'recall' && !run.party.some(m => recallMoves(m).length)) return false;
  if (id === 'gamble' && !run.party.some(m => !m.gamble)) return false;
  return true;
}
function genRewards(run) {
  if (run.strict) {   // 이긴(또는 특별 층) 뒤 한 번만. 리롤 전까지는 같은 보상 (껐다 켜도 같은 보상)
    if (run.over || !run.battleOver || run.fled || run.offerDone || run.offerUsed) return [];
    if (run.offer && !run.rerollOK) return run.offer.slice();
  }
  const out = [], n = rewardCount(run);
  const hurt_ = run.party.some(m => m.hp < maxHp(m) / 2), dead = run.party.some(m => m.hp <= 0);
  const ATS = D.ATK_TYPES;
  const sockSlot = run.btl && run.btl.sock ? n - 1 - (mapGim(run) === 'books' ? 1 : 0) : -1;   // 한 짝 슬쩍: 덤 칸은 일반 보상
  const inn = teamHas(run, 0, 65, true), star = starSlot(run, n);
  for (let i = 0; i < n; i++) {
    const ct = i === 0 && run.kind === 'chest' && run.chest ? run.chest.grade : 0;   // 은 상자 = 첫 칸 에픽 이상, 황금 상자 = 첫 칸 레전더리
    const tier = i === sockSlot ? 0 : (i === 0 && run.wave % 10 === 0) || allLegendReward(run) ? 2 : Math.max(ct, rollTier(run, i === star));   // 백 층의 관문·전설 보스는 전부 레전더리
    const taken = id => out.includes(id) || (id === 'tstone' && out.some(o => o.startsWith('ts_')));
    if (mapGim(run) === 'books' && i === n - 1) {   // 오래된 책장: 마지막 칸은 기술 노트 (그 등급에 배울 게 없으면 아래 등급)
      let nid = null;
      for (let t = tier; t >= (allLegendReward(run) ? 2 : 0) && !nid; t--) nid = pickNote(run, t, out);   // 전부 레전더리인 층이면 전설 노트만
      if (nid) { out.push('tm_' + nid); continue; }
    }
    let pool = Object.keys(D.ITEMS).filter(id => D.ITEMS[id].tier === tier && itemAvailable(run, id, out) && !taken(id));
    if (!pool.length) pool = Object.keys(D.ITEMS).filter(id => D.ITEMS[id].tier === 0 && itemAvailable(run, id, out) && !taken(id));
    let id = wpick(run.rng, pool, id => ((['potion', 'gpotion', 'spotion'].includes(id)) && hurt_ ? 2 : id === 'revive' && dead ? 3 : D.ITEMS[id].note != null ? D.ITEMS[id].w : 1) * (inn && ['rest', 'fullheal', 'lunch'].includes(id) ? 2 : 1));
    if (id === 'tstone') id = 'ts_' + pick(run.rng, ATS);
    if (D.ITEMS[id].note != null) id = 'tm_' + pickNote(run, D.ITEMS[id].note, out);   // 기술 노트: 실제 기술 하나로
    out.push(id);
  }
  if (run.mimic && D.ITEMS[run.mimic] && !out.includes(run.mimic)) out.push(run.mimic);   // 보물 삼키기: 지난번에 삼켜 둔 칸
  run.offer = out.slice(); run.offerUsed = false; run.rerollOK = false; run.starIdx = star;   // 화면이 별똥별 칸에 ★ 표시
  return out;
}
// 보상 칸에서 하나 받기 (화면이 부르는 applyItem). strict 판은 지금 보여 준 보상 중 하나, 한 번만
function takeOffer(run, id, idx, slot, pick) {
  if (run.strict && (!run.offer || run.offerUsed || run.offerDone || !run.offer.includes(id))) return TS('고를 수 없는 보상이에요');
  const r = applyItem(run, id, idx, slot, pick);
  if (typeof r !== 'string') run.offerUsed = true;
  return r;
}
// 보상을 골랐거나 넘길 때: 보물 삼키기(미믹 각성)가 고르지 않은 칸 하나를 삼켜 둬요
function rewardDone(run, list, taken) {
  if (run.strict && (!run.battleOver || run.over || run.offerDone)) return null;
  run.offerDone = true;
  if (!teamHas(run, 0, 70, true)) { run.mimic = null; return null; }
  const rest = (list || []).filter(id => id !== taken && id !== run.mimic && D.ITEMS[id]);
  run.mimic = rest.length ? pick(run.rng, rest) : null;
  return run.mimic;
}
// 지름길 감각: 지도가 없어도 50% 확률로 다음 지역을 직접 골라요
function scoutPick(run) {
  if (!run.strict) return teamHas(run, 0, 14) && run.rng() < 0.5;
  if (run.scoutW !== run.wave) { run.scout = teamHas(run, 0, 14) && run.rng() < 0.5; run.scoutW = run.wave; }
  return run.scout;
}
function shopPrice(run, kind) {
  const w = run.wave, disc = 1 - 0.2 * (run.perks.coupon || 0);
  const brag = kind === 'reroll' ? run.party.filter(x => x.hp > 0 && P1(x, 29)).reduce((a, x) => Math.max(a, bySt(x, [0.1, 0.2, 0.3])), 0) : 0;   // 허풍 협상
  const base = (kind === 'reroll' ? BAL.rerollCost(w, run.rerolls) : (BAL.price[kind] || BAL.price.cube1)(w)) * (1 - brag);
  const mk = mapGim(run) === 'market' ? BAL.gim.market[kind === 'reroll' ? 1 : 0] : 1;   // 광산 장터
  return Math.max(1, Math.round(base * disc * mk));
}
// ---------- 특별 층: 돼지마차 상점 · 보물상자 ----------
const CHEST_NAMES = [TS('나무 상자'), TS('은 상자'), TS('황금 상자')];
const WAGON_SKIP = ['pouch', 'nugget'];   // 돈으로 돈을 사는 물건은 빼요
function wagonStock(run) {
  const ids = Object.keys(D.ITEMS).filter(id => { const it = D.ITEMS[id]; return !it.noPool && !it.noWagon && it.note == null && id !== 'tstone' && !WAGON_SKIP.includes(id); });
  const a = pick(run.rng, D.ATK_TYPES), b = pick(run.rng, D.ATK_TYPES.filter(t => t !== a));
  ids.push('ts_' + a, 'ts_' + b);   // 속성 강화석은 두 가지
  for (const tier of [0, 1, 2]) { const n = pickNote(run, tier, ids); if (n) ids.push('tm_' + n); }   // 기술 노트는 등급마다 한 장
  return ids.map((id, i) => [id, i]).sort((x, y) => D.ITEMS[x[0]].tier - D.ITEMS[y[0]].tier || x[1] - y[1]).map(x => x[0]);
}
function wagonPrice(run, id) {
  if (run.wagon && !run.wagon.freeUsed && teamHas(run, 0, 23, true)) return 0;   // 만능 열쇠: 처음 사는 물건 하나는 공짜
  const disc = 1 - 0.2 * Math.min(2, run.perks.coupon || 0);
  return Math.max(1, Math.round(BAL.money(run.wave) * BAL.wagonPrice[D.ITEMS[id].tier] * disc));
}
// 지금 파티에 더 쓸 수 있는 개수 (겹치기 한도·쓸 대상 기준). 한도가 없으면 Infinity
function wagonCap(run, id) {
  const it = D.ITEMS[id];
  if (it.party) return Math.max(0, it.party - (run.perks[id] || 0));
  if (id === 'coin') return Math.max(0, BAL.held.coinMax - run.party.reduce((a, m) => a + (m.held.coin || 0), 0));
  if (it.held) return run.party.reduce((a, m) => a + Math.max(0, it.held - (m.held[id] || 0)), 0);
  if (id.startsWith('tm_')) return run.party.filter(m => !noteWhy(m, id.slice(3))).length;
  if (id === 'recall') return run.party.filter(m => recallMoves(m).length).length;
  if (NEEDS[id]) return it.target ? run.party.filter(NEEDS[id]).length : run.party.some(NEEDS[id]) ? 1 : 0;
  return Infinity;
}
// 이번 방문에 더 살 수 있는 개수: 최대 9개와 겹치기 한도 중 작은 쪽
function wagonLeft(run, id) {
  if (!run.wagon) return 0;
  return Math.max(0, Math.min(BAL.wagonMax - (run.wagon.bought[id] || 0), wagonCap(run, id)));
}
function wagonBuy(run, id, idx, slot, pick) {
  if (run.strict && (run.kind !== 'shop' || run.offer || run.offerDone)) return TS('지금은 살 수 없어요');   // 상점을 떠나 보상을 열면 끝
  if (!run.wagon || !run.wagon.stock.includes(id)) return TS('지금은 살 수 없어요');
  if (wagonLeft(run, id) <= 0) return (run.wagon.bought[id] || 0) >= BAL.wagonMax ? TL`한 번에 ${BAL.wagonMax}개까지만 팔아요` : TS('지금은 더 쓸 데가 없어요');
  const price = wagonPrice(run, id);
  if (run.money < price) return TS('돈이 모자라요');
  const r = applyItem(run, id, idx, slot, pick);
  if (typeof r === 'string') return r;   // 못 쓰면 돈도 안 받아요
  run.money -= price; run.wagon.bought[id] = (run.wagon.bought[id] || 0) + 1;
  if (price === 0) run.wagon.freeUsed = 1;
  return r;
}
function openChest(run) {
  const c = run.chest; if (!c || c.opened) return [];
  c.opened = true; run.money += c.gold;
  return [{ t: 'money', amount: c.gold, text: TL`${CHEST_NAMES[c.grade]}에서 ${c.gold}원이 쏟아졌다!` }];
}
// 강화석: 잡거나 뽑은 캐릭터 하나에 1개 · 반짝이 이로치(shiny 1) 5개 · 색까지 다른 이로치(shiny 2) 10개 (뽑기도 같은 값)
function stoneYield(formId, shiny) {
  const f = D.FORMS[formId], S = BAL.stones;
  if (!f || f.line < 0) return 0;
  const lv = shiny === true ? 2 : shiny | 0;
  return lv >= 2 ? S.color : lv === 1 ? S.sparkle : S.base;
}
// 아이템 적용. 실패하면 사유 문자열 반환
function applyItem(run, id, idx, slot, pick) {   // pick: 추억의 일기장으로 고른 기술
  const it = D.ITEMS[id], m = Number.isInteger(idx) ? run.party[idx] || null : null, ev = [];   // 대상 번호는 정수만 (문자·'constructor' 같은 값은 대상 없음)
  if (!it) return TS('없는 아이템이에요');
  if (idx != null && !m) return TS('대상이 없어요');
  if (id === 'cube5') { run.bag.cube += 5; return ev; }
  if (id === 'cube1') { run.bag.cube += 1; return ev; }
  if (id === 'gcube3') { run.bag.gcube += 3; return ev; }
  if (id === 'mcube') { run.bag.mcube += 1; return ev; }
  if (id === 'map') { run.bag.map += 1; return ev; }
  if (id.startsWith('ticket')) { const n = +id.slice(6); run.tickets = (run.tickets || 0) + n; ev.push({ t: 'ticket', id, n }); return ev; }
  if (id === 'firstaid') { for (const x of run.party) { x.status = null; x.sleep = 0; } return ev; }
  if (id === 'fullheal') { for (const x of run.party) if (x.hp > 0 && !nightNoble(x)) x.hp = maxHp(x); return ev; }
  if (id === 'rest') { for (const x of run.party) if (x.hp > 0 && !nightNoble(x)) x.hp = Math.min(maxHp(x), x.hp + Math.ceil(maxHp(x) / 4)); return ev; }
  if (id === 'pouch') { run.money += 40 + run.wave * 6; return ev; }
  if (id === 'nugget') { run.money += 120 + run.wave * 18; return ev; }
  if (it.party) {
    if ((run.perks[id] || 0) >= it.party) return TS('더 이상 겹칠 수 없어요');
    run.perks[id] = (run.perks[id] || 0) + 1; return ev;
  }
  if (!m) return TS('대상을 골라야 해요');
  if (id === 'gamble') {   // 도박 주사위: 반반 확률로 종족값 1.5배 / 절반. 체력 비율은 그대로
    if (m.gamble) return TS('이미 도박 주사위를 쓴 동료예요');
    const ratio = m.hp > 0 ? Math.min(1, m.hp / maxHp(m)) : 0, win = run.rng() < 0.5, nm = formOf(m).name;
    m.gamble = win ? 1.5 : 0.5;
    if (m.hp > 0) m.hp = Math.max(1, Math.round(maxHp(m) * ratio));
    ev.push({ t: 'gamble', win, uid: m.uid, text: win ? TL`대성공! ${nm}의 종족값이 1.5배가 됐다!` : TL`꽝… ${nm}의 종족값이 절반이 됐다…` });
    return ev;
  }
  if (it.held) {
    if (id === 'coin' && wagonCap(run, 'coin') <= 0) return TL`황금동전은 파티 합쳐 ${BAL.held.coinMax}개까지예요`;
    if ((m.held[id] || 0) >= it.held) return TS('더 이상 겹칠 수 없어요');
    m.held[id] = (m.held[id] || 0) + 1; return ev;
  }
  const heal_ = { potion: 0.3, gpotion: 0.6, spotion: 1 }[id];
  if (heal_) {
    if (nightNoble(m)) return TS('밤의 귀족은 회복 도구로 회복하지 못해요');
    if (m.hp <= 0) return TS('기절한 동료에겐 못 써요');
    if (m.hp >= maxHp(m)) return TS('이미 체력이 가득해요');
    m.hp = Math.min(maxHp(m), m.hp + Math.ceil(maxHp(m) * heal_ * (P1(m, 3) ? 1.3 : 1))); if (P1(m, 3)) pas(ev, 0, 3, false);
    if (P2(m, 21)) {   // 광기의 처방: 무작위 효과 하나가 같이
      const k = ['atk', 'def', 'spd', 'cure'][Math.floor(run.rng() * 4)], nm = formOf(m).name;   // (여기서 pick은 고른 기술 이름이라 직접 골라요)
      if (k === 'cure') { m.status = null; m.sleep = 0; ev.push({ t: 'msg', text: TL`광기의 처방! ${nm}의 상태이상까지 나았다!` }); }
      else { m.boost21 = Object.assign({}, m.boost21); m.boost21[k] = Math.min(2, (m.boost21[k] || 0) + 1); ev.push({ t: 'msg', text: TL`광기의 처방! ${nm}의 다음 전투 ${STAT_NAME[k]} +${m.boost21[k]}!` }); }
    }
    return ev;
  }
  if (id === 'salve') { if (!m.status) return TS('상태이상이 없어요'); m.status = null; m.sleep = 0; return ev; }
  if (id === 'revive') { if (m.hp > 0) return TS('기절한 동료에게만 써요'); m.hp = Math.floor(maxHp(m) / 2); return ev; }
  if (id === 'candy' || id === 'candybag') {
    if (P2(m, 73)) pas(ev, 0, 73, true, TL`요정 대부의 선물! 젤리 효과가 두 배!`);
    for (let i = 0; i < (id === 'candy' ? 1 : 3) * (P2(m, 73) ? 2 : 1); i++) gainXp(run, m, BAL.xpNeed(m.level) - m.xp, ev);   // 요정 대부의 선물: 2배
    checkEvolutions(run, ev); return ev;
  }
  if (id.startsWith('tm_') || id === 'recall') {   // 기술 노트 · 추억의 일기장: slot = 잊을 기술 자리(기술이 4개일 때)
    const mv = id === 'recall' ? pick : id.slice(3), nm = formOf(m).name;
    if (id === 'recall') { if (!mv || !recallMoves(m).includes(mv)) return TS('다시 배울 수 없는 기술이에요'); }
    else { const why = noteWhy(m, mv); if (why) return why; }
    if (m.moves.length >= 4) {
      if (slot == null || slot < 0 || slot >= m.moves.length) return TS('잊을 기술을 골라야 해요');
      const old = m.moves[slot]; m.moves[slot] = mv; forget(m, old);
      ev.push({ t: 'learned', side: 0, text: TL`${josa(nm, '은', '는')} ${josa(MV(old).name, '을', '를')} 잊고 ${josa(MV(mv).name, '을', '를')} ${id === 'recall' ? TS('다시 ') : ''}배웠다!` });
    } else { m.moves.push(mv); ev.push({ t: 'learned', side: 0, text: TL`${josa(nm, '은', '는')} ${josa(MV(mv).name, '을', '를')} ${id === 'recall' ? TS('다시 ') : ''}배웠다!` }); }
    if (m.past) m.past = m.past.filter(x => x !== mv);
    return ev;
  }
  return ev;
}

// ---------- 화면에서 하던 판 바꾸기 (행동 기록에 남게 엔진으로 옮김) ----------
// 다음 지역 정하기: 지도를 쓰면 1장 줄어요 (지름길 감각·자동 룰렛은 useMap=false)
function chooseBiome(run, b, useMap) {
  if (run.strict) {   // 열린 길 중에서: 지도를 쓰거나, 지름길 감각이 떴거나, 아니면 룰렛이 고른 길만
    const o = run.bOptsW === run.wave ? run.bOpts : null;
    if (!o || !o.includes(b)) return false;
    if (useMap ? !(run.bag.map > 0) : !(run.scoutW === run.wave && run.scout) && !(run.bPickW === run.wave && run.bPick === b)) return false;
  }
  if (useMap) run.bag.map = Math.max(0, run.bag.map - 1);
  run.nextBiome = b; return true;
}
// 보상 다시 뽑기: 무료 리롤이 있으면 그걸, 없으면 돈. 다음에 genRewards 를 부르면 새 보상
function reroll(run) {
  if (run.strict && (!run.battleOver || run.over || run.offerUsed || run.offerDone || run.fled)) return false;
  if (run.fxFree > 0) { run.fxFree--; run.rerollOK = true; return true; }   // 다음 genRewards 는 새 보상
  const c = shopPrice(run, 'reroll'); if (run.money < c) return false;
  run.money -= c; run.rerolls++; run.rerollOK = true; return true;
}
// 상점(보상 화면) 사기: 일반볼·구급 상자는 바로, 나머지는 대상(idx)에게. 못 쓰면 돈을 안 받아요
function buy(run, id, idx) {
  if (run.strict && (!run.battleOver || run.over || run.offerDone || run.fled || !['potion', 'gpotion', 'revive', 'salve', 'firstaid', 'cube1'].includes(id))) return TS('지금은 살 수 없어요');
  const pr = shopPrice(run, id);
  if (run.money < pr) return TS('돈이 모자라요');
  let r;
  if (id === 'cube1') { run.bag.cube++; r = []; }
  else if (id === 'firstaid') { if (!run.party.some(m => m.status)) return TS('상태이상인 동료가 없어요'); r = applyItem(run, 'firstaid', null); }
  else r = applyItem(run, id, idx);
  if (typeof r === 'string') return r;
  run.money -= pr; return r;
}
// 다음 전투 선두 (기절한 동료는 안 됨)
// 선두 바꾸기: 싸우는 중에는 안 돼요(공짜 교체가 되니까 — 싸우는 중 교체는 act 의 switch, 상대 공격을 받아요)
function setLead(run, i) { if (run.strict && run.wave > 0 && !run.battleOver) return; if (Number.isInteger(i) && run.party[i] && run.party[i].hp > 0) run.active = i; }

// ---------- 판 행동 기록 (다시 돌려 보기 · 버그 재현 · 나중에 멀티 서버 검증) ----------
// 엔진은 판 주사위(run.rng)만 써서, 시작 정보(recStart)와 같은 순서의 호출이면 결과가 똑같아요.
// 밖(화면·봇)에서 부르는 함수 중 판을 바꾸거나 주사위를 쓰는 것은 부를 때마다 run.rec 에 [이름, ...인자] 를 남겨요.
// 화면은 판 값을 직접 고치지 말고 이 함수들만 불러야 기록이 맞아요 (화면 표시용 diceShown 은 예외, askLearn 은 시작 정보 opts 에 들어 있어요).
const REC_FNS = ['startWave', 'act', 'addCaught', 'nextCatch', 'genRewards', 'applyItem', 'biomeOptions', 'pickBiome', 'scoutPick', 'chooseLearn', 'setControl',
  'rewardDone', 'wagonBuy', 'openChest', 'chooseBiome', 'reroll', 'buy', 'setLead', 'startGifts', 'setLearnMode'];
const REC_SKIP = new Set(['askLearn', 'diceShown', 'rec', 'recStart', 'log']);   // 같은지 비교할 때 빼는 것 (화면용·기록 자체·글 기록)
let recDepth = 0;
// 캐릭터 번호 세기는 판마다 따로 (여러 판을 번갈아 불러도 각 판 번호가 이어지게)
function withUid(run, f) {
  if (!run || run.uidNext == null || recDepth) return f();
  UID = run.uidNext;
  try { return f(); } finally { run.uidNext = UID; }
}
function recorded(name, fn) {
  return function (run, ...args) {
    if (run && Array.isArray(run.rec) && !recDepth) {
      while (args.length && args[args.length - 1] === undefined) args.pop();
      run.rec.push([name, ...JSON.parse(JSON.stringify(args.map(a => (a === undefined ? null : a))))]);
    }
    const top = !recDepth;
    const res = withUid(run, () => { recDepth++; try { return fn(run, ...args); } finally { recDepth--; } });
    // 화면이 행동마다 바로 저장하게 알려 줘요 (엔진은 저장을 몰라요). 화면이 정한 ENGINE.onCommit(run, 이름, 결과)
    if (top && run && Array.isArray(run.rec) && typeof ENGINE.onCommit === 'function') ENGINE.onCommit(run, name, res);
    return res;
  };
}
// 저장된 층 처음(run)에 그 층에서 한 행동(list)을 이어 붙여 지금 상태로 (앱을 껐다 켜도 마지막 행동 뒤부터). 행동마다 결과를 돌려줘요
function replayOn(run, list) {
  const out = [];
  for (const r of list) {
    const f = REC_RAW[r[0]];
    if (!f) throw new Error(TL`모르는 행동 ${r[0]}`);
    out.push(withUid(run, () => f(run, ...JSON.parse(JSON.stringify(r.slice(1))))));
    if (Array.isArray(run.rec)) run.rec.push(r);
  }
  return out;
}
// 시작 정보와 기록으로 판을 처음부터 다시 돌려요. upto: 앞에서 몇 개까지만
function replayRun(start, rec, upto) {
  const run = newRun(start.lineIds, start.seed, start.mode, start.opts);
  run.rec = null;
  const list = rec.slice(0, upto == null ? rec.length : upto);
  list.forEach((r, i) => {
    const f = REC_RAW[r[0]];
    if (!f) throw new Error(TL`기록 ${i}: 모르는 행동 ${r[0]}`);
    try { withUid(run, () => f(run, ...r.slice(1))); } catch (e) { e.message = TL`기록 ${i} (${r[0]})에서 오류: ${e.message}`; throw e; }
  });
  run.rec = list.slice(); run.recStart = start;
  return run;
}
// 두 판이 같은지 (저장 모양으로 비교). 다르면 처음 다른 곳 이름
function runDiff(a, b) {
  const pa = JSON.parse(packRun(a)), pb = JSON.parse(packRun(b));
  for (const k of new Set([...Object.keys(pa), ...Object.keys(pb)])) {
    if (REC_SKIP.has(k)) continue;
    if (JSON.stringify(pa[k]) !== JSON.stringify(pb[k])) return k;
  }
  return null;
}

// ---------- 티어 선물 상자 ----------
// 일반·엔드리스를 시작할 때(1층 전) 경쟁전 티어만큼 보상을 무작위로 받아요. 수는 시작 정보(opts.gifts)에 남아서 다시 돌려도 같아요.
// 고를 게 있는 것(기술 노트·추억의 일기장)과 뽑기권은 빼고, 대상이 필요한 것은 쓸 수 있는 동료 중 무작위로.
const GIFT_SKIP = new Set(['recall', 'tstone']);
function giftOK(run, id, tier) {
  const it = D.ITEMS[id];
  return it && it.tier === tier && it.note == null && !it.move && !id.startsWith('ticket') && !id.startsWith('tm_') && !GIFT_SKIP.has(id) && itemAvailable(run, id, []);
}
// 선물 상자 등급: 티어로만 정해요 — 기본 보상 확률(D.TIER_ODDS)에 티어 배율. 이로치 행운력·패시브·주사위와는 상관없어요
function giftTier(run, boost) {
  const o = D.TIER_ODDS || [91.7, 8, 0.3], l = o[2] * (1 + boost), e = o[1] * (1 + boost), r = run.rng() * 100;
  return r < l ? 2 : r < l + e ? 1 : 0;
}
function startGifts(run) {
  const op = (run.recStart && run.recStart.opts) || {};
  const n = Math.min(BAL.gifts.max, Math.max(0, op.gifts | 0)), gt = Math.max(0, Math.min(BAL.gifts.boost.length - 1, op.giftTier | 0));
  if (run.giftsDone || run.wave > 0 || run.mode === 'ranked' || !n) return [];
  run.giftsDone = true;
  const out = [];
  for (let i = 0; i < n; i++) {
    const tier = Math.max(giftTier(run, BAL.gifts.boost[gt]), (BAL.gifts.sure[gt] || [])[i] || 0);
    let pool = Object.keys(D.ITEMS).filter(id => giftOK(run, id, tier));
    if (!pool.length) pool = Object.keys(D.ITEMS).filter(id => giftOK(run, id, 0));
    if (!pool.length) break;
    const id = pick(run.rng, pool);
    let r = TS('대상이 없어요'), idx = null;
    if (D.ITEMS[id].target) {
      const order = run.party.map((m, k) => k);
      for (let k = order.length - 1; k > 0; k--) { const j = Math.floor(run.rng() * (k + 1)); [order[k], order[j]] = [order[j], order[k]]; }
      for (const k of order) { r = applyItem(run, id, k); if (typeof r !== 'string') { idx = k; break; } }
    } else r = applyItem(run, id, null);
    out.push({ id, tier: D.ITEMS[id].tier, idx, uid: idx != null ? run.party[idx].uid : null, ok: typeof r !== 'string', ev: typeof r === 'string' ? [] : r });
  }
  return out;
}

// ---------- 경쟁전 1대1 (실시간 대전) ----------
// 서버가 이 함수들로 전투를 판정하고, 두 화면은 결과(이벤트·상태)만 받아 그려요.
// 0쪽 = run.party, 1쪽 = run.enemy. 둘이 고른 행동을 pvpTurn 한 번에 처리해요.
// 엔진에는 0쪽(원래 플레이어)만 받는 작은 차이가 몇 개 남아 있어서, 누가 0쪽인지는 서버가 판마다 무작위로 정해요.
// 1쪽 팀 순서: run.ei 앞은 기절, run.ei 가 지금 싸우는 캐릭터, 뒤는 대기
const PVP_KEEP = ['level', 'held', 'grow', 'hpUp', 'gamble', 'awake', 'awake3', 'shiny', 'past', 'scale', 'aura'];
function pvpTeam(run) {
  return run.party.map(m => { const o = { formId: m.formId, moves: m.moves.slice() }; for (const k of PVP_KEEP) if (m[k] != null) o[k] = JSON.parse(JSON.stringify(m[k])); return o; });
}
// 서버가 받은 팀이 말이 되는지 (판 기록으로 다시 돌려 만든 팀이 아니면 쓰지 않지만, 한 번 더)
function pvpCheckTeam(team) {
  if (!Array.isArray(team) || !team.length || team.length > BAL.party) return TS('팀 수가 이상해요');
  for (const m of team) {
    if (!m || !D.FORMS[m.formId] || m.formId === 'boss' || D.FORMS[m.formId].line < 0) return TS('없는 캐릭터예요');
    if (!Number.isInteger(m.level) || m.level < 1 || m.level > BAL.levelCap) return TS('레벨이 이상해요');
    if (!Array.isArray(m.moves) || !m.moves.length || m.moves.length > 4 || m.moves.some(id => !MV(id) || MV(id).hidden)) return TS('기술이 이상해요');
    for (const [k, n] of Object.entries(m.held || {})) if (!D.ITEMS[k] || !(n > 0) || n > 99) return TS('지닌 도구가 이상해요');
  }
  return null;
}
function pvpMon(x) {
  const m = newMon(x.formId, x.level, { moves: x.moves, shiny: x.shiny || 0, seed: 1 });
  for (const k of PVP_KEEP) if (x[k] != null) m[k] = JSON.parse(JSON.stringify(x[k]));
  m.trained = true; m.boss = false; m.hpMul = 1; m.status = null; m.sleep = 0; m.bt = {}; m.bp = {}; if (!m.grow) m.grow = {}; if (!m.held) m.held = {};
  m.hp = maxHp(m);
  return m;
}
function pvpNew(teamA, teamB, seed) {
  UID = 1;
  const party = teamA.map(pvpMon), enemy = teamB.map(pvpMon);
  const run = { pvp: true, rng: mulberry32(seed >>> 0), seed: seed >>> 0, mode: 'pvp', wave: BAL.ranked.maxWave, party, enemy, active: 0, ei: 0, kind: 'pvp',
    stages: [{}, {}], perks: {}, bag: { cube: 0, gcube: 0, mcube: 0, map: 0 }, money: 0, biome: 0, path: [0], fx: null, face: 0, fxFree: 0, btl: {}, field: null, warp: 0,
    fuse: [null, null], turret: [null, null], battleOver: false, over: false, won: false, turn: 0, needSwitch: false, pivot: null, queue: null,
    berryUsed: {}, bandUsed: {}, transUsed: {}, caughtLines: [], caughtQ: [], group: 0, log: [], need: [false, false], winner: -1, strict: false, uidNext: 0 };
  const ev = [];
  ev.push({ t: 'send', side: 0, nm: formOf(party[0]).name, text: '' });
  ev.push({ t: 'send', side: 1, nm: formOf(enemy[0]).name, text: '' });
  onEnter(run, 0, ev); onEnter(run, 1, ev);
  run.uidNext = UID;
  return { run, ev };
}
const pvpTeamOf = (run, s) => (s ? run.enemy : run.party);
const pvpCur = (run, s) => (s ? run.ei : run.active);
// 지금 누가 골라야 하나: 보통 턴은 둘 다, 쓰러졌으면 그쪽만 다음 동료, 돌아오기 기술(pivot)이면 0쪽만
function pvpNeeds(run) {
  if (run.over) return [false, false];
  const piv = run.needSwitch === 'pivot';
  if (run.need[0] || run.need[1] || piv) return [!!run.need[0] || piv, !!run.need[1]];
  return [true, true];
}
function pvpValid(run, s, a) {
  if (!a || !pvpNeeds(run)[s]) return false;
  const team = pvpTeamOf(run, s), cur = pvpCur(run, s);
  if (a.kind === 'switch') return Number.isInteger(a.i) && !!team[a.i] && team[a.i].hp > 0 && a.i !== cur;
  if (run.need[s] || (s === 0 && run.needSwitch === 'pivot')) return false;
  return a.kind === 'move' && Number.isInteger(a.i) && a.i >= 0 && a.i < Math.max(4, movesOf(sideMon(run, s)).length);   // 훔친 기술(5번째 칸)도
}
// 시간이 다 됐거나 기록 상대(봇)일 때 고르는 행동 (주사위를 쓰지 않아요)
function pvpAuto(run, s) {
  if (!pvpNeeds(run)[s]) return null;
  const team = pvpTeamOf(run, s), cur = pvpCur(run, s);
  if (run.need[s] || (s === 0 && run.needSwitch === 'pivot')) {
    const foe = sideMon(run, 1 - s); let bi = -1, bv = -1e9;
    team.forEach((m, i) => { if (m.hp <= 0 || i === cur) return; const v = m.level * 10 + m.hp / maxHp(m) * 20 + (foe && foe.hp > 0 ? Math.max(...formOf(m).types.map(t => D.typeMult(t, formOf(foe).types))) * 30 : 0); if (v > bv) { bv = v; bi = i; } });
    return { kind: 'switch', i: bi };
  }
  const id = aiChoice(run, s, true), ms = movesOf(sideMon(run, s));
  return { kind: 'move', i: Math.max(0, ms.indexOf(id)) };
}
function pvpMoveId(run, s, i) {
  const p = sideMon(run, s), b = bt(p);
  const f = forcedMove(run, s); if (f) return f;
  if (b.ctrl) { b.ctrl = null; const u = usableList(run, s); if (u.length) { b.ctrlNote = 1; return pick(run.rng, u); } }   // 신경 조종: 대전에서는 무작위 기술
  const id = movesOf(p)[i];
  if (!id || moveBlock(run, s, p, id)) return usableList(run, s)[0] || 'struggle';
  return id;
}
function pvpFirst(run, id0, id1) {
  const p = playerMon(run), e = enemyMon(run), pb = bt(p), eb = bt(e);
  if (pb.quash !== eb.quash) return !pb.quash;
  const pr = P1(p, 32) && (pb.out || 0) < bySt(p, [1, 2, 3]), er = P1(e, 32) && (eb.out || 0) < bySt(e, [1, 2, 3]);   // 늦었다 늦었어
  if (pr !== er) return pr;
  const pp = priOf(id0), ep = priOf(id1);
  if (pp !== ep) return pp > ep;
  const s0 = H(p, 'sneaker'), s1 = H(e, 'sneaker');   // 운동화: 양쪽 다
  if (s0 || s1) { const a = !!s0 && run.rng() < 0.2 * s0, b = !!s1 && run.rng() < 0.2 * s1; if (a !== b) return a; }
  const ps = speedOf(run, 0), es = speedOf(run, 1);
  if (ps === es) return run.rng() < 0.5;
  return slowFirst(run) ? ps < es : ps > es;
}
// 1쪽 교체: 쓰러진 캐릭터는 ei 앞으로 (다음 캐릭터를 ei+1 자리로 옮긴 뒤 ei++), 살아 있으면 자리만 바꿔요
function pvpSwitch1(run, j, ev, forced) {
  const out = enemyMon(run);
  if (!forced && P2(out, 13) && out.hp > 0 && out.hp < maxHp(out)) { out.hp = Math.min(maxHp(out), out.hp + Math.ceil(maxHp(out) / 3)); pas(ev, 1, 13, true, TL`${josa(formOf(out).name, '은', '는')} 쏙 들어가서 기운을 차렸다.`); }
  if (out.bt && out.bt.xform) ev.push({ t: 'xform', side: 1, formId: null, text: '' });
  out.bt = {}; run.stages[1] = {};
  if (out.hp <= 0) { const [nw] = run.enemy.splice(j, 1); run.enemy.splice(run.ei + 1, 0, nw); run.ei++; }
  else { const k = run.ei; [run.enemy[k], run.enemy[j]] = [run.enemy[j], run.enemy[k]]; }
  const nw = enemyMon(run); nw.bt = {}; if (!nw.bp) nw.bp = {};
  ev.push({ t: 'send', side: 1, nm: formOf(nw).name, text: '' });
  onEnter(run, 1, ev);
}
function pvpSwitch(run, s, i, ev, forced, pv) {
  if (s === 1) return pvpSwitch1(run, i, ev, forced);
  run.needSwitch = false;
  doSwitch(run, i, ev, pv);
  const last = ev[ev.length - 1]; for (let k = ev.length - 1; k >= 0; k--) if (ev[k].t === 'send' && ev[k].side === 0) { ev[k].nm = formOf(playerMon(run)).name; ev[k].text = ''; break; }
  void last;
}
// 쓰러짐 (onEnemyFaint · onPlayerFaint 가 대전이면 여기로)
function pvpFaint(run, s, ev) {
  const m = sideMon(run, s);
  ev.push({ t: 'faint', side: s, text: TL`${josa(formOf(m).name, '은', '는')} 쓰러졌다!` });
  pasFaint(run, s, m, ev);
  m.bt = {};
  const left = pvpTeamOf(run, s).filter(x => x.hp > 0).length;
  if (s === 0) run.needSwitch = true;   // 같은 턴에 쓰러짐을 두 번 세지 않게
  run.need[s] = left > 0;
  if (left > 0) ev.push({ t: 'needSwitch', side: s });
}
function pvpCheckEnd(run, ev) {
  const a = run.party.some(m => m.hp > 0), b = run.enemy.some(m => m.hp > 0);
  if (a && b) return false;
  run.over = true; run.battleOver = true; run.need = [false, false]; run.needSwitch = false; run.pivot = null;
  run.winner = a ? 0 : b ? 1 : -1;
  ev.push({ t: 'pvpEnd', winner: run.winner });
  return true;
}
// 한 턴: a0 = 0쪽 행동, a1 = 1쪽 행동 (고를 차례가 아닌 쪽은 null). 틀린 행동은 자동 행동으로 바꿔요
function pvpTurn(run, a0, a1) {
  const ev = [];
  if (run.over) return ev;
  const need = pvpNeeds(run), acts = [a0, a1].map((a, s) => (need[s] ? (pvpValid(run, s, a) ? a : pvpAuto(run, s)) : null));
  // 다음 동료 고르기 (쓰러졌거나 돌아오기 기술)
  if (run.need[0] || run.need[1] || run.needSwitch === 'pivot') {
    const piv = run.needSwitch === 'pivot' && !run.need[0], pv = run.pivot;
    if (run.need[1]) { pvpSwitch(run, 1, acts[1].i, ev, true); run.need[1] = false; }
    if (run.need[0]) { pvpSwitch(run, 0, acts[0].i, ev, true); run.need[0] = false; }
    else if (piv) { run.pivot = null; pvpSwitch(run, 0, acts[0].i, ev, true, pv); if (drainQueue(run, ev)) endTurnIfAlive(run, ev); }
    pvpCheckEnd(run, ev);
    return ev;
  }
  run.turn++;
  for (const m of [playerMon(run), enemyMon(run)]) { const b = bt(m); b.acted = false; b.hitN = 0; b.dmgIn = 0; }
  // 교체가 먼저 (둘 다면 0쪽부터), 묶여 있으면 그 턴은 쉬어요
  const ids = [null, null];
  for (const s of [0, 1]) {
    const a = acts[s];
    if (a.kind === 'switch') {
      if (!canSwitch(run, s)) msg(ev, TL`${josa(formOf(sideMon(run, s)).name, '은', '는')} 묶여 있어서 교체할 수 없다!`);
      else pvpSwitch(run, s, a.i, ev, false);
    }
  }
  for (const s of [0, 1]) if (acts[s].kind === 'move') ids[s] = pvpMoveId(run, s, acts[s].i);
  for (const s of [0, 1]) { const b = bt(sideMon(run, s)); if (ids[s] && b.puppet && !forcedMove(run, s)) { const w = weakestMove(run, s); if (w) { ids[s] = w; b.ctrlNote = 1; } } }   // 조종 실
  const p = playerMon(run), e = enemyMon(run);
  if (ids[0]) bt(p).chose = ids[0];
  if (ids[1]) bt(e).chose = ids[1];
  const q0 = ids[0] ? [0, ids[0], p.uid] : null, q1 = ids[1] ? [1, ids[1], e.uid] : null;
  run.queue = q0 && q1 ? (pvpFirst(run, ids[0], ids[1]) ? [q0, q1] : [q1, q0]) : [q0 || q1].filter(Boolean);
  if (drainQueue(run, ev)) endTurnIfAlive(run, ev);
  pvpCheckEnd(run, ev);
  return ev;
}
// 한쪽 화면에 보낼 상태: s=1 이면 좌우를 바꿔서 (내 팀이 늘 party/0쪽)
function pvpView(run, s) {
  const o = JSON.parse(JSON.stringify({ party: run.party, enemy: run.enemy, active: run.active, ei: run.ei, stages: run.stages, field: run.field, warp: run.warp,
    fuse: run.fuse, turret: run.turret, turn: run.turn, over: run.over, winner: run.winner, need: pvpNeeds(run), btl: {} }));
  o.pvp = true; o.kind = 'pvp'; o.mode = 'pvp'; o.wave = run.wave; o.biome = run.biome; o.fx = null; o.perks = {}; o.bag = { cube: 0, gcube: 0, mcube: 0, map: 0 }; o.money = 0;
  // need: 지금 고를 차례인지 [나, 상대] · needSwitch: 내가 다음 동료를 골라야 하는지(쓰러짐·돌아오기 기술)
  const sw = [!!run.need[0] || run.needSwitch === 'pivot', !!run.need[1]];
  o.needSwitch = sw[0]; o.queue = null; o.pivot = null;
  if (!s) return o;
  // 1쪽 시점: 내 팀 = enemy, 상대 = party (상대 팀은 기절 → 지금 → 대기 순서로)
  const foe = o.party, act = o.active, order = [...foe.keys()].filter(i => foe[i].hp <= 0 && i !== act).concat([act], [...foe.keys()].filter(i => foe[i].hp > 0 && i !== act));
  const v = { ...o, party: o.enemy, active: o.ei, enemy: order.map(i => foe[i]), ei: order.indexOf(act), stages: [o.stages[1], o.stages[0]], fuse: [o.fuse[1], o.fuse[0]], turret: [o.turret[1], o.turret[0]],
    winner: o.winner < 0 ? -1 : 1 - o.winner, need: [o.need[1], o.need[0]] };
  v.needSwitch = sw[1];
  if (v.field && v.field.by != null) v.field.by = 1 - v.field.by;
  return v;
}
// 이벤트를 한쪽 시점으로: s=1 이면 side 를 뒤집고, 내보내기 글을 그 시점 말로
function pvpEvents(ev, s) {
  return ev.map(e => {
    const o = { ...e };
    if (s && typeof o.side === 'number') o.side = 1 - o.side;
    if (s && o.t === 'pvpEnd') o.winner = o.winner < 0 ? -1 : 1 - o.winner;
    if (o.t === 'send' && o.nm) o.text = o.side === 0 ? TL`가랏, ${o.nm}!` : TL`상대는 ${josa(o.nm, '을', '를')} 내보냈다!`;
    return o;
  });
}

// ---------- 판 저장 · 불러오기 ----------
// 층을 시작하기 직전에 저장해요. 불러오면 같은 난수 상태에서 그 층을 다시 시작해요.
const SAVE_VER = 2;
// 엔진 규칙 버전: 판 기록을 서버가 다시 돌려 볼 때 같은 규칙인지 확인해요. 전투·보상·층 규칙을 바꾸면 올려요
const ENGINE_VER = 'e23';
function packRun(run) {
  const o = JSON.parse(JSON.stringify(run));   // askLearn(새 기술 묻기: true·'good'·false)도 같이 저장해요 — 설정에서 바꾸면(setLearnMode) 판 값이라서
  for (const m of [...o.party, ...(o.enemy || [])]) { delete m.bt; delete m.bp; }   // 전투 중에만 쓰는 상태는 저장 안 해요
  o.rngState = run.rng.state(); o.saveV = SAVE_VER;
  return JSON.stringify(o);
}
function unpackRun(str) {
  let o;
  try { o = JSON.parse(str); } catch (e) { return null; }
  if (!o || (o.saveV !== SAVE_VER && o.saveV !== 1) || !Array.isArray(o.party) || !o.party.length) return null;
  if (!D.BIOMES[o.biome]) return null;
  if (o.die !== undefined && (!Array.isArray(o.die) || !o.die.length || o.die.some(k => typeof k !== 'string' || !D.DICE_FX[k]))) return null;   // 망가진 주사위면 이 저장은 못 써요 (화면이 한 층 전 저장으로)
  if (o.die === undefined) o.die = Object.keys(D.DICE_FX).filter(k => D.DICE_FX[k].kind !== 'field').slice(0, 6);   // 주사위가 생기기 전 저장
  // 지운 캐릭터는 파티·잡은 줄·적에서 빼요. 파티가 다 지워졌으면 이어할 수 없어요
  const cur = o.party[o.active];
  o.party = o.party.filter(m => D.FORMS[m.formId]);
  if (!o.party.length) return null;
  o.active = Math.max(0, o.party.indexOf(cur));
  if (!(o.party[o.active].hp > 0)) { const a = o.party.findIndex(m => m.hp > 0); if (a >= 0) o.active = a; }
  if (o.enemy) o.enemy = o.enemy.filter(m => D.FORMS[m.formId]);
  if (o.caughtQ) o.caughtQ = o.caughtQ.filter(m => m && D.FORMS[m.formId]);
  if (o.pendingCatch && !D.FORMS[o.pendingCatch.formId]) o.pendingCatch = null;
  if (o.caughtLines) o.caughtLines = o.caughtLines.filter(id => D.LINES[id]);
  if (o.enemy && o.ei >= o.enemy.length) o.ei = 0;
  const mons = [...o.party, ...(o.enemy || [])];
  if (o.saveV === 1) for (const m of mons) m.moves = pickMoves(D.FORMS[m.formId], m.level, m.uid);   // 옛 기술 28개 → 새 기술로 (적도)
  for (const m of mons) {
    m.moves = (m.moves || []).filter(id => MV(id) && !MV(id).hidden); if (!m.moves.length) m.moves = ['tackle'];
    m.bt = {}; m.bp = {};
    if (m.book !== undefined) { if (Array.isArray(m.book)) m.book = m.book.filter(x => Number.isInteger(x) && x >= 0 && x < 1000).slice(0, 200); else delete m.book; }   // 숙박부
    // 기존 단일형이 중간 진화가 되어 최대 체력이 줄어든 저장도 안전하게 이어간다.
    if (m.hp > maxHp(m)) m.hp = maxHp(m);
  }
  for (const m of o.party) { if (!m.grow) m.grow = {}; delete m.scale; }
  for (const m of [...(o.caughtQ || []), o.pendingCatch]) if (m) delete m.scale;   // 층 배율은 적 전용 (예전엔 잡은 동료에게 남아 무한 모드가 끝없이 쉬워졌어요)
  for (const m of mons) m.shiny = shinyLv(m);   // 예전 저장의 true(색 이로치) → 2
  if (!Array.isArray(o.learnQ)) o.learnQ = [];
  if (!Array.isArray(o.awakeLines)) o.awakeLines = [];
  if (!Array.isArray(o.awake3Lines)) o.awake3Lines = [];
  if (o.party.length > BAL.party) {   // 예전(최대 7마리) 저장: 6마리로 — 기절한 동료부터, 그다음 레벨이 낮은 동료를 내보내요 (싸우는 동료는 남겨요)
    const act = o.party[o.active];
    const out = o.party.filter(m => m !== act).sort((a, b) => (a.hp > 0) - (b.hp > 0) || a.level - b.level).slice(0, o.party.length - BAL.party);
    o.party = o.party.filter(m => !out.includes(m)); o.active = Math.max(0, o.party.indexOf(act));
  }
  if (!o.awakeRule) {   // 각성의 열쇠가 있던 때의 저장: 강화석으로 해방한 캐릭터가 아니면 두 번째 패시브를 꺼요
    for (const m of o.party) if (m.awake && !o.awakeLines.includes(lineOf(m))) m.awake = false;
    o.awakeRule = 1;
  }
  if (!o.caughtQ) o.caughtQ = []; if (!o.group) o.group = 0; if (o.chest === undefined) o.chest = null; if (o.wagon === undefined) o.wagon = null;
  // 없어진 보상(리롤권·적금 통장·황금 금고·진화석·비전서)을 지운 예전 저장
  if (o.perks) for (const k of Object.keys(o.perks)) if (!D.ITEMS[k]) delete o.perks[k];
  if (o.wagon && o.wagon.stock) o.wagon.stock = o.wagon.stock.filter(id => D.ITEMS[id]);
  if (Array.isArray(o.offer)) o.offer = o.offer.filter(id => D.ITEMS[id]);   // 고르던 보상 목록에 없어진 보상(각성의 열쇠 등)
  if (o.mimic && !D.ITEMS[o.mimic]) o.mimic = null;
  for (const m of o.party) for (const k of Object.keys(m.held || {})) if (!D.ITEMS[k]) delete m.held[k];
  // 예전 저장(형식 1)에는 새 전투 상태가 없어요
  if (!o.stages) o.stages = [{}, {}];
  if (o.field === undefined) o.field = null; if (!o.warp) o.warp = 0;
  if (!o.fuse) o.fuse = [null, null]; if (!o.turret) o.turret = [null, null]; if (!o.btl) o.btl = {};
  if (o.pivot === undefined) o.pivot = null; if (o.queue === undefined) o.queue = null;
  if (!Array.isArray(o.rec) || !o.recStart) { o.rec = null; o.recStart = null; }   // 기록이 생기기 전 저장: 기록 없이 이어가요
  o.rng = mulberry32(o.rngState); delete o.rngState; delete o.saveV;
  // 기술 물어보기(askLearn)는 저장에 있는 그대로. 예전 저장(없음)만 시작 정보에서 — 잃으면 층 행동을 다시 돌릴 때(이어하기·기록 대조) 물어본 기술 대신 저절로 배우거나 잊어서 판이 달라져요
  if (o.askLearn === undefined) o.askLearn = (o.recStart && o.recStart.opts && o.recStart.opts.askLearn) || false;
  if (![true, false, 'good'].includes(o.askLearn)) o.askLearn = 'good';
  UID = Math.max(UID, ...mons.map(m => m.uid || 0)) + 1;
  if (o.uidNext == null) o.uidNext = Math.max(0, ...mons.map(m => m.uid || 0)) + 1;
  return o;
}

const ENGINE = { BAL, packRun, unpackRun, mulberry32, newMon, maxHp, stat, formOf, learnset, pickMoves, nextForm, newRun, startWave, act, addCaught,
  genRewards, applyItem: takeOffer, shopPrice, rewardCount, tierOdds, effMult, rollDie, buildDie, curBiome, biomeOptions, pickBiome, isTransition, waveKind, alive, enemyMon, playerMon, checkEvolutions, typeMult: D.typeMult,
  movesOf, moveBlock, usableList, forcedMove, canSwitch, aiChoice, botAction, chooseLearn, setControl, gradeOK, typesOf, speedOf, effectsOf, estDamage, learnMove, recallMoves, moveKind, harmOf, josa, ro,
  nextCatch, noteWhy, noteCompat, noteCands, pickNote, learnTypes, rewardDone, scoutPick, P1, P2, lineOf, onEnter, calcDamage, addStages, addVol, inflict, mapGim, slowFirst, legendsHere, allLegendReward, shinyRate, ballBlock, tideHigh, heal, hurt, moveValue, estPow, tired, setLearnMode, whenOk, wagonPrice, wagonLeft, wagonCap, wagonBuy, wagonStock, itemAvailable, openChest, stoneYield, CHEST_NAMES,
  chooseBiome, reroll, buy, setLead, replayRun, runDiff, REC_FNS, startGifts, shinyOf, shinyLv, luckOf, actBad, replayOn,
  pvpTeam, pvpCheckTeam, pvpNew, pvpNeeds, pvpValid, pvpAuto, pvpTurn, pvpView, pvpEvents, ENGINE_VER,
  playerMoveId, weakestMove, endOfTurn, P3 };   // 테스트용 (판을 바꾸는 행동은 REC_FNS 로만)
const REC_RAW = {};
for (const n of REC_FNS) { REC_RAW[n] = ENGINE[n]; ENGINE[n] = recorded(n, ENGINE[n]); }
if (typeof module !== 'undefined') module.exports = ENGINE;
