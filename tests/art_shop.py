# 직접 그린 캐릭터 5종(스타터 목록·전투 화면) + 보상 화면 상점(회복·부활 구매)
import os, pathlib, asyncio
_ROOT = pathlib.Path(__file__).resolve().parent.parent
GAME = (_ROOT / 'index.html').as_uri() + '?test'
OUT = str(_ROOT / 'tests' / 'out') + '/'
os.makedirs(OUT, exist_ok=True)
CHROME = dict(executable_path=os.environ['CHROME']) if os.environ.get('CHROME') else ({'executable_path': '/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {})
from playwright.async_api import async_playwright
STEP = """()=>{ const ov=document.getElementById('ov'); if(ov.classList.contains('on') && document.getElementById('rSkip')) return 'reward';
  if(document.getElementById('evo').classList.contains('on')){const b=document.getElementById('evoOk'); if(b&&b.style.display!=='none') b.click(); return 'evo'}
  if(document.getElementById('dLay').classList.contains('on')){document.getElementById('dLay').click(); return 'dice'}
  const mv=[...document.querySelectorAll('#moves .mv[data-i]')].filter(b=>!b.disabled); if(mv.length){ __dot.run.enemy.forEach(e=>e.hp=1); mv[0].click(); return 'move'} return 'wait'}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**CHROME, args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        errs = []; pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
        await pg.goto(GAME); await pg.wait_for_timeout(400)
        await pg.click('#bNew'); await pg.wait_for_timeout(300)
        # 새 캐릭터 고르기
        await pg.evaluate("()=>{ for (const c of [...document.querySelectorAll('#slots .f')]) c.click(); document.querySelectorAll('#startGrid .cell.sel').forEach(c=>c.click()); }")
        await pg.wait_for_timeout(100)
        for lid in [11, 1, 3]:
            await pg.evaluate(f"()=>{{ const c=document.querySelector('#startGrid .cell[data-l=\"{lid}\"]'); c.scrollIntoView(); c.click(); }}")
            await pg.wait_for_timeout(120)
        await pg.screenshot(path=OUT + 'art_start.png')
        await pg.click('#bGo'); await pg.wait_for_timeout(1500)
        # 적을 양말도적으로 바꿔 두 캐릭터를 같이 보기
        await pg.evaluate("()=>{ const r=__dot.run; r.enemy[0].formId='2-0'; r.party[r.active].formId='11-0'; __dot.scene.enemy='2-0'; __dot.scene.player='11-0'; }")
        for i in range(40):
            st = await pg.evaluate("()=>document.getElementById('dLay').classList.contains('on')?'dice':(document.querySelector('#moves .mv[data-i]:not([disabled])')?'ready':'wait')")
            if st == 'ready': break
            if st == 'dice': await pg.evaluate("document.getElementById('dLay').click()")
            await pg.wait_for_timeout(200)
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=OUT + 'art_battle.png')
        # 이기고 보상 화면(상점)
        await pg.evaluate("()=>{ const r=__dot.run; r.money=500; r.party[1].hp=0; r.party[0].hp=Math.floor(r.party[0].hp/2); }")
        for i in range(250):
            st = await pg.evaluate(STEP)
            if st == 'reward': break
            await pg.wait_for_timeout(150)
        await pg.wait_for_timeout(500)
        await pg.screenshot(path=OUT + 'art_shop.png')
        # 기상 알람 구매 → 기절한 동료 선택
        await pg.click('[data-buy="revive"]'); await pg.wait_for_timeout(300)
        await pg.click('#sheet .pm[data-i="1"]'); await pg.wait_for_timeout(1500)
        print('after revive', await pg.evaluate("()=>[__dot.run.money, __dot.run.party[1].hp]"))
        await pg.click('[data-buy="potion"]'); await pg.wait_for_timeout(300)
        await pg.click('#sheet .pm[data-i="0"]'); await pg.wait_for_timeout(1500)
        print('after potion', await pg.evaluate("()=>[__dot.run.money, __dot.run.party[0].hp]"))
        await pg.screenshot(path=OUT + 'art_shop2.png')
        print('\n'.join(errs) or 'no errors')
        await b.close()
asyncio.run(main())
