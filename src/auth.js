// ===== 로그인 (구글 · 게스트) · 클라우드 저장 =====
// 처음 켜면 로그인 화면: '구글로 계속하기' 또는 '게스트로 시작'. 고른 것은 'dotrogue-auth'(이 기기 전용, 백업·클라우드에 안 들어감)에 남아요.
// - 게스트: 서버를 안 써요. 기록은 이 기기에만. 설정 → 계정에서 나중에 구글 계정을 연결하면 지금 기록을 계정에 올려요.
// - 구글: 로그인하면 계정 기록(서버 /save)과 이 기기 기록을 맞춰요(한쪽만 있으면 그쪽, 둘 다 있으면 골라요). 로그인 중에는 기록이 바뀔 때마다(45초마다·앱을 내릴 때) 올려요.
// - 로그아웃: 지금 기록을 계정에 올린 뒤 이 기기의 기록을 지워요(DotSafe.wipe). 다시 로그인하면 계정에서 불러와요.
// 클라우드 코드는 DotSafe.exportCloud (진행 중인 판·저장 칸까지, 서명이 맞는 값만) — 불러올 때 readCloud·applyCloud 로 서명을 새로 해요.
// AUTH_CFG.mode
//   'test'  : 테스트 로그인. 구글 창 대신 가짜 계정. 경쟁전 서버 주소가 있으면 그 서버에(서버를 AUTH_TEST=1 로 켜요), 없으면 이 기기 안의 가짜 클라우드('dotcloud-test')에 저장
//   'server': 구글 로그인(googleClientId 필요, 구글 로그인 창으로 갔다가 id 토큰을 들고 돌아와요) → 서버(server/index.js /auth/google)가 확인
const AUTH_CFG = { mode: 'test', googleClientId: '' };
const ACCT = (() => {
  const KEY = DotSafe.AUTH_KEY, FAKE = 'dotcloud-test', UP_MS = 45e3;
  const read = () => { try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); return o && ['guest', 'google', 'test', 'admin'].includes(o.kind) ? o : null; } catch (e) { return null; } };
  const write = o => { try { DotSafe.put(KEY, JSON.stringify(o)); } catch (e) {} };
  let st = read(), inflight = null, conflict = false, leaving = false;   // leaving: 로그아웃·계정 기록으로 바꾸는 중 — 그 뒤로는 절대 안 올려요(지운 기록을 올리면 계정이 비어요)
  // 자동 테스트(?test)는 로그인 화면 없이 게스트로 (로그인 화면을 보려면 &login)
  const autoGuest = () => DotSafe.testMode && !/[?&]login\b/.test(location.search);
  const base = () => { const u = rankUrl(); if (!u) return ''; try { const x = new URL(u); x.protocol = x.protocol === 'wss:' ? 'https:' : 'http:'; x.pathname = '/'; x.search = ''; x.hash = ''; return x.href.replace(/\/$/, ''); } catch (e) { return ''; } };
  const local = () => AUTH_CFG.mode === 'test' && !base();   // 테스트 로그인 + 서버 없음 = 이 기기 안의 가짜 클라우드
  const googleReady = () => AUTH_CFG.mode === 'test' || (!!AUTH_CFG.googleClientId && !!base());
  const logged = () => !!st && (st.kind === 'google' || st.kind === 'test');
  async function api(method, path, body) {
    if (local()) return fakeApi(method, path, body);
    const ac = window.AbortController ? new AbortController() : null, to = setTimeout(() => ac && ac.abort(), 15000);
    try {
      const r = await fetch(base() + path, { method, headers: { 'content-type': 'application/json', ...(st && st.token ? { authorization: 'Bearer ' + st.token } : {}) }, body: body == null ? undefined : JSON.stringify(body), signal: ac ? ac.signal : undefined });
      let j = {}; try { j = await r.json(); } catch (e) {}
      return { s: r.status, j };
    } finally { clearTimeout(to); }
  }
  // 가짜 클라우드 (테스트 로그인, 서버 없음): 이 기기 안 'dotcloud-test' (기록 지우기·로그아웃에도 남아요)
  function fakeApi(method, path, body) {
    let c = null; try { c = JSON.parse(localStorage.getItem(FAKE) || 'null'); } catch (e) {}
    if (path === '/auth/google') return { s: 200, j: { token: 'local', account: { name: TS('테스트 계정'), email: '', provider: 'test' }, save: c && c.code ? { at: c.at } : null } };
    if (path === '/save' && method === 'GET') return { s: 200, j: c && c.code ? c : { code: null, at: 0 } };
    if (path === '/save' && method === 'PUT') {
      if (c && c.code && !body.force && Number(body.base) !== c.at) return { s: 409, j: { at: c.at } };
      const at = Math.max(Date.now(), c ? c.at + 1 : 0); try { DotSafe.put(FAKE, JSON.stringify({ code: body.code, at })); } catch (e) { return { s: 500, j: {} }; }
      return { s: 200, j: { at } };
    }
    return { s: 200, j: { ok: true } };
  }
  // 이 기기에 지킬 만한 기록이 있는지 (처음 켠 상태면 없음)
  const hasProgress = () => (meta.runs || 0) > 0 || (meta.best || 0) > 0 || Object.values(meta.stones || {}).some(v => v > 0) || meta.unlocked.length > START_UNLOCKED.length || !!savedRun(false);
  const localSummary = () => { const d = {}; try { d[SAVE_KEY] = localStorage.getItem(SAVE_KEY); d[RUN_KEY] = localStorage.getItem(RUN_KEY); } catch (e) {} return backupSummary({ at: Date.now(), ver: GAME_VER, d }); };
  let lastHash = null;
  // 올리기: 이미 올리는 중이면 그게 끝난 뒤 다시 (로그아웃이 자동 올리기와 겹쳐도 실패로 보지 않게)
  async function upload(force) {
    while (inflight) { try { await inflight; } catch (e) {} }
    if (!logged() || leaving) return { s: 0 };
    const p = doUpload(force); inflight = p;
    try { return await p; } finally { if (inflight === p) inflight = null; }
  }
  async function doUpload(force) {
    try {
      if (!localStorage.getItem(SAVE_KEY)) return { s: 0, empty: true };   // 빈 기록(지운 직후 등)은 절대 안 올려요
      const code = await DotSafe.exportCloud(GAME_VER), h = DotSafe.hash(code);
      if (!force && h === lastHash) return { s: 200, same: true };
      const r = await api('PUT', '/save', { code, base: st.cloudAt || 0, force: !!force });
      if (r.s === 200) { st.cloudAt = r.j.at; st.upAt = Date.now(); write(st); lastHash = h; conflict = false; }
      else if (r.s === 409) conflict = true;
      else if (r.s === 401) { st.expired = true; write(st); }
      return r;
    } catch (e) { return { s: 0, err: e }; }
  }
  // 로그인 뒤: 계정 기록과 이 기기 기록 맞추기
  async function settle(saveInfo) {
    let cloud = null;
    if (saveInfo) { const g = await api('GET', '/save'); if (g.s === 200 && g.j.code) cloud = g.j; }
    if (!cloud) { const r = await upload(true); toast(r.s === 200 ? (hasProgress() ? TS('계정에 지금 기록을 올렸어요') : TS('로그인했어요')) : TS('계정에 저장하지 못했어요. 나중에 다시 올려요'), r.s !== 200); return enterTitle(); }
    let p; try { p = await DotSafe.readCloud(cloud.code); } catch (e) { toast(TS('계정 기록을 읽지 못했어요'), true); return enterTitle(); }
    const useCloud = () => { leaving = true; try { DotSafe.applyCloud(p); st.cloudAt = cloud.at; write(st); } catch (e) { leaving = false; return toast(e.message, true); } DotSafe.reloadSoon(); };   // freeze: 다시 켜기 전 늦게 오는 저장(경쟁전 연결 등)이 받은 기록을 덮어쓰지 않게
    if (!hasProgress()) return useCloud();
    openSheet(TL`<h3>어느 기록으로 할까요?</h3><p class="dim">계정과 이 기기에 기록이 둘 다 있어요. 고르지 않은 쪽은 사라져요.</p>
      <div class="ist">계정 기록 <small>${fmtDate(cloud.at)}</small></div>${backupSummary(p)}<button class="pb go nt" id="acCloud" style="width:100%">계정 기록으로</button>
      <div class="ist">이 기기 기록</div>${localSummary()}<button class="pb nt" id="acLocal" style="width:100%">이 기기 기록으로 (계정에 덮어쓰기)</button>`, true);
    $('acCloud').onclick = () => { SFX.play('select'); closeSheet(); useCloud(); };
    $('acLocal').onclick = async () => { SFX.play('select'); st.cloudAt = cloud.at; write(st); const r = await upload(true); closeSheet(); toast(r.s === 200 ? TS('이 기기 기록을 계정에 올렸어요') : TS('계정에 저장하지 못했어요'), r.s !== 200); enterTitle(); };
  }
  function enterTitle() { if ($('ov').classList.contains('on')) closeSheet(); renderTitle(); show('sTitle'); SFX.bgm && SFX.bgm('title'); const t = $('adminTag'); if (t) t.hidden = !(st && st.kind === 'admin'); }
  async function finishLogin(idToken) {
    $('lgGoogle').disabled = true;
    try {
      const r = await api('POST', '/auth/google', { idToken });
      if (r.s !== 200 || !r.j.token) { toast(r.j.error || TS('로그인하지 못했어요'), true); return; }
      st = { kind: r.j.account.provider === 'test' ? 'test' : 'google', token: r.j.token, name: r.j.account.name || '', email: r.j.account.email || '', cloudAt: r.j.save ? r.j.save.at : 0 };
      write(st); lastHash = null;
      await settle(r.j.save);
    } catch (e) { toast(TS('서버에 연결하지 못했어요. 인터넷을 확인해 주세요'), true); }
    finally { $('lgGoogle').disabled = false; }
  }
  // 구글 로그인: 구글 로그인 창으로 갔다가 주소 뒤(#id_token=…)에 토큰을 들고 돌아와요 (외부 스크립트 없이)
  function google() {
    if (AUTH_CFG.mode === 'test') {   // 테스트 계정 번호는 이 기기에 하나 (로그아웃·기록 지우기에도 남아서 다시 로그인하면 같은 계정)
      let v = null; try { v = localStorage.getItem('dotcloud-testsub'); } catch (e) {}
      if (!v || !/^[a-z0-9]{4,20}$/.test(v)) { v = Math.random().toString(36).slice(2, 10).padEnd(6, '0'); try { DotSafe.put('dotcloud-testsub', v); } catch (e) {} }
      return finishLogin('test-' + v);
    }
    if (!googleReady()) return toast(TS('구글 로그인은 서버가 열리면 쓸 수 있어요'), true);
    const nonce = Math.random().toString(36).slice(2) + Date.now().toString(36);
    try { sessionStorage.setItem('dotrogue-nonce', nonce); } catch (e) {}
    const q = new URLSearchParams({ client_id: AUTH_CFG.googleClientId, redirect_uri: location.origin + location.pathname, response_type: 'id_token', scope: 'openid email profile', nonce, prompt: 'select_account' });
    location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + q;
  }
  function fromRedirect() {
    const h = new URLSearchParams(location.hash.replace(/^#/, '')), tok = h.get('id_token'); if (!tok) return null;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    let n = null; try { n = sessionStorage.getItem('dotrogue-nonce'); sessionStorage.removeItem('dotrogue-nonce'); } catch (e) {}
    try { const p = JSON.parse(atob(tok.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); if (!n || p.nonce !== n) return null; } catch (e) { return null; }
    return tok;
  }
  async function logout() {
    if (!logged()) return;
    if (!(await askYesNo(TS('로그아웃할까요?'), TS('지금 기록을 계정에 저장하고, 이 기기에서는 지워요. 다시 로그인하면 불러와요.'), TS('로그아웃'), TS('취소')))) return openSettings(false);
    toast(TS('계정에 저장하는 중…'));
    let r = await upload(true);
    if (r.s !== 200) {
      const msg = r.s === 401 ? TS('로그인이 만료돼서 계정에 저장하지 못했어요.') : TS('계정에 저장하지 못했어요(인터넷 확인).');
      if (!(await askYesNo(TS('그래도 로그아웃할까요?'), TL`${msg} 그래도 로그아웃하면 이 기기의 기록은 지워지고, 계정에는 마지막으로 저장한 기록${st.upAt ? `(${fmtDate(st.upAt)})` : ''}만 남아요.`, TS('그래도 로그아웃'), TS('취소')))) return openSettings(false);
    }
    leaving = true;   // 여기부터는 자동 올리기 금지 (지운 뒤 페이지를 떠날 때 빈 기록을 올리면 안 돼요)
    try { await api('POST', '/logout', {}); } catch (e) {}
    DotSafe.wipe(); DotSafe.reloadSoon();
  }
  // 관리자 모드(임시): 캐릭터·이로치(반짝이·색)·두 번째·세 번째 패시브를 모두 해금. 켤 때마다 다시(새 캐릭터도). 나가면 이 기기 기록을 지워요
  const admin = () => !!st && st.kind === 'admin';
  function adminUnlock() {
    const all = LINE_LIST.map(L => L.id);
    meta.unlocked = all.slice(); meta.sparkOpen = all.slice(); meta.shinyOpen = all.slice(); meta.awakeOpen = all.slice();
    meta.awake3Open = LINE_LIST.filter(L => L.kind === 'L').map(L => L.id);
    ledgerOk(); saveMeta();
  }
  function enterAdmin() { st = { kind: 'admin' }; write(st); adminUnlock(); enterTitle(); toast(TS('관리자 모드: 캐릭터·이로치·패시브 모두 해금')); }
  async function leaveAdmin() {
    if (!(await askYesNo(TS('관리자 모드를 나갈까요?'), TS('이 기기의 기록(관리자 모드에서 한 것)을 지우고 처음 화면으로 가요.'), TS('나가기'), TS('취소')))) return openSettings(false);
    leaving = true; DotSafe.wipe(); DotSafe.reloadSoon();
  }
  // 설정 → 계정 줄
  function row() {
    if (admin()) return TL`<div class="acRow adm"><div><b>관리자 모드 (임시)</b><small>모두 해금 · 경쟁전은 연습만 · 계정에 저장 안 함</small></div><button class="pb dk nt" id="acAdmOut">나가기</button></div>`;
    if (logged()) return TL`<div class="acRow"><div><b>${esc(st.name || TS('구글 계정'))}</b><small>${st.kind === 'test' ? TS('테스트 로그인') : esc(st.email || TS('구글'))}${st.upAt ? TL` · 저장 ${fmtDate(st.upAt)}` : ''}${st.expired ? TS(' · <em>다시 로그인 필요</em>') : ''}</small></div><button class="pb dk nt" id="acOut">로그아웃</button></div>
      ${conflict ? TL`<div class="acConf"><b>다른 기기에서 더 새로 저장한 기록이 계정에 있어요.</b><div class="row2"><button class="pb go nt" id="acPull">계정 기록 불러오기</button><button class="pb nt" id="acPush">이 기기로 덮어쓰기</button></div></div>` : ''}`;
    return TL`<div class="acRow"><div><b>게스트</b><small>기록은 이 기기에만 남아요</small></div><button class="pb go nt" id="acLink" ${googleReady() ? '' : 'disabled'}>구글 계정 연결</button></div>`;
  }
  function bindRow() {
    if ($('acOut')) $('acOut').onclick = () => { SFX.play('select'); logout(); };
    if ($('acAdmOut')) $('acAdmOut').onclick = () => { SFX.play('select'); leaveAdmin(); };
    if ($('acLink')) $('acLink').onclick = () => { SFX.play('select'); closeSheet(); google(); };
    if ($('acPull')) $('acPull').onclick = async () => {
      SFX.play('select');
      try { const g = await api('GET', '/save'); if (g.s !== 200 || !g.j.code) return toast(TS('계정 기록을 못 받았어요'), true); const p = await DotSafe.readCloud(g.j.code); leaving = true; DotSafe.applyCloud(p); st.cloudAt = g.j.at; write(st); DotSafe.reloadSoon(); }
      catch (e) { leaving = false; toast(TS('계정 기록을 불러오지 못했어요'), true); }
    };
    if ($('acPush')) $('acPush').onclick = async () => { SFX.play('select'); const r = await upload(true); toast(r.s === 200 ? TS('이 기기 기록을 계정에 올렸어요') : TS('계정에 저장하지 못했어요'), r.s !== 200); openSettings(false); };
  }
  function renderLogin() {
    const g = $('lgGoogle'); g.disabled = !googleReady();
    g.innerHTML = TL`<span class="gMark">G</span>구글로 계속하기${AUTH_CFG.mode === 'test' ? TS(' <small>(테스트)</small>') : ''}`;
    $('lgNote').textContent = AUTH_CFG.mode === 'test' ? TS('테스트 로그인: 구글 대신 가짜 계정으로 로그인·로그아웃 흐름을 확인해요.') : googleReady() ? TS('구글로 로그인하면 기록이 계정에 저장돼요.') : TS('구글 로그인은 서버가 열리면 쓸 수 있어요.');
  }
  $('lgGoogle').onclick = () => { SFX.play('select'); google(); };
  $('lgGuest').onclick = () => { SFX.play('select'); st = { kind: 'guest' }; write(st); enterTitle(); };
  $('lgAdmin').onclick = () => { SFX.play('select'); enterAdmin(); };
  const adminTag = () => { const t = $('adminTag'); if (t) t.hidden = !admin(); };
  // 켤 때
  (async () => {
    const tok = fromRedirect();
    if (tok) { renderLogin(); show('sLogin'); return finishLogin(tok); }
    if (!st && !autoGuest()) { renderLogin(); show('sLogin'); return; }
    if (admin()) { adminUnlock(); adminTag(); renderTitle(); }
    if (logged() && st.cloudAt) { try { const p = await api('GET', '/save'); if (p.s === 200 && p.j.code && p.j.at > st.cloudAt) conflict = true; } catch (e) {} }   // 다른 기기가 더 새로 올렸는지
  })();
  // 로그인 중이면 기록이 바뀔 때 올려요 (45초마다 · 앱을 내릴 때). 다른 기기와 부딪히면 멈추고 설정에서 알려 줘요
  setInterval(() => { if (logged() && !leaving && !conflict && !st.expired && !document.hidden) upload(false); }, UP_MS);
  document.addEventListener('visibilitychange', () => { if (document.hidden && logged() && !leaving && !conflict && !st.expired) upload(false); });
  return { row, bindRow, logout, upload, state: () => st, logged, hasProgress, google, admin };
})();
