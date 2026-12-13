# 16면 주사위: 모양 확인용 시트 + 굴리는 연출 프레임 캡처 + 효과 칩/면 목록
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
        pg = await b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        errs = []; pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
        await pg.goto(GAME); await pg.wait_for_timeout(400)
        # 모양 시트: 16개 결과 자세 + 회전 중 자세
        url = await pg.evaluate("""()=>{ const D=__dot.DIE, c=document.createElement('canvas'); const DS=56, sc=4; c.width=8*DS*sc; c.height=4*DS*sc; const g=c.getContext('2d'); g.imageSmoothingEnabled=false; g.fillStyle='#2b2640'; g.fillRect(0,0,c.width,c.height);
          for(let n=1;n<=16;n++){ const im=D.render(D.restPose(n),24,DS,{}); g.drawImage(im,((n-1)%8)*DS*sc,Math.floor((n-1)/8)*DS*sc,DS*sc,DS*sc); }
          for(let k=0;k<8;k++){ const R=D.mmul(D.restPose(5),D.rot([0.3,1,0.5],k*0.7)); const im=D.render(R,24,DS,{}); g.drawImage(im,k*DS*sc,2*DS*sc,DS*sc,DS*sc); }
          ['red','black','green','blue','white'].forEach((sk,k)=>{ const im=D.render(D.mmul(D.restPose(16),D.rot([1,0.4,0],0.35)),24,DS,{skin:sk}); g.drawImage(im,k*DS*sc,3*DS*sc,DS*sc,DS*sc); });
          return c.toDataURL(); }""")
        import base64
        open(OUT + 'dice_sheet.png', 'wb').write(base64.b64decode(url.split(',')[1]))
        # 실제 게임에서 굴리기
        await pg.click('#bNew'); await pg.wait_for_timeout(300); await pg.click('#bGo')
        shots = [150, 450, 800, 1100, 1450, 2300]
        t = 0
        for i, ms in enumerate(shots):
            await pg.wait_for_timeout(ms - t if i else 1200); t = ms
            await pg.screenshot(path=OUT + f'dice_roll_{i}.png')
        await pg.wait_for_timeout(3500)
        await pg.screenshot(path=OUT + 'dice_after.png')
        print('fx', await pg.evaluate("()=>[__dot.run.face, __dot.run.fx]"))
        await pg.click('#bDice'); await pg.wait_for_timeout(400)
        await pg.screenshot(path=OUT + 'dice_list.png')
        print('\n'.join(errs) or 'no errors')
        await b.close()
asyncio.run(main())
