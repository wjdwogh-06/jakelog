"""src/ 의 모듈들을 합쳐서 index.html 한 파일로 만든다.  사용법: python3 build.py"""
import re, pathlib, json, os
from PIL import Image
ROOT = pathlib.Path(__file__).resolve().parent
rd = lambda p: (ROOT / p).read_text(encoding='utf-8')
t = rd('src/template.html')
# node 테스트용 module.exports 줄은 브라우저 빌드에서 뺀다
strip = lambda s: re.sub(r"\nif \(typeof module !== 'undefined'\).*\n?$", "\n", s.rstrip() + "\n")
def char_art():
    # art/characters/*.png → {이름: {w, h, pal: [색...], rows: [문자열...]}} (팔레트 인덱스를 문자 하나로)
    keys = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ!#$%&()*+,-/:;<=>?@[]^_{|}~'
    out = {}
    for f in sorted((ROOT / 'art' / 'characters').glob('*.png')):
        im = Image.open(f).convert('RGBA'); w, h = im.size; px = im.load(); pal = []; rows = []
        for y in range(h):
            r = ''
            for x in range(w):
                c = px[x, y]
                if c[3] < 128: r += '.'; continue
                hx = '#%02x%02x%02x' % c[:3]
                if hx not in pal: pal.append(hx)
                r += keys[pal.index(hx)]
            rows.append(r)
        assert len(pal) <= len(keys), f.name
        out[f.stem] = {'w': w, 'h': h, 'pal': pal, 'rows': rows}
    return json.dumps(out, separators=(',', ':'))
def i18n_data():
    # i18n/<언어>.json → <script type="application/json" id="i18n-언어"> (고른 언어만 읽어요). 빈 번역은 빼요
    out = []
    for f in sorted((ROOT / 'i18n').glob('*.json')):
        if f.stem == 'keys' or (f.stem == 'zz' and not os.environ.get('I18N_TEST')): continue   # zz: 시험용 가짜 번역 (I18N_TEST=1 python3 build.py)
        d = json.loads(f.read_text(encoding='utf-8'))
        d = {k: v for k, v in d.items() if isinstance(v, str) and v != ''}
        js = json.dumps(d, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
        out.append(f'<script type="application/json" id="i18n-{f.stem}">{js}</script>')
    return '\n'.join(out)
rep = {'/*I18N_DATA*/': i18n_data(), '/*I18N*/': strip(rd('src/i18n.js')), '/*CHARART*/': char_art(), '/*MOVES*/': strip(rd('src/moves.js')), '/*PASSIVES*/': strip(rd('src/passives.js')), '/*DATA*/': strip(rd('src/data.js')), '/*ENGINE*/': strip(rd('src/engine.js')),
       '/*PCART*/': rd('art/pc_sprites.json'), '/*PIXEL*/': rd('src/pixel.js'), '/*AUDIO*/': rd('src/audio.js'),
       '/*RIGS*/': rd('src/rigs.js'), '/*ANIM*/': rd('src/anim.js'), '/*SPRITES*/': rd('src/sprites.js'), '/*SCENES*/': rd('src/scenes.js'), '/*PROPS*/': rd('src/props.js'), '/*UI*/': rd('src/ui.js'), '/*DICE*/': rd('src/dice.js'), '/*FX*/': rd('src/fx.js'), '/*RANK*/': rd('src/rank.js'), '/*SHOP*/': rd('src/shop.js'), '/*AUTH*/': rd('src/auth.js'),
       '/*SAFETY*/': strip(rd('src/safety.js')), '/*GUARD*/': strip(rd('src/guard.js')), '/*APP*/': rd('src/app.js')}
for k, v in rep.items():
    assert k in t, k
    t = t.replace(k, v)
(ROOT / 'index.html').write_text(t, encoding='utf-8')
# 오프라인 실행 파일: 게임 내용이 바뀌면 저장소 이름도 바뀌게 (앱이 새 버전을 받아요)
import hashlib
(ROOT / 'sw.js').write_text(rd('src/sw.js').replace('__BUILD__', hashlib.sha256(t.encode('utf-8')).hexdigest()[:12]), encoding='utf-8')
print('index.html', len(t), 'chars')
# 문법 확인: 합친 스크립트에 괄호가 빠지거나 하면 게임이 아예 안 켜져요 (node 가 있으면)
import re, shutil, subprocess, tempfile
if shutil.which('node'):
    for i, js in enumerate(re.findall(r'<script>(.*?)</script>', t, re.S)):
        with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False, encoding='utf-8') as f: f.write(js)
        r = subprocess.run(['node', '--check', f.name], capture_output=True, text=True)
        if r.returncode:
            err = [l for l in r.stderr.splitlines() if 'Error' in l][:1]
            n = int(re.search(r':(\d+)', r.stderr.splitlines()[0]).group(1)) if re.search(r':(\d+)', r.stderr.splitlines()[0]) else 0
            near = js.splitlines()[max(0, n - 2):n + 1] if n else []
            raise SystemExit(f'문법 오류 (index.html 스크립트 {i}, {n}번째 줄 근처): {err} {near}'[:600])
