"""Loads kernel.c (compiled when it changed) and gives its loops a numpy face. Signals are float32 at 48 kHz."""
import ctypes
import subprocess

import numpy as np

from core import HERE, WORK

SOURCE, LIBRARY = HERE / 'kernel.c', WORK / 'kernel.dylib'
if not LIBRARY.exists() or LIBRARY.stat().st_mtime < SOURCE.stat().st_mtime:
    WORK.mkdir(parents=True, exist_ok=True)
    subprocess.run(['clang', '-O3', '-ffast-math', '-mcpu=apple-m1', '-shared', '-fPIC', '-Wall', '-o', str(LIBRARY), str(SOURCE), '-lm'], check=True)
_lib = ctypes.CDLL(str(LIBRARY))

SR = 48000
HOP = 48  # one value of a control curve per millisecond


def _f(x):
    return np.ascontiguousarray(x, np.float32)


def _p(x):
    return None if x is None else x.ctypes.data_as(ctypes.POINTER(ctypes.c_float))


def _d(x):
    return x.ctypes.data_as(ctypes.POINTER(ctypes.c_double))


_L, _I, _F, _U = ctypes.c_long, ctypes.c_int, ctypes.c_float, ctypes.c_uint32


def _seed(seed):
    return _U((int(seed) * 2654435761 + 1234567) % 4294967291 + 1)


def modes(n, freq, t60, amp, phase=0.0, rise=0.0, bend=None):
    freq = np.atleast_1d(np.asarray(freq, np.float32))
    ok = (freq > 8) & (freq < SR * 0.47)
    parts = [np.broadcast_to(np.asarray(p, np.float32), freq.shape)[ok].copy() for p in (freq, t60, amp, phase, rise)]
    out = np.zeros(n, np.float32)
    if len(parts[0]):
        if bend is not None:
            bend = _f(np.concatenate([bend, np.full(n // 16 + 2, bend[-1])]))
        _lib.modes(_p(out), _L(n), _I(len(parts[0])), *map(_p, parts), _p(bend))
    return out


def wires(head, count, pull, stretched, bounce, seed):
    head = _f(head)
    out = np.zeros(len(head), np.float32)
    _lib.wires(_p(head), _p(out), _L(len(head)), _I(count), _F(pull), _F(stretched), _F(bounce), _seed(seed))
    return out


STRING_FIELDS = ('at', 'kind', 'freq', 'start', 'slide', 'vel', 'pick', 'width', 'loss', 'pole', 'disp', 'taken', 'scratch', 'contact',
                 'sharp', 'sharp_tau', 'vib', 'vib_rate', 'vib_wait')


def string(n, events, coils, split, seed):
    """events: dicts with STRING_FIELDS, in order of time."""
    table = np.array([[float(e.get(k, 0)) for k in STRING_FIELDS] for e in events], np.float64).reshape(-1, len(STRING_FIELDS))
    out = np.zeros(n, np.float32)
    if len(table):
        _lib.string_render(_d(table), _I(len(table)), _p(out), _L(n), _I(int(coils[0])), _I(int(coils[1])), _F(split), _seed(seed))
    return out


def amplifier(x, parameters):
    x = _f(x)
    out = np.zeros(len(x), np.float32)
    table = np.asarray(parameters, np.float64)
    _lib.amplifier(_p(x), _p(out), _L(len(x)), _d(table))
    return out


def singer(f0, amp, breath, tilt, shape, upper, open_part, rough, seed):
    out = np.zeros(len(f0) * HOP, np.float32)
    curves = [_f(c) for c in (f0, amp, breath, tilt, shape, upper)]
    _lib.singer(_p(out), _L(len(f0)), _I(HOP), *map(_p, curves), _F(open_part), _F(rough), _seed(seed))
    return out


def bowed(f0, amp, bright, noise, body, floor, rough, seed):
    out = np.zeros(len(f0) * HOP, np.float32)
    curves = [_f(c) for c in (f0, amp, bright, noise)]
    table = _f(list(np.ravel(body)) + [floor])
    _lib.bowed(_p(out), _L(len(f0)), _I(HOP), *map(_p, curves), _p(table), _I(len(body)), _F(rough), _seed(seed))
    return out


def horn(f0, amp, slope, noise, tube, floor, rough, seed):
    out = np.zeros(len(f0) * HOP, np.float32)
    curves = [_f(c) for c in (f0, amp, slope, noise)]
    table = _f(list(np.ravel(tube)) + [floor])
    _lib.horn(_p(out), _L(len(f0)), _I(HOP), *map(_p, curves), _p(table), _I(len(tube)), _F(rough), _seed(seed))
    return out


def oscillator(f0, amp, pulse=0.0, drift=1.0, seed=1):
    out = np.zeros(len(f0) * HOP, np.float32)
    f0, amp = _f(f0), _f(amp)
    _lib.oscillator(_p(out), _L(len(f0)), _I(HOP), _p(f0), _p(amp), _F(pulse), _F(drift), _seed(seed))
    return out


def _frames(x, *curves):
    frames = len(x) // HOP
    return frames, [_f(np.broadcast_to(np.asarray(c, np.float32), (frames,)) if np.ndim(c) == 0 else np.asarray(c)[:frames]) for c in curves]


def ladder(x, cut, res, drive=1.0):
    x = _f(x).copy()
    frames, (cut, res) = _frames(x, cut, res)
    _lib.ladder(_p(x), _L(frames), _I(HOP), _p(cut), _p(res), _F(drive))
    return x


def sweep(x, cut, q=0.7, kind='low'):
    x = _f(x).copy()
    frames, (cut, q) = _frames(x, cut, q)
    _lib.sweep(_p(x), _L(frames), _I(HOP), _p(cut), _p(q), _I(('low', 'band', 'high').index(kind)))
    return x


def squeeze(key, limit_db, ratio=4.0, knee=6.0, attack=0.01, release=0.12):
    """Gain curve of a compressor."""
    key = _f(key)
    gain = np.empty(len(key), np.float32)
    _lib.squeeze(_p(key), _p(gain), _L(len(key)), _F(limit_db), _F(ratio), _F(knee), _F(attack), _F(release))
    return gain


def recover(gain, release):
    gain = _f(gain).copy()
    _lib.recover(_p(gain), _L(len(gain)), _F(release))
    return gain


def vari(x, n, rate):
    x, rate = _f(x), _f(np.concatenate([np.atleast_1d(rate), np.full(n // HOP + 2, np.atleast_1d(rate)[-1])]))
    out = np.zeros(n, np.float32)
    _lib.vari(_p(x), _L(len(x)), _p(out), _L(n), _p(rate), _I(HOP))
    return out
