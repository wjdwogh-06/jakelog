// 패시브·기술 충돌 점검: 모든 캐릭터를 적으로 · 우리 편으로, 두 번째·세 번째(전설) 패시브까지 켜고 높은 층에서 여러 판 싸워요.
// 찾는 것: 예외 · 체력/능력 단계/돈 이상 · NaN·Infinity·함수처럼 저장 못 하는 값 · 안 끝나는 전투 · 저장(packRun) 실패
//          · 바꿀 동료가 없는데 교체를 기다리는 것 같은 멈춤. (한쪽만 효과가 나는지는 tests/fuzz_pvp.js 거울전이 봐요)
// 사용법: node tools/pas_audit.js [캐릭터마다 판 수=6] [씨앗=1]   → 문제가 없으면 "no errors"
const D = require('../src/data.js'), E = require('../src/engine.js');
const N = +process.argv[2] || 6, SEED = +process.argv[3] || 1;
const LINES = D.LINE_LIST.filter(L => L.forms.length);
const isLeg = id => D.LINES[id].kind === 'L';
const finalForm = id => D.LINES[id].forms[D.LINES[id].forms.length - 1].id;
const found = new Map(), note = (k, m) => { if (!found.has(k)) found.set(k, m); };
let rs = SEED * 7919 + 13; const R = () => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; return (rs >>> 0) / 4294967296; };
const pickL = () => LINES[Math.floor(R() * LINES.length)].id;

function mon(id, lv, side, seed) {
  const m = E.newMon(finalForm(id), lv, { seed }); m.trained = true; m.awake = true; if (isLeg(id)) m.awake3 = true;
  m.hp = E.maxHp(m); m.bt = {}; m.bp = {};
  if (R() < 0.4) { const H = Object.keys(D.ITEMS).filter(k => D.ITEMS[k].held); m.held = { [H[Math.floor(R() * H.length)]]: 1 + Math.floor(R() * 2) }; }
  return m;
}
// 원하는 파티·적으로 전투 하나 (층 wave, 보스·무리 여부)
function battle(my, foes, o) {
  const r = E.newRun([1, 2, 3], o.seed);
  r.wave = o.wave - 1; r.biome = o.biome; r.nextBiome = r.biome;
  E.startWave(r);
  r.party = my.map((id, i) => mon(id, o.lv, 0, o.seed * 10 + i)); r.active = 0;
  r.kind = o.boss ? 'boss' : 'wild'; r.rush = false; r.legendBoss = false;
  r.enemy = foes.map((id, i) => { const m = mon(id, o.lv + 2, 1, o.seed * 10 + 7 + i); if (o.boss && i === 0) m.boss = true; m.scale = E.BAL.enemyScale(o.wave); return m; });
  r.group = foes.length > 1 ? foes.length : 0; r.ei = 0;
  r.stages = [{}, {}]; r.field = null; r.warp = 0; r.turn = 0; r.fx = null; r.btl = {}; r.battleOver = false; r.cur = null;
  const ev = []; E.onEnter(r, 0, ev); E.onEnter(r, 1, ev);
  return r;
}
// 저장할 수 없는 값 찾기 (판 전체)
function scan(v, path, tag, depth = 0) {
  if (depth > 12) return;
  if (typeof v === 'number' && !Number.isFinite(v)) return note('num:' + path.replace(/\d+/g, '#'), `${tag}: ${path} = ${v}`);
  if (typeof v === 'function') return path === 'run.rng' ? null : note('fn:' + path, `${tag}: ${path} 이 함수`);
  if (v && typeof v === 'object') {
    if (v instanceof Map || v instanceof Set) return note('ms:' + path, `${tag}: ${path} 이 Map/Set`);
    for (const k of Object.keys(v)) scan(v[k], path + '.' + k, tag, depth + 1);
  }
}
function checkRun(r, tag) {
  for (const [s, team] of [[0, r.party], [1, r.enemy]]) for (const m of team) {
    if (!Number.isInteger(m.hp) || m.hp < 0 || m.hp > E.maxHp(m)) note(`hp${s}:${m.formId}`, `${tag}: ${s ? '적' : '우리'} ${D.FORMS[m.formId].name} 체력 ${m.hp}/${E.maxHp(m)}`);
    for (const k of ['hp', 'atk', 'def', 'spd']) { const v = E.stat ? (k === 'hp' ? E.maxHp(m) : E.stat(m, k)) : 1; if (!Number.isFinite(v) || v <= 0) note(`st${k}:${m.formId}`, `${tag}: ${D.FORMS[m.formId].name} ${k} ${v}`); }
  }
  for (const st of r.stages || []) for (const [k, v] of Object.entries(st)) if (!Number.isFinite(v) || Math.abs(v) > E.BAL.stageCap) note('stage:' + k, `${tag}: 능력 단계 ${k}=${v}`);
  if (!Number.isFinite(r.money) || r.money < 0) note('money', `${tag}: 돈 ${r.money}`);
}

let fights = 0, acts = 0, long = 0; const moneyWhy = [];
const t0 = Date.now();
for (const L of LINES) {
  for (let k = 0; k < N; k++) {
    const asFoe = k % 2 === 1, boss = k % 3 === 2, wave = 120 + Math.floor(R() * 120), lv = 45 + Math.floor(R() * 40), seed = SEED * 100000 + L.id * 97 + k;
    const my = asFoe ? [pickL(), pickL(), pickL()] : [L.id, pickL(), pickL()];
    const foes = asFoe ? (R() < 0.35 ? [L.id, pickL()] : [L.id]) : (R() < 0.35 ? [pickL(), pickL()] : [pickL()]);
    if (!asFoe && R() < 0.3) my.push(my.shift());   // 가끔은 그 캐릭터가 뒤에 (벤치 패시브)
    const tag = `${L.forms[0].name}(${L.id})${asFoe ? '·적' : '·우리'}${boss ? '·보스' : ''} 층${wave} 씨앗${seed}`;
    let r;
    try {
      r = battle(my, foes, { seed, wave, lv, boss, biome: Math.floor(R() * D.BIOMES.length) });
      let t = 0; const last = [];
      for (; t < 150 && !r.battleOver && !r.over; t++) {
        const a = R() < 0.1 && r.party.length > 1 && !r.needSwitch ? { kind: 'switch', i: Math.floor(R() * r.party.length) } : E.botAction(r);
        const m0 = r.money, ev = E.act(r, a); acts++;
        last.push(JSON.stringify(a) + ' → ' + ev.filter(e => e.text).map(e => e.text).join(' / ').slice(0, 300)); if (last.length > 4) last.shift();
        if (asFoe && r.money !== m0) moneyWhy.push(`${tag}: 돈 ${m0}→${r.money} :: ` + ev.filter(e => e.text).map(e => e.text).join(' / ').slice(0, 300));
        if (process.env.NANLOG) for (const m of [...r.party, ...r.enemy]) if (m.bt && Object.values(m.bt).some(v => typeof v === 'number' && !Number.isFinite(v))) { console.log('NAN', tag, D.FORMS[m.formId].name, JSON.stringify(m.bt), '\n  act', JSON.stringify(a), '\n  ', ev.filter(e => e.text).map(e => e.text).join(' / ')); process.exit(0); }
        checkRun(r, tag);
        if (r.needSwitch && !r.over && !r.party.some((m, i) => i !== r.active && m.hp > 0)) note('stuck:' + L.id, `${tag}: 바꿀 동료가 없는데 교체를 기다림`);
        if (r.pendingCatch || (r.caughtQ && r.caughtQ.length)) break;
      }
      if (t >= 150 && process.env.DUMP) console.log('DUMP', tag, JSON.stringify({ active: r.active, needSwitch: r.needSwitch, pivot: r.pivot, ei: r.ei, party: r.party.map(m => [m.formId, m.hp, m.bt]), canSw: E.canSwitch ? E.canSwitch(r, 0) : '?', bot: E.botAction(r) }).slice(0, 3000));
      if (t >= 150) { long++; note('long:' + L.id, `${tag}: 150번 행동해도 전투가 안 끝남\n   ` + last.join('\n   ') + `\n   우리 ${r.party.map(m => D.FORMS[m.formId].name + ' ' + m.hp + '/' + E.maxHp(m)).join(', ')} · 적 ${r.enemy.map(m => D.FORMS[m.formId].name + ' ' + m.hp + '/' + E.maxHp(m)).join(', ')}`); }
      scan(r, 'run', tag);
      try { const s = E.packRun(r); const back = E.unpackRun(s); if (!back || !Array.isArray(back.party)) note('pack', `${tag}: 저장 → 불러오기 실패`); } catch (e) { note('pack:' + e.message.slice(0, 30), `${tag}: 저장 예외 ${e.message}`); }
      fights++;
    } catch (e) { note('ex:' + L.id + ':' + e.message.slice(0, 40), `${tag}: 예외 ${e.stack.split('\n').slice(0, 3).join(' | ')}`); }
  }
}
console.log(`캐릭터 ${LINES.length}종 · 전투 ${fights}번 · 행동 ${acts}번 · ${((Date.now() - t0) / 1000).toFixed(1)}초`);
if (process.env.MONEY) console.log(moneyWhy.join('\n'));
console.log(found.size ? [...found.values()].join('\n') : 'no errors');
