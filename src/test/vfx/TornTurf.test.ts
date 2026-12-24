import { describe, expect, test } from 'bun:test';
import type * as THREE from 'three';
import { TheaterType } from '@/engine/TheaterType';
import { GroundModel } from '@/engine/vfx/core/GroundModel';
import { createLandGeometry, type LandGeometry, moveLand } from '@/engine/view3d/ground/groundMesh';
import { RockFaces } from '@/engine/view3d/ground/rock/RockFaces';
import { heightIn, TILE } from '@/engine/view3d/ground/rock/RockRim';
import { BreachCause } from '@/game/breach/groundTypes';
import { createMap } from './fixture';

const SIZE = 12, FRAME = 1 / 30, FALLING = 6 + 5 * SIZE;
/** A cliff whose high ground goes down again behind its first column. One cell of its edge falls. */
function createFall() {
    const world = createMap(SIZE, (rx) => rx < 6 ? { z: 0 } : rx === 7 ? { z: 3, rampType: 3 } : { z: rx < 7 ? 4 : 3 }), ground = new GroundModel(world.map, TheaterType.Temperate), faces = new RockFaces(ground, {});
    ground.onReshape.subscribe((cells: readonly number[]) => faces.handleReshape(cells));
    ground.reshape([Object.assign(world.getTile(6, 5)!, { z: 0 })], BreachCause.Collapse);
    return { ground, land: createLandGeometry(ground, 0, 0, SIZE, faces.rim) };
}
/** Vertices of the ragged tops of a cell. */
function findFan({ geometry }: LandGeometry, index: number): number[] {
    const { aTile } = geometry.attributes;
    return Array.from({ length: aTile.count }, (_, i) => i).filter((i) => aTile.getX(i) + aTile.getY(i) * SIZE === index).slice(4);
}
describe('turf at ground that breaks off', () => {
    test('shows no step before the ground has moved', () => {
        const { ground, land } = createFall(), { position } = land.geometry.attributes, corners = [0, 0, 0, 0];
        const beyond = findFan(land, FALLING).filter((i) => position.getX(i) > 7 * TILE + 1 && Math.floor(position.getZ(i) / TILE) === 5);
        expect(beyond.length).toBeGreaterThan(2);
        ground.shownCorners(FALLING + 1, corners);
        for (const i of beyond) {
            expect(position.getY(i)).toBeCloseTo(heightIn(corners, position.getX(i) / TILE - 7, position.getZ(i) / TILE - 5), 3);
        }
    });
    test('is torn while the step opens, and the graphics card learns of it', () => {
        const { ground, land } = createFall(), aRim = land.geometry.attributes.aRim as THREE.BufferAttribute, own = findFan(land, FALLING);
        const strengthOf = () => own.reduce((sum, i) => sum + Math.abs(aRim.getX(i)), 0);
        let last = strengthOf();
        // The side that had a wall before is torn already.
        const least = last;
        for (let seconds = 0; seconds < 2; seconds += FRAME) {
            const { version } = aRim;
            ground.motion.advance(FRAME);
            moveLand(land, ground, land.corners.keys());
            expect(aRim.version).toBeGreaterThan(version);
            expect(strengthOf()).toBeGreaterThanOrEqual(last - 1e-6);
            last = strengthOf();
        }
        expect(ground.motion.isMoving).toBe(false);
        expect(last).toBeGreaterThan(least + 2);
        expect([...aRim.array]).toEqual([...createLandGeometry(ground, 0, 0, SIZE, (land.frayed as any).rim).geometry.attributes.aRim.array]);
    });
});
