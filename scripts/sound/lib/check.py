"""Looks at sounds, because nobody who builds them can hear them.

python3 check.py out.png a.wav b.wav ...   draws wave and spectrum over time of each file and prints numbers.
"""
import sys
import wave
import numpy as np
from scipy import signal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import dsp


def read(path):
    with wave.open(str(path)) as w:
        raw, rate, channels, width = w.readframes(w.getnframes()), w.getframerate(), w.getnchannels(), w.getsampwidth()
    x = np.frombuffer(raw, np.int16 if width == 2 else np.uint8).astype(float)
    x = x / 32768 if width == 2 else (x - 128) / 128
    return x.reshape(-1, channels).mean(1), rate, width * 8


def write(path, x, rate):
    """16 bit with a trace of noise, so that quiet ends do not crumble into steps."""
    r = np.random.default_rng(1)
    y = np.clip(np.round(x * 32767 + r.uniform(-0.5, 0.5, len(x)) + r.uniform(-0.5, 0.5, len(x))), -32768, 32767).astype('<i2')
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(1), w.setsampwidth(2), w.setframerate(int(rate)), w.writeframes(y.tobytes())


def measure(x, rate, bits=16):
    x = np.asarray(x, float)
    peak = np.max(np.abs(x)) + 1e-12
    rms = np.sqrt(np.mean(x ** 2)) + 1e-12
    f, power = signal.welch(x, rate, nperseg=min(len(x), 8192))
    power[f < 25] = 0
    total = power.sum() + 1e-20
    centroid = (f * power).sum() / total
    rolloff = f[np.searchsorted(np.cumsum(power) / total, 0.95).clip(0, len(f) - 1)]
    heard = power[(f > 60) & (f < min(rate * 0.48, 12000))] + 1e-20
    flat = np.exp(np.mean(np.log(heard))) / np.mean(heard)
    # Share of the five strongest narrow tones: near 1 for a beep, small for everything in nature.
    rest, tones = power.copy(), 0.0
    for _ in range(5):
        i = int(np.argmax(rest))
        tones += rest[max(0, i - 3):i + 4].sum()
        rest[max(0, i - 3):i + 4] = 0
    # How evenly it goes on: a synthesizer tone does not change, a real sound moves all the time.
    hop = max(1, int(rate * 0.02))
    env = np.sqrt(np.mean(x[:len(x) // hop * hop].reshape(-1, hop) ** 2, axis=1)) if len(x) > hop * 3 else np.array([rms])
    loud = env[env > env.max() * 0.1]
    move = float(np.mean(np.abs(np.diff(20 * np.log10(loud + 1e-9))))) if len(loud) > 2 else 0
    steps = len(np.unique(np.round(x * 32768).astype(int)))
    out = dict(seconds=len(x) / rate, rate=rate, bits=bits, peak_db=20 * np.log10(peak), lufs=dsp.loudness(x, rate), crest_db=20 * np.log10(peak / rms),
               centroid=centroid, top95=rolloff, flatness=flat, tones=tones / total, movement_db=move, steps=steps,
               offset=float(np.mean(x)), start=float(abs(x[0])), end=float(abs(x[-1])))
    out['warnings'] = [w for w, bad in {
        'BEEP': out['tones'] > 0.8 and flat < 0.002, 'LOW RATE': rate < 22050, 'FEW STEPS': steps < 256 and len(x) > 2000,
        'CLIPPED': np.mean(np.abs(x) > 0.985 * peak) > 0.004 and peak > 0.9, 'CLICK AT START': abs(x[0]) > 0.05, 'CLICK AT END': abs(x[-1]) > 0.02,
        'OFFSET': abs(np.mean(x)) > 0.01, 'QUIET': out['lufs'] < -38}.items() if bad]
    return out


def picture(items, path, columns=3):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    rows = -(-len(items) // columns)
    fig = plt.figure(figsize=(6.2 * columns, 3.6 * rows), dpi=80)
    grid = fig.add_gridspec(rows, columns, hspace=0.45, wspace=0.16)
    for i, (name, x, rate) in enumerate(items):
        cell = grid[i // columns, i % columns].subgridspec(2, 1, height_ratios=[1, 2.6], hspace=0.05)
        a, b = fig.add_subplot(cell[0]), fig.add_subplot(cell[1])
        t = np.arange(len(x)) / rate
        a.plot(t, x, lw=0.4, color='#1f4e79'), a.set_xlim(0, t[-1]), a.set_ylim(-1, 1), a.set_xticks([]), a.set_yticks([])
        m = measure(x, rate)
        a.set_title(f"{name}   {m['seconds']:.2f}s  {m['lufs']:.0f} LUFS  crest {m['crest_db']:.0f}  centre {m['centroid']:.0f} Hz  tones {m['tones']:.2f}"
                    + ('  !! ' + ', '.join(m['warnings']) if m['warnings'] else ''), fontsize=8)
        nper = 1024 if len(x) > 4096 else 256
        f, tt, z = signal.spectrogram(x, rate, nperseg=min(nper, len(x)), noverlap=min(nper, len(x)) * 3 // 4)
        z = 10 * np.log10(z + 1e-14)
        b.pcolormesh(tt, f[1:], z[1:], vmin=z.max() - 80, vmax=z.max(), cmap='magma', shading='auto')
        b.set_yscale('log'), b.set_ylim(40, rate / 2), b.set_yticks([50, 100, 200, 500, 1000, 2000, 5000, 10000])
        b.set_yticklabels(['50', '100', '200', '500', '1k', '2k', '5k', '10k'], fontsize=6), b.tick_params(axis='x', labelsize=6), b.minorticks_off()
    fig.savefig(path, bbox_inches='tight')
    plt.close(fig)


if __name__ == '__main__':
    items = []
    for file in sys.argv[2:]:
        x, rate, bits = read(file)
        m = measure(x, rate, bits)
        print(f"{Path(file).stem:18} {m['seconds']:6.2f}s {rate} Hz {bits} bit  {m['lufs']:6.1f} LUFS  peak {m['peak_db']:5.1f}  crest {m['crest_db']:4.1f}  centre {m['centroid']:6.0f}"
              f"  95% {m['top95']:6.0f}  flat {m['flatness']:.4f}  tones {m['tones']:.2f}  moves {m['movement_db']:.1f}  {' '.join(m['warnings'])}")
        items.append((Path(file).stem, x, rate))
    picture(items, sys.argv[1])
