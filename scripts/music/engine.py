"""The diesel of a tank, taken over from the sounds of the match. It counts in double precision all the way and so brings its own filters."""
import numpy as np
from scipy import signal
from scipy.interpolate import CubicSpline

from core import SR, size, times

SOUND_SPEED = 343.0


def fit(x, seconds):
    n = size(seconds)
    return x[:n] if len(x) >= n else np.concatenate([x, np.zeros(n - len(x))])


def wander(r, seconds, rate, depth=1.0):
    """Smooth random curve around 0 with about `rate` turns per second and a standard deviation of `depth`."""
    count = max(4, int(seconds * rate) + 4)
    knots = r.standard_normal(count)
    at = np.linspace(-1.5, count - 2.5, count) / rate
    return CubicSpline(at, knots)(times(seconds)) * depth


def lp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, min(f, SR * 0.49), 'low', fs=SR, output='sos'), x)


def hp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, 'high', fs=SR, output='sos'), x)


def bp(x, low, high, order=2):
    return signal.sosfilt(signal.butter(order, [low, min(high, SR * 0.49)], 'band', fs=SR, output='sos'), x)


def pipe(x, length, feedback=0.6, damping=2500, closed=True):
    """What a tube of `length` metres does to a sound: exhausts, barrels, shafts."""
    delay = max(2, int(SR * length * (4 if closed else 2) / SOUND_SPEED / 2))
    sign = -1 if closed else 1
    # Loss at each reflection, stronger for high tones.
    k = np.exp(-2 * np.pi * damping / SR)
    b = np.zeros(delay + 2)
    a = np.zeros(delay + 2)
    b[0], b[1] = 1, -k
    a[0], a[1] = 1, -k
    a[delay] = -sign * feedback * (1 - k)
    return signal.lfilter(b, a, x)


def diesel(r, seconds, rpm, load=0.5, cylinders=12, exhaust=1.7, knock=0.5, rough=0.35, breath=0.5):
    """Four-stroke diesel. rpm and load (0 to 1): numbers or curves. exhaust: length of the pipe in metres.
    knock: hard rattle of the combustion. rough: how different the cylinders are (what makes it throb)."""
    n = size(seconds)
    rpm = np.broadcast_to(np.asarray(rpm, float), (n,)) if np.ndim(rpm) == 0 else fit(rpm, seconds)
    load = np.broadcast_to(np.asarray(load, float), (n,)) if np.ndim(load) == 0 else fit(load, seconds)
    speed = rpm * (1 + 0.006 * wander(r, seconds, 5))
    cycles = np.cumsum(speed / 120) / SR + r.uniform()
    firing = np.floor(cycles * cylinders).astype(int)
    starts = np.flatnonzero(np.diff(firing, prepend=firing[0] - 1) > 0)
    strength = 1 + rough * r.normal(0, 1, cylinders)
    late = 0.10 * rough * r.normal(0, 1, cylinders)
    pulses, knocks = np.zeros(n + SR // 10), np.zeros(n + SR // 10)
    for i, start in enumerate(starts):
        c = i % cylinders
        gap = SR * 120 / speed[start] / cylinders
        at = int(max(0, start + late[c] * gap))
        power = strength[c] * r.uniform(0.85, 1.15) * (0.45 + 0.55 * load[start])
        length = int(min(SR * 0.03, gap * 1.6))
        t = np.arange(length) / SR
        shape = np.minimum(1, t / 0.0006) * np.exp(-t / (0.0028 + 0.0018 * load[start])) * (1 - t / (length / SR)) ** 0.5
        pulses[at:at + length] += power * shape
        knocks[at + int(r.uniform(0, 0.0006) * SR)] += power * r.uniform(0.5, 1.3) * (0.5 + load[start])
    pulses, knocks = pulses[:n], knocks[:n]
    flow = r.standard_normal(n) * lp(pulses, 400, 1)
    x = pulses - lp(pulses, 12, 1) + breath * 0.8 * bp(flow, 120, 3500, 1)
    x = 0.55 * x + 0.75 * pipe(x, exhaust, 0.72, 1700) + 0.35 * pipe(x, exhaust * 0.41, 0.6, 2600)
    x = lp(hp(x, 26, 2), 2600, 1)
    block = np.zeros(size(0.05))
    for f in (720, 1130, 1580, 2250, 3100, 4300):
        block += np.exp(-times(0.05) / r.uniform(0.003, 0.007)) * np.sin(2 * np.pi * f * r.uniform(0.94, 1.06) * times(0.05) + r.uniform(0, 6)) / (f / 720) ** 0.7
    clatter = signal.fftconvolve(knocks, block)[:n]
    x = x / (np.std(x) + 1e-9)
    clatter = clatter / (np.std(clatter) + 1e-9)
    gear = np.sin(2 * np.pi * np.cumsum(speed / 60 * 23) / SR + 0.4 * wander(r, seconds, 30)) * (1 + 0.4 * wander(r, seconds, 9))
    return x + knock * 0.45 * clatter + 0.035 * gear * (0.4 + load)
