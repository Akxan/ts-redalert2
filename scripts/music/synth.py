"""Machines that make tones on purpose, and the sounds of the world around the music: wind, radio, sirens, boots, engines, thunder."""
import numpy as np

import drums
import guitar
import kernel
from core import HOP, SR, add, bp, convolve, eq, fade, fit, frames, hz, lp, noise, norm, painted, pan, rms, rng, size, stretch, times, wander

STEP = HOP / SR


# ---------------------------------------------------------------- oscillators and ladder

def stack(f0, amp, detune, seed, voices=5, pulse=0.0, drift=1.0):
    """Several oscillators a little out of tune, spread over both sides."""
    r = rng('stack', seed)
    out = np.zeros((len(f0) * HOP, 2), np.float32)
    for k in range(voices):
        where = 0 if voices == 1 else -1 + 2 * k / (voices - 1)
        cents = detune * where * r.uniform(0.8, 1.2)
        x = kernel.oscillator(f0 * 2 ** (cents / 1200), amp, pulse if k % 2 else 0.0 if pulse == 0 else pulse * 0.8, drift, r.integers(1 << 30))
        out += pan(x, 0.8 * where * (1 if k % 2 else -1), 1 / voices ** 0.5)
    return out


def gate_curves(notes, count, attack=0.002, release=0.03, hold=0.6, fall=0.0):
    """Pitch, loudness, seconds since the start and strength for a machine that plays (second, length, midi, strength)."""
    f0, amp = np.full(count, 55.0, np.float32), np.zeros(count, np.float32)
    age, force = np.full(count, 9.0, np.float32), np.zeros(count, np.float32)
    for at, length, note, strength in notes:
        a, b = int(at / STEP), min(count, int((at + length * hold) / STEP))
        end = min(count, b + int(release * 5 / STEP))
        if a >= count:
            continue
        f0[a:] = hz(note)
        t = np.arange(end - a) * STEP
        env = np.minimum(1, t / attack) * (np.exp(-t / fall) if fall else 1.0)
        env = env * np.where(t > (b - a) * STEP, np.exp(-(t - (b - a) * STEP) / release), 1)
        amp[a:end] = env * strength
        age[a:] = np.arange(count - a) * STEP
        force[a:] = strength
    return f0, amp, age, force


def sequence(notes, n, cut, seed, res=0.35, bite=3.5, decay=0.11, detune=7, voices=3, pulse=0.0, sub=0.0, drive=1.6, hold=0.7, glide=0.0, release=0.03):
    """A bass or a figure from an old monophonic machine: oscillators, ladder that opens with each note. cut: Hz or curve. bite: octaves it opens."""
    count = n // HOP
    f0, amp, age, force = gate_curves(notes, count, hold=hold, release=release)
    if glide:
        from players import _slide
        f0 = np.exp(_slide(np.log(f0), glide))
    x = stack(f0, amp, detune, seed, voices, pulse)
    if sub:
        phase = np.cumsum(stretch(f0 / 2 if sub < 0 else f0, n)) * 2 * np.pi / SR
        x += (np.sin(phase) * stretch(amp, n) * abs(sub)).astype(np.float32)[:, None]
    opened = np.broadcast_to(np.asarray(cut, np.float32), (count,)) * 2 ** (bite * (0.35 + 0.65 * force) * np.exp(-age / decay))
    return np.stack([kernel.ladder(x[:, s], opened * (1 + 0.01 * s), res, drive) for s in (0, 1)], 1)


def drone(n, notes, seed, cut=300, level=None, rough=0.4):
    """Ground that everything stands on: slow, beating, never still."""
    r = rng('drone', seed)
    count = n // HOP
    out = np.zeros((n, 2), np.float32)
    for k, note in enumerate(notes):
        f0 = np.full(count, hz(note), np.float32) * 2 ** (0.05 * wander(r, count, 0.15) / 12)
        amp = (0.7 + 0.3 * wander(r, count, 0.11)).clip(0.1, 1.5) / (1 + 0.35 * k)
        x = stack(f0, amp, 9, (seed, k), 4)
        x = np.stack([kernel.ladder(x[:, s], cut * (1 + 0.4 * k) * 2 ** (0.9 * wander(r, count, 0.09)), 0.25, 1.5) for s in (0, 1)], 1)
        out += x
    metal = hum_metal(r, n, hz(notes[0]), rough)
    out = out + metal
    return out if level is None else out * stretch(np.asarray(level), n)[:, None]


def pad(voices, n, cut, seed, attack=0.5, release=0.6, res=0.15, detune=8, pulse=0.0, move=0.5):
    """Slow chords: each voice is a list of (second, length, midi, strength). cut: Hz or curve."""
    r = rng('pad', seed)
    count = n // HOP
    out = np.zeros((n, 2), np.float32)
    for k, notes in enumerate(voices):
        f0, amp, _, _ = gate_curves(notes, count, attack=attack, release=release, hold=0.98)
        x = stack(f0, amp, detune, (seed, k), 4, pulse)
        opened = np.broadcast_to(np.asarray(cut, np.float32), (count,)) * 2 ** (move * wander(r, count, 0.13))
        out += np.stack([kernel.ladder(x[:, s], opened * (1.02 if s else 1), res, 1.2) for s in (0, 1)], 1)
    return out


def struck_glass(notes, n, seed, ratio=3.51, index=2.2, decay=0.5, bright=0.09):
    """Cold short tones: one oscillator bends the phase of another, most at the start. notes: (second, length, midi, strength)."""
    r = rng('glass', seed)
    out = np.zeros((n, 2), np.float32)
    for i, (at, _, note, strength) in enumerate(notes):
        m = size(min(3.0, decay * 5))
        t = np.arange(m) / SR
        f = hz(note) * 2 ** (r.normal(0, 3) / 1200)
        both = []
        for s in (-1, 1):
            g = f * (1 + s * 0.0011)
            push = index * strength * np.exp(-t / bright) + 0.12 * index * np.exp(-t / decay)
            both.append(np.sin(2 * np.pi * g * t + push * np.sin(2 * np.pi * g * ratio * t + r.uniform(0, 6))))
        x = np.stack(both, 1) * (np.exp(-t / decay) * np.minimum(1, t / 0.0015))[:, None]
        add(out, fade(x, 0.001, 0.05) * pan(np.ones(1), 0.6 * np.sin(i * 2.4))[0] * 1.4142, at, strength)
    return out


def dulcimer(strokes, n, seed, dull=1.0):
    """Struck wire strings over a box of spruce, as in the bands of the steppe: strokes as for the guitar."""
    lowest = min(min(p) for _, _, p, _, _ in strokes)
    box = guitar.Instrument([lowest + 5 * k for k in range(9)], scale=0.62, coils=(0.19, 0.24), pick=0.075, stiff=0.9e-4, frets=6, ring=(3.4, 0.75), split=0.0011)
    x = guitar.pluck(strokes, box, n, ('dulcimer', seed), loose=0.005, dull=dull, pull=0.3, tip=0.4)
    x = eq(x, ('hp', 170, 2), ('peak', 290, 4, 2.5), ('peak', 520, 3, 2.5), ('peak', 1300, 2, 1.5), ('peak', 3100, 4, 1.2), ('high', 7000, -3))
    return x


def hum_metal(r, n, base, amount):
    """A large piece of iron that is bowed: noise through long resonances."""
    if not amount:
        return np.zeros((n, 2), np.float32)
    out = []
    for _ in range(2):
        f = base * np.array([2.01, 2.97, 4.16, 5.43, 6.79, 8.21, 10.6]) * r.normal(1, 0.004, 7)
        ring = kernel.modes(size(5), f, 7 / (1 + (f / 900)), 1 / (1 + f / 300), r.uniform(0, 6, 7), 0.01)
        push = noise(r, n / SR, -3) * stretch(np.clip(0.5 + 0.6 * wander(r, n // HOP, 0.25), 0, 2), n)
        out.append(convolve(push, ring))
    x = np.stack(out, 1)
    return x / rms(x) * 0.22 * amount


# ---------------------------------------------------------------- transitions

def riser(seconds, seed, low=300, high=9000, power=2.2, tone=None):
    """Noise (and a tone) that climbs and swells up to a point and is gone."""
    r = rng('riser', seed)
    n = frames(seconds) * HOP
    part = np.arange(n // HOP) / (n // HOP)
    out = []
    for s in range(2):
        x = noise(r, n / SR, -2)[:n]
        x = kernel.sweep(x, low * (high / low) ** part, 1.4 + 1.6 * part, 'band')
        out.append(x)
    out = np.stack(out, 1)
    if tone:
        f0 = hz(tone) * 2 ** (part ** 1.5)
        x = stack(f0.astype(np.float32), np.full(len(f0), 0.8, np.float32), 22, seed, 5)
        out = out * 0.8 + np.stack([kernel.sweep(x[:, s], 300 * 12 ** part, 1.2, 'low') for s in range(2)], 1) * 0.25
    return fade(out * stretch(part ** power, n)[:, None], 0.01, 0.012)


def backwards(x, seconds):
    """The end of a sound played in reverse: it sucks one into the next bar."""
    n = size(seconds)
    y = fit(x, n)[::-1].copy()
    return fade(y, 0.05, 0.006)


def drop(seconds=2.6, high=92, low=27, strength=1.0):
    """The floor gives way: a deep tone that sinks."""
    n = frames(seconds) * HOP
    t = np.arange(n) / SR
    f = low + (high - low) * np.exp(-t / 0.42)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (seconds * 0.36)) * np.minimum(1, t / 0.004)
    return fade((np.tanh(1.6 * x) * strength).astype(np.float32), 0.001, 0.2)


def impact(seed, strength=1.0):
    """Door of a hangar: deep blow, iron, dust."""
    r = rng('impact', seed)
    out = np.zeros((size(5), 2), np.float32)
    add(out, pan(drop(3.2, 74, 29), 0), 0, 0.9)
    for s in (-0.6, 0.6):
        add(out, pan(drums.sheet(r, 1.0, 3.0, 48 + 8 * s), s), 0.002, 0.45)
    add(out, drums.big_drums(r, 1.0, 8, 52), 0, 1.0)
    dust = np.stack([painted(r, 4, lambda t, f: 10 ** (-3 * t / (2.6 / (1 + (f / 1500)))) / (1 + (f / 900) ** 1.2)) for _ in range(2)], 1)
    add(out, dust, 0, 0.22)
    return fade(out * strength, 0.0003, 1.0)


# ---------------------------------------------------------------- the world

def thunder(seed, seconds=11.0, distance=4.0):
    """A crooked channel kilometres long: thousands of shocks that arrive one after the other, dull from the long way."""
    r = rng('thunder', seed)
    n = size(seconds)
    out = []
    claps = np.sort(r.gamma(1.6, seconds / 9, 260))
    swell = np.interp(np.arange(0, seconds, 0.25), np.sort(r.uniform(0, seconds, 9)), r.uniform(0.15, 1, 9))
    for _ in range(2):
        x = np.zeros(n, np.float32)
        for at in claps:
            at = at + r.normal(0, 0.012) + 0.05
            if 0 <= at < seconds - 0.3:
                k = int(at * SR)
                width = int(SR * r.uniform(0.006, 0.03))
                pulse = -np.diff(np.hanning(width + 1)) * width
                end = min(n, k + width)
                x[k:end] += (pulse[:end - k] * np.interp(at, np.arange(len(swell)) * 0.25, swell) * r.exponential(1)).astype(np.float32)
        body = painted(r, seconds, lambda t, f: 1 / (1 + (f / (150 / distance ** 0.4)) ** 2.0), 4096)
        x = x / rms(x) + body / rms(body) * 0.7 * np.interp(np.arange(n) / SR, np.arange(len(swell)) * 0.25, swell) * np.exp(-np.arange(n) / SR / (seconds * 0.4))
        out.append(lp(x, 1500 / distance ** 0.8, 1))
    x = eq(np.stack(out, 1), ('hp', 24, 2), ('lp', 1500 / distance ** 0.5, 1))
    t = np.arange(n) / SR
    return fade(norm(x * (np.exp(-t / (seconds * 0.36)) * np.minimum(1, t / 0.08))[:, None]), 0.02, 2.0)


def wind(n, seed, low=180, high=900):
    r = rng('wind', seed)
    count = n // HOP
    gust = np.clip(0.55 + 0.35 * wander(r, count, 0.16) + 0.12 * wander(r, count, 0.9), 0.05, 1.6)
    out = []
    for _ in range(2):
        x = noise(r, n / SR, -3)[:n]
        a = kernel.sweep(x, low * (high / low) ** np.clip(gust * 0.7 + 0.08 * wander(r, count, 0.5), 0, 1), 0.9, 'band')
        b = kernel.sweep(x, 620 * 2 ** (0.8 * gust - 0.4), 7.0, 'band') * 0.35
        out.append((a + b) * stretch(gust ** 1.5, n))
    return np.stack(out, 1)


def siren(seconds, seed, low=150, high=430, cycle=9.0, distance=3.0):
    """Air-raid siren across the town: a chopped wind that climbs and falls, blurred by streets and weather."""
    r = rng('siren', seed)
    n = frames(seconds) * HOP
    count = n // HOP
    t = np.arange(count) * STEP
    up = 0.5 - 0.5 * np.cos(2 * np.pi * np.minimum(t / cycle, np.floor(seconds / cycle) - 1e-3))
    f0 = low * (high / low) ** (up ** 0.75) * (1 + 0.002 * wander(r, count, 2))
    x = kernel.oscillator(f0, (0.15 + 0.85 * up) * np.minimum(1, t / 2) * np.clip((seconds - t) / 2, 0, 1), 0.38, 0.3, seed + 5)
    x = x + 0.6 * kernel.oscillator(f0 * 1.2, (0.1 + 0.7 * up) * np.minimum(1, t / 2.5) * np.clip((seconds - t) / 2, 0, 1), 0.42, 0.3, seed + 6)
    x = eq(x, ('hp', 200, 1), ('peak', 700, 5, 1), ('lp', 2600 / distance ** 0.5, 2))
    x = x * stretch(np.clip(0.75 + 0.3 * wander(r, count, 0.8), 0.2, 1.5), n)
    # Two house fronts throw it back.
    out = np.stack([x, x], 1) * 0.5
    for at, g, side in ((0.31, 0.7, 0), (0.47, 0.65, 1), (0.83, 0.45, 0), (1.12, 0.4, 1), (1.7, 0.25, 0)):
        k = int(at * SR)
        out[k:, side] += lp(x, 1800 / (1 + at), 1)[:-k] * g
    return fade(out, 0.01, 1.0)


def radio(n, seed):
    """Short wave at night: hiss that breathes, crackles, tones that slide by. Nobody speaks."""
    r = rng('radio', seed)
    count = n // HOP
    fading = np.clip(0.6 + 0.4 * wander(r, count, 0.35), 0.05, 1.5)
    x = noise(r, n / SR)[:n] * 0.5 * stretch(fading, n)
    snaps = np.zeros(n, np.float32)
    at = r.integers(0, n, int(n / SR * 5))
    snaps[at] = r.choice([-1, 1], len(at)) * r.exponential(5, len(at))
    x += snaps
    for _ in range(max(1, int(n / SR / 5))):
        a = r.integers(0, max(1, count - 2500))
        length = min(count - a, int(r.uniform(900, 2400)))
        f = r.uniform(300, 2200) * np.exp(np.linspace(0, r.normal(0, 0.9), length))
        amp = np.hanning(length) * r.uniform(0.1, 0.3)
        x[a * HOP:(a + length) * HOP] += np.sin(2 * np.pi * np.cumsum(stretch(f, length * HOP)) / SR).astype(np.float32) * stretch(amp, length * HOP)
    return bp(x, 380, 2700, 2)


def signal_tone(beats, seed, pitch=880.0):
    """A key somewhere on the coast: tones of (second, length), with the fading and the edge of a far transmitter."""
    r = rng('key', seed)
    end = max(a + l for a, l in beats) + 0.3
    n = frames(end) * HOP
    env = np.zeros(n // HOP, np.float32)
    for at, length in beats:
        env[int(at / STEP):int((at + length) / STEP)] = 1
    env = np.convolve(env, np.hanning(9) / np.hanning(9).sum(), 'same')
    count = len(env)
    f = pitch * (1 + 0.0012 * wander(r, count, 0.7) + 0.004 * (1 - env))
    phase = 2 * np.pi * np.cumsum(stretch(f, n)) / SR
    x = np.sin(phase) + 0.18 * np.sin(2 * phase + 0.4) + 0.07 * np.sin(3 * phase)
    x = x * stretch(env * np.clip(0.8 + 0.25 * wander(r, count, 0.9), 0.2, 1.4), n)
    return np.tanh(x * 1.3).astype(np.float32)


def boots(times_at, seed, men=36, distance=1.0):
    """A column that marches past on wet gravel: each foot a heel, a sole and a handful of stones."""
    r = rng('boots', seed)
    end = max(times_at) + 0.8
    out = np.zeros((size(end), 2), np.float32)
    makes = []
    for _ in range(24):
        n = size(0.3)
        t = np.arange(n) / SR
        heel = kernel.modes(n, np.array([74, 118, 176, 260]) * r.uniform(0.85, 1.2), 0.07, np.array([1, 0.8, 0.5, 0.35]), r.uniform(0, 6, 4), 0.0015)
        stones = np.zeros(n, np.float32)
        hits = (0.004 + r.beta(1.3, 3.5, 70) * 0.17) * SR
        stones[hits.astype(int)] = r.choice([-1, 1], 70) * r.lognormal(0, 0.8, 70)
        grit = convolve(stones, noise(r, 0.006) * np.exp(-times(0.006) / 0.0011))
        grit = eq(grit, ('hp', 700, 1), ('peak', 2600, 5, 0.8), ('lp', 7000, 1))
        makes.append(heel / np.max(np.abs(heel)) + 0.55 * grit / np.max(np.abs(grit)) * np.exp(-t / 0.09))
    for at in times_at:
        for m in range(men):
            own = np.random.default_rng(50 + m)
            x = makes[r.integers(24)] * r.uniform(0.5, 1.1)
            add(out, pan(x, own.uniform(-0.95, 0.95)), max(0, at + own.normal(0, 0.012) + r.normal(0, 0.011)), 1 / men ** 0.6)
    return lp(out, 9000 / distance, 1)


def machine_hall(n, seed, beat, low=48):
    """Presses and belts behind a wall, in time with the piece."""
    r = rng('hall', seed)
    out = np.zeros((n, 2), np.float32)
    at, k = 0.0, 0
    press = [drums.clank(rng('press', seed, i), 0.7) for i in range(4)]
    while at < n / SR:
        add(out, pan(lp(press[r.integers(4)], 900, 1), -0.4 if k % 2 else 0.4), at + r.normal(0, 0.004), 0.5 if k % 4 else 0.9)
        at += beat
        k += 1
    hum = kernel.oscillator(np.full(n // HOP, low, np.float32) * (1 + 0.002 * wander(r, n // HOP, 0.5)), np.full(n // HOP, 0.3, np.float32), 0.3, 1.0, seed)
    return out + pan(lp(hum, 260, 2), 0)
