// ===== 칩튠 사운드 (WebAudio로 즉석 합성, 파일 없음) =====
const SFX = (() => {
  let ctx = null, master = null, sfxBus = null, bgmBus = null, noiseBuf = null;
  let mode = 2; // 2 전체, 1 효과음만, 0 끔
  try { const m = localStorage.getItem('dotrogue_sound'); if (m != null) mode = +m; } catch (e) {}
  let track = null, nextTime = 0, step = 0, timer = null, wantTrack = null;

  function ensure() {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        ctx = new AC();
        master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
        sfxBus = ctx.createGain(); sfxBus.connect(master);
        bgmBus = ctx.createGain(); bgmBus.gain.value = 0.55; bgmBus.connect(master);
        noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        applyMode();
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return true;
    } catch (e) { return false; }
  }
  function applyMode() {
    if (!ctx) return;
    sfxBus.gain.value = mode >= 1 ? 1 : 0;
    bgmBus.gain.value = mode === 2 ? 0.55 : 0;
  }
  const mtof = n => 440 * Math.pow(2, (n - 69) / 12);
  // 다른 앱으로 가거나 화면을 끄면 소리를 멈추고(배터리), 돌아오면 이어서. 멈춘 동안 시계가 서서 배경음 박자도 그대로 이어져요
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) { if (ctx.state === 'running') ctx.suspend().catch(() => {}); }
    else if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  });

  function tone(freq, dur, o = {}) {
    if (!ctx) return;
    const t = ctx.currentTime + (o.delay || 0) + 0.005;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || 'square';
    osc.frequency.setValueAtTime(freq, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
    const v = o.vol == null ? 0.12 : o.vol;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.004);
    g.gain.setValueAtTime(v, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    osc.connect(g); g.connect(o.bus || sfxBus);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  function noise(dur, o = {}) {
    if (!ctx) return;
    const t = ctx.currentTime + (o.delay || 0) + 0.005;
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = o.hp ? 'highpass' : 'lowpass'; f.frequency.value = o.freq || 2400;
    const g = ctx.createGain(), v = o.vol == null ? 0.15 : o.vol;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    src.connect(f); f.connect(g); g.connect(o.bus || sfxBus);
    src.start(t); src.stop(t + dur + 0.02);
  }
  const arp = (notes, len, o = {}) => notes.forEach((n, i) => n && tone(mtof(n), len * (o.hold || 1), { ...o, delay: (o.delay || 0) + i * len }));

  const S = {
    blip: () => tone(1320, 0.035, { vol: 0.05 }),
    text: () => tone(1500 + Math.random() * 200, 0.018, { vol: 0.018 }),
    select: () => { tone(880, 0.045, { vol: 0.08 }); tone(1320, 0.06, { vol: 0.08, delay: 0.045 }); },
    back: () => { tone(660, 0.045, { vol: 0.07 }); tone(440, 0.06, { vol: 0.07, delay: 0.045 }); },
    error: () => tone(160, 0.16, { vol: 0.1, to: 90 }),
    move: () => tone(300, 0.09, { type: 'triangle', vol: 0.18, to: 900 }),
    hit: () => { noise(0.12, { freq: 1800, vol: 0.22 }); tone(180, 0.09, { vol: 0.1, to: 70 }); },
    weak: () => noise(0.08, { freq: 700, vol: 0.16 }),
    super: () => { noise(0.2, { freq: 3200, vol: 0.26 }); tone(260, 0.14, { vol: 0.12, to: 60 }); tone(1046, 0.05, { vol: 0.06, delay: 0.02 }); },
    crit: () => { tone(1760, 0.04, { vol: 0.07 }); tone(2349, 0.06, { vol: 0.07, delay: 0.04 }); },
    miss: () => tone(700, 0.12, { type: 'triangle', vol: 0.12, to: 350 }),
    faint: () => tone(620, 0.55, { vol: 0.11, to: 70 }),
    buff: () => arp([72, 76, 79, 84], 0.05, { vol: 0.07 }),
    heal: () => arp([67, 72, 76, 79, 84], 0.045, { type: 'triangle', vol: 0.16 }),
    level: () => arp([72, 76, 79, 84, null, 84], 0.07, { vol: 0.08 }),
    coin: () => { tone(988, 0.06, { vol: 0.07 }); tone(1319, 0.14, { vol: 0.07, delay: 0.06 }); },
    throw: () => tone(280, 0.22, { type: 'triangle', vol: 0.18, to: 1400 }),
    shake: () => { tone(220, 0.04, { vol: 0.08 }); noise(0.04, { freq: 900, vol: 0.08 }); },
    catch: () => { arp([67, 72, 76, 79], 0.08, { vol: 0.08 }); arp([84], 0.3, { vol: 0.08, delay: 0.34 }); arp([76], 0.3, { type: 'triangle', vol: 0.15, delay: 0.34 }); },
    send: () => tone(500, 0.12, { type: 'triangle', vol: 0.15, to: 1100 }),
    pop: () => { noise(0.1, { freq: 6000, hp: true, vol: 0.07 }); tone(660, 0.07, { type: 'triangle', vol: 0.12, to: 1320 }); },   // 등장: 큐브가 터짐
    thud: () => { noise(0.22, { freq: 220, vol: 0.26 }); tone(90, 0.24, { type: 'triangle', vol: 0.22, to: 40 }); },   // 등장: 보스가 떨어져 쿵
    appear: () => { noise(0.18, { freq: 5000, hp: true, vol: 0.08 }); tone(220, 0.15, { type: 'triangle', vol: 0.15, to: 440 }); },
    boss: () => { for (let i = 0; i < 3; i++) { tone(110, 0.16, { vol: 0.12, delay: i * 0.22 }); tone(116, 0.16, { vol: 0.08, delay: i * 0.22 }); } },
    win: () => { arp([72, 72, 72, 76, null, 79], 0.09, { vol: 0.08 }); arp([48, null, null, 52, null, 55], 0.09, { type: 'triangle', vol: 0.18 }); },
    lose: () => { arp([67, 66, 65, 64], 0.2, { vol: 0.08, hold: 0.9 }); arp([43, 42, 41, 40], 0.2, { type: 'triangle', vol: 0.18 }); },
    evoTick: () => tone(1200, 0.03, { vol: 0.05 }),
    evolve: () => { arp([60, 64, 67, 72, 76, 79, 84], 0.07, { vol: 0.08 }); arp([84], 0.5, { vol: 0.08, delay: 0.5 }); arp([48, 55, 60], 0.18, { type: 'triangle', vol: 0.18 }); },
    victory: () => { arp([67, 72, 76, 79, null, 76, 79, null, 84], 0.12, { vol: 0.09 }); arp([48, null, 52, null, 55, null, 60], 0.15, { type: 'triangle', vol: 0.18 }); },
    debuff: () => arp([76, 72, 67, 63], 0.045, { type: 'triangle', vol: 0.12 }),
    thunder: () => { noise(0.08, { freq: 7000, hp: true, vol: 0.22 }); noise(0.9, { freq: 160, vol: 0.3, delay: 0.05 }); tone(60, 0.6, { type: 'triangle', vol: 0.2, to: 35, delay: 0.04 }); },   // 낙뢰
    // 돼지마차 · 보물상자
    bell: () => { for (let k = 0; k < 3; k++) { tone(1568, 0.22, { type: 'triangle', vol: 0.08, delay: k * 0.28 }); tone(2093, 0.16, { type: 'sine', vol: 0.05, delay: k * 0.28 + 0.01 }); } },
    oink: () => { tone(330, 0.09, { type: 'square', vol: 0.07, to: 200 }); tone(300, 0.12, { type: 'square', vol: 0.07, to: 160, delay: 0.13 }); noise(0.05, { freq: 900, vol: 0.05, delay: 0.13 }); },
    sparkle: () => arp([96, 100, 103, 108, 103, 108], 0.035, { type: 'triangle', vol: 0.05 }),
    // 뽑기: 손잡이 딸깍 · 캡슐이 떠오름 · 펑! · 에픽/레전더리 팡파르
    gCrank: () => { noise(0.03, { freq: 3200, hp: true, vol: 0.07 }); tone(180, 0.03, { vol: 0.05 }); },
    gKey: () => tone(1480, 0.05, { vol: 0.06 }),
    gDrop: () => { noise(0.14, { freq: 420, vol: 0.24 }); tone(120, 0.12, { type: 'triangle', vol: 0.2, to: 60 }); noise(0.05, { freq: 2200, vol: 0.06, delay: 0.1 }); },
    gRise: () => { tone(220, 0.62, { type: 'triangle', vol: 0.14, to: 1760 }); noise(0.6, { freq: 5000, hp: true, vol: 0.04 }); },
    gPop: () => { noise(0.18, { freq: 5000, hp: true, vol: 0.18 }); tone(1046, 0.06, { vol: 0.08 }); tone(1568, 0.12, { vol: 0.07, delay: 0.05 }); },
    gEpic: () => { arp([72, 76, 79, 83, 88], 0.06, { vol: 0.08 }); arp([84, 88], 0.2, { type: 'triangle', vol: 0.12, delay: 0.3 }); },
    gLegend: () => { arp([60, 64, 67, 72, 76, 79, 84, 88, 91], 0.06, { vol: 0.08 }); arp([96, 100, 103, 108], 0.05, { type: 'triangle', vol: 0.06, delay: 0.55 }); noise(0.5, { freq: 6500, hp: true, vol: 0.05, delay: 0.5 }); arp([48, 55, 60, 64], 0.15, { type: 'triangle', vol: 0.16 }); },
    chest: () => { tone(150, 0.16, { type: 'sawtooth', vol: 0.06, to: 260 }); noise(0.1, { freq: 1200, vol: 0.12, delay: 0.14 }); arp([72, 76, 79, 84, 88], 0.06, { type: 'triangle', vol: 0.13, delay: 0.2 }); },
    horde: () => { for (let k = 0; k < 4; k++) { noise(0.09, { freq: 320, vol: 0.2, delay: k * 0.11 }); tone(98 + k * 12, 0.1, { type: 'square', vol: 0.06, delay: k * 0.11 }); } tone(196, 0.3, { type: 'sawtooth', vol: 0.05, delay: 0.45, to: 260 }); },
    stone: () => { arp([84, 91, 96], 0.05, { type: 'triangle', vol: 0.1 }); tone(1975, 0.3, { type: 'sine', vol: 0.04, delay: 0.15 }); },
    unlock: () => { arp([60, 64, 67, 72, 76, 79, 84], 0.07, { type: 'square', vol: 0.07 }); arp([84, 88, 91, 96], 0.09, { type: 'triangle', vol: 0.1, delay: 0.5 }); noise(0.4, { freq: 6000, hp: true, vol: 0.05, delay: 0.5 }); },
    guard: () => { tone(880, 0.16, { type: 'triangle', vol: 0.09, to: 1320 }); tone(1320, 0.12, { vol: 0.04, delay: 0.06 }); },
    field: () => { noise(0.3, { freq: 2400, hp: true, vol: 0.06 }); arp([60, 67, 72, 79], 0.07, { type: 'triangle', vol: 0.12 }); },
    status: () => { tone(500, 0.08, { type: 'triangle', vol: 0.14, to: 300 }); tone(380, 0.12, { type: 'triangle', vol: 0.12, to: 200, delay: 0.08 }); },
    diceRoll: () => { for (let i = 0; i < 6; i++) noise(0.025, { freq: 2600 + Math.random() * 1600, vol: 0.07, hp: true, delay: i * 0.045 }); },
    diceTick: () => tone(1900 + Math.random() * 500, 0.014, { vol: 0.035 }),
    diceHit: () => { tone(150, 0.09, { type: 'triangle', vol: 0.22, to: 60 }); noise(0.06, { freq: 1300, vol: 0.16 }); },
    diceGood: () => { arp([72, 76, 79, 84, 88], 0.055, { vol: 0.09 }); tone(2093, 0.12, { type: 'triangle', vol: 0.05, delay: 0.28 }); },
    diceBad: () => arp([67, 63, 60, 55], 0.085, { type: 'triangle', vol: 0.14 }),
    diceField: () => arp([67, 74, 79, 74, 79, 86], 0.05, { type: 'triangle', vol: 0.11 }),
    // 속성별 타격음 (기본 타격음 위에 겹쳐요)
    hitFire: () => { noise(0.24, { freq: 900, vol: 0.16 }); tone(150, 0.16, { type: 'triangle', vol: 0.14, to: 60 }); },
    hitWater: () => { noise(0.16, { freq: 1400, vol: 0.13 }); tone(560, 0.09, { type: 'triangle', vol: 0.1, to: 260 }); tone(820, 0.08, { type: 'triangle', vol: 0.06, to: 420, delay: 0.06 }); },
    hitLeaf: () => { noise(0.1, { freq: 5200, hp: true, vol: 0.12 }); noise(0.09, { freq: 4400, hp: true, vol: 0.09, delay: 0.06 }); },
    hitElec: () => { for (let i = 0; i < 4; i++) tone(900 + Math.random() * 1500, 0.03, { vol: 0.05, delay: i * 0.03 }); noise(0.14, { freq: 4200, hp: true, vol: 0.1 }); },
    hitMetal: () => { tone(1480, 0.2, { vol: 0.045, to: 1380 }); tone(2213, 0.15, { vol: 0.03 }); noise(0.05, { freq: 3200, vol: 0.12 }); },
    hitIce: () => { tone(2637, 0.08, { type: 'triangle', vol: 0.08 }); tone(3136, 0.1, { type: 'triangle', vol: 0.06, delay: 0.04 }); noise(0.1, { freq: 6000, hp: true, vol: 0.08 }); },
    hitShadow: () => { tone(120, 0.26, { type: 'sawtooth', vol: 0.06, to: 50 }); noise(0.18, { freq: 500, vol: 0.12 }); },
    hitNormal: () => tone(170, 0.08, { type: 'triangle', vol: 0.16, to: 70 }),
    heavy: () => { tone(72, 0.32, { type: 'triangle', vol: 0.3, to: 34 }); noise(0.26, { freq: 380, vol: 0.2 }); },
    reroll: () => arp([84, 79, 88, 83, 91], 0.03, { vol: 0.05 }),
  };

  // ---------- BGM (8분음표 단위 시퀀서) ----------
  const R = null;
  const TRACKS = {
    title: { bpm: 112, lead: [72, R, 76, 79, 84, R, 79, 76, 81, R, 79, 76, 72, R, 76, 79, 77, R, 81, 84, 81, R, 77, 72, 79, R, 74, 77, 83, R, 79, R],
      bass: [36, 48, 36, 48, 36, 48, 36, 48, 45, 57, 45, 57, 45, 57, 45, 57, 41, 53, 41, 53, 41, 53, 41, 53, 43, 55, 43, 55, 43, 55, 43, 55], hat: 0 },
    battle: { bpm: 150, lead: [69, R, 72, 76, 74, 72, 71, 72, 69, R, 65, 69, 72, R, 69, 65, 67, R, 71, 74, 72, 71, 69, 67, 68, R, 71, 76, 74, R, 71, 68],
      bass: [45, 57, 45, 57, 45, 57, 45, 57, 41, 53, 41, 53, 41, 53, 41, 53, 43, 55, 43, 55, 43, 55, 43, 55, 40, 52, 40, 52, 40, 52, 40, 52], hat: 1 },
    boss: { bpm: 172, lead: [76, R, 76, 79, 78, 76, 74, 71, 72, R, 72, 76, 74, 72, 71, 69, 74, R, 74, 78, 76, 74, 72, 71, 71, 74, 78, 83, 81, 78, 75, 71],
      bass: [40, 40, 52, 40, 40, 52, 40, 52, 36, 36, 48, 36, 36, 48, 36, 48, 38, 38, 50, 38, 38, 50, 38, 50, 35, 35, 47, 35, 35, 47, 35, 47], hat: 2 },
    // 돼지마차 상점: 통통 튀는 쿵짝 리듬
    shop: { bpm: 136, lead: [72, R, 76, R, 79, 81, 79, R, 77, R, 74, R, 77, 79, 77, R, 76, R, 72, R, 76, 77, 79, R, 74, 76, 77, 74, 72, R, R, R],
      bass: [48, R, 55, 52, 48, R, 55, 52, 50, R, 57, 53, 50, R, 57, 53, 48, R, 55, 52, 45, R, 52, 48, 43, R, 50, 47, 48, R, 43, R], hat: 1 },
  };
  function schedule() {
    if (!ctx || !track) return;
    const tr = TRACKS[track], len = 60 / tr.bpm / 2;
    while (nextTime < ctx.currentTime + 0.25) {
      const i = step % tr.lead.length, dt = nextTime - ctx.currentTime;
      if (tr.lead[i]) tone(mtof(tr.lead[i]), len * 0.9, { vol: 0.045, bus: bgmBus, delay: Math.max(0, dt) });
      if (tr.bass[i]) tone(mtof(tr.bass[i]), len * 0.85, { type: 'triangle', vol: 0.16, bus: bgmBus, delay: Math.max(0, dt) });
      if (tr.hat && (step % 2 === 1 || tr.hat === 2)) noise(0.03, { freq: 7000, hp: true, vol: tr.hat === 2 && step % 2 === 0 ? 0.03 : 0.05, bus: bgmBus, delay: Math.max(0, dt) });
      if (tr.hat && step % 8 === 0) noise(0.09, { freq: 400, vol: 0.12, bus: bgmBus, delay: Math.max(0, dt) });
      nextTime += len; step++;
    }
  }
  function startTrack(name) {
    if (!ctx) return;
    if (track === name) return;
    track = name; step = 0; nextTime = ctx.currentTime + 0.08;
    if (!timer) timer = setInterval(schedule, 90);
  }
  return {
    unlock() { if (ensure() && wantTrack) startTrack(wantTrack); },
    play(name) { if (mode < 1) return; if (!ensure()) return; try { S[name] && S[name](); } catch (e) {} },
    bgm(name) { wantTrack = name; if (!name) { track = null; return; } if (ctx) startTrack(name); },
    get mode() { return mode; },
    setMode(m) {
      mode = Math.max(0, Math.min(2, m | 0));
      try { localStorage.setItem('dotrogue_sound', mode); } catch (e) {}
      ensure(); applyMode(); if (wantTrack) startTrack(wantTrack);
      return mode;
    },
    cycle() {
      mode = (mode + 2) % 3; // 2 → 1 → 0 → 2
      try { localStorage.setItem('dotrogue_sound', mode); } catch (e) {}
      ensure(); applyMode(); if (wantTrack) startTrack(wantTrack);
      return mode;
    },
  };
})();
