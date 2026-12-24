// Four short crawlers of three corners instead of two long belts: the sprocket on top drives, an idler at each end carries, rollers between them press the belt to the ground.
// Each one swings around the axle of its sprocket. Belts and links are those of the kit.
import { IN, OUT, beltWay, crawlerRoller, drawLink, grouped, lie, mitred, roadWheel, sprocket } from '../lib/belt.mjs';
import { S, small, tiny } from '../lib/gear.mjs';
import { TAU, UNIT } from '../lib/math.mjs';
import { A, DISC, U } from '../lib/allied.mjs';

const RIGHT = Math.PI / 2, RING = { open: true, bottom: null }, LOW = IN + OUT;

// The shape of one crawler around x = 0; sprocket and belt have whole links, so both settle after a few rounds.
function shapeOf({ h, reach, r, teeth, pitch }) {
    let p = pitch, way, links, top;
    for (let round = 0; round < 6; round++) {
        const R = (teeth * p) / TAU;
        top = { x: 0, z: h - OUT - R, r: R, sag: 0.16 };
        way = beltWay([{ x: reach, z: LOW + r, r: r + IN }, { x: -reach, z: LOW + r, r: r + IN, sag: 0.1 }, top]);
        links = Math.round(way.long / pitch);
        p = way.long / links;
    }
    const pins = Array.from({ length: links }, (_, i) => way.at(i * p)), chain = mitred(pins.map((q, i) => lie(q, pins[(i + 1) % links], p)), true);
    return { p, top, pins, chain, groups: grouped(chain) };
}
// The belt from afar: one band with corners in it. 8 per corner
function band(m, { chain, pins }, a, b, count = 12) {
    const at = Array.from({ length: count }, (_, i) => Math.round((i * chain.length) / count)), corner = (i, out) => { const [x, z] = pins[at[i % count]], { out: [u, v] } = chain[at[i % count]]; return [x + u * out, z + v * out]; };
    for (let i = 0; i < count; i++) {
        const { out: [u, v], p } = chain[(at[i] + 1) % chain.length], l = (at[i + 1] ?? chain.length) * p - at[i] * p, face = (out, to, mat) => { const [[x0, z0], [x1, z1]] = [corner(i, out), corner(i + 1, out)]; m.poly([[x0, a, z0], [x1, a, z1], [x1, b, z1], [x0, b, z0]], [u * to, 0, v * to], mat, [[0, 0], [l, 0], [l, b - a], [0, b - a]], [l, b - a]); };
        face(OUT - 0.08, 1, S.belt); face(-IN, -1, S.beltIn);
        for (const [y, to] of [[b, 1], [a, -1]]) m.poly([corner(i, -IN), corner(i + 1, -IN), corner(i + 1, OUT - 0.08), corner(i, OUT - 0.08)].map(([x, z]) => [x, y, z]), [0, to, 0], S.belt, [[0, 0], [l, 0], [l, 0.5], [0, 0.5]], [l, 0.5]);
    }
}
// Casting between the wheels that holds their axles, with a cover on its bolts; y0 = wall of the hull, from which the axle comes.
function frame(m, { top, reach, y, half, y0, mat }) {
    const block = [[-2.5, 1.9], [2.5, 1.9], [reach - 1.7, 3.2], [1.5, 5], [-1.5, 5], [1.7 - reach, 3.2]], face = y + half - 0.55;
    m.core(() => m.extrude('y', block, y - 1.2, face, mat, { sides: [A.castDark] }));
    small(m, () => {
        m.extrude('y', block, y - 1.8, face, mat, { bevel: 0.16 });
        m.box(-reach, y - 0.7, LOW + 1.5, reach, y + 0.7, LOW + 2.2, A.castDark);
        m.push().move(top.x, y0, top.z).rotX(-RIGHT);
        m.level(() => m.lathe(0, 0, [[2, -0.6], [1.7, y - half - y0 + 0.4]], A.castDark, { n: 8, ...RING }), () => m.lathe(0, 0, [[2.1, -0.6], [2.1, 0.3], [1.7, 0.5], [1.6, y - half - y0 + 0.4]], A.castDark, { n: 15, ...RING }));
        m.pop();
    });
    tiny(m, () => {
        m.extrude('y', [[-1.5, 2.5], [1.5, 2.5], [1.9, 3.3], [0.9, 4.4], [-0.9, 4.4], [-1.9, 3.3]], face - 0.02, face + 0.14, mat, { bevel: 0.06 });
        // Ram that keeps the belt tight
        m.rod([1.8, y + 0.3, LOW + 1.9], [reach - 1, y + 0.3, LOW + 1.9], 0.34, S.bright, { n: 8, ...RING });
    });
    U.bolts(m, [[-1.2, 2.8], [1.2, 2.8], [1.5, 3.3], [-1.5, 3.3], [-0.7, 4.1], [0.7, 4.1]].map(([x, z]) => [x, face + 0.14, z]), [0, 1, 0]);
}
/**
 * The crawlers at x = `at`, both sides. Parts from the front on: trackL0…, wheelL0… (idlers), rollerL0…, sprocketL0…, armL0… (the casting that turns around the sprocket), beltL0… (from afar);
 * animations trackL, wheelsL, rollersL, drivesL. reach = way of the idlers from the middle; lost: ['R1'] = that belt is gone, shed = its rubber too, fallen = { R3: [x, y] } wheels on the ground.
 * One of them: 100 / 480 / 1700
 */
export function crawlers(m, { at, y, w = 5, h = 9.8, reach = 4.5, r = 1.9, teeth = 12, pitch = 1.2, rollers = [-1.9, 0, 1.9], y0, disc = DISC, mat = A.cast, lost = [], shed = [], fallen = {} }) {
    const home = m.now, shape = shapeOf({ h, reach, r, teeth, pitch }), { p, top, chain, groups } = shape, a = y - w / 2, b = y + w / 2, half = w / 2 - 0.3, low = LOW + 1;
    const on = (name, x, z, draw) => { m.part(name, { parent: null, pivot: [x, y, z] }); m.push().move(x, y, z).rotX(-RIGHT); draw(); m.pop(); return name; };
    m.both((s) => {
        const L = s > 0 ? 'R' : 'L', tracks = [], moves = [], idlers = [], small_ = [], drives = [];
        at.forEach((x, k) => {
            const off = lost.includes(`${L}${k}`), drop = off ? -LOW : 0, bare = shed.includes(`${L}${k}`), shifted = (fn) => { m.push().move(x, 0, 0); fn(); m.pop(); };
            m.part(`belt${L}${k}`, { parent: null });
            if (!off) m.core(() => m.oneSided(() => shifted(() => band(m, shape, a, b))));
            for (const { links, move } of groups) {
                const first = chain[links[0]], P = (move.turn && Math.hypot(move.cx - first.a[0], move.cz - first.a[1]) < 90 ? [move.cx, move.cz] : first.a).map((v) => Math.round(v * 16) / 16), to = move.go(P);
                m.part(`track${L}${tracks.length}`, { parent: null, pivot: [x + P[0], y, P[1]] });
                tracks.push(`track${L}${tracks.length}`);
                moves.push([(to[0] - P[0]) * UNIT, (to[1] - P[1]) * UNIT, 0, -move.turn]);
                if (!off) m.detail(() => shifted(() => { for (const i of links) drawLink(m, chain[i], a, b, chain[i].out[1] < -0.985 ? 'ground' : 'all', 0); }));
            }
            [reach, -reach].forEach((d) => {
                const name = `${L}${idlers.length}`, lies = fallen[name];
                idlers.push(on(`wheel${name}`, x + d, LOW + r, () => { const draw = () => roadWheel(m, bare ? r - 0.3 : r, half, disc, 'dish'); if (lies) { m.rotX(RIGHT).move(lies[0] - x - d, lies[1] - y, half - LOW - r); draw(); } else { m.move(0, -drop + (bare ? 0.3 : 0), 0); draw(); } }));
            });
            for (const d of rollers) small_.push(on(`roller${L}${small_.length}`, x + d, low, () => m.move(0, -drop, 0) && crawlerRoller(m, 1, half - 0.2)));
            drives.push(on(`sprocket${L}${k}`, x + top.x, top.z, () => m.move(0, -drop, 0) && sprocket(m, top.r, half, teeth, toothAt(shape), disc)));
            m.part(`arm${L}${k}`, { parent: null, pivot: [x + top.x, y, top.z] });
            shifted(() => m.move(0, 0, drop) && frame(m, { top, reach, y, half, y0, mat }));
        });
        m.anim(`track${L}`, { kind: 'belt', parts: tracks, way: p * UNIT, moves });
        m.anim(`wheels${L}`, { kind: 'wheel', parts: idlers, radius: r });
        m.anim(`rollers${L}`, { kind: 'wheel', parts: small_, radius: 1 });
        m.anim(`drives${L}`, { kind: 'wheel', parts: drives, radius: top.r });
    });
    m.now = home;
    return shape;
}
// A tooth stands where a pin lies.
function toothAt({ top, pins }) {
    const pin = pins.find((q) => Math.abs(Math.hypot(q[0] - top.x, q[1] - top.z) - top.r) < 0.02) ?? [top.x + top.r, top.z];
    return Math.atan2(top.z - pin[1], pin[0] - top.x);
}
