"""Rectangle packing shared by d25-pack.py and p25-pack.py: pack([(w, h), ...]) -> (W, H, [(x, y), ...]), the tightest sheet at most MAXW px a side."""
MAXW = 4096


def skyline(B, W):  # bottom-left skyline: positions of the boxes (w, h) in a strip W wide, and its height
    sky, pos = [(0, 0, W)], [None] * len(B)
    for i in sorted(range(len(B)), key=lambda i: (-B[i][1], -B[i][0], i)):
        w, h = B[i]; best = None
        for k, (x, _, _) in enumerate(sky):
            if x + w > W: break
            y = max(s[1] for s in sky[k:] if s[0] < x + w)
            if best is None or y + h < best[0]: best = (y + h, x, y)
        top, x, y = best; pos[i] = (x, y); new = []
        for sx, sy, sw in sky:
            if sx < x: new.append((sx, sy, min(sw, x - sx)))
            if sx + sw > x + w: a = max(sx, x + w); new.append((a, sy, sx + sw - a))
        new.append((x, top, w)); new.sort(); sky = []
        for s in new:
            if sky and sky[-1][1] == s[1]: sky[-1] = (sky[-1][0], s[1], sky[-1][2] + s[2])
            else: sky.append(s)
    return pos, max(s[1] for s in sky)


def pack(B):
    area = sum(w * h for w, h in B); best = None
    for k in range(60):
        W = int(max(max(b[0] for b in B), area ** 0.5 * (0.7 + k * 0.012))) // 4 * 4
        if W > MAXW: break
        pos, H = skyline(B, W)
        if H <= MAXW and (best is None or W * H < best[0] * best[1]): best = (W, H, pos)
    assert best, 'does not fit in %d px' % MAXW
    return best
