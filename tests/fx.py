# 전투 이펙트 확인: 8속성 × 1·2·3단의 맞는 순간/직후, 날아가는 모습, 상태이상·버프·회복 스크린샷을 tests/out/fx*.png 로 저장
# 사용법: python3 build.py 후 python3 tests/fx.py  → "no errors"
import asyncio, os, pathlib
from playwright.async_api import async_playwright
_ROOT = pathlib.Path(__file__).resolve().parent.parent
GAME = (_ROOT / 'index.html').as_uri() + '?test'; OUT = str(_ROOT / 'tests' / 'out') + '/'
os.makedirs(OUT, exist_ok=True)
CHROME = dict(executable_path=os.environ['CHROME']) if os.environ.get('CHROME') else ({'executable_path': '/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {})
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**CHROME, args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width':390,'height':844}, device_scale_factor=2)
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(GAME); await pg.wait_for_timeout(600)
        await pg.click('#bNew'); await pg.wait_for_timeout(300); await pg.click('#bGo'); await pg.wait_for_timeout(4000)
        for _ in range(60):
            if await pg.evaluate("!!document.querySelector('#moves .mv[data-i]:not([disabled])')"): break
            await pg.wait_for_timeout(200)
        stage = await pg.query_selector('#stage')
        for typ in ['fire','water','leaf','elec','metal','ice','shadow','normal']:
            for tier in [1,2,3]:
                side = 1
                await pg.evaluate(f"""() => {{ const F=__dot.fx; F.fxCast('{typ}', 0, {tier}); setTimeout(()=>{{ F.fxHit('{typ}', 1, {tier}, {str(tier==3).lower()}, false); F.anim(1,'flash',120); F.anim(1,'knock',420); F.dmgNum(1, {[0,23,57,141][tier]}, {2 if tier==3 else 1}, false); F.hitStop(900); }}, 350); }}""")
                await pg.wait_for_timeout(350 + 60)
                await stage.screenshot(path=f'{OUT}fx_{typ}{tier}.png')
                await pg.wait_for_timeout(900 + 110 + ({1:0,2:40,3:120}[tier]))
                await stage.screenshot(path=f'{OUT}fxa_{typ}{tier}.png')
                await pg.wait_for_timeout(1300)
        # 캐스팅 중간 프레임 (날아가는 모습)
        for typ in ['fire','water','leaf','ice','metal','shadow']:
            await pg.evaluate(f"() => {{ const F=__dot.fx; F.fxCast('{typ}', 0, 2); setTimeout(()=>F.hitStop(800), 230); }}")
            await pg.wait_for_timeout(300); await stage.screenshot(path=f'{OUT}fxc_{typ}.png'); await pg.wait_for_timeout(1200)
        # 상태이상·버프·회복·기절
        for name, js in [('brn',"F.fxStatus(1,'brn')"),('psn',"F.fxStatus(1,'psn')"),('par',"F.fxStatus(1,'par')"),('slp',"F.fxStatus(1,'slp')"),('buff',"F.fxBuff(0)"),('heal',"F.fxHeal(0)")]:
            await pg.evaluate(f"() => {{ const F=__dot.fx; {js}; setTimeout(()=>F.hitStop(800), 250); }}")
            await pg.wait_for_timeout(320); await stage.screenshot(path=f'{OUT}fxs_{name}.png'); await pg.wait_for_timeout(1100)
        print('\n'.join(errs) or 'no errors')
        await b.close()
asyncio.run(main())
