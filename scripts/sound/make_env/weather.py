"""Weather as a pair of microphones hears it outdoors: rain, wind and thunder.

Nothing here is one filtered noise. Rain is the sum of its drops: sizes after Marshall and Palmer, places spread evenly over the
ground, so that few are close and countless are far. Wind is heard only where it meets something: grass, leaves, edges, the
ear; all of them follow one field of gusts that walks through the landscape. Thunder is a crooked channel of which every piece
sends its own shock.

Loops are calculated on a circle: every curve, every noise and every event runs over the end into the start. There is no joint.
"""
import numpy as np
from scipy import fft as sfft
from scipy.ndimage import maximum_filter1d, uniform_filter1d
from dsp import *
from registry import sound

HOP = 256                # samples between two values of a slow curve
SLOW = SR / HOP          # values per second
EARS = 0.17              # metres between the microphones


def lap(units):
    """Length of a round in samples: whole numbers of steps for every hop used here, and whole at 44.1 kHz as well."""
    return units * 5120


# ---------------------------------------------------------------- slow curves

def swell(r, steps, slowest, slope=5 / 3, fastest=60.0):
    """Curve without a rhythm: even below `slowest` Hz, above it falls as turbulence does. Mean 0, deviation 1."""
    f = sfft.rfftfreq(steps, 1 / SLOW)
    gain = (1 + (f / slowest) ** 2) ** (-slope / 4) * np.exp(-(f / fastest) ** 2)
    gain[0] = 0
    x = sfft.irfft((r.standard_normal(len(f)) + 1j * r.standard_normal(len(f))) * gain, steps)
    return x / np.std(x)


def gusts(r, steps, places, speed, eddy, heading=70.0):
    """Turbulence over time at each place (angle, metres): (places, steps), deviation 1. Large eddies pass one place after the
    other, small ones are different everywhere."""
    f = sfft.rfftfreq(steps, 1 / SLOW)
    at = np.array([(d * np.sin(np.radians(a)), d * np.cos(np.radians(a))) for a, d in places])
    apart = np.linalg.norm(at[:, None] - at[None], axis=-1)
    alike = np.exp(-3 * f[:, None, None] * apart / speed)
    root = np.linalg.cholesky(alike + 1e-5 * np.eye(len(at)))
    z = r.standard_normal((len(f), len(at), 1)) + 1j * r.standard_normal((len(f), len(at), 1))
    along = at @ np.array([np.sin(np.radians(heading)), np.cos(np.radians(heading))])
    gain = (1 + 70.8 * (f * eddy / speed) ** 2) ** (-5 / 12) * np.exp(-(f / 40) ** 2)
    # Several gusts in a round instead of one long swell.
    gain *= np.sqrt(1 - np.exp(-(f / 0.1) ** 2))
    u = sfft.irfft((root @ z)[..., 0].T * gain * np.exp(-2j * np.pi * f * along[:, None] / speed), steps, axis=1)
    # A gust that towers above the others would be recognised in every round.
    return 1.7 * np.tanh(u / np.std(u) / 1.6)


def inertia(u, rise, fall):
    """What the wind moves follows late: quicker into motion than back to rest. Runs twice around the circle to settle."""
    a, b = 1 - np.exp(-1 / (rise * SLOW)), 1 - np.exp(-1 / (fall * SLOW))
    out, level = np.empty_like(u), float(u[-1])
    for _ in range(2):
        for i, value in enumerate(u.tolist()):
            level += (value - level) * (a if value > level else b)
            out[i] = level
    return out


def to_samples(curve_, n):
    """Slow curve on the circle to sound rate."""
    x = np.concatenate([curve_, curve_[:1]])
    return np.interp(np.arange(n) / HOP, np.arange(len(x)), x)


# ---------------------------------------------------------------- noise on a circle

def shimmer(r, steps, f, depth, slowest=1.5, slope=1.0, every=1, fastest=60.0, bands=14):
    """Level (steps, frequencies) that is alive: each part of the spectrum has its own quick turns. depth in dB, every: only
    each so-manieth step is needed."""
    t = sfft.rfftfreq(steps, 1 / SLOW)
    gain = (1 + (t / slowest) ** 2) ** (-slope / 4) * np.exp(-(t / fastest) ** 2)
    gain[0] = 0
    z = sfft.irfft((r.standard_normal((len(t), bands)) + 1j * r.standard_normal((len(t), bands))) * gain[:, None], steps, axis=0)
    z = z + 0.6 * (np.roll(z, 1, 1) + np.roll(z, -1, 1))
    z = z[::every] / np.std(z)
    at = np.interp(np.log(np.maximum(f, 40)), np.linspace(np.log(60), np.log(17000), bands), np.arange(bands))
    low = np.minimum(at.astype(int), bands - 2)
    share = at - low
    return np.exp((z[:, low] * (1 - share) + z[:, low + 1] * share) * depth / 8.686)


def moving_noise(r, n, gain, nfft=1024):
    """Noise whose spectrum moves. gain: (steps, frequencies), one step each nfft / 4 samples, or (1, frequencies)."""
    hop = nfft // 4
    steps, m = n // hop, nfft // 2 + 1
    z = (r.standard_normal((steps, m)) + 1j * r.standard_normal((steps, m))) * gain
    window = signal_window(nfft)
    frames = sfft.irfft(z, nfft, axis=1) * window
    index = (np.arange(steps)[:, None] * hop + np.arange(nfft)) % n
    return np.bincount(index.ravel(), frames.ravel(), minlength=n) * np.sqrt(nfft / 3)


def signal_window(nfft):
    return 0.5 - 0.5 * np.cos(2 * np.pi * np.arange(nfft) / nfft)


def tint(x, *points):
    """Colours a round (or a sound that begins and ends in silence): (Hz, dB) points, straight lines between them per octave."""
    f = np.maximum(sfft.rfftfreq(len(x), 1 / SR), 1)
    at, level = zip(*points)
    gain = db(np.interp(np.log(f), np.log(at), level))
    return sfft.irfft(sfft.rfft(x, axis=0) * (gain if x.ndim == 1 else gain[:, None]), len(x), axis=0)


# ---------------------------------------------------------------- two ears

def ears(angle):
    """Level left and right and the samples by which the left one is late. 0 = ahead, 90 = right, any number of angles."""
    a = np.radians(angle)
    return 0.62 + 0.38 * np.cos(a + 0.96), 0.62 + 0.38 * np.cos(a - 0.96), EARS * np.sin(a) / SOUND_SPEED * SR


def put(out, x, angle, gain=1.0):
    left, right, late = ears(angle)
    out[:, 0] += gain * left * np.roll(x, int(round(late / 2)))
    out[:, 1] += gain * right * np.roll(x, -int(round(late / 2)))
    return out


def strew(out, bank, which, at, gain, angle):
    """Adds many short sounds (rows of bank) to a stereo round."""
    n, length = len(out), bank.shape[1]
    left, right, late = ears(angle)
    for side, level, shift in ((0, left, late / 2), (1, right, -late / 2)):
        start = np.round(at + shift).astype(int) % n
        total = np.zeros(n + length)
        for a in range(0, len(at), 4096):
            part = slice(a, a + 4096)
            index = start[part, None] + np.arange(length)
            total += np.bincount(index.ravel(), (bank[which[part]] * (gain * level)[part, None]).ravel(), minlength=n + length)
        total[:length] += total[n:]
        out[:, side] += total[:n]
    return out


def outdoors(r, x, strength, t60=0.5, bright=2500):
    """Ground, trees and walls around send a little back, different to each ear. x: stereo round."""
    n = len(x)
    seconds = min(1.4 * t60, n / SR)
    t = times(seconds)
    f = sfft.rfftfreq(n, 1 / SR)
    out = np.empty_like(x)
    tails = [sfft.rfft(r.standard_normal(len(t)) * np.exp(-6.9 * t / t60) * np.minimum(1, t / 0.012), n) for _ in range(3)]
    for side in range(2):
        tail = both_sides(f, tails[2], tails[side], 400) / (1 + (f / bright) ** 2)
        out[:, side] = sfft.irfft(sfft.rfft(x.mean(1) * 0.5 + x[:, side] * 0.5) * tail / np.sqrt(np.mean(np.abs(tails[2]) ** 2)), n)
    return x + strength * out


def both_sides(f, common, own, edge):
    """Spectra: long waves are the same at both ears, short ones are not."""
    alike = 1 / (1 + (f / edge) ** 2)
    return common * np.sqrt(alike) + own * np.sqrt(1 - alike)


# ---------------------------------------------------------------- drops

SIZES = np.arange(0.9, 5.6, 0.2)       # millimetres


def fall_speed(d):
    """Metres per second of a drop of d millimetres (Atlas and others)."""
    return 9.65 - 10.3 * np.exp(-0.6 * d)


def drops_per_area(rate):
    """Drops of each size per square metre and second in a rain of `rate` millimetres an hour (Marshall and Palmer)."""
    return 8000 * np.exp(-4.1 * rate ** -0.21 * SIZES) * fall_speed(SIZES) * (SIZES[1] - SIZES[0])


def impact(f, tau, smear, at):
    """Spectrum of the sound of a blow: the change of a force that jumps up and dies away within tau. smear: how soft it lands."""
    w = 2 * np.pi * f[None, :]
    x = 1j * w / (1 / tau[:, None] + 1j * w) ** 1.5 * np.exp(-(w * smear[:, None]) ** 2 / 2 - 1j * w * at[:, None])
    return x


def unit(x):
    """Same energy for each row."""
    return x / np.sqrt(np.sum(x ** 2, axis=1, keepdims=True) + 1e-20)


def log_between(r, low, high, shape):
    return low * (high / low) ** r.uniform(size=shape)


# What a drop hits: softness of the blow in seconds, centre of the spatter in Hz, how long that lasts, shares of energy of the
# blow, the spatter and the body
SURFACES = {
    'stone': dict(smear=(3e-5, 9e-5), spatter=(2400, 7500), lasts=(0.0008, 0.0035), share=(0.50, 0.42, 0.0)),
    'soil': dict(smear=(1.6e-4, 6e-4), spatter=(900, 3600), lasts=(0.0012, 0.004), share=(0.62, 0.34, 0.0)),
    'leaf': dict(smear=(8e-5, 3e-4), spatter=(1500, 6000), lasts=(0.0010, 0.004), share=(0.34, 0.28, 0.42)),
    'puddle': dict(smear=(5e-5, 1.6e-4), spatter=(1900, 6000), lasts=(0.0015, 0.006), share=(0.20, 0.36, 0.0)),
    # Water that drips from a small height into standing water: less of a blow, nearly always a bubble.
    'pool': dict(smear=(1.4e-4, 5e-4), spatter=(1100, 4200), lasts=(0.002, 0.009), share=(0.10, 0.20, 0.0)),
}


def spread_of(r, low, high, m, same):
    """One value per drop between two bounds. same: all fall on one place, which always answers with nearly the same tone."""
    return log_between(r, low, high, (1, 1)) * np.exp(r.normal(0, 0.04, (m, 1))) if same else log_between(r, low, high, (m, 1))


def hits(r, kind, size_mm, metres, length, same=False):
    """One drop per row, each different, all with the same energy. size_mm and metres: arrays."""
    m, p = len(size_mm), SURFACES[kind]
    t = np.arange(length) / SR
    f = sfft.rfftfreq(length, 1 / SR)
    tau = 0.32e-3 * size_mm / fall_speed(size_mm) * r.uniform(0.6, 1.5, m)
    start = r.uniform(2e-5, 6e-5, m) + 1e-4
    blow = unit(sfft.irfft(impact(f, tau, log_between(r, *p['smear'], m), start), length, axis=1))
    decay = log_between(r, *p['lasts'], (m, 1))
    late = np.maximum(0, t[None] - start[:, None])
    burst = r.standard_normal((m, length)) * (1 - np.exp(-late / 2.5e-4)) * np.exp(-late / decay)
    centre = spread_of(r, *p['spatter'], m, same) * np.exp(r.normal(0, 0.15, (m, 1)))
    colour = np.exp(-(np.log2(np.maximum(f, 20) / centre) / r.uniform(0.9, 1.5, (m, 1))) ** 2)
    burst = unit(sfft.irfft(sfft.rfft(burst, axis=1) * colour, length, axis=1))
    a, b, c = p['share']
    x = np.sqrt(a * r.uniform(0.5, 1.5, (m, 1))) * blow + np.sqrt(b * r.uniform(0.4, 1.6, (m, 1))) * burst
    if c:
        # The leaf springs back: a few dull tones that die at once.
        body = np.zeros((m, length))
        for _ in range(3):
            tone, lasts = spread_of(r, 190, 1500, m, same), spread_of(r, 0.002, 0.010, m, same)
            body += r.uniform(0.3, 1, (m, 1)) * np.sin(2 * np.pi * tone * late) * np.exp(-late / lasts)
        x += np.sqrt(c * r.uniform(0.3, 1.7, (m, 1))) * unit(body)
    if kind in ('puddle', 'pool'):
        x += rings(r, size_mm, length, same) * (1.7 if kind == 'pool' else 1)
    # The crown breaks up: a few tiny drops fall back.
    for _ in range(3):
        when = start + r.uniform(0.003, 0.035, m)
        tiny = unit(sfft.irfft(impact(f, tau * r.uniform(0.15, 0.4, m), np.full(m, 7e-5), np.minimum(when, 0.9 * length / SR)), length, axis=1))
        x += tiny * (np.exp(r.normal(-2.9, 0.7, (m, 1))) * (when < 0.8 * length / SR)[:, None])
    # Leaves, ground and air swallow highs on the way.
    x = sfft.irfft(sfft.rfft(x, axis=1) / np.sqrt(1 + (f[None] * (1 + (metres[:, None] / 7) ** 1.2) / 21000) ** 2), length, axis=1)
    return unit(x) * np.minimum(1, (length - np.arange(length)) / (0.2 * length))


def rings(r, size_mm, length, same=False):
    """A heavy drop pulls a bubble under water: it rings with 3.26 kHz per millimetre of radius and climbs a little. Drops
    below two millimetres leave none that can be heard."""
    m = len(size_mm)
    t = np.arange(length)[None] / SR
    radius = 0.27 * size_mm[:, None] ** 0.9 * np.exp(np.clip(r.normal(0, 0.48, (1 if same else m, 1)), -1.1, 1.2) + r.normal(0, 0.09, (m, 1)))
    damping = 130 / radius + 0.0072 * (radius / 1000) ** -1.5
    after = np.maximum(0, t - r.uniform(0.0015, 0.004, (m, 1)) * size_mm[:, None] * min(1, length / 1500))
    tone = 3260 / radius
    x = np.sin(2 * np.pi * tone * (after + r.uniform(0.0, 0.1, (m, 1)) * damping * after ** 2 / 2)) * np.exp(-damping * after) * np.minimum(1, after * tone * 1.5)
    born = r.uniform(size=(m, 1)) < np.clip((size_mm[:, None] - 1.7) / 1.2, 0, 0.75)
    return 1.3 * unit(x) * born * np.sqrt(radius) * r.uniform(0.3, 1.3, (m, 1))


def sheet_hits(r, size_mm, metres, length, same=False):
    """Drops on roofing sheet: a hard tick and many short tones that depend on where it lands."""
    m = len(size_mm)
    t = np.arange(length)[None] / SR
    x = np.zeros((m, length))
    for _ in range(24):
        tone = spread_of(r, 260, 7500, m, same)
        lasts = 0.022 / (1 + (tone / 1000) ** 0.9) * r.uniform(0.5, 1.6, (m, 1))
        x += r.uniform(0.2, 1, (m, 1)) / np.sqrt((560 / tone) ** 3 + (tone / 1800) ** 1.1) * np.sin(2 * np.pi * tone * t + r.uniform(0, 6.28, (m, 1))) * np.exp(-t / lasts)
    x = unit(x * np.minimum(1, t / 1.5e-4))
    return unit(x * r.uniform(0.6, 1, (m, 1)) + 0.55 * hits(r, 'stone', size_mm, metres, length))


def draw_rain(r, per_area, strength, count, height, carries, seconds):
    """The `count` loudest hits on an even ground around the ears: sizes, distances and levels, and the power per second of all
    the others, which are too many and too weak to be told apart. Sound that grazes soft ground dies out faster than by its
    way alone: carries is the distance in metres from which on that counts."""
    def radius(level):
        way = carries ** 2 / 2 * (np.sqrt(1 + 4 * (strength / level / carries) ** 2) - 1)
        return np.maximum(np.sqrt(way), height)
    low, high = 1e-6, strength.max() / height
    for _ in range(60):
        level = np.sqrt(low * high)
        many = np.sum(per_area * np.pi * (radius(level) ** 2 - height ** 2)) * seconds
        low, high = (level, high) if many > count else (low, level)
    edge = radius(level)
    which = np.repeat(np.arange(len(SIZES)), r.poisson(per_area * np.pi * (edge ** 2 - height ** 2) * seconds))
    metres = np.sqrt(height ** 2 + r.uniform(size=len(which)) * (edge[which] ** 2 - height ** 2))
    force = strength[which] / metres / np.sqrt(1 + (metres / carries) ** 2)
    return which, metres, force, np.sum(per_area * strength ** 2 * np.pi * np.log(1 + (carries / edge) ** 2))


def even_out(force, seconds, rate=4.0):
    """No single drop may become a landmark that is recognised in every round: what is louder than all but `rate` drops per
    second comes closer to them."""
    if len(force) < rate * seconds:
        return force
    top = np.partition(force, -int(rate * seconds))[-int(rate * seconds)]
    return np.where(force > top, top * (force / top) ** 0.4, force)


def rain(r, n, rate, ground, count=60000, sectors=8, waves=0.3, slowest=0.10, crowd=1.0, single=1500):
    """One round of rain. ground: {surface: (share of the area, loudness in dB, height of the ears above it, how far it carries)}.
    count: drops that are calculated one by one. waves: how much the rain comes in curtains. crowd: level of the far hiss."""
    seconds, steps = n / SR, n // HOP
    out, bed = np.zeros((n, 2)), np.zeros((n, 2))
    f = sfft.rfftfreq(1024, 1 / SR)
    per_area = drops_per_area(rate)
    strength = np.sqrt(SIZES ** 3 * fall_speed(SIZES) ** 5 / 1e5)
    common = np.array([swell(r, steps, slowest) for _ in range(sectors)]) + swell(r, steps, slowest)
    sizes_total = sum(share * db(gain) ** 2 for share, gain, _, _ in ground.values())
    for kind, (share, gain, height, carries) in ground.items():
        curtain = np.exp(waves * (0.62 * common + 0.48 * swell(r, steps, 2 * slowest)))
        flow = np.cumsum(curtain, axis=1) / curtain.sum(1, keepdims=True)
        part = max(0.12, share * db(gain) ** 2 / sizes_total)
        which, metres, force, rest = draw_rain(r, per_area * share, strength * db(gain), int(count * part), height, carries, seconds)
        force = even_out(force * np.exp(r.normal(0, 0.25, len(which))), seconds, 3 * part)
        sector = r.integers(0, sectors, len(which))
        at = np.empty(len(which))
        for s in range(sectors):
            mine = sector == s
            at[mine] = np.interp(r.uniform(size=mine.sum()), flow[s], np.arange(1, steps + 1)) * HOP
        angle = (sector + r.uniform(size=len(which))) * 360 / sectors
        # What splashes off lands a moment later beside it.
        again = np.flatnonzero((r.uniform(size=len(which)) < 0.25) & (SIZES[which] > 1.8))
        which, metres = np.append(which, which[again] // 2), np.append(metres, metres[again])
        force = np.append(force, force[again] * np.exp(r.normal(-1.3, 0.5, len(again))))
        at, angle = np.append(at, at[again] + r.uniform(0.03, 0.13, len(again)) * SR), np.append(angle, angle[again])
        order = np.argsort(-force)
        near, others = order[:int(single * part)], order[int(single * part):]
        # The close ones are heard one by one: each gets its own sound and its whole length.
        strew(out, hits(r, kind, SIZES[which[near]], metres[near], 2048), np.arange(len(near)), at[near], force[near], angle[near])
        for closer, farther, length in ((0, 4, 640), (4, 9, 384), (9, 1e9, 256)):
            mine = others[(metres[others] >= closer) & (metres[others] < farther)]
            if len(mine) == 0:
                continue
            model = mine[r.integers(0, len(mine), 500)]
            model = model[np.argsort(which[model])]
            bank = hits(r, kind, SIZES[which[model]], metres[model], length)
            rank = np.searchsorted(which[model], which[mine]) + r.integers(0, 40, len(mine))
            strew(out, bank, np.minimum(rank, 499), at[mine], force[mine], angle[mine])
        colour = np.sqrt(np.mean(np.abs(sfft.rfft(bank, 1024, axis=1)) ** 2, axis=0)) / np.sqrt(1 + (f / 5200) ** 2)
        for s in range(sectors):
            field = shimmer(r, steps, f, 1.3, 2.0) * np.sqrt(curtain[s] / curtain[s].mean())[:, None] * colour
            put(bed, moving_noise(r, n, field) * np.sqrt(rest / sectors / SR / np.mean(colour ** 2)), (s + 0.5) * 360 / sectors)
    return out + crowd * bed


def drips(r, n, kinds, gap, loud, near=1.3, far=7.0, uneven=0.22, same=False):
    """Water that gathers on leaves and edges and falls in heavy drops, always from the same places. gap: seconds between two
    of one place, shortest and longest. loud: level against a drop of rain of 2 mm in one metre. same: each place keeps its
    tone; only for slow ones, a quick row of equal tones would beep."""
    sounds, at, force, angle = [], [], [], []
    for kind in kinds:
        count = max(2, int(round(n / SR / log_between(r, *gap, None))))
        # Now and then two in a row, now and then a pause.
        pace = np.cumsum(np.exp(r.normal(0, uneven, count)))
        at.append((pace / pace[-1] + r.uniform()) * n)
        size_mm = np.clip(r.normal(4.4, 0.4, count), 3.2, 5.4)
        metres = np.full(count, np.sqrt(r.uniform(near ** 2, far ** 2)))
        sounds.append(sheet_hits(r, size_mm, metres, 3072, True) if kind == 'sheet' else hits(r, kind, size_mm, metres, 3072, same))
        force.append(loud * np.exp(r.normal(0, 0.3, count)) / metres)
        angle.append(np.full(count, r.uniform(0, 360)))
    force = even_out(np.concatenate(force), n / SR, 0.15 * sum(map(len, force)) * SR / n)
    return strew(np.zeros((n, 2)), np.concatenate(sounds), np.arange(len(force)), np.concatenate(at), force, np.concatenate(angle))


def trickle(r, n, rate, small, large, length=2400):
    """Water that runs: bubbles of many sizes, more small ones, in little surges."""
    count = r.poisson(rate * n / SR)
    surge = np.exp(0.5 * swell(r, n // HOP, 1.5, 1.2, 25))
    at = np.interp(r.uniform(size=count), np.cumsum(surge) / surge.sum(), np.arange(1, len(surge) + 1)) * HOP
    radius = small * (large / small) ** (r.uniform(size=(count, 1)) ** 1.6)
    t = np.arange(length)[None] / SR
    damping = 130 / radius + 0.0072 * (radius / 1000) ** -1.5
    tone = 3260 / radius
    bank = np.sin(2 * np.pi * tone * (t + r.uniform(0.0, 0.1, (count, 1)) * damping * t ** 2 / 2)) * np.exp(-damping * t) * np.minimum(1, t * tone * 1.5)
    return strew(np.zeros((n, 2)), bank, np.arange(count), at, (radius[:, 0] / large) ** 0.7 * np.exp(r.normal(-0.5, 0.6, count)), r.uniform(-25, 25, count)).mean(1)


# ---------------------------------------------------------------- wind

def hiss_of(r, n, u, mean, centre, width=1.3, power=3.0, depth=3.0, lag=(0.12, 0.5), swish=0.5):
    """Grass, leaves, grains: thousands of small contacts. u: speed at the place. Louder and a little higher when it blows
    harder, and later than the gust itself. swish: how much single tufts and twigs stand out."""
    f = sfft.rfftfreq(1024, 1 / SR)
    late = inertia(u, *lag) / mean
    tone = centre * late ** 0.35
    shape = np.exp(-0.5 * (np.log2(np.maximum(f, 30)[None] / tone[:, None]) / width) ** 2)
    stroke = np.exp(swish * swell(r, len(u), 1.2, 1.2, 25))
    return moving_noise(r, n, (late ** power * stroke)[:, None] * shape * shimmer(r, len(u), f, depth, 2.5, 0.9))


def roar_of(r, n, u, mean, edge=260.0, slope=1.6, power=2.4, low=70.0, depth=2.0):
    """Air that breaks up at edges: rushing without a tone, brighter with the speed."""
    f = sfft.rfftfreq(4096, 1 / SR)
    v = (u / mean)[::4]
    shape = (1 + (f[None] / (edge * v[:, None])) ** 2) ** (-slope) / (1 + (low / np.maximum(f, 1)) ** 4)
    lively = shimmer(r, len(u), f, depth, 1.2, 1.3, 4)
    return moving_noise(r, n, v[:, None] ** power * shape * lively, 4096)


def air_of(r, n, u, mean, tone, below=1.6, above=1.3, power=2.8, depth=2.8):
    """The breath of the wind around things of one size: a broad band whose middle climbs and sinks with the speed."""
    f = np.maximum(sfft.rfftfreq(4096, 1 / SR), 1)
    v = (inertia(u, 0.05, 0.12) / mean)[::4]
    away = f[None] / (tone * v[:, None] ** 1.3)
    shape = 1 / np.sqrt(away ** (-2 * below) + away ** (2 * above))
    return moving_noise(r, n, v[:, None] ** power * shape * shimmer(r, len(u), f, depth, 1.5, 1.3, 4), 4096)


def flutter(r, n, u, mean, edge=110.0, low=55.0):
    """Eddies that burst at the ear or microphone itself: dull, restless, different on both sides."""
    def burst():
        beat = np.exp(0.38 * np.tanh(swell(r, len(u), 1.2, 5 / 3) / 1.5) * 1.5)
        return roar_of(r, n, u, mean, edge, 2.0, 2.4, low, 1.0) * to_samples(beat, n)
    common = burst()
    return np.stack([0.6 * common + 0.8 * burst(), 0.6 * common + 0.8 * burst()], -1)


def bits(r, count, length, centre, lasts, width=0.8, body=0.0):
    """Sounds of tiny contacts, one per row: a stalk, a leaf, a grain. body: share of a dull knock below."""
    t = np.arange(length)[None] / SR
    f = sfft.rfftfreq(length, 1 / SR)
    middle, decay = log_between(r, *centre, (count, 1)), log_between(r, *lasts, (count, 1))
    x = r.standard_normal((count, length)) * np.minimum(1, t / (0.3 * decay)) * np.exp(-t / decay)
    x = sfft.irfft(sfft.rfft(x, axis=1) * np.exp(-0.5 * (np.log2(np.maximum(f, 20) / middle) / width) ** 2), length, axis=1)
    if body:
        x = unit(x) + body * unit(np.sin(2 * np.pi * middle * r.uniform(0.15, 0.4, (count, 1)) * t) * np.exp(-t / (1.5 * decay)))
    return unit(x) * np.minimum(1, (length - np.arange(length)) / (0.2 * length))


def contacts(r, out, u, mean, angle, spread, rate, bank, steep=3.0, tail=1.1, lag=(0.1, 0.35)):
    """Single contacts at one place: the harder it blows, the more there are and the stronger. tail: how unequal they are."""
    n = len(out)
    v = np.exp(0.5 * swell(r, len(u), 1.5, 1.2, 25)) * (inertia(u, *lag) / mean) ** steep
    count = r.poisson(rate * n / SR)
    flow = np.cumsum(v) / v.sum()
    at = np.interp(r.uniform(size=count), flow, np.arange(1, len(u) + 1)) * HOP
    loud = np.minimum(np.exp(r.normal(0, tail, count)), np.exp(2.4 * tail)) * np.sqrt(np.interp(at / HOP, np.arange(len(v)), v))
    return strew(out, bank, r.integers(0, len(bank), count), at, loud, angle + r.uniform(-spread, spread, count))


def howl_of(r, n, u, mean, tone, narrow=0.10, wakes=0.85):
    """An edge, a gap or a mast sings with the wind: a breathy band whose pitch goes with the speed. Silent below `wakes`."""
    v = inertia(u, 0.08, 0.15) / mean * np.exp(0.10 * swell(r, len(u), 0.2))
    phase = np.cumsum(to_samples(tone * v ** 1.2 * np.exp(0.015 * swell(r, len(u), 3.0)), n)) / SR
    phase *= np.round(phase[-1]) / phase[-1]
    f = sfft.fftfreq(n, 1 / SR)
    breath = sfft.ifft((r.standard_normal(n) + 1j * r.standard_normal(n)) / (1 + (f / (tone * narrow)) ** 2))
    strength = np.clip((v - wakes) / 0.5, 0, 1.6) ** 1.3 * np.exp(0.25 * swell(r, len(u), 4.0, 1.2))
    return np.real(breath / np.std(breath) * np.exp(2j * np.pi * phase)) * to_samples(strength, n)


def level(x):
    return x / (np.sqrt(np.mean(x ** 2)) + 1e-12)


def settle(x, *points):
    """Last step of a round: colour of the whole recording, nothing below hearing, both sides equally loud on average."""
    x = tint(x, (20, -40), (38, -8), (55, 0), *points)
    heard = tint(x, (100, -20), (1000, 0), (3000, 3), (10000, -2))
    x = x / np.sqrt(np.mean(heard ** 2, axis=0))
    # A circle has no first sample: let it be one in a calm moment, where both sides pass through zero.
    around_ = uniform_filter1d(np.mean(x ** 2, 1), size(0.3), mode='wrap')
    edge = np.abs(x).max(1) + np.abs(np.roll(x, 1, 0)).max(1)
    calm = np.flatnonzero(around_ < np.percentile(around_, 12))
    return np.roll(x, -calm[np.argmin(edge[calm])], 0)


# ---------------------------------------------------------------- loops

# Loops are heard for minutes: a little darker than a recording that is judged by itself.
RAIN = ((250, 0.5), (900, 0), (2500, -1.5), (6000, -3), (16000, -5))


@sound('rainSoft', lufs=-28, loop=True)
def rain_soft(r, v):
    """Light rain on a meadow with a few bushes, a path and first puddles: single drops close by, a breath of rain around."""
    n = lap(225)
    x = rain(r, n, 0.8, {'soil': (0.80, -9, 1.2, 1), 'leaf': (0.10, 6, 0.7, 1), 'stone': (0.04, 4, 1.2, 1.5), 'puddle': (0.06, 4, 1.1, 1.5)}, 40000, crowd=1.8)
    x += drips(r, n, ['leaf'] * 8 + ['soil'] * 4 + ['puddle'] * 5, (0.9, 5), 3.2)
    return settle(outdoors(r, x, 0.2, 0.4), *RAIN)


@sound('rainSteady', lufs=-24, loop=True)
def rain_steady(r, v):
    """It rains for good: everything is wet, leaves and edges drip."""
    n = lap(216)
    x = rain(r, n, 5.0, {'soil': (0.68, -8, 1.4, 2), 'leaf': (0.11, 5, 0.8, 2.5), 'stone': (0.09, 3, 1.4, 3), 'puddle': (0.12, 3, 1.3, 3)}, 80000, crowd=1.8, waves=0.55)
    x += drips(r, n, ['leaf'] * 12 + ['stone'] * 4 + ['puddle'] * 12, (0.35, 2.2), 15.0)
    return settle(outdoors(r, x, 0.25, 0.4), *RAIN)


@sound('rainStorm', lufs=-19, loop=True)
def rain_storm(r, v):
    """Downpour: the ground is under water, sheets of rain pass, all around it roars."""
    n = lap(210)
    x = rain(r, n, 40.0, {'soil': (0.45, -4, 1.5, 12), 'leaf': (0.20, 3, 1.2, 25), 'stone': (0.15, 0, 1.5, 25), 'puddle': (0.20, 1, 1.5, 25)}, 110000, waves=0.85, slowest=0.16)
    x = level(x + drips(r, n, ['leaf'] * 10 + ['stone'] * 6 + ['puddle'] * 12, (0.12, 0.8), 60.0))
    steps = n // HOP
    far = swell(r, steps, 0.12)
    for angle in range(0, 360, 45):
        u = np.exp(0.13 * far + 0.12 * swell(r, steps, 0.2))
        put(x, level(roar_of(r, n, u, 1, 480, 0.9, 2.0, 110, 1.5)), angle + r.uniform(-15, 15), 0.22)
    # The water has nowhere to go and runs off on both sides.
    put(x, level(trickle(r, n, 260, 0.8, 4.5)), -70, 0.13)
    put(x, level(trickle(r, n, 200, 0.9, 5.5)), 55, 0.10)
    return settle(outdoors(r, x, 0.35, 0.5), (250, 1), (700, 0), (2500, -2.5), (6000, -4.5), (16000, -7))


@sound('rainPuddles', lufs=-27, loop=True)
def rain_puddles(r, v):
    """Only the drops that fall into standing water, close by: patter, spatter and the bubbles they leave."""
    n = lap(200)
    x = rain(r, n, 2.0, {'puddle': (1.0, 0, 0.55, 0.8)}, 40000, crowd=1.0)
    x += drips(r, n, ['puddle'] * 9, (0.5, 3), 3.0, 0.8, 4)
    return settle(outdoors(r, x, 0.2, 0.3), (250, 2), (900, 1), (2500, -1), (5000, -3), (16000, -5))


@sound('rainRoof', lufs=-25, loop=True)
def rain_roof(r, v):
    """Beside a shed with a roof of sheet metal: it patters and drums, the eaves drip on a ledge, the gutter runs."""
    n = lap(192)
    out = np.zeros((n, 2))
    per_area, strength = drops_per_area(4.0), np.sqrt(SIZES ** 3 * fall_speed(SIZES) ** 5 / 1e5)
    which, metres, force, _ = draw_rain(r, per_area, strength, 45000, 1.9, 4, n / SR)
    wave = np.exp(0.3 * swell(r, n // HOP, 0.12))
    at = np.interp(r.uniform(size=len(which)), np.cumsum(wave) / wave.sum(), np.arange(1, len(wave) + 1)) * HOP
    angle = r.uniform(-100, 100, len(which))
    model = r.integers(0, len(which), 1200)
    model = model[np.argsort(which[model])]
    bank = sheet_hits(r, SIZES[which[model]], metres[model], 2048)
    rank = np.minimum(np.searchsorted(which[model], which) + r.integers(0, 60, len(which)), 1199)
    strew(out, bank, rank, at, even_out(force * np.exp(r.normal(0, 0.3, len(which))), n / SR), angle)
    x = level(out) + 0.4 * level(drips(r, n, ['sheet'] * 12, (0.8, 3), 1, 1.5, 5)) + 0.28 * level(drips(r, n, ['stone'] * 3 + ['pool'] * 5, (0.4, 2), 1, 1.5, 6))
    put(x, level(trickle(r, n, 170, 0.9, 5.0)), -50, 0.2)
    return settle(outdoors(r, x, 0.35, 0.35), (300, -1), (900, 0), (2500, 0), (6000, -2), (16000, -5))


@sound('dripping', lufs=-31, loop=True)
def dripping(r, v):
    """The rain is over: drops from leaves and eaves, each place with its own tone and its own patience, a rivulet far off."""
    n = lap(224)
    x = drips(r, n, ['pool'] * 11 + ['leaf'] * 5 + ['soil'] * 4, (1.3, 6), 1.0, 3, 12, 0.35, True)
    count = int(2.5 * n / SR)
    for kind in ('leaf', 'soil', 'pool'):
        some = r.poisson(count / 3)
        metres = np.sqrt(r.uniform(3.5 ** 2, 16 ** 2, some))
        strew(x, hits(r, kind, r.uniform(2.5, 5, some), metres, 2048), np.arange(some), r.uniform(0, n, some), 0.8 * r.uniform(0.3, 1.2, some) / metres, r.uniform(0, 360, some))
    quiet = np.std(x)
    put(x, level(trickle(r, n, 70, 0.7, 3.5)), 60, 0.16 * quiet)
    for angle in range(30, 390, 60):
        put(x, level(roar_of(r, n, np.exp(0.12 * swell(r, n // HOP, 0.1)), 1, 700, 0.9, 2, 90, 1.5)), angle, 0.09 * quiet)
    return settle(outdoors(r, x, 0.3, 0.5), (900, 0), (6000, -1), (16000, -3))


def around(r, count, near, far):
    """Places on all sides: (angle, metres). The two closest lie left and right of the ears."""
    angles = (np.arange(count) + r.uniform(-0.35, 0.35, count)) * 360 / count
    metres = np.geomspace(near, far, count)
    left, right = np.argmin(np.sin(np.radians(angles))), np.argmax(np.sin(np.radians(angles)))
    rest = r.permutation([k for k in range(count) if k not in (left, right)])
    order = np.concatenate([r.permutation([left, right]), rest])
    return [(angles[k], d) for k, d in zip(order, metres)]


def layers(r, n, places, u, mean, *parts):
    """parts: (weight, how the loudness falls with the distance, function of the speed at a place and its number)."""
    out = np.zeros((n, 2))
    for weight, fall, make in parts:
        x = np.zeros((n, 2))
        for k, (angle, metres) in enumerate(places):
            put(x, level(make(u[k + 1], k)), angle, metres ** -fall)
        out += weight * level(x)
    return out


def field(r, n, speed, strength, places, eddy=8.0):
    """Wind speed at the ears (first) and at each place. strength: by how much it moves as a whole, relative to the mean. Of a
    dozen rounds the one in which no gust stands out and no pause between two gusts returns: the ear finds a rhythm at once."""
    best, least = None, 1e9
    near = np.array([1.0] + [1 / d for _, d in places])
    near /= near.sum()
    for _ in range(12):
        u = gusts(r, n // HOP, [(0, 0.1)] + places, speed, eddy)
        whole = near @ u
        whole -= whole.mean()
        again = sfft.irfft(np.abs(sfft.rfft(whole)) ** 2)
        score = again[int(1.2 * SLOW):len(whole) // 2].max() / again[0] + 0.4 * max(0, whole.max() / whole.std() - 1.9)
        if score < least:
            best, least = u / whole.std(), score
    return speed * np.exp(strength * best)


@sound('windSoft', lufs=-28, loop=True)
def wind_soft(r, v):
    """A meadow: breath of air, grass that brushes against grass."""
    n, mean = lap(225), 3.6
    places = around(r, 9, 1.3, 16)
    u = field(r, n, mean, 0.115, places)
    tones = r.permutation(np.geomspace(230, 760, 9))
    x = layers(r, n, places, u, mean,
               (1.0, 0.6, lambda s, k: air_of(r, n, s, mean, tones[k], 1.0)),
               (0.32, 0.9, lambda s, k: hiss_of(r, n, s, mean, r.uniform(2300, 4600), 1.1)))
    stalks = bits(r, 500, 384, (2200, 7000), (0.0006, 0.004))
    grass = np.zeros((n, 2))
    for (angle, metres), s in zip(places, u[1:]):
        if metres < 6:
            contacts(r, grass, s, mean, angle, 15, 260 / metres, stalks * metres ** -0.7)
    return settle(x + 0.22 * level(grass) + 0.35 * level(flutter(r, n, u[0], mean, 95)), (6000, 0), (16000, -4))


@sound('windStrong', lufs=-21, loop=True)
def wind_strong(r, v):
    """Open land in a stiff wind: it pushes against the ear, everything that stands in it rushes."""
    n, mean = lap(216), 9.0
    places = around(r, 9, 1.4, 20)
    u = field(r, n, mean, 0.10, places, 14)
    tones = r.permutation(np.geomspace(250, 1000, 9))
    x = layers(r, n, places, u, mean,
               (0.9, 0.6, lambda s, k: air_of(r, n, s, mean, tones[k], 1.1)),
               (0.7, 0.4, lambda s, k: roar_of(r, n, s, mean, r.uniform(260, 520), 1.1, 2.4, 80, 2.5)),
               (0.30, 0.9, lambda s, k: hiss_of(r, n, s, mean, r.uniform(1700, 4200), 1.2)))
    stalks = bits(r, 500, 384, (1800, 6500), (0.0006, 0.004))
    grass = np.zeros((n, 2))
    for (angle, metres), s in zip(places, u[1:]):
        if metres < 6:
            contacts(r, grass, s, mean, angle, 15, 600 / metres, stalks * metres ** -0.7)
    return settle(x + 0.18 * level(grass) + 0.5 * level(flutter(r, n, u[0], mean, 160)), (2500, 0), (6000, -1.5), (16000, -6))


@sound('windHowl', lufs=-24, loop=True)
def wind_howl(r, v):
    """Around houses, masts and open windows in a storm: every gap has its own breathy band that climbs and sinks."""
    n, mean = lap(210), 12.0
    places = [(-75, 9), (-40, 14), (-12, 20), (20, 12), (48, 17), (80, 8), (150, 12), (215, 15)]
    tones = [310, 455, 245, 540, 375, 690, 280, 610]
    u = field(r, n, mean, 0.11, places, 14)
    x = layers(r, n, places, u, mean,
               (0.9, 0, lambda s, k: howl_of(r, n, s, mean, tones[k], 0.09) + 0.45 * howl_of(r, n, s, mean, tones[k] * 1.52, 0.14, 0.95)),
               (0.7, 0, lambda s, k: air_of(r, n, s, mean, tones[k] * r.uniform(0.8, 1.3), 1.0, 1.4)))
    return settle(outdoors(r, x + 0.3 * level(flutter(r, n, u[0], mean, 150)), 0.5, 1.1, 1800))


@sound('windTrees', lufs=-25, loop=True)
def wind_trees(r, v):
    """Crowns at some distance: the leaves of each rustle when the gust has reached it, twigs rush below."""
    n, mean = lap(224), 6.0
    places = [(-95, 9), (-60, 14), (-28, 8), (5, 18), (32, 11), (62, 7), (100, 15), (160, 12), (215, 10)]
    u = field(r, n, mean, 0.13, places, 25)
    tones = r.permutation(np.geomspace(320, 1100, 9))
    x = layers(r, n, places, u, mean,
               (0.7, 1.5, lambda s, k: hiss_of(r, n, s, mean, r.uniform(1900, 3800), 1.25, 3.0, 3.0, (0.25, 0.8))),
               (0.6, 0.8, lambda s, k: air_of(r, n, s, mean, tones[k], 0.9)))
    leaves_ = bits(r, 700, 512, (1300, 6000), (0.0007, 0.005), 0.9, 0.4)
    rustle = np.zeros((n, 2))
    for (angle, metres), s in zip(places, u[1:]):
        contacts(r, rustle, s, mean, angle, 12, 700, leaves_ * 9 / metres, 3.5, 1.2, (0.25, 0.8))
    return settle(outdoors(r, x + 0.7 * level(rustle), 0.35, 0.6), (900, 0), (2500, -1), (6000, -2), (16000, -5))


@sound('windSnow', lufs=-27, loop=True)
def wind_snow(r, v):
    """Empty white land: thin air above, grains of ice that run over the crust in streaks."""
    n, mean = lap(216), 6.5
    places = around(r, 9, 1.4, 20)
    u = field(r, n, mean, 0.10, places, 9)
    tones = r.permutation(np.geomspace(320, 1100, 9))
    x = layers(r, n, places, u, mean,
               (1.0, 0.5, lambda s, k: air_of(r, n, s, mean, tones[k], 1.9, 1.9)),
               (0.35, 0.3, lambda s, k: roar_of(r, n, s, mean, r.uniform(200, 380), 1.4, 2.4, 90)),
               (0.13, 0.9, lambda s, k: hiss_of(r, n, s, mean, r.uniform(4800, 8500), 0.8, 3.6, 3.0, (0.05, 0.25), 0.6)))
    ice = bits(r, 500, 128, (4500, 11000), (0.00012, 0.0006), 0.7)
    drift = np.zeros((n, 2))
    for (angle, metres), s in zip(places, u[1:]):
        if metres < 9:
            contacts(r, drift, s, mean, angle, 20, 2200 / metres, ice * metres ** -0.7, 5.0, 1.0, (0.04, 0.2))
    return settle(x + 0.15 * level(drift) + 0.32 * level(flutter(r, n, u[0], mean, 130)))


@sound('sandStorm', lufs=-22, loop=True)
def sand_storm(r, v):
    """Sand that blows against stones, sheet metal and clothes, in a storm that roars."""
    n, mean = lap(210), 13.0
    places = around(r, 9, 1.2, 16)
    u = field(r, n, mean, 0.115, places, 14)
    tones = r.permutation(np.geomspace(230, 900, 9))
    x = layers(r, n, places, u, mean,
               (0.8, 0.5, lambda s, k: air_of(r, n, s, mean, tones[k], 1.1)),
               (0.8, 0.3, lambda s, k: roar_of(r, n, s, mean, r.uniform(240, 480), 1.1, 2.4, 80, 2.5)),
               (0.32, 0.9, lambda s, k: hiss_of(r, n, s, mean, r.uniform(3000, 6500), 1.0, 3.4, 3.0, (0.03, 0.15), 0.5)))
    sand = bits(r, 600, 192, (3000, 9500), (0.00015, 0.0012), 0.7)
    grains = np.zeros((n, 2))
    for (angle, metres), s in zip(places, u[1:]):
        if metres < 9:
            contacts(r, grains, s, mean, angle, 20, 3500 / metres, sand * metres ** -0.7, 4.0, 1.1, (0.03, 0.15))
    return settle(x + 0.28 * level(grains) + 0.55 * level(flutter(r, n, u[0], mean, 170)), (4000, 0), (9000, -2), (16000, -6))


# ---------------------------------------------------------------- gusts that come and go

def passing(r, seconds, speed, rough, peak):
    """Speed at some places while one gust walks over them."""
    n = lap(int(round(seconds * SR / 5120)))
    steps = n // HOP
    t = np.linspace(0, 1, steps)
    places = [(a, d) for a, d in zip(range(-150, 180, 40), r.permutation(np.geomspace(2, 14, 9)))]
    side = r.choice([-1, 1])
    u = speed * np.exp(rough * gusts(r, steps, [(0, 0.1)] + places, speed, 8.0))
    for k, (angle, metres) in enumerate([(0, 0.1)] + places):
        late = side * metres * np.sin(np.radians(angle)) / speed / seconds * 0.6
        x = np.clip((t - late) / 1.0, 0, 1)
        shape = np.where(x < peak, np.sin(np.pi / 2 * x / peak) ** 2, np.cos(np.pi / 2 * (x - peak) / (1 - peak)) ** 2)
        u[k] *= shape ** 0.45 + 1e-3
    return n, places, u


def gust(r, seconds, speed, rough, tones, dull, hiss, peak):
    n, places, u = passing(r, seconds, speed, rough, peak)
    # Another gust, another place: other things stand in its way.
    tones = r.permutation(np.geomspace(*tones, len(places))) * r.uniform(0.75, 1.35)
    dull, hiss = dull * r.uniform(0.6, 1.5), hiss * r.uniform(0.6, 1.5)
    grass, body = np.zeros((n, 2)), np.zeros((n, 2))
    for k, ((angle, metres), s) in enumerate(zip(places, u[1:])):
        put(grass, hiss_of(r, n, s, speed, r.uniform(2000, 4600), 1.25, 2.8), angle, metres ** -0.6)
        put(body, level(air_of(r, n, s, speed, tones[k])) + 0.6 * level(roar_of(r, n, s, speed, r.uniform(0.5, 1) * tones[k], 1.1, 2.6, 80, 2.5)), angle)
    x = level(body) + hiss * level(grass) + dull * level(flutter(r, n, u[0], speed, 130))
    return x * np.sin(np.pi * np.arange(n) / n)[:, None] ** 0.5


@sound('gustSoft', variants=4, lufs=-27, start=0.3, end=0.5)
def gust_soft(r, v):
    return gust(r, (3.6, 4.4, 5.0, 4.0)[v], 5.0, 0.2, (220, 850), 0.35, 0.4, (0.4, 0.5, 0.35, 0.45)[v])


@sound('gustStrong', variants=4, lufs=-20, start=0.2, end=0.5)
def gust_strong(r, v):
    return gust(r, (4.2, 5.2, 5.8, 4.8)[v], 11.0, 0.22, (240, 1200), 0.6, 0.38, (0.35, 0.45, 0.3, 0.5)[v])


# ---------------------------------------------------------------- thunder

BEND = 0.06              # a channel turns by about 16 degrees at each corner, whatever the scale (Hill)


def crooked(r, points, times_, bend):
    """A line that breaks again and again: every piece gets a new corner in its middle, moved by a share of its length."""
    for _ in range(times_):
        a, b = points[:-1], points[1:]
        long = np.linalg.norm(b - a, axis=1, keepdims=True)
        middle = (a + b) / 2 + r.standard_normal(a.shape) * long * bend
        out = np.empty((len(points) * 2 - 1, 3))
        out[::2], out[1::2] = points, middle
        points = out
    return points


def channel(r, distance, cloud, peals, branches, streamers=0):
    """Where the bolt runs: [(points, level of each piece)]. x = right, y = ahead, z = up, metres, the listener is at 0. peals:
    how often the channel in the cloud turns across the line of sight. Such a piece arrives all at once and claps, a piece
    that leads away arrives drawn out and rolls. Every line gets thinner towards its end."""
    turn = r.uniform(-0.6, 0.6)
    foot = np.array([distance * np.sin(turn), distance * np.cos(turn), 0.0])
    lean = r.normal(0, 0.3, 2)
    way = [foot]
    heights = np.linspace(0, cloud, 7)
    for step in np.diff(heights):
        way.append(way[-1] + np.array([lean[0] + r.normal(0, 0.4), lean[1] + r.normal(0, 0.4), 1]) * step)
    for _ in range(peals):
        out = way[-1] / np.linalg.norm(way[-1])
        across = np.cross(out, [0, 0, 1]) * r.choice([-1, 1])
        away = r.uniform(250, 900)
        way.append(way[-1] + out * away * [1, 1, 0.3] + across * r.normal(0, 0.4) * away)
        way.append(way[-1] + (across + out * r.normal(0, 0.12)) * r.uniform(250, 800) + np.array([0, 0, r.normal(0, 60)]))
    main = crooked(r, np.array(way), 11, BEND)
    # Some stretches are fed better than others: with them the roll swells and sinks.
    count = 2 * len(way)
    fed = np.exp(np.interp(np.linspace(0, count - 1, len(main) - 1), np.arange(count), r.normal(0, 0.8, count)))
    fed[:2 ** 11] = np.maximum(fed[:2 ** 11], 1)
    parts = [(main, fed * np.minimum(1, np.linspace(2.2, 0, len(main) - 1)))]
    trunk = main[:6 * 2 ** 11]
    for _ in range(branches):
        start = trunk[int(r.uniform(0.12, 0.95) * len(trunk))]
        long = r.uniform(0.08, 0.35) * cloud
        out = np.array([r.normal(0, 0.8), r.normal(0, 0.8), -r.uniform(0.3, 1.0)])
        middle = start + out * long * 0.5 + r.normal(0, 0.1, 3) * long
        line = crooked(r, np.array([start, middle, start + out * long]), 9, BEND)
        parts.append((line, r.uniform(0.2, 0.6) * np.linspace(1, 0, len(line) - 1)))
    for _ in range(streamers):
        root = foot * r.uniform(0.3, 1.0) + np.array([r.normal(0, 25), r.normal(0, 25), 0])
        up = np.array([r.normal(0, 12), r.normal(0, 12), r.uniform(8, 45)])
        line = crooked(r, np.array([root, root + up]), 8, 2 * BEND)
        parts.append((line, r.uniform(0.07, 0.27) * np.linspace(1, 0, len(line) - 1)))
    return parts


def heard(points):
    """Level at the listener of a shock from each point. Warm ground bends sound upwards: what happens low and far away
    arrives only as a shadow."""
    way = np.linalg.norm(points, axis=1)
    return 1 / way / np.sqrt(1 + (way ** 2 / 40000 / np.maximum(points[:, 2], 1)) ** 2)


def detour(r, way):
    """Seconds by which each shock is late because uneven air bends its way: after kilometres nothing arrives as one blow."""
    return r.gamma(4.0, 0.12, len(way)) * np.tanh((way / 3400) ** 3)


def pick_channel(r, soon, seconds, *shape):
    """Of a dozen bolts the one that is best to listen to: it speaks up within `soon` seconds and swells several times."""
    best, most = None, -1e9
    for _ in range(12):
        parts = channel(r, *shape)
        middle = np.concatenate([(line[1:] + line[:-1]) / 2 for line, _ in parts])
        weight = np.concatenate([strength * np.linalg.norm(np.diff(line, axis=0), axis=1) for line, strength in parts])
        way = np.linalg.norm(middle, axis=1)
        at = (((way - way.min()) / SOUND_SPEED + detour(r, way)) * 500).astype(int)
        push = np.bincount(at, weight * heard(middle), minlength=int(seconds * 500))[:int(seconds * 500)]
        # Echoes fill the gaps between the claps.
        flow = signal.lfilter([1], [1, -np.exp(-6.9 / 3.0 / 500)], push ** 2)
        curve_ = 10 * np.log10(np.convolve(flow, np.ones(150) / 150, 'same')[::50] + 1e-12)
        early = np.argmax(curve_ > curve_.max() - 7) / 10
        swells = signal.find_peaks(curve_[8:int(8 * seconds)], prominence=3)[1]['prominences']
        score = np.minimum(swells, 7).sum() / 5 - 4 * max(0, early - soon) - 0.15 * max(0, curve_.max() - 22 - curve_[int(5 * seconds)])
        if score > most:
            best, most = parts, score
    return best


def swallowed(f, metres):
    """Level after a way through damp air: dB per kilometre from the tables for 15 degrees and 70 per cent."""
    loss = np.interp(np.log(np.maximum(f, 20)), np.log([20, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000, 24000]),
                     [0.02, 0.12, 0.4, 1.1, 2.4, 4.6, 9.5, 27, 92, 260, 420])
    return 10 ** (-loss * metres / 20000)


def shock_wave(long):
    """Pressure jumps up, falls below that of the air and comes back slowly."""
    t = times(long * 3.2)
    x = np.where(t < long, 1 - 2 * t / long, -np.exp(-(t - long) / (0.35 * long)))
    return x - x.sum() / len(x)


def smoothed(power, window):
    """Level around each moment, before and after it alike."""
    return lp(lp(power, 0.16 / window, 1)[::-1], 0.16 / window, 1)[::-1].clip(0) + 1e-12


def tamed(x, most=2.9):
    """Needles that stand out by more than `most` times the level around them give way, on both sides alike."""
    top = uniform_filter1d(maximum_filter1d(np.abs(x).max(1), size(0.004)), size(0.003))
    return x / (1 + (top / (most * np.sqrt(smoothed(np.mean(x ** 2, 1), 0.03)))) ** 4)[:, None] ** 0.25


def thunder(r, seconds, parts, wave, crack, tail, rise, t60, even, soft):
    """Sum of the shocks of all pieces at two ears, each after its own way. wave: seconds that a shock lasts. crack: share of
    short sharp ones close by. tail, rise, t60: what hills, woods and layers of air send after it. soft: seconds in which it
    swells at the earliest: far away the first of it creeps along the ground."""
    n = size(seconds)
    lead = 0.05
    # The hotter a piece of the channel, the longer its wave: no two pieces sound alike.
    waves = np.concatenate([wave * np.geomspace(0.5, 1.9, 7), [0.0003, 0.0005, 0.0008]])
    points, weight, heat = [], [], []
    for line, strength in parts:
        a, b = line[:-1], line[1:]
        points.append(a + (b - a) * r.uniform(size=(len(a), 1)))
        weight.append(strength * np.linalg.norm(b - a, axis=1) * np.minimum(3, np.exp(r.normal(0, 0.6, len(a)))))
        slow = np.interp(np.arange(len(a)), np.linspace(0, len(a), 12), r.uniform(0.5, 6.0, 12))
        heat.append(slow + r.normal(0, 0.8, len(a)) - 2.0 * (strength[0] < 1))
    points, weight, heat = np.concatenate(points), np.concatenate(weight), np.concatenate(heat)
    way = np.linalg.norm(points - np.array([0, 0, 1.6]), axis=1)
    nearest = way.min()
    kind = np.clip(np.round(heat), 0, 6).astype(int)
    kind = np.where(r.uniform(size=len(way)) < crack * np.exp(-way / 450), r.integers(7, 10, len(way)), kind)
    weight *= heard(points)
    late = detour(r, way) + lead
    out = np.zeros((n, 2))
    # Level of the echo where it is strongest, as a power: `tail` says how loud it is against what comes straight.
    echoes = [paint(r, t60 * 1.2, lambda t, f: 10 ** (-3 * t / (t60 / (1 + (f / 500) ** 0.8))) * np.minimum(1, t / rise) / (1 + (f / 900) ** 2), 1024) for _ in range(3)]
    f = sfft.rfftfreq(len(echoes[0]), 1 / SR)
    echoes = [sfft.rfft(x) for x in echoes]
    whole = np.sqrt(np.mean(np.abs(echoes[2][(f > 40) & (f < 250)]) ** 2))
    for side, ear in enumerate((-0.3, 0.3)):
        way = np.linalg.norm(points - np.array([ear, 0, 1.6]), axis=1)
        at = ((way - nearest) / SOUND_SPEED + late) * SR
        x = np.zeros(n)
        for k, long in enumerate(waves):
            mine = (kind == k) & (at < n - 2)
            low = at[mine].astype(int)
            share = at[mine] - low
            force = weight[mine]
            train = np.bincount(low, force * (1 - share), minlength=n) + np.bincount(low + 1, force * share, minlength=n)
            x += signal.fftconvolve(train, shock_wave(long))[:n]
        # A shock is what arrives from a whole straight piece; the sum over its points would dull it by half a turn of the
        # spectrum, which the root of the frequency gives back.
        x = tv_filter(x, lambda t, f: swallowed(f, nearest + SOUND_SPEED * np.maximum(0, t - lead)) * np.sqrt(f / 200) / (1 + (30 / np.maximum(f, 1)) ** 4), 1024)
        echo = sfft.irfft(both_sides(f, echoes[2], echoes[side], 160), 2 * (len(f) - 1)) / whole
        out[:, side] = x + tail * signal.fftconvolve(x, echo)[:n]
    # A recordist's level control: the roll stays audible after the blow.
    env = np.sqrt(smoothed(np.mean(out ** 2, 1), 0.06))[:n // HOP * HOP:HOP]
    env = env / env.max() + 0.004
    out *= np.interp(np.arange(n) / HOP, np.arange(len(env)), env ** -even * np.minimum(1, inertia(env, soft, 0.02) / env))[:, None]
    out = tamed(out)
    return out * (np.minimum(1, (seconds - times(seconds)) / (0.35 * seconds)) ** 1.5)[:, None]


@sound('thunderNear', variants=6, lufs=-14, end=0.4)
def thunder_near(r, v):
    seconds = (11, 12.5, 10, 13, 11.5, 14)[v]
    parts = pick_channel(r, 0.6, seconds, r.uniform(110, 260), r.uniform(2200, 3400), 4, 9, 14)
    return thunder(r, seconds, parts, r.uniform(0.0022, 0.0034), 0.8, 0.55, 0.08, 3.5, 0.35, 0.001)


@sound('thunderMid', variants=6, lufs=-16, end=0.6)
def thunder_mid(r, v):
    seconds = (11, 12.5, 10, 13, 11.5, 14)[v]
    parts = pick_channel(r, 0.5, seconds, r.uniform(900, 1900), r.uniform(2400, 4000), 4, 8)
    return thunder(r, seconds, parts, r.uniform(0.003, 0.0044), 0.6, 0.8, 0.12, 3.5, 0.25, 0.03)


@sound('thunderFar', variants=6, lufs=-21, start=0.3, end=0.8)
def thunder_far(r, v):
    seconds = (10, 12, 9, 13, 11, 14)[v]
    parts = pick_channel(r, 1.5, seconds, r.uniform(3200, 5500), r.uniform(3000, 5000), 4, 6)
    x = thunder(r, seconds, parts, r.uniform(0.004, 0.0056), 0, 1.3, 0.35, 4.0, 0.15, 0.5)
    # Small loudspeakers show nothing of it below 150 Hz: a little more of what is above, as from a hill in between that throws it back.
    return np.stack([peak(side, 320, 4, 0.6) for side in x.T], -1)
