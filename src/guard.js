// ===== 값 검사: 버그·치트 감지와 자동 복구 =====
if (typeof TL === 'undefined' && typeof require !== 'undefined') require('./i18n.js');   // node(서버·테스트): 한국어 그대로
// 저장된 기록(meta)과 판(run)에 있을 수 없는 값이 있으면 고치고, 무엇을 고쳤는지 돌려줘요.
// - 버그로 생긴 값: 숫자가 아님(NaN), 음수 돈·체력, 사라진 캐릭터·기술 번호, 잘못된 목록 모양
// - 손으로 바꾼 티가 나는 값: 최대치를 크게 넘는 체력, 말이 안 되는 레벨·뽑기권·강화석·층수
// 고친 내용은 화면이 오류 기록(DotSafe)에 'bug' 로 남겨요. 저장 조작 자체는 DotSafe 의 서명이 잡아요.
const GUARD = (() => {
  const DD = (typeof module !== 'undefined') ? require('./data.js') : D;
  const EE = (typeof module !== 'undefined') ? require('./engine.js') : ENGINE;
  const LIM = { tickets: 9999, shards: 999999, stone: 999999, runs: 999999, money: 999999999, bag: 9999, held: 999 };
  const fin = v => typeof v === 'number' && isFinite(v);
  function fixer(out, where) {
    // 숫자 하나: 범위 밖이거나 숫자가 아니면 고치고 기록
    const num = (o, k, lo, hi, def, label) => {
      const v = o[k];
      if (!fin(v)) { if (v !== undefined) out.push(`${where}${label || k}: ${String(v).slice(0, 20)} → ${def}`); o[k] = def; return; }
      const r = Math.max(lo, Math.min(hi, Math.round(v)));
      if (r !== v) { out.push(`${where}${label || k}: ${v} → ${r}`); o[k] = r; }
    };
    const arr = (o, k, ok, label) => {
      if (!Array.isArray(o[k])) { if (o[k] !== undefined) out.push(TL`${where}${label || k}: 목록이 아님`); o[k] = []; return; }
      const a = o[k].filter((v, i, s) => ok(v) && s.indexOf(v) === i);
      if (a.length !== o[k].length) { out.push(TL`${where}${label || k}: ${o[k].length - a.length}개 정리`); o[k] = a; }
    };
    const bag = (o, k, hi) => {
      if (!o[k] || typeof o[k] !== 'object' || Array.isArray(o[k])) { if (o[k] !== undefined) out.push(TL`${where}${k}: 모양이 이상함`); o[k] = {}; return; }
      for (const j of Object.keys(o[k])) if (typeof o[k][j] === 'number' || o[k][j] == null) num(o[k], j, 0, hi, 0, `${k}.${j}`);
    };
    return { num, arr, bag };
  }
  // 영구 기록 (도감·스타터·뽑기권·강화석·최고 층)
  function checkMeta(meta) {
    const out = [], F = fixer(out, TS('기록 ')), okL = id => !!DD.LINES[id], okF = id => !!DD.FORMS[id];
    if (!meta || typeof meta !== 'object') return [TS('기록 전체가 이상함')];
    for (const k of ['unlocked', 'shinyOpen', 'shinyOn', 'artGot', 'sparkOpen', 'awakeOpen']) F.arr(meta, k, okL);
    if (meta.awake3Open !== undefined) F.arr(meta, 'awake3Open', id => okL(id) && DD.LINES[id].kind === 'L');   // 전설 세 번째 패시브
    for (const k of ['seen', 'caught']) F.arr(meta, k, okF);
    F.arr(meta, 'biomes', id => fin(id) && !!DD.BIOMES[id]);
    F.num(meta, 'best', 0, EE.BAL.maxWave, 0); F.num(meta, 'bestEndless', 0, 999999, 0);
    F.num(meta, 'runs', 0, LIM.runs, 0); F.num(meta, 'wins', 0, LIM.runs, 0); F.num(meta, 'shards', 0, LIM.shards, 0);
    if (meta.wins > meta.runs) { out.push(TL`기록 wins ${meta.wins} > runs ${meta.runs}`); meta.wins = meta.runs; }
    F.bag(meta, 'tickets', LIM.tickets); for (const t of ['t1', 't5', 't10']) F.num(meta.tickets, t, 0, LIM.tickets, 0, 'tickets.' + t);
    F.bag(meta, 'stones', LIM.stone);
    for (const k of Object.keys(meta.stones)) if (!okL(+k)) { delete meta.stones[k]; out.push(TL`기록 stones.${k}: 없는 캐릭터`); }
    meta.shinyOn = meta.shinyOn.filter(id => meta.shinyOpen.includes(id) || meta.sparkOpen.includes(id));
    if (!meta.shinyLv || typeof meta.shinyLv !== 'object' || Array.isArray(meta.shinyLv)) meta.shinyLv = {};
    for (const k of Object.keys(meta.shinyLv)) if (!okL(+k) || ![1, 2].includes(meta.shinyLv[k])) { delete meta.shinyLv[k]; out.push(TL`기록 shinyLv.${k}: 이상한 값`); }
    // 씨앗·순번 (뽑기·판 씨앗) · 경쟁전 점수(서버가 정하고 여기엔 보여 주기용으로만)
    F.num(meta, 'gs', 1, 4294967295, 1); F.num(meta, 'gn', 0, 1e9, 0); F.num(meta, 'rs', 0, 1e9, 0);
    if (meta.rank != null) {
      if (typeof meta.rank !== 'object' || Array.isArray(meta.rank)) { out.push(TS('기록 rank: 모양이 이상함')); meta.rank = null; }
      else { F.num(meta.rank, 'pts', 0, 99999, 0, 'rank.pts'); F.num(meta.rank, 'w', 0, LIM.runs, 0, 'rank.w'); F.num(meta.rank, 'l', 0, LIM.runs, 0, 'rank.l'); }
    }
    return out;
  }
  // 진행 중인 판 (파티·돈·가방·층)
  function checkRun(run) {
    const out = [], F = fixer(out, TS('판 '));
    if (!run || typeof run !== 'object' || !Array.isArray(run.party)) return [TS('판 전체가 이상함')];
    const before = run.party.length;
    run.party = run.party.filter(m => m && DD.FORMS[m.formId]);
    if (run.party.length !== before) out.push(TL`판 파티: 없는 캐릭터 ${before - run.party.length}마리 뺌`);
    if (run.party.length > EE.BAL.party) { out.push(TL`판 파티 ${run.party.length}마리 → ${EE.BAL.party}`); run.party.length = EE.BAL.party; }
    run.party.forEach((m, i) => checkMon(m, F, TL`파티${i + 1}.`, out));
    const uids = run.party.map(m => m.uid); if (new Set(uids).size !== uids.length) out.push(TS('판 파티: 같은 번호(uid)의 캐릭터가 둘 (복사 흔적)'));
    if (Array.isArray(run.enemy)) run.enemy = run.enemy.filter(m => m && DD.FORMS[m.formId]);
    F.num(run, 'money', 0, LIM.money, 0);
    F.num(run, 'wave', 0, run.mode === 'classic' ? EE.BAL.maxWave : run.mode === 'ranked' ? EE.BAL.ranked.maxWave : 999999, 0);
    F.num(run, 'active', 0, Math.max(0, run.party.length - 1), 0);
    if (!DD.BIOMES[run.biome]) { out.push(TL`판 biome ${run.biome} → 0`); run.biome = 0; }
    F.bag(run, 'bag', LIM.bag);
    return out;
  }
  function checkMon(m, F, p, out) {
    F.num(m, 'level', 1, EE.BAL.levelCap, 1, p + 'level');
    F.num(m, 'xp', 0, 1e12, 0, p + 'xp');
    if (m.shiny === true) m.shiny = 2; else if (m.shiny !== undefined) F.num(m, 'shiny', 0, 2, 0, p + 'shiny');
    if (!fin(m.hpMul) || m.hpMul <= 0 || m.hpMul > 20) { out.push(`${p}hpMul ${m.hpMul} → 1`); m.hpMul = 1; }
    if (!Array.isArray(m.moves)) { out.push(TL`${p}moves: 목록이 아님`); m.moves = []; }
    const mv = m.moves.filter(id => DD.MOVES[id] || id === 'struggle').slice(0, 4);   // 같은 기술 두 칸은 변신 기술로 생길 수 있어 그대로
    if (mv.length !== m.moves.length) { out.push(TL`${p}moves: ${m.moves.length - mv.length}개 정리`); m.moves = mv; }
    if (!m.held || typeof m.held !== 'object') m.held = {};
    for (const k of Object.keys(m.held)) if (typeof m.held[k] === 'number' || m.held[k] == null) F.num(m.held, k, 0, LIM.held, 0, p + 'held.' + k);
    let mx = 0; try { mx = EE.maxHp(m); } catch (e) {}
    if (fin(mx) && mx > 0) {
      if (!fin(m.hp) || m.hp < 0) { out.push(`${p}hp ${m.hp} → 0`); m.hp = 0; }
      else if (m.hp > mx * 2) { out.push(TL`${p}hp ${m.hp} > 최대 ${mx}의 2배 → ${mx}`); m.hp = mx; }   // 잠깐 최대치를 넘는 건 정상(최대 체력이 줄어든 직후), 2배는 말이 안 됨
      else if (m.hp !== Math.round(m.hp)) m.hp = Math.round(m.hp);
    }
  }
  return { checkMeta, checkRun, LIM };
})();
if (typeof module !== 'undefined') module.exports = GUARD;
