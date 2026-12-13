# 직접 그린 진화형(견습 악마 → 계약 악마): 전투 화면 + 진화 연출
import os, pathlib, asyncio
_ROOT = pathlib.Path(__file__).resolve().parent.parent
GAME = (_ROOT / 'index.html').as_uri() + '?test'
OUT = str(_ROOT / 'tests' / 'out') + '/'
os.makedirs(OUT, exist_ok=True)
CHROME = dict(executable_path=os.environ['CHROME']) if os.environ.get('CHROME') else ({'executable_path': '/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {})
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**CHROME, args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=3)
        errs = []; pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
        await pg.goto(GAME); await pg.wait_for_timeout(300)
        await pg.click('#bNew'); await pg.wait_for_timeout(200)
        await pg.evaluate("()=>{ for (const c of [...document.querySelectorAll('#slots .f')]) c.click(); document.querySelectorAll('#startGrid .cell.sel').forEach(c=>c.click()); }")
        await pg.evaluate("()=>{ const c=document.querySelector('#startGrid .cell[data-l=\"20\"]'); c.scrollIntoView(); c.click(); }")
        await pg.wait_for_timeout(200)
        await pg.screenshot(path=OUT + 'evo_start.png')
        await pg.click('#bGo')
        for i in range(60):
            st = await pg.evaluate("()=>document.getElementById('dLay').classList.contains('on')?'dice':(document.querySelector('#moves .mv[data-i]:not([disabled])')?'ready':'wait')")
            if st == 'ready': break
            if st == 'dice': await pg.evaluate("document.getElementById('dLay').click()")
            await pg.wait_for_timeout(150)
        await pg.evaluate("()=>{ const r=__dot.run; r.party[r.active].formId='20-1'; __dot.scene.player='20-1'; r.enemy[0].formId='20-0'; __dot.scene.enemy='20-0'; }")
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=OUT + 'evo_battle1.png')
        await pg.evaluate("()=>{ const r=__dot.run; r.enemy[0].formId='2-0'; __dot.scene.enemy='2-0'; }")
        await pg.evaluate("()=>{ const r=__dot.run, m=r.party[r.active]; m.formId='20-1'; __dot.scene.player='20-1'; m.level=19; m.xp=__dot.E.BAL.xpNeed(19)-1; r.enemy.forEach(e=>e.hp=1); }")
        await pg.evaluate("document.querySelector('#moves .mv[data-i]:not([disabled])').click()")
        for i in range(80):
            on = await pg.evaluate("()=>document.getElementById('evo').classList.contains('on')")
            if on: break
            await pg.wait_for_timeout(150)
        await pg.wait_for_timeout(700)
        await pg.screenshot(path=OUT + 'evo_mid.png')
        for i in range(40):
            done = await pg.evaluate("()=>document.getElementById('evoOk').style.display!=='none'")
            if done: break
            await pg.wait_for_timeout(200)
        await pg.screenshot(path=OUT + 'evo_end.png')
        await pg.evaluate("document.getElementById('evoOk').click()")
        for i in range(60):
            if await pg.evaluate("()=>document.getElementById('ov').classList.contains('on') && !!document.getElementById('rSkip')"): break
            await pg.wait_for_timeout(150)
        await pg.evaluate("document.getElementById('rSkip').click()")
        for i in range(60):
            st = await pg.evaluate("()=>document.getElementById('dLay').classList.contains('on')?'dice':(document.querySelector('#moves .mv[data-i]:not([disabled])')?'ready':'wait')")
            if st == 'ready': break
            if st == 'dice': await pg.evaluate("document.getElementById('dLay').click()")
            await pg.wait_for_timeout(150)
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=OUT + 'evo_battle2.png')
        print('form', await pg.evaluate("()=>__dot.run.party.map(m=>m.formId).join(',')"))
        print('\n'.join(errs) or 'no errors')
        await b.close()
asyncio.run(main())
