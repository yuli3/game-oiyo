# The two pieces of music, written and rendered here (no samples): `calm` for the title and the small fights, `war` for the wardens.
# Bowed strings are band-limited saws through body resonances, bells are cast-bell partials, drums are falling sines with a skin of noise.
import numpy as np, subprocess, pathlib
sr = 44100; r = np.random.default_rng(12); OUT = pathlib.Path(__file__).resolve().parents[3] / 'public/games/bell-warden/sfx'; OUT.mkdir(parents=True, exist_ok=True)
def filt(x, g): n = x.shape[-1]; return np.fft.irfft(np.fft.rfft(x) * g(np.fft.rfftfreq(n, 1 / sr)), n)
lp = lambda x, k, o=4: filt(x, lambda w: 1 / (1 + (w / k) ** o)); hp = lambda x, k: filt(x, lambda w: (w / k) ** 4 / (1 + (w / k) ** 4))
BODY = [(110, 40, 1.0), (185, 60, .9), (270, 80, .8), (430, 110, .75), (700, 160, .55), (1150, 300, .5), (2300, 700, .35)]
body = lambda x, k=1.: filt(x, lambda w: .12 + sum(a / (1 + ((w - f * k) / b) ** 2) for f, b, a in BODY))
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def saw(ph, f, top): return sum(np.sin(2 * np.pi * h * ph) / h ** 1.05 for h in range(1, max(2, min(46, int(top / f)))))
def bow(m, d, v=1., atk=.25, rel=.4, vib=.35, n=4, top=5200, k=1.):   # a small section on one note
    L = int((d + rel) * sr); t = np.arange(L) / sr; y = np.zeros((2, L)); f = hz(m)
    e = np.minimum(1, t / atk) ** 1.5 * np.clip((d + rel - t) / rel, 0, 1) ** 1.4 * (1 - .12 * np.exp(-((t - d * .55) / (d * .3 + .01)) ** 2))
    for i in range(n):
        vr = 4.9 + r.uniform(-.4, .5); dv = vib * .006 * np.minimum(1, t / .8) * np.sin(2 * np.pi * vr * t + r.uniform(0, 6)); w = np.cumsum(r.normal(size=L)); w = lp(w, 3) ; w = (w - w.mean()) / (np.abs(w).max() + 1e-9) * .0018
        ph = np.cumsum(f * (1 + dv + w + r.uniform(-.0022, .0022))) / sr; s = saw(ph, f, top) * (1 + .1 * lp(r.normal(size=L), 9)); s += hp(r.normal(size=L), 1800) * .02
        p = .5 + .38 * (i / (max(1, n - 1)) * 2 - 1); y += s * np.array([[np.cos(p * np.pi / 2)], [np.sin(p * np.pi / 2)]])
    return body(y, k) * e * v / n
def short(m, v=1., d=.17): return bow(m, d * .55, v, .012, d, .0, 3, 4600)
def bell(m, v=1., d=7.):
    t = np.arange(int(d * sr)) / sr; f = hz(m); y = np.zeros((2, len(t)))
    for q, a, l in [(.5, .5, 1), (1, .7, .75), (1.19, .55, .6), (1.5, .28, .4), (2, .6, .45), (2.51, .25, .26), (3.01, .2, .2), (4.17, .13, .12), (5.43, .07, .08)]:
        for j, dt in enumerate((-.0009, .0009)): y[j] += a * np.sin(2 * np.pi * f * q * (1 + dt) * t + j) * np.exp(-t * 4.2 / (d * l))
    return y * v * np.minimum(1, t / .004)
def dulcimer(m, v=1.):
    d = 2.6; t = np.arange(int(d * sr)) / sr; f = hz(m); y = np.zeros((2, len(t)))
    for h in range(1, 15): B = h * np.sqrt(1 + .00035 * h * h); a = np.sin(np.pi * h * .13) / h; e = np.exp(-t * (1.5 + h * .62)); y[0] += a * np.sin(2 * np.pi * f * B * .9994 * t) * e; y[1] += a * np.sin(2 * np.pi * f * B * 1.0006 * t + .4) * e
    return y * v * np.minimum(1, t / .002)
def drum(f0, f1, d, skin, v=1., pan=.5):
    t = np.arange(int(d * sr)) / sr; f = f1 + (f0 - f1) * np.exp(-t * 26); b = np.sin(2 * np.pi * np.cumsum(f) / sr) * np.exp(-t * 4.4 / d * 1.4); b += .35 * np.sin(2 * np.pi * np.cumsum(f * 1.59) / sr) * np.exp(-t * 11)
    s = lp(r.normal(size=len(t)), 3400) * np.exp(-t * 46) * skin * 2.2; y = (b + s) * v * np.minimum(1, t / .0015); return np.array([y * np.cos(pan * np.pi / 2), y * np.sin(pan * np.pi / 2)]) * 1.35
def brass(m, d, v=1.):   # opens as it swells
    L = int((d + .5) * sr); t = np.arange(L) / sr; e = np.minimum(1, t / (d * .7)) ** 1.6 * np.clip((d + .5 - t) / .5, 0, 1); y = np.zeros((2, L)); f = hz(m)
    for i in range(3):
        ph = np.cumsum(f * (1 + r.uniform(-.0025, .0025) + .0012 * np.sin(2 * np.pi * 4.4 * t + i))) / sr
        s = sum(np.sin(2 * np.pi * h * ph) * np.clip(1.25 * e - h * .055, 0, 1) for h in range(1, 20)); y += s * np.array([[.6 + .2 * (i - 1)], [.6 - .2 * (i - 1)]])
    return lp(y, 3200) * e * v / 5
class Tape:
    def __init__(s, L): s.n = int(L * sr); s.x = np.zeros((2, s.n))
    def put(s, y, at, g=1.): i = np.arange(y.shape[1]) + int(at * sr); i %= s.n; s.x[0] += np.bincount(i, y[0] * g, s.n); s.x[1] += np.bincount(i, y[1] * g, s.n)   # wraps round, so the loop has no seam
def room(x, l, m, lo=140, hi=4200):
    n = int(l * sr); t = np.arange(n) / sr; y = np.zeros_like(x)
    for c in (0, 1): ir = r.normal(size=n) * np.exp(-t * 6.2 / l) * np.minimum(1, t / .018); ir = lp(hp(ir, lo), hi, 2); ir /= np.sqrt((ir ** 2).sum()); y[c] = np.fft.irfft(np.fft.rfft(x[c]) * np.fft.rfft(ir, x.shape[1]), x.shape[1])
    return x * (1 - m) + (y + .3 * y[::-1]) * m * 1.25
def save(x, name, I, kb):
    x = hp(x, 28); x = np.tanh(x / np.abs(x).max() * 1.6) * .8; p = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', '2', '-i', '-', '-af', f'volume={I}dB,alimiter=limit=0.9', '-b:a', f'{kb}k', str(OUT / f'{name}.mp3')], input=x.T.astype('<f4').tobytes()); print(name, x.shape[1] / sr, p.returncode)

# calm: D minor, 60 to the minute, 16 bars of four. A low cello line, long held notes under it, a far bell and a few struck strings.
b = 1.; T = Tape(64 * b)
for at, d, ms in [(0, 16, (38, 45, 53)), (16, 16, (34, 46, 53)), (32, 16, (31, 43, 50)), (48, 16, (33, 45, 52))]:
    for m in ms: T.put(bow(m, d, .5, 3.2, 4, .2, 4, 2200), at * b, .5)
line = [(2, 3.4, 57), (5.5, 1.3, 56), (7, 4.5, 53), (12, 1.8, 52), (14, 1.8, 50), (18, 4.2, 53), (22.5, 1.3, 55), (24, 5, 58), (30, 1.8, 57), (34, 3.2, 55), (37.5, 1.3, 53), (39, 4.6, 50), (44, 3.3, 51), (50, 3, 52), (53.4, 1.4, 53), (55, 5.6, 49), (61, 2.4, 50)]
for at, d, m in line: T.put(bow(m, d, 1., .5, .8, 1., 2, 4200), at * b, .9)
for at, m, v in [(0, 50, .5), (16, 46, .34), (32, 50, .42), (48, 45, .36), (56.5, 57, .16)]: T.put(lp(bell(m, 1, 9), 1500), at * b, v * .55)
for at, m in [(9, 74), (9.5, 77), (10, 81), (27, 77), (27.5, 74), (28.25, 70), (42, 75), (42.5, 74), (43.5, 70), (58.5, 73), (59, 76), (60, 81)]: T.put(dulcimer(m, .34), at * b, .5)
w = r.normal(size=(2, T.n)); w = lp(hp(w, 160), 700); g = 1 + .7 * np.sin(2 * np.pi * np.arange(T.n) / T.n * 5); T.x += w * g * .035
save(room(T.x, 4.2, .5), 'calm', -4, 96)

# war: 118 to the minute, 32 bars. Cello eighths drive it, drums answer in threes against four, brass opens over the turn of every eight bars.
q = 60 / 118; T = Tape(32 * 4 * q); root = [38, 38, 38, 38, 34, 34, 39, 37, 38, 38, 41, 41, 34, 34, 33, 33, 38, 38, 38, 38, 43, 43, 39, 39, 34, 34, 31, 31, 33, 33, 33, 37]
pat = [0, 12, 0, 13, 0, 12, 15, 12]; pat2 = [0, 12, 7, 13, 0, 15, 12, 8]
for bar, m in enumerate(root):
    o = bar * 4 * q; quiet = bar in (16, 17); P = pat if bar % 4 < 2 else pat2
    for k in range(8):
        T.put(short(m + P[k] + (12 if m < 36 else 0), 1.), o + k * q / 2 + r.uniform(-.004, .004), (.95 if k in (0, 3, 6) else .62) * (.6 if quiet else 1))
        if bar >= 8 and not quiet and k % 2 == 1: T.put(short(m + P[k] + 24, .7), o + k * q / 2 + q / 4, .3)
    if not quiet:
        for at, g in ((0, 1), (.75, .55), (1.5, .85), (2.5, .7), (3, .95), (3.5, .5)): T.put(drum(168, 52, .95, .5, 1, .42), o + at * q, g * .8)
        if bar % 2: [T.put(drum(270, 118, .34, .9, 1, p), o + at * q, .4) for at, p in ((2.25, .7), (2.75, .3), (3.25, .7), (3.5, .35), (3.75, .65))]
        for k in range(16): T.put(drum(620, 330, .09, 1.6, 1, .75), o + k * q / 4, .13 * (1.7 if k % 4 == 0 else 1 if k % 3 == 0 else .55))
    else: T.put(drum(150, 48, 1.4, .3, 1), o, .9)
    if bar % 8 == 0: T.put(bell(50, 1, 7), o, .42)
    if bar % 8 in (6, 7): T.put(brass(m + 12, 3.6 * q, 1.), o, .62); T.put(brass(m + 19, 3.6 * q, 1.), o, .42)
mel = [(8, 6, 62), (9.5, 2, 65), (10, 6, 69), (11.5, 2, 68), (12, 8, 65), (14, 4, 64), (15, 4, 61), (16, 8, 62), (18, 4, 57), (19, 4, 60), (20, 6, 62), (21.5, 2, 67), (22, 8, 70), (24, 6, 69), (25.5, 2, 65), (26, 8, 62), (28, 6, 64), (29.5, 2, 69), (30, 4, 73), (31, 3.6, 76)]
for at, d, m in mel: T.put(bow(m, d * q * .97, 1., .14, .28, 1., 5, 6000), at * 4 * q, .72); T.put(bow(m - 12, d * q * .97, 1., .14, .28, .8, 3, 5000), at * 4 * q, .5)
save(room(T.x, 2.3, .28), 'war', -3, 112)
