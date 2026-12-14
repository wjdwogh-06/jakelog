// ---------- 캐릭터 움직임 (대기·공격·기술·맞기·쓰러짐·승리) ----------
// 그림을 늘리거나 반 칸 옮기지 않아요. 부분을 정수 칸만큼 옮기고, 팔·다리·턱·꼬리·날개처럼 돌려야 하는 부분은
// RotSprite(그림을 8배로 매끈하게 키움 → 돌림 → 칸 가운데만 집음)로 돌려서 도트 윤곽이 끊기지 않게 해요.
// 캐릭터마다 다른 건 src/rigs.js 의 리그(몸 종류·공격/기술 방식·부위 위치…) 뿐이고, 계산은 모두 여기서.
// 화면 코드 없음 — node 로 테스트할 수 있어요(tests/anim.js).

const MOT = { W: 184, H: 140, OX: 44, OY: 36 };          // 동작 무대: 원본 96칸을 (OX, OY)에 두고 돌진·점프·쓰러짐 자리를 남김
const IDLE_LEN = 36, IDLE_MS = 100;
const MOT_BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const animPat = (v, f) => (Array.isArray(v) ? v[f % v.length] : v || 0);
const animIn = (a, x, y) => x >= a[0] && x <= a[2] && y >= a[1] && y <= a[3];
const lerp = (a, b, k) => a + (b - a) * k;
// 공격 방식 / 기술 방식 (rigs.js 의 atk / cast)
const ATK_STYLES = ['swing', 'thrust', 'claw', 'bite', 'punch', 'kick', 'whip', 'tongue', 'throw', 'bolt', 'spray', 'ram', 'rear', 'pounce', 'flip', 'slap', 'peck', 'slam', 'lunge', 'hop', 'stomp', 'charge', 'roar', 'breath', 'gaze'];
const CAST_STYLES = ['hand', 'aura', 'roar', 'sing', 'gaze', 'breath', 'vanish', 'lure', 'sleep', 'flap', 'guard', 'rain'];
// 속성별 효과 색 [가장 밝은 심, 밝은, 보통, 어두운] — 게임의 속성 색과 맞춤
const MANA = {
  fire: ['#fff4c2', '#ffb36b', '#e8603c', '#a3341f'],
  water: ['#eef9ff', '#8fd0ff', '#3d8fe0', '#245a9c'],
  leaf: ['#f0ffd8', '#a6e37a', '#4fae4a', '#2c6e33'],
  elec: ['#ffffff', '#fff08a', '#e3b627', '#9a7414'],
  metal: ['#ffffff', '#d7dde6', '#8b95a5', '#4f5866'],
  ice: ['#ffffff', '#e2f8ff', '#7fd6ea', '#3a8fb0'],
  shadow: ['#f1e8ff', '#b9a3f0', '#7a5bc7', '#46307e'],
  normal: ['#ffffff', '#fff3b0', '#ffe28a', '#ffb347'],
};
const FX_INK = '#1d1626';
// 작은 효과 그림: 숫자 = 효과 색 번호(0 심 · 1 밝은 · 2 보통 · 3 어두운), K = 테두리, . = 빈칸
const GLYPH = {
  fire: ['.2.', '212', '101', '.1.'],
  water: ['.22.', '20.2', '2..2', '.22.'],
  leaf: ['..22', '.212', '212.', '3...'],
  elec: ['..1', '.1.', '101', '.1.', '1..'],
  ice: ['..2..', '.212.', '21012', '.212.', '..2..'],
  shadow: ['.2.', '212', '232', '.3.'],
  metal: ['.1.', '101', '.1.'],
  normal: ['..1..', '..1..', '11011', '..1..', '..1..'],
  note: ['...222', '...212', '...2.2', '...2..', '...2..', '.222..', '2112..', '2222..', '.22...'],
  z: ['222222', '....22', '...22.', '..22..', '.22...', '222222'],
  jawU: ['KKKKKKKKKKKKK', 'K000K000K000K', '.K0K.K0K.K0K.', '..K...K...K..'],
};
GLYPH.jawD = [...GLYPH.jawU].reverse();
const hsh = n => { let x = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };

// ---------- 준비: 색 번호, 부분 나누기, 숨쉬기 경계 ----------
// 부분 번호: 1 다리, 2 몸통, 3 머리, 4 앞팔(무기), 5 뒷팔, 6~ 리그의 limbs(턱·발톱·다리·꼬리·날개…) 순서대로
function rigPrep(rig, g, mana) {
  const N = g.length, pal = [null], idx = {};
  const src = new Int16Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const c = g[y][x]; if (!c) continue;
    if (idx[c] == null) { idx[c] = pal.length; pal.push(c); }
    src[y * N + x] = idx[c];
  }
  const P = { rig, N, pal, idx, src, fxSet: new Set(), mana: rig.mana || mana || 'normal' };
  P.color = h => { if (idx[h] == null) { idx[h] = pal.length; pal.push(h); } return idx[h]; };
  const fxIdx = {};
  P.fxc = h => { if (fxIdx[h] == null) { fxIdx[h] = pal.length; pal.push(h); P.fxSet.add(fxIdx[h]); } return fxIdx[h]; };   // 효과 색: 몸 색과 같은 색이어도 따로 번호 (이로치여도 그대로)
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
      if (!src[sy * N + sx] || own[sy * N + sx]) {                    // 빈 칸이면 box 안에서 가장 가까운 칠해진 칸으로
        let best = null;
        for (let r = 1; r <= 6 && !best; r++) for (let v = sy - r; v <= sy + r; v++) for (let u = sx - r; u <= sx + r; u++) {
          if (u < b[0] || v < b[1] || u > b[2] || v > b[3] || !src[v * N + u] || own[v * N + u]) continue;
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
  // 부위(limbs): seed 가 있으면 이어진 칸, 없으면 box(여러 개면 boxes) 안의 칸 전부 (not 영역은 빼고, colors 면 그 색만)
  P.limb = {}; const limbs = [];
  let lid = 6;
  for (const [name, d] of Object.entries(rig.limbs || {})) {
    const id = lid++;
    if (d.seed || d.seeds) flood(d, id);
    else {
      const cs = d.colors ? P.set(d.colors) : null;
      for (const b of d.boxes || [d.box]) for (let y = Math.max(0, b[1]); y <= Math.min(N - 1, b[3]); y++) for (let x = Math.max(0, b[0]); x <= Math.min(N - 1, b[2]); x++) {
        const i = y * N + x; if (!src[i] || own[i] || (cs && !cs[src[i]]) || (d.not || []).some(a => animIn(a, x, y))) continue;
        own[i] = id;
      }
    }
    if (d.edge) {                                             // 테두리 색 칸을 1~2칸 덧붙임 (색으로 고른 부위의 윤곽)
      const es = P.set(d.edge);
      for (let it = 0; it < (d.grow || 1); it++) {
        const add = [];
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (own[y * N + x] === id) for (let v = y - 1; v <= y + 1; v++) for (let u = x - 1; u <= x + 1; u++) {
          if (u < 0 || v < 0 || u >= N || v >= N) continue; const j = v * N + u; if (src[j] && !own[j] && es[src[j]]) add.push(j);
        }
        for (const j of add) own[j] = id;
      }
    }
    const Lm = { name, id, def: d, z: d.z || 'front', a8: null, pivot: d.pivot ? [d.pivot[0] + 0.5, d.pivot[1] + 0.5] : null, tip: d.tip || null };
    P.limb[name] = Lm; limbs.push(Lm);
  }
  const hb = rig.head;                                        // 옆으로 긴 짐승: 머리를 높이 대신 영역으로 (앞쪽 = 왼쪽)
  const partAt = (x, y) => (P.hip != null && y >= P.hip ? 1 : hb ? (animIn(hb, x, y) ? 3 : 2) : P.neck != null && y < P.neck ? 3 : 2);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x; if (!src[i] || own[i]) continue;
    own[i] = partAt(x, y);
  }
  const L = {};
  for (let k = 1; k < lid; k++) { L[k] = new Int16Array(N * N); for (let i = 0; i < N * N; i++) if (own[i] === k) L[k][i] = src[i]; }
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
  // 윤곽선 색: 그림 가장자리에 가장 많이 쓰인 색 (구멍 메울 때 피함)
  const edge = {};
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const v = src[y * N + x]; if (!v) continue;
    if (x === 0 || y === 0 || x === N - 1 || y === N - 1 || !src[y * N + x - 1] || !src[y * N + x + 1] || !src[(y - 1) * N + x] || !src[(y + 1) * N + x]) edge[v] = (edge[v] || 0) + 1;
  }
  P.ink = +Object.keys(edge).sort((a, b) => edge[b] - edge[a])[0] || 0;
  // 부위: 붙어 있던 부분(parent), 돌릴 때 닿는 거리, 떨어져 나간 자리 메우기
  for (const Lm of limbs) {
    const d = Lm.def, cnt = {}; let n = 0, reach = 0;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (own[y * N + x] === Lm.id) {
      n++; const k = partAt(x, y); cnt[k] = (cnt[k] || 0) + 1;
      if (!Lm.front || x < Lm.front[0]) Lm.front = [x, y];
      if (Lm.pivot) reach = Math.max(reach, Math.hypot(x + 0.5 - Lm.pivot[0], y + 0.5 - Lm.pivot[1]));
    }
    Lm.n = n; Lm.reach = Math.ceil(reach) + 2;
    Lm.parent = d.parent || +Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0] || 2;
    if (d.fill === 0 || Lm.z === 'back' || !n) continue;
    const Lp = L[Lm.parent], mine = i => own[i] === Lm.id;
    if (d.mouth) {                                            // 턱: 위쪽 60%는 입 안(어두운 색), 맨 윗줄은 이빨
      const mc = P.color(typeof d.mouth === 'string' ? d.mouth : '#3a1622'), tc = d.teeth ? P.color(typeof d.teeth === 'string' ? d.teeth : '#f4efe4') : 0;
      for (let x = 0; x < N; x++) {
        let t = -1, b = -1; for (let y = 0; y < N; y++) if (mine(y * N + x)) { if (t < 0) t = y; b = y; }
        if (t < 0) continue;
        const span = Math.max(1, Math.round((b - t) * 0.6)), y0 = d.lid ? b - span : t, y1 = d.lid ? b : t + span;   // 윗턱·뚜껑(lid)은 아래쪽을 입 안으로
        for (let y = y0; y <= y1; y++) if (mine(y * N + x)) Lp[y * N + x] = tc && y === (d.lid ? b : t) && x % 2 ? tc : mc;
      }
      continue;
    }
    const hit = (x, y, dx, dy) => { for (let s = 1; s <= 10; s++) { const u = x + dx * s, v = y + dy * s; if (u < 0 || v < 0 || u >= N || v >= N) return false; const i = v * N + u; if (src[i] && !mine(i)) return true; } return false; };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x; if (!mine(i)) continue;
      const near = d.fillR !== 0 && (() => { for (let k = 1; k <= (d.fillR || 8); k++) { const u = x + k; if (u >= N) return false; const j = y * N + u; if (src[j] && !mine(j)) return true; if (!src[j]) return false; } return false; })();
      if (!near && (hit(x, y, -1, 0) + hit(x, y, 1, 0) + hit(x, y, 0, -1) + hit(x, y, 0, 1)) < 3) continue;   // 몸 안쪽과 몸에 붙은 쪽만 (밖으로 뻗은 끝은 비워 둠)
      let c = 0;
      for (let rr = 1; rr <= 8 && !c; rr++) for (let v = y - rr; v <= y + rr && !c; v++) for (let u = x - rr; u <= x + rr; u++) {
        if (u < 0 || v < 0 || u >= N || v >= N || (Math.abs(u - x) < rr && Math.abs(v - y) < rr)) continue;
        const j = v * N + u; if (src[j] && !mine(j) && own[j] <= 5 && src[j] !== P.ink) { c = src[j]; break; }
      }
      if (c) Lp[i] = c;
    }
  }
  P.own = own; P.L = L; P.limbs = limbs;
  // 앞팔 회전 준비 (필요할 때만 8배 그림을 만듦)
  P.arm8 = null;
  P.pivot = rig.arm && rig.arm.pivot ? [rig.arm.pivot[0] + 0.5, rig.arm.pivot[1] + 0.5] : null;
  P.tip = rig.arm && rig.arm.tip ? rig.arm.tip : null;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (own[y * N + x] === 4 && (!P.armFront || x < P.armFront[0])) P.armFront = [x, y];
  if (P.pivot && P.tip) P.armL = { name: 'arm', id: 4, parent: 4, pivot: P.pivot, tip: P.tip, n: 99 };
  // 입·눈 (리그에 없으면 머리의 가장 앞쪽 칸 근처)
  let hx = N, hy = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (own[y * N + x] === 3 && x < hx) { hx = x; hy = y; }
  if (hx === N) { hx = x0; hy = Math.round(lerp(y0, y1, 0.3)); }
  P.mouth = rig.mouth || [hx, hy + 1];
  P.eye = rig.eye || [hx + 6, hy - 3];
  let ty = N, tx = 0; for (let y = 0; y < N && ty === N; y++) for (let x = 0; x < N; x++) if (src[y * N + x]) { ty = y; tx = x; break; }
  P.top = [tx, ty];
  // 흔들기 색 무리
  P.sway = (rig.sway || []).map(w => {
    let mk;
    if (w.pick) mk = P.set(w.pick.map(([x, y]) => g[y] && g[y][x]).filter(Boolean));     // 그림의 칸 위치로 색 고르기
    else if (w.colors) mk = P.set(w.colors);
    else { mk = new Uint8Array(512); for (let y = w.at[1]; y <= w.at[3]; y++) for (let x = w.at[0]; x <= w.at[2]; x++) if (x >= 0 && y >= 0 && x < N && y < N && src[y * N + x]) mk[src[y * N + x]] = 1; }
    return { ...w, mk };
  });
  // 숨쉬기 (36칸 = 3.6초에 한 번, 1칸):
  // - 늘 '위로' 올라가요. 경계 줄이 한 줄 늘어날 뿐 가려지는(잘리는) 도트가 없어요 (예전엔 아래로 눌러서 턱·허리 줄이 가려졌어요)
  // - 두 발로 선 사람형(biped·heavy)은 머리만: 허리 줄에서 몸통을 움직이면 치마·망토·든 물건이 그 줄에서 접혀 흐물거려 보여서
  // - 네 발 짐승·새는 몸통째: 머리가 먼저 올라가고 몸통이 따라 올라갔다 먼저 내려와서 목에서도 안 겹쳐요
  // breath: 0 이면 숨쉬기 없음, 'head' 머리만, 'body' 몸통째
  const human = ['biped', 'heavy'].includes(rig.kind || 'biped'), bm = rig.breath != null ? rig.breath : human ? 'head' : 'body';
  const up = (a, b) => Array.from({ length: IDLE_LEN }, (_, i) => (i >= a && i <= b ? -1 : 0));
  P.breath = bm === 0 || bm === 'head' ? [0] : up(18, 32);
  P.headB = bm === 0 ? [0] : up(15, 34);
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
    for (let y = w.at[1]; y <= w.at[3]; y++) if (y >= 0 && y < N) dx[y] = Math.round(lerp(amp[0], amp[1], (y - w.at[1]) / span) * Math.sin(2 * Math.PI * f / (w.per || 12) + y * Math.min(0.2, w.k == null ? 0.2 : w.k) + (w.ph || 0)));   // 1.2초에 한 번, 줄마다 어긋남은 작게 (물결처럼 출렁이지 않고 같이 흔들리게)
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
// 자세 q: g 통째 이동, p 부분별 이동 {번호|부위 이름: [dx, dy]}, r 부위별 회전 {arm|부위 이름: 도}, white/bright/dust/glint
function pose(P, q) {
  const { N, L } = P, out = new Int16Array(MOT.W * MOT.H), g = q.g || [0, 0], p = q.p || {}, R = q.r || {};
  const o = k => { const d = p[k] || [0, 0]; return [MOT.OX + g[0] + d[0], MOT.OY + g[1] + d[1]]; };
  const rot = (lay, memo, deg, piv, off, reach) => {
    if (!memo.a8) memo.a8 = up8(lay, N, N);
    stampRot(out, memo.a8, N, N, deg, piv, off[0], off[1], [Math.floor(off[0] + piv[0] - reach), Math.floor(off[1] + piv[1] - reach), Math.ceil(off[0] + piv[0] + reach), Math.ceil(off[1] + piv[1] + reach)]);
  };
  const armDeg = R.arm != null ? R.arm : q.arm || 0;
  const arm = () => {
    const a = o(4);
    if (armDeg && P.pivot) {
      P.armM = P.armM || {};
      rot(L[4], P.armM, armDeg, P.pivot, a, Math.hypot(P.box[2] - P.box[0], P.box[3] - P.box[1]));
    } else stamp(out, L[4], N, a[0], a[1]);
  };
  const limb = Lm => {
    const a = o(Lm.parent), d = p[Lm.name] || [0, 0], off = [a[0] + d[0], a[1] + d[1]], deg = R[Lm.name];
    if (deg && Lm.pivot) rot(L[Lm.id], Lm, deg, Lm.pivot, off, Lm.reach); else stamp(out, L[Lm.id], N, off[0], off[1]);
  };
  const back = armDeg > 5 && !q.front && !(P.rig.arm && P.rig.arm.front);   // 뒤로 젖힌 팔은 머리 뒤에 (arm.front 면 늘 앞)
  for (const Lm of P.limbs) if (Lm.z === 'back') limb(Lm);
  stamp(out, L[5], N, ...o(5)); stamp(out, L[1], N, ...o(1)); stamp(out, L[2], N, ...o(2));
  for (const Lm of P.limbs) if (Lm.z === 'mid') limb(Lm);
  if (back) arm(); stamp(out, L[3], N, ...o(3)); if (!back) arm();
  for (const Lm of P.limbs) if (Lm.z === 'front') limb(Lm);
  if (q.dust != null) dustFx(P, out, q.dust, g);
  if (q.bright) recolor(P, out, 1 + 0.08 * q.bright, 0.05 * q.bright);
  if (q.white) { const w = P.color('#ffffff'); for (let i = 0; i < out.length; i++) if (out[i]) out[i] = w; }
  return out;
}
// 색을 밝게/어둡게 (k: 곱, add: 흰색 쪽으로) — 팔레트 단위로 한 번만 계산. 효과 색은 효과 색으로 남김
function recolor(P, out, k, add) {
  const memo = {};
  const f = v => {
    if (memo[v] != null) return memo[v];
    const h = P.pal[v], r = parseInt(h.slice(1, 3), 16), gg = parseInt(h.slice(3, 5), 16), b = parseInt(h.slice(5, 7), 16);
    const m = c => Math.max(0, Math.min(255, Math.round(c * k + (255 - c) * Math.max(0, add))));
    const hx = '#' + [m(r), m(gg), m(b)].map(c => c.toString(16).padStart(2, '0')).join('');
    return (memo[v] = P.fxSet.has(v) ? P.fxc(hx) : P.color(hx));
  };
  for (let i = 0; i < out.length; i++) if (out[i]) out[i] = f(out[i]);
}
// 먼지: 발 양옆에 점 구름 (k: 0~3 퍼짐 정도)
function dustFx(P, out, k, g) {
  const D = P.fxc('#8a8070'), Lc = P.fxc('#c8bca4'), y = MOT.OY + g[1] + P.box[3] - 1;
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
// 통째로 돌리기 (쓰러짐·재주넘기·앞발 들기): 그림이 있는 칸만 잘라 8배로 키워서 piv 기준으로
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
// 바이어 점 무늬로 사라지기 (lv 0~16)
function fadeOut(out, lv) { for (let i = 0; i < out.length; i++) if (out[i] && MOT_BAYER[((Math.floor(i / MOT.W) & 3) << 2) | (i % MOT.W & 3)] < lv) out[i] = 0; }

// ---------- 효과 그리기: q.fx = [[종류, …값], …], 좌표는 무대 칸 ----------
function motFx(P, out, list, mk, fi) {
  const m = (MANA[mk] || MANA.normal).map(h => P.fxc(h)), K = P.fxc(FX_INK), W = MOT.W, H = MOT.H;
  const ok = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const put = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (c && ok(x, y)) out[y * W + x] = c; };
  const und = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (c && ok(x, y) && !out[y * W + x]) out[y * W + x] = c; };
  const col = ch => (ch === 'K' ? K : ch === '.' ? 0 : m[+ch]);
  const glyph = (rows, x, y, under) => {
    const h = rows.length, w = rows[0].length, x0 = Math.round(x - (w - 1) / 2), y0 = Math.round(y - (h - 1) / 2);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = col(rows[j][i]); if (c) (under ? und : put)(x0 + i, y0 + j, c); }
  };
  const mana = GLYPH[mk] || GLYPH.normal;
  const body = out.slice();
  const disc = (x, y, r) => {
    for (let v = Math.floor(y - r - 1); v <= Math.ceil(y + r + 1); v++) for (let u = Math.floor(x - r - 1); u <= Math.ceil(x + r + 1); u++) {
      const d = Math.hypot(u + 0.5 - x, v + 0.5 - y);
      if (d <= r * 0.45) put(u, v, m[0]); else if (d <= r - 0.7) put(u, v, m[1]); else if (d <= r + 0.35) put(u, v, m[2]);
    }
  };
  const arcs = (x, y, r, a0, a1, th, c) => {
    for (let v = Math.floor(y - r - th); v <= Math.ceil(y + r + th); v++) for (let u = Math.floor(x - r - th); u <= Math.ceil(x + r + th); u++) {
      const d = Math.hypot(u + 0.5 - x, v + 0.5 - y); if (Math.abs(d - r) > th / 2) continue;
      let a = Math.atan2(v + 0.5 - y, u + 0.5 - x) * 180 / Math.PI; while (a < a0) a += 360; if (a > a1) continue;
      put(u, v, c != null ? c : d > r ? m[2] : m[1]);
    }
  };
  for (const e of list) {
    const t = e[0];
    if (e.some(v => typeof v === 'number' && !isFinite(v))) continue;   // 좌표가 잘못되면 그리지 않음
    if (t === 'star') {                                       // 맞는 순간 별: [x, y, 크기]
      const [, x, y, r] = e;
      for (let d = -r; d <= r; d++) for (const [u, v] of [[x + d, y], [x, y + d], [x + Math.round(d * 0.7), y + Math.round(d * 0.7)], [x + Math.round(d * 0.7), y - Math.round(d * 0.7)]]) put(u, v, Math.abs(d) <= r / 2 ? m[0] : m[1]);
    } else if (t === 'slash') {                               // 휘두른 궤적: [중심x, y, 시작각, 끝각, 안 반지름, 바깥 반지름] (끝으로 갈수록 두껍게)
      const [, cx, cy, a0, a1, r0, r1] = e, lo = Math.min(a0, a1), hi = Math.max(a0, a1);
      for (let y = Math.max(0, Math.floor(cy - r1)); y <= Math.min(H - 1, Math.ceil(cy + r1)); y++) for (let x = Math.max(0, Math.floor(cx - r1)); x <= Math.min(W - 1, Math.ceil(cx + r1)); x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy, r = Math.hypot(dx, dy); if (r < r0 || r > r1) continue;
        let a = Math.atan2(dy, dx) * 180 / Math.PI; while (a < lo) a += 360; while (a > hi) a -= 360; if (a < lo) continue;
        const k = (a - lo) / (hi - lo || 1), lead = a1 < a0 ? 1 - k : k, w = Math.max(1, (r1 - r0) * Math.pow(lead, 0.9));
        if (r < r1 - w || out[y * W + x]) continue;
        out[y * W + x] = lead < 0.25 ? m[2] : r > r1 - Math.max(1, w * 0.45) ? m[0] : m[1];
      }
    } else if (t === 'claws') {                               // 발톱 자국 세 줄: [x, y, 0~1 그어진 만큼, 길이]
      const [, x, y, k, len = 22] = e, dx = -0.55, dy = 0.83, px = 0.83, py = 0.55;
      for (let j = -1; j <= 1; j++) for (let s = -len / 2; s <= -len / 2 + k * len; s += 0.5) {
        const u = x + px * j * 5 + dx * s, v = y + py * j * 5 + dy * s, end = Math.abs(s) > len / 2 - 3;
        put(u - 1, v, m[2]); put(u, v, end ? m[1] : m[0]); if (!end) { put(u + 1, v, m[0]); put(u + 2, v, m[1]); }
      }
    } else if (t === 'chomp') {                               // 이빨 물기: [x, y, 벌린 정도]
      const [, x, y, o] = e, n = 4, tw = 5, x0 = Math.round(x - n * tw / 2), on = new Set(), tooth = [], gum = [];
      for (const sg of [-1, 1]) {
        const gy = Math.round(sg < 0 ? y - o - 5 : y + o + 5);
        for (let i = -1; i <= n * tw; i++) { gum.push([x0 + i, gy]); gum.push([x0 + i, gy + sg]); }
        for (let t = 0; t < n; t++) [5, 3, 3, 1].forEach((w, j) => { for (let i = 0; i < w; i++) tooth.push([x0 + t * tw + (tw - w) / 2 + i, gy - sg * (j + 1)]); });
      }
      for (const [u, v] of [...tooth, ...gum]) on.add(u + ',' + v);
      for (const [u, v] of [...tooth, ...gum]) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!on.has((u + a) + ',' + (v + b))) put(u + a, v + b, K);
      const gc = P.fxc('#b8485e'), tc = P.fxc('#fbf6ea');
      for (const [u, v] of gum) put(u, v, gc); for (const [u, v] of tooth) put(u, v, tc);
    } else if (t === 'orb') {                                 // 기운 덩어리: [x, y, 반지름, 꼬리 길이]
      const [, x, y, r, tr = 0] = e;
      for (let i = 1; i <= tr; i++) { const u = x + r + i * 3, v = y + (hsh(i * 7 + fi) - 0.5) * r * 1.4; glyph(i % 2 ? mana : ['2'], u, v, true); }
      disc(x, y, r);
    } else if (t === 'ring') {                                // 소리·충격 고리: [x, y, 반지름, 시작각, 끝각, 굵기]
      const [, x, y, r, a0 = 0, a1 = 360, th = 1.6] = e; arcs(x, y, r, a0, a1, th);
    } else if (t === 'spark') {                               // 반짝: [x, y, 크기]
      const [, x, y, s] = e;
      for (let d = -s; d <= s; d++) { const c = Math.abs(d) <= 1 ? m[0] : Math.abs(d) < s ? m[1] : m[2]; put(x + d, y, c); put(x, y + d, c); }
      for (let d = 1; d <= Math.floor(s / 2); d++) for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) put(x + a * d, y + b * d, m[1]);
    } else if (t === 'circle') {                              // 마법진: [x, y, 가로 반지름, 세로 반지름, 돌기, 0~1 그려진 만큼]
      const [, x, y, rx, ry, ph, k = 1] = e;
      for (let a = 0; a < 360 * k; a += 2) {
        const s = Math.sin(a * Math.PI / 180), u = x + rx * Math.cos(a * Math.PI / 180), v = y + ry * s;
        if ((Math.floor(a / 24) + ph) % 4 === 3) continue;
        (s > 0 ? put : und)(u, v, s > 0 ? m[1] : m[2]);
        const u2 = x + rx * 0.62 * Math.cos(a * Math.PI / 180 + ph * 0.3), v2 = y + ry * 0.62 * Math.sin(a * Math.PI / 180 + ph * 0.3);
        if (a % 6 === 0) (s > 0 ? put : und)(u2, v2, m[2]);
      }
    } else if (t === 'parts') {                               // 피어오르는 알갱이: [x0, y0, x1, y1, 개수, 올라간 정도, 모양]
      const [, x0, y0, x1, y1, n, rise, sh] = e, hh = Math.max(1, y1 - y0), gl = sh ? GLYPH[sh] : mana;
      for (let i = 0; i < n; i++) {
        const u = x0 + hsh(i * 13 + 1) * (x1 - x0), v = y1 - ((hsh(i * 13 + 2) * hh + rise * (0.6 + hsh(i * 13 + 3) * 0.8)) % hh);
        glyph(i % 3 === 2 ? ['1'] : gl, u + Math.round(Math.sin(rise * 0.4 + i) * 1.5), v);
      }
    } else if (t === 'aura') {                                // 몸 둘레 빛: [세기 1~2]
      const lv = e[1] || 1, c1 = fi % 2 ? m[1] : m[2];
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const i = y * W + x; if (body[i] || out[i]) continue;
        if (body[i - 1] || body[i + 1] || body[i - W] || body[i + W]) out[i] = c1;
        else if (lv > 1 && (body[i - 2] || body[i + 2] || body[i - 2 * W] || body[i + 2 * W]) && (x + y + fi) % 2) out[i] = m[3];
      }
    } else if (t === 'beam') {                                // 눈빛·광선: [x0, y, x1, 굵기]
      const [, x0, y, x1, w] = e;
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let d = -w; d <= w; d++) put(x, y + d, Math.abs(d) === 0 ? m[0] : Math.abs(d) < w ? m[1] : m[2]);
    } else if (t === 'cone') {                                // 입김·물줄기: [x, y, 길이, 퍼짐, 개수, 굵은 줄기]
      const [, x, y, len, sp, n, core] = e;
      if (core) for (let s = 0; s <= len * 0.85; s++) { const w = 1 + Math.floor(s / 14), v = y + Math.round(Math.sin((s + fi * 5) * 0.35)); for (let d = -w; d <= w; d++) put(x - s, v + d, Math.abs(d) < w ? m[0] : m[1]); }
      for (let i = 0; i < n; i++) {
        const k = ((i * 0.618 + fi * 0.13) % 1), s = k * len, off = (hsh(i * 5 + fi) - 0.5) * 2 * s * sp;
        glyph(i % 4 === 3 ? ['1'] : mana, x - s, y + off);
      }
    } else if (t === 'speed') {                               // 속도선 (몸 뒤): [x0, y0, x1, y1, 개수]
      const [, x0, y0, x1, y1, n] = e;
      for (let i = 0; i < n; i++) { const v = Math.round(y0 + (i + 0.5) / n * (y1 - y0)), l = 4 + Math.round(hsh(i + fi * 3) * (x1 - x0 - 4)), s = x0 + Math.round(hsh(i * 3 + 1) * 4); for (let u = s; u < s + l; u++) und(u, v, u - s < 2 ? m[0] : m[1]); }
    } else if (t === 'tongue') {                              // 혀: [x, y, 길이]
      const [, x, y, len] = e, pk = P.fxc('#ec7a92'), dk = P.fxc('#a8405c'), hl = P.fxc('#ffb3c2');
      for (let s = 0; s <= len; s++) { put(x - s, y, pk); put(x - s, y + 1, dk); if (s % 5 === 2) put(x - s, y, hl); }
      if (len > 3) for (let v = -1; v <= 2; v++) for (let u = -2; u <= 1; u++) if (Math.abs(u + 0.5) + Math.abs(v - 0.5) < 2.6) put(x - len + u, y + v, v === 2 ? dk : v === -1 && u === -1 ? hl : pk);
    } else if (t === 'gust') {                                // 바람: [x, y, 0~1]
      const [, x, y, k] = e;
      for (let j = 0; j < 3; j++) arcs(x - k * 26 - j * 7, y + (j - 1) * 9, 7 + j, 130, 230, 1.3, j % 2 ? m[1] : m[0]);
    } else if (t === 'rain') {                                // 빗방울: [x0, x1, y0, y1, 개수]
      const [, x0, x1, y0, y1, n] = e, hh = Math.max(1, y1 - y0);
      for (let i = 0; i < n; i++) { const u = x0 + hsh(i * 9 + 4) * (x1 - x0), v = y0 + ((hsh(i * 9 + 5) * hh + fi * 6) % hh); put(u, v, m[1]); put(u, v + 1, m[2]); put(u, v + 2, m[2]); }
    } else if (t === 'glyph') {                               // 음표·Z 등 (테두리 둘러서): [이름, x, y]
      const rows = GLYPH[e[1]], h = rows.length, w = rows[0].length, gx = Math.round(e[2] - (w - 1) / 2), gy = Math.round(e[3] - (h - 1) / 2), at2 = (i, j) => j >= 0 && j < h && i >= 0 && i < w && rows[j][i] !== '.';
      for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) if (!at2(i, j) && (at2(i - 1, j) || at2(i + 1, j) || at2(i, j - 1) || at2(i, j + 1))) put(gx + i, gy + j, K);
      glyph(rows, e[2], e[3]);
    } else if (t === 'glint') {                               // 흰 반짝임: [x, y, 크기]
      const [, x, y, r] = e;
      for (let d = -r; d <= r; d++) { const c = Math.abs(d) <= 1 ? m[0] : m[1]; put(x + d, y, c); put(x, y + d, c); }
    }
  }
}

// ---------- 동작 정의: 몸 종류·공격/기술 방식에 맞춰 자세 목록을 만듦 ----------
// 부분 번호 p: 1 다리, 2 몸통, 3 머리, 4 앞팔, 5 뒷팔, 부위 이름. r: 부위 회전. g: 통째 이동. 앞쪽 = 왼쪽(−x)
// fx 좌표는 무대 칸. rot: 통째 회전(rp 없으면 뒤쪽 발끝 기준, 'c' 가운데, 'b' 발밑 가운데)
const UP = { 2: [0, -1], 3: [0, -1], 4: [0, -1], 5: [0, -1] };
const DOWN = n => ({ 2: [0, n], 3: [0, n], 4: [0, n], 5: [0, n] });
// 몸통·머리를 따로 옆으로 밀면 그림이 가로로 잘려 어긋나 보여서, 몸·머리·뒷팔은 늘 같이 움직이고(위아래 2칸까지만 웅크림),
// 다리는 위아래로만, 물건·떠 있는 캐릭터는 통째로만 움직임. 손·무기·턱처럼 따로 정한 부위만 따로 움직임
function motionPoses(P, name) {
  const M = motionPoses0(P, name); if (!M) return M;
  // 사람형(biped·heavy)도 통째로: 허리에서 웅크리고 다리를 늘이면 흐물거려 보여서 (rigid: 0 으로 끌 수 있어요)
  const r = P.rig, rigid = r.rigid != null ? !!r.rigid : ['object', 'float', 'biped', 'heavy'].includes(r.kind || 'biped');
  const cl = (v, a, b) => Math.max(a, Math.min(b, v | 0));
  for (const q of M.f) {
    if (!q.p) continue;
    const p = q.p, bd = p[2] || p[3] || [0, 0], hd = p[3] || bd, raw = cl(bd[1], -2, 2), np = {};
    // 몸통이 다리 쪽으로 내려가면(웅크림) 허리 줄 도트가 가려져 잘려 보여서: 웅크림은 몸 전체를 내리고, 허리에서 따로는 늘이기(위로)만
    const v = rigid || raw > 0 ? 0 : raw;
    const gx = Math.round(((bd[0] || 0) + (hd[0] || 0)) / 2), gy = rigid || raw > 0 ? raw : 0;   // 기울이던 만큼은 몸 전체를 옮김
    if (gx || gy) q.g = [(q.g || [0, 0])[0] + gx, (q.g || [0, 0])[1] + gy];
    for (const k of Object.keys(p)) {
      const d = p[k]; if (!d) continue;
      if (k === '2' || k === '3' || k === '5') continue;
      if (k === '1') { if (!rigid && d[1] > 0) np[1] = [0, 1]; continue; }          // 다리는 아래로 1칸 늘이기만 (위로 올리면 허리에서 겹쳐 잘리고, 더 벌리면 떨어져 보임)
      if (k === '4') continue;                                                     // 팔은 옮기지 않음 (옮기면 어깨에서 끊겨 보임)
      const Lm = P.limb[k];
      if (Lm && !(k === 'jaw' || Lm.def.move || (Lm.def.flap && Lm.z === 'back'))) continue;   // 손·발톱·들고 있는 것도 그대로 (턱·날개·move 표시만)
      np[k] = d;
    }
    if (v) { np[2] = [0, v]; np[3] = [0, v]; np[5] = [0, v]; if (!np[4]) np[4] = [0, v]; }
    q.p = np;
  }
  return M;
}
function motionPoses0(P, name) {
  const r = P.rig, kind = r.kind || 'biped', B = P.box;
  const G = q => q.g || [0, 0];
  const at = (pt, q, k = 3) => { const g = G(q), d = (q.p || {})[k] || [0, 0]; return [MOT.OX + pt[0] + g[0] + d[0], MOT.OY + pt[1] + g[1] + d[1]]; };
  const limbOf = n => { if (!n) return null; if (n === 'arm') return P.armL || null; const Lm = P.limb[n]; return Lm && Lm.n > 3 && Lm.pivot && Lm.tip ? Lm : null; };
  const partOf = n => { if (!n) return null; if (n === 'arm') return P.L[4] && P.L[4].some(v => v) ? { name: 'arm', id: 4, parent: 4, tip: P.tip || P.armFront } : null; const Lm = P.limb[n]; return Lm && Lm.n > 3 ? Lm : null; };
  const offOf = (Lm, q) => { const g = G(q), p = q.p || {}, a = (Lm.id === 4 ? p[4] : p[Lm.parent]) || [0, 0], b = (Lm.id === 4 ? null : p[Lm.name]) || [0, 0]; return [g[0] + a[0] + b[0], g[1] + a[1] + b[1]]; };
  const ptOf = (Lm, pt, q) => { const o = offOf(Lm, q); return [MOT.OX + pt[0] + o[0], MOT.OY + pt[1] + o[1]]; };
  const tipAt = (Lm, deg, q) => {
    const t = deg * Math.PI / 180, rx = Lm.tip[0] + 0.5 - Lm.pivot[0], ry = Lm.tip[1] + 0.5 - Lm.pivot[1], o = offOf(Lm, q);
    return [Math.round(MOT.OX + Lm.pivot[0] + Math.cos(t) * rx - Math.sin(t) * ry + o[0]), Math.round(MOT.OY + Lm.pivot[1] + Math.sin(t) * rx + Math.cos(t) * ry + o[1])];
  };
  const angOf = Lm => Math.atan2(Lm.tip[1] + 0.5 - Lm.pivot[1], Lm.tip[0] + 0.5 - Lm.pivot[0]) * 180 / Math.PI;
  const turn = (Lm, target, lim = 150) => { let d = target - angOf(Lm); while (d > 180) d -= 360; while (d <= -180) d += 360; return Math.round(Math.max(-lim, Math.min(lim, d))); };
  const rr = (Lm, d) => ({ [Lm.name]: Math.round(d) });
  const lean = n => ({ 3: [-n, 0], 2: [-Math.round(n / 2), 0], 4: [-n, 0] });
  const midY = Math.round(lerp(B[1], B[3], 0.45)), cx = Math.round((B[0] + B[2]) / 2);
  const front = (q, dy = 0) => [MOT.OX + B[0] + G(q)[0] - 4, MOT.OY + midY + G(q)[1] + dy];
  const speed = q => ['speed', MOT.OX + B[2] + G(q)[0] - 6, MOT.OY + B[1] + G(q)[1] + 10, MOT.OX + B[2] + G(q)[0] + 14, MOT.OY + B[3] + G(q)[1] - 8, 5];
  const edgeAt = pt => {                                   // 그 높이에서 몸의 맨 앞 칸 (입·눈이 얼굴 안쪽이어도 효과는 몸 밖에서 시작)
    let m = pt[0];
    for (let y = Math.max(0, pt[1] - 2); y <= Math.min(P.N - 1, pt[1] + 2); y++) for (let x = 0; x < m; x++) if (P.src[y * P.N + x]) { m = x; break; }
    return [Math.min(pt[0], m), pt[1]];
  };
  const jawOf = () => { const J = P.limb.jaw; return J && J.n > 2 ? J : null; };
  const jawPose = k => {                                     // 턱 벌리기 (돌리거나 drop 이면 아래로 내림)
    const J = jawOf(); if (!J) return {};
    return J.def.drop ? { p: { jaw: [0, Math.round(J.def.drop * k)] } } : { r: { jaw: Math.round((J.def.open != null ? J.def.open : -28) * k) } };
  };
  const withJaw = (q, k) => { const j = jawPose(k); return { ...q, p: { ...(q.p || {}), ...(j.p || {}) }, r: { ...(q.r || {}), ...(j.r || {}) } }; };
  // 팔·무기·꼬리·머리카락 휘두르기 (W: 뒤로 젖히는 각도, Sd: 내려치는 각도, 시계 방향 +)
  const swingOf = (Lm, W, Sd) => {
    const reach = Math.hypot(Lm.tip[0] - Lm.pivot[0], Lm.tip[1] - Lm.pivot[1]), base = angOf(Lm), at2 = k => Math.round(lerp(W, Sd, k)), fo = Sd + 5 * Math.sign(Sd - W);
    const arc = (d0, d1, q) => { const o = offOf(Lm, q); return ['slash', MOT.OX + Lm.pivot[0] + o[0], MOT.OY + Lm.pivot[1] + o[1], base + d0, base + d1, Math.max(4, reach - 12), reach + 3]; };
    const R = d => rr(Lm, d), hit = { 3: [-3, 1], 2: [-1, 1], 4: [-2, 1], 5: [-1, 0] };
    const f = [
      { p: { 3: [1, 1], 2: [1, 1], 5: [1, 1] }, r: R(W * 0.5) },
      { p: { 3: [2, 1], 2: [1, 1], 5: [1, 1], 4: [1, 0] }, r: R(W) },
      { g: [-3, 0], p: { 3: [-1, 0] }, r: R(at2(0.35)), A: [W, at2(0.35)] },
      { g: [-7, 0], p: { 3: [-2, 0], 2: [-1, 0], 4: [-1, 0] }, r: R(at2(0.75)), A: [W * 0.8, at2(0.75)] },
      { g: [-9, 0], p: hit, r: R(Sd), A: [at2(0.35), Sd], star: 4 },
      { g: [-9, 0], p: hit, r: R(fo), A: [at2(0.75), fo], star: 6 },
      { g: [-8, 0], p: { 3: [-2, 1], 2: [-1, 1], 4: [-1, 1] }, r: R(Sd) },
      { g: [-5, 0], p: { 3: [-1, 0], 4: [-1, 0] }, r: R(Sd * 0.6) },
      { g: [-2, 0], r: R(Sd * 0.25) }, { r: R(Sd * 0.05) }, {}];
    for (const q of f) {
      const fx = [];
      if (q.A) fx.push(arc(q.A[0], q.A[1], q));
      if (q.star) { const c = tipAt(Lm, q.r[Lm.name], q); fx.push(['star', c[0] - 2, c[1], q.star]); }
      if (fx.length) q.fx = fx; delete q.A; delete q.star;
    }
    return { ms: 70, hit: 4, f };
  };
  const fxOn = (f, fn) => { f.forEach((q, i) => { const fx = fn(q, i); if (fx && fx.length) q.fx = (q.fx || []).concat(fx); }); return f; };

  if (name === 'attack') {
    let st = r.atk === 'cast' ? 'bolt' : r.atk || 'lunge';
    if (st === 'kick' || st === 'flip' || st === 'rear' || st === 'slap' || st === 'whip') st = 'lunge';   // 꺾이거나 통째로 도는 동작은 깨져 보여서 안 씀
    if (st === 'throw') st = 'bolt';
    if (st === 'roar' || st === 'breath' || st === 'gaze') return motionPoses({ ...P, rig: { ...r, cast: st } }, 'cast');   // 소리치기·입김·눈빛으로 공격
    const A = r.atkLimb;
    if (st === 'swing' || st === 'whip') {
      const Lm = limbOf(A || (st === 'whip' ? 'whip' : 'arm')) || limbOf('arm');
      if (Lm) { const sw = r.swing || (st === 'whip' ? [20, -165] : [35, -100]); return swingOf(Lm, sw[0], sw[1]); }
      st = 'lunge';
    }
    if (st === 'claw' || st === 'pounce') {
      const Lm = limbOf(A || 'claw') || limbOf('arm');
      const Wd = Lm ? (r.clawAng ? r.clawAng[0] : turn(Lm, -100, 50)) : 0;
      let Sd = Lm ? (r.clawAng ? r.clawAng[1] : turn(Lm, 150, 35)) : 0;
      if (Lm && !r.clawAng && Math.abs(Sd) < 20) Sd = -Math.sign(Wd || 1) * 20;   // 이미 앞으로 뻗은 발톱은 더 내리찍게
      const R = d => (Lm ? rr(Lm, d) : {});
      const claws = (q, k) => { const c = Lm ? tipAt(Lm, Sd, q) : [MOT.OX + B[0] + G(q)[0] - 2, MOT.OY + (st === 'pounce' ? B[3] - 14 : midY) + G(q)[1]]; return [['claws', c[0] - 5, c[1] - 7, k, 22]]; };
      // 팔·발은 돌리지 않고 옮기기만 (돌리면 도트가 깨져 보임): 들었다가 앞아래로 긋기
      const L2 = Lm || partOf(A || 'claw'), T = d => (!L2 ? {} : L2.id === 4 ? { 4: d } : { [L2.name]: d });
      const clawAt = (q, k) => { const c = L2 && (L2.tip || L2.front) ? ptOf(L2, L2.tip || L2.front, q) : [MOT.OX + B[0] + G(q)[0] - 2, MOT.OY + (st === 'pounce' ? B[3] - 14 : midY) + G(q)[1]]; return [['claws', c[0] - 4, c[1] - 6, k, 22]]; };
      if (st === 'claw') {
        const f = [
          { p: { 3: [1, 0], 2: [1, 0], ...T([2, -2]) } },
          { g: [1, -1], p: { 3: [2, -1], 2: [1, 0], ...T([3, -4]) } },
          { g: [-5, 0], p: { ...lean(1), ...T([-2, -1]) }, K: 0.3 },
          { g: [-9, 0], p: { ...lean(2), ...T([-5, 2]) }, K: 0.75 },
          { g: [-9, 0], p: { ...lean(2), ...T([-6, 3]) }, K: 1, star: 1 },
          { g: [-8, 0], p: { ...lean(1), ...T([-5, 2]) }, K: 1 },
          { g: [-5, 0], p: T([-2, 1]) }, { g: [-2, 0] }, {}];
        return { ms: 70, hit: 4, f: fxOn(f, q => { if (!q.K) return; const fx = clawAt(q, q.K); if (q.star) fx.push(['star', fx[0][1] - 6, fx[0][2] + 2, 4]); delete q.K; delete q.star; return fx; }) };
      }
      const f = [
        { p: DOWN(2) }, { p: DOWN(3), dust: 0 },
        { g: [-6, -8], p: { 1: [0, 2], ...T([1, -3]) } }, { g: [-14, -12], p: { 1: [0, 2], ...T([1, -3]) }, sp: 1 },
        { g: [-20, -4], p: T([-4, 2]), K: 0.6 }, { g: [-21, 0], p: { ...DOWN(2), ...T([-5, 3]) }, K: 1, dust: 1 },
        { g: [-16, 0], dust: 2 }, { g: [-9, 0] }, { g: [-3, 0] }, {}];
      return { ms: 70, hit: 5, f: fxOn(f, q => { const fx = []; if (q.sp) fx.push(speed(q)); if (q.K) fx.push(...clawAt(q, q.K)); delete q.sp; delete q.K; return fx; }) };
    }
    if (st === 'bite') {                                     // 턱이 있으면 벌렸다 다물고, 없으면 머리를 내밀어 들이받음 (가짜 이빨 효과 없음)
      const mo = P.mouth;
      const f = [
        withJaw({ p: { 3: [2, -1], 2: [1, 0] } }, 0.4), withJaw({ g: [1, 0], p: { 3: [3, -1], 2: [1, 0] } }, 1),
        withJaw({ g: [-6, 0], p: { 3: [-2, 0], 2: [-1, 0] }, sp: 1 }, 1), withJaw({ g: [-11, 0], p: { 3: [-4, 1], 2: [-2, 0] } }, 1),
        { g: [-11, 0], p: { 3: [-4, 1], 2: [-2, 0] }, star: 5 }, { g: [-10, 0], p: { 3: [-3, 1], 2: [-1, 0] }, star: 3 },
        { g: [-6, 0], p: { 3: [-1, 0] } }, { g: [-2, 0] }, {}];
      return { ms: 70, hit: 4, f: fxOn(f, q => { const fx = [], c = at(mo, q, 3); if (q.sp) fx.push(speed(q)); if (q.star) fx.push(['star', c[0] - 6, c[1], q.star]); delete q.sp; delete q.star; return fx; }) };
    }
    if (st === 'punch') {
      const Lm = partOf(A || 'fist') || partOf('arm');
      const PP = d => (!Lm ? {} : Lm.id === 4 ? { 4: d } : { [Lm.name]: d });
      const f = [
        { p: { 3: [1, 0], 2: [1, 0], ...PP([2, 0]) } }, { g: [1, 0], p: { 3: [2, 0], 2: [1, 0], ...PP([4, -1]) } },
        { g: [-6, 0], p: { 3: [-1, 0], 2: [-1, 0], ...PP([-3, 0]) }, sp: 1 }, { g: [-11, 0], p: { 3: [-2, 0], 2: [-1, 0], ...PP([-6, 0]) }, star: 4 },
        { g: [-11, 0], p: { 3: [-2, 0], 2: [-1, 0], ...PP([-6, 0]) }, star: 6 }, { g: [-8, 0], p: PP([-4, 0]) }, { g: [-4, 0], p: PP([-2, 0]) }, { g: [-1, 0] }, {}];
      return { ms: 70, hit: 3, f: fxOn(f, q => { const fx = []; if (q.sp) fx.push(speed(q)); if (q.star) { const c = Lm && (Lm.tip || Lm.front) ? ptOf(Lm, Lm.tip || Lm.front, q) : front(q); fx.push(['star', c[0] - 4, c[1], q.star]); } delete q.sp; delete q.star; return fx; }) };
    }
    if (st === 'kick') {
      const Lm = limbOf(A || 'leg');
      if (Lm) {
        const bk = r.kickAng ? r.kickAng[0] : -25, fw = r.kickAng ? r.kickAng[1] : turn(Lm, 170, 115), R = d => rr(Lm, d);
        const f = [
          { p: { 3: [1, 0], 2: [1, 0] }, r: R(bk * 0.6) }, { g: [0, -2], p: { 3: [2, -1], 2: [1, -1] }, r: R(bk) },
          { g: [-5, -3], p: { 3: [2, -1] }, r: R(fw * 0.6) }, { g: [-9, -3], p: { 3: [3, -1], 2: [1, 0] }, r: R(fw), star: 4 },
          { g: [-9, -2], p: { 3: [3, 0], 2: [1, 0] }, r: R(fw), star: 6 }, { g: [-7, -1], r: R(fw * 0.6) }, { g: [-4, 0], r: R(fw * 0.2) }, { g: [-1, 0] }, {}];
        return { ms: 70, hit: 3, f: fxOn(f, q => { if (!q.star) return; const c = tipAt(Lm, fw, q), s = q.star; delete q.star; return [['star', c[0] - 3, c[1], s]]; }) };
      }
      st = 'lunge';
    }
    if (st === 'tongue') {
      const mo = edgeAt(P.mouth), len = [0, 0, 14, 30, 40, 26, 12, 0, 0];
      const f = [{ p: { 3: [2, 0], 2: [1, 0] } }, { g: [1, 0], p: { 3: [3, -1], 2: [1, 0] } }, { g: [-3, 0], p: { 3: [-2, 0] } }, { g: [-4, 0], p: { 3: [-2, 0] } }, { g: [-4, 0], p: { 3: [-2, 0] } }, { g: [-4, 0], p: { 3: [-1, 0] } }, { g: [-2, 0] }, { g: [-1, 0] }, {}];
      return { ms: 70, hit: 4, f: fxOn(f, (q, i) => { if (!len[i]) return; const c = at(mo, q, 3), fx = [['tongue', c[0], c[1], len[i]]]; if (i === 4) fx.push(['star', c[0] - len[i] - 4, c[1], 4]); return fx; }) };
    }
    if (st === 'throw') {
      const Lm = limbOf(A || 'hand') || limbOf('arm');
      if (Lm) {
        const bk = turn(Lm, -70, 130), fw = turn(Lm, 165, 130), R = d => rr(Lm, d);
        const f = [{ p: { 3: [1, 0], 2: [1, 0] }, r: R(bk * 0.5) }, { g: [2, 0], p: { 3: [2, 0], 2: [1, 0] }, r: R(bk) }, { g: [-3, 0], r: R(lerp(bk, fw, 0.6)) }, { g: [-5, 0], r: R(fw) }, { g: [-5, 0], r: R(fw) }, { g: [-3, 0], r: R(fw * 0.7) }, { g: [-1, 0], r: R(fw * 0.3) }, { r: R(fw * 0.1) }, {}];
        const rel = tipAt(Lm, fw, f[3]), path = [[-2, -2], [-18, -9], [-36, -11], [-54, -5], [-66, 5]];
        return { ms: 70, hit: 5, f: fxOn(f, (q, i) => { const k = i - 3; if (k < 0 || k > 4) return; const c = [rel[0] + path[k][0], rel[1] + path[k][1]]; return k < 4 ? [['orb', c[0], c[1], 2.6, k ? 2 : 0]] : [['star', c[0], c[1], 5]]; }) };
      }
      st = 'bolt';
    }
    if (st === 'bolt' && !partOf(A || 'hand') && !partOf('arm') && !r.boltFrom) st = 'lunge';   // 내밀 손이 없으면 돌진 (앉아 있는 캐릭터는 boltFrom 으로 제자리 손짓)
    if (st === 'bolt') {                                     // 주문 손짓: 손·지팡이를 앞으로 내밀며 끝이 번쩍 (날아가는 것 없음. 맞는 효과는 전투 화면이 그림)
      const Lm = partOf(A || 'hand') || partOf('arm');
      const PP = d => (!Lm ? {} : Lm.id === 4 ? { 4: d } : { [Lm.name]: d }), sit = !Lm;
      const f0 = [
        { p: { 3: [1, 0], 2: [1, 0], ...PP([2, -1]) } }, { g: [1, 0], p: { 3: [2, 0], 2: [1, 0], ...PP([3, -1]) }, G: 1 },
        { g: [-3, 0], p: { 3: [-1, 0], ...PP([-4, 0]) }, G: 2 }, { g: [-5, 0], p: { 3: [-2, 0], 2: [-1, 0], ...PP([-6, 0]) }, G: 4, bright: 1 },
        { g: [-5, 0], p: { 3: [-2, 0], 2: [-1, 0], ...PP([-6, 0]) }, G: 3 }, { g: [-3, 0], p: PP([-3, 0]) }, { g: [-1, 0] }, {}];
      // 앉아 있으면 제자리에서 손짓만. 내밀 손 부위 없이 서 있는 캐릭터(boltStand)는 몸 전체를 앞으로 기울이며 그 손 자리(boltFrom)에서 번쩍
      const f = sit && r.boltStand ? f0.map(q => ({ ...q, p: undefined })) : sit ? f0.map(q => ({ ...q, g: [Math.max(-1, (q.g || [0, 0])[0]), 0], p: undefined })) : f0;
      return { ms: 70, hit: 3, f: fxOn(f, q => { if (!q.G) return; const c = Lm && (Lm.tip || Lm.front) ? ptOf(Lm, Lm.tip || Lm.front, q) : r.boltFrom ? at(r.boltFrom, q, 2) : front(q, -6), s2 = q.G; delete q.G; return [['spark', c[0], c[1], s2]]; }) };
    }
    if (st === 'spray') {
      const mo = edgeAt(P.mouth), len = [0, 0, 18, 36, 54, 54, 30, 0, 0];
      const f = [withJaw({ p: { 3: [2, -1] } }, 0.5), withJaw({ g: [1, 0], p: { 3: [3, -2] } }, 1), withJaw({ g: [1, 0], p: { 3: [-1, 1] } }, 1), withJaw({ g: [2, 0], p: { 3: [-1, 1] } }, 1), withJaw({ g: [2, 0], p: { 3: [-1, 1] } }, 1), withJaw({ g: [2, 0], p: { 3: [-1, 1] } }, 1), withJaw({ g: [1, 0] }, 0.5), { g: [1, 0] }, {}];
      return { ms: 70, hit: 4, f: fxOn(f, (q, i) => { if (!len[i]) return; const c = at(mo, q, 3); return [['cone', c[0] - 1, c[1], len[i], 0.22, Math.round(len[i] / 3), 1]]; }) };
    }
    if (st === 'ram') {
      const hp = r.horn || [P.top[0] - 2, P.top[1] + 6];
      const f = [{ p: { 3: [2, -1], 2: [1, 0] } }, { g: [2, 0], p: { 3: [1, 3], 2: [0, 1] }, dust: 0 }, { g: [-6, 0], p: { 3: [-1, 4], 2: [-1, 1] }, sp: 1 }, { g: [-13, 0], p: { 3: [-3, 4], 2: [-1, 1] }, sp: 1, star: 4 }, { g: [-14, 0], p: { 3: [-3, 4], 2: [-1, 1] }, star: 6, dust: 1 }, { g: [-10, 0], p: { 3: [-1, 2] } }, { g: [-5, 0], p: { 3: [0, 1] } }, { g: [-2, 0] }, {}];
      return { ms: 70, hit: 4, f: fxOn(f, q => { const fx = []; if (q.sp) fx.push(speed(q)); if (q.star) { const c = at(hp, q, 3); fx.push(['star', c[0] - 5, c[1], q.star]); } delete q.sp; delete q.star; return fx; }) };
    }
    if (st === 'rear') {
      const fp = [B[0] + 2, B[3] - 2];
      const f = [{ rot: -8 }, { rot: -17, g: [1, 0] }, { rot: -22, g: [2, 0] }, { rot: -8, g: [-5, 0] }, { g: [-8, 0], dust: 1, star: 6 }, { g: [-8, 0], dust: 2, star: 3 }, { g: [-5, 0], dust: 3 }, { g: [-2, 0] }, {}];
      return { ms: 70, hit: 4, f: fxOn(f, q => { if (!q.star) return; const c = at(fp, q, 1), s = q.star; delete q.star; return [['star', c[0] - 4, c[1] - 3, s], ['ring', c[0] + 2, c[1] + 2, s * 2, 140, 220, 1.4]]; }) };
    }
    if (st === 'flip') {
      const f = [{ p: DOWN(2) }, { g: [-3, -8], rot: -70, rp: 'c' }, { g: [-7, -14], rot: -160, rp: 'c' }, { g: [-11, -14], rot: -250, rp: 'c' }, { g: [-14, -7], rot: -330, rp: 'c' }, { g: [-15, 0], p: DOWN(2), star: 6, dust: 1 }, { g: [-12, 0], dust: 2 }, { g: [-7, 0] }, { g: [-3, 0] }, {}];
      return { ms: 70, hit: 5, f: fxOn(f, q => { if (!q.star) return; const c = front(q, -8), s = q.star; delete q.star; return [['star', c[0] - 2, c[1], s]]; }) };
    }
    if (st === 'slap') {
      const f = [{ rot: 8, rp: 'b' }, { rot: 14, rp: 'b', g: [1, 0] }, { rot: -14, rp: 'b', g: [-4, 0] }, { rot: -28, rp: 'b', g: [-6, 0], star: 4 }, { rot: -30, rp: 'b', g: [-6, 0], star: 6 }, { rot: -16, rp: 'b', g: [-4, 0] }, { rot: -6, rp: 'b', g: [-2, 0] }, {}];
      return { ms: 70, hit: 4, f: fxOn(f, q => { if (!q.star) return; const s = q.star; delete q.star; return [['star', MOT.OX + B[0] + G(q)[0] - 16, MOT.OY + B[1] + G(q)[1] + 22, s]]; }) };
    }
    if (st === 'hop') {                                      // 통통 뛰어 부딪치기 (작은 캐릭터)
      const f = [{ p: DOWN(2) }, { g: [-3, -6], p: { 1: [0, 2] } }, { g: [-8, -10], p: { 1: [0, 1] } }, { g: [-12, -4] , star: 4 }, { g: [-12, 0], p: DOWN(2), star: 2, dust: 0 }, { g: [-8, -4] }, { g: [-4, -3] }, { g: [-1, 0], p: DOWN(1) }, {}];
      return { ms: 70, hit: 3, f: fxOn(f, q => { if (!q.star) return; const c = front(q, -4), s2 = q.star; delete q.star; return [['star', c[0] - 2, c[1], s2]]; }) };
    }
    if (st === 'stomp') {                                    // 제자리에서 들썩였다 쿵 (앉아 있거나 덩치 큰 캐릭터)
      const lo = r.seated ? 2 : 1;                           // 앉아 있으면 살짝만 들썩
      const f = [{ p: DOWN(2) }, { g: [0, -Math.round(3 / lo)], p: { 1: [0, 3] } }, { g: [0, -Math.round(6 / lo)], p: { 1: [0, 4] } }, { g: [-2, 0], p: DOWN(3), dust: 1, R: 12 }, { g: [-2, 0], p: DOWN(2), dust: 2, R: 22 }, { g: [-1, 0], p: DOWN(1), dust: 3, R: 30 }, { g: [0, -1] }, {}];
      return { ms: 70, hit: 3, f: fxOn(f, q => { if (!q.R) return; const s2 = q.R; delete q.R; const y = MOT.OY + B[3] + G(q)[1]; return [['ring', MOT.OX + B[0] + G(q)[0] - 4, y, s2, 150, 210, 1.4], ['ring', MOT.OX + B[0] + G(q)[0] - 4, y, Math.max(4, s2 - 8), 155, 205, 1.2]]; }) };
    }
    if (st === 'charge') {                                   // 몸을 뒤로 모았다가 크게 들이받기 (덩치 큰 최종 단계)
      const f = [{ g: [2, 0], p: { ...DOWN(2), 3: [2, 2] } }, { g: [4, 0], p: { ...DOWN(3), 3: [3, 3] }, dust: 0 }, { g: [-4, 0], p: lean(2), sp: 1 }, { g: [-14, 0], p: lean(4), sp: 1 }, { g: [-18, 0], p: lean(4), star: 7, dust: 1 }, { g: [-16, 0], p: lean(3), star: 4 }, { g: [-10, 0], p: lean(1) }, { g: [-4, 0] }, {}];
      return { ms: 70, hit: 4, f: fxOn(f, q => { const fx = []; if (q.sp) fx.push(speed(q)); if (q.star) fx.push(['star', MOT.OX + B[0] + G(q)[0] - 6, MOT.OY + Math.round(lerp(B[1], B[3], 0.45)) + G(q)[1], q.star]); delete q.sp; delete q.star; return fx; }) };
    }
    if (st === 'thrust') {
      const Lm = partOf(A || 'arm'), k = Lm && Lm.id !== 4 ? Lm.name : 4;
      const sx = MOT.OX + B[0] - 12, sy = MOT.OY + Math.round((B[1] + B[3]) / 2);
      const P4 = d => ({ [k]: d });
      const f = [
        { p: { 3: [1, 0], 2: [1, 0], ...P4([2, 0]) } }, { p: { 3: [2, 0], 2: [1, 0], ...P4([3, 0]) } }, { g: [-5, 0], p: { 3: [-1, 0], ...P4([-4, 0]) } },
        { g: [-10, 0], p: { 3: [-2, 0], 2: [-1, 0], ...P4([-7, 0]) }, star: 4 }, { g: [-10, 0], p: { 3: [-2, 0], 2: [-1, 0], ...P4([-7, 0]) }, star: 6 },
        { g: [-8, 0], p: { 3: [-1, 0], ...P4([-5, 0]) } }, { g: [-5, 0], p: P4([-2, 0]) }, { g: [-2, 0] }, {}];
      return { ms: 70, hit: 3, f: fxOn(f, q => { if (!q.star) return; const c = Lm && (Lm.tip || Lm.front) ? ptOf(Lm, Lm.tip || Lm.front, q) : [sx - 4, sy], s = q.star; delete q.star; return [['star', c[0] - 3, c[1], s]]; }) };
    }
    if (st === 'peck') {
      const f = [
        { p: { 3: [2, -1] } }, { p: { 3: [3, -2], 2: [1, 0] } },
        { g: [-6, 1], p: { 3: [-3, 2], 2: [-1, 0] } }, { g: [-10, 3], p: { 3: [-6, 4], 2: [-2, 1] }, star: 4 },
        { g: [-10, 3], p: { 3: [-6, 4], 2: [-2, 1] }, star: 2 }, { g: [-8, 1], p: { 3: [-3, 2] } }, { g: [-4, 0], p: { 3: [-1, 1] } }, { g: [-1, 0] }, {}];
      return { ms: 70, hit: 3, f: fxOn(f, q => { if (!q.star) return; const c = at(P.mouth, q, 3), s = q.star; delete q.star; return [['star', c[0] - 5, c[1] + 1, s]]; }) };
    }
    if (st === 'slam') {
      const Ls = [partOf(r.atkLimb || 'fist'), partOf('fist2')].filter(Boolean), up = Ls.length ? Object.fromEntries(Ls.map(Lm => [Lm.id === 4 ? 4 : Lm.name, [0, -6]])) : {};
      const f = [
        { p: DOWN(2) }, { p: DOWN(3) },
        { g: [-3, -6], p: { 1: [0, 2], 3: [0, -1], ...up } }, { g: [-6, -10], p: { 1: [0, 3], 3: [0, -2], ...up } },
        { g: [-9, 0], p: DOWN(3), dust: 0, R: 10 }, { g: [-9, 0], p: DOWN(2), dust: 1, R: 18 }, { g: [-8, 0], p: DOWN(1), dust: 2 },
        { g: [-5, 0], dust: 3 }, { g: [-2, 0] }, {}];
      return { ms: 70, hit: 4, f: fxOn(f, q => { if (!q.R) return; const s = q.R; delete q.R; return [['ring', MOT.OX + cx + G(q)[0], MOT.OY + B[3] + G(q)[1], s, 150, 390, 1.4], ['star', MOT.OX + B[0] + G(q)[0] - 4, MOT.OY + B[3] + G(q)[1] - 10, s > 12 ? 6 : 4]]; }) };
    }
    // lunge (몸통 돌진). 네 발 짐승은 살짝 뛰어오르며, 날개가 있으면 퍼덕이며
    const hop = kind === 'quad' ? [0, -3, -5, -2, 0] : [0, 0, 0, 0, 0];
    const W = () => undefined;   // 돌진할 때 날개는 그대로 (돌리면 깨져 보임)
    const f = [
      { p: { 3: [2, 0], 2: [1, 0] }, r: W(-0.5) }, { p: { 3: [3, 1], 2: [1, 1], 4: [1, 1] }, r: W(1) },
      { g: [-6, hop[1]], p: lean(1), r: W(-0.5), sp: 1 }, { g: [-12, hop[2]], p: lean(3), r: W(1), sp: 1, star: 4 },
      { g: [-14, hop[3]], p: lean(3), r: W(-0.3), star: 6 }, { g: [-11, 0], p: lean(2), r: W(0.6) }, { g: [-7, 0], p: lean(1) }, { g: [-3, 0] }, {}];
    return { ms: 70, hit: 3, f: fxOn(f, q => { const fx = []; if (q.sp) fx.push(speed(q)); if (q.star) fx.push(['star', MOT.OX + B[0] + G(q)[0] - 4, MOT.OY + Math.round(lerp(B[1], B[3], 0.4)) + G(q)[1], q.star]); delete q.sp; delete q.star; return fx; }) };
  }

  if (name === 'cast') {
    let st = r.cast || 'aura';
    const C = r.castLimb;
    const circ = (q, k, ph) => ['circle', MOT.OX + cx + G(q)[0], MOT.OY + B[3] + 1 + G(q)[1], Math.max(14, Math.round((B[2] - B[0]) * 0.42)), Math.max(4, Math.round((B[2] - B[0]) * 0.12)), ph, k];
    const rise = (q, n, t) => ['parts', MOT.OX + B[0] + G(q)[0] - 4, MOT.OY + B[1] + G(q)[1] + 6, MOT.OX + B[2] + G(q)[0] + 4, MOT.OY + B[3] + G(q)[1] - 2, n, t];
    const ptPart = r.pointPart || 2;
    if (st === 'hand') {
      const Lm = limbOf(C || 'hand') || limbOf('arm');
      if (Lm) {
        const up = r.castStill ? 0 : r.raise != null ? turn(Lm, r.raise, r.raiseLim || 40) : turn(Lm, -110, r.raiseLim || 40), lift = true, still = !!r.castStill;
        const key = Lm.id === 4 ? 4 : Lm.name, R = () => undefined, Lp = (k, base) => (still ? base : { ...(base || {}), [key]: [Math.round(-1 * k), Math.round(-3 * k)] });
        const f = [{ p: Lp(0.3, DOWN(1)), r: R(up * 0.3) }, { p: Lp(0.7), r: R(up * 0.75) }, { g: [0, -1], p: Lp(1), r: R(up) }, { g: [0, -1], p: Lp(1), r: R(up), bright: 1 }, { g: [0, -2], p: Lp(1), r: R(up), bright: 1 }, { g: [0, -2], p: Lp(1), r: R(up), bright: 2 }, { g: [0, -1], p: Lp(1), r: R(up), bright: 1 }, { p: Lp(0.4), r: R(up * 0.5) }, {}];
        for (const q of f) { if (!q.p) delete q.p; if (!q.r) delete q.r; }
        return { ms: 80, hit: 5, f: fxOn(f, (q, i) => {
          const tp = lift ? ptOf(Lm, Lm.tip, q) : tipAt(Lm, (q.r || {})[Lm.name] || 0, q), fx = [];
          if (i === 5) fx.push(['aura', 1]);
          if (i >= 1 && i <= 7) fx.push(circ(q, Math.min(1, i * 0.25), i));
          if (i >= 2 && i <= 6) fx.push(['spark', tp[0], tp[1], [0, 0, 2, 3, 4, 5, 3][i]]);
          return fx;
        }) };
      }
      st = 'aura';
    }
    if (st === 'roar' || st === 'breath') {
      const mo = edgeAt(P.mouth), br = st === 'breath';
      const f = [withJaw({ p: { 3: [2, -1] } }, 0.4), withJaw({ p: { 3: [3, -2] } }, 1), withJaw({ g: [-1, 0], p: { 3: [-1, 0] } }, 1), withJaw({ g: [1, 0], p: { 3: [-1, 0] } }, 1), withJaw({ g: [-1, 0], p: { 3: [-1, 0] } }, 1), withJaw({ g: [1, 0], p: { 3: [-1, 0] } }, 1), withJaw({}, 0.5), {}];
      const rings = [0, 0, [6], [6, 14], [14, 22], [22, 30], [30], 0], blen = [0, 0, 16, 32, 46, 52, 30, 0];
      return { ms: 80, hit: 3, f: fxOn(f, (q, i) => { const c = at(mo, q, 3); if (br) return blen[i] ? [['cone', c[0] - 1, c[1], blen[i], 0.3, Math.round(blen[i] / 2.5), 0]] : null; return rings[i] ? rings[i].map(rad => ['ring', c[0] - 2, c[1], rad, 125, 235, 1.8]) : null; }) };
    }
    if (st === 'sing') {
      const pt = r.point || P.mouth, k = r.point ? ptPart : 3;
      const f = Array.from({ length: 10 }, (_, i) => (i === 9 ? {} : { g: [0, i % 2 ? -1 : 0], p: { 3: [i % 4 < 2 ? -1 : 1, 0] } }));
      return { ms: 80, hit: 3, f: fxOn(f, (q, i) => {
        if (i === 9) return; const c = at(pt, q, k), fx = [];
        for (let j = 0; j < 3; j++) { const a = i - j * 3; if (a < 0 || a > 6) continue; fx.push(['glyph', 'note', c[0] - 6 - a * 5 + j * 4, c[1] - 6 - a * 5 + (a % 2 ? -1 : 1)]); }
        if (r.drum && i % 3 === 0) fx.push(['ring', c[0], c[1], 8 + (i % 2) * 4, 0, 360, 1.4]);
        return fx;
      }) };
    }
    if (st === 'gaze') {
      const ey = r.eye || P.eye, gs = [0, 2, 4, 3, 3, 2, 2, 0], bw = [0, 0, 0, 2, 3, 1, 0, 0];
      const f = [{ p: { 3: [1, 0] } }, { p: { 3: [-1, 0] } }, { p: { 3: [-1, 0] }, bright: 1 }, { p: { 3: [-1, 0] } }, { p: { 3: [-1, 0] } }, { p: { 3: [-1, 0] } }, {}, {}];
      f[f.length - 1] = {};
      const ee = edgeAt(ey);
      return { ms: 80, hit: 3, f: fxOn(f, (q, i) => { const c = at(ey, q, r.eyePart || 3), e2 = at(ee, q, r.eyePart || 3), fx = []; if (bw[i]) fx.push(['beam', e2[0] - 2, c[1], Math.max(0, e2[0] - 2 - [0, 0, 0, 18, 34, 40][i]), bw[i] - 1]); if (gs[i]) fx.push(['spark', c[0], c[1], gs[i]]); return fx; }) };
    }
    if (st === 'vanish') {
      const lv = [3, 7, 11, 15, 16, 16, 12, 8, 4, 0];
      const f = lv.map((v, i) => (i === lv.length - 1 ? {} : { fade: v }));
      return { ms: 80, hit: 4, f: fxOn(f, (q, i) => { if (i === lv.length - 1) return; const fx = []; for (let j = 0; j < 5; j++) if ((i + j) % 2) fx.push(['spark', Math.round(MOT.OX + B[0] + hsh(j * 11 + i) * (B[2] - B[0])), Math.round(MOT.OY + B[1] + hsh(j * 11 + i + 5) * (B[3] - B[1])), 1 + ((i + j) % 3)]); return fx; }) };
    }
    if (st === 'lure') {
      const pt = r.point || P.top, gs = [0, 2, 3, 5, 4, 5, 3, 2, 0], rs = [0, 0, [4], [4, 10], [10, 16], [16, 22], [22], 0, 0];
      const f = [{ p: DOWN(1) }, {}, { bright: 1 }, { bright: 2 }, { bright: 1 }, { bright: 2 }, { bright: 1 }, {}, {}];
      return { ms: 80, hit: 3, f: fxOn(f, (q, i) => { const c = at(pt, q, ptPart), fx = []; if (rs[i]) for (const rad of rs[i]) fx.push(['ring', c[0], c[1], rad, 0, 360, 1.4]); if (gs[i]) fx.push(['spark', c[0], c[1], gs[i]]); return fx; }) };
    }
    if (st === 'sleep') {
      const hp = r.point || [P.top[0] - 2, P.top[1] + 4], dn = [1, 2, 2, 3, 3, 2, 2, 1, 1];
      const f = dn.map(d => ({ p: DOWN(d) })).concat([{}]);
      return { ms: 90, hit: 3, f: fxOn(f, (q, i) => { if (i >= dn.length) return; const c = at(hp, q, 3), fx = []; for (let j = 0; j < 3; j++) { const a = i - j * 2; if (a < 0 || a > 6) continue; fx.push(['glyph', 'z', c[0] - 4 - a * 4 - j * 2, c[1] - 6 - a * 5]); } return fx; }) };
    }
    if (st === 'flap') {
      const ws = (r.wings || ['wing', 'wing2']).map(n => P.limb[n]).filter(Lm => Lm && Lm.n > 3 && Lm.pivot);
      if (ws.length && r.wingMove) {                          // 날개를 따로 움직이면 날개 끝이 떨어져 보여서 기본은 몸 전체로 떠오르기만
        const Pw = k => Object.fromEntries(ws.map(Lm => [Lm.name, [k > 0 ? 0 : Math.sign(Lm.def.flap || 1) * -1, Math.round(k > 0 ? 2 * k : 3 * k)]])), seq = [-0.4, 1, -1, 1, -1, 1, -0.5, 0.3, 0];
        const f = seq.map((k, i) => (i === seq.length - 1 ? {} : { g: [0, -Math.round(Math.abs(Math.sin(i * 0.7)) * 3)], p: Pw(k) }));
        return { ms: 80, hit: 3, f: fxOn(f, (q, i) => (seq[i] === 1 || seq[i - 1] === 1 ? [['gust', MOT.OX + B[0] + G(q)[0] - 2, MOT.OY + midY + G(q)[1], i / 8]] : null)) };
      }
      const seq = [0, -2, -4, -3, -5, -3, -4, -2, 0];
      const f = seq.map((v, i) => (i === seq.length - 1 ? {} : { g: [0, v] }));
      return { ms: 80, hit: 3, f: fxOn(f, (q, i) => (i >= 2 && i <= 6 ? [['gust', MOT.OX + B[0] + G(q)[0] - 2, MOT.OY + midY + G(q)[1], i / 8]] : null)) };
    }
    if (st === 'guard') {
      const pt = r.point || (P.armL ? P.armL.tip : P.armFront || [B[0] + 6, midY]), gs = [0, 0, 3, 5, 4, 2, 0, 0];
      const f = [{ p: DOWN(1) }, { g: [-1, 0], p: DOWN(1) }, { g: [-1, 0], bright: 1 }, { g: [-1, 0], bright: 2 }, { g: [-1, 0], bright: 1 }, { g: [-1, 0] }, {}, {}];
      return { ms: 80, hit: 3, f: fxOn(f, (q, i) => { if (!gs[i]) return; const c = at(pt, q, 4); return [['aura', gs[i] > 3 ? 2 : 1], ['spark', c[0], c[1], gs[i]]]; }) };
    }
    if (st === 'rain') {
      const cl = r.cloud || [B[0], B[1], B[2], B[1] + 14];
      const f = [{ p: DOWN(1) }, { bright: 1 }, { bright: 1 }, {}, {}, { bright: 1 }, {}, {}, {}];
      return { ms: 80, hit: 3, f: fxOn(f, (q, i) => { if (i < 1 || i > 7) return; const x0 = MOT.OX + cl[0] + G(q)[0], x1 = MOT.OX + cl[2] + G(q)[0], y0 = MOT.OY + cl[3] + G(q)[1]; return [['rain', x0 - 4, x1 + 4, y0, y0 + 36, 7 + i], ['spark', Math.round((x0 + x1) / 2), MOT.OY + cl[1] + G(q)[1] + 2, i % 2 ? 3 : 1]]; }) };
    }
    // aura (기운 모으기): 웅크렸다가 빛이 몸을 감싸고 알갱이가 피어오름
    const f = [{ p: DOWN(1) }, { p: DOWN(2) }, { g: [0, -2], p: { 1: [0, 2] }, bright: 1 }, { g: [0, -2], p: { 1: [0, 2] }, bright: 2 }, { g: [0, -2], p: { 1: [0, 2] }, bright: 2 }, { g: [0, -1], p: { 1: [0, 1] }, bright: 1 }, {}, {}];
    return { ms: 80, hit: 3, f: fxOn(f, (q, i) => { const fx = []; if (i >= 2 && i <= 5) fx.push(['aura', i === 3 || i === 4 ? 2 : 1]); if (i >= 2 && i <= 6) fx.push(rise(q, 4, i * 4)); return fx; }) };
  }
  // 맞기·쓰러짐·승리: 통째로 돌리지 않음 (돌리면 도트가 깨짐). 쓰러질 땐 땅으로 가라앉으며 어두워짐
  if (name === 'hit') {
    return { ms: 60, f: [
      { white: 1, g: [3, 0], p: { 3: [2, 0] } }, { g: [5, 0], p: { 3: [3, 0], 2: [1, 0] } },
      { white: 1, g: [4, 0], p: { 3: [3, 0], 2: [1, 0] } }, { g: [3, 0], p: { 3: [2, 0] } },
      { g: [2, 0], p: { 3: [1, 0] } }, { g: [1, 0] }, {}] };
  }
  if (name === 'faint') {
    if (kind === 'float') return { ms: 70, f: [
      { white: 1, g: [3, 0], p: { 3: [2, 0] } }, { g: [5, 1], p: { 3: [3, 1] }, dim: 1 }, { g: [6, 4], p: { 3: [3, 2] }, dim: 1 },
      { g: [6, 8], dim: 2, fade: 3 }, { g: [6, 12], dim: 2, fade: 6 }, { g: [6, 16], dim: 3, fade: 10 }, { g: [6, 19], dim: 3, fade: 14 }, { g: [6, 21], dim: 3, fade: 16 }] };
    const h = B[3] - B[1] + 2, sk = [0, 0, 0, 3, 8, 16, 28, 44, 64, h];
    return { ms: 70, f: sk.map((v, i) => ({ white: i === 0 ? 1 : 0, g: [[3, 5, 4, 3, 3, 3, 3, 3, 3, 3][i], 0], p: i >= 1 && i <= 2 ? { 3: [1, i], 2: [0, i] } : undefined, sink: Math.min(v, h), dim: Math.min(3, Math.ceil(i / 2)) })) };
  }
  if (name === 'win') {
    const sm = kind === 'object' || r.seated ? 3 : 1;                     // 물건(석상·상자)은 작게 들썩
    const f0 = [
      { p: DOWN(2) }, { g: [0, -6], p: { 1: [0, 2] } }, { g: [0, -9], p: { 1: [0, -1] }, bright: 1 },
      { g: [0, -6], p: { 1: [0, 1] }, bright: 1 }, { p: DOWN(2) },
      { G: 3 }, { G: 5 }, { G: 2 }, {}, { g: [0, -3] }, { p: DOWN(1) }, {}];
    const f = f0.map(q => (q.g && sm > 1 ? { ...q, g: [q.g[0], Math.round(q.g[1] / sm)] } : q));
    return { ms: 80, f: fxOn(f, q => {
      if (!q.G) return; const s = q.G; delete q.G;
      const tp = P.armL ? ptOf(P.armL, P.tip, q) : [MOT.OX + G(q)[0] + P.top[0], MOT.OY + G(q)[1] + P.top[1] - 2];
      return [['glint', tp[0], tp[1], s]];
    }) };
  }
  return null;
}
// 동작 한 개: 프레임을 한 장씩 만들 수 있게 (frame(i)). 같은 자세를 돌리기만 하는 프레임은 8배 그림을 한 번만 만들어요
// mana: 효과 색 속성 (없으면 리그/캐릭터 속성)
function motionPlan(P, name, mana) {
  const M = motionPoses(P, name); if (!M) return null;
  const mk = mana || P.mana;
  // 쓰러질 때: 뒤쪽 발끝 기준으로 돌려서(땅 밑으로 안 꺼지게) 누운 만큼 앞으로 당겨 무대 안에 둠
  const pivF = [MOT.OX + P.box[2] + 1, MOT.OY + P.box[3] + 1], slide = Math.max(0, MOT.OX + P.box[2] + (P.box[3] - P.box[1]) - MOT.W + 6);
  const big = {};
  const frame = i => {
    const q = M.f[i];
    let img = pose(P, q);
    if (q.rot) {
      const g = q.g || [0, 0], B = P.box;
      const piv = q.rp === 'c' ? [MOT.OX + (B[0] + B[2] + 1) / 2 + g[0], MOT.OY + (B[1] + B[3] + 1) / 2 + g[1]] : q.rp === 'b' ? [MOT.OX + (B[0] + B[2] + 1) / 2 + g[0], MOT.OY + B[3] + 1 + g[1]] : [pivF[0] + g[0], pivF[1] + g[1]];
      const key = JSON.stringify({ ...q, rot: 0, dim: 0, fade: 0, fx: 0 });
      img = rotAll(P, img, q.rot, piv, big[key] || (big[key] = {}));
      const sl = !q.rp && q.rot > 0 ? Math.round(slide * Math.sin(q.rot * Math.PI / 180)) : 0;
      if (sl > 0) { const o = new Int16Array(img.length); for (let y = 0; y < MOT.H; y++) for (let x = sl; x < MOT.W; x++) o[y * MOT.W + x - sl] = img[y * MOT.W + x]; img = o; }
    }
    if (q.sink) {                                             // 땅 밑으로 가라앉기: 아래로 밀고 발밑 줄 아래는 지움
      const gy = MOT.OY + P.box[3] + 1, o = new Int16Array(img.length);
      for (let y = 0; y + q.sink < gy; y++) for (let x = 0; x < MOT.W; x++) o[(y + q.sink) * MOT.W + x] = img[y * MOT.W + x];
      img = o;
    }
    if (q.dim) recolor(P, img, 1 - 0.16 * q.dim, 0);
    if (q.fade) fadeOut(img, q.fade);
    if (q.fx) motFx(P, img, q.fx, mk, i);
    return img;
  };
  return { ms: M.ms, hit: M.hit || 0, n: M.f.length, frame, poses: M.f };
}
// 동작 한 개의 프레임들 (색 번호 배열 목록)
function motionFrames(P, name, mana) {
  const M = motionPlan(P, name, mana); if (!M) return null;
  return { ms: M.ms, hit: M.hit, poses: M.poses, frames: Array.from({ length: M.n }, (_, i) => M.frame(i)) };
}
if (typeof module !== 'undefined') module.exports = { MOT, IDLE_LEN, IDLE_MS, ATK_STYLES, CAST_STYLES, MANA, rigPrep, idleFrame, motionPoses, motionPlan, motionFrames, pose };
