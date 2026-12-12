// ===== 16면 주사위 =====
// 8각 쌍뿔(위 8면 + 아래 8면) 모양을 3D로 돌려서, 한 픽셀씩 직접 칠한다 (안티앨리어싱 없음 → 도트 느낌 유지)
const DIE = (() => {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const mmul = (A, B) => { const C = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]; return C; };
  const mvec = (M, v) => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
  const rot = (u, a) => { const [x, y, z] = norm(u), c = Math.cos(a), s = Math.sin(a), t = 1 - c; return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c]; };

  // 모양: 허리 8각형 + 위·아래 꼭짓점. 마주 보는 면의 합은 17 (진짜 주사위처럼)
  const ring = [], H = 1.2;
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; ring.push([Math.cos(a), 0, Math.sin(a)]); }
  const TOPN = [1, 9, 3, 11, 5, 13, 7, 15];
  const faces = [];
  const add = (apex, a, b, num) => {
    let v = [apex, a, b], n = norm(cross(sub(a, apex), sub(b, apex)));
    const c = [(apex[0] + a[0] + b[0]) / 3, (apex[1] + a[1] + b[1]) / 3, (apex[2] + a[2] + b[2]) / 3];
    if (dot(n, c) < 0) { v = [apex, b, a]; n = n.map(x => -x); }
    faces.push({ v, n, c, apex, num });
  };
  for (let k = 0; k < 8; k++) add([0, H, 0], ring[k], ring[(k + 1) % 8], TOPN[k]);
  for (let k = 0; k < 8; k++) add([0, -H, 0], ring[k], ring[(k + 1) % 8], 17 - TOPN[(k + 4) % 8]);

  // 결과 면이 정면을 보고, 꼭짓점이 위를 향하게 서는 자세 (+살짝 기울여 입체감)
  const TILT = mmul(rot([0, 1, 0], -0.05), rot([1, 0, 0], -0.4));
  function restPose(num) {
    const f = faces.find(x => x.num === num) || faces[0];
    const z = f.n, u = norm(sub(f.apex, f.c));
    const y = norm(sub(u, z.map(v => v * dot(u, z)))), x = cross(y, z);
    return mmul(TILT, [x[0], x[1], x[2], y[0], y[1], y[2], z[0], z[1], z[2]]);
  }

  // 색 (상아색 주사위)
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const RAMP = ['#fffbf0', '#f7ebcf', '#e8d3a8', '#cbad7c', '#9c7c52'].map(hex);
  const EDGE = hex('#a88a5e'), OUT = hex('#1b1726'), INK = hex('#3b2030'), INK2 = hex('#9a7a58');
  const L = norm([-0.35, 0.5, 0.8]);

  const cache = {};
  function surface(DS) {
    if (!cache[DS]) { const c = document.createElement('canvas'); c.width = c.height = DS; const x = c.getContext('2d'); cache[DS] = { c, x, img: x.createImageData(DS, DS) }; }
    return cache[DS];
  }
  // R: 회전, S: 반지름(픽셀), opts.hi: 강조할 면 번호, opts.hiCol: 그 면 숫자 색
  function render(R, S, DS, opts = {}) {
    const sf = surface(DS), d = sf.img.data;
    d.fill(0);
    const set = (x, y, c) => { if (x < 0 || y < 0 || x >= DS || y >= DS) return; const i = (y * DS + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; };
    const P = v => { const p = mvec(R, v); return [DS / 2 + p[0] * S, DS / 2 - p[1] * S, p[2]]; };
    const vis = [];
    for (const f of faces) {
      const nw = mvec(R, f.n);
      if (nw[2] <= 0.02) continue;
      vis.push({ f, nw, z: mvec(R, f.c)[2], p: f.v.map(P) });
    }
    vis.sort((a, b) => a.z - b.z);
    for (const o of vis) {
      const lum = dot(o.nw, L);
      const tone = lum > 0.9 ? 0 : lum > 0.72 ? 1 : lum > 0.5 ? 2 : lum > 0.25 ? 3 : 4;
      o.col = RAMP[tone];
      const [[ax, ay], [bx, by], [cx, cy]] = o.p;
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-6) continue;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(DS - 1, Math.ceil(Math.max(ax, bx, cx)));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(DS - 1, Math.ceil(Math.max(ay, by, cy)));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const X = x + 0.5, Y = y + 0.5;
        const w0 = ((bx - X) * (cy - Y) - (by - Y) * (cx - X)) / area, w1 = ((cx - X) * (ay - Y) - (cy - Y) * (ax - X)) / area;
        if (w0 >= -1e-3 && w1 >= -1e-3 && 1 - w0 - w1 >= -1e-3) set(x, y, o.col);
      }
    }
    // 모서리 선
    const line = (x0, y0, x1, y1, c) => {
      x0 = Math.round(x0 - 0.5); y0 = Math.round(y0 - 0.5); x1 = Math.round(x1 - 0.5); y1 = Math.round(y1 - 0.5);
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
      let e = dx + dy;
      for (;;) { set(x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
    };
    for (const o of vis) if (o.nw[2] > 0.12) for (let k = 0; k < 3; k++) { const a = o.p[k], b = o.p[(k + 1) % 3]; line(a[0], a[1], b[0], b[1], EDGE); }
    // 숫자 (정면에 가까운 면만)
    for (const o of vis) {
      if (o.nw[2] < 0.5) continue;
      const s = String(o.f.num), w = s.length * 4 - 1;
      const cp = P(o.f.c), ap = P(o.f.apex);
      const ox = Math.round(cp[0] - w / 2 + (cp[0] - ap[0]) * 0.08), oy = Math.round(cp[1] - 2.5 + (cp[1] - ap[1]) * 0.12);
      const col = opts.hi === o.f.num && opts.hiCol ? hex(opts.hiCol) : o.nw[2] > 0.78 ? INK : INK2;
      [...s].forEach((ch, i) => FONT35[ch].forEach((r, gy) => [...r].forEach((px, gx) => { if (px === '#') set(ox + i * 4 + gx, oy + gy, col); })));
    }
    // 바깥 테두리
    const a = new Uint8Array(DS * DS);
    for (let i = 0; i < DS * DS; i++) a[i] = d[i * 4 + 3];
    for (let y = 0; y < DS; y++) for (let x = 0; x < DS; x++) {
      if (a[y * DS + x]) continue;
      if ((x > 0 && a[y * DS + x - 1]) || (x < DS - 1 && a[y * DS + x + 1]) || (y > 0 && a[(y - 1) * DS + x]) || (y < DS - 1 && a[(y + 1) * DS + x])) set(x, y, OUT);
    }
    sf.x.putImageData(sf.img, 0, 0);
    return sf.c;
  }
  const randAxis = () => norm([Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1]);
  return { faces, restPose, render, rot, mmul, randAxis };
})();

// 작은 아이콘(HUD 칩용)
function dieIconURL(num) {
  const c = DIE.render(DIE.restPose(num || 16), 6.2, 18);
  return c.toDataURL();
}

// ---------- 굴리는 연출 ----------
const DICE_T = { fall: 380, b1: 720, b2: 900, rest: 1150, hold: 1700 };
function diceKindCol(fxId) { return DICE_KIND[DICE_FX[fxId].kind].color; }
function renderDiceChip() {
  const el = $('bDice');
  if (!run || !run.fx || run.diceShown !== run.wave) { el.style.display = 'none'; return; }
  const f = DICE_FX[run.fx];
  el.style.display = 'flex';
  el.style.setProperty('--k', diceKindCol(run.fx));
  $('dChipI').src = dieIconURL(run.face);
  $('dChipN').textContent = run.face;
  $('dChipT').textContent = f.name;
}
function rollDice(face, fxId) {
  return new Promise(resolve => {
    const lay = $('dLay'), cv = $('dCv'), card = $('dCard');
    const { W, H, s } = stageDim;
    cv.width = W; cv.height = H; cv.style.width = W * s + 'px'; cv.style.height = H * s + 'px';
    const g = cv.getContext('2d');
    const DS = Math.max(40, Math.min(64, Math.round(Math.min(W, H) * 0.34) & ~1)), S0 = DS * 0.33;
    const f = DICE_FX[fxId], kc = diceKindCol(fxId);
    const final = DIE.restPose(face), axis = DIE.randAxis(), spins = (5 + Math.random() * 2) * Math.PI;
    const groundY = Math.round(H * 0.6), sp = () => speed;
    const parts = [];
    let t0 = now(), skip = false, revealed = false, done = false, lastTick = 0, flyT = 0;
    card.className = 'dcard nt'; card.innerHTML = '';
    lay.classList.add('on');
    SFX.play('diceRoll');
    const dust = (x, y, n, col) => { for (let i = 0; i < n; i++) parts.push({ x, y, vx: (Math.random() - 0.5) * 2.4, vy: -Math.random() * 1.2, life: 1, col, sz: Math.random() < 0.4 ? 2 : 1 }); };
    const hits = [DICE_T.fall, DICE_T.b1, DICE_T.b2];
    let hitIdx = 0;
    const reveal = () => {
      revealed = true;
      SFX.play(f.kind === 'good' ? 'diceGood' : f.kind === 'bad' ? 'diceBad' : 'diceField');
      for (let i = 0; i < 26; i++) { const a = Math.random() * Math.PI * 2, v = 0.8 + Math.random() * 1.8; parts.push({ x: W / 2, y: groundY - S0, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.6, life: 1.4, col: i % 3 ? kc : '#ffffff', sz: i % 4 ? 1 : 2, spark: true }); }
      card.innerHTML = `<div class="dnum" style="background:${kc}">${face}</div><div class="dtx"><b>${esc(f.name)}</b><small>${esc(f.desc)}</small></div><span class="dkind" style="background:${kc}">${DICE_KIND[f.kind].name}</span>`;
      card.classList.add('on');
    };
    const finish = () => { if (done) return; done = true; run.diceShown = run.wave; lay.classList.remove('on'); card.classList.remove('on'); g.clearRect(0, 0, W, H); renderDiceChip(); resolve(); };
    lay.onclick = () => { if (!revealed) skip = true; else if (!flyT) flyT = now(); };
    const frame = () => {
      if (done) return;
      let t = (now() - t0) * sp();
      if (skip && t < DICE_T.rest) { t0 = now() - DICE_T.rest / sp(); t = DICE_T.rest; hitIdx = 3; }
      g.clearRect(0, 0, W, H);
      // 배경 살짝 어둡게
      const dim = Math.min(1, t / 250) * (flyT ? Math.max(0, 1 - (now() - flyT) * sp() / 300) : 1);
      g.fillStyle = `rgba(14,11,22,${0.45 * dim})`; g.fillRect(0, 0, W, H);
      // 위치: 떨어짐 → 두 번 튕김 → 멈춤
      let x, y;
      const X0 = W * 0.22, X1 = W * 0.5;
      if (t < DICE_T.fall) { const k = t / DICE_T.fall; x = X0 + (X1 - X0) * 0.55 * k; y = -DS + (groundY + DS) * k * k; }
      else if (t < DICE_T.b1) { const k = (t - DICE_T.fall) / (DICE_T.b1 - DICE_T.fall); x = X0 + (X1 - X0) * (0.55 + 0.35 * k); y = groundY - H * 0.2 * 4 * k * (1 - k); }
      else if (t < DICE_T.b2) { const k = (t - DICE_T.b1) / (DICE_T.b2 - DICE_T.b1); x = X0 + (X1 - X0) * (0.9 + 0.1 * k); y = groundY - H * 0.07 * 4 * k * (1 - k); }
      else { x = X1; y = groundY; }
      while (hitIdx < hits.length && t >= hits[hitIdx]) { SFX.play('diceHit'); dust(x, groundY + S0 * 0.9, 8 - hitIdx * 2, '#d9cfb8'); hitIdx++; }
      // 회전: 점점 느려지다가 결과 면에서 정확히 멈춤
      const k = Math.min(1, t / DICE_T.rest), ease = 1 - Math.pow(1 - k, 3);
      const R = DIE.mmul(final, DIE.rot(axis, spins * (1 - ease)));
      if (!revealed && now() - lastTick > (60 + ease * 140) / sp() && k < 0.98) { lastTick = now(); SFX.play('diceTick'); }
      if (t >= DICE_T.rest && !revealed) reveal();
      // 크기: 멈출 때 살짝 튀어오름, 끝나면 작아지며 오른쪽 위 칩으로 날아감
      let S = S0, fx_ = 0, fy_ = 0;
      if (revealed) { const r = (t - DICE_T.rest) / 260; if (r < 1) S = S0 * (1 + 0.18 * Math.sin(r * Math.PI)); }
      if (flyT) {
        const q = Math.min(1, (now() - flyT) * sp() / 320), e = q * q;
        S = S0 * (1 - 0.8 * e); fx_ = (W - 18 - x) * e; fy_ = (14 - y) * e;
        if (q >= 1) return finish();
      } else if (revealed && t > DICE_T.rest + DICE_T.hold) flyT = now();
      // 그림자
      const hgt = Math.max(0, groundY - y), sw = Math.max(4, Math.round(S0 * (1.1 - hgt / H)));
      if (!flyT) { g.fillStyle = 'rgba(0,0,0,0.35)'; for (let dy = -1; dy <= 1; dy++) { const hw = Math.round(sw * Math.sqrt(1 - (dy / 2) ** 2)); g.fillRect(Math.round(x - hw), Math.round(groundY + S0 * 1.05 + dy), hw * 2, 1); } }
      // 결과 빛 고리
      if (revealed && !flyT) {
        const r = (t - DICE_T.rest) / 500;
        if (r < 1) { g.fillStyle = kc; const rad = S0 * (1.1 + r * 1.3); for (let a = 0; a < 48; a++) { if ((a + Math.floor(r * 10)) % 3 === 0) continue; const an = a / 48 * Math.PI * 2; g.fillRect(Math.round(x + Math.cos(an) * rad), Math.round(y + Math.sin(an) * rad * 0.9), 2, 2); } }
      }
      // 주사위
      const img = DIE.render(R, S, DS, revealed ? { hi: face, hiCol: kc } : {});
      g.drawImage(img, Math.round(x + fx_ - DS / 2), Math.round(y + fy_ - DS / 2));
      // 먼지·반짝이
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]; p.x += p.vx * sp(); p.y += p.vy * sp(); p.vy += 0.06 * sp(); p.life -= 0.03 * sp();
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        g.globalAlpha = Math.min(1, p.life); g.fillStyle = p.col;
        if (p.spark && p.sz === 2) { g.fillRect(Math.round(p.x) - 1, Math.round(p.y), 3, 1); g.fillRect(Math.round(p.x), Math.round(p.y) - 1, 1, 3); }
        else g.fillRect(Math.round(p.x), Math.round(p.y), p.sz, p.sz);
        g.globalAlpha = 1;
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}

// ---------- 이번 판 주사위 16면 보기 ----------
function openDiceSheet() {
  if (!run) return;
  const rows = run.die.map((id, i) => {
    const f = DICE_FX[id], kc = DICE_KIND[f.kind].color, on = run.face === i + 1;
    return `<div class="dface ${on ? 'on' : ''}"><span class="dn" style="background:${kc}">${i + 1}</span><span><b>${esc(f.name)}</b><small>${esc(f.desc)}</small></span></div>`;
  }).join('');
  const cnt = k => run.die.filter(id => DICE_FX[id].kind === k).length;
  openSheet(`<h3><img class="pix" alt="" src="${dieIconURL(run.face || 16)}" style="width:28px;height:28px;vertical-align:middle"> 이번 판 주사위</h3>
    <p style="margin:-4px 0 8px;color:#6b5d44;font-size:12px">층을 시작할 때마다 굴려요. 면마다 확률 1/16 · 좋음 ${cnt('good')} · 나쁨 ${cnt('bad')} · 필드 ${cnt('field')}</p>
    <div class="dlist">${rows}</div><button class="pb dk nt" id="dClose" style="width:100%;margin-top:8px">닫기</button>`);
  $('dClose').onclick = closeSheet;
}
$('bDice').onclick = () => { SFX.play('select'); openDiceSheet(); };

window.__dot.DIE = DIE; window.__dot.rollDice = rollDice;
