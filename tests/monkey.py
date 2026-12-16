# 화면 몽키 테스트: 아무 버튼이나 마구 누르고(연타 포함), 뒤로 가기·가로 돌리기·아무 때나 새로고침(앱 강제 종료)을 섞어요.
# 찾는 것: 오류 · 멈춤(누를 게 없는 채로 오래) · 기록 장부/기록 대조 어긋남(화면이 몰래 값을 바꾼 버그) · 오류 기록의 버그·조작 표시 · 음수 뽑기권/강화석
# 사용법: python3 tests/monkey.py [걸음=500] [씨앗=1]  → "no errors"
import asyncio, pathlib, random, sys, json
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
GAME = (ROOT / 'index.html').as_uri() + '?test'
OUT = ROOT / 'tests' / 'out'; OUT.mkdir(exist_ok=True)
STEPS = int(sys.argv[1]) if len(sys.argv) > 1 else 500
SEED = int(sys.argv[2]) if len(sys.argv) > 2 else 1
rnd = random.Random(SEED)
errs = []
def fail(m):
    if m not in errs: errs.append(m); print('FAIL', m[:300])

# 보이고 눌리는 것들 (가려진 것은 빼요): [선택자, 이름]
TARGETS = r"""()=>{
  const out=[], seen=new Set();
  for (const el of document.querySelectorAll('button, [data-i], [data-r], [data-b], [data-k], [data-m], [data-s], .pm, .opt, .th, .gfB, canvas#gfCv, .dxC, .cell, .md, .rwi, .mv')) {
    if (seen.has(el)) continue; seen.add(el);
    if (el.disabled || el.closest('[hidden]')) continue;
    const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
    const cx = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), cy = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
    const top = document.elementFromPoint(cx, cy); if (!top || !(top === el || el.contains(top) || top.contains(el))) continue;
    out.push([cx, cy, (el.id || el.className || el.tagName).toString().slice(0, 30)]);
  }
  return out; }"""
STATE = r"""()=>{ const m=__dot.meta, bad=[];
  for (const [k,v] of Object.entries(m.tickets||{})) if(!Number.isInteger(v)||v<0) bad.push('tickets.'+k+'='+v);
  for (const [k,v] of Object.entries(m.stones||{})) if(!Number.isInteger(v)||v<0) bad.push('stones.'+k+'='+v);
  if(!Number.isInteger(m.shards)||m.shards<0) bad.push('shards='+m.shards);
  const log = DotSafe.logText ? DotSafe.logText() : '';
  return { bad, ledger: __dot.ledgerBad, verify: __dot.verify, screen: (document.querySelector('.screen.on')||{}).id, ov: document.getElementById('ov').classList.contains('on'),
    tamper: (log.match(/\[tamper\][^\n]*/g)||[]).slice(-3), bug: (log.match(/\[bug\][^\n]*/g)||[]).slice(-3), errBox: !!document.getElementById('errBox') && !document.getElementById('lockBox') }; }"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844})
        pg = await ctx.new_page()
        def onerr(e): fail('PAGEERR ' + str(e)[:200] + ' @ ' + ' | '.join(l.strip() for l in (getattr(e, 'stack', '') or '').split('\n')[1:4])[:300])
        pg.on('pageerror', onerr)
        await pg.goto(GAME); await pg.wait_for_timeout(500)
        await pg.evaluate("localStorage.clear()")
        # 화면을 더 많이 보도록: 뽑기권·강화석을 조금 (장부를 통해서), 빠르게
        await pg.evaluate("()=>{ const c={speed:3,text:'instant',dice:'short'}; localStorage.setItem('dotrogue_cfg', JSON.stringify(c)); }")
        await pg.reload(); await pg.wait_for_timeout(600)
        await pg.evaluate("()=>__dot.metaEdit(m=>{ m.tickets.t1=30; m.tickets.t10=3; for (const L of __dot.LINE_LIST.slice(0,8)) m.stones[L.id]=120; m.rank={pts:900,w:5,l:3,d:0}; })")
        idle, screens, kinds = 0, {}, {}
        for step in range(STEPS):
            r = rnd.random()
            try:
                if r < 0.03:
                    await pg.reload(); await pg.wait_for_timeout(500); kinds['reload'] = kinds.get('reload', 0) + 1
                elif r < 0.06:
                    await pg.evaluate("history.back()"); kinds['back'] = kinds.get('back', 0) + 1
                    await pg.wait_for_timeout(120)
                    if 'index.html' not in pg.url: await pg.goto(GAME); await pg.wait_for_timeout(500)   # 첫 화면에서 뒤로 = 앱 닫기 → 다시 켜요
                elif r < 0.07:
                    await pg.evaluate("document.fullscreenElement ? document.exitFullscreen() : 0"); await pg.wait_for_timeout(80)   # 전체화면 버튼을 눌렀으면 (테스트 브라우저는 전체화면 창 크기를 못 바꿔요)
                    await pg.set_viewport_size({'width': 844, 'height': 390}); await pg.wait_for_timeout(150); await pg.set_viewport_size({'width': 390, 'height': 844}); kinds['rotate'] = kinds.get('rotate', 0) + 1
                else:
                    if rnd.random() < 0.15: await pg.evaluate("(()=>{ const s=document.getElementById('sheet'); if (s) s.scrollTop += 300 + Math.random()*600; })()")   # 긴 시트는 사람처럼 내려 봐요
                    t = await pg.evaluate(TARGETS)
                    if not t and await pg.evaluate("document.getElementById('ov').classList.contains('on')"):
                        await pg.evaluate("(()=>{ const s=document.getElementById('sheet'); if (s) s.scrollTop = s.scrollHeight; })()"); t = await pg.evaluate(TARGETS)
                        if not t: await pg.mouse.click(195, 20)   # 시트 바깥(위쪽)을 눌러 닫기
                    if not t:
                        idle += 1
                        if idle > 40:
                            await pg.screenshot(path=str(OUT / f'monkey_stuck_{SEED}.png'))
                            st = await pg.evaluate(STATE)
                            fail(f'멈춤: 누를 게 없음 (화면 {st["screen"]}, 시트 {st["ov"]})'); idle = 0
                            await pg.reload(); await pg.wait_for_timeout(500)
                    else:
                        idle = 0
                        x, y, nm = rnd.choice(t)
                        await pg.mouse.click(x, y)
                        if rnd.random() < 0.15: await pg.mouse.click(x, y); kinds['double'] = kinds.get('double', 0) + 1   # 연타
                        kinds[nm] = kinds.get(nm, 0) + 1
                await pg.wait_for_timeout(rnd.choice([30, 60, 120, 250]))
                if step % 10 == 0:
                    st = await pg.evaluate(STATE)
                    screens[st['screen']] = screens.get(st['screen'], 0) + 1
                    if st['bad']: fail('음수·이상한 값: ' + ', '.join(st['bad']))
                    if st['ledger']: fail(f'기록 장부가 어긋남 {st["ledger"]}번 (정해진 곳이 아닌 데서 강화석·뽑기권·해금이 바뀜)')
                    if st['verify']['bad']: fail(f'기록 대조가 어긋남: {st["verify"]}')
                    for t2 in st['tamper']: fail('조작 표시(정상 플레이인데): ' + t2)
                    for t2 in st['bug']: fail('버그 기록: ' + t2)
                    if st['errBox']: fail('오류 창이 뜸'); await pg.screenshot(path=str(OUT / f'monkey_err_{SEED}_{step}.png')); await pg.reload(); await pg.wait_for_timeout(500)
            except Exception as e:
                if 'Target closed' in str(e) or 'Execution context was destroyed' in str(e) or 'navigation' in str(e).lower() or '__dot is not defined' in str(e): await pg.wait_for_timeout(300); continue   # 다시 켜지는 중
                try: loaded = 'index.html' in pg.url and await pg.evaluate("!!document.getElementById('ov')")
                except Exception: loaded = False
                if not loaded: await pg.goto(GAME); await pg.wait_for_timeout(500); continue   # 게임 페이지가 아닐 때(닫혔다 켜지는 중)
                fail('테스트 동작 오류: ' + str(e)[:160])
        print('화면별', screens)
        print('누른 것 상위', sorted(kinds.items(), key=lambda kv: -kv[1])[:14])
        await b.close()
    print('\n'.join(errs) or 'no errors')
asyncio.run(main())
