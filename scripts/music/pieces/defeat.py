"""Defeat. C minor, 66 beats a minute: what is left of the tune of the menu when nobody marches any more.

Bars: 0 last blow and wind, 1 the tune on cellos, 5 violins and women, 9 a horn that gives up, 13 the transmitter breaks off, 14 the last bell.
"""
import drums
import synth
from arrange import chords, dying, line, roots, voices
from core import Clock, moved, pan, rng
from drums import roll
from score import Piece

BPM = 66
BARS = 15.5
PARTS = [(0, 1), (1, 5), (5, 9), (9, 13), (13, 15.5)]

LOW = "C4:6 Db4:2 C4:4 G3:4 | Ab3:8 G3:8 | C4:6 Db4:2 Eb4:4 F4:4 | G4:12> r:4"
HIGH = "Ab4:6 G4:2 F4:4 Db4:4 | Eb4:8 C4:8 | Db4:6 C4:2 B3:4 D4:4 | C4:16"
UNDER = 'Cm:16 | Ab:8 G:8 | Cm:8 Fm:8 | G:16 | Db:16 | Eb:8 Ab:8 | Db:8 G:8 | Cm:16'
GIVES_UP = "Eb4:8 D4:4 C4:4 | Ab3:12> r:4 | F3:6 G3:2 Ab3:4 B3:4 | C4:16>"
UNDER_END = 'Ab:16 | Fm:16 | Fm:8 G:8 | Cm:16 | Cm:32'


def compose():
    clock = Clock(BPM, slower=[(0, 1), (8, 1), (12, 0.88), (15, 0.8)])
    p = Piece('defeat', clock, BARS, tail=5.0)
    r = rng('defeat')
    under = chords(UNDER, 1) + chords(UNDER_END, 9)

    p.sound('wind', lambda: synth.wind(p.n, 171, 160, 900), -31, ride=p.curve([(0, 0), (2, -5), (8, -7), (13, 0), (14.5, 1), (16.5, -14)]))
    p.sound('drone', lambda: synth.drone(p.n, [24, 36, 43], 172, 190), -28, ride=p.curve([(0, 0), (4, -4), (12, -2), (14.5, -4), (16, -30)]), works=-12)
    p.placed('thunder', [(0.05, 1.0, lambda: synth.thunder(173, 13, 3)), (8.6, 0.5, lambda: synth.thunder(174, 11, 7))], -26, hall=-12)
    p.bells('tower', drums.tower_bell, [(0.02, 48, 1.0), (4, 48, 0.55), (8, 48, 0.6), (12, 48, 0.7), (14, 48, 1.0)], -25, where=0.25, wide=0.0, far=-5)
    heart = [(float(clock(b, s)), v) for b, k in ((1, 0.8), (2, 0.75), (3, 0.7), (4, 0.7), (5, 0.75), (6, 0.7), (7, 0.65), (8, 0.6), (9, 0.5), (10, 0.42), (11, 0.32)) for s, v in ((0, k), (2.5, k * 0.7))]
    p.hits('big', 'big', [(0.05, 1.0)] + heart + [(float(clock(14)), 0.9)], -21, maker=dict(base=52), power=1.1)
    p.hits('field', 'field', roll(float(clock(4, 8)), float(clock(5)) - 0.03, 0.05, 0.3, r, 21) + roll(float(clock(8, 8)), float(clock(9)) - 0.03, 0.04, 0.22, r, 21), -33, hall=-6)

    force = [(1, 0.15), (3, 0.38), (4, 0.5), (5, 0.45), (7, 0.6), (9, 0.4), (12, 0.25), (15, 0.2)]
    low, middle, high = (dying(part, 13) for part in voices(under, 3, 48, 65))
    p.strings('celli', line(LOW, 1), [(1, 0.3), (2, 0.4), (4, 0.5)], -19.5, name='tune')
    p.strings('celli', [n for n in low if n[0] >= 5], force, -23)
    p.strings('violas', middle, force, -26)
    p.strings('seconds', high, force, -27)
    p.strings('violins', moved(line(HIGH, 5), tones=12) + line("C5:16 | C5:16 | C5:8 B4:8 | C5:32>", 9), [(5, 0.5), (7.5, 0.65), (9, 0.3), (13, 0.15), (15, 0.1)], -24)
    p.strings('basses', dying(roots(under, 24), 13), force, -25, name='contrabasses')
    p.brass('horns', line(LOW, 1)[4:] + line(GIVES_UP, 9), [(2, 0.25), (5, 0.35), (9, 0.45), (13, 0.15)], -25, hall=-3)
    p.brass('trombones', line("C3:16> | r:16 | r:16 | G2:16<", 1) + line("Db3:16 | Eb3:8 Ab2:8 | Db3:8 G2:8 | C3:16>", 5) + line("C2:32>", 13), [(1, 0.35), (4, 0.3), (5, 0.4), (8, 0.5), (13, 0.35), (15, 0.3)], -27)
    p.choir('choir', {'sopranos': (line(HIGH, 5), 'uouo'), 'altos': ([n for n in middle if 5 <= n[0] < 9], 'uouo'), 'tenors': ([n for n in low if 5 <= n[0] < 9], 'uouo')},
            [(5, 0.35), (8, 0.55), (9, 0.3)], -25, breath=1.5, far=-6)

    def last_call():
        """The rhythm of the tune once more on the key; the third time it stops in the middle."""
        s = clock.beat / 4 / 0.82
        tones = [(0, 5.4 * s), (6 * s, 1.5 * s), (8 * s, 3.4 * s), (12 * s, 3.4 * s), (17.5 * s, 5.4 * s), (23.5 * s, 1.5 * s), (25.5 * s, 1.1 * s)]
        return pan(synth.signal_tone(tones, 175, 783.99), 0.3)
    p.placed('key', [(12.6, 1.0, last_call)], -36, far=-2, hall=-10, bands=(('lp', 2300, 2), ('hp', 420, 2)))
    p.sound('radio', lambda: pan(synth.np.tanh(synth.radio(p.n, 176) * 0.7), 0.3), -44, ride=p.curve([(0, -60), (12, -60), (12.5, 0), (14.4, 0), (14.6, -60), (16.5, -60)]), far=-10)
    return p


MASTER = dict(tilt=(('high', 3500, 3),), ride=[(0, 1), (1, 0), (5, 0.5), (8, 0.5), (9, 0), (13, -0.5), (15.5, -0.5)])
ABOUT = '大炮停了，只剩风声和大提琴拉出的主题残句，圆号放弃了，电台的信号断在半句。C 小调，每分钟 66 拍，有结尾不循环。'
SETTINGS = dict(id='defeat', title=dict(zh='陷落', en='Fallen', es='Caída'), use=['defeat'])
