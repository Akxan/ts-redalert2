// Bay windows with three faces, a front and two sides at 45 degrees, over one storey or several.
import { H, MAT } from '../../lib/house.mjs';

// The three faces seen from above, [x, y] from the left corner at the wall to the right one, `out` larger to all sides.
const outline = (wide, deep, out = 0) => { const a = wide / 2 + out * Math.SQRT2, b = wide / 2 - deep + out * (Math.SQRT2 - 1); return [[-a, 0], [-b, deep + out], [b, deep + out], [a, 0]]; };
// Bands begin a little inside of the wall that carries the bay.
const rooted = ([p, ...rest]) => [[p[0], -0.15], p, ...rest, [rest.at(-1)[0], -0.15]];
// Band around the bay from z0 to z1: sills, heads, cornices, the foot.
const band = (m, wide, deep, z0, z1, out, mat, back = -0.2) => m.prism([...rooted(outline(wide, deep, out)), ...rooted(outline(wide, deep, back)).reverse()], z0, z1, mat);

// Bay on the wall `side` at the coordinate `at`, mid = its middle, z0 = floor of its lowest storey, levels = heights of the storeys, skin = its walls.
//   wide, deep = its size, sill and h = the windows, ports = storeys whose front window is a firing port, apron = tiles between the storeys, lit = the
//   windows [storey, face] with a light, core, loose, tear = edges of a breach. The wall behind it needs an opening of its own.
// What lies above it (roof, gable, balcony) comes from the house.
export function bay(m, side, at, mid, z0, levels, skin, { wide = 24, deep = 7, sill = 6.4, h = 12.4, ports = [0], apron, lit = [], look = 'curtain', bars = [2, 2], foot = MAT.foot, trim = MAT.trim, floorIn = MAT.parquet, lining = MAT.plasterIn, core, loose, tear } = {}) {
    const corners = outline(wide, deep), within = outline(wide, deep, -1), letter = H.LETTER[H.sideOf(side)], margin = 1;
    return H.on(m, side, at, mid, 0, () => {
        band(m, wide, deep, -2.4, z0, 0.4, foot, -0.4);
        let z = z0;
        levels.forEach((high, level) => {
            for (let face = 0; face < 3; face++) {
                const [a, b] = [corners[face], corners[face + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), w = l - margin * 2;
                m.push().move(a[0], a[1], 0).rotZ(Math.atan2(b[1] - a[1], b[0] - a[0]));
                const gone = H.isTorn(m, l / 2, 0, z + sill + h / 2), holes = gone ? [] : [{ a: margin, z: z + sill, w, h, deep: H.SIZE.glass + 0.08, flat: true }];
                H.wall(m, 'S', 0, 0, l, z, z + high, { mat: skin, holes, ends: [1, 1], low: 2, lining, core, loose, tear });
                m.move(margin, 0, z + sill);
                const port = face === 1 && ports.includes(level) ? portOf(m, letter, w, h, gone) : undefined;
                if (!gone) H.windowIn(m, w, h, { flat: true, port, bars: face === 1 && w > 11 ? [3, bars[1]] : bars, look, colour: 'cream:5.4', lit: lit.some(([s, f]) => s === level && f === face), ledge: null, head: 'none', mat: trim, seed: face + level * 5 });
                m.pop();
            }
            const [a, b] = [z + sill, z + sill + h];
            m.detail(() => {
                band(m, wide, deep, a - 0.8, a - 0.1, 0.7, trim); band(m, wide, deep, b + 0.1, b + 1.2, 0.4, trim);
                for (const s of [-1, 1]) if (!H.isTorn(m, s * (wide / 2 - deep), deep, (a + b) / 2)) H.stand(m, s * (wide / 2 - deep), deep, 0, -s / 4, () => m.box(-0.9, -1, a - 0.1, 0.9, 0.35, b + 0.1, trim));
            });
            if (apron && level + 1 < levels.length) band(m, wide, deep, b + 1.2, z + high + sill - 0.8, 0.55, apron);
            H.inner(m, () => { m.poly(within.map(([x, y]) => [x, y, z]), [0, 0, 1], floorIn); m.poly(within.map(([x, y]) => [x, y, z + high - 2]), [0, 0, -1], lining); });
            z += high;
        });
    });
}
// Enters the window whose lower left corner is the origin of the frame as the next firing port of its side, returns the name of its pane.
export function portOf(m, letter, w, h, gone) {
    const book = (H.bookOf(m).ports[letter] ??= []), name = `pane${letter}${book.length}`;
    book.push({ name, letter: 'w', w, h, gone, frame: m.frame });
    m.point(`port${letter}`, w / 2, 0, 2.8);
    return name;
}
