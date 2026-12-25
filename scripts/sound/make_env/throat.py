"""A throat that is calculated: lungs, vocal folds, false folds, a tube of flesh with a jaw, lips and a nose.

Nothing here is a tone generator. The folds are masses on springs (two on each side after Ishizaka and Flanagan, the sides
different from each other after Steinecke and Herzel) which the air of the lungs pushes apart and sucks together; folds that
have become slack and uneven do not find a common beat, so they skip, double and tumble as those of a real growl do. Above
them the false folds of the throat are pressed together and swing at their own, slower pace: that is what makes a growl. The
air then runs as waves through a tube of 7 mm slices whose width changes while the jaw, the tongue and the lips move, and it
hisses wherever it is squeezed through a narrow place faster than it can flow smoothly. No samples, no words.

Units of the folds: gram, centimetre, millisecond. A pressure of 0.008 is quiet speech, 0.03 a shout.
"""
import math

import numpy as np

from dsp import SR, hp, lp, size, wander, white

AIR, SPEED = 0.00113, 35.0
STEP = 1000 / SR
VISCOSITY = 1.5e-4
# Samples between two looks at the shape of the tube.
BLOCK = 24


def at_least(value, n):
    """A number or a curve as n values."""
    return np.full(n, float(value)) if np.ndim(value) == 0 else np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(value)), value)


def tube(sections, jaw, back, lips, throat, close=0.0, place=0.62):
    """Widths of the slices in square centimetres from the folds to the lips.
    jaw 0..1 open mouth, back 0..1 tongue pulled back, lips 0..1 open, throat 0..1 squeezed above the folds,
    close 0..1 the tongue closes the way at `place`."""
    x = np.linspace(0, 1, sections)
    area = 0.7 + 1.1 * np.clip(x / 0.12, 0, 1)
    pharynx = np.exp(-((x - 0.3) / 0.16) ** 2)
    mouth = np.exp(-((x - 0.74) / 0.19) ** 2)
    area = area + pharynx * (2.6 - 2.3 * back) + mouth * (0.5 + 5.2 * jaw) * (0.65 + 0.35 * back)
    area = area * (1 - 0.86 * throat * np.exp(-((x - 0.13) / 0.075) ** 2))
    area = area * (1 - close * np.exp(-((x - place) / 0.05) ** 2))
    tip = np.clip((x - 0.9) / 0.1, 0, 1)
    return np.maximum(0.03, area * (1 - tip) + tip * (0.12 + 3.6 * lips * (0.35 + 0.65 * jaw)))


class Folds:
    """Two uneven sides of two masses each. `pace` 1 = 128 Hz for a man who speaks."""

    def __init__(self, r, width=1.4):
        self.width = width
        self.x = [1e-3 * r.standard_normal() for _ in range(4)]
        self.v = [0.0] * 4

    def openings(self, gap):
        a, b, c, d = self.x
        return gap + self.width * (a + c), gap + self.width * (b + d)

    def push(self, a1, a2, pressure, pace, uneven):
        """One step in time under this pressure across the folds."""
        x, v, l = self.x, self.v, self.width
        low = min(a1, a2)
        lift = l * 0.25 * pressure * (1 - (low / a1) ** 2 if low > 0 else 1.0) if a1 > 0 else l * 0.25 * pressure * 0.35
        for side in (0, 2):
            q = pace if side == 0 else pace * uneven
            m1, m2, k1, k2, kc = 0.125 / q, 0.025 / q, 0.08 * q, 0.008 * q, 0.025 * q
            p, s = x[side], x[side + 1]
            f1 = lift - 0.02 * v[side] - k1 * p - kc * (p - s)
            f2 = -0.02 * v[side + 1] - k2 * s - kc * (s - p)
            # Flesh gets stiffer the farther it is bent, or a strong breath would blow it away.
            f1 -= k1 * 6 * p * p * p
            f2 -= k2 * 6 * s * s * s
            if a1 < 0:
                f1 -= 3 * k1 * a1 / (2 * l)
            if a2 < 0:
                f2 -= 3 * k2 * a2 / (2 * l)
            v[side] += STEP * f1 / m1
            v[side + 1] += STEP * f2 / m2
            x[side] += STEP * v[side]
            x[side + 1] += STEP * v[side + 1]


def utter(r, seconds, lungs, pace=0.8, uneven=0.7, gap=0.04, false_gap=0.5, false_pace=0.32, sections=24, jaw=0.4, back=0.5, lips=0.5, throat=0.3,
          velum=0.1, close=0.0, place=0.62, hiss=1.0, wet=0.0, flutter=0.0, soft=0.0055, parts=None):
    """One sound of a throat. Every value may be a number or a curve over the whole length.

    lungs      pressure of the breath, 0.008 speech to 0.05 roar, below 0 he breathes in
    pace       how taut the folds are: 1 = about 128 Hz
    uneven     how taut the second side is compared with the first: 1 healthy, 0.7 rough, 0.45 falls apart
    gap        how far they stand apart at rest in square centimetres: 0.02 pressed, 0.1 breathy, 0.3 only breath
    false_gap  the same for the false folds: 0.5 out of the way, 0.05 they growl
    false_pace how taut these are
    wet        0..1 slime in the throat that bubbles
    flutter    0..1 how far the soft end of the palate closes the way when it flaps in the stream
    soft       loss of the waves in each slice, the walls of the dead are soft
    """
    n = size(seconds)
    curves = [at_least(v, n) for v in (lungs, pace, uneven, gap, false_gap, false_pace)]
    # Nobody holds his breath or his muscles still, least of all they.
    curves[0] = curves[0] * np.maximum(0, 1 + 0.10 * wander(r, seconds, 7) + 0.05 * wander(r, seconds, 23))
    curves[1] = np.maximum(0.05, curves[1] * (1 + 0.022 * wander(r, seconds, 5) + 0.012 * wander(r, seconds, 19) + 0.008 * wander(r, seconds, 60)))
    curves[2] = np.clip(curves[2] * (1 + 0.05 * wander(r, seconds, 4)), 0.3, 1.05)
    lungs_, pace_, uneven_, gap_, fgap_, fpace_ = (c.tolist() for c in curves)
    blocks = n // BLOCK + 2
    shape = [at_least(v, blocks) for v in (jaw, back, lips, throat, close, velum, place)]
    shape[0] = np.clip(shape[0] + 0.05 * wander(r, blocks * BLOCK / SR + 0.1, 5)[:blocks * BLOCK:BLOCK][:blocks], 0, 1.2)
    flap = flaps(r, seconds, blocks) * at_least(flutter, blocks)
    slime = (films(r, seconds, n) * at_least(wet, n) * 0.02 if np.max(wet) > 0 else np.zeros(n)).tolist()
    # Air that is torn at an edge has no tone, but it is dull.
    rush = lp(white(r, seconds + 0.01), 2300, 1)[:n].tolist()
    rush2 = lp(white(r, seconds + 0.01), 1700, 1)[:n].tolist()
    noses = 16
    nose = np.interp(np.linspace(0, 1, noses), [0, 0.2, 0.5, 0.8, 1], [0.5, 1.6, 2.6, 1.7, 0.55])
    nose_mirror = (nose[:-1] - nose[1:]) / (nose[:-1] + nose[1:])
    door = max(4, int(sections * 0.48))
    right, left = np.zeros(sections), np.zeros(sections)
    nose_right, nose_left = np.zeros(noses), np.zeros(noses)
    out_right, out_left = np.empty(sections), np.empty(sections)
    # Views on the same memory, so that nothing has to be made anew for a sample.
    coming, going, on_right, on_left, swell = right[:-1], left[1:], out_right[1:], out_left[:-1], np.empty(sections - 1)
    nose_coming, nose_going, nose_next, nose_back, nose_on, nose_swell = nose_right[:-1], nose_left[1:], nose_right[1:], nose_left[:-1], np.empty(noses - 1), np.empty(noses - 1)
    keep, nose_keep = 1 - soft, 1 - 1.7 * soft
    add, subtract, multiply = np.add, np.subtract, np.multiply
    voice, false = Folds(r), Folds(r, 1.6)
    out, flow_out = np.empty(n), np.empty(n)
    flow = steady = lip_memory = nose_memory = 0.0
    # The pressure behind the folds of the throat follows the breath with a short delay.
    for block in range(blocks - 1):
        first = block * BLOCK
        if first >= n:
            break
        j, b, li, th, cl, ve, pl = (s[block] for s in shape)
        area = tube(sections, j, b, li, th, max(cl, flap[block] * 0.97), pl)
        mirror = (area[:-1] - area[1:]) / (area[:-1] + area[1:])
        narrow = 3 + int(np.argmin(area[3:-2]))
        squeeze = area[narrow]
        inlet = area[0]
        wall = AIR * SPEED / inlet
        side = max(1e-4, ve * 0.9)
        total = area[door - 1] + area[door] + side
        to_throat, to_mouth, to_nose = 2 * area[door - 1] / total, 2 * area[door] / total, 2 * side / total
        # A wide mouth lets the high tones out, a narrow one throws them back.
        lip_pole = math.exp(-2 * math.pi * 5000 / math.sqrt(area[-1] + 0.2) / SR)
        for i in range(first, min(n, first + BLOCK)):
            back_wave = left[0]
            above = 2 * back_wave
            a1, a2 = voice.openings(gap_[i])
            c1, c2 = false.openings(fgap_[i])
            low, gate = min(a1, a2), min(c1, c2)
            drive = lungs_[i] - above
            if low > 1e-4 and gate > 1e-4:
                resist = AIR / 2 * (1 / (low * low) + 1 / (gate * gate))
                push = abs(drive)
                want = (-wall + math.sqrt(wall * wall + 4 * resist * push)) / (2 * resist)
                want = want if drive > 0 else -want
            else:
                want = 0.0
            # Air has weight: it needs a moment to follow.
            flow += (want - flow) * 0.55
            steady += (abs(flow) - steady) * 0.004
            share = 1 / (low * low + 1e-6) / (1 / (low * low + 1e-6) + 1 / (gate * gate + 1e-6)) if low > 0 else 1.0
            voice.push(a1, a2, max(0.0, drive) * (share if low > 0 else 1.0), pace_[i], uneven_[i])
            false.push(c1, c2, max(0.0, drive) * (1 - share if gate > 0 else 1.0), fpace_[i], 0.88)
            # It hisses where it is too fast for the width: at the folds, and at the narrowest place of the tube.
            slot = max(2e-3, min(max(low, 0), max(gate, 0)) + 0.012)
            speed = flow / math.sqrt(slot) / VISCOSITY / 1000
            torn = max(0.0, speed * speed - 3.0) * 1e-5 * hiss
            noise = min(torn, 0.02) * rush[i]
            speed = steady / math.sqrt(squeeze) / VISCOSITY / 1000
            torn2 = min(0.02, max(0.0, speed * speed - 2.2) * 2e-5 * hiss) * (0.35 + 0.65 * min(2.0, abs(flow) / (steady + 1e-6)))
            # Waves.
            add(coming, going, swell)
            multiply(mirror, swell, swell)
            subtract(coming, swell, on_right)
            add(going, swell, on_left)
            out_right[0] = back_wave + wall * flow + noise
            lip = right[-1]
            lip_memory = lip_memory * lip_pole + lip * (1 - lip_pole)
            out_left[-1] = -0.93 * lip_memory
            # Three ways meet behind the nose. A pressure that all of them share is what leaves each.
            wr, wl, wn = right[door - 1], left[door], nose_left[0]
            shared = to_throat * wr + to_mouth * wl + to_nose * wn
            out_left[door - 1], out_right[door], enter = shared - wr, shared - wl, shared - wn
            add(nose_coming, nose_going, nose_swell)
            multiply(nose_mirror, nose_swell, nose_swell)
            tail = nose_right[-1]
            nose_memory = nose_memory * 0.55 + tail * 0.45
            subtract(nose_coming, nose_swell, nose_on)
            add(nose_going, nose_swell, nose_swell)
            multiply(nose_swell, nose_keep, nose_back)
            nose_left[-1] = -0.92 * nose_memory * nose_keep
            multiply(nose_on, nose_keep, nose_next)
            nose_right[0] = enter * nose_keep
            multiply(out_right, keep, right)
            multiply(out_left, keep, left)
            right[narrow] += torn2 * rush2[i] + slime[i] * (0.15 + 4 * steady)
            # What leaves is only the change of the stream: a mouth is far too small for the lowest tones.
            out[i] = (lip - 0.99 * lip_memory) * math.sqrt(area[-1]) + 0.8 * (tail - 0.99 * nose_memory)
            flow_out[i] = flow
    if parts is not None:
        parts['flow'] = flow_out
    return hp(out, 35, 2)


def films(r, seconds, n):
    """Threads and skins of slime that the breath stretches until they tear: small dull knocks in groups, no two alike."""
    out, at, haste = np.zeros(n), r.uniform(0, 0.05), 1.0
    while at < seconds:
        long = 0.0011 * math.exp(r.normal(0, 0.5))
        k = max(8, int(long * 9 * SR))
        t = np.arange(k) / SR
        knock = (t / long) * np.exp(1 - t / long) * (1 - 0.45 * t / long) + 0.5 * lp(r.standard_normal(k), 2600, 1) * np.exp(-t / (1.6 * long))
        first = int(at * SR)
        m = min(k, n - first)
        out[first:first + m] += knock[:m] * math.exp(r.normal(-0.5, 0.75)) * r.choice([-1, 1])
        if r.uniform() < 0.12:
            haste = math.exp(r.normal(0, 0.7))
        at += r.exponential(0.024 * haste) + 0.002
    return out


def flaps(r, seconds, blocks):
    """The uvula in the stream: it falls shut, is blown open, never twice after the same time. 0 = open, 1 = shut."""
    t, at = np.arange(blocks) * BLOCK / SR, r.uniform(0, 0.03)
    out = np.zeros(blocks)
    while at < seconds:
        long = 0.034 * math.exp(r.normal(0, 0.28))
        x = (t - at) / long
        out += np.where((x >= 0) & (x < 1), np.minimum(1, x / 0.22) * np.clip((1 - x) / 0.55, 0, 1) ** 1.5, 0) * r.uniform(0.45, 1)
        at += long * r.uniform(0.95, 1.7)
    return np.minimum(out, 1)
