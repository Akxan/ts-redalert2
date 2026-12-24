"""Helpers of an arranger: patterns over many bars, chords led with small steps, figures that follow the harmony."""
from itertools import combinations

import synth
from core import add, eq, line, midi, pan
from desk import echo
from drums import grid
from notation import chords

KINDS = {'': (0, 4, 7), 'm': (0, 3, 7), '7': (0, 4, 7, 10), 'm7': (0, 3, 7, 10), 'maj7': (0, 4, 7, 11), 'dim': (0, 3, 6), 'sus': (0, 5, 7), 'sus2': (0, 2, 7), '5': (0, 7),
         'm9': (0, 3, 7, 14), 'aug': (0, 4, 8), 'm6': (0, 3, 7, 9), 'add9': (0, 4, 7, 14)}


def tones(root, kind):
    return [(root + k) % 12 for k in KINDS[kind]]


def repeat(pattern, clock, start, end, strong=1.0, last=None):
    """A drum pattern of one or more bars from bar to bar; strong may be (first, last) for a slope. last: pattern of the final bar."""
    cells = pattern.replace(' ', '').replace('|', '')
    span = len(cells) // 16
    low, high = strong if isinstance(strong, tuple) else (strong, strong)
    out = []
    for bar in range(start, end, span):
        level = low + (high - low) * (bar - start) / max(1, end - start - span)
        out += [h for h in grid(cells, clock, bar, strong=level) if h[0] < float(clock(end)) - 0.01]
    if last:
        cut = float(clock(end - len(last.replace(' ', '')) // 16)) - 0.02
        out = [h for h in out if h[0] < cut] + grid(last, clock, end - len(last.replace(' ', '')) // 16, strong=high)
    return out


def voices(progression, count=3, low=55, high=74, mark=''):
    """Chords [(bar, length, root, kind)] as `count` lines that move as little as possible. -> list of lines from low to high"""
    lines, before = [[] for _ in range(count)], None
    for bar, length, root, kind in progression:
        want = tones(root, kind)
        free = [p for p in range(low, high + 1) if p % 12 in want]
        best = None
        for pick in combinations(free, count):
            missing = len(set(want[:3])) - len({p % 12 for p in pick} & set(want[:3]))
            gaps = sum(max(0, b - a - 9) + max(0, 3 - (b - a)) for a, b in zip(pick, pick[1:]))
            cost = missing * 9 + gaps * 1.5 + (sum(abs(a - b) for a, b in zip(pick, before)) if before else abs(sum(pick) / count - (low + high) / 2) * 0.7)
            if best is None or cost < best[0]:
                best = (cost, pick)
        before = best[1]
        for k, p in enumerate(before):
            lines[k].append((bar, length, p, mark))
    return lines


def roots(progression, low=36, mark=''):
    """The bass of a progression, each root placed at or above `low`."""
    return [(bar, length, low + (root - low) % 12, mark) for bar, length, root, _ in progression]


def dying(notes, start):
    """Everything that begins at bar `start` or later fades away instead of being held to its end."""
    return [(b, l, n, '>' if b >= start else m) for b, l, n, m in notes]


def running(progression, low, cells, steps=16, accent=4):
    """Short tones on the chords: cells like '0 2 1 2' name chord tones (3 and more: an octave up), . is silence."""
    pattern = cells.split()
    out = []
    for bar, length, root, kind in progression:
        want = KINDS[kind][:3] if len(KINDS[kind]) > 2 else (0, 7, 12)
        base = low + (root - low) % 12
        for i in range(round(length * steps)):
            cell = pattern[(round((bar % 1) * steps) + i) % len(pattern)]
            if cell != '.':
                k = int(cell)
                out.append((bar + i / steps, 1 / steps, base + want[k % 3] + 12 * (k // 3), '!' if i % accent == 0 else "'"))
    return out


def chug(progression, cells, root, high=11):
    """A riff text whose numbers follow the harmony: r is the root of the chord. -> list of bars as text for notation.riff"""
    pattern = cells.split()
    bars = {}
    for bar, length, chord, _ in progression:
        fret = (chord - root) % 12
        fret = fret if fret <= high else fret - 12
        for i in range(round(length * 16)):
            at = round(bar * 16) + i
            bars.setdefault(at // 16, ['.'] * 16)[at % 16] = pattern[at % 16 if len(pattern) == 16 else at % len(pattern)].replace('r', str(fret))
    first = min(bars)
    return ' | '.join(' '.join(bars[k]) for k in sorted(bars)), first


def tom_run(clock, bar, cells='0011 2233', strong=0.9):
    """A fill over the drums from high (0) to low (3), one figure per sixteenth, at the end of a bar."""
    figures = cells.replace(' ', '')
    begin = 16 - len(figures)
    return [(float(clock(bar, begin + i)), strong * (1.0 if i % 2 == 0 else 0.72) * (0.85 + 0.15 * i / len(figures)), int(c)) for i, c in enumerate(figures) if c != '.']


def key_track(piece, calls, pitch, rhythm=((0, 5.4), (6, 1.5), (8, 3.4), (12, 3.4)), seed=3, back=0.5, where=0.3):
    """The transmitter of the menu with its rhythm of long, short and two steps. calls: (bar, gain)."""
    s = piece.clock.beat / 4
    out = piece.zeros()
    for bar, gain in calls:
        add(out, pan(synth.signal_tone([(a * s, l * s) for a, l in rhythm], seed, pitch), where), float(piece.clock(bar)), gain)
    dry = eq(out, ('lp', 2400, 2), ('hp', 400, 2))
    return dry * 0.55 + echo(dry, piece.clock.beat * 0.75, back, 7, 500, 1900)


__all__ = ['repeat', 'voices', 'roots', 'dying', 'running', 'chug', 'tom_run', 'key_track', 'chords', 'line', 'midi']
