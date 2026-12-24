"""Packs the recordings of the main menu for the app, with the tools of pack_env.py.

python3 pack_scene.py <workspace> [--check]

Scene: public/res/sound/menu/*.mp3 with the table src/gui/screen/mainMenu/backdrop/sound/recordings.ts
Interface: public/res/sound/ui/interface.mp3 with the table src/engine/sound/uiRecordings.ts

Long recordings get a file for every take, so that only those that are heard take up memory. Short ones share a file.
"""
import hashlib
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

from pack_env import DULL, ENV, LEAD, PAUSE, RATE, ROUND_MARGIN, USUAL, compare, convert, encode, loudness, number, read, trim

# Name in the table: (recording, take)
LOOPS = {
    'tankDrives': ('tankDrives', 0), 'tankDrivesToo': ('tankDrives', 2), 'tankIdles': ('tankIdles', 0), 'truckDrives': ('truckDrives', 0),
    'gunship': ('gunship', 0), 'propellers': ('propellers', 0), 'airship': ('airship', 0), 'front': ('front', 0), 'searchlight': ('searchlight', 0),
}
LONG = 'howitzerNear tankGunNear gunFar flakGun flakBurst rocketSalvo blastNear blastMid blastFar burstNear wreckNear rubble coilStrike jet crowsFlee'.split()
SHORT = 'tankGunMid machineGun rifle rifleFar rocket incoming ricochet burstMid coilCharge beamCharge beamStrike gunshipFalls crow'.split()
INTERFACE = 'uiHover uiPress uiSwitch uiSelect uiOpen uiClose uiSlideIn uiSlideOut uiSweep uiDenied'.split()
# Dull ones need few bits, and so does what is only heard far away.
LEAST = {*'gunFar blastFar rifleFar flakGun flakBurst front searchlight airship propellers tankIdles truckDrives gunship'.split()}


def takes_of(name):
    return sorted((f for f in ENV.glob(f'{name}_*.wav') if f.stem.rsplit('_', 1)[0] == name), key=lambda f: int(f.stem.rsplit('_', 1)[1]))


def load(name):
    return [(trim(name, x, rate), rate) for x, rate in map(read, takes_of(name))]


def pack_loop(name, take):
    x, rate = read(ENV / f'{name}_{take}.wav')
    margin = int(2 * ROUND_MARGIN * rate)
    ring = convert(np.concatenate([x[-margin:], x, x[:margin]]), rate)
    cut = round(ROUND_MARGIN * RATE)
    return ring[cut:len(ring) - cut], (ROUND_MARGIN, len(x) / rate, loudness(x, rate, True))


def pack_long(name):
    for i, (x, rate) in enumerate(load(name)):
        channels = x.shape[1]
        y = np.concatenate([np.zeros((round(LEAD * RATE), channels)), convert(x, rate), np.zeros((round(PAUSE * RATE), channels))])
        yield f'{name}_{i}', y, (LEAD, len(x) / rate, loudness(x, rate, False))


def pack_short(sounds):
    """One after the other, with silence between them."""
    parts, takes, at = [np.zeros((round(LEAD * RATE), 1))], [], round(LEAD * RATE)
    for x, rate in sounds:
        y = convert(x, rate)
        takes.append((at / RATE, len(y) / RATE, loudness(x, rate, False)))
        parts += [y, np.zeros((round(PAUSE * RATE), 1))]
        at += len(y) + round(PAUSE * RATE)
    return np.concatenate(parts), takes


def row(file, start, seconds, level):
    return f'["{file}", {number(start)}, {number(seconds)}, {number(level)}]'


def rows(singles):
    return [f'    {name}: [{", ".join(row(*take) for take in takes)}],' for name, takes in singles.items()]


def version(jobs):
    return hashlib.sha1(b''.join(path.read_bytes() for path, _, _ in jobs)).hexdigest()[:8]


def main():
    workspace = Path(sys.argv[1])
    scene, interface = workspace / 'public/res/sound/menu', workspace / 'public/res/sound/ui'
    quality = lambda name: DULL if name in LEAST else USUAL
    jobs, loops, singles = [], {}, {}
    for name, (recording, take) in LOOPS.items():
        x, place = pack_loop(recording, take)
        loops[name] = (f'menu/{name}', *place)
        jobs.append((scene / f'{name}.mp3', x, quality(recording)))
    for name in LONG:
        singles[name] = []
        for file, x, place in pack_long(name):
            singles[name].append((f'menu/{file}', *place))
            jobs.append((scene / f'{file}.mp3', x, quality(name)))
    for name in SHORT:
        x, places = pack_short(load(name))
        singles[name] = [(f'menu/{name}', *place) for place in places]
        jobs.append((scene / f'{name}.mp3', x, quality(name)))
    sounds = {name: load(name) for name in INTERFACE}
    x, places = pack_short([sound for group in sounds.values() for sound in group])
    places = iter(places)
    ui = {name[2].lower() + name[3:]: [('interface', *next(places)) for _ in group] for name, group in sounds.items()}
    ui_job = (interface / 'interface.mp3', x, ['-q:a', '4'])
    for folder in (scene, interface):
        folder.mkdir(parents=True, exist_ok=True)
    everything = [*jobs, ui_job]
    if '--check' not in sys.argv:
        for old in [*scene.glob('*.mp3'), *interface.glob('*.mp3')]:
            if old not in {path for path, _, _ in everything}:
                old.unlink()
        with ThreadPoolExecutor(2) as pool:
            list(pool.map(lambda job: encode(*job), everything))
    head = '// Written by the sound packer, do not edit.'
    table = workspace / 'src/gui/screen/mainMenu/backdrop/sound/recordings.ts'
    table.parent.mkdir(parents=True, exist_ok=True)
    table.write_text('\n'.join([
        head, 'import type { Take } from "@/engine/vfx/sound/recordings";', f'export const VERSION = "{version(jobs)}";',
        'export const LOOPS = {', *(f'    {name}: {row(*take)},' for name, take in loops.items()), '} as const satisfies Record<string, Take>;',
        'export const SINGLES = {', *rows(singles), '} as const satisfies Record<string, readonly Take[]>;']) + '\n')
    (workspace / 'src/engine/sound/uiRecordings.ts').write_text('\n'.join([
        head, 'import type { Take } from "../vfx/sound/recordings";', f'export const VERSION = "{version([ui_job])}";',
        'export const UI_SOUNDS = {', *rows(ui), '} as const satisfies Record<string, readonly Take[]>;']) + '\n')
    size = sum(path.stat().st_size for path, _, _ in everything)
    print(f'{len(loops)} loops, {len(singles)} kinds of sounds and {len(ui)} of the interface in {len(everything)} files, {size / 1e6:.2f} MB')
    if '--check' in sys.argv:
        for path, x, _ in everything:
            delay, error = compare(x, path)
            print(f'{path.stem:16} {x.shape[1]} channels {len(x) / RATE:6.2f} s {path.stat().st_size * 8 / 1000 / (len(x) / RATE):4.0f} kbit/s  delay {delay:5d}  error {error:6.1f} dB')


if __name__ == '__main__':
    main()
