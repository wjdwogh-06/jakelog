// 종족값 규칙 검사 (AGENTS.md "종족값 규칙")
// 사용법: node tests/stats.js   → 문제가 없으면 "no errors"
const D = require('../src/data.js');
const R = D.BST_RULE;
const errs = [];
const sum = b => b.hp + b.atk + b.def + b.spd;
const inR = (x, [a, b]) => x >= a && x <= b;

function checkStats(name, b) {
  const t = sum(b);
  for (const [k, v] of Object.entries(b)) {
    if (!Number.isInteger(v)) errs.push(`${name}: ${k} ${v} 정수가 아님`);
    if (v < R.stat[0] || v > R.stat[1]) errs.push(`${name}: ${k} ${v} (능력치 하나는 ${R.stat[0]}~${R.stat[1]})`);
    if (v > t * R.share) errs.push(`${name}: ${k} ${v}가 합계 ${t}의 ${R.share * 100}%를 넘음`);
  }
  return t;
}

for (const L of D.LINE_LIST) {
  const totals = L.forms.map(f => checkStats(f.name, f.base));
  const last = L.forms.length - 1;
  L.forms.forEach((f, st) => {
    const t = totals[st];
    if (t !== D.stageBST(L.kind, L.cost, st)) errs.push(`${f.name}: 합계 ${t}가 공식 값과 다름`);
    if (L.kind === 'L') { if (!inR(t, R.legendBand)) errs.push(`${f.name}: 전설 합계 ${t} (${R.legendBand.join('~')})`); return; }
    if (st === last) {
      const band = R.costBand.find(([a, b]) => L.cost >= a && L.cost <= b);
      if (!band) errs.push(`${f.name}: 코스트 ${L.cost}에 맞는 합계 범위가 없음`);
      else if (!inR(t, band.slice(2))) errs.push(`${f.name}: 코스트 ${L.cost}인데 합계 ${t} (${band[2]}~${band[3]})`);
    } else if (st === 0) {
      if (!inR(t, R.first)) errs.push(`${f.name}: 진화 전 합계 ${t} (${R.first.join('~')})`);
    } else if (!inR(t, R.mid)) errs.push(`${f.name}: 중간 단계 합계 ${t} (${R.mid.join('~')})`);
    if (st > 0 && t <= totals[st - 1]) errs.push(`${f.name}: 진화했는데 합계가 안 오름`);
  });
}
// 코스트가 오르면 최종 합계도 올라야 해요
for (let c = 2; c <= 7; c++) if (R.final[c] <= R.final[c - 1]) errs.push(`코스트 ${c} 합계가 ${c - 1}보다 높지 않음`);
// 전설·최종보스, 그리고 모든 역할이 규칙을 지키는지 (아직 없는 조합도 미리 확인)
for (const role of Object.keys(D.ROLE_W)) {
  checkStats(`전설(${role})`, D.makeStats(R.legend, role));
  for (const c of Object.keys(R.final)) checkStats(`코스트${c}(${role})`, D.makeStats(R.final[c], role));
}
if (sum(D.FORMS.boss.base) !== R.boss) errs.push(`최종보스 합계 ${sum(D.FORMS.boss.base)} (${R.boss})`);
checkStats('최종보스', D.FORMS.boss.base);

if (errs.length) { console.log(errs.join('\n')); process.exit(1); }
console.log(`${D.LINE_LIST.length}라인 ${Object.keys(D.FORMS).length}형태 검사 — no errors`);
