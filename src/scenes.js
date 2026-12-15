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

// ===== 새 배경 공용 부품 =====
function stars(R, rng, n, yMax, cols) { for (let i = 0; i < n; i++) R.set(Math.floor(rng() * R.W), Math.floor(rng() * yMax), C(cols[i % cols.length])); }
function cloudBands(R, hz, spec) {
  for (const [fy, col, seed, thick] of spec) { const y0 = Math.round(hz * fy), c = C(col); for (let x = 0; x < R.W; x++) { const th = Math.round(fbm(x / 16 + seed, 40 + seed, 3) * thick - 2); for (let y = 0; y < th; y++) if (dither(x, y0 + y, 0.6)) R.blend(x, y0 + y, c, 0.75); } }
}
function lightPool(R, x, y, rx, ry, col, a) { const c = C(col); for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) { const d = (i / rx) ** 2 + (j / ry) ** 2; if (d < 1 && dither(x + i, y + j, (1 - d) * a)) R.blend(x + i, y + j, c, 0.4); } }
function lampPost(R, A, x, y, h, opt = {}) {
  lightPool(R, x, y, 18, 6, opt.pool || '#c98a4a', 0.5);
  const wood = C(opt.wood || '#2a1e18');
  R.rect(x - 1, y - h, 2, h, wood); R.set(x - 1, y - h, C('#5e4a38')); R.rect(x - 1, y - h, 5, 1, wood);
  const lx = x + 3, ly = y - h + 2;
  R.rect(lx - 2, ly, 4, 5, C('#1c1612')); R.rect(lx - 1, ly + 1, 2, 3, C('#ffd27a')); R.set(lx - 1, ly + 3, C('#f29a3a'));
  (A.lamps = A.lamps || []).push({ x: lx, y: ly + 2, col: opt.glow || '#ffb347' });
}
function houseAt(R, A, rng, x0, w, h, roof, base, pal = {}) {
  const wall = C(pal.wall || '#3c3036'), beam = C(pal.beam || '#211a1f'), rf = C(pal.roof || '#211e2c'), rim = C(pal.rim || '#4a4458');
  R.rect(x0, base - h, w, h, wall);
  for (let x = x0; x < x0 + w; x += 5) R.rect(x, base - h, 1, h, beam);
  R.rect(x0, base - Math.round(h * 0.5), w, 1, beam);
  for (let j = 0; j <= roof; j++) { const half = Math.round((w / 2 + 2) * (j / roof)); R.rect(Math.round(x0 + w / 2 - half), base - h - roof + j, half * 2, 1, rf); R.set(Math.round(x0 + w / 2 - half), base - h - roof + j, rim); }
  const chx = x0 + Math.round(w * 0.7); R.rect(chx, base - h - roof + 1, 3, Math.round(roof * 0.6), beam); (A.chim = A.chim || []).push({ x: chx + 1, y: base - h - roof });
  for (let k = 0; k < Math.floor(w / 8); k++) { const wx = x0 + 3 + k * 8, wy = base - h + 3; if (rng() > (pal.win == null ? 0.8 : pal.win)) continue; lightPool(R, wx + 1, wy + 2, 5, 5, '#ffb347', 0.3); R.rect(wx, wy, 3, 4, C('#ffcf6a')); R.rect(wx, wy + 2, 3, 2, C('#f29a3a')); R.rect(wx + 1, wy, 1, 4, beam); (A.wins = A.wins || []).push({ x: wx + 1, y: wy + 2 }); }
  R.rect(x0 + Math.round(w * 0.3), base - 6, 3, 6, C('#1a1418'));
}
function pine(R, x, y, h, dark, light, snow) {
  const d = C(dark), l = C(light), s = snow ? C(snow) : null;
  for (let j = 0; j < h; j++) { const t = j / h, half = Math.round((1 - t) * h * 0.3 + ((j % 4) === 0 ? 1 : 0)); for (let i = -half; i <= half; i++) R.set(x + i, y - j, s && (j % 4 === 1) && Math.abs(i) < half ? s : i < 0 ? l : d); }
  R.rect(x - 1, y, 2, 2, C('#2a1e18'));
}
function deadTree(R, x, y, len, ang, w, col, depth, rng) {
  const c = C(col), x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
  for (let k = 0; k < w; k++) R.line(x + k - (w >> 1), y, x2 + (k - (w >> 1)) * 0.5, y2, c);
  if (depth <= 0 || len < 3) return;
  for (let i = 0; i < 2; i++) deadTree(R, x2, y2, len * (0.6 + rng() * 0.18), ang + (i ? 0.5 : -0.55) + (rng() - 0.5) * 0.5, Math.max(1, w - 1), col, depth - 1, rng);
}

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
  // ===== 새벽 들판: 해 뜨기 직전 안개 낀 농경지, 풍차와 농가, 허수아비 =====
  dawn(R, F, W, H, L, rng, A) {
    const hz = L.hz;
    vgrad(R, 0, hz + 2, ['#263562', '#33447a', '#4b5a8c', '#76739a', '#a98196', '#d69a8a', '#efb98c', '#f6d4a0']);
    stars(R, rng, 14, hz * 0.22, ['#7a86b8', '#c9d0ee']);
    const sx = Math.round(W * 0.24), sy = hz - 3;
    for (let y = -36; y <= 14; y++) for (let x = -50; x <= 50; x++) { const d = Math.hypot(x, y * 1.3); if (d < 50 && dither(sx + x, sy + y, (1 - d / 50) ** 1.5 * 0.85)) R.blend(sx + x, sy + y, C('#ffd9a0'), 0.45); }
    R.disc(sx, sy, 7, C('#ffe8bc')); R.disc(sx - 1, sy - 1, 5, C('#fffbe8'));
    cloudBands(R, hz, [[0.1, '#4a4c80', 3, 7], [0.28, '#8e7496', 11, 6], [0.48, '#dc9c88', 19, 5]]);
    ridge(R, hz - 6, hz * 0.3, 26, 77, '#6c7896', '#5e6a88', '#9aa2bc');
    hazeBand(R, hz - 22, hz - 2, '#e6b8a0', 0.55);
    ridge(R, hz + 1, hz * 0.12, 14, 79, '#4a6050', '#405446', '#7a8e6a');
    // 언덕 위 풍차 (날개는 움직임에서 그림)
    const mx = Math.round(W * 0.13), mb = hz - Math.round(hz * 0.07);
    for (let j = 0; j < 24; j++) { const half = Math.round(5.5 - j * 0.1); for (let i = -half; i <= half; i++) R.set(mx + i, mb - j, C(i < -half + 2 ? '#9a8e94' : i > half - 2 ? '#4e4656' : (j + (i & 1)) % 6 === 0 ? '#5e5664' : '#6e6474')); }
    for (let j = 0; j < 6; j++) { const half = 6 - j; R.rect(mx - half, mb - 24 - j, half * 2 + 1, 1, C(j === 0 ? '#2a1e1c' : '#3e2c28')); R.set(mx - half, mb - 24 - j, C('#6a4a3a')); }
    R.rect(mx - 1, mb - 5, 3, 5, C('#2a1e1c')); R.rect(mx + 1, mb - 15, 2, 2, C('#ffcf6a'));
    A.mill = { x: mx, y: mb - 22, r: 15 };
    // 오른쪽 농가 두 채 + 산울타리
    A.chim = []; A.wins = [];
    for (let x = Math.round(W * 0.45); x < W; x++) { const h = Math.round(3 + fbm(x / 5, 83) * 4); for (let y = 0; y < h; y++) R.set(x, hz + 1 - y, C(y === h - 1 ? '#5a7050' : '#2e3e30')); }
    houseAt(R, A, rng, Math.round(W * 0.66), 18, 11, 8, hz - 1, { wall: '#5a4a4a', beam: '#3a2c2c', roof: '#3e2e2c', rim: '#8a6a5a', win: 0.7 });
    houseAt(R, A, rng, Math.round(W * 0.84), 14, 9, 7, hz - 2, { wall: '#4e4246', beam: '#342a2c', roof: '#36282a', rim: '#7a5e52', win: 0.6 });
    // 밭고랑 (원근)
    const vx = W * 0.5, vyy = hz - 30, rows = ['#3e5a3c', '#43603f', '#3b573a', '#46653f'].map(C);
    for (let y = hz + 2; y < H; y++) { const t = (y - hz) / (H - hz); for (let x = 0; x < W; x++) {
      const k = Math.floor(((x - vx) / (y - vyy)) * 9 + 100), n = vnoise2(x / 9, y / 4, 84);
      let c = rows[k & 3];
      if (n > 0.72 && dither(x, y, 0.5)) c = C('#5e7a4c'); else if (n < 0.22 && dither(x, y, 0.5)) c = C('#2e4430');
      if (x < W * 0.4 && dither(x, y, (1 - t) * 0.35)) c = C('#7a8a5a');   // 해 쪽 아침빛
      R.set(x, y, c);
    } }
    // 흙길
    for (let y = hz + 2; y < H; y++) { const t = (y - hz) / (H - hz), cx0 = W * 0.6 - Math.sin(t * 2.4) * W * 0.16, hw = 2 + Math.pow(t, 1.3) * W * 0.14;
      for (let x = Math.floor(cx0 - hw); x <= cx0 + hw; x++) { const e = Math.abs(x - cx0) / hw; R.set(x, y, C(e > 0.85 ? '#5a4a38' : dither(x, y, 0.2) ? '#9a8266' : '#8a7258')); }
      if (rng() < t * 0.5) R.set(Math.round(cx0 + (rng() - 0.5) * hw * 1.4), y, C('#6e5a44'));
      if ((y - hz) % Math.max(5, Math.round(4 + t * 14)) === 0 && t > 0.08) { const px = Math.round(cx0 + hw + 3 + t * 6), ph = Math.round(3 + t * 9); R.rect(px, y - ph, 1 + Math.floor(t * 2), ph, C('#3a2a1e')); R.set(px, y - ph, C('#7a5a3e')); }   // 울타리 말뚝
    }
    hazeBand(R, hz + 2, hz + 22, '#c9a4a0', 0.45);
    // 허수아비
    const kx = Math.round(W * 0.38), ky = hz + 20;
    R.rect(kx, ky - 16, 1, 16, C('#3a2a1e')); R.rect(kx - 6, ky - 12, 13, 1, C('#3a2a1e'));
    R.rect(kx - 3, ky - 11, 7, 6, C('#6a4a5a')); R.disc(kx, ky - 15, 2, C('#c9a46a')); R.rect(kx - 3, ky - 18, 7, 2, C('#3a2a2a'));
    for (let i = 0; i < 40; i++) { const t = 0.3 + rng() * 0.7, y = Math.round(hz + t * (H - hz)), x = Math.round(rng() * W); R.set(x, y, C(['#e8e4f0', '#f2c230', '#c97a9a'][i % 3])); }
    A.dew = Array.from({ length: 18 }, () => ({ x: Math.round(rng() * W), y: Math.round(hz + 6 + rng() * (H - hz - 8)) }));
    A.stand = { top: '#55704a', hi: '#6e8a58', rim: '#33452e', side: '#5a4232', side2: '#402e22', th: 4, after: (R2, cx, cy, rx, ry) => { for (let i = 0; i < rx; i += 3) tuft(R2, cx - rx + i * 2 + 1, cy + Math.round(ry * 0.6 * Math.sin(i)), 2, '#2e4a2c', '#8aa86a'); } };
    for (let i = 0; i < 24; i++) { const x = W - 2 - rng() * 30, h = 7 + rng() * 12; for (let k = 0; k < h; k++) F.set(Math.round(x + Math.sin(k / h * 1.6) * (i % 2 ? 2 : -2)), H - 1 - k, C(k > h - 3 ? '#a8b07a' : i % 3 ? '#34502e' : '#283e26')); }
    F.rect(W - 9, H - 22, 3, 22, C('#3a2a1e')); F.rect(W - 9, H - 22, 1, 22, C('#6a4e36')); F.rect(W - 30, H - 15, 24, 2, C('#4a3624'));
    A.birds = true; A.mist = '#d8b4ac';
    return { dark: '#141626' };
  },

  // ===== 폐광 갱도: 버팀목이 이어진 땅속 굴, 빛나는 전기 결정과 은빛 광맥, 낡은 전구 =====
  shaft(R, F, W, H, L, rng, A) {
    const hz = L.hz, vx = Math.round(W * 0.34), vy = hz - 12;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const n = vnoise2(x / 7, y / 5, 81), m = vnoise2(x / 3, y / 2.4, 82);
      let c = n > 0.62 ? '#2c2834' : n < 0.3 ? '#15131b' : '#201d28';
      if (m > 0.8 && dither(x, y, 0.5)) c = '#383344';
      if (m < 0.12) c = '#0f0d14';
      R.set(x, y, C(c));
    }
    // 은빛 광맥
    for (let k = 0; k < 7; k++) { let x = rng() * W, y = rng() * hz; for (let i = 0; i < 22; i++) { R.set(x, y, C(i % 4 ? '#8a8ea0' : '#cfd4e0')); x += 1; y += Math.sin(i * 0.5 + k) * 0.8; } }
    // 굴 안쪽 (멀수록 어둡게)
    const fr = [];
    for (let k = 0; k < 6; k++) { const s = 0.18 + k * 0.17; fr.push({ hw: Math.round(W * 0.5 * s), top: Math.round(vy - hz * 0.8 * s), bot: Math.round(vy + (H - vy) * 0.18 * s + 2), w: Math.max(1, Math.round(1 + k * 0.8)) }); }
    const big = fr[fr.length - 1];
    for (let y = big.top; y <= big.bot; y++) for (let x = vx - big.hw; x <= vx + big.hw; x++) { const d = Math.max(Math.abs(x - vx) / big.hw, (y - vy) / (big.bot - vy + 1), (vy - y) / (vy - big.top + 1)); R.set(x, y, C(d < 0.25 ? '#050408' : d < 0.5 ? (dither(x, y, (d - 0.25) * 4) ? '#100e16' : '#050408') : dither(x, y, (d - 0.5) * 2) ? '#1c1924' : '#100e16')); }
    A.lamps = [];
    for (const f of fr) {
      const wood = C('#4a3020'), lit = C('#7a5232'), dk = C('#2a1a10');
      R.rect(vx - f.hw, f.top, f.w + 1, f.bot - f.top, wood); R.rect(vx - f.hw, f.top, 1, f.bot - f.top, lit);
      R.rect(vx + f.hw - f.w, f.top, f.w + 1, f.bot - f.top, dk);
      R.rect(vx - f.hw - 1, f.top - f.w, f.hw * 2 + 3, f.w + 1, wood); R.rect(vx - f.hw - 1, f.top - f.w, f.hw * 2 + 3, 1, lit);
      if (f.w >= 2) { R.line(vx - f.hw + f.w, f.top + 1, vx - f.hw + f.w + f.w * 3, f.top + f.w * 3 + 1, wood); R.line(vx + f.hw - f.w, f.top + 1, vx + f.hw - f.w - f.w * 3, f.top + f.w * 3 + 1, dk); }
      A.lamps.push({ x: vx + Math.round(f.hw * 0.3), y: f.top + f.w + 2 + Math.round(f.w * 1.5), col: '#ffe9a0', buzz: true, r: 4 + f.w * 2 });
      R.line(vx + Math.round(f.hw * 0.3), f.top, vx + Math.round(f.hw * 0.3), f.top + f.w + 1 + Math.round(f.w * 1.5), C('#111018'));
      R.rect(vx + Math.round(f.hw * 0.3) - 1, f.top + f.w + 1 + Math.round(f.w * 1.5), 2, 2, C('#ffe9a0'));
    }
    // 전기 결정 무리 (벽에 박힘)
    A.crys = [];
    const crystal = (x, y, s, col, hi) => { for (let i = 0; i < 4; i++) { const ox = x + (i - 1.5) * s * 1.4, h = Math.round(s * (2 + (i % 2) * 1.6)), lean = (i - 1.5) * 0.4; for (let j = 0; j < h; j++) { const w = Math.max(1, Math.round(s * 0.7 * (1 - j / h * 0.6))); for (let q = 0; q < w; q++) R.set(Math.round(ox + lean * j + q), y - j, C(q === 0 ? hi : j > h - 2 ? '#ffffff' : col)); } } A.crys.push({ x, y: y - s * 2, col }); };
    crystal(Math.round(W * 0.08), Math.round(hz * 0.62), 2, '#e8c23a', '#fff6a0');
    crystal(Math.round(W * 0.88), Math.round(hz * 0.48), 2, '#3ac8e0', '#b8f6ff');
    crystal(Math.round(W * 0.68), Math.round(hz * 0.2), 1, '#e8c23a', '#fff6a0');
    crystal(Math.round(W * 0.95), hz + 10, 3, '#3ac8e0', '#b8f6ff');
    crystal(Math.round(W * 0.04), hz + 26, 2, '#e8c23a', '#fff6a0');
    // 바닥: 자갈 깔린 굴 바닥 + 레일
    for (let y = vy + 4; y < H; y++) { const t = (y - vy) / (H - vy), hw = 6 + t * W * 0.9; for (let x = Math.floor(vx - hw); x <= vx + hw; x++) { const n = vnoise2(x / 5, y / 2.5, 85); R.set(x, y, C(n > 0.66 ? '#3e3846' : n < 0.3 ? '#1e1b24' : dither(x, y, t * 0.6) ? '#302b38' : '#26222e')); } }
    const railX = y => vx + (y - vy) * 0.08, gauge = y => 1 + (y - vy) * 0.2;
    for (let y = vy + 2; y < H; y++) { const cx0 = railX(y), gw = gauge(y); if ((y - vy) % Math.max(2, Math.round(1.5 + (y - vy) * 0.1)) === 0) R.rect(Math.round(cx0 - gw - 2), y, Math.round(gw * 2 + 5), 1 + Math.floor((y - vy) / 70), C('#3a2a1e')); for (const sd of [-1, 1]) { const x = Math.round(cx0 + sd * gw); R.set(x, y, C('#8a8a98')); R.set(x + 1, y, C('#4a4856')); } }
    // 물웅덩이(결정 빛이 비침), 쓰러진 광차, 상자
    for (let y = -2; y <= 2; y++) for (let x = -12; x <= 12; x++) if ((x / 12) ** 2 + (y / 2.5) ** 2 <= 1) R.set(Math.round(W * 0.78) + x, hz + 44 + y, C(y < 0 ? '#1a2a3a' : '#142230'));
    R.rect(Math.round(W * 0.74), hz + 43, 6, 1, C('#3ac8e0'));
    const cx1 = Math.round(W * 0.12), cy1 = hz + 12;
    for (let j = 0; j < 7; j++) R.rect(cx1 - 8 + j, cy1 - 7 + j, 14, 1, C(j === 0 ? '#5e5e6c' : '#34343e'));
    R.disc(cx1 + 6, cy1 + 1, 2, C('#15141a'));
    R.rect(Math.round(W * 0.56), hz + 6, 10, 8, C('#4a3424')); R.rect(Math.round(W * 0.56), hz + 6, 10, 1, C('#7a5638')); R.line(Math.round(W * 0.56), hz + 6, Math.round(W * 0.56) + 9, hz + 13, C('#2a1c12'));
    A.stand = { top: '#3e3846', hi: '#544c5e', rim: '#211e28', side: '#2a2632', side2: '#1a1820', th: 4, pattern: (x, y, d) => ((x * 5 + y * 11) % 13 === 0 && d < 0.6) ? C('#6a6278') : null };
    for (let y = 0; y < H; y++) { F.set(W - 1, y, C('#2a1a10')); F.set(W - 2, y, C('#4a3020')); F.set(W - 3, y, C('#4a3020')); F.set(W - 4, y, C('#6a4630')); }
    for (let y = 0; y < 30; y++) if (y % 3 !== 2) F.set(W - 10 + (y % 6 < 3 ? 0 : 1), y, C(y % 3 ? '#6a6878' : '#3a3846'));
    A.drips = true;
    return { dark: '#030306' };
  },

  // ===== 안개 항구: 밤 부두, 등대와 묶인 낡은 배, 떠다니는 얼음 조각 =====
  harbor(R, F, W, H, L, rng, A) {
    const hz = L.hz, sea = Math.round(hz * 0.58);
    vgrad(R, 0, sea + 1, ['#0a0f1e', '#101828', '#172236', '#1f2c42', '#2a384e', '#3a475c']);
    stars(R, rng, 18, sea * 0.5, ['#3a4a6a', '#8a9ac0']);
    const mx = Math.round(W * 0.62), my = Math.round(hz * 0.18);
    for (let y = -24; y <= 24; y++) for (let x = -30; x <= 30; x++) { const d = Math.hypot(x, y); if (d < 30 && dither(mx + x, my + y, (1 - d / 30) ** 1.6 * 0.7)) R.blend(mx + x, my + y, C('#9aa8c0'), 0.35); }
    R.disc(mx, my, 6, C('#cfd6e0')); R.disc(mx + 2, my - 1, 5, C('#a8b2c4'));
    cloudBands(R, hz, [[0.08, '#1a2234', 5, 8], [0.26, '#26304a', 9, 6]]);
    vgrad(R, sea, hz + 1, ['#22324a', '#1b2a40', '#152238', '#101c30']);
    for (let i = 0; i < 34; i++) { const y = sea + 1 + Math.floor(rng() * (hz - sea - 1)), x = rng() * W, w = 2 + (y - sea) * 0.35; R.rect(Math.round(x), y, Math.round(w), 1, C(i % 3 ? '#2e4460' : '#4a6488')); }
    for (let x = mx - 3; x <= mx + 3; x++) for (let y = sea + 1; y < hz; y += 2) if (dither(x, y, 0.5)) R.set(x + Math.round(Math.sin(y) * 2), y, C('#8a9ab8'));
    // 등대 곶 (오른쪽)
    const lx = Math.round(W * 0.9);
    for (let x = -22; x < 22; x++) { const h = Math.round(9 * Math.cos(x / 22 * Math.PI / 2) + 1 + fbm(x / 3, 87) * 3); R.rect(lx + x, sea - h + 2, 1, h, C(x < -4 ? '#2a2e38' : '#1e2128')); }
    for (let j = 0; j < 22; j++) { const half = Math.round(3 - j * 0.05); R.rect(lx - half, sea - 6 - j, half * 2 + 1, 1, C(Math.floor(j / 5) % 2 ? '#8a3a34' : '#c8c4bc')); R.set(lx + half, sea - 6 - j, C('#4a4448')); }
    R.rect(lx - 3, sea - 31, 7, 3, C('#2a2a30')); R.rect(lx - 2, sea - 30, 5, 1, C('#fff0b0')); R.rect(lx - 2, sea - 33, 5, 2, C('#3a3a42'));
    A.light = { x: lx, y: sea - 30 };
    // 낡은 범선 (왼쪽, 정박)
    const bx = Math.round(W * 0.24), by = sea + 2;
    for (let i = -24; i <= 22; i++) { const d = Math.round(6 - Math.abs(i) * 0.12 - (i > 14 ? (i - 14) * 0.5 : 0)); R.rect(bx + i, by - 6, 1, Math.max(1, d), C(i < -18 ? '#3a2618' : '#2a1c12')); R.set(bx + i, by - 6, C('#5a3e28')); }
    for (const [ox, hgt] of [[-10, 40], [8, 34]]) { R.rect(bx + ox, by - 6 - hgt, 1, hgt, C('#2a1c12')); for (let k = 0; k < 3; k++) { const yy = by - 6 - hgt + 4 + k * 10, ww = 10 - k * 2; R.rect(bx + ox - ww, yy, ww * 2 + 1, 1, C('#2a1c12')); if (k < 2) for (let q = 0; q < 6; q++) R.set(bx + ox - ww + 1 + q * 3, yy + 1, C('#4a4a54')); } R.line(bx + ox, by - 6 - hgt, bx - 24, by - 7, C('#1a1410')); R.line(bx + ox, by - 6 - hgt, bx + 22, by - 7, C('#1a1410')); }
    A.lamps = [{ x: bx + 20, y: by - 10, col: '#ffb347' }]; R.rect(bx + 19, by - 11, 2, 2, C('#ffd27a'));
    // 부두 창고 (오른쪽 뒤)
    A.chim = []; A.wins = [];
    houseAt(R, A, rng, Math.round(W * 0.55), 24, 12, 6, hz - 1, { wall: '#2e2c34', beam: '#1c1a20', roof: '#1a1820', rim: '#3e3c4a', win: 0.8 });
    // 떠다니는 얼음 조각
    for (let i = 0; i < 9; i++) { const x = Math.round(rng() * W), y = Math.round(sea + 3 + rng() * (hz - sea - 6)), w = 2 + Math.round((y - sea) * 0.2); R.rect(x, y, w, 1, C('#d8e8f2')); R.rect(x + 1, y + 1, Math.max(1, w - 1), 1, C('#7a9ab4')); }
    // 돌 부두 가장자리 + 나무 판자 바닥
    for (let x = 0; x < W; x++) for (let y = hz - 1; y < hz + 4; y++) R.set(x, y, C(y === hz - 1 ? '#6a6e78' : (x + (y > hz + 1 ? 4 : 0)) % 9 === 0 ? '#22242c' : '#3e424c'));
    for (let y = hz + 4; y < H; y++) { const t = (y - hz) / (H - hz), bh = Math.max(2, Math.round(2 + t * 7)), row = Math.floor(Math.pow((y - hz - 4) / 1.6, 0.78));
      for (let x = 0; x < W; x++) { const off = (row * 37) % 23, seam = (x + off) % Math.round(26 + t * 30) === 0; const gap = (y - hz - 4) % bh === 0; const n = vnoise2(x / 14, row, 88);
        R.set(x, y, C(gap ? '#120e0c' : seam ? '#1e1814' : n > 0.6 ? '#4a3a2e' : n < 0.3 ? '#2e241c' : '#3c3026')); }
    }
    // 계류 말뚝, 그물, 상자, 등불
    for (const [px, py, ph] of [[0.1, 0.12, 12], [0.48, 0.08, 9]]) { const x = Math.round(W * px), y = Math.round(hz + 4 + (H - hz) * py); R.rect(x - 2, y - ph, 5, ph, C('#2e2218')); R.rect(x - 2, y - ph, 1, ph, C('#5a4430')); R.rect(x - 3, y - ph - 1, 7, 2, C('#3a2c20')); R.line(x - 2, y - ph + 3, x + 3, y - ph + 4, C('#8a7a5a')); }
    for (let i = 0; i < 14; i++) for (let j = 0; j < 5; j++) if ((i + j) % 2 === 0) R.set(Math.round(W * 0.06) + i, hz + 30 + j, C('#5a6a6a'));
    R.rect(Math.round(W * 0.3), hz + 8, 10, 8, C('#3a2a1e')); R.rect(Math.round(W * 0.3), hz + 8, 10, 1, C('#6a4e34')); R.rect(Math.round(W * 0.3) + 8, hz + 4, 7, 12, C('#2e2218')); R.rect(Math.round(W * 0.3) + 8, hz + 4, 7, 1, C('#5a4430'));
    lampPost(R, A, Math.round(W * 0.94), Math.round(hz + (H - hz) * 0.28), 28, { pool: '#8a7a6a' });
    A.stand = { top: '#4a3c30', hi: '#5e4c3c', rim: '#241c16', side: '#2e241c', side2: '#1e1812', th: 4, pattern: (x, y) => (Math.abs(y) % 3 === 0 ? C('#2e241c') : null) };
    F.disc(W - 14, H - 6, 7, C('#2a2a30')); F.disc(W - 15, H - 7, 5, C('#3e3e48')); F.rect(W - 18, H - 16, 8, 6, C('#2a2a30'));
    for (let a = 0; a < 3; a++) for (let i = 0; i < 22; i++) { const an = i / 22 * Math.PI * 2; F.set(Math.round(W - 38 + Math.cos(an) * (7 - a * 2)), Math.round(H - 5 + Math.sin(an) * (3 - a * 0.6)), C(a % 2 ? '#8a7a5a' : '#6a5a40')); }
    A.fogBands = '#6a7890'; A.snow = 0.35;
    return { dark: '#04060c' };
  },

  // ===== 검은 숲: 뒤틀린 고목, 버려진 오두막, 까마귀, 낮게 깔린 안개 =====
  darkwood(R, F, W, H, L, rng, A) {
    const hz = L.hz;
    vgrad(R, 0, hz + 2, ['#07080e', '#0c0f18', '#121722', '#18202c', '#1f2834', '#26303c']);
    stars(R, rng, 10, hz * 0.3, ['#3a4258', '#7a84a0']);
    const mx = Math.round(W * 0.3), my = Math.round(hz * 0.22);
    for (let y = -22; y <= 22; y++) for (let x = -22; x <= 22; x++) { const d = Math.hypot(x, y); if (d < 22 && dither(mx + x, my + y, (1 - d / 22) ** 1.6 * 0.7)) R.blend(mx + x, my + y, C('#8a94a8'), 0.3); }
    R.disc(mx, my, 6, C('#d8dccc')); R.disc(mx - 2, my + 1, 1, C('#b8bcac')); R.disc(mx + 2, my - 2, 1, C('#b8bcac'));
    // 먼 나무 줄
    for (let x = 0; x < W; x++) { const h = Math.round(hz * 0.32 + fbm(x / 4, 91, 3) * hz * 0.3 + (x % 7 === 0 ? 6 : 0)); for (let y = hz + 1 - h; y <= hz + 1; y++) R.set(x, y, C('#12161e')); }
    hazeBand(R, Math.round(hz * 0.55), hz + 2, '#3a4454', 0.55);
    for (let x = 0; x < W; x++) { const h = Math.round(hz * 0.18 + fbm(x / 6, 92, 3) * hz * 0.22); for (let y = hz + 1 - h; y <= hz + 1; y++) R.set(x, y, C(y === hz + 1 - h ? '#1e2a26' : '#0c100e')); }
    // 버려진 오두막 (왼쪽)
    A.chim = []; A.wins = [];
    const hx = Math.round(W * 0.14), hb = hz + 2;
    R.rect(hx, hb - 14, 22, 14, C('#1e1a1a')); for (let y = hb - 14; y < hb; y += 3) R.rect(hx, y, 22, 1, C('#141010'));
    for (let j = 0; j <= 9; j++) { const half = Math.round(13 * j / 9); R.rect(hx + 11 - half, hb - 23 + j, half * 2, 1, C('#141218')); R.set(hx + 11 - half, hb - 23 + j, C('#2e2a34')); }
    R.rect(hx + 15, hb - 21, 3, 4, C('#0a080a'));                       // 무너진 지붕 구멍
    R.rect(hx + 4, hb - 10, 4, 4, C('#a8b85a')); R.rect(hx + 5, hb - 9, 1, 3, C('#141010')); A.wins.push({ x: hx + 6, y: hb - 8, col: '#a8c85a' });
    R.rect(hx + 12, hb - 8, 5, 8, C('#0c0a0a'));
    // 뒤틀린 고목들
    const trunk = (x, y, len, w) => { const a = -Math.PI / 2 + (rng() - 0.5) * 0.2, st = rng() * 1e6; let s0 = st; const r2 = () => { s0 = (s0 * 9301 + 49297) % 233280; return s0 / 233280; }; deadTree(R, x - 1, y, len, a, w, '#3a4448', 4, r2); s0 = st; deadTree(R, x, y, len, a, w, '#0e1212', 4, r2); };   // 왼쪽(달 쪽) 가장자리만 밝게
    trunk(Math.round(W * 0.48), hz + 6, 26, 4); trunk(Math.round(W * 0.9), hz + 14, 34, 5); trunk(Math.round(W * 0.04), hz + 20, 30, 4);
    A.ravens = [{ x: Math.round(W * 0.47), y: hz - 20 }, { x: Math.round(W * 0.88), y: hz - 26 }];
    for (const r of A.ravens) { R.rect(r.x - 1, r.y - 2, 3, 2, C('#050506')); R.set(r.x + 2, r.y - 2, C('#050506')); R.set(r.x - 2, r.y - 1, C('#050506')); }
    // 이끼 낀 숲 바닥, 뿌리, 낙엽
    const g = ['#141c18', '#18221c', '#1c2820', '#212e24', '#263428'].map(C);
    for (let y = hz + 2; y < H; y++) { const t = (y - hz) / (H - hz); for (let x = 0; x < W; x++) { let c = bandPick(g, x, y, t); const n = vnoise2(x / (10 + t * 10), y / (3 + t * 6), 93); if (n > 0.72 && dither(x, y, 0.5)) c = C('#2e3e2e'); if (n < 0.22 && dither(x, y, 0.5)) c = C('#0e1410'); if (vnoise2(x / 2, y / 2, 94) > 0.86) c = C(['#4a2e1e', '#5a3a20', '#3a2a1a'][(x + y) % 3]); R.set(x, y, c); } }
    for (let i = 0; i < 7; i++) { let x = rng() * W, y = hz + 6 + rng() * (H - hz - 10); for (let k = 0; k < 26; k++) { R.set(x, y, C('#0c0e0c')); R.set(x, y + 1, C('#2a3426')); x += 1; y += Math.sin(k * 0.4 + i) * 0.6; } }
    A.mush = [];
    for (let i = 0; i < 6; i++) { const x = Math.round(6 + rng() * (W - 12)), y = Math.round(hz + 4 + Math.pow(rng(), 1.4) * (H - hz) * 0.8); R.rect(x, y - 2, 1, 2, C('#8a9080')); R.rect(x - 1, y - 3, 3, 1, C('#5ab0a0')); A.mush.push({ x, y: y - 3, c: '#5ab0a0' }); }
    A.stand = { top: '#2a3626', hi: '#3a4a32', rim: '#141c14', side: '#2a1e16', side2: '#1a120e', th: 5, after: (R2, cx, cy, rx, ry) => { for (let i = 0; i < rx; i += 4) R2.set(cx - rx + i * 2 + 2, cy + Math.round(ry * 0.4 * Math.sin(i)), C('#5a3a20')); } };
    for (let i = 0; i < 4; i++) { const bx = W - 3 - i * 7, len = 18 + i * 4; for (let k = 0; k < len; k++) { const x = Math.round(bx - k * 0.7), y = H - 1 - Math.round(k * 0.9 - k * k * 0.02); F.set(x, y, C('#0a0c0a')); F.set(x + 1, y, C('#16201a')); if (k % 3 === 0) { F.set(x - 2, y + 1, C('#1a2a1c')); F.set(x + 2, y - 1, C('#22342a')); } } }
    for (let y = 0; y < 40; y++) F.set(W - 16 + Math.round(Math.sin(y / 5) * 1.5), y, C(y % 4 ? '#1a2a1c' : '#2a3e2a'));
    A.fireflies = true; A.fog = '#5a6674';
    return { dark: '#020304' };
  },

  // ===== 대장간 협곡: 붉은 바위 협곡, 용광로 건물과 굴뚝, 쇳물 수로와 돌다리 =====
  forge(R, F, W, H, L, rng, A) {
    const hz = L.hz;
    vgrad(R, 0, hz + 2, ['#100709', '#1c0b0e', '#2a0f12', '#3e1614', '#5a2016', '#7e3018']);
    cloudBands(R, hz, [[0.1, '#2a1416', 3, 9], [0.32, '#3e1c18', 7, 7], [0.55, '#6a2a1a', 13, 5]]);
    // 가운데 먼 용광로 건물
    const fx0 = Math.round(W * 0.38), fw = Math.round(W * 0.3), fb = hz + 1, fh = Math.round(hz * 0.36);
    R.rect(fx0, fb - fh, fw, fh, C('#2a1e1e')); for (let y = fb - fh; y < fb; y += 4) for (let x = fx0 + ((y / 4) % 2 ? 0 : 3); x < fx0 + fw; x += 7) R.rect(x, y, 6, 3, C('#342626'));
    R.rect(fx0, fb - fh, 2, fh, C('#4a3434'));
    const dx = fx0 + Math.round(fw * 0.35), dw = 12, dh = Math.round(fh * 0.6);
    for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) { const ax = (x - dw / 2) / (dw / 2), ay = y / 6; if (y < 6 && ax * ax + (1 - ay) ** 2 > 1) continue; const g = 1 - y / dh * 0.3 - Math.abs(ax) * 0.4; R.set(dx + x, fb - dh + y, C(g > 0.75 ? '#ffe08a' : g > 0.55 ? '#ffa040' : '#d0501e')); }
    A.furnace = { x: dx + dw / 2, y: fb - dh / 2 };
    A.chim = [];
    for (const [cx0, ch] of [[fx0 + 4, 26], [fx0 + fw - 9, 32]]) { R.rect(cx0, fb - fh - ch, 6, ch, C('#1e1616')); R.rect(cx0, fb - fh - ch, 1, ch, C('#3a2a2a')); R.rect(cx0 - 1, fb - fh - ch, 8, 2, C('#2a1e1e')); A.chim.push({ x: cx0 + 3, y: fb - fh - ch, spark: true }); }
    // 양쪽 협곡 벽
    const wall = (side) => { for (let x = 0; x < W; x++) { const d = side < 0 ? x / (W * 0.38) : (W - 1 - x) / (W * 0.36); if (d > 1) continue; const top = Math.round(hz * (0.05 + d * 0.9) + (fbm(x / 6, side < 0 ? 95 : 96, 3) - 0.5) * 10); for (let y = top; y < hz + 6 + Math.round((1 - d) * 18); y++) { const strata = Math.floor((y + Math.round(fbm(x / 8, 97) * 6)) / 6) % 3; let c = ['#3a201c', '#321a18', '#2a1614'][strata]; const n = vnoise2(x / 4, y / 3, 98); if (n > 0.72 && dither(x, y, 0.6)) c = '#4e2a22'; if (n < 0.2) c = '#1c0e0c'; if ((side < 0 ? x : W - x) > 2 && y - top < 2) c = '#7a3a24'; R.set(x, y, C(c)); } } };
    wall(-1); wall(1);
    hazeBand(R, hz - 16, hz + 4, '#8a3a1e', 0.5);
    // 바닥 (그을음 현무암)
    for (let y = hz + 2; y < H; y++) { const t = (y - hz) / (H - hz); for (let x = 0; x < W; x++) { if (R.get(x, y)[0] > 40 && y < hz + 24 && R.has(x, y) && (x < W * 0.3 || x > W * 0.75)) continue; const n = vnoise2(x / (7 + t * 8), y / (2 + t * 5), 99); R.set(x, y, C(n > 0.7 ? '#3a2a26' : n < 0.26 ? '#140c0c' : dither(x, y, t * 0.5) ? '#2a1e1c' : '#221816')); } }
    // 쇳물 수로 (용광로 → 왼쪽 아래)
    const chX = y => fx0 + fw * 0.45 - (y - fb) * 0.55 + Math.sin((y - fb) / 18) * 6, chW = y => 1.5 + (y - fb) * 0.055;
    A.lava = [];
    for (let y = fb; y < H; y++) { const cx0 = chX(y), w = chW(y); for (let x = Math.floor(cx0 - w - 2); x <= cx0 + w + 2; x++) { const e = Math.abs(x - cx0) - w; R.set(x, y, C(e > 1 ? '#1a1010' : e > 0 ? '#5a2416' : Math.abs(x - cx0) < w * 0.35 ? '#ffe08a' : dither(x, y, 0.5) ? '#ffa040' : '#e8702a')); } if ((y - fb) % 6 === 0) A.lava.push({ x: cx0, y, w }); }
    // 돌다리
    const by = Math.round(hz + (H - hz) * 0.32), bx = Math.round(chX(by));
    R.rect(bx - 16, by - 3, 32, 4, C('#4a3a36')); R.rect(bx - 16, by - 3, 32, 1, C('#7a6260')); for (let x = -16; x < 16; x += 4) R.set(bx + x, by - 1, C('#2a201e'));
    for (let x = -10; x <= 10; x++) { const h = Math.round(Math.sqrt(Math.max(0, 100 - x * x)) * 0.35); R.rect(bx + x, by + 1, 1, Math.max(1, 4 - h), C('#2a201e')); }
    // 모루와 쇳덩이
    const ax = Math.round(W * 0.84), ay = hz + 30;
    R.rect(ax - 6, ay - 5, 13, 3, C('#3a3a44')); R.rect(ax - 8, ay - 5, 3, 2, C('#3a3a44')); R.rect(ax - 3, ay - 2, 6, 4, C('#2a2a32')); R.rect(ax - 5, ay + 2, 10, 2, C('#2a2a32')); R.rect(ax - 6, ay - 5, 13, 1, C('#6a6a78'));
    R.rect(ax - 2, ay - 7, 5, 2, C('#ffb347')); A.anvil = { x: ax, y: ay - 7 };
    for (let i = 0; i < 26; i++) { const t = Math.pow(rng(), 0.7), y = Math.round(hz + 4 + t * (H - hz - 6)), x = Math.round(rng() * W); R.rect(x, y, 2, 1, C(i % 3 ? '#4a4a54' : '#7a7a86')); }
    A.stand = { top: '#3a2a26', hi: '#4e3a32', rim: '#1a1010', side: '#2a1a16', side2: '#180e0c', th: 4, pattern: (x, y, d) => ((x * 7 + y * 3) % 19 === 0 && d < 0.6 ? C('#e8702a') : null) };
    for (let i = 0; i < 5; i++) { const x = W - 8 - i * 9, y = H - 4 - (i % 2) * 5; F.rect(x - 4, y - 3, 9, 4, C('#3a3a44')); F.rect(x - 4, y - 3, 9, 1, C('#7a7a88')); F.rect(x + 3, y - 2, 2, 3, C('#24242c')); }
    for (let y = 0; y < 44; y++) { const x = W - 22 + Math.round(Math.sin(y / 9) * 1); F.set(x, y, C(y % 3 === 1 ? '#2a2a32' : '#5a5a66')); F.set(x + 1, y, C(y % 3 === 1 ? '#5a5a66' : '#2a2a32')); }
    F.rect(W - 27, 44, 11, 8, C('#2a2a32')); F.rect(W - 26, 45, 9, 3, C('#ffb347')); F.rect(W - 26, 45, 9, 1, C('#ffe08a'));
    A.embers = true;
    return { dark: '#060203' };
  },

  // ===== 얼어붙은 고개 (희귀): 설산과 얼어붙은 성문, 눈 덮인 소나무, 오로라 =====
  pass(R, F, W, H, L, rng, A) {
    const hz = L.hz;
    vgrad(R, 0, hz + 2, ['#0c1430', '#121c3e', '#1a2a4e', '#26385e', '#384a70', '#52648a', '#70809e']);
    stars(R, rng, 34, hz * 0.6, ['#4a5a8a', '#c9d6f2', '#8aa0d0']);
    ridge(R, hz - 2, hz * 0.62, 20, 101, '#3e4c72', '#334064', '#6a7aa0', { snow: '#e6eef8', snowShade: '#aebcd8', snowLine: Math.round(hz - 2 - hz * 0.3) });
    hazeBand(R, hz - 20, hz - 2, '#8a9ab8', 0.45);
    ridge(R, hz + 2, hz * 0.3, 13, 103, '#4a5878', '#3e4a6a', '#7a88a8', { snow: '#dfe8f4', snowShade: '#a8b6d0', snowLine: Math.round(hz + 2 - hz * 0.14) });
    // 얼어붙은 성문 (가운데 오른쪽)
    const gx = Math.round(W * 0.5), gb = hz + 2, gw = Math.round(W * 0.46), gh = 22;
    R.rect(gx, gb - gh, gw, gh, C('#3a4258')); for (let y = gb - gh; y < gb; y += 4) for (let x = gx + ((y / 4) % 2 ? 0 : 4); x < gx + gw; x += 9) R.rect(x, y, 8, 3, C('#465070'));
    for (let x = gx; x < gx + gw; x += 6) R.rect(x, gb - gh - 3, 4, 3, C('#3a4258'));
    R.rect(gx, gb - gh - 3, gw, 1, C('#e6eef8')); for (let x = gx; x < gx + gw; x += 6) R.rect(x, gb - gh - 4, 4, 1, C('#e6eef8'));
    const tx = gx + Math.round(gw * 0.42);
    R.rect(tx - 7, gb - gh - 14, 15, gh + 14, C('#323a50')); R.rect(tx - 7, gb - gh - 14, 2, gh + 14, C('#56607e'));
    for (let j = 0; j <= 8; j++) { const half = Math.round(9 * j / 8); R.rect(tx - half, gb - gh - 22 + j, half * 2 + 1, 1, C(j < 2 ? '#e6eef8' : '#262c3c')); }
    for (let y = 0; y < 12; y++) for (let x = 0; x < 9; x++) { if (y < 4 && ((x - 4) ** 2) / 16 + ((4 - y) ** 2) / 16 > 1) continue; R.set(tx - 4 + x, gb - 12 + y, C('#141826')); }
    for (let i = 0; i < 10; i++) { const ix = gx + 3 + Math.round(i * gw / 10), ih = 2 + (i * 7) % 5; R.line(ix, gb - gh, ix, gb - gh + ih, C('#c8e4f4')); }
    A.torches = [{ x: tx - 10, y: gb - 14 }, { x: tx + 10, y: gb - 14 }];
    for (const t of A.torches) { R.rect(t.x, t.y, 1, 4, C('#3a2a1e')); R.rect(t.x - 1, t.y - 2, 3, 2, C('#ffb347')); }
    // 눈 덮인 소나무
    for (const [px, pb, ph] of [[0.06, hz + 10, 30], [0.16, hz + 4, 22], [0.28, hz + 2, 16], [0.97, hz + 8, 28]]) pine(R, Math.round(W * px), pb, ph, '#1e3434', '#2e4a46', '#e6eef8');
    // 눈 바닥 + 발자국 길
    const sn = ['#9aaccc', '#aebedc', '#c2d0e8', '#d4e0f2', '#e2ecf8'].map(C);
    for (let y = hz + 2; y < H; y++) { const t = (y - hz) / (H - hz); for (let x = 0; x < W; x++) { let c = bandPick(sn, x, y, Math.pow(t, 0.7)); const n = vnoise2(x / (12 + t * 12), y / (3 + t * 6), 104); if (n > 0.7 && dither(x, y, 0.5)) c = C('#f2f6fc'); if (n < 0.26 && dither(x, y, 0.5)) c = C('#8a9cc0'); R.set(x, y, c); } }
    for (let y = hz + 4; y < H; y += 3) { const t = (y - hz) / (H - hz), cx0 = W * 0.6 - Math.sin(t * 2.2) * W * 0.12, s = 1 + Math.floor(t * 2.5); R.rect(Math.round(cx0 - 2 - s), y, s, Math.max(1, s - 1), C('#7a8cb0')); R.rect(Math.round(cx0 + 2 + (y % 2)), y + 1, s, Math.max(1, s - 1), C('#7a8cb0')); }
    // 표지판
    const sgx = Math.round(W * 0.88), sgy = hz + 34;
    R.rect(sgx, sgy - 16, 2, 16, C('#3a2a1e')); R.rect(sgx - 8, sgy - 15, 14, 4, C('#5a4230')); R.rect(sgx - 8, sgy - 15, 14, 1, C('#e6eef8')); R.rect(sgx - 2, sgy - 9, 12, 4, C('#5a4230')); R.rect(sgx - 2, sgy - 9, 12, 1, C('#e6eef8'));
    A.stand = { top: '#d4e0f2', hi: '#f2f6fc', rim: '#8a9cc0', side: '#6a7aa0', side2: '#4e5c80', th: 4 };
    for (let k = 0; k < 3; k++) { const by = H - 4 - k * 9, bl = 30 - k * 6; for (let i = 0; i < bl; i++) { const x = W - 1 - i, y = by + Math.round(i * 0.25); F.set(x, y, C('#1e3434')); F.set(x, y - 1, C(i % 3 ? '#2e4a46' : '#1e3434')); if (i % 2 === 0) F.set(x, y - 2, C('#e6eef8')); } }
    A.aurora = true; A.snow = 1; A.wind = true;
    return { dark: '#060a18' };
  },

  // ===== 폐허 성채 (희귀): 폭풍 치는 밤, 무너진 성탑, 쓰러진 석상, 빛나는 마법진 =====
  ruins(R, F, W, H, L, rng, A) {
    const hz = L.hz;
    vgrad(R, 0, hz + 2, ['#08080f', '#0e0e1a', '#141426', '#1c1c32', '#24243e', '#2e2e4a']);
    for (let i = 0; i < 7; i++) { const cx0 = rng() * W, cy0 = hz * (0.05 + rng() * 0.4), w = 30 + rng() * 34; blob(R, [{ x: cx0, y: cy0, r: w * 0.28 }, { x: cx0 + w * 0.3, y: cy0 + 3, r: w * 0.22 }, { x: cx0 - w * 0.3, y: cy0 + 3, r: w * 0.2 }], ['#2e2e46', '#22223a', '#18182c', '#101020'], { lift: -0.2 }); }
    // 언덕 위 무너진 성 (오른쪽 뒤)
    for (let x = 0; x < W; x++) { const top = Math.round(hz - 10 - Math.max(0, 1 - Math.abs(x - W * 0.62) / (W * 0.36)) * 18 + fbm(x / 6, 105) * 4); for (let y = top; y <= hz + 2; y++) R.set(x, y, C('#12121c')); }
    const tower = (x, b, w, h, broken) => { for (let y = 0; y < h; y++) { const jag = broken && y > h - 7 ? Math.round(hash2(x, y, 7) * 5) : 0; R.rect(x + jag, b - y, w - jag * 2 > 0 ? w - jag : 1, 1, C('#1a1a28')); R.set(x, b - y, C('#2c2c42')); } for (let k = 0; k < 3; k++) { const wy = b - 6 - k * Math.round(h / 4); if (wy < b - h + 4) break; R.rect(x + Math.round(w / 2) - 1, wy, 2, 3, C(k === 1 ? '#7a5ab8' : '#08080e')); if (k === 1) A.wins.push({ x: x + Math.round(w / 2), y: wy + 1, col: '#8a6ae0' }); } if (!broken) { for (let x2 = 0; x2 < w; x2 += 3) R.rect(x + x2, b - h - 2, 2, 2, C('#1a1a28')); } };
    A.wins = []; A.chim = [];
    const base = hz - 14;
    tower(Math.round(W * 0.48), base, 10, 34, true); tower(Math.round(W * 0.66), base + 2, 12, 46, false); tower(Math.round(W * 0.82), base + 4, 9, 26, true);
    for (let x = Math.round(W * 0.5); x < Math.round(W * 0.86); x++) { const h = 10 + (Math.floor(x / 5) % 3 === 0 ? 2 : 0) - (x > W * 0.74 && x < W * 0.78 ? 7 : 0); R.rect(x, base - h + 2, 1, h, C('#16161f')); }
    A.boltTo = { x: Math.round(W * 0.66) + 6, y: base - 46 };
    hazeBand(R, hz - 10, hz + 4, '#3a3a5a', 0.5);
    // 금 간 돌바닥 + 틈의 풀
    for (let y = hz + 2; y < H; y++) { const t = (y - hz) / (H - hz), rowH = Math.max(2, Math.round(2 + t * 8)), row = Math.floor((y - hz - 2) / rowH); for (let x = 0; x < W; x++) { const colW = Math.round(8 + t * 22), off = (row % 2) * Math.round(colW / 2), edge = (y - hz - 2) % rowH === 0 || (x + off) % colW === 0; const n = vnoise2(x / 8, y / 4, 106); let c = edge ? (n > 0.6 ? '#2a3a26' : '#0e0e14') : n > 0.66 ? '#3a3a48' : n < 0.3 ? '#22222c' : '#2c2c38'; if (!edge && vnoise2(x / 3, y / 2, 107) > 0.82) c = '#1a1a22'; R.set(x, y, C(c)); } }
    // 마법진 (왼쪽 가운데) — 빛은 움직임에서
    const rx0 = Math.round(W * 0.3), ry0 = Math.round(hz + (H - hz) * 0.26), rr = 20;
    for (let a = 0; a < 120; a++) { const an = a / 120 * Math.PI * 2; for (const k of [1, 0.72]) R.set(Math.round(rx0 + Math.cos(an) * rr * k), Math.round(ry0 + Math.sin(an) * rr * k * 0.35), C(k === 1 ? '#5a4a9a' : '#3a3a7a')); }
    for (let i = 0; i < 6; i++) { const an = i / 6 * Math.PI * 2, an2 = (i + 2) / 6 * Math.PI * 2; R.line(rx0 + Math.cos(an) * rr * 0.72, ry0 + Math.sin(an) * rr * 0.25, rx0 + Math.cos(an2) * rr * 0.72, ry0 + Math.sin(an2) * rr * 0.25, C('#4a4a8a')); }
    A.rune = { x: rx0, y: ry0, r: rr };
    // 부러진 기둥들, 쓰러진 석상 머리
    for (const [px, py, ph] of [[0.08, 0.1, 30], [0.92, 0.18, 22], [0.56, 0.06, 14]]) { const x = Math.round(W * px), y = Math.round(hz + (H - hz) * py); R.rect(x - 3, y - ph, 7, ph, C('#3a3a4a')); R.rect(x - 3, y - ph, 2, ph, C('#56566a')); R.rect(x + 2, y - ph, 2, ph, C('#262632')); for (let k = 0; k < 4; k++) R.set(x - 3 + Math.round(hash2(x, k, 3) * 7), y - ph - k % 2, C('#3a3a4a')); R.rect(x - 5, y - 2, 11, 2, C('#2e2e3c')); for (let k = 0; k < 8; k++) R.set(x - 3 + (k % 4), y - ph + 4 + k * 3, C('#2a4a2a')); }
    const sx = Math.round(W * 0.72), sy = Math.round(hz + (H - hz) * 0.42);
    blob(R, [{ x: sx, y: sy - 6, r: 7 }, { x: sx + 4, y: sy - 4, r: 5 }], ['#6a6a7a', '#4e4e5e', '#363644', '#24242e'], { flatBottom: sy });
    R.rect(sx - 3, sy - 8, 2, 1, C('#1a1a22')); R.rect(sx + 2, sy - 8, 2, 1, C('#1a1a22')); R.rect(sx - 1, sy - 4, 3, 1, C('#24242e'));
    A.stand = { top: '#34344a', hi: '#46465e', rim: '#16161f', side: '#24242e', side2: '#14141a', th: 5, pattern: (x, y, d) => (Math.abs(Math.atan2(y, x) * 3 % 1) < 0.08 && d > 0.2 ? C('#1e1e2a') : null) };
    F.rect(W - 18, H - 30, 12, 30, C('#2e2e3c')); F.rect(W - 18, H - 30, 3, 30, C('#4a4a5e')); F.rect(W - 8, H - 30, 2, 30, C('#1a1a24'));
    for (let k = 0; k < 6; k++) F.rect(W - 18 + Math.round(hash2(k, 9, 1) * 9), H - 31 - (k % 3), 3, 2, C('#2e2e3c'));
    for (let y = H - 30; y < H; y += 2) F.set(W - 16 + Math.round(Math.sin(y / 4) * 2), y, C('#2a4a2a'));
    A.rain = true; A.storm = true;
    return { dark: '#020206' };
  },
  // ===== 잿빛 마을: 달빛 아래 비뚤어진 목조 집들, 시계탑, 우물 광장, 가스등, 지붕 위 까마귀, 무덤 언덕, 호박 등불 =====
  ashtown(R, F, W, H, L, rng, A) {
    const hz = L.hz;
    vgrad(R, 0, hz + 2, ['#07060f', '#0b0917', '#110e21', '#18142b', '#211b34', '#2b233c', '#372c45', '#43354c']);
    stars(R, rng, 36, Math.round(hz * 0.5), ['#34325a', '#4e4c76', '#c9c6e6', '#3a3860']);
    // 달 + 달무리 + 곰보
    const mx = Math.round(W * 0.6), my = Math.round(hz * 0.3), mr = 10;
    for (let y = -mr - 8; y <= mr + 8; y++) for (let x = -mr - 8; x <= mr + 8; x++) { const d = Math.hypot(x, y); if (d > mr && d < mr + 8 && dither(mx + x, my + y, (1 - (d - mr) / 8) * 0.5)) R.blend(mx + x, my + y, C('#7a7698'), 0.4); }
    for (let y = -mr; y <= mr; y++) for (let x = -mr; x <= mr; x++) {
      const d = Math.hypot(x, y); if (d > mr + 0.3) continue;
      const lit = (-x * 0.6 - y * 0.45) / mr; let c = lit > 0.3 ? '#f4eed8' : lit > -0.3 ? '#ddd5ba' : '#b4aa92';
      if (vnoise2(x / 3 + 9, y / 3, 141) > 0.7) c = lit > 0 ? '#cfc5a8' : '#a49a84';
      R.set(mx + x, my + y, C(c));
    }
    for (let k = 0; k < 2; k++) { const y0 = my - 2 + k * 8; for (let x = 0; x < W; x++) { const th = Math.round(fbm(x / 13 + k * 5, 150 + k, 3) * 5 - 1.5); for (let y = 0; y < th; y++) if (dither(x, y0 + y, 0.6)) R.blend(x, y0 + y, C(k ? '#241d32' : '#352c48'), 0.85); } }
    A.moon = { x: mx, y: my };
    // 무덤 언덕 (뒤): 능선 + 십자가·비석 + 죽은 나무
    ridge(R, hz - 3, 11, 26, 147, '#15121e', '#110f19', '#242036');
    const hillTop = x => Math.round(hz - 3 - fbm(x / 26, 147, 3) * 11);
    for (let i = 0; i < 9; i++) { const x = 6 + i * 7 + Math.round(rng() * 3), y = hillTop(x) + 1, c = C('#1d1a28'); if (i % 3 === 0) { R.rect(x, y - 6, 1, 6, c); R.rect(x - 2, y - 4, 5, 1, c); } else { R.rect(x - 1, y - 4, 3, 4, c); R.set(x, y - 5, c); } }
    deadTree(R, 34, hillTop(34) + 1, 10, -Math.PI / 2 - 0.15, 2, '#1a1724', 3, rng);
    hazeBand(R, hz - 14, hz + 2, '#4a3c54', 0.45);
    // 비뚤어진 집 하나: 기울어진 벽(목조 뼈대), 가파른 지붕, 기운 굴뚝, 불 켜진 창
    A.wins = []; A.chim = []; A.ravens = [];
    const house = (x0, w, h, roofH, base, lean, front, winRate) => {
      const wall = front ? '#3a3340' : '#29242f', wallL = front ? '#4a4150' : '#332d3a', beam = front ? '#1c1820' : '#18151c', roofC = front ? '#1c1828' : '#17141f', rimC = front ? '#463e58' : '#332e42';
      for (let y = 0; y < h; y++) { const sh = Math.round(lean * (y / h)); for (let x = 0; x < w; x++) { let c = x < 2 ? wallL : wall; if (x % 6 === 0 || y === Math.round(h * 0.45) || y === h - 1) c = beam; if ((x + y) % 6 === 0 && y < h * 0.45 && x % 6 < 3) c = beam; R.set(x0 + x + sh, base - h + y, C(c)); } }
      const top = base - h, apex = x0 + Math.round(w / 2) + Math.round(lean * 0.2);
      for (let j = 0; j <= roofH; j++) { const half = Math.round((w / 2 + 2) * (j / roofH)); for (let x = apex - half; x < apex + half; x++) R.set(x, top - roofH + j, C((x + j) % 4 === 0 && j > 1 ? '#242032' : roofC)); R.set(apex - half, top - roofH + j, C(rimC)); }
      const chx = apex + Math.round(w * 0.22) + (lean > 0 ? 1 : 0); for (let k = 0; k < Math.round(roofH * 0.8); k++) R.rect(chx + Math.round(k * 0.15 * Math.sign(lean || 1)), top - roofH * 0.55 - k, 3, 1, C(beam));
      A.chim.push({ x: chx + 1 + Math.round(roofH * 0.1), y: Math.round(top - roofH * 1.3) });
      if (rng() < 0.6) A.ravens.push({ x: apex, y: top - roofH - 1 });
      for (let k = 0; k < Math.floor(w / 7); k++) {
        const wx = x0 + 2 + k * 7 + Math.round(lean * 0.3), wy = top + 3;
        if (rng() < winRate) { R.rect(wx, wy, 3, 4, C('#ffcf6a')); R.rect(wx, wy + 2, 3, 2, C('#f29a3a')); R.rect(wx + 1, wy, 1, 4, C(beam)); A.wins.push({ x: wx + 1, y: wy + 2 }); lightPool(R, wx + 1, wy + 2, 4, 4, '#ffb347', 0.25); }
        else { R.rect(wx, wy, 3, 4, C('#120f18')); R.rect(wx - 1, wy, 1, 4, C('#2c2636')); R.rect(wx + 3, wy, 1, 4, C('#2c2636')); }
      }
      if (front) { const dx = x0 + Math.round(w * 0.35); R.rect(dx, base - 7, 4, 7, C('#140f12')); R.set(dx + 3, base - 4, C('#c9a86a')); }
    };
    // 뒷줄 집들
    [[0, 14, 12, 9, 1], [13, 12, 10, 8, -1], [86, 13, 13, 10, 1], [100, 16, 11, 9, -1], [118, 12, 14, 10, 0], [132, 15, 10, 8, 1], [150, 13, 13, 11, -1], [165, 16, 11, 8, 1], [181, 12, 12, 9, 0]]
      .forEach(([x, w, h, r, ln]) => house(x, w, h, r, hz - 1, ln, false, 0.3));
    // 시계탑
    const tx = Math.round(W * 0.36), tw = 14, tb = hz + 1, th = 46;
    for (let y = tb - th; y < tb; y++) for (let x = tx - tw / 2; x < tx + tw / 2; x++) { let c = (x - (tx - tw / 2)) < 2 ? '#3c3646' : '#2c2834'; if ((y - (tb - th)) % 5 === 4) c = '#221e28'; if (((x + (Math.floor((y - tb) / 5) % 2) * 2) % 5 === 0)) c = '#221e28'; R.set(x, y, C(c)); }
    for (let j = 0; j <= 16; j++) { const half = Math.round((tw / 2 + 1) * (j / 16)); R.rect(tx - half, tb - th - 16 + j, half * 2, 1, C(j % 3 ? '#1c1828' : '#2a2438')); }
    R.rect(tx, tb - th - 20, 1, 5, C('#6a6478')); R.rect(tx - 1, tb - th - 19, 3, 1, C('#6a6478'));   // 꼭대기 바람개비
    const cy0 = tb - th + 9;   // 시계
    R.disc(tx, cy0, 5, C('#1a1622')); R.disc(tx, cy0, 4, C('#e8dca0')); R.set(tx, cy0, C('#1a1622')); R.line(tx, cy0, tx, cy0 - 3, C('#1a1622')); R.line(tx, cy0, tx + 2, cy0 + 1, C('#1a1622'));
    for (const [ox, oy] of [[0, -4], [4, 0], [0, 4], [-4, 0]]) R.set(tx + ox, cy0 + oy, C('#8a7a50'));
    A.clock = { x: tx, y: cy0 };
    R.rect(tx - 3, tb - th + 18, 6, 7, C('#0e0c14')); R.set(tx - 3, tb - th + 18, C('#2c2834')); R.set(tx + 2, tb - th + 18, C('#2c2834')); R.rect(tx - 1, tb - th + 21, 2, 3, C('#c9a86a'));   // 종
    A.wins.push({ x: tx, y: tb - th + 30, col: '#ffcf6a' }); R.rect(tx - 1, tb - th + 29, 3, 4, C('#ffcf6a'));
    // 앞줄 집들 (좌우)
    [[0, 18, 20, 12, 1], [17, 16, 17, 11, -1], [33, 14, 22, 13, 1]].forEach(([x, w, h, r, ln]) => house(x, w, h, r, hz + 7, ln, true, 0.55));
    [[146, 18, 19, 12, -1], [163, 15, 22, 13, 1], [177, 16, 18, 11, 0]].forEach(([x, w, h, r, ln]) => house(x, w, h, r, hz + 7, ln, true, 0.55));
    // 지붕 위 까마귀 (몸통은 그림, 날갯짓은 움직임)
    for (const rv of A.ravens) { R.rect(rv.x - 1, rv.y - 2, 3, 2, C('#06050a')); R.set(rv.x + 2, rv.y - 3, C('#06050a')); R.set(rv.x + 3, rv.y - 3, C('#c9a040')); }
    // 돌바닥 광장: 원근 둥근 돌 (멀수록 작고 흐리게). 집 아래 빈 띠도 채워요
    for (let y = hz - 1; y < H; y++) {
      const t = Math.max(0.001, (y - hz + 1) / (H - hz + 1)), Z = 1 / (t + 0.06), rv = Z * 26, row = Math.floor(rv), fv = rv - row;
      for (let x = 0; x < W; x++) {
        if (y < hz + 8 && R.has(x, y)) continue;
        const cu = (x - W / 2) / (W * 0.5) * Z * 0.9 * 9 + (row % 2) * 0.5, col = Math.floor(cu), fu = cu - col;
        const eu = Math.min(fu, 1 - fu), ev = Math.min(fv, 1 - fv);
        let c = ['#34313b', '#3a3742', '#403c48', '#2f2c36'][Math.floor(hash2(col, row, 163) * 4)];
        if (eu < 0.07 || ev < 0.1 || (eu < 0.17 && ev < 0.24)) c = '#1c1a22';
        else if (fv < 0.24 || fu > 0.86) c = '#29262f';
        else if (fv > 0.62 && fu < 0.55) c = '#4a4654';
        R.set(x, y, C(c));
        if (t < 0.16 && dither(x, y, (0.16 - t) / 0.16)) R.blend(x, y, C('#2c2538'), 0.75);
      }
    }
    // 우물
    const wx0 = Math.round(W * 0.2), wy0 = hz + 22;
    for (let y = -3; y <= 3; y++) for (let x = -10; x <= 10; x++) if ((x / 10) ** 2 + (y / 3) ** 2 <= 1) R.set(wx0 + x, wy0 + y, C(y < 0 ? '#0c0a12' : '#121018'));
    for (let y = 0; y < 7; y++) for (let x = -11; x <= 11; x++) { const yy = wy0 + y + Math.round(3 * Math.sqrt(Math.max(0, 1 - (x / 11) ** 2))) - 3; R.set(wx0 + x, yy, C(y === 0 ? '#7a7484' : ((x + (y % 2) * 2) % 4 === 0 || y % 3 === 2) ? '#33303a' : '#5a5564')); }
    for (const sx of [-9, 8]) { R.rect(wx0 + sx, wy0 - 15, 2, 15, C('#3e2c20')); R.set(wx0 + sx, wy0 - 15, C('#6e5038')); }
    for (let j = 0; j <= 5; j++) R.rect(wx0 - 12 + j, wy0 - 15 - j, 25 - j * 2, 1, C(j % 2 ? '#2a1e18' : '#4a3424'));
    R.line(wx0, wy0 - 14, wx0, wy0 - 6, C('#8a7a60')); R.rect(wx0 - 2, wy0 - 6, 4, 3, C('#5e4a36')); R.rect(wx0 - 2, wy0 - 6, 4, 1, C('#8a6a4a'));
    // 가스등 두 개
    lampPost(R, A, Math.round(W * 0.05), hz + 40, 30, { pool: '#c98a4a' });
    lampPost(R, A, Math.round(W * 0.92), hz + 30, 28, { pool: '#c98a4a' });
    // 웅덩이 (달빛)
    for (const [px, py, pw] of [[0.5, 0.42, 10], [0.86, 0.7, 13]]) {
      const cx0 = Math.round(W * px), cy0 = Math.round(hz + (H - hz) * py), ph = Math.max(2, Math.round(pw * 0.22));
      for (let y = -ph; y <= ph; y++) for (let x = -pw; x <= pw; x++) if ((x / pw) ** 2 + (y / ph) ** 2 <= 1) R.set(cx0 + x, cy0 + y, C(y < 0 ? '#28243a' : '#201c30'));
      R.rect(cx0 - Math.round(pw * 0.4), cy0 - 1, Math.round(pw * 0.5), 1, C('#8a86b0'));
    }
    A.stand = { top: '#46424e', hi: '#5a5564', rim: '#25222b', side: '#302d37', side2: '#221f27', th: 4, pattern: (x, y) => (((x + 40) % 7 === 0) || ((y + 20) % 4 === 0)) ? C('#36323e') : null };
    // 전경: 오른쪽 위 걸린 간판(장화), 오른쪽 아래 호박 등불
    F.rect(W - 26, 6, 26, 2, C('#2a2630')); F.rect(W - 24, 8, 1, 3, C('#2a2630')); F.rect(W - 14, 8, 1, 3, C('#2a2630')); F.line(W - 26, 6, W - 18, 2, C('#2a2630'));
    F.rect(W - 26, 11, 16, 12, C('#3e2c20')); F.rect(W - 26, 11, 16, 1, C('#6e5038')); F.rect(W - 26, 22, 16, 1, C('#241a12'));
    { const kc = C('#d8b050'), hole = C('#3e2c20');   // 열쇠 그림 (열쇠 가게)
      F.rect(W - 24, 14, 4, 4, kc); F.rect(W - 23, 15, 2, 2, hole); F.rect(W - 20, 15, 7, 2, kc); F.rect(W - 16, 17, 1, 2, kc); F.rect(W - 14, 17, 1, 3, kc); F.set(W - 24, 14, C('#fff0a0')); }
    const pumpkin = (px, py, r) => {
      for (let y = -r; y <= r; y++) for (let x = -r - 2; x <= r + 2; x++) { const d = (x / (r + 2)) ** 2 + (y / r) ** 2; if (d > 1) continue; const rib = Math.abs(((x + r + 2) % 4) - 2) < 1; F.set(px + x, py + y, C(rib ? '#a8481c' : x < -r * 0.3 ? '#e8822a' : '#d06a20')); }
      F.rect(px - 1, py - r - 2, 2, 3, C('#3a5a2a'));
      F.rect(px - 3, py - 2, 2, 2, C('#ffd23f')); F.rect(px + 2, py - 2, 2, 2, C('#ffd23f')); for (let x = -3; x <= 3; x++) F.set(px + x, py + 2 + (x % 2 === 0 ? 0 : 1), C('#ffd23f'));
      (A.pumps = A.pumps || []).push({ x: px, y: py });
    };
    pumpkin(W - 12, H - 7, 6); pumpkin(W - 26, H - 5, 4);
    A.fog = '#6a5c78';
    return { dark: '#040309' };
  },

  // ===== 지하 미궁: 원근 벽돌 복도, 돌 아치, 벽 횃불, 쇠창살 문 너머 빛나는 눈, 젖은 바닥 =====
  dungeon(R, F, W, H, L, rng, A) {
    const hz = L.hz, vx = Math.round(W * 0.6), bx0 = vx - 17, bx1 = vx + 17, by0 = hz - 26, by1 = hz + 6;
    const tOf = x => x < bx0 ? (bx0 - x) / bx0 : x > bx1 ? (x - bx1) / (W - bx1) : 0;
    const topOf = x => by0 * (1 - tOf(x)), botOf = x => by1 + tOf(x) * (H - by1);
    const brick = (u, v, seed) => {   // 벽돌 무늬: u(깊이 방향), v(높이 방향) → 줄눈이면 0, 아니면 벽돌 번호
      const row = Math.floor(v * 9), uu = u + (row % 2) * 0.32;
      const fu = uu / 0.64 - Math.floor(uu / 0.64), fv = v * 9 - row;
      if (fu < 0.08 || fv < 0.1) return 0;
      return 1 + Math.floor(hash2(Math.floor(uu / 0.64), row, seed) * 4);
    };
    const wallCol = (b, x, y, t) => {
      if (!b) return '#15121a';
      const base = ['#2e2a34', '#34303b', '#3a3541', '#2a2630'][b - 1];
      return vnoise2(x / 5, y / 4, 171) > 0.76 ? '#423c4a' : base;
    };
    // 천장 (아주 어둡게) + 벽 + 바닥
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = tOf(x), top = topOf(x), bot = botOf(x);
      if (y < top) {   // 천장: 깊이에 따른 들보
        const tc = (top - y) / Math.max(1, top), dep = 1 / Math.max(0.05, tc * 0.9 + t * 0.1);
        R.set(x, y, C(Math.floor(dep * 1.6) % 2 ? '#0d0b12' : '#110e17'));
      } else if (y <= bot) {
        if (x >= bx0 && x <= bx1) {   // 맨 끝 벽: 쇠창살 문
          const inGate = x > bx0 + 4 && x < bx1 - 4 && y > by0 + 6;
          if (inGate) { const bar = (x - bx0) % 4 === 0 || (y - by0) % 6 === 0; R.set(x, y, C(bar ? '#4a4652' : '#040306')); }
          else R.set(x, y, C(wallCol(brick((x - bx0) / 9, (y - by0) / (by1 - by0) * 0.6, 173), x, y, 0)));
        } else {
          const u = 1 / Math.max(0.04, t), v = (y - top) / Math.max(1, bot - top);
          let c = wallCol(brick(u, v, x < bx0 ? 175 : 177), x, y, t);
          if (v > 0.86 && vnoise2(x / 4, y / 2, 179) > 0.55) c = '#2f4a32';   // 이끼
          R.set(x, y, C(c));
          if (t < 0.25 && dither(x, y, (0.25 - t) * 3)) R.blend(x, y, C('#07060a'), 0.6);   // 멀수록 어둡게
        }
      } else {   // 바닥 타일 (원근)
        const ty = (y - by1) / (H - by1), u = 1 / Math.max(0.03, ty), X = (x - vx) / (ty * (W * 0.55) + 0.001);
        const gu = u * 1.4 - Math.floor(u * 1.4), gx = X * 2.2 - Math.floor(X * 2.2);
        let c = (gu < 0.07 * (1 + ty * 2) || gx < 0.05) ? '#16131b' : (Math.floor(u * 1.4) + Math.floor(X * 2.2)) % 2 ? '#2c2832' : '#322e38';
        if (vnoise2(x / 7, y / 3, 181) > 0.78 && dither(x, y, 0.5)) c = '#3c3744';
        R.set(x, y, C(c));
        if (ty < 0.18 && dither(x, y, (0.18 - ty) * 4)) R.blend(x, y, C('#07060a'), 0.6);
      }
    }
    // 돌 아치(갈비뼈) 세 개 + 횃불
    A.torches = [];
    for (const t of [0.95, 0.5, 0.24]) {
      const xl = Math.round(bx0 - t * bx0), xr = Math.round(bx1 + t * (W - bx1)), top = Math.round(topOf(xl)), bot = Math.round(botOf(xl)), w = Math.max(2, Math.round(t * 9));
      for (let x = xl; x < xl + w; x++) for (let y = Math.round(topOf(x)); y <= Math.round(botOf(x)); y++) R.set(x, y, C(x === xl ? '#5a5466' : (y % 5 === 0) ? '#2a2630' : '#46404f'));
      for (let x = xr - w + 1; x <= xr; x++) for (let y = Math.round(topOf(x)); y <= Math.round(botOf(x)); y++) R.set(x, y, C(x === xr ? '#26222c' : (y % 5 === 0) ? '#2a2630' : '#3a3542'));
      for (let x = xl; x <= xr; x++) { const u = (x - xl) / (xr - xl), yy = Math.round(top - Math.sin(u * Math.PI) * t * 14); for (let k = 0; k < w; k++) R.set(x, yy + k, C(k === 0 ? '#5a5466' : '#3e3846')); }
      const ty = Math.round(top + (bot - top) * 0.42), sz = Math.max(1, Math.round(t * 3));
      for (const [tx, dir] of [[xl + w + 1, 1], [xr - w - 1, -1]]) {
        R.rect(tx - (dir < 0 ? sz : 0), ty, sz + 1, sz * 3 + 1, C('#4a3020')); R.rect(tx - sz, ty + sz * 3, sz * 2 + 1, 1, C('#2a2630'));
        A.torches.push({ x: tx + (dir < 0 ? -Math.floor(sz / 2) : Math.floor(sz / 2)), y: ty - 1, s: sz });
      }
    }
    // 쇠창살 너머 눈 자리
    A.eyes = { x: vx, y: by0 + 16 };
    // 거미줄 (천장 구석)
    const web = (cx, cy, dx, dy, n) => { for (let k = 1; k <= n; k++) { R.line(cx, cy + k * 3 * dy, cx + k * 3 * dx, cy, C('#6a6478')); } R.line(cx, cy, cx + n * 3 * dx, cy + n * 3 * dy, C('#5a5468')); };
    web(0, 0, 1, 1, 5); web(W - 1, 0, -1, 1, 4);
    // 바닥: 웅덩이(횃불 빛), 뼈, 사슬
    for (let y = -2; y <= 2; y++) for (let x = -13; x <= 13; x++) if ((x / 13) ** 2 + (y / 2.6) ** 2 <= 1) R.set(Math.round(W * 0.3) + x, hz + 34 + y, C(y < 0 ? '#1a1826' : '#14121e'));
    R.rect(Math.round(W * 0.3) - 5, hz + 33, 6, 1, C('#d98a3a')); A.puddle = { x: Math.round(W * 0.3), y: hz + 34 };
    const bone = (x, y, len, ang) => { const c = C('#d8d0c0'), dx = Math.cos(ang), dy = Math.sin(ang); for (let i = 0; i <= len; i++) R.set(Math.round(x + dx * i), Math.round(y + dy * i), c); for (const e of [0, len]) { R.set(Math.round(x + dx * e - dy), Math.round(y + dy * e + dx), c); R.set(Math.round(x + dx * e + dy), Math.round(y + dy * e - dx), c); } };
    bone(Math.round(W * 0.08), hz + 46, 6, 0.3); bone(Math.round(W * 0.14), hz + 52, 5, -0.6); bone(Math.round(W * 0.9), hz + 40, 5, 2.6);
    R.rect(Math.round(W * 0.09) - 2, hz + 40, 5, 4, C('#d8d0c0')); R.set(Math.round(W * 0.09) - 1, hz + 41, C('#15121a')); R.set(Math.round(W * 0.09) + 1, hz + 41, C('#15121a')); R.rect(Math.round(W * 0.09) - 1, hz + 44, 3, 1, C('#b8b0a0'));   // 해골
    for (let i = 0; i < 10; i++) { const x = Math.round(W * 0.48) + i * 3, y = hz + 58 + Math.round(Math.sin(i * 0.9) * 2); R.rect(x, y, 2, 1, C(i % 2 ? '#5a5664' : '#7a7686')); R.set(x + (i % 2), y + 1, C('#3a3644')); }
    A.stand = { top: '#3e3a46', hi: '#544e5e', rim: '#211e27', side: '#2c2833', side2: '#1d1b22', th: 4, pattern: (x, y) => (((x + 30) % 9 === 0) || ((y + 9) % 5 === 0)) ? C('#2c2833') : null };
    // 전경: 오른쪽 돌기둥 + 늘어진 사슬
    for (let y = 0; y < H; y++) for (let x = W - 9; x < W; x++) { const row = Math.floor(y / 6), c = (y % 6 === 0 || (x + (row % 2) * 4) % 8 === 0) ? '#16131b' : x === W - 9 ? '#4e4858' : '#332f3a'; F.set(x, y, C(c)); }
    A.chain = { x: W - 20, y: 0, n: 9 };
    A.drips = true;
    return { dark: '#030206' };
  },
  // ===== 새벽 호수: 해 뜨기 직전 거울 같은 호수, 맞은편 전나무 숲, 나무 잔교와 등불, 홀로 낚시하는 쪽배, 갈대와 연잎 =====
  lake(R, F, W, H, L, rng, A) {
    const hz = L.hz, shore = Math.round(H * 0.8), lake0 = hz + 1;
    vgrad(R, 0, hz + 1, ['#161c44', '#1e2654', '#2a3264', '#3e3e72', '#5a4a7c', '#7e5680', '#a86280', '#d07a84', '#eca08a', '#f8c696']);
    stars(R, rng, 18, hz * 0.32, ['#3e4880', '#aab4e0', '#6a74b0']);
    const sx = Math.round(W * 0.58), sy = hz - 5;
    for (let y = -46; y <= 6; y++) for (let x = -70; x <= 70; x++) { const d = Math.hypot(x, y * 1.45); if (d < 70 && dither(sx + x, sy + y, (1 - d / 70) ** 1.35 * 0.8)) R.blend(sx + x, sy + y, C('#ffdcaa'), 0.42); }
    cloudBands(R, hz, [[0.16, '#30346a', 4, 6], [0.38, '#8c5a7c', 12, 5], [0.58, '#e2988a', 21, 4], [0.74, '#ffcf9e', 27, 3]]);
    // 구름 아랫면이 해에 물들어요
    for (let i = 0; i < 6; i++) { const cy0 = Math.round(hz * (0.22 + i * 0.09)), cx0 = Math.round(rng() * W), w = 14 + Math.round(rng() * 26); for (let x = -w; x <= w; x++) { const th = Math.round((1 - (x / w) ** 2) * 3); for (let y = 0; y < th; y++) if (dither(cx0 + x, cy0 + y, 0.7)) R.set(cx0 + x, cy0 + y, C(y === th - 1 ? '#ffd8a8' : i < 2 ? '#4a4478' : '#b8708a')); } }
    const sunY = hz - 13;
    R.disc(sx, sunY, 10, C('#ffd9a4')); R.disc(sx, sunY, 8, C('#ffecc4')); R.disc(sx, sunY, 6, C('#fff8e4')); R.disc(sx - 2, sunY - 2, 2, C('#ffffff'));
    ridge(R, hz - 3, hz * 0.2, 26, 201, '#6e6088', '#62567c', '#9c8cb0');
    for (let x = sx - 22; x <= sx + 22; x++) for (let y = 0; y < hz; y++) { if (!R.has(x, y)) continue; const c = R.get(x, y); if (c[0] === 0x6e && c[1] === 0x60) { const up = R.get(x, y - 1); if (up[0] !== 0x6e) R.set(x, y, C('#f6c8a0')); break; } }   // 해 쪽 능선 가장자리가 빛나요
    hazeBand(R, hz - 16, hz + 1, '#f4bca0', 0.55);
    // 맞은편 기슭: 전나무 숲 실루엣 (해 쪽은 트여 있어요)
    const bank = x => hz - 1 - Math.round(fbm(x / 9, 203, 3) * 3);
    for (let x = 0; x < W; x++) for (let y = bank(x); y <= hz; y++) R.set(x, y, C('#2a2846'));
    for (let i = 0; i < 46; i++) {
      const x = Math.round(rng() * W), off = Math.abs(x - sx); if (off < 26) continue;
      const h = 5 + Math.round(rng() * 9) + Math.round(Math.min(1, (off - 26) / 60) * 10);
      pine(R, x, bank(x), h, '#23213c', '#302c4c');
    }
    for (let x = 0; x < W; x++) if (dither(x, bank(x) - 1, 0.3)) R.blend(x, bank(x) - 1, C('#f0a88a'), 0.3);
    // 호수: 하늘과 숲을 거꾸로 비춰요(조금 어둡고 푸르게, 아래로 갈수록 물결이 커져요)
    for (let y = lake0; y < shore + 6; y++) {
      const t = (y - lake0) / (shore - lake0), my = Math.max(0, Math.round(hz - (y - lake0) * 1.3));
      for (let x = 0; x < W; x++) {
        const wob = Math.round(Math.sin(y * 1.7 + Math.sin(x * 0.11) * 2) * (0.6 + t * 2.4));
        const c = R.get(Math.max(0, Math.min(W - 1, x + wob)), my);
        R.set(x, y, [Math.round(c[0] * 0.74 + 6), Math.round(c[1] * 0.78 + 10), Math.round(c[2] * 0.84 + 22)]);
      }
    }
    // 잔물결 줄
    for (let i = 0; i < 80; i++) { const t = Math.pow(rng(), 0.85), y = Math.round(lake0 + 2 + t * (shore - lake0 - 2)), x = rng() * W, w = 2 + t * 16; R.rect(Math.round(x), y, Math.round(w), 1, C(i % 4 === 0 ? '#f2c0a0' : i % 2 ? '#4a4c80' : '#2a3060')); }
    // 햇빛 길 (해 아래로 반짝이는 띠, 가까울수록 넓게)
    A.glit = [];
    for (let y = lake0 + 1; y < shore; y += 2) { const t = (y - lake0) / (shore - lake0), hw = 2 + t * 18; for (let k = 0; k < 2 + t * 4; k++) { const x = sx + (rng() - 0.5) * 2 * hw, w = 1 + Math.round(rng() * (1 + t * 4)); R.rect(Math.round(x), y, w, 1, C(rng() < 0.35 ? '#fff2cc' : '#f4b88a')); } if (y % 6 === 1) A.glit.push({ y, hw }); }
    hazeBand(R, lake0, lake0 + 12, '#f6c8b0', 0.5);
    // 나무 잔교 (왼쪽) + 끝의 등불
    A.lamps = [];
    const py = hz + 30, px1 = Math.round(W * 0.34);
    for (let x = 0; x <= px1; x++) {
      for (let y = py - 2; y <= py + 1; y++) R.set(x, y, C(y === py - 2 ? '#8a6a50' : (x % 5 === 0) ? '#2a1c16' : y === py + 1 ? '#3a2a20' : '#5a4232'));
      R.set(x, py + 2 + (x % 3 === 0 ? 1 : 0), C('#2e2430'));   // 판자 그림자가 물에
    }
    for (let x = 4; x <= px1; x += 11) { R.rect(x, py + 2, 2, 7, C('#2a1e18')); R.set(x, py + 2, C('#5a4232')); for (let k = 0; k < 4; k++) if (k % 2 === 0) R.rect(x - 1, py + 10 + k, 4, 1, C('#3a3048')); }
    R.rect(px1 - 2, py - 16, 2, 14, C('#2a1e18')); R.rect(px1 - 2, py - 16, 5, 1, C('#2a1e18')); R.rect(px1 + 1, py - 15, 3, 4, C('#1c1612')); R.rect(px1 + 2, py - 14, 1, 2, C('#ffd27a'));
    A.lamps.push({ x: px1 + 2, y: py - 13, col: '#ffbf6a', r: 8 });
    lightPool(R, px1 + 2, py + 6, 10, 3, '#f0a060', 0.5);
    // 쪽배 + 낚시하는 사람 (멀리, 오른쪽)
    const bx = Math.round(W * 0.84), by = hz + 12;
    for (let i = -10; i <= 9; i++) { const d = Math.max(1, Math.round(3 - Math.abs(i + 0.5) * 0.2)); R.rect(bx + i, by - d, 1, d + 1, C('#24182a')); }
    R.rect(bx - 9, by - 3, 18, 1, C('#5a3e40')); R.rect(bx - 2, by - 9, 4, 6, C('#1e1828')); R.rect(bx - 4, by - 11, 8, 1, C('#4a3a34')); R.rect(bx - 2, by - 12, 4, 1, C('#4a3a34'));
    R.line(bx + 1, by - 8, bx - 13, by - 22, C('#3a2a28'));
    for (let i = -10; i <= 9; i++) if (i & 1) R.set(bx + i, by + 2, C('#3a2e48'));
    R.rect(bx + 7, by - 7, 2, 3, C('#ffcf7a')); A.lamps.push({ x: bx + 7, y: by - 6, col: '#ffcf7a', r: 5 });
    A.bob = { x: bx - 16, y: by + 4, rx: bx - 13, ry: by - 22 };
    // 연잎과 연꽃
    A.lily = [];
    for (const [fx, fy, r] of [[0.58, 0.46, 3], [0.66, 0.5, 2], [0.12, 0.6, 3], [0.9, 0.62, 4], [0.5, 0.72, 4], [0.3, 0.68, 2]]) {
      const x = Math.round(W * fx), y = Math.round(hz + (shore - hz) * fy), ry = Math.max(1, Math.round(r * 0.45));
      for (let j = -ry; j <= ry; j++) for (let i = -r; i <= r; i++) if ((i / r) ** 2 + (j / ry) ** 2 <= 1 && !(i > 0 && Math.abs(j) < 1 && i < r * 0.8)) R.set(x + i, y + j, C(j < 0 ? '#5a8a4a' : '#3e6a3a'));
      if (r >= 3) { R.set(x - 1, y - ry - 1, C('#ffb0c8')); R.set(x, y - ry - 2, C('#ffd0e0')); R.set(x + 1, y - ry - 1, C('#e87aa0')); A.lily.push({ x, y: y - ry - 1 }); }
    }
    // 가까운 물가: 젖은 모래 → 자갈
    const sh = x => shore + Math.round(Math.sin(x / 23) * 3 + fbm(x / 11, 207) * 3);
    for (let x = 0; x < W; x++) { const top = sh(x); for (let y = top; y < H; y++) {
      const t = (y - top) / Math.max(1, H - top), n = vnoise2(x / 3, y / 2, 209);
      let c = y === top ? '#f4e2d4' : y < top + 2 ? '#8a6e78' : y < top + 5 ? (dither(x, y, 0.5) ? '#7a6470' : '#6a5664') : n > 0.72 ? '#9a8478' : n < 0.25 ? '#3e3438' : t < 0.35 ? '#5e5052' : '#6e6058';
      if (y >= top + 5 && vnoise2(x / 1.6, y / 1.4, 211) > 0.8) c = ['#a8907e', '#5a4e56', '#c0a490'][(x + y) % 3];
      if (y >= top + 2 && y < top + 5 && dither(x, y, 0.25)) c = '#e8a890';   // 젖은 모래에 비친 아침빛
      R.set(x, y, C(c));
    } }
    for (const [fx, fy, r] of [[0.08, 0.86, 5], [0.62, 0.9, 7], [0.86, 0.84, 4], [0.44, 0.83, 3]]) {   // 물가 바위
      const x = Math.round(W * fx), y = Math.round(H * fy);
      blob(R, [{ x, y, r }, { x: x + r * 0.7, y: y + 1, r: r * 0.7 }], ['#a89490', '#7a6a6c', '#54484e', '#3a3036'], { flatBottom: y + Math.round(r * 0.5) });
    }
    // 기슭 갈대 (배경)
    const reed = (R2, x, y, h, cols, lean) => { for (let k = 0; k < h; k++) R2.set(Math.round(x + lean * (k / h) ** 2 * h * 0.3), y - k, C(k > h - 3 ? cols[1] : cols[0])); };
    for (let i = 0; i < 26; i++) { const left = i < 13, x = left ? rng() * W * 0.22 : W * 0.8 + rng() * W * 0.2, top = sh(Math.round(x)); reed(R, x, top + 1, 6 + Math.round(rng() * 9), ['#3a4a34', '#8a9a5a'], left ? 1 : -1); }
    A.stand = { top: '#6a7268', hi: '#8c9488', rim: '#363e3a', side: '#3a423c', side2: '#262c28', th: 4,
      pattern: (x, y, d) => (d < 0.45 && ((x * 5 + y * 11) % 13 === 0) ? C('#5a8a4a') : null),
      after: (R2, cx, cy, rx, ry) => { if (cy > shore - 6) return; for (let a = 0; a < 60; a++) { const an = a / 60 * Math.PI * 2, x = Math.round(cx + Math.cos(an) * (rx + 4)), y = Math.round(cy + 2 + Math.sin(an) * (ry + 2)); if (Math.sin(an) > -0.2 && a % 3) R2.set(x, y, C('#c8b0b8')); } } };
    // 전경: 부들과 갈대 (오른쪽 아래)
    for (let i = 0; i < 18; i++) { const x = W - 2 - rng() * 32, h = 14 + rng() * 22, lean = (rng() - 0.6) * 3; for (let k = 0; k < h; k++) { const xx = Math.round(x + lean * (k / h) ** 2 * 6); F.set(xx, H - 1 - k, C(k > h - 4 ? '#9aa86a' : i % 3 ? '#2e4228' : '#22321e')); } if (i % 3 === 0) { const xx = Math.round(x + lean * 6); F.rect(xx - 1, Math.round(H - h - 6), 3, 6, C('#5a3a22')); F.set(xx - 1, Math.round(H - h - 6), C('#7a5232')); } }
    A.mist = '#f2c6b4'; A.sun = { x: sx, y: sunY }; A.lake0 = lake0; A.shore = shore;
    A.fish = [[0.42, 0.3], [0.2, 0.42], [0.7, 0.36], [0.56, 0.62]].map(([fx, fy]) => ({ x: Math.round(W * fx), y: Math.round(hz + (shore - hz) * fy) }));
    return { dark: '#0c0e22' };
  },
  // ===== 둥지 거목: 한낮 거대한 나무 위 마을 — 안개 속 거목 줄기들, 출렁다리, 햇살 기둥, 새 둥지와 알, 나무집, 아래로 아득한 숲 =====
  nesttree(R, F, W, H, L, rng, A) {
    const hz = L.hz;
    vgrad(R, 0, H, ['#5a98cc', '#6aa8d8', '#7cb8e0', '#94c8e6', '#b0d8e8', '#cce4e4', '#e2ecd0', '#d8e8c8', '#b8d4b4', '#98c0a0', '#7aa890']);
    for (let i = 0; i < 5; i++) { const w = 30 + rng() * 40, cx0 = rng() * W, cy0 = hz * (0.08 + rng() * 0.4); blob(R, [{ x: cx0, y: cy0, r: w * 0.22 }, { x: cx0 + w * 0.24, y: cy0 + 2, r: w * 0.17 }, { x: cx0 - w * 0.24, y: cy0 + 3, r: w * 0.15 }], ['#ffffff', '#f0f6fa', '#d8e8f0', '#c0d4e4'], { flatBottom: cy0 + w * 0.12 }); }
    // 먼 거목 줄기들 — 위로도 아래로도 끝이 안 보여요
    const trunkF = (x0, w, cols, seed) => { for (let x = x0 - w; x <= x0 + w; x++) { const e = (x - x0) / w; for (let y = 0; y < H; y++) { const off = Math.round(fbm(y / 20, seed) * 3); let c = e < -0.6 ? cols[0] : e > 0.5 ? cols[2] : cols[1]; if ((x * 3 + Math.floor(y / 6)) % 7 === 0 && Math.abs(e) < 0.8) c = cols[2]; R.set(x + off, y, C(c)); } } };
    for (const [fx, w, s] of [[0.06, 5, 301], [0.3, 4, 302], [0.52, 6, 303], [0.78, 4, 304]]) trunkF(Math.round(W * fx), w, ['#a8c4c8', '#94b0b8', '#80a0aa'], s);
    for (let i = 0; i < 9; i++) { const x = rng() * W, y = rng() * hz * 0.22, r = 10 + rng() * 14; blob(R, [{ x, y, r }, { x: x + r * 0.8, y: y + 3, r: r * 0.7 }, { x: x - r * 0.7, y: y + 4, r: r * 0.6 }], ['#b8d8b0', '#a0c4a0', '#88b090', '#709880']); }
    // 아래쪽 아득한 숲 (낮은 수관들이 안개 속에)
    for (let i = 0; i < 16; i++) { const x = rng() * W, y = hz + 30 + rng() * (H - hz - 20), r = 8 + rng() * 14; blob(R, [{ x, y, r }, { x: x + r * 0.8, y: y + 3, r: r * 0.7 }, { x: x - r * 0.8, y: y + 2, r: r * 0.6 }], ['#a8ccb0', '#90b8a0', '#7aa490', '#669080']); }
    hazeBand(R, Math.round(hz * 0.45), hz + 4, '#e8f0dc', 0.55); hazeBand(R, hz + 10, H, '#d8e8d0', 0.35);
    const bridge = (x0, y0, x1, y1, sag, col) => { for (let k = 0; k <= 60; k++) { const u = k / 60, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * sag; R.set(Math.round(x), Math.round(y), C(col)); R.set(Math.round(x), Math.round(y - 4 - Math.sin(u * Math.PI)), C(col)); if (k % 5 === 0) R.line(Math.round(x), Math.round(y - 4), Math.round(x), Math.round(y), C(col)); } };
    bridge(Math.round(W * 0.31), Math.round(hz * 0.55), Math.round(W * 0.51), Math.round(hz * 0.5), 6, '#7a8c88');
    bridge(Math.round(W * 0.07), Math.round(hz * 0.9), Math.round(W * 0.29), Math.round(hz * 0.98), 5, '#8a9c98');
    // 오른쪽 가까운 거목 줄기 (껍질 홈 · 이끼 · 둥근 창문 집)
    const tx = Math.round(W * 0.9), tw = 24;
    for (let x = tx - tw; x < W; x++) { const e = (x - tx) / tw; for (let y = 0; y < H; y++) {
      const groove = Math.abs(Math.sin((x + Math.round(fbm(y / 14, 311) * 6)) * 0.55)) < 0.18, n = vnoise2(x / 3, y / 8, 313);
      let c = e < -0.75 ? '#a8865c' : e < -0.4 ? '#7a5a3a' : '#5e4430';
      if (groove) c = '#3a2a1e'; if (n > 0.78 && e < 0) c = '#6a8a48'; if (n > 0.86) c = '#88a858';
      R.set(x, y, C(c));
    } }
    A.wins = []; A.lamps = [];
    const dx = tx - 7, dy = Math.round(hz * 0.48);
    for (let y = -7; y <= 7; y++) for (let x = -6; x <= 6; x++) { const d = Math.hypot(x, y * 0.85); if (d <= 6.5) R.set(dx + x, dy + y, C(d > 5.4 ? '#4a321e' : y > 1 ? '#ffb85a' : '#ffd98a')); }
    R.line(dx - 6, dy, dx + 6, dy, C('#4a321e')); R.line(dx, dy - 6, dx, dy + 6, C('#4a321e')); A.wins.push({ x: dx, y: dy, col: '#ffcf7a' });
    R.rect(dx - 9, dy + 8, 16, 2, C('#6a4a2e')); R.rect(dx - 9, dy + 8, 16, 1, C('#a8845a'));
    for (let k = 0; k < 3; k++) R.rect(dx - 8 + k * 5, dy + 5, 3, 3, C(['#e05a5a', '#f2c230', '#e8e0f0'][k]));   // 창가 화분
    // 왼쪽 굵은 가지 + 새 둥지 (알 세 개)
    const brY = x => Math.round(hz * 0.22 + x * 0.14 + Math.sin(x / 9) * 2);
    for (let x = 0; x < Math.round(W * 0.4); x++) { const y0 = brY(x), th = Math.max(2, 8 - Math.floor(x / 10)); for (let k = 0; k < th; k++) R.set(x, y0 + k, C(k === 0 ? '#b08a60' : k < th / 2 ? '#7a5a3a' : '#5a4028')); if (x % 13 === 5) R.set(x, y0 + 1, C('#6a8a48')); }
    const nx = Math.round(W * 0.2), ny = brY(nx) - 1;
    for (let i = -13; i <= 13; i++) { const d = Math.round(Math.sqrt(Math.max(0, 169 - i * i)) * 0.42); for (let k = 0; k <= d; k++) R.set(nx + i, ny - k + 3, C((i + k) % 3 === 0 ? '#5a4020' : (i * 2 + k) % 5 === 0 ? '#d8b070' : '#946e3c')); }
    for (const [ex, col] of [[-6, '#e8f0f8'], [0, '#b8d8f0'], [6, '#f4ecdc']]) { R.disc(nx + ex, ny - 3, 3, C(col)); R.set(nx + ex - 1, ny - 5, C('#ffffff')); R.set(nx + ex + 2, ny - 2, C('#8aa0b8')); }
    for (let i = -14; i <= 14; i += 2) R.set(nx + i, ny - Math.round(Math.sqrt(Math.max(0, 196 - i * i)) * 0.4) + 2, C('#c8a060'));
    A.nest = { x: nx, y: ny - 7 };
    for (const fx of [0.08, 0.32]) { const x = Math.round(W * fx), y0 = brY(x) + 5; R.line(x, y0, x, y0 + 9, C('#4a3a28')); R.rect(x - 1, y0 + 9, 3, 4, C('#e8a040')); R.set(x, y0 + 10, C('#fff0b0')); A.lamps.push({ x, y: y0 + 11, col: '#ffd27a', r: 6 }); }
    // 발판: 거목 줄기에 붙은 넓은 나무 판자 (멀수록 좁아지는 사다리꼴, 판자는 소실점으로)
    const lx = y => { const t = (y - hz) / (H - hz); return Math.round(W * (0.3 - t * 0.42)); };
    const vx0 = W * 0.62, vy0 = hz - 40;
    for (let y = hz + 2; y < H; y++) { const t = (y - hz) / (H - hz), x0 = Math.max(0, lx(y));
      for (let x = x0; x < W; x++) {
        const u = (x - vx0) / (y - vy0) * 8, iu = Math.floor(u), fu = u - iu, z = 260 / (y - vy0), row = Math.floor(z * 1.3 + (iu * 0.37 % 1));
        let c = ['#866440', '#7a5a38', '#90704a', '#74563a'][(iu + 40) % 4];
        if (fu < 0.07 + t * 0.03) c = '#3e2c1c';                     // 판자 사이 틈
        else if (Math.abs((z * 1.3 + (iu * 0.37 % 1)) - row) < 0.04 + t * 0.02) c = '#4e3824';   // 판자 이음매
        else if (vnoise2(x / 9, z * 2, 317) > 0.74 && dither(x, y, 0.5)) c = '#a8845a';
        if (x - x0 < 2) c = '#c8a070';
        R.set(x, y, C(c));
      }
      for (let k = 1; k <= 3 + Math.round(t * 5); k++) R.set(x0 - k, y, C(k === 1 ? '#5a4028' : '#3e2c1c'));   // 판자 두께
    }
    // 왼쪽 가장자리 난간 (기둥 + 밧줄)
    const posts = [];
    for (let k = 0; k < 7; k++) { const t = Math.pow(k / 6, 1.6), y = Math.round(hz + 4 + t * (H - hz - 8)), x = lx(y) + 2, h = Math.round(5 + t * 22); R.rect(x, y - h, 1 + Math.round(t * 3), h, C('#5a4028')); R.set(x, y - h, C('#b08a60')); posts.push([x + Math.round(t), y - h + 1]); }
    for (let k = 1; k < posts.length; k++) { const [x0, y0] = posts[k - 1], [x1, y1] = posts[k]; for (let q = 0; q <= 20; q++) { const u = q / 20; R.set(Math.round(x0 + (x1 - x0) * u), Math.round(y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * 2), C('#d8c090')); } }
    // 먼 쪽 난간 (판자 끝) + 줄기 밑 상자·밧줄 더미
    const fx0 = lx(hz + 2);
    for (let x = fx0; x < tx - tw + 2; x++) R.set(x, hz - 3 + Math.round(Math.sin((x - fx0) / 18 * Math.PI) * 1.2), C('#d8c090'));
    for (let x = fx0 + 3; x < tx - tw; x += 16) { R.rect(x, hz - 5, 2, 8, C('#5a4028')); R.set(x, hz - 5, C('#b08a60')); }
    for (const [cx0, cy0, w, h] of [[tx - tw - 14, hz + 14, 12, 9], [tx - tw - 6, hz + 8, 9, 7]]) { R.rect(cx0, cy0 - h, w, h, C('#8a6238')); R.rect(cx0, cy0 - h, w, 1, C('#c49a5c')); R.rect(cx0, cy0 - 1, w, 1, C('#4a3220')); R.line(cx0, cy0 - h, cx0 + w - 1, cy0 - 1, C('#6a4a2a')); R.rect(cx0, cy0 - h, 1, h, C('#b08a60')); }
    for (let a = 0; a < 3; a++) for (let i = 0; i < 24; i++) { const an = i / 24 * Math.PI * 2; R.set(Math.round(tx - tw - 24 + Math.cos(an) * (6 - a * 1.6)), Math.round(hz + 18 + Math.sin(an) * (2.4 - a * 0.6)), C(a % 2 ? '#c8b080' : '#a8905e')); }
    // 햇살 기둥
    A.beams = [[0.16, 8], [0.46, 6], [0.64, 10]];
    for (const [x0, w] of A.beams) for (let y = 0; y < H; y++) { const xc = W * x0 + y * 0.45; for (let x = Math.round(xc - w); x <= xc + w; x++) { const e = 1 - Math.abs(x - xc) / w; if (dither(x, y, e * 0.16 * (1 - y / H * 0.5))) R.blend(x, y, C('#fff8d0'), 0.3); } }
    for (let i = 0; i < 46; i++) { const t = Math.pow(rng(), 0.8), y = Math.round(hz + 4 + t * (H - hz - 6)), x = Math.round(lx(y) + 4 + rng() * (W - lx(y) - 30)); R.rect(x, y, 2, 1, C(['#6a9a48', '#a8c860', '#c8902e', '#e8e0d0'][i % 4])); }
    A.stand = { top: '#a07c48', hi: '#c49a5c', rim: '#5a4024', side: '#6e5232', side2: '#4a3420', th: 4,
      pattern: (x, y, d) => ((Math.round(Math.atan2(y * 3, x) * 5) + Math.round(d * 6)) % 3 === 0 ? C('#7e5e36') : null),
      after: (R2, cx, cy, rx, ry) => { for (let a = 0; a < 40; a++) { const an = a / 40 * Math.PI * 2; R2.set(Math.round(cx + Math.cos(an) * (rx + 1)), Math.round(cy + Math.sin(an) * (ry + 1)), C(a % 2 ? '#c8a060' : '#5a4020')); } } };
    for (let k = 0; k < 4; k++) { const x0 = W - 4 - k * 9, len = 26 + k * 10; for (let y = 0; y < len; y++) { const x = Math.round(x0 + Math.sin(y / 7 + k) * 2); F.set(x, y, C('#3e5a2a')); if (y % 5 === 2) { F.rect(x - 3, y, 3, 2, C('#5a8a3a')); F.set(x - 3, y, C('#8ab858')); } if (y % 5 === 4) F.rect(x + 1, y, 3, 2, C('#4a7a32')); } }
    blob(F, [{ x: W - 6, y: 4, r: 12 }, { x: W - 20, y: 2, r: 9 }, { x: W - 2, y: 16, r: 8 }], ['#8ab858', '#5a8a3a', '#3e6a2a', '#2a4a1e']);
    return { dark: '#1e2a1a' };
  },
  // ===== 녹슨 벌목장: 비 오는 숲속 제재소 — 녹슨 함석지붕, 물레방아와 물길, 통나무 더미, 녹슨 둥근톱, 진흙과 톱밥 =====
  sawmill(R, F, W, H, L, rng, A) {
    const hz = L.hz;
    vgrad(R, 0, hz + 2, ['#262e32', '#2e383c', '#3a4446', '#485250', '#58625c', '#6a7468', '#7a8476']);
    cloudBands(R, hz, [[0.06, '#1e2428', 3, 10], [0.22, '#2a3236', 9, 8], [0.4, '#3a4444', 15, 6]]);
    // 안개 낀 전나무 숲 세 겹
    const forest = (base, amp, seed, col, step, hmin, hmax) => {
      for (let x = 0; x < W; x++) { const top = Math.round(base - fbm(x / 14, seed) * amp); for (let y = top; y <= hz + 2; y++) R.set(x, y, C(col)); }
      for (let x = 0; x < W; x += step) { const top = Math.round(base - fbm(x / 14, seed) * amp), h = hmin + Math.round(hash2(x, seed, 3) * (hmax - hmin)); pine(R, x + Math.round(hash2(x, seed, 5) * step), top + 1, h, col, col); }
    };
    forest(hz - 20, 10, 401, '#4a5652', 5, 8, 16); hazeBand(R, hz - 30, hz - 6, '#7a8478', 0.5);
    forest(hz - 8, 8, 403, '#36423e', 6, 10, 20); hazeBand(R, hz - 14, hz + 2, '#6a7468', 0.45);
    forest(hz + 2, 6, 405, '#26302c', 8, 14, 26);
    // 베어 낸 그루터기 언덕 (오른쪽 뒤)
    for (let i = 0; i < 9; i++) { const x = Math.round(W * (0.62 + i * 0.045)), y = hz - 2 - Math.round(Math.sin(i) * 2); R.rect(x, y - 2, 3, 2, C('#7a5a3a')); R.rect(x, y - 2, 3, 1, C('#c8a070')); }
    // 제재소 건물 (왼쪽 가운데): 검게 젖은 판자벽, 녹슨 함석지붕, 열린 옆면 안의 둥근톱, 굴뚝
    const mx0 = Math.round(W * 0.06), mw = Math.round(W * 0.5), mb = hz + 8, mh = 26;
    for (let x = mx0; x < mx0 + mw; x++) for (let y = mb - mh; y < mb; y++) { const plank = (x - mx0) % 4 === 0; R.set(x, y, C(plank ? '#1e1a18' : vnoise2(x / 2, y / 9, 407) > 0.6 ? '#3e3430' : '#342c28')); }
    for (let x = mx0; x < mx0 + mw; x += 4) for (let y = mb - mh; y < mb; y++) if (vnoise2(x, y / 3, 409) > 0.55) R.set(x + 1, y, C('#4a2e20'));   // 녹물 자국
    const roofTop = mb - mh - 12;
    for (let j = 0; j <= 12; j++) { const xl = mx0 - 3 - Math.round(j * 0.3), xr = mx0 + mw + 3 + Math.round(j * 0.3); for (let x = xl; x <= xr; x++) { const rib = (x - xl) % 3 === 0; const rust = vnoise2(x / 4, j / 3, 411); R.set(x, roofTop + j, C(j === 12 ? '#2a1a12' : rib ? (rust > 0.5 ? '#6a3418' : '#4a4e52') : rust > 0.62 ? '#a8522a' : rust > 0.4 ? '#8a4424' : '#6a6e70')); } }
    for (let x = mx0 - 3; x <= mx0 + mw + 3; x += 2) R.set(x, roofTop, C('#c87a4a'));
    // 열린 옆면 (가운데): 안쪽 어둠 + 녹슨 둥근톱 날
    const ox = mx0 + Math.round(mw * 0.44), ow = 22;
    R.rect(ox, mb - mh + 4, ow, mh - 4, C('#100c0c'));
    const bxs = ox + 11, bys = mb - 11;
    for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) { const d = Math.hypot(x, y); if (d <= 9.4) { const tooth = d > 8 && (Math.round(Math.atan2(y, x) / (Math.PI * 2) * 24 + 24) % 2 === 0); R.set(bxs + x, bys + y, C(d > 8 ? (tooth ? '#8a8a92' : '#100c0c') : d < 2 ? '#2a2a30' : (x + y) % 5 === 0 ? '#9a5a30' : d < 6 ? '#7a7c84' : '#6a4a3a')); } }
    R.rect(ox, mb - 3, ow, 3, C('#5a4030')); R.rect(ox, mb - 3, ow, 1, C('#8a6a4a'));   // 작업대
    A.lamps = [{ x: ox + 3, y: mb - mh + 7, col: '#ffb347', r: 7, buzz: true }]; R.rect(ox + 2, mb - mh + 6, 2, 2, C('#ffd27a'));
    A.chim = [{ x: mx0 + 8, y: roofTop - 9 }]; R.rect(mx0 + 6, roofTop - 9, 4, 10, C('#2a2626')); R.rect(mx0 + 5, roofTop - 10, 6, 2, C('#4a3a34'));
    // 물레방아 (건물 오른쪽 끝) + 물길(나무 수로)
    const wx = mx0 + mw + 8, wy = mb - 12, wr = 13;
    for (let a = 0; a < 90; a++) { const an = a / 90 * Math.PI * 2; for (const rr of [wr, wr - 1]) R.set(Math.round(wx + Math.cos(an) * rr), Math.round(wy + Math.sin(an) * rr), C(rr === wr ? '#3a2a1e' : '#5a4030')); }
    R.disc(wx, wy, 2, C('#2a2a2e')); A.wheel = { x: wx, y: wy, r: wr };
    for (let x = wx - 4; x < W; x++) { const y = wy - wr - 3 - Math.round((x - wx) * 0.12); R.rect(x, y, 1, 3, C('#4a3426')); R.set(x, y, C('#7a5a3e')); R.set(x, y + 1, C('#6a8aa0')); }
    for (let x = wx + 8; x < W; x += 14) { const y = wy - wr - Math.round((x - wx) * 0.12); R.rect(x, y, 2, mb - y + 4, C('#3a2a1e')); }
    A.flume = { x0: wx - 4, y0: wy - wr - 2 };
    // 통나무 더미 (오른쪽)
    const logs = (lx0, ly0, rows) => { for (let r = 0; r < rows; r++) for (let k = 0; k < rows - r; k++) { const x = lx0 + k * 9 + r * 4.5, y = ly0 - r * 7; R.rect(Math.round(x) - 12, Math.round(y) - 3, 12, 7, C('#5a3e28')); R.rect(Math.round(x) - 12, Math.round(y) - 3, 12, 1, C('#7a5a3a')); for (let yy = -3; yy <= 3; yy++) for (let xx = -4; xx <= 4; xx++) { const d = Math.hypot(xx, yy * 1.15); if (d <= 4) R.set(Math.round(x) + xx, Math.round(y) + yy, C(d > 3.4 ? '#4a321e' : Math.round(d) % 2 ? '#c89a62' : '#a87a48')); } } };
    // 진흙 땅: 물웅덩이 · 톱밥(제재소 앞) · 바퀴 자국 · 판자 길
    const mud = ['#2a221e', '#2e2620', '#342a22', '#3a2e24', '#40342a'].map(C), sdx = mx0 + mw * 0.5, sdy = mb + 10;
    for (let y = hz + 2; y < H; y++) { const t = (y - hz) / (H - hz); for (let x = 0; x < W; x++) {
      if (y < mb && x > mx0 - 4 && x < mx0 + mw + 4) continue;
      let c = bandPick(mud, x, y, Math.pow(t, 0.8));
      const n = vnoise2(x / (8 + t * 10), y / (2 + t * 5), 413);
      if (n > 0.74 && dither(x, y, 0.5)) c = C('#52443a'); if (n < 0.2 && dither(x, y, 0.5)) c = C('#1c1614');
      if (n > 0.8 && hash2(x, y, 9) > 0.97) c = C('#6a7676');   // 젖은 흙에 비친 하늘
      const sd = ((x - sdx) / 52) ** 2 + ((y - sdy) / 16) ** 2;
      if (sd < 1 && vnoise2(x / 4, y / 2.5, 415) > 0.45 + sd * 0.3) c = C(dither(x, y, 0.5) ? '#b89a62' : '#9a7e4c');
      R.set(x, y, c);
    } }
    logs(Math.round(W * 0.7), hz + 22, 3); logs(Math.round(W * 0.04), hz + 30, 2);
    for (let y = hz + 10; y < H; y++) { const t = (y - hz) / (H - hz), cx0 = W * 0.46 + Math.sin(t * 2.2) * W * 0.08, hw = 3 + t * W * 0.13; for (let x = Math.floor(cx0 - hw); x <= cx0 + hw; x++) { const e = Math.abs(x - cx0) / hw; if (Math.abs(e - 0.55) < 0.07) R.set(x, y, C('#1e1814')); } }
    for (let k = 0; k < 7; k++) { const t = 0.15 + k * 0.12, y = Math.round(hz + t * (H - hz)), w = Math.round(10 + t * 26), x = Math.round(W * 0.12 - t * 10); R.rect(x, y, w, Math.max(1, Math.round(t * 4)), C('#6a5038')); R.rect(x, y, w, 1, C('#8a6a4a')); }   // 판자 길
    A.puddles = [];
    for (const [px, py, pw] of [[0.6, 0.32, 10], [0.84, 0.58, 14], [0.36, 0.7, 12], [0.12, 0.88, 9]]) { const cx0 = Math.round(W * px), cy0 = Math.round(hz + (H - hz) * py), ph = Math.max(2, Math.round(pw * 0.24)); for (let y = -ph; y <= ph; y++) for (let x = -pw; x <= pw; x++) if ((x / pw) ** 2 + (y / ph) ** 2 <= 1) R.set(cx0 + x, cy0 + y, C(y < 0 ? '#4a5658' : '#3a4648')); R.rect(cx0 - Math.round(pw * 0.6), cy0 - 1, Math.round(pw * 0.7), 1, C('#7a8a88')); A.puddles.push({ x: cx0, y: cy0, w: pw, h: ph }); }
    // 기대 놓은 녹슨 둥근톱 날 (오른쪽 앞)
    const sbx = Math.round(W * 0.93), sby = hz + 44;
    for (let y = -11; y <= 11; y++) for (let x = -6; x <= 6; x++) { const d = Math.hypot(x * 1.8, y); if (d <= 11) { const tooth = d > 9.6 && (Math.round(Math.atan2(y, x * 1.8) / (Math.PI * 2) * 22 + 22) % 2 === 0); if (d > 9.6 && !tooth) continue; R.set(sbx + x, sby + y, C(d < 2 ? '#2a2a30' : vnoise2((x + 9) / 2, (y + 9) / 2, 417) > 0.55 ? '#a8582a' : x < -2 ? '#9a9aa2' : '#6a6c74')); } }
    A.stand = { top: '#a07040', hi: '#c49058', rim: '#4a3020', side: '#5a3e28', side2: '#3a2818', th: 5,
      pattern: (x, y, d) => (Math.abs(Math.sqrt(d) * 7 % 1 - 0.5) < 0.12 ? C('#7a5232') : null),   // 그루터기 나이테
      after: (R2, cx, cy) => { R2.set(cx, cy, C('#4a3020')); R2.set(cx + 1, cy, C('#4a3020')); } };
    // 전경: 도끼 꽂힌 그루터기 + 늘어진 녹슨 사슬
    const gx = W - 16, gy = H - 4;
    for (let y = -10; y <= 2; y++) for (let x = -12; x <= 12; x++) { const top = y < -7; if (top) { const d = (x / 12) ** 2 + ((y + 9) / 2.5) ** 2; if (d <= 1) F.set(gx + x, gy + y, C(Math.round(Math.sqrt(d) * 4) % 2 ? '#c89a62' : '#a87a48')); } else if (Math.abs(x) <= 11 - (y > 0 ? 1 : 0)) F.set(gx + x, gy + y, C(x < -7 ? '#6a4a30' : (x + y * 3) % 5 === 0 ? '#2a1c12' : '#4a3220')); }
    F.line(gx - 2, gy - 10, gx + 5, gy - 24, C('#6a4a2e')); F.line(gx - 1, gy - 10, gx + 6, gy - 24, C('#8a6a44'));
    for (let k = 0; k < 6; k++) F.rect(gx - 5 + k, gy - 12 + (k > 2 ? 1 : 0), 1, 3, C(k < 2 ? '#9a9aa2' : '#6a6c74'));
    A.chain = { x: W - 34, y: 0, n: 7, col: ['#8a5a32', '#5a3a22'] };
    A.rainy = true;
    return { dark: '#0c0e0c' };
  },
  // ===== 해 잠든 사막: 지평선에 걸린 거대한 해, 모래 언덕, 반쯤 묻힌 잠든 거인 석상, 부러진 오벨리스크, 멀리 낙타 행렬 =====
  desert(R, F, W, H, L, rng, A) {
    const hz = L.hz;
    vgrad(R, 0, hz + 2, ['#24162e', '#3a1c3a', '#562444', '#7a2e48', '#a03e48', '#c8584a', '#e2784a', '#f09a52', '#f8c070']);
    stars(R, rng, 12, hz * 0.25, ['#6a4a7a', '#d8b8e0']);
    // 거대한 해: 지평선에 반쯤 잠겨 있어요 (가로 띠)
    const sx = Math.round(W * 0.34), sy = hz - 6, sr = 30;
    for (let y = -sr - 22; y <= 10; y++) for (let x = -sr - 30; x <= sr + 30; x++) { const d = Math.hypot(x, y * 1.2); if (d > sr && d < sr + 30 && dither(sx + x, sy + y, (1 - (d - sr) / 30) ** 1.5 * 0.7)) R.blend(sx + x, sy + y, C('#ffc070'), 0.45); }
    for (let y = -sr; y <= sr; y++) for (let x = -sr; x <= sr; x++) { const d = Math.hypot(x, y); if (d > sr) continue; const band = (y + sr) / (2 * sr); let c = band < 0.3 ? '#ffe6a8' : band < 0.55 ? '#ffc878' : band < 0.8 ? '#ff9e5a' : '#f07848'; if (d > sr - 1.2) c = '#ffb868'; if ([8, 14, 19, 23].some(k => Math.abs(y - (k - 6)) < (k > 15 ? 1.2 : 0.6))) c = '#d8604a'; R.set(sx + x, sy + y, C(c)); }
    cloudBands(R, hz, [[0.5, '#c0504a', 5, 4], [0.7, '#e8784a', 13, 3]]);
    // 먼 모래 언덕 (해 앞을 가려요)
    const dune = (base, amp, scale, seed, lit, mid, shade) => { for (let x = 0; x < W; x++) { const h = fbm(x / scale, seed, 2) * amp, top = Math.round(base - h), sl = fbm((x + 1) / scale, seed, 2) - fbm((x - 1) / scale, seed, 2); for (let y = top; y < hz + 3; y++) R.set(x, y, C(sl > 0.004 ? shade : y - top < 2 ? lit : mid)); } };
    dune(hz - 2, 12, 30, 501, '#c8706a', '#8a4a5a', '#6a3a52');
    hazeBand(R, hz - 10, hz + 2, '#f0a070', 0.55);
    // 낙타 행렬 실루엣 (먼 언덕 위)
    A.caravan = []; for (let k = 0; k < 4; k++) A.caravan.push(Math.round(W * 0.62) + k * 7);
    // 모래 바닥: 겹겹이 쌓인 모래 언덕 (먼 것부터). 능선은 밝게, 골짜기로 갈수록 보랏빛 그늘, 밝은 면엔 바람 물결
    const layers = [[hz + 3, 0, 26, 511], [hz + 18, 6, 26, 513], [hz + 46, 11, 34, 515], [hz + 88, 16, 44, 517], [hz + 134, 22, 56, 519]];
    const tops = layers.map(([base, amp, sc, seed]) => Array.from({ length: W }, (_, x) => Math.round(base - fbm(x / sc, seed, 3) * amp)));
    const pal = [['#c8805a', '#b47058', '#9a6060', '#7e5060'], ['#d68c5c', '#c07a5a', '#a26660', '#84525e'], ['#e09a62', '#ca865c', '#aa6c62', '#8c5660'], ['#eaa868', '#d4925e', '#b27264', '#925a62'], ['#f0b46e', '#dc9c62', '#ba7866', '#9a5e64']];
    for (let x = 0; x < W; x++) for (let y = hz + 3; y < H; y++) {
      let li = 0; for (let k = 0; k < layers.length; k++) if (y >= tops[k][x]) li = k;
      const t0 = tops[li][x], next = li + 1 < layers.length ? tops[li + 1][x] : H + 8, g = Math.max(3, next - t0), u = (y - t0) / g;
      const sl = li ? tops[li][Math.min(W - 1, x + 3)] - tops[li][Math.max(0, x - 3)] : 0;   // 오른쪽으로 내려가는 비탈(+) = 그늘 쪽
      const P = pal[li];
      let c = u < 0.06 && li ? '#f8cc8e' : u + sl * 0.06 < 0.45 ? P[0] : u + sl * 0.05 < 0.7 ? P[1] : u < 0.88 ? P[2] : P[3];
      if (c !== P[0] && c !== P[1] && dither(x, y, 0.35)) c = P[1];
      if ((c === P[0] || c === P[1]) && Math.sin(x * 0.32 + y * 1.3 + fbm(x / 10, 520 + li) * 5) > 0.9) c = '#f6c482';
      R.set(x, y, C(c));
    }
    // 반쯤 묻힌 잠든 거인 석상 (오른쪽) — 왼쪽에서 노을빛을 받아요. 감은 눈, 금 간 뺨, 머리 위 해 모양 관
    const gx = Math.round(W * 0.76), gy = hz + 5, hr = 24;
    for (let k = 0; k < 9; k++) { const an = Math.PI + k / 8 * Math.PI, x0 = gx + Math.cos(an) * (hr + 2), y0 = gy - 4 + Math.sin(an) * (hr + 2) * 0.95, x1 = gx + Math.cos(an) * (hr + 9), y1 = gy - 4 + Math.sin(an) * (hr + 9) * 0.95; for (let w = -1; w <= 1; w++) R.line(Math.round(x0 + w), Math.round(y0), Math.round(x1 + w * 0.5), Math.round(y1), C(k < 4 ? '#b8705a' : '#5a3044')); }   // 해살 관
    for (let y = -hr; y <= 8; y++) for (let x = -hr; x <= hr; x++) {
      const nx = x / hr, ny = y / (hr * 1.05), d = nx * nx + ny * ny; if (d > 1) continue;
      const lit = -nx * 0.8 - ny * 0.35 + (vnoise2(x / 4, y / 4, 503) - 0.5) * 0.25;
      let c = lit > 0.42 ? '#e09a6a' : lit > 0.05 ? '#b86e58' : lit > -0.35 ? '#7a4450' : '#56304a';
      if (d > 0.9 && x < 0 && y < 0) c = '#f4b880';
      R.set(gx + x, gy + y, C(c));
    }
    const dk = C('#3a1e32'), hi = C('#f4b880');
    for (const ex of [-10, 7]) { for (let i = -5; i <= 5; i++) R.set(gx + ex + i, gy - 5 + Math.round(i * i / 9), dk); for (let i = -4; i <= 4; i += 2) R.set(gx + ex + i, gy - 3 + Math.round(i * i / 9), dk); for (let i = -5; i <= 5; i++) R.set(gx + ex + i, gy - 11 + Math.round(-(25 - i * i) / 12), C(ex < 0 ? '#8a4a50' : '#4a2840')); }   // 감은 눈 + 눈썹
    for (let y = -6; y <= 4; y++) R.set(gx - 1, gy + y, C(y < 3 ? '#c87a5e' : '#3a1e32')); R.line(gx - 4, gy + 4, gx + 2, gy + 4, dk); R.set(gx + 2, gy + 3, dk);   // 콧날
    R.line(gx - 6, gy + 8, gx + 4, gy + 8, dk); R.set(gx - 7, gy + 7, dk); R.set(gx + 5, gy + 7, dk);   // 입 (모래에 반쯤)
    R.line(gx + 10, gy - hr + 4, gx + 15, gy - 7, dk); R.line(gx + 15, gy - 7, gx + 12, gy + 2, dk); R.line(gx - 16, gy - 2, gx - 12, gy + 6, C('#8a4a50'));   // 금
    for (let x = -hr - 18; x <= hr + 20; x++) { const h = Math.round(9 * Math.cos(x / (hr + 20) * Math.PI / 2) + fbm(x / 5, 509) * 2); for (let y = 0; y < h; y++) R.set(gx + x, gy + 9 - y, C(y === h - 1 ? '#f4b47a' : x > 6 ? '#9a5c5a' : '#c88858')); }
    // 부러진 오벨리스크 두 개 (왼쪽 · 가운데)
    const obel = (x, b, w, h, tilt) => { for (let y = 0; y < h; y++) { const xx = x + Math.round(y * tilt), ww = Math.max(2, Math.round(w * (1 - y / h * 0.3))); for (let i = 0; i < ww; i++) R.set(xx + i, b - y, C(i === 0 ? '#f0a878' : i < ww * 0.5 ? '#6a3a3a' : '#4a2a34')); if (y % 7 === 3) R.set(xx + Math.round(ww / 2), b - y, C('#2a1a24')); } for (let i = 0; i < w + 2; i++) R.set(x + Math.round(h * tilt) + i - 1, b - h, C(hash2(i, h, 3) > 0.5 ? '#4a2a34' : '#6a3a3a')); };
    obel(Math.round(W * 0.08), hz + 10, 6, 30, 0.06); obel(Math.round(W * 0.53), hz + 4, 4, 16, -0.1);
    hazeBand(R, hz + 2, hz + 16, '#f8b878', 0.5);
    // 발자국 · 뼈 · 돌
    for (let y = hz + 8; y < H; y += 4) { const t = (y - hz) / (H - hz), x0 = W * 0.5 + Math.sin(t * 3) * W * 0.12, s = 1 + Math.floor(t * 2); R.rect(Math.round(x0 - 2 - s), y, s, 1, C('#8a5248')); R.rect(Math.round(x0 + 2), y + 2, s, 1, C('#8a5248')); }
    const bone = (x, y, len, ang) => { const c = C('#f0e0c8'), dx = Math.cos(ang), dy = Math.sin(ang); for (let i = 0; i <= len; i++) R.set(Math.round(x + dx * i), Math.round(y + dy * i), c); for (const e of [0, len]) { R.set(Math.round(x + dx * e - dy), Math.round(y + dy * e + dx), c); R.set(Math.round(x + dx * e + dy), Math.round(y + dy * e - dx), c); } };
    bone(Math.round(W * 0.2), hz + 40, 6, 0.4); bone(Math.round(W * 0.86), hz + 70, 7, 2.8);
    for (let i = 0; i < 16; i++) { const t = Math.pow(rng(), 0.7), y = Math.round(hz + 6 + t * (H - hz - 8)), x = Math.round(rng() * W), s = t > 0.6 ? 3 : 2; R.rect(x, y, s, s - 1, C('#6a3a3a')); R.set(x, y, C('#f0a878')); }
    A.stand = { top: '#e0a066', hi: '#f4c07e', rim: '#9a5a48', side: '#b07450', side2: '#8a5444', th: 4,
      pattern: (x, y) => (Math.sin(x * 0.5 + y * 1.4) > 0.85 ? C('#f4bc7c') : null) };
    // 전경: 모래에 반쯤 묻힌 기둥 토막(세로 홈) + 마른 덤불
    const px = W - 20, pyy = H - 6;
    for (let y = -9; y <= 9; y++) for (let x = -13; x <= 13; x++) { const e = (y / 9) ** 2; if (e > 1 || y > 4) continue; const end = x > 10 - Math.round(e * 3); F.set(px + x, pyy + y, C(end ? (Math.hypot(x - 11, y) < 3 ? '#c88a6a' : '#e0a878') : y < -5 ? '#f0b888' : x % 4 === 0 ? '#6a3a3a' : y < 0 ? '#b87a5a' : '#8a5048')); }
    for (let x = -16; x <= 16; x++) F.set(px + x, pyy + 5, C('#d8925e'));
    for (let i = 0; i < 9; i++) { const an = -Math.PI / 2 + (i - 4) * 0.3; let x = 14, y = H - 3; for (let k = 0; k < 10 + (i % 3) * 3; k++) { x += Math.cos(an) * 1.1 + Math.sin(k * 0.7 + i) * 0.4; y += Math.sin(an) * 1.1; F.set(Math.round(x), Math.round(y), C(k > 8 ? '#a87a52' : '#6a4a38')); } }
    A.sun = { x: sx, y: sy, r: sr }; A.vultures = true; A.sandwind = true;
    return { dark: '#1a0c16' };
  },
  // ===== 천둥 고원: 구름 바다 위로 솟은 돌기둥 고원, 먹구름과 번개, 피뢰침 선돌, 찢어진 깃발, 번개 자국 =====
  plateau(R, F, W, H, L, rng, A) {
    const hz = L.hz;
    vgrad(R, 0, hz + 2, ['#14142a', '#1c1c36', '#262844', '#323650', '#44485e', '#5c6276', '#7a8294', '#9aa4b6', '#bcc6d4']);
    // 먹구름 덩어리 (아래 가장자리가 번개빛에 밝아요)
    for (let i = 0; i < 9; i++) { const cx0 = rng() * W, cy0 = hz * (0.02 + rng() * 0.3), w = 34 + rng() * 40; blob(R, [{ x: cx0, y: cy0, r: w * 0.3 }, { x: cx0 + w * 0.32, y: cy0 + 4, r: w * 0.24 }, { x: cx0 - w * 0.32, y: cy0 + 5, r: w * 0.22 }, { x: cx0 + w * 0.1, y: cy0 - w * 0.15, r: w * 0.2 }], ['#4a4e6a', '#383c56', '#2a2c44', '#1e2034'], { lift: -0.15 }); }
    for (let x = 0; x < W; x++) { const y = Math.round(hz * 0.36 + fbm(x / 18, 601) * 8); for (let k = 0; k < 2; k++) if (dither(x, y + k, 0.6)) R.blend(x, y + k, C('#9aa0c8'), 0.5); }
    // 하늘 틈 (멀리 밝은 빛)
    for (let y = Math.round(hz * 0.48); y < hz * 0.72; y++) for (let x = 0; x < W; x++) { const e = Math.abs((y - hz * 0.6) / (hz * 0.12)); if (dither(x, y, (1 - e) * 0.4 * (0.5 + 0.5 * Math.sin(x / 31)))) R.blend(x, y, C('#e0e8f4'), 0.35); }
    // 멀리 구름 바다 위 돌기둥(메사)
    const mesa = (x0, w, h, base) => {   // 아래가 넓은 바위 기둥: 왼쪽이 밝고, 층이 보여요
      for (let y = base - h; y < base; y++) { const u = (y - (base - h)) / h, ww = w * (0.7 + u * 0.5) + Math.round(fbm(y / 4, x0) * 3), xl = Math.round(x0 + w / 2 - ww / 2);
        for (let x = xl; x < xl + ww; x++) { const e = (x - xl) / ww; R.set(x, y, C(y === base - h ? '#a8b0c0' : e < 0.2 ? '#7a8296' : e > 0.65 ? '#3a3e52' : (Math.floor((y + x0) / 4) % 2 ? '#4e5468' : '#565c70'))); } }
    };
    mesa(Math.round(W * 0.05), 14, 26, hz - 4); mesa(Math.round(W * 0.33), 9, 18, hz - 2); mesa(Math.round(W * 0.6), 18, 34, hz - 3); mesa(Math.round(W * 0.86), 10, 20, hz - 2);
    R.rect(Math.round(W * 0.6) + 6, hz - 42, 2, 5, C('#3a3e50')); R.rect(Math.round(W * 0.6) + 5, hz - 43, 4, 1, C('#5a6074'));   // 먼 피뢰침
    A.boltTo = { x: Math.round(W * 0.6) + 7, y: hz - 43 };
    // 구름 바다
    for (let i = 0; i < 22; i++) { const x = (i / 21) * (W + 20) - 10 + (rng() - 0.5) * 8, y = hz - 2 + rng() * 6, r = 7 + rng() * 9; blob(R, [{ x, y, r }, { x: x + r * 0.9, y: y + 2, r: r * 0.7 }], ['#e8eef6', '#c8d2e0', '#a8b4c8', '#8a96ac'], { flatBottom: hz + 6 }); }
    hazeBand(R, hz - 6, hz + 4, '#d8e0ec', 0.45);
    // 고원 바닥: 평평한 바위판, 갈라진 틈, 번개 자국(유리처럼 그을림), 바람에 누운 풀
    const rock = ['#565a6a', '#4e5262', '#484c5c', '#424656', '#3c4050'].map(C);
    for (let y = hz + 4; y < H; y++) { const t = (y - hz) / (H - hz); for (let x = 0; x < W; x++) {
      let c = bandPick(rock, x, y, Math.pow(t, 0.8));
      const n = vnoise2(x / (6 + t * 12), y / (2 + t * 6), 603), cr = vnoise2(x / (4 + t * 7), y / (1.6 + t * 3.6), 605), lc = vnoise2(x / 3, y / 2, 607);
      if (n > 0.7) c = C(dither(x, y, 0.6) ? '#6a6e7e' : '#5e6272');      // 밝은 바위판
      if (n < 0.24 && dither(x, y, 0.5)) c = C('#34374a');
      if (lc > 0.9 && n > 0.55) c = C(lc > 0.94 ? '#a8b07a' : '#7a8a5e');   // 이끼·지의류
      if (Math.abs(cr - 0.5) < 0.018) c = C('#24262e');   // 갈라진 틈
      R.set(x, y, c);
    } }
    for (let y = hz + 4; y < hz + 7; y++) for (let x = 0; x < W; x++) R.set(x, y, C(y === hz + 4 ? '#a8aebc' : dither(x, y, 0.5) ? '#7a7e8e' : '#5e6272'));   // 고원 끝 가장자리
    for (const [fx, fy, r] of [[0.26, 0.16, 5], [0.68, 0.1, 4], [0.86, 0.42, 7], [0.06, 0.5, 6]]) { const x = Math.round(W * fx), y = Math.round(hz + 6 + (H - hz) * fy); blob(R, [{ x, y, r }, { x: x + r * 0.8, y: y + 1, r: r * 0.7 }], ['#8a90a0', '#646a7c', '#464a5c', '#30333f'], { flatBottom: y + Math.round(r * 0.5) }); }   // 큰 바위
    // 번개 자국: 가운데에서 갈라져 나가는 검은 유리 무늬
    A.scars = [];
    for (const [fx, fy] of [[0.4, 0.3], [0.78, 0.66]]) { const x0 = Math.round(W * fx), y0 = Math.round(hz + (H - hz) * fy); R.disc(x0, y0, 2, C('#22242e')); for (let k = 0; k < 6; k++) { let x = x0, y = y0; const an = k / 6 * Math.PI * 2 + 0.3; for (let s = 0; s < 6 + (k % 3) * 3; s++) { x += Math.cos(an) * 1.6 + (hash2(k, s, 3) - 0.5); y += Math.sin(an) * 0.7; R.set(Math.round(x), Math.round(y), C(s < 3 ? '#1e2030' : '#3a3e52')); } } A.scars.push({ x: x0, y: y0 }); }
    for (let i = 0; i < 40; i++) { const t = Math.pow(rng(), 0.8), y = Math.round(hz + 8 + t * (H - hz - 10)), x = Math.round(rng() * W), h = 2 + Math.round(t * 4); for (let k = 0; k < h; k++) R.set(x + Math.round(k * 0.7), y - k, C(k === h - 1 ? '#b8c08a' : '#6a7a5a')); }
    // 피뢰침 선돌 둘 (룬이 새겨진 돌 + 쇠 침, 고리)
    A.rods = [];
    const rod = (x, b, h) => {
      for (let y = 0; y < h; y++) for (let i = -3; i <= 3; i++) R.set(x + i, b - y, C(i === -3 ? '#9aa0ac' : i > 1 ? '#3e4250' : (y * 3 + i) % 11 === 0 ? '#4a4e5c' : '#6a6e7c'));
      for (let k = 0; k < 4; k++) R.set(x - 1 + (k % 2), b - 5 - k * 3, C('#7ae0f0'));   // 룬
      R.rect(x, b - h - 16, 1, 16, C('#9a9cac')); R.set(x - 1, b - h - 16, C('#cfd4e0'));
      for (let k = 0; k < 3; k++) R.rect(x - 1, b - h - 4 - k * 4, 3, 1, C('#b88a5a'));   // 구리 고리
      A.rods.push({ x, y: b - h - 16 });
    };
    rod(Math.round(W * 0.12), hz + 34, 22); rod(Math.round(W * 0.92), hz + 18, 16);
    // 찢어진 깃발 기둥 (오른쪽 가운데)
    const fx0 = Math.round(W * 0.56), fy0 = hz + 12; R.rect(fx0, fy0 - 30, 1, 30, C('#3a2e28')); R.set(fx0, fy0 - 31, C('#c8b070')); A.flag = { x: fx0 + 1, y: fy0 - 29 };
    A.stand = { top: '#7e828c', hi: '#9aa0aa', rim: '#3e4250', side: '#4e525e', side2: '#363a46', th: 5,
      pattern: (x, y, d) => (Math.abs(d - 0.42) < 0.05 && (Math.round(Math.atan2(y, x) * 8) % 2 === 0) ? C('#5ac8e0') : null) };
    // 전경: 왼쪽 큰 선돌 가장자리(룬) + 바람에 날리는 풀
    for (let y = 0; y < H; y++) for (let x = 0; x < 11 - Math.round(Math.max(0, 40 - y) * 0.1); x++) F.set(x, y, C(x === 10 - Math.round(Math.max(0, 40 - y) * 0.1) ? '#9aa0ac' : (x + Math.floor(y / 5)) % 7 === 0 ? '#3e4250' : '#5a5e6c'));
    for (let k = 0; k < 5; k++) { F.rect(4, H - 60 + k * 8, 3, 1, C('#5ac8e0')); if (k % 2) F.rect(5, H - 59 + k * 8, 1, 2, C('#5ac8e0')); }
    A.runeF = { x: 5, y: H - 44 };
    for (let i = 0; i < 14; i++) { const x = W - 3 - i * 2.4, h = 8 + (i * 7) % 10; for (let k = 0; k < h; k++) F.set(Math.round(x - (k / h) ** 1.5 * 6), H - 1 - k, C(k > h - 3 ? '#c8d0a0' : '#6a7a5a')); }
    A.wind = true;
    return { dark: '#0a0a16' };
  },
  // ===== 인형 극장: 무대 위 — 그림 배경막(달과 언덕), 붉은 벨벳 막, 금빛 액자 틀, 매달린 꼭두각시, 핀 조명, 무대 판자와 각광 =====
  theater(R, F, W, H, L, rng, A) {
    const hz = L.hz, back = hz + 4;
    // 그림 배경막: 남색 천에 그린 밤하늘·초승달·언덕·성 (천 주름과 이음선이 보여요)
    vgrad(R, 0, back, ['#1a1c3e', '#20244a', '#282e56', '#303a62', '#3a466c']);
    for (let i = 0; i < 26; i++) { const x = Math.round(rng() * W), y = Math.round(rng() * back * 0.7); R.set(x, y, C('#f0e0a0')); if (i % 4 === 0) { R.set(x - 1, y, C('#c8b070')); R.set(x + 1, y, C('#c8b070')); R.set(x, y - 1, C('#c8b070')); R.set(x, y + 1, C('#c8b070')); } }
    const mx = Math.round(W * 0.66), my = Math.round(back * 0.3);
    for (let y = -12; y <= 12; y++) for (let x = -12; x <= 12; x++) { if (Math.hypot(x, y) <= 12 && Math.hypot(x + 6, y - 3) > 10) R.set(mx + x, my + y, C(x < -2 ? '#fff2c0' : '#f0d890')); }
    R.line(mx, my - 14, mx, -2, C('#8a8a7a'));   // 달을 매단 줄
    for (let x = 0; x < W; x++) { const top = Math.round(back - 14 - Math.sin(x / 30) * 6 - Math.sin(x / 13) * 2); for (let y = top; y < back; y++) R.set(x, y, C(y < top + 2 ? '#4a6a5a' : '#2e4a40')); }
    const cx0 = Math.round(W * 0.3), cb = back - 12;   // 그려진 성
    for (const [ox, w, h] of [[0, 14, 18], [-9, 6, 24], [12, 6, 22]]) { R.rect(cx0 + ox, cb - h, w, h, C('#1e2a36')); for (let k = 0; k < w; k += 2) R.rect(cx0 + ox + k, cb - h - 2, 1, 2, C('#1e2a36')); }
    R.rect(cx0 + 5, cb - 8, 3, 4, C('#f0c860')); R.rect(cx0 - 7, cb - 16, 2, 2, C('#f0c860'));
    for (let x = 6; x < W; x += 31) for (let y = 0; y < back; y++) if (dither(x, y, 0.5)) R.blend(x, y, C('#0e1028'), 0.5);   // 천 이음선
    for (let x = 0; x < W; x++) for (let y = 0; y < back; y++) { const f = Math.sin(x / 5.3) * 0.5 + 0.5; if (dither(x, y, f * 0.18)) R.blend(x, y, C('#0a0c20'), 0.4); }   // 천 주름
    // 날개막(양옆 판자 무대 장치): 판지로 만든 나무 실루엣
    for (const [x0, dir] of [[Math.round(W * 0.2), 1], [Math.round(W * 0.84), -1]]) { for (let y = back - 34; y < back + 2; y++) { const w = 3 + Math.round((y - (back - 34)) * 0.06); R.rect(x0 - w, y, w * 2, 1, C('#2a2a1e')); } blob(R, [{ x: x0, y: back - 40, r: 11 }, { x: x0 + 8 * dir, y: back - 34, r: 8 }, { x: x0 - 7 * dir, y: back - 33, r: 7 }], ['#4a6a3a', '#3a5a32', '#2e4a2a', '#22381e']); }
    // 무대 바닥 판자 (원근, 소실점 가운데) + 뚜껑문
    const vx = W * 0.5, vy = hz - 60;
    for (let y = back; y < H; y++) { const t = (y - back) / (H - back);
      for (let x = 0; x < W; x++) {
        const u = (x - vx) / (y - vy) * 9, iu = Math.floor(u), fu = u - iu;
        let c = ['#7a4a2a', '#84522e', '#6e4226', '#8a5832'][(iu + 40) % 4];
        if (fu < 0.06 + t * 0.03) c = '#2e1a10';
        else if (vnoise2(x / 10, (y - vy) / 3, 701) > 0.72 && dither(x, y, 0.5)) c = '#a06a3a';
        if (t < 0.05) c = '#3a2414';
        R.set(x, y, C(c));
      }
    }
    for (let y = back; y < back + 3; y++) for (let x = 0; x < W; x++) R.set(x, y, C(y === back ? '#1a0e08' : '#4a2c18'));
    const tdx = Math.round(W * 0.42), tdy = Math.round(back + (H - back) * 0.45);
    for (let i = -10; i <= 10; i++) { R.set(tdx + i, tdy - 3, C('#2e1a10')); R.set(tdx + i, tdy + 4, C('#2e1a10')); } for (let j = -3; j <= 4; j++) { R.set(tdx - 10 - Math.round(j * 0.2), tdy + j, C('#2e1a10')); R.set(tdx + 10 + Math.round(j * 0.2), tdy + j, C('#2e1a10')); }
    R.rect(tdx + 6, tdy, 2, 1, C('#c8a040'));   // 뚜껑문 고리
    // 핀 조명 웅덩이 (바닥)
    lightPool(R, Math.round(W * 0.72), Math.round(H * 0.6), 30, 9, '#fff0c8', 0.55); lightPool(R, Math.round(W * 0.26), Math.round(H * 0.93), 36, 10, '#fff0c8', 0.5);
    // 붉은 벨벳 막 (양옆, 세로 주름) + 금술로 묶음
    const curtain = (side) => { for (let y = 0; y < H; y++) { const gather = y > H * 0.52 && y < H * 0.6 ? 4 : 0, w = Math.round(W * 0.15 + Math.sin(y / H * Math.PI) * W * 0.03) - gather; for (let k = 0; k < w; k++) { const x = side < 0 ? k : W - 1 - k, f = Math.sin((k + y * 0.05) * 0.9), edge = k === w - 1; R.set(x, y, C(edge ? '#e86a5a' : f > 0.55 ? '#c83038' : f > -0.2 ? '#9a2028' : '#6a1218')); } } };
    curtain(-1); curtain(1);
    for (const sd of [-1, 1]) { const x = sd < 0 ? Math.round(W * 0.13) : W - 1 - Math.round(W * 0.13), y = Math.round(H * 0.56); R.rect(x - 2, y - 2, 5, 4, C('#e8b040')); R.rect(x - 1, y + 2, 3, 6, C('#c88a28')); R.set(x - 1, y - 1, C('#fff0a0')); }
    // 위 휘장(물결 모양) + 금 장식 테두리
    for (let x = 0; x < W; x++) { const sc = Math.round(14 + Math.abs(Math.sin(x / W * Math.PI * 6)) * 6); for (let y = 0; y < sc; y++) { const f = Math.sin(x * 0.7); R.set(x, y, C(y === sc - 1 ? '#e8b040' : y > sc - 3 ? '#b87a20' : f > 0.4 ? '#c03038' : '#8a1a24')); } if (x % 3 === 0) R.set(x, sc, C('#e8b040')); }
    for (let x = 0; x < W; x++) { R.set(x, 0, C('#5a3a10')); R.set(x, 1, C('#e8b040')); R.set(x, 2, C('#b87a20')); }
    // 매달린 꼭두각시 셋 (줄은 위로 사라져요) — 위치만 정해 두고 움직임에서 그려요
    A.puppets = [{ x: Math.round(W * 0.4), y: Math.round(back * 0.55), c: '#d8a868', h: '#8a3a3a' }, { x: Math.round(W * 0.55), y: Math.round(back * 0.42), c: '#c8c0b0', h: '#3a4a8a' }, { x: Math.round(W * 0.26), y: Math.round(back * 0.36), c: '#e0c090', h: '#3a7a4a' }];
    // 각광 (무대 앞 가장자리 등불) — 전경
    A.lamps = []; A.foot = [];
    for (let x = 6; x < W; x += 16) { F.rect(x - 3, H - 4, 7, 4, C('#2a1a10')); F.rect(x - 3, H - 4, 7, 1, C('#c88a28')); F.rect(x - 1, H - 6, 3, 2, C('#fff0b0')); A.foot.push({ x, y: H - 5 }); }
    A.stand = { top: '#8a5a32', hi: '#a87040', rim: '#3a2414', side: '#c03038', side2: '#7a1820', th: 5,
      pattern: (x, y) => (x % 6 === 0 ? C('#6a4226') : null),
      after: (R2, cx, cy, rx, ry) => { for (let x = -rx; x <= rx; x += 3) { const yb = Math.round(ry * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2))); R2.set(cx + x, cy + yb + 5, C('#e8b040')); } } };   // 둥근 무대(앞치마는 붉은 천 + 금 장식)
    A.spots = [{ x: Math.round(W * 0.72), y: Math.round(H * 0.6) }, { x: Math.round(W * 0.26), y: Math.round(H * 0.93) }];
    return { dark: '#0c0408' };
  },
  // ===== 끝없는 서고: 높이를 알 수 없는 책장 벽, 둥근 색유리 창과 달빛, 발코니와 사다리, 떠다니는 책, 촛대와 샹들리에 =====
  library(R, F, W, H, L, rng, A) {
    const hz = L.hz, floor0 = hz + 6;
    // 뒷벽 = 책장. 칸마다 색이 다른 책등, 높이와 기울기가 달라요
    for (let y = 0; y < floor0; y++) for (let x = 0; x < W; x++) R.set(x, y, C('#2a1a14'));
    const shelfH = 13, colW = 34;
    for (let sy = floor0 - shelfH; sy > -shelfH; sy -= shelfH) for (let sx = -((Math.floor(sy / shelfH) * 11) % colW); sx < W; sx += colW) {
      const dep = Math.max(0, 1 - sy / floor0);   // 위로 갈수록 어둡게
      let x = sx + 3;
      while (x < sx + colW - 3) {
        const bw = 2 + Math.floor(hash2(x, sy, 1) * 3), bh = shelfH - 3 - Math.floor(hash2(x, sy, 2) * 4), col = ['#7a2a2a', '#2a4a6a', '#3a5a3a', '#8a6a2a', '#5a3a6a', '#6a4a30', '#2a5a5a', '#8a4a3a'][Math.floor(hash2(x, sy, 3) * 8)];
        if (hash2(x, sy, 4) > 0.93) { x += 3; continue; }   // 빈 자리
        for (let k = 0; k < bh; k++) for (let i = 0; i < bw; i++) { const c = C(col).map(v => Math.round(v * (0.55 + 0.45 * (1 - dep * 0.7)))); R.set(x + i, sy + shelfH - 2 - k, i === 0 ? c.map(v => Math.min(255, v + 30)) : c); }
        if (bh > 6) R.set(x, sy + shelfH - 2 - Math.round(bh * 0.6), C('#c8a050'));   // 책등 금박
        x += bw;
      }
      for (let i = 0; i < colW; i++) { R.set(sx + i, sy + shelfH - 1, C('#6a4428')); R.set(sx + i, sy + shelfH, C('#3a2414')); }
      for (let k = 0; k <= shelfH; k++) { R.set(sx, sy + k, C('#5a3a22')); R.set(sx + 1, sy + k, C('#3a2414')); }
    }
    // 위쪽은 어둠 속으로 (끝이 안 보여요)
    for (let y = 0; y < hz * 0.5; y++) for (let x = 0; x < W; x++) if (dither(x, y, (1 - y / (hz * 0.5)) * 0.85)) R.blend(x, y, C('#0e0808'), 0.7);
    // 둥근 색유리 창 (가운데 위) + 달빛 기둥
    const wx = Math.round(W * 0.5), wy = Math.round(hz * 0.3), wr = 17;
    for (let y = -wr - 2; y <= wr + 2; y++) for (let x = -wr - 2; x <= wr + 2; x++) {
      const d = Math.hypot(x, y); if (d > wr + 2) continue;
      if (d > wr) { R.set(wx + x, wy + y, C('#5a4030')); continue; }
      const an = Math.atan2(y, x), seg = Math.floor((an + Math.PI) / (Math.PI * 2) * 12), ring = d < 5 ? 0 : d < 11 ? 1 : 2;
      const lead = Math.abs(d - 5) < 0.6 || Math.abs(d - 11) < 0.6 || Math.abs(((an + Math.PI) / (Math.PI * 2) * 12) % 1 - 0.5) > 0.45;
      R.set(wx + x, wy + y, C(lead ? '#1a1410' : ring === 0 ? '#f0e0a0' : [['#4a7ac8', '#c84a5a', '#e8c050', '#4aa878'], ['#6a5ac8', '#4ab0c8', '#c86a4a', '#8ac850']][ring - 1][seg % 4]));
    }
    A.rose = { x: wx, y: wy, r: wr };
    for (let y = wy; y < H; y++) { const xc = wx + (y - wy) * 0.35, w = 10 + (y - wy) * 0.12; for (let x = Math.round(xc - w); x <= xc + w; x++) { const e = 1 - Math.abs(x - xc) / w; if (dither(x, y, e * 0.2)) R.blend(x, y, C('#c8d8ff'), 0.35); } }
    // 2층 발코니 난간 (가로) + 기둥
    const by = Math.round(hz * 0.62);
    for (let x = 0; x < W; x++) { R.set(x, by, C('#8a6038')); R.set(x, by + 1, C('#5a3a22')); R.set(x, by - 6, C('#a87848')); if (x % 5 === 0) R.rect(x, by - 5, 1, 5, C('#6a4428')); }
    for (let x = 0; x < W; x++) R.rect(x, by + 2, 1, 2, C('#2a1810'));
    // 오른쪽 굴러다니는 사다리
    const lx0 = Math.round(W * 0.8);
    for (let y = 4; y < floor0 + 2; y++) { const x = lx0 + Math.round((y - 4) * 0.12); R.set(x, y, C('#9a6a3a')); R.set(x + 8, y, C('#9a6a3a')); if (y % 6 === 0) R.rect(x, y, 9, 1, C('#7a4a28')); }
    // 바닥: 따뜻한 나무 쪽마루 + 긴 붉은 카펫, 책 더미, 흩어진 종이
    for (let y = floor0; y < H; y++) { const t = (y - floor0) / (H - floor0); for (let x = 0; x < W; x++) {
      const u = (x - W * 0.5) / (y - floor0 + 20) * 6, row = Math.floor(260 / (y - floor0 + 20) * 2);
      let c = ((Math.floor(u) + row) % 2) ? '#6a4428' : '#5e3c22';
      if (Math.abs(u - Math.round(u)) < 0.05 + t * 0.02) c = '#3a2414';
      const cu = Math.abs(x - W * 0.5) / ((y - floor0 + 20) * 0.4);
      if (cu < 1) c = cu > 0.88 ? '#c8a040' : cu > 0.8 ? '#5a1a1a' : (Math.floor(y / 4) % 2 ? '#8a2a2a' : '#7a2424');
      R.set(x, y, C(c));
      if (t < 0.12 && dither(x, y, (0.12 - t) * 5)) R.blend(x, y, C('#1a0e08'), 0.5);
    } }
    for (let x = 0; x < W; x++) { R.set(x, floor0, C('#2a1810')); R.set(x, floor0 + 1, C('#4a2e1a')); }
    // 책 더미 (바닥)
    const stack = (x, y, n) => { for (let k = 0; k < n; k++) { const w = 12 + Math.round(hash2(x, k, 1) * 6), ox = Math.round((hash2(x, k, 2) - 0.5) * 4), col = ['#7a2a2a', '#2a4a6a', '#3a5a3a', '#8a6a2a', '#5a3a6a'][k % 5]; R.rect(x + ox, y - (k + 1) * 3, w, 3, C(col)); R.rect(x + ox, y - (k + 1) * 3, w, 1, C('#e8dcc0')); R.set(x + ox, y - (k + 1) * 3 + 1, C('#c8a050')); } };
    stack(Math.round(W * 0.06), floor0 + 24, 5); stack(Math.round(W * 0.84), floor0 + 40, 4); stack(Math.round(W * 0.33), floor0 + 14, 3);
    for (let i = 0; i < 9; i++) { const t = Math.pow(rng(), 0.8), y = Math.round(floor0 + 4 + t * (H - floor0 - 8)), x = Math.round(rng() * W); R.rect(x, y, 4, 2, C('#e8dcc0')); R.set(x + 1, y, C('#a89878')); }
    // 독서대 + 초록 갓 등 (왼쪽)
    const dx0 = Math.round(W * 0.16), dy0 = floor0 + 10;
    R.rect(dx0 - 8, dy0 - 10, 18, 3, C('#7a4a28')); R.rect(dx0 - 8, dy0 - 10, 18, 1, C('#a87040')); R.rect(dx0 - 6, dy0 - 7, 2, 7, C('#4a2c18')); R.rect(dx0 + 6, dy0 - 7, 2, 7, C('#4a2c18'));
    R.rect(dx0 - 4, dy0 - 12, 9, 2, C('#f0e6cc')); R.set(dx0, dy0 - 12, C('#8a7a60'));
    R.rect(dx0 + 7, dy0 - 16, 1, 6, C('#c8a040')); R.rect(dx0 + 5, dy0 - 18, 5, 2, C('#2a7a4a')); A.lamps = [{ x: dx0 + 7, y: dy0 - 15, col: '#ffe08a', r: 8 }];
    // 샹들리에 (위에서 매달림)
    A.cands = [];
    for (const [fx, n] of [[0.24, 3], [0.76, 3]]) { const x = Math.round(W * fx), y = Math.round(hz * 0.46); R.line(x, 0, x, y - 4, C('#4a3a28')); R.rect(x - 10, y, 21, 1, C('#c8a040')); R.line(x - 10, y, x, y - 4, C('#8a6a28')); R.line(x + 10, y, x, y - 4, C('#8a6a28')); for (let k = 0; k < n; k++) { const cx1 = x - 9 + k * 9; R.rect(cx1, y - 3, 1, 3, C('#f0e6cc')); A.cands.push({ x: cx1, y: y - 4 }); } }
    // 떠다니는 책 (위치만, 움직임에서 그려요)
    A.books = [[0.36, 0.5, '#7a2a2a'], [0.62, 0.38, '#2a4a6a'], [0.44, 0.78, '#3a5a3a'], [0.9, 0.56, '#5a3a6a'], [0.12, 0.42, '#8a6a2a']].map(([fx, fy, c], i) => ({ x: Math.round(W * fx), y: Math.round(hz * fy), c, i }));
    A.stand = { top: '#7a2424', hi: '#9a3030', rim: '#3a1010', side: '#c8a040', side2: '#8a6a28', th: 3,
      pattern: (x, y, d) => (Math.abs(d - 0.5) < 0.05 || (d < 0.1) ? C('#c8a040') : null) };
    // 전경: 오른쪽 아래 높은 책 더미 + 촛불
    for (let k = 0; k < 7; k++) { const w = 18 - (k % 3) * 2, x = W - 22 + ((k * 3) % 5), y = H - k * 4, col = ['#5a1e1e', '#1e3a5a', '#2e4a2e', '#6a4a1e', '#4a2a5a'][k % 5]; F.rect(x, y - 4, w, 4, C(col)); F.rect(x, y - 4, w, 1, C('#e8dcc0')); F.set(x + 1, y - 3, C('#c8a050')); }
    F.rect(W - 14, H - 34, 3, 6, C('#f0e6cc')); F.rect(W - 16, H - 29, 7, 1, C('#c8a040'));
    A.lamps.push({ x: W - 13, y: H - 36, col: '#ffd27a', r: 7 });
    return { dark: '#080404' };
  },
  // ===== ★★ 별똥별 정원: 은하수 아래 언덕 위 비밀 정원 — 빛나는 수정과 꽃, 별을 비추는 연못, 덩굴 감긴 돌 아치, 별똥별 구덩이 =====
  starfall(R, F, W, H, L, rng, A) {
    const hz = L.hz;
    vgrad(R, 0, hz + 2, ['#07041a', '#0c0824', '#120c30', '#1a1240', '#26184e', '#341e5c', '#48286a', '#5e3478']);
    // 은하수 (비스듬한 띠) + 촘촘한 별
    for (let y = 0; y < hz; y++) for (let x = 0; x < W; x++) { const d = Math.abs((y - hz * 0.15) - (x - W * 0.2) * 0.55) / (hz * 0.22); if (d < 1) { const n = vnoise2(x / 6, y / 5, 801); if (dither(x, y, (1 - d) * (0.25 + n * 0.5))) R.blend(x, y, C(n > 0.6 ? '#c8a8f0' : '#8a7ad8'), 0.35); } }
    for (let i = 0; i < 160; i++) { const x = Math.floor(rng() * W), y = Math.floor(rng() * hz * 0.95); R.set(x, y, C(['#5a5a9a', '#9a9ae0', '#ffffff', '#ffe8a8', '#a8e8ff'][i % 5])); }
    A.twk = []; for (let i = 0; i < 12; i++) { const x = Math.round(rng() * W), y = Math.round(rng() * hz * 0.7); A.twk.push({ x, y }); R.set(x, y, C('#ffffff')); }
    // 먼 언덕과 둥근 나무 실루엣 (가장자리가 보랏빛으로 빛나요)
    ridge(R, hz - 2, hz * 0.16, 22, 803, '#1e1840', '#18143a', '#5a3a8a');
    for (const [fx, r] of [[0.08, 9], [0.18, 6], [0.9, 10], [0.78, 7]]) { const x = Math.round(W * fx), y = hz - 6 - r; R.rect(x, y + r, 2, 8, C('#120e2a')); blob(R, [{ x, y, r }, { x: x + r * 0.6, y: y + 2, r: r * 0.7 }], ['#3a2e6a', '#241c4a', '#1a1438', '#120e2a']); }
    hazeBand(R, hz - 12, hz + 2, '#6a4a9a', 0.45);
    // 덩굴 감긴 돌 아치 (가운데 뒤)
    const ax = Math.round(W * 0.48), ab = hz + 4, aw = 15, ah = 34;
    for (let y = 0; y < ah; y++) for (const sd of [-1, 1]) for (let k = 0; k < 4; k++) R.set(ax + sd * (aw - k), ab - y, C(k === 0 ? '#8a86a8' : k === 3 ? '#3a3654' : '#5e5a7a'));
    for (let a = 0; a <= 40; a++) { const an = Math.PI + a / 40 * Math.PI; for (let k = 0; k < 4; k++) R.set(Math.round(ax + Math.cos(an) * (aw - k)), Math.round(ab - ah + Math.sin(an) * (aw - k) * 0.8), C(k === 0 ? '#8a86a8' : k === 3 ? '#3a3654' : '#5e5a7a')); }
    A.vines = [];
    for (let k = 0; k < 26; k++) { const u = k / 25, an = Math.PI + u * Math.PI, x = Math.round(ax + Math.cos(an) * (aw + 1)), y = Math.round(ab - ah + Math.sin(an) * (aw + 1) * 0.8); R.set(x, y, C('#2a6a4a')); if (k % 3 === 0) A.vines.push({ x, y, c: ['#7af0d0', '#ff9ad8', '#ffe88a'][k % 3] }); }
    for (let y = 0; y < ah; y += 2) for (const sd of [-1, 1]) R.set(ax + sd * (aw + 1) + (y % 4 ? 0 : sd), ab - y, C('#2a6a4a'));
    for (let y = ab - ah + 6; y < ab; y++) for (let x = ax - aw + 4; x <= ax + aw - 4; x++) if (dither(x, y, 0.3)) R.blend(x, y, C('#b8a8ff'), 0.25);   // 아치 안쪽 빛
    // 땅: 짙은 청록 풀밭
    for (let y = hz + 2; y < H; y++) { const t = (y - hz) / (H - hz); for (let x = 0; x < W; x++) { if (y <= ab && Math.abs(x - ax) <= aw && R.get(x, y)[0] > 50) continue; const n = vnoise2(x / (8 + t * 10), y / (2 + t * 5), 805); let c = n > 0.72 ? '#22464c' : n < 0.2 ? (dither(x, y, 0.5) ? '#122830' : '#163038') : t < 0.4 ? '#163038' : '#1a3a40'; if (dither(x, y, 0.15) && n > 0.5) c = '#2e5a5a'; if (vnoise2(x / 2, y / 1.5, 807) > 0.85) c = '#2a5248'; R.set(x, y, C(c)); } }
    hazeBand(R, hz + 2, hz + 14, '#5a3a8a', 0.4);
    // 별을 비추는 연못 (왼쪽)
    const px = Math.round(W * 0.24), py = Math.round(hz + (H - hz) * 0.3), pw = 26, ph = 7;
    for (let y = -ph; y <= ph; y++) for (let x = -pw; x <= pw; x++) { const d = (x / pw) ** 2 + (y / ph) ** 2; if (d <= 1) R.set(px + x, py + y, C(d > 0.85 ? '#3a6a7a' : y < 0 ? '#1a1448' : '#140e3a')); }
    A.pond = []; for (let i = 0; i < 14; i++) { const x = px + Math.round((rng() - 0.5) * pw * 1.6), y = py + Math.round((rng() - 0.5) * ph * 1.4); if (((x - px) / pw) ** 2 + ((y - py) / ph) ** 2 < 0.7) { R.set(x, y, C('#c8c0ff')); A.pond.push({ x, y }); } }
    // 별똥별 구덩이 (오른쪽): 빛나는 돌
    const kx = Math.round(W * 0.86), ky = Math.round(hz + (H - hz) * 0.46);
    for (let y = -6; y <= 6; y++) for (let x = -16; x <= 16; x++) { const d = (x / 16) ** 2 + (y / 6) ** 2; if (d <= 1) R.set(kx + x, ky + y, C(d > 0.7 ? (y < 0 ? '#3a5a5a' : '#2a4448') : d > 0.4 ? '#0e1a22' : '#1a1a3a')); }
    blob(R, [{ x: kx, y: ky - 1, r: 4 }], ['#fff8d8', '#ffe08a', '#e8a040', '#8a5a2a']); A.meteor = { x: kx, y: ky - 1 };
    // 빛나는 수정 기둥들
    A.crys = [];
    const crystal = (x, b, h, col) => { const [c1, c2, c3] = col; for (let y = 0; y < h; y++) { const w = Math.max(1, Math.round((1 - y / h) * 3 + (y < 2 ? 0 : 0))); for (let i = -w; i <= w; i++) R.set(x + i, b - y, C(i < 0 ? c1 : i === 0 ? c2 : c3)); } R.set(x, b - h, C('#ffffff')); A.crys.push({ x, y: b - Math.round(h * 0.6), col: c2 }); };
    crystal(Math.round(W * 0.04), hz + 30, 18, ['#c8f8ff', '#7ae0f0', '#3a8ab0']); crystal(Math.round(W * 0.1), hz + 34, 11, ['#ffd0f0', '#ff8ad0', '#a84a8a']);
    crystal(Math.round(W * 0.66), hz + 14, 13, ['#f0e8ff', '#b8a0ff', '#6a50c8']); crystal(Math.round(W * 0.96), hz + 60, 16, ['#fff4c8', '#ffd870', '#b88a30']);
    // 빛나는 꽃 (점점이)
    A.flowers = [];
    for (let i = 0; i < 110; i++) { const t = Math.pow(rng(), 0.6), y = Math.round(hz + 5 + t * (H - hz - 7)), x = Math.round(rng() * W), col = ['#7af0d0', '#ff9ad8', '#ffe88a', '#a8b8ff'][i % 4]; R.set(x, y, C('#2a6a4a')); R.set(x, y - 1, C(col)); if (t > 0.5) { R.set(x - 1, y - 1, C(col)); R.set(x + 1, y - 1, C(col)); R.set(x, y - 2, C('#ffffff')); } if (i % 4 === 0) A.flowers.push({ x, y: y - 1, col }); }
    A.stand = { top: '#1e4048', hi: '#2e5a5e', rim: '#0e1e26', side: '#4a3a7a', side2: '#2a2050', th: 4,
      pattern: (x, y, d) => ((x * 7 + y * 13) % 17 === 0 && d < 0.8 ? C(['#7af0d0', '#ff9ad8', '#ffe88a'][(x + y + 30) % 3]) : null),
      after: (R2, cx, cy, rx, ry) => { for (const sd of [-1, 1]) { const x = cx + sd * (rx + 1), b = cy + 2; for (let y = 0; y < 6; y++) R2.set(x, b - y, C(y > 4 ? '#ffffff' : sd < 0 ? '#7ae0f0' : '#ff8ad0')); } } };
    // 전경: 큰 종 모양 빛꽃 (오른쪽 아래) + 수정 다발 (왼쪽 아래 가장자리)
    for (const [fx, fy, s, col] of [[W - 10, H - 14, 1, ['#ff9ad8', '#c85aa0', '#ffd8f0']], [W - 24, H - 6, 0.8, ['#7af0d0', '#3aa890', '#d8fff4']]]) {
      for (let k = 0; k < 16 * s; k++) F.set(fx + Math.round(Math.sin(k / 5) * 2), Math.round(fy + k), C('#2a5a3a'));
      for (let y = 0; y < 7 * s; y++) { const w = Math.round((2 + y * 0.6) * s); for (let i = -w; i <= w; i++) F.set(fx + i, Math.round(fy - 7 * s + y), C(i < -w + 2 ? col[2] : i > w - 2 ? col[1] : col[0])); }
      F.set(fx, Math.round(fy + 1), C('#ffffff'));
    }
    for (let i = 0; i < 4; i++) { const x = 2 + i * 3, b = H - 1, h = 10 + i * 4; for (let y = 0; y < h; y++) { F.set(x, b - y, C(i % 2 ? '#7ae0f0' : '#b8a0ff')); if (y < h - 2) F.set(x + 1, b - y, C(i % 2 ? '#3a8ab0' : '#6a50c8')); } }
    return { dark: '#04020e' };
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
  const glow = (x, y, col, r, a) => { cx.save(); cx.globalAlpha = Math.max(0, a); cx.globalCompositeOperation = 'lighter'; cx.drawImage(glowSprite(col, r), Math.round(x - r), Math.round(y - r)); cx.restore(); };
  const line = (x0, y0, x1, y1, col) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let i = 0; i <= n; i++) R(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, 1, 1, col); };
  const smoke = (col) => (A.chim || []).forEach((c, i) => {
    for (let k = 0; k < 4; k++) { const ph = ((t / 3000) + k / 4 + i * 0.27) % 1; cx.globalAlpha = (1 - ph) * 0.5; R(c.x - 1 + ph * 8 + Math.sin(ph * 5 + i) * 2, c.y - ph * 18, 2 + ph * 4, 2 + ph * 2, col); }
    cx.globalAlpha = 1;
    if (c.spark) for (let k = 0; k < 6; k++) { const ph = ((t / 1300) + k / 6 + i * 0.4) % 1; R(c.x + Math.sin(ph * 9 + k) * 4, c.y - ph * 30, 1, 1, k % 2 ? '#ffd06a' : '#ff8a3a'); }
  });
  const lamps = () => (A.lamps || []).forEach((l, i) => {
    let f = 0.42 + Math.sin(t / 230 + i * 2) * 0.06 + Math.sin(t / 71 + i) * 0.04;
    if (l.buzz && Math.sin(t / 37 + i * 5) > 0.94) f = 0.06;   // 낡은 전구가 가끔 깜빡
    glow(l.x, l.y, l.col || '#ffb347', l.r || 9, f);
    if (!l.buzz) R(l.x - 1, l.y - 1, 2, 2, '#fff0b0');
  });
  const wins = () => (A.wins || []).forEach((w, i) => { if (Math.sin(t / 900 + i * 1.3) > 0.2) glow(w.x, w.y, w.col || '#ffb347', 4, 0.25); });
  const fogBands = (col, a, y0 = 0.75) => { for (let k = 0; k < 2; k++) { const y = Math.round(hz * (y0 + k * 0.45)), off = (t * 0.006 * (k ? -1 : 1)) % 40; cx.globalAlpha = a; for (let x = -40; x < W + 40; x += 40) R(x + off, y, 30, 4 + k * 3, col); cx.globalAlpha = 1; } };
  const snowfall = (n, wind) => { for (let i = 0; i < n; i++) { const sp = 0.012 + (i % 5) * 0.004, x = ((i * 53.7 + t * sp * wind) % (W + 10) + W + 10) % (W + 10) - 5, y = ((i * 37.3 + t * sp * 2) % (H + 10)) - 5; R(x, y, i % 4 ? 1 : 2, i % 4 ? 1 : 2, i % 3 ? '#ffffff' : '#c8d8f0'); } };

  if (art === 'mine') {
    smoke('#4e4658');
    glow(A.mineGlow.x, A.mineGlow.y, '#ff8a3a', 13, 0.22 + Math.sin(t / 500) * 0.06 + (Math.sin(t / 97) > 0.85 ? 0.05 : 0));
    lamps(); wins();
    for (let i = 0; i < 18; i++) { const ph = ((t / 9000) + i / 18) % 1, x = ((i * 37 + Math.sin(ph * 9 + i) * 12) % W + W) % W, y = ph * H; cx.globalAlpha = 0.5; R(x, y, 1, 1, i % 4 ? '#8a8090' : '#d9a060'); cx.globalAlpha = 1; }
  }
  if (art === 'dawn') {
    const m = A.mill, a0 = t / 1700;
    for (let k = 0; k < 4; k++) {
      const an = a0 + k * Math.PI / 2, ux = Math.cos(an), uy = Math.sin(an), px = -uy, py = ux;
      for (let s = 2; s <= m.r; s++) { const x = m.x + ux * s, y = m.y + uy * s; R(x, y, 1, 1, '#2a1e18'); if (s > 4) for (let q = 1; q <= 3; q++) if ((s + q) % 3) R(x + px * q, y + py * q, 1, 1, q === 3 ? '#9a8a74' : '#d6c6a8'); }
    }
    R(m.x - 1, m.y - 1, 2, 2, '#1a120e');
    fogBands(A.mist, 0.1, 1.05);
    smoke('#8a7a86'); wins();
    for (let i = 0; i < 3; i++) { const x = ((t * 0.012 + i * 70) % (W + 40)) - 20, y = hz * (0.3 + i * 0.12) + Math.sin(t / 600 + i) * 3, f = Math.floor(t / 180 + i) % 2; R(x - 2, y - f, 2, 1, '#2a2438'); R(x, y, 1, 1, '#2a2438'); R(x + 1, y - f, 2, 1, '#2a2438'); }
    A.dew.forEach((d, i) => { if ((Math.floor(t / 300) + i * 7) % 11 === 0) { cx.globalAlpha = 0.7; R(d.x, d.y, 2, 1, '#d8f0dc'); cx.globalAlpha = 1; } });   // 이슬: 십자 반짝이는 이로치 표시라서 배경은 작은 물방울 빛만
  }
  if (art === 'shaft') {
    lamps();
    (A.crys || []).forEach((c, i) => glow(c.x, c.y, c.col, 10, 0.22 + Math.sin(t / 700 + i * 1.7) * 0.1));
    for (let i = 0; i < 5; i++) { const x = Math.round(W * (0.15 + i * 0.17)), ph = ((t / 1600) + i * 0.37) % 1, y0 = 2 + (i * 7) % 12; if (ph < 0.8) R(x, y0 + ph / 0.8 * (hz + 10 + i * 6), 1, 2, '#6a8aa8'); else { const k = (ph - 0.8) / 0.2; R(x - 2 * k - 1, hz + 10 + i * 6 + 2, 1, 1, '#6a8aa8'); R(x + 2 * k + 1, hz + 10 + i * 6 + 2, 1, 1, '#6a8aa8'); } }
    for (let i = 0; i < 12; i++) { const ph = ((t / 11000) + i / 12) % 1, x = ((i * 41 + Math.sin(ph * 7 + i) * 10) % W + W) % W, y = ph * H; cx.globalAlpha = 0.4; R(x, y, 1, 1, '#9a92a8'); cx.globalAlpha = 1; }
  }
  if (art === 'harbor') {
    const lt = A.light, an = t / 1400;
    if (Math.cos(an) < 0.2) { cx.save(); cx.globalAlpha = 0.08 + Math.max(0, -Math.cos(an)) * 0.1; cx.fillStyle = '#fff6c8'; cx.beginPath(); cx.moveTo(lt.x, lt.y); const reach = W * 1.2, spread = 0.09; cx.lineTo(lt.x + Math.cos(Math.PI + Math.sin(an) * 0.6 - spread) * reach, lt.y + Math.sin(Math.PI + Math.sin(an) * 0.6 - spread) * reach * 0.25); cx.lineTo(lt.x + Math.cos(Math.PI + Math.sin(an) * 0.6 + spread) * reach, lt.y + Math.sin(Math.PI + Math.sin(an) * 0.6 + spread) * reach * 0.25); cx.closePath(); cx.fill(); cx.restore(); }
    glow(lt.x, lt.y, '#fff0a0', 8, 0.5 + Math.max(0, -Math.cos(an)) * 0.3);
    for (let k = 0; k < 10; k++) { const y = Math.round(hz * 0.6) + 2 + (k * 3) % Math.max(2, Math.round(hz * 0.38)), x = ((k * 29 + t * 0.01 * (k % 2 ? 1 : -1)) % W + W) % W; if ((k + Math.floor(t / 300)) % 3) R(x, y, 2 + k % 3, 1, '#5a7aa4'); }
    lamps(); wins(); smoke('#3a4250');
    fogBands(A.fogBands, 0.16, 0.5); fogBands(A.fogBands, 0.12, 1.1);
    snowfall(10, 0.4);
  }
  if (art === 'darkwood') {
    fogBands(A.fog, 0.14, 0.85);
    (A.mush || []).forEach((m, i) => glow(m.x, m.y, m.c, 5, 0.22 + Math.sin(t / 700 + i) * 0.12));
    wins();
    for (let i = 0; i < 8; i++) { const x = ((i * 41 + Math.sin(t / 1400 + i) * 22) % W + W) % W, y = hz * 0.6 + (i * 29) % (H * 0.6) + Math.sin(t / 900 + i * 2) * 6, on = Math.sin(t / 340 + i * 1.7); if (on > 0.2) { R(x, y, 1, 1, '#c8e86a'); glow(x, y, '#a8d84a', 3, 0.35); } }
    (A.ravens || []).forEach((r, i) => { const flap = (Math.floor(t / 140) + i * 9) % 40 < 4; if (flap) { R(r.x - 3, r.y - 4, 2, 1, '#050506'); R(r.x + 2, r.y - 4, 2, 1, '#050506'); } });
    for (let i = 0; i < 5; i++) { const ph = ((t / 6000) + i / 5) % 1, x = (i * 53 + Math.sin(ph * 8) * 12) % W, y = ph * H; R(x, y, 2, 1, i % 2 ? '#5a3a20' : '#3a2a1a'); }
  }
  if (art === 'forge') {
    smoke('#3a2a2a');
    glow(A.furnace.x, A.furnace.y, '#ff8a3a', 16, 0.3 + Math.sin(t / 420) * 0.1);
    (A.lava || []).forEach((p, i) => { const ph = ((t / 900) + i * 0.13) % 1; R(p.x - p.w * 0.5 + ph * p.w, p.y, Math.max(1, Math.round(p.w * 0.4)), 1, '#fff6c0'); if (i % 3 === 0) glow(p.x, p.y, '#ff7a2a', 6 + Math.round(p.w), 0.18); });
    for (let i = 0; i < 20; i++) { const x = (i * 23 + Math.sin(t / 700 + i) * 8 + W) % W, y = H - ((t * 0.028 * (1 + (i % 4) * 0.3) + i * 37) % (H + 10)); R(x, y, 1, 1, i % 3 ? '#ffb347' : '#fff0a0'); }
    const cyc = t % 2200; if (cyc < 240) { const k = cyc / 240; for (let i = 0; i < 8; i++) R(A.anvil.x + (i - 3.5) * k * 5, A.anvil.y - Math.sin(k * Math.PI) * 10 - (i % 3) * 2, 1, 1, i % 2 ? '#ffe45c' : '#ffffff'); glow(A.anvil.x, A.anvil.y, '#ffb347', 8, 0.5 * (1 - k)); }
  }
  if (art === 'pass') {
    for (let x = 0; x < W; x++) { const y0 = hz * (0.1 + 0.08 * Math.sin(x / 23 + t / 2600) + 0.04 * Math.sin(x / 9 - t / 1700)), len = 10 + 6 * Math.sin(x / 17 + t / 2000); const a = 0.16 + 0.1 * Math.sin(x / 13 + t / 900); cx.globalAlpha = Math.max(0, a); R(x, y0, 1, Math.max(2, Math.round(len)), x % 4 ? '#5ae0a8' : '#8af0d0'); cx.globalAlpha = Math.max(0, a * 0.5); R(x, y0 + len, 1, 4, '#4a8ad0'); }
    cx.globalAlpha = 1;
    (A.torches || []).forEach((tc, i) => { glow(tc.x, tc.y - 1, '#ffb347', 7, 0.4 + Math.sin(t / 90 + i * 3) * 0.12); R(tc.x - (Math.floor(t / 110 + i) % 2), tc.y - 3, 1, 1, '#ffe08a'); });
    snowfall(40, 2.2);
    if (A.wind) for (let i = 0; i < 3; i++) { const ph = ((t / 2400) + i / 3) % 1, y = hz * (0.7 + i * 0.5); cx.globalAlpha = 0.35 * Math.sin(ph * Math.PI); R(ph * (W + 60) - 50, y, 26, 1, '#ffffff'); cx.globalAlpha = 1; }
  }
  if (art === 'ashtown') {
    fogBands(A.fog, 0.12, 0.95); smoke('#3a3444'); lamps(); wins();
    glow(A.clock.x, A.clock.y, '#e8dca0', 7, 0.18 + Math.sin(t / 900) * 0.05);
    (A.ravens || []).forEach((r, i) => { if ((Math.floor(t / 140) + i * 11) % 47 < 4) { R(r.x - 3, r.y - 4, 2, 1, '#050506'); R(r.x + 2, r.y - 4, 2, 1, '#050506'); } });
    const cyc = (t % 9000) / 9000;   // 달 앞을 지나는 박쥐 세 마리
    if (cyc < 0.35) { const k = cyc / 0.35; for (let b = 0; b < 3; b++) { const x = -10 + k * (W + 20) + b * 9, y = A.moon.y - 6 + Math.sin(k * 12 + b) * 4 + b * 3, f = Math.floor(t / 90 + b) % 2; R(x - 2, y - f, 2, 1, '#0a0810'); R(x, y, 1, 1, '#0a0810'); R(x + 1, y - f, 2, 1, '#0a0810'); } }
    (A.pumps || []).forEach((p, i) => glow(p.x, p.y, '#ff9a3a', 7, 0.28 + Math.sin(t / 120 + i * 3) * 0.08 + (Math.sin(t / 37 + i) > 0.9 ? 0.1 : 0)));
    for (let i = 0; i < 14; i++) { const ph = ((t / 10000) + i / 14) % 1, x = ((i * 43 + Math.sin(ph * 8 + i) * 10) % W + W) % W, y = ph * H; cx.globalAlpha = 0.45; R(x, y, 1, 1, i % 3 ? '#8a8494' : '#c8c2d4'); cx.globalAlpha = 1; }
  }
  if (art === 'dungeon') {
    (A.torches || []).forEach((tc, i) => {
      const s = tc.s, fl = Math.sin(t / 70 + i * 2.3) + Math.sin(t / 37 + i);
      glow(tc.x, tc.y - s, '#ff9a3a', 6 + s * 3, 0.32 + fl * 0.04);
      const h = s * 3 + Math.round(fl);
      for (let k = 0; k < h; k++) { const w = Math.max(1, Math.round((s + 1) * (1 - k / h))); R(tc.x - Math.floor(w / 2) + (k > h / 2 ? Math.round(Math.sin(t / 60 + i + k)) : 0), tc.y - k, w, 1, k < h * 0.35 ? '#fff0a0' : k < h * 0.7 ? '#ffb347' : '#e8602a'); }
    });
    glow(A.puddle.x, A.puddle.y, '#ff9a3a', 8, 0.1 + Math.sin(t / 80) * 0.03);
    const ec = t % 11000;   // 쇠창살 너머 빨간 눈 (가끔 깜빡)
    if (ec > 6000 && ec < 9500 && !(ec > 7600 && ec < 7700)) { const e = A.eyes; R(e.x - 4, e.y, 2, 1, '#ff3a3a'); R(e.x + 3, e.y, 2, 1, '#ff3a3a'); glow(e.x, e.y, '#ff3a3a', 5, 0.25); }
    for (let i = 0; i < 4; i++) { const x = Math.round(W * (0.22 + i * 0.19)), ph = ((t / 1900) + i * 0.31) % 1, y0 = 4 + (i * 9) % 20, yEnd = hz + 20 + i * 10; if (ph < 0.8) R(x, y0 + ph / 0.8 * (yEnd - y0), 1, 2, '#6a7a98'); else { const k = (ph - 0.8) / 0.2; R(x - 2 * k - 1, yEnd + 2, 1, 1, '#6a7a98'); R(x + 2 * k + 1, yEnd + 2, 1, 1, '#6a7a98'); } }
    for (let i = 0; i < 16; i++) { const ph = ((t / 12000) + i / 16) % 1, x = ((i * 37 + Math.sin(ph * 6 + i) * 8) % W + W) % W, y = H - ph * H; cx.globalAlpha = 0.35; R(x, y, 1, 1, '#a89a88'); cx.globalAlpha = 1; }
    const ch = A.chain; for (let k = 0; k < ch.n; k++) { const sw = Math.sin(t / 900) * k * 0.25; R(ch.x + sw, ch.y + k * 3, 2, 2, k % 2 ? '#5a5664' : '#7a7686'); }
    const rc = t % 13000;   // 가끔 쥐가 지나가요
    if (rc < 1800) { const k = rc / 1800, x = W + 6 - k * (W + 12), y = hz + 64, f = Math.floor(t / 80) % 2; R(x, y - 2, 5, 2, '#4a4450'); R(x - 1, y - 2, 1, 1, '#4a4450'); R(x - 2, y - 1 + f, 1, 1, '#2a2630'); R(x + 5, y - 1, 3, 1, '#8a7a7a'); R(x, y, 1, 1, '#2a2630'); R(x + 3, y - f, 1, 1, '#2a2630'); }
  }
  if (art === 'ruins') {
    const r = A.rune, pulse = 0.25 + Math.sin(t / 600) * 0.12;
    glow(r.x, r.y, '#7a5ae0', 16, pulse);
    for (let k = 0; k < 6; k++) { const an = t / 1200 + k / 6 * Math.PI * 2; R(r.x + Math.cos(an) * r.r, r.y + Math.sin(an) * r.r * 0.35, 1, 1, k % 2 ? '#c8b8ff' : '#6af0ff'); }
    wins();
    for (let i = 0; i < 40; i++) { const sp = 0.16 + (i % 4) * 0.03, x = ((i * 47.3 - t * sp * 0.35) % (W + 20) + W + 20) % (W + 20) - 10, y = ((i * 29.7 + t * sp) % (H + 20)) - 10; cx.globalAlpha = 0.35; R(x, y, 1, 3, '#8a8ab8'); R(x - 1, y + 3, 1, 1, '#8a8ab8'); cx.globalAlpha = 1; }
    const cyc = t % 5200;
    if (A.storm && (cyc < 90 || (cyc > 170 && cyc < 230))) {
      cx.globalAlpha = 0.28; R(0, 0, W, H, '#e8e8ff'); cx.globalAlpha = 1;
      const seed = Math.floor(t / 5200); let x = A.boltTo.x + (hash1(seed) - 0.5) * 30, y = 0;
      while (y < A.boltTo.y) { const nx = x + (hash1(seed * 7 + y) - 0.5) * 10, ny = y + 6; line(x, y, nx, ny, '#ffffff'); line(x + 1, y, nx + 1, ny, '#c8c8ff'); x = nx * 0.85 + A.boltTo.x * 0.15; y = ny; }
    }
  }
  if (art === 'lake') {
    glow(A.sun.x, A.sun.y, '#fff0c0', 20, 0.26 + Math.sin(t / 1400) * 0.05);
    (A.glit || []).forEach((g, i) => { const k = Math.floor(t / 220 + i * 3.7); if (k % 3) return; const x = A.sun.x + (hash1(k * 13 + i) - 0.5) * 2 * g.hw; R(x, g.y, 1 + (hash1(k + i) > 0.6 ? 2 : 1), 1, '#ffffff'); });
    fogBands(A.mist, 0.1, 1.07); fogBands(A.mist, 0.07, 1.4);
    lamps();
    const b = A.bob, by = b.y + Math.sin(t / 520) * 0.8;
    line(b.rx, b.ry, b.x, by - 2, '#c8b4b0'); R(b.x, by - 2, 1, 2, '#ff5a4a'); R(b.x, by, 1, 1, '#ffffff');
    const rp = (t % 2600) / 2600; cx.globalAlpha = 0.55 * (1 - rp); R(b.x - 1 - rp * 6, by + 1, 2, 1, '#f0d8c8'); R(b.x + rp * 6, by + 1, 2, 1, '#f0d8c8'); cx.globalAlpha = 1;
    (A.lily || []).forEach((l, i) => glow(l.x, l.y, '#ffb0d0', 3, 0.15 + Math.sin(t / 800 + i) * 0.08));
    const fc = t % 6500, fi = Math.floor(t / 6500);   // 물고기가 가끔 튀어 올라요
    if (fc < 1100) { const f = A.fish[fi % A.fish.length], k = fc / 900; if (k <= 1) { const x = f.x + k * 12, y = f.y - Math.sin(k * Math.PI) * 10; R(x, y, 3, 1, '#d8dcec'); R(x + (k < 0.5 ? -1 : 3), y + (k < 0.5 ? 1 : -1), 1, 1, '#d8dcec'); } const ks = [Math.min(1, fc / 500), Math.max(0, (fc - 900) / 200)]; ks.forEach((kk, j) => { if (kk <= 0 || kk >= 1) return; const sx0 = f.x + j * 12; cx.globalAlpha = 0.7 * (1 - kk); R(sx0 - 2 - kk * 5, f.y + 1, 2, 1, '#f0e0d8'); R(sx0 + 1 + kk * 5, f.y + 1, 2, 1, '#f0e0d8'); cx.globalAlpha = 1; }); }
    const bc = (t % 16000) / 16000;   // 새벽 하늘을 건너는 철새
    if (bc < 0.45) { const k = bc / 0.45; for (let q = 0; q < 5; q++) { const off = q === 0 ? 0 : Math.ceil(q / 2) * 4, side = q % 2 ? -1 : 1, x = W + 10 - k * (W + 40) + off, y = hz * 0.34 + (q === 0 ? 0 : side * Math.ceil(q / 2) * 3) - k * 8, f = Math.floor(t / 160 + q) % 2; R(x - 2, y - f, 2, 1, '#2a2440'); R(x, y, 1, 1, '#2a2440'); R(x + 1, y - f, 2, 1, '#2a2440'); } }
    for (let i = 0; i < 3; i++) { const ph = ((t / 5200) + i / 3) % 1, x = W - 34 + Math.sin(t / 300 + i * 2) * 10 + i * 9, y = H - 40 - i * 9 + Math.cos(t / 210 + i) * 4; if (ph < 0.8) { R(x, y, 3, 1, '#3a7aa8'); R(x + 1, y - 1, 1, 1, '#a8e0ff'); R(x + 1, y + 1, 1, 1, '#a8e0ff'); } }
  }
  if (art === 'nesttree') {
    lamps(); wins();
    A.beams.forEach(([x0, w], i) => { cx.globalAlpha = 0.05 + Math.sin(t / 1600 + i * 2) * 0.03; for (let y = 0; y < H; y += 2) R(W * x0 + y * 0.45 - w * 0.4, y, w * 0.8, 2, '#fffbe0'); });
    cx.globalAlpha = 1;
    for (let i = 0; i < 12; i++) { const sp = 0.012 + (i % 4) * 0.004, ph = ((t * sp * 0.08) + i * 0.37) % 1, x = ((i * 47 + Math.sin(t / 900 + i) * 14) % W + W) % W, y = ph * (H + 10) - 5, f = Math.floor(t / 260 + i) % 2; R(x, y, f ? 2 : 1, f ? 1 : 2, ['#6a9a48', '#a8c860', '#c8902e', '#88b050'][i % 4]); }
    const n = A.nest, chirp = (Math.floor(t / 350) % 9) < 2;   // 둥지에서 새끼 새가 고개를 내밀어요
    if ((t % 9000) > 3000) { R(n.x - 1, n.y - 2, 3, 3, '#e8d8b8'); R(n.x + 1, n.y - 2, 1, 1, '#1a1a1a'); R(n.x + 2, n.y - (chirp ? 2 : 1), 2, 1, '#f0a030'); if (chirp) R(n.x + 2, n.y, 2, 1, '#f0a030'); }
    for (let b = 0; b < 2; b++) { const ph = ((t / (7000 + b * 2300)) + b * 0.5) % 1, x = -10 + ph * (W + 20), y = hz * (0.3 + b * 0.2) + Math.sin(ph * 12 + b) * 6, f = Math.floor(t / 120 + b) % 2; R(x - 2, y - f, 2, 1, '#4a3a5a'); R(x, y, 1, 1, '#4a3a5a'); R(x + 1, y - f, 2, 1, '#4a3a5a'); }
    for (let i = 0; i < 10; i++) { const x = ((i * 29 + t * 0.004 * (i % 2 ? 1 : -1)) % W + W) % W, y = hz * 0.5 + (i * 17) % (H * 0.5); if ((Math.floor(t / 400) + i) % 4 === 0) R(x, y, 1, 1, '#fffbe0'); }
  }
  if (art === 'sawmill') {
    smoke('#5a605c'); lamps();
    const wh = A.wheel, an0 = t / 1500;   // 물레방아가 돌아요
    for (let k = 0; k < 8; k++) { const an = an0 + k * Math.PI / 4, c = Math.cos(an), s = Math.sin(an); line(wh.x + c * 2, wh.y + s * 2, wh.x + c * (wh.r - 1), wh.y + s * (wh.r - 1), '#4a3426'); R(wh.x + c * wh.r - 1, wh.y + s * wh.r - 1, 3, 3, '#6a4a30'); }
    for (let i = 0; i < 8; i++) { const ph = ((t / 700) + i / 8) % 1; R(A.flume.x0 - ph * 3 + (i % 2), A.flume.y0 + ph * (wh.r * 2 + 4), 1, 2, i % 2 ? '#9ab8c8' : '#d8e8f0'); }
    for (let i = 0; i < 70; i++) { const sp = 0.2 + (i % 5) * 0.03, x = ((i * 41.7 - t * sp * 0.25) % (W + 20) + W + 20) % (W + 20) - 10, y = ((i * 23.3 + t * sp) % (H + 20)) - 10; cx.globalAlpha = 0.32; R(x, y, 1, 3, '#a8b8bc'); cx.globalAlpha = 1; }
    (A.puddles || []).forEach((p, i) => { const ph = ((t / 900) + i * 0.29) % 1, x = p.x + Math.sin(i * 7 + Math.floor(t / 900)) * p.w * 0.5; cx.globalAlpha = 0.6 * (1 - ph); R(x - 1 - ph * 4, p.y, 2, 1, '#a8b8bc'); R(x + ph * 4, p.y, 2, 1, '#a8b8bc'); cx.globalAlpha = 1; });
    const ch = A.chain; for (let k = 0; k < ch.n; k++) { const sw = Math.sin(t / 1100) * k * 0.3; R(ch.x + sw, ch.y + k * 3, 2, 2, ch.col[k % 2]); }
  }
  if (art === 'desert') {
    glow(A.sun.x, A.sun.y - 6, '#ffd080', 26, 0.16 + Math.sin(t / 1800) * 0.04);
    for (let k = 0; k < 6; k++) { const y = hz - 4 + k * 2, ph = Math.sin(t / 260 + k * 1.3); cx.globalAlpha = 0.16; R(0, y + (ph > 0 ? 1 : 0), W, 1, '#ffc88a'); cx.globalAlpha = 1; }   // 아지랑이
    const ck = (t / 60000) % 1; (A.caravan || []).forEach((x0, i) => { const x = x0 + ck * 40 - 20, y = hz - 9 - Math.round(Math.sin((x / W) * 3.2) * 2), b = Math.floor(t / 400 + i) % 2; R(x, y - 3, 4, 2, '#3a1e30'); R(x + 3, y - 5, 1, 3, '#3a1e30'); R(x + 3, y - 5, 2, 1, '#3a1e30'); R(x, y - 1, 1, 2 - b, '#3a1e30'); R(x + 3, y - 1, 1, 1 + b, '#3a1e30'); });
    for (let b = 0; b < 2; b++) { const an = t / (2600 + b * 900) + b * 3, x = W * 0.36 + Math.cos(an) * (24 + b * 10), y = hz * 0.32 + Math.sin(an) * 7, f = Math.floor(t / 300 + b) % 2; R(x - 3, y - f, 3, 1, '#2a1424'); R(x, y, 1, 1, '#2a1424'); R(x + 1, y - f, 3, 1, '#2a1424'); }
    for (let i = 0; i < 30; i++) { const sp = 0.05 + (i % 5) * 0.012, x = ((i * 43.1 + t * sp) % (W + 20)) - 10, y = hz + 4 + ((i * 29) % (H - hz)) + Math.sin(t / 300 + i) * 3; cx.globalAlpha = 0.4; R(x, y, i % 3 ? 1 : 2, 1, '#f8d090'); cx.globalAlpha = 1; }
  }
  if (art === 'plateau') {
    const cyc = t % 4600, seed = Math.floor(t / 4600), k = seed % 3;   // 3번에 한 번은 먼 메사, 나머지는 선돌 피뢰침에 벼락
    const to = k === 0 ? A.boltTo : A.rods[k - 1];
    if (cyc < 110 || (cyc > 180 && cyc < 250)) {
      cx.globalAlpha = 0.22; R(0, 0, W, H, '#eef0ff'); cx.globalAlpha = 1;
      let x = to.x + (hash1(seed) - 0.5) * 40, y = 0;
      while (y < to.y) { const ny = Math.min(to.y, y + 5), nx = ny >= to.y ? to.x : x + (hash1(seed * 7 + y) - 0.5) * 12; line(x, y, nx, ny, '#ffffff'); line(x + 1, y, nx + 1, ny, '#a8c8ff'); x = nx * 0.8 + to.x * 0.2; y = ny; }
      glow(to.x, to.y, '#c8e8ff', 10, 0.6);
    } else if (cyc < 900) glow(to.x, to.y, '#7ae0f0', 6, 0.35 * (1 - cyc / 900));
    (A.rods || []).forEach((r, i) => { if ((Math.floor(t / 90) + i * 5) % 13 === 0) { R(r.x - 1 + (i % 2) * 2, r.y + 2, 1, 1, '#c8f0ff'); glow(r.x, r.y + 1, '#7ae0f0', 4, 0.3); } });
    (A.scars || []).forEach((s, i) => glow(s.x, s.y, '#5ac8e0', 5, 0.12 + Math.sin(t / 700 + i * 2) * 0.06));
    glow(A.runeF.x, A.runeF.y, '#5ac8e0', 8, 0.14 + Math.sin(t / 900) * 0.06);
    const fl = A.flag; for (let i = 0; i < 9; i++) { const wv = Math.sin(t / 140 - i * 0.7) * (i * 0.35); R(fl.x + i, fl.y + wv, 1, Math.max(1, 6 - Math.floor(i / 3)), i > 6 ? '#7a2a2a' : '#b83a34'); }
    for (let x = 0; x < W; x += 3) { const ph = ((t / 9000) + x * 0.002) % 1; cx.globalAlpha = 0.25; R((x + t * 0.004) % (W + 30) - 15, hz - 1 + Math.sin(x / 9 + t / 1400) * 2, 6, 2, '#f0f4fa'); cx.globalAlpha = 1; }
    for (let i = 0; i < 4; i++) { const ph = ((t / 1900) + i / 4) % 1, y = hz * (0.75 + i * 0.32) + 10; cx.globalAlpha = 0.4 * Math.sin(ph * Math.PI); R(ph * (W + 60) - 50, y, 22, 1, '#ffffff'); cx.globalAlpha = 1; }
  }
  if (art === 'theater') {
    // 핀 조명: 위에서 내려오는 빛줄기가 천천히 흔들려요
    (A.spots || []).forEach((sp, i) => { const sx0 = W * (i ? 0.38 : 0.62) + Math.sin(t / 2200 + i * 2) * 10; cx.save(); cx.globalAlpha = 0.09; cx.fillStyle = '#fff4d0'; cx.beginPath(); cx.moveTo(sx0 - 3, 14); cx.lineTo(sx0 + 3, 14); cx.lineTo(sp.x + 30 + Math.sin(t / 2200 + i * 2) * 6, sp.y); cx.lineTo(sp.x - 30 + Math.sin(t / 2200 + i * 2) * 6, sp.y); cx.closePath(); cx.fill(); cx.restore(); });
    for (let i = 0; i < 18; i++) { const ph = ((t / 9000) + i / 18) % 1, x = W * (i % 2 ? 0.38 : 0.62) + Math.sin(ph * 9 + i) * 14 + (ph * (i % 2 ? -1 : 1)) * 30, y = 16 + ph * (H * 0.7); cx.globalAlpha = 0.5; R(x, y, 1, 1, '#fff4d0'); cx.globalAlpha = 1; }
    (A.puppets || []).forEach((p, i) => {
      const sw = Math.sin(t / 900 + i * 2.1) * 3, x = p.x + sw, y = p.y + Math.sin(t / 650 + i) * 1.5, kick = Math.sin(t / 300 + i * 3);
      for (const [ox, oy] of [[-3, 0], [3, 0], [0, -5]]) line(x + ox, y + oy, p.x + ox * 0.5, 0, '#b8b0a0');
      R(x - 2, y - 6, 5, 5, p.c); R(x - 1, y - 4, 1, 1, '#1a1010'); R(x + 1, y - 4, 1, 1, '#1a1010'); R(x - 2, y - 7, 5, 1, p.h);
      R(x - 2, y - 1, 5, 6, p.h); R(x - 4, y, 2, 1, p.c); R(x + 3, y + (kick > 0 ? -1 : 1), 2, 1, p.c);
      R(x - 2, y + 5, 1, 3 + (kick > 0 ? 1 : 0), p.c); R(x + 2, y + 5, 1, 3 + (kick > 0 ? 0 : 1), p.c);
    });
    (A.foot || []).forEach((f, i) => glow(f.x, f.y, '#ffd890', 7, 0.3 + Math.sin(t / 120 + i * 2) * 0.05));
    const rc = t % 14000;   // 가끔 꽃잎(장미)이 날아와요
    if (rc < 3000) { const k = rc / 3000; for (let i = 0; i < 6; i++) { const x = W * 0.2 + i * 22 + Math.sin(k * 8 + i) * 8, y = -5 + k * (H * 0.8) + i * 6; R(x, y, 2, 1, i % 2 ? '#e83a4a' : '#ff8a9a'); } }
  }
  if (art === 'library') {
    lamps();
    (A.cands || []).forEach((c, i) => { const f = Math.sin(t / 80 + i * 2) + Math.sin(t / 47 + i); R(c.x, c.y - (f > 1 ? 1 : 0), 1, 2, '#ffd27a'); R(c.x, c.y - (f > 1 ? 1 : 0), 1, 1, '#fff6c0'); glow(c.x, c.y, '#ffb347', 5, 0.25 + f * 0.03); });
    glow(A.rose.x, A.rose.y, '#c8d8ff', A.rose.r + 6, 0.12 + Math.sin(t / 2000) * 0.04);
    (A.books || []).forEach(b => { const y = b.y + Math.sin(t / 800 + b.i * 1.7) * 3, x = b.x + Math.sin(t / 1300 + b.i) * 2, flap = Math.floor(t / 180 + b.i * 3) % 4;
      const l = flap === 1 ? 3 : flap === 2 ? 1 : 0, r = flap === 3 ? 3 : flap === 0 ? 1 : 0;
      R(x - 7, y - l, 7, 5, '#f4ecd4'); R(x + 1, y - r, 7, 5, '#e8dcc0'); R(x - 6, y - l + 1, 5, 1, '#a89878'); R(x - 6, y - l + 3, 4, 1, '#a89878'); R(x + 2, y - r + 1, 5, 1, '#a89878'); R(x + 2, y - r + 3, 4, 1, '#a89878');
      R(x - 1, y - 1, 2, 7, b.c); R(x - 8, y + 4, 17, 2, b.c);
      glow(x, y + 2, '#ffe8a0', 8, 0.16); });
    for (let i = 0; i < 16; i++) { const ph = ((t / 11000) + i / 16) % 1, x = A.rose.x + (ph * 40 - 20) * 0.35 + Math.sin(ph * 7 + i) * 9, y = A.rose.y + ph * (H - A.rose.y); cx.globalAlpha = 0.45; R(x, y, 1, 1, '#e8f0ff'); cx.globalAlpha = 1; }
    const pc = t % 12000;   // 가끔 종이 한 장이 날아가요
    if (pc < 2600) { const k = pc / 2600, x = -6 + k * (W + 12), y = hz * 0.7 + Math.sin(k * 9) * 8 - k * 10, f = Math.floor(t / 120) % 2; R(x, y, f ? 4 : 3, f ? 2 : 3, '#f0e6cc'); }
  }
  if (art === 'starfall') {
    (A.twk || []).forEach((s, i) => { const k = Math.sin(t / 400 + i * 2.3); if (k > 0.5) { cx.globalAlpha = 0.55 + (k - 0.5) * 0.6; const c = i % 3 ? '#c8d4ff' : '#e8dcb0'; R(s.x - 1, s.y, 3, 1, c); R(s.x, s.y - 1, 1, 3, c); cx.globalAlpha = 1; } });   // 하늘 별: 이로치 반짝이와 다르게 연한 푸른빛·작게·반투명
    for (let s = 0; s < 3; s++) {   // 별똥별이 자주 떨어져요
      const per = 2300 + s * 900, ph = (t + s * 777) % per; if (ph > 700) continue;
      const k = ph / 700, seed = Math.floor((t + s * 777) / per) * 3 + s, x0 = W * (0.2 + hash1(seed) * 0.8), y0 = hz * (0.05 + hash1(seed + 1) * 0.3), len = 18 + hash1(seed + 2) * 16;
      const hx = x0 - k * len * 2.2, hy = y0 + k * len * 1.1;
      for (let q = 0; q < 12; q++) { cx.globalAlpha = (1 - q / 12) * (1 - k * 0.6); R(hx + q * 1.8, hy - q * 0.9, 1, 1, q < 2 ? '#ffffff' : q < 6 ? '#ffe8a8' : '#b8a8ff'); }
      cx.globalAlpha = 1; glow(hx, hy, '#fff4c8', 4, 0.5 * (1 - k));
    }
    (A.crys || []).forEach((c, i) => glow(c.x, c.y, c.col, 9, 0.2 + Math.sin(t / 900 + i * 1.6) * 0.1));
    (A.vines || []).forEach((v, i) => { if (Math.sin(t / 500 + i * 1.3) > 0) { R(v.x, v.y, 1, 1, v.c); glow(v.x, v.y, v.c, 3, 0.25); } });
    (A.flowers || []).forEach((f, i) => { if ((Math.floor(t / 600) + i) % 5 === 0) glow(f.x, f.y, f.col, 4, 0.3); });
    glow(A.meteor.x, A.meteor.y, '#ffd870', 14, 0.3 + Math.sin(t / 500) * 0.1);
    (A.pond || []).forEach((p, i) => { if ((Math.floor(t / 300) + i * 3) % 7 === 0) { cx.globalAlpha = 0.75; R(p.x - 1, p.y, 3, 1, '#d8eeff'); cx.globalAlpha = 1; } });   // 물빛 반짝: 흰색은 이로치 반짝이와 헷갈려서 연한 푸른빛
    for (let i = 0; i < 24; i++) { const ph = ((t / 8000) + i / 24) % 1, x = ((i * 37 + Math.sin(ph * 6 + i) * 10) % W + W) % W, y = H - ph * (H - hz * 0.3); cx.globalAlpha = Math.sin(ph * Math.PI) * 0.7; R(x, y, 1, 1, ['#7af0d0', '#ff9ad8', '#ffe88a'][i % 3]); cx.globalAlpha = 1; }
  }
}
