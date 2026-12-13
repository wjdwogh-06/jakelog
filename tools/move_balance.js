// 기술 밸런스 확인: 실제 엔진으로 "그 기술을 쓸 수 있으면 쓰고, 아니면 위력 70 기준 공격"을 6턴 동안 써서
// 턴당 피해를 "기준 공격만 쓸 때"와 비교해요(1.00 = 같음). 상성·자속 없는 시험 캐릭터끼리, 상대는 매 턴 박치기.
// 사용법: node tools/move_balance.js   (몇십 초 걸려요)
// 조건부 기술(모은 기운 뱉기·고통 터뜨리기·쌓인 힘 등)은 조건이 없어서 낮게 나오는 게 정상이고,
// 체력 비율로 피해를 주는 기술(반토막 내기·물귀신 작전·얼음 관·모든 걸 걸기)은 이 방법으로는 못 재서 뺐어요.
const D = require('../src/data.js'), E = require('../src/engine.js');
const M = D.MOVES;
D.FORMS.TA = { id: 'TA', line: -1, stage: 0, name: '시험A', types: [], base: D.makeStats(480, 'bal') };
D.FORMS.TD = { id: 'TD', line: -1, stage: 0, name: '시험D', types: ['normal'], base: D.makeStats(480, 'bal') };
M.normal_ref = { name: '기준', type: 'normal', grade: 'common', cat: 'atk', pow: 70, acc: 100, tag: '기본', desc: '' };
const LV = { common: 12, uncommon: 25, rare: 40, epic: 60 };
const SKIP = ['normal_halve', 'water_drag', 'ice_coffin', 'normal_gamble', 'normal_ref'];
function trial(id, seed, lv) {
  const r = E.newRun([1, 2, 3], seed); r.askLearn = false; r.wave = lv; E.startWave(r);
  r.fx = null; r.field = null; r.kind = 'trainer'; r.group = 0;
  const a = E.newMon('TA', lv); a.moves = [id, 'normal_ref']; a.hp = E.maxHp(a);
  const d = E.newMon('TD', lv); d.moves = ['tackle']; d.hp = 1e6;   // 쓰러지지 않게(최대 체력은 그대로라 % 피해는 정상)
  r.party = [a]; r.active = 0; r.enemy = [d]; r.ei = 0; r.stages = [{}, {}];
  const mx = E.maxHp(d); let t = 0;
  for (t = 0; t < 6 && a.hp > 0 && !r.battleOver; t++) {
    let i = E.moveBlock(r, 0, a, id) ? 1 : 0;
    if (id === 'fire_fuse' && r.fuse && r.fuse[1]) i = 1;
    E.act(r, { kind: 'move', i });
  }
  return (1e6 - d.hp) / Math.max(1, t) / mx;
}
const rows = [];
for (const id of Object.keys(M)) {
  const mv = M[id]; if (mv.hidden || mv.cat !== 'atk' || !LV[mv.grade] || SKIP.includes(id)) continue;
  let x = 0, ref = 0;
  for (let s = 1; s <= 40; s++) { x += trial(id, s * 7, LV[mv.grade]); ref += trial('normal_ref', s * 7, LV[mv.grade]); }
  rows.push({ id, g: mv.grade, name: mv.name, v: x / ref });
}
for (const g of Object.keys(LV)) {
  const a = rows.filter(r => r.g === g).sort((p, q) => p.v - q.v), q = k => a[Math.min(a.length - 1, Math.floor(k * a.length))].v.toFixed(2);
  console.log(`${g} ${a.length}개 · 25% ${q(0.25)} · 중간 ${q(0.5)} · 75% ${q(0.75)}`);
  console.log('  낮음:', a.slice(0, 6).map(r => `${r.name} ${r.v.toFixed(2)}`).join(', '));
  console.log('  높음:', a.slice(-4).map(r => `${r.name} ${r.v.toFixed(2)}`).join(', '));
}
