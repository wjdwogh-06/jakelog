# 로그인·로그아웃·클라우드 저장: 처음 켜면 로그인 화면 · 게스트 · 테스트 로그인(서버 없이 가짜 클라우드) → 로그아웃(저장 후 지움) → 다시 로그인(불러옴)
#   · 게스트 기록을 계정에 연결(둘 다 있으면 고르기) · 서버(AUTH_TEST=1)로 두 기기 같은 계정: 오래된 기기는 덮어쓰지 못하고 '계정 기록 불러오기'
# 사용법: python3 tests/login.py   → "no errors" (서버를 써요: 처음 한 번 cd server && npm install)
import asyncio, json, os, pathlib, subprocess, tempfile, time, urllib.request
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8796
GAME = (ROOT / 'index.html').as_uri() + '?test&login'
OUT = str(ROOT / 'tests' / 'out') + '/'
errs = []
def check(ok, msg):
    if not ok: errs.append(msg)
on = lambda pg, id: pg.evaluate(f"document.getElementById('{id}').classList.contains('on')")

STATE = "[...document.querySelectorAll('.screen.on')].map(s=>s.id).join()+'|ov:'+document.getElementById('ov').className+'|'+(document.getElementById('sheet').textContent||'').slice(0,120)+'|'+(window.__dot?JSON.stringify(__dot.acct.state())+'|best:'+__dot.meta.best:'')+'|hidden:'+document.hidden+'|toast:'+document.getElementById('toast').textContent"
async def until(pg, js, ms=15000):   # 다시 켜지는 중(이동 중)이어도 버텨요
    for i in range(ms // 200):
        try:
            if await pg.evaluate(js): return True
        except Exception: pass
        await pg.wait_for_timeout(200)
    return False
async def state(pg):
    try: return await pg.evaluate(STATE)
    except Exception as e: return 'err ' + str(e)[:80]
async def logout(pg):
    await until(pg, "document.getElementById('sTitle').classList.contains('on') && !document.getElementById('ov').classList.contains('on')")
    await pg.click('#bSet'); ok = await until(pg, "!!document.getElementById('acOut')", 3000)
    check(ok, '설정에 로그아웃이 없음 ' + await state(pg))
    if not ok: return
    await pg.click('#acOut'); await until(pg, "!!document.getElementById('ynYes')", 3000); await pg.click('#ynYes')
    await until(pg, "document.getElementById('sLogin').classList.contains('on')")

async def main():
    pathlib.Path(OUT).mkdir(exist_ok=True)
    dd = tempfile.mkdtemp()
    srv = subprocess.Popen(['node', str(ROOT / 'server' / 'index.js')], env={**os.environ, 'PORT': str(PORT), 'DATA_DIR': dd, 'AUTH_TEST': '1'}, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    try:
        for i in range(50):
            try: urllib.request.urlopen(f'http://127.0.0.1:{PORT}/health', timeout=1); break
            except Exception: time.sleep(0.1)
        async with async_playwright() as p:
            b = await p.chromium.launch(args=['--no-sandbox'])
            # ---- 1) 서버 없이: 로그인 화면 · 게스트 · 테스트 로그인(가짜 클라우드) ----
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}); pg = await ctx.new_page()
            bad = []; pg.on('pageerror', lambda e: bad.append(str(e)))
            await pg.goto(GAME); await pg.wait_for_timeout(800)
            check(await on(pg, 'sLogin'), '처음 켜면 로그인 화면이 아님')
            await pg.screenshot(path=OUT + 'ss_login.png')
            await pg.click('#lgGuest'); await pg.wait_for_timeout(400)
            check(await on(pg, 'sTitle'), '게스트로 시작했는데 타이틀이 아님')
            await pg.reload(); await pg.wait_for_timeout(800)
            check(await on(pg, 'sTitle'), '게스트는 다시 켜도 로그인 화면이 안 나와야 함')
            # 게스트 기록 만들기 → 설정에서 구글 계정 연결(테스트) → 계정이 비어 있으니 올림
            await pg.evaluate("()=>__dot.metaEdit(m=>{ m.best = 5; m.runs = 3; m.stones[12] = 40; })")
            await pg.click('#bSet'); await pg.wait_for_timeout(300)
            check('게스트' in await pg.evaluate("document.querySelector('.acRow').textContent"), '설정 계정 줄에 게스트가 없음')
            await pg.click('#acLink'); await pg.wait_for_timeout(1200)
            check(await pg.evaluate("__dot.acct.logged() && !!localStorage.getItem('dotcloud-test')"), '게스트 → 계정 연결 뒤 가짜 클라우드에 안 올라감')
            # 로그아웃: 저장하고 이 기기에서 지움 → 로그인 화면
            await logout(pg)
            check(await on(pg, 'sLogin'), '로그아웃 뒤 로그인 화면이 아님')
            check(await pg.evaluate("!localStorage.getItem('dotrogue_v1') || JSON.parse(localStorage.getItem('dotrogue_v1')).best !== 5"), '로그아웃했는데 이 기기 기록이 남음')
            # 다시 로그인 → 계정 기록을 불러와요
            await pg.click('#lgGoogle')
            for i in range(75):
                await pg.wait_for_timeout(200)
                try:
                    if await on(pg, 'sTitle'): break
                except Exception: pass
            await pg.wait_for_timeout(500)
            check(await pg.evaluate("__dot.meta.best") == 5 and await pg.evaluate("__dot.meta.stones[12]") == 40, '다시 로그인했는데 기록이 안 돌아옴 ' + str(await pg.evaluate("[__dot.meta.best, __dot.meta.stones[12]]")))
            check(await pg.evaluate("__dot.acct.logged()"), '다시 로그인 뒤 로그인 상태가 아님')
            if bad: errs.append('화면 오류(서버 없음): ' + bad[0][:200])
            await ctx.close()
            # ---- 1-2) 관리자 모드(임시): 모두 해금 · 시작 모습(일반·반짝이·색) 고르기 · 나가면 지움 ----
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}); pg = await ctx.new_page()
            badA = []; pg.on('pageerror', lambda e: badA.append(str(e)))
            await pg.goto(GAME); await pg.wait_for_timeout(800)
            await pg.click('#lgAdmin'); await pg.wait_for_timeout(500)
            st = await pg.evaluate("()=>{ const m=__dot.meta, n=__dot.LINE_LIST.length, L=__dot.LINE_LIST.filter(x=>x.kind==='L').length; return [m.unlocked.length===n, m.shinyOpen.length===n, m.sparkOpen.length===n, m.awakeOpen.length===n, (m.awake3Open||[]).length===L, !document.getElementById('adminTag').hidden, __dot.ledgerBad]; }")
            check(st[:6] == [True] * 6 and not st[6], '관리자 모드 해금 ' + str(st))
            await pg.click('#bNew'); await pg.wait_for_timeout(400)
            await pg.click('#startGrid .cell[data-l="84"]'); await pg.wait_for_timeout(300)
            opts = await pg.evaluate("[...document.querySelectorAll('#startInfo [data-shy]')].map(b=>b.textContent)")
            check(opts == ['일반', '✦ 반짝이', '★ 색'], '시작 모습 고르기 ' + str(opts))
            await pg.click('#startInfo [data-shy="2"]'); await pg.wait_for_timeout(200)
            check(await pg.evaluate("__dot.meta.shinyOn.includes(84) && __dot.meta.shinyLv[84] === 2"), '색 이로치로 안 바뀜')
            await pg.screenshot(path=OUT + 'ss_admin_start.png')
            await pg.click('#startInfo [data-shy="0"]'); await pg.wait_for_timeout(200)
            check(await pg.evaluate("!__dot.meta.shinyOn.includes(84)"), '일반으로 안 바뀜')
            await pg.click('#bBack1'); await pg.wait_for_timeout(300)
            await pg.reload(); await pg.wait_for_timeout(800)
            check(await on(pg, 'sTitle') and await pg.evaluate("!document.getElementById('adminTag').hidden && __dot.meta.awake3Open.length === 8"), '관리자 모드가 다시 켜도 유지 안 됨')
            await pg.click('#bSet'); await pg.wait_for_timeout(300); await pg.click('#acAdmOut'); await pg.wait_for_timeout(300); await pg.click('#ynYes')
            for i in range(75):
                await pg.wait_for_timeout(150)
                try:
                    if await on(pg, 'sLogin'): break
                except Exception: pass
            check(await on(pg, 'sLogin') and await pg.evaluate("!localStorage.getItem('dotrogue_v1') || JSON.parse(localStorage.getItem('dotrogue_v1')).unlocked.length === 3"), '관리자 모드 나가기 뒤 기록이 남음')
            if badA: errs.append('화면 오류(관리자): ' + badA[0][:200])
            await ctx.close()
            # ---- 2) 서버(AUTH_TEST=1) · 같은 계정 두 기기 ----
            SG = GAME + f'&server=ws://127.0.0.1:{PORT}'
            same = "localStorage.setItem('dotcloud-testsub','samedev01')"
            A = await (await b.new_context(viewport={'width': 390, 'height': 844})).new_page(); await A.context.add_init_script(same)
            B = await (await b.new_context(viewport={'width': 390, 'height': 844})).new_page(); await B.context.add_init_script(same)
            badS = []; A.on('pageerror', lambda e: badS.append('A ' + str(e))); B.on('pageerror', lambda e: badS.append('B ' + str(e)))
            alog = []; A.on('console', lambda m: alog.append(m.type + ' ' + m.text[:150]) if 'jsdelivr' not in m.text and 'TUNNEL' not in m.text else None); A.on('requestfailed', lambda r: alog.append('FAIL ' + r.url[:80] + ' ' + str(r.failure)) if '127.0.0.1' in r.url else None)
            A.on('framenavigated', lambda f: alog.append('NAV ' + f.url[-40:]) if f == A.main_frame else None)
            await A.goto(SG); await until(A, "document.getElementById('sLogin').classList.contains('on')"); await A.click('#lgGoogle')
            ok = await until(A, "document.getElementById('sTitle').classList.contains('on') && __dot.acct.state() && __dot.acct.state().kind === 'test'")
            check(ok, 'A 서버 로그인 실패 ' + await state(A))
            await A.evaluate("()=>__dot.metaEdit(m=>{ m.best = 11; })"); r = await A.evaluate("__dot.acct.upload(false).then(r=>r.s)")
            check(r == 200, f'A 올리기 {r}')
            # B: 같은 계정으로 로그인(기록 없음) → A 기록을 받아요
            await B.goto(SG); await until(B, "document.getElementById('sLogin').classList.contains('on')"); await B.click('#lgGoogle')
            ok = await until(B, "document.getElementById('sTitle').classList.contains('on') && __dot.meta.best === 11 && __dot.acct.logged()")
            check(ok, 'B 가 계정 기록을 못 받음 ' + await state(B))
            await B.evaluate("()=>__dot.metaEdit(m=>{ m.best = 22; })"); rb = await B.evaluate("__dot.acct.upload(false).then(r=>JSON.stringify(r))"); r = json.loads(rb)['s']
            check(r == 200, f'B 올리기 {rb} ' + await state(B))
            # A 는 오래된 기기: 덮어쓰지 못하고(409) 설정에 '계정 기록 불러오기'
            await A.evaluate("()=>__dot.metaEdit(m=>{ m.best = 12; })"); ra = await A.evaluate("__dot.acct.upload(false).then(r=>JSON.stringify(r))"); r = json.loads(ra)['s']
            check(r == 409, f'오래된 기기가 새 기록을 덮어씀 {ra} B올림 {rb} · ' + await state(A))
            await A.click('#bSet'); ok = await until(A, "!!document.getElementById('acPull')", 3000)
            check(ok, '충돌인데 계정 기록 불러오기가 없음 ' + await state(A))
            if ok:
                await A.screenshot(path=OUT + 'ss_login_conflict.png')
                await A.click('#acPull')
                ok = await until(A, "document.getElementById('sTitle').classList.contains('on') && __dot.meta.best === 22")
                check(ok, 'A 가 계정 기록을 못 불러옴 ' + await state(A))
                # 로그아웃 → 다시 로그인 (서버)
                await logout(A)
                ok = await until(A, "document.getElementById('sLogin').classList.contains('on')")
                check(ok, '서버 로그아웃 뒤 로그인 화면이 아님 ' + await state(A))
                await A.click('#lgGoogle')
                ok = await until(A, "document.getElementById('sTitle').classList.contains('on') && __dot.meta.best === 22")
                check(ok, '서버에서 다시 로그인했는데 기록이 안 돌아옴 ' + await state(A) + ' LOG ' + ' / '.join(alog[-14:]))
            if badS: errs.append('화면 오류(서버): ' + badS[0][:200])
            await b.close()
    finally:
        srv.terminate(); srv.communicate(timeout=5)
asyncio.run(main())
print('\n'.join(errs) if errs else 'no errors')
