// Allied vehicles for the icons: +x front, +y left, z up. Each function returns the places where things leave the machine.
import { T, aerial, block, both, exhaust, gun, hatch, lamp, machineGun, slab, tower, track, wheel } from './armor.mjs';
import { allied, links, roll, skirts, smokePots, towHooks } from './details.mjs';

export const ALLIED_MACHINES = {
    grizzly(m) {
        both((s) => track(m, { x0: -32, x1: 32, y: s * 15.5, w: 9, high: 14.5, road: 6, r: 4.2 }));
        slab(m, [[-30, 6], [25, 5], [31.5, 10.5], [22, 17.6], [-30, 17.6]], -11, 11, T.cream);
        slab(m, [[-31, 14.4], [26, 14.4], [29.5, 15.6], [21, 18.4], [-31, 18.4]], -20, 20, T.cream);
        skirts(m, -30, 27, 19.6, 9.4, 16.6, 5);
        links(m, 25.6, 0, 14.8, 5, 0.64);
        both((s) => {
            lamp(m, 27.4, s * 14.5, 17.6, 1.5);
            exhaust(m, -28, s * 8, 18, { h: 3 });
            block(m, -30, s * 11.6, 18.4, -18, s * 19, 21.6, T.warmPlain, { c: 0.5 });
        });
        towHooks(m, 29.6, 7.5, 8);
        m.box(-27, -7, 18.4, -14, 7, 18.9, T.slats);
        // turret
        m.cyl(-1, 0, 18.2, 19.6, 12.4, 12.4, T.darkPlain, { n: 28 });
        tower(m, [[-15, -9.5], [3, -13], [14, -6.5], [14, 6.5], [3, 13], [-15, 9.5]], 19.2, 29.6, T.cream, { taper: 0.8, ox: -1, sides: [T.team, T.team, T.warm, T.team, T.team, T.cream] });
        block(m, -24, -8.5, 20.5, -13, 8.5, 27.6, T.cream, { top: T.warm });
        for (const z of [22, 25]) {
            m.pipe([[-23, -9.6, z], [-29, -8.6, z], [-29, 8.6, z], [-23, 9.6, z]], 0.32, T.gun, { n: 6 });
        }
        roll(m, -26.6, -7.5, 7.5, 23.6, 2.1);
        block(m, 11, -5.6, 20.6, 17.4, 5.6, 27.4, T.gunLight, { c: 1.4 });
        const muzzle = gun(m, 16.6, 0, 24, 31, 1.75);
        both((s) => {
            allied(m, -6.5, 10.6, 24.6, 3.2, s);
            smokePots(m, 2, 12, 24.6, s);
        });
        hatch(m, -4, 4.6, 29.4, 3.6);
        hatch(m, -5, -5, 29.4, 2.8, T.warmPlain);
        machineGun(m, 1.5, 4.6, 30.4, { yaw: 0.1 });
        aerial(m, -13, -6.6, 28.6, 20);
        return { muzzle };
    },
    /** Eight wheels, a sharp nose and rocket boxes on a turret. */
    fightingVehicle(m) {
        both((s) => {
            for (const x of [-22, -7.5, 9, 23]) {
                wheel(m, x, s * 16.5, 6.6, 6.6, 6.4, { bolts: 6 });
            }
            block(m, -27, s * 13, 12.6, 28, s * 19.6, 14.6, T.team, { c: 0.6 });
        });
        slab(m, [[-29, 6], [24, 6], [35, 12], [35, 14.5], [17, 23.5], [-27, 23.5], [-31, 13]], -13, 13, T.cream, { c: 1.4, sides: [undefined, undefined, T.teamPlain] });
        both((s) => {
            slab(m, [[-28, 14.4], [24, 14.4], [31, 14.6], [16, 22], [-26, 22]], s > 0 ? 12.6 : -17.6, s > 0 ? 17.6 : -12.6, T.cream, { c: 1 });
            m.push().move(21.6, s * 7, 21.4).rotY(0.463);
            m.box(-3.6, -4.2, -0.2, 3.8, 4.2, 0.5, T.black);
            m.box(-3, -3.6, 0, 3.2, 3.6, 0.8, T.glass);
            m.pop();
            lamp(m, 33.6, s * 9.4, 15, 1.7);
            lamp(m, 33.6, s * 5.6, 15, 1.2, T.amber);
            m.box(35, s * 8 - 1, 9, 37, s * 8 + 1, 11.4, T.gun);
            allied(m, -12, 17.7, 18.2, 3, s);
        });
        // turret with two rocket boxes
        m.cyl(-8, 0, 23, 25.4, 9.4, 8.8, T.darkPlain, { n: 26 });
        tower(m, [[-17, -6], [-2, -7], [4, -3.4], [4, 3.4], [-2, 7], [-17, 6]], 25, 33, T.cream, { taper: 0.84, sides: [undefined, T.team, T.glass, T.team] });
        both((s) => {
            m.push().move(-6, s * 12, 32).rotY(-0.2);
            block(m, -10, -4.8, -4.8, 10, 4.8, 4.8, T.teamPlain, { c: 0.9, side: T.team });
            for (const y of [-2.3, 2.3]) {
                for (const z of [-2.3, 2.3]) {
                    m.push().move(10, y, z).rotY(Math.PI / 2);
                    m.cyl(0, 0, -0.3, 0.2, 1.95, 1.95, T.inside, { n: 14 });
                    m.lathe(0, 0, [[1.4, -1], [1.2, 0.8], [0.02, 3]], T.whitePlain, { n: 12, open: true, smooth: true });
                    m.pop();
                }
            }
            m.pop();
            m.rod([-7, s * 5, 29], [-7, s * 9, 31], 1.7, T.gun);
        });
        m.lathe(-12, 0, [[2.4, 33], [2.4, 34.6], [1.6, 35.6], [0.02, 36]], T.gunLight, { n: 16, open: true });
        aerial(m, -20, -9, 22, 22);
        aerial(m, -20, 9, 22, 16);
        return { muzzle: [4, 12, 34.5] };
    },
    /** Tank that carries a cluster of crystal mirrors instead of a gun. */
    prismTank(m) {
        both((s) => track(m, { x0: -32, x1: 32, y: s * 15.5, w: 9, high: 14, road: 5, r: 4.8, rollers: false }));
        slab(m, [[-30, 6], [26, 5.5], [33, 10], [18, 18.4], [-30, 18.4]], -11, 11, T.cream);
        slab(m, [[-31, 13.8], [28, 13.8], [31, 14.8], [17, 19], [-31, 19]], -20, 20, T.cream);
        skirts(m, -30, 28, 19.6, 8.6, 16.6, 4, [T.team, T.team, T.cream, T.team]);
        both((s) => {
            lamp(m, 28.2, s * 14.6, 17.4, 1.4);
            block(m, -30, s * 9, 19, -12, s * 18.6, 23, T.warm, { c: 0.7 });
            for (let i = 0; i < 4; i++) {
                m.cyl(-27 + i * 4, s * 13.8, 23, 24.2, 1.2, 1.2, T.cyan, { n: 10 });
            }
        });
        m.cyl(-2, 0, 18.8, 21, 11, 10.4, T.darkPlain, { n: 28 });
        tower(m, [[-12, -8], [4, -8.6], [9, -4], [9, 4], [4, 8.6], [-12, 8]], 20.6, 27, T.teamPlain, { taper: 0.82, c: 1 });
        // arms with the big lens
        both((s) => m.beam([-6, s * 7, 26], [2, s * 9, 38], 2.4, 3.4, T.cream));
        m.push().move(3, 0, 38).rotY(Math.PI / 2 - 0.12);
        m.lathe(0, 0, [[6, -5], [11, -3], [12.6, 1.6], [11.4, 2]], T.whitePlain, { n: 8, open: true });
        m.lathe(0, 0, [[12.6, 1.6], [13.4, 1.8], [13.4, 3.4], [11.2, 3.6]], T.teamPlain, { n: 8, open: true });
        m.lathe(0, 0, [[11.4, 1.8], [8, 3.2], [3.6, 4.6]], T.crystal, { n: 8, open: true });
        m.lathe(0, 0, [[3.6, 4], [3.8, 9], [2.2, 13], [0.02, 15]], T.crystalCore, { n: 6, open: true });
        for (let i = 0; i < 8; i++) {
            const a = ((i + 0.5) / 8) * Math.PI * 2;
            m.rod([Math.cos(a) * 11.6, Math.sin(a) * 11.6, 3], [Math.cos(a) * 4.2, Math.sin(a) * 4.2, 8], 0.55, T.steel, { n: 6 });
        }
        m.pop();
        aerial(m, -16, 7, 24, 16, { tip: T.cyan });
        return { muzzle: [18, 0, 39.6] };
    },
    /** Low tank hung with branches and nets. */
    mirage(m, leaves) {
        both((s) => track(m, { x0: -32, x1: 32, y: s * 16, w: 9.5, high: 13.5, road: 6, r: 4 }));
        slab(m, [[-31, 6], [27, 5.4], [35, 10], [14, 18], [-31, 18]], -12, 12, T.camo);
        slab(m, [[-32, 13.4], [29, 13.4], [33, 14.2], [14, 18.8], [-32, 18.8]], -21, 21, T.camo);
        skirts(m, -31, 29, 20.4, 8.6, 16, 4, [T.team, T.camo, T.camo, T.team]);
        m.cyl(-4, 0, 18.4, 20, 12, 12, T.darkPlain, { n: 28 });
        tower(m, [[-20, -9], [2, -13], [16, -5], [16, 5], [2, 13], [-20, 9]], 19.6, 28.4, T.camo, { taper: 0.74, ox: -2, c: 1, sides: [undefined, T.team, T.warm, T.team] });
        // projectors of the disguise
        both((s) => {
            m.push().move(-10, s * 10.6, 27).rotX(-s * 0.35);
            m.lathe(0, 0, [[2.6, 0], [2.6, 3], [3.4, 4], [3.4, 5.4]], T.gun, { n: 14, open: true });
            m.lathe(0, 0, [[3.2, 5], [2, 6.4], [0.02, 6.8]], T.green, { n: 14, open: true, smooth: true });
            m.pop();
            lamp(m, 27.6, s * 15.6, 16.6, 1.4);
        });
        const muzzle = gun(m, 14, 0, 23.4, 34, 1.7, { evacuator: 0 });
        hatch(m, -6, 4, 28, 3.2, T.warmPlain);
        leaves(m, [[-26, 12, 19, 7], [-27, -10, 19, 7], [-14, 15, 19, 5], [8, -15, 18, 5.4], [-16, 0, 28, 6], [20, 10, 14, 4.4], [2, 9, 27, 4]]);
        return { muzzle };
    },
    /** Long gun in a low, sloped hull without a turret. */
    tankDestroyer(m) {
        both((s) => track(m, { x0: -34, x1: 34, y: s * 16, w: 10, high: 14.5, road: 7, r: 4 }));
        slab(m, [[-33, 6.4], [27, 6], [36, 11.6], [30, 15], [-33, 17]], -12, 12, T.cream);
        slab(m, [[-34, 14], [31, 14], [34, 15], [8, 28.4], [-20, 28.4], [-34, 18.6]], -14, 14, T.cream, { c: 1.6, sides: [undefined, undefined, T.team] });
        both((s) => {
            // slanted side walls
            const y = s * 14, Y = s * 21.6;
            m.poly([[31, Y, 15.4], [-33, Y, 15.4], [-20, y * 0.92, 28], [8, y * 0.92, 28]], [0, s * 0.86, 0.5], T.cream);
            m.poly([[31, Y, 15.4], [8, y * 0.92, 28], [33, s * 13.6, 15.4]], [0.4, s * 0.8, 0.45], T.teamPlain);
            m.poly([[-33, Y, 15.4], [-20, y * 0.92, 28], [-34, s * 13.6, 18.6]], [-0.5, s * 0.7, 0.5], T.cream);
            m.box(-33, s * 13, 14.2, 31, Y, 15.4, T.warmPlain);
            lamp(m, 32, s * 17.6, 16.6, 1.5);
            for (let i = 0; i < 4; i++) {
                links(m, -4 - i * 5, s * 19.4, 20.4, 1, 0);
            }
            allied(m, 0, 18.9, 21.4, 3.4, s);
        });
        skirts(m, -31, 30, 21, 7.6, 14.6, 5, [T.cream, T.team, T.cream, T.team, T.cream]);
        m.push().move(21, 0, 22).rotY(Math.PI / 2);
        m.lathe(0, 0, [[8, -4], [7.4, 1], [4.6, 4], [3.4, 7]], T.gunLight, { n: 20, open: true, smooth: true });
        m.pop();
        const muzzle = gun(m, 24, 0, 22, 46, 2, { evacuator: 0, sleeve: 0.24 });
        hatch(m, -12, 6, 28.2, 3.4, T.warmPlain);
        hatch(m, -12, -6, 28.2, 3, T.warmPlain);
        machineGun(m, -4, 6.4, 29.4, { yaw: 0.1 });
        roll(m, -31, -10, 10, 21, 2.2);
        aerial(m, -20, -9, 27, 20);
        return { muzzle };
    },
    /** Long truck that carries a folded construction yard. */
    constructionVehicle(m) {
        both((s) => {
            for (const x of [-42, -29, -16, 14, 30]) {
                wheel(m, x, s * 18, 8, 8, 8, { bolts: 8 });
            }
            block(m, -50, s * 13, 15.4, 22, s * 22.4, 17.4, T.warmPlain, { c: 0.6 });
        });
        m.box(-50, -12, 9, 40, 12, 17, T.gun);
        // cab
        slab(m, [[20, 13], [43, 11], [46, 15], [46, 24], [40, 27], [33, 41], [20, 41]], -20, 20, T.team, { c: 1.6 });
        slab(m, [[35.4, 28.4], [40.4, 28.4], [35, 39.4], [33.6, 39.4]], -17.4, 17.4, T.glass, { c: 0.3 });
        both((s) => {
            m.box(22, s * 19.9, 27, 33, s * 20.4, 38, T.black);
            m.box(23, s * 20, 28, 32, s * 20.7, 37, T.glass);
            lamp(m, 45.6, s * 14, 19, 2.2);
            lamp(m, 45.6, s * 8.6, 19, 1.5, T.amber);
            m.cyl(18, s * 17, 17, 44, 1.6, 1.6, T.chrome, { n: 12 });
            m.lathe(18, s * 17, [[1.6, 44], [2.2, 44.4], [2.2, 46], [1.4, 47.6]], T.rust, { n: 12 });
        });
        block(m, 46, -20, 9, 49, 20, 14, T.hazard, { c: 0.6 });
        m.box(45.4, -6, 14.6, 46.6, 6, 23, T.slatsWarm);
        m.box(24, -8, 41, 30, 8, 43, T.black);
        for (const y of [-6, 0, 6]) {
            m.cyl(27, y, 43, 44.6, 1.5, 1.3, T.amber, { n: 10 });
        }
        // folded yard: containers, ribs and a crane on top
        block(m, -50, -20, 17.6, 14, 20, 36, T.cream, { c: 1.2 });
        for (let i = 0; i < 5; i++) {
            both((s) => block(m, -48 + i * 13, s * 19.6, 18.6, -43 + i * 13, s * 22, 35, i % 2 ? T.teamPlain : T.warmPlain, { c: 0.6 }));
        }
        block(m, -46, -15, 36, -8, 15, 42, T.team, { c: 1, top: T.slatsAcross });
        block(m, -4, -11, 36, 10, 11, 45, T.warm, { c: 1 });
        m.mast(0, 0, 45, 50, 7, 6, T.craneYellow, { r: 0.8, bays: 1 });
        for (const y of [-2.4, 2.4]) {
            for (const z of [49, 53.4]) {
                m.beam([4, y, z], [-50, y, z + 4], 1, 1, T.craneYellow);
            }
        }
        for (let i = 0; i < 9; i++) {
            const x = 4 - i * 6, z = 49 + (i * 6 * 4) / 54, X = x - 6, Z = z + 24 / 54;
            for (const y of [-2.4, 2.4]) {
                m.beam([x, y, z], [X, y, Z + 4.4], 0.7, 0.7, T.craneYellow);
                m.beam([X, y, Z], [X, y, Z + 4.4], 0.7, 0.7, T.craneYellow);
            }
            m.beam([x, -2.4, z + 4.4], [X, 2.4, Z + 4.4], 0.6, 0.6, T.craneYellow);
        }
        both((s) => allied(m, -18, 20.6, 27.4, 5, s));
        aerial(m, 22, 15, 41, 16);
        return {};
    },
    /** Harvester with a rotating shovel in front and a ring that jumps through time around its load. */
    chronoMiner(m, ore) {
        both((s) => track(m, { x0: -34, x1: 28, y: s * 17, w: 10, high: 15, road: 5, r: 5, rollers: false }));
        slab(m, [[-34, 7], [24, 6.4], [31, 11], [31, 19], [-34, 19]], -13, 13, T.cream);
        block(m, -35, -22.6, 15.8, 27, 22.6, 19.4, T.cream, { c: 0.8 });
        skirts(m, -33, 25, 22, 9, 17, 4, [T.team, T.cream, T.team, T.team]);
        // cab
        slab(m, [[10, 19], [29, 19], [27, 27], [21, 36], [10, 36]], -12, 12, T.team, { c: 1.4 });
        slab(m, [[27.4, 24.6], [29.4, 25], [22.4, 35], [21, 34.6]], -9.8, 9.8, T.glass, { c: 0.3 });
        both((s) => {
            m.box(13, s * 11.9, 25, 21, s * 12.5, 33.4, T.glass);
            lamp(m, 29.6, s * 15.6, 21.4, 1.8);
            // arms of the shovel
            m.beam([26, s * 19, 16], [40, s * 19, 9], 2.6, 3.4, T.gunLight);
        });
        m.push().move(42, 0, 8.6).rotX(Math.PI / 2);
        m.cyl(0, 0, -18, 18, 4.4, 4.4, T.gun, { n: 16 });
        m.pop();
        for (let i = 0; i < 7; i++) {
            for (let k = 0; k < 5; k++) {
                m.push().move(42, -16 + i * 5.3, 8.6).rotY((k / 5) * Math.PI * 2 + i * 0.35);
                slab(m, [[3.6, -1.6], [8.4, -0.6], [8.6, 1.2], [3.6, 1.8]], -1.6, 1.6, i & 1 ? T.craneYellow : T.steel, { c: 0.3 });
                m.pop();
            }
        }
        // open hopper full of ore
        block(m, -34, -16, 19.4, 8, 16, 23, T.warmPlain, { c: 0.6 });
        for (const [x0, x1, y0, y1] of [[-34, 8, -17, -14.6], [-34, 8, 14.6, 17], [-34, -31.6, -15, 15], [5.6, 8, -15, 15]]) {
            block(m, x0, y0, 22, x1, y1, 32, T.cream, { c: 0.6 });
        }
        both((s) => {
            for (const x of [-29, -20, -11, -2]) {
                block(m, x, s * 16.8, 21, x + 2.4, s * 18.4, 32.6, T.teamPlain, { c: 0.4 });
            }
        });
        ore(m, -13, 0, 29, 17, 13);
        return {};
    },
    /** Hovercraft with two fans; `soviet` = heavier and darker. */
    hovercraft(m, soviet) {
        const body = soviet ? T.sovietBody : T.cream, plain = soviet ? T.sovietPlain : T.creamPlain;
        const plan = [[-44, -20], [-46, -14], [-46, 14], [-44, 20], [30, 20], [44, 12], [44, -12], [30, -20]];
        tower(m, plan, 0, 11, T.rubber, { taper: 0.9, c: 3.4 });
        for (let i = 0; i < 12; i++) {
            both((s) => m.rod([-40 + i * 6.4, s * 21, 1], [-40 + i * 6.4, s * 18.6, 9.6], 1.3, T.black, { n: 6 }));
        }
        tower(m, plan.map(([x, y]) => [x * 0.95, y * 0.94]), 10, 15, body, { taper: 0.98, c: 0.8 });
        both((s) => {
            block(m, -40, s * 12.6, 14.6, 26, s * 18.6, 22.4, T.team, { c: 1 });
            block(m, 26, s * 12.6, 14.6, 35, s * 16.6, 18, plain, { c: 0.8 });
            for (const x of [-32, -20, -8, 4, 16]) {
                m.push().move(x, s * 18.6, 18.6).rotX((-s * Math.PI) / 2);
                m.lathe(0, 0, [[2, 0], [2.6, 0.3], [2.6, 1.2], [1.4, 1.2]], T.rubber, { n: 14 });
                m.pop();
            }
            // fans in rings
            m.push().move(-39, s * 9.8, 30).rotY(Math.PI / 2);
            m.lathe(0, 0, [[9.4, -4], [10.4, -3], [10.6, 3], [9.6, 4], [9, 3], [9, -3]], T.teamPlain, { n: 28, open: true });
            m.lathe(0, 0, [[2.4, -5], [2.4, 4], [1.4, 6], [0.02, 6.4]], T.gun, { n: 14, open: true });
            for (let i = 0; i < 5; i++) {
                m.push().rotZ((i / 5) * Math.PI * 2 + 0.3);
                m.poly([[2, -1.3, -1], [8.8, -2, -1.4], [8.8, 2, 1.4], [2, 1.3, 1]], undefined, T.steel);
                m.pop();
            }
            m.pop();
            block(m, -43, s * 9.8 - 1.4, 14.6, -36, s * 9.8 + 1.4, 21, plain, { c: 0.5 });
            m.box(-46, s * 9.8 - 0.6, 20, -43, s * 9.8 + 0.6, 40, plain);
        });
        // bridge
        block(m, -18, -11, 14.6, 2, 11, 26, body, { c: 1.2 });
        slab(m, [[-16, 26], [0, 26], [-3, 33], [-15, 33]], -9, 9, plain, { c: 1 });
        m.box(-0.6, -7.6, 27.4, -0.4, 7.6, 31.6, T.glass);
        slab(m, [[-2.6, 27.2], [0.6, 27.2], [-2, 32], [-3.4, 32]], -7.8, 7.8, T.glass, { c: 0.2 });
        both((s) => m.box(-13, s * 8.8, 28, -5, s * 9.4, 31.6, T.glass));
        m.push().move(-9, 0, 33).rotZ(0.5);
        m.rod([0, 0, 0], [0, 0, 5], 0.8, T.gun);
        m.box(-0.8, -5, 4, 0.8, 5, 6.4, T.whitePlain);
        m.pop();
        m.box(4, -10, 14.8, 40, 10, 15.4, T.slats);
        machineGun(m, 22, soviet ? 15 : -15, 22.4, { k: 1.4 });
        aerial(m, -14, 6, 33, 18);
        return {};
    },
};
