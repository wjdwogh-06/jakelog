# 브라우저 테스트: 웹 서버로 열었을 때 앱 정보 파일·아이콘·오프라인 실행(서비스 워커)
# 먼저 python3 build.py. 사용법: python3 tests/pwa.py → "no errors"
import os, json, pathlib, asyncio, threading, functools, http.server, socketserver
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
CHROME = dict(executable_path=os.environ['CHROME']) if os.environ.get('CHROME') else ({'executable_path': '/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {})
errs = []
def check(ok, msg):
    if not ok: errs.append(msg)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def guess_type(self, path):
        return 'application/manifest+json' if str(path).endswith('.webmanifest') else super().guess_type(path)
srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{srv.server_address[1]}/index.html'
async def main():
    m = json.loads((ROOT / 'manifest.webmanifest').read_text(encoding='utf-8'))
    check(m.get('orientation') == 'portrait', '앱 정보: 세로 고정이 아님')
    for ic in m['icons']:
        check((ROOT / ic['src']).exists(), '아이콘 파일 없음: ' + ic['src'])
    check(any(i.get('purpose') == 'maskable' for i in m['icons']) and any(i['sizes'] == '512x512' for i in m['icons']), '512·maskable 아이콘이 필요')
    check('__BUILD__' not in (ROOT / 'sw.js').read_text(encoding='utf-8'), 'sw.js 에 빌드 번호가 안 들어감 (python3 build.py)')
    async with async_playwright() as p:
        b = await p.chromium.launch(**CHROME, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844})
        await ctx.add_init_script("if(!localStorage.getItem('dotrogue-auth')) localStorage.setItem('dotrogue-auth', '{\"kind\":\"guest\"}')")   # 처음 로그인 화면은 게스트로 (로그인은 tests/login.py)
        pg = await ctx.new_page(); pe = []
        pg.on('pageerror', lambda e: pe.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(800)
        check(await pg.evaluate("!!document.querySelector('link[rel=manifest]')"), '웹으로 열었는데 manifest 링크가 없음')
        ok = await pg.evaluate("navigator.serviceWorker.ready.then(r => !!r.active).catch(() => false)")
        check(ok, '서비스 워커가 안 켜짐')
        await pg.reload(); await pg.wait_for_timeout(800)
        check(await pg.evaluate("!!navigator.serviceWorker.controller"), '서비스 워커가 페이지를 맡지 않음')
        await ctx.set_offline(True)
        await pg.reload(); await pg.wait_for_timeout(1200)
        check(await pg.evaluate("document.getElementById('sTitle') && document.getElementById('sTitle').classList.contains('on')"), '인터넷 없이 다시 열면 게임이 안 뜸')
        await pg.goto(URL.replace('index.html', 'privacy.html')); await pg.wait_for_timeout(400)
        check('개인정보' in await pg.evaluate("document.body.textContent"), '인터넷 없이 개인정보 처리방침이 안 열림')
        await ctx.set_offline(False)
        check(not pe, '페이지 오류: ' + '; '.join(pe[:3]))
        await b.close()
    srv.shutdown()
    print('\n'.join(errs) or 'no errors')
asyncio.run(main())
