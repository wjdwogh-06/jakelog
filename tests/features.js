// 새 시스템 검사: 특별 층(돼지마차·보물상자), 야생 무리, 기술 노트, 강화석, 이로치 시작
// 사용법: node tests/features.js   → 문제가 없으면 "no errors"
const D = require('../src/data.js');
const E = require('../src/engine.js');
const errs = [];
const fail = m => errs.push(m);

// 1) 특별 층·무리가 정해진 확률 근처로 나오고, 상태가 올바른지
const cnt = { shop: 0, chest: 0, group: 0, wild21: 0, sizes: {} };
for (let s = 1; s <= 400; s++) {
  const r = E.newRun([0, 1, 2], s * 131);
  for (let w = 0; w < 60; w++) {
    E.startWave(r);
    if (r.kind === 'shop') { cnt.shop++; if (r.enemy.length || !r.wagon || !r.wagon.stock.length || r.fx) fail(`돼지마차 층 상태 이상 (${r.wave}층)`); if (r.wave === 1) fail('1층에 돼지마차'); }
    else if (r.kind === 'chest') {
      cnt.chest++;
      if (!r.chest || !(r.chest.gold > 0) || r.fx) fail(`보물상자 층 상태 이상 (${r.wave}층)`);
      const before = r.money; E.openChest(r);
      if (r.money - before !== r.chest.gold) fail('보물상자 돈이 안 맞음');
      if (E.openChest(r).length || r.money - before !== r.chest.gold) fail('보물상자를 두 번 열 수 있음');
      const rw = E.genRewards(r);
      if (r.chest.grade === 2 && D.ITEMS[rw[0]].tier !== 2) fail('황금 상자 층인데 첫 보상이 레전더리가 아님');
      if (r.chest.grade === 1 && D.ITEMS[rw[0]].tier < 1) fail('은 상자 층인데 첫 보상이 에픽 미만');
    } else if (r.kind === 'wild') {
      if (r.wave >= 21) cnt.wild21++;
      if (r.group) { cnt.group++; cnt.sizes[r.group] = (cnt.sizes[r.group] || 0) + 1; if (r.wave < 21) fail('21층 전에 무리'); if (r.enemy.length !== r.group || r.group > 7) fail('무리 마릿수 이상'); }
    }
    r.party.forEach(m => m.hp = E.maxHp(m));
  }
}
const total = 400 * 59;   // 1층 빼고
if (cnt.shop < total * 0.0002 || cnt.shop > total * 0.003) fail(`돼지마차 빈도 이상: ${cnt.shop}/${total}`);
if (cnt.chest < total * 0.002 || cnt.chest > total * 0.009) fail(`보물상자 빈도 이상: ${cnt.chest}/${total}`);
const gr = cnt.group / cnt.wild21;
if (gr < 0.035 || gr > 0.065) fail(`무리 빈도 이상: ${(gr * 100).toFixed(1)}%`);
if (!((cnt.sizes[2] || 0) > (cnt.sizes[3] || 0) && (cnt.sizes[3] || 0) > (cnt.sizes[5] || 0))) fail('무리 마릿수 분포 이상 ' + JSON.stringify(cnt.sizes));

// 2) 기술 노트: 등급 ↔ 보상 등급, 배울 수 있는 기술만, 잊을 기술 자리
for (const id of Object.keys(D.MOVES)) {
  const mv = D.MOVES[id]; if (mv.hidden) continue;
  const it = D.ITEMS['tm_' + id];
  if (!it) { fail('기술 노트 없음 ' + id); continue; }
  if (it.tier !== D.NOTE_TIER[mv.grade]) fail('기술 노트 등급 이상 ' + id);
}
const nr = E.newRun([0, 1, 2], 99); nr.party.forEach(m => { m.level = 55; m.hp = E.maxHp(m); });
for (const t of [0, 1, 2]) for (const id of E.noteCands(nr, t)) if (!nr.party.some(m => !E.noteWhy(m, id))) fail('아무도 못 배우는 노트 후보 ' + id);
for (let s = 0; s < 300; s++) for (const id of E.genRewards(nr)) if (id.startsWith('tm_') && !nr.party.some(m => !E.noteWhy(m, id.slice(3)))) fail('배울 사람 없는 노트 보상 ' + id);
const lm = nr.party[0]; lm.moves = ['tackle', 'elec1', 'metal1', 'normal1'];
const nid = E.noteCands(nr, 1).find(x => !E.noteWhy(lm, x));
if (typeof E.applyItem(nr, 'tm_' + nid, 0) !== 'string') fail('기술이 4개인데 잊을 기술 없이 배움');
const lr = E.applyItem(nr, 'tm_' + nid, 0, 2);
if (typeof lr === 'string' || lm.moves[2] !== nid) fail('기술 노트로 못 배움: ' + lr);
if (typeof E.applyItem(nr, 'tm_' + nid, 0, 1) !== 'string') fail('이미 아는 기술을 또 배움');
const legendNote = Object.keys(D.MOVES).find(id => D.MOVES[id].grade === 'legend' && !D.MOVES[id].hidden);
lm.level = 99; if (!E.noteWhy(lm, legendNote)) fail('전설 캐릭터가 아닌데 전설 기술 노트를 배울 수 있음');

// 3) 돼지마차: 9개 한도·겹치기 한도·못 쓰면 돈 안 받음·할인
const wr = E.newRun([0, 1, 2], 7); wr.wave = 50; wr.money = 1e7; wr.party.forEach(m => m.hp = E.maxHp(m));
wr.wagon = { bought: {}, stock: ['ring', 'lunch', 'potion', 'mcube', 'piggy1', 'coupon', 'ticket1', 'stone'] };
for (let i = 0; i < 12; i++) E.wagonBuy(wr, 'ring', i % wr.party.length);
if (wr.wagon.bought.ring !== 9) fail('공격반지 9개 한도 ' + wr.wagon.bought.ring);
for (let i = 0; i < 5; i++) E.wagonBuy(wr, 'lunch');
if (wr.perks.lunch !== 3 || E.wagonLeft(wr, 'lunch') !== 0) fail('도시락 겹치기 한도 ' + wr.perks.lunch);
let m0 = wr.money; if (typeof E.wagonBuy(wr, 'potion', 0) !== 'string' || wr.money !== m0) fail('체력이 가득한데 상처약을 팔고 돈을 받음');
E.wagonBuy(wr, 'piggy1'); if (E.wagonLeft(wr, 'piggy1') !== 0) fail('저금통은 한 번만');
const p0 = E.wagonPrice(wr, 'mcube'); E.wagonBuy(wr, 'coupon'); if (!(E.wagonPrice(wr, 'mcube') < p0)) fail('할인 쿠폰이 돼지마차에 안 먹음');
m0 = wr.money; wr.money = E.wagonPrice(wr, 'mcube') - 1; if (typeof E.wagonBuy(wr, 'mcube') !== 'string') fail('돈이 모자라도 팔림'); wr.money = m0;
for (const id of wr.wagon.stock) { const left = E.wagonLeft(wr, id); if (!(left >= 0 && left <= 9 && Number.isInteger(left))) fail(`남은 개수 이상 ${id}=${left}`); }
if (!(E.wagonPrice(wr, 'mcube') > E.wagonPrice(wr, 'ring'))) fail('레전더리가 일반보다 싸요');

// 4) 무리: 앞의 하나를 잡으면 다음이 나오고, 잡은 동료는 전투 뒤 차례로 들어가요
const gr2 = E.newRun([0, 1, 2], 1234); gr2.wave = 31; E.BAL.group.rate = 1;
E.startWave(gr2); E.BAL.group.rate = 0.05;
if (gr2.kind === 'wild' && gr2.group >= 2) {
  gr2.bag.mcube = 9; gr2.rng = (() => { let k = 0; return () => (k++ % 2 ? 0.3 : 0.001); })();
  const ev = E.act(gr2, { kind: 'ball', ball: 'mcube' });
  const c = ev.find(x => x.t === 'caught');
  if (!c || !c.cont || gr2.ei !== 1 || gr2.battleOver) fail('무리에서 잡은 뒤 다음 상대가 안 나옴');
  if (gr2.caughtQ.length !== 1) fail('잡은 동료가 줄에 없음');
  const n0 = gr2.party.length; while (E.nextCatch(gr2)) E.addCaught(gr2);
  if (gr2.party.length !== n0 + 1) fail('잡은 동료가 파티에 안 들어감');
} else fail('무리를 만들지 못함');

// 5) 강화석 · 이로치 시작
if (E.stoneYield('0-0', false, 10, false) !== 3) fail('강화석: 1단 기본 3개가 아님');
if (E.stoneYield('0-0', true, 60, true) !== (3 + 2) * 5 + 10) fail('강화석: 색이 다른 개체·처음 보너스 계산 이상');
const sr = E.newRun([0, 1, 2], 5, 'classic', { shiny: [1] });
if (!sr.party[1].shiny || sr.party[0].shiny && sr.party[2].shiny) fail('이로치로 시작하기가 안 됨');
try { JSON.parse(E.packRun(sr)); } catch (e) { fail('저장 안 됨 ' + e.message); }

if (errs.length) { console.log(errs.join('\n')); process.exit(1); }
console.log(`특별 층 돼지마차 ${cnt.shop} · 보물상자 ${cnt.chest} · 무리 ${(gr * 100).toFixed(1)}% ${JSON.stringify(cnt.sizes)} — no errors`);
