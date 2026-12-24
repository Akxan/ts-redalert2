// Aircraft: bodies out of cross sections, wings with control surfaces, cockpits, landing gear, engines, propellers and what
// hangs below. Front = +X, right hand side = +Y. The origin lies on the ground, wheels stand on z = 0; the renderer lifts them.
//
// Parts the game can move: aileronR flapR elevatorR rudderR (and L), pivot on the hinge; `gear` = the whole landing gear, its
// animation `gear` slides it up into the body; rotors and propellers have their blades as an own part, `rotorBlades`;
// `ammo0`, `ammo1` … = weapons that are gone after the shot.
//
// Small things are details by themselves. The number behind a comment tells roughly how many triangles something costs.
import * as M from './materials.mjs';
import { G, letter } from './gear.mjs';
import { S } from './kit.mjs';
import { circle } from './Model.mjs';
import { TAU, clamp, lerp } from './math.mjs';
import { hash, noise3 } from './noise.mjs';

const RIGHT = Math.PI / 2, RING = { open: true, bottom: null }, { mod } = M, { sin, cos, abs, atan2, hypot, floor, sign } = Math;
const small = (m, fn) => m.detail(() => m.oneSided(fn));
const row = (n, a, b) => Array.from({ length: n }, (_, i) => (n > 1 ? a + ((b - a) * i) / (n - 1) : (a + b) / 2));

Object.assign(S, {
    // Glass one can look through: only the light it mirrors is drawn, the rest is open.
    bubble: M.make((o, s, t, w, h) => { const u = mod(s * 0.8 + t * 1.2, 8); if (u < 0.8) M.set(o, 'glass:6'); else if (u < 1.2) M.set(o, 'glass:4.6'); else if (t > h - 0.7) M.set(o, 'glass:5.2'); else o.index = 0; }, { cut: true, edge: 0, casts: false }),
    bridgeGlass: M.glass('glass:3', { px: 1.9, py: 9, frame: 'gun:2.6' }),
    dome: M.paint('white:5.8', { kind: 'none' }),
    tubeRed: M.paint('red:4', { kind: 'metal' }),
    cabin: M.paint('glass:1', { edge: 0, kind: 'none' }),
    helmet: M.paint('white:6', { kind: 'none' }),
    visor: M.paint('ink:4', { kind: 'none', gloss: 1 }),
    suit: M.paint('olive:3.6', { kind: 'none' }),
    seat: M.paint('ink:6', { kind: 'none' }),
    dials: M.make((o, s, t) => { const i = floor(s / 0.67), j = floor(t / 0.67); if ((i + j) % 2 === 0 && hash(i, j, 3) < 0.5) o.index = hash(i, j, 9) < 0.5 ? M.GLOW.acid : M.GLOW.flame; else M.set(o, 'ink:4'); }, { edge: 0, kind: 'none' }),
    fanBlades: M.make((o, s, t, w, h) => { const x = s - w / 2, y = t - h / 2, r = hypot(x, y) / (w / 2); M.set(o, r < 0.26 ? 'steel:4' : mod(atan2(y, x) / TAU * 12 + r * 0.7, 1) < 0.5 ? 'steel:3' : 'ink:3'); }, { edge: 0, kind: 'metal' }),
    burnt: M.make((o, s, t, w, h) => { const q = t / h; M.set(o, q < 0.35 ? 'copper:2' : q < 0.7 ? 'gun:3' : 'gun:4.4', mod(s, 1.4) < o.px ? 0.66 : 1); }, { edge: 0.5, kind: 'metal' }),
});
const GREEN = M.light('acid'), glow = { red: () => S.tail, green: () => GREEN, white: () => S.head };
// The skin of an aircraft gives way in patches here and there: joints that rust all along would look like painted stripes.
const patchy = (paint) => ({ ...paint, shade(o, s, t, w, h, X, Y, Z, seed) { paint.shade(o, s, t, w, h, X, Y, Z, seed); o.wear *= 0.12 + 0.88 * clamp(noise3(X / 6 + 20, Y / 6, Z / 6) * 3 - 1.35); } });
// Smooth plates of an aircraft with fine seams.
const skins = new Map();
const skin = (c, px = 7, py = 5, seam = 0.72) => { const key = `${c} ${px} ${py} ${seam}`; if (!skins.has(key)) skins.set(key, patchy(M.steel(c, { px, py, seam, rivets: false }))); return skins.get(key); };
// Cross section at x: half width w, from z0 up to z1; k = 1 round, 0.5 almost a box.
const section = (x, w, z0, z1, k, n, y) => Array.from({ length: n }, (_, i) => { const a = (TAU * (i + 0.5)) / n, c = cos(a), s = sin(a); return [x, y + sign(c) * abs(c) ** k * w, (z0 + z1) / 2 + (sign(s) * abs(s) ** k * (z1 - z0)) / 2]; });

// Paint of a body by its place: belly below the height `at`, frames across, fields [[x0, x1, z0, z1, colour], …] on top of each other,
// text [[x, z, height, 'text', colour], …] on both sides.
const livery = ({ top = 'white:4.8', belly = 'steel:3.6', at = 5, px = 5.4, pz = 0, seam = 0.76, fields = [], text = [], ports = [] } = {}) => patchy(M.make((o, s, t, w, h, X, Y, Z, seed) => {
    const field = fields.findLast(([a, b, c, d]) => X >= a && X < b && Z >= c && Z < d), row = pz ? floor(Z / pz) : 0;
    M.set(o, field ? field[4] : Z < at ? belly : top, 1 + (M.H(floor((X + row * px * 0.5) / px), row, seed) - 0.5) * 0.1);
    if (mod(X + row * px * 0.5, px) < o.px || (pz && mod(Z, pz) < o.px)) { M.mul(o, seam); M.wear(o, 0.7); }
    for (const [a, b, z, pitch, r = 0.62, lit = 0.4] of ports) if (X > a && X < b) { const i = floor((X - a) / pitch), d = hypot(X - a - (i + 0.5) * pitch, Z - z); if (d < r) { if (hash(i, 3, 7) < lit) o.index = M.LAMP.warm; else M.set(o, 'glass:1.8'); } else if (d < r + 0.42) M.set(o, 'steel:5.4'); }
    for (const [x, z, size, words, colour = 'white:6'] of text) { const k = size / 5, wide = (words.length * 4 - 1) * k, u = o.y > 0 ? X - x + wide / 2 : x + wide / 2 - X, v = Z - z + size / 2; if (u >= 0 && u < wide && v >= 0 && v < size && letter(words, u / k, 5 - v / k)) M.set(o, colour); }
}, { edge: 0.6, kind: 'metal', place: true }));

export const A = {
    livery, patchy,
    // Body along x out of sections [x, half width, z low, z high, own k], tail first. mats(piece, facet) may choose the paint. 2 n per piece
    body(m, list, mat, { k = 0.85, n = 12, y = 0, crease = 44, ...opt } = {}) { return m.loft(list.map(([x, w, a, b, q = k]) => section(x, w, a, b, q, n, y)), mat, { crease, ...opt }); },
    // Size of such a body at x: { w, z0, z1 }
    at(list, x) { const i = clamp(list.findIndex((p) => p[0] >= x), 1, list.length - 1), [a, b] = [list[i - 1], list[i]], q = clamp((x - a[0]) / (b[0] - a[0])), [, w, z0, z1] = lerp(a.slice(0, 4), b.slice(0, 4), q); return { w, z0, z1 }; },
    // Half the width of such a body at the height z, and the height of its back at y
    half(list, x, z, k = 0.85) { const { w, z0, z1 } = A.at(list, x); return w * Math.max(0, 1 - Math.abs((2 * z - z0 - z1) / (z1 - z0)) ** (2 / k)) ** (k / 2); },
    crown(list, x, y, k = 0.85) { const { w, z0, z1 } = A.at(list, x); return (z0 + z1) / 2 + ((z1 - z0) / 2) * Math.max(0, 1 - Math.abs(y / w) ** (2 / k)) ** (k / 2); },
    // Round thing along x from its profile [[x, r], …], tail first.
    turned(m, profile, mat, { n = 9, y = 0, z = 0, ...opt } = {}) { return m.push().move(0, y, z).rotY(RIGHT).lathe(0, 0, profile.map(([x, r]) => [r, x]), mat, { n, ...opt }).pop(); },
    // Wing along +Y with real thickness; root, tip = [x behind, x in front, y, z]. Draw fins in a frame turned by A.upright().
    //   t, tt      thickness at the root and at the tip
    //   cuts       [[share of the span, paint], …] pieces from the root outwards
    //   surfaces   [[from, to, name, paint], …] control surfaces behind the hinge, shares of the span; each becomes a part
    //   hinge      place of the hinge, share of the chord from the front
    // 14 per piece, 10 per surface
    wing(m, root, tip, { t = 1.1, tt = 0.5, mat, cuts = [[1, mat]], surfaces = [], hinge = 0.74, lip } = {}) {
        const now = m.now, at = (q) => { const [b, f, y, z] = lerp(root, tip, q), c = f - b, h = t + (tt - t) * q; return { b, f, y, z, c, h, x: f - c * hinge }; };
        const cuttings = [...new Set([0, 1, ...cuts.map(([q]) => q), ...surfaces.flatMap(([a, b]) => [a, b])])].sort((a, b) => a - b), paintAt = (q) => cuts.find(([to]) => q < to)?.[1] ?? cuts.at(-1)[1];
        const front = (q) => { const p = at(q); return [[p.f, p.y, p.z], [p.f - p.c * 0.07, p.y, p.z + p.h * 0.3], [p.f - p.c * 0.28, p.y, p.z + p.h * 0.5], [p.x, p.y, p.z + p.h * 0.36], [p.x, p.y, p.z - p.h * 0.26], [p.f - p.c * 0.25, p.y, p.z - p.h * 0.36]]; };
        const rear = (q, gap = 0) => { const p = at(q); return [[p.x - gap, p.y, p.z + p.h * 0.36], [p.x - gap, p.y, p.z - p.h * 0.26], [p.b, p.y, p.z]]; };
        for (let i = 1; i < cuttings.length; i++) {
            const [a, b] = [cuttings[i - 1], cuttings[i]], paint = paintAt((a + b) / 2), owner = surfaces.find(([p, q]) => a >= p - 1e-6 && b <= q + 1e-6);
            m.loft([front(a), front(b)], paint, { crease: 50, end: b === 1 ? lip ?? paint : paint });
            if (!owner) { m.loft([rear(a), rear(b)], paint, { crease: 1 }); continue; }
            const [from, , name, own] = owner;
            if (a > from + 1e-6) m.now = m.parts.findIndex((p) => p.name === name);
            else { const p = at((owner[0] + owner[1]) / 2); m.part(name, { parent: m.parts[now].name, pivot: [p.x, p.y, p.z] }); }
            const g = 0.012;
            m.loft([rear(a + g, 0.22), rear(b - g, 0.22)], own ?? paint, { crease: 1 });
            m.now = now;
        }
        return m;
    },
    // Runs fn in a frame where the span of a wing points up: fins and rudders. lean = how far it leans outwards
    upright(m, x, y, z, lean, fn) { m.push().move(x, y, z).rotX(RIGHT - lean); fn(); return m.pop(); },
    // Lamps at a wing tip: red on the left, green on the right; gives the point `trail`. 24
    tipLamp(m, s, x, y, z, { l = 1.4 } = {}) { m.detail(() => m.box(x - l / 2, y - 0.15, z - 0.3, x + l / 2, y + 0.4, z + 0.3, s > 0 ? GREEN : S.tail, { bevel: 0.15 })); return m.point('trail', x - l / 2, y, z); },
    lamp(m, x, y, z, colour = 'white', r = 0.4) { return m.detail(() => m.ball(x, y, z, r, glow[colour](), { n: 5, rows: 3 })); },
    // Searchlight that hangs from a belly and looks forwards and down. 50
    spot(m, x, y, z, r = 1.1) {
        return small(m, () => {
            m.rod([x, y, z + 1.4], [x, y, z + 0.4], 0.4, S.pipeDark, { n: 5 });
            m.push().move(x, y, z - 0.2).rotY(RIGHT + 0.7).lathe(0, 0, [[r * 0.6, -r], [r, -r * 0.3], [r, r * 0.7]], S.steelDark, { n: 9, open: true });
            m.poly(circle(0, 0, r, 9).map(([a, b]) => [a, b, r * 0.68]), [0, 0, 1], S.head).pop();
        });
    },
    // ---------------------------------------------------------------- cockpit
    // Canopy one can look into: hoops and sill as real bars, inside seats with pilots and dials.
    //   list = sections as in body(); hoops = places of its bars; crew = [x of every seat]; z = height of the sill
    // 150 and 90 per pilot, 50 in the core
    canopy(m, list, { hoops = [], crew = [], z, frame = S.steelDark, n = 10, k = 0.9, helmet = S.helmet, size = 1 } = {}) {
        const inner = list.map(([x, w, a, b]) => [x, w * 0.93, a, a + (b - a) * 0.42]);
        A.body(m, inner, S.cabin, { k, n: 8 });
        m.detail(() => A.body(m, list, S.bubble, { k, n, caps: false }));
        small(m, () => {
            for (const x of hoops) { const p = A.at(list, x), ring = (d, g) => section(x + d, p.w + g, p.z0, p.z1 + g, k, n, 0); m.skin([ring(-0.28, 0), ring(-0.28, 0.16), ring(0.28, 0.16), ring(0.28, 0), ring(-0.28, 0)], frame, { crease: 60 }); }
            for (const s of [-1, 1]) for (let i = 1; i < list.length; i++) { const [a, b] = [list[i - 1], list[i]], p = ([x, w, z0, z1]) => [x, s * w * 0.98, z ?? z0 + (z1 - z0) * 0.42]; m.beam(p(a), p(b), 0.4, 0.45, frame); }
            for (const x of crew) { const p = A.at(list, x); A.pilot(m, x, 0, p.z0 + (p.z1 - p.z0) * 0.36, { k: size, helmet }); }
        });
        return m;
    },
    // Pilot from the waist up in his seat, dials in front of him. 90
    pilot(m, x, y, z, { k = 1, helmet = S.helmet, panel = true } = {}) {
        return small(m, () => {
            m.push().move(x, y, z).scale(k);
            m.box(-1, -0.7, -0.5, -0.45, 0.7, 2.1, S.seat, { bevel: 0.2 }); m.box(-1.05, -0.45, 2, -0.5, 0.45, 2.6, S.seat);
            m.box(-0.45, -0.6, -0.5, 0.35, 0.6, 1.1, S.suit, { bevel: 0.25 });
            for (const s of [-1, 1]) m.beam([0, s * 0.7, 0.8], [0.9, s * 0.45, 0.1], 0.32, 0.32, S.suit);
            m.ball(0, 0, 1.65, 0.62, helmet, { n: 7, rows: 4 }); m.box(0.3, -0.42, 1.45, 0.66, 0.42, 1.85, S.visor);
            if (panel) m.box(1.3, -0.8, -0.4, 1.7, 0.8, 0.6, S.seat, { back: S.dials });
            m.pop();
        });
    },
    // ---------------------------------------------------------------- engines
    // Air intake at the side of a body: lip, dark duct, blades of the fan inside. Front at x1. 90, 26 in the core
    intake(m, x0, x1, y, z, w, h, mat, { k = 0.7, n = 8, deep = 1.6, sweep = 0.7, fan = true } = {}) {
        const ring = (x, g, q = 0) => section(x, w + g, z - h - g, z + h + g, k, n, y).map(([a, b, c]) => [a + (c - z) * q, b, c]);
        m.oneSided(() => { m.skin([ring(x0, -w * 0.7), ring(x0 + (x1 - x0) * 0.5, -0.1), ring(x1, 0, -sweep)], mat, { crease: 50 }); m.skin([ring(x1, 0, -sweep), ring(x1 + 0.1, -0.3, -sweep), ring(x1 - deep, -0.45)], S.dark, { crease: 50, mats: (r) => (r ? S.dark : S.steelLight) }); });
        return m.poly(ring(x1 - deep, -0.4), [1, 0, 0], fan ? S.fanBlades : S.dark);
    },
    // Jet pipe with petals, burnt metal inside and a glow in its depth. Gives the points exhaust. 80, 30 in the core
    nozzle(m, x, y, z, r, { l = 3, mat = S.burnt, n = 10, glowing = true } = {}) {
        A.turned(m, [[x, r * 0.84], [x + l * 0.4, r * 1.02], [x + l, r]], mat, { n, y, z, ...RING });
        m.push().move(x, y, z).rotY(-RIGHT);
        m.oneSided(() => m.lathe(0, 0, [[r * 0.84, 0], [r * 0.76, 0], [r * 0.66, -l * 0.55]], S.dark, { n, ...RING, bands: [S.steelDark, S.dark] }));
        m.poly(circle(0, 0, r * 0.7, n).map(([a, b]) => [a, b, -l * 0.5]), [0, 0, 1], S.dark);
        if (glowing) small(m, () => m.poly(circle(0, 0, r * 0.42, 6).map(([a, b]) => [a, b, -l * 0.5 + 0.1]), [0, 0, 1], M.light('fire')));
        m.pop();
        return m.point('exhaust', x, y, z);
    },
    // Propeller that turns around x: the part and animation `name` with the spinner, and on it the part `name`Blades with the twisted
    // blades and their yellow tips. See G.rotor. 14 per blade and 50
    propeller(m, name, x, y, z, r, { blades = 4, turnsPerSecond = 14, mat = S.blade, spinner = S.house, chord = 0.16, front = 1 } = {}) {
        const home = m.now;
        m.part(name, { parent: m.parts[home].name, pivot: [x, y, z] });
        m.push().move(x, y, z).rotY(RIGHT * front);
        small(m, () => m.lathe(0, 0, [[r * 0.17, -0.7], [r * 0.18, 0.3], [r * 0.12, r * 0.16], [0, r * 0.3]], spinner, { n: 7, open: true }));
        m.pop();
        m.part(`${name}Blades`, { parent: name, pivot: [x, y, z] });
        m.push().move(x, y, z).rotY(RIGHT * front);
        const f = m.frame, from = [f[0], f[4], f[8]];
        for (let i = 0; i < blades; i++) {
            m.push().rotZ((i * TAU) / blades);
            const at = (q, v, up) => [r * q, r * v, up], c = chord;
            for (const [a, b, face, p, q] of [[0.12, 0.5, mat, 0.6, 1], [0.5, 0.86, mat, 1, 0.92], [0.86, 1, S.yellow, 0.92, 0.6]]) for (const k of [-1, 1]) m.poly([at(a, -c * p * 0.6, 0.34 - a * 0.3), at(b, -c * q * 0.6, 0.34 - b * 0.3), at(b, c * q * 0.6, -0.34 + b * 0.3), at(a, c * p * 0.6, -0.34 + a * 0.3)], [0, 0.3 * k, k], face);
            m.pop();
        }
        m.pop();
        m.now = home;
        return m.anim(name, { kind: 'spin', part: name, axis: [1, 0, 0], turnsPerSecond, blades: { part: `${name}Blades`, count: blades, from, radius: r, width: 1.1 * chord * r, root: 0.12, tip: 0.86 } });
    },
    // ---------------------------------------------------------------- landing gear
    // Legs [x, y, radius of the tyre, { twin, tandem, lean, door }] below the body at the height z: tyres with hubs, oleo legs, struts,
    // torque links, open doors. All of it is the part `gear`, which its animation `gear` draws in. 130 per leg, 34 in the core
    gear(m, legs, z, { mat = S.white, up = 0.8 } = {}) {
        const home = m.now;
        m.part('gear', { parent: m.parts[home].name, pivot: [0, 0, 0] });
        for (const [x, y, r, { twin = false, tandem = 0, lean = 0, door = 1, h = z } = {}] of legs) for (const s of y ? [1, -1] : [1]) {
            const Y = s * y, top = [x - lean * h * 0.3, Y - s * lean, h];
            for (const dx of tandem ? [-tandem, tandem] : [0]) for (const d of twin ? [-1, 1] : [0]) {
                const w = r * 0.32, c = Y + d * (w + 0.35);
                m.push().move(x + dx, c, r).rotX(-RIGHT);
                m.oneSided(() => m.lathe(0, 0, [[r * 0.8, -w], [r, -w * 0.6], [r, w * 0.6], [r * 0.8, w]], S.rubber, { n: 9, top: S.hub, bottom: S.hub }));
                small(m, () => { for (const q of [-1, 1]) m.lathe(0, 0, [[r * 0.3, q * w], [r * 0.2, q * (w + 0.18)]], S.steelLight, { n: 5, open: false, bottom: null }); });
                m.pop();
            }
            if (tandem) m.box(x - tandem - 0.3, Y - 0.3, r - 0.25, x + tandem + 0.3, Y + 0.3, r + 0.3, S.steelLight);
            m.rod([x, Y, r], lerp([x, Y, r], top, 0.55), r * 0.17 + 0.1, S.chrome, { n: 5, ...RING });
            m.rod(lerp([x, Y, r], top, 0.45), top, r * 0.26 + 0.14, S.steelLight, { n: 6, ...RING });
            small(m, () => {
                if (twin) m.rod([x, Y - r * 0.7, r], [x, Y + r * 0.7, r], 0.24, S.steelLight, { n: 5, ...RING });
                m.beam(lerp([x, Y, r], top, 0.6), [top[0] + h * 0.42, top[1], h], 0.28, 0.34, S.pipe);
                const mid = lerp([x, Y, r], top, 0.4); m.beam([x, Y, r + 0.3], [mid[0] - 0.8, Y, mid[2]], 0.2, 0.3, S.steel); m.beam([mid[0] - 0.8, Y, mid[2]], lerp([x, Y, r], top, 0.62), 0.2, 0.3, S.steel);
                if (door) for (const q of y ? [1] : [1, -1]) m.push().move(top[0], top[1] + (y ? s : q) * r * (y && !twin ? 0.46 : 0.9), h).rotX((y ? s : q) * 0.16).box(-r * 1.2, -0.09, -r * 1.5, r * 1.2, 0.09, 0.1, mat, { back: S.steelDark }).pop();
            });
        }
        m.now = home;
        return m.anim('gear', { kind: 'slide', part: 'gear', way: [0, 0, z * up], seconds: 4 });
    },
    // ---------------------------------------------------------------- weapons and tanks
    // Missile along x from its tail x0 to its nose x1, with fins and bands. 110, 30 in the core
    missile(m, x0, x1, y, z, r = 0.7, { nose = S.tubeRed, mat = S.dome, band = S.yellow, fins = 1, turn = TAU / 8 } = {}) {
        const l = x1 - x0;
        A.turned(m, [[x0, r * 0.8], [x0 + 0.3, r], [x1 - l * 0.24, r], [x1 - l * 0.08, r * 0.66], [x1, 0]], mat, { n: 7, y, z, open: true, bottom: S.dark, bands: [S.gun, mat, nose, nose] });
        return small(m, () => {
            A.turned(m, [[x0 + l * 0.42, r + 0.06], [x0 + l * 0.42 + 0.45, r + 0.06]], band, { n: 7, y, z, ...RING });
            for (let i = 0; i < 2; i++) { m.push().move(0, y, z).rotX(turn + i * RIGHT); for (const [a, b, w] of [[x0 + 0.1, l * 0.18, r * 2.7 * fins], [x0 + l * 0.6, l * 0.1, r * 2 * fins]]) m.loft([-0.08, 0.08].map((q) => [[a, -w, q], [a, w, q], [a + b * 0.6, w, q], [a + b * 1.5, r * 0.5, q], [a + b * 1.5, -r * 0.5, q], [a + b * 0.6, -w, q]]), S.steelDark, { crease: 1 }); m.pop(); }
        });
    },
    // Pylon below a wing: swept plate from z0 (below) to z1. 12
    pylon(m, x0, x1, y, z0, z1, mat = S.steel, w = 0.3) { return m.loft([[[x0 + 0.5, y - w, z0], [x1 - 0.8, y - w, z0], [x1 - 0.4, y, z0], [x1 - 0.8, y + w, z0], [x0 + 0.5, y + w, z0]], [[x0, y - w, z1], [x1 - 0.4, y - w, z1], [x1, y, z1], [x1 - 0.4, y + w, z1], [x0, y + w, z1]]], mat, { crease: 1 }); },
    // Drop tank. 90
    tank(m, x0, x1, y, z, r, mat = S.white, band = S.house) { const l = x1 - x0; return A.turned(m, [[x0, 0.1], [x0 + l * 0.16, r * 0.66], [x0 + l * 0.36, r], [x0 + l * 0.6, r], [x0 + l * 0.7, r], [x0 + l * 0.88, r * 0.62], [x1, 0.05]], mat, { n: 8, y, z, open: true, bottom: null, smooth: true, bands: [mat, mat, mat, band, mat, mat] }); },
    // Pod with the mouths of rockets. 80
    pod(m, x0, x1, y, z, r, mat = S.steelDark) {
        A.turned(m, [[x0, r * 0.7], [x0 + 0.8, r], [x1 - 0.4, r], [x1, r * 0.86]], mat, { n: 8, y, z, bottom: S.dark, top: S.steelDark });
        return small(m, () => { for (let i = 0; i < 7; i++) { const a = (i * TAU) / 6, q = i === 6 ? 0 : r * 0.56; m.push().move(x1 + 0.03, y + cos(a) * q, z + sin(a) * q).rotY(RIGHT).lathe(0, 0, [[r * 0.24, 0], [r * 0.24, 0.12], [0, 0.34]], S.dark, { n: 5, ...RING, bands: [S.steel, S.tubeRed] }).pop(); } });
    },
    // Thin needles: pitot tube, aerial blade. 10, 12
    needle(m, a, b, r = 0.18) { return m.detail(() => m.rod(a, b, r, S.steelLight, { n: 4, r1: r * 0.5 })); },
    blade(m, x, y, z, l = 1.6, h = 1.6, mat = S.steelDark) { return small(m, () => m.loft([[[x - l / 2, y - 0.12, z], [x + l / 2, y - 0.12, z], [x + l / 2, y + 0.12, z], [x - l / 2, y + 0.12, z]], [[x - l * 0.7, y - 0.1, z + h], [x - l * 0.1, y - 0.1, z + h], [x - l * 0.1, y + 0.1, z + h], [x - l * 0.7, y + 0.1, z + h]]], mat, { crease: 1 })); },
};
const H = S.house;
export { G, H, M, RING, S, TAU, circle, row, skin, small };
