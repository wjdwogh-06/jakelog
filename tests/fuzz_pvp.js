// 1대1 엔진 퍼징: 무작위 팀·무작위(이상한 것 포함) 행동으로 수천 판. 찾는 것: 예외 · 값 이상 · 안 끝나는 판 · 시점(view) 이상
//   + 같은 팀끼리(거울전) 붙였을 때 0쪽·1쪽 승률이 한쪽으로 쏠리면 규칙이 한쪽만 봐주는 것 (공정성 버그)
// 사용법: node tests/fuzz_pvp.js [판 수=600]  → "no errors"
const E = require('../src/engine.js'), D = require('../src/data.js');
const N = +process.argv[2] || 600;
const found = new Map(), note = (k, m) => { if (!found.has(k)) found.set(k, m); };
const HELD = Object.keys(D.ITEMS).filter(k => D.ITEMS[k].held);
const LINES = D.LINE_LIST.filter(L => L.forms.length);
function team(r, n) {
  return Array.from({ length: n }, (_, i) => {
    const L = LINES[Math.floor(r() * LINES.length)], f = L.forms[Math.floor(r() * L.forms.length)], lv = 20 + Math.floor(r() * 60);
    const held = {}; if (r() < 0.7) held[HELD[Math.floor(r() * HELD.length)]] = 1 + Math.floor(r() * 3);
    const awake = r() < 0.5, awake3 = awake && L.kind === 'L' && r() < 0.7;   // 전설은 세 번째 패시브도
    return { formId: f.id, level: lv, moves: E.pickMoves(f, lv, Math.floor(r() * 1e9)), held, awake, awake3, shiny: Math.floor(r() * 3), grow: r() < 0.3 ? { atk: 2 } : {} };
  });
}
const WEIRD = [null, undefined, { kind: 'switch', i: '1' }, { kind: 'switch', i: NaN }, { kind: 'switch', i: -1 }, { kind: 'switch', i: 99 }, { kind: 'move', i: 7 }, { kind: 'move', i: 'x' }, { kind: 'ball', ball: 'mcube' }, { kind: 'run' }, 'x', { kind: 'switch', i: 'constructor' }];
function check(run, tag) {
  for (const [s, t] of [[0, run.party], [1, run.enemy]]) for (const m of t) {
    if (!Number.isFinite(m.hp) || m.hp < 0 || m.hp > E.maxHp(m)) note('hp' + s, `${tag}: ${s}쪽 ${m.formId} hp ${m.hp}/${E.maxHp(m)}`);
  }
  for (let k = 0; k < run.ei; k++) if (run.enemy[k].hp > 0) note('order', `${tag}: 1쪽 순서 규칙 깨짐 ei=${run.ei}`);
  if (!run.over) {
    const need = E.pvpNeeds(run);
    if (!need[0] && !need[1]) note('noneed', `${tag}: 끝나지 않았는데 아무도 고를 차례가 아님`);
    for (const s of [0, 1]) {
      if (!need[s]) continue;
      const a = E.pvpAuto(run, s);
      if (!a || !E.pvpValid(run, s, a)) note('auto' + s, `${tag}: ${s}쪽 자동 행동이 규칙에 안 맞음 ${JSON.stringify(a)}`);
    }
    for (const s of [0, 1]) { const v = E.pvpView(run, s); if (!v.party[v.active] || !v.enemy[v.ei]) note('view' + s, `${tag}: ${s}쪽 화면 상태에 캐릭터 없음`); if (v.party.length !== (s ? run.enemy : run.party).length) note('viewlen', `${tag}: 화면 팀 수 다름`); }
  }
}
let rs = 12345; const R = () => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; return (rs >>> 0) / 4294967296; };
let turns = 0, mirror = [0, 0, 0];
const t0 = Date.now();
for (let g = 0; g < N; g++) {
  const isMirror = g % 2 === 0, A = team(R, 1 + Math.floor(R() * E.BAL.party)), B = isMirror ? JSON.parse(JSON.stringify(A)) : team(R, 1 + Math.floor(R() * E.BAL.party));   // 파티 최대 수만큼
  for (const T of [A, B]) { const bad = E.pvpCheckTeam(T); if (bad) note('team', '만든 팀이 검사에 걸림: ' + bad); }
  let run;
  try { run = E.pvpNew(A, B, (g * 2654435761) >>> 0).run; } catch (e) { note('new' + e.message.slice(0, 20), `pvpNew 예외 ${e.message}`); continue; }
  let n = 0;
  while (!run.over && n++ < 700) {
    const need = E.pvpNeeds(run), act = s => (!need[s] ? (R() < 0.05 ? E.pvpAuto(run, 1 - s) : null) : isMirror ? E.pvpAuto(run, s) : R() < 0.2 ? WEIRD[Math.floor(R() * WEIRD.length)] : E.pvpAuto(run, s));
    let ev;
    try { ev = E.pvpTurn(run, act(0), act(1)); } catch (e) { note('turn' + e.message.slice(0, 20), `pvpTurn 예외 ${e.message} (${g}판 ${n}턴)`); break; }
    try { E.pvpEvents(ev, 1); } catch (e) { note('ev', `pvpEvents 예외 ${e.message}`); }
    check(run, `${g}판 ${n}턴`);
  }
  if (!run.over) note('long', `${g}판이 700턴 넘게 안 끝남`);
  turns += n;
  if (isMirror) mirror[run.winner < 0 ? 2 : run.winner]++;
}
const tot = mirror[0] + mirror[1], share = mirror[0] / Math.max(1, tot);
console.log(`판 ${N} · 평균 ${(turns / N).toFixed(1)}턴 · 거울전 0쪽 ${mirror[0]} : 1쪽 ${mirror[1]} (비김 ${mirror[2]}) · ${((Date.now() - t0) / 1000).toFixed(1)}초`);
if (tot >= 100 && Math.abs(share - 0.5) > 0.1) note('fair', `거울전에서 0쪽 승률 ${(share * 100).toFixed(0)}% — 한쪽만 봐주는 규칙이 있어요`);
console.log([...found.values()].join('\n') || 'no errors');
