// ===== 경쟁전: 티어 · 서버 연결 · 매칭 · 실시간 1대1 화면 · 연습 대전 · 티어 선물 상자 =====
// 판 규칙은 엔진(E.pvp…), 점수·매칭·판정은 서버(server/index.js)가 해요. 여기는 화면과 연결만.
// 서버 주소: RANK_SERVER (서버를 올리면 wss://주소 를 넣어요). 비어 있거나 연결이 안 되면 연습(점수 없음)만 돼요.
// 서버가 보여 준 게임 화면(meta dot-server)이면 같은 주소의 서버에 붙어요 — 친구에게는 그 주소 하나만 알려 주면 돼요
const RANK_SERVER = '';
const SAME_SERVER = (() => { try { return document.querySelector('meta[name="dot-server"]') && /^https?:$/.test(location.protocol) ? location.origin.replace(/^http/, 'ws') : ''; } catch (e) { return ''; } })();
const rankUrl = () => DotSafe.isAdmin() ? '' : ((DotSafe.testMode && new URLSearchParams(location.search).get('server')) || SAME_SERVER || RANK_SERVER);   // 관리자 모드(모두 해금)는 서버에 안 붙어요 (연습만)
// 서버가 서명해 준 표: 플레이어 기록(서버가 다시 켜져도 되살리려고) · 경쟁전 씨앗 서명. 이 기기 전용 (백업·클라우드에 안 들어가요)
const RANK_TOK_KEY = 'dotrogue-ranktok', RANK_SEED_KEY = 'dotrogue-rankseed';
// 서버는 한국어로 글을 만들어요(전투 글·오류·거절 이유). 고른 언어가 한국어가 아니면 받자마자 바꿔요 (I18N.trEv: 키 모양 + 조사 떼기)
function trNet(m) {
  if (!m || typeof I18N === 'undefined' || I18N.ko) return m;
  for (const k of ['msg', 'why']) if (typeof m[k] === 'string') m[k] = I18N.trEv(m[k]);
  if (Array.isArray(m.ev)) for (const e of m.ev) if (e && typeof e === 'object') for (const k of ['text', 'name']) if (typeof e[k] === 'string') e[k] = I18N.trEv(e[k]);
  return m;
}
const lsJson = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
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
const tierChip = (tier, pts) => `<span class="tierChip" style="--tc:${RANK_TIERS[tier].color};--td:${RANK_TIERS[tier].dark}"><img class="pix" alt="" src="${emblemURL(tier, 1)}">${RANK_TIERS[tier].name}${pts != null ? TL` · ${pts}점` : ''}</span>`;

// ---------- 서버 연결 ----------
const NET = {
  ws: null, st: 'none', me: null, want: false, retry: 0, waits: [], lastErr: '',
  open() {
    const url = rankUrl();
    if (!url) { this.st = 'none'; return; }
    if (this.ws && this.ws.readyState <= 1) return;
    this.want = true; this.st = 'connecting'; renderRankStatus();
    let ws; try { ws = new WebSocket(url); } catch (e) { this.st = 'fail'; this.lastErr = TS('주소가 이상해요'); renderRankStatus(); return; }
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0; const id = rankId(); const tk = lsJson(RANK_TOK_KEY); ws.send(JSON.stringify({ t: 'hello', pid: id.pid, key: id.key, name: meta.rname || '', ever: E.ENGINE_VER, tok: tk && tk.pid === id.pid ? tk.tok : undefined }));
      let n = 0; clearInterval(this.hb);
      this.hb = setInterval(() => { this.send({ t: 'ping' }); if (++n % 8 === 0 && !document.hidden) this.wake(); }, 25000);   // 연결 유지 (무료 서버는 들어오는 요청이 없으면 잠들어요: 신호 + 가끔 주소 한 번)
    };
    ws.onmessage = ev => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } trNet(m); this.recv(m); };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null; this.st = 'fail'; renderRankStatus();
      for (const w of this.waits.splice(0)) w.rej(new Error(TS('연결이 끊겼어요')));
      if (this.want) setTimeout(() => this.want && this.open(), Math.min(15000, 1000 * 2 ** this.retry++));
    };
    ws.onerror = () => {};
  },
  close() { this.want = false; if (this.ws) try { this.ws.close(); } catch (e) {} },
  wake() { try { const u = new URL(rankUrl()); u.protocol = u.protocol === 'wss:' ? 'https:' : 'http:'; u.pathname = '/health'; u.search = ''; fetch(u.href, { cache: 'no-store' }).catch(() => {}); } catch (e) {} },
  send(m) { if (this.ws && this.ws.readyState === 1) { this.ws.send(JSON.stringify(m)); return true; } return false; },
  // 다음에 오는 t 종류 메시지(또는 오류)를 기다려요
  ask(m, t, ms = 8000) {
    return new Promise((res, rej) => {
      const w = { t, res, rej, to: setTimeout(() => { this.waits = this.waits.filter(x => x !== w); rej(new Error(TS('서버가 답이 없어요'))); }, ms) };
      this.waits.push(w);
      if (m && !this.send(m)) { clearTimeout(w.to); this.waits = this.waits.filter(x => x !== w); rej(new Error(TS('서버에 연결되지 않았어요'))); }
    });
  },
  ready(ms = 5000) {
    if (this.st === 'on') return Promise.resolve();
    this.open(); if (this.st === 'none') return Promise.reject(new Error(TS('서버 주소가 없어요')));
    return this.ask(null, 'me', ms).then(() => {});
  },
  recv(m) {
    if ((m.t === 'me' || m.t === 'end') && m.tok) { try { DotSafe.put(RANK_TOK_KEY, JSON.stringify({ pid: rankId().pid, tok: m.tok })); } catch (e) {} }
    if (m.t === 'me') { this.st = 'on'; this.me = m; meta.rank = { pts: m.pts, w: m.w, l: m.l, d: m.d || 0 }; meta.rname = m.name; ledgerOk(); saveMeta(); renderRank(); renderTitleRank(); }
    if (m.t === 'error' && m.code === 'ver') {
      this.want = false; this.st = 'fail'; this.lastErr = m.msg;
      // 서버가 보여 준 게임인데 옛 화면(앱이 저장해 둔 것)이면: 새 화면으로 한 번 다시 켜요 (같은 창에서 한 번만 — 계속 돌지 않게)
      let tried = false; try { tried = sessionStorage.getItem('dotrogue-verReload') === E.ENGINE_VER; } catch (e) {}
      if (SAME_SERVER && !tried) {
        try { sessionStorage.setItem('dotrogue-verReload', E.ENGINE_VER); } catch (e) {}
        this.lastErr = TS('새 버전으로 다시 켜는 중…'); toast(TS('새 버전이 있어요 · 다시 켜는 중'));
        fetch(location.pathname, { cache: 'reload' }).catch(() => {}).finally(() => DotSafe.reloadSoon());
      }
    }
    if (m.t === 'error' && m.code === 'auth') { this.want = false; this.st = 'fail'; this.lastErr = m.msg; }
    for (const w of this.waits.slice()) {
      if (w.t === m.t || m.t === 'error') { clearTimeout(w.to); this.waits = this.waits.filter(x => x !== w); (m.t === 'error' ? w.rej(new Error(m.msg || TS('오류'))) : w.res(m)); break; }
    }
    if (m.t === 'wait') renderQueue(m);
    else if (m.t === 'room') renderRoom(m.code);
    else if (m.t === 'match') PVP.begin(m, 'net');
    else if (m.t === 'res' || m.t === 'end') PVP.push(m);
    else if (m.t === 'foeReady') PVP.foeReady();
    else if (m.t === 'auto') toast(TS('시간이 다 돼서 자동으로 골랐어요'));
    else if (m.t === 'error' && !['ver', 'auth'].includes(m.code) && !this.waits.length) toast(m.msg || TS('서버 오류'), true);
    renderRankStatus();
  },
};

// ---------- 경쟁전 로비 ----------
function renderTitleRank() {
  loadTop();
  const b = $('bRank'); if (!b) return;
  const r = rankNow(), t = myTier();
  b.style.setProperty('--tc', RANK_TIERS[t].color);
  b.innerHTML = TL`<img class="pix em" alt="" src="${emblemURL(t, 2)}"><span><b>경쟁전</b><small>${RANK_TIERS[t].name} · ${r.pts}점${hasRankTeam() ? TS(' · <em>대전 준비됨!</em>') : ''}</small></span><i>▶</i>`;
}
// 로비 랭킹 1위: 서버의 /top (이름·점수만 공개, 30초 캐시). 서버가 없으면 '준비 중', 못 불러오면 마지막으로 본 것
const TOP = { st: 'idle', at: 0, list: null, me: null, total: 0 };
const topUrl = () => {
  const u = rankUrl(); if (!u) return '';
  try { const x = new URL(u); x.protocol = x.protocol === 'wss:' ? 'https:' : 'http:'; x.pathname = '/top'; x.search = ''; x.hash = ''; if (meta.pid && /^[A-Za-z0-9_-]{16,40}$/.test(meta.pid)) x.searchParams.set('me', meta.pid); return x.href; } catch (e) { return ''; }
};
function loadTop(force) {
  const url = topUrl();
  if (!url) { TOP.st = 'none'; return renderTitleTop(); }
  if (TOP.st === 'loading' || (!force && TOP.list && Date.now() - TOP.at < 60e3)) return renderTitleTop();
  TOP.st = 'loading'; renderTitleTop();
  const ac = window.AbortController ? new AbortController() : null, to = setTimeout(() => ac && ac.abort(), 6000);
  fetch(url, { cache: 'no-store', signal: ac ? ac.signal : undefined }).then(r => r.ok ? r.json() : Promise.reject(new Error(r.status)))
    .then(o => {
      TOP.list = (Array.isArray(o && o.top) ? o.top : []).filter(x => x && typeof x.name === 'string' && Number.isFinite(x.pts)).slice(0, 200);
      TOP.me = o && o.me && Number.isInteger(o.me.rank) ? { rank: o.me.rank, pts: Number(o.me.pts) || 0 } : null;
      TOP.total = Number.isInteger(o && o.total) ? o.total : TOP.list.length; TOP.at = Date.now(); TOP.st = 'ok';
    })
    .catch(() => { TOP.st = 'fail'; TOP.at = Date.now() - 50e3; })   // 실패하면 10초 뒤에 다시
    .finally(() => { clearTimeout(to); renderTitleTop(); renderRankList(); });
}
function renderTitleTop() {
  const el = $('tTop'); if (!el) return;
  const one = TOP.list && TOP.list[0];
  if (one) {
    const t = Math.max(0, Math.min(RANK_TIERS.length - 1, rankTier(one.pts)));
    el.innerHTML = TL`<span class="tLab">랭킹 1위</span><div class="tWho"><img class="pix" alt="" src="${emblemURL(t, 2)}"><div><b class="tName">${esc(one.name)}</b><span class="tPts"><span style="color:${RANK_TIERS[t].color}">${RANK_TIERS[t].name}</span> · <b>${one.pts.toLocaleString()}점</b></span></div></div>${TOP.st === 'fail' ? TS('<small>연결이 끊겨 마지막으로 본 순위예요</small>') : ''}`;
  } else {
    const msg = TOP.st === 'none' ? [TS('랭킹 서버 준비 중'), TS('서버가 열리면 여기에 1위가 떠요')]
      : TOP.st === 'ok' ? [TS('아직 1위가 없어요'), TS('경쟁전에서 첫 1위에 도전!')]
      : TOP.st === 'fail' ? [TS('랭킹을 못 불러왔어요'), TS('인터넷 연결을 확인해 주세요')] : [TS('불러오는 중…'), ''];
    el.innerHTML = TL`<span class="tLab">랭킹 1위</span><div class="tNone">${msg[0]}</div>${msg[1] ? `<small>${msg[1]}</small>` : ''}`;
  }
  el.insertAdjacentHTML('beforeend', TS('<i class="tMore">눌러서 1~200위 ▶</i>'));
}
// 랭킹 화면: 1~200위 (서버 /top). 내 순위는 맨 위에, 목록에 있으면 칸을 칠해요
function openRankList() { openSheet(TL`<h3>랭킹 1~200위</h3><div id="rlBody"></div><button class="pb dk nt" id="pClose" style="width:100%">닫기</button>`); $('pClose').onclick = () => { SFX.play('back'); closeSheet(); }; renderRankList(); loadTop(true); }
function renderRankList() {
  const el = $('rlBody'); if (!el) return;
  const L = TOP.list || [], me = TOP.me;
  const head = TOP.st === 'none' ? TS('<p class="dim">랭킹 서버 준비 중이에요. 서버가 열리면 1~200위가 여기에 떠요.</p>')
    : !TOP.list && TOP.st === 'loading' ? TS('<p class="dim">불러오는 중…</p>')
    : !TOP.list && TOP.st === 'fail' ? TS('<p class="dim">랭킹을 못 불러왔어요. 인터넷 연결을 확인해 주세요.</p>')
    : TL`<div class="rlMe">${me ? TL`내 순위 <b>${me.rank.toLocaleString()}위</b> · ${me.pts.toLocaleString()}점` : TS('내 순위 없음 <small>(경쟁전 대전을 한 판 이상 하면 올라가요)</small>')}<small>참가 ${TOP.total.toLocaleString()}명${TOP.st === 'fail' ? TS(' · 연결이 끊겨 마지막으로 본 순위') : ''}</small></div>`;
  const rows = L.map(x => {
    const t = Math.max(0, Math.min(RANK_TIERS.length - 1, rankTier(x.pts))), T = RANK_TIERS[t];
    return TL`<div class="rlRow ${me && me.rank === x.rank ? 'me' : ''}"><b class="rlNo n${x.rank <= 3 ? x.rank : 0}">${x.rank}</b><img class="pix" alt="" src="${emblemURL(t, 2)}"><span class="rlNm">${esc(x.name)}<small style="color:${T.color}">${T.name}${Number.isFinite(x.w) ? TL` · ${x.w}승 ${x.l || 0}패` : ''}</small></span><b class="rlPt">${x.pts.toLocaleString()}<small>점</small></b></div>`;
  }).join('');
  el.innerHTML = head + (L.length ? `<div class="rlList">${rows}</div>` : TOP.st === 'ok' ? TS('<p class="dim">아직 순위에 오른 사람이 없어요. 경쟁전에서 첫 1위에 도전!</p>') : '');
}
const savedRankRun = () => { try { const o = JSON.parse(localStorage.getItem(RANK_RUN_KEY) || 'null'); return o && o.start && Array.isArray(o.rec) ? o : null; } catch (e) { return null; } };
const hasRankTeam = () => !!(NET.me && NET.me.hasTeam) || !!savedRankRun();
function renderRankStatus() {
  const el = $('rkNet'); if (!el) return;
  const st = NET.st, url = rankUrl();
  el.className = 'rkNet ' + st;
  el.innerHTML = !url ? TS('서버 준비 중 · 지금은 <b>연습 대전</b>만 할 수 있어요 (점수 없음)') : st === 'on' ? TL`● 연결됨 · ${esc(NET.me ? NET.me.name : '')}` : st === 'connecting' ? TS('연결하는 중…') : TL`연결 안 됨${NET.lastErr ? ' · ' + esc(NET.lastErr) : ''} · 잠시 뒤 다시 연결해요`;
  const on = st === 'on', me = NET.me || {};
  if ($('rkFind')) { $('rkFind').disabled = !on || !me.hasTeam; $('rkFriend').disabled = !on || !me.hasLast; $('rkName').disabled = !on; }
}
function renderRank() {
  if (!$('sRank') || !$('sRank').classList.contains('on')) return;
  const r = rankNow(), t = myTier(), T = RANK_TIERS[t], nx = RANK_TIERS[t + 1];
  drawEmblem($('rkEm'), t, 4);
  $('rkTier').innerHTML = TL`<b style="color:${T.color}">${T.name}</b><span>${r.pts}점</span>`;
  const k = nx ? (r.pts - T.min) / (nx.min - T.min) : 1;
  $('rkBar').innerHTML = `<i style="width:${Math.max(3, Math.min(100, k * 100))}%;background:${T.color}"></i><em>${nx ? TL`${nx.name}까지 ${nx.min - r.pts}점` : TS('최고 티어!')}</em>`;
  $('rkRec').textContent = TL`${r.w}승 ${r.l}패${r.d ? TL` ${r.d}무` : ''} · 선물 상자 ${T.gifts}개`;
  const sr = savedRankRun(), team = (NET.me && NET.me.team && NET.me.team.length ? NET.me.team.map(x => ({ formId: x.f, level: x.lv, shiny: x.s })) : sr ? sr.team : meta.lastTeam) || [];
  $('rkTeam').innerHTML = team.length ? `<small>${NET.me && NET.me.hasTeam ? TS('대전할 파티') : sr && !sr.practice ? TS('서버로 보내는 중인 파티') : sr && sr.practice ? TS('연습 파티 (서버 없이 깬 판)') : TS('마지막으로 깬 파티')}</small><div>${team.map(m => `<span class="${spk(m.shiny)}"><img class="pix" alt="" src="${spriteURL(m.formId, false, m.shiny)}"><b>Lv${m.level}</b></span>`).join('')}</div>`
    : TS('<small>50층을 깨면 그 파티로 대전해요</small>');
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
    const sg = lsJson(RANK_SEED_KEY);
    const r = await NET.ask({ t: 'submit', start: sr.start, rec: sr.rec, sig: sg && sg.seed === sr.start.seed ? sg.sig : undefined }, 'team', 30000);
    if (r.ok) { DotSafe.drop(RANK_RUN_KEY); DotSafe.drop(RANK_SEED_KEY); toast(TS('파티 확인 완료!')); }
    else { toast(TS('파티를 확인하지 못했어요: ') + r.why, true); DotSafe.note('bug', TS('경쟁전 파티 거절: ') + r.why); DotSafe.drop(RANK_RUN_KEY); }
  } catch (e) {}
  renderRank(); renderTitleRank();
}
function openTierTable() {
  const t = myTier();
  openSheet(TL`<h3>티어와 보상</h3>
    <div class="tierT">${RANK_TIERS.map((T, i) => TL`<div class="${i === t ? 'me' : ''}" style="--tc:${T.color}"><img class="pix" alt="" src="${emblemURL(i, 2)}"><b>${T.name}</b><span>${T.min}점~</span><em>${T.gifts ? TL`선물 상자 ${T.gifts}개` : '—'}</em></div>`).join('')}</div>
    <p class="dim">티어가 높을수록 일반·엔드리스를 시작할 때 선물 상자를 더 받아요. 한 번 오른 티어 아래로는 안 내려가요.</p>
    <button class="pb dk nt" id="pClose" style="width:100%">닫기</button>`);
  $('pClose').onclick = closeSheet;
}
function openRename() {
  openSheet(TL`<h3>이름 바꾸기</h3><input class="rkIn" id="rnIn" maxlength="10" value="${esc(meta.rname || '')}" placeholder="2~10자"><div class="row2"><button class="pb dk nt" id="rnNo">취소</button><button class="pb go nt" id="rnOk">바꾸기</button></div>`);
  $('rnNo').onclick = closeSheet;
  $('rnOk').onclick = async () => { try { await NET.ask({ t: 'name', name: $('rnIn').value }, 'me'); closeSheet(); toast(TS('이름을 바꿨어요')); } catch (e) { toast(e.message, true); } };
}
// 매칭: 점수가 비슷한 상대를 찾는 동안
let queueOn = false;
function startQueue() {
  if (!NET.send({ t: 'queue' })) return toast(TS('서버에 연결되지 않았어요'), true);
  queueOn = true; SFX.play('select');
  renderQueue({ sec: 0, range: 100 });
}
function renderQueue(m) {
  if (!queueOn) return;
  const t = myTier(), mm = Math.floor(m.sec / 60), ss = String(m.sec % 60).padStart(2, '0');
  openSheet(TL`<div class="qBox"><img class="pix qEm" alt="" src="${emblemURL(t, 3)}"><h3>상대를 찾는 중…</h3><p class="qT">${mm}:${ss}</p><p class="dim">점수 ±${m.range || 100}점 안에서 찾고 있어요 (기다릴수록 넓어져요)</p>
    ${m.ghost ? TS('<button class="pb gold nt" id="qGhost" style="width:100%">기록 상대와 싸우기 <small>(다른 플레이어의 파티 · 봇 조종 · 점수 절반)</small></button>') : ''}
    <button class="pb dk nt" id="qNo" style="width:100%;margin-top:6px">그만 찾기</button></div>`, true);
  $('qNo').onclick = () => { queueOn = false; NET.send({ t: 'cancel' }); closeSheet(); SFX.play('back'); };
  if ($('qGhost')) $('qGhost').onclick = () => { queueOn = false; NET.send({ t: 'ghost' }); };
}
// 친구 대전: 방 만들기(코드 보여 주기) / 코드로 들어가기. 점수와 상관없어요
function openFriend() {
  openSheet(TL`<h3>친구 대전</h3><p class="dim">점수와 상관없이, 서로 마지막으로 깬 경쟁전 파티로 싸워요.</p>
    <button class="pb go nt" id="frMake" style="width:100%">방 만들기</button>
    <div class="frJoin"><input class="rkIn" id="frCode" inputmode="numeric" maxlength="6" placeholder="친구 방 코드 6자리"><button class="pb nt" id="frGo">들어가기</button></div>
    <button class="pb dk nt" id="pClose" style="width:100%">닫기</button>`);
  $('pClose').onclick = closeSheet;
  $('frMake').onclick = () => { if (!NET.send({ t: 'room' })) toast(TS('서버에 연결되지 않았어요'), true); };
  $('frGo').onclick = () => { const c = $('frCode').value.trim(); if (!/^\d{6}$/.test(c)) return toast(TS('코드 6자리를 넣어 주세요'), true); NET.send({ t: 'join', code: c }); };
}
function renderRoom(code) {
  openSheet(TL`<div class="qBox"><h3>방을 만들었어요</h3><p class="dim">친구에게 이 코드를 알려 주세요 (10분 동안)</p><p class="roomCode">${esc(code)}</p>
    <button class="pb nt" id="rmCopy" style="width:100%">코드 복사</button><button class="pb dk nt" id="rmNo" style="width:100%;margin-top:6px">방 닫기</button></div>`, true);
  $('rmCopy').onclick = async () => toast((await DotSafe.copyText(code)) ? TS('복사했어요') : TS('복사하지 못했어요'));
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
  PVP.begin({ kind: 'practice', foe: { name: TS('연습 상대'), pts: rankNow().pts, tier: myTier(), bot: true }, view: E.pvpView(lr, 0), ev: E.pvpEvents(ev, 0), n: 0, sec: 0 }, 'local', lr);
}

// ---------- 대전 화면 ----------
// 서버(또는 연습 엔진)가 보낸 상태(view)를 run 으로 두고, 이벤트는 평소 전투처럼 playEvents 로 그려요
const PVP = {
  on: false, mode: null, local: null, kind: '', foe: null, n: 0, inbox: [], busy: false, deadline: 0, tick: null, sent: false, endMsg: null, done: false,
  async begin(m, mode, localRun) {
    queueOn = false; closeSheet();
    if (this.on && m.resume && this.mode === 'net') { run = m.view; this.n = m.n; this.sent = false; this.deadline = Date.now() + (m.left || m.sec) * 1000; this.refresh(); return this.prompt(); }
    this.on = true; this.mode = mode; this.local = localRun || null; this.kind = m.kind; this.foe = m.foe; this.n = m.n || 0; this.inbox = []; this.endMsg = null; this.sent = false; this.done = false;
    run = m.view;
    $('sBattle').classList.add('pvp');
    scene.biome = Math.max(0, BIOMES.findIndex(b => b && b.secret)); scene.special = null;   // 대전장: 별똥별 정원 배경 scene.anims = []; scene.fx = []; scene.cube = null; scene.motion = null;
    scene.enemy = E.enemyMon(run).formId; scene.player = E.playerMon(run).formId; scene.ev = scene.pv = false;
    $('eCard').style.visibility = '';
    show('sBattle'); setEnabled(false);
    this.refresh();
    await this.vs();
    if (!this.on || this.done) return;   // 소개 중에 항복·나가기
    SFX.bgm('boss');
    scene.wipe = { t0: now(), dur: 520 };
    this.deadline = Date.now() + (m.sec || 0) * 1000;
    this.busy = true;
    await playEvents(m.ev || []);
    if (!this.on || this.done) { this.busy = false; return; }
    scene.ev = scene.pv = true; renderCard(0); renderCard(1);
    this.busy = false;
    this.prompt();
    this.drain();
  },
  // 맞대결 소개: 나 vs 상대 (티어·이름)
  vs() {
    return new Promise(res => {
      const me = rankNow(), mt = myTier(), f = this.foe || {}, ft = f.tier || 0;
      const kind = { ranked: TS('랭크 대전'), ghost: TS('기록 상대 · 점수 절반'), friend: TS('친구 대전 · 점수 없음'), practice: TS('연습 대전 · 점수 없음') }[this.kind] || '';
      openSheet(`<div class="vsBox"><small>${kind}</small><div class="vsRow">
        <div class="vsP"><img class="pix" alt="" src="${emblemURL(mt, 3)}"><b>${esc(meta.rname || TS('나'))}</b>${tierChip(mt, this.kind === 'practice' ? null : me.pts)}</div>
        <div class="vsX">VS</div>
        <div class="vsP"><img class="pix" alt="" src="${emblemURL(ft, 3)}"><b>${esc(f.name || TS('상대'))}</b>${tierChip(ft, f.bot && this.kind === 'practice' ? null : f.pts)}</div></div>
        <div class="vsTeam">${run.party.map(m => `<img class="pix" alt="" src="${spriteURL(m.formId, false, m.shiny)}">`).join('')}<i>vs</i>${run.enemy.map(m => `<img class="pix" alt="" src="${spriteURL(m.formId, false, m.shiny)}">`).join('')}</div></div>`, true);
      SFX.play('boss'); buzz(80);
      setTimeout(() => { closeSheet(); res(); }, 2300 / Math.sqrt(speed));
    });
  },
  refresh() {
    $('hWave').textContent = 'VS'; $('hMax').textContent = ''; $('hBiome').textContent = (this.foe && this.foe.name) || TS('상대');
    $('pips').innerHTML = [run.party, run.enemy].map((t, s) => `<span class="pvpDots ${s ? 'foe' : ''}">${t.map(m => `<i class="${m.hp > 0 ? '' : 'd'}"></i>`).join('')}</span>`).join('');
    $('hMoney').textContent = '-'; $('hCube').textContent = '-'; $('bDice').style.display = 'none';
    const lk = E.luckOf(run), le = $('hLuck'); if (le) le.hidden = true; void lk;
    renderCard(0); renderCard(1); renderMoves();
  },
  myTurn() { return !!(this.on && !this.done && run && run.need && run.need[0] && !run.over); },
  prompt() {
    clearInterval(this.tick);
    if (!this.on || this.done || !run || run.over) return;   // 끝난 판(항복 등) 뒤에 기술 버튼이 다시 켜지지 않게
    this.refresh();
    if (!this.myTurn()) { setEnabled(false); say(TS('상대가 고르는 중…')); return; }
    this.sent = false;
    if (run.needSwitch) { setEnabled(false); return openParty(true); }
    say(TL`${josa(E.formOf(E.playerMon(run)).name, '은', '는')} 무엇을 할까?`).then(() => $('dlg').classList.add('idle'));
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
    if (!NET.send({ t: 'act', n: this.n, a })) { this.sent = false; toast(TS('연결이 끊겼어요. 다시 연결하는 중…'), true); return this.prompt(); }
    say(TS('상대를 기다리는 중…'));
  },
  foeReady() { if (this.sent && !this.busy) say(TS('상대도 골랐어요!')); },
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
        if (!this.on || this.done) return;   // 보는 중에 항복·나가기 → 남은 연출은 그만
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
    if (this.done) return; this.done = true;   // 결과 창은 한 번만
    clearInterval(this.tick);
    const prevPts = rankNow().pts, prevTier = myTier();
    if (m.kind !== 'practice' && m.pts != null) { meta.rank = { pts: m.pts, w: m.w, l: m.l, d: m.d || 0 }; ledgerOk(); saveMeta(); }
    const win = m.win, delta = m.delta || 0, tier = myTier(), T = RANK_TIERS[tier];
    if (win) { SFX.play('victory'); if (E.playerMon(run) && E.playerMon(run).hp > 0) playMotion(0, 'win'); } else SFX.play(win === false ? 'lose' : 'back');
    await wait(600);
    openSheet(TL`<div class="resBox ${win ? 'win' : win === false ? 'lose' : ''}"><h3>${win ? TS('승리!') : win === false ? (m.why === 'forfeit' ? TS('항복') : TS('패배')) : TS('무승부')}</h3>
      ${m.kind === 'practice' ? TS('<p class="dim">연습 대전이라 점수는 그대로예요</p>') : m.kind === 'friend' ? TS('<p class="dim">친구 대전이라 점수는 그대로예요</p>') : TL`
      <img class="pix resEm" alt="" src="${emblemURL(tier, 4)}"><p class="resPts"><b id="resN">${prevPts}</b>점 <em class="${delta >= 0 ? 'up' : 'dn'}">${delta >= 0 ? '+' : ''}${delta}</em></p>
      ${m.same ? TS('<p class="dim">오늘 같은 상대와 여러 번 붙어서 점수는 그대로예요</p>') : ''}${m.why === 'afk' ? `<p class="dim">${win ? TS('상대가 계속 시간을 넘겨서 이겼어요') : TS('시간을 계속 넘겨서 진 것으로 했어요')}</p>` : m.why === 'left' ? `<p class="dim">${win ? TS('상대가 나가서 이겼어요') : TS('연결이 오래 끊겨서 진 것으로 했어요')}</p>` : ''}
      ${tier !== prevTier ? `<p class="resUp" style="color:${T.color}">${tier > prevTier ? TS('티어 승급!') : TS('티어 강등')} · ${T.name}</p>` : `<p class="dim">${T.name}${RANK_TIERS[tier + 1] ? TL` · ${RANK_TIERS[tier + 1].name}까지 ${RANK_TIERS[tier + 1].min - rankNow().pts}점` : ''}</p>`}`}
      <button class="pb go nt" id="resOk" style="width:100%">확인</button></div>`, true);
    if (m.kind !== 'practice' && m.kind !== 'friend' && $('resN')) { const t0 = performance.now(), to = rankNow().pts; const st = () => { const k = Math.min(1, (performance.now() - t0) / 900); $('resN').textContent = Math.round(prevPts + (to - prevPts) * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(st); }; st(); if (tier > prevTier) setTimeout(() => SFX.play('unlock'), 700); }
    $('resOk').onclick = () => { closeSheet(); this.leave(); openRank(); };
  },
  leave() { clearInterval(this.tick); this.on = false; this.mode = null; this.local = null; run = null; $('sBattle').classList.remove('pvp'); if ($('pvpT')) $('pvpT').hidden = true; },
};

// ---------- 티어 선물 상자 (일반·엔드리스 시작) ----------
// 화면 전체: 티어 문장과 도는 빛, 도트 상자(일반 나무 · 에픽 보라 · 레전더리 황금). 누르면 흔들리다 뚜껑이 날아가며 빛 조각이 터지고 보상이 떠올라요.
// 그림은 작은 캔버스(128×96)에 도트로 그리고 정수 배로 키워서 게임 도트와 같은 느낌
const GB = {   // 몸 · 어두운 쪽 · 밝은 쪽 · 리본 · 리본 그림자
  0: ['#b07a46', '#7a4e28', '#d8a26a', '#e0544c', '#9b2f28'],
  1: ['#8a4ee0', '#552a96', '#b88cff', '#ffd24a', '#b88410'],
  2: ['#f2c230', '#a87a08', '#fff0a0', '#e0544c', '#9b2f28'],
};
const GB_SPARK = { 0: ['#ffffff', '#f4e9cf', '#d8a26a'], 1: ['#e8d4ff', '#b88cff', '#ffffff', '#ffd24a'], 2: ['#fff6b0', '#ffd24a', '#ffffff', '#ffc8ee', '#9fe8ff'] };
const GB_NAME = [TS('일반'), TS('에픽'), TS('레전더리')];
// 상자 한 개: (x, y) = 몸통 왼쪽 위. lid = 뚜껑 { dx, dy, a(투명도) } 또는 null(닫힘)
function drawGiftBox(c, x, y, g, lid, open) {
  const C = GB[g], P = (px, py, w, h, col) => { c.fillStyle = col; c.fillRect(Math.round(px), Math.round(py), w, h); };
  const W = 22, H = 14;
  P(x, y, W, H, '#241a2e');                                    // 테두리
  P(x + 1, y + 1, W - 2, H - 2, C[0]);
  P(x + 1, y + H - 4, W - 2, 3, C[1]);                         // 아래 그늘
  P(x + 1, y + 1, W - 2, 1, C[2]);                             // 윗변 빛
  if (g === 0) for (let k = 4; k < H - 2; k += 4) P(x + 1, y + k, W - 2, 1, C[1]);   // 나무 판자
  if (g === 2) { P(x + 3, y + 3, 1, 1, '#ffffff'); P(x + W - 5, y + 5, 1, 1, '#fff6b0'); }
  P(x + 9, y + 1, 4, H - 2, C[3]); P(x + 12, y + 1, 1, H - 2, C[4]);   // 세로 리본
  if (open) { P(x + 1, y + 1, W - 2, 3, '#1b1430'); P(x + 2, y + 2, W - 4, 1, mix(C[1], '#000000', 0.4)); }   // 열린 안쪽
  if (!lid || lid.a <= 0) return;
  c.globalAlpha = lid.a;
  const lx = x - 1 + lid.dx, ly = y - 6 + lid.dy;
  P(lx, ly, W + 2, 6, '#241a2e'); P(lx + 1, ly + 1, W, 4, C[0]); P(lx + 1, ly + 1, W, 1, C[2]); P(lx + 1, ly + 4, W, 1, C[1]);
  P(lx + 10, ly + 1, 4, 4, C[3]); P(lx + 13, ly + 1, 1, 4, C[4]);
  // 나비 리본
  P(lx + 5, ly - 4, 5, 4, '#241a2e'); P(lx + 6, ly - 3, 3, 2, C[3]); P(lx + 14, ly - 4, 5, 4, '#241a2e'); P(lx + 15, ly - 3, 3, 2, C[3]);
  P(lx + 10, ly - 2, 4, 3, '#241a2e'); P(lx + 11, ly - 1, 2, 1, C[4]);
  c.globalAlpha = 1;
}
function openGifts(res) {
  return new Promise(done => {
    if (!res || !res.length) return done();
    const tier = myTier(), T = RANK_TIERS[tier], fxOn = cfg.fx !== false;
    // 등급 낮은 상자부터 (마지막에 제일 좋은 것)
    const items = res.map((g, i) => ({ g, i })).sort((a, b) => a.g.tier - b.g.tier || a.i - b.i);
    const ov = document.createElement('div'); ov.id = 'gfOv'; ov.className = 'nt';
    ov.style.setProperty('--tc', T.color); ov.style.setProperty('--td', T.dark);
    ov.innerHTML = TL`<div class="gfRays"></div><div class="gfTop"><img class="pix" alt="" src="${emblemURL(tier, 4)}"><b>${T.name} 선물 상자</b><small>경쟁전 티어 보상 · 상자 ${res.length}개 · 눌러서 열어요</small></div>
      <canvas id="gfCv" class="pix"></canvas><div class="gfList" id="gfList"></div><button class="pb go nt" id="gfOk">모두 열기</button>`;
    document.body.appendChild(ov);
    const cv = $('gfCv'), LW = 128, LH = 92, low = document.createElement('canvas'); low.width = LW; low.height = LH;
    const lc = low.getContext('2d'), c = cv.getContext('2d');
    const fit = () => { const dpr = window.devicePixelRatio || 1, wid = Math.min(ov.clientWidth - 16, 480), k = Math.max(1, Math.floor(wid * dpr / LW)); cv.width = LW * k; cv.height = LH * k; cv.style.width = LW * k / dpr + 'px'; cv.style.height = LH * k / dpr + 'px'; };
    fit();
    // 자리: 3개까지 한 줄, 4~5개는 3 + 2
    const n = items.length, rows = n <= 3 ? [n] : [3, n - 3], boxes = [];
    let k = 0;
    rows.forEach((cnt, r) => { for (let q = 0; q < cnt; q++, k++) { const x = Math.round(LW / 2 + (q - (cnt - 1) / 2) * 38 - 11), y = rows.length === 1 ? 52 : 34 + r * 40; boxes.push({ ...items[k], x, y, t0: 250 + k * 150, open: 0, icon: null }); } });
    for (const b of boxes) { const im = new Image(); im.src = iconURL(b.g.id); b.icon = im; }
    const parts = [], t0 = performance.now();
    let flash = 0, raf = 0, opened = 0, closing = false;
    const ease = x => 1 - (1 - x) ** 3, bounce = x => (x < 0.7 ? ease(x / 0.7) : 1 + Math.sin((x - 0.7) / 0.3 * Math.PI) * 0.08);
    function pop(b) {
      const cols = GB_SPARK[b.g.tier], cnt = fxOn ? [16, 28, 46][b.g.tier] : 6, cx = b.x + 11, cy = b.y - 2;
      for (let q = 0; q < cnt; q++) { const a = Math.random() * Math.PI * 2, v = 0.6 + Math.random() * (1.2 + b.g.tier * 0.6); parts.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.1, life: 40 + Math.random() * 30 + b.g.tier * 12, age: 0, col: cols[q % cols.length], s: Math.random() < 0.3 ? 2 : 1 }); }
      if (b.g.tier >= 2) flash = 1;
      SFX.play(b.g.tier >= 2 ? 'gLegend' : b.g.tier === 1 ? 'gEpic' : 'gPop'); buzz(b.g.tier >= 2 ? 120 : 30);
    }
    function addCard(b) {
      const it = ITEMS[b.g.id], who = b.g.uid != null && run.party.find(m => m.uid === b.g.uid);
      const el = document.createElement('div'); el.className = 'gfCard g' + b.g.tier;
      el.innerHTML = `<img class="pix" alt="" src="${iconURL(b.g.id)}"><div><b>${esc(it.name)}</b><small><em>${GB_NAME[b.g.tier]}</em>${who ? TL` · ${esc(E.formOf(who).name)}에게` : ''}${it.desc ? ` · ${esc(it.desc)}` : ''}</small></div>`;
      $('gfList').appendChild(el); el.scrollIntoView({ block: 'nearest' });
    }
    function openBox(b) {
      if (b.open) return;
      b.open = performance.now(); opened++;
      setTimeout(() => { pop(b); addCard(b); if (opened === boxes.length) setTimeout(() => { $('gfOk').textContent = TS('모험 시작!'); $('gfOk').classList.add('ready'); }, 600); }, 380);
    }
    function frame(now) {
      const t = now - t0;
      lc.clearRect(0, 0, LW, LH);
      // 바닥 빛
      for (const b of boxes) {
        const g = b.g.tier, appear = Math.min(1, Math.max(0, (t - b.t0) / 420));
        if (appear <= 0) continue;
        const by = b.y - (1 - bounce(appear)) * 40;
        // 그림자
        lc.fillStyle = 'rgba(0,0,0,0.35)'; lc.fillRect(b.x + 2, b.y + 14, 18, 2);
        // 닫힌 상자: 등급별로 기다리는 빛 (레전더리는 반짝임)
        let jx = 0, lid = { dx: 0, dy: 0, a: 1 }, open = false;
        if (!b.open && appear >= 1 && g >= 1) {
          const ph = (t / (g === 2 ? 500 : 800) + b.i) % 1;
          if (fxOn && ph < 0.5) { lc.fillStyle = GB_SPARK[g][Math.floor(t / 300 + b.i) % GB_SPARK[g].length]; const sx = b.x + ((b.i * 7 + Math.floor(t / 500)) % 24) - 1, sy = by - 8 + ((b.i * 5 + Math.floor(t / 500) * 3) % 20); lc.fillRect(sx, sy, 1, 1); if (ph < 0.25) { lc.fillRect(sx - 1, sy, 3, 1); lc.fillRect(sx, sy - 1, 1, 3); } }
          if (g === 2 && Math.floor(t / 1600) % 2 === 0 && (t % 1600) < 260) jx = (Math.floor(t / 60) % 2 ? 1 : -1);   // 황금 상자는 가끔 들썩
        }
        if (b.open) {
          const ot = now - b.open;
          if (ot < 380) { const f = ot / 380; jx = Math.round(Math.sin(ot / (40 - f * 25)) * (1 + f * 1.5)); }
          else {
            open = true; const f = Math.min(1, (ot - 380) / 420);
            lid = { dx: (b.i % 2 ? 1 : -1) * f * 16, dy: -f * 26 + f * f * 10, a: 1 - f };
            // 빛줄기 (에픽·레전더리)
            if (g >= 1 && fxOn) {
              const cx = b.x + 11, cy = b.y - 10 - ease(f) * 6, rot = now / 1400, L = g === 2 ? 30 : 20;
              lc.save(); lc.globalAlpha = 0.18 + 0.08 * Math.sin(now / 200); lc.fillStyle = GB[g][2];
              for (let q = 0; q < 8; q++) { const a = rot + q * Math.PI / 4; lc.beginPath(); lc.moveTo(cx, cy); lc.lineTo(cx + Math.cos(a - 0.12) * L, cy + Math.sin(a - 0.12) * L); lc.lineTo(cx + Math.cos(a + 0.12) * L, cy + Math.sin(a + 0.12) * L); lc.fill(); }
              lc.restore();
            }
            // 보상 아이콘: 상자에서 떠올라요 (등급 색 테두리가 숨쉬듯)
            const iy = Math.round(b.y - 6 - ease(f) * 12 + Math.sin(now / 400 + b.i) * (f >= 1 ? 1 : 0)), ix = b.x + 6;
            const ring = GB[g][g === 0 ? 2 : 2];
            lc.fillStyle = '#241a2e'; lc.fillRect(ix - 1, iy - 1, 12, 12);
            lc.fillStyle = g === 0 ? '#fff6e0' : ring; lc.fillRect(ix, iy, 10, 10);
            if (g >= 1 && Math.floor(now / 250) % 2) { lc.fillStyle = '#ffffff'; lc.fillRect(ix - 1, iy - 1, 2, 2); lc.fillRect(ix + 9, iy + 9, 2, 2); }
            if (b.icon.complete) lc.drawImage(b.icon, ix, iy, 10, 10);
          }
        }
        drawGiftBox(lc, b.x + jx, by, g, lid, open);
      }
      // 빛 조각
      for (let q = parts.length - 1; q >= 0; q--) { const p = parts[q]; p.age++; p.x += p.vx; p.y += p.vy; p.vy += 0.06; p.vx *= 0.985; if (p.age > p.life) { parts.splice(q, 1); continue; } lc.globalAlpha = p.age > p.life * 0.7 ? 0.5 : 1; lc.fillStyle = p.col; lc.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s); }
      lc.globalAlpha = 1;
      if (flash > 0) { lc.fillStyle = `rgba(255,248,200,${flash * 0.55})`; lc.fillRect(0, 0, LW, LH); flash = Math.max(0, flash - 0.05); }
      c.imageSmoothingEnabled = false; c.clearRect(0, 0, cv.width, cv.height); c.drawImage(low, 0, 0, cv.width, cv.height);
      if (!closing) raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    SFX.play('unlock');
    cv.onclick = e => {
      const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * LW, y = (e.clientY - r.top) / r.height * LH, t = performance.now() - t0;
      const b = boxes.find(b => t >= b.t0 + 300 && x >= b.x - 3 && x <= b.x + 25 && y >= b.y - 12 && y <= b.y + 16);
      if (b) openBox(b);
    };
    const finish = () => { closing = true; cancelAnimationFrame(raf); ov.classList.add('out'); setTimeout(() => { ov.remove(); renderHud(); renderCard(0); done(); }, 260); };
    $('gfOk').onclick = () => {
      if (opened < boxes.length) { boxes.filter(b => !b.open).forEach((b, q) => setTimeout(() => openBox(b), q * 420)); $('gfOk').disabled = true; setTimeout(() => { $('gfOk').disabled = false; }, (boxes.length - opened) * 420 + 1000); return; }
      SFX.play('select'); finish();
    };
    window.addEventListener('resize', fit, { once: true });
  });
}

// ---------- 버튼 ----------
if ($('bRank')) $('bRank').onclick = () => { SFX.play('select'); openRank(); };
$('rkBack').onclick = () => { SFX.play('back'); renderTitle(); show('sTitle'); };
$('rkPlay').onclick = () => goStart('ranked');   // 경쟁전은 여기서만 (새 모험 화면에는 경쟁전 모드가 없어요)
$('rkFind').onclick = () => startQueue();
$('rkFriend').onclick = () => { SFX.play('select'); openFriend(); };
$('rkPrac').onclick = () => { SFX.play('select'); startPractice(); };
$('rkTiers').onclick = () => { SFX.play('select'); openTierTable(); };
$('rkTop').onclick = () => { SFX.play('select'); openRankList(); };
$('tTop').onclick = () => { SFX.play('select'); openRankList(); };   // 로비 1위 카드를 누르면 랭킹
$('rkName').onclick = () => { SFX.play('select'); openRename(); };
renderTitleRank();
if (rankUrl()) setTimeout(() => NET.open(), 1500);   // 켤 때 조용히 연결 (점수·티어 받아 오기)
