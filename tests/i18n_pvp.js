// 경쟁전 서버는 한국어로 전투 글을 만들어 보내요. 화면은 I18N.trEv 로 그 글을 고른 언어로 바꿔요.
// 같은 1대1 판을 한국어 엔진과 번역 엔진으로 똑같이 돌려서, 한국어 글을 trEv 로 바꾼 것이 번역 엔진이 직접 만든 글과 같은지 봐요.
// 사용법: node tests/i18n_pvp.js [언어=en] [판 수=150]  → "no errors" (다른 글이 조금 있으면 목록)
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const I18N = require('../src/i18n.js');
globalThis.I18N = I18N;   // 화면처럼: 엔진이 언어를 알게 (조사 빼기)
const [MODE, LANG = 'en', NS = '150'] = process.argv[2] === 'gen' ? ['gen', process.argv[3], process.argv[4]] : ['main', process.argv[2], process.argv[3]];
const N = +NS || 150;
const dictOf = l => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'i18n', l + '.json'), 'utf8'));
if (MODE === 'gen') {
  // 이 언어로 엔진을 켜서(데이터 표 번역 → 엔진 불러오기) 판들을 돌리고 글을 JSON 으로 내보내요
  if (LANG !== 'ko') I18N.load(LANG, dictOf(LANG));
  const D = require('../src/data.js');
  I18N.applyData([D.MOVE_GRADES, D.EFFECTS, D.FIELDS, D.WARP, D.MOVES, D.PASSIVES, D.TYPES, D.LINES_RAW, D.LINES, D.FORMS, D.FINAL_BOSS, D.BIOMES, D.GIMMICKS, D.ITEMS, D.TIER_NAMES, D.GACHA_GRADES, D.RANK_TIERS, D.SHOP, D.DICE_FX, D.DICE_KIND, D.STATUS, require('../src/passives.js').PASSIVES].filter(Boolean));
  const E = require('../src/engine.js');
  const LINES = D.LINE_LIST.filter(L => L.forms.length), HELD = Object.keys(D.ITEMS).filter(k => D.ITEMS[k].held).sort();
  let rs = 777; const R = () => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; return (rs >>> 0) / 4294967296; };
  const team = n => Array.from({ length: n }, () => {
    const L = LINES[Math.floor(R() * LINES.length)], f = L.forms[Math.floor(R() * L.forms.length)], lv = 20 + Math.floor(R() * 60);
    const held = {}; if (R() < 0.7) held[HELD[Math.floor(R() * HELD.length)]] = 1 + Math.floor(R() * 3);
    const awake = R() < 0.5;
    return { formId: f.id, level: lv, moves: E.pickMoves(f, lv, Math.floor(R() * 1e9)), held, awake, awake3: awake && L.kind === 'L' && R() < 0.7, shiny: 0, grow: {} };
  });
  const out = [];
  for (let g = 0; g < N; g++) {
    const run = E.pvpNew(team(1 + Math.floor(R() * E.BAL.party)), team(1 + Math.floor(R() * E.BAL.party)), (g * 2654435761) >>> 0).run;
    let n = 0;
    while (!run.over && n++ < 400) {
      const need = E.pvpNeeds(run), ev = E.pvpTurn(run, need[0] ? E.pvpAuto(run, 0) : null, need[1] ? E.pvpAuto(run, 1) : null);
      for (const side of [0, 1]) for (const e of E.pvpEvents(ev, side)) { if (typeof e.text === 'string') out.push(e.text); if (typeof e.name === 'string') out.push(e.name); }
    }
  }
  process.stdout.write(JSON.stringify(out));
  return;
}
const gen = l => JSON.parse(execFileSync(process.execPath, [__filename, 'gen', l, String(N)], { maxBuffer: 1 << 28 }).toString());
const ko = gen('ko'), tr = gen(LANG);
I18N.load(LANG, dictOf(LANG));
if (ko.length !== tr.length) { console.log(`글 수가 달라요: 한국어 ${ko.length} · ${LANG} ${tr.length} (판이 언어에 따라 달라짐)`); process.exit(1); }
const bad = new Map(); let left = 0, diff = 0;
const t0 = Date.now();
ko.forEach((k, i) => {
  const t = I18N.trEv(k);
  if (/[가-힣]/.test(t)) { left++; if (!bad.has(k)) bad.set(k, '한글 남음 → ' + t); }
  else if (t !== tr[i]) { diff++; if (!bad.has(k)) bad.set(k, `다름\n    번역: ${t}\n    엔진: ${tr[i]}`); }
});
console.log(`[${LANG}] 글 ${ko.length}개 (서로 다른 글 ${new Set(ko).size}) · 한글 남음 ${left} · 엔진 글과 다름 ${diff} · ${((Date.now() - t0) / 1000).toFixed(1)}초`);
console.log([...bad].slice(0, 40).map(([k, v]) => '  ' + k + '\n    ' + v).join('\n') || 'no errors');
