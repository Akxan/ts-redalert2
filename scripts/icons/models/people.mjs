// Infantry: a jointed figure posed for every frame of the sequences in art.ini.
//   figure(m, look, pose)      builds one person, facing +x, feet at the origin
import * as M from './materials.mjs';
import { ease } from './Model.mjs';

const TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos;
const cloth = (c) => M.paint(c, { grain: 0.28 });
const mats = {};
const C = (c, o) => (mats[c + (o?.gloss ?? '')] ??= M.paint(c, { grain: 0.24, ...o }));
const HOUSE = M.house({ shade: 214, px: 99, py: 99, gloss: 0.08 }), HOUSE_DARK = M.house({ shade: 150, px: 99, py: 99, gloss: 0 });
for (const q of [HOUSE, HOUSE_DARK]) q.clean = true;
const GUN = C('#2c3036', { gloss: 0.25 }), BOOT = C('#241f1b'), SKIN = C('#d0a07a'), METAL = C('#9aa4ac', { gloss: 0.4 }), WOOD = C('#6e4a2c');
const GLOW = { fire: M.light('#ffd860'), hot: M.light('#fff6cc'), blue: M.light('#8fd4ff'), green: M.light('#a4ff58'), violet: M.light('#d0a0ff') };
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// Two bone limb from a to b; `out` is the direction the joint points to.
function limb(m, a, b, l1, l2, out, r0, r1, r2, mat, mat2 = mat) {
    const d = Math.min(dist(a, b), l1 + l2 - 0.05), u = [0, 1, 2].map((i) => (b[i] - a[i]) / (dist(a, b) || 1));
    const k = (l1 * l1 - l2 * l2 + d * d) / (2 * d || 1), h = Math.sqrt(Math.max(0, l1 * l1 - k * k));
    const o = out.map((v, i) => v - u[i] * (out[0] * u[0] + out[1] * u[1] + out[2] * u[2])), ol = Math.hypot(...o) || 1;
    const j = [0, 1, 2].map((i) => a[i] + u[i] * k + (o[i] / ol) * h), e = [0, 1, 2].map((i) => a[i] + u[i] * d);
    m.rod(a, j, r0, mat, { r1, n: 8 });
    m.ball(j[0], j[1], j[2], r1 * 1.02, mat, { n: 8, rows: 5 });
    m.rod(j, e, r1, mat2, { r1: r2, n: 8 });
    return e;
}
// Everything a look can wear. x forward, y right hand side, z up; torso frame starts at the hips.
const HEADS = {
    helmet(m, L) { m.dome(0, 0, 0.5, 2.75, 2.5, L.hat, { n: 14, rows: 5 }); m.cyl(0.25, 0, 0.1, 0.8, 3.1, 2.8, L.hat, { n: 14 }); if (L.band) m.cyl(0.1, 0, 0.8, 1.5, 2.86, 2.76, L.band, { n: 14, open: true }); },
    ushanka(m, L) { m.lathe(0, 0, [[2.3, -0.6], [2.95, 0.2], [2.95, 1.5], [2.2, 2.6], [0.4, 2.9]], L.hat, { n: 12, smooth: true, open: true }); m.box(2.2, -0.8, 0.8, 3.1, 0.8, 2.2, L.band ?? HOUSE); m.box(-1, 2, -2, 1, 2.8, 0.6, L.hat); m.box(-1, -2.8, -2, 1, -2, 0.6, L.hat); },
    hard(m, L) { m.dome(0, 0, 0.6, 2.8, 2.6, L.hat, { n: 14, rows: 5 }); m.cyl(0.9, 0, 0.3, 0.8, 3.3, 3.1, L.hat, { n: 14 }); m.box(-2.4, -0.4, 2, 2.4, 0.4, 3.5, L.band ?? L.hat); },
    cap(m, L) { m.cyl(0, 0, 0.6, 2.3, 2.5, 2.7, L.hat, { n: 12 }); m.box(1.4, -1.7, 0.6, 3.8, 1.7, 1.1, L.band ?? BOOT); },
    fedora(m, L) { m.cyl(0, 0, 0.7, 1.1, 3.7, 3.7, L.hat, { n: 14 }); m.cyl(0, 0, 1.1, 2.9, 2.4, 2, L.hat, { n: 12 }); },
    full(m, L) { m.ball(0, 0, 0.2, 3, L.hat, { n: 14, rows: 9 }); m.box(1.7, -1.8, -0.6, 3, 1.8, 0.9, L.visor ?? C('#1a2630', { gloss: 0.8 })); },
    bald(m) { m.ball(0, 0, 0.5, 2.5, SKIN, { n: 12, rows: 8 }); },
    hair(m, L) { m.dome(-0.3, 0, 0.2, 2.65, 2.5, L.hat, { n: 12, rows: 5 }); if (L.tail) m.rod([-2, 0, 1], [-3.4, 0, -3.4], 1.3, L.hat, { r1: 0.5 }); },
};
const BACK = {
    pack(m, L) { m.box(-4.6, -2.3, 1.6, -1.8, 2.3, 7, L.pack ?? C('#5a5236'), { bevel: 0.6 }); m.rod([-3.4, -2.6, 7.4], [-3.4, 2.6, 7.4], 1.1, C('#6c6444')); },
    jet(m, L) { for (const s of [-1, 1]) { m.rod([-3.3, s * 1.7, 0.4], [-3.3, s * 1.7, 8.4], 1.7, METAL, { r1: 1.3, n: 10 }); m.ball(-3.3, s * 1.7, 8.4, 1.3, HOUSE, { n: 10, rows: 6 }); m.rod([-3.3, s * 1.7, 0.4], [-3.3, s * 1.7, -0.8], 1.1, GUN, { r1: 1.5 }); } },
    coil(m) { m.rod([-3.8, 0, 0], [-3.8, 0, 9], 2.4, C('#50585f', { gloss: 0.3 }), { n: 12 }); for (const z of [2, 4.4, 6.8]) m.rod([-3.8, 0, z], [-3.8, 0, z + 0.9], 3, C('#b8763a', { gloss: 0.4 }), { n: 12 }); m.ball(-3.8, 0, 10.6, 1.9, GLOW.blue, { n: 10, rows: 7 }); },
    tank(m, L) { m.rod([-3.8, -1.5, 0.6], [-3.8, -1.5, 8], 1.6, L.pack ?? C('#58803a', { gloss: 0.3 }), { n: 10 }); m.rod([-3.8, 1.5, 0.6], [-3.8, 1.5, 8], 1.6, L.pack ?? C('#58803a', { gloss: 0.3 }), { n: 10 }); m.box(-5.6, -1, 3, -5, 1, 5.4, GLOW.green); },
    chrono(m) { m.box(-5, -2.8, 1, -1.8, 2.8, 9, C('#aeb8c0', { gloss: 0.4 }), { bevel: 1 }); m.ball(-4.4, 0, 9.8, 1.6, GLOW.blue, { n: 10, rows: 7 }); for (const s of [-1, 1]) m.box(-5.3, s * 1.6 - 0.5, 2.4, -4.9, s * 1.6 + 0.5, 7, GLOW.blue); },
};
// Weapons in their own frame: x along the barrel, origin at the trigger hand. Return the muzzle position.
const ARMS = {
    rifle(m) { m.box(-4, -0.5, -0.4, 0.4, 0.5, 1, WOOD); m.box(-0.4, -0.55, -0.1, 5.4, 0.55, 1.2, GUN); m.rod([5, 0, 0.6], [10, 0, 0.6], 0.42, GUN, { n: 6 }); m.box(1.6, -0.4, -2.2, 2.7, 0.4, 0, GUN); return [10.4, 0, 0.6]; },
    ak(m) { m.box(-4, -0.5, -0.7, 0.2, 0.5, 0.7, WOOD); m.box(0, -0.55, -0.1, 4.6, 0.55, 1.1, GUN); m.box(4.2, -0.6, -0.1, 6.4, 0.6, 0.9, WOOD); m.rod([6, 0, 0.7], [9.6, 0, 0.7], 0.42, GUN, { n: 6 }); m.beam([2.2, 0, 0], [3.2, 0, -2.6], 0.9, 0.7, GUN); return [10, 0, 0.7]; },
    mg(m) { m.box(-4.4, -0.6, -0.5, 0, 0.6, 1.1, GUN); m.box(-0.4, -0.8, -0.4, 6, 0.8, 1.4, GUN); m.rod([6, 0, 0.7], [12, 0, 0.7], 0.6, GUN, { n: 7 }); m.box(1.4, 0.7, -1.6, 3.6, 2.2, 0.6, C('#5a5a34')); m.beam([9.4, 0, 0.6], [10, -1.3, -3.4], 0.4, 0.4, GUN); m.beam([9.4, 0, 0.6], [10, 1.3, -3.4], 0.4, 0.4, GUN); return [12.4, 0, 0.7]; },
    smg(m) { m.box(-2.6, -0.4, 0, 0, 0.4, 0.8, GUN); m.box(-0.4, -0.6, -0.1, 4, 0.6, 1.2, GUN); m.rod([4, 0, 0.6], [6.4, 0, 0.6], 0.5, GUN, { n: 6 }); m.box(1, -0.4, -2.8, 2, 0.4, 0, GUN); return [6.8, 0, 0.6]; },
    pistol(m) { m.box(-0.4, -0.45, -0.2, 3, 0.45, 0.9, GUN); m.box(-0.4, -0.4, -1.6, 0.6, 0.4, 0, GUN); return [3.4, 0, 0.5]; },
    sniper(m) { m.box(-4.4, -0.45, -0.7, 0, 0.45, 0.8, C('#4a5230')); m.box(-0.2, -0.5, 0, 5, 0.5, 1, GUN); m.rod([5, 0, 0.6], [13, 0, 0.6], 0.36, GUN, { n: 6 }); m.rod([0.6, 0, 1.9], [4.4, 0, 1.9], 0.6, GUN, { n: 7 }); return [13.4, 0, 0.6]; },
    launcher(m) { m.rod([-6, 0, 1.2], [8, 0, 1.2], 1.15, C('#5a6238', { gloss: 0.1 }), { n: 10 }); m.rod([7, 0, 1.2], [9, 0, 1.2], 1.6, HOUSE, { n: 10, r1: 1.4 }); m.box(-0.4, -0.4, -1.4, 0.6, 0.4, 0.4, GUN); return [9.4, 0, 1.2]; },
    tesla(m) { m.rod([-1, 0, 0], [6, 0, 0], 1.2, C('#6a7278', { gloss: 0.3 }), { n: 10 }); for (const x of [2, 3.8, 5.6]) m.rod([x, 0, 0], [x + 0.8, 0, 0], 1.8, C('#b8763a', { gloss: 0.4 }), { n: 10 }); m.ball(8, 0, 0, 1.3, GLOW.blue, { n: 9, rows: 6 }); return [9, 0, 0]; },
    rad(m) { m.rod([-3, 0, 0.4], [7, 0, 0.4], 1, C('#4e6a34', { gloss: 0.2 }), { n: 8 }); m.box(0, -0.9, -0.8, 4, 0.9, 1.6, GUN); m.ball(8, 0, 0.4, 1.4, GLOW.green, { n: 9, rows: 6 }); return [9.4, 0, 0.4]; },
    neutron(m) { m.box(-3, -0.9, -0.6, 5, 0.9, 1.6, C('#aeb8c0', { gloss: 0.4 })); m.rod([5, 0, 0.5], [9, 0, 0.5], 1.1, METAL, { n: 9, r1: 1.6 }); m.box(0, -1, 0, 3.4, -0.8, 1, GLOW.blue); return [9.6, 0, 0.5]; },
    tool(m) { m.box(-1.4, -1.2, -4.2, 3.4, 1.2, -1.2, C('#b03020'), { bevel: 0.3 }); m.box(-0.2, -0.3, -1.4, 2.2, 0.3, -0.2, METAL); return null; },
    bomb(m) { for (const y of [-0.7, 0.7]) m.rod([0, y, -1.6], [0, y, 1.6], 0.75, C('#b42c20'), { n: 7 }); m.box(-0.3, -0.4, 1.6, 0.4, 0.4, 2.4, GLOW.fire); return null; },
    none() { return null; },
};
// Looks by image name
const P = (o) => ({ coat: false, gun: 'rifle', head: 'helmet', shirt: C('#6a6a42'), arm: null, pants: C('#5c5a3a'), hat: C('#59603a'), vest: null, back: null, k: 1, ...o });
export const LOOKS = {
    GI: P({ gun: 'mg', vest: HOUSE, shirt: C('#7a7550'), pants: C('#77714c'), hat: C('#5e6438'), band: HOUSE, back: 'pack' }),
    CONS: P({ gun: 'ak', coat: true, shirt: C('#6e5a3c'), pants: C('#4c4030'), hat: C('#5a4630'), head: 'ushanka', vest: HOUSE, band: C('#b42c20') }),
};

// pose: z hip height, lean forward (rad), roll; L, R = foot positions; hl, hr = hand positions in the torso frame;
// gun = { at, dir, up }; head = { yaw, pitch }; flash = muzzle flash strength; lying = body axis angle (0 upright, 1 flat)
export function figure(m, L, p) {
    const b = L.bulk ?? 1, k = L.k;
    m.push().scale(k, k, k).move(p.x ?? 0, p.y ?? 0, 0);
    if (p.turn) m.rotZ(p.turn);
    const hip = p.z ?? 11, pants = L.pants;
    // legs in the figure frame
    const pitch = p.lean ?? 0, roll = p.roll ?? 0;
    const T = (v) => { // torso frame -> figure frame
        const y1 = v[1] * cos(roll) - v[2] * sin(roll), z1 = v[1] * sin(roll) + v[2] * cos(roll);
        return [v[0] * cos(pitch) + z1 * sin(pitch) + (p.hx ?? 0), y1 + (p.hy ?? 0), -v[0] * sin(pitch) + z1 * cos(pitch) + hip];
    };
    for (const [s, f] of [[-1, p.L], [1, p.R]]) {
        const a = T([0, s * 1.75 * b, 0.2]);
        const knee = p.knee ?? [1, 0, 0.1];
        const e = limb(m, a, [f[0], f[1] ?? s * 2, f[2] ?? 0.9], 5.9, 5.9, knee, 1.95 * b, 1.6 * b, 1.25 * b, pants, L.shin ?? pants);
        m.push().move(e[0], e[1], e[2]).rotZ(p.toe ?? 0).rotY(p.foot?.[s < 0 ? 0 : 1] ?? 0);
        m.box(-1.4, -1.15 * b, -1, 2.5, 1.15 * b, 0.9, BOOT, { bevel: 0.4 });
        m.rod([0, 0, 0.4], [0, 0, 2.4], 1.5 * b, BOOT, { n: 8 });
        m.pop();
    }
    // torso
    m.push().move(p.hx ?? 0, p.hy ?? 0, hip).rotY(pitch).rotX(roll);
    const W = 3.3 * b, D = 2.05 * b;
    const body = (z0, z1, w0, d0, w1, d1, mat) => {
        const q = (w, d, z) => Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU + TAU / 20; return [Math.sign(cos(a)) * Math.abs(cos(a)) ** 0.7 * d, Math.sign(sin(a)) * Math.abs(sin(a)) ** 0.7 * w, z]; });
        const A0 = q(w0, d0, z0), A1 = q(w1, d1, z1);
        for (let i = 0; i < 10; i++) { const j = (i + 1) % 10, n = [(A0[i][0] + A0[j][0]) * w0, (A0[i][1] + A0[j][1]) * d0, 0.2]; const l = Math.hypot(...n); m.poly([A0[i], A0[j], A1[j], A1[i]], n.map((v) => v / l), mat); }
        m.poly(A1, [0, 0, 1], mat);
    };
    body(-0.8, 1, W * 0.86, D, W * 0.84, D, pants);
    body(1, 3.6, W * 0.82, D * 0.96, W * 0.96, D * 1.02, L.shirt);
    body(3.6, 8, W * 0.98, D * 1.06, W * 1.02, D * 0.92, L.vest ?? L.shirt);
    if (L.coat) { m.lathe(0, 0, [[W * 1.16, -5], [W * 0.92, 1.4]], L.shirt, { n: 10, open: true }); }
    m.box(-D * 1.04, -W * 0.9, 0.7, D * 1.06, W * 0.9, 1.5, BOOT);
    if (L.back) BACK[L.back](m, L);
    if (L.back === 'jet' && p.jet) for (const s of [-1, 1]) { m.rod([-3.3, s * 1.7, -0.6], [-3.5, s * 1.7, -2.4 - p.jet * 2.6], 1.2, GLOW.hot, { r1: 0.5 }); m.rod([-3.4, s * 1.7, -2 - p.jet * 2], [-3.7, s * 1.7, -5 - p.jet * 4.6], 1, GLOW.fire, { r1: 0.2 }); }
    // arms
    const arm = L.arm ?? L.shirt;
    const shL = [0, -W * 1.1, 7.1], shR = [0, W * 1.1, 7.1];
    m.ball(...shL, 1.75 * b, arm, { n: 9, rows: 6 }); m.ball(...shR, 1.75 * b, arm, { n: 9, rows: 6 });
    let hl = p.hl ?? [1.5, -W * 1.5, 0.4], hr = p.hr ?? [1.5, W * 1.5, 0.4];
    const gun = p.gun === undefined ? null : p.gun;
    if (gun && !gun.one) hl = add(gun.at, [gun.dir[0] * (gun.hold ?? 4.6), gun.dir[1] * (gun.hold ?? 4.6), gun.dir[2] * (gun.hold ?? 4.6) - 0.3]);
    if (gun) hr = gun.at;
    const el = limb(m, shL, hl, 4.4, 4.5, p.el ?? [-0.3, -1, -0.7], 1.45 * b, 1.2 * b, 1.05 * b, arm), er = limb(m, shR, hr, 4.4, 4.5, p.er ?? [-0.4, 1, -0.7], 1.45 * b, 1.2 * b, 1.05 * b, arm);
    m.ball(...el, 1.2, L.glove ?? SKIN, { n: 8, rows: 5 }); m.ball(...er, 1.2, L.glove ?? SKIN, { n: 8, rows: 5 });
    // weapon
    const hold = (at, dir, fl) => {
        const l = Math.hypot(...dir), z = dir.map((v) => v / l), yaw = Math.atan2(z[1], z[0]), pt = -Math.asin(z[2]);
        m.push().move(...at).rotZ(yaw).rotY(pt);
        const tip = ARMS[L.gun](m);
        if (fl && tip) muzzle(m, tip, fl, L.gun);
        m.pop();
    };
    if (gun && L.gun !== 'none') { hold(gun.at, gun.dir, p.flash); if (L.twin && !gun.one) hold(hl, gun.dir, p.flash2); }
    if (L.psi && p.psi) { for (let i = 0; i < 9; i++) { const a = i * 0.7 + p.psi * 5, r = 3.4 + p.psi * 4; m.ball(cos(a) * r, sin(a) * r, 11 + sin(a * 3) * 1.6, 0.6, GLOW.violet, { n: 5, rows: 4 }); } }
    // head
    m.rod([0.1, 0, 7.6], [0.2, 0, 9.4], 1.15, SKIN);
    m.push().move(0.3, 0, 10.6).rotZ(p.head?.yaw ?? 0).rotY((p.head?.pitch ?? 0) - pitch * (p.level ?? 0.75));
    m.ball(0, 0, 0, 2.2, L.face ?? SKIN, { n: 12, rows: 8, flat: 1.12 });
    HEADS[L.head](m, L);
    m.pop();
    m.pop();
    m.pop();
}
function muzzle(m, t, s, kind) {
    if (kind === 'tesla' || kind === 'neutron') { for (let i = 0; i < 5; i++) m.ball(t[0] + i * 1.1, sin(i * 2.3 + s * 9) * 1.4, t[2] + cos(i * 1.9 + s * 5) * 1.4, 0.9, GLOW.blue, { n: 6, rows: 4 }); return; }
    if (kind === 'rad') { m.rod([t[0], 0, t[2]], [t[0] + 7 * s, 0, t[2]], 1.4, GLOW.green, { r1: 0.6 }); return; }
    m.ball(t[0] + 0.6, 0, t[2], 1.3 + s * 0.5, GLOW.hot, { n: 8, rows: 6 });
    m.rod([t[0], 0, t[2]], [t[0] + 3 + s * 3, 0, t[2]], 1.3, GLOW.fire, { r1: 0.15, n: 7 });
    for (const [y, z] of [[1, 0.4], [-1, 0.4], [0, 1]]) m.rod([t[0], 0, t[2]], [t[0] + 1.5, y * 2.4, t[2] + z * 2.2], 0.6, GLOW.fire, { r1: 0.1, n: 5 });
}

// ---- poses. All take a phase t in 0..1 (k / n) and return a pose for figure()
const AIM = { at: [2.6, 2.1, 6.1], dir: [1, -0.1, 0.02] }, CARRY = { at: [2.4, 2.6, 3.4], dir: [0.86, -0.5, 0.34] };
const oneHand = (L) => ['pistol', 'tool', 'bomb'].includes(L.gun) && !L.twin;
const grip = (L, aim, k = 0) => {
    if (L.gun === 'none') return undefined;
    if (L.gun === 'tool') return { at: aim ? [6.6, 1.2, 4.6] : [1.2, 4.6, -0.6], dir: [1, 0, 0], one: true };
    if (L.gun === 'bomb') return { at: aim ? [6 * cos(k), 3, 6 + 5 * sin(k)] : [2.2, 4.2, 1.4], dir: [1, 0, 0], one: true };
    if (L.gun === 'pistol' && !L.twin) return aim ? { at: [7.4, 1.4, 6.6], dir: [1, 0, 0], one: true } : { at: [1.4, 4.4, 0.4], dir: [0.5, 0, -0.85], one: true };
    if (L.gun === 'launcher') return aim ? { at: [2.6, 2.8, 7.4], dir: [1, -0.05, 0.12] } : { at: [2.6, 2.6, 4], dir: [0.8, -0.4, 0.5] };
    const g = aim ? AIM : CARRY;
    return { at: [g.at[0] - k, g.at[1], g.at[2]], dir: g.dir };
};
const stand = (L) => ({ z: 11.2, L: [0.8, -2.5], R: [-1, 2.5], toe: 0, gun: grip(L, false) });
const POSE = {
    ready: (L) => stand(L),
    fire: (L, t, k) => {
        if (L.psi) return { ...stand(L), lean: 0.05, hl: [2.5 + t, -2.4, 10.4], hr: [3.5 + t * 2, 2.4, 10.2], psi: t + 0.15 };
        const kick = k === 1 || k === 3 ? 0.9 : k === 2 || k === 4 ? 0.45 : 0;
        return { ...stand(L), z: 10.6, lean: 0.1 - kick * 0.05, L: [3.2, -2.2], R: [-3, 2.8], gun: grip(L, true, L.gun === 'bomb' ? t * 1.6 : kick), flash: k === 1 || k === 3 ? 1 : k === 2 || k === 4 ? 0.4 : 0, flash2: k === 2 || k === 4 ? 1 : 0 };
    },
    prone: (L, t = 0) => ({ z: 2.6, lean: 1.4, level: 0.95, knee: [0, 1, 0], hx: -4, L: [-14 + sin(t * TAU) * 2.4, -2.6, 1.3], R: [-14 - sin(t * TAU) * 2.4, 2.8, 1.3], foot: [1.4, 1.4], gun: L.gun === 'none' ? undefined : { at: [-2.4, 2.4, 9.6], dir: [-0.16, -0.04, 1], hold: oneHand(L) ? 0 : 4, one: oneHand(L) }, hl: [-1.6, -4.4, 10 + sin(t * TAU) * 1.4], hr: L.gun === 'none' ? [-1.6, 4.4, 10 - sin(t * TAU) * 1.4] : undefined, el: [0.4, -1, 0], er: [0.4, 1, 0] }),
    paradrop: (L) => ({ z: 13, lean: 0.05, L: [1, -2.4, 2.4], R: [-1.4, 2.4, 2], foot: [0.6, 0.6], hl: [0.6, -3.6, 13], hr: [0.6, 3.6, 13], gun: undefined }),
    // weapon on the ground behind sandbags
    deploy: (L, t) => { const q = ease(t); return { ...stand(L), z: 11.2 - q * 4.6, lean: q * 0.35, L: [q * 4, -2.6], R: [-1 - q * 5, 3, 0.9 + q * 0.3], foot: [0, q * 1.1], gun: L.gun === 'none' ? undefined : { at: [2.4 + q * 1.6, 2, 3.4 + q * 2.6], dir: [0.86 + q * 0.12, -0.5 + q * 0.46, 0.34 - q * 0.4] }, bags: q }; },
    psi: (L, t) => ({ ...stand(L), z: 11.4 + t, hl: [1, -4 - t * 3, 8 + t * 3], hr: [1, 4 + t * 3, 8 + t * 3], head: { yaw: 0, pitch: -0.2 }, psi: 0.2 + t }),
    fly: (L, t) => ({ z: 13 + sin(t * TAU) * 0.7, lean: 0.42, L: [-3.4, -2.2, 3.6], R: [-4.6, 2.2, 4.4], foot: [0.9, 0.9], gun: grip(L, true), jet: 0.6 + 0.4 * sin(t * TAU * 2) }),
};
POSE.flyfire = (L, t, k) => ({ ...POSE.fly(L, t), lean: 0.25, flash: k % 2 ? 1 : 0.3 });

export { POSE, HOUSE, cloth };
