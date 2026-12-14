// 판 행동 기록: 봇이 여러 판을 하면서 (전투·잡기·보상·리롤·상점·선두 바꾸기·지역 고르기·마차·상자)
// 층마다 "기록으로 처음부터 다시 돌린 판"이 지금 판과 똑같은지, 저장했다 불러와도 기록이 이어지는지 확인해요.
// 사용법: node tests/replay.js → "no errors"
const E = require('../src/engine.js'), D = require('../src/data.js');
const errs = [], fail = m => errs.push(m);
const lines = D.LINE_LIST.map(L => L.id);
let checks = 0, acts = 0;
function floor(R, k) {
  if (E.isTransition(R.wave + 1)) {                         // 지역 고르기 (화면의 chooseNextBiome 과 같은 순서)
    const opts = E.biomeOptions(R), scout = opts.length > 1 && R.bag.map <= 0 && E.scoutPick(R);
    if ((R.bag.map > 0 || scout) && opts.length > 1) E.chooseBiome(R, opts[(k + R.wave) % opts.length], !scout);
    else E.chooseBiome(R, E.pickBiome(R, opts), false);
  }
  if (E.playerMon(R).hp <= 0) E.setLead(R, R.party.findIndex(m => m.hp > 0));
  E.startWave(R);
  if (R.kind === 'chest') { E.openChest(R); return; }
  if (R.kind === 'shop') { const s = R.wagon && R.wagon.stock.find(id => E.wagonLeft(R, id) > 0); if (s) E.wagonBuy(R, s, D.ITEMS[s].target ? R.active : null); return; }
  for (let t = 0; t < 200 && !R.over; t++) {
    const ev = E.act(R, E.botAction(R)); acts++;
    for (const x of ev) if (x.t === 'learn' && x.uid != null) E.chooseLearn(R, x.uid, x.move, (k + t) % 5 - 1);   // 기술 4개일 때 배우기 (-1 = 안 배움)
    while (E.nextCatch(R)) E.addCaught(R, R.party.length >= E.BAL.party ? 0 : undefined);
    if (ev.some(x => x.t === 'win' || (x.t === 'caught' && !x.cont) || x.t === 'fled')) break;
  }
  if (R.over) return;
  let rw = E.genRewards(R);
  if ((k + R.wave) % 3 === 0 && E.reroll(R)) rw = E.genRewards(R);
  if ((k + R.wave) % 4 === 0) E.buy(R, R.wave % 2 ? 'cube1' : 'potion', R.active);
  if ((k + R.wave) % 5 === 0) E.setLead(R, (R.active + 1) % R.party.length);
  const id = rw[(k + R.wave) % rw.length];
  if (id) E.applyItem(R, id, D.ITEMS[id].target ? R.active : null);
  E.rewardDone(R, rw, id);
}
for (let k = 0; k < 16; k++) {
  const pick = [lines[(k * 5) % lines.length], lines[(k * 11 + 2) % lines.length]].filter((v, i, a) => a.indexOf(v) === i);
  let R = E.newRun(pick, 500 + k, k % 4 ? 'classic' : 'endless', { shiny: k % 3 ? [] : [pick[0]], askLearn: [true, false, 'good'][k % 3] });
  for (let w = 0; w < 32 && !R.over; w++) {
    try {
      if (w % 5 === 2) E.setLearnMode(R, ['ask', 'auto', 'good'][(k + w) % 3]);   // 설정에서 '새 기술 배울 때'를 바꿈 (층 사이)
      const snap = E.packRun(R), base = R.rec.length;           // 화면처럼: 층 시작 저장 + 그 층 행동만 다시 돌리기 (이어하기·기록 대조)
      floor(R, k);
      { const u = E.unpackRun(snap); u.strict = R.strict; E.replayOn(u, R.rec.slice(base)); const d2 = E.runDiff(R, u); checks++;
        if (d2) { fail(`판${k} ${R.wave}층: 층 저장 + 층 행동으로 다시 돌린 판과 '${d2}' 가 다름`); break; } }
      if (w % 4 === 3) {                                       // 저장 → 불러오기 (이어하기) 뒤에도 기록이 이어져야
        const u = E.unpackRun(E.packRun(R));
        if (!u.rec || u.rec.length !== R.rec.length) fail(`판${k}: 불러온 뒤 기록 길이 ${u.rec && u.rec.length} ≠ ${R.rec.length}`);
        if (u.askLearn !== R.askLearn) fail(`판${k}: 불러온 판의 기술 물어보기(${u.askLearn})가 저장 전(${R.askLearn})과 다름`);
        R = u;
      }
      const again = E.replayRun(R.recStart, R.rec), d = E.runDiff(R, again); checks++;
      if (d) { fail(`판${k} ${R.wave}층 (기록 ${R.rec.length}개): 다시 돌린 판과 '${d}' 가 다름`); break; }
    } catch (e) { fail(`판${k} ${R.wave}층 오류: ${e.stack.split('\n').slice(0, 3).join(' | ')}`); break; }
  }
}
// 기록이 없는 예전 저장은 기록 없이 이어가요
{ const R = E.newRun([1], 9); const o = JSON.parse(E.packRun(R)); delete o.rec; delete o.recStart; const u = E.unpackRun(JSON.stringify(o)); if (!u || u.rec !== null) fail('예전 저장 불러오기'); E.startWave(u); if (u.rec !== null) fail('예전 저장에 기록이 생김'); }
// 기록 중간까지만 다시 돌리기 (버그 재현할 때 그 직전까지)
{ const R = E.newRun([2, 3], 77); E.startWave(R); for (let i = 0; i < 5; i++) E.act(R, E.botAction(R)); const half = E.replayRun(R.recStart, R.rec, 3); if (half.rec.length !== 3) fail('upto'); }
console.log(`판 16개 · 층마다 다시 돌려 비교 ${checks}번 · 행동 ${acts}번`);
if (errs.length) { console.log(errs.slice(0, 20).join('\n')); console.log(errs.length + ' errors'); process.exit(1); }
console.log('no errors');
