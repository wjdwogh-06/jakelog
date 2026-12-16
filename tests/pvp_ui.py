# 경쟁전 화면 끝까지 (브라우저 두 개 + 로컬 서버): 경쟁전 판(테스트는 2층, 마지막 층 보상까지) → 1대1 대전 시작(파티 검사 → 바로 상대 찾기) → VS → 실시간 1대1 → 결과·점수 → 친구 대전(방 코드)
# 그리고 연습 대전(서버 없이) 한 판. 사용법: (cd server && npm install) 한 번, 그다음 python3 tests/pvp_ui.py → "no errors"
import asyncio, pathlib, subprocess, os, random, tempfile, time
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 19000 + random.randint(0, 900)
# 기본: 서버가 보여 주는 게임 화면(실제 배포와 같은 주소 하나). FILE=1 이면 파일로 연 게임 + ?server= 주소
GAME = (ROOT / 'index.html').as_uri() + f'?test&server=ws://127.0.0.1:{PORT}' if os.environ.get('FILE') else f'http://127.0.0.1:{PORT}/?test'
OUT = ROOT / 'tests' / 'out'; OUT.mkdir(exist_ok=True)
errs = []
def fail(m): errs.append(m); print('FAIL', m)

STEP = """()=>{ const ov=document.getElementById('ov').classList.contains('on'), q=s=>document.querySelector(s);
  if (document.getElementById('sEnd').classList.contains('on')) return 'end';
  if (ov) { const b=q('#sheet #resOk')||q('#sheet #gfOk:not([disabled])')||q('#sheet #rSkip')||q('#sheet .pm[data-i]:not(.dead):not(.act)')||q('#sheet #pRelease')||q('#sheet #pClose')||q('#sheet .opt'); if(b){ if(b.id==='resOk') return 'result'; b.click(); return 'sheet'; } return 'wait'; }
  const mv=[...document.querySelectorAll('#moves .mv[data-i]')].filter(b=>!b.disabled); if(mv.length){ mv[0].click(); return 'move'; } return 'wait' }"""

async def ranked_run(pg, who):
    for attempt in range(6):
        await pg.click('#bRank'); await pg.wait_for_timeout(300)
        await pg.click('#rkPlay'); await pg.wait_for_timeout(300)
        await pg.click('#bGo')
        for i in range(600):
            st = await pg.evaluate(STEP)
            if st == 'end': break
            await pg.wait_for_timeout(120)
        won = await pg.evaluate("!document.getElementById('bRankGo').hidden")
        if won: return True
        await pg.click('#bHome'); await pg.wait_for_timeout(300)
    fail(who + ' 경쟁전 2층을 못 깸'); return False

async def battle(pg, shots=None):
    n = 0
    for i in range(1500):
        st = await pg.evaluate(STEP)
        if st == 'result': return True
        if shots and st == 'move' and n in (2, 8): await pg.screenshot(path=str(OUT / f'{shots}_{n}.png'))
        if st == 'move': n += 1
        await pg.wait_for_timeout(150)
    return False

async def main():
    dd = tempfile.mkdtemp()
    srv = subprocess.Popen(['node', str(ROOT / 'server' / 'index.js')], env={**os.environ, 'PORT': str(PORT), 'DATA_DIR': dd, 'RANKED_WAVES': '2', 'TURN_SEC': '25', 'GHOST_WAIT': '600'}, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(args=['--no-sandbox'])
            pages = []
            for nm in ['하나', '둘이']:
                ctx = await b.new_context(viewport={'width': 390, 'height': 844})
                pg = await ctx.new_page(); pg.on('pageerror', lambda e, nm=nm: errs.append(f'{nm} PAGEERR {e}'))
                await pg.goto(GAME); await pg.wait_for_timeout(800)
                await pg.evaluate("()=>{ __dot.E.BAL.ranked.maxWave = 2; document.getElementById('bSpeed') && 0; }")
                await pg.evaluate("()=>{ const c=JSON.parse(localStorage.getItem('dotrogue_cfg')||'{}'); c.speed=3; c.text='instant'; c.dice='short'; localStorage.setItem('dotrogue_cfg', JSON.stringify(c)); }")
                await pg.reload(); await pg.wait_for_timeout(800)
                await pg.evaluate("()=>{ __dot.E.BAL.ranked.maxWave = 2; }")
                pages.append(pg)
            A, B = pages
            ok = await asyncio.gather(ranked_run(A, '하나'), ranked_run(B, '둘이'))
            if not all(ok): raise Exception('판 실패')
            await A.screenshot(path=str(OUT / 'pvp_end.png'))
            # 마지막 보상까지 받고 끝 화면 → '1대1 대전 시작' 한 번이면 파티 확인 뒤 바로 상대 찾기
            for pg in pages:
                await pg.click('#bRankGo')
            for pg in pages:
                await pg.wait_for_function("()=>/상대를 찾는 중/.test(document.getElementById('sheet').textContent) || !!document.querySelector('.vsBox')", timeout=20000)
            await A.screenshot(path=str(OUT / 'pvp_lobby.png'))
            await A.wait_for_selector('.vsBox', timeout=15000)
            await A.screenshot(path=str(OUT / 'pvp_vs.png'))
            r = await asyncio.gather(battle(A, 'pvp_a'), battle(B))
            if not all(r): fail('대전이 안 끝남')
            await A.screenshot(path=str(OUT / 'pvp_result.png'))
            res = [await pg.evaluate("document.querySelector('.resBox h3').innerText + ' ' + (document.querySelector('.resPts')||{innerText:''}).innerText") for pg in pages]
            print('결과:', res)
            if sorted(x.split()[0] for x in res) != ['승리!', '패배'] and not all('무승부' in x for x in res): fail('결과 ' + str(res))
            pts = [await pg.evaluate("__dot.meta.rank && __dot.meta.rank.pts") for pg in pages]
            if sorted(pts) != [0, 30]: fail('점수 ' + str(pts))
            for pg in pages: await pg.click('#resOk'); await pg.wait_for_timeout(500)
            if not await A.evaluate("document.getElementById('rkFind').disabled"): fail('랭크 대전을 또 할 수 있음')
            # 친구 대전: A 방 만들기 → 코드 → B 코드 넣고 들어가기 → 대전 → 점수 그대로
            await A.wait_for_function("()=>!document.getElementById('rkFriend').disabled", timeout=10000)
            await B.wait_for_function("()=>!document.getElementById('rkFriend').disabled", timeout=10000)
            await A.click('#rkFriend'); await A.click('#frMake')
            await A.wait_for_selector('.roomCode', timeout=8000)
            code = (await A.inner_text('.roomCode')).strip()
            if not (len(code) == 6 and code.isdigit()): fail('방 코드 ' + code)
            await B.click('#rkFriend'); await B.fill('#frCode', code); await B.click('#frGo')
            await A.wait_for_selector('.vsBox', timeout=15000)
            r = await asyncio.gather(battle(A), battle(B))
            if not all(r): fail('친구 대전이 안 끝남')
            fr = await A.evaluate("document.querySelector('.resBox').innerText")
            if '친구 대전' not in fr: fail('친구 대전 결과 ' + fr[:80])
            pts2 = [await pg.evaluate("__dot.meta.rank && __dot.meta.rank.pts") for pg in pages]
            if sorted(pts2) != sorted(pts): fail('친구 대전 뒤 점수가 바뀜 ' + str(pts2))
            for pg in pages: await pg.click('#resOk'); await pg.wait_for_timeout(500)
            # 연습 대전 (서버 상관없이)
            await A.click('#rkPrac')
            if not await battle(A): fail('연습 대전이 안 끝남')
            await A.click('#resOk'); await A.wait_for_timeout(300)
            # 연출 도중 항복 → 바로 나가기: 남은 연출이 사라진 판을 건드려 멈추면 안 되고, 결과 뒤에 기술 버튼이 다시 켜지면 안 돼요
            A_err = []; A.on('pageerror', lambda e: A_err.append(str(e)[:160] + ' @ ' + ' | '.join(l.strip() for l in (getattr(e, 'stack', '') or '').split('\n')[1:6])[:500]))
            await A.click('#rkPrac')
            for i in range(200):
                if await A.evaluate("[...document.querySelectorAll('#moves .mv[data-i]')].some(b=>!b.disabled)"): break
                await A.wait_for_timeout(100)
            await A.evaluate("document.querySelector('#moves .mv[data-i]:not([disabled])').click()"); await A.wait_for_timeout(60)
            await A.evaluate("document.getElementById('bSnd').click()"); await A.wait_for_timeout(80)
            await A.evaluate("document.getElementById('sOut').click()"); await A.wait_for_timeout(900)   # 설정 → 항복하기
            if await A.evaluate("[...document.querySelectorAll('#moves .mv[data-i]')].some(b=>!b.disabled)"): fail('항복 뒤에 기술 버튼이 켜짐')
            await A.evaluate("document.getElementById('resOk') && document.getElementById('resOk').click()"); await A.wait_for_timeout(2500)
            if await A.evaluate("document.querySelectorAll('.resBox').length > 1"): fail('결과 창이 두 번 뜸')
            for e in A_err: fail('항복 뒤 오류: ' + e)
            # 로비 랭킹 1위: 방금 이긴 사람이 30점으로
            await B.goto(GAME); await B.wait_for_timeout(1500)
            top = await B.evaluate("document.getElementById('tTop').textContent")
            if '30점' not in top: fail('로비 1위 카드 ' + top)
            await b.close()
    finally:
        srv.terminate(); out = srv.communicate(timeout=5)[0].decode()
        if errs: print(out[-1500:])
    print('\n'.join(errs) or 'no errors')
asyncio.run(main())
