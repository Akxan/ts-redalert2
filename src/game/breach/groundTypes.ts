import type { Tile } from '../map/TileCollection';
import type { TerrainType } from '@/engine/type/TerrainType';
import type { LandType } from '../type/LandType';
/** Everything about a cell that a collapse can change. */
export interface CellGround {
    readonly z: number;
    readonly rampType: number;
    readonly terrainType: TerrainType;
    readonly landType: LandType;
    readonly tileNum: number;
    readonly subTile: number;
}
/** What has happened to a cell. `tile` is the live one and has the new values already. */
export interface CellChange {
    readonly tile: Tile;
    readonly before: CellGround;
    readonly after: CellGround;
}
export enum BreachCause {
    /** A piece of a cliff breaks off, a slope of coarse rubble is left. */
    Collapse = 0,
    /** More hits crush the rubble and throw it aside. */
    Crush = 1,
    /** The slope eats itself one cell further into the high ground. */
    Advance = 2,
    /** The cut has reached the other side of the high ground, which gives way as well. */
    Breakthrough = 3,
    /** A rocky cell of flat ground or a boulder is gone. */
    Rock = 4
}
/** Along one axis of the map, from the lower ground into the higher one. */
export interface Direction {
    readonly x: -1 | 0 | 1;
    readonly y: -1 | 0 | 1;
}
export function readGround({ z, rampType, terrainType, landType, tileNum, subTile }: Tile): CellGround {
    return { z, rampType, terrainType, landType, tileNum, subTile };
}
