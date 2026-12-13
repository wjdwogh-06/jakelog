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
        await pg.screenshot(path=OUT+'m_title.png')
        await pg.click('#bNew'); await pg.wait_for_timeout(300)
        await pg.click('#modes [data-m="endless"]'); await pg.wait_for_timeout(200)
        await pg.screenshot(path=OUT+'m_start.png')
        await pg.click('#bGo'); await pg.wait_for_timeout(2500)
        # inflict statuses and attack once
        await pg.evaluate("()=>{const r=__dot.run; r.enemy[0].status='psn'; r.party[0].status='brn'; r.party[0].held={};}")
        await pg.evaluate("document.querySelector('#moves .mv[data-i=\"0\"]').click()")
        await pg.wait_for_timeout(2600)
        await pg.screenshot(path=OUT+'m_status.png')
        # wave 9 -> force reward at boss wave 10
        await pg.evaluate("()=>{const r=__dot.run; r.wave=9; r.party.forEach(m=>{m.level=30;m.hp=__dot.E.maxHp(m)}); r.enemy.forEach(e=>e.hp=1)}")
        for i in range(250):
            st = await pg.evaluate("""()=>{ if(document.getElementById('ov').classList.contains('on') && document.getElementById('rSkip')) return 'reward'; if(document.getElementById('evo').classList.contains('on')){const b=document.getElementById('evoOk'); if(b.style.display!=='none') b.click(); return 'evo'} const mv=[...document.querySelectorAll('#moves .mv[data-i]')].filter(b=>!b.disabled); if(mv.length){ __dot.run.enemy.forEach(e=>e.hp=Math.min(e.hp,1)); mv[0].click(); return 'move'} return 'wait'}""")
            if st=='reward': break
            await pg.wait_for_timeout(200)
        await pg.screenshot(path=OUT+'m_dbg.png')
        print('state', await pg.evaluate("()=>{const r=__dot.run;return JSON.stringify({w:r.wave,kind:r.kind,over:r.over,ns:r.needSwitch,bo:r.battleOver,e:r.enemy.map(e=>e.hp),p:r.party.map(m=>m.hp+':'+m.status),dlg:document.getElementById('dlg')?.textContent})}"))
        await pg.evaluate("document.getElementById('rSkip').click()")
        await pg.wait_for_timeout(2500)
        await pg.evaluate("()=>{const r=__dot.run; r.party.forEach(m=>{m.hp=__dot.E.maxHp(m)}); r.enemy.forEach(e=>e.hp=1)}")
        for i in range(250):
            st = await pg.evaluate("""()=>{ if(document.getElementById('ov').classList.contains('on') && document.getElementById('rSkip')) return 'reward'; if(document.getElementById('evo').classList.contains('on')){const b=document.getElementById('evoOk'); if(b.style.display!=='none') b.click(); return 'evo'} const mv=[...document.querySelectorAll('#moves .mv[data-i]')].filter(b=>!b.disabled); if(mv.length){ __dot.run.enemy.forEach(e=>e.hp=Math.min(e.hp,1)); mv[0].click(); return 'move'} return 'wait'}""")
            if st=='reward': break
            await pg.wait_for_timeout(200)
        await pg.wait_for_timeout(600)
        await pg.screenshot(path=OUT+'m_boss_reward.png')
        print('\n'.join(errs) or 'no errors')
        await b.close()
asyncio.run(main())
