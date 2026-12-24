"""Looks into a finished mix: which part is how loud where, and what the whole looks like against a record, bar group by bar group."""

import numpy as np

import measure
from core import SR


def table(piece, sections):
    """Loudness of every part in every section, LUFS."""
    clock = piece.clock
    rows = []
    for name, (_, x) in piece.levels.items():
        blocks = measure.block_loudness(x, 0.4, 0.1)
        t = np.arange(len(blocks)) * 0.1
        row = []
        for a, b in sections:
            inside = blocks[(t >= float(clock(a))) & (t < float(clock(b)) - 0.3)]
            level = 10 * np.log10(np.mean(10 ** (inside / 10)) + 1e-9) if len(inside) else -99
            row.append(level)
        rows.append((name, row))
    print(f'{"bars":14}' + ''.join(f'{a:>4}-{b:<3}' for a, b in sections))
    for name, row in rows:
        top = measure.peak_of(piece.levels[name][1])
        print(f'{name:14}' + ''.join(f'{v:7.0f} ' if v > -60 else '      . ' for v in row) + f'  peak {20 * np.log10(top + 1e-9):.0f}')


def audible(piece, sections, block=8192):
    """How far a part stands out of all the others in its best third of an octave while it plays, dB. Below -6 or so nobody hears it, above 6 it is the one one listens to."""
    clock, bands = piece.clock, measure.THIRDS[3:28]
    f = np.fft.rfftfreq(block, 1 / SR)
    sums = np.stack([(f >= c * 2 ** (-1 / 6)) & (f < c * 2 ** (1 / 6)) for c in bands]).astype(np.float32)
    window = np.hanning(block).astype(np.float32)[:, None]

    def energy(*tracks):
        """Power per block and band of all these together."""
        cut = [x[:len(x) // block * block].reshape(-1, block, 2) for x in tracks]
        return np.concatenate([(np.abs(np.fft.rfft(sum(x[i:i + 64] for x in cut) * window, axis=1)) ** 2).sum(2) @ sums.T for i in range(0, len(cut[0]), 64)])
    parts = {name: energy(x) for name, (_, x) in piece.levels.items()}
    everything = energy(*(x for _, x in piece.levels.values()))
    at = (np.arange(len(everything)) + 0.5) * block / SR
    print(f'{"stands out":14}' + ''.join(f'{a:>6}-{b:<5}' for a, b in sections))
    for name, own in parts.items():
        weight = own[:, 6:].sum(1)
        row = ''
        for a, b in sections:
            here = (at >= float(clock(a))) & (at < float(clock(b)) - 0.1)
            here &= weight > max(weight[here].max() * 0.03, weight.max() * 1e-4)
            if not here.any():
                row += '         .  '
                continue
            mine, all_ = own[here].mean(0), everything[here].mean(0)
            over = 10 * np.log10(mine / np.maximum(all_ - mine, all_ * 0.01))
            k = int(np.argmax(over))
            row += f'{over[k]:4.0f} @{int(bands[k]) if bands[k] < 1000 else str(round(bands[k] / 1000, 1)) + "k":>5} '
        print(f'{name:14}{row}')


def sections_of(x, clock, sections):
    for a, b in sections:
        part = x[int(float(clock(a)) * SR):int(float(clock(b)) * SR)]
        s = measure.thirds(part) - measure.RECORD
        s = s - np.mean(s[3:26])
        left, right = part[:, 0].astype(float), part[:, 1].astype(float)
        both = np.sum(left * right) / np.sqrt(np.sum(left ** 2) * np.sum(right ** 2) + 1e-12)
        peak = 20 * np.log10(np.max(np.abs(part)) / measure_rms(part))
        print(f'{a:>3}-{b:<3} {measure.loudness(part):6.1f} LUFS crest {peak:4.1f} together {both:.2f} punch {" ".join(f"{v:.0f}" for v in punch(part))} | ' + ' '.join(f'{int(c) if c < 1000 else str(round(c / 1000, 1)) + "k"}:{v:.0f}' for c, v in zip(measure.THIRDS[1:], s[1:])))


def measure_rms(x):
    return np.sqrt(np.mean(np.square(x, dtype=np.float64))) + 1e-12


def sharpness(x):
    """Rough measure of how sharp it is to the ear (acum): weight of the high critical bands. A dense rock mix lies near 1.6 to 2.1, above 2.5 it hurts."""
    s = measure.thirds(x)
    f = measure.THIRDS
    bark = 13 * np.arctan(0.00076 * f) + 3.5 * np.arctan((f / 7500) ** 2)
    level = s - s.max() + 82
    quiet = 3.64 * (f / 1000) ** -0.8 - 6.5 * np.exp(-0.6 * (f / 1000 - 3.3) ** 2) + 1e-3 * (f / 1000) ** 4
    loud = np.maximum(0, 10 ** ((level - 10) / 10 * 0.23) - 10 ** ((quiet - 10) / 10 * 0.23))
    weight = np.where(bark < 15.8, 1, 0.15 * np.exp(0.42 * (bark - 15.8)) + 0.85)
    width = np.gradient(bark)
    return 0.11 * np.sum(loud * weight * bark * width) / np.sum(loud * width)


def punch(x):
    """How far the blows stand above what lasts, per band: 95th percentile over median of the level in steps of 10 ms, dB."""
    from scipy import signal
    m = x.mean(1) if x.ndim > 1 else x
    out = []
    for low, high in ((40, 120), (120, 500), (500, 2000), (2000, 8000)):
        y = signal.sosfilt(signal.butter(2, [low, high], 'band', fs=SR, output='sos'), m)
        n = len(y) // 480
        e = 10 * np.log10(np.mean(y[:n * 480].reshape(n, 480) ** 2, 1) + 1e-12)
        e = e[e > e.max() - 50]
        out.append(np.percentile(e, 95) - np.median(e))
    return out
