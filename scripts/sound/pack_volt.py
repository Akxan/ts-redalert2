"""Packs the sounds of electricity in water for the app: <workspace>/public/res/sound/volt/*.mp3 and the table
src/engine/vfx/sound/voltRecordings.ts.

python3 pack_volt.py <workspace> [--from <folder>] [--check]

--from   folder with the WAV files, usually env
--check  only decodes what is packed and compares it with the sources

They have a folder and a table of their own, so that the packers can run in any order and none removes the files of another.
Everything else is as in pack_env.py.
"""
import hashlib
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pack_env as pack

FOLDER = 'volt'
# Crackle is made of edges and needs more bits than the hum.
CRISP, USUAL, DULL = ['-q:a', '5'], ['-q:a', '6'], ['-q:a', '7']
SINGLES = {
    **dict.fromkeys('voltPlunge voltDip voltSteam voltStroke voltHull voltSizzle'.split(), USUAL),
    **dict.fromkeys('voltRun voltDash voltTick voltDrip voltSnap voltHop voltPatter voltCoil'.split(), CRISP),
    'voltHum': DULL,
}


def main():
    args = sys.argv[1:]
    workspace = Path(args[0])
    if '--from' in args:
        pack.ENV = Path(args[args.index('--from') + 1])
    folder = workspace / 'public/res/sound' / FOLDER
    folder.mkdir(parents=True, exist_ok=True)
    jobs, packed = [], {}
    for name, quality in SINGLES.items():
        sources, _ = pack.takes_of(name, None)
        if not sources:
            sys.exit(f'missing: {name}')
        files = pack.pack_singles(name, sources)
        packed[name] = (False, [(f'{FOLDER}/{file}', *take) for file, _, takes in files for take in takes])
        jobs += [(folder / f'{file}.mp3', x, quality) for file, x, _ in files]
    if '--check' not in args:
        for old in folder.glob('*.mp3'):
            if old not in {path for path, _, _ in jobs}:
                old.unlink()
        with ThreadPoolExecutor(3) as pool:
            list(pool.map(lambda job: pack.encode(*job), jobs))
        version = hashlib.sha1(b''.join(path.read_bytes() for path, _, _ in jobs)).hexdigest()[:8]
        text = pack.table(packed, version)
        # The type of a row belongs to the first table, and there are no loops here.
        text = text[:text.index('/** One recording.')] + 'import type { Take } from "./recordings";\n' + text[text.index('export const VERSION'):]
        text = text[:text.index('export const LOOPS')] + text[text.index('export const SINGLES'):]
        (workspace / 'src/engine/vfx/sound/voltRecordings.ts').write_text(text)
    size = sum(path.stat().st_size for path, _, _ in jobs)
    print(f'{len(packed)} names, {sum(len(takes) for _, takes in packed.values())} takes in {len(jobs)} files, {size / 1e6:.2f} MB')
    if '--check' in args:
        for path, x, _ in jobs:
            delay, error = pack.compare(x, path)
            print(f'{path.stem:12} {len(x) / pack.RATE:6.2f} s {path.stat().st_size / 1000:5.0f} kB {path.stat().st_size * 8 / 1000 / (len(x) / pack.RATE):4.0f} kbit/s  delay {delay:5d}  error {error:6.1f} dB')


if __name__ == '__main__':
    main()
