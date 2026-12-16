// 기술 전체 검사: 243개 기술을 내 쪽·적 쪽에서 여러 번 써 보고, 에러·이상한 숫자가 없는지 봐요.
// 사용법: node tests/moves.js   → 문제가 없으면 "no errors"
const D = require('../src/data.js');
const E = require('../src/engine.js');
const errs = [];
const EV = new Set(['msg', 'bossSeg', 'use', 'miss', 'hit', 'status', 'stage', 'vol', 'guard', 'heal', 'field', 'faint', 'send', 'needSwitch', 'xp', 'level', 'win', 'lose', 'victory', 'learn', 'pickFoe', 'money', 'xform', 'learned', 'evolve', 'caught', 'throw', 'shake', 'fled', 'pas', 'awake', 'bolt', 'legend', 'tide', 'bell', 'tired']);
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
  // 배울 기술 목록(계열마다 직접 짠 표): 9~14개, 고유 기술은 자기 것 하나만, 레벨 순서·등급 레벨
  for (const L of D.LINE_LIST) {
    const ls = E.learnset(L.forms[0]);
    if (!D.LINE_MOVES[L.id]) errs.push(`${L.forms[0].name}: 기술표(LINE_MOVES)에 없음`);
    if (ls.length < 9 || ls.length > 14) errs.push(`${L.forms[0].name}: 배울 기술 수 ${ls.length}`);
    const sigs = ls.filter(([, id]) => D.MOVES[id].sig);
    if (sigs.length !== 1 || D.MOVES[sigs[0][1]].sig !== L.id) errs.push(`${L.forms[0].name}: 고유 기술이 하나가 아님`);
    if (!ls.some(([lv, id]) => lv <= 1 && D.MOVES[id].cat === 'atk')) errs.push(`${L.forms[0].name}: Lv1 공격 기술 없음`);
    for (const [lv, id] of ls) { const g = D.MOVE_GRADES[D.MOVES[id].grade]; if (lv < g.lv) errs.push(`${id}: 등급보다 일찍 배움`); if (g.legendOnly && L.kind !== 'L') errs.push(`${id}: 전설 기술을 일반 캐릭터가 배움`); }
  }
}
{
  // 고유 기술의 공통 장치: 연속 횟수·골드·우리 편 전원 회복/치료·조건 위력·방어로 계산·속성 바뀜·소원·공격 장판·배우기 묻는 방식
  const one = (my, foe = 'guard', sd = 5, kind) => { const r = setup(sd, my, foe, kind); E.playerMon(r).moves = [my]; return r; };
  { const r = one('sig_48'); const ev = E.act(r, { kind: 'move', i: 0 }); if (!ev.some(x => x.t === 'msg' && /3번 맞았다/.test(x.text))) errs.push('세 마리 몰아치기: 3번이 아님'); }
  { const r = one('sig_19'); r.btl.payday = 0; E.act(r, { kind: 'move', i: 0 }); if (r.btl.payday !== E.playerMon(r).level * 4) errs.push('황금알 던지기: 골드가 안 쌓임 ' + r.btl.payday); }
  { const r = one('sig_65'); const p = E.playerMon(r), e = E.enemyMon(r); e.moves = ['glare']; e.held = {}; p.hp = Math.floor(E.maxHp(p) / 2); const h = p.hp;
    E.act(r, { kind: 'move', i: 0 }); if (!(p.book || []).includes(E.formOf(e).line)) errs.push('손님맞이: 숙박부에 안 적힘'); if (!(p.hp > h)) errs.push('손님맞이: 내 체력이 안 참'); }
  { const r = one('sig_91'); const p = E.playerMon(r); E.enemyMon(r).moves = ['glare']; p.status = 'psn'; p.hp = 10; r.party[1].hp = 0;
    E.act(r, { kind: 'move', i: 0 }); if (p.status) errs.push('성녀의 종소리: 내 상태이상이 안 나음');
    if (!(p.hp - 10 >= Math.floor(E.maxHp(p) * (1 / 8 + 4 / 24)) - 1)) errs.push('성녀의 종소리: 살아 있는 우리 편이 적은데 더 회복 안 됨 ' + (p.hp - 10)); }
  { const r = one('sig_86'); const p = E.playerMon(r), e = E.enemyMon(r); e.moves = ['tackle']; e.held = {}; e.bt.scare = 0; const ph = p.hp, eh = e.hp;
    E.act(r, { kind: 'move', i: 0 }); if (p.hp !== ph) errs.push('둥지 품기: 못 막음'); if (!(e.hp <= eh - Math.floor(E.maxHp(e) / 8))) errs.push('둥지 품기: 막힌 상대가 안 다침'); }
  { const r = one('sig_83'); const p = E.playerMon(r), e = E.enemyMon(r); r.rng = () => 0.5;
    r.stages[0] = { spd: 6 }; const fast = E.estDamage(r, 0, p, e, 'sig_83'); r.stages[0] = { spd: -6 }; const slow = E.estDamage(r, 0, p, e, 'sig_83');
    if (!(slow > fast * 1.35)) errs.push(`새벽 낚싯줄: 느릴 때 1.5배가 아님 ${slow}/${fast}`); }
  { const r = one('sig_34'); const p = E.playerMon(r), e = E.enemyMon(r); const a = E.powerOf ? null : null;
    const est = () => E.estDamage(r, 0, p, e, 'sig_34'); e.hp = E.maxHp(e); const hi = est(); e.hp = Math.floor(E.maxHp(e) / 3); const lo = est(); if (!(lo > hi * 1.6)) errs.push(`마지막 길 안내: 절반 이하에서 2배가 아님 ${hi} → ${lo}`); }
  { const r = one('sig_69'); const ev = E.act(r, { kind: 'move', i: 0 }); if (!ev.some(x => x.t === 'msg' && /속성으로 바뀌었다/.test(x.text))) errs.push('금서 펼치기: 속성이 안 바뀜'); }
  { const r = one('sig_73'); const p = E.playerMon(r); const ev = E.act(r, { kind: 'move', i: 0 }); if (!ev.some(x => x.t === 'msg' && /소원이 이루어졌다/.test(x.text))) errs.push('세 가지 소원: 아무 일도 없음'); }
  { const r = one('sig_81'); r.field = null; E.act(r, { kind: 'move', i: 0 }); if (!r.field || r.field.id !== 'hot') errs.push('일출: 뜨거운 땅이 안 깔림'); }
  { // 배우기: 좋을 때만 묻기 — 약한 기술은 안 묻고, 고유 기술은 물어요
    const r = setup(9, 'fire3', 'guard'); const p = E.playerMon(r); p.moves = ['fire3', 'metal3', 'fire_blaze', 'metal_charge']; E.setLearnMode(r, 'good');
    const ev = []; const a = E.learnMove(r, p, 'tackle', ev); if (a === 'ask') errs.push('좋을 때만: 약한 기술도 물어봄');
    const ev2 = []; const b = E.learnMove(r, p, 'sig_1', ev2); if (b !== 'ask') errs.push('좋을 때만: 고유 기술을 안 물어봄');
    E.setLearnMode(r, 'auto'); if (r.askLearn !== false) errs.push('알아서 모드 이상'); }
}
{ // 공격 타이밍 막대 (BAL.timing): 가운데(aim 0) 100% · 끝(aim 1) 35% · 경쟁전은 늘 100% · 다시 돌려도 똑같이
  const hit = (aim, mode) => {
    const r = E.newRun([12, 1, 2], 4242, mode); E.startWave(r);
    const e = E.enemyMon(r); e.hp = E.maxHp(e) * 50; e.level = 5; const h0 = e.hp;   // 한 번에 안 쓰러지게
    const ms = E.movesOf(E.playerMon(r)), i = ms.findIndex(id => D.MOVES[id] && D.MOVES[id].cat === 'atk');
    E.act(r, aim === undefined ? { kind: 'move', i } : { kind: 'move', i, aim });
    return { dmg: h0 - E.enemyMon(r).hp, r };
  };
  const full = hit(0).dmg, none = hit(undefined).dmg, half = hit(0.6).dmg, miss = hit(1).dmg;
  if (full !== none) errs.push(`타이밍: 가운데(${full})와 막대 없음(${none})이 달라요`);
  if (!(miss < full * 0.42 && miss > full * 0.28)) errs.push(`타이밍: 끝(${miss})이 가운데(${full})의 35% 근처가 아님`);
  if (!(half < full && half > miss)) errs.push(`타이밍: 중간(${half})이 가운데·끝 사이가 아님`);
  if (hit(1, 'ranked').dmg !== hit(0, 'ranked').dmg) errs.push('타이밍: 경쟁전에서 막대가 피해를 바꿈');
  for (const bad of ['0.9', NaN, -5, 7, null, {}]) { const d = hit(bad).dmg; if (bad === 7 ? d !== miss : bad === -5 ? d !== full : d !== none) errs.push(`타이밍: 이상한 값 ${String(bad)} → ${d}`); }
  // 다시 돌리기: 엔진 밖에서 아무것도 안 고친 보통 판으로 (막대 값이 기록에 남아야 같은 결과)
  const R = E.newRun([12, 1, 2], 777); let k = 0;
  for (let t = 0; t < 40 && !R.over; t++) { if (R.battleOver || !R.enemy.length) { E.startWave(R); continue; } const a = E.botAction(R); if (a.kind === 'move') a.aim = ((k++ * 37) % 100) / 100; E.act(R, a); if (R.pendingCatch) break; }
  const again = E.replayRun(R.recStart, R.rec), dd = E.runDiff(R, again);
  if (dd) errs.push('타이밍: 다시 돌리기가 달라요 ' + dd);
}
console.log(`기술 ${ids.length}개 · 전투 ${n}번`);
console.log(errs.length ? [...new Set(errs)].slice(0, 40).join('\n') + `\n(${errs.length}건)` : 'no errors');
