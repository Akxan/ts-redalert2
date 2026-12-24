import { TerrainType } from '@/engine/type/TerrainType';
import { rampHeights } from '../theater/rampHeights';
import type { Tile, TileCollection } from '../map/TileCollection';
type Picture = Pick<Tile, 'tileNum' | 'subTile'>;
/** Ground whose picture tells nothing of a cliff, a shore or a road. */
const OPEN = [TerrainType.Default, TerrainType.Clear, TerrainType.Rough, TerrainType.Dirt];
/** Tiles of the theater for ground that gets a new slope in the match. The colours of the small map come from them. */
export class RampPictures {
    private pictures?: Picture[];
    constructor(private readonly tiles: TileCollection) { }
    get(rampType: number): Picture {
        this.pictures ??= this.find();
        return this.pictures[rampType];
    }
    private find(): Picture[] {
        const all = this.tiles.getAll(), sets = this.tiles.getTileSets() as any, first = sets.getTileNumFromSet(sets.getGeneralValue('RampBase'));
        const flat = all.find((tile) => !tile.rampType && OPEN.includes(tile.terrainType)) ?? all[0];
        return rampHeights.map((_, rampType) => {
            // The set of the slopes has one tile for every ramp. Where it is another one, the map itself has to help out.
            const tileNum = first + rampType - 1;
            if (rampType && sets.getTile?.(tileNum)?.getTmpFile(0, () => 0)?.images[0]?.rampType === rampType) {
                return { tileNum, subTile: 0 };
            }
            const { tileNum: other, subTile } = all.find((tile) => tile.rampType === rampType && OPEN.includes(tile.terrainType)) ?? flat;
            return { tileNum: other, subTile };
        });
    }
}
