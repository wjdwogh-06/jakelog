# 공격 타이밍 막대: 공격 기술을 누르면 막대가 나오고, 가운데에서 누르면 aim 작음(100%) · 안 누르면 1(35%) · 변화 기술·설정 끔·경쟁전은 막대 없음
# 사용법: python3 tests/timing.py   → "no errors"
import asyncio, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
GAME = (ROOT / 'index.html').as_uri() + '?test&timing'
OUT = str(ROOT / 'tests' / 'out') + '/'
errs = []
def check(ok, msg):
    if not ok: errs.append(msg)
READY = """() => { const d = document.getElementById('dLay'); if (d && d.classList.contains('on')) { d.click(); return false; }
  if (document.getElementById('ov').classList.contains('on')) { const b = document.querySelector('#sheet [data-r], #sheet .pb'); if (b) b.click(); return false; }
  const dl = document.getElementById('dlg'); if (dl) dl.click();
  return [...document.querySelectorAll('#moves .mv[data-i]')].some(b => !b.disabled); }"""
async def ready(pg):
    for i in range(40):   # 막대가 닫히고 행동이 끝날 때까지
        if not await pg.evaluate("!!document.getElementById('aimOv')"): break
        await pg.wait_for_timeout(100)
    await pg.wait_for_timeout(400)
    for i in range(60):
        if await pg.evaluate(READY): return True
        await pg.wait_for_timeout(250)
    return False
async def last_act(pg):
    return await pg.evaluate("(()=>{ const r=__dot.run.rec; for (let i=r.length-1;i>=0;i--) if (r[i][0]==='act') return r[i][1]; return null; })()")
async def atk_index(pg, want='atk'):
    return await pg.evaluate(f"(()=>{{ const ms=__dot.E.movesOf(__dot.E.playerMon(__dot.run)); return ms.findIndex(id=>__dot.MOVES[id] && __dot.MOVES[id].cat {'===' if want=='atk' else '!=='} 'atk'); }})()")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 390, 'height': 844})
        bad = []; pg.on('pageerror', lambda e: bad.append(str(e)))
        await pg.goto(GAME); await pg.wait_for_timeout(800)
        await pg.click('#bNew'); await pg.wait_for_timeout(300); await pg.click('#bGo'); await pg.wait_for_timeout(1500)
        check(await ready(pg), '전투 준비가 안 됨')
        # 적을 단단하게 해서 몇 턴 버티게 (막대만 보려고)
        await pg.evaluate("()=>{ const e=__dot.E.enemyMon(__dot.run); e.hp = 9999; }")
        # 1) 가운데 쯤에서 누르기 → aim 작게
        i = await atk_index(pg)
        await pg.click(f'#moves .mv[data-i="{i}"]'); await pg.wait_for_timeout(60)
        check(await pg.evaluate("!!document.getElementById('aimOv')"), '공격 기술인데 막대가 안 나옴')
        await pg.wait_for_timeout(440)
        await pg.screenshot(path=OUT + 'ss_timing.png')
        await pg.mouse.click(195, 420)
        await pg.wait_for_timeout(150)
        lab = await pg.evaluate("(document.querySelector('#aimOv .aimTxt')||{}).textContent||''")
        await pg.screenshot(path=OUT + 'ss_timing_hit.png')
        check(await ready(pg), '막대 뒤 다음 턴이 안 옴')
        a = await last_act(pg)
        check(a and a.get('kind') == 'move' and isinstance(a.get('aim'), (int, float)) and a['aim'] < 0.35, f'가운데 근처에서 눌렀는데 aim {a} ({lab})')
        # 2) 안 누르면 끝까지 가서 aim 1
        await pg.click(f'#moves .mv[data-i="{i}"]'); await pg.wait_for_timeout(1500)
        check(await ready(pg), '안 눌렀을 때 다음 턴이 안 옴')
        a = await last_act(pg)
        check(a and a.get('aim') == 1, f'안 눌렀는데 aim 이 1이 아님 {a}')
        # 3) 변화 기술은 막대 없음
        j = await atk_index(pg, 'status')
        if j >= 0:
            await pg.click(f'#moves .mv[data-i="{j}"]'); await pg.wait_for_timeout(80)
            check(not await pg.evaluate("!!document.getElementById('aimOv')"), '변화 기술인데 막대가 나옴')
            await ready(pg)
        # 4) 설정에서 끄면 막대 없음
        await pg.evaluate("()=>{ document.getElementById('bSnd').click(); }"); await pg.wait_for_timeout(300)
        await pg.click('#sheet .opt3[data-k="timing"] button[data-v="0"]'); await pg.click('#pClose'); await pg.wait_for_timeout(200)
        await pg.click(f'#moves .mv[data-i="{i}"]'); await pg.wait_for_timeout(80)
        check(not await pg.evaluate("!!document.getElementById('aimOv')"), '설정에서 껐는데 막대가 나옴')
        await ready(pg)
        a = await last_act(pg)
        check(a and 'aim' not in a, f'끈 상태인데 aim 이 들어감 {a}')
        if bad: errs.append('화면 오류: ' + bad[0][:200])
        # 5) 경쟁전(연습)은 막대 없음
        pg2 = await b.new_page(viewport={'width': 390, 'height': 844})
        await pg2.goto(GAME); await pg2.wait_for_timeout(800)
        await pg2.click('#bRank'); await pg2.wait_for_timeout(300); await pg2.click('#rkPlay'); await pg2.wait_for_timeout(300)
        await pg2.click('#bGo'); await pg2.wait_for_timeout(400)
        if await pg2.evaluate("!!document.getElementById('ynYes')"): await pg2.click('#ynYes')
        await pg2.wait_for_timeout(1500)
        check(await ready(pg2), '경쟁전 전투 준비가 안 됨')
        k = await atk_index(pg2)
        await pg2.click(f'#moves .mv[data-i="{k}"]'); await pg2.wait_for_timeout(80)
        check(not await pg2.evaluate("!!document.getElementById('aimOv')"), '경쟁전인데 막대가 나옴')
        await b.close()
asyncio.run(main())
print('\n'.join(errs) if errs else 'no errors')
