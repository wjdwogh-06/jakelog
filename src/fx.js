// ===== 전투 이펙트 · 타격감 =====
// 이펙트는 캐릭터 그림과 비슷한 굵기의 점(기기 픽셀 기준)으로 그려요.
// 기술 단계(1·2·3단 = 위력 40·70·105)에 따라 크기와 연출이 커지고, 3단은 화면 전체 연출이 붙어요.
const FXPAL = {
  fire: ['#fff4b0', '#ffd23f', '#ff8a2a', '#e8452a', '#7e2418'],
  water: ['#ffffff', '#c4ecff', '#6cc2ff', '#2f7fd8', '#1b467e'],
  leaf: ['#eaffc0', '#a6e37a', '#5fbf4a', '#2f8a3a', '#1b4e24'],
  elec: ['#ffffff', '#fff7a8', '#ffe45c', '#f2b81c', '#6e5310'],
  metal: ['#ffffff', '#e8edf3', '#b8c0cc', '#7c8694', '#3a414c'],
  ice: ['#ffffff', '#e2f8ff', '#a6e6f5', '#5fc0dc', '#24688a'],
  shadow: ['#efe4ff', '#b9a3f0', '#7a5bc7', '#46307e', '#160f26'],
  normal: ['#ffffff', '#fff6e0', '#f4e3b8', '#c9a86a', '#6e5a3a'],
};
const HIT_SFX = { fire: 'hitFire', water: 'hitWater', leaf: 'hitLeaf', elec: 'hitElec', metal: 'hitMetal', ice: 'hitIce', shadow: 'hitShadow', normal: 'hitNormal' };
const moveTier = id => { const m = MOVES[id]; if (!m || m.cat !== 'atk') return 0; const p = typeof m.pow === 'number' ? m.pow : 75; return m.hits ? 1 : p >= 95 ? 3 : p >= 60 ? 2 : 1; };
const rnd = (a, b) => a + Math.random() * (b - a);
const EASE = { out: k => 1 - (1 - k) ** 3, in: k => k * k, io: k => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2) };

function fxAdd(o) { o.t0 = now() + (o.delay || 0) / speed; o.dur = (o.dur || 400) / speed; scene.fx.push(o); return o; }
// 캐릭터 몸의 한 점 (f: 0 머리 ~ 1 발)
function monPt(side, f = 0.55) {
  const b = scene.monBox && scene.monBox[side];
  if (b) { const top = b.y - b.w * 0.45; return { x: b.x, y: top + b.w * (0.1 + 0.82 * f), w: b.w }; }
  const p = L_()[side], w = 70; return { x: p.x, y: p.y - w * (1 - f) * 0.9, w };
}

// ---------- 기술을 쓸 때 (날아가는 것) ----------
function fxCast(type, from, tier) {
  const to = 1 - from, A = monPt(from, 0.45), B = monPt(to, 0.5);
  const base = { delay: 90, dur: 250 };
  if (type === 'fire') fxAdd({ ...base, kind: 'orb', type, a: A, b: B, r: 1 + tier, arc: 16, trail: 6 });
  else if (type === 'water') for (let i = 0; i < 3 + tier * 3; i++) fxAdd({ ...base, delay: 70 + i * 26, dur: 230, kind: 'orb', type, a: { x: A.x, y: A.y + rnd(-3, 3) }, b: { x: B.x + rnd(-5, 5), y: B.y + rnd(-6, 6) }, r: tier > 1 ? 1 : 0, arc: 8 + (i % 3) * 4, trail: 2 });
  else if (type === 'leaf') for (let i = 0; i < 1 + tier * 2; i++) fxAdd({ ...base, delay: 70 + i * 34, kind: 'leafp', a: { x: A.x, y: A.y + rnd(-8, 8) }, b: { x: B.x + rnd(-7, 7), y: B.y + rnd(-10, 10) }, arc: rnd(-18, 24) });
  else if (type === 'ice') for (let i = 0; i < 1 + tier * 2; i++) fxAdd({ ...base, delay: 70 + i * 36, dur: 190, kind: 'shard', a: { x: A.x, y: A.y + rnd(-10, 6) }, b: { x: B.x + rnd(-8, 8), y: B.y + rnd(-10, 10) }, len: 3 + tier });
  else if (type === 'metal') {
    if (tier === 3) fxAdd({ kind: 'hammer', x: B.x - 4, y: monPt(to, 0).y + 4, delay: 40, dur: 620 });
    else fxAdd({ ...base, kind: 'orb', type, a: A, b: B, r: 1 + tier, arc: 22, spin: 1, trail: 3 });
  }
  else if (type === 'shadow') for (let i = 0; i < tier; i++) fxAdd({ ...base, delay: 80 + i * 55, kind: 'orb', type, a: A, b: B, r: 1 + tier, arc: -12 + i * 16, wob: 1, trail: 4 });
  else if (type === 'elec') fxAdd({ kind: 'charge', x: A.x, y: A.y, r: 9 + tier * 3, dur: 330 });
  else fxAdd({ kind: 'dash', side: from, x: A.x, y: A.y, dur: 260 });
}

// ---------- 등장 ----------
// 캐릭터가 나올 때: 발밑에 빛 고리 → 속성 색 빛줄기·별가루가 터지고 → 하얀 빛에서 색이 돌아오며 커지고 → 발밑 흙먼지.
// toss: 내 쪽은 큐브가 날아와 터지며 나와요. drop: 보스는 위에서 떨어져 쿵.
// 그림·캐릭터 동작(anim.js·rigs.js)은 건드리지 않고, 그림 전체에 거는 등장 효과만이에요. 끝나는 시각(ms, 속도 1 기준)을 돌려줘요.
function fxEnter(side, o = {}) {
  const p = L_()[side], P = FXPAL[o.type] || FXPAL.normal, fx = cfg.fx;
  const toss = o.toss ? 300 : 0, at = (o.delay || 0) + toss, dur = o.dur || (o.drop ? 560 : 460);
  const foot = { x: p.x, y: p.y - 2 }, mid = { x: p.x, y: p.y - 20 * p.s };
  scene.anims = scene.anims.filter(a => a.side !== side);
  if (scene.motion) scene.motion[side] = null;
  scene.anims.push({ side, type: o.drop ? 'drop' : 'enter', t0: now() + at / speed, dur: dur / speed });
  if (o.toss) scene.toss = { side, t0: now() + (o.delay || 0) / speed, dur: toss / speed, img: o.img, from: { x: p.x - 46 * p.s, y: p.y + 14 }, to: { x: mid.x, y: mid.y + 6 } };
  const pop = o.drop ? at + dur * 0.55 : at;          // 빛이 터지는 때 (떨어지는 보스는 땅에 닿을 때)
  fxAdd({ kind: 'ring', under: 1, x: foot.x, y: foot.y, r0: 3, r1: 18 + p.s * 6, sq: 0.3, col: P[1], delay: o.drop ? pop : at - 60, dur: 520 });
  if (!o.drop) {
    fxAdd({ kind: 'burst', x: mid.x, y: mid.y, rays: 10, len: 14 + p.s * 6, col: P[2], core: '#ffffff', edge: P[4], delay: at, dur: 340 });
    for (let i = 0; i < (fx ? 12 : 6); i++) { const a = i / 12 * Math.PI * 2 + rnd(-0.2, 0.2), v = rnd(45, 85); fxAdd({ kind: 'part', shape: 'star', x: mid.x, y: mid.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.8 - 25, g: 70, sz: i % 3 ? 1 : 2, col: i % 2 ? P[1] : '#ffffff', delay: at + 30, dur: rnd(420, 640) }); }
  }
  for (let i = 0; i < (o.drop ? 14 : 8); i++) {         // 흙먼지
    const d = i % 2 ? 1 : -1, big = o.drop ? 1.6 : 1;
    fxAdd({ kind: 'part', shape: 'dust', x: foot.x + d * rnd(4, 14) * big, y: foot.y - rnd(0, 3), vx: d * rnd(20, 50) * big, vy: rnd(-22, -6) * big, g: 40, sz: o.drop ? 3 : 2, col: i % 3 ? '#e9dcc0' : '#b9a882', delay: o.drop ? pop : at + dur * 0.45, dur: rnd(360, 520) });
  }
  setTimeout(() => { if (o.drop) { shake(5, 320); SFX.play('thud'); } else SFX.play(o.toss ? 'pop' : 'appear'); }, pop / speed);
  return at + dur;
}

// ---------- 맞았을 때 ----------
function fxHit(type, side, tier, big, crit) {
  const B = monPt(side, 0.5), F = monPt(side, 1), P = FXPAL[type] || FXPAL.normal;
  const n = [0, 12, 18, 28][tier] + (big ? 8 : 0), away = side === 1 ? 1 : -1;
  const part = o => { o = Object.assign({ kind: 'part', x: B.x, y: B.y, vx: 0, vy: 0, g: 0, sz: 2, col: P[1], dur: 600 }, o); o.dur *= 1.35; if (o.sz === 1) o.sz = 2; return fxAdd(o); };
  fxAdd({ kind: 'impact', x: B.x + rnd(-3, 3), y: B.y + rnd(-4, 2), R: 9 + tier * 3 + (big ? 4 : 0), n: big ? 10 : 8, rot: rnd(0, 1), fill: P[1], mid: P[2], edge: P[4], dur: 260 });
  if (type !== 'normal') fxAdd({ kind: 'burst', x: B.x, y: B.y, rays: big ? 10 : 8, len: 12 + tier * 5 + (big ? 6 : 0), col: P[2], core: P[0], edge: P[4], dur: 300 });
  if (tier >= 2 || big) fxAdd({ kind: 'ring', under: 1, x: F.x, y: F.y, r0: 5, r1: 16 + tier * 6, sq: 0.32, col: P[3], dur: 460 });
  if (type === 'fire') {
    for (let i = 0; i < n; i++) part({ vx: rnd(-45, 45) * (1 + tier * 0.25) + away * 20, vy: rnd(-120, -35), g: -30, shape: 'ember', sz: i % 4 ? 1 : 2, col: P[1 + (i % 3)], dur: rnd(450, 800) });
    fxAdd({ kind: 'ring', x: B.x, y: B.y, r0: 3, r1: 10 + tier * 5, sq: 0.85, col: P[2], dur: 300 });
    if (tier === 3) {
      for (let i = 0; i < 5; i++) fxAdd({ kind: 'flame', x: F.x + (i - 2) * 10 + rnd(-2, 2), y: F.y + 2, h: rnd(26, 40), w: 6, delay: i * 40, dur: 820 });
      fxAdd({ kind: 'tint', col: '#ff6a1a', a: 0.22, dur: 520 });
    }
  } else if (type === 'water') {
    for (let i = 0; i < n; i++) part({ vx: rnd(-85, 85), vy: rnd(-130, -40), g: 320, shape: 'drop', col: P[1 + (i % 3)], dur: rnd(500, 750) });
    fxAdd({ kind: 'ring', x: B.x, y: B.y + 6, r0: 4, r1: 12 + tier * 5, sq: 0.5, col: P[2], dur: 360 });
    if (tier === 3) { fxAdd({ kind: 'wave', x0: B.x - away * 70, x1: B.x + away * 26, y: F.y + 2, h: 30, dir: away, dur: 620 }); fxAdd({ kind: 'tint', col: '#2a7fff', a: 0.18, dur: 560 }); }
  } else if (type === 'leaf') {
    for (let i = 0; i < tier + (big ? 1 : 0); i++) fxAdd({ kind: 'slash', x: B.x + rnd(-4, 4), y: B.y + (i - tier / 2) * 7, ang: (i % 2 ? -0.7 : 0.6) + rnd(-0.15, 0.15), len: 34 + tier * 8, col: P[1], edge: P[4], delay: i * 50, dur: 320 });
    for (let i = 0; i < n; i++) part({ vx: rnd(-70, 70), vy: rnd(-70, 20), g: 50, shape: 'leaf', col: P[1 + (i % 3)], dur: rnd(600, 900) });
    if (tier === 3) { fxAdd({ kind: 'vortex', x: B.x, y: B.y, R: 36, n: 18, dur: 820 }); fxAdd({ kind: 'tint', col: '#4fd64a', a: 0.14, dur: 500 }); }
  } else if (type === 'elec') {
    for (let i = 0; i < tier; i++) fxAdd({ kind: 'bolt', x: B.x + (i - (tier - 1) / 2) * 10, y: B.y, w: tier >= 2 ? 3 : 2, seed: Math.random() * 1000, delay: i * 45, dur: 300 });
    for (let i = 0; i < n; i++) part({ vx: rnd(-120, 120), vy: rnd(-120, 60), shape: 'spark', col: P[i % 3], dur: rnd(220, 420) });
    fxAdd({ kind: 'tint', col: '#fff27a', a: 0.12 + 0.08 * tier, dur: 220 });
    if (tier === 3) fxAdd({ kind: 'ring', x: B.x, y: B.y, r0: 6, r1: 34, sq: 0.8, col: P[2], dur: 380, zig: 1 });
  } else if (type === 'metal') {
    fxAdd({ kind: 'burst', x: B.x, y: B.y, rays: 12, len: 12 + tier * 5, col: P[0], core: P[0], dur: 200 });
    for (let i = 0; i < n; i++) part({ vx: rnd(-110, 110), vy: rnd(-140, -20), g: 380, shape: 'spark', col: i % 3 ? P[i % 2] : '#ffe45c', dur: rnd(350, 600) });
    if (tier === 3) { fxAdd({ kind: 'ring', under: 1, x: F.x, y: F.y, r0: 8, r1: 46, sq: 0.3, col: P[2], dur: 520 }); for (let i = 0; i < 12; i++) part({ x: F.x + rnd(-18, 18), y: F.y, vx: rnd(-60, 60), vy: rnd(-50, -10), g: 60, shape: 'dust', col: '#d9cfb8', sz: 2, dur: 700 }); }
  } else if (type === 'ice') {
    for (let i = 0; i < n; i++) part({ vx: rnd(-90, 90), vy: rnd(-110, 30), g: 140, shape: 'shard', col: P[i % 4], dur: rnd(450, 700) });
    fxAdd({ kind: 'ring', x: B.x, y: B.y, r0: 4, r1: 12 + tier * 5, sq: 0.8, col: P[2], dur: 380, gap: 3 });
    if (tier === 3) {
      for (let i = 0; i < 6; i++) fxAdd({ kind: 'spike', x: F.x + (i - 2.5) * 9, y: F.y + 2, h: rnd(20, 34), w: 5, delay: i * 30, dur: 820 });
      fxAdd({ kind: 'snow', dir: away, dur: 800 }); fxAdd({ kind: 'tint', col: '#bff2ff', a: 0.2, dur: 600 });
    }
  } else if (type === 'shadow') {
    for (let i = 0; i < n; i++) { const a = rnd(0, Math.PI * 2), r = rnd(18, 30); part({ x: B.x + Math.cos(a) * r, y: B.y + Math.sin(a) * r * 0.8, tx: B.x, ty: B.y, shape: 'dot', sz: i % 3 ? 1 : 2, col: P[1 + (i % 3)], dur: rnd(280, 420) }); }
    fxAdd({ kind: 'ring', x: B.x, y: B.y, r0: 22, r1: 3, sq: 0.8, col: P[2], dur: 300 });
    fxAdd({ kind: 'ring', x: B.x, y: B.y, r0: 3, r1: 18 + tier * 4, sq: 0.8, col: P[3], dur: 420, delay: 120 });
    if (tier >= 2) fxAdd({ kind: 'claw', x: B.x, y: B.y, ang: 0.95, len: 22 + tier * 5, n: 3, col: P[1], edge: P[4], dur: 320 });
    if (tier === 3) fxAdd({ kind: 'vignette', col: '#0e0818', a: 0.55, dur: 700 });
  } else {
    for (let i = 0; i < tier; i++) fxAdd({ kind: 'slash', x: B.x, y: B.y, ang: [0.75, -0.75, 0.05][i], len: 36 + tier * 10, col: P[0], edge: P[4], delay: i * 55, dur: 300 });
    for (let i = 0; i < 6 + tier * 2; i++) part({ vx: rnd(-70, 70), vy: rnd(-70, 40), shape: 'star', col: P[i % 2], dur: 360 });
  }
  if (crit) fxAdd({ kind: 'speed', cx: B.x, cy: B.y, dur: 300 });
}

function fxStatus(side, st) {
  const B = monPt(side, 0.45);
  const part = o => fxAdd(Object.assign({ kind: 'part', x: B.x, y: B.y, vx: 0, vy: 0, g: 0, sz: 1, dur: 700 }, o));
  if (st === 'brn') for (let i = 0; i < 4; i++) fxAdd({ kind: 'flame', x: B.x + rnd(-16, 16), y: B.y + 16, h: rnd(16, 24), w: 5, delay: i * 70, dur: 620 });
  if (st === 'psn') for (let i = 0; i < 8; i++) part({ x: B.x + rnd(-14, 14), y: B.y + rnd(0, 14), vy: rnd(-40, -20), vx: rnd(-6, 6), shape: 'bubble', sz: 2, col: i % 2 ? '#b77be8' : '#7a3fb0', delay: i * 45, dur: 800 });
  if (st === 'par') { fxAdd({ kind: 'charge', x: B.x, y: B.y, r: 16, dur: 520 }); fxAdd({ kind: 'bolt', x: B.x + 4, y: B.y, w: 2, seed: Math.random() * 999, dur: 260 }); for (let i = 0; i < 10; i++) part({ vx: rnd(-90, 90), vy: rnd(-90, 60), shape: 'spark', col: '#ffe45c', dur: 420 }); }
  if (st === 'slp') for (let i = 0; i < 3; i++) part({ x: B.x + 6 + i * 5, y: B.y - 8, vy: -26, vx: 10, shape: 'z', sz: 2 + i, col: '#cfe0ff', delay: i * 160, dur: 900 });
}
function fxBuff(side) {
  const B = monPt(side, 0.5), F = monPt(side, 1);
  fxAdd({ kind: 'ring', under: 1, x: F.x, y: F.y, r0: 6, r1: 22, sq: 0.32, col: '#4fd6c0', dur: 450 });
  for (let i = 0; i < 8; i++) fxAdd({ kind: 'part', x: B.x + rnd(-16, 16), y: F.y - rnd(0, 10), vx: 0, vy: -rnd(40, 70), shape: 'chev', sz: 2, col: i % 2 ? '#4fd6c0' : '#c8fff4', delay: i * 45, dur: 600 });
}
function fxHeal(side) {
  const B = monPt(side, 0.5), F = monPt(side, 1);
  fxAdd({ kind: 'ring', under: 1, x: F.x, y: F.y, r0: 6, r1: 20, sq: 0.32, col: '#5fd38a', dur: 450 });
  for (let i = 0; i < 10; i++) fxAdd({ kind: 'part', x: B.x + rnd(-16, 16), y: B.y + rnd(0, 18), vx: 0, vy: -rnd(30, 55), shape: 'plus', sz: 2, col: i % 2 ? '#5fd38a' : '#ffffff', delay: i * 40, dur: 650 });
}
function fxFaint(side) {
  const F = monPt(side, 1);
  for (let i = 0; i < 14; i++) fxAdd({ kind: 'part', x: F.x + rnd(-14, 14), y: F.y - rnd(0, 4), vx: rnd(-40, 40), vy: rnd(-30, -6), g: 20, shape: 'dust', sz: 2, col: i % 2 ? '#e8dcc0' : '#bfb39a', delay: 180 + i * 12, dur: 700 });
  fxAdd({ kind: 'ring', under: 1, x: F.x, y: F.y, r0: 4, r1: 26, sq: 0.3, col: '#e8dcc0', dur: 500, delay: 200 });
}
function dmgNum(side, dmg, eff, crit) {
  const B = monPt(side, 0), big = eff > 1 || crit;
  scene.floats.push({ x: B.x + (side === 1 ? 24 : -24) + rnd(-3, 3), y: B.y + 6, text: '-' + dmg, color: crit ? '#ff8a5a' : eff > 1 ? '#ffe45c' : eff < 1 ? '#b9b3c6' : '#ffffff', t0: now(), dur: 1000 / speed, sc: big ? 3 : 2, pop: 1, vx: rnd(-8, 8) });
}

// ---------- 그리기 ----------
function fxGrid(c) {
  const K = stageDim.K, u = Math.max(1, Math.round(K * 0.7)), m = c.getTransform();
  c.save(); c.setTransform(1, 0, 0, 1, m.e, m.f);
  const g = {
    c, K, u,
    gx: x => Math.round(x * K / u), gy: y => Math.round(y * K / u),
    px(x, y, col, w = 1, h = w) { c.fillStyle = col; c.fillRect(x * u, y * u, w * u, h * u); },
    dot(x, y, n, col) { const o = (n - 1) >> 1; g.px(g.gx(x) - o, g.gy(y) - o, col, n); },
    line(x0, y0, x1, y1, n, col) {
      let a = g.gx(x0), b = g.gy(y0); const A = g.gx(x1), Bq = g.gy(y1);
      const dx = Math.abs(A - a), dy = -Math.abs(Bq - b), sx = a < A ? 1 : -1, sy = b < Bq ? 1 : -1, o = (n - 1) >> 1;
      let e = dx + dy;
      for (let i = 0; i < 600; i++) { g.px(a - o, b - o, col, n); if (a === A && b === Bq) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; a += sx; } if (e2 <= dx) { e += dx; b += sy; } }
    },
    disc(x, y, r, col) {   // r: 점 단위
      const cx = g.gx(x), cy = g.gy(y), R = Math.round(r);
      if (R <= 0) { g.px(cx, cy, col); return; }
      for (let j = -R; j <= R; j++) { const w = Math.floor(Math.sqrt(R * R - j * j) + 0.45); g.px(cx - w, cy + j, col, 2 * w + 1, 1); }
    },
    ring(x, y, r, sq, n, col, gap = 0, zig = 0) {   // r: 화면 단위
      const R = r * K / u, cx = g.gx(x), cy = g.gy(y), steps = Math.max(16, Math.round(R * 6.3));
      for (let i = 0; i < steps; i++) {
        if (gap && i % gap === 0) continue;
        const a = i / steps * Math.PI * 2, rr = R + (zig ? ((i % 4) < 2 ? 1.5 : -1.5) : 0);
        g.px(Math.round(cx + Math.cos(a) * rr) - (n >> 1), Math.round(cy + Math.sin(a) * rr * sq) - (n >> 1), col, n);
      }
    },
    fill(col, a) { c.globalAlpha = a; c.fillStyle = col; c.fillRect(-64, -64, stageDim.W * K + 128, stageDim.H * K + 128); c.globalAlpha = 1; },
    end() { c.restore(); },
  };
  return g;
}
const leafAt = (g, x, y, ph, col, dark) => {   // 2칸 굵기 나뭇잎, 4방향으로 돌아요
  const f = ((Math.floor(ph) % 4) + 4) % 4, X = g.gx(x), Y = g.gy(y), q = (dx, dy, c) => g.px(X + dx * 2, Y + dy * 2, c, 2);
  if (f === 0) { q(-1, 0, col); q(0, 0, dark); q(1, 0, col); }
  else if (f === 1) { q(-1, 1, col); q(0, 0, dark); q(1, -1, col); }
  else if (f === 2) { q(0, -1, col); q(0, 0, dark); q(0, 1, col); }
  else { q(-1, -1, col); q(0, 0, dark); q(1, 1, col); }
};
function arcPos(f, q) {
  let x = f.a.x + (f.b.x - f.a.x) * q, y = f.a.y + (f.b.y - f.a.y) * q - Math.sin(q * Math.PI) * (f.arc || 0);
  if (f.wob) y += Math.sin(q * 18) * 3;
  return { x, y };
}
function drawFx(c, t, layer) {
  if (layer === 'over') scene.fx = scene.fx.filter(f => t - f.t0 < f.dur);
  const g = fxGrid(c);
  for (const f of scene.fx) {
    if ((layer === 'under') !== !!f.under) continue;
    const k = (t - f.t0) / f.dur;
    if (k < 0 || k >= 1) continue;
    const P = FXPAL[f.type] || FXPAL.normal;
    switch (f.kind) {
      case 'orb': {
        const q = 0.7 * k + 0.3 * k * k, r = f.r;
        for (let j = f.trail || 0; j >= 1; j--) {
          const qq = q - j * 0.06; if (qq < 0) continue;
          const p = arcPos(f, qq); g.disc(p.x, p.y, Math.max(0, r - Math.ceil(j / 2)), P[Math.min(4, 2 + (j >> 1))]);
        }
        const p = arcPos(f, q);
        if (f.type === 'shadow') { g.disc(p.x, p.y, r + 1, P[2]); g.disc(p.x, p.y, r, P[4]); g.dot(p.x - 1, p.y - 1, 1, P[1]); }
        else if (f.spin) { g.disc(p.x, p.y, r + 1, P[4]); g.disc(p.x, p.y, r, P[2]); const a = t / 40; g.dot(p.x + Math.cos(a) * r * 0.5, p.y + Math.sin(a) * r * 0.5, 1, P[0]); }
        else { g.disc(p.x, p.y, r + 1, P[3]); g.disc(p.x, p.y, r, P[2]); if (r > 0) g.disc(p.x, p.y, r - 1, P[1]); g.dot(p.x, p.y, 1, P[0]); }
        break;
      }
      case 'leafp': { const p = arcPos(f, k); leafAt(g, p.x, p.y, t / 45 + f.arc, FXPAL.leaf[1], FXPAL.leaf[3]); break; }
      case 'shard': {
        const x = f.a.x + (f.b.x - f.a.x) * k, y = f.a.y + (f.b.y - f.a.y) * k, d = Math.hypot(f.b.x - f.a.x, f.b.y - f.a.y) || 1;
        const ux = (f.b.x - f.a.x) / d, uy = (f.b.y - f.a.y) / d, L = f.len * g.u / g.K;
        g.line(x - ux * L * 2.5, y - uy * L * 2.5, x, y, 3, FXPAL.ice[4]); g.line(x - ux * L * 2.2, y - uy * L * 2.2, x, y, 2, FXPAL.ice[2]); g.dot(x, y, 2, '#ffffff');
        break;
      }
      case 'charge': {
        if (Math.floor(t / 50) % 3 === 2) break;
        for (let i = 0; i < 3; i++) {
          const a0 = Math.random() * Math.PI * 2; let x = f.x + Math.cos(a0) * f.r, y = f.y + Math.sin(a0) * f.r * 0.8;
          for (let s = 0; s < 3; s++) { const nx = x + rnd(-5, 5), ny = y + rnd(-5, 5); g.line(x, y, nx, ny, 1, s ? FXPAL.elec[2] : FXPAL.elec[0]); x = nx; y = ny; }
        }
        break;
      }
      case 'dash': {
        const dir = f.side === 0 ? -1 : 1;
        for (let i = 0; i < 4; i++) { const y = f.y - 12 + i * 8, L = 14 * (1 - k); g.line(f.x + dir * 10, y, f.x + dir * (10 + L), y, 1, i % 2 ? '#ffffff' : '#f4e3b8'); }
        break;
      }
      case 'burst': {
        const L = f.len * (0.75 + 0.35 * EASE.out(Math.min(1, k / 0.25))), w = k < 0.45 ? 2 : 1, r0 = 4 + k * 10;
        for (let i = 0; i < f.rays; i++) {
          const a = i / f.rays * Math.PI * 2 + 0.2, l = L * (i % 2 ? 0.6 : 1);
          if (l <= r0) continue;
          const x0 = f.x + Math.cos(a) * r0, y0 = f.y + Math.sin(a) * r0, x1 = f.x + Math.cos(a) * l, y1 = f.y + Math.sin(a) * l;
          if (f.edge) g.line(x0, y0, x1, y1, w + 2, f.edge);
          g.line(x0, y0, x1, y1, w, i % 2 ? f.col : f.core);
        }
        if (k < 0.5) g.disc(f.x, f.y, Math.round((1 - k * 2) * 4), f.core);
        break;
      }
      case 'impact': {
        if (k > 0.5) break;
        const sc = k < 0.18 ? 1 : 1 - (k - 0.18) / 0.32 * 0.5, R = f.R * sc * g.K / g.u, r = R * 0.45, X = g.gx(f.x), Y = g.gy(f.y), n = f.n, rot = f.rot * Math.PI;
        const rho = th => { const sp = Math.PI * 2 / n; let a = ((th - rot) % sp + sp) % sp; a = Math.abs(a - sp / 2) / (sp / 2); return r + (R - r) * a; };
        const inside = (dx, dy, m) => Math.hypot(dx, dy) <= rho(Math.atan2(dy, dx)) * m;
        const Ri = Math.ceil(R) + 1;
        for (let dy = -Ri; dy <= Ri; dy++) for (let dx = -Ri; dx <= Ri; dx++) {
          if (!inside(dx, dy, 1)) continue;
          const edge = !inside(dx + 1, dy, 1) || !inside(dx - 1, dy, 1) || !inside(dx, dy + 1, 1) || !inside(dx, dy - 1, 1);
          g.px(X + dx, Y + dy, edge ? f.edge : inside(dx, dy, 0.42) ? '#ffffff' : inside(dx, dy, 0.7) ? f.fill : f.mid);
        }
        break;
      }
      case 'ring': { const r = f.r0 + (f.r1 - f.r0) * EASE.out(k); g.ring(f.x, f.y, r, f.sq, k < 0.4 ? 3 : 2, f.col, f.gap || (k > 0.65 ? 2 : 0), f.zig); break; }
      case 'part': {
        const s = (t - f.t0) / 1000, shape = f.shape || (f.star ? 'star' : f.leaf ? 'leaf' : 'dot');
        let x, y;
        if (f.tx != null) { const e = EASE.in(k); x = f.x + (f.tx - f.x) * e; y = f.y + (f.ty - f.y) * e; }
        else { x = f.x + f.vx * s; y = f.y + f.vy * s + 0.5 * (f.g || 0) * s * s; }
        if (k > 0.82 && Math.floor(t / 50) % 2) break;   // 사라질 때 깜빡임
        const sz = f.sz || 1;
        if (shape === 'ember') { g.dot(x, y, sz, k > 0.6 ? FXPAL.fire[3] : f.col); }
        else if (shape === 'drop') { const X = g.gx(x), Y = g.gy(y); g.px(X, Y - 2, f.col, 2, 4); g.px(X, Y + 1, '#ffffff', 1, 1); }
        else if (shape === 'spark') { const d = Math.hypot(f.vx, f.vy + (f.g || 0) * s) || 1; g.line(x, y, x - f.vx / d * 6, y - (f.vy + (f.g || 0) * s) / d * 6, 2, f.col); }
        else if (shape === 'shard') { const X = g.gx(x), Y = g.gy(y), o = Math.floor(t / 70 + x) % 2 ? 2 : -2; g.px(X, Y, f.col, 2); g.px(X + o, Y - 2, f.col, 2); g.px(X, Y + 2, '#ffffff', 2); }
        else if (shape === 'leaf') leafAt(g, x, y, t / 90 + f.x, f.col, FXPAL.leaf[3]);
        else if (shape === 'star') { const X = g.gx(x), Y = g.gy(y), n = f.sz >= 2 ? 2 : 1; g.px(X - n, Y, f.col, 2 * n + 1, 1); g.px(X, Y - n, f.col, 1, 2 * n + 1); }
        else if (shape === 'bubble') { const X = g.gx(x), Y = g.gy(y), m = sz >= 2 ? 2 : 1; g.px(X - m, Y, f.col, m, 2 * m); g.px(X + 2 * m, Y, f.col, m, 2 * m); g.px(X, Y - m, f.col, 2 * m, m); g.px(X, Y + 2 * m, f.col, 2 * m, m); g.px(X, Y, '#ffffff', m); }
        else if (shape === 'plus') { const X = g.gx(x), Y = g.gy(y), m = sz >= 2 ? 2 : 1; g.px(X - m, Y, f.col, 3 * m, m); g.px(X, Y - m, f.col, m, 3 * m); }
        else if (shape === 'chev') { const X = g.gx(x), Y = g.gy(y), m = sz >= 2 ? 2 : 1; for (let i = 0; i < 3; i++) { g.px(X - i * m, Y + i * m, f.col, m); g.px(X + i * m, Y + i * m, f.col, m); } }
        else if (shape === 'coin') { const X = g.gx(x), Y = g.gy(y), fl = Math.floor((now() + (f.delay || 0) * 7) / 90) % 3; g.px(X - (fl === 1 ? 0 : 1), Y - 1, '#b58612', fl === 1 ? 1 : 3, 3); g.px(X - (fl === 1 ? 0 : 1), Y - 1, f.col, fl === 1 ? 1 : 2, 2); }
        else if (shape === 'chevd') { const X = g.gx(x), Y = g.gy(y), m = sz >= 2 ? 2 : 1; for (let i = 0; i < 3; i++) { g.px(X - i * m, Y - i * m, f.col, m); g.px(X + i * m, Y - i * m, f.col, m); } }
        else if (shape === 'note') { const X = g.gx(x), Y = g.gy(y); g.px(X, Y, f.col, 2, 2); g.px(X + 1, Y - 4, f.col, 1, 4); g.px(X + 2, Y - 4, f.col, 2, 1); }
        else if (shape === 'dust') { g.disc(x, y, Math.max(0, Math.round(sz * (0.6 + k))), f.col); }
        else if (shape === 'z') { const X = g.gx(x), Y = g.gy(y), n = 2 + sz; g.px(X, Y, f.col, n + 1, 1); for (let i = 1; i < n; i++) g.px(X + n - i, Y + i, f.col); g.px(X, Y + n, f.col, n + 1, 1); }
        else g.dot(x, y, sz, f.col);
        break;
      }
      case 'bolt': {
        if (k > 0.25 && k < 0.38) break;   // 한 번 꺼졌다 켜짐
        let seed = f.seed + Math.floor((t - f.t0) / 50);
        const R = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
        const pts = []; let x = f.x + (R() - 0.5) * 10, y = -6;
        while (y < f.y) { pts.push([x, y]); y += 7; x += (R() - 0.5) * 10; x = x * 0.85 + f.x * 0.15; }
        pts.push([f.x, f.y]);
        for (let i = 1; i < pts.length; i++) g.line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], f.w + 4, FXPAL.elec[4]);
        for (let i = 1; i < pts.length; i++) g.line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], f.w + 2, FXPAL.elec[2]);
        for (let i = 1; i < pts.length; i++) g.line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], f.w, '#ffffff');
        const bi = Math.max(1, Math.floor(pts.length * 0.6)); g.line(pts[bi][0], pts[bi][1], pts[bi][0] + (R() - 0.5) * 18, pts[bi][1] + 9, 1, FXPAL.elec[2]);
        break;
      }
      case 'slash': case 'claw': {
        const lines = f.kind === 'claw' ? f.n : 1;
        for (let j = 0; j < lines; j++) {
          const off = (j - (lines - 1) / 2) * 6, nx = -Math.sin(f.ang), ny = Math.cos(f.ang);
          const cx0 = f.x + nx * off, cy0 = f.y + ny * off, dx = Math.cos(f.ang) * f.len / 2, dy = Math.sin(f.ang) * f.len / 2;
          const p = Math.min(1, 0.45 + k / 0.18), x0 = cx0 - dx, y0 = cy0 - dy, x1 = x0 + 2 * dx * p, y1 = y0 + 2 * dy * p;
          const w = k < 0.4 ? 3 : k < 0.7 ? 2 : 1;
          g.line(x0, y0, x1, y1, w + 1, f.edge);
          g.line(x0 + dx * 0.15, y0 + dy * 0.15, x1 - dx * 0.15 * p, y1 - dy * 0.15 * p, w, f.col);
        }
        break;
      }
      case 'flame': {
        const grow = k < 0.22 ? EASE.out(k / 0.22) : k > 0.65 ? 1 - (k - 0.65) / 0.35 : 1, H = f.h * grow * g.K / g.u, X = g.gx(f.x), Y = g.gy(f.y), W = f.w;
        for (let r = 0; r < H; r++) {
          const q = r / Math.max(1, H), w = Math.round(W * Math.sin(Math.PI * Math.min(1, (q * 0.9 + 0.1)) ** 0.7) * (1 - q * 0.35)), sway = Math.round(Math.sin(t / 60 + r * 0.35) * q * 2);
          if (w <= 0) continue;
          g.px(X - w + sway, Y - r, FXPAL.fire[3], 2 * w + 1, 1);
          if (w > 1) g.px(X - w + 1 + sway, Y - r, FXPAL.fire[2], 2 * w - 1, 1);
          if (w > 2 && q < 0.7) g.px(X - w + 2 + sway, Y - r, FXPAL.fire[1], 2 * w - 3, 1);
        }
        break;
      }
      case 'spike': {
        const grow = k < 0.15 ? EASE.out(k / 0.15) : 1, H = Math.round(f.h * grow * g.K / g.u), X = g.gx(f.x), Y = g.gy(f.y);
        if (k > 0.75 && Math.floor(t / 45) % 2) break;
        for (let r = 0; r < H; r++) { const w = Math.round(f.w * (1 - r / H)); g.px(X - w, Y - r, FXPAL.ice[4], 1, 1); g.px(X + w, Y - r, FXPAL.ice[4], 1, 1); if (w > 0) { g.px(X - w + 1, Y - r, FXPAL.ice[1], w, 1); g.px(X, Y - r, FXPAL.ice[3], w, 1); } }
        g.px(X, Y - H, '#ffffff');
        break;
      }
      case 'wave': {
        const x = f.x0 + (f.x1 - f.x0) * EASE.io(Math.min(1, k * 1.2)), H = f.h * (k < 0.8 ? 1 : 1 - (k - 0.8) / 0.2), Wd = 46;
        for (let i = 0; i < Wd; i++) {
          const xx = x - f.dir * i, q = i / Wd, hh = H * Math.sin(Math.PI * Math.min(1, q * 1.15)) * (q < 0.25 ? 0.75 + q : 1);
          if (hh <= 1) continue;
          g.line(xx, f.y, xx, f.y - hh, 1, FXPAL.water[3]);
          g.line(xx, f.y - hh, xx, f.y - hh + 3, 1, FXPAL.water[2]);
          if (q < 0.2 || (i + Math.floor(t / 60)) % 5 === 0) g.dot(xx, f.y - hh - 1, 1, '#ffffff');
        }
        break;
      }
      case 'vortex': {
        for (let i = 0; i < f.n; i++) {
          const a = i / f.n * Math.PI * 2 + k * Math.PI * 4, r = f.R * (1 - k * 0.75);
          leafAt(g, f.x + Math.cos(a) * r, f.y + Math.sin(a) * r * 0.6, t / 50 + i, FXPAL.leaf[1 + (i % 2)], FXPAL.leaf[3]);
        }
        break;
      }
      case 'hammer': {
        const drop = Math.min(1, k / 0.45), y = -24 + (f.y - (-24)) * EASE.in(drop), X = g.gx(f.x), Y = g.gy(y);
        if (k > 0.85 && Math.floor(t / 45) % 2) break;
        g.px(X - 2, Y - 20, '#6a4a2a', 4, 18); g.px(X - 1, Y - 20, '#9a6a3a', 1, 18);   // 자루
        g.px(X - 12, Y - 3, FXPAL.metal[4], 24, 14); g.px(X - 11, Y - 2, FXPAL.metal[2], 22, 12); g.px(X - 11, Y - 2, FXPAL.metal[1], 22, 3); g.px(X + 5, Y + 1, FXPAL.metal[3], 5, 8); g.px(X - 11, Y + 8, FXPAL.metal[3], 22, 2);
        break;
      }
      case 'speed': {
        if (f.cx != null) {
          for (let i = 0; i < 16; i++) {
            const a = i / 16 * Math.PI * 2 + 0.1, r1 = 60 - k * 30, r0 = r1 + 18 + (i % 3) * 8;
            if ((i + Math.floor(t / 40)) % 3 === 0) continue;
            g.line(f.cx + Math.cos(a) * r0, f.cy + Math.sin(a) * r0, f.cx + Math.cos(a) * r1, f.cy + Math.sin(a) * r1, 1, '#ffffff');
          }
        }
        break;
      }
      case 'snow': {
        for (let i = 0; i < 40; i++) {
          const sx = ((i * 97.3) % stageDim.W) + f.dir * k * 120, sy = ((i * 53.1) % stageDim.H) + k * 40;
          const x = ((sx % stageDim.W) + stageDim.W) % stageDim.W, y = sy % stageDim.H;
          g.line(x, y, x - f.dir * 4, y - 1.5, 1, i % 3 ? '#ffffff' : FXPAL.ice[2]);
        }
        break;
      }
      case 'tint': g.fill(f.col, f.a * (k < 0.1 ? 0.5 + k / 0.2 : 1 - (k - 0.1) / 0.9)); break;
      case 'dome': {   // 막기·보호막: 캐릭터를 감싸는 둥근 막
        const a = k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8, r = f.r * (0.9 + 0.1 * EASE.out(Math.min(1, k * 3)));
        if (Math.floor(t / 60) % 4 === 3 && k > 0.6) break;
        g.c.globalAlpha = Math.max(0, a); g.ring(f.x, f.y, r, f.sq || 0.95, 2, f.col, f.gap || 0); g.ring(f.x, f.y, r - 2, f.sq || 0.95, 1, f.col2 || '#ffffff', 5); g.c.globalAlpha = 1;
        break;
      }
      case 'reticle': {   // 표식
        const r = f.r * (1.4 - 0.4 * EASE.out(Math.min(1, k * 2))), c2 = Math.floor(t / 90) % 2 ? f.col : '#ffffff';
        g.ring(f.x, f.y, r, 1, 2, c2, 4); g.line(f.x - r - 4, f.y, f.x - r + 3, f.y, 2, c2); g.line(f.x + r - 3, f.y, f.x + r + 4, f.y, 2, c2); g.line(f.x, f.y - r - 4, f.x, f.y - r + 3, 2, c2); g.line(f.x, f.y + r - 3, f.x, f.y + r + 4, 2, c2);
        break;
      }
      case 'clock': {   // 시간 기술
        const r = f.r, a = (f.rev ? -1 : 1) * k * Math.PI * 4;
        g.ring(f.x, f.y, r, 1, 2, f.col); g.ring(f.x, f.y, r + 3, 1, 1, f.col, 3);
        g.line(f.x, f.y, f.x + Math.sin(a) * r * 0.8, f.y - Math.cos(a) * r * 0.8, 2, '#ffffff');
        g.line(f.x, f.y, f.x + Math.sin(a / 12) * r * 0.5, f.y - Math.cos(a / 12) * r * 0.5, 2, f.col);
        break;
      }
      case 'crackl': {   // 균열: 갈라지는 선
        const L = f.len * EASE.out(Math.min(1, k * 2.5));
        for (let i = 0; i < f.n; i++) { const a = f.rot + i * Math.PI * 2 / f.n; let x = f.x, y = f.y; const seg = 4; for (let j = 0; j < seg; j++) { const nx = x + Math.cos(a + (j % 2 ? 0.5 : -0.5)) * L / seg, ny = y + Math.sin(a + (j % 2 ? 0.5 : -0.5)) * L / seg; g.line(x, y, nx, ny, 2, f.col); x = nx; y = ny; } }
        break;
      }
      case 'chain': {   // 영혼 사슬·기생: 두 점을 잇는 고리
        const n = 9;
        for (let i = 0; i <= n; i++) { const q = i / n; if (q > EASE.out(Math.min(1, k * 2.5))) break; const x = f.a.x + (f.b.x - f.a.x) * q, y = f.a.y + (f.b.y - f.a.y) * q - Math.sin(q * Math.PI) * 8; g.ring(x, y, 2, 0.8, 1, i % 2 ? f.col : f.col2 || '#ffffff'); }
        break;
      }
      case 'vignette': {
        const a = f.a * (k < 0.08 ? 0.5 + k / 0.16 : 1 - (k - 0.08) / 0.92), W = stageDim.W * g.K, H = stageDim.H * g.K, b = Math.round(18 * g.K / 6);
        for (let i = 0; i < 6; i++) { g.c.globalAlpha = a * (1 - i / 6); g.c.fillStyle = f.col; g.c.fillRect(0, i * b, W, b); g.c.fillRect(0, H - (i + 1) * b, W, b); g.c.fillRect(i * b, 0, b, H); g.c.fillRect(W - (i + 1) * b, 0, b, H); }
        g.c.globalAlpha = 1; g.fill(f.col, a * 0.25);
        break;
      }
    }
  }
  g.end();
}
// 내 캐릭터 체력이 적으면 화면 가장자리가 붉게 두근거려요
function drawDanger(c, t) {
  if (!run || !scene.pv) return;
  const m = E.playerMon(run); if (!m || m.hp <= 0) return;
  const r = disp[0] / E.maxHp(m); if (r > 0.25) return;
  const g = fxGrid(c), W = stageDim.W * g.K, H = stageDim.H * g.K, b = Math.round(3 * g.K), a = 0.16 + 0.1 * Math.sin(t / 180);
  for (let i = 0; i < 4; i++) { c.globalAlpha = a * (1 - i / 4); c.fillStyle = '#e0302a'; c.fillRect(0, i * b, W, b); c.fillRect(0, H - (i + 1) * b, W, b); c.fillRect(i * b, 0, b, H); c.fillRect(W - (i + 1) * b, 0, b, H); }
  c.globalAlpha = 1; g.end();
}

// ---------- 변화 기술 · 효과 · 장판 ----------
// 변화 기술을 쓸 때: 내 몸에서 빛이 오르고, 상대에게 거는 기술이면 작은 구슬이 날아가요
function fxCastStatus(type, from, toFoe) {
  const A = monPt(from, 0.5), F = monPt(from, 1), P = FXPAL[type] || FXPAL.normal;
  fxAdd({ kind: 'ring', under: 1, x: F.x, y: F.y, r0: 4, r1: 20, sq: 0.32, col: P[2], dur: 420 });
  for (let i = 0; i < 7; i++) fxAdd({ kind: 'part', x: A.x + rnd(-14, 14), y: A.y + rnd(-4, 16), vx: 0, vy: -rnd(25, 50), shape: 'star', sz: i % 3 ? 1 : 2, col: P[i % 2 ? 1 : 0], delay: i * 35, dur: 460 });
  if (toFoe) { const B = monPt(1 - from, 0.5); fxAdd({ kind: 'orb', type, a: A, b: B, r: 1, arc: 16, wob: 1, trail: 4, delay: 140, dur: 280 }); }
}
function fxDebuff(side) {
  const B = monPt(side, 0.35);
  for (let i = 0; i < 8; i++) fxAdd({ kind: 'part', x: B.x + rnd(-16, 16), y: B.y + rnd(-6, 6), vx: 0, vy: rnd(35, 60), shape: 'chevd', sz: 2, col: i % 2 ? '#e8604a' : '#ffb0a0', delay: i * 45, dur: 560 });
  fxAdd({ kind: 'tint', col: '#5a1830', a: 0.08, dur: 260 });
}
const VOLFX = {
  heat: ['ember', '#ff8a2a'], bleed: ['drop', '#c8323c'], chill: ['shard', '#bfeefa'], frozen: ['shard', '#ffffff'], seed: ['leaf', '#5fbf4a'],
  shock: ['spark', '#ffe45c'], soak: ['drop', '#6cc2ff'], corrode: ['dust', '#b06a3a'], gas: ['bubble', '#a8c83a'], fever: ['ember', '#ff5a3a'],
  siphon: ['plus', '#5fbf4a'], drowsy: ['z', '#cfe0ff'], confuse: ['star', '#f2c230'], powder: ['dot', '#f2d23a'],
};
function fxVol(side, key, end) {
  const B = monPt(side, 0.45), F = monPt(side, 1);
  const part = o => fxAdd(Object.assign({ kind: 'part', x: B.x, y: B.y, vx: 0, vy: 0, g: 0, sz: 2, dur: 650 }, o));
  if (end) { for (let i = 0; i < 8; i++) part({ x: B.x + rnd(-14, 14), y: B.y + rnd(-6, 16), vy: -rnd(30, 50), shape: 'star', sz: 1, col: '#ffffff', delay: i * 30 }); return; }
  if (key === 'mark') { fxAdd({ kind: 'reticle', x: B.x, y: B.y, r: 12, col: '#e84a6a', dur: 700 }); return; }
  if (key === 'crack') { fxAdd({ kind: 'crackl', x: B.x, y: B.y, len: 16, n: 4, rot: rnd(0, 1), col: '#2a2420', dur: 600 }); return; }
  if (key === 'stop') { fxAdd({ kind: 'clock', x: B.x, y: B.y, r: 14, col: '#bfe8f5', dur: 900 }); fxAdd({ kind: 'tint', col: '#bfe8f5', a: 0.22, dur: 600 }); return; }
  if (key === 'bind' || key === 'cage' || key === 'trap' || key === 'quash') { fxAdd({ kind: 'ring', x: F.x, y: F.y - 6, r0: 22, r1: 10, sq: 0.45, col: { bind: '#3f8a3a', cage: '#e8452a', trap: '#8b95a5', quash: '#9fdcf0' }[key], dur: 500 }); fxAdd({ kind: 'ring', x: F.x, y: F.y - 14, r0: 20, r1: 9, sq: 0.45, col: '#ffffff', dur: 500, delay: 90 }); return; }
  if (key === 'blind') { fxAdd({ kind: 'tint', col: '#ffffff', a: 0.35, dur: 300 }); for (let i = 0; i < 6; i++) part({ vx: rnd(-60, 60), vy: rnd(-50, 10), shape: 'star', col: '#ffffff' }); return; }
  if (['fear', 'nightmare', 'doom', 'knell', 'grudge', 'ctrl', 'lock', 'forgot', 'encore', 'torment', 'hush', 'disable'].includes(key)) {
    const col = (EFFECTS[key] || {}).color || '#46307e';
    fxAdd({ kind: 'ring', x: B.x, y: B.y, r0: 24, r1: 4, sq: 0.8, col, dur: 420 });
    for (let i = 0; i < 10; i++) { const a = rnd(0, Math.PI * 2), r = rnd(16, 26); part({ x: B.x + Math.cos(a) * r, y: B.y + Math.sin(a) * r * 0.8, tx: B.x, ty: B.y, shape: 'dot', sz: 2, col: i % 2 ? col : '#ffffff', dur: 380 }); }
    if (['doom', 'knell', 'nightmare', 'grudge'].includes(key)) fxAdd({ kind: 'vignette', col: '#0e0818', a: 0.4, dur: 600 });
    return;
  }
  const v = VOLFX[key] || ['dot', '#ffffff'];
  for (let i = 0; i < 10; i++) part({ x: B.x + rnd(-14, 14), y: B.y + rnd(-8, 14), vx: rnd(-20, 20), vy: v[0] === 'drop' ? rnd(10, 40) : -rnd(20, 50), g: v[0] === 'drop' ? 200 : 0, shape: v[0], sz: 2, col: i % 3 ? v[1] : '#ffffff', delay: i * 30 });
  if (key === 'frozen') { fxAdd({ kind: 'dome', x: B.x, y: B.y + 4, r: 20, sq: 1.1, col: '#bfeefa', col2: '#ffffff', dur: 700 }); fxAdd({ kind: 'tint', col: '#bff2ff', a: 0.18, dur: 400 }); }
}
// 나에게 거는 효과·막기
function fxGuard(side, key, end) {
  const B = monPt(side, 0.5), F = monPt(side, 1), w = (scene.monBox && scene.monBox[side] ? scene.monBox[side].w : 60);
  if (end) { for (let i = 0; i < 10; i++) fxAdd({ kind: 'part', x: B.x + rnd(-16, 16), y: B.y + rnd(-10, 16), vx: rnd(-40, 40), vy: rnd(-40, 10), g: 60, shape: 'dust', sz: 2, col: '#d8d2c4', dur: 520 }); return; }
  const dome = (col, col2, gap) => fxAdd({ kind: 'dome', x: B.x, y: B.y + 2, r: w * 0.42, sq: 1, col, col2, gap, dur: 720 });
  if (key === 'protect') return dome('#8fd0ff', '#ffffff');
  if (key === 'shield') return dome('#6cc2ff', '#c4ecff', 3);
  if (key === 'mirror' || key === 'mirrorSea') { dome('#6cc2ff', '#ffffff', 2); fxAdd({ kind: 'tint', col: '#6cc2ff', a: 0.12, dur: 360 }); return; }
  if (key === 'aegis' || key === 'bubble') return dome(key === 'aegis' ? '#e8edf3' : '#c4ecff', '#ffffff', key === 'aegis' ? 0 : 4);
  if (key === 'sub') { for (let i = 0; i < 14; i++) fxAdd({ kind: 'part', x: B.x + rnd(-18, 18), y: F.y - rnd(0, 30), vx: rnd(-20, 20), vy: -rnd(10, 30), shape: 'dust', sz: 2, col: '#ffffff', dur: 600 }); return; }
  if (key === 'dive') { for (let i = 0; i < 14; i++) fxAdd({ kind: 'part', x: F.x + rnd(-12, 12), y: F.y - 4, vx: rnd(-60, 60), vy: -rnd(60, 120), g: 320, shape: 'drop', col: '#6cc2ff', dur: 650 }); fxAdd({ kind: 'ring', under: 1, x: F.x, y: F.y, r0: 4, r1: 24, sq: 0.3, col: '#2f7fd8', dur: 500 }); return; }
  if (key === 'turret' || key === 'fuse') { for (let i = 0; i < 10; i++) fxAdd({ kind: 'part', x: F.x + (side ? -24 : 24) * (key === 'fuse' ? -1 : 1) + rnd(-6, 6), y: F.y - rnd(0, 6), vx: rnd(-30, 30), vy: -rnd(20, 40), g: 60, shape: 'dust', sz: 2, col: '#bfb39a', dur: 600 }); return; }
  if (key === 'soul' || key === 'bond') { fxAdd({ kind: 'chain', a: monPt(side, 0.5), b: monPt(1 - side, 0.5), col: '#7a5bc7', col2: '#b9a3f0', dur: 800 }); return; }
  if (key === 'regen' || key === 'rooted' || key === 'train') return fxHeal(side);
  const col = (EFFECTS[key] || {}).color || '#4fd6c0';
  fxAdd({ kind: 'ring', under: 1, x: F.x, y: F.y, r0: 6, r1: 22, sq: 0.32, col, dur: 450 });
  for (let i = 0; i < 8; i++) fxAdd({ kind: 'part', x: B.x + rnd(-16, 16), y: F.y - rnd(0, 10), vx: 0, vy: -rnd(40, 70), shape: key === 'insured' || key === 'stock' ? 'star' : 'chev', sz: 2, col: i % 2 ? col : '#ffffff', delay: i * 45, dur: 600 });
}
// 장판이 펼쳐질 때 / 사라질 때
function fxField(id, end) {
  const F = (FIELDS[id] || WARP), col = F.color;
  if (end) { fxAdd({ kind: 'tint', col, a: 0.08, dur: 300 }); return; }
  fxAdd({ kind: 'tint', col, a: 0.22, dur: 600 });
  if (id === 'warp') { fxAdd({ kind: 'clock', x: stageDim.W / 2, y: stageDim.H * 0.45, r: 26, col, rev: 1, dur: 900 }); fxAdd({ kind: 'vignette', col: '#2a1050', a: 0.45, dur: 800 }); return; }
  for (const side of [0, 1]) { const Fp = monPt(side, 1); fxAdd({ kind: 'ring', under: 1, x: Fp.x, y: Fp.y, r0: 6, r1: 40, sq: 0.3, col, dur: 600 }); }
}
// 시간 기술 (되감기)
function fxTime(side) {
  const B = monPt(side, 0.45);
  fxAdd({ kind: 'clock', x: B.x, y: B.y, r: 16, col: '#bfe8f5', rev: 1, dur: 900 });
  fxAdd({ kind: 'tint', col: '#bfe8f5', a: 0.2, dur: 500 });
}
// 장판이 깔려 있는 동안 늘 보이는 날씨
function drawFieldAmbient(c, t) {
  if (!run || !(run.field || run.warp) || !cfg.fx) return;
  const g = fxGrid(c), W = stageDim.W, H = stageDim.H, id = run.field && run.field.id;
  c.globalAlpha = 0.75;
  const wrap = (v, m) => ((v % m) + m) % m;
  if (id === 'rain') for (let i = 0; i < 40; i++) { const x = wrap(i * 53.7 - t * 0.05, W + 20) - 10, y = wrap(i * 31.3 + t * 0.3, H + 20) - 10; g.line(x, y, x - 2, y + 7, 1, i % 4 ? '#8fd0ff' : '#ffffff'); }
  if (id === 'snow') for (let i = 0; i < 34; i++) { const x = wrap(i * 47.9 + Math.sin(t / 900 + i) * 8, W), y = wrap(i * 29.7 + t * 0.03, H); g.dot(x, y, i % 3 ? 1 : 2, '#ffffff'); }
  if (id === 'hot') for (let i = 0; i < 22; i++) { const x = wrap(i * 41.3 + Math.sin(t / 500 + i) * 4, W), y = H - wrap(i * 23.1 + t * 0.04, H * 0.55); g.dot(x, y, 1, i % 3 ? '#ff8a2a' : '#ffd23f'); }
  if (id === 'meadow') for (let i = 0; i < 18; i++) { const x = wrap(i * 61.3 + t * 0.02, W), y = wrap(i * 37.7 + Math.sin(t / 700 + i) * 10 + t * 0.012, H); g.dot(x, y, 2, ['#ffb0d0', '#fff08a', '#ffffff'][i % 3]); }
  if (id === 'storm') { for (let i = 0; i < 18; i++) { const x = wrap(i * 59.1 + Math.sin(t / 300 + i) * 6, W), y = wrap(i * 27.9 - t * 0.02, H); if ((Math.floor(t / 120) + i) % 5) g.dot(x, y, 1, '#fff7a8'); } if (t % 3100 < 70) g.fill('#fff7a8', 0.12); }
  if (id === 'dust') for (let i = 0; i < 30; i++) { const x = wrap(i * 43.3 + t * 0.06, W), y = wrap(i * 33.7 + Math.sin(t / 600 + i) * 6, H); g.dot(x, y, 1, i % 2 ? '#b8c0cc' : '#7c8694'); }
  if (id === 'bustle') for (let i = 0; i < 6; i++) { const x = wrap(i * 67 + t * 0.01, W), y = H * 0.25 + Math.abs(Math.sin(t / 400 + i)) * -10 + (i % 2) * H * 0.3; const X = g.gx(x), Y = g.gy(y); g.px(X, Y, '#f4e3b8', 2, 2); g.px(X + 1, Y - 4, '#f4e3b8', 1, 4); g.px(X + 2, Y - 4, '#f4e3b8', 2, 1); }
  c.globalAlpha = 1;
  if (run.warp) { const a = 0.12 + 0.06 * Math.sin(t / 260), b = Math.round(3 * g.K); for (let i = 0; i < 3; i++) { c.globalAlpha = a * (1 - i / 3); c.fillStyle = '#7a5bc7'; const Wd = W * g.K, Hd = H * g.K; c.fillRect(0, i * b, Wd, b); c.fillRect(0, Hd - (i + 1) * b, Wd, b); c.fillRect(i * b, 0, b, Hd); c.fillRect(Wd - (i + 1) * b, 0, b, Hd); } c.globalAlpha = 1; }
  g.end();
}
// 쇠 수호상·시한 화약처럼 바닥에 놓인 것
function drawSummons(c, t) {
  if (!run || !run.turret) return;
  const g = fxGrid(c);
  for (const s of [0, 1]) {
    const F = monPt(s, 1);
    if (run.turret[s]) {
      const X = g.gx(F.x + (s === 0 ? -30 : 30)), Y = g.gy(F.y), ink = '#2a2430';
      g.px(X - 4, Y - 14, ink, 9, 15); g.px(X - 3, Y - 13, '#8b95a5', 7, 13); g.px(X - 3, Y - 13, '#b8c0cc', 7, 2);
      g.px(X - 3, Y - 19, ink, 7, 6); g.px(X - 2, Y - 18, '#8b95a5', 5, 4);
      const on = Math.floor(t / 300) % 4 !== 0; g.px(X - 1, Y - 17, on ? '#ffe45c' : '#7c8694', 1, 1); g.px(X + 1, Y - 17, on ? '#ffe45c' : '#7c8694', 1, 1);
      g.px(X - 6, Y, ink, 13, 2);
    }
    if (run.fuse && run.fuse[s]) {
      const X = g.gx(F.x + (s === 0 ? 26 : -26)), Y = g.gy(F.y);
      g.px(X - 3, Y - 6, '#1b1726', 7, 6); g.px(X - 2, Y - 7, '#1b1726', 5, 8); g.px(X - 1, Y - 6, '#5a5470', 2, 2);
      g.px(X + 2, Y - 9, '#c9a86a', 1, 3);
      if (Math.floor(t / 90) % 2) { g.px(X + 2, Y - 11, '#ffd23f', 2, 2); g.px(X + 3, Y - 12, '#ff8a2a', 1, 1); }
    }
  }
  g.end();
}
