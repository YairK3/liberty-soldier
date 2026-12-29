"""Score for the big moments: menu, bosses, extraction, stingers (docs/audio/momentsmus.md).
From the repo root:  python3 tools/music/moments.py menu|extract|boss-swarm|boss-tithe|stings ... [wav=/tmp/momentsmus/wav]
The writing is in moments_menu.py, moments_boss.py, moments_extract.py and moments_sting.py; this file holds the shared themes, the desk and the mastering.
It stands on perf.py (the players) and borrows the phrasing of swarm.py and the machine sounds of tithe.py, so the campaign shares its themes."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from perf import *
import perf
from swarm import line, tune, THEME as DROP, CH
import tithe as T
ARG = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a); WAV = ARG.get('wav')
# "The Oath": the Swarm motif (a fourth up, a step back, a fourth up) in the major: it doesn't fall onto the flat second, it climbs home.
OATH = tune('D3 1.5,G3 .5,F#3 1,B3 1,A3 3,F#3 .5,G3 .5,A3 1.5,D4 .5,C#4 1,B3 1,A3 2,F#3 1,E3 1,D3 1.5,G3 .5,F#3 1,B3 1,D4 2.5,C4 .5,Bb3 1,A3 1.5,B3 .5,C#4 1,E4 1,D4 4')
tr = lambda notes, sh=0, k=1.: [(p + sh, d * k) for p, d in notes]
M = midi
class Desk(Bus):
    """a perf bus that follows the song's rubato (song.warp: written beat -> played beat)"""
    def at(s, y, beat, gain, pan, human): w = getattr(s.song, 'warp', None); super().at(y, w(beat) if w else beat, gain, pan, human)
def desk(S):
    def B(stem, room=.25, gain=1., **e): return Desk(S, stem, room, (lambda y: eq(y, **e)) if e else None, gain)
    return B
def pat(bus, bar, steps, gain, lift=1., p=-4, n=2, w=.6, skin=.8, pan=0., kind='taiko'):
    bus.pat(kind, bar, steps, gain, lift, p=p, players=n, width=w, skin=skin, pan=pan)
def pad(bus, inst, ps, beat, dur, d0, d1, gain=.6, att=.5, rel=.8, players=2, wide=.6, d2=None, over=.3):  # a chord of held voices, spread over the stage
    for j, p in enumerate(ps):
        if p is None: continue
        c = [(0, d0), (.5, d1), (1, d0 if d2 is None else d2)]; x = (j / max(1, len(ps) - 1) - .5) * 2 * wide
        if inst[:3] == 'gm:': bus.gm(int(inst[3:]), p, beat, dur + over, c, gain=gain, pan=x, voices=max(2, players), att=att, rel=rel)
        else: bus.hold(inst, p, beat, dur + over, c, players=players, gain=gain, pan=x, att=att, rel=rel)
def sub(f0, f1, sec, dec=.3):  # sine drop
    n = int(sec * SR); t = np.arange(n) / SR; y = np.sin(2 * pi * np.cumsum(f1 + (f0 - f1) * np.exp(-t / .06)) / SR) * np.exp(-t / (sec * dec)) * np.minimum(1, t / .004); y[-2000:] *= np.linspace(1, 0, 2000); return (y * .5).astype('float32')
def rumble(rng, sec, lo=28, hi=110):  # the ground moving
    n = int(sec * SR); y = filt(rng.randn(n)[:, None], 'bandpass', (lo, hi))[:, 0]; return norm(y * np.sin(pi * np.linspace(0, 1, n) ** .7) ** 1.5 * (.4 + slow(rng, n, 5)))
def riser(sec, f0, f1, rng):  # a climbing tone in octaves with air, for the end of a section
    n = int(sec * SR); u = np.linspace(0, 1, n); f = f0 * (f1 / f0) ** (u ** 1.3); ph = 2 * pi * np.cumsum(f) / SR
    y = (np.sin(ph) + .5 * np.sin(2.01 * ph) + .3 * np.sin(3 * ph)) * .5 + filt(rng.randn(n)[:, None], 'bandpass', (500, 2600))[:, 0] * .5; y = y * u ** 2.4; y[-900:] *= np.linspace(1, 0, 900); return (y * .3).astype('float32')
def dip(S, beats, depth, rel=.16):  # side chain curve over the loop
    g = np.zeros(S.n); d = np.exp(-np.arange(int(rel * 5 * SR)) / SR / rel); k = int(.004 * SR); d[:k] = np.linspace(0, 1, k)
    for b in beats: i = int(b * S.spb * SR); j = min(S.n, i + len(d)); g[i:j] = np.maximum(g[i:j], d[:j - i])
    return (1 - depth * g)[:, None]
# ---------------------------------------------------------------- mastering
def master(folder, songs, target, levels, loud, lufs_=-16., mono=(), top=.86, q=4.5, ease=.8):
    """songs = { section: Score }. target: loudness of every stem over all sections; each section's loudest level is pulled `ease` of the way to the common loudness;
    tails ring into the next section; one limiter curve, taken from the loudest sums over the whole cycle, is applied to all stems."""
    raw = {}
    for x, S in songs.items():
        raw[x] = o = {}
        for b in S.buses: o[b.name] = o.get(b.name, 0) + b.out()
        for st, c in getattr(S, 'dips', {}).items(): o[st][:S.n] *= c
        S.buses = []
        if getattr(S, 'ride', None):  # the hand on the fader: [(bar, dB)], over the whole section; the ringing tail keeps the last value
            r = np.interp(np.arange(max(map(len, o.values()))) / (S.n / S.bars), *zip(*S.ride))
            for st in target: o[st] = o[st] * db(r[:len(o[st])])[:, None]
        for st in stems_(target): o[st] = image(o[st])
        for st in mono: o[st] = np.repeat(o[st].mean(1, keepdims=True), 2, 1)
    stems = list(target); ks = list(songs); n = songs[ks[0]].n; f = {}
    for st in stems: f[st] = db(target[st] - lufs(np.concatenate([raw[x][st][:n] for x in ks])))
    mixed = lambda o, l: sum(o[s] * g for s, g in levels[l].items())
    for x in ks:
        for st in stems: raw[x][st] = raw[x][st] * f[st]
    L = {x: lufs(mixed(raw[x], loud)[:n]) for x in ks}; mean = np.mean(list(L.values()))
    for x in ks:
        for st in stems: raw[x][st] = raw[x][st] * db((mean - L[x]) * ease)
    out = {}; m = int(.04 * SR); w = np.linspace(1, 0, m)[:, None]
    for i, x in enumerate(ks):
        out[x] = {}
        for st in stems:
            z = raw[x][st][:n].copy(); t = raw[ks[i - 1]][st][n:].copy(); t[:m] = t[:m] * (1 - w) + raw[x][st][n:n + m] * w; z[:len(t)] += t[:n]; out[x][st] = z
    del raw; cat = {st: np.concatenate([out[x].pop(st) for x in ks]).astype('float32') for st in stems}
    low = np.ones(len(cat[stems[0]]))
    for _ in range(2):
        g = db(lufs_ - lufs(mixed(cat, loud))); c = np.ones(len(cat[stems[0]]))
        for l in levels: y = mixed(cat, l) * g; c = np.minimum(c, curve_of(y, top))
        low *= c
        for st in stems: cat[st] *= (g * c)[:, None].astype('float32')
    print(f'== {folder}: {len(ks)} x {n / SR:.3f} s ({n} samples), limiter at most {20 * np.log10(low.min()):.1f} dB'); os.makedirs(folder, exist_ok=True)
    for i, x in enumerate(ks):
        p = {st: cat[st][i * n:(i + 1) * n] for st in stems}
        print(f'  {x}: ' + '  '.join(f'{l} {lufs(mixed(p, l)):.1f} ({np.abs(mixed(p, l)).max():.2f})' for l in levels), '|', ' '.join(f'{st} {lufs(p[st]):.1f}' for st in stems))
        for st in stems:
            encode(p[st][:, :1] if st in mono else p[st], f'{folder}/{x}-{st}.ogg', q)
            if WAV: os.makedirs(f'{WAV}/{os.path.basename(folder)}', exist_ok=True); sf.write(f'{WAV}/{os.path.basename(folder)}/{x}-{st}.wav', p[st], SR, subtype='FLOAT')
stems_ = list
def image(y, side=.74, below=130):  # the hall leaves the channels almost unrelated: lows go to the middle, the sides come in a little
    s = (y[:, :1] - y[:, 1:]) / 2; m = (y[:, :1] + y[:, 1:]) / 2; s = filt(s, 'highpass', below) * side; return np.concatenate([m + s, m - s], 1).astype('float32')
def db(x): return 10 ** (x / 20)
def curve_of(y, ceil, rel=.09):  # gain curve of a look-ahead limiter, circular
    from scipy.ndimage import maximum_filter1d as mx, uniform_filter1d as uf
    k = int(.004 * SR); r = int(rel * SR) | 1; need = np.minimum(1, ceil / np.maximum(np.abs(y).max(1), 1e-9)); g = -mx(-need, 2 * k + 1, mode='wrap'); g = -mx(-g, r, mode='wrap'); g = uf(g, r, mode='wrap')
    return uf(np.minimum(g, -mx(-need, 2 * k + 1, mode='wrap')), k, mode='wrap')
def one(path, S, lufs_, top=.8, tail=1., cut=None):  # a stinger: everything rings out, then a fade
    y = image(sum(np.pad(x, ((0, 24 * SR - len(x)), (0, 0))) for x in (b.out() for b in S.buses))); pk = np.abs(y).max(1); y = y[max(0, np.argmax(pk > pk.max() * .01) - 60):]; pk = np.abs(y).max(1)
    n = min(np.nonzero(pk > pk.max() * .003)[0][-1], int((cut or 24) * SR)); y = y[:n]; f = int(tail * SR); y[-f:] *= np.linspace(1, 0, f)[:, None] ** 1.6
    for _ in range(2): y = y * db(lufs_ - lufs(y)); y = limit(np.concatenate([y, np.zeros((SR, 2))]), top)[:len(y)]
    os.makedirs(os.path.dirname(path), exist_ok=True); encode(y, path, 5); print(f'{path} {len(y) / SR:.2f} s  {lufs(y):.1f} LUFS  peak {np.abs(y).max():.2f}')
if __name__ == '__main__':
    import importlib
    for w in [a for a in sys.argv[1:] if '=' not in a] or ['menu', 'extract', 'boss-swarm', 'boss-tithe', 'stings']:
        m = importlib.import_module({'menu': 'moments_menu', 'extract': 'moments_extract', 'boss-swarm': 'moments_boss', 'boss-tithe': 'moments_boss', 'stings': 'moments_sting'}[w]); m.make(w)
