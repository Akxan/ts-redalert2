"""Electric guitar and bass: stiff strings with two coils, a pedal, valves, a loudspeaker box and two microphones.

A part is a list of strokes (seconds, seconds of length, [midi, ...], style, strength); styles:
open (rings), saw (rings, picked up and down), mute (palm on the bridge), dead (hand on the strings), slide (glides in from below), bend (pulled up to
the pitch), glide (no pick: from the tone before to this one), tremor (vibrato).
"""
from functools import lru_cache

import numpy as np
from scipy.signal import lfilter

import kernel
from core import HOP, SR, convolve, eq, hz, lp, noise, response, rms, rng, stretch

FRET = 2 ** (1 / 12)


def _loss(freq, low, high, at=4000.0):
    """Gain and pole of the filter in the loop, so that the lowest tone dies within `low` seconds and those near `at` within `high`."""
    g0, g1 = 10 ** (-3 / (freq * low)), 10 ** (-3 / (freq * high))
    r2, c = (g1 / g0) ** 2, np.cos(2 * np.pi * at / SR)
    if r2 > 0.9999:
        return g0, 0.0
    m, q = 1 - r2 * c, 1 - r2
    return g0, min(0.97, (m - np.sqrt(m * m - q * q)) / q)


def _taken(freq, pole, disp, sections=6):
    """Samples that the filters in the loop take at the pitch itself."""
    w = 2 * np.pi * freq / SR
    z = np.exp(-1j * w)
    h = (1 - pole) / (1 - pole * z)
    a = (disp + z) / (1 + disp * z)
    return (-np.angle(h) - sections * np.angle(a)) / w


@lru_cache(None)
def _dispersion(freq, stiff, sections=6):
    """Coefficient of the all-passes that push the overtones up as in a string with this stiffness."""
    f1 = float(freq)
    n = np.arange(2, max(4, int(3500 / f1)))
    f = n * f1 * np.sqrt((1 + stiff * n * n) / (1 + stiff))
    want = SR * (1 / f1 - n / f)
    w1, w = 2 * np.pi * f1 / SR, 2 * np.pi * f / SR

    def drop(c):
        def late(w):
            return 1 - 2 * np.arctan2(c * np.sin(w), 1 + c * np.cos(w)) / w
        return sections * (late(w1) - late(w))
    tries = -np.linspace(0, 0.93, 94)
    cost = [np.sum(((drop(c) - want) * n) ** 2) for c in tries]
    return float(tries[int(np.argmin(cost))])


class Instrument:
    """Open strings and where hands and coils are. Places in metres from the bridge."""

    def __init__(self, strings, scale=0.648, coils=(0.040, 0.058), pick=0.085, stiff=2.2e-4, frets=11, ring=(9.0, 0.75), damped=(0.42, 0.055), split=0.00035):
        self.strings, self.scale, self.coils, self.pick, self.frets = strings, scale, coils, pick, frets
        self.stiff, self.ring, self.damped, self.split = stiff, ring, damped, split

    def way(self, string, metres):
        return SR / hz(self.strings[string]) * metres / self.scale

    def seat(self, pitches):
        """Which string plays which pitch: the thickest one that reaches it."""
        used, out = set(), []
        for p in pitches:
            for s, open_note in enumerate(self.strings):
                if s not in used and open_note <= p <= open_note + self.frets:
                    break
            else:
                s = max(i for i in range(len(self.strings)) if i not in used)
            used.add(s)
            out.append((s, p))
        return out


def drop_tuned(root):
    """Six strings for a low root (midi), the thickest one a tone lower than usual: power chords under one finger."""
    return Instrument([root, root + 7, root + 12, root + 17, root + 21, root + 26])


def bass_guitar(root):
    return Instrument([root, root + 7, root + 12, root + 17], scale=0.89, coils=(0.075, 0.105), pick=0.12, stiff=3.0e-4, frets=14,
                      ring=(11.0, 0.45), damped=(0.55, 0.06), split=0.0003)


def pluck(strokes, instrument, n, key, tune=0.0, loose=0.004, dull=1.0, pull=1.0, tip=1.0):
    """The signal at the socket of the guitar. tune: cents. loose: spread of the timing in seconds. pull: how much a hard stroke bends the pitch.
    tip: how round the thing is that sets the string free: 1 a thick pick, less a thin one or a small hammer."""
    r = rng('pluck', key)
    events = [[] for _ in instrument.strings]
    drift, last = 0.0, -1.0
    factor = 2 ** (tune / 1200)
    for i, (at, length, pitches, style, strength) in enumerate(strokes):
        drift = 0.8 * drift + 0.6 * loose * r.standard_normal()
        at = max(last + 0.005, at + drift + 0.4 * loose * r.standard_normal())
        last = at
        down = style not in ('mute', 'saw') or i % 2 == 0
        seats = instrument.seat(pitches)
        if style == 'glide' and i:
            seats = [(instrument.seat(strokes[i - 1][2])[0][0], pitches[0])]
        busy = {s for s, _ in seats}
        for s in range(len(instrument.strings)):
            # The hand silences what is not played.
            if s not in busy and events[s] and events[s][-1]['kind'] != 1:
                f = events[s][-1]['freq']
                loss, pole = _loss(f, 0.06, 0.012)
                events[s].append(dict(at=(at - 0.004) * SR, kind=1, freq=f, loss=loss, pole=pole, taken=_taken(f, pole, events[s][-1]['disp'])))
        spacing = r.uniform(0.0022, 0.0045) if style in ('open', 'slide', 'tremor') else r.uniform(0.0008, 0.0018)
        for k, (s, pitch) in enumerate(seats if down else seats[::-1]):
            freq = hz(pitch) * factor * 2 ** (r.normal(0, 1.6) / 1200)
            fret = max(0, pitch - instrument.strings[s])
            stiff = instrument.stiff * FRET ** (2 * fret) * 0.72 ** s
            disp = _dispersion(round(float(hz(pitch)), 2), round(stiff, 6))
            low, high = instrument.ring
            low, high = low * 0.93 ** fret * 0.9 ** s, high * dull
            vel = strength * (1.0 if down else 0.92) * r.normal(1, 0.045) * 0.93 ** k
            sharp, width = 0.0065 * pull * vel ** 2 * (instrument.strings[0] / 40) ** -2, 26 * tip / (0.6 + 0.5 * vel)
            scratch, contact = 0.10, r.uniform(90, 190)
            if style == 'mute':
                low, high = instrument.damped[0] * r.uniform(0.85, 1.15), instrument.damped[1] * r.uniform(0.8, 1.2) * dull
                freq *= 2 ** (4 / 1200)
                scratch = 0.16
            elif style == 'dead':
                low, high, scratch, vel = 0.045, 0.02, 0.3, vel * 0.6
            loss, pole = _loss(freq, low, high)
            event = dict(at=(at + k * spacing) * SR - contact, kind=2 if style == 'glide' else 0, freq=freq, vel=vel, width=width, loss=loss, pole=pole, disp=disp,
                         pick=instrument.way(s, instrument.pick * (0.8 if style == 'mute' else 1.0) * r.uniform(0.88, 1.12)),
                         taken=_taken(freq, pole, disp), scratch=scratch * vel * r.uniform(0.6, 1.4), contact=contact, sharp=sharp, sharp_tau=0.055 * SR)
            if style == 'slide':
                event.update(start=freq * FRET ** -r.choice([2, 3, 5]), slide=r.uniform(0.09, 0.14) * SR)
            elif style == 'bend':
                event.update(start=freq * FRET ** -2, slide=min(length * 0.6, r.uniform(0.14, 0.22)) * SR)
            elif style == 'glide' and i:
                event.update(start=hz(strokes[i - 1][2][0]) * factor, slide=min(length * 0.7, r.uniform(0.10, 0.17)) * SR, contact=0)
            if style == 'tremor' or (style in ('open', 'glide', 'slide', 'bend') and length > 0.55 and len(seats) < 3):
                event.update(vib=0.0085 * r.uniform(0.8, 1.2), vib_rate=2 * np.pi * r.uniform(5.0, 5.9) / SR, vib_wait=0.22 * SR)
            events[s].append(event)
            after = strokes[i + 1][0] if i + 1 < len(strokes) else 1e9
            if at + length < after - 0.02:
                stop_loss, stop_pole = _loss(freq, 0.055, 0.012)
                events[s].append(dict(at=(at + length + r.normal(0, 0.004)) * SR, kind=1, freq=freq, loss=stop_loss, pole=stop_pole,
                                      taken=_taken(freq, stop_pole, disp), disp=disp))
    out = np.zeros(n, np.float32)
    for s, own in enumerate(events):
        own.sort(key=lambda e: e['at'])
        coils = [max(1, round(instrument.way(s, c))) for c in instrument.coils]
        out += kernel.string(n, own, coils, instrument.split * r.uniform(0.6, 1.5), r.integers(1 << 30)) * 0.9 ** s
    return out


def slack(x, top=3300.0, q=1.5):
    """Coil and cable: a soft peak and nothing much above it."""
    return lp(kernel.sweep(x, top, q), 9000, 1)


# ---------------------------------------------------------------- amplifier and loudspeaker

ORDER = ('tight', 'pedal_gain', 'pedal_clean', 'pedal_level', 'pedal_tone', 'low_hz', 'low_db', 'mid_hz', 'mid_db', 'mid_q', 'high_hz', 'high_db',
         'drive', 'sag', 'thump_hz', 'thump_db', 'bite_hz', 'bite_db')

TONES = {
    # Two different amplifiers for left and right.
    'steel': dict(tight=125, pedal_gain=5.0, pedal_clean=0.30, pedal_level=0.9, pedal_tone=5200, low_hz=130, low_db=2.5, mid_hz=520, mid_db=-4.5, mid_q=0.7,
                  high_hz=3200, high_db=3.0, drive=1.15, sag=0.10, thump_hz=104, thump_db=5.0, bite_hz=3400, bite_db=2.5,
                  stages=[(4.2, 45, 12000, 0.10), (3.4, 90, 8500, -0.16), (2.7, 60, 7500, 0.12), (1.5, 25, 11000, -0.05)]),
    'brick': dict(tight=110, pedal_gain=4.0, pedal_clean=0.38, pedal_level=0.95, pedal_tone=4600, low_hz=120, low_db=3.0, mid_hz=640, mid_db=-3.0, mid_q=0.8,
                  high_hz=2800, high_db=2.5, drive=1.3, sag=0.13, thump_hz=96, thump_db=4.5, bite_hz=3000, bite_db=2.0,
                  stages=[(4.6, 40, 10500, -0.12), (3.0, 110, 9000, 0.15), (2.9, 55, 7000, -0.10), (1.4, 25, 11000, 0.06)]),
    'song': dict(tight=140, pedal_gain=3.0, pedal_clean=0.35, pedal_level=1.0, pedal_tone=4800, low_hz=140, low_db=0.0, mid_hz=850, mid_db=2.5, mid_q=0.8,
                 high_hz=3000, high_db=1.0, drive=1.2, sag=0.18, thump_hz=120, thump_db=2.0, bite_hz=3000, bite_db=1.0,
                 stages=[(4.0, 60, 9000, 0.10), (3.2, 90, 7500, -0.14), (2.2, 60, 7000, 0.10), (1.3, 25, 10000, -0.05)]),
    'edge': dict(tight=80, pedal_gain=1.5, pedal_clean=0.8, pedal_level=0.55, pedal_tone=6000, low_hz=140, low_db=1.0, mid_hz=500, mid_db=-1.5, mid_q=0.7,
                 high_hz=3200, high_db=2.0, drive=1.0, sag=0.15, thump_hz=110, thump_db=2.5, bite_hz=3200, bite_db=1.5,
                 stages=[(2.2, 40, 13000, 0.12), (1.5, 60, 11000, -0.12)]),
}


def amplify(x, tone, gain=1.0):
    p = TONES[tone]
    table = [p[k] for k in ORDER] + [len(p['stages'])] + [v for stage in p['stages'] for v in stage]
    return kernel.amplifier(np.asarray(x, np.float32) * gain, table)


@lru_cache(None)
def box(key, dark=0.0):
    """Impulse response of four twelve-inch loudspeakers in a closed box, heard by a microphone near the cone and one that is softer."""
    r = rng('box', key)
    near = [(20, -48), (45, -24), (62, -10), (80, -1), (98, 5), (118, 7), (150, 4.5), (210, 0), (300, -2.5), (410, -5), (520, -4.5), (700, -2.5), (950, -1), (1250, 0.5),
            (1700, 2.5), (2200, 5), (2700, 6), (3200, 4), (3700, 2.5), (4200, 4), (4700, 3), (5200, 1), (5900, -3.5), (6800, -8), (8000, -14.5), (10000, -24), (14000, -42), (24000, -70)]
    soft = [(20, -44), (45, -20), (62, -7), (80, 1), (100, 6.5), (125, 7), (160, 4), (250, 0.5), (400, -2.5), (600, -1.5), (900, 0), (1300, 0.5), (1800, 1.5), (2300, 2.5),
            (3000, 1), (3800, -0.5), (4600, -2.5), (5400, -5.5), (6500, -11), (8000, -19), (10000, -30), (14000, -46), (24000, -74)]

    def one(points, depth):
        h = response([(f * r.uniform(0.96, 1.04), level - dark * max(0, np.log2(f / 1800))) for f, level in points])
        # The cone does not move as one piece: narrow peaks and holes, each cone its own.
        for f in np.geomspace(700, 5200, 15):
            h = eq(h, ('peak', f * r.uniform(0.94, 1.06), r.normal(0, depth), r.uniform(3, 8)))
        return h
    h = one(near, 2.0) + 0.65 * one(soft, 1.4)
    # The box itself and the floor in front of it.
    n = 3400
    t = np.arange(n) / SR
    h = np.concatenate([h, np.zeros(max(0, n - len(h)), h.dtype)])[:n]
    body = sum(g * np.exp(-t / d) * np.sin(2 * np.pi * f * r.uniform(0.95, 1.05) * t) for f, d, g in ((112, 0.012, 0.006), (185, 0.009, 0.004), (270, 0.008, 0.003), (390, 0.006, 0.002)))
    floor = np.zeros(n)
    late = int(0.0021 * SR * r.uniform(0.9, 1.1))
    floor[late:] = lp(h, 2500, 1)[:-late] * 0.16
    out = (h + body * np.max(np.abs(h)) * 8 + floor) * np.minimum(1, (n - np.arange(n)) / 600)
    return (out / np.sqrt(np.sum(np.abs(np.fft.rfft(out, 8192))[40:600] ** 2) / 560)).astype(np.float32)


def gate(strokes, n):
    """Closes the line between the strokes, as every player with this much gain does."""
    count = n // HOP
    wanted = np.zeros(count + 1, np.float32)
    for at, length, *_ in strokes:
        wanted[max(0, int((at - 0.02) * SR / HOP)):int((at + length + 0.05) * SR / HOP)] = 1
    level = lfilter([0.06], [1, -0.94], np.maximum(wanted, np.concatenate([wanted[4:], wanted[-4:]])))
    return stretch(np.clip(level * 1.05, 0, 1), n)


def track(strokes, instrument, n, key, tone='steel', tune=0.0, loose=0.004, gain=1.0, dark=0.0, dull=1.0, pull=1.0, tip=1.0):
    """One take through one amplifier."""
    x = slack(pluck(strokes, instrument, n, key, tune, loose, dull, pull, tip))
    x = x + 4e-5 * noise(rng('hum', key), n / SR)
    x = convolve(amplify(x, tone, gain) * gate(strokes, n), box(tone + str(key)[:1], dark))
    return eq(x, ('hp', 72, 3), ('lp', 11000, 2))


def riff(strokes, instrument, n, key, tones=('steel', 'brick'), takes=2, loose=0.004, gain=1.0, dark=0.0):
    """The same part played again for each side: that is what makes it wide."""
    out = np.zeros((n, 2), np.float32)
    for k in range(takes):
        side = k % 2
        x = track(strokes, instrument, n, f'{key}{k}', tones[side], tune=(-2.2, 2.6, 1.0, -1.4)[k], loose=loose, gain=gain * (1.0, 0.9, 0.7, 0.75)[k], dark=dark)
        x = x / (rms(x) * 8 + 1e-9)
        out[:, side] += x * (1.0 if k < 2 else 0.6)
        out[:, 1 - side] += x * (0.04 if k < 2 else 0.12)
    return out
