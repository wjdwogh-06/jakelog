"""플레이스토어 스크린샷 (폰 세로 1080×1920) 4장: 타이틀 · 동료 고르기 · 전투 · 도감
사용법: python3 build.py && python3 tools/store_shots.py [갈무리 글꼴 폴더(dist)]
  글꼴 폴더를 주면 인터넷 없이도 갈무리 글꼴로 찍어요 (npm i galmuri → node_modules/galmuri/dist)
결과: store/shot-1-title.png …
"""
import sys, pathlib, json, asyncio
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
GAME = (ROOT / 'index.html').as_uri() + '?test'
FONT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
META = {'unlocked': [1, 2, 3, 5, 6, 7, 12, 19, 23, 29, 30], 'seen': [], 'caught': [], 'best': 47, 'bestEndless': 12, 'tickets': {'t1': 3, 't5': 1, 't10': 0}, 'gift': True, 'rosterV': 2, 'artGot': list(range(0, 200))}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 360, 'height': 640}, device_scale_factor=3, is_mobile=True, has_touch=True)
        if FONT:
            async def font(route):
                name = route.request.url.split('/')[-1].split('?')[0]
                f = FONT / name
                if f.exists(): await route.fulfill(path=str(f), headers={'Access-Control-Allow-Origin': '*'})
                else: await route.abort()
            await ctx.route('https://cdn.jsdelivr.net/npm/galmuri/**', font)
        await ctx.add_init_script("if(!localStorage.getItem('dotrogue_v1')) localStorage.setItem('dotrogue_v1', %s)" % json.dumps(json.dumps(META)))
        pg = await ctx.new_page(); out = ROOT / 'store'; out.mkdir(exist_ok=True)
        await pg.goto(GAME); await pg.wait_for_timeout(2500)
        await pg.screenshot(path=str(out / 'shot-1-title.png'))
        await pg.click('#bNew'); await pg.wait_for_timeout(900)
        await pg.screenshot(path=str(out / 'shot-2-team.png'))
        await pg.click('#bGo'); await pg.wait_for_timeout(1500)
        for k in range(40):
            ok = await pg.evaluate("(()=>{const m=[...document.querySelectorAll('#moves .mv[data-i]')].filter(b=>!b.disabled); if(m.length) return 1; const d=document.getElementById('dLay'); if(d&&d.classList.contains('on')) d.click(); return 0})()")
            if ok: break
            await pg.wait_for_timeout(250)
        await pg.wait_for_timeout(1200)
        await pg.screenshot(path=str(out / 'shot-3-battle.png'))
        await pg.goto(GAME); await pg.wait_for_timeout(1500)
        await pg.click('#bDex'); await pg.wait_for_timeout(900)
        await pg.screenshot(path=str(out / 'shot-4-dex.png'))
        await b.close()
    print('store/shot-*.png 4장')
asyncio.run(main())
