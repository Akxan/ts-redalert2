"""Swamp drive. A minor with the notes of the blues, 104 beats a minute, the second sixteenth of each pair comes late.

Feet, hands and a chain keep time, a glass tube slides over the strings. Bars: 0 slide guitar alone, 4 feet and hands, 12 the riff, 28 verse on the fourth,
36 riff with answers, 44 night in the reeds: bass and slide, 52 the climb, 60 verse with everybody, 68 half as fast, 76 riff, 80 = 4.
"""
import drums
import keys
import synth
from arrange import chords, chug, line, repeat, roots, tom_run, voices
from core import Clock, pan, rng
from drums import roll
from notation import riff
from score import Piece, low_line, picked, strokes_of

BPM, ROOT = 104, 33
BACK, ROUND = 4, 76
LOOP = (6, 82)
BARS = 82.6
PARTS = [(0, 4), (4, 12), (12, 20), (20, 28), (28, 36), (36, 44), (44, 52), (52, 60), (60, 68), (68, 76), (76, 80), (80, 82)]

RIFF = ("0+ - . 0 . 0 3 5 . 3 0+ - . 0 . x | 0+ - . 0 . 0 3 5 . 6 5 3 . 3 0 x | 0+ - . 0 . 0 3 5 . 3 0+ - . 0 . x | 8+ - - 8 . 8 10+ - - 10 . 0 3 5 3 x")
ANSWER = ("0+ - . 0 . 0 3 5 . 3 0+ - . 0 . x | 0+ - . 0 . 0 3 5 . 6 5 3 . 3 0 x | 5+ - . 5 . 5 8 10 . 8 5+ - . 5 . x | 8+ - - 8 7+ - - 7 3+ - 5 6 5 3 0 x")
HEAVY = ("0+ - - - - - 0 . 3+ - - 0 6+ - 5+ - | 3+ - - - 0 . 0 . x . 0 3 5+ - 3+ - | 0+ - - - - - 0 . 3+ - - 0 6+ - 5+ - | 8+ - - - - - 8 . 7+ - - - 7 . 7 .")
PORCH = "0o - . 0 . 0 3o - . 3 0o - . . . x | 0o - . 0 . 0 3 5 . 3 0o - . . . x"
VERSE = "D4:3! F4:3_ D4:2 r:2 C4:2 D4:4~ | F4:6< E4:2_ D4:4~ r:4 | C4:3! D4:3 C4:2_ A3:8~ | r:4 C4:2 D4:2 E4:4< D4:2_ C4:2 | F4:6~ E4:2_ D4:4 C4:4 | B3:4 D4:4 G#4:8~ | A4:8~ G4:4_ E4:4 | E4:12~ r:4"
UNDER_VERSE = 'Dm:16 | Dm:16 | Am:16 | Am:16 | F:16 | E7:16 | Am:8 G:8 | E7:16'
ALONE = "A3:4! C4:2_ D4:6~ C4:2_ A3:2 | G3:3 A3:9~ r:4 | A3:2 C4:2_ D4:4~ Eb4:2_ D4:2_ C4:4~ | A3:12~ r:4"
CALLS = "r:4 E4:3! G4:3_ A4:6~ | G4:2 E4:2_ D4:4~ r:8 | r:4 A4:3! C5:3_ A4:6~ | G4:4 A4:2_ E4:6~ r:4"
NIGHT = "A3:6! C4:2_ D4:8~ | r:8 Eb4:4< D4:2_ C4:2 | A3:4 G3:4_ A3:8~ | r:16 | E4:6! G4:2_ A4:8~ | r:8 C5:4< A4:2_ G4:2 | E4:4 D4:4_ E4:8~ | r:4 G4:4 E4:4_ D4:4"
HIGH = "A4:8! C5:4_ D5:4~ | D5:4 C5:4_ A4:8~ | C5:8! Eb5:4< D5:4_ | C5:4 G#4:4 B4:8~ | E5:8! G5:4_ E5:4~ | D5:4 C5:4_ A4:8~ | F5:8~ E5:8_ | E5:4 D5:4_ B4:8~"
UNDER_HEAVY = 'Am:16 | Am:16 | Am:16 | F:8 E7:8'


def compose():
    clock = Clock(BPM, swing=0.57)
    p = Piece('battle_swamp', clock, BARS)
    r = rng('swamp')
    verse = {a: chords(UNDER_VERSE, a) for a in (28, 60)}
    heavy = chords(UNDER_HEAVY, 68) + chords(UNDER_HEAVY, 72)

    # ---- the place
    p.sound('wind', lambda: synth.wind(p.n, 111, 140, 600), -38, ride=p.curve([(0, 0), (8, -4), (12, -60), (43, -60), (45, 0), (54, -6), (60, -60), (79, -60), (81, -2), (83, -2)]))
    p.sound('drone', lambda: synth.drone(p.n, [33, 45, 52], 112, 200), -30, ride=p.curve([(0, -14), (1, 0), (8, -3), (12, -60), (43, -60), (45, 0), (58, -4), (60, -60), (79, -60), (81, -2), (83, -2)]))
    p.placed('thunder', [(0.1, 0.6, lambda: synth.thunder(113, 11, 7)), (44.6, 0.8, lambda: synth.thunder(114, 11, 5)), (50.2, 0.5, lambda: synth.thunder(115, 10, 7))], -30, hall=-14)

    # ---- feet, hands, iron
    feet = repeat('X.....x.X.......', clock, 2, 12, (0.5, 0.95)) + repeat('X.....x.X.......', clock, 12, 44, 0.8) + repeat('X.......X.......', clock, 44, 52, 0.55) + repeat('X.....x.X.....x.', clock, 52, 60, (0.7, 1)) + repeat('X.....x.X.......', clock, 60, 83, 0.9)
    p.hits('stomp', 'stomp', feet, -22, loose=0.005)
    p.hits('clap', 'clap', repeat('....X.......X...', clock, 4, 44, 0.9) + repeat('....X.......X...', clock, 52, 60, (0.6, 1)) + repeat('....X.......X..x', clock, 60, 68) + repeat('....X.......X...', clock, 76, 83, 0.9), -23.5, loose=0.006, late=0.006)
    p.hits('chain', 'chain', repeat('....X.......X...', clock, 4, 44, 0.8) + repeat('....x.......X...', clock, 44, 60, 0.7) + repeat('........X.......', clock, 68, 76) + repeat('....X.......X...', clock, 76, 83, 0.8), -28, where=0.45)
    p.hits('shaker', 'shaker', repeat('x.oxx.oxx.oxx.ox', clock, 8, 44, 0.8) + repeat('x.oxx.oxx.oxx.ox', clock, 52, 68, 0.85) + repeat('x.oxx.oxx.oxx.ox', clock, 76, 83, 0.8), -33, where=-0.55)
    kick = repeat('X..x..X.X..x..x. X..x..X.X.x...x.', clock, 12, 44, last='X..x..X.X.......') + repeat('X...X...X...X...', clock, 52, 60, (0.6, 1), last='X...X...X.X.X.X.') + repeat('X..x..X.X..x..xx', clock, 60, 68)
    kick += repeat('X.....xx...X..x. X.....x....X..xx', clock, 68, 76) + repeat('X..x..X.X..x..x.', clock, 76, 80)
    snare = repeat('....X..g.g..X..g ....X..g.g..X.g.', clock, 12, 44, last='....X.....X.XX..') + repeat('....X..g.g..X..g', clock, 60, 68, last='....X...X.X.XXXX') + repeat('........X....... ........X.....g.', clock, 68, 76, last='........X...X.XX')
    snare += repeat('....X..g.g..X..g', clock, 76, 80, last='....X.......X...') + roll(float(clock(58)), float(clock(60)) - 0.04, 0.12, 1.0, r, 18, 2)
    p.hits('kick', 'kick', kick, -20.5, loose=0.004)
    p.hits('snare', 'snare', snare, -20, maker=dict(base=178, wire=1.15), late=0.009)
    p.hits('hat', 'hat', repeat('x...o...x...o...', clock, 12, 44, 0.8) + repeat('x...x...x...x...', clock, 68, 76), -33, where=-0.3)
    p.hits('crash', 'crash', [(float(clock(b)), s) for b, s in ((12, 0.9), (20, 0.7), (28, 0.9), (36, 0.8), (40, 0.6), (60, 1), (64, 0.7), (68, 1), (70, 0.7), (72, 0.9), (74, 0.7), (76, 0.8))], -22, where=0.3)
    p.kit_toms(tom_run(clock, 27, '01 12 2333') + tom_run(clock, 35, '0.1.2.33') + tom_run(clock, 67, '0011 2233') + [(float(clock(b, s)), v, d) for b in range(52, 60) for s, v, d in ((0, 0.8, 3), (3, 0.5, 2), (6, 0.7, 3), (10, 0.6, 2), (14, 0.5, 1))], -21.5, bases=(128, 100, 78, 62))
    p.hits('big', 'big', repeat('X.......X.......', clock, 60, 68, 0.8) + repeat('X.......x..x....', clock, 68, 76, 1.0), -22)
    p.hits('sheet', 'sheet', [(float(clock(b)), s) for b, s in ((44, 0.8), (52, 0.5), (68, 0.9), (72, 0.7))], -32, where=-0.5)

    # ---- strings with fingers on them
    porch = [s for a in [*range(4, 12, 2), 80, 82] for s in riff(PORCH, clock, a, ROOT + 12) if s[0] < float(clock(BARS)) - 0.1]
    p.lead(porch, ROOT + 12, -24, name='porch', tone='edge', where=-0.6, hall=-20)
    text, at = chug(verse[28], 'r+ - . r . r r . r+ - . r . r r x', ROOT, high=9)
    text2, at2 = chug(verse[60], 'r+ - . r . r r . r+ - . r . r r x', ROOT, high=9)
    main = strokes_of(riff(RIFF, clock, 12, ROOT), riff(RIFF, clock, 16, ROOT), riff(ANSWER, clock, 20, ROOT), riff(RIFF, clock, 24, ROOT), riff(text, clock, at, ROOT), riff(RIFF, clock, 36, ROOT), riff(ANSWER, clock, 40, ROOT),
                      riff(text2, clock, at2, ROOT), riff(HEAVY, clock, 68, ROOT), riff(HEAVY, clock, 72, ROOT), riff(RIFF, clock, 76, ROOT))
    main = [s for s in main if s[0] < float(clock(80)) - 0.05]
    p.guitars(main, ROOT, -18, tones=('song', 'brick'), loose=0.005, ride=p.curve([(0, 0), (27.9, 0), (28, -4), (35.9, -4), (36, 0), (83, 0)]))
    under = strokes_of(riff(RIFF, clock, 44, ROOT), riff(RIFF, clock, 48, ROOT), riff(RIFF, clock, 52, ROOT), riff(ANSWER, clock, 56, ROOT))
    p.bass(low_line(strokes_of(main, under)), ROOT - 12, -19, growl=1.8, ride=p.curve([(0, 0), (43.9, 0), (44, -3), (52, -2), (59.9, 0), (83, 0)]))
    slide = line(ALONE, 0) + line(CALLS, 8) + line(CALLS, 20) + line(VERSE, 28) + line(CALLS, 40) + line(NIGHT, 44) + line(HIGH, 52) + line(VERSE, 60) + line(ALONE, 76)
    p.lead(picked(slide, clock), ROOT, -22.5, name='slide', tone='song', hall=-8, room=-12, ride=p.curve([(0, 0), (8, -2), (12, -1), (43.9, -1), (44, 0), (60, 0), (68, 0), (83, 0)]))

    # ---- organ and voices
    p.sound('organ', lambda: keys.organ(voices(verse[28] + chords('Am:128', 36) + chords('Am:64 F:32 E7:32', 52) + verse[60] + heavy, 3, 55, 72), clock, p.n, 116, [(28, 0.9), (43, 0.9), (44, 6.6), (53, 0.9), (57, 6.6), (68, 6.8), (75, 0.9)]), -27,
            [verse, heavy], bus='band', hall=-14, ride=p.curve([(28, -1), (36, -5), (43, -4), (52, -8), (59.9, 1), (60, 2), (68, 3), (76, 2)]))
    _, middle, high = voices(verse[60] + heavy, 3, 50, 66)
    p.choir('choir', {'altos': (high, 'oooa'), 'tenors': (middle, 'oooa'), 'basses': (roots(verse[60] + heavy, 40), 'oooa')}, [(60, 0.6), (68, 0.85), (76, 0.9)], -22)
    p.brass('trombones', roots(verse[60], 45, '!') + line("A2:8! C3:4! Eb3:4! | C3:4! A2:4! r:4 D3:2! C3:2! | A2:8! C3:4! Eb3:4! | F3:8! E3:8!", 68) + line("A2:8! C3:4! Eb3:4! | C3:4! A2:4! r:4 D3:2! C3:2! | A2:8! C3:4! Eb3:4! | F3:8! E3:8!", 72),
            [(60, 0.7), (68, 0.9), (76, 1.0)], -24)
    p.shouts([11.75, 27.75, 59.75, 67.75], -21)

    take = drums.crash(rng('back'), 0.9)
    p.lead_in('risers', [(60, 1.0, lambda: synth.riser(9.2, 117, 200, 9000, 2.6))], -27)
    p.lead_in('backwards', [(b, 1.0, lambda: pan(synth.backwards(take, 1.5), 0)) for b in (12, 28, 60, 68)], -25)
    p.placed('impacts', [(b, g, lambda: synth.impact(118)) for b, g in ((12, 0.5), (44, 0.8), (60, 0.7), (68, 1.0))], -23, bus='drums', hall=-12)
    return p


MASTER = dict(ride=[(0, 3), (3, 2.5), (4, 2), (12, 0), (43.9, 0), (44, 2), (52, 1), (60, 0), (79, 0), (80, 2), (83, 2)])
ABOUT = '踏脚、拍手、铁链打拍子，滑棒吉他在湿热的夜里独奏，然后沉重的律动碾过泥沼。A 小调布鲁斯，每分钟 104 拍。'
SETTINGS = dict(id='battle-swamp', title=dict(zh='泥沼推进', en='Swamp Drive', es='Avance por el pantano'), use=['battle'])
