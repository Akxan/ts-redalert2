"""Building blocks for realistic sounds made by calculation only.

Every signal is a float64 numpy array at SR. Random numbers come from the generator that is passed in, so a
sound is the same each time it is built. Times are seconds, frequencies Hz, levels linear unless named _db.
"""
import numpy as np
from scipy import signal

SR = 48000
SOUND_SPEED = 343.0


def rng(seed):
    return np.random.default_rng(seed)


def size(seconds):
    return max(1, int(round(seconds * SR)))


def times(seconds):
    return np.arange(size(seconds)) / SR


def db(value):
    return 10 ** (value / 20)


def silence(seconds):
    return np.zeros(size(seconds))


# ---------------------------------------------------------------- putting together

def add(target, x, at, gain=1.0):
    """Mixes x into target from the time `at` on, cut at the end of target."""
    start = int(round(at * SR))
    if start < 0:
        x, start = x[-start:], 0
    end = min(len(target), start + len(x))
    if end > start:
        target[start:end] += x[:end - start] * gain
    return target


def mix(seconds, *layers):
    """layers: (signal, start, gain)"""
    out = silence(seconds)
    for x, at, gain in layers:
        add(out, x, at, gain)
    return out


def fit(x, seconds):
    n = size(seconds)
    return x[:n] if len(x) >= n else np.concatenate([x, np.zeros(n - len(x))])


def curve(seconds, *points):
    """Straight lines through (time, value)."""
    at, values = zip(*points)
    return np.interp(times(seconds), at, values)


def curve_exp(seconds, *points):
    """Like curve, but even steps are even ratios: for frequencies and levels. Values must be above 0."""
    at, values = zip(*points)
    return np.exp(np.interp(times(seconds), at, np.log(values)))


def attack_decay(seconds, attack, decay, power=1.0):
    """Rises within `attack` and falls by 60 dB within `decay`."""
    t = times(seconds)
    rise = np.minimum(1, t / max(attack, 1e-5)) ** power
    return rise * 10 ** (-3 * np.maximum(0, t - attack) / decay)


def fade(x, start=0.002, end=0.01):
    x = x.copy()
    a, b = min(len(x) // 2, size(start)), min(len(x) // 2, size(end))
    x[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    x[len(x) - b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2
    return x


def wander(r, seconds, rate, depth=1.0):
    """Smooth random curve around 0 with about `rate` turns per second and a standard deviation of `depth`."""
    count = max(4, int(seconds * rate) + 4)
    knots = r.standard_normal(count)
    at = np.linspace(-1.5, count - 2.5, count) / rate
    from scipy.interpolate import CubicSpline
    return CubicSpline(at, knots)(times(seconds)) * depth


# ---------------------------------------------------------------- noise

def white(r, seconds):
    return r.standard_normal(size(seconds))


def slope_noise(r, seconds, db_per_octave):
    """0 = white, -3 = pink, -6 = brown. Same loudness for each."""
    n = size(seconds)
    spectrum = np.fft.rfft(r.standard_normal(n))
    f = np.fft.rfftfreq(n, 1 / SR)
    gain = np.maximum(f, 20) ** (db_per_octave / 6.0206)
    x = np.fft.irfft(spectrum * gain, n)
    return x / (np.std(x) + 1e-12)


def pink(r, seconds):
    return slope_noise(r, seconds, -3.01)


def brown(r, seconds):
    return slope_noise(r, seconds, -6.02)


def paint(r, seconds, gain, nfft=1024):
    """Noise with any spectrum that changes with time. gain(t, f): arrays (time, 1) and (1, frequency) -> levels."""
    return tv_filter(white(r, seconds), gain, nfft)


def tv_filter(x, gain, nfft=1024):
    """Filter that changes with time. Short nfft for sharp beginnings, long for fine tones."""
    hop = nfft // 4
    pad = nfft
    y = np.concatenate([np.zeros(pad), x, np.zeros(pad)])
    window = np.sqrt(signal.get_window('hann', nfft))
    count = (len(y) - nfft) // hop + 1
    index = np.arange(nfft)[None, :] + hop * np.arange(count)[:, None]
    frames = np.fft.rfft(y[index] * window, axis=1)
    t = ((hop * np.arange(count) + nfft / 2 - pad) / SR)[:, None]
    f = np.fft.rfftfreq(nfft, 1 / SR)[None, :]
    frames = np.fft.irfft(frames * gain(np.maximum(t, 0), f), nfft, axis=1) * window
    out = np.zeros(len(y))
    np.add.at(out, index, frames)
    return out[pad:pad + len(x)] / 2


def band(f, low, high, slope=2.0):
    """Level curve of a band for paint(): 1 between low and high, falls outside. Bounds may change with time."""
    return 1 / np.sqrt(1 + (low / np.maximum(f, 1)) ** (2 * slope)) / np.sqrt(1 + (f / high) ** (2 * slope))


# ---------------------------------------------------------------- filters

def lp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, min(f, SR * 0.49), 'low', fs=SR, output='sos'), x)


def hp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, 'high', fs=SR, output='sos'), x)


def bp(x, low, high, order=2):
    return signal.sosfilt(signal.butter(order, [low, min(high, SR * 0.49)], 'band', fs=SR, output='sos'), x)


def peak(x, f, gain_db, q=1.0):
    """Lifts or lowers the range around f."""
    a, w = 10 ** (gain_db / 40), 2 * np.pi * f / SR
    alpha = np.sin(w) / (2 * q)
    b = [1 + alpha * a, -2 * np.cos(w), 1 - alpha * a]
    c = [1 + alpha / a, -2 * np.cos(w), 1 - alpha / a]
    return signal.lfilter(np.array(b) / c[0], np.array(c) / c[0], x)


def resonator(x, f, q):
    """One narrow resonance, peak gain 1."""
    b, a = signal.iirpeak(min(f, SR * 0.48), q, fs=SR)
    return signal.lfilter(b, a, x)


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


# ---------------------------------------------------------------- things that are struck

def modes(seconds, freqs, t60s, amps, phases=None):
    """Sum of dying tones."""
    t = times(seconds)
    out = np.zeros(len(t))
    freqs, t60s, amps = np.broadcast_arrays(np.atleast_1d(freqs).astype(float), t60s, amps)
    phases = np.zeros(len(freqs)) if phases is None else phases
    for f, d, a, p in zip(freqs, t60s, amps, phases):
        if 15 < f < SR * 0.45 and d > 0:
            m = min(len(t), size(d * 1.35))
            out[:m] += a * np.exp(-6.908 / d * t[:m]) * np.sin(2 * np.pi * f * t[:m] + p)
    return out


def partials(r, kind, base, count, spread=0.03):
    """Tones of a body: 'plate', 'bar', 'pipe', 'tank' (thin hollow box), 'wood', 'glass', 'bell'."""
    k = np.arange(1, count + 1)
    if kind == 'plate':
        ratio = r.uniform(1.15, 1.9)
        m, n = np.meshgrid(np.arange(1, 26), np.arange(1, 26))
        f = np.sort((m ** 2 + (n * ratio) ** 2).ravel())[:count]
    elif kind == 'bar':
        f = (2 * k + 1.0) ** 2
    elif kind == 'pipe':
        f = np.sort(np.concatenate([(2 * k + 1.0) ** 2, 7.5 * k * np.sqrt(k ** 2 + 1)]))[:count]
    elif kind == 'tank':
        f = np.sort((1 + 0.42 * np.arange(count) + r.uniform(0, 0.5, count)))
    elif kind == 'wood':
        f = np.sort(np.concatenate([[1, 2.57, 4.95, 6.6, 9.1], 1 + r.uniform(0.6, 16, max(0, count - 5))]))[:count]
    elif kind == 'glass':
        f = (k + 0.6 * k ** 1.55)
    else:
        f = np.concatenate([[0.5, 1, 1.19, 1.5, 2, 2.51, 2.66, 3.01, 4.1, 5.4, 6.8, 8.2], 8.2 + np.cumsum(r.uniform(0.7, 1.8, count))])[:count]
    f = np.asarray(f, float)
    return base * f / f[0] * (1 + r.normal(0, spread, len(f)))


# t60 at low tones, tone above which it falls, how fast it falls
DAMPING = {'plate': (1.6, 1800, 0.9), 'bar': (2.2, 3500, 0.8), 'pipe': (1.4, 2600, 0.8), 'tank': (0.55, 900, 0.8),
           'wood': (0.13, 900, 0.8), 'glass': (0.7, 5000, 0.7), 'bell': (4.0, 2500, 0.9)}


def struck(r, seconds, kind, base, count=50, ring=1.0, contact=0.0004, noise=0.25, spread=0.03):
    """One blow on a body. ring: how long it sounds compared with a free one. contact: seconds that the hammer touches
    (0.0001 = steel on steel, 0.002 = boot, 0.005 = rubber): the longer, the duller. Peak about 1."""
    low, corner, slope = DAMPING[kind]
    f = partials(r, kind, base, count, spread)
    t60 = low * ring / (1 + (f / corner) ** slope) * r.uniform(0.6, 1.4, len(f))
    amp = r.uniform(0.25, 1, len(f)) / (1 + (f * contact * 2.2) ** 2) / (f / f[0]) ** 0.25
    x = modes(seconds, f, t60, amp, r.uniform(0, 2 * np.pi, len(f)))
    x *= np.minimum(1, times(seconds) / max(contact * 0.5, 2e-5))
    if noise:
        burst = lp(white(r, min(seconds, 0.03)), min(18000, 0.7 / contact), 2)
        burst *= np.exp(-times(min(seconds, 0.03)) / max(contact * 3, 0.0015))
        add(x, burst / (np.max(np.abs(burst)) + 1e-9), 0, noise * np.max(np.abs(x)))
    return x / (np.max(np.abs(x)) + 1e-9)


def scatter(r, seconds, rate, grain, tail=0.0):
    """Drops a sound at random moments. rate: hits per second, a number or a function of time.
    grain(t) returns (signal, gain)."""
    out = silence(seconds + tail)
    top = rate if not callable(rate) else max(rate(t) for t in np.linspace(0, seconds, 200))
    t = 0.0
    while top > 0:
        t += r.exponential(1 / top)
        if t >= seconds:
            break
        if callable(rate) and r.uniform() * top > rate(t):
            continue
        x, gain = grain(t)
        add(out, x, t, gain)
    return out


def crackle(r, seconds, rate, low=800, high=9000, sharpness=0.0008, spread=1.0):
    """Many tiny snaps of different size: fire, electricity, gravel, breaking ice. rate: number or array."""
    n = size(seconds)
    rate = np.broadcast_to(np.asarray(rate, float), (n,)) if np.ndim(rate) == 0 else fit(np.asarray(rate, float), seconds)
    hits = r.uniform(size=n) < rate / SR
    x = np.zeros(n)
    count = int(hits.sum())
    x[hits] = r.choice([-1, 1], count) * np.exp(r.normal(0, spread, count))
    kernel = r.standard_normal(size(sharpness * 7)) * np.exp(-times(sharpness * 7) / sharpness)
    x = signal.fftconvolve(x, kernel)[:n]
    return bp(x, low, high, 1)


# ---------------------------------------------------------------- water

def bubble(r, radius_mm, rise=0.12, seconds=None):
    """One air bubble in water rings with 3.26 kHz per millimetre of radius and climbs while it nears the surface."""
    f = 3260.0 / radius_mm
    damping = 0.13 / (radius_mm / 1000) + 0.0072 * (radius_mm / 1000) ** -1.5
    seconds = seconds or min(0.4, 7 / damping)
    t = times(seconds)
    phase = 2 * np.pi * f * (t + rise * damping * t ** 2 / 2)
    return np.sin(phase) * np.exp(-damping * t) * np.minimum(1, t * f * 1.5)


def bubbles(r, seconds, rate, small=1.0, large=8.0, tail=0.15):
    """Gurgling and splashing: bubbles between two radii in millimetres, small ones more often."""
    def grain(_):
        radius = small * (large / small) ** (r.uniform() ** 1.7)
        return bubble(r, radius, r.uniform(0.02, 0.3)), (radius / large) ** 0.8 * r.uniform(0.2, 1)
    return scatter(r, seconds, rate, grain, tail)


# ---------------------------------------------------------------- air

def drive(x, amount, bias=0.0):
    """Bends loud parts like overloaded tape or air: warm for small amounts, tearing for large ones."""
    y = np.tanh(x * amount + bias) - np.tanh(bias)
    return y / np.tanh(amount)


def shock(seconds, length, sharp=1.2):
    """Pressure wave of an explosion: sudden rise, slower fall, suction afterwards."""
    t = times(seconds)
    return (1 - t / length) * np.exp(-sharp * t / length)


def far(x, metres):
    """Air swallows high tones on a long way."""
    return lp(x, 20000 / (1 + (metres / 60) ** 1.1), 1) if metres > 5 else x


def open_air(r, seconds=2.0, strength=1.0, walls=((0.062, 0.13), (0.14, 0.12), (0.23, 0.10), (0.37, 0.085), (0.56, 0.06)), t60=2.2):
    """Answer of a landscape with some houses: single echoes, each smeared, and a long thin tail that gets duller."""
    out = silence(seconds)
    out[0] = 1
    for at, gain in walls:
        at *= r.uniform(0.85, 1.2)
        smear = lp(white(r, 0.05), 3800 / (1 + at * 5), 1) * np.exp(-times(0.05) / 0.012)
        add(out, smear / np.sqrt(np.sum(smear ** 2)), at, gain * strength * r.uniform(0.7, 1.2))
    tail = paint(r, seconds, lambda t, f: 10 ** (-3 * t / (t60 / (1 + (f / 2200) ** 1.1))) / (1 + (f / 2500)) * np.minimum(1, t / 0.09))
    return out + tail / np.sqrt(np.sum(tail ** 2)) * 0.2 * strength


def hall(r, seconds=1.2, t60=0.9, size_m=18, bright=5000, strength=1.0):
    """Answer of a big room, workshop or street canyon: dense early echoes and a smooth tail."""
    out = silence(seconds)
    out[0] = 1
    for _ in range(26):
        at = size_m / SOUND_SPEED * r.uniform(0.5, 3.5)
        add(out, np.array([r.choice([-1, 1]) * 0.28]), at, strength * 10 ** (-3 * at / t60))
    tail = paint(r, seconds, lambda t, f: 10 ** (-3 * t / (t60 / (1 + (f / bright) ** 1.4))) * np.minimum(1, t / (size_m / SOUND_SPEED)))
    return lp(out, bright * 2.5, 1) + tail * 0.02 * strength


def in_space(x, answer, seconds=None):
    y = signal.fftconvolve(x, answer)
    return fit(y, seconds) if seconds else y


# ---------------------------------------------------------------- machines

def engine(r, seconds, rpm, load=0.5, cylinders=12, exhaust=1.7, knock=0.5, rough=0.35, breath=0.5):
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
    pulses, knocks, gas = np.zeros(n + SR // 10), np.zeros(n + SR // 10), np.zeros(n)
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
    flow = white(r, seconds) * lp(pulses, 400, 1)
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


def whine(r, seconds, freq, harmonics=(1, 0.4, 0.25, 0.1), rough=0.06, wobble=0.004):
    """Turning machine: pump, motor, turbine. freq: number or curve."""
    n = size(seconds)
    freq = np.broadcast_to(np.asarray(freq, float), (n,)) if np.ndim(freq) == 0 else fit(freq, seconds)
    phase = 2 * np.pi * np.cumsum(freq * (1 + wobble * wander(r, seconds, 11))) / SR
    x = np.zeros(n)
    for k, gain in enumerate(harmonics, 1):
        x += gain * np.sin(phase * k + r.uniform(0, 6.28)) * (1 + 3 * rough * wander(r, seconds, 17 + 5 * k)) * (freq * k < SR * 0.45)
    # What makes it a machine and no whistle: noise that follows the same tones.
    side = tv_filter(white(r, seconds), lambda t, f: sum(gain / (1 + ((f - k * np.interp(t, times(seconds), freq)) / (20 + 0.035 * f)) ** 2)
                                                        for k, gain in enumerate(harmonics, 1)), 2048)
    return x + rough * 14 * side


def squeak(r, seconds, freq, grip=0.5):
    """Metal that sticks and slips: tracks, hinges, brakes. freq: number or curve."""
    n = size(seconds)
    freq = np.broadcast_to(np.asarray(freq, float), (n,)) if np.ndim(freq) == 0 else fit(freq, seconds)
    phase = np.cumsum(freq * (1 + 0.02 * wander(r, seconds, 40) + 0.03 * wander(r, seconds, 8))) / SR
    x = 2 * (phase % 1) - 1
    x = lp(x, 9000, 2) * (1 + 0.5 * wander(r, seconds, 60)) * np.clip(0.5 + wander(r, seconds, 14, 0.5 + grip), 0, 1.6)
    body = sum(resonator(x, f * r.uniform(0.95, 1.05), q) * g for f, q, g in ((1150, 9, 1), (1900, 14, 0.8), (2900, 16, 0.7), (4300, 18, 0.4)))
    return body + 0.08 * hp(x, 2500)


# ---------------------------------------------------------------- finish

def loudness(x, rate=SR):
    """Loudness of the loudest 0.4 seconds in LUFS (short sounds: of the whole)."""
    f1, f2 = signal.butter(2, 60, 'high', fs=rate, output='sos'), signal.butter(1, 1700, 'high', fs=rate, output='sos')
    y = signal.sosfilt(f1, x)
    y = y + 0.58 * signal.sosfilt(f2, y)
    window = min(len(y), int(0.4 * rate))
    power = np.convolve(y ** 2, np.ones(window) / window, 'valid') if len(y) < rate * 3 else \
        (np.cumsum(np.insert(y ** 2, 0, 0))[window:] - np.cumsum(np.insert(y ** 2, 0, 0))[:-window]) / window
    return -0.691 + 10 * np.log10(np.max(power) + 1e-12)


def limit(x, ceiling=0.89, release=0.06):
    """Keeps peaks below the ceiling without crackling."""
    from scipy.ndimage import maximum_filter1d, uniform_filter1d
    look = size(0.0025)
    need = np.maximum(1, maximum_filter1d(np.abs(x), 2 * look + 1) / ceiling)
    # The level falls at once and recovers slowly.
    k = np.exp(-1 / (release * SR))
    held = np.empty_like(need)
    level = 1.0
    for start in range(0, len(need), 32):
        top = need[start:start + 32].max()
        level = max(top, 1 + (level - 1) * k ** 32)
        held[start:start + 32] = level
    return x / np.maximum(need, uniform_filter1d(held, look))


def finish(x, lufs=-16.0, ceiling=0.89, start=0.001, end=0.02, low=28, squeeze=6.0):
    """Same loudness for sounds of the same kind, no offset, no clicks at the ends. Peaks give way by `squeeze` dB at most:
    a shot stays a shot instead of a block of noise."""
    x = fade(hp(x, low, 2), start, end)
    for _ in range(3):
        gain = min(db(lufs - loudness(x)), ceiling * db(squeeze) / (np.max(np.abs(x)) + 1e-9))
        x = limit(x * gain, ceiling)
        squeeze = 0.5
    return x


def to_rate(x, rate):
    from math import gcd
    g = gcd(int(rate), SR)
    return x if rate == SR else signal.resample_poly(x, int(rate) // g, SR // g, window=('kaiser', 9.0))


def loop_parts(bodies, joint_seconds=0.12):
    """Pieces of a loop that may follow each other in any order: each begins and ends in the same common piece."""
    j = size(joint_seconds)
    joint = bodies[0][:2 * j]
    a = np.sin(np.linspace(0, np.pi / 2, j))
    out = []
    for body in bodies:
        x = body.copy()
        x[:j] = x[:j] * a + joint[j:2 * j] * a[::-1]
        x[-j:] = x[-j:] * a[::-1] + joint[:j] * a
        out.append(x)
    return out


def loop(x, blend=0.25):
    """One piece that repeats without a seam."""
    j = size(blend)
    a = np.sin(np.linspace(0, np.pi / 2, j))
    out = x[:-j].copy()
    out[:j] = out[:j] * a + x[-j:] * a[::-1]
    return out
