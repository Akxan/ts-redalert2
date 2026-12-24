"""Slow heavy march. B minor, 96 beats a minute.

Every beat is a foot on the ground. Bars: 0 engines, 4 first blows, 12 riff, 28 tune of the low brass over a floor that leans on the flat fifth, 44 only iron
and boots, 52 the riff comes back from one side, 60 the climb with choir, 76 riff with stops, 80 = 4.
"""
import drums
import synth
from arrange import chords, chug, line, repeat, roots, running, tom_run, voices
from core import Clock, moved, pan, rng
from drums import roll
from notation import figure, riff
from score import Piece, low_line, strokes_of

BPM, ROOT = 96, 35
BACK, ROUND = 4, 76
LOOP = (6, 82)
BARS = 83
PARTS = [(0, 4), (4, 12), (12, 20), (20, 28), (28, 36), (36, 44), (44, 52), (52, 60), (60, 68), (68, 76), (76, 80), (80, 82)]

RIFF = ("0+ - - - 0 0 . 0 0+ - - - 0 0 1+ - | 0+ - - - 0 0 . 0 6+ - - - 5+ - 3+ - | 0+ - - - 0 0 . 0 0+ - - - 0 0 1+ - | 3+ - - - 3 3 . 3 1+ - - - 1 1 3+ -")
TURN = ("0+ - - - 0 0 . 0 0+ - - - 0 0 1+ - | 0+ - - - 0 0 . 0 6+ - - - 5+ - 3+ - | 1+ - - - 1 1 . 1 3+ - - - 3 3 . 3 | 6+ - - 6 6 . 7+ - - 7 7 . 10c 10c 11c 11c")
HITS = "0/ - - - - - - - . . . . . . 1+ - | 0+ - - - - - - - . . . . . . . . | 0/ - - - - - - - . . . . 3+ - 1+ - | 0+ - - - - - - - . . . . x x x x"
TAG = "0+ - - - . . . 0 0+ - - - . . 1+ - | 0+ - - - . . . . 6+ - 5+ - 3+ - 1+ - | 0+ - - - . . . 0 0+ - - - . . 1+ - | 0/ - - - - - - - - - - - . . . ."
WITH_RIFF = ('0> 0 0 0 0> 0 0 0 0> 0 0 0 0> 0 1 1 | 0> 0 0 0 0> 0 0 0 6> 6 6 6 5> 5 3 3 |'
             '0> 0 0 0 0> 0 0 0 0> 0 0 0 0> 0 1 1 | 3> 3 3 3 3> 3 3 3 1> 1 1 1 1> 1 3 3')
TUNE = "B3:12 C4:2 D4:2 | C4:8 B3:4 A3:4 | B3:12 F#3:4 | G3:16 | B3:8 D4:4 E4:4 | F4:8 E4:4 D4:4 | C4:8 E4:4 D4:4 | B3:16"
UNDER_TUNE = 'Bm:16 | C:8 Am:8 | Bm:16 | G:16 | Bm:8 Em:8 | F:16 | C:16 | Bm:16'
CLIMB = "B4:4 D5:8 B4:4 | C#5:12 A4:4 | D5:8 F#5:8 | F#5:12 E5:4 | D5:4 B4:8 D5:4 | E5:8 G5:8 | F#5:12 E5:4 | C#5:8 A#4:8"
UNDER_CLIMB = 'G:16 | A:16 | Bm:16 | F#m:16 | G:16 | Em:16 | F#:16 | F#7:16'


def compose():
    clock = Clock(BPM)
    p = Piece('battle_march', clock, BARS)
    r = rng('march')
    tune, climb, climb2 = chords(UNDER_TUNE, 28) + chords(UNDER_TUNE, 36), chords(UNDER_CLIMB, 60), chords(UNDER_CLIMB, 68)

    # ---- iron and boots
    p.sound('hall', lambda: synth.machine_hall(p.n, 51, clock.beat * 2, 61.7), -30, ride=p.curve([(0, -4), (3, 0), (12, -8), (28, -60), (43, -60), (45, 2), (52, 0), (60, -60), (79, -60), (80.2, 0), (83, 0)]), works=-8)
    steps = [float(clock(b, s)) for b in [*range(0, 28), *range(44, 60), *range(76, 83)] for s in (0, 4, 8, 12)]
    p.sound('boots', lambda: synth.fit(synth.boots(steps, 52, 40), p.n), -28, steps, ride=p.curve([(0, -12), (4, 0), (12, -4), (43, -4), (44, 2), (52, -2), (76, -2), (80, 0)]), works=-8, hall=-14)
    p.sound('drone', lambda: synth.drone(p.n, [23, 35, 42], 53, 230), -29, ride=p.curve([(0, -20), (1, 0), (12, -5), (20, -60), (43, -60), (44.5, 0), (58, -4), (60, -60), (79, -60), (80.5, 0), (83, 0)]), works=-14)

    big = repeat('X...o...x...o...', clock, 1, 4, 0.7) + repeat('X...x...X...x.x. X...x...X..xx.x.', clock, 4, 12, (0.75, 0.9))
    big += repeat('X...o...X...o.o.', clock, 12, 44, 0.85) + repeat('X..xX..xX..xX.xx X..xX..xX.xxXxxx', clock, 44, 52, (0.85, 1.0)) + repeat('X...o...X...o...', clock, 52, 60, 0.8)
    big += repeat('X.....x.X...x...', clock, 60, 76, 1.0, last='X...X...X.X.XXXX') + repeat('X.......X.....x. X.......X...X...', clock, 76, 80, 1.0) + repeat('X...x...X...x.x. X...x...X..xx.x.', clock, 80, 83, 0.75)
    p.hits('big', 'big', big, -20.5, maker=dict(base=62))

    field = repeat('x.oox.oox.ooxoxo x.oox.oox.xoxxxx', clock, 4, 12, (0.4, 0.75)) + repeat('x.oox.oox.ooxoxo x.oox.oox.xoxxxx', clock, 20, 28, 0.7)
    field += repeat('x.oox.oox.ooxoxo x.oox.oox.xoxxxx', clock, 36, 44, 0.7) + repeat('X.oox.ooX.ooxoxo X.oox.ooXxxoxxxx', clock, 48, 52, 0.85) + repeat('x.oox.oox.ooxoxo', clock, 80, 83, 0.4)
    field += roll(float(clock(11, 8)), float(clock(12)) - 0.03, 0.2, 0.9, r) + roll(float(clock(58)), float(clock(60)) - 0.03, 0.08, 1.0, r, 25, 2)
    p.hits('field', 'field', field, -25, loose=0.004)

    kick = repeat('X.....x.X...x.x. X.....x.X..xx.x.', clock, 12, 28) + repeat('X...x.x.X...x.xx X...x.x.X..xx.xx', clock, 28, 44) + repeat('X...X...X...X...', clock, 56, 60, (0.6, 1.0), last='X.X.X.X.XXXXXXXX')
    kick += repeat('X.xxX.xxX.xxX.xx X.xxX.xxX.xxXxxx', clock, 60, 76) + repeat('X......xX.....X. X.......X.X.X.X.', clock, 76, 80, last='X...............')
    snare = repeat('....X..g....X..g ....X..g..g.X.xg', clock, 12, 28) + repeat('....X..g.g..X..g', clock, 28, 44) + repeat('....X.......X...', clock, 60, 76, last='....X...X.X.XXXX')
    snare += repeat('........X....... ....X...X.X.X.XX', clock, 76, 80, last='X...............')
    p.hits('kick', 'kick', kick, -21)
    p.hits('snare', 'snare', snare, -19.5, late=0.004)
    p.hits('hat', 'hat', repeat('x...x...x...x...', clock, 12, 28, 0.8), -33, where=-0.35)
    p.hits('china', 'china', repeat('x...x...x...x...', clock, 36, 44, 0.75) + repeat('x...x...x...x...', clock, 60, 76, 0.85), -30, where=0.5)
    p.hits('crash', 'crash', [(float(clock(b)), s) for b, s in ((4, 0.5), (12, 1), (16, 0.7), (20, 0.9), (24, 0.7), (28, 1), (32, 0.7), (36, 1), (40, 0.8), (44, 0.9), (60, 1), (62, 0.7), (64, 0.9), (66, 0.7), (68, 1),
                                                               (70, 0.7), (72, 0.9), (74, 0.8), (76, 1), (78, 0.8), (79, 0.9))], -24, where=0.3)
    toms = tom_run(clock, 19, '0011 2233') + tom_run(clock, 27, '00112233 2233') + tom_run(clock, 35, '01 23 23') + tom_run(clock, 43, '0101 1212 2323') + tom_run(clock, 67, '0011 2233')
    p.kit_toms(toms, -20)

    p.hits('clank', 'clank', repeat('....X.......X...', clock, 12, 44, 0.85) + repeat('..x.X..x..x.X.x. ..x.X..x.xx.X.xx', clock, 44, 60, 0.95) + repeat('....X.......X...', clock, 60, 76), -26, where=-0.35)
    p.hits('anvil', 'anvil', repeat('X.......x..x....', clock, 28, 44, 0.7) + repeat('X..x..x.X..x..x.', clock, 44, 60, (0.7, 0.9)) + repeat('X...x...x...x...', clock, 60, 76, 0.8), -29, where=0.45)
    p.hits('chain', 'chain', [(float(clock(b)), 0.9) for b in (4.5, 8.5, 45.5, 47.5, 49.5, 51.5, 80.5)], -31, where=0.6)
    p.hits('kettle', 'kettle', [(float(clock(b, s)), 0.9) for b in range(60, 76, 2) for s in (0, 12)] + roll(float(clock(75, 8)), float(clock(76)) - 0.05, 0.3, 1, r, 15), -25, maker=dict(base=61.74), where=-0.2)

    # ---- guitars
    under_tune, at_tune = chug(tune, 'r+ - - - r r . r r+ - - - r r . r', ROOT)
    under_climb, at_climb = chug(climb + climb2, 'r+ - r r r+ - r r r+ - r r r+ - r r', ROOT, high=10)
    main = strokes_of(riff(HITS, clock, 4, ROOT), riff(HITS, clock, 8, ROOT), riff(RIFF, clock, 12, ROOT), riff(TURN, clock, 16, ROOT), riff(RIFF, clock, 20, ROOT), riff(TURN, clock, 24, ROOT),
                      riff(under_tune, clock, at_tune, ROOT), riff(RIFF, clock, 56, ROOT), riff(under_climb, clock, at_climb, ROOT), riff(TAG, clock, 76, ROOT), riff(HITS, clock, 80, ROOT))
    main = [s for s in main if s[0] < float(clock(83)) - 0.05]
    p.guitars(main, ROOT, -17.5)
    p.bass(low_line(strokes_of(main, riff(RIFF, clock, 52, ROOT))), ROOT - 12, -19)
    p.lead(riff(RIFF, clock, 52, ROOT), ROOT, -24, name='oneside', tone='steel', where=-0.85, bands=(('hp', 250, 2), ('lp', 3200, 2)), hall=None)
    p.sequence(figure('0> . 0 0 0> . 0 0 0> . 0 0 0> . 0 1', 20, ROOT, times=8) + figure('0> 0 0 0 0> 0 0 0 0> 0 0 0 0> 0 1 0', 44, ROOT, times=8) + figure(WITH_RIFF, 52, ROOT, times=2)
               + [(b, l, n, 0.9 if m == '!' else 0.6) for b, l, n, m in running(climb + climb2, 35, '0 0 3 0')], -27,
               [(20, 180), (28, 260), (44, 90), (52, 200), (60, 520), (76, 420)], 54, sub=0.35)

    # ---- people
    tune_line = line(TUNE, 28) + line(TUNE, 36)
    force = [(4, 0.4), (12, 0.6), (28, 0.8), (36, 0.85), (52, 0.4), (60, 0.95), (76, 1.0), (80, 0.4)]
    stabs = "B2:3' r:9 C3:4! | B2:3' r:5 F3:4! E3:2! D3:2! | B2:3' r:9 C3:4! | D3:8! C3:8!"
    p.brass('trombones', line(stabs, 20) + line(stabs, 24) + moved(tune_line, tones=0) + roots(climb + climb2, 43, ''), force, -22)
    p.brass('horns', tune_line + moved(line(CLIMB, 60) + line(CLIMB, 68), tones=-12), force, -21.5)
    p.brass('tuba', line("B1:12> r:4 | r:16 | B1:12> r:4 | r:16", 4) + roots(tune, 28) + roots(climb + climb2, 28), force, -25)
    p.brass('trumpets', line(CLIMB, 68), [(68, 0.9), (76, 1.0)], -22)
    p.choir('men', {'tenors': (line(TUNE, 36), 'oaoe'), 'basses': (line(stabs, 20) + line(stabs, 24) + moved(line(TUNE, 36), tones=-12), 'oaoe')}, [(20, 0.8), (28, 0.8), (36, 0.75), (44, 0.9)], -20.5)
    _, middle, high = voices(climb + climb2, 3, 50, 69)
    p.choir('choir', {'sopranos': (line(CLIMB, 60) + line(CLIMB, 68), 'aoaeoaea'), 'altos': (high, 'aoaeoaea'), 'tenors': (middle, 'aoaeoaea'), 'basses': (roots(climb + climb2, 40), 'aoaeoaea')},
            [(60, 0.8), (68, 0.95), (76, 1.0)], -19)
    p.strings('celli', running(tune, 47, '0 . 0 0 0 . 0 0') + running(climb + climb2, 47, '0 0 0 0') + line("B2:16< | B2:16> | B2:16< | D3:8 C3:8>", 52), force, -26)
    p.strings('basses', roots(climb + climb2, 28) + line("B1:16< | B1:16> | B1:16< | D2:8 C2:8>", 52), force, -27, name='contrabasses')
    p.strings('violas', running(tune[8:], 59, '3 2 1 2') + running(climb + climb2, 59, '3 2 1 2'), force, -29)
    p.strings('violins', line("F#5:16~ | F#5:16~ | G5:16~ | G5:16~ | A5:16~ | A5:16~ | A#5:16~ | A#5:16~", 52) + moved(line(TUNE, 36), tones=24) + moved(line(CLIMB, 60) + line(CLIMB, 68), tones=12),
              [(36, 0.6), (44, 0.7), (52, 0.2), (59.9, 0.8), (60, 0.85), (76, 1.0)], -26)
    p.shouts([15.75, 19.75, 45.75, 47.75, 49.75, 51.75, 59.75], -20)

    take = drums.crash(rng('back'), 0.9)
    p.lead_in('risers', [(12, 0.6, lambda: synth.riser(5, 55, 250, 5000)), (60, 1.0, lambda: synth.riser(10, 56, 200, 9000, 2.6, tone='B2'))], -26)
    p.lead_in('backwards', [(b, 1.0, lambda: pan(synth.backwards(take, 1.6), 0)) for b in (12, 28, 36, 60, 68)], -25)
    p.placed('impacts', [(4, 0.8, lambda: synth.impact(57)), (12, 0.9, lambda: synth.impact(58)), (44, 1.0, lambda: synth.impact(59)), (60, 1.0, lambda: synth.impact(60)), (76, 0.8, lambda: synth.impact(61)), (80, 0.8, lambda: synth.impact(57))],
             -21, bus='drums', hall=-12)
    return p


MASTER = dict(ride=[(0, 1), (4, 1.5), (12, 1), (28, 0), (44, 0), (52, 0), (60, -0.5), (76, 0), (80, 1.5), (83, 1.5)])
ABOUT = '沉重的慢速行军，每一拍都像靴子落地：低音铜管的主题、铁砧、男声合唱，最后全体压上。B 小调，每分钟 96 拍。'
SETTINGS = dict(id='battle-march', title=dict(zh='钢铁行军', en='Iron Column', es='Columna de acero'), use=['battle'])
