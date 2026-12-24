"""Things: pieces that fall, are kicked or dragged, what soldiers handle, water, fire, nature, ground that shakes.

How it is built. A contact is a force during a short time, broken up by the grains that are crushed (`push`). A compact
body like a stone does not ring, it only pushes the air when it is stopped (`knock`). A body with walls or length has up
to some hundred inharmonic tones, each with its own place and its own end, and above them a crowd that is only noise that
dies (`Body`). When and how hard a piece touches the ground comes from a small simulation of a plate with four corners on
uneven ground (`clatter`) or of a stone that jumps (`hops`). Water is made of bubbles and drops; gravel, leaves, fire and
sand of thousands of small events whose sizes differ by decades (`swarm`, `cascade`). Loops are built on a circle
(`round_...`): their end runs into their start, there is no joint that could be heard.
"""
import numpy as np
from scipy import signal
from dsp import *
from registry import sound

C = SOUND_SPEED


# ================================================================ parts

def unit(x):
    """Peak 1."""
    return x / (np.max(np.abs(x)) + 1e-12)


def even(x):
    """Standard deviation 1."""
    return x / (np.std(x) + 1e-12)


def loud(x):
    """Same strength for sounds that are mostly silence: level of the loudest 30 milliseconds is 1."""
    n = size(0.03)
    power = np.convolve(x ** 2, np.ones(n) / n, 'same') if len(x) < 4 * n else signal.oaconvolve(x ** 2, np.ones(n) / n, 'same')
    return x / np.sqrt(np.max(power) + 1e-20)


def spread(r, sigma, count=None):
    """Factors around 1 that differ like sizes in nature do."""
    return np.exp(r.normal(0, sigma, count))


def give_way(x, top, hold=0.004, power=3, circle=False):
    """Where a swing rises above `top` it is turned down as a whole, with some milliseconds around it. Nothing is cut:
    a cut swing gets edges and sounds like a machine."""
    from scipy.ndimage import maximum_filter1d, uniform_filter1d
    k, mode = size(hold), 'wrap' if circle else 'nearest'
    level = maximum_filter1d(np.abs(x) if x.ndim == 1 else np.abs(x).max(1), 2 * k + 1, mode=mode)
    gain = uniform_filter1d((1 + (level / top) ** power) ** (-1 / power), k, mode=mode)
    return x * (gain if x.ndim == 1 else gain[:, None])


def soft(x, take=6.0):
    """Peaks give way by about `take` dB, all that is lower stays as it is. A microphone never sees the needle of a click."""
    return give_way(x, np.max(np.abs(x)) / db(take) + 1e-12)


def done(x, floor=-60.0, keep=0.04):
    """Cuts the silence at both ends off, so that a sound is heard at once, and lets the last bit fade."""
    size_ = np.abs(x)
    top = np.max(size_)
    begin = max(0, int(np.argmax(size_ > top * db(-42))) - size(0.004))
    level = np.maximum.accumulate(size_[::-1])[::-1]
    n = min(len(x), int(np.searchsorted(-level, -top * db(floor))) + size(keep))
    return fade(x[begin:n], 0.003 if begin else 0.0002, min(0.12, (n - begin) / SR / 4))


def band2(x, f, q):
    """Broad resonance, gain 1 at f, 6 dB per octave on both sides."""
    w = 2 * np.pi * min(f, SR * 0.46) / SR
    alpha = np.sin(w) / (2 * q)
    a0 = 1 + alpha
    return signal.lfilter([alpha / a0, 0, -alpha / a0], [1, -2 * np.cos(w) / a0, (1 - alpha) / a0], x)


def push(r, length, rough=0.6):
    """Force of one contact, area 1: a soft hump, broken up by the grains that give way."""
    n = max(2, int(round(length * SR)))
    t = (np.arange(n) + 0.5) / n
    p = np.sin(np.pi * t ** 0.8) ** 1.5
    if rough and n > 5:
        at = np.arange(0, n + 3, 3)
        p = np.maximum(0, p * (1 + 1.6 * rough * np.interp(np.arange(n), at, r.standard_normal(len(at)))))
    return p / (p.sum() + 1e-12)


def strike(target, r, at, strength, length, rough=0.6):
    """Adds one contact to a force signal."""
    p = push(r, length, rough) * strength
    i = int(at * SR)
    end = min(len(target), i + len(p))
    if end > i >= 0:
        target[i:end] += p[:end - i]
    return target


def knock(r, force, radius, shape=(1.4, 1.0, 0.7), sharp=0.75):
    """A compact body of `radius` metres is stopped: a wavelet that is over after one swing. Which side of it faces the
    ear changes with each contact."""
    sides = radius * np.asarray(shape) * spread(r, 0.12, len(shape))
    lean = r.dirichlet(np.ones(len(shape)))
    return sum(g * band2(force, 0.225 * C / a, sharp) for a, g in zip(sides, lean))


def crust(r, force, low=600, high=5000, t60=0.022):
    """The skin of the ground (slab, asphalt, dirt on it) answers a blow with a short dull scatter, never twice the same."""
    n = size(t60 * 1.1)
    x = r.standard_normal(n) * 10 ** (-3 * np.arange(n) / SR / t60)
    x = lp(hp(x, low, 1), high, 2)
    x[:3] *= (0.2, 0.5, 0.8)
    return signal.oaconvolve(force, x / np.sqrt(np.sum(x ** 2)))[:len(force)]


GROUND = {'hard': ((62, 1.8, 0.7), (108, 2.2, 0.9), (185, 2.4, 0.8), (330, 2.4, 0.5), (560, 2.4, 0.25)),
          'soil': ((52, 1.3, 0.7), (84, 1.5, 1.0), (138, 1.6, 0.8), (225, 1.7, 0.4), (370, 1.7, 0.16))}


def ground(r, force, kind='hard', pitch=1.0):
    """The ground gives way under a heavy piece and swings back: dull, over after two or three swings."""
    return sum(g * r.uniform(0.5, 1.3) * band2(force, f * pitch * r.uniform(0.84, 1.18), q) for f, q, g in GROUND[kind])


# ---------------------------------------------------------------- many small events

def scattered(r, n, at, gain, kernels, which=None):
    """Small sounds at the samples `at`."""
    out = np.zeros(n)
    which = r.integers(len(kernels), size=len(at)) if which is None else which
    if len(at) < 4000:
        for i, k, g in zip(at, which, gain):
            x = kernels[k]
            end = min(n, i + len(x))
            out[i:end] += g * x[:end - i]
        return out
    for i, kernel in enumerate(kernels):
        mine = which == i
        if mine.any():
            x = np.zeros(n)
            np.add.at(x, at[mine], gain[mine])
            out += signal.oaconvolve(x, kernel)[:n]
    return out


def tamed(gain, knee):
    """The few biggest events come closer to the others, but stay different: above `knee` only the root of a size counts."""
    much = np.maximum(1, np.abs(gain) / knee) if knee else 1
    return gain / much ** 0.5


def swarm(r, seconds, rate, kernels, sigma=1.0, level=None, knee=0):
    """Thousands of small events. rate: number or curve in events per second. level: curve for their size."""
    n = size(seconds)
    rate = np.full(n, float(rate)) if np.ndim(rate) == 0 else fit(np.asarray(rate, float), seconds)
    at = np.flatnonzero(r.uniform(size=n) < rate / SR)
    gain = tamed(spread(r, sigma, len(at)), knee) * r.choice([-1.0, 1.0], len(at))
    if level is not None:
        gain = gain * fit(np.asarray(level, float), seconds)[at]
    return scattered(r, n, at, gain, kernels)


def cascade(r, seconds, rate, kernels, children=(3, 18), span=0.07, sigma=0.7, calm=0.8, level=None, knee=0, inner=0.6):
    """One thing sets others going: events come in showers, each shower with its own size. rate: showers per second.
    level: curve for their size. inner: how much the events of one shower differ."""
    n = size(seconds)
    rate = np.full(n, float(rate)) if np.ndim(rate) == 0 else fit(np.asarray(rate, float), seconds)
    at, gain = [], []
    for start in np.flatnonzero(r.uniform(size=n) < rate / SR):
        count = int(r.integers(*children))
        when = np.sort(np.concatenate([[0], r.exponential(span * r.uniform(0.4, 1.6), count)]))
        at.append(start + (when * SR).astype(int))
        gain.append(tamed(spread(r, sigma), knee) * spread(r, inner, count + 1) * np.exp(-when / (span * 2.5) * calm) * (1 if level is None else level[start]))
    if not at:
        return np.zeros(n)
    at, gain = np.concatenate(at), np.concatenate(gain)
    keep = at < n
    return scattered(r, n, at[keep], (gain * r.choice([-1.0, 1.0], len(gain)))[keep], kernels)


def clicks(r, count, low, high, q=(0.7, 2.5), length=0.004, tilt=0.8):
    """Kernels: tiny snaps of different pitch, the lower ones stronger."""
    out = []
    for _ in range(count):
        f = low * (high / low) ** r.uniform()
        x = np.zeros(size(length))
        p = push(r, min(length / 2, 0.35 / f), 0.8)
        x[:len(p)] = p
        y = band2(x, f, r.uniform(*q)) * np.exp(-times(length) / (length * 0.3))
        out.append(unit(y) * (low / f) ** tilt)
    return out


def pebbles(r, count, small, large, soft_=1.0, tilt=1.2):
    """Kernels: small stones between two radii in metres that touch others. Big ones are lower and louder. soft_: dust
    between them makes the contact longer and duller."""
    out = []
    for i in range(count):
        a = small * (large / small) ** ((i + r.uniform()) / count)
        length = max(0.00011, 0.012 * a) * soft_
        force = np.zeros(size(0.012 + a * 0.4))
        strike(force, r, 0, 1, length, 0.9)
        for _ in range(int(r.integers(1, 5))):
            strike(force, r, r.exponential(0.0008 + 0.06 * a), r.uniform(0.1, 0.7), length * r.uniform(0.6, 1.4), 0.9)
        y = unit(knock(r, force, a, sharp=r.uniform(0.7, 1.4))) + 0.45 * unit(crust(r, force, 500, 5200, r.uniform(0.006, 0.016)))
        out.append(fade(unit(y), 0, 0.002) * (a / large) ** tilt)
    return out


def splinters(r, count=10, low=1200, high=9000, length=0.02, q=(2, 9)):
    """Kernels: fibres of wood that snap, each with a trace of the board behind it."""
    out = []
    for _ in range(count):
        x = np.zeros(size(length))
        strike(x, r, 0, 1, r.uniform(0.00005, 0.00025), 0.9)
        y = 0.4 * crust(r, x, low, high, 0.005)
        for _ in range(4):
            y += r.uniform(0.3, 1) * r.choice([-1, 1]) * band2(x, low * (high / low) ** r.uniform(), r.uniform(*q))
        out.append(fade(unit(y), 0, length / 3))
    return out


def air(r, x, level=-18.0, t60=0.30, bright=4000, more=0.25, top=11500):
    """Some metres of open air: high tones get lost a little, rough ground and things near by throw the sound back. No
    single echo that could be told apart."""
    seconds = len(x) / SR + more
    tail = paint(r, 0.5, lambda t, f: 10 ** (-3 * t / (t60 / (1 + (f / bright) ** 1.1))) / (1 + (f / bright) ** 1.2)
                 * np.minimum(1, (t + 0.0008) / 0.006) * np.minimum(1, f / 160), 256)
    tail[:size(0.0011)] = 0
    y = lp(fit(x, seconds), top, 1)
    return y + signal.oaconvolve(y, tail * db(level) / np.sqrt(np.sum(tail ** 2)))[:len(y)]


# ---------------------------------------------------------------- bodies that ring

class Body:
    """Tones of a body. f, t60, gain: one per tone. shapes: how strongly a blow at each of six points wakes each tone.
    haze: above the single tones there are so many that they are only noise that dies, one answer per point."""

    def __init__(self, f, t60, gain, shapes, haze=None):
        keep = (f > 25) & (f < 17000)
        self.f, self.t60, self.gain, self.shapes, self.haze = f[keep], t60[keep], gain[keep], shapes[keep], haze

    def answer(self, forces, calm=None, dull=1.0):
        """forces: (points, samples). calm: falling curve, the contact with the ground takes the ring away. dull: shorter."""
        forces = np.atleast_2d(forces)
        u = forces if calm is None else forces / calm
        out = np.zeros(forces.shape[1])
        decay = np.exp(-6.908 / (self.t60 * dull * SR))
        w = 2 * np.pi * self.f / SR
        for d, a, g, s in zip(decay, w, self.gain, self.shapes):
            out += signal.lfilter([0, g * d * np.sin(a)], [1, -2 * d * np.cos(a), d * d], s @ u)
        if self.haze is not None:
            for x, h in zip(u, self.haze):
                if np.any(x):
                    out += signal.oaconvolve(x, h * 10 ** (-3 * np.arange(len(h)) / SR * (1 / dull - 1) / 0.05) if dull < 1 else h)[:len(out)]
        return out if calm is None else out * calm

    def dressed(self, r, start, fall=4.0, points=6):
        """Lets the single tones run out below `start` and puts the crowd above in their place, falling `fall` dB per octave."""
        fadeout = np.clip((start - self.f) / (0.3 * start), 0, 1) ** 0.5
        probe = np.zeros((points, size(0.3)))
        probe[0, 0] = 1
        level = lambda x, a, b: np.sqrt(np.mean(np.abs(np.fft.rfft(x)[(np.fft.rfftfreq(len(x), 1 / SR) > a) & (np.fft.rfftfreq(len(x), 1 / SR) < b)]) ** 2) + 1e-20)
        reach = level(self.answer(probe), 0.45 * start, 0.8 * start)
        near = np.argsort(np.abs(self.f - start * 0.7))[:12]
        t60 = np.median(self.t60[near])
        haze = [paint(r, min(0.3, t60 * 1.6 + 0.02), lambda t, f: 10 ** (-3 * t / (t60 * (0.7 * start / np.maximum(f, start / 3)) ** 0.8))
                      / (1 + (0.86 * start / np.maximum(f, 1)) ** 9) * (np.maximum(f, start / 2) / start) ** (-fall / 6.02), 256) for _ in range(points)]
        now = np.mean([level(np.pad(h, (0, max(0, size(0.3) - len(h)))), 1.05 * start, 1.7 * start) for h in haze])
        self.gain = self.gain * fadeout
        self.haze = [h / now * reach * db(-fall * 0.75) for h in haze]
        return self


def fading(r, f, low, loss, power=1.0):
    """Time to fall by 60 dB: friction inside takes the same share of each swing, the ground sets an upper limit."""
    return 1 / (1 / low + loss * f ** power / 2.2) * spread(r, 0.3, len(f))


def plate(r, a, b, h, loss=0.012, low=0.5, dent=0.05, speed=5200, across=None, top=8000, most=380, thin=12.4, fall=4.0, power=1.0):
    """Sheet or board of a x b x h metres. across: speed of sound across the fibres of wood. Points: four corners and
    two places at the edge."""
    m, n = (g.ravel() for g in np.meshgrid(np.arange(90), np.arange(90)))
    f = 0.453 * h * (speed * (m / a) ** 2 + (across or speed) * (n / b) ** 2)
    f = f / np.sqrt(1 + (f * h / 900) ** 1.1)
    keep = (m + n >= 2) & (f < top)
    m, n, f = m[keep], n[keep], f[keep]
    order = np.argsort(f)
    if len(order) > most:
        # So many that they cannot be told apart: the noise takes over earlier.
        top = f[order[most]]
        order = order[:most]
    m, n, f = m[order], n[order], f[order]
    f = f * (1 + r.normal(0, dent, len(f)))
    x = np.array([0, 0, 1, 1, r.uniform(0.1, 0.9), 0.0]) + r.uniform(0, 0.03, 6) * np.array([1, 1, -1, -1, 0, 1])
    y = np.array([0, 1, 0, 1, 0.0, r.uniform(0.2, 0.8)]) + r.uniform(0, 0.03, 6) * np.array([1, -1, 1, -1, 1, 0])
    shapes = np.cos(np.pi * m[:, None] * x) * np.cos(np.pi * n[:, None] * y) * r.uniform(0.6, 1.2, (len(f), 6))
    # A thin sheet carries low tones badly into the air: front and back cancel out.
    radiate = 1 / np.sqrt(1 + (thin / h / f) ** 1.2) * np.minimum(1, (f * (a + b) / C) ** 0.7)
    gain = radiate * r.uniform(0.2, 1, len(f)) * r.choice([-1, 1], len(f))
    return Body(f, fading(r, f, low, loss, power), gain, shapes).dressed(r, top, fall)


def rod(r, length, gyration, wall=0.0, radius=0.0, loss=0.006, low=0.5, speed=5100, count=16, pair=0.008, bent=0.02, power=1.0):
    """Pipe, bar or beam that is free at both ends: bending tones in two directions that beat against each other, and for
    thin walls the tones of the ring. Points: the two ends, a little inside of each, two places between."""
    at = np.array([0.0, 1.0, 0.06, 0.93, r.uniform(0.2, 0.45), r.uniform(0.55, 0.8)])
    f, shapes, gain = [], [], []
    for k in range(1, count + 1):
        beta = (k + 0.5) * np.pi
        tone = beta ** 2 / (2 * np.pi * length ** 2) * speed * gyration / np.sqrt(1 + 6.2 * (beta * gyration / length) ** 2) * (1 + r.normal(0, bent))
        near = np.minimum(at, 1 - at)
        shape = (np.exp(-beta * near) + np.sqrt(2) * np.cos(beta * near + np.pi / 4)) / 2 * np.where(at > 0.5, (-1.0) ** k, 1)
        for side in (1 + pair * r.uniform(-1, 1), 1 + pair * r.uniform(-1, 1)):
            f.append(tone * side), shapes.append(shape * r.uniform(0.2, 1)), gain.append(r.choice([-1, 1]) * r.uniform(0.3, 1))
    if wall:
        for order in (2, 3, 4):
            base = wall / (np.sqrt(12) * radius ** 2) * speed / (2 * np.pi) * order * (order ** 2 - 1) / np.sqrt(order ** 2 + 1)
            for j in range(9):
                f.append(base * np.sqrt(1 + (0.55 * j * np.pi * radius / length * 8 / order) ** 2) * (1 + r.normal(0, 0.02)))
                shapes.append(np.cos(np.pi * j * at) * r.uniform(0.2, 1)), gain.append(r.choice([-1, 1]) * r.uniform(0.2, 0.8) / order ** 0.5)
    f, gain, shapes = np.array(f), np.array(gain), np.array(shapes)
    size_ = max(radius, gyration * 1.4)
    gain = gain * np.minimum(1, (f * 2 * np.pi * size_ / C) ** 0.8 + 0.06)
    return Body(f, fading(r, f, low, loss, power), gain, shapes)


def small_steel(r, low, high, count=9, t60=0.04, loss=0.004):
    """Bolt, bracket, catch: something small and hard whose tones follow no order. Above `high` they get weaker."""
    count = int(count * 1.7)
    f = low * (min(16000, high * 3.2) / low) ** np.sort(r.uniform(size=count))
    gain = r.uniform(0.3, 1, count) * r.choice([-1, 1], count) / np.sqrt(1 + (f / high) ** 4)
    return Body(f, fading(r, f, t60, loss), gain, r.uniform(-1, 1, (count, 6)))


def join(*bodies):
    out = Body(*(np.concatenate([getattr(b, k) for b in bodies]) for k in ('f', 't60', 'gain', 'shapes')))
    out.haze = next((b.haze for b in bodies if b.haze is not None), None)
    return out


# ---------------------------------------------------------------- how things fall

CORNERS = ((-1, -1), (-1, 1), (1, -1), (1, 1))


def clatter(r, a, b, speed, tilt, roll, spin=(0.0, 0.0), bounce=0.3, uneven=0.008, seconds=1.4, least=0.012, lively=0.75):
    """A plate of a x b metres falls on uneven hard ground: (time, strength, corner) of every contact. It lands on one
    corner, claps down on the others, jumps, and rattles faster and faster until it lies still."""
    ia, ib = a * a / 12 * 1.05, b * b / 12 * 1.05
    under = [r.uniform(0, uneven) for _ in range(4)]
    p, q, wp, wq = tilt, roll, spin[0], spin[1]
    y = a / 2 * abs(np.sin(p)) + b / 2 * abs(np.sin(q)) + max(under) + 0.002
    v, step, out, last = -speed, 1 / 6000, [], 0
    from math import sin, cos
    luck = iter(r.uniform(0.6, 1.35, 4000))
    first = None
    for i in range(int((seconds + 0.2) / step)):
        v -= 9.81 * step
        y += v * step
        p += wp * step
        q += wq * step
        hx, hy = a / 2 * sin(p), b / 2 * sin(q)
        if y - abs(hx) - abs(hy) > uneven:
            continue
        lx, ly = a / 2 * cos(p), b / 2 * cos(q)
        for k, (sx, sy) in enumerate(CORNERS):
            depth = y + sx * hx + sy * hy - under[k]
            if depth < 0:
                closing = -(v + sx * lx * wp + sy * ly * wq)
                if closing > 0:
                    keep = min(lively, bounce * next(luck, 1.0) * max(0.01, closing) ** -0.25) if closing > 0.02 else 0
                    blow = (1 + keep) * closing / (1 + lx * lx / ia + ly * ly / ib)
                    v += blow
                    wp += sx * lx * blow / ia
                    wq += sy * ly * blow / ib
                    if blow > least:
                        first = i if first is None else first
                        out.append(((i - first) * step + 0.0012, blow, k))
                        last = i
                if depth < -0.0004:
                    y -= depth * 0.1
        if first is not None and (i - last) * step > 0.35 or first is not None and (i - first) * step > seconds:
            break
    # What nobody hears any more is left out, and what comes after a long rest.
    top = max((c[1] for c in out), default=0)
    heard = [c for c in out if c[1] > 0.013 * top]
    for i in range(1, len(heard)):
        if heard[i][0] - heard[i - 1][0] > 0.42:
            return heard[:i]
    return heard


def hops(r, speed, bounce=(0.25, 0.55), stop=0.16, seconds=1.0, rock=0.5):
    """A stone that jumps: (time, speed) of each contact. How much is left after each depends on the corner it lands on.
    At the end it rocks to rest."""
    at, out = 0.0012, []
    while speed > stop and at < seconds:
        out.append((at, speed))
        if r.uniform() < rock:
            out.append((at + r.uniform(0.004, 0.022), speed * r.uniform(0.12, 0.5)))
        speed *= r.uniform(*bounce)
        at += 2 * speed / 9.81 * r.uniform(0.85, 1.1) + 0.002
    gap = r.uniform(0.02, 0.05)
    for _ in range(int(r.integers(1, 5))):
        speed *= r.uniform(0.5, 0.9)
        out.append((at, speed))
        at += gap
        gap *= r.uniform(0.6, 0.95)
    return out


def press(r, seconds, contacts, length, points=6, rough=0.7, power=0.85):
    """Forces of all contacts at the points of a body. Weak ones are a little longer. power below 1 lifts the weak ones."""
    out = np.zeros((points, size(seconds)))
    if contacts:
        top = max(c[1] for c in contacts)
        for at, blow, point in contacts:
            g = blow / top
            strike(out[point], r, at, g ** power, length * g ** -0.15 * r.uniform(0.75, 1.4), rough)
            if r.uniform() < 0.6:
                # Another spot of the same edge a moment later.
                strike(out[r.integers(points)], r, at + r.exponential(0.0025), g ** power * r.uniform(0.1, 0.6), length * r.uniform(0.6, 1.5), rough)
    return out


def settle(seconds, contacts, hold=0.08, leave=0.03):
    """The ring dies when the piece lies still: curve for Body.answer."""
    end = contacts[-1][0] if contacts else 0
    return np.maximum(1e-5, np.exp(-np.maximum(0, times(seconds) - end - leave) / hold))


def buzz(r, body, forces, gap=0.15, strength=0.5):
    """What lies loosely chatters: whenever the edge swings below the ground it is struck again. Weaker with every swing."""
    few = np.argsort(body.f)[:5]
    low = Body(body.f[few], body.t60[few], np.abs(body.gain[few]) / body.f[few] ** 0.5, body.shapes[few]).answer(forces)
    low = low / (np.max(np.abs(low)) + 1e-12)
    touch = np.maximum(0, np.diff(np.maximum(0, -low - gap), prepend=0))
    touch *= np.maximum(0, 1 + 1.0 * r.standard_normal(len(touch)))
    more = np.zeros_like(forces)
    more[r.integers(4)] = touch / (np.sum(np.abs(touch)) + 1e-9) * np.sum(np.abs(forces)) * strength
    return more


def loose_parts(r, seconds, contacts, kinds=4, low=900, high=5200, t60=0.05, each=(2, 9), span=0.05):
    """Bolts, links and brackets on a wreck that are shaken by every blow."""
    top = max(c[1] for c in contacts)
    out = np.zeros(size(seconds))
    for _ in range(kinds):
        body = small_steel(r, low, high, 9, t60)
        forces = np.zeros((6, len(out)))
        for at, blow, _p in contacts:
            when = at
            for _ in range(int(r.integers(*each))):
                when += r.exponential(span)
                strike(forces[r.integers(6)], r, when, (blow / top) ** 0.8 * spread(r, 0.7) * np.exp(-(when - at) / (span * 3)), r.uniform(0.00015, 0.0005), 0.8)
        out += unit(body.answer(forces)) * r.uniform(0.3, 1)
    return out


# ================================================================ pieces that fall

def stone_hit(r, radius, speed, seconds=0.3, crush=0.3, weight=0.0, ring=0.0):
    """One contact of a stone with hard ground: a few of its corners are crushed one after the other within some
    milliseconds. weight: how much the ground answers. ring: burnt brick or tile."""
    n = size(seconds)
    length = max(0.00012, 0.011 * radius * (speed / 3) ** -0.2)
    wide = 0.0022 + 0.07 * radius
    x, total = np.zeros(n), np.zeros(n)
    for corner in range(3):
        force = np.zeros(n)
        at = 0.0 if corner == 0 else r.exponential(wide)
        for _ in range(int(r.integers(1, 4 + int(25 * radius)))):
            strike(force, r, at, spread(r, 0.45) * np.exp(-at / wide), length * r.uniform(0.6, 1.4), 0.9)
            at += r.exponential(0.0005 + 0.03 * radius)
        x += knock(r, force, radius * spread(r, 0.22))
        total += force
    x = unit(x) + 0.5 * unit(crust(r, total, 450, 4500, 0.018 + 0.05 * radius))
    if ring:
        f = r.uniform(0.75, 1.3) * 60 / radius * np.array([1, 1.62, 2.4, 2.9, 3.7]) * spread(r, 0.05, 5)
        x += ring * unit(Body(f, fading(r, f, 0.09, 0.016), r.uniform(0.3, 1, 5), np.ones((5, 1))).answer(total))
    if crush:
        t = times(seconds)
        fine = 0.004 + 0.09 * radius
        x += crush * min(1, (speed / 4) ** 0.7) * loud(swarm(r, seconds, 6000 * np.exp(-t / fine), clicks(r, 8, 900, 7000, (0.7, 1.6), 0.003, 0.6), 1.1, np.exp(-t / fine))) * loud_of(x)
    if weight:
        x += weight * unit(ground(r, total, 'hard', (0.14 / radius) ** 0.3))
    return x


def loud_of(x):
    """Level of the loudest 30 milliseconds."""
    n = size(0.03)
    return np.sqrt(np.max(signal.oaconvolve(x ** 2, np.ones(n) / n, 'same')) + 1e-20)


@sound('stoneSmall', variants=6, lufs=-28.5)
def stone_small(r, v):
    """Splinter of concrete as big as a thumb or a fist: some clacks, closer and closer, then it rocks to rest."""
    s = 1.3
    radius = (0.017, 0.024, 0.033, 0.020, 0.040, 0.028)[v]
    x = silence(s)
    first = r.uniform(3.0, 5.0)
    for at, speed in hops(r, first, (0.28, 0.6), 0.2, s - 0.35):
        add(x, stone_hit(r, radius, speed, 0.12), at, (speed / first) ** 0.95)
    return done(air(r, soft(x, 7)))


@sound('stoneBig', variants=6, lufs=-20)
def stone_big(r, v):
    """Lump of a wall, 20 to 80 kg: the ground gives way, edges are crushed, it turns over once, crumbs follow."""
    s = 1.7
    radius = (0.11, 0.15, 0.19, 0.13, 0.22, 0.17)[v]
    x = silence(s)
    first = r.uniform(5, 8)
    contacts = [(0.0015, first), (r.uniform(0.02, 0.07), first * r.uniform(0.2, 0.5))]
    at = r.uniform(0.16, 0.34)
    for g in (r.uniform(0.25, 0.5), r.uniform(0.1, 0.28), r.uniform(0.05, 0.15)):
        contacts.append((at, first * g))
        at += r.uniform(0.09, 0.26)
    for at, speed in contacts:
        add(x, stone_hit(r, radius, speed, 0.5, 0.55, 1.1, 0.10), at, (speed / first) ** 0.9)
    t = times(s)
    crumbs = cascade(r, s, 34 * np.exp(-((t - 0.14) / 0.10) ** 2) + 13 * np.exp(-t / 0.4) * (t > 0.03), pebbles(r, 24, 0.006, 0.035, 1.6), (2, 12), 0.06)
    return done(air(r, soft(x + 0.30 * loud(crumbs) * loud_of(x), 6), -17, 0.38))


@sound('gravelSpill', variants=5, lufs=-23)
def gravel_spill(r, v):
    """Rubble trickles down a heap in showers: many at first, single stones at the end."""
    s = 2.4 + 0.3 * (v % 3)
    t = times(s)
    flow = np.exp(wander(r, s, 5, 0.55)) * np.minimum(1, t / 0.10) * np.exp(-(t / (0.75 + 0.12 * v)) ** 1.5)
    x = cascade(r, s, 42 * flow + 2.4 * np.exp(-t / 0.9), pebbles(r, 48, 0.0045, 0.026, 1.7, 1.0), (3, 22), 0.08, 0.7, knee=3, inner=0.8)
    x = x / (np.std(x) + 1e-9)
    big = silence(s)
    for _ in range(int(r.integers(4, 8))):
        at, radius = r.uniform(0.02, 0.5 * s), r.uniform(0.028, 0.055)
        for _ in range(int(r.integers(2, 5))):
            add(big, stone_hit(r, radius, 1.5, 0.15, 0.3, 0.12), at, spread(r, 0.5) * np.exp(-at / s))
            at += r.uniform(0.05, 0.22)
    slide = paint(r, s, lambda t, f: band(f, 180, 1100, 1.6), 512) * np.minimum(2, flow) ** 1.5
    return done(air(r, soft(x + 0.9 * even(big) + 0.25 * even(slide), 4), -19))


def metal_fall(r, body, contacts, seconds, length, rough=0.8, hold=0.08, loose=0.4, crumbs=0.25, thud_=0.35, kind='hard', slow=0):
    """Body of metal that touches the ground at `contacts`, with the dirt it crushes and the ground under it. slow: Hz, tons
    press the ground longer than their edge touches it."""
    forces = press(r, seconds, contacts, length, rough=rough)
    if loose:
        forces = forces + buzz(r, body, forces, 0.12, loose)
    ring = body.answer(forces, settle(seconds, contacts, hold))
    total = forces.sum(0)
    level = np.zeros(len(total))
    top = max(c[1] for c in contacts)
    for at, blow, _ in contacts:
        add(level, np.exp(-times(0.06) / 0.008) * blow / top, at)
    grit = swarm(r, seconds, 5000 * np.minimum(1, level), clicks(r, 8, 1200, 8000, (0.7, 1.8), 0.003), 1.0, level)
    x = ring / loud_of(ring)
    return x + crumbs * loud(grit) + thud_ * loud(ground(r, lp(total, slow, 1) if slow else total, kind))


@sound('metalPlate', variants=6, lufs=-20)
def metal_plate(r, v):
    """Torn piece of armour or sheet of a roof: one corner, the others clap down, then it rattles to rest."""
    a, b, h, speed = ((0.55, 0.40, 0.006, 3.6), (0.85, 0.55, 0.008, 3.2), (0.42, 0.34, 0.004, 4.0), (1.15, 0.75, 0.010, 3.4), (0.75, 0.28, 0.005, 3.8), (0.62, 0.60, 0.012, 3.0))[v]
    s = 1.7
    body = plate(r, a, b, h, 0.0145, 0.55 if a < 1 else 0.9, power=0.84)
    contacts = clatter(r, a, b, speed, r.choice([-1, 1]) * r.uniform(0.08, 0.4), r.choice([-1, 1]) * r.uniform(0.05, 0.3),
                       (r.uniform(-2, 2), r.uniform(-2, 2)), r.uniform(0.46, 0.60), 0.010, s - 0.35, lively=0.8)
    x = metal_fall(r, body, contacts, s, 0.0006 + 0.03 * h)
    if v % 2:
        x += 0.35 * loud(loose_parts(r, s, contacts[:12], 2, 700, 3400))
    return done(air(r, soft(x, 4)))


@sound('metalPipe', variants=6, lufs=-21)
def metal_pipe(r, v):
    """Piece of a tube: the ends strike in turn, then it rolls a moment and stops."""
    length, outer, wall = ((0.9, 0.024, 0.0026), (1.3, 0.030, 0.003), (0.6, 0.020, 0.002), (1.6, 0.045, 0.004), (0.75, 0.035, 0.0025), (1.1, 0.021, 0.003))[v]
    s = 2.0
    body = rod(r, length, outer * 0.68, wall, outer, 0.0125, 0.45, count=12, power=0.84).dressed(r, 6500, 5)
    contacts = [(at, blow, 0 if k < 2 else 1) for at, blow, k in
                clatter(r, length, outer * 2, r.uniform(2.5, 3.8), r.choice([-1, 1]) * r.uniform(0.1, 0.5), 0.0, (r.uniform(-2, 2), 0), r.uniform(0.50, 0.64), 0.006, 1.1, lively=0.8)]
    x = metal_fall(r, body, contacts, s, 0.0005, hold=0.14, loose=0.15, crumbs=0.2, thud_=0.15)
    # It rolls over the rough ground: many light touches, one side of it is dented.
    strong = [c[0] for c in contacts if c[1] > 0.06 * max(k[1] for k in contacts)]
    end = strong[-1] * 0.9
    far_ = r.uniform(0.35, 0.65)
    forces, at, turn = np.zeros((6, size(s))), end, r.uniform()
    while at < min(end + far_, s - 0.2):
        pace = 1 - (at - end) / far_
        step = r.exponential(0.013)
        turn += step * 3.2 * pace ** 0.6
        dent = 1 + 2.2 * max(0, np.cos(2 * np.pi * turn)) ** 8
        strike(forces[r.integers(6)], r, at, 0.05 * dent * pace * spread(r, 0.6), r.uniform(0.0006, 0.0014), 0.6)
        at += step
    x += 0.22 * loud(body.answer(forces, dull=0.35))
    return done(air(r, soft(x, 4)))


@sound('metalHeavy', variants=6, lufs=-19.5)
def metal_heavy(r, v):
    """Girder (even numbers) or turret (odd): tons that hardly jump. A deep dull clang, the ground under it, loose parts."""
    s = 2.1
    if v % 2 == 0:
        length, gyration = ((2.4, 0.055), (3.0, 0.075), (2.0, 0.045))[v // 2]
        body = join(rod(r, length, gyration, loss=0.016, low=0.6, count=12, bent=0.04, power=0.84), plate(r, length * 0.5, 0.24, 0.013, 0.02, 0.45, 0.07, top=4200, most=130, fall=6, power=0.84))
        shape, bounce = (length, 0.3), 0.17
    else:
        a, b, h = ((1.5, 1.2, 0.035), (1.9, 1.5, 0.045), (1.2, 1.0, 0.030))[v // 2]
        body = join(plate(r, a, b, h, 0.022, 0.30, 0.08, top=3200, most=110, fall=7), small_steel(r, 160, 900, 7, 0.28, 0.012))
        shape, bounce = (a, b), 0.10
    contacts = clatter(r, *shape, r.uniform(3, 4.5), r.choice([-1, 1]) * r.uniform(0.04, 0.2), r.choice([-1, 1]) * r.uniform(0.01, 0.10),
                       (r.uniform(-0.6, 0.6), r.uniform(-0.6, 0.6)), bounce, 0.02, 1.1, 0.03, 0.4)
    x = metal_fall(r, body, contacts, s, 0.0019, 0.9, 0.10, 0.25, 0.35, 1.0, slow=70)
    x += 0.30 * loud(loose_parts(r, s, contacts[:6], 4, 500, 3600, 0.07, (3, 10), 0.06))
    t = times(s)
    crumbs = cascade(r, s, 16 * np.exp(-((t - 0.22) / 0.16) ** 2), pebbles(r, 20, 0.006, 0.035, 1.6), (2, 12), 0.06)
    return done(air(r, soft(x + 0.14 * loud(crumbs), 6), -17, 0.42))


def earth(r, seconds, length, low=220, bright=2400):
    """Soil is pushed aside: crumbs and roots, over within `length`."""
    t = times(seconds)
    return loud(cascade(r, seconds, 900 * np.exp(-t / length), clicks(r, 12, low, bright, (0.6, 1.3), 0.008, 0.7), (2, 8), 0.008, 0.6))


@sound('metalSoft', variants=6, lufs=-23)
def metal_soft(r, v):
    """Metal on soil: a thump, a short dull clunk, earth that is thrown up and falls back."""
    a, b, h = ((0.5, 0.4, 0.008), (0.9, 0.5, 0.010), (0.4, 0.3, 0.006), (1.2, 0.6, 0.012), (0.7, 0.4, 0.006), (0.6, 0.5, 0.014))[v]
    s = 1.1
    body = plate(r, a, b, h, 0.032, 0.13, 0.06, top=3600, most=130, fall=8)
    contacts = clatter(r, a, b, r.uniform(3, 4.5), r.choice([-1, 1]) * r.uniform(0.1, 0.45), r.uniform(-0.2, 0.2), (0, 0), 0.10, 0.02, 0.45, 0.05, 0.2)
    small = (0.55 / np.sqrt(a * b)) ** 0.6
    forces = press(r, s, contacts, 0.0036 / small, rough=0.6)
    total = forces.sum(0)
    x = r.uniform(0.6, 0.95) * loud(body.answer(forces)) + 1.0 * loud(ground(r, total, 'soil', 1.3 * small)) + r.uniform(0.22, 0.42) * earth(r, s, 0.024 + 0.022 * r.uniform())
    t = times(s)
    clods = cascade(r, s, 26 * np.exp(-((t - 0.30) / 0.13) ** 2), snow_grains(r, 24), (2, 9), 0.03)
    return done(air(r, soft(x + 0.08 * loud(clods), 4), -20, 0.25, 3000, top=8000))


def wood_body(r, length, wide, thick, loss=0.022, low=0.16):
    return plate(r, length, wide, thick, loss, low, 0.05, 4700, 1300, top=4800, most=150, thin=18, fall=7)


@sound('woodPlank', variants=6, lufs=-22.5)
def wood_plank(r, v):
    """Board falls on hard ground: clack of one end, clap of the other, a short chatter."""
    length, wide, thick = ((1.2, 0.14, 0.024), (1.7, 0.18, 0.030), (0.8, 0.10, 0.020), (2.1, 0.20, 0.040), (1.0, 0.16, 0.028), (1.4, 0.09, 0.045))[v]
    s = 1.4
    body = wood_body(r, length, wide, thick, low=0.17)
    contacts = clatter(r, length, wide, r.uniform(2.4, 3.6), r.choice([-1, 1]) * r.uniform(0.06, 0.4), r.uniform(-0.15, 0.15), (r.uniform(-1, 1), 0), r.uniform(0.38, 0.5), 0.008, s - 0.4, lively=0.65)
    forces = press(r, s, contacts, 0.0009, rough=0.6)
    forces += buzz(r, body, forces, 0.2, 0.2)
    total = forces.sum(0)
    x = loud(body.answer(forces, settle(s, contacts, 0.05))) + 0.4 * loud(ground(r, total)) + 0.12 * loud(crust(r, total, 900, 5000, 0.012))
    return done(air(r, soft(x, 4)))


def breaking(r, seconds, at, length, count, power=1.3, points=6):
    """Fibres give way one after the other, sizes over decades. They come thicker and thicker until the big one, and a few
    stragglers after it."""
    forces = np.zeros((points, size(seconds)))
    before = at - length * (r.uniform(0.0008, 1, count) ** 2.2)
    after = at + length * r.exponential(0.45, count // 2)
    when = np.concatenate([before, after])
    big = np.minimum(40, r.uniform(0.001, 1, len(when)) ** (-1 / power)) / 40
    big[count:] *= np.exp(-(after - at) / length)
    for t, g in zip(when, big):
        if 0 <= t < seconds:
            strike(forces[r.integers(points)], r, t, g, r.uniform(0.00006, 0.0004), 0.9)
    # The big one: several bundles of fibres in a few milliseconds.
    t = at
    for _ in range(int(r.integers(4, 9))):
        strike(forces[r.integers(points)], r, t, spread(r, 0.5), r.uniform(0.0001, 0.0005), 0.9)
        t += r.exponential(0.004)
    return forces


@sound('woodBreak', variants=6, lufs=-22)
def wood_break(r, v):
    """Beam or crate bursts: it tears, cracks, and splinters fall."""
    s = 1.2
    body = wood_body(r, r.uniform(0.7, 1.5), r.uniform(0.08, 0.2), r.uniform(0.02, 0.05), 0.026, 0.12)
    second = wood_body(r, r.uniform(0.3, 0.6), r.uniform(0.05, 0.1), r.uniform(0.015, 0.03), 0.03, 0.08)
    at = (0.012, 0.05, 0.09)[v % 3]
    forces = breaking(r, s, at, 0.07 + 0.05 * (v % 3), 90)
    if v >= 2:
        forces += r.uniform(0.35, 0.7) * breaking(r, s, at + r.uniform(0.09, 0.2), 0.06, 40)
    total = forces.sum(0)
    x = loud(body.answer(forces)) + 0.4 * loud(second.answer(forces[::-1])) + 0.35 * loud(crust(r, total, 900, 6500, 0.012)) + 0.25 * loud(ground(r, total))
    t = times(s)
    # Each splinter that comes down is another piece of wood.
    chips = np.zeros(len(t))
    for _ in range(int(r.integers(6, 14))):
        low, own = 520 * 2.4 ** r.uniform(), np.zeros((6, size(0.35)))
        when = 0.0
        for k in range(int(r.integers(1, 4))):
            strike(own[r.integers(6)], r, when, 0.6 ** k, r.uniform(0.0003, 0.0009), 0.6)
            when += r.uniform(0.02, 0.09)
        add(chips, unit(small_wood(r, low, low * 6).answer(own)) + 0.3 * unit(crust(r, own.sum(0), 500, 3500, 0.012)), at + r.gamma(3.0, 0.11), spread(r, 0.6) * (700 / low) ** 0.5)
    x += 0.10 * loud(chips)
    return done(air(r, soft(x, 6)))


def small_wood(r, low=700, high=4200, count=14):
    """Chip or log: short and hollow, no order in the tones either."""
    count = int(count * 1.7)
    f = low * (min(15000, high * 3) / low) ** np.sort(r.uniform(size=count))
    gain = r.uniform(0.3, 1, count) * r.choice([-1, 1], count) * (low / f) ** 0.4 / np.sqrt(1 + (f / high) ** 4)
    return Body(f, fading(r, f, 0.06, 0.03), gain, r.uniform(-1, 1, (count, 6)))


def shard(r, wide, long_, thick=0.004):
    """Piece of a pane: few high tones."""
    m = np.array([1, 2, 0, 2, 1, 3, 2, 3, 0, 1])
    n = np.array([1, 0, 2, 1, 2, 0, 2, 1, 3, 3])
    f = 0.453 * 5400 * thick * ((m / long_) ** 2 + (n / wide) ** 2) * 0.72 * spread(r, 0.09, len(m))
    f = f / np.sqrt(1 + (f * thick / 900) ** 1.1)
    gain = r.uniform(0.2, 1, len(f)) * r.choice([-1, 1], len(f)) / np.sqrt(1 + (f / 6000) ** 2)
    return Body(f, fading(r, f, 0.14 * spread(r, 0.3), 0.0026), gain, r.uniform(-1, 1, (len(f), 6)))


def shower_of_glass(r, seconds, starts, sizes, speed=2.8, gain=None):
    """Each piece falls, claps down, jumps once or twice: always its own tones, each time another mixture of them."""
    out = silence(seconds)
    for i, (at, wide) in enumerate(zip(starts, sizes)):
        long_ = wide * r.uniform(1.0, 2.2)
        body = shard(r, wide, long_, r.uniform(0.003, 0.0055))
        n = size(0.55)
        forces = np.zeros((6, n))
        v, t = speed * r.uniform(0.6, 1.2), 0.0
        while v > 0.12 and t < 0.42:
            for _ in range(int(r.integers(1, 4))):
                strike(forces[r.integers(6)], r, t + r.exponential(0.004), v * spread(r, 0.5), r.uniform(0.00005, 0.00016), 0.6)
            v *= r.uniform(0.12, 0.42)
            t += 2 * v / 9.81 + r.uniform(0.002, 0.012)
        total = forces.sum(0)
        x = body.answer(forces) * 1.0
        x = x / (np.max(np.abs(x)) + 1e-12) + 0.35 * unit(crust(r, total, 1500, 8000, 0.006))
        add(out, x, at, (np.sqrt(wide * long_) / 0.1) ** 0.9 * (1 if gain is None else gain[i]))
    return out


@sound('glassShards', variants=6, lufs=-25)
def glass_shards(r, v):
    """Splinters of a pane fall on stone, one by one, and jump."""
    s = 1.8
    count = (16, 26, 11, 34, 20, 14)[v]
    starts = np.sort(np.concatenate([[0.0012], r.gamma(1.4, 0.12, count - 1)]))
    x = shower_of_glass(r, s, starts, r.uniform(0.022, 0.062, count))
    t = times(s)
    dust = swarm(r, s, 1500 * np.exp(-t / 0.05) + 130 * np.exp(-t / 0.3), clicks(r, 12, 3500, 12000, (1.5, 7), 0.004, 0.3), 1.0, np.exp(-t / 0.35))
    return done(air(r, soft(x / loud_of(x) + 0.22 * loud(dust), 5), top=10500))


@sound('glassWindow', variants=5, lufs=-19)
def glass_window(r, v):
    """Pane bursts: a blow, cracks run through it within milliseconds, the pieces jostle and come down one by one."""
    s = 2.4
    t = times(s)
    pane = plate(r, 0.9, 0.7, 0.004, 0.02, 0.10, 0.03, 5400, top=3500, most=200)
    force = np.zeros((6, len(t)))
    strike(force[4], r, 0.001, 1, 0.0008, 0.7)
    for _ in range(12):
        strike(force[r.integers(6)], r, 0.001 + r.exponential(0.012), 0.5 * spread(r, 0.6), 0.0004, 0.8)
    x = 0.55 * loud(pane.answer(force) * np.exp(-t / 0.05))
    cracks = cascade(r, s, 1400 * np.exp(-t / 0.016), clicks(r, 24, 1500, 12000, (0.8, 5), 0.005, 0.4), (2, 10), 0.012, 0.7)
    x += 0.8 * loud(cracks)
    count = 40
    x += 0.75 * loud(shower_of_glass(r, s, 0.002 + r.exponential(0.022, count), r.uniform(0.04, 0.14, count), 1.2))
    count = int(r.integers(34, 55))
    starts = np.concatenate([r.normal(0.34, 0.09, count * 2 // 3), 0.3 + r.gamma(1.6, 0.17, count // 3 + 1)])
    late = np.exp(-np.maximum(0, starts - 0.35) / 0.35)
    x += 0.60 * loud(shower_of_glass(r, s, np.maximum(0.05, starts), r.uniform(0.035, 0.13, len(starts)), 3.2, late))
    dust = swarm(r, s, 3000 * np.exp(-((t - 0.36) / 0.10) ** 2) + 100 * np.exp(-t / 0.5), clicks(r, 12, 3500, 12000, (1.5, 7), 0.004, 0.3), 1.0)
    return done(air(r, soft(x + 0.14 * loud(dust), 5), -17, 0.34, 5000, top=10500))


@sound('flesh', variants=6, lufs=-23)
def flesh(r, v):
    """Soft and heavy: a dull thump, a limb that follows, cloth. Nothing wet to speak of."""
    s = 0.9
    #  length of the blow, tone of the ground, when the limb follows, how strongly
    length, pitch, after, limb = ((0.0075, 1.75, 0.075, 0.55), (0.012, 1.40, 0.150, 0.35), (0.009, 1.95, 0.105, 0.28),
                                  (0.015, 1.25, 0.190, 0.60), (0.0065, 2.10, 0.055, 0.42), (0.0105, 1.55, 0.128, 0.22))[v]
    force = np.zeros(size(s))
    for at, g in ((0.001, 1.0), (r.uniform(0.006, 0.026), r.uniform(0.25, 0.65)), (after, limb), (after + r.uniform(0.02, 0.06), limb * r.uniform(0.3, 0.8))):
        strike(force, r, at, g, length * r.uniform(0.7, 1.3), 0.35)
    x = loud(ground(r, force, 'soil', pitch)) + 0.75 * loud(band2(force, 190 * pitch * r.uniform(0.85, 1.15), 0.9))
    t = times(s)
    touch = np.exp(-t / 0.018) + 0.45 * np.exp(-np.maximum(0, t - after) / 0.022) * (t > after)
    slap = swarm(r, s, 5000 * touch, clicks(r, 10, 350, 1700, (0.6, 1.1), 0.007, 0.8), 0.7, touch)
    cloth = cascade(r, s, 170 * np.exp(-t / 0.07), clicks(r, 14, 900, 3800, (0.6, 1), 0.005, 0.8), (3, 12), 0.02, 0.6, level=np.exp(-t / 0.10))
    return done(air(r, soft(x + 0.35 * loud(slap) + 0.07 * loud(cloth), 3), -21, 0.22, 2500, top=6500))


# ================================================================ kicked and pushed

@sound('kickStone', variants=6, lufs=-28)
def kick_stone(r, v):
    """Boot against a stone, it hops and skids over the ground."""
    s = 1.4
    radius = (0.022, 0.030, 0.018, 0.038, 0.026, 0.034)[v]
    x = silence(s)
    boot = np.zeros(size(0.2))
    strike(boot, r, 0, 1, 0.0035, 0.5), strike(boot, r, 0.006, 0.4, 0.004, 0.5)
    add(x, unit(band2(boot, 230, 1.3) + 0.8 * band2(boot, 520, 1.2)) + 0.3 * stone_hit(r, radius, 1.0, 0.2, 0.2), 0.001, 0.55)
    at, speed = r.uniform(0.05, 0.22), r.uniform(1.0, 1.7)
    level = 1.0
    while at < s - 0.3 and speed > 0.12:
        add(x, stone_hit(r, radius, 1.2 * speed + 0.4, 0.12, 0.3), at, level * spread(r, 0.35))
        if r.uniform() < 0.5:
            # It skids: many light touches.
            for _ in range(int(r.integers(2, 10))):
                at += r.exponential(0.008)
                add(x, stone_hit(r, radius, 0.8, 0.05, 0.2), at, 0.25 * level * spread(r, 0.6))
        at += 2 * speed / 9.81 * r.uniform(0.35, 1.0) + 0.004
        keep = r.uniform(0.3, 0.8)
        speed *= keep
        level *= keep ** 0.8
    # Rolls out.
    for _ in range(int(r.integers(3, 9))):
        at += r.exponential(0.028)
        add(x, stone_hit(r, radius, 0.6, 0.05, 0.2), at, 0.10 * level * spread(r, 0.5) + 0.012)
    return done(air(r, soft(x, 7)))


def kicked(r, count=(4, 9), first=(0.07, 0.15), pace=(0.03, 0.15), fade_=(0.5, 0.92)):
    """Contacts of a light piece that is kicked and tumbles over the ground."""
    contacts = [(0.0012, 0.8, 0)]
    at, level = r.uniform(*first), 1.0
    for _ in range(int(r.integers(*count))):
        point = int(r.integers(4))
        contacts.append((at, level * spread(r, 0.25), point))
        if r.uniform() < 0.5:
            contacts.append((at + r.uniform(0.004, 0.02), level * r.uniform(0.2, 0.7), 3 - point))
        at += r.uniform(*pace) * level ** 0.3
        level *= r.uniform(*fade_)
    return contacts


@sound('kickMetal', variants=6, lufs=-25)
def kick_metal(r, v):
    """Boot against a scrap of sheet: it hops and scrapes to rest."""
    s = 1.5
    a, b, h = ((0.30, 0.18, 0.003), (0.22, 0.15, 0.002), (0.40, 0.22, 0.004), (0.18, 0.12, 0.0015), (0.34, 0.14, 0.0025), (0.26, 0.24, 0.003))[v]
    body = plate(r, a, b, h, 0.016, 0.32, power=0.84)
    contacts = kicked(r)
    x = metal_fall(r, body, contacts, s, 0.0005, crumbs=0.3, thud_=0.12, loose=0.2)
    boot = np.zeros(size(s))
    strike(boot, r, 0.0012, 1, 0.0035, 0.5)
    x += 0.35 * loud(band2(boot, 240, 1.3))
    return done(air(r, soft(x + skid(r, s, body, 0.10, contacts[-1][0] + 0.05, 0.16), 5)))


def skid(r, seconds, body, start, stop, level):
    """The piece scrapes over the ground between its hops."""
    t = times(seconds)
    shape = np.clip((t - start) / 0.03, 0, 1) * np.clip((stop - t) / max(0.05, stop - start), 0, 1) ** 1.2 * np.exp(wander(r, seconds, 22, 0.8))
    forces = np.zeros((6, len(t)))
    for at in np.flatnonzero(r.uniform(size=len(t)) < 420 * np.minimum(1, shape) / SR):
        strike(forces[r.integers(6)], r, at / SR, shape[at] * spread(r, 0.8), r.uniform(0.0002, 0.0009), 0.8)
    return level * loud(body.answer(forces, dull=0.5)) if forces.any() else np.zeros(len(t))


@sound('kickWood', variants=6, lufs=-25)
def kick_wood(r, v):
    """Boot against a piece of a board, it tumbles away."""
    s = 1.2
    length, wide, thick = ((0.45, 0.08, 0.022), (0.30, 0.07, 0.030), (0.62, 0.10, 0.024), (0.36, 0.12, 0.018), (0.52, 0.06, 0.036), (0.40, 0.09, 0.026))[v]
    body = wood_body(r, length, wide, thick, 0.024, 0.12)
    contacts = kicked(r, (3, 7), (0.08, 0.16), (0.05, 0.16), (0.45, 0.85))
    forces = press(r, s, contacts, 0.0017, rough=0.35)
    total = forces.sum(0)
    x = loud(body.answer(forces, settle(s, contacts, 0.05))) + 0.35 * loud(ground(r, total)) + 0.10 * loud(crust(r, total, 900, 5000, 0.010))
    return done(air(r, soft(x + skid(r, s, body, 0.12, contacts[-1][0], 0.07), 4)))


def dragging(r, seconds, stop, jerks=9.0):
    """Something heavy is pushed over rough ground: it sticks, jumps on, sticks. Returns its pace and the touches."""
    t = times(seconds)
    pace = np.minimum(1, t / 0.07) * np.clip((stop - t) / 0.25, 0, 1) ** 0.6
    # Steps of its own length: the load builds up slowly and lets go at once.
    slip, at = np.zeros(len(t)), 0.0
    while at < stop:
        gap = r.gamma(3.0, 1 / jerks / 3.0) + 0.02
        length = min(gap * r.uniform(0.5, 1.1), 0.25)
        k = times(length + 0.03)
        add(slip, np.minimum(1, k / 0.004) * np.exp(-k / (length * 0.45)), at, spread(r, 0.45))
        at += gap
    slip = (0.16 + slip) * pace
    return slip


def touches(r, slip, rate, sigma=1.0, length=(0.0002, 0.0014), points=6):
    """Grains of the ground that are run over: forces at the points of the body."""
    forces = np.zeros((points, len(slip)))
    for at in np.flatnonzero(r.uniform(size=len(slip)) < rate * np.minimum(1.5, slip) / SR):
        strike(forces[r.integers(points)], r, at / SR, (0.2 + slip[at]) * spread(r, sigma), r.uniform(*length), 0.9)
    return forces


@sound('scrapeStone', variants=5, lufs=-23)
def scrape_stone(r, v):
    """A lump of concrete is pushed over the ground by a hull: it grinds in jerks and crushes what lies under it."""
    s = 1.7 + 0.12 * v
    slip = dragging(r, s, s - 0.3, 8 + v)
    radius = (0.10, 0.14, 0.08, 0.17, 0.12)[v]
    forces = touches(r, slip, 1100, 0.7, (0.0004, 0.0024)).sum(0)
    x = loud(knock(r, forces, radius)) + 0.55 * loud(crust(r, forces, 400, 3600, 0.02)) + 0.5 * loud(ground(r, forces))
    x += 0.35 * loud(cascade(r, s, 26 * slip, pebbles(r, 24, 0.006, 0.03, 1.7), (2, 14), 0.05))
    grind = paint(r, s, lambda t, f: band(f, 120, 900, 1.6), 512) * slip
    return done(air(r, soft(x + 0.35 * loud(grind), 8), top=9000))


@sound('scrapeMetal', variants=5, lufs=-23)
def scrape_metal(r, v):
    """Sheet or bumper is dragged over concrete: it judders, grates, and now and then a dull groan of the metal."""
    s = 1.7 + 0.12 * v
    slip = dragging(r, s, s - 0.3, 11 + 1.5 * v)
    a, b, h = ((0.8, 0.45, 0.006), (1.1, 0.5, 0.007), (0.6, 0.4, 0.005), (0.9, 0.6, 0.009), (0.7, 0.3, 0.004))[v]
    body = plate(r, a, b, h, 0.02, 0.2, 0.06, top=6000, most=260, fall=6)
    forces = touches(r, slip, 1500, 0.9, (0.0002, 0.0012))
    x = loud(body.answer(forces, dull=0.7)) + 0.3 * loud(ground(r, forces.sum(0)))
    # Where the edge catches, the sheet judders and groans for a moment: blows whose pace glides and is never even.
    pace, at = np.zeros(size(s)), r.uniform(0.1, 0.35)
    while at < s - 0.55:
        d = r.uniform(0.07, 0.20)
        u = times(d) / d
        add(pace, r.uniform(55, 130) * (1 + r.uniform(0.2, 0.7) * np.sin(np.pi * u ** 0.7)), at)
        at += d + r.uniform(0.15, 0.6)
    x += 0.34 * loud(creak(r, s, body, pace, 0.17, 0.45) * lp(np.minimum(1, pace / 60), 30, 1))
    return done(air(r, soft(x, 5), top=9500))


# ================================================================ things of soldiers

def case(r, f0, long_=1.0):
    """Empty cartridge: a cup of thin brass. Ring tones of the open mouth in pairs, tones of its length."""
    f = f0 * np.array([1, 1.012, 1.42 / long_, 1.63, 2.05, 2.07, 2.62, 2.66, 3.1, 3.7]) * spread(r, 0.015, 10)
    gain = np.array([0.7, 0.55, 0.7, 0.65, 1.0, 0.8, 0.9, 0.7, 0.7, 0.5]) * r.uniform(0.5, 1, 10) * r.choice([-1, 1], 10)
    return Body(f, fading(r, f, 0.30, 0.0018), gain, r.uniform(-1, 1, (10, 6)))


@sound('brassOnStone', variants=8, lufs=-32)
def brass_on_stone(r, v):
    """Case jumps over stone: bright, short, quicker and quicker, a trace of rolling."""
    s = 1.6
    f0 = (3600, 4300, 5000, 3300, 4700, 3900, 5400, 4100)[v]
    body = case(r, f0, r.uniform(0.9, 1.15))
    contacts = clatter(r, 0.05, 0.012, r.uniform(2.2, 3.4), r.uniform(-0.9, 0.9), 0.0, (r.uniform(-25, 25), 0), r.uniform(0.55, 0.75), 0.002, 1.1, 0.03, 0.8)
    forces = press(r, s, contacts, 0.00008, rough=0.4, power=0.8)
    end = contacts[-1][0]
    at, far_ = end + 0.01, r.uniform(0.15, 0.4)
    while at < end + far_:
        strike(forces[r.integers(6)], r, at, 0.035 * (1 - (at - end) / far_) * spread(r, 0.6), 0.00018, 0.5)
        at += r.exponential(0.016)
    x = loud(body.answer(forces, settle(s, contacts, 0.05, 0.02) ** 0.5)) + 0.30 * loud(crust(r, forces.sum(0), 1500, 7000, 0.008))
    return done(air(r, soft(x, 5), top=10000))


@sound('brassOnSoil', variants=6, lufs=-35)
def brass_on_soil(r, v):
    """Case falls into grass or dust: a small pat, hardly any ring."""
    s = 0.6
    body = case(r, r.uniform(3300, 5200))
    contacts = [(0.0012, 1.0, 0), (r.uniform(0.004, 0.02), r.uniform(0.2, 0.6), 1), (r.uniform(0.06, 0.15), r.uniform(0.1, 0.35), 2)]
    forces = press(r, s, contacts, 0.0011, rough=0.6)
    total = forces.sum(0)
    x = loud(band2(total, r.uniform(420, 700), 0.8)) + 0.22 * loud(body.answer(forces, dull=0.25)) + 0.55 * loud(crust(r, total, 700, 4500, 0.014))
    t = times(s)
    grass = cascade(r, s, 130 * np.exp(-t / 0.05), clicks(r, 20, 1500, 6500, (0.6, 1.4), 0.005, 0.6), (5, 22), 0.03, 0.5, level=np.exp(-t / 0.07))
    return done(air(r, soft(x + 0.30 * loud(grass), 5), top=8500))


@sound('magazineClick', variants=6, lufs=-29)
def magazine_click(r, v):
    """Magazine is pushed into the well: it grates over the edges, knocks against the end, the catch snaps in."""
    s = 0.8
    body = join(small_steel(r, 1500, 7000, 12, 0.030), small_steel(r, 420, 1500, 7, 0.035))
    forces = np.zeros((6, size(s)))
    enter, slide = 0.0012, r.uniform(0.07, 0.13)
    for at, g, d in ((enter, 0.30, 0.0004), (enter + r.uniform(0.012, 0.03), 0.16, 0.0003), (slide, 1.0, 0.0005), (slide + r.uniform(0.006, 0.014), 0.7, 0.00015),
                     (slide + r.uniform(0.018, 0.034), 0.35, 0.0002), (slide + r.uniform(0.10, 0.22), r.uniform(0.15, 0.4), 0.0003)):
        strike(forces[r.integers(6)], r, at, g, d, 0.8)
    at = enter + 0.012
    while at < slide:
        strike(forces[r.integers(6)], r, at, 0.045 * spread(r, 0.8) * (0.5 + at / slide), r.uniform(0.0001, 0.0005), 0.8)
        at += r.exponential(0.0016)
    total = forces.sum(0)
    x = loud(body.answer(forces)) + 0.35 * loud(crust(r, total, 900, 6000, 0.010)) + 0.30 * loud(band2(total, 330, 1.5))
    return done(air(r, soft(x, 5), -21, 0.2, top=9500))


@sound('breechClack', variants=6, lufs=-21)
def breech_clack(r, v):
    """Breech block of a tank gun slides and locks, inside of steel walls."""
    s = 1.2
    body = join(small_steel(r, 210, 1100, 13, 0.16, 0.008), small_steel(r, 1000, 4800, 18, 0.09, 0.006))
    forces = np.zeros((6, size(s)))
    slide = r.uniform(0.09, 0.16)
    lock, rest = slide + r.uniform(0.018, 0.04), slide + r.uniform(0.14, 0.26)
    for at, g, d in ((0.0012, 0.35, 0.0006), (slide, 1.0, 0.0009), (slide + 0.005, 0.5, 0.0005), (lock, 0.55, 0.0004), (lock + r.uniform(0.01, 0.03), 0.2, 0.0004), (rest, 0.35, 0.0005)):
        strike(forces[r.integers(6)], r, at, g, d, 0.8)
    at = 0.004
    while at < slide:
        strike(forces[r.integers(6)], r, at, 0.030 * spread(r, 0.8) * np.sin(np.pi * at / slide) ** 0.5, r.uniform(0.0003, 0.0012), 0.8)
        at += r.exponential(0.0014)
    total = forces.sum(0)
    x = loud(body.answer(forces)) + 0.55 * loud(ground(r, total, 'hard', 1.7)) + 0.25 * loud(crust(r, total, 600, 4200, 0.02))
    x += 0.10 * loud(loose_parts(r, s, [(slide, 1.0, 0), (rest, 0.4, 0)], 2, 1200, 4500, 0.05, (2, 7), 0.03))
    return done(in_space(soft(x, 5), hall(r, 0.6, 0.32, 2.5, 3200, 0.6), s + 0.2))


# ================================================================ water

def gulp(r, radius, climb=None, q=None):
    """One bubble of `radius` millimetres. It rings with 3.26 kHz per millimetre, a small one some dozen swings, a big one
    only a few, and gets a little higher while it comes up."""
    f = 3260 / radius
    q = q or np.clip(3.2 + 13 / radius ** 0.55, 4, 20) * r.uniform(0.75, 1.3)
    tau = q / (np.pi * f)
    t = times(min(0.45, 7 * tau))
    climb = r.uniform(0.01, 0.10) if climb is None else climb
    return np.sin(2 * np.pi * f * (t + climb * t ** 2 / (6 * tau))) * np.exp(-t / tau) * np.minimum(1, t * f * 1.5)


def drench(r, seconds, rate, small=0.4, large=6.0, count=90, sigma=0.6, level=None, steep=1.7, grow=1.0):
    """Drops and bubbles of a splash: many small ones, few big ones. rate: number or curve per second."""
    size_of = small * (large / small) ** ((np.arange(count) + r.uniform(size=count)) / count)
    pool = [gulp(r, a) * (a / large) ** grow for a in size_of]
    share = size_of ** -steep
    n = size(seconds)
    rate = np.full(n, float(rate)) if np.ndim(rate) == 0 else fit(np.asarray(rate, float), seconds)
    at = np.flatnonzero(r.uniform(size=n) < rate / SR)
    gain = spread(r, sigma, len(at)) * (1 if level is None else fit(level, seconds)[at])
    out = np.zeros(n)
    for i, k, g in zip(at, r.choice(count, len(at), p=share / share.sum()), gain):
        x = pool[k]
        end = min(n, i + len(x))
        out[i:end] += g * x[:end - i]
    return out


def patter(r, count=16, low=1500, high=9000):
    """Kernels: a drop strikes a skin of water, too small to pull a bubble under."""
    return clicks(r, count, low, high, (0.8, 3), 0.003, 0.5)


def handful(r, large, length):
    """A clump of water falls back: it slaps, breaks up, bubbles follow. large: biggest bubble in millimetres."""
    seconds = length * 4 + 0.08
    t = times(seconds)
    shape = np.minimum(1, t / (0.15 * length)) * np.exp(-t / length)
    slap = lp(hp(r.standard_normal(len(t)), 700 / large ** 0.5, 1), 5200 / large ** 0.35, 2) * shape * np.exp(wander(r, seconds, 60, 0.4))
    return unit(slap) + 0.9 * unit(drench(r, seconds, 1500 * shape, 0.35, large, 40)) + 0.35 * unit(swarm(r, seconds, 6000 * shape, patter(r, 8), 0.8, shape))


@sound('drip', variants=8, lufs=-34)
def drip(r, v):
    """One drop falls into still water: a small tick, a moment later the bubble it pulls under, sometimes a second one.
    The water it threw up falls back in droplets."""
    s = 0.5
    t = times(s)
    x = silence(s)
    tick = np.zeros(size(0.02))
    strike(tick, r, 0, 1, 0.0003, 0.8), strike(tick, r, r.uniform(0.0008, 0.003), 0.5, 0.0004, 0.8)
    add(x, unit(band2(tick, r.uniform(900, 2600), 0.8)) + 0.7 * unit(crust(r, tick, 900, 6000, 0.006)), 0.001, (0.20, 0.13, 0.30, 0.17, 0.25, 0.16, 0.34, 0.20)[v])
    at = r.uniform(0.010, 0.026)
    radius = (1.10, 1.62, 0.76, 2.35, 1.34, 2.95, 0.62, 1.95)[v] * r.uniform(0.98, 1.02)
    add(x, gulp(r, radius, r.uniform(0.04, 0.16), r.uniform(11, 20)), at, 1)
    if v % 3 != 1:
        add(x, gulp(r, radius * r.uniform(0.4, 0.75), r.uniform(0.03, 0.15), r.uniform(11, 20)), at + r.uniform(0.03, 0.11), r.uniform(0.08, 0.35))
    back = np.exp(-t / 0.03) + 0.7 * np.exp(-((t - r.uniform(0.09, 0.17)) / 0.03) ** 2)
    x += 0.10 * unit(drench(r, s, 170 * back, 0.25, 1.1, 40, 0.7)) + 0.06 * unit(swarm(r, s, 700 * back, patter(r, 12, 1500, 7000), 0.9))
    return done(air(r, x, -17, 0.35, 5000, top=12000))


@sound('plop', variants=6, lufs=-26)
def plop(r, v):
    """A stone sinks: slap, the hole closes over it with one hollow gulp, a few drops fall back."""
    s = 1.1
    t = times(s)
    big = (13, 9, 17, 11, 21, 15)[v]
    slap = lp(hp(r.standard_normal(len(t)), 350, 1), 3800, 2) * np.minimum(1, t / 0.0012) * np.exp(-t / 0.009)
    x = 0.55 * unit(slap)
    at = 0.022 + 0.0022 * big + r.uniform(0, 0.012)
    add(x, gulp(r, big, r.uniform(0.05, 0.16), r.uniform(5.5, 9)), at, 1)
    for _ in range(int(r.integers(1, 4))):
        add(x, gulp(r, big * r.uniform(0.25, 0.7), r.uniform(0.02, 0.15)), at + r.uniform(0.008, 0.07), r.uniform(0.15, 0.5))
    crown = np.exp(-((t - 0.05) / 0.03) ** 2) + 0.8 * np.exp(-((t - 0.26) / 0.10) ** 2) + 0.25 * np.exp(-((t - 0.5) / 0.15) ** 2)
    x += 0.30 * unit(drench(r, s, 420 * crown, 0.45, 4.0)) + 0.10 * unit(swarm(r, s, 2500 * crown, patter(r), 0.8))
    return done(air(r, soft(x, 3), -19))


def splash_(r, seconds, k, crack=0.0):
    """k: about how many times bigger than a brick. The body strikes the water, a crown of spray tears off, the hole
    behind it closes with a gulp, then the water that was thrown up comes down in clumps, big ones first."""
    t = times(seconds)
    x = np.zeros(len(t))
    force = np.zeros(len(t))
    for _ in range(int(4 + 2 * k)):
        strike(force, r, 0.001 + r.exponential(0.004 * k), spread(r, 0.5), r.uniform(0.001, 0.004) * k ** 0.6, 0.8)
    x += 0.8 * loud(sum(g * band2(force, f * r.uniform(0.85, 1.15) / k ** 0.55, 1.3) for f, g in ((150, 1), (270, 0.8), (480, 0.6))))
    slap = lp(hp(r.standard_normal(len(t)), 260 / k ** 0.5, 1), 4600, 2) * np.minimum(1, t / 0.0015) * np.exp(-t / (0.011 * k)) * np.exp(wander(r, seconds, 70, 0.35))
    x += 0.75 * loud(slap)
    if crack:
        x += crack * loud(swarm(r, seconds, 9000 * np.exp(-t / 0.012), clicks(r, 10, 900, 7000, (0.7, 1.5), 0.003, 0.6), 1.0))
    # Crown of spray.
    crown = np.minimum(1, t / (0.02 * k)) * np.exp(-t / (0.115 * k))
    x += 0.48 * loud(swarm(r, seconds, 22000 * crown, patter(r, 20, 1100, 8000), 0.7, np.sqrt(crown) * np.exp(wander(r, seconds, 25, 0.35))))
    # The hole closes.
    at = 0.062 * k * r.uniform(0.85, 1.2)
    for i in range(int(3 + k)):
        radius = r.uniform(6, 15) * k ** 0.75
        add(x, gulp(r, radius, r.uniform(0.03, 0.14), r.uniform(3.5, 6.5)), at + abs(r.normal(0, 0.022 * k)), 0.55 * spread(r, 0.35) * (radius / (15 * k ** 0.75)) ** 0.7)
    # What was thrown up comes down.
    back = 0.07 * k ** 1.05
    down = np.zeros(len(t))
    for i in range(int(26 * k ** 1.25)):
        after = r.gamma(2.4, 0.082 * k ** 1.05)
        weight = (1 - np.exp(-after / (0.09 * k))) * np.exp(-after / (0.27 * k ** 1.05)) * spread(r, 0.55) * 2
        large = np.clip(3.0 + 4.5 * weight * k ** 0.6, 2.5, 16)
        add(down, handful(r, large, (0.010 + 0.016 * weight) * k ** 0.5), back + after, weight)
    x += 0.95 * loud(down)
    fall = np.convolve(np.abs(down[::48]), np.hanning(60) / 30, 'same')
    fall = np.interp(np.arange(len(t)), np.arange(len(fall)) * 48, fall / (fall.max() + 1e-9))
    x += 0.22 * loud(swarm(r, seconds, 16000 * fall ** 0.6, patter(r, 20, 1800, 8500), 0.7, fall ** 0.6))
    # Foam goes out.
    foam = np.clip((t - back) / (0.2 * k), 0, 1) * np.exp(-np.maximum(0, t - back) / (0.32 * k))
    x += 0.07 * loud(cascade(r, seconds, 300 * foam, patter(r, 20, 2200, 9500), (2, 9), 0.02, 0.6))
    x += 0.16 * loud(drench(r, seconds, 150 * foam, 0.6, 4.5))
    return x


@sound('splashSmall', variants=6, lufs=-24)
def splash_small(r, v):
    """Something as big as a boot or a brick falls into water."""
    return done(air(r, soft(splash_(r, 1.5, (0.8, 1.0, 1.25, 0.9, 1.4, 1.1)[v]), 5), -20))


@sound('splashBig', variants=6, lufs=-18)
def splash_big(r, v):
    """Turret, girder or shell of a tank."""
    return done(air(r, soft(splash_(r, 2.9, (2.0, 2.4, 2.8, 2.2, 3.0, 2.6)[v], 0.2), 5), -18, 0.45))


@sound('splashHuge', variants=4, lufs=-14)
def splash_huge(r, v):
    """Shell of a battleship: the sea is thrown up as high as a house and comes down again."""
    s = 5.6
    k = (4.6, 5.2, 4.2, 5.6)[v]
    t = times(s)
    x = splash_(r, s, k, 0.5)
    force = np.zeros(len(t))
    for _ in range(9):
        strike(force, r, 0.001 + r.exponential(0.018), spread(r, 0.5), r.uniform(0.004, 0.012), 0.7)
    x += 1.0 * loud(ground(r, force, 'soil', 0.95))
    # The column goes up: a wide rush that loses its low part first.
    rise = np.minimum(1, t / 0.06) * np.exp(-t / 0.75) * np.exp(wander(r, s, 14, 0.35))
    x += 0.60 * loud(paint(r, s, lambda t, f: band(f, 90 + 330 * t, 2600, 1.1), 1024) * rise)
    return done(air(r, soft(x, 5), -16, 0.9))


@sound('bubbles', variants=5, lufs=-24)
def bubbles_(r, v):
    """Something sinks: air escapes in gulps, first in a hurry, then now and then."""
    s = 3.2
    t = times(s)
    x = silence(s)
    boil = np.zeros(len(t))
    at = 0.01
    while at < s - 0.6:
        tired = at / s
        big = r.uniform(11, 30) * (1 - 0.35 * tired)
        g = (big / 30) ** 0.8 * spread(r, 0.3) * (1 - 0.6 * tired)
        add(x, gulp(r, big, r.uniform(0.05, 0.25), r.uniform(3.2, 5.5)), at, g)
        for _ in range(int(r.integers(2, 6))):
            add(x, gulp(r, big * r.uniform(0.2, 0.6), r.uniform(0.02, 0.2)), at + r.exponential(0.035), g * r.uniform(0.2, 0.7))
        add(boil, np.minimum(1, times(0.25) / 0.01) * np.exp(-times(0.25) / 0.05), at, g)
        at += min(0.42, r.gamma(2.5, 0.036) * (1 + 3.0 * tired ** 1.5) + 0.02)
    x = x / loud_of(x)
    x += 0.40 * loud(drench(r, s, 700 * np.minimum(1.5, boil), 0.7, 7, level=boil ** 0.5))
    x += 0.22 * loud(drench(r, s, 60 * np.clip((s - t) / s, 0, 1), 0.8, 9, 50))
    x += 0.13 * loud(lp(hp(white(r, s), 180, 1), 1100, 2) * boil)
    x += 0.022 * loud(swarm(r, s, 2500 * np.minimum(1, boil), patter(r), 0.8, boil ** 0.5))
    return done(air(r, soft(x, 3), -20))


# ---------------------------------------------------------------- circles: loops without a joint

def round_noise(r, seconds, gain):
    """Noise whose end runs into its start. gain(f): level at each frequency."""
    n = size(seconds)
    f = np.maximum(np.fft.rfftfreq(n, 1 / SR), 1)
    spectrum = (r.standard_normal(len(f)) + 1j * r.standard_normal(len(f))) * gain(f)
    spectrum[0] = 0
    return even(np.fft.irfft(spectrum, n))


def round_wander(r, seconds, rate, depth=1.0, slope=0.0):
    """Smooth random curve on a circle, up to `rate` turns per second. slope: how much the slow turns dominate."""
    n = size(seconds)
    f = np.fft.rfftfreq(n, 1 / SR)
    spectrum = np.zeros(len(f), complex)
    k = np.arange(1, min(len(f), 2 * int(rate * seconds) + 4))
    spectrum[k] = (r.standard_normal(len(k)) + 1j * r.standard_normal(len(k))) / (1 + (f[k] / rate) ** 4) * (f[k] + 0.05) ** -slope
    return even(np.fft.irfft(spectrum, n)) * depth


def round_add(target, x, at, gain=1.0):
    """Mixes x into a circle."""
    n = len(target)
    i = int(round(at * SR)) % n
    while len(x):
        part = x[:n - i]
        target[i:i + len(part)] += part * gain
        x, i = x[len(part):], 0
    return target


def round_filter(x, gain, nfft=1024):
    """Filter that changes with time, on a circle. gain(t, f) must itself be a circle in t."""
    pad = nfft * 2
    seconds = len(x) / SR
    return tv_filter(np.concatenate([x[-pad:], x, x[:pad]]), lambda t, f: gain((t - pad / SR) % seconds, f), nfft)[pad:-pad]


def round_dull(x, corner):
    """The way through the air takes the high tones: 6 dB per octave above `corner`. On a circle and without delay."""
    gain = 1 / np.sqrt(1 + (np.fft.rfftfreq(len(x), 1 / SR) / corner) ** 2)
    return np.fft.irfft(np.fft.rfft(x, axis=0) * (gain if x.ndim == 1 else gain[:, None]), len(x), axis=0)


def round_reverb(x, answer):
    n = len(x)
    return np.fft.irfft(np.fft.rfft(x) * np.fft.rfft(fold(answer, n / SR) if len(answer) > n else np.pad(answer, (0, n - len(answer)))), n)


def fold(x, seconds):
    """What rings on after the end of a round is heard at its start."""
    n = size(seconds)
    out = x[:n].copy()
    for i in range(n, len(x), n):
        out[:len(x[i:i + n])] += x[i:i + n]
    return out


def lap(curve_, tail=1.0):
    """Rate of events for one round: none in the tail that is folded back."""
    return np.concatenate([curve_, np.zeros(size(tail))])


def at_time(curve_, t):
    """Value of a curve (one per sample) at the times t of a filter."""
    return curve_[(np.asarray(t) * SR).astype(int) % len(curve_)]


def calm_start(x):
    """Turns the circle until it begins at its quietest moment: whoever joins the ends there has the easiest task."""
    n = size(0.01)
    m = np.abs(x) if x.ndim == 1 else np.abs(x).max(1)
    level = np.sqrt(np.mean(m[:len(m) // n * n].reshape(-1, n) ** 2, 1))
    level = np.convolve(np.pad(level, 12, 'wrap'), np.hanning(27)[1:-1], 'valid')
    return np.roll(x, -n * int(np.argmin(level)), 0)


def ready(x, lufs, ceiling=0.80):
    """Loop at its final loudness, its peaks below the limit, so that nothing later has to push it down near the joint."""
    x = calm_start(x)
    sides = [x] if x.ndim == 1 else [x[:, 0], x[:, 1]]
    x = x * db(lufs - max(loudness(s) for s in sides))
    return give_way(x, ceiling, power=4, circle=True)


# ================================================================ fire

def blaze(r, seconds, low, breath, flutter, rush=0.45):
    """Roar of a fire: air that is sucked in and burnt in gulps. Above it the rush of the gas at some hundred Hz, which small
    loudspeakers can show too: it follows the gulps and flares up further than they do."""
    slow, fast = round_wander(r, seconds, breath, 0.34, 0.5), round_wander(r, seconds, flutter, 0.38)
    base = round_noise(r, seconds, lambda f: np.minimum(1, f / 70) ** 2 / (1 + (f / low) ** 1.7))
    upper = round_noise(r, seconds, lambda f: band(f, low * 1.8, low * 8, 1.0) / (1 + (f / 2600) ** 2))
    return even(base * np.exp(slow + fast)) + rush * even(upper * np.exp(2.0 * slow + 1.6 * fast))


def burning(r, seconds, tiny, showers, pops, low, sap=0.05, bark=1.0):
    """Crackle: steam bursts the cells of the wood. One snap sets others going, their sizes differ by three decades."""
    tail = 1.0
    long_ = seconds + tail
    mood = np.exp(round_wander(r, seconds, 0.5, 0.65, 0.5) + round_wander(r, seconds, 3.5, 0.55))
    mood /= mood.mean()
    x = 0.22 * even(fold(swarm(r, long_, lap(tiny * mood), clicks(r, 30, 1400, 10000, (0.7, 5), 0.003, 0.6), 1.15, knee=6.0), seconds))
    x += 0.60 * even(fold(cascade(r, long_, lap(showers * mood), splinters(r, 40, 800, 7000, 0.012, (1, 6)), (2, 18), 0.045, 0.8, knee=3, inner=1.0), seconds))
    # Loud pops: the log itself answers, sparks fly.
    big = silence(long_)
    at = r.uniform(0.2, 0.8)
    while at < seconds:
        body = small_wood(r, low, low * 9, 16)
        forces = np.zeros((6, size(0.25)))
        for k in range(int(r.integers(1, 4))):
            strike(forces[r.integers(6)], r, k * r.exponential(0.012), 0.8 ** k, r.uniform(0.0001, 0.0004), 0.9)
        g = spread(r, 0.45)
        add(big, unit(body.answer(forces)) + 0.6 * unit(crust(r, forces.sum(0), 900, 7000, 0.008)), at, g)
        sparks = splinters(r, 8, 1500, 9000, 0.008)
        for _ in range(int(r.integers(4, 22))):
            add(big, sparks[r.integers(8)], at + 0.01 + r.exponential(0.10), g * 0.13 * spread(r, 0.8))
        at += r.gamma(1.6, pops / 1.6) + 0.15
    x += bark * 3.4 * fold(big, seconds)
    # Sap boils out of the end of a log: a thin hiss that comes and goes and spits.
    level = np.maximum(0, round_wander(r, seconds, 0.35, 1.0) - 0.4) ** 1.3 * np.exp(round_wander(r, seconds, 24, 0.5))
    centre = 5200 * np.exp(round_wander(r, seconds, 0.6, 0.16))
    steam = round_filter(r.standard_normal(size(seconds)), lambda t, f: 1 / (1 + (np.abs(f - at_time(centre, t)) / 1500) ** 3), 512)
    return x + sap * steam * level


@sound('fireSmall', variants=1, lufs=-28, loop=True)
def fire_small(r, v):
    """A tyre, a bush, a camp fire: hardly any roar, single snaps."""
    s = 16.0
    return ready(0.36 * blaze(r, s, 180, 0.5, 7, 0.40) + 0.62 * round_dull(soft(burning(r, s, 30, 2.6, 2.4, 420, 0.10, 0.45), 5), 9000), -28)


@sound('fireBig', variants=1, lufs=-20, loop=True)
def fire_big(r, v):
    """A house or a wreck in full fire: it breathes and roars, beams snap."""
    s = 16.0
    return ready(0.80 * blaze(r, s, 135, 0.4, 5, 0.42) + 0.66 * round_dull(soft(burning(r, s, 75, 5.5, 1.7, 260, 0.10, 0.7), 3), 7000), -20)


@sound('fireTrees', variants=1, lufs=-20, loop=True)
def fire_trees(r, v):
    """Burning trees: needles and twigs go up in volleys above the roar."""
    s = 16.0
    volley = np.maximum(0, round_wander(r, s, 0.6, 1.0) - 0.3) ** 1.2 * np.exp(round_wander(r, s, 9, 0.4))
    twigs = fold(cascade(r, s + 1, lap(26 * volley), splinters(r, 40, 1200, 9000, 0.008, (1, 5)), (4, 26), 0.05, 0.7, knee=3, inner=1.0), s)
    return ready(0.68 * blaze(r, s, 145, 0.5, 6, 0.40) + round_dull(0.60 * soft(burning(r, s, 110, 6.0, 1.5, 320, 0.14, 0.75), 3) + 0.38 * even(soft(twigs, 2)), 7500), -20)


@sound('ignite', variants=5, lufs=-20)
def ignite(r, v):
    """Fuel catches: the air is pushed away softly, then flames flutter."""
    s = 1.9
    t = times(s)
    rise = (0.05, 0.11, 0.08, 0.16, 0.13)[v]
    level = np.minimum(1, t / rise) ** 1.6 * np.exp(-np.maximum(0, t - rise) / 0.19)
    puff = paint(r, s, lambda t, f: band(f, 55, 150 + 750 * np.exp(-((t - rise) / 0.11) ** 2), 1.3), 1024) * level * np.exp(wander(r, s, 22, 0.25))
    after = lp(hp(brown(r, s), 45), 420, 1) * np.clip((t - 0.5 * rise) / 0.25, 0, 1) * np.clip(1 - t / s, 0, 1) ** 1.3 * np.exp(wander(r, s, 8, 0.6))
    snaps = cascade(r, s, 16 * np.exp(-t / 0.7) * (t > 0.6 * rise), splinters(r, 24, 900, 7000, 0.010, (1, 6)), (1, 9), 0.05, 0.9, level=np.exp(-t / 0.6))
    return done(air(r, loud(puff) + 0.45 * loud(after) + 0.16 * loud(snaps), -20))


@sound('hiss', variants=6, lufs=-25)
def hiss(r, v):
    """Water on embers: it boils at once, spits, and dies away in patches."""
    s = 1.9
    t = times(s)
    level = np.minimum(1, t / 0.02) * (np.exp(-t / 0.14) + 0.38 * np.exp(-t / (0.35 + 0.05 * v))) * np.exp(wander(r, s, 14, 0.4)) * np.clip((s - t) / 0.6, 0, 1)
    steam = paint(r, s, lambda t, f: band(f, 1500 + 1500 * np.exp(-t / 0.25), 5200 + 3200 * np.exp(-t / 0.3), 1.2), 256) * level
    boil = cascade(r, s, 420 * np.minimum(1.4, level) + 6, clicks(r, 24, 1300, 7500, (0.8, 4), 0.004, 0.5), (3, 14), 0.012, 0.7, level=np.minimum(1, level) ** 0.75)
    low = drench(r, s, 240 * np.minimum(1, level), 1.5, 6.0, 30)
    return done(air(r, soft(0.55 * loud(steam) + 0.60 * loud(boil) + 0.16 * loud(low), 7), -21, top=8500))


@sound('ember', variants=8, lufs=-36)
def ember(r, v):
    """A spark bursts: one to five snaps, never the same size."""
    s = 0.6
    x = silence(s)
    low = (900, 1500, 700, 2100, 1100, 2600, 1300, 800)[v]
    grains = splinters(r, 9, low, min(8500, low * r.uniform(4, 8)), r.uniform(0.007, 0.018), (1, 7))
    at, g = 0.001, 1.0
    for _ in range(1 + v % 5):
        add(x, grains[r.integers(9)], at, g)
        at += r.exponential(0.045) + 0.003
        g = 0.75 * spread(r, 0.7)
    return done(air(r, soft(x, 7)))


# ================================================================ nature: single

def foliage(r, seconds, level, dry=0.5):
    """Leaves and twigs brush against each other: showers of tiny scratches. level: how much they move, 0 to about 1."""
    fine = cascade(r, seconds, 420 * level, clicks(r, 40, 1500, 8500, (0.6, 2.0), 0.005, 0.6), (3, 16), 0.018, 0.7)
    coarse = cascade(r, seconds, 60 * level, clicks(r, 20, 500, 2600, (0.6, 1.6), 0.008, 0.8), (2, 9), 0.03, 0.7)
    breath_ = paint(r, seconds, lambda t, f: band(f, 500, 4200, 1.0), 512) * level
    return loud(fine) + dry * 0.5 * loud(coarse) + 0.35 * loud(breath_)


def creak(r, seconds, body, rate, uneven=0.10, sigma=0.35):
    """Wood or steel under load sticks and slips: blows whose rate glides, each wakes the same body. rate: per second."""
    forces = np.zeros((6, size(seconds)))
    at = 0.0
    point = int(r.integers(6))
    while at < seconds:
        pace = rate[min(len(rate) - 1, int(at * SR))]
        if pace < 3:
            at += 0.02
            continue
        strike(forces[point], r, at, spread(r, sigma), 0.0006, 0.7)
        if r.uniform() < 0.12:
            point = int(r.integers(6))
        at += max(0.3, r.normal(1, uneven)) / pace
    return body.answer(forces)


@sound('treeCrack', variants=5, lufs=-20)
def tree_crack(r, v):
    """Trunk bursts: a few warnings, the blow, then long fibres tear. The wood behind answers low, the wood around too."""
    s = 2.3
    trunk = plate(r, r.uniform(2.2, 3.6), 0.34, 0.13, 0.042, 0.12, 0.06, 4300, 1200, top=3400, most=120, thin=40, fall=6)
    splint = wood_body(r, r.uniform(0.6, 1.2), 0.08, 0.02, 0.03, 0.07)
    at = (0.02, 0.10, 0.05, 0.16, 0.07)[v]
    forces = breaking(r, s, at, 0.06 + at, 80)
    tear = at
    for i in range(int(r.integers(4, 9))):
        tear += r.gamma(2, 0.045)
        forces += breaking(r, s, tear, 0.05, 40) * r.uniform(0.2, 0.75) * np.exp(-i / 5)
    total = forces.sum(0)
    x = loud(trunk.answer(forces)) + 0.45 * loud(splint.answer(forces[::-1])) + 0.45 * loud(crust(r, total, 700, 6000, 0.014)) + 0.35 * loud(ground(r, total, 'hard'))
    return done(air(r, soft(x, 5), -15, 0.75, 3000, 0.5))


@sound('treeFall', variants=5, lufs=-18)
def tree_fall(r, v):
    """It groans, the last fibres tear, the crown rushes through the air, branches break under it, the trunk strikes the
    ground, twigs and leaves settle."""
    s = 5.4
    t = times(s)
    down = (2.35, 2.6, 2.2, 2.75, 2.5)[v]
    trunk = plate(r, 3.4, 0.34, 0.13, 0.042, 0.12, 0.06, 4300, 1200, top=3400, most=120, thin=40, fall=6)
    twig = wood_body(r, 0.7, 0.05, 0.03, 0.03, 0.07)
    pace, strain = np.zeros(len(t)), np.zeros(len(t))
    at = 0.02
    for first, top_, last in ((9, 24, 13), (16, 44, 26), (30, 72, 45)):
        d = r.uniform(0.30, 0.46)
        u = times(d) / d
        add(pace, np.exp(np.interp(u, (0, r.uniform(0.35, 0.7), 1), np.log((first, top_, last)))) * r.uniform(0.85, 1.2), at)
        add(strain, np.sin(np.pi * u ** 0.7) ** 0.6, at, r.uniform(0.5, 1))
        at += d + r.uniform(0.04, 0.16)
    x = 0.42 * loud(creak(r, s, trunk, pace, 0.13, 0.45) * np.maximum(lp(strain, 20, 1), 0))
    forces = np.zeros((6, len(t)))
    for at in (0.45, 0.85, 1.15, 1.4):
        forces += breaking(r, s, at + r.uniform(-0.15, 0.15), 0.12, 50) * r.uniform(0.3, 0.9)
    x += 0.75 * loud(trunk.answer(forces)) + 0.25 * loud(crust(r, forces.sum(0), 800, 6000, 0.012))
    # The crown gathers speed.
    rush = np.clip((t - 0.9) / (down - 0.9), 0, 1) ** 2.2 * (t < down)
    x += 0.55 * np.where(t < down, 1, np.exp(-(t - down) / 0.05)) * loud(paint(r, s, lambda t, f: band(f, 160, 500 + 1500 * np.clip((t - 0.9) / (down - 0.9), 0, 1) ** 2, 1.1), 1024) * rush * np.exp(wander(r, s, 9, 0.25)))
    settle_ = (t >= down) * (np.exp(-(t - down) / 0.20) + 0.22 * np.exp(-(t - down) / 0.8))
    x += 0.62 * foliage(r, s, 0.35 * rush + settle_)
    # Branches break, the trunk lands.
    late = np.zeros((6, len(t)))
    for _ in range(26):
        late += breaking(r, s, down + r.gamma(1.3, 0.11), 0.02, 5) * spread(r, 0.7)
    x += 0.60 * loud(twig.answer(late)) + 0.35 * loud(crust(r, late.sum(0), 800, 6000, 0.012))
    blow = np.zeros(len(t))
    for _ in range(12):
        strike(blow, r, down + r.gamma(1.5, 0.06), spread(r, 0.5), r.uniform(0.004, 0.012), 0.6)
    x += 1.0 * loud(ground(r, blow, 'soil', 1.1)) + 0.4 * loud(trunk.answer(np.stack([blow] * 6) / 6))
    few = np.zeros((6, len(t)))
    for _ in range(int(r.integers(5, 11))):
        few += breaking(r, s, down + 0.4 + r.gamma(1.5, 0.4), 0.01, 3) * spread(r, 0.6)
    x += 0.16 * loud(twig.answer(few))
    return done(air(r, soft(x, 4), -17, 0.7, 3000, 0.5))


@sound('branch', variants=6, lufs=-25)
def branch(r, v):
    """A branch snaps and falls through leaves."""
    s = 1.4
    t = times(s)
    body = wood_body(r, r.uniform(0.35, 0.8), 0.035, 0.022, 0.03, 0.06)
    at = (0.008, 0.03, 0.05)[v % 3]
    forces = breaking(r, s, at, 0.03 + at / 2, 30)
    if v % 2:
        forces += 0.5 * breaking(r, s, at + r.uniform(0.06, 0.16), 0.03, 16)
    land = r.uniform(0.38, 0.62)
    rustle = 0.55 * np.exp(-((t - at - 0.10) / 0.09) ** 2) + 0.8 * np.exp(-np.maximum(0, t - land) / 0.10) * (t > land) + 0.12 * (t > at) * (t < land)
    x = loud(body.answer(forces)) + 0.45 * loud(crust(r, forces.sum(0), 900, 6500, 0.010))
    x += 0.38 * foliage(r, s, rustle * np.exp(wander(r, s, 12, 0.4)))
    drop = np.zeros((6, len(t)))
    for _ in range(3):
        strike(drop[r.integers(6)], r, land + r.exponential(0.03), spread(r, 0.4), 0.0025, 0.6)
    x += 0.30 * loud(ground(r, drop.sum(0), 'soil', 1.6)) + 0.25 * loud(body.answer(drop))
    return done(air(r, soft(x, 6), -18, 0.4))


@sound('leaves', variants=6, lufs=-29)
def leaves(r, v):
    """Somebody or something brushes through a bush."""
    s = 1.5
    t = times(s)
    level = sum(g * np.exp(-((t - at) / np.where(t < at, wide * 0.6, wide)) ** 2) for at, g, wide in
                zip(np.cumsum(r.uniform(0.09, 0.24, 4)), spread(r, 0.4, 4) * (1, 0.9, 0.6, 0.35), r.uniform(0.05, 0.13, 4)))
    return done(air(r, soft(foliage(r, s, level * np.exp(wander(r, s, 16, 0.35)), 0.5 + 0.1 * v), 5)))


def snow_grains(r, count=20):
    """Kernels: lumps and crystals of snow give way, soft and dull."""
    out = []
    for _ in range(count):
        d = r.uniform(0.006, 0.02)
        x = lp(hp(white(r, d), r.uniform(200, 700), 1), r.uniform(900, 3000), 2) * np.sin(np.pi * (times(d) / d) ** 0.6) ** 2
        out.append(unit(x) * r.uniform(0.3, 1))
    return out


@sound('snowSlide', variants=5, lufs=-24)
def snow_slide(r, v):
    """Snow slips from a branch or roof and lands in lumps: soft all the way."""
    s = 2.0
    t = times(s)
    land = (0.62, 0.8, 0.5, 0.95, 0.7)[v]
    slide = np.clip(t / (0.6 * land), 0, 1) ** 1.8 * np.where(t < land, 1, np.exp(-(t - land) / 0.05)) * np.exp(wander(r, s, 7, 0.22))
    x = 0.42 * loud(cascade(r, s, 260 * slide, snow_grains(r, 30), (2, 9), 0.02, 0.6)) + 0.26 * loud(paint(r, s, lambda t, f: band(f, 260, 1700, 1.3), 1024) * slide)
    blow, puff = np.zeros(len(t)), np.zeros(len(t))
    at = land
    for i in range(int(r.integers(4, 9))):
        g = spread(r, 0.5) * np.exp(-i / 4)
        strike(blow, r, at, g, r.uniform(0.008, 0.02), 0.4)
        add(puff, np.minimum(1, times(0.4) / 0.006) * np.exp(-times(0.4) / 0.055), at, g)
        at += r.exponential(0.06)
    x += 0.9 * loud(ground(r, blow, 'soil', 1.35)) + 0.55 * loud(paint(r, s, lambda t, f: band(f, 180, 1300, 1.3), 512) * puff) + 0.35 * loud(cascade(r, s, 200 * np.minimum(1, puff), snow_grains(r, 20), (2, 9), 0.02))
    return done(air(r, x, -23, 0.22, 2200, top=6000))


@sound('snowPuff', variants=6, lufs=-30)
def snow_puff(r, v):
    """A lump of snow bursts on the ground: puff."""
    s = 0.7
    t = times(s)
    blow = np.zeros(len(t))
    strike(blow, r, 0.001, 1, r.uniform(0.008, 0.016), 0.4), strike(blow, r, r.uniform(0.02, 0.06), 0.3, 0.012, 0.4)
    puff = np.minimum(1, t / 0.004) * np.exp(-t / r.uniform(0.03, 0.06))
    x = 0.8 * loud(ground(r, blow, 'soil', 1.7)) + 0.6 * loud(paint(r, s, lambda t, f: band(f, 220, 1500, 1.3), 256) * puff)
    x += 0.5 * loud(cascade(r, s, 330 * puff, snow_grains(r, 20), (2, 8), 0.025, 0.6))
    return done(air(r, x, -23, 0.2, 2200, top=6000))


@sound('sandPuff', variants=5, lufs=-29)
def sand_puff(r, v):
    """Sand is thrown up and rains down."""
    s = 1.2
    t = times(s)
    grains = clicks(r, 30, 1800, 8000, (0.6, 1.6), 0.0025, 0.7)
    back = r.uniform(0.18, 0.28)
    rain = np.where(t < back, np.exp(-((t - back) / 0.07) ** 2), np.exp(-(t - back) / 0.16)) * np.exp(wander(r, s, 14, 0.35))
    start = np.exp(-t / 0.025)
    thump = np.zeros(len(t))
    strike(thump, r, 0.001, 1, 0.009, 0.4)
    x = 0.8 * loud(ground(r, thump, 'soil', 1.7)) + 0.35 * loud(swarm(r, s, 14000 * start, grains, 0.7, start)) + 0.40 * loud(swarm(r, s, 7000 * rain, grains, 0.9, rain ** 0.5)) + 0.35 * earth(r, s, 0.03)
    return done(air(r, soft(x, 4), -21, 0.22, top=9000))


# ================================================================ nature: loops

def two_sides(r, seconds, gain, near=250):
    """Noise for both ears on a circle: low tones reach both alike, high ones each on its own."""
    n = size(seconds)
    f = np.maximum(np.fft.rfftfreq(n, 1 / SR), 1)
    common = 1 / (1 + (f / near) ** 1.5)
    middle, a, b = ((r.standard_normal(len(f)) + 1j * r.standard_normal(len(f))) for _ in range(3))
    level = gain(f)
    level[0] = 0
    out = np.stack([np.fft.irfft((middle * np.sqrt(common) + side * np.sqrt(1 - common)) * level, n) for side in (a, b)], -1)
    return out / np.std(out)


def place(target, x, at, side, gain=1.0):
    """Puts a sound to the left (-1) or right (1) into a stereo circle: later and duller at the far ear."""
    late = 0.00042 * side
    angle = (0.88 * side + 1) * np.pi / 4
    dull = lp(x, 9000 - 6000 * abs(side), 1)
    round_add(target[:, 0], x if side <= 0 else dull, at + max(0, late), gain * np.cos(angle))
    round_add(target[:, 1], x if side >= 0 else dull, at + max(0, -late), gain * np.sin(angle))


def seat(x, side):
    """The same for something that goes on for the whole round."""
    out = np.zeros((len(x), 2))
    late = int(round(0.00042 * abs(side) * SR))
    angle = (0.88 * side + 1) * np.pi / 4
    n = len(x)
    far_ear = np.fft.irfft(np.fft.rfft(np.roll(x, late)) / (1 + 1j * np.fft.rfftfreq(n, 1 / SR) / (9000 - 6000 * abs(side))), n)
    out[:, 0] = (x if side <= 0 else far_ear) * np.cos(angle)
    out[:, 1] = (x if side >= 0 else far_ear) * np.sin(angle)
    return out


def woods(r, seconds=2.0, t60=1.5, top=2600):
    """Answer of trees and slopes for both ears: single trunks first, then a haze that gets duller. Energy 1."""
    out = []
    for _ in range(2):
        x = paint(r, seconds, lambda t, f: 10 ** (-3 * t / (t60 * (0.65 + 0.35 * np.minimum(1, f / 1200)) / (1 + (f / top) ** 1.2))) * np.minimum(1, t / 0.04) * np.minimum(1, f / 300) / (1 + (f / 5000) ** 1.5), 512)
        level = np.std(x[:size(0.1)]) * 9
        for _ in range(18):
            at = r.uniform(0.012, 0.32)
            x[int(at * SR)] += level * np.exp(-at / 0.14) * r.normal()
        x = lp(x, 6500, 1)
        out.append(x / np.sqrt(np.sum(x ** 2)))
    return np.stack(out, -1)


def in_woods(near, wet, answer):
    """near: what comes straight, wet: what the wood throws back."""
    return near + np.stack([round_reverb(0.8 * wet[:, i] + 0.3 * wet[:, 1 - i], answer[:, i]) for i in range(2)], -1)


def note(r, seconds, path, level=((0, 0), (0.15, 1), (0.65, 0.85), (1, 0)), second=0.03, rough=0.003, buzz_=0.0, rate=110):
    """One syllable of a bird: a nearly clean tone that slides along `path` ((part of the time, Hz), ...)."""
    from scipy.interpolate import PchipInterpolator
    n = size(seconds)
    u = np.arange(n) / n
    f = np.exp(PchipInterpolator([p[0] for p in path], np.log([p[1] for p in path]))(u))
    f = f * (1 + rough * wander(r, seconds, 70)[:n] + buzz_ * np.sin(2 * np.pi * rate * u * seconds))
    phase = 2 * np.pi * np.cumsum(f) / SR
    a = np.clip(PchipInterpolator([p[0] for p in level], [p[1] for p in level])(u), 0, None)
    return (np.sin(phase) + second * np.sin(2 * phase + 0.7)) * a * (1 + 0.6 * buzz_ * 10 * np.sin(2 * np.pi * rate * u * seconds + 1))


def syllable(r, seconds, path, second=0.03, breath=0.12, shiver=0.15, rough=0.004, lean=0.42):
    """One syllable as a throat makes it: the tone slides and trembles, its strength swells and fades without a corner and
    shivers, and air hisses along with it. `lean`: where in its time it is strongest. path: ((part of the time, Hz), ...)"""
    from scipy.interpolate import PchipInterpolator
    n = size(seconds)
    u = (np.arange(n) + 0.5) / n
    f = np.exp(PchipInterpolator([p[0] for p in path], np.log([p[1] for p in path]))(u))
    f = f * (1 + rough * wander(r, seconds, 55)[:n] + 0.5 * rough * wander(r, seconds, 160)[:n])
    phase = 2 * np.pi * np.cumsum(f) / SR
    swell = np.sin(np.pi * u ** (np.log(0.5) / np.log(lean))) ** 1.4
    level = swell * np.exp(shiver * wander(r, seconds, 38)[:n] + 0.6 * shiver * wander(r, seconds, 110)[:n])
    # The hiss is noise around the tone: it turns the phase and the strength of a second voice at random.
    wide = lp(r.standard_normal((2, n + size(0.01))), 260, 1)[:, size(0.01):]
    wide /= np.std(wide) + 1e-12
    return (np.sin(phase) + second * np.sin(2 * phase + 0.7) + breath * (wide[0] * np.sin(phase) + wide[1] * np.cos(phase))) * level


def great_tit(r, tune=1.0, times_=4):
    """High and low, like a small saw."""
    out, at = silence(0.45 * times_ + 0.4), 0.0
    high, low = 5000 * tune, 3750 * tune
    for i in range(times_):
        k = 1 + r.normal(0, 0.004)
        add(out, note(r, 0.085, ((0, high * 1.18 * k), (0.25, high * 1.02 * k), (1, high * 0.98 * k)), ((0, 0), (0.12, 1), (0.7, 0.8), (1, 0))), at, 0.75 + 0.1 * min(i, 2))
        add(out, note(r, 0.135, ((0, low * 0.93 * k), (0.2, low * 1.02 * k), (0.8, low * k), (1, low * 0.96 * k)), ((0, 0), (0.2, 0.9), (0.6, 1), (1, 0))), at + 0.115, 0.9 + 0.1 * min(i, 1))
        at += 0.335 * r.uniform(0.985, 1.02)
    return out


def blackbird(r, tune=1.0, tune_no=0):
    """Slow fluted notes, then a thin twitter to itself."""
    tunes = (((0.17, (1900, 2120, 2100)), (0.11, (2650, 2480, 2420)), (0.31, (1760, 1700, 1930, 1880)), (0.15, (2280, 2850, 2700)), (0.24, (2050, 1980, 1640))),
             ((0.24, (1650, 1720, 1700)), (0.13, (2050, 2300, 2250)), (0.13, (2060, 2290, 2240)), (0.34, (2700, 2350, 1900, 1870))),
             ((0.12, (2400, 2100, 2050)), (0.28, (1580, 1800, 1840, 1820)), (0.20, (2300, 2320, 2900)), (0.22, (1950, 1720, 1680))))
    out, at = silence(3.0), 0.0
    for d, path in tunes[tune_no % 3]:
        k = tune * (1 + r.normal(0, 0.004))
        add(out, note(r, d, tuple((i / (len(path) - 1), f * k) for i, f in enumerate(path)), ((0, 0), (0.2, 0.9), (0.55, 1), (0.85, 0.6), (1, 0)), 0.05, 0.004), at, r.uniform(0.75, 1))
        at += d + r.uniform(0.02, 0.07)
    at += 0.05
    for _ in range(int(r.integers(5, 11))):
        d, f = r.uniform(0.022, 0.055), r.uniform(3900, 7000)
        add(out, note(r, d, ((0, f * r.uniform(0.85, 1.2)), (0.5, f), (1, f * r.uniform(0.8, 1.15)))), at, 0.16 * spread(r, 0.3))
        at += d + r.uniform(0.008, 0.04)
    return out


def tit(r, tune=1.0, times_=4):
    """Two notes to and fro, each time a little different."""
    out, at = silence(0.47 * times_ + 0.4), 0.0
    for i in range(times_):
        k = tune * (1 + r.normal(0, 0.008))
        high, low = 4700 * k, 3650 * k * (1 + r.normal(0, 0.004))
        add(out, syllable(r, r.uniform(0.078, 0.095), ((0, high * 1.10), (0.3, high * 1.01), (1, high * 0.955))), at, r.uniform(0.6, 0.8) * min(1, 0.7 + 0.2 * i))
        add(out, syllable(r, r.uniform(0.120, 0.145), ((0, low * 0.94), (0.25, low * 1.01), (0.7, low), (1, low * 0.95)), lean=0.5), at + r.uniform(0.108, 0.122), r.uniform(0.8, 1) * min(1, 0.7 + 0.2 * i))
        at += 0.335 * r.uniform(0.97, 1.05)
    return out


def finch(r, tune=1.0):
    """Falls in quick steps and ends with a flourish."""
    out, at = silence(2.7), 0.0
    for count, hz, end, length, gap, g in ((5, 5900, 3500, 0.070, 0.132, 0.45), (7, 4800, 2900, 0.056, 0.094, 0.65), (4, 3950, 2200, 0.082, 0.122, 0.9)):
        for _ in range(count + int(r.integers(-1, 2))):
            k = tune * (1 + r.normal(0, 0.012))
            add(out, syllable(r, length * r.uniform(0.9, 1.1), ((0, end * 1.25 * k), (0.18, hz * k), (0.6, (hz * end) ** 0.5 * k), (1, end * k))), at, g * r.uniform(0.75, 1.1))
            at += gap * r.uniform(0.95, 1.06)
    add(out, syllable(r, 0.17, ((0, 2500 * tune), (0.35, 5000 * tune), (0.6, 4000 * tune), (1, 2800 * tune))), at, 0.95)
    add(out, syllable(r, 0.15, ((0, 3200 * tune), (0.3, 4300 * tune), (1, 2200 * tune))), at + 0.19, 0.75)
    return out


def flute(r, tune=1.0, tune_no=0):
    """A blackbird: slow fluted notes that lean into each other, then a thin twitter to itself."""
    tunes = (((0.17, (1900, 2120, 2100)), (0.11, (2650, 2480, 2420)), (0.31, (1760, 1700, 1930, 1880)), (0.15, (2280, 2850, 2700)), (0.24, (2050, 1980, 1640))),
             ((0.24, (1650, 1720, 1700)), (0.13, (2050, 2300, 2250)), (0.13, (2060, 2290, 2240)), (0.34, (2700, 2350, 1900, 1870))),
             ((0.12, (2400, 2100, 2050)), (0.28, (1580, 1800, 1840, 1820)), (0.20, (2300, 2320, 2900)), (0.22, (1950, 1720, 1680))),
             ((0.20, (2150, 1900, 1930)), (0.10, (2900, 2500)), (0.26, (1700, 1560, 1690, 1660)), (0.16, (2000, 2450, 2380))))
    out, at = silence(3.0), 0.0
    for d, path in tunes[tune_no % 4]:
        k = tune * (1 + r.normal(0, 0.006))
        add(out, syllable(r, d * r.uniform(0.95, 1.08), tuple((i / (len(path) - 1), f * k) for i, f in enumerate(path)), 0.07, 0.10, 0.12, 0.005, 0.5), at, r.uniform(0.7, 1))
        at += d + r.uniform(0.0, 0.07)
    at += 0.05
    for _ in range(int(r.integers(5, 11))):
        d, f = r.uniform(0.022, 0.055), r.uniform(3700, 6500)
        add(out, syllable(r, d, ((0, f * r.uniform(0.85, 1.2)), (0.5, f), (1, f * r.uniform(0.8, 1.15))), breath=0.25), at, 0.15 * spread(r, 0.3))
        at += d + r.uniform(0.008, 0.04)
    return out


def sparrow(r, tune=1.0):
    """A sparrow: short, rough, full of overtones."""
    d, f = r.uniform(0.07, 0.13), 3100 * tune * r.uniform(0.9, 1.1)
    x = syllable(r, d, ((0, f * r.uniform(0.85, 1)), (0.3, f * r.uniform(1.2, 1.4)), (0.7, f * r.uniform(0.95, 1.1)), (1, f * 0.8)), 0.25, 0.30, 0.25, 0.010)
    return x * (1 + 0.25 * np.sin(2 * np.pi * r.uniform(120, 170) * times(d) + 1))


def warble(r, seconds, tune=1.0):
    """A warbler in a bush: a handful of figures of its own, each sung some times over, quick and never quite the same."""
    figures = []
    for _ in range(int(r.integers(5, 8))):
        steps = []
        for _ in range(int(r.integers(1, 4))):
            f = tune * r.uniform(2300, 4600)
            steps.append((r.uniform(0.03, 0.09), tuple((q, f * r.uniform(0.78, 1.25)) for q in (0, r.uniform(0.25, 0.5), r.uniform(0.55, 0.8), 1)), r.uniform(0.45, 1), r.uniform(0.006, 0.03)))
        figures.append(steps)
    out, at, last = silence(seconds + 0.5), 0.0, -1
    while at < seconds:
        pick = int(r.integers(len(figures)))
        pick, last = (pick + 1) % len(figures) if pick == last else pick, pick
        for _ in range(int(r.integers(1, 5))):
            for d, path, g, gap in figures[pick]:
                k = 1 + r.normal(0, 0.012)
                add(out, syllable(r, d * r.uniform(0.92, 1.1), tuple((q, f * k) for q, f in path), 0.05, 0.18, 0.2, 0.006), at, g * r.uniform(0.8, 1.1))
                at += d + gap * r.uniform(0.7, 1.4)
        at += r.uniform(0.02, 0.16)
    return out[:size(seconds + 0.4)]


def pigeon(r, tune=1.0, times_=2):
    """Five soft coos from the depth of the wood."""
    out, at = silence(3.0 * times_ + 0.3), 0.0
    for _ in range(times_):
        for d, hz, g, gap in ((0.22, 440, 0.55, 0.11), (0.52, 488, 1.0, 0.13), (0.36, 462, 0.85, 0.21), (0.17, 452, 0.6, 0.12), (0.24, 442, 0.55, 0.55)):
            f = hz * tune
            x = note(r, d, ((0, f * 0.86), (0.25, f * 1.01), (0.6, f), (1, f * 0.87)), ((0, 0), (0.35, 0.9), (0.6, 1), (1, 0)), 0.09, 0.012)
            x += 0.32 * unit(bp(white(r, d), f * 0.7, f * 1.8, 1)) * np.sin(np.pi * times(d) / d) ** 1.5
            add(out, x, at, g)
            at += d + gap
    return out


def crow(r, times_=3):
    """Rough and far away."""
    out, at = silence(0.85 * times_), 0.0
    for _ in range(times_):
        d = r.uniform(0.27, 0.36)
        u = times(d) / d
        f = 560 * np.interp(u, (0, 0.2, 0.7, 1), (0.92, 1.08, 1.03, 0.85)) * (1 + 0.02 * wander(r, d, 90))
        phase = 2 * np.pi * np.cumsum(f) / SR
        x = sum(np.sin(k * phase + k) / k ** 0.5 for k in range(1, 12))
        x = band2(x, 1350, 1.3) + 0.5 * band2(x, 2600, 2) + 0.35 * bp(white(r, d), 900, 3200, 1)
        x *= np.clip(1 + 0.5 * np.sin(2 * np.pi * np.cumsum(88 * (1 + 0.1 * wander(r, d, 30))) / SR), 0.2, 2) * np.minimum(1, u / 0.08) * np.minimum(1, (1 - u) / 0.25)
        add(out, unit(x), at, r.uniform(0.8, 1))
        at += r.uniform(0.62, 0.78)
    return out


def distant(x, metres):
    """Air and leaves take the high tones away, more with every tree."""
    return lp(lp(x, 26000 / (1 + (metres / 35) ** 0.9), 1), 15000 / (1 + (metres / 90) ** 0.8), 1)


@sound('birdsDay', variants=1, lufs=-31, loop=True)
def birds_day(r, v):
    """Edge of a wood in the morning. Nobody sings next to the microphone, the trunks throw a part of every call back. Many voices far away melt into one, a few closer ones stand out for a moment. Leaves move below it."""
    s = 24.0
    near, wet = np.zeros((size(s), 2)), np.zeros((size(s), 2))
    #          what                       at    side  metres level  wood
    for x, at, side, metres, g, w in ((tit(r, 1.0, 4), 0.9, 0.5, 45, 0.20, 0.30), (pigeon(r, 1.0, 2), 4.6, -0.85, 110, 0.026, 0.30),
                                      (finch(r, 1.0), 5.7, -0.4, 45, 0.24, 0.28), (sparrow(r), 8.6, 0.3, 26, 0.14, 0.25), (sparrow(r), 9.05, 0.3, 26, 0.18, 0.25), (sparrow(r, 1.06), 9.32, 0.42, 30, 0.12, 0.25), (sparrow(r), 10.1, 0.3, 26, 0.16, 0.25),
                                      (flute(r, 0.98, 0), 11.6, 0.7, 45, 0.21, 0.32), (finch(r, 0.94), 14.3, 0.1, 110, 0.11, 0.60), (flute(r, 1.03, 3), 16.4, 0.7, 45, 0.18, 0.32),
                                      (sparrow(r, 1.05), 18.9, -0.6, 30, 0.13, 0.25), (sparrow(r, 1.05), 19.2, -0.6, 30, 0.16, 0.25), (sparrow(r, 0.97), 19.75, -0.5, 34, 0.12, 0.25),
                                      (crow(r, 3), 20.3, -0.8, 240, 0.045, 0.9), (flute(r, 1.05, 1), 21.6, -0.2, 100, 0.09, 0.55)):
        x = distant(x, metres)
        place(near, x, at, side, g)
        place(wet, x, at + metres / C * 0.1, side * 0.6, g * w)
    # The choir behind them: warblers and tits that nobody could count.
    for at, seconds, side, metres, g in ((0.0, 5.5, -0.7, 95, 0.050), (7.4, 4.2, 0.85, 120, 0.050), (12.9, 6.0, -0.3, 105, 0.045), (17.6, 5.0, 0.5, 130, 0.055), (3.2, 3.5, 0.2, 160, 0.050), (9.8, 3.8, -0.95, 150, 0.050), (20.9, 3.4, 0.95, 110, 0.045)):
        x = distant(warble(r, seconds, r.uniform(0.9, 1.15)), metres) * np.interp(times(seconds + 0.4), (0, 0.5, seconds - 0.6, seconds + 0.4), (0.3, 1, 1, 0.2))
        place(near, x, at, side, g)
        place(wet, x, at, side * 0.7, g * 0.55)
    for _ in range(7):
        x, at, side, g = distant(tit(r, r.uniform(0.92, 1.1), int(r.integers(2, 6))), 170), r.uniform(0, s), r.uniform(-1, 1), 0.032 * spread(r, 0.4)
        place(near, x, at, side, g), place(wet, x, at, side * 0.7, g * 0.7)
    bed = two_sides(r, s, lambda f: band(f, 170, 1500, 0.9) / (1 + (f / 900) ** 0.7))
    stir = [np.exp(round_wander(r, s, 0.22, 0.35)) for _ in range(2)]
    leaf = [fold(cascade(r, s + 1, lap(9 * k ** 3), clicks(r, 24, 1200, 5000, (0.6, 1.6), 0.006, 0.7), (4, 22), 0.05, 0.6), s) for k in stir]
    out = in_woods(near, wet, woods(r)) + 0.012 * bed * np.stack(stir, -1) + 0.0040 * np.stack([even(x) for x in leaf], -1)
    return ready(out, -31)


def stridulate(r, tone, pulses, gap):
    """A cricket strikes its wings: some pulses, each a row of teeth that never catch quite evenly."""
    out = silence(pulses * gap + 0.03)
    for k in range(pulses):
        d = r.uniform(0.0155, 0.0195)
        x = syllable(r, d, ((0, tone * 1.014), (0.4, tone), (1, tone * 0.958)), 0.05, 0.16, 0.22, 0.003, 0.55)
        add(out, x, k * gap * r.uniform(0.97, 1.03), (0.45, 0.8, 1, 0.9)[k] * r.uniform(0.85, 1.1))
    return out


@sound('crickets', variants=1, lufs=-34, loop=True)
def crickets(r, v):
    """Warm night. Three that are a little closer sing in turns, with long pauses; behind them so many that no single one can
    be told apart, and their choir swells and thins out like a slow wave. Night air and grass carry it."""
    s = 24.0
    near, wet = np.zeros((size(s), 2)), np.zeros((size(s), 2))
    for side, tone, beat, pulses, gap, metres, g, bouts in ((-0.5, 4420, 2.25, 3, 0.037, 22, 0.075, ((0.8, 6.2), (15.3, 20.6))), (0.65, 4660, 2.65, 4, 0.033, 30, 0.062, ((7.6, 13.9),)), (0.05, 4250, 1.95, 3, 0.040, 38, 0.050, ((10.8, 17.1), (21.4, 25.2)))):
        for start, stop in bouts:
            at, first = start, 0.25
            while at < stop:
                x = distant(stridulate(r, tone * (1 + r.normal(0, 0.002)), pulses, gap), metres)
                last = min(1, (stop - at) / 0.9)
                place(near, x, at, side, g * first * last * r.uniform(0.8, 1.1)), place(wet, x, at, side * 0.7, g * first * last * 0.3)
                first = min(1, first + 0.18)
                at += r.normal(1, 0.035) / beat + (r.uniform(0.3, 0.9) if r.uniform() < 0.08 else 0)
    # The choir: every far one is only a beat in a shimmer. Groups swell and rest on their own.
    for tones in np.array_split(r.permutation(np.geomspace(3700, 5500, 60)), 6):
        mood = np.exp(round_wander(r, s, 0.16, 0.75))
        for tone in tones:
            beat, side, g = r.uniform(1.6, 3.1), r.uniform(-1, 1), 0.0034 * spread(r, 0.5) * (4300 / tone) ** 1.5
            count, phase = int(round(s * beat)), r.uniform(0, 1 / beat)
            for i in range(count):
                at = phase + (i + r.normal(0, 0.06)) * s / count
                d = r.uniform(0.085, 0.135)
                u = times(d) / d
                x = np.sin(2 * np.pi * tone * times(d) * (1 - 0.012 * u) + r.uniform(0, 6)) * np.sin(np.pi * u) * np.maximum(0.12, np.sin(np.pi * 3 * u))
                level = g * mood[int(at * SR) % len(mood)] * r.uniform(0.6, 1.2)
                place(near, x, at, side, level), place(wet, x, at, side * 0.7, 0.35 * level)
    bed = two_sides(r, s, lambda f: band(f, 170, 1100, 1.0) / (1 + (f / 700) ** 0.8)) * np.exp(np.stack([round_wander(r, s, 0.2, 0.28) for _ in range(2)], -1))
    out = in_woods(near, wet, woods(r, 1.2, 0.8, 3200)) + 0.0040 * bed
    # Two bush-crickets far off: a dry whirr without a tone, that stops now and then.
    t = times(s)
    for side, beat, low in ((-0.7, 17.0, 6400), (0.45, 21.0, 7000)):
        phase = 2 * np.pi * np.round(s * beat) * t / s + round_wander(r, s, 0.5, 1.5)
        on = np.clip(0.40 + 1.6 * round_wander(r, s, 0.10, 0.6), 0, 1) ** 1.5
        whirr = round_noise(r, s, lambda f: band(f, low, low + 3800, 2.5)) * (0.25 + np.maximum(0, np.sin(phase)) ** 1.5) * on * np.exp(round_wander(r, s, 6, 0.2))
        out += 0.0024 * seat(whirr, side)
    return ready(round_dull(out, 7500), -34)


def croak(r, pulses, rate, tones, rise=0.05, sharp=6.0):
    """Frog: short blows of air into a bubble of skin. tones: what the bubble answers with."""
    out = silence(pulses / rate * 1.15 + 0.06)
    at = 0.0
    for k in range(pulses):
        u = k / max(1, pulses - 1)
        d = 0.035
        blow = np.zeros(size(d))
        strike(blow, r, 0, 1, 0.0005, 0.5), strike(blow, r, 0.0021, 0.35, 0.0006, 0.5)
        x = sum(g * band2(blow, f * (1 + rise * u), sharp * r.uniform(0.85, 1.15)) for f, g in tones)
        add(out, fade(x, 0, 0.01), at, np.interp(u, (0, 0.35, 0.8, 1), (0.35, 0.95, 1, 0.55)) * r.uniform(0.85, 1.1))
        at += r.normal(1, 0.03) / rate
    return unit(out)


@sound('frogs', variants=1, lufs=-33, loop=True)
def frogs(r, v):
    """Pond at dusk: one deep frog now and then, two small ones that take turns, long pauses, a drop into the water."""
    s = 22.0
    near, wet = np.zeros((size(s), 2)), np.zeros((size(s), 2))
    deep = ((620, 1.0), (1180, 0.5), (2150, 0.22))
    for start, count in ((1.1, 3), (9.6, 2), (17.2, 3)):
        at = start
        for i in range(count):
            x = lp(croak(r, int(r.integers(15, 21)), 34 * r.uniform(0.97, 1.03), deep, 0.06, 5), 4500, 1)
            place(near, x, at, -0.45, 0.36 * (0.7 + 0.15 * min(i, 2))), place(wet, x, at, -0.3, 0.10)
            at += r.uniform(0.95, 1.4)
    small = ((930, 0.8), (2350, 0.8), (3300, 0.2))
    for start, count in ((4.9, 8), (13.4, 7)):
        at = start
        for i in range(count):
            for side, tune, late, g in ((0.55, 1.0, 0.0, 0.20), (0.85, 1.07, 0.125, 0.085)):
                if (i > 1 or side < 0.8) and r.uniform() < 0.94:
                    x = lp(croak(r, 9, 78 * tune, [(f * tune, a) for f, a in small], 0.04, 7), 6000, 1)
                    place(near, x, at + late, side, g * min(1, 0.4 + 0.2 * i)), place(wet, x, at + late, side * 0.6, g * 0.32 * min(1, 0.4 + 0.2 * i))
            at += r.normal(0.262, 0.012)
    for at, side, big in ((7.9, -0.1, 4.5), (15.9, 0.3, 2.6), (16.05, 0.32, 1.7), (20.9, -0.7, 3.4)):
        x = gulp(r, big, 0.08, 14)
        place(near, x, at, side, 0.09), place(wet, x, at, side, 0.06)
    # Night insects far behind the pond, hardly there.
    for _ in range(12):
        tone, beat, side = r.uniform(4200, 5000), r.uniform(2.0, 3.0), r.uniform(-1, 1)
        u = times(0.1) / 0.1
        chirp = np.sin(2 * np.pi * tone * times(0.1)) * np.sin(np.pi * u) * np.maximum(0, np.sin(np.pi * 3 * u)) ** 0.5
        count, phase = int(round(s * beat)), r.uniform(0, 1 / beat)
        for i in range(count):
            place(wet, chirp, phase + (i + r.normal(0, 0.03)) * s / count, side, 0.004)
    bed = two_sides(r, s, lambda f: band(f, 140, 800, 1.0) / (1 + (f / 600) ** 0.8)) * np.exp(np.stack([round_wander(r, s, 0.2, 0.25) for _ in range(2)], -1))
    return ready(in_woods(near, wet, woods(r, 1.6, 1.1, 2800)) + 0.0045 * bed, -33)


@sound('river', variants=1, lufs=-26, loop=True)
def river(r, v):
    """Shallow river over stones. Eight places where the water falls over a stone, each with its own voice and its own
    moods, and the whole width of it behind."""
    s = 20.0
    out = 0.13 * two_sides(r, s, lambda f: band(f, 260, 1300, 1.2) + 0.12 * band(f, 1400, 4500, 1.6)) * np.exp(np.stack([round_wander(r, s, 0.4, 0.10) for _ in range(2)], -1))
    for side, near, small, large, rate in ((-0.85, 0.55, 0.9, 5.0, 330), (-0.5, 1.0, 1.4, 8.0, 260), (-0.2, 0.5, 0.7, 3.6, 420), (0.05, 0.7, 2.0, 11.0, 150),
                                           (0.3, 0.45, 0.8, 4.0, 380), (0.55, 0.9, 1.2, 7.0, 280), (0.8, 0.6, 0.6, 3.2, 460), (0.95, 0.35, 2.4, 9.0, 120)):
        flow = np.exp(round_wander(r, s, 0.5, 0.22, 0.4) + round_wander(r, s, 4.5, 0.34))
        x = even(fold(drench(r, s + 1, lap(rate * flow), small, large, 80, 0.5, lap(flow ** 0.8), 1.3, 0.75), s))
        x += 0.20 * even(round_noise(r, s, lambda f: band(f, 800, 3000, 1.5)) * flow ** 1.4)
        out += 0.17 * near * seat(x, side)
    # Now and then a bigger gulp between the stones, one after the other at the same place.
    at = 0.1
    while at < s:
        side, big, g = r.uniform(-0.9, 0.9), r.uniform(2.2, 8), spread(r, 0.5)
        for _ in range(int(r.integers(1, 7))):
            place(out, gulp(r, big * r.uniform(0.7, 1.3), r.uniform(0.02, 0.15), r.uniform(7, 16)), at, side, 0.34 * g * spread(r, 0.4))
            at += r.uniform(0.02, 0.12)
        at += r.exponential(0.32)
    return ready(round_dull(out, 5500), -26)


def breaker(r, seconds, attack, hold, low, high):
    """One piece of a wave topples: the low part is gone first, foam hisses on."""
    t = times(seconds)
    x = paint(r, seconds, lambda t, f: band(f, low, 500 + (high - 500) * np.minimum(1, t / (attack * 1.6)), 0.9) * np.exp(-np.maximum(0, t - attack) / (hold / (0.7 + (250 / np.maximum(f, 60)) ** 0.5))), 1024)
    return x * np.minimum(1, t / attack) ** 1.7 * np.clip((seconds - t) / (0.4 * seconds), 0, 1) * np.exp(wander(r, seconds, 9, 0.18))


@sound('shore', variants=1, lufs=-25, loop=True)
def shore(r, v):
    """Beach on a calm day. Four waves, none like the other: one tips over at once with a dull blow, another spills slowly
    along the beach. Water rushes up the sand, fizzes, and runs back with a rustle of small stones."""
    s = 24.0
    out = 0.11 * two_sides(r, s, lambda f: band(f, 55, 340, 1.0) / (1 + (f / 500) ** 1.2), 500) * np.exp(np.stack([round_wander(r, s, 0.25, 0.3)] * 2, -1) + np.stack([round_wander(r, s, 0.6, 0.15) for _ in range(2)], -1))
    # Surf further along the beach: never quite silent.
    out += 0.012 * two_sides(r, s, lambda f: band(f, 500, 3000, 1.0), 250) * np.exp(np.stack([round_wander(r, s, 0.3, 0.35) for _ in range(2)], -1))
    grit = pebbles(r, 30, 0.003, 0.010, 3.0)
    fizz = patter(r, 30, 1800, 9000)
    #                                at   high side slow sudden
    for start, height, run, slow, sudden in ((2.0, 1.00, 1, 1.00, 0.55), (7.2, 0.42, -1, 0.80, 0.0), (15.1, 0.76, -1, 1.15, 0.25), (19.4, 0.50, 1, 0.85, 1.0)):
        # Deep swell that lifts itself before it breaks.
        lift = lp(hp(brown(r, 4.0), 45), 260, 2) * np.exp(-((times(4.0) - 2.6) / 0.85) ** 2)
        place(out, even(lift), start - 2.4, 0.1 * run, 0.07 * height)
        if sudden:
            # The lip strikes the water in front of it and shuts air in.
            blow = np.zeros(size(1.2))
            for _ in range(14):
                strike(blow, r, r.gamma(2.0, 0.07), spread(r, 0.5), r.uniform(0.006, 0.018), 0.6)
            place(out, even(ground(r, blow, 'soil', 1.5)), start + 0.25, 0.25 * run, 0.050 * height * sudden)
        long_ = (3.2 - 1.6 * sudden) * slow
        for i in range(26):
            # A few spills before, then the crest topples along the beach.
            u = i / 25
            at = start + long_ * u ** 0.9 - 0.9 * slow + r.uniform(-0.15, 0.2)
            power = np.interp(u, (0, 0.2 - 0.12 * sudden, 0.42 - 0.24 * sudden, 0.62 - 0.3 * sudden, 1), (0.06, 0.22, 0.65, 1.0, 0.45))
            x = breaker(r, r.uniform(2.2, 3.4), (r.uniform(0.20, 0.42) + 0.40 * (1 - power)) * (1.25 - 0.5 * sudden), r.uniform(0.35, 0.8) * height ** 0.5, r.uniform(90, 260), r.uniform(1500, 3300) * height ** 0.4 * (0.6 + 0.4 * power))
            place(out, even(x), at, np.clip(run * (1.9 * u - 0.95) * (1 - 0.4 * sudden) + r.normal(0, 0.15), -1, 1), 0.070 * height * power * spread(r, 0.30))
        # Up the sand, and back.
        reach = 0.7 + 0.45 * height
        for ear in range(2):
            t = times(9.0)
            k = (t - 0.35 * run * (ear - 0.5) - 0.3 * long_) / (slow * reach)
            up = np.interp(k, (0, 0.8, 1.7, 3.0, 4.6, 6.5), (0, 0.25, 1, 0.7, 0.22, 0)) ** 1.2
            back = np.exp(-((k - 5.0) / np.where(k < 5.0, 0.9, 1.25)) ** 2)
            x = 0.055 * even(paint(r, 9.0, lambda t, f: band(f, 900, 3200 + 2600 * np.exp(-t / 2.5), 1.0), 1024) * up * np.exp(wander(r, 9.0, 6, 0.16)))
            x += 0.045 * even(soft(swarm(r, 9.0, 9000 * up, fizz, 0.6, up ** 0.5), 6))
            x += 0.030 * even(paint(r, 9.0, lambda t, f: band(f, 1100, 4200, 1.3), 1024) * back * np.exp(wander(r, 9.0, 8, 0.2)))
            x += 0.030 * even(soft(cascade(r, 9.0, 190 * back, grit, (3, 14), 0.06, 0.5), 9))
            round_add(out[:, ear], x, start, height ** 0.7)
        gurgle = drench(r, 6.0, 130 * np.exp(-((times(6.0) - 2.2) / 1.3) ** 2), 0.7, 4, 60, 0.4)
        place(out, even(soft(gurgle, 8)), start + 1.0, 0.3 * run, 0.020 * height)
    return ready(round_dull(out, 4500), -25)


@sound('openSea', variants=1, lufs=-28, loop=True)
def open_sea(r, v):
    """Away from land: hills of water that pass, brighter towards their top, wavelets that slap against each other, now
    and then a crest that breaks and hisses."""
    s = 24.0
    out = 0.045 * two_sides(r, s, lambda f: band(f, 55, 190, 1.3), 400) * np.exp(np.stack([round_wander(r, s, 0.2, 0.22) for _ in range(2)], -1))
    # Seven hills per round, none like the other and never in step, each comes from one side and leaves to the other.
    at = 0.4
    for high, pause in ((0.5, 3.9), (1.0, 2.4), (0.35, 4.6), (0.72, 3.1), (0.9, 2.2), (0.3, 4.9), (0.45, 2.9)):
        d = r.uniform(5.2, 7.0)
        run = r.choice([-1, 1])
        for ear in range(2):
            peak_ = d * 0.46 + 0.35 * run * (ear - 0.5) * 2
            def hill(t, f):
                u = np.where(t < peak_, (t / peak_) ** 1.6, np.clip((d - t) / (d - peak_), 0, 1) ** 1.3)
                return u * band(f, 85, 170 + 1500 * high * u ** 2.2, 0.95)
            x = paint(r, d, hill, 1024) * np.exp(wander(r, d, 3.5, 0.16) + wander(r, d, 11, 0.12))
            round_add(out[:, ear], even(x), at, 0.075 * high ** 0.8)
        if high > 0.7:
            # Its crest breaks: some metres of foam.
            for k in range(11):
                u = k / 10
                x = breaker(r, r.uniform(1.4, 2.6), r.uniform(0.12, 0.4), r.uniform(0.3, 0.7), r.uniform(180, 420), r.uniform(1500, 3200))
                place(out, even(x), at + d * 0.46 + 1.1 * u + r.uniform(-0.1, 0.1), np.clip(run * (0.9 * u - 0.3) + r.normal(0, 0.15), -1, 1), 0.040 * high * np.sin(np.pi * (k + 1) / 12) * spread(r, 0.35))
            for ear in range(2):
                fizz = np.exp(-((times(4.5) - 1.7) / 0.9) ** 2)
                round_add(out[:, ear], even(swarm(r, 4.5, 5000 * fizz, patter(r, 24, 1800, 8000), 0.8, fizz ** 0.5)), at + d * 0.46 + 0.3, 0.014 * high)
        at += pause
    # Wavelets slap into each other, some near, most far.
    at = 0.2
    while at < s:
        g = spread(r, 0.7)
        x = lp(handful(r, r.uniform(5, 14), r.uniform(0.02, 0.07)), 1500 + 900 * min(2, g), 1)
        side = r.uniform(-0.95, 0.95)
        place(out, x, at, side, 0.050 * g)
        if r.uniform() < 0.4:
            place(out, gulp(r, r.uniform(5, 13), 0.08, 6), at + r.uniform(0.03, 0.15), side, 0.03 * g)
        at += r.exponential(0.30) + 0.04
    return ready(round_dull(out, 3800), -28)


# ================================================================ the ground shakes

def shaking(r, seconds, rise, fall, surge, deep):
    """Soil and walls are shaken by a blow that is over already: thousands of small shoves, mostly below 100 Hz."""
    t = times(seconds)
    level = np.minimum(1, t / rise) ** 1.4 * np.exp(-t / fall) * np.exp(wander(r, seconds, surge, 0.38)) * np.clip((seconds - t) / (0.45 * seconds), 0, 1)
    shoves = np.zeros(len(t))
    for at in np.flatnonzero(r.uniform(size=len(t)) < 160 / SR):
        strike(shoves, r, at / SR, r.choice([-1, 1]) * spread(r, 0.6), r.uniform(0.003, 0.02), 0.4)
    x = sum(g * band2(shoves, f * r.uniform(0.92, 1.08), 2.6) for f, g in ((deep, 0.6), (deep * 1.42, 0.8), (deep * 1.97, 0.95), (deep * 2.75, 1.0), (deep * 4.1, 0.85), (deep * 6.3, 0.55)))
    walls = paint(r, seconds, lambda t, f: band(f, 130, 420 * np.exp(-t / (2.5 * fall)) + 120, 1.3), 1024) * level ** 1.4 * np.exp(wander(r, seconds, 13, 0.3))
    return soft(loud(x * level) + 0.28 * loud(walls), 5)


@sound('rumble', variants=4, lufs=-19, end=0.5)
def rumble(r, v):
    """Aftermath of a big explosion: the ground trembles, dirt trickles."""
    s = 4.0 + 0.3 * (v % 2)
    x = shaking(r, s, 0.07, 1.0, 5, 33)
    t = times(s)
    dirt = cascade(r, s, 9 * np.exp(-((t - 0.9) / 0.6) ** 2), pebbles(r, 24, 0.004, 0.022, 2.4), (2, 14), 0.08)
    return x + 0.035 * loud(dirt)


@sound('rumbleHuge', variants=3, lufs=-15.5, end=1.0)
def rumble_huge(r, v):
    """After an ammunition store or an atom bomb: it comes back in waves and takes seconds to go."""
    s = 8.0
    x = shaking(r, s, 0.18, 2.3, 2.6, 27)
    t = times(s)
    dirt = cascade(r, s, 13 * np.exp(-((t - 2.0) / 1.4) ** 2), pebbles(r, 24, 0.004, 0.03, 2.4), (2, 16), 0.09)
    return x + 0.035 * loud(dirt)
