#!/usr/bin/env python3
"""Builds the two pixel faces of the UI from the bitmap drawings next to this file.

    python3 build_font.py [output dir]

field-console.woff2       5x7 display cut plus icons, native size 8 px  (use at 16, 24, 32 px)
field-console-text.woff2  2 px stems, native size 13 px                 (use at 13, 26 px)
"""
import sys
from pathlib import Path
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import newTable

HERE = Path(__file__).resolve().parent


def read(path):
    glyphs = {}
    key = None
    for line in path.read_text().splitlines():
        if line.startswith('# ') or not line.strip():
            continue
        if line.startswith(':') and not (key and line == ':' * 0):
            body = line[1:]
            top = 0
            if ' @' in body:
                body, off = body.rsplit(' @', 1)
                top = int(off)
            if body.startswith('U+'):
                parts = body.split()
                key = chr(int(parts[0][2:], 16))
                glyphs[key] = {'rows': [], 'top': top, 'name': parts[1] if len(parts) > 1 else 'multiply'}
            elif body.startswith('space'):
                key = ' '
                glyphs[key] = {'rows': [], 'top': 0, 'name': 'space', 'width': int(body.split()[1])}
            else:
                key = body
                assert len(key) == 1, line
                glyphs[key] = {'rows': [], 'top': top, 'name': 'uni%04X' % ord(key)}
            continue
        glyphs[key]['rows'].append(line)
    return glyphs


def add_spanish(glyphs, style, x_height_row):
    """Letters with accents out of the plain ones, and the turned ? and !."""
    accents = {}
    for line in (HERE / 'accents.txt').read_text().splitlines():
        if line.startswith(style + ' '):
            _, sign, *rows = line.split()
            accents[sign] = rows

    def add(char, rows, top):
        glyphs[char] = {'rows': rows, 'top': top, 'name': 'uni%04X' % ord(char)}

    def drawing(char):
        g = glyphs[char]
        rows = ['.'] * g['top'] + g['rows']
        width = max(len(r) for r in rows)
        return [r.ljust(width, '.') for r in rows]

    for char, base, sign in ('áa´', 'ée´', 'íi´', 'óo´', 'úu´', 'ñn~', 'üu¨', 'ÁA´', 'ÉE´', 'ÍI´', 'ÓO´', 'ÚU´', 'ÑN~', 'ÜU¨'):
        rows = drawing(base)
        accent = accents['´i' if base == 'i' else sign]
        if base == 'i':
            # Without its dot, under the middle of the accent.
            rows = [''.join(r).rjust(len(accent[1].rstrip('.')), '.') for r in rows]
            rows[:x_height_row] = ['.'] * x_height_row
        first = next(i for i, r in enumerate(rows) if r.strip('.'))
        if base.isupper():
            # One of two equal rows goes, so that the accent does not stand out of the line.
            twin = next(i for i in range(first + 1, len(rows)) if rows[i] == rows[i - 1])
            rows = rows[:first] + ['.'] + rows[first:twin] + rows[twin + 1:]
            first += 1
            if base == 'I':
                accent = [r[1:] for r in accent] if len(rows[first]) < len(accent[0]) - 1 else accent
        add(char, accent + rows[first - 1:], first - 3)
    for char, base in ('¿?', '¡!'):
        rows = [r for r in drawing(base)]
        while not rows[0].strip('.'):
            rows.pop(0)
        while not rows[-1].strip('.'):
            rows.pop()
        add(char, [r[::-1] for r in reversed(rows)], x_height_row)


def trace(cells):
    """Outline loops of a set of (x, y) cells, y up, filled area on the right hand side."""
    edges = {}
    def add(a, b):
        edges.setdefault(a, []).append(b)
    for x, y in cells:
        if (x, y + 1) not in cells:
            add((x, y + 1), (x + 1, y + 1))
        if (x + 1, y) not in cells:
            add((x + 1, y + 1), (x + 1, y))
        if (x, y - 1) not in cells:
            add((x + 1, y), (x, y))
        if (x - 1, y) not in cells:
            add((x, y), (x, y + 1))
    loops = []
    while edges:
        start = min(edges)
        loop = [start]
        prev, cur = None, start
        while True:
            options = edges[cur]
            if len(options) == 1 or prev is None:
                nxt = options.pop(0)
            else:
                # Two cells touch at a corner: turn right so each keeps its own outline.
                dx, dy = cur[0] - prev[0], cur[1] - prev[1]
                right = (cur[0] + dy, cur[1] - dx)
                nxt = right if right in options else options[0]
                options.remove(nxt)
            if not edges[cur]:
                del edges[cur]
            prev, cur = cur, nxt
            if cur == start:
                break
            loop.append(cur)
        slim = [p for i, p in enumerate(loop)
                if not ((loop[i - 1][0] == p[0] == loop[(i + 1) % len(loop)][0]) or (loop[i - 1][1] == p[1] == loop[(i + 1) % len(loop)][1]))]
        loops.append(slim)
    return loops


def build(family, sources, cap_rows, em_px, ascent_px, descent_px, unit, out):
    glyphs = {}
    for src in sources:
        glyphs.update(read(HERE / src))
    add_spanish(glyphs, 'display' if cap_rows == 7 else 'text', 2 if cap_rows == 7 else 3)
    order = ['.notdef']
    cmap, drawn, metrics = {}, {}, {}
    pen = TTGlyphPen(None)
    pen.moveTo((0, 0)); pen.lineTo((0, cap_rows * unit)); pen.lineTo((4 * unit, cap_rows * unit)); pen.lineTo((4 * unit, 0)); pen.closePath()
    pen.moveTo((unit, unit)); pen.lineTo((3 * unit, unit)); pen.lineTo((3 * unit, (cap_rows - 1) * unit)); pen.lineTo((unit, (cap_rows - 1) * unit)); pen.closePath()
    drawn['.notdef'] = pen.glyph()
    metrics['.notdef'] = (5 * unit, 0)
    for char, g in sorted(glyphs.items()):
        rows = [r for r in g['rows']]
        width = g.get('width') or max((len(r) for r in rows if r != '.' or set(r) != {'.'}), default=1)
        width = g.get('width') or max(len(r.rstrip('.')) if r.strip('.') else 0 for r in rows)
        cells = set()
        for i, row in enumerate(rows):
            for x, c in enumerate(row):
                if c == '#':
                    cells.add((x, cap_rows - 1 - i - g['top']))
        pen = TTGlyphPen(None)
        for loop in trace(cells):
            pen.moveTo(tuple(v * unit for v in loop[0]))
            for p in loop[1:]:
                pen.lineTo(tuple(v * unit for v in p))
            pen.closePath()
        name = g['name']
        order.append(name)
        cmap[ord(char)] = name
        drawn[name] = pen.glyph()
        metrics[name] = ((width + (0 if char == ' ' else 1)) * unit, 0)
    cmap[0xA0] = 'space'
    fb = FontBuilder(em_px * unit, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(drawn)
    for name in order:
        metrics[name] = (metrics[name][0], getattr(drawn[name], 'xMin', 0) or 0)
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=ascent_px * unit, descent=-descent_px * unit)
    fb.setupNameTable({
        'familyName': family, 'styleName': 'Regular', 'uniqueFontIdentifier': family + ' 1.0', 'fullName': family, 'psName': family.replace(' ', ''), 'version': 'Version 1.000',
        'description': 'Original bitmap design drawn for the ts-redalert2 interface.',
    })
    fb.setupOS2(sTypoAscender=ascent_px * unit, sTypoDescender=-descent_px * unit, sTypoLineGap=0, usWinAscent=ascent_px * unit, usWinDescent=descent_px * unit,
                sxHeight=5 * unit if cap_rows == 7 else 7 * unit, sCapHeight=(7 if cap_rows == 7 else 9) * unit, achVendID='RA2T', fsType=0)
    fb.setupPost(keepGlyphNames=False)
    gasp = newTable('gasp')
    gasp.gaspRange = {0xFFFF: 0x000F}
    fb.font['gasp'] = gasp
    fb.font.flavor = 'woff2'
    fb.font.recalcTimestamp = False
    fb.font['head'].created = fb.font['head'].modified = 3850000000
    fb.save(out)
    print(out, len(order), 'glyphs', Path(out).stat().st_size, 'bytes')


if __name__ == '__main__':
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE
    build('Field Console', ['display.txt', 'spanish-display.txt', 'icons.txt'], 7, 8, 8, 2, 128, out / 'field-console.woff2')
    build('Field Console Text', ['text.txt', 'spanish-text.txt'], 10, 13, 10, 3, 80, out / 'field-console-text.woff2')
