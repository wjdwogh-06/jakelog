import os
"""Hand-built pixel sprites for the PC evolution line (32x32, 2 idle frames each)."""
import json, sys
from PIL import Image

PAL = {
    'k': '#26232e', 'c': '#e9dcb5', 'C': '#c4b285', 'D': '#9c8a60', 'w': '#fff7de',
    's': '#2c5953', 'S': '#3f7a70', 'g': '#8fd6c4', 'e': '#0f2624',
    'b': '#9a6431', 'B': '#68411d', 'r': '#e0544c', 'G': '#62d68f', 't': '#5fe0cc',
    'L': '#3a3944', 'l': '#5d5c6a', 'y': '#ffe45c', 'Y': '#fff6b0',
    'a': '#8d8e9c', 'm': '#b3b8c4', 'M': '#6f7484',
}
W = H = 32

def blank():
    return [['.'] * W for _ in range(H)]

def px(g, x, y, c):
    if 0 <= x < W and 0 <= y < H:
        g[y][x] = c

def rect(g, x0, y0, x1, y1, c):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            px(g, x, y, c)

def box(g, x0, y0, x1, y1, fill, line='k'):
    rect(g, x0, y0, x1, y1, line)
    rect(g, x0 + 1, y0 + 1, x1 - 1, y1 - 1, fill)

def line(g, x0, y0, x1, y1, c):
    dx, dy = abs(x1 - x0), -abs(y1 - y0)
    sx, sy = (1 if x0 < x1 else -1), (1 if y0 < y1 else -1)
    err = dx + dy
    while True:
        px(g, x0, y0, c)
        if x0 == x1 and y0 == y1:
            break
        e2 = 2 * err
        if e2 >= dy:
            err += dy; x0 += sx
        if e2 <= dx:
            err += dx; y0 += sy

def outline(g, col='k'):
    """Add a 1px dark outline around every non-transparent region."""
    out = [r[:] for r in g]
    for y in range(H):
        for x in range(W):
            if g[y][x] != '.':
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < W and 0 <= ny < H and g[ny][nx] not in '.k':
                    out[y][x] = col
                    break
    return out

# ---------------- stage 1: 삐삐컴 ----------------
def stage1(frame):
    g = blank()
    # floppy ears (behind box)
    ear = [(6, 8, 11), (5, 8, 12), (4, 8, 13), (4, 8, 14), (4, 8, 15), (4, 7, 16), (5, 7, 17), (5, 6, 18)]
    for x0, x1, y in ear:
        for x in range(x0, x1 + 1):
            px(g, x, y, 'b'); px(g, 31 - x, y, 'b')
    for y in range(12, 17):
        px(g, 7, y, 'B'); px(g, 24, y, 'B')
    px(g, 5, 13, 'B'); px(g, 26, 13, 'B')
    # monitor body
    box(g, 8, 10, 23, 25, 'c')
    rect(g, 9, 11, 21, 11, 'w')
    rect(g, 22, 11, 22, 24, 'C')
    rect(g, 9, 24, 22, 24, 'C')
    # screen
    box(g, 10, 12, 21, 21, 's')
    rect(g, 11, 19, 20, 20, 'S')
    px(g, 11, 13, 'g'); px(g, 12, 13, 'g'); px(g, 11, 14, 'g')
    # grumpy face
    eye_y = 16 if frame == 0 else 17
    for x in (12, 13, 18, 19):
        px(g, x, eye_y, 'e')
    px(g, 12, eye_y - 2, 'e'); px(g, 13, eye_y - 1, 'e')    # left brow tilt
    px(g, 19, eye_y - 2, 'e'); px(g, 18, eye_y - 1, 'e')    # right brow tilt
    rect(g, 14, 19, 17, 19, 'e')
    # front panel
    px(g, 10, 23, 't'); px(g, 11, 23, 't'); px(g, 13, 23, 'r')
    rect(g, 17, 22, 21, 22, 'w'); rect(g, 17, 23, 21, 23, 'k')
    # legs
    rect(g, 11, 26, 12, 28, 'L'); rect(g, 19, 26, 20, 28, 'L')
    rect(g, 10, 29, 13, 29, 'L'); rect(g, 18, 29, 21, 29, 'L')
    px(g, 12, 26, 'l'); px(g, 20, 26, 'l')
    # plug tail
    for x, y in [(7, 23), (6, 24), (5, 25), (4, 25), (3, 26)]:
        px(g, x, y, 'L')
    rect(g, 1, 26, 2, 28, 'm'); px(g, 0, 26, 'a'); px(g, 0, 28, 'a')
    g = outline(g)
    # sparks (no outline)
    if frame == 0:
        for x, y in [(4, 7), (5, 8), (3, 9), (27, 7), (26, 8), (28, 9)]:
            px(g, x, y, 'y')
    else:
        for x, y in [(3, 6), (4, 7), (27, 6), (28, 7), (5, 9), (26, 9)]:
            px(g, x, y, 'Y' if (x + y) % 2 else 'y')
    return g

# ---------------- stage 2: 안테컴 ----------------
def stage2(frame):
    g = blank()
    # antennas
    tip = 0 if frame == 0 else 1
    line(g, 13, 5, 9, 1, 'a'); line(g, 18, 5, 22, 1, 'a')
    rect(g, 8, 0 + tip, 9, 1 + tip, 'm'); rect(g, 22, 0 + tip, 23, 1 + tip, 'm')
    rect(g, 13, 4, 18, 5, 'M'); rect(g, 14, 4, 17, 4, 'm')
    # side panel (3/4 view) with circuits
    rect(g, 3, 8, 6, 21, 'D')
    for y in range(8, 22):
        if y < 8 + (6 - 3):
            pass
    px(g, 3, 8, '.'); px(g, 4, 8, '.'); px(g, 3, 9, '.')
    line(g, 4, 11, 5, 11, 't'); line(g, 5, 11, 5, 15, 't'); line(g, 4, 15, 5, 15, 't')
    line(g, 4, 18, 5, 18, 't')
    # monitor body
    box(g, 6, 6, 25, 22, 'c')
    rect(g, 7, 7, 23, 7, 'w')
    rect(g, 24, 7, 24, 21, 'C'); rect(g, 7, 21, 24, 21, 'C')
    # screen
    box(g, 8, 8, 22, 18, 's')
    rect(g, 9, 16, 21, 17, 'S')
    px(g, 9, 9, 'g'); px(g, 10, 9, 'g'); px(g, 11, 9, 'g'); px(g, 9, 10, 'g')
    # calm face (blink on frame 1)
    if frame == 0:
        rect(g, 12, 12, 12, 13, 'e'); rect(g, 18, 12, 18, 13, 'e')
    else:
        rect(g, 11, 13, 13, 13, 'e'); rect(g, 17, 13, 19, 13, 'e')
    rect(g, 14, 15, 16, 15, 'e')
    # front panel
    px(g, 9, 20, 't'); px(g, 10, 20, 't'); px(g, 12, 20, 'r')
    rect(g, 17, 19, 22, 19, 'w'); rect(g, 17, 20, 22, 20, 'k')
    # arms
    line(g, 5, 15, 3, 19, 'L'); line(g, 3, 19, 3, 24, 'L')
    rect(g, 2, 25, 4, 26, 'm'); px(g, 2, 27, 'a'); px(g, 4, 27, 'a')
    line(g, 26, 14, 27, 18, 'L'); line(g, 27, 18, 27, 23, 'L')
    rect(g, 26, 24, 28, 25, 'L')
    # legs
    rect(g, 10, 23, 11, 28, 'L'); rect(g, 20, 23, 21, 28, 'L')
    px(g, 11, 23, 'l'); px(g, 21, 23, 'l')
    rect(g, 9, 29, 12, 29, 'L'); rect(g, 19, 29, 22, 29, 'L')
    g = outline(g)
    # loose plug sparks
    pts = [(1, 28), (0, 26), (5, 28)] if frame == 0 else [(0, 29), (1, 25), (5, 29), (6, 27)]
    for x, y in pts:
        px(g, x, y, 'y')
    return g

# ---------------- stage 3: 서버타워 ----------------
def stage3(frame):
    g = blank()
    # antennas
    line(g, 11, 5, 8, 1, 'a'); line(g, 20, 5, 23, 1, 'a')
    rect(g, 7, 0, 8, 1, 'm'); rect(g, 23, 0, 24, 1, 'm')
    # top server unit
    box(g, 8, 4, 23, 9, 'c')
    rect(g, 9, 5, 22, 5, 'w')
    box(g, 14, 5, 21, 8, 's')
    for x in range(15, 21, 2):
        px(g, x, 6 + (frame if x % 4 == 1 else 0), 't')
    px(g, 10, 7, 'G'); px(g, 12, 7, 'r' if frame == 0 else 'G')
    # side mini monitors
    for x0 in (0, 26):
        box(g, x0, 11, x0 + 5, 18, 'c')
        rect(g, x0 + 1, 12, x0 + 4, 12, 'w')
        box(g, x0 + 1, 13, x0 + 4, 16, 's')
        px(g, x0 + 2, 14, 'g')
        px(g, x0 + 1, 17, 't'); px(g, x0 + 3, 17, 'r' if frame else 'G')
    # main monitor
    box(g, 6, 10, 25, 21, 'c')
    rect(g, 7, 11, 23, 11, 'w'); rect(g, 24, 11, 24, 20, 'C')
    box(g, 9, 12, 22, 19, 's')
    rect(g, 10, 18, 21, 18, 'S')
    px(g, 10, 13, 'g'); px(g, 11, 13, 'g'); px(g, 10, 14, 'g')
    # stern face
    rect(g, 12, 15, 13, 15, 'e'); rect(g, 18, 15, 19, 15, 'e')
    px(g, 12, 14, 'e'); px(g, 19, 14, 'e')
    rect(g, 14, 17, 17, 17, 'e')
    px(g, 8, 20, 't'); px(g, 9, 20, 't')
    # bottom unit with vents
    box(g, 8, 21, 23, 25, 'c')
    rect(g, 9, 24, 22, 24, 'C')
    for x in range(10, 16, 2):
        rect(g, x, 22, x, 24, 'k')
    rect(g, 17, 22, 21, 22, 'w'); rect(g, 17, 23, 21, 23, 'k')
    # robot arms
    line(g, 5, 18, 4, 21, 'M'); rect(g, 3, 21, 4, 23, 'm'); rect(g, 2, 24, 5, 25, 'm')
    line(g, 26, 18, 27, 21, 'M'); rect(g, 27, 21, 28, 23, 'm'); rect(g, 26, 24, 29, 25, 'm')
    # legs
    rect(g, 11, 26, 12, 29, 'M'); rect(g, 19, 26, 20, 29, 'M')
    px(g, 11, 27, 'm'); px(g, 20, 27, 'm')
    rect(g, 9, 30, 13, 30, 'M'); rect(g, 18, 30, 22, 30, 'M')
    # trailing plug
    line(g, 8, 25, 5, 28, 'L'); rect(g, 3, 28, 4, 29, 'm')
    g = outline(g)
    # electric arc between antennas
    arc = [(9, 0), (11, 1), (13, 0), (15, 1), (17, 0), (19, 1), (21, 0)] if frame == 0 else \
          [(10, 1), (12, 0), (14, 1), (16, 0), (18, 1), (20, 0), (22, 1)]
    for i, (x, y) in enumerate(arc):
        px(g, x, y, 'y' if i % 2 else 'Y')
    return g

SPRITES = {
    'pc1': [stage1(0), stage1(1)],
    'pc2': [stage2(0), stage2(1)],
    'pc3': [stage3(0), stage3(1)],
}

def render(path, scale=8):
    keys = list(SPRITES)
    img = Image.new('RGB', (W * scale * 2 + 8, (H * scale + 8) * len(keys)), '#f4efe2')
    for row, k in enumerate(keys):
        for f, grid in enumerate(SPRITES[k]):
            for y in range(H):
                for x in range(W):
                    c = grid[y][x]
                    if c == '.':
                        continue
                    x0 = f * (W * scale + 8) + x * scale
                    y0 = row * (H * scale + 8) + y * scale
                    img.paste(PAL[c], (x0, y0, x0 + scale, y0 + scale))
    img.save(os.path.join(os.path.dirname(os.path.abspath(__file__)), path))

if __name__ == '__main__':
    render('pc_preview.png')
    data = {'pal': PAL, 'sprites': {k: [[''.join(r) for r in fr] for fr in v] for k, v in SPRITES.items()}}
    json.dump(data, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pc_sprites.json'), 'w'), ensure_ascii=False)
    print('ok')
