"""Single instruments on the bench: python3 bench.py [drums guitar people machines]
Prints level, spectrum and decay of each and draws them into the work folder, to be compared with what is known of the real ones."""
import sys

import numpy as np

import drums
import guitar
import measure
import players
import synth
from core import HOP, SR, WORK, Clock, fit, frames, line, rms, rng, size

OCTAVES = ((40, 140), (200, 600), (1000, 3000), (5000, 10000))


def show(name, x, decays=()):
    """One line of figures. -> (name, signal at full level) for the picture"""
    y = x if x.ndim == 1 else x.mean(1)
    peak = np.abs(y).max()
    quiet = np.zeros(8192, np.float32)
    print(f'{name:13} {len(y) / SR:5.2f}s crest {20 * np.log10(peak / rms(y)):3.0f}  decay {" ".join(f"{measure.decay(y, a, b):.2f}" for a, b in decays)}  {measure.shape(np.concatenate([quiet, y, quiet]))}')
    return name, y / peak


def try_drums():
    makers = [(f.__name__, f, {}) for f in (drums.kick, drums.deep_kick, drums.snare, drums.cold_snare, drums.tom, drums.hat, drums.crash, drums.china, drums.ride, drums.big_drums, drums.field_snares, drums.kettle,
                                            drums.anvil, drums.pipe_hit, drums.sheet, drums.chain, drums.clank, drums.brush, drums.clap, drums.stomp, drums.shaker, drums.clock_tick, drums.ratchet, drums.tower_bell,
                                            drums.tube_bell, drums.glock)]
    makers.insert(6, ('open hat', drums.hat, dict(open_time=0.35)))
    return [show(name, make(rng(name, 7), 0.9, **settings), OCTAVES) for name, make, settings in makers]


def partials(x, f0, start=0.4, length=1.0, count=14):
    """How many cents each partial lies above its place in a perfect string, and its level."""
    a = x[size(start):size(start) + size(length)]
    spectrum, f = np.abs(np.fft.rfft(a * np.hanning(len(a)), 1 << 18)), np.fft.rfftfreq(1 << 18, 1 / SR)
    found = []
    for k in range(1, count + 1):
        near = (f > f0 * k * 0.97 - 6) & (f < f0 * k * (1.012 + 0.0045 * k) + 4)
        i = np.argmax(spectrum * near)
        found.append((1200 * np.log2(f[i] / f0 / k), 20 * np.log10(spectrum[i] + 1e-9)))
    return found


def try_guitar():
    n, strings = frames(5.6) * HOP, guitar.drop_tuned(36)
    low = guitar.pluck([(0.2, 3.5, [36], 'open', 1.0)], strings, n, 'open', loose=0)
    print('partials, cents above the perfect string and dB:', ' '.join(f'{cents:.0f}/{level:.0f}' for cents, level in partials(low, 65.41)))
    ring = ((50, 90), (500, 750), (1700, 2300), (3500, 4500))
    muted = guitar.pluck([(0.2, 0.6, [36], 'mute', 1.0)], strings, n, 'mute', loose=0)
    step, strokes = 0.15, []
    for k, (cell, length, up) in enumerate((('mute', 1, 0), ('mute', 2, 0), ('mute', 1, 0), ('mute', 2, 0), ('mute', 1, 0), ('mute', 1, 0), ('open', 4, 3), ('open', 2, 1), ('open', 2, 0)) * 2):
        at = strokes[-1][0] + before if k else 0.3
        strokes.append((at, step * length * 0.95, [36 + up] if cell == 'mute' else [36 + up, 43 + up, 48 + up], cell, 1.0))
        before = step * length
    items = [show('open string', low[size(0.2):size(3.6)], ring), show('muted string', muted[size(0.2):size(0.8)], ring)]
    items += [show(tone, guitar.track(strokes, strings, n, tone, tone)) for tone in ('steel', 'brick')]
    slide = [(0.2, 0.5, [57], 'slide', 1.0), (0.7, 0.4, [60], 'glide', 1.0), (1.1, 0.9, [62], 'glide', 1.0), (2.0, 0.4, [60], 'bend', 1.0), (2.4, 1.6, [57], 'tremor', 1.0)]
    return items + [show('lead', guitar.track(slide, guitar.drop_tuned(33), n, 'lead', 'song'))]


def try_people():
    clock, n = Clock(100), frames(10.5) * HOP

    def force(t):
        return 0.45 + 0.5 * np.clip((t - 2) / 6, 0, 1)
    tune = "D{0}:4' D{0}:4' F{0}:4' D{0}:4' | G{0}:16 | A{0}:8! Bb{0}:8! | A{0}:16"
    plans = [(players.strings, 'violins', 4), (players.strings, 'celli', 2), (players.brass, 'trumpets', 4), (players.brass, 'horns', 3), (players.brass, 'trombones', 3), (players.brass, 'tuba', 2),
             (players.sing, 'sopranos', 4), (players.sing, 'tenors', 3), (players.sing, 'basses', 3)]
    items = []
    for play, group, octave in plans:
        out = np.zeros((n, 2), np.float32)
        play(out, group, players.seconds(line(tune.format(octave), 0), clock), force, 'bench', *(['aoua'] if play is players.sing else []))
        items.append(show(group, out))
    out = np.zeros((n, 2), np.float32)
    players.shout(out, [0.5, 1.7, 2.9, 4.1], 'bench')
    return items + [show('shout', out)]


def try_machines():
    n, clock = frames(6) * HOP, Clock(112)
    air = np.zeros((n, 2), np.float32)
    players.theremin(air, players.seconds(line('F4:8 Ab4:4 G4:4 | C5:12 B4:4', 0), clock), 0.7, 'bench')
    glass = [(0.1 + i * 0.25, 0.2, 77 + (0, 3, 7, 10)[i % 4], 0.8) for i in range(12)]
    hammered = [(0.1 + i * 0.12, 0.12, [62 + (0, 3, 7, 8, 7, 3, 2, 3)[i % 8]], 'open', 0.9) for i in range(24)]
    return [show('theremin', air), show('glass', synth.struck_glass(glass, n, 1)), show('dulcimer', synth.dulcimer(hammered, n, 1)), show('thunder', fit(synth.thunder(1, 5, 3), n)),
            show('siren', synth.siren(5.9, 7, 140, 392, 4, 5)), show('riser', synth.riser(5, 2, 250, 9000, tone='C3')), show('impact', synth.impact(1))]


if __name__ == '__main__':
    wanted = sys.argv[1:] or ['drums', 'guitar', 'people', 'machines']
    for name in wanted:
        measure.picture(globals()[f'try_{name}'](), WORK / f'{name}.png', columns=4 if name == 'drums' else 3)
