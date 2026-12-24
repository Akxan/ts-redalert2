// Details that several vehicles share.
import { T, block, both, disc, star } from './armor.mjs';

/** Skirts over the track: plates with gaps, every second one in the colour of the player. */
export const skirts = (m, x0, x1, y, z0, z1, n, mats = [T.team, T.cream]) => both((s) => {
    const l = (x1 - x0) / n;
    for (let i = 0; i < n; i++) {
        block(m, x0 + i * l + 0.25, s * y, z0 + (i === 0 || i === n - 1 ? 1.6 : 0), x0 + (i + 1) * l - 0.25, s * (y + 1.5), z1, mats[i % mats.length], { c: 0.5 });
    }
});
export const towHooks = (m, x, y, z) => both((s) => {
    m.box(x - 1, s * y - 0.8, z - 1.2, x + 1, s * y + 0.8, z + 1.2, T.gun);
    m.box(x + 0.6, s * y - 0.4, z - 0.8, x + 2, s * y + 0.4, z + 0.8, T.steel);
});
export const links = (m, x, y, z, n, tilt) => {
    m.push().move(x, y, z).rotY(tilt);
    for (let i = 0; i < n; i++) {
        block(m, -1.5, (i - n / 2) * 3.2 + 0.2, 0, 1.5, (i - n / 2) * 3.2 + 3, 1.3, T.track, { c: 0.3 });
        m.box(-0.5, (i - n / 2) * 3.2 + 0.5, 1.2, 0.5, (i - n / 2) * 3.2 + 2.7, 1.8, T.cleat);
    }
    m.pop();
};
export const roll = (m, x, y0, y1, z, r = 2) => {
    m.push().move(x, y0, z).rotX(-Math.PI / 2);
    m.cyl(0, 0, 0, y1 - y0, r, r, T.canvas, { n: 12 });
    for (const k of [0.2, 0.8]) {
        m.cyl(0, 0, (y1 - y0) * k - 0.4, (y1 - y0) * k + 0.4, r + 0.15, r + 0.15, T.black, { n: 12 });
    }
    m.pop();
};
export const smokePots = (m, x, y, z, s) => {
    for (let i = 0; i < 3; i++) {
        m.push().move(x + i * 2.4, s * y, z).rotX(-s * 0.7).rotY(0.35);
        m.cyl(0, 0, 0, 3.6, 0.95, 0.95, T.gun, { n: 9 });
        m.pop();
    }
};
export const allied = (m, x, y, z, r, s) => {
    disc(m, x, s * y, z, r, T.teamClean, s);
    star(m, x, s * (y + 0.2), z, r * 0.92, T.whitePlain, s);
};
export const red = (m, x, y, z, r, s) => star(m, x, s * y, z, r, T.brass, s);
