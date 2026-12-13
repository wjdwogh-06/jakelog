// ===== 스프라이트: 컴퓨터 라인은 직접 찍은 도트, 나머지는 임시 자동 생성 =====
const SP = 32, OUTLINE = '#26232e';
const spriteCache = {};

function gridFromArt(key, recolor) {
  const pal = PC_ART.pal;
  return PC_ART.sprites[key].map(rows => rows.map(r => [...r].map(ch => ch === '.' ? null : (recolor && recolor[ch]) || pal[ch])));
}
function outlineGrid(g) {
  const o = g.map(r => r.slice());
  for (let y = 0; y < SP; y++) for (let x = 0; x < SP; x++) {
    if (g[y][x]) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => g[y + dy] && g[y + dy][x + dx] && g[y + dy][x + dx] !== OUTLINE)) o[y][x] = OUTLINE;
  }
  return o;
}
function genGrid(form, frame) {
  const line = form.line;
  const rng = mulberry32(9001 + line * 131);
  const shapes = ['round', 'box', 'drop', 'tall', 'wide'];
  const shape = shapes[Math.floor(rng() * shapes.length)];
  const belly = rng() < 0.6, eyeStyle = Math.floor(rng() * 4), wob = [];
  for (let i = 0; i < SP; i++) wob.push((rng() - 0.5) * 0.07);
  const L = LINES[line] || { kind: '1' };
  const sizes = { '3': [8, 10.5, 13], '2': [9, 12.5], '1': [12], 'L': [14] }[L.kind];
  const rx0 = sizes[form.stage] || 12;
  let rx = rx0, ry = rx0;
  if (shape === 'tall') { rx *= 0.8; ry *= 1.12; }
  if (shape === 'wide') { rx *= 1.12; ry *= 0.82; }
  ry = Math.min(ry, 13.5);
  const cy = 28.5 - ry, cx = 16;
  const [t1, t2] = form.types;
  const pal = TYPES[t1].pal, acc = TYPES[t2 || t1].pal;
  const g = Array.from({ length: SP }, () => Array(SP).fill(null));
  const inside = (x, y) => {
    const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
    let f;
    if (shape === 'box') f = Math.pow(dx ** 4 + dy ** 4, 0.25);
    else if (shape === 'drop') f = Math.sqrt(dx * dx * (1 - 0.6 * dy) + dy * dy);
    else f = Math.sqrt(dx * dx + dy * dy);
    return f < 1 + wob[y];
  };
  for (let y = 0; y < SP; y++) for (let x = 0; x < 16; x++) {
    if (!inside(x, y)) continue;
    const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
    let c = pal[1];
    if (dx + dy < -0.85) c = pal[0];
    if (dy > 0.62 || dx < -0.82) c = pal[2];
    if (belly && dx * dx / 0.3 + (dy - 0.38) ** 2 / 0.22 < 1) c = '#fff1dc';
    g[y][x] = c; g[y][31 - x] = c;
  }
  // 위쪽 끝 찾기
  let top = 0; while (top < SP && !g[top][16]) top++;
  const put = (x, y, c) => { if (x >= 0 && x < SP && y >= 0 && y < SP) g[y][x] = c; };
  const sym = (x, y, c) => { put(x, y, c); put(31 - x, y, c); };
  const st = form.stage;
  // 타입별 머리 장식
  const feat = t2 && rng() < 0.5 ? t2 : t1;
  const fp = TYPES[feat].pal;
  if (feat === 'fire') {
    const n = 1 + st;
    for (let i = 0; i < n; i++) {
      const fx = 16 + (i - (n - 1) / 2) * 4, h = 3 + st + (i === Math.floor(n / 2) ? 1 : 0);
      for (let k = 0; k < h; k++) { put(Math.round(fx), top - k, k > h - 2 ? '#ffe45c' : fp[1]); if (k < h - 1) put(Math.round(fx) - 1, top - k + 1, fp[0]); }
    }
  } else if (feat === 'water') {
    for (let k = 0; k < 3 + st; k++) { put(16, top - k, fp[k < 2 ? 1 : 0]); if (k < 2 + st) put(15, top - k, fp[1]); }
    put(15, top - 1, '#ffffff');
  } else if (feat === 'leaf') {
    for (let k = 0; k < 2 + st; k++) put(16, top - k, '#3c7a2c');
    const ly = top - 1 - st;
    for (let k = 1; k <= 2 + st; k++) { put(16 - k, ly - (k > 1 ? 1 : 0), fp[k > 1 ? 0 : 1]); put(16 + k, ly - (k > 2 ? 1 : 0), fp[1]); }
  } else if (feat === 'elec') {
    sym(12, top, '#5d5c6a'); sym(11, top - 1, '#5d5c6a'); sym(10, top - 2 - st, fp[0]); sym(10, top - 2, '#ffe45c');
    if (st > 0) { put(16, top - 1, fp[1]); put(17, top - 2, fp[1]); put(16, top - 3, fp[0]); }
  } else if (feat === 'ice') {
    for (let x = 16 - Math.round(rx * 0.6); x <= 16 + Math.round(rx * 0.6); x++) { let y = top; while (y < SP && !g[y][x]) y++; put(x, y, '#fffaf0'); if ((x * 7) % 3 === 0) put(x, y + 1, '#fffaf0'); }
    put(16, top - 1, '#e0344c'); put(17, top - 1, '#e0344c'); put(16, top - 2, '#e0344c'); put(17, top - 2, '#ff8a9a'); put(17, top - 3, '#3c7a2c');
  } else if (feat === 'shadow') {
    for (let k = 0; k < 2 + st; k++) { sym(11 - Math.floor(k / 2), top + 1 - k, k === 1 + st ? fp[0] : fp[2]); }
  }
  // 전설 왕관
  if (L.kind === 'L') { for (let x = 12; x <= 19; x++) put(x, top - 1, '#f2c230'); [12, 15, 16, 19].forEach(x => put(x, top - 2, '#f2c230')); put(15, top - 1, '#e0344c'); }
  // 팔
  if (st > 0 || L.kind !== '3') {
    const ay = Math.round(cy + ry * 0.25);
    let ax = 0; while (ax < 16 && !g[ay][ax]) ax++;
    sym(ax - 1, ay, pal[2]); sym(ax - 2, ay + 1, pal[2]);
  }
  // 발
  const fx = Math.round(rx * 0.45);
  for (const x of [16 - fx - 1, 16 - fx, 15 + fx, 16 + fx]) { put(x, 29, pal[2]); put(x, 30, OUTLINE === 0 ? null : '#3a3944'); }
  // 눈
  const ey = Math.round(cy - ry * 0.12), ex = Math.max(2, Math.round(rx * 0.38));
  const eL = 16 - ex - 1, eR = 15 + ex;
  if (frame === 1) { for (const x of [eL - 1, eL, eR, eR + 1]) put(x, ey + 1, '#1a1622'); }
  else {
    for (const x0 of [eL - 1, eR]) { put(x0, ey, '#ffffff'); put(x0 + 1, ey, '#ffffff'); put(x0, ey + 1, '#ffffff'); put(x0 + 1, ey + 1, '#ffffff'); }
    put(eL, ey + 1, '#1a1622'); put(eR, ey + 1, '#1a1622');
  }
  if (eyeStyle === 1) { put(eL - 1, ey - 2, '#1a1622'); put(eL, ey - 1, '#1a1622'); put(eR + 1, ey - 2, '#1a1622'); put(eR, ey - 1, '#1a1622'); }
  if (eyeStyle === 2) { put(eL - 1, ey - 1, '#1a1622'); put(eR + 1, ey - 1, '#1a1622'); }
  // 입
  const my = ey + 3;
  if (eyeStyle === 3) { put(15, my, '#1a1622'); put(16, my, '#1a1622'); put(15, my + 1, '#c0414f'); put(16, my + 1, '#c0414f'); }
  else if (eyeStyle === 1) { put(14, my + 1, '#1a1622'); put(15, my, '#1a1622'); put(16, my, '#1a1622'); put(17, my + 1, '#1a1622'); }
  else { put(14, my, '#1a1622'); put(15, my + 1, '#1a1622'); put(16, my + 1, '#1a1622'); put(17, my, '#1a1622'); }
  return outlineGrid(g);
}
const BOSS_RECOLOR = { c: '#3b3a4e', C: '#2a2938', D: '#22212e', w: '#55546c', s: '#1d4fd8', S: '#2f6cf0', g: '#bcd4ff', e: '#ffffff', b: '#1d4fd8', B: '#16379a' };
// 직접 그린 PNG 캐릭터 (96×96) → 색 격자
function gridFromChar(key) {
  const a = CHAR_ART[key];
  return a.rows.map(r => [...r].map(ch => ch === '.' ? null : a.pal['0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ!#$%&()*+,-/:;<=>?@[]^_{|}~'.indexOf(ch)]));
}
function gridsFor(formId) {
  const f = FORMS[formId];
  if (f.img && typeof CHAR_ART !== 'undefined' && CHAR_ART[f.img]) { const g = gridFromChar(f.img); return [g, g]; }
  if (formId === 'boss') return gridFromArt('pc3', BOSS_RECOLOR);
  if (f.art && PC_ART.sprites[f.art]) return gridFromArt(f.art);
  return [genGrid(f, 0), genGrid(f, 1)];
}
// ---------- 색이 다른 형태 (관상용) ----------
// 윤곽선·흰색·회색은 그대로 두고 색이 있는 부분만 색상환을 돌린다
function hexToHsl(h) {
  const r = parseInt(h.slice(1, 3), 16) / 255, g = parseInt(h.slice(3, 5), 16) / 255, b = parseInt(h.slice(5, 7), 16) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const hh = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [hh * 60, s, l];
}
function hslToHex(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [r, g, b].map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
}
const SHINY_SHIFT = [150, 200, 120, 240, 170, 210];   // 캐릭터마다 색상환을 돌리는 정도 (라인 번호로 고름)
// 이로치(색이 다른 모습): 캐릭터마다 색상환을 돌려요. 눈·흰색·검은 테두리·회색은 그대로.
// 사람 살색(얼굴·손)은 그대로 둬서 얼굴이 초록·파랑이 되지 않게 해요:
//  A = 살색(밝은 살구색), B = 살색 옆 아주 밝은 크림색(이·하이라이트).
//  A가 그림의 작은 부분(25% 미만)일 때만 지키고, B는 사람 캐릭터에서 조금(10% 미만) 쓸 때만 지켜요.
//  털이 주황·갈색인 동물이나 온몸이 크림색인 토끼는 그대로 색이 바뀌어요.
const shinyRGB = h => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16) / 255);
function shinyClass(c) {
  const [h, , l] = hexToHsl(c), v = shinyRGB(c), ch = Math.max(...v) - Math.min(...v);
  if (h >= 14 && h <= 32 && l >= 0.7 && l <= 0.87 && ch >= 0.25 && ch <= 0.52) return 'A';
  if (h >= 22 && h <= 46 && l >= 0.86 && ch <= 0.3) return 'B';
  return '';
}
function shinyKeep(g) {
  let a = 0, b = 0, all = 0;
  for (const r of g) for (const c of r) if (c) { all++; const k = shinyClass(c); if (k === 'A') a++; else if (k === 'B') b++; }
  const keepA = a > 0 && a / all < 0.25;
  return { A: keepA, B: keepA && b / all < 0.1 };
}
function shinyGrid(g, line, keep = { A: false, B: false }) {
  const deg = SHINY_SHIFT[Math.abs(line) % SHINY_SHIFT.length], memo = {};
  return g.map(r => r.map(c => {
    if (!c) return c;
    if (memo[c]) return memo[c];
    const [h, s, l] = hexToHsl(c), k = shinyClass(c);
    if (s < 0.15 || l < 0.16 || l > 0.94 || (k && keep[k])) return (memo[c] = c);
    return (memo[c] = hslToHex((h + deg) % 360, Math.min(1, s * 1.08), l));
  }));
}
function toCanvas(grid, mode) {
  const N = grid.length;
  const c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d');
  for (let y = 0; y < N; y++) for (let i = 0; i < N; i++) {
    const col = grid[y][i]; if (!col) continue;
    x.fillStyle = mode === 'white' ? '#ffffff' : mode === 'black' ? '#1a1622' : col;
    x.fillRect(i, y, 1, 1);
  }
  return c;
}
function sprite(formId, shiny) {
  const key = formId + (shiny ? '*' : '');
  if (!spriteCache[key]) {
    let gs = gridsFor(formId);
    if (shiny) { const keep = shinyKeep(gs[0]); gs = gs.map(g => shinyGrid(g, FORMS[formId].line, keep)); }
    spriteCache[key] = { frames: gs.map(g => toCanvas(g)), white: toCanvas(gs[0], 'white'), url: null, blackUrl: null, size: gs[0].length };
  }
  return spriteCache[key];
}
// 큰 그림은 내용이 있는 부분만 정사각형으로 잘라서 (목록·카드에서 작아 보이지 않게)
function cropSquare(c, size) {
  if (c.width <= SP) return c;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const n = size || Math.max(x1 - x0, y1 - y0) + 3, o = document.createElement('canvas'); o.width = o.height = n;   // size: 여백만 늘린 크기
  o.getContext('2d').drawImage(c, Math.round((x0 + x1) / 2 - n / 2), y1 + 2 - n, n, n, 0, 0, n, n);
  return o;
}
function spriteURL(formId, black, shiny) {
  const s = sprite(formId, shiny);
  if (black) return s.blackUrl || (s.blackUrl = cropSquare(toCanvas(gridsFor(formId)[0], 'black')).toDataURL());
  return s.url || (s.url = cropSquare(s.frames[0]).toDataURL());
}

// ---------- 움직임 프레임 (src/anim.js · src/rigs.js) ----------
// 리그가 있는 그림은 대기 36장과 동작(공격·기술·맞기·쓰러짐·승리)을 처음 쓸 때 한 장씩 만들어 둬요
const rigCache = {}, RIG_FX = new Set(['#ffffff', '#ffe28a', '#ffb347', '#fff3b0', '#8a8070', '#c8bca4']);   // 이펙트 색은 이로치여도 그대로
function rigFor(formId, shiny) {
  const f = FORMS[formId];
  if (!f || !f.img || typeof RIGS === 'undefined' || !RIGS[f.img] || typeof CHAR_ART === 'undefined' || !CHAR_ART[f.img]) return null;
  const key = formId + (shiny ? '*' : '');
  if (!rigCache[key]) {
    const g = gridFromChar(f.img);
    const mana = (f.types || []).filter(t => t !== 'normal')[0] || 'normal';
    rigCache[key] = { P: rigPrep(RIGS[f.img], g, mana), line: f.line, keep: shiny ? shinyKeep(g) : null, rgb: [], idle: new Array(IDLE_LEN).fill(null), mot: {} };
  }
  return rigCache[key];
}
function rigRGB(R, v) {
  if (R.rgb[v]) return R.rgb[v];
  let h = R.P.pal[v];
  if (R.keep && !RIG_FX.has(h) && !R.P.fxSet.has(v)) h = shinyGrid([[h]], R.line, R.keep)[0][0];
  return (R.rgb[v] = hexRGB(h));
}
function rigCanvas(R, fr, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'), img = x.createImageData(w, h), d = img.data;
  for (let i = 0; i < fr.length; i++) { const v = fr[i]; if (!v) continue; const q = rigRGB(R, v), o = i * 4; d[o] = q[0]; d[o + 1] = q[1]; d[o + 2] = q[2]; d[o + 3] = 255; }
  x.putImageData(img, 0, 0);
  return c;
}
function rigIdle(R, i) { return R.idle[i] || (R.idle[i] = rigCanvas(R, idleFrame(R.P, i), R.P.N, R.P.N)); }
// mana: 효과 색 속성 (기술 속성). 같은 동작도 속성마다 따로 만들어 둠
function rigMotion(R, name, mana) {
  const key = mana ? name + ':' + mana : name;
  if (R.mot[key] !== undefined) return R.mot[key];
  const M = motionFrames(R.P, name, mana);
  return (R.mot[key] = M && { ms: M.ms, hit: M.hit, frames: M.frames.map(fr => rigCanvas(R, fr, MOT.W, MOT.H)) });
}
const rgbMemo = {};
function hexRGB(h) { return rgbMemo[h] || (rgbMemo[h] = [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]); }
// 목록용으로 잘라낸 그림의 한 변 길이 (그림 칸 수), 여백을 size 칸으로 늘려 자른 그림
function cropSize(s) { if (!s.cropN) s.cropN = cropSquare(s.frames[0]).width; return s.cropN; }
function spritePadURL(formId, size) { const s = sprite(formId); s.pads = s.pads || {}; return s.pads[size] || (s.pads[size] = cropSquare(s.frames[0], size).toDataURL()); }
