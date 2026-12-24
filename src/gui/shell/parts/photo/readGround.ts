import type { IniFile } from '@/data/IniFile';
import { TheaterType } from '@/engine/TheaterType';
import { BridgeOverlayTypes } from '@/game/map/BridgeOverlayTypes';
import { OreOverlayTypes } from '@/game/map/OreOverlayTypes';
import { Ground, type PhotoGround, type Spot } from './paintPhoto';
import type { Climate } from './photoTones';
interface Placed {
    rx: number;
    ry: number;
}
/** What a `MapFile` tells about the land that can be seen from the air. */
export interface PhotoMap {
    theaterType: TheaterType;
    fullSize: { width: number };
    /** The part that is played on, in whole cells. */
    localSize: { x: number; y: number; width: number; height: number };
    tiles: readonly { dx: number; dy: number; z: number; tileNum: number }[];
    terrains: readonly (Placed & { name: string })[];
    structures: readonly (Placed & { name: string })[];
    overlays: readonly (Placed & { id: number })[];
    startingLocations: readonly { x: number; y: number }[];
}
/** Pieces of a flat and of a steep coast: partly water, partly land, and nobody says which part is which. */
const COAST = 6, STEEP = 7;
/** What the sets of pieces are called in the files of the climates. All others are open land. */
const NAMES: readonly (readonly [RegExp, number])[] = [
    [/blank/, Ground.Nothing], [/cliff.*water|water cliff/, STEEP], [/shore/, COAST], [/bridge|road|pave|tunnel|washington|liberty/, Ground.Road],
    [/water|breakers/, Ground.Water], [/sand/, Ground.Shore], [/rough|thick|crops|farm|rubble|rock|icy/, Ground.Rough],
];
const CLIMATES: Partial<Record<TheaterType, Climate>> = { [TheaterType.Snow]: 'snow', [TheaterType.Lunar]: 'snow', [TheaterType.Urban]: 'city', [TheaterType.NewUrban]: 'city', [TheaterType.Desert]: 'desert' };
const tables = new WeakMap<IniFile, Uint8Array>();
/** Kind of ground by the number of the piece. */
function readPieces(theater: IniFile): Uint8Array {
    let table = tables.get(theater);
    if (!table) {
        const kinds: number[] = [];
        for (let i = 0, set; (set = theater.getSection(`TileSet${String(i).padStart(4, '0')}`)); i++) {
            const name = set.getString('SetName').toLowerCase(), kind = NAMES.find(([pattern]) => pattern.test(name))?.[1] ?? Ground.Clear;
            for (let k = set.getNumber('TilesInSet'); k > 0; k--) {
                kinds.push(kind);
            }
        }
        tables.set(theater, table = Uint8Array.from(kinds));
    }
    return table;
}
/** A piece of coast is water where there is more water than land around it. */
function settleCoast(kinds: Uint8Array, width: number, height: number): void {
    const raw = kinds.slice();
    raw.forEach((kind, i) => {
        if (kind < COAST) {
            return;
        }
        const column = i % width, row = Math.floor(i / width);
        let water = 0, land = 0;
        for (let y = Math.max(0, row - 4); y <= Math.min(height - 1, row + 4); y++) {
            for (let x = Math.max(0, column - 4); x <= Math.min(width - 1, column + 4); x++) {
                const other = raw[y * width + x];
                other === Ground.Water ? water++ : other >= Ground.Shore && other < COAST && land++;
            }
        }
        kinds[i] = water > land ? Ground.Water : kind === COAST ? Ground.Shore : Ground.Clear;
    });
}
/**
 * Lays a map out as a grid seen from above: a column per half cell to the right, a row per half cell down.
 * @param theater The list of the pieces of its climate, see `Engine.getTheaterIni`
 */
export function readGround(map: PhotoMap, theater: IniFile): { ground: PhotoGround; starts: Spot[] } {
    const { localSize, fullSize } = map, pieces = readPieces(theater), width = 2 * localSize.width, height = 2 * localSize.height;
    const kinds = new Uint8Array(width * height), levels = new Uint8Array(width * height), left = 2 * localSize.x, top = 2 * localSize.y;
    const put = (dx: number, dy: number, kind: number, level?: number): void => {
        const row = dy - top, first = dx - left;
        // Cells are diamonds: every second place of a row lies between two of them, and at the left edge there may be only half a one.
        for (const column of first === 1 ? [0, 1, 2] : [first, first + 1]) {
            if (row >= 0 && row < height && column >= 0 && column < width) {
                kinds[row * width + column] = kind;
                level !== undefined && (levels[row * width + column] = level);
            }
        }
    };
    const across = ({ rx, ry }: Placed): number => rx - ry + fullSize.width - 1, down = ({ rx, ry }: Placed): number => rx + ry - fullSize.width - 1;
    const spot = (at: Placed): Spot => ({ x: (across(at) + 1 - left) / width, y: (down(at) + 1 - top) / height }), isSeen = ({ x, y }: Spot): boolean => x > 0 && x < 1 && y > 0 && y < 1;
    const spots = (list: readonly Placed[]): Spot[] => list.map(spot).filter(isSeen);
    map.tiles.forEach(({ dx, dy, z, tileNum }) => put(dx, dy, pieces[tileNum] ?? Ground.Clear, z));
    settleCoast(kinds, width, height);
    map.overlays.forEach((overlay) => {
        if (BridgeOverlayTypes.isBridge(overlay.id) || BridgeOverlayTypes.isBridgePlaceholder(overlay.id)) {
            put(across(overlay), down(overlay), Ground.Road);
        }
    });
    const ore = map.overlays.filter(({ id }) => OreOverlayTypes.getOverlayTibType(id) !== undefined);
    return {
        ground: {
            climate: CLIMATES[map.theaterType] ?? 'green', width, height, kinds, levels,
            trees: spots(map.terrains.filter(({ name }) => /^TREE/i.test(name))),
            houses: spots(map.structures.filter(({ name }) => !/LITE|LAMP|HUT/i.test(name))),
            ore: spots(ore.filter(({ id }) => !OreOverlayTypes.isCruentus(id))),
            gems: spots(ore.filter(({ id }) => OreOverlayTypes.isCruentus(id))),
        },
        starts: map.startingLocations.map(({ x, y }) => spot({ rx: x, ry: y })),
    };
}
