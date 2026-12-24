"""Hail, freezing rain and ice.

Hail: every stone is calculated for itself, as the drops in `weather` are. Its size gives the speed at which it falls and how long it
touches, what it strikes gives the tone, and on hard ground it jumps and strikes again. Ice breaks as glass does, only duller: its
tones die within some hundredths of a second, for it is full of cracks and bubbles.
"""
import numpy as np
from scipy import fft as sfft

import steps as st
import things as th
import weather as w
from dsp import *
from registry import sound

STONES = np.linspace(3.5, 17, 24)      # sizes in millimetres, as many as `weather` has for drops


def fall_speed(d):
    """Metres per second of a hailstone of d millimetres."""
    return np.sqrt(16.35 * d)


def stones_per_area(count, slope=0.45):
    """Of `count` stones per square metre and second most are small."""
    share = np.exp(-slope * STONES)
    return count * share / share.sum()


# What a stone meets: time of contact in seconds, softness of the blow, centre of the crumbs, leaves or splashes in Hz and how long they
# last, tones of what is struck and how long those last, shares of energy of the three, and how much of the speed is left for a jump.
MET = {
    'road': dict(touch=6e-5, smear=(1.5e-5, 6e-5), burst=(2600, 8200), lasts=(0.0005, 0.0025), body=(650, 2600), rings=(0.0008, 0.003), share=(0.42, 0.34, 0.24), jump=0.42),
    'roof': dict(touch=9e-5, smear=(2e-5, 8e-5), burst=(2200, 7000), lasts=(0.0006, 0.003), body=(180, 5200), rings=(0.006, 0.040), share=(0.20, 0.10, 0.70), jump=0.36),
    'soil': dict(touch=2.4e-4, smear=(1.5e-4, 5e-4), burst=(900, 3200), lasts=(0.0010, 0.004), body=(110, 420), rings=(0.004, 0.012), share=(0.50, 0.22, 0.28), jump=0.12),
    'grass': dict(touch=2.0e-4, smear=(1.2e-4, 6e-4), burst=(1300, 5200), lasts=(0.0020, 0.009), body=(120, 520), rings=(0.003, 0.010), share=(0.34, 0.40, 0.26), jump=0.0),
    'leaf': dict(touch=1.4e-4, smear=(6e-5, 2.4e-4), burst=(1500, 6000), lasts=(0.0010, 0.005), body=(210, 1500), rings=(0.002, 0.009), share=(0.34, 0.26, 0.40), jump=0.0),
    'water': dict(touch=1.6e-4, smear=(5e-5, 2e-4), burst=(1100, 4800), lasts=(0.0015, 0.008), body=(0, 0), rings=(0, 0), share=(0.24, 0.40, 0.0), jump=0.0),
}


def stone_hits(r, kind, size_mm, metres, length):
    """One stone per row, each different, all with the same energy. size_mm and metres: arrays."""
    m, p = len(size_mm), MET[kind]
    t = np.arange(length)[None] / SR
    f = sfft.rfftfreq(length, 1 / SR)
    heavy = size_mm / 8
    start = r.uniform(2e-5, 6e-5, m) + 1.5e-4
    blow = w.unit(sfft.irfft(w.impact(f, p['touch'] * heavy * r.uniform(0.6, 1.6, m), w.log_between(r, *p['smear'], m) * heavy ** 0.6, start), length, axis=1))
    late = np.maximum(0, t - start[:, None])
    decay = w.log_between(r, *p['lasts'], (m, 1)) * heavy[:, None] ** 0.4
    burst = r.standard_normal((m, length)) * (1 - np.exp(-late / 1.5e-4)) * np.exp(-late / decay)
    centre = w.log_between(r, *p['burst'], (m, 1)) * heavy[:, None] ** -0.3
    burst = w.unit(sfft.irfft(sfft.rfft(burst, axis=1) * np.exp(-(np.log2(np.maximum(f, 20) / centre) / r.uniform(0.8, 1.4, (m, 1))) ** 2), length, axis=1))
    a, b, c = p['share']
    x = np.sqrt(a * r.uniform(0.5, 1.5, (m, 1))) * blow + np.sqrt(b * r.uniform(0.4, 1.6, (m, 1))) * burst
    if c:
        # The whole sheet of a roof answers, the ground only where it is struck.
        sheet = kind == 'roof'
        ring = np.zeros((m, length))
        for _ in range(22 if sheet else 3):
            tone = w.log_between(r, *p['body'], (m, 1))
            lasts = w.log_between(r, *p['rings'], (m, 1))
            weight = r.uniform(0.2, 1, (m, 1))
            if sheet:
                lasts, weight = lasts / (1 + (tone / 1100) ** 0.9), weight / np.sqrt((420 / tone) ** 2.4 + (tone / 1500) ** 1.2)
            ring += weight * np.sin(2 * np.pi * tone * late + r.uniform(0, 6.28 if sheet else 0.4, (m, 1))) * np.exp(-late / lasts)
        x += np.sqrt(c * r.uniform(0.4, 1.6, (m, 1))) * w.unit(ring * np.minimum(1, late / 1e-4))
    if kind == 'water':
        x += 0.85 * w.rings(r, np.minimum(6.5, 0.62 * size_mm), length)
    x = sfft.irfft(sfft.rfft(x, axis=1) / np.sqrt(1 + (f[None] * (1 + (metres[:, None] / 7) ** 1.2) / 19000) ** 2), length, axis=1)
    return w.unit(x) * np.minimum(1, (length - np.arange(length)) / (0.2 * length))


def hail(r, n, per_area, ground, count=60000, single=1200, waves=0.35, slowest=0.10, crowd=1.0, sectors=8, wide=360, landmark=3.0):
    """One round of hail. ground: {what: (share of the area, loudness in dB, height of the ears above it, how far it carries)}.
    count: stones that are calculated one by one. waves: how much it comes in curtains. wide: degrees around the front it falls in."""
    seconds, steps = n / SR, n // w.HOP
    out, bed = np.zeros((n, 2)), np.zeros((n, 2))
    f = sfft.rfftfreq(1024, 1 / SR)
    strength = (STONES / 8) ** 2.4
    common = np.array([w.swell(r, steps, slowest) for _ in range(sectors)]) + w.swell(r, steps, slowest)
    total = sum(share * db(gain) ** 2 for share, gain, _, _ in ground.values())
    for kind, (share, gain, height, carries) in ground.items():
        curtain = np.exp(waves * (0.62 * common + 0.48 * w.swell(r, steps, 2 * slowest)))
        flow = np.cumsum(curtain, axis=1) / curtain.sum(1, keepdims=True)
        part = max(0.12, share * db(gain) ** 2 / total)
        which, metres, force, rest = w.draw_rain(r, per_area * share, strength * db(gain), int(count * part), height, carries, seconds)
        force = w.even_out(force * np.exp(r.normal(0, 0.35, len(which))), seconds, landmark * part)
        sector = r.integers(0, sectors, len(which))
        at = np.empty(len(which))
        for s in range(sectors):
            mine = sector == s
            at[mine] = np.interp(r.uniform(size=mine.sum()), flow[s], np.arange(1, steps + 1)) * w.HOP
        angle = ((sector + r.uniform(size=len(which))) / sectors - 0.5) * wide
        # It jumps, more than once on hard ground, and each time a good deal is lost.
        jumpers, speed = np.arange(len(which)), fall_speed(STONES[which])
        for _ in range(3):
            left = MET[kind]['jump'] * r.uniform(0.35, 1.25, len(jumpers))
            speed = speed[jumpers] * left if len(speed) != len(jumpers) else speed * left
            keep = speed > 0.9
            jumpers, speed = jumpers[keep], speed[keep]
            if len(jumpers) == 0:
                break
            which, metres = np.append(which, which[jumpers]), np.append(metres, metres[jumpers])
            force = np.append(force, force[jumpers] * (left[keep] * r.uniform(0.6, 1.3, len(jumpers))) ** 1.4)
            at, angle = np.append(at, at[jumpers] + 2 * speed / 9.81 * SR), np.append(angle, angle[jumpers] + r.uniform(-6, 6, len(jumpers)))
            jumpers = np.arange(len(which) - len(jumpers), len(which))
        order = np.argsort(-force)
        near, others = order[:int(single * part)], order[int(single * part):]
        long_ = 3072 if kind == 'roof' else 2048
        w.strew(out, stone_hits(r, kind, STONES[which[near]], metres[near], long_), np.arange(len(near)), at[near], force[near], angle[near])
        for closer, farther, length in ((0, 4, 1536 if kind == 'roof' else 768), (4, 9, 1024 if kind == 'roof' else 512), (9, 1e9, 640 if kind == 'roof' else 320)):
            mine = others[(metres[others] >= closer) & (metres[others] < farther)]
            if len(mine) == 0:
                continue
            model = mine[r.integers(0, len(mine), 600)]
            model = model[np.argsort(which[model])]
            bank = stone_hits(r, kind, STONES[which[model]], metres[model], length)
            rank = np.searchsorted(which[model], which[mine]) + r.integers(0, 50, len(mine))
            w.strew(out, bank, np.minimum(rank, 599), at[mine], force[mine], angle[mine])
        colour = np.sqrt(np.mean(np.abs(sfft.rfft(bank, 1024, axis=1)) ** 2, axis=0)) / np.sqrt(1 + (f / 5200) ** 2)
        for s in range(sectors):
            many = w.shimmer(r, steps, f, 1.8, 2.0) * np.sqrt(curtain[s] / curtain[s].mean())[:, None] * colour
            w.put(bed, w.moving_noise(r, n, many) * np.sqrt(rest / sectors / SR / np.mean(colour ** 2)), ((s + 0.5) / sectors - 0.5) * wide)
    return out + crowd * bed


def rounded(x, over=17.0):
    """Peaks that stand more than `over` dB above the whole come closer to it, for a needle of a click is no landmark in nature."""
    return th.give_way(x, np.std(x) * db(over), 0.0015, circle=True)


# ---------------------------------------------------------------- hail as a bed

@sound('hailThin', lufs=-26, loop=True)
def hail_thin(r, v):
    """The first stones, or the last: each can be heard, on grass, on a path, in the leaves, now and then one jumps on a slab."""
    n = w.lap(225)
    x = hail(r, n, stones_per_area(1.3, 0.50), {'grass': (0.52, 0, 1.6, 9), 'soil': (0.18, 0, 1.6, 10), 'road': (0.17, 2, 1.6, 18), 'leaf': (0.13, 1, 1.2, 12)}, 26000, 1500, 0.40, 0.09, 1.0, landmark=6.0)
    return w.settle(rounded(w.outdoors(r, x, 0.32, 0.45, 2600)), (300, 1), (900, 0), (2500, -1.5), (6000, -3), (16000, -6))


@sound('hailDense', lufs=-18, loop=True)
def hail_dense(r, v):
    """It hails that no word can be understood: a roar of thousands of blows on meadow, leaves and roads, single heavy ones out of it."""
    n = w.lap(216)
    x = hail(r, n, stones_per_area(24, 0.34), {'grass': (0.50, 0, 1.6, 9), 'soil': (0.18, 0, 1.6, 10), 'road': (0.17, 1, 1.6, 18), 'leaf': (0.15, 1, 1.2, 12)}, 80000, 2200, 0.34, 0.09, 1.0, landmark=4.0)
    low = np.zeros((n, 2))
    for angle in range(20, 380, 60):
        w.put(low, w.level(w.roar_of(r, n, np.exp(0.12 * w.swell(r, n // w.HOP, 0.1)), 1, 300, 1.1, 2, 70, 2)), angle)
    x = w.level(x) + 0.20 * w.level(low)
    return w.settle(rounded(w.outdoors(r, x, 0.30, 0.5, 2600)), (300, 0.5), (900, 0), (2500, -1.5), (6000, -3.5), (16000, -7))


@sound('hailRoad', lufs=-21, loop=True)
def hail_road(r, v):
    """Hail on hard ground: roads, yards, concrete. A hard rattle; the stones jump and run about, so each is heard more than once."""
    n = w.lap(200)
    x = hail(r, n, stones_per_area(6.5, 0.40), {'road': (1.0, 0, 1.6, 16)}, 60000, 2600, 0.36, 0.10, 0.9, landmark=4.0)
    return w.settle(rounded(w.outdoors(r, x, 0.42, 0.42, 3000)), (300, 1), (900, 0), (2500, -1), (6000, -3), (16000, -6))


@sound('hailRoof', lufs=-20, loop=True)
def hail_roof(r, v):
    """Under a roof of sheet metal or beside it: it drums and clatters, the stones jump on it and slide to the gutter."""
    n = w.lap(192)
    x = hail(r, n, stones_per_area(7, 0.38), {'roof': (1.0, 0, 1.9, 5)}, 42000, 2400, 0.36, 0.11, 0.8, wide=210, landmark=4.0)
    slide = np.zeros((n, 2))
    grit = w.bits(r, 400, 384, (900, 4200), (0.0006, 0.003), 0.7, 0.4)
    for angle, rate in ((-60, 34), (-10, 22), (45, 30)):
        w.contacts(r, slide, np.exp(0.6 * w.swell(r, n // w.HOP, 0.25, 1.6, 6)), 1, angle, 14, rate, grit, 2.0, 0.8)
    drum = w.tint(x, (60, -20), (110, 0), (330, 0), (700, -20))
    return w.settle(rounded(w.outdoors(r, w.level(x) + 0.45 * w.level(drum) + 0.10 * w.level(slide), 0.38, 0.34, 2600)), (250, 0), (700, 0), (2500, -0.5), (6000, -3), (16000, -7))


@sound('hailWater', lufs=-24, loop=True)
def hail_water(r, v):
    """Hail on a lake: each stone tears a hole, water closes above it with a gulp, and drops patter back."""
    n = w.lap(208)
    x = hail(r, n, stones_per_area(6, 0.40), {'water': (1.0, 0, 1.3, 14)}, 52000, 2200, 0.36, 0.10, 0.9, landmark=4.0)
    back = w.rain(r, n, 1.4, {'puddle': (1.0, 0, 1.2, 3)}, 16000, single=500)
    return w.settle(rounded(w.outdoors(r, w.level(x) + 0.28 * w.level(back), 0.22, 0.3, 2600)), (250, 2), (700, 1), (2500, -0.5), (6000, -3), (16000, -6))


# ---------------------------------------------------------------- single stones close by

def volley(r, seconds, count, span, corners=6):
    """Some stones that strike the same thing within `span` seconds, and their jumps: (time, speed, corner)."""
    out = []
    for at in np.sort(r.uniform(0, span, count)) if count > 1 else [0.0]:
        speed = r.uniform(0.5, 1) ** 0.8
        corner = int(r.integers(corners))
        when = at
        while speed > 0.05 and when < seconds - 0.05:
            out.append((when + 0.0012, speed, corner))
            speed *= r.uniform(0.12, 0.42)
            when += 2.2 * speed + r.uniform(0.01, 0.03)
            corner = int(r.integers(corners))
    return sorted(out)


def crumbs(r, seconds, contacts, share=1.0, low=2200, high=9000):
    """The ice bursts where it strikes: a puff of splinters."""
    out = silence(seconds)
    kernels = th.clicks(r, 24, low, high, (0.8, 3.5), 0.003, 0.4)
    for at, speed, _ in contacts:
        for _ in range(int(r.poisson(14 * speed ** 1.5 * share))):
            add(out, kernels[r.integers(24)], at + r.exponential(0.004), speed * th.spread(r, 0.7) * 0.4)
    return out


def struck_by_ice(r, seconds, body, contacts, touch, tick=0.35, skin=(1500, 8000), low=0.0, dull=1.0):
    """What a body answers to stones: its tones, the tick of the ice itself, crumbs."""
    forces = th.press(r, seconds, contacts, touch, rough=0.5, power=1.1)
    total = forces.sum(0)
    x = th.loud(body.answer(forces, dull=dull)) + tick * th.loud(th.crust(r, total, *skin, 0.004)) + 0.7 * tick * th.loud(crumbs(r, seconds, contacts))
    return x + low * th.loud(th.band2(total, 150, 0.9) + th.band2(total, 330, 1.0)) if low else x


@sound('hailOnArmour', variants=8, lufs=-22)
def hail_on_armour(r, v):
    """Stones on a tank: thick plates answer short and hard, a mudguard or a box of thin sheet rings longer and lower."""
    s = 1.5
    hull = th.plate(r, r.uniform(1.0, 1.6), r.uniform(0.6, 0.9), r.uniform(0.024, 0.042), 0.011, 0.20, 0.06, top=6200, most=150, fall=6)
    fender = th.plate(r, r.uniform(0.7, 1.2), r.uniform(0.35, 0.55), r.uniform(0.0025, 0.004), 0.014, 0.30, 0.06, top=5600, most=220, fall=5, power=0.9)
    contacts = volley(r, s, (1, 3, 2, 4, 1, 3, 5, 2)[v], (0, 0.5, 0.35, 0.6, 0, 0.45, 0.7, 0.3)[v])
    on_hull = [c for c in contacts if c[2] < 4]
    on_fender = [c for c in contacts if c[2] >= 4 or v in (2, 4)]
    x = np.zeros(size(s))
    if on_hull:
        x += struck_by_ice(r, s, hull, on_hull, 0.00010, 0.30, low=0.12)
    if on_fender:
        x += (0.8 if on_hull else 1.0) * struck_by_ice(r, s, fender, on_fender, 0.00012, 0.24, low=0.2)
    x += 0.10 * th.loud(th.loose_parts(r, s, contacts, 2, 1200, 5000, 0.05, (1, 4), 0.02))
    return th.done(th.air(r, th.soft(x, 8), -17, 0.26, 4000, top=9500))


@sound('hailOnSheet', variants=6, lufs=-21)
def hail_on_sheet(r, v):
    """A stone on a tin roof: it bangs, jumps, rattles down the slope."""
    s = 1.6
    sheet = th.plate(r, r.uniform(1.6, 2.4), r.uniform(0.7, 0.9), r.uniform(0.0006, 0.0009), 0.016, 0.20, 0.05, 5200, 5200 * 24, top=5600, most=240, fall=5, power=0.9)
    contacts = volley(r, s, (1, 2, 1, 3, 1, 2)[v], (0, 0.3, 0, 0.5, 0, 0.4)[v])
    x = struck_by_ice(r, s, sheet, contacts, 0.00016, 0.26, (1200, 7000), 0.42)
    if v in (0, 3, 4):
        # One runs down over the ribs of the sheet.
        roll = silence(s)
        at, gap = contacts[-1][0] + 0.05, r.uniform(0.030, 0.045)
        forces = np.zeros((6, size(s)))
        while at < s - 0.35:
            th.strike(forces[r.integers(6)], r, at, th.spread(r, 0.4) * np.exp(-(at - contacts[-1][0]) / 0.4), 0.0002, 0.6)
            at += gap * th.spread(r, 0.15)
            gap *= 0.985
        x += 0.16 * th.loud(sheet.answer(forces) + roll)
    return th.done(th.air(r, th.soft(x, 9), -15, 0.28, 3800, top=9000))


@sound('hailOnGlass', variants=6, lufs=-25)
def hail_on_glass(r, v):
    """A stone on a window: the pane holds, sings for a moment in its frame."""
    s = 0.9
    pane = th.plate(r, r.uniform(0.7, 1.2), r.uniform(0.45, 0.7), r.uniform(0.004, 0.006), 0.016, 0.12, 0.05, 5400, top=6500, most=170, fall=5)
    contacts = volley(r, s, (1, 2, 1, 1, 3, 2)[v], (0, 0.2, 0, 0, 0.35, 0.25)[v])
    x = struck_by_ice(r, s, pane, contacts, 0.00012, 0.30, (1600, 7500), 0.30)
    x += 0.05 * th.loud(th.loose_parts(r, s, contacts, 1, 900, 3200, 0.04, (1, 4), 0.015))
    return th.done(th.air(r, th.soft(x, 9), -15, 0.24, 4000, top=9500))


@sound('hailOnStone', variants=6, lufs=-25)
def hail_on_stone(r, v):
    """A stone on a slab or on the road: a dry crack, three or four jumps, and it rolls away."""
    s = 1.4
    contacts = volley(r, s, (1, 1, 2, 1, 3, 2)[v], (0, 0, 0.25, 0, 0.4, 0.2)[v])
    forces = th.press(r, s, contacts, 0.00009, rough=0.5, power=1.15)
    total = forces.sum(0)
    ice = [th.knock(r, total, a) for a in (0.007, 0.010, 0.014)]
    slab = th.plate(r, 0.5, 0.5, 0.08, 0.05, 0.03, 0.06, 3600, top=5000, most=60, fall=7)
    x = sum(th.loud(y) for y in ice) * 0.30 + 0.80 * th.loud(th.crust(r, total, 700, 5600, 0.016)) + 0.50 * th.loud(slab.answer(forces)) + 0.45 * th.loud(crumbs(r, s, contacts, 1.6)) + 0.30 * th.loud(th.ground(r, total, 'hard', 1.4))
    return th.done(th.air(r, th.soft(x, 11), -11, 0.24, 3800, top=9500))


@sound('hailOnGrass', variants=5, lufs=-29)
def hail_on_grass(r, v):
    """Into the grass and stopped: pat, pat."""
    s = 1.0
    contacts = [c for c in volley(r, s, (1, 2, 3, 2, 4)[v], (0, 0.3, 0.5, 0.4, 0.6)[v]) if c[1] > 0.45]
    total = th.press(r, s, contacts, 0.0009, rough=0.8).sum(0)
    rustle = silence(s)
    kernels = th.clicks(r, 24, 900, 5200, (0.8, 2.4), 0.006, 0.7)
    for at, speed, _ in contacts:
        for _ in range(int(r.integers(10, 24))):
            add(rustle, kernels[r.integers(24)], at + r.gamma(1.4, 0.010), speed * th.spread(r, 0.7))
    x = th.loud(th.ground(r, total, 'soil', 1.5)) + 0.7 * th.loud(th.crust(r, total, 300, 2600, 0.010)) + 0.6 * th.loud(rustle)
    return th.done(th.air(r, th.soft(x, 5), -22, 0.2, 3200, top=8500))


@sound('hailOnWater', variants=6, lufs=-25)
def hail_on_water(r, v):
    """Into standing water: it tears a hole, the water claps together above it, one round bubble and drops that fall back."""
    s = 1.0
    out = silence(s)
    for at, speed, _ in [c for c in volley(r, s, (1, 2, 1, 3, 2, 1)[v], (0, 0.25, 0, 0.45, 0.35, 0)[v]) if c[1] > 0.45]:
        t = times(0.05)
        slap = th.unit(lp(hp(r.standard_normal(len(t)), 900, 1), 6500, 1) * np.minimum(1, t / 0.0004) * np.exp(-t / r.uniform(0.0025, 0.006)))
        add(out, slap, at, 0.55 * speed)
        shut = at + r.uniform(0.010, 0.024) * speed ** 0.5
        add(out, th.unit(th.gulp(r, r.uniform(2.2, 6.8) * speed ** 0.6)), shut, 0.8 * speed)
        for _ in range(int(r.integers(2, 7))):
            add(out, th.unit(th.gulp(r, r.uniform(0.5, 1.3))), shut + r.exponential(0.018), 0.18 * th.spread(r, 0.6) * speed)
        crown = times(0.35)
        add(out, th.unit(th.swarm(r, 0.35, 260 * np.exp(-((crown - 0.09) / 0.07) ** 2), th.patter(r, 14), 0.8)), at, 0.24 * speed)
    return th.done(th.air(r, th.soft(out, 5), -23, 0.2, 4000, top=9500))


# ---------------------------------------------------------------- freezing rain

@sound('iceRain', lufs=-28, loop=True)
def ice_rain(r, v):
    """Rain that freezes where it falls. Everything has a skin of glass: the drops tick on it, twigs in their coats click against each
    other, and somewhere the skin always cracks."""
    n = w.lap(225)
    seconds = n / SR
    rain_ = w.rain(r, n, 1.6, {'stone': (0.75, 0, 1.6, 14), 'leaf': (0.25, -2, 1.4, 12)}, 42000, waves=0.25, single=900)
    # The skin of ice: harder and brighter than stone.
    out = np.zeros((n, 2))
    count = int(150 * seconds)
    metres = np.sqrt(r.uniform(1.6 ** 2, 11 ** 2, count))
    force = w.even_out(np.exp(np.clip(r.normal(0, 0.7, count), -2, 1.3)) / metres / np.sqrt(1 + (metres / 9) ** 2), seconds, 14)
    w.strew(out, glaze(r, count, 640, metres), np.arange(count), r.uniform(0, n, count), force, r.uniform(-170, 170, count))
    # Twigs in ice.
    twigs = np.zeros((n, 2))
    for angle, far_, rate in ((-75, 3.5, 7), (35, 5, 6), (110, 7, 6)):
        breeze = np.exp(0.7 * w.swell(r, n // w.HOP, 0.18, 1.8, 3))
        w.contacts(r, twigs, breeze, 1, angle, 10, rate, clinks(r, 300, 2048), 2.0, 0.8, (0.05, 0.1)) if far_ < 4 else w.contacts(r, twigs, breeze, 1, angle, 10, rate, 0.6 * clinks(r, 300, 1536), 2.0, 0.8, (0.05, 0.1))
    # Cracks: one tears and wakes some others beside it.
    cracks = np.zeros((n, 2))
    for _ in range(int(0.75 * seconds)):
        at, angle, far_ = r.uniform(0, n), r.uniform(-150, 150), np.sqrt(r.uniform(2 ** 2, 14 ** 2))
        some = int(1 + r.geometric(0.25))
        when = at + np.cumsum(r.exponential(0.018, some)) * SR
        w.strew(cracks, glaze(r, some, 1024, np.full(some, far_), (1500, 5200)), np.arange(some), when, np.exp(np.clip(r.normal(0, 0.7, some), -2, 1.2)) / far_, angle + r.uniform(-4, 4, some))
    x = w.level(rain_) + 0.72 * w.level(out) + 0.30 * w.level(twigs) + 0.34 * w.level(cracks)
    return w.settle(rounded(w.outdoors(r, x, 0.30, 0.35, 3800)), (300, 0), (900, 0), (2500, -0.5), (6000, -2.5), (16000, -6))


def glaze(r, count, length, metres, centre=(2300, 7200)):
    """Ticks on a skin of ice: a hard blow and three or four short glassy tones, one per row."""
    t = np.arange(length)[None] / SR
    f = sfft.rfftfreq(length, 1 / SR)
    start = r.uniform(2e-5, 6e-5, count) + 1e-4
    x = 0.8 * w.unit(sfft.irfft(w.impact(f, r.uniform(3e-5, 1.4e-4, count), r.uniform(1.5e-5, 6e-5, count), start), length, axis=1))
    late = np.maximum(0, t - start[:, None])
    ring = np.zeros((count, length))
    for _ in range(4):
        tone = w.log_between(r, *centre, (count, 1)) * r.uniform(0.8, 1.7, (count, 1))
        ring += r.uniform(0.2, 1, (count, 1)) * np.sin(2 * np.pi * tone * late) * np.exp(-late / (w.log_between(r, 0.0006, 0.0042, (count, 1)) * (3500 / tone) ** 0.5))
    x = x + 0.75 * w.unit(ring)
    x = sfft.irfft(sfft.rfft(x, axis=1) / np.sqrt(1 + (f[None] * (1 + (np.asarray(metres)[:, None] / 7) ** 1.2) / 17000) ** 2), length, axis=1)
    return w.unit(x) * np.minimum(1, (length - np.arange(length)) / (0.2 * length))


def clinks(r, count, length):
    """Twigs in a coat of ice touch: a short tone or two like small porcelain, one per row."""
    t = np.arange(length)[None] / SR
    x = np.zeros((count, length))
    base = w.log_between(r, 900, 3200, (count, 1))
    for k in (1, 2.76, 5.4, 8.9):
        tone = base * k * np.exp(r.normal(0, 0.05, (count, 1)))
        x += (tone < 15000) * r.uniform(0.2, 1, (count, 1)) * k ** -0.4 * np.sin(2 * np.pi * tone * t) * np.exp(-t / (w.log_between(r, 0.003, 0.011, (count, 1)) / k ** 0.6))
    x += 0.35 * r.standard_normal((count, length)) * np.exp(-t / 0.0004)
    return w.unit(x * np.minimum(1, t / 8e-5)) * np.minimum(1, (length - np.arange(length)) / (0.2 * length))


# ---------------------------------------------------------------- ice that breaks

def floe(r, wide, long_, thick, lasts=0.045, low=0.06):
    """A plate of ice. Sound runs with 3100 metres a second in it, and it is full of cracks: it clacks, it does not ring."""
    return th.plate(r, long_, wide, thick, 0.045, low, 0.08, 3100, top=8200, most=90, fall=6, power=0.8 if lasts > 0.05 else 1.0)


def rupture(r, seconds, at, length, count):
    """Forces of a crack that runs: it jumps from flaw to flaw, and the jumps come thickest where it breaks through."""
    return th.breaking(r, seconds, at, length, count, 1.1)


def chirp(r, seconds, at, top, bottom, lasts, strength):
    """A crack in a wide sheet sends bending waves through it, and the short ones arrive first: a dark `tsiu`, spread by the many ways
    round, never a clean tone."""
    n = size(seconds)
    out = np.zeros(n)
    d = min(0.5, seconds - at - 0.01)
    k = np.maximum(times(d), 1e-4)
    for _ in range(9):
        q = th.spread(r, 0.16)
        tone = np.maximum(bottom, np.minimum(top, top * q * (0.004 / (k + 0.004)) ** 0.5))
        breath_ = 1 + 0.6 * lp(r.standard_normal(len(k)), 180, 1) / 0.09
        add(out, np.sin(2 * np.pi * np.cumsum(tone) / SR + r.uniform(0, 6.28)) * np.exp(-k / (lasts * q)) * np.minimum(1, k / 0.002) * breath_, at + r.uniform(0, 0.006), r.uniform(0.3, 1))
    return strength * out


@sound('iceStep', variants=8, lufs=-26, end=0.1, start=0.003, low=70)
def ice_step(r, v):
    """A boot on ground with a skin of ice: the skin breaks under the heel, bends and breaks under the ball, splinters grind."""
    f = st.Foot('ice', v, 8, 0.004, 1.2)
    n, t = st.clock(0.75)
    s = n / SR
    forces = np.zeros((6, n))
    hits_ = [(f.heel + 0.004, f.hard, 34), (f.heel + f.p('second', 0.018, 0.045), 0.45, 16), (f.ball + 0.008, 0.8 * f.flat, 28), (f.ball + f.p('third', 0.03, 0.08), 0.35, 14)]
    for at, g, count in hits_:
        forces += g * rupture(r, s, at, 0.012, count)
    pieces = [floe(r, *(size_ * r.uniform(0.7, 1.4, 2)), r.uniform(0.004, 0.009)) for size_ in (0.16, 0.10, 0.07)]
    x = sum(g * th.loud(p.answer(np.roll(forces, k, 0))) for k, (p, g) in enumerate(zip(pieces, (1.0, 0.6, 0.45))))
    total = forces.sum(0)
    load = f.hard * st.swell(t, f.heel + 0.02, 0.016, 0.05) + f.flat * st.swell(t, f.ball + 0.03, 0.02, 0.06)
    grind = st.cloud(r, n, 2600, load * st.lumps(r, n, 0.5), f.p('grind', 2600, 4200), 0.8, (0.8, 3.0), 1.1, 0.3, 0.5, 4)
    thump = st.blow(r, n, [(f.heel + 0.003, f.hard, 0.008), (f.ball + 0.008, 0.8 * f.flat, 0.012)], st.body(r, 80, 260, 9, 8, 3, 0.4, 0.05))
    x = th.loud(x) + 0.45 * th.loud(th.crust(r, total, 1200, 7500, 0.005)) + 0.50 * th.loud(grind) + 0.35 * th.loud(thump)
    return st.air(r, th.soft(x, 5), -26)


@sound('iceCrack', variants=6, lufs=-20)
def ice_crack(r, v):
    """The ice on a pond or a deep puddle gives way under tracks or wheels: it cracks through, plates tip and clack, water below."""
    s = 2.2
    at = (0.06, 0.16, 0.04, 0.22, 0.10, 0.05)[v]
    big = floe(r, r.uniform(0.7, 1.2), r.uniform(1.0, 1.9), r.uniform(0.022, 0.045))
    small = [floe(r, *(r.uniform(0.18, 0.5, 2)), r.uniform(0.014, 0.03)) for _ in range(3)]
    forces = rupture(r, s, at, 0.02 + 0.5 * at, 80)
    more = at
    for i in range((3, 5, 2, 4, 6, 3)[v]):
        more += r.exponential(0.11) + 0.02
        forces += rupture(r, s, more, 0.02, 30) * r.uniform(0.2, 0.75) * np.exp(-i / 4)
    total = forces.sum(0)
    x = th.loud(big.answer(forces)) + 0.65 * th.loud(sum(p.answer(np.roll(forces, k + 1, 0)) for k, p in enumerate(small)))
    x += 0.45 * th.loud(th.crust(r, total, 1000, 8000, 0.008)) + 0.42 * th.loud(th.ground(r, total, 'hard', 0.9))
    x += 0.16 * th.loud(chirp(r, s, at, r.uniform(1900, 3200), r.uniform(170, 320), r.uniform(0.05, 0.10), 1))
    # The plates rub and clap against each other, and settle.
    tips = [(more + r.gamma(1.6, 0.12), r.uniform(0.2, 0.9), int(r.integers(6))) for _ in range(9)]
    tips = [c for c in tips if c[0] < s - 0.1]
    if tips:
        x += 0.40 * th.loud(small[0].answer(th.press(r, s, tips, 0.0004, rough=0.7)) + small[1].answer(th.press(r, s, tips[::2], 0.0004, rough=0.7)))
    t = times(s)
    wash = np.clip((t - at - 0.03) / 0.08, 0, 1) * np.exp(-np.maximum(0, t - at - 0.1) / 0.35)
    x += 0.15 * th.loud(th.drench(r, s, 520 * wash, 1.6, 9, 40, level=wash))
    return th.done(th.air(r, th.soft(x, 6), -17, 0.5, 3600, 0.4, 10000))


@sound('iceGroan', variants=5, lufs=-29)
def ice_groan(r, v):
    """A sheet of ice under load works: it grinds along its cracks, groans in short pulls, and one crack runs away through it."""
    s = 3.4
    sheet = floe(r, r.uniform(1.6, 2.6), r.uniform(2.2, 3.4), r.uniform(0.05, 0.10))
    spans, at = [], 0.05
    for _ in range((2, 3, 2, 4, 3)[v]):
        d = r.uniform(0.35, 0.95)
        spans.append((at, d, r.uniform(16, 34), r.uniform(60, 150), th.spread(r, 0.35)))
        at += d + r.uniform(0.1, 0.5)
    pace, strain = np.zeros(size(s)), np.zeros(size(s))
    for start, d, low_, high_, g in spans:
        u = times(d) / d
        add(pace, np.exp(np.interp(u, (0, r.uniform(0.2, 0.8), 1), np.log((low_, high_, low_ * r.uniform(1.0, 2.0))))), start)
        add(strain, np.sin(np.pi * u ** 0.7) ** 0.7, start, g)
    forces, moment, point = np.zeros((6, size(s))), 0.0, 0
    while moment < s:
        rate = pace[min(len(pace) - 1, int(moment * SR))]
        if rate < 5:
            moment += 0.01
            continue
        th.strike(forces[point], r, moment, th.spread(r, 0.5), r.uniform(0.0003, 0.0010), 0.8)
        point = int(r.integers(6)) if r.uniform() < 0.2 else point
        moment += max(0.25, r.normal(1, 0.22)) / rate
    run = spans[-1][0] + r.uniform(0.1, 0.3)
    crack = rupture(r, s, run, 0.05, 30)
    grit = paint(r, s, lambda t, f: band(f, 700, 4200, 1.0), 512) * lp(strain, 6, 1).clip(0) * np.exp(wander(r, s, 25, 0.6))
    x = th.loud(sheet.answer(forces) * strain) + 0.45 * th.loud(sheet.answer(crack)) + 0.20 * th.loud(th.crust(r, crack.sum(0), 1000, 7000, 0.006)) + 0.10 * th.loud(grit) + 0.14 * th.loud(chirp(r, s, run, r.uniform(1300, 2200), r.uniform(140, 260), r.uniform(0.07, 0.14), 1))
    return th.done(th.air(r, th.soft(x, 5), -14, 0.9, 2200, 0.6, 7000))


def icicle(r, length, wide):
    """A rod of ice: bending tones that die at once."""
    return th.rod(r, length, wide / 4, 0, 0, 0.045, 0.05, 3100, count=9)


@sound('icicleSnap', variants=6, lufs=-27)
def icicle_snap(r, v):
    """An icicle breaks off: tick, crack, and it is gone."""
    s = 0.6
    body = icicle(r, (0.22, 0.35, 0.16, 0.45, 0.28, 0.19)[v], (0.012, 0.018, 0.009, 0.024, 0.015, 0.011)[v])
    forces = rupture(r, s, 0.02 + 0.012 * v, 0.018, 22)
    if v % 3 == 1:
        forces += 0.5 * rupture(r, s, 0.14, 0.01, 12)
    x = th.loud(body.answer(forces)) + 0.5 * th.loud(floe(r, 0.09, 0.15, 0.012).answer(forces)) + 0.40 * th.loud(th.crust(r, forces.sum(0), 1500, 8500, 0.004))
    return th.done(th.air(r, th.soft(x, 6), -20, 0.3, 4200, top=10500))


@sound('icicleShatter', variants=6, lufs=-24)
def icicle_shatter(r, v):
    """It strikes the ground and bursts; the pieces tinkle, jump, slide and lie still. Glass would ring five times as long."""
    s = 1.8
    count = (7, 11, 5, 16, 9, 13)[v]
    out = silence(s)
    first = np.zeros((6, size(s)))
    first += rupture(r, s, 0.004, 0.004, 26)
    x = 0.8 * th.loud(icicle(r, r.uniform(0.15, 0.4), r.uniform(0.012, 0.022)).answer(first)) + 0.6 * th.loud(th.crust(r, first.sum(0), 1300, 8500, 0.005)) + 0.3 * th.loud(th.ground(r, first.sum(0), 'hard', 1.3))
    for i in range(count):
        piece = icicle(r, r.uniform(0.02, 0.11), r.uniform(0.008, 0.018))
        n = size(0.9)
        forces = np.zeros((6, n))
        at, speed = 0.0012 + r.uniform(0.0, 0.02), r.uniform(0.3, 1.6)
        blows = []
        while speed > 0.05 and at < 0.85:
            for _ in range(int(r.integers(1, 3))):
                blows.append((min(0.88, at + r.exponential(0.004)), speed * th.spread(r, 0.4), int(r.integers(6))))
            speed *= r.uniform(0.2, 0.6)
            at += 2 * speed / 9.81 + r.uniform(0.002, 0.02)
        forces = th.press(r, 0.9, blows, 0.00010, rough=0.5)
        y = th.unit(piece.answer(forces)) + 0.30 * th.unit(th.crust(r, forces.sum(0), 2000, 9000, 0.003))
        if r.uniform() < 0.5:
            y += 0.10 * th.skid(r, 0.9, piece, r.uniform(0.02, 0.1), r.uniform(0.25, 0.8), 1)
        add(out, y, r.uniform(0.002, 0.03) if i < 3 else r.uniform(0.01, 0.24), th.spread(r, 0.5) * 0.7)
    x += 0.75 * th.loud(out) + 0.35 * th.loud(th.swarm(r, s, 700 * np.exp(-times(s) / 0.10), th.clicks(r, 24, 2200, 9500, (1, 5), 0.003, 0.4), 0.9))
    return th.done(th.air(r, th.soft(x, 6), -19, 0.32, 4200, top=10500))


@sound('rollIce', lufs=-23, loop=True)
def roll_ice(r, v):
    """Ground with a skin of ice under tracks or wheels: it breaks ahead of them all the time, plate after plate, and what is left is
    ground to crumbs."""
    seconds = 9.6
    n = size(seconds)
    lumps_ = np.exp(th.round_wander(r, seconds, 0.8, 0.30) + th.round_wander(r, seconds, 9, 0.40))
    out = np.zeros(n)
    bodies = [floe(r, *(r.uniform(0.09, 0.42, 2)), r.uniform(0.006, 0.020)) for _ in range(26)]
    at = r.uniform(0, 0.05)
    while at < seconds:
        # One plate gives way: a small crack of its own.
        size_ = r.uniform(0, 1) ** 2.2
        x = bodies[r.integers(26)].answer(rupture(r, 0.30, 0.02 + 0.03 * size_, 0.006 + 0.03 * size_, int(10 + 26 * size_)))
        th.round_add(out, th.loud(x), at, (0.12 + 0.75 * size_) * th.spread(r, 0.4) * lumps_[int(at * SR) % n] ** 0.6)
        at += r.exponential(1 / 17)
    ticks = th.fold(th.cascade(r, seconds + 1, th.lap(95 * lumps_), th.clicks(r, 40, 1400, 8500, (0.9, 4.5), 0.004, 0.5), (3, 16), 0.018, 0.8, knee=3, inner=0.9), seconds)
    crunch = st.cloud(r, n, 5200 * seconds, lumps_ ** 1.6, 2600, 0.95, (0.7, 2.2), 1.0, 0.35, 0.5, 5, True)
    grind = th.fold(th.swarm(r, seconds + 1, th.lap(420 * lumps_), th.snow_grains(r, 24), 0.7, knee=3), seconds)
    x = th.even(th.soft(out, 5)) + 0.55 * th.even(ticks) + 0.62 * th.even(crunch) + 0.30 * th.even(grind)
    return th.ready(th.round_dull(th.round_reverb(x, open_air(r, 0.5, 0.45, t60=0.35)), 9000), -23)
