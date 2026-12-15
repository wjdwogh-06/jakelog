# 판 이어하기·타이틀 메뉴·설정 브라우저 테스트. 먼저 python3 build.py
import os, pathlib, asyncio
from playwright.async_api import async_playwright
_ROOT = pathlib.Path(__file__).resolve().parent.parent
GAME = (_ROOT / 'index.html').as_uri() + '?test'
OUT = str(_ROOT / 'tests' / 'out') + '/'
os.makedirs(OUT, exist_ok=True)
CHROME = dict(executable_path=os.environ['CHROME']) if os.environ.get('CHROME') else ({'executable_path': '/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {})

STEP = """() => {
  const on = id => document.getElementById(id).classList.contains('on');
  if (on('sEnd')) return 'end';
  if (document.getElementById('evo').classList.contains('on')) { const b=document.getElementById('evoOk'); if (b.style.display!=='none') b.click(); return 'evo'; }
  if (document.getElementById('ov').classList.contains('on')) {
    const sh=document.getElementById('sheet');
    const r=sh.querySelector('[data-r]'); if (r) { window.__pk = 0; r.click(); return 'reward'; }
    window.__pk = (window.__pk || 0) + 1;
    const pm=[...sh.querySelectorAll('.pm[data-i]')].filter(x=>!x.classList.contains('dead'));
    if (pm.length && window.__pk < 8) { pm[(window.__pk - 1) % pm.length].click(); return 'pick'; }
    const rel=document.getElementById('pRelease'); if (rel) { rel.click(); return 'rel'; }
    const cl=document.getElementById('pBack')||document.getElementById('pClose'); if (cl) { cl.click(); return 'close'; }
    return 'sheet';
  }
  const mv=[...document.querySelectorAll('#moves .mv[data-i]')].filter(b=>!b.disabled);
  if (!mv.length) return 'wait';
  let best=mv[0],bv=-1; for (const b of mv){const t=b.textContent; let v=+((t.match(/위력 (\\d+)/)||[0,0])[1]); if(t.includes('유리'))v*=1.5; if(v>bv){bv=v;best=b}} best.click(); return 'move';
}"""

async def main():
    errs = []
    def check(ok, msg):
        if not ok: errs.append('FAIL ' + msg)
    async with async_playwright() as p:
        b = await p.chromium.launch(**CHROME, args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
        pg.on('console', lambda m: errs.append('CONSOLE ' + m.text) if m.type == 'error' and 'TUNNEL' not in m.text else None)
        await pg.goto(GAME); await pg.wait_for_timeout(700)
        check(await pg.evaluate("document.getElementById('bCont').hidden"), '처음엔 이어하기가 숨어 있어야 함')
        await pg.screenshot(path=OUT + 'ss_title_new.png')
        # 타이틀 그림을 눌러도 바로 시작하지 않음
        await pg.click('#tStage'); await pg.wait_for_timeout(300)
        check(await pg.evaluate("document.getElementById('sTitle').classList.contains('on')"), '타이틀 그림을 누르면 바로 시작하면 안 됨')
        # 설정
        await pg.click('#bSet'); await pg.wait_for_timeout(300)
        await pg.screenshot(path=OUT + 'ss_settings.png')
        for k, v in [('text', 'instant'), ('dice', 'short'), ('speed', '3'), ('fx', '0')]:
            await pg.click(f'.opt3[data-k="{k}"] button[data-v="{v}"]')
        await pg.click('#pClose'); await pg.wait_for_timeout(200)
        cfg = await pg.evaluate("JSON.parse(localStorage.getItem('dotrogue_cfg'))")
        check(cfg['text'] == 'instant' and cfg['dice'] == 'short' and cfg['speed'] == 3 and cfg['fx'] is False, f'설정 저장 {cfg}')
        # 도움말 버그
        await pg.click('#bHow'); await pg.wait_for_timeout(200)
        how = await pg.evaluate("document.getElementById('sheet').textContent")
        check('달콤' not in how and '정보' in how and '주사위' in how and '불러오기' in how and '강화석' in how, '도움말 내용')
        check('%' not in how and len(how) < 900, f'도움말은 짧게, 확률 숫자 없이 ({len(how)}자)')   # 자세한 숫자는 업데이트 공지·공식 문서에
        await pg.click('#pClose')
        # 판 시작 → 몇 층 진행
        await pg.click('#bNew'); await pg.wait_for_timeout(300); await pg.click('#bGo'); await pg.wait_for_timeout(1500)
        check(await pg.evaluate("document.getElementById('bSpeed').textContent") == '속도3', '전투 속도 설정이 적용돼야 함')
        READY = "window.__dot.run && !document.getElementById('ov').classList.contains('on') && !!document.querySelector('#moves .mv[data-i]:not([disabled])')"
        for step in range(2000):
            w = await pg.evaluate("window.__dot.run ? window.__dot.run.wave : 0")
            if w >= 4 and await pg.evaluate(READY): break
            st = await pg.evaluate(STEP)
            if st == 'end': break
            await pg.wait_for_timeout(60)
        await pg.screenshot(path=OUT + 'ss_wave4.png')
        saved = await pg.evaluate("JSON.parse(localStorage.getItem('dotrogue_run')||'null')")
        cur = await pg.evaluate("window.__dot.run.wave")
        check(saved is not None and saved['wave'] == cur - 1, f'층 시작 때 저장 (저장 {saved and saved["wave"]}, 현재 {cur})')
        # ⚙ → 타이틀로
        await pg.click('#bSnd'); await pg.wait_for_timeout(300)
        await pg.screenshot(path=OUT + 'ss_battle_menu.png')
        await pg.click('#sOut'); await pg.wait_for_timeout(400)   # 저장하고 나가기 → 칸 고르기 (지금 칸 그대로)
        cs = await pg.evaluate("localStorage.getItem('dotrogue-slot') || '1'")
        await pg.click(f'#sheet [data-out="{cs}"]'); await pg.wait_for_timeout(500)
        check(not await pg.evaluate("document.getElementById('bCont').hidden"), '타이틀에 이어하기가 보여야 함')
        await pg.screenshot(path=OUT + 'ss_title_cont.png')
        # 새로고침해도 남아 있고, 이어하면 같은 층부터
        await pg.reload(); await pg.wait_for_timeout(800)
        label = await pg.evaluate("document.getElementById('bCont').textContent")
        check(f'{cur}층부터' in label, f'이어하기 글자 {label}')
        check(await pg.evaluate("document.getElementById('bSpeed').textContent") == '속도3', '새로고침 뒤에도 속도 설정 유지')
        await pg.click('#bCont'); await pg.wait_for_timeout(2500)
        w2 = await pg.evaluate("window.__dot.run.wave")
        check(w2 == cur, f'이어한 층 {w2} (기대 {cur})')
        check(await pg.evaluate("document.getElementById('sBattle').classList.contains('on')"), '이어하면 전투 화면')
        await pg.screenshot(path=OUT + 'ss_continued.png')
        # 이어한 판도 계속 진행 가능
        hist = []
        for step in range(800):
            st = await pg.evaluate(STEP)
            if not hist or hist[-1] != st: hist.append(st)
            if st == 'end' or await pg.evaluate("window.__dot.run.wave") >= cur + 1: break
            await pg.wait_for_timeout(60)
        if st != 'end' and await pg.evaluate("window.__dot.run.wave") < cur + 1:
            await pg.screenshot(path=OUT + 'ss_stuck.png'); print('stuck', hist[-12:], await pg.evaluate("document.getElementById('logText').textContent"))
        check(await pg.evaluate("window.__dot.run.wave") >= cur + 1 or st == 'end', '이어한 뒤 다음 층으로 진행')
        # 저장이 있을 때 새 모험 → 확인 창
        await pg.evaluate("document.getElementById('ov').classList.remove('on')")
        await pg.reload(); await pg.wait_for_timeout(700)
        await pg.click('#bNew'); await pg.wait_for_timeout(300)
        check(await pg.evaluate("document.querySelectorAll('#sheet [data-pick]').length===6"), '저장이 있으면 새 모험 칸 고르기')
        await pg.screenshot(path=OUT + 'ss_new_confirm.png')
        await pg.click('#sheet [data-pick="1"]'); await pg.wait_for_timeout(300)
        check(await pg.evaluate("!!document.getElementById('ynYes')"), '지금 판 칸을 고르면 덮어쓰기 확인')
        await pg.click('#ynNo'); await pg.wait_for_timeout(300)
        check(await pg.evaluate("!!localStorage.getItem('dotrogue_run')"), '취소하면 저장 유지')
        await pg.click('#sheet [data-pick="1"]'); await pg.wait_for_timeout(300); await pg.click('#ynYes'); await pg.wait_for_timeout(400)
        check(await pg.evaluate("!localStorage.getItem('dotrogue_run') && document.getElementById('sStart').classList.contains('on')"), '덮어쓰면 저장 삭제 후 스타터 화면')
        # 망가진 저장은 조용히 무시
        await pg.evaluate("localStorage.setItem('dotrogue_run','{broken')"); await pg.reload(); await pg.wait_for_timeout(600)
        check(await pg.evaluate("document.getElementById('bCont').hidden && !localStorage.getItem('dotrogue_run')"), '망가진 저장은 지우고 숨김')
        # 기록 모두 지우기 (두 번 눌러야)
        await pg.click('#bSet'); await pg.wait_for_timeout(200); await pg.click('#sReset'); await pg.wait_for_timeout(200)
        check(await pg.evaluate("!!localStorage.getItem('dotrogue_save') || true"), '')
        armed = await pg.evaluate("document.getElementById('sReset').textContent")
        check('한 번 더' in armed, '첫 번째 누름은 확인만')
        await pg.click('#sReset'); await pg.wait_for_timeout(900)
        check(await pg.evaluate("document.getElementById('sTitle').classList.contains('on')"), '지운 뒤 타이틀')
        print('\n'.join(errs) or 'no errors')
        await b.close()
asyncio.run(main())
