"""The organ of a dance hall: wheels that hum, a tired valve and a loudspeaker that turns."""
import numpy as np

from core import HOP, SR, add, curve, eq, hz, lp, rng, size, stretch, wander

BARS_OUT = ((0.5, 1.0), (1.5, 0.8), (1.0, 1.0), (2.0, 0.45), (3.0, 0.3), (4.0, 0.22), (6.0, 0.10), (8.0, 0.12))


def organ(voices, clock, n, seed, turns, drive=2.2):
    """voices: lists of (bar, length, midi, mark), tied where the tone stays; turns: (bar, rounds per second) points of the loudspeaker."""
    r = rng('organ', seed)
    dry = np.zeros(n, np.float32)
    for notes in voices:
        tied = []
        for bar, length, note, _ in notes:
            if tied and tied[-1][2] == note and abs(tied[-1][0] + tied[-1][1] - bar) < 1e-6:
                tied[-1][1] += length
            else:
                tied.append([bar, length, note])
        for bar, length, note in tied:
            at, end = float(clock(bar)), float(clock(bar + length))
            t = np.arange(size(end - at + 0.02)) / SR
            x = np.zeros(len(t))
            for ratio, level in BARS_OUT:
                f = hz(note) * ratio
                if f < 6200:
                    # Every pull-out has contacts of its own that close a moment apart: that is the click.
                    x += level * np.sin(2 * np.pi * f * t + r.uniform(0, 6.28)) * (t > r.uniform(0, 0.004))
            x *= np.minimum(1, t / 0.0015) * np.clip((end - at + 0.012 - t) / 0.01, 0, 1)
            add(dry, x.astype(np.float32), at)
    level = np.sqrt(np.mean(dry[dry != 0] ** 2)) + 1e-9
    warm = np.tanh(dry / level * 0.5 * drive + 0.15) - np.tanh(0.15)
    return turning(eq(warm.astype(np.float32), ('hp', 70, 2), ('lp', 5200, 2)), clock, turns, r)


def turning(x, clock, turns, r):
    """Two horns that turn away and come back, a drum below that is slower: pitch, loudness and brightness go round, heard by two microphones."""
    n = len(x)
    count = n // HOP
    speed = curve(count, [(float(clock(b)), v) for b, v in turns])
    angle = 2 * np.pi * np.cumsum(speed * (1 + 0.01 * wander(r, count, 0.5))) * HOP / SR
    low, high = lp(x, 800, 2), x - lp(x, 800, 2)
    out = np.zeros((n, 2), np.float32)
    at = np.arange(n, dtype=np.float64)
    for side in (0, 1):
        round_ = stretch(np.cos(angle + side * 1.9), n)
        near = np.interp(at - (0.0011 - 0.00045 * round_) * SR, at, high)
        out[:, side] = near * (0.62 + 0.38 * round_) + lp(near.astype(np.float32), 1800, 1) * (0.25 - 0.25 * round_)
        slow = stretch(np.cos(0.86 * angle + side * 1.6 + 1), n)
        out[:, side] += low * (0.8 + 0.2 * slow)
    return out.astype(np.float32)
