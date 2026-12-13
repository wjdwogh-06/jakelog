# 리그 좌표 잡기: python3 tools/rig_grid.py 그림이름 ... → tests/out/rig_<첫이름>.png
# 3배 확대 + 8칸 눈금, 목(빨강)·엉덩이(초록) 추정선. 추정값도 출력해요 (src/rigs.js 의 neck·hip 출발점)
import json, sys, os, pathlib
from PIL import Image, ImageDraw
ROOT = pathlib.Path(__file__).resolve().parent.parent
keys = sys.argv[1:]
est = {}
S = 3; cells = []
for k in keys:
    im0 = Image.open(ROOT / 'art' / 'characters' / f'{k}.png').convert('RGBA'); p0 = im0.load(); N = im0.size[0]
    g = [[('#%02x%02x%02x' % p0[x, y][:3]) if p0[x, y][3] >= 128 else None for x in range(N)] for y in range(N)]
    rows = [[x for x in range(N) if g[y][x]] for y in range(N)]
    ys = [y for y in range(N) if rows[y]]; top, bot = ys[0], ys[-1]; H = bot - top + 1
    def runs(y):
        r, prev = 0, False
        for x in range(N):
            cur = g[y][x] is not None
            if cur and not prev: r += 1
            prev = cur
        return r
    # 엉덩이: 아래에서부터 덩어리가 2개 이상인 줄이 이어지는 맨 위
    hip = None; y = bot
    while y > top + H * 0.45 and runs(y) >= 2: y -= 1
    if bot - y >= 4: hip = y + 1
    # 목: 위 20~55% 사이에서 폭이 가장 좁은 줄
    best = None
    for y in range(int(top + H * 0.2), int(top + H * 0.55)):
        w = (rows[y][-1] - rows[y][0] + 1) if rows[y] else 999
        if best is None or w < best[0]: best = (w, y)
    neck = best[1] if best else None
    xs = [x for r in rows for x in r]
    est[k] = {'box': [min(xs), top, max(xs), bot], 'neck': neck, 'hip': hip}
    im = Image.new('RGB', (N, N), (232, 226, 210)); px = im.load()
    for y in range(N):
        for x in range(N):
            c = g[y][x]
            if c: px[x, y] = (int(c[1:3], 16), int(c[3:5], 16), int(c[5:7], 16))
    im = im.resize((N * S, N * S), Image.NEAREST); d = ImageDraw.Draw(im)
    for v in range(0, N, 8):
        d.line([(v * S, 0), (v * S, N * S)], fill=(150, 150, 170)); d.line([(0, v * S), (N * S, v * S)], fill=(150, 150, 170))
        d.text((v * S + 1, 0), str(v), fill=(0, 0, 200)); d.text((0, v * S + 1), str(v), fill=(0, 0, 200))
    if neck: d.line([(0, neck * S), (N * S, neck * S)], fill=(230, 0, 0))
    if hip: d.line([(0, hip * S), (N * S, hip * S)], fill=(0, 170, 0))
    d.text((N * S - 110, N * S - 12), k, fill=(0, 0, 0))
    cells.append(im)
cols = 4; W = 96 * S + 4
sh = Image.new('RGB', (cols * W, ((len(cells) + cols - 1) // cols) * W), (40, 40, 40))
for i, im in enumerate(cells): sh.paste(im, ((i % cols) * W, (i // cols) * W))
(ROOT / 'tests' / 'out').mkdir(parents=True, exist_ok=True); sh.save(ROOT / 'tests' / 'out' / f'rig_{keys[0]}.png')
for k in keys: print(k, est[k])
