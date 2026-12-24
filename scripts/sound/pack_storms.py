"""Packs the sounds of the rarer weather for the app: <workspace>/public/res/sound/weather/*.mp3 and the table
src/engine/vfx/sound/stormRecordings.ts.

python3 pack_storms.py <workspace> [--from <folder>] [--check]

--from   folder with the WAV files, usually env
--check  only decodes what is packed and compares it with the sources

They have a folder and a table of their own, so that pack_env.py and this one can run in any order and neither removes the files of
the other. Everything else is as in pack_env.py.
"""
import hashlib
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pack_env as pack

FOLDER = 'weather'
# Bits per second: hail is full of highs, wind has hardly any.
CRISP, USUAL, DULL, DEEP = ['-b:a', '112k'], ['-q:a', '6'], ['-q:a', '7'], ['-q:a', '8']

LOOPS = {
    **dict.fromkeys('hailThin hailDense hailRoad hailRoof hailWater iceRain'.split(), CRISP),
    **dict.fromkeys('windGale windWires snowDrift coldNight heatAir birdsRain'.split(), DULL),
    **dict.fromkeys('deepWaves whirlFar'.split(), DEEP),
    **dict.fromkeys('whirlRoar whirlDebris rollIce'.split(), DULL),
}
SINGLES = {
    'gustGale': DULL,
    **dict.fromkeys(('clothFlap sheetRattle shutterBang treeCreak boughBreak leafSwirl hailOnArmour hailOnSheet hailOnGlass hailOnStone hailOnGrass '
                     'hailOnWater iceStep iceCrack iceGroan icicleSnap icicleShatter stepFrost frostCrack tinTick hotDrop').split(), DULL),
}


def main():
    args = sys.argv[1:]
    workspace = Path(args[0])
    if '--from' in args:
        pack.ENV = Path(args[args.index('--from') + 1])
    folder = workspace / 'public/res/sound' / FOLDER
    folder.mkdir(parents=True, exist_ok=True)
    jobs, packed = [], {}
    for name, quality in {**LOOPS, **SINGLES}.items():
        sources, _ = pack.takes_of(name, None)
        if not sources:
            sys.exit(f'missing: {name}')
        files = (pack.pack_loop if name in LOOPS else pack.pack_singles)(name, sources)
        packed[name] = (name in LOOPS, [(f'{FOLDER}/{file}', *take) for file, _, takes in files for take in takes])
        jobs += [(folder / f'{file}.mp3', x, quality) for file, x, _ in files]
    if '--check' not in args:
        for old in folder.glob('*.mp3'):
            if old not in {path for path, _, _ in jobs}:
                old.unlink()
        with ThreadPoolExecutor(3) as pool:
            list(pool.map(lambda job: pack.encode(*job), jobs))
    version = hashlib.sha1(b''.join(path.read_bytes() for path, _, _ in jobs)).hexdigest()[:8]
    text = pack.table(packed, version)
    # The type of a row belongs to the other table.
    start = text.index('/** One recording.')
    end = text.index('export const VERSION')
    text = text[:start] + 'import type { Take } from "./recordings";\n' + text[end:]
    (workspace / 'src/engine/vfx/sound/stormRecordings.ts').write_text(text)
    size = sum(path.stat().st_size for path, _, _ in jobs)
    print(f'{len(packed)} names in {len(jobs)} files, {size / 1e6:.2f} MB, version {version}')
    if '--check' in args:
        for path, x, _ in jobs:
            delay, error = pack.compare(x, path)
            print(f'{path.stem:16} {x.shape[1]} channels {len(x) / pack.RATE:6.2f} s {path.stat().st_size / 1000:5.0f} kB {path.stat().st_size * 8 / 1000 / (len(x) / pack.RATE):4.0f} kbit/s  delay {delay:5d}  error {error:6.1f} dB')


if __name__ == '__main__':
    main()
