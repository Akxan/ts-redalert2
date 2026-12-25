// Houses, farms, city blocks and tech structures nobody owns at the start. Same format as _allied.mjs, plus
//   posts   places where soldiers fire from when the house is taken: [side, x, y, z]; side 'y' or 'x' = wall it faces
//   ruin    what is left: 'wood', 'brick', 'stone' or 'steel'
import { K, M, S, TAU, smoke } from './parts.mjs';
import { flag } from './allied.mjs';

const P = M.paint, black = S.black;
const plate = (m, x0, y0, x1, y1, mat = S.slab, z = 0.8) => m.box(x0, y0, 0, x1, y1, z, mat);
// Pole with the owner's flag, for buildings that can be captured.
const mast = (m, x, y, z, h, f) => { m.rod([x, y, z], [x, y, z + h], 0.6, S.steelLight, { n: 6 }); m.ball(x, y, z + h + 0.6, 1, S.yellow, { n: 8, rows: 5 }); flag(m, x + 0.6, y, z + h - 0.6, 17, 10, f.t, f.dmg); };

export const NEUTRAL = {
    CAOILD: {
        ruin: 'steel',
        base(m) {
            plate(m, 3, 3, 77, 77, M.apron('#6e685e', { slab: 18 }), 2);
            m.mast(26, 26, 2, 70, 26, 6, S.rust, { r: 0.9, bays: 6 }); m.box(19, 19, 70, 33, 33, 72, S.steelDark); K.rail(m, [[19, 33], [33, 33], [33, 19]], 72, 4, S.yellow); m.box(14, 14, 2, 38, 38, 4, S.steelDark); m.rod([26, 26, 4], [26, 26, 70], 0.8, S.pipe);
            K.tank(m, 60, 18, 2, 10, 20, S.steelLight, P('#b83428')); K.tank(m, 60, 40, 2, 8, 16, S.steelLight, P('#b83428')); m.pipe([[26, 40, 4], [40, 40, 4], [40, 30, 4], [52, 30, 4]], 1.2, S.pipeDark);
            m.box(10, 54, 2, 66, 66, 4, S.concreteDark); for (const x of [34, 40]) for (const y of [55, 65]) m.beam([x + (x < 36 ? -5 : 5), y, 4], [37, 60 + (y - 60) * 0.4, 26], 1.2, 1.2, P('#c49a26')); m.box(52, 55, 4, 64, 65, 13, P('#4c6a4a'), { bevel: 1, side: S.louvreDark });
            m.cyl(14, 60, 4, 10, 2.2, 2.2, S.pipe, { n: 12 }); K.drums(m, 70, 56, 2, [[0, 0, S.rust], [0, 5], [4, 2, P('#36566e')]]);
        },
        anims: {
            CAOILD_A(m, f) { const a = f.t * TAU * 2, tilt = Math.sin(a) * 0.26; m.push().move(37, 60, 27).rotY(tilt); m.beam([-22, 0, 0], [18, 0, 0], 3.4, 3, P('#c49a26')); m.box(-26, -2.4, -6, -20, 2.4, 5, P('#c49a26'), { bevel: 1.4 }); m.box(13, -2.4, -4, 19, 2.4, 3.4, S.steelDark); m.pop(); const hx = 37 - 23 * Math.cos(tilt), hz = 27 + 23 * Math.sin(tilt); m.rod([14, 60, 9], [hx > 13 ? 14 : hx, 60, hz - 5], 0.5, S.steelLight); m.push().move(56, 60, 16).rotY(-a); m.box(-7, -3.4, -2, 3, -2, 2, S.steelDark); m.box(-7, 2, -2, 3, 3.4, 2, S.steelDark); m.pop(); m.beam([56 - 5 * Math.cos(a), 60, 16 + 5 * Math.sin(a)], [37 + 16 * Math.cos(tilt), 60, 27 - 16 * Math.sin(tilt)], 1, 1, S.steelLight); if (f.dmg) smoke(m, 30, 30, 40, f.t, 'soot', { n: 3, rise: 34 }); },
            CAOILD_F(m, f) { mast(m, 26, 26, 72, 20, f); },
        },
        holes: [[60, 18, 20, 9], [30, 30, 30, 9]],
    },
    CABUNK01: {
        ruin: 'stone', posts: [['y', 24, 66, 8], ['y', 48, 66, 8], ['x', 66, 28, 8], ['x', 66, 50, 8]],
        base(m) {
            const c = M.concrete('#8a8676', { px: 22, py: 12, stain: 0.6 }), slit = (m2) => m2;
            m.prism([[10, 10], [70, 10], [70, 70], [10, 70]], 0, 22, c, { taper: 0.84, top: M.concrete('#77735f') }); m.prism([[16, 16], [64, 16], [64, 64], [16, 64]], 22, 27, c, { taper: 0.8, top: P('#5c6240', { grain: 0.7 }) }); void slit;
            for (const x of [22, 44]) m.box(x, 63, 11, x + 14, 67, 15, S.dark); for (const y of [22, 44]) m.box(63, y, 11, 67, y + 14, 15, S.dark); K.sandbags(m, [[14, 74], [66, 74]], 0, 3); K.sandbags(m, [[74, 14], [74, 64]], 0, 3); K.antenna(m, 26, 26, 26, 18); K.vent(m, 50, 30, 26); m.box(36, 36, 27, 46, 46, 28.6, S.steelDark);
        },
        holes: [[50, 66, 14, 11]],
    },
};
