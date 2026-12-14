# 로비 도감: 타이틀 → 도감 목록 → 캐릭터 자세히(능력치·패시브·기술·강화석·나오는 곳), 동료 고르기 → 도감 버튼
import os, pathlib, asyncio, json
import subprocess
# 캐릭터 수는 데이터에서 (지우거나 넣어도 테스트를 안 고치게)
LINE_IDS = json.loads(subprocess.run(['node', '-e', "console.log(JSON.stringify(require('./src/data.js').LINE_LIST.map(L => L.id)))"], cwd=str(pathlib.Path(__file__).resolve().parent.parent), capture_output=True, text=True).stdout)
_ROOT = pathlib.Path(__file__).resolve().parent.parent
GAME = (_ROOT / 'index.html').as_uri() + '?test'
OUT = str(_ROOT / 'tests' / 'out') + '/'
os.makedirs(OUT, exist_ok=True)
CHROME = dict(executable_path=os.environ['CHROME']) if os.environ.get('CHROME') else ({'executable_path': '/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {})
from playwright.async_api import async_playwright
# 아기 불씨 계열(12)은 1·2단만 봄, 뭉치(13)는 강화석만 있음, 위대한 오즈(80)는 처음 보는 캐릭터
META = {'unlocked': [1, 2, 3, 12], 'seen': ['1-0', '2-0', '3-0', '12-0', '12-1', '30-0'], 'caught': ['12-0', '30-0'],
        'stones': {'12': 321, '13': 40, '30': 999, '1': 5}, 'shinyOpen': [30], 'shinyOn': [30], 'rosterV': 2, 'biomes': [0, 1],
        'artGot': list(range(1, 92))}   # 그림 선물 해금을 이미 받은 것으로 (안 그러면 그림 있는 캐릭터가 모두 해금돼요)
async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(**CHROME, args=['--no-sandbox'])
        for W in (390, 360):
            ctx = await b.new_context(viewport={'width': W, 'height': 800}, device_scale_factor=2)
            await ctx.add_init_script("localStorage.setItem('dotrogue_v1', %s)" % json.dumps(json.dumps(META)))
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
            pg.on('console', lambda m: m.type == 'error' and 'Failed to load resource' not in m.text and errs.append('CONSOLE ' + m.text))   # 글꼴 CDN은 막혀 있어도 괜찮아요
            await pg.goto(GAME); await pg.wait_for_timeout(500)
            # 타이틀 버튼 6개가 한 줄에, 글자가 넘치지 않게
            over = await pg.evaluate("()=>[...document.querySelectorAll('.tBtns .pb')].filter(x=>x.scrollWidth>x.clientWidth+1||x.offsetTop!==document.querySelector('.tBtns .pb').offsetTop).map(x=>x.textContent)")
            if over: errs.append(f'{W}px 타이틀 버튼 넘침: {over}')
            await pg.screenshot(path=OUT + f'dex_title_{W}.png')
            if W != 390: await ctx.close(); continue
            await pg.click('#bDex'); await pg.wait_for_timeout(300)
            info = await pg.evaluate("()=>({n:document.querySelectorAll('#sheet .dxC').length, unk:document.querySelectorAll('#sheet .dxC.unk').length, sum:document.querySelector('#sheet .dxSum').textContent, bar:document.querySelector('#sheet .dxBar').textContent})")
            print('목록', info)
            if info['n'] != len(LINE_IDS) or info["unk"] != len(LINE_IDS) - 6: errs.append('도감 칸 수·모르는 칸 이상 %s' % info)
            await pg.screenshot(path=OUT + 'dex_list.png')
            # 강화석순
            await pg.click('#sheet .dxSort button[data-s="stone"]'); await pg.wait_for_timeout(200)
            first = await pg.evaluate("()=>[...document.querySelectorAll('#sheet .dxC')].slice(0,3).map(c=>c.dataset.l)")
            print('강화석순 앞', first)
            if first[:3] != ['30', '12', '13']: errs.append('강화석순 정렬 이상 %s' % first)
            await pg.click('#sheet .dxSort button[data-s="no"]'); await pg.wait_for_timeout(200)
            # 아기 불씨 계열 자세히 (스크롤 후 들어갔다 나오면 자리 유지)
            await pg.evaluate("()=>{ const s=document.getElementById('sheet'); s.scrollTop=120; document.querySelector('#sheet .dxC[data-l=\"12\"]').click(); }"); await pg.wait_for_timeout(300)
            d = await pg.evaluate("""()=>({t:document.querySelector('#sheet .dxT').textContent, st:document.querySelectorAll('#sheet .dxStats .st').length,
              stat:[...document.querySelectorAll('#sheet .dxStats .st span:last-child')].map(x=>x.textContent), p:[...document.querySelectorAll('#sheet .dxP b')].map(x=>x.textContent),
              evoOn:(document.querySelector('#sheet .dxEvo span.on')||{}).textContent, mv:document.querySelectorAll('#sheet .dxMv').length, forms:document.querySelectorAll('#sheet .dxForms button').length,
              stone:document.querySelector('#sheet .dxStone').textContent, where:[...document.querySelectorAll('#sheet .dxWhere')].map(x=>x.textContent)})""")
            print('자세히 12', d)
            if d['st'] != 4 or len(d['p']) != 2 or d['mv'] < 8 or d['forms'] != 3: errs.append('자세히 구성 이상 %s' % d)
            if '불꽃공주' not in d['t'] or d['evoOn'] != '+25%': errs.append('기본으로 본 마지막 모습(2단)이 아님 %s' % d)
            await pg.screenshot(path=OUT + 'dex_line.png')
            # 기술 눌러 설명 펼치기
            await pg.click('#sheet .dxMv >> nth=2'); await pg.wait_for_timeout(100)
            on = await pg.evaluate("()=>{ const x=document.querySelector('#sheet .dxMv.on .mvd'); return x && getComputedStyle(x).display!=='none' && x.textContent.length>3 }")
            if not on: errs.append('기술 설명이 안 펼쳐짐')
            await pg.evaluate("()=>document.getElementById('sheet').scrollTop=9999"); await pg.wait_for_timeout(100)
            await pg.screenshot(path=OUT + 'dex_line_bottom.png')
            # 못 본 최종 모습: 이름·능력치 가림
            await pg.click('#sheet .dxForms button[data-st="2"]'); await pg.wait_for_timeout(200)
            d3 = await pg.evaluate("()=>({t:document.querySelector('#sheet .dxT').textContent, stat:[...document.querySelectorAll('#sheet .dxStats .st span:last-child')].map(x=>x.textContent), on:(document.querySelector('#sheet .dxEvo span.on')||{}).textContent})")
            print('못 본 모습', d3)
            if '???' not in d3['t'] or d3['stat'] != ['?'] * 4 or d3['on'] != '+40%': errs.append('못 본 모습 가림 이상 %s' % d3)
            # 강화석 해방 창 → 돌아가기
            await pg.click('#bDexStone'); await pg.wait_for_timeout(200)
            lab = await pg.evaluate("()=>document.getElementById('pClose').textContent")
            await pg.click('#pClose'); await pg.wait_for_timeout(200)
            back = await pg.evaluate("()=>!!document.querySelector('#sheet .dxT')")
            if lab != '돌아가기' or not back: errs.append('강화석 창에서 돌아오기 이상 %s %s' % (lab, back))
            # ◀ 도감 → 목록 스크롤 유지
            await pg.click('#pBack'); await pg.wait_for_timeout(250)
            sc = await pg.evaluate("()=>document.getElementById('sheet').scrollTop")
            if sc < 100: errs.append('목록 스크롤이 처음으로 돌아감 %s' % sc)
            # 처음 보는 캐릭터
            await pg.evaluate("()=>document.querySelector('#sheet .dxC[data-l=\"80\"]').click()"); await pg.wait_for_timeout(250)
            u = await pg.evaluate("()=>({t:document.querySelector('#sheet .dxT').textContent, st:document.querySelectorAll('#sheet .dxStats').length, p:document.querySelectorAll('#sheet .dxP').length, where:[...document.querySelectorAll('#sheet .dxWhere')].map(x=>x.textContent)})")
            print('처음 보는 캐릭터', u)
            if '???' not in u['t'] or u['st'] or u['p']: errs.append('처음 보는 캐릭터가 보임 %s' % u)
            await pg.screenshot(path=OUT + 'dex_unknown.png')
            await pg.click('#pClose'); await pg.wait_for_timeout(200)
            # 동료 고르기 → 도감 버튼 (이로치 켠 30번 계열)
            await pg.click('#bNew'); await pg.wait_for_timeout(300)
            await pg.evaluate("()=>{ const c=document.querySelector('#startGrid .cell[data-l=\"12\"]'); c.scrollIntoView(); c.click(); }"); await pg.wait_for_timeout(150)
            await pg.screenshot(path=OUT + 'dex_start_info.png')
            await pg.click('#bDexInfo'); await pg.wait_for_timeout(250)
            s = await pg.evaluate("()=>({t:document.querySelector('#sheet .dxT').textContent, back:!!document.getElementById('pBack'), picks:document.querySelectorAll('#startGrid .cell.sel').length})")
            print('동료 고르기 → 도감', s)
            if '불꽃공주' not in s['t'] or s['back']: errs.append('동료 고르기 도감 버튼 이상 %s' % s)
            await ctx.close()
        await b.close()
    print('\n'.join(errs) or 'no errors')
asyncio.run(main())
