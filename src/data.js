// ===== 도트로그 데이터 =====
const TYPES = {
  fire:   { name: '불꽃',  color: '#e8603c', pal: ['#ffb36b', '#e8603c', '#a3341f'] },
  water:  { name: '물',    color: '#3d8fe0', pal: ['#8fd0ff', '#3d8fe0', '#245a9c'] },
  leaf:   { name: '풀',    color: '#4fae4a', pal: ['#a6e37a', '#4fae4a', '#2c6e33'] },
  elec:   { name: '전기',  color: '#e3b627', pal: ['#fff08a', '#e3b627', '#9a7414'] },
  sweet:  { name: '달콤',  color: '#e477b4', pal: ['#ffd0e6', '#e477b4', '#a3437a'] },
  shadow: { name: '그림자', color: '#7a5bc7', pal: ['#b9a3f0', '#7a5bc7', '#46307e'] },
  normal: { name: '노말',  color: '#9a9488', pal: ['#d8d2c4', '#9a9488', '#5f5a50'] },
};
// 공격 타입 → 효과가 굉장한 방어 타입 (각 타입 2개씩 유리, 2개씩 불리)
const STRONG = {
  fire: ['leaf', 'sweet'],     // 태우고 녹인다
  water: ['fire', 'elec'],     // 끄고 합선시킨다
  leaf: ['water', 'shadow'],   // 물을 빨아들이고 햇빛으로 그림자를 걷는다
  elec: ['leaf', 'shadow'],    // 태우고 밝힌다
  sweet: ['water', 'elec'],    // 물을 끈적하게, 기계를 고장낸다
  shadow: ['fire', 'sweet'],   // 불빛을 삼키고 단 걸 훔쳐먹는다
  normal: [],
};
function typeMult(atk, defTypes) {
  let m = 1;
  for (const d of defTypes) {
    if (STRONG[atk].includes(d)) m *= 1.5;
    else if (atk !== 'normal' && STRONG[d].includes(atk)) m *= 0.7;
  }
  return m;
}

// ===== 기술 =====
const MOVES = {
  tackle: { name: '몸통박치기', type: 'normal', pow: 40, acc: 100 },
  slam:   { name: '들이받기',   type: 'normal', pow: 75, acc: 90 },
  focus:  { name: '기합넣기',   type: 'normal', buff: 'atk', acc: 100 },
  guard:  { name: '웅크리기',   type: 'normal', buff: 'def', acc: 100 },
  fire1: { name: '불씨', type: 'fire', pow: 40, acc: 100 },   fire2: { name: '화염돌진', type: 'fire', pow: 70, acc: 95 },   fire3: { name: '대폭발불꽃', type: 'fire', pow: 105, acc: 85 },
  water1: { name: '물방울', type: 'water', pow: 40, acc: 100 }, water2: { name: '물대포', type: 'water', pow: 70, acc: 95 },  water3: { name: '해일', type: 'water', pow: 105, acc: 85 },
  leaf1: { name: '잎날리기', type: 'leaf', pow: 40, acc: 100 }, leaf2: { name: '덩굴채찍', type: 'leaf', pow: 70, acc: 95 },  leaf3: { name: '꽃폭풍', type: 'leaf', pow: 105, acc: 85 },
  elec1: { name: '찌릿', type: 'elec', pow: 40, acc: 100 },    elec2: { name: '방전', type: 'elec', pow: 70, acc: 95 },     elec3: { name: '과부하', type: 'elec', pow: 105, acc: 85 },
  sweet1: { name: '사탕던지기', type: 'sweet', pow: 40, acc: 100 }, sweet2: { name: '크림폭탄', type: 'sweet', pow: 70, acc: 95 }, sweet3: { name: '슈가러시', type: 'sweet', pow: 105, acc: 85 },
  shadow1: { name: '그림자손톱', type: 'shadow', pow: 40, acc: 100 }, shadow2: { name: '어둠찌르기', type: 'shadow', pow: 70, acc: 95 }, shadow3: { name: '심연', type: 'shadow', pow: 105, acc: 85 },
};

// ===== 캐릭터 50종 (진화 라인) =====
// [형태 이름들, 타입, 코스트, 역할, 진화레벨]
// 역할: bal 균형 / atk 공격형 / tank 탱커 / spd 스피드 / bulk 체력형
const ROLE_W = {
  bal: [1, 1, 1, 1], atk: [0.9, 1.35, 0.8, 1.05], tank: [1.2, 0.9, 1.4, 0.6],
  spd: [0.85, 1.1, 0.75, 1.45], bulk: [1.45, 1.05, 1.0, 0.65],
};
const LINES_RAW = [
  // --- 3단 진화 15종 ---
  [['삐삐컴', '안테컴', '서버타워'], ['elec'], 3, 'bal', [16, 32], 'pc'],
  [['불씨톨', '불꽃전사', '화염기사왕'], ['fire'], 3, 'atk', [16, 34]],
  [['토스트링', '투덜토스트', '버터성기사'], ['sweet'], 3, 'tank', [16, 33]],
  [['레몬알', '시큼유자', '유자백작'], ['leaf', 'sweet'], 2, 'spd', [15, 31]],
  [['콘아이스', '녹는마법사', '빙수대마법사'], ['sweet', 'water'], 3, 'atk', [17, 34]],
  [['물방울톡', '주전자군', '보일러장군'], ['water'], 3, 'bulk', [16, 32]],
  [['새싹콩', '콩나물전사', '거목콩왕'], ['leaf'], 3, 'tank', [16, 32]],
  [['그림자솜', '어둠커튼', '밤장막'], ['shadow'], 3, 'spd', [17, 33]],
  [['건전지꼬', '배터리맨', '발전소거인'], ['elec'], 2, 'bulk', [15, 30]],
  [['젤리방울', '젤리기사', '젤리킹'], ['sweet'], 2, 'bulk', [14, 30]],
  [['성냥개비', '횃불이', '등대불꽃'], ['fire'], 1, 'spd', [13, 28]],
  [['빗방울', '우산요정', '폭풍우산'], ['water', 'shadow'], 2, 'bal', [15, 31]],
  [['이끼돌', '돌정원', '분재노인'], ['leaf'], 1, 'tank', [14, 29]],
  [['양초꼬마', '촛대유령', '샹들리에귀'], ['fire', 'shadow'], 3, 'atk', [18, 35]],
  [['수도꼭지', '호스뱀', '소방대장'], ['water'], 1, 'atk', [13, 28]],
  // --- 2단 진화 20종 ---
  [['전구삐', '네온사인'], ['elec'], 2, 'spd', [20]],
  [['만두말랑', '찐빵장군'], ['sweet', 'fire'], 2, 'bulk', [21]],
  [['해초실', '미역도사'], ['water', 'leaf'], 1, 'bal', [18]],
  [['박쥐우산', '망토박쥐'], ['shadow'], 2, 'spd', [20]],
  [['고추꼬', '불닭무사'], ['fire', 'leaf'], 2, 'atk', [20]],
  [['선풍기돌', '태풍팬'], ['elec'], 1, 'spd', [18]],
  [['마카롱', '케이크성'], ['sweet'], 2, 'tank', [22]],
  [['거미줄', '밤거미'], ['shadow', 'leaf'], 2, 'atk', [20]],
  [['물풍선', '물대포통'], ['water'], 1, 'bulk', [18]],
  [['리모컨', '게임기사'], ['elec', 'shadow'], 3, 'atk', [24]],
  [['도토리', '다람참나무'], ['leaf'], 1, 'bal', [18]],
  [['숯덩이', '화로곰'], ['fire'], 2, 'tank', [21]],
  [['솜사탕', '구름사탕'], ['sweet', 'elec'], 2, 'spd', [21]],
  [['해파리등', '심해등불'], ['water', 'elec'], 3, 'bal', [24]],
  [['버섯꼬', '독버섯마녀'], ['leaf', 'shadow'], 2, 'atk', [21]],
  [['시계똑', '괘종시계'], ['shadow', 'elec'], 3, 'tank', [24]],
  [['팝콘톡', '팝콘폭군'], ['fire', 'sweet'], 2, 'atk', [21]],
  [['얼음컵', '빙하잔'], ['water'], 1, 'tank', [18]],
  [['꽃화분', '정원여왕'], ['leaf', 'sweet'], 2, 'bal', [21]],
  [['확성기', '스피커왕'], ['elec'], 1, 'atk', [18]],
  // --- 단일형 12종 ---
  [['고장난로봇'], ['elec'], 4, 'tank'],
  [['화산돌'], ['fire'], 4, 'bulk'],
  [['심해문어'], ['water', 'shadow'], 5, 'atk'],
  [['선인장권투'], ['leaf'], 4, 'atk'],
  [['도넛링'], ['sweet'], 4, 'spd'],
  [['거울귀신'], ['shadow'], 5, 'spd'],
  [['번개구름'], ['elec', 'water'], 5, 'spd'],
  [['용암게'], ['fire', 'water'], 4, 'tank'],
  [['수박기사'], ['leaf', 'water'], 5, 'bulk'],
  [['초콜릿골렘'], ['sweet', 'shadow'], 5, 'tank'],
  [['허수아비'], ['leaf', 'shadow'], 4, 'bal'],
  [['증기기관차'], ['fire', 'elec'], 5, 'atk'],
  // --- 전설 3종 ---
  [['태양토스터'], ['fire', 'sweet'], 8, 'atk'],
  [['심연서버'], ['elec', 'shadow'], 8, 'bal'],
  [['세계수'], ['leaf', 'water'], 8, 'bulk'],
  // --- 직접 그린 도트 캐릭터 (art/characters/*.png, 96×96) — 지금은 단일형, 진화 그림이 생기면 단계 추가 ---
  [['불꽃용사'], ['fire'], 4, 'atk', [], 'img:flame_knight'],
  [['양말도적'], ['shadow'], 3, 'spd', [], 'img:sock_rogue'],
  [['유자공작'], ['leaf', 'sweet'], 4, 'bal', [], 'img:yuzu_duke'],
  [['망토 뱀파이어'], ['shadow'], 5, 'atk', [], 'img:vampire'],
  [['초보 모험가'], ['leaf'], 2, 'bal', [], 'img:novice_adventurer'],
];
// 직접 그린 도트 캐릭터 라인 번호
const ART_LINES = [50, 51, 52, 53, 54];
// ===== 상태이상 =====
const STATUS = {
  psn: { name: '독', color: '#9b59d6' }, brn: { name: '화상', color: '#e8603c' },
  par: { name: '마비', color: '#c9a21a' }, slp: { name: '잠듦', color: '#7a7f8c' },
};
// 속성 기술이 거는 상태이상 (1단 10%, 2단 15%, 3단 20%) — 물은 없음
const STATUS_BY_TYPE = { fire: 'brn', elec: 'par', sweet: 'par', leaf: 'slp', shadow: 'psn' };
const FINAL_BOSS = { name: '블루스크린', types: ['elec', 'shadow'], role: 'bal', bst: 640 };

function stageBST(kind, cost, stage) {
  if (kind === 'L') return 580;
  if (kind === '1') return 400 + 20 * cost;
  if (kind === '2') return stage === 0 ? 280 + 15 * cost : 420 + 20 * cost;
  return [250 + 10 * cost, 360 + 10 * cost, 455 + 15 * cost][stage];
}
function makeStats(bst, role) {
  const w = ROLE_W[role], s = w.reduce((a, b) => a + b, 0);
  const [hp, atk, def, spd] = w.map(x => Math.round(bst * x / s));
  return { hp, atk, def, spd };
}

const LINES = LINES_RAW.map((r, i) => {
  const [names, types, cost, role, evo = [], art] = r;
  const kind = cost === 8 ? 'L' : names.length === 1 ? '1' : String(names.length);
  return {
    id: i, kind, types, cost, role, evo, art: art && !art.startsWith('img:') ? art : null,
    forms: names.map((name, st) => ({
      id: `${i}-${st}`, line: i, stage: st, name, types,
      base: makeStats(stageBST(kind, cost, st), role),
      art: art && !art.startsWith('img:') ? `${art}${st + 1}` : null,
      img: art && art.startsWith('img:') ? art.slice(4) : null,
    })),
  };
});
const FORMS = {};
for (const L of LINES) for (const f of L.forms) FORMS[f.id] = f;
FORMS['boss'] = { id: 'boss', line: -1, stage: 2, name: FINAL_BOSS.name, types: FINAL_BOSS.types,
  base: makeStats(FINAL_BOSS.bst, FINAL_BOSS.role), art: null };

// 처음부터 해금된 스타터 (라인 번호)
const START_UNLOCKED = [0, 1, 2, 5, 6, 7, 19, 23, 29];

// ===== 바이옴 8개 (10웨이브마다 이동) =====
// next: [도착 바이옴, 등장 확률] — 1 = 항상 길이 열림, 0.5 = 반반, 0.15~0.2 = 잘 안 열리는 희귀 길
// pool: 등장 캐릭터(라인 번호) — c 흔함 / u 가끔 / r 드묾 / s 아주 드묾(전설, 21웨이브부터)
const BIOMES = [
  { name: '햇살초원', art: 'meadow', types: ['leaf', 'water', 'sweet'], sky: ['#9fd9f2', '#d6f1e0'], ground: '#7cc46a', ground2: '#5aa04e',
    pos: [50, 120], next: [[1, 1], [3, 0.5], [6, 0.15]], pool: { c: [6, 25, 5, 23, 33, 54], u: [3, 12, 17, 1], r: [38, 43, 45], s: [49] } },
  { name: '부엌마을', art: 'kitchen', types: ['sweet', 'fire'], sky: ['#f7c9a0', '#fbe6c8'], ground: '#c98f5f', ground2: '#a8714a',
    pos: [150, 35], next: [[2, 1], [5, 0.5], [6, 0.15]], pool: { c: [2, 9, 16, 31, 21], u: [10, 19, 14, 4, 52], r: [39, 42], s: [47] } },
  { name: '고물상', art: 'junk', types: ['elec', 'fire'], sky: ['#a9b4c2', '#d9d2c0'], ground: '#8d8574', ground2: '#6d6656',
    pos: [150, 120], next: [[4, 1], [5, 0.5], [7, 0.15]], pool: { c: [8, 20, 15, 34], u: [0, 24, 26, 10, 51], r: [35, 46], s: [] } },
  { name: '깊은 물가', art: 'sea', types: ['water', 'shadow'], sky: ['#3f6f9e', '#8ec3d6'], ground: '#d9c79a', ground2: '#b8a57d',
    pos: [50, 205], next: [[4, 1], [0, 0.5], [7, 0.2, -40]], pool: { c: [5, 23, 17, 32, 11], u: [28, 14, 4], r: [37, 41, 43], s: [] } },
  { name: '그림자숲', art: 'forest', types: ['shadow', 'leaf'], sky: ['#1e1a33', '#44507a'], ground: '#3e5a3e', ground2: '#2b4030',
    pos: [150, 205], next: [[3, 1], [2, 0.5], [7, 0.15]], pool: { c: [7, 18, 22, 29], u: [13, 12, 25, 11, 51], r: [40, 45, 53], s: [49] } },
  { name: '용암계곡', art: 'lava', types: ['fire', 'elec'], sky: ['#2a0f18', '#b8402a'], ground: '#5a2f26', ground2: '#3d1f1a',
    pos: [250, 35], next: [[2, 1], [1, 0.5], [6, 0.2]], pool: { c: [10, 26, 1, 19], u: [31, 8, 42, 50], r: [36, 46], s: [47] } },
  { name: '사탕공장', art: 'candy', rare: true, types: ['sweet', 'elec'], sky: ['#f7b8d6', '#fff0f6'], ground: '#e7a3c3', ground2: '#c77fa5',
    pos: [50, 35], next: [[1, 1], [0, 0.5]], pool: { c: [27, 21, 9, 3], u: [4, 33, 39, 2], r: [44, 52], s: [47] } },
  { name: '한밤의 서버룸', art: 'server', rare: true, types: ['shadow', 'elec'], sky: ['#1d1a36', '#3d3570'], ground: '#3a3f5c', ground2: '#2a2e45',
    pos: [250, 160], next: [[4, 1], [2, 0.5]], pool: { c: [24, 30, 15, 18], u: [0, 28, 13], r: [35, 40, 53], s: [48] } },
];
const TRAINERS = ['요리사 민지', '고물장수 철수', '등산가 보람', '낚시꾼 태오', '해커 유나', '마법학도 하린', '경비원 동석', '제빵사 수아'];

// ===== 아이템 =====
// tier: 0 일반, 1 에픽, 2 레전더리 / target: 파티원 하나를 골라야 하는지
// held: 지닌 도구 최대 중첩 / party: 파티 전체 효과 최대 중첩 / mine: 제안으로 추가한 아이템
const ITEMS = {
  // ----- 일반 -----
  potion:   { name: '상처약',        tier: 0, target: true,  desc: '한 명 체력 30% 회복' },
  gpotion:  { name: '좋은상처약',     tier: 0, target: true,  desc: '한 명 체력 60% 회복' },
  candy:    { name: '성장 젤리',      tier: 0, target: true,  desc: '레벨 +1' },
  cube5:    { name: '일반볼 ×5',     tier: 0, target: false, desc: '야생 몬스터를 잡는다 (포획률 1배)' },
  rest:     { name: '낮잠',          tier: 0, target: false, desc: '파티 전원 체력 25% 회복' },
  pouch:    { name: '돈주머니',       tier: 0, target: false, desc: '돈을 조금 얻는다' },
  ring:     { name: '공격반지',       tier: 0, target: true, held: 5, desc: '지닌 도구: 공격 +10% (최대 5중첩)' },
  cloak:    { name: '방어망토',       tier: 0, target: true, held: 5, desc: '지닌 도구: 방어 +10% (최대 5중첩)' },
  feather:  { name: '신속깃털',       tier: 0, target: true, held: 5, desc: '지닌 도구: 속도 +10% (최대 5중첩)' },
  coin:     { name: '황금동전',       tier: 0, target: true, held: 3, desc: '지닌 도구: 승리 돈 +25% (최대 3중첩)' },
  glasses:  { name: '급소 안경',      tier: 0, target: true, held: 3, mine: 1, desc: '지닌 도구: 급소 확률 +8% (최대 3중첩)' },
  piggy1:   { name: '동전 저금통',    tier: 0, target: false, party: 1, desc: '이자: 전투가 끝날 때마다 가진 돈의 5% (한 판에 1번만 등장)' },
  salve:    { name: '만능 연고',      tier: 0, target: true,  desc: '한 명의 상태이상(독·화상·마비·잠듦)을 고친다' },
  firstaid: { name: '구급 상자',      tier: 0, target: false, desc: '파티 전원의 상태이상을 고친다' },
  freeroll: { name: '무료 리롤권',    tier: 0, target: false, mine: 1, desc: '보상 리롤 1번 공짜 (모아둘 수 있음)' },
  ticket1:  { name: '뽑기 1회권',     tier: 0, target: false, desc: '타이틀의 뽑기에서 1번 뽑는다 (바로 보관함에 저장)' },
  // ----- 에픽 -----
  tstone:   { name: '속성 강화석',    tier: 1, target: true,  group: 1, desc: '지닌 도구: 해당 속성 기술 피해 1.5배' },
  revive:   { name: '기상 알람',      tier: 1, target: true,  desc: '기절한 동료를 체력 50%로 깨운다' },
  spotion:  { name: '고급상처약',     tier: 1, target: true,  desc: '한 명 체력 100% 회복' },
  fullheal: { name: '풀회복약',       tier: 1, target: false, desc: '파티 전원 체력 100% 회복 (기절한 동료 제외)' },
  nugget:   { name: '금구슬',         tier: 1, target: false, desc: '돈을 많이 얻는다' },
  stealth:  { name: '은신망토',       tier: 1, target: true, held: 5, desc: '지닌 도구: 상대 기술을 10% 확률로 회피 (최대 5중첩)' },
  sneaker:  { name: '날쌘 운동화',    tier: 1, target: true, held: 5, desc: '지닌 도구: 선제공격 확률 +20% (최대 5중첩)' },
  gcube3:   { name: '에픽볼 ×3',     tier: 1, target: false, desc: '포획률 2배' },
  candybag: { name: '성장 젤리 봉지',  tier: 1, target: true,  desc: '레벨 +3' },
  stone:    { name: '진화석',         tier: 1, target: true,  desc: '즉시 다음 단계로 진화' },
  book:     { name: '비전서',         tier: 1, target: true,  desc: '자기 타입 최강 기술을 배운다' },
  fang:     { name: '흡혈이빨',       tier: 1, target: true, held: 5, desc: '지닌 도구: 입힌 피해의 10%만큼 회복 (최대 5중첩, 중첩당 +10%)' },
  berry:    { name: '생명열매',       tier: 1, target: true, held: 2, desc: '지닌 도구: 체력 절반 이하에서 25% 회복, 전투당 1회' },
  map:      { name: '지도',           tier: 1, target: false, desc: '다음 지역으로 갈 때 갈 곳을 직접 고른다' },
  thorn:    { name: '가시 조끼',      tier: 1, target: true, held: 3, mine: 1, desc: '지닌 도구: 받은 피해의 15%를 때린 상대에게 되돌림 (최대 3중첩)' },
  echo:     { name: '메아리 장갑',    tier: 1, target: true, held: 2, mine: 1, desc: '지닌 도구: 공격 후 25% 확률로 절반 위력 추가타 (최대 2중첩)' },
  piggy2:   { name: '적금 통장',      tier: 1, target: false, party: 1, desc: '이자: 전투가 끝날 때마다 가진 돈의 10% (한 판에 1번만 등장)' },
  clover:   { name: '행운의 네잎클로버', tier: 1, target: false, party: 5, desc: '보상에서 레전더리가 나올 확률 +0.2%p (최대 5중첩)' },
  coupon:   { name: '할인 쿠폰',      tier: 1, target: false, party: 2, mine: 1, desc: '파티 효과: 상점·리롤 가격 20% 할인 (최대 2중첩)' },
  ticket5:  { name: '뽑기 5회권',     tier: 1, target: false, desc: '타이틀의 뽑기에서 5번 뽑는다 (바로 보관함에 저장)' },
  // ----- 레전더리 -----
  mcube:    { name: '레전더리볼',      tier: 2, target: false, desc: '99% 확률로 잡는다 (보스 제외)' },
  lunch:    { name: '따뜻한 도시락',   tier: 2, target: false, party: 3, desc: '파티 효과: 전투가 끝날 때마다 전원 체력 10% 회복 (최대 3중첩)' },
  transcend:{ name: '초월자',         tier: 2, target: true, held: 1, desc: '지닌 도구: 어떤 공격을 맞아도 체력 1로 버팀, 전투당 1번' },
  expboost: { name: '경험치 부스터',   tier: 2, target: false, party: 10, desc: '파티 효과: 전투 경험치 +10% (최대 10중첩)' },
  legend:   { name: '전설의 왕관',     tier: 2, target: true, held: 1, desc: '지닌 도구: 모든 능력 +20%' },
  piggy3:   { name: '황금 금고',      tier: 2, target: false, party: 1, desc: '이자: 전투가 끝날 때마다 가진 돈의 15% (한 판에 1번만 등장)' },
  basket:   { name: '보상 바구니',     tier: 2, target: false, party: 3, mine: 1, desc: '파티 효과: 보상 선택지 +1 (최대 3중첩, 최대 6개)' },
  ticket10: { name: '뽑기 10회권',    tier: 2, target: false, desc: '타이틀의 뽑기에서 10번 뽑는다 (바로 보관함에 저장)' },
};
// 속성 강화석 6종 (보상 후보에는 '속성 강화석' 1칸으로 나오고 속성은 무작위)
for (const t of ['fire', 'water', 'leaf', 'elec', 'sweet', 'shadow']) ITEMS['ts_' + t] = { name: `속성 강화석(${TYPES[t].name})`, tier: 1, target: true, held: 1, noPool: true, type: t, desc: `지닌 도구: ${TYPES[t].name} 기술 피해 1.5배` };
const TIER_NAMES = ['일반', '에픽', '레전더리'];
// 보상 등급 확률 (%)
const TIER_ODDS = [91.7, 8, 0.3];
const TIER_COLORS = ['#8a8f99', '#9b59d6', '#e8a91c'];
// 뽑기 캐릭터 등급: 코스트 1~2 일반, 3~5 에픽, 8 레전더리 (확률은 임시)
const GACHA_ODDS = [75, 22, 3];
const lineGrade = L => L.cost >= 8 ? 2 : L.cost >= 3 ? 1 : 0;

// ===== 16면 주사위 (층을 시작할 때 굴려서 그 층 동안 효과 적용) =====
// kind: good 좋음 / bad 나쁨 / field 양쪽 모두에 적용
const DICE_FX = {
  crit:   { name: '행운의 일격',   kind: 'good', desc: '내 급소 확률 +25%' },
  rage:   { name: '분노',          kind: 'good', desc: '내가 주는 피해 +30%' },
  wall:   { name: '철벽',          kind: 'good', desc: '내가 받는 피해 -30%' },
  swift:  { name: '질풍',          kind: 'good', desc: '내 동료가 항상 먼저 행동' },
  vamp:   { name: '흡혈의 밤',     kind: 'good', desc: '입힌 피해의 25%만큼 체력 회복' },
  combo:  { name: '연속 공격',     kind: 'good', desc: '공격한 뒤 30% 확률로 한 번 더' },
  spring: { name: '회복의 샘',     kind: 'good', desc: '턴이 끝날 때마다 체력 6% 회복' },
  fresh:  { name: '상쾌한 출발',   kind: 'good', desc: '시작할 때 파티 전원 체력 30% 회복 + 상태이상 회복' },
  immune: { name: '면역',          kind: 'good', desc: '이번 층 내 동료는 상태이상에 걸리지 않음' },
  weak:   { name: '적 약화',       kind: 'good', desc: '적 레벨 -3' },
  gold:   { name: '황금비',        kind: 'good', desc: '이번 층 승리 돈 ×2' },
  xp:     { name: '경험치 폭풍',   kind: 'good', desc: '이번 층 경험치 ×2' },
  catch:  { name: '포획의 날',     kind: 'good', desc: '볼 포획 확률 ×2' },
  bonus:  { name: '보너스 보상',   kind: 'good', desc: '이번 층 보상 칸 +1' },
  lucky:  { name: '행운 상자',     kind: 'good', desc: '이번 층 보상의 에픽·레전더리 확률 ×3' },
  reroll: { name: '공짜 리롤',     kind: 'good', desc: '이번 층 보상 리롤 1번 공짜' },
  strong: { name: '거센 적',       kind: 'bad', desc: '적 레벨 +3' },
  slow:   { name: '둔한 발',       kind: 'bad', desc: '적이 항상 먼저 행동' },
  dark:   { name: '깜깜한 밤',     kind: 'bad', desc: '내 기술 명중률 -20' },
  poor:   { name: '빈털터리',      kind: 'bad', desc: '이번 층 승리 돈 0원' },
  noball: { name: '볼 금지',       kind: 'bad', desc: '이번 층은 볼을 던질 수 없음' },
  regen:  { name: '적 재생',       kind: 'bad', desc: '적이 턴마다 체력 6% 회복' },
  cursed: { name: '저주받은 출발', kind: 'bad', desc: '선두 동료가 독에 걸린 채 시작' },
  stingy: { name: '초라한 보상',   kind: 'bad', desc: '이번 층 보상 칸 -1' },
  glass:  { name: '유리 대포',     kind: 'field', desc: '양쪽 모두 주는 피해 +50%' },
  reverse:{ name: '거꾸로 상성',   kind: 'field', desc: '양쪽 모두 유리·불리 상성이 뒤바뀜' },
};
for (const t of ['fire', 'water', 'leaf', 'elec', 'sweet', 'shadow'])
  DICE_FX['f_' + t] = { name: `${TYPES[t].name} 축제`, kind: 'field', type: t, desc: `양쪽 모두 ${TYPES[t].name} 기술 위력 ×1.5` };
const DICE_MIX = { good: 8, bad: 4, field: 4 };   // 판마다 주사위 16면 구성 (32종 중에서 뽑음)
const DICE_KIND = { good: { name: '좋음', color: '#2c8a4e' }, bad: { name: '나쁨', color: '#c0392b' }, field: { name: '필드', color: '#1f8a99' } };

if (typeof module !== 'undefined') module.exports = { ART_LINES, DICE_FX, DICE_MIX, DICE_KIND, STATUS, STATUS_BY_TYPE, TYPES, STRONG, typeMult, MOVES, LINES, FORMS, START_UNLOCKED, BIOMES, TRAINERS, ITEMS, TIER_NAMES, TIER_COLORS, TIER_ODDS, GACHA_ODDS, lineGrade };
