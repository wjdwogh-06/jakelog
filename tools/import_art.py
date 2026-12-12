"""
도트풍으로 생성한 그림(예: 1024×1024 PNG/JPG/WEBP)을 게임 규격 캐릭터 도트로 바꾼다.

사용법:
  python3 tools/import_art.py 입력그림 이름 [--cell 8] [--strip-shadow]

하는 일:
  1. 배경 지우기 — 투명 PNG면 투명 부분, 아니면 테두리에 이어진 배경색(흰색·검은색 등)
  2. 오른쪽 아래 구석의 작은 워터마크·잡티 지우기
  3. 도트 한 칸 크기 자동 측정(또는 --cell), 칸마다 가장 많은 색 하나로 → 진짜 도트 격자
  4. 색 정리(32색 이하), 튀는 점 정리
  5. 96×96 또는 128×128 투명 캔버스에 발끝을 맞춰 배치, 바깥 테두리 보강
  6. art/characters/이름.png 저장 + tests/out/import_이름.png 미리보기
--strip-shadow: 발밑에 깔린 어두운 그림자를 지운다
"""
import sys, pathlib, argparse
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = pathlib.Path(__file__).resolve().parent.parent


def estimate_cell(rgb):
    g = rgb.mean(2)
    out = []
    for axis in (1, 0):
        d = np.abs(np.diff(g, axis=axis))
        e = (d > 18).sum(0 if axis == 1 else 1).astype(float)
        e -= e.mean()
        sp = np.abs(np.fft.rfft(e)); fr = np.fft.rfftfreq(len(e))
        m = (fr > 1 / 16) & (fr < 1 / 3.5)
        out.append(1 / fr[np.argmax(sp * m)])
    return float(np.mean(out))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src'); ap.add_argument('name')
    ap.add_argument('--cell', type=float, default=0)
    ap.add_argument('--strip-shadow', action='store_true')
    a = ap.parse_args()

    im = Image.open(a.src).convert('RGBA')
    A = np.asarray(im).astype(int); H, W = A.shape[:2]
    rgb, al = A[..., :3], A[..., 3]

    # 1) 배경
    if (al < 250).mean() > 0.05:
        fg = al > 128
    else:
        border = np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]])
        bgc = np.median(border, 0)
        near = np.abs(rgb - bgc).sum(2) < 60
        lab, _ = ndi.label(near)
        edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
        fg = ~np.isin(lab, list(edge))
        # 몸 사이에 갇힌 배경(다리 사이 등)도 배경색과 거의 같으면 지운다
        holes = (np.abs(rgb - bgc).sum(2) < 24) & fg
        hl, hn = ndi.label(holes)
        for k in range(1, hn + 1):
            if (hl == k).sum() > 4 * 64: fg[hl == k] = False

    # 2) 구석 워터마크·잡티
    fl, fn = ndi.label(fg)
    sizes = ndi.sum(fg, fl, range(1, fn + 1))
    big = sizes.max() if fn else 0
    for k in range(1, fn + 1):
        ys, xs = np.nonzero(fl == k)
        corner = xs.min() > W * 0.86 and ys.min() > H * 0.86
        if (corner and sizes[k - 1] < big * 0.05) or sizes[k - 1] < 12:
            fg[fl == k] = False

    # 3) 칸 크기
    cell = a.cell or estimate_cell(rgb)
    c = int(round(cell))
    print(f'도트 한 칸 ≈ {cell:.2f}px → {c}px 사용')

    # 4) 색 정리 (k-평균 → 비슷한 색 합치기)
    rng = np.random.default_rng(0)
    pts = rgb[fg].astype(float)
    pts = pts[rng.choice(len(pts), min(30000, len(pts)), replace=False)]
    cent = pts[rng.choice(len(pts), 36, replace=False)]
    for _ in range(30):
        lab_ = ((pts[:, None] - cent[None]) ** 2).sum(2).argmin(1)
        for k in range(len(cent)):
            if (lab_ == k).any(): cent[k] = pts[lab_ == k].mean(0)
    pal = []
    for cc in cent:
        if all(((cc - p) ** 2).sum() > 10 ** 2 for p in pal) and len(pal) < 32: pal.append(cc)
    pal = np.array(pal); P = len(pal)
    flat = rgb.reshape(-1, 3).astype(float); idx = np.empty(H * W, int)
    for s in range(0, H * W, 200000):
        idx[s:s + 200000] = ((flat[s:s + 200000, None] - pal[None]) ** 2).sum(2).argmin(1)
    idx = idx.reshape(H, W); idx[~fg] = P

    # 칸 격자: 어긋남이 가장 적은 시작점을 찾아 칸 안쪽에서 가장 많은 색을 고른다
    best = None
    lo, hi = max(1, c // 4), c - max(1, c // 4)
    for oy in range(c):
        for ox in range(c):
            ny, nx = (H - oy) // c, (W - ox) // c
            blk = idx[oy:oy + ny * c, ox:ox + nx * c].reshape(ny, c, nx, c)
            inner = blk[:, lo:hi, :, lo:hi].transpose(0, 2, 1, 3).reshape(ny, nx, -1)
            g = np.apply_along_axis(lambda v: np.bincount(v, minlength=P + 1).argmax(), 2, inner)
            err = (blk.transpose(0, 2, 1, 3).reshape(ny, nx, -1) != g[..., None]).mean()
            if best is None or err < best[0]: best = (err, g)
    g = best[1]
    print(f'격자 {g.shape[1]}×{g.shape[0]}, 어긋남 {best[0]:.1%}, 색 {P}개')

    # 튀는 점 정리
    g2 = g.copy()
    for y in range(1, g.shape[0] - 1):
        for x in range(1, g.shape[1] - 1):
            nb = [g[y - 1, x], g[y + 1, x], g[y, x - 1], g[y, x + 1]]
            if all(v == nb[0] for v in nb) and nb[0] != g[y, x]: g2[y, x] = nb[0]
    palc = np.vstack([pal, [0, 0, 0]]).round().astype(np.uint8)
    op = g2 != P
    ys, xs = np.nonzero(op)
    y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
    cw, ch = x1 - x0 + 1, y1 - y0 + 1

    # 5) 캔버스 크기: 96이 기본, 크면 128
    S = 96 if max(cw, ch) <= 90 else 128
    if max(cw, ch) > S - 4: sys.exit(f'그림이 너무 커요({cw}×{ch}칸). --cell 값을 키워서 다시 해 보세요.')
    out = np.zeros((S, S, 4), np.uint8)
    foot = round(S * 0.948)
    by, bx = foot - ch + 1, (S - cw) // 2
    sub = g2[y0:y1 + 1, x0:x1 + 1]
    out[by:by + ch, bx:bx + cw, :3] = palc[sub]
    out[by:by + ch, bx:bx + cw, 3] = np.where(sub != P, 255, 0)

    mx = out[..., :3].max(2).astype(int)
    if a.strip_shadow:
        op = out[..., 3] > 0
        dark, colored = op & (mx < 45), op & (mx >= 45)
        rows = np.zeros_like(op); rows[foot - 7:, :] = True
        out[dark & rows & ~ndi.binary_dilation(colored), 3] = 0

    # 바깥 테두리 보강 (본체만, 따로 떨어진 반짝이·박쥐 등은 그대로)
    op = out[..., 3] > 0
    colored = op & (out[..., :3].max(2) >= 60)
    cl, cn = ndi.label(op); sz = ndi.sum(op, cl, range(1, cn + 1)); main = cl == (np.argmax(sz) + 1)
    ring = ndi.binary_dilation(colored & main, structure=[[0, 1, 0], [1, 1, 1], [0, 1, 0]]) & ~op
    out[ring] = [29, 20, 36, 255]

    dst = ROOT / 'art' / 'characters' / f'{a.name}.png'
    Image.fromarray(out, 'RGBA').save(dst)
    prev = Image.new('RGBA', (S * 4, S * 4), (60, 56, 80, 255))
    prev.alpha_composite(Image.fromarray(out, 'RGBA').resize((S * 4, S * 4), Image.NEAREST))
    (ROOT / 'tests' / 'out').mkdir(parents=True, exist_ok=True)
    prev.save(ROOT / 'tests' / 'out' / f'import_{a.name}.png')
    ys, xs = np.nonzero(out[..., 3] > 0)
    print(f'저장: {dst.relative_to(ROOT)} ({S}×{S}, 캐릭터 {xs.max() - xs.min() + 1}×{ys.max() - ys.min() + 1}칸, '
          f'색 {len({tuple(p) for p in out.reshape(-1, 4) if p[3]})}개)')


if __name__ == '__main__':
    main()
