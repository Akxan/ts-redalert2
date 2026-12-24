"""What walks and rolls: boots, paws, machine legs, tracks, wheels, air cushions and hulls on every kind of ground.

Nothing here is a burst of filtered noise. A sound is the sum of the events that make it in nature, hundreds to a hundred
thousand of them, each with its own moment, strength and tone: grains that jump, bonds that break, drops, bubbles, links and
heels that strike. They follow the force of the foot or wheel, set each other off, and most are weak and few are strong.
"""
import zlib

import numpy as np
from scipy import signal

from dsp import SR, add, db, lp, rng, size, tv_filter
from registry import sound


# ------------------------------------------------------------ chance

def pick(name, v, count, k, low, high):
    """Value k of variant v. The variants of a sound share the range evenly and in mixed order, so no two are alike."""
    order = rng(zlib.crc32(f'{name}/{k}'.encode())).permutation(count)
    return low + (high - low) * (order[v] + 0.5) / count


def clock(seconds):
    """Number of samples and their times."""
    n = size(seconds)
    return n, np.arange(n) / SR


def strike(t, at, up, fall):
    """Force of something that comes down: there at once, gone slower. Highest value 1."""
    s = np.maximum(0, t - at)
    top = fall / (up + fall) * (up / (up + fall)) ** (up / fall)
    return (1 - np.exp(-s / up)) * np.exp(-s / fall) / top


def shove(t, at, grow, fall):
    """Force that grows until it lets go at the moment `at`."""
    return np.exp(np.minimum(0, t - at) / grow - np.maximum(0, t - at) / fall)


def swell(t, at, up, fall):
    """Soft hill."""
    return np.exp(-np.where(t < at, (t - at) / up, (t - at) / fall) ** 2)


def sway(r, n, slowest, fastest, depth, tilt=0.5):
    """Random movement around 0 between two speeds (Hz), standard deviation `depth`. Runs into its own start after n samples."""
    f = np.fft.rfftfreq(n, 1 / SR)
    use = (f >= slowest * 0.5) & (f <= fastest) & (f > 0)
    if not use.any():
        return np.zeros(n)
    spectrum = np.zeros(len(f), complex)
    spectrum[use] = (r.standard_normal(use.sum()) + 1j * r.standard_normal(use.sum())) / np.maximum(f[use], slowest) ** tilt
    x = np.fft.irfft(spectrum, n)
    return x / (np.std(x) + 1e-12) * depth


def lumps(r, n, depth=0.55, slowest=9, fastest=140):
    """Ground never gives way evenly: factor around 1 for a force."""
    return np.exp(np.clip(sway(r, n, slowest, fastest, depth), -2.5 * depth, 2.2 * depth))


# ------------------------------------------------------------ many small events

def moments(r, count, density):
    """`count` moments in samples, more of them where `density` is high."""
    c = np.cumsum(density)
    return np.interp(r.uniform(0, c[-1], count), c, np.arange(len(density)))


def lay(n, start, waves, wrap=False):
    """Adds many short waves (k, m) at the samples `start` (k)."""
    m = waves.shape[1]
    x = np.bincount((start[:, None] + np.arange(m)[None, :]).ravel(), waves.ravel(), n + m)
    if wrap:
        x[:len(x) - n] += x[n:]
    return x[:n]


def snaps(r, n, at, freq, gain, q, climb=None, wrap=False):
    """Each event is a wave of its own that dies away within about q swings. climb: share by which it rises while it dies."""
    out = np.zeros(n)
    freq = np.clip(freq, 25, SR * 0.44)
    decay = np.pi * freq / np.maximum(q, 0.3)
    length = np.ceil(np.log2(np.maximum(16, 6.2 / decay * SR))).astype(int)
    # What is set in motion and stops again leaves no pressure behind: the wave has to add up to nothing, otherwise every grain
    # would rumble. That fixes the phase.
    w, soft = 2 * np.pi * freq, decay + 5 * freq
    phase = np.arctan2(-w * (1 / (decay ** 2 + w ** 2) - 1 / (soft ** 2 + w ** 2)), decay / (decay ** 2 + w ** 2) - soft / (soft ** 2 + w ** 2)) \
        + np.pi * r.integers(0, 2, len(freq))
    at = np.mod(at, n) if wrap else np.minimum(at, n - 1)
    start = np.floor(at).astype(int)
    late = (at - start) / SR
    for k in np.unique(length):
        m = min(2 ** k, n)
        chosen = np.flatnonzero(length == k)
        for part in np.array_split(chosen, max(1, len(chosen) * m // 3_000_000)):
            t = np.maximum(0, np.arange(m)[None, :] / SR - late[part, None])
            f, d = freq[part, None], decay[part, None]
            turn = 2 * np.pi * f * t
            if climb is not None:
                turn = turn * (1 + 0.5 * climb[part, None] * d * t)
            waves = gain[part, None] * np.exp(-d * t) * (1 - np.exp(-t * f * 5)) * np.sin(turn + phase[part, None])
            out += lay(n, start[part], waves, wrap)
    return out


def cloud(r, n, count, force, tone, spread=0.7, q=(0.6, 1.6), heavy=1.1, couple=0.35, family=0.4, family_ms=4.0, wrap=False, top=2.3):
    """Grains, crumbs, drops. force: curve (n); where it is weak there are fewer events and weaker ones. tone: usual tone in Hz,
    number or curve. spread: octaves by which they differ. heavy: how unequal their strength is. couple: strong ones are bigger
    and so lower. family: share that is set off by another one a moment before, as grains push each other."""
    count = int(count)
    if count < 1:
        return np.zeros(n)
    force = force / (np.max(force) + 1e-12)
    at = moments(r, count, np.sqrt(force))
    strength = r.standard_normal(count)
    child = np.flatnonzero(r.uniform(size=count) < family)
    if 0 < len(child) < count:
        parent = r.choice(np.setdiff1d(np.arange(count), child), len(child))
        at[child] = at[parent] + r.exponential(family_ms / 1000 * SR, len(child))
        strength[child] = strength[parent] - np.abs(r.normal(0.3, 0.8, len(child)))
    strength = np.clip(strength, -4, top)
    where = at.astype(int) % n if wrap else np.minimum(at.astype(int), n - 1)
    f = (tone if np.ndim(tone) == 0 else np.asarray(tone)[where]) * 2 ** (spread * r.standard_normal(count) - couple * strength)
    swings = np.exp(r.uniform(np.log(q[0]), np.log(q[1]), count))
    return snaps(r, n, at, f, np.exp(heavy * strength) * np.maximum(force[where], 1e-6) ** 0.25, swings, None, wrap)


def fizz(r, n, count, force, small=0.2, large=6.0, tail=0.6, heavy=0.6, wrap=False, damp=1.4, hinze=1.0):
    """Air bubbles in water. Radii in millimetres, spread as in breaking waves: many small ones, few big ones."""
    count = int(count)
    if count < 1:
        return np.zeros(n)
    radii = np.geomspace(small, large, 400)
    many = np.where(radii < hinze, (radii / hinze) ** -1.5, (radii / hinze) ** -3.33) * np.gradient(radii)
    c = np.cumsum(many)
    radius = np.interp(r.uniform(0, c[-1], count), c, radii)
    force = force / (np.max(force) + 1e-12)
    at = moments(r, count, np.sqrt(force))
    where = at.astype(int) % n
    m = radius / 1000
    decay = (0.13 / m + 0.0072 * m ** -1.5) * damp * r.uniform(0.7, 1.7, count)
    f = 3260 / radius
    gain = (radius / hinze) ** tail * np.exp(heavy * np.clip(r.standard_normal(count), -3, 2.0)) * np.maximum(force[where], 1e-6) ** 0.25
    if wrap:   # in a loop no single bubble may be recognised when it comes round again: the loudest are many
        gain = np.minimum(gain, np.quantile(gain, max(0.85, 1 - 60 / count)))
    climb = r.uniform(0, 0.10, count) + (r.uniform(size=count) < 0.10) * r.uniform(0, 0.25, count)
    return snaps(r, n, at, f, gain, np.pi * f / decay, climb, wrap)


def blips(r, n, count, force, small=0.9, large=5.0, wrap=False):
    """The few bubbles that are big and lonely enough to be heard one by one: short climbing tones, the sign of water."""
    return fizz(r, n, count, force, small, large, 0.35, 0.55, wrap, 0.95, 2.2)


def pops(r, n, count, force, low, high, q=(1.8, 4.5), heavy=0.7, climb=0.2, wrap=False):
    """Air that breaks through mud or a hollow in water that closes: short, hollow, a little rising."""
    count = int(count)
    if count < 1:
        return np.zeros(n)
    force = force / (np.max(force) + 1e-12)
    at = moments(r, count, np.sqrt(force))
    f = np.exp(r.uniform(np.log(low), np.log(high), count))
    gain = np.exp(heavy * np.clip(r.standard_normal(count), -3, 1.8)) * (low / f) ** 0.35 * np.maximum(force[at.astype(int) % n], 1e-6) ** 0.25
    return snaps(r, n, at, f, gain, np.exp(r.uniform(np.log(q[0]), np.log(q[1]), count)), r.uniform(0, climb, count), wrap)


def stones(r, n, at, tone, gain):
    """Small stones that knock together: each has a few high tones that die within hundredths of a second. at in seconds."""
    k = 6
    count = len(at)
    f = tone[:, None] * np.concatenate([np.ones((count, 1)), r.uniform(1.25, 3.6, (count, k - 1))], 1)
    q = r.uniform(5, 16, (count, k))
    loud = gain[:, None] * r.uniform(0.3, 1, (count, k)) / np.array([1, 1.3, 1.6, 1.9, 2.2, 2.6])
    start = np.repeat(at * SR, k) + r.uniform(0, 2, count * k)
    return snaps(r, n, start, f.ravel(), loud.ravel(), q.ravel())


# ------------------------------------------------------------ blows

def lowest_phase(level_db, m):
    """Sound with this spectrum (m // 2 + 1 values) whose force comes at once, as with a blow."""
    cepstrum = np.fft.irfft(level_db / 8.686, m)
    fold = np.zeros(m)
    fold[0], fold[m // 2] = 1, 1
    fold[1:m // 2] = 2
    return np.fft.irfft(np.exp(np.fft.rfft(cepstrum * fold)), m)


def body(r, low, high, up=12.0, down=9.0, ripple=4.0, width=0.3, dead=0.05, m=8192):
    """Answer of something without a tone of its own to a blow: soil, boot and leg. Falls outside of low..high (Hz) by up and
    down dB per octave. ripple: dB by which neighbouring tones differ by chance, every `width` octaves; most of that is the same
    in all variants, for it is the same ground. dead: seconds until still."""
    f = np.maximum(np.fft.rfftfreq(m, 1 / SR), 8.0)
    knots = np.arange(2, 16, width)
    chance = 0.75 * rng(zlib.crc32(f'{low}/{width}'.encode())).normal(0, ripple, len(knots)) + 0.6 * r.normal(0, ripple, len(knots))
    level = -up / 2 * np.log2(1 + (low / f) ** 2) - down / 2 * np.log2(1 + (f / high) ** 2) + np.interp(np.log2(f), knots, chance)
    x = lowest_phase(level, m) * np.exp(-np.arange(m) / SR / dead)
    return x / np.sqrt(np.sum(x ** 2))


def tint(name, r, ripple=3.5, own=1.5, width=0.24, dead=0.02):
    """Colour that the same boot on the same ground gives to everything: some tones are favoured, always the same ones. The
    variants share it, apart from `own` dB. High tones are favoured less, there are too many of them to stand out."""
    m = 4096
    octave = np.log2(np.maximum(np.fft.rfftfreq(m, 1 / SR), 40.0))
    knots = np.arange(5, 15.5, width)
    level = rng(zlib.crc32(name.encode())).normal(0, ripple, len(knots)) + r.normal(0, own, len(knots))
    level *= 1 / (1 + 2.0 ** (1.1 * (knots - np.log2(3200))))
    x = lowest_phase(signal.savgol_filter(np.interp(octave, knots, level), 5, 1), m) * np.exp(-np.arange(m) / SR / dead)
    return x / np.sqrt(np.sum(x ** 2))


def touch(seconds, power=1.4):
    """Force while two things touch."""
    m = max(3, size(seconds))
    x = np.sin(np.pi * (np.arange(m) + 0.5) / m) ** power
    return x / x.sum()


def through(x, answer):
    return signal.fftconvolve(x, answer)[:len(x)]


def blow(r, n, hits, answer):
    """hits: (time, gain, seconds of contact). A heel never lands flat: each blow is three touches."""
    force = np.zeros(n)
    for at, gain, contact in hits:
        for k in range(3):
            add(force, touch(contact * r.uniform(0.75, 1.35)), at + (k > 0) * r.uniform(0.15, 2.2) * contact, gain * (1, 0.55, 0.3)[k] * r.uniform(0.6, 1.2))
    return through(force, answer)


def ring(r, n, hits, tones, t60, radiate=0.6):
    """Body with tones of its own. hits: (time, gain, contact seconds); each place that is hit wakes them in another mixture.
    radiate: how much worse low tones leave the body."""
    m = min(n, size(np.max(t60) * 1.15))
    wave = np.exp((-6.908 / t60 + 2j * np.pi * tones)[:, None].astype(np.complex64) * (np.arange(m, dtype=np.float32) / SR)[None, :])
    out = np.zeros(n)
    for at, gain, contact in hits:
        amp = r.normal(0, 1, len(tones)) * (tones / 300) ** radiate / (1 + (tones * contact * 1.6) ** 2)
        add(out, through((amp.astype(np.complex64) @ wave).imag.astype(float), touch(contact * 0.5)), at, gain)
    return out


# ------------------------------------------------------------ putting together

LOW_LOSS = signal.butter(2, 90, 'high', fs=SR, output='sos')
HIGH_LIFT = signal.butter(1, 1700, 'high', fs=SR, output='sos')


def level(x):
    """Strength of the whole sound for the ear, as if it lasted a tenth of a second."""
    y = signal.sosfilt(LOW_LOSS, x)
    y += 0.58 * signal.sosfilt(HIGH_LIFT, y)
    return np.sqrt(np.sum(y ** 2) / (0.1 * SR)) + 1e-12


def blend(*parts):
    """(sound, dB): each part is brought to its level first."""
    return sum(x / level(x) * db(gain) for x, gain in parts)


def air(r, x, gain_db=-24, t60=0.16, bright=3500):
    """The ground around and the things on it throw a little back, in all variants the same."""
    m = size(min(0.4, t60 * 1.2))
    t = np.arange(m) / SR
    tail = lp(rng(int(t60 * 1000)).standard_normal(m) * np.exp(-6.908 * t / t60) * np.minimum(1, t / 0.004), bright, 1)
    tail *= db(gain_db) / np.sqrt(np.sum(tail ** 2))
    tail[0] = 1
    return through(x, tail)


def calm(x, limit=6.0):
    """Bends what stands out more than `limit` times the usual level."""
    top = limit * np.sqrt(np.mean(x ** 2))
    over = np.abs(x) > 0.6 * top
    y = x.copy()
    y[over] = np.sign(x[over]) * top * (0.6 + 0.4 * np.tanh((np.abs(x[over]) / top - 0.6) / 0.4))
    return y


# ------------------------------------------------------------ the foot

class Foot:
    """Moments and weights of one step: heel, ball of the foot, push off. Each number is another way to walk."""

    def __init__(self, name, v, count=8, start=0.008, slow=1.0):
        def p(k, low, high):
            return pick(name, v, count, k, low, high)
        self.p = p
        self.weight = p('weight', 0.8, 1.25)
        self.heel = start
        self.ball = start + p('ball', 0.060, 0.120) * slow
        self.push = self.ball + p('push', 0.070, 0.125) * slow
        self.hard = p('hard', 0.75, 1.2)
        self.flat = p('flat', 0.55, 1.0)
        self.off = p('off', 0.3, 1.0)
        self.grain = p('grain', -1, 1)
        self.scuff = p('scuff', 0.3, 1.2)

    def load(self, t, up=0.004, fall=0.028, flat_up=0.007, flat_fall=0.040, off=0.25, grow=0.030, let=0.012):
        """How fast the ground gives way under the foot."""
        return self.hard * strike(t, self.heel, up, fall * self.weight) + 0.8 * self.flat * strike(t, self.ball, flat_up, flat_fall * self.weight) \
            + off * self.off * shove(t, self.push, grow, let)

    def cloth(self, r, n, t):
        """Trousers brush against each other while the other leg passes."""
        force = (strike(t, self.ball + self.p('cloth', -0.03, 0.05), 0.035, 0.05)) * lumps(r, n, 0.5, 12, 80)
        return cloud(r, n, 3500, force, 2100, 0.8, (0.5, 0.9), 0.5, 0.1, 0.4, 7)

    def blows(self, heel, ball, share=0.55, off=0.0):
        """Contact times (seconds) of heel and ball."""
        return [(self.heel, self.hard, heel * self.weight ** 0.3), (self.ball, share * self.flat, ball * self.weight ** 0.3)] + ([(self.push, off * self.off, ball * 1.3)] if off else [])


# ------------------------------------------------------------ steps on dry ground

@sound('stepEarth', variants=8, lufs=-24, end=0.06, low=75)
def step_earth(r, v):
    """Firm soil: a dull tread, crumbs break, a few small stones shift."""
    f = Foot('earth', v)
    n, t = clock(0.6)
    load = f.load(t) * lumps(r, n)
    thump = blow(r, n, f.blows(0.0075, 0.013), body(r, 75, 190 / f.weight ** 0.5, 9, 10, 4, 0.35, 0.04))
    clod = blow(r, n, f.blows(0.0026, 0.0042, 0.7), body(r, 280, 850, 9, 9, 5, 0.25, 0.010))
    crumbs = cloud(r, n, 1100, load, 1150 * 2 ** (-0.25 * f.grain), 0.85, (0.6, 1.5), 1.25, 0.4, 0.5, 5)
    small = cloud(r, n, 60 + 24 * f.grain, load, 3200 * 2 ** (-0.4 * f.grain), 0.45, (1.2, 5), 1.0, 0.3, 0.3, 9)
    dust = cloud(r, n, 2600, load + 0.3 * f.scuff * shove(t, f.push, 0.03, 0.02), 3600, 0.9, (0.5, 1.0), 0.8, 0.2, 0.4, 6)
    flung = cloud(r, n, 16, strike(t, f.push + 0.03, 0.02, 0.07), 2600, 0.6, (0.8, 2.5), 0.9)
    x = through(blend((clod, -4), (crumbs, -3 + 1.5 * f.grain), (small, -13 + 3 * f.grain), (dust, -14 + 3 * f.scuff)), tint('earth', r))
    return air(r, blend((thump, -5), (x, 0), (flung, -26), (f.cloth(r, n, t), -26)))


@sound('stepGrass', variants=8, lufs=-25, end=0.08, start=0.003, low=75)
def step_grass(r, v):
    """Blades brush along the boot and spring back, stalks bend and break, the soil below is soft."""
    f = Foot('grass', v, 8, 0.036)
    n, t = clock(0.75)
    brush = (f.scuff * shove(t, f.heel, 0.014, 0.030) + 0.6 * strike(t, f.ball, 0.012, 0.045) + 0.75 * f.off * strike(t, f.push - 0.02, 0.025, 0.060)) * lumps(r, n, 0.65, 12, 160)
    load = f.load(t, 0.007, 0.034, 0.012, 0.050, 0.3) * lumps(r, n)
    thump = blow(r, n, f.blows(0.012, 0.018, 0.6), body(r, 70, 180, 9, 10, 4, 0.35, 0.045))
    blades = cloud(r, n, 11000, brush, 3000 * 2 ** (0.25 * f.grain), 0.85, (0.5, 1.0), 0.65, 0.2, 0.6, 9)
    flicks = cloud(r, n, 260, brush, 3600, 0.6, (0.8, 2.0), 1.0, 0.3, 0.6, 5)
    stalks = cloud(r, n, 300, load, 1600, 0.8, (0.7, 2.2), 1.2, 0.35, 0.5, 5)
    mat = cloud(r, n, 2600, load, 850, 0.8, (0.5, 1.0), 0.8, 0.3, 0.5, 7)
    x = through(blend((blades, 0 + 1.5 * f.scuff), (flicks, -8 + 2 * f.grain), (stalks, -4 + 2 * f.grain), (mat, -3)), tint('grass', r, 2.2))
    return air(r, blend((thump, -7), (x, 0)), -27)


@sound('stepSand', variants=8, lufs=-25, end=0.08, low=75)
def step_sand(r, v):
    """Fine grains shear and give way. None of them can be heard alone, only how the layers slide; a few are thrown."""
    f = Foot('sand', v)
    n, t = clock(0.75)
    load = f.load(t, 0.010, 0.042, 0.014, 0.055, 0.45, 0.045, 0.022)
    slide = load * lumps(r, n, 0.55, 9, 180)
    thump = blow(r, n, f.blows(0.017, 0.024), body(r, 60, 150, 9, 10, 3, 0.35, 0.04))
    faster = 0.65 + 0.7 * load / np.max(load)
    coarse = cloud(r, n, 9000, slide, 1250 * 2 ** (0.25 * f.grain) * faster, 0.95, (0.5, 1.0), 0.95, 0.35, 0.6, 7)
    shell = cloud(r, n, 420 + 160 * f.grain, slide, 2100, 0.7, (0.7, 1.8), 1.15, 0.35, 0.5, 6)
    fine = cloud(r, n, 12000, slide * (0.5 + 0.8 * strike(t, f.push - 0.03, 0.02, 0.05)), 3900 * faster, 0.7, (0.5, 0.8), 0.75, 0.15, 0.5, 9)
    fall = cloud(r, n, 5000, strike(t, f.push + 0.02, 0.03, 0.08), 4300, 0.6, (0.5, 0.8), 0.6, 0.1, 0.2)
    x = through(blend((coarse, 0), (shell, -11 + 2 * f.grain), (fine, -9 + 2 * f.scuff)), tint('sand', r, 2.5, 1.2))
    return air(r, blend((thump, -9), (x, 0), (fall, -22 + 3 * f.off), (f.cloth(r, n, t), -27)), -29)


@sound('stepPaved', variants=8, lufs=-26, end=0.06, low=75)
def step_paved(r, v):
    """Rubber heel on asphalt: short and dull, a little grit under the sole."""
    f = Foot('paved', v, 8, 0.006)
    n, t = clock(0.55)
    load = f.load(t, 0.002, 0.012, 0.004, 0.018, 0.30, 0.022, 0.010) * lumps(r, n, 0.6, 15, 200)
    knock = blow(r, n, f.blows(0.0036, 0.0056, 0.5), body(r, 125, 430, 9, 9, 5, 0.3, 0.024))
    tock = blow(r, n, f.blows(0.0019, 0.0028, 0.6), body(r, 330, 950, 9, 9, 6, 0.25, 0.012))
    clap = blow(r, n, f.blows(0.0009, 0.0013, 0.8), body(r, 900, 2300, 9, 9, 5, 0.25, 0.008))
    grit = cloud(r, n, 150 + 90 * f.grain, load, 3900, 0.65, (0.8, 3), 1.2, 0.35, 0.4, 5)
    rub = cloud(r, n, 2600, load, 2300, 0.8, (0.5, 1.0), 0.8, 0.2, 0.4)
    x = through(blend((tock, -1), (clap, -8), (grit, -12 + 3 * f.grain), (rub, -14 + 3 * f.scuff)), tint('paved', r))
    return air(r, blend((knock, -4), (x, 0), (f.cloth(r, n, t), -25)), -20, 0.24)


@sound('stepRock', variants=8, lufs=-26, end=0.06, low=75)
def step_rock(r, v):
    """Bare rock: harder than asphalt, the sole scrapes, small stones shift."""
    f = Foot('rock', v, 8, 0.006)
    n, t = clock(0.6)
    load = f.load(t, 0.003, 0.018, 0.005, 0.026, 0.45, 0.028, 0.012) * lumps(r, n, 0.65, 12, 180)
    knock = blow(r, n, f.blows(0.0030, 0.0048, 0.55), body(r, 130, 430, 9, 8, 5, 0.3, 0.024))
    clap = blow(r, n, f.blows(0.0008, 0.0012, 0.75), body(r, 850, 2300, 9, 9, 6, 0.25, 0.009))
    grit = cloud(r, n, 420 + 160 * f.grain, load, 3300, 0.65, (0.8, 3), 1.25, 0.35, 0.5, 6)
    scrape = cloud(r, n, 3600, load * (0.5 + f.scuff * shove(t, f.push, 0.03, 0.015)), 2400, 0.8, (0.5, 1.2), 0.85, 0.25, 0.4)
    k = 3 + v % 4
    pebbles = stones(r, n, r.choice([f.heel, f.ball, f.push], k, p=[0.35, 0.4, 0.25]) + np.minimum(r.exponential(0.022, k), 0.07), r.uniform(1700, 4000, k), np.exp(np.clip(r.normal(-0.4, 0.6, k), -2, 0.3)))
    x = through(blend((clap, -5), (grit, -6 + 2 * f.grain), (scrape, -9 + 3 * f.scuff)), tint('rock', r))
    return air(r, blend((knock, -3), (x, 0), (pebbles, -17 + 2 * f.grain), (f.cloth(r, n, t), -26)), -20, 0.26)


# ------------------------------------------------------------ steps on wet ground

def suction(r, n, force, tones, widths, count=6000, flutter=0.8):
    """Air and slime drawn through a narrow gap: a fluttering rush whose hollow tones move as the gap opens. tones: curves (n), Hz."""
    source = cloud(r, n, count, force * lumps(r, n, flutter, 25, 170), 1700, 1.3, (0.5, 0.9), 0.95, 0.25, 0.6, 3)
    at = np.arange(n) / SR
    return tv_filter(source, lambda t, f: 0.05 + sum(1 / (1 + ((f / np.interp(t, at, tone) - 1) / width) ** 2) for tone, width in zip(tones, widths)), 512)


@sound('stepMud', variants=8, lufs=-24, end=0.08, low=75)
def step_mud(r, v):
    """The boot sinks in and presses air and water out, the mud holds it until it lets go with a wet pop."""
    f = Foot('mud', v, 8, 0.010, 1.1)
    n, t = clock(0.85)
    load = f.load(t, 0.008, 0.034, 0.013, 0.050, 0) * lumps(r, n, 0.7, 18, 110)
    lift = f.push + f.p('lift', 0.02, 0.08)
    suck = f.off * shove(t, lift, f.p('suck', 0.030, 0.055), 0.010)
    go = strike(t, lift, 0.004, 0.022)
    thump = blow(r, n, f.blows(0.013, 0.019, 0.6), body(r, 65, 180, 9, 10, 4, 0.35, 0.045))
    slap = blow(r, n, f.blows(0.0019, 0.0027, 0.8) + [(lift, 0.5 * f.off, 0.0022)], body(r, 380, 1250, 6, 8, 5, 0.28, 0.011))
    squash = cloud(r, n, 2600, load, 950 * 2 ** (0.2 * f.grain), 0.9, (0.5, 1.2), 1.05, 0.35, 0.6, 5)
    spatter = cloud(r, n, 1300, f.load(t, 0.004, 0.020, 0.006, 0.028, 0) + 0.7 * f.off * go, 3000, 0.8, (0.5, 1.1), 1.0, 0.3, 0.4, 4)
    base = f.p('base', 330, 540)
    draw = suction(r, n, suck, [base * np.interp(t, [0, lift - 0.07, lift + 0.012], [1, 1, f.p('open', 1.4, 2.5)]) * k for k in (1, 2.7)], (0.3, 0.36))
    air_out = pops(r, n, 38, load, 330, 1900, heavy=0.8)
    letgo = pops(r, n, 9, go, 380, 1500, (1.4, 3.5), 0.6, 0.35)
    wet = fizz(r, n, 700, load + 1.2 * f.off * go, 0.25, 5)
    x = through(blend((slap, -5), (squash, -1), (spatter, -9), (air_out, -6 + 2 * f.grain), (wet, -9)), tint('mud', r, 3))
    return air(r, blend((thump, -6), (x, 0), (draw, -15 + 9 * f.off), (letgo, -11 + 6 * f.off)), -26)


@sound('stepPuddle', variants=8, lufs=-24, end=0.1, low=75)
def step_puddle(r, v):
    """Slap on the film of water, the crown flies up, its drops fall back, small bubbles stay for a moment."""
    f = Foot('puddle', v, 8, 0.006)
    n, t = clock(1.0)
    out = f.load(t, 0.004, 0.030, 0.006, 0.045, 0.35, 0.02, 0.05) * lumps(r, n, 0.5, 15, 160)
    knock = blow(r, n, f.blows(0.005, 0.008, 0.5), body(r, 95, 290, 9, 9, 4, 0.3, 0.03))
    slap = blow(r, n, f.blows(0.0009, 0.0012, 0.9), body(r, 420, 2300, 6, 7, 5, 0.25, 0.009))
    crown = cloud(r, n, 7500, out, 3300 * 2 ** (0.2 * f.grain), 1.0, (0.5, 1.1), 1.0, 0.35, 0.5, 4)
    foam = fizz(r, n, 2600, out, 0.14, 4.5, 0.55)
    fall = strike(t, f.ball + f.p('fall', 0.06, 0.12), 0.05, 0.13) * lumps(r, n, 0.7, 5, 40)
    drops = cloud(r, n, 260, fall, 2900, 0.7, (0.5, 1.4), 1.0, 0.3, 0.15, 6)
    plips = fizz(r, n, 60, fall, 0.35, 2.2, 0.4, 0.8)
    sing = blips(r, n, 14 + 5 * f.grain, strike(t, f.heel + 0.03, 0.02, 0.09) + strike(t, f.ball + 0.03, 0.02, 0.10), 0.7, 3.2)
    x = through(blend((slap, -5), (crown, 0 + 1.5 * f.scuff), (foam, -3)), tint('puddle', r, 2.5))
    return air(r, blend((knock, -7), (x, 0), (sing, -12), (drops, -14 + 2 * f.off), (plips, -17)), -25)


@sound('stepWater', variants=8, lufs=-24, end=0.16, start=0.005, low=75)
def step_water(r, v):
    """Wading to the shin: the boot goes in, a hollow closes behind it with a gulp, the other leg draws a wash out of the water,
    then it runs off and drips."""
    f = Foot('water', v, 8, 0.004)
    n, t = clock(1.3)
    into = f.hard * strike(t, f.heel, f.p('in', 0.005, 0.013), 0.040 * f.weight)
    close = f.heel + f.p('close', 0.055, 0.115)
    lift = f.heel + f.p('lift', 0.15, 0.27)
    draw = f.p('draw', 0.45, 1.05) * swell(t, lift, 0.065, f.p('wash', 0.080, 0.150))
    into, draw = into * lumps(r, n, 0.55, 14, 120), draw * lumps(r, n, 0.75, 9, 60)
    near = strike(t, f.heel + 0.02, 0.012, 0.05 * f.weight) + 0.9 * strike(t, close, 0.006, 0.04) + draw
    after = strike(t, lift + 0.09, 0.06, 0.20) * lumps(r, n, 0.7, 4, 25)
    plosh = blow(r, n, [(f.heel, 1, 0.0022), (f.heel + 0.012, 0.6, 0.004), (close, 0.5, 0.006)], body(r, 150, 700, 8, 8, 5, 0.28, 0.022))
    crown = cloud(r, n, 3000, into, 2300 * 2 ** (0.25 * f.grain), 1.0, (0.5, 1.1), 1.15, 0.35, 0.5, 5)
    wash = cloud(r, n, 5000, draw + 0.25 * into, 950 * 2 ** (0.2 * f.grain), 1.0, (0.5, 1.1), 1.1, 0.4, 0.6, 8)
    foam = fizz(r, n, 1900, near, 0.25, 8, 0.9, 0.95)
    gulp = snaps(r, n, (close + np.sort(r.uniform(0, 0.09, 5))) * SR, r.uniform(170, 520, 5), np.exp(r.normal(-0.3, 0.5, 5)), r.uniform(3, 6.5, 5), r.uniform(0.1, 0.4, 5))
    sing = blips(r, n, 48 + 14 * f.grain, near ** 0.7 + 0.15 * after)
    run = cloud(r, n, 330, after, 2500, 0.7, (0.5, 1.4), 1.0, 0.3, 0.2)
    plips = fizz(r, n, 70, after, 0.4, 2.8, 0.4, 0.8)
    x = through(blend((crown, -4 + 1.5 * f.scuff), (wash, -2), (foam, 0)), tint('water', r, 2.0))
    return air(r, blend((plosh, -8 + 2 * f.weight), (x, 0), (gulp, -9 + 3 * f.weight), (sing, -5), (run, -19), (plips, -18)), -28)


# ------------------------------------------------------------ snow

def crunch(r, n, load, pulse, tone, creak, count, grain, wrap=False):
    """Snow that is pressed together. The bonds between the grains break in bursts, one layer after the other: `pulse` bursts per
    second, the more regular (creak 0 to 1) the more it creaks. tone: hum of layer and sole (Hz), grain: tone of the grains.
    Returns the grains and the hum."""
    turns = np.cumsum(pulse / SR * np.ones(n))
    beat = np.interp(np.arange(0.5, turns[-1]), turns, np.arange(n))
    beat = np.clip(beat + r.normal(0, (0.45 - 0.36 * creak) * SR / np.mean(pulse), len(beat)), 0, n - 1)
    strength = np.exp(np.clip(r.normal(0, 0.8 - 0.4 * creak, len(beat)), -2, 1.5)) * load[beat.astype(int)]
    m = size(0.014)
    fall = np.exp(-np.arange(m) / SR / (0.0010 + 0.0018 * (1 - creak)))
    bursts = np.convolve(np.bincount(beat.astype(int), strength, n), fall)[:n]
    bursts = (bursts / (np.max(bursts) + 1e-9)) ** (1 + 0.8 * creak) + (0.10 - 0.07 * creak) * load / (np.max(load) + 1e-9)
    grains = cloud(r, n, count, bursts, grain, 0.9, (0.6, 1.7), 1.15, 0.35, 0.35, 2.0, wrap)
    hum = snaps(r, n, beat, (tone if np.ndim(tone) == 0 else tone[beat.astype(int)]) * 2 ** r.normal(0, 0.08 + 0.25 * (1 - creak), len(beat)), strength,
                r.uniform(1.4, 3.4 + 2 * creak, len(beat)), None, wrap)
    return grains, hum


@sound('stepSnow', variants=8, lufs=-24, end=0.08, start=0.003, low=75)
def step_snow(r, v):
    """Thousands of grains break under the growing load, first below the heel, then below the ball; cold snow creaks with it."""
    f = Foot('snow', v, 8, 0.004, 1.3)
    n, t = clock(0.85)
    heel, ball = f.p('heel', 0.030, 0.050), f.p('sole', 0.045, 0.070)
    load = f.hard * swell(t, f.heel + heel, heel * 0.62, 0.030) + 1.1 * f.flat * swell(t, f.ball + ball, ball * 0.62, 0.036)
    rest = 0.05 * f.hard * strike(t, f.heel + heel, 0.02, 0.05) + 0.07 * (0.5 + f.off) * strike(t, f.ball + ball, 0.03, 0.085)
    load = load * lumps(r, n, 0.45, 12, 60) + rest * lumps(r, n, 0.8, 8, 60)
    creak = f.p('creak', 0.1, 0.9)
    stiffer = np.interp(t, [0, f.heel + 2 * heel, f.ball + 0.01, f.ball + 2.2 * ball], [0.8, 1.25, 0.85, 1.35])
    grains, hum = crunch(r, n, load, f.p('pulse', 90, 190) * stiffer, f.p('tone', 480, 900) * stiffer ** 0.6, creak, 8000, 1900 * 2 ** (0.25 * f.grain))
    fine = cloud(r, n, 6000, load, 5000, 0.7, (0.6, 1.5), 1.0, 0.2, 0.5, 3)
    thump = blow(r, n, [(f.heel + 0.012, f.hard, 0.012), (f.ball + 0.02, 0.8 * f.flat, 0.016)], body(r, 80, 190, 9, 10, 3, 0.35, 0.04))
    x = through(blend((grains, 0), (hum, -8 + 5 * creak), (fine, -8)), tint('snow', r, 2.5))
    return air(r, blend((thump, -11), (x, 0)), -31)


@sound('stepSlush', variants=8, lufs=-24, end=0.1, low=75)
def step_slush(r, v):
    """Half snow, half water: a dull splash, soft grains, water that is pressed out of them."""
    f = Foot('slush', v, 8, 0.008, 1.1)
    n, t = clock(0.95)
    load = f.load(t, 0.007, 0.040, 0.012, 0.058, 0.3, 0.03, 0.05) * lumps(r, n, 0.55, 14, 110)
    splash = f.load(t, 0.004, 0.026, 0.006, 0.036, 0) * lumps(r, n, 0.5, 15, 150)
    slap = blow(r, n, f.blows(0.0016, 0.0024, 0.8), body(r, 280, 1350, 6, 8, 5, 0.28, 0.011))
    thump = blow(r, n, f.blows(0.011, 0.016, 0.6), body(r, 75, 200, 9, 10, 4, 0.35, 0.04))
    mash = cloud(r, n, 6500, load, 1300 * 2 ** (0.2 * f.grain), 0.95, (0.5, 1.2), 1.05, 0.35, 0.6, 5)
    spray = cloud(r, n, 5000, splash, 3400, 0.85, (0.5, 1.0), 0.95, 0.3, 0.5)
    water = fizz(r, n, 2200, load, 0.2, 6, 0.65)
    lumps_fall = cloud(r, n, 40, strike(t, f.push + 0.03, 0.04, 0.09), 1300, 0.7, (0.5, 1.1), 0.9)
    x = through(blend((slap, -5), (mash, 0), (spray, -7 + 2 * f.scuff), (water, -4)), tint('slush', r, 2.5))
    return air(r, blend((thump, -9), (x, 0), (lumps_fall, -19)), -27)


@sound('stepBlood', variants=8, lufs=-27, end=0.06, low=75)
def step_blood(r, v):
    """A thin sticky film on hard ground: a small wet pat, then the sole peels off."""
    f = Foot('blood', v, 8, 0.006)
    n, t = clock(0.65)
    out = f.load(t, 0.003, 0.018, 0.005, 0.026, 0) * lumps(r, n, 0.5, 15, 150)
    knock = blow(r, n, f.blows(0.0044, 0.0072, 0.5), body(r, 100, 320, 9, 9, 4, 0.3, 0.027))
    pat = blow(r, n, f.blows(0.0013, 0.0018, 0.9), body(r, 430, 1500, 6, 9, 5, 0.28, 0.009))
    spread = cloud(r, n, 2200, out, 2200, 0.85, (0.5, 1.1), 1.0, 0.3, 0.5, 4)
    wet = fizz(r, n, 700, out, 0.25, 3.5)
    peel = shove(t, f.push + 0.01, 0.028, 0.012) * lumps(r, n, 0.8, 25, 200)
    strings = cloud(r, n, 420, peel, 2500, 0.65, (0.7, 2.0), 1.1, 0.35, 0.5, 5)
    x = through(blend((pat, -3), (spread, -4), (wet, -8), (strings, -10 + 3 * f.off)), tint('blood', r, 3))
    return air(r, blend((knock, -5), (x, 0)), -22, 0.2)


# ------------------------------------------------------------ steps on what is built

@sound('stepWood', variants=8, lufs=-27, end=0.08, low=75)
def step_wood(r, v):
    """Planks over a hollow space."""
    f = Foot('wood', v, 8, 0.006)
    n, t = clock(0.65)
    first = 61 / f.p('span', 0.55, 0.71) ** 2
    k = np.arange(1, 9)
    tones = np.concatenate([first * k ** 1.8, first * (1.55 + 1.1 * k ** 1.55), np.exp(r.uniform(np.log(260), np.log(3600), 26))]) * np.exp(r.normal(0, 0.05, 42))
    t60 = 2.2 * 9.5 * r.uniform(0.6, 1.5, len(tones)) / tones ** 0.93 / 1.45
    hits = [(f.heel, f.hard, 0.0018), (f.heel + r.uniform(0.006, 0.016), 0.45, 0.0022), (f.ball, 0.6 * f.flat, 0.0029), (f.push, 0.10 * f.off, 0.005)]
    plank = ring(r, n, hits, tones, t60, 1.05)
    hollow = blow(r, n, [(at, gain, long * 1.6) for at, gain, long in hits], body(r, 120, 260, 12, 11, 7, 0.22, 0.045))
    clap = blow(r, n, f.blows(0.0009, 0.0013, 0.75), body(r, 700, 2100, 8, 9, 6, 0.25, 0.008))
    dust = cloud(r, n, 420 + 160 * f.grain, f.load(t, 0.002, 0.013, 0.004, 0.02, 0.4, 0.025, 0.012) * lumps(r, n, 0.6), 3000, 0.75, (0.6, 2), 1.15, 0.3, 0.4)
    return air(r, blend((plank, 0), (hollow, -5), (clap, -12), (dust, -17 + 2 * f.grain), (f.cloth(r, n, t), -26)), -20, 0.2, 2500)


@sound('stepMetal', variants=8, lufs=-26, end=0.1, low=75)
def step_metal(r, v):
    """Tread plate on a frame: dull because of the rubber, and the foot that stands on it chokes the ring."""
    f = Foot('metal', v, 8, 0.006)
    n, t = clock(0.95)
    a, b = np.meshgrid(np.arange(1, 26), np.arange(1, 26))
    tones = np.sort((f.p('base', 38, 53) * (a ** 2 + (b * f.p('side', 1.3, 1.6)) ** 2) / 2.4).ravel())
    tones = tones[(tones > 70) & (tones < 6000)][:230]
    tones = tones * np.exp(r.normal(0, 0.025, len(tones)))
    t60 = 0.50 / (1 + (tones / 500) ** 0.9) * np.exp(r.normal(0, 0.35, len(tones)))
    hits = [(f.heel, f.hard, 0.0015), (f.heel + r.uniform(0.005, 0.02), 0.5, 0.0017), (f.ball, 0.65 * f.flat, 0.0024), (f.push, 0.12 * f.off, 0.003)]
    edge = [(at + 0.0005, 0.16 * gain, 0.0004) for at, gain, _ in hits[:3]]
    plate = ring(r, n, hits + edge, tones, t60, 0.75)
    knock = blow(r, n, hits, body(r, 130, 380, 9, 9, 5, 0.3, 0.026))
    clap = blow(r, n, f.blows(0.0007, 0.0011, 0.75), body(r, 900, 2700, 9, 9, 6, 0.25, 0.009))
    loose = [(f.heel + 0.008 + 0.014 * i + r.uniform(0, 0.012), 0.6 ** i, 0.0006) for i in range(4)] + [(f.ball + 0.01 + r.uniform(0, 0.01), 0.35, 0.0006)]
    rattle = ring(r, n, loose, np.sort(r.uniform(900, 4600, 26)), r.uniform(0.02, 0.07, 26), 0.2)
    grit = cloud(r, n, 260, f.load(t, 0.002, 0.013, 0.004, 0.02, 0.4, 0.025, 0.012), 3900, 0.65, (0.7, 2.5), 1.15)
    return air(r, blend((plate, 0), (knock, -5), (clap, -12), (rattle, -17 + 4 * f.grain), (grit, -19), (f.cloth(r, n, t), -26)), -20, 0.26)


# ------------------------------------------------------------ paws

@sound('pawSoft', variants=6, lufs=-29, end=0.05, low=90)
def paw_soft(r, v):
    """Pads on soil or grass: a light dull pat and a little that gives way."""
    p = lambda k, low, high: pick('pawSoft', v, 6, k, low, high)
    n, t = clock(0.45)
    at, toe = 0.006, 0.006 + p('toe', 0.012, 0.036)
    hits = [(at, 1, 0.0058), (toe, p('share', 0.4, 0.95), 0.0075)]
    load = (strike(t, at, 0.004, 0.018) + 0.8 * strike(t, toe, 0.006, 0.026) + p('off', 0.1, 0.35) * shove(t, toe + 0.075, 0.025, 0.012)) * lumps(r, n, 0.6, 15, 160)
    pat = blow(r, n, hits, body(r, 120, 370, 9, 10, 5, 0.3, 0.024))
    crumbs = cloud(r, n, 420, load, 1500, 0.85, (0.6, 1.5), 1.2, 0.35, 0.45)
    brush = cloud(r, n, 1300, load, 3300, 0.85, (0.5, 1.1), 0.9, 0.2, 0.5, 6)
    return air(r, blend((pat, -4), (through(blend((crumbs, 0), (brush, -4)), tint('pawSoft', r, 3)), -1 + p('loose', -1.5, 1.5))), -27)


@sound('pawHard', variants=6, lufs=-31, end=0.05, low=90)
def paw_hard(r, v):
    """Pads on hard ground, and claws that click together with them."""
    p = lambda k, low, high: pick('pawHard', v, 6, k, low, high)
    n, t = clock(0.4)
    at, toe = 0.010, 0.010 + p('toe', 0.008, 0.024)
    pat = blow(r, n, [(at, 1, 0.0036), (toe, p('share', 0.4, 0.9), 0.0045)], body(r, 320, 1100, 9, 9, 5, 0.3, 0.013))
    k = 3 + v % 3
    claws = stones(r, n, np.maximum(0.002, at + np.sort(r.uniform(-0.007, 0.016, k))), r.uniform(1700, 3300, k), np.exp(r.normal(0, 0.5, k)))
    claws = lp(claws, 6500, 1)
    rub = cloud(r, n, 700, strike(t, at, 0.002, 0.012) + 0.5 * shove(t, toe + 0.055, 0.02, 0.01), 2700, 0.8, (0.5, 1.4), 1.0)
    return air(r, blend((pat, 0), (claws, -6 + p('claw', -2.5, 2)), (rub, -9)), -20, 0.22)


@sound('pawWater', variants=6, lufs=-28, end=0.1, low=90)
def paw_water(r, v):
    """A paw taps through shallow water."""
    p = lambda k, low, high: pick('pawWater', v, 6, k, low, high)
    n, t = clock(0.7)
    at, toe = 0.006, 0.006 + p('toe', 0.03, 0.08)
    out = (strike(t, at, 0.004, 0.026) + p('second', 0.3, 0.8) * strike(t, toe, 0.012, 0.045)) * lumps(r, n, 0.5, 15, 150)
    slap = blow(r, n, [(at, 1, 0.0010), (at + 0.012, 0.5, 0.0013)], body(r, 520, 2300, 6, 8, 5, 0.25, 0.008))
    crown = cloud(r, n, 3200, out, 2900 * 2 ** p('bright', -0.25, 0.25), 1.0, (0.5, 1.1), 1.0, 0.35, 0.5, 4)
    foam = fizz(r, n, 1600, out, 0.16, 5, 0.6)
    fall = strike(t, toe + 0.06, 0.04, 0.10) * lumps(r, n, 0.7, 5, 40)
    drops = blend((cloud(r, n, 80, fall, 2800, 0.7, (0.5, 1.5), 1.0), 0), (fizz(r, n, 24, fall, 0.4, 2.2, 0.4, 0.7), -3))
    sing = blips(r, n, 8 + v % 3 * 3, out ** 0.6, 0.6, 2.8)
    return air(r, blend((slap, -6), (through(blend((crown, 0), (foam, -1)), tint('water', r, 2)), 0), (sing, -11), (drops, -15)), -27)


@sound('pawSnow', variants=6, lufs=-29, end=0.06, start=0.003, low=90)
def paw_snow(r, v):
    p = lambda k, low, high: pick('pawSnow', v, 6, k, low, high)
    n, t = clock(0.5)
    first, second = p('first', 0.024, 0.036), p('second', 0.055, 0.095)
    load = (swell(t, first, 0.018, 0.024) + p('share', 0.4, 1.0) * swell(t, second, 0.018, 0.028) + 0.12 * strike(t, second + 0.05, 0.02, 0.05)) * lumps(r, n, 0.45, 14, 70)
    grains, hum = crunch(r, n, load, p('pulse', 120, 240), p('tone', 700, 1200), p('creak', 0.05, 0.6), 3200, 2100)
    fine = cloud(r, n, 1800, load, 5200, 0.7, (0.6, 1.5), 1.0, 0.2, 0.4, 3)
    pat = blow(r, n, [(0.008, 1, 0.012)], body(r, 95, 270, 9, 10, 4, 0.35, 0.03))
    return air(r, blend((through(blend((grains, 0), (hum, -8), (fine, -8)), tint('snow', r, 2.5)), 0), (pat, -8)), -31)


@sound('pawMud', variants=6, lufs=-28, end=0.06, low=90)
def paw_mud(r, v):
    p = lambda k, low, high: pick('pawMud', v, 6, k, low, high)
    n, t = clock(0.55)
    at, lift = 0.006, 0.006 + p('lift', 0.10, 0.18)
    load = strike(t, at, 0.006, 0.032) * lumps(r, n, 0.7, 20, 120)
    go = strike(t, lift, 0.003, 0.016)
    suck = shove(t, lift, p('suck', 0.02, 0.036), 0.008)
    pat = blow(r, n, [(at, 1, 0.0075), (at + 0.02, 0.5, 0.009)], body(r, 120, 350, 9, 10, 4, 0.3, 0.028))
    slap = blow(r, n, [(at + 0.001, 1, 0.0015), (lift, 0.4, 0.0018)], body(r, 520, 1600, 6, 9, 5, 0.3, 0.009))
    squash = cloud(r, n, 1100, load, 1350, 0.9, (0.5, 1.2), 1.05, 0.35, 0.6, 4)
    base = p('base', 560, 860)
    draw = suction(r, n, suck, [base * np.interp(t, [0, lift - 0.05, lift + 0.01], [1, 1, p('open', 1.7, 2.5)]) * k for k in (1, 2.6)], (0.24, 0.3), 2500)
    out = pops(r, n, 16, load, 520, 2300, heavy=0.8) + 0.8 * pops(r, n, 5, go, 650, 2000, (1.4, 3.5), 0.5, 0.3)
    wet = fizz(r, n, 380, load + go, 0.25, 3.5)
    return air(r, blend((pat, -3), (through(blend((slap, -4), (squash, 0), (out, -5), (wet, -7)), tint('mud', r, 3)), 0), (draw, -8 + p('pull', -3, 3))), -27)


# ------------------------------------------------------------ legs of a machine

def leg(r, n, v, name, hits, choke=1.0):
    """The steel leg itself: a thick tube with a foot plate and a joint."""
    base = pick(name, v, 5, 'leg', 230, 340)
    tones = np.concatenate([base * np.array([1, 2.76, 5.4, 8.9, 13.3]), base * np.exp(r.uniform(np.log(1.3), np.log(15), 27))]) * np.exp(r.normal(0, 0.03, 32))
    edge = [(at + 0.0004, 0.2 * gain, long * 0.3) for at, gain, long in hits]
    return ring(r, n, hits + edge, tones, 0.30 * choke / (1 + (tones / 1500) ** 0.9) * np.exp(r.normal(0, 0.3, 32)), 0.3)


@sound('mechHard', variants=5, lufs=-23, end=0.08, low=50)
def mech_hard(r, v):
    """Steel foot on asphalt or stone: weight, a clack, the leg answers, the joint takes the load a moment later."""
    p = lambda k, low, high: pick('mechHard', v, 5, k, low, high)
    n, t = clock(0.85)
    second, joint = 0.005 + p('second', 0.008, 0.028), 0.005 + p('joint', 0.045, 0.085)
    thump = blow(r, n, [(0.005, 1, 0.0055), (second, 0.4, 0.006), (joint, 0.45, 0.009)], body(r, 70, 220, 9, 9, 5, 0.3, 0.05))
    clack = blow(r, n, [(0.005, 1, 0.0006), (second, p('share', 0.3, 0.8), 0.0006)], body(r, 620, 2300, 8, 9, 7, 0.22, 0.011))
    steel = leg(r, n, v, 'mechHard', [(0.005, 1, 0.0007), (second, p('share', 0.3, 0.8), 0.0008), (joint, 0.55, 0.0012), (joint + r.uniform(0.01, 0.03), 0.25, 0.001)])
    chips = cloud(r, n, 330, strike(t, 0.005, 0.002, 0.016) + 0.05 * strike(t, 0.08, 0.02, 0.07), 3100, 0.7, (0.8, 4), 1.25, 0.35, 0.4)
    return air(r, blend((thump, -4), (clack, -7), (steel, 0), (chips, -11)), -18, 0.32)


@sound('mechSoft', variants=5, lufs=-22, end=0.08, low=50)
def mech_soft(r, v):
    p = lambda k, low, high: pick('mechSoft', v, 5, k, low, high)
    n, t = clock(0.85)
    joint = 0.008 + p('joint', 0.05, 0.095)
    load = (strike(t, 0.006, 0.006, 0.045) + p('share', 0.35, 0.7) * strike(t, joint, 0.012, 0.05)) * lumps(r, n)
    thump = blow(r, n, [(0.006, 1, 0.011), (joint, 0.45, 0.016)], body(r, 52, 145, 9, 10, 4, 0.35, 0.07))
    clod = blow(r, n, [(0.006, 1, 0.0034), (joint, 0.4, 0.005)], body(r, 220, 700, 9, 9, 5, 0.25, 0.013))
    soil = cloud(r, n, 2400, load, 900, 0.9, (0.6, 1.6), 1.25, 0.4, 0.5, 5)
    small = cloud(r, n, 110, load, 2800, 0.5, (1, 4), 1.05, 0.3, 0.3, 9)
    steel = leg(r, n, v, 'mechSoft', [(0.006, 0.7, 0.0022), (joint, 1, 0.0012), (joint + r.uniform(0.01, 0.03), 0.4, 0.001)], 0.75)
    fall = cloud(r, n, 60, strike(t, 0.14, 0.04, 0.10), 2000, 0.7, (0.6, 1.6), 1.0)
    return air(r, blend((thump, -6), (through(blend((clod, -4), (soil, 0), (small, -11)), tint('earth', r)), 0), (steel, -10), (fall, -21)), -23)


@sound('mechWater', variants=5, lufs=-22, end=0.15, low=50)
def mech_water(r, v):
    p = lambda k, low, high: pick('mechWater', v, 5, k, low, high)
    n, t = clock(1.4)
    joint = 0.01 + p('joint', 0.05, 0.095)
    out = (strike(t, 0.006, 0.010, 0.085) + p('second', 0.3, 0.7) * strike(t, 0.006 + p('gap', 0.10, 0.2), 0.03, 0.13)) * lumps(r, n, 0.5, 9, 110)
    thump = blow(r, n, [(0.012, 1, 0.010), (joint, 0.4, 0.014)], body(r, 60, 170, 9, 10, 4, 0.35, 0.055))
    slap = blow(r, n, [(0.005, 1, 0.0013), (0.012, 0.6, 0.0018)], body(r, 300, 1600, 6, 8, 5, 0.25, 0.013))
    crown = cloud(r, n, 7000, out, 1900 * 2 ** p('bright', -0.25, 0.25), 1.1, (0.5, 1.1), 1.15, 0.4, 0.55, 6)
    foam = fizz(r, n, 2200, out, 0.25, 9, 0.9, 0.9)
    fall = strike(t, 0.20, 0.08, 0.20) * lumps(r, n, 0.6, 4, 30)
    drops = blend((cloud(r, n, 420, fall, 2300, 0.8, (0.5, 1.4), 1.05), 0), (fizz(r, n, 90, fall, 0.35, 3, 0.4, 0.8), -4))
    sing = blips(r, n, 36, strike(t, 0.05, 0.05, 0.2), 0.9, 6)
    steel = leg(r, n, v, 'mechWater', [(0.01, 0.5, 0.0018), (joint, 1, 0.0011)], 0.6)
    return air(r, blend((thump, -8), (slap, -7), (through(blend((crown, 0), (foam, -2)), tint('water', r, 2)), 0), (sing, -9), (drops, -14), (steel, -15)), -25)


@sound('mechSnow', variants=5, lufs=-22, end=0.08, start=0.003, low=50)
def mech_snow(r, v):
    p = lambda k, low, high: pick('mechSnow', v, 5, k, low, high)
    n, t = clock(0.95)
    joint = 0.02 + p('joint', 0.06, 0.10)
    load = (swell(t, 0.034, 0.024, 0.055) + p('share', 0.4, 0.8) * swell(t, joint + 0.035, 0.026, 0.05) + 0.10 * strike(t, joint + 0.10, 0.03, 0.08)) * lumps(r, n, 0.45, 10, 60)
    grains, hum = crunch(r, n, load, p('pulse', 65, 130) * np.interp(t, [0, 0.2], [0.85, 1.3]), p('tone', 340, 620), p('creak', 0.2, 0.85), 12000, 1350)
    fine = cloud(r, n, 6000, load, 4600, 0.75, (0.6, 1.5), 1.0, 0.2, 0.5, 3)
    thump = blow(r, n, [(0.012, 1, 0.016), (joint, 0.5, 0.02)], body(r, 50, 135, 9, 10, 3, 0.35, 0.065))
    steel = leg(r, n, v, 'mechSnow', [(0.014, 0.5, 0.0025), (joint, 1, 0.0013)], 0.6)
    return air(r, blend((through(blend((grains, 0), (hum, -5), (fine, -9)), tint('snow', r, 2.5)), 0), (thump, -11), (steel, -14)), -28)


# ------------------------------------------------------------ rolling: loops that run into their own beginning

def lap(seconds):
    return int(round(seconds * SR / 4096)) * 4096


def swells(r, n, at, rise, fall, gain, rest=0.35):
    """Waves in a round of n samples that come up softly and run out slowly. at: seconds of the crests."""
    t = np.arange(n) / SR
    out = np.zeros(n)
    for moment, up, down, high in zip(at, rise, fall, gain):
        for lap_ in (-1, 0, 1):
            s = t - moment - lap_ * n / SR
            out += high * np.where(s < 0, np.exp(-(s / up) ** 2), 1 / (1 + (s / down) ** 2) ** 1.5)
    return rest + out


def around(x, answer):
    """Filter without beginning and end."""
    k = np.zeros(len(x))
    k[:len(answer)] = answer
    return np.fft.irfft(np.fft.rfft(x) * np.fft.rfft(k), len(x))


def haze(r, n, shape):
    """Endless noise with the spectrum shape(f)."""
    f = np.fft.rfftfreq(n, 1 / SR)
    x = np.fft.irfft((r.standard_normal(len(f)) + 1j * r.standard_normal(len(f))) * shape(np.maximum(f, 1)), n)
    return x / np.std(x)


def slopes(low, high, up, down):
    return lambda f: 10 ** (-(up / 2 * np.log2(1 + (low / f) ** 2) + down / 2 * np.log2(1 + (f / high) ** 2)) / 20)


def breath(r, n, depth_db, slowest=0.12, fastest=3.0, tilt=0.6):
    """Level that never stands still, `depth_db` up and down."""
    return db(np.clip(sway(r, n, slowest, fastest, depth_db, tilt), -2.4 * depth_db, 2.0 * depth_db))


def even(r, *parts, own=1.5):
    """(sound, dB) for loops. No two parts follow the same course: each has a slow movement of its own, `own` dB."""
    return sum(x / (np.std(x) + 1e-12) * breath(r, len(x), own, 0.15, 2.5) * db(gain) for x, gain in parts)


def wander(r, x, name, ripple=4.0, kinds=3):
    """The ground changes on the way: the sound passes slowly from one colour to the next and back."""
    shares = np.exp([sway(r, len(x), 0.12, 1.6, 1.1) for _ in range(kinds)])
    shares /= np.sqrt(np.sum(shares ** 2, 0))
    return sum(around(x * share, tint(name + str(k or ''), r, ripple)) for k, share in enumerate(shares))


def settle(x, keep=0.4, seconds=0.45):
    """A loop must not have one loud place that is recognised when it comes round again: of its slow swells only the share
    `keep` stays, in dB."""
    f = np.fft.rfftfreq(len(x), 1 / SR)
    power = np.fft.irfft(np.fft.rfft(x ** 2) * np.exp(-0.5 * (2 * np.pi * f * seconds / 2.5) ** 2), len(x))
    return x * (np.maximum(power, 1e-3 * np.mean(power)) / np.mean(power)) ** (-(1 - keep) / 2)


def far(x, cut):
    """Air and distance take the highest tones first."""
    f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(np.fft.rfft(x) / np.sqrt(1 + (f / cut) ** 2), len(x))


def march(r, n, per_second, jitter):
    """Moments that follow each other almost evenly, a whole number of them in the round."""
    count = int(round(n / SR * per_second))
    at = np.arange(count) + r.uniform() + sway(r, n, 0.2, 2.0, 0.25)[(np.arange(count) * n / count).astype(int)] + jitter * r.standard_normal(count)
    return np.mod(at * n / count, n).astype(int)


def bank(r, n, starts, gains, tones, t60, contact, radiate=0.4, kinds=8, differ=0.085):
    """Many blows on bodies of `kinds` slightly different copies; each blow wakes the tones in another mixture."""
    out = np.zeros(n)
    kind = r.integers(0, kinds, len(starts))
    warm = min(n, size(np.max(t60) * 1.1))
    for k in range(kinds):
        mine = kind == k
        for f, d in zip(tones * np.exp(r.normal(0, differ, len(tones))), t60 * np.exp(r.normal(0, 0.25, len(tones)))):
            train = np.bincount(starts[mine], gains[mine] * r.normal(0, 1, mine.sum()), n)
            p, w = np.exp(-6.908 / (d * SR)), 2 * np.pi * f / SR
            x = signal.lfilter([p * np.sin(w)], [1, -2 * p * np.cos(w), p * p], np.concatenate([train[-warm:], train]))[warm:]
            out += x * (f / 1000) ** radiate
    return around(out, touch(contact))


def pulsing(n, starts, gains, fall):
    """Curve that jumps at each blow and falls again."""
    m = size(fall * 7)
    t = np.arange(m) / SR
    return np.maximum(0, around(np.bincount(starts, gains, n), np.minimum(1, t / (fall * 0.3)) * np.exp(-t / fall)))


LINK = np.array([1, 1.46, 1.93, 2.76, 3.31, 4.12, 5.4, 6.6, 8.2])


class Tracks:
    """Two tracks of steel links on the same ground. Each link lays down, bites into a tooth of the sprocket and is run over by
    six road wheels, its pin turns and clicks, some pins are dry and chirp, and now and then the slack upper part slaps on its
    rollers. The sides run almost in step, and the distance between them drifts."""

    def __init__(self, r, n, rate, base=560, ring_time=0.10, contact=0.0009, uneven=0.42):
        count = int(round(n / SR * rate))
        gap = n / count
        where = (np.arange(count) * gap).astype(int)
        pace = sway(r, n, 0.2, 2.5, 0.35)[where]
        apart = 0.20 + sway(r, n, 0.1, 0.5, 0.07)[where]
        slack = np.exp(sway(r, n, 0.7, 6, 0.45, 0.3))
        self.clank, self.pins, self.chirp, pound, lays = np.zeros(n), np.zeros(n), np.zeros(n), np.zeros(n), []

        def late(at, share, loose):
            return np.mod(at + (share + loose * r.standard_normal(len(at))) * gap, n).astype(int)

        def uneven_gain(count_, sigma):
            return np.exp(np.clip(r.normal(0, sigma, count_), -2.2 * sigma, 1.9 * sigma))

        for side in range(2):
            at = np.mod((np.arange(count) + pace + side * apart + 0.045 * r.standard_normal(count)) * gap, n)
            down, tooth = late(at, 0, 0), late(at, 0.10, 0.02)
            gain = uneven_gain(count, uneven)
            lays.append((down, gain))
            tones = base * r.uniform(0.96, 1.04) * LINK
            t60 = ring_time * 1.5 / (1 + (tones / 900) ** 0.9)
            slaps = r.uniform(0, n, int(2.2 * n / SR))
            slaps = np.concatenate([slaps + k * r.uniform(0.022, 0.045, len(slaps)) * SR for k in range(4)])
            starts = np.concatenate([down, tooth, np.mod(slaps, n).astype(int)])
            gains = np.concatenate([gain, 0.8 * slack[tooth] * uneven_gain(count, 0.45), 0.5 * uneven_gain(len(slaps), 0.5) * np.repeat([1, 0.75, 0.5, 0.35], len(slaps) // 4)])
            self.clank += bank(r, n, starts, gains, tones, t60, contact)
            turn = np.concatenate([late(at, 0.06, 0.05), late(at, 0.5, 0.25)])
            self.pins += bank(r, n, turn, slack[turn] * uneven_gain(len(turn), 0.75), np.exp(r.uniform(np.log(1700), np.log(5400), 9)), np.full(9, 0.030), 0.00025, 0.2, 6, 0.16)
            dry = np.flatnonzero(r.uniform(size=count) < 0.35)
            k = 5
            start = np.repeat(at[dry] + r.uniform(0.1, 0.6, len(dry)) * gap, k) + np.tile(np.arange(k), len(dry)) * np.repeat(r.uniform(0.0025, 0.006, len(dry)), k) * SR
            self.chirp += snaps(r, n, np.mod(start, n), np.repeat(np.exp(r.uniform(np.log(1100), np.log(2300), len(dry))), k) * np.exp(r.normal(0, 0.02, len(start))),
                                np.repeat(uneven_gain(len(dry), 0.6), k) * r.uniform(0.4, 1, len(start)), r.uniform(5, 14, len(start)), None, True)
            for wheel in range(6):
                pound += np.bincount(late(at, wheel * 0.37, 0.05), uneven_gain(count, 0.35), n)
            pound += 2.5 * np.bincount(down, gain, n)
        self.starts, self.gains = np.concatenate([a for a, _ in lays]), np.concatenate([g for _, g in lays])
        self.pound = around(around(pound - pound.mean(), touch(0.005)), body(r, 60, 185, 12, 9, 4, 0.3, 0.035)) * breath(r, n, 1.4, 0.4, 9)

    def press(self, n, fall, always):
        """Force on the ground: a push with each link and a share that is always there."""
        x = pulsing(n, self.starts, self.gains, fall)
        return x + always * np.mean(x)


@sound('tracksEarth', loop=True, lufs=-21)
def tracks_earth(r, v):
    n = lap(9.0)
    k = Tracks(r, n, 21)
    load = k.press(n, 0.009, 0.25) * breath(r, n, 1.8, 0.3, 12)
    soil = cloud(r, n, 4200 * n / SR, load ** 1.5, 1150, 0.95, (0.6, 1.5), 1.15, 0.4, 0.4, 3, True, 1.9)
    small = cloud(r, n, 90 * n / SR, load, 3000, 0.5, (1, 5), 1.0, 0.3, 0.4, 8, True, 1.7)
    dust = cloud(r, n, 6000 * n / SR, load, 4300, 0.8, (0.5, 1.0), 0.8, 0.2, 0.4, 4, True, 1.9)
    return calm(settle(even(r, (k.pound, 0), (k.clank, -3), (k.pins, -13), (k.chirp, -19), (wander(r, soil, 'earth'), -1), (dust, -12), (small, -13))), 8)


@sound('tracksPaved', loop=True, lufs=-21)
def tracks_paved(r, v):
    n = lap(9.0)
    k = Tracks(r, n, 22, 600, 0.10, 0.0005)
    load = k.press(n, 0.008, 0.25) * breath(r, n, 1.8, 0.3, 12)
    slap = around(around(np.bincount(k.starts, k.gains, n), touch(0.0012)), body(r, 420, 1500, 9, 9, 6, 0.25, 0.010))
    grit = cloud(r, n, 3000 * n / SR, load ** 1.5, 2700, 0.85, (0.6, 2.2), 1.15, 0.35, 0.35, 3, True, 1.9)
    return calm(settle(even(r, (k.pound, -2), (k.clank, 0), (k.pins, -10), (k.chirp, -17), (slap, -2), (wander(r, grit, 'paved'), -7))), 8)


@sound('tracksSnow', loop=True, lufs=-22)
def tracks_snow(r, v):
    n = lap(9.0)
    k = Tracks(r, n, 20, 520, 0.06, 0.0016)
    load = k.press(n, 0.014, 0.12) * breath(r, n, 1.6, 0.3, 10)
    at = march(r, n, 145, 0.2)
    burst = pulsing(n, at, np.exp(np.clip(r.normal(0, 0.6, len(at)), -1.5, 1.2)), 0.0018)
    snow = cloud(r, n, 9000 * n / SR, load ** 1.4 * (burst + 0.3 * np.mean(burst)), 1500, 0.9, (0.6, 1.7), 1.1, 0.35, 0.4, 2.5, True, 1.9)
    fine = cloud(r, n, 4000 * n / SR, load ** 1.4, 4900, 0.75, (0.6, 1.5), 0.95, 0.2, 0.4, 3, True, 1.9)
    hum = snaps(r, n, at.astype(float), 560 * 2 ** r.normal(0, 0.22, len(at)), load[at] * np.exp(r.normal(0, 0.4, len(at))), r.uniform(1.4, 3.6, len(at)), None, True)
    return calm(settle(even(r, (k.pound, -4), (k.clank, -10), (k.pins, -19), (k.chirp, -24), (wander(r, snow, 'snow', 3), 0), (fine, -9), (hum, -5))), 8)


@sound('tracksMud', loop=True, lufs=-22)
def tracks_mud(r, v):
    n = lap(9.0)
    k = Tracks(r, n, 18, 500, 0.07, 0.0016)
    load = k.press(n, 0.016, 0.2) * breath(r, n, 2.4, 0.3, 14)
    slop = cloud(r, n, 6000 * n / SR, load, 850, 0.95, (0.5, 1.2), 1.05, 0.35, 0.55, 5, True, 1.9)
    spatter = cloud(r, n, 2600 * n / SR, load, 2900, 0.85, (0.5, 1.1), 1.0, 0.3, 0.4, 4, True, 1.9)
    burst = pops(r, n, 75 * n / SR, load, 260, 1700, (1.6, 4.2), 0.8, 0.3, True)
    wet = fizz(r, n, 1600 * n / SR, load, 0.25, 5, wrap=True)
    clods = cloud(r, n, 14 * n / SR, np.ones(n), 650, 0.6, (0.5, 1.0), 0.6, wrap=True, top=1.4)
    x = wander(r, even(r, (slop, -1), (spatter, -8), (burst, -4), (wet, -7)), 'mud', 3.5)
    return calm(settle(even(r, (k.pound, -4), (k.clank, -10), (k.pins, -21), (k.chirp, -26), (x, 0), (clods, -14))), 7)


@sound('tracksWater', loop=True, lufs=-22)
def tracks_water(r, v):
    n = lap(9.0)
    k = Tracks(r, n, 18, 500, 0.07, 0.0016)
    surge = k.press(n, 0.030, 1.2) * breath(r, n, 3.0, 0.25, 7)
    deep = cloud(r, n, 1500 * n / SR, surge, 330, 0.7, (0.5, 1.0), 1.0, 0.3, 0.5, 9, True, 2.0)
    wash = cloud(r, n, 6000 * n / SR, surge, 1150, 1.05, (0.5, 1.1), 1.15, 0.4, 0.6, 8, True, 2.2)
    swish = cloud(r, n, 3500 * n / SR, surge ** 1.5, 3300, 0.85, (0.5, 0.9), 1.05, 0.2, 0.5, 6, True, 2.2)
    foam = fizz(r, n, 2000 * n / SR, surge, 0.25, 8, 0.9, 0.9, True)
    drops = cloud(r, n, 420 * n / SR, np.ones(n), 2700, 0.75, (0.5, 1.4), 0.95, wrap=True, top=1.8)
    sing = blips(r, n, 45 * n / SR, surge, 0.9, 6, True)
    x = wander(r, even(r, (deep, -7), (wash, -2), (swish, -9), (foam, 0)), 'water', 3)
    return calm(settle(even(r, (k.pound, -8), (k.clank, -13), (k.pins, -23), (x, 0), (sing, -7), (drops, -16))), 7)


@sound('wheelsEarth', loop=True, lufs=-23)
def wheels_earth(r, v):
    """Gravel and soil under rubber."""
    n = lap(8.5)
    way = breath(r, n, 2.6, 0.3, 11)
    rumble = haze(r, n, slopes(65, 170, 12, 9)) * breath(r, n, 2.2, 0.5, 16)
    lugs = march(r, n, 66, 0.2)
    tread = pulsing(n, lugs, np.exp(r.normal(0, 0.4, len(lugs))), 0.005)
    soil = cloud(r, n, 6500 * n / SR, way * (tread + 1.2 * np.mean(tread)), 1500, 1.0, (0.6, 1.4), 1.15, 0.4, 0.5, 4, True, 1.9)
    small = cloud(r, n, 260 * n / SR, way ** 2, 2900, 0.55, (1, 4), 1.05, 0.35, 0.5, 7, True, 1.7)
    pop = pops(r, n, 12 * n / SR, way, 700, 2600, (0.9, 2.5), 0.6, 0.0, True)
    return calm(settle(even(r, (rumble, -3), (wander(r, soil, 'earth'), 0), (small, -8), (pop, -14), (bumps(r, n, 4, 55, 180), -7))), 7)


def bumps(r, n, per_second, low, high):
    """Uneven ground: the axle drops into a hollow or climbs a stone. The hull answers low."""
    count = int(per_second * n / SR)
    at = np.concatenate([a + k * r.uniform(0.05, 0.12, count) * SR for k, a in enumerate([r.uniform(0, n, count)] * 2)])
    force = np.bincount(np.mod(at, n).astype(int), np.repeat([1, 0.5], count) * np.exp(np.clip(r.normal(0, 0.5, 2 * count), -1.2, 0.8)), n)
    return around(around(force - force.mean(), touch(0.012)), body(r, low, high, 12, 10, 4, 0.3, 0.05))


def tyre(f):
    """Tyres on asphalt are loudest near 900 Hz, fall fast above it and stay almost level below."""
    return 10 ** ((-6.0 * np.log2(1 + (f / 1250) ** 2) - 1.2 * np.log2(1 + (620 / f) ** 2)) / 20) * slopes(70, 1e5, 12, 0)(f)


@sound('wheelsPaved', loop=True, lufs=-24)
def wheels_paved(r, v):
    n = lap(8.5)
    road = wander(r, haze(r, n, tyre), 'tyre') * breath(r, n, 1.6, 0.3, 14)
    lugs = march(r, n, 74, 0.14)
    tread = pulsing(n, lugs, np.exp(r.normal(0, 0.35, len(lugs))), 0.004)
    hum = haze(r, n, slopes(240, 700, 9, 9)) * np.sqrt(tread / np.mean(tread) + 0.1) * breath(r, n, 1.6, 0.4, 8)
    rough = haze(r, n, slopes(1500, 4200, 6, 9)) * breath(r, n, 1.8, 0.4, 20)
    grit = cloud(r, n, 160 * n / SR, breath(r, n, 3), 3300, 0.65, (0.7, 2.5), 1.0, wrap=True, top=1.6)
    return calm(settle(even(r, (road, 0), (hum, -5), (rough, -22), (grit, -20), (bumps(r, n, 0.8, 60, 240), -17))))


@sound('wheelsWet', loop=True, lufs=-23)
def wheels_wet(r, v):
    """The film of water tears off the tread and hisses, drops fly against the body."""
    n = lap(8.5)
    way = breath(r, n, 1.8, 0.3, 12)
    road = wander(r, haze(r, n, tyre), 'tyre') * breath(r, n, 1.6, 0.3, 14)
    hiss = haze(r, n, slopes(1000, 2400, 6, 9)) * way
    spray = cloud(r, n, 5500 * n / SR, way ** 1.5, 2200, 0.95, (0.5, 1.1), 1.2, 0.35, 0.5, 4, True, 2.3)
    drops = cloud(r, n, 500 * n / SR, way, 1600, 0.75, (0.5, 1.6), 1.0, wrap=True, top=1.8)
    foam = fizz(r, n, 1000 * n / SR, way, 0.25, 4, 0.8, 0.9, True)
    return far(calm(settle(even(r, (road, -3), (hiss, -6), (wander(r, spray, 'water', 3), 0), (drops, -10), (foam, -8))), 7), 8000)


@sound('wheelsSnow', loop=True, lufs=-23)
def wheels_snow(r, v):
    n = lap(8.5)
    way = breath(r, n, 1.8, 0.3, 10)
    at = march(r, n, 170, 0.22)
    burst = pulsing(n, at, np.exp(np.clip(r.normal(0, 0.6, len(at)), -1.5, 1.2)), 0.0016)
    snow = cloud(r, n, 9000 * n / SR, way * (burst + 0.35 * np.mean(burst)), 1550, 0.9, (0.6, 1.7), 1.1, 0.35, 0.4, 2, True, 1.9)
    hum = snaps(r, n, at.astype(float), 640 * 2 ** r.normal(0, 0.22, len(at)), way[at] * np.exp(np.clip(r.normal(0, 0.5, len(at)), -1.2, 1)), r.uniform(1.4, 3.8, len(at)), None, True)
    fine = cloud(r, n, 4000 * n / SR, way, 5000, 0.75, (0.6, 1.5), 0.95, wrap=True, top=1.9)
    rumble = haze(r, n, slopes(60, 140, 12, 10)) * breath(r, n, 1.8, 0.5, 14)
    return calm(settle(even(r, (wander(r, snow, 'snow', 3), 0), (hum, -6), (fine, -9), (rumble, -6), (bumps(r, n, 2.5, 50, 150), -11))), 7)


@sound('wheelsMud', loop=True, lufs=-23)
def wheels_mud(r, v):
    n = lap(8.5)
    way = breath(r, n, 2.8, 0.3, 12)
    slop = cloud(r, n, 6500 * n / SR, way, 950, 0.95, (0.5, 1.2), 1.05, 0.35, 0.55, 5, True, 1.9)
    spatter = cloud(r, n, 3000 * n / SR, way, 3000, 0.85, (0.5, 1.1), 1.0, 0.3, 0.4, 4, True, 1.9)
    burst = pops(r, n, 80 * n / SR, way, 300, 2000, (1.6, 4.2), 0.8, 0.3, True)
    wet = fizz(r, n, 1900 * n / SR, way, 0.25, 5, wrap=True)
    clods = cloud(r, n, 16 * n / SR, way, 800, 0.6, (0.5, 1.0), 0.6, wrap=True, top=1.4)
    rumble = haze(r, n, slopes(60, 150, 12, 10)) * breath(r, n, 1.8, 0.5, 14)
    x = wander(r, even(r, (slop, -1), (spatter, -7), (burst, -4), (wet, -7)), 'mud', 3.5)
    return calm(settle(even(r, (x, 0), (clods, -14), (rumble, -6), (bumps(r, n, 3, 50, 150), -9))), 7)


@sound('wheelsWater', loop=True, lufs=-23)
def wheels_water(r, v):
    n = lap(8.5)
    surge = breath(r, n, 3.0, 0.25, 8)
    deep = cloud(r, n, 1500 * n / SR, surge, 360, 0.7, (0.5, 1.0), 1.0, 0.3, 0.5, 9, True, 2.0)
    wash = cloud(r, n, 6000 * n / SR, surge, 1250, 1.05, (0.5, 1.1), 1.15, 0.4, 0.6, 8, True, 2.2)
    swish = cloud(r, n, 4500 * n / SR, surge ** 1.5, 3400, 0.85, (0.5, 0.9), 1.05, 0.2, 0.5, 6, True, 2.2)
    foam = fizz(r, n, 2000 * n / SR, surge, 0.25, 7, 0.9, 0.9, True)
    drops = cloud(r, n, 400 * n / SR, np.ones(n), 2600, 0.75, (0.5, 1.4), 0.95, wrap=True, top=1.8)
    sing = blips(r, n, 40 * n / SR, surge, 0.8, 5, True)
    x = wander(r, even(r, (deep, -8), (wash, -2), (swish, -7), (foam, 0)), 'water', 3)
    return calm(settle(even(r, (x, 0), (sing, -8), (drops, -15))), 7)


@sound('hoverWater', loop=True, lufs=-23)
def hover_water(r, v):
    """Air is pressed out below the skirt and tears spray off the water."""
    n = lap(9.5)
    gust = breath(r, n, 2.0, 0.2, 10)
    flow = haze(r, n, slopes(95, 420, 6, 6)) * gust
    flap = np.exp(np.clip(sway(r, n, 13, 48, 0.55, 0.2), -1.4, 1.2))
    skirt = wander(r, haze(r, n, slopes(260, 900, 6, 8)), 'skirt') * flap * breath(r, n, 1.6, 0.4, 6)
    spray = cloud(r, n, 7000 * n / SR, gust ** 1.6, 2500, 1.0, (0.5, 1.0), 1.15, 0.3, 0.55, 5, True, 2.2)
    foam = fizz(r, n, 1300 * n / SR, gust, 0.25, 6, 0.85, 0.9, True)
    drops = cloud(r, n, 420 * n / SR, gust, 2200, 0.75, (0.5, 1.4), 1.0, wrap=True, top=1.8)
    return far(calm(settle(even(r, (flow, 0), (skirt, -4), (wander(r, spray, 'water', 3), -2), (foam, -6), (drops, -14))), 7), 8000)


@sound('hoverGround', loop=True, lufs=-24)
def hover_ground(r, v):
    n = lap(9.5)
    gust = breath(r, n, 2.0, 0.2, 10)
    flow = haze(r, n, slopes(85, 480, 6, 6)) * gust
    flap = np.exp(np.clip(sway(r, n, 13, 48, 0.65, 0.2), -1.6, 1.4))
    skirt = wander(r, haze(r, n, slopes(280, 1100, 6, 8)), 'skirt') * flap * breath(r, n, 1.8, 0.4, 6)
    leak = haze(r, n, slopes(1100, 3000, 6, 8)) * breath(r, n, 2.6, 0.5, 18)
    dust = cloud(r, n, 2500 * n / SR, gust ** 2, 3400, 0.9, (0.5, 1.4), 1.2, 0.3, 0.5, 6, True, 2.1)
    return far(calm(settle(even(r, (flow, 0), (skirt, -2), (leak, -11), (dust, -12)))), 7000)


@sound('hullWater', loop=True, lufs=-23)
def hull_water(r, v):
    """Bow wave that folds over, wash along the side. It comes in slow swells."""
    n = lap(10.0)
    big = swells(r, n, np.array([1.4, 4.7, 8.0]) + r.uniform(-0.45, 0.45, 3), r.uniform(0.6, 0.95, 3), r.uniform(0.9, 1.4, 3), np.array([1.0, 0.7, 0.85]), 0.45)
    small = swells(r, n, r.uniform(0, 10, 10), r.uniform(0.12, 0.35, 10), r.uniform(0.25, 0.6, 10), r.uniform(0.15, 0.4, 10), 0.7)
    wave = big * small * breath(r, n, 1.0, 1.5, 9)
    deep = haze(r, n, slopes(75, 260, 9, 7)) * wave ** 0.8
    wash = cloud(r, n, 7000 * n / SR, wave, 850, 1.1, (0.5, 1.1), 1.1, 0.4, 0.6, 9, True, 2.2)
    foam = fizz(r, n, 2600 * n / SR, wave ** 1.2, 0.25, 9, 0.9, 0.95, True)
    crest = cloud(r, n, 4500 * n / SR, wave ** 2.0, 3000, 0.95, (0.5, 0.9), 1.05, 0.25, 0.5, 6, True, 2.2)
    sing = blips(r, n, 42 * n / SR, wave, 1.0, 7, True)
    x = wander(r, even(r, (wash, -1), (foam, 0), (crest, -9)), 'water', 3)
    return calm(settle(even(r, (deep, -5), (x, 0), (sing, -8)), 0.6), 7)


# ------------------------------------------------------------ single sounds of wheels and tracks

@sound('splashWheel', variants=6, lufs=-20, end=0.3, start=0.003, low=50)
def splash_wheel(r, v):
    """A fast wheel throws a sheet of water aside; it tears into drops that patter down."""
    p = lambda k, low, high: pick('splashWheel', v, 6, k, low, high)
    n, t = clock(2.0)
    out = (strike(t, 0.006, p('rise', 0.018, 0.045), p('long', 0.10, 0.19)) + p('second', 0.25, 0.85) * strike(t, 0.006 + p('gap', 0.07, 0.17), 0.03, 0.14)) * lumps(r, n, 0.5, 7, 90)
    slap = blow(r, n, [(0.006, 1, 0.0016), (0.018, 0.6, 0.002)], body(r, 240, 1500, 6, 7, 5, 0.25, 0.018))
    push = blow(r, n, [(0.008, 1, 0.018)], body(r, 65, 190, 9, 9, 4, 0.3, 0.07))
    sheet = cloud(r, n, 15000, out, 2100 * 2 ** p('bright', -0.3, 0.3), 1.1, (0.5, 1.0), 1.15, 0.4, 0.6, 7)
    foam = fizz(r, n, 3500, out, 0.25, 8, 0.9, 0.9)
    fall = strike(t, 0.05 + p('fall', 0.12, 0.26), 0.13, 0.28) * lumps(r, n, 0.6, 3, 30)
    rain = cloud(r, n, 2600, fall, 2700, 0.85, (0.5, 1.3), 1.1, 0.35, 0.25, 6)
    plips = fizz(r, n, 700, fall, 0.25, 2.8, 0.4, 0.8)
    sing = blips(r, n, 60, fall, 0.7, 4)
    return air(r, blend((slap, -9), (push, -12), (through(blend((sheet, 0), (foam, -4)), tint('water', r, 2)), 0), (rain, -9), (plips, -13), (sing, -13)), -26)


@sound('splashTrack', variants=6, lufs=-19, end=0.35, start=0.004, low=42)
def splash_track(r, v):
    """Forty tons push a puddle away: broad and low, lumps of mud and water fall for a second."""
    p = lambda k, low, high: pick('splashTrack', v, 6, k, low, high)
    n, t = clock(2.5)
    out = (strike(t, 0.006, p('rise', 0.035, 0.08), p('long', 0.16, 0.28)) + p('second', 0.35, 0.9) * strike(t, 0.006 + p('gap', 0.13, 0.28), 0.05, 0.2)) * lumps(r, n, 0.55, 5, 70)
    slap = blow(r, n, [(0.008, 1, 0.0028), (0.035, 0.7, 0.004), (0.07, 0.4, 0.004)], body(r, 140, 850, 6, 7, 5, 0.25, 0.03))
    push = blow(r, n, [(0.010, 1, 0.03), (0.06, 0.6, 0.04)], body(r, 48, 140, 9, 9, 4, 0.3, 0.11))
    sheet = cloud(r, n, 18000, out, 1400 * 2 ** p('bright', -0.3, 0.3), 1.15, (0.5, 1.0), 1.2, 0.45, 0.6, 10)
    foam = fizz(r, n, 4500, out, 0.25, 11, 0.9, 0.95)
    fall = strike(t, 0.08 + p('fall', 0.2, 0.38), 0.18, 0.38) * lumps(r, n, 0.6, 3, 25)
    rain = cloud(r, n, 3200, fall, 2000, 0.95, (0.5, 1.3), 1.15, 0.45, 0.25, 7)
    clods = cloud(r, n, 40, fall, 520, 0.6, (0.5, 1.0), 0.9)
    sing = blips(r, n, 90, fall, 0.9, 6)
    return air(r, blend((slap, -10), (push, -13), (calm(through(blend((sheet, 0), (foam, -3)), tint('water', r, 2)), 9), 0), (rain, -8), (clods, -15), (sing, -12)), -26)


@sound('squelch', variants=6, lufs=-23, end=0.1, start=0.004, low=50)
def squelch(r, v):
    """Mud holds the track and lets go."""
    p = lambda k, low, high: pick('squelch', v, 6, k, low, high)
    n, t = clock(1.05)
    lift = p('lift', 0.16, 0.30)
    pull = shove(t, lift, p('pull', 0.06, 0.11), 0.014) * lumps(r, n, 0.6, 14, 60)
    go = strike(t, lift, 0.005, 0.03)
    base = p('base', 170, 290)
    rise = np.interp(t, [0, lift - 0.13, lift + 0.02], [1, 1, p('open', 1.8, 2.9)])
    draw = suction(r, n, pull, [base * rise * k for k in (1, 2.6, 5.2)], (0.24, 0.27, 0.32), 9000)
    small = pops(r, n, 60, pull, 260, 1500, (1.5, 4.2), 0.9, 0.3)
    burst = pops(r, n, 9, go, 190, 800, (1.3, 3.2), 0.5, 0.4)
    slap = blow(r, n, [(lift, 1, 0.0034), (lift + 0.018, 0.6, 0.0045)], body(r, 140, 700, 6, 8, 5, 0.3, 0.026))
    squash = cloud(r, n, 3600, pull + 1.3 * go, 900, 0.95, (0.5, 1.2), 1.1, 0.35, 0.55, 5)
    spatter = cloud(r, n, 1500, 0.4 * pull + go, 2900, 0.85, (0.5, 1.1), 1.05, 0.3, 0.4, 4)
    wet = fizz(r, n, 1700, pull + 1.5 * strike(t, lift + 0.01, 0.02, 0.09), 0.25, 6)
    clods = cloud(r, n, 26, strike(t, lift + 0.09, 0.05, 0.12), 900, 0.7, (0.5, 1.0), 0.9)
    return air(r, blend((draw, -1), (burst, -6), (slap, -7), (through(blend((small, -3), (squash, 0), (spatter, -9), (wet, -7)), tint('mud', r, 3)), 0), (clods, -17)), -27)


@sound('trackSqueal', variants=5, lufs=-26, end=0.15, start=0.012, low=60)
def track_squeal(r, v):
    """Pads and steel skid sideways over hard ground: they stick and slip two to four times, rough and dull."""
    p = lambda k, low, high: pick('trackSqueal', v, 5, k, low, high)
    count = 2 + v % 3
    at = 0.03 + np.cumsum(np.concatenate([[0], r.uniform(0.14, 0.30, count - 1)]))
    n, t = clock(at[-1] + 0.62)
    grip, bend = np.zeros(n), np.zeros(n)
    for moment, gain in zip(at, np.exp(r.normal(0, 0.3, count))):
        long = r.uniform(0.10, 0.22)
        grip += gain * swell(t, moment + long * 0.45, long * 0.4, long * 0.45)
        bend += r.uniform(0.08, 0.28) * swell(t, moment + long * 0.6, long * 0.5, long * 0.5)
    press = (grip + 0.22 * strike(t, 0.0, 0.05, at[-1] * 0.6 + 0.1)) * lumps(r, n, 0.5, 6, 70)
    pitch = p('pitch', 230, 400) * (0.92 + bend) * np.exp(sway(r, n, 4, 60, 0.035, 0.3))
    turns = np.cumsum(pitch) / SR
    slips = np.interp(np.arange(0.5, turns[-1]), turns, np.arange(n))
    slips = np.clip(slips + r.normal(0, 0.03 * SR / np.mean(pitch), len(slips)), 0, n - 1).astype(int)
    train = np.bincount(slips, (grip * lumps(r, n, 0.5, 8, 90))[slips] * np.exp(np.clip(r.normal(0, 0.22, len(slips)), -0.8, 0.6)), n)
    cry = through(through(train, touch(0.0005)), body(r, 330, 1500, 9, 12, 8, 0.2, 0.010))
    drag = cloud(r, n, 14000 * n / SR, press, 1250, 1.0, (0.5, 1.3), 1.05, 0.35, 0.5, 5)
    low = haze(r, n, slopes(75, 210, 9, 9)) * press
    return lp(air(r, blend((cry, 0), (through(drag, tint('paved', r)), -8), (low, -9)), -19, 0.3), 4200, 1)
