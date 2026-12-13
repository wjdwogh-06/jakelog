"""앱 아이콘·스토어 그림 만들기 (게임 캐릭터 그림을 정수배로만 키워서 도트가 뭉개지지 않게)
사용법: python3 tools/make_icons.py [갈무리 글꼴 폴더]
  icons/icon-192.png · icon-512.png · icon-maskable-512.png · icon-180.png  (홈 화면·앱 아이콘)
  store/icon-512.png          플레이스토어 앱 아이콘 (512×512)
  store/feature-graphic.png   플레이스토어 그래픽 이미지 (1024×500) — 글꼴 폴더(Galmuri14.ttf)가 있으면 제목 글자도 넣어요
"""
import sys, pathlib
from PIL import Image, ImageDraw, ImageFont
ROOT = pathlib.Path(__file__).resolve().parent.parent
ART = ROOT / 'art' / 'characters'
INK, NAV, NAV2, GOLD, GOLD2, RED, RED2, CR = '#1b1726', '#2b2640', '#3d3658', '#f2c230', '#b58612', '#e0544c', '#a3322c', '#f4e9cf'
FONT_DIR = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None

def sprite(name):
    im = Image.open(ART / f'{name}.png').convert('RGBA')
    return im.crop(im.getbbox())

def up(im, k):
    return im.resize((im.width * k, im.height * k), Image.NEAREST)

def checker(w, h, cell, a=INK, b='#211c30'):
    bg = Image.new('RGBA', (w, h), a); d = ImageDraw.Draw(bg)
    for y in range(0, h, cell):
        for x in range(0, w, cell):
            if (x // cell + y // cell) % 2: d.rectangle([x, y, x + cell - 1, y + cell - 1], fill=b)
    return bg

def icon(size, fill):
    """fill: 캐릭터가 차지할 최대 비율 (maskable 은 안전 영역 안쪽 0.62 정도)"""
    s = sprite('flame_knight')
    k = max(1, int(size * fill / max(s.size) + 0.5))
    while k > 1 and k * max(s.size) > size * (fill + 0.08): k -= 1
    s = up(s, k)
    bg = checker(size, size, max(2, size // 32))
    # 발밑 동그란 그림자 (도트)
    d = ImageDraw.Draw(bg); cx = size // 2; fy = (size + s.height) // 2
    d.ellipse([cx - s.width * 0.42, fy - size * 0.035, cx + s.width * 0.42, fy + size * 0.035], fill=NAV2)
    bg.alpha_composite(s, ((size - s.width) // 2, (size - s.height) // 2))
    return bg.convert('RGB')

def feature():
    W, H = 1024, 500
    bg = checker(W, H, 10, NAV, '#302a47')
    d = ImageDraw.Draw(bg)
    G = 64
    d.rectangle([0, H - G, W, H], fill=INK)                   # 땅
    for x in range(0, W, 20): d.rectangle([x, H - G - 4, x + 9, H - G - 1], fill=NAV2)
    cast = ['sock_rogue', 'flame_knight', 'yuzu_duke', 'little_ember', 'ember', 'flame_queen']
    xs = [70, 225, 380, 600, 735, 880]
    for name, x in zip(cast, xs):
        s = up(sprite(name), 2)
        d.ellipse([x + 40 - s.width * 0.4, H - G + 2, x + 40 + s.width * 0.4, H - G + 16], fill=NAV2)
        bg.alpha_composite(s, (x - s.width // 2 + 40, H - G - s.height + 12))
    if FONT_DIR and (FONT_DIR / 'Galmuri14.ttf').exists():
        f = ImageFont.truetype(str(FONT_DIR / 'Galmuri14.ttf'), 15)
        t = Image.new('RGBA', (120, 24), (0, 0, 0, 0)); ImageDraw.Draw(t).text((2, 2), '도트로그', font=f, fill=GOLD)
        t = t.crop(t.getbbox())
        def colored(c):
            m = Image.new('RGBA', t.size, c); m.putalpha(t.split()[3]); return m
        k = 9
        layers = [(colored(INK), 6, 9), (colored(RED2), 3, 6), (colored(RED), 3, 3), (colored(GOLD2), 0, 3), (t, 0, 0)]
        tw = t.width * k
        for im, dx, dy in layers:
            bg.alpha_composite(up(im, k), ((W - tw) // 2 + dx, 70 + dy))
        sub = ImageFont.truetype(str(FONT_DIR / 'Galmuri11.ttf'), 12)
        s = Image.new('RGBA', (400, 20), (0, 0, 0, 0)); ImageDraw.Draw(s).text((1, 1), '주사위와 몬스터의 200층 도트 로그라이트', font=sub, fill=CR)
        s = up(s.crop(s.getbbox()), 3)
        bg.alpha_composite(s, ((W - s.width) // 2, 70 + t.height * k + 28))
    return bg.convert('RGB')

if __name__ == '__main__':
    (ROOT / 'icons').mkdir(exist_ok=True); (ROOT / 'store').mkdir(exist_ok=True)
    icon(192, 0.82).save(ROOT / 'icons' / 'icon-192.png')
    icon(512, 0.82).save(ROOT / 'icons' / 'icon-512.png')
    icon(180, 0.8).save(ROOT / 'icons' / 'icon-180.png')
    icon(512, 0.6).save(ROOT / 'icons' / 'icon-maskable-512.png')
    icon(512, 0.7).save(ROOT / 'store' / 'icon-512.png')
    feature().save(ROOT / 'store' / 'feature-graphic.png')
    print('icons/ 4장, store/ 2장')
