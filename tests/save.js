// 판 저장·불러오기 검사: 층 시작 전에 저장한 판을 불러오면, 같은 선택을 했을 때 결과가 완전히 같아야 해요.
// 사용법: node tests/save.js   → 문제가 없으면 "no errors"
const D = require('../src/data.js');
const E = require('../src/engine.js');
const errs = [];

function bestMove(run) {
  const p = E.playerMon(run), e = E.enemyMon(run);
  let bi = 0, bv = -1;
  p.moves.forEach((id, i) => {
    const mv = D.MOVES[id]; if (mv.buff) return;
    const v = mv.pow * mv.acc * D.typeMult(mv.type, E.formOf(e).types);
    if (v > bv) { bv = v; bi = i; }
  });
  return bi;
}
// 층 하나를 봇으로 진행하고, 결과를 글자로 남겨요
function playWave(run, trace) {
  if (E.isTransition(run.wave + 1)) run.nextBiome = E.pickBiome(run, E.biomeOptions(run));
  if (E.playerMon(run).hp <= 0) run.active = run.party.findIndex(m => m.hp > 0);
  E.startWave(run);
  let turns = 0, done = false;
  while (!done && !run.over && turns++ < 300) {
    const e = E.enemyMon(run);
    let a;
    if (run.needSwitch) a = { kind: 'switch', i: run.party.findIndex((m, i) => m.hp > 0 && i !== run.active) };
    else if (run.kind === 'wild' && run.party.length < 6 && e.hp < E.maxHp(e) * 0.5 && run.bag.cube > 0) a = { kind: 'ball', ball: 'cube' };
    else a = { kind: 'move', i: bestMove(run) };
    const ev = E.act(run, a);
    if (ev.some(x => x.t === 'caught')) E.addCaught(run);
    if (ev.some(x => ['win', 'caught', 'fled'].includes(x.t))) done = true;
  }
  if (!run.over) {
    const rw = E.genRewards(run);
    for (const id of rw) { const r = E.applyItem(run, id, D.ITEMS[id].target ? run.active : null); if (typeof r !== 'string') break; }
  }
  trace.push([run.wave, run.biome, run.fx, run.money, run.party.map(m => `${m.formId}:${m.level}:${m.hp}:${m.moves.join('/')}`).join(',')].join('|'));
}

for (const [seed, starters, at] of [[11, [0, 1, 2], 7], [222, [4, 5, 3], 4], [3333, [8, 9, 10], 9], [44444, [0, 2, 5], 2]]) {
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

if (errs.length) { console.log(errs.join('\n')); process.exit(1); }
console.log('저장·불러오기 4판 비교 — no errors');
