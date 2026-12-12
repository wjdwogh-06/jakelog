// 기술 정리표 내보내기: src/moves.js(게임 원본) → design/skills.json · design/skills.csv
// 레포 맨 위에서: node tools/skills_export.js
// 기술을 고칠 때는 src/moves.js 만 고치고 이걸 돌려요. 종류·영감(참고만) 칸은 기획 메모라 design/skills.json 에 있던 걸 그대로 둬요.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const { MOVES, MOVE_GRADES } = require(path.join(ROOT, 'src', 'moves.js'));
const JSON_PATH = path.join(ROOT, 'design', 'skills.json'), CSV_PATH = path.join(ROOT, 'design', 'skills.csv');
const TYPE_KO = { fire: '불꽃', water: '물', leaf: '식물', elec: '전기', metal: '철', ice: '얼음', shadow: '그림자', normal: '노말' };

const old = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8'));
const note = {}; for (const m of old.moves) note[m.id] = m;

const row = (id, mv) => {
  const G = MOVE_GRADES[mv.grade], o = note[id] || {};
  return {
    id, name: mv.name, type: mv.type, cat: mv.cat === 'atk' ? '공격' : '변화',
    // 숫자가 아닌 칸은 예전 표의 말(변동·고정·일격·반드시)을 그대로 써요
    pow: typeof mv.pow === 'number' ? mv.pow : typeof o.pow === 'string' ? o.pow : mv.pow === 'var' ? '변동' : mv.pow === 'fix' ? '고정' : null,
    acc: typeof mv.acc === 'number' ? mv.acc : typeof o.acc === 'string' ? o.acc : mv.acc === true ? '반드시' : '—',
    pri: (mv.pri || 0) === -6 ? '후공' : mv.pri || 0,
    eff: mv.desc,
    tag: o.tag || '', insp: o.insp || '',
    grade: G.name, minLevel: G.lv, legendOnly: !!G.legendOnly, isNew: !!o.isNew,
  };
};
// 순서: 예전 표 순서 그대로, 새 기술은 뒤에
const ids = old.moves.map(m => m.id).filter(id => MOVES[id]);
for (const id of Object.keys(MOVES)) if (!MOVES[id].hidden && !ids.includes(id)) ids.push(id);
const moves = ids.map(id => row(id, MOVES[id]));
fs.writeFileSync(JSON_PATH, JSON.stringify(Object.assign({}, old, { moves }), null, 1));

const cell = v => { v = v == null ? '—' : String(v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
const lines = [['번호', '이름', '속성', '등급', '레벨 제한', '위력', '명중', '효과', '분류', '우선', '종류', '영감(참고만)', 'id']];
// 게임 안에서는 선공·후공을 따로 보여 줘서 설명에 없어요. CSV 에서는 설명 앞에 붙여요.
const before = p => typeof p === 'number' && p > 0 ? `선공 +${p}. ` : p === '후공' || p < 0 ? '항상 마지막에 움직인다. ' : '';
const priCell = p => typeof p === 'number' ? (p > 0 ? '+' + p : p < -6 ? '특수' : p) : p;
moves.forEach((m, i) => lines.push([i + 1, m.name, TYPE_KO[m.type], m.grade, m.minLevel, m.pow, m.acc, before(m.pri) + m.eff, m.cat, priCell(m.pri), m.tag, m.insp, m.id]));
fs.writeFileSync(CSV_PATH, '﻿' + lines.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n');
console.log(`기술 ${moves.length}개 → design/skills.json · design/skills.csv`);
