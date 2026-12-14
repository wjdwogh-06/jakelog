const assert = require('node:assert/strict');
const D = require('../src/data');
const E = require('../src/engine');
const fs = require('node:fs');
const path = require('node:path');

// 기존 단일형 저장 번호(id-0)는 최종형으로 이어진다. 최종형 종족값은 2단 진화 규칙(단일형 + 20)
for (const id of [24, 25]) {
  const form = D.FORMS[id + '-0'];
  assert.equal(form.stage, 1);
  assert.deepEqual(form.base, D.makeStats(D.stageBST('2', D.LINES[id].cost, 1), D.LINES[id].w));
}
let transitions = 0;
for (let id = 24; id <= 91; id++) {
  if (id >= 81 && id <= 88) continue;  // 전설 단일형
  const line = D.LINES[id];
  assert.ok(D.ART_LINES.includes(id));
  assert.ok(D.BIOMES.some(b => Object.values(b.pool).some(ids => ids.includes(id))));
  const levels = id >= 89 ? [16, 32] : id >= 78 ? [] : id >= 74 ? [20] : id >= 71 ? [16, 32] : id >= 68 ? [] : id <= 28 || id >= 46 ? [20] : [16, 32];
  assert.deepEqual(line.evo, levels);
  assert.equal(line.forms.length, levels.length + 1);
  for (const f of line.forms) {
    assert.ok(fs.existsSync(path.join(__dirname, '../art/characters', f.img + '.png')), f.name);
  }
  let run = E.newRun([id], 71);
  for (const [stage, level] of line.evo.entries()) {
    const m = run.party[0], events = [];
    assert.equal(m.formId, line.forms[stage].id);
    m.level = level - 1;
    m.hp = E.maxHp(m);
    E.checkEvolutions(run, events);
    assert.equal(events.length, 0);
    m.level = level;
    m.hp = E.maxHp(m);
    E.checkEvolutions(run, events);
    assert.equal(events.length, 1);
    assert.equal(m.formId, line.forms[stage + 1].id);
    assert.equal(m.hp, E.maxHp(m));
    run = E.unpackRun(E.packRun(run));
    assert.equal(run.party[0].formId, m.formId);
    transitions++;
  }
  assert.equal(E.nextForm(run.party[0]), null);
}
assert.equal(transitions, 77);
console.log(transitions, 'evolutions — no errors');
