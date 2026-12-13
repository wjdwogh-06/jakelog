# 브라우저 테스트: 캐릭터 동작이 실제 게임 전투 화면에 다 나오는지
#  1) 그림이 있는 모든 캐릭터: 리그·대기 36장·동작 5개(공격·기술·맞기·쓰러짐·승리)가 만들어지고 빈 그림이 아닌지
#  2) 내 쪽·상대 쪽에 세워 동작을 걸고 전투 캔버스에 그려서, 동작 중 화면이 대기 화면과 달라지는지 (= 실제로 동작 프레임이 그려짐)
#  3) 자동 전투를 몇 층 하면서 실제로 공격·기술·맞기 동작이 불렸는지
#  4) 그 판의 행동 기록으로 다시 돌린 판이 화면의 판과 똑같은지 (화면이 판을 몰래 고치지 않는지)
# 결과 그림: tests/out/motions_attack.png (모든 캐릭터의 공격 순간을 전투 화면에서 잘라 모음)
# 먼저 python3 build.py. 사용법: python3 tests/motions.py → "no errors"
import os, pathlib, asyncio, base64
from playwright.async_api import async_playwright
_ROOT = pathlib.Path(__file__).resolve().parent.parent
GAME = (_ROOT / 'index.html').as_uri() + '?test'
OUT = str(_ROOT / 'tests' / 'out') + '/'
os.makedirs(OUT, exist_ok=True)
CHROME = dict(executable_path=os.environ['CHROME']) if os.environ.get('CHROME') else ({'executable_path': '/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {})
errs = []
CHECK = r"""async () => {
  const T = __dot.motion, F = __dot.FORMS, sc = __dot.scene, cv = document.getElementById('cv'), g = cv.getContext('2d');
  const ids = Object.keys(F).filter(id => F[id].img), bad = [], NAMES = ['attack', 'cast', 'hit', 'faint', 'win'];
  const sig = () => { const d = g.getImageData(0, 0, cv.width, cv.height).data; let h = 0; for (let i = 0; i < d.length; i += 4) h = (Math.imul(h, 31) + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0; return h; };
  sc.fx = []; sc.floats = []; sc.anims = []; sc.shake = sc.flash = sc.wipe = sc.warn = null;
  const K = T.stage.K, sheet = document.createElement('canvas'), cols = 14, cell = 120;
  sheet.width = cols * cell; sheet.height = Math.ceil(ids.length / cols) * cell;
  const sg = sheet.getContext('2d'); sg.fillStyle = '#1b1726'; sg.fillRect(0, 0, sheet.width, sheet.height);
  let tested = 0;
  for (const [n, id] of ids.entries()) {
    const R = T.rigFor(id, false);
    if (!R) { bad.push(id + ': 리그 없음'); continue; }
    for (let i = 0; i < T.IDLE_LEN; i++) if (!T.rigIdle(R, i)) bad.push(id + ': 대기 ' + i);
    const mana = (F[id].types || []).filter(t => t !== 'normal')[0] || 'normal';
    for (const nm of NAMES) {
      const M = T.rigMotion(R, nm, nm === 'attack' || nm === 'cast' ? mana : undefined);
      if (!M || !M.frames.length) { bad.push(`${id}: ${nm} 프레임 없음`); continue; }
      if (!M.frames.some(c => c.width > 1 && c.height > 1)) bad.push(`${id}: ${nm} 빈 그림`);
    }
    for (const side of [0, 1]) {
      if (side) { sc.enemy = id; sc.ev = true; } else { sc.player = id; sc.pv = true; }
      for (const nm of NAMES) {
        sc.motion = {};
        if (!T.playMotion(side, nm, nm === 'attack' || nm === 'cast' ? mana : undefined)) { bad.push(`${id}: ${side ? '상대' : '내'} 쪽 ${nm} 동작이 안 걸림`); continue; }
        const mo = sc.motion[side], step = mo.ms / (window.__dot.speed || 1);
        T.drawScene(mo.t0 - 5); const idle = sig();
        const k = nm === 'faint' ? 3 : nm === 'win' ? 2 : Math.max(1, Math.min(mo.n - 2, (T.rigMotion(R, nm, nm === 'attack' || nm === 'cast' ? mana : undefined).hit || 3)));
        T.drawScene(mo.t0 + (k + 0.5) * step); const mid = sig();
        if (mid === idle) bad.push(`${id}: ${side ? '상대' : '내'} 쪽 ${nm} 중에도 화면이 대기 때와 같음`);
        if (side === 0 && nm === 'attack') {   // 모아 보기: 내 쪽 공격 순간
          const b = sc.monBox && sc.monBox[0];
          if (b) { const w = b.w * 1.7 * K, x = (b.x - b.w * 0.85) * K, y = (b.y - b.w * 0.95) * K; sg.drawImage(cv, x, y, w, w, (n % cols) * cell, Math.floor(n / cols) * cell, cell, cell); }
        }
        tested++;
      }
      sc.motion = {};
    }
  }
  return { n: ids.length, tested, bad: bad.slice(0, 40), nbad: bad.length, sheet: sheet.toDataURL() };
}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**CHROME, args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=1)
        pe = []; pg.on('pageerror', lambda e: pe.append(str(e)))
        await pg.goto(GAME); await pg.wait_for_timeout(600)
        await pg.click('#bNew'); await pg.wait_for_timeout(300); await pg.click('#bGo'); await pg.wait_for_timeout(1500)
        # 3) 실제 전투 몇 층: 동작이 불리는지 + 4) 행동 기록 비교
        diffs = []
        for step in range(500):
            st = await pg.evaluate("""() => {
              const on = id => document.getElementById(id).classList.contains('on');
              if (on('sEnd')) return 'end';
              const d = document.getElementById('dLay'); if (d && d.classList.contains('on')) { d.click(); return 'dice'; }
              if (document.getElementById('evo').classList.contains('on')) { const b = document.getElementById('evoOk'); if (b.style.display !== 'none') b.click(); return 'evo'; }
              if (document.getElementById('ov').classList.contains('on')) {
                const sh = document.getElementById('sheet');
                const r = sh.querySelector('[data-r]'); if (r) { r.click(); return 'reward'; }
                const pm = sh.querySelector('.pm[data-i]:not(.dead)'); if (pm) { pm.click(); return 'pick'; }
                const o = sh.querySelector('.opt'); if (o) { o.click(); return 'opt'; }
                const any = sh.querySelector('#pRelease, #cYes, [data-l], #pClose, #rSkip'); if (any) { any.click(); return 'btn'; }
                return 'sheet';
              }
              const mv = [...document.querySelectorAll('#moves .mv[data-i]')].filter(b => !b.disabled);
              if (mv.length) { mv[Math.floor(Math.random() * mv.length)].click(); return 'move'; }
              const dl = document.getElementById('dlg'); if (dl) dl.click();
              return 'wait';
            }""")
            if step % 25 == 24:
                d = await pg.evaluate("(() => { const r = __dot.run; if (!r || !r.rec) return 'no-rec'; return __dot.E.runDiff(r, __dot.E.replayRun(r.recStart, r.rec)) || ''; })()")
                if d: diffs.append(f'{step}:{d}')
            if st == 'end' or (await pg.evaluate("__dot.run ? __dot.run.wave : 0")) >= 6: break
            await pg.wait_for_timeout(120)
        seen = await pg.evaluate("Object.keys(__dot.motionSeen)")
        wave = await pg.evaluate("__dot.run ? __dot.run.wave : 0")
        kinds = {k.split(':')[1] for k in seen}
        if not {'attack', 'hit'} <= kinds: errs.append(f'실제 전투에서 불린 동작이 모자람: {sorted(kinds)} ({wave}층)')
        if diffs: errs.append('행동 기록으로 다시 돌린 판이 화면의 판과 다름: ' + ', '.join(diffs[:5]))
        d = await pg.evaluate("(() => { const r = __dot.run; return r && r.rec ? (__dot.E.runDiff(r, __dot.E.replayRun(r.recStart, r.rec)) || 'same') + ' ' + r.rec.length : 'no-rec'; })()")
        print(f'실제 전투 {wave}층 · 불린 동작 {len(seen)}종 ({", ".join(sorted(kinds))}) · 행동 기록 비교: {d}')
        if not d.startswith('same'): errs.append('마지막 행동 기록 비교: ' + d)
        # 1)·2) 모든 캐릭터
        r = await pg.evaluate(CHECK)
        open(OUT + 'motions_attack.png', 'wb').write(base64.b64decode(r['sheet'].split(',')[1]))
        print(f"캐릭터 {r['n']}명 · 게임 화면에 동작 그려 보기 {r['tested']}번")
        if r['n'] < 150: errs.append(f"그림 있는 캐릭터가 {r['n']}명뿐")
        errs.extend(r['bad'])
        if r['nbad'] > len(r['bad']): errs.append(f"… 외 {r['nbad'] - len(r['bad'])}개")
        if pe: errs.append('페이지 오류: ' + '; '.join(pe[:3]))
        print('\n'.join(errs) or 'no errors')
        await b.close()
asyncio.run(main())
