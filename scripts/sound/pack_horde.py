"""Packs the sounds of the dead who walk again for the app: <workspace>/public/res/sound/horde/*.mp3 and the table
src/engine/vfx/sound/horde/hordeRecordings.ts.

python3 pack_horde.py <workspace> [--from <folder>]

They have a folder and a table of their own, so that the packers can run in any order and none removes the files of another.
Everything else is as in pack_env.py.
"""
import hashlib
import sys
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pack_env as pack

FOLDER = 'horde'
# Throats have little above 5 kHz and need few bits, tearing and boiling need more.
CRISP, USUAL, DULL = ['-q:a', '6'], ['-q:a', '7'], ['-q:a', '8']
# In a crowd nobody hears the last of an echo, and every second takes a fifth of a megabyte once it is decoded.
pack.FLOOR = -46
LOOPS = {'crowdFew': DULL, 'crowdMany': DULL, 'acidPool': USUAL, 'gasHiss': DULL}
SINGLES = {
    **dict.fromkeys('groanMan groanThin groanSoldier groanRunner groanSpitter groanBurster groanBrute growlHound'.split(), DULL), 'groanBoss': USUAL,
    **dict.fromkeys('snarlMan snarlThin snarlRunner bellowBrute roarBoss barkHound gaspRise chokeInfected sighSlump'.split(), DULL),
    **dict.fromkeys('callBoss biteFlesh clawMetal spitOut spitFly burstBody vestClank vestBreak leapRunner landRunner'.split(), USUAL),
    **dict.fromkeys('stepBrute smashGround heaveThrow heaveLand graveOpen'.split(), USUAL),
    **dict.fromkeys('acidHit acidMetal'.split(), CRISP),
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
    for old in folder.glob('*.mp3'):
        if old not in {path for path, _, _ in jobs}:
            old.unlink()
    with ThreadPoolExecutor(int(os.environ.get('SOUND_JOBS', 3))) as pool:
        list(pool.map(lambda job: pack.encode(*job), jobs))
    version = hashlib.sha1(b''.join(path.read_bytes() for path, _, _ in jobs)).hexdigest()[:8]
    text = pack.table(packed, version)
    # The type of a row belongs to the first table.
    text = text[:text.index('/** One recording.')] + 'import type { Take } from "../recordings";\n' + text[text.index('export const VERSION'):]
    table = workspace / 'src/engine/vfx/sound/horde/hordeRecordings.ts'
    table.parent.mkdir(exist_ok=True)
    table.write_text(text)
    size = sum(path.stat().st_size for path, _, _ in jobs)
    print(f'{len(packed)} names, {sum(len(takes) for _, takes in packed.values())} takes in {len(jobs)} files, {size / 1e6:.2f} MB, version {version}')


if __name__ == '__main__':
    main()
