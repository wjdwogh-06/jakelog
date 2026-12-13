// 기술 전체 검사: 243개 기술을 내 쪽·적 쪽에서 여러 번 써 보고, 에러·이상한 숫자가 없는지 봐요.
// 사용법: node tests/moves.js   → 문제가 없으면 "no errors"
const D = require('../src/data.js');
const E = require('../src/engine.js');
const errs = [];
const EV = new Set(['msg', 'use', 'miss', 'hit', 'status', 'stage', 'vol', 'guard', 'heal', 'field', 'faint', 'send', 'needSwitch', 'xp', 'level', 'win', 'lose', 'victory', 'learn', 'pickFoe', 'money', 'xform', 'learned', 'evolve', 'caught', 'throw', 'shake', 'fled', 'pas', 'awake', 'bolt', 'legend', 'tide', 'bell', 'tired']);
const ids = Object.keys(D.MOVES).filter(id => !D.MOVES[id].hidden);
// 전설 기술 시험용: 한 라인을 잠깐 전설로
const legendLine = D.LINES[1];

function check(run, ev, tag) {
  for (const e of ev) {
    if (!EV.has(e.t)) errs.push(`${tag}: 모르는 이벤트 ${e.t}`);
    if (e.t === 'hit' && (!Number.isFinite(e.dmg) || !Number.isFinite(e.hp) || e.dmg < 0)) errs.push(`${tag}: 이상한 피해 ${JSON.stringify(e)}`);
    if ((e.t === 'msg' || e.t === 'use') && typeof e.text !== 'string') errs.push(`${tag}: 글이 없음 ${e.t}`);
    if (e.text && /undefined|NaN|\[object/.test(e.text)) errs.push(`${tag}: 글 이상 "${e.text}"`);
  }
  for (const m of [...run.party, ...run.enemy]) {
    const mx = E.maxHp(m);
    if (!Number.isInteger(m.hp) || m.hp < 0 || m.hp > mx) errs.push(`${tag}: 체력 이상 ${E.formOf(m).name} ${m.hp}/${mx}`);
    if (m.moves.some(x => !D.MOVES[x])) errs.push(`${tag}: 없는 기술 ${m.moves}`);
  }
  for (const st of run.stages) for (const k in st) if (!Number.isInteger(st[k]) || Math.abs(st[k]) > 6) errs.push(`${tag}: 능력 단계 이상 ${k}=${st[k]}`);
  try { JSON.parse(E.packRun(run)); } catch (e) { errs.push(`${tag}: 저장 안 됨 ${e.message}`); }
}
function setup(seed, myMove, foeMove, kind) {
  const run = E.newRun([1, 2, 3], seed);
  run.askLearn = false;
  if (kind === 'trainer') run.wave = 4; else if (kind === 'boss') run.wave = 9;
  E.startWave(run);
  const p = E.playerMon(run);
  for (const m of run.party) { m.level = 75; m.hp = E.maxHp(m); }
  p.moves = [myMove, 'tackle', 'focus', 'fire2'].filter((x, i, a) => a.indexOf(x) === i);
  for (const e of run.enemy) { e.level = 70; e.hp = E.maxHp(e); e.moves = [foeMove, 'tackle', 'water2', 'guard'].filter((x, i, a) => a.indexOf(x) === i); e.held = { ring: 1, berry: 1 }; }
  p.held = { glasses: 1, echo: 1, fang: 1 };
  return run;
}
function play(run, tag, turns, mySlot = 0) {
  for (let t = 0; t < turns && !run.over && !run.battleOver; t++) {
    let a;
    if (run.needSwitch) a = E.botAction(run);
    else a = { kind: 'move', i: mySlot };
    let ev;
    try { ev = E.act(run, a); } catch (e) { errs.push(`${tag}: 에러 ${e.stack.split('\n').slice(0, 3).join(' / ')}`); return; }
    check(run, ev, tag);
    // 화면이 할 일: 조종할 기술 고르기
    if (ev.some(x => x.t === 'pickFoe')) E.setControl(run, E.movesOf(E.enemyMon(run))[0]);
  }
}
let n = 0;
for (const id of ids) {
  const mv = D.MOVES[id];
  if (mv.grade === 'legend') legendLine.kind = 'L';
  for (let k = 0; k < 12; k++) {
    const kind = k % 4 === 3 ? 'trainer' : k % 6 === 5 ? 'boss' : 'wild';
    // 내가 쓰기
    let run = setup(1000 + k * 77 + n, id, ids[(n * 7 + k * 13) % ids.length], kind);
    play(run, `${id}(나,${kind},${k})`, 7); n++;
    // 적이 쓰기
    run = setup(5000 + k * 31 + n, 'tackle', id, kind);
    play(run, `${id}(적,${kind},${k})`, 7, 1); n++;
  }
  legendLine.kind = '1';
}
// ── 규칙 몇 가지 ──
{
  const run = setup(42, 'normal2', 'tackle', 'wild');
  let hits = [];
  for (let i = 0; i < 40; i++) { const r = setup(42 + i, 'normal2', 'guard', 'wild'); const ev = E.act(r, { kind: 'move', i: 0 }); const c = ev.filter(e => e.t === 'hit' && e.side === 1 && e.multi).length; if (c) hits.push(c); }
  if (!hits.length || Math.min(...hits) < 1 || Math.max(...hits) > 5) errs.push('연속 기술 횟수 이상 ' + hits);
  void run;
}
{
  const r = setup(7, 'normal_block', 'fire3', 'wild');
  E.enemyMon(r).moves = ['fire3']; const hp = E.playerMon(r).hp;
  const ev = E.act(r, { kind: 'move', i: 0 });
  if (E.playerMon(r).hp !== hp && !ev.some(e => e.t === 'msg' && e.text.includes('실패'))) errs.push('막기가 공격을 못 막음');
}
{
  const r = setup(8, 'water_rain', 'guard', 'wild');
  E.act(r, { kind: 'move', i: 0 });
  if (!r.field || r.field.id !== 'rain') errs.push('비 장판이 안 깔림');
}
{
  const r = setup(9, 'fire_wisp', 'guard', 'wild');
  for (let i = 0; i < 6 && !E.enemyMon(r).status; i++) E.act(r, { kind: 'move', i: 0 });
  if (E.enemyMon(r).status !== 'brn') errs.push('홀린 불씨가 화상을 못 검');
}
{
  const r = setup(10, 'normal_rend', 'guard', 'wild'); const p = E.playerMon(r); p.level = 20;
  if (!E.moveBlock(r, 0, p, 'normal_rend')) errs.push('전설 기술이 레벨·전설 제한 없이 쓰임');
  if (!E.moveBlock(r, 0, p, 'fire3') || E.moveBlock(r, 0, p, 'fire1')) errs.push('등급 레벨 제한 이상');
}
{
  // 배울 기술 목록: 모든 라인이 레벨 순서·등급 레벨을 지키는지
  for (const L of D.LINE_LIST) {
    const ls = E.learnset(L.forms[0]);
    if (ls.length < 12) errs.push(`${L.forms[0].name}: 배울 기술이 너무 적음 ${ls.length}`);
    for (const [lv, id] of ls) { const g = D.MOVE_GRADES[D.MOVES[id].grade]; if (lv < g.lv) errs.push(`${id}: 등급보다 일찍 배움`); if (g.legendOnly && L.kind !== 'L') errs.push(`${id}: 전설 기술을 일반 캐릭터가 배움`); }
  }
}
console.log(`기술 ${ids.length}개 · 전투 ${n}번`);
console.log(errs.length ? [...new Set(errs)].slice(0, 40).join('\n') + `\n(${errs.length}건)` : 'no errors');
