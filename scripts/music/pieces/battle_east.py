"""Red steppe. G minor, 112 beats a minute.

Men sing, boots and hands beat time, the brass answers in major, the women mourn, and then everything runs. Bars: 0 bell and drone, 4 tune alone on horn and
dulcimer, 12 men with stamping feet, 20 four voices and drums, 28 fanfare, 36 all with guitars, 44 women, 52 run-up, 56 riff, 64 tune with a high voice above,
72 fanfare with choir, 80 all, 88 = 4.
"""
import drums
import synth
from arrange import chords, line, repeat, roots, running, tom_run, voices
from core import Clock, moved, pan, rng
from drums import roll
from notation import riff
from score import Piece, low_line, strokes_of

BPM, ROOT = 112, 31
BACK, ROUND = 4, 84
LOOP = (6, 90)
BARS = 90.6
PARTS = [(0, 4), (4, 12), (12, 20), (20, 28), (28, 36), (36, 44), (44, 52), (52, 56), (56, 64), (64, 72), (72, 80), (80, 88), (88, 90)]

TUNE = "D4:6 Eb4:2 D4:4 G3:4 | Bb3:6 A3:2 G3:8 | C4:6 D4:2 Eb4:4 G4:4 | F#4:8 D4:8 | G4:6 F4:2 Eb4:4 D4:4 | C4:6 Bb3:2 A3:4 D4:4 | Eb4:4 C4:4 A3:4 F#3:4 | G3:12 r:4"
UNDER = 'Gm:16 | Gm:16 | Cm:16 | D:16 | Eb:16 | Cm:8 D:8 | Cm:8 D7:8 | Gm:16'
FANFARE = "F4:4 Bb4:6 C5:2 D5:4 | C5:6 Bb4:2 A4:4 F4:4 | G4:4 C5:6 D5:2 Eb5:4 | D5:12 r:4 | D5:6 Eb5:2 F5:4 D5:4 | Eb5:6 D5:2 C5:4 G4:4 | Bb4:4 A4:4 C5:4 F#4:4 | G4:12 r:4"
UNDER_FANFARE = 'Bb:16 | F:16 | Cm:16 | Bb:8 D:8 | Gm:16 | Cm:16 | D:16 | Gm:16'
LAMENT = "Bb4:8 A4:4 G4:4 | D5:12 C5:4 | Eb5:8 D5:4 C5:4 | D5:16 | G4:8 A4:4 Bb4:4 | C5:8 A4:8 | Bb4:4 A4:4 G4:4 F#4:4 | G4:16"
UNDER_LAMENT = 'Gm:16 | Bb:16 | Cm:16 | D:16 | Gm:16 | Am7:8 D:8 | Gm:8 D:8 | Gm:16'
ABOVE = "Bb4:16 | D5:16 | Eb5:16 | D5:8 F#5:8 | G5:16 | Eb5:8 D5:8 | C5:8 A4:8 | G4:12 r:4"
RIFF = ("0 . 0 0 0 . 0 0 3+ - 2+ - 0 . 0 0 | 0 . 0 0 0 . 0 0 8+ - 7+ - 11+ - - - | 0 . 0 0 0 . 0 0 3+ - 2+ - 0 . 0 0 | 8+ - - 8 7+ - - 7 2+ - 3+ - 11c 11c 7c 7c")


def off_beats(progression, low, high, mark="'"):
    """The 'chak' after every 'oom': three-part chords on the second half of each beat."""
    out = []
    for part in voices(progression, 3, low, high):
        out.append([(b + (i * 4 + 2) / 16, 2 / 16, n, mark) for b, l, n, _ in part for i in range(round(l * 4))])
    return out


def step_bass(progression, low):
    """Root and fifth in turn on the beats."""
    out = []
    for b, l, root, _ in progression:
        base = low + (root - low) % 12
        out += [(b + i / 4, 1 / 8, base if i % 2 == 0 else base - 5, '!' if i % 2 == 0 else "'") for i in range(round(l * 4))]
    return out


def tremolo(notes, clock, r, rate=12.5):
    """A held tone on struck strings: two hammers in turn."""
    out = []
    for b, l, n, _ in notes:
        at, end, k = float(clock(b)), float(clock(b + l)) - 0.05, 0
        while at < end:
            out.append((at, 0.4, [n], 'open', (0.55 if k else 0.95) * r.uniform(0.85, 1.1)))
            at += r.normal(1, 0.06) / rate
            k += 1
    return out


def compose():
    clock = Clock(BPM)
    p = Piece('battle_east', clock, BARS)
    r = rng('east')
    tune = {a: chords(UNDER, a) for a in (12, 20, 36, 64, 80)}
    fanfare = {a: chords(UNDER_FANFARE, a) for a in (28, 72)}
    lament = chords(UNDER_LAMENT, 44)
    riff_chords = chords('Gm:32 Gm:8 Cm:4 D:4 Gm:16 ' * 2, 56)
    riff_chords = [c for c in riff_chords if c[0] < 64]

    # ---- place
    p.sound('wind', lambda: synth.wind(p.n, 101, 160, 700), -36, ride=p.curve([(0, 0), (12, -6), (20, -60), (43, -60), (45, 0), (52, -4), (56, -60), (87, -60), (89, 0), (91, 0)]))
    p.bells('bell', drums.tower_bell, [(b, 43, g) for b, g in ((0, 0.9), (2, 0.7), (4, 0.6), (44, 0.9), (48, 0.7), (52, 0.8), (88, 0.6))], -30, where=0.35, wide=0.0, far=-8)
    p.choir('low', {'basses': (line("G2:32 G2:32 | G2:32 G2:32 | G2:32 G2:32", 0) + moved(line("G2:32 G2:16", 0), bars=88), 'uo'), 'tenors': (line("D3:32 D3:32 | D3:32 Eb3:16 D3:16 | D3:32 D3:32", 0) + moved(line("D3:32 D3:16", 0), bars=88), 'uo')},
            [(0, 0.35), (12, 0.4), (88, 0.35)], -28, breath=1.4)

    # ---- drums
    feet = repeat('X...X...X...X...', clock, 12, 28, 0.9) + repeat('X.......X.......', clock, 4, 12, 0.45) + repeat('X.......X.......', clock, 88, 91, 0.45) + repeat('X...X...X...X...', clock, 52, 56, (0.6, 1))
    p.hits('stomp', 'stomp', feet, -24)
    p.hits('clap', 'clap', repeat('..x...x...x...x.', clock, 12, 28, 0.85) + repeat('..x...x...x...x.', clock, 52, 56, (0.6, 1)) + repeat('..x...x...x...x.', clock, 64, 72, 0.9), -28, hall=-18)
    big = repeat('X.......X....... X.......X..x..x.', clock, 20, 36, 0.8) + repeat('X.....x.X....... X.....x.X...x.x.', clock, 36, 44, 0.95) + repeat('X...............', clock, 44, 52, 0.4) + repeat('X.xxX.xxX.xxX.xx', clock, 52, 56, (0.5, 1), last='X.X.X.X.XXXXXXXX')
    big += repeat('X..x..x.X..x..x. X..x..x.X.x.X.xx', clock, 56, 88, 0.95)
    p.hits('big', 'big', big, -21.5, maker=dict(base=58))
    field = repeat('x.ooxoo.x.ooxoxo x.ooxoo.xoxoxxxx', clock, 20, 44, (0.6, 0.85)) + repeat('x.ooxoo.x.ooxoxo x.ooxoo.xoxoxxxx', clock, 64, 88, 0.9) + roll(float(clock(54)), float(clock(56)) - 0.03, 0.08, 1.0, r, 25, 2)
    p.hits('field', 'field', field, -24.5, loose=0.004)
    kick = repeat('X...X...X...X...', clock, 36, 44) + repeat('X.xxX.xxX.xxX.xx', clock, 56, 64, last='X.xxX.xxXxxxXxxx') + repeat('X.x.X.x.X.x.X.xx', clock, 64, 80) + repeat('X.xxX.xxX.xxX.xx', clock, 80, 88, last='X.xxX.xxXxxxXxxx')
    snare = repeat('....X.......X..g', clock, 36, 44, last='....X...X.xxXXXX') + repeat('....X.......X..g', clock, 56, 80, last='....X...X.xxXXXX') + repeat('..X...X...X...X.', clock, 80, 88, 0.95, last='..X...X.XXXXXXXX')
    p.hits('kick', 'kick', kick, -21)
    p.hits('snare', 'snare', snare, -21)
    p.hits('china', 'china', repeat('x...x...x...x...', clock, 56, 64, 0.75) + repeat('x...x...x...x...', clock, 80, 88, 0.85), -31, where=0.5)
    p.hits('crash', 'crash', [(float(clock(b)), s) for b, s in ((20, 0.6), (28, 0.9), (32, 0.7), (36, 1), (40, 0.8), (56, 1), (60, 0.8), (64, 1), (68, 0.7), (72, 0.95), (76, 0.8), (80, 1), (84, 0.9), (88, 0.8))], -24, where=0.3)
    p.kit_toms(tom_run(clock, 43, '0011 2233') + tom_run(clock, 63, '0011 2233') + tom_run(clock, 71, '01 12 23 33'), -21)
    kettle = [(float(clock(b, s)), v) for a in (20, 28, 36, 72, 80) for b in range(a, a + 8) for s, v in ((0, 0.9), (8, 0.6))] + roll(float(clock(27, 8)), float(clock(28)) - 0.05, 0.2, 0.9, r, 15) + roll(float(clock(55)), float(clock(56)) - 0.05, 0.2, 1, r, 15)
    p.hits('kettle', 'kettle', kettle, -25, maker=dict(base=49.0), where=-0.2)

    # ---- dulcimer and guitars
    solo = tremolo(line("G4:64", 0), clock, r) + tremolo(line(TUNE, 4), clock, r, 13) + tremolo(line("G4:16 Bb4:16", 88), clock, r)
    arps = [(float(clock(b)), float(clock.bar * l * 2), [n], 'open', 0.9 if m == '!' else 0.6) for a in (36, 56, 80) for b, l, n, m in running(tune.get(a, riff_chords), 67, '0 2 1 2 0 2 1 2')]
    arps += [(float(clock(b)), float(clock.bar * l * 2), [n], 'open', 0.8 if m == '!' else 0.5) for b, l, n, m in running(lament, 67, '0 . 1 . 2 . 1 .')]
    solo = [s for s in sorted(solo + arps, key=lambda s: s[0]) if s[0] < p.seconds - 0.2]
    x = lambda: pan(synth.dulcimer(solo, p.n, 102), 0.35)
    p.sound('dulcimer', x, -28, solo, bus='band', works=-12, hall=-8, ride=p.curve([(0, 2), (12, 0), (35, 3), (44, 0), (55, 3), (56, 4), (87.9, 4), (88, 0), (91, 0)]))
    stabs = [(float(clock(b)), float(clock.bar * l), [ROOT + (n - ROOT) % 12, ROOT + (n - ROOT) % 12 + 7, ROOT + (n - ROOT) % 12 + 12], 'open', 0.95) for a in (20, 28, 36, 64, 72, 80)
             for b, l, n, m in step_bass({**tune, **fanfare}[a], 43) if m == '!' or a in (36, 80)]
    main = strokes_of(stabs, riff(RIFF, clock, 56, ROOT), riff(RIFF, clock, 60, ROOT))
    p.guitars(main, ROOT, -19, ride=p.curve([(20, -5), (35.9, -4), (36, 0), (91, 0)]))
    oom = [(float(clock(b)), float(clock.bar * l) * 1.6, [n], 'open', 0.95) for a in (12, 20, 28, 36, 64, 72, 80) for b, l, n, _ in step_bass({**tune, **fanfare}[a], 31)]
    p.bass(strokes_of(oom, low_line(strokes_of(riff(RIFF, clock, 56, ROOT), riff(RIFF, clock, 60, ROOT)), 0)), 26, -21, sub=0.4)

    # ---- people
    force = [(0, 0.35), (12, 0.65), (20, 0.75), (28, 0.8), (36, 0.9), (44, 0.4), (52, 0.55), (56, 0.8), (64, 0.9), (80, 1.0), (88, 0.4)]
    words = 'oaeoaoea'
    _, mid20, high20 = voices(tune[20] + tune[36] + tune[80], 3, 50, 67)
    p.choir('men', {'tenors': (line(TUNE, 12) + line(TUNE, 20) + line(TUNE, 36) + line(TUNE, 64) + line(TUNE, 80), words),
                    'basses': (moved(line(TUNE, 12), tones=-12) + roots(tune[20], 40) + moved(line(TUNE, 36) + line(TUNE, 64) + line(TUNE, 80), tones=-12), words)}, force, -18.5)
    p.choir('women', {'sopranos': (line(LAMENT, 44) + line(ABOVE, 64) + line(FANFARE, 72) + line(ABOVE, 80), 'aoaeoaua'),
                      'altos': ([(b, l, n + 12 if n < 57 else n, m) for b, l, n, m in voices(lament, 2, 57, 67)[0]] + voices(tune[64] + fanfare[72] + tune[80], 2, 58, 70)[1], 'aoaeoaua')}, force, -21)
    p.choir('inner', {'tenors': ([n for n in high20 if n[0] < 36], words), 'basses': ([n for n in mid20 if n[0] < 36], words)}, force, -26)
    p.brass('horns', line(TUNE, 4) + moved(line(FANFARE, 28), tones=-12) + line(TUNE, 36) + moved(line(FANFARE, 72), tones=-12) + line(TUNE, 80), force, -22)
    p.brass('trumpets', line(FANFARE, 28) + line(FANFARE, 72), [(28, 0.75), (72, 0.95)], -23, ride=p.curve([(36, 0), (71.9, 2), (91, 2)]))
    chak = [off_beats(tune[a] if a in tune else fanfare[a], 50, 65) for a in (28, 36, 72)]
    p.brass('trombones', [n for a in chak for n in a[0]], force, -23.5, name='off beats')
    p.brass('trombones', [(b, l, n, '!') for b, l, n, m in roots(riff_chords, 43)], force, -22.5, name='low brass')
    p.brass('tuba', [n for a in (20, 28, 36, 64, 72, 80) for n in step_bass({**tune, **fanfare}[a], 31)], force, -25)
    p.strings('basses', [n for a in (12, 20, 28, 36) for n in step_bass({**tune, **fanfare}[a], 31)] + roots(lament, 31), force, -26, name='contrabasses')
    plucked = [off_beats(tune[a], 50, 66) for a in (12, 20)]
    p.strings('celli', [n for a in plucked for n in a[0]], force, -25, name='short celli')
    p.strings('violas', [n for a in plucked for n in a[1]], force, -26, name='short violas')
    p.strings('seconds', [n for a in plucked for n in a[2]], force, -27, name='short seconds')
    p.strings('celli', roots(lament, 43) + running(riff_chords + tune[64] + fanfare[72] + tune[80], 43, '0 0 0 0'), force, -26)
    p.strings('violas', voices(lament, 3, 55, 70)[1] + running(riff_chords + tune[64] + fanfare[72] + tune[80], 55, '0 2 1 2'), force, -27)
    p.strings('seconds', running(riff_chords + tune[64] + fanfare[72] + tune[80], 67, '2 1 0 1'), force, -28)
    p.strings('violins', moved(line(TUNE, 36), tones=24) + running(riff_chords, 67, '0 1 2 1 3 2 1 2') + moved(line(TUNE, 64), tones=12) + moved(line(FANFARE, 72), tones=12) + moved(line(TUNE, 80), tones=24), force, -25.5)
    p.shouts([19.875, 27.875, 53.875, 54.875, 55.875, 57.875, 59.875, 61.875, 63.875, 87.875], -19)

    take = drums.crash(rng('back'), 0.9)
    p.lead_in('risers', [(56, 1.0, lambda: synth.riser(8.5, 103, 200, 9000, 2.4))], -27)
    p.lead_in('backwards', [(b, 1.0, lambda: pan(synth.backwards(take, 1.5), 0)) for b in (20, 28, 36, 56, 64, 80)], -25)
    p.placed('impacts', [(b, g, lambda: synth.impact(104)) for b, g in ((36, 0.7), (44, 0.6), (56, 1.0), (80, 0.7), (88, 0.8))], -23, bus='drums', hall=-12)
    return p


MASTER = dict(ride=[(0, 2), (4, 2), (12, 0.5), (20, 0), (43.9, 0), (44, 1.5), (52, 0.5), (56, 0), (87.9, 0), (88.5, 2), (91, 2)])
ABOUT = '男声合唱、跺脚和击掌，铜管用大调回应，女声的哀歌之后全军飞奔。G 小调，每分钟 112 拍。'
SETTINGS = dict(id='battle-east', title=dict(zh='赤色草原', en='Red Steppe', es='Estepa roja'), use=['battle'])
