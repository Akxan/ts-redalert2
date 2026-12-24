"""Credits. The tune of the menu after the war: 84 beats a minute, C minor, a plain second instead of the lowered one, and at the very end C major.

Bars: 0 two guitars, 8 tune on horns, 16 women over the slow line of the cellos, 24 drums and the tune on violins, 32 a guitar sings, 40 the climb with choir,
48 the tune with everybody, 56 home, 61 the last call of the transmitter, answered this time.
"""
import drums
import guitar
import synth
from arrange import chords, chug, dying, line, repeat, roots, running, tom_run, voices
from core import Clock, moved, pan, rng, rms
from drums import roll
from notation import riff
from score import Piece, echo, low_line, picked, strokes_of

BPM, ROOT = 84, 36
BARS = 63
PARTS = [(0, 8), (8, 16), (16, 24), (24, 32), (32, 40), (40, 48), (48, 56), (56, 60), (60, 63)]

UNDER = 'Cm:16 | Abmaj7:16 | Eb:16 | Bb:16 | Cm:16 | Ab:16 | Fm:16 | G:16'
TUNE = "C5:6 D5:2 C5:4 G4:4 | Ab4:8 G4:8 | Bb4:6 D5:2 Eb5:4 F5:4 | F5:12 D5:4 | Eb5:6 D5:2 C5:4 G4:4 | Ab4:8 C5:8 | C5:6 Bb4:2 Ab4:4 C5:4 | D5:8 B4:8"
OTHER = "G4:8 C5:4 D5:4 | Eb5:12 C5:4 | Bb4:8 G4:8 | F4:16 | G4:8 C5:4 D5:4 | Eb5:8 Ab5:8 | G5:6 F5:2 Eb5:4 C5:4 | D5:16"
CELLO = "C3:16 | C3:8 Ab2:8 | G2:16 | F2:8 Bb2:8 | Eb3:16 | C3:8 Eb3:8 | F3:8 C3:8 | B2:8 D3:8"
SOLO = "C5:8! D5:4_ Eb5:4~ | G5:8< F5:4_ Eb5:4 | D5:4 Eb5:2_ D5:2_ Bb4:8~ | F4:4 Bb4:4 D5:8~ | Eb5:6! F5:2_ G5:8~ | C6:8< Bb5:4_ Ab5:4 | Ab5:4 G5:4_ F5:4 Eb5:4 | D5:8~ G5:8~"
CLIMB = "C5:4 Eb5:8 D5:4 | D5:12 F5:4 | Eb5:8 D5:4 C5:4 | C5:8 Bb4:8 | C5:4 Eb5:8 Ab5:4 | G5:4 F5:8 D5:4 | G5:8 F5:4 Eb5:4 | D5:16"
UNDER_FULL = UNDER.replace('Abmaj7:16', 'Ab:8 Cm:8')     # with everybody the held G wants a chord of its own
UNDER_CLIMB = 'Ab:16 | Bb:16 | Cm:16 | Fm:8 Gm:8 | Ab:16 | Bb:16 | Eb:16 | G:16'
HOME = "C5:6 D5:2 E5:8 | F5:8 E5:4 D5:4 | E5:12 D5:4 | C5:32>"
UNDER_HOME = 'C:16 | F:16 | C:8 G:8 | C:32'


def compose():
    clock = Clock(BPM, slower=[(0, 1), (55, 1), (56, 0.92), (59, 0.8), (63, 0.72)])
    p = Piece('credits', clock, BARS, tail=5.0)
    r = rng('credits')
    under = {a: chords(UNDER_FULL if a in (24, 48) else UNDER, a) for a in (0, 8, 16, 24, 32, 48)}
    climb, home = chords(UNDER_CLIMB, 40), chords(UNDER_HOME, 56)

    # ---- the place
    p.sound('wind', lambda: synth.wind(p.n, 181, 160, 700), -40, ride=p.curve([(0, 0), (8, -5), (22, -12), (25, -60), (55, -60), (58, -4), (61, 0), (64, -10)]))
    p.placed('thunder', [(0.05, 0.7, lambda: synth.thunder(182, 12, 9))], -36, hall=-10)

    def call(marks, seed):
        s = clock.beat / 4
        return lambda: synth.signal_tone([(a * s, l * s) for a, l in marks], seed, 783.99)
    rhythm = ((0, 5.4), (6, 1.5), (8, 3.4), (12, 3.4))
    p.placed('key', [(1, 0.8, call(rhythm, 183)), (5, 0.6, call(rhythm, 184)), (60.6, 1.0, call(rhythm, 185))], -38, far=-3, hall=-8, bands=(('lp', 2300, 2), ('hp', 420, 2)))
    p.placed('answer', [(61.7, 1.0, lambda: pan(synth.signal_tone([(a * clock.beat / 4, l * clock.beat / 4) for a, l in rhythm], 186, 659.26), -0.5))], -40, far=-1, hall=-8, bands=(('lp', 1900, 2), ('hp', 420, 2)))

    # ---- two guitars with little gain
    shape = '0 . 2 . 3 . 4 . 5 . 4 . 3 . 2 .'
    broken = running(under[0] + under[8] + under[16] + under[32], 48, shape) + running(home, 48, shape)
    strokes = [(float(clock(b)), clock.bar * 0.8, [n], 'open', 0.62 if m == '!' else 0.45) for b, l, n, m in broken if b < 59]
    strokes += [(float(clock(59, 2 * i)), 6.0, [n], 'open', 0.5 - 0.05 * i) for i, n in enumerate((48, 55, 60, 64, 67, 72))]

    def clean():
        out = p.zeros()
        for k, side in enumerate((-0.6, 0.6)):
            x = guitar.track(strokes, guitar.drop_tuned(ROOT), p.n, f'clean{k}', 'edge', tune=(-3, 3)[k], loose=0.007, gain=0.16, pull=0.3, tip=0.5)
            out += pan(x / rms(x) * 0.1, side)
        return out + 0.35 * echo(out, clock.beat * 0.75, 0.4, 5, 300, 2600)
    p.sound('clean', clean, -27, strokes, bus='band', hall=-9, works=-14, bands=(('hp', 95, 2), ('peak', 230, 2, 0.8), ('peak', 1000, -5, 0.9), ('peak', 2450, -5, 1.3), ('high', 3500, 2)),
            ride=p.curve([(0, 2), (8, 0), (16, 0), (23, -2), (32, -4), (40, -60), (56, 0), (64, 0)]))

    # ---- drums
    slow = 'X.....x...X..... X.....x...X...x.'
    p.hits('deep', 'deep', repeat(slow, clock, 24, 40, 0.9), -22)
    p.hits('kick', 'kick', repeat('X.....x.X.x..... X.....x.X.x...xx', clock, 32, 56, last='X...X...X.X.XXXX') + [(float(clock(56)), 1.0)], -21)
    p.hits('snare', 'snare', repeat('........X....... ........X.....g.', clock, 24, 40, 0.8, last='........X...X.XX') + repeat('....X.......X... ....X.......X..g', clock, 40, 56, last='....X...X.X.XXXX') + [(float(clock(56)), 1.0)], -21, hall=-14)
    p.hits('hat', 'hat', repeat('x...x...x...x...', clock, 24, 32, 0.7) + repeat('x.o.x.o.x.o.x.o.', clock, 32, 40, 0.75), -33, where=-0.3)
    p.hits('ride', 'ride', repeat('x...x.x.x...x.x.', clock, 40, 56, 0.8), -32, where=0.4)
    p.hits('shaker', 'shaker', repeat('o.x.o.x.o.x.o.x.', clock, 16, 32, 0.6), -37, where=0.6)
    p.hits('crash', 'crash', [(float(clock(b)), s) for b, s in ((24, 0.5), (32, 0.8), (40, 1), (44, 0.8), (48, 1), (50, 0.6), (52, 0.9), (54, 0.6), (56, 1))], -24.5, where=0.3)
    p.kit_toms(tom_run(clock, 31, '0.1.2.33') + tom_run(clock, 39, '0011 2233') + tom_run(clock, 47, '01 12 2333') + tom_run(clock, 51, '0011 2233'), -21)
    p.hits('big', 'big', repeat('X...............', clock, 16, 32, 0.45) + repeat('X.......X.......', clock, 40, 56, 0.95) + [(float(clock(b)), s) for b, s in ((56, 1.0), (57, 0.5), (58, 0.4), (59, 0.6))], -22)
    p.hits('field', 'field', repeat('x...x.oox...x.o. x...x.oox.oxx.xx', clock, 48, 56, 0.75) + roll(float(clock(39)), float(clock(40)) - 0.04, 0.05, 0.7, r, 21), -27, loose=0.004)
    kettle = [(float(clock(b, s)), 0.85) for b in range(40, 56) for s in (0, 12)] + roll(float(clock(47)), float(clock(48)) - 0.05, 0.15, 0.9, r, 15) + roll(float(clock(55)), float(clock(56)) - 0.05, 0.15, 1.0, r, 15) + [(float(clock(56)), 1.0)]
    p.hits('kettle', 'kettle', kettle, -25.5, maker=dict(base=65.4), where=-0.2)

    # ---- band
    everything = under[24] + under[32] + climb + under[48]
    text, at = chug(climb + under[48], 'r+ - - - r r . r r+ - - - r r . r', ROOT)
    light, at2 = chug(under[24] + under[32], 'r+ - - - - - - - r+ - - - - - - -', ROOT)
    heavy = strokes_of(riff(text, clock, at, ROOT), [(float(clock(56)), float(clock(57.9) - clock(56)), [36, 43, 48], 'open', 1.0)])
    p.guitars(strokes_of(riff(light, clock, at2, ROOT), heavy), ROOT, -19, ride=p.curve([(24, -8), (32, -5), (39.9, -4), (40, 0), (64, 0)]))
    ground = [(float(clock(b)), float(clock(b + l * 0.96) - clock(b)), [n], 'open', 0.8) for b, l, n, _ in roots(under[24] + under[32], 24)]
    p.bass(strokes_of(ground, low_line(heavy)), ROOT - 12, -21.5, sub=0.45, growl=0.7)
    p.lead(picked(line(SOLO, 32), clock), ROOT, -21, where=0.1, hall=-8)
    p.lead(picked(line("Eb5:8! F5:8~ | Ab5:8~ G5:8 | Bb5:12~ G5:4_ | F5:16~ | Eb5:6! F5:2_ G5:8~ | Ab5:8 C6:8< | C6:8~ Ab5:8_ | G5:16~", 48), clock), ROOT, -22.5, name='above', where=-0.4)

    # ---- people
    force = [(8, 0.12), (11, 0.42), (16, 0.45), (24, 0.55), (32, 0.5), (39.9, 0.75), (40, 0.85), (48, 0.95), (56, 0.9), (57, 0.45), (59, 0.35), (63, 0.2)]
    p.brass('horns', moved(line(TUNE, 8), tones=-12), [(8, 0.28), (9.5, 0.45), (16, 0.5)], -23.5, name='lonely horns', hall=-3)
    p.brass('horns', moved(line(CLIMB, 40), tones=-12) + moved(line(TUNE, 48), tones=-12) + moved(line(HOME, 56), tones=-12), force, -22.5, hall=-4)
    p.brass('trombones', roots(climb + under[48], 43) + [(56, 2, 48, '>')], force, -25)
    p.brass('tuba', roots(climb + under[48], 31) + [(56, 2, 36, '>')], force, -27)
    p.brass('trumpets', line(TUNE, 48) + [(56, 1, 72, '>')], [(48, 0.85), (56, 0.9)], -26)
    p.strings('celli', [n for n in roots(under[8], 43)] + line(CELLO, 16) + running(under[24] + under[32], 43, '0 . 2 . 3 . 2 . 4 . 3 . 2 . 3 .') + running(climb + under[48], 43, '0 0 3 0 2 0 3 0') + dying(voices(home, 3, 48, 64)[0], 59), force, -24)
    p.strings('basses', roots(under[8] + under[16] + everything, 31) + dying(roots(home, 31), 59), force, -27, name='contrabasses')
    p.strings('violas', voices(under[8] + under[16] + under[24] + under[32], 3, 53, 69)[1] + running(climb + under[48], 55, '3 2 1 2') + dying(voices(home, 3, 53, 69)[1], 59), force, -27)
    p.strings('seconds', voices(under[8] + under[16] + under[24] + under[32], 3, 55, 72)[2] + running(climb + under[48], 67, '0 1 2 1') + dying(voices(home, 3, 55, 72)[2], 59), force, -28)
    p.strings('violins', line(TUNE, 24), [(24, 0.6), (32, 0.7)], -22, name='warm violins')
    p.strings('violins', moved(line(CLIMB, 40), tones=12) + moved(line(TUNE, 48), tones=12) + moved(line(HOME, 56), tones=12), force, -24)
    _, middle, high = (dying(part, 59) for part in voices(climb + under[48] + home, 3, 53, 70))
    p.choir('women', {'sopranos': (line(OTHER, 16), 'uooa'), 'altos': (voices(under[16], 2, 55, 67)[1], 'uooa')}, [(16, 0.4), (22, 0.55), (24, 0.45)], -23, breath=1.4, far=-8)
    p.choir('choir', {'sopranos': (line(CLIMB, 40) + line(OTHER, 48) + line(HOME, 56), 'aoeaoaoe'), 'altos': (high, 'aoeaoaoe'), 'tenors': (middle, 'aoeaoaoe'), 'basses': (dying(roots(climb + under[48] + home, 40), 59), 'aoeaoaoe')}, force, -19.5)
    p.pad('pad', voices(under[0] + under[8], 3, 55, 72) , -31, [(0, 300), (8, 500), (16, 300)], 187, attack=1.0, release=1.2, ride=p.curve([(0, -4), (4, 0), (12, -4), (16, -8), (17, -60), (64, -60)]))
    p.bells('tubes', drums.tube_bell, [(40, 72, 0.7), (44, 72, 0.6), (48, 72, 0.8), (52, 75, 0.7), (56, 72, 0.9), (59, 72, 0.6), (60.5, 67, 0.4)], -25, where=0.3)

    take = drums.crash(rng('back'), 0.9)
    p.lead_in('backwards', [(b, g, lambda: pan(synth.backwards(take, 2.0), 0)) for b, g in ((24, 0.6), (32, 0.7), (40, 1.0), (48, 0.9), (56, 0.9))], -25)
    p.placed('impacts', [(b, g, lambda: synth.impact(188)) for b, g in ((40, 0.8), (56, 0.9))], -24, bus='drums', hall=-10)
    return p


MASTER = dict(ride=[(0, 4), (8, 3), (16, 2.5), (24, 1), (32, 0.5), (39.9, 0), (40, 0), (56, 0), (57.5, 2), (59, 4), (63, 5)])
ABOUT = '战争之后的主菜单主题：两把清音吉他、圆号、女声，鼓慢慢进来，吉他独唱，全员合奏，最后停在 C 大调上，电台终于有了回应。每分钟 84 拍，有结尾不循环。'
SETTINGS = dict(id='credits', title=dict(zh='余烬', en='Embers', es='Brasas'), use=['credits'])
