# 로비 상점: 상품 목록 · 테스트 결제로 사기 · 한 번만 상품 · 강화석 캐릭터 고르기 · 다시 켜도 그대로 · 같은 주문 두 번 안 받음 · 장부 어긋남 없음
# 사용법: python3 tests/shop.py → "no errors"
import asyncio, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
GAME = (ROOT / 'index.html').as_uri() + '?test'
OUT = ROOT / 'tests' / 'out'; OUT.mkdir(exist_ok=True)
errs = []
def fail(m): errs.append(m); print('FAIL', m)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        pe = []; pg.on('pageerror', lambda e: pe.append(str(e)))
        await pg.goto(GAME); await pg.wait_for_timeout(500)
        await pg.evaluate("localStorage.clear()"); await pg.reload(); await pg.wait_for_timeout(700)
        m0 = await pg.evaluate("({ t10: __dot.meta.tickets.t10, t1: __dot.meta.tickets.t1, lb: __dot.ledgerBad })")
        await pg.click('#bShop'); await pg.wait_for_timeout(300)
        n = await pg.evaluate("document.querySelectorAll('#sheet [data-buy]').length")
        if n != await pg.evaluate("__dot.E ? 0 : 0") + 6: fail(f'상품 수 {n}')
        if not await pg.evaluate("document.querySelector('#sheet .shTest') !== null"): fail('테스트 결제 안내가 없음')
        await pg.screenshot(path=str(OUT / 'shop_list.png'))
        # 10회 뽑기권 사기
        await pg.click('#sheet [data-buy="tk10"]'); await pg.wait_for_timeout(200)
        await pg.screenshot(path=str(OUT / 'shop_confirm.png'))
        await pg.click('#shYes'); await pg.wait_for_timeout(400)
        if not await pg.evaluate("!!document.getElementById('shOk')"): fail('결제 뒤 받음 창이 없음')
        await pg.screenshot(path=str(OUT / 'shop_got.png'))
        await pg.click('#shOk'); await pg.wait_for_timeout(200)
        if await pg.evaluate("__dot.meta.tickets.t10") != m0['t10'] + 1: fail('10회 뽑기권이 안 늘어남')
        # 첫 구매 꾸러미 (한 번만)
        await pg.click('#sheet [data-buy="first"]'); await pg.wait_for_timeout(150); await pg.click('#shYes'); await pg.wait_for_timeout(300); await pg.click('#shOk'); await pg.wait_for_timeout(200)
        if await pg.evaluate("__dot.meta.tickets.t1") != m0['t1'] + 5: fail('첫 구매 꾸러미 1회권이 안 늘어남')
        if not await pg.evaluate("document.querySelector('#sheet [data-buy=\"first\"]').disabled"): fail('첫 구매 꾸러미를 또 살 수 있음')
        # 강화석: 캐릭터 고르기
        await pg.click('#sheet [data-buy="stone100"]'); await pg.wait_for_timeout(200)
        line = await pg.evaluate("+document.querySelector('#sheet [data-line]').dataset.line")
        s0 = await pg.evaluate(f"__dot.meta.stones[{line}] || 0")
        await pg.screenshot(path=str(OUT / 'shop_pick.png'))
        await pg.click('#sheet [data-line]'); await pg.wait_for_timeout(150); await pg.click('#shYes'); await pg.wait_for_timeout(300); await pg.click('#shOk'); await pg.wait_for_timeout(200)
        if await pg.evaluate(f"__dot.meta.stones[{line}] || 0") != s0 + 100: fail('강화석이 안 늘어남')
        # 같은 주문 번호는 두 번 안 받음 · 없는 상품 · 이상한 캐릭터
        dup = await pg.evaluate("(()=>{ const o = __dot.meta.buys[0]; return __dot.shop.applyGrant({ oid: o.oid, id: o.id }); })()")
        if dup: fail('같은 주문을 두 번 받음')
        if await pg.evaluate("__dot.shop.applyGrant({ oid: 'x1', id: 'nope' })"): fail('없는 상품을 받음')
        if await pg.evaluate("__dot.shop.applyGrant({ oid: 'x2', id: 'stone100', line: 9999 })"): fail('없는 캐릭터 강화석을 받음')
        # 서버가 구성을 부풀려 보내도 상품표대로만
        t10 = await pg.evaluate("__dot.meta.tickets.t10")
        await pg.evaluate("__dot.shop.applyGrant({ oid: 'x3', id: 'tk10', give: { t10: 999 } })")
        if await pg.evaluate("__dot.meta.tickets.t10") != t10 + 1: fail('보낸 구성(give)을 그대로 믿음')
        # 다시 켜도 그대로, 장부 어긋남 없음
        before = await pg.evaluate("JSON.stringify([__dot.meta.tickets, __dot.meta.stones, __dot.meta.buys.length])")
        await pg.reload(); await pg.wait_for_timeout(800)
        after = await pg.evaluate("JSON.stringify([__dot.meta.tickets, __dot.meta.stones, __dot.meta.buys.length])")
        if before != after: fail(f'다시 켜니 달라짐 {before} / {after}')
        if await pg.evaluate("__dot.ledgerBad") != m0['lb']: fail('장부가 어긋남 (산 것이 정해진 곳이 아닌 데서 바뀐 것으로 보임)')
        if await pg.evaluate("(__dot.meta.tamper || 0)"): fail('조작 표시가 생김')
        # 결제 중에 연타해도 한 번만
        await pg.click('#bShop'); await pg.wait_for_timeout(200); await pg.click('#sheet [data-buy="tk1x5"]'); await pg.wait_for_timeout(150)
        t1 = await pg.evaluate("__dot.meta.tickets.t1")
        await pg.evaluate("(()=>{ const b = document.getElementById('shYes'); b.click(); b.click(); b.click(); })()"); await pg.wait_for_timeout(400)
        if await pg.evaluate("__dot.meta.tickets.t1") != t1 + 5: fail('연타로 두 번 삼')
        for e in pe: fail('페이지 오류: ' + e)
        await b.close()
    print('\n'.join(errs) or 'no errors')
asyncio.run(main())
