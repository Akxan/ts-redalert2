// The dog that came back: starved, its hide in rags, ribs and spine open, one ear gone, the jaw hangs. Drawn on the skeleton of the living one.
import { M } from '../lib/kit.mjs';
import { noise3 } from '../lib/noise.mjs';
import { GLOW } from '../lib/materials.mjs';

const { abs } = Math, { set } = M;
const hide = (c) => M.paint(c, { kind: 'none', edge: 0.3 }), bone = hide('cream:4.8'), gum = hide('red:1.4');
/** Mangy fur, bald grey skin, raw flesh. raw = how much of it lies open, size = of the animal */
const mange = (size, raw = 0.3) => M.make((o, s, t, w, h, X, Y, Z) => {
    const x = o.x / size, y = o.y / size, z = o.z / size, n = noise3(x * 0.34 + 4, y * 0.34, z * 0.34 + 7) * 0.75 + noise3(x * 1.3, y * 1.3 + 2, z * 1.3) * 0.25, fine = noise3(X * 2.2, Y * 2.2, Z * 1.4);
    if (n < raw) { set(o, fine > 0.6 ? 'red:4.6' : fine < 0.4 ? 'red:2' : 'red:3.6'); return; }
    if (n < raw + 0.035) { set(o, 'ink:1.4'); return; }
    if (n > 0.6) { set(o, 'cream:5.6'); o.tone += (fine - 0.5) * 1.4; return; }
    set(o, z > 8 ? 'stone:4.2' : 'stone:3.4');
    o.tone += fine > 0.6 ? 0.8 : fine < 0.4 ? -0.8 : 0;
}, { surface: 'fur', kind: 'none', edge: 0.2 });
const glowing = M.make((o) => { o.index = GLOW.flame; }, { edge: 0, casts: false });

/** @param rig Skeleton, d its measures, parts: trunk, legs, paw of land.mjs */
export const deadDog = (rig, d, { trunk, legs, paw }) => (m) => {
    const { size } = d, fur = mange(size, 0.34), open = mange(size, 0.47), shin = mange(size, 0.3);
    // Ribs stand out of the flanks, for near.
    const ribs = (q, from, to, n, r) => q.detail(() => q.both(() => { for (let i = 0; i < n; i++) { const x = from + ((to - from) * i) / (n - 1); q.pipe([[x, 0.6, 9.1], [x - 0.15, r, 7.9], [x - 0.35, r * 0.94, 6.4], [x - 0.3, r * 0.45, 5.2]], 0.2, bone, { n: 4 }); } }));
    const spine = (q, from, to, n, z) => q.detail(() => { for (let i = 0; i < n; i++) { const x = from + ((to - from) * i) / (n - 1); q.oneSided(() => q.rod([x, 0, z - 0.4], [x - 0.35, 0, z + 0.75], 0.42, bone, { n: 4, r1: 0.12 })); } });
    rig.dress(m, {
        rear(q) { trunk(q, [[-6.7, 0.7, 0.9, 7.8], [-5.6, 1.65, 1.8, 7.3], [-3, 1.35, 1.35, 7.5], [0.8, 1.3, 1.4, 7.7]], open); spine(q, -5.6, 0.2, 5, 8.9); },
        front(q) { q.point('wound', 2, 0, 7); trunk(q, [[-0.8, 1.35, 1.5, 7.7], [2, 1.9, 2.3, 7.1], [4.4, 2.15, 2.65, 7.2], [6.2, 1.2, 1.7, 7.9]], open); ribs(q, -0.2, 4, 5, 2.15); spine(q, 0.6, 5, 4, 9.6); },
        neck(q) { q.oneSided(() => q.rod([4.2, 0, 7.4], [7.8, 0, 10.9], 1.95, open, { n: 7, r1: 1.35, open: true, bottom: null, smooth: true })); },
        head(q) {
            trunk(q, [[6, 0.9, 1, 11], [6.8, 1.65, 1.6, 11.1], [8.6, 1.5, 1.45, 11], [9.4, 0.95, 0.9, 10.75], [12, 0.7, 0.6, 10.5]], fur);
            q.box(11.7, -0.45, 10.5, 12.4, 0.45, 11.05, hide('ink:1.6'));
            q.oneSided(() => q.rod([7, 1.05, 12.2], [6.5, 1.8, 14.6], 0.95, fur, { n: 5, r1: 0.12, open: true, bottom: null }));
            q.oneSided(() => q.rod([7, -1.05, 12.2], [6.8, -1.5, 13.1], 0.9, open, { n: 5, r1: 0.5, open: true, bottom: null }));
            q.both(() => q.box(8.9, 0.9, 11.3, 9.45, 1.38, 11.75, glowing));
            q.core(() => q.box(8.6, -1.5, 11, 9.8, 1.5, 11.9, glowing));
            q.detail(() => q.both(() => { for (const x of [9.6, 10.6, 11.6]) q.oneSided(() => q.rod([x, 0.62, 10.2], [x + 0.1, 0.66, x > 11 ? 9 : 9.5], 0.2, bone, { n: 4, r1: 0.04 })); }));
            q.point('head', 7.5, 0, 13).point('muzzle', 12.6, 0, 10);
        },
        jaw(q) { q.box(8.2, -0.65, 9.1, 11.7, 0.65, 9.65, gum, { top: hide('red:0.8') }); q.detail(() => q.both(() => { for (const x of [10, 11.2]) q.oneSided(() => q.rod([x, 0.5, 9.6], [x, 0.55, 10.4], 0.18, bone, { n: 4, r1: 0.04 })); })); },
        tail0(q) { q.oneSided(() => q.rod([-6, 0, 8.2], [-8.9, 0, 7.8], 0.62, open, { n: 5, r1: 0.5, open: true, bottom: null })); },
        tail1(q) { q.oneSided(() => q.rod([-8.6, 0, 7.8], [-11.1, 0, 8.2], 0.5, shin, { n: 5, r1: 0.36, open: true, bottom: null })); },
        tail2(q) { q.oneSided(() => q.rod([-10.8, 0, 8.2], [-12.6, 0, 8.7], 0.3, bone, { n: 4, r1: 0.08, open: true, bottom: null })); },
        ...legs(d, [[1.3, 0.7, 0.5], [1.2, 0.7, 0.52]], shin, paw(0.8, 0.7, shin)),
    });
};
