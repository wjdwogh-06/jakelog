// 패시브가 실제로 먹는지 점검: 같은 씨앗으로 '그 패시브를 켠 판'과 '그 패시브만 끈 판'(BAL.pasOff)을 봇이 똑같이 돌려요.
// 엔진은 씨앗이 같으면 늘 똑같이 흘러가니까, 판 흐름(사건·체력·돈·보상·레벨)이 한 번이라도 달라지면 그 패시브는 '살아 있음'.
// 정해진 판·층 안에서 한 번도 안 달라지면 '확인 필요' — 드문 상황에서만 터지는 패시브이거나, 글만 있고 안 먹는 패시브예요.
// 그리고 켠 판에서 패시브 이름이 화면에 떴는지(pas 사건)도 세요 → 안 뜨는(조용한) 패시브 목록.
// 사용법: node tools/pas_live.js [씨앗 수=6] [층=25] [캐릭터 번호…]
const crypto = require('crypto');
const E = require('../src/engine.js'), D = require('../src/data.js'), { PASSIVES } = require('../src/passives.js');
const PT = require('./playtest.js');
const SEEDS = +process.argv[2] || 6, FLOORS = +process.argv[3] || 25, ONLY = process.argv.slice(4).map(Number);
const ST = { starters: [], awake: false }, BOT = process.env.BOT || 'lead';

function play(lineId, slot, seed, off) {
  E.BAL.pasOff = off ? { [slot + ':' + lineId]: true } : null;
  const mates = [1, 2, 3, 10, 20].filter(x => x !== lineId && D.LINES[x]).slice(0, 2);
  const opts = { awake: slot === 'p1' ? [] : [lineId], awake3: slot === 'p3' ? [lineId] : [] };
  const run = E.newRun([lineId, ...mates], seed, 'classic', opts);
  run.money = 400;   // 상점·마차 패시브도 볼 수 있게 돈을 조금
  const h = crypto.createHash('sha1'), name = PASSIVES[lineId][slot][0];
  let shown = 0;
  const eat = evs => { for (const x of evs) { h.update(JSON.stringify(x)); if (x.t === 'pas' && x.name === name) shown++; } };
  while (!run.over && run.wave < FLOORS) {
    eat(E.startWave(run));
    if (run.kind === 'chest') eat(E.openChest(run) || []);
    const special = run.kind === 'shop' || run.kind === 'chest';
    const bs = { led: false, sw: 0 };
    let turns = 0;
    while (!special && !run.battleOver && !run.over && turns++ < 300) {
      const ev = E.act(run, run.needSwitch || BOT === 'smart' ? PT.chooseAction(run, ST, bs) : E.botAction(run)); eat(ev);   // 기본: 패시브 주인이 계속 싸우게(엔진 봇). BOT=smart 면 바꿔 가며 싸우는 봇
      if (ev.some(x => x.t === 'fled')) break;
      if (ev.some(x => x.t === 'send' && x.side === 1)) { bs.led = false; bs.sw = 0; bs.whittle = 0; }
      while (E.nextCatch(run)) { if (run.party.length < E.BAL.party) E.addCaught(run); else E.addCaught(run, -1); }
    }
    if (run.over) break;
    if (!special) { PT.takeRewards(run, ST); PT.shop(run, ST); }
    if (E.playerMon(run).hp <= 0) { const i = run.party.findIndex(m => m.hp > 0); if (i < 0) break; E.setLead(run, i); }
    h.update(JSON.stringify({ w: run.wave, money: run.money, bag: run.bag, party: run.party.map(m => [m.formId, m.level, m.hp, m.xp, m.held || null, E.movesOf(m)]) }));
  }
  E.BAL.pasOff = null;
  return { sig: h.digest('hex'), shown, wave: run.wave };
}

const rows = [];
for (const L of D.LINE_LIST) {
  if (ONLY.length && !ONLY.includes(L.id)) continue;
  const P = PASSIVES[L.id]; if (!P) continue;
  for (const slot of ['p1', 'p2', 'p3']) {
    if (!P[slot]) continue;
    let diff = 0, shown = 0, waves = 0;
    for (let s = 1; s <= SEEDS; s++) {
      const on = play(L.id, slot, 1000 + s * 7919, false), off = play(L.id, slot, 1000 + s * 7919, true);
      if (on.sig !== off.sig) diff++;
      shown += on.shown; waves += on.wave;
    }
    rows.push({ id: L.id, name: L.forms[L.forms.length - 1].name, slot, pname: P[slot][0], diff, shown, waves: Math.round(waves / SEEDS) });
  }
}
const dead = rows.filter(r => !r.diff), quiet = rows.filter(r => r.diff && !r.shown);
console.log(`패시브 ${rows.length}개 · 씨앗 ${SEEDS} · ${FLOORS}층`);
console.log(`\n[확인 필요] 켠 판과 끈 판이 한 번도 안 달라짐 (${dead.length}개)`);
for (const r of dead) console.log(`  ${r.id} ${r.name} ${r.slot} '${r.pname}' (평균 ${r.waves}층까지)`);
console.log(`\n[조용함] 먹긴 하는데 화면에 이름이 안 뜸 (${quiet.length}개)`);
for (const r of quiet) console.log(`  ${r.id} ${r.name} ${r.slot} '${r.pname}' 달라진 판 ${r.diff}/${SEEDS}`);
console.log(`\n[살아 있음] ${rows.length - dead.length}개`);
if (process.env.ALL) for (const r of rows) console.log(`  ${r.id} ${r.slot} 달라짐 ${r.diff}/${SEEDS} · 이름 뜸 ${r.shown}`);
