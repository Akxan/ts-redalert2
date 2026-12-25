// Parachute of the men that jump out of aeroplanes: a round canopy of sixteen gores, its lines gathered at two links above the shoulders,
// and the harness. Its origin are the feet of the man who hangs in it in the clip Paradrop. Centimetres.
import { ribbon, tiers } from '../lib/bodies.mjs';
import { CM } from '../lib/human.mjs';
import { TAU, add, lerp } from '../lib/math.mjs';
import { mod } from '../lib/materials.mjs';
import { TEAM, canvas, flat, metal, painted, set } from './fabric.mjs';

const { sin, cos, atan2, abs } = Math;
const GORES = 16;
/** Height of the hands at the straps; the canopy swings about this place. */
const GRIPS = 183;
const LINK = [2, 18, 204];
// Radius and height of the seams that run around it, from the rim up to the vent, and the nearness from which they count
const SEAMS = [[219, 488, 0], [235, 516, 1], [232, 548, 0], [205, 586, 1], [158, 616, 0], [94, 637, 1], [15, 646, 0]];
// Between two lines the cloth bulges, and at the rim it is drawn up.
const place = ([r, z], row, a, isFull, thick = 0) => { const k = (isFull ? 1.035 : 0.965) * (r - thick); return [cos(a) * k, sin(a) * k, z + (isFull ? (row ? 3 : 11) : 0) - thick]; };
const cloth = (isOut) => painted((o, p) => {
    const turn = mod(atan2(p.y, p.x) / TAU, 1) * GORES, gore = Math.floor(turn), beside = abs(turn - gore - 0.5) * 2, far = Math.hypot(p.x, p.y), across = 1 - (1 - beside) * far * 0.2 / 7;
    const isMended = gore === 5 && p.z > 566 && p.z < 588 && beside < 0.5;
    set(o, gore & 1 ? 'white:5.7' : TEAM);
    if (!isOut) { o.tone -= 1.7 + 0.5 * beside; if (SEAMS.some(([, z]) => abs(p.z - z) < 3)) o.tone -= 0.7; return; }
    o.tone += 0.5 - beside * 0.9;
    if (isMended) set(o, 'sand:5');
    if (across > 0.2 && far > 40) o.tone -= 1.1;
    if (p.z < 503 || (p.z > 640 && far < 30)) o.tone -= 1.2;
    else if (SEAMS.some(([, z]) => abs(p.z - z) < 3.4)) o.tone -= 0.7;
}, { surface: 'cloth', edge: 0.2 });
const canopy = (q) => tiers(q, (near) => {
    const rows = SEAMS.filter((r) => r[2] <= near), n = near === 2 ? GORES * 2 : GORES;
    for (const out of [true, false]) {
        const rings = rows.map((seam, row) => Array.from({ length: n }, (_, i) => place(seam, row, (i / n) * TAU, near === 2 && i & 1, out || !row || row === rows.length - 1 ? 0 : 2)));
        const shell = () => q.loft(rings, cloth(out), { caps: false, crease: 60 });
        q.texels(out ? 2.6 : 1.4, () => (out ? q.oneSided(shell) : q.hollow(shell)));
    }
});
const cord = flat('cream:4.8'), web = canvas('olive:4'), pack = canvas('olive:3.2'), steel = metal('steel:5');
// Every line runs from its seam to the link of its side; the wind holds it in a slight bow.
const lines = (q) => q.oneSided(() => {
    const draw = (step) => {
        for (let i = step >> 1; i < GORES; i += step) {
            const a = ((i + 0.01) / GORES) * TAU, from = [LINK[0], LINK[1] * Math.sign(sin(a)), LINK[2]], to = place(SEAMS[0], 0, a, false), middle = add(lerp(from, to, 0.55), [cos(a) * 7, sin(a) * 7, 0]);
            q.pipe(step > 2 ? [from, to] : [from, middle, to], step > 2 ? 1.5 : 1.1, cord, { n: 3, open: true });
        }
    };
    q.core(() => draw(4)).detail(() => q.level(() => draw(2), () => draw(1)));
});
// The straps go from the links over the shoulders, one half down the chest, the other one down the back, and around the thighs.
const harness = (q) => {
    q.both(() => {
        const [x, y, z] = LINK, front = [[[x + 1, y, z], [1, 0, 0]], [[9, 17, 168], [1, 0, 0.1]], [[15.5, 11, 138], [1, 0.1, 0]], [[14.6, 11, 112], [1, 0.1, 0]], [[13, 15, 96], [0.9, 0.4, 0]]], back = [[[x - 1, y, z], [-1, 0, 0]], [[-7, 16, 168], [-1, 0, 0.1]], [[-15.5, 10, 140], [-1, 0.1, 0]], [[-14.5, 11, 112], [-1, 0.1, 0]], [[-13, 15, 92], [-0.9, 0.4, 0]]];
        const thigh = [[[13, 15, 96], [0.9, 0.4, 0]], [[12, 10, 84], [1, 0, 0.3]], [[0, 5, 78], [0, 0.3, -1]], [[-12, 9, 84], [-1, 0, -0.3]], [[-13, 15, 92], [-0.9, 0.4, 0]]];
        for (const way of [front, back]) ribbon(q, way, 4.6, web);
        q.detail(() => ribbon(q, thigh, 4.6, web));
        q.detail(() => q.push().move(x, y, z).box(-1.4, -3.6, -2.4, 1.4, 3.6, 2, steel).pop());
        q.fine(() => { for (const [p, tilt] of [[[15.8, 11, 128], 0], [[14.4, 12, 104], 0.1]]) q.push().move(...p).rotY(tilt).box(-0.6, -3.2, -2.2, 1.3, 3.2, 2.2, steel, { bevel: 0.5 }).pop(); });
    });
    // Chest strap with its lock, and the pack it was folded in
    q.detail(() => ribbon(q, [[[15.7, -13, 131], [1, 0, 0]], [[17.4, 0, 130], [1, 0, 0]], [[15.7, 13, 131], [1, 0, 0]]], 4, web));
    q.fine(() => q.push().move(17.6, 0, 130).box(-0.4, -3, -3, 1.4, 3, 3, steel, { bevel: 0.6 }).pop());
    q.level(() => q.box(-22, -15, 108, -14, 15, 146, pack), () => q.box(-22, -15, 108, -14, 15, 146, pack, { bevel: 2.4 }));
    // Its flaps stand open.
    q.fine(() => { for (const y of [-1, 1]) q.poly([[-22.2, 0.4 * y, 142], [-22.2, 13 * y, 142], [-25.4, 14.6 * y, 130], [-24.6, 12 * y, 116], [-22.2, 0.4 * y, 114]], [-1, 0.2 * y, 0.1], canvas('olive:4.2')); });
};

export const PARACH = {
    kind: 'projectile', real: true,
    build(m) {
        m.push().scale(CM);
        m.part('canopy', { pivot: [0, 0, GRIPS] });
        m.texels(8, () => { canopy(m); lines(m); harness(m); });
        m.pop();
        m.anim('sway', { kind: 'swing', part: 'canopy', axis: [1, 0, 0], angle: 0.07, seconds: 2.4 });
    },
};
