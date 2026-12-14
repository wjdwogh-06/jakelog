// ===== 경쟁전: 티어 · 서버 연결 · 매칭 · 실시간 1대1 화면 · 연습 대전 · 티어 선물 상자 =====
// 판 규칙은 엔진(E.pvp…), 점수·매칭·판정은 서버(server/index.js)가 해요. 여기는 화면과 연결만.
// 서버 주소: RANK_SERVER (서버를 올리면 wss://주소 를 넣어요). 비어 있거나 연결이 안 되면 연습(점수 없음)만 돼요.
const RANK_SERVER = '';
const rankUrl = () => (DotSafe.testMode && new URLSearchParams(location.search).get('server')) || RANK_SERVER;
const RANK_RUN_KEY = 'dotrogue-rankrun';   // 50층을 깬 경쟁전 판 기록 (서버에 보내 검사받기 전까지). 백업에는 안 넣어요
const rankNow = () => meta.rank || { pts: 0, w: 0, l: 0, d: 0 };
const myTier = () => rankTier(rankNow().pts);
const tierGifts = () => RANK_TIERS[myTier()].gifts;
// 이 기기 플레이어 번호·비밀값 (서버가 나를 알아보는 값. 백업에 같이 들어가서 기기를 바꿔도 이어져요)
function rankId() {
  const r = () => { const a = new Uint8Array(18); crypto.getRandomValues(a); return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  if (!meta.pid || !/^[A-Za-z0-9_-]{16,40}$/.test(meta.pid)) { meta.pid = r(); meta.pkey = r(); saveMeta(); }
  return { pid: meta.pid, key: meta.pkey };
}

// ---------- 티어 문장(엠블럼) ----------
// 24칸 방패 + 티어마다 다른 무늬 (별 → 별 둘 → 왕관 → 보석 → 큰 다이아 → 날개 왕관). 캔버스에 도트로 그려요
const EMB_SYM = [
  ['...#...', '..###..', '#######', '.#####.', '.##.##.', '##...##'],                                   // 별
  ['.#...#.', '###.###', '.#...#.', '#.#.#.#', '.......', '.......'],                                   // 별 둘
  ['#..#..#', '##.#.##', '#######', '#######', '.......', '.......'],                                   // 왕관
  ['.#####.', '##.#.##', '#######', '.#####.', '..###..', '...#...'],                                   // 보석
  ['..###..', '.#####.', '#######', '.#####.', '..###..', '...#...'],                                   // 다이아
  ['#..#..#', '##.#.##', '#######', '#######', '.#.#.#.', '.......'],                                   // 왕관 (+날개)
];
function drawEmblem(cv, tier, px) {
  const T = RANK_TIERS[tier], N = 28, c = cv.getContext('2d');
  cv.width = cv.height = N * px; c.imageSmoothingEnabled = false; c.clearRect(0, 0, cv.width, cv.height);
  const P = (x, y, col) => { c.fillStyle = col; c.fillRect(x * px, y * px, px, px); };
  const half = y => (y < 3 ? 0 : y < 5 ? 8 : y < 15 ? 9 : Math.max(0, 9 - Math.round((y - 14) * 1.15)));   // 방패 반쪽 폭
  const inS = (x, y) => y >= 3 && y <= 22 && Math.abs(x - 13.5) <= half(y) + 0.5;
  // 날개 (플래티넘부터)
  if (tier >= 3) for (let y = 6; y <= 15; y++) for (let k = 0; k < 4 - Math.abs(y - 9) / 2; k++) { const w = Math.round(k + (y - 6) * 0.15); P(3 - w, y, k ? T.color : T.dark); P(24 + w, y, k ? T.color : T.dark); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (inS(x, y)) {
      const edge = !inS(x - 1, y) || !inS(x + 1, y) || !inS(x, y - 1) || !inS(x, y + 1);
      const lit = x + y < 24, shade = x - y > 0 && y > 12;
      P(x, y, edge ? '#241a2e' : lit ? mix(T.color, '#ffffff', 0.35) : shade ? T.dark : T.color);
    }
  }
  // 가운데 띠와 무늬
  for (let x = 6; x <= 21; x++) if (inS(x, 11) && inS(x - 1, 11) && inS(x + 1, 11)) P(x, 11, mix(T.dark, '#000000', 0.15));
  const S = EMB_SYM[tier], ox = 11, oy = 13;
  S.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') { P(ox + x - 1, oy + y, '#fff8e0'); if (y + 1 < 8) P(ox + x, oy + y + 1, mix(T.dark, '#000000', 0.2)); } }));
  S.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') P(ox + x - 1, oy + y, tier >= 4 ? '#ffffff' : '#fff2b8'); }));
  // 꼭대기 장식 (골드부터 별, 마스터는 3개)
  const stars = tier >= 5 ? [9, 13, 18] : tier >= 2 ? [13] : [];
  for (const sx of stars) { P(sx + 1, 0, '#fff6b0'); P(sx, 1, '#fff6b0'); P(sx + 1, 1, '#ffffff'); P(sx + 2, 1, '#fff6b0'); P(sx + 1, 2, '#fff6b0'); }
  return cv;
}
const emblemURLs = {};
function emblemURL(tier, px = 3) { const k = tier + ':' + px; return emblemURLs[k] || (emblemURLs[k] = drawEmblem(document.createElement('canvas'), tier, px).toDataURL()); }
const tierChip = (tier, pts) => `<span class="tierChip" style="--tc:${RANK_TIERS[tier].color};--td:${RANK_TIERS[tier].dark}"><img class="pix" alt="" src="${emblemURL(tier, 1)}">${RANK_TIERS[tier].name}${pts != null ? ` · ${pts}점` : ''}</span>`;

// ---------- 서버 연결 ----------
const NET = {
  ws: null, st: 'none', me: null, want: false, retry: 0, waits: [], lastErr: '',
  open() {
    const url = rankUrl();
    if (!url) { this.st = 'none'; return; }
    if (this.ws && this.ws.readyState <= 1) return;
    this.want = true; this.st = 'connecting'; renderRankStatus();
    let ws; try { ws = new WebSocket(url); } catch (e) { this.st = 'fail'; this.lastErr = '주소가 이상해요'; renderRankStatus(); return; }
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0; const id = rankId(); ws.send(JSON.stringify({ t: 'hello', pid: id.pid, key: id.key, name: meta.rname || '', ever: E.ENGINE_VER }));
      clearInterval(this.hb); this.hb = setInterval(() => this.send({ t: 'ping' }), 25000);   // 연결 유지 (일부 무료 서버는 들어오는 메시지가 없으면 잠들어요)
    };
    ws.onmessage = ev => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } this.recv(m); };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null; this.st = 'fail'; renderRankStatus();
      for (const w of this.waits.splice(0)) w.rej(new Error('연결이 끊겼어요'));
      if (this.want) setTimeout(() => this.want && this.open(), Math.min(15000, 1000 * 2 ** this.retry++));
    };
    ws.onerror = () => {};
  },
  close() { this.want = false; if (this.ws) try { this.ws.close(); } catch (e) {} },
  send(m) { if (this.ws && this.ws.readyState === 1) { this.ws.send(JSON.stringify(m)); return true; } return false; },
  // 다음에 오는 t 종류 메시지(또는 오류)를 기다려요
  ask(m, t, ms = 8000) {
    return new Promise((res, rej) => {
      const w = { t, res, rej, to: setTimeout(() => { this.waits = this.waits.filter(x => x !== w); rej(new Error('서버가 답이 없어요')); }, ms) };
      this.waits.push(w);
      if (m && !this.send(m)) { clearTimeout(w.to); this.waits = this.waits.filter(x => x !== w); rej(new Error('서버에 연결되지 않았어요')); }
    });
  },
  ready(ms = 5000) {
    if (this.st === 'on') return Promise.resolve();
    this.open(); if (this.st === 'none') return Promise.reject(new Error('서버 주소가 없어요'));
    return this.ask(null, 'me', ms).then(() => {});
  },
  recv(m) {
    if (m.t === 'me') { this.st = 'on'; this.me = m; meta.rank = { pts: m.pts, w: m.w, l: m.l, d: m.d || 0 }; meta.rname = m.name; saveMeta(); renderRank(); renderTitleRank(); }
    if (m.t === 'error' && m.code === 'ver') { this.want = false; this.st = 'fail'; this.lastErr = m.msg; }
    if (m.t === 'error' && m.code === 'auth') { this.want = false; this.st = 'fail'; this.lastErr = m.msg; }
    for (const w of this.waits.slice()) {
      if (w.t === m.t || m.t === 'error') { clearTimeout(w.to); this.waits = this.waits.filter(x => x !== w); (m.t === 'error' ? w.rej(new Error(m.msg || '오류')) : w.res(m)); break; }
    }
    if (m.t === 'wait') renderQueue(m);
    else if (m.t === 'room') renderRoom(m.code);
    else if (m.t === 'match') PVP.begin(m, 'net');
    else if (m.t === 'res' || m.t === 'end') PVP.push(m);
    else if (m.t === 'foeReady') PVP.foeReady();
    else if (m.t === 'auto') toast('시간이 다 돼서 자동으로 골랐어요');
    else if (m.t === 'error' && !['ver', 'auth'].includes(m.code) && !this.waits.length) toast(m.msg || '서버 오류', true);
    renderRankStatus();
  },
};

// ---------- 경쟁전 로비 ----------
function renderTitleRank() {
  const b = $('bRank'); if (!b) return;
  const r = rankNow(), t = myTier();
  b.style.setProperty('--tc', RANK_TIERS[t].color);
  b.innerHTML = `<img class="pix em" alt="" src="${emblemURL(t, 2)}"><span><b>경쟁전</b><small>${RANK_TIERS[t].name} · ${r.pts}점${hasRankTeam() ? ' · <em>대전 준비됨!</em>' : ''}</small></span><i>▶</i>`;
}
const savedRankRun = () => { try { const o = JSON.parse(localStorage.getItem(RANK_RUN_KEY) || 'null'); return o && o.start && Array.isArray(o.rec) ? o : null; } catch (e) { return null; } };
const hasRankTeam = () => !!(NET.me && NET.me.hasTeam) || !!savedRankRun();
function renderRankStatus() {
  const el = $('rkNet'); if (!el) return;
  const st = NET.st, url = rankUrl();
  el.className = 'rkNet ' + st;
  el.innerHTML = !url ? '서버 준비 중 · 지금은 <b>연습 대전</b>만 할 수 있어요 (점수 없음)' : st === 'on' ? `● 연결됨 · ${esc(NET.me ? NET.me.name : '')}` : st === 'connecting' ? '연결하는 중…' : `연결 안 됨${NET.lastErr ? ' · ' + esc(NET.lastErr) : ''} · 잠시 뒤 다시 연결해요`;
  const on = st === 'on', me = NET.me || {};
  if ($('rkFind')) { $('rkFind').disabled = !on || !me.hasTeam; $('rkFriend').disabled = !on || !me.hasLast; $('rkName').disabled = !on; }
}
function renderRank() {
  if (!$('sRank') || !$('sRank').classList.contains('on')) return;
  const r = rankNow(), t = myTier(), T = RANK_TIERS[t], nx = RANK_TIERS[t + 1];
  drawEmblem($('rkEm'), t, 4);
  $('rkTier').innerHTML = `<b style="color:${T.color}">${T.name}</b><span>${r.pts}점</span>`;
  const k = nx ? (r.pts - T.min) / (nx.min - T.min) : 1;
  $('rkBar').innerHTML = `<i style="width:${Math.max(3, Math.min(100, k * 100))}%;background:${T.color}"></i><em>${nx ? `${nx.name}까지 ${nx.min - r.pts}점` : '최고 티어!'}</em>`;
  $('rkRec').textContent = `${r.w}승 ${r.l}패${r.d ? ` ${r.d}무` : ''} · 선물 상자 ${T.gifts}개`;
  const sr = savedRankRun(), team = (NET.me && NET.me.team && NET.me.team.length ? NET.me.team.map(x => ({ formId: x.f, level: x.lv, shiny: x.s })) : sr ? sr.team : meta.lastTeam) || [];
  $('rkTeam').innerHTML = team.length ? `<small>${NET.me && NET.me.hasTeam ? '대전할 파티' : sr && !sr.practice ? '서버로 보내는 중인 파티' : sr && sr.practice ? '연습 파티 (서버 없이 깬 판)' : '마지막으로 깬 파티'}</small><div>${team.map(m => `<span class="${spk(m.shiny)}"><img class="pix" alt="" src="${spriteURL(m.formId, false, m.shiny)}"><b>Lv${m.level}</b></span>`).join('')}</div>`
    : '<small>경쟁전 50층을 깨면 그 파티로 대전해요</small>';
  renderRankStatus();
}
function openRank() {
  show('sRank'); SFX.bgm('title'); renderRank(); NET.open(); renderRankStatus();
  sendRankRun();
}
// 50층을 깬 판 기록을 서버에 보내 검사받기 (서버가 다시 돌려서 같은 팀이 나와야 대전할 수 있어요)
async function sendRankRun() {
  const sr = savedRankRun(); if (!sr || sr.practice || sr.sending) return;
  try {
    await NET.ready(6000);
    const r = await NET.ask({ t: 'submit', start: sr.start, rec: sr.rec }, 'team', 20000);
    if (r.ok) { DotSafe.drop(RANK_RUN_KEY); toast('파티 확인 완료! 대전 찾기를 눌러요'); }
    else { toast('파티를 확인하지 못했어요: ' + r.why, true); DotSafe.note('bug', '경쟁전 파티 거절: ' + r.why); DotSafe.drop(RANK_RUN_KEY); }
  } catch (e) {}
  renderRank(); renderTitleRank();
}
function openTierTable() {
  const t = myTier();
  openSheet(`<h3>티어와 보상</h3>
    <div class="tierT">${RANK_TIERS.map((T, i) => `<div class="${i === t ? 'me' : ''}" style="--tc:${T.color}"><img class="pix" alt="" src="${emblemURL(i, 2)}"><b>${T.name}</b><span>${T.min}점~</span><em>${T.gifts ? `선물 상자 ${T.gifts}개` : '—'}</em></div>`).join('')}</div>
    <p class="dim">일반·엔드리스 모드를 시작할 때 티어만큼 선물 상자를 받아요(층을 깰 때 나오는 보상 중 무작위). 이기면 +${RANK_RULE.win}점 안팎, 지면 −${RANK_RULE.lose}점 안팎이고 상대 점수가 높을수록 더 받고 덜 잃어요. 한 번 오른 티어 아래로는 내려가지 않아요. 친구 대전은 점수와 상관없고, 기록 상대(다른 플레이어의 파티를 봇이 조종)는 점수가 절반이에요.</p>
    <button class="pb dk nt" id="pClose" style="width:100%">닫기</button>`);
  $('pClose').onclick = closeSheet;
}
function openRename() {
  openSheet(`<h3>이름 바꾸기</h3><input class="rkIn" id="rnIn" maxlength="10" value="${esc(meta.rname || '')}" placeholder="2~10자"><div class="row2"><button class="pb dk nt" id="rnNo">취소</button><button class="pb go nt" id="rnOk">바꾸기</button></div>`);
  $('rnNo').onclick = closeSheet;
  $('rnOk').onclick = async () => { try { await NET.ask({ t: 'name', name: $('rnIn').value }, 'me'); closeSheet(); toast('이름을 바꿨어요'); } catch (e) { toast(e.message, true); } };
}
// 매칭: 점수가 비슷한 상대를 찾는 동안
let queueOn = false;
function startQueue() {
  if (!NET.send({ t: 'queue' })) return toast('서버에 연결되지 않았어요', true);
  queueOn = true; SFX.play('select');
  renderQueue({ sec: 0, range: 100 });
}
function renderQueue(m) {
  if (!queueOn) return;
  const t = myTier(), mm = Math.floor(m.sec / 60), ss = String(m.sec % 60).padStart(2, '0');
  openSheet(`<div class="qBox"><img class="pix qEm" alt="" src="${emblemURL(t, 3)}"><h3>상대를 찾는 중…</h3><p class="qT">${mm}:${ss}</p><p class="dim">점수 ±${m.range || 100}점 안에서 찾고 있어요 (기다릴수록 넓어져요)</p>
    ${m.ghost ? '<button class="pb gold nt" id="qGhost" style="width:100%">기록 상대와 싸우기 <small>(다른 플레이어의 파티 · 봇 조종 · 점수 절반)</small></button>' : ''}
    <button class="pb dk nt" id="qNo" style="width:100%;margin-top:6px">그만 찾기</button></div>`, true);
  $('qNo').onclick = () => { queueOn = false; NET.send({ t: 'cancel' }); closeSheet(); SFX.play('back'); };
  if ($('qGhost')) $('qGhost').onclick = () => { queueOn = false; NET.send({ t: 'ghost' }); };
}
// 친구 대전: 방 만들기(코드 보여 주기) / 코드로 들어가기. 점수와 상관없어요
function openFriend() {
  openSheet(`<h3>친구 대전</h3><p class="dim">점수와 상관없이, 서로 마지막으로 깬 경쟁전 파티로 싸워요.</p>
    <button class="pb go nt" id="frMake" style="width:100%">방 만들기</button>
    <div class="frJoin"><input class="rkIn" id="frCode" inputmode="numeric" maxlength="6" placeholder="친구 방 코드 6자리"><button class="pb nt" id="frGo">들어가기</button></div>
    <button class="pb dk nt" id="pClose" style="width:100%">닫기</button>`);
  $('pClose').onclick = closeSheet;
  $('frMake').onclick = () => { if (!NET.send({ t: 'room' })) toast('서버에 연결되지 않았어요', true); };
  $('frGo').onclick = () => { const c = $('frCode').value.trim(); if (!/^\d{6}$/.test(c)) return toast('코드 6자리를 넣어 주세요', true); NET.send({ t: 'join', code: c }); };
}
function renderRoom(code) {
  openSheet(`<div class="qBox"><h3>방을 만들었어요</h3><p class="dim">친구에게 이 코드를 알려 주세요 (10분 동안)</p><p class="roomCode">${esc(code)}</p>
    <button class="pb nt" id="rmCopy" style="width:100%">코드 복사</button><button class="pb dk nt" id="rmNo" style="width:100%;margin-top:6px">방 닫기</button></div>`, true);
  $('rmCopy').onclick = async () => toast((await DotSafe.copyText(code)) ? '복사했어요' : '복사하지 못했어요');
  $('rmNo').onclick = () => { NET.send({ t: 'cancel' }); closeSheet(); };
}

// ---------- 연습 대전 (서버 없이, 이 기기에서 엔진으로) ----------
// 내 팀: 마지막으로 깬 경쟁전 파티, 없으면 가진 스타터로 만든 샘플 팀(Lv50). 상대: 비슷한 레벨의 무작위 팀(봇)
function sampleTeam(seed, lines, lv) {
  const rng = mulberry32(seed), pool = (lines && lines.length ? lines : LINE_LIST.filter(L => L.kind !== 'L').map(L => L.id)).slice();
  const out = [];
  while (out.length < 6 && pool.length) {
    const L = LINES[pool.splice(Math.floor(rng() * pool.length), 1)[0]]; if (!L) continue;
    const f = L.forms[L.forms.length - 1], l = Math.max(5, Math.round(lv + (rng() - 0.5) * 6));
    out.push({ formId: f.id, level: l, moves: E.pickMoves(f, l, Math.floor(rng() * 1e9)), held: {}, shiny: 0 });
  }
  return out;
}
function startPractice() {
  const mine = meta.lastTeam && meta.lastTeam.length ? meta.lastTeam : sampleTeam(seedMix('mine', meta.gs), meta.unlocked, 50);
  const lv = mine.reduce((a, m) => a + m.level, 0) / mine.length, seed = (Math.random() * 4294967295) >>> 0;
  const foe = sampleTeam(seed, null, lv);
  const { run: lr, ev } = E.pvpNew(mine, foe, seed);
  PVP.begin({ kind: 'practice', foe: { name: '연습 상대', pts: rankNow().pts, tier: myTier(), bot: true }, view: E.pvpView(lr, 0), ev: E.pvpEvents(ev, 0), n: 0, sec: 0 }, 'local', lr);
}

// ---------- 대전 화면 ----------
// 서버(또는 연습 엔진)가 보낸 상태(view)를 run 으로 두고, 이벤트는 평소 전투처럼 playEvents 로 그려요
const PVP = {
  on: false, mode: null, local: null, kind: '', foe: null, n: 0, inbox: [], busy: false, deadline: 0, tick: null, sent: false, endMsg: null,
  async begin(m, mode, localRun) {
    queueOn = false; closeSheet();
    if (this.on && m.resume && this.mode === 'net') { run = m.view; this.n = m.n; this.sent = false; this.deadline = Date.now() + (m.left || m.sec) * 1000; this.refresh(); return this.prompt(); }
    this.on = true; this.mode = mode; this.local = localRun || null; this.kind = m.kind; this.foe = m.foe; this.n = m.n || 0; this.inbox = []; this.endMsg = null; this.sent = false;
    run = m.view;
    $('sBattle').classList.add('pvp');
    scene.biome = Math.max(0, BIOMES.findIndex(b => b && b.secret)); scene.special = null;   // 대전장: 별똥별 정원 배경 scene.anims = []; scene.fx = []; scene.cube = null; scene.motion = null;
    scene.enemy = E.enemyMon(run).formId; scene.player = E.playerMon(run).formId; scene.ev = scene.pv = false;
    $('eCard').style.visibility = '';
    show('sBattle'); setEnabled(false);
    this.refresh();
    await this.vs();
    SFX.bgm('boss');
    scene.wipe = { t0: now(), dur: 520 };
    this.deadline = Date.now() + (m.sec || 0) * 1000;
    this.busy = true;
    await playEvents(m.ev || []);
    scene.ev = scene.pv = true; renderCard(0); renderCard(1);
    this.busy = false;
    this.prompt();
    this.drain();
  },
  // 맞대결 소개: 나 vs 상대 (티어·이름)
  vs() {
    return new Promise(res => {
      const me = rankNow(), mt = myTier(), f = this.foe || {}, ft = f.tier || 0;
      const kind = { ranked: '랭크 대전', ghost: '기록 상대 · 점수 절반', friend: '친구 대전 · 점수 없음', practice: '연습 대전 · 점수 없음' }[this.kind] || '';
      openSheet(`<div class="vsBox"><small>${kind}</small><div class="vsRow">
        <div class="vsP"><img class="pix" alt="" src="${emblemURL(mt, 3)}"><b>${esc(meta.rname || '나')}</b>${tierChip(mt, this.kind === 'practice' ? null : me.pts)}</div>
        <div class="vsX">VS</div>
        <div class="vsP"><img class="pix" alt="" src="${emblemURL(ft, 3)}"><b>${esc(f.name || '상대')}</b>${tierChip(ft, f.bot && this.kind === 'practice' ? null : f.pts)}</div></div>
        <div class="vsTeam">${run.party.map(m => `<img class="pix" alt="" src="${spriteURL(m.formId, false, m.shiny)}">`).join('')}<i>vs</i>${run.enemy.map(m => `<img class="pix" alt="" src="${spriteURL(m.formId, false, m.shiny)}">`).join('')}</div></div>`, true);
      SFX.play('boss'); buzz(80);
      setTimeout(() => { closeSheet(); res(); }, 2300 / Math.sqrt(speed));
    });
  },
  refresh() {
    $('hWave').textContent = 'VS'; $('hMax').textContent = ''; $('hBiome').textContent = (this.foe && this.foe.name) || '상대';
    $('pips').innerHTML = [run.party, run.enemy].map((t, s) => `<span class="pvpDots ${s ? 'foe' : ''}">${t.map(m => `<i class="${m.hp > 0 ? '' : 'd'}"></i>`).join('')}</span>`).join('');
    $('hMoney').textContent = '-'; $('hCube').textContent = '-'; $('bDice').style.display = 'none';
    const lk = E.luckOf(run), le = $('hLuck'); if (le) le.hidden = true; void lk;
    renderCard(0); renderCard(1); renderMoves();
  },
  myTurn() { return !!(run && run.need && run.need[0] && !run.over); },
  prompt() {
    clearInterval(this.tick);
    if (!this.on || run.over) return;
    this.refresh();
    if (!this.myTurn()) { setEnabled(false); say('상대가 고르는 중…'); return; }
    this.sent = false;
    if (run.needSwitch) { setEnabled(false); return openParty(true); }
    say(`${josa(E.formOf(E.playerMon(run)).name, '은', '는')} 무엇을 할까?`).then(() => $('dlg').classList.add('idle'));
    setEnabled(true);
    if (this.mode === 'net') this.tick = setInterval(() => this.timer(), 500);
  },
  timer() {
    const left = Math.max(0, Math.round((this.deadline - Date.now()) / 1000)), el = $('pvpT');
    if (el) { el.hidden = !this.myTurn() || this.sent; el.textContent = `⏱ ${left}`; el.classList.toggle('hot', left <= 10); }
    if (!left) clearInterval(this.tick);
  },
  // 내 행동 보내기 (doAction · 파티 교체가 여기로)
  act(a) {
    if (!this.myTurn() || this.sent || this.busy) return;
    this.sent = true; setEnabled(false); closeSheet(); clearInterval(this.tick); if ($('pvpT')) $('pvpT').hidden = true;
    if (this.mode === 'local') return this.localTurn(a);
    if (!NET.send({ t: 'act', n: this.n, a })) { this.sent = false; toast('연결이 끊겼어요. 다시 연결하는 중…', true); return this.prompt(); }
    say('상대를 기다리는 중…');
  },
  foeReady() { if (this.sent && !this.busy) say('상대도 골랐어요!'); },
  localTurn(a) {
    const L = this.local, need = E.pvpNeeds(L);
    const ev = E.pvpTurn(L, need[0] ? a : null, need[1] ? E.pvpAuto(L, 1) : null);
    this.push({ t: 'res', n: L.turn, ev: E.pvpEvents(ev, 0), view: E.pvpView(L, 0) });
    // 상대(봇)만 다음 동료를 골라야 하면 바로
    while (!L.over && !E.pvpNeeds(L)[0] && E.pvpNeeds(L)[1]) { const e2 = E.pvpTurn(L, null, E.pvpAuto(L, 1)); this.push({ t: 'res', ev: E.pvpEvents(e2, 0), view: E.pvpView(L, 0) }); }
    if (L.over) this.push({ t: 'end', win: L.winner < 0 ? null : L.winner === 0, delta: 0, kind: 'practice' });
  },
  push(m) { this.inbox.push(m); this.drain(); },
  async drain() {
    if (this.busy || !this.on) return;
    this.busy = true;
    try {
      while (this.inbox.length) {
        const m = this.inbox.shift();
        if (m.t === 'end') { this.endMsg = m; break; }
        run = m.view; if (m.n != null) this.n = m.n;
        this.deadline = Date.now() + (m.sec || 0) * 1000;
        setEnabled(false);
        await playEvents(m.ev || []);
        this.refresh();
      }
    } finally { this.busy = false; }
    if (this.endMsg) return this.finish(this.endMsg);
    this.prompt();
  },
  forfeit() {
    if (this.mode === 'local') { this.inbox = []; this.busy = false; return this.finish({ win: false, delta: 0, kind: 'practice', why: 'forfeit' }); }
    NET.send({ t: 'forfeit' });
  },
  async finish(m) {
    clearInterval(this.tick);
    const prevPts = rankNow().pts, prevTier = myTier();
    if (m.kind !== 'practice' && m.pts != null) { meta.rank = { pts: m.pts, w: m.w, l: m.l, d: m.d || 0 }; saveMeta(); }
    const win = m.win, delta = m.delta || 0, tier = myTier(), T = RANK_TIERS[tier];
    if (win) { SFX.play('victory'); if (E.playerMon(run) && E.playerMon(run).hp > 0) playMotion(0, 'win'); } else SFX.play(win === false ? 'lose' : 'back');
    await wait(600);
    openSheet(`<div class="resBox ${win ? 'win' : win === false ? 'lose' : ''}"><h3>${win ? '승리!' : win === false ? (m.why === 'forfeit' ? '항복' : '패배') : '무승부'}</h3>
      ${m.kind === 'practice' ? '<p class="dim">연습 대전이라 점수는 그대로예요</p>' : m.kind === 'friend' ? '<p class="dim">친구 대전이라 점수는 그대로예요</p>' : `
      <img class="pix resEm" alt="" src="${emblemURL(tier, 4)}"><p class="resPts"><b id="resN">${prevPts}</b>점 <em class="${delta >= 0 ? 'up' : 'dn'}">${delta >= 0 ? '+' : ''}${delta}</em></p>
      ${tier !== prevTier ? `<p class="resUp" style="color:${T.color}">${tier > prevTier ? '티어 승급!' : '티어 강등'} · ${T.name}</p>` : `<p class="dim">${T.name}${RANK_TIERS[tier + 1] ? ` · ${RANK_TIERS[tier + 1].name}까지 ${RANK_TIERS[tier + 1].min - rankNow().pts}점` : ''}</p>`}`}
      <button class="pb go nt" id="resOk" style="width:100%">확인</button></div>`, true);
    if (m.kind !== 'practice' && m.kind !== 'friend' && $('resN')) { const t0 = performance.now(), to = rankNow().pts; const st = () => { const k = Math.min(1, (performance.now() - t0) / 900); $('resN').textContent = Math.round(prevPts + (to - prevPts) * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(st); }; st(); if (tier > prevTier) setTimeout(() => SFX.play('unlock'), 700); }
    $('resOk').onclick = () => { closeSheet(); this.leave(); openRank(); };
  },
  leave() { clearInterval(this.tick); this.on = false; this.mode = null; this.local = null; run = null; $('sBattle').classList.remove('pvp'); if ($('pvpT')) $('pvpT').hidden = true; },
};

// ---------- 티어 선물 상자 (일반·엔드리스 시작) ----------
function openGifts(res) {
  return new Promise(done => {
    if (!res || !res.length) return done();
    const T = RANK_TIERS[myTier()];
    openSheet(`<div class="gfBox"><img class="pix gfEm" alt="" src="${emblemURL(myTier(), 3)}"><h3>${T.name} 선물 상자 ${res.length}개!</h3><p class="dim">경쟁전 티어 보상이에요. 상자를 눌러 열어요</p>
      <div class="gfRow">${res.map((g, i) => { const it = ITEMS[g.id], col = ['#e0544c', '#3d8fe0', '#5fd38a', '#b36cf0', '#f08a3a'][i % 5], who = g.uid != null && run.party.find(m => m.uid === g.uid);
        return `<button class="gfB nt t${g.tier}" data-i="${i}" style="--gc:${col}"><span class="lid"></span><span class="bx"></span><span class="in"><img class="pix" alt="" src="${iconURL(g.id)}"><b>${esc(it.name)}</b><small>${who ? esc(E.formOf(who).name) + '에게' : TIER_NAMES[g.tier]}</small></span></button>`; }).join('')}</div>
      <button class="pb go nt" id="gfOk" style="width:100%" disabled>모두 열기</button></div>`, true);
    const bs = [...$('sheet').querySelectorAll('.gfB')];
    const open = b => { if (b.classList.contains('open')) return; b.classList.add('open'); const g = res[+b.dataset.i]; SFX.play(g.tier >= 2 ? 'gLegend' : g.tier === 1 ? 'gEpic' : 'gPop'); if (bs.every(x => x.classList.contains('open'))) { $('gfOk').textContent = '모험 시작!'; } };
    bs.forEach(b => b.onclick = () => open(b));
    setTimeout(() => { $('gfOk').disabled = false; }, 400);
    $('gfOk').onclick = () => { if (!bs.every(x => x.classList.contains('open'))) { bs.forEach((b, i) => setTimeout(() => open(b), i * 160)); setTimeout(() => { closeSheet(); renderHud(); renderCard(0); done(); }, bs.length * 160 + 900); return; } closeSheet(); renderHud(); renderCard(0); done(); };
  });
}

// ---------- 버튼 ----------
if ($('bRank')) $('bRank').onclick = () => { SFX.play('select'); openRank(); };
$('rkBack').onclick = () => { SFX.play('back'); renderTitle(); show('sTitle'); };
$('rkPlay').onclick = () => { meta.mode = 'ranked'; saveMeta(); goStart(); };
$('rkFind').onclick = () => startQueue();
$('rkFriend').onclick = () => { SFX.play('select'); openFriend(); };
$('rkPrac').onclick = () => { SFX.play('select'); startPractice(); };
$('rkTiers').onclick = () => { SFX.play('select'); openTierTable(); };
$('rkName').onclick = () => { SFX.play('select'); openRename(); };
renderTitleRank();
if (rankUrl()) setTimeout(() => NET.open(), 1500);   // 켤 때 조용히 연결 (점수·티어 받아 오기)
