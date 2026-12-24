"""Draws packed recordings as they come out of the decoder, for the eyes of people who cannot hear them.

python3 picture_packed.py out.png [--cols 2] [--round] <file.mp3> ...

Above the wave, below the spectrum over time (40 Hz to 16 kHz, each octave equally high, 72 dB from black to yellow).
--round: a loop turned by half, so that its joint lies in the middle under the white mark, and beside it 60 ms around the joint.
"""
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import signal

RATE, MARGIN = 44100, 0.12
COLOURS = np.array([[0, 0, 0], [50, 10, 90], [150, 35, 125], [235, 80, 90], [254, 170, 100], [252, 250, 200]], float)


def decode(path):
    channels = int(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=channels', '-of', 'csv=p=0', str(path)], capture_output=True, text=True, check=True).stdout.strip())
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, '<f4').reshape(-1, channels).astype(float)


def wave(x, width, high):
    out = np.full((high, width, 3), 255, np.uint8)
    peak, k = np.abs(x).max() + 1e-9, max(1, len(x) // width)
    rows = x[:k * width].reshape(-1, k) / peak
    for i, (a, b) in enumerate(zip(rows.min(1), rows.max(1))):
        out[int((1 - b) * (high - 1) / 2):int((1 - a) * (high - 1) / 2) + 1, i] = (40, 90, 130)
    return out


def spectrum(x, width, high, floor=72):
    nper = 2048 if len(x) > 3 * RATE else 1024
    f, _, z = signal.spectrogram(x, RATE, nperseg=nper, noverlap=nper - max(64, min(nper // 2, len(x) // width)))
    z = 10 * np.log10(z + 1e-14)
    top = np.percentile(z, 99.8) + 2
    rows = np.interp(40 * (16000 / 40) ** (np.arange(high)[::-1] / (high - 1)), f, np.arange(len(f)))
    lo = np.floor(rows).astype(int)
    z = z[lo] * (1 - rows + lo)[:, None] + z[np.minimum(lo + 1, len(f) - 1)] * (rows - lo)[:, None]
    z = z[:, np.minimum(np.arange(width) * z.shape[1] // width, z.shape[1] - 1)]
    k = np.clip((z - top + floor) / floor, 0, 1) * (len(COLOURS) - 1)
    i = np.minimum(k.astype(int), len(COLOURS) - 2)
    out = (COLOURS[i] + (COLOURS[i + 1] - COLOURS[i]) * (k - i)[..., None]).astype(np.uint8)
    for hz in (100, 1000, 10000):
        out[int((1 - np.log(hz / 40) / np.log(400)) * (high - 1)), ::12] = 255
    return out


def cell(path, is_round, width=640, high=190):
    x = decode(path)
    if is_round:
        ring = x[round(MARGIN * RATE):len(x) - round(MARGIN * RATE)]
        n = len(ring)
        x = np.roll(ring, n // 2, 0)
    mono = x[:, 0]
    out = np.concatenate([wave(mono, width, 48), spectrum(mono, width, high)])
    if is_round:
        out[48:60, width // 2 - 1:width // 2 + 1] = 255
        k = round(0.03 * RATE)
        near = np.full((len(out), 200, 3), 255, np.uint8)
        y = mono[n // 2 - k:n // 2 + k]
        y = y / (np.abs(y).max() + 1e-9)
        at = np.interp(np.linspace(0, len(y) - 1, 1600), np.arange(len(y)), y)
        near[((1 - at) * (len(out) - 1) / 2).astype(int), np.arange(1600) // 8] = (180, 40, 40)
        near[::6, 100] = 0
        out = np.concatenate([out, np.full((len(out), 6, 3), 120, np.uint8), near], 1)
    return out, len(x) / RATE, x.shape[1]


def main():
    args = sys.argv[1:]
    out, args = args[0], args[1:]
    cols = 2
    if '--cols' in args:
        i = args.index('--cols')
        cols = int(args[i + 1])
        del args[i:i + 2]
    is_round = '--round' in args
    files = [Path(a) for a in args if a != '--round']
    cells = [(p, *cell(p, is_round)) for p in files]
    h, w = cells[0][1].shape[:2]
    sheet = Image.new('RGB', (cols * (w + 10), -(-len(cells) // cols) * (h + 20)), 'white')
    pen = ImageDraw.Draw(sheet)
    for i, (path, image, seconds, channels) in enumerate(cells):
        x, y = i % cols * (w + 10), i // cols * (h + 20)
        sheet.paste(Image.fromarray(image), (x, y + 15))
        pen.text((x + 2, y + 2), f'{path.stem}   {seconds:.2f} s   {channels} channel{"s" if channels > 1 else ""}', fill='black')
    sheet.save(out)


if __name__ == '__main__':
    main()
