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
        await pg.screenshot(path=OUT+'z_title.png')
        await pg.click('#bMap0'); await pg.wait_for_timeout(500); await pg.screenshot(path=OUT+'z_map_title.png')
        await pg.evaluate("document.getElementById('pClose').click()")
        await pg.click('#bNew'); await pg.click('#bGo'); await pg.wait_for_timeout(2500)
        # 이 테스트는 층·길 후보를 직접 바꿔서 지역 그림을 보는 거라, 엔진의 순서 확인(strict)을 꺼요
        await pg.evaluate("__dot.run.strict=false")
        await pg.evaluate("document.getElementById('bSpeed').click()")
        async def win():
            await pg.evaluate("()=>{const r=__dot.run; r.party.forEach(m=>{m.level=Math.max(m.level,40); m.hp=__dot.E.maxHp(m)}); r.enemy.forEach(e=>e.hp=1)}")
            for i in range(150):
                st = await pg.evaluate("""()=>{ if(document.getElementById('evo').classList.contains('on')){const b=document.getElementById('evoOk'); if(b.style.display!=='none') b.click(); return 'evo'}
                  if(document.getElementById('ov').classList.contains('on') && document.getElementById('rSkip')) return 'reward';
                  const mv=[...document.querySelectorAll('#moves .mv[data-i]')].filter(b=>!b.disabled); if(mv.length){ __dot.run.enemy.forEach(e=>e.hp=Math.min(e.hp,1)); mv[0].click(); return 'move'} return 'wait'}""")
                if st=='reward': return
                await pg.wait_for_timeout(120)
        # transition with roulette (natural options)
        await win()
        await pg.evaluate("__dot.run.wave=10")
        await pg.evaluate("document.getElementById('rSkip').click()")
        await pg.wait_for_timeout(700); await pg.screenshot(path=OUT+'z_roulette.png')
        await pg.wait_for_timeout(4000); await pg.screenshot(path=OUT+'z_after1.png')
        # map item choice
        await win()
        await pg.evaluate("()=>{__dot.run.wave=20; __dot.run.bag.map=1; __dot._bo=__dot.E.biomeOptions; __dot.E.biomeOptions=()=>[4,5,6]}")
        await pg.evaluate("document.getElementById('rSkip').click()")
        await pg.wait_for_timeout(800); await pg.screenshot(path=OUT+'z_choice.png')
        await pg.evaluate("document.querySelector('#sheet .opt[data-b=\"5\"]').click()")
        await pg.wait_for_timeout(3500); await pg.screenshot(path=OUT+'z_lava.png')
        for tgt,name in [(4,'forest'),(6,'candy'),(7,'server')]:
            await win()
            await pg.evaluate(f"()=>{{__dot.run.wave=30; __dot.E.biomeOptions=()=>[{tgt}]}}")
            await pg.evaluate("document.getElementById('rSkip').click()")
            await pg.wait_for_timeout(4200); await pg.screenshot(path=OUT+f'z_{name}.png')
        await pg.click('#bMap'); await pg.wait_for_timeout(500); await pg.screenshot(path=OUT+'z_map_run.png')
        print('\n'.join(errs) or 'no errors')
        await b.close()
asyncio.run(main())
