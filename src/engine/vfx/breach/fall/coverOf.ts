import type { CellGround } from '@/game/breach/groundTypes';
import { TheaterType } from '@/engine/TheaterType';
import { TerrainType } from '@/engine/type/TerrainType';
import { Coat } from './Stone';
/** What the upper side of rock shows that breaks off below such a cell, the same as `GroundModel.surfaceAt` tells of it. */
export function coverOf({ terrainType }: Pick<CellGround, 'terrainType'>, theater: TheaterType): Coat {
    switch (terrainType) {
        case TerrainType.Shore:
            return Coat.Sand;
        case TerrainType.Pavement:
            return Coat.Paving;
        case TerrainType.Dirt:
        case TerrainType.Railroad:
        case TerrainType.Gravel:
            return Coat.Earth;
        case TerrainType.Rubble:
        case TerrainType.Rock1:
        case TerrainType.Rock2:
        case TerrainType.Cliff:
        case TerrainType.Tunnel:
            return Coat.Old;
    }
    return theater === TheaterType.Snow ? Coat.Snow : theater === TheaterType.Desert ? Coat.Sand : theater === TheaterType.Lunar ? Coat.Old : Coat.Meadow;
}
