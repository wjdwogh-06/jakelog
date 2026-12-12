// ===== 전투 배경: 지역마다 손으로 찍은 느낌의 도트 장면을 코드로 그린다 =====
const C = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const hash1 = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const hash2 = (x, y, s) => hash1(x * 157.31 + y * 311.7 + s * 71.9);
function vnoise(x, s) { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash1(i + s * 57.3) * (1 - u) + hash1(i + 1 + s * 57.3) * u; }
function vnoise2(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
}
const fbm = (x, s, o = 3) => { let v = 0, a = 0.5, f = 1; for (let k = 0; k < o; k++) { v += a * vnoise(x * f, s + k * 13); a *= 0.5; f *= 2; } return v / (1 - Math.pow(0.5, o)); };

function raster(W, H) {
  const img = new ImageData(W, H), d = img.data;
  const ok = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const R = {
    W, H, img,
    set(x, y, c) { x |= 0; y |= 0; if (!ok(x, y)) return; const i = (y * W + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; },
    get(x, y) { const i = (y * W + x) * 4; return [d[i], d[i + 1], d[i + 2]]; },
    has(x, y) { return ok(x, y) && d[(y * W + x) * 4 + 3] > 0; },
    blend(x, y, c, a) { x |= 0; y |= 0; if (!ok(x, y)) return; const i = (y * W + x) * 4; if (!d[i + 3]) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; return; } d[i] += (c[0] - d[i]) * a; d[i + 1] += (c[1] - d[i + 1]) * a; d[i + 2] += (c[2] - d[i + 2]) * a; },
    rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) R.set(x + i, y + j, c); },
    disc(cx, cy, r, c) { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) R.set(cx + x, cy + y, c); },
    line(x0, y0, x1, y1, c) { x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0; const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy; for (;;) { R.set(x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } } },
  };
  return R;
}
// 색 띠 사이에만 디더를 넣는 계단식 그라데이션
function bandPick(cols, x, y, t) {
  const n = cols.length - 1, u = Math.max(0, Math.min(0.9999, t)) * n, i = Math.floor(u), f = u - i;
  if (i >= n) return cols[n];
  if (f < 0.3) return cols[i]; if (f > 0.7) return cols[i + 1];
  return dither(x, y, (f - 0.3) / 0.4) ? cols[i + 1] : cols[i];
}
function vgrad(R, y0, y1, hexes, x0 = 0, x1 = R.W) { const cols = hexes.map(C); for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) R.set(x, y, bandPick(cols, x, y, (y - y0) / Math.max(1, y1 - y0 - 1))); }
// 둥근 덩어리(구름·나무 수관)를 빛 방향(왼쪽 위)으로 음영
function blob(R, parts, pal, opt = {}) {
  const P = pal.map(C), flat = opt.flatBottom;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  parts.forEach(p => { x0 = Math.min(x0, p.x - p.r); x1 = Math.max(x1, p.x + p.r); y0 = Math.min(y0, p.y - p.r); y1 = Math.max(y1, p.y + p.r); });
  for (let y = Math.floor(y0); y <= y1; y++) for (let x = Math.floor(x0); x <= x1; x++) {
    if (flat != null && y > flat) continue;
    let best = null, bd = -1;
    for (const p of parts) { const dx = x + 0.5 - p.x, dy = y + 0.5 - p.y, dd = p.r * p.r - (dx * dx + dy * dy); if (dd >= 0 && dd / (p.r * p.r) > bd) { bd = dd / (p.r * p.r); best = { nx: dx / p.r, ny: dy / p.r }; } }
    if (!best) continue;
    let lit = -best.nx * 0.55 - best.ny * 0.85 + (opt.lift || 0);
    if (flat != null) lit -= Math.max(0, (y - (flat - 3))) * 0.25;
    const lv = [0.42, -0.05, -0.5];
    let k = lit > lv[0] ? 0 : lit > lv[1] ? 1 : lit > lv[2] ? 2 : 3;
    if (k < 3 && Math.abs(lit - lv[k]) < 0.08 && dither(x, y, 0.5)) k++;
    k = Math.min(k, P.length - 1);
    R.set(x, y, P[k]);
  }
}
// 노이즈 능선 (산·언덕) — 왼쪽 위 빛, 오른쪽 경사면 그늘
function ridge(R, base, amp, scale, seed, col, shade, rim, opt = {}) {
  const c = C(col), s = C(shade), r = C(rim), snow = opt.snow ? C(opt.snow) : null;
  const h = x => fbm(x / scale, seed, 3) * amp + (opt.lift || 0);
  for (let x = 0; x < R.W; x++) {
    const top = Math.round(base - h(x)), slope = h(x + 1) - h(x - 1);
    for (let y = Math.max(0, top); y < base; y++) {
      const depth = y - top;
      let px = c;
      if (slope < -0.15 && depth < 4 + Math.abs(slope) * 6 && !(depth > 2 && dither(x, y, 0.5))) px = s;
      if (snow && top < opt.snowLine && y < opt.snowLine + vnoise(x / 3, seed + 9) * 4 - 1) px = slope < -0.2 ? C(opt.snowShade || opt.snow) : snow;
      R.set(x, y, px);
    }
    if (slope >= -0.1) R.set(x, top, r);
  }
}
function hazeBand(R, y0, y1, col, maxA) { const c = C(col); for (let y = y0; y < y1; y++) { const a = maxA * (1 - Math.abs((y - (y0 + y1) / 2) / ((y1 - y0) / 2))); for (let x = 0; x < R.W; x++) if (dither(x, y, a * 1.6)) R.blend(x, y, c, 0.5); } }
function vignette(R, col, strength) {
  const c = C(col), cx0 = R.W / 2, cy0 = R.H * 0.45;
  for (let y = 0; y < R.H; y++) for (let x = 0; x < R.W; x++) {
    const dx = (x - cx0) / (R.W * 0.62), dy = (y - cy0) / (R.H * 0.62), d = Math.sqrt(dx * dx + dy * dy);
    const a = Math.max(0, d - 0.62) * strength;
    if (a > 0 && dither(x, y, Math.min(1, a * 2.2))) R.blend(x, y, c, 0.35);
  }
}
// 원근 바닥 타일
function perspFloor(R, hz, colA, colB, opt = {}) {
  const A = C(colA), B = C(colB), fog = C(opt.fog || colB), H = R.H, W = R.W;
  const rows = H - hz, tilePx = opt.tile || 26, rowPx = opt.row || 12;
  const kA = rows / tilePx, kB = rows * rows / rowPx;
  for (let y = hz; y < H; y++) {
    const dy = y - hz + 1, v = kB / dy, t = dy / rows;
    for (let x = 0; x < W; x++) {
      const u = (x - W / 2) / dy * kA;
      let c = ((Math.floor(u) + Math.floor(v)) & 1) ? A : B;
      const gu = Math.abs(u - Math.round(u)) * dy / kA, gv = Math.abs(v - Math.round(v)) * dy * dy / kB;
      if (opt.grout && (gu < 0.6 || gv < 0.6) && t > 0.12) c = C(opt.grout);
      R.set(x, y, c);
      if (t < 0.3 && dither(x, y, (0.3 - t) / 0.3)) R.blend(x, y, fog, 0.6);
    }
  }
}
// 몬스터 발판: 위는 표면, 옆은 두께, 아래는 그림자
function stand(R, cx, cy, rx, ry, st) {
  const top = C(st.top), hi = C(st.hi), rim = C(st.rim), side = st.side ? C(st.side) : null, side2 = st.side2 ? C(st.side2) : side, th = st.th || 0;
  for (let y = -ry - 1; y <= ry + th + 3; y++) for (let x = -rx - 2; x <= rx + 2; x++) {
    const d = (x / (rx + 1)) ** 2 + ((y - th - 1) / (ry + 1)) ** 2;
    if (d <= 1 && dither(cx + x, cy + y, 0.55)) R.blend(cx + x, cy + y, [10, 8, 20], 0.35);
  }
  if (side) for (let x = -rx; x <= rx; x++) {
    const yb = Math.round(ry * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2)));
    for (let k = 0; k <= th; k++) R.set(cx + x, cy + yb + k, k === th || x / rx > 0.55 ? side2 : side);
  }
  for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
    const d = (x / rx) ** 2 + (y / ry) ** 2;
    if (d > 1) continue;
    let c = top;
    if (st.pattern) c = st.pattern(x, y, d) || c;
    if (d > 0.72) c = rim;
    else if (x / rx + y / ry * 1.2 < -0.55 && !(d > 0.5 && dither(cx + x, cy + y, 0.5))) c = hi;
    R.set(cx + x, cy + y, c);
  }
  if (st.after) st.after(R, cx, cy, rx, ry);
}
function tuft(R, x, y, h, dark, light) { const d = C(dark), l = C(light); R.set(x, y, d); for (let k = 1; k < h; k++) { R.set(x - (k > 1 ? 1 : 0), y - k, k === h - 1 ? l : d); if (h > 2) R.set(x + Math.min(k, 2), y - k + (k > 1 ? 1 : 0), k === h - 1 ? l : d); } }
function treeRound(R, x, y, r, pal, trunk) {
  if (trunk) { R.rect(x - 1, y - r, 2, r + 1, C(trunk)); R.set(x - 1, y - r, C(pal[3] || trunk)); }
  blob(R, [{ x: x, y: y - r * 1.4, r }, { x: x - r * 0.6, y: y - r * 1.1, r: r * 0.7 }, { x: x + r * 0.65, y: y - r * 1.05, r: r * 0.68 }, { x: x + r * 0.1, y: y - r * 2, r: r * 0.6 }], pal);
}
function cloudCanvas(w, seed, pal) {
  const h = Math.round(w * 0.45), R = raster(w + 4, h + 4), rng = mulberry32(seed);
  const parts = [], n = 4 + Math.floor(w / 10);
  for (let i = 0; i < n; i++) { const t = i / (n - 1); parts.push({ x: 3 + t * (w - 4), y: h - 2 - Math.sin(t * Math.PI) * h * 0.55 * (0.6 + rng() * 0.5), r: (0.18 + Math.sin(t * Math.PI) * 0.22) * w * (0.8 + rng() * 0.3) }); }
  blob(R, parts, pal, { flatBottom: h + 1 });
  const c = document.createElement('canvas'); c.width = R.W; c.height = R.H; c.getContext('2d').putImageData(R.img, 0, 0); return c;
}
const glowCache = {};
function glowSprite(col, r) {
  const key = col + r; if (glowCache[key]) return glowCache[key];
  const c = document.createElement('canvas'); c.width = c.height = r * 2 + 1;
  const g = c.getContext('2d'); g.fillStyle = col;
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const d = Math.sqrt(x * x + y * y) / r; if (d < 1 && dither(x + r, y + r, Math.pow(1 - d, 1.6) * 0.9)) g.fillRect(x + r, y + r, 1, 1); }
  return glowCache[key] = c;
}
const toCanvasR = R => { const c = document.createElement('canvas'); c.width = R.W; c.height = R.H; c.getContext('2d').putImageData(R.img, 0, 0); return c; };

// ---------- 지역별 장면 ----------
const SCENES = {
  // 광산 마을: 해 질 녘, 바위 절벽의 갱도 입구(안쪽 불빛), 레일과 광차, 나무 권양탑, 불 켜진 집들, 진흙길과 웅덩이, 등불
  mine(R, F, W, H, L, rng, A) {
    const hz = L.hz;
    vgrad(R, 0, hz + 2, ['#0e1222', '#141a2e', '#1b2138', '#252a43', '#34364e', '#4d4256', '#6e5052', '#8a6050']);
    for (let i = 0; i < 30; i++) { const x = Math.floor(rng() * W), y = Math.floor(rng() * hz * 0.42); R.set(x, y, C(i % 5 ? '#4a5478' : '#c9d0ee')); }
    for (let k = 0; k < 3; k++) {   // 낮게 깔린 구름 띠
      const y0 = Math.round(hz * (0.14 + k * 0.15));
      for (let x = 0; x < W; x++) { const th = Math.round(fbm(x / 16 + k * 7, 40 + k, 3) * 7 - 2); for (let y = 0; y < th; y++) if (dither(x, y0 + y, 0.6)) R.blend(x, y0 + y, C(k === 2 ? '#6a4e56' : k ? '#3a3a56' : '#262c48'), 0.75); }
    }
    ridge(R, hz - 2, hz * 0.4, 22, 51, '#252b40', '#1e2336', '#3a405a');
    hazeBand(R, hz - 18, hz + 2, '#6a5058', 0.55);
    // 왼쪽 바위 절벽
    const cliffTop = x => Math.round(hz * 0.28 + Math.pow(Math.max(0, x - 18) / 84, 1.5) * hz * 0.74 + (fbm(x / 7, 61, 3) - 0.5) * 9);
    for (let x = 0; x < W; x++) {
      const top = cliffTop(x); if (top >= hz + 1) continue;
      for (let y = top; y < hz + 2; y++) {
        const strata = Math.floor((y + Math.round(fbm(x / 9, 62) * 7)) / 5) % 3, n = vnoise2(x / 4, y / 3, 63);
        let c = ['#3a3442', '#332e3c', '#2b2733'][strata];
        if (n > 0.7 && dither(x, y, 0.6)) c = '#4a4252'; else if (n < 0.22) c = '#221f29';
        if (x - 18 > 0 && y - top < 2) c = '#5e556c';
        R.set(x, y, C(c));
      }
    }
    // 나무 권양탑 (갱도 위)
    const hf = Math.round(W * 0.43), hb = cliffTop(hf) + 2, ht = hb - 30;
    const wood = C('#2e2420'), woodL = C('#5e4a38');
    R.line(hf - 9, hb, hf - 1, ht + 4, wood); R.line(hf - 8, hb, hf, ht + 4, woodL); R.line(hf + 9, hb, hf + 1, ht + 4, wood); R.line(hf + 8, hb, hf + 1, ht + 5, wood);
    for (let k = 0; k < 3; k++) { const y = hb - 7 - k * 8, w = 8 - k * 2.4; R.line(hf - w, y, hf + w, y, wood); R.line(hf - w, y, hf + w - 2, y - 7, wood); }
    for (let a = 0; a < 40; a++) { const an = a / 40 * Math.PI * 2; R.set(Math.round(hf + Math.cos(an) * 5), Math.round(ht + 3 + Math.sin(an) * 5), a < 12 ? woodL : wood); }
    R.line(hf - 5, ht + 3, hf + 5, ht + 3, wood); R.line(hf, ht - 2, hf, ht + 8, wood);
    // 갱도 입구 (나무 틀 + 안쪽 불빛)
    const ex = Math.round(W * 0.2), ew = 20, eb = hz + 2, et = eb - 24;
    for (let y = et; y <= eb; y++) for (let x = ex - ew / 2; x <= ex + ew / 2; x++) {
      const g = Math.max(0, 1 - Math.hypot((x - ex) / (ew * 0.42), (eb - y) / 16));
      R.set(x, y, C(dither(x, y, g * 0.95) ? (g > 0.6 ? '#d9853e' : g > 0.35 ? '#8a4a2c' : '#3a2220') : '#0b0910'));
    }
    const beam = (x, y, w, h) => { R.rect(x, y, w, h, C('#5a3a24')); R.rect(x, y, 1, h, C('#7e5636')); R.rect(x + w - 1, y, 1, h, C('#3a2416')); };
    beam(ex - ew / 2 - 4, et - 1, 4, eb - et + 2); beam(ex + ew / 2 + 1, et - 1, 4, eb - et + 2);
    R.rect(ex - ew / 2 - 7, et - 5, ew + 15, 5, C('#5a3a24')); R.rect(ex - ew / 2 - 7, et - 5, ew + 15, 1, C('#8a6040')); R.rect(ex - ew / 2 - 7, et - 1, ew + 15, 1, C('#2e1c12'));
    R.line(ex - ew / 2, et, ex - ew / 2 + 5, et + 5, C('#4a3020')); R.line(ex + ew / 2, et, ex + ew / 2 - 5, et + 5, C('#4a3020'));
    R.rect(ex - 5, et - 11, 10, 6, C('#6e4a2e')); R.rect(ex - 4, et - 10, 8, 4, C('#8a6040')); R.rect(ex - 3, et - 9, 2, 1, C('#3a2416')); R.rect(ex + 1, et - 9, 2, 1, C('#3a2416'));   // 작은 표지판
    A.mineGlow = { x: ex, y: eb - 6 };
    A.lamps = [{ x: ex, y: et + 4, hang: 1 }];
    // 오른쪽 마을: 뒷줄 → 앞줄
    A.chim = []; A.wins = [];
    const house = (x0, w, h, roof, base, front) => {
      const wall = front ? '#3c3036' : '#2c252c', beamC = front ? '#211a1f' : '#1c171c', roofC = front ? '#211e2c' : '#1a1824', rimC = front ? '#4a4458' : '#34303f';
      R.rect(x0, base - h, w, h, C(wall));
      for (let x = x0; x < x0 + w; x += 5) R.rect(x, base - h, 1, h, C(beamC));
      R.rect(x0, base - Math.round(h * 0.5), w, 1, C(beamC));
      for (let j = 0; j <= roof; j++) { const half = Math.round((w / 2 + 2) * (j / roof)); R.rect(Math.round(x0 + w / 2 - half), base - h - roof + j, half * 2, 1, C(roofC)); R.set(Math.round(x0 + w / 2 - half), base - h - roof + j, C(rimC)); }
      const chx = x0 + Math.round(w * 0.7); R.rect(chx, base - h - roof + 1, 3, Math.round(roof * 0.6), C(beamC)); A.chim.push({ x: chx + 1, y: base - h - roof });
      for (let k = 0; k < Math.floor(w / 8); k++) { const wx = x0 + 3 + k * 8, wy = base - h + 3; if (rng() < 0.2) continue; R.rect(wx, wy, 3, 4, C('#ffcf6a')); R.rect(wx, wy + 2, 3, 2, C('#f29a3a')); R.rect(wx + 1, wy, 1, 4, C(beamC)); A.wins.push({ x: wx + 1, y: wy + 2 }); for (let yy = -3; yy <= 6; yy++) for (let xx = -3; xx <= 5; xx++) if (!(xx >= 0 && xx < 3 && yy >= 0 && yy < 4) && dither(wx + xx, wy + yy, 0.18)) R.blend(wx + xx, wy + yy, C('#ffb347'), 0.35); }
      if (front) { const dx = x0 + Math.round(w * 0.3); R.rect(dx, base - 7, 4, 7, C('#1a1418')); }
    };
    const xr = Math.round(W * 0.55);
    [[0.04, 16, 12, 8], [0.2, 14, 10, 8], [0.36, 18, 13, 9]].forEach(([fx, w, h, r]) => house(xr + Math.round((W - xr) * fx * 2.2), w, h, r, hz - 2, false));
    R.rect(Math.round(W * 0.86), hz - 34, 7, 32, C('#2c252c')); for (let j = 0; j <= 10; j++) R.rect(Math.round(W * 0.86) + 3 - Math.round(j * 0.45), hz - 44 + j, Math.round(j * 0.9) + 1, 1, C('#1a1824'));   // 종탑
    R.rect(Math.round(W * 0.86) + 2, hz - 28, 3, 4, C('#ffcf6a')); A.wins.push({ x: Math.round(W * 0.86) + 3, y: hz - 26 });
    [[0, 20, 15, 10], [0.3, 16, 12, 9], [0.62, 22, 17, 11]].forEach(([fx, w, h, r]) => house(xr + 4 + Math.round((W - xr - 22) * fx), w, h, r, hz + 3, true));
    // 진흙 땅
    const gcols = ['#2a2321', '#30282a', '#372d2a', '#3e332e', '#463a32', '#4e4036'].map(C);
    for (let y = hz + 3; y < H; y++) { const t = (y - hz) / (H - hz); for (let x = 0; x < W; x++) {
      let c = bandPick(gcols, x, y, Math.pow(t, 0.8));
      const n = vnoise2(x / (8 + t * 10), (y - hz) / (2 + t * 6), 71);
      if (n > 0.7 && dither(x, y, 0.5)) c = C('#584a3e'); else if (n < 0.24 && dither(x, y, 0.5)) c = C('#221c1b');
      R.set(x, y, c);
    } }
    // 마을에서 내려오는 진흙길 + 바퀴 자국
    for (let y = hz + 3; y < H; y++) { const t = (y - hz) / (H - hz), cx0 = W * 0.7 - t * W * 0.12 + Math.sin(t * 2.6) * W * 0.06, hw = 3 + Math.pow(t, 1.25) * W * 0.17;
      for (let x = Math.floor(cx0 - hw); x <= cx0 + hw; x++) { const e = Math.abs(x - cx0) / hw; let c = e > 0.85 ? '#3a2f29' : dither(x, y, 0.2) ? '#5e4d3e' : '#544537'; if (Math.abs(e - 0.45) < 0.06) c = '#3e3229'; R.set(x, y, C(c)); }
      if (rng() < t * 0.6) R.set(Math.round(cx0 + (rng() - 0.5) * hw * 1.6), y, C('#6e5e4c'));
    }
    // 레일: 자갈 바닥 → 침목 → 레일
    const railX = y => ex + (y - eb) * 0.42, gauge = y => 3 + (y - eb) * 0.16;
    for (let y = eb + 1; y < H; y++) {
      const cx0 = railX(y), gw = gauge(y);
      for (let x = Math.round(cx0 - gw - 3); x <= cx0 + gw + 3; x++) R.set(x, y, C(dither(x, y, 0.35) ? '#4a4246' : hash2(x, y, 3) > 0.8 ? '#5e5660' : '#3a3438'));
      if ((y - eb) % Math.max(2, Math.round(2 + (y - eb) * 0.09)) === 0) R.rect(Math.round(cx0 - gw - 2), y, Math.round(gw * 2 + 5), 1 + Math.floor((y - eb) / 60), C('#3e2c20'));
      for (const sd of [-1, 1]) { const x = Math.round(cx0 + sd * gw); R.set(x, y, C('#9a9aa8')); R.set(x + 1, y, C('#55525e')); }
    }
    // 광차
    const cy = eb + 12, cxm = Math.round(railX(cy)) + 2;
    for (let j = 0; j < 8; j++) { const w = 8 - Math.floor(j / 3); R.rect(cxm - w, cy - 8 + j, w * 2, 1, C(j === 0 ? '#6a6a78' : j < 2 ? '#4e4e5a' : '#3a3a46')); }
    for (let i = 0; i < 9; i++) { const x = cxm - 6 + i * 1.4, h = 2 + Math.round(Math.sin(i * 1.7) + 1); R.rect(Math.round(x), cy - 8 - h, 2, h, C(i % 3 ? '#1c1a22' : '#3e3c4a')); }
    R.disc(cxm - 5, cy, 2, C('#1c1a22')); R.disc(cxm + 5, cy, 2, C('#1c1a22')); R.set(cxm - 5, cy, C('#6a6a78')); R.set(cxm + 5, cy, C('#6a6a78'));
    // 웅덩이 (하늘과 등불이 비침)
    for (const [px, py, pw] of [[0.62, 0.34, 9], [0.83, 0.55, 12], [0.45, 0.8, 14]]) {
      const cx0 = Math.round(W * px), cy0 = Math.round(hz + (H - hz) * py), ph = Math.max(2, Math.round(pw * 0.22));
      for (let y = -ph; y <= ph; y++) for (let x = -pw; x <= pw; x++) if ((x / pw) ** 2 + (y / ph) ** 2 <= 1) R.set(cx0 + x, cy0 + y, C(y < 0 ? '#2a3048' : '#232840'));
      R.rect(cx0 - Math.round(pw * 0.5), cy0 - 1, Math.round(pw * 0.6), 1, C('#6a6078')); R.set(cx0 + Math.round(pw * 0.3), cy0 + 1, C('#d9a060'));
    }
    // 돌과 석탄 부스러기
    for (let i = 0; i < 40; i++) { const t = Math.pow(rng(), 0.7), y = Math.round(hz + 4 + t * (H - hz - 6)), x = Math.round(rng() * W), s = t > 0.6 ? 2 : 1; R.rect(x, y, s + 1, s, C(i % 3 ? '#1c1a20' : '#5e5468')); }
    // 등불 기둥 두 개 (바닥에 빛 웅덩이)
    for (const [lx, ly, hh] of [[Math.round(W * 0.93), Math.round(hz + (H - hz) * 0.3), 30], [Math.round(W * 0.06), Math.round(hz + (H - hz) * 0.22), 26]]) {
      for (let y = -6; y <= 6; y++) for (let x = -18; x <= 18; x++) { const d = (x / 18) ** 2 + (y / 6) ** 2; if (d < 1 && dither(lx + x, ly + y, (1 - d) * 0.5)) R.blend(lx + x, ly + y, C('#c98a4a'), 0.4); }
      R.rect(lx - 1, ly - hh, 2, hh, C('#2a1e18')); R.set(lx - 1, ly - hh, C('#5e4a38'));
      R.rect(lx - 1, ly - hh, 5, 1, C('#2a1e18'));
      const lxx = lx + 3, lyy = ly - hh + 2; R.rect(lxx - 2, lyy, 4, 5, C('#1c1612')); R.rect(lxx - 1, lyy + 1, 2, 3, C('#ffd27a')); R.set(lxx - 1, lyy + 3, C('#f29a3a'));
      A.lamps.push({ x: lxx, y: lyy + 2 });
    }
    A.stand = { top: '#4e4236', hi: '#62523f', rim: '#2e2620', side: '#2a221c', side2: '#1d1814', th: 4, pattern: (x, y, d) => ((x * 7 + y * 13) % 17 === 0 && d < 0.6) ? C('#6e5e4c') : null };
    // 전경: 오른쪽 아래 통과 나무 상자, 기대 놓은 곡괭이
    const bx = W - 13, byy = H - 1;
    for (let y = 0; y < 16; y++) { const w = Math.round(7 + Math.sin(y / 15 * Math.PI) * 2); for (let x = -w; x <= w; x++) F.set(bx + x, byy - y, C(x < -w + 2 ? '#7a5034' : x > w - 3 ? '#2e1e14' : (y === 3 || y === 12) ? '#1a1410' : '#4e3422')); }
    F.rect(W - 40, H - 12, 18, 12, C('#3e2c1e')); F.rect(W - 40, H - 12, 18, 1, C('#7a5638')); F.line(W - 40, H - 12, W - 23, H - 1, C('#2a1c12')); F.line(W - 23, H - 12, W - 40, H - 1, C('#2a1c12')); F.rect(W - 40, H - 12, 1, 12, C('#6a4a30'));
    F.line(W - 44, H - 1, W - 34, H - 26, C('#5a3e28')); F.line(W - 38, H - 27, W - 29, H - 23, C('#8a8a96')); F.line(W - 38, H - 26, W - 30, H - 22, C('#4a4854'));
    A.ash = true;
    return { dark: '#05060c' };
  },
  meadow(R, F, W, H, L, rng, A) {
    const hz = L.hz;
    vgrad(R, 0, hz + 2, ['#3a78c9', '#4c8bd6', '#64a1e0', '#83b8e8', '#a8d0ee', '#cfe6f1']);
    const sx = Math.round(W * 0.8), sy = Math.round(hz * 0.2);
    for (let y = -30; y <= 30; y++) for (let x = -30; x <= 30; x++) { const d = Math.sqrt(x * x + y * y); if (d < 30 && dither(sx + x, sy + y, (1 - d / 30) ** 1.4 * 0.8)) R.blend(sx + x, sy + y, C('#fff4c8'), 0.45); }
    R.disc(sx, sy, 5, C('#fffbe8')); R.disc(sx - 1, sy - 1, 3, C('#ffffff'));
    ridge(R, hz - 4, hz * 0.5, 26, 3, '#88a9d4', '#7293c4', '#b3cbe8', { snow: '#f2f6fb', snowShade: '#cbd8ec', snowLine: Math.round(hz - 4 - hz * 0.36) });
    hazeBand(R, hz - 14, hz, '#cfe3ef', 0.45);
    ridge(R, hz + 1, hz * 0.2, 15, 7, '#679f86', '#578e78', '#86ba96');
    for (let x = -4; x < W + 6; x += 4 + Math.floor(rng() * 5)) { const r = 2 + Math.floor(rng() * 3); treeRound(R, x, hz + 2, r, ['#86c96e', '#5ea957', '#3f8549', '#2c613d']); }
    const gcols = ['#4c8a49', '#579a50', '#64a957', '#72b85f', '#80c466', '#8bcd6c'].map(C);
    for (let y = hz + 2; y < H; y++) { const t = (y - hz) / (H - hz); for (let x = 0; x < W; x++) {
      let c = bandPick(gcols, x, y, Math.pow(t, 0.7));
      const n = vnoise2(x / (10 + t * 14), (y - hz) / (3 + t * 10), 4);
      if (n > 0.66) c = dither(x, y, (n - 0.66) * 5) ? C('#9bd677') : c; else if (n < 0.28) c = dither(x, y, (0.28 - n) * 5) ? C('#4a8646') : c;
      R.set(x, y, c);
    } }
    // 흙길
    for (let y = hz + 3; y < H; y++) { const t = (y - hz) / (H - hz), cx0 = W * 0.5 + Math.sin(t * 3.2 + 0.4) * W * 0.12, hw = 1 + t * t * W * 0.12;
      for (let x = Math.floor(cx0 - hw); x <= cx0 + hw; x++) { const e = Math.abs(x - cx0) / hw; R.set(x, y, e > 0.82 ? C('#b8955e') : C(dither(x, y, 0.15) ? '#e6cf98' : '#d9bf86')); }
      if (rng() < t * 0.5) R.set(Math.round(cx0 + (rng() - 0.5) * hw * 1.4), y, C('#a8875a'));
    }
    for (let i = 0; i < 260; i++) { const t = Math.pow(rng(), 0.6), y = Math.round(hz + 3 + t * (H - hz - 3)), x = Math.round(rng() * W); const g = R.get(Math.min(W - 1, x), Math.min(H - 1, y)); if (g[0] > 180) continue; tuft(R, x, y, 1 + Math.round(t * 3), '#3d7539', '#b5e389'); }
    for (let i = 0; i < 70; i++) { const t = 0.35 + rng() * 0.65, y = Math.round(hz + t * (H - hz)), x = Math.round(rng() * W); const col = ['#ffffff', '#f2c230', '#f58ab9', '#ff7a6a'][i % 4]; R.set(x, y, C(col)); if (t > 0.7) { R.set(x + 1, y, C(col)); R.set(x, y - 1, C('#fff6c8')); } }
    A.clouds = [cloudCanvas(42, 11, ['#ffffff', '#eef3f9', '#c9d7ea', '#a9bcd9']), cloudCanvas(30, 12, ['#ffffff', '#eef3f9', '#c9d7ea', '#a9bcd9']), cloudCanvas(54, 13, ['#ffffff', '#eef3f9', '#c9d7ea', '#a9bcd9'])];
    A.cloudY = [hz * 0.18, hz * 0.42, hz * 0.05];
    A.stand = { top: '#7fc964', hi: '#a6e07c', rim: '#4f9a4c', side: '#8a5a35', side2: '#6b4428', th: 4, after: (R2, cx, cy, rx, ry) => { for (let i = 0; i < rx; i += 3) { tuft(R2, cx - rx + i * 2 + 1, cy + Math.round(ry * 0.6 * Math.sin(i)), 2, '#3d7539', '#b5e389'); } } };
    // 전경: 오른쪽 아래 풀숲
    for (let i = 0; i < 26; i++) { const x = W - 2 - rng() * 30, h = 6 + rng() * 12; for (let k = 0; k < h; k++) F.set(Math.round(x + Math.sin(k / h * 1.6) * (i % 2 ? 2 : -2)), H - 1 - k, C(k > h - 3 ? '#9bd677' : i % 3 ? '#3f7d3a' : '#2f6430')); }
    for (let i = 0; i < 5; i++) { const x = W - 6 - rng() * 22, y = H - 8 - rng() * 8; F.set(x, y, C('#ffffff')); F.set(x + 1, y, C('#f2c230')); }
    A.butter = true; A.pollen = '#fff4b0';
    return { dark: '#1f3a2a' };
  },
  kitchen(R, F, W, H, L, rng, A) {
    const hz = L.hz;
    vgrad(R, 0, hz, ['#f6dcb4', '#f2d2a6', '#edc898']);
    for (let y = 4; y < hz - 16; y += 8) for (let x = ((y / 8) % 2) * 6; x < W; x += 12) { R.set(x, y, C('#e3b884')); R.set(x - 1, y + 1, C('#e3b884')); R.set(x + 1, y + 1, C('#e3b884')); R.set(x, y + 2, C('#e3b884')); }
    // 창문
    const wx = Math.round(W * 0.07), wy = Math.round(hz * 0.12), ww = Math.round(W * 0.36), wh = Math.round(hz * 0.5);
    R.rect(wx - 3, wy - 3, ww + 6, wh + 7, C('#7a4a2a')); R.rect(wx - 2, wy - 2, ww + 4, wh + 4, C('#b8774a'));
    vgrad(R, wy, wy + wh, ['#8fcff0', '#b8e2f6', '#e2f3fa'], wx, wx + ww);
    for (let x = wx; x < wx + ww; x++) { const h = Math.round(4 + vnoise(x / 4, 21) * 7); for (let y = wy + wh - h; y < wy + wh; y++) R.set(x, y, C(x % 7 < 4 ? '#c9a5a0' : '#b88f8a')); if (x % 7 === 1) R.set(x, wy + wh - h - 1, C('#e0544c')); }
    R.rect(wx + Math.floor(ww / 2) - 1, wy, 2, wh, C('#b8774a')); R.rect(wx, wy + Math.floor(wh / 2) - 1, ww, 2, C('#b8774a'));
    R.rect(wx - 4, wy + wh + 2, ww + 8, 3, C('#d99a68')); R.rect(wx - 4, wy + wh + 4, ww + 8, 1, C('#7a4a2a'));
    for (const side of [0, 1]) { const cx0 = side ? wx + ww - 2 : wx - 6; for (let y = wy - 5; y < wy + wh + 2; y++) for (let x = 0; x < 9; x++) { const fold = Math.sin((x + y * 0.15) * 1.3); R.set(cx0 + x, y, C((Math.floor(x / 2) + Math.floor(y / 2)) % 2 ? (fold > 0.3 ? '#f4e9cf' : '#d9c9a3') : (fold > 0.3 ? '#e0544c' : '#a3322c'))); } }
    R.rect(wx - 8, wy - 6, ww + 16, 2, C('#5e3b1c'));
    // 냄비 걸이
    const ry0 = Math.round(hz * 0.1); R.rect(Math.round(W * 0.5), ry0, Math.round(W * 0.46), 2, C('#6d7280'));
    for (let i = 0; i < 4; i++) { const px = Math.round(W * 0.55 + i * W * 0.11), pr = 4 + (i % 2) * 2; R.line(px, ry0 + 2, px, ry0 + 6, C('#3a3944')); blob(R, [{ x: px, y: ry0 + 8 + pr, r: pr }], ['#f0b07a', '#c97a4a', '#8a4a2a', '#5e2f1a']); R.rect(px - 1, ry0 + 6, 2, 3, C('#3a3944')); }
    // 선반과 병
    const sy = Math.round(hz * 0.52), sx = Math.round(W * 0.52);
    R.rect(sx, sy, W - sx - 3, 3, C('#b8774a')); R.rect(sx, sy + 3, W - sx - 3, 1, C('#5e3b1c'));
    const jars = ['#e8603c', '#4fae4a', '#e477b4', '#f2c230', '#3d8fe0'];
    for (let i = 0, x = sx + 3; x < W - 10; i++) { const w = 6 + (i % 3) * 2, h = 8 + (i * 5) % 6, c = jars[i % 5]; R.rect(x, sy - h, w, h, C(c)); R.rect(x + 1, sy - h + 2, 1, h - 3, C('#ffffff')); R.rect(x, sy - h - 2, w, 2, C('#5e3b1c')); R.rect(x + 2, sy - h + 3, w - 4, 3, C('#fff6e0')); x += w + 3; }
    // 조리대
    R.rect(0, hz - 14, W, 14, C('#a8714a'));
    for (let x = 4; x < W; x += 22) { R.rect(x, hz - 11, 18, 10, C('#b98258')); R.rect(x, hz - 11, 18, 1, C('#d6a074')); R.rect(x + 8, hz - 7, 2, 2, C('#f2c230')); }
    R.rect(0, hz - 17, W, 4, C('#e8d2b0')); R.rect(0, hz - 17, W, 1, C('#fff6e0')); R.rect(0, hz - 13, W, 1, C('#8a5a35'));
    const px0 = Math.round(W * 0.84); A.pot = { x: px0, y: hz - 26 };
    blob(R, [{ x: px0, y: hz - 21, r: 7 }], ['#c9ced8', '#9aa1b0', '#6d7280', '#4a4f5c'], { flatBottom: hz - 17 }); R.rect(px0 - 9, hz - 25, 18, 2, C('#c9ced8')); R.rect(px0 - 11, hz - 23, 3, 1, C('#3a3944')); R.rect(px0 + 9, hz - 23, 3, 1, C('#3a3944'));
    perspFloor(R, hz, '#efdfc2', '#dcc29a', { fog: '#e3cba6', tile: 34, row: 16, grout: '#c9ab80' });
    // 창문 빛
    for (let y = hz; y < H; y++) { const t = (y - hz) / (H - hz), x0 = wx + t * W * 0.25, x1 = x0 + ww * (0.8 + t * 0.9); for (let x = Math.floor(x0); x < x1; x++) if (dither(x, y, 0.32)) R.blend(x, y, C('#fff3cf'), 0.4); }
    A.dust = { x0: wx, x1: wx + ww * 1.6, y0: wy, y1: H };
    A.stand = { top: '#ffffff', hi: '#ffffff', rim: '#3d8fe0', side: '#d9dde6', side2: '#a9b0c0', th: 2, pattern: (x, y, d) => d > 0.5 && d < 0.6 ? C('#9fd4ff') : d < 0.42 ? C('#f2f4f8') : null };
    for (let i = 0; i < 3; i++) { const x = W - 10 - i * 7; F.rect(x, H - 14 + i * 2, 3, 14, C('#b8774a')); F.rect(x, H - 14 + i * 2, 1, 14, C('#d99a68')); }
    F.rect(W - 34, H - 5, 34, 5, C('#7a4a2a')); F.rect(W - 34, H - 5, 34, 1, C('#b8774a'));
    return { dark: '#4a2e1a' };
  },
  junk(R, F, W, H, L, rng, A) {
    const hz = L.hz;
    vgrad(R, 0, hz, ['#2e2350', '#4a2c5e', '#7a3a68', '#b5546a', '#e0795c', '#f3a75e', '#f8cf86']);
    const sx = Math.round(W * 0.3), sy = hz - 12;
    for (let y = -16; y <= 16; y++) for (let x = -16; x <= 16; x++) { if (x * x + y * y > 15 * 15) continue; if (y > 2 && (y % 4 === 0 || (y > 8 && y % 3 === 0))) continue; R.set(sx + x, sy + y, C(y < -6 ? '#fff0b0' : y < 2 ? '#ffd98a' : '#ffb86a')); }
    for (let i = 0; i < 6; i++) { const x = Math.round(W * 0.05 + i * W * 0.08), h = 10 + Math.floor(rng() * 14), w = 8 + Math.floor(rng() * 8); R.rect(x, hz - 14 - h, w, h + 14, C('#3d2a4e')); if (i % 2 === 0) { R.rect(x + 2, hz - 14 - h - 10, 3, 10, C('#3d2a4e')); A.chim = A.chim || []; A.chim.push({ x: x + 3, y: hz - 24 - h }); } for (let k = 0; k < 3; k++) R.set(x + 2 + k * 2, hz - 8 - h + 3, C('#f2c230')); }
    // 고철 더미
    const piles = [[0.12, 0.7, 26], [0.45, 0.55, 20], [0.8, 0.75, 30]];
    for (const [px, pw, ph] of piles) {
      const cx0 = W * px, hw = W * pw / 2;
      for (let x = Math.floor(cx0 - hw); x < cx0 + hw; x++) {
        const t = 1 - Math.abs(x - cx0) / hw, top = Math.round(hz - 4 - t * ph * (0.7 + fbm(x / 5, px * 10) * 0.5));
        for (let y = top; y < hz; y++) R.set(x, y, C(dither(x, y, 0.12) ? '#4a3242' : '#3a2838'));
        R.set(x, top, C(x < cx0 ? '#f3a75e' : '#7a4a5a'));
        if (x < cx0 && t > 0.2) R.set(x, top + 1, C('#c96a5a'));
      }
      for (let k = 0; k < 5; k++) { const x = cx0 + (rng() - 0.5) * hw * 1.4, y = hz - 6 - rng() * ph * 0.5; const kind = k % 3;
        if (kind === 0) { R.disc(Math.round(x), Math.round(y), 3, C('#1f1824')); R.disc(Math.round(x), Math.round(y), 1, C('#4a3242')); R.set(Math.round(x) - 2, Math.round(y) - 2, C('#f3a75e')); }
        if (kind === 1) { R.rect(Math.round(x), Math.round(y), 8, 6, C('#5a4a5a')); R.rect(Math.round(x) + 1, Math.round(y) + 1, 5, 4, C('#2a5a6a')); R.set(Math.round(x) + 1, Math.round(y) + 1, C('#9fd4ff')); }
        if (kind === 2) { R.line(Math.round(x), Math.round(y), Math.round(x + 10), Math.round(y - 3), C('#7a4a3a')); R.line(Math.round(x), Math.round(y) + 1, Math.round(x + 10), Math.round(y - 2), C('#a8603a')); }
      }
    }
    // 크레인
    const cx = Math.round(W * 0.9);
    for (let y = 6; y < hz; y++) { R.set(cx, y, C('#1f1824')); R.set(cx + 4, y, C('#1f1824')); if ((y % 6) < 1) R.line(cx, y, cx + 4, y + 5, C('#1f1824')); }
    R.rect(cx - 34, 6, 40, 2, C('#1f1824')); for (let x = cx - 34; x < cx; x += 5) R.line(x, 8, x + 4, 6, C('#1f1824'));
    R.line(cx - 28, 8, cx - 28, 22, C('#1f1824')); R.rect(cx - 32, 22, 9, 3, C('#2a2030')); A.light = { x: cx + 1, y: 3 };
    for (let x = 0; x < W; x++) for (let y = hz - 10; y < hz; y++) if ((x + y) % 5 === 0 || (x - y + 100) % 5 === 0) if (dither(x, y, 0.6)) R.set(x, y, C('#6a5468'));
    R.rect(0, hz - 11, W, 1, C('#5a4a5f'));
    const gc = ['#5a4048', '#6e4e4a', '#86604e', '#9a7056', '#a87a5c'].map(C);
    for (let y = hz; y < H; y++) { const t = (y - hz) / (H - hz); for (let x = 0; x < W; x++) { let c = bandPick(gc, x, y, t); const n = vnoise2(x / (12 + t * 14), y / (4 + t * 8), 8); if (n > 0.76 && dither(x, y, 0.5)) c = C('#b08262'); if (n < 0.2 && dither(x, y, 0.5)) c = C('#5e444a'); R.set(x, y, c); } }
    for (let i = 0; i < 4; i++) { const px = rng() * W, py = hz + 10 + rng() * (H - hz - 20), rx = 8 + rng() * 10, ry = 2 + rng() * 2; for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) if ((x / rx) ** 2 + (y / ry) ** 2 < 1) R.set(px + x, py + y, C(y < -ry * 0.2 ? '#e0795c' : y < ry * 0.4 ? '#7a3a68' : '#2e2350')); }
    for (let i = 0; i < 40; i++) { const x = rng() * W, y = hz + rng() * (H - hz); R.set(x, y, C(i % 3 ? '#4a3a40' : '#c9b8a0')); }
    A.stand = { top: '#4a4a58', hi: '#6a6a7a', rim: '#2a2a34', side: '#35353f', side2: '#22222a', th: 2, pattern: (x, y, d) => (Math.abs(x) % 4 === 0 || Math.abs(y) % 3 === 0) && d < 0.65 ? C('#3a3a46') : null };
    for (let y = H - 22; y < H; y++) { const t = (y - (H - 22)) / 22; F.rect(W - 18 - t * 6, y, 6, 1, C('#7a4a3a')); F.set(W - 18 - t * 6, y, C('#c9744a')); }
    for (let a = 0; a < 24; a++) { const an = a / 24 * Math.PI * 2, r = a % 2 ? 9 : 11; F.disc(Math.round(W - 6 + Math.cos(an) * r * 0.6), Math.round(H - 4 + Math.sin(an) * r * 0.6), 1, C('#5a4a5a')); }
    A.sparks = true;
    return { dark: '#1f1424' };
  },
  sea(R, F, W, H, L, rng, A) {
    const hz = L.hz, sea = Math.round(hz * 0.58);
    vgrad(R, 0, sea, ['#2d5c9c', '#3f72b4', '#5a8ecb', '#7eaedc', '#a9cde8', '#d4e8f2']);
    vgrad(R, sea, hz, ['#3f7fb8', '#2f6aa6', '#235a94', '#1d4f86']);
    for (let i = 0; i < 40; i++) { const y = sea + 1 + Math.floor(rng() * (hz - sea - 1)), x = rng() * W, w = 2 + (y - sea) * 0.4; R.rect(Math.round(x), y, Math.round(w), 1, C('#6aa8d8')); }
    const ix = Math.round(W * 0.68); for (let x = -14; x < 14; x++) { const h = Math.round(5 * Math.cos(x / 14 * Math.PI / 2) + 1); R.rect(ix + x, sea - h, 1, h, C(x < 0 ? '#5e7a6a' : '#4a6458')); }
    R.rect(ix + 4, sea - 18, 3, 13, C('#f4f4f4')); R.rect(ix + 4, sea - 14, 3, 2, C('#e0544c')); R.rect(ix + 4, sea - 9, 3, 2, C('#e0544c')); R.rect(ix + 3, sea - 20, 5, 2, C('#3a3944')); A.lighthouse = { x: ix + 5, y: sea - 19 };
    A.seaY = sea;
    const sand = ['#c9ae78', '#d8bf8a', '#e6d09e', '#efdcab', '#f5e6bd'].map(C);
    for (let y = hz; y < H; y++) { const t = (y - hz) / (H - hz); for (let x = 0; x < W; x++) { let c = bandPick(sand, x, y, t); const wet = t < 0.12; if (wet) c = dither(x, y, t / 0.12) ? C('#cdb27c') : C('#a89062'); const n = vnoise2(x / 6, y / 2.2, 5); if (!wet && n > 0.72 && dither(x, y, 0.5)) c = C('#c9ae78'); R.set(x, y, c); } }
    for (let i = 0; i < 18; i++) { const y = Math.round(hz + 8 + rng() * (H - hz - 10)), x = Math.round(rng() * W); for (let k = 0; k < 6; k++) R.set(x + k, y + Math.round(Math.sin(k) * 0.6), C('#d2b882')); }
    for (let i = 0; i < 14; i++) { const x = Math.round(rng() * W), y = Math.round(hz + 10 + rng() * (H - hz - 14)), c = ['#f7c3d0', '#ffffff', '#e8a06a'][i % 3]; R.set(x, y, C(c)); R.set(x + 1, y, C(c)); R.set(x, y - 1, C('#fff6e0')); }
    A.stand = { top: '#e9d4a2', hi: '#f8ecc8', rim: '#b89c68', side: '#a88a58', side2: '#8a6e44', th: 3, after: (R2, cx, cy, rx, ry) => { for (let i = 0; i < 4; i++) { const x = cx - rx + 3 + i * rx * 0.5; R2.line(x, cy - 1, x - 2, cy - 6, C('#7a9a4a')); R2.line(x + 1, cy - 1, x + 2, cy - 5, C('#9ab85a')); } } };
    for (let i = 0; i < 14; i++) { const x = W - 3 - rng() * 22, h = 8 + rng() * 10; for (let k = 0; k < h; k++) F.set(Math.round(x + k * (i % 2 ? 0.3 : -0.35)), H - 1 - k, C(k > h - 3 ? '#c9d88a' : '#7a9a4a')); }
    F.disc(W - 26, H - 3, 3, C('#8a8478')); F.disc(W - 27, H - 4, 1, C('#b8b0a0'));
    A.gulls = true;
    return { dark: '#16324a' };
  },
  forest(R, F, W, H, L, rng, A) {
    const hz = L.hz;
    vgrad(R, 0, hz, ['#0c0a1e', '#151330', '#1f1c42', '#2b2954', '#3a3a66']);
    const mx = Math.round(W * 0.78), my = Math.round(hz * 0.24);
    for (let y = -26; y <= 26; y++) for (let x = -26; x <= 26; x++) { const d = Math.sqrt(x * x + y * y); if (d < 26 && dither(mx + x, my + y, (1 - d / 26) ** 1.6 * 0.7)) R.blend(mx + x, my + y, C('#c9c6f0'), 0.3); }
    blob(R, [{ x: mx, y: my, r: 7 }], ['#fbf8e6', '#ece6c8', '#c9c2a2']); R.set(mx + 2, my - 1, C('#d6d0b0')); R.set(mx - 2, my + 2, C('#d6d0b0')); R.set(mx + 1, my + 3, C('#d6d0b0'));
    const layers = [{ col: '#3d3b6a', rim: '#59578e', n: 14, w: [2, 3], fog: '#5a588e' }, { col: '#29274c', rim: '#47457a', n: 9, w: [3, 5], fog: '#3f3d70' }];
    layers.forEach((ly, li) => {
      for (let i = 0; i < ly.n; i++) { const x = Math.round((i + rng() * 0.6) * W / ly.n), w = ly.w[0] + Math.floor(rng() * (ly.w[1] - ly.w[0] + 1)); R.rect(x, 0, w, hz + 2 - li, C(ly.col)); R.rect(x, 0, 1, hz + 2 - li, C(ly.rim)); if (rng() < 0.6) { const by = Math.round(hz * (0.2 + rng() * 0.4)); R.line(x + w, by, x + w + 6, by - 5, C(ly.col)); } }
      hazeBand(R, Math.round(hz * (0.45 + li * 0.2)), Math.round(hz * (0.75 + li * 0.15)), ly.fog, 0.5);
    });
    for (let x = 0; x < W; x++) { const h = Math.round(5 + fbm(x / 6, 31) * 12); for (let y = 0; y < h; y++) R.set(x, y, C(y === h - 1 && x % 3 === 0 ? '#2a2850' : '#100e22')); }
    const g = ['#1e3328', '#253e30', '#2d4a38', '#365640', '#3f6248'].map(C);
    for (let y = hz; y < H; y++) { const t = (y - hz) / (H - hz); for (let x = 0; x < W; x++) { let c = bandPick(g, x, y, t); const n = vnoise2(x / (12 + t * 12), y / (4 + t * 7), 12); if (n > 0.72 && dither(x, y, 0.5)) c = C('#43664a'); if (n < 0.24 && dither(x, y, 0.5)) c = C('#1a2b22'); R.set(x, y, c); } }
    for (let i = 0; i < 6; i++) { let x = rng() * W, y = hz + 4 + rng() * (H - hz - 8); for (let k = 0; k < 24; k++) { R.set(x, y, C('#1a2418')); R.set(x, y + 1, C('#3a4a30')); x += 1; y += Math.sin(k * 0.4 + i) * 0.6; } }
    A.mush = [];
    for (let i = 0; i < 9; i++) { const x = Math.round(6 + rng() * (W - 12)), y = Math.round(hz + 2 + Math.pow(rng(), 1.5) * (H - hz) * 0.8), col = i % 2 ? '#4fd6c0' : '#f58ab9', s = y > hz + (H - hz) * 0.4 ? 2 : 1; R.rect(x, y - 2 * s, s, 2 * s, C('#e6dcc0')); R.rect(x - 2 * s + s, y - 3 * s, 3 * s, s, C(col)); R.set(x, y - 3 * s, C('#ffffff')); A.mush.push({ x, y: y - 3 * s, c: col }); }
    for (let y = 0; y < hz + 14; y++) { const w = 9 + (y > hz ? (y - hz) * 0.7 : 0); for (let x = 0; x < w; x++) R.set(x, y, C(x > w - 2 ? '#4a4880' : (x + Math.floor(y / 5)) % 4 === 0 ? '#1a1830' : '#100e22')); }
    for (let k = 0; k < 3; k++) { let x = 8, y = hz + 12 - k * 3; for (let i = 0; i < 18; i++) { R.set(x, y, C('#100e22')); R.set(x, y - 1, C('#2a2850')); x++; y += 0.3 + k * 0.15; } }
    A.stand = { top: '#b08a5a', hi: '#d6b07a', rim: '#6a4a2a', side: '#4a3420', side2: '#33241a', th: 5, pattern: (x, y, d) => { const rr = Math.sqrt(d) * 5; return Math.abs(rr - Math.round(rr)) < 0.12 ? C('#8a6a42') : null; } };
    for (let i = 0; i < 5; i++) { const bx = W - 4 - i * 6, len = 14 + i * 3; for (let k = 0; k < len; k++) { const x = Math.round(bx - k * 0.7), y = H - 1 - Math.round(k * 0.9 - (k * k) * 0.02); F.set(x, y, C('#16301e')); if (k % 2 === 0) { F.set(x - 2, y + 1, C('#1f4228')); F.set(x + 2, y - 1, C('#1f4228')); } } }
    A.flies = true; A.fog = '#8a86c0';
    return { dark: '#07060f' };
  },
  lava(R, F, W, H, L, rng, A) {
    const hz = L.hz;
    vgrad(R, 0, hz, ['#12070f', '#240a14', '#3f111a', '#6a1d1e', '#a3331f', '#d65a2a', '#ee8a3a']);
    for (let i = 0; i < 4; i++) { const cx0 = rng() * W, cy0 = hz * (0.1 + rng() * 0.3), w = 26 + rng() * 26; blob(R, [{ x: cx0, y: cy0, r: w * 0.25 }, { x: cx0 + w * 0.25, y: cy0 + 2, r: w * 0.2 }, { x: cx0 - w * 0.25, y: cy0 + 2, r: w * 0.18 }], ['#5a2a2a', '#3a1820', '#2a1018', '#1e0a12'], { lift: -0.5 }); }
    const vx = Math.round(W * 0.64), peak = Math.round(hz * 0.8);
    for (let x = 0; x < W; x++) { const d = Math.abs(x - vx), h = Math.round(peak - d * 0.85 + (fbm(x / 4, 17) - 0.5) * 4); if (h <= 0) continue; for (let y = hz - h; y < hz; y++) R.set(x, y, C(x < vx - 2 && y - (hz - h) < 3 ? '#4a2228' : dither(x, y, 0.1) ? '#2a1218' : '#22101a')); R.set(x, hz - h, C(x < vx ? '#6a3030' : '#3a1820')); }
    for (let y = -14; y <= 14; y++) for (let x = -18; x <= 18; x++) { const d = Math.sqrt(x * x + y * y * 2); if (d < 18 && dither(vx + x, hz - peak + y, (1 - d / 18) * 0.8)) R.blend(vx + x, hz - peak + y, C('#ffb347'), 0.45); }
    R.rect(vx - 4, hz - peak, 9, 2, C('#ffd06a'));
    for (let s = 0; s < 3; s++) { let x = vx - 2 + s * 2, y = hz - peak + 2; while (y < hz) { R.set(x, y, C('#ff8a2a')); R.set(x + 1, y, C(y % 3 ? '#ffd06a' : '#ff6a1a')); y++; x += (vnoise(y / 4, s + 40) - 0.5) * 1.6 + (s - 1) * 0.35; } }
    for (let i = 0; i < 6; i++) { const x = Math.round(rng() * W * 0.45), h = 10 + Math.floor(rng() * 22), w = 3 + Math.floor(rng() * 4); for (let k = 0; k < h; k++) { const ww = Math.max(1, Math.round(w * (1 - k / h))); R.rect(x - Math.floor(ww / 2), hz - k, ww, 1, C('#170a0e')); R.set(x + Math.ceil(ww / 2), hz - k, C('#c94a2a')); } }
    for (let y = hz - 4; y < hz + 3; y++) for (let x = 0; x < W; x++) { const n = vnoise2(x / 5, y, 3); R.set(x, y, C(n > 0.65 ? '#2a1418' : n > 0.4 ? '#ff7a2a' : '#ffb347')); }
    A.lavaY = hz - 2;
    const g = ['#24141a', '#2e1a1e', '#3a2022', '#472826', '#52302a'].map(C);
    for (let y = hz + 3; y < H; y++) { const t = (y - hz) / (H - hz); for (let x = 0; x < W; x++) { let c = bandPick(g, x, y, t); const n = vnoise2(x / (10 + t * 10), y / (3 + t * 5), 22); if (Math.abs(n - 0.5) < 0.012 + t * 0.008) c = C(t < 0.5 ? '#e0602a' : '#ff8a3a'); else if (Math.abs(n - 0.5) < 0.03 && dither(x, y, 0.5)) c = C('#5a2a22'); R.set(x, y, c); } }
    A.stand = { top: '#3a2a2e', hi: '#5a4044', rim: '#1e1216', side: '#2a1a1e', side2: '#170c10', th: 4, pattern: (x, y, d) => Math.abs(Math.sin(x * 0.7 + y * 1.3) ) < 0.08 && d < 0.6 ? C('#ff7a2a') : null };
    for (let k = 0; k < 30; k++) { const x = W - 1 - k * 1.2, top = H - 6 - Math.round(Math.abs(Math.sin(k * 0.5)) * 18 * (1 - k / 34)); for (let y = top; y < H; y++) F.set(Math.round(x), y, C('#120709')); F.set(Math.round(x), top, C('#ff8a3a')); }
    A.embers = true; A.crater = { x: vx, y: hz - peak };
    return { dark: '#0e0406' };
  },
  candy(R, F, W, H, L, rng, A) {
    const hz = L.hz;
    vgrad(R, 0, hz, ['#f6b4d2', '#f8c3db', '#fad1e3']);
    for (let x = 0; x < W; x += 12) for (let y = 0; y < hz; y++) if (((x / 12) % 2 === 0)) { const w = 5; for (let k = 0; k < w; k++) if (dither(x + k, y, 0.7)) R.set(x + k, y, C('#fde3ee')); }
    const py = Math.round(hz * 0.16);
    R.rect(0, py, W, 6, C('#6fd6c0')); R.rect(0, py, W, 1, C('#c8fff4')); R.rect(0, py + 5, W, 1, C('#2a9c8c'));
    for (let x = 8; x < W; x += 34) { R.rect(x - 1, py - 1, 5, 8, C('#2a9c8c')); R.rect(x, py + 6, 4, hz - py - 22, C('#6fd6c0')); R.rect(x, py + 6, 1, hz - py - 22, C('#c8fff4')); R.rect(x + 3, py + 6, 1, hz - py - 22, C('#2a9c8c')); }
    A.tube = py + 2;
    const gx = Math.round(W * 0.2), gy = Math.round(hz * 0.5);
    blob(R, [{ x: gx, y: gy, r: 12 }], ['#ffffff', '#e8f4fb', '#c8dceb', '#a9c3d8']);
    for (let i = 0; i < 14; i++) { const a = rng() * Math.PI * 2, r = rng() * 9; R.disc(Math.round(gx + Math.cos(a) * r), Math.round(gy + 2 + Math.sin(a) * r * 0.8), 1, C(['#e0344c', '#f2c230', '#4fd6c0', '#7a5bc7', '#5fd38a'][i % 5])); }
    R.rect(gx - 4, gy - 9, 2, 4, C('#ffffff'));
    R.rect(gx - 8, gy + 11, 16, 12, C('#e0344c')); R.rect(gx - 8, gy + 11, 16, 2, C('#ff8a9a')); R.rect(gx - 2, gy + 15, 4, 3, C('#f2c230')); R.rect(gx - 9, gy + 22, 18, 2, C('#a3322c'));
    for (let i = 0; i < 2; i++) { const lx = Math.round(W * (0.62 + i * 0.22)), ly = Math.round(hz * (0.42 + i * 0.08)), r = 8 - i * 2; R.rect(lx, ly, 2, hz - ly - 10, C('#fff6e0')); for (let rr = r; rr > 0; rr--) R.disc(lx + 1, ly, rr, C(rr % 2 ? (i ? '#7a5bc7' : '#e0344c') : '#ffffff')); R.set(lx - 2, ly - 3, C('#ffffff')); }
    R.rect(0, hz - 12, W, 9, C('#4a3a5a')); R.rect(0, hz - 12, W, 2, C('#7a6a8a')); for (let x = 1; x < W; x += 6) { R.rect(x, hz - 7, 3, 3, C('#2b2238')); R.set(x + 1, hz - 7, C('#9a8aaa')); }
    R.rect(0, hz - 3, W, 3, C('#c77fa5'));
    A.belt = hz - 15;
    perspFloor(R, hz, '#fcdce9', '#f4bcd4', { fog: '#f8cde0', tile: 32, row: 15, grout: '#e9a6c4' });
    for (let y = hz + 6; y < H; y++) for (let x = 0; x < W; x++) { const n = (x * 0.4 + y) % 37; if (n < 2 && dither(x, y, 0.5)) R.blend(x, y, C('#ffffff'), 0.5); }
    A.stand = { top: '#f58ab9', hi: '#ffc2dc', rim: '#c9956a', side: '#d9a46e', side2: '#b07a48', th: 4, pattern: (x, y, d) => { if (d < 0.08) return C('#e9b880'); const h = hash2(Math.round(x / 2), Math.round(y), 3); return h > 0.9 ? C(['#ffffff', '#4fd6c0', '#f2c230', '#7a5bc7'][Math.floor(h * 100) % 4]) : null; } };
    for (let k = 0; k < 26; k++) { const y = H - 1 - k, x = W - 10 + (k > 18 ? -(k - 18) * 0.8 : 0); F.rect(Math.round(x), y, 4, 1, C((Math.floor((k + x) / 3)) % 2 ? '#e0344c' : '#ffffff')); }
    A.bubbles = true;
    return { dark: '#7a3a5a' };
  },
  server(R, F, W, H, L, rng, A) {
    const hz = L.hz;
    vgrad(R, 0, hz, ['#090b1a', '#0e1226', '#141a33']);
    for (let x = 0; x < W; x += 16) { R.rect(x, 2, 10, 2, C('#cfe9ff')); R.rect(x, 4, 10, 1, C('#5a7aa8')); }
    A.leds = []; const rw = 20, gap = 5;
    for (let x = 3; x < W; x += rw + gap) {
      R.rect(x, 8, rw, hz - 8, C('#161a30')); R.rect(x, 8, rw, 1, C('#2e3866')); R.rect(x, 8, 1, hz - 8, C('#252c52'));
      for (let y = 11; y < hz - 4; y += 5) { R.rect(x + 2, y, rw - 4, 3, C('#1e2340')); for (let k = 0; k < 4; k++) R.set(x + 4 + k * 2, y + 1, C('#0b0e1c')); A.leds.push({ x: x + rw - 6, y: y + 1 }); A.leds.push({ x: x + rw - 4, y: y + 1 }); }
    }
    for (let i = 0; i < 4; i++) { const x0 = rng() * W, col = ['#e0544c', '#3d8fe0', '#f2c230', '#5fd38a'][i]; for (let x = 0; x < 30; x++) R.set(Math.round(x0 + x), Math.round(6 + Math.sin(x / 30 * Math.PI) * 10), C(col)); }
    const mxw = Math.round(W * 0.34), mx0 = Math.round(W / 2 - mxw / 2), my0 = Math.round(hz * 0.18), mh = Math.round(hz * 0.38);
    R.rect(mx0 - 2, my0 - 2, mxw + 4, mh + 4, C('#2e3866')); R.rect(mx0, my0, mxw, mh, C('#0a1a2a')); A.screen = { x: mx0, y: my0, w: mxw, h: mh };
    const g = ['#0e1226', '#121831', '#182040', '#1e2850'].map(C);
    for (let y = hz; y < H; y++) { const t = (y - hz) / (H - hz); for (let x = 0; x < W; x++) R.set(x, y, bandPick(g, x, y, t)); }
    for (let k = -10; k <= 10; k++) for (let s = 0; s <= 1; s += 0.003) { const x = W / 2 + k * 5 + k * 36 * s, y = hz + (H - hz) * s; if (dither(Math.round(x), Math.round(y), 0.3 + s * 0.6)) R.set(x, y, C('#2a4a7a')); }
    for (let k = 1; k < 12; k++) { const y = Math.round(hz + (H - hz) * Math.pow(k / 12, 1.8)); for (let x = 0; x < W; x++) if (dither(x, y, 0.4 + k / 20)) R.set(x, y, C('#2a4a7a')); }
    for (let i = 0; i < 30; i++) { const x = Math.round(rng() * W), y0 = hz + 2 + Math.round(rng() * 20); for (let k = 0; k < 6; k++) if (dither(x, y0 + k, 0.5 - k * 0.07)) R.set(x, y0 + k, C(i % 2 ? '#1f5a6a' : '#2a6a5a')); }
    A.stand = { top: '#1a2a44', hi: '#2a4466', rim: '#4fd6c0', side: '#14203a', side2: '#0c1426', th: 3, pattern: (x, y, d) => (d > 0.38 && d < 0.46) ? C('#2a9c8c') : null };
    for (let k = 0; k < 4; k++) for (let x = 0; x < 40; x++) F.set(W - 1 - x, H - 2 - k * 2 - Math.round(Math.sin(x / 40 * Math.PI) * 4), C(['#e0544c', '#3d8fe0', '#f2c230', '#5fd38a'][k]));
    A.data = true;
    return { dark: '#03040c' };
  },
};

const sceneCache = {};
function getScene(bi, W, H, plats) {
  const key = `${bi}_${W}_${H}_${plats ? 'T' : 'B'}`;
  if (sceneCache[key]) return sceneCache[key];
  const B = BIOMES[bi], L = layout(W, H), R = raster(W, H), F = raster(W, H), A = { hz: L.hz }, rng = mulberry32(900 + bi * 31);
  const res = SCENES[B.art](R, F, W, H, L, rng, A);
  const st = A.stand;
  if (plats) plats.forEach(p => stand(R, p.x, p.y, p.rx, p.ry, st));
  else { stand(R, L[1].x, L[1].y - 1, 26, 6, st); stand(R, L[0].x, L[0].y - 5, Math.round(L[0].s * 14), 8, st); }
  vignette(R, res.dark, 1.2);
  return sceneCache[key] = { c: toCanvasR(R), fg: toCanvasR(F), anim: A };
}
// 매 프레임 움직이는 요소
function sceneAnim(cx, bi, W, H, t, A) {
  const art = BIOMES[bi].art, hz = A.hz;
  const R = (x, y, w, h, col) => { cx.fillStyle = col; cx.fillRect(Math.round(x), Math.round(y), w, h); };
  const glow = (x, y, col, r, a) => { cx.save(); cx.globalAlpha = a; cx.globalCompositeOperation = 'lighter'; cx.drawImage(glowSprite(col, r), Math.round(x - r), Math.round(y - r)); cx.restore(); };
  if (art === 'meadow') {
    A.clouds.forEach((cl, i) => { const x = ((i * 83 + t * 0.004 * (0.6 + i * 0.25)) % (W + cl.width + 20)) - cl.width - 10; cx.drawImage(cl, Math.round(x), Math.round(A.cloudY[i])); });
    for (let i = 0; i < 2; i++) { const x = W * (0.3 + i * 0.35) + Math.sin(t / 1300 + i * 3) * 30, y = hz + 18 + i * 30 + Math.sin(t / 700 + i) * 8, f = Math.floor(t / 120 + i) % 2; const c = i ? '#f2c230' : '#ffffff'; R(x - (f ? 2 : 1), y, f ? 2 : 1, 2, c); R(x + 1, y, f ? 2 : 1, 2, c); R(x, y, 1, 2, '#3a3040'); }
    for (let i = 0; i < 14; i++) { const x = ((i * 37 + t * 0.008) % W), y = hz * 0.5 + ((i * 53) % (H - hz * 0.5)) + Math.sin(t / 900 + i) * 6; if ((i + Math.floor(t / 400)) % 3) R(x, y, 1, 1, '#fff4b0'); }
  }
  if (art === 'mine') {
    (A.chim || []).forEach((c, i) => { for (let k = 0; k < 4; k++) { const ph = ((t / 3000) + k / 4 + i * 0.27) % 1; cx.globalAlpha = (1 - ph) * 0.5; R(c.x - 1 + ph * 8 + Math.sin(ph * 5 + i) * 2, c.y - ph * 18, 2 + ph * 4, 2 + ph * 2, '#4e4658'); } });
    cx.globalAlpha = 1;
    glow(A.mineGlow.x, A.mineGlow.y, '#ff8a3a', 13, 0.22 + Math.sin(t / 500) * 0.06 + (Math.sin(t / 97) > 0.85 ? 0.05 : 0));
    A.lamps.forEach((l, i) => { const f = 0.42 + Math.sin(t / 230 + i * 2) * 0.06 + Math.sin(t / 71 + i) * 0.04; glow(l.x, l.y, '#ffb347', 9, f); R(l.x - 1, l.y - 1, 2, 2, '#fff0b0'); });
    A.wins.forEach((w, i) => { if (Math.sin(t / 900 + i * 1.3) > 0.2) glow(w.x, w.y, '#ffb347', 4, 0.25); });
    for (let i = 0; i < 18; i++) { const ph = ((t / 9000) + i / 18) % 1, x = ((i * 37 + Math.sin(ph * 9 + i) * 12) % W + W) % W, y = ph * H; cx.globalAlpha = 0.5; R(x, y, 1, 1, i % 4 ? '#8a8090' : '#d9a060'); cx.globalAlpha = 1; }
  }
  if (art === 'kitchen') {
    for (let i = 0; i < 6; i++) { const ph = ((t / 1700) + i / 6) % 1; cx.globalAlpha = (1 - ph) * 0.8; const s = 2 + Math.floor(ph * 3); R(A.pot.x - 3 + Math.sin(ph * 6 + i) * 4, A.pot.y - ph * 34, s, s, '#ffffff'); }
    cx.globalAlpha = 1;
    for (let i = 0; i < 16; i++) { const d = A.dust, x = d.x0 + ((i * 41 + t * 0.006) % (d.x1 - d.x0)), y = d.y0 + ((i * 67 + t * 0.004) % (d.y1 - d.y0)); if ((i + Math.floor(t / 500)) % 4) R(x, y, 1, 1, '#fffbe0'); }
  }
  if (art === 'junk') {
    (A.chim || []).forEach((c, i) => { for (let k = 0; k < 4; k++) { const ph = ((t / 2600) + k / 4 + i * 0.3) % 1; cx.globalAlpha = (1 - ph) * 0.6; R(c.x - 2 + ph * 10 + Math.sin(ph * 5) * 2, c.y - ph * 20, 3 + ph * 4, 2 + ph * 2, '#6a5068'); } });
    cx.globalAlpha = 1;
    if (Math.floor(t / 600) % 2) { R(A.light.x - 1, A.light.y, 3, 3, '#ff5a4a'); glow(A.light.x, A.light.y + 1, '#ff5a4a', 7, 0.6); }
    const sp = t % 2600; if (sp < 260) for (let i = 0; i < 7; i++) { const k = sp / 260; R(W * 0.42 + i * 2 + k * (i - 3) * 4, hz - 18 + k * k * 14 - (i % 3) * 2, 1, 1, i % 2 ? '#ffe45c' : '#ffffff'); }
  }
  if (art === 'sea') {
    for (let k = 0; k < 10; k++) { const y = A.seaY + 2 + (k * 3) % (hz - A.seaY - 2), x = ((k * 29 + t * 0.012 * (k % 2 ? 1 : -1)) % W + W) % W; if ((k + Math.floor(t / 300)) % 3) R(x, y, 2 + k % 3, 1, '#d6ecff'); }
    const wv = Math.sin(t / 900) * 3; for (let x = 0; x < W; x++) { const y = hz - 1 + Math.round(wv + Math.sin(x / 9 + t / 700) * 1.2); R(x, y, 1, 1, '#ffffff'); if (x % 3) R(x, y + 1, 1, 1, '#d6ecff'); }
    if (Math.floor(t / 900) % 2) glow(A.lighthouse.x, A.lighthouse.y, '#fff0a0', 9, 0.7);
    for (let i = 0; i < 2; i++) { const x = ((t * 0.015 + i * 90) % (W + 30)) - 15, y = hz * 0.3 + i * 12 + Math.sin(t / 500 + i) * 3, f = Math.floor(t / 200 + i) % 2; R(x - 2, y - f, 2, 1, '#2a3040'); R(x, y, 1, 1, '#2a3040'); R(x + 1, y - f, 2, 1, '#2a3040'); }
  }
  if (art === 'forest') {
    for (let k = 0; k < 2; k++) { const y = Math.round(hz * (0.62 + k * 0.5)), off = (t * 0.006 * (k ? -1 : 1)) % 40; cx.globalAlpha = 0.16; for (let x = -40; x < W + 40; x += 40) R(x + off, y, 30, 4 + k * 3, A.fog); cx.globalAlpha = 1; }
    A.mush.forEach((m, i) => glow(m.x, m.y, m.c, 6, 0.35 + Math.sin(t / 600 + i) * 0.2));
    for (let i = 0; i < 14; i++) { const x = ((i * 41 + Math.sin(t / 1300 + i) * 22) % W + W) % W, y = hz * 0.3 + (i * 29) % (H * 0.7) + Math.sin(t / 800 + i * 2) * 7; const on = Math.sin(t / 300 + i * 1.7); if (on > -0.3) { R(x, y, 1, 1, '#e6ff8a'); if (on > 0.4) glow(x, y, '#c6ff5a', 4, 0.5); } }
    for (let i = 0; i < 4; i++) { const ph = ((t / 5000) + i / 4) % 1, x = (i * 53 + Math.sin(ph * 8) * 10) % W, y = ph * H; R(x, y, 2, 1, '#2f4a30'); }
  }
  if (art === 'lava') {
    for (let k = 0; k < 9; k++) { const x = ((k * 31 + t * 0.014) % (W + 10)) - 5; R(x, A.lavaY + (k % 3) - 1, 5, 1, '#fff0a0'); }
    glow(A.crater.x, A.crater.y + 2, '#ff8a3a', 14, 0.35 + Math.sin(t / 400) * 0.12);
    for (let i = 0; i < 22; i++) { const x = (i * 23 + Math.sin(t / 700 + i) * 8 + W) % W, y = H - ((t * 0.03 * (1 + (i % 4) * 0.3) + i * 37) % (H + 10)); R(x, y, 1, 1, i % 3 ? '#ffb347' : '#fff0a0'); }
    for (let i = 0; i < 5; i++) { const ph = ((t / 2400) + i / 5) % 1; cx.globalAlpha = (1 - ph) * 0.7; R(A.crater.x - 3 + Math.sin(ph * 5 + i) * 5, A.crater.y - 6 - ph * 26, 4 + ph * 6, 3 + ph * 2, '#4a3038'); }
    cx.globalAlpha = 1;
  }
  if (art === 'candy') {
    const cols = ['#e0344c', '#4fd6c0', '#f2c230', '#7a5bc7', '#ffffff'];
    for (let i = 0; i < 10; i++) { const x = ((i * 24 + t * 0.02) % (W + 12)) - 6; R(x, A.belt, 5, 3, cols[i % 5]); R(x + 1, A.belt, 1, 1, '#ffffff'); }
    for (let i = 0; i < 12; i++) { const x = ((i * 19 - t * 0.03) % (W + 10) + W + 10) % (W + 10) - 5; R(x, A.tube, 2, 2, cols[(i + 2) % 5]); }
    for (let i = 0; i < 8; i++) { const ph = ((t / 4000) + i / 8) % 1, x = (i * 31 + Math.sin(ph * 6 + i) * 6) % W, y = H - ph * H; cx.globalAlpha = 0.6; R(x, y, 3, 3, '#ffffff'); R(x + 1, y + 1, 1, 1, '#f6b4d2'); cx.globalAlpha = 1; }
    for (let i = 0; i < 6; i++) if ((Math.floor(t / 250) + i) % 5 === 0) { const x = (i * 47) % W, y = hz * 0.3 + (i * 29) % (hz * 0.6); R(x - 1, y, 3, 1, '#ffffff'); R(x, y - 1, 1, 3, '#ffffff'); }
  }
  if (art === 'server') {
    A.leds.forEach((l, i) => { const on = Math.sin(i * 12.9898 + Math.floor(t / 240 + i * 0.37) * 78.233) > 0.1; if (on) R(l.x, l.y, 1, 1, i % 3 ? '#4fd6c0' : i % 5 ? '#62d68f' : '#f2c230'); });
    const s = A.screen; cx.save(); cx.beginPath(); cx.rect(s.x, s.y, s.w, s.h); cx.clip();
    for (let r = 0; r < s.h / 3 + 1; r++) { const y = s.y + ((r * 3 - t * 0.02) % s.h + s.h) % s.h, len = 4 + Math.floor(hash1(r + Math.floor(t * 0.02 / s.h) * 31) * (s.w - 8)); R(s.x + 2 + (r % 3) * 3, y, len, 1, r % 4 ? '#2a9c8c' : '#4fd6c0'); }
    cx.restore(); glow(s.x + s.w / 2, s.y + s.h / 2, '#2a9c8c', 20, 0.18);
    for (let k = 0; k < 8; k++) { const x = (k * 23 + 7) % W, y = ((t * 0.035 + k * 41) % (H + 20)) - 10; cx.globalAlpha = 0.4; R(x, y, 1, 5, '#4fd6c0'); cx.globalAlpha = 1; }
  }
}
