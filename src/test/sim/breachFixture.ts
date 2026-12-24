import { TerrainType } from '@/engine/type/TerrainType';
import { TileCollection } from '@/game/map/TileCollection';
import { GroundPlan } from '@/game/breach/GroundPlan';

export interface CellSpec {
    z?: number;
    rampType?: number;
    terrainType?: TerrainType;
}
/** One picture for every kind of ground and every ramp. */
const RAMPS = 32;
export const tileSets = {
    getTileImage: (tileNum: number) => ({
        terrainType: Math.floor(tileNum / RAMPS), rampType: tileNum % RAMPS, height: 0, radarLeft: { clone: () => ({ multiplyScalar: () => ({}) }) },
    }),
    isCliffTile: () => false,
    isHighBridgeBoundaryTile: () => false,
    getGeneralValue: () => 0,
    getTileNumFromSet: () => 0,
};
/** Square map, flat at level 0 where `spec` says nothing else. */
export function createTiles(size: number, spec: (rx: number, ry: number) => CellSpec): TileCollection {
    const data = [];
    for (let ry = 0; ry < size; ry++) {
        for (let rx = 0; rx < size; rx++) {
            const { z = 0, rampType = 0, terrainType = TerrainType.Clear } = spec(rx, ry);
            data.push({ rx, ry, dx: rx - ry + size - 1, dy: rx + ry, z, tileNum: terrainType * RAMPS + rampType, subTile: 0 });
        }
    }
    return new TileCollection(data, tileSets as any, { cliffBackImpassability: 2 }, () => 0);
}
/** Levels of the back corners of a part of the map as lines of text. */
export function draw(plan: GroundPlan, left: number, top: number, width: number, height: number): string {
    const rows: string[] = [];
    for (let y = top; y < top + height; y++) {
        rows.push(Array.from({ length: width }, (_, i) => {
            const [near, back, right, front] = plan.readCorners(plan.indexOf(left + i, y));
            return `${back}${right}/${near}${front}`;
        }).join(' '));
    }
    return rows.join('\n');
}
