import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { TerrainType } from '@/engine/type/TerrainType';
import { GRAVITY, PACE } from '@/engine/view3d/things/proportions';
import { BodyType, type BodyImpact } from '@/engine/vfx/core/BodyPool';
import { ParticleType } from '@/engine/vfx/core/ParticlePool';
import { measureShape, PieceShape } from '@/engine/vfx/core/pieces/PieceShape';
import { Tumbler } from '@/engine/vfx/core/pieces/Tumbler';
import { createPools, type TileSpec } from './fixture';
import { boxCorners, createModel, createPlaces, drumCorners, findBottom } from './pieceFixture';

const STEP = 1 / 60, UP = new THREE.Vector3(0, 1, 0);
const PLANK = createModel('PLANK', boxCorners({ half: [50, 3.2, 10] })), DRUM = createModel('DRUM', drumCorners(15, 22)), WHEEL = createModel('WHEEL', drumCorners(20, 5));
/** Its base is at the height 0. */
const HEAP = createModel('HEAP', boxCorners({ half: [40, 20, 30], at: [0, 20, 0] }));

function createWorld(spec?: (rx: number, ry: number) => TileSpec, capacity = 64) {
    const { places, source } = createPlaces({ PLANK, DRUM, WHEEL, HEAP });
    const pools = createPools(8, spec, capacity, places);
    const run = (seconds: number, each?: () => void) => {
        for (let i = 0; i < seconds * 60; i++) {
            pools.bodies.update(STEP);
            pools.decals.update(STEP);
            pools.bodies.draw(pools.batch);
            pools.batch.begin();
            each?.();
        }
    };
    const createType = (models: string[], options = {}) => new BodyType({ sprite: pools.sprite, palette: 0, radius: 20, weight: 1.5, bounce: 0.3, models, ...options });
    return { ...pools, places, source, run, createType, figure: () => [...source.figures][0] };
}

describe('the shape of a piece', () => {
    test('a plank comes to rest on its broad sides, a box on any of them', () => {
        const { sides, half, radius, centre, roll } = measureShape(PLANK);
        expect(centre.length()).toBeLessThan(0.01);
        expect(half.toArray().map(Math.round)).toEqual([50, 3, 10]);
        expect(radius).toBeCloseTo(Math.hypot(50, 3.2, 10), 0);
        expect(sides.map(({ down, height }) => [Math.abs(Math.round(down.y)), Math.round(height)])).toEqual([[1, 3], [1, 3]]);
        expect(roll).toBeUndefined();
        expect(measureShape(HEAP).sides.map(({ height }) => Math.round(height))).toEqual([20, 20, 30, 30, 40, 40]);
    });

    test('a drum and a wheel roll, but only the wheel falls over', () => {
        const drum = measureShape(DRUM).roll!, wheel = measureShape(WHEEL).roll!;
        expect([Math.abs(drum.axis.z), drum.isWheel]).toEqual([1, false]);
        expect(drum.radius).toBeCloseTo(15, 0);
        expect([Math.abs(wheel.axis.z), wheel.isWheel]).toEqual([1, true]);
        expect(measureShape(WHEEL).sides.map(({ down }) => Math.abs(Math.round(down.z)))).toEqual([1, 1]);
        const heights = measureShape(DRUM).sides.map(({ height }) => Math.round(height));
        expect(heights.slice(-2)).toEqual([22, 22]);
        expect(heights[0]).toBeLessThanOrEqual(15);
    });

    test('a thing without any triangle or thickness does no harm', () => {
        for (const corners of [[], [0, 0, 0, 10, 0, 0, 0, 0, 10]]) {
            const { sides, radius, inertia } = new PieceShape(corners);
            expect(sides.length).toBeGreaterThan(0);
            expect(radius).toBeGreaterThan(0);
            expect(inertia.toArray().every((value) => value > 0 && Number.isFinite(value))).toBe(true);
        }
    });

    test('a blow at one end turns a plank and takes energy from it', () => {
        const tumbler = new Tumbler(measureShape(PLANK)), velocity = new THREE.Vector3(0, -400, 0);
        tumbler.rotate(new THREE.Vector3(0, 0, 1), 0.4);
        tumbler.reach(UP);
        const { inertia } = tumbler.shape;
        const getEnergy = () => {
            const own = tumbler.spin.clone().applyQuaternion(tumbler.turn.clone().conjugate());
            return velocity.lengthSq() + inertia.x * own.x ** 2 + inertia.y * own.y ** 2 + inertia.z * own.z ** 2;
        };
        const before = getEnergy();
        expect(tumbler.strike(velocity, UP, 0.3, 0.5)).toBeCloseTo(400, 0);
        // It hit the ground with its lower end, on the side of −x, so that the other end goes on down.
        expect(tumbler.spin.z).toBeLessThan(-1);
        expect(getEnergy()).toBeLessThan(before);
    });
});

describe('loose pieces in the 3D view', () => {
    test('a plank falls as fast as real things do, tumbles and comes to rest flat on the ground', () => {
        const world = createWorld(), { bodies, decals, source, run, createType, figure } = world;
        bodies.spawn(createType(['PLANK']), 1000, 300, 1000, 0, 0, 0);
        const start = bodies.pieceOf(0)!.tumbler.turn.clone();
        run(0.5);
        expect(300 - (bodies as any).y[0]).toBeCloseTo(GRAVITY / 8, -1);
        expect(bodies.pieceOf(0)!.tumbler.turn.angleTo(start)).toBeGreaterThan(0.2);
        let deepest = Infinity;
        run(12, () => (deepest = Math.min(deepest, findBottom(figure()))));
        expect([bodies.count, decals.count, source.figures.size]).toEqual([0, 1, 1]);
        // Never far below the ground, and in the end on one of its broad sides.
        expect(deepest).toBeGreaterThan(-9);
        const up = UP.clone().applyQuaternion(figure().turn);
        expect(Math.abs(up.y)).toBeGreaterThan(0.99);
        expect(Math.abs(findBottom(figure()))).toBeLessThan(2);
    });

    test('lies on a slope as steep as the slope is', () => {
        // The back and the right corner are up: the ground falls towards larger z.
        const { decals, sprite, ground, figure, createType, run } = createWorld((_rx, ry) => (ry === 2 ? { rampType: 4 } : ry < 2 ? { z: 1 } : {}));
        const x = 700, z = 2.5 * 256;
        decals.add({ sprite, image: 0, palette: 0, x, y: ground.groundY(x, z), z, loose: createType(['PLANK']) });
        run(1);
        const slope = { x: 0, y: 0 };
        ground.slope(x, z, slope);
        const normal = new THREE.Vector3(-slope.x, 1, -slope.y).normalize();
        expect(normal.y).toBeLessThan(0.98);
        const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((axis) => Math.abs(new THREE.Vector3(...(axis as [number, number, number])).applyQuaternion(figure().turn).dot(normal)));
        expect(Math.max(...axes)).toBeGreaterThan(0.995);
    });

    test('a drum rolls down a slope and turns by the way it goes', () => {
        const { bodies, figure, createType, run } = createWorld((_rx, ry) => (ry === 2 ? { rampType: 4 } : ry < 2 ? { z: 1 } : {}));
        const type = createType(['DRUM'], { rest: 60 });
        bodies.spawn(type, 700, 120, 2.2 * 256, 0, 0, 0);
        const { tumbler } = bodies.pieceOf(0)!;
        tumbler.turn.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0));
        tumbler.spin.set(0, 0, 0);
        run(3);
        expect(figure().place.z).toBeGreaterThan(3 * 256);
        // Around the axis that lies across the way.
        expect(Math.abs(new THREE.Vector3(0, 0, 1).applyQuaternion(figure().turn).x)).toBeGreaterThan(0.8);
    });

    test('each contact is softer than the one before, and is told as loud as it used to be', () => {
        const { bodies, run, createType } = createWorld();
        const speeds: number[] = [];
        bodies.spawn(createType(['HEAP'], { onImpact: ({ speed }: BodyImpact) => speeds.push(speed) }), 1000, 400, 1000, 0, 0, 0);
        run(10);
        const fall = Math.sqrt(2 * GRAVITY * 380) / PACE;
        expect(speeds[0]).toBeGreaterThan(fall * 0.6);
        expect(speeds[0]).toBeLessThan(fall * 1.5);
        expect(speeds.at(-1)!).toBeLessThan(speeds[0] * 0.5);
    });

    test('goes into the ground when its time is over and leaves nothing behind', () => {
        const { decals, sprite, source, figure, createType, run } = createWorld();
        decals.add({ sprite, image: 0, palette: 0, x: 1000, y: 0, z: 1000, loose: createType(['PLANK']), seconds: 8 });
        run(1);
        const { y } = figure().place;
        run(5);
        expect(figure().place.y).toBeLessThan(y);
        run(3);
        expect([decals.count, source.figures.size]).toEqual([0, 0]);
    });

    test('keeps its model from the air to the ground and back into the air', () => {
        const { bodies, decals, source, figure, createType, run } = createWorld();
        bodies.spawn(createType(['PLANK'], { rest: 0.2 }), 1000, 60, 1000, 0, 0, 0);
        run(6);
        const lying = figure();
        expect([bodies.count, decals.count]).toEqual([0, 1]);
        bodies.blast(960, 0, 1000, 400, 700);
        run(0.2);
        expect([bodies.count, decals.count, source.figures.size]).toEqual([1, 0, 1]);
        expect(figure()).toBe(lying);
        expect(lying.place.y).toBeGreaterThan(5);
    });

    test('heaps stand on the ground as they were built, unless they have fallen over', () => {
        const { decals, sprite, source, run } = createWorld();
        for (const [x, isFallen] of [[600, false], [1400, true]] as const) {
            decals.add({ sprite, image: 0, palette: 0, x, y: 0, z: 1000, models: ['HEAP'], isFallen, turn: 0.5 });
        }
        run(1);
        const [standing, fallen] = [...source.figures].sort((a, b) => a.place.x - b.place.x);
        expect(UP.clone().applyQuaternion(standing.turn).y).toBeCloseTo(1, 4);
        expect([standing.place.x, standing.place.z]).toEqual([600, 1000]);
        for (const figure of [standing, fallen]) {
            expect(findBottom(figure)).toBeLessThan(0.5);
            // What has fallen over presses itself into the grass.
            expect(findBottom(figure)).toBeGreaterThan(figure === fallen ? -9 : -0.5);
        }
    });

    test('grass stays down below what lies there for long, along its whole length', () => {
        const { decals, sprite, source, figure, createType, run } = createWorld();
        decals.add({ sprite, image: 0, palette: 0, x: 1000, y: 0, z: 1000, loose: createType(['PLANK']) });
        const first = source.pressed.length;
        run(6);
        expect(first).toBe(1);
        expect(source.pressed.length).toBeGreaterThan(3);
        const { angle, halfLength, halfWidth } = source.pressed.at(-1)!, along = new THREE.Vector3(1, 0, 0).applyQuaternion(figure().turn);
        expect([halfLength > 50, halfWidth < 20]).toEqual([true, true]);
        expect(Math.abs(Math.cos(angle) * along.x - Math.sin(angle) * along.z)).toBeCloseTo(1, 3);
    });

    test('snow and water gather on it slowly while it lies there, and go again', () => {
        const { decals, sprite, source, source: { climate }, figure, createType, run } = createWorld();
        // Snow lies all around it, but not on what has just come down.
        climate.snow = 0.9;
        decals.add({ sprite, image: 0, palette: 0, x: 1000, y: 0, z: 1000, loose: createType(['PLANK']), seconds: 900 });
        run(2);
        expect(figure().snow).toBe(0);
        climate.snowfall = 1;
        run(40);
        const early = figure().snow;
        expect(early).toBeGreaterThan(0.2);
        expect(early).toBeLessThan(0.5);
        run(100);
        const { snow } = figure();
        expect(snow).toBeGreaterThan(0.95);
        climate.snowfall = 0;
        climate.rain = 1;
        run(20);
        expect(figure().wet).toBeGreaterThan(0.9);
        expect(figure().snow).toBeLessThan(snow);
        expect(figure().snow).toBeGreaterThan(0.3);
        run(60);
        expect(figure().snow).toBe(0);
    });

    test('pictures come back with the classic view, and the models with the 3D view', () => {
        const { bodies, decals, sprite, places, source, createType, run } = createWorld();
        const type = createType(['PLANK', 'DRUM'], { rest: 60 });
        const drawn = () => (decals as any).batch.count;
        bodies.spawn(type, 1000, 20, 1000, 0, 0, 0);
        const slot = decals.add({ sprite, image: 0, palette: 0, x: 600, y: 0, z: 600, loose: type });
        run(0.5);
        expect([source.figures.size, !!decals.pieceOf(slot), !!bodies.pieceOf(0)]).toEqual([2, true, true]);
        places.source = undefined;
        source.figures.clear();
        run(0.5);
        expect([source.figures.size, !!decals.pieceOf(slot), !!bodies.pieceOf(0)]).toEqual([0, false, false]);
        expect(drawn()).toBeGreaterThan(0);
        places.source = source;
        run(0.5);
        expect([source.figures.size, !!decals.pieceOf(slot), !!bodies.pieceOf(0)]).toEqual([2, true, true]);
    });

    test('there are never more figures than pieces, however many are thrown', () => {
        const { bodies, decals, source, createType, run } = createWorld(undefined, 24);
        const types = [createType(['PLANK', 'DRUM', 'WHEEL']), createType(['DRUM'], { after: 'vanish' as const, rest: 0.5 }), createType(['HEAP'], { rest: 0.1 })];
        for (let n = 0; n < 160; n++) {
            bodies.spawn(types[n % 3], 700 + (n % 7) * 90, 30, 700 + (n % 5) * 110, ((n % 3) - 1) * 200, 200, ((n % 4) - 1.5) * 150);
            if (n % 20 === 0) {
                bodies.blast(900, 0, 900, 300, 600);
            }
            run(0.1, () => expect(source.figures.size).toBeLessThanOrEqual(bodies.count + decals.count));
        }
        bodies.clear();
        for (let slot = 0; slot < 24; slot++) {
            decals.remove(slot);
        }
        expect(source.figures.size).toBe(0);
    });

    test('goes under in a lake, turning slowly', () => {
        const { bodies, source, figure, createType, run } = createWorld(() => ({ terrainType: TerrainType.Water }));
        bodies.spawn(createType(['PLANK']), 1000, 200, 1000, 0, 0, 0);
        run(1.4);
        expect(source.figures.size).toBe(1);
        const { y } = figure().place;
        run(0.5);
        expect(figure().place.y).toBeLessThan(y);
        run(3);
        expect([bodies.count, source.figures.size]).toEqual([0, 0]);
    });
});

describe('heavy particles', () => {
    test('take the same way as before with the real gravity, only in more time', () => {
        const { particles, sprite } = createPools(8);
        const type = new ParticleType({ sprite, palettes: [0], life: [9, 9], gravity: 1500 });
        expect(type.pace).toBeCloseTo(PACE, 5);
        particles.spawn(type, 1000, 0, 1000, 0, 500, 0);
        let highest = 0, seconds = 0;
        for (; (particles as any).y[0] >= 0 && seconds < 5; seconds += STEP) {
            particles.update(STEP);
            highest = Math.max(highest, (particles as any).y[0]);
        }
        expect(highest).toBeCloseTo(500 ** 2 / 3000, -1);
        expect(seconds).toBeCloseTo((2 * 500) / 1500 / PACE, 1);
        expect(new ParticleType({ sprite, palettes: [0], life: [1, 1], gravity: 200 }).pace).toBe(1);
    });
});
