"""Menu: night before the storm. C minor, 100 beats a minute.

The rhythm of the key on the radio (long, short, two steps) is the rhythm of the theme; the riff leans on the same lowered second.
Bars: 0 night, 4 head of the theme hammered by everybody, 8 riff, 12 blow, signal and column in the distance (the repeat comes in here), 16 march, 24 men,
32 riff, 40 theme with everything, 48 stop, 50 quiet, 62 theme bigger with a high voice above it, 70 half as fast and twice as heavy, 78 the last blow is that of bar 12.
"""
import drums
import synth
from arrange import chords, line, repeat, running, tom_run
from core import Clock, eq, moved, pan, rng
from drums import grid, roll
from notation import figure, riff
from score import Piece, echo, low_line, picked, strokes_of

BPM, ROOT = 100, 36
BACK, ROUND = 12, 66     # the piece comes back to bar 12 after 66 bars
LOOP = (14, 80)
BARS = 81
PARTS = [(0, 4), (4, 8), (8, 12), (12, 16), (16, 24), (24, 32), (32, 40), (40, 48), (50, 58), (58, 62), (62, 70), (70, 78), (78, 80)]

THEME = "C5:6 Db5:2 C5:4 G4:4 | Ab4:8 G4:8 | C5:6 Db5:2 Eb5:4 F5:4 | G5:12 F5:4 | Ab5:6 G5:2 F5:4 Db5:4 | Eb5:8 C5:8 | Db5:6 C5:2 B4:4 D5:4 | C5:16"
ALTO = "G4:6 Ab4:2 G4:4 Eb4:4 | Eb4:8 D4:8 | G4:6 F4:2 G4:4 Ab4:4 | B4:12 B4:4 | Db5:8 Ab4:8 | Bb4:8 Ab4:8 | F4:8 G4:8 | Ab4:4 G4:12"
TENOR = "Eb4:6 F4:2 Eb4:4 C4:4 | C4:8 B3:8 | Eb4:6 Db4:2 Bb3:4 C4:4 | D4:12 D4:4 | F4:8 F4:8 | G4:8 Eb4:8 | Ab3:8 D4:4 F4:4 | Eb4:16"
BASS = "C3:8 C3:4 Bb2:4 | Ab2:8 G2:8 | C3:8 Eb3:4 F3:4 | G2:12 B2:4 | Db3:8 Ab2:4 F2:4 | Eb3:8 Ab2:8 | Db3:8 G2:8 | C3:16"
MEN = "C4:6 Db4:2 C4:4 G3:4 | Ab3:8 G3:8 | C4:6 Db4:2 Eb4:4 F4:4 | G4:12 F4:4 | Ab4:6 G4:2 F4:4 Db4:4 | Eb4:8 C4:8 | Db4:6 C4:2 B3:4 D4:4 | C4:16"
UNDER = 'Cm:16 | Ab:8 G:8 | Cm:8 Eb:8 | G:16 | Db:16 | Eb:8 Ab:8 | Db:8 G:8 | Cm:16'
# At the first entry only the first half, and every voice moves in the rhythm of the tune.
HEAD, ALTO_HEAD, TENOR_HEAD, MEN_HEAD = ('|'.join(part.split('|')[:4]) for part in (THEME, ALTO, TENOR, MEN))
BASS_HEAD = "C3:6 Db3:2 C3:4 Eb3:4 | Ab2:8 G2:8 | C3:6 Db3:2 Eb3:4 F3:4 | G2:12 B2:4"
UNDER_HEAD = 'Cm:6 Db:2 Cm:8 | Ab:8 G:8 | Cm:6 Db:2 Eb:4 Fm:4 | G:16'
# The second time the tune ends on another chord, and the violins have a line of their own.
ALTO_AGAIN, TENOR_AGAIN, BASS_AGAIN, UNDER_AGAIN = (part.rsplit('|', 1)[0] + last for part, last in ((ALTO, '| Ab4:16'), (TENOR, '| F4:16'), (BASS, '| F3:16'), (UNDER, '| Fm:16')))
ABOVE = "G5:4 C6:4 Eb6:8 | C6:4 Eb6:4 D6:8 | Eb6:8 Bb5:4 C6:4 | D6:8 B5:4 D6:4 | F6:8 Db6:8 | G6:8 Eb6:8 | F6:6 Eb6:2 D6:8 | Eb6:4 D6:4 C6:8"
# The second half after the return: a line that climbs over slow chords.
CLIMB = "C5:4 Eb5:8 Db5:4 | D5:12 F5:4 | Eb5:8 D5:4 C5:4 | C5:8 Db5:8 | C5:4 Eb5:8 Ab5:4 | G5:4 F5:8 D5:4 | F5:8 Eb5:4 Db5:4 | D5:8 B4:8"
# A guitar joins the last four bars, a third above.
CLIMB_GUITAR = "Eb5:4! Ab5:8~ C6:4_ | Bb5:4 Ab5:8~ F5:4_ | Ab5:8~ G5:4_ F5:4 | F5:8~ D5:8_"
CLIMB_ALTO = "Ab4:8 Ab4:8 | Bb4:12 Bb4:4 | G4:8 G4:8 | G4:8 Ab4:8 | Ab4:8 C5:8 | D5:8 Bb4:8 | Ab4:8 Ab4:8 | G4:8 G4:8"
CLIMB_TENOR = "Eb4:16 | F4:16 | Eb4:8 Eb4:8 | Eb4:8 F4:8 | Eb4:16 | F4:16 | F4:8 F4:8 | D4:8 F4:8"
CLIMB_BASS = "Ab2:16 | Bb2:16 | C3:16 | C3:8 Db3:8 | Ab2:16 | Bb2:16 | Db3:16 | G2:16"
UNDER_CLIMB = 'Ab:16 | Bb:16 | Cm:16 | Cm:8 Db:8 | Ab:16 | Bb:16 | Db:16 | G:16'
ALONE = "Ab4:4 C5:8 Bb4:4 | G4:12 Eb4:4 | F4:4 Ab4:8 G4:4 | Eb4:16 | Ab4:4 C5:4 Db5:4 C5:4 | Eb5:8 D5:4 C5:4 | Db5:6 C5:2 Ab4:8 | G4:8 B4:8"
UNDER_ALONE = "F3:16 | Eb3:16 | Db3:16 | C3:16 | F3:16 | Eb3:16 | Db3:16 | G2:16"
MIDDLE_ALONE = "C4:16 | C4:8 G3:8 | Ab3:16 | Ab3:16 | Ab3:16 | G3:16 | F3:16 | F3:8 D4:8"
STABS = "C3:2' r:4 C3:2' r:8 | r:8 Gb3:2! F3:2! Eb3:2! Db3:2! | C3:2' r:4 C3:2' r:8 | Ab3:5! r:1 G3:5! r:1 G3:2! B3:2!"
HIGH_STABS = "r:16 | r:8 Gb4:2! F4:2! Eb4:2! Db4:2! | r:16 | Ab4:5! r:1 G4:5! r:1 G4:2! B4:2!"

OPENING = ("0+ - - - 0 0 1+ - 0+ - - 0 3+ - - 3 | 8+ - - - - 8 8 8 7+ - - - - 7 7 7 | 0+ - - - 0 0 1+ - 3+ - - 3 5+ - - 5 | 7+ - - - - - 7 7 7+ - - - 7c 7c 7c 7c")
RIFF = ("0+ - 0 0+ - 0 3+ - - 0 1+ - 0 0 1+ - | 0 0 . 0 0 . 0 0 6+ - 5+ - 3+ - 1+ - |"
        "0+ - 0 0+ - 0 3+ - - 0 1+ - 0 0 1+ - | 0 0 . 0 0 . 8+ - - - 7+ - 3+ - 1+ -")
RIFF_END = ("0+ - 0 0+ - 0 3+ - - 0 1+ - 0 0 1+ - | 0 0 . 0 0 . 0 0 6+ - 5+ - 3+ - 1+ - |"
            "0+ - 0 0+ - 0 3+ - - 0 6+ - 0 0 5+ - | 8+ - - 8 8 . 7+ - - 7 7 . 7c 7c 7c 7c")
UNDER_THEME = ("0+ - - 0 0 . 0 0 0+ - 0 0 0+ - 10+ - | 8+ - - 8 8 . 8 8 7+ - - 7 7 . 7 7 | 0+ - - 0 0 . 0 0 3+ - 3 3 5+ - 5 5 |"
               "7+ - - 7 7 . 7 7 7+ - 7 7 11o - 7 7 | 1+ - - 1 1 . 1 1 1+ - 1 1 1+ - 1 1 | 3+ - - 3 3 . 3 3 8+ - - 8 8 . 8 8 |"
               "1+ - - 1 1 . 1 1 7+ - - 7 7 . 7 7 | 0+ - 0 0+ - 0 3+ - - 0 1+ - 0 0 1+ -")
UNDER_THEME_AGAIN = UNDER_THEME.rsplit('|', 1)[0] + '| 5+ - 5 5+ - 5 8+ - - 5 6+ - 5 5 6+ -'
STOP = "0+ - - . 0 0 . 0 1+ - - . 3+ - 1+ - | 0+ - - - . . . . . . . . . . . ."
HEAVY = ("8+ - - - - - 8 8 8+ - 8 8 . 8 8c - | 10+ - - - - - 10 10 10+ - 10 10 . 10 10c - | 0+ - - - - - 0 0 0+ - 0 0 . 0 0c - | 0+ - - - - - 0 0 1+ - - - 1 1 1c 1c |"
         "8+ - - - - - 8 8 8+ - 8 8 . 8 8c - | 10+ - - - - - 10 10 10+ - 10 10 . 10 10c - | 1+ - - - - - 1 1 1+ - 1 1 . 1 1c - | 7+ - - - 7c 7c 7c 7c 7+ - - - 11o - - -")
MACHINE = '0> 0 12 0 0 10 0 0 0> 0 12 0 1 0 3 1'


def compose():
    clock = Clock(BPM)
    p = Piece('menu', clock, BARS)
    r = rng('menu')
    head, march, men, theme, second, climb = (chords(text, bar) for text, bar in ((UNDER_HEAD, 4), (UNDER, 16), (UNDER, 24), (UNDER, 40), (UNDER_AGAIN, 62), (UNDER_CLIMB, 70)))

    def again(notes):
        """What sounds in the first bars of the repeat sounds once more at its end."""
        return notes + [(n[0] + ROUND, *n[1:]) for n in notes if BACK <= n[0] < BACK + 3]

    def hits(*places):
        return [(float(clock(b)), s) for b, s in places]

    # ---- the night
    p.placed('thunder', again([(0.12, 1.0, lambda: synth.thunder(1, 12, 3.5)), (2.4, 0.5, lambda: synth.thunder(2, 10, 6)), (12.7, 0.8, lambda: synth.thunder(5, 12, 3)), (49.6, 0.8, lambda: synth.thunder(3, 12, 3)),
                               (56.3, 0.45, lambda: synth.thunder(4, 10, 6))]), -25, bands=(('peak', 90, 5, 0.8), ('low', 45, -6)), hall=-14)
    p.sound('wind', lambda: synth.wind(p.n, 11), -37, ride=p.curve([(0, 0), (4, 0), (4.5, -60), (12, -60), (13.5, 0), (16, 0), (24, -14), (32, -60), (49, -60), (50.5, 0), (60, 0), (62, -60), (78, -60), (79.5, 0), (81, 0)]))
    p.sound('radio', lambda: pan(synth.np.tanh(synth.radio(p.n, 12) * 0.8), -0.25), -41, far=-10,
            ride=p.curve([(0, -60), (0.8, 0), (4, -4), (5, -60), (12.2, -60), (13.5, 0), (15, -2), (18, -60), (50, -60), (52, 0), (59, -2), (62, -60), (78.2, -60), (79.5, 0), (81, -2)]))

    def key():
        s = clock.beat / 4
        out = p.zeros()
        for bar, gain in again([(1, 0.8), (2, 1.0), (13, 0.9), (15, 0.75), (51, 0.9), (54, 0.8), (57, 0.7)]):
            tone = synth.signal_tone([(0, 5.4 * s), (6 * s, 1.5 * s), (8 * s, 3.4 * s), (12 * s, 3.4 * s)], 3, 783.99)
            synth.add(out, pan(tone, 0.3), float(clock(bar)), gain)
        dry = eq(out, ('lp', 2400, 2), ('hp', 400, 2))
        return dry * 0.55 + echo(dry, clock.beat * 0.75, 0.5, 7, 500, 1900)
    p.sound('key', key, -35, far=-3, hall=-8)
    p.placed('siren', [(b, 1.0, lambda: synth.siren(28.8, 7, 140, 392, 14.4, 5)) for b in (12.6, 53, 78.6)], -37, far=-3, bands=(('lp', 1500, 1),))
    p.sound('drone', lambda: synth.drone(p.n, [24, 36, 43], 13, 240), -27,
            ride=p.curve([(0, -40), (1.2, -3), (4, 0), (4.5, -60), (11.6, -60), (13, 0), (16, -2), (24, -7), (32, -60), (49, -60), (50, 0), (59, 0), (62, -60), (77.6, -60), (79, 0), (81, 0)]), works=-14)

    # ---- the column
    steps = [float(clock(b, s)) for b in [*range(13, 24), *range(54, 62), 79, 80] for s in (0, 4, 8, 12)]
    p.sound('boots', lambda: synth.fit(synth.boots(steps, 21), p.n), -30, steps,
            ride=p.curve([(13, -13), (16, -3), (22, 0), (24, -8), (53, -16), (59, -2), (62, 0), (78.8, 0), (78.9, -13), (79, -13), (82, -3)]), works=-9, hall=-14)
    p.hits('heart', 'big', repeat('g.o.............', clock, 13, 16, 0.95) + repeat('g.o.............', clock, 50, 58) + repeat('g.o.............', clock, 79, 81, 0.95), -29, maker=dict(base=58), power=1.0)

    big = repeat('X.....X.X...X... X.......X.......', clock, 4, 8, last='X.......X...XXXX') + repeat('X.....x...x..... X.....x.X...x...', clock, 8, 12, 0.8)
    big += repeat('X.....x.x...x... X.....x.X...x.xx', clock, 16, 32, (0.62, 1.0)) + repeat('X.....x...x..... X.....x.X...x...', clock, 32, 48, 0.8)
    big += repeat('x...x...x...x...', clock, 58, 62, (0.4, 0.85), last='x.x.x.x.xxxxXXXX') + repeat('X..x..X.x.X...x. X..x..X.x.X.x.xx', clock, 62, 70)
    big += repeat('X.....x.X.......', clock, 70, 78, last='X...X...X.X.XXXX') + hits((12, 1.0), (12.075, 0.8), (78, 1.0), (78.075, 0.8))
    p.hits('big', 'big', big, -20.5)

    field = roll(float(clock(3)), float(clock(4)) - 0.03, 0.05, 0.9, r, 25, 2.2) + roll(float(clock(5, 8)), float(clock(6)) - 0.03, 0.2, 0.8, r, 25) + roll(float(clock(7)), float(clock(8)) - 0.03, 0.15, 1.0, r, 25)
    field += repeat('x.goxgo.x.oox.o. x.goxgo.x.xoxoxo', clock, 16, 32, (0.5, 0.95)) + roll(float(clock(23, 8)), float(clock(24)), 0.2, 0.7, r) + roll(float(clock(30, 8)), float(clock(32)) - 0.02, 0.15, 1.0, r, 25)
    field += repeat('x.ooxoo.x.ooxoo. x.ooxoo.x.xoxoxo', clock, 40, 48, 0.75) + roll(float(clock(58)), float(clock(62)) - 0.03, 0.06, 1.0, r, 25, 2.2) + repeat('X.ooxoo.X.ooxoox X.ooxoo.X.xoxxxx', clock, 62, 70, 0.9)
    p.hits('field', 'field', field, -24.5, loose=0.004)

    # ---- the band
    kick = repeat('X...xxX.X..xX..x X....xxxX....xxx', clock, 4, 8, last='X.....xxX...XXXX') + [h for a, b in ((8, 12), (32, 40)) for h in repeat('X..X..X...X..Xx. X..X..X.X.X.X.X.', clock, a, b)]
    kick += repeat('X.xxX.x.X.xxX.x. X.xxX.x.X.xxXxxx', clock, 40, 48) + grid('X..xx.xxX..xX.X. X...............', clock, 48) + repeat('X...X...X...X...', clock, 60, 62, (0.55, 0.8), last='X.X.X.X.XXXXXXXX')
    kick += repeat('X.xxX.xxX.xxX.xx X.xxX.xxX.xxXxxx', clock, 62, 70) + repeat('X.....xx..xx.xx. X.....xxX.xx.xx.', clock, 70, 78, last='X...X...X.X.XXXX')
    # Every fourth bar of the riff leaves its second half to the toms.
    snare = repeat('........X.......', clock, 4, 8, last='........X...XXXX') + [h for a, b in ((8, 12), (32, 40)) for h in repeat('....X..g.g..X... ....X..g....X..g ....X..g.g..X... ....X..g........', clock, a, b)]
    snare += repeat('....X..g.g..X..g ....X..g....X.oo', clock, 40, 48) + grid('....X..g....X... X...............', clock, 48) + repeat('....X..g.g..X..g ....X..g.g..X.xx', clock, 62, 70)
    snare += repeat('........X....... ........X.....g.', clock, 70, 78, last='....X...X.X.XXXX')
    p.hits('kick', 'kick', kick + hits((12, 1.0), (78, 1.0)), -21)
    p.hits('snare', 'snare', snare + hits((12, 1.0), (78, 1.0)), -19, late=0.003)
    p.hits('hat', 'hat', [h for a, b in ((8, 12), (32, 40)) for h in repeat('x.o.x.o.x.o.x.o.', clock, a, b, 0.8)] + [h for a, b in ((4, 8), (70, 77)) for h in repeat('x...x...x...x...', clock, a, b)], -33, where=-0.35)
    p.hits('crash', 'crash', hits((4, 1.0), (4.5, 0.6), (5, 0.85), (5.5, 0.6), (6, 1.0), (6.5, 0.6), (7, 0.9), (8, 1.0), (10, 0.8), (12, 1.0), (16, 0.5), (24, 0.6), (32, 1.0), (36, 0.8), (40, 1.0), (44, 0.85), (49, 0.9),
                                  (62, 1.0), (64, 0.7), (66, 0.9), (68, 0.7), (70, 1.0), (72, 0.8), (74, 1.0), (76, 0.8), (77, 0.7), (78, 1.0)), -23.5, where=0.3, loose=0.002)
    p.hits('china', 'china', repeat('x...x...x...x...', clock, 40, 48, 0.7) + repeat('x...x...x...x...', clock, 62, 70, 0.8), -31, where=0.55)
    p.kit_toms([h for bar in (11, 35, 39, 47, 69) for h in tom_run(clock, bar, '0011 2233')], -20)

    half, full = '........X.......', '....x.......X...'
    p.hits('clank', 'clank', repeat(half, clock, 4, 8) + repeat(full, clock, 8, 12) + repeat('....o.......x...', clock, 24, 32, 0.8) + repeat(full, clock, 32, 48) + repeat(full, clock, 62, 70) + repeat(half, clock, 70, 78), -27, where=-0.3)
    anvil = repeat('X.....x.X...x...', clock, 4, 8) + repeat('..o...o...o...x.', clock, 28, 32) + repeat('X...x.x.....x...', clock, 70, 78) + [h for a, b in ((40, 48), (62, 70)) for h in repeat('..x...o...x...o.', clock, a, b)]
    p.hits('anvil', 'anvil', anvil, -30, where=0.5, power=1.1)

    blows = [(float(clock(b)), clock.bar * 1.6, [ROOT, ROOT + 7, ROOT + 12], 'open', 1.1) for b in (12, 78)]
    strokes = strokes_of(riff(OPENING, clock, 4, ROOT), riff(RIFF_END, clock, 8, ROOT), riff(RIFF, clock, 32, ROOT), riff(RIFF_END, clock, 36, ROOT), riff(UNDER_THEME, clock, 40, ROOT), riff(STOP, clock, 48, ROOT),
                         riff(UNDER_THEME_AGAIN, clock, 62, ROOT), riff(HEAVY, clock, 70, ROOT), blows)
    p.guitars(strokes, ROOT, -17.5, ride=p.curve([(3.9, -1), (7.9, -1), (8, 0), (61.9, 0), (62, -1), (69.9, -1), (70, 0)]))
    p.bass(low_line(strokes), ROOT - 12, -19)
    p.lead(picked(line(CLIMB_GUITAR, 74), clock), ROOT, -19, where=0.2)

    # ---- machines
    notes = figure(MACHINE, 8, ROOT, times=4) + figure(MACHINE, 24, ROOT, times=16) + [(b, l, n, 1.0 if m == '!' else 0.68) for b, l, n, m in running(head + theme + second + climb, 30, '0 0 3 0 0 2 3 0')]
    notes += figure('0> . . . . . . . 0 . . . . . . .', 54, ROOT, times=4) + figure('0> . 0 . 0 . 0 . 0> . 0 . 0 . 1 .', 58, ROOT, times=2) + figure(MACHINE, 60, ROOT, times=2)
    p.sequence(sorted(notes), -26, [(4, 480), (8, 300), (12, 260), (24, 130), (31, 420), (32, 260), (40, 330), (49, 330), (54, 90), (58, 120), (62, 700), (66, 330), (78, 380)], 31, sub=0.3)

    # ---- people
    forces = [(0, 0.3), (2, 0.25), (3.9, 0.85), (4, 0.9), (12, 1.0), (13.5, 0.3), (15, 0.45), (16, 0.45), (24, 0.65), (32, 0.8), (40, 0.85), (48, 0.85), (50, 0.3), (58, 0.45), (62, 0.9), (78, 1.0), (79.5, 0.3), (81, 0.45)]
    low = running(march + men, 43, '0 . 0 0 . 0 2 .') + running(theme, 43, '0 . 0 0 0 . 0 0') + running(head + second + climb, 43, '0 0 0 0')
    long = line("C2:16> | C2:16< | Ab1:16< | G1:16>", 12)
    quiet = line(UNDER_ALONE, 51)
    p.strings('celli', again(sorted(low + moved(long, tones=12) + quiet + line('C3:16 | Db3:16<', 2))), forces, -25)
    p.strings('basses', again(sorted(moved(low, tones=-12) + long + moved(quiet, tones=-12) + line('C2:16 | Db2:16<', 2))), forces, -27, name='contrabasses')
    middle = line(MIDDLE_ALONE, 51)
    p.strings('violas', again(sorted(running(head + theme + second + climb, 55, '3 2 1 2') + middle + line('G3:16 | Ab3:16<', 2) + line('Eb4:16>', 12))), forces, -28)
    p.strings('seconds', again(sorted(running(head + second + climb, 67, '1 3 2 3') + moved(middle, tones=12) + line('F4:16<', 3) + line('G4:16>', 12))),
              [(3, 0.3), (3.9, 0.8), (4, 0.85), (12, 1), (13, 0.5), (50, 0.2), (59, 0.3), (62, 0.85), (78, 1)], -28)
    high = moved(line(HEAD, 4), tones=12) + line('C5:16>', 12) + line('Ab5:16~ | G5:8~ Ab5:8~ | Ab5:8~ G5:8~ | G5:16~', 28) + moved(line(ALONE, 51), tones=12) + line('G5:16< | G5:16<', 59) + line(ABOVE, 62) + line(CLIMB, 70)
    p.strings('violins', again(high), [(4, 0.9), (12, 1), (13, 0.5), (28, 0.3), (32, 0.6), (50, 0.22), (56, 0.35), (61.9, 0.6), (62, 0.9), (78, 1)], -26, ride=p.curve([(4, 1), (12, 1), (13, 0), (61.9, 0), (62, 2.5), (69.9, 2.5), (70.5, 1)]))

    horns = line('F3:16<', 3) + line(MEN_HEAD, 4) + line('C4:16>', 12) + line('C4:6 Db4:2 C4:4 G3:4 | Ab3:16>', 13) + line(MEN, 16) + line(MEN, 24) + line(MEN, 40) + line(MEN, 62) + moved(line(CLIMB, 70), tones=-12)
    p.brass('horns', again(horns), [(3, 0.2), (3.9, 0.8), (4, 0.9), (12, 1.0), (12.9, 0.8), (13, 0.32), (16, 0.45), (24, 0.6), (31, 0.75), (40, 0.85), (62, 0.95), (78, 1.0), (78.9, 0.8), (79, 0.32), (81, 0.4)], -23,
            ride=p.curve([(12.8, 0), (13, 3.5), (15, 3), (16, 0), (78.8, 0), (79, 3.5), (81, 3)]))
    deep = line('Db3:16<', 3) + line(BASS_HEAD, 4) + line(STABS, 8) + line('C3:16>', 12) + line(BASS, 24) + line(STABS, 36) + line(BASS, 40) + line(BASS_AGAIN, 62) + line(CLIMB_BASS, 70)
    p.brass('trombones', again(deep), [(3, 0.2), (3.9, 0.8), (4, 0.9), (12, 1.0), (24, 0.5), (32, 0.8), (40, 0.8), (62, 0.95), (78, 1.0)], -23)
    p.brass('tuba', again(moved(line(BASS_HEAD, 4) + line('C3:16>', 12) + line(BASS, 40) + line(BASS_AGAIN, 62) + line(CLIMB_BASS, 70), tones=-12)), [(4, 0.85), (12, 1.0), (40, 0.8), (78, 1.0)], -27)
    p.brass('trumpets', again(line(HEAD, 4) + line(HIGH_STABS, 8) + line('C5:16>', 12) + line(HIGH_STABS, 36) + line(THEME, 62) + line(CLIMB, 70)), [(4, 0.85), (12, 1.0), (32, 0.8), (62, 0.8), (78, 1.0)], -25)

    p.choir('men', {'tenors': (line(MEN, 24), 'oaoeoaou'), 'basses': (moved(line(MEN, 24), tones=-12), 'oaoeoaou')}, [(24, 0.45), (28, 0.65), (32, 0.8)], -21)
    words = 'aoaeoaoe'
    p.choir('choir', {'sopranos': (again(line(HEAD, 4) + line('C5:16>', 12) + line(THEME, 40) + line(THEME, 62) + line(CLIMB, 70)), words),
                      'altos': (again(line(ALTO_HEAD, 4) + line('G4:16>', 12) + line(ALTO, 40) + line(ALTO_AGAIN, 62) + line(CLIMB_ALTO, 70)), words),
                      'tenors': (again(line(TENOR_HEAD, 4) + line('Eb4:16>', 12) + line(TENOR, 40) + line(TENOR_AGAIN, 62) + line(CLIMB_TENOR, 70)), words),
                      'basses': (again(line(BASS_HEAD, 4) + line('C3:16>', 12) + line(BASS, 40) + line(BASS_AGAIN, 62) + line(CLIMB_BASS, 70)), words)},
            [(4, 0.85), (12, 1.0), (40, 0.75), (48, 0.8), (62, 0.9), (70, 0.9), (74, 1.0), (78, 1.0)], -19.5)
    p.choir('alone', {'sopranos': (line(ALONE, 51), 'u'), 'altos': (middle, 'u')}, [(51, 0.25), (58, 0.4)], -29, breath=1.6, far=-6)
    p.shouts([3.75, 7.75, 31.75, 35.75, 39.75, 61.75, 69.75], -20)

    kettle = hits(*((b, 0.9) for b in (4, 6, 8, 12, 32, 40, 62, 66, 70, 72, 74, 76, 78)))
    kettle += roll(float(clock(2, 8)), float(clock(4)) - 0.05, 0.05, 0.85, r, 15) + roll(float(clock(60)), float(clock(62)) - 0.05, 0.1, 0.9, r, 15) + roll(float(clock(77, 8)), float(clock(78)) - 0.05, 0.3, 0.9, r, 15)
    p.hits('kettle', 'kettle', kettle, -26, maker=dict(base=65.4), where=-0.2)

    # ---- joints between the parts
    crash_take = drums.crash(rng('back'), 0.9)
    p.lead_in('risers', [(4, 1.0, lambda: synth.riser(6.0, 4, 220, 9000, 2.6, tone='C3')), (16, 0.35, lambda: synth.riser(4.8, 1, 200, 4000)), (32, 1.0, lambda: synth.riser(4.8, 2, 250, 9000, tone='C3')),
                         (62, 1.0, lambda: synth.riser(9.6, 3, 200, 10000, 2.6, tone='C3'))], -25)
    p.lead_in('backwards', [(b, g, lambda: pan(synth.backwards(crash_take, 1.8), 0)) for b, g in ((4, 1.0), (8, 0.8), (12, 0.8), (24, 0.5), (40, 1.0), (62, 1.0), (70, 1.0), (78, 0.8))], -24)
    p.placed('impacts', again([(4, 1.0, lambda: synth.impact(3)), (12, 1.1, lambda: synth.impact(5)), (32, 0.9, lambda: synth.impact(1)), (49.0, 1.0, lambda: synth.impact(2)), (62, 1.0, lambda: synth.impact(3)), (70, 0.7, lambda: synth.impact(4))]),
             -19, hall=-12, bus='drums')
    return p


MASTER = dict(ride=[(0, 5), (3, 4.5), (4, -0.8), (7.9, -0.8), (8, 1.8), (11.9, 1.8), (12, 0), (12.6, 0), (13.6, 4), (15, 3.5), (16, 2.5), (23, 2), (24, 0.5), (31.9, 0), (32, 2), (39.9, 2), (40, 0.5), (49, 0.5), (50, 3), (58, 2), (62, 0),
                    (70, -0.7), (77.9, -0.7), (78, 0), (78.6, 0), (79.6, 4), (81, 3.5)])
ABOUT = '远处的雷声和一个孤零零的电台信号，十秒后全军第一次亮相，随即只剩回响；然后队伍从远处走近，军鼓、男声合唱、吉他全部压上来，中间突然安静，再以更大的阵势回来。C 小调，每分钟 100 拍。'
SETTINGS = dict(id='menu', title=dict(zh='铁幕之夜', en='Night at the Iron Line', es='Noche en la línea de hierro'), use=['menu'])
