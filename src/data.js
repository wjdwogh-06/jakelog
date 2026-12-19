// ===== 도트로그 데이터 =====
if (typeof TL === 'undefined' && typeof require !== 'undefined') require('./i18n.js');   // node(서버·테스트): 한국어 그대로
const TYPES = {
  fire:   { name: '불꽃',  color: '#e8603c', pal: ['#ffb36b', '#e8603c', '#a3341f'] },
  water:  { name: '물',    color: '#3d8fe0', pal: ['#8fd0ff', '#3d8fe0', '#245a9c'] },
  leaf:   { name: '식물',  color: '#4fae4a', pal: ['#a6e37a', '#4fae4a', '#2c6e33'] },
  elec:   { name: '전기',  color: '#e3b627', pal: ['#fff08a', '#e3b627', '#9a7414'] },
  metal:  { name: '철',    color: '#7d8796', pal: ['#d7dde6', '#8b95a5', '#4f5866'] },
  ice:    { name: '얼음',  color: '#3fb6d3', pal: ['#e2f8ff', '#7fd6ea', '#3a8fb0'] },
  shadow: { name: '그림자', color: '#7a5bc7', pal: ['#b9a3f0', '#7a5bc7', '#46307e'] },
  normal: { name: '노말',  color: '#9a9488', pal: ['#d8d2c4', '#9a9488', '#5f5a50'] },
};
// 공격에 쓰는 속성 7개 (노말 제외)
const ATK_TYPES = ['fire', 'water', 'leaf', 'elec', 'metal', 'ice', 'shadow'];
// 공격 타입 → 효과가 굉장한 방어 타입 (각 타입 2개씩 유리, 2개씩 불리 / 노말은 상성 없음)
const STRONG = {
  fire:   ['ice', 'leaf'],      // 얼음을 녹이고 식물을 태운다
  water:  ['fire', 'metal'],    // 불을 끄고 쇠를 녹슬게 한다
  leaf:   ['water', 'shadow'],  // 물을 빨아들이고, 마늘·나무 말뚝은 어둠의 것들이 싫어한다
  elec:   ['metal', 'water'],   // 쇠와 물을 타고 흐른다
  metal:  ['ice', 'shadow'],    // 얼음을 깨부수고, 은빛 쇠는 어둠의 것들이 싫어한다
  ice:    ['elec', 'leaf'],     // 추위에 배터리가 방전되고, 서리에 식물이 시든다
  shadow: ['elec', 'fire'],     // 정전을 일으키고 불빛을 삼킨다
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

// ===== 기술 (src/moves.js) =====
const MOVE_DATA = (typeof module !== 'undefined') ? require('./moves.js') : { MOVE_GRADES, GRADE_ORDER, EFFECTS, FIELDS, WARP, MOVES };

// ===== 캐릭터 (진화 라인) =====
// [형태 이름들, 타입, 코스트, 역할, 진화레벨]
// 역할: bal 균형 / atk 공격형 / tank 탱커 / spd 스피드 / bulk 체력형
const ROLE_W = {
  bal: [1, 1, 1, 1], atk: [0.9, 1.35, 0.8, 1.05], tank: [1.2, 0.9, 1.4, 0.6],
  spd: [0.85, 1.1, 0.75, 1.45], bulk: [1.45, 1.05, 1.0, 0.65],
};
const LINES_RAW = [
  // 기획자가 직접 정한 캐릭터만 (임의로 만든 임시 캐릭터는 모두 삭제)
  // [이름들, 속성, 코스트, 역할, 진화 레벨, 그림] — 진화형 그림은 'img:1단,2단,3단'처럼 쉼표로
  // 지운 캐릭터는 null로 자리만 남겨요(뒤 번호·저장·강화석이 밀리지 않게). LINES의 그 자리는 비어 있어요
  null,   // 0 삭제 (삐삐컴 계열) — 저장 번호를 지키려고 자리만 비워 둬요. 최종보스 그림(pc3)은 그대로
  [['불꽃용사'], ['fire', 'metal'], 4, 'atk', [], 'img:flame_knight'],
  [['양말도적'], ['normal'], 2, 'spd', [], 'img:sock_rogue'],
  [['유자공작'], ['leaf'], 3, 'bulk', [], 'img:yuzu_duke'],
  null,   // 4 삭제 (망토 뱀파이어)
  null,   // 5 삭제 (초보 모험가)
  null,   // 6 삭제 (토스트 성기사 — 그림 없던 임시 캐릭터)
  null,   // 7 삭제 (아이스크림 마법사 — 그림 없던 임시 캐릭터)
  null,   // 8 삭제 (요술사)
  null,   // 9 삭제 (양산 뱀파이어 계열)
  null,   // 10 삭제 (얼음 마법사)
  [['빨간망토'], ['normal'], 2, 'spd', [], 'img:red_hood'],
  [['아기 불씨', '불꽃공주', '불꽃여왕'], ['fire'], 5, 'atk', [16, 32], 'img:little_ember,ember,flame_queen', [1, 0, 2]],
  [['뭉치'], ['water', 'ice'], 2, 'bulk', [], 'img:puffin'],
  [['새싹 모험가'], ['leaf'], 3, 'bal', [], 'img:sprout'],
  [['초승달 광대'], ['shadow'], 4, 'atk', [], 'img:moon_jester'],
  [['늑대 할머니'], ['shadow', 'normal'], 3, 'atk', [], 'img:granny_wolf'],
  [['졸음 기사'], ['metal'], 4, 'tank', [], 'img:sleepy_knight'],
  [['새싹코 소년'], ['leaf', 'normal'], 2, 'tank', [], 'img:sprout_nose'],
  [['거위 국왕'], ['water', 'normal'], 4, 'bulk', [], 'img:goose_king'],
  [['견습 악마', '계약 악마'], ['shadow', 'fire'], 5, 'atk', [20], 'img:imp_clerk,contract_devil', [1, 0]],
  [['천재 연구원', '미치광이 박사'], ['elec'], 4, 'atk', [20], 'img:junior_scientist,mad_doctor', [1, 0]],
  [['꼬마 피에로', '비극의 피에로'], ['normal', 'shadow'], 3, 'bal', [20], 'img:little_pierrot,pierrot', [1, 0]],
  [['열쇠 도둑 까마귀'], ['shadow'], 2, 'spd', [], 'img:key_crow'],
  [['이끼 골렘', '둥지숲 골렘'], ['leaf', 'metal'], 4, 'tank', [20], 'img:moss_golem,grove_golem', [1, 0]],
  [['보석광 고블린', '루비 대왕'], ['shadow', 'normal'], 3, 'atk', [20], 'img:gem_goblin,ruby_king', [1, 0]],
  [['겁쟁이 설인', '설산 수호자'], ['ice'], 4, 'bulk', [20], 'img:yeti,snow_guardian'],
  [['피리 부는 사나이', '황금피리 악장'], ['normal', 'shadow'], 3, 'bal', [20], 'img:piper,grand_piper'],
  [['개구리 왕자', '개구리 국왕'], ['water', 'leaf'], 3, 'bulk', [20], 'img:frog_prince,frog_king'],
  [['장화 신은 아기 고양이', '장화 신은 고양이', '장화 신은 후작'], ['normal', 'metal'], 4, 'atk', [16, 32], 'img:boot_kitten,boots,cat_marquis'],
  [['꼬리 먹는 아기용', '꼬리 무는 비룡', '꼬리 무는 용왕'], ['fire', 'leaf'], 6, 'atk', [16, 32], 'img:hatchling,young_dragon,elder_dragon'],
  [['길 잃은 송아지', '길치 미노타우로스', '미궁의 군주'], ['normal', 'metal'], 5, 'atk', [16, 32], 'img:lost_calf,minotaur,labyrinth_lord'],
  [['알람 토끼', '지각쟁이 흰토끼', '시간지기 흰토끼'], ['normal', 'elec'], 4, 'spd', [16, 32], 'img:little_rabbit,rabbit,time_rabbit'],
  [['탑 속 소녀', '가출한 라푼젤', '모험왕 라푼젤'], ['leaf', 'normal'], 4, 'bal', [16, 32], 'img:tower_girl,braid_princess,braid_queen'],
  [['촛불 사신', '겁쟁이 저승사자', '영혼의 길잡이'], ['shadow', 'fire'], 5, 'atk', [16, 32], 'img:candle_imp,lantern_keeper,soul_guide'],
  [['견습 광부', '보석광 드워프', '금강석 군주'], ['metal', 'ice'], 4, 'tank', [16, 32], 'img:gem_apprentice,dwarf,diamond_lord'],
  [['단추 견습생', '골무 기사', '골무 기사단장'], ['metal', 'normal'], 3, 'tank', [16, 32], 'img:button_page,thimble_mouse,thimble_captain'],
  [['꼬마 메두사', '메두사', '고르곤 여왕'], ['shadow', 'leaf'], 5, 'atk', [16, 32], 'img:little_medusa,medusa,gorgon_queen'],
  [['심해어', '돛지느러미 건달', '심연의 등불아귀'], ['water', 'elec'], 4, 'atk', [16, 32], 'img:lantern_fish,lantern_fish_second,lantern_fish_final'],
  [['허수아비', '모자 뺏긴 허수아비', '가을걷이 파수꾼'], ['leaf', 'shadow'], 2, 'bal', [16, 32], 'img:scarecrow,scarecrow_second,scarecrow_final'],
  [['왕모자 꼬마 마녀', '빗자루 곡예사', '두 눈 뜬 모자 마녀'], ['shadow', 'fire'], 4, 'atk', [16, 32], 'img:brim_witch,brim_witch_second,brim_witch_final'],
  [['쌍둥이 트롤', '닭다리 쟁탈꾼', '쌍둥이 천하장사'], ['normal', 'leaf'], 4, 'bulk', [16, 32], 'img:troll,troll_second,troll_final'],
  [['아기 그리핀', '돌풍 날개 그리핀', '창공의 그리핀'], ['normal', 'ice'], 6, 'spd', [16, 32], 'img:griffin,griffin_second,griffin_final'],
  [['영혼 수집가', '혼을 가두는 자', '영혼의 장막'], ['shadow', 'leaf'], 5, 'bal', [16, 32], 'img:plague_doctor,plague_doctor_second,plague_doctor_final'],
  [['분수 가고일', '깨어난 가고일', '대성당의 폭포상'], ['metal', 'water'], 5, 'tank', [16, 32], 'img:gargoyle,gargoyle_second,gargoyle_final'],
  [['검은 사냥개', '사슬 끊은 사냥개', '핏빛 울음 사냥개'], ['shadow', 'fire'], 5, 'atk', [16, 32], 'img:hound,hound_second,hound_final'],
  [['감시자의 장갑', '심판의 손바닥'], ['shadow', 'normal'], 3, 'bal', [20], 'img:glove,glove_second'],
  [['털보 거미', '해골웃음 거미'], ['shadow', 'leaf'], 2, 'spd', [20], 'img:spider,spider_second'],
  [['코트 속 쥐 삼형제', '삼형제 재판장'], ['normal', 'shadow'], 2, 'bal', [20], 'img:rats,rats_second'],
  [['비구름 장수', '벼락 장수'], ['water', 'elec'], 3, 'spd', [20], 'img:rain,rain_second'],
  [['불시착한 별똥별', '운석 주먹'], ['fire', 'metal'], 5, 'atk', [20], 'img:meteor,meteor_second'],
  [['통곡의 밴시', '통곡의 합창단'], ['shadow', 'ice'], 4, 'atk', [20], 'img:banshee,banshee_second'],
  [['호박 남작', '덩굴수염 호박 공작'], ['leaf', 'fire'], 4, 'bulk', [20], 'img:pumpkin,pumpkin_second'],
  [['도망친 그림자', '그림자 재단사'], ['shadow'], 2, 'spd', [20], 'img:shadow,shadow_second'],
  [['난파선 선장', '유령함대 제독'], ['water', 'shadow'], 5, 'atk', [20], 'img:captain,captain_second'],
  [['심해 잠수부', '해저 보행 잠수정'], ['water', 'metal'], 4, 'tank', [20], 'img:diver,diver_second'],
  [['시계 삼킨 악어', '뻐꾸기시계 악어'], ['water', 'metal'], 4, 'bulk', [20], 'img:croc,croc_second'],
  [['물동이 견습생', '파도를 긷는 달인'], ['water'], 1, 'bal', [20], 'img:bucket,bucket_second'],
  [['흰가면 숲지기', '단풍숲의 고대신'], ['leaf', 'shadow'], 5, 'bulk', [20], 'img:warden,warden_second'],
  [['왕실 측량사', '왕실 천문관'], ['normal', 'elec'], 3, 'atk', [20], 'img:compass,compass_second'],
  [['꽃을 든 외눈거인', '꽃다발 든 거인'], ['normal', 'leaf'], 3, 'bulk', [20], 'img:cyclops,cyclops_second'],
  [['매듭수염 마법사', '수염 타는 현자'], ['normal', 'ice'], 4, 'atk', [20], 'img:knot_wizard,knot_wizard_second'],
  [['해골 음유시인', '갈비뼈 하프 명인'], ['shadow', 'normal'], 2, 'spd', [20], 'img:bone_bard,bone_bard_second'],
  [['모래 요정', '초승달의 잠꾸러기'], ['ice', 'shadow'], 3, 'bal', [20], 'img:sandman,sandman_second'],
  [['켄타우로스', '무도회 켄타우로스'], ['normal', 'leaf'], 4, 'spd', [20], 'img:centaur,centaur_second'],
  [['버섯 짐꾼', '걸어 다니는 여관'], ['leaf'], 2, 'bulk', [20], 'img:porter,porter_second'],
  [['호두까기 병정', '왕실 군악대장'], ['metal', 'normal'], 3, 'tank', [20], 'img:nutcracker,nutcracker_second'],
  [['투명 신사', '투명 백작'], ['normal', 'shadow'], 4, 'spd', [20], 'img:invisible,invisible_second'],
  [['맨드레이크'], ['leaf'], 2, 'atk', [], 'img:mandrake'],
  [['외눈 마도서'], ['shadow', 'elec'], 4, 'atk', [], 'img:book'],
  [['미믹'], ['metal', 'shadow'], 3, 'tank', [], 'img:mimic'],
  [['아기 재버워크', '재버워크', '폭군 재버워크'], ['shadow', 'fire'], 5, 'atk', [16, 32], 'img:jabberwock,jabberwock_second,jabberwock_final'],
  [['눈꽃 공주', '눈의 여왕', '빙좌의 여제'], ['ice'], 5, 'atk', [16, 32], 'img:snow_queen,snow_queen_second,snow_queen_final'],
  [['수습 대부', '요정 대부', '요정계 대부'], ['normal', 'elec'], 4, 'bulk', [16, 32], 'img:godfather,godfather_second,godfather_final'],
  [['늪불 길잡이', '등불 든 늪지기'], ['fire', 'leaf'], 3, 'spd', [20], 'img:wisp,wisp_second'],
  [['방울수염 고양이', '금방울 고양이'], ['normal', 'elec'], 3, 'spd', [20], 'img:whiskers,whiskers_second'],
  [['웃는 흑마 푸카', '악몽을 달리는 푸카'], ['shadow'], 5, 'spd', [20], 'img:puca,puca_second'],
  [['묘지 철문 괴물', '열린 묘지의 주인'], ['metal', 'shadow'], 4, 'tank', [20], 'img:fence,fence_second'],
  [['위장술사 카멜레온'], ['leaf', 'normal'], 3, 'bulk', [], 'img:chameleon'],
  [['흑요석 부리새'], ['metal', 'fire'], 4, 'atk', [], 'img:obsidian'],
  [['위대한 오즈'], ['elec', 'normal'], 5, 'atk', [], 'img:oz'],
  // 전설 81~88
  [['잠든 해를 진 거인'], ['fire'], 8, 'atk', [], 'img:sun_giant'],
  [['왕의 인형사'], ['shadow'], 8, 'spd', [], 'img:royal_puppeteer'],
  [['새벽을 낚는 노인'], ['water'], 8, 'bulk', [], 'img:dawn_angler'],
  [['최초의 이야기꾼'], ['normal'], 8, 'bal', [], 'img:first_storyteller'],
  [['극야를 두른 여인'], ['ice'], 8, 'atk', [], 'img:polar_night'],
  [['둥지를 품은 거목'], ['leaf'], 8, 'bulk', [], 'img:nest_keeper'],
  [['강철 나무꾼'], ['metal'], 8, 'tank', [], 'img:steel_woodsman'],
  [['하늘을 가른 왕'], ['elec'], 8, 'atk', [], 'img:sky_rift_king'],
  // 세 단계 진화 89~91
  [['리본 악마', '장난꾸러기 악마', '장난의 여왕'], ['shadow', 'elec'], 3, 'spd', [16, 32], 'img:ribbon_imp,imp_lady,prank_star'],
  [['꼬마흡혈귀', '뱀파이어 백작부인', '진홍의 여왕'], ['shadow'], 4, 'atk', [16, 32], 'img:cloak_vampire,vampire_countess,crimson_queen'],
  [['꼬마 종지기', '종을 울리는 성녀', '여명의 성녀'], ['water', 'normal'], 3, 'bulk', [16, 32], 'img:little_bell,bell_healer,dawn_saint'],
];
// 직접 그린 도트 캐릭터 라인 번호
const ART_LINES = LINES_RAW.flatMap((row, id) => row?.[5]?.startsWith('img:') ? [id] : []);
// ===== 상태이상 =====
// 큰 상태이상 (한 번에 하나). 설명은 moves.js의 EFFECTS
const STATUS = {};
for (const k of ['psn', 'brn', 'par', 'slp', 'rot', 'fbt']) STATUS[k] = { name: MOVE_DATA.EFFECTS[k].name, color: MOVE_DATA.EFFECTS[k].color };
const FINAL_BOSS = { name: '블루스크린', types: ['elec', 'shadow'], role: 'bal' };

// ===== 종족값 규칙 (AGENTS.md "종족값 규칙"과 같은 숫자 — 검사: node tests/stats.js) =====
// 기준은 코스트별 단일형(진화 없음) 합계. 진화할수록 최종이 높아요: 2단 진화 최종 +20, 3단 진화 최종 +40.
// 진화 전 단계는 최종 합계의 비율로 만들어요(3단: 58% → 80% → 100%, 2단: 62% → 100%).
// 그래서 단일형은 Lv1부터 세지만 고점이 가장 낮고, 3단 진화는 초반이 약한 대신 고점이 가장 높아요.
const BST_RULE = {
  stat: [15, 230], share: 0.45,                // 능력치 하나: 최소·최대, 합계에서 차지하는 최대 비율 (v0.30: 20~180·40% → 15~230·45%, 캐릭터 개성이 더 드러나게)
  final: { 1: 440, 2: 455, 3: 480, 4: 505, 5: 535, 6: 545, 7: 555 }, // 코스트별 단일형 합계(= 진화 계열 최종의 기준)
  evoBonus: { 1: 0, 2: 20, 3: 40 },            // 진화 단계 수에 따른 최종 합계 보너스
  ratio: { 1: [1], 2: [0.62, 1], 3: [0.58, 0.8, 1] }, // 단계별 합계 = 최종 × 비율 (5 단위로 반올림)
  legend: 600, boss: 640,                      // 전설(코스트 8)은 어떤 3단 최종(최대 595)보다 높게
  spread: 1,                                   // 캐릭터별 능력치 비율(LINE_W)을 얼마나 살릴지 (1 = 그대로, 1보다 작으면 고르게). 개성은 비율 그대로, 균형은 기술·패시브로
};
const r5 = x => Math.round(x / 5) * 5;
function stageBST(kind, cost, stage) {
  if (kind === 'L') return BST_RULE.legend;
  const top = BST_RULE.final[Math.min(7, Math.max(1, cost))] + BST_RULE.evoBonus[kind];
  return r5(top * BST_RULE.ratio[kind][stage]);
}
// 역할 비율대로 나누고, 규칙(최소·최대·40%)을 넘친 만큼 다른 능력치로 옮겨요. 합계는 정확히 bst.
function makeStats(bst, role) {   // role: 역할 이름 또는 비율 [체력, 공격, 방어, 속도]
  const w = (Array.isArray(role) ? role : ROLE_W[role]).map(x => 1 + (x - 1) * BST_RULE.spread), hi = Math.min(BST_RULE.stat[1], Math.floor(bst * BST_RULE.share)), lo = BST_RULE.stat[0];
  let v = w.map(x => bst * x / w.reduce((a, b) => a + b, 0));
  for (let k = 0; k < 8; k++) {
    let extra = 0;
    v = v.map(x => { if (x > hi) { extra += x - hi; return hi; } if (x < lo) { extra -= lo - x; return lo; } return x; });
    if (Math.abs(extra) < 1e-9) break;
    const free = v.map((x, i) => (extra > 0 ? x < hi : x > lo) ? w[i] : 0), fs = free.reduce((a, b) => a + b, 0);
    if (!fs) break;
    v = v.map((x, i) => x + extra * free[i] / fs);
  }
  const n = v.map(Math.floor);
  let left = bst - n.reduce((a, b) => a + b, 0);
  v.map((x, i) => [x - n[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0 && n[i] < hi) { n[i]++; left--; } });
  const [hp, atk, def, spd] = n;
  return { hp, atk, def, spd };
}

// 비어 있는 자리(지운 캐릭터)가 있는 배열이에요. 전부 훑을 때는 LINE_LIST를 쓰세요 (for…of LINES 금지)
// 캐릭터마다 기술로 배울 수 있는 속성 (1~3개, 자기 속성 포함). 노말 기술은 누구나 배우는 기본기라 따로 안 적어요.
// 레벨업으로 배우는 기술·기술 노트 모두 이 속성 안에서만 (자기 속성이 아닌 속성은 기본기 몇 개만 레벨업으로 배워요)
// 캐릭터별 기술표: [배우는 레벨, 기술]. 계열마다 직접 골랐어요(진화형끼리 같아요). 'sig_번호'는 그 계열만 배우는 고유 기술.
// 속성 최강기(업화·해일 같은 3단계 기술)는 공격형만, 빠른 캐릭터는 선공기를 넣었어요. 기술 노트는 LINE_LEARN 속성으로 따로 배워요.
const LINE_MOVES = {
  1: [[1, 'fire1'], [1, 'focus'], [6, 'metal_ram'], [16, 'fire2'], [16, 'sig_1'], [20, 'metal_blade'], [25, 'fire_dash'], [32, 'fire3'], [38, 'metal_execute'], [44, 'fire_rage'], [52, 'fire_blaze']],
  2: [[1, 'normal1'], [4, 'normal_bluff'], [8, 'sig_2'], [12, 'shadow1'], [16, 'normal_feint'], [20, 'normal_knock'], [26, 'normal_clap'], [30, 'shadow_backstab'], [36, 'shadow_steal'], [44, 'normal_sniff'], [52, 'normal_finisher']],
  3: [[1, 'leaf_sap'], [1, 'guard'], [7, 'water1'], [14, 'sig_3'], [16, 'leaf2'], [20, 'leaf_seed'], [24, 'water_ring'], [30, 'leaf_root'], [36, 'leaf_sun'], [42, 'leaf_cone'], [52, 'leaf_timber']],
  11: [[1, 'normal1'], [5, 'leaf1'], [10, 'sig_11'], [16, 'normal_sprint'], [20, 'slam'], [24, 'normal_bandage'], [30, 'normal_momentum'], [36, 'leaf_cone'], [42, 'leaf_bind'], [52, 'normal_finisher']],
  12: [[1, 'fire1'], [1, 'focus'], [7, 'fire_fist'], [16, 'fire_brand'], [20, 'fire2'], [22, 'sig_12'], [25, 'fire_dash'], [32, 'fire3'], [38, 'fire_ignite'], [44, 'fire_ground'], [52, 'fire_burnout']],
  13: [[1, 'water_ram'], [1, 'guard'], [6, 'ice1'], [16, 'normal_stock'], [16, 'sig_13'], [20, 'water_ring'], [24, 'ice_snowball'], [28, 'normal_swallow'], [32, 'normal_sleep'], [38, 'ice_armor'], [52, 'normal_spit']],
  14: [[1, 'leaf_ram'], [5, 'water1'], [12, 'sig_14'], [16, 'leaf2'], [20, 'normal_sprint'], [24, 'water_ride'], [30, 'leaf_vine'], [36, 'water_wash'], [42, 'leaf_rings'], [52, 'leaf_petals']],
  15: [[1, 'shadow1'], [1, 'normal_bluff'], [7, 'ice1'], [16, 'shadow_lure'], [16, 'sig_15'], [20, 'shadow_flurry'], [24, 'ice_arrow'], [30, 'shadow_backstab'], [36, 'normal_stored'], [42, 'shadow_steal'], [52, 'shadow_scythe']],
  16: [[1, 'shadow1'], [1, 'normal1'], [6, 'leaf1'], [16, 'shadow2'], [20, 'shadow_mark'], [22, 'sig_16'], [26, 'normal_feint'], [32, 'shadow3'], [38, 'shadow_drain'], [44, 'shadow_foul'], [52, 'shadow_howl']],
  17: [[1, 'metal_ram'], [1, 'normal_yawn'], [6, 'metal1'], [16, 'metal_plate'], [16, 'sig_17'], [20, 'metal2'], [26, 'normal_sleepwalk'], [30, 'normal_sleep'], [36, 'metal_shield'], [44, 'shadow_nightmare'], [52, 'metal_charge']],
  18: [[1, 'leaf1'], [1, 'focus'], [6, 'normal_bluff'], [10, 'sig_18'], [16, 'leaf_whistle'], [20, 'normal_torment'], [24, 'normal_psych'], [30, 'normal_stored'], [36, 'leaf_cone'], [42, 'normal_hush'], [52, 'leaf_timber']],
  19: [[1, 'tackle'], [1, 'water1'], [7, 'guard'], [14, 'sig_19'], [16, 'normal_cash'], [20, 'water_ring'], [24, 'normal_shout'], [30, 'normal_insure'], [36, 'water_rain'], [42, 'normal_sniff'], [52, 'water_jet']],
  20: [[1, 'shadow1'], [1, 'fire1'], [8, 'shadow_ram'], [16, 'shadow2'], [20, 'fire2'], [24, 'shadow_bloodgold'], [30, 'shadow_pact'], [32, 'sig_20'], [36, 'shadow3'], [42, 'shadow_grudge'], [52, 'shadow_scythe']],
  21: [[1, 'elec1'], [1, 'elec_ram'], [8, 'metal1'], [16, 'elec2'], [20, 'elec_store'], [24, 'elec_therapy'], [28, 'sig_21'], [30, 'elec3'], [36, 'elec_invert'], [42, 'metal_turret'], [52, 'elec_max']],
  22: [[1, 'tackle'], [1, 'normal_bluff'], [6, 'shadow1'], [12, 'sig_22'], [16, 'shadow_lure'], [20, 'shadow2'], [24, 'normal_roulette'], [30, 'normal_counter'], [36, 'shadow_foul'], [42, 'normal_dice'], [52, 'normal_twin']],
  23: [[1, 'shadow1'], [1, 'metal_coins'], [8, 'shadow_ram'], [10, 'sig_23'], [16, 'normal_feint'], [20, 'shadow_flurry'], [24, 'shadow2'], [30, 'metal_lock'], [36, 'shadow_backstab'], [42, 'normal_sniff'], [52, 'shadow_scythe']],
  24: [[1, 'leaf_ram'], [1, 'guard'], [6, 'metal1'], [14, 'sig_24'], [16, 'leaf_grow'], [20, 'metal_plate'], [24, 'leaf_anchor'], [30, 'metal_weight'], [36, 'leaf_sun'], [42, 'metal_top'], [52, 'leaf_timber']],
  25: [[1, 'shadow1'], [1, 'normal_bluff'], [7, 'fire1'], [14, 'sig_25'], [16, 'normal_cash'], [20, 'shadow_flurry'], [24, 'normal_knock'], [30, 'shadow_backstab'], [36, 'normal_insure'], [42, 'shadow_steal'], [52, 'shadow_howl']],
  26: [[1, 'ice_ram'], [1, 'guard'], [6, 'ice1'], [16, 'ice_snowball'], [20, 'ice_breath'], [24, 'ice_mantle'], [26, 'sig_26'], [30, 'ice_armor'], [36, 'ice_snow'], [42, 'ice_pillar'], [52, 'ice_glacier']],
  27: [[1, 'tackle'], [1, 'normal_yawn'], [7, 'shadow1'], [14, 'sig_27'], [16, 'normal_echo'], [20, 'shadow_lure'], [24, 'normal_hush'], [30, 'normal_bustle'], [36, 'shadow_nightmare'], [42, 'normal_psych'], [52, 'shadow_knell']],
  28: [[1, 'water1'], [1, 'leaf1'], [7, 'water_poke'], [16, 'water2'], [16, 'sig_28'], [20, 'leaf_bind'], [24, 'water_soak'], [30, 'water_rain'], [36, 'leaf_siphon'], [42, 'water_flush'], [52, 'leaf_petals']],
  29: [[1, 'normal1'], [1, 'normal_bluff'], [7, 'metal1'], [14, 'sig_29'], [16, 'metal_blade'], [20, 'normal_feint'], [25, 'normal_cash'], [30, 'metal_execute'], [36, 'normal_momentum'], [42, 'metal_reap'], [52, 'normal_finisher']],
  30: [[1, 'fire1'], [1, 'leaf1'], [7, 'fire_fist'], [16, 'fire2'], [20, 'leaf2'], [25, 'fire_flurry'], [26, 'sig_30'], [32, 'fire3'], [38, 'leaf_root'], [44, 'fire_ignite'], [52, 'fire_blaze']],
  31: [[1, 'tackle'], [1, 'focus'], [7, 'metal_ram'], [16, 'slam'], [20, 'metal2'], [22, 'sig_31'], [25, 'normal_shout'], [32, 'normal3'], [38, 'metal_weight'], [44, 'metal_top'], [52, 'metal_cannon']],
  32: [[1, 'normal1'], [1, 'elec1'], [7, 'elec_ram'], [10, 'sig_32'], [16, 'elec_flash'], [20, 'normal_sprint'], [25, 'elec_hop'], [30, 'elec_orb'], [36, 'normal_baton'], [42, 'elec_lockon'], [52, 'elec_max']],
  33: [[1, 'leaf1'], [1, 'normal1'], [7, 'leaf_ram'], [14, 'sig_33'], [16, 'leaf_bind'], [20, 'leaf2'], [25, 'normal_bandage'], [32, 'leaf_vine'], [38, 'normal_baton'], [44, 'leaf_cone'], [52, 'leaf_timber']],
  34: [[1, 'shadow1'], [1, 'fire1'], [7, 'shadow_ram'], [16, 'shadow2'], [18, 'sig_34'], [20, 'fire_wisp'], [25, 'shadow_weak'], [32, 'shadow3'], [38, 'shadow_doom'], [44, 'shadow_burst'], [52, 'shadow_bond']],
  35: [[1, 'metal_ram'], [1, 'guard'], [7, 'ice1'], [16, 'metal_crack'], [18, 'sig_35'], [20, 'metal_plate'], [25, 'metal2'], [32, 'metal_split'], [38, 'ice_armor'], [44, 'metal_mirror'], [52, 'metal_charge']],
  36: [[1, 'metal1'], [1, 'guard'], [7, 'tackle'], [12, 'sig_36'], [16, 'metal_plate'], [20, 'normal_feint'], [25, 'metal2'], [32, 'metal_shield'], [38, 'normal_counter'], [44, 'metal_weight'], [52, 'metal_charge']],
  37: [[1, 'shadow1'], [1, 'leaf1'], [7, 'leaf_sap'], [16, 'shadow_fog'], [18, 'sig_37'], [20, 'shadow2'], [25, 'leaf_bind'], [32, 'shadow3'], [38, 'shadow_rot'], [44, 'shadow_steal'], [52, 'shadow_scythe']],
  38: [[1, 'water1'], [1, 'elec1'], [7, 'water_ram'], [16, 'water2'], [20, 'elec_needle'], [22, 'sig_38'], [25, 'water_brine'], [32, 'water3'], [38, 'water_dive'], [44, 'shadow_drain'], [52, 'elec_bolt']],
  39: [[1, 'leaf1'], [1, 'guard'], [7, 'shadow1'], [16, 'leaf_seed'], [16, 'sig_39'], [20, 'shadow_threat'], [25, 'leaf2'], [32, 'leaf_rings'], [38, 'leaf_siphon'], [44, 'shadow_doom'], [52, 'leaf_timber']],
  40: [[1, 'shadow1'], [1, 'fire1'], [7, 'leaf1'], [14, 'sig_40'], [16, 'fire_kindle'], [20, 'shadow_lure'], [25, 'fire2'], [32, 'fire_fever'], [38, 'shadow_burst'], [44, 'fire_ignite'], [52, 'shadow_warp']],
  41: [[1, 'tackle'], [1, 'leaf1'], [7, 'normal2'], [14, 'sig_41'], [16, 'slam'], [20, 'leaf_grow'], [25, 'normal_stock'], [32, 'normal_counter'], [38, 'leaf_anchor'], [44, 'normal_halve'], [52, 'leaf_timber']],
  42: [[1, 'normal1'], [1, 'ice1'], [7, 'tackle'], [16, 'ice_arrow'], [20, 'normal_sprint'], [22, 'sig_42'], [25, 'ice2'], [32, 'elec_orb'], [38, 'normal_momentum'], [44, 'ice_pillar'], [52, 'normal_finisher']],
  43: [[1, 'shadow1'], [1, 'leaf1'], [7, 'leaf_sap'], [16, 'shadow_fog'], [16, 'sig_43'], [20, 'leaf_seed'], [25, 'shadow_weak'], [32, 'shadow3'], [38, 'shadow_rot'], [44, 'leaf_siphon'], [52, 'shadow_knell']],
  44: [[1, 'metal_ram'], [1, 'water1'], [7, 'guard'], [16, 'metal_plate'], [20, 'water_ring'], [20, 'sig_44'], [25, 'metal2'], [32, 'water_wash'], [38, 'metal_shield'], [44, 'water_flush'], [52, 'metal_charge']],
  45: [[1, 'shadow1'], [1, 'fire1'], [7, 'shadow_ram'], [12, 'sig_45'], [16, 'shadow_mark'], [20, 'fire_dash'], [25, 'shadow_flurry'], [32, 'shadow_backstab'], [38, 'normal_halve'], [44, 'fire_rage'], [52, 'shadow_howl']],
  46: [[1, 'normal1'], [1, 'shadow1'], [7, 'focus'], [16, 'normal_hush'], [16, 'sig_46'], [20, 'shadow2'], [24, 'elec_short'], [30, 'normal_counter'], [36, 'shadow_foul'], [42, 'elec_invert'], [52, 'normal_finisher']],
  47: [[1, 'shadow1'], [1, 'leaf1'], [7, 'shadow_ram'], [12, 'sig_47'], [16, 'leaf_bind'], [20, 'shadow2'], [24, 'leaf_flurry'], [30, 'shadow_backstab'], [36, 'shadow_fog'], [42, 'shadow_weak'], [52, 'shadow_scythe']],
  48: [[1, 'tackle'], [1, 'normal2'], [7, 'shadow1'], [10, 'sig_48'], [16, 'normal_torment'], [20, 'shadow_threat'], [24, 'normal_feint'], [30, 'normal_counter'], [36, 'normal_insure'], [42, 'shadow_foul'], [52, 'normal_twin']],
  49: [[1, 'water1'], [1, 'elec1'], [7, 'water_ram'], [16, 'water2'], [16, 'sig_49'], [20, 'elec2'], [24, 'water_soak'], [30, 'water_rain'], [36, 'elec_field'], [42, 'ice_flash'], [52, 'elec_bolt']],
  50: [[1, 'fire1'], [1, 'metal_ram'], [7, 'fire_fist'], [16, 'metal2'], [20, 'fire2'], [24, 'metal_crack'], [30, 'sig_50'], [32, 'fire3'], [38, 'metal_split'], [44, 'fire_rage'], [52, 'metal_cannon']],
  51: [[1, 'shadow1'], [1, 'ice1'], [7, 'shadow_ram'], [16, 'shadow_threat'], [20, 'sig_51'], [22, 'ice2'], [26, 'normal_echo'], [32, 'shadow3'], [38, 'ice_echo'], [44, 'shadow_doom'], [52, 'shadow_howl']],
  52: [[1, 'leaf_ram'], [1, 'fire1'], [7, 'guard'], [14, 'sig_52'], [16, 'leaf_seed'], [20, 'fire_kindle'], [24, 'leaf_anchor'], [30, 'fire_ignite'], [36, 'leaf_sun'], [42, 'shadow_gas'], [52, 'leaf_timber']],
  53: [[1, 'shadow1'], [1, 'normal1'], [7, 'shadow_ram'], [12, 'sig_53'], [16, 'shadow_flurry'], [20, 'normal_feint'], [24, 'shadow2'], [30, 'shadow_backstab'], [36, 'shadow_steal'], [42, 'shadow_weak'], [52, 'shadow_scythe']],
  54: [[1, 'water1'], [1, 'shadow1'], [7, 'water_ram'], [16, 'water2'], [20, 'shadow2'], [24, 'water_brine'], [26, 'sig_54'], [32, 'water3'], [38, 'metal_turret'], [44, 'water_dive'], [52, 'metal_cannon']],
  55: [[1, 'water_ram'], [1, 'guard'], [7, 'metal1'], [16, 'sig_55'], [20, 'metal_plate'], [24, 'water2'], [28, 'water_backwash'], [32, 'metal_weight'], [38, 'water_depth'], [44, 'metal_mirror'], [52, 'metal_charge']],
  56: [[1, 'water_ram'], [1, 'metal1'], [7, 'guard'], [16, 'water_backwash'], [20, 'sig_56'], [24, 'metal2'], [28, 'normal_stock'], [32, 'water_dive'], [38, 'water_tide'], [44, 'normal_counter'], [52, 'water_jet']],
  57: [[1, 'water1'], [1, 'water_ram'], [7, 'guard'], [12, 'sig_57'], [16, 'water2'], [20, 'water_ring'], [24, 'water_ride'], [30, 'water_rain'], [36, 'water_tide'], [42, 'water_wash'], [52, 'water_jet']],
  58: [[1, 'leaf_ram'], [1, 'shadow1'], [7, 'guard'], [14, 'sig_58'], [16, 'leaf_seed'], [20, 'leaf_thorns'], [24, 'leaf2'], [30, 'leaf_meadow'], [36, 'leaf_sun'], [42, 'leaf_root'], [52, 'shadow_chain']],
  59: [[1, 'tackle'], [1, 'elec1'], [7, 'normal1'], [16, 'sig_59'], [18, 'elec_lockon'], [20, 'elec2'], [24, 'elec_net'], [28, 'normal_level'], [32, 'elec_field'], [38, 'ice_snow'], [44, 'normal_bustle'], [52, 'elec_max']],
  60: [[1, 'tackle'], [1, 'leaf1'], [7, 'guard'], [12, 'sig_60'], [16, 'slam'], [20, 'leaf_grow'], [24, 'normal_bandage'], [30, 'leaf_meadow'], [36, 'leaf_sun'], [42, 'normal_counter'], [52, 'leaf_timber']],
  61: [[1, 'ice1'], [1, 'fire1'], [7, 'normal1'], [16, 'ice2'], [18, 'sig_61'], [22, 'fire2'], [26, 'ice_breath'], [32, 'ice3'], [38, 'fire_fever'], [44, 'normal_random'], [52, 'normal_twin']],
  62: [[1, 'shadow1'], [1, 'normal_yawn'], [7, 'tackle'], [12, 'sig_62'], [16, 'normal_echo'], [20, 'shadow_lure'], [24, 'shadow_flurry'], [30, 'normal_bustle'], [36, 'shadow_nightmare'], [42, 'shadow_backstab'], [52, 'shadow_knell']],
  63: [[1, 'ice1'], [1, 'normal_yawn'], [7, 'shadow1'], [14, 'sig_63'], [18, 'ice_breath'], [22, 'ice2'], [26, 'normal_sleepwalk'], [32, 'shadow_nightmare'], [38, 'normal_sleep'], [44, 'shadow_weak'], [52, 'ice_rewind']],
  64: [[1, 'normal1'], [1, 'leaf1'], [7, 'tackle'], [16, 'normal_sprint'], [18, 'sig_64'], [22, 'leaf_flurry'], [26, 'normal_feint'], [32, 'normal_momentum'], [38, 'leaf_cone'], [44, 'normal_stored'], [52, 'normal_finisher']],
  65: [[1, 'leaf_ram'], [1, 'guard'], [7, 'leaf_sap'], [16, 'sig_65'], [20, 'normal_bandage'], [24, 'leaf_anchor'], [28, 'leaf2'], [32, 'normal_sleep'], [38, 'leaf_meadow'], [44, 'leaf_sun'], [52, 'leaf_timber']],
  66: [[1, 'metal1'], [1, 'tackle'], [7, 'guard'], [16, 'normal_echo'], [20, 'sig_66'], [24, 'metal_plate'], [28, 'normal_shout'], [32, 'metal_turret'], [38, 'normal_bustle'], [44, 'metal_shield'], [52, 'metal_charge']],
  67: [[1, 'normal1'], [1, 'shadow1'], [7, 'tackle'], [14, 'sig_67'], [16, 'normal_feint'], [20, 'shadow2'], [24, 'shadow_mark'], [30, 'shadow_backstab'], [36, 'normal_baton'], [42, 'shadow_steal'], [52, 'shadow_scythe']],
  68: [[1, 'leaf1'], [1, 'shadow1'], [7, 'leaf_sap'], [14, 'sig_68'], [16, 'leaf_pollen'], [20, 'shadow_threat'], [24, 'leaf2'], [30, 'leaf_last'], [36, 'shadow_weak'], [42, 'leaf_siphon'], [52, 'leaf_petals']],
  69: [[1, 'shadow1'], [1, 'elec1'], [7, 'fire1'], [16, 'shadow2'], [20, 'elec2'], [24, 'sig_69'], [28, 'elec_blackout'], [32, 'shadow3'], [38, 'shadow_pact'], [44, 'elec_invert'], [52, 'elec_control']],
  70: [[1, 'metal_ram'], [1, 'metal_coins'], [7, 'shadow1'], [16, 'sig_70'], [20, 'metal_plate'], [24, 'shadow_threat'], [28, 'normal_knock'], [32, 'metal_lock'], [38, 'shadow_backstab'], [44, 'metal_shield'], [52, 'metal_charge']],
  71: [[1, 'shadow1'], [1, 'fire1'], [7, 'shadow_ram'], [16, 'fire2'], [20, 'shadow2'], [25, 'normal_roulette'], [30, 'sig_71'], [36, 'fire3'], [40, 'fire_rage'], [46, 'normal_random'], [52, 'fire_lava']],
  72: [[1, 'ice1'], [1, 'water1'], [7, 'ice_ram'], [16, 'ice2'], [20, 'ice_lance'], [24, 'ice_breath'], [26, 'sig_72'], [30, 'ice_frostbite'], [34, 'ice3'], [40, 'ice_snow'], [46, 'ice_shatter'], [52, 'ice_deepfreeze']],
  73: [[1, 'tackle'], [1, 'elec1'], [7, 'guard'], [16, 'sig_73'], [20, 'elec2'], [24, 'elec_store'], [28, 'normal_train'], [32, 'normal_roulette'], [38, 'leaf_meadow'], [44, 'normal_halve'], [52, 'normal_twin']],
  74: [[1, 'fire1'], [1, 'leaf1'], [7, 'fire_fist'], [14, 'sig_74'], [16, 'water_mist'], [20, 'fire2'], [24, 'fire_stoke'], [30, 'fire_fever'], [36, 'leaf_powder'], [42, 'fire_ignite'], [52, 'fire_burnout']],
  75: [[1, 'normal1'], [1, 'elec1'], [7, 'tackle'], [10, 'sig_75'], [16, 'elec_flash'], [20, 'normal_sprint'], [24, 'elec_wave'], [30, 'elec_orb'], [36, 'elec_hop'], [42, 'normal_bustle'], [52, 'elec_bolt']],
  76: [[1, 'shadow1'], [1, 'normal_yawn'], [7, 'shadow_ram'], [16, 'shadow_lure'], [20, 'shadow_flurry'], [22, 'sig_76'], [26, 'water_mist'], [30, 'shadow_nightmare'], [36, 'shadow_backstab'], [42, 'shadow_weak'], [52, 'shadow_howl']],
  77: [[1, 'metal_ram'], [1, 'shadow1'], [7, 'guard'], [16, 'metal_plate'], [18, 'sig_77'], [22, 'shadow_threat'], [26, 'metal_rust'], [30, 'shadow_doom'], [36, 'metal_shield'], [42, 'shadow_grudge'], [52, 'shadow_bond']],
  78: [[1, 'leaf1'], [1, 'normal1'], [7, 'shadow1'], [16, 'sig_78'], [18, 'normal_psych'], [22, 'leaf2'], [26, 'normal_hush'], [30, 'normal_baton'], [36, 'normal_stored'], [42, 'shadow_steal'], [52, 'normal_copyform']],
  79: [[1, 'metal1'], [1, 'fire1'], [7, 'metal_ram'], [12, 'sig_79'], [16, 'metal_blade'], [20, 'fire2'], [24, 'fire_dash'], [32, 'metal3'], [38, 'metal_execute'], [44, 'fire_rage'], [52, 'metal_cannon']],
  80: [[1, 'elec1'], [1, 'normal_bluff'], [7, 'tackle'], [12, 'sig_80'], [16, 'elec2'], [20, 'normal_roulette'], [24, 'elec_store'], [30, 'normal_random'], [36, 'elec_invert'], [42, 'normal_dice'], [52, 'elec_control']],
  81: [[1, 'fire1'], [1, 'fire_fist'], [8, 'metal_ram'], [14, 'sig_81'], [20, 'fire2'], [24, 'fire_mantle'], [30, 'fire3'], [36, 'fire_ground'], [44, 'metal_weight'], [52, 'fire_blaze'], [70, 'fire_nova']],
  82: [[1, 'shadow1'], [1, 'normal1'], [8, 'metal1'], [12, 'sig_82'], [16, 'shadow_lure'], [22, 'metal_magnet'], [30, 'shadow_backstab'], [36, 'metal_lock'], [44, 'shadow_steal'], [52, 'shadow_chain'], [70, 'shadow_soulsteal']],
  83: [[1, 'water1'], [1, 'water_ram'], [8, 'ice1'], [14, 'sig_83'], [18, 'water_ring'], [22, 'water2'], [30, 'water_rain'], [36, 'water_depth'], [44, 'ice_echo'], [52, 'water_jet'], [70, 'water_mirrorsea']],
  84: [[1, 'tackle'], [1, 'normal_bluff'], [8, 'fire1'], [14, 'sig_84'], [18, 'normal_echo'], [22, 'elec2'], [30, 'normal3'], [36, 'normal_stored'], [44, 'normal_random'], [52, 'normal_sketch'], [70, 'normal_fate'], [76, 'normal_rend']],
  85: [[1, 'ice1'], [1, 'shadow1'], [8, 'ice_ram'], [12, 'sig_85'], [16, 'ice_arrow'], [22, 'shadow_lure'], [30, 'ice3'], [36, 'ice_snow'], [44, 'shadow_backstab'], [52, 'ice_deepfreeze'], [70, 'ice_timestop']],
  86: [[1, 'leaf_ram'], [1, 'guard'], [8, 'water1'], [12, 'sig_86'], [16, 'leaf_anchor'], [22, 'water_ring'], [30, 'leaf3'], [36, 'leaf_sun'], [44, 'leaf_meadow'], [52, 'leaf_timber'], [70, 'leaf_worldtree']],
  87: [[1, 'metal_ram'], [1, 'guard'], [8, 'metal1'], [14, 'sig_87'], [18, 'metal_plate'], [22, 'metal2'], [30, 'metal3'], [36, 'metal_shield'], [44, 'metal_weight'], [52, 'metal_charge'], [70, 'metal_aegis']],
  88: [[1, 'elec1'], [1, 'elec_ram'], [8, 'water1'], [16, 'sig_88'], [20, 'elec2'], [24, 'elec_flash'], [30, 'elec3'], [36, 'elec_field'], [44, 'elec_surge'], [52, 'elec_bolt'], [70, 'elec_judgment']],
  89: [[1, 'shadow1'], [1, 'elec1'], [7, 'normal_bluff'], [10, 'sig_89'], [16, 'elec_flash'], [20, 'shadow2'], [25, 'elec_encore'], [32, 'shadow_backstab'], [38, 'elec_orb'], [44, 'elec_invert'], [52, 'shadow_warp']],
  90: [[1, 'shadow1'], [1, 'normal1'], [7, 'shadow_ram'], [16, 'shadow2'], [20, 'ice2'], [22, 'sig_90'], [26, 'shadow_mark'], [32, 'shadow3'], [38, 'shadow_drain'], [44, 'ice_echo'], [52, 'shadow_scythe']],
  91: [[1, 'water1'], [1, 'tackle'], [7, 'guard'], [16, 'sig_91'], [20, 'water_ring'], [24, 'normal_bandage'], [26, 'water_brine'], [28, 'water2'], [32, 'water_wash'], [38, 'normal_bustle'], [44, 'water_bubble'], [52, 'water_jet']]
};
const LINE_LEARN = {
  1: 'fire metal', 2: 'normal shadow', 3: 'leaf water', 11: 'normal leaf',
  12: 'fire', 13: 'water ice', 14: 'leaf water', 15: 'shadow ice', 16: 'shadow normal leaf', 17: 'metal shadow',
  18: 'leaf normal', 19: 'water normal ice', 20: 'shadow fire', 21: 'elec metal fire', 22: 'normal shadow water', 23: 'shadow metal',
  24: 'leaf metal', 25: 'shadow normal fire', 26: 'ice water', 27: 'normal shadow water', 28: 'water leaf', 29: 'normal metal',
  30: 'fire leaf', 31: 'normal metal fire', 32: 'normal elec metal', 33: 'leaf normal metal', 34: 'shadow fire', 35: 'metal ice fire',
  36: 'metal normal', 37: 'shadow leaf', 38: 'water elec shadow', 39: 'leaf shadow', 40: 'shadow fire leaf', 41: 'normal leaf',
  42: 'normal ice elec', 43: 'shadow leaf', 44: 'metal water shadow', 45: 'shadow fire', 46: 'shadow normal elec', 47: 'shadow leaf',
  48: 'normal shadow', 49: 'water elec ice', 50: 'fire metal elec', 51: 'shadow ice', 52: 'leaf fire shadow', 53: 'shadow',
  54: 'water shadow metal', 55: 'water metal elec', 56: 'water metal', 57: 'water', 58: 'leaf shadow', 59: 'normal elec ice',
  60: 'normal leaf metal', 61: 'normal ice fire', 62: 'shadow normal', 63: 'ice shadow', 64: 'normal leaf', 65: 'leaf fire',
  66: 'metal normal ice', 67: 'normal shadow', 68: 'leaf shadow', 69: 'shadow elec fire', 70: 'metal shadow', 71: 'shadow fire',
  72: 'ice water', 73: 'normal elec leaf', 74: 'fire leaf water', 75: 'normal elec metal', 76: 'shadow water', 77: 'metal shadow',
  78: 'leaf normal shadow', 79: 'metal fire', 80: 'elec normal fire', 81: 'fire metal', 82: 'shadow metal', 83: 'water ice fire',
  84: 'normal fire elec', 85: 'ice shadow', 86: 'leaf water', 87: 'metal', 88: 'elec water ice',
  89: 'shadow elec fire', 90: 'shadow ice', 91: 'water normal leaf',
};
// 캐릭터마다 능력치를 나누는 비율 [체력, 공격, 방어, 속도] — v0.30에 84종을 하나씩 다시 잡았어요.
// 생김새·속성·패시브·고유 기술·기술표를 보고 정하고, 비슷한 컨셉끼리는 둘째 능력치로 갈라 두었어요. 캐릭터별 이유는 design/stats.md
// 합계는 종족값 규칙(BST_RULE)이 정하고, 이 비율은 그 합계를 어떻게 나눌지만 정해요. 없으면 역할(ROLE_W) 비율
const LINE_W = {
  1: [1, 1.4, 1.1, 0.85],   // 불꽃용사
  2: [0.9, 1.1, 0.7, 1.5],   // 양말도적
  3: [1.25, 0.95, 1.15, 0.75],   // 유자공작
  11: [0.95, 1.1, 0.8, 1.35],   // 빨간망토
  12: [0.85, 1.55, 0.75, 1.05],   // 불꽃여왕
  13: [1.85, 0.8, 1, 0.45],   // 뭉치
  14: [1, 1.05, 0.95, 1.15],   // 새싹 모험가
  15: [0.85, 1.3, 0.7, 1.25],   // 초승달 광대
  16: [1.15, 1.45, 0.85, 0.85],   // 늑대 할머니
  17: [1.25, 0.9, 1.5, 0.4],   // 졸음 기사
  18: [1, 0.85, 1.25, 1],   // 새싹코 소년
  19: [1.55, 1.1, 0.95, 0.55],   // 거위 국왕
  20: [0.9, 1.55, 0.8, 1.1],   // 계약 악마
  21: [0.95, 1.6, 0.7, 0.85],   // 미치광이 박사
  22: [1.1, 0.85, 1.1, 1.05],   // 비극의 피에로
  23: [0.75, 1.1, 0.65, 1.55],   // 열쇠 도둑 까마귀
  24: [1.3, 1.05, 1.35, 0.5],   // 둥지숲 골렘
  25: [1, 1.3, 0.85, 1.1],   // 루비 대왕
  26: [1.6, 1.2, 1, 0.45],   // 설산 수호자
  27: [1.15, 0.9, 1.05, 0.95],   // 황금피리 악장
  28: [1.3, 1.1, 0.95, 0.7],   // 개구리 국왕
  29: [0.85, 1.4, 0.8, 1.3],   // 장화 신은 후작
  30: [1.25, 1.35, 1, 0.9],   // 꼬리 무는 용왕
  31: [1.2, 1.55, 1, 0.6],   // 미궁의 군주
  32: [0.9, 1.05, 0.7, 1.55],   // 시간지기 흰토끼
  33: [1, 1.15, 0.85, 1.1],   // 모험왕 라푼젤
  34: [0.8, 1.5, 0.85, 1.15],   // 영혼의 길잡이
  35: [1.15, 1.15, 1.35, 0.5],   // 금강석 군주
  36: [0.75, 1.05, 1.45, 1],   // 골무 기사단장
  37: [1.1, 1.35, 1, 0.8],   // 고르곤 여왕
  38: [1.25, 1.55, 0.85, 0.55],   // 심연의 등불아귀
  39: [1.1, 1, 1.2, 0.7],   // 가을걷이 파수꾼
  40: [1, 1.25, 0.85, 0.9],   // 두 눈 뜬 모자 마녀
  41: [1.4, 1.35, 0.95, 0.55],   // 쌍둥이 천하장사
  42: [0.9, 1.35, 0.8, 1.45],   // 창공의 그리핀
  43: [1.15, 1.1, 1.15, 0.85],   // 영혼의 장막
  44: [1.1, 1.05, 1.25, 0.7],   // 대성당의 폭포상
  45: [0.85, 1.45, 0.75, 1.35],   // 핏빛 울음 사냥개
  46: [1.05, 1.2, 1.1, 0.8],   // 심판의 손바닥
  47: [0.75, 1.15, 1, 1.3],   // 해골웃음 거미
  48: [1.1, 1.1, 0.8, 1.15],   // 삼형제 재판장
  49: [0.95, 1.2, 0.85, 1.25],   // 벼락 장수
  50: [1, 1.55, 1.1, 0.55],   // 운석 주먹
  51: [0.6, 1.55, 0.75, 1.2],   // 통곡의 합창단
  52: [1.5, 0.95, 1.25, 0.5],   // 덩굴수염 호박 공작
  53: [0.75, 1.3, 0.6, 1.5],   // 그림자 재단사
  54: [1.25, 1.45, 0.95, 0.65],   // 유령함대 제독
  55: [1.1, 1, 1.65, 0.45],   // 해저 보행 잠수정
  56: [1.25, 1.1, 1, 0.7],   // 뻐꾸기시계 악어
  57: [1.2, 1.1, 0.9, 0.95],   // 파도를 긷는 달인
  58: [1.35, 0.95, 1.3, 0.5],   // 단풍숲의 고대신
  59: [0.9, 1.25, 1, 0.85],   // 왕실 천문관
  60: [1.6, 1.15, 0.9, 0.5],   // 꽃다발 든 거인
  61: [0.75, 1.65, 0.85, 0.75],   // 수염 타는 현자
  62: [0.7, 1.05, 0.85, 1.5],   // 갈비뼈 하프 명인
  63: [0.95, 1, 1.05, 1.1],   // 초승달의 잠꾸러기
  64: [1.15, 1.15, 0.7, 1.35],   // 무도회 켄타우로스
  65: [1.6, 0.8, 1.25, 0.45],   // 걸어 다니는 여관
  66: [1, 1.15, 1.35, 0.7],   // 왕실 군악대장
  67: [0.85, 1, 0.9, 1.5],   // 투명 백작
  68: [0.9, 1.25, 0.9, 1],   // 맨드레이크
  69: [0.7, 1.7, 0.8, 0.9],   // 외눈 마도서
  70: [1, 1.2, 1.45, 0.45],   // 미믹
  71: [1.05, 1.55, 0.9, 0.95],   // 폭군 재버워크
  72: [1, 1.35, 1.1, 0.8],   // 빙좌의 여제
  73: [1.5, 0.9, 1.05, 0.75],   // 요정계 대부
  74: [0.95, 1.15, 0.75, 1.35],   // 등불 든 늪지기
  75: [1, 1.05, 0.65, 1.5],   // 금방울 고양이
  76: [0.9, 1.3, 0.7, 1.5],   // 악몽을 달리는 푸카
  77: [1.15, 1, 1.55, 0.45],   // 열린 묘지의 주인
  78: [1.3, 0.95, 0.9, 1.05],   // 위장술사 카멜레온
  79: [0.8, 1.45, 0.8, 1.25],   // 흑요석 부리새
  80: [1.05, 1.3, 0.9, 0.75],   // 위대한 오즈
  81: [1.35, 1.45, 0.95, 0.55],   // 잠든 해를 진 거인
  82: [1, 1.1, 1.1, 1.3],   // 왕의 인형사
  83: [1.4, 1.2, 0.95, 0.6],   // 새벽을 낚는 노인
  84: [1, 1, 1, 1],   // 최초의 이야기꾼
  85: [0.8, 1.4, 0.85, 1.25],   // 극야를 두른 여인
  86: [1.6, 0.95, 1.3, 0.3],   // 둥지를 품은 거목
  87: [1, 1.35, 1.5, 0.35],   // 강철 나무꾼
  88: [0.85, 1.55, 0.75, 1.25],   // 하늘을 가른 왕
  89: [0.85, 1.2, 0.75, 1.4],   // 장난의 여왕
  90: [1, 1.4, 0.8, 1.1],   // 진홍의 여왕
  91: [1.3, 0.85, 1.15, 0.85],   // 여명의 성녀
};
const LINES = [];
LINES_RAW.forEach((r, i) => {
  if (!r) return;
  const [names, types, cost, role, evo = [], art, formKeys] = r;
  const kind = cost === 8 ? 'L' : names.length === 1 ? '1' : String(names.length);
  const learn = LINE_LEARN[i] ? LINE_LEARN[i].split(' ') : types.slice(), w = LINE_W[i] || ROLE_W[role];
  LINES[i] = {
    id: i, kind, types, cost, role, evo, learn, w, art: art && !art.startsWith('img:') ? art : null,
    forms: names.map((name, st) => ({
      // 기존 단일형의 저장·도감 ID는 유지하고 진화 순서는 stage로 판정한다.
      id: `${i}-${formKeys ? formKeys[st] : st}`, line: i, stage: st, name, types,
      base: makeStats(stageBST(kind, cost, st), w),
      art: art && !art.startsWith('img:') ? `${art}${st + 1}` : null,
      img: art && art.startsWith('img:') ? (k => k[Math.min(st, k.length - 1)])(art.slice(4).split(',')) : null,
    })),
  };
});
const LINE_LIST = LINES.filter(Boolean);
// 도감 순서: 일반 캐릭터(번호순) 뒤에 전설(번호순). 화면에 보이는 도감 번호(No.)도 이 순서로 1부터 — 캐릭터 번호(id)는 그대로라 저장·강화석은 안 바뀌어요
const DEX_LIST = [...LINE_LIST.filter(L => L.kind !== 'L'), ...LINE_LIST.filter(L => L.kind === 'L')];
const DEX_NO = {}; DEX_LIST.forEach((L, i) => { DEX_NO[L.id] = i + 1; });
const FORMS = {};
for (const L of LINE_LIST) for (const f of L.forms) FORMS[f.id] = f;
FORMS['boss'] = { id: 'boss', line: -1, stage: 2, name: FINAL_BOSS.name, types: FINAL_BOSS.types,
  base: makeStats(BST_RULE.boss, FINAL_BOSS.role), art: null };

// 처음부터 해금된 스타터 (라인 번호)
const START_UNLOCKED = [1, 2, 3];

// ===== 지역 18곳 (10층마다 이동) =====
// next: [도착 지역, 길이 열릴 확률] — 1 = 항상 열림, 0.5 = 반반, 0.15~0.35 = 잘 안 열리는 길. pos: 지도 위 자리
// pool: 등장 캐릭터(라인 번호) — c 흔함 / u 가끔 / r 드묾
// tier: 난이도 단계 0~3 (시작에서 몇 번 이동해야 닿는지). 낮은 단계에는 종족값이 높은 단일형이 안 나와요(features.js 검사)
// legend: 이 지역에만 나오는 전설 (야생 0.1% 단독 · 보스 층 3%, BAL.legend) · gim: 지역 기믹(GIMMICKS)
// rare: ★희귀 지역(잘 안 열리는 길) · secret: ★★비밀 지역(어느 지역에서든 아주 가끔 길이 열림, BAL.secret)
const BIOMES = [
  { name: '새벽 들판', art: 'dawn', gim: 'scare', tier: 0, types: ['leaf', 'normal', 'water'], sky: ['#4b5a8c', '#efb98c'], ground: '#47663f', ground2: '#3a553a',
    pos: [50, 170], next: [[1, 1], [10, 0.5]], pool: { c: [39, 57, 11, 75], u: [2, 18, 23, 28, 29, 32, 60, 65], r: [33, 64, 52, 68] } },
  { name: '광산 마을', art: 'mine', gim: 'market', tier: 1, types: ['normal', 'metal', 'fire'], sky: ['#1b2138', '#6e5052'], ground: '#463a32', ground2: '#30282a',
    pos: [50, 100], next: [[16, 1], [2, 0.5], [6, 0.15]], pool: { c: [36, 48, 66], u: [35, 59, 75, 22, 29, 2], r: [12, 21, 56, 1] } },
  { name: '폐광 갱도', art: 'shaft', gim: 'ore', tier: 2, types: ['metal', 'elec', 'normal'], sky: ['#15131b', '#2c2834'], ground: '#302b38', ground2: '#1e1b24',
    pos: [150, 170], next: [[9, 1], [11, 0.5], [12, 0.35]], pool: { c: [47, 21, 25, 35], u: [70, 41, 17, 60, 49], r: [31, 79, 55, 50] } },
  { name: '안개 항구', art: 'harbor', gim: 'tide', tier: 2, types: ['water', 'ice', 'shadow'], sky: ['#101828', '#3a475c'], ground: '#3c3026', ground2: '#2e241c',
    pos: [50, 310], next: [[4, 1], [8, 0.5], [10, 0.35]], pool: { c: [57, 13, 23], u: [27, 38, 55, 56, 49, 22, 54], r: [19, 91] } },
  { name: '검은 숲', art: 'darkwood', gim: 'haunt', tier: 3, types: ['shadow', 'leaf'], sky: ['#0c0f18', '#26303c'], ground: '#1c2820', ground2: '#141c18',
    pos: [150, 310], next: [[8, 1], [14, 0.5], [3, 0.35]], pool: { c: [16, 47, 23, 65], u: [11, 40, 68, 74, 52, 78, 90], r: [37, 45, 58, 71, 76] } },
  { name: '대장간 협곡', art: 'forge', gim: 'forge', tier: 3, types: ['fire', 'metal'], sky: ['#1c0b0e', '#7e3018'], ground: '#2a1e1c', ground2: '#221816',
    pos: [250, 30], next: [[13, 1], [12, 0.35]], pool: { c: [1, 12, 79], u: [45, 50, 35, 36], r: [30, 20, 31, 17] } },
  { name: '얼어붙은 고개', art: 'pass', gim: 'frost', tier: 3, rare: true, types: ['ice', 'normal'], sky: ['#1a2a4e', '#70809e'], ground: '#c2d0e8', ground2: '#9aaccc',
    pos: [50, 30], next: [[13, 1], [1, 0.5]], pool: { c: [13, 26], u: [35, 61, 63, 42, 51], r: [72, 19, 38] }, legend: [85] },
  { name: '폐허 성채', art: 'ruins', gim: 'banner', tier: 3, rare: true, types: ['shadow', 'normal'], sky: ['#141426', '#2e2e4a'], ground: '#2c2c38', ground2: '#22222c',
    pos: [250, 380], next: [[14, 1], [4, 0.5]], pool: { c: [17, 53, 15], u: [46, 77, 62, 44, 63, 33], r: [69, 80, 43, 37, 30, 20, 34, 67, 90] }, legend: [82] },
  { name: '잿빛 마을', art: 'ashtown', gim: 'bell', tier: 3, types: ['shadow', 'normal', 'fire'], sky: ['#0b0917', '#43354c'], ground: '#3b3743', ground2: '#2f2c36',
    pos: [150, 380], next: [[14, 1], [7, 0.2]], pool: { c: [22, 48, 62, 16], u: [27, 34, 51, 52, 67, 73, 40, 2], r: [20, 43, 76, 77, 54, 89, 90, 91] } },
  { name: '지하 미궁', art: 'dungeon', gim: 'trap', tier: 3, types: ['shadow', 'metal', 'normal'], sky: ['#0d0b12', '#2e2a34'], ground: '#322e38', ground2: '#2c2832',
    pos: [250, 170], next: [[12, 1], [15, 0.5]], pool: { c: [31, 25, 53, 70], u: [46, 77, 36, 37, 34, 62], r: [71, 69, 20, 17] } },
  // ── 새 지역 (기믹이 있어요) ──
  { name: '새벽 호수', art: 'lake', tier: 1, gim: 'fish', types: ['water', 'leaf', 'ice'], sky: ['#2c3a6e', '#f0b090'], ground: '#5a7a9a', ground2: '#3c5a7a',
    pos: [50, 240], next: [[11, 1], [3, 0.5]], pool: { c: [28, 57, 74, 13], u: [3, 14, 38, 26, 65, 91], r: [19, 76, 72, 56] }, legend: [83] },
  { name: '둥지 거목', art: 'nesttree', tier: 2, gim: 'nest', types: ['leaf', 'normal'], sky: ['#8ec8e8', '#e8f0c0'], ground: '#7a5a38', ground2: '#5a4028',
    pos: [150, 240], next: [[4, 1], [2, 0.35], [10, 0.35]], pool: { c: [14, 60, 68, 24], u: [33, 64, 78, 19, 3, 73], r: [42, 58, 30] }, legend: [86] },
  { name: '해 잠든 사막', art: 'desert', tier: 3, gim: 'heat', types: ['fire', 'metal', 'shadow'], sky: ['#5a2a4a', '#f0a050'], ground: '#d8a060', ground2: '#a87040',
    pos: [250, 100], next: [[5, 1], [9, 0.35], [16, 0.35]], pool: { c: [50, 63, 25, 79], u: [12, 37, 70, 31, 45, 20], r: [30, 1, 69] }, legend: [81] },
  { name: '천둥 고원', art: 'plateau', tier: 3, gim: 'bolt', types: ['elec', 'ice', 'normal'], sky: ['#3a3a5e', '#9aa8c0'], ground: '#6a6e7a', ground2: '#4a4e5a',
    pos: [150, 30], next: [[16, 1], [5, 0.35], [6, 0.3]], pool: { c: [49, 42, 75, 59], u: [21, 26, 61, 13, 79, 32], r: [72, 80] }, legend: [88] },
  { name: '인형 극장', art: 'theater', tier: 3, gim: 'strings', types: ['shadow', 'normal'], sky: ['#2a0e18', '#7a1e2a'], ground: '#6a4428', ground2: '#4a2e1c',
    pos: [250, 310], next: [[15, 1], [8, 0.35], [7, 0.3]], pool: { c: [22, 62, 53, 46], u: [15, 27, 51, 66, 18, 67, 64, 29, 89], r: [80, 43, 20] }, legend: [82] },
  { name: '끝없는 서고', art: 'library', tier: 3, gim: 'books', types: ['normal', 'elec', 'shadow'], sky: ['#1e1626', '#5a3a2a'], ground: '#6a4a30', ground2: '#4a3220',
    pos: [250, 240], next: [[11, 1], [9, 0.5], [14, 0.35]], pool: { c: [59, 61, 32, 47], u: [69, 21, 40, 63, 56, 67], r: [34, 80, 73, 44] }, legend: [84] },
  { name: '녹슨 벌목장', art: 'sawmill', tier: 2, gim: 'rust', types: ['metal', 'leaf', 'normal'], sky: ['#3a4448', '#7a8478'], ground: '#4a3a2c', ground2: '#3a2c20',
    pos: [150, 100], next: [[2, 1], [13, 0.5], [12, 0.35]], pool: { c: [41, 66, 24, 39], u: [18, 17, 36, 65, 55], r: [44, 77, 1] }, legend: [87] },
  { name: '별똥별 정원', art: 'starfall', tier: 3, gim: 'star', rare: true, secret: true, types: [], sky: ['#120a30', '#4a2a7a'], ground: '#1e3a4a', ground2: '#142a38',
    pos: [50, 380], next: [[3, 1], [4, 0.5], [8, 0.5]], pool: { c: [30, 42, 72, 80], u: [58, 54, 71, 76, 43, 44, 69, 50, 73, 20, 45, 37, 89, 90, 91] }, legend: [81, 82, 83, 84, 85, 86, 87, 88] },
];
// 지역 기믹: 그 지역의 모든 전투(또는 보상)에 늘 걸려 있어요. 동작은 engine.js의 mapGim
const GIMMICKS = {
  fish:    { name: '새벽 낚시',   desc: '전투에서 이기면 30% 확률로 금화 꾸러미를 낚아 올려요 (그 층 돈의 절반 더).' },
  nest:    { name: '둥지의 손님', desc: '볼 포획률 1.5배.' },
  heat:    { name: '한낮의 열기', desc: '늘 뜨거운 땅 — 불꽃 기술 ×1.3, 턴마다 불꽃 속성이 아닌 쪽이 체력 1/16 피해.' },
  bolt:    { name: '낙뢰',       desc: '턴이 끝날 때마다 25% 확률로 벼락이 떨어져요. 전기 속성이 아닌 쪽이 체력 1/8 피해, 30% 확률로 마비.' },
  strings: { name: '꼭두각시 줄', desc: '늘 느린 쪽이 먼저 움직여요 (선공 기술은 그대로 먼저). 뒤틀린 시간을 쓰면 5턴 동안 원래대로.' },
  books:   { name: '오래된 책장', desc: '경험치 1.2배, 보상 칸 +1 (그 칸은 기술 노트).' },
  rust:    { name: '녹슨 비',     desc: '늘 비가 와요 — 물 기술 ×1.3, 불꽃 기술 ×0.7. 철 속성은 녹슬어 속도 ×0.8.' },
  // 원래 지역 10곳
  scare:   { name: '돌아가는 풍차', desc: '새로 만난 야생 캐릭터는 돌아가는 풍차 날개에 놀라 첫 턴에 움직이지 못해요 (보스는 빼고).' },
  market:  { name: '광산 장터',   desc: '보상 화면 상점 값 25% 할인, 리롤 값은 절반.' },
  ore:     { name: '반짝이는 광맥', desc: '어둠 속 광석이 약점을 비춰요 — 양쪽 모두 급소 확률 +10%.' },
  tide:    { name: '밀물과 썰물', desc: '3턴마다 물이 들고 나요. 밀물엔 물 기술 ×1.3, 썰물엔 ×0.7 (전투는 밀물로 시작).' },
  haunt:   { name: '홀리는 숲',   desc: '잠과 어지러움이 1턴 더 오래가요 (양쪽 모두).' },
  forge:   { name: '담금질',     desc: '공격반지·방어망토·신속깃털·급소 안경의 효과가 2배.' },
  frost:   { name: '언 숨결',     desc: '전투 중 체력 회복량이 절반 (회복 기술·흡수·패시브·도구 모두).' },
  banner:  { name: '옛 군기',     desc: '능력이 오르거나 떨어질 때 1단계 더 (양쪽 모두).' },
  bell:    { name: '시계탑 종',   desc: '4턴마다 종이 울려 양쪽 능력 변화가 모두 사라져요.' },
  trap:    { name: '미궁의 덫',   desc: '전투 중에 교체해 들어오거나 다음 상대로 나오면 덫을 밟아 체력 1/8 피해 (덫으로는 쓰러지지 않아요).' },
  star:    { name: '별똥별 소원', desc: '보상에 ★ 칸이 하나 더 붙어요(일반·에픽·레전더리가 같은 확률). 색이 다른 개체가 훨씬 자주, 전설 8종이 드물게 나와요.' },
};

// ===== 아이템 =====
// tier: 0 일반, 1 에픽, 2 레전더리 / target: 파티원 하나를 골라야 하는지
// held: 지닌 도구 최대 중첩 / party: 파티 전체 효과 최대 중첩 / mine: 제안으로 추가한 아이템
const ITEMS = {
  // ----- 일반 -----
  potion:   { name: '반창고',        tier: 0, target: true,  desc: '한 명 체력 30% 회복' },
  gpotion:  { name: '붕대',          tier: 0, target: true,  desc: '한 명 체력 60% 회복' },
  candy:    { name: '성장 젤리',      tier: 0, target: true,  desc: '레벨 +1' },
  cube5:    { name: '일반볼 ×5',     tier: 0, target: false, desc: '야생 몬스터를 잡는다 (포획률 1배)' },
  rest:     { name: '낮잠',          tier: 0, target: false, desc: '파티 전원 체력 25% 회복' },
  pouch:    { name: '돈주머니',       tier: 0, target: false, desc: '돈을 조금 얻는다' },
  ring:     { name: '공격반지',       tier: 0, target: true, held: 10, desc: '지닌 도구: 공격 +5% (최대 10중첩)' },
  cloak:    { name: '방어망토',       tier: 0, target: true, held: 10, desc: '지닌 도구: 방어 +5% (최대 10중첩)' },
  feather:  { name: '신속깃털',       tier: 0, target: true, held: 10, desc: '지닌 도구: 속도 +5% (최대 10중첩)' },
  coin:     { name: '황금동전',       tier: 0, target: true, held: 3, desc: '지닌 도구: 승리 돈 +15% (파티 합쳐 3개까지)' },
  glasses:  { name: '급소 안경',      tier: 0, target: true, held: 3, mine: 1, desc: '지닌 도구: 급소 확률 +8% (최대 3중첩)' },
  piggy1:   { name: '동전 저금통',    tier: 0, target: false, party: 1, desc: '이자: 전투가 끝날 때마다 가진 돈의 5% (한 판에 1번만 등장)' },
  salve:    { name: '만능 연고',      tier: 0, target: true,  desc: '한 명의 상태이상을 모두 고친다' },
  firstaid: { name: '구급 상자',      tier: 0, target: false, desc: '파티 전원의 상태이상을 고친다' },
  ticket1:  { name: '뽑기 1회권',     tier: 0, target: false, desc: '타이틀의 뽑기에서 1번 뽑는다 (바로 보관함에 저장)' },
  // ----- 에픽 -----
  tstone:   { name: '속성 강화석',    tier: 1, target: true,  group: 1, desc: '지닌 도구: 해당 속성 기술 피해 1.5배' },
  revive:   { name: '기상 알람',      tier: 1, target: true,  desc: '기절한 동료를 체력 50%로 깨운다' },
  spotion:  { name: '링거',          tier: 1, target: true,  desc: '한 명 체력 100% 회복' },
  fullheal: { name: '여관 하룻밤',    tier: 1, target: false, desc: '파티 전원 체력 100% 회복 (기절한 동료 제외)' },
  nugget:   { name: '금덩이',         tier: 1, target: false, desc: '돈을 많이 얻는다' },
  stealth:  { name: '은신망토',       tier: 1, target: true, held: 5, desc: '지닌 도구: 상대 기술을 10% 확률로 회피 (최대 5중첩)' },
  sneaker:  { name: '날쌘 운동화',    tier: 1, target: true, held: 5, desc: '지닌 도구: 선제공격 확률 +20% (최대 5중첩)' },
  gcube3:   { name: '에픽볼 ×3',     tier: 1, target: false, desc: '포획률 2배' },
  candybag: { name: '성장 젤리 봉지',  tier: 1, target: true,  desc: '레벨 +3' },
  fang:     { name: '흡혈이빨',       tier: 1, target: true, held: 5, desc: '지닌 도구: 입힌 피해의 10%만큼 회복 (최대 5중첩, 중첩당 +10%)' },
  berry:    { name: '생명열매',       tier: 1, target: true, held: 2, desc: '지닌 도구: 체력 절반 이하에서 25% 회복, 전투당 1회' },
  map:      { name: '지도',           tier: 1, target: false, desc: '다음 지역으로 갈 때 갈 곳을 직접 고른다' },
  thorn:    { name: '가시 조끼',      tier: 1, target: true, held: 3, mine: 1, desc: '지닌 도구: 받은 피해의 15%를 때린 상대에게 되돌림 (최대 3중첩)' },
  echo:     { name: '메아리 장갑',    tier: 1, target: true, held: 2, mine: 1, desc: '지닌 도구: 공격 후 25% 확률로 절반 위력 추가타 (최대 2중첩)' },
  clover:   { name: '행운의 네잎클로버', tier: 1, target: false, party: 5, desc: '보상에서 레전더리가 나올 확률 +0.2%p (최대 5중첩)' },
  coupon:   { name: '할인 쿠폰',      tier: 1, target: false, party: 2, mine: 1, desc: '파티 효과: 상점·리롤 가격 20% 할인 (최대 2중첩)' },
  recall:   { name: '추억의 일기장',  tier: 1, target: true,  desc: '동료 한 명이 예전에 잊었거나 지금 레벨까지 배울 수 있었던 기술 하나를 골라 다시 배운다' },
  cheer:    { name: '응원 깃발',      tier: 1, target: false, party: 3, desc: '파티 효과: 싸우지 않은 동료가 받는 경험치 +15%p (기본 50%, 최대 3중첩)' },
  ticket5:  { name: '뽑기 5회권',     tier: 1, target: false, desc: '타이틀의 뽑기에서 5번 뽑는다 (바로 보관함에 저장)' },
  bshield:  { name: '용사의 방패',    tier: 1, target: true, held: 3, desc: '지닌 도구: 보스에게 받는 피해 5% 감소 (최대 3중첩)' },
  // ----- 레전더리 -----
  mcube:    { name: '레전더리볼',      tier: 2, target: false, desc: '99% 확률로 잡는다 (보스는 체력 절반 이하부터)' },
  lunch:    { name: '따뜻한 도시락',   tier: 2, target: false, party: 3, desc: '파티 효과: 전투가 끝날 때마다 전원 체력 10% 회복 (최대 3중첩)' },
  transcend:{ name: '초월자',         tier: 2, target: true, held: 1, desc: '지닌 도구: 어떤 공격을 맞아도 체력 1로 버팀, 전투당 1번' },
  expboost: { name: '경험치 부스터',   tier: 2, target: false, party: 10, desc: '파티 효과: 전투 경험치 +10% (최대 10중첩)' },
  legend:   { name: '전설의 왕관',     tier: 2, target: true, held: 1, desc: '지닌 도구: 모든 능력 +20%' },
  basket:   { name: '보상 바구니',     tier: 2, target: false, party: 3, mine: 1, desc: '파티 효과: 보상 선택지 +1 (최대 3중첩, 최대 6개)' },
  ticket10: { name: '뽑기 10회권',    tier: 2, target: false, desc: '타이틀의 뽑기에서 10번 뽑는다 (바로 보관함에 저장)' },
  gamble:   { name: '도박 주사위',    tier: 2, target: true, noWagon: true, desc: '동료 한 명의 종족값이 50% 확률로 1.5배, 50% 확률로 절반이 된다 (한 캐릭터에 한 번만)' },
  knuckle:  { name: '황금 너클',      tier: 2, target: true, held: 5, desc: '지닌 도구: 이 동료가 입힌 피해의 50%만큼 돈을 번다 (최대 5중첩, 중첩당 +50%)' },
};
// 속성 강화석 6종 (보상 후보에는 '속성 강화석' 1칸으로 나오고 속성은 무작위)
for (const t of ATK_TYPES) ITEMS['ts_' + t] = { name: TL`속성 강화석(${TYPES[t].name})`, tier: 1, target: true, held: 1, noPool: true, type: t, desc: TL`지닌 도구: ${TYPES[t].name} 기술 피해 1.5배` };
// 기술 노트: 기술 등급 ↔ 보상 등급 (일반·고급 = 일반, 희귀·영웅 = 에픽, 전설 = 레전더리)
const NOTE_TIER = { common: 0, uncommon: 0, rare: 1, epic: 1, legend: 2 };
// 보상 풀에는 등급마다 '기술 노트' 하나씩 들어 있고, 뽑히면 파티가 지금 배울 수 있는 기술 하나로 무작위로 바뀌어요.
// 보상 칸에 어떤 기술인지 바로 보여요 (w = 뽑힐 비중)
ITEMS.note0 = { name: '기술 노트', tier: 0, target: true, note: 0, w: 2, desc: '일반·고급 기술 하나를 배운다' };
ITEMS.note1 = { name: '기술 노트', tier: 1, target: true, note: 1, w: 2, desc: '희귀·영웅 기술 하나를 배운다' };
ITEMS.note2 = { name: '기술 노트', tier: 2, target: true, note: 2, w: 1.5, desc: '전설 기술 하나를 배운다' };
for (const id of Object.keys(MOVE_DATA.MOVES)) {
  const mv = MOVE_DATA.MOVES[id]; if (mv.hidden || mv.sig) continue;   // 고유 기술은 노트로 안 나와요
  ITEMS['tm_' + id] = { name: TL`기술 노트 · ${mv.name}`, tier: NOTE_TIER[mv.grade], target: true, noPool: true, move: id, desc: mv.desc };
}
const TIER_NAMES = ['일반', '에픽', '레전더리'];
// 보상 등급 확률 (%)
const TIER_ODDS = [91.7, 8, 0.3];
const TIER_COLORS = ['#8a8f99', '#9b59d6', '#e8a91c'];
// 뽑기 캐릭터 등급: 코스트 1~2 일반, 3~5 에픽, 8 레전더리 (확률은 임시)
// 뽑기 등급: 코스트로 정해요(lineGrade). 이름·색은 기술 등급과 같아요. odds = 뽑기 확률(%)
const GACHA_GRADES = [
  { name: '일반', cost: '1~2', odds: 50,  color: '#8a8f99' },
  { name: '고급', cost: '3',   odds: 28,  color: '#2e9b4e' },
  { name: '희귀', cost: '4',   odds: 15,  color: '#2f6fd6' },
  { name: '영웅', cost: '5~7', odds: 6.9, color: '#8e3ad1' },
  { name: '전설', cost: '8',   odds: 0.1, color: '#e8731c' },
];
const GACHA_ODDS = GACHA_GRADES.map(g => g.odds);
// ---------- 경쟁전 티어 ----------
// min: 이 점수부터 · gifts: 일반·엔드리스를 시작할 때 받는 선물 상자 수(보상 무작위) · 한 번 오른 티어 아래로는 안 떨어져요(브론즈 제외 바닥)
// 점수: 이기면 +win, 지면 -lose (상대 점수가 높을수록 이길 때 더 받고 질 때 덜 잃어요, step 점수 차마다 1, 최대 ±cap). 친구 대전은 점수 없음, 기록 상대(봇)는 절반
const RANK_TIERS = [
  { name: '브론즈', min: 0, color: '#c07a46', dark: '#6b3d1e', gifts: 0 },
  { name: '실버', min: 300, color: '#b9c4d2', dark: '#5b6676', gifts: 1 },
  { name: '골드', min: 700, color: '#f2c230', dark: '#8a5a00', gifts: 2 },
  { name: '플래티넘', min: 1200, color: '#4fd6c0', dark: '#1d6b62', gifts: 3 },
  { name: '다이아', min: 1800, color: '#6ab4ff', dark: '#24508e', gifts: 4 },
  { name: '마스터', min: 2500, color: '#c58cff', dark: '#5a2a8e', gifts: 5 },
];
const RANK_RULE = { win: 30, lose: 22, step: 25, cap: 10, ghost: 0.5 };
// ---------- 로비 상점 (현금 결제) ----------
// mode: 'test' = 테스트 결제(실제 돈 안 나가고 바로 받음, 개발·확인용) · 'server' = 결제사 결제 → 서버가 영수증을 확인하고 상품을 줘요
// give: t1·t5·t10 뽑기권(1회·5회·10회), stones 강화석(산 사람이 고른 캐릭터 하나). once: 한 번만. tag: 카드 위 작은 띠
// 가격(원)·구성은 여기서만 바꿔요 — 서버도 이 표로 상품과 가격을 확인해요
const SHOP = {
  mode: 'test',
  items: [
    { id: 'first', name: '첫 구매 꾸러미', price: 1200, give: { t10: 1, t1: 5 }, once: true, tag: '1회 한정', icon: 'ticket10' },
    { id: 'tk1x5', name: '1회 뽑기권 5장', price: 1500, give: { t1: 5 }, icon: 'ticket1' },
    { id: 'tk10', name: '10회 뽑기권', price: 3000, give: { t10: 1 }, icon: 'ticket10' },
    { id: 'tk10x5', name: '10회 뽑기권 5장', price: 14000, give: { t10: 5, t1: 5 }, tag: '+1회권 5장', icon: 'ticket10' },
    { id: 'stone100', name: '강화석 100개', price: 4900, give: { stones: 100 }, pick: 'line', icon: 'cs_elec' },
    { id: 'stone500', name: '강화석 500개', price: 19000, give: { stones: 500 }, pick: 'line', tag: '인기', icon: 'cs_elec' },
  ],
};
const shopItem = id => SHOP.items.find(it => it.id === id) || null;
const rankTier = pts => { let t = 0; for (let i = 0; i < RANK_TIERS.length; i++) if ((pts || 0) >= RANK_TIERS[i].min) t = i; return t; };
// 한 판 점수 변화: me·foe = 두 사람 점수, win = 이겼나(null 이면 비김)
function rankDelta(me, foe, win, ghost) {
  const R = RANK_RULE, d = Math.max(-R.cap, Math.min(R.cap, Math.round(((foe || 0) - (me || 0)) / R.step)));
  let v = win == null ? 0 : win ? R.win + d : -Math.max(1, R.lose - d);
  if (ghost) v = Math.round(v * R.ghost);
  const floor = (me || 0) >= RANK_TIERS[1].min ? RANK_TIERS[rankTier(me)].min : 0;   // 오른 티어 바닥 아래로는 안 내려가요
  return Math.max(floor, (me || 0) + v) - (me || 0);
}
const lineGrade = L => L.cost >= 8 ? 4 : L.cost >= 5 ? 3 : L.cost === 4 ? 2 : L.cost === 3 ? 1 : 0;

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
for (const t of ATK_TYPES)
  DICE_FX['f_' + t] = { name: TL`${TYPES[t].name} 축제`, kind: 'field', type: t, desc: TL`양쪽 모두 ${TYPES[t].name} 기술 위력 ×1.5` };
const DICE_MIX = { good: 8, bad: 4, field: 4 };   // 판마다 주사위 16면 구성 (32종 중에서 뽑음)
const DICE_KIND = { good: { name: '좋음', color: '#2c8a4e' }, bad: { name: '나쁨', color: '#c0392b' }, field: { name: '필드', color: '#1f8a99' } };

// 표에 없는 이름('constructor'·'__proto__' 같은)으로 찾으면 늘 '없음'이 되게: 표의 프로토타입을 지워요 (기록을 고친 가짜 판·버그 막기)
for (const t of [TYPES, FORMS, GIMMICKS, ITEMS]) Object.setPrototypeOf(t, null);
if (typeof module !== 'undefined') module.exports = { ...MOVE_DATA, RANK_TIERS, RANK_RULE, SHOP, shopItem, rankTier, rankDelta, ATK_TYPES, BST_RULE, ROLE_W, LINE_LEARN, LINE_MOVES, LINE_W, stageBST, makeStats, ART_LINES, LINE_LIST, DEX_LIST, DEX_NO, DICE_FX, DICE_MIX, DICE_KIND, STATUS, TYPES, STRONG, typeMult, LINES, FORMS, START_UNLOCKED, BIOMES, GIMMICKS, ITEMS, TIER_NAMES, TIER_COLORS, TIER_ODDS, GACHA_ODDS, GACHA_GRADES, lineGrade, NOTE_TIER };
