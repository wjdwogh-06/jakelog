# 전설 세 번째 패시브 해방 화면: 두 번째 먼저 → 강화석 99개 한 번 더 → 장부·새 판·도감·전투 정보
# 사용법: python3 tests/awake3.py   → 문제가 없으면 "no errors"
import asyncio, json, pathlib
from playwright.async_api import async_playwright

_ROOT = pathlib.Path(__file__).resolve().parent.parent
GAME = (_ROOT / 'index.html').as_uri() + '?test'
errs = []


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width': 390, 'height': 844})
        bad = []
        pg.on('pageerror', lambda e: bad.append(str(e)))
        await pg.goto(GAME); await pg.wait_for_timeout(700)
        L = 84
        ids = ["84-0"]   # 최초의 이야기꾼 모습 번호
        await pg.evaluate(f"()=>__dot.metaEdit(m=>{{ m.stones[{L}]=250; m.unlocked.push({L}); m.awakeOpen=m.awakeOpen.filter(x=>x!=={L}); m.awake3Open=[]; }})")
        # 강화석 창: 두 번째 전에는 세 번째 버튼이 잠겨 있어요
        await pg.evaluate(f"()=>{{ openStoneSheet({L}); }}")
        await pg.wait_for_timeout(200)
        dis = await pg.evaluate("()=>{ const b=document.getElementById('bUnAw3'); return b ? b.disabled : null; }")
        if dis is not True: errs.append(f'두 번째 전에 세 번째 버튼이 열려 있음 ({dis})')
        await pg.click('#bUnAw'); await pg.wait_for_timeout(200)
        await pg.click('#bUnAw3'); await pg.wait_for_timeout(200)
        m = json.loads(await pg.evaluate("()=>JSON.stringify({s:__dot.meta.stones[84], a:__dot.meta.awakeOpen, a3:__dot.meta.awake3Open, bad:__dot.ledgerBad})"))
        if m['s'] != 250 - 99 - 99 or L not in m['a'] or L not in m['a3']: errs.append('해방 뒤 기록이 이상함 ' + json.dumps(m))
        if m['bad']: errs.append('해방이 장부 오류로 잡힘')
        # 다시 켜도 그대로 (장부 확인값 l3)
        await pg.reload(); await pg.wait_for_timeout(700)
        a3 = await pg.evaluate("()=>__dot.meta.awake3Open")
        if L not in a3: errs.append('다시 켜니 세 번째 해방이 사라짐')
        # 게임 밖에서 고치면 지워요
        raw = json.loads(await pg.evaluate("localStorage.getItem('dotrogue_v1')"))
        await pg.evaluate("""()=>{ const k='dotrogue_v1', o=JSON.parse(localStorage.getItem(k)); o.awake3Open=[81,82,83,84,85,86,87,88]; o.awakeOpen=[...new Set([...o.awakeOpen,81,82,83,84,85,86,87,88])]; localStorage.setItem(k, JSON.stringify(o)); }""")
        await pg.reload(); await pg.wait_for_timeout(700)
        a3 = await pg.evaluate("()=>__dot.meta.awake3Open")
        if len(a3) > 1: errs.append('게임 밖에서 늘린 세 번째 해방이 남음 ' + json.dumps(a3))
        # 도감: 전설은 패시브 3칸
        await pg.evaluate(f"()=>{{ __dot.metaEdit(m=>{{ {json.dumps(ids)}.forEach(id=>{{ m.seen.push(id); m.caught.push(id); }}); }}); openDexLine({L}); }}")
        await pg.wait_for_timeout(300)
        n3 = await pg.evaluate("()=>document.querySelectorAll('#sheet .dxP').length")
        if n3 != 3: errs.append(f'전설 도감 패시브 칸이 3개가 아님 ({n3})')
        if bad: errs.append('화면 오류: ' + bad[0][:200])
        await b.close()

asyncio.run(main())
print('\n'.join(errs) if errs else 'no errors')
