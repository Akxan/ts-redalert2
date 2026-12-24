"""Proof-reader: python3 proof.py menu [...] reads the notes of pieces without playing them. It names tones that rub against each other for longer than a
passing moment, tones nobody can reach, and how full the harmony is, because a wrong note is not to be seen in a spectrum."""
import importlib
import sys
from collections import defaultdict

from core import HERE
from desk import Desk

NAMES = 'C Db D Eb E F Gb G Ab A Bb B'.split()
RANGES = {'violins': (55, 100), 'seconds': (55, 93), 'violas': (48, 84), 'celli': (36, 77), 'basses': (23, 60), 'trumpets': (52, 84), 'horns': (34, 78), 'trombones': (34, 72), 'tuba': (24, 58),
          'sopranos': (59, 84), 'altos': (53, 75), 'tenors': (47, 70), 'singers low': (38, 65)}


def named(p):
    return f'{NAMES[int(p) % 12]}{int(p) // 12 - 1}'


def rubs(piece, least=0.17):
    """Half tones between parts (in any octave) that last at least `least` bars. -> [(bar, length, one, other)]"""
    clock = piece.clock
    bar_of = lambda s: s / clock.bar
    slots = defaultdict(list)
    for name, _, notes in piece.written:
        for at, length, p in notes:
            a, b = round(bar_of(at) * 16), round(bar_of(at + length) * 16)
            for k in range(a, max(a + 1, b)):
                slots[k].append((name, p))
    open_, done = {}, []
    for k in sorted(slots) + [10 ** 9]:
        now = set()
        for i, (n1, p1) in enumerate(slots.get(k, [])):
            for n2, p2 in slots[k][i + 1:]:
                if (p1 - p2) % 12 in (1, 11):
                    now.add(tuple(sorted(((n1, p1), (n2, p2)))))
        for pair in [q for q in open_ if q not in now]:
            begin = open_.pop(pair)
            if last - begin + 1 >= least * 16:
                done.append((begin / 16, (last - begin + 1) / 16, *pair))
        for pair in now:
            open_.setdefault(pair, k)
        last = k
    return sorted(done)


def read(name):
    module = importlib.import_module(name)
    piece = module.compose()
    print(f'{name}: {sum(len(n) for *_, n in piece.written)} notes in {len(piece.written)} parts')
    for part, group, notes in piece.written:
        key = 'singers low' if group == 'basses' and '/' in part else group
        if key in RANGES:
            low, high = RANGES[key]
            out = sorted({p for _, _, p in notes if not low <= p <= high})
            if out:
                print(f'  {part}: out of reach {" ".join(named(p) for p in out)}')
    groups = defaultdict(list)
    for bar, length, one, other in rubs(piece):
        classes = tuple(sorted((NAMES[int(one[1]) % 12], NAMES[int(other[1]) % 12])))
        groups[(int(bar), classes)].append((bar, length, one, other))
    for (_, classes), found in sorted(groups.items()):
        bar, length = min(f[0] for f in found), max(f[1] for f in found)
        parts = sorted({f'{n} {named(p)}' for f in found for n, p in f[2:]})
        print(f'  bar {bar:7.3f} for {length:.2f}: {"-".join(classes)}  ' + ', '.join(parts))


if __name__ == '__main__':
    sys.path.insert(0, str(HERE / 'pieces'))
    Desk.paper = True
    for name in sys.argv[1:]:
        read(name)
