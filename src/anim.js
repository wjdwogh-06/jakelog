// ---------- 캐릭터 움직임 (대기·공격·기술·맞기·쓰러짐·승리) ----------
// 그림을 늘리거나 반 칸 옮기지 않아요. 부분을 정수 칸만큼 옮기고, 팔처럼 돌려야 하는 부분은
// RotSprite(그림을 8배로 매끈하게 키움 → 돌림 → 칸 가운데만 집음)로 돌려서 도트 윤곽이 끊기지 않게 해요.
// 캐릭터마다 다른 건 src/rigs.js 의 리그(몸 종류·공격 방식·목/엉덩이 높이·팔 위치…) 뿐이고, 계산은 모두 여기서.
// 화면 코드 없음 — node 로 테스트할 수 있어요(tests/anim.js).

const MOT = { W: 184, H: 140, OX: 44, OY: 36 };          // 동작 무대: 원본 96칸을 (OX, OY)에 두고 돌진·점프·쓰러짐 자리를 남김
const IDLE_LEN = 36, IDLE_MS = 100;
const MOT_BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const animPat = (v, f) => (Array.isArray(v) ? v[f % v.length] : v || 0);
const animIn = (a, x, y) => x >= a[0] && x <= a[2] && y >= a[1] && y <= a[3];
const lerp = (a, b, k) => a + (b - a) * k;

// ---------- 준비: 색 번호, 부분 나누기, 숨쉬기 경계 ----------
// 부분 번호: 1 다리, 2 몸통, 3 머리, 4 앞팔(무기), 5 뒷팔
function rigPrep(rig, g) {
  const N = g.length, pal = [null], idx = {};
  const src = new Int16Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const c = g[y][x]; if (!c) continue;
    if (idx[c] == null) { idx[c] = pal.length; pal.push(c); }
    src[y * N + x] = idx[c];
  }
  const P = { rig, N, pal, idx, src };
  P.color = h => { if (idx[h] == null) { idx[h] = pal.length; pal.push(h); } return idx[h]; };
  P.set = list => { const u = new Uint8Array(512); for (const c of list || []) if (idx[c] != null) u[idx[c]] = 1; return u; };
  // 그림 테두리
  let x0 = N, y0 = N, x1 = -1, y1 = -1;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (src[y * N + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  P.box = [x0, y0, x1, y1];
  // 숨쉬기 경계: 적힌 높이 근처에서 위아래 줄이 가장 비슷한 줄 (한 줄 빠지거나 겹쳐도 티가 안 나게)
  const seam = y => {
    if (y == null) return null;
    let best = y, bs = -1;
    for (let v = y - 3; v <= y + 3; v++) {
      if (v < 1 || v >= N) continue;
      let same = 0, any = 0;
      for (let x = 0; x < N; x++) { const a = src[v * N + x], b = src[(v - 1) * N + x]; if (a || b) { any++; if (a === b) same++; } }
      const sc = any ? same / any - Math.abs(v - y) * 0.02 : -1;
      if (sc > bs) { bs = sc; best = v; }
    }
    return best;
  };
  P.neck = seam(rig.neck); P.hip = rig.kind === 'float' ? null : seam(rig.hip);
  // 부분 나누기
  const own = new Uint8Array(N * N);
  const flood = (arm, k) => {
    if (!arm) return;
    const b = arm.box || [0, 0, N - 1, N - 1], st = [];
    for (let [sx, sy] of arm.seeds || [arm.seed]) {
      if (!src[sy * N + sx]) {                                // 빈 칸이면 box 안에서 가장 가까운 칠해진 칸으로
        let best = null;
        for (let r = 1; r <= 6 && !best; r++) for (let v = sy - r; v <= sy + r; v++) for (let u = sx - r; u <= sx + r; u++) {
          if (u < b[0] || v < b[1] || u > b[2] || v > b[3] || !src[v * N + u]) continue;
          const d = Math.hypot(u - sx, v - sy); if (!best || d < best[2]) best = [u, v, d];
        }
        if (!best) continue; [sx, sy] = best;
      }
      const i = sy * N + sx; if (!own[i]) { own[i] = k; st.push([sx, sy]); }
    }
    while (st.length) {
      const [x, y] = st.pop();
      for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {   // 대각선도 이음 (가는 지팡이·바늘)
        const u = x + a, v = y + c;
        if (u < b[0] || v < b[1] || u > b[2] || v > b[3]) continue;
        const i = v * N + u; if (!own[i] && src[i]) { own[i] = k; st.push([u, v]); }
      }
    }
  };
  flood(rig.arm, 4); flood(rig.arm2, 5);
  const hb = rig.head;                                        // 옆으로 긴 짐승: 머리를 높이 대신 영역으로 (앞쪽 = 왼쪽)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x; if (!src[i] || own[i]) continue;
    own[i] = P.hip != null && y >= P.hip ? 1 : hb ? (animIn(hb, x, y) ? 3 : 2) : P.neck != null && y < P.neck ? 3 : 2;
  }
  const L = {};
  for (let k = 1; k <= 5; k++) { L[k] = new Int16Array(N * N); for (let i = 0; i < N * N; i++) if (own[i] === k) L[k][i] = src[i]; }
  // 가려진 곳 채우기: 아래 부분의 맨 윗줄을 위 부분 밑으로 몇 줄 늘려 둠 (부분이 벌어져도 빈틈이 안 보이게)
  const under = (lo, hi, n) => {
    for (let x = 0; x < N; x++) {
      let r = -1; for (let y = 0; y < N; y++) if (L[lo][y * N + x]) { r = y; break; }
      if (r < 1 || own[(r - 1) * N + x] !== hi) continue;
      const c = L[lo][r * N + x];
      for (let d = 1; d <= n && r - d >= 0; d++) if (own[(r - d) * N + x] === hi) L[lo][(r - d) * N + x] = c; else break;
    }
  };
  under(2, 3, 4); under(1, 2, 4);
  P.own = own; P.L = L;
  // 앞팔 회전 준비 (필요할 때만 8배 그림을 만듦)
  P.arm8 = null;
  P.pivot = rig.arm && rig.arm.pivot ? [rig.arm.pivot[0] + 0.5, rig.arm.pivot[1] + 0.5] : null;
  P.tip = rig.arm && rig.arm.tip ? rig.arm.tip : null;
  // 흔들기 색 무리
  P.sway = (rig.sway || []).map(w => {
    let mk;
    if (w.pick) mk = P.set(w.pick.map(([x, y]) => g[y] && g[y][x]).filter(Boolean));     // 그림의 칸 위치로 색 고르기
    else if (w.colors) mk = P.set(w.colors);
    else { mk = new Uint8Array(512); for (let y = w.at[1]; y <= w.at[3]; y++) for (let x = w.at[0]; x <= w.at[2]; x++) if (x >= 0 && y >= 0 && x < N && y < N && src[y * N + x]) mk[src[y * N + x]] = 1; }
    return { ...w, mk };
  });
  // 숨쉬기 패턴 (12칸 주기): 몸통은 6~11에 1칸 내려가고, 머리는 한 박자 늦게
  P.breath = rig.breath === 0 ? [0] : [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1];
  P.headB = rig.breath === 0 ? [0] : [1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1];
  P.bob = rig.kind === 'float' ? (rig.bob || [0, 0, 0, -1, -1, -1, -2, -2, -2, -1, -1, -1]) : null;
  return P;
}

// ---------- 대기 프레임 (칸마다 색 번호, N×N) ----------
function idleFrame(P, f) {
  const { N, src, rig } = P, g0 = (x, y) => P.pal[src[y * N + x]];
  const at = (x, y) => (y >= 0 && y < N && x >= 0 && x < N ? src[y * N + x] : 0);
  const fr = new Int16Array(N * N);
  const bob = P.bob ? animPat(P.bob, f) : 0, b = animPat(P.breath, f), hb = animPat(P.headB, f);
  const sw = P.sway.map(w => {
    const span = Math.max(1, w.at[3] - w.at[1]), dx = new Int8Array(N), amp = w.amp || [1, 1];
    for (let y = w.at[1]; y <= w.at[3]; y++) if (y >= 0 && y < N) dx[y] = Math.round(lerp(amp[0], amp[1], (y - w.at[1]) / span) * Math.sin(2 * Math.PI * f / (w.per || 6) + y * (w.k == null ? 0.35 : w.k) + (w.ph || 0)));
    return dx;
  });
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let sx = x, sy = y - bob;
    if (P.hip == null || sy < P.hip) sy -= (P.neck != null && sy < P.neck) ? hb : b;
    let c = at(sx, sy);
    for (let i = 0; i < P.sway.length; i++) {
      const w = P.sway[i]; if (!animIn(w.at, x, y)) continue;
      if (c && !w.mk[c]) break;
      const edge = w.edge == null ? 2 : w.edge;
      if (edge && c) { let e = false; for (let d = 1; d <= edge && !e; d++) e = !at(sx - d, sy) || !at(sx + d, sy); if (!e) break; }
      const dy = w.dy ? animPat(w.dy, f) : 0, c2 = at(sx - sw[i][y], sy - dy);
      if (!c2 || w.mk[c2]) c = c2;
      break;
    }
    fr[y * N + x] = c;
  }
  const e = rig.eyes;
  if (e && (f === 30 || f === 31)) {
    const from = P.set(e.from || (e.pick || []).map(([x, y]) => g0(x, y))), to = P.color(e.to), d = bob + (P.neck != null && e.at[1] < P.neck ? hb : b);
    for (let y = e.at[1] + d; y <= e.at[3] + d; y++) for (let x = e.at[0]; x <= e.at[2]; x++) if (y >= 0 && y < N && from[fr[y * N + x]]) fr[y * N + x] = to;
  }
  return fr;
}

// ---------- 동작 자세 → 무대 프레임 (MOT.W × MOT.H, 색 번호) ----------
function s2x(a, w, h) {   // Scale2x(EPX): 도트 윤곽을 살린 2배 확대
  const W = w * 2, o = new Int16Array(W * h * 2);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = a[y * w + x], A = y > 0 ? a[(y - 1) * w + x] : p, B = x < w - 1 ? a[y * w + x + 1] : p, C = x > 0 ? a[y * w + x - 1] : p, D = y < h - 1 ? a[(y + 1) * w + x] : p;
    o[2 * y * W + 2 * x] = C === A && C !== D && A !== B ? A : p;
    o[2 * y * W + 2 * x + 1] = A === B && A !== C && B !== D ? B : p;
    o[(2 * y + 1) * W + 2 * x] = D === C && D !== B && C !== A ? C : p;
    o[(2 * y + 1) * W + 2 * x + 1] = B === D && B !== A && D !== C ? D : p;
  }
  return o;
}
const up8 = (a, w, h) => s2x(s2x(s2x(a, w, h), w * 2, h * 2), w * 4, h * 4);
// 8배 그림 a8(w×h 원본 크기)을 piv 기준 deg(시계 방향 +)만큼 돌려 out 에 찍기. 원본 (0,0)이 무대 (dx,dy)
function stampRot(out, a8, w, h, deg, piv, dx, dy, box) {
  const t = -deg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), W8 = w * 8, H8 = h * 8;
  const [bx0, by0, bx1, by1] = box || [0, 0, MOT.W - 1, MOT.H - 1];
  for (let y = Math.max(0, by0); y <= Math.min(MOT.H - 1, by1); y++) for (let x = Math.max(0, bx0); x <= Math.min(MOT.W - 1, bx1); x++) {
    const px = x + 0.5 - dx - piv[0], py = y + 0.5 - dy - piv[1];
    const u = Math.floor((c * px - s * py + piv[0]) * 8), v = Math.floor((s * px + c * py + piv[1]) * 8);
    if (u < 0 || v < 0 || u >= W8 || v >= H8) continue;
    const k = a8[v * W8 + u]; if (k) out[y * MOT.W + x] = k;
  }
}
function stamp(out, a, N, dx, dy) {
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = a[y * N + x]; if (!k) continue;
    const u = x + dx, v = y + dy; if (u >= 0 && v >= 0 && u < MOT.W && v < MOT.H) out[v * MOT.W + u] = k;
  }
}
// 돌린 팔 끝 위치 (무대 좌표)
function armTip(P, deg, o) {
  const t = deg * Math.PI / 180, rx = P.tip[0] + 0.5 - P.pivot[0], ry = P.tip[1] + 0.5 - P.pivot[1];
  return [P.pivot[0] + Math.cos(t) * rx - Math.sin(t) * ry + o[0], P.pivot[1] + Math.sin(t) * rx + Math.cos(t) * ry + o[1]];
}
function pose(P, q) {
  const { N, L } = P, out = new Int16Array(MOT.W * MOT.H), g = q.g || [0, 0], p = q.p || {};
  const o = k => { const d = p[k] || [0, 0]; return [MOT.OX + g[0] + d[0], MOT.OY + g[1] + d[1]]; };
  const a = o(4);
  const arm = () => {
    if (q.arm && P.pivot) {
      if (!P.arm8) P.arm8 = up8(L[4], N, N);
      const r = Math.hypot(P.box[2] - P.box[0], P.box[3] - P.box[1]);
      stampRot(out, P.arm8, N, N, q.arm, P.pivot, a[0], a[1], [Math.floor(a[0] + P.pivot[0] - r), Math.floor(a[1] + P.pivot[1] - r), Math.ceil(a[0] + P.pivot[0] + r), Math.ceil(a[1] + P.pivot[1] + r)]);
    } else stamp(out, L[4], N, a[0], a[1]);
  };
  const back = (q.arm || 0) > 5 && !q.front && !(P.rig.arm && P.rig.arm.front);   // 뒤로 젖힌 팔은 머리 뒤에 (arm.front 면 늘 앞)
  stamp(out, L[5], N, ...o(5)); stamp(out, L[1], N, ...o(1)); stamp(out, L[2], N, ...o(2));
  if (back) arm(); stamp(out, L[3], N, ...o(3)); if (!back) arm();
  if (q.slash && P.pivot) slashFx(P, out, q.slash, a);
  if (q.star) starFx(P, out, q.star);
  if (q.dust) dustFx(P, out, q.dust, g);
  if (q.glint) { const tp = P.tip && P.pivot ? armTip(P, q.arm || 0, a) : [MOT.OX + g[0] + (P.box[0] + P.box[2]) / 2, MOT.OY + g[1] + P.box[1] + 2]; glintFx(P, out, [Math.round(tp[0]), Math.round(tp[1]), q.glint]); }
  if (q.bright) recolor(P, out, 1 + 0.08 * q.bright, 0.05 * q.bright);
  if (q.white) { const w = P.color('#ffffff'); for (let i = 0; i < out.length; i++) if (out[i]) out[i] = w; }
  return out;
}
// 색을 밝게/어둡게 (k: 곱, add: 흰색 쪽으로) — 팔레트 단위로 한 번만 계산
function recolor(P, out, k, add) {
  const memo = {};
  const f = v => {
    if (memo[v] != null) return memo[v];
    const h = P.pal[v], r = parseInt(h.slice(1, 3), 16), gg = parseInt(h.slice(3, 5), 16), b = parseInt(h.slice(5, 7), 16);
    const m = c => Math.max(0, Math.min(255, Math.round(c * k + (255 - c) * Math.max(0, add))));
    return (memo[v] = P.color('#' + [m(r), m(gg), m(b)].map(c => c.toString(16).padStart(2, '0')).join('')));
  };
  for (let i = 0; i < out.length; i++) if (out[i]) out[i] = f(out[i]);
}
// 칼 궤적: 어깨 기준 각도 a0→a1 사이, 끝으로 갈수록 두껍게. 바깥은 흰색, 안쪽은 노랑, 꼬리는 주황
function slashFx(P, out, [a0, a1, r0, r1], o) {
  const W = P.color('#ffffff'), Y = P.color('#ffe28a'), O = P.color('#ffb347'), cx = P.pivot[0] + o[0], cy = P.pivot[1] + o[1];
  const lo = Math.min(a0, a1), hi = Math.max(a0, a1);
  for (let y = Math.max(0, Math.floor(cy - r1)); y <= Math.min(MOT.H - 1, Math.ceil(cy + r1)); y++) for (let x = Math.max(0, Math.floor(cx - r1)); x <= Math.min(MOT.W - 1, Math.ceil(cx + r1)); x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, r = Math.hypot(dx, dy); if (r < r0 || r > r1) continue;
    let a = Math.atan2(dy, dx) * 180 / Math.PI; while (a < lo) a += 360; while (a > hi) a -= 360; if (a < lo) continue;
    const k = (a - lo) / (hi - lo || 1), lead = a1 < a0 ? 1 - k : k, w = Math.max(1, (r1 - r0) * Math.pow(lead, 0.9));
    if (r < r1 - w || out[y * MOT.W + x]) continue;
    out[y * MOT.W + x] = lead < 0.25 ? O : r > r1 - Math.max(1, w * 0.45) ? W : Y;
  }
}
// 충격 별: [x, y, 크기] 무대 좌표
function starFx(P, out, [x, y, r]) {
  const W = P.color('#ffffff'), Y = P.color('#ffe28a');
  for (let d = -r; d <= r; d++) for (const [u, v] of [[x + d, y], [x, y + d], [x + Math.round(d * 0.7), y + Math.round(d * 0.7)], [x + Math.round(d * 0.7), y - Math.round(d * 0.7)]]) {
    if (u < 0 || v < 0 || u >= MOT.W || v >= MOT.H) continue;
    out[v * MOT.W + u] = Math.abs(d) <= r / 2 ? W : Y;
  }
}
// 먼지: 발 양옆에 점 구름 (k: 0~3 퍼짐 정도)
function dustFx(P, out, k, g) {
  const D = P.color('#8a8070'), Lc = P.color('#c8bca4'), y = MOT.OY + g[1] + P.box[3] - 1;
  const xs = [MOT.OX + g[0] + P.box[0] - 2 - k * 3, MOT.OX + g[0] + P.box[2] + 2 + k * 3];
  for (const cx of xs) for (let i = 0; i < 2; i++) {
    const r = Math.max(1, 3 - Math.abs(k - 1) + i), cy = y - i * 3 - k;
    for (let v = cy - r; v <= cy + r; v++) for (let u = cx - r + i * 3 * Math.sign(cx - MOT.OX - 48); u <= cx + r + i * 3 * Math.sign(cx - MOT.OX - 48); u++) {
      if (u < 0 || v < 0 || u >= MOT.W || v >= MOT.H || out[v * MOT.W + u]) continue;
      const d = Math.hypot(u - cx - i * 3 * Math.sign(cx - MOT.OX - 48), v - cy); if (d > r + 0.3) continue;
      out[v * MOT.W + u] = d > r - 1.1 ? D : Lc;
    }
  }
}
function glintFx(P, out, [x, y, r]) {
  const W = P.color('#ffffff'), Y = P.color('#fff3b0');
  for (let d = -r; d <= r; d++) { const c = Math.abs(d) <= 1 ? W : Y; for (const [u, v] of [[x + d, y], [x, y + d]]) if (u >= 0 && v >= 0 && u < MOT.W && v < MOT.H) out[v * MOT.W + u] = c; }
}
// 통째로 돌리기 (쓰러짐): 그림이 있는 칸만 잘라 8배로 키워서 piv 기준으로
function rotAll(P, img, deg, piv, memo) {   // memo: 같은 자세면 잘라 키운 그림을 다시 씀
  if (!memo || !memo.a8) {
    let x0 = MOT.W, y0 = MOT.H, x1 = -1, y1 = -1;
    for (let y = 0; y < MOT.H; y++) for (let x = 0; x < MOT.W; x++) if (img[y * MOT.W + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return img;
    const w = x1 - x0 + 1, h = y1 - y0 + 1, a = new Int16Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a[y * w + x] = img[(y + y0) * MOT.W + x + x0];
    memo = Object.assign(memo || {}, { a8: up8(a, w, h), w, h, x0, y0 });
  }
  const { a8, w, h, x0, y0 } = memo, out = new Int16Array(MOT.W * MOT.H);
  stampRot(out, a8, w, h, deg, [piv[0] - x0, piv[1] - y0], x0, y0);
  return out;
}
// 바이어 점 무늬로 사라지기 (lv 0~16) + 어둡게
function fadeOut(out, lv) { for (let i = 0; i < out.length; i++) if (out[i] && MOT_BAYER[((Math.floor(i / MOT.W) & 3) << 2) | (i % MOT.W & 3)] < lv) out[i] = 0; }

// ---------- 동작 정의: 몸 종류·공격 방식에 맞춰 자세 목록을 만듦 ----------
// 부분 번호 p: 1 다리, 2 몸통, 3 머리, 4 앞팔, 5 뒷팔. g: 통째 이동. 앞쪽 = 왼쪽(−x)
const UP = { 2: [0, -1], 3: [0, -1], 4: [0, -1], 5: [0, -1] };
const DOWN = n => ({ 2: [0, n], 3: [0, n], 4: [0, n], 5: [0, n] });
function motionPoses(P, name) {
  const r = P.rig, kind = r.kind || 'biped', atk = r.atk || 'lunge', canSwing = atk === 'swing' && P.pivot && P.tip;
  const sw = r.swing || [35, -100];
  const base = canSwing ? Math.atan2(P.tip[1] + 0.5 - P.pivot[1], P.tip[0] + 0.5 - P.pivot[0]) * 180 / Math.PI : 0, tipAng = d => base + d;   // 이어지는 각도(−180/180에서 안 끊김)
  const reach = canSwing ? Math.hypot(P.tip[0] - P.pivot[0], P.tip[1] - P.pivot[1]) : 0;
  const arc = (d0, d1) => [tipAng(d0), tipAng(d1), Math.max(4, reach - 12), reach + 3];
  const lean = n => ({ 3: [-n, 0], 2: [-Math.round(n / 2), 0], 4: [-n, 0] });
  if (name === 'attack') {
    if (canSwing) {
      const W = sw[0], S = sw[1], at = k => Math.round(lerp(W, S, k));
      return { ms: 70, hit: 4, f: [
        { p: { 3: [1, 1], 2: [1, 1], 5: [1, 1] }, arm: Math.round(W * 0.5) },
        { p: { 3: [2, 1], 2: [1, 1], 5: [1, 1], 4: [1, 0] }, arm: W },
        { g: [-3, 0], p: { 3: [-1, 0] }, arm: at(0.35), slash: arc(W, at(0.35)) },
        { g: [-7, 0], p: { 3: [-2, 0], 2: [-1, 0], 4: [-1, 0] }, arm: at(0.75), slash: arc(W * 0.8, at(0.75)) },
        { g: [-9, 0], p: { 3: [-3, 1], 2: [-1, 1], 4: [-2, 1], 5: [-1, 0] }, arm: S, slash: arc(at(0.35), S) },
        { g: [-9, 0], p: { 3: [-3, 1], 2: [-1, 1], 4: [-2, 1], 5: [-1, 0] }, arm: S - 5, slash: arc(at(0.75), S - 5) },
        { g: [-8, 0], p: { 3: [-2, 1], 2: [-1, 1], 4: [-1, 1] }, arm: S },
        { g: [-5, 0], p: { 3: [-1, 0], 4: [-1, 0] }, arm: Math.round(S * 0.6) },
        { g: [-2, 0], arm: Math.round(S * 0.25) }, { arm: Math.round(S * 0.05) }, {}] };
    }
    if (atk === 'thrust') {
      const fx = MOT.OX + P.box[0] - 12, fy = MOT.OY + Math.round((P.box[1] + P.box[3]) / 2);
      return { ms: 70, hit: 3, f: [
        { p: { 3: [1, 0], 2: [1, 0], 4: [2, 0] } },
        { p: { 3: [2, 0], 2: [1, 0], 4: [3, 0] } },
        { g: [-5, 0], p: { 3: [-1, 0], 4: [-4, 0] } },
        { g: [-10, 0], p: { 3: [-2, 0], 2: [-1, 0], 4: [-7, 0] }, star: [fx - 4, fy, 4] },
        { g: [-10, 0], p: { 3: [-2, 0], 2: [-1, 0], 4: [-7, 0] }, star: [fx - 4, fy, 6] },
        { g: [-8, 0], p: { 3: [-1, 0], 4: [-5, 0] } }, { g: [-5, 0], p: { 4: [-2, 0] } }, { g: [-2, 0] }, {}] };
    }
    if (atk === 'peck') {
      return { ms: 70, hit: 3, f: [
        { p: { 3: [2, -1] } }, { p: { 3: [3, -2], 2: [1, 0] } },
        { g: [-6, 0], p: { 3: [-3, 2], 2: [-1, 0] } }, { g: [-10, 0], p: { 3: [-6, 4], 2: [-2, 1] }, star: [MOT.OX + P.box[0] - 14, MOT.OY + (P.neck || 40) + 2, 4] },
        { g: [-10, 0], p: { 3: [-6, 4], 2: [-2, 1] } }, { g: [-8, 0], p: { 3: [-3, 2] } }, { g: [-4, 0], p: { 3: [-1, 1] } }, { g: [-1, 0] }, {}] };
    }
    if (atk === 'slam') {
      return { ms: 70, hit: 4, f: [
        { p: DOWN(2) }, { p: DOWN(3) },
        { g: [-3, -6], p: { 1: [0, 2], 3: [0, -1] } }, { g: [-6, -10], p: { 1: [0, 3], 3: [0, -2] } },
        { g: [-9, 0], p: DOWN(3), dust: 0 }, { g: [-9, 0], p: DOWN(2), dust: 1 }, { g: [-8, 0], p: DOWN(1), dust: 2 },
        { g: [-5, 0], dust: 3 }, { g: [-2, 0] }, {}] };
    }
    if (atk === 'cast') return motionPoses(P, 'cast');
    // lunge (몸통 돌진). 네 발 짐승은 살짝 뛰어오르며
    const hop = kind === 'quad' ? [0, -3, -5, -2, 0] : [0, 0, 0, 0, 0];
    return { ms: 70, hit: 3, f: [
      { p: { 3: [2, 0], 2: [1, 0] } }, { p: { 3: [3, 1], 2: [1, 1], 4: [1, 1] } },
      { g: [-6, hop[1]], p: lean(1) }, { g: [-12, hop[2]], p: lean(3), star: [MOT.OX + P.box[0] - 16, MOT.OY + Math.round(lerp(P.box[1], P.box[3], 0.4)), 4] },
      { g: [-14, hop[3]], p: lean(3) }, { g: [-11, 0], p: lean(2) }, { g: [-7, 0], p: lean(1) }, { g: [-3, 0] }, {}] };
  }
  if (name === 'cast') {
    return { ms: 80, hit: 3, f: [
      { p: DOWN(1) }, { p: DOWN(2), bright: 1 },
      { g: [0, -2], p: { 1: [0, 2], 3: [0, -1] }, arm: canSwing ? 10 : 0, bright: 2 },
      { g: [0, -2], p: { 1: [0, 2], 3: [0, -1] }, arm: canSwing ? 12 : 0, bright: 2 },
      { g: [0, -2], p: { 1: [0, 2], 3: [0, -1] }, arm: canSwing ? 12 : 0, bright: 1 },
      { g: [0, -1], p: { 1: [0, 1] }, arm: canSwing ? 6 : 0, bright: 1 }, {}] };
  }
  if (name === 'hit') {
    const a = canSwing ? 15 : 0;
    return { ms: 60, f: [
      { white: 1, g: [3, 0], p: { 3: [2, 0] }, arm: a }, { g: [5, 0], p: { 3: [3, 0], 2: [1, 0] }, arm: a + 5 },
      { white: 1, g: [4, 0], p: { 3: [3, 0], 2: [1, 0] }, arm: a + 5 }, { g: [3, 0], p: { 3: [2, 0] }, arm: a },
      { g: [2, 0], p: { 3: [1, 0] }, arm: Math.round(a * 0.6) }, { g: [1, 0] }, {}] };
  }
  if (name === 'faint') {
    const a = canSwing ? 30 : 0;
    if (kind === 'float') return { ms: 70, f: [
      { white: 1, g: [3, 0], p: { 3: [2, 0] } }, { g: [5, 1], p: { 3: [3, 1] }, dim: 1 }, { g: [6, 4], p: { 3: [3, 2] }, dim: 1 },
      { g: [6, 8], dim: 2, fade: 3 }, { g: [6, 12], dim: 2, fade: 6 }, { g: [6, 16], dim: 3, fade: 10 }, { g: [6, 19], dim: 3, fade: 14 }, { g: [6, 21], dim: 3, fade: 16 }] };
    if (kind === 'quad') return { ms: 70, f: [                 // 네 발 짐승: 다리가 풀리며 주저앉고 옆으로 기울어짐
      { white: 1, g: [3, 0], p: { 3: [2, 0] } }, { g: [5, 0], p: { 3: [3, 1], 2: [1, 1] }, dim: 1 },
      { g: [6, 0], p: { 3: [3, 3], 2: [1, 3], 4: [0, 3], 5: [0, 3] }, dim: 1 }, { g: [6, 0], p: { 3: [3, 6], 2: [1, 6], 4: [0, 6], 5: [0, 6], 1: [0, 1] }, dim: 2, rot: 8 },
      { g: [6, 0], p: { 3: [2, 8], 2: [1, 7], 4: [0, 7], 5: [0, 7], 1: [0, 2] }, dim: 2, rot: 14 }, { g: [6, 0], p: { 3: [2, 9], 2: [1, 8], 4: [0, 8], 5: [0, 8], 1: [0, 2] }, dim: 3, rot: 16 },
      { g: [6, 0], p: { 3: [2, 9], 2: [1, 8], 4: [0, 8], 5: [0, 8], 1: [0, 2] }, dim: 3, rot: 16, fade: 5 }, { g: [6, 0], p: { 3: [2, 9], 2: [1, 8], 4: [0, 8], 5: [0, 8], 1: [0, 2] }, dim: 3, rot: 16, fade: 10 },
      { g: [6, 0], p: { 3: [2, 9], 2: [1, 8], 4: [0, 8], 5: [0, 8], 1: [0, 2] }, dim: 3, rot: 16, fade: 14 }, { g: [6, 0], dim: 3, rot: 16, fade: 16 }] };
    const st = { 3: [2, 3], 2: [1, 3], 4: [0, 2], 5: [0, 1] };
    return { ms: 70, f: [
      { white: 1, g: [3, 0], p: { 3: [2, 0] }, arm: a / 2 }, { g: [5, 0], p: { 3: [3, 1], 2: [1, 1] }, arm: a, dim: 1 },
      { g: [6, 0], p: st, arm: a, dim: 1, rot: 25 }, { g: [6, 0], p: st, arm: a, dim: 2, rot: 55 }, { g: [6, 0], p: st, arm: a, dim: 2, rot: 80 },
      { g: [6, -2], p: st, arm: a, dim: 3, rot: 90 }, { g: [6, 0], p: st, arm: a, dim: 3, rot: 90, fade: 5 }, { g: [6, 0], p: st, arm: a, dim: 3, rot: 90, fade: 10 },
      { g: [6, 0], p: st, arm: a, dim: 3, rot: 90, fade: 14 }, { g: [6, 0], p: st, arm: a, dim: 3, rot: 90, fade: 16 }] };
  }
  if (name === 'win') {
    const a = canSwing ? Math.max(15, Math.round(sw[0] * 0.8)) : 0, fr = canSwing ? 1 : 0;
    return { ms: 80, f: [
      { p: DOWN(2) }, { g: [0, -6], p: { 1: [0, 2] }, arm: Math.round(a / 2), front: fr }, { g: [0, -9], p: { 1: [0, -1] }, arm: a, front: fr, bright: 1 },
      { g: [0, -6], p: { 1: [0, 1] }, arm: a, front: fr, bright: 1 }, { p: DOWN(2), arm: a, front: fr },
      { arm: a, front: fr, glint: 3 }, { arm: a, front: fr, glint: 5 }, { arm: a, front: fr, glint: 2 }, { arm: a, front: fr },
      { arm: Math.round(a * 0.6), front: fr }, { arm: Math.round(a * 0.2), front: fr }, {}] };
  }
  return null;
}
// 동작 한 개: 프레임을 한 장씩 만들 수 있게 (frame(i)). 쓰러짐처럼 같은 자세를 돌리기만 하는 프레임은 8배 그림을 한 번만 만들어요
function motionPlan(P, name) {
  const M = motionPoses(P, name); if (!M) return null;
  // 쓰러질 때: 뒤쪽 발끝 기준으로 돌려서(땅 밑으로 안 꺼지게) 누운 만큼 앞으로 당겨 무대 안에 둠
  const pivF = [MOT.OX + P.box[2] + 1, MOT.OY + P.box[3] + 1], slide = Math.max(0, MOT.OX + P.box[2] + (P.box[3] - P.box[1]) - MOT.W + 6);
  const big = {};
  const frame = i => {
    const q = M.f[i];
    let img = pose(P, q);
    if (q.rot) {
      const g = q.g || [0, 0], sl = Math.round(slide * Math.sin(q.rot * Math.PI / 180));
      const key = JSON.stringify({ ...q, rot: 0, dim: 0, fade: 0 });
      img = rotAll(P, img, q.rot, [pivF[0] + g[0], pivF[1] + g[1]], big[key] || (big[key] = {}));
      if (sl) { const o = new Int16Array(img.length); for (let y = 0; y < MOT.H; y++) for (let x = sl; x < MOT.W; x++) o[y * MOT.W + x - sl] = img[y * MOT.W + x]; img = o; }
    }
    if (q.dim) recolor(P, img, 1 - 0.16 * q.dim, 0);
    if (q.fade) fadeOut(img, q.fade);
    return img;
  };
  return { ms: M.ms, hit: M.hit || 0, n: M.f.length, frame };
}
// 동작 한 개의 프레임들 (색 번호 배열 목록)
function motionFrames(P, name) {
  const M = motionPlan(P, name); if (!M) return null;
  return { ms: M.ms, hit: M.hit, frames: Array.from({ length: M.n }, (_, i) => M.frame(i)) };
}
if (typeof module !== 'undefined') module.exports = { MOT, IDLE_LEN, IDLE_MS, rigPrep, idleFrame, motionPoses, motionPlan, motionFrames, pose };
