# 로비: 캐릭터 없이 풍경 + 랭킹 1위 카드(서버 없음 · 서버 /top) · 새 모험엔 일반·엔드리스만 · 경쟁전은 경쟁전 화면에서만
# 사용법: python3 tests/lobby.py   → 문제가 없으면 "no errors" (서버를 써요: 처음 한 번 cd server && npm install)
import asyncio, json, os, pathlib, subprocess, tempfile, time, urllib.request
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8797
GAME = (ROOT / 'index.html').as_uri() + '?test'
OUT = str(ROOT / 'tests' / 'out') + '/'
errs = []
def check(ok, msg):
    if not ok: errs.append(msg)

# 가짜 플레이어들: 같은 점수면 승이 많은 쪽 · 잠긴 사람·대전 안 한 사람은 빼요 · 이름의 꺾쇠는 지워요
DB = {'players': {
    'a' * 20: {'key': 'x', 'name': '도트왕', 'pts': 1240, 'w': 40, 'l': 9, 'd': 0},
    'b' * 20: {'key': 'x', 'name': '버섯장인', 'pts': 1240, 'w': 38, 'l': 3, 'd': 0},
    'c' * 20: {'key': 'x', 'name': '잠긴사람', 'pts': 9999, 'w': 5, 'l': 0, 'lockUntil': 99999999999999},
    'd' * 20: {'key': 'x', 'name': '<b>꺾쇠</b>', 'pts': 800, 'w': 2, 'l': 0},
    'e' * 20: {'key': 'x', 'name': '안한사람', 'pts': 5000, 'w': 0, 'l': 0}}, 'ghosts': [], 'pairs': {}, 'receipts': {}}
for i in range(250):   # 200위 밖까지 (목록은 200명만, 내 순위는 밖이어도)
    DB['players'][f'p{i:019d}'] = {'key': 'x', 'name': f'모험가{i}', 'pts': 700 - i, 'w': 1, 'l': 1}
ME = 'p' + '0' * 16 + '240'   # 243위쯤

async def main():
    pathlib.Path(OUT).mkdir(exist_ok=True)
    dd = tempfile.mkdtemp(); (pathlib.Path(dd) / 'db.json').write_text(json.dumps(DB))
    srv = subprocess.Popen(['node', str(ROOT / 'server' / 'index.js')], env={**os.environ, 'PORT': str(PORT), 'DATA_DIR': dd}, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    try:
        for i in range(50):
            try: top = json.loads(urllib.request.urlopen(f'http://127.0.0.1:{PORT}/top', timeout=2).read()); break
            except Exception: time.sleep(0.1)
        else: raise Exception('서버가 안 켜짐')
        names = [x['name'] for x in top['top']]
        check(names[:3] == ['도트왕', '버섯장인', 'b꺾쇠b'] and len(names) == 200 and top['total'] == 253, '/top 순서·거르기·200명 ' + str(names[:4]) + f' {len(names)} {top.get("total")}')
        check(all('pid' not in x and 'key' not in x for x in top['top']), '/top 에 플레이어 번호·비밀값이 나감')
        mine = json.loads(urllib.request.urlopen(f'http://127.0.0.1:{PORT}/top?me={ME}', timeout=2).read())
        check(mine.get('me') and mine['me']['rank'] == 244, '/top?me 내 순위 ' + str(mine.get('me')))
        async with async_playwright() as p:
            b = await p.chromium.launch(args=['--no-sandbox'])
            pg = await b.new_page(viewport={'width': 390, 'height': 844})
            bad = []; pg.on('pageerror', lambda e: bad.append(str(e)))
            # 서버 없음: 캐릭터 없이 '준비 중'
            await pg.goto(GAME); await pg.wait_for_timeout(900)
            check(await pg.evaluate("!document.getElementById('tCast') && !document.querySelector('#tStage .tc')"), '로비에 캐릭터가 남아 있음')
            check('준비 중' in await pg.evaluate("document.getElementById('tTop').textContent"), '서버가 없는데 준비 중이 아님')
            # 처음 시작: 기본 캐릭터 3종(불꽃용사·양말도적·유자공작)만 해금
            check(sorted(await pg.evaluate("__dot.meta.unlocked")) == [1, 2, 3], '처음 해금이 기본 3종이 아님 ' + str(await pg.evaluate("__dot.meta.unlocked")))
            # 도감 순서: 전설(코스트 8)이 맨 뒤, 도감 번호는 1부터 차례대로
            await pg.click('#bDex'); await pg.wait_for_timeout(400)
            order = await pg.evaluate("[...document.querySelectorAll('#sheet .dxC')].map(b=>[+b.dataset.l, +b.querySelector('.no').textContent])")
            kinds = await pg.evaluate("(ids)=>ids.map(id=>__dot.LINES[id].kind)", [x[0] for x in order])
            n_leg = kinds.count('L')
            check(n_leg == 8 and all(k == 'L' for k in kinds[-n_leg:]), '도감에서 전설이 맨 뒤가 아님')
            check([x[1] for x in order] == list(range(1, len(order) + 1)), '도감 번호가 1부터 차례대로가 아님')
            await pg.click('#pClose'); await pg.wait_for_timeout(300)
            # 새 모험: 일반·엔드리스만
            await pg.click('#bNew'); await pg.wait_for_timeout(300)
            vis = await pg.evaluate("[...document.querySelectorAll('#modes .md')].filter(b=>!b.hidden && getComputedStyle(b).display!=='none').map(b=>b.dataset.m)")
            check(vis == ['classic', 'endless'], '새 모험 모드 ' + str(vis))
            await pg.screenshot(path=OUT + 'ss_lobby_adv.png')
            await pg.evaluate("document.querySelector('#modes [data-m=\"ranked\"]').click()"); await pg.wait_for_timeout(150)
            check(await pg.evaluate("__dot.meta.mode") != 'ranked', '숨긴 경쟁전 모드가 눌림')
            await pg.click('#modes [data-m="endless"]'); await pg.wait_for_timeout(150)
            await pg.click('#bBack1'); await pg.wait_for_timeout(300)
            check(await pg.evaluate("document.getElementById('sTitle').classList.contains('on')"), '새 모험 뒤로가 타이틀이 아님')
            # 경쟁전 → 경쟁전 시작: 경쟁전 하나만 · 뒤로는 경쟁전 화면
            await pg.click('#bRank'); await pg.wait_for_timeout(300)
            await pg.click('#rkPlay'); await pg.wait_for_timeout(300)
            vis = await pg.evaluate("[...document.querySelectorAll('#modes .md')].filter(b=>!b.hidden && getComputedStyle(b).display!=='none').map(b=>b.dataset.m)")
            check(vis == ['ranked'], '경쟁전 시작 모드 ' + str(vis))
            await pg.screenshot(path=OUT + 'ss_lobby_ranked.png')
            await pg.click('#bBack1'); await pg.wait_for_timeout(300)
            check(await pg.evaluate("document.getElementById('sRank').classList.contains('on')"), '경쟁전 시작 뒤로가 경쟁전 화면이 아님')
            # 새 모험으로 돌아오면 마지막에 고른 엔드리스, 출발하면 엔드리스 판
            await pg.click('#rkBack'); await pg.wait_for_timeout(300)
            await pg.click('#bNew'); await pg.wait_for_timeout(300)
            check(await pg.evaluate("document.querySelector('#modes .md.on').dataset.m") == 'endless', '새 모험이 마지막 모드(엔드리스)를 기억 못 함')
            await pg.click('#bGo'); await pg.wait_for_timeout(1500)
            check(await pg.evaluate("__dot.run && __dot.run.mode") == 'endless', '새 모험이 엔드리스 판이 아님')
            # 경쟁전 시작으로 출발하면 경쟁전 판 (서버 없으면 연습)
            await pg.goto(GAME); await pg.wait_for_timeout(800)
            await pg.click('#bRank'); await pg.wait_for_timeout(300); await pg.click('#rkPlay'); await pg.wait_for_timeout(300)
            await pg.click('#bGo'); await pg.wait_for_timeout(500)
            check(await pg.evaluate("!!document.getElementById('ynYes')"), '서버 없이 경쟁전 시작인데 연습으로 할지 안 물음')
            await pg.click('#ynYes'); await pg.wait_for_timeout(2000)
            check(await pg.evaluate("__dot.run && __dot.run.mode") == 'ranked', '경쟁전 시작이 경쟁전 판이 아님')
            # 서버 있음: 1위 이름·점수
            await pg.goto(GAME + f'&server=ws://127.0.0.1:{PORT}'); await pg.wait_for_timeout(1500)
            t = await pg.evaluate("document.getElementById('tTop').textContent")
            check('도트왕' in t and '1,240점' in t, '1위 카드 ' + t)
            await pg.screenshot(path=OUT + 'ss_lobby_top.png')
            # 1위 카드를 누르면 랭킹 1~200위 (내 순위는 200위 밖이어도 위에)
            await pg.evaluate(f"()=>{{ __dot.meta.pid = '{ME}'; }}")
            await pg.click('#tTop'); await pg.wait_for_timeout(1200)
            n = await pg.evaluate("document.querySelectorAll('#sheet .rlRow').length")
            first = await pg.evaluate("(document.querySelector('#sheet .rlRow')||{}).textContent||''")
            me = await pg.evaluate("(document.querySelector('#sheet .rlMe')||{}).textContent||''")
            check(n == 200 and '도트왕' in first and '244위' in me, f'랭킹 화면 {n}줄 · 첫 줄 {first} · {me}')
            await pg.screenshot(path=OUT + 'ss_rank_list.png')
            await pg.click('#pClose'); await pg.wait_for_timeout(300)
            # 경쟁전 화면에서도 랭킹 버튼
            await pg.click('#bRank'); await pg.wait_for_timeout(300); await pg.click('#rkTop'); await pg.wait_for_timeout(800)
            check(await pg.evaluate("document.querySelectorAll('#sheet .rlRow').length") == 200, '경쟁전 화면 랭킹 버튼')
            if bad: errs.append('화면 오류: ' + bad[0][:200])
            await b.close()
    finally:
        srv.terminate(); srv.communicate(timeout=5)

asyncio.run(main())
print('\n'.join(errs) if errs else 'no errors')
