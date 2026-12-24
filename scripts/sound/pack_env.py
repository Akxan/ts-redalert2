"""Packs env/<name>_<variant>.wav for the app: <workspace>/public/res/sound/*.mp3 and the table src/engine/vfx/sound/recordings.ts.

python3 pack_env.py <workspace> [--stand-ins <folder>] [--check]

--stand-ins  folder with WAV files for names that nobody has delivered yet
--check      only decodes what is packed and compares it with the sources

Mono singles lie one after the other in one file. Stereo singles are long and get a file each. A loop has some of its
end in front and some of its start behind it, so that it has no joint, whatever delay a decoder adds.
Singles lose the end that nobody can hear any more.
"""
import hashlib
import os
import subprocess
import sys
import wave
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from scipy import signal

ROOT = Path(__file__).parent
ENV = Path(os.environ.get('SOUND_ENV', ROOT / 'env'))
RATE = 44100
# Decoders add up to 0.05 seconds in front of an MP3. Nothing of a neighbour may be heard then.
PAUSE = 0.09
LEAD = 0.02
ROUND_MARGIN = 0.12
# Below the peak in dB. What comes after the last louder moment is cut off.
FLOOR = -54
FADE = 0.05
# Sounds that have to hit the ground in time with the picture: seconds from their start to the blow.
BLOWS = {'treeFall': 1.1}
# Rain is heard for the longest time. The fewer highs there are, the fewer bits a sound needs: --check shows whether they are enough.
RAIN, USUAL, DULL, DEEP, THUNDER = ['-b:a', '128k'], ['-q:a', '6'], ['-q:a', '7'], ['-q:a', '8'], ['-q:a', '9']

LOOPS = {
    **dict.fromkeys('rainSoft rainSteady rainStorm rainPuddles rainRoof'.split(), RAIN),
    **dict.fromkeys('dripping windSoft windStrong windHowl windTrees windSnow sandStorm'.split(), DEEP),
    **dict.fromkeys('birdsDay crickets frogs'.split(), DULL),
    **dict.fromkeys('river shore openSea'.split(), USUAL),
    **dict.fromkeys('fireSmall fireBig fireTrees'.split(), DULL),
    **dict.fromkeys('tracksEarth tracksPaved tracksSnow tracksMud tracksWater'.split(), USUAL),
    **dict.fromkeys('wheelsEarth wheelsPaved wheelsWet wheelsSnow wheelsMud wheelsWater hoverWater hoverGround hullWater'.split(), DEEP),
}
SINGLES = {
    **dict.fromkeys('thunderNear thunderMid thunderFar'.split(), THUNDER),
    **dict.fromkeys('gustSoft gustStrong splashBig splashHuge gravelSpill rumble rumbleHuge'.split(), DULL),
    **dict.fromkeys(('stepEarth stepGrass stepSand stepPaved stepRock stepMud stepPuddle stepWater stepSnow stepSlush stepBlood stepWood stepMetal '
                     'pawSoft pawHard pawWater pawSnow pawMud mechHard mechSoft mechWater mechSnow splashWheel splashTrack squelch trackSqueal '
                     'stoneSmall stoneBig metalPlate metalPipe metalHeavy metalSoft woodPlank woodBreak glassShards glassWindow flesh '
                     'kickStone kickMetal kickWood scrapeStone scrapeMetal brassOnStone brassOnSoil magazineClick breechClack '
                     'drip plop splashSmall bubbles ignite hiss ember treeCrack treeFall branch leaves snowSlide sandPuff snowPuff').split(), USUAL),
}


def read(path):
    with wave.open(str(path)) as w:
        raw, rate, channels = w.readframes(w.getnframes()), w.getframerate(), w.getnchannels()
    return np.frombuffer(raw, '<i2').reshape(-1, channels) / 32768, rate


def heard(x, rate):
    """Power as the ear weighs it, all channels together."""
    y = signal.sosfilt(signal.butter(2, 60, 'high', fs=rate, output='sos'), x, axis=0)
    y = y + 0.58 * signal.sosfilt(signal.butter(1, 1700, 'high', fs=rate, output='sos'), y, axis=0)
    return (y ** 2).sum(1)


def loudness(x, rate, loop):
    """A loop as a whole, a single sound where 0.2 seconds of it are loudest: about what the ear sums up."""
    power = heard(x, rate)
    window = int(0.2 * rate)
    value = power.mean() if loop else signal.fftconvolve(np.concatenate([power, np.zeros(window)]), np.ones(window) / window).max()
    return round(float(-0.691 + 10 * np.log10(value + 1e-12)), 1)


def convert(x, rate):
    return x if rate == RATE else signal.resample_poly(x, RATE // np.gcd(rate, RATE), rate // np.gcd(rate, RATE), axis=0)


def takes_of(name, stand_ins):
    for folder in (ENV, stand_ins):
        files = sorted((f for f in folder.glob(f'{name}_*.wav') if f.stem.rsplit('_', 1)[0] == name), key=lambda f: int(f.stem.rsplit('_', 1)[1])) if folder else []
        if files:
            return files, folder is not ENV
    return [], False


def trim(name, x, rate):
    """Without the end that nobody can hear, and with the blow in time with the picture."""
    fade = round(FADE * rate)
    if name in BLOWS:
        deep = signal.sosfiltfilt(signal.butter(2, 120, 'low', fs=rate, output='sos'), x[:, 0])
        x = x[max(0, np.abs(deep).argmax() - round(BLOWS[name] * rate)):].copy()
        x[:fade] *= np.linspace(0, 1, fade)[:, None]
    level = np.abs(x).max(1)
    x = x[:np.nonzero(level > level.max() * 10 ** (FLOOR / 20))[0][-1] + fade].copy()
    x[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 2
    return x


def pack_loop(name, sources):
    x, rate = read(sources[0])
    margin = int(2 * ROUND_MARGIN * rate)
    ring = convert(np.concatenate([x[-margin:], x, x[:margin]]), rate)
    cut = round(ROUND_MARGIN * RATE)
    return [(name, ring[cut:len(ring) - cut], [(ROUND_MARGIN, len(x) / rate, loudness(x, rate, True))])]


def pack_singles(name, sources):
    sounds = [(trim(name, x, rate), rate) for x, rate in map(read, sources)]
    if sounds[0][0].shape[1] == 2:
        return [(f'{name}_{i}', np.concatenate([np.zeros((round(LEAD * RATE), 2)), convert(x, rate), np.zeros((round(PAUSE * RATE), 2))]),
                 [(LEAD, len(x) / rate, loudness(x, rate, False))]) for i, (x, rate) in enumerate(sounds)]
    parts, takes, at = [np.zeros((round(LEAD * RATE), 1))], [], round(LEAD * RATE)
    for x, rate in sounds:
        y = convert(x, rate)
        takes.append((at / RATE, len(y) / RATE, loudness(x, rate, False)))
        gap = round(PAUSE * RATE)
        parts += [y, np.zeros((gap, 1))]
        at += len(y) + gap
    return [(name, np.concatenate(parts), takes)]


def encode(path, x, quality):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', str(x.shape[1]), '-i', '-', '-c:a', 'libmp3lame', '-compression_level', '0',
                    *quality, '-joint_stereo', '1', '-map_metadata', '-1', '-id3v2_version', '0', '-write_id3v1', '0', '-fflags', '+bitexact', '-flags:a', '+bitexact',
                    str(path)], input=x.astype('<f4').tobytes(), check=True)


def decode(path, channels):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ar', str(RATE), '-ac', str(channels), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, '<f4').reshape(-1, channels)


def number(value):
    return f'{value:.4f}'.rstrip('0').rstrip('.')


def table(packed, version):
    lines = ['// Written by the sound packer, do not edit.',
             '/** One recording. `start` and `seconds` lie in the file, `loudness` is in dB below full scale as the ear weighs it. */',
             'export type Take = readonly [file: string, start: number, seconds: number, loudness: number];',
             f'export const VERSION = "{version}";']
    for title, kind in (('LOOPS', True), ('SINGLES', False)):
        lines.append(f'export const {title} = {{')
        for name, (is_loop, takes) in packed.items():
            if is_loop == kind:
                rows = [f'["{file}", {number(start)}, {number(seconds)}, {number(level)}]' for file, start, seconds, level in takes]
                lines.append(f'    {name}: {rows[0] if kind else "[" + ", ".join(rows) + "]"},')
        lines.append(f'}} as const satisfies Record<string, {"Take" if kind else "readonly Take[]"}>;')
    return '\n'.join(lines) + '\n'


def bands(x):
    """Power over time in steps of half a bark, the way the ear divides it."""
    frequency, _, z = signal.stft(x, RATE, nperseg=1024, boundary=None, axis=0)
    bark = 13 * np.arctan(0.00076 * frequency) + 3.5 * np.arctan((frequency / 7500) ** 2)
    edges = np.searchsorted(bark, np.arange(0, 24.5, 0.5))
    return np.stack([(np.abs(z[a:max(a + 1, b)]) ** 2).sum(0) for a, b in zip(edges, edges[1:])])


def compare(x, path):
    """Delay of the packed sound in samples, and how far its error lies above what the sound hides from the ear, in dB:
    mean of all bands, in the worst twentieth of all moments. Noise hides what is 5.5 dB below it, full scale counts as 90 dB."""
    y = decode(path, x.shape[1])
    n = min(len(x), len(y))
    part = min(n, 6 * RATE)
    delay = int(np.argmax(signal.correlate(y[:part].mean(1), x[:part].mean(1), 'full', 'fft'))) - (part - 1)
    sound, error = bands(x[:n]), bands(np.roll(y[:n], -delay, 0) - x[:n])
    place = np.arange(len(sound)) / 2
    away = place[:, None] - place + 0.474
    spread = 10 ** ((15.81 + 7.5 * away - 17.5 * np.sqrt(1 + away ** 2)) / 10)
    hidden = np.tensordot(spread / spread.sum(1, keepdims=True), sound, 1) * 10 ** -0.55
    return delay, 10 * np.log10(np.percentile((error / np.maximum(hidden, 1e-9)).mean(0), 95))


def main():
    args = sys.argv[1:]
    workspace = Path(args[0])
    stand_ins = Path(args[args.index('--stand-ins') + 1]) if '--stand-ins' in args else None
    folder = workspace / 'public/res/sound'
    folder.mkdir(parents=True, exist_ok=True)
    jobs, packed, missing, borrowed = [], {}, [], []
    for name, quality in {**LOOPS, **SINGLES}.items():
        sources, is_stand_in = takes_of(name, stand_ins)
        if not sources:
            missing.append(name)
            continue
        if is_stand_in:
            borrowed.append(name)
        files = (pack_loop if name in LOOPS else pack_singles)(name, sources)
        packed[name] = (name in LOOPS, [(file, *take) for file, _, takes in files for take in takes])
        jobs += [(folder / f'{file}.mp3', x, quality) for file, x, _ in files]
    if '--check' not in args:
        for old in folder.glob('*.mp3'):
            if old not in {path for path, _, _ in jobs}:
                old.unlink()
        with ThreadPoolExecutor(3) as pool:
            list(pool.map(lambda job: encode(*job), jobs))
    version = hashlib.sha1(b''.join(path.read_bytes() for path, _, _ in jobs)).hexdigest()[:8]
    (workspace / 'src/engine/vfx/sound/recordings.ts').write_text(table(packed, version))
    size = sum(path.stat().st_size for path, _, _ in jobs)
    print(f'{len(packed)} names in {len(jobs)} files, {size / 1e6:.2f} MB, version {version}')
    if missing:
        print('missing:', *missing)
    if borrowed:
        print('stand-ins:', *borrowed)
    if '--check' in args:
        for path, x, _ in jobs:
            delay, error = compare(x, path)
            print(f'{path.stem:16} {x.shape[1]} channels {len(x) / RATE:6.2f} s {path.stat().st_size * 8 / 1000 / (len(x) / RATE):4.0f} kbit/s  delay {delay:5d}  error {error:6.1f} dB')


if __name__ == '__main__':
    main()
