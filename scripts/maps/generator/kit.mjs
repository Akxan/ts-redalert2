// Things many maps ask for: fields beside a base, ploughed land, ranches, plans of streets.
import { at, box, disc, HOUSES } from './plan.mjs';

/** The place `r` cells from (s, t) in direction `deg`. */
export const near = (s, t, deg, r) => { const [a, b] = at(deg, r); return [s + a, t + b]; };
/** Two fields of ore beside a base, the second one smaller. */
export function fields(m, s, t, a1, a2, { d1 = 18, d2 = 17.5, r1 = 5.4, r2 = 4.6 } = {}) {
    m.ore(...near(s, t, a1, d1), r1);
    if (a2 !== undefined) m.ore(...near(s, t, a2, d2), r2, { density: 0.8 });
    return m;
}
/** Ploughed land in furrows along x or y. */
export function acre(m, s, t, hx = 6, hy = 6, along = 'x', mat = 'dirt') {
    const across = along === 'x' ? hy : hx;
    m.paint(m.base, box(s, t, hx + 2, hy + 2, 45), 0);
    for (let k = -across + 1; k <= across; k += 4) {
        const [ds, dt] = along === 'x' ? near(0, 0, 135, k) : near(0, 0, 45, k);
        m.paint(mat, along === 'x' ? box(s + ds, t + dt, hx, 1, 45) : box(s + ds, t + dt, 1, hy, 45), 0);
    }
    m.clearing(s, t, Math.max(hx, hy) - 1);
    return m;
}
/** A fenced meadow with a barn beside it. */
export function ranch(m, s, t, { hx = 6, hy = 5, id = 204, house = 'CABARN02', farm = 'CAFRMA' } = {}) {
    m.fence(s, t, hx, hy, { id });
    if (house) m.thing(house, ...near(s, t, 225, Math.max(hx, hy) + 4), { reach: 6 });
    if (farm) m.thing(farm, ...near(s, t, 135, Math.max(hx, hy) + 4), { reach: 6 });
    return m;
}
/** Streets as a grid of blocks around the middle: lines at the given numbers of blocks, from -reach to reach. */
export function streets(m, lines, reach, kind = 'road') {
    for (const k of lines) { m[kind]([[k, -reach], [k, reach]]); m[kind]([[-reach, k], [reach, k]]); }
    return m;
}
/** A city on paved ground around the middle, `half` blocks to all sides. */
export function city(m, half, { kinds = HOUSES.city, fill = 0.85, ground = 'pave', trees = 0.05 } = {}) {
    if (ground) m.paint(ground, box(0, 0, 3 * half + 1, 3 * half + 1, 45), 0);
    m.town({ p: [-half, half], q: [-half, half], kinds, fill, trees });
    return m;
}
/** Barrels that go up together. */
export function barrels(m, s, t, count = 4, opt = {}) {
    for (let k = 0; k < count; k++) m.thing(k % 3 === 2 ? 'CAMISC02' : 'CAMISC01', ...near(s, t, k * 137, 1.2 + k * 0.7), { gap: 0, reach: 5, ...opt });
    return m;
}
export const pond = (m, s, t, r, wob = 1.2) => m.sea(disc(s, t, r), wob);
