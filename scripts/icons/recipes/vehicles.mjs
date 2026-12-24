import { T } from '../models/armor.mjs';
import { leaves, ore } from '../models/heaps.mjs';
import { ALLIED_MACHINES as A } from '../models/machines-allied.mjs';
import { SOVIET_MACHINES as R } from '../models/machines-soviet.mjs';
import { arc, beam, flash, hoop, jet, lightOf, smoke, sparks } from '../scene/effects.mjs';
import { base, burning, desert, forest, grassland, highway, ocean, oreField, snowland, tankTrap, wake } from '../scene/sets.mjs';
import { LOOKS } from '../scene/looks.mjs';

const TANK = [36, 23];

export const VEHICLES = {
    gtnk: ['allied', LOOKS.day, { yaw: 34, pitch: 8, fov: 34, fit: [0.02, 0.1, 0.97, 0.87] }, (s) => {
        const { muzzle } = A.grizzly(s.hero);
        grassland(s, { free: TANK, seed: 3, side: 1 });
        flash(s, muzzle, [1, 0, 0], 3.2);
    }],
    fv: ['allied', LOOKS.desert, { yaw: 40, pitch: 8, fov: 34, fit: [0.1, 0.18, 0.97, 0.88] }, (s) => {
        const { muzzle } = A.fightingVehicle(s.hero);
        highway(s, { side: 'sand', trees: 4, width: 36 });
        // one rocket on its way
        const [x, y, z] = muzzle, far = [x + 21, y + 1, z + 6];
        s.effects.push().move(...far).rotZ(0.1).rotY(Math.PI / 2 - 0.24);
        s.effects.lathe(0, 0, [[1.5, -8], [1.5, 3], [0.9, 6], [0.02, 8]], T.whitePlain, { n: 12, open: true });
        s.effects.pop();
        jet(s, [far[0] - 8, far[1] - 0.8, far[2] - 2], [-1, -0.1, -0.24], 1.3, 9);
        smoke(s.effects, [[x + 12, y + 1.4, z + 3, 1.6], [x + 2, y, z + 1, 3], [x - 24, y - 2, z - 1, 5]], { kind: 'white', density: 0.8 });
    }],
    sref: ['allied', LOOKS.dusk, { yaw: 30, pitch: 8, fov: 36, fit: [0.03, 0.06, 0.9, 0.88] }, (s) => {
        const { muzzle } = A.prismTank(s.hero);
        grassland(s, { free: TANK, seed: 5, trees: 5, flowers: 0.2 });
        beam(s, muzzle, [muzzle[0] + 160, muzzle[1] - 20, muzzle[2] + 14], 1.5, { side: ['#ff5ad0', '#ffd45a', '#5affa0'], lamp: 0.5 });
    }],
    rtnk: ['allied', { ...LOOKS.day, haze: { color: '#a8c890', from: 2, to: 14, most: 0.75 } }, { yaw: 32, pitch: 8, fov: 34, fit: [0.02, 0.18, 0.98, 0.88] }, (s) => {
        A.mirage(s.hero, (m, list) => leaves(m, [...list, [-20, 0, 30, 7], [-31, 0, 18, 8], [4, 15, 18, 5], [-8, -12, 28, 5]], { size: 4 }));
        forest(s, { free: [30, 20], count: 20 });
    }],
    tnkd: ['allied', LOOKS.snow, { yaw: -36, pitch: 8, fov: 34, fit: [0.03, 0.12, 0.99, 0.87] }, (s) => {
        A.tankDestroyer(s.hero);
        snowland(s, { free: TANK, trees: 9 });
        const [x, y] = s.place(-70, 60);
        tankTrap(s.stage, x, y, 1.9, 0.4);
        tankTrap(s.stage, ...s.place(-36, 96), 1.9, 1.1);
    }],
    mcv: ['allied', LOOKS.morning, { yaw: 38, pitch: 10, fov: 34, fit: [0.03, 0.07, 0.97, 0.88] }, (s) => {
        A.constructionVehicle(s.hero);
        base(s, { unit: 2, color: '#b4ac98' });
    }],
    ahrv: ['allied', LOOKS.day, { yaw: 40, pitch: 11, fov: 34, fit: [0.03, 0.2, 0.93, 0.89] }, (s) => {
        A.chronoMiner(s.hero, ore);
        grassland(s, { free: TANK, trees: 4, seed: 9, flowers: 0, bare: () => 0.55 });
        oreField(s, { free: [40, 26], seed: 4, count: 30 });
        // it comes out of the gate of its jump
        const gate = [-13, 0, 20], r = 33;
        const rim = (v) => [gate[0], Math.cos(v) * r, gate[2] + Math.sin(v) * r];
        hoop(s, gate, r, '#6cd8ff', { thick: 1.3 });
        hoop(s, [gate[0] + 1, 0, gate[2]], r - 0.3, '#f4feff', { thick: 0.7 });
        for (const [a, b, seed] of [[0.4, 1.3, 3], [1.7, 2.7, 5]]) {
            arc(s, rim(a), rim(b), { r: 0.3, seed, forks: 4, amp: 0.22, lamp: 0.3, color: '#8ce8ff' });
        }
        s.glares.push({ at: rim(1.5), size: 30, color: lightOf('#8ce8ff', 0.4) });
        s.lamps.push({ at: [-10, -34, 40], reach: 90, radius: 4, color: lightOf('#8ce8ff', 1.4) });
    }],
    land: ['allied', LOOKS.day, { yaw: 38, pitch: 12, fov: 34, fit: [0.03, 0.07, 0.97, 0.88] }, (s) => {
        A.hovercraft(s.hero, false);
        ocean(s, { z: 0.4, foam: wake(46, 21, 22), rocks: 4 });
    }],
    htnk: ['soviet', { ...LOOKS.day, clouds: { ...LOOKS.day.clouds, seed: 4 } }, { yaw: -34, pitch: 8, fov: 34, fit: [0.03, 0.1, 0.99, 0.87] }, (s) => {
        R.rhino(s.hero);
        grassland(s, { free: [40, 26], seed: 12, trees: 5, side: -1, flowers: 0.15, bare: (x, y) => (Math.abs(Math.abs(y) - 17) < 7 && x < 20 ? 0.8 : 0) });
        burning(s, -52, 120, 1.8);
    }],
    mtnk: ['soviet', LOOKS.sunset, { yaw: 35, pitch: 7, fov: 40, fit: [0.03, 0.06, 0.98, 0.88] }, (s) => {
        const { muzzles } = R.apocalypse(s.hero);
        desert(s, { free: [46, 32], seed: 6, rocks: 9 });
        burning(s, 62, 150, 1.8, { seed: 3 });
        flash(s, muzzles[1], [1, 0, 0], 4.6, { glare: true });
    }],
    htk: ['soviet', { ...LOOKS.day, clouds: { ...LOOKS.day.clouds, seed: 9, count: 9 } }, { yaw: 34, pitch: 6, fov: 36, fit: [0.08, 0.13, 0.94, 0.88] }, (s) => {
        const { tips } = R.flakTrack(s.hero);
        highway(s, { trees: 5, width: 32, seed: 2 });
        flash(s, tips[0], [0.81, 0, 0.58], 3, { rays: 5 });
        for (const [right, back, up, r] of [[-70, 120, 128, 6], [-34, 190, 168, 5], [44, 200, 160, 6]]) {
            const [x, y] = s.place(right, back);
            smoke(s.stage, [[x, y, up, r], [x + 2, y + 2, up + 3, r * 1.2]], { kind: 'dark', heat: 0.6, seed: right });
        }
    }],
    v3: ['soviet', LOOKS.sunset, { yaw: 30, pitch: 5, fov: 38, fit: [0.03, 0.04, 0.97, 0.88] }, (s) => {
        const { nozzle, back } = R.rocketLauncher(s.hero, { pitch: 0.6 });
        grassland(s, { free: [44, 20], seed: 8, trees: 4, flowers: 0, tones: ['#4c5a34', '#5e6c3a', '#707c40', '#828a48', '#949a52', '#a8a85c'].map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))) });
        jet(s, nozzle, back, 5, 22, { lamp: 1.4 });
        const [x, y, z] = nozzle;
        smoke(s.effects, [[x - 22, y, z - 12, 6], [x - 34, y + 4, z - 14, 10], [x - 56, y - 6, z - 8, 15], [x - 80, y + 8, z + 2, 20]], { kind: 'grey', heat: 0.12, seed: 4 });
    }],
    ttnk: ['soviet', LOOKS.night, { yaw: -36, pitch: 8, fov: 36, fit: [0.05, 0.08, 0.95, 0.88] }, (s) => {
        const { balls } = R.teslaTank(s.hero);
        grassland(s, { free: TANK, seed: 14, trees: 5, flowers: 0.1 });
        arc(s, balls[0], balls[1], { r: 0.26, seed: 3, forks: 4, lamp: 0.6 });
        arc(s, balls[1], [70, -34, 1], { r: 0.26, seed: 7, forks: 4, amp: 0.1, lamp: 0.6 });
        arc(s, balls[0], [62, 26, 1], { r: 0.22, seed: 5, forks: 3, amp: 0.12, lamp: 0.5 });
        sparks(s, [70, -34, 1], 9, { color: '#a8e0ff' });
    }],
    harv: ['soviet', LOOKS.sunset, { yaw: -38, pitch: 10, fov: 34, fit: [0.03, 0.07, 0.97, 0.88] }, (s) => {
        R.warMiner(s.hero, ore);
        desert(s, { free: [40, 28], seed: 9, rocks: 5 });
        oreField(s, { free: [44, 30], seed: 6, count: 34, gems: 0.25 });
    }],
    smcv: ['soviet', LOOKS.storm, { yaw: -40, pitch: 11, fov: 34, fit: [0.02, 0.07, 0.98, 0.88] }, (s) => {
        R.constructionVehicle(s.hero);
        base(s, { unit: 2, color: '#8e8678', seed: 11 });
    }],
    trka: ['soviet', LOOKS.desert, { yaw: -34, pitch: 9, fov: 34, fit: [0.05, 0.06, 0.95, 0.88] }, (s) => {
        R.demolitionTruck(s.hero);
        highway(s, { side: 'sand', trees: 3, seed: 5 });
        for (const [x, z] of [[-24, 40], [-14, 28]]) {
            s.glares.push({ at: [x, -10, z], size: 26, color: lightOf('#9cff3a', 0.35) });
        }
        s.lamps.push({ at: [-20, -22, 42], reach: 70, radius: 3, color: lightOf('#9cff3a', 1.6) });
    }],
};
