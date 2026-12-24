"""Everything that is struck. Each instrument has several strengths and several takes of each; a hit picks a take that was not used just before."""
import hashlib
import inspect

import numpy as np
from scipy.special import jv

import kernel
from core import SR, WORK, add, bp, convolve, eq, fade, hp, lp, noise, norm, pan, rms, rng, seat, size, times

CACHE = WORK / 'hits'
# Tones of a round skin, relative to the lowest, and how much each swings when struck `out` of the middle (0 to 1).
SKIN = [(0, 1.000), (1, 1.593), (2, 2.135), (0, 2.295), (3, 2.653), (1, 2.917), (4, 3.155), (2, 3.500), (0, 3.598), (5, 3.647), (3, 4.058), (6, 4.131),
        (1, 4.230), (4, 4.601), (7, 4.610), (2, 4.832), (0, 4.903), (8, 5.084), (5, 5.131), (3, 5.412), (1, 5.540), (6, 5.651), (4, 5.976), (2, 6.153), (7, 6.163)]


def skin(r, n, base, t60, out=0.25, dull=1.0, bend=0.0, bend_time=0.02, air=0.06, count=25, slope=0.75):
    """A drum head: tones that die faster the higher they are, all of them sharper while it swings wide."""
    ratio = np.array([q for _, q in SKIN[:count]])
    amp = np.array([abs(jv(m, q * 2.405 * out)) * (1.4 if m else 1.0) for m, q in SKIN[:count]]) / ratio ** 0.35
    f = base * ratio * (1 - air * np.exp(-ratio / 2.5)) / (1 - air * np.exp(-1 / 2.5)) * (1 + r.normal(0, 0.012, count))
    amp = amp * r.uniform(0.7, 1.3, count) / (1 + (f * dull / 1400) ** 2)
    curve = 1 + bend * np.exp(-np.arange(n // 16 + 2) * 16 / SR / bend_time)
    return kernel.modes(n, f, t60 / ratio ** slope * r.uniform(0.85, 1.15, count), amp, r.uniform(-0.5, 0.5, count), 0.0004, curve)


def tick(r, seconds, sharp, tail=0.004):
    """Contact of stick and skin: a pulse as short as the stick is hard, with a grain of noise. sharp: seconds."""
    n = size(seconds)
    t = np.arange(n) / SR
    pulse = np.where(t < sharp, np.sin(np.pi * t / sharp) ** 2, 0)
    grain = lp(noise(r, seconds), min(18000, 0.8 / sharp)) * np.exp(-t / tail)
    return pulse.astype(np.float32) + 0.35 * grain


def bodies(r, n, freqs, t60, amps, spread=0.02):
    freqs = np.asarray(freqs, float)
    return kernel.modes(n, freqs * (1 + r.normal(0, spread, len(freqs))), np.asarray(t60) * r.uniform(0.85, 1.15, len(freqs)), np.asarray(amps) * r.uniform(0.75, 1.25, len(freqs)),
                        r.uniform(0, 6.28, len(freqs)))


# ---------------------------------------------------------------- kit

def kick(r, v):
    n = size(0.55)
    f = 53 * r.normal(1, 0.004)
    x = skin(r, n, f, 0.46, 0.08, dull=3.2, bend=0.55 + 0.35 * v, bend_time=0.0125, count=12, slope=1.1)
    x = x + 0.35 * skin(r, n, 61, 0.30, 0.3, dull=2.4, bend=0.3, count=9)
    click = tick(r, 0.05, 0.00055 - 0.00015 * v, 0.0028)
    click = click + bodies(r, len(click), [2450, 3300, 4300, 5900, 8200], [0.022, 0.018, 0.015, 0.011, 0.008], [0.55, 0.8, 0.8, 0.5, 0.3]) * 0.55
    x = x / np.max(np.abs(x))
    add(x, hp(click, 1400), 0.0007, 0.62 + 0.42 * v)
    x = np.tanh(1.7 * eq(x, ('peak', 330, -9, 0.8), ('peak', 62, 2.5, 1.2), ('hp', 34, 2)))
    return fade(x, 0.0002, 0.08)


def deep_kick(r, v):
    """The kick of a drum computer: a sine that falls into place, long and round, with a dry knock in front."""
    n = size(0.75)
    t = np.arange(n) / SR
    f = 47 + 62 * np.exp(-t / 0.028) + 210 * np.exp(-t / 0.0045)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.minimum(1, t / 0.0006) * np.exp(-np.maximum(0, t - 0.09) / 0.13)
    x = np.tanh(x * (1.6 + 0.8 * v))
    add(x, hp(tick(r, 0.02, 0.0004, 0.0018), 900), 0, 0.45 * (0.5 + 0.6 * v))
    return fade(x.astype(np.float32), 0.0002, 0.1)


def cold_snare(r, v):
    """Hiss and a short tone from a machine, thrown against a concrete wall."""
    n = size(0.5)
    t = np.arange(n) / SR
    body = np.sin(2 * np.pi * np.cumsum(178 + 120 * np.exp(-t / 0.008)) / SR) * np.exp(-t / 0.055)
    hiss = np.stack([eq(noise(r, 0.5), ('hp', 1100, 2), ('peak', 3600, 4, 0.8), ('high', 9000, -5)) for _ in range(2)], 1)
    out = hiss * (0.8 * np.exp(-t / 0.05) + 0.2 * np.exp(-t / 0.14))[:, None] * 0.45 + 0.8 * body[:, None]
    add(out, np.stack([clap_grain(r) for _ in range(2)], 1), 0, 0.5)
    return fade(np.tanh(1.4 * out), 0.0002, 0.1)


def clap_grain(r):
    n = size(0.05)
    return bp(noise(r, 0.05), 900, 3200, 2) * np.exp(-np.arange(n) / SR / 0.007)


def snare(r, v, base=192, tight=1.0, rim=1.0, wire=1.0, length=0.6):
    n = size(length)
    x = skin(r, n, base * r.normal(1, 0.004), 0.26 / tight, 0.32, dull=0.7, bend=0.05 + 0.05 * v, bend_time=0.02, slope=0.55)
    x = x / np.max(np.abs(x)) + 0.35 * bodies(r, n, [base * 1.74, base * 2.6], [0.17, 0.10], [1, 0.6])
    head = lp(x, 900, 1)
    x = x * 0.75
    crack = bodies(r, n, [880, 1240, 1710, 2380, 3150, 4350, 5800, 7600], [0.07, 0.06, 0.055, 0.045, 0.04, 0.03, 0.022, 0.016], [0.7, 0.9, 1, 0.9, 0.8, 0.6, 0.4, 0.3])
    add(x, crack, 0, 0.20 * rim * (0.6 + 0.6 * v))
    add(x, tick(r, 0.04, 0.0003, 0.003), 0, 0.42 * (0.5 + 0.6 * v))
    rattle = kernel.wires(head, 34, 0.00002, 210 * tight, 0.4, int(r.integers(1 << 30)))
    rattle = rattle / (np.max(np.abs(rattle)) + 1e-9)
    t = np.arange(n) / SR
    # The wires throw the whole head into hiss that follows how wide it swings.
    swing = lp(np.abs(head), 60, 1)
    hiss = noise(r, length) * (0.8 * np.exp(-t / (0.045 / tight)) + 0.2 * np.exp(-t / (0.095 / tight))) * (0.35 + 0.65 * swing / np.max(swing))
    grain = eq(convolve(rattle, noise(r, 0.004) * np.exp(-times(0.004) / 0.0008)) * 1.3 + hiss * 0.55, ('hp', 1700, 2), ('peak', 4600, 4, 0.8), ('high', 9000, -3))
    x = x + grain * 0.34 * wire * (0.55 + 0.5 * v)
    return fade(np.tanh(1.25 * eq(x, ('hp', 95, 2), ('peak', 430, -3, 1.0))), 0.0002, 0.1)


def tom(r, v, base=98, length=1.4, stick=0.0008):
    n = size(length)
    x = skin(r, n, base * r.normal(1, 0.004), 1.05 * (98 / base) ** 0.4, 0.11, dull=1.2, bend=0.09 + 0.10 * v, bend_time=0.05, slope=1.0)
    x = x / np.max(np.abs(x))
    add(x, hp(tick(r, 0.05, stick, 0.005), 500), 0, 0.55 * (0.5 + 0.6 * v))
    add(x, bodies(r, size(0.1), [1450, 2300, 3600, 5200, 7400], [0.045, 0.035, 0.028, 0.02, 0.012], [1, 0.9, 0.8, 0.6, 0.35]), 0, 0.16)
    return fade(np.tanh(1.3 * eq(x, ('peak', 400, -6, 0.7), ('hp', 45, 2))), 0.0002, 0.3)


def cymbal(r, v, seconds, low, high, count, t60, bright=0.0, slow=0.010, corner=2600, fall=0.85, clang=0.0):
    """Thin round bronze: far more tones than one can tell apart, evenly strewn; the high ones need a moment to build up."""
    n = size(seconds)
    f = np.sort(low + (high - low) * r.uniform(0, 1, count) ** 1.05)
    f[:14] = low * np.cumsum(r.uniform(0.25, 0.75, 14)) / 0.5 / 3 + low * 0.6
    die = t60 / (1 + (f / corner) ** fall) * np.exp(r.normal(0, 0.35, count))
    amp = r.rayleigh(1, count) * (f / 3000) ** (0.35 + bright) / (1 + (f / (5200 + 5500 * v)) ** 2.4)
    amp[:14] *= 1.5 + 5 * clang
    rise = 0.0006 + slow * (1.4 - v) * np.clip((f - 1800) / 8000, 0, 1.3)
    x = kernel.modes(n, f, die, amp, r.uniform(0, 6.28, count), rise)
    x = x / rms(x[:size(0.2)]) * 0.16
    add(x, hp(tick(r, 0.03, 0.00022, 0.002), 1200), 0, 0.5)
    return x


def hat(r, v, open_time=0.07):
    """Two cymbals on each other: closed they choke within a blink, open they rattle against one another."""
    x = cymbal(r, v, min(1.6, 0.18 + 2.2 * open_time), 340, 17500, 420, open_time * 3.4, 0.55, 0.0015, 4500, 0.35, 0.2)
    if open_time > 0.12:
        t = np.arange(len(x)) / SR
        touch = np.clip(1 + 0.45 * np.interp(t, np.arange(0, 3, 0.011), r.standard_normal(273)), 0.2, 2)
        x = x * touch
    return fade(eq(x, ('hp', 420, 2), ('peak', 8200, 3, 0.8), ('peak', 1000, -3, 1)), 0.0002, 0.04)


def crash(r, v):
    x = cymbal(r, v, 4.6, 260, 18000, 1500, 5.2, 0.45, 0.014)
    return fade(eq(x, ('hp', 240, 2), ('peak', 2100, -8, 0.5), ('high', 5000, 2)), 0.0003, 1.2)


def china(r, v):
    x = cymbal(r, v, 2.6, 330, 15000, 900, 2.4, -0.05, 0.004, 2200, 0.9, 0.5)
    x = np.tanh(x * 2.4) * 0.5 + 0.35 * x
    return fade(eq(x, ('hp', 300, 2), ('peak', 850, 3, 1.2), ('peak', 3800, 2, 0.8)), 0.0003, 0.6)


def ride(r, v):
    x = cymbal(r, v, 3.0, 380, 16000, 800, 3.4, 0.35, 0.003, 3400, 0.7, 0.5)
    add(x, bodies(r, size(1.5), [1230, 2210, 3480, 4100, 5650], [1.2, 0.9, 0.7, 0.5, 0.4], [0.5, 0.6, 0.9, 0.8, 0.6]), 0, 0.05 + 0.05 * v)
    return fade(eq(x, ('hp', 380, 2), ('peak', 1600, -6, 0.6), ('high', 4500, 3)), 0.0003, 0.8)


# ---------------------------------------------------------------- the army

def big_drum(r, v, base=66):
    """One player with a log of a stick on a drum as wide as he is tall."""
    n = size(2.4)
    x = skin(r, n, base, 1.35, r.uniform(0.12, 0.34), dull=0.9, bend=0.05 + 0.12 * v, bend_time=0.06, air=0.10, slope=0.85)
    x = x / np.max(np.abs(x))
    add(x, bodies(r, size(0.3), [base * 5.3, 480, 730, 1150, 1700], [0.16, 0.11, 0.08, 0.05, 0.03], [0.8, 0.7, 0.6, 0.5, 0.3]), 0, 0.16)
    add(x, lp(tick(r, 0.06, 0.0009, 0.007), 7500), 0, 0.62 * (0.4 + 0.7 * v))
    add(x, bodies(r, size(0.12), [1320, 1980, 2750, 3900], [0.045, 0.035, 0.025, 0.018], [1, 0.8, 0.6, 0.35]), 0, 0.09 * (0.4 + 0.7 * v))
    return fade(x, 0.0003, 0.6)


def big_drums(r, v, players=8, base=66):
    """The row of drummers: nobody exactly together, no two drums alike."""
    out = np.zeros((size(2.6), 2), np.float32)
    for k in range(players):
        own = np.random.default_rng(1000 + k)
        x = big_drum(r, np.clip(v * r.uniform(0.75, 1.1), 0, 1), base * own.uniform(0.90, 1.14))
        late = abs(r.normal(0, 0.0075)) + (0 if k == 0 else 0.002)
        add(out, seat(x, -0.85 + 1.7 * k / (players - 1), 5 + 4 * own.uniform()), late, r.uniform(0.7, 1.05))
    return out / players ** 0.6


def field_snare(r, v, base=222):
    return snare(r, v, base, 1.35, 0.55, 1.5, 0.45)


def field_snares(r, v, players=7):
    out = np.zeros((size(0.6), 2), np.float32)
    for k in range(players):
        own = np.random.default_rng(2000 + k)
        x = field_snare(r, np.clip(v * r.uniform(0.7, 1.1), 0, 1), 222 * own.uniform(0.9, 1.12))
        add(out, seat(x, -0.7 + 1.4 * k / (players - 1), 4 + 5 * own.uniform()), abs(r.normal(0, 0.006)), r.uniform(0.7, 1.05))
    return out / players ** 0.6


def kettle(r, v, base=73.4):
    """Kettledrum: the one drum with a pitch, its ring tones stand like 2 : 3 : 4 : 5."""
    n = size(3.6)
    pitch = np.array([1, 1.504, 1.985, 2.44, 2.89, 3.35, 3.80, 4.26, 4.71])
    thud = np.array([0.85, 1.68, 2.5, 3.3, 4.1, 4.9, 5.7])
    f = base * np.concatenate([pitch, thud])
    t60 = np.concatenate([[2.8, 2.6, 2.2, 1.8, 1.5, 1.2, 1.0, 0.85, 0.7], 0.55 / thud ** 0.6])
    amp = np.concatenate([[1, 0.8, 0.62, 0.5, 0.42, 0.34, 0.28, 0.22, 0.17], (0.6 + 0.6 * v) * np.array([0.7, 0.5, 0.42, 0.36, 0.3, 0.25, 0.2])])
    k = len(f)
    x = kernel.modes(n, f * (1 + r.normal(0, 0.002, k)), t60 * r.uniform(0.9, 1.1, k), amp * r.uniform(0.8, 1.2, k), r.uniform(0, 6, k), 0.0012,
                     1 + 0.012 * np.exp(-np.arange(n // 16 + 2) * 16 / SR / 0.12))
    x = x / np.max(np.abs(x))
    # Above the tones that make the pitch lies a crowd of others, and the felt itself.
    f = np.sort(base * 5 * (2800 / (base * 5)) ** r.uniform(0, 1, 46))
    add(x, kernel.modes(size(1.6), f, 0.9 * (400 / f) ** 0.6 * r.uniform(0.7, 1.3, 46), r.rayleigh(0.8, 46) * (base * 5 / f) ** 0.55, r.uniform(0, 6, 46), 0.0008), 0, 0.085 * (0.35 + 0.75 * v))
    add(x, lp(tick(r, 0.08, 0.0012, 0.010), 3800, 1), 0, 0.8 * (0.4 + 0.7 * v))
    return fade(x, 0.0005, 0.8)


def brush(r, v):
    """A stroke with a bundle of rods on the snare: dry, soft, more hiss than tone."""
    x = snare(r, 0.4 * v, 178, 1.5, 0.15, 1.2, 0.4) * 0.6
    n = size(0.12)
    x[:n] += hp(noise(r, 0.12), 2500) * np.hanning(2 * n)[n:] * 0.10
    return x


def clap(r, v, hands=9):
    """Several people clap at once, nearly."""
    out = np.zeros((size(0.35), 2), np.float32)
    for _ in range(hands):
        n = size(0.05)
        x = bp(noise(r, 0.05), 750 * r.uniform(0.8, 1.3), 2900 * r.uniform(0.8, 1.3), 2) * np.exp(-np.arange(n) / SR / r.uniform(0.006, 0.012))
        add(out, seat(x, r.uniform(-0.8, 0.8), 3), 0.012 + abs(r.normal(0, 0.009)), r.uniform(0.5, 1))
    return fade(out, 0.0002, 0.05)


def stomp(r, v, feet=9):
    """Boots on a wooden floor."""
    out = np.zeros((size(0.8), 2), np.float32)
    for _ in range(feet):
        base = r.uniform(62, 90)
        x = bodies(r, size(0.7), base * np.array([1, 1.7, 2.6, 3.9, 5.4]), [0.34, 0.22, 0.14, 0.09, 0.06], [1, 0.7, 0.45, 0.3, 0.2])
        add(x, lp(tick(r, 0.05, 0.0018, 0.007), 3500), 0, 0.8)
        add(out, seat(x, r.uniform(-0.8, 0.8), 4), 0.01 + abs(r.normal(0, 0.009)), r.uniform(0.6, 1))
    return fade(out, 0.0004, 0.15)


def shaker(r, v):
    """Grains in a box: they need a moment to get going."""
    n = size(0.14)
    t = np.arange(n) / SR
    grains = np.zeros(n, np.float32)
    at = (r.beta(2.2, 3.0, 160) * 0.10 * SR).astype(int)
    grains[at] = r.choice([-1, 1], 160) * r.lognormal(0, 0.5, 160)
    x = convolve(grains, noise(r, 0.004) * np.exp(-times(0.004) / 0.0007))
    return fade(eq(x, ('hp', 3200, 2), ('peak', 6500, 4, 0.9), ('lp', 12000, 1)) * np.exp(-t / 0.09), 0.001, 0.02)


# ---------------------------------------------------------------- iron

def clock_tick(r, v, tock=False):
    """Escapement of a big clock: two small teeth, brass and case."""
    out = np.zeros(size(0.22), np.float32)
    base = 1750 if tock else 2350
    for k, at in enumerate((0.0, 0.0085 + r.normal(0, 0.0004))):
        x = bodies(r, size(0.2), base * np.array([1, 1.57, 2.31, 3.2, 4.3]), [0.05, 0.035, 0.03, 0.02, 0.014], [1, 0.7, 0.6, 0.4, 0.25])
        x = x + 1.6 * bodies(r, size(0.2), [310, 520, 830], [0.035, 0.03, 0.02], [0.7, 1, 0.6])
        add(x, hp(tick(r, 0.02, 0.00013, 0.0008), 1500), 0, 1.6)
        add(out, x, at, 0.45 if k == 0 else 1.0)
    return fade(out, 0.0001, 0.03)


def ratchet(r, v, teeth=5):
    """A pawl that runs over a wheel."""
    out = np.zeros(size(0.3), np.float32)
    for k in range(teeth):
        x = bodies(r, size(0.06), np.array([900, 1480, 2260, 3350, 5100]) * (1 + 0.02 * k), [0.03, 0.025, 0.018, 0.012, 0.008], [1, 0.9, 0.8, 0.6, 0.4])
        add(x, hp(tick(r, 0.01, 0.00015, 0.0007), 900), 0, 1.4)
        add(out, x, k * 0.021 * (1 + 0.04 * r.standard_normal()), 0.55 + 0.45 * k / teeth)
    return fade(out, 0.0001, 0.05)


def tower_bell(r, v, base=146.8):
    """Church bell: base is the tone one hears. The deep hum lasts longest, the minor third gives the colour."""
    q = np.array([0.5, 1.0, 1.183, 1.506, 2.0, 2.514, 2.662, 3.011, 4.166, 5.433, 6.796, 8.215, 9.7])
    t60 = np.array([16, 9, 8, 5.5, 5.2, 3, 2.7, 2.2, 1.4, 0.9, 0.6, 0.45, 0.3])
    amp = np.array([0.55, 0.6, 0.75, 0.35, 1.0, 0.4, 0.35, 0.5, 0.35, 0.25, 0.16, 0.10, 0.07]) * (0.55 + 0.45 * v * q / 3).clip(0.4, 1.3)
    f = np.concatenate([base * q, base * q * 1.0022])  # never cast quite round: every tone is a pair that beats
    x = kernel.modes(size(8), f, np.concatenate([t60, t60 * 0.93]), np.concatenate([amp, amp * 0.6]) * r.uniform(0.85, 1.15, 26), r.uniform(0, 6.28, 26), 0.0012)
    x = x / np.max(np.abs(x))
    add(x, bodies(r, size(0.2), base * np.array([7.3, 11.1, 14.6, 19.2]), [0.12, 0.08, 0.05, 0.03], [1, 0.8, 0.6, 0.4]), 0, 0.10 * (0.5 + 0.6 * v))
    return fade(x, 0.0003, 2.5)


def tube_bell(r, v, base=293.7):
    """Orchestral bell: a hanging tube whose heard tone is not among its partials."""
    q = np.array([0.22, 0.612, 1.0, 1.494, 2.086, 2.778, 3.556, 4.44, 5.42])
    x = kernel.modes(size(5), base * 2 * q * r.normal(1, 0.0006, 9), np.array([3, 4.6, 4.2, 3.4, 2.6, 1.8, 1.2, 0.8, 0.5]), np.array([0.12, 0.45, 1, 0.8, 0.55, 0.35, 0.2, 0.12, 0.08]) * r.uniform(0.85, 1.15, 9), r.uniform(0, 6, 9), 0.0008)
    add(x, lp(tick(r, 0.03, 0.0005, 0.002), 6000), 0, 0.5)
    return fade(norm(x), 0.0002, 1.5)


def glock(r, v, base=1174.7):
    """Small steel bars, struck with a soft hammer."""
    q = np.array([1, 2.756, 5.404, 8.93, 1.004])
    x = kernel.modes(size(2.4), base * q, np.array([2.2, 1.0, 0.45, 0.2, 2.0]), np.array([1, 0.28, 0.12, 0.05, 0.5]) * r.uniform(0.85, 1.15, 5), r.uniform(0, 6, 5), 0.0006)
    add(x, hp(tick(r, 0.02, 0.0004, 0.0012), 1500), 0, 0.22)
    return fade(norm(x), 0.0002, 0.8)


def anvil(r, v, base=1180):
    q = np.array([1, 1.49, 2.07, 2.71, 3.33, 4.18, 4.9, 5.8, 6.9, 8.2])
    f = base * q * (1 + np.random.default_rng(5).normal(0, 0.03, 10)) * r.normal(1, 0.002)
    x = kernel.modes(size(2.2), f, 1.9 / (1 + (f / 4200) ** 1.2) * r.uniform(0.85, 1.15, 10), r.uniform(0.5, 1, 10) / q ** 0.45, r.uniform(0, 6, 10), 0.0001)
    out = np.zeros(size(2.4), np.float32)
    add(out, x, 0)
    add(out, x, 0.066 + r.uniform(-0.008, 0.01), 0.16)
    add(out, hp(tick(r, 0.03, 0.00012, 0.0012), 2000), 0, 1.6)
    return fade(out, 0.0001, 0.6)


def pipe_hit(r, v, base=310):
    q = np.array([1, 2.756, 5.404, 8.933, 1.86, 3.4, 4.6, 6.3, 7.4])
    f = base * q * r.normal(1, 0.006, 9)
    x = kernel.modes(size(1.8), f, 1.3 / (1 + (f / 1500) ** 0.9) * r.uniform(0.8, 1.2, 9), r.uniform(0.4, 1, 9) / q ** 0.3, r.uniform(0, 6, 9), 0.0002)
    add(x, hp(tick(r, 0.03, 0.0003, 0.002), 800), 0, 1.2)
    return fade(x, 0.0001, 0.5)


def sheet(r, v, seconds=2.6, low=70):
    """A sheet of steel as large as a door, hit with a hammer: rumble, clang and a cloud of hiss above."""
    count = 900
    f = low + 9000 * r.uniform(0, 1, count) ** 1.5
    die = 2.3 / (1 + (f / 900) ** 0.75) * np.exp(r.normal(0, 0.3, count))
    x = kernel.modes(size(seconds), f, die, r.rayleigh(1, count) / (1 + f / 700) ** 0.75, r.uniform(0, 6.28, count), 0.0005 + 0.012 * np.clip(f / 5000, 0, 1.5))
    x = x / np.max(np.abs(x))
    add(x, hp(tick(r, 0.04, 0.0004, 0.003), 400), 0, 0.7)
    return fade(np.tanh(1.8 * x), 0.0002, 0.7)


def chain(r, v, seconds=0.5):
    """A heavy chain dropped on a plate: dozens of links, one after the other."""
    out = np.zeros(size(seconds + 0.5), np.float32)
    links = int(26 + 16 * v)
    for at in np.sort(r.beta(1.2, 2.6, links)) * seconds:
        f = r.uniform(1500, 5200) * np.array([1, 1.47, 2.09, 2.9, 3.7])
        x = kernel.modes(size(0.25), f, r.uniform(0.05, 0.16) * np.array([1, 0.8, 0.6, 0.45, 0.3]), r.uniform(0.3, 1, 5), r.uniform(0, 6, 5))
        add(out, x + fit_tick(r, len(x)), at, np.exp(r.normal(-0.6, 0.6)))
    return fade(norm(out), 0.0002, 0.2)


def fit_tick(r, n):
    out = np.zeros(n, np.float32)
    add(out, hp(tick(r, 0.012, 0.00015, 0.001), 1500), 0, 1.2)
    return out


def clank(r, v):
    """Brake drum, sheet and pipe in one blow: the machine hall."""
    q = np.array([1, 1.38, 1.83, 2.41, 2.87, 3.62, 4.35, 5.6, 7.1])
    f = 560 * q * r.normal(1, 0.004, 9)
    x = kernel.modes(size(1.2), f, 0.62 / (1 + (f / 2600) ** 1.1), r.uniform(0.5, 1, 9) / q ** 0.3, r.uniform(0, 6, 9), 0.0001) * 0.28
    add(x, sheet(r, v, 1.0, 110), 0, 0.45)
    add(x, hp(tick(r, 0.03, 0.0002, 0.002), 1000), 0, 0.9)
    return fade(np.tanh(1.5 * x), 0.0001, 0.3)


# ---------------------------------------------------------------- takes and playing

LAYERS = (0.35, 0.65, 1.0)


def takes(maker, count=6, layers=LAYERS, **settings):
    """All takes of an instrument: [layer][take]. Kept on disk under a name that changes with the code."""
    code = ''.join(inspect.getsource(f) for f in (maker, skin, tick, bodies, cymbal, snare, big_drum)) + repr((count, layers, settings)) + str(kernel.SOURCE.stat().st_size)
    path = CACHE / f'{maker.__name__}-{hashlib.md5(code.encode()).hexdigest()[:10]}.npz'
    if not path.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        made = {f'{i}_{k}': maker(rng(maker.__name__, repr(settings), i, k), v, **settings).astype(np.float32) for i, v in enumerate(layers) for k in range(count)}
        np.savez(path, **made)
    with np.load(path) as store:
        return [[store[f'{i}_{k}'] for k in range(count)] for i in range(len(layers))]


def tuned(target, maker, notes, key, layers=(0.5, 1.0), loose=0.004, gain=1.0, where=0.0, wide=0.25):
    """Bells and bars: notes are (second, midi, strength); each pitch is made once per layer and take."""
    r = rng('tuned', key)
    made = {}
    for i, (at, note, strength) in enumerate(notes):
        k = (note, i % 2, strength > 0.7)
        if k not in made:
            made[k] = maker(rng(maker.__name__, k), layers[strength > 0.7], base=440 * 2 ** ((note - 69) / 12))
        add(target, pan(made[k], float(np.clip(where + wide * np.sin(note * 1.7), -1, 1))), at + loose * r.standard_normal(), gain * strength * r.uniform(0.9, 1.1))
    return target


def play(target, bank, hits, key, loose=0.003, late=0.0, gain=1.0, power=1.4, where=None):
    """hits: (second, strength 0 to 1). Strength decides loudness and which layer sounds."""
    r = rng('play', key)
    used = [-1, -1]
    for at, strength in hits:
        strength = float(np.clip(strength * r.normal(1, 0.04), 0.03, 1.1))
        layer = int(np.clip(round(strength * len(bank) - 0.62 + r.normal(0, 0.12)), 0, len(bank) - 1))
        free = [k for k in range(len(bank[layer])) if k not in used[-min(2, len(bank[layer]) - 1):]]
        k = int(r.choice(free))
        used.append(k)
        x = bank[layer][k]
        if target.ndim == 2 and x.ndim == 1:
            x = pan(x, 0.0 if where is None else where)
        add(target, x, at + late + loose * float(np.clip(r.standard_normal(), -2.2, 2.2)), gain * strength ** power)
    return target


def grid(pattern, clock, bar, steps=16, strong=1.0, soft=0.55, ghost=0.28):
    """'x..o..x.' -> hits. X accent, x normal, o soft, g ghost; everything else is a rest. Longer patterns run over several bars."""
    level = {'X': strong, 'x': strong * 0.85, 'o': strong * soft, 'g': strong * ghost}
    cells = pattern.replace(' ', '').replace('|', '')
    return [(float(clock(bar, i, steps)), level[c]) for i, c in enumerate(cells) if c in level]


def roll(start, end, low, high, r, rate=23.0, shape=1.5):
    """Many quick strokes that swell from `low` to `high` between two times in seconds."""
    at, out = start, []
    while at < end - 0.012:
        part = (at - start) / (end - start)
        out.append((at, (low + (high - low) * part ** shape) * r.uniform(0.8, 1.15) * (1.0 if len(out) % 2 else 0.88)))
        at += r.normal(1, 0.07) / rate
    return out
