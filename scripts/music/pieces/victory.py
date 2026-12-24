"""Victory. The tune of the menu in major: C, later D, 108 beats a minute, broad at the end.

Bars: 0 roll, 1 fanfare, 5 tune on horns and strings with drums, 13 bridge, 17 tune with choir, guitars and bells a tone higher, 25 the long way home, 28 last chord.
"""
import drums
import synth
from arrange import chords, chug, line, repeat, roots, running, tom_run, voices
from core import Clock, moved, pan, rng
from drums import roll
from score import Piece, low_line, strokes_of
from notation import riff

BPM, ROOT = 108, 36
BARS = 31
PARTS = [(0, 1), (1, 5), (5, 13), (13, 17), (17, 25), (25, 28), (28, 31)]

FANFARE = "C5:4! G4:2' G4:2' C5:2' D5:2' E5:4! | F5:6! E5:2 D5:4 G4:4 | E5:4! C5:2' C5:2' E5:2' F5:2' G5:4! | A5:8! G5:8!"
UNDER_FANFARE = 'C:16 | F:8 G:8 | C:8 Am:8 | F:8 G:8'
TUNE = "C5:6 D5:2 C5:4 G4:4 | A4:8 G4:8 | C5:6 D5:2 E5:4 F5:4 | G5:12 F5:4 | A5:6 G5:2 F5:4 D5:4 | E5:8 C5:8 | D5:6 C5:2 B4:4 D5:4 | C5:16"
UNDER = 'C:16 | F:8 C:8 | C:8 Am:4 F:4 | G:16 | F:8 Dm:8 | C:8 Am:8 | Dm:8 G:8 | C:16'
BRIDGE = "C5:6 B4:2 A4:8 | A4:6 G4:2 F4:8 | G4:6 A4:2 B4:4 D5:4 | C#5:8 E5:8"
UNDER_BRIDGE = 'Am:16 | F:16 | Em:16 | A7:16'
# In D: the last bar of the tune turns away, and two chords from outside bring it home.
HOME = "G5:6 F#5:2 E5:8 | F5:8 G5:8 | A5:8 F#5:4 E5:4"
UNDER_HOME = 'G:8 A:8 | Bb:8 C:8 | D:8 A:8'


def compose():
    clock = Clock(BPM, slower=[(0, 1), (24, 1), (26, 0.9), (28, 0.74), (31, 0.7)])
    p = Piece('victory', clock, BARS, tail=1.6)
    r = rng('victory')
    up = lambda notes: moved(notes, tones=2)
    second = [(b, l, (n + 2) % 12, k) for b, l, n, k in chords(UNDER, 17)]
    second = [c for c in second if c[0] < 24] + chords('Bm:16', 24) + chords(UNDER_HOME, 25)
    first = chords(UNDER_FANFARE, 1) + chords(UNDER, 5) + chords(UNDER_BRIDGE, 13)
    final = chords('D:32', 28)
    everything = first + second + final

    # ---- drums
    march = 'X.xxX.xxX.xxX.xx X.xxX.xxX.xXxxxx'
    field = roll(0.05, float(clock(1)) - 0.03, 0.15, 0.95, r, 22) + repeat(march, clock, 1, 13, 0.8) + repeat('X.......x.x.X...', clock, 13, 16, 0.6) + roll(float(clock(16)), float(clock(17)) - 0.03, 0.15, 1.0, r, 22) + repeat(march, clock, 17, 28, 0.9, last='X.xxX.xxX.X.X.X.')
    p.hits('field', 'field', field + [(float(clock(28)), 1.0), (float(clock(29, 8)), 0.8), (float(clock(29, 12)), 1.0)], -23.5, loose=0.004)
    big = repeat('X.......X.......', clock, 1, 17, 0.85) + repeat('X.....x.X.....x.', clock, 17, 25, 1.0) + repeat('X...X...X...X...', clock, 25, 28, 1.0) + [(float(clock(28)), 1.0), (float(clock(29, 12)), 1.0)]
    p.hits('big', 'big', big, -21, maker=dict(base=62))
    p.hits('kick', 'kick', repeat('X...X...X...X...', clock, 17, 25) + repeat('X...X...X...X...', clock, 25, 28), -22)
    p.hits('snare', 'snare', repeat('....X.......X...', clock, 17, 28, last='....X...X...X.XX'), -21.5)
    kettle = roll(0.05, float(clock(1)) - 0.05, 0.2, 0.8, r, 15) + [(float(clock(b, s)), 0.9) for b in range(1, 13) for s in (0, 8)] + roll(float(clock(16)), float(clock(17)) - 0.05, 0.2, 0.9, r, 15)
    p.hits('kettle', 'kettle', kettle, -25, maker=dict(base=65.4), where=-0.2)
    low_kettle = [(float(clock(b)), 0.9) for b in range(17, 28)] + roll(float(clock(27)), float(clock(28)) - 0.05, 0.3, 0.8, r, 15) + [(float(clock(28)), 1.0)] + roll(float(clock(28, 8)), float(clock(29, 12)) - 0.02, 0.2, 1.0, r, 15) + [(float(clock(29, 12)), 1.0)]
    p.hits('kettle in d', 'kettle', low_kettle, -24.5, maker=dict(base=73.4), where=-0.2)
    p.hits('crash', 'crash', [(float(clock(b)), s) for b, s in ((1, 1), (3, 0.7), (5, 0.9), (9, 0.7), (13, 0.6), (17, 1), (19, 0.6), (21, 0.9), (23, 0.6), (25, 1), (26, 0.8), (27, 0.8), (28, 1), (29.75, 1))], -23.5, where=0.3)
    p.kit_toms(tom_run(clock, 12, '0011 2233') + tom_run(clock, 20, '0011 2233') + tom_run(clock, 27, '01 12 2333'), -21)
    p.bells('tubes', drums.tube_bell, [(b, n, 0.9) for b, n in ((17, 74), (18, 71), (19, 74), (20, 69), (21, 71), (22, 74), (23, 69), (24, 74), (25, 71), (25.5, 69), (26, 70), (26.5, 72), (27, 74), (27.5, 73), (28, 74), (29.75, 74))], -24, where=0.3, wide=0.3)
    p.bells('tower', drums.tower_bell, [(17, 50, 0.8), (21, 50, 0.7), (25, 50, 0.7), (28, 50, 1.0)], -28, where=-0.3, wide=0.0)

    # ---- brass, strings, choir
    force = [(0, 0.5), (1, 0.85), (5, 0.7), (13, 0.6), (16.9, 0.85), (17, 0.9), (25, 1.0), (31, 1.0)]
    chord = lambda n: [(28, 1.6, n, ''), (29.75, 1.0, n, '!')]
    p.brass('trumpets', line(FANFARE, 1), [(1, 0.9)], -20.5, name='fanfare')
    p.brass('trumpets', up(line(TUNE, 17))[:-1] + [(24, 1, 74, '')] + line(HOME, 25) + chord(78), force, -19)
    p.brass('horns', moved(line(FANFARE, 1), tones=-12) + moved(line(TUNE, 5), tones=-12) + moved(line(BRIDGE, 13), tones=-12) + moved(up(line(TUNE, 17)), tones=-12) + moved(line(HOME, 25), tones=-12) + chord(66), force, -21.5)
    p.brass('trombones', [(b, l, n, '!' if b < 5 else '') for b, l, n, _ in roots(first + second, 40)] + chord(50), force, -23)
    p.brass('tuba', roots(first + second, 28) + chord(38), force, -26)
    fast = running([c for c in everything if c[0] < 28], 55, '3 2 1 2')
    p.strings('violins', running(chords(UNDER_FANFARE, 1), 67, '0 1 2 3') + line(TUNE, 5) + line(BRIDGE, 13) + moved(up(line(TUNE, 17)), tones=12) + moved(line(HOME, 25), tones=12) + chord(86), force, -23)
    p.strings('seconds', running(chords(UNDER_FANFARE, 1), 62, '2 3 1 2') + voices(first, 3, 55, 72)[2][8:] + running(second, 67, '0 2 1 2') + chord(78), force, -27)
    p.strings('violas', fast + chord(69), force, -27)
    p.strings('celli', running(first, 43, '0 . 0 0 0 . 0 0') + running(second, 43, '0 0 0 0') + chord(50), force, -25)
    p.strings('basses', roots(first + second, 28) + chord(38), force, -26.5, name='contrabasses')
    _, middle, high = voices(second, 3, 54, 71)
    p.choir('choir', {'sopranos': (up(line(TUNE, 17))[:-1] + [(24, 1, 74, '')] + line(HOME, 25) + chord(78), 'aoeaoaea'), 'altos': (high + chord(69), 'aoeaoaea'), 'tenors': (middle + chord(66), 'aoeaoaea'), 'basses': (roots(second, 40) + chord(50), 'aoeaoaea')},
            [(17, 0.85), (25, 1.0), (31, 1.0)], -19)
    p.choir('men', {'tenors': (moved(line(BRIDGE, 13), tones=-12), 'o'), 'basses': (roots(chords(UNDER_BRIDGE, 13), 40), 'o')}, [(13, 0.5), (17, 0.8)], -24)

    # ---- guitars
    text, at = chug(second, 'r+ - r r r+ - r r r+ - r r r+ - r r', ROOT)
    main = strokes_of(riff(text, clock, at, ROOT), [(float(clock(28)), float(clock(29.6) - clock(28)), [38, 45, 50], 'open', 1.1), (float(clock(29.75)), 2.2, [38, 45, 50], 'open', 1.1)])
    p.guitars(main, ROOT, -20)
    p.bass(strokes_of([(float(clock(b)), float(clock(b + l) - clock(b)) * 0.95, [n], 'open', 0.85) for b, l, n, _ in roots(first, 24)], low_line(main)), ROOT - 12, -22, growl=0.6)

    take = drums.crash(rng('back'), 0.9)
    p.lead_in('backwards', [(b, 1.0, lambda: pan(synth.backwards(take, 1.6), 0)) for b in (1, 17, 28)], -24)
    p.lead_in('risers', [(17, 0.8, lambda: synth.riser(4.4, 161, 300, 9000))], -27)
    p.placed('impacts', [(b, g, lambda: synth.impact(162)) for b, g in ((1, 0.8), (17, 0.9), (28, 0.8), (29.75, 1.0))], -22, bus='drums', hall=-12)
    return p


MASTER = dict(ride=[(0, 0), (1, 0), (5, -0.5), (13, -1), (16.9, 0), (17, 0), (31, 0)])
ABOUT = '主菜单的主题换成大调：开场号角、军鼓、合唱、钟声，升高一个全音，宽广地收尾。C 大调转 D 大调，每分钟 108 拍，有结尾不循环。'
SETTINGS = dict(id='victory', title=dict(zh='凯旋', en='Triumph', es='Triunfo'), use=['victory'])
