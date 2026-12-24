"""Tank rush. D minor, 150 beats a minute.

Engines start, then the pedal stays down. Bars: 0 engines and hi-hat, 4 riff on a machine beat, 12 full, 28 chorus with two leading guitars, 44 picked up and
down over a galloping snare, 60 chorus with choir, 76 sirens and half the speed, 80 the same with weight, 92 last chorus with strings, 108 riff, 116 = 4.
"""
import numpy as np

import drums
import synth
from arrange import chords, chug, line, repeat, roots, running, tom_run, voices
from core import Clock, moved, pan, rng, times
from drums import roll
from engine import diesel
from notation import figure, riff
from score import Piece, low_line, picked, strokes_of

BPM, ROOT = 150, 38
BACK, ROUND = 4, 112
LOOP = (7, 119)
BARS = 119.6
PARTS = [(0, 4), (4, 12), (12, 28), (28, 44), (44, 60), (60, 76), (76, 80), (80, 92), (92, 108), (108, 116), (116, 119)]

RIFF = ("0 . 0 0 0 . 0 0 1+ - . 0 3+ - . 0 | 0 . 0 0 0 . 0 0 7+ - . 7 6+ - . 6 | 0 . 0 0 0 . 0 0 1+ - . 0 3+ - . 0 | 0 . 0 0 0 . 0 0 8+ - . 8 7+ - 6+ -")
TURN = ("0 . 0 0 0 . 0 0 1+ - . 0 3+ - . 0 | 0 . 0 0 0 . 0 0 7+ - . 7 6+ - . 6 | 3 . 3 3 3 . 3 3 5+ - . 5 6+ - . 6 | 7+ - . 7 8+ - . 8 7c 7c 6c 6c 3c 3c 1c 1c")
FAST = ' | '.join([' '.join(['0t'] * 16), ' '.join(['3t'] * 8 + ['1t'] * 8), ' '.join(['0t'] * 16), ' '.join(['6t'] * 8 + ['5t'] * 4 + ['1t'] * 4),
                   ' '.join(['0t'] * 16), ' '.join(['3t'] * 8 + ['5t'] * 8), ' '.join(['6t'] * 8 + ['5t'] * 8), ' '.join(['3t'] * 4 + ['1t'] * 4 + ['0t'] * 4 + ['1t'] * 4)])
SLOW = ("0+ - - - - - 0 0 . 0 0 . 1+ - - - | 0+ - - - - - 0 0 . 0 0 . 6+ - - - | 0+ - - - - - 0 0 . 0 0 . 1+ - - - | 3+ - - - 1+ - - - 0 0 . 0 0 0 . 0")
SLOW_END = ("0+ - - - - - 0 0 . 0 0 . 1+ - - - | 0+ - - - - - 0 0 . 0 0 . 6+ - - - | 8+ - - - - - 8 8 . 8 8 . 7+ - - - | 7+ - - - - - 7 7 7 7 7 7 7c 7c 7c 7c")
SONG = "A4:6 D5:6_ E5:4_ | F5:12~ D5:4_ | E5:6 C5:6_ G4:4_ | Bb4:12~ A4:4_ | A4:6 D5:6_ F5:4_ | G5:6< F5:6_ D5:4_ | Eb5:8 G5:8< | E5:8~ C#5:8~"
SECOND = "F4:6 A4:6_ C5:4_ | D5:12~ Bb4:4_ | C5:6 G4:6_ E4:4_ | G4:12~ F4:4_ | F4:6 A4:6_ D5:4_ | D5:6 D5:6 Bb4:4_ | Bb4:8 Eb5:8< | C#5:8~ A4:8~"
OVER_SLOW = "A4:12 Bb4:4 | A4:12 Ab4:4 | F4:12 G4:4 | A4:4 G4:4 F4:8 | A4:12 Bb4:4 | D5:12 C5:4 | D5:12 C#5:4 | C#5:16<"
UNDER = 'Dm:16 | Bb:16 | C:16 | Gm:16 | Dm:16 | Bb:16 | Eb:16 | A:16'


def tones(text):
    """The line without the marks of the guitar."""
    return ' '.join(t.rstrip("_~<") for t in text.split())


def compose():
    clock = Clock(BPM)
    p = Piece('battle_rush', clock, BARS)
    r = rng('rush')
    chorus = {a: chords(UNDER, a) + chords(UNDER, a + 8) for a in (28, 60, 92)}

    def engines():
        out = p.zeros()
        for k, (bar, seconds, side) in enumerate(((0, 8.5, -0.5), (0.5, 7.5, 0.5), (75, 12, 0.0))):
            t = times(seconds)
            rpm = 620 + 1500 * np.clip((t - 1.2 - 0.5 * k) / 4.5, 0, 1) ** 1.5
            x = diesel(np.random.default_rng(70 + k), seconds, rpm, np.clip(t / 5, 0.2, 1), 12)
            synth.add(out, pan(synth.fade(x.astype('float32'), 0.8, 2.0), side), float(clock(bar)))
        return out
    p.sound('engines', engines, -24, works=-10, bands=(('hp', 45, 2), ('lp', 3500, 1)))
    p.sound('radio', lambda: pan(synth.np.tanh(synth.radio(p.n, 71)), 0.3), -40, far=-10, ride=p.curve([(0, 0), (12, -60), (76, -60), (77, 0), (91, 0), (92, -60), (120, -60)]))
    p.placed('siren', [(76, 1.0, lambda: synth.siren(25, 72, 146.8, 440, 12.8, 3))], -31, far=-6)

    # ---- drums
    kick = repeat('X...X...X...X...', clock, 2, 12) + repeat('X...X...X...X...', clock, 116, 120)
    kick += repeat('X.xxX.xxX.xxX.xx', clock, 12, 28, last='X.xxX.xxXxxxXxxx') + repeat('X.x.X.xxX.x.X.xx X.x.X.xxX.xxXxxx', clock, 28, 44)
    kick += repeat('X...X...X...X.x.', clock, 44, 60, last='X...X...XxxxXxxx') + repeat('XxxxXxxxXxxxXxxx', clock, 60, 76, 0.95)
    kick += repeat('X.....xx.xx.X...', clock, 80, 90) + repeat('X...X...X...X... X.X.X.X.XXXXXXXX', clock, 90, 92, 0.9) + repeat('XxxxXxxxXxxxXxxx', clock, 92, 108) + repeat('X.xxX.xxX.xxX.xx', clock, 108, 116)
    snare = repeat('............x... ............x.xx', clock, 4, 12, 0.7) + repeat('....X.......X..g', clock, 12, 28, last='....X...X.X.XXXX') + repeat('....X.......X...', clock, 28, 44, last='....X...X.XXXXXX')
    snare += repeat('..X...X...X...X.', clock, 44, 60, 0.9, last='..X...X.XXXXXXXX') + repeat('....X.......X...', clock, 60, 76) + repeat('........X.......', clock, 80, 90, last='........X...x.xx')
    snare += roll(float(clock(90)), float(clock(92)) - 0.03, 0.2, 0.95, r, 20) + repeat('....X.......X..g', clock, 92, 116, last='....X...X.X.XXXX') + repeat('............x... ............x.xx', clock, 116, 120, 0.7)
    hat = repeat('x.o.x.o.x.o.x.o.', clock, 0, 12, (0.5, 0.8)) + repeat('x.o.x.o.x.o.x.o.', clock, 12, 28, 0.8) + repeat('x.x.x.x.x.x.x.x.', clock, 44, 60, 0.8) + repeat('x.o.x.o.x.o.x.o.', clock, 108, 120, 0.8)
    p.hits('kick', 'kick', kick, -20)
    p.hits('snare', 'snare', snare, -19.5, maker=dict(base=205, tight=1.15), late=0.001)
    p.hits('hat', 'hat', hat, -32, where=-0.35)
    p.hits('open', 'hat', repeat('..X...X...X...X.', clock, 4, 28, 0.8) + repeat('..X...X...X...X.', clock, 108, 120, 0.8), -33, maker=dict(open_time=0.16), where=-0.3)
    p.hits('china', 'china', repeat('x...x...x...x...', clock, 28, 44, 0.8) + repeat('x...x...x...x...', clock, 60, 76, 0.85) + repeat('x...x...x...x...', clock, 92, 108, 0.9) + repeat('X...............', clock, 80, 92, 0.8), -30, where=0.5)
    p.hits('crash', 'crash', [(float(clock(b)), s) for b, s in [(12, 1), (16, 0.7), (20, 0.9), (24, 0.7), (28, 1), (32, 0.8), (36, 0.9), (40, 0.8), (44, 1), (48, 0.7), (52, 0.9), (56, 0.7), (60, 1), (64, 0.8), (68, 0.9), (72, 0.8),
                                                                (76, 1), (84, 0.8), (92, 1), (96, 0.8), (100, 1), (104, 0.8), (108, 1), (112, 0.8)]], -24, where=0.3)
    toms = []
    for bar, cells in ((19, '0011 2233'), (35, '0011 2233'), (43, '0000 1111 2222 3333'), (51, '01 01 23 23'), (67, '0011 2233'), (75, '0012 0012 0123 2333'), (99, '0011 2233'), (107, '0101 1212 2323 3333')):
        toms += tom_run(clock, bar, cells)
    p.kit_toms(toms, -20)
    p.hits('big', 'big', repeat('X.......X.......', clock, 12, 28, 0.7) + repeat('X.....X.....X...', clock, 28, 44, 0.8) + repeat('X.....X.....X...', clock, 60, 76, 0.85) + repeat('X.....x...x.X.x.', clock, 76, 92)
           + repeat('X.....X.....X...', clock, 92, 108, 0.95), -22)
    p.hits('clank', 'clank', repeat('....X.......X...', clock, 4, 28, 0.8) + repeat('X.......X..x..x.', clock, 76, 92, 0.9) + repeat('....X.......X...', clock, 108, 120, 0.8), -27, where=-0.3)
    p.hits('pipe', 'pipe', repeat('..x..x..x..x..x.', clock, 44, 60, 0.7) + repeat('......x.....x... ..x...x...x...x.', clock, 76, 92, 0.8), -32, where=0.55)

    # ---- guitars and bass
    under = {}
    for a in chorus:
        text, at = chug(chorus[a], 'r+ - - r r . r r r+ - - r r . r r', ROOT)
        under[a] = riff(text, clock, at, ROOT)
    verse = strokes_of(riff(RIFF, clock, 12, ROOT), riff(RIFF, clock, 16, ROOT), riff(RIFF, clock, 20, ROOT), riff(TURN, clock, 24, ROOT))
    full = strokes_of(riff(RIFF, clock, 8, ROOT), verse, under[28], riff(FAST, clock, 44, ROOT), riff(FAST, clock, 52, ROOT), under[60], riff(SLOW_END, clock, 80, ROOT), riff(SLOW, clock, 84, ROOT),
                      riff(SLOW_END, clock, 88, ROOT), under[92], riff(RIFF, clock, 108, ROOT), riff(TURN, clock, 112, ROOT))
    p.guitars(full, ROOT, -17.5, loose=0.0028, ride=p.curve([(27.9, 0), (28, -1.2), (43.9, -1.2), (44, 0), (59.9, 0), (60, -1), (75.9, -1), (76, 0), (91.9, 0), (92, -1), (107.9, -1), (108, 0)]))
    thin = strokes_of(riff(RIFF, clock, 4, ROOT), riff(SLOW, clock, 76, ROOT), [s for s in riff(RIFF, clock, 116, ROOT) if s[0] < float(clock(BARS)) - 0.1])
    p.lead(thin, ROOT, -24, name='oneside', tone='brick', where=-0.8, bands=(('hp', 260, 2), ('lp', 3000, 2)), hall=None)
    p.bass(low_line(strokes_of(full, [s for s in thin if s[0] > float(clock(75))])), ROOT - 12, -19.5, growl=1.2)
    song, second = line(SONG, 36) + line(SONG, 60) + line(SONG, 68) + line(SONG, 92) + line(SONG, 100), line(SECOND, 36) + line(SECOND, 68) + line(SECOND, 100)
    p.lead(picked(line(SONG, 28) + song, clock), ROOT, -21, name='lead', where=-0.25)
    p.lead(picked(second, clock), ROOT, -23, name='second', where=0.45)

    # ---- machines
    shape = '0> 12 0 0 12> 0 1 0 0> 12 0 0 12> 3 1 0'
    machine = figure(shape, 2, ROOT, times=26) + figure('0> 0 12 0 0 0 12 0 0> 0 12 0 0 6 5 1', 44, ROOT, times=16) + figure('0> . . 0 . . 0 . . 0> . 0 . 0 1 .', 76, ROOT, times=16) + figure(shape, 108, ROOT, times=12)
    for a in chorus:
        machine += [(b, l, n, 0.95 if m == '!' else 0.6) for b, l, n, m in running(chorus[a], 38, '0 0 3 0 0 3 0 2')]
    p.sequence(sorted(m for m in machine if m[0] < BARS - 0.1), -25, [(2, 90), (4, 160), (12, 420), (28, 520), (44, 260), (60, 700), (76, 110), (90, 500), (92, 800), (108, 420), (116, 160), (120, 200)], 73, sub=0.2, decay=0.07, res=0.45)

    # ---- people
    force = [(28, 0.75), (60, 0.85), (76, 0.7), (92, 0.95), (108, 1.0)]
    all_chords = chorus[60] + chorus[92]
    low, middle, high = voices(all_chords, 3, 54, 75)
    p.choir('choir', {'sopranos': (high, 'aeoa'), 'altos': (middle, 'aeoa'), 'tenors': (low, 'aeoa'), 'basses': (roots(all_chords, 38), 'aeoa')}, force, -21)
    p.brass('trombones', roots(chorus[60] + chorus[92], 38, '!') + line("D3:4! r:12 | r:16 | D3:4! r:8 Eb3:4! | r:16", 76) + line("D3:4! r:12 | r:16 | Bb2:8! r:4 A2:4! | A2:16<", 88), force, -23)
    p.brass('horns', line(OVER_SLOW, 76) + moved(line(tones(SONG), 92) + line(tones(SONG), 100), tones=-12), force, -23.5)
    p.strings('violins', running(chorus[92], 74, '0 1 2 1 3 2 1 2') + moved(line(OVER_SLOW, 84), tones=12), [(84, 0.25), (91.9, 0.8), (92, 0.85), (108, 1)], -26)
    p.strings('seconds', running(chorus[92], 62, '2 1 0 1 2 1 0 1'), force, -28)
    p.strings('celli', running(chorus[60] + chorus[92], 50, '0 . 0 0 0 . 0 0'), force, -27)
    p.shouts([11.75, 27.75, 43.75, 59.75, 75.75, 91.75, 107.75], -20)

    take = drums.crash(rng('back'), 0.9)
    p.lead_in('risers', [(4, 0.6, lambda: synth.riser(5, 74, 300, 7000)), (12, 0.9, lambda: synth.riser(6.4, 75, 300, 9000, tone='D3')), (92, 1.0, lambda: synth.riser(12.8, 76, 200, 10000, 2.6, tone='D3'))], -25)
    p.lead_in('backwards', [(b, 1.0, lambda: pan(synth.backwards(take, 1.2), 0)) for b in (12, 28, 60, 76, 92, 108)], -24)
    p.placed('impacts', [(b, g, lambda: synth.impact(77)) for b, g in ((12, 0.8), (28, 0.6), (76, 1.0), (92, 0.9), (116, 0.8))], -22, bus='drums', hall=-14)
    return p


MASTER = dict(ride=[(0, 1), (4, 0.5), (12, 0), (75.9, 0), (76, -1.5), (79.9, -1.5), (80, 0.5), (90, 0), (92, -0.5), (108, 0), (116, 1), (120, 1)])
ABOUT = '引擎发动，然后油门一直踩到底：飞快的闷音吉他、双踩底鼓、两把主奏吉他的副歌。D 小调，每分钟 150 拍。'
SETTINGS = dict(id='battle-rush', title=dict(zh='履带狂潮', en='Tracks at Full Throttle', es='Orugas a toda máquina'), use=['battle'])
