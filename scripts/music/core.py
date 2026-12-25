"""Common ground of all instruments: units, filters, noise, places in a room, notes and time.

Signals are float32 at 48 kHz, (n,) for mono and (n, 2) for stereo. Times are seconds, levels linear unless named _db.
"""
import os
import re
import zlib
from pathlib import Path

import numpy as np
from scipy import fft, signal
from scipy.interpolate import CubicSpline

SR = 48000
HOP = 48
# So many samples of a long signal are worked on at a time: a whole piece in double precision would take hundreds of megabytes for every step.
CHUNK = 10 * SR
HERE = Path(__file__).resolve().parent
# Finished pieces and their list, and everything that is only needed on the way: played parts (some gigabytes for each piece), pictures, the compiled kernel.
OUT = Path(os.environ.get('MUSIC_OUT') or HERE.parents[1] / 'public' / 'res' / 'music')
WORK = Path(os.environ.get('MUSIC_WORK') or HERE / 'work')


def db(value):
    return 10 ** (np.asarray(value) / 20)


def rng(*key):
    return np.random.default_rng(zlib.crc32(repr(key).encode()))


def size(seconds):
    return max(1, int(round(seconds * SR)))


def times(seconds):
    return np.arange(size(seconds)) / SR


def frames(seconds):
    return int(np.ceil(seconds * SR / HOP))


def steps(n):
    """A long signal in short stretches, one after the other."""
    return [slice(at, min(n, at + CHUNK)) for at in range(0, n, CHUNK)]


def add(target, x, at, gain=1.0):
    """Mixes x into target from the second `at` on; what lies outside is cut."""
    start = int(round(at * SR))
    if start < 0:
        x, start = x[-start:], 0
    end = min(len(target), start + len(x))
    if end > start:
        target[start:end] += (x[:end - start] * gain).astype(target.dtype, copy=False)


def fit(x, n):
    if len(x) >= n:
        return x[:n]
    return np.concatenate([x, np.zeros((n - len(x),) + x.shape[1:], x.dtype)])


def norm(x, peak=1.0):
    return x * (peak / (np.max(np.abs(x)) + 1e-12))


def rms(x):
    return float(np.sqrt(np.mean(np.square(x, dtype=np.float64))) + 1e-12)


def fade(x, start=0.001, end=0.01):
    x = np.array(x, np.float32)
    a, b = min(len(x) // 2, size(start)), min(len(x) // 2, size(end))
    shape = (-1,) + (1,) * (x.ndim - 1)
    x[:a] *= (np.sin(np.linspace(0, np.pi / 2, a)) ** 2).reshape(shape)
    x[len(x) - b:] *= (np.cos(np.linspace(0, np.pi / 2, b)) ** 2).reshape(shape)
    return x


# ---------------------------------------------------------------- filters

def _sos(kind, f, order):
    return signal.butter(order, np.minimum(f, SR * 0.49), kind, fs=SR, output='sos')


def _run(sos, x, out=None):
    x = np.asarray(x)
    if out is None:
        # Side by side in the memory (order F), as scipy leaves it: sums over both sides are rounded in this order.
        out = np.empty(x.shape, np.float32, 'F')
    state = np.zeros((len(sos), 2) + x.shape[1:])
    for s in steps(len(x)):
        out[s], state = signal.sosfilt(sos, np.asarray(x[s], np.float64), axis=0, zi=state)
    return out


def lp(x, f, order=2):
    return _run(_sos('low', f, order), x)


def hp(x, f, order=2):
    return _run(_sos('high', f, order), x)


def bp(x, low, high, order=1):
    return _run(_sos('band', [low, high], order), x)


def eq(x, *bands, out=None):
    """bands: ('peak', f, dB, q), ('low', f, dB), ('high', f, dB), ('hp', f, order), ('lp', f, order). out may be x itself."""
    parts = []
    for kind, f, amount, *rest in bands:
        if kind in ('hp', 'lp'):
            parts.append(_sos('high' if kind == 'hp' else 'low', f, amount))
            continue
        a, w = 10 ** (amount / 40), 2 * np.pi * f / SR
        c, s = np.cos(w), np.sin(w)
        if kind == 'peak':
            k = s / (2 * (rest[0] if rest else 1.0))
            sos = [1 + k * a, -2 * c, 1 - k * a, 1 + k / a, -2 * c, 1 - k / a]
        else:
            k, m = 2 * np.sqrt(a) * s / 2 * np.sqrt(2), 1 if kind == 'low' else -1
            sos = [a * ((a + 1) - m * (a - 1) * c + k), 2 * m * a * ((a - 1) - m * (a + 1) * c), a * ((a + 1) - m * (a - 1) * c - k),
                   (a + 1) + m * (a - 1) * c + k, -2 * m * ((a - 1) + m * (a + 1) * c), (a + 1) + m * (a - 1) * c - k]
        sos = np.array(sos) / sos[3]
        parts.append(sos[None, :])
    return _run(np.concatenate(parts), x, out)


def convolve(x, h):
    """x mono or stereo with h mono or stereo; as long as x."""
    x = np.asarray(x, np.float32)
    h = np.asarray(h, np.float32)
    if x.ndim == 1 and h.ndim == 1:
        return signal.oaconvolve(x, h)[:len(x)]
    left = x if x.ndim == 1 else x[:, 0]
    right = x if x.ndim == 1 else x[:, 1]
    return np.stack([signal.oaconvolve(left, h if h.ndim == 1 else h[:, 0])[:len(x)],
                     signal.oaconvolve(right, h if h.ndim == 1 else h[:, 1])[:len(x)]], 1)


def response(points, n=4096):
    """Impulse response with a level curve given as (Hz, dB) points, as a filter without foresight."""
    f = np.fft.rfftfreq(n, 1 / SR)
    at, level = zip(*points)
    gain = np.interp(np.log(np.maximum(f, 5)), np.log(at), level) * np.log(10) / 20
    cepstrum = np.fft.irfft(gain, n)
    cepstrum[1:n // 2] *= 2
    cepstrum[n // 2 + 1:] = 0
    return np.fft.irfft(np.exp(np.fft.rfft(cepstrum)), n)


# ---------------------------------------------------------------- noise and movement

def noise(r, seconds, slope=0.0):
    """slope in dB per octave: 0 white, -3 pink, -6 brown. RMS 1."""
    n = size(seconds)
    x = r.standard_normal(n, dtype=np.float32)
    if slope:
        m = fft.next_fast_len(n)
        f = np.fft.rfftfreq(m, 1 / SR)
        x = fft.irfft(fft.rfft(x, m) * np.maximum(f, 20) ** (slope / 6.0206), m)[:n]
        x = x / rms(x)
    return x.astype(np.float32)


def wander(r, count, rate, step=HOP / SR):
    """Smooth random curve, `count` values `step` seconds apart, about `rate` turns per second, standard deviation 1."""
    knots = max(4, int(count * step * rate) + 5)
    return CubicSpline(np.arange(knots) - 1.5, r.standard_normal(knots))(np.arange(count) * step * rate + r.uniform(0, 1)).astype(np.float32)


def painted(r, seconds, gain, nfft=1024):
    """Noise with a spectrum that changes with time: gain(t, f) for arrays (time, 1) and (1, frequency)."""
    n, hop = size(seconds), nfft // 4
    x = r.standard_normal(n + 2 * nfft).astype(np.float32)
    window = np.sqrt(signal.get_window('hann', nfft)).astype(np.float32)
    count = (len(x) - nfft) // hop + 1
    index = np.arange(nfft)[None, :] + hop * np.arange(count)[:, None]
    spectra = np.fft.rfft(x[index] * window, axis=1)
    t = np.maximum(0, ((hop * np.arange(count) + nfft / 2 - nfft) / SR))[:, None]
    f = np.fft.rfftfreq(nfft, 1 / SR)[None, :]
    pieces = np.fft.irfft(spectra * gain(t, f), nfft, axis=1) * window
    out = np.zeros(len(x), np.float32)
    for k in range(4):
        part = pieces[k::4]
        out[k * hop:k * hop + part.size] += part.reshape(-1).astype(np.float32)
    return out[nfft:nfft + n] / 2


def curve(count, points, step=HOP / SR, smooth=False):
    """Straight lines (or soft ones) through (second, value)."""
    at, value = zip(*points)
    t = np.arange(count) * step
    if not smooth:
        return np.interp(t, at, value).astype(np.float32)
    i = np.clip(np.searchsorted(at, t, 'right') - 1, 0, len(at) - 2)
    at, value = np.array(at, float), np.array(value, float)
    part = np.clip((t - at[i]) / np.maximum(at[i + 1] - at[i], 1e-9), 0, 1)
    return (value[i] + (value[i + 1] - value[i]) * part * part * (3 - 2 * part)).astype(np.float32)


def stretch(c, n):
    """A curve with one value per HOP as gain for n samples."""
    out, at = np.empty(n, np.float32), np.arange(len(c))
    for s in steps(n):
        out[s] = np.interp(np.arange(s.start, s.stop) / HOP, at, c)
    return out


# ---------------------------------------------------------------- places

def pan(x, where, gain=1.0):
    """where: -1 left to 1 right, equal power."""
    a = (where + 1) * np.pi / 4
    return np.stack([x * (np.cos(a) * gain), x * (np.sin(a) * gain)], 1).astype(np.float32)


def seat(x, where, distance=0.0, gain=1.0):
    """A place on a stage: level and time difference between two microphones, highs lost on the way."""
    if distance > 0:
        x = lp(x, 19000 / (1 + distance / 9), 1)
    out = pan(x, where * 0.85, gain)
    late = int(abs(where) * 0.00035 * SR)
    if late:
        side = 0 if where > 0 else 1
        out[late:, side] = out[:-late, side].copy()
        out[:late, side] = 0
    return out


def spread(x, amount):
    """Width of a stereo signal: 0 mono, 1 as it is."""
    middle, side = x.mean(1, keepdims=True), (x[:, :1] - x[:, 1:]) / 2 * amount
    return np.concatenate([middle + side, middle - side], 1)


def mono_below(x, f):
    """Bass in the middle: the difference between left and right loses its lows, in x itself."""
    side = hp(np.concatenate([(x[s, 0] - x[s, 1]) / 2 for s in steps(len(x))]), f, 2)
    for s in steps(len(x)):
        middle = (x[s, 0] + x[s, 1]) / 2
        x[s] = np.stack([middle + side[s], middle - side[s]], 1)


# ---------------------------------------------------------------- notes and time

STEPS = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def midi(name):
    if isinstance(name, (int, float)):
        return name
    letter, signs, octave = re.fullmatch(r'([A-G])([#b]*)(-?\d)', name).groups()
    return 12 * (int(octave) + 1) + STEPS[letter] + signs.count('#') - signs.count('b')


def hz(note):
    return 440.0 * 2 ** ((np.asarray(midi(note) if isinstance(note, str) else note) - 69) / 12)


class Clock:
    """Turns bars and steps into seconds. slower: list of (bar, factor on the tempo) joined by straight lines, for endings.
    swing: how much of a pair of sixteenths belongs to the first one (0.5 = even)."""

    def __init__(self, bpm, beats=4, slower=None, swing=0.5):
        self.bpm, self.beats, self.swing = bpm, beats, swing
        self.beat = 60 / bpm
        self.bar = beats * self.beat
        self.table = None
        if slower:
            at, factor = zip(*slower)
            b = np.arange(0, at[-1] + 40, 1 / 64)
            seconds = np.concatenate([[0], np.cumsum(self.bar / 64 / np.interp(b, at, factor))])[:-1]
            self.table = (b, seconds)

    def __call__(self, bar, step=0.0, steps=16):
        """Seconds at a bar (from 0) and a step of it."""
        where = np.asarray(bar) + np.asarray(step) / steps
        if self.swing != 0.5:
            pairs = where * self.beats * 2 + 1e-9
            part = pairs - np.floor(pairs)
            bent = np.where(part < 0.5, part * 2 * self.swing, self.swing + (part - 0.5) * 2 * (1 - self.swing))
            where = (np.floor(pairs) + bent) / (self.beats * 2)
        if self.table is None:
            return where * self.bar
        return np.interp(where, *self.table)


def line(text, bar, steps=16):
    """'D4:6 Eb4:2 r:4 | ...' -> [(bar, length in bars, midi or None, mark)]. Bars in the text are checked."""
    notes, at = [], 0
    for part in text.split('|'):
        begin = at
        for token in part.split():
            name, length = token.split(':')
            mark = ''.join(ch for ch in length if not ch.isdigit())
            length = int(length.strip("^_~'<>!"))
            if name != 'r':
                notes.append((bar + at / steps, length / steps, midi(name), mark))
            at += length
        if '|' in text and (at - begin) % steps:
            raise ValueError(f'bar of {at - begin} steps in: {part}')
    return notes


def moved(notes, bars=0, tones=0):
    return [(b + bars, l, p + tones, m) for b, l, p, m in notes]
