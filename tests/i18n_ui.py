# 다른 언어로 켰을 때 화면에 한국어가 남는 곳 찾기 (Playwright).
#   LANG=zz python3 tests/i18n_ui.py   → 시험용 가짜 번역(node tools/i18n.js pseudo 로 만든 i18n/zz.json)으로 번역이 안 닿는 코드 찾기
#   LANG=en python3 tests/i18n_ui.py   → 실제 번역에서 빠진 글 찾기 + 스크린샷(tests/out/i18n_<언어>_*.png)
# 로비 화면들(상점·도감·지도·방법·설정·뽑기·경쟁전) → 새 판 → 전투·보상 여러 층 → 끝. 화면에 보이는 글·aria-label 에 한글이 있으면 모아요.
import os, pathlib, json, sys
_ROOT = pathlib.Path(__file__).resolve().parent.parent
LANG = os.environ.get('LANG_T') or os.environ.get('LANG', 'zz')
if '.' in LANG or '_' in LANG: LANG = 'zz'   # 셸의 LANG=en_US.UTF-8 같은 값이면 시험용
GAME = (_ROOT / 'index.html').as_uri() + '?test&lang=' + LANG
OUT = str(_ROOT / 'tests' / 'out') + '/'
os.makedirs(OUT, exist_ok=True)
STEPS = int(sys.argv[1]) if len(sys.argv) > 1 else 500
CHROME = dict(executable_path=os.environ['CHROME']) if os.environ.get('CHROME') else ({'executable_path': '/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {})
import asyncio
from playwright.async_api import async_playwright

SCAN = """(where) => {
  const H = /[가-힣]/, out = window.__ko || (window.__ko = {});
  const path = el => { const a = []; for (let e = el; e && e !== document.body && a.length < 4; e = e.parentElement) a.unshift(e.id ? '#' + e.id : e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : e.tagName.toLowerCase()); return a.join('>'); };
  const w = document.createTreeWalker(document.body, 4);
  while (w.nextNode()) { const n = w.currentNode, p = n.parentElement; if (!p || p.closest('script,style,#errBox') || !H.test(n.nodeValue)) continue;
    const st = getComputedStyle(p); if (st.display === 'none' || st.visibility === 'hidden') continue;
    const k = n.nodeValue.trim().slice(0, 80); if (!out[k]) out[k] = where + ' ' + path(p); }
  for (const el of document.querySelectorAll('[aria-label],[title],[placeholder],[alt]')) for (const a of ['aria-label', 'title', 'placeholder', 'alt']) { const v = el.getAttribute(a); if (v && H.test(v) && !out[v]) out[v] = where + ' @' + a + ' ' + path(el); }
  return Object.keys(out).length;
}"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**CHROME, args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
        pg = await b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        errs = []
        pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e) + ' ' + str(getattr(e, 'stack', ''))[:300]))
        pg.on('console', lambda m: errs.append('CONSOLE ' + m.text) if m.type == 'error' and 'TUNNEL' not in m.text and 'ERR_' not in m.text else None)
        # 잠깐 떴다 사라지는 글(알림·대사)도: 새로 붙는 글을 지켜봐요
        await pg.add_init_script("""document.addEventListener('DOMContentLoaded', () => { const H = /[가-힣]/; window.__koLive = {};
          new MutationObserver(ms => { for (const m of ms) { const ns = m.type === 'characterData' ? [m.target] : [...m.addedNodes]; for (const n of ns) { const t = n.nodeType === 3 ? n.nodeValue : n.nodeType === 1 && !n.closest('script,style,#errBox') ? n.textContent : ''; if (t && H.test(t)) { const k = t.trim().slice(0, 80); if (!window.__koLive[k]) window.__koLive[k] = (n.parentElement || n).id || ((n.parentElement || n).className || '') + ''; } } } }).observe(document.body, { childList: true, subtree: true, characterData: true }); });""")
        await pg.goto(GAME); await pg.wait_for_timeout(900)
        lang = await pg.evaluate("I18N.lang")
        if lang != LANG: errs.append(f'언어가 {LANG} 가 아니라 {lang}')
        async def scan(where, shot=None):
            await pg.wait_for_timeout(250)
            await pg.evaluate(SCAN, where)
            if shot: await pg.screenshot(path=OUT + f'i18n_{LANG}_{shot}.png')
        async def click(sel, wait=450):
            ok = await pg.evaluate("s => { const e = document.querySelector(s); if (!e || e.disabled || e.offsetParent === null) return false; e.click(); return true; }", sel)
            if ok: await pg.wait_for_timeout(wait)
            return ok
        async def back():
            for s in ['#pBack', '#pClose', '#sheetBack', '#bBack1', '#bBack2', '#rkBack']:
                if await click(s, 350): return
        await scan('title', 'title')
        # 로비 화면들
        for sel, name in [('#bShop', 'shop'), ('#bDex', 'dex'), ('#bMap0', 'map'), ('#bHow', 'how'), ('#bGacha', 'gacha'), ('#bRank', 'rank'), ('#tSet', 'settings'), ('#bSet', 'settings')]:
            if await click(sel, 600):
                await scan(name, name)
                if name == 'dex':   # 도감 몇 칸 열어 보기
                    for i in range(3):
                        if await click(f'.dxGrid button:nth-child({1 + i * 7})', 400): await scan('dex-entry', f'dex{i}'); await back()
                if name == 'rank':
                    for s2 in ['#rkTiers', '#rkTop']:
                        if await click(s2, 500): await scan('rank-' + s2, 'rank' + s2[3:]); await back()
                if name == 'gacha' and await click('#gOdds', 400): await scan('gacha-odds', 'odds'); await back()
                await back(); await pg.wait_for_timeout(300)
        # 새 판
        await click('#bNew', 500); await scan('start', 'start')
        await click('#bGo', 2600); await scan('battle', 'battle')
        for s2, name in [('#bInfo', 'info'), ('#bParty', 'party'), ('#bBag', 'bag'), ('#bDice', 'dice'), ('#bMap', 'mapb'), ('#bSnd', 'setb')]:
            if await click(s2, 500): await scan(name, name); await back(); await click('#pClose', 300)
        shots = set()
        for step in range(STEPS):
            st = await pg.evaluate("""() => {
              const on = id => document.getElementById(id) && document.getElementById(id).classList.contains('on');
              if (on('sEnd')) return 'end';
              if (document.getElementById('evo').classList.contains('on')) { const b = document.getElementById('evoOk'); return b.style.display !== 'none' ? 'evodone' : 'evo'; }
              if (on('ov')) {
                const sh = document.getElementById('sheet');
                if (sh.querySelector('[data-r]')) return 'reward';
                if (sh.querySelector('[data-b]')) { const b = [...sh.querySelectorAll('[data-b]')].find(x => !x.disabled); if (b) { b.click(); return 'throw'; } document.getElementById('pClose').click(); return 'close'; }
                const pm = [...sh.querySelectorAll('.pm[data-i]')].filter(x => !x.classList.contains('dead') && !x.classList.contains('dim'));
                if (pm.length) { pm[Math.floor(Math.random() * pm.length)].click(); return 'pick'; }
                const pm2 = sh.querySelector('.pm[data-i]'); if (pm2) { pm2.click(); return 'pick2'; }
                const rel = document.getElementById('pRelease'); if (rel) { rel.click(); return 'rel'; }
                const wl = document.getElementById('wLeave') || document.getElementById('cOpen'); if (wl) { wl.click(); return 'special'; }
                const gm = document.getElementById('gmbOk'); if (gm) { if (!gm.disabled) gm.click(); return 'gamble'; }
                const cl = document.getElementById('pBack') || document.getElementById('pClose'); if (cl) { cl.click(); return 'close'; }
                const any = sh.querySelector('button:not([disabled])'); if (any) { any.click(); return 'any'; }
                return 'sheet?';
              }
              const mv = [...document.querySelectorAll('#moves .mv[data-i]')].filter(b => !b.disabled);
              if (!mv.length) return 'wait';
              const r = parseFloat(document.querySelector('#eCard .bar i').style.width) / 100;
              if (!document.getElementById('bBag').disabled && r < 0.45 && Math.random() < 0.5) { document.getElementById('bBag').click(); return 'bag'; }
              mv[Math.floor(Math.random() * mv.length)].click(); return 'move';
            }""")
            if st in ('reward', 'evodone', 'throw', 'pick', 'special', 'gamble', 'rel') and st not in shots:
                await scan(st, st); shots.add(st)
            elif step % 25 == 0: await scan('step%d' % step)
            if st == 'reward':
                await pg.evaluate("(() => { const r = [...document.querySelectorAll('#sheet [data-r]')]; r[Math.floor(Math.random() * r.length)].click(); })()")
            elif st == 'evodone': await pg.click('#evoOk')
            elif st == 'end': break
            if step == 1: await pg.evaluate("document.getElementById('bSpeed').click();document.getElementById('bSpeed').click()")
            await pg.wait_for_timeout(110)
        await scan('end', 'end')
        ko = await pg.evaluate("window.__ko || {}")
        live = await pg.evaluate("window.__koLive || {}")
        miss = await pg.evaluate("[...I18N.missing.keys()]")
        wave = await pg.evaluate("document.getElementById('hWave').textContent")
        print(f'[{LANG}] {wave}층 · 화면에 남은 한글 {len(ko)} · 잠깐 뜬 한글 {len(live)} · 번역 없는 키 {len(miss)}')
        for k, v in list(ko.items())[:80]: print('  화면:', json.dumps(k, ensure_ascii=False), '←', v)
        for k, v in [x for x in live.items() if x[0] not in ko][:60]: print('  잠깐:', json.dumps(k, ensure_ascii=False), '←', v)
        for k in miss[:60]: print('  키:', json.dumps(k, ensure_ascii=False)[:120])
        json.dump({'screen': ko, 'live': live, 'missing': miss}, open(OUT + f'i18n_{LANG}.json', 'w'), ensure_ascii=False, indent=0)
        print('\n'.join(errs) or 'no errors')
        await b.close()
asyncio.run(main())
