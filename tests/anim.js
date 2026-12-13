// 캐릭터 움직임 검사: node tests/anim.js  (그림은 art/characters/*.png 를 index.html 의 CHAR_ART 로 읽으니 먼저 python3 build.py)
// 모든 그림에 리그가 있는지, 대기 36장에 구멍·번짐이 없는지(칠해진 칸 수), 흔들기 밖의 칸은 숨쉬기만큼만 움직이는지,
// 동작 5개(공격·기술·맞기·쓰러짐·승리)가 만들어지고 부분이 사라지지 않는지, 팔 리그는 팔이 실제로 잘렸는지
const fs = require('fs'), path = require('path');
const A = require('../src/anim.js'), { RIGS } = require('../src/rigs.js');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const s0 = html.indexOf('const CHAR_ART = ') + 'const CHAR_ART = '.length;
const CHAR_ART = JSON.parse(html.slice(s0, html.indexOf(';\n', s0)));
const KEYS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ!#$%&()*+,-/:;<=>?@[]^_{|}~';
const gridOf = k => CHAR_ART[k].rows.map(r => [...r].map(ch => (ch === '.' ? null : CHAR_ART[k].pal[KEYS.indexOf(ch)])));
const errs = [], ok = (c, m) => { if (!c) errs.push(m); };
// 모든 스크립트가 한 범위라서 맨 위 이름이 다른 파일과 겹치면 안 됨 (겹치면 나중 것이 덮어씀)
const top = f => [...fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8').matchAll(/^(?:async )?(?:function|const|let|var) ([A-Za-z_$][\w$]*)/gm)].map(m => m[1]);
const mine = new Set([...top('anim.js'), ...top('rigs.js')]);
for (const f of fs.readdirSync(path.join(__dirname, '..', 'src')).filter(f => f.endsWith('.js') && f !== 'anim.js' && f !== 'rigs.js')) for (const n of top(f)) ok(!mine.has(n), `이름 겹침: ${n} (anim.js/rigs.js 와 ${f})`);
const art = fs.readdirSync(path.join(__dirname, '..', 'art', 'characters')).filter(f => f.endsWith('.png')).map(f => f.slice(0, -4));
for (const k of art) ok(RIGS[k], `${k}: 리그 없음`);
for (const k of Object.keys(RIGS)) ok(art.includes(k), `${k}: 그림 없음`);
const KINDS = ['biped', 'quad', 'bird', 'float', 'heavy', 'object'], ATKS = A.ATK_STYLES, CASTS = A.CAST_STYLES;
const t0 = Date.now(); let frames = 0;
const count = (a, P) => { let n = 0; for (const v of a) if (v && !(P && P.fxSet.has(v))) n++; return n; };
for (const [k, rig] of Object.entries(RIGS)) {
  if (!CHAR_ART[k]) continue;
  ok(KINDS.includes(rig.kind), `${k}: 몸 종류 ${rig.kind}`); ok(ATKS.includes(rig.atk), `${k}: 공격 ${rig.atk}`); ok(!rig.cast || CASTS.includes(rig.cast), `${k}: 기술 ${rig.cast}`);
  const g = gridOf(k), P = A.rigPrep(rig, g), N = P.N, base = count(P.src);
  if (rig.atk === 'swing' && !rig.atkLimb) { ok(P.pivot && P.tip, `${k}: 휘두르기인데 어깨/끝 없음`); ok(count(P.L[4]) > 20, `${k}: 팔이 비었음`); }
  if (rig.arm) ok(count(P.L[4]) > 10 && count(P.L[4]) < base * 0.4, `${k}: 앞팔 ${count(P.L[4])}칸 (전체 ${base})`);
  if (rig.kind !== 'float') ok(P.hip != null, `${k}: 엉덩이 높이 없음`);
  for (const Lm of P.limbs) { ok(Lm.n > 3, `${k}: 부위 ${Lm.name} 가 비었음`); ok(Lm.n < base * 0.6, `${k}: 부위 ${Lm.name} 가 너무 큼 ${Lm.n}/${base}`); }
  for (const n of [rig.atkLimb, rig.castLimb].filter(Boolean)) ok(n === 'arm' ? rig.arm : (rig.limbs || {})[n], `${k}: 없는 부위 ${n}`);
  // 대기: 칠해진 칸이 거의 같고, 흔들기 밖은 숨쉬기만큼 옮긴 원본과 같음
  const inSway = (x, y) => (rig.sway || []).some(w => x >= w.at[0] - 1 && x <= w.at[2] + 1 && y >= w.at[1] - 1 && y <= w.at[3] + 1);
  for (let f = 0; f < A.IDLE_LEN; f++) {
    const fr = A.idleFrame(P, f); frames++;
    ok(Math.abs(count(fr) - base) / base < 0.06, `${k} 대기${f}: 칠해진 칸 ${count(fr)} / 원본 ${base}`);
    if (f % 6) continue;
    let bad = 0, seen = 0;
    const bob = P.bob ? P.bob[f % P.bob.length] : 0, b = P.breath[f % P.breath.length], hb = P.headB[f % P.headB.length];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (inSway(x, y) || (rig.eyes && x >= rig.eyes.at[0] && x <= rig.eyes.at[2] && y >= rig.eyes.at[1] - 3 && y <= rig.eyes.at[3] + 3)) continue;
      const yy = y - bob, near = s => s != null && Math.abs(yy - s) <= 1;
      if (near(P.neck) || near(P.hip)) continue;
      const sy = (P.hip == null || yy < P.hip) ? yy - ((P.neck != null && yy < P.neck) ? hb : b) : yy;
      const want = sy >= 0 && sy < N ? P.src[sy * N + x] : 0;
      if (!want && !fr[y * N + x]) continue;
      seen++; if (fr[y * N + x] !== want) bad++;
    }
    ok(bad === 0, `${k} 대기${f}: 흔들기 밖 ${bad}/${seen}칸이 어긋남`);
  }
  // 동작
  for (const name of ['attack', 'cast', 'hit', 'faint', 'win']) {
    const M = A.motionFrames(P, name);
    ok(M && M.frames.length >= 6, `${k} ${name}: 프레임 없음`); if (!M) continue;
    frames += M.frames.length;
    ok(M.ms >= 50 && M.ms <= 100, `${k} ${name}: 한 장 ${M.ms}ms`);
    if (name === 'faint') { ok(M.frames.length * M.ms <= 750, `${k} 쓰러짐이 너무 김 ${M.frames.length * M.ms}ms`); ok(count(M.frames[M.frames.length - 1]) === 0, `${k} 쓰러짐 끝에 그림이 남음`); continue; }
    if (name === 'attack') ok(M.hit >= 2 && M.hit < M.frames.length, `${k} 공격: 때리는 순간 ${M.hit}`);
    M.frames.forEach((fr, i) => { if (M.poses[i].fade || M.poses[i].white) return; const n = count(fr, P); ok(n >= base * 0.85, `${k} ${name}${i}: 칸 ${n} / 원본 ${base} (부분이 사라짐)`); });
    const last = M.frames[M.frames.length - 1], st = new Int16Array(A.MOT.W * A.MOT.H);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) st[(y + A.MOT.OY) * A.MOT.W + x + A.MOT.OX] = P.src[y * N + x];
    let diff = 0; for (let i = 0; i < st.length; i++) if (st[i] !== last[i]) diff++;
    ok(diff === 0, `${k} ${name}: 끝 프레임이 원래 자세가 아님 (${diff}칸)`);
  }
}
console.log(`${Object.keys(RIGS).length}개 리그, 프레임 ${frames}장, ${Date.now() - t0}ms`);
console.log(errs.length ? errs.slice(0, 40).join('\n') + (errs.length > 40 ? `\n…외 ${errs.length - 40}개` : '') : 'no errors');
process.exitCode = errs.length ? 1 : 0;
