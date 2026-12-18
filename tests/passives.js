// 캐릭터 패시브 검사: 모든 캐릭터가 패시브를 켠 채로 싸워도 오류가 없고, 대표 패시브가 글대로 동작하는지
// 사용법: node tests/passives.js   → 문제가 없으면 "no errors"
const fs = require('fs');
const D = require('../src/data.js');
const E = require('../src/engine.js');
const { PASSIVES } = require('../src/passives.js');
const errs = [];
const fail = m => errs.push(m);
const SRC = fs.readFileSync(__dirname + '/../src/engine.js', 'utf8');

// 1) 글이 있는 패시브마다 엔진에 동작이 있어요 (P1/P2 · teamHas · holder 로 번호를 찾아요)
for (const L of D.LINE_LIST) {
  const id = L.id;
  const one = new RegExp(`(P1\\([^,()]+, ${id}\\)|teamHas\\(run, [^,]+, ${id}\\)|holder\\(run, [^,]+, ${id}\\)|lineOf\\([^)]*\\) === ${id}|line === ${id})`);
  const two = new RegExp(`(P2\\([^,()]+, ${id}\\)|teamHas\\(run, [^,]+, ${id}, true\\)|holder\\(run, [^,]+, ${id}, true\\))`);
  if (!one.test(SRC)) fail(`${L.forms[0].name}(${id}): 첫 번째 패시브 동작이 엔진에 없음`);
  if (!two.test(SRC)) fail(`${L.forms[0].name}(${id}): 두 번째 패시브 동작이 엔진에 없음`);
}

// 도우미: 원하는 캐릭터끼리 싸우는 판
const finalForm = id => D.LINES[id].forms[D.LINES[id].forms.length - 1].id;
function duel(myLine, foeLine, o = {}) {
  const r = E.newRun([1, 2, 3], o.seed || 7);
  r.wave = (o.wave || 30) - 1; r.biome = o.biome != null ? o.biome : 2; r.nextBiome = r.biome;
  r.party = r.party.slice(0, 1);
  const me = E.newMon(o.myForm || finalForm(myLine), o.lv || 40, { seed: 1 }); me.trained = true; me.hp = E.maxHp(me); me.awake = !!o.awake;
  r.party = [me].concat(o.mates || []); r.active = 0;
  E.startWave(r);
  r.kind = o.kind || 'wild'; r.group = 0; r.rush = false; r.legendBoss = false;
  const foe = E.newMon(o.foeForm || finalForm(foeLine), o.foeLv || 40, { seed: 2 }); foe.bt = {}; foe.bp = {};
  r.enemy = [foe]; r.ei = 0; r.stages = [{}, {}]; r.field = null; r.warp = 0; r.turn = 0; r.fx = null; r.btl = {};
  me.bt = {}; me.bp = {}; me.hp = E.maxHp(me);
  const ev = []; E.onEnter(r, 0, ev); E.onEnter(r, 1, ev);
  return { r, me, foe, ev };
}
const rngFixed = v => () => v;
{ // 장난의 여왕: 리본 매듭(처음 나올 때 상대 패시브 끄기, 턴이 지나면 풀림) · 짓궂은 행운(추가 효과 확률 2배)
  const { r, me, foe } = duel(89, 3);
  if (foe.bt.tied !== 4 || E.P1(foe, 3)) fail('리본 매듭: 최종 진화는 4턴 동안 상대 패시브를 꺼야 함 ' + foe.bt.tied);
  if (!E.effectsOf(r, 1).some(e => e.key === 'tied')) fail('리본 매듭: 정보 창에 묶임이 안 보임');
  me.moves = ['guard']; foe.moves = ['guard'];
  E.act(r, { kind: 'move', i: 0 }); E.act(r, { kind: 'move', i: 0 });
  if (foe.bt.tied !== 2) fail('리본 매듭: 2턴 뒤 남은 턴이 2가 아님 ' + foe.bt.tied);
  E.act(r, { kind: 'move', i: 0 }); E.act(r, { kind: 'move', i: 0 });
  if (foe.bt.tied || !E.P1(foe, 3)) fail('리본 매듭: 4턴 뒤에도 안 풀림');
  const b = duel(89, 3, { kind: 'boss' }); // 보스는 1턴
  const bf = b.foe; bf.boss = true; bf.bt = {}; bf.bp = {}; b.me.bp = {}; E.onEnter(b.r, 0, []);
  if (bf.bt.tied !== 1) fail('리본 매듭: 보스는 1턴이어야 함 ' + bf.bt.tied);
  const conf = awake => { const d = duel(89, 3, { awake, foeLv: 90 }); d.r.rng = rngFixed(0.4); d.me.moves = ['sig_89']; E.act(d.r, { kind: 'move', i: 0 }); return !!d.foe.bt.confuse; };
  if (conf(false) || !conf(true)) fail('짓궂은 행운: 30% 어지러움이 2배(60%)가 아님');
}
{ // 진홍의 여왕: 피의 만찬(떠나는 캐릭터의 피로 이번 판 공격 +5%씩, 최대 10번) · 밤의 귀족(위력 ×1.3, 회복 도구 못 씀)
  const { r, me, foe } = duel(90, 3);
  r.party = [me, ...[1, 2, 3, 11, 12].map(i => E.newMon(D.LINES[i].forms[0].id, 10))];
  const a0 = E.stat(me, 'atk');
  r.pendingCatch = E.newMon(D.LINES[13].forms[0].id, 5); r.caughtQ = [];
  const t1 = E.addCaught(r, -1);
  if (!t1 || me.grow.blood !== 1 || Math.abs(E.stat(me, 'atk') / a0 - 1.05) > 0.01) fail('피의 만찬: 놓아준 캐릭터로 공격 +5%가 아님 ' + t1);
  r.pendingCatch = E.newMon(D.LINES[14].forms[0].id, 5); E.addCaught(r, 1);
  if (me.grow.blood !== 2) fail('피의 만찬: 자리를 내준 동료로는 안 마심');
  me.grow.blood = 10; r.pendingCatch = E.newMon(D.LINES[15].forms[0].id, 5); E.addCaught(r, -1);
  if (me.grow.blood !== 10) fail('피의 만찬: 10번을 넘음');
  const back = E.unpackRun(E.packRun(r)); if (back.party[0].grow.blood !== 10) fail('피의 만찬: 저장되지 않음');
  r.rng = rngFixed(0.5);
  const hit = () => E.calcDamage(r, me, foe, D.MOVES.normal1, 0, 1).dmg;
  const base = hit(); me.awake = true;
  if (!(hit() > base * 1.2)) fail('밤의 귀족: 위력 ×1.3이 아님');
  me.hp = 1;
  if (typeof E.applyItem(r, 'potion', 0) !== 'string' || me.hp !== 1) fail('밤의 귀족: 반창고로 회복됨');
  E.applyItem(r, 'fullheal', null); if (me.hp !== 1) fail('밤의 귀족: 여관 하룻밤으로 회복됨');
}
{ // 여명의 성녀: 외로운 종탑(살아 있는 우리 편이 적을수록 받는 피해 감소) · 새벽을 부르는 종(판에 한 번 전멸 대신 다시 일어남)
  const { r, me, foe } = duel(91, 3);
  r.rng = rngFixed(0.5);
  const took = () => E.calcDamage(r, foe, me, D.MOVES.normal1, 1, 0).dmg;
  const alone = took();
  r.party = [me, ...[1, 2, 3, 11, 12].map(i => E.newMon(D.LINES[i].forms[0].id, 10))];
  const full = took();
  if (!(alone < full * 0.8 && alone > full * 0.6)) fail(`외로운 종탑: 혼자일 때 −30%(최종 모습 마리당 −6%)가 아님 (${alone}/${full})`);
  const d = duel(1, 3, { foeLv: 99 });
  const bell = E.newMon(finalForm(91), 30); bell.awake = true; bell.hp = 0;
  d.r.party = [d.me, bell]; d.me.hp = 1; d.me.moves = ['guard']; d.foe.moves = ['normal1'];
  E.act(d.r, { kind: 'move', i: 0 });
  if (d.r.over || bell.hp !== Math.ceil(E.maxHp(bell) / 3) || !d.r.dawnUsed || !d.r.needSwitch) fail('새벽을 부르는 종: 전멸 대신 다시 일어나지 않음');
  E.act(d.r, { kind: 'switch', i: 1 }); bell.hp = 1; bell.moves = ['guard'];
  for (let k = 0; k < 3 && !d.r.over; k++) E.act(d.r, { kind: 'move', i: 0 });
  if (!d.r.over) fail('새벽을 부르는 종: 두 번째 전멸에도 일어남');
}

{ // v0.31: 다른 동료를 회복하던 패시브 8개를 나·상대에게만 작용하는 효과로 바꿈
  const pasOf = (ev, name) => ev.filter(e => e.t === 'pas' && e.name === name).length;
  { // 빨간망토 바구니 속 빵: 절반 아래가 되면 1/4 회복, 빵은 전투마다 1개, 고유 기술로 다시 채움
    const { r, me, foe } = duel(11, 3, { foeLv: 70 }); r.rng = rngFixed(0.5);
    const mx = E.maxHp(me); me.hp = Math.floor(mx * 0.55); me.moves = ['glare']; foe.moves = ['normal1'];
    let ev = E.act(r, { kind: 'move', i: 0 });
    if (!pasOf(ev, '바구니 속 빵') || me.bp.bread !== 0) fail('바구니 속 빵: 절반 아래에서 안 먹음');
    me.hp = Math.floor(mx * 0.45); ev = E.act(r, { kind: 'move', i: 0 });
    if (pasOf(ev, '바구니 속 빵')) fail('바구니 속 빵: 한 전투에 두 번 먹음');
    me.moves = ['sig_11']; me.hp = Math.floor(mx * 0.4); ev = E.act(r, { kind: 'move', i: 0 });
    if (!pasOf(ev, '바구니 속 빵')) fail('심부름 바구니: 빵을 채워 바로 먹지 않음');
  }
  { // 비극의 피에로 눈물 뒤의 웃음: 상대가 떨어뜨리면 반대로, 전투당 2번
    const { r } = duel(22, 3, { awake: true });
    r.cur = 1; E.addStages(r, 0, { atk: -1, def: -1, spd: -1 }, []); r.cur = null;
    const st = r.stages[0];
    if (st.atk !== 1 || st.def !== 1 || st.spd !== -1) fail('눈물 뒤의 웃음: 두 번 오르고 세 번째는 떨어져야 함 ' + JSON.stringify(st));
    const n = duel(22, 3); n.r.cur = 1; E.addStages(n.r, 0, { atk: -1 }, []);
    if (n.r.stages[0].atk !== -1) fail('눈물 뒤의 웃음: 각성 전에도 켜짐');
  }
  { // 단풍숲의 고대신 신목의 저주: 나를 친 기술 봉쇄
    const { r, me, foe } = duel(58, 3); r.rng = rngFixed(0.1); me.moves = ['glare']; foe.moves = ['normal1'];
    E.act(r, { kind: 'move', i: 0 });
    if (!foe.bt.disable || foe.bt.disable.id !== 'normal1') fail('신목의 저주: 친 기술이 봉쇄 안 됨');
  }
  { // 갈비뼈 하프 명인 뼈만 남은 몸(독이 회복) · 셈여림(홀수 턴 −20%, 짝수 턴 +25%)
    const { r, me, foe } = duel(62, 3); const mx = E.maxHp(me);
    me.status = 'psn'; me.hp = Math.floor(mx / 2); me.moves = ['glare']; foe.moves = ['glare'];
    E.act(r, { kind: 'move', i: 0 });
    if (!(me.hp > Math.floor(mx / 2)) || me.status !== 'psn') fail('뼈만 남은 몸: 독이 회복이 안 됨');
    const d = duel(62, 3, { awake: true }); d.r.rng = rngFixed(0.5);
    const give = t => { d.r.turn = t; return E.calcDamage(d.r, d.me, d.foe, D.MOVES.normal1, 0, 1).dmg; };
    const take = t => { d.r.turn = t; return E.calcDamage(d.r, d.foe, d.me, D.MOVES.normal1, 1, 0).dmg; };
    const g = give(2) / give(1), k = take(1) / take(2);
    if (Math.abs(g - 1.25) > 0.06) fail('셈여림: 짝수 턴 위력 +25%가 아님 ' + g);
    if (Math.abs(k - 0.8) > 0.06) fail('셈여림: 홀수 턴 받는 피해 −20%가 아님 ' + k);
  }
  { // 걸어 다니는 여관 숙박부: 이번 전투에서 처음 적은 종류는 아직, 다음 전투부터 ±15%(진화 후 ±25%)
    const { r, me, foe } = duel(65, 3); r.rng = rngFixed(0.5);
    if (!(me.book || []).includes(3)) fail('숙박부: 만난 상대를 안 적음');
    const g0 = E.calcDamage(r, me, foe, D.MOVES.normal1, 0, 1).dmg, t0 = E.calcDamage(r, foe, me, D.MOVES.normal1, 1, 0).dmg;
    me.bp = {};   // 다음 전투
    const g1 = E.calcDamage(r, me, foe, D.MOVES.normal1, 0, 1).dmg, t1 = E.calcDamage(r, foe, me, D.MOVES.normal1, 1, 0).dmg;
    if (Math.abs(g1 / g0 - 1.25) > 0.05 || Math.abs(t1 / t0 - 0.75) > 0.05) fail(`숙박부: 다음 전투 ±25%(진화 후)가 아님 ${g1 / g0} ${t1 / t0}`);
    const q = duel(65, 3), back = E.unpackRun(E.packRun(q.r)); if (!(back.party[0].book || []).includes(3)) fail('숙박부: 저장되지 않음');
  }
  { // 새벽을 낚는 노인 월척 낚기: 상대 첫 패시브를 나도 씀(나올 때 효과 포함), 전투 밖 패시브는 못 낚음
    const a = duel(83, 1); if (a.me.bt.trace !== 1 || !E.P1(a.me, 1)) fail('월척 낚기: 불꽃용사 패시브를 못 낚음');
    const b = duel(83, 16); if (b.r.stages[1].atk !== -1) fail('월척 낚기: 낚은 할머니 분장(나올 때 효과)이 안 켜짐');
    const c = duel(83, 19); if (c.me.bt.trace || E.P1(c.me, 19)) fail('월척 낚기: 전투 밖 패시브(황금알)를 낚음');
  }
  { // 둥지를 품은 거목 둥지 지키기: 나를 친 상대가 1/12 피해
    const { r, me, foe } = duel(86, 3); r.rng = rngFixed(0.5); me.moves = ['glare']; foe.moves = ['normal1'];
    const fh = foe.hp; E.act(r, { kind: 'move', i: 0 });
    if (!(foe.hp <= fh - Math.floor(E.maxHp(foe) / 12))) fail('둥지 지키기: 친 상대가 안 다침');
  }
}

{ // 최초의 이야기꾼 다시 쓴 결말: 체력이 가득 차지 않아도 전투마다 한 번 체력 1로 (지속 피해도)
  const { r, me, foe } = duel(84, 3, { awake: true, foeLv: 99 }); r.rng = rngFixed(0.5);
  me.hp = 5; me.moves = ['glare']; foe.moves = ['normal1']; foe.bt.scare = 0;
  E.act(r, { kind: 'move', i: 0 }); if (me.hp !== 1) fail('다시 쓴 결말: 가득 차지 않은 체력에서 안 버팀 ' + me.hp);
  E.act(r, { kind: 'move', i: 0 }); if (me.hp !== 0) fail('다시 쓴 결말: 한 전투에 두 번 버팀');
  const d = duel(84, 3, { awake: true }); d.me.hp = 3; E.hurt(d.r, 0, d.me, 50, [], 'psn', '');
  if (d.me.hp !== 1) fail('다시 쓴 결말: 독 같은 지속 피해에 안 버팀');
}

{ // v0.32: 전설 세 번째 패시브 (m.awake3 — 두 번째를 해방한 뒤 강화석 99개 한 번 더)
  const pasOf = (ev, name) => ev.filter(e => e.t === 'pas' && e.name === name).length;
  const leg = (line, foe = 3, o = {}) => { const d = duel(line, foe, Object.assign({ awake: true }, o)); d.me.awake3 = true; d.me.bt = {}; d.me.bp = {}; d.foe.bt = {}; d.foe.bp = {}; d.r.stages = [{}, {}]; E.onEnter(d.r, 0, []); E.onEnter(d.r, 1, []); return d; };
  for (const L of D.LINE_LIST) if ((L.kind === 'L') !== !!PASSIVES[L.id].p3) fail(`${L.forms[0].name}: 세 번째 패시브는 전설만, 전설은 꼭`);
  { // 포식
    const { r, me, foe } = leg(81); r.rng = rngFixed(0.5); foe.hp = 1; me.moves = ['normal1']; foe.moves = ['glare'];
    E.act(r, { kind: 'move', i: 0 });
    const dev = (me.grow && me.grow.dev) || {}, n = Object.values(dev).reduce((a, b) => a + b, 0);
    if (n !== 1) fail('포식: 쓰러뜨렸는데 종족값이 안 오름 ' + JSON.stringify(dev));
    const before = E.stat(me, 'atk'); me.grow.dev = { atk: 100 }; if (!(E.stat(me, 'atk') > before)) fail('포식: 종족값 +10(100개)인데 공격이 그대로');
    me.grow.dev = { atk: 'x', hp: -5 }; if (!Number.isFinite(E.stat(me, 'atk')) || !Number.isFinite(E.maxHp(me))) fail('포식: 이상한 값에 능력치가 망가짐');
  }
  { // 조종 실
    const { r, me, foe } = leg(82, 3, { foeLv: 60 }); r.rng = rngFixed(0.5); me.moves = ['normal1']; foe.moves = ['normal1', 'glare'];
    foe.hp = Math.floor(E.maxHp(foe) / 3) + 3;
    E.act(r, { kind: 'move', i: 0 });
    if (!foe.bt.puppet) fail('조종 실: 1/3 아래인데 조종 안 됨');
    const ev = E.act(r, { kind: 'move', i: 0 });
    if (!ev.some(e => e.t === 'use' && e.side === 1 && e.move === 'glare')) fail('조종 실: 조종된 상대가 가장 약한 기술을 안 씀');
  }
  { // 기다림의 미학
    const { r, me, foe } = leg(83); r.rng = rngFixed(0.5); me.moves = ['glare', 'normal1']; foe.moves = ['glare'];
    E.act(r, { kind: 'move', i: 0 }); E.act(r, { kind: 'move', i: 0 });
    if (me.bt.nib !== 2) fail('기다림의 미학: 입질이 2개가 아님 ' + me.bt.nib);
    const ev = E.act(r, { kind: 'move', i: 1 });
    if (!pasOf(ev, '기다림의 미학') || me.bt.nib) fail('기다림의 미학: 공격할 때 입질을 안 씀');
    me.bt.nibUse = 2; const hi = E.calcDamage(r, me, foe, D.MOVES.normal1, 0, 1).dmg; me.bt.nibUse = 0; const lo = E.calcDamage(r, me, foe, D.MOVES.normal1, 0, 1).dmg;
    if (Math.abs(hi / lo - 2) > 0.1) fail('기다림의 미학: 입질 2개면 위력 2배가 아님 ' + hi / lo);
  }
  { // 복선
    const { r, me, foe } = leg(84); r.rng = rngFixed(0.5);
    const f = me.bt.fore; if (!f || f.uid !== foe.uid) fail('복선: 상대 가장 센 기술을 안 읽음');
    else { const mv = Object.assign({ id: f.id }, D.MOVES[f.id]), a = E.calcDamage(r, foe, me, mv, 1, 0).dmg; me.bt.fore = null; const b = E.calcDamage(r, foe, me, mv, 1, 0).dmg; if (Math.abs(a / b - 0.4) > 0.06) fail('복선: 읽은 기술 피해 −60%가 아님 ' + a / b); }
  }
  { // 극야
    const { r, foe } = leg(85); foe.hp = Math.floor(E.maxHp(foe) / 2); const h = foe.hp;
    E.heal(r, 1, foe, 50, []); if (foe.hp !== h) fail('극야: 상대가 회복함');
  }
  { // 나이테
    const { r, me, foe } = leg(86); r.rng = rngFixed(0.5);
    const a = E.calcDamage(r, foe, me, D.MOVES.normal1, 1, 0).dmg; me.bt.ring = 10; const b = E.calcDamage(r, foe, me, D.MOVES.normal1, 1, 0).dmg;
    if (Math.abs(b / a - 0.6) > 0.06) fail('나이테: 10턴이면 −40%가 아님 ' + b / a);
  }
  { // 도끼날 (세 번째를 안 열면 안 켜짐)
    const { r, me, foe } = leg(87); r.rng = rngFixed(0.5); me.moves = ['normal1']; foe.moves = ['glare'];
    E.act(r, { kind: 'move', i: 0 }); if (r.stages[1].def !== -1) fail('도끼날: 상대 방어가 안 내려감');
    const n = duel(87, 3, { awake: true }); n.r.rng = rngFixed(0.5); n.me.moves = ['normal1']; n.foe.moves = ['glare'];
    E.act(n.r, { kind: 'move', i: 0 }); if (n.r.stages[1].def) fail('도끼날: 세 번째를 안 열었는데 켜짐');
  }
  { // 번개는 두 번 친다
    const { r, me, foe } = leg(88, 3, { foeLv: 90 }); r.rng = rngFixed(0.5); me.moves = ['elec1']; foe.moves = ['glare'];
    const ev = E.act(r, { kind: 'move', i: 0 });
    if (ev.filter(e => e.t === 'hit' && e.side === 1 && e.dot == null).length < 2 && !pasOf(ev, '번개는 두 번 친다')) fail('번개는 두 번 친다: 한 번만 침');
  }
  { // 저장: awake3 · 잡은 같은 전설도
    const r = E.newRun([84, 1, 2], 5, 'classic', { awake: [84], awake3: [84, 1] });
    if (!r.party[0].awake3 || r.party[1].awake3) fail('세 번째 패시브: 두 번째를 안 연 캐릭터에도 켜짐');
    const back = E.unpackRun(E.packRun(r)); if (!back.party[0].awake3 || !back.awake3Lines.includes(84)) fail('세 번째 패시브: 저장되지 않음');
  }
}

// 2) 모든 캐릭터: 각성한 채로(우리 편) · 적으로 여러 전투 — 오류 없이, 체력·능력 단계가 정상 범위
let battles = 0;
for (const L of D.LINE_LIST) {
  for (let k = 0; k < 4; k++) {
    const foes = D.LINE_LIST.filter(x => x.id !== L.id);
    const F = foes[(L.id * 7 + k * 13) % foes.length];
    const asEnemy = k % 2 === 1;
    let d;
    try {
      const mates = [E.newMon(finalForm(F.id), 38, { seed: 3 }), E.newMon(finalForm(foes[(k * 5 + L.id) % foes.length].id), 36, { seed: 4 })];
      mates.forEach(m => { m.trained = true; m.hp = E.maxHp(m); m.awake = true; });
      d = asEnemy ? duel(F.id, L.id, { seed: 100 + L.id * 4 + k, mates }) : duel(L.id, F.id, { seed: 100 + L.id * 4 + k, awake: true, mates });
      const { r } = d;
      for (let t = 0; t < 40 && !r.battleOver && !r.over; t++) {
        const a = E.botAction(r);
        E.act(r, a);
        for (const m of [...r.party, ...r.enemy]) {
          if (!Number.isInteger(m.hp) || m.hp < 0 || m.hp > E.maxHp(m)) { fail(`${L.forms[0].name} 전투: ${D.FORMS[m.formId].name} 체력 이상 ${m.hp}/${E.maxHp(m)}`); t = 99; break; }
        }
        for (const st of r.stages) for (const v of Object.values(st)) if (Math.abs(v) > E.BAL.stageCap) fail(`${L.forms[0].name} 전투: 능력 단계 ${v}`);
      }
      battles++;
    } catch (e) { fail(`${L.forms[0].name}${asEnemy ? '(적)' : ''} 전투 중 오류: ${e.stack.split('\n').slice(0, 3).join(' | ')}`); }
  }
}

// 3) 대표 패시브가 글대로
{ // p2는 각성해야만: 불꽃용사 '약점 간파' (상성 유리 ×1.25)
  const a = duel(1, 3, { awake: false }), b = duel(1, 3, { awake: true });
  if (!E.P2(b.me, 1) || E.P2(a.me, 1)) fail('각성 여부로 두 번째 패시브가 켜지고 꺼지지 않음');
  const mv = Object.assign({ id: 'fire1' }, D.MOVES.fire1);
  a.r.rng = rngFixed(0.5); b.r.rng = rngFixed(0.5);
  const da = E.calcDamage(a.r, a.me, a.foe, mv, 0, 1).dmg, db = E.calcDamage(b.r, b.me, b.foe, mv, 0, 1).dmg;
  if (!(db > da * 1.15 && db < da * 1.35)) fail(`약점 간파 피해 ${da} → ${db}`);
  const c = duel(1, 3); c.me.hp = Math.floor(E.maxHp(c.me) / 4); c.r.rng = rngFixed(0.5);
  const dc = E.calcDamage(c.r, c.me, c.foe, mv, 0, 1).dmg; if (!(dc > da * 1.2)) fail(`꺼지지 않는 불꽃 ${da} → ${dc}`);
}
{ // 포동포동 지방: 한 번에 최대 체력 절반 넘게 안 잃어요
  const { r, me, foe } = duel(13, 31, { lv: 10, foeLv: 80 });
  r.rng = rngFixed(0.01);
  for (let t = 0; t < 3 && me.hp > 0 && !r.battleOver; t++) {
    const before = me.hp; E.act(r, { kind: 'move', i: 0 });
    const lost = before - Math.max(0, me.hp);
    if (lost > Math.floor(E.maxHp(me) / 2) + Math.ceil(E.maxHp(me) / 8) + 2) fail(`포동포동 지방: 한 번에 ${lost}/${E.maxHp(me)} 잃음`);
  }
}
{ // 할머니 분장: 처음 나오면 상대 공격 −1 / 피의 계약서: 체력 1/10 · 공격 +2(2단)
  const g = duel(16, 3); if ((g.r.stages[1].atk || 0) !== -1) fail('할머니 분장: 상대 공격이 안 떨어짐');
  const p = duel(20, 3); if ((p.r.stages[0].atk || 0) !== 2 || p.me.hp !== E.maxHp(p.me) - Math.floor(E.maxHp(p.me) / 6)) fail(`피의 계약서 이상 (공격 ${p.r.stages[0].atk}, 체력 ${p.me.hp}/${E.maxHp(p.me)})`);
}
{ // 장판을 까는 패시브: 먹구름 타기(비 5턴) · 꽃다발 선물(꽃밭 5턴) · 영원한 겨울(함박눈 5턴)
  for (const [id, f, n] of [[49, 'rain', 5], [60, 'meadow', 5], [72, 'snow', 3]]) { const d = duel(id, 3); if (!d.r.field || d.r.field.id !== f || d.r.field.turns !== n) fail(`${id}: 장판 ${JSON.stringify(d.r.field)} (기대 ${f} ${n}턴)`); }
  const sv = duel(49, 3, { mates: [E.newMon(finalForm(59), 30)] }); if (sv.r.field.turns !== 5 + 3) fail(`별자리 계산: 장판 ${sv.r.field.turns}턴 (기대 8)`);
}
{ // 무도회 스텝: 들어올 때 속도 +2(2단) / 낮의 석상: 방어 +2
  const c = duel(64, 3); if ((c.r.stages[0].spd || 0) !== 2) fail('무도회 스텝 속도');
  const s = duel(44, 3); if ((s.r.stages[0].def || 0) !== 1) fail('낮의 석상 방어');
}
{ // 늦었다 늦었어: 첫 턴은 느려도 먼저 (3단은 3턴)
  const { r, me, foe } = duel(32, 76, { lv: 20, foeLv: 80 });
  const ev = E.act(r, { kind: 'move', i: 0 });
  const first = ev.find(e => e.t === 'use');
  if (!first || first.side !== 0) fail('늦었다 늦었어: 첫 턴에 먼저 못 움직임');
}
{ // 셋이 한 몸: 쓰러질 피해를 2단에서 3번 버텨요
  const { r, me } = duel(48, 31, { lv: 10, foeLv: 90 });
  let saved = 0;
  for (let t = 0; t < 8 && !r.over; t++) {
    if (r.needSwitch) break;
    me.hp = 1 + (t % 2); const before = me.rats || 0; E.act(r, { kind: 'move', i: 0 });
    if ((me.rats || 0) > before) saved++;
  }
  if (saved !== 3) fail(`셋이 한 몸: ${saved}번 버팀 (기대 3)`);
}
{ // 속 빈 호박등: 불꽃 기술은 피해 대신 회복
  const { r, me, foe } = duel(52, 12, { lv: 40, foeLv: 40 });
  me.hp = Math.floor(E.maxHp(me) / 2); const before = me.hp;
  foe.moves = ['fire1']; r.rng = rngFixed(0.3);
  E.act(r, { kind: 'move', i: 0 });
  if (me.hp < before) fail('속 빈 호박등: 불꽃에 체력이 줄어듦');
}
{ // 압력 적응(2단): 상대가 내 능력을 못 떨어뜨려요 / 감시하는 눈(2단): 올린 단계를 하나 지우고 가져와요
  const a = duel(55, 3); a.r.cur = 1; E.addStages(a.r, 0, { atk: -1, def: -1 }, []); if ((a.r.stages[0].atk || 0) || (a.r.stages[0].def || 0)) fail('압력 적응: 능력이 떨어짐');
  const c = duel(3, 46); c.r.cur = 0; E.addStages(c.r, 0, { atk: 2 }, []); if ((c.r.stages[0].atk || 0) !== 1 || (c.r.stages[1].atk || 0) !== 1) fail(`감시하는 눈: ${JSON.stringify(c.r.stages)}`);
}
{ // 면역: 타는 수염(화상) · 늦잠 금지(각성, 잠) · 겁쟁이 몸집(겁먹음) · 모자 속 눈(눈부심)
  const a = duel(61, 3); if (E.inflict(a.r, a.me, 0, 'brn', [], true)) fail('타는 수염: 화상에 걸림');
  const b = duel(32, 3, { awake: true }); if (E.inflict(b.r, b.me, 0, 'slp', [], true)) fail('늦잠 금지: 잠듦');
  const c = duel(26, 3); if (E.addVol(c.r, c.me, 0, 'fear', 2, [], 1)) fail('겁쟁이 몸집: 겁먹음');
  const d = duel(40, 3); if (E.addVol(d.r, d.me, 0, 'blind', 2, [], 1)) fail('모자 속 눈: 눈부심');
}
{ // 닫힌 철문: 연속 기술은 한 번만
  const { r, me, foe } = duel(77, 3, { lv: 40, foeLv: 40 });
  foe.moves = ['normal2']; r.rng = rngFixed(0.01);
  const ev = E.act(r, { kind: 'move', i: 0 });
  const hits = ev.filter(e => e.t === 'hit' && e.side === 0 && !e.dot).length;
  if (hits > 1) fail(`닫힌 철문: ${hits}번 맞음`);
}
{ // 첫 문장: 처음 쓰는 공격은 반드시 맞아요 (명중 30짜리도)
  const { r, me } = duel(84, 3);
  me.moves = ['ice_coffin'];
  let miss = 0;
  for (let sd = 0; sd < 20; sd++) { const d = duel(84, 3, { seed: sd + 1 }); d.me.moves = ['normal1']; d.r.rng = (() => { let k = 0; return () => (k++ === 0 ? 0.99 : 0.5); })(); const ev = E.act(d.r, { kind: 'move', i: 0 }); if (ev.some(e => e.t === 'miss' && e.side === 1)) miss++; }
  if (miss) fail(`첫 문장: ${miss}번 빗나감`);
}
{ // 무쇠 어깨: 처음 받는 공격은 절반
  const a = duel(87, 31, { lv: 40, foeLv: 60, seed: 3 }), b = duel(87, 31, { lv: 40, foeLv: 60, seed: 3 });
  b.me.bp.shoulder = 1;
  a.r.rng = rngFixed(0.4); b.r.rng = rngFixed(0.4);
  const ha = a.me.hp, hb = b.me.hp; E.act(a.r, { kind: 'move', i: 0 }); E.act(b.r, { kind: 'move', i: 0 });
  const la = ha - a.me.hp, lb = hb - b.me.hp;
  if (!(la > 0 && lb > 0 && la < lb * 0.7)) fail(`무쇠 어깨: 첫 피해 ${la}, 보통 ${lb}`);
}
{ // 두 번째 패시브: 각성의 열쇠는 없고 강화석 해방(awake 옵션)만. 적은 BAL.foePas(일반 120~180층·무한 150~201층에 걸쳐) 둘 다, 잡으면 그 판 동안 그대로
  if (D.ITEMS.key) fail('각성의 열쇠가 아직 있음');
  const r = E.newRun([1, 2, 3], 9, 'classic', { awake: [2] });
  if (r.party[0].awake || !r.party[1].awake) fail('강화석 해방한 캐릭터만 깨어 있어야 함');
  const back = E.unpackRun(E.packRun(r)); if (back.party[0].awake || !back.party[1].awake) fail('해방 상태가 저장되지 않음');
  const at = (mode, w) => { const q = E.newRun([1, 2, 3], 11, mode); q.wave = w - 1; q.party.forEach(m => { m.level = 200; m.hp = E.maxHp(m); }); E.startWave(q); return q; };
  const FPc = E.BAL.foePas.classic, FPe = E.BAL.foePas.endless;
  for (const [mode, w, want] of [['classic', FPc.p2 - 1, false], ['classic', FPc.all + 1, true], ['endless', FPe.p2 - 1, false], ['endless', FPe.all, true]]) {
    const q = at(mode, w); if (!q.enemy.length) continue;
    if (q.enemy.every(m => !!m.awake) !== want) fail(`${mode} ${w}층 적 두 번째 패시브 ${!want ? '켜짐' : '꺼짐'}`);
  }
  // 예전 저장: 7마리 → 6마리, 강화석 해방이 아닌 각성은 꺼요
  const o = E.newRun([1, 2, 3], 12); o.party.push(...[1, 2, 3, 11].map(i => E.newMon(D.LINES[i].forms[0].id, 9))); o.party[6] = E.newMon(D.LINES[12].forms[0].id, 3); o.party[4].awake = true; delete o.awakeRule;
  const ob = E.unpackRun(E.packRun(o)); if (ob.party.length !== E.BAL.party) fail('예전 7마리 저장이 6마리가 안 됨 ' + ob.party.length);
  if (ob.party.some(m => m.awake)) fail('예전 저장의 열쇠 각성이 남음');
  if (ob.party.some(m => m.level === 3)) fail('7마리 저장에서 가장 약한 동료가 남음');
}
{ // 파티 패시브: 보석 감정사(돈 +30%) · 요정의 소원(에픽 ×1.5) · 허풍 협상(리롤 −30%) · 보물인 척(상자 2배)
  const r = E.newRun([1, 2, 3], 4); const base = E.tierOdds(r)[1], rr = E.shopPrice(r, 'reroll');
  r.party.push(E.newMon(finalForm(73), 30), E.newMon(finalForm(29), 30));
  if (Math.abs(E.tierOdds(r)[1] - base * 1.5) > 1e-9) fail('요정의 소원 에픽 확률');
  if (E.shopPrice(r, 'reroll') !== Math.max(1, Math.round(rr * 0.7))) fail(`허풍 협상 리롤 값 ${E.shopPrice(r, 'reroll')} (기대 ${Math.round(rr * 0.7)})`);
  let chest = [0, 0];
  for (let sd = 1; sd <= 3000; sd++) for (const mimic of [0, 1]) { const q = E.newRun([1, 2, 3], sd); if (mimic) q.party.push(E.newMon(finalForm(70), 10)); q.wave = 12; E.startWave(q); if (q.kind === 'chest') chest[mimic]++; }
  if (!(chest[1] > chest[0] * 1.4)) fail(`보물인 척: 상자 ${chest[0]} → ${chest[1]}`);
}
{ // 위대한 사기꾼: 나쁜 면이면 한 번 다시 굴려요
  let bad = [0, 0];
  for (let sd = 1; sd <= 1500; sd++) for (const oz of [0, 1]) { const q = E.newRun([1, 2, 3], sd); if (oz) q.party.push(E.newMon(finalForm(80), 10)); q.wave = 3; E.startWave(q); if (q.fx && D.DICE_FX[q.fx].kind === 'bad') bad[oz]++; }
  if (!(bad[1] < bad[0] * 0.5)) fail(`위대한 사기꾼: 나쁜 면 ${bad[0]} → ${bad[1]}`);
}
{ // 가을걷이: 지역을 옮길 때마다 최대 체력이 올라요 (최대 +20%)
  const r = E.newRun([39, 2, 3], 5);
  r.party[0] = E.newMon(finalForm(39), 30); r.party[0].hp = E.maxHp(r.party[0]);
  const m0 = E.maxHp(r.party[0]);
  for (let w = 0; w < 200; w++) E.startWave(r);
  if (Math.abs(r.party[0].hpUp - 0.2) > 1e-9) fail(`가을걷이 최대치 ${r.party[0].hpUp}`);
}
{ // 지름길 감각: 50% 정도
  let n = 0; for (let sd = 1; sd <= 2000; sd++) { const q = E.newRun([14, 2, 3], sd); if (E.scoutPick(q)) n++; }
  if (n < 850 || n > 1150) fail(`지름길 감각 ${n}/2000`);
}
{ // 보물 삼키기: 고르지 않은 칸 하나가 다음 보상에 다시
  const r = E.newRun([1, 2, 3], 6); r.party.push(E.newMon(finalForm(70), 10)); r.party[3].awake = true;
  const list = ['potion', 'cube5', 'candy'], sw = E.rewardDone(r, list, 'potion');
  if (!sw || sw === 'potion' || !list.includes(sw)) fail('보물 삼키기: 삼킨 칸 이상');
  r.wave = 4; r.kind = 'wild'; if (!E.genRewards(r).includes(sw)) fail('보물 삼키기: 다음 보상에 안 나옴');
}

{ // v0.34: 적 패시브 단계 (BAL.foePas) — 층이 오를수록 1개 → 2개 → 전설은 3개
  const FP = E.BAL.foePas.classic;
  const wave = (w, kind, seed) => { const r = E.newRun([1, 2, 3], seed || 11); r.wave = w - 1; r.kind = kind; E.startWave(r); return r; };
  // startWave 가 층 종류를 정해서, 원하는 종류가 나올 때까지 씨앗을 바꿔요
  const find = (w, ok) => { for (let sd = 1; sd < 400; sd++) { const r = E.newRun([1, 2, 3], sd); r.wave = w - 1; E.startWave(r); if (r.enemy && r.enemy.length && ok(r)) return r; } return null; };
  const low = find(FP.p2 - 1, r => r.kind === 'wild' || r.kind === 'boss');
  if (!low || low.enemy.some(m => m.awake)) fail('적 패시브: 시작 층 전에는 두 번째 패시브가 없어야 함');
  const boss = find(Math.ceil((FP.p2 + 1) / 10) * 10, r => r.kind === 'boss' && r.enemy[0].formId !== 'boss');   // 보스는 10의 배수 층
  if (!boss || !boss.enemy.every(m => m.awake)) fail('적 패시브: 시작 층부터 보스는 두 번째 패시브');
  let n = 0, a = 0; for (let sd = 1; sd < 300; sd++) { const r = E.newRun([1, 2, 3], sd); r.wave = FP.p2 + Math.floor((FP.all - FP.p2) / 2) + 2; E.startWave(r); if (r.kind !== 'wild' || !r.enemy) continue; for (const m of r.enemy) { if (D.LINES[D.FORMS[m.formId].line].kind === 'L') continue; n++; if (m.awake) a++; } }
  if (!(n > 20 && a > 0 && a < n)) fail(`적 패시브: 중간 층 야생은 일부만 깨어나야 함 (${a}/${n})`);
  const all = find(FP.all + 1, r => r.kind === 'wild');
  if (!all || !all.enemy.every(m => m.awake)) fail('적 패시브: all 층부터는 모든 적이 두 번째 패시브');
  if (!all || all.enemy.some(m => m.awake3)) fail('적 패시브: 전설이 아니면 세 번째는 없음');
  // 전설 적: p3 층부터 세 번째
  const leg = id => D.LINES[id].kind === 'L';
  const LB = D.BIOMES.findIndex(b => (b.legend || []).some(id => D.LINES[id] && leg(id)));   // 전설이 사는 지역
  const legAt = w => { for (let sd = 1; sd < 4000; sd++) { const r = E.newRun([1, 2, 3], sd); r.wave = w - 1; r.biome = r.nextBiome = LB; E.startWave(r); if (r.enemy && r.enemy.some(m => leg(D.FORMS[m.formId].line))) return r; } return null; };
  const l1 = legAt(FP.p3 - 9), l2 = legAt(FP.p3 + 10);
  if (l1 && l1.enemy.some(m => leg(D.FORMS[m.formId].line) && (!m.awake || m.awake3))) fail('적 패시브: p3 층 전 전설은 두 번째까지만');
  if (!l2 || !l2.enemy.some(m => leg(D.FORMS[m.formId].line) && m.awake && m.awake3)) fail('적 패시브: p3 층부터 전설 적은 세 번째까지');
  // 경쟁전(50층)은 없음
  { const r = E.newRun([1, 2, 3], 5, 'ranked'); r.wave = 49; E.startWave(r); if ((r.enemy || []).some(m => m.awake)) fail('적 패시브: 경쟁전에는 없어야 함'); }
  // 잡으면 그 판 동안 그대로 (세 번째까지)
  if (l2) { const m = l2.enemy.find(x => leg(D.FORMS[x.formId].line)); l2.caughtQ = [m]; l2.pendingCatch = null; E.addCaught(l2, 0); if (!(m.awake && m.awake3)) fail('적 패시브: 잡은 전설이 세 번째 패시브를 잃음'); }
}
{ // 조종 실(82 세 번째)을 적이 가졌을 때: 우리 쪽도 가장 약한 기술만
  const { r, me, foe } = duel(1, 82, { lv: 50, foeLv: 50 });
  foe.awake = true; foe.awake3 = true; me.hp = Math.floor(E.maxHp(me) / 4);
  const ev = []; E.hurt(r, 0, me, 1, ev, 'self');
  if (!me.bt.puppet) fail('조종 실(적): 1/3 아래로 내려가도 꼭두각시가 안 됨');
  else {
    if (!E.effectsOf(r, 0).some(e => e.key === 'puppet')) fail('조종 실(적): 정보 창에 꼭두각시가 안 보임');
    const strongest = E.movesOf(me).map((id, i) => i).sort((x, y) => (D.MOVES[E.movesOf(me)[y]].pow || 0) - (D.MOVES[E.movesOf(me)[x]].pow || 0))[0];
    const got = E.playerMoveId ? E.playerMoveId(r, strongest) : null;
    if (got != null && got !== E.weakestMove(r, 0)) fail(`조종 실(적): 우리 기술이 가장 약한 기술로 안 바뀜 (${got})`);
  }
}
{ // 새벽을 부르는 종(91 두 번째): 혼자 남은 싸우는 동료가 쓰러졌다 일어나면 교체 없이 그대로 (예전엔 교체를 기다려 멈춤)
  const { r, me, foe } = duel(91, 50, { awake: true, lv: 30, foeLv: 70 });
  me.hp = 1; let ev = [];
  for (let t = 0; t < 10 && !r.dawnUsed && !r.over; t++) ev = E.act(r, { kind: 'move', i: 0 });
  if (!r.dawnUsed) fail('새벽을 부르는 종: 쓰러지지 않아서 확인 못 함');
  else {
    if (!(me.hp > 0) || r.needSwitch) fail(`새벽을 부르는 종: 일어난 뒤 hp ${me.hp} · 교체 기다림 ${r.needSwitch}`);
    if (!ev.some(e => e.t === 'send' && e.side === 0)) fail('새벽을 부르는 종: 다시 나오는 연출(send)이 없음');
  }
  for (let t = 0; t < 60 && !r.battleOver && !r.over; t++) { E.act(r, E.botAction(r)); if (r.needSwitch && !r.party.some((m, i) => i !== r.active && m.hp > 0)) { fail('새벽을 부르는 종: 바꿀 동료가 없는데 교체를 기다림'); break; } }
}
{ // 출혈 피해로 '나쁜 상태 모두 풀림'이 켜져도 출혈 숫자가 NaN이 되면 안 돼요 (낚아 올린 아침 83 두 번째)
  const { r, me } = duel(83, 1, { awake: true, lv: 50, foeLv: 50 });
  me.hp = Math.floor(E.maxHp(me) * 0.52); me.bt.bleed = 3;
  const ev = []; E.endOfTurn ? E.endOfTurn(r, ev) : null;
  for (const [k, v] of Object.entries(me.bt)) if (typeof v === 'number' && !Number.isFinite(v)) fail(`출혈 → 낚아 올린 아침: bt.${k} = ${v}`);
}

{ // 요정 대부(73): 두 번째 패시브는 자기에게 먹인 성장 젤리만 2배 + 이름이 떠요. 다른 동료에겐 그대로
  for (const aw of [true, false]) {
    const r = E.newRun([73, 1, 2], 7, 'classic', { awake: aw ? [73] : [] }); E.startWave(r);
    const a = r.party[0].level, b = r.party[1].level;
    const ev = E.applyItem(r, 'candy', 0); E.applyItem(r, 'candy', 1);
    if (r.party[0].level - a !== (aw ? 2 : 1)) fail(`요정 대부의 선물(${aw}): 젤리 레벨 +${r.party[0].level - a}`);
    if (r.party[1].level - b !== 1) fail(`요정 대부의 선물: 다른 동료 젤리 +${r.party[1].level - b}`);
    if (aw !== ev.some(e => e.t === 'pas' && e.name === PASSIVES[73].p2[0])) fail(`요정 대부의 선물(${aw}): 이름 안내`);
  }
  // 요정의 소원: 파티에 있으면 에픽 확률이 올라가요
  const r1 = E.newRun([73, 1, 2], 7), r0 = E.newRun([1, 2, 3], 7);
  if (!(E.tierOdds(r1)[1] > E.tierOdds(r0)[1])) fail(`요정의 소원: 에픽 ${E.tierOdds(r1)[1]} vs ${E.tierOdds(r0)[1]}`);
}
{ // 조용한 피해 패시브도 실제로 먹은 전투에서 이름이 한 번만 떠요 (밤의 귀족 90 두 번째: 공격 ×1.3)
  const { r } = duel(90, 50, { awake: true, lv: 40, foeLv: 60 });
  let n = 0; const name = PASSIVES[90].p2[0];
  for (let t = 0; t < 6 && !r.battleOver && !r.over; t++) { const ev = E.act(r, { kind: 'move', i: 0 }); n += ev.filter(e => e.t === 'pas' && e.side === 0 && e.name === name).length; }
  if (n !== 1) fail(`밤의 귀족: 한 전투에 이름 ${n}번`);
  // 끈 패시브(점검용 BAL.pasOff)는 이름도 효과도 없음
  E.BAL.pasOff = { 'p2:90': true };
  const d = duel(90, 50, { awake: true, lv: 40, foeLv: 60 }); let m = 0;
  for (let t = 0; t < 6 && !d.r.battleOver && !d.r.over; t++) m += E.act(d.r, { kind: 'move', i: 0 }).filter(e => e.t === 'pas' && e.name === name).length;
  E.BAL.pasOff = null;
  if (m) fail('밤의 귀족: 끈 상태에서 이름이 뜸');
}

if (errs.length) { console.log([...new Set(errs)].slice(0, 40).join('\n')); console.log(`(${errs.length}개)`); process.exit(1); }
console.log(`패시브 ${D.LINE_LIST.length * 2}개 · 전투 ${battles}번 — no errors`);
