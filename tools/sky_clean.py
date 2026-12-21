"""Remove the pylons and power lines from the sunset panorama: a grey-scale closing deletes dark things thinner than its window."""
import numpy as np, subprocess, sys
W, H = 8192, 2304; a = np.fromfile("bake/sky.raw", np.uint8).reshape(H, W, 3)
def ext(x, r, f, ax):
    n = 1; k = 2 * r + 1; y = x
    pad = [(0, 0)] * 3; pad[ax] = (r, r); y = np.pad(x, pad, mode="wrap" if ax == 1 else "edge")
    while n * 2 <= k: s = [slice(None)] * 3; t = [slice(None)] * 3; s[ax] = slice(None, -n); t[ax] = slice(n, None); y = f(y[tuple(s)], y[tuple(t)]); n *= 2
    d = k - n
    if d: s = [slice(None)] * 3; t = [slice(None)] * 3; s[ax] = slice(None, -d); t[ax] = slice(d, None); y = f(y[tuple(s)], y[tuple(t)])
    return y
def close(x, r): 
    for f in (np.maximum, np.minimum):
        for ax in (0, 1): x = ext(x, r, f, ax)
    return x
def blur(x, r):
    for ax in (0, 1): p = [(0, 0)] * 3; p[ax] = (r + 1, r); c = np.cumsum(np.pad(x, p, mode="edge"), ax, dtype=np.float32); n = 2 * r + 1; s = [slice(None)] * 3; t = [slice(None)] * 3; s[ax] = slice(n, None); t[ax] = slice(None, -n); x = (c[tuple(s)] - c[tuple(t)]) / n
    return x
out = a.astype(np.float32); BASE = 2010
def patch(x0, x1, y0, y1, r, lo, hi, soft):
    p = np.take(a, np.arange(x0 - 90, x1 + 90) % W, 1)[max(0, y0 - 90):y1 + 90].copy(); oy = y0 - max(0, y0 - 90); c = blur(close(p, r).astype(np.float32), soft); d = c.max(2, keepdims=True) - p.max(2, keepdims=True); m = np.clip((d - lo) / (hi - lo), 0, 1); m = np.clip(blur(ext(m, 2, np.maximum, 0), 1) * 1.3, 0, 1)
    n = y1 - y0; q = (p * (1 - m) + c * m)[oy:oy + n, 90:-90]; f = np.clip((np.arange(y0, y1) - y0) / 20 + (y0 == 0), 0, 1)[:, None, None]; ix = np.arange(x0, x1) % W; out[y0:y1, ix] = out[y0:y1, ix] * (1 - f) + q * f
patch(4960, 5440, 560, BASE + 10, 9, 2, 6, 4); patch(5440, 5880, 560, 1935, 9, 2, 6, 4); a = np.clip(out, 0, 255).astype(np.uint8); out = a.astype(np.float32); patch(4900, 5110, 2004, 2046, 6, 2, 6, 2); patch(5880, 6640, 560, 1800, 9, 2, 6, 4); patch(6640, W + 560, 560, BASE, 9, 2, 6, 4)
a = np.clip(out, 0, 255).astype(np.uint8); out = a.astype(np.float32); 
def cover(x0, x1, y0, y1, fl):                          # hide x0..x1 behind the sky to its right, mirrored at x1, feathered on the left and top
    x = np.arange(x0, x1); y = np.arange(y0, y1); m = np.clip((x - x0) / fl, 0, 1)[None, :, None] * np.clip((y - y0) / 80, 0, 1)[:, None, None] * np.clip((y1 - y) / 30, 0, 1)[:, None, None]; m = m * m * (3 - 2 * m)
    a = out[y0:y1][:, x % W]; b = out[y0:y1][:, (2 * x1 - 1 - x) % W].copy(); out[y0:y1, x % W] = a * (1 - m) + b * m
cover(6720, 7270, 1180, 2150, 150)
a = np.clip(out, 0, 255).astype(np.uint8); out = a.astype(np.float32); patch(440, 940, 1100, 1880, 9, 1, 3, 4); a = np.clip(out, 0, 255).astype(np.uint8); out = a.astype(np.float32); patch(590, 860, 1780, 1986, 14, 1, 3, 4)
x = np.arange(-160, 500); y0, y1 = 1130, 2140; m = np.clip((x + 160) / 100, 0, 1)[None, :, None] * np.clip((np.arange(y0, y1) - y0) / 60, 0, 1)[:, None, None] * np.clip((y1 - np.arange(y0, y1)) / 30, 0, 1)[:, None, None]
out[y0:y1, x % W] = out[y0:y1, x % W] * (1 - m) + out[y0:y1, 1000 - x] * m      # the near pylon: cover it with the sky next to it, mirrored so the clouds join
np.clip(out + np.random.default_rng(1).random(out.shape), 0, 255).astype(np.uint8).tofile("bake/sky2.raw")
