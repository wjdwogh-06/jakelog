# 저장 망가뜨리기: 기록·판·층 행동·경쟁전 기록·설정을 무작위로 망가뜨린 뒤 켜요.
# 찾는 것: 켜다가 멈춤(오류 창·잡히지 않은 오류) · 이어하기를 누르면 멈춤 · 이상한 값이 그대로 남음(음수 뽑기권 등)
# 사용법: python3 tests/fuzz_save.py [번=60] [씨앗]  → "no errors"
import asyncio, pathlib, random, sys, json
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
GAME = (ROOT / 'index.html').as_uri() + '?test'
N = int(sys.argv[1]) if len(sys.argv) > 1 else 60
rnd = random.Random(int(sys.argv[2]) if len(sys.argv) > 2 else 5)
errs = []
def fail(m):
    if m not in errs: errs.append(m); print('FAIL', m[:300])

WEIRD = [None, True, -1, 0, 1e309, -5, 'x', '', [], {}, [1, 'a'], {'__proto__': {'polluted': 1}}, 'NaN', 2**53, 0.5, '<img src=x onerror=alert(1)>']
def mutate(v, depth=0):
    """JSON 값 하나를 무작위로 망가뜨려요"""
    r = rnd.random()
    if isinstance(v, dict) and v and depth < 4 and r < 0.7:
        k = rnd.choice(list(v.keys())); v = dict(v)
        rr = rnd.random()
        if rr < 0.25: del v[k]
        elif rr < 0.4: v[k] = rnd.choice(WEIRD)
        elif rr < 0.45: v['__proto__'] = {'x': 1}
        else: v[k] = mutate(v[k], depth + 1)
        return v
    if isinstance(v, list) and v and depth < 4 and r < 0.7:
        v = list(v); i = rnd.randrange(len(v))
        rr = rnd.random()
        if rr < 0.2: v.pop(i)
        elif rr < 0.35: v.append(rnd.choice(WEIRD))
        elif rr < 0.45: v = v * 3
        else: v[i] = mutate(v[i], depth + 1)
        return v
    return rnd.choice(WEIRD)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844})
        pg = await ctx.new_page()
        perr = []
        pg.on('pageerror', lambda e: perr.append(str(e)[:200]))
        # 기준 저장 만들기: 판 하나를 몇 층 진행 (기록·판·층 행동이 다 있게)
        await pg.goto(GAME); await pg.wait_for_timeout(500)
        await pg.evaluate("localStorage.clear()"); await pg.evaluate("()=>localStorage.setItem('dotrogue_cfg', JSON.stringify({speed:3,text:'instant',dice:'short'}))")
        await pg.reload(); await pg.wait_for_timeout(500)
        await pg.click('#bNew'); await pg.click('#bGo')
        for i in range(160):
            st = await pg.evaluate("""()=>{ const ov=document.getElementById('ov').classList.contains('on'), q=s=>document.querySelector(s);
              if (ov) { const b=q('#sheet #rSkip')||q('#sheet .pm[data-i]:not(.dead):not(.act)')||q('#sheet #pRelease')||q('#sheet #pClose')||q('#sheet #wLeave')||q('#sheet #cOpen'); if(b){b.click(); return 'sheet';} return 'wait'; }
              const mv=[...document.querySelectorAll('#moves .mv[data-i]')].filter(b=>!b.disabled); if(mv.length){ mv[0].click(); return 'move'; } return 'wait' }""")
            if await pg.evaluate("__dot.run && __dot.run.wave >= 3 && !__dot.run.battleOver && __dot.run.turn >= 1"): break
            await pg.wait_for_timeout(150)
        base = await pg.evaluate("()=>{ const o={}; for (let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); o[k]=localStorage.getItem(k); } return o; }")
        keys = [k for k in base if k.startswith('dotrogue')]
        print('기준 저장 키:', keys)
        boot_fail = 0
        async def boot(data, tag):
            perr.clear()
            await pg.evaluate("(d)=>{ localStorage.clear(); for (const [k,v] of Object.entries(d)) localStorage.setItem(k, v); }", data)
            await pg.reload()
            try: await pg.wait_for_function("()=>(typeof DotSafe !== 'undefined' && DotSafe.ready) || !!document.getElementById('errBox')", timeout=8000)
            except Exception: pass
            s = await pg.evaluate("()=>({ err: !!document.getElementById('errBox') && !document.getElementById('lockBox'), ready: typeof DotSafe !== 'undefined' && !!DotSafe.ready })")
            if perr or s['err'] or not s['ready']: fail(f'켜다가 멈춤 ({tag}): {perr[:2]}'); return False
            return True
        # 1) 기록의 칸마다 모양이 다른 값(글자·숫자·묶음·목록·null)을 넣어 켜 보기 (서명은 게임처럼 다시 맞춰요)
        m0 = json.loads(base['dotrogue_v1'])
        for k in sorted(m0):
            for wv in ['x', 7, {}, [], None]:
                if type(wv) == type(m0[k]): continue
                m = dict(m0); m[k] = wv
                await pg.evaluate("(m)=>{ DotSafe.put('dotrogue_v1', JSON.stringify(m)); }", m)
                d = await pg.evaluate("()=>{ const o={}; for (let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); o[k]=localStorage.getItem(k); } return o; }")
                if not await boot(d, f'기록.{k} = {json.dumps(wv)}'): boot_fail += 1
            await pg.evaluate("(d)=>{ localStorage.clear(); for (const [k,v] of Object.entries(d)) localStorage.setItem(k, v); }", base); await pg.reload(); await pg.wait_for_timeout(300)
        print('칸마다 모양 바꾸기 끝:', len(m0), '칸')
        # 2) 판 저장의 칸마다 모양이 다른 값 → 켜고 이어하기 (망가진 판은 버리거나 한 층 전으로, 멈추면 안 돼요)
        r0 = json.loads(base['dotrogue_run'])
        for k in sorted(r0):
            for wv in ['x', {}, None]:
                if type(wv) == type(r0[k]): continue
                r = dict(r0); r[k] = wv
                await pg.evaluate("(d)=>{ localStorage.clear(); for (const [k,v] of Object.entries(d)) localStorage.setItem(k, v); }", base)
                await pg.evaluate("(r)=>{ DotSafe.put('dotrogue_run', JSON.stringify(r)); }", r)
                d = await pg.evaluate("()=>{ const o={}; for (let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); o[k]=localStorage.getItem(k); } return o; }")
                if not await boot(d, f'판.{k} = {json.dumps(wv)}'): boot_fail += 1; continue
                if await pg.evaluate("!!document.getElementById('bCont') && !document.getElementById('bCont').hidden && document.getElementById('sTitle').classList.contains('on')"):
                    await pg.click('#bCont'); await pg.wait_for_timeout(700)
                    e2 = await pg.evaluate("!!document.getElementById('errBox') && !document.getElementById('lockBox')")
                    if perr or e2: boot_fail += 1; fail(f'이어하기에서 멈춤 (판.{k} = {json.dumps(wv)}): {perr[:2]}')
        print('판 칸마다 모양 바꾸기 끝:', len(r0), '칸')
        for it in range(N):
            # 키 1~3개를 망가뜨려요: JSON 값 바꾸기 / 잘라 먹기 / 통째로 이상한 글자
            data = dict(base)
            for k in rnd.sample(keys, k=min(len(keys), rnd.randint(1, 3))):
                v = data[k]; r = rnd.random()
                try: parsed = json.loads(v)
                except Exception: parsed = None
                if parsed is not None and r < 0.6: data[k] = json.dumps(mutate(parsed))
                elif r < 0.8: data[k] = v[: rnd.randint(0, max(1, len(v) - 1))]
                else: data[k] = rnd.choice(['', 'null', '{', '[]', '"x"', '{"unlocked":5}', '\x00\x01'])
            perr.clear()
            await pg.evaluate("(d)=>{ localStorage.clear(); for (const [k,v] of Object.entries(d)) localStorage.setItem(k, v); }", data)
            await pg.reload()
            try: await pg.wait_for_function("()=>(typeof DotSafe !== 'undefined' && DotSafe.ready) || !!document.getElementById('errBox')", timeout=8000)
            except Exception: pass
            await pg.wait_for_timeout(150)
            s = await pg.evaluate("()=>({ title: document.getElementById('sTitle').classList.contains('on'), err: !!document.getElementById('errBox') && !document.getElementById('lockBox'), ready: !!(typeof DotSafe !== 'undefined' && DotSafe.ready), poll: Object.prototype.polluted })")
            if s['poll'] is not None: fail('프로토타입 오염: 저장 값의 __proto__ 가 전역에 들어감')
            if perr or s['err'] or not s['ready']:
                boot_fail += 1
                if boot_fail <= 4: fail(f'켜다가 멈춤 ({it}번째): {perr[:2]} 오류창={s["err"]} 준비={s["ready"]}')
                continue
            # 이어하기가 있으면 눌러 봐요
            if await pg.evaluate("!!document.getElementById('bCont') && !document.getElementById('bCont').hidden && document.getElementById('sTitle').classList.contains('on')"):
                await pg.click('#bCont'); await pg.wait_for_timeout(900)
                s2 = await pg.evaluate("()=>({ err: !!document.getElementById('errBox') && !document.getElementById('lockBox'), scr: (document.querySelector('.screen.on')||{}).id })")
                if perr or s2['err']:
                    boot_fail += 1
                    if boot_fail <= 6: fail(f'이어하기에서 멈춤 ({it}번째): {perr[:2]} 오류창={s2["err"]} 화면={s2["scr"]}')
            bad = await pg.evaluate("()=>{ const m=__dot.meta, o=[]; for (const [k,v] of Object.entries(m.tickets||{})) if(!Number.isInteger(v)||v<0) o.push('tickets.'+k+'='+v); if(!Number.isInteger(m.shards)||m.shards<0) o.push('shards='+m.shards); if(!Array.isArray(m.unlocked)) o.push('unlocked'); for (const [k,v] of Object.entries(m.stones||{})) if(!Number.isInteger(v)||v<0) o.push('stones'); return o; }")
            if bad: fail('망가진 값이 그대로 남음: ' + ', '.join(bad))
        print(f'{N}번 망가뜨림 · 켜다/이어하다 멈춤 {boot_fail}번')
        await b.close()
    print('\n'.join(errs) or 'no errors')
asyncio.run(main())
