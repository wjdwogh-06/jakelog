// ===== 특별 층 소품: 돼지마차 상점 · 보물상자 =====
// 배경과 같은 1:1 도트로 그려요 (scenes.js 의 raster·C 를 같이 써요)
const PROP_INK = '#1b1726';
const propCache = {};
// 바깥 테두리 한 칸
function propOutline(R, col = PROP_INK) {
  const o = C(col), edge = [];
  for (let y = 0; y < R.H; y++) for (let x = 0; x < R.W; x++)
    if (!R.has(x, y) && (R.has(x - 1, y) || R.has(x + 1, y) || R.has(x, y - 1) || R.has(x, y + 1))) edge.push([x, y]);
  for (const [x, y] of edge) R.set(x, y, o);
}
function propEllipse(R, cx, cy, rx, ry, col) {
  for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) if ((x / rx) ** 2 + (y / ry) ** 2 <= 1.02) R.set(cx + x, cy + y, col);
}

// ---------- 돼지마차 ----------
// 왼쪽을 보고 서 있는 마차. 앞에서 분홍 돼지 상인이 끌어요. frame: 0~3 (바퀴 돌기·돼지 걸음)
const WAGON = { W: 92, H: 62, lantern: [27, 27], bell: [16, 46], sign: [33, 22], snout: [2, 41] };
function wagonFrame(f) {
  const key = 'wagon' + f; if (propCache[key]) return propCache[key];
  const R = raster(WAGON.W, WAGON.H);
  const wood = C('#9a6a3e'), woodD = C('#7e5532'), woodL = C('#c08a56'), seam = C('#5e3b22'), post = C('#6e4a2e');
  // 바닥 틀 + 축
  R.rect(36, 46, 50, 3, C('#4a3020')); R.rect(36, 46, 50, 1, C('#6e4a2e'));
  // 몸통: 가로 널빤지
  for (let y = 30; y < 47; y++) for (let x = 34; x < 87; x++) {
    let c = Math.floor((y - 30) / 4) % 2 ? woodD : wood;
    if ((y - 30) % 4 === 0 && y > 30) c = seam;
    if (x === 34 || x === 86) c = post;
    if (y === 30) c = woodL;
    if ((x * 7 + y * 3) % 23 === 0 && c !== seam) c = woodL;   // 나뭇결
    R.set(x, y, c);
  }
  // 가게 창: 어두운 안쪽 + 선반 + 물건
  for (let y = 33; y < 43; y++) for (let x = 44; x < 76; x++) R.set(x, y, C(y < 35 ? '#2a1a12' : '#3a2418'));
  R.rect(43, 42, 34, 2, woodL); R.rect(43, 44, 34, 1, seam);   // 판매대
  const goods = [
    [46, '#e0544c', '#ff9a8a'], [50, '#3d8fe0', '#9fd4ff'], [54, '#5fd38a', '#c8ffd8'], [58, '#9b59d6', '#d6b4f5'],
  ];
  for (const [x, a, b] of goods) { R.rect(x, 38, 3, 4, C(a)); R.set(x, 38, C(b)); R.rect(x + 1, 36, 1, 2, C('#e9d5a1')); R.set(x + 1, 35, C('#9a6431')); }   // 물약 병
  R.rect(63, 39, 6, 3, C('#e9d5a1')); R.rect(63, 39, 6, 1, C('#fff6e0')); R.set(62, 40, C('#c4a96a')); R.set(69, 40, C('#c4a96a'));   // 두루마리
  for (const [x, y] of [[71, 41], [73, 41], [72, 40], [74, 40], [73, 39]]) { R.set(x, y, C('#f2c230')); R.set(x + 1, y, C('#b58612')); }   // 금화 더미
  R.rect(46, 33, 28, 1, C('#6e4a2e'));   // 위 선반
  for (const [x, c] of [[48, '#f2c230'], [53, '#e0544c'], [58, '#4fd6c0'], [63, '#f58ab9'], [68, '#f2c230']]) { R.rect(x, 34, 2, 2, C(c)); }   // 위 선반 작은 것들
  // 창 위 차양 (분홍·크림 줄무늬, 물결 끝단)
  for (let x = 40; x < 80; x++) {
    const stripe = Math.floor((x - 40) / 4) % 2 ? '#fff1dc' : '#f29ab4', dk = Math.floor((x - 40) / 4) % 2 ? '#e8d4b8' : '#d9738f';
    for (let y = 27; y < 32; y++) R.set(x, y, C(y === 27 ? dk : stripe));
    const hem = 32 + (Math.abs(((x - 40) % 4) - 1.5) < 1 ? 1 : 0);
    for (let y = 32; y <= hem; y++) R.set(x, y, C(stripe));
  }
  // 둥근 천 지붕 (분홍·크림 줄무늬 + 그늘)
  for (let x = 31; x < 89; x++) {
    const u = (x - 60) / 29, top = Math.round(7 + u * u * 11);
    for (let y = top; y < 27; y++) {
      const st = Math.floor((x - 31) / 6) % 2, shade = x > 78 || y > 23;
      let c = st ? (shade ? '#e8d4b8' : '#fff1dc') : (shade ? '#d9738f' : '#f29ab4');
      if (y === top) c = st ? '#ffffff' : '#ffc0d0';
      R.set(x, y, C(c));
    }
  }
  for (let x = 31; x < 89; x += 3) R.set(x, 27, C('#b85a74'));   // 지붕 끝 바느질
  R.rect(30, 26, 60, 1, C('#8a5a34'));   // 지붕 테두리
  // 지붕 위 작은 깃발
  R.rect(60, 1, 1, 7, C('#6e4a2e')); R.rect(61, 1, 5, 3, C('#f2c230')); R.set(63, 2, C('#e0544c'));
  // 앞쪽 간판 (금화 그림)
  const [sx, sy] = WAGON.sign;
  R.line(sx - 2, 27, sx - 2, sy - 1, C('#4a3020')); R.line(sx + 4, 27, sx + 4, sy - 1, C('#4a3020'));
  R.rect(sx - 4, sy, 11, 8, C('#b07a48')); R.rect(sx - 4, sy, 11, 1, C('#d8a86a')); R.rect(sx - 4, sy + 7, 11, 1, C('#6e4a2e'));
  R.disc(sx + 1, sy + 4, 2, C('#f2c230')); R.set(sx + 1, sy + 3, C('#fff0a0')); R.set(sx + 2, sy + 5, C('#b58612'));
  // 등불 고리 + 등불
  const [lx, ly] = WAGON.lantern;
  R.line(31, 24, lx, 24, C('#4a3020')); R.line(lx, 24, lx, ly - 3, C('#4a3020'));
  R.rect(lx - 2, ly - 2, 5, 6, C('#2a1e18')); R.rect(lx - 1, ly - 1, 3, 4, C('#ffd27a')); R.set(lx, ly + 2, C('#f29a3a')); R.rect(lx - 2, ly - 3, 5, 1, C('#4a3020'));
  // 끌채 (마차 → 돼지 멍에)
  R.line(34, 41, 22, 40, C('#6e4a2e')); R.line(34, 42, 22, 41, C('#4a3020'));
  // 바퀴 두 개 (살 8개, 프레임마다 돌아가요)
  const wheel = (cx, cy, r) => {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const d = Math.hypot(x, y); if (d <= r + 0.4 && d >= r - 1.3) R.set(cx + x, cy + y, C(d > r - 0.5 ? '#2a1a12' : '#5e3b22')); }
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 4 + f * Math.PI / 16; const dx = Math.cos(a) * (r - 1.5), dy = Math.sin(a) * (r - 1.5); R.line(Math.round(cx - dx), Math.round(cy - dy), Math.round(cx + dx), Math.round(cy + dy), C('#8a5a34')); }
    R.rect(cx - 1, cy - 1, 3, 3, C('#c9a86a')); R.set(cx, cy, C('#6e4a2e'));
  };
  wheel(46, 51, 8); wheel(77, 51, 8);
  // ----- 돼지 상인 -----
  const pk = C('#f5a6b8'), pkD = C('#d97a8c'), pkL = C('#ffd0da'), pkS = C('#e8788c');
  propEllipse(R, 15, 42, 11, 7, pk);                        // 몸
  for (let x = 6; x < 25; x++) for (let y = 44; y < 50; y++) if (R.has(x, y) && (x - 15) ** 2 / 121 + (y - 42) ** 2 / 49 > 0.55) R.set(x, y, pkD);   // 아래 그늘
  for (let x = 9; x < 21; x++) R.set(x, 36, pkL); for (let x = 11; x < 19; x++) R.set(x, 37, pkL);   // 등 하이라이트
  propEllipse(R, 6, 38, 6, 6, pk);                           // 머리
  R.set(3, 34, pkL); R.set(4, 33, pkL); R.set(5, 33, pkL);
  propEllipse(R, 2, 41, 3, 2, pkS); R.set(1, 41, C('#a8445a')); R.set(3, 41, C('#a8445a'));   // 코
  R.set(7, 37, C(PROP_INK)); R.set(7, 36, C(PROP_INK)); R.set(6, 36, C('#ffffff'));   // 눈
  R.set(8, 40, C('#ff8fa8')); R.set(9, 40, C('#ff8fa8'));   // 볼
  R.line(9, 32, 12, 34, pkD); R.line(10, 31, 12, 33, pkD); R.set(11, 31, pkD);   // 귀
  R.rect(3, 30, 8, 2, C('#3d8a4e')); R.rect(4, 28, 6, 2, C('#3d8a4e')); R.rect(4, 30, 6, 1, C('#f2c230')); R.set(9, 27, C('#e0544c')); R.set(10, 26, C('#e0544c'));   // 상인 모자 + 깃털
  // 멍에 끈 + 방울
  for (let y = 35; y < 49; y++) if (R.has(16, y)) { R.set(16, y, C('#c0392b')); R.set(17, y, C('#8f1f30')); }
  const [bx, by] = WAGON.bell; R.rect(bx - 1, by, 3, 3, C('#f2c230')); R.set(bx - 1, by, C('#fff0a0')); R.set(bx, by + 3, C('#b58612'));
  // 다리 (걸음: 앞·뒤 다리가 번갈아 들려요)
  const step = f % 2;
  for (const [x, up] of [[7, step], [11, 1 - step], [18, 1 - step], [22, step]]) { R.rect(x, 47 - up, 3, 5, pkD); R.rect(x, 52 - up, 3, 1, C('#5e3b2e')); }
  // 꼬불 꼬리
  for (const [x, y] of [[26, 40], [27, 39], [28, 39], [28, 40], [27, 41], [28, 42]]) R.set(x, y, pkD);
  propOutline(R);
  return propCache[key] = toCanvasR(R);
}

// ---------- 보물상자 ----------
const CHEST_PAL = [
  { base: '#8a5a34', light: '#b07a48', dark: '#5e3b22', band: '#5a5a66', bandL: '#9aa2b0', lock: '#c9a86a', gem: '#c9a86a' },   // 나무 상자
  { base: '#9aa6b8', light: '#dde4ee', dark: '#5e6a80', band: '#3a4258', bandL: '#7a84a0', lock: '#c8d2e0', gem: '#6cc2ff' },   // 은 상자
  { base: '#e0a820', light: '#fff0a0', dark: '#a06a10', band: '#8a3a1a', bandL: '#c0582a', lock: '#fff6c8', gem: '#e0344c' },   // 황금 상자
];
const CHEST = { W: 34, H: 30 };
function chestFrame(grade, open) {
  const key = `chest${grade}${open ? 'o' : 'c'}`; if (propCache[key]) return propCache[key];
  const P = CHEST_PAL[grade], R = raster(CHEST.W, CHEST.H);
  const x0 = 3, x1 = 30, by0 = 16, by1 = 28;
  // 몸통
  for (let y = by0; y < by1; y++) for (let x = x0; x <= x1; x++) {
    let c = y === by0 ? P.light : y > by1 - 3 ? P.dark : P.base;
    if (grade === 0 && (y - by0) % 4 === 3) c = P.dark;   // 나무 널빤지
    if (x === x0) c = P.light; if (x === x1) c = P.dark;
    R.set(x, y, C(c));
  }
  if (!open) {
    // 둥근 뚜껑
    for (let x = x0; x <= x1; x++) {
      const u = (x - (x0 + x1) / 2) / ((x1 - x0) / 2), top = Math.round(6 + u * u * 4);
      for (let y = top; y < by0; y++) R.set(x, y, C(y === top ? P.light : y > by0 - 3 ? P.dark : P.base));
    }
  } else {
    // 열린 뚜껑(뒤로 젖혀짐) + 안쪽 빛 + 동전 더미
    for (let x = x0; x <= x1; x++) { const u = (x - (x0 + x1) / 2) / ((x1 - x0) / 2), top = Math.round(2 + u * u * 2); for (let y = top; y < 9; y++) R.set(x, y, C(y === top ? P.light : y > 6 ? '#2a1a12' : P.dark)); }
    for (let x = x0 + 1; x < x1; x++) for (let y = 9; y < by0; y++) R.set(x, y, C(y < 11 ? '#3a2418' : '#5a3a20'));
    for (let i = 0; i < 26; i++) { const x = x0 + 2 + ((i * 7) % (x1 - x0 - 3)), y = by0 - 2 - (i % 4 === 0 ? 2 : i % 3 === 0 ? 1 : 0); R.set(x, y, C('#f2c230')); R.set(x + 1, y, C(i % 2 ? '#b58612' : '#fff0a0')); }
    R.rect(x0 + 6, by0 - 6, 2, 3, C(P.gem)); R.set(x0 + 6, by0 - 6, C('#ffffff'));   // 보석 하나
  }
  // 띠 두 줄 + 자물쇠
  for (const bx of [x0 + 5, x1 - 6]) for (let y = open ? by0 : 7; y < by1; y++) { R.set(bx, y, C(P.band)); R.set(bx + 1, y, C(P.bandL)); }
  if (!open) {
    const cx = Math.round((x0 + x1) / 2);
    R.rect(cx - 2, by0 - 3, 5, 6, C(P.lock)); R.rect(cx - 2, by0 - 3, 5, 1, C('#ffffff')); R.set(cx, by0, C(PROP_INK)); R.set(cx, by0 + 1, C(PROP_INK));
    if (grade) { R.set(cx - 1, by0 - 1, C(P.gem)); R.set(cx + 1, by0 - 1, C(P.gem)); }
  }
  propOutline(R);
  return propCache[key] = toCanvasR(R);
}
