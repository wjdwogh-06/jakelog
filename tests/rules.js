// 기획에서 정한 규칙이 코드에 그대로인지 숫자로 확인 (이로치 확률·행운력·선물 상자·파티·경쟁전). 사용법: node tests/rules.js → "no errors"
const E = require('../src/engine.js'), D = require('../src/data.js');
const out = [], ok = (c, m) => out.push((c ? 'OK  ' : 'BAD ') + m);
ok(Math.abs(E.BAL.shinyRate - 1 / 1029) < 1e-12, '야생 이로치 1/1029');
ok(Math.abs(E.BAL.gachaShiny - 1 / 500) < 1e-12, '뽑기 이로치 1/500');
ok(E.BAL.luck.max === 14, '행운력 최대 14');
// 행운 2(색 이로치)가 행운 1(반짝이)보다 드물게: shinyColor 비율 < 0.5
ok(E.BAL.shinyColor < 0.5, `색 이로치(행운 +2)가 반짝이보다 드묾 (${E.BAL.shinyColor})`);
// 선물 상자: 같은 씨앗이면 이로치·해방 유무와 상관없이 같은 등급
let same = 0, n = 0;
for (let s = 1; s <= 200; s++) for (const tier of [2, 5]) {
  const a = E.newRun([1, 2, 3], s, 'classic', { strict: true, gifts: E.BAL.gifts.max, giftTier: tier });
  const b = E.newRun([1, 2, 3], s, 'classic', { strict: true, gifts: E.BAL.gifts.max, giftTier: tier, shiny: [1, 2, 3] });
  const ga = E.startGifts(a), gb = E.startGifts(b); n++;
  if (JSON.stringify((ga || []).map(x => x.tier)) === JSON.stringify((gb || []).map(x => x.tier))) same++;
}
ok(same === n, `선물 상자 등급이 이로치 행운력과 무관 (${same}/${n})`);
// 티어가 높을수록 좋은 상자
const avg = t => { let s = 0; for (let i = 1; i <= 300; i++) { const r = E.newRun([1, 2], 1000 + i, 'classic', { strict: true, gifts: E.BAL.gifts.max, giftTier: t }); s += (E.startGifts(r) || []).reduce((a, x) => a + (x.tier || 0), 0); } return s / 300; };
const a0 = avg(0), a3 = avg(3), a5 = avg(5); ok(a0 < a3 && a3 < a5, `티어가 오를수록 상자 등급 평균이 오름 (${a0.toFixed(2)} < ${a3.toFixed(2)} < ${a5.toFixed(2)})`);
ok(E.stoneYield('1-0', 0) === 1 && E.stoneYield('1-0', 1) === 5 && E.stoneYield('1-0', 2) === 10, '강화석: 잡기·뽑기 1개 · 반짝이 이로치 5개 · 색까지 다른 이로치 10개');
ok(!D.GACHA_GRADES.some(g => 'shard' in g), '조각 없음');
ok(E.BAL.party === 6, '파티 최대 6');
ok(E.BAL.ranked && E.BAL.ranked.maxWave === 50, '경쟁전 50층');
console.log(out.join("\n"));
const bad = out.filter(l => l.startsWith("BAD"));
console.log(bad.length ? bad.length + " errors" : "no errors"); if (bad.length) process.exit(1);
