// ===== 도트로그 엔진 (화면과 분리된 게임 규칙) =====
const ENGINE_DATA = (typeof module !== 'undefined') ? require('./data.js') : null;
const D = ENGINE_DATA || { ATK_TYPES, DICE_FX, DICE_MIX, DICE_KIND, STATUS, STATUS_BY_TYPE, TYPES, STRONG, typeMult, MOVES, LINES, FORMS, START_UNLOCKED, BIOMES, TRAINERS, ITEMS, TIER_ODDS };

const BAL = {
  maxWave: 200, startLevel: 5, budget: 10, party: 6, levelCap: 999,
  wildLevel: w => Math.max(2, Math.round(1 + w * 1.05 + w * w * 0.0006)),
  trained: 1.1, enemyScale: w => 1 + Math.min(w, 200) * 0.0022 + Math.max(0, w - 200) * 0.004,
  bossHp: w => Math.min(2.6, 1.3 + w / 60), finalHp: 2.6, endlessBossHp: w => 2.6 + (w - 200) / 100,
  xpNeed: L => 6 * L + 6,
  stageExp: [40, 65, 90], singleExp: 75, legendExp: 110,
  benchShare: 0.5,
  money: w => 15 + w * 3,
  rerollCost: (w, n) => (10 + 2 * w) * (1 + n),
  interestCap: w => 60 + w * 12,
  shinyRate: 0.001,   // 색이 다른 형태(관상용)가 나올 확률 0.1%
  price: { potion: w => 25 + 2 * w, gpotion: w => 45 + 3 * w, revive: w => 60 + 4 * w, salve: w => 20 + w, firstaid: w => 40 + 2 * w, cube1: w => 10 + w },
  catchBase: [0.6, 0.42, 0.28], catchSingle: 0.32, catchLegend: 0.08,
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

// ---------- 몬스터 ----------
let UID = 1;
function learnset(form) {
  const L = form.line >= 0 ? D.LINES[form.line] : { types: form.types, role: 'bal' };
  const [t1, t2] = L.types;
  const buff = (L.role === 'tank' || L.role === 'bulk') ? 'guard' : 'focus';
  return [[1, 'tackle'], [1, t1 + '1'], [7, buff], [14, t1 + '2'], [20, t2 ? t2 + '2' : 'slam'], [28, t1 + '3'], [38, t2 ? t2 + '3' : 'slam']];
}
const moveValue = id => D.MOVES[id].buff ? 60 : D.MOVES[id].pow;
// 새 기술을 배운다. 칸이 차 있으면 가장 약한 공격기를 잊는다. 배웠으면 잊은 기술 id(또는 true) 반환
function learnMove(mon, id) {
  if (mon.moves.includes(id)) return false;
  if (mon.moves.length < 4) { mon.moves.push(id); return true; }
  let wi = 0;
  mon.moves.forEach((m, i) => { if (moveValue(m) < moveValue(mon.moves[wi])) wi = i; });
  if (moveValue(mon.moves[wi]) >= moveValue(id)) return false;
  const old = mon.moves[wi]; mon.moves[wi] = id; return old;
}
function newMon(formId, level, opts = {}) {
  const form = D.FORMS[formId];
  const mon = { uid: UID++, formId, level, xp: 0, moves: [], held: {}, hpMul: opts.hpMul || 1, boss: !!opts.boss, hp: 0, shiny: !!opts.shiny };
  for (const [lv, id] of learnset(form)) if (lv <= level) learnMove(mon, id);
  if (opts.moves) mon.moves = opts.moves.slice();
  mon.hp = maxHp(mon);
  return mon;
}
const formOf = m => D.FORMS[m.formId];
function maxHp(m) {
  const b = formOf(m).base.hp;
  return Math.floor((Math.floor(b * 2 * m.level / 100) + m.level + 20) * m.hpMul * (m.trained ? BAL.trained : 1));
}
function stat(m, key, stages) {
  const b = formOf(m).base[key];
  let v = Math.floor(b * 2 * m.level / 100) + 5;
  const h = m.held;
  const bonus = { atk: 'ring', def: 'cloak', spd: 'feather' }[key];
  v *= 1 + 0.1 * (h[bonus] || 0) + 0.2 * (h.legend || 0);
  if (m.boss) v *= 1.1;
  if (key === 'atk' && m.status === 'brn') v *= 0.7;
  if (key === 'spd' && m.status === 'par') v *= 0.5;
  if (m.scale) v *= m.scale;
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
function newRun(lineIds, seed, mode = 'classic') {
  const rng = mulberry32(seed || (Date.now() & 0xffffffff));
  const party = lineIds.map(id => { const m = newMon(D.LINES[id].forms[0].id, BAL.startLevel, { shiny: rng() < BAL.shinyRate }); m.trained = true; m.hp = maxHp(m); return m; });
  return { rng, seed, mode, wave: 0, party, active: 0, money: 100, bag: { cube: 5, gcube: 0, mcube: 0, map: 0 }, perks: {}, biome: 0, path: [0], nextBiome: null,
    rerolls: 0, enemy: [], ei: 0, kind: 'wild', stages: [{}, {}], log: [], over: false, won: false, caughtLines: [],
    die: buildDie(rng), face: 0, fx: null, fxFree: 0 };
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
  const B = D.BIOMES[run.biome], out = [];
  for (const [id, p] of B.next) if (p >= 1 || run.rng() < p) out.push(id);
  if (!out.length) out.push(B.next[0][0]);
  return out;
}
const pickBiome = (run, opts) => opts[Math.floor(run.rng() * opts.length)];
const isTransition = w => w > 1 && (w - 1) % 10 === 0;
const waveKind = (w, mode = 'classic') => (mode === 'classic' ? w === BAL.maxWave : w % 50 === 0) ? 'final' : w % 10 === 0 ? 'boss' : w % 10 === 5 ? 'trainer' : 'wild';
const alive = run => run.party.filter(m => m.hp > 0);

const TIER_W = { c: 10, u: 4, r: 1.5, s: 0.3 };
function biomeEntries(biome, w, tiers = 'curs') {
  const out = [];
  for (const t of tiers) for (const id of biome.pool[t] || []) {
    let wt = TIER_W[t];
    if (t === 's') wt = w >= 21 ? (biome.rare ? 0.8 : 0.3) : 0;
    if (wt > 0) out.push({ id, wt });
  }
  return out;
}
function chooseLine(rng, biome, w, tiers, filter) {
  let pool = biomeEntries(biome, w, tiers).filter(e => !filter || filter(D.LINES[e.id]));
  if (!pool.length) pool = biomeEntries(biome, w, 'cur');
  return D.LINES[wpick(rng, pool, e => e.wt).id];
}
function startWave(run) {
  run.wave++;
  run.rerolls = 0;
  const w = run.wave, rng = run.rng;
  const ev = [];
  if (isTransition(w)) {
    if (run.nextBiome == null) run.nextBiome = pickBiome(run, biomeOptions(run));
    run.biome = run.nextBiome; run.nextBiome = null; run.path.push(run.biome);
    for (const m of run.party) { m.hp = maxHp(m); m.status = null; m.sleep = 0; }
    ev.push({ t: 'biome', id: run.biome, name: D.BIOMES[run.biome].name, rare: !!D.BIOMES[run.biome].rare });
  }
  const biome = curBiome(run);
  rollDie(run);
  run.fxFree = fx(run, 'reroll') ? 1 : 0;
  run.kind = waveKind(w, run.mode);
  run.battleOver = false;
  run.stages = [{}, {}];
  run.ei = 0;
  run.berryUsed = {}; run.bandUsed = {}; run.transUsed = {}; run.turn = 0;
  run.needSwitch = false;
  if (playerMon(run).hp <= 0) run.active = Math.max(0, run.party.findIndex(m => m.hp > 0));
  const L = Math.max(2, BAL.wildLevel(w) + (fx(run, 'weak') ? -3 : fx(run, 'strong') ? 3 : 0));
  if (run.kind === 'wild') {
    const lineId = chooseLine(rng, biome, w).id;
    const lv = L + Math.floor(rng() * 3) - 1;
    run.enemy = [newMon(wildForm(lineId, lv), lv, { shiny: rng() < BAL.shinyRate })];
    ev.push({ t: 'msg', text: `야생 ${formOf(run.enemy[0]).name}(이)가 나타났다!` });
  } else if (run.kind === 'trainer') {
    const n = w < 15 ? 2 : 3;
    run.trainer = pick(rng, D.TRAINERS);
    run.enemy = [];
    for (let i = 0; i < n; i++) {
      const lv = L + Math.floor(rng() * 3) - 1;
      const tl = lv + (w >= 15 ? 1 : 0), tm = newMon(wildForm(chooseLine(rng, biome, w, 'cu').id, tl), tl, { shiny: rng() < BAL.shinyRate }); tm.trained = true; tm.hp = maxHp(tm);
      run.enemy.push(tm);
    }
    ev.push({ t: 'msg', text: `${run.trainer}이(가) 승부를 걸어왔다!` });
  } else if (run.kind === 'boss') {
    const line = chooseLine(rng, biome, w, 'curs', x => x.kind === '3' || x.kind === '1' || (x.kind === 'L' && biome.rare && w >= 30));
    const lv = L + 2;
    const nat = D.FORMS[wildForm(line.id, lv)].stage;
    const f = line.forms[Math.min(line.forms.length - 1, nat + (w >= 20 ? 1 : 0))];
    run.enemy = [newMon(f.id, lv, { hpMul: BAL.bossHp(w), boss: true, shiny: rng() < BAL.shinyRate })];
    ev.push({ t: 'msg', text: `${biome.name}의 주인 ${f.name}이(가) 길을 막는다!` });
  } else {
    run.enemy = [newMon('boss', L + 6, { hpMul: run.mode === 'classic' ? BAL.finalHp : BAL.endlessBossHp(w), boss: true, moves: ['elec3', 'shadow3', 'focus', 'slam'] })];
    ev.push({ t: 'msg', text: run.mode === 'classic' ? `최종보스 ${D.FORMS.boss.name}가 화면을 뒤덮는다!` : `${w}층의 대형 보스 ${D.FORMS.boss.name}가 나타났다!` });
  }
  for (const m of run.enemy) { m.scale = BAL.enemyScale(w); }
  ev.push({ t: 'dice', face: run.face, fx: run.fx });
  if (fx(run, 'fresh')) {
    for (const m of run.party) if (m.hp > 0) { m.hp = Math.min(maxHp(m), m.hp + Math.ceil(maxHp(m) * 0.3)); m.status = null; m.sleep = 0; }
    const a = playerMon(run); ev.push({ t: 'heal', side: 0, hp: a.hp, max: maxHp(a), text: '상쾌한 바람! 파티 전원이 기운을 차렸다.' });
  }
  if (fx(run, 'cursed') && !playerMon(run).status) inflict(run, playerMon(run), 0, 'psn', ev);
  return ev;
}

// ---------- 전투 ----------
const enemyMon = run => run.enemy[run.ei];
const playerMon = run => run.party[run.active];

function calcDamage(run, att, def, move, as, ds) {
  const rng = run.rng;
  const A = stat(att, 'atk', run.stages[as]), Df = stat(def, 'def', run.stages[ds]);
  const base = ((2 * att.level / 5 + 2) * move.pow * A / Df) / 50 + 2;
  const stab = formOf(att).types.includes(move.type) ? 1.5 : 1;
  const eff = effMult(run, move.type, formOf(def).types);
  const crit = rng() < 1 / 16 + 0.08 * (att.held.glasses || 0) + (as === 0 && fx(run, 'crit') ? 0.25 : 0);
  const ts = att.held['ts_' + move.type] ? 1.5 : 1;
  let dice = 1;
  if (as === 0 && fx(run, 'rage')) dice *= 1.3;
  if (ds === 0 && fx(run, 'wall')) dice *= 0.7;
  if (fx(run, 'glass')) dice *= 1.5;
  if (run.fx && D.DICE_FX[run.fx].type === move.type) dice *= 1.5;
  const dmg = Math.max(1, Math.floor(base * stab * eff * ts * dice * (crit ? 1.5 : 1) * (0.85 + rng() * 0.15)));
  return { dmg, eff, crit };
}

function useMove(run, side, moveId, ev) {
  const att = side === 0 ? playerMon(run) : enemyMon(run);
  const def = side === 0 ? enemyMon(run) : playerMon(run);
  const move = D.MOVES[moveId];
  const who = (side === 1 && run.kind === 'wild') ? `야생 ${formOf(att).name}` : formOf(att).name;
  if (att.status === 'slp') {
    if (att.sleep > 0) { att.sleep--; ev.push({ t: 'msg', text: `${who}은(는) 쿨쿨 자고 있다…` }); return; }
    att.status = null; ev.push({ t: 'status', side, st: null, text: `${who}은(는) 잠에서 깼다!` });
  }
  if (att.status === 'par' && run.rng() < 0.25) { ev.push({ t: 'msg', text: `${who}은(는) 몸이 저려서 움직일 수 없다!` }); return; }
  ev.push({ t: 'use', side, text: `${who}의 ${move.name}!`, move: moveId });
  if (run.rng() * 100 >= move.acc - (side === 0 && fx(run, 'dark') ? 20 : 0)) { ev.push({ t: 'miss', side: 1 - side }); ev.push({ t: 'msg', text: '하지만 빗나갔다!' }); return; }
  if (move.buff) {
    const st = run.stages[side];
    if ((st[move.buff] || 0) >= 3) { ev.push({ t: 'msg', text: '더 이상 오르지 않는다!' }); return; }
    st[move.buff] = (st[move.buff] || 0) + 1;
    ev.push({ t: 'buff', side, text: `${formOf(att).name}의 ${move.buff === 'atk' ? '공격' : '방어'}이(가) 올랐다!` });
    return;
  }
  if (def.held.stealth && run.rng() < 0.1 * def.held.stealth) { ev.push({ t: 'miss', side: 1 - side }); ev.push({ t: 'msg', text: `${formOf(def).name}은(는) 은신망토로 몸을 숨겼다!` }); return; }
  let { dmg, eff, crit } = calcDamage(run, att, def, move, side, 1 - side);
  const ds = 1 - side, key = def.uid;
  if (def.held.transcend && dmg >= def.hp && !run.transUsed[key]) {
    dmg = Math.max(0, def.hp - 1); run.transUsed[key] = true;
    ev.push({ t: 'msg', text: `${formOf(def).name}은(는) 초월자의 힘으로 버텼다!` });
  }
  if (def.held.band && def.hp === maxHp(def) && dmg >= def.hp && !run.bandUsed[key]) {
    dmg = def.hp - 1; run.bandUsed[key] = true;
    ev.push({ t: 'msg', text: `${formOf(def).name}은(는) 버팀띠로 버텼다!` });
  }
  dmg = Math.min(dmg, def.hp);
  def.hp -= dmg;
  ev.push({ t: 'hit', side: ds, dmg, eff, crit, hp: def.hp, max: maxHp(def) });
  if (crit) ev.push({ t: 'msg', text: '급소에 맞았다!' });
  const stT = D.STATUS_BY_TYPE[move.type];
  if (stT && def.hp > 0 && !def.status && run.rng() < [0, 0.1, 0.15, 0.2][+moveId.slice(-1)] ) inflict(run, def, ds, stT, ev);
  if (eff > 1) ev.push({ t: 'msg', text: '효과가 굉장했다!' });
  else if (eff < 1) ev.push({ t: 'msg', text: '효과가 별로인 듯하다…' });
  if (def.held.thorn && dmg > 0 && att.hp > 0) {
    const rd = Math.min(att.hp, Math.max(1, Math.floor(dmg * 0.15 * def.held.thorn)));
    att.hp -= rd; ev.push({ t: 'msg', text: `${formOf(att).name}은(는) 가시 조끼에 찔렸다!` });
    ev.push({ t: 'hit', side, dmg: rd, eff: 1, crit: false, hp: att.hp, max: maxHp(att) });
  }
  if (att.held.echo && def.hp > 0 && att.hp > 0 && run.rng() < 0.25 * att.held.echo) {
    const ed = Math.min(def.hp, Math.max(1, Math.floor(calcDamage(run, att, def, move, side, ds).dmg / 2)));
    def.hp -= ed; ev.push({ t: 'msg', text: '메아리 장갑으로 한 번 더!' });
    ev.push({ t: 'hit', side: ds, dmg: ed, eff, crit: false, hp: def.hp, max: maxHp(def) });
  }
  if (att.held.fang && dmg > 0 && att.hp > 0) {
    const h = Math.min(maxHp(att) - att.hp, Math.max(1, Math.floor(dmg * 0.1 * att.held.fang)));
    if (h > 0) { att.hp += h; ev.push({ t: 'heal', side, hp: att.hp, max: maxHp(att), text: `${formOf(att).name}은(는) 체력을 흡수했다!` }); }
  }
  if (side === 0 && fx(run, 'vamp') && dmg > 0 && att.hp > 0 && att.hp < maxHp(att)) {
    const h = Math.min(maxHp(att) - att.hp, Math.max(1, Math.floor(dmg * 0.25)));
    att.hp += h; ev.push({ t: 'heal', side, hp: att.hp, max: maxHp(att), text: `흡혈의 밤! ${formOf(att).name}은(는) 체력을 빨아들였다.` });
  }
  if (def.hp > 0 && def.held.berry && def.hp <= maxHp(def) / 2 && !run.berryUsed[key]) {
    run.berryUsed[key] = true;
    def.hp = Math.min(maxHp(def), def.hp + Math.floor(maxHp(def) * 0.25 * def.held.berry));
    ev.push({ t: 'heal', side: ds, hp: def.hp, max: maxHp(def), text: `${formOf(def).name}은(는) 생명열매를 먹었다!` });
  }
}

function inflict(run, m, side, st, ev) {
  if (side === 0 && fx(run, 'immune')) return;
  m.status = st; m.sleep = st === 'slp' ? 1 + Math.floor(run.rng() * 3) : 0;
  const nm = (side === 1 && run.kind === 'wild' ? '야생 ' : '') + formOf(m).name;
  const txt = { psn: `${nm}은(는) 독에 걸렸다!`, brn: `${nm}은(는) 화상을 입었다!`, par: `${nm}은(는) 마비되었다!`, slp: `${nm}은(는) 잠들어 버렸다!` }[st];
  ev.push({ t: 'status', side, st, text: txt });
}
// 턴이 끝날 때 독·화상 피해
function endOfTurn(run, ev) {
  if (run.battleOver || run.over) return;
  for (const side of [0, 1]) {
    const m = side === 0 ? playerMon(run) : enemyMon(run);
    if (!m || m.hp <= 0 || (m.status !== 'psn' && m.status !== 'brn')) continue;
    const d = Math.min(m.hp, Math.max(1, Math.floor(maxHp(m) / (m.status === 'psn' ? 8 : 16))));
    m.hp -= d;
    ev.push({ t: 'msg', text: `${formOf(m).name}은(는) ${m.status === 'psn' ? '독' : '화상'} 때문에 아파한다!` });
    ev.push({ t: 'hit', side, dmg: d, eff: 1, crit: false, hp: m.hp, max: maxHp(m), dot: m.status });
  }
  for (const [side, on, txt] of [[0, fx(run, 'spring'), '회복의 샘'], [1, fx(run, 'regen'), '적 재생']]) {
    const m = side === 0 ? playerMon(run) : enemyMon(run);
    if (!on || !m || m.hp <= 0 || m.hp >= maxHp(m)) continue;
    m.hp = Math.min(maxHp(m), m.hp + Math.max(1, Math.floor(maxHp(m) * 0.06)));
    ev.push({ t: 'heal', side, hp: m.hp, max: maxHp(m), text: `${txt}! ${formOf(m).name}의 체력이 조금 회복됐다.` });
  }
  if (enemyMon(run).hp <= 0) onEnemyFaint(run, ev);
  if (playerMon(run).hp <= 0 && !run.over) onPlayerFaint(run, ev);
}
function enemyChoice(run) {
  const e = enemyMon(run), p = playerMon(run), rng = run.rng;
  const buffs = e.moves.filter(m => D.MOVES[m].buff);
  if (buffs.length && rng() < 0.15 && (run.stages[1][D.MOVES[buffs[0]].buff] || 0) < 2) return buffs[0];
  const atks = e.moves.filter(m => !D.MOVES[m].buff);
  if (rng() < 0.25) return pick(rng, atks);
  let best = atks[0], bv = -1;
  for (const id of atks) {
    const mv = D.MOVES[id];
    const v = mv.pow * mv.acc * effMult(run, mv.type, formOf(p).types) * (formOf(e).types.includes(mv.type) ? 1.5 : 1);
    if (v > bv) { bv = v; best = id; }
  }
  return best;
}

function gainXp(run, mon, amount, ev) {
  mon.xp += amount;
  while (mon.xp >= BAL.xpNeed(mon.level) && mon.level < BAL.levelCap) {
    mon.xp -= BAL.xpNeed(mon.level);
    const before = maxHp(mon);
    mon.level++;
    if (mon.hp > 0) mon.hp += maxHp(mon) - before;
    ev.push({ t: 'level', uid: mon.uid, text: `${formOf(mon).name}의 레벨이 ${mon.level}(으)로 올랐다!` });
    for (const [lv, id] of learnset(formOf(mon))) {
      if (lv !== mon.level) continue;
      const r = learnMove(mon, id);
      if (r) ev.push({ t: 'msg', text: `${formOf(mon).name}은(는) ${D.MOVES[id].name}을(를) 배웠다!` + (r !== true ? ` (${D.MOVES[r].name} 잊음)` : '') });
    }
  }
}
function expValue(mon) {
  const f = formOf(mon);
  if (f.line < 0) return 200;
  const L = D.LINES[f.line];
  return L.kind === 'L' ? BAL.legendExp : L.kind === '1' ? BAL.singleExp : BAL.stageExp[Math.min(2, f.stage + (L.kind === '2' ? 1 : 0))];
}
function onEnemyFaint(run, ev) {
  const e = enemyMon(run);
  ev.push({ t: 'faint', side: 1, text: `${run.kind === 'wild' ? '야생 ' : ''}${formOf(e).name}은(는) 쓰러졌다!` });
  const mult = run.kind === 'wild' ? 1 : run.kind === 'trainer' ? 1.3 : 1.8;
  const base = expValue(e) * (e.level + 4) / 5 * mult;
  for (const m of run.party) {
    if (m.hp <= 0) continue;
    let x = base * (m === playerMon(run) ? 1 : BAL.benchShare) * (1 + 0.1 * (run.perks.expboost || 0)) * (fx(run, 'xp') ? 2 : 1);
    if (m.level < e.level) x *= Math.min(2.5, 1 + 0.12 * (e.level - m.level));
    if (m.level > e.level + 4) x = 0;
    else if (m.level > e.level + 2) x *= 0.25;
    x = Math.max(1, Math.floor(x));
    if (m === playerMon(run)) ev.push({ t: 'msg', text: `${formOf(m).name}은(는) 경험치 ${x}을(를) 얻었다!` });
    gainXp(run, m, x, ev);
  }
  ev.push({ t: 'xp' });
  if (run.ei + 1 < run.enemy.length) {
    run.ei++;
    run.stages[1] = {}; run.turn = 0;
    ev.push({ t: 'send', side: 1, text: `${run.trainer}은(는) ${formOf(enemyMon(run)).name}을(를) 내보냈다!` });
  } else winBattle(run, ev);
}
function winBattle(run, ev) {
  const coins = run.party.reduce((a, m) => a + (m.held.coin || 0), 0);
  const mult = { wild: 1, trainer: 2.5, boss: 3, final: 5 }[run.kind];
  const money = fx(run, 'poor') ? 0 : Math.floor(BAL.money(run.wave) * mult * (1 + 0.25 * Math.min(3, coins)) * (fx(run, 'gold') ? 2 : 1));
  run.money += money;
  ev.push({ t: 'win', money, text: `승리! ${money}원을 얻었다.` });
  battleEndPerks(run, ev);
  checkEvolutions(run, ev);
  run.battleOver = true;
  if (run.kind === 'final' && run.mode === 'classic') { run.over = true; run.won = true; ev.push({ t: 'victory' }); }
}
function battleEndPerks(run, ev) {
  const P = run.perks;
  if (P.lunch) {
    for (const m of run.party) if (m.hp > 0) m.hp = Math.min(maxHp(m), m.hp + Math.ceil(maxHp(m) * 0.1 * P.lunch));
    const a = playerMon(run);
    ev.push({ t: 'heal', side: 0, hp: Math.max(0, a.hp), max: maxHp(a), text: `따뜻한 도시락을 나눠 먹었다! (전원 체력 +${10 * P.lunch}%)` });
  }
  const rate = 5 * (P.piggy1 || 0) + 10 * (P.piggy2 || 0) + 15 * (P.piggy3 || 0);
  if (rate) {
    const cap = BAL.interestCap(run.wave), raw = Math.floor(run.money * rate / 100), it = Math.min(raw, cap);
    if (it > 0) { run.money += it; ev.push({ t: 'msg', text: `이자 ${rate}% · ${it}원이 들어왔다!${raw > cap ? ' (한도)' : ''}` }); }
  }
}
function checkEvolutions(run, ev) {
  for (const m of run.party) {
    while (canEvolve(m)) {
      const from = formOf(m).name, fromId = m.formId;
      const nf = evolve(m);
      ev.push({ t: 'evolve', uid: m.uid, from: fromId, to: nf.id, text: `${from}은(는) ${nf.name}(으)로 진화했다!` });
    }
  }
}
function onPlayerFaint(run, ev) {
  ev.push({ t: 'faint', side: 0, text: `${formOf(playerMon(run)).name}은(는) 쓰러졌다!` });
  if (!alive(run).length) { run.over = true; ev.push({ t: 'lose' }); }
  else { run.needSwitch = true; ev.push({ t: 'needSwitch' }); }
}

// action: {kind:'move', i} | {kind:'switch', i} | {kind:'ball', ball} | {kind:'run'}
function act(run, action) {
  const ev = [];
  const p = playerMon(run), e = enemyMon(run);
  run.stagesUsed = true;
  const enemyTurn = () => {
    if (enemyMon(run).hp <= 0 || playerMon(run).hp <= 0) return;
    useMove(run, 1, enemyChoice(run), ev);
    if (enemyMon(run).hp <= 0) onEnemyFaint(run, ev);
    if (playerMon(run).hp <= 0 && !run.over) onPlayerFaint(run, ev);
    if (!run.needSwitch) endOfTurn(run, ev);
  };
  if (action.kind === 'switch') {
    const forced = run.needSwitch;
    run.needSwitch = false;
    run.active = action.i; run.stages[0] = {};
    ev.push({ t: 'send', side: 0, text: `가랏, ${formOf(playerMon(run)).name}!` });
    if (!forced && run.turn > 0) enemyTurn();
    else if (!forced) ev.push({ t: 'msg', text: '(첫 턴 교체는 공짜!)' });
    run.turn++;
    return ev;
  }
  if (action.kind === 'run') {
    ev.push({ t: 'msg', text: '무사히 도망쳤다!' });
    ev.push({ t: 'fled' }); run.battleOver = true;
    return ev;
  }
  if (action.kind === 'ball' && fx(run, 'noball')) { ev.push({ t: 'msg', text: '주사위 효과 [볼 금지]! 이번 층은 볼을 던질 수 없다.' }); return ev; }
  if (action.kind === 'ball') {
    const b = action.ball;
    run.turn++;
    run.bag[b]--;
    ev.push({ t: 'throw', ball: b, text: `${{ cube: '일반볼', gcube: '에픽볼', mcube: '레전더리볼' }[b]}을 던졌다!` });
    const f = formOf(e), L = D.LINES[f.line];
    let base = L.kind === 'L' ? BAL.catchLegend : L.kind === '1' ? BAL.catchSingle : BAL.catchBase[f.stage];
    const stB = e.status === 'slp' || e.status === 'par' ? 1.5 : e.status ? 1.2 : 1;
    const chance = b === 'mcube' ? 0.99 : Math.min(1, base * (1 - 0.75 * e.hp / maxHp(e)) * (b === 'gcube' ? 2 : 1) * stB * (fx(run, 'catch') ? 2 : 1) + 0.03);
    const ok = run.rng() < chance;
    const shakes = ok ? 3 : Math.min(2, Math.floor(run.rng() * 3 * chance + chance * 2));
    ev.push({ t: 'shake', n: shakes, ok });
    if (ok) {
      ev.push({ t: 'caught', text: `${f.name}을(를) 잡았다!`, line: f.line, formId: f.id });
      e.xp = 0; e.held = {}; e.trained = true; e.hp = Math.min(maxHp(e), e.hp + Math.floor(maxHp(e) * 0.1));
      run.caughtLines.push(f.line);
      run.pendingCatch = e; e.status = null; e.sleep = 0; run.battleOver = true;
      battleEndPerks(run, ev);
      checkEvolutions(run, ev);
    } else {
      ev.push({ t: 'msg', text: '앗! 볼에서 빠져나왔다!' });
      enemyTurn();
    }
    return ev;
  }
  run.turn++;
  // 기술
  const myMove = p.moves[action.i];
  const eMove = enemyChoice(run);
  const ps = stat(p, 'spd', run.stages[0]), es = stat(e, 'spd', run.stages[1]);
  const sneak = p.held.sneaker || 0;
  const playerFirst = fx(run, 'swift') ? true : fx(run, 'slow') ? false : (sneak && run.rng() < 0.2 * sneak) || ps > es || (ps === es && run.rng() < 0.5);
  const order = playerFirst ? [0, 1] : [1, 0];
  for (const side of order) {
    if (playerMon(run).hp <= 0 || enemyMon(run).hp <= 0) break;
    useMove(run, side, side === 0 ? myMove : eMove, ev);
    if (side === 0 && fx(run, 'combo') && !D.MOVES[myMove].buff && enemyMon(run).hp > 0 && playerMon(run).hp > 0 && run.rng() < 0.3) {
      ev.push({ t: 'msg', text: '주사위 효과 [연속 공격]! 한 번 더!' });
      useMove(run, 0, myMove, ev);
    }
    let stop = false;
    if (enemyMon(run).hp <= 0) { onEnemyFaint(run, ev); stop = true; }
    if (playerMon(run).hp <= 0 && !run.over) { onPlayerFaint(run, ev); stop = true; }
    if (stop) break;
  }
  if (!run.needSwitch && playerMon(run).hp > 0 && enemyMon(run).hp > 0) endOfTurn(run, ev);
  return ev;
}
function addCaught(run, replaceIdx) {
  const m = run.pendingCatch; run.pendingCatch = null;
  if (!m) return;
  if (run.party.length < BAL.party) run.party.push(m);
  else if (replaceIdx != null && replaceIdx >= 0) run.party[replaceIdx] = m;
}

// ---------- 보상 ----------
function tierOdds(run) {
  const o = (D.TIER_ODDS || [91.7, 8, 0.3]), lk = fx(run, 'lucky') ? 3 : 1;
  const leg = (o[2] + 0.2 * ((run.perks && run.perks.clover) || 0)) * lk, ep = o[1] * lk;
  return [100 - ep - leg, ep, leg];
}
function rollTier(run) {
  const r = run.rng() * 100, o = tierOdds(run);
  return r < o[2] ? 2 : r < o[2] + o[1] ? 1 : 0;
}
function rewardCount(run) { return Math.max(2, 3 + Math.min(3, run.perks.basket || 0) + (fx(run, 'bonus') ? 1 : 0) - (fx(run, 'stingy') ? 1 : 0)); }
// 지금 쓸 대상이 없는 회복 도구는 보상에 안 나와요 (예: 상태이상이 없는데 만능 연고)
const NEEDS = {
  salve: m => m.hp > 0 && m.status, firstaid: m => m.hp > 0 && m.status, revive: m => m.hp <= 0,
  potion: m => m.hp > 0 && m.hp < maxHp(m), gpotion: m => m.hp > 0 && m.hp < maxHp(m), spotion: m => m.hp > 0 && m.hp < maxHp(m),
  rest: m => m.hp > 0 && m.hp < maxHp(m), fullheal: m => m.hp > 0 && m.hp < maxHp(m),
};
function itemAvailable(run, id) {
  const it = D.ITEMS[id];
  if (it.noPool) return false;
  if (it.party && (run.perks[id] || 0) >= it.party) return false;
  if (NEEDS[id] && !run.party.some(NEEDS[id])) return false;
  return true;
}
function genRewards(run) {
  const out = [], n = rewardCount(run);
  const hurt = run.party.some(m => m.hp < maxHp(m) / 2), dead = run.party.some(m => m.hp <= 0);
  const TS = D.ATK_TYPES;
  for (let i = 0; i < n; i++) {
    const tier = i === 0 && run.wave % 10 === 0 ? 2 : rollTier(run);
    const taken = id => out.includes(id) || (id === 'tstone' && out.some(o => o.startsWith('ts_')));
    let pool = Object.keys(D.ITEMS).filter(id => D.ITEMS[id].tier === tier && itemAvailable(run, id) && !taken(id));
    if (!pool.length) pool = Object.keys(D.ITEMS).filter(id => D.ITEMS[id].tier === 0 && itemAvailable(run, id) && !taken(id));
    let id = wpick(run.rng, pool, id => (['potion', 'gpotion', 'spotion'].includes(id)) && hurt ? 2 : id === 'revive' && dead ? 3 : 1);
    if (id === 'tstone') id = 'ts_' + pick(run.rng, TS);
    out.push(id);
  }
  return out;
}
function shopPrice(run, kind) {
  const w = run.wave, disc = 1 - 0.2 * (run.perks.coupon || 0);
  const base = kind === 'reroll' ? BAL.rerollCost(w, run.rerolls) : (BAL.price[kind] || BAL.price.cube1)(w);
  return Math.max(1, Math.round(base * disc));
}
// 아이템 적용. 실패하면 사유 문자열 반환
function applyItem(run, id, idx) {
  const it = D.ITEMS[id], m = idx != null ? run.party[idx] : null, ev = [];
  if (id === 'cube5') { run.bag.cube += 5; return ev; }
  if (id === 'cube1') { run.bag.cube += 1; return ev; }
  if (id === 'gcube3') { run.bag.gcube += 3; return ev; }
  if (id === 'mcube') { run.bag.mcube += 1; return ev; }
  if (id === 'map') { run.bag.map += 1; return ev; }
  if (id === 'freeroll') { run.perks.freeroll = (run.perks.freeroll || 0) + 1; return ev; }
  if (id.startsWith('ticket')) { const n = +id.slice(6); run.tickets = (run.tickets || 0) + n; ev.push({ t: 'ticket', id, n }); return ev; }
  if (id === 'firstaid') { for (const x of run.party) { x.status = null; x.sleep = 0; } return ev; }
  if (id === 'fullheal') { for (const x of run.party) if (x.hp > 0) x.hp = maxHp(x); return ev; }
  if (id === 'rest') { for (const x of run.party) if (x.hp > 0) x.hp = Math.min(maxHp(x), x.hp + Math.ceil(maxHp(x) / 4)); return ev; }
  if (id === 'pouch') { run.money += 40 + run.wave * 6; return ev; }
  if (id === 'nugget') { run.money += 120 + run.wave * 18; return ev; }
  if (it.party) {
    if ((run.perks[id] || 0) >= it.party) return '더 이상 겹칠 수 없어요';
    run.perks[id] = (run.perks[id] || 0) + 1; return ev;
  }
  if (!m) return '대상을 골라야 해요';
  if (it.held) {
    if ((m.held[id] || 0) >= it.held) return '더 이상 겹칠 수 없어요';
    m.held[id] = (m.held[id] || 0) + 1; return ev;
  }
  const heal = { potion: 0.3, gpotion: 0.6, spotion: 1 }[id];
  if (heal) {
    if (m.hp <= 0) return '기절한 동료에겐 못 써요';
    if (m.hp >= maxHp(m)) return '이미 체력이 가득해요';
    m.hp = Math.min(maxHp(m), m.hp + Math.ceil(maxHp(m) * heal)); return ev;
  }
  if (id === 'salve') { if (!m.status) return '상태이상이 없어요'; m.status = null; m.sleep = 0; return ev; }
  if (id === 'revive') { if (m.hp > 0) return '기절한 동료에게만 써요'; m.hp = Math.floor(maxHp(m) / 2); return ev; }
  if (id === 'candy' || id === 'candybag') {
    for (let i = 0; i < (id === 'candy' ? 1 : 3); i++) gainXp(run, m, BAL.xpNeed(m.level) - m.xp, ev);
    checkEvolutions(run, ev); return ev;
  }
  if (id === 'stone') {
    if (!nextForm(m)) return '더 진화하지 않아요';
    const from = formOf(m).name, fromId = m.formId, nf = evolve(m);
    ev.push({ t: 'evolve', uid: m.uid, from: fromId, to: nf.id, text: `${from}은(는) ${nf.name}(으)로 진화했다!` });
    return ev;
  }
  if (id === 'book') {
    const t = formOf(m).types[0] + '3';
    if (m.moves.includes(t)) return '이미 알고 있어요';
    const r = learnMove(m, t);
    if (!r) return '배울 수 없어요';
    ev.push({ t: 'msg', text: `${formOf(m).name}은(는) ${D.MOVES[t].name}을(를) 배웠다!` }); return ev;
  }
  return ev;
}

// ---------- 판 저장 · 불러오기 ----------
// 층을 시작하기 직전에 저장해요. 불러오면 같은 난수 상태에서 그 층을 다시 시작해요.
const SAVE_VER = 1;
function packRun(run) {
  const o = JSON.parse(JSON.stringify(run));
  o.rngState = run.rng.state(); o.saveV = SAVE_VER;
  return JSON.stringify(o);
}
function unpackRun(str) {
  let o;
  try { o = JSON.parse(str); } catch (e) { return null; }
  if (!o || o.saveV !== SAVE_VER || !Array.isArray(o.party) || !o.party.length) return null;
  const mons = [...o.party, ...(o.enemy || [])];
  if (mons.some(m => !D.FORMS[m.formId]) || !D.BIOMES[o.biome]) return null;   // 캐릭터·지역 목록이 바뀐 옛 저장
  // 기존 단일형이 중간 진화가 되어 최대 체력이 줄어든 저장도 안전하게 이어간다.
  for (const m of mons) if (m.hp > maxHp(m)) m.hp = maxHp(m);
  o.rng = mulberry32(o.rngState); delete o.rngState; delete o.saveV;
  UID = Math.max(UID, ...mons.map(m => m.uid || 0)) + 1;
  return o;
}

const ENGINE = { BAL, packRun, unpackRun, mulberry32, newMon, maxHp, stat, formOf, learnset, nextForm, newRun, startWave, act, addCaught,
  genRewards, applyItem, shopPrice, rewardCount, tierOdds, effMult, rollDie, buildDie, curBiome, biomeOptions, pickBiome, isTransition, waveKind, alive, enemyMon, playerMon, checkEvolutions, typeMult: D.typeMult };
if (typeof module !== 'undefined') module.exports = ENGINE;
