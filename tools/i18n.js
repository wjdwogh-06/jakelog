// 언어 번역 도구. 한국어 원본 글에서 번역 키를 뽑고, 번역 파일(i18n/<언어>.json)을 검사해요.
//   node tools/i18n.js keys              → i18n/keys.json (키 · 나온 곳 · 종류)
//   node tools/i18n.js check [언어…]      → 빠진 번역 · 남는 번역 · {0}·⟨0⟩·<b> 자리 안 맞음 · 번역에 남은 한글
//   node tools/i18n.js todo 언어 [개수] [건너뛸 개수] → 아직 번역 안 된 키 (번역할 때 보는 목록)
// 처음 한 번: cd server && npm install (acorn 으로 코드를 읽어요)
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const I18N = require(path.join(ROOT, 'src', 'i18n.js'));
const H = /[가-힣]/;
const CODE = ['engine.js', 'ui.js', 'rank.js', 'shop.js', 'auth.js', 'app.js', 'dice.js', 'safety.js', 'guard.js', 'data.js'];

function codeKeys(add) {
  const acorn = require(path.join(ROOT, 'server', 'node_modules', 'acorn')), walk = require(path.join(ROOT, 'server', 'node_modules', 'acorn-walk'));
  for (const f of CODE) {
    const src = fs.readFileSync(path.join(ROOT, 'src', f), 'utf8');
    const ast = acorn.parse(src, { ecmaVersion: 'latest', locations: true, allowReturnOutsideFunction: true });
    walk.full(ast, n => {
      const kind = f === 'engine.js' ? 'msg' : f === 'data.js' ? 'data' : 'ui';
      let strs = null;
      if (n.type === 'TaggedTemplateExpression' && n.tag.type === 'Identifier' && n.tag.name === 'TL') strs = n.quasi.quasis.map(q => q.value.cooked);
      if (n.type === 'CallExpression' && n.callee.type === 'Identifier' && n.callee.name === 'TS' && n.arguments[0] && n.arguments[0].type === 'Literal' && typeof n.arguments[0].value === 'string') strs = [n.arguments[0].value];
      if (!strs) return;
      const k = I18N.keyOf(strs);
      if (H.test(k) || (/\{\d/.test(k) && !/[⟨<]/.test(k))) add(k, `${f}:${n.loc.start.line}`, kind);   // 한글 없는 키는 '{0} {1}!' 처럼 말 순서만 있는 것만
      for (const a of I18N.attrKeys(strs)) add(a, `${f}:${n.loc.start.line}@attr`, kind);
    });
  }
}
// 데이터 표: 화면이 켤 때 applyData 로 바꾸는 표와 같은 것 (template.html 의 applyData 줄)
function dataKeys(add) {
  const D = require(path.join(ROOT, 'src', 'data.js')), { PASSIVES } = require(path.join(ROOT, 'src', 'passives.js'));
  const tpl = fs.readFileSync(path.join(ROOT, 'src', 'template.html'), 'utf8');
  const names = tpl.match(/I18N\.applyData\(\[([^\]]+)\]\)/)[1].split(',').map(x => x.trim());
  const src = fs.readFileSync(path.join(ROOT, 'src', 'data.js'), 'utf8');
  // data.js 안에서만 쓰는 표(LINES_RAW·FINAL_BOSS)는 내보내지 않아서 소스에서 다시 읽어요
  const extra = { LINES_RAW: D.LINES.map(L => L && [L.forms.map(f => f.name)]), FINAL_BOSS: { name: D.FORMS.boss.name } };
  const seen = new WeakSet();
  const walk = (o, where) => {
    if (!o || typeof o !== 'object' || seen.has(o)) return; seen.add(o);
    for (const k of Object.keys(o)) {
      if (/^(ITEMS\.(tm_|ts_)|DICE_FX\.f_)/.test(where + '.' + k)) continue;   // data.js 가 TL 로 만드는 조합 이름 (기술 노트 · ○○ 등)
      const v = o[k]; if (typeof v === 'string') { if (H.test(v)) add(v, where + '.' + k, 'data'); } else walk(v, where + (Array.isArray(o) ? '' : '.' + k));
    }
  };
  for (const n of names) { const v = n === 'PASSIVES' ? PASSIVES : D[n] !== undefined ? D[n] : extra[n]; if (v === undefined) throw new Error('applyData 표를 못 찾음: ' + n); walk(v, n); }
  void src;
}
// 화면 틀: 글 조각(앞뒤 공백 뺀 것)과 aria-label·title·placeholder·alt
function domKeys(add) {
  const tpl = fs.readFileSync(path.join(ROOT, 'src', 'template.html'), 'utf8');
  const body = tpl.slice(tpl.indexOf('<body'));
  const clean = body.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');
  const ent = s => s.replace(/&nbsp;/g, '\u00a0').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#(\d+);/g, (m, d) => String.fromCharCode(+d)).replace(/&amp;/g, '&');
  for (const m of clean.matchAll(/>([^<>]+)</g)) { const t = ent(m[1]).trim(); if (H.test(t)) add(t, 'template.html', 'ui'); }
  for (const m of clean.matchAll(/\s(?:aria-label|title|placeholder|alt)="([^"]*)"/g)) { const t = ent(m[1]); if (H.test(t)) add(t, 'template.html', 'ui'); }
  const title = tpl.match(/<title>([^<]*)<\/title>/); if (title && H.test(title[1])) add(title[1].trim(), 'template.html:title', 'ui');
}
// 경쟁전 서버가 보내는 글(오류·거절 이유): 화면이 I18N.tr 로 바꿔요 (값 자리는 {0})
function serverKeys(add) {
  const acorn = require(path.join(ROOT, 'server', 'node_modules', 'acorn')), walk = require(path.join(ROOT, 'server', 'node_modules', 'acorn-walk'));
  const src = fs.readFileSync(path.join(ROOT, 'server', 'index.js'), 'utf8');
  const ast = acorn.parse(src, { ecmaVersion: 'latest', locations: true, allowReturnOutsideFunction: true });
  walk.fullAncestor(ast, (n, anc) => {
    const p = anc[anc.length - 2];
    const call = anc.slice().reverse().find(a => a.type === 'CallExpression');
    const cal = call && (call.callee.name || (call.callee.property && call.callee.property.name));
    if (cal === 'log' || (call && call.callee.object && call.callee.object.name === 'console')) return;
    const inMsg = p && p.type === 'Property' && ['msg', 'why', 'reason', 'text'].includes(p.key.name || p.key.value);
    const inNo = cal === 'no' || cal === 'fail' || cal === 'deny';
    if (!inMsg && !inNo) return;
    if (n.type === 'Literal' && typeof n.value === 'string' && H.test(n.value)) add(n.value, `server/index.js:${n.loc.start.line}`, 'server');
    if (n.type === 'TemplateLiteral' && H.test(n.quasis.map(q => q.value.cooked).join(''))) add(I18N.keyOf(n.quasis.map(q => q.value.cooked)), `server/index.js:${n.loc.start.line}`, 'server');
  });
}
function allKeys() {
  const map = new Map();
  const add = (k, where, kind) => { if (!k || !k.trim()) return; const e = map.get(k); if (e) { if (e.at.length < 4) e.at.push(where); } else map.set(k, { k, at: [where], kind }); };
  dataKeys(add); domKeys(add); codeKeys(add); serverKeys(add);
  return [...map.values()];
}
const marks = s => {
  const ph = [...new Set((s.match(/\{\d+(?::[^{}]*)?\}/g) || []).map(x => x.replace(/:.*\}$/, '}')))].sort().join(','); // 복수형 {0:one|many} 때문에 같은 자리를 두 번 써도 돼요
  const mk = (s.match(/⟨\d+⟩/g) || []).sort().join(',');
  const tg = (s.match(/<\/?(b|i|u|em|strong|small|br|sup|sub|wbr)\s*\/?>/gi) || []).map(x => x.toLowerCase().replace(/\s/g, '')).sort().join(',');
  return { ph, mk, tg };
};
const LANGF = l => path.join(ROOT, 'i18n', l + '.json');
const readLang = l => (fs.existsSync(LANGF(l)) ? JSON.parse(fs.readFileSync(LANGF(l), 'utf8')) : {});

const [cmd, ...args] = process.argv.slice(2);
if (cmd === 'keys') {
  const ks = allKeys();
  fs.mkdirSync(path.join(ROOT, 'i18n'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'i18n', 'keys.json'), JSON.stringify(ks, null, 0).replace(/\},\{/g, '},\n{'));
  const by = {}; for (const k of ks) by[k.kind] = (by[k.kind] || 0) + 1;
  console.log('키', ks.length, by, '글자', ks.reduce((a, x) => a + x.k.length, 0));
} else if (cmd === 'check') {
  const ks = allKeys(), K = new Set(ks.map(x => x.k));
  const langs = args.length ? args : I18N.LANGS.map(x => x[0]).filter(l => l !== 'ko');
  let bad = 0;
  for (const l of langs) {
    const d = readLang(l), miss = ks.filter(x => d[x.k] === undefined || d[x.k] === ''), extra = Object.keys(d).filter(k => !K.has(k));
    const wrong = [];
    for (const [k, v] of Object.entries(d)) {
      if (!K.has(k) || typeof v !== 'string' || v === '') continue;
      const a = marks(k), b = marks(v);
      if (a.ph !== b.ph) wrong.push([k, v, '자리 {0}']);
      else if (a.mk !== b.mk) wrong.push([k, v, '태그 자리 ⟨0⟩']);
      else if (a.tg !== b.tg) wrong.push([k, v, '<b>·<small> 같은 태그']);
      else if (H.test(v)) wrong.push([k, v, '한글이 남음']);
    }
    console.log(`[${l}] 번역 ${ks.length - miss.length}/${ks.length} · 빠짐 ${miss.length} · 원본에 없는 키 ${extra.length} · 모양 안 맞음 ${wrong.length}`);
    for (const w of wrong.slice(0, 30)) console.log(`   ${w[2]}: ${JSON.stringify(w[0]).slice(0, 90)} → ${JSON.stringify(w[1]).slice(0, 90)}`);
    if (process.env.EXTRA) for (const k of extra.slice(0, 40)) console.log('   남는 키: ' + JSON.stringify(k).slice(0, 100));
    bad += wrong.length;
  }
  if (bad) process.exitCode = 1;
} else if (cmd === 'pseudo') {
  // 시험용 가짜 번역(zz): 한글을 ẍ 로 바꿔요. 화면에 한글이 남으면 번역이 안 닿는 곳 (tests/i18n_ui.py)
  const d = {}; for (const x of allKeys()) d[x.k] = x.k.replace(/[가-힣]+/g, m => 'ẍ'.repeat(Math.min(3, m.length)));
  fs.writeFileSync(LANGF('zz'), JSON.stringify(d));
  console.log('i18n/zz.json', Object.keys(d).length);
} else if (cmd === 'todo') {
  const [l, n = 200, skip = 0] = args; const d = readLang(l);
  const todo = allKeys().filter(x => d[x.k] === undefined || d[x.k] === '').slice(+skip, +skip + +n);
  for (const x of todo) console.log(JSON.stringify(x.k) + '\t' + x.kind + '\t' + x.at[0]);
} else console.log('사용법: node tools/i18n.js keys | check [언어…] | todo 언어 [개수] [건너뛸 개수]');
