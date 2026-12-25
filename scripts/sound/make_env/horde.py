"""The dead who walk again: what comes out of their throats. Every sound is one breath of the model in throat.py with other
muscles, so no two are the same and none is a word. What they do to flesh, metal and earth is in horde_things.py."""
import numpy as np

import dsp
from dsp import SR, add, fade, in_space, lp, mix, open_air, silence, size, times, wander, white
from registry import sound
from throat import utter

# Length of the tube in slices of 7 mm, how taut the folds are, how sick they are.
MAN = dict(sections=25, pace=0.84, uneven=0.88, gap=0.05, false_gap=0.4, soft=0.006)
THIN = dict(sections=22, pace=1.2, uneven=0.84, gap=0.065, false_gap=0.4, false_pace=0.42, soft=0.007)
SOLDIER = dict(sections=26, pace=0.7, uneven=0.8, gap=0.04, false_gap=0.13, soft=0.006)
RUNNER = dict(sections=22, pace=1.75, uneven=0.66, gap=0.06, false_gap=0.22, false_pace=0.52, soft=0.0065)
SPITTER = dict(sections=25, pace=0.85, uneven=0.62, gap=0.05, false_gap=0.12, false_pace=0.36, soft=0.008)
BURSTER = dict(sections=28, pace=0.55, uneven=0.6, gap=0.06, false_gap=0.2, false_pace=0.24, soft=0.009)
BRUTE = dict(sections=36, pace=0.42, uneven=0.7, gap=0.035, false_gap=0.06, false_pace=0.17, soft=0.005)
BOSS = dict(sections=50, pace=0.3, uneven=0.72, gap=0.035, false_gap=0.05, false_pace=0.11, soft=0.0042)
HOUND = dict(sections=24, pace=0.95, uneven=0.62, gap=0.035, false_gap=0.05, false_pace=0.4, soft=0.007)


def near(r, value, share=0.12):
    return value * (1 + share * r.uniform(-1, 1))


def body(r, kind, **more):
    """One of the kind: a little longer or shorter, with folds of his own."""
    own = dict(kind, sections=int(round(near(r, kind['sections'], 0.05))), pace=near(r, kind['pace'], 0.13), uneven=near(r, kind['uneven'], 0.1), gap=near(r, kind['gap'], 0.2),
               false_pace=near(r, kind.get('false_pace', 0.32), 0.2))
    return {**own, **more}


def bend(seconds, start, *points):
    """A curve of a muscle that moves slowly: (share of the time, value)."""
    at = np.linspace(0, 1, size(seconds))
    x = np.interp(at, [0, *(p for p, _ in points)], [start, *(v for _, v in points)])
    k = max(3, size(min(0.08, seconds / 12)))
    pad = np.concatenate([np.full(k, x[0]), x, np.full(k, x[-1])])
    return np.convolve(pad, np.hanning(k) / np.hanning(k).sum(), 'same')[k:-k]


def outside(r, x, tail=0.35, near_ground=0.3, bright=10500):
    """The ground throws it back at once, some walls and the air keep a rest. The high tones have a way through air."""
    y = np.concatenate([x, silence(0.45)])
    y = y + near_ground * lp(np.concatenate([np.zeros(int(r.uniform(0.0022, 0.0045) * SR)), y])[:len(y)], 2400, 1)
    y = in_space(y, open_air(r, 0.6, tail), len(y) / SR)
    return lp(y, bright, 1)


def spoken(r, x, tail=0.35):
    """The same for a throat. Nobody holds his ear to a mouth here: beyond 4 kHz little is left of breath and spittle."""
    return outside(r, lp(x, 4300, 2), tail)


def breath_in(r, seconds, sections, strength=0.007, voice=0.0):
    """Air is dragged in through a throat that is half shut: it whistles nowhere, it scrapes."""
    return -utter(r, seconds, -strength * bend(seconds, 0, (0.3, 0.8), (0.7, 1), (1, 0)), pace=1.2, uneven=0.6, gap=0.16 + 0.05 * voice, false_gap=0.2, sections=sections,
                  jaw=bend(seconds, 0.25, (0.6, 0.55), (1, 0.3)), back=0.7, lips=0.6, throat=0.6, velum=0.25, hiss=14, wet=0.012)


def level(x):
    return x / (np.sqrt(np.mean(x ** 2)) + 1e-12)


def moan(r, kind, seconds, force=0.015, **more):
    """A long breath that sinks. The mouth opens slowly and falls shut, the voice breaks where the breath is too weak."""
    top = r.uniform(0.18, 0.4)
    lungs = force * bend(seconds, 0, (top * 0.5, 0.75), (top, 1), (0.72, r.uniform(0.5, 0.8)), (0.93, 0.25), (1, 0))
    base = body(r, kind, **more)
    base['pace'] = base['pace'] * bend(seconds, r.uniform(0.85, 1.0), (top, r.uniform(1.08, 1.3)), (0.75, r.uniform(0.75, 0.95)), (1, r.uniform(0.5, 0.65)))
    base['uneven'] = base['uneven'] * bend(seconds, 1.1, (r.uniform(0.3, 0.6), r.uniform(0.85, 1.05)), (0.85, 0.8), (1, 0.75))
    jaw = r.uniform(0.4, 1.0)
    args = dict(jaw=bend(seconds, 0.12, (top, jaw), (r.uniform(0.6, 0.8), jaw * 0.75), (1, 0.12)), back=bend(seconds, r.uniform(0.2, 0.8), (0.5, r.uniform(0.2, 0.95)), (1, r.uniform(0.4, 0.9))),
                lips=bend(seconds, 0.15, (top, r.uniform(0.45, 1)), (1, 0.2)), throat=r.uniform(0.25, 0.55), velum=bend(seconds, 0.6, (top, r.uniform(0.05, 0.35)), (1, 0.6)), hiss=r.uniform(0.7, 1.7))
    return utter(r, seconds, lungs, **{**args, **base})


def rattle(r, kind, seconds, force=0.008, wet=0.4, **more):
    """What is left of a breath runs through slime: hardly a voice, single knocks of slack folds."""
    lungs = force * bend(seconds, 0, (0.15, 1), (0.6, 0.75), (0.9, 0.35), (1, 0))
    base = body(r, kind, **more)
    base['pace'] = base['pace'] * bend(seconds, 0.6, (0.4, 0.5), (1, 0.32))
    base['uneven'] = base['uneven'] * 0.8
    return utter(r, seconds, lungs, **{**dict(jaw=bend(seconds, 0.3, (0.5, 0.45), (1, 0.2)), back=0.75, lips=0.45, throat=0.6, velum=0.4, hiss=1.6, wet=wet, flutter=0.35), **base})


def groans(r, v, kind, force, long=(1.7, 2.9), wet=0.35):
    """Four habits in turn: a sinking moan, a breath dragged in and let go, a rattle, and two short ones."""
    habit = v % 4
    if habit == 0:
        return moan(r, kind, r.uniform(*long), near(r, force, 0.2))
    if habit == 1:
        first = level(breath_in(r, r.uniform(0.5, 0.8), kind['sections'])) * 0.35
        second = level(moan(r, kind, r.uniform(*long) * 0.75, near(r, force, 0.2)))
        return mix((len(first) + len(second)) / SR + 0.1, (first, 0, 1), (second, len(first) / SR + r.uniform(-0.03, 0.07), 1))
    if habit == 2:
        x = rattle(r, kind, r.uniform(*long) * 0.8, near(r, force * 0.6, 0.2), wet)
        return x
    one, two = (level(moan(r, kind, r.uniform(0.45, 0.8), near(r, force, 0.25))) for _ in range(2))
    pause = r.uniform(0.12, 0.35)
    return mix((len(one) + len(two)) / SR + pause + 0.05, (one, 0, 1), (two, len(one) / SR + pause, r.uniform(0.5, 0.8)))


@sound('groanMan', variants=10, lufs=-20, end=0.06)
def groan_man(r, v):
    return spoken(r, groans(r, v, MAN, 0.016))


@sound('groanThin', variants=8, lufs=-20, end=0.06)
def groan_thin(r, v):
    return spoken(r, groans(r, v, THIN, 0.013))


@sound('groanSoldier', variants=8, lufs=-20, end=0.06)
def groan_soldier(r, v):
    """Harder, from deeper down, and half of it stays in the collar and the helmet."""
    return spoken(r, lp(groans(r, v, SOLDIER, 0.021, (1.4, 2.4)), 5200, 1))


@sound('groanRunner', variants=8, lufs=-20, end=0.05)
def groan_runner(r, v):
    """He pants, in and out, and the voice cracks on the way out."""
    out, at = silence(3.2), 0.0
    for i in range(r.integers(2, 4)):
        long = r.uniform(0.2, 0.34)
        x = level(breath_in(r, long, 22, 0.011))
        add(out, x, at, 0.45)
        at += long + r.uniform(0.0, 0.05)
        long = r.uniform(0.26, 0.5)
        kind = body(r, RUNNER)
        kind['pace'] = kind['pace'] * bend(long, 0.7, (0.3, r.uniform(1.0, 1.35)), (1, 0.6))
        x = utter(r, long, near(r, 0.024, 0.2) * bend(long, 0, (0.12, 1), (0.6, 0.7), (1, 0)), jaw=bend(long, 0.35, (0.4, 0.8), (1, 0.4)), back=0.35, lips=0.8, throat=0.5, velum=0.1, hiss=1.5, **kind)
        add(out, level(x), at, r.uniform(0.6, 1))
        at += long + r.uniform(0.03, 0.1)
    return spoken(r, out[:size(at)])


@sound('groanSpitter', variants=6, lufs=-20, end=0.05)
def groan_spitter(r, v):
    """Something comes up in his throat and he chokes on it."""
    long = r.uniform(1.2, 2.0)
    kind = body(r, SPITTER)
    lungs = 0.02 * bend(long, 0, (0.12, 0.9), (0.3, 0.45), (0.45, 1), (0.62, 0.4), (0.78, 0.95), (1, 0))
    kind['pace'] = kind['pace'] * bend(long, 0.8, (0.45, 1.15), (1, 0.55))
    x = utter(r, long, lungs, jaw=bend(long, 0.3, (0.5, 0.7), (1, 0.35)), back=bend(long, 0.6, (0.4, 1), (1, 0.8)), lips=0.6, throat=0.45, velum=0.3, wet=0.8, flutter=bend(long, 0.5, (0.5, 0.95), (1, 0.6)), hiss=1.5, **kind)
    return spoken(r, x)


@sound('groanBurster', variants=6, lufs=-20, end=0.06)
def groan_burster(r, v):
    """A belly full of gas: it works its way up through liquid, and the voice drowns in it."""
    long = r.uniform(1.6, 2.6)
    kind = body(r, BURSTER)
    kind['pace'] = kind['pace'] * bend(long, 0.8, (0.6, 1.1), (1, 0.6))
    x = level(utter(r, long, 0.015 * bend(long, 0, (0.2, 0.8), (0.75, 1), (1, 0)), jaw=bend(long, 0.2, (0.7, 0.6), (1, 0.3)), back=0.85, lips=0.4, throat=0.35, velum=0.5, wet=1.2, flutter=0.6, hiss=1, **kind))
    return spoken(r, x + 0.75 * gurgle(r, long, rising=v % 2 == 0))


def gurgle(r, seconds, rising=False, small=5.0, large=24.0):
    """Gas that climbs through thick liquid in a bag of skin: large slow bubbles, one after the other, never a clean tone."""
    pace = lambda t: 26 * (0.35 + (0.9 * t / seconds if rising else 0.5)) * (1.4 if (t * 2.7) % 1 < 0.6 else 0.5)

    def one(_):
        radius = small * (large / small) ** r.uniform()
        x = dsp.bubble(r, radius, r.uniform(0.0, 0.05))
        rough = lp(white(r, len(x) / SR + 0.02), 180, 1)[:len(x)]
        return x * (0.35 + 0.9 * rough / (np.std(rough) + 1e-9)), (radius / large) ** 0.5 * r.uniform(0.25, 1)
    x = dsp.scatter(r, seconds, pace, one, 0.2)[:size(seconds)]
    skin = sum(dsp.resonator(x, near(r, f, 0.15), q) * g for f, q, g in ((95, 2, 1), (190, 2, 1), (410, 2, 0.8), (760, 2, 0.5)))
    return level(fade(lp(x, 1500, 1) * 0.5 + skin, 0.05, 0.12))


@sound('groanBrute', variants=6, lufs=-19, end=0.08, low=24)
def groan_brute(r, v):
    """A chest like a barrel: the false folds beat slower than the voice, and one feels every beat."""
    long = r.uniform(1.6, 2.7)
    kind = body(r, BRUTE)
    kind['pace'] = kind['pace'] * bend(long, 0.85, (0.35, r.uniform(1.0, 1.25)), (1, 0.65))
    x = utter(r, long, near(r, 0.026, 0.15) * bend(long, 0, (0.18, 0.9), (0.5, 1), (0.8, 0.6), (1, 0)), jaw=bend(long, 0.12, (0.4, r.uniform(0.45, 0.9)), (1, 0.12)), back=bend(long, 0.5, (0.5, r.uniform(0.6, 1)), (1, 0.5)), lips=bend(long, 0.3, (0.4, 0.7), (1, 0.3)),
              throat=0.45, velum=0.25, hiss=1, wet=0.15, flutter=0.15 * (v % 2), **kind)
    return spoken(r, x, 0.45)


@sound('groanBoss', variants=6, lufs=-19, end=0.1, low=22)
def groan_boss(r, v):
    long = r.uniform(2.2, 3.4)
    kind = body(r, BOSS)
    kind['pace'] = kind['pace'] * bend(long, 0.9, (0.3, r.uniform(1.0, 1.3)), (1, 0.6))
    x = utter(r, long, near(r, 0.03, 0.12) * bend(long, 0, (0.15, 0.85), (0.5, 1), (0.8, 0.65), (1, 0)), jaw=bend(long, 0.12, (0.45, r.uniform(0.6, 1)), (1, 0.15)), back=bend(long, r.uniform(0.3, 0.6), (0.6, r.uniform(0.7, 1)), (1, 0.4)),
              lips=0.6, throat=0.5, velum=0.2, hiss=1, wet=0.15, **kind)
    return spoken(r, x, 0.6)


@sound('growlHound', variants=7, lufs=-20, end=0.05)
def growl_hound(r, v):
    """A growl through teeth that breaks off and starts again, because half of the throat is missing."""
    long = r.uniform(1.1, 2.1)
    kind = body(r, HOUND)
    gaps = 1 - 0.85 * (wander(r, long, 5) > 1.05)
    gaps = np.convolve(gaps, np.ones(size(0.012)) / size(0.012), 'same')
    kind['pace'] = kind['pace'] * bend(long, 0.85, (0.6, r.uniform(1.0, 1.25)), (1, 0.8))
    x = utter(r, long, near(r, 0.02, 0.15) * gaps * bend(long, 0, (0.15, 0.8), (0.7, 1), (1, 0)), jaw=bend(long, 0.12, (0.6, 0.3), (1, 0.15)), back=0.3, lips=0.75, throat=0.5, velum=0.45, hiss=1.6, wet=0.25, flutter=0.25, **kind)
    return spoken(r, x)


# ---------------------------------------------------------------- when they attack

def snarl(r, kind, seconds, force, top=1.35, wet=0.15, **more):
    """All the breath at once through a throat that is squeezed: it jumps up, tears and is bitten off."""
    own = body(r, kind, **more)
    own['pace'] = own['pace'] * bend(seconds, 0.8, (0.25, near(r, top, 0.1)), (0.7, 1.0), (1, 0.7))
    own['uneven'] = own['uneven'] * r.uniform(0.75, 0.95)
    own['false_gap'] = own['false_gap'] * 0.5
    own['gap'] = own['gap'] * 0.75
    lungs = force * bend(seconds, 0, (0.08, 0.8), (0.3, 1), (0.75, 0.8), (1, 0))
    jaw = r.uniform(0.7, 1.0)
    return utter(r, seconds, lungs, **{**dict(jaw=bend(seconds, 0.3, (0.3, jaw), (0.8, jaw), (0.97, 0.05), (1, 0)), back=bend(seconds, 0.6, (0.4, r.uniform(0.2, 0.5)), (1, 0.6)), lips=bend(seconds, 0.5, (0.3, 1), (1, 0.3)),
                                              throat=0.6, velum=0.12, hiss=1.8, wet=wet), **own})


@sound('snarlMan', variants=8, lufs=-17, end=0.04)
def snarl_man(r, v):
    kind = MAN if v % 2 else SOLDIER
    return spoken(r, snarl(r, kind, r.uniform(0.55, 0.95), near(r, 0.036)))


@sound('snarlThin', variants=6, lufs=-17, end=0.04)
def snarl_thin(r, v):
    return spoken(r, snarl(r, THIN, r.uniform(0.5, 0.85), near(r, 0.034), 1.5))


@sound('snarlRunner', variants=6, lufs=-17, end=0.04)
def snarl_runner(r, v):
    """A shriek that his folds cannot hold."""
    return spoken(r, snarl(r, RUNNER, r.uniform(0.45, 0.8), near(r, 0.042), r.uniform(1.5, 2.0), uneven=r.uniform(0.42, 0.6)))


@sound('bellowBrute', variants=5, lufs=-15, end=0.08, low=24)
def bellow_brute(r, v):
    """He lowers his head and comes."""
    long = r.uniform(1.2, 1.8)
    x = level(snarl(r, BRUTE, long, near(r, 0.05), 1.55))
    return spoken(r, dsp.drive(x * 0.45, 1.4), 0.6)


@sound('roarBoss', variants=4, lufs=-12, end=0.15, low=22)
def roar_boss(r, v):
    """It begins in the chest, opens and does not end: two throats of flesh that never agree, and the land answers."""
    long = r.uniform(2.7, 3.5)
    layers = []
    for part, (longer, faster) in enumerate(((1, 1), (0.8, 1.5))):
        kind = body(r, BOSS)
        kind['sections'], kind['pace'] = int(kind['sections'] * longer), kind['pace'] * faster * bend(long, 0.7, (0.22, 1.25), (0.5, r.uniform(1.45, 1.8)), (0.8, 1.1), (1, 0.6))
        kind['uneven'] = r.uniform(0.6, 0.75)
        lungs = near(r, 0.06, 0.08) * bend(long, 0, (0.1, 0.5), (0.28, 1), (0.7, 0.9), (0.9, 0.4), (1, 0))
        layers.append(level(utter(r, long, lungs, jaw=bend(long, 0.1, (0.28, 0.8), (0.6, 1.1), (0.85, 0.6), (1, 0.1)), back=bend(long, 0.9, (0.3, 0.5), (0.7, 0.3), (1, 0.8)), lips=bend(long, 0.3, (0.3, 1), (1, 0.4)),
                                  throat=0.55, velum=0.1, hiss=1.5, wet=0.2, **kind)))
    x = layers[0] + 0.55 * layers[1]
    return in_space(spoken(r, dsp.drive(x * 0.4, 1.8), 0.6), open_air(r, 2.4, 1.0, t60=2.6))


@sound('callBoss', variants=3, lufs=-15, end=0.15, low=22)
def call_boss(r, v):
    """Long and hollow, with closed lips at first: what lies below has to hear it."""
    long = r.uniform(2.8, 3.6)
    kind = body(r, BOSS, false_gap=0.14, uneven=0.86)
    kind['pace'] = kind['pace'] * 1.25 * bend(long, 0.8, (0.35, 1.0), (0.65, r.uniform(1.25, 1.45)), (1, 0.85))
    x = level(utter(r, long, 0.032 * bend(long, 0, (0.2, 0.8), (0.6, 1), (0.9, 0.5), (1, 0)), jaw=bend(long, 0.05, (0.35, 0.15), (0.65, 0.8), (1, 0.1)), back=0.9, lips=bend(long, 0.05, (0.35, 0.2), (0.65, 0.7), (1, 0.1)),
                    throat=0.3, velum=bend(long, 0.7, (0.6, 0.2), (1, 0.6)), hiss=1, **kind))
    return in_space(spoken(r, x, 0.6), open_air(r, 2.4, 1.0, t60=2.8))


def bark(r, seconds, force, high, uneven=0.6):
    kind = body(r, HOUND, uneven=uneven, false_gap=0.12)
    kind['pace'] = bend(seconds, 1.3, (0.3, high), (1, 1.1))
    return level(utter(r, seconds, force * bend(seconds, 0, (0.1, 1), (0.55, 0.8), (1, 0)), jaw=bend(seconds, 0.1, (0.4, 1), (1, 0.1)), back=0.35, lips=0.9, throat=0.4, velum=0.1, hiss=2, wet=0.2, **kind))


@sound('barkHound', variants=6, lufs=-16, end=0.05)
def bark_hound(r, v):
    """It has smelled somebody and calls the others, with what is left: barks that crack, and every second time a howl that falls apart."""
    out, at = silence(4.2), 0.0
    for i in range(r.integers(2, 4)):
        long = r.uniform(0.17, 0.27)
        x = bark(r, long, near(r, 0.042), r.uniform(2.0, 2.9), r.uniform(0.5, 0.75))
        add(out, x, at, r.uniform(0.65, 1))
        at += long + r.uniform(0.09, 0.24)
    if v % 2 == 0:
        long = r.uniform(1.1, 1.7)
        kind = body(r, HOUND, false_gap=0.3, uneven=bend(long, 0.95, (0.45, 0.85), (0.6, 0.55), (1, 0.45)))
        kind['pace'] = bend(long, 1.6, (0.25, r.uniform(2.7, 3.2)), (0.6, r.uniform(2.3, 2.8)), (1, 1.2))
        x = utter(r, long, 0.026 * bend(long, 0, (0.12, 1), (0.7, 0.8), (1, 0)), jaw=bend(long, 0.6, (0.3, 0.4), (1, 0.2)), back=0.8, lips=bend(long, 0.7, (0.3, 0.35), (1, 0.3)), throat=0.2, velum=0.15, hiss=2, wet=0.1, **kind)
        add(out, level(x), at, 0.7)
    else:
        long = r.uniform(0.7, 1.1)
        x = utter(r, long, 0.022 * bend(long, 0, (0.15, 1), (1, 0)), jaw=0.2, back=0.3, lips=0.8, throat=0.5, velum=0.45, hiss=1.8, wet=0.3, flutter=0.2, **body(r, HOUND))
        add(out, level(x), at, 0.6)
    return spoken(r, out[:size(at + long + 0.05)], 0.5)


# ---------------------------------------------------------------- rising, falling, turning

@sound('gaspRise', variants=6, lufs=-19, end=0.05)
def gasp_rise(r, v):
    """The first breath of somebody who had none any more, and what it turns into."""
    long = r.uniform(0.7, 1.1)
    first = level(breath_in(r, long, 25, 0.015, 0.5)) * bend(long, 0.2, (0.8, 1), (1, 0.7))
    kind = (MAN, SOLDIER, THIN)[v % 3]
    second = level(moan(r, kind, r.uniform(0.9, 1.5), near(r, 0.02)))
    return spoken(r, mix(long + len(second) / SR + 0.1, (first, 0, 0.6), (second, long + r.uniform(0, 0.08), 0.9)))


@sound('chokeInfected', variants=5, lufs=-19, end=0.05)
def choke_infected(r, v):
    """Bitten: he cannot get air, it catches three or four times, then the voice sinks and is not his any more."""
    out, at = silence(4), 0.0
    for i in range(r.integers(3, 5)):
        long = r.uniform(0.14, 0.26)
        kind = body(r, MAN, gap=0.02, uneven=0.7)
        kind['pace'] = kind['pace'] * r.uniform(1.4, 1.9) * bend(long, 1.1, (1, 0.8))
        x = utter(r, long, near(r, 0.03) * bend(long, 0, (0.15, 1), (0.5, 0.35), (1, 0)), jaw=0.55, back=0.8, lips=0.6, throat=bend(long, 0.9, (0.4, 0.5), (1, 0.95)), velum=0.2, hiss=2.2, wet=0.5, flutter=0.4, **kind)
        add(out, level(x), at, r.uniform(0.5, 1) * (1 - 0.1 * i))
        at += long + r.uniform(0.07, 0.22)
        if i == 1:
            x = breath_in(r, 0.3, 25, 0.012)
            add(out, level(x), at, 0.4)
            at += 0.32
    long = r.uniform(1.0, 1.5)
    add(out, level(rattle(r, SOLDIER, long, 0.011, 0.5)), at, 0.75)
    return spoken(r, out[:size(at + long + 0.05)])


@sound('sighSlump', variants=5, lufs=-20, end=0.05)
def sigh_slump(r, v):
    """His legs give way: what air he had is pressed out, and the limbs follow one after the other."""
    long = r.uniform(0.7, 1.1)
    kind = body(r, (MAN, SOLDIER, THIN)[v % 3])
    kind['gap'] = bend(long, 0.05, (0.5, 0.12), (1, 0.3))
    kind['pace'] = kind['pace'] * bend(long, 1.1, (0.4, 0.75), (1, 0.4))
    x = level(utter(r, long, 0.017 * bend(long, 0, (0.08, 1), (0.5, 0.5), (1, 0)), jaw=bend(long, 0.6, (1, 0.3)), back=0.6, lips=0.6, throat=0.3, velum=0.3, hiss=2.5, wet=0.2, **kind))
    out = mix(long + 0.7, (x, 0, 0.8))
    at = r.uniform(0.12, 0.2)
    for gain in (0.9, 1.3, 0.5, 0.3):
        t = times(0.3)
        soft = np.sin(2 * np.pi * np.cumsum(48 + near(r, 60, 0.3) * np.exp(-t / 0.03)) / SR) * np.exp(-t / 0.05) * np.minimum(1, t / 0.004)
        add(out, soft * 2.2 + level(lp(white(r, 0.3), 700, 2)) * np.exp(-t / 0.028) * 0.8, at, gain)
        at += r.uniform(0.09, 0.2)
    cloth = level(dsp.bp(white(r, 0.6), 700, 5200, 1) * np.abs(wander(r, 0.6, 26))) * bend(0.6, 0, (0.25, 1), (1, 0))
    return spoken(r, add(out, cloth, 0.08, 0.14))


# ---------------------------------------------------------------- far away, many of them

def crowd(r, voices, seconds, thick, dull):
    """A round of `seconds` in which voices of all kinds lie over each other, each at its own place left and right and far off."""
    kinds = ((MAN, 0.016), (THIN, 0.013), (SOLDIER, 0.021), (MAN, 0.02))
    own = [level(groans(r, int(r.integers(0, 4)), *kinds[i % 4], (1.8, 3.2))) for i in range(voices)]
    n = size(seconds)
    left, right = np.zeros(n), np.zeros(n)
    count = int(voices * thick)
    for i in range(count):
        x = own[i % voices]
        # The same throat again is another one when it is longer or shorter.
        k = r.uniform(0.84, 1.16)
        x = np.interp(np.arange(0, len(x) - 1, k), np.arange(len(x)), x)
        x = lp(x, dull * r.uniform(0.6, 1.4), 1) * np.exp(r.normal(-0.4, 0.5))
        # Spread evenly, or there would be a hole that comes again in every round.
        at, side = int((i + r.uniform()) / count * n), r.uniform(-1, 1)
        for target, gain, lag in ((left, np.sqrt((1 - 0.8 * side) / 2), max(0.0, side)), (right, np.sqrt((1 + 0.8 * side) / 2), max(0.0, -side))):
            where = (at + int(lag * 0.0006 * SR) + np.arange(len(x))) % n
            np.add.at(target, where, x * gain)
    # The land between them and the ear: a long soft answer, different on both sides, and a ring has no end.
    out = []
    for x in (left, right):
        answer = open_air(r, 2.2, 1.6, ((0.09, 0.3), (0.21, 0.28), (0.34, 0.24), (0.52, 0.2), (0.8, 0.15)), 2.4)
        answer[0] = 0.45
        ring = np.fft.irfft(np.fft.rfft(x) * np.fft.rfft(answer, n), n)
        spectrum = np.fft.rfft(ring)
        f = np.fft.rfftfreq(n, 1 / SR)
        out.append(np.fft.irfft(spectrum / np.sqrt(1 + (f / dull) ** 2.4) / np.sqrt(1 + (70 / np.maximum(f, 1)) ** 4), n))
    return np.stack(out, -1)


@sound('crowdFew', lufs=-24, loop=True)
def crowd_few(r, v):
    """Ten or twenty beyond the hill: one can still tell them apart."""
    return crowd(r, 20, 22, 2.4, 1700)


@sound('crowdMany', lufs=-22, loop=True)
def crowd_many(r, v):
    """Hundreds: it swells and sinks like a sea, and nobody can be told from the others."""
    x = crowd(r, 26, 20, 9, 1150)
    n = len(x)
    # Slow waves that fit into the round.
    t = np.arange(n) / n
    swell = 1 + 0.16 * np.sin(2 * np.pi * (3 * t + 0.1)) + 0.1 * np.sin(2 * np.pi * (7 * t + 0.6)) + 0.07 * np.sin(2 * np.pi * (11 * t + 0.3))
    return x * swell[:, None]
