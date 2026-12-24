// Civil cars: one body with many figures, from the small hatchback to the limousine, and pick-ups.
import { BELLY, BLACK, DARK, G, GREY, K, M, PANE, RIGHT, S, label, loose, row, slope, soft, vehicle, whip } from './shared.mjs';

const TRIM = M.paint('steel:5.8', { kind: 'metal', edge: 1 }), SEAM = M.paint('ink:5', { edge: 0, kind: 'none' }), AMBER = M.paint('orange:4.8', { gloss: 1, kind: 'none' }), LINING = M.paint('wood:2.6', { kind: 'none' });
const coat = (c) => M.paint(c, { gloss: 1, grain: 0.06, edge: 0.9, kind: 'metal' });
const WHITE = coat('white:5.6'), INK = coat('ink:5.4');

// ---------------------------------------------------------------- pieces every car has
// Four wheels in dark arches with a lip of metal. w = half width of the body, lugs = 0 for the smooth tyres of the road
function running(m, { front, rear, w, r = 3, wide = 2.4, disc = 'steel:5.8', lip = TRIM, lugs = 16, rim = 0.62 }) {
    const deep = lugs ? 0 : 0.42;
    m.push().move(0, 0, lugs ? -0.3 : -deep);
    G.wheels(m, [{ x: front, steer: true }, rear], { y: w - wide / 2 + 0.35, r: r + deep, w: wide, spring: false, n: lugs || 18, lugs, rim, disc, nuts: 5 });
    m.pop();
    return m.both(() => {
        for (const x of [front, rear]) {
            m.oneSided(() => m.poly(Array.from({ length: 13 }, (_, i) => [x + (r + 0.75) * Math.cos((i * Math.PI) / 12), w + 0.05, r - 0.8 + (r + 0.75) * Math.sin((i * Math.PI) / 12)]), [0, 1, 0], S.dark));
            m.detail(() => G.arch(m, x, r - 0.8, r + 0.6, w - 0.3, w + 0.35, lip, { from: 0, to: Math.PI, t: 0.45, n: 12 }));
        }
        m.point('dust', rear - r, w - 1, 0.4);
    });
}
// Exhaust, tank and floor, for whoever looks from below or sees the car on its roof
const underside = (m, x0, x1, w, z) => { m.box(x0, -w, z - 0.7, x1, w, z + 0.4, BELLY); return m.detail(() => { m.pipe([[x1 - 5, 1.6, z - 1], [x0 + 4, 1.6, z - 1], [x0 + 1, 2.6, z - 0.8], [x0 - 1.4, 2.6, z - 0.8]], 0.42, S.gun, { n: 6 }); m.box(x0 + 6, 0.6, z - 1.5, x0 + 11, 2.6, z - 0.6, GREY, { bevel: 0.3 }); m.rod([x0 + 5, 0, z - 0.8], [x1 - 7, 0, z - 0.8], 0.4, S.steelDark, { n: 5 }); m.box(x1 - 7.4, -1.7, z - 1.7, x1 - 3.4, 1.7, z - 0.6, DARK); for (const x of row(4, x0 + 3, x1 - 9)) m.box(x - 0.3, -w, z - 1, x + 0.3, w, z - 0.6, DARK); }); };
// What one sees through a hole in the sheet metal: a floor and a burnt inside, not the ground on the other side.
const inside = (m, x0, x1, w, z0, z1) => (m.damaged ? m.box(x0 + 1, 0.2 - w, z0 + 0.1, x1 - 1, w - 0.2, z0 + 0.5, S.dark).box(x0 + 1.6, -w * 0.46, z0 + 0.5, x1 - 1.6, w * 0.46, z1, S.dark) : m);
// Bumper with two horns; its ends bend around the corners of the body
function bumper(m, x, w, z, mat = TRIM, h = 1.5) {
    m.box(x - 0.6, -w, z, x + 0.6, w, z + h, mat, { bevel: 0.35 });
    const [from, to] = x > 0 ? [x - 2.8, x + 0.1] : [x - 0.1, x + 2.8];
    return m.detail(() => {
        for (const y of [-w * 0.45, w * 0.45]) m.box(x - 0.8, y - 0.35, z - 0.3, x + 0.8, y + 0.35, z + h + 0.4, mat === TRIM ? BLACK : mat, { bevel: 0.2 });
        m.both(() => m.box(from, w - 0.35, z, to, w + 0.3, z + h, mat, { bevel: 0.2 }));
    });
}
const wipers = (m, a, b, w) => loose(m, () => { for (const y of [-w * 0.55, w * 0.2]) m.beam([a[0] + 0.15, y, a[1] + 0.35], [a[0] + (b[0] - a[0]) * 0.62 + 0.15, y + w * 0.42, a[1] + (b[1] - a[1]) * 0.62 + 0.35], 0.24, 0.24, BLACK); });
// Cabin of glass with real posts and a roof. foot, top = [rear x, front x], w0, w1 = half widths; posts = x of the posts between
function cabin(m, { foot, top, z0, z1, w0, w1, posts = [], paint, roof = paint, glass = PANE }) {
    const ring = ([a, b], w, z) => [[b, w, z], [a, w, z], [a, -w, z], [b, -w, z]], at = (x, t) => [x, w0 + (w1 - w0) * t, z0 + (z1 - z0) * t];
    m.loft([ring(foot, w0, z0 - 0.4), ring(top, w1, z1)], glass, { crease: 1 });
    m.both(() => {
        m.beam([foot[0] + 0.1, w0 - 0.15, z0 - 0.4], [top[0], w1, z1], 0.95, 0.95, paint);
        m.beam([foot[1] - 0.1, w0 - 0.15, z0 - 0.4], [top[1], w1, z1], 0.75, 0.75, paint);
        for (const x of posts) m.beam(at(x, -0.05), at(x, 1), 0.5, 0.95, paint);
        // Sill, quarter window behind the windscreen, gutter above the doors
        m.detail(() => {
            m.beam([foot[0] + 0.3, w0 + 0.05, z0], [foot[1] - 0.3, w0 + 0.05, z0], 0.35, 0.45, TRIM);
            m.beam(at(foot[1] - 1.9, 0), at(foot[1] - 0.2 + (top[1] - foot[1]) * 0.66, 0.66), 0.3, 0.3, TRIM);
            m.beam([top[0] - 0.2, w1 + 0.6, z1 + 0.1], [top[1] + 0.2, w1 + 0.6, z1 + 0.1], 0.3, 0.3, TRIM);
        });
    });
    m.rounded(top[0] - 0.8, -w1 - 0.4, z1 - 0.15, top[1] + 0.6, w1 + 0.4, z1 + 0.95, 1, roof, { edge: 0.7, n: 2 });
    m.both(() => m.detail(() => m.box(top[0] - 0.4, w1 + 0.3, z1 - 0.2, top[1] + 0.2, w1 + 0.6, z1 + 0.15, roof)));
    // Rubber around the windscreen and the rear window
    m.detail(() => { for (const [x, w, z] of [[foot[0] - 0.05, w0, z0], [foot[1] + 0.05, w0, z0], [top[0] - 0.05, w1, z1 - 0.15], [top[1] + 0.05, w1, z1 - 0.15]]) m.beam([x, 0.3 - w, z], [x, w - 0.3, z], 0.36, 0.36, BLACK); });
    return wipers(m, [foot[1], z0], [top[1], z1], w0);
}

// Section through a body of sheet metal at x: k = share of the half width w, top and low = its heights.
const section = (w) => ([x, k, top, low]) => {
    const a = w * k, half = [[a * 0.87, low], [a * 0.97, low + 0.6], [a, low + 1.5], [a, top - 1.6], [a * 0.965, top - 0.7], [a * 0.86, top]];
    return [...half, ...[...half].reverse().map(([y, z]) => [-y, z])].map(([y, z]) => [x, y, z]);
};

// ---------------------------------------------------------------- saloon and everything that is cut from it
// x0, x1, w: length and half width. boot, belt, hood, nose: heights from the rear to the front. cab: [foot of the rear window,
// its top, top of the windscreen, its foot], roof: height of the roof, doors: x of the seams.
function saloon(m, c) {
    const { x0, x1, w, belt, roof, paint, front, rear, sill = 2.1, boot = belt - 0.2, hood = belt - 0.6, nose = hood - 0.6, tail = boot - 0.4, cab: [c0, c1, c2, c3], doors = [], posts = doors.slice(1), trim = TRIM, chrome = trim, r = 2.6 } = c, bonnet = [[c3, belt], [(c3 + x1) / 2, (belt + hood) / 2 + 0.12], [x1 - 1.8, hood]];
    m.part('body');
    running(m, { front, rear, w, r, disc: c.disc, lip: trim, rim: c.rim, lugs: c.lugs ?? 0 });
    underside(m, x0 + 1, x1 - 1, w * 0.72, sill);
    inside(m, x0, x1, w, sill, belt - 1.2);
    m.loft([[x0, 0.88, tail - 0.9, sill + 0.8], [x0 + 0.4, 0.94, tail - 0.3, sill + 0.3], [x0 + 1.4, 0.98, tail, sill], [c0, 1, boot, sill], [c0 + 0.6, 1, belt, sill], [c3, 1, belt, sill], [bonnet[1][0], 0.995, bonnet[1][1], sill], [x1 - 1.8, 0.97, hood, sill], [x1 - 0.7, 0.94, nose + 0.1, sill + 0.2], [x1, 0.88, nose - 0.8, sill + 0.8]].map(section(w)), paint, { crease: 30 });
    cabin(m, { foot: [c0 + 0.4, c3 - 0.2], top: [c1, c2], z0: belt, z1: roof, w0: w * 0.88, w1: w * 0.72, posts, paint, roof: c.top ?? paint, glass: c.glass });
    const mid = (sill + belt) / 2 + 0.3;
    m.both((s) => {
        m.box(rear + r + 1.2, w - 0.3, sill - 0.3, front - r - 1.2, w + 0.2, sill + 0.7, BLACK);
        m.detail(() => {
            for (const x of doors) m.box(x - 0.17, w - 0.1, sill + 0.8, x + 0.17, w + 0.07, belt - 0.9, SEAM);
            for (const x of doors.slice(0, -1)) m.box(x + 0.7, w, belt - 2.1, x + 2.3, w + 0.35, belt - 1.6, chrome);
            for (const [a, b] of [[x0 + 1.6, rear - r - 1], [rear + r + 1, front - r - 1], [front + r + 1, x1 - 1]]) if (b - a > 1) m.box(a, w - 0.1, mid - 0.25, b, w + 0.18, mid + 0.25, trim);
            m.box(x1 - 2.2, w * 0.93, nose - 1.7, x1 - 0.7, w + 0.05, nose - 0.9, AMBER);
            m.box(c3 - 1.2, w * 0.86, belt + 0.1, c3 - 0.4, w + 0.5, belt + 0.5, BLACK);
            m.box(c3 - 1.4, w + 0.2, belt + 0.1, c3 - 0.5, w + 1.6, belt + 1.5, c.mirrors ?? trim, { bevel: 0.25, back: S.chrome });
            if (s > 0) m.box(rear - 0.8, w - 0.1, belt - 2.4, rear + 0.8, w + 0.12, belt - 1.1, paint, { bevel: 0.1 });
        });
        G.headlamp(m, x1 + 0.05, w * 0.72, nose - 1.7, c.lamp ?? 1.05, { guard: false, mat: chrome });
        G.tailLamp(m, x0 + 0.1, w * 0.66, tail - 1.9, { w: 2.4, h: 1.3 });
        G.mudFlap(m, rear - r - 0.7, w - 1, sill + 0.4, 2, 1.8);
        c.side?.(m, s);
    });
    m.detail(() => { m.box(c3 + 0.5, -w * 0.8, belt - 0.4, c3 + 0.8, w * 0.8, belt + 0.06, SEAM); m.box(x1 - 0.6, -w * 0.46, sill + 1.6, x1 + 0.25, w * 0.46, nose - 0.8, chrome, { side: S.louvreDark }); for (const y of row(7, -w * 0.38, w * 0.38)) m.box(x1 + 0.2, y - 0.12, sill + 1.7, x1 + 0.4, y + 0.12, nose - 0.9, chrome); m.box(x1 + 0.2, -w * 0.44, (sill + nose) / 2 + 0.2, x1 + 0.5, w * 0.44, (sill + nose) / 2 + 0.5, chrome); m.box(x0 + 0.3, -w * 0.72, tail - 0.02, x0 + 0.55, w * 0.72, tail + 0.1, SEAM); });
    m.both(() => m.detail(() => {
        m.box(doors[0], w - 0.1, sill + 0.8, doors.at(-1), w + 0.07, sill + 1.05, SEAM);
        for (const i of [0, 1]) { const [a, b] = bonnet.slice(i, i + 2); m.beam([a[0] + (i ? 0 : 0.6), w * 0.8, a[1] + 0.02], [b[0], w * 0.79, b[1] + 0.02], 0.34, 0.24, SEAM); }
        m.beam([c0 - 0.3, w * 0.79, boot + 0.02], [x0 + 1.5, w * 0.78, tail + 0.02], 0.34, 0.24, SEAM);
        // Brow over the lamp, reflector in the bumper, hinge of the boot
        m.box(x1 - 1.1, w * 0.72 - 1.3, nose - 0.5, x1 + 0.45, w * 0.72 + 1.2, nose - 0.2, chrome, { bevel: 0.1 });
        m.box(x0 - 1.2, w * 0.72, sill + 0.1, x0 - 0.9, w * 0.9, sill + 0.7, S.tail);
        m.box(c0 - 1, w * 0.45, boot - 0.1, c0 + 0.5, w * 0.45 + 0.35, boot + 0.25, chrome);
        m.box(x0 - 0.1, w * 0.24, tail - 1.7, x0 + 0.3, w * 0.4, tail - 1.1, WHITE);
        m.push().move(x1 + 0.1, w * 0.48, nose - 1.7).rotY(RIGHT).cyl(0, 0, 0, 0.5, 0.6, 0.6, chrome, { n: 7, top: S.head }).pop();
    }));
    m.detail(() => { m.box(x0 - 0.15, -1, tail - 1.3, x0 + 0.2, 1, tail - 0.9, chrome); m.box(x1 - 0.6, -0.4, nose - 0.7, x1 + 0.1, 0.4, nose + 0.1, chrome, { bevel: 0.1 }); });
    bumper(m, x1 + 0.5, w * 0.98, sill - 0.3, trim);
    bumper(m, x0 - 0.5, w * 0.98, sill - 0.3, trim);
    G.numberPlate(m, '-x', x0 - 1.1, 0, sill + 1, c.plate ?? 'C-204', { h: 1.1 });
    G.numberPlate(m, '+x', x1 + 1.1, 0, sill + 0.6, c.plate ?? 'C-204', { h: 0.9 });
    m.point('exhaust', x0 - 0.6, 2.6, sill - 0.8).point('smoke', (c3 + x1) / 2, 0, hood).point('fire', (c3 + x1) / 2 - 1, 0, hood).point('hatch', (c2 + c3) / 2 - 3, -w - 1, sill + 2).point('tow', x0 - 1.2, 0, sill + 0.4);
    c.extra?.(m, c);
    m.hole(front - r - 2.8, w, sill + 2.7, 2).hole(c0, -w * 0.8, belt, 2);
}
// Stripes painted along a bonnet: [y, width] of each
const stripes = (m, { x1, belt, hood, cab: [, , , c3] }, list) => { const line = [[c3 + 0.8, belt], [(c3 + x1) / 2, (belt + hood) / 2 + 0.12], [x1 - 1.8, hood]]; for (const i of [0, 1]) slope(m, line[i], line[i + 1], (l) => { for (const [y, w] of list) m.box(-0.02, y, -0.1, l + 0.02, y + w, 0.09, WHITE); }); };
const FAMILY = { x0: -13.4, x1: 13.4, w: 5.3, belt: 6.9, roof: 10.5, front: 8.4, rear: -8, cab: [-8.6, -5.6, 1.6, 5.2], doors: [-5.4, -1, 4] };
// Bar of lamps on a roof: the halves flash in turn.
function lightBar(m, x, z, w, left = 'red', right = 'blue') {
    m.box(x - 0.9, -w, z, x + 0.9, w, z + 0.6, BLACK);
    const home = m.now;
    for (const [s, colour, tone] of [[-1, left, 'red:3.4'], [1, right, 'glass:3.4']]) {
        const [a, b] = s < 0 ? [-w, -0.8] : [0.8, w];
        m.box(x - 0.8, a, z + 0.6, x + 0.8, b, z + 2, M.paint(colour === left ? tone : right === 'red' ? 'red:3.4' : tone, { gloss: 1, kind: 'none' }), { bevel: 0.35 });
        m.part(s < 0 ? 'beacon' : 'beacon2', { parent: 'body' });
        m.detail(() => m.box(x - 0.95, a - 0.1, z + 0.65, x + 0.95, b + 0.1, z + 2.15, M.light(colour), { bevel: 0.35 }));
        m.now = home;
    }
    m.box(x - 0.7, -0.8, z + 0.6, x + 0.7, 0.8, z + 1.5, TRIM);
    m.anim('beacon', { kind: 'blink', part: 'beacon', seconds: 0.7, on: 0.5 });
    return m.anim('beacon2', { kind: 'blink', part: 'beacon2', seconds: 0.7, on: 0.5, phase: 0.5 });
}
const CHECK = M.make((o, s, t) => M.set(o, (Math.floor(s / 0.9) + Math.floor(t / 0.8)) & 1 ? 'ink:4' : 'white:6'), { edge: 0, kind: 'metal' });

const familyCar = (m) => saloon(m, {
    ...FAMILY, paint: coat('teal:4.6'), top: coat('cream:5.4'), plate: 'C-204',
    extra() {
        whip(m, 5.8, 4.2, 6.8);
        // Rack with two suitcases under a net
        loose(m, () => { for (const x of [-4, 0]) m.beam([x, -3.8, 11.7], [x, 3.8, 11.7], 0.4, 0.4, TRIM); m.box(-4.8, -2.8, 11.9, -0.4, 0.4, 13.9, M.paint('wood:4', { kind: 'none' }), { bevel: 0.4 }); m.box(-3.4, 0.8, 11.9, 0.6, 3.2, 13.5, M.paint('red:3'), { bevel: 0.4 }); for (const x of [-3.8, -1.6]) m.box(x, -2.9, 11.8, x + 0.4, 0.5, 14.05, S.strap); });
    },
});
const roofSign = (m, z) => { m.box(-2.5, -3, z, -0.5, 3, z + 0.5, BLACK); m.box(-2.3, -2.9, z + 0.5, -0.7, 2.9, z + 3, M.light('warm'), { bevel: 0.3 }); label(m, '+x', -0.65, 0, z + 1.7, 'TAX1', 1.7, 'ink:3'); return label(m, '-x', -2.35, 0, z + 1.7, 'TAX1', 1.7, 'ink:3'); };
const cab = (paint, plate, more) => (m) => saloon(m, {
    ...FAMILY, paint, trim: BLACK, chrome: TRIM, disc: 'steel:4.6', plate,
    side(q) { q.detail(() => q.box(-4.3, 5.2, 4.3, 4.2, 5.45, 5.8, CHECK)); },
    extra(q, c) { roofSign(q, c.roof + 0.8); whip(q, -9.6, -3.4, c.belt - 0.2, 6); },
    ...more,
});
// Patrol car: black with white doors, light bar, cage and ram
const patrolCar = (m) => saloon(m, {
    ...FAMILY, paint: INK, top: WHITE, plate: '42', chrome: TRIM,
    side(q) { q.box(-5, 5.1, 2.9, 3.8, 5.42, 6.3, WHITE); G.marking(q, '+y', -0.4, 5.44, 4.6, 2.6, { color: 'glass:2.4' }); label(q, '+y', -11.6, 5.36, 4.9, '42', 1.4, 'white:6'); },
    extra() {
        lightBar(m, -1.6, 11.3, 3.6);
        label(m, 'top', -4, 0, 11.46, '42', 2.2, 'ink:3');
        whip(m, -9.6, 3.2, 6.7, 6.5);
        soft(m, () => { m.pipe([[13.8, -3.6, 2.2], [15.6, -3.6, 2.8], [15.6, -3.6, 5.6], [15.6, 3.6, 5.6], [15.6, 3.6, 2.8], [13.8, 3.6, 2.2]], 0.45, BLACK, { n: 5 }); for (const y of [-1.4, 1.4]) m.box(15.3, y - 0.35, 2.4, 16.1, y + 0.35, 6, BLACK); });
        G.beacon(m, 4.9, -4.6, 6.8, 0.55, { name: 'spot', light: 'white', seconds: 2 });
    },
});
// Small hatchback of the old world
const hatchback = (m) => saloon(m, {
    x0: -9.4, x1: 9.4, w: 4.9, belt: 6.8, roof: 10.8, boot: 6.6, hood: 6.2, front: 5.8, rear: -5.9, r: 2.4, cab: [-8.6, -6.8, 1.2, 4.2], doors: [-2.8, 3.2], posts: [-2.8], paint: coat('leaf:4.4'), top: WHITE, plate: 'E-7',
    side(q) { q.detail(() => q.box(-8, 4.85, 5, 7.8, 5.05, 5.6, WHITE)); },
    extra(q, c) {
        // Open roof, spare wheel on the rear door
        m.detail(() => { m.box(-3.4, -2.4, 11.6, 0.4, 2.4, 11.85, S.louvreDark); stripes(m, c, [[-1.6, 0.8], [0.8, 0.8]]); });
        whip(m, 3.4, -4, 6.8);
        m.push().move(-10.4, 0, 5).rotY(-RIGHT); loose(m, () => G.tyre(m, 2.1, 1.3, { lugs: 8 })); m.pop();
    },
});
// Long black limousine with a flag on each wing
const PENNANT = M.cloth('red:4', { fold: 0.1 });
const limousine = (m) => saloon(m, {
    x0: -19.8, x1: 19.8, w: 5.5, belt: 7.1, roof: 10.8, r: 2.7, front: 14, rear: -13.6, cab: [-14.2, -11.2, 7.4, 10.8], doors: [-11, -6, 0.4, 5.2, 9.8], posts: [-6, 0.4, 5.2], paint: INK, plate: 'A-1', disc: 'white:5.6', lamp: 1.15,
    side(q) { soft(q, () => { q.rod([16.6, 5, 6], [16.6, 5, 10.4], 0.26, TRIM, { n: 5 }); q.push().move(16.6, 5, 10.2).rotZ(Math.PI).flag(0, 0, 0, 3.4, 2.2, PENNANT, { depth: 0.5, steps: 3 }).pop(); q.ball(16.6, 5, 10.6, 0.35, S.brass, { n: 5, rows: 3 }); }); },
    extra() {
        m.detail(() => { m.box(-6, -2.4, 11.6, 1.6, 2.4, 11.9, TRIM); m.box(-5.4, -1.9, 11.7, 1, 1.9, 12.05, S.glassDark); m.box(18.8, -0.3, 5.8, 19.4, 0.3, 7, S.brass); });
        soft(m, () => { m.box(-18, -1.4, 6.8, -16.8, 1.4, 7.2, BLACK); m.pipe([[-17.4, -1.2, 7], [-18.2, -1.2, 8.6], [-18.2, 1.2, 8.6], [-17.4, 1.2, 7]], 0.28, BLACK, { n: 4 }); });
        m.push().move(-19.6, 0, 5.4).rotY(-RIGHT).cyl(0, 0, 0, 0.9, 2, 1.8, INK, { n: 12 }).cyl(0, 0, 0.9, 1.1, 1, 0.8, TRIM, { n: 8 }).pop();
    },
});
// Sports car: long bonnet with a scoop, fastback, stripes over everything, spoiler
const sportsCar = (m) => {
    const c = { x0: -12.8, x1: 13, w: 5.6, belt: 6.3, roof: 9.3, boot: 6.5, hood: 6, nose: 5.4, tail: 6.1, front: 8.4, rear: -7.6, cab: [-9.4, -4.4, 0.2, 4], doors: [-3.6, 3], posts: [-3.6], paint: coat('red:4.2'), mirrors: coat('red:4.2'), plate: 'M-289', disc: 'steel:3.4', rim: 0.64, sill: 1.9 };
    saloon(m, {
        ...c, trim: BLACK, chrome: TRIM,
        side(q) { q.detail(() => { q.box(-3.2, 5.5, 2.7, 3.6, 5.78, 3.3, WHITE); q.box(-6.4, 5.4, 4.7, -4.2, 5.95, 5.8, BLACK, { bevel: 0.2 }); for (const x of [-4.2, 4.6]) q.rod([x, 5.9, 1.7], [x + 0.1, 5.9, 1.7], 0.5, TRIM, { n: 6 }); q.rod([-4.2, 5.9, 1.7], [4.6, 5.9, 1.7], 0.42, TRIM, { n: 6 }); }); },
        extra() {
            m.detail(() => {
                stripes(m, c, [[-1.6, 1.2], [0.4, 1.2]]);
                m.box(-4.8, -1.6, 10.1, 0.4, -0.4, 10.28, WHITE); m.box(-4.8, 0.4, 10.1, 0.4, 1.6, 10.28, WHITE);
                m.box(5.6, -1.4, 6, 8.6, 1.4, 7.1, BLACK, { bevel: 0.4 });
            });
            whip(m, -9.8, 4.2, 6.4, 4.6);
            m.box(-13.2, -5.2, 7.8, -11.2, 5.2, 8.4, c.paint, { bevel: 0.2 });
            m.detail(() => { for (const y of [-4, 4]) m.box(-12.7, y - 0.3, 6, -11.7, y + 0.3, 7.9, c.paint); });
        },
    });
};
// Off-road wagon: high, square, spare wheel on the rear door
const wagon = (paint, chrome, dressed) => (m) => {
    const c = { x0: -12, x1: 12, w: 5.7, belt: 8.2, roof: 12.3, boot: 8.2, hood: 7.8, nose: 7.3, sill: 2.9, front: 7.6, rear: -7.4, r: 3.3, lugs: 16, rim: 0.6, cab: [-11.8, -11, 2.4, 4.8], doors: [-6, -1.4, 3.8], posts: [-6, -1.4], paint, chrome, trim: chrome, plate: 'B-77' };
    saloon(m, {
        ...c,
        side(q) {
            q.detail(() => { q.box(-3.6, 5.5, 2.2, 3.8, 7, 2.8, BLACK, { top: S.grate }); q.beam([-10.8, 4, 13.9], [1.8, 4, 13.9], 0.45, 0.45, chrome); for (const x of [-10.4, -6.4, -2.4, 1.4]) q.box(x - 0.2, 3.8, 13, x + 0.2, 4.2, 13.9, chrome); });
        },
        extra() {
            m.detail(() => { m.push().move(-13, 1.2, 6.8).rotY(-RIGHT); G.tyre(m, 2.9, 1.8, { lugs: 8 }); m.pop(); for (const x of [-9, -5, -1]) m.beam([x, -4, 13.8], [x, 4, 13.8], 0.4, 0.4, chrome); });
            dressed(m);
        },
    });
};
const darkWagon = wagon(INK, TRIM, (m) => { m.detail(() => { m.box(1.2, -3.4, 13.2, 2.2, 3.4, 13.5, BLACK); for (const y of [-2.7, -0.9, 0.9, 2.7]) m.box(1.4, y - 0.7, 13.4, 2.4, y + 0.7, 14.6, BLACK, { side: S.head }); }); soft(m, () => m.pipe([[12.4, -4, 3], [14.2, -4, 3.6], [14.2, -4, 6.8], [14.2, 4, 6.8], [14.2, 4, 3.6], [12.4, 4, 3]], 0.42, TRIM, { n: 5 })); });
const lightWagon = wagon(WHITE, BLACK, (m) => {
    loose(m, () => { G.tarpaulin(m, [-9.4, -3, 15.1], [-9.4, 3, 15.1], 1.2); m.box(-7.6, -3.2, 14, -3, 3, 15.9, M.paint('teal:4', { kind: 'none' }), { bevel: 0.5 }); for (const y of [-1.6, 1.4]) m.box(-7.7, y - 0.2, 13.9, -2.9, y + 0.2, 16.05, S.strap); G.jerrycan(m, -1.2, 1.8, 14, RIGHT); });
    m.both(() => m.detail(() => m.box(-11.4, 5.6, 5.8, 4, 5.85, 6.6, M.paint('orange:4'))));
});

// ---------------------------------------------------------------- pick-up: cab in front, open bed behind
function pickup(m, { paint, second = paint, plate, load, chrome = TRIM }) {
    const w = 5.6, sill = 2.7, belt = 7.5;
    m.part('body');
    running(m, { front: 8.4, rear: -8.4, w, r: 3.3, wide: 2.6 });
    underside(m, -13, 12, 4, sill);
    inside(m, -2.6, 13, w, sill, belt - 1.2);
    m.loft([[-2.6, 1, belt, sill], [5.4, 1, belt, sill], [8.6, 0.995, 7.4, sill], [11.6, 0.97, 7.1, sill], [12.7, 0.94, 6.6, sill + 0.2], [13.2, 0.9, 5.8, sill + 0.8]].map(section(w)), paint, { crease: 30 });
    cabin(m, { foot: [-2.4, 5.2], top: [-2.2, 2.4], z0: belt, z1: 11.6, w0: w * 0.88, w1: w * 0.74, posts: [], paint, roof: second });
    // Bed with walls of sheet, posts, wooden floor and a flap at the rear
    m.box(-13.8, -w, sill + 0.4, -2.9, w, sill + 1.8, DARK, { top: M.planks('timber:3.4', { pw: 1.8, dir: 1 }) });
    m.box(-3.5, -w, sill + 1.8, -2.9, w, belt + 0.2, paint, { back: LINING });
    m.box(-14.2, -w + 0.3, sill + 0.4, -13.6, w - 0.3, belt - 0.3, second, { side: LINING });
    m.both(() => {
        m.box(-13.7, w - 0.55, sill + 1.8, -3.4, w, belt - 0.2, paint, { back: LINING });
        m.box(-13.9, w - 0.8, belt - 0.2, -3.2, w + 0.2, belt + 0.4, second, { bevel: 0.2 });
        m.detail(() => {
            m.box(-1.8 - 0.17, w - 0.1, sill + 0.9, -1.8 + 0.17, w + 0.07, belt - 0.8, SEAM); m.box(4 - 0.17, w - 0.1, sill + 0.9, 4 + 0.17, w + 0.07, belt - 0.8, SEAM);
            m.box(-1.2, w - 0.1, belt - 1.5, 0.4, w + 0.3, belt - 1, chrome);
            m.box(-1.6, w - 0.1, 4.4, 3.8, w + 0.12, 5, second);
            m.box(3.6, w * 0.86, belt + 0.1, 4.6, w + 1.8, belt + 0.5, BLACK); m.box(3.6, w + 0.5, belt + 0.1, 4.4, w + 1.9, belt + 2, chrome, { bevel: 0.25, back: S.chrome });
            for (const x of [-13.2, -4.2]) m.box(x - 0.4, w - 0.1, belt - 0.6, x + 0.4, w + 0.5, belt + 0.9, S.steelDark);
            // Step below the door, ribs of the bed, bar behind the cab with a lamp
            m.box(-1.8, w - 0.6, 2, 4, w + 0.7, 2.6, BLACK, { top: S.grate });
            for (const x of [-12.4, -5]) m.box(x, w - 0.1, sill + 1, x + 0.5, w + 0.2, belt - 0.4, second);
            m.beam([-4, w - 0.8, belt], [-4, w - 1.4, 12.3], 0.6, 0.6, chrome);
            m.box(-4.5, 1.6, 12.4, -3.4, 3.2, 13.8, BLACK, { side: S.head });
        });
        G.headlamp(m, 13.2, 4, 5.2, 1.15, { guard: false, mat: chrome });
        G.tailLamp(m, -14.1, w - 0.9, 5.4, { w: 1.3, h: 2 });
        G.mudFlap(m, -12.6, w - 1, 2.8, 2.6, 2.2);
    });
    m.detail(() => { m.beam([-4, 1.4 - w, 12.3], [-4, w - 1.4, 12.3], 0.6, 0.6, chrome); for (const y of row(5, -2.3, 2.3)) m.box(13.4, y - 0.15, 4.2, 13.7, y + 0.15, 5.9, chrome); m.box(12.6, -2.9, 4, 13.5, 2.9, 6.1, chrome, { side: S.louvreDark }); m.beam([5.7, 0, 7.52], [8.6, 0, 7.42], 0.34, 0.24, SEAM); m.beam([8.6, 0, 7.42], [11.6, 0, 7.12], 0.34, 0.24, SEAM); m.box(-14.5, -1.2, 6.5, -14.1, 1.2, 7, S.pipe); });
    bumper(m, 13.7, 5.5, 2.5, chrome, 1.6);
    bumper(m, -14.6, 5.4, 2.4, chrome, 1.4);
    G.numberPlate(m, '-x', -15.2, 0, 3.2, plate, { h: 1.1 });
    m.point('exhaust', -14.6, 2.6, 2).point('smoke', 9, 0, 7.4).point('fire', 8, 0, 7.4).point('hatch', 1, -w - 1, 5).point('tow', -15.6, 0, 3);
    load(m);
    m.hole(1.4, w, 5.2, 2.4).hole(-9, -w, 7, 2.4);
}
const farmPickup = (m) => pickup(m, {
    paint: coat('glass:3.4'), second: coat('cream:5.4'), plate: 'T-415',
    load() { loose(m, () => { K.crate(m, -12.6, -4.2, 4.6, 4, 4, 3.6); K.crate(m, -8, 0.4, 4.6, 3.6, 3.8, 3); m.push().move(-11, 2.6, 4.6).cyl(0, 0, 0, 4.4, 1.6, 1.6, M.paint('orange:4'), { n: 9, top: GREY }).pop(); m.lathe(-6, -2.6, [[1.8, 4.6], [2, 5.6], [1.6, 7], [0.6, 7.8]], S.canvas, { n: 8, top: S.strap, smooth: true }); G.tools(m, 'top', -12.4, 5.2, 8, ['shovel']); }); },
});
const PUMPKIN = M.make((o, s, t, w) => M.set(o, Math.abs(((s / w) * 8) % 1 - 0.5) > 0.38 ? 'orange:3' : 'orange:4.8'), { gloss: 1, kind: 'none' }), STALK = M.paint('leaf:2.6', { kind: 'none' });
const pumpkinPickup = (m) => pickup(m, {
    paint: coat('terracotta:3.8'), second: coat('terracotta:3.8'), plate: 'H-31', chrome: M.paint('steel:4.6'),
    load() {
        // Boards on the walls keep the harvest on the bed
        m.both(() => m.detail(() => { for (const z of [8.2, 9.5]) m.box(-13.6, 5.1, z, -3.6, 5.6, z + 0.9, S.timber); for (const x of [-13.2, -8.6, -4.2]) m.box(x, 5.5, 7.7, x + 0.7, 5.9, 10.5, S.wood); }));
        loose(m, () => [[-12, -3.4, 7.2, 1.9], [-11.8, 0.2, 7.6, 2.2], [-11.6, 3.6, 7.2, 1.8], [-8.4, -3, 7.6, 2.2], [-8, 0.9, 8, 2.1], [-8.2, 4, 7, 1.6], [-5.2, -3.2, 7.1, 1.7], [-5, 0.2, 7.4, 1.9], [-5.2, 3.4, 7.2, 1.9], [-10, -1.4, 9.6, 1.9], [-6.8, 1.2, 9.8, 1.8], [-9.6, 2.2, 9.6, 1.7]].forEach(([x, y, z, r], i) => { m.push().move(x, y, z).rotZ(i * 1.3).ball(0, 0, 0, r, PUMPKIN, { n: 7, rows: 4, flat: 0.78 }).cyl(0, 0, r * 0.7, r * 0.7 + 0.8, 0.3, 0.2, STALK, { n: 4 }).pop(); }));
    },
});

// ---------------------------------------------------------------- open jeep with its windscreen folded up, seats, spare wheel
function jeep(m) {
    const paint = coat('olive:4.2'), w = 5;
    m.part('body');
    running(m, { front: 7, rear: -6.4, w: w + 0.6, r: 3.3, wide: 2.6, disc: 'olive:4.4', lip: paint });
    underside(m, -10, 10, 3.6, 3);
    m.box(-10.6, -w, 3, 3.4, w, 4.4, DARK);
    m.both((s) => {
        // Tub with the cut for the legs
        m.extrude('y', [[-10.6, 3], [3.6, 3], [3.6, 8], [1.4, 8], [0.4, 5.4], [-3, 5.4], [-4.2, 7.8], [-10.6, 7.8]], w - 0.6, w, paint);
        m.box(3.2, w - 1.4, 6, 10.4, w + 1, 6.8, paint, { bevel: 0.2 });
        m.extrude('y', [[10.4, 6], [11.2, 5], [11.2, 5.8], [10.4, 6.8]], w - 1.4, w + 1, paint);
        G.headlamp(m, 10.7, 2.7, 6.2, 0.95, { guard: false });
        G.tailLamp(m, -10.7, 4.5, 7, { w: 0.9, h: 1.2 });
        // Seats and the bench behind
        m.box(-3, 0.8, 4.4, 0.4, 4, 5.8, LINING, { bevel: 0.4 });
        m.push().move(-3, 0, 5.6).rotY(-0.2).box(-0.6, 0.8, 0, 0.4, 4, 4, LINING, { bevel: 0.3 }).pop();
        m.detail(() => { m.box(-1.6, w, 5.8, -0.4, w + 0.3, 6.2, S.pipe); m.box(4, 3.3, 7.8, 5, 3.9, 8.6, BLACK); m.box(-9.4, 3, 4.4, -5, 4.3, 7, s > 0 ? S.can : GREY, { bevel: 0.3 }); });
        m.beam([3.4, 4.4, 8], [2, 4.4, 12], 0.6, 0.6, paint);
        m.beam([-8.6, 4.6, 7.6], [-8.6, 4.4, 13], 0.6, 0.6, BLACK);
    });
    m.extrude('y', [[3.4, 3.6], [10.2, 3.6], [10.2, 7.8], [3.4, 8.6]], -3.7, 3.7, paint, { bevel: 0.5 });
    m.box(10.2, -3.4, 4, 10.7, 3.4, 7.6, paint, { side: M.make((o, s, t, a, b) => M.set(o, t > 0.6 && t < b - 0.5 && ((s + 0.4) % 1) < 0.5 ? 'ink:3' : 'olive:4.2')) });
    m.poly([[3.2, -4, 8.4], [3.2, 4, 8.4], [2.1, 4, 11.6], [2.1, -4, 11.6]], null, PANE);
    m.beam([2, -4.7, 12], [2, 4.7, 12], 0.6, 0.6, paint);
    m.beam([3.4, -4.7, 8.2], [3.4, 4.7, 8.2], 0.6, 0.6, paint);
    m.beam([-8.6, -4.6, 13], [-8.6, 4.6, 13], 0.6, 0.6, BLACK);
    m.detail(() => {
        m.push().move(1.6, -2.4, 8).rotY(-1).torus(0, 0, 0, 1.1, 0.22, BLACK, { n: 9, k: 4 }).rod([0, 0, 0], [0, 0, -1.8], 0.25, BLACK, { n: 4 }).pop();
        m.box(3, -3.6, 7, 3.5, 3.6, 8, BLACK);
        m.push().move(-11.2, 0.9, 6.6).rotY(-RIGHT); G.tyre(m, 3, 2, { lugs: 8, disc: 'olive:4.4' }); m.pop();
        slope(m, [3.4, 8.6], [10.2, 7.8], (l) => G.marking(m, 'top', l / 2, 0, 0.08, 3.2));
        for (const y of [-2, 1]) m.beam([2.9, y, 9], [2.4, y + 1.2, 10.8], 0.22, 0.22, BLACK);
        for (const [x, l] of [[0.6, 2.2], [0.1, 1.6]]) { m.rod([x, 0.2, 4.4], [x - 0.5, 0.2, 4.4 + l], 0.18, S.pipe, { n: 4 }); m.ball(x - 0.5, 0.2, 4.6 + l, 0.35, BLACK, { n: 5, rows: 3 }); }
        for (const s of [-1, 1]) {
            m.box(9.2, s * 3.6 - 0.3, 6.9, 9.9, s * 3.6 + 0.3, 8, S.steelDark); m.box(4.2, s * 3.6 - 0.3, 7.2, 4.9, s * 3.6 + 0.3, 8.4, S.steelDark);
            m.pipe([[-9.8, s * 5.1, 6.4], [-9.8, s * 5.6, 7], [-6, s * 5.6, 7], [-6, s * 5.1, 6.4]], 0.22, BLACK, { n: 4 });
            m.pipe([[11, s * 2.7 - 1, 5], [11.7, s * 2.7 - 1, 5.4], [11.7, s * 2.7 - 1, 7], [11, s * 2.7 - 1, 7.4]], 0.18, BLACK, { n: 4 });
        }
        G.towCable(m, [[12.2, -4, 4.6], [12.6, 0, 4.4], [12.2, 4, 4.6]], { r: 0.3, eyes: false });
    });
    loose(m, () => { G.jerrycan(m, -11.4, -2.9, 4, RIGHT); G.tools(m, '-y', 0.4, -5, 6.4, ['shovel']); G.tarpaulin(m, [-7.4, -3.6, 7.6], [-7.4, 3.6, 7.6], 1); });
    bumper(m, 11.4, 5.4, 3, paint, 1.4);
    G.towHook(m, 12, 2.6, 3.7); G.towHook(m, 12, -2.6, 3.7);
    G.numberPlate(m, '+x', 12.1, 0, 3.8, 'X-17', { h: 0.9 });
    whip(m, -9.6, -4.4, 7.8, 8);
    m.point('exhaust', -11, 2.6, 2).point('smoke', 7, 0, 8.4).point('fire', 7, 0, 8.4).point('hatch', -1.4, -6, 4).point('tow', -11.6, 0, 4);
    m.hole(6, 4, 7, 2.4);
}

// ---------------------------------------------------------------- London cab: upright, black, lamp on the roof
const londonCab = (m) => saloon(m, {
    x0: -12, x1: 12.4, w: 5.2, belt: 7.4, roof: 12, boot: 7.4, hood: 7.2, nose: 6.6, sill: 2.4, front: 8.2, rear: -7.7, r: 2.75, cab: [-10.8, -9.2, 2.2, 4.4], doors: [-6.4, -1, 3.4], paint: INK, plate: 'K-11', lamp: 1.2,
    extra() {
        m.box(1.2, -1.8, 12.8, 2.6, 1.8, 14.2, M.light('warm'), { bevel: 0.4 });
        label(m, '+x', 2.65, 0, 13.5, 'TAX1', 0.8, 'ink:3');
        m.detail(() => { m.box(12.2, -1.9, 3.4, 12.9, 1.9, 6.8, TRIM, { side: S.louvreDark }); m.box(12.4, -0.3, 6.8, 12.9, 0.3, 7.6, TRIM); });
        whip(m, 4.6, 4, 7.4, 6);
    },
    side(q) { q.detail(() => { q.box(-11, 5.1, 5.7, 11.4, 5.35, 5.95, M.paint('gold:4.4')); q.box(2.6, 4.9, 2.4, 4.6, 6.2, 2.9, BLACK); }); },
});

export const CARS = {
    CAR: vehicle(familyCar),
    TAXI: vehicle(cab(coat('gold:4.8'), 'T-08')),
    YCAB: vehicle(cab(coat('gold:4.8'), 'T-53', { x0: -14, x1: 14, front: 9, rear: -8.6, belt: 6.7, roof: 10.2, cab: [-9, -6, 2.4, 6.2], doors: [-5.8, -1, 4.8], trim: TRIM })),
    BCAB: vehicle(londonCab),
    COP: vehicle(patrolCar),
    EUROC: vehicle(hatchback),
    LIMO: vehicle(limousine),
    STANG: vehicle(sportsCar),
    SUVB: vehicle(darkWagon),
    SUVW: vehicle(lightWagon),
    PICK: vehicle(farmPickup),
    PTRUCK: vehicle(pumpkinPickup),
    JEEP: vehicle(jeep),
};
