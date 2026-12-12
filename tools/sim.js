// 자동 플레이 봇으로 밸런스 확인 (일반 모드 200층 기준)
// 사용법: node tools/sim.js
const D = require('../src/data.js');
const E = require('../src/engine.js');

function bestMoveIdx(run) {
  const p = E.playerMon(run), e = E.enemyMon(run);
  let bi = 0, bv = -1;
  p.moves.forEach((id, i) => {
    const mv = D.MOVES[id];
    if (mv.buff) return;
    const v = mv.pow * mv.acc * D.typeMult(mv.type, E.formOf(e).types) * (E.formOf(p).types.includes(mv.type) ? 1.5 : 1);
    if (v > bv) { bv = v; bi = i; }
  });
  return bi;
}
function bestSwitch(run) {
  const e = E.enemyMon(run);
  let bi = -1, bv = -1;
  run.party.forEach((m, i) => {
    if (m.hp <= 0 || i === run.active) return;
    const v = m.level * 10 + m.hp / E.maxHp(m) * 20 + Math.max(...E.formOf(m).types.map(t => D.typeMult(t, E.formOf(e).types))) * 30;
    if (v > bv) { bv = v; bi = i; }
  });
  return bi;
}
function playRun(seed, starters, opts = {}) {
  const run = E.newRun(starters, seed);
  while (!run.over) {
    E.startWave(run);
    let turns = 0, done = false;
    while (!done && !run.over && turns < 300) {
      turns++;
      let action;
      if (run.needSwitch) action = { kind: 'switch', i: bestSwitch(run) };
      else if (run.turn === 0 && opts.lead !== false) {
        const e = E.enemyMon(run), cur = E.playerMon(run);
        const sc = m => m.hp <= 0 ? -1 : Math.max(...E.formOf(m).types.map(t => D.typeMult(t, E.formOf(e).types))) / Math.max(...E.formOf(e).types.map(t => D.typeMult(t, E.formOf(m).types))) + m.level / 100;
        const bi = run.party.reduce((b, m, i) => sc(m) > sc(run.party[b]) ? i : b, run.active);
        action = bi !== run.active ? { kind: 'switch', i: bi } : { kind: 'move', i: bestMoveIdx(run) };
      }
      else {
        const e = E.enemyMon(run);
        const ratio = e.hp / E.maxHp(e);
        if (opts.catch && run.kind === 'wild' && run.party.length < 6 && ratio < 0.5 && run.bag.cube > 0) action = { kind: 'ball', ball: 'cube' };
        else action = { kind: 'move', i: bestMoveIdx(run) };
      }
      const ev = E.act(run, action);
      if (ev.some(x => x.t === 'win' || x.t === 'caught' || x.t === 'fled')) done = true;
      if (ev.some(x => x.t === 'caught')) E.addCaught(run);
    }
    if (run.over) break;
    // 보상: 간단한 휴리스틱
    const rw = E.genRewards(run);
    const prio = ['fullheal', 'revive', 'spotion', 'stone', 'candybag', 'legend', 'ring', 'fang', 'candy', 'potion', 'gpotion', 'firstaid', 'salve', 'rest', 'cloak', 'feather', 'band', 'berry', 'book', 'charm', 'mcube', 'gcube3', 'cube5', 'coin', 'pouch'];
    rw.sort((a, b) => prio.indexOf(a) - prio.indexOf(b));
    for (const id of rw) {
      // 대상: 가장 약한 동료(회복류) 또는 활성 몬스터
      let idx = null;
      if (D.ITEMS[id].target) {
        if (id === 'revive') idx = run.party.findIndex(m => m.hp <= 0);
        else if (id === 'potion' || id === 'spotion') {
          let lo = 2; run.party.forEach((m, i) => { const r = m.hp / E.maxHp(m); if (m.hp > 0 && r < lo) { lo = r; idx = i; } });
        } else idx = run.active;
        if (idx == null || idx < 0) continue;
      }
      const r = E.applyItem(run, id, idx);
      if (typeof r !== 'string') break;
    }
    // 돈으로 회복약 구매
    for (const m of run.party) {
      const price = E.BAL.price.potion(run.wave);
      if (m.hp > 0 && m.hp < E.maxHp(m) * 0.5 && run.money >= price) { run.money -= price; E.applyItem(run, 'potion', run.party.indexOf(m)); }
    }
    if (E.playerMon(run).hp <= 0) run.active = run.party.findIndex(m => m.hp > 0);
  }
  return { wave: run.wave, won: run.won, lv: run.party.map(m => m.level), forms: run.party.map(m => E.formOf(m).name) };
}

for (const [label, st, opts] of [
  ['삐삐컴·불꽃용사·양말도적 (잡기X)', [0, 1, 2], {}],
  ['삐삐컴·불꽃용사·양말도적 (잡기O)', [0, 1, 2], { catch: true }],
  ['뱀파이어·모험가·유자공작 (잡기O)', [4, 5, 3], { catch: true }],
  ['아이스크림·토스트 (잡기O)', [7, 6], { catch: true }],
]) {
  const res = [];
  for (let s = 1; s <= 120; s++) res.push(playRun(s * 7919, st, opts));
  const waves = res.map(r => r.wave).sort((a, b) => a - b);
  const wins = res.filter(r => r.won).length;
  const q = p => waves[Math.floor(p * (waves.length - 1))];
  console.log(`${label}: 클리어 ${(wins / res.length * 100).toFixed(1)}% | 도달 웨이브 25%:${q(0.25)} 중앙:${q(0.5)} 75%:${q(0.75)}`);
  const sample = res.find(r => r.wave > 30) || res[0];
  console.log('   예시 파티:', sample.forms.join(','), sample.lv.join(','), 'wave', sample.wave);
}
