// 캐릭터 출현 점검: 모드마다(일반 200층 · 엔드리스 · 경쟁전 50층) 층을 많이 만들어 보고, 모든 캐릭터·진화 모습이 적으로 나오는지,
// 어디서(야생·패거리·보스·전설·관문) 몇 층부터 얼마나 자주 나오는지 봐요. 전투는 하지 않고 층 만들기(startWave)만 돌려요.
// 사용법: node tools/spawn_audit.js [판 수=1500] [엔드리스 층=400]   → 안 나오는 캐릭터가 없으면 "no errors"
const D = require('../src/data.js'), E = require('../src/engine.js');
const N = +process.argv[2] || 1500, END_W = +process.argv[3] || 400;
const LINES = D.LINE_LIST.filter(L => L.forms.length);
const errs = [];
const kindOf = r => r.rush ? '관문' : r.legendBoss ? '전설' : r.kind === 'wild' ? (r.enemy.some(m => D.LINES[D.FORMS[m.formId].line] && D.LINES[D.FORMS[m.formId].line].kind === 'L') ? '전설' : '야생') : r.kind === 'trainer' ? '패거리' : r.kind === 'boss' ? '보스' : r.kind;

function audit(mode, maxW) {
  const seen = new Map(), forms = new Map(), runs = new Map();   // 계열 → { n, first, kinds{}, biomes Set } · 모습 → 횟수 · 계열 → 만난 판 수
  let floors = 0;
  for (let g = 0; g < N; g++) {
    const r = E.newRun([1, 2, 3], (g + 1) * 2654435761 >>> 0, mode), met = new Set();
    while (r.wave < maxW && !r.over) {
      const before = r.wave; E.startWave(r); if (r.wave === before) break;
      floors++;
      if (r.enemy && r.enemy.length && ['wild', 'trainer', 'boss'].includes(r.kind)) {
        const k = kindOf(r);
        for (const m of r.enemy) {
          const f = D.FORMS[m.formId]; if (!f || f.line < 0) continue;
          const s = seen.get(f.line) || { n: 0, first: Infinity, kinds: {}, biomes: new Set() };
          s.n++; s.first = Math.min(s.first, r.wave); s.kinds[k] = (s.kinds[k] || 0) + 1; s.biomes.add(r.biome); seen.set(f.line, s);
          forms.set(m.formId, (forms.get(m.formId) || 0) + 1); met.add(f.line);
        }
      }
      r.battleOver = true; r.enemy = []; r.caughtQ = []; r.pendingCatch = null;
    }
    for (const id of met) runs.set(id, (runs.get(id) || 0) + 1);
  }
  const total = [...seen.values()].reduce((a, s) => a + s.n, 0);
  console.log(`\n[${mode}] ${N}판 · 층 ${floors.toLocaleString()}개 (최대 ${maxW}층) · 나온 적 ${total.toLocaleString()}마리`);
  const miss = LINES.filter(L => !seen.has(L.id));
  if (miss.length) errs.push(`${mode}: 적으로 한 번도 안 나온 캐릭터 — ${miss.map(L => `${L.forms[0].name}(${L.id})`).join(', ')}`);
  const missF = LINES.flatMap(L => L.forms).filter(f => !forms.has(f.id));
  console.log(`  안 나온 진화 모습 ${missF.length}개${missF.length ? ': ' + missF.map(f => f.name).join(', ') : ''}`);
  // 드문 캐릭터(전체의 0.05% 미만)와 새 캐릭터(89~91) 자세히
  const per = id => (seen.get(id) || { n: 0 }).n / Math.max(1, total) * 100;
  const rare = LINES.filter(L => seen.has(L.id) && per(L.id) < 0.05 && L.kind !== 'L');
  if (rare.length) console.log(`  아주 드문 일반 캐릭터(0.05% 미만): ${rare.map(L => `${L.forms[0].name} ${per(L.id).toFixed(3)}%`).join(', ')}`);
  const show = L => { const s = seen.get(L.id); return s ? `${L.forms[0].name}(${L.id}) ${per(L.id).toFixed(2)}% · ${s.first}층부터 · ${Object.entries(s.kinds).map(([k, v]) => k + ' ' + v).join(' ')} · 지역 ${[...s.biomes].map(b => D.BIOMES[b].name).join('/')}` : `${L.forms[0].name}(${L.id}) 안 나옴`; };
  const pr = id => ((runs.get(id) || 0) / N * 100);
  console.log('  한 판에 한 번이라도 만날 확률 — 낮은 10종: ' + LINES.filter(L => L.kind !== 'L').sort((a, b) => pr(a.id) - pr(b.id)).slice(0, 10).map(L => `${L.forms[0].name}(${L.id}) ${pr(L.id).toFixed(0)}%`).join(' · '));
  const avg = LINES.filter(L => L.kind !== 'L').reduce((a, L) => a + pr(L.id), 0) / LINES.filter(L => L.kind !== 'L').length;
  console.log(`  (일반 캐릭터 평균 ${avg.toFixed(0)}%) 새 캐릭터: ` + LINES.filter(L => L.id >= 89).map(L => `${L.forms[0].name} ${pr(L.id).toFixed(0)}%`).join(' · '));
  console.log('  새 캐릭터: ' + LINES.filter(L => L.id >= 89).map(show).join('\n             '));
  console.log('  전설: ' + LINES.filter(L => L.kind === 'L').map(L => { const s = seen.get(L.id); return `${L.forms[0].name} ${s ? s.n : 0}번${s ? '(' + s.first + '층~)' : ''}`; }).join(' · '));
  return { seen, missF };
}
audit('classic', 200);
audit('endless', END_W);
audit('ranked', E.BAL.ranked.maxWave);
// 뽑기: 모든 캐릭터가 어느 뽑기 등급에 들어 있는지 (data.js GACHA_GRADES 코스트 범위)
const G = D.GACHA_GRADES || [];
const inG = (g, c) => { const [a, b = a] = String(g.cost).split('~').map(Number); return c >= a && c <= b; };
const noGacha = LINES.filter(L => !G.some(g => inG(g, L.cost)));
console.log(`\n뽑기 등급 ${G.length}개 · 어느 등급에도 없는 캐릭터 ${noGacha.length ? noGacha.map(L => L.forms[0].name).join(', ') : '없음'}`);
console.log(errs.length ? errs.join('\n') : 'no errors');
