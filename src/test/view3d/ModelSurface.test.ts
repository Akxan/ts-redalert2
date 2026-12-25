import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { getSurface, ModelSurface, type ModelSpot, type Patch, type PictureFrame } from '@/engine/view3d/model/ModelSurface';
import { Pose } from '@/engine/view3d/model/Pose';
import { createMachine } from '../vfx/pieceFixture';

/** A hull with links of a track on its right side, a turret on it and its barrel. It looks along +x. */
const tank = createMachine('TANK', [
    ['body', undefined, [0, 0, 0], { half: [100, 25, 50], at: [0, 30, 0] }],
    ['turret', 'body', [0, 55, 0], { half: [40, 15, 30], at: [0, 15, 0] }],
    ['barrel', 'turret', [40, 15, 0], { half: [60, 4, 4], at: [60, 0, 0] }],
    ['link0', 'body', [0, 0, 55], { half: [90, 10, 5], at: [0, 15, 0] }],
    ['link1', 'body', [0, 0, 55], { half: [90, 10, 5], at: [0, 15, 0] }],
], {
    anims: { trackR: { kind: 'tread', parts: [3, 4], way: 8 } },
    points: { muzzle: { part: 2, at: [[120, 0, 0]] } },
    states: { damaged: [0, 36] },
});
const surface = new ModelSurface(tank, '', false);
const DOWN = { x: 0, y: -1, z: 0 };
const createPose = (move: (pose: Pose) => void) => {
    const pose = new Pose(tank.def);
    move(pose);
    pose.compute();
    return pose.matrices;
};
const round = ({ x, y, z }: { x: number; y: number; z: number }) => [x, y, z].map((value) => Math.round(value) + 0);

describe('a shot at a model', () => {
    test('hits the side that it comes from', () => {
        const front = surface.cast({ x: 500, y: 30, z: 10 }, { x: -1, y: 0, z: 0 })!, roof = surface.cast({ x: -20, y: 500, z: 0 }, DOWN)!;
        expect([front.piece, ...round(front), front.nx, front.ny, front.nz]).toEqual([0, 100, 30, 10, 1, 0, 0]);
        expect([roof.piece, ...round(roof), roof.nx, roof.ny, roof.nz]).toEqual([1, -20, 85, 0, 0, 1, 0]);
        expect(surface.cast({ x: 500, y: 30, z: 80 }, { x: -1, y: 0, z: 0 })).toBeUndefined();
    });

    test('finds a part where it is now, and that place moves with it', () => {
        const matrices = createPose((pose) => pose.turn(1, 0, 1, 0, Math.PI / 2));
        // The barrel points along -z.
        const spot = surface.cast({ x: 0, y: 500, z: -100 }, DOWN, { matrices })!, place = { x: 0, y: 0, z: 0 }, out = { x: 0, y: 0, z: 0 };
        expect([spot.piece, ...round(spot)]).toEqual([2, 100, 74, 0]);
        surface.follow(spot, matrices, place);
        surface.turn(spot, matrices, out);
        expect([round(place), round(out)]).toEqual([[0, 74, -100], [0, 1, 0]]);
        surface.follow(spot, createPose(() => { }), place);
        expect(round(place)).toEqual([100, 74, 0]);
    });

    test('goes through what is not shown or not asked for, and ends after its reach', () => {
        const from = { x: 0, y: 500, z: 0 }, matrices = createPose((pose) => pose.show(1, false));
        expect(surface.cast(from, DOWN, { matrices })!.y).toBeCloseTo(55, 0);
        expect(surface.cast(from, DOWN, { isSolid: (part) => part === 0 })!.y).toBeCloseTo(55, 0);
        expect(surface.cast(from, DOWN, { reach: 400 })).toBeUndefined();
        expect(surface.cast(from, DOWN, { reach: 420 })!.piece).toBe(1);
    });

    test('that hits a link of the track leaves its mark on the hull: the link is not always there', () => {
        const spot = surface.cast({ x: 0, y: 15, z: 500 }, { x: 0, y: 0, z: -1 })!;
        expect([spot.piece, ...round(spot)]).toEqual([0, 0, 15, 60]);
        expect([0, 1, 2, 3, 4].map((part) => surface.isFirm(part))).toEqual([true, true, true, false, false]);
    });

    test('takes its direction from the surface around it and not from an edge', () => {
        const spot = surface.cast({ x: 500, y: 30, z: 10 }, { x: -1, y: 0, z: 0 })!;
        const { nx, ny } = surface.smooth({ ...spot, nx: 0.6, ny: 0.8 }, { x: -1, y: 0, z: 0 }, 13);
        expect(nx).toBeGreaterThan(0.99);
        expect(Math.abs(ny)).toBeLessThan(0.02);
        // Nothing around it looks towards such a shot.
        expect(surface.smooth({ ...spot, nx: 0.6, ny: 0.8 }, { x: 1, y: 0, z: 0 }, 13)).toMatchObject({ nx: 0.6, ny: 0.8 });
    });
});

test('its bulk ends where the hull ends and not at the tip of the barrel, points are found where they were built', () => {
    expect(surface.bulk.map(round)).toEqual([[-100, 5, -50], [100, 85, 60]]);
    expect(round(surface.locate('muzzle')!)).toEqual([160, 70, 0]);
    expect(surface.locate('hatch')).toBeUndefined();
});

test('every state of a model has a surface of its own', () => {
    expect(getSurface(tank, '')).toBe(getSurface(tank, 'ruin'));
    const damaged = getSurface(tank, 'damaged');
    expect(damaged).toBe(getSurface(tank, 'damaged'));
    expect(damaged).not.toBe(getSurface(tank, ''));
    expect(getSurface(tank, '', true)).not.toBe(getSurface(tank, ''));
});

describe('a picture on a model', () => {
    const findArea = ({ places, indices }: Patch) => {
        const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], triangle = new THREE.Triangle(a, b, c);
        let area = 0;
        for (let i = 0; i < indices.length; i += 3) {
            [a, b, c].forEach((corner, k) => corner.fromArray(places, indices[i + k] * 3));
            area += triangle.getArea();
        }
        return area;
    };
    const FRONT: PictureFrame = { right: { x: 0, y: 0, z: -1 }, up: { x: 0, y: 1, z: 0 }, halfWidth: 20, halfHeight: 10, depth: 9 };
    const front = (z: number): ModelSpot => ({ ...surface.cast({ x: 500, y: 30, z }, { x: -1, y: 0, z: 0 })! });

    test('covers what lies below it and nothing else', () => {
        const patch = surface.cut(front(0), FRONT)!;
        expect(findArea(patch)).toBeCloseTo(800, -1);
        expect(new Set(patch.pieces)).toEqual(new Set([0]));
        expect(Math.min(...patch.shares)).toBeWithin(0, 0.001);
        expect(Math.max(...patch.shares)).toBeWithin(0.999, 1.0001);
        expect(patch.count).toBe(patch.pieces.length);
        expect(Math.max(...patch.indices)).toBeLessThan(patch.count);
    });

    test('stops at the edge', () => {
        // Five units are left up to the edge.
        const patch = surface.cut(front(45), FRONT)!;
        expect(findArea(patch)).toBeCloseTo(500, -1);
    });

    test('does not get onto something that lies deeper', () => {
        const roof = surface.cast({ x: 35, y: 500, z: 0 }, DOWN)!, frame: PictureFrame = { right: { x: 0, y: 0, z: 1 }, up: { x: 1, y: 0, z: 0 }, halfWidth: 10, halfHeight: 10, depth: 9 };
        // The roof of the turret ends after five units, the barrel in front of it is eleven units lower.
        expect(findArea(surface.cut(roof, frame)!)).toBeCloseTo(300, -1);
        expect(new Set(surface.cut(roof, frame)!.pieces)).toEqual(new Set([1]));
        expect(new Set(surface.cut(roof, { ...frame, depth: 12 })!.pieces)).toEqual(new Set([1, 2]));
    });

    test('leaves out what cannot get it', () => {
        expect(surface.cut(front(0), FRONT, (part) => part !== 0)).toBeUndefined();
        expect(surface.cut({ ...front(0), x: 300 }, FRONT)).toBeUndefined();
    });

    test('is measured from the joint of the part that carries it', () => {
        const roof = surface.cast({ x: 0, y: 500, z: 0 }, DOWN)!;
        const { places } = surface.cut(roof, { ...FRONT, right: { x: 0, y: 0, z: 1 }, up: { x: 1, y: 0, z: 0 } })!;
        for (let i = 1; i < places.length; i += 3) {
            expect(places[i]).toBeCloseTo(30, 0);
        }
    });
});
