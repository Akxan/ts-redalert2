"""The battle behind the main menu: guns, impacts, electricity, engines and planes at different distances, and the switches of
the menu itself.

How it is built. A gun or an explosion is a pressure wave that jumps up and falls below the air again (`shock`), the gas that
rushes after it, and the answer of the land. What makes it near or far is the way: the jump gets rounder, the wave arrives on
several ways one after the other, trees and hills take the high tones, and the land rolls after it (`beyond`). Engines are
single combustions sent through a pipe, rotors are single blades. All loops are built on a circle and have no joint.
"""
import numpy as np
from scipy import signal
from dsp import *
from registry import sound
import steps
import things as T
from things import band2, even, round_add, round_filter, round_noise, round_reverb, round_wander, spread, unit
from weather import swallowed

EARS = (0, 1)


# ================================================================ parts

def conv(x, answer, n=None):
    return signal.oaconvolve(x, answer)[:n or len(x)]


def answer(r, seconds, t60, bright, slaps=(), late=0.05):
    """What open land sends back: a tail whose deep tones last longest, and in it single walls and hills. Those are not a second
    bang: every one of them sends the sound back from many places, so it swells and fades, the wider the further away. Energy 1."""
    tail = paint(r, seconds, lambda t, f: 10 ** (-3 * t / (t60 / (1 + (f / 700) ** 0.9))) * np.minimum(1, t / late) / (1 + (f / bright) ** 1.3) * np.minimum(1, f / 45), 1024)
    tail /= np.sqrt(np.sum(tail ** 2))
    for at, gain in slaps:
        at *= r.uniform(0.8, 1.25)
        wide = 0.014 + 0.07 * at
        smear = paint(r, 9 * wide, lambda t, f: (t / wide) ** 1.5 * np.exp(1.5 - 1.5 * t / wide) / (1 + (f / (bright / (1 + at))) ** 1.5), 512)
        add(tail, smear / np.sqrt(np.sum(smear ** 2)), max(0, at - wide), 0.55 * gain * 10 ** (-1.5 * at / t60) * r.uniform(0.6, 1.2))
    return tail


def in_land(r, x, level_db, t60=2.6, bright=1500, slaps=((0.17, 0.5), (0.42, 0.45), (0.9, 0.3)), sides=2):
    """Puts a bang into open land: straight to both ears, the answer from everywhere."""
    seconds = len(x) / SR
    both = answer(r, seconds, t60, bright, slaps)
    out = []
    for _ in range(sides):
        own = 0.6 * both + 0.8 * answer(r, seconds, t60, bright, slaps)
        out.append(x + db(level_db) * conv(x, own))
    return np.stack(out, -1) if sides == 2 else out[0]


def ride(x, much, hertz=3.0):
    """A recordist's level control: what follows the blow stays audible."""
    y = x if x.ndim == 2 else x[:, None]
    env = np.sqrt(sum(lp(y[:, s] ** 2, hertz, 1) for s in range(y.shape[1])).clip(0) + 1e-12)
    return (y * ((env / env.max() + 0.006) ** -much)[:, None]).reshape(x.shape)


def tape(x, amount):
    """Loud moments bend instead of breaking, the way recordings of guns do."""
    top = np.max(np.abs(x))
    return drive(x / top, amount)


def ending(x, share=0.35):
    """Dies away towards the end of the file."""
    t = np.linspace(1, 0, len(x))
    gain = np.minimum(1, t / share) ** 1.5
    return x * (gain if x.ndim == 1 else gain[:, None])


def gas(r, seconds, low, high, short, long_, share, bright=5000, blink=0.02):
    """What rushes out of a barrel or a fireball. short, long_: seconds of the blow and of the breath after it."""
    x = paint(r, seconds, lambda t, f: band(f, low, high + bright * np.exp(-t / blink), 1.1) * (np.exp(-t / short) + share * np.exp(-t / long_)) * np.minimum(1, t / 0.0015), 256)
    return x / np.max(np.abs(x)) * (1 + 0.35 * wander(r, seconds, 38))


def body(r, seconds, start, end, fall):
    """The low push of a big blast: a wide band that sinks. A single tone would be a drum."""
    f = curve_exp(seconds, (0, start), (0.12, (start * end) ** 0.5), (seconds, end))
    def push(t, g):
        middle = np.interp(t, times(seconds), f)
        return 1 / (1 + (np.log2(np.maximum(g, 1) / middle) / 0.75) ** 4)
    x = paint(r, seconds, push, 4096) * attack_decay(seconds, 0.004, fall)
    return x / np.max(np.abs(x))


def beyond(r, seconds, long, metres, ways, span, corner, t60, tail_db, late=0.12):
    """A blast far away: no jump any more, several waves one after the other, the land rolls after them."""
    x = silence(seconds)
    at = np.concatenate([[0], r.exponential(span / 2.5, ways)])
    for when, gain in zip(at, spread(r, 0.45, ways + 1) * np.exp(-at / span)):
        wave = lp(shock(0.4, long * r.uniform(0.7, 1.7), 1.0), corner * r.uniform(0.6, 1.5), 1)
        add(x, wave, 0.01 + when, gain * r.choice([1, 1, 1, -1]))
    x = tv_filter(x, lambda t, f: swallowed(f, metres + 250 * t) / np.sqrt(1 + (f / corner) ** 2.4) / (1 + (24 / np.maximum(f, 1)) ** 4), 1024)
    return x + db(tail_db) * conv(x, answer(r, seconds, t60, corner * 1.3, ((0.35, 0.6), (0.8, 0.6), (1.4, 0.4)), late))


def clods(r, count=10):
    """Kernels: lumps of earth and stones that come down on soft ground."""
    out = []
    for i in range(count):
        force = np.zeros(size(0.09))
        T.strike(force, r, 0, 1, r.uniform(0.002, 0.007), 0.9)
        y = unit(T.ground(r, force, 'soil', r.uniform(1.1, 3.2))) + 0.55 * unit(T.crust(r, force, 260, 2600, r.uniform(0.012, 0.03)))
        out.append(fade(unit(y), 0, 0.03))
    return out


def earth_rain(r, seconds, power, start, peak_, end):
    """What a blast has thrown up comes down again, first the small, then the big pieces. Seconds from the blow."""
    t = times(seconds)
    arrive = np.exp(-0.5 * (np.log(np.maximum(t, 1e-3) / peak_) / 0.42) ** 2) * (t > start) * np.minimum(1, np.maximum(0, end - t) / 0.5)
    lumps = T.swarm(r, seconds, 55 * power * arrive, clods(r), 0.8, None, 2.0)
    small = T.swarm(r, seconds, 420 * power * arrive, T.pebbles(r, 12, 0.002, 0.012, 2.5), 0.9, None, 2.0)
    dust = paint(r, seconds, lambda t_, f: band(f, 900, 5200, 1.0) * np.interp(t_, t, arrive), 1024)
    return 0.9 * lumps + 0.35 * small + 0.10 * dust / (np.std(dust) + 1e-9) * np.max(arrive) * power ** 0.5


def splinter(r, seconds=0.9):
    """A piece of a shell that whirrs past."""
    pitch = r.uniform(1300, 3200)
    f = curve_exp(seconds, (0, pitch), (seconds * 0.45, pitch * 0.85), (seconds, pitch * 0.5))
    x = tv_filter(white(r, seconds), lambda t, g: 1 / (1 + ((g - np.interp(t, times(seconds), f)) / (0.09 * g + 40)) ** 2), 512)
    turn = np.clip(1 + 0.8 * np.sin(2 * np.pi * np.cumsum(curve(seconds, (0, 95), (seconds, 40))) / SR), 0, 2)
    return unit(x * turn * np.sin(np.pi * np.linspace(0, 1, len(x)) ** 0.7) ** 2)


def steel_parts(r, seconds, count, first, last, low=170, high=900):
    """Sheets, bolts and links that come down one by one."""
    x = silence(seconds)
    for at in np.sort(r.uniform(first, last, count)):
        base = low * (high / low) ** r.uniform()
        piece = struck(r, 0.7, r.choice(['plate', 'tank', 'bar']), base, 34, r.uniform(0.15, 0.5), r.uniform(0.0005, 0.0016), 0.6)
        for hop in range(int(r.integers(1, 4))):
            add(x, piece, at, (170 / base) ** 0.35 * r.uniform(0.25, 1) * 0.5 ** hop)
            at += r.uniform(0.07, 0.24) * 0.7 ** hop
    return x


# ================================================================ guns

@sound('howitzerNear', variants=4, lufs=-12, end=0.5)
def howitzer_near(r, v):
    """Forty metres beside the gun: crack, blow in the stomach, the barrel runs back and forth, the case falls out."""
    s = 5.0
    long = r.uniform(0.0055, 0.0078)
    x = 1.5 * lp(shock(s, long, 1.0), 9000, 1)
    add(x, lp(shock(0.2, long * 1.4, 1.0), 2500, 1), r.uniform(0.004, 0.008), 0.6)
    for _ in range(6):
        add(x, shock(0.1, long * r.uniform(0.15, 0.5), 1.0), r.uniform(0.001, 0.045), r.uniform(0.08, 0.28))
    x += 1.15 * gas(r, s, 42, 520, 0.05, 0.30, 0.15, 6500, 0.02)
    x += 0.8 * gas(r, s, 110, 420, 0.07, 0.2, 0.1, 900, 0.03)
    x += 0.6 * body(r, s, 74, 34, 0.8)
    x = tape(x, 2.2)
    slide = paint(r, s, lambda t, f: band(f, 130, 900, 1.2) * (np.exp(-((t - 0.13) / 0.05) ** 2) + 0.6 * np.exp(-((t - 0.52) / 0.16) ** 2)), 512)
    x += 0.035 * slide / np.max(np.abs(slide))
    add(x, struck(r, 0.7, 'tank', r.uniform(120, 160), 40, 0.7, 0.0012), 0.16, 0.07)
    add(x, struck(r, 0.5, 'plate', r.uniform(210, 290), 40, 0.4, 0.0008), 0.70, 0.045)
    shell = struck(r, 0.4, 'pipe', r.uniform(520, 640), 20, 0.16, 0.0005, 0.6)
    for at, gain in ((0.86, 1), (1.04, 0.5), (1.15, 0.28), (1.21, 0.15)):
        add(x, shell, at + r.uniform(-0.02, 0.02), 0.05 * gain)
    return ending(ride(in_land(r, x, -7, 3.2, 1500, ((0.12, 0.5), (0.31, 0.6), (0.74, 0.5), (1.3, 0.35))), 0.30))


@sound('tankGunNear', variants=5, lufs=-13, end=0.3)
def tank_gun_near(r, v):
    """High speed gun: a hard flat crack, less belly than a howitzer."""
    s = 3.2
    long = r.uniform(0.0028, 0.0042)
    x = 1.7 * shock(s, long, 1.0)
    add(x, lp(shock(0.1, long * 1.2, 1.0), 4000, 1), r.uniform(0.003, 0.006), 0.6)
    for _ in range(5):
        add(x, shock(0.05, long * r.uniform(0.15, 0.5), 1.0), r.uniform(0.001, 0.03), r.uniform(0.1, 0.3))
    x += 1.1 * gas(r, s, 60, 750, 0.034, 0.2, 0.12, 8500, 0.013)
    x += 0.7 * gas(r, s, 150, 560, 0.05, 0.16, 0.1, 1200, 0.02)
    x += 0.5 * body(r, s, 105, 46, 0.42)
    x = tape(x, 2.4)
    add(x, struck(r, 0.5, 'tank', r.uniform(210, 300), 36, 0.5, 0.0008), 0.10, 0.05)
    add(x, struck(r, 0.5, 'pipe', r.uniform(700, 850), 22, 0.45, 0.0005), 0.42, 0.028)
    return ending(ride(in_land(r, x, -8, 2.3, 1900, ((0.10, 0.5), (0.24, 0.6), (0.52, 0.45), (0.95, 0.25))), 0.26))


@sound('tankGunMid', variants=4, lufs=-17, end=0.4)
def tank_gun_mid(r, v):
    """Some hundred metres off, among the ruins."""
    return ending(ride(tape(beyond(r, 2.8, r.uniform(0.0035, 0.005), 350, 5, 0.05, 1500, 2.0, -5, 0.06), 1.4), 0.18))


@sound('gunFar', variants=6, lufs=-22, start=0.004, end=0.8)
def gun_far(r, v):
    """Batteries behind the horizon: a push of the air that rolls away."""
    return ending(ride(beyond(r, 4.6, r.uniform(0.010, 0.017), 1800, 9, 0.16, 190, 3.4, 0, 0.16), 0.12), 0.5)


def round_of(r, long, sharp, breath_):
    """One shot of a small gun."""
    s = 0.3
    x = 1.5 * shock(s, long * r.uniform(0.92, 1.1), 1.0) + 0.45 * sharp * hp(white(r, s), 1500, 1) * np.exp(-times(s) / 0.0018)
    x += 0.85 * gas(r, s, 160, 900, 0.012, 0.05, 0.12, 6500, 0.006) * breath_
    add(x, shock(0.05, long * 0.6, 1.0), r.uniform(0.0015, 0.004), 0.4)
    return tape(x, 1.9)


def bolt_of(r):
    """Bolt, belt and spring between two shots."""
    x = silence(0.08)
    for at, base, gain in ((0, 1150, 1), (0.021, 1700, 0.7), (0.034, 900, 0.6)):
        add(x, struck(r, 0.05, 'bar', base * r.uniform(0.9, 1.1), 16, 0.12, 0.0003, 0.8), at + r.uniform(0, 0.003), gain)
    return x


@sound('machineGun', variants=10, lufs=-15, end=0.25)
def machine_gun(r, v):
    """Take n has n + 6 rounds: the belt gun behind the sandbags, a few steps away."""
    rounds, gap = v + 6, 0.085
    s = rounds * gap + 1.15
    x = silence(s)
    for i in range(rounds):
        at = i * gap * r.uniform(0.985, 1.015)
        add(x, round_of(r, 0.00085, 1.0, 1.0), at, r.uniform(0.84, 1.0))
        add(x, bolt_of(r), at + 0.03, 0.10 * r.uniform(0.7, 1.2))
    for i in range(rounds + 2):
        add(x, struck(r, 0.12, 'bar', r.uniform(2300, 3600), 9, 0.10, 0.0002, 0.3), 0.18 + i * gap + r.uniform(0, 0.05), 0.012 * r.uniform(0.3, 1))
    return ending(in_land(r, x, -12, 1.5, 2300, ((0.07, 0.6), (0.18, 0.5), (0.38, 0.3)), 1), 0.3)


@sound('rifle', variants=6, lufs=-17, end=0.2)
def rifle(r, v):
    """Take n has n + 1 rounds: a soldier some way down the line."""
    rounds, gap = v + 1, 0.12
    s = rounds * gap + 1.2
    x = silence(s)
    for i in range(rounds):
        add(x, round_of(r, 0.0007, 1.1, 0.8), i * gap + r.uniform(0, 0.008), r.uniform(0.8, 1.0))
        add(x, bolt_of(r), i * gap + 0.035, 0.05)
    x = far(x, 45)
    return ending(in_land(r, x, -8, 1.6, 2200, ((0.09, 0.7), (0.21, 0.6), (0.45, 0.4)), 1), 0.35)


@sound('rifleFar', variants=5, lufs=-24, end=0.3)
def rifle_far(r, v):
    """A skirmish some hundred metres off: several weapons answer each other."""
    s = 2.6
    x = silence(s)
    for _ in range(int(r.integers(2, 4))):
        at, gap, long, strength = r.uniform(0, 0.8), r.uniform(0.085, 0.14), r.uniform(0.0008, 0.0014), r.uniform(0.4, 1)
        for i in range(int(r.integers(2, 7))):
            add(x, shock(0.1, long, 1.0), at + i * gap * r.uniform(0.96, 1.04), strength * r.uniform(0.75, 1))
    x = tv_filter(x, lambda t, f: swallowed(f, 420) / (1 + (f / 1500) ** 1.6) * np.minimum(1, f / 110), 512)
    return ending(x + db(-3) * conv(x, answer(r, 1.6, 1.5, 1300, ((0.12, 0.8), (0.3, 0.8), (0.6, 0.5)), 0.03)), 0.3)


@sound('flakGun', variants=4, lufs=-25, end=0.4)
def flak_gun(r, v):
    """Take n: 6, 8, 11 or 14 shells of a light gun beyond the city."""
    rounds = (6, 8, 11, 14)[v]
    s = rounds * 0.1 + 2.2
    x = silence(s)
    for i in range(rounds):
        add(x, shock(0.2, r.uniform(0.0035, 0.0045), 1.0), 0.01 + i * 0.1 * r.uniform(0.985, 1.015), r.uniform(0.75, 1))
    x = tv_filter(x, lambda t, f: swallowed(f, 1100) / (1 + (f / 420) ** 1.9) / (1 + (45 / np.maximum(f, 1)) ** 3), 1024)
    return ending(x + db(-1) * conv(x, answer(r, 2.2, 2.0, 520, ((0.2, 0.7), (0.5, 0.6)), 0.06)), 0.4)


@sound('flakBurst', variants=5, lufs=-24, end=0.5)
def flak_burst(r, v):
    """High up nothing stands in the way: a dry crump, then the hills."""
    return ending(ride(beyond(r, 3.0, r.uniform(0.0045, 0.0065), 1300, 3, 0.03, 700, 2.6, -4, 0.22), 0.1), 0.4)


@sound('rocketSalvo', variants=4, lufs=-15, end=0.4)
def rocket_salvo(r, v):
    """Six rockets leave the rack, one every 0.16 seconds."""
    s = 4.2
    x = silence(s)
    for i in range(6):
        add(x, launch(r), 0.16 * i + r.uniform(0, 0.008), r.uniform(0.75, 1))
    return ending(ride(in_land(r, tape(x, 1.6), -8, 2.0, 1500), 0.12))


def launch(r):
    """A rocket motor lights up and tears away: the noise gets duller and lower as it leaves."""
    s = 2.4
    away = 6 + 170 * times(s) + 60 * times(s) ** 2
    x = paint(r, s, lambda t, f: band(f, 170, 2600 / (1 + (t / 0.45) ** 1.2) + 260, 0.9) * np.minimum(1, t / 0.006), 512)
    x = x / np.std(x) * (12 / (12 + away)) ** 0.75 * (1 + 0.45 * wander(r, s, 70))
    x = np.where(x > 0, x * 1.35, x * 0.8)
    add(x, shock(0.2, 0.003, 1.0), 0, 4.5)
    return x * 0.3


@sound('rocket', variants=4, lufs=-16, end=0.3)
def rocket(r, v):
    return ending(ride(in_land(r, tape(launch(r), 1.5), -9, 1.8, 1500, sides=1), 0.1))


@sound('incoming', variants=5, lufs=-19, start=0.12, end=0.004)
def incoming(r, v):
    """A shell comes down: the air rustles and tears, a trace of a whistle in it. Hits the ground at its end."""
    s = 1.2
    t = times(s)
    near = 1 / (0.16 + (1 - t / s) * 1.0) ** 1.5
    pitch = curve_exp(s, (0, r.uniform(1500, 1900)), (s * 0.7, r.uniform(1150, 1400)), (s, r.uniform(700, 900)))
    rush = paint(r, s, lambda u, f: band(f, 350, 900 + 3600 * (u / s) ** 2, 1.1), 512)
    tone = tv_filter(white(r, s), lambda u, f: sum(g / (1 + ((f - k * np.interp(u, t, pitch)) / (0.035 * f + 12)) ** 2) for k, g in ((1, 1), (1.52, 0.5), (2.1, 0.25))), 1024)
    sway = np.clip(1 + 0.4 * np.sin(2 * np.pi * np.cumsum(curve(s, (0, 14), (s, 22)) * (1 + 0.1 * wander(r, s, 6))) / SR), 0.2, 2)
    return (0.75 * rush / np.std(rush) + 0.6 * tone / np.std(tone) * sway) * near * (1 + 0.25 * wander(r, s, 28))


@sound('ricochet', variants=6, lufs=-25, end=0.05)
def ricochet(r, v):
    """Hits armour and tumbles away."""
    s = r.uniform(0.55, 0.85)
    pitch = r.uniform(2300, 3900)
    f = curve_exp(s, (0, pitch), (0.12, pitch * 0.9), (s, pitch * r.uniform(0.35, 0.5)))
    spin = np.cumsum(curve(s, (0, r.uniform(260, 380)), (s, 150))) / SR
    x = tv_filter(white(r, s), lambda t, g: sum(a / (1 + ((g - k * np.interp(t, times(s), f)) / (0.03 * g)) ** 2) for k, a in ((1, 1), (2.02, 0.35))), 512)
    x = unit(x * (1 + 0.7 * np.sin(2 * np.pi * spin)) * np.minimum(1, times(s) / 0.03) * np.exp(-times(s) / (s * 0.4)))
    add(x, struck(r, 0.25, 'plate', r.uniform(700, 1300), 30, 0.12, 0.0002, 0.8), 0, 0.9)
    return in_land(r, x, -10, 1.0, 2600, ((0.06, 0.6), (0.15, 0.5)), 1)


# ================================================================ impacts

@sound('blastNear', variants=5, lufs=-12, end=0.6)
def blast_near(r, v):
    """A heavy shell, sixty metres away: crack, blow, a fountain of earth that rains down for seconds."""
    s = 5.6
    long = r.uniform(0.006, 0.0095)
    x = 1.5 * lp(shock(s, long, 1.0), 7000, 1)
    add(x, lp(shock(0.3, long * 1.3, 1.0), 1800, 1), r.uniform(0.005, 0.012), 0.6)
    for _ in range(9):
        add(x, shock(0.1, long * r.uniform(0.1, 0.6), 1.0), r.exponential(0.03), r.uniform(0.08, 0.3))
    x += 1.2 * gas(r, s, 36, 420, 0.09, 0.45, 0.22, 5200, 0.024)
    x += 0.85 * gas(r, s, 95, 380, 0.11, 0.3, 0.15, 800, 0.03)
    x += 0.65 * body(r, s, 62, 28, 0.95)
    fountain = paint(r, s, lambda t, f: band(f, 260, 2600, 1.0) * np.minimum(1, t / 0.05) * np.exp(-t / 0.32), 512)
    x = tape(x, 2.3) + 0.05 * fountain / np.std(fountain)
    y = in_land(r, x, -7, 3.0, 1300, ((0.15, 0.5), (0.4, 0.5), (0.95, 0.4), (1.6, 0.25)))
    for side in EARS:
        y[:, side] += 0.10 * earth_rain(r, s, r.uniform(0.8, 1.3), 0.45, r.uniform(1.4, 1.9), 4.8)
        for _ in range(int(r.integers(1, 3))):
            piece = splinter(r)
            at, gain = r.uniform(0.08, 0.9), 0.035 * r.uniform(0.4, 1)
            y[:, side] += add(silence(s), piece, at, gain)
            y[:, 1 - side] += add(silence(s), piece, at + 0.0003, gain * 0.35)
    return ending(ride(y, 0.34), 0.2)


@sound('blastMid', variants=5, lufs=-16, end=0.6)
def blast_mid(r, v):
    """The same some hundred metres off."""
    s = 4.4
    x = beyond(r, s, r.uniform(0.008, 0.012), 380, 7, 0.09, 850, 2.6, -4, 0.08)
    x = tape(x, 1.6) + 0.10 * body(r, s, 48, 27, 1.1)
    x += 0.012 * far(earth_rain(r, s, 0.8, 0.5, 1.5, 3.6), 250)
    return ending(ride(x, 0.22), 0.3)


@sound('blastFar', variants=6, lufs=-22, start=0.004, end=0.9)
def blast_far(r, v):
    """Beyond the city: thump and roll."""
    return ending(ride(beyond(r, 5.2, r.uniform(0.014, 0.022), 1700, 12, 0.22, 150, 3.8, 1, 0.2), 0.14), 0.5)


@sound('burstNear', variants=6, lufs=-14, end=0.35)
def burst_near(r, v):
    """Shell of a tank, rocket or hand grenade: shorter and brighter than the big ones."""
    s = 3.2
    long = r.uniform(0.0024, 0.0042)
    x = 1.6 * shock(s, long, 1.0)
    add(x, lp(shock(0.1, long * 1.3, 1.0), 3000, 1), r.uniform(0.003, 0.007), 0.6)
    for _ in range(7):
        add(x, shock(0.05, long * r.uniform(0.15, 0.6), 1.0), r.exponential(0.014), r.uniform(0.1, 0.35))
    x += 1.15 * gas(r, s, 52, 650, 0.045, 0.24, 0.18, 7000, 0.015)
    x += 0.7 * gas(r, s, 130, 480, 0.06, 0.2, 0.12, 1000, 0.02)
    x += 0.5 * body(r, s, 92, 40, 0.5)
    y = in_land(r, tape(x, 2.3), -8, 2.2, 1700, ((0.1, 0.5), (0.26, 0.5), (0.6, 0.35)))
    for side in EARS:
        y[:, side] += 0.075 * earth_rain(r, s, r.uniform(0.5, 0.9), 0.22, r.uniform(0.6, 0.9), 2.5)
        if r.uniform() < 0.5:
            y[:, side] += add(silence(s), splinter(r, 0.6), r.uniform(0.04, 0.3), 0.03 * r.uniform(0.4, 1))
    return ending(ride(y, 0.28), 0.25)


@sound('burstMid', variants=5, lufs=-19, end=0.4)
def burst_mid(r, v):
    return ending(ride(tape(beyond(r, 2.8, r.uniform(0.004, 0.0065), 330, 5, 0.06, 1100, 2.0, -5, 0.06), 1.5), 0.16), 0.35)


@sound('wreckNear', variants=4, lufs=-12, end=0.7)
def wreck_near(r, v):
    """A tank blows up: the hull rings, ammunition goes off, fire takes hold, parts come down."""
    s = 6.0
    long = r.uniform(0.007, 0.010)
    x = 1.4 * lp(shock(s, long, 1.0), 6000, 1)
    second = r.uniform(0.09, 0.24)
    add(x, lp(shock(0.4, long * 1.4, 1.0), 3500, 1), second, 0.9)
    for _ in range(8):
        add(x, shock(0.1, long * r.uniform(0.1, 0.5), 1.0), r.exponential(0.05), r.uniform(0.1, 0.3))
    x += 1.1 * gas(r, s, 34, 450, 0.10, 0.6, 0.24, 5200, 0.024)
    add(x, gas(r, 2.0, 34, 420, 0.12, 0.5, 0.2, 4200, 0.03), second, 0.8)
    x += 0.65 * body(r, s, 58, 27, 1.1)
    for _ in range(int(r.integers(3, 7))):
        add(x, round_of(r, 0.0016, 0.8, 1), r.uniform(0.35, 2.2), 0.12 * r.uniform(0.3, 1))
    x = tape(x, 2.4)
    hull = struck(r, 2.0, 'tank', r.uniform(62, 95), 60, 1.6, 0.002, 0.2) + 0.5 * struck(r, 2.0, 'plate', r.uniform(140, 210), 60, 0.9, 0.001, 0.2)
    add(x, hull, 0.02, 0.10)
    fire = paint(r, s, lambda t, f: band(f, 45, 520, 1.1) * (1 - np.exp(-t / 0.25)) * np.exp(-t / 1.6), 1024)
    x += 0.055 * fire / np.std(fire) * np.clip(1 + 0.5 * wander(r, s, 11), 0.2, 2.5)
    y = in_land(r, x, -7, 3.0, 1300, ((0.15, 0.5), (0.4, 0.5), (0.95, 0.4)))
    for side in EARS:
        y[:, side] += 0.06 * earth_rain(r, s, 0.7, 0.5, 1.5, 4.6)
        y[:, side] += 0.055 * steel_parts(r, s, 6, 0.7, 3.4)
    return ending(ride(y, 0.34), 0.2)


@sound('rubble', variants=5, lufs=-19, start=0.05, end=0.7)
def rubble(r, v):
    """A wall gives way: it leans, bricks slide in showers, the rest comes down at once, dust settles."""
    s = 4.6
    t = times(s)
    main = r.uniform(0.7, 1.1)
    rate = 5 * np.exp(-0.5 * ((t - main) / 0.42) ** 2) + 1.2 * np.exp(-0.5 * ((t - main - 1.0) / 0.55) ** 2) + 0.35 * (t < main)
    bricks = T.cascade(r, s, rate, T.pebbles(r, 14, 0.02, 0.10, 1.8, 0.9), (5, 26), 0.12, 0.7, 0.7, None, 2.0)
    grit = T.swarm(r, s, 900 * rate / rate.max() + 60 * np.exp(-((t - 2.6) / 0.9) ** 2), T.pebbles(r, 12, 0.002, 0.014, 1.6), 0.9, None, 2.0)
    mass = paint(r, s, lambda u, f: band(f, 32, 420, 1.2) * (np.exp(-0.5 * ((u - main - 0.08) / 0.3) ** 2) + 0.3 * np.exp(-0.5 * ((u - main - 0.9) / 0.45) ** 2)), 1024)
    dust = paint(r, s, lambda u, f: band(f, 700, 4200, 0.9) * np.exp(-0.5 * (np.maximum(0, u - main) / 0.9) ** 2) * np.minimum(1, u / main), 1024)
    x = 0.8 * bricks / (np.std(bricks) + 1e-9) + 0.35 * grit / (np.std(grit) + 1e-9) + 1.6 * mass / np.std(mass) * (1 + 0.4 * wander(r, s, 18)) + 0.35 * dust / np.std(dust)
    for at in (main, main + r.uniform(0.15, 0.3), main + r.uniform(0.5, 0.8)):
        push_ = body(r, 1.0, 70, 38, 0.35)
        add(x, push_, at, 3.2 * r.uniform(0.6, 1))
    return ending(in_land(r, far(x, 90), -9, 1.8, 1300, ((0.12, 0.5), (0.3, 0.4)), 1), 0.35)


# ================================================================ electricity

def tearing(r, seconds, power, buzz):
    """Air that is torn again and again by an arc. power: curve."""
    beat = np.zeros(size(seconds))
    at = 0.0
    while at < seconds:
        i = int(at * SR)
        length = min(len(beat) - i, size(0.006))
        beat[i:i + length] += np.exp(-np.arange(length) / SR / r.uniform(0.0005, 0.0018)) * np.exp(r.normal(0, 0.5))
        at += r.normal(1, 0.16) / buzz
    snaps = crackle(r, seconds, 700 * power, 1200, 15000, 0.0004, 1.2)
    return power * (hp(white(r, seconds), 900, 1) * beat * 0.9 + 0.8 * lp(beat - np.mean(beat), 700, 1)) + 0.5 * snaps / (np.std(snaps) + 1e-9) * power


@sound('coilCharge', variants=3, lufs=-23, start=0.05, end=0.03)
def coil_charge(r, v):
    """The transformer strains, the rings begin to spit. Leads into the blow after 1.5 seconds."""
    s = 1.5
    t = times(s)
    grow = (t / s) ** 1.6
    f = curve_exp(s, (0, 50), (s, 56))
    phase = 2 * np.pi * np.cumsum(f * (1 + 0.003 * wander(r, s, 9))) / SR
    hum = sum(np.sin(2 * k * phase + r.uniform(0, 6)) / k ** 0.8 for k in range(1, 9))
    hum = tape(hum * (1 + 0.12 * wander(r, s, 24)), 1.4)
    corona = paint(r, s, lambda u, g: band(g, 2200, 11000, 1.0) * (u / s) ** 2.2, 512)
    x = 0.45 * hum * (0.25 + grow) + 0.5 * corona / (np.max(np.abs(corona)) + 1e-9) + 0.55 * tearing(r, s, np.maximum(0, grow - 0.12), 100)
    return in_land(r, far(x, 60), -12, 1.0, 2500, ((0.08, 0.5),), 1)[:size(s)]


@sound('coilStrike', variants=5, lufs=-15, end=0.4)
def coil_strike(r, v):
    """Lightning made by hand: the first bolt cracks, two weaker ones follow within a fifth of a second."""
    s = 3.0
    x = silence(s)
    for at, gain in ((0, 1), (0.19 + r.uniform(-0.01, 0.01), 0.6), (0.25 + r.uniform(0, 0.02), 0.45)):
        for _ in range(26):
            add(x, shock(0.02, r.uniform(0.00025, 0.0011), 1.0), at + r.exponential(0.011), gain * np.exp(r.normal(-0.6, 0.6)) * r.choice([1, 1, -1]))
        add(x, body(r, 0.6, 120, 52, 0.3), at, 0.8 * gain)
    power = curve(s, (0, 1), (0.10, 0.8), (0.12, 0.25), (0.18, 0.25), (0.19, 0.8), (0.32, 0.6), (0.37, 0), (s, 0))
    x += 0.8 * tearing(r, s, power, 128)
    add(x, coil_echo(r), 0.36, 0.05)
    return ending(ride(in_land(r, far(tape(x, 2.2), 70), -7, 2.2, 2000, ((0.09, 0.6), (0.25, 0.6), (0.6, 0.4)), 1), 0.22))


def coil_echo(r):
    """Sparks run out along the iron."""
    return tearing(r, 0.7, np.exp(-times(0.7) / 0.18), 90)


@sound('beamCharge', variants=3, lufs=-25, start=0.06, end=0.03)
def beam_charge(r, v):
    """Capacitors fill: a thin whine that climbs, pumps, a breath of glass."""
    s = 1.5
    climb = curve_exp(s, (0, r.uniform(330, 380)), (0.9, 1250), (s, r.uniform(1900, 2200)))
    x = 0.4 * whine(r, s, climb, (1, 0.45, 0.2), 0.05, 0.003) * curve(s, (0, 0.15), (0.8, 0.7), (s, 1))
    x += 0.5 * whine(r, s, curve_exp(s, (0, 95), (s, 128)), (1, 0.7, 0.5, 0.3, 0.2), 0.08) * curve(s, (0, 0.5), (s, 0.9))
    air = paint(r, s, lambda t, f: band(f, 700, 1600 + 5200 * (t / s) ** 2, 0.9) * (0.15 + (t / s) ** 2), 512)
    return in_land(r, far(x + 0.5 * air / np.std(air), 60), -11, 1.2, 2600, ((0.08, 0.5),), 1)[:size(s)]


@sound('beamStrike', variants=4, lufs=-17, end=0.35)
def beam_strike(r, v):
    """The air along the beam explodes in a line, then boils for a third of a second."""
    s = 2.4
    x = 1.1 * shock(s, 0.0011, 1.0)
    for _ in range(34):
        add(x, shock(0.02, r.uniform(0.0002, 0.0007), 1.0), r.exponential(0.018), 0.6 * np.exp(r.normal(-0.5, 0.5)))
    boil = paint(r, s, lambda t, f: band(f, 420, 6800 - 3800 * np.minimum(1, t / 0.4), 0.9) * np.minimum(1, t / 0.004) * np.where(t < 0.34, 1 - 1.3 * t, 0.55 * np.exp(-(t - 0.34) / 0.05)), 256)
    x += 0.5 * boil / np.max(np.abs(boil)) * (1 + 0.5 * wander(r, s, 90))
    x += 0.5 * body(r, s, 100, 44, 0.4)
    return ending(ride(in_land(r, far(tape(x, 1.9), 60), -8, 1.9, 2200, ((0.09, 0.6), (0.25, 0.5), (0.6, 0.3)), 1), 0.2))


# ================================================================ engines on the ground

def motor(r, n, rpm, cylinders, exhaust, load, rough, knock):
    """Diesel on a circle of n samples: every combustion for itself, sent through the pipe."""
    seconds = n / SR
    cycles = max(1, round(rpm / 120 * seconds))
    count = cycles * cylinders
    drift = round_wander(r, seconds, 1.2, 0.0022 * seconds)
    late = np.tile(0.11 * rough * r.normal(0, 1, cylinders), cycles)
    at = (np.arange(count) + late) / count * seconds
    at = (at + np.interp(at, np.arange(n) / SR, drift)) % seconds
    power = np.tile(1 + rough * r.normal(0, 1, cylinders), cycles) * r.uniform(0.85, 1.15, count)
    pulses, knocks = np.zeros(n), np.zeros(n)
    shape_t = times(0.022)
    shape = np.minimum(1, shape_t / 0.0006) * np.exp(-shape_t / (0.0026 + 0.0022 * load))
    np.add.at(pulses, (at * SR).astype(int) % n, power)
    np.add.at(knocks, ((at + r.uniform(0, 0.0006, count)) * SR).astype(int) % n, power * r.uniform(0.4, 1.3, count))
    pulses = round_reverb(pulses, shape)
    breath_ = round_noise(r, seconds, lambda f: 1 / f ** 0.25) * round_filter(pulses, lambda t, f: 1 / (1 + (f / 400) ** 2), 1024)
    x = even(pulses - pulses.mean()) + 0.5 * even(breath_)
    impulse = np.zeros(size(0.5))
    impulse[0] = 1
    tube = 0.5 * impulse + 0.8 * pipe(impulse, exhaust, 0.72, 1500) + 0.4 * pipe(impulse, exhaust * 0.41, 0.6, 2400)
    x = round_reverb(x, tube)
    block_t = times(0.05)
    block = sum(np.exp(-block_t / r.uniform(0.003, 0.008)) * np.sin(2 * np.pi * f * r.uniform(0.94, 1.06) * block_t + r.uniform(0, 6)) / (f / 700) ** 0.8 for f in (690, 1080, 1550, 2200, 3050))
    x = even(x) + knock * 0.4 * even(round_reverb(knocks, block))
    spectrum = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    return even(np.fft.irfft(spectrum / (1 + (30 / np.maximum(f, 1)) ** 4) / np.sqrt(1 + (f / 2300) ** 2), n))


def turbo(r, n, freq, share):
    seconds = n / SR
    phase = 2 * np.pi * (round(freq * seconds) * np.arange(n) / n + round_wander(r, seconds, 0.6, 2.2))
    tone = np.sin(phase) * (1 + 0.3 * round_wander(r, seconds, 3))
    side = round_noise(r, seconds, lambda f: 1 / (1 + ((f - freq) / (0.05 * freq)) ** 2) + 0.4 / (1 + ((f - 2 * freq) / (0.05 * freq)) ** 2))
    return share * (0.5 * tone + even(side))


def on_the_road(r, tracks, rpm, cylinders, exhaust, load, rough, knock, whistle, share):
    n = len(tracks)
    x = motor(r, n, rpm, cylinders, exhaust, load, rough, knock) * (1 + 0.07 * round_wander(r, n / SR, 0.9))
    x = x + turbo(r, n, whistle, 0.05 + 0.05 * load) + share * even(tracks)
    return T.ready(T.round_dull(x, 5200), -20)


@sound('tankDrives', variants=4, lufs=-20, loop=True)
def tank_drives(r, v):
    """Diesel under load, final drive, links that slap the ground."""
    kind = (steps.tracks_earth, steps.tracks_earth, steps.tracks_paved, steps.tracks_mud)[v]
    return on_the_road(r, kind(r, v), (1450, 1600, 1350, 1500)[v], 12, (1.7, 1.5, 2.1, 1.8)[v], 0.8, 0.35, 0.55, (1150, 1320, 980, 1210)[v], 0.75)


@sound('tankIdles', variants=2, lufs=-24, loop=True)
def tank_idles(r, v):
    n = size(9.0)
    x = motor(r, n, (680, 740)[v], 12, (1.9, 1.6)[v], 0.15, 0.5, 0.8) + turbo(r, n, (610, 700)[v], 0.05)
    return T.ready(T.round_dull(x * (1 + 0.08 * round_wander(r, 9.0, 1.2)), 4200), -24)


@sound('truckDrives', variants=2, lufs=-22, loop=True)
def truck_drives(r, v):
    return on_the_road(r, steps.wheels_earth(r, v), (1750, 1550)[v], 6, (1.3, 1.6)[v], 0.65, 0.3, 0.7, (1500, 1320)[v], 0.6)


# ================================================================ in the air

@sound('gunship', variants=2, lufs=-19, loop=True)
def gunship(r, v):
    """Helicopter a hundred metres off: every blade slaps the wake of the last one, tail rotor and turbine sing above."""
    n = size(9.0)
    s = n / SR
    beats = round((12.4, 13.6)[v] * s)
    x = np.zeros(n)
    blades = r.uniform(0.75, 1.1, 4)
    swell_ = 1 + 0.22 * round_wander(r, s, 0.7)
    for i in range(beats):
        at = (i + 0.02 * r.normal()) / beats * s
        long = r.uniform(0.0028, 0.0042)
        slap = lp(shock(0.05, long, 1.0), 1700, 1) + 0.5 * lp(np.concatenate([np.zeros(size(0.004)), shock(0.046, long * 1.6, 1.0)]), 700, 1)
        round_add(x, slap, at, blades[i % 4] * r.uniform(0.85, 1.15) * swell_[int(at * SR) % n])
    turn = 2 * np.pi * beats * np.arange(n) / n
    wash = round_noise(r, s, lambda f: band(f, 90, 1100, 1.0)) * (1 + 0.75 * np.cos(turn) + 0.25 * np.cos(2 * turn)).clip(0.08)
    thump = sum(g * np.cos(k * turn + r.uniform(0, 6)) for k, g in ((2, 0.5), (3, 0.45), (4, 0.3)))
    tail_turn = 2 * np.pi * round(58.3 * s) * np.arange(n) / n
    tail = sum(np.sin(k * tail_turn + r.uniform(0, 6)) / k ** 0.7 for k in range(1, 9)) * (1 + 0.25 * round_wander(r, s, 5))
    y = 0.9 * even(x) + 0.55 * even(wash) + 0.25 * even(thump) + 0.22 * even(tail) + turbo(r, n, (2650, 2350)[v], 0.05)
    return T.ready(T.round_dull(y, 3600), -19)


@sound('gunshipFalls', variants=3, lufs=-17, start=0.02, end=0.05)
def gunship_falls(r, v):
    """The rotor runs wild and slows down, the turbine howls and dies. The crash comes after 2.6 seconds."""
    s = 2.7
    x, at, gap = silence(s), 0.0, 0.074
    while at < s:
        long = r.uniform(0.003, 0.006)
        add(x, lp(shock(0.08, long, 1.0), 1500, 1), at, r.uniform(0.5, 1.5) * (1 + at * 0.35))
        at += gap * r.uniform(0.78, 1.25)
        gap *= 1.022
    howl = whine(r, s, curve_exp(s, (0, 2300), (0.5, 2700), (s, 820)) * (1 + 0.04 * wander(r, s, 7)), (1, 0.5, 0.25), 0.10, 0.02)
    grind = squeak(r, s, curve_exp(s, (0, 240), (s, 120)), 0.6)
    roar = paint(r, s, lambda t, f: band(f, 70, 700 + 700 * t, 1.0) * (0.3 + 0.7 * t / s), 512)
    return (even(x) + 0.16 * even(howl) + 0.14 * even(grind) + 0.7 * even(roar)) * curve(s, (0, 0.3), (0.2, 0.7), (s, 1))


@sound('jet', variants=4, lufs=-15, start=0.3, end=1.2)
def jet(r, v):
    """Low pass at 250 metres a second. The nearest point is heard after 1.5 seconds; the roar sits behind the plane, so it is
    loudest just after that and rolls away for a long time."""
    s, speed, height = 7.5, r.uniform(235, 265), r.uniform(120, 190)
    t = times(s)
    # Seen by the ear: the sound that arrives at t left the plane earlier.
    left = np.linspace(-6, s, 6000)
    way = np.sqrt(height ** 2 + (speed * left) ** 2)
    sent = np.interp(t - 1.5 + height / SOUND_SPEED, left + way / SOUND_SPEED, left)
    metres = np.sqrt(height ** 2 + (speed * sent) ** 2)
    cosine = -speed * sent / metres
    doppler = 1 / (1 - speed / SOUND_SPEED * np.clip(cosine, -1, 0.98))
    # A jet is loudest some 40 degrees off its tail.
    rear = 0.10 + np.exp(-((cosine + 0.72) / 0.45) ** 2) + 0.25 * np.exp(-((cosine - 0.1) / 0.5) ** 2)
    level = (height / metres) ** 1.1
    def tint(u, f):
        k = (np.clip(u, 0, s - 0.001) * SR).astype(int)
        top = 1500 * np.clip(doppler[k], 0.5, 2.2) ** 1.2
        return band(f, 55, top, 0.75) * swallowed(f, metres[k] * 1.7)
    x = tv_filter(white(r, s), tint, 1024)
    x = x / np.max(np.abs(x)) * 3.2 * rear * level
    x = np.where(x > 0, x * 1.3, x * 0.85) * (1 + 0.35 * wander(r, s, 42) * np.minimum(1, rear))
    front_ = tv_filter(white(r, s), lambda u, f: sum(g / (1 + ((f - tone * doppler[(np.clip(u, 0, s - 0.001) * SR).astype(int)]) / (0.07 * f + 40)) ** 2) for tone, g in ((1650, 1), (2480, 0.5))), 1024)
    ahead = (0.15 + np.clip(cosine, 0, 1)) * level ** 0.8
    x += 0.16 * front_ / np.std(front_) * ahead
    x = tape(x, 1.7)
    return ending(ride(x + db(-9) * conv(x, answer(r, 3.0, 3.2, 700, ((0.4, 0.6), (0.9, 0.5)), 0.15)), 0.16, 1.2), 0.3)


@sound('propellers', variants=2, lufs=-22, loop=True)
def propellers(r, v):
    """Transport with four engines that never run quite alike: a drone with slow beats."""
    s = 12.0
    n = size(s)
    x = np.zeros(n)
    for freq in ((66.5, 67.25, 68.0, 69.25), (72.0, 72.5, 73.75, 74.5))[v]:
        phase = 2 * np.pi * (round(freq * s) * np.arange(n) / n + round_wander(r, s, 0.4, 0.35))
        tone = sum(np.sin(k * phase + r.uniform(0, 6)) / k ** 0.85 for k in range(1, 15))
        x += even(tone) * r.uniform(0.8, 1.1)
    exhaust = motor(r, n, 2100, 14, 0.9, 0.7, 0.2, 0.3)
    air = round_noise(r, s, lambda f: band(f, 120, 900, 0.9)) * (1 + 0.25 * round_wander(r, s, 6))
    y = 0.55 * even(x) + 0.3 * exhaust + 0.4 * air + turbo(r, n, 1850, 0.02)
    return T.ready(T.round_dull(T.round_dull(y, 1500), 2600), -22)


@sound('airship', variants=2, lufs=-26, loop=True)
def airship(r, v):
    """Six slow propellers behind the city, more felt than heard."""
    s = 14.0
    n = size(s)
    x = np.zeros(n)
    for freq in np.sort(r.uniform(21.5, 26.0, 6)):
        beats = round(freq * s)
        phase = 2 * np.pi * (beats * np.arange(n) / n + round_wander(r, s, 0.3, 0.3))
        x += sum(np.sin(k * phase + r.uniform(0, 6)) / k ** 0.55 for k in range(1, 12)) * r.uniform(0.7, 1.2)
    machines = motor(r, n, 900, 12, 2.4, 0.6, 0.4, 0.2)
    y = even(x) + 0.7 * machines + 0.35 * round_noise(r, s, lambda f: band(f, 45, 260, 1.0))
    return T.ready(T.round_dull(T.round_dull(y * (1 + 0.18 * round_wander(r, s, 0.35)), 330), 900), -26)


# ================================================================ surroundings

@sound('front', variants=1, lufs=-31, loop=True)
def front(r, v):
    """The far front under everything: hundreds of guns behind the horizon, none that could be told apart."""
    s = 24.0
    n = size(s)
    waves = [beyond(r, 3.4, r.uniform(0.012, 0.026), 3500 + 700 * i, 8, 0.25, 105, 3.0, 2, 0.2) for i in range(10)]
    waves = [w / np.max(np.abs(w)) for w in waves]
    out = np.zeros((n, 2))
    crowd = np.exp(round_wander(r, s, 0.12, 0.6))
    at, t = [], 0.0
    while t < s:
        t += r.exponential(0.16) / crowd[int(t * SR) % n]
        at.append(t)
    for when in at:
        wave, gain, side = waves[r.integers(len(waves))], np.exp(r.normal(-0.6, 0.75)), r.uniform(-0.85, 0.85)
        round_add(out[:, 0], wave, when, gain * np.cos((side + 1) * np.pi / 4))
        round_add(out[:, 1], wave, when + side * 0.0005, gain * np.sin((side + 1) * np.pi / 4))
    bed = [round_noise(r, s, lambda f: band(f, 28, 90, 1.6)) * np.exp(round_wander(r, s, 0.5, 0.35)) for _ in range(3)]
    for side in EARS:
        out[:, side] = even(out[:, side]) + 0.5 * even(0.7 * bed[2] + 0.7 * bed[side])
    return T.ready(out, -31)


@sound('searchlight', variants=1, lufs=-33, loop=True)
def searchlight(r, v):
    """The arc of the lamp hisses, its generator runs somewhere behind the wall."""
    s = 10.0
    n = size(s)
    t = np.arange(n) / SR
    hum = sum(np.sin(2 * np.pi * 100 * k * t + r.uniform(0, 6)) / k ** 1.1 * (1 + 0.15 * round_wander(r, s, 2)) for k in range(1, 7))
    arc = round_noise(r, s, lambda f: band(f, 1500, 5200, 0.9)) * np.exp(round_wander(r, s, 9, 0.35))
    generator = motor(r, n, 1500, 4, 1.1, 0.5, 0.25, 0.6)
    return T.ready(T.round_dull(0.35 * even(hum) + 0.45 * arc + 0.8 * T.round_dull(generator, 900), 3800), -33)


@sound('crow', variants=8, lufs=-27, start=0.01, end=0.15)
def crow(r, v):
    """One to three calls, some way up."""
    x = T.crow(r, (1, 2, 3, 1, 2, 3, 2, 1)[v])
    return in_land(r, T.distant(to_pitch(x, r.uniform(0.86, 1.14)), 60), -11, 1.2, 2400, ((0.12, 0.6), (0.3, 0.5)), 1)


def to_pitch(x, pitch):
    return np.interp(np.arange(0, len(x) - 1, pitch), np.arange(len(x)), x)


@sound('crowsFlee', variants=3, lufs=-25, start=0.02, end=0.4)
def crows_flee(r, v):
    """The whole flock takes off at once."""
    s = 4.0
    x = silence(s)
    for _ in range(9):
        call = to_pitch(T.crow(r, int(r.integers(1, 4))), r.uniform(0.85, 1.25))
        at = r.exponential(0.7)
        add(x, call, at, r.uniform(0.25, 1) * np.exp(-at / 2.5))
    for _ in range(7):
        beat, at = r.uniform(7, 10), r.uniform(0, 0.4)
        flap = silence(s)
        for i in range(int(r.integers(6, 16))):
            puff = paint(r, 0.09, lambda t, f: band(f, 180, 1700, 1.0) * np.minimum(1, t / 0.012) * np.exp(-t / 0.022), 256)
            add(flap, unit(puff), at + i / beat * r.uniform(0.95, 1.05), np.exp(-i / 6))
        x += 0.35 * flap * r.uniform(0.3, 1)
    return ending(in_land(r, T.distant(x, 70), -11, 1.2, 2200, ((0.12, 0.6), (0.3, 0.5)), 1), 0.4)


# ================================================================ the menu itself

def contact(r, low, high, bounce=3):
    """Two pieces of metal close: a snap that bounces for some thousandths of a second."""
    x = silence(0.05)
    at, gain = 0.0, 1.0
    for _ in range(bounce):
        add(x, struck(r, 0.03, 'bar', r.uniform(low, high), 12, 0.05, r.uniform(0.0001, 0.0003), 0.7), at, gain)
        at += r.uniform(0.0008, 0.0035)
        gain *= r.uniform(0.25, 0.55)
    return x


def housing(r, x, seconds, tone=520, share=0.5):
    """The panel behind the switch answers."""
    y = fit(x, seconds)
    force = lp(y, 2600, 1)
    box = sum(g * band2(force, tone * k * r.uniform(0.94, 1.06), q) for k, g, q in ((1, 1, 5), (1.7, 0.7, 6), (2.9, 0.45, 7)))
    return y + share * box / (np.max(np.abs(box)) + 1e-9) * np.max(np.abs(y))


@sound('uiHover', variants=6, lufs=-34, end=0.02, low=180)
def ui_hover(r, v):
    """The detent of a turning knob."""
    return in_room(r, housing(r, lp(contact(r, 1900, 2900, 2), 6500, 1), 0.10, 760, 0.6), -20)


@sound('uiPress', variants=5, lufs=-24, end=0.05, low=70)
def ui_press(r, v):
    """A big push button and the relay behind it."""
    x = silence(0.34)
    add(x, contact(r, 1100, 1700), 0, 0.8)
    add(x, housing(r, contact(r, 700, 1000, 4), 0.2, r.uniform(210, 260), 1.1), r.uniform(0.018, 0.028), 1.0)
    add(x, lp(contact(r, 1500, 2300, 2), 5200, 1), r.uniform(0.10, 0.13), 0.35)
    return in_room(r, housing(r, x, 0.34, 330, 0.5), -17)


@sound('uiSwitch', variants=4, lufs=-26, end=0.04, low=90)
def ui_switch(r, v):
    """A toggle switch: spring, then the lever hits its stop."""
    x = silence(0.2)
    add(x, contact(r, 2300, 3200, 2), 0, 0.35)
    add(x, contact(r, 1300, 1900, 3), r.uniform(0.016, 0.024), 1.0)
    return in_room(r, housing(r, x, 0.2, 610, 0.7), -18)


@sound('uiSelect', variants=5, lufs=-28, end=0.04, low=90)
def ui_select(r, v):
    """A key of a teleprinter."""
    x = silence(0.16)
    add(x, contact(r, 1500, 2200, 2), 0, 1.0)
    add(x, lp(contact(r, 900, 1300, 2), 4200, 1), r.uniform(0.030, 0.042), 0.45)
    return in_room(r, housing(r, x, 0.16, 480, 0.6), -18)


def flap(r, seconds, opening):
    """A small steel cover on a hinge."""
    x = silence(seconds)
    grind = paint(r, 0.14, lambda t, f: band(f, 700, 3600, 1.0) * np.sin(np.pi * np.minimum(1, t / 0.14)), 256)
    lid = struck(r, 0.3, 'tank', r.uniform(420, 520), 26, 0.25, 0.0008, 0.6)
    add(x, unit(grind) * (1 + 0.5 * wander(r, 0.14, 60)), 0.0 if opening else 0.0, 0.16)
    add(x, lid, 0.12 if opening else 0.09, 0.55 if opening else 1.0)
    add(x, contact(r, 1200, 1700, 3), 0.0 if opening else 0.10, 0.5)
    return in_room(r, x, -17)


@sound('uiOpen', variants=3, lufs=-28, end=0.05, low=90)
def ui_open(r, v):
    return flap(r, 0.42, True)


@sound('uiClose', variants=3, lufs=-28, end=0.05, low=90)
def ui_close(r, v):
    return flap(r, 0.38, False)


def slide(r, seconds, start, top, end):
    """A steel panel on rollers, pulled by a small motor, ends at its stop."""
    f = curve_exp(seconds, (0, start), (seconds * 0.3, top), (seconds * 0.75, top * 0.96), (seconds, end))
    pull = curve(seconds, (0, 0), (0.05, 1), (seconds * 0.8, 0.9), (seconds, 0))
    drive_ = whine(r, seconds, f, (1, 0.75, 0.5, 0.35, 0.22, 0.12), 0.16, 0.012) * pull
    roll = paint(r, seconds, lambda t, g: band(g, 140, 1300, 1.0), 512)
    roll = roll / np.std(roll) * (1 + 0.45 * wander(r, seconds, 34)) * pull
    ticks = scatter(r, seconds, 46, lambda t: (struck(r, 0.04, 'bar', r.uniform(900, 1700), 10, 0.06, 0.0004), np.exp(r.normal(-1.2, 0.5))))
    x = silence(seconds + 0.45)
    add(x, contact(r, 800, 1200, 3), 0, 0.7)
    add(x, 0.10 * even(drive_) + 0.16 * roll + 0.35 * ticks[:len(roll)] * pull, 0.01)
    add(x, struck(r, 0.4, 'tank', r.uniform(150, 190), 34, 0.45, 0.0014, 0.5), seconds - 0.02, 0.95)
    add(x, contact(r, 900, 1400, 4), seconds + 0.015, 0.5)
    return in_room(r, lp(x, 6500, 1), -15)


@sound('uiSlideIn', variants=3, lufs=-25, end=0.08, low=60)
def ui_slide_in(r, v):
    return slide(r, 0.42, 150, r.uniform(330, 370), 190)


@sound('uiSlideOut', variants=3, lufs=-26, end=0.08, low=60)
def ui_slide_out(r, v):
    return slide(r, 0.36, 180, r.uniform(390, 430), 150)


@sound('uiSweep', variants=3, lufs=-34, start=0.02, end=0.4, low=120)
def ui_sweep(r, v):
    """An old radar set: a soft ping of the tube, the room keeps it for a while."""
    s = 1.9
    t = times(s)
    f = r.uniform(940, 1010)
    x = np.sin(2 * np.pi * f * t + 0.6 * np.sin(2 * np.pi * 3.1 * t) * np.exp(-t / 0.2)) * np.minimum(1, t / 0.012) * np.exp(-t / 0.16)
    x += 0.25 * np.sin(2 * np.pi * 2.01 * f * t) * np.minimum(1, t / 0.006) * np.exp(-t / 0.07)
    hiss = paint(r, s, lambda u, g: band(g, 500, 2600, 1.0) * np.exp(-u / 0.25) * np.minimum(1, u / 0.05), 512)
    x += 0.10 * hiss / np.max(np.abs(hiss))
    tail = answer(r, s, 1.5, 1600, (), 0.02)
    return ending(lp(x + 0.9 * conv(x, tail), 3200, 1), 0.4)


@sound('uiDenied', variants=2, lufs=-25, end=0.05, low=60)
def ui_denied(r, v):
    """The relay picks up, finds no current and drops again."""
    x = silence(0.42)
    add(x, housing(r, contact(r, 600, 850, 4), 0.2, 190, 1.2), 0, 1)
    buzz_ = lp(np.sign(np.sin(2 * np.pi * 100 * times(0.11))), 900, 1) * np.sin(np.pi * np.linspace(0, 1, size(0.11))) * 0.18
    add(x, buzz_, 0.03)
    add(x, housing(r, contact(r, 520, 760, 4), 0.2, 165, 1.2), 0.15, 0.85)
    return in_room(r, x, -17)


def in_room(r, x, level_db):
    """Desk, walls and ceiling of a small command post."""
    seconds = len(x) / SR + 0.18
    tail = paint(r, 0.3, lambda t, f: 10 ** (-3 * t / (0.28 / (1 + (f / 3200)))) * np.minimum(1, t / 0.004) * np.minimum(1, f / 200), 256)
    y = fit(x, seconds)
    return y + db(level_db) * conv(y, tail / np.sqrt(np.sum(tail ** 2)))
