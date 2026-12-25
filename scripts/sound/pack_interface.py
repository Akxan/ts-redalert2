"""Packs the sounds of keys, switches and panels for the app, with the tools of pack_env.py.

python3 pack_interface.py <workspace> [--check]

They share the file public/res/sound/ui/interface.mp3, the table is src/engine/sound/uiRecordings.ts.
"""
import hashlib
import sys
from pathlib import Path

import numpy as np

from pack_env import ENV, LEAD, PAUSE, RATE, compare, convert, encode, loudness, number, read, trim

INTERFACE = 'uiHover uiPress uiSwitch uiSelect uiOpen uiClose uiSlideIn uiSlideOut uiSweep uiDenied'.split()


def takes_of(name):
    return sorted((f for f in ENV.glob(f'{name}_*.wav') if f.stem.rsplit('_', 1)[0] == name), key=lambda f: int(f.stem.rsplit('_', 1)[1]))


def load(name):
    return [(trim(name, x, rate), rate) for x, rate in map(read, takes_of(name))]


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


def main():
    workspace = Path(sys.argv[1])
    path = workspace / 'public/res/sound/ui/interface.mp3'
    sounds = {name: load(name) for name in INTERFACE}
    x, places = pack_short([sound for group in sounds.values() for sound in group])
    places = iter(places)
    ui = {name[2].lower() + name[3:]: [('interface', *next(places)) for _ in group] for name, group in sounds.items()}
    if '--check' not in sys.argv:
        path.parent.mkdir(parents=True, exist_ok=True)
        encode(path, x, ['-q:a', '4'])
    version = hashlib.sha1(path.read_bytes()).hexdigest()[:8]
    (workspace / 'src/engine/sound/uiRecordings.ts').write_text('\n'.join([
        '// Written by the sound packer, do not edit.', 'import type { Take } from "../vfx/sound/recordings";', f'export const VERSION = "{version}";',
        'export const UI_SOUNDS = {', *rows(ui), '} as const satisfies Record<string, readonly Take[]>;']) + '\n')
    print(f'{len(ui)} kinds of sounds, {path.stat().st_size / 1e6:.2f} MB')
    if '--check' in sys.argv:
        delay, error = compare(x, path)
        print(f'{path.stem:16} {x.shape[1]} channels {len(x) / RATE:6.2f} s  delay {delay:5d}  error {error:6.1f} dB')


if __name__ == '__main__':
    main()
