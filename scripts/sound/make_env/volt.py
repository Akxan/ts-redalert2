"""Volt: electricity runs through water and wet ground.

What really happens, and so what is built here. A bolt that enters water turns some litres of it into steam at once: the
cavity swells, falls together and swells again (two or three dull thumps, each weaker and sooner than the last), throws up a
crown of spray and leaves a boiling place. From there arcs run along the surface. An arc is no tone: it breaks and strikes
again after gaps that are never even, each time as a small bundle of tiny shocks some hundredths of a millisecond long, and it
strikes more and more seldom while the charge drains. Between the arcs the water swings with the current, deep, in several
places that never agree, so it beats unevenly. At the end single sparks, steam in patches, and what was thrown up drips.

Everything is a sum of small independent events with sizes that differ as in nature. No oscillator is heard alone, no noise
stands still. All of it is mono and dry with a little open air, the places come from the match.
"""
import numpy as np
from scipy import signal
from dsp import *
from registry import sound
from things import (air, band2, cascade, clicks, crust, done, drench, even, ground, gulp, handful, loud, loud_of, patter, plate,
                    push, scattered, soft, splash_, spread, strike, swarm, unit)


# ---------------------------------------------------------------- parts

def mixed(*layers):
    """(level, signal): every layer at the same strength first, so that the levels mean something."""
    n = max(len(x) for _, x in layers)
    return sum(g * np.pad(loud(x), (0, n - len(x))) for g, x in layers)


def falling(t, *parts):
    """Sum of (share, seconds): fades that nature mixes, a quick one first and a slow one after it."""
    return sum(g * np.exp(-t / d) for g, d in parts)


def tiny_shocks(r, count, low, high, length=0.004, tilt=0.55):
    """Kernels: one spark pushes the air away at once and lets it fall back. A long spark is deep and loud, a short one high and
    weak. What lies next to it throws a trace of it back."""
    out = []
    t = times(length)
    for i in range(count):
        f = low * (high / low) ** ((i + r.uniform()) / count)
        x = lp(shock(length, 0.40 / f, r.uniform(0.9, 1.5)), min(15000, 3.2 * f), 1)
        trace = lp(hp(r.standard_normal(len(t)), 0.7 * f, 1), min(14000, 2.4 * f), 1) * np.exp(-t / r.uniform(0.0004, 0.0011))
        x = unit(x) + r.uniform(0.15, 0.45) * unit(trace)
        out.append(fade(unit(x), 0, length / 3) * (low / f) ** tilt)
    return out


def flickers(r, count, span, die=0.72, first=0.0012):
    """The channel lights up again and again: (time, strength) of its strokes, never with even gaps."""
    at, g, out = first, 1.0, []
    for i in range(count):
        out.append((at, g))
        at += span / count * r.gamma(3.2, 1 / 3.2) + 0.018
        g *= min(1.15, die * spread(r, 0.32))
    return out


def glow(t, strokes, hold, rest=0.18, linger=0.12):
    """How bright the arcs are at each moment: up at once with a stroke, down soon, never quite out in between."""
    level = np.zeros(len(t))
    for at, g in strokes:
        u = np.maximum(0, t - at)
        level = np.maximum(level, np.where(t >= at, g * ((1 - rest) * np.exp(-u / hold) + rest * np.exp(-u / linger)), 0))
    return level


def tearing(r, seconds, level, fast, slow, drain, kernels, uneven=0.5, bundle=(2, 8), spread_=0.0011, strokes=(), size_=0.42):
    """The arc breaks and strikes again: `fast` times a second at first, `slow` at the end. The gaps differ by `uneven`, so
    that nothing hums. A new stroke of the channel always begins with a handful of sparks."""
    n = size(seconds)
    at, gain, now = [], [], 0.0012

    def spit(when, strength, count):
        moments = when + np.concatenate([[0], r.exponential(spread_ * r.uniform(0.5, 1.8), count - 1)])
        at.append((moments * SR).astype(int))
        gain.append(strength * spread(r, size_) * spread(r, 0.5, count) * r.choice([-1.0, 1.0], count))

    while now < seconds:
        i = min(n - 1, int(now * SR))
        if level[i] > 0.004:
            spit(now, level[i], int(r.integers(*bundle)))
        now += r.gamma(1 / uneven ** 2, uneven ** 2) / (slow + (fast - slow) * np.exp(-now / drain))
    for when, strength in strokes:
        for late in r.exponential(0.005, 4):
            if when + late < seconds - 0.01:
                spit(when + late, 0.8 * level[min(n - 1, int((when + late) * SR))], int(r.integers(2, 6)))
    at, gain = np.concatenate(at), np.concatenate(gain)
    keep = at < n
    return scattered(r, n, at[keep], gain[keep], kernels)


def nudges(r, seconds, strokes, low, high, long=(0.0012, 0.004)):
    """What a stroke does to the skin of the water and the air above it: a soft push that gives the crackle a body."""
    force = np.zeros(size(seconds))
    for at, g in strokes:
        for _ in range(int(r.integers(2, 6))):
            strike(force, r, at + r.exponential(0.006), g * spread(r, 0.5), r.uniform(*long), 0.8)
    f = low * (high / low) ** r.uniform(size=4)
    return sum(r.uniform(0.4, 1) * band2(force, k, r.uniform(0.8, 1.5)) for k in f)


def steam(r, seconds, patches, low, high, top=1.0):
    """Water boils away in patches: each has its own place, its own colour and its own end. patches: (start, seconds, level)."""
    t = times(seconds)
    out = np.zeros(len(t))
    for at, lasts, g in patches:
        u = np.maximum(0, t - at)
        level = np.where(t >= at, np.minimum(1, u / r.uniform(0.012, 0.04)) * falling(u, (0.7, lasts * 0.45), (0.3, lasts)), 0)
        level = level * np.exp(wander(r, seconds, 13, 0.32) + wander(r, seconds, 41, 0.22))
        a, b = low * spread(r, 0.16), high * spread(r, 0.16)
        # The more it dies down, the less of the high part is left.
        out += g * paint(r, seconds, lambda s, f: band(f, a * (0.62 + 0.38 * np.exp(-np.maximum(0, s - at) / lasts)),
                                                       b * (0.45 + 0.55 * top * np.exp(-np.maximum(0, s - at) / (0.7 * lasts))), 1.0), 256) * level
    return out


def boiling(r, seconds, level, rate, low=1100, high=6500, count=26):
    """Bubbles of steam burst at the surface: showers of small wet snaps."""
    return cascade(r, seconds, rate * np.minimum(1.4, level) + 0.5, clicks(r, count, low, high, (0.7, 3.2), 0.004, 0.6), (3, 13), 0.014, 0.7,
                   level=np.minimum(1, level) ** 0.7, knee=3)


def thumps(r, seconds, first, pitch, count=3):
    """The cavity swells and falls together: a dull thump, a weaker one after `first` seconds, a last one sooner still."""
    force = np.zeros(size(seconds))
    at, g, gap = 0.0015, 1.0, first
    for k in range(count):
        for _ in range(7):
            strike(force, r, at + r.exponential(0.0045), g * spread(r, 0.45), r.uniform(0.003, 0.009), 0.7)
        at += gap * r.uniform(0.94, 1.06)
        gap *= 0.72
        g *= r.uniform(0.34, 0.52)
    return ground(r, force, 'soil', pitch) + 0.35 * ground(r, force, 'hard', 1.25 * pitch)


def rising(r, seconds, start, span, count, small, large):
    """Air and steam come up again: gulps, in a hurry first, then now and then."""
    out = np.zeros(size(seconds))
    for when in np.sort(r.gamma(1.6, span / 1.6, count)):
        # Big bubbles are quicker: they come first, what is left at the end is small.
        a = small * (large / small) ** (r.uniform() ** 1.2 * np.exp(-when / (1.1 * span)))
        g = (a / large) ** 0.7 * spread(r, 0.3) * np.exp(-when / (1.3 * span))
        add(out, gulp(r, a, r.uniform(0.04, 0.2), r.uniform(3.4, 7)), start + when, g)
        for _ in range(int(r.integers(1, 4))):
            add(out, gulp(r, a * r.uniform(0.2, 0.55), r.uniform(0.02, 0.18)), start + when + r.exponential(0.03), g * r.uniform(0.15, 0.55))
    return out


# ---------------------------------------------------------------- deep water

@sound('voltPlunge', variants=8, lufs=-18, low=32, end=0.05)
def volt_plunge(r, v):
    """The bolt goes into deep water: a dull crack, the cavity thumps twice or three times, spray and steam burst out, bubbles
    come up, the water falls back."""
    s = (2.2, 1.6, 2.5, 1.4, 1.9, 1.3, 2.3, 1.7)[v]
    k = (1.9, 1.35, 2.3, 1.15, 1.6, 1.05, 2.0, 1.45)[v]
    t = times(s)
    # Water swallows the edge of the crack, what is left of it is short and round.
    crack = scattered(r, len(t), (0.0012 * SR + r.exponential(0.0046, 34) * SR).astype(int), spread(r, 0.45, 34) * r.choice([1, 1, -1], 34),
                      tiny_shocks(r, 14, 240, 2200, 0.012, 0.7))
    crack = lp(crack, 3000, 1)
    thump = thumps(r, s, 0.060 * k ** 0.6, (0.92, 1.08, 0.84, 1.18, 1.0, 1.22, 0.88, 1.05)[v])
    strokes = flickers(r, 3 + v % 3, 0.34, 0.74)
    level = glow(t, strokes, 0.030, 0.25)
    tear = lp(tearing(r, s, level, 210, 60, 0.16, tiny_shocks(r, 26, 620, 4400), strokes=strokes), 4400, 1)
    burst = [(0.004, 0.13 * k ** 0.5, 1.0), (0.05 + r.uniform(0, 0.05), 0.30 * k ** 0.5, 0.42), (0.16 + r.uniform(0, 0.1), 0.42 * k ** 0.5, 0.26)]
    hiss = steam(r, s, burst, 520, 3300)
    boil = boiling(r, s, np.minimum(1, t / 0.02) * falling(t, (0.8, 0.14), (0.30, 0.42)), 330, 900, 5200)
    # The spray: `splash_` knows how water is thrown up and comes down, only its own blow is not wanted here.
    spray = lp(splash_(r, s, k), 5200, 1) * np.minimum(1, t / 0.05 + 0.15)
    up = rising(r, s, 0.09 * k, 0.33 * k ** 0.5, int(7 + 4 * k), 2.6, 15)
    x = mixed((1.0, crack), (1.0, thump), (0.44, tear), (0.46, hiss), (0.20, boil), (0.23, spray), (0.20, up))
    return done(air(r, soft(x, 8), -18, 0.40, 2800, top=7600))


@sound('voltDip', variants=6, lufs=-20, low=40, end=0.04)
def volt_dip(r, v):
    """A weak shot, or a small pond: a short dull snap, one thump, a little steam and a few drops."""
    s = (1.1, 0.85, 1.25, 0.95, 1.0, 0.8)[v]
    t = times(s)
    crack = scattered(r, len(t), (0.0010 * SR + r.exponential(0.0026, 15) * SR).astype(int), spread(r, 0.6, 15) * r.choice([1, 1, -1], 15),
                      tiny_shocks(r, 10, 420, 3000, 0.009, 0.7))
    thump = thumps(r, s, 0.042, (1.35, 1.6, 1.25, 1.5, 1.42, 1.7)[v], 2)
    level = glow(t, flickers(r, 2 + v % 2, 0.14, 0.6), 0.018)
    tear = lp(tearing(r, s, level, 230, 70, 0.11, tiny_shocks(r, 22, 760, 4800)), 4800, 1)
    hiss = steam(r, s, [(0.005, 0.15, 1.0), (0.04 + r.uniform(0, 0.03), 0.26, 0.5)], 800, 4900)
    boil = boiling(r, s, np.minimum(1, t / 0.012) * falling(t, (0.8, 0.10), (0.3, 0.26)), 300)
    spray = splash_(r, s, 0.75) * np.minimum(1, t / 0.02 + 0.2)
    up = rising(r, s, 0.05, 0.2, 6, 1.8, 8)
    x = mixed((0.74, lp(crack, 4000, 1)), (0.72, thump), (0.34, tear), (0.42, hiss), (0.26, boil), (0.42, spray), (0.24, up))
    return done(air(r, soft(x, 6), -18, 0.34, 3600, top=8500))


def surface_run(r, s, count, span, fast, slow, drain, low, high, wet):
    """Arcs run out over the water: strokes with uneven gaps, between them the arcs break and strike again, thinner and more
    seldom the farther they get. Where they touch the water it spits."""
    t = times(s)
    strokes = flickers(r, count, span, 0.88)
    # The last stroke belongs to the last step, wherever the dice put it.
    reach = r.uniform(0.80, 0.98) * span / max(0.05, strokes[-1][0])
    strokes = [(0.0012 + (at - 0.0012) * reach, g) for at, g in strokes]
    level = glow(t, strokes, 0.042, 0.36, 0.17) * np.exp(-t / (2.8 * span)) * np.clip((s - 0.04 - t) / (0.35 * s), 0, 1)
    long_, short = tiny_shocks(r, 26, low, high * 0.55), tiny_shocks(r, 26, low * 2.0, high)
    # What is near the bolt is broad and deep, what has run away is thin.
    near = tearing(r, s, level * np.exp(-t / (0.9 * span)), fast, slow, drain, long_, 0.5, strokes=strokes)
    away = tearing(r, s, level * np.minimum(1, t / (0.4 * span) + 0.2), 0.8 * fast, 0.8 * slow, 1.5 * drain, short, 0.6, (1, 5), strokes=strokes[1:])
    fine = swarm(r, s, 1100 * level ** 1.2, tiny_shocks(r, 18, low * 3, high * 1.1, 0.0025), 0.7, level ** 0.6, knee=2.0)
    push_ = nudges(r, s, strokes, 210, 620, (0.0009, 0.0028))
    spit = drench(r, s, 520 * level, 0.35, 2.6, 60, 0.7, level ** 0.5)
    vapour = steam(r, s, [(0.01, 0.7 * span, 1.0), (0.45 * span, 0.8 * span, 0.7)], 1100, 4600) * (0.25 + level)
    return mixed((0.74, near), (0.52, away), (0.26, fine), (0.26, push_), (0.8 * wet, spit), (0.17, vapour))


@sound('voltRun', variants=8, lufs=-22, low=70, end=0.05)
def volt_run(r, v):
    """The current runs out over open water, three or four steps far."""
    s = (1.10, 1.25, 0.95, 1.35, 1.05, 1.20, 0.90, 1.30)[v]
    count, span = (4, 5, 3, 6, 4, 5, 4, 6)[v], (0.56, 0.64, 0.46, 0.70, 0.52, 0.60, 0.44, 0.68)[v]
    x = surface_run(r, s, count, span, (235, 205, 255, 190, 220, 210, 245, 195)[v], 38, 0.24, (560, 500, 610, 470, 580, 530, 630, 490)[v], 5000, 0.24)
    return done(air(r, soft(x, 11), -18, 0.34, 3200, top=7600))


@sound('voltDash', variants=8, lufs=-24, low=90, end=0.035)
def volt_dash(r, v):
    """The current only gets one or two steps far, or it arrives at a bank, a stone, a body."""
    s = (0.46, 0.58, 0.40, 0.64, 0.52, 0.44, 0.56, 0.38)[v]
    x = surface_run(r, s, (2, 3, 2, 3, 2, 3, 3, 2)[v], 0.42 * s + 0.03, (260, 230, 280, 215, 245, 265, 235, 285)[v], 46, 0.12, (720, 650, 790, 630, 700, 760, 670, 820)[v], 5400, 0.22)
    return done(air(r, soft(x, 11), -19, 0.28, 3400, top=8000))


@sound('voltSteam', variants=6, lufs=-26, low=120, end=0.12)
def volt_steam(r, v):
    """The place where the bolt went in boils on: steam in patches, it spits, it simmers, it dies away."""
    s = (2.5, 1.3, 2.1, 1.1, 2.8, 1.6)[v]
    t = times(s)
    patches = [(r.uniform(0, 0.02), 0.40 * s, 1.0)]
    for _ in range(int(2 + 2 * s)):
        at = r.uniform(0.04, 0.55) * s
        patches.append((at, r.uniform(0.10, 0.24) * s, 0.42 * spread(r, 0.35) * np.exp(-at / (0.55 * s))))
    level = np.minimum(1, t / 0.05) * np.exp(-t / (0.36 * s)) * np.exp(wander(r, s, 7, 0.32)) * np.clip((s - t) / (0.4 * s), 0, 1)
    x = mixed((0.62, steam(r, s, patches, 900, 4600) * np.clip((s - t) / (0.4 * s), 0, 1)), (0.50, boiling(r, s, level, 240)), (0.26, drench(r, s, 150 * level, 1.4, 6.5, 40, 0.6, level ** 0.5)))
    return done(air(r, soft(x, 6), -20, 0.32, 3400, top=7600))


@sound('voltHum', variants=6, lufs=-24, low=36, end=0.2, start=0.012)
def volt_hum(r, v):
    """The charged water swings with the current. Three places of it never quite agree, so it beats, and never evenly; while the
    charge drains it sinks a little and lets go."""
    s = (1.5, 1.0, 1.9, 1.2, 1.7, 0.9)[v]
    base = (52, 55, 49, 57, 50.5, 58.5)[v]
    t = times(s)
    swing = np.minimum(1, t / (0.05 + 0.03 * (v % 3))) ** 1.4 * falling(t, (0.55, 0.22 * s), (0.45, 0.52 * s)) * np.clip((s - t) / (0.45 * s), 0, 1)
    x, shape = np.zeros(len(t)), np.zeros(len(t))
    for place in range(3):
        f = base * (1 + (place - 1) * r.uniform(0.022, 0.040)) * (1 - 0.09 * (t / s) ** 1.3) * (1 + 0.016 * wander(r, s, 4) + 0.007 * wander(r, s, 17))
        phase = 2 * np.pi * np.cumsum(f) / SR + r.uniform(0, 6.28)
        mood = np.exp(wander(r, s, 5.5, 0.42) + wander(r, s, 13, 0.22))
        # Water answers the force of the current, which has no sign: twice the frequency is strongest.
        tones = sum(g * np.sin(k * phase + r.uniform(0, 6.28)) * np.exp(wander(r, s, 4 + k, 0.30)) for k, g in ((1, 0.30), (2, 1.0), (3, 0.34), (4, 0.62), (5, 0.16), (6, 0.34), (8, 0.17), (10, 0.08)))
        x += tones * mood * r.uniform(0.7, 1.1)
        shape += np.abs(np.sin(phase)) ** 3 * mood / 3
    x = lp(drive(x / 3, 1.1), 620, 1)
    # Its skin shivers with it, that is air and drops and no tone.
    shiver = lp(hp(r.standard_normal(len(t)), 140, 1), 760, 1) * shape
    fizz = lp(hp(r.standard_normal(len(t)), 900, 1), 3000, 1) * shape ** 2
    ripple = drench(r, s, 90 * swing, 1.6, 8, 40, 0.6, swing ** 0.5)
    x = (even(x) + 0.62 * even(shiver) + 0.085 * even(fizz)) * swing
    return done(air(r, soft(mixed((1.0, x), (0.13, ripple)), 3), -20, 0.4, 2200, top=5200))


@sound('voltTick', variants=8, lufs=-32, low=140, end=0.03)
def volt_tick(r, v):
    """The arcs have gone out. Here and there a last bit of charge lets go, at longer and longer intervals."""
    s = (1.2, 0.8, 1.45, 1.0, 1.3, 0.7, 1.1, 0.9)[v]
    out = np.zeros(size(s))
    kernels = tiny_shocks(r, 18, 900, 4800, 0.005, 0.5)
    at, gap, g = 0.0015, r.uniform(0.022, 0.045), 1.0
    while at < s - 0.06:
        size_ = g * spread(r, 0.5)
        for when in np.concatenate([[0], r.exponential(0.0016, int(r.integers(0, 4)))]):
            add(out, kernels[r.integers(18)], at + when, size_ * spread(r, 0.5) * r.choice([-1, 1]))
        # Each touches something: a reed, a stone, the skin of the water.
        knock_ = np.zeros(size(0.05))
        strike(knock_, r, 0.0002, 1, r.uniform(0.0004, 0.0014), 0.8)
        add(out, unit(band2(knock_, r.uniform(420, 1500), r.uniform(1.2, 3))), at, 0.42 * size_)
        if r.uniform() < 0.35:
            d = r.uniform(0.05, 0.12)
            puff = lp(hp(r.standard_normal(size(d)), 1700, 1), 4800, 1) * np.minimum(1, times(d) / 0.004) * np.exp(-times(d) / (d / 4))
            add(out, unit(puff), at + 0.002, 0.10 * size_)
        if r.uniform() < 0.3:
            add(out, gulp(r, r.uniform(0.7, 2.2), r.uniform(0.03, 0.12), r.uniform(4, 8)), at + r.uniform(0.01, 0.03), 0.15 * size_)
        # Two close together, then a long pause: evenly growing gaps would sound like a ball that bounces.
        at += 0.004 + gap * r.gamma(1.1, 1 / 1.1)
        gap *= r.uniform(1.16, 1.38)
        g *= r.uniform(0.86, 0.99)
    return done(air(r, soft(out, 5), -19, 0.28, 3600, top=8200))


@sound('voltDrip', variants=6, lufs=-31, low=150, end=0.06)
def volt_drip(r, v):
    """What the bolt threw up comes down again: a shower first, then single drops into the water."""
    s = (2.3, 1.5, 2.7, 1.3, 2.0, 1.7)[v]
    t = times(s)
    rain_ = np.minimum(1, t / (0.10 + 0.05 * (v % 3))) * np.exp(-t / (0.27 * s)) * np.exp(wander(r, s, 6, 0.4)) * np.clip((s - 0.2 - t) / (0.3 * s), 0, 1)
    x = mixed((0.50, drench(r, s, 170 * rain_, 0.5, 3.4, 70, 0.7, rain_ ** 0.3)), (0.22, swarm(r, s, 1500 * rain_, patter(r, 16, 1200, 6500), 0.8, rain_ ** 0.4)))
    single = np.zeros(len(t))
    at = 0.12
    while at < s - 0.35:
        a = r.uniform(0.8, 3.0)
        g = spread(r, 0.4) * np.exp(-at / (0.9 * s))
        tick = np.zeros(size(0.02))
        strike(tick, r, 0, 1, 0.0004, 0.8)
        add(single, unit(band2(tick, r.uniform(900, 2400), 0.8)), at, 0.16 * g)
        add(single, gulp(r, a, r.uniform(0.04, 0.16), r.uniform(9, 17)), at + r.uniform(0.010, 0.024), g)
        if r.uniform() < 0.4:
            add(single, gulp(r, a * r.uniform(0.4, 0.7), r.uniform(0.03, 0.14), r.uniform(9, 16)), at + r.uniform(0.05, 0.12), 0.3 * g)
        at += r.gamma(2.2, 0.045) * (1 + 2.2 * at / s) + 0.012
    return done(air(r, soft(x + 0.62 * loud(single), 5), -18, 0.36, 4200, top=9500))


# ---------------------------------------------------------------- wet ground

def pats(r, count=14):
    """Kernels: drops and crumbs of mud fall on wet ground."""
    out = []
    for _ in range(count):
        x = np.zeros(size(0.03))
        strike(x, r, 0.0003, 1, r.uniform(0.0006, 0.0024), 0.8)
        f = 380 * (2600 / 380) ** r.uniform()
        y = unit(band2(x, f, r.uniform(0.8, 1.6))) + 0.6 * unit(crust(r, x, 600, 4200, 0.008))
        out.append(fade(unit(y), 0, 0.008) * (380 / f) ** 0.45)
    return out


@sound('voltSnap', variants=8, lufs=-20, low=48, end=0.04)
def volt_snap(r, v):
    """The bolt hits a puddle: there is ground right below the water. A round snap, a short thud, the puddle jumps out of its
    hole, and it sizzles for a moment."""
    s = (0.9, 0.7, 1.05, 0.62, 0.8, 0.95, 0.66, 0.85)[v]
    t = times(s)
    crack = scattered(r, len(t), (0.0009 * SR + r.exponential(0.0022, 16) * SR).astype(int), spread(r, 0.6, 16) * r.choice([1, 1, -1], 16),
                      tiny_shocks(r, 12, 520, 3800, 0.008, 0.6))
    force = np.zeros(len(t))
    for _ in range(5):
        strike(force, r, 0.001 + r.exponential(0.003), spread(r, 0.4), r.uniform(0.002, 0.005), 0.7)
    thud_ = ground(r, force, 'soil', (1.25, 1.45, 1.15, 1.6, 1.35, 1.2, 1.5, 1.3)[v])
    level = glow(t, flickers(r, 2 + v % 3, 0.16, 0.62), 0.016)
    tear = tearing(r, s, level, 190, 60, 0.09, tiny_shocks(r, 22, 950, 5800))
    jump = np.minimum(1, t / 0.006) * falling(t, (0.8, 0.035), (0.25, 0.12))
    spatter = swarm(r, s, 5200 * jump, patter(r, 18, 1000, 6500), 0.8, np.sqrt(jump)) + 0.0
    back = np.exp(-((t - 0.21) / 0.10) ** 2) + 0.35 * np.exp(-((t - 0.42) / 0.14) ** 2)
    falls = swarm(r, s, 190 * back, pats(r), 0.7) + 0.0
    hiss = steam(r, s, [(0.004, 0.13, 1.0), (0.05 + r.uniform(0, 0.05), 0.22, 0.6)], 1000, 5200)
    boil = boiling(r, s, np.minimum(1, t / 0.01) * falling(t, (0.7, 0.10), (0.35, 0.28)), 320, 1300, 7000)
    x = mixed((0.86, lp(crack, 5000, 1)), (0.52, thud_), (0.38, tear), (0.42, spatter), (0.26, falls), (0.34, hiss), (0.27, boil))
    return done(air(r, soft(x, 6), -18, 0.32, 3800, top=8800))


@sound('voltHop', variants=8, lufs=-25, low=90, end=0.03)
def volt_hop(r, v):
    """An arc jumps over to the next puddle: a short uneven tear, a few drops."""
    s = (0.34, 0.26, 0.42, 0.24, 0.3, 0.38, 0.22, 0.46)[v]
    t = times(s)
    strokes = flickers(r, 1 + (v + 1) % 3, 0.12, 0.7)
    level = glow(t, strokes, 0.022, 0.16, 0.06) * np.clip((s - t) / (0.4 * s), 0, 1)
    tear = tearing(r, s, level, (210, 230, 185, 240, 200, 190, 250, 175)[v], 50, 0.09, tiny_shocks(r, 24, 780, 5600), 0.55)
    drops_ = drench(r, s, 260 * np.exp(-((t - 0.07) / 0.06) ** 2), 0.4, 2.0, 40, 0.7) + 0.0
    x = mixed((0.86, tear), (0.40, nudges(r, s, strokes, 220, 700, (0.0008, 0.0026))), (0.24, drops_), (0.18, swarm(r, s, 420 * level, pats(r, 10), 0.7, level ** 0.5) + 1e-9))
    return done(air(r, soft(x, 7), -19, 0.26, 3800, top=8800))


@sound('voltSizzle', variants=6, lufs=-28, low=200, end=0.08)
def volt_sizzle(r, v):
    """A thin film of water boils away on the ground: beads that spit and jump, less hiss than over deep water."""
    s = (1.3, 0.75, 1.5, 0.9, 1.1, 0.65)[v]
    t = times(s)
    level = np.minimum(1, t / 0.02) * falling(t, (0.7, 0.13 * s), (0.4, 0.34 * s))
    at = 0.12
    for _ in range(int(4 + 6 * s)):
        k = times(0.25)
        add(level, np.minimum(1, k / 0.003) * np.exp(-k / r.uniform(0.012, 0.04)), at, 0.42 * spread(r, 0.5) * np.exp(-at / (0.6 * s)))
        at += r.exponential(0.085) + 0.02
    level = level * np.exp(wander(r, s, 24, 0.35)) * np.clip((s - t) / (0.4 * s), 0, 1)
    vapour = steam(r, s, [(0.0, 0.3 * s, 1.0), (0.15 * s, 0.25 * s, 0.6), (0.35 * s, 0.2 * s, 0.4)], 1400, 5600) * (0.2 + level)
    spits = boiling(r, s, level, 420, 1300, 7200, 30)
    x = mixed((0.46, vapour), (0.66, spits), (0.20, drench(r, s, 110 * level, 0.8, 3.2, 40, 0.6, level ** 0.5)))
    return done(air(r, soft(x, 7), -20, 0.24, 3600, top=8200))


@sound('voltPatter', variants=6, lufs=-31, low=120, end=0.05)
def volt_patter(r, v):
    """Drops and crumbs of mud that the bolt threw up come down on wet ground and into the puddle."""
    s = (1.2, 0.8, 1.45, 0.9, 1.1, 1.3)[v]
    t = times(s)
    fall_ = np.minimum(1, t / 0.09) * np.exp(-t / (0.26 * s)) * np.exp(wander(r, s, 8, 0.4)) * np.clip((s - 0.1 - t) / (0.3 * s), 0, 1)
    x = mixed((0.66, swarm(r, s, 95 * fall_, pats(r, 18), 0.75, fall_ ** 0.3) + 1e-9), (0.34, drench(r, s, 60 * fall_, 0.5, 2.4, 50, 0.7, fall_ ** 0.3) + 1e-9),
              (0.16, swarm(r, s, 900 * fall_, patter(r, 14, 1500, 6500), 0.8, fall_ ** 0.4) + 1e-9))
    return done(air(r, soft(x, 6), -19, 0.26, 3800, top=8800))


# ---------------------------------------------------------------- things in the water, the storm, the coil

@sound('voltHull', variants=6, lufs=-23, low=55, end=0.06)
def volt_hull(r, v):
    """Arcs run around the hull of a ship or a tank that stands in the water: thick wet steel, it answers short and deep."""
    s = (1.0, 1.25, 0.85, 1.15, 0.95, 1.1)[v]
    t = times(s)
    body = plate(r, r.uniform(1.6, 2.4), r.uniform(1.0, 1.5), r.uniform(0.012, 0.018), 0.030, 0.20, 0.17, top=2600, most=170, fall=9, power=0.9)
    strokes = flickers(r, 3 + v % 3, 0.44 * s)
    level = glow(t, strokes, 0.030, 0.2, 0.09) * np.clip((s - 0.25 - t) / (0.3 * s), 0, 1)
    snaps, now = np.zeros((6, len(t))), 0.0012
    while now < s - 0.3:
        i = int(now * SR)
        if level[i] > 0.01:
            strike(snaps[r.integers(6)], r, now, level[i] * spread(r, 0.6), r.uniform(0.0002, 0.0007), 0.9)
        now += r.gamma(3.3, 1 / 3.3) / (30 + 95 * np.exp(-now / 0.25))
    tear = tearing(r, s, level, 135, 28, 0.22, tiny_shocks(r, 24, 650, 5000), 0.55)
    x = mixed((0.66, body.answer(snaps)), (0.62, tear), (0.34, nudges(r, s, strokes, 120, 360)), (0.16, drench(r, s, 260 * level, 0.5, 4, 50, 0.7, level ** 0.5) + 1e-9),
              (0.14, steam(r, s, [(0.02, 0.25, 1.0), (0.2, 0.2, 0.5)], 1200, 4600)))
    return done(air(r, soft(x, 6), -18, 0.34, 3000, top=7600))


@sound('voltStroke', variants=5, lufs=-14.5, low=26, end=0.3)
def volt_stroke(r, v):
    """Lightning from the sky goes into the lake: the water is thrown up as high as a house, the cavity booms, the whole surface
    around it crackles, it boils and comes down again. The thunder itself belongs to the match."""
    s = (4.2, 3.6, 4.6, 3.4, 3.9)[v]
    k = (4.0, 3.4, 4.5, 3.2, 3.7)[v]
    t = times(s)
    crack = scattered(r, len(t), (0.0012 * SR + r.exponential(0.0085, 60) * SR).astype(int), spread(r, 0.7, 60) * r.choice([1, 1, -1], 60),
                      tiny_shocks(r, 14, 150, 1900, 0.02, 0.8))
    boom = thumps(r, s, 0.17, (0.60, 0.68, 0.55, 0.72, 0.64)[v], 3)
    strokes = flickers(r, 5 + v % 2, 0.6, 0.78)
    level = glow(t, strokes, 0.040, 0.24, 0.14) * np.exp(-t / 0.9)
    tear = lp(tearing(r, s, level, 125, 24, 0.35, tiny_shocks(r, 30, 420, 4600)), 5200, 1)
    hiss = steam(r, s, [(0.01, 0.5, 1.0), (0.12, 0.8, 0.7), (0.4, 0.9, 0.5), (0.9, 0.8, 0.3)], 480, 3600)
    boil = boiling(r, s, np.minimum(1, t / 0.04) * falling(t, (0.7, 0.35), (0.4, 1.0)) * np.clip((s - t) / 1.2, 0, 1), 260)
    spray = splash_(r, s, k) * np.minimum(1, t / 0.05 + 0.2)
    up = rising(r, s, 0.35, 0.8, 26, 3.5, 24)
    x = mixed((1.15, crack), (1.25, boom), (0.42, tear), (0.44, hiss), (0.18, boil), (0.34, spray), (0.24, up))
    return done(air(r, soft(x, 6), -15, 0.8, 2600, top=7200))


@sound('voltCoil', variants=8, lufs=-30, low=160, end=0.06)
def volt_coil(r, v):
    """A coil at rest in the rain: a drop touches the charged ring, a small spark runs along it, spits and goes out. Sometimes a
    second one."""
    s = (0.9, 0.55, 1.3, 0.7, 1.1, 0.5, 1.5, 0.8)[v]
    t = times(s)
    level = np.zeros(len(t))
    at = 0.0015
    for i in range((2, 1, 3, 2, 2, 1, 4, 2)[v]):
        for when, g in flickers(r, int(r.integers(1, 4)), 0.09, 0.7, at):
            u = np.maximum(0, t - when)
            level = np.maximum(level, np.where(t >= when, 0.85 ** i * g * (0.8 * np.exp(-u / 0.020) + 0.2 * np.exp(-u / 0.07)), 0))
        at += r.uniform(0.16, 0.42)
    level *= np.clip((s - t) / (0.3 * s), 0, 1)
    tear = tearing(r, s, level, (150, 175, 135, 165, 145, 180, 130, 160)[v], 40, 0.5, tiny_shocks(r, 24, 1000, 5400, 0.0035), 0.6, (1, 5))
    # The drop boils off, a breath of charged air stays for a moment.
    fizz = lp(hp(r.standard_normal(len(t)), 1900, 1), 5200, 1) * lp(level, 14, 1) * np.exp(wander(r, s, 30, 0.4))
    ring = np.zeros((6, len(t)))
    for i in np.flatnonzero(np.diff(level, prepend=0) > 0.2):
        strike(ring[r.integers(6)], r, i / SR, level[i], r.uniform(0.0002, 0.0005), 0.8)
    metal = plate(r, 0.7, 0.35, 0.006, 0.02, 0.12, 0.12, top=3400, most=120, fall=7).answer(ring)
    x = mixed((0.90, tear), (0.20, fizz + 1e-9), (0.15, metal + 1e-9), (0.05, drench(r, s, 60 * level, 0.4, 1.6, 30, 0.7) + 1e-9))
    return done(air(r, soft(x, 7), -18, 0.30, 3600, top=8600))
