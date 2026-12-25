"""What the dead who walk again do to flesh, metal and earth: teeth, claws, slime, acid, gas, fists, and graves that open.
Their throats are in horde.py."""
import numpy as np

import dsp
from dsp import SR, add, bp, crackle, lp, mix, resonator, scatter, silence, size, struck, times, wander, white
from horde import bend, body, gurgle, level, near, outside, snarl
from registry import sound


def thud(r, high, low, long, sweep=0.03, attack=0.003):
    """Something heavy gives way: its tone sinks at once."""
    t = times(long * 7)
    pitch = low + (high - low) * np.exp(-t / sweep)
    return np.sin(2 * np.pi * np.cumsum(pitch) / SR + r.uniform(0, 0.6)) * np.exp(-t / long) * np.minimum(1, t / attack)


def puff(r, low, high, long, attack=0.0006):
    x = level(bp(white(r, long * 6 + 0.02), low, high, 1))
    t = times(long * 6 + 0.02)
    return x * np.exp(-t / long) * np.minimum(1, t / attack)


def rip(r, seconds, rate, low=900, high=6500, rough=0.0012):
    """Threads give way one after the other, more and more of them at once."""
    x = crackle(r, seconds, rate * bend(seconds, 0.3, (0.6, 1), (1, 0.4)), low, high, rough, 0.9)
    return level(x) * bend(seconds, 0.4, (0.15, 1), (0.7, 0.8), (1, 0))


def slap(r, long, pitch=700):
    """Wet flesh on something: the slap, and the skin of water that lets go."""
    out = silence(0.4)
    add(out, puff(r, 180, pitch * 3, long), 0, 0.8)
    for _ in range(int(r.integers(8, 18))):
        k = r.uniform(0.003, 0.011)
        t = times(k * 4)
        f = pitch * r.uniform(0.5, 1.7)
        rough = lp(white(r, k * 4 + 0.02), 400, 1)[:len(t)]
        add(out, np.sin(2 * np.pi * (f * t + f * 1.6 * t * t)) * np.exp(-t / k) * (0.3 + rough / (np.std(rough) + 1e-9)) * np.minimum(1, t / 0.0008), r.uniform(0, 0.22) ** 1.3, r.uniform(0.1, 0.5))
    return out


def fizz(r, seconds, rate, low=2200, high=12000):
    """Tiny bubbles that burst at the surface, thousands of them, and the steam between them. Never an even hiss."""
    x = level(crackle(r, seconds, rate, low, high, 0.00035, 1.1))
    steam = level(bp(white(r, seconds), 1800, 8500, 1)) * np.clip(0.55 + 0.35 * wander(r, seconds, 9) + 0.2 * wander(r, seconds, 31), 0.05, 2)
    return x + 0.35 * steam


def crumbs(r, seconds, rate, low=500, high=3800, heavy=0.0022):
    """Soil and small stones that fall and roll."""
    def one(_):
        k = heavy * np.exp(r.normal(0, 0.5))
        weight = r.uniform() ** 2
        return puff(r, low * (1.3 - 0.8 * weight), high * (1.2 - 0.7 * weight), k * (1 + 2 * weight), 0.0002), 0.15 + weight
    return scatter(r, seconds, rate, one, 0.06)


def chunk(r, size_=1.0):
    """A piece of concrete or a clod with stones lands and turns over once."""
    out, at, gain = silence(0.7), 0.0, 1.0
    for _ in range(r.integers(2, 4)):
        p = near(r, 1 / size_ ** 0.5, 0.15)
        add(out, struck(r, 0.16, 'wood', 210 * p, 26, 0.6, 0.0012, 0.8, 0.08), at, 0.8 * gain)
        add(out, thud(r, 150 * p, 70 * p, 0.03, 0.012), at, 0.9 * gain)
        add(out, puff(r, 350, 3200, 0.008), at, 0.3 * gain)
        at += r.uniform(0.08, 0.17)
        gain *= r.uniform(0.35, 0.6)
    return out


# ---------------------------------------------------------------- teeth and claws

@sound('biteFlesh', variants=8, lufs=-18, end=0.03)
def bite_flesh(r, v):
    """The jaws shut, the cloth tears, and he does not let go."""
    long = r.uniform(0.28, 0.45)
    out = silence(long + 0.35)
    for i in range(3):
        base = r.uniform(1500, 2700)
        tooth = dsp.modes(0.03, base * np.array([1, 1.62, 2.4, 3.3]), np.array([0.012, 0.009, 0.006, 0.004]), [1, 0.7, 0.45, 0.3], r.uniform(0, 6.28, 4))
        add(out, tooth * np.minimum(1, times(0.03) / 0.0002), i * r.uniform(0.001, 0.005), 0.35)
    add(out, thud(r, 190, 85, 0.028, 0.012), 0.002, 0.8)
    add(out, slap(r, 0.018, r.uniform(500, 800)), 0.004, 0.75)
    pulls = 1 + v % 3
    for i in range(pulls):
        at = 0.05 + i * long / pulls
        add(out, rip(r, long / pulls * 0.9, r.uniform(260, 520), 800, 5600), at, 0.24)
        add(out, slap(r, 0.02, r.uniform(380, 620)), at + r.uniform(0.03, 0.08), 0.5)
    # What stretches before it tears: low, rough, wet.
    pull = level(bp(white(r, long), 160, 900, 1) * np.abs(wander(r, long, 45)) ** 1.5) * bend(long, 0, (0.5, 1), (1, 0))
    add(out, pull, 0.05, 0.3)
    return outside(r, out, 0.25)


@sound('clawMetal', variants=7, lufs=-20, end=0.03)
def claw_metal(r, v):
    """Fists and nails on the side of a tank: dull blows, and what slides down after them."""
    out, at = silence(1.0), 0.0
    for _ in range(r.integers(1, 4)):
        base = r.uniform(130, 230)
        add(out, struck(r, 0.35, 'tank', base, 40, 0.45, 0.0035, 0.1), at, r.uniform(0.6, 1))
        add(out, thud(r, 130, 70, 0.035), at, 0.7)
        add(out, slap(r, 0.01, 600), at, 0.2)
        at += r.uniform(0.1, 0.24)
    long = r.uniform(0.25, 0.5)
    # Nails stick and slip, each at its own pace, and the sheet takes only what fits to it.
    nails = np.zeros(size(long))
    for _ in range(4):
        beat = np.cumsum(r.uniform(90, 260) * (1 + 0.35 * wander(r, long, 14))) / SR
        nails += np.diff(np.floor(beat), prepend=0) * np.exp(r.normal(0, 0.4, len(beat))) * bend(long, 0, (r.uniform(0.1, 0.4), 1), (1, 0))
    nails = nails + 0.02 * white(r, long) * bend(long, 0, (0.3, 1), (1, 0))
    sheet = sum(resonator(nails, f * near(r, 1, 0.1), 12) * g for f, g in ((620, 1), (1180, 0.9), (1740, 0.8), (2650, 0.6), (3900, 0.4), (5400, 0.25)))
    add(out, level(sheet) * bend(long, 0, (0.2, 1), (1, 0)), at * r.uniform(0.3, 0.8), 0.16)
    return outside(r, out, 0.3)


# ---------------------------------------------------------------- spit, acid, gas

@sound('spitOut', variants=6, lufs=-17, end=0.03)
def spit_out(r, v):
    """The last knock of what comes up, and then all of it at once through the teeth. The picture does not wait for a throat to be cleared."""
    from throat import utter
    from horde import SPITTER
    long = r.uniform(0.09, 0.14)
    kind = body(r, SPITTER)
    kind['pace'] = kind['pace'] * bend(long, 0.9, (1, 1.5))
    up = level(utter(r, long, 0.03 * bend(long, 0, (0.3, 0.7), (0.85, 1), (1, 0)), jaw=0.4, back=1, lips=0.5, throat=0.5, velum=0.3, wet=1.2, flutter=bend(long, 0.4, (0.8, 0.95), (1, 0.9)), hiss=2.5, **kind))
    out = silence(long + 0.5)
    add(out, up, 0, 0.55)
    burst = 0.13
    air = level(dsp.paint(r, burst, lambda t, f: dsp.band(f, 500 - 1500 * t, 5200 - 14000 * t, 1.5), 512)) * bend(burst, 0, (0.08, 1), (0.4, 0.6), (1, 0))
    lips = 1 + 0.8 * np.sign(np.sin(2 * np.pi * np.cumsum(62 * (1 + 0.3 * wander(r, burst, 30))) / SR))
    add(out, air * lips, long, 1.2)
    add(out, slap(r, 0.016, 650), long + 0.01, 0.9)
    add(out, crumbs(r, 0.3, 55, 900, 5200, 0.0012), long + 0.05, 0.25)
    return outside(r, out, 0.25)


@sound('spitFly', variants=5, lufs=-22, end=0.04)
def spit_fly(r, v):
    """A lump of slime that wobbles through the air and loses drops."""
    long = r.uniform(0.42, 0.62)
    wobble = 0.6 + 0.4 * np.sin(2 * np.pi * np.cumsum(r.uniform(16, 24) * (1 + 0.25 * wander(r, long, 9))) / SR)
    top = r.uniform(0.35, 0.55)
    x = level(dsp.paint(r, long, lambda t, f: dsp.band(f, 260, 750 + 900 * np.exp(-((t / long - top) / 0.28) ** 2), 1.3))) * wobble * bend(long, 0, (top, 1), (1, 0))
    drops = scatter(r, long, 26, lambda _: (puff(r, 700, 3600, 0.004, 0.0008), r.uniform(0.2, 1)), 0.05)
    return outside(r, mix(long + 0.1, (x, 0, 1), (drops, 0, 0.35)), 0.2)


@sound('acidHit', variants=6, lufs=-18, end=0.08)
def acid_hit(r, v):
    """Slime slaps down, runs apart, and what it lies on begins to boil."""
    long = r.uniform(1.3, 1.9)
    out = silence(long + 0.2)
    add(out, slap(r, 0.03, r.uniform(420, 640)), 0, 1.6)
    add(out, thud(r, 170, 80, 0.035), 0, 0.9)
    add(out, crumbs(r, 0.35, 70, 900, 5600, 0.0013), 0.03, 0.4)
    add(out, fizz(r, long, 2600 * np.exp(-times(long) / 0.55) + 160) * bend(long, 0, (0.07, 1), (0.35, 0.55), (0.8, 0.14), (1, 0)), 0.02, 0.3)
    add(out, gurgle(r, long * 0.7, small=2.5, large=8) * bend(long * 0.7, 0, (0.15, 1), (1, 0)), 0.08, 0.2)
    return outside(r, out, 0.25)


@sound('acidMetal', variants=5, lufs=-20, end=0.08)
def acid_metal(r, v):
    """Acid on armour: a sizzle that the plate answers, and ticks where it bends."""
    long = r.uniform(1.4, 2.1)
    x = fizz(r, long, 1500 * np.exp(-times(long) / 0.8) + 260, 1700, 11000)
    base = r.uniform(540, 760)
    plate = sum(resonator(x, base * k * near(r, 1, 0.03), 22) * g for k, g in ((1, 0.9), (1.71, 1), (2.6, 0.8), (3.9, 0.6), (5.8, 0.4)))
    out = (x * 0.8 + level(plate) * 0.55) * bend(long, 0, (0.06, 1), (0.4, 0.6), (1, 0))
    for _ in range(r.integers(2, 5)):
        add(out, struck(r, 0.12, 'plate', r.uniform(900, 1700), 22, 0.12, 0.0003, 0.2), r.uniform(0.15, long - 0.2), r.uniform(0.4, 1.1))
    return outside(r, out, 0.25)


@sound('acidPool', lufs=-24, loop=True)
def acid_pool(r, v):
    """Acid that lies on the ground and eats: thick bubbles that rise, open and spit, over a fine boiling."""
    long, over = 12.0, 0.6
    n = long + over
    x = fizz(r, n, 260 * np.clip(1 + 0.6 * wander(r, n, 1.2), 0.2, 3)) * 0.3
    mud = gurgle(r, n, small=3, large=13)
    pops = scatter(r, n - 0.2, 5.5, lambda _: (slap(r, 0.006, r.uniform(500, 1100)), r.uniform(0.2, 1) ** 2), 0.2)[:size(n)]
    return dsp.loop(x + 0.55 * mud + 0.6 * level(pops), over)


@sound('gasHiss', lufs=-24, loop=True)
def gas_hiss(r, v):
    """Gas that creeps over the ground and still comes out of what is left: soft, in slow breaths, with small leaks that open and close."""
    long, over = 14.0, 1.0
    n = long + over
    low = 380 * np.exp(0.35 * wander(r, n, 0.7))
    high = 2300 * np.exp(0.4 * wander(r, n, 0.9))
    t = times(n)
    soft = level(dsp.paint(r, n, lambda at, f: dsp.band(f, np.interp(at, t, low), np.interp(at, t, high), 1.2))) * np.clip(1 + 0.35 * wander(r, n, 0.8), 0.2, 2)

    def leak(_):
        k = r.uniform(0.25, 0.9)
        x = level(bp(white(r, k), r.uniform(1300, 2600), r.uniform(4200, 7500), 1)) * (1 + 0.3 * wander(r, k, 40))
        return x * bend(k, 0, (0.25, 1), (0.6, 0.7), (1, 0)), r.uniform(0.15, 0.6)
    return dsp.loop(soft + 0.7 * scatter(r, n - 1, 1.5, leak, 1.0)[:size(n)], over)


@sound('burstBody', variants=5, lufs=-13, end=0.1, low=24)
def burst_body(r, v):
    """The skin is stretched, creaks, and gives way: a wet blow of gas, and everything that was in him comes down again."""
    out = silence(2.4)
    creak = 0.035
    add(out, rip(r, creak, 420, 400, 2600, 0.002) * bend(creak, 0.1, (1, 1)), 0, 0.22)
    at = creak
    t = times(0.5)
    add(out, np.sin(2 * np.pi * np.cumsum(38 + 85 * np.exp(-t / 0.045)) / SR) * np.exp(-t / 0.12) * np.minimum(1, t / 0.002), at, 2.6)
    add(out, puff(r, 70, 900, 0.07, 0.001), at, 1.1)
    add(out, slap(r, 0.035, 420), at, 2.0)
    add(out, rip(r, 0.22, 900, 700, 5200), at + 0.004, 0.5)
    gas = level(dsp.paint(r, 1.1, lambda s, f: dsp.band(f, 240, 900 + 4200 * np.exp(-s / 0.18), 1.2))) * bend(1.1, 0, (0.03, 1), (0.25, 0.5), (1, 0))
    add(out, gas, at + 0.01, 0.7)
    # Shreds and drops, the light ones last.
    fall = scatter(r, 1.3, lambda s: 46 * np.exp(-((s - 0.42) / 0.33) ** 2), lambda s: (slap(r, r.uniform(0.004, 0.014), r.uniform(420, 1300)), r.uniform(0.1, 1) ** 2), 0.4)
    add(out, fall, at + 0.15, 0.9)
    add(out, gurgle(r, 0.9, small=3, large=14) * bend(0.9, 0, (0.3, 1), (1, 0)), at + 0.15, 0.3)
    return outside(r, out, 0.7)


# ---------------------------------------------------------------- helmet and vest

@sound('vestClank', variants=8, lufs=-18, end=0.03)
def vest_clank(r, v):
    """A bullet on a plate that somebody wears: hard and dull, the body behind it takes the ring away. Sometimes it goes on."""
    base = r.uniform(420, 680)
    out = silence(0.55)
    add(out, struck(r, 0.3, 'plate', base, 34, 0.09, 0.0004, 0.5), 0, 1)
    add(out, puff(r, 1200, 9000, 0.0022, 0.0001), 0, 0.5)
    add(out, thud(r, 210, 95, 0.026, 0.012), 0.001, 0.9)
    cloth = level(bp(white(r, 0.12), 1200, 6000, 1)) * bend(0.12, 1, (0.4, 0.4), (1, 0))
    add(out, cloth, 0.004, 0.13)
    if v % 3 == 0:
        long = r.uniform(0.22, 0.4)
        t = times(long)
        # The bullet turns over in flight: what one hears is torn air that sinks, with no clean tone in it.
        f = r.uniform(2600, 3600) * np.exp(-t / r.uniform(0.35, 0.6))
        side = level(lp(white(r, long), 160, 1))
        whirr = np.sin(2 * np.pi * np.cumsum(f * (1 + 0.035 * side)) / SR) * (0.6 + 0.4 * np.sin(2 * np.pi * np.cumsum(np.full(len(t), r.uniform(70, 120))) / SR))
        add(out, whirr * np.exp(-t / 0.09) * np.minimum(1, t / 0.004), 0.004, 0.16)
    return outside(r, out, 0.3)


@sound('vestBreak', variants=5, lufs=-16, end=0.05)
def vest_break(r, v):
    """The plate cracks, the straps tear, and the pieces fall on the ground."""
    out = silence(1.5)
    add(out, struck(r, 0.4, 'plate', r.uniform(380, 520), 40, 0.16, 0.0003, 0.6), 0, 1)
    add(out, puff(r, 500, 8000, 0.007, 0.0001), 0, 0.9)
    add(out, thud(r, 200, 80, 0.04), 0.001, 1)
    add(out, rip(r, 0.2, 700, 900, 6500), 0.03, 0.3)
    at = 0.3
    for _ in range(r.integers(4, 8)):
        kind, base = (('plate', r.uniform(700, 1500)) if r.uniform() < 0.45 else ('glass', r.uniform(900, 1800)))
        add(out, struck(r, 0.2, kind, base, 20, 0.13, 0.0008, 0.35), at, r.uniform(0.15, 0.6))
        add(out, puff(r, 200, 1400, 0.012), at, 0.25)
        at += r.exponential(0.075) + 0.02
        if at > 1.1:
            break
    return outside(r, out, 0.35)


# ---------------------------------------------------------------- those with special strength

@sound('leapRunner', variants=5, lufs=-18, end=0.04)
def leap_runner(r, v):
    """He pushes himself off with all four and shrieks, his rags flap."""
    from horde import RUNNER
    long = r.uniform(0.55, 0.8)
    out = silence(1.1)
    add(out, puff(r, 90, 1400, 0.02, 0.002), 0, 0.8)
    add(out, crumbs(r, 0.25, 90), 0.01, 0.5)
    voice = level(snarl(r, RUNNER, long, near(r, 0.042), r.uniform(1.7, 2.1), uneven=r.uniform(0.45, 0.62)))
    add(out, voice, 0.03, 0.75)
    flap = 0.5 + 0.5 * np.sin(2 * np.pi * np.cumsum(17 * (1 + 0.3 * wander(r, 0.8, 8))) / SR)
    rags = level(bp(white(r, 0.8), 350, 3600, 1) * flap ** 3) * bend(0.8, 0, (0.3, 1), (1, 0))
    return outside(r, add(out, rags, 0.06, 0.16), 0.3)


@sound('landRunner', variants=5, lufs=-19, end=0.04)
def land_runner(r, v):
    from horde import RUNNER
    out, at = silence(0.9), 0.0
    for gain in (1, near(r, 0.8), 0.45, 0.3):
        add(out, thud(r, 170, 75, 0.035, 0.015), at, 0.9 * gain)
        add(out, puff(r, 160, 2400, 0.014, 0.001), at, 0.5 * gain)
        add(out, crumbs(r, 0.12, 80), at, 0.4 * gain)
        at += r.uniform(0.02, 0.09)
    long = r.uniform(0.2, 0.32)
    add(out, level(snarl(r, RUNNER, long, near(r, 0.026), 1.05)), 0.04, 0.45)
    return outside(r, out, 0.25)


def weight(r, deep, power=1.0):
    """The land gives way under tons: a blow that is felt more than heard, and what it loosens."""
    out = silence(1.0)
    add(out, thud(r, 105, deep, 0.09 * power, 0.03, 0.004), 0, 1.5)
    add(out, puff(r, 60, 520, 0.05 * power, 0.002), 0, 1.1)
    # Small loudspeakers know nothing below 150 Hz: the ear hears the weight from what breaks on top of it.
    add(out, puff(r, 260, 2400, 0.022 * power, 0.0008), 0, 1)
    return out


@sound('stepBrute', variants=6, lufs=-17, end=0.05, low=24)
def step_brute(r, v):
    """One foot of somebody as heavy as a car, and the armour that he drags with him."""
    out = weight(r, r.uniform(38, 48))
    add(out, crumbs(r, 0.3, 90, 400, 3200, 0.003), 0.01, 1)
    for _ in range(r.integers(1, 4)):
        add(out, struck(r, 0.18, 'tank', r.uniform(260, 480), 24, 0.35, 0.002, 0.1), r.uniform(0.01, 0.14), r.uniform(0.1, 0.3))
    return outside(r, out, 0.45)


@sound('smashGround', variants=6, lufs=-12, end=0.1, low=24)
def smash_ground(r, v):
    """Both fists: what is hit cracks, and lies around in pieces afterwards."""
    out = silence(1.9)
    add(out, weight(r, r.uniform(30, 38), 1.7), 0, 1.25)
    add(out, struck(r, 0.4, 'wood', r.uniform(95, 140), 40, 1.1, 0.0009, 1.0, 0.1), 0, 1.6)
    cracks = crackle(r, 0.3, 900 * np.exp(-times(0.3) / 0.07), 350, 5200, 0.0016, 1.2)
    add(out, level(cracks) * np.exp(-times(0.3) / 0.09), 0.003, 1.5)
    for _ in range(r.integers(4, 8)):
        add(out, chunk(r, r.uniform(0.4, 1.6)), 0.22 + min(0.8, r.exponential(0.2)), r.uniform(0.3, 1.1))
    add(out, crumbs(r, 1.1, lambda s: 90 * np.exp(-s / 0.4) + 6), 0.12, 1)
    return outside(r, out, 0.8)


@sound('heaveThrow', variants=5, lufs=-15, end=0.08, low=24)
def heave_throw(r, v):
    """He tears something heavy off the ground and hurls it: the load groans, the soil lets go, the air makes way."""
    from horde import BRUTE
    out = silence(1.9)
    long = r.uniform(0.6, 0.85)
    add(out, level(snarl(r, BRUTE, long, near(r, 0.045), 1.5)), 0, 0.75)
    grate = level(bp(white(r, 0.5), 130, 1500, 1) * np.abs(wander(r, 0.5, 60)) ** 1.4) * bend(0.5, 0, (0.5, 1), (1, 0))
    add(out, grate, 0.05, 0.6)
    add(out, crumbs(r, 0.6, 100, 400, 3400, 0.003), 0.12, 0.7)
    for _ in range(3):
        add(out, struck(r, 0.4, 'tank', r.uniform(120, 260), 40, 0.7, 0.004, 0.05), r.uniform(0.05, 0.45), r.uniform(0.2, 0.5))
    fly = 0.9
    turn = 0.55 + 0.45 * np.sin(2 * np.pi * np.cumsum(5.2 * (1 + 0.2 * wander(r, fly, 3))) / SR)
    air = level(dsp.paint(r, fly, lambda t, f: dsp.band(f, 70, 260 + 700 * np.exp(-((t - 0.3) / 0.22) ** 2), 1.3))) * turn * bend(fly, 0, (0.35, 1), (1, 0))
    add(out, air, 0.12, 0.85)
    return outside(r, out, 0.5)


@sound('heaveLand', variants=4, lufs=-12, end=0.12, low=24)
def heave_land(r, v):
    """Tons come down, turn over once more and lie still."""
    out, at, gain = silence(2.3), 0.0, 1.0
    for _ in range(r.integers(2, 4)):
        add(out, weight(r, r.uniform(32, 42), 1.4 * gain), at, gain)
        add(out, struck(r, 0.7, 'tank', r.uniform(95, 170), 60, 0.9, 0.0025, 0.15), at, 0.9 * gain)
        add(out, struck(r, 0.4, 'wood', r.uniform(110, 170), 36, 0.9, 0.001, 0.8, 0.1), at + 0.004, 0.8 * gain)
        add(out, crumbs(r, 0.5, 70 * gain), at + 0.03, 0.5)
        at += r.uniform(0.28, 0.45)
        gain *= r.uniform(0.35, 0.55)
    for _ in range(r.integers(3, 6)):
        add(out, chunk(r, r.uniform(0.4, 1.3)), 0.2 + min(0.9, r.exponential(0.3)), r.uniform(0.3, 1))
    return outside(r, out, 0.8)


# ---------------------------------------------------------------- graves

def root(r):
    """A root is stretched, creaks and snaps, half swallowed by the soil."""
    long = r.uniform(0.08, 0.2)
    out = silence(long + 0.12)
    creak = np.diff(np.floor(np.cumsum(np.linspace(r.uniform(50, 90), r.uniform(160, 300), size(long)) * (1 + 0.3 * wander(r, long, 25))) / SR), prepend=0) * bend(long, 0.2, (1, 1))
    add(out, level(sum(resonator(creak, f * near(r, 1, 0.15), 6) for f in (340, 720, 1250))), 0, 0.28)
    add(out, struck(r, 0.1, 'wood', r.uniform(260, 460), 20, 0.5, 0.0004, 0.9, 0.1), long, 1)
    return out


@sound('graveOpen', variants=7, lufs=-17, end=0.08, low=24)
def grave_open(r, v):
    """Somebody comes up from below: the ground lifts, tears, roots break, clods roll off, crumbs run back into the hole."""
    long = r.uniform(1.5, 2.1)
    out = silence(long + 0.5)
    deep = level(lp(white(r, long), 130, 2)) * np.clip(0.4 + 0.8 * wander(r, long, 6), 0, 2) * bend(long, 0, (0.35, 1), (0.7, 0.5), (1, 0))
    add(out, deep, 0, 0.7)
    shear = level(bp(white(r, long), 180, 1700, 1) * np.abs(wander(r, long, 38)) ** 1.6) * bend(long, 0, (0.4, 1), (0.6, 0.7), (1, 0))
    add(out, shear, 0, 0.55)
    for _ in range(r.integers(4, 8)):
        add(out, root(r), r.uniform(0.05, 0.6) * long, r.uniform(0.4, 1.3))
    for _ in range(r.integers(4, 7)):
        clod = mix(0.3, (thud(r, 130, 60, 0.03, 0.012), 0, 1), (puff(r, 120, 1300, 0.018, 0.001), 0, 0.7), (crumbs(r, 0.15, 90, 400, 2600), 0.01, 0.5))
        add(out, clod, r.uniform(0.3, 1) * long, r.uniform(0.25, 0.9))
    add(out, crumbs(r, long, lambda s: 20 + 110 * np.exp(-((s / long - 0.6) / 0.25) ** 2), 450, 3600), 0.1, 0.55)
    return outside(r, out, 0.35)
