# 브라우저 테스트 (Playwright). 먼저 python3 build.py 로 index.html 을 만든 뒤 실행.
# 크롬 경로가 다르면 환경변수 CHROME 으로 지정. 스크린샷은 tests/out/ 에 저장됨.
import os, pathlib
_ROOT = pathlib.Path(__file__).resolve().parent.parent
GAME = (_ROOT / 'index.html').as_uri() + '?test'
OUT = str(_ROOT / 'tests' / 'out') + '/'
os.makedirs(OUT, exist_ok=True)
CHROME = dict(executable_path=os.environ['CHROME']) if os.environ.get('CHROME') else ({'executable_path': '/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {})
import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**CHROME, args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
        pg = await b.new_page(viewport={'width':390,'height':844}, device_scale_factor=2)
        errs=[]
        pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)+' '+str(getattr(e,'stack',''))))
        pg.on('console', lambda m: errs.append('CONSOLE '+m.text) if m.type=='error' and 'TUNNEL' not in m.text else None)
        await pg.goto(GAME); await pg.wait_for_timeout(700)
        await pg.screenshot(path=OUT+'v_title.png')
        await pg.click('#bNew'); await pg.wait_for_timeout(400)
        await pg.screenshot(path=OUT+'v_start.png')
        await pg.click('#bGo'); await pg.wait_for_timeout(2600)
        await pg.screenshot(path=OUT+'v_battle.png')
        # one attack, capture mid-animation
        await pg.evaluate("document.querySelector('#moves .mv[data-i=\"1\"]').click()")
        await pg.wait_for_timeout(1500)
        await pg.screenshot(path=OUT+'v_attack.png')
        shots=set(); same=0; last_st=None
        for step in range(900):
            st = await pg.evaluate("""() => {
              const on = id => document.getElementById(id).classList.contains('on');
              if (on('sEnd')) return 'end';
              if (document.getElementById('evo').classList.contains('on')) { const b=document.getElementById('evoOk'); return b.style.display!=='none'?'evodone':'evo'; }
              if (document.getElementById('ov').classList.contains('on')) {
                 const sh=document.getElementById('sheet');
                 if (sh.querySelector('[data-r]')) return 'reward';
                 if (sh.querySelector('[data-b]')) { const b=[...sh.querySelectorAll('[data-b]')].find(x=>!x.disabled); if(b){b.click(); return 'throw';} document.getElementById('pClose').click(); return 'close'; }
                 // 기절 안 한 동료 중 무작위 (선두 포함: 회복 도구 대상은 선두일 수도, 체력이 가득한 동료는 거절돼요)
                 const pm = [...sh.querySelectorAll('.pm[data-i]')].filter(x=>!x.classList.contains('dead'));
                 if (pm.length) { pm[Math.floor(Math.random()*pm.length)].click(); return 'pick'; }
                 const pm2 = sh.querySelector('.pm[data-i]'); if (pm2) { pm2.click(); return 'pick2'; }
                 const rel=document.getElementById('pRelease'); if(rel){rel.click(); return 'rel';}
                 const wl=document.getElementById('wLeave')||document.getElementById('cOpen'); if(wl){wl.click(); return 'special';}
                 const gm=document.getElementById('gmbOk'); if(gm){ if(!gm.disabled) gm.click(); return 'gamble'; }   // 도박 주사위 결과
                 const cl=document.getElementById('pBack')||document.getElementById('pClose'); if(cl){cl.click(); return 'close';}
                 return 'sheet?';
              }
              const mv=[...document.querySelectorAll('#moves .mv[data-i]')].filter(b=>!b.disabled);
              if(!mv.length) return 'wait';
              const r=parseFloat(document.querySelector('#eCard .bar i').style.width)/100;
              if(!document.getElementById('bBag').disabled && r<0.45 && Math.random()<0.6){document.getElementById('bBag').click();return 'bag';}
              let best=mv[0],bv=-1; for(const b of mv){const t=b.textContent; let v=+((t.match(/위력 (\\d+)/)||[0,0])[1]); if(t.includes('유리'))v*=1.5; if(t.includes('불리'))v*=.7; if(v>bv){bv=v;best=b}} best.click(); return 'move';
            }""")
            if st=='reward':
                if 'reward' not in shots: await pg.wait_for_timeout(500); await pg.screenshot(path=OUT+'v_reward.png'); shots.add('reward')
                await pg.evaluate("(()=>{ const r=[...document.querySelectorAll('#sheet [data-r]')]; r[Math.floor(Math.random()*r.length)].click(); })()")   # 보상은 무작위로
            elif st=='evodone':
                if 'evo' not in shots: await pg.screenshot(path=OUT+'v_evo.png'); shots.add('evo')
                await pg.click('#evoOk')
            elif st=='bag' and 'bag' not in shots:
                await pg.wait_for_timeout(300); await pg.screenshot(path=OUT+'v_bag.png'); shots.add('bag')
            elif st=='end': break
            # 같은 시트에서 계속 같은 걸 누르면 멈춘 것: 무엇이 떠 있는지 남겨요
            same = same + 1 if st == last_st and st in ('pick', 'pick2', 'close', 'sheet?') else 0; last_st = st
            if same and same % 8 == 0:   # 아무도 못 받는 대상 고르기(예: 못 배우는 기술 노트)면 사람처럼 '돌아가기'
                await pg.evaluate("(()=>{ const b=document.getElementById('pBack')||document.getElementById('pClose'); if (b) b.click(); })()")
            if same == 40:
                info = await pg.evaluate("({ h: document.getElementById('sheet').innerText.slice(0, 300), w: __dot.run && __dot.run.wave, bo: __dot.run && __dot.run.battleOver, ns: __dot.run && __dot.run.needSwitch, act: __dot.run && __dot.run.active, hp: __dot.run && __dot.run.party.map(m => m.hp), pc: !!(__dot.run && __dot.run.pendingCatch), q: __dot.run && (__dot.run.caughtQ || []).length })")
                await pg.screenshot(path=OUT+'v_stuck.png'); errs.append(f'멈춤: {st} 를 40번 {info}')
            if step==1: await pg.evaluate("document.getElementById('bSpeed').click();document.getElementById('bSpeed').click()")
            await pg.wait_for_timeout(110)
        await pg.screenshot(path=OUT+'v_end.png')
        print(st, await pg.evaluate("document.getElementById('hWave').textContent"), shots)
        # 보통으로 한 판: 층마다 '층 저장 + 행동 기록'으로 다시 돌린 판이 화면의 판과 같아야 해요 (다르면 화면이 판을 몰래 바꾼 버그)
        v = await pg.evaluate("__dot.verify")
        print('기록 대조', v)
        if v['bad']:
            pair = v.get('pair')
            if pair:
                import json as _j
                ra, rb = _j.loads(pair[0]), _j.loads(pair[1])
                def dd(x, y, path=''):
                    if type(x) != type(y): return [f'{path}: {str(x)[:80]} ≠ {str(y)[:80]}']
                    if isinstance(x, dict): return sum((dd(x.get(k), y.get(k), path + '.' + k) for k in sorted(set(x) | set(y))), [])
                    if isinstance(x, list): return (sum((dd(p, q, f'{path}[{i}]') for i, (p, q) in enumerate(zip(x, y))), []) + ([f'{path}: 길이 {len(x)}≠{len(y)}'] if len(x) != len(y) else []))
                    return [] if x == y else [f'{path}: {x} ≠ {y}']
                print('다른 곳(화면 판 ≠ 다시 돌린 판):', dd(ra, rb)[:12]); print('그 층 행동:', str(pair[2])[:600])
                v.pop('pair', None)
            errs.append(f'기록 대조가 다름: {v}')
        if v['n'] < 1: errs.append(f'기록 대조를 안 함: {v}')
        print('\n'.join(errs) or 'no errors')
        await b.close()
asyncio.run(main())
