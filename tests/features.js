// 새 시스템 검사: 특별 층(돼지마차·보물상자), 야생 무리, 기술 노트, 강화석, 이로치 시작
// 사용법: node tests/features.js   → 문제가 없으면 "no errors"
const D = require('../src/data.js');
const E = require('../src/engine.js');
const errs = [];
const SCENE_KEYS = [...require('fs').readFileSync(__dirname + '/../src/scenes.js', 'utf8').matchAll(/^  ([a-z]+)\(R, F, W, H, L, rng, A\) \{/gm)].map(m => m[1]);
const fail = m => errs.push(m);

// 1) 특별 층·무리가 정해진 확률 근처로 나오고, 상태가 올바른지
const cnt = { shop: 0, chest: 0, group: 0, wild21: 0, sizes: {} };
for (let s = 1; s <= 400; s++) {
  const r = E.newRun([1, 2, 3], s * 131);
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
      if (r.group) { cnt.group++; cnt.sizes[r.group] = (cnt.sizes[r.group] || 0) + 1; if (r.wave < 21) fail('21층 전에 무리'); if (r.enemy.length !== r.group || r.group > E.BAL.party) fail('무리 마릿수 이상'); }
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
  if (mv.sig) { if (it) fail('고유 기술이 기술 노트로 나옴 ' + id); continue; }   // 고유 기술은 노트 없음
  if (!it) { fail('기술 노트 없음 ' + id); continue; }
  if (it.tier !== D.NOTE_TIER[mv.grade]) fail('기술 노트 등급 이상 ' + id);
}
const nr = E.newRun([1, 2, 3], 99); nr.party.forEach(m => { m.level = 55; m.hp = E.maxHp(m); });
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
const wr = E.newRun([1, 2, 3], 7); wr.wave = 50; wr.money = 1e7; wr.party.forEach(m => m.hp = E.maxHp(m));
wr.wagon = { bought: {}, stock: ['ring', 'lunch', 'potion', 'mcube', 'piggy1', 'coupon', 'ticket1', 'bshield', 'coin'] };
for (let i = 0; i < 12; i++) E.wagonBuy(wr, 'ring', i % wr.party.length);
if (wr.wagon.bought.ring !== 9) fail('공격반지 9개 한도 ' + wr.wagon.bought.ring);
for (let i = 0; i < 5; i++) E.wagonBuy(wr, 'lunch');
if (wr.perks.lunch !== 3 || E.wagonLeft(wr, 'lunch') !== 0) fail('도시락 겹치기 한도 ' + wr.perks.lunch);
let m0 = wr.money; if (typeof E.wagonBuy(wr, 'potion', 0) !== 'string' || wr.money !== m0) fail('체력이 가득한데 반창고를 팔고 돈을 받음');
E.wagonBuy(wr, 'piggy1'); if (E.wagonLeft(wr, 'piggy1') !== 0) fail('저금통은 한 번만');
const p0 = E.wagonPrice(wr, 'mcube'); E.wagonBuy(wr, 'coupon'); if (!(E.wagonPrice(wr, 'mcube') < p0)) fail('할인 쿠폰이 돼지마차에 안 먹음');
m0 = wr.money; wr.money = E.wagonPrice(wr, 'mcube') - 1; if (typeof E.wagonBuy(wr, 'mcube') !== 'string') fail('돈이 모자라도 팔림'); wr.money = m0;
for (const id of wr.wagon.stock) { const left = E.wagonLeft(wr, id); if (!(left >= 0 && left <= 9 && Number.isInteger(left))) fail(`남은 개수 이상 ${id}=${left}`); }
if (!(E.wagonPrice(wr, 'mcube') > E.wagonPrice(wr, 'ring'))) fail('레전더리가 일반보다 싸요');

// 4) 무리: 앞의 하나를 잡으면 다음이 나오고, 잡은 동료는 전투 뒤 차례로 들어가요
const gr2 = E.newRun([1, 2, 3], 1234); gr2.wave = 31; E.BAL.group.rate = 1;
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
// 강화석: 잡거나 뽑으면 1개 · 반짝이 이로치 5개 · 색까지 다른 이로치 10개 (진화 단계·층·처음 잡기와 상관없이)
if (E.stoneYield('12-1', 0) !== 1 || E.stoneYield('12-2', 0) !== 1) fail('강화석: 보통 1개가 아님');
if (E.stoneYield('12-1', 1) !== 5) fail('강화석: 반짝이 이로치 5개가 아님');
if (E.stoneYield('12-1', 2) !== 10 || E.stoneYield('12-1', true) !== 10) fail('강화석: 색까지 다른 이로치 10개가 아님');
const sr = E.newRun([1, 2, 3], 5, 'classic', { shiny: [2] });
if (!sr.party[1].shiny || sr.party[0].shiny && sr.party[2].shiny) fail('이로치로 시작하기가 안 됨');
try { JSON.parse(E.packRun(sr)); } catch (e) { fail('저장 안 됨 ' + e.message); }

// 6) 보상 정리: 없앤 보상 · 기술 노트 규칙 · 능력치 도구 · 황금동전 · 용사의 방패 · 황금 너클
for (const id of ['piggy2', 'piggy3', 'stone', 'book', 'freeroll']) if (D.ITEMS[id]) fail('없앤 보상이 남아 있음 ' + id);
for (const id of Object.keys(D.MOVES)) {
  const mv = D.MOVES[id]; if (mv.hidden) continue;
  if ((D.NOTE_TIER[mv.grade] === 2) !== (mv.grade === 'legend')) fail('레전더리 노트에 전설 아닌 기술 ' + id);
}
// (노트로 배울 수 있는 기술 = 그 캐릭터의 배울 속성 + 노말 → 13번에서 검사)
const xr = E.newRun([1, 2, 3], 77); xr.party.forEach(m => { m.level = 60; m.hp = E.maxHp(m); });
for (let i = 0; i < 400; i++) for (const id of E.genRewards(xr)) if (id.startsWith('tm_') && D.ITEMS[id].tier === 2 && D.MOVES[id.slice(3)].grade !== 'legend') fail('레전더리 보상 노트가 전설 기술이 아님 ' + id);
for (const [id, k] of [['ring', 'atk'], ['cloak', 'def'], ['feather', 'spd']]) {
  const m = xr.party[0]; m.held = {}; const a0 = E.stat(m, k);
  m.held[id] = 1; const a1 = E.stat(m, k); m.held = {};
  if (Math.abs(a1 / a0 - 1.05) > 1e-9) fail(`${id} 1개 효과가 5%가 아님 (${a1 / a0})`);
  if (D.ITEMS[id].held !== 10) fail(id + ' 겹치기 한도가 10이 아님');
}
const cr = E.newRun([1, 2, 3], 78); cr.party.forEach(m => m.hp = E.maxHp(m));
for (let i = 0; i < 3; i++) if (typeof E.applyItem(cr, 'coin', 0) === 'string') fail('황금동전 3개까지 못 지님');
if (typeof E.applyItem(cr, 'coin', 1) !== 'string') fail('황금동전이 파티 합쳐 3개를 넘음');
for (let i = 0; i < 300; i++) if (E.genRewards(cr).includes('coin')) { fail('황금동전 3개인데 보상에 또 나옴'); break; }
// 보스 피해: 같은 난수로 한 번은 방패 없이, 한 번은 3개로
function bossHit(guard) {
  const r = E.newRun([1, 2, 3], 4242); r.askLearn = false; r.wave = 9; E.startWave(r);
  for (const m of r.party) { m.level = 60; m.hp = E.maxHp(m); m.held = {}; }
  const p = E.playerMon(r); p.moves = ['guard_up'].filter(x => D.MOVES[x]).concat(['tackle']); if (guard) p.held.bshield = 3;
  const e = E.enemyMon(r); e.level = 60; e.hp = E.maxHp(e); e.moves = ['tackle']; e.held = {};
  r.rng = (() => { let k = 0; return () => [0.5, 0.9, 0.3, 0.7][k++ % 4]; })();
  const ev = E.act(r, { kind: 'move', i: p.moves.length - 1 });
  return ev.filter(x => x.t === 'hit' && x.side === 0).reduce((a, x) => a + x.dmg, 0);
}
const h0 = bossHit(false), h3 = bossHit(true);
if (!(h0 > 0) || Math.abs(h3 - Math.floor(h0 * 0.85)) > 1) fail(`용사의 방패 3개가 보스 피해를 15% 줄이지 않음 (${h0} → ${h3})`);
// 황금 너클: 깎은 체력 × 50% × 개수만큼 돈
const kr = E.newRun([1, 2, 3], 4343); kr.askLearn = false; E.startWave(kr);
for (const m of kr.party) { m.level = 40; m.hp = E.maxHp(m); m.held = {}; }
const kp = E.playerMon(kr); kp.held.knuckle = 2; kp.moves = ['tackle'];
const ke = E.enemyMon(kr); ke.level = 40; ke.hp = E.maxHp(ke); ke.moves = ['tackle'];
const km = kr.money, kev = E.act(kr, { kind: 'move', i: 0 });
const dealt = kev.filter(x => x.t === 'hit' && x.side === 1 && !x.dot).reduce((a, x) => a + Math.floor(x.dmg * 0.5 * 2), 0);
const won = kev.filter(x => x.t === 'win').reduce((a, x) => a + x.money, 0);
if (!(dealt > 0) || kr.money - km - won !== dealt) fail(`황금 너클 돈이 안 맞음 (${kr.money - km - won} / ${dealt})`);
// 예전 저장에 남은 없앤 보상
const oldS = JSON.parse(E.packRun(E.newRun([1, 2, 3], 5))); oldS.perks = { freeroll: 2, piggy2: 1, piggy3: 1, lunch: 1 }; oldS.wagon = { bought: {}, stock: ['stone', 'ring', 'book'] };
const ol = E.unpackRun(JSON.stringify(oldS));
if (!ol || JSON.stringify(ol.perks) !== '{"lunch":1}' || ol.wagon.stock.join() !== 'ring') fail('예전 저장의 없앤 보상이 안 지워짐 ' + (ol && JSON.stringify(ol.perks)));

// 7) 지운 캐릭터: 번호 자리만 남고, 지역·스타터에 없고, 예전 저장에서 빠져요
const GONE = [0, 4, 5, 8, 9, 10];
for (const id of GONE) {
  if (D.LINES[id]) fail('지운 캐릭터가 남아 있음 ' + id);
  if (D.BIOMES.some(b => Object.values(b.pool).some(ids => ids.includes(id)))) fail('지운 캐릭터가 지역에 나옴 ' + id);
  if (D.START_UNLOCKED.includes(id)) fail('지운 캐릭터가 기본 스타터 ' + id);
}
if (Object.keys(D.FORMS).some(f => GONE.includes(+f.split('-')[0]))) fail('지운 캐릭터 모습이 남음');
for (const b of D.BIOMES) if ((b.pool.c || []).length < 2) fail('흔한 캐릭터가 2종 미만인 지역 ' + b.name);
const gs = JSON.parse(E.packRun(E.newRun([1, 2, 3], 9)));
const keep = gs.party[1]; gs.party[0].formId = '0-0'; gs.party[2].formId = '9-1'; gs.active = 0;
const gl = E.unpackRun(JSON.stringify(gs));
if (!gl || gl.party.length !== 1 || gl.party[0].formId !== keep.formId || gl.active !== 0) fail('예전 저장에서 지운 캐릭터가 안 빠짐');
gs.party = [gs.party[0]];
if (E.unpackRun(JSON.stringify(gs)) !== null) fail('지운 캐릭터만 있는 저장을 불러옴');

// 8) 추억의 일기장 · 응원 깃발
const rr = E.newRun([1, 2, 3], 31); rr.party.forEach(m => { m.level = 30; m.hp = E.maxHp(m); });
const rm = rr.party[0]; rm.moves = rm.moves.slice(0, 4); while (rm.moves.length < 4) rm.moves.push(['tackle', 'normal1', 'fire1', 'metal1'].find(x => !rm.moves.includes(x)));
const nn = E.noteCands(rr, 0).find(x => !E.noteWhy(rm, x));
const gone = rm.moves[1]; E.applyItem(rr, 'tm_' + nn, 0, 1);
if (!(rm.past || []).includes(gone)) fail('잊은 기술이 기록되지 않음');
const rc = E.recallMoves(rm);
if (!rc.includes(gone) || rc.some(x => rm.moves.includes(x))) fail('다시 배울 기술 목록 이상');
if (typeof E.applyItem(rr, 'recall', 0, 0) !== 'string') fail('기술을 안 고르고 일기장을 씀');
if (typeof E.applyItem(rr, 'recall', 0, 0, rm.moves[2]) !== 'string') fail('이미 아는 기술을 다시 배움');
const rr2 = E.applyItem(rr, 'recall', 0, 2, gone);
if (typeof rr2 === 'string' || rm.moves[2] !== gone || rm.past.includes(gone)) fail('일기장으로 다시 못 배움: ' + rr2);
if (D.ITEMS.recall.tier !== 1 || D.ITEMS.cheer.tier !== 1) fail('일기장·깃발이 에픽이 아님');
function benchGain(cheer) {
  const r = E.newRun([1, 2, 3], 515); r.askLearn = false; E.startWave(r);
  r.party.forEach(m => { m.level = 10; m.xp = 0; m.hp = E.maxHp(m); }); r.perks.cheer = cheer;
  const e = E.enemyMon(r); e.level = 12; e.hp = 1; r.rng = () => 0.5;
  const b = r.party[1], x0 = b.xp; E.act(r, { kind: 'move', i: 0 });
  let tot = b.xp - x0; for (let L = 10; L < b.level; L++) tot += E.BAL.xpNeed(L);
  return tot;
}
const g0 = benchGain(0), g3 = benchGain(3);
if (!(g0 > 0) || Math.abs(g3 / g0 - 1.9) > 0.15) fail(`응원 깃발 3개 경험치 비율 이상 (${g0} → ${g3})`);

// 9) 도감 패시브 글: 캐릭터마다 첫 번째·두 번째 패시브, 이름은 서로·기술·아이템과 안 겹침, 진화 단계별 값은 모습 수만큼
const { PASSIVES } = require('../src/passives.js');
const pNames = {}, mvNames = new Set(Object.values(D.MOVES).map(m => m.name)), itNames = new Set(Object.values(D.ITEMS).map(i => i.name));
for (const L of D.LINE_LIST) {
  const P = PASSIVES[L.id];
  if (!P || !P.p1 || !P.p2 || P.p1.length !== 3 || P.p2.length !== 2 || [...P.p1.slice(0, 2), ...P.p2].some(x => !x)) { fail(`${L.id}번 패시브 글이 빠짐`); continue; }
  for (const n of [P.p1[0], P.p2[0]]) { if (pNames[n]) fail(`패시브 이름 겹침: ${n} (${pNames[n]}번·${L.id}번)`); pNames[n] = L.id; if (mvNames.has(n) || itNames.has(n)) fail(`패시브 이름이 기술·아이템과 같음: ${n}`); }
  const ev = P.p1[2];
  if ((L.forms.length > 1) !== !!ev) fail(`${L.id}번 진화하면 칸이 ${ev ? '단일형에 있음' : '비어 있음'}`);
  if (ev.includes('→') && ev.split('→').length !== L.forms.length) fail(`${L.id}번 진화 단계별 값 ${ev.split('→').length}개, 모습은 ${L.forms.length}개`);
}
for (const k of Object.keys(PASSIVES)) if (!D.LINES[k]) fail(`없는 캐릭터 ${k}번의 패시브`);

// 10) 스타터는 진화가 있어도 모두 1단 모습·시작 레벨로 시작하고, 첫 진화 레벨보다 낮아요
for (const L of D.LINE_LIST) {
  const r = E.newRun([L.id], 4242 + L.id), m = r.party[0], f = D.FORMS[m.formId];
  if (f.line !== L.id || f.stage !== 0) fail(`${L.id}번 스타터가 ${f.stage + 1}단(${f.name})으로 시작`);
  if (m.level !== E.BAL.startLevel || (L.evo.length && m.level >= L.evo[0])) fail(`${L.id}번 스타터 시작 레벨 ${m.level}`);
}

// 11) 층 종류가 겹치지 않아요: 5·15·25… 트레이너, 10의 배수 보스, 100층 관문(일반 모드), 200층 최종보스.
//     돼지마차·보물상자·야생 무리는 야생 층에서만 (5의 배수 층·100층·200층에는 절대 안 나옴)
let rushSeen = 0;
for (let sd = 1; sd <= 60; sd++) {
  const r = E.newRun([1, 2, 3], sd * 7919);
  for (let w = 1; w <= 200; w++) {
    E.startWave(r);
    const k = r.kind, want = w === 200 ? 'final' : w % 10 === 0 ? 'boss' : w % 10 === 5 ? 'trainer' : null;
    if (want && k !== want) fail(`${w}층이 ${k} (기대 ${want})`);
    if ((k === 'shop' || k === 'chest') && (w % 5 === 0 || w === 1)) fail(`${w}층에 특별 층 ${k}`);
    if (r.group && k !== 'wild') fail(`${w}층 ${k}에 야생 무리`);
    if (w === 100) {
      rushSeen++;
      const last = D.FORMS[r.enemy[r.enemy.length - 1].formId];
      if (!r.rush || r.enemy.length !== 3 || r.enemy.some(m => !m.boss)) fail('100층 관문 상대 구성 이상');
      if (D.LINE_LIST.some(L => L.kind === 'L') && D.LINES[last.line].kind !== 'L') fail('100층 관문 마지막이 전설이 아님');
      const rw = E.genRewards(r); r.rush = false; const base = E.genRewards(r).length; r.rush = true;   // 주사위(보너스·초라한 보상)에 따라 칸 수가 달라져요
      if (rw.length !== base + 1 || rw.some(id => D.ITEMS[id].tier !== 2)) fail(`100층 보상 이상 ${rw} (기본 ${base}칸)`);
    } else if (r.rush) fail(`${w}층에 관문`);
    if (k === 'boss' && w !== 100 && r.enemy.length !== 1) fail(`${w}층 보스가 ${r.enemy.length}마리`);
  }
}
if (rushSeen !== 60) fail('100층 관문이 안 나옴');
const re2 = E.newRun([1, 2, 3], 99, 'endless');
for (let w = 1; w <= 150; w++) { E.startWave(re2); if (w % 50 === 0 && (re2.kind !== 'final' || re2.rush)) fail(`엔드리스 ${w}층 ${re2.kind}`); }

// 11-2) 마지막 층: 임시 보스(블루스크린) 없음. 일반 200층은 늘 전설 8종 중 하나(골고루), 엔드리스 50마다·경쟁전 50은 낮은 확률(BAL.final.legend)로 전설, 아니면 지역 주인의 최종 모습. 못 잡아요
{
  let leg = 0, n = 0; const seen200 = new Set();
  for (let sd = 1; sd <= 400; sd++) {
    const mode = ['classic', 'endless', 'ranked'][sd % 3], r = E.newRun([1, 2, 3], 5000 + sd, mode);
    r.wave = mode === 'classic' ? 199 : 49; r.battleOver = true; E.startWave(r);
    if (r.kind !== 'final') { fail(`${mode} 마지막 층이 ${r.kind}`); continue; }
    const e = r.enemy[0], f = D.FORMS[e.formId], L = D.LINES[f.line]; n++;
    if (e.formId === 'boss' || !L) { fail(`${mode} 마지막 층에 임시 보스 ${e.formId}`); continue; }
    if (mode === 'classic') { if (L.kind !== 'L') fail(`일반 200층이 전설이 아님 ${e.formId}`); else seen200.add(L.id); n--; }
    else if (L.kind === 'L') leg++; else if (f !== L.forms[L.forms.length - 1]) fail(`마지막 층 지역 주인이 최종 모습이 아님 ${e.formId}`);
    if (!e.boss || r.enemy.length !== 1) fail('마지막 층 보스 구성 이상');
    if (E.ballBlock(r) == null) { e.hp = 1; if (E.ballBlock(r) == null) fail('마지막 층 보스를 잡을 수 있음'); }
  }
  const k = leg / n;
  if (Math.abs(k - E.BAL.final.legend) > 0.07) fail(`마지막 층 전설 비율 ${(k * 100).toFixed(0)}% (기대 ${E.BAL.final.legend * 100}%)`);
  if (seen200.size < 8) fail(`일반 200층 전설이 8종 다 안 나옴 (${seen200.size}종)`);
}
// 11-3) 경쟁전 50층: 이겨도 바로 안 끝나고 마지막 보상을 받은 뒤 다음으로 가면 끝(이김) → 그 파티로 1대1
{
  const r = E.newRun([1, 2, 3], 4242, 'ranked', { strict: true });
  r.wave = 49; r.battleOver = true; E.startWave(r);
  r.party.forEach(m => { m.level = 200; m.hp = E.maxHp(m); });
  for (let t = 0; t < 200 && !r.battleOver && !r.over; t++) E.act(r, E.botAction(r));
  if (r.over || !r.battleOver) fail(`경쟁전 50층을 이긴 뒤 상태 이상 (over ${r.over}, battleOver ${r.battleOver})`);
  const rw = E.genRewards(r);
  if (!rw.length) fail('경쟁전 50층 마지막 보상이 없음');
  const id = rw.find(x => !D.ITEMS[x].target && !x.startsWith('tm_') && x !== 'recall'); if (id) E.applyItem(r, id); E.rewardDone(r, rw, id || null);
  const ev = E.startWave(r);
  if (!(r.over && r.won && ev.some(x => x.t === 'victory'))) fail('경쟁전 50층 보상 뒤 끝나지 않음');
  if (E.startWave(r).length || r.wave !== 50) fail('경쟁전이 50층 뒤로 넘어감');
}

// 12) 도박 주사위: 레전더리 보상 전용(돼지마차 X), 한 캐릭터에 한 번, 종족값 ×1.5 또는 ×0.5, 반반 확률, 체력 비율 유지
{
  const it = D.ITEMS.gamble;
  if (!it || it.tier !== 2 || !it.target) fail('도박 주사위가 레전더리 대상 아이템이 아님');
  let up = 0;
  for (let sd = 1; sd <= 400; sd++) {
    const r = E.newRun([1, 2, 3], sd);
    if (E.wagonStock(r).includes('gamble')) fail('돼지마차에 도박 주사위');
    const m = r.party[0]; m.hp = Math.floor(E.maxHp(m) / 2);
    const a0 = E.stat(m, 'atk'), hp0 = E.maxHp(m), ratio = m.hp / hp0;
    const ev = E.applyItem(r, 'gamble', 0);
    if (typeof ev === 'string' || ![1.5, 0.5].includes(m.gamble)) { fail('도박 주사위 결과 이상'); break; }
    if (m.gamble > 1) up++;
    if (m.gamble > 1 ? E.stat(m, 'atk') <= a0 : E.stat(m, 'atk') >= a0) fail('도박 주사위가 능력치에 반영 안 됨');
    if (Math.abs(m.hp / E.maxHp(m) - ratio) > 0.08) fail('도박 주사위 후 체력 비율이 크게 바뀜');
    if (typeof E.applyItem(r, 'gamble', 0) !== 'string') fail('도박 주사위를 같은 캐릭터에 두 번 씀');
    r.party.forEach(x => x.gamble = x.gamble || 1.5);
    if (E.itemAvailable(r, 'gamble')) fail('모두 쓴 파티에 도박 주사위가 보상으로 나옴');
  }
  if (up < 160 || up > 240) fail(`도박 주사위 성공 ${up}/400 — 반반이 아님`);
  const r = E.newRun([1, 2, 3], 5); E.applyItem(r, 'gamble', 1); const g = r.party[1].gamble;
  const back = E.unpackRun(E.packRun(r)); if (back.party[1].gamble !== g) fail('도박 주사위 결과가 저장·불러오기에서 사라짐');
}

// 13) 캐릭터마다 배울 수 있는 속성(1~3개, 자기 속성 포함)과 능력치 비율. 레벨업 기술·노트 모두 그 속성 + 노말 안에서만
{
  const T = new Set(Object.keys(D.TYPES));
  const ws = new Set();
  for (const L of D.LINE_LIST) {
    const nm = L.forms[0].name;
    if (!Array.isArray(L.learn) || L.learn.length < 1 || L.learn.length > 3) fail(`${nm}: 배울 속성이 1~3개가 아님 (${L.learn})`);
    if (new Set(L.learn).size !== L.learn.length || L.learn.some(t => !T.has(t))) fail(`${nm}: 배울 속성 이상 (${L.learn})`);
    if (L.types.some(t => !L.learn.includes(t))) fail(`${nm}: 자기 속성을 못 배움`);
    if (!D.LINE_LEARN[L.id] || !D.LINE_W[L.id]) fail(`${nm}: 배울 속성·능력치 비율 표에 없음`);
    if (!L.w || L.w.length !== 4 || L.w.some(x => !(x > 0))) fail(`${nm}: 능력치 비율 이상`);
    ws.add(L.w.join());
    for (const f of L.forms) {
      for (const [, id] of E.learnset(f)) { const t = D.MOVES[id].type; if (t !== 'normal' && !L.learn.includes(t)) fail(`${f.name}: 못 배우는 속성 기술 ${id}`); }
      const m = E.newMon(f.id, 100);
      for (const [id, mv] of Object.entries(D.MOVES)) {
        if (mv.hidden) continue;
        const ok = mv.sig ? mv.sig === L.id : mv.type === 'normal' || L.learn.includes(mv.type) || L.id === 69;   // 외눈 마도서(금서 탐독)는 어떤 속성이든 · 고유 기술은 그 계열만
        if (E.noteCompat(m, id) !== ok) fail(`${f.name}: 노트 ${id}(${mv.type}) 배울 수 있음=${E.noteCompat(m, id)}, 기대 ${ok}`);
      }
    }
  }
  if (ws.size < D.LINE_LIST.length * 0.7) fail(`능력치 비율이 너무 비슷함 (${ws.size}가지)`);
  // 노트는 속성을 먼저 고르니 노말이 절반을 넘지 않아요
  let nn = 0, tot = 0;
  for (let sd = 1; sd <= 300; sd++) { const r = E.newRun([1, 2, 3], sd); for (const tier of [0, 1]) { const id = E.pickNote(r, tier); if (id) { tot++; if (D.MOVES[id].type === 'normal') nn++; } } }
  if (nn / tot > 0.4) fail(`노트에 노말이 너무 많음 ${nn}/${tot}`);
}

// 14) 지역: 길·난이도·캐릭터 분배·전설 출현·비밀 지역·기믹
{
  const B = D.BIOMES, N = B.length, sec = B.findIndex(b => b.secret);
  for (const [i, b] of B.entries()) {
    for (const [j, pr] of b.next) if (!B[j] || j === i || !(pr > 0 && pr <= 1)) fail(`${b.name}: 길 이상 ${j} ${pr}`);
    if (!b.next.some(([, pr]) => pr >= 1)) fail(`${b.name}: 항상 열린 길이 없음`);
    if (!SCENE_KEYS.includes(b.art)) fail(`${b.name}: 배경 ${b.art}이 없음`);
    if (b.gim && !D.GIMMICKS[b.gim]) fail(`${b.name}: 기믹 ${b.gim}이 없음`);
    if (!(b.tier >= 0 && b.tier <= 3)) fail(`${b.name}: 난이도 단계 없음`);
    for (const [k, ids] of Object.entries(b.pool)) for (const id of ids) {
      const L = D.LINES[id]; if (!L) continue;
      if (L.kind === 'L') fail(`${b.name}: 전설 ${id}이 pool에 있음 (legend로만)`);
      const single = L.kind === '1'; let ok = true;
      if (b.tier === 0) ok = single ? L.cost <= 2 : L.cost <= 4;
      else if (b.tier === 1) ok = k === 'r' ? (single ? L.cost <= 4 : L.cost <= 6) : (single ? L.cost <= 3 : L.cost <= 5);
      else if (b.tier === 2) ok = k === 'r' || (single ? L.cost <= 4 : L.cost <= 6);
      if (!ok) fail(`${b.name}(단계 ${b.tier}): ${L.forms[0].name}(코스트 ${L.cost})는 이 단계에 너무 셈`);
    }
    for (const id of b.legend || []) if (!D.LINES[id] || D.LINES[id].kind !== 'L') fail(`${b.name}: legend ${id}가 전설이 아님`);
  }
  if (B[0].tier !== 0) fail('시작 지역 난이도가 0이 아님');
  // 시작에서 모든 지역(비밀 빼고)에 닿을 수 있어요
  const seen = new Set([0]), q = [0];
  while (q.length) { const i = q.shift(); for (const [j] of B[i].next) if (!seen.has(j)) { seen.add(j); q.push(j); } }
  B.forEach((b, i) => { if (i !== sec && !seen.has(i)) fail(`${b.name}: 시작에서 갈 수 없음`); });
  // 캐릭터: 전설이 아니면 일반 지역 2곳 이상, 전설은 자기 지역 1곳 이상
  for (const L of D.LINE_LIST) {
    const n = B.filter((b, i) => i !== sec && Object.values(b.pool).some(ids => ids.includes(L.id))).length;
    const h = B.filter((b, i) => i !== sec && (b.legend || []).includes(L.id)).length;
    if (L.kind === 'L' ? h < 1 : n < 2) fail(`${L.forms[0].name}: 나오는 지역 ${L.kind === 'L' ? h : n}곳`);
  }
  // 전설: 자기 지역에서만, 야생 단독, 정해진 층부터
  const legHome = B.findIndex(b => (b.legend || []).length && !b.rare), noHome = B.findIndex(b => !(b.legend || []).length && !b.rare && b.tier >= 2);
  let wildLeg = 0, n = 0;
  for (let sd = 1; sd <= 40000; sd++) {
    const r = E.newRun([1, 2, 3], sd); r.biome = legHome; r.wave = 31 + (sd % 7); r.nextBiome = legHome;
    E.startWave(r); if (r.kind !== 'wild') continue; n++;
    const isL = r.enemy.some(m => D.LINES[D.FORMS[m.formId].line].kind === 'L');
    if (isL) { wildLeg++; if (r.enemy.length !== 1 || r.group) fail('전설이 무리에 섞여 나옴'); if (!B[legHome].legend.includes(D.FORMS[r.enemy[0].formId].line)) fail('다른 지역 전설이 나옴'); }
  }
  if (wildLeg < n * 0.0003 || wildLeg > n * 0.0025) fail(`야생 전설 ${wildLeg}/${n} (0.1% 기대)`);
  for (let sd = 1; sd <= 3000; sd++) {
    for (const [bi, w] of [[noHome, 31], [legHome, 9], [legHome, 15]]) {
      const r = E.newRun([1, 2, 3], sd); r.biome = bi; r.wave = w; r.nextBiome = bi; E.startWave(r);
      if (r.enemy.some(m => D.LINES[D.FORMS[m.formId].line].kind === 'L')) fail(`전설이 ${B[bi].name} ${r.wave}층에 나옴`);
    }
  }
  let bossLeg = 0;
  for (let sd = 1; sd <= 4000; sd++) { const r = E.newRun([1, 2, 3], sd); r.biome = legHome; r.wave = 29; E.startWave(r); if (r.legendBoss) { bossLeg++; if (D.LINES[D.FORMS[r.enemy[0].formId].line].kind !== 'L' || !r.enemy[0].boss) fail('전설 보스 이상'); if (E.genRewards(r).some(id => D.ITEMS[id].tier !== 2)) fail('전설 보스 보상이 전부 레전더리가 아님'); } }
  if (bossLeg < 60 || bossLeg > 190) fail(`보스 전설 ${bossLeg}/4000 (3% 기대)`);
  // 비밀 지역: 21층부터 지역을 옮길 때 2% 정도
  let secN = 0;
  for (let sd = 1; sd <= 20000; sd++) { const r = E.newRun([1, 2, 3], sd); r.biome = 4; r.wave = sd % 2 ? 30 : 10; const o = E.biomeOptions(r); if (o.includes(sec)) { secN++; if (r.wave < 20) fail('20층 전에 비밀 지역 길'); } }
  if (secN < 100 || secN > 320) fail(`비밀 지역 길 ${secN}/10000 (2% 기대)`);
  // 기믹
  const at = (gim, w = 32, sd = 7) => { const bi = B.findIndex(b => b.gim === gim); const r = E.newRun([1, 2, 3], sd); r.biome = bi; r.nextBiome = bi; r.wave = w - 1; r.party.forEach(m => { m.level = 40; m.hp = E.maxHp(m); }); E.startWave(r); return r; };
  for (const [g, f] of [['heat', 'hot'], ['rust', 'rain']]) { const r = at(g); if (r.kind === 'wild' && (!r.field || r.field.id !== f || !r.field.map)) fail(`${g}: 지역 장판이 없음`); }
  { const r = at('strings'); if (!E.slowFirst(r)) fail('꼭두각시 줄: 느린 쪽이 먼저가 아님'); r.warp = 5; if (E.slowFirst(r)) fail('꼭두각시 줄 + 뒤틀린 시간이 원래대로가 아님'); }
  { let bolts = 0; for (let sd = 1; sd <= 60; sd++) { const r = at('bolt', 32, sd); if (r.kind !== 'wild') continue; for (let k = 0; k < 6 && !r.battleOver; k++) { const ev = E.act(r, { kind: 'move', i: 0 }); bolts += ev.filter(e => e.t === 'bolt').length; if (r.needSwitch) break; } } if (!bolts) fail('낙뢰가 안 떨어짐'); }
  { const r = at('books'); const base = at('heat'); if (E.rewardCount(r) !== E.rewardCount(base) + 1) fail('오래된 책장: 보상 칸 +1이 아님'); for (let k = 0; k < 30; k++) { const rw = E.genRewards(r); if (!rw[rw.length - 1].startsWith('tm_')) fail('오래된 책장: 마지막 칸이 기술 노트가 아님 ' + rw); } }
  { // 별똥별 정원(v0.49~): 더 붙은 ★ 칸 하나만 일반·에픽·레전더리 같은 확률, 나머지 칸은 평소 확률 · 이로치 ×10. 보스 층 첫 칸은 원래대로 레전더리 확정
    const r = at('star'); if (E.shinyRate(r) !== E.BAL.shinyRate * E.BAL.star.shiny) fail('별똥별 정원 이로치 확률');
    if (E.rewardCount(r) !== E.rewardCount(at('heat')) + E.BAL.star.extra) fail('별똥별 정원: 보상 칸 +1이 아님');
    const cs = [0, 0, 0], cn = [0, 0, 0]; let k = 0, any2 = 0;
    for (let sd = 1; sd <= 600; sd++) { const q = at('star', 32, sd); if (q.kind === 'shop') continue; q.battleOver = true; const rw = E.genRewards(q); if (!rw.length) continue; k++;
      if (q.starIdx !== rw.length - 1 - (q.btl && q.btl.sock ? 1 : 0) || q.starIdx < 0) fail('별똥별 칸 위치 ' + q.starIdx + '/' + rw.length);
      rw.forEach((id, i) => (i === q.starIdx ? cs : cn)[D.ITEMS[id].tier]++); if (rw.some(id => D.ITEMS[id].tier === 2)) any2++; }
    const ts = cs[0] + cs[1] + cs[2], tn = cn[0] + cn[1] + cn[2];
    for (let t = 0; t < 3; t++) if (Math.abs(cs[t] / ts - 1 / 3) > 0.06) fail(`별똥별 칸 등급 비율 ${cs.map(c => (c / ts * 100).toFixed(0) + '%').join('/')} (각 33% 기대)`);
    if (cn[2] / tn > 0.02 || cn[1] / tn > 0.15) fail(`별똥별 정원 나머지 칸이 평소 확률이 아님 ${cn.map(c => (c / tn * 100).toFixed(1) + '%').join('/')}`);
    if (any2 / k > 0.45 || any2 / k < 0.25) fail(`별똥별 정원에서 레전더리가 뜨는 창 ${(any2 / k * 100).toFixed(0)}% (약 35% 기대)`);
    const hq = at('heat'); hq.battleOver = true; E.genRewards(hq); if (hq.starIdx !== -1) fail('별똥별 정원이 아닌데 ★ 칸');
    const bq = at('star', 40); bq.battleOver = true; for (let j = 0; j < 20; j++) { const rw = E.genRewards(bq); if (D.ITEMS[rw[0]].tier !== 2) fail('별똥별 정원 보스 층 첫 칸이 레전더리가 아님'); }
  }
  // 원래 지역 10곳 기믹
  const atE = (g, w = 32) => { for (let sd = 7; ; sd++) { const r = at(g, w, sd); if (r.kind === 'wild' && E.enemyMon(r)) return r; } };
  if (B.slice(0, 10).some(b => !b.gim)) fail('원래 지역 10곳 중 기믹이 없는 곳이 있음');
  if (new Set(B.map(b => b.gim).filter(Boolean)).size !== B.filter(b => b.gim).length) fail('기믹이 두 지역에 겹침');
  { // 돌아가는 풍차: 야생은 첫 턴에 못 움직이고(보스 빼고), 두 번째 턴엔 움직여요
    let ok = 0;
    for (let sd = 1; sd <= 30; sd++) { const r = at('scare', 3, sd); if (r.kind !== 'wild') continue; const e = E.enemyMon(r); e.moves = ['tackle']; e.hp = 9999; e.level = 3; E.playerMon(r).moves = ['tackle'];
      const ev1 = E.act(r, { kind: 'move', i: 0 }); if (ev1.some(x => x.t === 'use' && x.side === 1)) fail('풍차: 첫 턴에 야생이 움직임'); if (!ev1.some(x => x.t === 'msg' && /풍차/.test(x.text))) fail('풍차 메시지 없음');
      const ev2 = E.act(r, { kind: 'move', i: 0 }); if (ev2.some(x => x.t === 'use' && x.side === 1)) ok++; }
    if (!ok) fail('풍차: 두 번째 턴에도 야생이 안 움직임');
    const b = at('scare', 10); if (b.kind === 'boss' && E.enemyMon(b).bt.scare) fail('풍차: 보스도 놀람');
  }
  { const r = atE('market'), base = atE('ore'); if (E.shopPrice(r, 'potion') >= E.shopPrice(base, 'potion') || E.shopPrice(r, 'reroll') > Math.ceil(E.shopPrice(base, 'reroll') / 2)) fail('광산 장터 할인이 안 됨'); }
  { // 반짝이는 광맥: 급소가 더 자주
    const crits = g => { let c = 0, n = 0; for (let sd = 1; sd <= 400; sd++) { const r = at(g, 32, sd); const a = E.playerMon(r), d = E.enemyMon(r); if (!d) continue; const x = E.calcDamage(r, a, d, D.MOVES.tackle, 0, 1); n++; if (x.crit) c++; } return c / n; };
    const c1 = crits('ore'), c0 = crits('market'); if (!(c1 > c0 + 0.05)) fail(`광맥 급소 ${c1} vs ${c0}`); }
  { // 밀물과 썰물: 1~3턴 밀물, 4~6턴 썰물
    const r = atE('tide'); const hi = [1, 2, 3, 4, 5, 6, 7].map(t => E.tideHigh(r, t)); if (hi.join() !== 'true,true,true,false,false,false,true') fail('밀물 순서 ' + hi);
    const a = E.playerMon(r), d = E.enemyMon(r), wm = Object.assign({}, D.MOVES.tackle, { type: 'water' }); r.turn = 1; const seed = r.rng; let s1 = 0, s2 = 0;
    for (let k = 0; k < 200; k++) { r.turn = 1; s1 += E.calcDamage(r, a, d, wm, 0, 1).dmg; r.turn = 4; s2 += E.calcDamage(r, a, d, wm, 0, 1).dmg; }
    if (!(s1 > s2 * 1.5)) fail(`밀물 ${s1} 썰물 ${s2}`); }
  { // 홀리는 숲: 잠이 2~4턴
    let mn = 9, mx = 0; for (let sd = 1; sd <= 60; sd++) { const r = at('haunt', 32, sd); const e = E.enemyMon(r); if (!E.inflict(r, e, 1, 'slp', [])) continue; mn = Math.min(mn, e.sleep); mx = Math.max(mx, e.sleep); } if (mn !== 2 || mx !== 4) fail(`홀리는 숲 잠 ${mn}~${mx}`); }
  { // 담금질: 반지 효과 2배
    const r = atE('forge'), q = atE('ore'); for (const x of [r, q]) { const m = E.playerMon(x); m.held.ring = 2; }
    const k = E.calcDamage; let a = 0, b = 0; for (let i = 0; i < 200; i++) { a += k(r, E.playerMon(r), E.enemyMon(r), D.MOVES.tackle, 0, 1).dmg; }
    const rr = atE('market'); E.playerMon(rr).held.ring = 2; for (let i = 0; i < 200; i++) b += k(rr, E.playerMon(rr), E.enemyMon(rr), D.MOVES.tackle, 0, 1).dmg;
    const r0 = atE('forge'); E.playerMon(r0).held.ring = 0; let c = 0; for (let i = 0; i < 200; i++) c += k(r0, E.playerMon(r0), E.enemyMon(r0), D.MOVES.tackle, 0, 1).dmg;
    if (!(a > c)) fail('담금질: 반지 효과 없음'); }
  { const r = atE('frost'), m = E.playerMon(r); m.hp = 1; const h = E.heal(r, 0, m, 100, []); if (h !== 50 && !(h < 100 && h >= 49)) fail('언 숨결: 회복 절반이 아님 ' + h); }
  { const r = atE('banner'); E.addStages(r, 0, { atk: 1 }, []); E.addStages(r, 1, { def: -1 }, []); if (r.stages[0].atk !== 2 || r.stages[1].def !== -2) fail('옛 군기: 1단계 더가 아님 ' + JSON.stringify(r.stages)); }
  { // 시계탑 종: 4턴째 끝에 능력 변화가 사라져요
    let rung = false; for (let sd = 1; sd <= 40 && !rung; sd++) { const r = at('bell', 32, sd); if (r.kind !== 'wild') continue; r.enemy.forEach(m => { m.hp = 99999; m.moves = ['tackle']; }); E.playerMon(r).moves = ['tackle'];
      for (let k = 1; k <= 4 && !r.battleOver && !r.needSwitch; k++) { r.stages[0].atk = 2; const ev = E.act(r, { kind: 'move', i: 0 }); if (ev.some(x => x.t === 'bell')) { if (k !== 4) fail('종이 ' + k + '턴에 울림'); if (r.stages[0].atk) fail('종이 울렸는데 능력 변화가 남음'); rung = true; } } }
    if (!rung) fail('시계탑 종이 안 울림'); }
  { // 미궁의 덫: 교체해 들어오면 1/8, 덫으로는 안 쓰러져요
    const r = atE('trap'); r.turn = 2; const nx = r.party[1]; const ev = E.act(r, { kind: 'switch', i: 1 }); const hp = nx.hp, mx = E.maxHp(nx);
    if (!ev.some(x => x.t === 'hit' && /덫/.test(x.text || '') || x.t === 'msg' && /덫/.test(x.text))) { if (!(hp < mx)) fail('미궁의 덫: 교체했는데 피해 없음'); }
    const r2 = atE('trap'); r2.turn = 2; r2.party[1].hp = 1; const ev2 = E.act(r2, { kind: 'switch', i: 1 }); if (ev2.some(x => /덫/.test(x.text || ''))) fail('체력 1인데 덫이 발동함'); }
  { let fish = 0; for (let sd = 1; sd <= 200; sd++) { const r = at('fish', 32, sd); if (r.kind !== 'wild') continue; r.enemy.forEach(m => m.hp = 1); for (let k = 0; k < 8 && !r.battleOver; k++) { const ev = E.act(r, { kind: 'move', i: 0 }); fish += ev.filter(e => e.t === 'money' && /낚/.test(e.text)).length; if (r.needSwitch || r.over) break; } } if (fish < 20) fail(`새벽 낚시 ${fish}번 (30% 기대)`); }
}

// 15) 보스 포획: 체력 절반 아래부터, 잡으면 이긴 것으로(보스 보상 그대로), 동료가 되면 보스 체력 배율은 없어져요. 관문은 다음 보스가 나오고, 최종보스·패거리는 못 잡아요
{
  const boss = (w, sd = 3, mode = 'classic') => { const r = E.newRun([1, 2, 3], sd, mode); r.wave = w - 1; r.party.forEach(m => { m.level = 60; m.hp = E.maxHp(m); }); r.bag.mcube = 5; r.bag.cube = 5; E.startWave(r); return r; };
  const r = boss(20); const e = E.enemyMon(r);
  if (r.kind !== 'boss' || !e.boss) fail('20층이 보스가 아님');
  e.hp = Math.floor(E.maxHp(e) * 0.6);
  if (!E.ballBlock(r)) fail('보스 체력 60%인데 볼을 던질 수 있음');
  const before = r.money, ev0 = E.act(r, { kind: 'ball', ball: 'mcube' });
  if (r.bag.mcube !== 5 || ev0.some(x => x.t === 'throw')) fail('던질 수 없는데 볼이 줄었음');
  e.hp = Math.floor(E.maxHp(e) * 0.5);
  if (E.ballBlock(r)) fail('보스 체력 50%인데 볼을 못 던짐: ' + E.ballBlock(r));
  let got = false;
  for (let k = 0; k < 4 && !got; k++) { const ev = E.act(r, { kind: 'ball', ball: 'mcube' }); got = ev.some(x => x.t === 'caught'); if (r.needSwitch) break; }
  if (!got) fail('보스를 레전더리볼로 못 잡음');
  else {
    const c = r.caughtQ[r.caughtQ.length - 1];
    if (c.boss || c.hpMul !== 1 || c.hp > E.maxHp(c) || c.hp < 1) fail('잡은 보스의 보스 표시·체력 배율이 남음');
    if (!r.battleOver || !(r.money > before)) fail('보스를 잡았는데 이긴 것으로 안 됨');
    if (!E.genRewards(r).some(id => D.ITEMS[id].tier === 2)) fail('보스를 잡은 뒤 레전더리 칸이 없음');
  }
  // 100층 관문: 첫 보스를 잡으면 다음 보스가 나와요
  const g = boss(100, 5); if (!g.rush || g.enemy.length < 2) fail('100층 관문이 아님');
  else { const ge = E.enemyMon(g); ge.hp = Math.floor(E.maxHp(ge) * 0.3); let c2 = false; for (let k = 0; k < 4 && !c2; k++) c2 = E.act(g, { kind: 'ball', ball: 'mcube' }).some(x => x.t === 'caught'); if (c2 && (g.battleOver || g.ei !== 1)) fail('관문 첫 보스를 잡았는데 다음 보스가 안 나옴'); }
  // 최종보스·패거리
  const f = boss(200, 6); const fe = E.enemyMon(f); fe.hp = 1; if (!E.ballBlock(f)) fail('최종보스를 잡을 수 있음');
  const t = boss(15, 8); if (t.kind !== 'trainer') fail('15층이 패거리가 아님'); else { E.enemyMon(t).hp = 1; if (!E.ballBlock(t)) fail('패거리를 잡을 수 있음'); }
  const wr = boss(12, 9); if (wr.kind === 'wild' && E.ballBlock(wr)) fail('야생인데 볼을 못 던짐');
}

{ // 레벨: 999에서 멈추지 않아요 (무한 모드 야생은 683층쯤부터 999를 넘음). 적보다 5 이상 높으면 경험치 0이라 층을 따라 올라가요
  if (!(E.BAL.levelCap > E.BAL.wildLevel(3000))) fail('레벨 끝이 무한 모드 야생보다 낮음');
  const r = E.newRun([1, 2, 3], 21, 'endless'); const m = r.party[0]; m.level = 999; m.xp = 0;
  for (let i = 0; i < 3; i++) E.applyItem(r, 'candy', 0); if (m.level !== 1002) fail('999에서 레벨이 멈춤 ' + m.level);
  const G = require('../src/guard.js'); m.level = 1500; m.hp = E.maxHp(m);
  const out = G.checkRun(r); if (m.level !== 1500 || out.some(x => /level/.test(x))) fail('판 검사가 999 넘는 레벨을 깎음 ' + out.join(','));
}

{ // 층 배율(적 전용)은 잡아도 따라오지 않아요 — 따라오면 무한 모드에서 강한 적을 잡을수록 우리도 끝없이 세져요
  let r = null;
  for (let sd = 1; sd < 40 && !r; sd++) { const q = E.newRun([1, 2, 3], 500 + sd, 'endless'); q.wave = 900; q.party.forEach(m => { m.level = 1500; m.hp = E.maxHp(m); }); E.startWave(q); if (q.kind === 'wild') r = q; }
  if (!r) fail('901층 야생 판을 못 만듦');
  else {
    const e = E.enemyMon(r); if (!(e.scale > 3)) fail('901층 적 배율이 없음 ' + e.scale);
    r.bag.mcube = 9; r.rng = (() => { let k = 0; return () => (k++ % 2 ? 0.3 : 0.001); })();
    let got = false; for (let k = 0; k < 4 && !got; k++) got = E.act(r, { kind: 'ball', ball: 'mcube' }).some(x => x.t === 'caught');
    while (E.nextCatch(r)) E.addCaught(r);
    if (!got) fail('901층 야생을 못 잡음');
    else if (r.party.some(m => m.scale)) fail('잡은 동료에게 적 층 배율이 남음');
    const o = E.newRun([1, 2, 3], 77); o.party[0].scale = 4.2; if (E.unpackRun(E.packRun(o)).party[0].scale) fail('예전 저장의 동료 층 배율이 남음');
  }
}

{ // 보스 체력 3구간: 2/3·1/3 선을 처음 넘을 때마다 분노(공격·속도 +1) 또는 방어막(최대 체력 1/5), 한 번에 두 선이면 둘 다
  let r = null;
  for (let sd = 1; sd < 60 && !r; sd++) { const q = E.newRun([1, 2, 3], 700 + sd); q.wave = 19; q.party.forEach(m => { m.level = 40; m.hp = E.maxHp(m); }); E.startWave(q); if (q.kind === 'boss') r = q; }
  if (!r) fail('보스 층을 못 만듦');
  else {
    const e = E.enemyMon(r), mx = E.maxHp(e), segs = ev => ev.filter(x => x.t === 'bossSeg');
    let ev = []; E.hurt(r, 1, e, Math.floor(mx * 0.2), ev); if (segs(ev).length) fail('2/3 위인데 구간이 깨짐');
    ev = []; E.hurt(r, 1, e, Math.floor(mx * 0.2), ev);
    const s1 = segs(ev); if (s1.length !== 1 || e.seg !== 1) fail('2/3 아래로 내려갔는데 구간이 안 깨짐 ' + s1.length);
    const st = r.stages[1], b = e.bt || {};
    if (s1[0] && s1[0].kind === 'rage' && !((st.atk || 0) >= 1)) fail('분노인데 공격이 안 오름');
    if (s1[0] && s1[0].kind === 'shield' && !(b.shield >= Math.floor(mx * E.BAL.bossSeg.shield))) fail('방어막이 정한 크기보다 작음');
    E.heal(r, 1, e, mx, []); ev = []; E.hurt(r, 1, e, Math.floor(mx * 0.4), ev); if (e.seg !== 1 || segs(ev).length) fail('회복 뒤 같은 구간이 다시 깨짐');
    const back = E.unpackRun(E.packRun(r)); if (E.enemyMon(back).seg !== 1) fail('깨진 구간 수가 저장되지 않음');
    // 한 번에 두 선
    let r2 = null;
    for (let sd = 1; sd < 60 && !r2; sd++) { const q = E.newRun([1, 2, 3], 800 + sd); q.wave = 29; q.party.forEach(m => { m.level = 40; m.hp = E.maxHp(m); }); E.startWave(q); if (q.kind === 'boss') r2 = q; }
    if (r2) { const e2 = E.enemyMon(r2); ev = []; E.hurt(r2, 1, e2, Math.floor(E.maxHp(e2) * 0.8), ev); if (segs(ev).length !== 2 || e2.seg !== 2) fail('한 번에 두 선을 넘었는데 ' + segs(ev).length + '번'); }
    // 보스가 아니면 없음
    const w = E.newRun([1, 2, 3], 9); w.wave = 2; E.startWave(w); const we = E.enemyMon(w); ev = []; E.hurt(w, 1, we, Math.floor(E.maxHp(we) * 0.8), ev); if (segs(ev).length || we.seg) fail('보스가 아닌데 구간이 깨짐');
  }
}

{ // 경쟁전(50층) 다양하게: 야생 일부는 모든 지역에서, 최근에 나온 종류는 덜 나오고, 전설은 어느 지역에서든
  const inHome = (r, id) => { const p = D.BIOMES[r.biome].pool; return ['c', 'u', 'r'].some(t => (p[t] || []).includes(id)); };
  let n = 0, off = 0, rep = 0;
  for (let sd = 1; sd <= 300; sd++) {
    const r = E.newRun([1, 2, 3], 4000 + sd, 'ranked'); r.wave = 1 + (sd % 3); E.startWave(r);
    if (r.kind !== 'wild' || r.group) continue;
    const id = E.formOf(r.enemy[0]).line; if (id < 0 || D.LINES[id].kind === 'L') continue;
    n++; if (!inHome(r, id)) off++;
  }
  const f = off / Math.max(1, n); if (!(f > 0.15 && f < 0.45)) fail(`경쟁전: 다른 지역 캐릭터 비율이 이상함 ${off}/${n}`);
  const c = E.newRun([1, 2, 3], 77, 'classic'); let cOff = 0;
  for (let k = 0; k < 8; k++) { c.battleOver = true; c.wave = 1 + k % 3; E.startWave(c); if (c.kind === 'wild' && !c.group && !inHome(c, E.formOf(c.enemy[0]).line)) cOff++; }
  if (cOff) fail('일반 모드에 다른 지역 캐릭터가 섞임');
  // 같은 판에서 최근 6층 안에 나온 종류는 덜 나와요 (기록이 6개를 넘지 않음)
  const q = E.newRun([1, 2, 3], 91, 'ranked'); for (let k = 0; k < 12; k++) { q.battleOver = true; q.wave = 1 + (k % 4); E.startWave(q); }
  if (!(Array.isArray(q.recentLines) && q.recentLines.length <= E.BAL.ranked.recent && q.recentLines.length > 0)) fail('경쟁전: 최근 나온 종류 기록이 이상함');
  // 전설: 전설이 없는 지역(새벽 들판)에서도 나와요
  const keep = E.BAL.ranked.legend.wild; E.BAL.ranked.legend.wild = 1;
  const lr = E.newRun([1, 2, 3], 5, 'ranked'); lr.wave = 11; lr.biome = 0; lr.nextBiome = 0; lr.battleOver = true; const lev = E.startWave(lr);
  E.BAL.ranked.legend.wild = keep;
  if (lr.kind === 'wild' && !lev.some(e => e.t === 'legend')) fail('경쟁전: 전설 없는 지역에서 전설이 안 나옴');
  E.BAL.legend.wild = 1; const cr = E.newRun([1, 2, 3], 5); cr.wave = 30; cr.biome = 0; cr.nextBiome = 0; cr.battleOver = true; const cev = E.startWave(cr); E.BAL.legend.wild = 0.001;
  if (cr.kind === 'wild' && cev.some(e => e.t === 'legend')) fail('일반 모드: 전설 없는 지역에서 전설이 나옴');
}

if (errs.length) { console.log(errs.join('\n')); process.exit(1); }
console.log(`특별 층 돼지마차 ${cnt.shop} · 보물상자 ${cnt.chest} · 무리 ${(gr * 100).toFixed(1)}% ${JSON.stringify(cnt.sizes)} — no errors`);
