"""Renders the music of the game: python3 scripts/music/render.py menu [battle_march ...]

Each file in pieces/ is one piece: its notes, its players, its mix. Everything is calculated, nothing is recorded, and all chance comes from fixed
seeds: the same sources give the same MP3 again, byte for byte. A piece takes some minutes the first time, afterwards only the parts that changed.
The parts are played one after the other, each in a process of its own, and lie on the disk until they are mixed: no more than 1.5 gigabytes of memory at
a time (with --parts the mix may take twice that), but three gigabytes of disk for a piece.
Needs numpy, scipy and matplotlib, clang and ffmpeg, and an Apple processor (see kernel.py).
  --mix    leaves the MP3 and the list alone
  --parts  says how loud every part is in every section, and how far it stands out of the others
  MUSIC_OUT   folder for the finished pieces and their list, public/res/music by itself
  MUSIC_WORK  folder for everything on the way, scripts/music/work by itself
Afterwards: check.py listens to the finished files, proof.py reads the notes, page.py makes a page to listen to."""
import importlib
import json
import resource
import subprocess
import sys
import time

import numpy as np

import doctor
import measure
from core import HERE, OUT, SR, WORK, fade
from desk import Desk, encode, limiter, loop_ready

sys.path.insert(0, str(HERE / 'pieces'))


def gigabytes(who):
    return resource.getrusage(who).ru_maxrss / 2 ** 30


def render(name):
    module = importlib.import_module(name)
    began = time.time()
    Desk.keep = '--parts' in sys.argv
    piece = module.compose()
    for part, (path, _) in piece.parts.items():
        if not path.exists():
            subprocess.run([sys.executable, __file__, name, f'--play={part}'], check=True)
    x = piece.master(**getattr(module, 'MASTER', {}))
    clock = piece.clock
    loop = None
    if getattr(module, 'LOOP', None):
        loop = [float(clock(b)) for b in module.LOOP]
        x = loop_ready(x, *loop)
    x = fade(x, 0.002, 0.25)
    np.save(WORK / f'{name}.npy', x)
    x = np.load(WORK / f'{name}.npy', mmap_mode='r')
    print(f'{name}: {time.time() - began:.0f}s, limiter {piece.held:.1f} dB, loop {loop}')
    measure.report(name, x)
    short = measure.block_loudness(x, clock.bar * 4, clock.bar * 4)
    print('   every four bars:', ' '.join(f'{v:.0f}' for v in short))
    print(f'   true peak {measure.true_peak(x):.2f} dB, sharpness {doctor.sharpness(x):.2f}')
    if getattr(module, 'PARTS', None):
        doctor.sections_of(x, clock, module.PARTS)
        if '--parts' in sys.argv:
            doctor.table(piece, module.PARTS)
            doctor.audible(piece, module.PARTS)
    piece.clear()
    measure.picture([(name, x)], WORK / f'{name}.png', columns=1)
    print(f'   memory: {gigabytes(resource.RUSAGE_CHILDREN):.1f} GB for the largest part, {gigabytes(resource.RUSAGE_SELF):.1f} GB for the mix')
    return module, piece, x, loop


def deliver(settings, x, loop):
    """Encodes, listens to what a decoder makes of it and notes it in the index."""
    path = OUT / f'{settings["id"]}.mp3'
    for _ in range(3):
        encode(x, path)
        heard = measure.read(path)
        level, peak = measure.loudness(heard), measure.true_peak(heard)
        if peak <= -1.05:
            break
        # An encoder lets single blows swing higher than they were.
        softer = np.empty(x.shape, np.float32)
        limiter(x, softer, measure.true_peak(x) - (peak + 1.15))
        x = softer
    print(f'   as MP3: {len(heard) / SR:.3f}s {level:.2f} LUFS, true peak {peak:.2f} dB, {path.stat().st_size / 1e6:.2f} MB')
    gain = round(-15 - level, 1)
    index({**settings, 'seconds': round(len(x) / SR, 3), 'loop': loop and [round(v, 6) for v in loop], 'gain': gain if abs(gain) >= 0.2 else 0})


def index(entry):
    path = OUT / 'index.json'
    entries = json.loads(path.read_text()) if path.exists() else []
    entries = [e for e in entries if e['id'] != entry['id']] + [entry]
    order = ['menu', 'loading', 'battle', 'victory', 'defeat', 'credits']
    entries.sort(key=lambda e: (order.index(e['use'][0]), e['id']))
    path.write_text(json.dumps(entries, ensure_ascii=False, indent=2) + '\n')


if __name__ == '__main__':
    alone = next((a[7:] for a in sys.argv if a.startswith('--play=')), None)
    for name in [a for a in sys.argv[1:] if not a.startswith('--')]:
        if alone:
            importlib.import_module(name).compose().play(alone)
            continue
        module, piece, x, loop = render(name)
        if '--mix' not in sys.argv:
            deliver(module.SETTINGS, x, loop)
