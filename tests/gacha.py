# 브라우저 테스트 (Playwright). 먼저 python3 build.py 로 index.html 을 만든 뒤 실행.
# 크롬 경로가 다르면 환경변수 CHROME 으로 지정. 스크린샷은 tests/out/ 에 저장됨.
import os, pathlib
_ROOT = pathlib.Path(__file__).resolve().parent.parent
GAME = (_ROOT / 'index.html').as_uri()
OUT = str(_ROOT / 'tests' / 'out') + '/'
os.makedirs(OUT, exist_ok=True)
CHROME = dict(executable_path=os.environ['CHROME']) if os.environ.get('CHROME') else ({'executable_path': '/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {})
import asyncio, json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**CHROME, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2)
        await ctx.add_init_script("""if(!localStorage.getItem('dotrogue_v1')) localStorage.setItem('dotrogue_v1', JSON.stringify({unlocked:[0,1,2,5,6,7,19,23,29],tickets:{t1:2,t5:1,t10:2},shards:12,gift:false}))""")
        pg = await ctx.new_page()
        errs=[]; pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)))
        await pg.goto(GAME); await pg.wait_for_timeout(600)
        await pg.screenshot(path=OUT+'q_title.png')
        await pg.click('#bGacha'); await pg.wait_for_timeout(700)
        await pg.screenshot(path=OUT+'q_gacha.png')
        await pg.click('#g10'); await pg.wait_for_timeout(900)
        await pg.screenshot(path=OUT+'q_pulling.png')
        await pg.wait_for_timeout(2600)
        await pg.screenshot(path=OUT+'q_result.png')
        await pg.click('#gOk'); await pg.click('#g5'); await pg.wait_for_timeout(3400)
        await pg.screenshot(path=OUT+'q_result5.png')
        await pg.click('#gOk'); await pg.wait_for_timeout(300)
        st = await pg.evaluate("localStorage.getItem('dotrogue_v1')")
        print(json.loads(st)['tickets'], json.loads(st)['shards'], len(json.loads(st)['unlocked']))
        # play a bit and pick reward to verify reward sheet grades
        await pg.click('#bBack2'); await pg.click('#bNew'); await pg.wait_for_timeout(300)
        await pg.screenshot(path=OUT+'q_start.png')
        await pg.click('#bGo'); await pg.wait_for_timeout(2400)
        await pg.evaluate("()=>{const r=__dot.run; r.enemy.forEach(e=>e.hp=1)}")
        for i in range(40):
            st = await pg.evaluate("""()=>{ if(document.getElementById('ov').classList.contains('on') && document.getElementById('rSkip')) return 'reward'; const mv=[...document.querySelectorAll('#moves .mv[data-i]')].filter(b=>!b.disabled); if(mv.length){mv[0].click(); return 'move'} return 'wait'}""")
            if st=='reward': break
            await pg.wait_for_timeout(200)
        await pg.evaluate("()=>{ const r=__dot.run; }")
        await pg.wait_for_timeout(900)
        await pg.screenshot(path=OUT+'q_reward.png')
        print('\n'.join(errs) or 'no errors')
        await b.close()
asyncio.run(main())
