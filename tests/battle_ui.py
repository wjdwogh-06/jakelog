# 브라우저 테스트: 전체화면 · 아래 고르는 칸 · 캐릭터 등장 연출
#  1) 타이틀 전체화면 버튼: 누르면 전체화면, 다시 누르면 끔 · 설정의 '전체화면' 줄도 같게 · 켠 것은 설정(cfg.full)에 남음
#  2) 전투 화면: 아래 고르는 칸(#ctrl) 안에 대사창·기술·버튼, 기술 칸에 속성 색(--tc)
#  3) 등장: 판 첫 층은 상대(빛 속에서)·내 쪽(큐브를 던져서) 둘 다 나오고, 나오기 전에는 안 보임 · 다음 층은 상대만 · 보스는 위에서 떨어짐(drop)
#  4) 경쟁전 끝(서버 없음): 마지막 층도 보상을 고르고 → '1대1 대전 시작' → 이 파티로 연습 상대와 바로
#  5) 엔딩(일반 200층): 화면이 뜨고, 누르면 바로 끝 장면, '계속' → 결과 화면
#  6) 상대 체력 숫자 · 차례 표시(내 차례/상대 차례) · 글자 칸과 겹치는 그림은 줄임(monFit)
# 먼저 python3 build.py. 사용법: python3 tests/battle_ui.py → "no errors"
import os, pathlib, asyncio
from playwright.async_api import async_playwright
_ROOT = pathlib.Path(__file__).resolve().parent.parent
GAME = (_ROOT / 'index.html').as_uri() + '?test'
CHROME = dict(executable_path=os.environ['CHROME']) if os.environ.get('CHROME') else ({'executable_path': '/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {})
errs = []
def check(ok, msg):
    if not ok: errs.append(msg); print('FAIL', msg)
ANIMS = "() => __dot.scene.anims.map(a => a.side + ':' + a.type)"
# 자동으로 다음 층까지 (tests/autoplay.py 와 같은 방식)
DRIVE = """() => {
  if (__dot.run && __dot.run.wave > W0) return 'next';
  if (document.getElementById('evo').classList.contains('on')) { const b=document.getElementById('evoOk'); return b.style.display!=='none'?'evodone':'evo'; }
  if (document.getElementById('ov').classList.contains('on')) {
    const sh=document.getElementById('sheet');
    if (sh.querySelector('[data-r]')) return 'reward';
    if (sh.querySelector('[data-b]')) { document.getElementById('pClose').click(); return 'close'; }
    const pm = [...sh.querySelectorAll('.pm[data-i]')].filter(x=>!x.classList.contains('dead') && !x.classList.contains('dim')); if (pm.length) { pm[0].click(); return 'pick'; }   // 못 고르는 동료(흐림: 못 배움·이미 씀)는 빼고
    const rel=document.getElementById('pRelease'); if(rel){rel.click(); return 'rel';}
    const wl=document.getElementById('wLeave')||document.getElementById('cOpen'); if(wl){wl.click(); return 'special';}
    const gm=document.getElementById('gmbOk'); if(gm){ if(!gm.disabled) gm.click(); return 'gamble'; }
    const cl=document.getElementById('pBack')||document.getElementById('pClose'); if(cl){cl.click(); return 'close';}
    return 'sheet?';
  }
  const mv=[...document.querySelectorAll('#moves .mv[data-i]')].filter(b=>!b.disabled);
  if(!mv.length) return 'wait';
  let best=mv[0],bv=-1; for(const b of mv){const t=b.textContent; let v=+((t.match(/위력 (\\d+)/)||[0,0])[1]); if(v>bv){bv=v;best=b}} best.click(); return 'move';
}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**CHROME, args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 390, 'height': 844})
        pe = []; pg.on('pageerror', lambda e: pe.append(str(e)))
        await pg.goto(GAME); await pg.wait_for_timeout(1000)
        # 1) 전체화면
        check(await pg.is_visible('#bFull'), '타이틀에 전체화면 버튼')
        await pg.click('#bFull'); await pg.wait_for_timeout(400)
        check(await pg.evaluate('!!document.fullscreenElement'), '버튼 → 전체화면')
        check(await pg.evaluate("JSON.parse(localStorage.getItem('dotrogue_cfg') || '{}').full === true"), '켠 것이 설정에 남음')
        check('끄기' in (await pg.get_attribute('#bFull', 'aria-label') or ''), '전체화면일 때 버튼은 끄기')
        await pg.click('#bFull'); await pg.wait_for_timeout(400)
        check(not await pg.evaluate('!!document.fullscreenElement'), '다시 누르면 끔')
        await pg.click('#bSet'); await pg.wait_for_timeout(400)
        await pg.click('#sheet .opt3[data-k=full] button[data-v="1"]'); await pg.wait_for_timeout(400)
        check(await pg.evaluate('!!document.fullscreenElement'), "설정 '전체화면 켬'")
        await pg.click('#sheet .opt3[data-k=full] button[data-v="0"]'); await pg.wait_for_timeout(400)
        check(not await pg.evaluate('!!document.fullscreenElement'), "설정 '전체화면 끔'")
        check(await pg.evaluate("document.querySelector('#sheet .opt3[data-k=full] .on').dataset.v") == '0', '설정 표시가 실제와 같음')
        await pg.click('#pClose'); await pg.wait_for_timeout(300)
        # 2) + 3) 첫 층
        await pg.click('#bNew'); await pg.wait_for_timeout(400)
        await pg.click('#bGo'); await pg.wait_for_timeout(120)
        a = await pg.evaluate(ANIMS)
        check('1:enter' in a or '1:drop' in a, f'첫 층 상대 등장 연출 {a}')
        check('0:enter' in a, f'첫 층 내 캐릭터 등장 연출 {a}')
        check(await pg.evaluate('!!__dot.scene.toss'), '내 캐릭터는 큐브를 던져서 나옴')
        check(await pg.evaluate("document.getElementById('pCard').classList.contains('in') && document.getElementById('eCard').classList.contains('in')"), '정보 칸도 들어오는 연출')
        hid = await pg.evaluate("(() => { const a = __dot.scene.anims.find(x => x.side === 0 && x.type === 'enter'); return a && a.t0 > performance.now() - 5; })()")
        check(hid, '큐브가 날아오는 동안 내 캐릭터는 아직 안 보임(등장 시각이 뒤)')
        await pg.wait_for_selector('#moves button.mv:not(:disabled)', timeout=15000)
        check(await pg.evaluate("!!document.querySelector('#ctrl #dlg') && !!document.querySelector('#ctrl #moves') && !!document.querySelector('#ctrl .acts')"), '아래 고르는 칸에 대사창·기술·버튼')
        check(await pg.evaluate("[...document.querySelectorAll('#moves button.mv')].every(b => b.style.getPropertyValue('--tc'))"), '기술 칸에 속성 색')
        check(await pg.evaluate("getComputedStyle(document.getElementById('ctrl')).backgroundColor") != await pg.evaluate("getComputedStyle(document.getElementById('stage')).backgroundColor"), '전투 화면과 아래 칸 바탕이 다름')
        # 상대 체력 숫자 · 차례 표시(고를 때 내 차례) · 들어오는 연출이 끝나면 'in' 은 빠져요(차례 깜빡임과 안 겹치게)
        check(await pg.evaluate("/^\\d+\\/\\d+$/.test(document.querySelector('#eCard .hpn').textContent.trim())"), '상대 정보 칸에 체력 숫자')
        check(await pg.evaluate("document.getElementById('pCard').dataset.turn === '내 차례' && !document.getElementById('eCard').dataset.turn"), '고를 때 내 차례 표시')
        check(not await pg.evaluate("document.getElementById('pCard').classList.contains('in')"), "들어오는 연출이 끝났는데 'in' 이 남음")
        # 상대 기술이 나갈 때 상대 차례 (연출을 직접 돌려 봐요)
        await pg.evaluate("__dot.battle.playEvents([{ t: 'use', side: 1, move: __dot.E.movesOf(__dot.E.enemyMon(__dot.run))[0], text: '' , silent: 1 }])")
        await pg.wait_for_timeout(150)
        check(await pg.evaluate("document.getElementById('eCard').dataset.turn === '상대 차례' && !document.getElementById('pCard').dataset.turn"), '상대 기술 때 상대 차례 표시')
        await pg.wait_for_timeout(900); await pg.evaluate("__dot.battle.setEnabled(true)")
        # 글자 칸에 가리지 않게: 무대 위 칸과 겹치는 그림은 줄여요 (작은 화면 + 보스)
        await pg.set_viewport_size({'width': 360, 'height': 640}); await pg.wait_for_timeout(400)
        fit = await pg.evaluate("""(()=>{ const st = __dot.motion.stage, p = { x: Math.round(st.W * 0.72), y: Math.round(st.H * 0.57) };
          const s = { size: 96, frames: [Object.assign(document.createElement('canvas'), { width: 96, height: 96 })] }; const c = s.frames[0].getContext('2d'); c.fillRect(8, 4, 80, 88);
          return [__dot.battle.monFit(1, p, s, 0.82), __dot.battle.monFit(1, { x: p.x, y: Math.round(st.H * 0.3) }, s, 0.3)]; })()""")
        check(fit[0] < 1 and fit[0] >= 0.6, f'큰 그림이 칸과 겹치는데 안 줄임/너무 줄임 {fit}')
        check(fit[1] == 1, f'안 겹치는 작은 그림을 줄임 {fit}')
        await pg.set_viewport_size({'width': 390, 'height': 844}); await pg.wait_for_timeout(400)
        # 다음 층: 상대만 새로 나옴 (같은 내 캐릭터는 그대로)
        w0 = await pg.evaluate('__dot.run.wave'); hist = []
        for step in range(2500):
            st = await pg.evaluate(DRIVE.replace('W0', str(w0))); hist.append(st)
            if st == 'next': break
            if hist[-6:] == ['pick'] * 6:   # 고른 동료로 창이 안 닫히면(정보 창 등) 닫기
                await pg.evaluate("(()=>{ const b=document.getElementById('pBack')||document.getElementById('pClose'); if (b) b.click(); })()"); hist.append('closed')
            if await pg.evaluate('__dot.run.over'): break
            if st == 'reward': await pg.evaluate("(()=>{ const r=[...document.querySelectorAll('#sheet [data-r]')]; r[0].click(); })()")
            elif st == 'evodone': await pg.click('#evoOk')
            await pg.wait_for_timeout(60)
        seen = await pg.evaluate("(async () => { const out = new Set(); for (let i = 0; i < 40; i++) { __dot.scene.anims.forEach(a => out.add(a.side + ':' + a.type)); if (__dot.scene.toss) out.add('toss'); await new Promise(r => setTimeout(r, 25)); } return [...out]; })()")
        if await pg.evaluate('__dot.run.wave') > w0:
            check('1:enter' in seen or '1:drop' in seen, f'다음 층 상대 등장 {seen}')
            check('toss' not in seen, f'다음 층에 같은 내 캐릭터는 다시 안 던짐 {seen}')
        else:
            await pg.screenshot(path='/tmp/ui/bu_fail.png')
            check(False, f"2층까지 못 감 (진 판 {await pg.evaluate('__dot.run.over')}, 마지막 상태 {hist[-8:]}, 창 {(await pg.evaluate('document.getElementById(\"sheet\").innerText'))[:120]!r})")
        # 보스: 위에서 떨어짐
        await pg.evaluate("enterMon(1, { drop: true })")
        check('1:drop' in await pg.evaluate(ANIMS), '보스 등장은 떨어지기')
        await pg.wait_for_timeout(900)
        # 4) 경쟁전(서버 없음, 테스트는 2층): 마지막 층도 보상을 고르고 → 끝 화면 '1대1 대전 시작' → 이 파티로 연습 상대와 바로
        await pg.evaluate("()=>{ const c=JSON.parse(localStorage.getItem('dotrogue_cfg')||'{}'); c.speed=3; c.text='instant'; c.dice='short'; localStorage.setItem('dotrogue_cfg', JSON.stringify(c)); }")
        await pg.goto(GAME); await pg.wait_for_timeout(800)
        await pg.evaluate("__dot.E.BAL.ranked.maxWave = 2")
        won = False; lastReward = False
        for attempt in range(6):
            await pg.click('#bRank'); await pg.wait_for_timeout(300)
            await pg.click('#rkPlay'); await pg.wait_for_timeout(300)
            await pg.click('#bGo'); await pg.wait_for_timeout(400)
            if await pg.evaluate("!!document.getElementById('ynYes')"): await pg.click('#ynYes'); await pg.wait_for_timeout(1500)   # 서버 없이 → 연습으로
            for step in range(3000):
                if await pg.evaluate("document.getElementById('sEnd').classList.contains('on')"): break
                if await pg.evaluate("__dot.run && __dot.run.wave === 2 && __dot.run.battleOver && !!document.querySelector('#sheet [data-r]')"): lastReward = True
                st = await pg.evaluate(DRIVE.replace('W0', '99'))
                if st == 'reward': await pg.evaluate("(()=>{ const r=[...document.querySelectorAll('#sheet [data-r]')]; r[0].click(); })()")
                elif st == 'evodone': await pg.click('#evoOk')
                await pg.wait_for_timeout(80)
            if not await pg.evaluate("document.getElementById('sEnd').classList.contains('on')"): break   # 너무 오래 걸림 → 아래에서 실패로
            if not await pg.evaluate("document.getElementById('bRankGo').hidden"): won = True; break
            await pg.click('#bHome'); await pg.wait_for_timeout(300)
        check(won, '경쟁전 2층을 못 깸')
        if won:
            check(lastReward, '경쟁전 마지막 층에서 보상을 고르지 않고 끝남')
            await pg.click('#bRankGo')
            await pg.wait_for_selector('.vsBox', timeout=8000)
            check('연습' in await pg.evaluate("document.querySelector('.vsBox').textContent"), '서버가 없으면 연습 대전으로 바로')
            await pg.wait_for_timeout(2600)
            check(await pg.evaluate("document.getElementById('sBattle').classList.contains('on') && document.getElementById('sBattle').classList.contains('pvp')"), '1대1 대전 화면')
        # 5) 엔딩(일반 200층): 글 → 밤하늘·동료 → '끝' · 누르면 바로 끝 장면 · '계속' → 결과 화면
        await pg.evaluate("""(()=>{ const r = __dot.run; const L = __dot.LINE_LIST.find(x => x.kind === 'L'); r.enemy = [{ formId: L.forms[L.forms.length - 1].id, shiny: 0 }];
          window.__ed = 0; playEnding(r).then(() => { window.__ed = 1; show('sEnd'); }); })()""")
        await pg.wait_for_timeout(700)
        check(await pg.evaluate("document.getElementById('sEnding').classList.contains('on')"), '엔딩 화면')
        check('쓰러졌다' in await pg.inner_text('#edText'), '엔딩 첫 글')
        check(not await pg.evaluate("document.getElementById('edGo').classList.contains('on')"), "엔딩 처음부터 '계속'이 보임")
        await pg.mouse.click(195, 400); await pg.wait_for_timeout(400)
        check(await pg.evaluate("document.getElementById('edGo').classList.contains('on') && document.getElementById('edEnd').classList.contains('on')"), '누르면 바로 끝 장면')
        await pg.click('#edGo'); await pg.wait_for_timeout(400)
        check(await pg.evaluate("window.__ed === 1 && document.getElementById('sEnd').classList.contains('on')"), "'계속' → 결과 화면")
        check(not pe, f'페이지 오류 {pe[:3]}')
        await b.close()
asyncio.run(main())
print('no errors' if not errs else f'{len(errs)} errors')
