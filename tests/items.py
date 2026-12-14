# 브라우저 테스트 (Playwright). 먼저 python3 build.py 로 index.html 을 만든 뒤 실행.
# 크롬 경로가 다르면 환경변수 CHROME 으로 지정. 스크린샷은 tests/out/ 에 저장됨.
import os, pathlib
_ROOT = pathlib.Path(__file__).resolve().parent.parent
GAME = (_ROOT / 'index.html').as_uri() + '?test'
OUT = str(_ROOT / 'tests' / 'out') + '/'
os.makedirs(OUT, exist_ok=True)
CHROME = dict(executable_path=os.environ['CHROME']) if os.environ.get('CHROME') else ({'executable_path': '/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {})
import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**CHROME, args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width':390,'height':844}, device_scale_factor=2)
        errs=[]; pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)))
        await pg.goto(GAME); await pg.wait_for_timeout(500)
        await pg.click('#bNew'); await pg.click('#bGo'); await pg.wait_for_timeout(2500)
        await pg.evaluate("document.getElementById('bSpeed').click();document.getElementById('bSpeed').click()")
        # force a legendary-heavy reward set
        await pg.evaluate("()=>{ __dot.run.perks.basket=3; __dot.run.fxFree=2; const g=__dot.E.genRewards; __dot.E.genRewards=(r)=>{ const l=['piggy1','knuckle','clover','bshield','fang','mcube']; r.offer=l.slice(); r.offerUsed=false; r.offerDone=false; return l; }; __dot._g=g; __dot.run.enemy.forEach(e=>e.hp=1); }")
        for i in range(250):
            st = await pg.evaluate("""()=>{ if(document.getElementById('ov').classList.contains('on') && document.getElementById('rSkip')) return 'reward'; const mv=[...document.querySelectorAll('#moves .mv[data-i]')].filter(b=>!b.disabled); if(mv.length){mv[0].click(); return 'move'} return 'wait'}""")
            if st=='reward': break
            await pg.wait_for_timeout(150)
        await pg.wait_for_timeout(700)
        await pg.screenshot(path=OUT+'i_reward.png', full_page=False)
        # pick lunch (party), then next reward pick transcend
        await pg.evaluate("document.querySelector('#sheet [data-r=\"0\"]').click()")
        await pg.wait_for_timeout(2500)
        await pg.evaluate("()=>{ __dot.run.enemy.forEach(e=>e.hp=1); }")
        for i in range(250):
            st = await pg.evaluate("""()=>{ if(document.getElementById('ov').classList.contains('on') && document.getElementById('rSkip')) return 'reward'; const mv=[...document.querySelectorAll('#moves .mv[data-i]')].filter(b=>!b.disabled); if(mv.length){ __dot.run.enemy.forEach(e=>e.hp=Math.min(e.hp,1)); mv[0].click(); return 'move'} return 'wait'}""")
            if st=='reward': break
            await pg.wait_for_timeout(150)
        await pg.wait_for_timeout(500)
        await pg.evaluate("document.querySelector('#sheet [data-r=\"4\"]').click()")  # ts_fire -> target picker
        await pg.wait_for_selector('#sheet .pm[data-i]', timeout=8000)
        await pg.evaluate("document.querySelector('#sheet .pm[data-i]').click()")
        await pg.wait_for_function("()=>!document.getElementById('bParty').disabled && !document.getElementById('ov').classList.contains('on')", timeout=20000)   # 다음 층 시작 연출(주사위 등)이 끝날 때까지
        await pg.click('#bParty'); await pg.wait_for_timeout(400)
        await pg.screenshot(path=OUT+'i_party.png')
        await pg.evaluate("document.getElementById('pClose').click()")
        await pg.click('#bBag'); await pg.wait_for_timeout(400)
        await pg.screenshot(path=OUT+'i_bag.png')
        print('\n'.join(errs) or 'no errors')
        await b.close()
asyncio.run(main())
