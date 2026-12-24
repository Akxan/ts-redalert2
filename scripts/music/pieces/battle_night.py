"""Night operation. B flat minor, 110 beats a minute.

Everything stands on one rhythm of 3 + 3 + 4 + 3 + 3 sixteenths: first a pulse one rather feels, at the end the whole orchestra. Bars: 0 night air, 4 pulse
and muted strings, 12 tune whispered by the horns, 20 by the cellos, 28 second tune with voices, 36 a siren and everybody holds his breath, 40 closing in,
56 contact, 72 gone, 76 pulse, 84 = 4.
"""
import drums
import guitar
import synth
from arrange import chords, chug, line, repeat, roots, running, tom_run, voices
from core import Clock, moved, pan, rng
from drums import roll
from notation import figure, riff
from score import Piece, echo, low_line, strokes_of

BPM, ROOT = 110, 34
BACK, ROUND = 4, 80
LOOP = (6.25, 86.25)
BARS = 86.6
PARTS = [(0, 4), (4, 12), (12, 20), (20, 28), (28, 36), (36, 40), (40, 48), (48, 56), (56, 64), (64, 72), (72, 76), (76, 84), (84, 86)]

TUNE = "Bb3:6 C4:2 Db4:8 | C4:6 A3:2 Bb3:8 | Gb3:6 Ab3:2 A3:8 | Bb3:16 | F4:6 Eb4:2 Db4:8 | Eb4:6 C4:2 Db4:8 | Gb4:6 F4:2 Eb4:4 Db4:4 | C4:8 A3:8"
UNDER = 'Bbm:16 | F7:8 Bbm:8 | Gb:8 F:8 | Bbm:16 | Bbm:16 | Ebm:16 | Gb:16 | F7:16'
SECOND = "Db4:4 Bb4:8 Ab4:4 | Ab4:12 F4:4 | Gb4:4 Bb4:8 Ab4:4 | F4:16 | Db5:6 C5:2 Bb4:4 Gb4:4 | Gb4:6 Ab4:2 Bb4:4 C5:4 | Eb5:6 C5:2 A4:8 | Bb4:16"
UNDER_SECOND = 'Gb:16 | Db:16 | Ebm:16 | Bbm:16 | Gb:16 | Ebm:16 | F7:16 | Bbm:16'
PLUCKS = "0 . . 0 . . 3 . . . 2 . . 0 . . | 0 . . 0 . . 7 . . . 8 . 7 . . ."
PLUCKS_TOO = "12 . . 0 . . 3 . . . 2 . . 11 . . | 0 . . 12 . . 7 . . . 8 . 7 . 3 ."
PULSE = '0> . . 0 . . 0 . . . 0> . . 0 . .'
# Two bars that come nearer half tone by half tone: (bar, half tones up), the last two wait on the fifth.
CLOSER = ((40, 0), (42, 0), (44, 1), (46, 0), (48, 0), (50, 1), (52, 2), (54, -5))


def compose():
    clock = Clock(BPM)
    p = Piece('battle_night', clock, BARS)
    r = rng('night')
    first = {a: chords(UNDER, a) for a in (12, 20, 56)}
    second = {a: chords(UNDER_SECOND, a) for a in (28, 64)}
    s16 = clock.beat / 4

    # ---- air
    p.sound('wind', lambda: synth.wind(p.n, 121, 150, 520), -38, ride=p.curve([(0, 0), (12, -4), (28, -10), (36, 0), (40, -4), (55, -60), (71, -60), (72.5, 0), (87, 0)]))
    p.sound('radio', lambda: pan(synth.np.tanh(synth.radio(p.n, 122) * 0.7), 0.5), -41, far=-8, ride=p.curve([(0, -4), (1, 0), (6, -10), (12, -60), (35, -60), (36.5, 0), (40, -6), (46, -60), (72, -60), (73, 0), (80, -6), (86, -10), (87, -10)]))
    p.placed('siren', [(35.6, 1.0, lambda: synth.siren(21, 123, 130, 370, 10.5, 6)), (71.8, 0.8, lambda: synth.siren(21, 124, 130, 370, 10.5, 7))], -33, far=-4)
    p.sound('drone', lambda: synth.drone(p.n, [34, 41, 46], 125, 170), -30, ride=p.curve([(0, -16), (1, 0), (12, -4), (27, -8), (36, 1), (55, -2), (56, -60), (71, -60), (72.5, 0), (87, -2)]))
    p.placed('thunder', [(36.1, 0.7, lambda: synth.thunder(126, 10, 8)), (72.1, 0.9, lambda: synth.thunder(127, 12, 5))], -30, hall=-12)

    # ---- pulse and small noises
    low = figure(PULSE, 2, ROOT, times=34) + figure(PULSE, 76, ROOT, times=11)
    low += [n for bar, up in CLOSER for n in figure('0> 0 0 0> 0 0 0> 0 0 0 0> 0 0 0> 0 1', bar, ROOT + up, times=2)]
    low += [(b, l, n, 0.95 if m == '!' else 0.6) for b, l, n, m in running(first[56] + second[64], 34, '0 0 3 0 0 3 0 0 0 3 0 0 0 3 0 0')]
    p.sequence(sorted(n for n in low if n[0] < BARS - 0.1), -21, [(2, 90), (4, 115), (12, 135), (28, 190), (36, 90), (40, 130), (48, 280), (55.9, 700), (56, 420), (71.9, 620), (72, 90), (76, 115), (87, 115)], 128, sub=0.4, res=0.4, decay=0.09, bite=2.2,
               bands=(('hp', 28, 2),))
    p.hits('tick', 'tick', repeat('x.o.x.o.x.o.x.o.', clock, 4, 36, 0.7) + repeat('x.......x.......', clock, 36, 40, 0.9) + repeat('x.o.x.o.x.o.x.o.', clock, 40, 56, 0.8) + repeat('x.o.x.o.x.o.x.o.', clock, 76, 86, 0.7), -39.5, where=0.5, loose=0.0008)
    p.hits('shaker', 'shaker', repeat('o.xoo.xoo.xoo.xo', clock, 8, 36, 0.75) + repeat('o.xoo.xoo.xoo.xo', clock, 44, 72, 0.85) + repeat('o.xoo.xoo.xoo.xo', clock, 80, 84, 0.7), -36.5, where=-0.6)
    p.hits('brush', 'brush', repeat('....X.......X..o', clock, 12, 36, 0.8) + repeat('....X.......X..o', clock, 40, 48, 0.8), -30, where=-0.1)

    def plucks():
        """Strings damped with the ball of the hand, far down the neck, and what the houses send back."""
        parts = [riff(PLUCKS, clock, a, ROOT + 12) for a in [*range(4, 20, 2), 28, 32, *range(76, 86, 2)]] + [riff(PLUCKS_TOO, clock, a, ROOT + 12) for a in (20, 22, 24, 26, 30, 34, *range(40, 56, 2))]
        strokes = [s for s in strokes_of(*parts) if s[0] < p.seconds - 0.3]
        dry = guitar.track(strokes, guitar.drop_tuned(ROOT + 12), p.n, 'plucks', 'edge', gain=0.6)
        return pan(dry, -0.35) + 0.5 * echo(dry, s16 * 3, 0.5, 6, 400, 2600)
    p.sound('plucks', plucks, -26, bus='band', hall=-13, bands=(('hp', 140, 2), ('peak', 2600, 2, 1.0)), ride=p.curve([(4, -2), (12, 0), (36, 0), (40, -3), (55, 1), (56, -60), (75, -60), (76, -2), (87, -2)]))
    p.glass('drops', [(b + k * 3 / 16, 0.2, n, 0.9 - 0.13 * k) for b, n in ((1, 82), (3, 77), (10, 85), (18, 82), (26, 82), (36, 82), (37, 85), (38, 85), (39, 81), (73, 82), (75, 77), (81, 85)) for k in range(4)], -34, 129, decay=0.6, index=1.3, far=-6)

    # ---- drums
    heart = repeat('X..x............', clock, 2, 28, 0.6) + repeat('X..X..X...X.....', clock, 28, 36, 0.75) + repeat('X..x............', clock, 36, 40, 0.9) + repeat('X..X..X...X..X..', clock, 40, 56, (0.6, 1.0)) + repeat('X..x............', clock, 72, 87, 0.65)
    p.hits('deep', 'deep', heart, -23.5, power=1.1)
    p.hits('kick', 'kick', repeat('X..X..X...X..X.. X..X..X...X..Xxx', clock, 56, 72), -21)
    p.hits('snare', 'snare', repeat('........X....... ........X....x.x', clock, 56, 72, last='........X.X.XXXX') + roll(float(clock(54)), float(clock(56)) - 0.04, 0.08, 0.95, r, 20, 2), -20)
    p.hits('cold', 'cold', repeat('........X.......', clock, 28, 36, 0.8) + repeat('........X.......', clock, 44, 56, 0.85) + repeat('........X.......', clock, 56, 72, 0.9), -26, hall=-10)
    p.hits('big', 'big', repeat('X..x..x...x..x..', clock, 44, 56, (0.5, 0.95)) + repeat('X..X..X...X..X..', clock, 56, 72) + [(float(clock(72)), 1.0), (float(clock(36)), 0.7)], -21, maker=dict(base=56))
    p.hits('field', 'field', repeat('x.ooxoo.x.ooxoxo x.ooxoo.xoxoxoxo', clock, 40, 56, (0.15, 0.7)) + repeat('x.ooxoo.x.ooxoxo x.ooxoo.xoxoxxxx', clock, 56, 72, 0.85), -26, loose=0.004)
    p.hits('hat', 'hat', repeat('x...x...x...x...', clock, 56, 72, 0.8), -32, where=0.35)
    p.hits('crash', 'crash', [(float(clock(b)), s) for b, s in ((56, 1), (60, 0.8), (64, 1), (68, 0.8), (70, 0.7), (72, 1))], -24, where=0.3)
    p.kit_toms(tom_run(clock, 59, '0011 2233') + tom_run(clock, 63, '012 012 012 0123 333'.replace(' ', '')[:16]) + tom_run(clock, 67, '0011 2233'), -19.5)
    p.hits('clank', 'clank', repeat('................ ..........X..x..', clock, 12, 36, 0.6) + repeat('X..x..x...x..x..', clock, 56, 72, 0.8), -30, where=0.4, hall=-10)
    kettle = roll(float(clock(39)), float(clock(40)) - 0.05, 0.05, 0.4, r, 14) + roll(float(clock(55)), float(clock(56)) - 0.05, 0.1, 1.0, r, 15) + [(float(clock(b, s)), 0.9) for b in range(56, 72) for s in (0, 10)]
    p.hits('kettle', 'kettle', kettle, -25, maker=dict(base=58.27), where=-0.2)

    # ---- band
    tune_text, at = chug(first[56] + second[64], 'r+ - - r+ - - r+ - r r r+ - - r+ - -', ROOT, high=10)
    main = strokes_of(riff(tune_text, clock, at, ROOT), [(float(clock(72)), clock.bar * 1.5, [ROOT, ROOT + 7, ROOT + 12], 'open', 1.05)])
    p.guitars(main, ROOT, -18)
    walk = [(float(clock(b)), float(clock.bar * l) * 2.6, [n], 'open', 0.9 if m == '!' else 0.7) for b, l, n, m in running(first[12] + first[20] + second[28], 34, '0 . . 0 . . 2 . . . 0 . . 3 . .')]
    p.bass(strokes_of(walk, low_line(main, 0)), ROOT - 12, -21, sub=0.35, growl=0.8, ride=p.curve([(12, -3), (28, -1), (55.9, -1), (56, 0), (87, 0)]))

    # ---- people
    force = [(12, 0.25), (20, 0.32), (28, 0.42), (36, 0.3), (40, 0.35), (48, 0.5), (55.9, 0.85), (56, 0.9), (64, 0.95), (72, 1.0), (73, 0.3)]
    p.brass('horns', line(TUNE, 12), [(12, 0.3), (20, 0.4)], -27, name='whisper', hall=-2)
    p.brass('horns', line(TUNE, 56) + line(SECOND, 64) + line("Bb3:16>", 72), force, -21.5, hall=-5)
    p.brass('trombones', roots(first[56], 41, '!') + roots(second[64], 41, '!') + line("Bb2:16>", 72) + line("Bb2:12< r:4 | r:16 | B2:12< r:4 | r:16 | C3:12< r:4 | r:16 | F3:16< | A3:16<", 48), force, -24)
    p.brass('tuba', roots(first[56] + second[64], 29) + line("Bb1:16>", 72), force, -27)
    p.brass('trumpets', moved(line(TUNE, 56), tones=12) + line(SECOND, 64), [(56, 0.8), (72, 0.95)], -21)
    close_in = line("Bb3:3' Bb3:3' C4:4' Bb3:3' Db4:3' | Bb3:3' Bb3:3' Gb4:4' F4:3' Db4:3'", 40)
    stairs = [n for bar, up in CLOSER[:-1] for n in moved(close_in, bars=bar - 40, tones=up)] + line("C4:3' C4:3' Eb4:4' C4:3' F4:3' | C4:3' C4:3' A4:4' F4:3' Eb4:3'", 54)
    p.strings('celli', line(TUNE, 20) + roots(second[28], 41), force, -24.5, name='soft celli')
    p.strings('celli', line("Bb2:32< | Gb2:16 | F2:16>", 36) + moved(stairs, tones=-12), [(36, 0.3), (48, 0.5), (56, 0.8)], -26, name='closing celli')
    p.strings('violas', stairs, [(40, 0.35), (48, 0.5), (56, 0.8)], -27, name='closing violas')
    p.strings('celli', running(first[56] + second[64], 46, '0 0 3 0 0 3 0 0 0 3 0 0 0 3 0 0'), force, -25)
    p.strings('basses', roots(second[28], 29) + line("Bb1:32< | Gb1:16 | F1:16>", 36) + roots(first[56] + second[64], 29), force, -27, name='contrabasses')
    p.strings('violas', voices(second[28], 3, 53, 69)[1] + running(first[56] + second[64], 58, '3 2 1 3 2 1 3 2 1 2 3 2 1 3 2 1'), force, -27)
    p.strings('violins', line("F5:16~ | Eb5:8~ F5:8~ | Gb5:8~ F5:8~ | F5:16~ | F5:16~ | Eb5:16~ | Db5:16~ | C5:16~", 20) + line("F5:32~ | Gb5:16~ | F5:16~", 36), [(20, 0.25), (40, 0.3)], -32, name='trembling violins')
    p.strings('violins', line(SECOND, 28), [(28, 0.4), (36, 0.55)], -25, name='soft violins')
    p.strings('violins', line("F5:32~ | F#5:32~ | G5:32~ | A5:16~ | C6:16~", 48) + moved(line(TUNE, 56), tones=24) + moved(line(SECOND, 64), tones=12), [(48, 0.3), (55.9, 0.8), (56, 0.85), (72, 1.0)], -23.5)
    low_voice, middle, high = voices(second[28] + chords('Bbm:32 Gb:16 F:16', 36), 3, 53, 70)
    p.choir('breath', {'sopranos': (high, 'uuuo'), 'altos': (middle, 'uuuo'), 'tenors': (low_voice, 'uuuo')}, [(28, 0.35), (36, 0.3), (40, 0.2)], -28, breath=1.6, far=-8)
    low_voice, middle, high = voices(first[56] + second[64], 3, 53, 70)
    p.choir('choir', {'sopranos': (line(SECOND, 64), 'aoeo'), 'altos': (high, 'aoeo'), 'tenors': (middle, 'aoeo'), 'basses': (roots(first[56] + second[64], 41), 'aoeo')}, [(56, 0.8), (72, 0.95)], -21)
    p.shouts([55.875, 63.875], -22)

    take = drums.crash(rng('back'), 0.9)
    p.lead_in('risers', [(28, 0.4, lambda: synth.riser(6, 131, 200, 4000)), (56, 1.0, lambda: synth.riser(17, 132, 180, 9500, 3.0, tone='Bb2'))], -26)
    p.lead_in('backwards', [(b, g, lambda: pan(synth.backwards(take, 1.6), 0)) for b, g in ((12, 0.4), (36, 0.8), (56, 1.0), (64, 0.9), (72, 0.9))], -25)
    p.placed('impacts', [(b, g, lambda: synth.impact(133)) for b, g in ((36, 0.8), (56, 1.0), (72, 1.1))], -22, bus='drums', hall=-10)
    return p


MASTER = dict(ride=[(0, 3), (4, 2.5), (12, 1.5), (28, 0.5), (36, 2), (40, 1), (55.9, 0), (56, 0), (71.9, 0), (72.5, 2), (76, 2.5), (87, 2.5)])
ABOUT = '只有脉搏、闷音拨弦和压低的圆号，远处警报响起时全场屏住呼吸，然后突然接火。降 B 小调，每分钟 110 拍。'
SETTINGS = dict(id='battle-night', title=dict(zh='夜间行动', en='Night Operation', es='Operación nocturna'), use=['battle'])
