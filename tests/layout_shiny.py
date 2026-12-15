# 전투 화면 캐릭터 크기·위치 + 색이 다른 형태(0.1%) 확인. 기기 화면 배율 2·3에서 찍음
import os, pathlib, asyncio
_ROOT = pathlib.Path(__file__).resolve().parent.parent
GAME = (_ROOT / 'index.html').as_uri() + '?test'
OUT = str(_ROOT / 'tests' / 'out') + '/'
os.makedirs(OUT, exist_ok=True)
CHROME = dict(executable_path=os.environ['CHROME']) if os.environ.get('CHROME') else ({'executable_path': '/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {})
from playwright.async_api import async_playwright
async def shot(b, dpr, h, enemy, player, shiny, name):
    pg = await b.new_page(viewport={'width': 390, 'height': h}, device_scale_factor=dpr)
    errs = []; pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
    await pg.goto(GAME); await pg.wait_for_timeout(300)
    await pg.click('#bNew'); await pg.wait_for_timeout(200); await pg.click('#bGo')
    for i in range(60):
        st = await pg.evaluate("()=>document.getElementById('dLay').classList.contains('on')?'dice':(document.querySelector('#moves .mv[data-i]:not([disabled])')?'ready':'wait')")
        if st == 'ready': break
        if st == 'dice': await pg.evaluate("document.getElementById('dLay').click()")
        await pg.wait_for_timeout(150)
    await pg.evaluate(f"""()=>{{ const r=__dot.run, e=r.enemy[0], p=r.party[r.active]; e.formId='{enemy}'; p.formId='{player}'; e.shiny={str(shiny).lower()}; p.shiny={str(shiny).lower()};
        __dot.scene.enemy='{enemy}'; __dot.scene.player='{player}'; }}""")
    if shiny: await pg.evaluate("()=>{ }")
    await pg.wait_for_timeout(500)
    await pg.screenshot(path=OUT + name)
    k = await pg.evaluate("()=>{ const c=document.getElementById('cv'); return [c.width, c.height, c.style.width, window.devicePixelRatio]; }")
    await pg.close()
    return errs, k
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**CHROME, args=['--no-sandbox'])
        allerr = []
        for dpr, h, en, pl, sh, nm in [(3, 844, '2-0', '11-0', False, 'lay_a.png'), (2, 844, '11-0', '1-0', False, 'lay_b.png'), (3, 667, '3-0', '1-0', False, 'lay_c.png'), (3, 844, '2-0', '11-0', True, 'lay_shiny.png'), (3, 844, '12-0', '13-0', True, 'lay_shiny_auto.png'), (3, 844, '15-0', '15-0', False, 'lay_jester.png'), (2, 844, '15-0', '11-0', False, 'lay_jester2.png'), (3, 844, '26-0', '26-0', False, 'lay_yeti.png')]:
            e, k = await shot(b, dpr, h, en, pl, sh, nm); allerr += e; print(nm, 'canvas', k)
        print('\n'.join(allerr) or 'no errors')
        await b.close()
asyncio.run(main())
