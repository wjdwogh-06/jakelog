// ===== 세이브 백업 · 오류 대비 =====
if (typeof TL === 'undefined' && typeof require !== 'undefined') require('./i18n.js');   // node(서버·테스트): 한국어 그대로
// 게임 코드보다 먼저 따로 실행돼요. 그래서 게임이 켜지다 멈춰도 오류 창이 뜨고, 그 창에서 백업 코드를 꺼낼 수 있어요.
// - 백업 코드: 이 기기에 저장된 'dotrogue_' 로 시작하는 값(도감·스타터·강화석·뽑기권·설정)을 통째로. 진행 중인 판은 넣지 않아요
//   (판을 백업했다 되돌리면 진 판·나쁜 보상을 몇 번이고 다시 할 수 있어서). 불러오기·되돌리기도 진행 중인 판은 건드리지 않아요
//   JSON → 압축(deflate) → base64 로 만든 글자. 'DOTROGUE1.' (압축) 또는 'DOTROGUE0.' (압축 못 하는 브라우저) 로 시작해요.
//   중간이 잘리거나 바뀌면 확인값(h)이 안 맞아서 불러오지 않아요.
// - 오류 창: 처리 안 된 오류가 나면 기록(최근 8개, 'dotrogue-errlog')을 남기고 "다시 시작 / 계속하기"를 물어요.
//   판은 층을 시작할 때 저장하고, 그 층에서 한 행동은 할 때마다 바로 'dotrogue-run-tail'에 적어서 다시 켜면 마지막 행동 뒤부터 그대로 이어져요
//   (껐다 켜서 진 전투·실패한 포획·보상을 다시 하는 걸 막아요).
//   이어하기 직후 오류가 연달아 두 번 나면(같은 곳에서 계속 멈춤) 그때만 한 층 전 저장('dotrogue-run-prev')으로 되돌리는 버튼이 나와요.
// - 창 하나만: 같은 기기에서 게임을 두 창(탭)으로 열면 나중에 연 창만 저장하고 먼저 연 창은 멈춰요(옛 창으로 되돌려 저장하는 것 막기).
// - 조작 감지: 기록(dotrogue_v1)·판(dotrogue_run)·한 층 전 판은 게임이 쓸 때마다 서명('dotrogue-sig')과 사본('dotrogue-ok-…')을 같이 남겨요.
//   게임 밖(개발자 도구·파일 편집)에서 값을 바꾸면 켤 때 서명이 안 맞아서 마지막으로 게임이 쓴 값으로 되돌려요.
//   서버 없이 폰 안에서만 도는 게임이라 코드를 뜯어 서명까지 다시 만드는 사람은 못 막아요. 흔한 기록 고치기를 막는 장치예요.
// 하이픈('dotrogue-…')으로 시작하는 키는 백업에 넣지 않는 이 기기 전용 값이에요.
const DotSafe = (() => {
  const PRE = 'dotrogue_', MARK = 'DOTROGUE', LOG = 'dotrogue-errlog', UNDO = 'dotrogue-undo', PREV = 'dotrogue-run-prev', ASIDE = 'dotrogue-run-aside', RUN = 'dotrogue_run', META = 'dotrogue_v1';
  const TAIL = 'dotrogue-run-tail', OWNER = 'dotrogue-owner', CRASH = 'dotrogue-crash';
  const SLOT_KEYS = [1, 2, 3, 4, 5, 6].flatMap(n => [`dotrogue-slot-${n}`, `dotrogue-slot-${n}-prev`, `dotrogue-slot-${n}-tail`]);   // 저장 칸에 빼 둔 판 (ui.js parkKeys)
  const SIG = 'dotrogue-sig', OK = 'dotrogue-ok-', SIGNED = [META, RUN, PREV, TAIL, ...SLOT_KEYS];
  const NO_BACKUP = new Set([RUN]);   // 백업·불러오기·되돌리기에서 빼는 값 (진행 중인 판)
  const testMode = typeof location !== 'undefined' && /[?&]test\b/.test(location.search);   // 자동 테스트만 내부 값(__dot)을 열어 봐요
  const ls = () => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; } };   // 막힌 환경(일부 미리보기 창)에선 null
  const get = k => { try { return ls().getItem(k); } catch (e) { return null; } };
  const keys = () => { const o = []; try { const s = ls(); for (let i = 0; i < s.length; i++) { const k = s.key(i); if (k && k.startsWith(PRE) && !NO_BACKUP.has(k)) o.push(k); } } catch (e) {} return o.sort(); };
  const hash = s => { let a = 2166136261, b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = (Math.imul(b, 33) + c) | 0; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64 = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };
  const pipe = async (u, T) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(T)).arrayBuffer());
  const BAD = TS('코드가 중간에 잘렸거나 바뀌었어요. 처음(DOTROGUE)부터 끝까지 다시 복사해 주세요.');

  // ---------- 서명 ----------
  const SALT = [100, 48, 116, 82, 48, 103, 117, 101, 45, 115, 49, 103].map(c => String.fromCharCode(c)).join('');
  const sign = (k, v) => hash(SALT + k + '\u0001' + v + '\u0002' + v.length);
  const sigs = () => { try { const g = JSON.parse(get(SIG)); return g && typeof g === 'object' ? g : {}; } catch (e) { return {}; } };
  // 쓰기 순서: 사본 → 서명 → 값. 중간에 앱이 꺼져도 다음에 켤 때 맞는 쪽으로 돌아가요
  function put(k, v) {
    const s = ls(); if (!s) throw new Error(TS('저장소를 쓸 수 없어요')); v = String(v);
    if (L.lost) throw new Error(TS('다른 창에서 게임을 열어서 이 창은 저장하지 않아요'));
    if (SIGNED.includes(k)) { const g = sigs(); g[k] = sign(k, v); s.setItem(OK + k, v); s.setItem(SIG, JSON.stringify(g)); }
    s.setItem(k, v);
  }
  function drop(k) {
    const s = ls(); if (!s || L.frozen) return; s.removeItem(k);
    if (SIGNED.includes(k)) { const g = sigs(); delete g[k]; s.removeItem(OK + k); s.setItem(SIG, JSON.stringify(g)); }
  }
  // 켤 때 한 번 (게임 코드가 값을 읽기 전에). 돌려주는 목록: { key, fix: 'restored' | 'removed' | 'kept' }
  function verify() {
    const res = []; if (!ls()) return res;
    const g = sigs(), hadSig = get(SIG) != null;
    let signedEra = false; try { signedEra = !!JSON.parse(get(META) || '{}').sg; } catch (e) { signedEra = true; }
    if (!hadSig && !signedEra) { try { for (const k of SIGNED) { const v = get(k); if (v != null) put(k, v); } } catch (e) {} return res; }   // 이번 버전을 처음 켬: 있는 값에 서명만
    for (const k of SIGNED) {
      const v = get(k); if (v == null) continue;
      if (g[k] && g[k] === sign(k, v)) continue;
      const okv = get(OK + k);
      try {
        if (g[k] && okv != null && sign(k, okv) === g[k]) { ls().setItem(k, okv); res.push({ key: k, fix: 'restored' }); }
        else if (k !== META) { ls().setItem(ASIDE, v); drop(k); res.push({ key: k, fix: 'removed' }); }   // 판은 빼 두고 (지우지 않음)
        else { put(k, v); res.push({ key: k, fix: 'kept' }); }                                             // 영구 기록은 지우지 않고 값 검사(GUARD)에 맡김
      } catch (e) {}
    }
    return res;
  }
  // 기록 모두 지우기: 백업 키·서명·사본까지 (오류 기록은 남김)
  function wipe() { try { const s = ls(), ks = []; for (let i = 0; i < s.length; i++) { const k = s.key(i); if (k && (k.startsWith(PRE) || k.startsWith('dotrogue-')) && k !== LOG) ks.push(k); } ks.forEach(k => s.removeItem(k)); } catch (e) {} freeze(); }   // 지운 뒤에는 이 창이 더 못 써요(다시 켜기 전, 경쟁전 연결 등이 메모리의 옛 기록을 다시 쓰지 않게)

  // 값 → 글자 코드 ('표시1.' 압축 / '표시0.' 압축 못 하는 브라우저). 안에 확인값(h)이 있어서 잘리거나 바뀌면 못 풀어요
  async function encode(mark, obj) {
    const b = JSON.stringify(obj), raw = new TextEncoder().encode(JSON.stringify({ h: hash(b), b }));
    if (typeof CompressionStream === 'function') { try { return mark + '1.' + b64(await pipe(raw, new CompressionStream('deflate-raw'))); } catch (e) {} }
    return mark + '0.' + b64(raw);
  }
  async function decode(mark, code) {
    const c = String(code || '').replace(/\s+/g, ''), m = new RegExp('^' + mark + '([01])\\.([A-Za-z0-9_-]+)$').exec(c);
    if (!m) throw new Error(c ? TL`${mark}로 시작하는 코드를 통째로 붙여 넣어 주세요.` : TS('코드를 붙여 넣어 주세요.'));
    let u; try { u = unb64(m[2]); } catch (e) { throw new Error(BAD); }
    if (m[1] === '1') {
      if (typeof DecompressionStream !== 'function') throw new Error(TS('이 브라우저는 이 코드를 풀 수 없어요. 최신 크롬이나 사파리에서 불러와 주세요.'));
      try { u = await pipe(u, new DecompressionStream('deflate-raw')); } catch (e) { throw new Error(BAD); }
    }
    let o; try { o = JSON.parse(new TextDecoder().decode(u)); } catch (e) { throw new Error(BAD); }
    if (!o || typeof o.b !== 'string' || hash(o.b) !== o.h) throw new Error(BAD);
    return JSON.parse(o.b);
  }
  // 지금 저장된 것 → 백업 코드
  async function exportCode(ver) {
    const d = {}; for (const k of keys()) d[k] = get(k);
    return encode(MARK, { v: 1, ver: ver || '', at: Date.now(), d });
  }
  // 백업 코드 → { v, ver, at, d } (틀리면 한국어 설명이 담긴 오류)
  async function readCode(code) {
    const c = String(code || '').replace(/\s+/g, '');
    if (!/^DOTROGUE[01]\./.test(c)) throw new Error(c ? TS('도트로그 백업 코드가 아니에요. DOTROGUE로 시작하는 코드를 통째로 붙여 넣어 주세요.') : TS('백업 코드를 붙여 넣어 주세요.'));
    const p = await decode(MARK, c);
    if (!p || p.v !== 1 || !p.d || typeof p.d !== 'object') throw new Error(TS('알 수 없는 백업 형식이에요.'));
    for (const k of Object.keys(p.d)) if (!k.startsWith(PRE) || typeof p.d[k] !== 'string') throw new Error(TS('알 수 없는 백업 형식이에요.'));
    return p;
  }
  // 백업으로 덮어쓰기. 지금 것은 'dotrogue-undo'에 한 번 남겨 둬서 되돌릴 수 있어요
  function applyBackup(p) {
    const s = ls(), cur = {}; if (!s) throw new Error(TS('이 화면에서는 저장소를 쓸 수 없어요.')); for (const k of keys()) cur[k] = get(k);
    try { s.setItem(UNDO, JSON.stringify({ at: Date.now(), d: cur })); } catch (e) {}
    const write = d => { for (const k of keys()) drop(k); for (const k of Object.keys(d)) if (!NO_BACKUP.has(k)) put(k, d[k]); };
    try { write(p.d); } catch (e) { try { write(cur); } catch (e2) {} throw new Error(TS('저장 공간이 부족해서 불러오지 못했어요. 원래 기록은 그대로예요.')); }
  }
  const undoInfo = () => { try { const u = JSON.parse(get(UNDO)); return u && u.d ? u : null; } catch (e) { return null; } };
  // ---------- 클라우드 저장 (구글 로그인 계정, src/auth.js) ----------
  // 백업과 달리 진행 중인 판·저장 칸·경쟁전 판까지 올려요(로그아웃하면 이 기기에서 지우니까). 'DOTCLOUD1.…' 코드.
  // 서명하는 값은 서명이 맞는 것(아니면 게임이 마지막으로 쓴 사본)만 올려요 — 게임 밖에서 고친 값이 클라우드를 거쳐 서명을 새로 받는 걸 막아요
  const AUTH = 'dotrogue-auth', CLOUD_EXTRA = [RUN, PREV, TAIL, 'dotrogue-slot', 'dotrogue-rankrun', ...SLOT_KEYS];
  const cloudOk = k => typeof k === 'string' && (k.startsWith(PRE) || CLOUD_EXTRA.includes(k));
  async function exportCloud(ver) {
    const d = {}, g = sigs(), s = ls(); if (!s) throw new Error(TS('저장소를 쓸 수 없어요'));
    const ks = []; for (let i = 0; i < s.length; i++) { const k = s.key(i); if (cloudOk(k)) ks.push(k); }
    for (const k of ks.sort()) {
      let v = get(k); if (v == null) continue;
      if (SIGNED.includes(k) && !(g[k] && g[k] === sign(k, v))) { const okv = get(OK + k); if (okv != null && g[k] === sign(k, okv)) v = okv; else continue; }
      d[k] = v;
    }
    return encode('DOTCLOUD', { v: 1, ver: ver || '', at: Date.now(), d });
  }
  async function readCloud(code) {
    const p = await decode('DOTCLOUD', code);
    if (!p || p.v !== 1 || !p.d || typeof p.d !== 'object') throw new Error(TS('알 수 없는 저장 형식이에요.'));
    for (const k of Object.keys(p.d)) if (!cloudOk(k) || typeof p.d[k] !== 'string') throw new Error(TS('알 수 없는 저장 형식이에요.'));
    return p;
  }
  // 이 기기의 게임 기록을 지우고 클라우드 것으로 (로그인 상태는 남겨요). 다 쓴 뒤 화면은 다시 켜요(location.reload)
  function applyCloud(p) {
    const s = ls(); if (!s) throw new Error(TS('이 화면에서는 저장소를 쓸 수 없어요.'));
    const ks = []; for (let i = 0; i < s.length; i++) { const k = s.key(i); if (k && (k.startsWith(PRE) || k.startsWith('dotrogue-')) && k !== LOG && k !== AUTH && k !== OWNER) ks.push(k); }
    ks.forEach(k => s.removeItem(k));
    for (const k of Object.keys(p.d)) put(k, p.d[k]);
  }
  function undo() { const u = undoInfo(); if (!u) return false; applyBackup({ d: u.d }); try { ls().removeItem(UNDO); } catch (e) {} return true; }

  // 판 행동 기록 코드 (버그 재현·나중에 멀티 검증). 지금 하고 있는 판(S.live, 화면이 알려 줌)이 있으면 그것, 없으면 저장된 판
  async function replayCode() {
    let r = null; try { r = S.live && S.live(); } catch (e) {}
    if (!r) { try { const o = JSON.parse(get(RUN) || 'null'); if (o && o.rec && o.recStart) r = { start: o.recStart, rec: o.rec, wave: o.wave, state: get(RUN) }; } catch (e) {} }
    if (!r || !r.rec) return null;
    return encode('DOTREPLAY', { v: 1, ver: S.ver, at: Date.now(), ...r });
  }
  const readReplay = code => decode('DOTREPLAY', code);

  // ---------- 오류 기록 · 오류 창 ----------
  const S = { ready: false, contAt: 0, shown: 0, count: 0, ver: '' };
  const log = () => { try { return JSON.parse(get(LOG)) || []; } catch (e) { return []; } };
  function record(msg, stack, kind) {
    const scr = typeof document !== 'undefined' && document.querySelector && document.querySelector('.screen.on');
    const e = { t: new Date().toISOString(), ver: S.ver, kind: kind || 'error', msg: String(msg).slice(0, 300), stack: String(stack || '').split('\n').slice(0, 6).join('\n').slice(0, 900), at: scr ? scr.id : '', ready: S.ready };
    const L = log(); L.push(e); while (L.length > 8) L.shift();
    try { ls().setItem(LOG, JSON.stringify(L)); } catch (e2) {}
    return e;
  }
  const KIND = { error: TS('오류'), bug: TS('값 고침'), tamper: TS('조작 감지') };
  const logText = () => log().map(e => `[${e.t} ${e.ver} ${KIND[e.kind] || TS('오류')} ${e.at}${e.ready ? '' : TS(' 시작 중')}] ${e.msg}${e.stack ? '\n' + e.stack : ''}`).join('\n\n') || TS('기록된 오류가 없어요.');
  // 창 없이 기록만 (값 고침·조작 감지). 같은 글은 한 번만
  const noted = new Set();
  function note(kind, msg) { const k = kind + msg; if (noted.has(k)) return; noted.add(k); record(msg, '', kind); }
  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch (e) {}
    try { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok; } catch (e) { return false; }
  }
  let box = null;
  function showBox(e) {
    if (typeof document === 'undefined' || !document.body) return;
    S.count++;
    if (box) { const n = box.querySelector('.ebN'); if (n) n.textContent = TL`오류 ${S.count}번`; return; }
    // 한 층 전으로 되돌리기는 이어하기 직후 오류가 연달아 두 번 났을 때만 (마음대로 되돌려 다시 하기 막기)
    let loop = 0; if (S.contAt && Date.now() - S.contAt < 30000) { try { const c = JSON.parse(get(CRASH) || '{}'); loop = (c.n || 0) + 1; ls().setItem(CRASH, JSON.stringify({ n: loop, t: Date.now() })); } catch (e2) {} }
    const soon = loop >= 2 && get(PREV);
    box = document.createElement('div'); box.id = 'errBox'; box.className = 'nt';
    box.innerHTML = TL`<div class="eb"><h3>앗, 문제가 생겼어요</h3>
      <p>${S.ready ? TS('화면이 멈췄거나 이상하면 다시 시작해 주세요. 진행 중인 판은 마지막으로 한 행동까지 저장돼 있어서, 이어하기로 그 자리부터 계속할 수 있어요.') : TS('게임이 켜지다 멈췄어요. 다시 시작해도 안 되면 아래에서 백업 코드를 꼭 복사해 두세요.')}</p>
      <div class="ebB">
        <button class="pb go" data-a="reload">다시 시작${S.ready ? TS(' (마지막 행동부터)') : ''}</button>
        ${soon ? TS('<button class="pb" data-a="prev">한 층 전 저장으로 되돌리기</button>') : ''}
        ${!S.ready && get(RUN) ? TS('<button class="pb" data-a="aside">진행 중인 판을 빼 두고 시작</button>') : ''}
        ${S.ready ? TS('<button class="pb dk" data-a="close">그냥 계속하기</button>') : ''}
      </div>
      <div class="ebB two"><button class="pb dk" data-a="code">백업 코드 복사</button><button class="pb dk" data-a="log">오류 내용 복사</button></div>
      <p class="ebS"><span class="ebN">오류 ${S.count}번</span> · ${String(e.msg).replace(/[&<>"']/g, '').slice(0, 90)}</p></div>`;
    box.onclick = async ev => {
      const b = ev.target.closest('button'); if (!b) return;
      const a = b.dataset.a, say = t => { const o = b.textContent; b.textContent = t; setTimeout(() => { b.textContent = o; }, 1600); };
      if (a === 'reload') location.reload();
      else if (a === 'close') { box.remove(); box = null; S.count = 0; }
      else if (a === 'prev') { try { put(RUN, get(PREV)); drop(PREV); drop(TAIL); ls().removeItem(CRASH); } catch (e2) {} note('bug', TS('오류가 반복돼서 한 층 전 저장으로 되돌림')); location.reload(); }
      else if (a === 'aside') { try { ls().setItem(ASIDE, get(RUN)); drop(RUN); drop(TAIL); } catch (e2) {} location.reload(); }
      else if (a === 'code') say((await copyText(await exportCode(S.ver))) ? TS('복사했어요') : TS('복사 못 했어요'));
      else if (a === 'log') { let rc = null; try { rc = await replayCode(); } catch (e2) {} say((await copyText(logText() + (rc ? TS('\n\n[판 기록]\n') + rc : ''))) ? TS('복사했어요') : TS('복사 못 했어요')); }
    };
    document.body.appendChild(box);
  }
  function onError(msg, stack, file) {
    msg = String(msg || '');
    if (/ResizeObserver loop/.test(msg)) return;                      // 브라우저가 내는 무해한 알림
    if (msg === 'Script error.' && !stack) return;                      // 다른 곳(확장 프로그램 등) 오류
    if (file && typeof location !== 'undefined' && !String(file).startsWith(location.href.split('#')[0].split('?')[0])) return;
    const e = record(msg, stack);
    if (Date.now() - S.shown > 400) { S.shown = Date.now(); showBox(e); }
  }
  // ---------- 창 하나만 ----------
  // 켤 때 이 창 번호를 적고, 다른 창이 번호를 바꾸면(나중에 열림) 이 창은 저장을 멈추고 안내를 띄워요
  const L = { id: Math.random().toString(36).slice(2) + Date.now().toString(36), lost: false, onLost: null, frozen: false };
  // 얼리기: 기록을 지우거나 계정 기록으로 바꾼 뒤 화면을 다시 켜기 직전에. 이 창은 더 저장하지 않아요(늦게 온 서버 응답·타이머가 메모리의 옛 기록을 덮어쓰지 않게)
  function freeze() { L.frozen = true; L.lost = true; }
  // 저장을 바꾼 뒤 화면 다시 켜기: 얼린 뒤 조금 기다렸다가. 바로 다시 켜면 브라우저가 방금 쓴 값을 새 화면에 아직 안 넘겨서
  // 옛 기록(로그인 전·지우기 전)이 보일 때가 있었어요(브라우저 저장소 반영 시간)
  // 그래서 다시 켜기 직전에 지금 기록을 탭 저장소(sessionStorage: 다시 켜도 이 탭에 남아요)에도 한 벌 넘겨 두고, 켤 때 localStorage 가 다르면 그걸로 맞춰요
  const HAND = 'dotrogue-handoff';
  const gameKey = k => !!k && (k.startsWith(PRE) || k.startsWith('dotrogue-')) && k !== LOG && k !== OWNER && k !== SIG && !k.startsWith(OK);
  function reloadSoon(ms = 600) {
    try { const s = ls(), d = {}; for (let i = 0; i < s.length; i++) { const k = s.key(i); if (gameKey(k)) d[k] = s.getItem(k); } sessionStorage.setItem(HAND, JSON.stringify({ at: Date.now(), d })); } catch (e) {}   // 너무 크면 못 넘겨요(그냥 다시 켜요)
    freeze(); setTimeout(() => { try { location.reload(); } catch (e) {} }, ms);
  }
  function takeHandoff() {
    let o = null; try { o = JSON.parse(sessionStorage.getItem(HAND) || 'null'); sessionStorage.removeItem(HAND); } catch (e) { return; }
    const s = ls(); if (!o || !o.d || typeof o.d !== 'object' || !s || !(Date.now() - o.at < 120e3)) return;
    const cur = []; for (let i = 0; i < s.length; i++) { const k = s.key(i); if (gameKey(k)) cur.push(k); }
    const want = Object.keys(o.d).filter(gameKey);
    if (cur.length === want.length && want.every(k => s.getItem(k) === o.d[k])) return;   // 잘 넘어왔어요
    try { cur.forEach(k => s.removeItem(k)); for (const k of want) if (typeof o.d[k] === 'string') put(k, o.d[k]); } catch (e) {}
    record(TS('다시 켤 때 저장이 덜 넘어와서 직전 기록으로 맞췄어요'), '', 'bug');
  }
  function claim() { try { ls().setItem(OWNER, L.id); } catch (e) {} L.lost = false; }
  function lostBox() {
    if (typeof document === 'undefined' || !document.body || document.getElementById('lockBox')) return;
    const b = document.createElement('div'); b.id = 'errBox'; b.className = 'nt lock'; b.setAttribute('id', 'lockBox');
    b.innerHTML = TL`<div class="eb"><h3>다른 창에서 게임을 열었어요</h3><p>같은 기록을 두 곳에서 하면 서로 덮어써서, 먼저 연 이 창은 멈췄어요. 여기서 계속하려면 아래 버튼을 눌러 주세요 (다른 창은 멈춰요).</p>
      <div class="ebB"><button class="pb go" data-a="here">여기서 계속하기</button></div></div>`;
    b.onclick = ev => { if (ev.target.closest('[data-a="here"]')) { claim(); location.reload(); } };
    document.body.appendChild(b);
  }
  if (typeof window !== 'undefined' && window.addEventListener) {
    claim();
    window.addEventListener('storage', ev => {
      if (ev.key !== OWNER || ev.newValue === L.id || !ev.newValue) return;
      L.lost = true; if (L.onLost) try { L.onLost(); } catch (e) {} lostBox();
    });
  }
  // 층을 하나 끝까지 하면 '연달아 멈춤' 세기를 지워요
  const floorOk = () => { try { if (get(CRASH)) ls().removeItem(CRASH); } catch (e) {} };

  takeHandoff();   // 서명 검사보다 먼저 (넘겨받은 값은 put 으로 서명까지 다시)
  S.tamper = verify();
  for (const t of S.tamper) record(TL`${t.key}: 게임 밖에서 바뀐 값 (${{ restored: TS('마지막 저장으로 되돌림'), removed: TS('판을 빼 둠'), kept: TS('그대로 두고 값 검사') }[t.fix]})`, '', 'tamper');
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('error', ev => { if (ev.error || ev.message) onError(ev.message || ev.error, ev.error && ev.error.stack, ev.filename); });
    window.addEventListener('unhandledrejection', ev => { const r = ev.reason; if (r && /AbortError|NotAllowedError/.test(r.name || '')) return; onError(r && r.message ? r.message : r, r && r.stack); });
  }
  // 관리자 모드(임시, 로그인 화면 맨 아래): 모두 해금된 시험용. 경쟁전 서버·클라우드 저장은 안 써요
  const isAdmin = () => { try { const o = JSON.parse(get(AUTH) || 'null'); return !!o && o.kind === 'admin'; } catch (e) { return false; } };
  return { encode, decode, replayCode, readReplay, exportCode, readCode, applyBackup, undoInfo, undo, exportCloud, readCloud, applyCloud, AUTH_KEY: AUTH, isAdmin, freeze, reloadSoon, copyText, logText, log, hash, S, put, drop, wipe, verify, note, sign, testMode, SIGNED, floorOk,
    get lost() { return L.lost; }, set onLost(f) { L.onLost = f; },
    set ready(v) { S.ready = !!v; }, get ready() { return S.ready; }, setVer: v => { S.ver = v; }, setLive: f => { S.live = f; }, markContinue: () => { S.contAt = Date.now(); }, keys: { PREV, ASIDE, UNDO, LOG, TAIL, RUN, META } };
})();
if (typeof module !== 'undefined') module.exports = DotSafe;
