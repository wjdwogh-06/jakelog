// 캐릭터 1대1 리그: 모든 최종 모습끼리 같은 레벨로 한 판씩(자리 바꿔 두 번) 붙여서 승률을 봐요.
// 능력치·기술·패시브를 바꾼 뒤 너무 세거나 약한 캐릭터를 찾는 데 써요. 둘 다 엔진 AI(pvpAuto)로 싸워요.
// 사용법: node tools/duel.js [레벨=50] [awake]     · awake를 붙이면 두 번째 패시브도 켜요
//        결과: 승률 높은 순 목록 + 코스트별 평균. JSON이 필요하면 DUEL_JSON=파일경로
const E = require('../src/engine.js'), D = require('../src/data.js');
const LV = +process.argv[2] || 50, AWAKE = process.argv.includes('awake');
const finals = D.LINE_LIST.map(L => ({ L, f: L.forms[L.forms.length - 1] }));
const mon = (f, seed) => ({ formId: f.id, level: LV, moves: E.pickMoves(f, LV, seed), held: {}, awake: AWAKE, shiny: 0, grow: {} });
const score = new Map(finals.map(x => [x.L.id, { w: 0, n: 0 }]));
let games = 0, turns = 0;
const t0 = Date.now();
for (let i = 0; i < finals.length; i++) for (let j = i + 1; j < finals.length; j++) {
  for (const flip of [0, 1]) {
    const a = finals[flip ? j : i], b = finals[flip ? i : j], seed = (i * 131 + j * 7 + flip) >>> 0;
    const run = E.pvpNew([mon(a.f, seed)], [mon(b.f, seed + 1)], seed * 2654435761 >>> 0).run;
    let n = 0;
    while (!run.over && n++ < 300) {
      const need = E.pvpNeeds(run);
      E.pvpTurn(run, need[0] ? E.pvpAuto(run, 0) : null, need[1] ? E.pvpAuto(run, 1) : null);
    }
    turns += n; games++;
    const sa = score.get(a.L.id), sb = score.get(b.L.id);
    sa.n++; sb.n++;
    if (!run.over || run.winner < 0) { sa.w += 0.5; sb.w += 0.5; }
    else if (run.winner === 0) sa.w++; else sb.w++;
  }
}
const rows = finals.map(({ L, f }) => ({ id: L.id, name: f.name, cost: L.cost, base: f.base, rate: score.get(L.id).w / score.get(L.id).n }));
rows.sort((a, b) => b.rate - a.rate);
console.log(`Lv${LV}${AWAKE ? ' · 패시브 둘 다' : ''} · ${games}판 · 평균 ${(turns / games).toFixed(1)}턴 · ${((Date.now() - t0) / 1000).toFixed(1)}초`);
for (const r of rows) console.log(`${(r.rate * 100).toFixed(0).padStart(3)}%  c${r.cost}  #${r.id} ${r.name}  ${r.base.hp}/${r.base.atk}/${r.base.def}/${r.base.spd}`);
const byCost = {};
for (const r of rows) (byCost[r.cost] = byCost[r.cost] || []).push(r.rate);
console.log('코스트별 평균 승률: ' + Object.keys(byCost).sort().map(c => `c${c} ${(byCost[c].reduce((a, b) => a + b) / byCost[c].length * 100).toFixed(0)}%`).join(' · '));
if (process.env.DUEL_JSON) require('fs').writeFileSync(process.env.DUEL_JSON, JSON.stringify(rows));
