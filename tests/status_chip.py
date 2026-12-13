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
        await pg.goto(GAME); await pg.wait_for_timeout(400)
        await pg.click('#bNew'); await pg.wait_for_timeout(300); await pg.click('#bGo'); await pg.wait_for_timeout(2500)
        await pg.evaluate("()=>{const r=__dot.run; r.party[0].moves=['shadow1','tackle']; r.enemy[0].moves=['fire1']; r.enemy.forEach(e=>{e.level=8; e.hp=__dot.E.maxHp(e)}); r.rng=(()=>{let k=0;return()=>{k++; return 0.05}})()}")
        await pg.evaluate("document.querySelector('#moves .mv[data-i=\"0\"]').click()")
        await pg.wait_for_timeout(9000)
        await pg.screenshot(path=OUT+'m_chip.png')
        print(await pg.evaluate("()=>JSON.stringify([__dot.run.party[0].status,__dot.run.enemy[0].status])"))
        print('\n'.join(errs) or 'no errors')
        await b.close()
asyncio.run(main())
