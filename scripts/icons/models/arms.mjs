// Hand weapons and tools: +x along the barrel, origin at the grip, a rifle is about 34 units long.
// Every function returns the places of the hands and of the muzzle.
import { T, block, glow, metal, paint, slab, team } from './armor.mjs';

const HALF = Math.PI / 2;
const poly = metal('#343a4c', 0.3), dark = metal('#262b3a', 0.35), wood = paint('#9a5a2c', 0.3), woodDark = paint('#74401e', 0.3), white = paint('#dcdad0', 0.35), olive = paint('#66704a', 0.15), house = team({ px: 0, py: 0, mud: 0, bolts: false });
const barrel = (m, x0, x1, r, z, mat = dark, tip = 1.5) => {
    m.push().move(x0, 0, z).rotY(HALF);
    const l = x1 - x0;
    m.lathe(0, 0, [[r, 0], [r, l - 2.4], [r * tip, l - 2.2], [r * tip, l], [r * 0.6, l], [r * 0.6, l - 1]], mat, { n: 14, open: true });
    m.pop();
    return [x1, 0, z];
};
const grip = (m, mat = poly) => slab(m, [[-1.7, 0.6], [1.1, 0.6], [0.2, -4], [-2.4, -4]], -0.62, 0.62, mat, { c: 0.25 });
const guard = (m) => {
    m.pipe([[1, 0, -0.2], [1.6, 0, -1.9], [3.4, 0, -1.9], [3.8, 0, 0]], 0.17, dark, { n: 6 });
};
const magazine = (m, x, bend, long, mat, wide = 0.55) => {
    for (let i = 0; i < 4; i++) {
        const a = (i / 4) * bend, l = long / 4;
        m.push().move(x + Math.sin(a) * i * l * 0.55, 0, -0.2 - i * l).rotY(-a);
        block(m, -1.25, -wide, -l - 0.12, 1.25, wide, 0.1, mat, { c: 0.12 });
        m.pop();
    }
};
const scope = (m, x0, x1, z, r = 0.95, glass = T.glassCyan) => {
    m.push().move(x0, 0, z).rotY(HALF);
    const l = x1 - x0;
    m.lathe(0, 0, [[r * 1.2, 0], [r * 1.2, l * 0.16], [r * 0.75, l * 0.24], [r * 0.75, l * 0.66], [r * 1.35, l * 0.8], [r * 1.35, l], [r * 1.05, l], [r * 1.05, l - 0.6]], dark, { n: 18, open: true });
    m.cyl(0, 0, l - 0.6, l - 0.5, r * 1.05, r * 1.05, glass, { n: 16 });
    m.pop();
    for (const k of [0.3, 0.6]) {
        block(m, x0 + l * k - 0.4, -0.4, z - r - 1, x0 + l * k + 0.4, 0.4, z - r * 0.5, dark, { c: 0.1 });
    }
};

export const ARMS = {
    /** Assault rifle of the allied soldier. */
    rifle(m) {
        grip(m);
        guard(m);
        slab(m, [[-2.6, 0], [8, 0], [8, 3], [-1, 3], [-2.6, 2.4]], -0.85, 0.85, poly, { c: 0.3 });
        slab(m, [[-13, -2.4], [-10.6, -2.4], [-2.6, 0.6], [-2.6, 2.4], [-13, 2.6]], -0.7, 0.7, poly, { c: 0.35 });
        block(m, 8, -1.05, 0.2, 18.5, 1.05, 2.9, house, { c: 0.5 });
        for (let i = 0; i < 5; i++) {
            m.box(9.4 + i * 1.8, -1.09, 1, 10.4 + i * 1.8, 1.09, 1.9, T.inside);
        }
        slab(m, [[0, 3], [7.6, 3], [6.4, 4.6], [1, 4.6]], -0.4, 0.4, dark, { c: 0.15 });
        scope(m, 1.4, 6.4, 5.3, 0.72, T.red);
        slab(m, [[20.6, 2.4], [22.2, 2.4], [21.4, 4.8], [20.8, 4.8]], -0.25, 0.25, dark, { c: 0.08 });
        magazine(m, 5.4, 0.36, 6.4, dark);
        return { grip: [-0.6, 0, -1.6], fore: [13, 0, 0.2], muzzle: barrel(m, 18.4, 28, 0.5, 1.7), rest: [-12.8, 0, 0.4] };
    },
    /** Wooden stock and curved magazine. */
    kalashnikov(m) {
        grip(m, wood);
        guard(m);
        slab(m, [[-2.4, 0], [8.4, 0], [8.4, 2.4], [6.8, 3], [-1, 3], [-2.4, 2]], -0.85, 0.85, dark, { c: 0.35 });
        slab(m, [[-13.4, -3.6], [-11.8, -3.8], [-2.4, 0], [-2.4, 1.8], [-13, 0.8]], -0.72, 0.72, wood, { c: 0.35 });
        block(m, 8.4, -1.05, 0, 15.6, 1.05, 2, wood, { c: 0.45 });
        block(m, 8.4, -0.8, 2.1, 14.6, 0.8, 3.5, woodDark, { c: 0.4 });
        m.rod([14.6, 0, 2.8], [19.4, 0, 2.5], 0.5, dark, { n: 10 });
        slab(m, [[22, 1.6], [23.2, 1.6], [22.9, 4.4], [22.3, 4.4]], -0.25, 0.25, dark, { c: 0.08 });
        block(m, 7, -0.5, 3, 8.6, 0.5, 4, dark, { c: 0.15 });
        magazine(m, 5.6, 0.85, 8.4, T.gunLight);
        return { grip: [-0.6, 0, -1.6], fore: [11.6, 0, 0.6], muzzle: barrel(m, 15, 27, 0.48, 1.2), rest: [-13, 0, -1.4] };
    },
    /** Long rifle with a large scope and a bipod. */
    sniper(m) {
        slab(m, [[-13.6, -3], [-10, -2.8], [-5, -0.4], [-2.6, -3.4], [-0.6, -3.4], [1, 0], [14, 0], [14, 2.3], [-3, 2.4], [-13.6, 1.6]].filter((_, i) => i !== 3 && i !== 4), -0.8, 0.8, olive, { c: 0.35 });
        grip(m, olive);
        block(m, -2, -0.7, 1.8, 10, 0.7, 3.2, dark, { c: 0.25 });
        scope(m, -2.6, 9.4, 5.2, 1.15);
        m.rod([2, -0.7, 2.6], [2.4, -2.4, 2], 0.24, T.steel, { n: 7 });
        m.ball(2.4, -2.5, 1.9, 0.5, T.black, { n: 8, rows: 6 });
        for (const s of [1, -1]) {
            m.rod([17, s * 0.3, 1.2], [20.6, s * 1.4, 0.2], 0.24, T.steel, { n: 6 });
        }
        return { grip: [-0.6, 0, -1.6], fore: [10, 0, 0], muzzle: barrel(m, 14, 36, 0.52, 2, dark, 1.9), rest: [-13, 0, -0.6] };
    },
    /** Short gun with silencer. */
    submachine(m, { silencer = true, tint = poly } = {}) {
        grip(m);
        guard(m);
        slab(m, [[-3, 0], [8, 0], [8, 2.6], [-3, 2.6]], -0.9, 0.9, tint, { c: 0.4 });
        block(m, 7.4, -1, -0.3, 13, 1, 2.5, poly, { c: 0.5 });
        m.pipe([[-3, 0, 1.6], [-9, 0, 1.6], [-10, 0, -2.4]], 0.4, dark, { n: 8 });
        magazine(m, 5.4, 0.5, 6.6, dark, 0.5);
        block(m, 0.4, -0.35, 2.6, 1.8, 0.35, 4, dark, { c: 0.12 });
        block(m, 11, -0.3, 2.4, 12, 0.3, 4, dark, { c: 0.12 });
        if (silencer) {
            m.push().move(13, 0, 1.2).rotY(HALF);
            m.lathe(0, 0, [[0.55, 0], [0.55, 1], [1.05, 1.3], [1.05, 9], [0.5, 9.2], [0.5, 8]], dark, { n: 14, open: true });
            m.pop();
        }
        return { grip: [-0.6, 0, -1.6], fore: [10, 0, -0.2], muzzle: silencer ? [22, 0, 1.2] : barrel(m, 13, 17, 0.5, 1.2), rest: [-10, 0, 0] };
    },
    pistol(m, { long = 9 } = {}) {
        slab(m, [[-1.7, 0.6], [1.1, 0.6], [0.2, -3.8], [-2.4, -3.8]], -0.6, 0.6, woodDark, { c: 0.25 });
        guard(m);
        slab(m, [[-2.6, 0.8], [long, 0.8], [long, 2.8], [-2.2, 2.8]], -0.75, 0.75, T.steel, { c: 0.3 });
        block(m, -1.4, -0.8, 0.2, long - 1, 0.8, 1, dark, { c: 0.2 });
        for (let i = 0; i < 4; i++) {
            m.box(-2 + i * 0.6, -0.8, 1.2, -1.7 + i * 0.6, 0.8, 2.5, dark);
        }
        m.push().move(long, 0, 1.9).rotY(HALF);
        m.cyl(0, 0, -0.2, 0.3, 0.5, 0.5, dark, { n: 12 });
        m.cyl(0, 0, 0.3, 0.32, 0.32, 0.32, T.inside, { n: 10 });
        m.pop();
        m.box(long - 0.9, -0.15, 2.8, long - 0.4, 0.15, 3.3, dark);
        return { grip: [-0.6, 0, -1.5], muzzle: [long + 0.4, 0, 1.9] };
    },
    /** Launcher for flak grenades with a drum. */
    flak(m) {
        grip(m);
        block(m, -4, -1.6, 0, 6, 1.6, 4, dark, { c: 0.6 });
        m.push().move(2, 0, -2.4).rotX(HALF);
        m.lathe(0, 0, [[0.02, -1.9], [3.6, -1.9], [4, -1.5], [4, 1.5], [3.6, 1.9], [0.02, 1.9]], house, { n: 24, open: true });
        for (let i = 0; i < 6; i++) {
            m.cyl(Math.cos(i * 1.047) * 2.5, Math.sin(i * 1.047) * 2.5, -2, 2, 0.6, 0.6, T.gunLight, { n: 10 });
        }
        m.pop();
        m.push().move(6, 0, 2).rotY(HALF);
        m.lathe(0, 0, [[2.1, 0], [2.1, 5], [1.7, 5.4], [1.7, 13], [2.5, 13.6], [2.5, 16.4], [1.5, 16.4], [1.4, 12]], T.gunLight, { n: 20, open: true, bands: [dark, dark, T.gunLight, dark, house, house, T.inside] });
        m.pop();
        block(m, 8, -0.6, -2.6, 9.6, 0.6, 0.4, poly, { c: 0.3 });
        slab(m, [[-12, -1.6], [-9.6, -1.8], [-4, 0.8], [-4, 3], [-12, 3]], -0.8, 0.8, wood, { c: 0.35 });
        block(m, 1, -0.4, 4, 2.2, 0.4, 5.6, dark, { c: 0.15 });
        return { grip: [-0.6, 0, -1.6], fore: [8.8, 0, -1.4], muzzle: [22.6, 0, 2], rest: [-12, 0, 0] };
    },
    /** Radiation cannon. */
    radiation(m) {
        grip(m);
        const green = glow('#a6ff3c', 0.9), body = paint('#5c6a44', 0.3);
        slab(m, [[-9, 0], [5, 0], [7, 1.4], [7, 4], [4, 5.4], [-7, 5.4], [-9, 4]], -1.7, 1.7, body, { c: 0.7 });
        m.push().move(-6, 0, 2.9).rotY(HALF);
        m.cyl(0, 0, 0, 10, 1.3, 1.3, green, { n: 14 });
        m.pop();
        for (let i = 0; i < 4; i++) {
            block(m, -6.4 + i * 3, -2, 0.6, -5.2 + i * 3, 2, 5, dark, { c: 0.25 });
        }
        m.push().move(7, 0, 2.6).rotY(HALF);
        m.lathe(0, 0, [[1.8, 0], [1.8, 2], [1.2, 2.4], [1.2, 9], [2.6, 12], [2.9, 13.4], [2.3, 13.4], [1, 9.6]], dark, { n: 20, open: true, bands: [house, dark, T.gunLight, dark, dark, T.brass, T.inside] });
        m.ball(0, 0, 10.6, 1.15, green, { n: 14, rows: 9 });
        for (const z of [3.6, 5.4, 7.2]) {
            m.lathe(0, 0, [[1.2, z], [1.9, z + 0.2], [1.9, z + 0.8], [1.2, z + 1]], T.brass, { n: 18, open: true });
        }
        m.pop();
        block(m, 8.4, -0.5, -1.8, 9.8, 0.5, 1.4, poly, { c: 0.25 });
        return { grip: [-0.6, 0, -1.6], fore: [9, 0, -0.8], muzzle: [20.6, 0, 2.6], rest: [-9, 0, 2] };
    },
    /** Weapon that takes things out of time. */
    neutron(m) {
        grip(m);
        const blue = glow('#7ce4ff', 0.95);
        slab(m, [[-10, 0], [6, 0], [8, 1.2], [8, 3.8], [5, 5], [-8, 5], [-10, 3.4]], -1.4, 1.4, white, { c: 0.6 });
        block(m, -5, -1.6, 1.4, 5, 1.6, 2.6, blue, { c: 0.2 });
        block(m, -8, -1.55, 3, 4, 1.55, 4, house, { c: 0.2 });
        m.push().move(8, 0, 2.5).rotY(HALF);
        m.lathe(0, 0, [[1.3, 0], [1.3, 1.6], [0.8, 2], [0.8, 14]], T.chrome, { n: 16, open: true });
        for (const [z, r] of [[3, 2.1], [6, 1.9], [9, 1.7]]) {
            m.lathe(0, 0, [[0.8, z], [r, z + 0.3], [r, z + 1.1], [0.8, z + 1.4]], white, { n: 20, open: true });
            m.lathe(0, 0, [[r + 0.02, z + 0.4], [r + 0.16, z + 0.7], [r + 0.02, z + 1]], blue, { n: 20, open: true });
        }
        m.lathe(0, 0, [[0.8, 13], [1.6, 14], [1.4, 15.6], [0.5, 15.6]], T.chrome, { n: 16, open: true });
        m.pop();
        block(m, 9, -0.5, -1.4, 10.4, 0.5, 1.4, poly, { c: 0.25 });
        return { grip: [-0.6, 0, -1.6], fore: [9.6, 0, -0.4], muzzle: [23.8, 0, 2.5], rest: [-10, 0, 1.6] };
    },
    /** Rotary gun of the flying soldier. */
    rotary(m) {
        grip(m);
        block(m, -6, -1.6, 0, 6, 1.6, 4, house, { c: 0.6 });
        block(m, -4.6, -1.8, 1, 3, 1.8, 2, T.inside, { c: 0.1 });
        m.push().move(6, 0, 2).rotY(HALF);
        m.cyl(0, 0, 0, 1.6, 2, 2, dark, { n: 18 });
        for (let i = 0; i < 5; i++) {
            m.cyl(Math.cos(i * 1.257) * 1.15, Math.sin(i * 1.257) * 1.15, 1.6, 13, 0.42, 0.42, T.gunLight, { n: 10 });
        }
        for (const z of [6, 12]) {
            m.cyl(0, 0, z, z + 0.9, 1.75, 1.75, dark, { n: 18 });
        }
        m.pop();
        block(m, 7, -0.5, -2.4, 8.4, 0.5, 0.4, poly, { c: 0.25 });
        return { grip: [-0.6, 0, -1.6], fore: [7.7, 0, -1.2], muzzle: [19.4, 0, 2], rest: [-6, 0, 2] };
    },
    /** Sticks of dynamite with an alarm clock. */
    dynamite(m, { fuse = true } = {}) {
        const red = paint('#d43a26', 0.2), paper = paint('#e8dcc0', 0.1);
        for (const [y, z] of [[0, 0], [1.75, 0], [-1.75, 0], [0.88, 1.52], [-0.88, 1.52], [0.88, -1.52], [-0.88, -1.52]]) {
            m.push().move(-5, y, z).rotY(HALF);
            m.lathe(0, 0, [[0.02, 0], [0.88, 0], [0.88, 10], [0.02, 10]], red, { n: 14, open: true });
            m.cyl(0, 0, 3.4, 6.6, 0.92, 0.92, paper, { n: 14 });
            m.pop();
        }
        for (const x of [-3, 3]) {
            m.push().move(x, 0, 0).rotY(HALF);
            m.lathe(0, 0, [[2.7, -0.35], [2.84, -0.2], [2.84, 0.2], [2.7, 0.35]], T.black, { n: 20, open: true });
            m.pop();
        }
        const end = [];
        if (fuse) {
            m.pipe([[5, 0, 0], [6.6, 0, 0.6], [7.4, 0, 1.8], [7, 0, 3.4]], 0.24, paper, { n: 7 });
            end.push(7, 0, 3.4);
        }
        return { grip: [0, 0, 0], end };
    },
    clock(m, r = 2.6) {
        m.lathe(0, 0, [[0.02, -0.9], [r, -0.9], [r * 1.08, -0.6], [r * 1.08, 0.7], [r * 0.9, 0.9], [r * 0.88, 0.6]], T.brass, { n: 24, open: true });
        m.cyl(0, 0, 0.5, 0.6, r * 0.88, r * 0.88, white, { n: 22 });
        for (let i = 0; i < 12; i++) {
            m.push().rotZ((i * Math.PI) / 6).box(r * 0.66, -0.1, 0.6, r * 0.8, 0.1, 0.7, T.black).pop();
        }
        m.push().rotZ(1.1).box(-0.1, -0.12, 0.62, r * 0.7, 0.12, 0.75, T.black).pop();
        m.push().rotZ(2.4).box(-0.1, -0.16, 0.62, r * 0.45, 0.16, 0.75, T.black).pop();
        for (const a of [0.5, -0.5]) {
            m.push().rotZ(a).move(r * 1.3, 0, 0);
            m.dome(0, 0, -0.4, 0.8, 0.8, T.brass, { n: 12, rows: 5 });
            m.pop();
        }
    },
    wrench(m) {
        const steel = metal('#b8c0c8', 0.6);
        slab(m, [[-8, -0.8], [6, -0.6], [6, 0.6], [-8, 0.8]], -0.45, 0.45, steel, { c: 0.2 });
        m.push().move(8, 0, 0).rotX(HALF);
        for (const [a, b] of [[0.7, 2.1], [2.1, 3.5], [3.5, 4.9], [4.9, 5.6]]) {
            const p = (q, r) => [Math.cos(q) * r, Math.sin(q) * r];
            m.prism([p(a, 1.3), p(a, 2.9), p((a + b) / 2, 3.05), p(b, 2.9), p(b, 1.3)], -0.6, 0.6, steel);
        }
        m.pop();
        m.push().move(-9, 0, 0).rotX(HALF);
        m.lathe(0, 0, [[1, -0.55], [1.9, -0.55], [1.9, 0.55], [1, 0.55]], steel, { n: 18, open: true });
        m.pop();
        return { grip: [-2, 0, 0] };
    },
};
/** Draws something in a frame with x along `dir`, z near `up`. Returns the points it reports in the outer frame. */
export function aimed(m, at, dir, up, draw) {
    const l = Math.hypot(...dir), x = dir.map((v) => v / l);
    let y = [up[1] * x[2] - up[2] * x[1], up[2] * x[0] - up[0] * x[2], up[0] * x[1] - up[1] * x[0]];
    const n = Math.hypot(...y) || 1;
    y = y.map((v) => v / n);
    const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    m.push().mul([x[0], y[0], z[0], at[0], x[1], y[1], z[1], at[1], x[2], y[2], z[2], at[2]]);
    const points = draw(m) ?? {}, out = { x, y, z };
    // back into the frame outside of this one
    const local = (p) => at.map((v, i) => v + x[i] * p[0] + y[i] * p[1] + z[i] * p[2]);
    for (const [key, p] of Object.entries(points)) {
        if (p.length === 3) {
            out[key] = local(p);
        }
    }
    m.pop();
    return out;
}
