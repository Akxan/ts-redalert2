// Parked cars for drives, garages and filling stations: 4.5 x 1.8 x 1.45 m, x = forward, the origin on the ground below the middle.
import { H, M, MAT, TAU } from '../../lib/house.mjs';

// Ends of the glass at the belt line and of the roof (rear, front), height of the roof, of the bonnet and of the boot.
const SHAPES = {
    sedan: { belt: [-11, 6], roof: [-7.4, 1.4], high: 11.5, front: 7.5, rear: 7.6 },
    wagon: { belt: [-17, 6], roof: [-15.4, 1.4], high: 11.8, front: 7.5, rear: 7.2 },
    pickup: { belt: [-5, 6.4], roof: [-4, 2.2], high: 13, front: 8.4, rear: 8 },
    cabrio: { belt: [-10, 6], roof: [-7.4, 3], high: 11.4, front: 7.3, rear: 7.4 },
};
const SILL = 2, BELT = 7.7, HALF = 7.2, AXLES = [11.2, -10.6], WHEEL = 2.52;
const tail = H.lamp('red'), amber = M.flat('orange:5', { surface: 'glass' }), beam = M.flat('white:6.4', { surface: 'glass' });

// kind = sedan wagon pickup cabrio, c = paint, seats = leather of the cabrio, hood = the bonnet stands open over the engine, plate = writing on its
// number plate.
export function car(m, x, y, z, { turn = 0, c = 'teal:4.2', kind = 'sedan', hood = false, plate = 'RA 2', seats = 'red:3.8' } = {}) {
    const paint = H.plate(c, { gloss: 0.4 }), shape = SHAPES[kind];
    return H.stand(m, x, y, z, turn, () => {
        body(m, shape, paint, hood);
        if (kind === 'pickup') bed(m, shape, paint);
        if (kind === 'cabrio') cockpit(m, shape, H.cloth(seats)); else cabin(m, shape, paint, H.PANE);
        for (const at of AXLES) for (const s of [-1, 1]) wheel(m, at, s);
        ends(m, plate);
        m.detail(() => sides(m, shape, paint));
        if (hood) engine(m, shape, paint);
    });
}
// The same car burnt out: no glass, no rubber, it lies on its rims.
export function burntCar(m, x, y, z, { turn = 0, kind = 'sedan' } = {}) {
    const paint = H.cast('brick:2.7'), shape = SHAPES[kind];
    return H.stand(m, x, y, z - 0.9, turn, () => {
        body(m, shape, paint, false);
        if (kind === 'pickup') bed(m, shape, paint);
        cabin(m, shape, paint, MAT.void);
        for (const at of AXLES) for (const s of [-1, 1]) { m.push().move(at, s * 5.9, WHEEL).rotX(-s * TAU / 4); m.lathe(0, 0, [[1.7, 0], [1.7, 1.45], [0.8, 1.1]], MAT.rust, { n: 8 }); m.pop(); }
        m.detail(() => { m.push().move(-1, 0.4, 0.9).rotX(0.05); m.box(-17.8, -6.8, 2.6, -17.2, 6.8, 3.8, MAT.rust); m.pop(); });
    });
}
// Lower body: rings of ten corners along x, narrower at the ends and at the shoulders.
function body(m, { front, rear }, paint, open) {
    const ring = (x, w, low, top) => { const waist = Math.min(5.6, top - 1.2); return [[-w * 0.9, low], [-w, low + 1], [-w, waist], [-w * 0.97, top - 0.7], [-w * 0.86, top], [w * 0.86, top], [w * 0.97, top - 0.7], [w, waist], [w, low + 1], [w * 0.9, low]].map(([q, h]) => [x, q, h]); };
    const nose = open ? BELT : front, box = (x, w, low, top) => [[x, -w, low], [x, -w, top - 1], [x, -w * 0.86, top], [x, w * 0.86, top], [x, w, top - 1], [x, w, low]];
    m.core(() => m.loft([box(-18, 6.6, 3, rear - 0.6), box(-11, HALF, SILL, BELT), box(6, HALF, SILL, BELT), box(18, 6.4, 3, nose - 1)], paint));
    m.detail(() => m.loft([ring(-18, 6.3, 3.4, rear - 1), ring(-17.2, 6.9, 2.6, rear - 0.2), ring(-11, HALF, SILL, BELT), ring(6, HALF, SILL, BELT), ring(15.4, 7, SILL + 0.2, nose - 0.4), ring(17.4, 6.6, 2.8, front - 1), ring(18, 6.2, 3.4, front - 1.8)], paint, { crease: 38 }));
}
function cabin(m, { belt: [b0, b1], roof: [r0, r1], high }, paint, glass) {
    const low = BELT - 0.1, top = high - 0.6, wide = 6.4, thin = 5.3, at = (x, s, z) => [x, s * (z === low ? wide : thin), z];
    const side = (s) => [at(b0, s, low), at(b1, s, low), at(r1, s, top), at(r0, s, top)];
    m.texels(4, () => {
        for (const s of [-1, 1]) m.poly(side(s), [0, s, 0.4], glass);
        m.poly([at(b1, -1, low), at(b1, 1, low), at(r1, 1, top), at(r1, -1, top)], [1, 0, 0.6], glass);
        m.poly([at(b0, -1, low), at(b0, 1, low), at(r0, 1, top), at(r0, -1, top)], [-1, 0, 0.6], glass);
    });
    const rim = (x0, x1, w, z) => [[x0, -w, z], [x1, -w, z], [x1, w, z], [x0, w, z]];
    m.loft([rim(r0 - 0.5, r1 + 0.6, thin + 0.35, top - 0.1), rim(r0 - 0.4, r1 + 0.4, thin + 0.2, top + 0.35), rim(r0 + 0.8, r1 - 1, thin - 0.8, high)], paint, { crease: 45 });
    const mid = (b0 + b1) / 2 - 0.6, high2 = (r0 + r1) / 2 - 0.4;
    m.detail(() => { for (const s of [-1, 1]) for (const [p, q, w] of [[b1, r1, 0.6], [mid, high2, 0.8], [b0, r0, 1.6]]) m.beam(at(p, s, low), at(q, s, top), 0.5, w, paint); });
}
// Open car: windscreen, two seats and a bench of leather, the hood folded down behind them.
function cockpit(m, { belt: [b0, b1], roof: [, r1], high }, leather) {
    const low = BELT - 0.1, foot = (s) => [b1, s * 6.3, low], head = (s) => [r1, s * 5.4, high];
    m.poly([[b0 + 1.6, -5.4, BELT + 0.08], [b1 - 0.6, -5.4, BELT + 0.08], [b1 - 0.6, 5.4, BELT + 0.08], [b0 + 1.6, 5.4, BELT + 0.08]], [0, 0, 1], MAT.void);
    m.sheer(() => m.texels(4, () => m.poly([foot(-1), foot(1), head(1), head(-1)], [1, 0, 0.6], H.clear(1, 0.4))));
    for (const s of [-1, 1]) m.beam(foot(s), head(s), 0.4, 0.4, MAT.chrome);
    m.beam(head(-1), head(1), 0.4, 0.4, MAT.chrome);
    m.box(b0 - 1.4, -5.6, low - 0.2, b0 + 1.4, 5.6, BELT + 1.7, H.canvas('cream:5'), { bevel: 0.6 });
    for (const s of [-1, 1]) { m.push().move(-1.8, s * 2.9, BELT - 0.4).rotY(-0.22); m.box(-0.8, -2.3, 0, 0.6, 2.3, 3.6, leather, { bevel: 0.4 }); m.pop(); m.detail(() => m.box(-1.2, s * 2.9 - 2.2, BELT - 0.2, 2.2, s * 2.9 + 2.2, BELT + 0.4, leather)); }
    m.detail(() => { m.box(b0 + 1.7, -5, BELT - 0.2, b0 + 3, 5, BELT + 2.2, leather, { bevel: 0.3 }); m.push().move(2.9, -2.9, BELT + 1.1).rotY(-1); m.level(() => m.torus(0, 0, 0, 1.3, 0.16, MAT.black, { n: 9, k: 3 }), () => m.torus(0, 0, 0, 1.3, 0.14, MAT.black, { n: 14, k: 4 })); m.pop(); });
}
// A dark arch in the side with the wheel in it.
function wheel(m, x, s) {
    const arch = Array.from({ length: 9 }, (_, i) => { const a = -0.3 + ((Math.PI + 0.6) * i) / 8; return [x + 3.15 * Math.cos(a), s * (HALF + 0.04), WHEEL + 3.15 * Math.sin(a)]; }).map((p) => [p[0], p[1], Math.max(SILL + 0.05, p[2])]);
    m.detail(() => m.poly(arch, [0, s, 0], MAT.void));
    m.push().move(x, s * 5.9, WHEEL).rotX(-s * TAU / 4);
    m.core(() => m.cyl(0, 0, 0, 1.4, WHEEL, WHEEL, MAT.rubber, { n: 7 }));
    m.detail(() => m.level(() => m.lathe(0, 0, [[WHEEL, 0], [WHEEL, 1.2], [1.7, 1.55]], MAT.rubber, { n: 9 }), () => m.lathe(0, 0, [[WHEEL - 0.3, 0], [WHEEL, 0.25], [WHEEL, 1.15], [WHEEL - 0.25, 1.5], [1.7, 1.55]], MAT.rubber, { n: 18 })));
    m.detail(() => m.level(() => m.lathe(0, 0, [[1.7, 1.45], [0.6, 1.7]], MAT.chrome, { n: 6 }), () => m.lathe(0, 0, [[1.66, 1.5], [1.5, 1.3], [0.7, 1.45], [0.5, 1.75]], MAT.chrome, { n: 12 })));
    m.pop();
}
// Bumpers, lamps, grille, number plates.
function ends(m, text) {
    m.detail(() => {
        for (const s of [-1, 1]) m.box(s > 0 ? 17.8 : -18.7, -6.9, 3.2, s > 0 ? 18.7 : -17.8, 6.9, 4.3, MAT.chrome, { bevel: 0.25 });
        m.box(17.6, -3.9, 4.5, 18.15, 3.9, 6.1, MAT.black, { front: H.louvre('steel:5.4', 0.5) });
        for (const s of [-1, 1]) {
            m.push().move(17.4, s * 5.2, 5.3).rotY(TAU / 4); m.round(0.95, (n) => { m.cyl(0, 0, 0, 0.9, 1.05, 1.05, MAT.chrome, { n }); m.cyl(0, 0, 0.85, 1, 0.8, 0.7, beam, { n }); }); m.pop();
            m.box(17.7, s * 6.4 - 0.4, 4.4, 18.2, s * 6.4 + 0.4, 4.9, amber);
            m.box(-18.2, s * 5.6 - 1, 4.8, -17.6, s * 5.6 + 1, 6, tail);
        }
        for (const s of [-1, 1]) H.on(m, s > 0 ? '+x' : '-x', s * 18.7, 0, 0, () => H.sign(m, -2, 3.1, 2, 4.3, text, { ink: 'ink:4', ground: 'white:6', thick: 0.1 }));
        m.rod([-17.4, -4.6, 2.6], [-18.8, -4.6, 2.5], 0.28, MAT.zinc, { n: 6 });
    });
}
// Doors, handles, mirrors, the bright strip below the windows, wipers.
function sides(m, { belt: [b0, b1] }, paint) {
    const mid = (b0 + b1) / 2 - 0.6, doors = b1 - b0 > 14 ? [b1 - 0.6, mid, b0 + 2.6] : [b1 - 0.6, b0 + 0.6];
    for (const s of [-1, 1]) {
        const strip = (x0, z0, x1, z1, mat, out = 0.1) => m.box(x0, s > 0 ? HALF - 0.1 : -HALF - out, z0, x1, s > 0 ? HALF + out : -HALF + 0.1, z1, mat);
        m.fine(() => { for (const x of doors) strip(x - 0.07, SILL + 1.1, x + 0.07, 5.6, MAT.void, 0.14); strip(doors.at(-1), SILL + 1.05, doors[0], SILL + 1.2, MAT.void, 0.14); });
        strip(-10.8, 5.2, 15.2, 5.45, MAT.chrome);
        for (const x of doors.slice(0, -1)) m.fine(() => strip(x - 3.4, 4.5, x - 2.2, 4.8, MAT.chrome, 0.3));
        m.box(b1 - 2.2, s > 0 ? 6.2 : -8.4, 7.6, b1 - 1.4, s > 0 ? 8.4 : -6.2, 7.9, paint); m.box(b1 - 2.3, s > 0 ? 7.4 : -8.8, 7.7, b1 - 1.3, s > 0 ? 8.8 : -7.4, 8.8, paint, { back: H.PANE });
    }
    m.fine(() => { for (const y of [-3.6, 1]) m.rod([b1 + 0.1, y, BELT + 0.05], [b1 - 1.4, y + 3, BELT + 1.55], 0.07, MAT.black, { n: 3 }); });
}
// Load bed of a pick-up behind the cab.
function bed(m, { belt: [b0] }, paint) {
    const x0 = -17.4, x1 = b0 - 0.4, z = BELT - 0.2, high = 10;
    for (const s of [-1, 1]) m.box(x0, s > 0 ? 5.6 : -6.6, z, x1, s > 0 ? 6.6 : -5.6, high, paint, { bevel: 0.15 });
    m.box(x0, -5.7, z, x0 + 0.7, 5.7, high, paint); m.box(x1 - 0.7, -5.7, z, x1, 5.7, high, paint);
}
// Open bonnet: the lid leans back on its stay, below it block, air filter and battery in a dark bay.
function engine(m, { belt: [, b1] }, paint) {
    const z = BELT + 0.1, x0 = b1 + 0.6, x1 = 15.6;
    m.poly([[x0, -5.6, z], [x1, -5.2, z - 0.35], [x1, 5.2, z - 0.35], [x0, 5.6, z]], [0, 0, 1], MAT.void);
    m.push().move(x0 - 0.2, 0, z + 0.2).rotY(-1.05); m.box(0, -6, -0.2, 11, 6, 0.2, paint, { bevel: 0.15 }); m.pop();
    m.detail(() => {
        m.box(9, -1.8, 7, 14, 1.8, 8.6, H.cast('gun:4')); m.cyl(11.4, 0, 8.5, 9.4, 1.5, 1.5, H.plate('orange:4.4'), { n: 10 }); m.box(8, 3, 7, 10.4, 4.8, 8.6, MAT.black, { top: H.plate('red:4') });
        m.rod([13.6, -4.6, z - 0.4], [x0 + 4.2, -4.6, z + 7.4], 0.12, MAT.zinc, { n: 4 });
    });
}
