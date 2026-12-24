"""How music is written down here.

Guitar riffs are cells of equal length, one token each, counted in half tones above the lowest string:
  .  silence      -  goes on      x  dead stroke
  3  palm mute    3c palm-muted power chord    3+ power chord that rings    3o single tone that rings
  3/ power chord that slides in    3~ single tone with vibrato    3s single tone that slides in    3t single tone, picked up and down
An ! after a token means harder. Bars are parted by |.
"""
import re

TOKEN = re.compile(r'(-?\d+)([c+o/~st]?)(!?)')
STYLE = {'': 'mute', 'c': 'mute', '+': 'open', 'o': 'open', '/': 'slide', '~': 'tremor', 's': 'slide', 't': 'saw'}


def riff(text, clock, bar, root, steps=16, power=(0, 7, 12)):
    """Strokes for guitar.pluck, and the number of bars."""
    cells = []
    bars = [b.split() for b in text.split('|')]
    for k, cells_of_bar in enumerate(bars):
        if len(cells_of_bar) != steps:
            raise ValueError(f'{len(cells_of_bar)} cells in bar {k}: {" ".join(cells_of_bar)}')
        cells += cells_of_bar
    out = []
    for i, cell in enumerate(cells):
        if cell in '.-':
            continue
        length = 1
        while i + length < len(cells) and cells[i + length] == '-':
            length += 1
        at, end = float(clock(bar, i, steps)), float(clock(bar, i + length, steps))
        beat = i % steps in (0, steps // 2) and 1.0 or i % (steps // 4) == 0 and 0.95 or 0.86
        if cell == 'x':
            out.append((at, (end - at) * 0.7, [root], 'dead', 0.8))
            continue
        tone, kind, hard = TOKEN.fullmatch(cell).groups()
        tone = root + int(tone)
        chord = [tone + p for p in power] if kind in ('c', '+', '/') else [tone]
        full = 0.93 if kind in ('', 'c') else 0.97
        out.append((at, (end - at) * full, chord, STYLE[kind], beat * (1.12 if hard else 1.0) * (1.0 if kind in ('', 'c', 't') else 1.05)))
    return out


def low_line(strokes, down=12):
    """What the bass plays along: the lowest tone of every stroke, an octave deeper."""
    return [(at, length, [min(chord) - down], 'open' if style != 'dead' else 'dead', strength) for at, length, chord, style, strength in strokes]


def chords(text, bar, steps=16):
    """'Cm:16 Ab:8 G:8' -> [(bar, length, root 0-11, kind)]"""
    from core import STEPS
    out, at = [], 0
    for token in text.replace('|', ' ').split():
        name, length = token.split(':')
        letter, sign, kind = re.fullmatch(r'([A-G])([#b]?)(.*)', name).groups()
        out.append((bar + at / steps, int(length) / steps, (STEPS[letter] + (sign == '#') - (sign == 'b')) % 12, kind))
        at += int(length)
    return out


def figure(text, bar, root, steps=16, times=1):
    """Short tones for strings or machines: numbers are half tones above root, . is silence, > after a number is an accent.
    -> [(bar, length, midi, strength)]"""
    out = []
    cells = text.replace('|', ' ').split()
    for k in range(times):
        for i, cell in enumerate(cells):
            if cell == '.':
                continue
            hard = cell.endswith('>')
            out.append((bar + (k * len(cells) + i) / steps, 1 / steps, root + int(cell.rstrip('>')), 1.0 if hard else 0.68))
    return out
