"""Winter line. F sharp minor, 100 beats a minute, the beat half as fast.

Four bells over snow, and under them something very heavy. Bars: 0 bells and icy wind, 4 the beat, 12 tune of the cellos, 20 violins and women, 28 middle part
in motion, 36 nobody but a horn, 44 the column comes, 52 tune with everything, 60 middle part with everything, 68 what is left, 76 bells and beat, 80 = 4.
"""
import drums
import synth
from arrange import chords, chug, line, repeat, roots, running, tom_run, voices
from core import Clock, moved, pan, rng
from drums import roll
from notation import figure, riff
from score import Piece, low_line

BPM, ROOT = 100, 35
BACK, ROUND = 4, 76
LOOP = (6, 82)
BARS = 82.6
PARTS = [(0, 4), (4, 12), (12, 20), (20, 28), (28, 36), (36, 44), (44, 52), (52, 60), (60, 68), (68, 76), (76, 80), (80, 82)]

BELLS = "F#5:6 A5:2 C#6:8 | B5:6 A5:2 F#5:8 | F#5:6 A5:2 E6:8 | C#6:6 B5:2 C#6:8"
TUNE = "C#5:12 B4:4 | A4:8 F#4:8 | E5:12 D5:4 | C#5:8 B4:8 | A4:12 B4:4 | C#5:8 D5:8 | F#5:8 D5:8 | E#5:16"
CLOSE = "C#5:12 B4:4 | A4:8 F#4:8 | E5:12 D5:4 | C#5:8 B4:8 | A4:12 B4:4 | C#5:8 D5:8 | F#5:4 E5:4 D5:4 B4:4 | C#5:16"
UNDER = 'F#m:16 | D:16 | A:16 | E:16 | F#m:16 | Dmaj7:16 | Bm:16 | C#:16'
SECOND = "F#5:6 E5:2 D5:8 | G#5:6 F#5:2 E5:8 | A5:6 G#5:2 F#5:8 | E5:8 C#5:8 | F#5:6 E5:2 D5:4 F#5:4 | G#5:8 B5:8 | G#5:6 F#5:2 E#5:8 | G#5:16"
UNDER_SECOND = 'D:16 | E:16 | F#m:16 | A:16 | D:16 | E:16 | C#:16 | C#7:16'
LONELY = "F#4:12 E4:4 | D4:8 C#4:8 | A3:16 | r:16 | F#4:8 G#4:4 A4:4 | B4:12 A4:4 | G#4:16> | r:16"
UNDER_LONELY = 'F#m:16 | D:8 A:8 | A:16 | A:16 | D:16 | Bm:16 | C#:16 | C#7:16'
COUNTER = "F#3:8 A3:8 | F#3:4 A3:4 D4:8 | C#4:8 A3:8 | G#3:4 B3:4 E4:8 | F#3:8 C#4:8 | A3:4 D4:4 F#4:8 | D4:4 F#4:4 B3:8 | C#4:4 G#3:4 E#4:8"


def ringing(text, bar, strength=0.8, up=0):
    """A line as strokes on bells: (bar, midi, strength)."""
    return [(b, n + up, strength * (1.0 if round(b * 16) % 16 == 0 else 0.8)) for b, _, n, _ in line(text, bar)]


def compose():
    clock = Clock(BPM)
    p = Piece('battle_winter', clock, BARS)
    r = rng('winter')
    tune = {a: chords(UNDER, a) for a in (12, 20, 52, 68)}
    second = {a: chords(UNDER_SECOND, a) for a in (28, 60)}
    lonely = chords(UNDER_LONELY, 36)

    # ---- snow
    p.sound('wind', lambda: synth.wind(p.n, 141, 320, 1700), -36, ride=p.curve([(0, 0), (4, -2), (12, -10), (20, -60), (35, -60), (37, 0), (48, -3), (52, -60), (67, -60), (69, -2), (80, -2), (83, -2)]))
    p.sound('drone', lambda: synth.drone(p.n, [30, 42, 49], 142, 210), -30, ride=p.curve([(0, -14), (1, 0), (12, -5), (20, -60), (35, -60), (36.5, 0), (50, -3), (52, -60), (67, -60), (69, -3), (83, -1)]))
    tubes = ringing(BELLS, 0) + ringing(BELLS, 4, 0.7) + ringing(BELLS, 8, 0.7) + ringing(BELLS, 76) + ringing(BELLS, 80, 0.7)[:7]
    p.bells('tubes', drums.tube_bell, [t for t in tubes if t[0] < BARS - 0.1], -26, where=0.2, wide=0.4, far=-7)
    p.bells('storm bells', drums.tube_bell, [(52 + i, n, 0.95) for i, n in enumerate((66, 66, 69, 68, 66, 66, 66, 68, 66, 68, 69, 69, 66, 68, 68, 68))], -23, where=0.2, wide=0.4)
    small = ringing(BELLS, 4, 0.5, 12) + ringing(BELLS, 8, 0.5, 12) + ringing(SECOND, 28, 0.6, 12) + ringing(CLOSE, 68, 0.45, 12) + ringing(BELLS, 76, 0.5, 12) + ringing(BELLS, 80, 0.5, 12)
    p.bells('glock', drums.glock, [n for n in small if n[0] < BARS - 0.1], -32, where=-0.3, wide=0.5)
    p.bells('storm glock', drums.glock, ringing(TUNE, 52, 0.8, 12) + ringing(SECOND, 60, 0.8, 12), -27, where=-0.3, wide=0.5)
    p.bells('tower', drums.tower_bell, [(b, 42, g) for b, g in ((0, 1.0), (4, 0.9), (12, 0.9), (36, 1.0), (40, 0.7), (44, 0.8), (48, 0.8), (52, 1.0), (60, 0.9), (68, 0.9), (76, 0.7), (80, 0.7))], -29, where=-0.3, wide=0.0, far=-6)

    # ---- beat
    slow = 'X.....x...X..... X.....x...X...x.'
    kick = repeat(slow, clock, 4, 36, 0.95, last='X.....x.........') + repeat(slow, clock, 68, 83, 0.9)
    p.hits('deep', 'deep', kick, -20.5, power=1.0)
    p.hits('kick', 'kick', repeat('X.....xxX.X..... X.....xxX.X..xxx', clock, 52, 68, last='X.....xxX.X.XXXX'), -21)
    p.hits('snare', 'cold', repeat('........X.......', clock, 4, 36, 0.9, last='........X.......') + repeat('........X.......', clock, 68, 83, 0.85), -21.5, hall=-9)
    p.hits('hard', 'snare', repeat('........X....... ........X.....g.', clock, 52, 68, last='........X...X.XX') + roll(float(clock(50)), float(clock(52)) - 0.04, 0.1, 1.0, r, 20, 2), -20)
    p.hits('hat', 'hat', repeat('..x...x...x...x. ..x...x..xx...x.', clock, 8, 36, 0.7) + repeat('x...x...x...x...', clock, 52, 68, 0.8) + repeat('..x...x...x...x.', clock, 68, 83, 0.6), -33, where=0.35)
    p.hits('shaker', 'shaker', repeat('oxo.oxo.oxo.oxox', clock, 12, 36, 0.7) + repeat('oxo.oxo.oxo.oxox', clock, 52, 68, 0.8), -36, where=-0.6)
    p.hits('soft big', 'big', repeat('X...............', clock, 12, 36, 0.7), -25, maker=dict(base=60))
    p.hits('big', 'big', repeat('X.....x.X.......', clock, 44, 52, (0.5, 1.0), last='X...X...X.X.XXXX') + repeat('X.....x.X.x...x.', clock, 52, 68, 0.95) + [(float(clock(68)), 1.0)], -21, maker=dict(base=60))
    p.hits('field', 'field', repeat('x...x.oox...x.o. x...x.oox.oxx.xx', clock, 44, 52, (0.25, 0.9)) + repeat('x.oxx.oxx.oxx.ox', clock, 60, 68, 0.75), -26, loose=0.004)
    p.hits('crash', 'crash', [(float(clock(b)), s) for b, s in ((12, 0.6), (20, 0.8), (28, 0.8), (52, 1), (56, 0.8), (60, 1), (62, 0.7), (64, 0.9), (66, 0.7), (68, 0.9))], -24.5, where=0.3)
    p.hits('anvil', 'anvil', repeat('....x.......x...', clock, 28, 36, 0.6) + repeat('....X.......X..x', clock, 52, 68, 0.8), -30, where=0.5)
    p.kit_toms(tom_run(clock, 35, '0.1.2.33') + tom_run(clock, 59, '0011 2233') + tom_run(clock, 63, '01 12 2333'), -21)
    kettle = [(float(clock(b)), 0.9) for b in [*range(52, 68, 2), 68]] + roll(float(clock(51)), float(clock(52)) - 0.05, 0.15, 1.0, r, 15) + roll(float(clock(43)), float(clock(44)) - 0.05, 0.05, 0.4, r, 14)
    p.hits('kettle', 'kettle', kettle, -22, maker=dict(base=46.25 * 2), where=-0.2)

    # ---- ground
    ground = [(b, l, n, m) for a in (12, 20, 68) for b, l, n, m in roots(tune[a], 28)] + roots(second[28], 28)
    low = figure('0> . . . . . . . . . . . . . 0 .', 4, 30, times=8) + figure('0> . . . . . . . . . . . . . 0 .', 76, 30, times=7)
    low += [(b, 0.62, n, 0.95) for b, _, n, _ in ground] + [(b + 10 / 16, 0.34, n, 0.75) for b, _, n, _ in ground]
    low += [(b, l, n, 0.95 if m == '!' else 0.62) for b, l, n, m in running(tune[52] + second[60], 30, '0 0 3 0')]
    p.sequence(sorted(n for n in low if n[0] < BARS - 0.1), -21, [(4, 80), (12, 130), (28, 170), (35.9, 200), (52, 420), (67.9, 500), (68, 130), (76, 80), (83, 80)], 143, sub=0.7, res=0.25, decay=0.16, bite=1.8, hold=0.9)
    p.glass('ice', [(b, l, n, 0.75 if m == '!' else 0.45) for b, l, n, m in running(tune[20] + second[28] + tune[68], 66, '0 . 2 . 4 . 3 . 5 . 4 . 2 . 3 .')], -32, 144, decay=0.35, width=1.2, works=-14)
    text, at = chug(tune[52] + second[60], 'r+ - - - - - r r r+ - r+ - - - - -', ROOT, high=10)
    main = riff(text, clock, at, ROOT)
    p.guitars(main, ROOT, -18.5)
    p.bass(low_line(main, 12), ROOT - 12, -21, sub=0.3)

    # ---- people
    force = [(4, 0.25), (12, 0.45), (20, 0.55), (28, 0.65), (35.9, 0.7), (36, 0.3), (44, 0.3), (51.9, 0.85), (52, 0.9), (60, 0.95), (67.9, 1.0), (68, 0.35), (76, 0.25)]
    p.strings('celli', moved(line(TUNE, 12), tones=-12) + moved(line(COUNTER, 20), tones=0) + running(second[28], 42, '0 0 2 0 3 0 2 0') + line("F#2:32< | F#2:16 | C#3:16<", 44) + line("F#2:16~ | F#2:16~ | A2:16~ | C#3:16~", 48)
              + running(tune[52] + second[60], 42, '0 0 3 0 0 0 3 0') + moved(line(COUNTER, 68), tones=0), force, -24.5)
    p.strings('basses', roots(tune[12] + tune[20] + second[28], 28) + line("F#1:32< | F#1:16 | C#2:16< | F#1:32< | A1:16< | C#2:16<", 44) + roots(tune[52] + second[60] + tune[68], 28), force, -27, name='contrabasses')
    march = "F#3:3' F#3:3' A3:2' F#3:3' G#3:3' F#3:2'"
    p.strings('violas', moved(line(TUNE, 12), tones=-12) + voices(tune[20], 3, 52, 69)[0] + running(second[28], 54, '3 1 2 1') + line(' | '.join([march, march, march, "F#3:3' F#3:3' C#4:2' B3:3' A3:3' G#3:2'", march, march, march, "E#3:3' E#3:3' G#3:2' E#3:3' F#3:3' G#3:2'"]), 44)
              + running(tune[52] + second[60], 54, '3 1 2 1') + voices(tune[68], 3, 52, 69)[0], force, -27)
    p.strings('seconds', voices(tune[20], 3, 57, 73)[1] + running(second[28], 66, '0 2 1 2') + running(tune[52] + second[60], 66, '0 2 1 2') + voices(tune[68], 3, 57, 73)[1], force, -29)
    p.strings('violins', line("C#6:32 | C#6:32 | B5:32 | C#6:32", 4) + line(TUNE, 20) + line(SECOND, 28) + line("C#6:32~ | C#6:32~ | D6:32~ | C#6:16~ | E#6:16~", 44) + moved(line(TUNE, 52), tones=12) + moved(line(SECOND, 60), tones=12)
              + moved(line(CLOSE, 68), tones=12), [(4, 0.12), (19.9, 0.15), (20, 0.5), (28, 0.65), (44, 0.12), (51.9, 0.8), (52, 0.9), (67.9, 1.0), (68, 0.3), (76, 0.2)], -26)
    p.brass('horns', line(LONELY, 36) + moved(line(TUNE, 52), tones=-12) + moved(line(SECOND, 60), tones=-12), [(36, 0.35), (44, 0.45), (52, 0.85), (60, 0.95), (68, 1.0)], -22.5, hall=-4)
    p.brass('trombones', roots(second[28], 42) + roots(tune[52] + second[60], 42, '!'), force, -25)
    p.brass('tuba', roots(tune[52] + second[60], 30), force, -27)
    p.brass('trumpets', line(SECOND, 60), [(60, 0.85), (68, 1.0)], -21)
    _, middle, high = voices(tune[52] + second[60], 3, 54, 71)
    p.choir('women', {'sopranos': (line(TUNE, 20) + moved(line(CLOSE, 68), tones=0), 'uuoo'), 'altos': (voices(tune[20] + tune[68], 2, 55, 69)[1], 'uuoo')}, [(20, 0.4), (28, 0.5), (68, 0.3), (76, 0.25)], -25.5, breath=1.5, far=-8)
    p.choir('low', {'tenors': (voices(lonely, 2, 48, 62)[1], 'o'), 'basses': (roots(lonely, 40), 'o')}, [(36, 0.3), (40, 0.4), (44, 0.3)], -28, breath=1.4)
    p.choir('choir', {'sopranos': (line(TUNE, 52) + line(SECOND, 60), 'aoeaoaeo'), 'altos': (high, 'aoeaoaeo'), 'tenors': (middle, 'aoeaoaeo'), 'basses': (roots(tune[52] + second[60], 42), 'aoeaoaeo')},
            [(52, 0.95), (60, 0.9), (68, 1.0)], -20, ride=p.curve([(52, 1.5), (59.9, 1.5), (60, -0.5), (69, 0)]))
    p.shouts([51.75, 59.75], -22)

    take = drums.crash(rng('back'), 0.9)
    p.lead_in('risers', [(12, 0.4, lambda: synth.riser(4.8, 145, 500, 7000)), (52, 1.0, lambda: synth.riser(12, 146, 250, 11000, 2.8, tone='C#3'))], -26)
    p.lead_in('backwards', [(b, g, lambda: pan(synth.backwards(take, 1.8), 0)) for b, g in ((4, 0.5), (12, 0.7), (20, 0.8), (28, 0.8), (52, 1.0), (60, 1.0), (68, 0.8))], -24)
    p.placed('impacts', [(b, g, lambda: synth.impact(147)) for b, g in ((4, 0.5), (36, 0.8), (52, 1.0), (60, 0.7), (68, 0.9))], -22, bus='drums', hall=-10)
    return p


MASTER = dict(ride=[(0, 3), (4, 1.5), (12, 0.5), (20, 0), (35.9, 0), (36, 2.5), (44, 1.5), (51.9, 0), (52, 0), (67.9, 0), (68, 1), (76, 1.5), (83, 1.5)])
ABOUT = '四声冰冷的钟、雪原上的风和极重的慢拍，弦乐主题一层层加厚，中段只剩一支圆号。升 F 小调，每分钟 100 拍。'
SETTINGS = dict(id='battle-winter', title=dict(zh='冬季防线', en='Winter Line', es='Línea de invierno'), use=['battle'])
