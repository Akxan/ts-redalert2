import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { getLandType } from '@/game/type/LandType';
import { TheaterType } from '@/engine/TheaterType';
import { TerrainType } from '@/engine/type/TerrainType';
import { GroundModel } from '@/engine/vfx/core/GroundModel';
import { GroundScars } from '@/engine/vfx/war/ground/GroundScars';
import { Trace, WarMap } from '@/engine/vfx/war/WarMap';
import { createMap } from './fixture';

const SIZE = 40, TILE = 256, STEP = 1 / 30;
/** Tiles along the side of an area, each has a layer of its own. */
const AREA_TILES = 16;
function createWar() {
    const { map, getTile } = createMap(SIZE, () => ({ z: 0 })), ground = new GroundModel(map, TheaterType.Temperate), root = new THREE.Group();
    const war = new WarMap(ground.width, ground.height), ctx = { ground, root, view: { centerX: 0, centerY: 0 }, light: { tintAt: () => 0x808080 }, water: {}, terrain: {} };
    const scars = new GroundScars(ctx as any, war);
    const run = (seconds: number) => {
        for (let time = 0; time < seconds; time += STEP) {
            ground.motion.advance(STEP);
            war.update(STEP, 0);
            scars.update(true);
        }
    };
    /** How broken the ground counts at a corner of a tile, in the layer that this tile is part of. Nothing if it has none. */
    const brokenAt = (rx: number, ry: number, cx: number, cy: number) => {
        for (const mesh of root.children as THREE.Mesh[]) {
            const { position, aSoil } = mesh.geometry.attributes;
            for (let first = 0; first < position.count; first += 4) {
                if (position.getX(first + 2) === rx * TILE && position.getZ(first + 2) === ry * TILE) {
                    return [0, 1, 2, 3].filter((i) => position.getX(first + i) === cx * TILE && position.getZ(first + i) === cy * TILE).map((i) => aSoil.getY(first + i))[0];
                }
            }
        }
        return undefined;
    };
    /** A way through rubble that has been cleared: bare ground that lies in pieces. Fresh rubble is rock and never gets a layer. */
    const breakUp = (rx: number, ry: number) => ground.reshape([Object.assign(getTile(rx, ry)!, { terrainType: TerrainType.Dirt, landType: getLandType(TerrainType.Dirt) })]);
    return { ground, war, run, brokenAt, breakUp, root };
}
describe('GroundScars', () => {
    test('burnt ground ends softly where rock has broken', () => {
        const { war, run, brokenAt, breakUp } = createWar();
        war.add(Trace.Burn, 8 * TILE, 8 * TILE, 1, 9 * TILE);
        run(1);
        expect(brokenAt(6, 6, 6, 6)).toBe(0);
        breakUp(6, 6);
        run(1);
        for (const [cx, cy] of [[6, 6], [7, 6], [6, 7], [7, 7]]) {
            expect(brokenAt(6, 6, cx, cy)).toBe(1);
        }
        // Its neighbour shares one side with it and is whole on the other one.
        expect(brokenAt(7, 6, 7, 6)).toBe(1);
        expect(brokenAt(7, 6, 8, 6)).toBe(0);
        expect(brokenAt(8, 6, 8, 6)).toBe(0);
    });
    test('the layer beside knows of a break at its border as well', () => {
        const { war, run, brokenAt, breakUp } = createWar(), last = AREA_TILES - 1;
        war.add(Trace.Burn, AREA_TILES * TILE, 6 * TILE, 1, 9 * TILE);
        run(1);
        expect(brokenAt(AREA_TILES, 6, AREA_TILES, 6)).toBe(0);
        breakUp(last, 6);
        run(1);
        expect(brokenAt(last, 6, AREA_TILES, 6)).toBe(1);
        expect(brokenAt(AREA_TILES, 6, AREA_TILES, 6)).toBe(1);
        expect(brokenAt(AREA_TILES, 6, AREA_TILES + 1, 6)).toBe(0);
    });
});
