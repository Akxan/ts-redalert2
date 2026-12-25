// Homesteader, the construction yard of the blue side on its way: 8.7 x 4.2 x 4.1 m, a house folded onto the carrier of a heavy crane. Ten wheels of 1.15 m carry 40 t. Two people
// sit low in front behind one wide pane; then come the generator and the house, whose walls lie folded against its sides, and along its roof the crane that will put them up, steered
// by radio. Four jacks take the load first. One knows it by the yellow boom along its back and by the front door in its side. Units of 12.5 cm.
// Order: frame, cab, generator, house, what stands at the stern, crane, the whole.
import { C, GLASS, axles, doorway, eased, glazed, grip, housing, inlaid, lining, opening, sheets, spot } from '../lib/coach.mjs';
import { M, S, facing, lod, onto, small, tiny } from '../lib/gear.mjs';
import { hookBlock, jack } from '../lib/works.mjs';
import { breach, scar } from '../lib/wreck.mjs';
import { A, U } from '../lib/allied.mjs';
import { foldedChair, louvres, shackle, sign, sitter } from './fittings.mjs';

const RIGHT = Math.PI / 2, RING = { open: true, bottom: null };
const AXLES = [{ x: 20, steer: true }, { x: 9.9, steer: true }, -6.6, -16.6, -26.6], TYRE = { y: 14.9, r: 4.6, w: 3.3 };
const STERN = -34.2, DECK = 12, SIDE = 16.3, BACK = -30.4, ROOF = 25.2, SUNK = 1.8;
const WHITE = M.paint('white:4.7'), YELLOW = M.paint('gold:4.5'), RIM = M.paint('white:5.2', { surface: 'none' }), CARD = M.paint('steel:4.4', { kind: 'none', surface: 'leather', edge: 0.3 });
// Floor, wall and roof of the house lie on each other; from above and from the ends one sees their edges.
const LAYERS = M.make((o, s, t, w, h) => { const q = w > h ? t / h : s / w; M.set(o, q < 0.42 ? 'steel:4.4' : q < 0.5 ? 'ink:3' : q < 0.92 ? 'white:5' : 'ink:3'); }, { edge: 0.4, surface: 'plate' });
const CELLS = M.make((o, s, t) => M.set(o, M.mod(s, 1.3) < 0.13 || M.mod(t, 1.3) < 0.13 ? 'steel:5' : M.mod(s, 1.3) < 0.3 ? 'glass:3' : 'glass:1.7'), { edge: 0, surface: 'glass' });
const RUST = M.paint('terracotta:3', { surface: 'cast' }), SOIL = M.paint('wood:1.8', { kind: 'none', surface: 'none' }), HERB = M.paint('leaf:4', { kind: 'none', surface: 'none' }), BLOOM = M.paint('gold:5.4', { kind: 'none', surface: 'none' });
const SHUTTER = M.make((o, s, t) => { const q = M.mod(t, 1); M.set(o, q < 0.14 ? 'ink:4' : q < 0.4 ? 'steel:4' : 'steel:4.8'); }, { edge: 0.4, surface: 'plate' }), CORD = M.make((o, s, t) => M.set(o, M.mod(t + s * 0.02, 0.5) < 0.14 ? 'ink:3' : 'orange:4'), { edge: 0.2, kind: 'none', surface: 'rubber' });
const isWreck = (m) => m.state === 'wreck';

// ---------------------------------------------------------------- frame
// Plate beside the wheels at `at` (the front one first) with an arch above each; in front of `door` it ends below the cab.
function sidePlate(m, x0, x1, at, door = x1) {
    const R = 5.15, low = 7.2, from = Math.asin((low - TYRE.r) / R), arch = (x, n) => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((Math.PI - 2 * from) * i) / n; return [x + R * Math.cos(a), TYRE.r + R * Math.sin(a)]; });
    const draw = (n) => m.extrude('y', [[x0, DECK + 0.12], [door, DECK + 0.12], ...(door < x1 ? [[door, 10.3], [x1, 10.3]] : []), [x1, low], ...at.flatMap((x) => arch(x, n)), [x0, low]], SIDE - 0.5, SIDE, S.team);
    lod(m, () => draw(2), () => draw(4), () => draw(8));
    U.studs(m, [x0 + 0.6, SIDE, DECK - 0.5], [door - 0.6, SIDE, DECK - 0.5], Math.round((door - x0) / 2.4), [0, 1, 0]);
}
function frame(m) {
    m.box(STERN, -SIDE + 0.4, DECK - 1.4, 20.2, SIDE - 0.4, DECK, S.fitting, { top: A.deck });
    m.box(-32.8, -5.8, 6.4, 25, 5.8, DECK - 1.3, S.fitting);
    m.both((s) => {
        sidePlate(m, -31.4, -1.7, [-6.6, -16.6, -26.6]);
        sidePlate(m, 4.9, 25.4, [20, 9.9], 20.4);
        for (const x of [-31.7, 4.6]) U.mudFlap(m, x, TYRE.y, 8, 3, 5.6);
        small(m, () => m.box(STERN - 0.8, 9.2, 7.6, STERN, 15.8, DECK, S.hazard, { bevel: 0.16 }));
        U.tailLamp(m, STERN - 0.8, 13, 10.6, { w: 2.2, h: 1 });
        shackle(m, '-x', STERN - 0.8, 7.2, 9.8);
        m.point('tow', STERN - 1.4, 7.2, 9.2).point('dust', -31, TYRE.y, 0.3).point('trail', -26.6, TYRE.y, 0).point('door', 25, 20, 0);
    });
    m.box(STERN - 0.8, -9.2, 8.4, STERN, 9.2, DECK, S.fitting);
    U.numberPlate(m, '-x', STERN - 0.8, 0, 10.6, '77-204', { h: 0.9 });
}

// ---------------------------------------------------------------- cab
const CHIN = [[4.5, 25.5, 32.2, 13.8, [0.5, 3.4]], [6.3, 25.5, 33.7, 14.5, [0.5, 4.2]], [10.2, 25.5, 34, 14.75, [0.5, 4.4]]];
const SHELL = [[10.2, 20.7, 34, 14.75, [0.6, 4.4]], [12.7, 20.7, 34.2, 14.95, [0.6, 4.6]], [21.4, 20.7, 31.4, 14.4, [0.6, 4.4]], [22.9, 21, 30.1, 13.7, [0.5, 3.8]], [23.7, 21.9, 28.2, 12.3, [0.5, 2.8]]];
const FRONT = [32.8, 0, 17.05], TILT = [0.952, 0, 0.306], FLOOR = 10.8, TOP = 23.7, REACH = { low: -1.6, high: 1 };
const PANE = eased([[-13.3, -3.8], [13.3, -3.8], [12.8, 3.9], [-12.8, 3.9]], 1.3, 3), WINDOW = eased([[22.5, 14.1], [26.7, 14.1], [25.9, 20.7], [22.5, 20.7]], 0.6, 2), DOOR = [[21.7, 11], [27.4, 11], [27.4, 14], [26.5, 21.5], [21.7, 21.5]];
function cab(m) {
    const cracked = m.state === 'damaged', clear = m.damaged ? 1 : 2;
    housing(m, CHIN, S.team, { bands: [S.fitting], open: true, steps: [1, 2, 4] });
    sheets(m, () => housing(m, SHELL, WHITE, { bands: [S.team], steps: [1, 2, 4] }));
    facing(m, FRONT, TILT, () => {
        glazed(m, PANE, { low: -3, high: 1.4, clear, broken: cracked ? 'cracked' : undefined, wide: 0.3 });
        small(m, () => m.box(-10.2, 4.35, -0.3, 10.2, 4.6, 1.5, S.team, { bevel: 0.1 }));
        if (!isWreck(m)) for (const u of [-7.4, 1.4]) U.wiper(m, 'here', u, -3.9, 0.1, 6, 0.75);
    });
    m.both((s) => {
        onto(m, '+y', 0, 14.95, 0, () => doorway(m, s > 0 ? 'doorR' : 'doorL', DOOR, { hinge: 27.3, ...REACH, ajar: isWreck(m) && s > 0 ? 1 : 0, card: CARD, edge: WHITE }, () => {
            glazed(m, WINDOW, { ...REACH, clear, broken: cracked && s < 0 ? 'cracked' : undefined });
            grip(m, 22.8, 12.9, 0.02);
        }));
        inlaid(m, '+x', 33.85, 8.5, 8.6, { r: 1.2, out: 0.34, broken: m.damaged && s < 0 });
        inlaid(m, '+x', 33.85, 6, 8.6, { shape: [1.1, 1.5], ring: S.fitting, lens: S.lensAmber, point: null });
        U.step(m, '+y', 27.6, 14.5, 6.8, 3.4, 1.1);
        U.mirror(m, 28.4, 14.3, 16.8, { reach: 1.7, w: 1.4, h: 3.6 });
        shackle(m, '+x', 33.2, 4.9, 6.2);
        m.point('tow', 34.6, 4.9, 5.6);
    });
    sign(m, [34, 0, 10], [1, 0, -0.077], 3.9);
    winch(m);
    cabRoof(m);
    lining(m, CARD, { from: clear, within: (x) => x > 20 });
    if (m.damaged) m.detail(() => inside(m)); else m.fine(() => inside(m));
}
// Two seats, one wheel; the radio set for the crane lies between them.
function inside(m) {
    m.box(21, -14, FLOOR - 0.2, 33.4, 14, FLOOR, C.floor);
    m.box(30.6, -12.6, FLOOR, 33.3, 12.6, 13.2, CARD, { bevel: 0.3 });
    U.dashboard(m, 31.2, -6.2, 13, { w: 6, h: 1.4 });
    m.both(() => U.seat(m, 25.2, 6.2, FLOOR - 0.4, { w: 4.2, back: 5 }));
    U.steeringWheel(m, 29.8, -6.2, 14.4, { r: 1.6, lean: 0.7 });
    m.box(23.4, -1.9, FLOOR, 29.6, 1.9, 12.6, S.fitting, { bevel: 0.2 });
    if (isWreck(m)) return;
    m.box(26.4, -1.1, 12.6, 28.4, 1.1, 13.4, YELLOW, { bevel: 0.1 });
    if (m.damaged) return;
    sitter(m, 25.4, -6.2, 13.4, { reach: [3.6, 2.3], hat: A.warning, coat: A.overall, vest: A.jacket });
    sitter(m, 25.4, 6.2, 13.4, { reach: [2.8, 1.8], hat: RIM });
}
// Drum of the rope behind an opening in the chin, rollers at its edges, the hook made fast beside it.
function winch(m) {
    onto(m, '+x', 33.4, 0, 6, () => {
        m.detail(() => opening(m, [[-2.6, -0.9], [2.6, -0.9], [2.6, 1], [-2.6, 1]], { low: -2.6, high: 1.4, t: 2, mat: S.gloom }));
        m.detail(() => m.poly([[-2.6, -0.9, -1.6], [2.6, -0.9, -1.6], [2.6, 1, -1.6], [-2.6, 1, -1.6]], [0, 0, 1], S.gloom));
        small(m, () => { m.push().move(-2.2, 0, -0.9).rotY(RIGHT); m.round(0.8, (n) => m.lathe(0, 0, [[0.85, 0], [0.85, 4.4]], S.cable, { n, ...RING })); m.pop(); });
    });
}
function cabRoof(m) {
    const dead = isWreck(m);
    U.hatch(m, 24.2, -3.5, TOP, 2.1, { name: 'hatch0', inside: 'room', deep: 0.42, mat: S.team, ajar: dead ? 1.6 : 0 });
    // Box that cools the cab: the fan is cut into the fine one only
    const cooler = (look) => m.box(22.9, 4.4, TOP - 0.05, 27.4, 9.2, TOP + 1, A.armour, { bevel: 0.24, ...look });
    m.fine(() => { cooler(); U.fanGrille(m, 25.1, 6.8, TOP + 1, 1.6); });
    m.detail(() => m.level(() => cooler({ top: S.grate, edge: A.armour }), () => {}));
    for (const y of [-8, -3.6, 3.6, 8]) spot(m, 28.9, y, TOP + 0.65, 0.66, { point: false, broken: m.damaged && y === 3.6 });
    small(m, () => m.box(28.2, -9.4, TOP - 0.62, 28.9, 9.4, TOP - 0.2, S.fitting));
    U.beacon(m, 23.6, -10.7, TOP - 0.1, 0.8);
    if (dead) m.part('beacon2', { parent: 'body', pivot: [23.6, 10.7, TOP] }).part('body'); else U.beacon(m, 23.6, 10.7, TOP - 0.1, 0.8, { name: 'beacon2', seconds: 1.3 });
    if (!dead) U.aerial(m, 22.4, 1.6, TOP, 13, { lean: m.damaged ? 0.5 : 0.08 });
}

// ---------------------------------------------------------------- generator
const BAY = { x0: 11, x1: 20, y: 13.4, top: 24.4 };
function generator(m) {
    const { x0, x1, y, top } = BAY, mid = (x0 + x1) / 2;
    housing(m, [[DECK - 0.05, x0, x1, y, 0.8], [top - 1, x0, x1, y, 0.8], [top, x0 + 0.8, x1 - 0.8, y - 0.8, 0.6]], WHITE, { steps: [1, 1, 2], floor: null });
    m.both((s) => {
        louvres(m, '+y', mid, y, 18.6, 6.4, 7.6, { slats: 8, frame: A.armour });
        small(m, () => m.box(mid - 3.2, y - 0.05, 12.9, mid + 3.2, y + 0.16, 14.2, S.hazard));
        U.fanGrille(m, 16, 7.8, top, 2.8, { mat: A.armourDark, blades: 6 });
        if (!(m.damaged && s > 0)) U.exhaust(m, [[12.6, 11, top - 1], [12.6, 11, top + 2.2], [11.7, 11, top + 3.8]], 0.7, { shield: false });
        // Trestle on which the boom lies
        m.detail(() => m.beam([14.6, 3.4, top], [14.6, 1.6, 27.4], 0.5, 0.5, YELLOW));
    });
    small(m, () => m.box(14.1, -2.2, 27, 15.1, 2.2, 27.5, YELLOW, { bevel: 0.1 }));
}

// ---------------------------------------------------------------- house
const WALL = { x0: -30.2, step: 13.5, y: 15.6, z0: 12.5, z1: 25.2 };
// Raised frame around a field of a wall that looks to +Y: [x0, x1], [z0, z1] outside, w wide, t high.
function rim(m, [x0, x1], [z0, z1], y, w, t, mat) {
    const ring = (d, v) => [[x0 + d, v, z0 + d], [x1 - d, v, z0 + d], [x1 - d, v, z1 - d], [x0 + d, v, z1 - d]];
    return m.detail(() => m.oneSided(() => m.skin([ring(0, y - 0.05), ring(0, y + t), ring(w, y + t), ring(w, y - 0.05)], mat, { crease: 5, flip: false })));
}
// Window of the later house, its shutters folded back; on the right the herbs of the cook travel along
function window(m, x, z, y, s) {
    const w = 5.4, h = 5.6, a = x - w / 2, c = x + w / 2, b = z - h / 2, d = z + h / 2;
    m.poly([[a, y + 0.06, b], [c, y + 0.06, b], [c, y + 0.06, d], [a, y + 0.06, d]], [0, 1, 0], m.damaged && s < 0 || isWreck(m) ? S.gloom : GLASS.far);
    rim(m, [a - 0.34, c + 0.34], [b - 0.34, d + 0.34], y, 0.36, 0.24, A.armour);
    m.detail(() => { for (const [u, v] of [[a - 2.5, a - 0.5], [c + 0.5, c + 2.5]]) m.box(u, y - 0.05, b, v, y + 0.2, d, S.team); m.box(x - 0.16, y, b, x + 0.16, y + 0.18, d, A.armour); m.box(a - 0.5, y - 0.05, b - 0.6, c + 0.5, y + 0.6, b - 0.3, A.armour); });
    tiny(m, () => {
        m.box(a, y, z + 0.8, c, y + 0.16, z + 1.04, A.armour);
        for (const u of [a - 2.3, c + 0.7]) for (let i = 0; i < 6; i++) m.box(u, y + 0.15, b + 0.3 + i * 0.88, u + 1.6, y + 0.3, b + 0.76 + i * 0.88, S.teamDark);
    });
    if (s < 0 || m.damaged) return;
    small(m, () => m.box(a + 0.2, y, b - 1.7, c - 0.2, y + 1, b - 0.58, S.handle, { top: SOIL }));
    tiny(m, () => { for (let i = 0; i < 6; i++) { const u = a + 0.75 + i * 0.78, r = 0.42 + (i % 3) * 0.1; m.ball(u, y + 0.5, b - 0.3 + (i % 2) * 0.16, r, i % 3 === 1 ? BLOOM : HERB, { n: 5, rows: 3 }); } });
}
// The front door with its number, a lamp and the step that is folded up against it
function frontDoor(m, x, y) {
    const [a, c, b, d] = [x - 1.9, x + 1.9, 13.6, 23];
    m.poly([[a, y + 0.06, b], [c, y + 0.06, b], [c, y + 0.06, d], [a, y + 0.06, d]], [0, 1, 0], A.armour);
    rim(m, [a - 0.35, c + 0.35], [b - 0.35, d + 0.35], y, 0.4, 0.26, S.fitting);
    small(m, () => onto(m, '+y', x, y + 0.06, 20.2, () => { m.round(1, (n) => { m.lathe(0, 0, [[1.25, 0], [1.25, 0.16], [1, 0.16], [1, 0.02]], S.bright, { n: n + 2, open: true, bottom: null, top: GLASS.far }); }); }));
    U.handle(m, [x - 1.4, y + 0.06, 16.8], [x - 1.4, y + 0.06, 18.4], [0, 0.4, 0], S.bright, 0.12);
    small(m, () => { m.box(x + 2.9, y - 0.05, 21, x + 3.9, y + 0.7, 22.2, S.fitting, { bevel: 0.1 }); m.box(a + 0.2, y + 0.2, 13.8, c - 0.2, y + 0.42, 15.6, A.deck); });
    sign(m, [x + 3.9, y, 18.6], [0, 1, 0], 2.4, { text: '7', color: 'team:4' });
}
// One side: three panels in their frames, hinges below, latches above
function wall(m, s) {
    const { x0, step, y, z0, z1 } = WALL, home = m.now, torn = m.damaged && s > 0;
    m.part(s > 0 ? 'wallR' : 'wallL', { parent: 'body', pivot: [-10, y, z0] });
    m.box(x0, 14.25, z0, x0 + 3 * step, y, z1, WHITE, { top: LAYERS, side: LAYERS, back: LAYERS });
    for (let i = 0; i < 3; i++) {
        const a = x0 + i * step, b = a + step, mid = (a + b) / 2, field = i ? WHITE : S.team, face = y + 0.75;
        m.box(a, y, z0, b, face, z1, field);
        rim(m, [a, b], [z0, z1], face, 0.75, 0.24, A.armour);
        U.studs(m, [a + 0.4, face + 0.24, z1 - 0.38], [b - 0.4, face + 0.24, z1 - 0.38], 8, [0, 1, 0]);
        if (i === 0) { if (torn) breach(m, [mid + 1.6, face, 17.6], '+y', 1.9, { seed: 5 }); else sign(m, [mid, face, 18.8], [0, 1, 0], 7.4); }
        if (i === 1) window(m, mid, 19.2, face, s);
        if (i === 2) { if (s > 0) frontDoor(m, mid - 1, face); else { sign(m, [mid, face, 18.8], [0, 1, 0], 4.6, { text: '204', color: 'steel:4.2' }); scar(m, '+y', mid + 3, face + 0.05, 15.4, 3.4, 0.3); } }
        small(m, () => m.box(mid - 0.7, y - 0.8, z1 - 0.8, mid + 0.7, face + 0.42, z1 + 0.24, YELLOW, { bevel: 0.1 }));
    }
    small(m, () => m.push().move(x0, y + 0.55, z0 - 0.16).rotY(RIGHT) && m.round(0.4, (n) => m.lathe(0, 0, [[0.34, 0], [0.34, 3 * step]], S.fitting, { n, bottom: S.fitting })) && m.pop());
    tiny(m, () => { for (let i = 0; i < 12; i++) m.box(x0 + 0.9 + i * 3.4, y + 0.1, z0 - 0.62, x0 + 2.3 + i * 3.4, y + 1.02, z0 + 0.34, S.fitting, { bevel: 0.08 }); });
    m.now = home;
}
function houseBody(m) {
    const { x0, step, z0, z1 } = WALL, front = x0 + 3 * step;
    m.box(BACK, -14.2, DECK - 0.05, front, 14.2, ROOF, isWreck(m) ? A.armourDark : WHITE);
    m.both((s) => {
        wall(m, s);
        // Rams that will lower the walls
        U.piston(m, [BACK - 0.7, 12.4, 13], [BACK - 0.7, 14.9, 22.6], 0.5, { mat: A.armourDark });
        small(m, () => { m.box(BACK - 1.1, 14.4, 22, BACK + 0.3, 15.4, 23.2, S.fitting); m.box(BACK - 1.1, 11.9, 12, BACK, 12.9, 13.5, S.fitting); });
        // What lay behind the wall that has come down: a room without anything
        if (isWreck(m) && s > 0) m.detail(() => { for (let i = 0; i < 3; i++) { const a = x0 + i * step + 0.8, b = a + step - 1.6; m.poly([[a, 14.24, z0 + 1], [b, 14.24, z0 + 1], [b, 14.24, z1 - 1], [a, 14.24, z1 - 1]], [0, 1, 0], S.gloom); } });
    });
    roof(m, front);
}
// Cells for the sun on the left, a star and the girders of the later hall on the right
function roof(m, front) {
    m.both((s) => {
        const top = ROOF + 0.6;
        m.level(() => m.box(-29.6, 5.6, ROOF - 0.05, front - 0.4, 13.8, top, WHITE), () => m.box(-29.6, 5.6, ROOF - 0.05, front - 0.4, 13.8, top, WHITE, { bevel: 0.2 }));
        if (s > 0) { small(m, () => m.box(0.4, 6.4, top - 0.05, front - 1.2, 13, top + 0.16, S.team, { bevel: 0.08 })); sign(m, [4.8, 9.7, top + 0.16], [0, 0, 1], 5.4); girders(m, top); }
        else for (const x of [-27.4, -18, -8.6, 0.8]) { if (m.damaged && x === -8.6) { small(m, () => m.box(x, 6.4, top - 0.05, x + 8.6, 13, top + 0.2, S.fitting)); continue; } m.box(x, 6.3, top - 0.05, x + 8.8, 13.1, top + 0.4, A.armour, { top: isWreck(m) ? S.gloom : CELLS }); }
    });
    m.poly([[-29.8, -5.4, ROOF + 0.06], [front - 0.4, -5.4, ROOF + 0.06], [front - 0.4, 5.4, ROOF + 0.06], [-29.8, 5.4, ROOF + 0.06]], [0, 0, 1], A.deck);
}
function girders(m, z) {
    const dead = isWreck(m), low = dead ? -0.05 : 0.4; // the battens below them have burnt
    const profile = (y, h) => [[-0.7, 0], [0.7, 0], [0.7, 0.24], [0.13, 0.36], [0.13, 1.24], [0.7, 1.36], [0.7, 1.6], [-0.7, 1.6], [-0.7, 1.36], [-0.13, 1.24], [-0.13, 0.36], [-0.7, 0.24]].map(([a, b]) => [y + a, z + h + b]);
    m.core(() => m.box(-27, 7, z, -2, 12.6, z + 2, RUST));
    small(m, () => {
        if (!dead) for (const x of [-25, -14.6, -4.2]) m.box(x - 0.35, 6.6, z - 0.05, x + 0.35, 13, z + 0.42, S.handle);
        [[7.7, 0], [9.25, 0.7], [10.8, -0.6], [12.3, 0.2]].forEach(([y, x], i) => { m.push(); if (m.damaged && i === 3) m.move(-14, 12.3, 0).rotZ(0.09).move(14, -11.9, 0); m.level(() => m.box(-27 + x, y - 0.7, z + low, -2 + x, y + 0.7, z + low + 1.6, RUST), () => m.extrude('x', profile(y, low), -27 + x, -2 + x, RUST)); m.pop(); });
        if (!dead) for (const x of [-20, -9.4]) m.pipe([[x, 6.5, z], [x, 6.8, z + 2.1], [x, 13, z + 2.1], [x, 13.3, z]], 0.16, S.strap, { n: 4, open: true });
    });
}

// ---------------------------------------------------------------- stern: a platform before the gate of the workshop
function stern(m) {
    onto(m, '-x', BACK, 0, 0, () => {
        m.poly([[-6, 12.6, 0.05], [6, 12.6, 0.05], [6, 23.2, 0.05], [-6, 23.2, 0.05]], [0, 0, 1], SHUTTER);
        small(m, () => { for (const [a, b, c, d] of [[-6.8, 12, -6, 24], [6, 12, 6.8, 24], [-6, 23.2, 6, 24.6]]) m.box(a, b, -0.05, c, d, 0.5, S.hazard, { bevel: 0.1 }); });
    });
    U.ladder(m, '-x', BACK, -9.4, 12, 2.8, 14.4, { mat: YELLOW, off: 0.9 });
    m.both(() => {
        U.handrail(m, [[BACK - 0.4, 15.4, DECK + 6], [STERN + 0.5, 15.4, DECK + 6], [STERN + 0.5, 9.4, DECK + 6]], { posts: 3, up: [0, 0, -6], mat: YELLOW });
    });
    reel(m, -32.2, 9.6, 15.2);
    if (!m.damaged) { foldedChair(m, [BACK - 1.6, -4.4, DECK + 0.05], [0.9, 0, 6], [0, 1, 0], { cloth: S.team }); foldedChair(m, [BACK - 2.1, -3.4, DECK + 0.05], [0.9, 0, 6], [0, 1, 0]); }
}
// Drum with the cable that will bring the current
function reel(m, x, y, z) {
    m.push().move(x, y - 1.9, z).rotX(-RIGHT);
    lod(m, () => m.cyl(0, 0, 0, 3.8, 2.4, 2.4, CORD, { n: 7 }), () => { m.lathe(0, 0, [[2, 0.3], [2, 3.5]], CORD, { n: 9, ...RING }); for (const k of [0, 3.4]) m.cyl(0, 0, k, k + 0.4, 2.6, 2.6, YELLOW, { n: 10 }); }, () => { m.lathe(0, 0, [[2, 0.3], [2, 3.5]], CORD, { n: 16, ...RING }); for (const k of [0, 3.4]) { m.cyl(0, 0, k, k + 0.4, 2.6, 2.6, YELLOW, { n: 18 }); } m.cyl(0, 0, -0.4, 4.2, 0.5, 0.5, S.bright, { n: 8 }); });
    m.pop();
    small(m, () => { for (const v of [-2.5, 2.2]) m.extrude('y', [[x - 1.7, DECK - 0.05], [x + 1.7, DECK - 0.05], [x + 0.4, z + 0.5], [x - 0.4, z + 0.5]], y + v, y + v + 0.3, S.fitting); });
}

// ---------------------------------------------------------------- crane
const POST = -17, FOOT = [-22.4, 0, 30.7], DROOP = 0.045;
function crane(m) {
    m.round(5, (n) => m.lathe(POST, 0, [[5.1, ROOF], [5.1, ROOF + 0.6], [4.5, ROOF + 0.9], [4.5, ROOF + 1.5]], S.fitting, { n, bottom: null }));
    U.boltRing(m, POST, 0, ROOF + 0.6, 4.8, 16, 0.15);
    m.part('crane', { parent: 'body', pivot: [POST, 0, ROOF + 1.5] });
    const z = ROOF + 1.55;
    lod(m, () => m.box(-28.6, -4.4, z, -9.6, 4.4, z + 1, YELLOW), ...[0, 0.18].map((bevel) => () => m.extrude('z', [[-28.6, -4.6], [-11.4, -4.6], [-9.4, -2.8], [-9.4, 2.8], [-11.4, 4.6], [-28.6, 4.6]], z, z + 1, YELLOW, { bevel })));
    // Slabs that hold the balance, the gear of the rope before them
    for (const [a, b] of [[z + 0.95, z + 2.6], [z + 2.65, z + 4.2]]) m.level(() => m.box(-30.2, -5, a, -27, 5, b, S.fitting, { back: S.hazard }), () => m.box(-30.2, -5, a, -27, 5, b, S.fitting, { back: S.hazard, bevel: 0.2 }));
    m.push().move(-25.4, -1.5, z + 2.3).rotX(-RIGHT); small(m, () => m.round(1.2, (n) => m.lathe(0, 0, [[1.5, 0], [1.5, 0.2], [1.1, 0.24], [1.1, 2.76], [1.5, 2.8], [1.5, 3]], S.cable, { n, bands: [S.fitting, S.fitting, S.cable, S.fitting, S.fitting] }))); m.pop();
    m.both((s) => {
        const cheek = [[-25.6, z + 0.95], [-17.6, z + 0.95], [-20.6, z + 4.6], [-22, z + 5.2], [-23.6, z + 4.9]];
        m.level(() => m.extrude('y', cheek, 1.9, 2.5, YELLOW), () => m.extrude('y', cheek, 1.9, 2.5, YELLOW, { bevel: 0.14 }));
        m.push().move(FOOT[0], 2.45, FOOT[2]).rotX(-RIGHT); small(m, () => m.round(0.8, (n) => m.lathe(0, 0, [[0.9, 0], [0.8, 0.4]], S.fitting, { n: n + 1, bottom: null }))); m.pop();
        U.piston(m, [-13, 2.9, z + 1.5], [1.4, 2.5, 29.6], 0.62, { mat: A.armourDark });
        small(m, () => m.box(-13.7, 2.3, z + 0.95, -12.3, 3.5, z + 2.1, YELLOW, { bevel: 0.12 }));
        U.eye(m, -28.6, 3.4, z + 4.2, [0, 0, 1], 0.5);
        if (s > 0) U.hose(m, [[-26, 3, z + 1.1], [-24, 3.4, z + 1.8], [-19, 3.6, z + 1.4], [-14, 3.8, z + 1.4]], 0.16);
    });
    small(m, () => m.box(-27.2, -4.4, z + 0.95, -25.6, -2.4, z + 3.4, A.sheet, { bevel: 0.16 }));
    jib(m);
    m.part('body');
}
// Three sections that slide into each other, a head with two sheaves, the rope along its back.
function jib(m) {
    m.part('jib', { parent: 'crane', pivot: FOOT });
    m.push().move(...FOOT).rotY(DROOP);
    const box = (k) => [[-1.6, 1.5], [1.6, 1.5], [1.6, -0.9], [0.9, -1.7], [-0.9, -1.7], [-1.6, -0.9]].map(([y, z]) => [y * k, z * k]);
    const section = (x0, x1, k, mat, sides) => { m.level(() => m.extrude('x', box(k), x0, x1, mat, { sides }), () => m.extrude('x', box(k), x0, x1, mat, { sides, bevel: 0.08 })); small(m, () => m.extrude('x', box(k * 1.1), x1 - 1.2, x1 - 0.2, A.armourDark)); };
    section(-1.4, 30, 1, YELLOW);
    section(29.9, 38.6, 0.84, WHITE);
    section(38.5, 45.4, 0.7, S.hazard);
    small(m, () => {
        m.both(() => m.extrude('y', [[45, -1], [47.6, -1.2], [49.4, 0], [48.8, 1.5], [46.4, 1.6], [45, 0.9]], 0.72, 1, YELLOW, { bevel: 0.06 }));
        for (const [x, z] of [[48, 0.2], [46.6, 1.2]]) { m.push().move(x, -0.5, z).rotX(-RIGHT); m.round(0.9, (n) => m.lathe(0, 0, [[0.95, 0], [0.72, 0.5], [0.95, 1]], S.bright, { n })); m.pop(); }
        m.rod([-2, 0, 2.2], [46.6, 0, 2.15], 0.12, S.cable, { n: 4, ...RING });
        for (const x of [10, 26]) m.box(x - 0.25, -0.6, 1.4, x + 0.25, 0.6, 2.4, S.fitting);
    });
    m.both(() => { sign(m, [21, 1.6, 0.3], [0, 1, 0], 1.7, { text: '20 T', color: 'ink:4' }); U.studs(m, [0.6, 1.6, 1.1], [18, 1.6, 1.1], 10, [0, 1, 0]); });
    m.pop();
    // The hook is made fast on the roof of the cab
    if (!isWreck(m)) { small(m, () => { for (const y of [-0.3, 0.3]) m.rod([26.3, y, 28.2], [26.3, y, 27.4], 0.11, S.cable, { n: 4, ...RING }); }); hookBlock(m, 26.3, 0, 26.9, { r: 0.85, mat: YELLOW }); }
}

export function homesteader(m) {
    m.part('body', { parent: null });
    frame(m);
    cab(m);
    generator(m);
    houseBody(m);
    stern(m);
    crane(m);
    for (const [name, x, y, high] of [['legR0', 1.6, 15, 5.2], ['legL0', 1.6, -15, 5.2], ['legR1', -32.8, 14.6, 8.4], ['legL1', -32.8, -14.6, 8.4]]) jack(m, name, x, y, { z: 5.4, high, r: 1.15, arm: 9, hold: 8.4, deck: DECK - 1, mat: YELLOW, cap: S.fitting });
    axles(m, AXLES, { ...TYRE, spring: { y: 6.6, l: 4 }, disc: RIM, hub: S.fitting, lugs: 0, sunk: isWreck(m) ? SUNK : 0, bare: (id) => isWreck(m) || (m.damaged && id === 'R3') });
    m.part('body');
    m.point('smoke', 15.5, 0, 25).point('fire', 15.5, -7, 25).point('fire', -8, 8, 26).point('fire', 26, 3, 20).point('wound', -22, 16, 18).point('wound', 24, -14, 17);
}
/** How the parts lie once it has burnt out: a wall has come down, the crane has turned over the side. */
export const HOMESTEADER_LIES = {
    body: { at: [0, 0, -SUNK], turn: [0.018, 0.006, 0] }, crane: { at: [0, 0, -0.1], turn: [0, 0, -0.3] }, jib: { turn: [0, 0.03, 0] }, wallR: { turn: [-2.62, 0, 0] },
};
