"""Cold frequency. F minor, 128 beats a minute.

Machines talk to machines: a transmitter gives the rhythm, a deep beat takes it over. Bars: 0 short wave, 4 beat behind a wall, 12 beat, 28 chords and
glass, 44 nobody there but the wireless and one voice of air, 60 guitars, 76 everything, 92 the beat alone, 96 = 4.
"""
import drums
import synth
from arrange import chords, chug, key_track, line, repeat, roots, running, voices
from core import Clock, eq, hz, moved, pan, rng
from drums import roll
from notation import figure, riff
from score import Piece, echo, low_line, picked

BPM, ROOT = 128, 41
BACK, ROUND = 4, 92
LOOP = (7, 99)
BARS = 99.6
PARTS = [(0, 4), (4, 12), (12, 28), (28, 44), (44, 60), (60, 76), (76, 92), (92, 96), (96, 99)]
UNDER = 'Fm:32 | Ab:32 | Db:32 | Eb:16 C:16'
TUNE = "C5:12 Db5:4 | C5:8 Ab4:8 | Eb5:12 Db5:4 | C5:8 Bb4:8 | Ab4:12 Bb4:4 | C5:8 F5:8 | Eb5:12 Db5:4 | C5:8 E5:8"
HIGH = "F5:16 | Ab5:16 | C6:16 | Bb5:16 | Ab5:16 | F5:16 | G5:16 | G5:16"


def compose():
    clock = Clock(BPM)
    p = Piece('battle_cold', clock, BARS)
    r = rng('cold')
    s16 = clock.beat / 4
    under = [c for a in range(28, 92, 8) for c in chords(UNDER, a)]

    # ---- short wave
    p.sound('radio', lambda: pan(synth.np.tanh(synth.radio(p.n, 81)), -0.3), -36, far=-12,
            ride=p.curve([(0, -10), (0.5, 0), (4, -3), (12, -12), (28, -60), (43.5, -60), (45, 0), (58, -4), (61, -60), (91, -60), (93, -8), (96, -3), (100, -3)]))
    calls = [(1, 1.0), (3, 0.8), (6, 0.7), (10, 0.7), (45, 1.0), (49, 0.8), (53, 0.8), (57, 0.8), (98, 0.7)]
    p.sound('key', lambda: key_track(p, calls, 698.46, seed=82, where=-0.4), -35, calls, far=-6, hall=-12)

    def chatter():
        """The transmitter as a drum: short tones in the rhythm of the beat, two stations that answer each other."""
        out = p.zeros()
        rhythm = 'x..x.x..x.x..x.. ..x..x.x....x.xx'.replace(' ', '')
        for bar in [*range(12, 28, 2), *range(60, 92, 2)]:
            for i, c in enumerate(rhythm):
                if c == 'x':
                    high = i >= 16
                    tone = synth.signal_tone([(0, 0.55 * s16)], 83 + i % 5, hz(89 if high else 77))
                    synth.add(out, pan(tone, 0.55 if high else -0.55), float(clock(bar, i)), 0.8 if i % 4 else 1.0)
        dry = eq(out, ('lp', 2600, 2))
        return dry + 0.6 * echo(dry, s16 * 3, 0.4, 5, 500, 2400)
    p.sound('chatter', chatter, -34, hall=-16, duck=3)
    p.sound('drone', lambda: synth.drone(p.n, [29, 41, 48], 84, 220), -29, ride=p.curve([(0, -20), (1, 0), (12, -6), (28, -60), (43, -60), (45, 0), (59, 0), (60, -60), (91, -60), (94, -3), (100, 0)]))
    p.sound('hall', lambda: synth.machine_hall(p.n, 85, clock.beat * 4, 43.65), -33, ride=p.curve([(0, 0), (12, -4), (28, -60), (43, -60), (45, 0), (60, -60), (91, -60), (94, 0), (100, 0)]), works=-8)

    # ---- beat
    kick = repeat('X...X...X...X...', clock, 4, 44, last='X...X...X.......') + repeat('X...............', clock, 44, 52, 0.8) + repeat('X.......X.......', clock, 52, 58, 0.8)
    kick += repeat('X...X...X...X...', clock, 60, 96, last='X...X...X...X.X.') + repeat('X...X...X...X...', clock, 96, 100)
    p.hits('kick', 'deep', kick, -20, power=1.0)
    p.hits('hard', 'kick', repeat('X...X...X...X...', clock, 60, 92), -26, key=False)
    snare = repeat('....X.......X...', clock, 12, 44, last='....X.......X.xx') + repeat('....X.......X...', clock, 60, 92, last='....X...X.X.XXXX') + roll(float(clock(58)), float(clock(60)) - 0.05, 0.1, 0.95, r, 17)
    p.hits('snare', 'cold', snare, -22, hall=-15)
    p.hits('hat', 'hat', repeat('x.oxo.x.x.oxo.xo', clock, 12, 28, 0.6) + repeat('xoxoxoxoxoxoxoxo', clock, 28, 44, 0.65) + repeat('xoxoxoxoxoxoxoxo', clock, 60, 96, 0.7), -33, where=0.3)
    p.hits('open', 'hat', repeat('..X...X...X...X.', clock, 4, 44, 0.8) + repeat('..X...X...X...X.', clock, 60, 100, 0.85), -32, maker=dict(open_time=0.13), where=-0.3)
    p.hits('shaker', 'shaker', repeat('o.xoo.xoo.xoo.xo', clock, 20, 44, 0.8) + repeat('o.xoo.xoo.xoo.xo', clock, 76, 92, 0.8), -35, where=0.6)
    p.hits('pipe', 'pipe', repeat('......X......... ..........X..x..', clock, 12, 44, 0.8) + repeat('......X......... ..........X..x..', clock, 60, 96, 0.9), -33, maker=dict(base=349.2), where=0.4, hall=-10)
    p.hits('clank', 'clank', repeat('................ ............X..x', clock, 4, 44, 0.8) + repeat('....X.......X...', clock, 60, 92, 0.9), -29, where=-0.4)
    p.hits('crash', 'crash', [(float(clock(b)), s) for b, s in ((12, 0.8), (28, 0.9), (44, 0.8), (60, 1), (68, 0.8), (76, 1), (84, 0.8), (92, 0.7))], -26, where=0.3)
    p.hits('big', 'big', repeat('X.........x..... X.....x...x...x.', clock, 52, 60, (0.5, 0.9)) + repeat('X.......X.....x.', clock, 60, 92, 0.8), -24)

    # ---- machines
    one, two = '0> . 0 0 . 0 0 . 12> . 0 0 . 3 1 .', '0> 0 . 0 0 . 0 12 0> 0 . 0 1 . 3 .'
    low = figure(one + ' | ' + two, 4, 41, times=12) + figure('0> . . . . . . . . . . . . . . .', 44, 41, times=8) + figure(one, 92, 41, times=8)
    low += [(b, l, n, 0.95 if m == '!' else 0.62) for b, l, n, m in running(under, 34, '0 . 0 3 . 0 0 . 3 . 0 0 . 2 0 .') if b < 44 or 60 <= b]
    p.sequence(sorted(n for n in low if n[0] < BARS - 0.1), -20.5, [(4, 75), (11.5, 160), (12, 240), (20, 420), (28, 340), (43.9, 900), (44, 70), (52, 70), (60, 420), (76, 650), (91.9, 900), (92, 240), (96, 75), (100, 100)],
               86, sub=0.6, res=0.5, decay=0.085, bite=3.0)
    p.glass('glass', [(b, l, n, 0.8 if m == '!' else 0.5) for b, l, n, m in running(under, 65, '0 2 4 1 3 5 2 4 0 3 5 2 4 1 3 2') if 28 <= b < 44 or 76 <= b < 92], -29, 87, decay=0.22, width=1.2, works=-14)
    p.glass('drops', [(b + k * 3 / 16, 0.2, n, 0.9 - 0.12 * k) for b, n in ((44, 77), (46, 84), (48, 80), (50, 77), (52, 77), (54, 84), (56, 87), (58, 89)) for k in range(4)], -33, 88, decay=0.7, index=1.4, far=-6)
    p.pad('pad', voices(under + chords('Fm:64 Fm:64', 4) + chords('Fm:60', 96), 4, 53, 77), -25, [(4, 260), (28, 700), (44, 420), (59.5, 2600), (60, 900), (76, 1500), (92, 300), (100, 260)], 89, attack=0.5, release=0.7,
          ride=p.curve([(4, -10), (12, -6), (28, 0), (92, -6), (96, -10), (100, -10)]))

    # ---- people and strings
    p.theremin(line(TUNE, 44) + line(TUNE, 52), [(44, 0.5), (52, 0.65), (60, 0.8)], -25, 0.15)
    p.strings('violins', line(HIGH, 36) + line(HIGH, 52) + moved(line(TUNE, 76) + line(TUNE, 84), tones=12), [(36, 0.35), (44, 0.4), (52, 0.3), (59.9, 0.8), (60, 0.7), (76, 0.8), (92, 0.9)], -25)
    p.strings('violas', running(under, 53, '0 . 0 2 . 0 1 . 0 . 0 2 . 1 0 .')[32 * 8:], [(28, 0.4), (60, 0.75), (92, 0.9)], -29)
    p.strings('celli', moved(line(TUNE, 76) + line(TUNE, 84), tones=-12), [(76, 0.75), (92, 0.9)], -26)
    low_voice, middle, high = voices(under[20:], 3, 52, 70)
    late = [n for n in high if n[0] >= 60], [n for n in middle if n[0] >= 60], [n for n in low_voice if n[0] >= 60]
    p.choir('choir', {'sopranos': (late[0], 'u'), 'altos': (late[1], 'u'), 'tenors': (late[2], 'o'), 'basses': ([n for n in roots(under, 41) if n[0] >= 60], 'o')}, [(60, 0.55), (76, 0.75), (92, 0.9)], -24, breath=1.5)

    # ---- guitars
    wall = [c for c in under if c[0] >= 60]
    text, at = chug(wall, 'r . r r . r r . r r . r r+ - r+ -', ROOT, high=10)
    p.guitars(riff(text, clock, at, ROOT), ROOT, -19, dark=2.0, duck=2.0)
    p.bass(low_line(riff(text, clock, at, ROOT), 12), ROOT - 12, -22, sub=0.0, growl=1.3)
    p.lead(picked(moved(line("F4:16~ | Eb4:16~ | F4:16~ | Ab4:16~ | F4:16~ | Db4:16~ | Eb4:16~ | E4:16~", 84), tones=0), clock), ROOT, -23, where=-0.3)

    take = drums.crash(rng('back'), 0.9)
    p.lead_in('risers', [(12, 0.7, lambda: synth.riser(7.5, 90, 300, 8000)), (28, 0.5, lambda: synth.riser(3.75, 91, 300, 8000)), (60, 1.0, lambda: synth.riser(15, 92, 200, 11000, 2.8, tone='F3'))], -25)
    p.lead_in('backwards', [(b, 1.0, lambda: pan(synth.backwards(take, 1.4), 0)) for b in (12, 28, 44, 60, 76)], -24)
    p.placed('impacts', [(b, g, lambda: synth.impact(93)) for b, g in ((12, 0.6), (44, 1.0), (60, 1.0), (76, 0.7), (96, 0.6))], -23, bus='drums', hall=-12)
    return p


MASTER = dict(tilt=(('peak', 48, -1.5, 1.0),), ride=[(0, 2), (4, 1), (12, 0), (44, 1), (59.5, 0), (60, 0), (92, 0.5), (96, 1), (100, 1)])
ABOUT = '电台的滴答声变成节拍：机器底鼓、低音序列、玻璃般的琶音，中段只剩电波和一条特雷门琴的旋律。F 小调，每分钟 128 拍。'
SETTINGS = dict(id='battle-cold', title=dict(zh='冷波频率', en='Cold Frequency', es='Frecuencia fría'), use=['battle'])
