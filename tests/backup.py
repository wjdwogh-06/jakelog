# 브라우저 테스트: 세이브 백업 내보내기·불러오기, 기록 조작 감지, 오류 창, 뒤로 가기, 세로 고정 안내, 정보 창, 테스트 밖에서 __dot 숨김
# 먼저 python3 build.py. 사용법: python3 tests/backup.py → "no errors"
import os, pathlib, json, asyncio
from playwright.async_api import async_playwright
_ROOT = pathlib.Path(__file__).resolve().parent.parent
GAME = (_ROOT / 'index.html').as_uri()          # 일부러 ?test 없이 (실제 플레이와 같게)
OUT = str(_ROOT / 'tests' / 'out') + '/'
GUEST = "if(!localStorage.getItem('dotrogue-auth')) localStorage.setItem('dotrogue-auth', '{\"kind\":\"guest\"}')"   # 처음 로그인 화면은 게스트로 넘겨요 (로그인은 tests/login.py)
os.makedirs(OUT, exist_ok=True)
CHROME = dict(executable_path=os.environ['CHROME']) if os.environ.get('CHROME') else ({'executable_path': '/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {})
errs = []
def check(ok, msg):
    if not ok: errs.append(msg)
async def settle(pg, ms=500): await pg.wait_for_timeout(ms)
async def open_backup(pg):
    await pg.click('#bSet'); await settle(pg, 200); await pg.click('#sBackup'); await settle(pg, 200)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**CHROME, args=['--no-sandbox'])
        # 1) 내보내기
        A = await b.new_context(viewport={'width': 390, 'height': 844})
        await A.add_init_script(GUEST)
        await A.add_init_script("if(!localStorage.getItem('dotrogue_v1')) localStorage.setItem('dotrogue_v1', JSON.stringify({unlocked:[1,2,3,12],tickets:{t1:7,t5:0,t10:0},gift:true,rosterV:2,caught:['12-0'],artGot:Array.from({length:120},(_, i)=>i),best:33}))")
        pa = await A.new_page(); pe = []
        pa.on('pageerror', lambda e: pe.append(str(e)))
        await pa.goto(GAME); await settle(pa, 700)
        check(await pa.evaluate("typeof window.__dot") == 'undefined', '테스트가 아닌데 __dot 이 열려 있음')
        await open_backup(pa); await pa.click('#bkMake'); await settle(pa, 400)
        code = await pa.evaluate("document.getElementById('bkCode').value")
        check(code.startswith('DOTROGUE'), '백업 코드가 안 만들어짐: ' + code[:20])
        await pa.screenshot(path=OUT + 'bk_export.png')
        # 2) 다른 기기(새 브라우저)에서 불러오기
        B = await b.new_context(viewport={'width': 390, 'height': 844})
        await B.add_init_script(GUEST)
        pb = await B.new_page(); pb.on('pageerror', lambda e: pe.append(str(e)))
        await pb.goto(GAME); await settle(pb, 700)
        await open_backup(pb); await pb.click('#bkLoadOpen'); await pb.fill('#bkPaste', 'DOTROGUE1.abc')
        await pb.click('#bkCheck'); await settle(pb, 300)
        check('잘렸' in await pb.evaluate("document.getElementById('bkInfo').textContent"), '망가진 코드 안내가 없음')
        await pb.fill('#bkPaste', code); await pb.click('#bkCheck'); await settle(pb, 300)
        summ = await pb.evaluate("document.getElementById('bkInfo').textContent")
        check('스타터 4명' in summ and '33층' in summ, '백업 요약이 이상함: ' + summ[:120])
        await pb.screenshot(path=OUT + 'bk_import.png')
        await pb.click('#bkApply'); await settle(pb, 150); check('한 번 더' in await pb.evaluate("document.getElementById('bkApply').textContent"), '덮어쓰기는 두 번 눌러야 함')
        await pb.click('#bkApply'); await settle(pb, 2000)   # 덮어쓴 뒤 잠깐 있다가 다시 켜요(DotSafe.reloadSoon)
        meta = json.loads(await pb.evaluate("localStorage.getItem('dotrogue_v1')"))
        check(meta.get('best') == 33 and 12 in meta.get('unlocked', []), '불러온 기록이 다름 ' + json.dumps(meta)[:120])
        # 3) 개발자 도구로 뽑기권 고치기 → 켤 때 되돌림
        before = meta['tickets']['t10']
        await pb.evaluate("const m=JSON.parse(localStorage.getItem('dotrogue_v1')); m.tickets.t10=999; localStorage.setItem('dotrogue_v1', JSON.stringify(m))")
        await pb.reload(); await settle(pb, 1300)
        meta = json.loads(await pb.evaluate("localStorage.getItem('dotrogue_v1')"))
        check(meta['tickets']['t10'] == before, f"조작한 뽑기권이 남음 {meta['tickets']['t10']}")
        check('되돌렸어요' in await pb.evaluate("document.getElementById('toast').textContent"), '조작 감지 안내가 안 뜸')
        log = await pb.evaluate("localStorage.getItem('dotrogue-errlog')") or ''
        check('tamper' in log, '조작 감지가 기록에 없음')
        # 4) 오류 창
        await pb.evaluate("setTimeout(() => { throw new Error('테스트 오류') }, 0)"); await settle(pb, 400)
        box = await pb.evaluate("document.getElementById('errBox') && document.getElementById('errBox').textContent")
        check(bool(box) and '문제가 생겼어요' in box and '다시 시작' in box, '오류 창이 안 뜸')
        await pb.screenshot(path=OUT + 'bk_errbox.png')
        await pb.click('#errBox [data-a=close]'); await settle(pb, 200)
        check(await pb.evaluate("!document.getElementById('errBox')"), '계속하기로 오류 창이 안 닫힘')
        check('테스트 오류' in (await pb.evaluate("localStorage.getItem('dotrogue-errlog')") or ''), '오류가 기록되지 않음')
        await pb.evaluate("new ResizeObserver(()=>{}); window.dispatchEvent(new ErrorEvent('error', {message:'ResizeObserver loop completed with undelivered notifications.'}))"); await settle(pb, 200)
        check(await pb.evaluate("!document.getElementById('errBox')"), '무해한 브라우저 알림에도 오류 창이 뜸')
        # 5) 정보 창
        await pb.click('#bSet'); await settle(pb, 200); await pb.click('#sAbout'); await settle(pb, 200)
        txt = await pb.evaluate("document.getElementById('sheet').textContent")
        check('v0.' in txt and '버그 신고' in txt and '개인정보' in txt, '정보 창 내용')
        await pb.click('#abLic'); await settle(pb, 100)
        check('Galmuri' in await pb.evaluate("document.getElementById('sheet').textContent"), '글꼴 라이선스 표기 없음')
        await pb.screenshot(path=OUT + 'bk_about.png')
        # 6) 뒤로 가기: 창 닫기 → 타이틀에서는 '한 번 더' 안내 (게임 밖으로 안 나감)
        await pb.evaluate("history.back()"); await settle(pb, 300)
        check('전투 속도' in await pb.evaluate("document.getElementById('sheet').textContent"), '정보 창에서 뒤로 가기 → 설정 창으로')
        await pb.evaluate("history.back()"); await settle(pb, 300)
        check(await pb.evaluate("!document.getElementById('ov').classList.contains('on')"), '뒤로 가기로 창이 안 닫힘')
        await pb.click('#bNew'); await settle(pb, 300)
        await pb.evaluate("history.back()"); await settle(pb, 300)
        check(await pb.evaluate("document.getElementById('sTitle').classList.contains('on')"), '스타터 화면에서 뒤로 가기 → 타이틀')
        await pb.evaluate("history.back()"); await settle(pb, 300)
        check('한 번 더' in await pb.evaluate("document.getElementById('toast').textContent") and pb.url.startswith(GAME), '타이틀에서 뒤로 가기 안내')
        # 7) 폰을 가로로: 세로로 돌려 달라는 안내
        C = await b.new_context(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True)
        await C.add_init_script(GUEST)
        pc = await C.new_page(); await pc.goto(GAME); await settle(pc, 500)
        check(await pc.evaluate("getComputedStyle(document.getElementById('rotate')).display") == 'flex', '가로 화면 안내가 안 뜸')
        await pc.screenshot(path=OUT + 'bk_rotate.png')
        await pc.set_viewport_size({'width': 390, 'height': 844}); await settle(pc, 200)
        check(await pc.evaluate("getComputedStyle(document.getElementById('rotate')).display") == 'none', '세로로 돌려도 안내가 남음')
        real = [e for e in pe if '테스트 오류' not in e]
        check(not real, '페이지 오류: ' + '; '.join(real[:3]))
        print('\n'.join(errs) or 'no errors')
        await b.close()
asyncio.run(main())
