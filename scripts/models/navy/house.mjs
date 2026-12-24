// Deckhouses of ships in the scale of life: walls over a plan that lean inwards, roofs, windows one can look through from near and the rooms behind them.
//
//   const bridge = new House([[58, 14], [54, 24], [18, 24]], 47, 72, { lean: { front: -0.12, side: 0.08 } });     right half of the plan, from the front to the rear
//   bridge.draw(m, paint).roof(m, N.dark);
//   bridge.both(m, 1, 30, 62, () => pane(m, 8, 8));                                                              a window in the second wall of both sides
//
// The numbers behind the comments are triangles core / detail / fine.
import { facing, shell, small, tiny } from '../lib/gear.mjs';
import { roundRect } from '../lib/Model.mjs';
import { clear, inner } from '../lib/house/base.mjs';
import { RIGHT, pierce, row } from './hull.mjs';
import { G, M, N, S } from './paint.mjs';

const { abs, hypot, sign } = Math;
// Where two lines of a plan meet, each a place and a direction; the second place if they run alongside.
const meet = ([p, d], [q, e]) => { const D = d[0] * e[1] - d[1] * e[0], k = abs(D) < 1e-6 ? null : ((q[0] - p[0]) * e[1] - (q[1] - p[1]) * e[0]) / D; return k === null ? q : [p[0] + d[0] * k, p[1] + d[1] * k]; };

export class House {
    /** lean = how far the walls step inwards per unit of height: a number or { front, side, rear } */
    constructor(plan, z0, z1, { lean = 0 } = {}) {
        const corners = [...plan, ...plan.map(([x, y]) => [x, -y]).reverse()], of = (key) => (typeof lean === 'number' ? lean : lean[key] ?? 0);
        this.z0 = z0;
        this.z1 = z1;
        this.count = plan.length;
        // From the front to the rear along the right side, the rear wall, forwards along the left side, the front wall
        this.walls = corners.map((p, i) => { const q = corners[(i + 1) % corners.length], l = hypot(q[0] - p[0], q[1] - p[1]) || 1, d = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], n = [d[1], -d[0]]; return { p, d, n, lean: n[0] ** 2 * of(n[0] > 0 ? 'front' : 'rear') + n[1] ** 2 * of('side') }; });
    }
    /** Corners at the height z, all walls moved outwards by `grow`. */
    ring(z, grow = 0, at = z) { const lines = this.walls.map(({ p, d, n, lean }) => { const k = grow - lean * (z - this.z0); return [[p[0] + n[0] * k, p[1] + n[1] * k], d]; }); return lines.map((line, i) => [...meet(lines.at(i - 1), line), at]); }
    /** Number of a wall: 'front', 'rear', or counted from the front along the side (1 right, -1 left). */
    index(wall, side = 1) { return wall === 'front' ? this.walls.length - 1 : wall === 'rear' ? this.count - 1 : side > 0 ? wall : this.walls.length - 2 - wall; }
    /** Frame on a wall: X to the right for who looks at it, Y up, Z out of it. u = x on the sides, y on the front and the rear wall, way from the middle towards the bow on slanted corners. */
    on(m, wall, u, z, fn, side = 1) {
        const i = this.index(wall, side), { n, d, lean } = this.walls[i], ring = this.ring(z), a = ring[i], b = ring[(i + 1) % ring.length], t = abs(n[1]) > 0.9 ? (u - a[0]) / d[0] : abs(n[0]) > 0.9 ? (u - a[1]) / d[1] : hypot(b[0] - a[0], b[1] - a[1]) / 2 + u * sign(d[0]);
        return facing(m, [a[0] + d[0] * t, a[1] + d[1] * t, z], [...n, lean], () => fn(side));
    }
    both(m, wall, u, z, fn) { for (const side of [1, -1]) this.on(m, wall, u, z, fn, side); return m; }
    /** The walls, drawn apart for the finest level, so that windows are cut there. mats = colours of single walls: { front: paint, 1: paint }, skip = walls left out. 2 per wall */
    draw(m, mat, { mats = {}, skip = [], from = this.z0, to = this.z1 } = {}) {
        const low = this.ring(from), high = this.ring(to), named = new Map(Object.entries(mats).flatMap(([key, paint]) => (isNaN(key) ? [[this.index(key), paint]] : [1, -1].map((s) => [this.index(Number(key), s), paint])))), gone = skip.flatMap((key) => (isNaN(key) ? [this.index(key)] : [1, -1].map((s) => this.index(key, s))));
        const walls = () => this.walls.forEach(({ n, lean }, i) => { const j = (i + 1) % low.length; if (!gone.includes(i)) m.poly([low[i], low[j], high[j], high[i]], [...n, lean], named.get(i) ?? mat); });
        m.level(walls, walls);
        return this;
    }
    /** Roof or deck on top: slab of the thickness t that sticks out by `over`. 2 per wall + 2 x its corners */
    roof(m, mat, { over = 0.8, t = 0.5, edge = N.bare, z = this.z1 } = {}) {
        const low = this.ring(z, over, z - 0.1), high = this.ring(z, over, z + t);
        this.walls.forEach(({ n }, i) => { const j = (i + 1) % low.length; m.poly([low[i], low[j], high[j], high[i]], [...n, 0], edge); });
        m.poly(high, [0, 0, 1], mat).poly(low, [0, 0, -1], edge);
        return this;
    }
    /** The room inside from the floor z0 to the ceiling z1. 0 / 0 / 2 per wall + 2 x its corners */
    inside(m, { mat = N.inside, floor = N.dark, z0 = this.z0, z1 = this.z1 - 0.25, t = 0.4, skip = [] } = {}) {
        const low = this.ring(z0, -t), high = this.ring(z1, -t), gone = skip.map((key) => this.index(key));
        inner(m, () => m.oneSided(() => {
            this.walls.forEach(({ n, lean }, i) => { const j = (i + 1) % low.length; if (!gone.includes(i)) m.poly([low[i], low[j], high[j], high[i]], [-n[0], -n[1], -lean], mat); });
            m.poly(low, [0, 0, 1], floor).poly(high, [0, 0, -1], mat);
        }));
        return this;
    }
    /** Line along a wall at the height z, `off` in front of it: for pipes, rails and gutters. */
    line(wall, z, off = 0, side = 1) { const i = this.index(wall, side), ring = this.ring(z, off); return [ring[i], ring[(i + 1) % ring.length]]; }
}

const outline = (w, h, c) => (d) => roundRect(-w / 2 - d, -h / 2 - d, w / 2 + d, h / 2 + d, c + d, 1);
/** Window w x h in the present frame of a wall: painted from afar, from near a real opening with its frame and a clear pane. lit = lamps burn behind it, wiper = it has one. 2 / 2 / 60 */
export function pane(m, w, h, { c = 0.7, mirror = 1, lit = false, broken = false, wiper = false, mat = N.black, deep = 0.9 } = {}) {
    const plan = outline(w, h, c), sheet = (d, z, paint) => m.poly(plan(d).map(([x, y]) => [x, y, z]), [0, 0, 1], paint), W = w + 0.7, H = h + 0.7;
    pierce(m, plan(0), -deep, 0.2);
    return m.oneSided(() => m.level(() => m.poly([[-W / 2, -H / 2, 0.12], [W / 2, -H / 2, 0.12], [W / 2, H / 2, 0.12], [-W / 2, H / 2, 0.12]], [0, 0, 1], broken ? N.paneBroken : lit ? N.paneLit : N.pane, [[0, 0], [W, 0], [W, H], [0, H]], [W, H]), () => {
        shell(m, plan, [[0.36, -0.05], [0.3, 0.16], [0, 0.12], [0, -deep + 0.1]], mat);
        if (!broken) sheet(0.02, -0.2, clear(mirror));
        if (wiper) G.wiper(m, 'here', -w * 0.2, -h / 2 - 0.2, 0.16, h * 0.6, 0.4);
    }));
}
/** Row of n windows along a wall between u0 and u1, w wide. */
export const panes = (m, house, wall, u0, u1, n, z, w, h, { side = 1, ...opt } = {}) => row(n, u0 + w / 2, u1 - w / 2).forEach((u, i) => house.on(m, wall, u, z, () => pane(m, w, h, { mirror: (i * 2 + 1) % 4, ...opt }), side));

/**
 * What stands in a wheelhouse, seen from near through its windows: desk with screens below the front windows (their inner side at x = 0, the floor at z = 0 of the frame), wheel,
 * chairs, chart table and cupboards at the rear wall. w, d = breadth and depth of the room, h = its height; chairs = their y as a share of w, desk = half its length. 0 / 0 / 420
 */
export function wheelhouse(m, w, d, { h = 18, chairs = [-0.27, 0.27], wheel = 0, chart = 1, desk = w / 2 - 0.5 } = {}) {
    const W = w / 2 - 0.5, top = (y, t, u) => [-1.1 - 2.2 * t, y + u, 8.85 - 1.4 * t], screen = (y, a, mat) => m.poly([top(y, 0.9, -a), top(y, 0.9, a), top(y, 0.12, a), top(y, 0.12, -a)], [-0.54, 0, 0.84], mat, [[0, 0], [2 * a, 0], [2 * a, 2], [0, 2]], [2 * a, 2]);
    return inner(m, () => m.oneSided(() => {
        m.extrude('y', [[-0.4, 0], [-0.4, 8.4], [-1.1, 8.8], [-3.3, 7.4], [-3.3, 6.4], [-2.3, 6], [-2.3, 0]], -desk, desk, N.plate('steel:3.6'));
        const n = Math.max(2, Math.floor((desk * 2 + 1) / 5.4));
        row(n, 2 - desk, desk - 2).forEach((y, i) => screen(y, 1.5, i % 3 === 1 ? N.scope : N.screen));
        // Screens under the ceiling
        for (const s of [-1, 1]) { m.push().move(-1.6, s * w * 0.22, h - 1.6).rotY(-0.35).box(-0.5, -2.2, -1.3, 0.3, 2.2, 1.3, N.dark, { back: N.screen }).pop(); m.rod([-1.5, s * w * 0.22, h - 0.4], [-1.5, s * w * 0.22, h], 0.2, N.dark, { n: 4 }); }
        // Wheel on its column
        m.box(-6.2, wheel - 0.7, 0, -5, wheel + 0.7, 6.2, N.plate('steel:3.6'), { bevel: 0.3 });
        m.push().move(-6.5, wheel, 7).rotY(-RIGHT + 0.25).torus(0, 0, 0, 1.6, 0.16, N.wood, { n: 10, k: 3 });
        for (const a of [0, 1, 2]) m.push().rotZ((a * Math.PI) / 3).box(-1.5, -0.1, -0.06, 1.5, 0.1, 0.06, N.wood).pop();
        m.pop();
        for (const q of chairs) G.seat(m, -9, q * w, 5.4, { mat: S.leather, w: 4 }).rod([-9, q * w, 0], [-9, q * w, 5.4], 0.5, N.bare, { n: 6 });
        // Chart table with a lamp, cupboard with switches, red telephone
        m.box(-d + 0.4, chart * W, 0, -d + 6.4, chart * (W - 9), 7, N.wood, { top: N.wood });
        m.poly([[-d + 1, chart * (W - 0.6), 7.08], [-d + 5.8, chart * (W - 0.6), 7.08], [-d + 5.8, chart * (W - 8), 7.08], [-d + 1, chart * (W - 8), 7.08]], [0, 0, 1], N.chart);
        m.rod([-d + 0.6, chart * (W - 4), 7], [-d + 1.6, chart * (W - 4), 11], 0.12, N.brass, { n: 4 }).box(-d + 1.1, chart * (W - 4) - 1, 10.8, -d + 2.7, chart * (W - 4) + 1, 11.6, N.brass, { bottom: S.warm });
        m.box(-d + 0.4, -chart * W, 0, -d + 3, -chart * (W - 7), 13, N.plate('steel:4.6'), { side: N.screen });
        m.box(-d * 0.55 - 2, -1, h - 0.4, -d * 0.55 + 2, 1, h, S.warm);
    }));
}
