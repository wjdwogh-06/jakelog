// 엔진 퍼징: 봇이 판을 진행하면서 중간중간 엔진 함수에 무작위·이상한 값(음수·NaN·없는 id·'__proto__' 등)을 섞어 불러요.
// 찾는 것
//  ① 예외(멈춤)  ② 있을 수 없는 값(NaN·음수 돈·체력 넘침·uid 겹침·파티 8마리…)
//  ③ 하면 안 되는 때에 판이 바뀜(공짜 교체·두 번 받기·주사위만 굴리기 등) — 아래 ALLOWED 규칙
//  ④ 기록으로 다시 돌린 판이 다름
// 사용법: node tests/fuzz_engine.js [판 수=60] [씨앗]  → "no errors"
const E = require('../src/engine.js'), D = require('../src/data.js'), G = require('../src/guard.js');
const RUNS = +process.argv[2] || 60, SEED0 = +process.argv[3] || 1;
const found = new Map();   // 같은 종류는 한 번만
const note = (k, m) => { if (!found.has(k)) found.set(k, m); };
let rs = SEED0 >>> 0 || 1;
const R = () => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; return (rs >>> 0) / 4294967296; };
const pick = a => a[Math.floor(R() * a.length)];
const ITEM_IDS = Object.keys(D.ITEMS), MOVE_IDS = Object.keys(D.MOVES);
const WEIRD = [undefined, null, -1, 0, 1, 2, 3, 6, 7, 8, 99, 1e9, -1e9, NaN, Infinity, 0.5, '0', '', 'x', '__proto__', 'constructor', 'toString', 'hasOwnProperty', {}, [], true, false];
const anyItem = () => (R() < 0.7 ? pick(ITEM_IDS) : pick(WEIRD));
const anyIdx = run => (R() < 0.6 ? Math.floor(R() * (run.party.length + 2)) - 1 : pick(WEIRD));
const anyAct = run => pick([
  { kind: 'move', i: Math.floor(R() * 6) - 1 }, { kind: 'move', i: pick(WEIRD) }, { kind: 'switch', i: anyIdx(run) }, { kind: 'switch', i: run.active },
  { kind: 'ball', ball: pick(['cube', 'gcube', 'mcube', '__proto__', 'x']) }, { kind: 'run' }, { kind: pick(WEIRD) }, null, 'move', { kind: 'move' },
]);
// 무작위로 부를 엔진 함수와 인자
const CHAOS = {
  startWave: run => [],
  act: run => [anyAct(run)],
  addCaught: run => [R() < 0.5 ? undefined : anyIdx(run)],
  nextCatch: run => [],
  genRewards: run => [],
  applyItem: run => [anyItem(), anyIdx(run), pick([undefined, 0, 1, 3, 4, -1, NaN]), R() < 0.3 ? pick(MOVE_IDS) : undefined],
  biomeOptions: run => [],
  pickBiome: run => [R() < 0.5 ? [0, 1, 2] : pick([[], [99], ['x'], null])],
  scoutPick: run => [],
  chooseLearn: run => [R() < 0.6 && run.party.length ? pick(run.party).uid : pick(WEIRD), R() < 0.7 ? pick(MOVE_IDS) : pick(WEIRD), pick([0, 1, 3, -1, 4, NaN, undefined]), 'x'],
  setControl: run => [R() < 0.7 ? pick(MOVE_IDS) : pick(WEIRD)],
  rewardDone: run => [R() < 0.5 ? run.offer : pick([[], null, ['mcube']]), R() < 0.5 ? anyItem() : null],
  wagonBuy: run => [anyItem(), anyIdx(run), pick([undefined, 0, 2, -1]), undefined],
  openChest: run => [],
  chooseBiome: run => [R() < 0.5 ? Math.floor(R() * D.BIOMES.length) : pick(WEIRD), R() < 0.5],
  reroll: run => [],
  buy: run => [R() < 0.6 ? pick(['potion', 'gpotion', 'revive', 'salve', 'firstaid', 'cube1']) : anyItem(), anyIdx(run)],
  setLead: run => [anyIdx(run)],
  startGifts: run => [],
};
// 판이 바뀌어도 되는 때 (하면 안 되는 때에 바뀌면 버그·핵 구멍)
const battling = run => run.wave > 0 && !run.battleOver && !run.over;
const ALLOWED = {
  startWave: run => !run.over && (run.wave === 0 || run.battleOver),
  act: (run, [a]) => battling(run) && !E.actBad(run, a),
  addCaught: run => !!run.pendingCatch,
  nextCatch: run => !!(run.caughtQ && run.caughtQ.length) && !battling(run),
  genRewards: run => run.battleOver && !run.over && !run.fled && !run.offerDone && !run.offerUsed && (!run.offer || run.rerollOK),
  applyItem: (run, [id]) => !!(run.offer && run.offer.includes(id)) && !run.offerUsed && !run.offerDone,
  biomeOptions: run => !(run.bOpts && run.bOptsW === run.wave),
  pickBiome: run => run.bPickW !== run.wave,
  scoutPick: run => run.scoutW !== run.wave,
  chooseLearn: (run, [uid, id]) => (run.learnQ || []).some(q => q[0] === uid && q[1] === id),
  setControl: run => { const e = E.enemyMon(run); return !!(e && e.bt && e.bt.ctrl) && battling(run); },
  rewardDone: run => run.battleOver && !run.over && !run.offerDone,
  wagonBuy: run => run.kind === 'shop' && !run.offer && !run.offerDone && !run.over,
  openChest: run => run.kind === 'chest' && run.chest && !run.chest.opened && !run.over,
  chooseBiome: () => true,   // 엔진이 자세히 확인 (strict.js)
  reroll: run => run.battleOver && !run.over && !run.offerUsed && !run.offerDone && !run.fled,
  buy: run => run.battleOver && !run.over && !run.offerDone && !run.fled,
  setLead: (run, [i]) => !battling(run) && !!run.party[i] && run.party[i].hp > 0,
  startGifts: run => run.wave === 0 && !run.giftsDone,
};
// 값 규칙
function badValues(run) {
  const out = [];
  const scan = (o, p, d) => {
    if (d > 7 || !o || typeof o !== 'object') return;
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === 'number' && !Number.isFinite(v)) out.push(`${p}${k}=${v}`);
      else if (v && typeof v === 'object' && k !== 'rec' && k !== 'recStart' && k !== 'log') scan(v, p + k + '.', d + 1);
    }
  };
  scan({ party: run.party, enemy: run.enemy, bag: run.bag, money: run.money, perks: run.perks, stages: run.stages, wave: run.wave, active: run.active, ei: run.ei }, '', 0);
  if (!Number.isInteger(run.money) || run.money < 0) out.push('money=' + run.money);
  for (const [k, v] of Object.entries(run.bag || {})) if (!Number.isInteger(v) || v < 0) out.push(`bag.${k}=${v}`);
  if (run.party.length > E.BAL.party) out.push('party=' + run.party.length);
  if (!run.party.length) out.push('파티 0마리');
  const uids = run.party.map(m => m.uid); if (new Set(uids).size !== uids.length) out.push('uid 겹침');
  if (!run.party[run.active]) out.push('active=' + run.active);
  for (const m of run.party) {
    if (m.hp > E.maxHp(m)) out.push(`${m.formId} hp ${m.hp}>${E.maxHp(m)}`);
    if (m.hp < 0) out.push(`${m.formId} hp ${m.hp}`);
    if (!m.moves.length || m.moves.length > 4 || m.moves.some(id => !D.MOVES[id] && id !== 'struggle')) out.push(`${m.formId} moves ${m.moves}`);
    if (!Number.isInteger(m.level) || m.level < 1 || m.level > E.BAL.levelCap) out.push(`${m.formId} level ${m.level}`);
    for (const [k, n] of Object.entries(m.held || {})) if (!D.ITEMS[k] || !Number.isInteger(n) || n < 0) out.push(`${m.formId} held ${k}=${n}`);
  }
  const g = G.checkRun(JSON.parse(E.packRun(run)));
  if (g.length) out.push('값 검사: ' + g.slice(0, 3).join(' / '));
  return out;
}
// 봇의 정상 진행 한 걸음
function legit(run) {
  if (run.pendingCatch) return ['addCaught', [run.party.length < E.BAL.party ? undefined : -1]];
  if (battling(run)) {
    if (run.learnQ && run.learnQ.length) { const q = run.learnQ[0]; return ['chooseLearn', [q[0], q[1], R() < 0.5 ? -1 : Math.floor(R() * 4)]]; }
    return ['act', [E.botAction(run)]];
  }
  if (run.wave === 0) { if (!run.giftsDone && R() < 0.5) return ['startGifts', []]; return ['startWave', []]; }
  if (run.caughtQ && run.caughtQ.length) return ['nextCatch', []];
  if (run.kind === 'chest' && run.chest && !run.chest.opened) return ['openChest', []];
  if (!run.fled && !run.offerDone) {
    if (!run.offer) return ['genRewards', []];
    if (!run.offerUsed) { const id = run.offer.find(x => !D.ITEMS[x].target && !x.startsWith('tm_') && x !== 'recall'); if (id && R() < 0.8) return ['applyItem', [id]]; }
    return ['rewardDone', [run.offer, null]];
  }
  if (E.isTransition(run.wave + 1) && run.bOptsW !== run.wave) return ['biomeOptions', []];
  if (E.isTransition(run.wave + 1) && run.bPickW !== run.wave) return ['pickBiome', [run.bOpts]];
  if (E.isTransition(run.wave + 1) && run.nextBiome == null) return ['chooseBiome', [run.bPick, false]];
  return ['startWave', []];
}
const MODES = ['classic', 'endless', 'ranked'];
const lines = D.LINE_LIST.filter(L => L.cost <= 4).map(L => L.id);
let calls = 0, chaos = 0, changedOk = 0, waves = 0, maxW = 0;
const t0 = Date.now();
for (let n = 0; n < RUNS; n++) {
  const mode = MODES[n % 3], picks = [pick(lines), pick(lines)].filter((v, i, a) => a.indexOf(v) === i);
  const run = E.newRun(picks, (SEED0 * 7919 + n * 104729) >>> 0, mode, { strict: true, askLearn: R() < 0.5, gifts: mode === 'ranked' ? 0 : Math.floor(R() * 6), giftTier: Math.floor(R() * 6), shiny: R() < 0.3 ? picks : [], awake: R() < 0.3 ? picks : [] });
  let steps = 0;
  while (!run.over && steps++ < 2500 && run.wave < 40) {
    const isChaos = R() < 0.3, [name, args] = isChaos ? (() => { const f = pick(Object.keys(CHAOS)); return [f, CHAOS[f](run)]; })() : legit(run);
    const before = E.packRun(run), allowed = ALLOWED[name] ? ALLOWED[name](run, args) : true, snap = JSON.stringify(args, (k, v) => (v === undefined ? '§u' : Number.isNaN(v) ? '§nan' : v));
    let res;
    try { res = E[name](run, ...args); }
    catch (e) { note('throw:' + name + ':' + e.message.slice(0, 40), `${name}(${snap}) → 예외 ${e.message} @${run.wave}층 ${run.kind}`); break; }
    calls++; if (isChaos) chaos++;
    const after = E.packRun(run), changed = before !== after;
    if (changed && !allowed) {
      const a = JSON.parse(before), b = JSON.parse(after), keys = Object.keys(b).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]) && k !== 'rec');
      if (keys.length) note('change:' + name + ':' + keys.slice(0, 3).join(','), `${name}(${snap.slice(0, 120)}) 는 지금 하면 안 되는데 판이 바뀜: ${keys.slice(0, 6).join(', ')} @${run.wave}층 ${run.kind} battleOver=${run.battleOver}`);
    } else if (changed) changedOk++;
    const bad = badValues(run);
    if (bad.length) { note('value:' + name + ':' + bad[0].replace(/[0-9.-]+/g, '#').slice(0, 40), `${name}(${snap.slice(0, 120)}) 뒤 이상한 값: ${bad.slice(0, 4).join(' · ')} @${run.wave}층 ${run.kind}`); break; }
    void res;
  }
  waves += run.wave; maxW = Math.max(maxW, run.wave);
  // 기록으로 다시 돌리면 같은 판
  try { const r2 = E.replayRun(run.recStart, run.rec), d = E.runDiff(run, r2); if (d) note('replay:' + d, `판 ${n}(${mode}) 다시 돌린 판이 다름: ${d} (행동 ${run.rec.length}개)`); }
  catch (e) { note('replaythrow', `판 ${n} 다시 돌리다 예외 ${e.message}`); }
}
console.log(`판 ${RUNS} · 부른 함수 ${calls} (무작위 ${chaos}) · 평균 ${(waves / RUNS).toFixed(1)}층 · 최고 ${maxW}층 · ${((Date.now() - t0) / 1000).toFixed(1)}초`);
console.log([...found.values()].join('\n') || 'no errors');
