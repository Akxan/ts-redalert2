"""Bowed strings, brass and choir as groups of people: each has an own instrument, an own pitch, an own idea of the beat.

A part is a list of notes (second, seconds of length, midi, mark), one after the other. Marks: '' joined and sung out, "'" short,
'!' hit and let back, '<' swells, '>' fades, '~' trembling bow. `force` is a curve of loudness, 0 (hardly there) to 1 (all they have).
"""
import numpy as np
from scipy.signal import lfilter

import kernel
from core import HOP, SR, add, eq, frames, rng, seat, wander

STEP = HOP / SR


def seconds(notes, clock):
    """Bars to seconds."""
    return [(float(clock(b)), float(clock(b + l) - clock(b)), p, m) for b, l, p, m in notes]


def _slide(x, tau):
    """Glides to each new value instead of jumping."""
    k = 1 - np.exp(-STEP / np.maximum(tau, 1e-4))
    return lfilter([k], [1, k - 1], x, zi=[x[0] * (1 - k)])[0].astype(np.float32)


class Person:
    """The curves of one player for one part: pitch and loudness, with everything that keeps people from being machines."""

    def __init__(self, r, notes, count, force, late, glide, attack, release, vibrato, tuning=5.0, dip=0.35, short=0.5, hard=0.22):
        self.pitch = np.full(count, float(notes[0][2]) if notes else 60.0, np.float32)
        self.amp = np.zeros(count, np.float32)
        self.start = np.zeros(count, np.float32)  # seconds since the note began
        own = r.normal(0, tuning)
        lag = r.normal(0, late * 0.6)
        cents = np.zeros(count, np.float32)
        for i, (at, length, note, mark) in enumerate(notes):
            begin = max(0.0, at + lag + r.normal(0, late))
            joined = i + 1 < len(notes) and notes[i + 1][0] - (at + length) < 0.03
            hold = length * (short if mark == "'" else 1.0)
            end = max(begin + 0.05, at + hold + r.normal(0, late) + (0 if mark == "'" else 0.015))
            a, b = int(begin / STEP), min(count, int(end / STEP))
            if b <= a:
                continue
            self.pitch[a:] = note
            cents[a:] = own + r.normal(0, tuning)
            t = np.arange(b - a) * STEP
            self.start[a:b] = t
            rise = attack * (hard if mark in "'!" and mark else 1.0) * r.uniform(0.75, 1.3)
            env = 1 - np.exp(-t / rise * 1.6)
            part = t / max(hold, 0.05)
            if mark == "'":
                env = env * np.exp(-part * 1.1)
            elif mark == '!':
                env = env * (0.62 + 0.50 * np.exp(-t / 0.16))
            elif mark == '<':
                env = env * (0.25 + 0.85 * np.clip(part, 0, 1) ** 1.4)
            elif mark == '>':
                env = env * (1.05 - 0.85 * np.clip(part, 0, 1) ** 0.8)
            else:
                env = env * (0.9 + 0.1 * np.sin(np.pi * np.clip(part, 0, 1)))
            was = self.amp[a - 1] if a else 0
            self.amp[a:b] = np.maximum(env, was * (1 - dip) * np.exp(-t / 0.05)) if was > 0.05 else env
            if not joined or mark == "'" or notes[i + 1][3] in ("'", '!'):
                tail = np.arange(min(count - b, int(release * 6 / STEP))) * STEP
                self.amp[b:b + len(tail)] = self.amp[b - 1] * np.exp(-tail / release)
        self.amp = _slide(self.amp, 0.004)
        rate, depth, wait = vibrato
        rate = rate * r.normal(1, 0.05)
        swing = np.sin(2 * np.pi * np.cumsum(rate * (1 + 0.05 * wander(r, count, 1.5))) * STEP + r.uniform(0, 6.28))
        grown = np.clip((self.start - wait) / 0.35, 0, 1) * (1 + 0.25 * wander(r, count, 0.6))
        self.pitch = _slide(self.pitch, glide)
        cents = _slide(cents, 0.12) + 2.6 * wander(r, count, 0.8) + 1.3 * wander(r, count, 5) + depth * r.uniform(0.7, 1.3) * swing * grown
        self.f0 = (440 * 2 ** ((self.pitch - 69 + cents / 100) / 12)).astype(np.float32)
        self.level = np.clip(force * (1 + 0.05 * wander(r, count, 1.2)), 0, 1.2).astype(np.float32)


# name: players, seats from left to right, distance, body peaks, floor, dullest and brightest cut
BOWS = {
    'violins': (9, (-0.85, -0.2), 5, [(290, 3, 3), (480, 1.5, 3), (1450, -3, 1.4), (2900, 8.5, 0.9)], 185, 4200, 12500),
    'seconds': (7, (-0.35, 0.15), 6, [(280, 3, 3), (470, 1.5, 3), (1400, -2.5, 1.4), (2700, 7.5, 0.9)], 180, 3800, 11000),
    'violas': (6, (0.05, 0.45), 6, [(225, 3, 3), (360, 3, 3), (1150, 1.5, 1.6), (2300, 4.5, 1.0)], 120, 3000, 8600),
    'celli': (7, (0.3, 0.75), 6, [(190, 3, 2.2), (320, 2, 2.5), (1050, 1.5, 1.6), (2100, 4.5, 1.0)], 78, 2200, 7200),
    'basses': (4, (0.5, 0.9), 8, [(62, 2, 2.5), (110, 3.5, 2.2), (250, 2.5, 2.2), (900, 1, 1.5)], 34, 1300, 4400),
}
# ... tube peaks, floor, fall of the spectrum in dB per kHz when soft and when loud, seconds until the tone stands
BRASS = {
    'trumpets': (3, (-0.15, 0.35), 9, [(1180, 4.5, 1.0), (2300, 2, 1.2), (5200, -3, 0.8)], 190, -13.0, -2.6, 0.024),
    'horns': (5, (-0.6, -0.05), 10, [(420, 4.5, 1.1), (950, -1.5, 1.0), (2600, -5, 0.7)], 85, -26.0, -7.0, 0.045),
    'trombones': (4, (0.15, 0.65), 9, [(510, 4, 1.0), (1150, 1.5, 1.4), (3600, -2, 0.8)], 62, -17.0, -3.6, 0.030),
    'tuba': (1, (0.35, 0.35), 9, [(230, 4, 1.2), (480, 1.5, 1.0)], 30, -32.0, -11.0, 0.040),
}
VOWELS = {
    'women': {'a': (800, 1180, 2850, 3700, 4950), 'o': (470, 830, 2830, 3650, 4950), 'u': (360, 1120, 2620, 3650, 4950), 'e': (440, 1850, 2750, 3500, 4950)},
    'men': {'a': (630, 1060, 2500, 2850, 3300), 'o': (420, 780, 2480, 2750, 3100), 'u': (340, 620, 2480, 2750, 3200), 'e': (430, 1650, 2480, 2950, 3400)},
}
CHOIR = {
    'sopranos': (8, (-0.8, -0.1), 11, 'women', 1.04),
    'altos': (8, (-0.35, 0.35), 12, 'women', 0.97),
    'tenors': (8, (0.0, 0.6), 12, 'men', 1.05),
    'basses': (10, (0.2, 0.85), 12, 'men', 0.95),
}
# What a sex has in common: widths of the five resonances, the part of a cycle in which the folds stand open, resonances above the five, and what the row of
# them leaves out: the spectrum of a choir falls evenly to the top, and men who sing together hold back the ring of a soloist near 3 kHz.
VOICES = {
    'women': dict(widths=np.array([136, 160, 140, 190, 260], np.float32), open=(0.75, 0.92), upper=np.array([5900, 7000, 8300, 9800]),
                  colour=(('peak', 1950, 3, 0.85), ('high', 3600, 9), ('peak', 7800, 10, 0.8), ('high', 8500, 6))),
    'men': dict(widths=np.array([110, 130, 140, 190, 260], np.float32), open=(0.63, 0.80), upper=np.array([4250, 5300, 6500, 7900]),
                colour=(('peak', 1750, 6, 1.0), ('peak', 2800, -11, 1.1), ('high', 3600, 15), ('peak', 6800, 9, 0.9))),
}


def _window(notes, before=0.6, after=1.2):
    return max(0.0, notes[0][0] - before), max(at + length for at, length, *_ in notes) + after


def _force(force, start, count):
    if callable(force):
        return np.asarray(force(start + np.arange(count) * STEP), np.float32)
    return np.full(count, force, np.float32)


def _place(out, make, who, notes, key):
    """Lets every person of a group play and puts them on their chairs."""
    count, (left, right), distance = who[:3]
    start, end = _window(notes)
    moved = [(at - start, length, note, mark) for at, length, note, mark in notes]
    length = frames(end - start)
    for k in range(count):
        own = np.random.default_rng(300 + k)
        r = rng(key, k)
        where = left + (right - left) * (k / max(1, count - 1)) + own.uniform(-0.05, 0.05)
        x = make(r, moved, length, start)
        add(out, seat(x, float(np.clip(where, -1, 1)), distance + 3 * own.uniform()), start, 1 / count ** 0.6)


def strings(out, group, notes, force, key, tremor=0.0):
    """force: number or function of seconds."""
    if not notes:
        return out
    who = BOWS[group]
    body, floor, dull, clear = who[3:]

    def make(r, notes, length, start):
        p = Person(r, notes, length, _force(force, start, length), 0.011, 0.028, 0.085, 0.07, (r.uniform(5.2, 6.4), 13.0, 0.12), 5.0)
        level = p.level * p.amp
        if tremor or any(n[3] == '~' for n in notes):
            level = level * (1 - 0.5 * (0.5 + 0.5 * np.sin(2 * np.pi * np.cumsum(r.uniform(10, 13.5) * (1 + 0.12 * wander(r, length, 3))) * STEP + r.uniform(0, 6))) ** 2)
        bright = dull * (clear / dull) ** np.clip(level, 0, 1.1)
        scratch = 0.09 + 0.9 * np.exp(-p.start / 0.03) + 0.05 * (1 - p.level)
        own = [(f * r.uniform(0.93, 1.07), g * r.uniform(0.6, 1.3), q) for f, g, q in body]
        return kernel.bowed(p.f0, level ** 1.25, bright, scratch, own, floor, 1.0, r.integers(1 << 30))
    _place(out, make, who, notes, (group, key))
    return out


def brass(out, group, notes, force, key):
    if not notes:
        return out
    who = BRASS[group]
    tube, floor, soft, loud, attack = who[3:]

    def make(r, notes, length, start):
        p = Person(r, notes, length, _force(force, start, length), 0.009, 0.018, attack, 0.055, (r.uniform(4.6, 5.4), 5.0, 0.4), 4.0, dip=0.5, hard=0.55)
        level = p.level * p.amp
        # The lips need a moment to find the tone: it cracks upwards a little, and the edge comes after the body.
        find = np.exp(-p.start / 0.022) * (p.start > 0)
        f0 = p.f0 * (1 + find * r.normal(-0.004, 0.012))
        lag = _slide(level, 0.018)
        slope = soft + (loud - soft) * np.clip(lag, 0, 1.05) ** 0.8
        own = [(f * r.uniform(0.95, 1.05), g, q) for f, g, q in tube]
        return kernel.horn(f0, level ** 1.3, slope, 0.035 + 0.10 * find, own, floor, 1.0 + 0.8 * float(np.max(p.level)), r.integers(1 << 30))
    _place(out, make, who, notes, (group, key))
    return out


def sing(out, group, notes, force, key, vowels='a', breath=1.0, beat=0.6):
    """vowels: one letter per beat, repeated as needed: whoever begins a tone in the same moment shapes the same sound."""
    if not notes:
        return out
    who = CHOIR[group]
    table, voice, tract = VOWELS[who[3]], VOICES[who[3]], who[4]

    def make(r, notes, length, start):
        p = Person(r, notes, length, _force(force, start, length), 0.022, 0.045, 0.09, 0.10, (r.uniform(4.9, 6.1), 22.0, 0.25), 8.0, dip=0.18, short=0.6)
        level = p.level * p.amp
        shape = np.zeros((length, 5), np.float32)
        shape[:] = table[vowels[0]]
        for at, *_ in notes:
            shape[int(max(0, at - 0.03) / STEP):] = table[vowels[int(round((at + start) / beat)) % len(vowels)]]
        for i in range(5):
            shape[:, i] = _slide(shape[:, i], 0.055)
        size_of_mouth = tract * r.normal(1, 0.035)
        shape *= size_of_mouth * (1 + 0.012 * np.stack([wander(r, length, 1.5) for _ in range(5)], 1))
        # A mouth opens with the pitch: the first resonance never stays below the tone.
        shape[:, 0] = np.maximum(shape[:, 0], p.f0 * 1.06)
        shape[:, 1] = np.maximum(shape[:, 1], shape[:, 0] * 1.25)
        tilt = 800 + 5600 * np.clip(level, 0, 1.1) ** 1.2
        air = breath * (0.063 + 0.07 * (1 - p.level) + 0.25 * np.exp(-p.start / 0.05))
        widths = np.broadcast_to(voice['widths'] * r.uniform(0.9, 1.35, 5), (length, 5))
        x = kernel.singer(p.f0, level ** 1.2, air, tilt, np.concatenate([shape, widths], 1), voice['upper'] * size_of_mouth, r.uniform(*voice['open']), 1.0, r.integers(1 << 30))
        return eq(x, *voice['colour'])
    _place(out, make, who, notes, (group, key))
    return out


def theremin(out, notes, force, key, where=0.0):
    """One hand in the air: a soft tone that never jumps and never stands still."""
    if not notes:
        return out
    start, end = _window(notes)
    r, length = rng('theremin', key), frames(end - start)
    moved = [(at - start, l, note, mark) for at, l, note, mark in notes]
    p = Person(r, moved, length, _force(force, start, length), 0.02, 0.075, 0.16, 0.14, (5.7, 26.0, 0.15), 3.0, dip=0.12)
    level = p.level * p.amp
    x = kernel.horn(p.f0, level, -34 + 16 * level, np.full(length, 0.02), [(900, 3, 0.8), (1800, 2, 1.0)], 120, 0.4, r.integers(1 << 30))
    add(out, seat(x, where, 6), start)
    return out


def shout(out, times_at, key, men=14, strength=1.0):
    """Soldiers call out together: no word, only the breath, the open throat and the falling pitch."""
    for j, at in enumerate(times_at):
        for k in range(men):
            r = rng(key, j, k)
            length = frames(0.42)
            t = np.arange(length) * STEP
            begin = 0.03 + abs(r.normal(0, 0.014))
            hold = r.uniform(0.13, 0.19)
            env = np.clip((t - begin) / 0.018, 0, 1) * np.exp(-np.maximum(0, t - begin - hold) / 0.035)
            puff = np.exp(-((t - begin + 0.012) / 0.016) ** 2)
            f0 = r.uniform(135, 215) * (1 + 0.16 * np.clip((t - begin) / 0.05, 0, 1) - 0.35 * np.clip((t - begin - 0.06) / 0.25, 0, 1))
            vowel = np.array(VOWELS['men']['a']) * 0.55 + np.array(VOWELS['men']['e']) * 0.45
            shape = np.concatenate([np.broadcast_to(vowel * r.normal(1.04, 0.05), (length, 5)), np.broadcast_to(VOICES['men']['widths'] * 1.3, (length, 5))], 1)
            x = kernel.singer(f0, np.maximum(env, 0.35 * puff), 0.10 + 1.3 * puff, np.full(length, 5200), shape, VOICES['men']['upper'], 0.5, 2.5, r.integers(1 << 30))
            add(out, seat(x, r.uniform(-0.8, 0.8), r.uniform(4, 12)), at - 0.03, strength / men ** 0.6)
    return out
