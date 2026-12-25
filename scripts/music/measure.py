"""Ears made of numbers: loudness after BS.1770, true peak, level per third octave, width, and pictures."""
import subprocess
import sys
import tempfile

import numpy as np
from scipy import signal

from core import SR, WORK, steps

SHELF = ([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585])
FLOOR = ([1.0, -2.0, 1.0], [1, -1.99004745483398, 0.99007225036621])
THIRDS = np.array([25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000,
                   6300, 8000, 10000, 12500, 16000])
# Average of finished rock and metal records as far as it is known from the literature, level per third octave.
RECORD = np.array([-14, -8, -4, -1, 0, 0, -0.5, -1.5, -3, -4, -5, -6, -7, -7.5, -8, -8.5, -9, -9.3, -9.7, -10.2, -10.8, -11.6, -12.6, -13.8, -15.2, -16.8,
                   -18.8, -21.2, -25.5])


def running_power(x, places):
    """What the ear gets from all sides, summed up from the beginning to each of these samples."""
    out, total = np.zeros(len(places)), [0.0]
    head, room = np.zeros((2, x.shape[1])), np.zeros((2, x.shape[1]))
    for s in steps(len(x)):
        y, head = signal.lfilter(*SHELF, np.asarray(x[s], np.float64), axis=0, zi=head)
        y, room = signal.lfilter(*FLOOR, y, axis=0, zi=room)
        total = np.cumsum(np.concatenate([total[-1:], np.sum(y ** 2, 1)]))
        here = (places >= s.start) & (places <= s.stop)
        out[here] = total[places[here] - s.start]
    return out


def block_loudness(x, seconds=0.4, step=0.1):
    w, h = int(seconds * SR), int(step * SR)
    at = np.arange(0, max(1, len(x) - w), h)
    power = running_power(x if x.ndim > 1 else x[:, None], np.concatenate([at, np.minimum(at + w, len(x))]))
    return -0.691 + 10 * np.log10((power[len(at):] - power[:len(at)]) / w + 1e-12)


def loudness(x):
    """Integrated, LUFS. Mono counts as the same signal on both sides."""
    if x.ndim == 1:
        x = np.stack([x, x], 1)
    blocks = block_loudness(x)
    loud = blocks[blocks > -70]
    if not len(loud):
        return -99.0
    gate = 10 * np.log10(np.mean(10 ** (loud / 10))) - 10
    return float(10 * np.log10(np.mean(10 ** (loud[loud > gate] / 10))))


def true_peak(x):
    top = 0.0
    for start in range(0, len(x), SR * 20):
        part = x[max(0, start - 64):start + SR * 20 + 64]
        top = max(top, np.max(np.abs(signal.resample_poly(np.asarray(part, np.float32), 4, 1, axis=0))))
    return 20 * np.log10(top + 1e-12)


def thirds(x, many=64):
    """Level per third octave in dB (power of both sides)."""
    x = x if x.ndim > 1 else x[:, None]
    n, p = min(len(x), 16384), 0
    # Windows that overlap by half, some of them at a time.
    hop = n - n // 2
    count = (len(x) - n // 2) // hop
    for first in range(0, count, many):
        now = min(many, count - first)
        f, power = signal.welch(x[first * hop:(first + now) * hop + n // 2], SR, nperseg=n, axis=0)
        p = p + power.sum(1) * (now / count)
    p = p * (f[1] - f[0])
    out = []
    for centre in THIRDS:
        low, high = centre * 2 ** (-1 / 6), centre * 2 ** (1 / 6)
        inside = (f >= low) & (f < high)
        out.append(p[inside].sum() if inside.sum() > 1 else np.interp(centre, f, p) / (f[1] - f[0]) * (high - low))
    return 10 * np.log10(np.array(out) + 1e-16)


def peak_of(x):
    return max(np.max(np.abs(x[s])) for s in steps(len(x)))


def report(name, x, against=RECORD):
    s = thirds(x)
    mean = np.mean((s - against)[3:26])
    line = ' '.join(f'{int(c) if c < 1000 else str(round(c / 1000, 1)) + "k"}:{v:.0f}' for c, v in zip(THIRDS, s - mean - against))
    peak = peak_of(x)
    level = np.sqrt(sum(np.sum(np.square(x[s], dtype=np.float64)) for s in steps(len(x))) / x.size)
    text = f'{name:16} {len(x) / SR:6.1f}s {loudness(x):6.1f} LUFS  peak {20 * np.log10(peak + 1e-9):5.1f}  crest {20 * np.log10(peak / (level + 1e-12) + 1e-9):4.1f}'
    if x.ndim > 1:
        ab, aa, bb = np.sum([[a @ b, a @ a, b @ b] for a, b in (x[s].T.astype(float) for s in steps(len(x)))], 0)
        text += f'  together {ab / np.sqrt(aa * bb + 1e-12):.2f}'
    print(text)
    print('   against a record:', line)


def shape(x):
    """Level per octave relative to the strongest, for single sounds."""
    s = thirds(x)
    s = s - s.max()
    return ' '.join(f'{int(c) if c < 1000 else str(round(c / 1000, 1)) + "k"}:{v:.0f}' for c, v in zip(THIRDS, s))


def decay(x, low, high, down=60):
    """Time for the level between two frequencies to fall by `down` dB, from the slope between -5 and -25."""
    sos = signal.butter(2, [low, high], 'band', fs=SR, output='sos')
    y = signal.sosfilt(sos, x) ** 2
    rest = np.cumsum(y[::-1])[::-1]
    level = 10 * np.log10(rest / rest[0] + 1e-15)
    a, b = np.argmax(level < -5), np.argmax(level < -25)
    return down * (b - a) / SR / 20 if b > a else float('nan')


def picture(items, path, columns=2, span=78, top=16000):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    rows = -(-len(items) // columns)
    fig = plt.figure(figsize=((8.5 if columns > 1 else 20) * columns, (4.2 if columns > 1 else 6) * rows), dpi=70)
    grid = fig.add_gridspec(rows, columns, hspace=0.35, wspace=0.12)
    for i, (name, x) in enumerate(items):
        cell = grid[i // columns, i % columns].subgridspec(2, 1, height_ratios=[1, 3], hspace=0.04)
        a, b = fig.add_subplot(cell[0]), fig.add_subplot(cell[1])
        m = x if x.ndim == 1 else x.mean(1)
        t = np.arange(len(m)) / SR
        skip = max(1, len(m) // 200000)
        a.plot(t[::skip], m[::skip], lw=0.4, color='#1f4e79')
        a.set_xlim(0, t[-1])
        a.set_xticks([])
        a.set_title(name, fontsize=9)
        n = 2048 if len(m) > SR // 2 else 512
        hop = max(n // 8, len(m) // 1600)
        f, tt, z = signal.spectrogram(m, SR, nperseg=min(n, len(m)), noverlap=max(0, min(n, len(m)) - hop))
        z = 10 * np.log10(z + 1e-14)
        # One row for each step of the scale: to draw every cell of the spectrum by itself takes a gigabyte of memory.
        rows = np.clip(np.rint(np.geomspace(30, top, 480) / f[1]).astype(int), 1, len(f) - 1)
        b.imshow(z[rows], origin='lower', aspect='auto', interpolation='nearest', extent=(0, t[-1], np.log(30), np.log(top)), vmin=z.max() - span, vmax=z.max(), cmap='magma')
        b.set_yticks(np.log([50, 100, 200, 500, 1000, 2000, 5000, 10000]))
        b.set_yticklabels(['50', '100', '200', '500', '1k', '2k', '5k', '10k'], fontsize=7)
    fig.savefig(path, bbox_inches='tight')
    plt.close(fig)


def read(path):
    """What a decoder makes of a file. It lies on the disk for as long as somebody looks at it."""
    WORK.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=WORK) as raw:
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(path), '-f', 'f32le', '-ar', str(SR), '-ac', '2', raw.name], check=True)
        return np.memmap(raw.name, np.float32, 'r').reshape(-1, 2)


if __name__ == '__main__':
    for file in sys.argv[1:]:
        report(file.rsplit('/', 1)[-1], read(file))
