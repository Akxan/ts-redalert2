"""Storms and stillness as a pair of microphones hears them: gale, blizzard and tornado, what they shake and tear off, and the
hours without any wind, in heat and in frost.

Wind is heard only where it meets something, `weather` has the tools for that. New here are gusts with an edge (the air comes as a
front, leaps up within a moment and tires slowly), sources that circle around a middle, and things that hang loose: a small
simulation of their movement says when a sheet, a shutter or a fold of cloth strikes, their material says how that sounds.
Loops are calculated on a circle, as in `weather`.
"""
import numpy as np
from scipy import fft as sfft

import steps as st
import things as th
import weather as w
from dsp import *
from registry import sound


# ---------------------------------------------------------------- gusts with an edge

def storm(r, n, speed, strength, places, every=5.0, rise=(0.25, 0.7), fall=(1.0, 2.8), edge=0.5, eddy=18.0, heading=70.0):
    """Wind speed on a circle at the ears (first) and at each place: turbulence, and about each `every` seconds a front that walks
    over the land. strength: by how much the wind moves as a whole, relative to the mean. edge: share of the fronts in that. Of a
    dozen rounds the one is taken in which nothing stands out and nothing returns."""
    steps = n // w.HOP
    t, whole_round = np.arange(steps) / w.SLOW, steps / w.SLOW
    spots = [(0, 0.1)] + places
    along = np.array([d * np.cos(np.radians(a - heading)) for a, d in spots])
    near = np.array([1.0] + [1 / d for _, d in places])
    near /= near.sum()
    count = max(3, int(round(whole_round / every)))
    best, least = None, 1e9
    for _ in range(12):
        front = np.zeros((len(spots), steps))
        begin = (np.arange(count) + r.uniform(-0.36, 0.36, count) + r.uniform()) * whole_round / count
        for moment, up, down, high in zip(begin, r.uniform(*rise, count), r.uniform(*fall, count), r.permutation(np.linspace(0.45, 1, count))):
            late = np.mod(t[None] - moment - along[:, None] / speed, whole_round)
            front += high * np.where(late < up, np.sin(np.pi / 2 * late / up) ** 2, np.exp(-(np.maximum(0, late - up) / down) ** 1.3))
        u = np.sqrt(1 - edge) * w.gusts(r, steps, spots, speed, eddy, heading) + np.sqrt(edge) * (front - front.mean()) / front.std()
        whole = near @ u
        whole -= whole.mean()
        again = sfft.irfft(np.abs(sfft.rfft(whole)) ** 2)
        score = again[int(1.2 * w.SLOW):steps // 2].max() / again[0] + 0.4 * max(0, whole.max() / whole.std() - 2.0)
        if score < least:
            best, least = u / whole.std(), score
    return speed * np.exp(strength * best)


def torn(r, s, mean, depth=0.5, slowest=7.0):
    """Air that is torn at an edge beats without a rhythm, the harder it blows the more: a factor around 1 for each step."""
    return np.exp(depth * (0.3 + np.clip(s / mean - 0.8, 0, 1.0)) * np.tanh(w.swell(r, len(s), slowest, 3.0, 28.0) / 1.4))


def torn_air(r, n, s, mean, tone, depth=0.5, below=1.0, above=1.25, power=2.6):
    return w.air_of(r, n, s, mean, tone, below, above, power) * w.to_samples(torn(r, s, mean, depth), n)


@sound('windGale', lufs=-18, loop=True)
def wind_gale(r, v):
    """Open land in a full gale: it roars in everything that stands, fronts strike the ear and tear, grass lies flat and whips."""
    n, mean = w.lap(225), 21.0
    places = w.around(r, 9, 1.6, 28)
    u = storm(r, n, mean, 0.115, places)
    tones = r.permutation(np.geomspace(165, 780, 9))
    x = w.layers(r, n, places, u, mean,
                 (1.0, 0.5, lambda s, k: torn_air(r, n, s, mean, tones[k], 0.45)),
                 (0.75, 0.3, lambda s, k: w.roar_of(r, n, s, mean, r.uniform(210, 430), 1.05, 2.8, 60, 2.5)),
                 (0.30, 0.9, lambda s, k: w.hiss_of(r, n, s, mean, r.uniform(1500, 3600), 1.25, 3.0)))
    stalks = w.bits(r, 500, 384, (1500, 6000), (0.0006, 0.004))
    grass = np.zeros((n, 2))
    for (angle, metres), s in zip(places, u[1:]):
        if metres < 6:
            w.contacts(r, grass, s, mean, angle, 15, 900 / metres, stalks * metres ** -0.7)
    x = x + 0.14 * w.level(grass) + 0.6 * w.level(w.flutter(r, n, u[0], mean, 150, 45))
    return w.settle(x, (2500, -0.5), (6000, -3), (16000, -8))


def front(r, seconds, speed, rough, at, up, down, before=0.42):
    """Speed at the ears and at some places while the edge of one gust walks over them. at: seconds until it is here."""
    n = w.lap(int(round(seconds * SR / 5120)))
    steps = n // w.HOP
    t = np.arange(steps) / w.SLOW
    places = [(a, d) for a, d in zip(range(-150, 180, 40), r.permutation(np.geomspace(2, 18, 9)))]
    side = r.choice([-1, 1])
    u = speed * np.exp(rough * w.gusts(r, steps, [(0, 0.1)] + places, speed, 9.0))
    for k, (angle, metres) in enumerate([(0, 0.1)] + places):
        late = t - at - side * metres * np.sin(np.radians(angle)) / speed * 1.6
        u[k] *= np.where(late < 0, before * np.exp(late / 1.5), np.where(late < up, before + (1 - before) * np.sin(np.pi / 2 * np.clip(late / up, 0, 1)) ** 2,
                                                                       0.35 + 0.65 * np.exp(-(np.maximum(0, late - up) / down) ** 1.4)))
    return n, places, u


@sound('gustGale', variants=5, lufs=-17, start=0.15, end=0.7)
def gust_gale(r, v):
    """The edge of a gust: a blow of air against the ear, the roar leaps up, tears and flutters, and runs out through the grass."""
    seconds = (5.6, 6.4, 5.0, 7.0, 6.0)[v]
    speed = 24.0
    n, places, u = front(r, seconds, speed, 0.13, (0.75, 0.9, 0.6, 1.1, 0.8)[v], (0.28, 0.45, 0.22, 0.6, 0.35)[v], (1.5, 1.9, 1.2, 2.3, 1.7)[v])
    tones = r.permutation(np.geomspace(190, 1000, len(places)))
    body, grass = np.zeros((n, 2)), np.zeros((n, 2))
    for k, ((angle, metres), s) in enumerate(zip(places, u[1:])):
        w.put(body, w.level(torn_air(r, n, s, speed, tones[k], 0.75, power=2.9)) + 0.6 * w.level(w.roar_of(r, n, s, speed, r.uniform(0.5, 1) * tones[k], 1.05, 3.0, 60, 2.5)), angle, metres ** -0.25)
        w.put(grass, w.hiss_of(r, n, s, speed, r.uniform(1600, 4200), 1.25, 3.0), angle, metres ** -0.6)
    blow = np.stack([w.level(w.roar_of(r, n, u[0], speed, 75, 2.2, 5.0, 34, 1.5)) for _ in range(2)], -1) * [1, 0.6] + 0.4 * w.level(w.roar_of(r, n, u[0], speed, 75, 2.2, 5.0, 34, 1.5))[:, None]
    x = w.level(body) + 0.30 * w.level(grass) + 0.75 * w.level(w.flutter(r, n, u[0], speed, 170, 50)) + 0.55 * w.level(blow)
    return x * np.minimum(1, (seconds - np.arange(n) / SR) / (0.4 * seconds)).clip(0)[:, None] ** 1.5


@sound('windWires', lufs=-26, loop=True)
def wind_wires(r, v):
    """Wires, shrouds and railings. The air peels off behind them on one side, then on the other. Each metre of a wire has a wind of
    its own, so it is a breath with a pitch and never a whistle; two or three of them hang side by side."""
    n, mean = w.lap(216), 19.0
    places = [(-82, 8), (-48, 13), (-12, 9), (24, 16), (58, 10), (96, 14), (172, 18)]
    tones = (640, 415, 905, 545, 340, 760, 480)
    u = storm(r, n, mean, 0.10, places, 5.6, (0.5, 1.3), (1.4, 3.2), 0.35)

    def wires(s, k):
        x = sum(g * w.howl_of(r, n, s, mean, tones[k] * q, narrow, wakes)
                for q, g, narrow, wakes in ((1, 1, 0.05, 0.78), (1.041, 0.7, 0.05, 0.82), (0.958, 0.5, 0.06, 0.85), (2.03, 0.12, 0.07, 1.0)))
        return x * w.to_samples(torn(r, s, mean, 0.35, 2.5), n)

    x = w.layers(r, n, places, u, mean,
                 (1.0, 0.3, wires),
                 (0.40, 0, lambda s, k: w.howl_of(r, n, s, mean, tones[k] * 0.37, 0.14, 0.7)),
                 (0.50, 0, lambda s, k: w.air_of(r, n, s, mean, tones[k] * r.uniform(0.6, 1.2), 1.0, 1.5)))
    return w.settle(w.outdoors(r, x + 0.22 * w.level(w.flutter(r, n, u[0], mean, 140)), 0.45, 0.9, 1800), (1500, -1), (6000, -6))


# ---------------------------------------------------------------- blizzard

@sound('snowDrift', lufs=-22, loop=True)
def snow_drift(r, v):
    """Blizzard at the ground: broken crystals run over the crust in streaks and hiss against everything that stands, some strike the
    hood. The roar behind them is dull, for the falling snow swallows it."""
    n, mean = w.lap(225), 17.0
    places = w.around(r, 9, 1.0, 18)
    u = storm(r, n, mean, 0.115, places, 4.6, (0.3, 0.9), (0.9, 2.4), 0.5, 10.0)
    tones = r.permutation(np.geomspace(210, 760, 9))
    x = w.layers(r, n, places, u, mean,
                 (1.0, 0.7, lambda s, k: w.hiss_of(r, n, s, mean, r.uniform(3000, 6800), 1.0, 4.0, 4.0, (0.04, 0.2), 0.7)),
                 (0.8, 0.4, lambda s, k: torn_air(r, n, s, mean, tones[k], 0.4, 1.4, 1.9)),
                 (0.5, 0.3, lambda s, k: w.roar_of(r, n, s, mean, r.uniform(170, 300), 1.6, 2.6, 60)))
    ice = w.bits(r, 700, 160, (3200, 10500), (0.00012, 0.0008), 0.7)
    drift = np.zeros((n, 2))
    for (angle, metres), s in zip(places, u[1:]):
        if metres < 9:
            w.contacts(r, drift, s, mean, angle, 20, 4200 / metres, ice * metres ** -0.7, 5.0, 1.0, (0.03, 0.15))
    x = x + 0.32 * w.level(drift) + 0.45 * w.level(w.flutter(r, n, u[0], mean, 130, 45))
    return w.settle(x, (2000, 0), (4000, -2.5), (8000, -5), (16000, -10))


@sound('deepWaves', lufs=-22, loop=True)
def deep_waves(r, v):
    """What of a big storm goes through walls, snow and ears: the pressure swells and sinks in waves of some seconds, each breaks up
    into lumps, and far away something booms with it."""
    n, mean = w.lap(216), 20.0
    places = [(a, d) for a, d in zip((-130, -75, -25, 20, 70, 125, 180), r.permutation(np.geomspace(12, 80, 7)))]
    u = storm(r, n, mean, 0.10, places, 4.2, (0.6, 1.5), (0.9, 2.0), 0.6, 45.0)
    x = w.layers(r, n, places, u, mean,
                 (1.0, 0.1, lambda s, k: w.roar_of(r, n, s, mean, r.uniform(75, 120), 2.0, 3.4, 36, 2.5) * w.to_samples(torn(r, s, mean, 0.55, 2.2), n)),
                 (0.42, 0.1, lambda s, k: w.air_of(r, n, w.inertia(s, 0.3, 0.6), mean, r.uniform(120, 260), 1.5, 2.2, 3.2)))
    # So deep that nobody hears where it comes from: one side is enough.
    return w.settle(x, (160, 0), (400, -4), (1200, -12), (16000, -30))[:, 0]


# ---------------------------------------------------------------- tornado

def circling(r, n, turns, reach, away, tone, below, above, near=1.3):
    """Rush of something that runs `turns` times in a round around a middle `away` metres from here, `reach` metres wide. When it comes
    it is louder and higher, when it goes duller."""
    steps = n // w.HOP
    phase = 2 * np.pi * turns * np.arange(steps) / steps + r.uniform(0, 2 * np.pi) + 1.1 * w.swell(r, steps, 0.09, 2.5, 1.0)
    way = np.hypot(away - reach * np.cos(phase), reach * np.sin(phase))
    pace = (np.roll(way, -1) - np.roll(way, 1)) / 2 * w.SLOW
    heard = 1 / (1 + pace / SOUND_SPEED)
    f = np.maximum(sfft.rfftfreq(4096, 1 / SR), 1)[None] / (tone * heard[::4, None])
    shape = 1 / np.sqrt(f ** (-2 * below) + f ** (2 * above))
    level_ = (away / way) ** near * torn(r, np.full(steps, 1.3), 1.0, 0.35, 4.0)
    return w.moving_noise(r, n, level_[::4, None] * shape * w.shimmer(r, steps, f[0] * tone, 2.0, 1.2, 1.3, 4), 4096)


@sound('whirlRoar', lufs=-15, loop=True)
def whirl_roar(r, v):
    """A tornado some dozen metres away: a waterfall that turns. Three streams of air run around the funnel, each at its own pace, dust
    and rain hiss in them, and below it all the ground growls."""
    n = w.lap(210)
    steps = n // w.HOP
    surge = np.exp(0.10 * w.swell(r, steps, 0.12) + 0.05 * w.swell(r, steps, 0.8))
    core = w.roar_of(r, n, surge, 1, 150, 1.0, 2.4, 42, 2.5)
    x = 0.9 * w.level(core)
    for turns, reach, tone, g in ((8, 30, 330, 1.0), (13, 24, 520, 0.7), (19, 17, 760, 0.42)):
        x += g * w.level(circling(r, n, turns, reach, 62, tone, 1.1, 1.15))
    for turns, reach, tone, g in ((8, 30, 2300, 0.20), (13, 24, 3400, 0.12)):
        x += g * w.level(circling(r, n, turns, reach, 62, tone, 1.0, 1.2, 1.8))
    x += 0.45 * w.level(w.roar_of(r, n, surge * np.exp(0.12 * w.swell(r, steps, 1.6)), 1, 80, 2.0, 2.6, 34, 1.5))
    return w.tint(x, (20, -40), (36, -6), (55, 0), (1500, 0), (4000, -2.5), (9000, -7), (16000, -14))


@sound('whirlFar', lufs=-19, loop=True)
def whirl_far(r, v):
    """The same from beyond the next hills: like a goods train that does not arrive."""
    n = w.lap(200)
    steps = n // w.HOP
    surge = np.exp(0.14 * w.swell(r, steps, 0.14) + 0.06 * w.swell(r, steps, 0.9))
    x = w.level(w.roar_of(r, n, surge, 1, 95, 1.25, 2.6, 40, 2.5))
    x += 0.65 * w.level(circling(r, n, 7, 30, 95, 170, 1.4, 1.7)) + 0.35 * w.level(circling(r, n, 12, 22, 95, 260, 1.4, 1.8))
    beat = np.exp(0.5 * np.tanh(w.swell(r, steps, 2.4, 4.0, 9.0)))
    x += 0.5 * w.level(w.roar_of(r, n, surge, 1, 60, 2.0, 2.4, 34, 1.5) * w.to_samples(beat, n))
    return w.tint(x, (20, -40), (36, -5), (55, 0), (300, 0), (800, -5), (2500, -16), (16000, -40))


@sound('whirlDebris', lufs=-21, loop=True)
def whirl_debris(r, v):
    """What the funnel carries: sheets, planks, branches and stones strike each other and the ground while they are thrown around, always
    others, near and far side in turn."""
    seconds = 16.0
    out = np.zeros(size(seconds))
    makers = ((th.metal_plate, 6, 0.8), (th.metal_pipe, 6, 0.4), (th.wood_break, 6, 0.9), (th.wood_plank, 6, 0.7), (th.branch, 6, 0.8), (th.glass_shards, 6, 0.35), (th.stone_big, 6, 0.6), (th.scrape_metal, 5, 0.35))
    at, last = r.uniform(0, 0.3), -1
    while at < seconds:
        kind = int(r.choice([i for i in range(len(makers)) if i != last]))
        last = kind
        make, count, g = makers[kind]
        side = 0.5 + 0.5 * np.cos(2 * np.pi * 7 * at / seconds)
        piece = th.loud(make(r, int(r.integers(count))))
        piece = lp(piece, 900 + 3600 * side ** 1.5, 1) * (0.25 + 0.75 * side) * g * th.spread(r, 0.45)
        th.round_add(out, piece, at)
        at += r.exponential(0.30) + 0.03
    flow = np.exp(th.round_wander(r, seconds, 0.44, 0.35) + th.round_wander(r, seconds, 3, 0.35))
    grit = th.fold(th.cascade(r, seconds + 1, th.lap(60 * flow), th.pebbles(r, 40, 0.004, 0.022, 1.7, 1.0), (3, 16), 0.05, 0.8, knee=3, inner=0.8), seconds)
    twigs = th.fold(th.cascade(r, seconds + 1, th.lap(50 * flow), th.splinters(r, 40, 900, 6500, 0.010, (1, 5)), (2, 14), 0.05, 0.8, knee=3, inner=0.9), seconds)
    x = th.even(out) + 0.45 * th.even(th.soft(grit, 5)) + 0.40 * th.even(th.soft(twigs, 5))
    return th.ready(th.round_dull(th.round_reverb(x, open_air(r, 1.2, 0.8, t60=0.9)), 5200), -21)


# ---------------------------------------------------------------- what hangs loose

def pull(r, seconds, at, up, down, rest=0.12, rough=0.30, quick=5.0):
    """How hard the wind pulls while one gust goes by, 0 to about 1."""
    t = times(seconds)
    late = t - at
    x = np.where(late < 0, rest * np.clip(t / max(at, 0.01), 0, 1), np.where(late < up, rest + (1 - rest) * np.sin(np.pi / 2 * np.clip(late / up, 0, 1)) ** 2, np.exp(-(np.maximum(0, late - up) / down) ** 1.3)))
    return x * np.exp(wander(r, seconds, quick, rough)) * np.clip((seconds - t) / (0.2 * seconds), 0, 1)


def flaps(r, seconds, force, pace, heavy):
    """Cloth in the wind: a fold runs to the free edge and cracks there like a whip, the next one is already on its way. pace: folds
    per second in full wind. heavy: 0 = flag, 1 = tarpaulin of a truck. Returns the blows, the air that is pushed and how much the
    cloth moves."""
    n = size(seconds)
    cracks, push_, move = np.zeros((3, n)), np.zeros(n), np.zeros(n)
    at = r.uniform(0.02, 0.10)
    while at < seconds - 0.06:
        f = min(1.5, force[int(at * SR)])
        if f > 0.05:
            g = f ** 1.2 * th.spread(r, 0.34)
            length = (0.0012 + 0.0028 * heavy) * th.spread(r, 0.25) * f ** -0.25
            th.strike(cracks[r.integers(3)], r, at, g, length, 0.5)
            for _ in range(int(r.integers(2, 8))):
                th.strike(cracks[r.integers(3)], r, at + r.exponential(0.007 + 0.012 * heavy), g * r.uniform(0.06, 0.45), length * r.uniform(0.6, 1.6), 0.7)
            th.strike(push_, r, max(0, at - r.uniform(0, 0.008)), g, r.uniform(0.010, 0.022) * (1 + 0.8 * heavy), 0.35)
            k = times(0.20 + 0.14 * heavy)
            swift = r.uniform(0.004, 0.022)
            add(move, np.minimum(1, k / swift) * np.exp(-k / ((0.020 + 0.030 * heavy) * th.spread(r, 0.3))), max(0, at - 0.6 * swift), g)
        at += max(0.25, r.normal(1, 0.27)) / (pace * (0.45 + 0.65 * f))
    return cracks, push_, move


def cloth(r, seconds, force, pace, heavy):
    cracks, push_, move = flaps(r, seconds, force, pace, heavy)
    x = np.zeros(len(push_))
    for c in cracks:
        tone = r.uniform(480, 900) / (1 + 0.8 * heavy)
        x += th.band2(c, tone, 0.7) + 0.7 * th.band2(c, tone * r.uniform(2.1, 3.2), 0.8)
    x = th.loud(x) + 0.30 * th.loud(th.crust(r, cracks.sum(0), 700, 5200, 0.014))
    x += (0.35 + 0.35 * heavy) * th.loud(th.band2(push_, 92, 0.9) + 0.7 * th.band2(push_, 175, 0.9))
    # The fold pushes the air away with a flap, and all the time the cloth rubs against itself and shivers.
    flap = paint(r, seconds, lambda t, f: band(f, 230 / (1 + 0.5 * heavy), 2300 / (1 + 0.7 * heavy), 1.1), 512) * np.minimum(1.8, move) * np.exp(wander(r, seconds, 60, 0.4))
    shiver = np.exp(0.9 * np.tanh(wander(r, seconds, 17, 1.0)))
    rub = paint(r, seconds, lambda t, f: band(f, 600, 3600 / (1 + 0.6 * heavy), 1.0), 512) * (0.35 * np.clip(force, 0, 1.4) ** 1.3 * shiver + 0.5 * np.minimum(1.6, move) ** 0.8)
    return 0.62 * x + 0.85 * th.loud(flap) + 0.42 * th.loud(rub), move


@sound('clothFlap', variants=6, lufs=-24)
def cloth_flap(r, v):
    """A flag, a tent or the tarpaulin of a truck in one gust. At a flag pole the rope strikes the metal."""
    s, pace, heavy, pole = ((2.4, 7.5, 0.0, True), (3.0, 3.4, 1.0, False), (2.6, 6.0, 0.2, False), (3.2, 4.2, 0.7, False), (2.8, 8.5, 0.1, True), (2.6, 3.0, 0.9, False))[v]
    force = pull(r, s, 0.15, 0.30, 0.45 * s)
    x, _ = cloth(r, s, force, pace, heavy)
    if pole:
        mast = th.rod(r, 6.5, 0.024, 0.003, 0.035, 0.010, 0.5, count=36)
        blows, at = np.zeros((6, size(s))), 0.12
        while at < s - 0.2:
            f = force[int(at * SR)]
            if r.uniform() < 0.35 + 0.65 * f:
                th.strike(blows[r.integers(2, 6)], r, at, f * th.spread(r, 0.5), r.uniform(0.0003, 0.0009), 0.6)
            at += r.gamma(3.0, 0.085)
        x += 0.16 * th.loud(mast.answer(blows)) + 0.05 * th.loud(th.crust(r, blows.sum(0), 1200, 7000, 0.006))
    return th.done(th.air(r, th.soft(x, 4), -19, 0.28, 3500, top=9000))


def flutter_of_sheet(r, seconds, force, tones, hold=0.5, keep=0.42):
    """A sheet that hangs on a few nails: the wind lifts its free edge, spring and weight throw it back, it strikes, jumps and is
    lifted again. (time, speed, corner) of each blow."""
    step = 1 / 4000
    count = int(seconds / step) - 1
    grid = (np.arange(count) * step * SR).astype(int)
    out = []
    from math import pi
    for corner, tone in enumerate(tones):
        k, c = (2 * pi * tone) ** 2, 2 * 0.05 * 2 * pi * tone
        lift = (force * (1 + wander(r, seconds, 13, 0.55) + wander(r, seconds, 4, 0.45)) - hold)[grid].tolist()
        x, speed = 0.0, 0.0
        for i, up in enumerate(lift):
            speed += (k * (up - x) - c * speed) * step
            x += speed * step
            if x < 0:
                x = 0.0
                if speed < -0.02 * 2 * pi * tone:
                    out.append((i * step, -speed / (2 * pi * tone), corner))
                speed = -speed * keep
    return sorted(out)


@sound('sheetRattle', variants=6, lufs=-22)
def sheet_rattle(r, v):
    """Corrugated iron that has lost some of its nails: a gust lifts it, it claps and chatters, hums a moment and lies still."""
    s = (2.2, 2.8, 1.8, 3.2, 2.4, 2.6)[v]
    a, b, h = ((1.9, 0.75, 0.0007), (2.6, 0.8, 0.0006), (1.2, 0.7, 0.0008), (2.2, 1.0, 0.0007), (1.5, 0.6, 0.0006), (3.0, 0.8, 0.0008))[v]
    sheet = th.plate(r, a, b, h, 0.016, 0.28, 0.05, 5200, 5200 * 26, top=5200, most=260, fall=5, power=0.9)
    force = pull(r, s, 0.12, 0.25, 0.42 * s, 0.1)
    contacts = flutter_of_sheet(r, s, force, r.uniform(5, 11, 3), r.uniform(0.35, 0.55))
    x = np.zeros(size(s + 0.4))
    if contacts:
        forces = th.press(r, s + 0.4, contacts, 0.00042, rough=0.7, power=0.9)
        total = forces.sum(0)
        x = th.loud(sheet.answer(forces)) + 0.30 * th.loud(th.crust(r, total, 900, 6000, 0.010)) + 0.30 * th.loud(th.band2(total, 170, 0.9) + th.band2(total, 390, 1.0))
        x += 0.22 * th.loud(th.loose_parts(r, s + 0.4, contacts[::3], 2, 1100, 4600, 0.04, (1, 5), 0.03))
    # The wind itself makes the sheet hum.
    blown = np.zeros((6, len(x)))
    for row in blown[:3]:
        row[:size(s)] = lp(white(r, s), 900, 1) * force ** 2
    x += 0.20 * th.loud(sheet.answer(blown))
    return th.done(th.air(r, th.soft(x, 5), -18, 0.3, 3800, top=9000))


def slips(r, seconds, pace, uneven=0.10, sigma=0.35, length=0.0006):
    """Something under load sticks and slips: blows whose rate `pace` (per second) glides. Forces at six points of a body."""
    forces = np.zeros((6, size(seconds)))
    at, point = 0.0, int(r.integers(6))
    while at < seconds:
        rate = pace[min(len(pace) - 1, int(at * SR))]
        if rate < 3:
            at += 0.015
            continue
        th.strike(forces[point], r, at, th.spread(r, sigma) * min(1, rate / 12), length * r.uniform(0.7, 1.5), 0.7)
        if r.uniform() < 0.10:
            point = int(r.integers(6))
        at += max(0.3, r.normal(1, uneven)) / rate
    return forces


def glide(r, seconds, spans):
    """Curves of a movement in several pulls: rate of the slips and strain. spans: (start, length, lowest, highest rate, strength)."""
    pace, strain = np.zeros(size(seconds)), np.zeros(size(seconds))
    for at, d, low, high, g in spans:
        u = times(d) / d
        add(pace, np.exp(np.interp(u, (0, r.uniform(0.3, 0.7), 1), np.log((low, high, low * r.uniform(1.1, 1.8))))), at)
        add(strain, np.sin(np.pi * u ** 0.75) ** 0.6, at, g)
    return pace, strain


@sound('shutterBang', variants=6, lufs=-21)
def shutter_bang(r, v):
    """A shutter, or a door of sheet metal (every third), has come loose: it strikes the wall, jumps back, its hinges complain, and it
    strikes again, more softly each time. The first blow comes at once, for in the game it is seen."""
    s = 2.4
    tin = v % 3 == 2
    leaf = th.plate(r, 1.1, 0.7, 0.0016, 0.022, 0.20, 0.06, top=2600, most=200, fall=6) if tin else th.wood_body(r, r.uniform(0.9, 1.3), r.uniform(0.40, 0.60), r.uniform(0.020, 0.030), 0.030, 0.11)
    contacts, at, g = [(0.003, 1.0, 0), (0.003 + r.uniform(0.004, 0.012), r.uniform(0.3, 0.6), 1)], 0.003, 1.0
    for _ in range((2, 1, 3, 2, 1, 3)[v]):
        g *= r.uniform(0.28, 0.55)
        at += 0.16 + 0.80 * g ** 0.7 * r.uniform(0.8, 1.2)
        contacts.append((at, g, int(r.integers(4))))
    forces = th.press(r, s, contacts, 0.0009 if tin else 0.0016, rough=0.5)
    total = forces.sum(0)
    x = th.loud(leaf.answer(forces, dull=0.8)) + 0.55 * th.loud(th.ground(r, total, 'hard', 1.25)) + 0.16 * th.loud(th.crust(r, total, 700, 4800, 0.016))
    x += 0.22 * th.loud(th.loose_parts(r, s, contacts, 3, 900, 4200, 0.06, (2, 8), 0.035))
    hinge = th.small_steel(r, 380, 2400, 11, 0.05)
    pace, strain = glide(r, s, [(0.07, contacts[2][0] - 0.10, r.uniform(18, 30), r.uniform(50, 95), 1.0), (at + 0.12, 0.5, r.uniform(12, 20), r.uniform(30, 50), 0.5)])
    x += 0.10 * th.loud(hinge.answer(slips(r, s, pace, 0.08, 0.4, 0.0004)) * strain)
    return th.done(th.air(r, th.soft(x, 6), -16, 0.42, 3000, top=8500))


@sound('treeCreak', variants=6, lufs=-26)
def tree_creak(r, v):
    """A trunk bends in the wind, or two rub against each other: the wood sticks and slips, slowly at first, then so quickly that it
    groans, and eases."""
    s = 3.6
    trunk = th.plate(r, r.uniform(2.2, 3.8), 0.30, 0.11, 0.040, 0.13, 0.06, 4300, 1200, top=2800, most=110, thin=40, fall=6)
    bark = th.small_wood(r, 420, 2600, 12)
    spans, at = [], 0.04
    for i in range((2, 3, 2, 1, 3, 2)[v]):
        d = r.uniform(0.45, 1.25)
        spans.append((at, d, r.uniform(5, 13), r.uniform(26, 60) if v % 2 else r.uniform(60, 130), th.spread(r, 0.3)))
        at += d + r.uniform(0.08, 0.45)
    pace, strain = glide(r, s, spans)
    forces = slips(r, s, pace, 0.12, 0.45, 0.0007)
    x = th.loud(trunk.answer(forces) * strain) + 0.22 * th.loud(bark.answer(forces) * strain) + 0.10 * th.loud(th.crust(r, forces.sum(0) * strain, 800, 5000, 0.008))
    sigh = paint(r, s, lambda t, f: band(f, 350, 2600, 1.0), 1024) * lp(strain, 3, 1).clip(0) * np.exp(wander(r, s, 5, 0.25))
    return th.done(th.air(r, th.soft(x, 5) + 0.05 * th.loud(sigh), -15, 0.7, 2600, 0.5, 7500))


@sound('boughBreak', variants=5, lufs=-20)
def bough_break(r, v):
    """The wind tears off a bough: fibres warn, burst and tear on, it rushes down through the leaves and strikes the ground."""
    s = 4.0
    t = times(s)
    wood = th.wood_body(r, r.uniform(1.5, 2.6), 0.14, 0.09, 0.036, 0.10)
    splint = th.wood_body(r, r.uniform(0.5, 1.0), 0.06, 0.02, 0.03, 0.06)
    at = (0.03, 0.10, 0.02, 0.12, 0.05)[v]
    forces = th.breaking(r, s, at, 0.05 + at, 70)
    tear = at
    for i in range(int(r.integers(2, 7))):
        tear += r.gamma(2, 0.05)
        forces += th.breaking(r, s, tear, 0.05, 34) * r.uniform(0.15, 0.7) * np.exp(-i / 4)
    total = forces.sum(0)
    x = th.loud(wood.answer(forces)) + 0.42 * th.loud(splint.answer(forces[::-1])) + 0.40 * th.loud(th.crust(r, total, 700, 6000, 0.013)) + 0.20 * th.loud(th.ground(r, total, 'hard'))
    land = tear + r.uniform(0.75, 1.15)
    fall_ = np.clip((t - at) / (land - at), 0, 1) ** 1.6 * (t < land)
    settle_ = (t >= land) * (np.exp(-(t - land) / 0.13) + 0.2 * np.exp(-(t - land) / 0.5))
    x += 0.50 * th.foliage(r, s, (0.45 * fall_ + settle_) * np.exp(wander(r, s, 11, 0.4)))
    late = np.zeros((6, len(t)))
    for _ in range(9):
        late += th.breaking(r, s, land + r.gamma(1.3, 0.09), 0.02, 5) * th.spread(r, 0.7)
    blow = np.zeros(len(t))
    for _ in range(6):
        th.strike(blow, r, land + r.gamma(1.5, 0.04), th.spread(r, 0.5), r.uniform(0.003, 0.009), 0.6)
    x += 0.35 * th.loud(splint.answer(late)) + 0.62 * th.loud(th.ground(r, blow, 'soil', 1.25)) + 0.25 * th.loud(wood.answer(np.stack([blow] * 6) / 6))
    return th.done(th.air(r, th.soft(x, 5), -16, 0.65, 3000, 0.5, 9500))


@sound('leafSwirl', variants=5, lufs=-28)
def leaf_swirl(r, v):
    """Dry leaves run over the road before the wind, each on its edges: tick, tick, scratch. They come as a crowd, some stay behind."""
    s = (3.0, 3.6, 2.6, 4.0, 3.3)[v]
    t = times(s)
    force = pull(r, s, 0.25, 0.5 + 0.15 * v, 0.30 * s, 0.05, 0.28, 3.0)
    ticks = th.clicks(r, 40, 800, 5200, (0.8, 3.2), 0.006, 0.7)
    scratch = []
    for _ in range(26):
        d = r.uniform(0.008, 0.034)
        x = bp(white(r, d), r.uniform(700, 1800), r.uniform(3000, 7500), 1) * np.sin(np.pi * times(d) / d) ** 1.4 * np.exp(wander(r, d, 200, 0.5))
        scratch.append(th.unit(x) * r.uniform(0.2, 0.6))
    out = silence(s)
    for _ in range(60):
        at, tempo, g = r.uniform(-0.1, 0.75 * s), r.uniform(7, 24), th.spread(r, 0.7)
        end = min(s - 0.1, at + r.uniform(0.5, 1.8))
        own = r.integers(40, size=3)
        while at < end:
            f = force[int(max(0, at) * SR)]
            if at > 0 and f > 0.10:
                add(out, scratch[r.integers(26)] if r.uniform() < 0.30 else ticks[own[r.integers(3)]], at, g * f * th.spread(r, 0.55))
            at += r.gamma(2.0, 0.5 / (tempo * (0.3 + f)))
    breath_ = paint(r, s, lambda t, f: band(f, 260, 2200, 1.0), 1024) * force ** 1.5
    x = th.loud(th.soft(out, 5)) + 0.35 * th.foliage(r, s, 0.5 * force, 0.4) + 0.16 * th.loud(breath_)
    return th.done(th.air(r, x, -20, 0.26, 3500, top=9000))


# ---------------------------------------------------------------- frost

@sound('coldNight', lufs=-37, loop=True)
def cold_night(r, v):
    """Snow swallows everything. A breath of air goes through bare branches far away, and now and then a crystal falls from a twig."""
    n, mean = w.lap(225), 2.6
    places = w.around(r, 9, 14, 90)
    u = w.field(r, n, mean, 0.27, places, 22.0)
    tones = r.permutation(np.geomspace(160, 560, 9))
    x = w.layers(r, n, places, u, mean,
                 (1.0, 0.2, lambda s, k: w.air_of(r, n, s, mean, tones[k], 1.3, 1.7)),
                 (0.20, 0.5, lambda s, k: w.hiss_of(r, n, s, mean, r.uniform(1800, 3600), 1.1, 2.6, 3.0, (0.3, 1.0))))
    quiet = np.std(x)
    count = int(1.1 * n / SR)
    tiny = w.bits(r, count, 512, (3000, 8500), (0.0005, 0.003), 0.5)
    w.strew(x, tiny, np.arange(count), r.uniform(0, n, count), 6 * quiet * np.exp(np.clip(r.normal(-0.4, 0.7, count), -2, 0.8)), r.uniform(-150, 150, count))
    return w.settle(w.outdoors(r, x, 0.15, 0.3, 1500), (2500, -1), (9000, -5), (16000, -10))


@sound('stepFrost', variants=8, lufs=-24, end=0.08, start=0.003, low=75)
def step_frost(r, v):
    """Snow at twenty degrees below: no grain slides on another any more, the bonds snap in rows and the step squeaks."""
    f = st.Foot('frost', v, 8, 0.004, 1.35)
    n, t = st.clock(0.95)
    heel, ball = f.p('heel', 0.038, 0.062), f.p('sole', 0.055, 0.085)
    load = f.hard * st.swell(t, f.heel + heel, heel * 0.66, 0.032) + 1.1 * f.flat * st.swell(t, f.ball + ball, ball * 0.66, 0.040)
    load = load * st.lumps(r, n, 0.35, 12, 60)
    stiffer = np.interp(t, [0, f.heel + 2 * heel, f.ball + 0.01, f.ball + 2.2 * ball], [0.75, 1.30, 0.85, 1.45])
    grains, hum = st.crunch(r, n, load, f.p('pulse', 210, 340) * stiffer, f.p('tone', 820, 1350) * stiffer ** 0.7, f.p('creak', 0.75, 1.0), 6500, 2300 * 2 ** (0.25 * f.grain))
    fine = st.cloud(r, n, 4500, load, 5200, 0.7, (0.6, 1.5), 1.0, 0.2, 0.5, 3)
    thump = st.blow(r, n, [(f.heel + 0.012, f.hard, 0.012), (f.ball + 0.02, 0.8 * f.flat, 0.016)], st.body(r, 80, 190, 9, 10, 3, 0.35, 0.04))
    x = st.through(st.blend((grains, 0), (hum, f.p('squeak', -6, 1)), (fine, -9)), st.tint('frost', r, 2.5))
    return st.air(r, st.blend((thump, -13), (x, 0)), -30)


@sound('frostCrack', variants=5, lufs=-30, end=0.5)
def frost_crack(r, v):
    """In hard frost a trunk bursts somewhere in the wood, or the ice of a pond: one dull knock, and the silence throws it back."""
    s = 2.8
    trunk = th.plate(r, r.uniform(1.8, 3.4), 0.32, 0.12, 0.045, 0.10, 0.06, 4300, 1200, top=2600, most=110, thin=40, fall=6)
    forces = th.breaking(r, s, 0.02, 0.02, 26)
    if v % 2:
        forces += 0.4 * th.breaking(r, s, r.uniform(0.09, 0.3), 0.02, 14)
    x = th.loud(trunk.answer(forces)) + 0.3 * th.loud(th.crust(r, forces.sum(0), 600, 4000, 0.012))
    x = th.distant(x, (70, 160, 110, 240, 90)[v])
    answer = th.woods(r, 2.2, 1.7, 2200)[:, 0]
    return fit(x, s) + 0.9 * signal.fftconvolve(x, answer)[:size(s)] * times(s).clip(0, 0.03) / 0.03


# ---------------------------------------------------------------- heat

def timbals(r, n, tone, bouts, songs, clicks_, metres, angle):
    """One cicada: two small drums that buckle some hundred times a second, in short songs. bouts: (start, end) seconds."""
    bank_ = 160
    t = np.arange(240)[None] / SR
    own = tone * np.exp(r.normal(0, 0.012, (bank_, 1)))
    kernel = np.exp(-t / r.uniform(0.0006, 0.0010, (bank_, 1))) * np.sin(2 * np.pi * own * t) + 0.35 * np.exp(-t / 0.0004) * np.sin(2 * np.pi * own * 1.63 * t + 1)
    at, gain = [], []
    for start, end in bouts:
        moment = start
        while moment < end:
            count = int(clicks_ * r.uniform(0.9, 1.1))
            fade_ = min(1, (moment - start) / 1.6 + 0.08) * min(1, (end - moment) / 1.0 + 0.1)
            when = moment + np.arange(count) / r.uniform(225, 245) + r.normal(0, 0.00025, count)
            at.append(when), gain.append(fade_ * np.interp(np.arange(count) / count, (0, 0.25, 0.85, 1), (0.25, 0.8, 1, 0.4)) * th.spread(r, 0.12, count))
            moment += r.normal(1, 0.035) / songs
    at, gain = np.concatenate(at), np.concatenate(gain)
    out = w.strew(np.zeros((n, 2)), kernel, r.integers(0, bank_, len(at)), at * SR, gain, np.full(len(at), float(angle)))
    f = sfft.rfftfreq(n, 1 / SR)
    return sfft.irfft(sfft.rfft(out, axis=0) / np.sqrt(1 + (f / (26000 / (1 + (metres / 25) ** 0.9))) ** 2)[:, None], n, axis=0) / metres


@sound('heatAir', lufs=-35, loop=True)
def heat_air(r, v):
    """Noon in a heat wave: the air hardly moves, dry grass ticks, cicadas sit in the trees far apart and take turns, a few grasshoppers
    rasp in the meadow."""
    n, mean = w.lap(225), 1.7
    near = np.zeros((n, 2))
    for tone, bouts, songs, count, metres, angle in ((4650, ((1.0, 9.5), (15.5, 21.5)), 5.3, 20, 26, -55), (4980, ((6.5, 17.0),), 4.9, 22, 38, 70), (5350, ((0.2, 5.0), (11.5, 23.4)), 5.8, 18, 60, 20), (4500, ((3.5, 13.0), (18.0, 23.0)), 5.1, 21, 75, -110)):
        near += timbals(r, n, tone, bouts, songs, count, metres, angle)
    rasp = w.bits(r, 240, 96, (6500, 11500), (0.0002, 0.0007), 0.45)
    hoppers = np.zeros((n, 2))
    for angle, metres, pace in ((-85, 5, 84), (40, 8, 98), (110, 6, 76), (-20, 11, 90)):
        start = r.uniform(0, 3)
        while start < n / SR:
            long_ = r.uniform(0.5, 1.6)
            when = start + np.arange(int(long_ * pace)) / pace + r.normal(0, 0.0012, int(long_ * pace))
            rise = np.interp((when - start) / long_, (0, 0.7, 0.95, 1), (0.1, 1, 0.9, 0.2)) * th.spread(r, 0.35, len(when))
            w.strew(hoppers, rasp, r.integers(0, 240, len(when)), when * SR, rise / metres, np.full(len(when), float(angle)))
            start += long_ + r.uniform(1.2, 5.0)
    places = w.around(r, 7, 3, 25)
    u = w.field(r, n, mean, 0.20, places, 12.0)
    tones = r.permutation(np.geomspace(260, 900, 7))
    air_ = w.layers(r, n, places, u, mean,
                    (1.0, 0.3, lambda s, k: w.air_of(r, n, s, mean, tones[k], 1.2, 1.4)),
                    (0.35, 0.8, lambda s, k: w.hiss_of(r, n, s, mean, r.uniform(2300, 4600), 1.1, 3.2, 3.0, (0.2, 0.7), 0.7)))
    count = int(3.2 * n / SR)
    w.strew(near, w.bits(r, count, 256, (1800, 6000), (0.0004, 0.002), 0.6, 0.5), np.arange(count), r.uniform(0, n, count), 0.25 * np.std(near) * np.exp(np.clip(r.normal(0, 0.8, count), -2, 1.3)) * 8, r.uniform(-170, 170, count))
    x = 0.8 * w.level(near) + 0.22 * w.level(hoppers) + 0.9 * w.level(air_)
    return w.settle(w.outdoors(r, x, 0.35, 0.5, 3200), (3000, 0), (6000, -2), (16000, -6))


@sound('tinTick', variants=6, lufs=-33)
def tin_tick(r, v):
    """Sheet metal gets hot in the sun, creeps and lets go: a small dry tick, sometimes two or three."""
    s = 0.9
    sheet = th.plate(r, r.uniform(0.9, 1.8), r.uniform(0.5, 0.8), r.uniform(0.0008, 0.0014), 0.02, 0.16, 0.05, 5200, 5200 * 12, top=5600, most=200, fall=4)
    forces, at = np.zeros((6, size(s))), 0.001
    for k in range(1 + v % 3):
        th.strike(forces[r.integers(6)], r, at, (1, 0.45, 0.3)[k], r.uniform(0.00008, 0.0002), 0.8)
        at += r.uniform(0.05, 0.22)
    return th.done(th.air(r, th.soft(th.loud(sheet.answer(forces)) + 0.4 * th.loud(th.crust(r, forces.sum(0), 1500, 7500, 0.006)), 5), -18, 0.3, 3500, top=9000))


@sound('hotDrop', variants=8, lufs=-27)
def hot_drop(r, v):
    """A cold drop falls on hot steel: a tick, it boils at once, breaks up, and what is left dances on its own steam."""
    s = 1.3
    t = times(s)
    lasts = (0.07, 0.16, 0.10, 0.24, 0.05, 0.13, 0.19, 0.09)[v]
    steel = th.plate(r, 1.0, 0.8, 0.010, 0.022, 0.09, 0.06, top=5200, most=150, fall=6)
    tick = np.zeros((6, len(t)))
    th.strike(tick[3], r, 0.0012, 1, 0.00025, 0.7), th.strike(tick[4], r, 0.0012 + r.exponential(0.003), 0.4, 0.0003, 0.7)
    boil = np.minimum(1, t / 0.005) * (np.exp(-t / lasts) + 0.22 * np.exp(-t / (3 * lasts)))
    at = lasts
    for _ in range(int(r.integers(1, 6))):
        # A bead jumps, touches the steel again and spits.
        at += r.exponential(0.10) + 0.03
        k = times(0.3)
        add(boil, np.minimum(1, k / 0.003) * np.exp(-k / (0.2 * lasts + 0.01)), at, 0.40 * th.spread(r, 0.5) * np.exp(-at / 0.5))
    boil *= np.exp(wander(r, s, 32, 0.45)) * np.clip((s - t) / 0.4, 0, 1)
    steam = paint(r, s, lambda t, f: band(f, 2100, 7500, 1.1), 256) * boil
    spit = th.cascade(r, s, 650 * np.minimum(1.3, boil), th.clicks(r, 30, 1600, 9000, (0.8, 4), 0.003, 0.4), (2, 10), 0.006, 0.7, level=np.minimum(1, boil) ** 0.7)
    x = 0.55 * th.loud(steam) + 0.60 * th.loud(spit) + 0.30 * th.loud(steel.answer(tick)) + 0.12 * th.loud(th.crust(r, tick.sum(0), 1500, 8000, 0.005))
    return th.done(th.air(r, th.soft(x, 6), -21, 0.22, top=9500))


# ---------------------------------------------------------------- sun shower

def robin(r, tune=1.0):
    """Silver and a little sad: high thin notes and lower round ones in turn, a run in between."""
    out, at = silence(3.4), 0.0
    for i in range(int(r.integers(6, 11))):
        k = tune * (1 + r.normal(0, 0.008))
        if i % 3 == 2:
            top = r.uniform(3600, 5200) * k
            for j in range(int(r.integers(4, 9))):
                f = top * (1 - 0.035 * j)
                add(out, th.note(r, 0.034, ((0, f * 1.10), (0.5, f), (1, f * 0.88)), ((0, 0), (0.25, 1), (0.6, 0.8), (1, 0))), at, r.uniform(0.35, 0.6))
                at += 0.046 * r.uniform(0.95, 1.06)
            at += 0.05
            continue
        f, d = (r.uniform(5200, 7200) if i % 2 else r.uniform(2300, 3500)) * k, r.uniform(0.09, 0.24)
        add(out, th.note(r, d, ((0, f * r.uniform(0.92, 1.1)), (0.4, f), (1, f * r.uniform(0.78, 1.12))), ((0, 0), (0.2, 0.9), (0.6, 1), (1, 0)), 0.02), at, r.uniform(0.45, 0.9))
        at += d + r.uniform(0.02, 0.09)
        if at > 2.9:
            break
    return out


def wren(r, tune=1.0):
    """Tiny and loud: quick groups, a rattle in the middle, and a flourish."""
    out, at = silence(4.6), 0.0
    for count, a, b, d, gap, g in ((5, 5200, 6300, 0.055, 0.098, 0.6), (6, 6100, 4300, 0.040, 0.072, 0.8), (22, 5300, 4600, 0.021, 0.0385, 0.75), (4, 4500, 6600, 0.07, 0.115, 0.85), (13, 6200, 5200, 0.026, 0.050, 0.8), (1, 4600, 7000, 0.12, 0.14, 0.9)):
        for _ in range(count):
            k = tune * (1 + r.normal(0, 0.006))
            add(out, th.note(r, d, ((0, a * k), (0.5, (a * b) ** 0.5 * k), (1, b * k)), ((0, 0), (0.2, 1), (0.6, 0.8), (1, 0))), at, g * r.uniform(0.88, 1.05))
            at += gap * r.uniform(0.98, 1.02)
        at += r.uniform(0.02, 0.06)
    return out


def song_thrush(r, tune=1.0):
    """Says everything two to four times."""
    out, at = silence(6.0), 0.0
    for _ in range(4):
        kind = [(r.uniform(2100, 4200) * tune, r.uniform(0.7, 1.45), r.uniform(0.06, 0.16)) for _ in range(int(r.integers(2, 4)))]
        g = r.uniform(0.6, 1)
        for _ in range(int(r.integers(2, 5))):
            for f, bend, d in kind:
                k = 1 + r.normal(0, 0.004)
                add(out, th.note(r, d, ((0, f * k), (0.5, f * bend ** 0.4 * k), (1, f * bend * k)), ((0, 0), (0.2, 1), (0.7, 0.85), (1, 0)), 0.06, 0.004), at, g * r.uniform(0.85, 1))
                at += d + 0.022
            at += r.uniform(0.06, 0.10)
        at += r.uniform(0.25, 0.5)
        if at > 5.0:
            break
    return out


@sound('birdsRain', lufs=-32, loop=True)
def birds_rain(r, v):
    """Birds that do not mind a shower and sing as soon as the sun comes through: a robin near by, a thrush on the top of a tree, a wren
    in the hedge, a blackbird far away. The wet wood throws their voices back."""
    s = 24.0
    near, wet = np.zeros((size(s), 2)), np.zeros((size(s), 2))
    for x, at, side, metres, g, echo in ((robin(r, 1.0), 0.6, 0.5, 18, 0.34, 0.35), (song_thrush(r, 1.0), 4.4, -0.65, 55, 0.20, 0.8), (wren(r, 1.0), 10.6, 0.85, 34, 0.15, 0.5), (robin(r, 1.03), 13.2, 0.5, 18, 0.30, 0.35),
                                         (th.blackbird(r, 0.97, 2), 15.4, -0.3, 95, 0.085, 1.2), (robin(r, 0.95), 17.6, -0.9, 70, 0.075, 0.9), (song_thrush(r, 1.02), 19.2, -0.65, 55, 0.17, 0.8), (th.great_tit(r, 0.97, 3), 22.2, 0.25, 80, 0.06, 0.9)):
        x = th.distant(x, metres)
        th.place(near, x, at, side, g)
        th.place(wet, x, at + metres / SOUND_SPEED * 0.1, side * 0.6, g * echo)
    bed = th.two_sides(r, s, lambda f: band(f, 200, 1500, 0.9) / (1 + (f / 900) ** 0.7))
    return th.ready(th.in_woods(near, wet, th.woods(r, 2.2, 1.7, 3000)) + 0.006 * bed, -32)
