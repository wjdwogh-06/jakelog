// 엔진 순서 확인(strict 판): 판 기록을 고쳐 만든 가짜 행동이 통하지 않는지 + 층 저장 + 행동 이어 붙이기가 실제 상태와 같은지
// 사용법: node tests/strict.js  → "no errors"
const E = require('../src/engine.js'), D = require('../src/data.js');
const errs = [], fail = m => errs.push(m);
const lines = D.LINE_LIST.filter(L => L.cost <= 3 && L.kind !== 'L').map(L => L.id);
function newStrict(seed, mode = 'classic') { return E.newRun([lines[seed % lines.length], lines[(seed * 7) % lines.length]], seed, mode, { strict: true }); }
// 봇 한 층: 길 고르기 → 층 시작 → 싸우기 → 잡은 것 넣기 → 보상 하나
function floor(run, take = true) {
  if (E.isTransition(run.wave + 1)) { const o = E.biomeOptions(run); E.chooseBiome(run, E.pickBiome(run, o), false); }
  E.startWave(run);
  if (run.kind === 'chest') E.openChest(run);
  let t = 0;
  while (!run.battleOver && !run.over && t++ < 400) { const ev = E.act(run, E.botAction(run)); for (const x of ev) if (x.t === 'learn') E.chooseLearn(run, x.uid, x.move, -1); }
  if (run.over) return;
  while (E.nextCatch(run)) E.addCaught(run, run.party.length < E.BAL.party ? undefined : -1);
  if (run.fled) return;
  const rw = E.genRewards(run); const id = take && rw.find(x => !D.ITEMS[x].target && !x.startsWith('tm_') && x !== 'recall');
  if (id) E.applyItem(run, id); E.rewardDone(run, rw, id || null);
}
// 1) 보상: 보여 준 것만, 한 번만. 리롤 전에는 같은 보상
{
  const run = newStrict(11); floor(run, false);
  // floor() 가 rewardDone 까지 함 → 새 층에서 확인
  if (E.isTransition(run.wave + 1)) { const o = E.biomeOptions(run); E.chooseBiome(run, E.pickBiome(run, o), false); }
  E.startWave(run);
  if (E.genRewards(run).length) fail('싸우는 중에 보상이 나옴');
  const bag0 = run.bag.mcube;
  if (typeof E.applyItem(run, 'mcube') !== 'string' || run.bag.mcube !== bag0) fail('보상 화면이 아닌데 레전더리볼을 받음');
  if (typeof E.buy(run, 'potion', 0) !== 'string') fail('싸우는 중에 상점에서 삼');
  const before = run.wave; E.startWave(run); if (run.wave !== before) fail('싸우는 중에 다음 층으로 감');
  const lv = run.party.map(m => m.moves.join()); const ev = E.act(run, { kind: 'move', i: 0 });
  if (E.chooseLearn(run, run.party[0].uid, 'fire3', 0).length || run.party[0].moves.includes('fire3')) fail('물어보지 않은 기술을 배움');
  void lv; void ev;
  let t = 0; while (!run.battleOver && !run.over && t++ < 400) { const e2 = E.act(run, E.botAction(run)); for (const x of e2) if (x.t === 'learn') E.chooseLearn(run, x.uid, x.move, -1); }
  while (E.nextCatch(run)) E.addCaught(run, -1);
  if (!run.over && !run.fled) {
    const a = E.genRewards(run), b = E.genRewards(run);
    if (JSON.stringify(a) !== JSON.stringify(b)) fail('리롤 없이 보상이 바뀜');
    const notOffered = Object.keys(D.ITEMS).find(id => !a.includes(id) && !D.ITEMS[id].target && !id.startsWith('tm_'));
    if (typeof E.applyItem(run, notOffered) !== 'string') fail('보여 주지 않은 보상을 받음: ' + notOffered);
    const pick = a.find(x => !D.ITEMS[x].target && !x.startsWith('tm_') && x !== 'recall');
    if (pick) {
      if (typeof E.applyItem(run, pick) === 'string') fail('보여 준 보상을 못 받음');
      if (typeof E.applyItem(run, pick) !== 'string') fail('같은 보상을 두 번 받음');
      if (E.reroll(run)) fail('받은 뒤에 리롤');
    }
  }
}
// 2) 볼이 없으면 못 던짐 · 길은 열린 곳만 · 지도 없이 고르기 불가
{
  const run = newStrict(5);
  E.startWave(run); run.bag.mcube = 0;
  const ev = E.act(run, { kind: 'ball', ball: 'mcube' });
  if (!ev.length || ev.some(x => x.t === 'throw')) fail('볼 없이 던짐');
  if (run.bag.mcube !== 0) fail('볼 수가 음수');
  while (run.wave < 10 && !run.over) floor(run);
  if (!run.over && E.isTransition(run.wave + 1)) {
    const o = E.biomeOptions(run), other = D.BIOMES.findIndex((b, i) => !o.includes(i));
    if (E.chooseBiome(run, other, false)) fail('열리지 않은 길로 감');
    if (JSON.stringify(E.biomeOptions(run)) !== JSON.stringify(o)) fail('길 후보가 다시 굴려짐');
    const roll = E.pickBiome(run, o); if (E.pickBiome(run, o) !== roll) fail('룰렛을 다시 굴림');
    const not = o.find(b => b !== roll);
    if (not != null && run.bag.map <= 0 && !(run.scoutW === run.wave && run.scout) && E.chooseBiome(run, not, false)) fail('룰렛과 다른 길을 고름');
  }
}
// 3) 층 저장 + 그 층 행동 이어 붙이기 = 실제 상태 (화면의 이어하기)
{
  let same = 0;
  for (let s = 1; s <= 8; s++) {
    const run = newStrict(100 + s);
    for (let f = 0; f < 6 && !run.over; f++) {
      const snap = E.packRun(run), base = run.rec.length;
      floor(run);
      const r2 = E.unpackRun(snap); E.replayOn(r2, run.rec.slice(base));
      const d = E.runDiff(run, r2); if (d) fail(`판 ${s} ${run.wave}층: 이어 붙인 상태가 다름 (${d})`); else same++;
    }
  }
  console.log('층 저장 + 행동 이어 붙이기', same, '번 같음');
}
// 4) 고친 판 기록: 다시 돌리면 가짜 행동은 효과 없음
{
  const run = newStrict(21); for (let f = 0; f < 3 && !run.over; f++) floor(run);
  const fake = run.rec.slice(); const k = fake.findIndex(r => r[0] === 'rewardDone');
  fake.splice(k, 0, ['applyItem', 'mcube'], ['applyItem', 'mcube'], ['applyItem', 'ticket10']);
  const r2 = E.replayRun(run.recStart, fake);
  if (r2.bag.mcube > run.bag.mcube || (r2.tickets || 0) > (run.tickets || 0)) fail('가짜 보상 기록이 통함');
}
console.log(errs.join('\n') || 'no errors');
