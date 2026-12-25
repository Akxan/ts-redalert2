"""The mixing desk: takes the parts of a piece, gives them a level, a place in the spectrum and a room, and prints the finished record.

A piece of three minutes with thirty parts would fill many gigabytes. So the parts and the buses lie on the disk, and the desk goes through them in
short stretches. The result is the same to the last bit as with everything at once."""
import hashlib
import inspect
import re
import shutil
import subprocess
import sys
import time
from functools import lru_cache
from pathlib import Path

import numpy as np
from scipy.ndimage import maximum_filter1d, uniform_filter1d
from scipy import signal

import kernel
import measure
from core import HERE, HOP, SR, WORK, add, convolve, db, eq, fade, lp, mono_below, painted, rng, size, spread, steps, stretch

STEMS, TRACKS = WORK / 'stems', WORK / 'tracks'
# Samples on both sides of a stretch that count as well when the sampling rate changes.
AROUND = 1600


# ---------------------------------------------------------------- rooms

@lru_cache(None)
def space(name):
    """Two microphones in a box of a room: single reflections first, worked out from its walls, then the dense rest that loses its highs."""
    dims, t60, corner, late, width = {
        'room': ((8.5, 6.2, 3.6), 0.62, 4200, 0.018, 1.1),
        'works': ((26, 17, 9), 1.5, 3000, 0.032, 2.2),
        'hall': ((44, 27, 17), 2.7, 2300, 0.055, 3.0),
        'far': ((90, 60, 30), 4.6, 1300, 0.09, 6.0),
    }[name]
    r = rng('space', name)
    seconds = min(5.5, t60 * 1.35)
    dims = np.array(dims)
    source = dims * (0.31, 0.47, 0.28)
    out = np.zeros((size(seconds), 2), np.float32)
    for side in (0, 1):
        ear = dims * (0.68, 0.5, 0.35) + (0, width / 2 * (1 if side else -1), 0)
        direct = np.linalg.norm(source - ear)
        for i in range(-2, 3):
            for j in range(-2, 3):
                for k in range(-1, 2):
                    order = abs(i) + abs(j) + abs(k)
                    if not order:
                        continue
                    image = np.array([i, j, k]) * dims + np.where(np.array([i, j, k]) % 2, dims - source, source)
                    way = np.linalg.norm(image - ear)
                    at = (way - direct) / 343 + r.uniform(0, 0.0012)
                    pulse = lp(np.concatenate([[1], np.zeros(255)]), 9000 / (1 + 0.7 * order), 1)
                    add(out[:, side], pulse, at, direct / way * 0.82 ** order * r.choice([1, 1, -1]))
        tail = painted(r, seconds, lambda t, f: 10 ** (-3 * t / (t60 * (1 + 0.12 * (f < 260)) / (1 + (f / corner) ** 1.15))) * (1 - np.exp(-np.maximum(0, t - late * 0.4) / late)))
        early = np.sqrt(np.sum(out[:, side] ** 2))
        out[:, side] += tail / np.sqrt(np.sum(tail ** 2)) * early * 1.5
    out = eq(out, ('hp', 90, 1))
    return fade(out / np.sqrt(np.sum(out ** 2) / 2), 0.0, 0.3)


def echo(x, seconds, back=0.45, times=6, low=350, high=3200):
    """Repeats that change sides and get duller. x mono or stereo."""
    x = np.asarray(x, np.float32)
    both = x if x.ndim == 1 else x.mean(1)
    out = np.zeros((len(both), 2), np.float32)
    line = eq(both, ('hp', low, 1), ('lp', high, 1))
    for k in range(1, times + 1):
        late = int(seconds * k * SR)
        if late >= len(both):
            break
        out[late:, k % 2] += line[:-late] * back ** (k - 1)
        out[late:, 1 - k % 2] += line[:-late] * back ** (k - 1) * 0.25
        line = lp(line, high, 1)
    return out


# ---------------------------------------------------------------- levels

def ear_level(x):
    """Loudness of the parts where something sounds."""
    return measure.loudness(x)


def loudest(x):
    """The louder side, sample by sample."""
    return np.concatenate([np.abs(x[s]).max(1) for s in steps(len(x))])


def follow(x, out, gain):
    """A gain curve for both sides. out may be x itself."""
    for s in steps(len(x)):
        out[s] = x[s] * gain[s, None]


def around(x):
    """-> where a stretch belongs, its samples with some of the neighbours, how many of these stand in front"""
    for s in steps(len(x)):
        front = min(s.start, AROUND)
        yield s, x[s.start - front:s.stop + AROUND], front


def press(x, out, limit, ratio=3.0, attack=0.012, release=0.14, knee=6.0):
    """Compressor on both sides together. limit in dB below full scale."""
    follow(x, out, kernel.squeeze(loudest(x), limit, ratio, knee, attack, release))


def bend(x, out, amount):
    """Tape: rounds off peaks. amount in dB of drive."""
    g = float(db(amount))
    for s, part, front in around(x):
        up = signal.resample_poly(part, 2, 1, axis=0)
        out[s] = signal.resample_poly(np.tanh(up * g) / g, 1, 2, axis=0)[front:front + s.stop - s.start]


def limiter(x, out, ceiling_db, release=0.09):
    """Holds the true peak below the ceiling with a look ahead of 3 ms. -> how much it had to hold, in dB"""
    ceiling = float(db(ceiling_db))
    top = np.empty(len(x), np.float32)
    for s, part, front in around(x):
        fine = np.abs(signal.resample_poly(part, 4, 1, axis=0))[front * 4:(front + s.stop - s.start) * 4]
        top[s] = fine.max(1).reshape(-1, 4).max(1)
    look = size(0.003)
    need = np.minimum(1, ceiling / np.maximum(maximum_filter1d(top, 2 * look + 1), 1e-9))
    gain = kernel.recover(need, release)
    gain = uniform_filter1d(uniform_filter1d(gain, look), look // 2)
    follow(x, out, np.minimum(gain, 1))
    return float(20 * np.log10(gain.min()))


# ---------------------------------------------------------------- the desk

class Desk:
    """One piece. Parts are put on buses; `level` is their loudness in LUFS while they play, before the master.
    Nobody plays while the piece is written down: play() does that for one part, and mix() needs all of them."""

    BUSES = ('drums', 'bass', 'guitars', 'band', 'voices', 'air')
    paper = False       # True: the notes are only read, nobody asks what is on the disk
    keep = False        # True: every part stays as it went onto its bus, for doctor.py

    def __init__(self, name, clock, bars, tail=0.0):
        self.name, self.clock, self.bars = name, clock, bars
        self.seconds = float(clock(bars)) + tail
        self.n = int(np.ceil(self.seconds * SR / HOP)) * HOP
        self.frames = self.n // HOP
        self.parts, self.levels, self.jobs, self.written, self.used = {}, {}, [], [], set()
        self.beat = np.zeros(self.n, np.float32)
        self.dip = None

    def zeros(self):
        return np.zeros((self.n, 2), np.float32)

    def part(self, name, make, *deps):
        """-> where the result of make() lies on the disk. The name changes with the code of the instruments and with the notes."""
        if self.paper:
            return None
        code = ''.join((HERE / f).read_text() for f in ('kernel.c', 'core.py', *sorted({m.split('.')[0] + '.py' for m in _modules(make)})))
        key = hashlib.md5((code + inspect.getsource(make) + repr(deps) + repr((self.n, self.clock.bpm, _closure(make)))).encode()).hexdigest()[:12]
        path = STEMS / self.name / f'{name}-{key}.npy'
        self.parts[name] = path, make
        return path

    def play(self, name):
        """Plays one part and leaves it on the disk."""
        path, make = self.parts[name]
        path.parent.mkdir(parents=True, exist_ok=True)
        for old in path.parent.glob(f'{name}-????????????.npy'):
            old.unlink()
        began, half = time.time(), path.with_suffix('.half')
        with half.open('wb') as file:
            np.save(file, np.asarray(make(), np.float32))
        half.rename(path)
        print(f'  {name} made in {time.time() - began:.0f}s', file=sys.stderr, flush=True)

    def put(self, name, x, *settings, **more):
        """Notes down what to do with a part; see _put."""
        self.jobs.append((name, x, settings, more))

    def mix(self):
        """Does it: first what others give way to, then everything else."""
        for name, path, settings, more in sorted(self.jobs, key=lambda job: not job[3].get('key')):
            self._put(name, np.load(path, mmap_mode='r'), *settings, **more)
        self.jobs = []

    def track(self, name):
        """A bus, a send or a place to work. It lies on the disk and is silent at first."""
        path = TRACKS / self.name / f'{name}.npy'
        if name in self.used:
            return np.load(path, mmap_mode='r+')
        self.used.add(name)
        path.parent.mkdir(parents=True, exist_ok=True)
        return np.lib.format.open_memmap(path, 'w+', np.float32, (self.n, 2))

    def add_to(self, name, x, gain=1.0):
        track = self.track(name)
        for s in steps(self.n):
            track[s] += x[s] * gain

    def clear(self):
        """The tracks are only needed until the piece is finished."""
        shutil.rmtree(TRACKS / self.name, ignore_errors=True)

    def _put(self, name, played, bus, level, bands=(), room=None, works=None, hall=None, far=None, width=1.0, ride=None, limit=None, key=False, duck=0.0):
        """level: LUFS while it sounds. room, hall ...: level of the send in dB relative to the part. ride: gain curve with one value per
        millisecond. limit: (dB over the own level, ratio) of a compressor. duck: dB that it gives way to the kick."""
        x = self.track('now')
        for s in steps(self.n):
            part = played[s] if played.ndim > 1 else (played[s] * 0.7071)[:, None]
            x[s.start:s.start + len(part)] = part
            x[s.start + len(part):s.stop] = 0
        if bands:
            eq(x, *bands, out=x)
        if width != 1.0:
            for s in steps(self.n):
                x[s] = spread(x[s], width)
        loud = ear_level(x)
        if loud < -80:
            return
        x *= float(db(-18 - loud))
        if limit:
            press(x, x, -18 + limit[0], limit[1], *(limit[2:] or (0.012, 0.14)))
            x *= float(db(-18 - ear_level(x)))
        if ride is not None:
            follow(x, x, stretch(ride, self.n))
        x *= float(db(level + 18))
        if key:
            self.beat += loudest(x)
            self.dip = None
        if duck and self.beat.any():
            follow(x, x, self.give_way(duck))
        for send, amount in (('room', room), ('works', works), ('hall', hall), ('far', far)):
            if amount is not None:
                self.add_to(send, x, float(db(amount)))
        self.add_to(bus, x)
        if self.keep:
            self.add_to(f'part {name}', x)
            self.levels[name] = level, self.track(f'part {name}')

    def give_way(self, depth):
        """Gain curve that makes place for the kick: down at once, back within a sixteenth."""
        if self.dip is None:
            hit = kernel.recover(1 / (1 + 4 * self.beat / (np.max(self.beat) + 1e-9)), 0.07)
            self.dip = uniform_filter1d((1 - hit) / (1 - hit.min() + 1e-9), 96)
        return db(-depth * self.dip).astype(np.float32)

    def curve(self, points, smooth=True):
        """Gain curve from (bar, dB) points."""
        from core import curve
        return db(curve(self.frames, [(float(self.clock(b)), v) for b, v in points], smooth=smooth)).astype(np.float32)

    def force(self, points):
        """Loudness of players, 0 to 1, from (bar, value) points."""
        at = [float(self.clock(b)) for b, _ in points]
        value = [v for _, v in points]
        return lambda t: np.interp(t, at, value)

    def master(self, lufs=-14.6, glue=2.0, tilt=(), room=-2.0, works=-3.0, hall=-3.0, far=-4.0, ceiling=-2.0, drive=1.0, ride=None):
        """Buses together, rooms added, glued, loud enough, peaks held. ride: (bar, dB) points for the whole."""
        self.mix()
        total, other = self.track('total'), self.track('now')
        for bus in [b for b in self.BUSES if b in self.used]:
            x = self.track(bus)
            if bus == 'drums':
                # The kit once more, squeezed hard and mixed in quietly: thicker without losing the blow.
                press(x, other, -30, 8, 0.004, 0.09)
                other *= float(db(ear_level(x) - ear_level(other) - 8))
                x += other
            total += x
        for name, back in (('room', room), ('works', works), ('hall', hall), ('far', far)):
            for side in (0, 1) if name in self.used else ():
                send = self.track(name)
                wet = convolve(send[:, side] * 0.8 + send[:, 1 - side] * 0.2, space(name)[:, side])
                total[:, side] += eq(wet, ('hp', 130, 2), ('high', 7000, -2)) * float(db(back))
        eq(total, ('hp', 27, 2), *tilt, out=total)
        mono_below(total, 120)
        if ride:
            follow(total, total, stretch(self.curve(ride), self.n))
        total *= float(db(-15 - measure.loudness(total)))
        press(total, total, -15.5 + 5, glue, 0.03, 0.25, 6)
        total *= float(db(-15 - measure.loudness(total)))
        bend(total, other, drive)
        total, out = other, total
        for _ in range(4):
            self.held = limiter(total, out, ceiling)
            miss = lufs - measure.loudness(out)
            if abs(miss) < 0.05:
                break
            total *= float(db(miss))
        return out


def _modules(make, seen=None):
    """The own instrument files whose code a maker runs, found by the names it uses."""
    seen = set() if seen is None else seen
    names, codes = set(), [make.__code__]
    while codes:
        code = codes.pop()
        codes += [c for c in code.co_consts if hasattr(c, 'co_names')]
        for name in code.co_names:
            value = make.__globals__.get(name)
            file = getattr(value, '__file__', None) or getattr(sys.modules.get(getattr(value, '__module__', '') or ''), '__file__', None)
            if not file or Path(file).parent != HERE or Path(file).stem in ('desk', 'measure', 'kernel', 'core', 'score', 'notation'):
                continue
            names.add(Path(file).stem)
            if hasattr(value, '__code__') and value not in seen:
                seen.add(value)
                names |= _modules(value, seen)
    return names


def _closure(make):
    """What a maker knows besides its settings, as text. Functions in it are named without their place in the memory, which is another one in every process."""
    return [re.sub(r' at 0x\w+', '', repr(c.cell_contents)) if isinstance(c.cell_contents, (str, int, float, tuple, list, dict)) else '' for c in (make.__closure__ or ())]


# ---------------------------------------------------------------- loops and files

def loop_ready(x, begin, end, blend=1.5):
    """The seconds before `end` and after it become the same as around `begin`: whoever jumps from one to the other hears nothing,
    even if a decoder is some milliseconds late. The piece must have been played on beyond `end` in the same way as after `begin`."""
    a, b, w, margin = size(begin), size(end), size(blend), size(0.6)
    last = min(len(x) - b, margin)
    out = x[:b + last].copy()
    first = b - margin - w
    source = x[a - margin - w:a + last]
    ramp = (0.5 - 0.5 * np.cos(np.linspace(0, np.pi, w)))[:, None].astype(np.float32)
    out[first:first + w] = out[first:first + w] * (1 - ramp) + source[:w] * ramp
    out[first + w:] = source[w:w + len(out) - first - w]
    return out


def encode(x, path, bitrate=160):
    """44.1 kHz stereo MP3 without tags."""
    path.parent.mkdir(parents=True, exist_ok=True)
    command = ['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', '44100', '-ac', '2', '-i', '-', '-map_metadata', '-1', '-id3v2_version', '0', '-write_id3v1', '0',
               '-c:a', 'libmp3lame', '-b:a', f'{bitrate}k', '-compression_level', '0', str(path)]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
        for s, part, front in around(x):
            # 160 samples become 147, and every stretch begins at a multiple of that.
            y = signal.resample_poly(np.asarray(part, np.float64), 147, 160, axis=0, window=('kaiser', 9.0))
            first, count = front * 147 // 160, -((s.start - s.stop) * 147 // 160)
            encoder.stdin.write(y[first:first + count].astype(np.float32).tobytes())
    if encoder.returncode:
        raise subprocess.CalledProcessError(encoder.returncode, command)
