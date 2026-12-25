import { TerrainType } from '@/engine/type/TerrainType';
import { TheaterType } from '@/engine/TheaterType';
import { GroundModel } from '@/engine/vfx/core/GroundModel';
import { type Cut, fromFrame } from '@/game/breach/Cut';
import { findCut } from '@/game/breach/findCut';
import { GroundPlan, Loose } from '@/game/breach/GroundPlan';
import { BreachCause, type CellChange, type Direction, readGround } from '@/game/breach/groundTypes';
import { findRamp } from '@/game/breach/ramps';
import { TerrainBreachEvent } from '@/game/event/TerrainBreachEvent';
import { getLandType } from '@/game/type/LandType';
import { createMap } from './fixture';
const TERRAIN: Partial<Record<Loose, TerrainType>> = { [Loose.Rubble]: TerrainType.Rubble, [Loose.Gravel]: TerrainType.Gravel, [Loose.Cleared]: TerrainType.Dirt };
/** Flat land with cliffs four levels high, which the rules of the match break. No match is needed for that. */
export function createCliff(size = 40, isHigh = (_rx: number, ry: number): boolean => ry < 18) {
    const world = createMap(size, (rx, ry) => ({ z: isHigh(rx, ry) ? 4 : 0 })), tiles = world.map.tiles.getAll() as any[];
    const plan = new GroundPlan({ getMapSize: () => ({ width: size, height: size }), getMaxTileHeight: () => 14, forEach: (visit: any) => tiles.forEach(visit), isBehindCliff: () => false } as any);
    const site = { plan, isHeld: () => false, isFixed: () => false, isLand: () => true, isOccupied: () => false }, cuts: Cut[] = [];
    const ground = new GroundModel(world.map, TheaterType.Temperate);
    const move = (cut: Cut, cause: BreachCause, center: any): TerrainBreachEvent => {
        const planned = plan.compute(cuts, () => false)!, cells: CellChange[] = [], indices = [...planned.keys()].sort((a, b) => a - b);
        for (const index of indices) {
            const tile = tiles[index], before = readGround(tile), { corners, loose } = planned.get(index)!, { z, rampType } = findRamp(corners);
            const terrainType = loose ? TERRAIN[loose]! : tile.terrainType;
            if (z !== tile.z || rampType !== tile.rampType || terrainType !== tile.terrainType) {
                Object.assign(tile, { z, rampType, terrainType, landType: getLandType(terrainType) });
                cells.push({ tile, before, after: readGround(tile) });
            }
        }
        // Newer rules ask which cells may have moved as well.
        (plan as { set(...cells: unknown[]): void }).set(planned, indices);
        ground.reshape(cells.map(({ tile }) => tile));
        return new TerrainBreachEvent(cause, cells, center, cut.direction, undefined, 1000, cut.id);
    };
    return {
        world, ground, cuts, plan,
        /** A piece of the cliff falls. @param y Its last high cell @param half Columns to both sides of the one in the middle @param direction Into the high ground */
        fall(x: number, y = 17, half = 1, direction: Direction = { x: 0, y: -1 }): TerrainBreachEvent {
            const cut = findCut(site as any, cuts.length + 1, x, y, direction, half)!;
            cuts.push(cut);
            return move(cut, BreachCause.Collapse, world.getTile(x, y));
        },
        /** More hits on the same place. */
        crush(cut: Cut): TerrainBreachEvent {
            cut.progress = Math.min(cut.limit, cut.progress + 1);
            const { x, y } = fromFrame(cut.direction, cut.edges[0], Math.floor(cut.column + cut.edges.length / 2));
            return move(cut, cut.progress < 3 ? BreachCause.Crush : BreachCause.Advance, world.getTile(x, y));
        },
    };
}
