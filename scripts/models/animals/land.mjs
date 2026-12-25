// Animals on four legs: dogs of both sides, cow, camel, alligator, polar bear, monkey. Everything in units, 1.6 times life size like the people.
import { M, S } from '../lib/kit.mjs';
import { TAU } from '../lib/math.mjs';
import { noise3 } from '../lib/noise.mjs';
import { deadDog } from './deaddog.mjs';
import { beast, blown, calling, falling, gait, grazing, keyed, leaping, sitting, standing } from './beast.mjs';
import { once } from '../lib/keys.mjs';

const { sin, cos } = Math;
// Coat of an animal: paint(x, y, z) → colour of the place on the animal at rest; strands = how much the hair shows, size = as in beast().
export const coat = (paint, { strands = 0.8, fine = 1.7, size = 1, ...props } = {}) => M.make((o, s, t, w, h, X, Y, Z) => { M.set(o, paint(o.x / size, o.y / size, o.z / size)); const n = noise3(X * fine, Y * fine, Z * fine * 0.6); o.tone += n > 0.6 ? strands : n < 0.4 ? -strands : 0; }, { kind: 'none', edge: 0.3, ...props });
const hide = (c) => M.paint(c, { kind: 'none', edge: 0.35 });
const team = M.paint('team:4.4', { kind: 'none', edge: 0.6 }), black = hide('ink:2.4'), eye = hide('ink:1');
// Body along x through rings [x, half width, half height, z].
export const trunk = (q, rings, mat, opt = {}) => q.oneSided(() => q.loft(rings.map(([x, w, h, z, y = 0]) => Array.from({ length: 8 }, (_, i) => { const a = ((i + 0.5) / 8) * TAU; return [x, y + cos(a) * w, z + sin(a) * h]; })), mat, { smooth: true, ...opt }));
const cone = (q, a, b, r, mat, r1 = 0.12, n = 5) => q.oneSided(() => q.rod(a, b, r, mat, { n, r1, open: true, bottom: null }));
const limb = (q, profile, mat) => q.oneSided(() => q.lathe(0, 0, profile, mat, { n: 6, smooth: true, open: true, bottom: null }));
// Legs of an animal: r = [thigh at the top, joint, ankle] for the hind and the front ones.
function legs({ legs: [rear, fore] }, [hind, front], mat, foot) {
    const out = {};
    for (const [ids, [upper, lower], [r0, r1, r2]] of [['RL RR', rear, hind], ['FL FR', fore, front]]) for (const id of ids.split(' ')) {
        out[`thigh${id}`] = (q) => limb(q, [[r1, -upper - 0.2], [r0, -upper * 0.25], [r0 * 0.9, upper * 0.25], [0, upper * 0.5]], mat);
        out[`shin${id}`] = (q) => { limb(q, [[r2, -lower], [r1 * 0.95, 0], [0, r1]], mat); q.push().move(0, 0, -lower); foot(q, id[0] === 'F'); q.pop(); };
    }
    return out;
}
const paw = (r, h, mat) => (q) => q.chamfer(-r * 0.9, -r * 0.8, -h, r * 1.5, r * 0.8, r * 0.5, r * 0.35, mat);
const eyes = (q, x, y, z, s = 0.45) => q.detail(() => q.both(() => q.box(x - s, y - 0.3, z - s, x + s, y + 0.25, z + s, eye)));

// ---- dogs
const DOG_RIG = { hip: [-4.6, 6.7], shoulder: [4, 6.9], wide: [1.35, 1.45], legs: [[3.1, 3], [3.1, 3.2]], spine: [0, 7.8], neck: [4.8, 8.2], head: [7.6, 10.8], jaw: [8.4, 10], tail: [[-6.3, 8.2], [-8.8, 7.8], [-11, 8.2]], size: 0.8 };
const dogRig = beast(DOG_RIG);
const dog = ({ back, side, leg, face, muzzle }) => (m) => {
    const { size } = DOG_RIG, fur = coat((x, y, z) => (z > 8.2 - Math.abs(y) * 0.2 ? back : z < 5.6 ? leg : side), { size }), low = coat(() => leg), mask = coat((x, y, z) => (z > 11.6 ? back : x > 8.8 ? muzzle : face), { size }), snout = coat(() => muzzle);
    dogRig.dress(m, {
        rear(q) { trunk(q, [[-6.7, 0.8, 1, 7.6], [-5.6, 1.85, 2, 7.1], [-3, 1.85, 1.9, 7], [0.8, 1.9, 2, 7.1]], fur); },
        front(q) {
            q.point('wound', 2, 0, 7);
            trunk(q, [[-0.8, 1.95, 2.1, 7.1], [2, 2.2, 2.6, 6.9], [4.4, 2.2, 2.7, 7.2], [6.2, 1.2, 1.7, 7.9]], fur);
            // Harness in the colour of the player with a handle
            trunk(q, [[-0.6, 2.25, 2.5, 7.05], [2.9, 2.55, 2.95, 7]], team, { smooth: false });
            q.box(-0.2, -0.9, 9.3, 2.6, 0.9, 10.3, team, { bevel: 0.3 });
            q.detail(() => { q.both(() => q.box(0.4, 2.2, 6.4, 2, 2.75, 7.8, M.paint('white:5.4', { kind: 'none' }))); });
        },
        neck(q) { q.oneSided(() => q.rod([4.2, 0, 7.4], [7.8, 0, 10.9], 2.15, fur, { n: 7, r1: 1.55, open: true, bottom: null, smooth: true })); q.oneSided(() => q.rod([5.7, 0, 8.9], [6.5, 0, 9.7], 2.1, team, { n: 7, open: true, bottom: null })); q.detail(() => q.box(7, -0.45, 7.7, 7.6, 0.45, 8.6, S.yellow)); },
        head(q) {
            trunk(q, [[6, 1, 1.1, 11], [6.8, 1.75, 1.7, 11.1], [8.6, 1.65, 1.6, 11], [9.4, 1, 1, 10.7], [12, 0.75, 0.65, 10.4]], mask);
            q.box(11.7, -0.5, 10.4, 12.5, 0.5, 11.1, black);
            q.both(() => cone(q, [7, 1.05, 12.2], [6.7, 1.5, 14.8], 0.95, coat(() => back)));
            eyes(q, 9, 1.15, 11.6);
            q.point('head', 7.5, 0, 13).point('muzzle', 12.6, 0, 10);
        },
        jaw(q) { q.box(8.2, -0.7, 9.1, 11.6, 0.7, 9.75, snout, { top: hide('red:3') }); q.detail(() => q.both(() => q.box(11, 0.3, 9.7, 11.4, 0.6, 10.3, hide('white:6')))); },
        tail0(q) { q.oneSided(() => q.rod([-6, 0, 8.2], [-8.9, 0, 7.8], 0.75, fur, { n: 5, r1: 1.05, open: true, bottom: null })); },
        tail1(q) { q.oneSided(() => q.rod([-8.6, 0, 7.8], [-11.1, 0, 8.2], 1.05, fur, { n: 5, r1: 1.1, open: true, bottom: null })); },
        tail2(q) { q.oneSided(() => q.rod([-10.8, 0, 8.2], [-13.4, 0, 8.9], 1.1, coat(() => face), { n: 5, r1: 0.2, open: true, bottom: null })); },
        ...legs(DOG_RIG, [[1.5, 0.85, 0.62], [1.35, 0.85, 0.65]], low, paw(0.85, 0.7, low)),
    });
};
const trot = gait({ kind: 'gallop', seconds: 0.5, A: 4.8, lift: 2, duty: 0.36, bounce: 1, pitch: 0.14, arch: 0.24, neck: -0.1, nod: 0.12, wag: 0.1, tail: 0.15 });
const dogClips = {
    Ready: standing({ wag: 0.5, wags: 6, look: 0.5, tail: 0.2 }), Guard: standing({ seconds: 2, wag: 0.1, look: 0.7, tail: 0.45 }), Walk: trot, Panic: trot,
    FireUp: leaping({ up: 4.4, far: 6 }), Idle1: sitting({ low: 5, pitch: -0.52 }), Idle2: grazing(1.05, { seconds: 2.4, jaw: 0, kneel: 1 }), Cheer: calling(0.9, { rear: 0.5, jaw: 0.55 }),
    Die1: falling(4.6), Die2: blown(4.6), Paradrop: standing({ seconds: 1.6, wag: 0.5 }),
};

// The dead one never tires: low, the head far ahead, one hind leg lame. It digs itself out with its fore paws.
const hunted = { neck: [0.34, 0], head: [-0.3, 0, 0.16], jaw: 0.45 };
const buried = (z, p) => ({ z, air: 1, ...hunted, ...p });
const digging = once(2, 20, keyed([
    [0, buried(-22, { pitch: -1.2, FL: [3, 0, 5], FR: [2, 0, 2] })], [0.16, buried(-18, { pitch: -1.2, FL: [4.4, 0, 6.4], FR: [2, 0, 4] }), 'out'], [0.3, buried(-14.5, { pitch: -1.05, FL: [4.6, -0.6, 4.4], FR: [4.4, 0, 6.2], neck: [-0.2, 0.2], jaw: 0.7 })],
    [0.5, buried(-8, { pitch: -0.7, FL: [4.4, -0.8, 3], FR: [4.8, 0.8, 3.4], neck: [-0.3, -0.3], jaw: 0.6 }), 'out'], [0.7, buried(-2.4, { pitch: -0.36, air: 0.4, FL: [1.6, -0.6, 0], FR: [2.4, 0.6, 0], RL: [1.4, 0, 0], RR: [0.6, 0, 0], neck: [0.1, 0.2] })],
    [0.8, { ...hunted, z: -0.6, roll: 0.24, neck: [0.2, 0.5], head: [0, 0, 0.6] }], [0.86, { ...hunted, z: -0.4, roll: -0.24, neck: [0.2, -0.5], head: [0, 0, -0.6] }], [0.92, { ...hunted, roll: 0.14, neck: [0.2, 0.3] }], [1, hunted],
]));
const waking = once(1.6, 16, keyed([[0, { roll: 1.5, z: -4.6, air: 1, FL: [1.4, 0, 0.6], FR: [2.6, 0, 0.4], neck: [0.15, 0] }], [0.16, { roll: 1.4, z: -4.5, air: 1, FL: [2.4, 0, 1.2], FR: [1.2, 0, 1.2], neck: [-0.4, 0.4], jaw: 0.6 }, 'in'], [0.3, { roll: 1.5, z: -4.6, air: 1, FL: [1.4, 0, 0.6], FR: [2.6, 0, 0.4], neck: [0.2, 0] }, 'in'], [0.6, { ...hunted, roll: 0.5, z: -3, air: 0.5, neck: [-0.2, 0.2] }, 'out'], [0.8, { ...hunted, roll: -0.12, z: -0.9 }], [1, hunted]]));
const deadDogClips = {
    ...dogClips, Ready: standing({ seconds: 2.2, wag: 0, look: 0.9, tail: -0.5 }), Guard: standing({ seconds: 1.6, wag: 0, look: 1.2, tail: -0.5 }), FireUp: leaping({ up: 3.4, far: 7, seconds: 0.7 }), Idle1: calling(0.9, { rear: 0.2, jaw: 0.75, seconds: 2.4 }), Rise: digging, Wake: waking,
    Walk: gait({ kind: 'gallop', seconds: 0.46, A: 5, lift: 2.2, duty: 0.36, bounce: 1.2, pitch: 0.18, arch: 0.3, neck: 0.28, nod: 0.16, wag: 0.05, tail: -0.3, roll: 0.1 }),
};
deadDogClips.Panic = deadDogClips.Walk;

// ---- cow
const COW_RIG = { hip: [-6, 9.2], shoulder: [5.8, 9.2], wide: [2, 1.9], legs: [[4.4, 4], [4.2, 4.2]], spine: [0, 11.4], neck: [8, 12.2], head: [11.2, 13.4], jaw: [12, 12.6], tail: [[-9.2, 13], [-10, 9.8], [-10.2, 6.8]] };
const cowRig = beast(COW_RIG);
const cow = (m) => {
    const patch = (x, y, z) => (noise3(x * 0.27 + 5, y * 0.2 + 8, z * 0.24) > 0.5 ? 'ink:4' : 'white:5.2'), fur = coat(patch, { strands: 0.4 }), white = coat(() => 'white:5', { strands: 0.4 }), dark = coat(() => 'ink:4', { strands: 0.5 }), pink = hide('blossom:4.4'), hoof = hide('ink:3');
    cowRig.dress(m, {
        rear(q) { trunk(q, [[-9.6, 1.6, 1.8, 11.4], [-8.6, 2.8, 3, 11], [-4, 3, 3.3, 10.6], [0.8, 3.2, 3.5, 10.4]], fur); q.ball(-3.8, 0, 7.3, 1.7, pink, { n: 7, rows: 4 }); q.detail(() => q.both(() => q.rod([-3.8, 0.8, 6.2], [-3.8, 0.9, 5.2], 0.35, pink, { n: 4 }))); },
        front(q) { q.point('wound', 2, 0, 10.6); trunk(q, [[-0.8, 3.15, 3.45, 10.4], [4, 2.9, 3.4, 10.4], [7.4, 2.3, 2.7, 11], [9, 1.4, 1.8, 11.8]], fur); },
        neck(q) { trunk(q, [[6.6, 1.8, 2.4, 11.4], [9.4, 1.5, 2, 12.4], [11.6, 1.3, 1.5, 13.2]], dark); q.oneSided(() => q.rod([8.6, 0, 11.9], [9.4, 0, 12.3], 2.35, hide('red:4'), { n: 7, open: true, bottom: null })); q.box(9, -0.8, 8.2, 10.4, 0.8, 9.9, M.paint('gold:5', { edge: 0.9 }), { bevel: 0.3 }); },
        head(q) {
            trunk(q, [[10.2, 1.4, 1.4, 13.6], [11.6, 1.6, 1.6, 13.6], [14, 1.1, 1.2, 12.9], [15.2, 1.2, 1.05, 12.6]], coat((x, y) => (Math.abs(y) < 0.6 || x > 14.4 ? 'white:5.4' : 'ink:4'), { strands: 0.3 }));
            trunk(q, [[14.8, 1.3, 1.1, 12.6], [16.2, 1, 0.85, 12.5]], pink);
            q.both(() => { cone(q, [11, 1.1, 14.8], [11.4, 2.3, 16.4], 0.55, hide('cream:5')); q.push().move(10.8, 1.4, 14).rotX(-0.2).box(-0.5, 0, -0.6, 0.5, 2.1, 0.5, dark, { bevel: 0.2 }).pop(); });
            eyes(q, 12.6, 1.35, 14.1);
            q.point('head', 11.4, 0, 15.4).point('muzzle', 16.4, 0, 12.6);
        },
        jaw(q) { q.box(11.8, -0.8, 11.2, 15.4, 0.8, 11.8, white); },
        tail0(q) { q.oneSided(() => q.rod([-9.2, 0, 13], [-10, 0, 9.6], 0.6, white, { n: 5, open: true, bottom: null })); }, tail1(q) { q.oneSided(() => q.rod([-10, 0, 9.9], [-10.2, 0, 6.6], 0.55, white, { n: 5, open: true, bottom: null })); }, tail2(q) { q.oneSided(() => q.rod([-10.2, 0, 7], [-10.3, 0, 4.2], 0.6, dark, { n: 5, r1: 1, open: true, bottom: null })); },
        ...legs(COW_RIG, [[2, 1.1, 0.85], [1.7, 1.05, 0.85]], fur, (q) => q.lathe(0, 0, [[1.15, -0.8], [0.9, 0.5]], hoof, { n: 6 })),
    });
};
const herd = ({ low, walk = {}, run = {}, graze = 1 }) => ({
    Ready: standing({ seconds: 3.6, wag: 0.35, wags: 3 }), Guard: standing({ seconds: 2.6, wag: 0.2 }), Walk: gait({ seconds: 1.05, A: 4, lift: 1.6, bounce: 0.25, ...walk }), Panic: gait({ kind: 'gallop', seconds: 0.56, A: 5, lift: 2.6, duty: 0.4, bounce: 1.1, pitch: 0.13, arch: 0.14, wag: 0.2, tail: 0.5, ...run }),
    Idle1: grazing(graze, { kneel: 0.8 }), Idle2: calling(0.55, { jaw: 0.4 }), FireUp: grazing(graze, { seconds: 1 }), Cheer: calling(0.7, { jaw: 0.5 }), Die1: falling(low, { seconds: 1.4 }), Die2: blown(low, { up: 6 }),
});

// ---- camel, saddled
const CAMEL_RIG = { hip: [-5.4, 12.4], shoulder: [5, 12.4], wide: [1.6, 1.6], legs: [[6.2, 5.4], [6, 5.6]], spine: [0, 14.4], neck: [7, 14], head: [14.2, 20.6], jaw: [15, 19.8], tail: [[-8.4, 15.2], [-9.2, 12.4]] };
const camelRig = beast(CAMEL_RIG);
const camel = (m) => {
    const fur = coat((x, y, z) => (z > 17.6 ? 'sand:3' : z < 6 ? 'sand:3.8' : 'sand:4.6'), { strands: 0.6 }), shag = coat(() => 'wood:3.4'), pad = hide('sand:3'), cloth = M.make((o) => { M.set(o, Math.abs(((o.x + 20) % 2.4) - 1.2) < 0.5 ? 'gold:4.6' : 'red:3.8'); if (o.z < 11.8) M.set(o, 'teal:3.6'); }, { kind: 'none', edge: 0.6 });
    camelRig.dress(m, {
        rear(q) { trunk(q, [[-8.6, 1.2, 1.5, 14.4], [-7.4, 2.2, 2.6, 14], [-3.6, 2.6, 3, 13.8], [0.8, 2.8, 3.1, 13.6]], fur); trunk(q, [[-4.6, 0.9, 1, 16.4], [-2.6, 1.7, 2.6, 16.8], [0, 1.9, 3.2, 17.2], [2.2, 0.8, 1, 16.4]], fur); },
        front(q) {
            q.point('wound', 2, 0, 14);
            trunk(q, [[-0.8, 2.75, 3.05, 13.6], [3.4, 2.6, 3.1, 13.6], [6.4, 1.8, 2.4, 14], [7.8, 1.1, 1.5, 14.2]], fur);
            // Blanket with bags on both sides, hangs on the front half
            q.oneSided(() => q.loft([-1.6, 3.6].map((x) => [[x, -3.4, 11], [x, -3.1, 14.6], [x, -1.9, 17.4], [x, 1.9, 17.4], [x, 3.1, 14.6], [x, 3.4, 11]]), cloth, { closed: false, caps: false })); q.both(() => q.box(-1, 3, 10.8, 2.8, 4.7, 14.2, hide('wood:3'), { bevel: 0.6 }));
        },
        neck(q) { q.pipe([[6, 0, 13.8], [10.6, 0, 13.4], [13, 0, 16], [14.4, 0, 20.4]], 1.45, fur, { n: 6 }); q.detail(() => q.oneSided(() => q.rod([12.6, 0, 15.8], [13, 0, 16.8], 1.85, hide('red:4'), { n: 6, open: true, bottom: null }))); },
        head(q) { trunk(q, [[12.8, 1, 1, 21], [14.2, 1.4, 1.45, 21.2], [16.4, 1.1, 1.05, 20.8], [18.8, 0.95, 0.8, 20.3]], fur); q.ball(13.6, 0, 22.4, 1, shag, { n: 6, rows: 3 }); q.both(() => cone(q, [13.6, 0.9, 22], [13.2, 1.7, 23.2], 0.5, fur)); eyes(q, 15.6, 1.15, 21.6); q.detail(() => q.box(18.3, -0.6, 20.3, 19, 0.6, 20.9, hide('wood:1.6'))); q.point('head', 14, 0, 23).point('muzzle', 19, 0, 20.2); },
        jaw(q) { q.box(15, -0.7, 18.8, 18.4, 0.7, 19.6, fur); },
        tail0(q) { q.oneSided(() => q.rod([-8.4, 0, 15.2], [-9.2, 0, 12.2], 0.55, fur, { n: 5, open: true, bottom: null })); }, tail1(q) { q.oneSided(() => q.rod([-9.2, 0, 12.6], [-9.4, 0, 9.8], 0.55, shag, { n: 5, r1: 0.8, open: true, bottom: null })); },
        ...legs(CAMEL_RIG, [[1.8, 1.05, 0.75], [1.45, 1.05, 0.75]], fur, (q) => q.lathe(0.2, 0, [[1.35, -0.8], [0.9, 0.5]], pad, { n: 6 })),
    });
};

// ---- alligator
const GATOR_RIG = { hip: [-5.4, 3], shoulder: [4.8, 3], wide: [2.9, 2.7], legs: [[1.5, 1.2], [1.4, 1.3]], spine: [0, 3.2], neck: [6.8, 3.2], head: [8.6, 3.2], jaw: [9, 2.7], tail: [[-7.4, 3], [-11.4, 2.7], [-15.2, 2.4]] };
const gatorRig = beast(GATOR_RIG);
const gator = (m) => {
    const scales = M.make((o) => { const row = Math.floor((o.x + 40) / 1.5), belly = o.z < 2; M.set(o, belly ? 'sand:4.4' : 'conifer:4.4'); if (!belly) o.tone += ((row + Math.floor((o.y + 40) / 1.3)) & 1 ? 0.8 : -0.7) + (Math.abs(o.y) > 2.4 ? 0.6 : 0); }, { kind: 'none', edge: 0.5 }), dark = hide('conifer:2.8'), tooth = hide('white:6');
    const comb = (q, x0, x1, z, n, h = 0.9) => { for (let i = 0; i < n; i++) { const x = x0 + ((x1 - x0) * (i + 0.5)) / n; q.both(() => q.oneSided(() => q.extrude('y', [[x - 0.8, z - 0.3], [x + 0.8, z - 0.3], [x - 0.4, z + h]], 0.5, 1.1, dark))); } };
    gatorRig.dress(m, {
        rear(q) { trunk(q, [[-8.4, 1.6, 1.3, 3], [-5.6, 2.7, 1.8, 2.9], [-2, 3.1, 2, 2.9], [0.8, 3.1, 2, 2.9]], scales); comb(q, -7.6, 0, 4.7, 4); },
        front(q) { q.point('wound', 1, 0, 3.6); trunk(q, [[-0.8, 3.05, 1.95, 2.9], [3, 2.9, 1.9, 2.9], [6, 2.2, 1.6, 3], [7.6, 1.8, 1.4, 3.1]], scales); comb(q, 0.4, 6, 4.6, 3); },
        neck(q) { trunk(q, [[6, 2, 1.5, 3], [9.4, 1.9, 1.4, 3.3]], scales); },
        head(q) {
            trunk(q, [[7.8, 1.5, 1, 3.6], [9.2, 2, 1.2, 3.7], [11.4, 1.5, 0.85, 3.5], [14.6, 1.05, 0.65, 3.3], [16.4, 1.15, 0.7, 3.4]], scales);
            q.both(() => { q.ball(9.9, 1.1, 4.8, 0.75, dark, { n: 5, rows: 3 }); q.box(10.1, 1.2, 4.6, 10.7, 1.95, 5.1, M.paint('gold:5.4', { kind: 'none', edge: 0 })); q.box(16, 0.2, 3.9, 16.8, 0.9, 4.4, dark); });
            q.detail(() => q.both(() => { for (let i = 0; i < 4; i++) cone(q, [11 + i * 1.5, 1.2 - i * 0.1, 3], [11 + i * 1.5, 1.25 - i * 0.1, 2], 0.3, tooth, 0.12, 4); }));
            q.point('head', 9, 0, 5).point('muzzle', 17, 0, 3);
        },
        jaw(q) { trunk(q, [[8.6, 1.6, 0.6, 2.2], [11.4, 1.35, 0.5, 2.1], [16, 0.9, 0.42, 2.2]], hide('sand:4')); q.poly([[9.4, -1.2, 2.68], [15.8, -0.7, 2.6], [15.8, 0.7, 2.6], [9.4, 1.2, 2.68]], [0, 0, 1], hide('red:3.6')); q.detail(() => q.both(() => { for (let i = 0; i < 3; i++) cone(q, [11.8 + i * 1.5, 1 - i * 0.1, 2.4], [11.8 + i * 1.5, 1 - i * 0.1, 3.3], 0.28, tooth, 0.12, 4); })); },
        tail0(q) { trunk(q, [[-7.2, 1.9, 1.5, 3], [-11.6, 1.35, 1.2, 2.7]], scales); comb(q, -11.2, -7.6, 4.1, 2); }, tail1(q) { trunk(q, [[-11.2, 1.4, 1.2, 2.7], [-15.4, 0.95, 1, 2.4]], scales); q.extrude('y', [[-15.2, 3.2], [-11.4, 3.7], [-12.4, 4.7], [-13.4, 3.7], [-14.4, 4.4]], -0.3, 0.3, dark); }, tail2(q) { trunk(q, [[-15, 1, 1, 2.4], [-20.4, 0.25, 0.5, 2]], scales); q.extrude('y', [[-20, 2.3], [-15.2, 3.2], [-16.2, 4.1], [-17.6, 2.9], [-18.6, 3.4]], -0.28, 0.28, dark); },
        ...legs(GATOR_RIG, [[1.25, 0.9, 0.7], [1.15, 0.85, 0.7]], scales, (q) => { q.box(-0.8, -0.95, -0.3, 1.9, 0.95, 0.4, dark, { bevel: 0.2 }); }),
    });
};
const crawl = (o) => gait({ seconds: 0.8, A: 2.6, lift: 0.9, bounce: 0.1, sway: 0.2, wag: -0.28, roll: 0.06, nod: 0.02, ...o });
const snap = once(0.9, 12, keyed([[0, {}], [0.2, { x: -1, neck: [-0.2, 0], head: [-0.35, 0, 0], jaw: 0.75, tail: [0, 0.3] }], [0.36, { x: 3.4, neck: [-0.1, 0], head: [-0.3, 0, 0], jaw: 0.9, tail: [0, -0.2] }, 'out'], [0.44, { x: 3.6, head: [0, 0, 0], jaw: 0 }, 'in'], [0.56, { x: 3, side: 0.2, neck: [0, 0.35], head: [0, 0.2, 0.7], jaw: 0.1, tail: [0, 0.4] }], [0.7, { x: 2.4, side: -0.2, neck: [0, -0.35], head: [0, -0.2, -0.7], jaw: 0.1, tail: [0, -0.4] }], [1, {}]]));
// Basks with open jaws while the tail plays
const basking = once(3.4, 16, keyed([[0, {}], [0.2, { z: -0.7, head: [-0.45, 0, 0], jaw: 0.7, tail: [0, 0.3] }], [0.45, { z: -0.7, head: [-0.5, 0.1, 0], jaw: 0.75, tail: [0, -0.3] }], [0.7, { z: -0.7, head: [-0.45, -0.1, 0], jaw: 0.7, tail: [0, 0.3] }], [0.78, { z: -0.6, head: [0, 0, 0], jaw: 0 }, 'in'], [1, {}]]));

// ---- polar bear
const BEAR_RIG = { hip: [-6, 8.4], shoulder: [5.6, 8.8], wide: [2.3, 2.4], legs: [[4, 3.5], [4.1, 3.8]], spine: [0, 10.4], neck: [7.6, 11], head: [11, 11.8], jaw: [12, 11], tail: [[-9, 11]] };
const bearRig = beast(BEAR_RIG);
const bear = (m) => {
    const fur = coat((x, y, z) => (z < 5 ? 'cream:4.6' : z < 8.4 ? 'cream:5.2' : 'white:5.4'), { strands: 0.55, fine: 1.1 }), pad = hide('ink:3');
    bearRig.dress(m, {
        rear(q) { trunk(q, [[-9.4, 1.8, 2, 9.8], [-8, 3.4, 3.4, 9.8], [-4, 3.7, 3.7, 9.8], [0.8, 3.7, 3.7, 9.8]], fur); },
        front(q) { q.point('wound', 2, 0, 10); trunk(q, [[-0.8, 3.65, 3.65, 9.8], [3.6, 3.6, 3.9, 10], [6.8, 2.9, 3.2, 10.4], [8.6, 1.9, 2.2, 10.9]], fur); },
        neck(q) { trunk(q, [[6.4, 2.5, 2.8, 10.6], [11.6, 1.8, 1.9, 11.8]], fur); },
        head(q) { trunk(q, [[9.8, 1.6, 1.7, 12], [11.4, 2.1, 2, 12.1], [13.2, 1.6, 1.5, 11.8], [14, 1.05, 1.05, 11.6], [16, 0.9, 0.8, 11.4]], fur); q.box(15.7, -0.6, 11.4, 16.5, 0.6, 12.2, black); q.both(() => q.ball(10.8, 1.7, 13.9, 0.8, fur, { n: 6, rows: 3 })); eyes(q, 13.5, 1.3, 12.7, 0.4); q.point('head', 11, 0, 14.4).point('muzzle', 16.6, 0, 11); },
        jaw(q) { q.box(12, -0.9, 10, 15.4, 0.9, 10.7, fur, { top: hide('red:3') }); q.detail(() => q.both(() => q.box(14.8, 0.4, 10.6, 15.2, 0.8, 11.3, hide('white:6')))); },
        tail0(q) { q.ball(-9.6, 0, 11, 1.1, fur, { n: 6, rows: 3 }); },
        ...legs(BEAR_RIG, [[2.5, 1.7, 1.45], [2.2, 1.65, 1.45]], fur, (q) => { q.chamfer(-1.5, -1.45, -0.9, 2.3, 1.45, 0.7, 0.55, fur); q.detail(() => { for (const y of [-0.8, 0, 0.8]) q.box(2, y - 0.25, -0.9, 2.8, y + 0.25, -0.3, pad); }); }),
    });
};
const swipe = (s) => ({ pitch: -0.85, z: 3.4, x: -1, air: 0.62, neck: [0.5, 0], head: [0.2, 0, 0], jaw: 0.6, FL: s > 0 ? [5, 3, 5] : [2, 0, 2.6], FR: s > 0 ? [2, 0, 2.6] : [5, -3, 5], side: s * 0.25, RL: [2, 0, 0], RR: [2, 0, 0] });
const mauling = once(1, 14, keyed([[0, {}], [0.2, { ...swipe(1), FL: [4, -3, 8] }], [0.36, swipe(1), 'in'], [0.5, { ...swipe(-1), FR: [4, 3, 8] }], [0.64, swipe(-1), 'in'], [0.82, { z: -0.8, pitch: 0.05 }, 'in'], [1, {}]]));

// ---- monkey
const APE_RIG = { hip: [-2.6, 5], shoulder: [2.6, 6.4], wide: [1.1, 1.2], legs: [[2.3, 2.1], [3, 2.8]], spine: [0, 6.4], neck: [3.4, 7.6], head: [4.2, 8.8], jaw: [5, 8.2], tail: [[-3.8, 6.2], [-6, 7.4], [-7, 10]] };
const apeRig = beast(APE_RIG);
const ape = (m) => {
    const fur = coat((x, y, z) => (z > 7.4 ? 'timber:3.4' : 'timber:4.2')), skinny = hide('skin:5'), light = hide('skin:5.6');
    const link = (q, a, b, r, r1) => q.oneSided(() => q.rod(a, b, r, fur, { n: 5, r1, open: true, bottom: null }));
    apeRig.dress(m, {
        rear(q) { trunk(q, [[-4.2, 0.8, 0.9, 5.8], [-3, 1.6, 1.6, 5.6], [0.6, 1.6, 1.7, 6]], fur); },
        front(q) { q.point('wound', 1, 0, 6.6); trunk(q, [[-0.6, 1.6, 1.7, 6], [2, 1.75, 1.9, 6.6], [3.6, 1.3, 1.5, 7.2], [4.4, 0.7, 0.9, 7.6]], coat((x, y, z) => (z < 5.8 ? 'timber:5.4' : 'timber:3.8'))); },
        neck(q) { link(q, [3, 0, 7.2], [4.4, 0, 8.8], 1.1, 1); },
        head(q) { q.ball(4.6, 0, 9.4, 1.95, fur, { n: 8, rows: 5 }); q.ball(5.6, 0, 9.4, 1.35, skinny, { n: 7, rows: 4 }); q.ball(6.4, 0, 8.7, 0.95, light, { n: 6, rows: 4 }); q.both(() => q.ball(4.4, 2, 9.6, 0.8, skinny, { n: 6, rows: 3 })); eyes(q, 6.7, 0.55, 9.8, 0.35); q.point('head', 4.6, 0, 11.4).point('muzzle', 7.4, 0, 8.7); },
        jaw(q) { q.box(5, -0.6, 7.7, 6.8, 0.6, 8.2, light, { top: hide('red:3') }); },
        tail0(q) { link(q, [-3.6, 0, 6], [-6, 0, 7.4], 0.6, 0.55); }, tail1(q) { link(q, [-6, 0, 7.2], [-7, 0, 10], 0.55, 0.5); }, tail2(q) { link(q, [-7, 0, 9.8], [-5.6, 0, 12], 0.5, 0.35); },
        ...legs(APE_RIG, [[1.1, 0.75, 0.6], [1, 0.75, 0.6]], fur, (q) => q.box(-0.6, -0.65, -0.6, 1.4, 0.65, 0.3, skinny, { bevel: 0.2 })),
    });
};
// Jumps up and down, beats the breast, throws something
const upright = (p) => ({ pitch: -0.95, z: 1.2, x: -0.4, air: 0.5, arch: 0.1, neck: [0.6, 0], head: [0.3, 0, 0], RL: [1.4, 0, 0], RR: [1.4, 0, 0], ...p });
const drum = once(1.8, 18, keyed([[0, {}], [0.14, upright({})], ...Array.from({ length: 8 }, (_, i) => [0.24 + i * 0.075, upright({ z: i % 2 ? 1.6 : 1.1, jaw: 0.5, FL: i % 2 ? [3.4, 1.4, 3.6] : [4.4, -1.4, 2.4], FR: i % 2 ? [4.4, 1.4, 2.4] : [3.4, -1.4, 3.6] })]), [1, {}]]));
const throwing = once(0.9, 12, keyed([[0, {}], [0.22, upright({ FR: [-3, 1, 5.4], side: -0.4 })], [0.38, upright({ pitch: -0.6, FR: [5.6, 0, 3], side: 0.4, jaw: 0.6 }), 'in'], [0.6, upright({ pitch: -0.7, FR: [4, 0, 1.6] })], [1, {}]]));

export const models = Object.fromEntries(Object.entries({
    DOG: ['dog', dog({ back: 'ink:4', side: 'wood:3.6', leg: 'timber:3.8', face: 'timber:3.8', muzzle: 'ink:4' })], ADOG: ['dog', dog({ back: 'steel:3', side: 'steel:5', leg: 'white:5', face: 'white:5.2', muzzle: 'white:4.6' })],
    ZDOG: ['dead-dog', deadDog(dogRig, DOG_RIG, { trunk, legs, paw })], COW: ['cow', cow], CAML: ['camel', camel], ALL: ['alligator', gator], POLARB: ['bear', bear], JOSH: ['monkey', ape],
}).map(([name, [rig, build]]) => [name, { kind: 'animal', rig, build }]));
const rigOf = (it, moves) => ({ parts: it.parts, clips: Object.fromEntries(Object.entries(moves).map(([name, move]) => [name, it.clip(move)])) });
export const rigs = {
    dog: rigOf(dogRig, dogClips), 'dead-dog': rigOf(dogRig, deadDogClips), cow: rigOf(cowRig, herd({ low: 6.2 })), camel: rigOf(camelRig, herd({ low: 9.6, walk: { A: 5.4, seconds: 1.2, roll: 0.07 }, run: { A: 7, seconds: 0.62 }, graze: 1.05 })),
    alligator: rigOf(gatorRig, { Ready: standing({ seconds: 4, look: 0.2, wag: 0.12, wags: 1 }), Guard: standing({ seconds: 3, look: 0.35 }), Walk: crawl({}), Panic: crawl({ seconds: 0.44, A: 3 }), Swim: crawl({ seconds: 1, A: 1.6, lift: 0.2, wag: -0.36 }), Tread: standing({ seconds: 3, look: 0.2, wag: 0.3, wags: 1 }), FireUp: snap, WetAttack: snap, Idle1: basking, Idle2: once(1.8, 12, keyed([[0, {}], [0.2, { tail: [0.25, 0.5] }], [0.4, { tail: [0.1, -0.6], side: 0.1 }, 'in'], [0.6, { tail: [0.2, 0.5], side: -0.1 }, 'in'], [0.8, { neck: [0, 0.5], head: [0, 0.3, 0] }], [1, {}]])), Cheer: basking, Die1: falling(0.6, { way: 2 }), Die2: blown(0.8, { up: 5 }), WetDie1: falling(1.6, { way: 2 }), WetDie2: blown(1.8, { up: 5 }) }),
    bear: rigOf(bearRig, { ...herd({ low: 4.8, walk: { A: 4.4, seconds: 1, sway: 0.1, roll: 0.06, neck: 0.15 }, run: { A: 6, seconds: 0.54, arch: 0.24 } }), FireUp: mauling, Idle1: sitting({ low: 4.6, pitch: -0.62 }), Idle2: grazing(0.7), Cheer: calling(0.6, { rear: 0.9, jaw: 0.7 }) }),
    monkey: rigOf(apeRig, { Ready: standing({ seconds: 2.4, look: 0.8, wag: 0.3, wags: 1 }), Guard: standing({ seconds: 1.6, look: 0.8 }), Walk: gait({ kind: 'gallop', seconds: 0.48, A: 3.6, lift: 1.4, duty: 0.4, bounce: 0.9, pitch: 0.16, arch: 0.2, neck: -0.15 }), Panic: gait({ kind: 'gallop', seconds: 0.4, A: 4, lift: 2, duty: 0.36, bounce: 1.4, pitch: 0.2, arch: 0.24 }), FireUp: throwing, Idle1: drum, Idle2: sitting({ low: 3, pitch: -0.8 }), Cheer: drum, Die1: falling(3.6), Die2: blown(3.6) }),
};
export { rigOf, team };
