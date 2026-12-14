# 브라우저 테스트 (Playwright). 먼저 python3 build.py 로 index.html 을 만든 뒤 실행.
# 크롬 경로가 다르면 환경변수 CHROME 으로 지정. 스크린샷은 tests/out/ 에 저장됨.
# 타이틀 버튼, 자판기 뽑기 화면(보유 수·확률표 5등급), 10회·5회 뽑기 연출과 결과, 나올 때마다 그 캐릭터 강화석(1 · 반짝이 5 · 색 이로치 10), 조각 없음, 화면을 눌러 연출 건너뛰기
import os, pathlib
_ROOT = pathlib.Path(__file__).resolve().parent.parent
GAME = (_ROOT / 'index.html').as_uri() + '?test'
OUT = str(_ROOT / 'tests' / 'out') + '/'
os.makedirs(OUT, exist_ok=True)
CHROME = dict(executable_path=os.environ['CHROME']) if os.environ.get('CHROME') else ({'executable_path': '/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {})
import asyncio, json
from playwright.async_api import async_playwright
RES = """()=>({ cards: document.querySelectorAll('#gRes .gCard').length, open: document.querySelectorAll('#gRes .gCard.open').length,
  dup: [...document.querySelectorAll('#gRes .gCard')].filter(c => c.querySelector('.dup')).map(c => c.querySelector('.gFront b').textContent),
  st: [...document.querySelectorAll('#gRes .gCard .dup')].reduce((a, d) => a + +(d.textContent.match(/\+(\d+)/) || [0, 0])[1], 0),
  nw: document.querySelectorAll('#gRes .gCard .nw').length, sum: (document.querySelector('#gRes .gSum') || {}).textContent })"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**CHROME, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2)
        await ctx.add_init_script("""if(!localStorage.getItem('dotrogue_v1')) localStorage.setItem('dotrogue_v1', JSON.stringify({unlocked:[0,1,2,5,6,7,19,23,29],tickets:{t1:2,t5:1,t10:2},shards:12,gift:false,artGot:Array.from({length:81},(_,i)=>i),rosterV:2}))""")
        pg = await ctx.new_page()
        errs=[]; pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)))
        await pg.goto(GAME); await pg.wait_for_timeout(600)
        btns = await pg.evaluate("()=>[...document.querySelectorAll('.tBtns .pb')].map(b=>b.textContent.trim())")
        if btns != ['상점', '도감', '지도', '방법', '⚙ 설정']: errs.append('타이틀 버튼 %s' % btns)
        await pg.screenshot(path=OUT+'q_title.png')
        await pg.click('#bGacha'); await pg.wait_for_timeout(700)
        head = await pg.evaluate("()=>[document.getElementById('gOwned').textContent, document.getElementById('gTot').textContent, document.getElementById('gOdds').textContent, String(__dot.LINES.filter(Boolean).length)]")
        print('머리줄', head)
        if head[1] != head[3] or '전설 0.1%' not in head[2]: errs.append('뽑기 머리줄 %s' % head)   # 전체 수 = 캐릭터 수
        await pg.screenshot(path=OUT+'q_gacha.png')
        await pg.click('#gOdds'); await pg.wait_for_timeout(300)
        odds = await pg.evaluate("()=>[...document.querySelectorAll('#sheet .gOddT tr')].map(r=>r.textContent.replace(/\\s+/g,' ').trim())")
        print('확률표', odds)
        if len(odds) != 6: errs.append('확률표 줄 수 %d' % len(odds))   # 머리 + 등급 5개
        await pg.click('#pClose'); await pg.wait_for_timeout(200)
        before = json.loads(await pg.evaluate("localStorage.getItem('dotrogue_v1')"))
        s0, u0 = sum(before.get('stones', {}).values()), len(before['unlocked'])
        # 10회 뽑기: 연출(손잡이 → 캡슐 → 펑) 뒤 카드가 하나씩 뒤집혀요
        await pg.click('#g10'); await pg.wait_for_timeout(900)
        await pg.screenshot(path=OUT+'q_pulling.png')
        await pg.wait_for_timeout(1500)
        await pg.screenshot(path=OUT+'q_pop.png')
        await pg.wait_for_timeout(2600)
        r10 = await pg.evaluate(RES)
        await pg.screenshot(path=OUT+'q_result.png')
        print('10회', r10)
        if r10['cards'] != 10 or r10['open'] != 10: errs.append('10회 결과 카드 이상 %s' % r10)
        await pg.click('#gOk'); await pg.click('#g5'); await pg.wait_for_timeout(4200)
        r5 = await pg.evaluate(RES)
        await pg.screenshot(path=OUT+'q_result5.png')
        print('5회', r5)
        if r5['cards'] != 5 or r5['open'] != 5: errs.append('5회 결과 카드 이상 %s' % r5)
        await pg.click('#gOk'); await pg.wait_for_timeout(200)
        # 1회 뽑기: 화면을 누르면 연출을 건너뛰고 바로 결과
        await pg.click('#g1'); await pg.wait_for_timeout(300)
        await pg.click('#gStage', position={'x': 60, 'y': 60}); await pg.wait_for_timeout(700)
        r1 = await pg.evaluate(RES)
        print('1회(건너뛰기)', r1)
        if r1['cards'] != 1 or r1['open'] != 1: errs.append('건너뛰기 이상 %s' % r1)
        await pg.screenshot(path=OUT+'q_result1.png')
        await pg.click('#gOk'); await pg.wait_for_timeout(300)
        st = json.loads(await pg.evaluate("localStorage.getItem('dotrogue_v1')"))
        got = r10['st'] + r5['st'] + r1['st']   # 카드마다 보여 준 강화석 (1 · 반짝이 5 · 색 이로치 10)
        print(st['tickets'], len(st['unlocked']), '강화석', sum(st['stones'].values()) - s0, '카드 합', got)
        if sum(st['stones'].values()) - s0 != got: errs.append('강화석 수가 카드와 안 맞음')
        if len(r10['dup']) + len(r5['dup']) + len(r1['dup']) != 16: errs.append('강화석 표시가 없는 카드가 있음')
        if st.get('shards'): errs.append('조각이 남아 있음')
        if len(st['unlocked']) - u0 != r10['nw'] + r5['nw'] + r1['nw']: errs.append('새 스타터 수가 안 맞음')
        # play a bit and pick reward to verify reward sheet grades
        await pg.click('#bBack2'); await pg.click('#bNew'); await pg.wait_for_timeout(300)
        await pg.screenshot(path=OUT+'q_start.png')
        await pg.click('#bGo'); await pg.wait_for_timeout(2400)
        await pg.evaluate("()=>{const r=__dot.run; r.enemy.forEach(e=>e.hp=1)}")
        for i in range(40):
            st = await pg.evaluate("""()=>{ if(document.getElementById('ov').classList.contains('on') && document.getElementById('rSkip')) return 'reward'; const mv=[...document.querySelectorAll('#moves .mv[data-i]')].filter(b=>!b.disabled); if(mv.length){mv[0].click(); return 'move'} return 'wait'}""")
            if st=='reward': break
            await pg.wait_for_timeout(200)
        await pg.wait_for_timeout(900)
        await pg.screenshot(path=OUT+'q_reward.png')
        print('\n'.join(errs) or 'no errors')
        await b.close()
asyncio.run(main())
