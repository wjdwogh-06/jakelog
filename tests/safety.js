// 세이브 백업 코드 · 저장 서명(조작 감지) · 값 검사(GUARD) · 무작위 판 돌려 버그 찾기
// 사용법: node tests/safety.js  → "no errors"
const assert = require('assert');
// 브라우저 저장소 흉내
class Mem { constructor() { this.m = new Map(); } get length() { return this.m.size; } key(i) { return [...this.m.keys()][i] ?? null; } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } clear() { this.m.clear(); } }
global.localStorage = new Mem();
const S = require('../src/safety.js'), G = require('../src/guard.js'), E = require('../src/engine.js'), D = require('../src/data.js');
const errs = [], fail = m => errs.push(m);
const LS = global.localStorage, META = 'dotrogue_v1', RUN = 'dotrogue_run';
const meta0 = () => JSON.stringify({ unlocked: [1, 2, 3], seen: ['1-0'], caught: [], best: 12, bestEndless: 0, tickets: { t1: 2, t5: 0, t10: 1 }, shards: 3, stones: { 1: 40 }, shinyOpen: [], shinyOn: [], sg: 1 });

(async () => {
  // 1) 백업 코드: 그대로 돌아오고, 잘리거나 바뀐 코드는 거절
  LS.clear(); S.put(META, meta0()); LS.setItem('dotrogue_cfg', '{"speed":2}'); S.put(RUN, '{"party":[1]}'); LS.setItem('dotrogue-errlog', '[]');
  const code = await S.exportCode('v0.20');
  if (!/^DOTROGUE[01]\.[A-Za-z0-9_-]+$/.test(code)) fail('코드 모양: ' + code.slice(0, 30));
  const p = await S.readCode('  ' + code.slice(0, 20) + '\n' + code.slice(20) + '  ');   // 줄바꿈·공백이 섞여도 됨
  assert.deepStrictEqual(Object.keys(p.d).sort(), ['dotrogue_cfg', META].sort(), '백업에 들어가는 키 (하이픈 키·진행 중인 판은 빼요)');
  if (p.d[META] !== meta0() || p.ver !== 'v0.20') fail('백업 값이 다름');
  for (const bad of [code.slice(0, -6), code.slice(0, 40) + (code[40] === 'A' ? 'B' : 'A') + code.slice(41), 'hello', '', 'DOTROGUE1.@@@']) {
    let ok = false; try { await S.readCode(bad); } catch (e) { ok = /[가-힣]/.test(e.message); }
    if (!ok) fail('망가진 코드를 받아들임: ' + bad.slice(0, 24));
  }
  // 2) 불러오기 → 덮어쓰기, 되돌리기
  LS.clear(); S.put(META, JSON.stringify({ unlocked: [1], sg: 1 })); LS.setItem('dotrogue_extra', 'x');
  S.applyBackup(p);
  if (LS.getItem(META) !== meta0() || LS.getItem('dotrogue_extra') !== null || LS.getItem('dotrogue_cfg') !== '{"speed":2}') fail('불러오기 후 값');
  if (S.verify().length) fail('불러온 값의 서명이 안 맞음');
  if (!S.undoInfo()) fail('되돌리기 정보가 없음');
  S.undo(); if (JSON.parse(LS.getItem(META)).unlocked.length !== 1 || LS.getItem('dotrogue_extra') !== 'x') fail('되돌리기 실패');
  // 2-1) 진행 중인 판은 백업·불러오기·되돌리기로 바뀌지 않아요 (판을 백업했다 되돌려 진 판 다시 하기 막기)
  LS.clear(); S.put(META, meta0()); S.put(RUN, '{"wave":30}');
  const codeR = await S.exportCode('v');
  if ('dotrogue_run' in (await S.readCode(codeR)).d) fail('백업에 판이 들어감');
  S.put(RUN, '{"wave":35}');
  S.applyBackup({ d: { [META]: meta0(), [RUN]: '{"wave":1}' } });   // 예전 백업에 판이 들어 있어도 무시
  if (LS.getItem(RUN) !== '{"wave":35}') fail('불러오기가 판을 바꿈: ' + LS.getItem(RUN));
  S.put(RUN, '{"wave":40}'); S.undo();
  if (LS.getItem(RUN) !== '{"wave":40}') fail('되돌리기가 판을 바꿈: ' + LS.getItem(RUN));

  // 3) 조작 감지
  LS.clear(); LS.setItem(META, JSON.stringify({ unlocked: [1, 2] })); LS.setItem(RUN, '{"a":1}');
  if (S.verify().length) fail('처음 켤 때(서명 전 버전) 조작으로 봄');
  if (!LS.getItem('dotrogue-sig')) fail('처음 켤 때 서명을 안 남김');
  S.put(META, meta0());
  const cheat = JSON.parse(meta0()); cheat.tickets.t10 = 999; LS.setItem(META, JSON.stringify(cheat));   // 개발자 도구로 뽑기권 고치기
  let r = S.verify();
  if (!(r.length === 1 && r[0].fix === 'restored' && LS.getItem(META) === meta0())) fail('기록 조작을 되돌리지 못함 ' + JSON.stringify(r));
  LS.setItem(META, JSON.stringify(cheat)); LS.setItem('dotrogue-ok-' + META, JSON.stringify(cheat));   // 사본까지 고침
  r = S.verify();
  if (!(r[0] && r[0].fix === 'kept') || S.verify().length) fail('사본까지 고친 기록: 그대로 두고 다시 서명해야 함 ' + JSON.stringify(r));
  S.put(RUN, '{"party":[2]}'); LS.setItem(RUN, '{"party":[9]}'); LS.setItem('dotrogue-ok-' + RUN, '{"party":[9]}');
  r = S.verify();
  if (!(r[0] && r[0].fix === 'removed' && !LS.getItem(RUN) && LS.getItem('dotrogue-run-aside') === '{"party":[9]}')) fail('판 조작: 빼 둬야 함 ' + JSON.stringify(r));
  S.put(META, meta0()); LS.removeItem('dotrogue-sig'); LS.setItem(META, JSON.stringify(cheat));      // 서명 통째로 지우기
  r = S.verify(); if (!r.length) fail('서명을 지운 조작을 못 찾음');
  // 앱이 저장 중간에 꺼짐 (사본·서명은 새 값, 본 값은 옛 값) → 새 값으로
  S.put(META, meta0()); const half = JSON.stringify({ ...JSON.parse(meta0()), best: 13 });
  { const g = JSON.parse(LS.getItem('dotrogue-sig')); g[META] = S.sign(META, half); LS.setItem('dotrogue-ok-' + META, half); LS.setItem('dotrogue-sig', JSON.stringify(g)); }
  r = S.verify(); if (LS.getItem(META) !== half) fail('저장 중간에 꺼진 경우 새 값으로 못 돌아감');
  // 기록 지우기는 오류 기록만 남김
  LS.setItem('dotrogue-errlog', '[1]'); S.wipe(); if (LS.length !== 1 || !LS.getItem('dotrogue-errlog')) fail('지우기 후 남은 키 ' + [...LS.m.keys()]);

  // 4) 값 검사: 망가진 기록·판을 고쳐요
  const bad = { unlocked: [1, 1, 99999, 'x'], seen: 'oops', caught: ['1-0', 'zz'], best: 9999, bestEndless: -5, runs: 3, wins: 9, tickets: { t1: NaN, t5: -2, t10: 1e9 }, shards: Infinity, stones: { 1: -4, 2: 3.7, 99999: 5 }, shinyOpen: [1], shinyOn: [1, 2] };
  const fx = G.checkMeta(bad);
  if (!(bad.best === E.BAL.maxWave && bad.bestEndless === 0 && bad.wins === 3 && bad.tickets.t1 === 0 && bad.tickets.t5 === 0 && bad.tickets.t10 === G.LIM.tickets && bad.shards === 0 &&
    bad.stones[1] === 0 && bad.stones[2] === 4 && !(99999 in bad.stones) && bad.unlocked.join() === '1' && Array.isArray(bad.seen) && bad.caught.join() === '1-0' && bad.shinyOn.join() === '1')) fail('기록 고치기: ' + JSON.stringify(bad));
  if (fx.length < 8) fail('고친 내용 기록이 모자람 ' + fx.length);
  if (G.checkMeta(JSON.parse(meta0())).length) fail('멀쩡한 기록을 고침');
  const run = E.newRun([1, 2], 7); E.startWave(run);
  if (G.checkRun(run).length) fail('새 판을 고침: ' + G.checkRun(run));
  const m = run.party[0], mx = E.maxHp(m);
  m.hp = mx * 50; m.level = NaN; run.money = -10; run.party[1].moves.push('없는기술', 'fire1', 'fire1', 'fire1'); run.bag.cube = 1e12;
  G.checkRun(run);
  if (!(m.level === 1 && m.hp <= E.maxHp(m) && run.money === 0 && run.party[1].moves.length <= 4 && !run.party[1].moves.includes('없는기술') && run.bag.cube === G.LIM.bag)) fail('판 고치기: ' + JSON.stringify({ hp: m.hp, lv: m.level, money: run.money, mv: run.party[1].moves, cube: run.bag.cube }));

  // 5) 무작위 판: 봇이 여러 판을 하면서 매 행동 뒤 값 검사에 걸리는 게 없어야 해요 (걸리면 엔진 버그)
  const lines = D.LINE_LIST.map(L => L.id);
  let acts = 0, waves = 0;
  for (let k = 0; k < 24; k++) {
    const pick = [lines[(k * 7) % lines.length], lines[(k * 13 + 3) % lines.length]].filter((v, i, a) => a.indexOf(v) === i);
    const R = E.newRun(pick, 1000 + k, k % 3 ? 'classic' : 'endless');
    for (let w = 0; w < 25 && !R.over; w++) {
      try {
        E.startWave(R); waves++;
        if (R.kind === 'chest') E.openChest(R);
        let t = 0, done = R.kind === 'shop' || R.kind === 'chest';
        while (!done && !R.over && t++ < 200) {
          const ev = E.act(R, E.botAction(R)); acts++;
          const f = G.checkRun(R);
          if (f.length) { fail(`판${k} ${R.wave}층: ${f.join(', ')}`); done = true; }
          if (ev.some(x => x.t === 'win' || (x.t === 'caught' && !x.cont) || x.t === 'fled')) done = true;
          while (E.nextCatch(R)) E.addCaught(R);
        }
        if (R.over) break;
        const rw = E.genRewards(R), id = rw[0];
        if (id && !D.ITEMS[id].target) E.applyItem(R, id); else if (id) E.applyItem(R, id, R.active);
        E.rewardDone(R, rw, id);
        const f2 = G.checkRun(R); if (f2.length) fail(`판${k} 보상 뒤: ${f2.join(', ')}`);
        const u = E.unpackRun(E.packRun(R));                                   // 저장했다 불러와도 멀쩡
        if (!u || G.checkRun(u).length) fail(`판${k} 저장·불러오기 뒤 값 이상`);
      } catch (e) { fail(`판${k} ${R.wave}층 오류: ${e.stack.split('\n').slice(0, 3).join(' | ')}`); break; }
    }
  }
  console.log(`무작위 판 24개 · ${waves}층 · 행동 ${acts}번 검사`);
  if (errs.length) { console.log(errs.slice(0, 30).join('\n')); console.log(errs.length + ' errors'); process.exit(1); }
  console.log('no errors');
})().catch(e => { console.log(e.stack); process.exit(1); });
