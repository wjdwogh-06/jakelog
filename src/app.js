// ===== 앱처럼 쓰기: 플레이스토어(웹앱 포장)·홈 화면 설치용 기본 동작 =====
// - 홈 화면 설치·오프라인: http(s)로 열렸을 때만 manifest.webmanifest·sw.js 를 붙여요 (파일로 열면 그냥 한 파일 게임)
// - 세로 고정: 설치된 앱에서는 화면 방향을 세로로 잠그고, 브라우저에서 폰을 가로로 돌리면 '세로로 돌려 주세요' (CSS #rotate)
// - 안드로이드 뒤로 가기: 열린 창 닫기 → 이전 화면 → 전투 중엔 설정(일시 정지) → 타이틀에서 두 번 누르면 닫기
// - 길게 눌러 그림 저장·확대·두 번 눌러 확대 막기 (글 입력 칸은 길게 눌러 붙여넣기 되게 둠)
// - 게임 밖에서 바뀐 기록을 켤 때 찾았으면 알려 줌 (DotSafe)
{
  const web = /^https?:$/.test(location.protocol);
  if (web) {
    const head = document.head, add = (tag, attrs) => { const e = document.createElement(tag); Object.assign(e, attrs); head.appendChild(e); };
    add('link', { rel: 'manifest', href: 'manifest.webmanifest' });
    add('link', { rel: 'icon', href: 'icons/icon-192.png', type: 'image/png' });
    add('link', { rel: 'apple-touch-icon', href: 'icons/icon-180.png' });
    if ('serviceWorker' in navigator && !DotSafe.testMode) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
  const standalone = () => (window.matchMedia && matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) || navigator.standalone;
  const lockPortrait = () => { try { if (standalone() && screen.orientation && screen.orientation.lock) screen.orientation.lock('portrait').catch(() => {}); } catch (e) {} };
  lockPortrait(); document.addEventListener('visibilitychange', () => { if (!document.hidden) lockPortrait(); });

  // 길게 누르기 메뉴·끌기·두 손가락 확대 막기 (입력 칸 제외)
  const typing = t => t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT');
  document.addEventListener('contextmenu', e => { if (!typing(e.target)) e.preventDefault(); });
  document.addEventListener('dragstart', e => { if (!typing(e.target)) e.preventDefault(); });
  document.addEventListener('gesturestart', e => e.preventDefault());

  // 뒤로 가기: 처리했으면 true
  const on = id => { const e = $(id); return e && e.classList.contains('on'); };
  const click = id => { const e = $(id); if (e && !e.disabled && e.offsetParent !== null) { e.click(); return true; } return false; };
  function handleBack() {
    if ($('errBox')) return true;                                     // 오류 창은 버튼으로만
    if (on('evo')) return true;                                       // 진화 연출 중
    if (on('dLay')) { $('dLay').click(); return true; }               // 주사위 연출 넘기기
    if (on('ov')) {                                                   // 열린 창
      if (sheetLocked) return true;
      return click('pBack') || click('pClose') || (closeSheet(), true);
    }
    if (on('sStart')) return click('bBack1') || (show('sTitle'), true);
    if (on('sGacha')) return click('bBack2') || (show('sTitle'), true);
    if (on('sEnd')) return click('bHome') || true;
    if (on('sBattle')) { if (!busy) click('bSnd'); return true; }     // 전투 중: 설정(타이틀로 나가기 버튼 있음)
    return false;                                                     // 타이틀
  }
  let lastBack = 0;
  const guard = () => { try { history.pushState({ dotrogue: 1 }, ''); } catch (e) {} };
  guard();
  window.addEventListener('popstate', () => {
    if (handleBack()) return guard();
    if (Date.now() - lastBack < 2000) { history.back(); return; }      // 2초 안에 한 번 더: 진짜 닫기(앱이면 앱 종료)
    lastBack = Date.now(); toast('한 번 더 누르면 게임을 닫아요'); guard();
  });

  const tp = DotSafe.S.tamper || [];
  if (tp.length) setTimeout(() => toast(tp.some(t => t.fix === 'restored') ? '게임 밖에서 바뀐 기록을 찾아 마지막 저장으로 되돌렸어요'
    : tp.some(t => t.fix === 'removed') ? '게임 밖에서 바뀐 판 저장을 찾아 쓰지 않았어요' : '게임 밖에서 바뀐 기록을 찾았어요. 이상한 값은 고쳤어요', true), 900);
}
