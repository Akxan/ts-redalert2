"""A piece as a list of players: every method lets one group play its notes and puts it on the desk where it usually sits.
Whatever is given by name (level, hall, bands ...) goes to Desk.put and replaces the usual setting."""
import numpy as np

import drums
import guitar
import players
import synth
from core import add, curve, db, hz, pan, rng, size
from desk import Desk, echo
from notation import low_line

BOWED = dict(bus='band', works=-13, hall=-8)
BLOWN = dict(bus='band', works=-13, hall=-7, bands=(('peak', 720, -2, 0.8),))
SUNG = dict(bus='voices', works=-14, hall=-5, bands=(('hp', 110, 2), ('peak', 330, -2, 1.0), ('peak', 860, -3, 0.9), ('high', 5200, 12)))
STRUCK = {
    'kick': dict(bus='drums', room=-24, key=True, bands=(('peak', 58, 1.5, 1.0), ('peak', 380, -3, 1.0))),
    'deep': dict(bus='drums', room=-28, key=True, bands=(('peak', 50, -4.5, 1.0), ('peak', 115, 3, 0.9), ('peak', 2600, 3, 0.8))),
    'snare': dict(bus='drums', room=-9, works=-17, bands=(('hp', 110, 2), ('peak', 200, 1.5, 1.4)), limit=(5, 3.0, 0.012, 0.09)),
    'toms': dict(bus='drums', room=-12, works=-13, bands=(('peak', 350, -2, 1.0),)),
    'hat': dict(bus='drums', room=-20, bands=(('hp', 550, 2), ('lp', 15000, 1))),
    'crash': dict(bus='drums', room=-18, hall=-20, bands=(('hp', 350, 2),)),
    'china': dict(bus='drums', room=-16, bands=(('hp', 300, 2),)),
    'big': dict(bus='drums', works=-9, hall=-12, bands=(('peak', 330, -2, 1.0),)),
    'field': dict(bus='drums', works=-10, hall=-15, bands=(('hp', 150, 2), ('peak', 5200, -2, 0.7), ('high', 7000, -5), ('lp', 13000, 1))),
    'iron': dict(bus='drums', works=-7, hall=-13, bands=(('hp', 220, 1), ('lp', 9000, 1))),
    'kettle': dict(bus='drums', works=-13, hall=-8),
    'small': dict(bus='drums', room=-11, works=-16),
}
KITS = {'kick': (drums.kick, 10), 'deep': (drums.deep_kick, 6), 'cold': (drums.cold_snare, 8), 'snare': (drums.snare, 10), 'hat': (drums.hat, 8), 'crash': (drums.crash, 3), 'china': (drums.china, 4), 'ride': (drums.ride, 6),
        'big': (drums.big_drums, 6), 'field': (drums.field_snares, 10), 'anvil': (drums.anvil, 5), 'clank': (drums.clank, 6), 'pipe': (drums.pipe_hit, 5),
        'sheet': (drums.sheet, 4), 'chain': (drums.chain, 6), 'kettle': (drums.kettle, 4), 'tom': (drums.tom, 5), 'brush': (drums.brush, 8), 'clap': (drums.clap, 6),
        'stomp': (drums.stomp, 6), 'shaker': (drums.shaker, 10), 'tick': (drums.clock_tick, 8), 'ratchet': (drums.ratchet, 6)}


class Piece(Desk):

    def bars_of(self, notes):
        return players.seconds(notes, self.clock)

    def note_down(self, name, notes, group=None):
        """Remembers (second, length, midi, ...) for the proof-reader; see proof.py."""
        self.written.append((name, group, [(n[0], n[1], p) for n in notes for p in (n[2] if isinstance(n[2], list) else [n[2]])]))

    # ------------------------------------------------ people

    def strings(self, group, notes, force, level, name=None, tremor=0.0, **mix):
        heard, points = self.bars_of(notes), self.force(force)
        self.note_down(name or group, heard, group)
        x = self.part(name or group, lambda: players.strings(self.zeros(), group, heard, points, self.name, tremor), group, heard, force, tremor)
        self.put(name or group, x, level=level, **{**BOWED, **mix})

    def brass(self, group, notes, force, level, name=None, **mix):
        heard, points = self.bars_of(notes), self.force(force)
        self.note_down(name or group, heard, group)
        x = self.part(name or group, lambda: players.brass(self.zeros(), group, heard, points, self.name), group, heard, force)
        self.put(name or group, x, level=level, **{**BLOWN, **mix})

    def choir(self, name, voices, force, level, breath=1.0, **mix):
        """voices: {group: (notes, vowels)}"""
        points = self.force(force)
        heard = {g: (self.bars_of(notes), vowels) for g, (notes, vowels) in voices.items()}
        for group, (notes, _) in heard.items():
            self.note_down(f'{name}/{group}', notes, group)

        def make():
            out = self.zeros()
            for group, (notes, vowels) in heard.items():
                players.sing(out, group, notes, points, self.name, vowels, breath, self.clock.beat)
            return out
        self.put(name, self.part(name, make, heard, force, breath), level=level, **{**SUNG, **mix})

    def theremin(self, notes, force, level, where=0.0, name='theremin', **mix):
        heard, points = self.bars_of(notes), self.force(force)
        self.note_down(name, heard)
        x = self.part(name, lambda: players.theremin(self.zeros(), heard, points, self.name, where), heard, force, where)
        self.put(name, x, level=level, **{'bus': 'band', 'hall': -6, 'far': -14, **mix})

    def shouts(self, places, level, **mix):
        at = [float(self.clock(b)) for b in places]
        x = self.part('shouts', lambda: players.shout(self.zeros(), at, self.name), at)
        self.put('shouts', x, **{'bus': 'voices', 'works': -8, 'hall': -12, 'level': level, 'bands': (('hp', 160, 2),), **mix})

    # ------------------------------------------------ band

    def guitars(self, strokes, root, level, name='guitars', tones=('steel', 'brick'), takes=2, dark=0.0, loose=0.0035, gain=1.0, **mix):
        self.note_down(name, [n for n in strokes if n[3] != 'dead'])
        x = self.part(name, lambda: guitar.riff(strokes, guitar.drop_tuned(root), self.n, name, tones, takes, loose, gain, dark), strokes, root, tones, takes, dark, loose, gain)
        self.put(name, x, level=level, **{'bus': 'guitars', 'room': -21, 'duck': 1.0, 'bands': (('hp', 82, 3), ('peak', 240, -1.5, 1.0), ('lp', 10500, 2)),
                                          'limit': (3, 2.0, 0.02, 0.12), **mix})

    def lead(self, strokes, root, level, name='lead', tone='song', where=0.0, dark=0.0, **mix):
        self.note_down(name, [n for n in strokes if n[3] != 'dead'])
        x = self.part(name, lambda: pan(guitar.track(strokes, guitar.drop_tuned(root), self.n, name, tone, loose=0.006, dark=dark), where), strokes, root, tone, where, dark)
        self.put(name, x, level=level, **{'bus': 'guitars', 'room': -16, 'hall': -11, 'bands': (('hp', 160, 2), ('lp', 7500, 2)), **mix})

    def bass(self, strokes, root, level, sub=0.55, growl=1.0, name='bass', **mix):
        """Bass guitar: clean below, growling in the middle, and a sine under the lowest tones that carry it."""
        def make():
            socket = guitar.pluck(strokes, guitar.bass_guitar(root), self.n, name, loose=0.003, dull=0.8, pull=0.6)
            clean = eq_low(guitar.slack(socket, 2600, 0.8))
            dirt = guitar.convolve(guitar.amplify(guitar.slack(socket, 3000, 1.0), 'edge', 2.6), guitar.box('bass', 1.5))
            dirt = guitar.eq(dirt, ('hp', 160, 2), ('peak', 800, 3, 0.8), ('lp', 4200, 2))
            clean, dirt = clean / guitar.rms(clean), dirt / guitar.rms(dirt)
            notes = [(at, length, min(p), s) for at, length, p, style, s in strokes if style != 'dead']
            f0, amp, _, _ = synth.gate_curves(notes, self.frames, attack=0.006, release=0.04, hold=0.98)
            sine = np.sin(2 * np.pi * np.cumsum(synth.stretch(f0, self.n)) / synth.SR) * synth.stretch(amp, self.n)
            return guitar.lp(clean, 300, 1) + 0.42 * growl * dirt + sub * 1.4 * sine.astype(np.float32)
        self.note_down(name, [n for n in strokes if n[3] != 'dead'])
        x = self.part(name, make, strokes, root, sub, growl)
        self.put(name, x, level=level, **{'bus': 'bass', 'duck': 4.0, 'bands': (('hp', 30, 2), ('peak', 105, 2.5, 0.9), ('peak', 300, -2, 1.0)), 'limit': (2, 4.0, 0.012, 0.16), **mix})

    def hits(self, name, kind, hits, level, maker=None, loose=0.003, late=0.0, where=None, power=1.4, **mix):
        """kind: an instrument of KITS; maker: settings for it, such as the base tone."""
        make, count = KITS[kind]
        settings = maker or {}
        x = self.part(name, lambda: drums.play(self.zeros(), drums.takes(make, count=count, **settings), hits, (self.name, name), loose, late, 1.0, power, where),
                      hits, kind, settings, loose, late, where, power)
        family = {'tom': 'toms', 'anvil': 'iron', 'clank': 'iron', 'pipe': 'iron', 'sheet': 'iron', 'chain': 'iron', 'ride': 'hat', 'shaker': 'hat', 'brush': 'small', 'clap': 'small',
                  'stomp': 'big', 'cold': 'small', 'tick': 'small', 'ratchet': 'small'}.get(kind, kind)
        self.put(name, x, level=level, **{**STRUCK[family], **mix})

    def bells(self, name, maker, notes, level, where=0.0, wide=0.25, **mix):
        """notes: (bar, midi, strength)"""
        heard = [(float(self.clock(b)), p, s) for b, p, s in notes]
        self.note_down(name, [(at, 1.2, p) for at, p, _ in heard])
        x = self.part(name, lambda: drums.tuned(self.zeros(), maker, heard, (self.name, name), where=where, wide=wide), heard, maker.__name__, where, wide)
        self.put(name, x, level=level, **{'bus': 'band', 'works': -12, 'hall': -5, **mix})

    def pad(self, name, voices, level, cut, seed=1, **settings):
        """voices: lists of (bar, length, midi, mark or strength); cut: (bar, Hz) points"""
        mix = {k: settings.pop(k) for k in list(settings) if k in ('bands', 'room', 'works', 'hall', 'far', 'width', 'ride', 'limit', 'duck', 'bus')}
        heard = [[(float(self.clock(b)), float(self.clock(b + l) - self.clock(b)), p, s if isinstance(s, float) else 0.8) for b, l, p, s in v] for v in voices]
        points = [(float(self.clock(b)), float(np.log(v))) for b, v in cut]
        self.note_down(name, [n for v in heard for n in v])
        x = self.part(name, lambda: synth.pad(heard, self.n, np.exp(curve(self.frames, points)), seed, **settings), heard, points, seed, settings)
        self.put(name, x, level=level, **{'bus': 'band', 'hall': -10, 'duck': 2.0, 'bands': (('hp', 90, 2),), **mix})

    def glass(self, name, notes, level, seed=1, **settings):
        mix = {k: settings.pop(k) for k in list(settings) if k in ('bands', 'room', 'works', 'hall', 'far', 'width', 'ride', 'limit', 'duck', 'bus')}
        heard = [(float(self.clock(b)), float(self.clock(b + l) - self.clock(b)), p, s) for b, l, p, s in notes]
        self.note_down(name, heard)
        x = self.part(name, lambda: synth.struck_glass(heard, self.n, seed, **settings), heard, seed, settings)
        self.put(name, x, level=level, **{'bus': 'band', 'hall': -9, **mix})

    def kit_toms(self, hits, level, name='toms', bases=(142, 112, 86, 68), **mix):
        """hits: (second, strength, number of the drum from high to low)"""
        def make():
            out = self.zeros()
            for k, base in enumerate(bases):
                drums.play(out, drums.takes(drums.tom, count=5, base=base), [(t, s) for t, s, d in hits if d == k], (self.name, name, k), 0.004, where=-0.5 + 0.35 * k)
            return out
        self.put(name, self.part(name, make, hits, bases), level=level, **{**STRUCK['toms'], **mix})

    # ------------------------------------------------ machines and world

    def sequence(self, notes, level, cut, seed=1, name='sequence', **settings):
        """notes: (bar, length, midi, strength); cut: (bar, Hz) points. Names that Desk.put knows go there, the rest to the machine."""
        mix = {k: settings.pop(k) for k in list(settings) if k in ('bands', 'room', 'works', 'hall', 'far', 'width', 'ride', 'limit', 'duck', 'bus')}
        heard = [(float(self.clock(b)), float(self.clock(b + l) - self.clock(b)), p, s) for b, l, p, s in notes]
        points = [(float(self.clock(b)), float(np.log(v))) for b, v in cut]
        self.note_down(name, heard)
        x = self.part(name, lambda: synth.sequence(heard, self.n, np.exp(curve(self.frames, points)), seed, **settings), heard, points, seed, settings)
        self.put(name, x, level=level, **{'bus': 'bass', 'room': -18, 'duck': 3.0, 'bands': (('hp', 45, 2),), **mix})

    def sound(self, name, make, level, *deps, **mix):
        """Anything else: make() returns the whole track."""
        self.put(name, self.part(name, make, *deps), level=level, **{'bus': 'air', **mix})

    def placed(self, name, items, level, **mix):
        """Single sounds at their places: (bar, gain, function that makes it)."""
        def make():
            out = self.zeros()
            for bar, gain, maker in items:
                x = maker()
                add(out, x if x.ndim > 1 else pan(x, 0), float(self.clock(bar)), gain)
            return out
        code = [(b, g, _names(f)) for b, g, f in items]
        self.put(name, self.part(name, make, code), level=level, **{'bus': 'air', **mix})

    def lead_in(self, name, items, level, **mix):
        """Sounds that end at a bar instead of beginning there."""
        def make():
            out = self.zeros()
            for bar, gain, maker in items:
                x = maker()
                add(out, x if x.ndim > 1 else pan(x, 0), float(self.clock(bar)) - len(x) / synth.SR, gain)
            return out
        code = [(b, g, _names(f)) for b, g, f in items]
        self.put(name, self.part(name, make, code), level=level, **{'bus': 'air', 'hall': -14, **mix})


def eq_low(x):
    return guitar.eq(x, ('peak', 700, -3, 0.8), ('hp', 28, 2))


def _names(f):
    """What a small function does, as text, so that a change of its numbers is noticed."""
    code = f.__code__
    return repr((code.co_names, [c for c in code.co_consts if not hasattr(c, 'co_code')], [repr(c.cell_contents) for c in (f.__closure__ or ()) if isinstance(c.cell_contents, (int, float, str, tuple))]))


PICKING = {'': 'open', '~': 'tremor', '<': 'bend', '_': 'glide', "'": 'mute', '!': 'slide'}


def picked(notes, clock, strength=1.0):
    """A sung line as strokes for a guitar: ~ vibrato, < pulled up to the tone, _ joined without the pick, ! slides in, ' muted."""
    return [(float(clock(b)), float(clock(b + l) - clock(b)) * 0.98, [p], PICKING[m], strength) for b, l, p, m in notes]


def strokes_of(*lists):
    return sorted((s for part in lists for s in part), key=lambda s: s[0])


__all__ = ['Piece', 'strokes_of', 'picked', 'low_line', 'echo', 'db', 'hz', 'rng', 'size', 'curve']
