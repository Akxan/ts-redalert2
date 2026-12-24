// Soviet vehicles for the icons: +x front, +y left, z up. Each function returns the places where things leave the machine.
import { T, aerial, block, both, drum, exhaust, gun, hatch, lamp, machineGun, slab, star, tower, track, wheel } from './armor.mjs';
import { links, red, skirts, towHooks } from './details.mjs';

export const SOVIET_MACHINES = {
    rhino(m) {
        both((s) => track(m, { x0: -36, x1: 36, y: s * 17, w: 11, high: 16.5, road: 5, r: 5.6, rollers: false }));
        slab(m, [[-34, 7], [28, 6], [36, 12], [22, 20], [-34, 20]], -12, 12, T.sovietBody);
        slab(m, [[-35, 16], [30, 16], [33.5, 17.4], [24, 20.6], [-35, 20.6]], -23, 23, T.sovietBody);
        both((s) => {
            // fenders in the colour of the player
            slab(m, [[-35, 16.4], [30.5, 16.4], [34.5, 14], [35.6, 15.4], [31, 18.8], [-35, 18.8]], s > 0 ? 21.4 : -25, s > 0 ? 25 : -21.4, T.team, { c: 0.6 });
            lamp(m, 29.5, s * 17, 20.8, 1.7);
            drum(m, -36.5, s * 12, 21.4, 4.6, 12);
            block(m, -30, s * 13.5, 20.6, -8, s * 21, 24.4, T.sovietPlain, { c: 0.6 });
        });
        towHooks(m, 33.8, 8, 9.6);
        links(m, 28.4, 0, 17.4, 5, 0.52);
        m.push().move(-37.6, 0, 13).rotX(Math.PI / 2);
        m.cyl(0, 0, -17, 17, 2.4, 2.4, T.wood, { n: 12 });
        m.pop();
        m.box(-31, -9, 20.6, -17, 9, 21.2, T.slats);
        // turret: a flat dome
        m.lathe(0, 0, [[17.5, 21], [17.8, 23.6], [16.6, 27.4], [13.4, 30.8], [8, 32.8], [0.1, 33.2]], T.sovietPlain, { n: 30, smooth: true, open: true });
        m.lathe(0, 0, [[18.1, 21.8], [18.3, 23.4], [17.6, 26]], T.teamPlain, { n: 30, smooth: true, open: true, from: 0.35, to: Math.PI * 2 - 0.35 });
        block(m, 12, -6.4, 22, 21, 6.4, 29.4, T.teamPlain, { c: 2 });
        const muzzle = gun(m, 20, 0, 25.8, 40, 2.3, { evacuator: 0.7, brake: false });
        hatch(m, -3, 6, 31.4, 4, T.teamPlain);
        hatch(m, -5, -6, 31.4, 3.2, T.sovietPlain);
        machineGun(m, 3, 6.4, 33, { k: 1.25, yaw: 0.2 });
        both((s) => {
            red(m, 3, 17.6, 26.4, 3.4, s);
            for (let i = 0; i < 4; i++) {
                m.push().move(5 + i * 2.2, s * (14.6 - i * 1.6), 28).rotX(-s * 0.8).rotY(0.5);
                m.cyl(0, 0, 0, 3.6, 0.9, 0.9, T.gun, { n: 8 });
                m.pop();
            }
        });
        m.push().move(9.5, -10.5, 29.6).rotY(Math.PI / 2);
        m.lathe(0, 0, [[1, -2], [3.2, -1], [3.2, 1.2]], T.gun, { n: 16, open: true });
        m.lathe(0, 0, [[3, 0.9], [2, 1.5], [0.02, 1.8]], T.lamp, { n: 16, open: true, smooth: true });
        m.pop();
        aerial(m, -13, -8, 28, 24);
        return { muzzle };
    },
    apocalypse(m) {
        both((s) => track(m, { x0: -42, x1: 42, y: s * 21, w: 13, high: 19, road: 6, r: 5.4, link: 3.2 }));
        slab(m, [[-40, 8], [32, 7], [42, 14], [27, 23.5], [-40, 23.5]], -15, 15, T.sovietBody);
        slab(m, [[-41, 18.6], [34, 18.6], [38.5, 20.2], [28, 24.4], [-41, 24.4]], -28, 28, T.sovietBody);
        both((s) => {
            for (let i = 0; i < 4; i++) {
                block(m, -39 + i * 18.4, s * 27.2, 12, -21.4 + i * 18.4, s * 30, 22.6, i % 3 === 1 ? T.sovietBody : T.team, { c: 0.9 });
            }
            lamp(m, 34.6, s * 20, 24.6, 2);
            lamp(m, 34.6, s * 15, 24.6, 2);
            for (const x of [-37, -26.5]) {
                drum(m, x, s * 19.5, 29.4, 5, 12);
            }
        });
        towHooks(m, 39.6, 10, 11);
        m.box(-40, -12, 24.4, -23, 12, 25.2, T.slats);
        links(m, 33, 0, 19.8, 6, 0.55);
        // turret
        m.cyl(-2, 0, 24, 26, 18, 18, T.darkPlain, { n: 32 });
        tower(m, [[-22, -14], [4, -19], [18, -11], [18, 11], [4, 19], [-22, 14]], 25.4, 40, T.sovietBody, { taper: 0.8, ox: -1, c: 1.2, sides: [T.sovietBody, T.team, T.warm, T.team, T.sovietBody, T.sovietBody] });
        slab(m, [[-34, 28], [-20, 27], [-20, 37], [-34, 36]], -12, 12, T.sovietBody);
        block(m, 12, -12.5, 27.4, 22, 12.5, 37.6, T.teamPlain, { c: 2.2 });
        const muzzles = [];
        both((s) => muzzles.push(gun(m, 21, s * 6.2, 32.6, 42, 2.9, { evacuator: 0.52 })));
        // rocket boxes
        both((s) => {
            m.push().move(-5, s * 21.5, 38).rotY(-0.24);
            block(m, -9, -5, -4.6, 9, 5, 4.6, T.teamPlain, { c: 0.9 });
            for (const y of [-2.5, 2.5]) {
                for (const z of [-2.2, 2.2]) {
                    m.push().move(9, y, z).rotY(Math.PI / 2);
                    m.cyl(0, 0, -0.4, 0.2, 1.9, 1.9, T.inside, { n: 14 });
                    m.lathe(0, 0, [[1.5, -1], [1.2, 0.8], [0.02, 2.6]], T.whitePlain, { n: 12, open: true, smooth: true });
                    m.pop();
                }
            }
            m.pop();
            m.rod([-6, s * 14, 34], [-6, s * 18, 37], 1.8, T.gun);
            star(m, -4, s * 17.4, 32.4, 4, T.brass, s, 0);
        });
        hatch(m, -4, 7, 39.8, 4.4, T.sovietPlain);
        hatch(m, -6, -7, 39.8, 3.6, T.sovietPlain);
        machineGun(m, 2, 7.4, 41.4, { k: 1.4, yaw: 0.25 });
        aerial(m, -17, -9, 38, 30);
        aerial(m, -17, 9, 38, 22);
        return { muzzles };
    },
    /** Truck in front, tracks behind, four flak barrels on the bed. */
    flakTrack(m) {
        both((s) => {
            track(m, { x0: -36, x1: 8, y: s * 16, w: 9, high: 13.5, road: 4, r: 4.4 });
            wheel(m, 25, s * 16.4, 8, 8, 7, { bolts: 6 });
            // mud guards
            slab(m, [[15, 13], [19, 18.6], [30, 18.6], [35, 12.6], [36.6, 13.4], [31, 20.4], [18, 20.4], [13.4, 14]], s > 0 ? 12.4 : -21, s > 0 ? 21 : -12.4, T.team, { c: 0.4 });
            lamp(m, 34.4, s * 9.4, 20.6, 2.1);
        });
        m.box(-36, -11.6, 7, 34, 11.6, 13, T.gun);
        // bonnet and cab
        slab(m, [[10, 12.6], [36, 12.6], [36, 23.4], [30, 26], [10, 27.4]], -9.4, 9.4, T.sovietBody, { c: 1.4 });
        m.box(35.8, -6.6, 13.8, 36.8, 6.6, 23, T.slatsWarm);
        for (let i = 0; i < 3; i++) {
            both((s) => m.box(14 + i * 5, s * 9.2, 17, 17 + i * 5, s * 10, 23, T.inside));
        }
        block(m, 35.4, -17, 9.6, 38.6, 17, 13.4, T.sovietPlain, { c: 0.7 });
        towHooks(m, 38.4, 11, 11.4);
        slab(m, [[-8, 13], [12, 13], [12, 27], [6, 38], [-8, 38]], -16, 16, T.team, { c: 1.4 });
        slab(m, [[11.6, 27.6], [13, 27.6], [7.4, 36.6], [6.4, 36.6]], -13.4, 13.4, T.glass, { c: 0.2 });
        both((s) => m.box(-3, s * 15.9, 26, 7, s * 16.5, 35, T.glass));
        star(m, 23, 0, 27, 4.4, T.brass, 0, 0.09);
        // open bed
        block(m, -37, -17.6, 12.6, -8, 17.6, 16, T.sovietBody, { c: 0.6 });
        for (const [x0, x1, y0, y1] of [[-37, -8, -18, -16], [-37, -8, 16, 18], [-38, -36, -17, 17]]) {
            block(m, x0, y0, 15.6, x1, y1, 25, T.team, { c: 0.6 });
        }
        // four barrels on a ring
        m.cyl(-22, 0, 16, 22, 8, 7, T.darkPlain, { n: 22 });
        both((s) => slab(m, [[-28, 22], [-14, 22], [-17, 38], [-25, 38]], s > 0 ? 6 : -9, s > 0 ? 9 : -6, T.sovietPlain, { c: 0.8 }));
        const tips = [];
        const pitch = 0.62;
        m.push().move(-22, 0, 33).rotY(-pitch);
        block(m, -9, -6, -4, 8, 6, 4, T.gunLight, { c: 1 });
        both((s) => {
            for (const z of [-2, 2.6]) {
                m.push().move(8, s * 3.4, z).rotY(Math.PI / 2);
                m.lathe(0, 0, [[1.7, 0], [1.7, 7], [1.05, 7.6], [1, 27], [1.9, 28], [1.9, 32], [0.8, 32]], T.gun, { n: 12, open: true });
                m.pop();
            }
            block(m, -4, s * 6, -3, 3, s * 10.4, 3, T.brass, { c: 0.6 });
        });
        m.pop();
        both((s) => tips.push([-22 + Math.cos(pitch) * 41, s * 3.4, 33 + Math.sin(pitch) * 41 + 0.5]));
        slab(m, [[-13, 24], [-11.6, 24], [-14.6, 42], [-16, 42]], -13, 13, T.team, { c: 0.4 });
        aerial(m, -7, 13, 38, 18);
        return { tips };
    },
    /** Eight wheeled launcher with one large rocket, raised by `pitch`. */
    rocketLauncher(m, { pitch = 0.42, rocket = true } = {}) {
        both((s) => {
            for (const x of [-34, -21, 6, 19]) {
                wheel(m, x, s * 15, 7, 7, 7, { bolts: 6 });
            }
            block(m, -42, s * 12, 13.4, 10, s * 18.8, 15.6, T.team, { c: 0.6 });
        });
        m.box(-42, -9, 8, 24, 9, 15, T.gun);
        slab(m, [[8, 10], [30, 9], [34, 13], [34, 20], [30, 23], [24, 34], [8, 34]], -16, 16, T.sovietBody, { c: 1.4, sides: [undefined, undefined, T.team] });
        slab(m, [[29.6, 23.4], [31, 23.6], [25.4, 32.6], [24, 32.6]], -13.6, 13.6, T.glass, { c: 0.2 });
        both((s) => {
            m.box(12, s * 15.9, 22.6, 24, s * 16.5, 31.6, T.glass);
            lamp(m, 34, s * 11.6, 16.4, 2);
            m.box(12, s * 15.8, 11, 25, s * 16.6, 21, T.team);
            m.rod([2, s * 13, 15], [2, s * 13, 38], 1.3, T.chrome, { n: 10 });
        });
        block(m, 33, -17, 7.6, 36, 17, 11.6, T.sovietPlain, { c: 0.6 });
        m.box(33.6, -6, 12.6, 34.6, 6, 19, T.slatsWarm);
        block(m, -42, -12, 14.6, 5, 12, 18.6, T.sovietBody, { c: 0.8 });
        // cradle and rocket turn around the rear
        m.push().move(-34, 0, 21).rotY(-pitch);
        both((s) => {
            m.beam([-6, s * 5, 0], [52, s * 5, 0], 2, 2.6, T.craneYellow);
            m.rod([30, s * 5, -0.6], [18, s * 5, -13], 1.6, T.chrome, { n: 10 });
        });
        for (let i = 0; i < 6; i++) {
            m.beam([i * 10, -5, 0], [i * 10, 5, 0], 1.6, 1.6, T.craneYellow);
        }
        let nozzle = [0, 0, 0];
        if (rocket) {
            m.push().move(-8, 0, 8.4).rotY(Math.PI / 2);
            m.lathe(0, 0, [[3, -3], [4.6, 0], [6.4, 4], [6.6, 38], [6.4, 46], [5.2, 56], [3.2, 65], [0.9, 72], [0.02, 75]], T.whitePlain, { n: 26, smooth: true, open: true, bands: [T.gun, T.gun, T.whitePlain, T.whitePlain, T.teamPlain, T.teamPlain, T.teamPlain, T.gun] });
            m.lathe(0, 0, [[6.62, 12], [6.7, 12.2], [6.7, 15], [6.62, 15.2]], T.teamPlain, { n: 26, open: true });
            m.lathe(0, 0, [[6.62, 30], [6.7, 30.2], [6.7, 31.4], [6.62, 31.6]], T.black, { n: 26, open: true });
            for (let i = 0; i < 4; i++) {
                m.push().rotZ((i / 4) * Math.PI * 2 + Math.PI / 4);
                slab(m, [[5, -2], [14, -4], [14, 3], [5, 14]], -0.7, 0.7, T.teamPlain, { c: 0.3 });
                m.pop();
            }
            nozzle = m.tf([0, 0, -4]);
            m.pop();
        }
        m.pop();
        aerial(m, 11, 12, 34, 16);
        const back = [-Math.cos(pitch), 0, -Math.sin(pitch)];
        return { nozzle, back };
    },
    /** Two coils with balls on a tracked hull. */
    teslaTank(m) {
        both((s) => track(m, { x0: -34, x1: 34, y: s * 16.5, w: 10, high: 15.5, road: 5, r: 5.2, rollers: false }));
        slab(m, [[-32, 6.6], [27, 6], [35, 11.6], [20, 19], [-32, 19]], -12, 12, T.sovietBody);
        slab(m, [[-34, 15], [29, 15], [32.6, 16.2], [20, 19.8], [-34, 19.8]], -21.6, 21.6, T.sovietBody);
        skirts(m, -33, 29, 21, 9.6, 17.6, 4, [T.team, T.sovietBody, T.team, T.team]);
        both((s) => {
            lamp(m, 28, s * 15.6, 19.4, 1.7);
            for (let i = 0; i < 4; i++) {
                m.cyl(-28 + i * 4.4, s * 16, 19.8, 24.6, 1.7, 1.7, T.copper, { n: 12 });
            }
        });
        m.cyl(-1, 0, 19.6, 21.6, 13.6, 13.6, T.darkPlain, { n: 28 });
        tower(m, [[-15, -8], [-4, -14], [9, -12], [14, -5], [14, 5], [9, 12], [-4, 14], [-15, 8]], 21.2, 30, T.teamPlain, { taper: 0.8, c: 1.2 });
        const balls = [];
        both((s) => {
            m.push().move(1, s * 8, 28).rotX(-s * 0.16).rotY(0.18);
            m.lathe(0, 0, [[5, 0], [4.4, 2], [2.6, 3], [2.6, 20]], T.darkPlain, { n: 18, open: true });
            for (let i = 0; i < 4; i++) {
                m.lathe(0, 0, [[2.6, 4 + i * 4], [4.6 - i * 0.3, 4.6 + i * 4], [4.8 - i * 0.3, 5.6 + i * 4], [4.6 - i * 0.3, 6.6 + i * 4], [2.6, 7.2 + i * 4]], T.copper, { n: 20, open: true, smooth: true });
            }
            m.ball(0, 0, 24, 5.2, T.chrome, { n: 24, rows: 16 });
            balls.push(m.tf([0, 0, 24]));
            m.pop();
        });
        slab(m, [[10, 23], [18, 22.6], [20, 25], [18, 28], [10, 29]], -5, 5, T.gunLight, { c: 0.8 });
        hatch(m, -9, 0, 29.6, 3.4, T.sovietPlain);
        both((s) => star(m, 3, s * 14.2, 25.4, 3, T.brass, s));
        return { balls };
    },
    /** Tracked harvester with a toothed drum and a machine gun turret. */
    warMiner(m, ore) {
        both((s) => track(m, { x0: -38, x1: 30, y: s * 19, w: 12, high: 17, road: 5, r: 5.8, rollers: false }));
        slab(m, [[-38, 8], [26, 7], [34, 12], [34, 21], [-38, 21]], -14, 14, T.sovietBody);
        block(m, -39, -26, 17.6, 28, 26, 21.6, T.sovietBody, { c: 0.8 });
        skirts(m, -37, 27, 25.4, 10, 19, 4, [T.team, T.team, T.sovietBody, T.team]);
        slab(m, [[6, 21], [32, 21], [30, 30], [24, 40], [6, 40]], -14, 14, T.team, { c: 1.6 });
        slab(m, [[30.4, 28], [32.2, 28.4], [25.6, 38.6], [24, 38.4]], -11.4, 11.4, T.glass, { c: 0.3 });
        both((s) => {
            m.box(11, s * 13.9, 28.6, 23, s * 14.5, 37.4, T.glass);
            lamp(m, 33, s * 18, 24, 2);
            m.beam([28, s * 23, 18], [44, s * 23, 11], 3, 4.4, T.gunLight);
        });
        // drum with spiral teeth
        m.push().move(47, 0, 11).rotX(Math.PI / 2);
        m.cyl(0, 0, -23, 23, 5.8, 5.8, T.gun, { n: 18 });
        m.pop();
        for (let i = 0; i < 10; i++) {
            for (let k = 0; k < 5; k++) {
                m.push().move(47, -21 + i * 4.7, 11).rotY((k / 5) * Math.PI * 2 + i * 0.42);
                m.lathe(0, 0, [[1.7, 5.2], [1.3, 8], [0.05, 11.2]], k & 1 ? T.steel : T.brass, { n: 7, open: true });
                m.pop();
            }
        }
        block(m, -38, -18, 21, 4, 18, 25, T.sovietPlain, { c: 0.6 });
        for (const [x0, x1, y0, y1] of [[-38, 4, -20, -17], [-38, 4, 17, 20], [-38, -35, -17.6, 17.6], [1, 4, -17.6, 17.6]]) {
            block(m, x0, y0, 24, x1, y1, 35, T.sovietBody, { c: 0.7 });
        }
        both((s) => {
            for (const x of [-34, -22, -10]) {
                slab(m, [[x, 22], [x + 7, 22], [x + 5, 36], [x + 2, 36]], s > 0 ? 19.4 : -22, s > 0 ? 22 : -19.4, T.teamPlain, { c: 0.5 });
            }
        });
        ore(m, -17, 0, 33, 18, 15);
        // gun turret on the cab
        m.cyl(14, 0, 40, 42, 7, 6.6, T.darkPlain, { n: 20 });
        m.lathe(14, 0, [[6.4, 42], [6.2, 45], [4, 47.8], [0.02, 48.6]], T.sovietPlain, { n: 20, smooth: true, open: true });
        both((s) => {
            m.push().move(19, s * 2.2, 45).rotY(Math.PI / 2 - 0.08);
            m.lathe(0, 0, [[1.5, 0], [1.5, 5], [0.9, 5.4], [0.9, 17], [1.3, 17.4], [1.3, 19.4], [0.6, 19.4]], T.gun, { n: 10, open: true });
            m.pop();
        });
        exhaust(m, 6, -16, 21, { h: 20, r: 1.9 });
        return {};
    },
    /** Tracked monster that unfolds into a construction yard. */
    constructionVehicle(m) {
        both((s) => {
            track(m, { x0: -52, x1: -4, y: s * 21, w: 13, high: 18, road: 4, r: 6, rollers: false });
            track(m, { x0: 2, x1: 44, y: s * 21, w: 13, high: 18, road: 3, r: 6, rollers: false });
        });
        m.box(-52, -14, 9, 40, 14, 20, T.gun);
        block(m, -54, -27, 18.6, 46, 27, 23, T.sovietBody, { c: 1 });
        both((s) => {
            for (let i = 0; i < 6; i++) {
                block(m, -52 + i * 16.4, s * 27, 13, -37.4 + i * 16.4, s * 29.6, 21.8, i % 2 ? T.sovietBody : T.team, { c: 0.8 });
            }
        });
        slab(m, [[20, 23], [46, 23], [46, 30], [40, 34], [34, 47], [20, 47]], -21, 21, T.team, { c: 2 });
        slab(m, [[40, 34.6], [42, 34.8], [35.8, 45.4], [34, 45.2]], -17.6, 17.6, T.glass, { c: 0.3 });
        both((s) => {
            m.box(24, s * 20.9, 33, 34, s * 21.5, 44, T.glass);
            lamp(m, 46, s * 15, 26.6, 2.4);
            exhaust(m, 17, s * 20, 23, { h: 28, r: 2.1 });
        });
        block(m, 45, -25, 12, 49, 25, 19, T.hazard, { c: 0.8 });
        m.box(45.4, -8, 23.6, 46.8, 8, 30, T.slatsWarm);
        // folded yard under a red hood
        block(m, -54, -23, 23, 12, 23, 42, T.sovietBody, { c: 1.4 });
        both((s) => {
            for (let i = 0; i < 4; i++) {
                slab(m, [[-52 + i * 16, 24], [-41 + i * 16, 24], [-43 + i * 16, 44], [-50 + i * 16, 44]], s > 0 ? 22.6 : -26, s > 0 ? 26 : -22.6, T.teamPlain, { c: 0.7 });
            }
        });
        m.push().move(0, 0, 0);
        slab(m, [[-52, 41.6], [10, 41.6], [4, 51], [-46, 51]], -17, 17, T.team, { c: 1.4 });
        m.pop();
        star(m, -21, 0, 51.2, 12, T.brass);
        m.lathe(-46, 12, [[4, 42], [3.4, 60], [4.2, 60.4], [4.2, 63], [2.8, 63], [2.8, 58]], T.sovietPlain, { n: 18, open: true });
        m.lathe(-46, -12, [[4, 42], [3.4, 56], [4.2, 56.4], [4.2, 59], [2.8, 59], [2.8, 54]], T.sovietPlain, { n: 18, open: true });
        aerial(m, 23, 16, 47, 18);
        return {};
    },
    /** Civil truck full of trouble: glowing barrels under a torn cover. */
    demolitionTruck(m) {
        both((s) => {
            for (const x of [-30, -17, 20]) {
                wheel(m, x, s * 14.6, 7, 7, 7, { bolts: 6 });
            }
            slab(m, [[10, 13], [14, 18], [26, 18], [30, 12.6], [31.6, 13.2], [27, 19.8], [13, 19.8], [8.6, 14]], s > 0 ? 11 : -18.6, s > 0 ? 18.6 : -11, T.team, { c: 0.4 });
            lamp(m, 32.4, s * 8.6, 19.4, 2);
        });
        m.box(-38, -8, 8, 30, 8, 14, T.gun);
        slab(m, [[12, 12], [33, 12], [33.6, 22], [28, 25], [12, 26]], -9.6, 9.6, T.team, { c: 1.6 });
        m.box(33.2, -6.4, 13, 34.4, 6.4, 22, T.slatsWarm);
        slab(m, [[-6, 13], [14, 13], [14, 26], [8.6, 38], [-6, 38]], -15, 15, T.team, { c: 1.8 });
        slab(m, [[13.6, 26.6], [15, 26.8], [10, 36.4], [8.8, 36.4]], -12.4, 12.4, T.glass, { c: 0.2 });
        both((s) => m.box(-2, s * 14.9, 25, 8, s * 15.5, 34.6, T.glass));
        block(m, 32, -16, 8.4, 35, 16, 12.4, T.chrome, { c: 0.7 });
        // bed with barrels
        block(m, -40, -17, 13.6, -7, 17, 17.4, T.wood, { c: 0.5 });
        for (const [x0, x1, y0, y1] of [[-40, -7, -17.6, -16], [-40, -7, 16, 17.6], [-41, -39.4, -17, 17]]) {
            block(m, x0, y0, 17, x1, y1, 22, T.hazard, { c: 0.4 });
        }
        for (const [x, y, z] of [[-14, -9.5, 17.4], [-14, 0, 17.4], [-14, 9.5, 17.4], [-24, -9.5, 17.4], [-24, 0, 17.4], [-24, 9.5, 17.4], [-34, -9.5, 17.4], [-34, 0, 17.4], [-34, 9.5, 17.4], [-19, -4.6, 31.4], [-19, 4.8, 31.4], [-29, 0, 31.4]]) {
            m.lathe(x, y, [[4.4, z], [4.4, z + 4], [4.7, z + 4.3], [4.7, z + 5], [4.4, z + 5.3], [4.4, z + 8.6], [4.7, z + 8.9], [4.7, z + 9.6], [4.4, z + 9.9], [4.4, z + 13.4], [4, z + 13.8], [0.02, z + 13.8]], T.craneYellow, { n: 18, open: true, bands: [T.craneYellow, T.black, T.black, T.black, T.radiant, T.black, T.black, T.black, T.craneYellow, T.black, T.black] });
        }
        return {};
    },
};
