// Guns of the defences, drawn from the ground up: +x front, +y left, z up.
import { hex } from './colors.mjs';

/** Even surface with seams one unit wide, as wide apart as `px` and `py`. */
const plate = (color, px = 9, py = 8, seam = 0.74) => {
    const c = hex(color);
    return { clean: true, shade(o, s, t, w, h) {
        const k = onSeam(s, t, w, h, px, py) ? seam : 1;
        o.r = c[0] * k;
        o.g = c[1] * k;
        o.b = c[2] * k;
    } };
};
/** The same in the colour of the player. */
const team = (tone = 200, px = 9, py = 8, seam = 0.72) => ({ clean: true, shade(o, s, t, w, h) {
    o.r = o.g = o.b = tone * (onSeam(s, t, w, h, px, py) ? seam : 1);
    o.house = true;
} });
const onSeam = (s, t, w, h, px, py) => (px && Math.floor(s) % px === px - 1 && s < w - 1) || (py && Math.floor(t) % py === py - 1 && t < h - 1);

const HOUSE = team(), HOUSE_PLAIN = team(200, 0, 0), HOUSE_ROOF = team(214, 9, 9);
const GREY = plate('#8d969c'), LIGHT = plate('#b9c0c4'), DARK = plate('#565e65'), WHITE = plate('#d8dcde'), OLIVE = plate('#6c7048');
const GUN = plate('#4a5158', 0, 0), BLACK = plate('#24262a', 0, 0), GLASS = plate('#2c4c68', 0, 0);
const RED = { clean: true, shade(o) {
    [o.r, o.g, o.b] = [255, 64, 48];
    o.emit = 1;
} };

const both = (draw) => {
    draw(1);
    draw(-1);
};
const octagon = (x0, y0, x1, y1, c) => [[x0 + c, y0], [x1 - c, y0], [x1, y0 + c], [x1, y1 - c], [x1 - c, y1], [x0 + c, y1], [x0, y1 - c], [x0, y0 + c]];
function barrel(m, x0, x1, z, r, material, y) {
    m.rod([x0, y, z], [x1, y, z], r, material, { n: 8 });
    m.rod([x0, y, z], [x0 + (x1 - x0) * 0.3, y, z], r + 0.6, material, { n: 8 });
}

export const TURRETS = {
    LASER(m) {
        m.cyl(0, 0, 9, 13, 6, 5, GREY, { n: 14 });
        m.prism(octagon(-6, -6, 6, 6, 3), 13, 19, HOUSE_PLAIN, { taper: 0.8 });
        both((s) => {
            barrel(m, 5, 17, 16.4, 0.9, GUN, s * 3.2);
            m.box(-3, s * 6 - 1.6, 13, 3, s * 6 + 1.6, 18, OLIVE);
        });
        m.box(4, -1, 17, 6.4, 1, 19.4, RED);
    },
    SAM(m) {
        m.cyl(0, 0, 10, 14, 5, 4, GREY, { n: 14 });
        m.box(-4, -4, 14, 3, 4, 18, HOUSE_PLAIN, { bevel: 1 });
        both((s) => {
            m.push().move(0, s * 8, 18).rotY(-0.35);
            m.box(-9, -3.6, -3.4, 9, 3.6, 3.4, WHITE, { side: DARK });
            for (const y of [-1.8, 1.8]) {
                for (const z of [-1.6, 1.6]) {
                    m.rod([8.6, y, z], [11, y, z], 1.2, RED, { n: 8, r1: 0.3 });
                }
            }
            m.box(-9.6, -3.8, 1, -8.6, 3.8, 3.8, HOUSE_PLAIN);
            m.pop();
        });
        m.box(-6, -1, 18, -4, 1, 24, GREY);
        m.push().move(-5, 0, 25).rotZ(0.4);
        m.box(-0.8, -4, -1.4, 0.8, 4, 1.4, LIGHT);
        m.pop();
    },
    GTGCANTUR(m) {
        m.cyl(0, 0, 24, 30, 17, 16, DARK, { n: 24 });
        m.prism(octagon(-20, -15, 14, 15, 7), 30, 46, HOUSE, { taper: 0.8, top: HOUSE_ROOF });
        m.box(8, -8, 33, 20, 8, 45, GREY, { bevel: 2 });
        both((s) => {
            barrel(m, 18, 64, 40, 2.6, GREY, s * 4);
            m.rod([61.5, s * 4, 40], [64, s * 4, 40], 3.1, GREY, { n: 8 });
            m.rod([30, s * 4, 40], [40, s * 4, 40], 3.6, GREY, { n: 10 });
        });
        m.box(-26, -9, 32, -18, 9, 42, GREY, { bevel: 1 });
        m.cyl(-4, 6, 45, 46, 3.4, 3.4, DARK, { n: 12 });
        m.box(0, -8, 45, 5, -3, 48, GLASS);
        m.rod([-16, -8, 44], [-16, -8, 58], 0.5, BLACK, { n: 5 });
    },
    FLAKTUR(m) {
        m.cyl(0, 0, 14, 19, 5, 4.4, GUN, { n: 12 });
        m.box(-6, -6, 19, 4, 6, 26, HOUSE_PLAIN, { bevel: 1.4 });
        both((s) => {
            m.box(-4, s * 7 - 1, 18, 6, s * 7 + 1, 27, OLIVE);
            m.rod([2, s * 2.6, 24], [16, s * 2.6, 34], 1.3, GUN, { n: 8 });
            m.rod([13, s * 2.6, 31.8], [16.6, s * 2.6, 34.4], 2, GUN, { n: 8 });
            m.box(-3, s * 2.6 - 1.4, 25.6, 1, s * 2.6 + 1.4, 29, DARK);
        });
    },
};
