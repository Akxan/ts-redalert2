import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { TerrainType } from '@/engine/type/TerrainType';
import { BoulderBreak } from '@/engine/vfx/breach/BoulderBreak';
import type { Shock } from '@/engine/vfx/breach/fall/RockFall';
import { RockSort } from '@/engine/vfx/breach/fall/breakBoulder';
import { RockScars } from '@/engine/vfx/breach/shots/RockScars';
import { meetTriangles, RockTargets, shownWalls } from '@/engine/vfx/breach/shots/RockTargets';
import type { RockShot } from '@/engine/vfx/core/VfxSignals';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { HitFinder } from '@/engine/vfx/combat/HitFinder';
import { HitMaterial } from '@/engine/vfx/combat/ImpactFx';
import { PoseTexture } from '@/engine/view3d/model/PoseTexture';
import { BreachCause } from '@/game/breach/groundTypes';
import { TerrainBreachEvent } from '@/game/event/TerrainBreachEvent';
import { createPools } from './fixture';
import { expectNoErrors } from './wreckFixture';
const TILE = 256, EDGE = 8;
/** High ground ends at a line, and a boulder lies on the low ground before it. */
function createRocks(surfaces?: unknown) {
    const pools = createPools(16, (_rx, ry) => (ry < EDGE ? { z: 4 } : {})), boulder = { isBuilding: () => false, isOverlay: () => true, rules: { isARock: true } } as any;
    pools.place(boulder, [[4, 12]], true);
    const map = { tiles: pools.map.tiles, getObjectsOnTile: pools.map.tileOccupation.getObjectsOnTile };
    return { ...pools, boulder, targets: new RockTargets({ game: { map } } as any, pools.ground, new VfxRandom(7), surfaces as any) };
}
const at = (rx: number, ry: number, y = 0) => ({ x: (rx + 0.5) * TILE, y, z: (ry + 0.5) * TILE });
beforeEach(() => { expectNoErrors(); });
afterEach(() => { shownWalls.owner = undefined; expectNoErrors(); });
describe('bullets that hit rock', () => {
    test('hit the side of a boulder that looks at the shooter, above the ground', () => {
        const { targets } = createRocks();
        for (let i = 0; i < 40; i++) {
            const spot = targets.find({ at: at(4, 12), dx: 1, dz: 0, fromAbove: false, isBullet: true })!;
            expect(spot).toMatchObject({ rx: 4, ry: 12 });
            expect(spot.x).toBeLessThan(4.5 * TILE);
            expect(spot.nx).toBeLessThan(-0.7);
            expect(spot.y).toBeGreaterThan(10);
        }
    });
    test('hit the model itself where there is one, and the place moves along with it', () => {
        let x = 1000;
        const surfaces = { getFigure: () => ({}), find: () => ({ x, y: 40, z: 3000, outX: 0, outY: 0, outZ: 1, point: {} }), show: () => ({ x, y: 40, z: 3000, outX: 0, outY: 0, outZ: 1 }) };
        const spot = createRocks(surfaces).targets.find({ at: at(4, 12), dx: 0, dz: -1, fromAbove: false, isBullet: true })!;
        expect(spot).toMatchObject({ x: 1000, y: 40, z: 3000, nz: 1 });
        x = 1030;
        expect(spot.locate!()!.x).toBe(1030);
    });
    test('hit the wall behind the place they are fired at, but only those that fly towards it', () => {
        const { targets, ground } = createRocks(), foot = at(6, EDGE), low = ground.groundY(foot.x, foot.z);
        const spot = targets.find({ at: { ...foot, y: low }, dx: 0, dz: -1, fromAbove: false, isBullet: true })!;
        expect(spot).toMatchObject({ rx: 6, ry: EDGE - 1, nx: 0, nz: 1 });
        expect(spot.z).toBeCloseTo(EDGE * TILE);
        expect(spot.y).toBeGreaterThan(low);
        expect(targets.find({ at: { ...foot, y: low }, dx: 0, dz: 1, fromAbove: false, isBullet: true })).toBeUndefined();
        expect(targets.find({ at: { ...foot, y: low }, dx: 0, dz: -1, fromAbove: false, isBullet: false })).toBeUndefined();
        expect(targets.find({ at: at(6, 13), dx: 0, dz: -1, fromAbove: false, isBullet: true })).toBeUndefined();
    });
    test('lie on the rock that is shown, not on the line of the cells', () => {
        const { targets } = createRocks();
        shownWalls.owner = { meet: (cell, _outX, outZ) => (expect([cell, outZ]).toEqual([6 + (EDGE - 1) * 16, 1]), { distance: TILE - 40, nx: 0, ny: 0.3, nz: 0.95 }) };
        expect(targets.find({ at: at(6, EDGE), dx: 0, dz: -1, fromAbove: false, isBullet: true })!.z).toBeCloseTo(EDGE * TILE + 40);
    });
    test('chip it, while a shell goes off right at it', () => {
        const { targets, ground } = createRocks(), hits = new HitFinder(ground, new VfxRandom(3), { findAt: () => [] } as any, undefined, undefined, targets);
        const flight = { at: at(4, 12), dx: 1, dz: 0, fromAbove: false }, bullet = hits.find({ ...flight, isBullet: true }), shell = hits.find(flight);
        expect(bullet).toMatchObject({ material: HitMaterial.Stone, rock: { rx: 4, ry: 12 } });
        expect(shell.material).toBe(HitMaterial.Ground);
        expect(shell.rock).toBeUndefined();
        expect(shell.x).toBeLessThan(4.5 * TILE);
        expect(hits.find({ ...flight, at: at(9, 13), isBullet: true }).rock).toBeUndefined();
    });
    test('meet the nearest triangle from outside', () => {
        const wall = (z: number) => [0, 0, z, 10, 0, z, 0, 10, z], positions = new Float32Array([...wall(0), ...wall(5)]), indices = new Uint16Array([0, 1, 2, 3, 4, 5]);
        const way = { x: 2, y: 2, z: 20, dx: 0, dy: 0, dz: -1 };
        expect(meetTriangles(positions, indices, 0, 6, way)).toEqual({ distance: 15, nx: 0, ny: 0, nz: 1 });
        expect(meetTriangles(positions, indices, 0, 3, way)!.distance).toBe(20);
        expect(meetTriangles(positions, indices, 0, 6, { ...way, x: 8, y: 8 })).toBeUndefined();
        expect(meetTriangles(positions, indices, 0, 6, { ...way, z: -5, dz: 1 })).toBeUndefined();
    });
});
describe('the scars of bullets', () => {
    const createScars = () => {
        const group = new THREE.Group(), scars = new RockScars({ group, uniforms: { uClimate: { value: 0 }, uPixel3: { value: 1 } } } as any), { geometry } = group.children[0] as THREE.Mesh;
        return { group, scars, geometry, places: geometry.attributes.aPlace.array };
    };
    const shot = (rx: number, more: Partial<RockShot> = {}): RockShot => ({ x: rx * TILE, y: 50, z: 100, nx: 0, ny: 0, nz: 1, rx, ry: 0, ...more });
    test('lie flat on the rock, right where the bullet hit', () => {
        const { scars, places, geometry } = createScars();
        scars.add(shot(3), RockSort.Cliff, 0.5, 0.3, 0.6);
        expect(geometry.drawRange.count).toBe(6);
        const corners = [0, 1, 2, 3].map((i) => [...places.slice(i * 3, i * 3 + 3)]), middle = (axis: number) => corners.reduce((sum, corner) => sum + corner[axis], 0) / 4;
        expect(middle(0)).toBeCloseTo(3 * TILE, 2);
        expect(middle(1)).toBeCloseTo(50, 2);
        corners.forEach(([x, y, z]) => {
            expect(z).toBeGreaterThan(100);
            expect(z).toBeLessThan(103);
            expect(Math.hypot(x - 3 * TILE, y - 50)).toBeLessThan(20);
        });
    });
    test('go with the rock that breaks, and only with that one', () => {
        const { scars } = createScars();
        [3, 3, 4].forEach((rx) => scars.add(shot(rx), RockSort.Cliff, 0, 0, 0));
        scars.remove((rx) => rx === 3);
        expect(scars.count).toBe(1);
    });
    test('stay on a piece of a boulder that moves, and vanish with it', () => {
        const { scars, places } = createScars();
        let place: { x: number; y: number; z: number; outX: number; outY: number; outZ: number } | undefined = { x: 768, y: 50, z: 100, outX: 0, outY: 0, outZ: 1 };
        scars.add(shot(3, { locate: () => place }), RockSort.Greystone, 0, 0, 0);
        const before = places[0];
        place = { ...place, x: 778 };
        scars.follow(() => false);
        expect(places[0]).toBe(before);
        scars.follow(() => true);
        expect(places[0]).toBeCloseTo(before + 10, 3);
        place = undefined;
        scars.follow(() => true);
        expect(scars.count).toBe(0);
    });
    test('are never more than there is room for', () => {
        const { scars, geometry } = createScars();
        for (let i = 0; i < 900; i++) {
            scars.add(shot(i % 50), RockSort.Cliff, 0, 0, 0);
        }
        expect(scars.count).toBe(320);
        expect(geometry.drawRange.count).toBe(320 * 6);
    });
});
describe('a shell that breaks a rock', () => {
    /** What flies when a rock breaks: how fast, how much dust, how loud. */
    const shatter = (power: number) => {
        const thrown: Shock[] = [], sizes: number[] = [];
        let jets = 0;
        const scene = {
            ctx: { ground: { groundY: () => 0 }, random: new VfxRandom(5) }, detail: { coarse: 1 }, isRevealed: () => true, note: (_kind: string, _x: number, _y: number, _z: number, size: number) => sizes.push(size),
            clean: () => { }, lines: { remove: () => { } }, blasts: { find: () => undefined }, hits: { scatter: () => { } }, dust: { burst: () => jets++, puff: () => { } },
            fall: { throwOut: (_places: number[], shock: Shock) => thrown.push(shock) },
        };
        const tile = { rx: 3, ry: 3, z: 0 } as any, before = { z: 0, rampType: 0, terrainType: TerrainType.Rock1 };
        new BoulderBreak(scene as any).shatter(new TerrainBreachEvent(BreachCause.Rock, [{ tile, before, after: { ...before, terrainType: TerrainType.Dirt } }] as any, tile, { x: 0, y: 0 }, { x: 0, y: -1 }, power, 0));
        return { speed: thrown[0]?.speed, jets, loud: sizes[0] };
    };
    test('throws it the farther and tears it the finer the stronger it is', () => {
        const [tank, rocket, bomb] = [60, 250, 450].map(shatter);
        expect(tank.speed).toBeLessThan(150);
        expect(rocket.speed).toBeGreaterThan(3 * tank.speed);
        expect(bomb.speed).toBeGreaterThan(1.5 * rocket.speed);
        expect(rocket.jets).toBeGreaterThan(tank.jets);
        expect(bomb.loud).toBeGreaterThan(tank.loud);
    });
    test('leaves only grit where the greatest bomb went off', () => {
        const { speed, jets } = shatter(20000);
        expect(speed).toBeUndefined();
        expect(jets).toBeGreaterThan(10);
    });
});
describe('the pieces of a cracked boulder', () => {
    test('are handed over even if the frame in which they moved was never drawn', () => {
        const poses = new PoseTexture(), { value: texture } = poses.uniform, draw = () => { texture.onUpdate?.(texture as any); texture.clearUpdateRanges(); };
        const first = poses.allocate(300), rows = () => texture.updateRanges.map(({ start }) => start / (256 * 12));
        poses.flush();
        draw();
        poses.write(first, new Float32Array(12));
        poses.flush();
        poses.write(first + 256, new Float32Array(12));
        poses.flush();
        expect(rows().sort()).toEqual([0, 1]);
        draw();
        poses.write(first + 256, new Float32Array(12));
        poses.flush();
        expect(rows()).toEqual([1]);
    });
});
