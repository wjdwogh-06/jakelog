// 사람처럼 하는 봇으로 일반 모드(200층)를 여러 판 돌려 난이도를 봐요
// 사용법: node tools/playtest.js [판 수=40] [시나리오...]   (MODE=endless 면 무한 모드, MAXW=층에서 멈춤(기본 600), OFF=씨앗 밀기)
//   시나리오: base(기본 스타터) · awake(기본 + 패시브 전부 각성) · legend(전설 + 싼 동료) · legendAwake · nocatch(잡기 없이)
// 봇이 하는 일: 첫 턴 공짜 교체로 상성 맞추기, 위험하면 교체, 좋은 캐릭터를 약하게 때려 잡기(파티가 찰 때까지, 차면 약한 동료와 바꾸기),
//   보상은 상황 점수로 고르기(회복·부활·능력 도구·경험치·기술 노트…), 돈으로 회복약·부활·볼 사기, 보스 층 앞에선 회복해 두기
const D = require('../src/data.js');
const E = require('../src/engine.js');

const SCEN = {
  base: { label: '기본 스타터(불꽃용사·양말도적·유자공작)', starters: [1, 2, 3] },
  awake: { label: '기본 스타터 + 패시브 전부 각성', starters: [1, 2, 3], awake: true },
  legend: { label: '전설(최초의 이야기꾼) + 양말도적', starters: [84, 2] },
  legendAwake: { label: '전설 + 양말도적 + 패시브 전부 각성', starters: [84, 2], awake: true },
  nocatch: { label: '기본 스타터, 잡기 없이', starters: [1, 2, 3], noCatch: true },
  // 대충 하는 사람: 상점은 기절한 동료 부활·보스 앞 회복만, 상성 교체 안 함, 보상은 가끔 아무거나
  casual: { label: '기본 스타터, 대충 하기', starters: [1, 2, 3], casual: true },
  casualAwake: { label: '기본 스타터 + 패시브 전부 각성, 대충 하기', starters: [1, 2, 3], casual: true, awake: true },
  casualLegend: { label: '전설 + 양말도적, 대충 하기', starters: [84, 2], casual: true },
};

const sum = b => b.hp + b.atk + b.def + b.spd;
const lineOfM = m => D.LINES[E.formOf(m).line];
// 캐릭터 값어치: 앞으로 될 최종 모습의 종족값 × 레벨 (전설은 더)
function worth(m) {
  const L = lineOfM(m); if (!L) return 0;
  const f = E.formOf(m), fin = L.forms[L.forms.length - 1];
  const pot = (sum(f.base) + sum(fin.base)) / 2 * (m.gamble || 1);
  return pot * (m.level + 10) * (L.kind === 'L' ? 1.15 : 1);
}
const atkMoves = m => E.movesOf(m).filter(id => D.MOVES[id] && D.MOVES[id].cat === 'atk');
const bestDmg = (run, s, me, foe) => Math.max(0, ...atkMoves(me).map(id => E.estDamage(run, s, me, foe, id)));
// 이 동료로 지금 상대와 싸우면 얼마나 유리한가 (높을수록 좋음)
function matchup(run, m) {
  const e = E.enemyMon(run); if (!e || m.hp <= 0) return -1e9;
  const off = bestDmg(run, 0, m, e) / Math.max(1, e.hp), def = bestDmg(run, 1, e, m) / Math.max(1, m.hp);
  const kill = Math.ceil(1 / Math.max(off, 0.01)), die = Math.ceil(1 / Math.max(def, 0.01));
  const fast = E.stat(m, 'spd') >= E.stat(e, 'spd') ? 0.5 : 0;
  return (die - kill) + fast + Math.min(off, 1) - Math.min(def, 1) * 0.5;
}
function bestMember(run, exceptActive) {
  let bi = -1, bv = -1e9;
  run.party.forEach((m, i) => { if (m.hp <= 0 || (exceptActive && i === run.active)) return; const v = matchup(run, m); if (v > bv) { bv = v; bi = i; } });
  return [bi, bv];
}
// 잡을 만한가
function wantCatch(run, st) {
  if (st.noCatch) return false;
  const e = E.enemyMon(run); if (!e || E.ballBlock(run) || run.fx === 'noball') return false;
  const L = lineOfM(e); if (!L) return false;
  if (!(run.bag.cube + run.bag.gcube + run.bag.mcube)) return false;
  const v = worth(e);
  if (run.party.length < E.BAL.party) return L.kind === 'L' || !run.party.some(m => E.formOf(m).line === L.id) || run.party.length < 4;
  const weakest = Math.min(...run.party.map(worth));
  return v > weakest * 1.15;
}
function ballFor(run, e) {
  const L = lineOfM(e), r = e.hp / E.maxHp(e);
  if ((L.kind === 'L' || e.boss) && run.bag.mcube) return 'mcube';
  if ((L.cost >= 5 || r > 0.35) && run.bag.gcube) return 'gcube';
  if (run.bag.cube) return 'cube';
  return run.bag.gcube ? 'gcube' : run.bag.mcube && (L.kind === 'L' || L.cost >= 5) ? 'mcube' : null;
}
function chooseAction(run, st, bs) {
  const p = E.playerMon(run), e = E.enemyMon(run);
  if (run.needSwitch) { const [i] = bestMember(run, true); return { kind: 'switch', i }; }
  // 첫 턴 공짜 교체
  if (run.turn === 0 && !bs.led && !st.casual) {
    bs.led = true;
    const [bi, bv] = bestMember(run, false);
    if (bi >= 0 && bi !== run.active && bv > matchup(run, p) + 0.5 && E.canSwitch(run, 0)) return { kind: 'switch', i: bi };
  }
  // 잡기: 체력을 깎아서 던져요
  if (wantCatch(run, st)) {
    const r = e.hp / E.maxHp(e), lim = e.boss ? E.BAL.bossCatchAt : 0.5;
    if (r <= lim) { const b = ballFor(run, e); if (b) return { kind: 'ball', ball: b }; }
    // 쓰러뜨리지 않을 만큼만 때리기
    const opts = E.usableList(run, 0).filter(id => D.MOVES[id] && D.MOVES[id].cat === 'atk').map(id => [id, E.estDamage(run, 0, p, e, id)]);
    const safe = opts.filter(([, d]) => d > 0 && d < e.hp * 0.8).sort((a, b) => b[1] - a[1]);
    if (safe.length && (bs.whittle = (bs.whittle || 0) + 1) <= 12) return { kind: 'move', i: Math.max(0, E.movesOf(p).indexOf(safe[0][0])) };
    if (r <= 0.8) { const b = ballFor(run, e); if (b) return { kind: 'ball', ball: b }; }
  }
  // 서로 못 깎는 싸움이면 다른 동료로 (체력이 10턴 동안 안 줄면)
  if (bs.eKey !== e.uid) { bs.eKey = e.uid; bs.eLow = e.hp; bs.still = 0; }
  if (e.hp < bs.eLow) { bs.eLow = e.hp; bs.still = 0; } else bs.still++;
  if (bs.still >= 10 && E.canSwitch(run, 0) && !st.casual) {
    bs.still = 0; const alt = run.party.map((m, i) => [i, m]).filter(([i, m]) => m.hp > 0 && i !== run.active).sort((a, b) => bestDmg(run, 0, b[1], e) - bestDmg(run, 0, a[1], e))[0];
    if (alt) return { kind: 'switch', i: alt[0] };
  }
  // 위험하면 교체 (전투당 두 번까지)
  if (bs.sw < 2 && E.canSwitch(run, 0) && p.hp > 0 && !st.casual) {
    const incoming = bestDmg(run, 1, e, p), mine = bestDmg(run, 0, p, e);
    const slower = E.speedOf(run, 0) < E.speedOf(run, 1);
    if (incoming >= p.hp && slower && mine < e.hp) {
      const [bi, bv] = bestMember(run, true);
      if (bi >= 0 && bv > matchup(run, p) + 1 && bestDmg(run, 1, e, run.party[bi]) < run.party[bi].hp * 0.5) { bs.sw++; return { kind: 'switch', i: bi }; }
    }
  }
  return E.botAction(run);
}

// ----- 보상 고르기 -----
const hpMiss = m => m.hp > 0 ? 1 - m.hp / E.maxHp(m) : 0;
function strongest(run) { let bi = 0; run.party.forEach((m, i) => { if (worth(m) > worth(run.party[bi])) bi = i; }); return bi; }
function itemPlan(run, id) {   // [점수, 대상]
  const P = run.party, alive = P.filter(m => m.hp > 0), it = D.ITEMS[id] || {};
  const nextBoss = (run.wave + 1) % 10 === 0, nextHeal = E.isTransition(run.wave + 1);
  const healNeed = nextHeal ? 0.3 : nextBoss ? 1.6 : 1;
  const lowest = () => { let bi = -1, lo = 2; P.forEach((m, i) => { if (m.hp > 0 && m.hp / E.maxHp(m) < lo) { lo = m.hp / E.maxHp(m); bi = i; } }); return bi; };
  if (id.startsWith('tm_')) {
    const mv = id.slice(3); let best = [0, null];
    P.forEach((m, i) => { if (E.noteWhy(m, mv)) return; const ms = E.movesOf(m); const vals = ms.map(x => E.moveValue(m, x)); const nv = E.moveValue(m, mv); const lo = ms.length < 4 ? 0 : Math.min(...vals); const gain = (nv - lo) / 30 * (worth(m) / 3e4); if (gain > best[0]) best = [gain, i, ms.length < 4 ? undefined : vals.indexOf(lo)]; });
    return best;
  }
  switch (id) {
    case 'revive': { const i = P.findIndex(m => m.hp <= 0); return i < 0 ? [0] : [nextHeal ? 0.5 : 6 * worth(P[i]) / Math.max(...P.map(worth)), i]; }
    case 'fullheal': return [alive.reduce((a, m) => a + hpMiss(m), 0) * 2.2 * healNeed];
    case 'rest': return [alive.reduce((a, m) => a + Math.min(0.25, hpMiss(m)), 0) * 2.5 * healNeed];
    case 'spotion': case 'gpotion': case 'potion': { const i = lowest(); if (i < 0) return [0]; const amt = { potion: 0.3, gpotion: 0.6, spotion: 1 }[id]; return [Math.min(amt, hpMiss(P[i])) * 3 * healNeed, i]; }
    case 'salve': { const i = P.findIndex(m => m.status && m.hp > 0); return i < 0 ? [0] : [0.6, i]; }
    case 'firstaid': { const n = P.filter(m => m.status && m.hp > 0).length; return [n * 0.5]; }
    case 'candy': return [1.2, strongest(run)];
    case 'candybag': return [3, strongest(run)];
    case 'ring': case 'cloak': case 'feather': {
      let bi = -1, bv = 0; P.forEach((m, i) => { const n = m.held[id] || 0; if (n >= it.held) return; const v = worth(m) * (id === 'ring' ? E.formOf(m).base.atk : id === 'cloak' ? E.formOf(m).base.def : E.formOf(m).base.spd); if (v > bv) { bv = v; bi = i; } });
      return bi < 0 ? [0] : [2.2, bi];
    }
    case 'legend': { const i = P.findIndex((m, k) => k === strongest(run) && !m.held.legend); return i < 0 ? [0] : [9, i]; }
    case 'transcend': { const i = P.findIndex(m => !m.held.transcend && m.hp > 0); return i < 0 ? [0] : [6, strongest(run)]; }
    case 'key': { let bi = -1, bv = 0; P.forEach((m, i) => { if (!m.awake && worth(m) > bv) { bv = worth(m); bi = i; } }); return bi < 0 ? [0] : [8, bi]; }
    case 'expboost': return [(run.perks.expboost || 0) < 10 ? 7 : 0];
    case 'lunch': return [(run.perks.lunch || 0) < 3 ? 7 : 0];
    case 'basket': return [(run.perks.basket || 0) < 3 ? 5 : 0];
    case 'cheer': return [(run.perks.cheer || 0) < 3 ? 2.5 : 0];
    case 'clover': return [(run.perks.clover || 0) < 5 ? 1.5 : 0];
    case 'coupon': return [(run.perks.coupon || 0) < 2 ? 1.2 : 0];
    case 'piggy1': return [run.wave < 120 ? 2 : 0.5];
    case 'mcube': return [run.bag.mcube < 2 ? 4 : 1];
    case 'gcube3': return [run.bag.gcube < 3 ? 1.5 : 0.5];
    case 'cube5': return [run.bag.cube < 4 ? 1.4 : 0.3];
    case 'tstone': return [2.5, strongest(run)];
    case 'fang': case 'berry': case 'thorn': case 'echo': case 'stealth': case 'sneaker': case 'bshield': case 'glasses': {
      let bi = -1, bv = 0; P.forEach((m, i) => { if ((m.held[id] || 0) >= it.held) return; if (worth(m) > bv) { bv = worth(m); bi = i; } });
      return bi < 0 ? [0] : [{ fang: 2.6, berry: 2.4, thorn: 1.6, echo: 2.4, stealth: 2.2, sneaker: 1.6, bshield: 1.8, glasses: 1.8 }[id], bi];
    }
    case 'knuckle': return [1.2, strongest(run)];
    case 'coin': { const i = P.findIndex(m => (m.held.coin || 0) < 3); return i < 0 ? [0] : [1.2, i]; }
    case 'pouch': return [0.6]; case 'nugget': return [1.6];
    case 'recall': return [0.4, strongest(run)];
    default: return [0];   // 뽑기권·지도·도박 주사위는 이 봇은 안 골라요
  }
}
function takeRewards(run, st) {
  for (let roll = 0; roll < 3; roll++) {
    const list = E.genRewards(run);
    const plans = list.map(id => [id, ...itemPlan(run, id)]).sort((a, b) => b[1] - a[1]);
    if (st.casual && run.rng() < 0.3) plans.push(plans.shift());   // 가끔 덜 좋은 걸 골라요
    const cost = E.shopPrice(run, 'reroll');
    if (!st.casual && plans[0][1] < 1 && run.money > cost * 4 && roll < 2 && E.reroll(run)) continue;
    for (const [id, v, idx, slot] of plans) {
      if (v <= 0) break;
      const it = D.ITEMS[id] || { target: true };
      const r = E.applyItem(run, id, it.target || id.startsWith('tm_') ? idx : null, slot);
      if (typeof r !== 'string') { E.rewardDone(run, list, id); return id; }
    }
    E.rewardDone(run, list, null); return null;
  }
}
// 돈으로 사기: 부활 → 회복 → 볼 (다음 층이 지역 이동이면 어차피 다 회복돼서 안 사요)
function shop(run, st) {
  const nextHeal = E.isTransition(run.wave + 1), nextBoss = (run.wave + 1) % 10 === 0;
  if (st.casual && !nextBoss) { const i = run.party.findIndex(m => m.hp <= 0); if (i >= 0 && !nextHeal) E.buy(run, 'revive', i); return; }
  const buy = (id, idx) => typeof E.buy(run, id, idx) !== 'string';
  if (!nextHeal) {
    run.party.forEach((m, i) => { if (m.hp <= 0 && worth(m) > 0.5 * Math.max(...run.party.map(worth))) buy('revive', i); });
    for (let k = 0; k < 12; k++) {
      let bi = -1, lo = nextBoss ? 0.95 : 0.55; run.party.forEach((m, i) => { const r = m.hp / E.maxHp(m); if (m.hp > 0 && r < lo) { lo = r; bi = i; } });
      if (bi < 0) break;
      if (!buy(lo < 0.4 ? 'gpotion' : 'potion', bi)) break;
    }
    if (run.party.some(m => m.status && m.hp > 0) && (nextBoss || run.party[run.active].status)) { const i = run.party.findIndex(m => m.status && m.hp > 0); buy('salve', i); }
  }
  while (run.bag.cube < 5 && run.money > E.shopPrice(run, 'cube1') * 6) if (!buy('cube1')) break;
}

function playRun(seed, st, mode) {
  const run = E.newRun(st.starters, seed, mode || 'classic'), maxW = +process.env.MAXW || 600;
  if (st.awake) run.party.forEach(m => m.awake = true);
  const log = { caught: 0, legend: 0, capped: 0, turns: 0, battles: 0 };
  while (!run.over && run.wave < maxW) {
    E.startWave(run);
    if (run.kind === 'chest') E.openChest(run);
    const special = run.kind === 'shop' || run.kind === 'chest';
    const bs = { led: false, sw: 0 };
    let turns = 0;
    while (!special && !run.battleOver && !run.over && turns++ < 400) {
      const a = chooseAction(run, st, bs);
      const ev = E.act(run, a);
      if (ev.some(x => x.t === 'fled')) break;
      if (ev.some(x => x.t === 'send' && x.side === 1)) { bs.led = false; bs.sw = 0; bs.whittle = 0; }
      while (E.nextCatch(run)) {
        const m = run.pendingCatch; if (st.awake) m.awake = true;
        log.caught++; if (lineOfM(m).kind === 'L') log.legend++;
        if (run.party.length < E.BAL.party) E.addCaught(run);
        else { let wi = 0; run.party.forEach((x, i) => { if (worth(x) < worth(run.party[wi])) wi = i; }); E.addCaught(run, worth(m) > worth(run.party[wi]) && wi !== run.active ? wi : -1); }
      }
    }
    if (!special) { log.battles++; log.turns += turns; if (turns >= 400) log.capped++; }
    if (run.over) break;
    if (!special) { takeRewards(run, st); shop(run, st); }
    if (E.playerMon(run).hp <= 0) { const i = run.party.findIndex(m => m.hp > 0); if (i < 0) break; E.setLead(run, i); }
  }
  const e = E.enemyMon(run);
  return { wave: run.wave, won: run.won, kind: run.rush ? 'rush' : run.kind, biome: D.BIOMES[run.biome].name,
    lv: run.party.map(m => m.level), elv: e ? e.level : 0, size: run.party.length, ...log };
}

if (require.main === module) {
  const N = +process.argv[2] || 40, names = process.argv.slice(3).length ? process.argv.slice(3) : ['base', 'awake', 'legend', 'legendAwake'];
  for (const name of names) {
    const st = SCEN[name], res = [];
    const t0 = Date.now();
    const mode = process.env.MODE === 'endless' ? 'endless' : 'classic';
    for (let s = 1; s <= N; s++) res.push(playRun((s + (+process.env.OFF || 0)) * 7919 + 13, st, mode));
    const waves = res.map(r => r.wave).sort((a, b) => a - b), q = p => waves[Math.floor(p * (waves.length - 1))];
    const wins = res.filter(r => r.won).length;
    const deaths = {}; res.filter(r => !r.won).forEach(r => { const k = r.kind + (r.wave >= 200 ? '@200+' : r.wave >= 100 ? (r.wave >= 150 ? '@150+' : '@100+') : r.wave >= 50 ? '@50+' : '@<50'); deaths[k] = (deaths[k] || 0) + 1; });
    const lvGap = res.filter(r => !r.won).map(r => Math.max(...r.lv) - r.elv);
    console.log(`\n[${name}] ${st.label} — ${N}판, ${((Date.now() - t0) / 1000).toFixed(0)}초`);
    if (mode === 'endless') console.log(`  무한 모드 도달 층 10%:${q(0.1)} 25%:${q(0.25)} 중앙:${q(0.5)} 75%:${q(0.75)} 90%:${q(0.9)} · 200층 넘김 ${res.filter(r => r.wave > 200).length}판 · 300층 넘김 ${res.filter(r => r.wave > 300).length}판`);
    else console.log(`  200층 클리어 ${(wins / N * 100).toFixed(0)}% · 도달 층 10%:${q(0.1)} 25%:${q(0.25)} 중앙:${q(0.5)} 75%:${q(0.75)} · 100층 넘김 ${res.filter(r => r.wave > 100).length}판 · 150층 넘김 ${res.filter(r => r.wave > 150).length}판`);
    console.log(`  진 곳: ${Object.entries(deaths).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v).join(', ')}`);
    console.log(`  전투당 턴 ${(res.reduce((a, r) => a + r.turns, 0) / res.reduce((a, r) => a + r.battles, 0)).toFixed(1)} · 턴 한도에 걸린 전투 ${res.reduce((a, r) => a + r.capped, 0)}`);
    console.log(`  평균 잡은 수 ${(res.reduce((a, r) => a + r.caught, 0) / N).toFixed(1)} · 파티 ${(res.reduce((a, r) => a + r.size, 0) / N).toFixed(1)}마리 · 질 때 (내 최고 레벨 − 적 레벨) 중앙 ${lvGap.sort((a, b) => a - b)[Math.floor(lvGap.length / 2)] ?? '-'}`);
  }
}
module.exports = { playRun, SCEN, chooseAction, takeRewards, shop, worth };   // tests/fuzz_deep.js 가 봇 판단을 같이 써요
