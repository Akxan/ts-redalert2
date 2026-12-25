import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import * as THREE from 'three';
import { Trail } from '@/engine/vfx/combat/FlightFx';
import type { ParticleType } from '@/engine/vfx/core/ParticlePool';
import { BatchMode } from '@/engine/vfx/core/SpriteBatch';
import { viewFrame } from '@/engine/vfx/core/ViewFrame';
import { createCombat } from './combatFixture';
import { createMachine, FakeModels } from './pieceFixture';

afterEach(() => {
    viewFrame.isSolid = false;
});
const HEIGHT = 200;
/** World units per second. */
const SPEED = 900;
const EXHAUST = -80;

/** A rocket whose nozzle is a point of its model, unlike a bare one. */
const createRocket = (hasNozzle: boolean) => createMachine('ROCKET', [['body', undefined, [0, 0, 0], { half: [30, 5, 5] }]],
    hasNozzle ? { points: { exhaust: { part: 0, at: [[EXHAUST, 0, 0]] } } } : {});

interface Puff {
    type: ParticleType;
    at: [number, number, number];
    speed: [number, number, number];
}
/** Lets something fly along x for a while, and writes down what it leaves. */
function fly(trail: Trail, { isSolid = true, hasNozzle = false, angle = 0, seconds = 0.4 } = {}) {
    viewFrame.isSolid = isSolid;
    const { ctx, combat, advance } = createCombat();
    const owner = {}, place = new THREE.Vector3(700, HEIGHT, 1024);
    const models = new FakeModels({ ROCKET: createRocket(hasNozzle) }), figure = models.make('ROCKET')!;
    figure.face(angle);
    if (isSolid) {
        ctx.models.source = models;
        models.placed.set(owner, figure);
    }
    const spawned: Puff[] = [], aimed: (Puff & { aim: [number, number, number]; size: number })[] = [];
    const { particles } = ctx, { spawn, spawnAimed } = particles;
    spyOn(particles, 'spawn').mockImplementation((type, x, y, z, vx = 0, vy = 0, vz = 0, ...rest) => {
        spawned.push({ type, at: [x, y, z], speed: [vx, vy, vz] });
        return spawn.call(particles, type, x, y, z, vx, vy, vz, ...rest);
    });
    spyOn(particles, 'spawnAimed').mockImplementation((type, x, y, z, aimX, aimY, aimZ, vx, vy, vz, size = 1, life = 1) => {
        aimed.push({ type, at: [x, y, z], speed: [vx, vy, vz], aim: [aimX, aimY, aimZ], size });
        return spawnAimed.call(particles, type, x, y, z, aimX, aimY, aimZ, vx, vy, vz, size, life);
    });
    combat.flight.follow(trail, (target) => {
        Object.assign(target, { x: place.x, y: place.y, z: place.z });
        return true;
    }, owner);
    const frames = Math.round(seconds / 0.02);
    for (let i = 0; i < frames; i++) {
        place.x += SPEED * 0.02;
        figure.place.copy(place);
        figure.pose.compute();
        advance(0.02);
    }
    return { place, aimed, spawned, lights: spawned.filter(({ type }) => type.mode === BatchMode.Light), types: combat.flight['types'] };
}

describe('what flies in the 3D view', () => {
    test('a rocket carries its fire and its light at the nozzle of its model', () => {
        const { place, aimed, lights, types } = fly(Trail.Rocket, { hasNozzle: true });
        expect(aimed.length).toBeGreaterThan(10);
        const { type, at, aim, speed } = aimed.at(-1)!;
        expect(type).toBe(types.rocketFire);
        // It moves on once before it is drawn, and is then exactly where the nozzle is.
        expect(at[0] + speed[0] * 0.02).toBeCloseTo(place.x + EXHAUST, 0);
        expect(at[1] + speed[1] * 0.02).toBeCloseTo(HEIGHT, 0);
        expect(aim[0]).toBeCloseTo(-1, 3);
        expect(speed[0]).toBeCloseTo(SPEED, -1);
        expect(lights.at(-1)!.at[0]).toBeCloseTo(place.x + EXHAUST, 0);
    });

    test('the fire follows the model, not the way: a rocket turns slowly', () => {
        const { aimed } = fly(Trail.Rocket, { hasNozzle: true, angle: Math.PI / 6 }), [x, y, z] = aimed.at(-1)!.aim;
        expect(x).toBeCloseTo(-Math.cos(Math.PI / 6), 2);
        expect(y).toBeCloseTo(0, 2);
        expect(Math.abs(z)).toBeCloseTo(0.5, 2);
    });

    test('without such a point the tail is behind the middle, against the way', () => {
        const { place, aimed } = fly(Trail.Rocket), { at, speed, aim } = aimed.at(-1)!;
        expect(at[0] + speed[0] * 0.02).toBeCloseTo(place.x - 34, 0);
        expect(aim[0]).toBeCloseTo(-1, 3);
    });

    test('there is one flame at a time, and it is gone with the rocket', () => {
        const { aimed, types } = fly(Trail.Rocket, { seconds: 0.2 });
        expect(aimed).toHaveLength(10);
        expect(types.rocketFire.lifeMax).toBeLessThan(0.05);
    });

    test('a shell draws a line of light that grows out of the barrel', () => {
        const { aimed, lights, types } = fly(Trail.Shell);
        expect(new Set(aimed.map(({ type }) => type))).toEqual(new Set([types.shellTrace]));
        const sizes = aimed.map(({ size }) => size);
        expect(sizes[0]).toBeLessThan(0.3);
        expect(sizes.at(-1)).toBe(1);
        expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
        // It points ahead.
        expect(aimed.at(-1)!.aim[0]).toBeCloseTo(1, 3);
        expect(lights.length).toBe(aimed.length);
    });

    test('a torpedo neither burns nor shines', () => {
        const { aimed, lights, spawned } = fly(Trail.Torpedo);
        expect(aimed).toHaveLength(0);
        expect(lights).toHaveLength(0);
        expect(spawned.length).toBeGreaterThan(3);
    });

    test('the classic view keeps its puffs of fire and needs no lamp', () => {
        const { aimed, lights, spawned, types } = fly(Trail.Rocket, { isSolid: false });
        expect(aimed).toHaveLength(0);
        expect(lights).toHaveLength(0);
        expect(spawned.some(({ type }) => type === types.exhaust)).toBe(true);
    });
});

describe('light of what is lit anew with every frame', () => {
    test('does not fade, unlike that of a blast', () => {
        const { ctx } = createCombat(), types: ParticleType[] = [];
        spyOn(ctx.particles, 'spawn').mockImplementation((type) => void types.push(type));
        ctx.kit.flash(0, 0, 0, 200, 'fire', 0.02, 0.75, true);
        ctx.kit.flash(0, 0, 0, 200, 'fire', 0.5, 0.75);
        ctx.kit.flash(0, 0, 0, 200, 'fire', 0.02, 0.75, true);
        const [steady, fading, again] = types;
        expect(steady).not.toBe(fading);
        expect(again).toBe(steady);
        expect(new Set(steady.coverage)).toEqual(new Set([0.75]));
        expect(fading.coverage.at(-1)).toBe(0);
    });
});
