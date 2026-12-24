#!/usr/bin/env python3
"""Makes the sounds of bodies: hits on flesh and cloth, helmets, gear, falls, breath pressed out as mere air. No voices.

    python3 scripts/sound/bodySounds.py [--wav folder]

Needs numpy, scipy and ffmpeg. Everything comes from noise and from damped bodies that are struck, as they are out of doors:
a dry sound, the ground that throws it back, a little air. Writes public/res/sound/body/*.mp3 and src/engine/vfx/sound/bodyRecordings.ts.
"""
import argparse
import hashlib
import math
import os
import subprocess
import wave
import numpy as np
from scipy.signal import butter, lfilter, oaconvolve, sosfilt

RATE = 44100
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
FOLDER = 'body'
# Seconds of silence before the first take and between two of them, and the loudness that every take gets, measured like all other tables.
LEAD, GAP = 0.02, 0.09
LOUDNESS, PEAK = -20.0, 0.89
random = np.random.default_rng(1)


def between(low, high):
    return low + (high - low) * random.random()


def samples(seconds):
    return max(1, int(seconds * RATE))


def noise(seconds):
    return random.standard_normal(samples(seconds))


def band(x, low, high, order=2):
    high = min(high, RATE * 0.48)
    if low <= 0:
        return sosfilt(butter(order, high, 'low', fs=RATE, output='sos'), x)
    return sosfilt(butter(order, [low, high], 'band', fs=RATE, output='sos'), x)


def decay(n, seconds, attack=0.0004):
    """Rises at once, then a third is left after so many seconds."""
    t = np.arange(n) / RATE
    return np.minimum(1, t / max(attack, 1e-5)) * np.exp(-np.maximum(0, t - attack) / seconds)


def burst(low, high, seconds, attack=0.0004, long=6.0, order=2):
    x = band(noise(seconds * long + 0.02), low, high, order)
    return x * decay(len(x), seconds, attack) / (np.std(x) + 1e-9)


def thump(high, low, seconds, sweep=0.03, attack=0.002):
    """A soft heavy body gives way: its tone sinks."""
    t = np.arange(samples(seconds * 6)) / RATE
    pitch = low + (high - low) * np.exp(-t / sweep)
    return np.sin(2 * math.pi * np.cumsum(pitch) / RATE + between(0, 0.6)) * decay(len(t), seconds, attack)


def ring(modes, strike=0.0006, bright=9000):
    """Something hard is struck: (pitch, seconds until a third is left, strength) of everything that rings in it."""
    longest = max(s for _, s, _ in modes)
    n = samples(longest * 6 + 0.02)
    t = np.arange(n) / RATE
    out = np.zeros(n)
    for pitch, seconds, strength in modes:
        out += strength * np.sin(2 * math.pi * pitch * t + between(0, 6.28)) * np.exp(-t / seconds)
    hit = band(noise(strike * 5), 200, bright) * decay(samples(strike * 5), strike, 0.0001)
    return oaconvolve(out, hit)[:n] / (np.std(hit) * math.sqrt(len(hit)) + 1e-9)


def grains(seconds, count, low, high, size, shape=lambda s: 1.0):
    """Many tiny cracks: crumbs of soil, threads that tear, drops."""
    out = np.zeros(samples(seconds + 0.08))
    for _ in range(count):
        at = random.random()
        g = burst(low * between(0.7, 1.4), high * between(0.7, 1.2), size * between(0.5, 1.6), 0.0002, 4)
        put(out, g, at * seconds, shape(at) * between(0.2, 1) ** 1.5)
    return out


def put(out, x, at, gain=1.0):
    first = samples(at) if at > 0 else 0
    n = min(len(x), len(out) - first)
    if n > 0:
        out[first:first + n] += x[:n] * gain


def mix(seconds, *layers):
    out = np.zeros(samples(seconds))
    for at, gain, x in layers:
        put(out, x, at, gain)
    return out


def swell(n, points):
    return np.interp(np.arange(n) / n, [p for p, _ in points], [v for _, v in points])


def cloth(seconds, points=((0, 0), (0.2, 1), (0.5, 0.5), (1, 0)), low=900, high=6500):
    """Cloth that moves: noise that never stays the same, folds that slip over each other."""
    x = band(noise(seconds), low, high)
    ripple = np.abs(band(noise(seconds), 0, between(28, 50))) ** 1.2
    return x / np.std(x) * ripple / (np.max(ripple) + 1e-9) * swell(len(x), points)


def wet(seconds, count, low=350, high=1500):
    """Small bubbles that burst: a rough little noise each, never a clean tone."""
    out = np.zeros(samples(seconds + 0.06))
    for _ in range(count):
        length, pitch = between(0.004, 0.014), between(low, high)
        n = samples(length * 4)
        t = np.arange(n) / RATE
        rough = band(noise(length * 4 + 0.03), 0, 420)[-n:]
        put(out, np.sin(2 * math.pi * (pitch * t + pitch * 2.2 * t * t)) * (0.25 + rough / (np.std(rough) + 1e-9)) * 0.8 * decay(n, length, 0.001), random.random() * seconds, between(0.2, 1))
    return out


def out_of_doors(x, soft=0.3):
    """The ground throws it back a moment later, the air keeps a rest of it, the tape gives way a little."""
    n = len(x) + samples(0.22)
    y = np.zeros(n)
    put(y, x, 0)
    put(y, band(x, 0, 2600, 1), between(0.0021, 0.0042), 0.38)
    put(y, band(x, 0, 1700, 1), between(0.0085, 0.017), 0.16)
    tail = band(noise(0.2), 180, 3600, 1) * np.exp(-np.arange(samples(0.2)) / RATE / 0.055)
    put(y, oaconvolve(x, tail / np.sqrt(np.sum(tail ** 2)))[:n], 0.012, 0.075)
    y = lfilter([1 - math.exp(-2 * math.pi * 11500 / RATE)], [1, -math.exp(-2 * math.pi * 11500 / RATE)], y)
    y = sosfilt(butter(2, 38, 'high', fs=RATE, output='sos'), y)
    top = np.max(np.abs(y)) + 1e-9
    return np.tanh(y / top * (1 + soft)) / math.tanh(1 + soft)


def gear(seconds=0.24, count=7, metal=0.6):
    """Buckles, magazines and a canteen on a belt."""
    out = np.zeros(samples(seconds + 0.16))
    for i in range(count):
        at = seconds * (i + random.random()) / count
        if random.random() < metal:
            base = between(2300, 5200)
            x = ring([(base, between(0.008, 0.026), 1), (base * between(1.31, 1.47), between(0.006, 0.018), 0.7), (base * between(1.8, 2.2), 0.007, 0.4)], 0.0003)
        else:
            base = between(420, 1150)
            x = ring([(base, between(0.012, 0.024), 1), (base * between(1.5, 1.8), 0.012, 0.6), (base * between(2.3, 2.9), 0.008, 0.35)], 0.0009, 5000)
        put(out, x, at, between(0.25, 1) * (1 - 0.6 * at / seconds))
    put(out, cloth(seconds, low=1200, high=7000), 0, 0.25)
    return out


# What is made: every function gives one take, no two of them the same.
def bullet_light():
    p = between(0.88, 1.14)
    return mix(0.34, (0, 0.55, burst(800 * p, 4300 * p, 0.0065, 0.0002)), (0.0008, 0.95, thump(215 * p, 92 * p, 0.034, 0.014)), (0.001, 0.32, burst(90, 420 * p, 0.03, 0.001)),
               (0.004, 0.2, cloth(between(0.09, 0.15), ((0, 1), (0.25, 0.5), (1, 0)), 1700, 7600)), (0.012, 0.1, wet(0.07, 5)))


def bullet_hard():
    p = between(0.86, 1.1)
    return mix(0.42, (0, 0.6, burst(600 * p, 3900 * p, 0.009, 0.0002)), (0.0008, 1.25, thump(175 * p, 66 * p, 0.058, 0.02)), (0.001, 0.45, burst(60, 340 * p, 0.05, 0.001)),
               (0.006, 0.26, cloth(between(0.14, 0.22), ((0, 1), (0.3, 0.5), (1, 0)), 1300, 6800)), (0.015, 0.17, wet(0.11, 9, 280, 1100)), (0.03, 0.09, gear(0.16, 4)))


def bullet_pierce():
    p, later = between(0.9, 1.1), between(0.009, 0.014)
    return mix(0.5, (0, 0.6, burst(2600, 11000, 0.0016, 0.0001)), (0.0006, 0.8, burst(700 * p, 4800 * p, 0.009, 0.0002)), (later, 0.6, burst(500 * p, 3000 * p, 0.013, 0.0004)),
               (0.001, 1.3, thump(190 * p, 58 * p, 0.07, 0.018)), (0.002, 0.4, burst(55, 300, 0.055, 0.001)), (later + 0.004, 0.3, cloth(0.24, ((0, 1), (0.2, 0.6), (1, 0)), 1100, 7000)),
               (later + 0.01, 0.2, wet(0.15, 13, 260, 1200)))


def blow():
    p = between(0.85, 1.15)
    x = band(noise(0.5), 45, 520 * p)
    x = x / np.std(x) * swell(len(x), ((0, 0), (0.02, 1), (0.12, 0.55), (0.4, 0.12), (1, 0)))
    return mix(0.62, (0, 0.5, x), (0.002, 0.9, thump(125 * p, 52 * p, 0.075, 0.03, 0.004)), (0.01, 0.42, cloth(between(0.3, 0.44), ((0, 0.3), (0.1, 1), (0.45, 0.4), (1, 0)), 380, 4200)), (0.05, 0.12, gear(0.25, 6)))


def tear():
    long = between(0.26, 0.4)
    rip = grains(long, int(long * 190), 1300, 6200, 0.0016, lambda s: math.sin(math.pi * min(1, s * 1.15 + 0.08)))
    return mix(long + 0.2, (0, 0.5, burst(500, 3200, 0.008)), (0, 0.8, thump(160, 72, 0.045)), (0.012, 1.0, rip / (np.std(rip) + 1e-9) * 0.5), (0.02, 0.4, cloth(long, low=700, high=5200)), (0.05, 0.2, wet(long, 16, 240, 950)))


def helmet_ring():
    """A steel shell on a head: it rings high and is dead at once."""
    base = between(980, 1240)
    modes = [(base, 0.05, 0.8), (base * 1.013, 0.045, 0.5), (base * 1.72, 0.075, 1), (base * 1.738, 0.06, 0.6), (base * 2.61, 0.06, 0.9), (base * 3.55, 0.042, 0.7), (base * 4.72, 0.03, 0.5), (base * 6.1, 0.018, 0.35)]
    return mix(0.55, (0, 0.9, ring(modes, 0.00025, 14000)), (0, 0.5, burst(2200, 12000, 0.002, 0.0001)), (0.001, 0.55, thump(230, 120, 0.028, 0.01)), (0.004, 0.1, cloth(0.12, low=1500, high=6000)))


def helmet_drop():
    """The same shell with nobody in it hits the ground with its rim and wobbles."""
    base, out = between(610, 760), np.zeros(samples(0.95))
    at, gain, gap = 0.0, 1.0, between(0.085, 0.12)
    for _ in range(random.integers(2, 5)):
        k = between(0.985, 1.015)
        put(out, ring([(base * k, 0.07, 0.8), (base * 1.63 * k, 0.12, 1), (base * 1.655 * k, 0.1, 0.6), (base * 2.7 * k, 0.09, 0.8), (base * 3.9 * k, 0.05, 0.5), (base * 5.3 * k, 0.03, 0.3)], 0.0006, 9000), at, gain)
        put(out, burst(250, 2400, 0.007), at, 0.25 * gain)
        put(out, thump(180, 95, 0.02, 0.01), at, 0.4 * gain)
        at += gap
        gap *= between(0.62, 0.78)
        gain *= between(0.4, 0.6)
    return out


def hat_drop():
    return mix(0.24, (0, 0.8, burst(110, 900, 0.022, 0.002)), (0, 0.4, thump(120, 80, 0.02)), (0.01, 0.4, cloth(0.13, ((0, 1), (1, 0)), 700, 4200)))


def gear_rattle():
    return mix(0.5, (0, 1, gear(between(0.2, 0.3), random.integers(6, 11))), (0, 0.12, burst(300, 2600, 0.01)))


def cloth_rustle():
    long = between(0.2, 0.34)
    return mix(long + 0.05, (0, 1, cloth(long, ((0, 0), (between(0.1, 0.3), 1), (0.55, 0.45), (0.7, 0.6), (1, 0)))), (0, 0.1, burst(90, 500, 0.03, 0.01)))


def body_fall(ground):
    """Hip first, then the shoulder. What lies there answers."""
    out, at = np.zeros(samples(0.95)), 0.0
    for i, gain in enumerate([between(0.7, 1), between(0.55, 0.95), between(0.1, 0.3)]):
        p = between(0.86, 1.14)
        if ground == 'hard':
            put(out, burst(420 * p, 3300 * p, 0.011, 0.0004), at, 0.5 * gain)
            put(out, thump(165 * p, 78 * p, 0.05, 0.018), at, 1.0 * gain)
        else:
            put(out, burst(120 * p, 1100 * p, 0.022, 0.0015), at, 0.4 * gain)
            put(out, thump(128 * p, 47 * p, 0.088, 0.03, 0.004), at, 1.25 * gain)
        put(out, burst(42, 260, 0.075, 0.003), at, 0.42 * gain)
        if ground == 'soft':
            put(out, grains(0.12, 26, 700, 3800, 0.0016, lambda s: 1 - s), at + 0.002, 0.16 * gain)
        if ground == 'wet':
            put(out, burst(300, 2700, 0.03, 0.002), at + 0.002, 0.42 * gain)
            put(out, wet(0.2, 22, 260, 1500), at + 0.01, 0.34 * gain)
            put(out, grains(0.22, 20, 1500, 6000, 0.0022, lambda s: 1 - s), at + 0.03, 0.12 * gain)
        at += between(0.055, 0.1) if i == 0 else between(0.1, 0.17)
    put(out, cloth(0.34, ((0, 0.6), (0.2, 1), (1, 0)), 800, 5200), 0, 0.2)
    put(out, gear(0.3, 9, 0.7 if ground == 'hard' else 0.5), 0.012, 0.3 if ground == 'hard' else 0.17)
    return out


def breath_out():
    """The air that a blow presses out of the lungs: a rush without any tone."""
    long = between(0.19, 0.3)
    x = band(noise(long), 240, 1900, 1) + 0.35 * band(noise(long), 1900, 6200, 1)
    x = x / np.std(x) * swell(len(x), ((0, 0), (0.1, 1), (0.3, 0.6), (0.6, 0.22), (1, 0)))
    return mix(long + 0.05, (0, 1, x), (0, 0.5, thump(105, 70, 0.03)))


def rifle_drop():
    out, at = np.zeros(samples(0.6)), 0.0
    for gain in (1.0, between(0.55, 0.9), between(0.15, 0.35)):
        wood, steel = between(380, 520), between(2100, 2900)
        put(out, ring([(wood, 0.02, 1), (wood * 1.83, 0.016, 0.8), (wood * 2.9, 0.011, 0.6), (wood * 4.4, 0.008, 0.4)], 0.0011, 5200), at, gain)
        put(out, ring([(steel, 0.03, 0.5), (steel * 1.47, 0.024, 0.45), (steel * 2.13, 0.015, 0.3)], 0.0004), at + between(0, 0.004), 0.75 * gain)
        put(out, thump(190, 95, 0.024, 0.01), at, 0.6 * gain)
        put(out, burst(350, 2600, 0.008), at, 0.22 * gain)
        at += between(0.07, 0.13)
    put(out, gear(0.22, 5, 0.9), 0.02, 0.16)
    return out


def pat_out():
    out, at = np.zeros(samples(0.75)), 0.0
    for _ in range(random.integers(3, 6)):
        gain = between(0.6, 1)
        put(out, burst(230, 2100, 0.011, 0.0006), at, 0.7 * gain)
        put(out, thump(170, 105, 0.02, 0.01), at, 0.8 * gain)
        put(out, cloth(0.07, ((0, 1), (1, 0)), 1200, 6000), at, 0.3 * gain)
        at += between(0.095, 0.145)
    return out


def whip_crack():
    """A bullet that passes close by: the crack of the air behind it, then what it drags along."""
    long = between(0.13, 0.2)
    n = samples(long)
    t = np.arange(n) / RATE
    x, y, sweep = noise(long), np.zeros(n), between(2600, 3600) * np.exp(-t / 0.05) + 900
    low = band_state = 0.0
    for i in range(n):  # a filter that sinks as it flies away
        f = 2 * math.sin(math.pi * sweep[i] / RATE)
        low += f * band_state
        band_state += f * (x[i] - low - 0.55 * band_state)
        y[i] = band_state
    y *= np.exp(-t / 0.045) / (np.std(y) + 1e-9)
    edge = np.concatenate([np.linspace(1, -1, samples(between(0.00022, 0.0004))), np.zeros(200)])
    return mix(long + 0.06, (0, 2.2, edge), (0, 0.55, burst(2400, 13000, 0.0022, 0.00008)), (0.0015, 0.2, y))


def arc_snap():
    """Current jumps over cloth and skin."""
    long, out = between(0.34, 0.6), np.zeros(samples(0.72))
    for _ in range(random.integers(9, 17)):
        at = random.random() ** 1.4 * long
        put(out, burst(between(1400, 2600), between(7000, 13000), between(0.0006, 0.0024), 0.00006), at, between(0.25, 1) * (1 - 0.6 * at / long))
    # In between it sizzles, a hundred times a second and never evenly: noise, no tone.
    n = samples(long)
    t, drift = np.arange(n) / RATE, band(noise(long + 0.05), 0, 30)[-n:]
    beats = np.abs(np.sin(2 * math.pi * 50 * t + drift / (np.std(drift) + 1e-9) * 0.5)) ** 5
    sizzle = band(noise(long), 700, 7500) * beats
    put(out, sizzle / (np.std(sizzle) + 1e-9) * swell(n, ((0, 1), (0.6, 0.5), (1, 0))), 0, 0.09)
    return out


SOUNDS = {
    'bulletLight': (6, bullet_light), 'bulletHard': (6, bullet_hard), 'bulletPierce': (4, bullet_pierce), 'bodyBlow': (4, blow), 'bodyTear': (4, tear),
    'helmetRing': (5, helmet_ring), 'helmetDrop': (5, helmet_drop), 'hatDrop': (3, hat_drop), 'gearRattle': (6, gear_rattle), 'clothRustle': (5, cloth_rustle),
    'fallSoft': (6, lambda: body_fall('soft')), 'fallHard': (5, lambda: body_fall('hard')), 'fallWet': (4, lambda: body_fall('wet')), 'breathOut': (6, breath_out),
    'rifleDrop': (5, rifle_drop), 'patOut': (4, pat_out), 'whipCrack': (6, whip_crack), 'arcSnap': (5, arc_snap),
}


def weigh(x):
    """Loudest 200 ms, weighted as the ear does (ITU-R BS.1770)."""
    k = math.tan(math.pi * 1681.974450955533 / RATE)
    q, high, middle = 0.7071752369554196, 10 ** (3.999843853973347 / 20), 10 ** (3.999843853973347 / 20 * 0.4996667741545416)
    a = 1 + k / q + k * k
    y = lfilter([(high + middle * k / q + k * k) / a, 2 * (k * k - high) / a, (high - middle * k / q + k * k) / a], [1, 2 * (k * k - 1) / a, (1 - k / q + k * k) / a], x)
    k, q = math.tan(math.pi * 38.13547087602444 / RATE), 0.5003270373238773
    a = 1 + k / q + k * k
    y = lfilter([1, -2, 1], [1, 2 * (k * k - 1) / a, (1 - k / q + k * k) / a], y)
    n = samples(0.2)
    y = np.pad(y, (0, max(0, n - len(y))))
    total = np.cumsum(np.concatenate([[0], y ** 2]))
    return 10 * math.log10(np.max(total[n:] - total[:-n]) / n + 1e-12) - 0.691


def trim(x):
    """Ends where nobody hears it any more, softly."""
    loud = np.nonzero(np.abs(x) > np.max(np.abs(x)) * 0.0045)[0]
    x = x[:loud[-1] + 1].copy()
    n = min(len(x), samples(0.012))
    x[-n:] *= np.linspace(1, 0, n)
    return x


def main():
    global random
    parser = argparse.ArgumentParser()
    parser.add_argument('--wav')
    wav = parser.parse_args().wav
    folder = os.path.join(ROOT, 'public/res/sound', FOLDER)
    os.makedirs(folder, exist_ok=True)
    rows, digest = [], hashlib.md5()
    for number, (name, (count, make)) in enumerate(SOUNDS.items()):
        random = np.random.default_rng(4100 + number)
        whole, takes, at = [np.zeros(samples(LEAD))], [], LEAD
        for _ in range(count):
            x = trim(out_of_doors(make()))
            x = x * 10 ** ((LOUDNESS - weigh(x)) / 20)
            x *= min(1, PEAK / np.max(np.abs(x)))
            seconds = len(x) / RATE
            takes.append(f'["{FOLDER}/{name}", {round(at, 4)}, {round(seconds, 4)}, {round(weigh(x), 1)}]')
            whole += [x, np.zeros(samples(GAP))]
            at += seconds + GAP
        data = (np.clip(np.concatenate(whole), -1, 1) * 32767).astype('<i2').tobytes()
        digest.update(data)
        target = os.path.join(folder, name + '.mp3')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-b:a', '64k', '-map_metadata', '-1', target], input=data, check=True)
        if wav:
            with wave.open(os.path.join(wav, name + '.wav'), 'wb') as file:
                file.setnchannels(1)
                file.setsampwidth(2)
                file.setframerate(RATE)
                file.writeframes(data)
        rows.append(f'    {name}: [{", ".join(takes)}],')
    table = ['// Written by scripts/sound/bodySounds.py, do not edit.', 'import type { Take } from "./recordings";', f'export const VERSION = "{digest.hexdigest()[:8]}";',
             'export const SINGLES = {', *rows, '} as const satisfies Record<string, readonly Take[]>;', '']
    with open(os.path.join(ROOT, 'src/engine/vfx/sound/bodyRecordings.ts'), 'w') as file:
        file.write('\n'.join(table))


main()
