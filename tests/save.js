// 판 저장·불러오기 검사: 층 시작 전에 저장한 판을 불러오면, 같은 선택을 했을 때 결과가 완전히 같아야 해요.
// 사용법: node tests/save.js   → 문제가 없으면 "no errors"
const D = require('../src/data.js');
const E = require('../src/engine.js');
const errs = [];

function bestMove(run) {
  const id = E.aiChoice(run, 0, true), ms = E.movesOf(E.playerMon(run));
  return Math.max(0, ms.indexOf(id));
}
// 층 하나를 봇으로 진행하고, 결과를 글자로 남겨요
function playWave(run, trace) {
  if (E.isTransition(run.wave + 1)) run.nextBiome = E.pickBiome(run, E.biomeOptions(run));
  if (E.playerMon(run).hp <= 0) run.active = run.party.findIndex(m => m.hp > 0);
  E.startWave(run);
  let turns = 0, done = false;
  if (run.kind === 'chest') { E.openChest(run); done = true; }
  if (run.kind === 'shop') {   // 돼지마차: 살 수 있는 첫 물건을 하나 사 봐요
    const id = run.wagon.stock.find(x => E.wagonLeft(run, x) > 0 && run.money >= E.wagonPrice(run, x) && !D.ITEMS[x].target && !x.startsWith('ticket'));
    if (id) E.wagonBuy(run, id);
    done = true;
  }
  while (!done && !run.over && turns++ < 300) {
    const e = E.enemyMon(run);
    let a;
    if (run.needSwitch) a = { kind: 'switch', i: run.party.findIndex((m, i) => m.hp > 0 && i !== run.active) };
    else if (run.kind === 'wild' && run.party.length < E.BAL.party && e.hp < E.maxHp(e) * 0.5 && run.bag.cube > 0) a = { kind: 'ball', ball: 'cube' };
    else a = { kind: 'move', i: bestMove(run) };
    const ev = E.act(run, a);
    while (E.nextCatch(run)) E.addCaught(run);
    if (ev.some(x => ['win', 'fled'].includes(x.t) || (x.t === 'caught' && !x.cont))) done = true;
  }
  if (!run.over) {
    const rw = E.genRewards(run);
    for (const id of rw) { const r = E.applyItem(run, id, D.ITEMS[id].target ? run.active : null); if (typeof r !== 'string') break; }
  }
  trace.push([run.wave, run.biome, run.fx, run.money, run.party.map(m => `${m.formId}:${m.level}:${m.hp}:${m.moves.join('/')}`).join(',')].join('|'));
}

for (const [seed, starters, at] of [[11, [1, 2, 3], 7], [222, [12, 11, 39], 2], [3333, [15, 20, 26], 3], [44444, [2, 13, 57], 2]]) {
  const run = E.newRun(starters, seed);
  const a = [], b = [];
  let snap = null;
  for (let k = 0; k < 60 && !run.over; k++) {
    if (run.wave === at - 1 && !snap) {
      snap = E.packRun(run);
      // 저장 → 불러오기 → 다시 저장한 글자가 처음과 같아야 해요
      const again = E.packRun(E.unpackRun(snap));
      if (again !== snap) errs.push(`seed ${seed}: 저장을 두 번 거치면 내용이 달라짐`);
    }
    playWave(run, snap ? a : []);
  }
  if (!snap) { errs.push(`seed ${seed}: ${at}층 전에 판이 끝나 저장 시험을 못 함 (도달 ${run.wave})`); continue; }
  const r2 = E.unpackRun(snap);
  for (let k = 0; k < a.length && !r2.over; k++) playWave(r2, b);
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) { errs.push(`seed ${seed}: 불러온 판이 ${i + 1}번째 층에서 달라짐\n  원래 ${a[i]}\n  불러옴 ${b[i]}`); break; }
  if (a.length !== b.length) errs.push(`seed ${seed}: 진행한 층 수가 다름 ${a.length} vs ${b.length}`);
  // 같은 판에서 새로 만든 몬스터 번호가 겹치지 않아야 해요
  const uids = [...r2.party, ...r2.enemy].map(m => m.uid);
  if (new Set(uids).size !== uids.length) errs.push(`seed ${seed}: 몬스터 번호가 겹침`);
}
// 망가진 저장은 조용히 무시해요
for (const bad of ['', '{', '{"saveV":1,"party":[]}', '{"saveV":1,"party":[{"formId":"999-0"}],"biome":0}', '{"saveV":0,"party":[{"formId":"0-0"}],"biome":0}'])
  if (E.unpackRun(bad) !== null) errs.push(`망가진 저장을 불러옴: ${bad}`);

// 예전 저장(형식 1, 기술 28개 시절)도 불러와서 이어 싸울 수 있어야 해요
for (let seed = 1; seed <= 30; seed++) {
  const r = E.newRun([1, 2, 3], seed * 97); E.startWave(r);
  const o = JSON.parse(E.packRun(r));
  o.saveV = 1;
  for (const k of ['stages', 'field', 'warp', 'fuse', 'turret', 'btl', 'pivot', 'queue']) delete o[k];
  for (const m of [...o.party, ...(o.enemy || [])]) { m.moves = ['fire2', 'water3', 'normal1', 'tackle'].slice(0, 2 + seed % 3); delete m.grow; m.hp = 9999; }
  const u = E.unpackRun(JSON.stringify(o));
  if (!u) { errs.push(`형식 1 저장 ${seed}: 못 불러옴`); continue; }
  const all = [...u.party, ...(u.enemy || [])];
  if (all.some(m => m.hp > E.maxHp(m))) errs.push(`형식 1 저장 ${seed}: 체력이 최대 체력보다 큼`);
  if (all.some(m => m.moves.some(id => !E.gradeOK(m, id)))) errs.push(`형식 1 저장 ${seed}: 레벨에 안 맞는 등급 기술`);
  try {
    for (let t = 0; t < 25 && !u.over; t++) {
      if (u.needSwitch) { const i = u.party.findIndex((m, j) => m.hp > 0 && j !== u.active); if (i < 0) break; E.act(u, { kind: 'switch', i }); continue; }
      for (let k = 0; k < 5 && !E.enemyMon(u); k++) E.startWave(u);   // 특별 층은 건너뛰어요
      E.act(u, E.botAction(u));
    }
  } catch (e) { errs.push(`형식 1 저장 ${seed}: 에러 ${e.stack.split('\n').slice(0, 2).join(' / ')}`); }
}

if (errs.length) { console.log(errs.join('\n')); process.exit(1); }
console.log('저장·불러오기 4판 비교 + 예전 저장 30개 — no errors');
