// 언어 바꾸기 (i18n). 한국어 글이 원본이고, 다른 언어는 i18n/<언어>.json 의 번역을 써요.
// - 코드 안 글: TL`…${x}…` (템플릿) · TS('…') (문자열). 한국어면 그대로 돌려줘요(동작·속도 그대로).
// - 데이터 표(캐릭터·기술·도구·패시브·지역…): 켤 때 applyData 로 이름·설명을 한 번 바꿔요.
// - 화면 틀(template.html)의 글: applyDom 으로 글 조각·aria-label 등을 바꿔요.
// - 번역 키: 원본 글에서 ${…} 자리는 {0}, {1}… 로, 속성이 붙은 태그는 ⟨0⟩, ⟨1⟩… 로 바꾼 글. <b>·<small>·<br> 같은 맨 태그는 그대로 둬요.
//   번역에서 {0} 등은 순서를 바꿔도 돼요. {0:단수|복수} 는 {0} 값이 1이면 앞, 아니면 뒤 말을 써요(영어 등).
// - 다른 언어에서는 조사(josa)를 붙이지 않아요 — 엔진·화면의 josa() 가 이름만 돌려줘요.
// - 언어 고르기: 'dotrogue-lang'(이 기기 설정). 처음엔 브라우저 언어를 따라가요(자동 테스트는 한국어). ?lang=en 으로도 돼요.
var I18N = (function () {
  const LANGS = [['ko', '한국어'], ['en', 'English'], ['ja', '日本語'], ['zh-Hans', '简体中文'], ['zh-Hant', '繁體中文'], ['es', 'Español'], ['fr', 'Français'], ['de', 'Deutsch'], ['pt', 'Português']];
  const KEY = 'dotrogue-lang';
  const HANGUL = /[가-힣]/;
  const SIMPLE = /^<\/?(b|i|u|em|strong|small|br|sup|sub|wbr)\s*\/?>$/i;
  let lang = 'ko', dict = null;
  const missing = new Map();   // 번역이 없는 키 → 처음 본 곳 (자동 테스트가 모아 봐요)
  const note = k => { if (!missing.has(k)) missing.set(k, 1); };

  // 템플릿 조각 → 번역 키. 값 자리 \0 은 {i}, 속성 있는 태그는 ⟨k⟩ (그 안의 값 자리는 태그가 기억)
  const cache = new WeakMap(), scache = new Map();
  function keyOf(strs) {
    const NUL = '\u0000', j = Array.prototype.join.call(strs, NUL);
    let key = '', vi = 0; const tags = [];
    for (let i = 0; i < j.length; i++) {
      const ch = j[i];
      if (ch === '<' && /[A-Za-z\/!]/.test(j[i + 1] || '')) {
        const e = j.indexOf('>', i);
        if (e > 0) {
          const tag = j.slice(i, e + 1), n = (tag.match(/\u0000/g) || []).length;
          if (!n && SIMPLE.test(tag)) key += tag;
          else { tags.push({ text: tag, at: vi }); key += '⟨' + (tags.length - 1) + '⟩'; vi += n; }
          i = e; continue;
        }
      }
      if (ch === NUL) { key += '{' + vi + '}'; vi++; continue; }
      key += ch;
    }
    return { key, tags };
  }
  const prep = strs => { let c = cache.get(strs); if (!c) { c = keyOf(strs); cache.set(strs, c); } return c; };
  const plain = (strs, vals) => { let s = strs[0]; for (let i = 0; i < vals.length; i++) s += String(vals[i]) + strs[i + 1]; return s; };
  const tv = v => (typeof v === 'string' && dict && HANGUL.test(v) && dict[v] !== undefined ? dict[v] : String(v));
  const LATIN = () => lang !== 'ko' && lang !== 'ja' && !lang.startsWith('zh');
  function fill(tr, c, vals) {
    let out = tr.replace(/⟨(\d+)⟩|\{(\d+)(?::([^{}]*))?\}/g, (m, k, i, pl) => {
      if (k != null) { const t = c.tags[+k]; if (!t) return ''; let n = t.at; const tag = t.text.replace(/\u0000/g, () => tv(vals[n++])); return HANGUL.test(tag) ? attrs(tag) : tag; }
      const v = vals[+i];
      if (pl != null) { const [one, many] = pl.split('|'), n = Number(v); return (n === 1 || (lang === 'fr' && n === 0)) ? one : (many != null ? many : one); }   // 프랑스어는 0도 단수
      return tv(v);
    });
    if (tr[0] === '{' && LATIN()) out = out.replace(/^[a-zà-ÿ]/, x => x.toUpperCase());   // 문장 첫머리 이름·말 대문자
    return out;
  }
  // 태그 속성 안의 글(title·alt·aria-label…): 속성 값만 따로 번역 (값 자리가 있으면 {0} 모양 키로 맞춰요)
  const attrs = tag => tag.replace(/(\s(?:title|alt|aria-label|placeholder|data-tip)=")([^"]*)"/g, (m, a, v) => (HANGUL.test(v) ? a + String(tr1(v)).replace(/"/g, '&quot;') + '"' : m));
  function TL(strs, ...vals) {
    if (!dict) return plain(strs, vals);
    const c = prep(strs), tr = dict[c.key];
    if (tr === undefined) {
      if (!HANGUL.test(c.key)) return fill(c.key, c, vals);   // 글은 없고 값·태그만(속성 안 글은 따로 번역)
      note(c.key); return plain(strs, vals.map(tv));
    }
    return fill(tr, c, vals);
  }
  function TS(s) {
    if (!dict || typeof s !== 'string') return s;
    let c = scache.get(s); if (!c) { c = keyOf([s]); scache.set(s, c); }
    const tr = dict[c.key];
    if (tr === undefined) { if (HANGUL.test(c.key)) { note(c.key); return s; } return HANGUL.test(s) ? fill(c.key, c, []) : s; }
    return fill(tr, c, []);
  }
  // 데이터 글 하나: 그대로 있으면 그것, 없으면 {0} 자리가 있는 키 모양으로 맞춰 봐요 (기술 노트 · 이름 같은 조합)
  let pats = null;
  function tr1(s) {
    if (!dict || typeof s !== 'string' || !HANGUL.test(s)) return s;
    if (dict[s] !== undefined) return dict[s];
    if (!pats) {
      pats = [];
      for (const k of Object.keys(dict)) if (k.includes('{0}') && !k.includes('⟨') && HANGUL.test(k)) {
        const parts = k.split(/\{\d+\}/), idx = (k.match(/\{(\d+)\}/g) || []).map(x => +x.slice(1, -1));
        const re = new RegExp('^' + parts.map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.+?)') + '$');
        pats.push({ re, idx, k });
      }
      pats.sort((a, b) => b.k.length - a.k.length);
    }
    for (const p of pats) { const m = s.match(p.re); if (m) { const vals = []; p.idx.forEach((ix, j) => { vals[ix] = tr1(m[j + 1]); }); return fill(dict[p.k], { tags: [] }, vals); } }
    note(s); return s;
  }
  // 경쟁전 서버가 한국어로 만든 전투 글·메시지 → 이 언어로. 키 모양({0}…)에 맞춰 보고, 값에 붙은 조사(은·는·이·가…)는 떼고 이름만 번역해요.
  // 값까지 다 번역된(한글이 안 남은) 모양을 고르고, 글자가 많은(구체적인) 키부터 봐요.
  let epats = null; const ecache = new Map();
  const JOSA = ['으로', '에게', '로', '은', '는', '이', '가', '을', '를', '과', '와', '의', '도'];
  function trVal(v, d) {
    if (!HANGUL.test(v)) return v;
    if (dict[v] !== undefined) return dict[v];
    for (const j of JOSA) if (v.length > j.length && v.endsWith(j)) { const b = v.slice(0, -j.length); if (dict[b] !== undefined) return dict[b]; }
    if (d > 2) return v;
    const t = trEv(v, d); if (!HANGUL.test(t)) return t;
    for (const j of JOSA) if (v.length > j.length && v.endsWith(j)) { const u = trEv(v.slice(0, -j.length), d); if (!HANGUL.test(u)) return u; }
    return t;
  }
  // 값 자리 나누기: 이름 안에도 '의'·빈칸이 있을 수 있어서 가능한 나눔을 모두(최대 24) 봐요
  function split(M, seps, acc, out) {
    if (out.length >= 24) return;
    if (!seps.length) { if (M) out.push(acc.concat([M])); return; }
    const sep = seps[0];
    for (let at = M.indexOf(sep, 1); at > 0 && out.length < 24; at = M.indexOf(sep, at + (sep ? 1 : 1))) split(M.slice(at + sep.length), seps.slice(1), acc.concat([M.slice(0, at)]), out);
  }
  function buildPats() {
    epats = { tail: new Map(), head: new Map(), mid: [], pre: [], maxT: 0, maxH: 0 };
    for (const k of Object.keys(dict)) {
      if (k.includes('⟨') || (!HANGUL.test(k) && !k.includes('{1}'))) continue;   // 한글 없는 키는 "{0} {1}!" 같은 조각 잇기만
      const parts = k.split(/\{\d+\}/), idx = (k.match(/\{(\d+)\}/g) || []).map(x => +x.slice(1, -1));
      if (!idx.length) { if (/: $/.test(k)) epats.pre.push(k); continue; }
      const lit = parts.join('').length; if (lit < 2) continue;   // "{0} {1}" 같은 글자 없는 모양은 아무 글에나 맞아서 빼요
      const p = { parts, idx, k, lit }, head = parts[0], tail = parts[parts.length - 1];
      if (tail) { (epats.tail.get(tail) || epats.tail.set(tail, []).get(tail)).push(p); epats.maxT = Math.max(epats.maxT, tail.length); }
      else if (head) { (epats.head.get(head) || epats.head.set(head, []).get(head)).push(p); epats.maxH = Math.max(epats.maxH, head.length); }
      else epats.mid.push(p);   // 앞뒤가 다 값 자리 ("{0}의 종소리 카운트 {1}")
    }
  }
  function trEv(s, d = 0) {
    if (!dict || typeof s !== 'string' || !HANGUL.test(s)) return s;
    if (dict[s] !== undefined) return dict[s];
    const ck = d + '\u0001' + s; if (ecache.has(ck)) return ecache.get(ck);
    if (!epats) buildPats();
    const cand = [];
    for (let L = 1; L <= Math.min(epats.maxT, s.length); L++) { const a = epats.tail.get(s.slice(s.length - L)); if (a) cand.push(...a); }
    for (let L = 1; L <= Math.min(epats.maxH, s.length); L++) { const a = epats.head.get(s.slice(0, L)); if (a) cand.push(...a); }
    for (const p of epats.mid) if (p.parts.every(x => s.includes(x))) cand.push(p);
    cand.sort((a, b) => b.lit - a.lit);
    let best = null;
    for (const p of cand) {
      const P = p.parts, head = P[0], tail = P[P.length - 1];
      if (s.length <= head.length + tail.length || !s.startsWith(head) || !s.endsWith(tail)) continue;
      const cs = []; split(s.slice(head.length, s.length - tail.length), P.slice(1, -1), [], cs);
      for (const caps of cs) {
        const vals = []; p.idx.forEach((ix, j) => { vals[ix] = trVal(caps[j], d + 1); });
        const out = fill(dict[p.k], { tags: [] }, vals);
        if (!HANGUL.test(out)) { ecache.set(ck, out); return out; }
        if (!best) best = out;
      }
    }
    for (const k of epats.pre) if (s.startsWith(k)) { const out = dict[k] + trEv(s.slice(k.length), d + 1); if (!HANGUL.test(out)) { ecache.set(ck, out); return out; } best = best || out; }
    const r = best || s; ecache.set(ck, r); return r;
  }
  // 데이터 표를 한 번에 바꿔요 (값만, 키는 그대로). 같은 물건은 한 번만
  function applyData(roots) {
    if (!dict) return;
    const seen = new WeakSet();
    const walk = o => {
      if (!o || typeof o !== 'object' || seen.has(o)) return; seen.add(o);
      if (Array.isArray(o)) { for (let i = 0; i < o.length; i++) { const v = o[i]; if (typeof v === 'string') o[i] = tr1(v); else walk(v); } return; }
      for (const k of Object.keys(o)) { const v = o[k]; if (typeof v === 'string') o[k] = tr1(v); else walk(v); }
    };
    roots.forEach(walk);
  }
  // 화면 틀의 글 (켤 때 한 번 + 필요하면 다시): 글 조각은 앞뒤 공백을 남기고 가운데만 바꿔요
  function applyDom(root) {
    if (!dict || typeof document === 'undefined') return;
    root = root || document.body;
    const w = document.createTreeWalker(root, 4);
    const nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
    for (const n of nodes) {
      const v = n.nodeValue; if (!HANGUL.test(v)) continue;
      const p = n.parentNode; if (p && (p.nodeName === 'SCRIPT' || p.nodeName === 'STYLE')) continue;
      const m = v.match(/^(\s*)([\s\S]*?)(\s*)$/);
      n.nodeValue = m[1] + TS(m[2]) + m[3];
    }
    for (const el of root.querySelectorAll('[aria-label],[title],[placeholder],[alt]')) for (const a of ['aria-label', 'title', 'placeholder', 'alt']) { const v = el.getAttribute(a); if (v && HANGUL.test(v)) el.setAttribute(a, TS(v)); }
  }
  function load(l, d) { lang = l; dict = l === 'ko' ? null : d; pats = null; epats = null; ecache.clear(); scache.clear(); }
  function pick() {
    try { const q = typeof location !== 'undefined' && location.search.match(/[?&]lang=([a-zA-Z-]+)/); if (q && (LANGS.some(x => x[0] === q[1]) || document.getElementById('i18n-' + q[1]))) return q[1]; } catch (e) {}   // (zz: 시험용 가짜 번역)
    try { const s = localStorage.getItem(KEY); if (s && LANGS.some(x => x[0] === s)) return s; } catch (e) {}
    try {
      if (navigator.webdriver) return 'ko';   // 자동 테스트는 한국어로
      for (const x of navigator.languages || [navigator.language || 'ko']) {
        const l = String(x).toLowerCase(), b = l.split('-')[0];
        if (b === 'ko') return 'ko';
        if (b === 'zh') return /hant|tw|hk|mo/.test(l) ? 'zh-Hant' : 'zh-Hans';   // 대만·홍콩·마카오는 번체
        const hit = LANGS.find(y => y[0].toLowerCase() === l) || LANGS.find(y => y[0].toLowerCase() === b) || LANGS.find(y => y[0].split('-')[0] === b);
        if (hit) return hit[0];
      }
    } catch (e) {}
    return 'ko';
  }
  // 브라우저: 켤 때 고른 언어의 번역을 <script type="application/json" id="i18n-xx"> 에서 읽어요
  if (typeof document !== 'undefined') {
    const l = pick();
    if (l !== 'ko') {
      try { const el = document.getElementById('i18n-' + l); if (el) load(l, JSON.parse(el.textContent)); } catch (e) { load('ko', null); }
    }
    try { document.documentElement.lang = lang; document.documentElement.dataset.lang = lang; } catch (e) {}
  }
  // 설정에서 언어 고르기: 저장하고 다시 켜요 (화면 전체를 새 언어로)
  function setLang(l) {
    if (!LANGS.some(x => x[0] === l)) return;
    try { if (typeof DotSafe !== 'undefined' && DotSafe.put) DotSafe.put(KEY, l); else localStorage.setItem(KEY, l); } catch (e) {}
    try { if (typeof DotSafe !== 'undefined' && DotSafe.reloadSoon) DotSafe.reloadSoon(); else location.reload(); } catch (e) {}
  }
  // 도구용: 태그 속성 안 한글 글의 키들 (값 자리는 그 속성 안에서 {0}부터)
  const attrKeys = strs => { const out = []; for (const t of keyOf(strs).tags) for (const m of t.text.matchAll(/\s(?:title|alt|aria-label|placeholder|data-tip)="([^"]*)"/g)) if (HANGUL.test(m[1])) { let i = 0; out.push(m[1].replace(/\u0000/g, () => '{' + i++ + '}')); } return out; };
  // 번역이 들어 있는 언어만 고를 수 있어요
  const avail = () => LANGS.filter(x => x[0] === 'ko' || (typeof document !== 'undefined' && document.getElementById('i18n-' + x[0])));
  const api = { LANGS, avail, KEY, TL, TS, tr: tr1, trEv: s => trEv(s), keyOf: strs => keyOf(strs).key, attrKeys, applyData, applyDom, load, setLang, missing, get lang() { return lang; }, get dict() { return dict; }, get ko() { return !dict; } };
  if (typeof globalThis !== 'undefined') { globalThis.TL = TL; globalThis.TS = TS; }
  return api;
})();
if (typeof module !== 'undefined') module.exports = I18N;
