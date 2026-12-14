// 깊은 판 퍼징: 사람처럼 하는 봇(tools/playtest.js)이 화면과 같은 순서(strict)로 200층·엔드리스·경쟁전을 끝까지 가면서
// 가끔(8%) 이상한 행동을 섞어요. 찾는 것: 예외 · 있을 수 없는 값 · 엔진이 정상 진행을 막아서 판이 멈춤(strict 가 너무 엄격) · 기록으로 다시 돌린 판이 다름
// 사용법: node tests/fuzz_deep.js [판 수=12] [씨앗]  → "no errors"
const E = require('../src/engine.js'), D = require('../src/data.js'), G = require('../src/guard.js');
const P = require('../tools/playtest.js');
const RUNS = +process.argv[2] || 12, SEED0 = +process.argv[3] || 1;
const found = new Map(), note = (k, m) => { if (!found.has(k)) found.set(k, m); };
let rs = SEED0 * 2654435761 >>> 0 || 1;
const R = () => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; return (rs >>> 0) / 4294967296; };
const pick = a => a[Math.floor(R() * a.length)];
const WEIRD = [undefined, null, -1, 0, 1, 7, 99, NaN, '0', 'constructor', '__proto__', {}, []];
const chaosCall = run => {
  const f = pick(['act', 'applyItem', 'buy', 'reroll', 'genRewards', 'setLead', 'startWave', 'chooseBiome', 'rewardDone', 'wagonBuy', 'openChest', 'addCaught', 'nextCatch', 'chooseLearn', 'startGifts']);
  const a = { act: [pick([{ kind: 'switch', i: pick(WEIRD) }, { kind: 'move', i: pick(WEIRD) }, { kind: 'ball', ball: 'mcube' }, { kind: 'run' }, null])],
    applyItem: [pick(Object.keys(D.ITEMS)), pick(WEIRD)], buy: [pick(['potion', 'revive', 'mcube', 'legend']), pick(WEIRD)], setLead: [pick(WEIRD)], chooseBiome: [pick(WEIRD), R() < 0.5],
    rewardDone: [run.offer, null], wagonBuy: [pick(Object.keys(D.ITEMS)), pick(WEIRD)], addCaught: [pick(WEIRD)], chooseLearn: [pick(WEIRD), pick(Object.keys(D.MOVES)), pick(WEIRD)] }[f] || [];
  return [f, a];
};
function badValues(run) {
  const out = [];
  if (!Number.isInteger(run.money) || run.money < 0) out.push('money=' + run.money);
  for (const [k, v] of Object.entries(run.bag || {})) if (!Number.isInteger(v) || v < 0) out.push(`bag.${k}=${v}`);
  if (run.party.length > E.BAL.party || !run.party.length) out.push('party=' + run.party.length);
  const uids = run.party.map(m => m.uid); if (new Set(uids).size !== uids.length) out.push('uid 겹침');
  for (const m of run.party) { if (!(m.hp >= 0) || m.hp > E.maxHp(m)) out.push(`${m.formId} hp ${m.hp}/${E.maxHp(m)}`); if (!Number.isFinite(E.maxHp(m))) out.push(`${m.formId} maxHp NaN`); }
  const g = G.checkRun(JSON.parse(E.packRun(run))); if (g.length) out.push('값 검사: ' + g.slice(0, 2).join(' / '));
  return out;
}
const SCN = [['classic', [1, 2, 3]], ['endless', [1, 2, 3]], ['ranked', [1, 2, 3]], ['classic', [84, 2]], ['endless', [84, 2]]];
// 두 값의 다른 곳 (경로: 왼쪽 ≠ 오른쪽)
const deep = (x, y, p) => { if (JSON.stringify(x) === JSON.stringify(y)) return []; if (x && y && typeof x === 'object' && typeof y === 'object') return [...new Set([...Object.keys(x), ...Object.keys(y)])].flatMap(k => deep(x[k], y[k], p + '.' + k)); return [`${p}: ${JSON.stringify(x)} ≠ ${JSON.stringify(y)}`.slice(0, 160)]; };
const st = { casual: false };
let calls = 0, totalW = 0, won = 0;
const t0 = Date.now();
for (let n = 0; n < RUNS; n++) {
  const [mode, starters] = SCN[n % SCN.length], cap = mode === 'endless' ? 260 : 210;
  const run = E.newRun(starters, (SEED0 * 7919 + n * 15485863) >>> 0, mode, { strict: true, askLearn: n % 3 === 0, gifts: mode === 'ranked' ? 0 : n % 6, giftTier: n % 6, awake: n % 2 ? starters : [] });
  const call = (f, ...a) => {
    const before = E.packRun(run);
    let r; try { r = E[f](run, ...a); } catch (e) { note('throw:' + f + e.message.slice(0, 30), `${f}(${JSON.stringify(a).slice(0, 100)}) 예외: ${e.message} @${run.wave}층 ${run.kind}`); throw e; }
    calls++;
    const bad = badValues(run); if (bad.length) { note('val:' + f + bad[0].replace(/[0-9.-]+/g, '#').slice(0, 30), `${f}(${JSON.stringify(a).slice(0, 100)}) 뒤 이상한 값: ${bad.slice(0, 3).join(' · ')} @${run.wave}층 ${run.kind}`); throw new Error('bad'); }
    return [r, before !== E.packRun(run)];
  };
  try {
    if (run.recStart.opts.gifts) call('startGifts');
    let stuck = 0; const trace = [];
    while (!run.over && run.wave < cap) {
      if (R() < 0.08) { const [f, a] = chaosCall(run); try { E[f](run, ...a); calls++; } catch (e) { note('throw:' + f + e.message.slice(0, 30), `${f}(${JSON.stringify(a).slice(0, 100)}) 예외: ${e.message} @${run.wave}층 ${run.kind}`); break; } const bad = badValues(run); if (bad.length) { note('val:' + f, `${f}(${JSON.stringify(a).slice(0, 80)}) 뒤 이상한 값: ${bad.join(' · ')}`); break; } }
      // 화면과 같은 순서: 길 고르기 → 층 시작 → 싸우기 → 잡은 것 → 상점·보상 → 다음
      if (E.isTransition(run.wave + 1)) { const o = call('biomeOptions')[0]; const b = call('pickBiome', o)[0]; if (!call('chooseBiome', b, false)[0]) note('biome', `룰렛이 고른 길 ${b}로 못 감 @${run.wave}층`); }
      if (E.playerMon(run).hp <= 0) call('setLead', run.party.findIndex(m => m.hp > 0));
      // 층 시작 저장 (화면의 이어하기·기록 대조처럼). 화면은 층이 끝난 뒤(다음 층 직전)에만 저장해요 — 무작위 행동이 이미 다음 층을 열었으면 이번 층은 건너뛰어요
      const snap = run.battleOver || run.wave === 0 ? E.packRun(run) : null, base = run.rec.length;
      const resumeCheck = where => { if (!snap) return;   // 층 저장 + 그 뒤 행동만 다시 돌린 판 = 지금 판 이어야 해요 (앱을 껐다 켜도 같은 판)
        try { const u = E.unpackRun(snap); u.strict = run.strict; E.replayOn(u, run.rec.slice(base)); const d = E.runDiff(run, u); if (d) note('resume:' + d, `판 ${n}(${mode}) ${run.wave}층 ${where}: 층 저장+행동으로 다시 돌린 판이 '${d}' 가 다름 — ${deep(JSON.parse(E.packRun(run))[d], JSON.parse(E.packRun(u))[d], d).slice(0, 4).join(' · ')} — 층 행동 ${JSON.stringify(run.rec.slice(base)).slice(-700)}`); }
        catch (e) { note('resumethrow', `판 ${n} 층 행동 다시 돌리다 예외 ${e.message}`); }
      };
      const w0 = run.wave, [, moved] = call('startWave');
      // 무작위 행동이 이미 다음 층을 열었을 수도 있어요(그땐 거절이 맞음). 끝난 층에서 연달아 못 가면 멈춘 것
      if (moved) stuck = 0;
      else if (run.battleOver && !run.over) { if (++stuck > 3) { note('stall', `다음 층으로 못 감 @${run.wave}층 ${run.kind} battleOver=${run.battleOver} offerDone=${run.offerDone} needSwitch=${run.needSwitch} 적 ${run.enemy.map(e => e.hp).join('/')} ei=${run.ei} 우리 ${run.party.map(m => m.hp).join('/')} 턴 ${run.turn} 마지막 ${JSON.stringify(run.rec.slice(-4))} 흐름 ${trace.slice(-6).join(' | ')}`); break; } }
      trace.push(`${run.wave}${run.kind} moved=${moved} bo=${run.battleOver}`);
      if (run.kind === 'chest') call('openChest');
      const special = run.kind === 'shop' || run.kind === 'chest', bs = { led: false, sw: 0 };
      let turns = 0;
      while (!special && !run.battleOver && !run.over && turns++ < 500) {
        const [ev, ch] = call('act', P.chooseAction(run, st, bs));
        if (Array.isArray(ev)) for (const x of ev) if (x.t === 'learn' && x.uid != null) call('chooseLearn', x.uid, x.move, Math.floor(R() * 6) - 1, x.name);   // 기술 물어보기: 안 배움(-1)·칸 0~3·없는 칸
        if (R() < 0.1) resumeCheck('전투 중');
        if (!ch) { const a2 = E.botAction(run); const [, ch2] = call('act', a2); if (!ch2) { note('actstall', `봇 행동이 다 거절됨 @${run.wave}층 ${run.kind} needSwitch=${run.needSwitch}`); break; } }
        if (Array.isArray(ev) && ev.some(x => x.t === 'send' && x.side === 1)) { bs.led = false; bs.sw = 0; bs.whittle = 0; }
        while (run.pendingCatch || (run.battleOver && run.caughtQ && run.caughtQ.length)) {
          if (!run.pendingCatch) call('nextCatch');
          if (!run.pendingCatch) break;
          if (run.party.length < E.BAL.party) call('addCaught');
          else { let wi = 0; run.party.forEach((x, i) => { if (P.worth(x) < P.worth(run.party[wi])) wi = i; }); call('addCaught', P.worth(run.pendingCatch) > P.worth(run.party[wi]) && wi !== run.active ? wi : -1); }
        }
      }
      resumeCheck('층 끝');
      trace[trace.length - 1] += ` turns=${turns} over=${run.over} bo2=${run.battleOver}`;
      if (turns >= 500) note('long', `한 전투가 500턴 넘음 @${run.wave}층 ${run.kind}`);
      if (run.over) break;
      if (!special && !run.fled) { P.shop(run, st); P.takeRewards(run, st); }   // 화면처럼 보상 화면에서 사고 → 고르기
      if (special && !run.offerDone) { const l = call('genRewards')[0]; call('rewardDone', l, null); }
      if (run.fled && !run.offerDone) { /* 도망치면 보상 없이 다음 층 */ }
    }
  } catch (e) { if (e.message !== 'bad' && !found.size) note('x', e.stack); }
  totalW += run.wave; if (run.won) won++;
  try { const r2 = E.replayRun(run.recStart, run.rec), d = E.runDiff(run, r2); if (d) note('replay:' + d, `판 ${n}(${mode}) 다시 돌린 판이 다름: ${d}`); }
  catch (e) { note('replaythrow', `판 ${n} 다시 돌리다 예외 ${e.message}`); }
  process.stdout.write(`${mode[0]}${run.wave}${run.won ? '★' : ''} `);
}
console.log(`\n판 ${RUNS} · 함수 ${calls} · 평균 ${(totalW / RUNS).toFixed(0)}층 · 끝까지 ${won} · ${((Date.now() - t0) / 1000).toFixed(0)}초`);
console.log([...found.values()].join('\n') || 'no errors');
