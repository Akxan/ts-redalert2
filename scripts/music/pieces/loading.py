"""While the map loads: a clock, a wheel and something that comes nearer. G minor, 120 beats a minute, 24 bars round and round."""
import synth
from arrange import chords, key_track, line, repeat, voices
from core import Clock, moved, rng
from drums import roll
from notation import figure
from score import Piece

BPM = 120
BACK, ROUND = 0, 24
LOOP = (2, 26)
BARS = 26.5
PARTS = [(0, 8), (8, 16), (16, 20), (20, 24), (24, 26)]


def compose():
    clock = Clock(BPM)
    p = Piece('loading', clock, BARS)
    r = rng('loading')

    def again(items):
        return items + [(i[0] + ROUND, *i[1:]) for i in items if i[0] < 2.5]

    def hits(pattern, a, b, strong=1.0):
        """Drums in bars, once more after the round."""
        out = repeat(pattern, clock, a, b, strong)
        return out + [(t + float(clock(ROUND)), s) for t, s in out if t < float(clock(2.5)) - 0.01]

    p.hits('tick', 'tick', hits('X...x...X...x...', 0, 24), -32, where=-0.25, loose=0.0008)
    p.hits('tock', 'tick', hits('..x...x...x...x.', 0, 24), -34, maker=dict(tock=True), where=0.25, loose=0.0008)
    p.hits('wheel', 'ratchet', hits('................ ............X...', 0, 24) + hits('......o......... ......o.......o.', 16, 24), -35, where=0.45)
    p.hits('chain', 'chain', [(float(clock(b)), 0.8) for b in (7.75, 15.75)], -36, where=-0.6)

    low = figure('0> . 0 . 0 . 0 . 0> . 0 . 1 . 0 .', 0, 31, times=8) + figure('0> . 0 0 0 . 0 . 0> . 0 0 1 . 3 .', 8, 31, times=8)
    low += figure('0> 0 0 0 0> 0 0 0 0> 0 0 0 1> 0 3 1', 16, 31, times=3) + figure('-5> -5 2 -5 -5> -5 2 -5 -5> -5 2 -5 -4> -5 2 1', 19, 31)
    low += figure('-4> 0 0 0 -4> 0 0 0 -4> 0 0 0 -4> 0 3 1 | -5> -5 2 -5 -5> -5 2 -5 -5> -5 7 -5 -5> 2 7 11', 20, 31, times=2)
    p.sequence(sorted(again(low)), -22, [(0, 85), (8, 130), (16, 210), (22, 520), (23.9, 700), (24, 85), (27, 95)], 41, sub=0.5, decay=0.08, voices=3, hold=0.62)

    heart = hits('X.....o.........', 0, 8, 0.45) + hits('X..x..x.....o...', 8, 16, (0.5, 0.7)) + hits('X..x..x.X.x...x.', 16, 24, (0.7, 1.0)) + [(float(clock(24)), 1.0)]
    p.hits('big', 'big', sorted(heart), -22, maker=dict(base=60), power=1.2)
    field = hits('x.oox.oox.ooxoxo', 16, 23, (0.35, 0.7)) + roll(float(clock(23)), float(clock(24)) - 0.03, 0.3, 1.0, r, 25)
    p.hits('field', 'field', field, -27, loose=0.004)
    p.hits('iron', 'clank', [(float(clock(b)), s) for b, s in ((8, 0.7), (12, 0.5), (16, 0.9), (18, 0.6), (20, 0.9), (22, 0.7), (24, 1.0))], -29, where=0.3)
    p.hits('anvil', 'anvil', repeat('....x.....x.....', clock, 16, 24, (0.5, 0.9)), -33, where=-0.5)

    trip = "G3:3' G3:3' Bb3:2' G3:3' Ab3:3' G3:2'"
    climb = "G3:3' G3:3' Db4:2' C4:3' Bb3:3' Ab3:2'"
    strings = line(' | '.join([trip] * 4 + [climb, trip] * 2), 8) + line(f"""{trip} | {climb} | {trip} | A3:3' A3:3' C4:2' A3:3' Bb3:3' A3:2' |
        Bb3:3' Bb3:3' Eb4:2' Bb3:3' C4:3' Bb3:2' | A3:3' A3:3' D4:2' C4:3' Bb3:3' A3:2' | Bb3:3' Bb3:3' G4:2' F4:3' Eb4:3' D4:2' | D4:3' D4:3' F#4:2' A4:3' F#4:3' D4:2'""", 16)
    force = [(0, 0.3), (8, 0.4), (16, 0.65), (23.9, 0.95), (24, 0.3)]
    p.strings('violas', strings, force, -27)
    p.strings('celli', moved(strings, tones=-12), force, -26)
    p.strings('basses', line("G1:16< | G1:16> | Ab1:16< | Ab1:16>", 4) + line("G1:16 | G1:16 | G1:16 | D1:16 | Eb1:16 | D1:16 | Eb1:16 | D1:16", 16), force, -26, name='contrabasses')
    p.strings('violins', line("D5:16~ | D5:16~ | Eb5:16~ | Eb5:16~ | D5:16~ | E5:16~ | F5:16~ | F#5:16~ | G5:16~ | A5:16~ | Bb5:16~ | C6:16~", 12), [(12, 0.15), (16, 0.35), (23.9, 0.95)], -30, tremor=1.0)
    p.brass('trombones', line("G2:16< | r:16 | G2:16< | r:16", 9) + line("G2:12< r:4 | Db3:12< r:4 | G2:12< r:4 | D3:12< r:4", 16) + line("Eb3:16< | D3:16< | Eb3:16< | D3:16<", 20),
            [(8, 0.5), (16, 0.65), (23.9, 1.0)], -26)
    p.brass('horns', line("G3:12< r:4 | Bb3:12< r:4 | D4:12< r:4 | C4:12< r:4 | Bb3:16< | C4:16< | Eb4:16< | F#4:16<", 16), [(16, 0.5), (23.9, 1.0)], -27)
    calm = voices(chords('Gm:32 Eb:32 Gm:32 Ab:32', 0) + chords('Gm:16 Gdim:16 Gm:16 D7:16 Eb:16 D7:16 Eb:16 D7:16 Gm:40', 16), 3, 55, 72)
    p.pad('pad', calm, -33, [(0, 260), (12, 340), (23.9, 900), (24, 260)], 42, attack=1.2, ride=p.curve([(0, 0), (16, 1), (24, 0)]))
    p.sound('drone', lambda: synth.drone(p.n, [31, 43], 43, 200), -31, ride=p.curve([(0, 0), (16, -4), (23.9, -6), (24, 0), (27, 0)]))
    p.sound('key', lambda: key_track(p, again([(1, 0.8), (5, 1.0)]) + [(11, 0.8)], 783.99, seed=44), -39, again([(1, 0.8), (5, 1.0)]), far=-4)
    p.lead_in('risers', [(16, 0.5, lambda: synth.riser(4, 45, 300, 5000)), (24, 1.0, lambda: synth.riser(8, 46, 250, 9000, 2.8, tone='G3'))], -27)
    p.placed('impacts', [(16, 0.7, lambda: synth.impact(47)), (24, 0.8, lambda: synth.impact(48))], -24, bus='drums', hall=-12)
    return p


MASTER = dict(tilt=(('peak', 49, -2, 1.2), ('high', 5000, 2)), ride=[(0, 1.5), (8, 0.5), (16, 0), (24, 0), (24.5, 1.5), (27, 1.5)])
ABOUT = '钟表、棘轮和越来越近的鼓点，读取地图时的倒计时，四十八秒无缝循环。G 小调，每分钟 120 拍。'
SETTINGS = dict(id='loading', title=dict(zh='倒计时', en='Countdown', es='Cuenta atrás'), use=['loading'])
