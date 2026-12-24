"""Renders the sounds of the surroundings: make_env/*.py -> env/<name>_<variant>.wav (48 kHz, 16 bit, mono or stereo).

python3 build_env.py [name ...]   only these, otherwise everything that changed

SOUND_ENV  another folder for the wave files, SOUND_JOBS  how many processes (3)
"""
import hashlib
import importlib
import json
import os
import sys
import wave
import zlib
from multiprocessing import Pool
from pathlib import Path

import numpy as np

ROOT = Path(__file__).parent
sys.path[:0] = [str(ROOT / 'lib'), str(ROOT / 'make_env')]
import dsp
from registry import RECIPES

OUT = Path(os.environ.get('SOUND_ENV', ROOT / 'env'))


def load():
    for file in sorted((ROOT / 'make_env').glob('*.py')):
        try:
            importlib.import_module(file.stem)
        except Exception as error:
            print(f'{file.name}: {error!r}', file=sys.stderr)
    return RECIPES


def stamp(key):
    recipe = RECIPES[key]
    source = (ROOT / 'make_env' / (recipe['module'] + '.py')).read_bytes() + (ROOT / 'lib' / 'dsp.py').read_bytes()
    return hashlib.sha1(source + repr({k: v for k, v in recipe.items() if k != 'fn'}).encode()).hexdigest()[:12]


def write(path, x):
    x = x if x.ndim == 2 else x[:, None]
    r = np.random.default_rng(1)
    y = np.clip(np.round(x * 32767 + r.uniform(-0.5, 0.5, x.shape) + r.uniform(-0.5, 0.5, x.shape)), -32768, 32767).astype('<i2')
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(x.shape[1]), w.setsampwidth(2), w.setframerate(dsp.SR), w.writeframes(y.tobytes())


def finish(x, recipe):
    """Both sides get the same gain, so that the picture between the ears stays."""
    sides = [x] if x.ndim == 1 else [x[:, 0], x[:, 1]]
    if recipe['loop']:
        gain = dsp.db(recipe['lufs'] - max(dsp.loudness(s) for s in sides))
        return np.stack([dsp.limit(s * gain, recipe['ceiling']) for s in sides], -1)
    if len(sides) == 1:
        return dsp.finish(x, recipe['lufs'], recipe['ceiling'], recipe['start'], recipe['end'], recipe['low'])
    gain = dsp.db(recipe['lufs'] - max(dsp.loudness(s) for s in sides))
    return np.stack([dsp.fade(dsp.limit(dsp.hp(s, recipe['low']) * gain, recipe['ceiling']), recipe['start'], recipe['end']) for s in sides], -1)


def render(job):
    key, v = job
    recipe = RECIPES[key]
    x = np.asarray(recipe['fn'](dsp.rng(zlib.crc32(f'{key}/{v}'.encode())), v), float)
    write(OUT / f'{key}_{v}.wav', finish(x, recipe))
    return key, v


def main():
    load()
    OUT.mkdir(parents=True, exist_ok=True)
    book = OUT / 'stamps.json'
    old = json.loads(book.read_text()) if book.exists() else {}
    wanted = [k for k in (sys.argv[1:] or RECIPES) if k in RECIPES]
    todo = [k for k in wanted if sys.argv[1:] or old.get(k) != stamp(k) or not (OUT / f'{k}_0.wav').exists()]
    jobs = [(k, v) for k in todo for v in range(RECIPES[k]['variants'])]
    if jobs:
        with Pool(min(int(os.environ.get('SOUND_JOBS', 3)), len(jobs)), initializer=load) as pool:
            for _ in pool.imap_unordered(render, jobs):
                pass
    old = json.loads(book.read_text()) if book.exists() else {}
    old.update({k: stamp(k) for k in todo})
    book.write_text(json.dumps(old, indent=1))
    print(f'{len(jobs)} files rendered, {len(old)} names in total')


if __name__ == '__main__':
    os.nice(10)
    main()
