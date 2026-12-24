"""Last stand. C sharp minor, 140 beats a minute, three half tones higher for the last charge.

Strings that never rest and a tune that wants out. Bars: 0 strings and alarm, 4 drums, 12 tune, 28 riff, 36 tune with choir, 52 wall, 60 quiet, the tune at
half speed, 68 up again, 76 tune, 92 in E minor, 108 the alarm once more, 116 = 4.
"""
import drums
import synth
from arrange import chords, chug, line, repeat, roots, running, tom_run, voices
from core import Clock, moved, pan, rng
from drums import roll
from notation import riff
from score import Piece, low_line, picked, strokes_of

BPM, ROOT = 140, 37
BACK, ROUND = 4, 112
LOOP = (7, 119)
BARS = 119.6
PARTS = [(0, 4), (4, 12), (12, 28), (28, 36), (36, 52), (52, 60), (60, 68), (68, 76), (76, 92), (92, 108), (108, 116), (116, 119)]

TUNE = "G#4:6 C#5:2 E5:8 | C#5:6 B4:2 A4:4 C#5:4 | B4:6 E5:2 G#5:8 | F#5:6 E5:2 D#5:8 | C#5:4 F#5:4 A5:8 | G#5:8 E5:8 | C#5:4 E5:4 A5:4 G#5:4 | F#5:4 E5:4 D#5:4 B#4:4"
REPLY = "C#6:12 B5:4 | A5:8 E5:8 | G#5:12 F#5:4 | D#5:8 F#5:8 | A5:8 C#6:8 | G#5:12 E5:4 | F#5:4 G#5:4 A5:4 F#5:4 | G#5:16"
UNDER = 'C#m:16 | A:16 | E:16 | B:16 | F#m:16 | C#m:16 | A:16 | G#:16'
RIFF = ("0 0 . 0 0 . 0 0 3+ - 0 0 2+ - 0 0 | 0 0 . 0 0 . 0 0 8+ - - 8 7+ - - 7 | 0 0 . 0 0 . 0 0 3+ - 0 0 2+ - 0 0 | 5+ - - 5 8+ - - 8 10+ - - 10 11o - - 11")
WALL = "C#5:16 | B4:16 | A4:16 | G#4:16 | F#4:12 G#4:4 | A4:16 | G#4:16< | G#4:16<"
UNDER_WALL = 'C#m:16 | E:16 | F#m:16 | C#m:16 | D:16 | A:16 | G#sus:16 | G#:16'
SLOW = "G#4:12 C#5:4 | E5:16 | C#5:12 B4:4 | A4:8 C#5:8 | B4:12 E5:4 | G#5:16 | F#5:12 E5:4 | D#5:16"
UNDER_SLOW = 'C#m:32 | A:32 | E:32 | B:16 G#:16'
FLIGHT = '0 2 1 2 3 2 1 2 0 2 1 2 4 3 2 1'


def compose():
    clock = Clock(BPM)
    p = Piece('battle_stand', clock, BARS)
    r = rng('stand')
    calm = {a: chords(UNDER, a) + chords(UNDER, a + 8) for a in (12, 36, 76)}
    last = [(b, l, (n + 3) % 12, k) for b, l, n, k in chords(UNDER, 92) + chords(UNDER, 100)]
    pedal = lambda a, bars: chords(f'C#m:{(bars - 2) * 16} G#:32', a)
    wall, slow = chords(UNDER_WALL, 52), chords(UNDER_SLOW, 60)
    climb = chords('C#m:32 | D:32 | E:32 | G#:32', 68)
    up = lambda notes: moved(notes, tones=3)
    storm = calm[12] + calm[36] + calm[76] + last

    # ---- alarm
    p.placed('siren', [(b, g, lambda: synth.siren(16.5, 151, 180, 520, 8.2, 2)) for b, g in ((0, 1.0), (108.2, 0.9), (115.8, 0.5))], -32, far=-5)
    p.sound('drone', lambda: synth.drone(p.n, [25, 37, 44], 152, 220), -30, ride=p.curve([(0, -8), (1, 0), (12, -60), (59, -60), (61, 0), (70, -3), (76, -60), (107, -60), (109, -2), (120, -2)]))
    p.sound('wind', lambda: synth.wind(p.n, 153, 200, 900), -38, ride=p.curve([(0, 0), (6, -8), (12, -60), (59, -60), (61, 0), (68, -4), (74, -60), (107, -60), (109, -4), (120, -8)]))
    p.placed('thunder', [(60.1, 0.9, lambda: synth.thunder(154, 12, 4)), (66.0, 0.5, lambda: synth.thunder(155, 10, 6))], -28, hall=-14)

    # ---- drums
    field = repeat('X.ooX.ooX.ooXoxo X.ooX.ooX.ooxxxx', clock, 4, 28, 0.85) + repeat('X.ooX.ooX.ooXoxo X.ooX.ooX.ooxxxx', clock, 68, 76, (0.25, 0.9)) + repeat('X.ooX.ooX.ooXoxo X.ooX.ooX.ooxxxx', clock, 92, 120, 0.85)
    p.hits('field', 'field', field, -25, loose=0.004)
    big = repeat('X.....X.....X... X.....X...x.X.x.', clock, 4, 28, 0.9) + repeat('X.....X.....X...', clock, 36, 52, 0.9) + repeat('X.......X.......', clock, 52, 60, 1.0) + repeat('X...............', clock, 60, 68, 0.45)
    big += repeat('X.......X.......', clock, 68, 72, 0.6) + repeat('X...X...X...X...', clock, 72, 76, (0.7, 1), last='X.X.X.X.XXXXXXXX') + repeat('X.....X.....X...', clock, 76, 108, 0.95) + repeat('X.....X.....X... X.....X...x.X.x.', clock, 108, 120, 0.9)
    p.hits('big', 'big', big, -21, maker=dict(base=60))
    double = repeat('XxxxXxxxXxxxXxxx', clock, 36, 52, 0.95) + repeat('XxxxXxxxXxxxXxxx', clock, 76, 108, 0.95)
    kick = repeat('X.xxX.xxX.xxX.xx', clock, 12, 28, last='X.xxX.xxXxxxXxxx') + repeat('XX.XX.XXX.XXX.XX XX.XX.XXX..XX..X', clock, 28, 36) + double + repeat('X.....xxX.....x.', clock, 52, 60, last='X...............') + repeat('X...X...X...X...', clock, 72, 76, (0.7, 1), last='X.X.X.X.XXXXXXXX')
    kick += repeat('X...X...X...X...', clock, 108, 120, 0.8)
    snare = repeat('....X.......X..g', clock, 12, 28, last='....X...X.X.XXXX') + repeat('....X.......X... ....X....x..X.xx', clock, 28, 36) + repeat('....X.......X...', clock, 36, 52, last='....X...X.XXXXXX') + repeat('........X.......', clock, 52, 60, last='........X.......')
    snare += roll(float(clock(74)), float(clock(76)) - 0.03, 0.1, 1.0, r, 21, 2) + repeat('....X.......X..g', clock, 76, 92, last='....X...X.X.XXXX') + repeat('..X...X...X...X.', clock, 92, 100, 0.95, last='..X...X.XXXXXXXX') + repeat('....X.......X..g', clock, 100, 108, last='....X...XXXXXXXX')
    p.hits('kick', 'kick', kick, -20.5)
    p.hits('snare', 'snare', snare, -19.5, maker=dict(base=198), late=0.001)
    p.hits('hat', 'hat', repeat('x.o.x.o.x.o.x.o.', clock, 12, 36, 0.8) + repeat('x...x...x...x...', clock, 52, 60, 0.8), -32, where=-0.35)
    p.hits('china', 'china', repeat('x...x...x...x...', clock, 36, 52, 0.8) + repeat('x...x...x...x...', clock, 76, 108, 0.85), -30.5, where=0.5)
    p.hits('crash', 'crash', [(float(clock(b)), s) for b, s in [(4, 0.7), (12, 1), (16, 0.7), (20, 0.9), (24, 0.7), (28, 1), (32, 0.8), (36, 1), (40, 0.8), (44, 0.9), (48, 0.8), (52, 1), (54, 0.7), (56, 0.9), (58, 0.8),
                                                                (76, 1), (80, 0.8), (84, 1), (88, 0.8), (92, 1), (96, 0.8), (100, 1), (104, 0.8), (108, 1)]], -24, where=0.3)
    toms = []
    for bar, cells in ((19, '0011 2233'), (35, '0101 1212 2323'), (43, '0011 2233'), (83, '0011 2233'), (91, '0012 0012 0123 2333'), (99, '0011 2233')):
        toms += tom_run(clock, bar, cells)
    p.kit_toms(toms, -20)
    p.hits('anvil', 'anvil', repeat('X...x...x...x...', clock, 28, 36, 0.8) + repeat('....X.......X...', clock, 76, 108, 0.8), -30, where=0.5)
    kettle = [(float(clock(b, s)), 0.9) for b in [*range(4, 12), *range(52, 60), *range(92, 116)] for s in (0, 12)] + roll(float(clock(75)), float(clock(76)) - 0.05, 0.2, 1, r, 15) + roll(float(clock(2)), float(clock(4)) - 0.05, 0.05, 0.6, r, 15)
    p.hits('kettle', 'kettle', kettle, -25.5, maker=dict(base=69.3), where=-0.2)

    # ---- band
    text, at = chug(calm[12], 'r+ - r r r . r r r+ - r r r . r r', ROOT)
    choirs = [chug(part, 'r+ - r r r+ - r r r+ - r r r+ - r r', ROOT) for part in (calm[36], calm[76], last)]
    pillars = [(float(clock(b)), float(clock.bar * l) * 0.97, [n, n + 7, n + 12], 'open', 1.05) for b, l, n, _ in roots(wall, 37)]
    main = strokes_of(riff(text, clock, at, ROOT), riff(RIFF, clock, 28, ROOT), riff(RIFF, clock, 32, ROOT), pillars, *(riff(t, clock, a, ROOT) for t, a in choirs))
    p.guitars(main, ROOT, -18, loose=0.003)
    p.bass(low_line(main), ROOT - 12, -20)
    p.lead(picked(line("C#6:12~ B5:4_ | A5:8 E5:8~ | G#5:12~ F#5:4_ | D#5:8 F#5:8~ | A5:8! C#6:8~ | G#5:12~ E5:4_ | F#5:4 G#5:4_ A5:4 F#5:4_ | G#5:16~", 44), clock), ROOT, -22.5, where=-0.25)

    # ---- machines
    ground = [(b, l, n, 0.95 if m == '!' else 0.6) for b, l, n, m in running(pedal(4, 8) + storm + climb + pedal(108, 12), 37, '0 0 3 0') if b < BARS - 0.1]
    p.sequence(sorted(ground), -26, [(4, 130), (12, 330), (36, 520), (52, 300), (68, 120), (75.9, 700), (76, 520), (92, 800), (108, 260), (116, 130), (120, 140)], 156, sub=0.25, decay=0.07, res=0.4)

    # ---- people
    force = [(0, 0.35), (4, 0.5), (12, 0.75), (28, 0.8), (36, 0.85), (52, 0.95), (59.9, 0.8), (60, 0.25), (68, 0.35), (75.9, 0.85), (76, 0.9), (92, 1.0), (108, 0.9), (110, 0.5), (116, 0.45), (120, 0.5)]
    restless = [n for n in running(pedal(0, 12) + pedal(108, 12), 49, FLIGHT) if n[0] < BARS - 0.05]
    p.strings('violas', restless, [(0, 0.5), (12, 0.7), (108, 0.8), (110, 0.55), (120, 0.6)], -23.5, name='restless violas')
    p.strings('violins', moved(restless, tones=12), [(0, 0.4), (12, 0.65), (108, 0.8), (110, 0.5), (120, 0.55)], -25, name='restless violins')
    p.strings('violas', running(storm, 49, FLIGHT) + voices(wall + slow, 3, 54, 70)[1] + running(climb, 49, FLIGHT), force, -26)
    p.strings('seconds', running(storm, 56, FLIGHT) + voices(wall + slow, 3, 58, 74)[2] + running(climb, 61, FLIGHT), force, -27.5)
    tune = line(TUNE, 12) + line(REPLY, 20) + line(TUNE, 36) + line(REPLY, 44) + line(TUNE, 76) + line(REPLY, 84)
    p.strings('violins', tune + moved(line(WALL, 52), tones=12) + line(SLOW, 60) + line("G#5:32~ | A5:32~ | B5:32~ | B#5:32~", 68) + moved(up(line(TUNE, 92)), tones=12) + up(line(REPLY, 100)), force, -22)
    p.strings('celli', running(pedal(4, 8), 49, '0 . 0 0 0 . 0 0') + running(storm, 49, '0 0 3 0') + roots(wall, 37) + roots(slow, 37) + running(climb, 49, '0 0 0 0') + [n for n in running(pedal(108, 12), 49, '0 . 0 0 0 . 0 0') if n[0] < BARS - 0.05], force, -26)
    p.strings('basses', roots(storm + wall + slow + climb, 25), force, -27.5, name='contrabasses')
    p.brass('trumpets', moved(line(REPLY, 20) + line(REPLY, 44) + line(REPLY, 84), tones=-12) + up(line(TUNE, 92)) + up(moved(line(REPLY, 100), tones=-12)), [(20, 0.75), (44, 0.8), (84, 0.9), (92, 1.0)], -22)
    p.brass('horns', moved(line(TUNE, 36) + line(REPLY, 44), tones=-12) + line(WALL, 52) + moved(line(SLOW, 60), tones=-12) + moved(line(TUNE, 76) + line(REPLY, 84), tones=-12) + up(moved(line(TUNE, 92) + line(REPLY, 100), tones=-12)),
            [(36, 0.8), (52, 0.95), (59.9, 0.8), (60, 0.32), (68, 0.4), (76, 0.9), (92, 1.0)], -22.5, hall=-5)
    hits = line("C#3:3! r:3 C#3:3! r:3 C#3:4! | C#3:3! r:3 C#3:3! r:3 E3:4!", 4)
    p.brass('trombones', [n for k in range(4) for n in moved(hits, bars=2 * k)] + roots(calm[36] + wall + calm[76] + last, 40, '!') + line("C#3:16< | C#3:16< | D3:16< | D3:16< | E3:16< | E3:16< | G#2:16< | B#2:16<", 68)
            + [n for k in range(4) for n in moved(hits, bars=104 + 2 * k)], force, -24)
    p.brass('tuba', roots(calm[36] + wall + calm[76] + last, 28), force, -27)
    _, middle, high = voices(calm[36] + wall + calm[76] + last, 3, 53, 72)
    sung = moved(line(REPLY, 44) + line(REPLY, 84), tones=-12)
    p.choir('choir', {'sopranos': (line(TUNE, 36) + [(b, l, n + 12 if n < 62 else n, m) for b, l, n, m in sung] + line(WALL, 52) + line(TUNE, 76) + [n for n in high if n[0] >= 92], 'aeoaaoea'),
                      'altos': ([n for n in high if n[0] < 92 and not 44 <= n[0] < 52 and not 84 <= n[0]] + [n for n in middle if 44 <= n[0] < 52 or n[0] >= 84], 'aeoaaoea'),
                      'tenors': (middle, 'aeoaaoea'), 'basses': (roots(calm[36] + wall + calm[76] + last, 40), 'aeoaaoea')}, [(36, 0.8), (52, 1.0), (59.9, 0.9), (76, 0.9), (92, 1.0), (108, 1.0)], -19.5)
    p.choir('alone', {'sopranos': (line(SLOW, 60), 'uouo'), 'altos': (voices(slow, 2, 55, 68)[1], 'uouo'), 'tenors': (voices(slow, 2, 48, 61)[1], 'uouo')}, [(60, 0.3), (68, 0.5)], -26, breath=1.6, far=-6)
    p.shouts([11.875, 27.875, 31.875, 35.875, 75.875, 91.875], -20)

    take = drums.crash(rng('back'), 0.9)
    p.lead_in('risers', [(12, 0.7, lambda: synth.riser(6.8, 157, 300, 9000)), (76, 1.0, lambda: synth.riser(13.7, 158, 200, 10000, 2.7, tone='C#3'))], -26)
    p.lead_in('backwards', [(b, 1.0, lambda: pan(synth.backwards(take, 1.3), 0)) for b in (4, 12, 28, 36, 52, 76, 92)], -24)
    p.placed('impacts', [(b, g, lambda: synth.impact(159)) for b, g in ((12, 0.7), (52, 0.9), (60, 1.0), (76, 0.9), (92, 0.9), (108, 0.9))], -22, bus='drums', hall=-12)
    return p


MASTER = dict(ride=[(0, 2.5), (4, 1.5), (12, 0.5), (36, 0), (59.9, 0), (60, 2.5), (68, 1.5), (75.9, 0), (76, 0), (107.9, -0.5), (108, 0.5), (116, 1.5), (120, 1.5)])
ABOUT = '弦乐一刻不停地奔跑，小号和小提琴的旋律一次次向上冲，静下来只剩合唱，最后升高三个半音全力反扑。升 C 小调，每分钟 140 拍。'
SETTINGS = dict(id='battle-stand', title=dict(zh='最后防线', en='Last Stand', es='La última defensa'), use=['battle'])
