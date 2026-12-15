# 저장 칸 6개: 새 모험 칸 고르기 → 지금 판은 자기 칸으로 빼 두기 → 불러오기로 바꿔 하기 → 지우기 · 빼 둔 판 고치기 막기
# 사용법: python3 tests/slots.py   → 문제가 없으면 "no errors"
import asyncio, json, pathlib
from playwright.async_api import async_playwright

_ROOT = pathlib.Path(__file__).resolve().parent.parent
GAME = (_ROOT / 'index.html').as_uri() + '?test'
OUT = str(_ROOT / 'tests' / 'out') + '/'
errs = []
def check(ok, msg):
    if not ok: errs.append(msg)


async def main():
    pathlib.Path(OUT).mkdir(exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width': 390, 'height': 844})
        bad = []
        pg.on('pageerror', lambda e: bad.append(str(e)))
        await pg.goto(GAME); await pg.wait_for_timeout(700)
        seedOf = "(k)=>{ const o=JSON.parse(localStorage.getItem(k)||'null'); return o && o.recStart ? o.recStart.seed : null; }"
        # 저장이 하나도 없으면 칸을 묻지 않고 바로 스타터 고르기(1번 칸)
        await pg.click('#bNew'); await pg.wait_for_timeout(300)
        check(await pg.evaluate("document.getElementById('sStart').classList.contains('on')"), '처음엔 바로 스타터 화면')
        await pg.click('#bGo'); await pg.wait_for_timeout(1500)
        s1 = await pg.evaluate(seedOf, 'dotrogue_run')
        check(s1 is not None, '1번 칸 판이 저장 안 됨')
        await pg.reload(); await pg.wait_for_timeout(800)
        check('칸 1' in await pg.evaluate("document.getElementById('bCont').textContent"), '이어하기에 칸 번호가 없음')
        # 새 모험 → 2번 칸: 1번 판은 빼 둬요
        await pg.click('#bNew'); await pg.wait_for_timeout(300)
        check(await pg.evaluate("document.querySelectorAll('#sheet [data-pick]').length") == 6, '칸 고르기 6칸이 아님')
        await pg.screenshot(path=OUT + 'ss_slot_pick.png')
        await pg.click('#sheet [data-pick="2"]'); await pg.wait_for_timeout(400)
        check(await pg.evaluate("document.getElementById('sStart').classList.contains('on')"), '빈 칸을 고르면 스타터 화면')
        await pg.click('#bGo'); await pg.wait_for_timeout(1500)
        s2 = await pg.evaluate(seedOf, 'dotrogue_run')
        check(s2 is not None, '2번 칸 새 판이 저장 안 됨')   # 10층 전엔 새 판도 같은 씨앗이에요(초반 다시 굴리기 막기)
        check(await pg.evaluate(seedOf, 'dotrogue-slot-1') == s1, '1번 판이 칸에 빼 둬지지 않음')
        check(await pg.evaluate("localStorage.getItem('dotrogue-slot')") == '2', '지금 칸이 2가 아님')
        # 불러오기 → 1번 칸: 2번 판은 빼 두고 1번 판으로 이어하기
        await pg.reload(); await pg.wait_for_timeout(800)
        await pg.click('#bLoad'); await pg.wait_for_timeout(300)
        check(await pg.evaluate("document.querySelectorAll('#sheet [data-load]').length") == 2, '불러오기에 판 2개가 아님')
        await pg.screenshot(path=OUT + 'ss_slot_load.png')
        await pg.click('#sheet [data-load="1"]'); await pg.wait_for_timeout(2500)
        check(await pg.evaluate("!!window.__dot.run && document.getElementById('sBattle').classList.contains('on')"), '1번 칸을 불러왔는데 전투 화면이 아님')
        check(await pg.evaluate("localStorage.getItem('dotrogue-slot')") == '1', '불러온 뒤 지금 칸이 1이 아님')
        check(await pg.evaluate(seedOf, 'dotrogue-slot-2') == s2, '2번 판이 칸에 빼 둬지지 않음')
        check(await pg.evaluate("localStorage.getItem('dotrogue-slot-1')") is None, '불러온 칸에 판이 두 벌 남음')
        # 빼 둔 판을 게임 밖에서 고치면 켤 때 게임이 마지막으로 쓴 값으로 되돌려요
        await pg.evaluate("()=>{ const o=JSON.parse(localStorage.getItem('dotrogue-slot-2')); o.money=999999; localStorage.setItem('dotrogue-slot-2', JSON.stringify(o)); }")
        await pg.reload(); await pg.wait_for_timeout(800)
        check(await pg.evaluate("(JSON.parse(localStorage.getItem('dotrogue-slot-2')||'{}').money||0) !== 999999"), '고친 빼 둔 판이 그대로 남음')
        # 지우기 (지금 판)
        await pg.click('#bLoad'); await pg.wait_for_timeout(300)
        await pg.click('#sheet [data-del="1"]'); await pg.wait_for_timeout(300); await pg.click('#ynYes'); await pg.wait_for_timeout(400)
        check(await pg.evaluate("!localStorage.getItem('dotrogue_run')"), '지우기로 지금 판이 안 지워짐')
        check(await pg.evaluate("document.querySelectorAll('#sheet [data-load]').length") == 1, '지운 뒤 남은 판이 1개(2번 칸)가 아님')
        if bad: errs.append('화면 오류: ' + bad[0][:200])
        await b.close()

asyncio.run(main())
print('\n'.join(errs) if errs else 'no errors')
