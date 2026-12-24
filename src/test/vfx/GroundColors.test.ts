import { describe, expect, test } from 'bun:test';
import { TerrainType } from '@/engine/type/TerrainType';
import { TheaterType } from '@/engine/TheaterType';
import { GroundModel, Surface } from '@/engine/vfx/core/GroundModel';
import { PART_CELLS, PART_COLUMNS, readTileParts } from '@/engine/vfx/terrain/TileParts';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { createMap } from './fixture';

type Rgb = [number, number, number];
/** Dark and light end of what a theater uses for its kinds of ground. */
type Shades = Partial<Record<'grass' | 'soil' | 'sand' | 'road' | 'rock' | 'snow' | 'water', [Rgb, Rgb]>>;

const TONES = 12;
const NAMES = ['grass', 'soil', 'sand', 'road', 'rock', 'snow', 'water'] as const;
type Name = typeof NAMES[number];

const TEMPERATE: Shades = {
    grass: [[30, 44, 18], [112, 128, 62]], soil: [[50, 34, 22], [132, 100, 66]], sand: [[134, 112, 76], [206, 184, 134]],
    road: [[42, 42, 44], [122, 122, 120]], rock: [[52, 48, 44], [142, 130, 112]], water: [[14, 40, 74], [58, 104, 142]],
};
const SNOW: Shades = {
    snow: [[128, 148, 186], [246, 250, 255]], soil: [[56, 40, 30], [136, 106, 76]], road: [[46, 46, 50], [128, 128, 130]],
    rock: [[60, 58, 58], [150, 144, 134]], water: [[16, 44, 84], [66, 112, 156]],
};
const URBAN: Shades = {
    grass: [[38, 50, 28], [98, 112, 66]], soil: [[60, 46, 32], [126, 102, 72]], road: [[54, 54, 54], [150, 148, 144]],
    sand: [[140, 120, 88], [198, 178, 136]], water: [[20, 44, 60], [70, 104, 122]],
};
const DESERT: Shades = {
    sand: [[150, 108, 62], [232, 194, 130]], soil: [[84, 50, 30], [150, 104, 66]], road: [[50, 48, 46], [128, 122, 114]],
    rock: [[84, 66, 54], [150, 128, 104]], water: [[18, 56, 80], [70, 122, 140]],
};
const LUNAR: Shades = { rock: [[52, 52, 56], [186, 186, 190]] };

/** Colour number of a tone, 0 dark to 1 light. */
const colorOf = (name: Name, tone: number) => 1 + NAMES.indexOf(name) * TONES + Math.min(TONES - 1, Math.floor(tone * TONES));
const LINE = 200;

/** Picture of a tile: every pixel has a random tone of what is at its place. */
function paint(nameAt: (x: number, y: number) => Name | 'line', seed = 1) {
    const random = new VfxRandom(seed);
    const data: number[] = [];
    for (let y = 0; y < 29; y++) {
        const width = y < 15 ? 4 * (y + 1) : 116 - 4 * y;
        for (let x = 0; x < width; x++) {
            const name = nameAt(30 - width / 2 + x, y);
            data.push(name === 'line' ? LINE : colorOf(name, random.next()));
        }
    }
    return { tileData: data };
}

interface TileKind {
    picture: any;
    terrainType?: TerrainType;
    setName?: string;
}
function read(theater: TheaterType, shades: Shades, rows: string[], tileKinds: Record<string, TileKind>) {
    const names = Object.keys(tileKinds);
    const at = (rx: number, ry: number) => tileKinds[rows[ry][rx]];
    const { map } = createMap(rows.length, (rx, ry) => ({ terrainType: at(rx, ry).terrainType ?? TerrainType.Clear }));
    const ground = new GroundModel(map, theater);
    const tiles = map.tiles.getAll().map(({ rx, ry, terrainType }) => ({ rx, ry, terrainType, subTile: 0, tileNum: names.indexOf(rows[ry][rx]) }));
    const palette = {
        getColor: (index: number) => {
            if (index === LINE) {
                return { r: 224, g: 176, b: 48 };
            }
            const range = shades[NAMES[Math.floor((index - 1) / TONES)]] ?? [[0, 0, 0], [0, 0, 0]];
            const tone = ((index - 1) % TONES) / (TONES - 1);
            const [r, g, b] = range[0].map((dark, i) => Math.round(dark + (range[1][i] - dark) * tone));
            return { r, g, b };
        },
    };
    const parts = readTileParts(ground, tiles, {
        getTile: (n) => ({ files: [{ images: [tileKinds[names[n]].picture] }], owner: { setName: tileKinds[names[n]].setName ?? 'Clear' } }),
    }, palette);
    /** Kind of ground at a pixel of the picture of a tile. */
    const kindAt = (rx: number, ry: number, x: number, y: number) => {
        const index = rx + ry * ground.width;
        const number = parts.numbers[index * 2] + parts.numbers[index * 2 + 1] * 256 - 1;
        if (number < 0) {
            return parts.kinds[index];
        }
        const column = Math.floor(((x - 30) / 60 + y / 30) * PART_CELLS);
        const row = Math.floor((y / 30 - (x - 30) / 60) * PART_CELLS);
        const left = (number % PART_COLUMNS) * PART_CELLS;
        const top = Math.floor(number / PART_COLUMNS) * PART_CELLS;
        return parts.masks[left + column + (top + row) * PART_COLUMNS * PART_CELLS];
    };
    return { parts, kindAt };
}
const clear = ['gggggg', 'gggggg', 'ggxggg', 'gggggg', 'gggggg', 'gggggg'];

describe('kinds of ground in the pictures of the tiles', () => {
    test('a road between meadows stays where it is painted, with its markings', () => {
        const road = paint((x) => (x < 18 || x > 42 ? 'grass' : x > 28 && x < 32 ? 'line' : 'road'));
        for (const [theater, shades] of [[TheaterType.Temperate, TEMPERATE], [TheaterType.Urban, URBAN]] as const) {
            const { kindAt } = read(theater, shades, clear, {
                g: { picture: paint(() => 'grass', 2) }, x: { picture: road, terrainType: TerrainType.Pavement, setName: 'Paved Roads' },
            });
            expect([8, 24, 30, 36, 52].map((x) => kindAt(2, 2, x, 15))).toEqual([Surface.Grass, Surface.Hard, Surface.Hard, Surface.Hard, Surface.Grass]);
            expect(kindAt(0, 0, 30, 15)).toBe(Surface.Grass);
        }
    });

    test('patches of earth and sand in a meadow are found although the map only calls it clear', () => {
        const patch = (name: Name) => paint((x, y) => (Math.hypot((x - 30) / 2, y - 15) < 7 ? name : 'grass'), 3);
        const { kindAt } = read(TheaterType.Temperate, TEMPERATE, ['gggggg', 'gsgggg', 'ggxggg', 'gggggg', 'gggggg', 'gggggg'], {
            g: { picture: paint(() => 'grass', 2) }, x: { picture: patch('soil') }, s: { picture: patch('sand') },
        });
        expect([kindAt(2, 2, 30, 15), kindAt(2, 2, 30, 3), kindAt(2, 2, 6, 15)]).toEqual([Surface.Soil, Surface.Grass, Surface.Grass]);
        expect([kindAt(1, 1, 30, 15), kindAt(1, 1, 30, 3)]).toEqual([Surface.Sand, Surface.Grass]);
    });

    test('single odd pixels do not make a patch', () => {
        const random = new VfxRandom(7);
        const speckled = paint(() => (random.next() < 0.12 ? 'soil' : 'grass'), 5);
        const { parts } = read(TheaterType.Temperate, TEMPERATE, clear, { g: { picture: paint(() => 'grass', 2) }, x: { picture: speckled } });
        expect([...parts.numbers].every((number) => number === 0)).toBe(true);
        expect([...parts.kinds].every((kind) => kind === Surface.Grass)).toBe(true);
    });

    test('plain ground of every theater keeps its kind', () => {
        const cases: [TheaterType, Shades, Name, Surface][] = [
            [TheaterType.Temperate, TEMPERATE, 'grass', Surface.Grass], [TheaterType.Snow, SNOW, 'snow', Surface.Snow],
            [TheaterType.Urban, URBAN, 'grass', Surface.Grass], [TheaterType.NewUrban, URBAN, 'grass', Surface.Grass],
            [TheaterType.Desert, DESERT, 'sand', Surface.Sand], [TheaterType.Lunar, LUNAR, 'rock', Surface.Rock],
        ];
        for (const [theater, shades, name, surface] of cases) {
            const { parts } = read(theater, shades, ['gg', 'gg'], { g: { picture: paint(() => name) } });
            expect([...parts.kinds]).toEqual([surface, surface, surface, surface]);
            expect([...parts.numbers].every((number) => number === 0)).toBe(true);
        }
    });

    test('earth and roads show through snow', () => {
        const half = (name: Name) => paint((x) => (x < 30 ? name : 'snow'), 4);
        const { kindAt } = read(TheaterType.Snow, SNOW, ['ggggg', 'gdggg', 'ggggg', 'gggrg', 'ggggg'], {
            g: { picture: paint(() => 'snow', 2) }, d: { picture: half('soil'), terrainType: TerrainType.Dirt, setName: 'Dirt Roads' },
            r: { picture: half('road'), terrainType: TerrainType.Pavement, setName: 'Paved Roads' },
        });
        expect([kindAt(1, 1, 16, 15), kindAt(1, 1, 44, 15)]).toEqual([Surface.Soil, Surface.Snow]);
        expect([kindAt(3, 3, 16, 15), kindAt(3, 3, 44, 15)]).toEqual([Surface.Hard, Surface.Snow]);
    });

    test('there is no snow where it never falls', () => {
        const salt = { picture: paint(() => 'snow') };
        const at = (theater: TheaterType, shades: Shades) => read(theater, { ...shades, snow: SNOW.snow }, clear, {
            g: { picture: paint(() => (theater === TheaterType.Snow ? 'snow' : 'sand'), 2) }, x: salt,
        }).kindAt(2, 2, 30, 15);
        expect(at(TheaterType.Desert, DESERT)).not.toBe(Surface.Snow);
        expect(at(TheaterType.Snow, SNOW)).toBe(Surface.Snow);
    });

    test('pictures of rubble stay visible, the same colours elsewhere are earth', () => {
        const random = new VfxRandom(11);
        const debris = paint(() => (random.next() < 0.6 ? 'soil' : 'road'), 6);
        const surfaceOf = (setName: string) => read(TheaterType.Urban, URBAN, clear, {
            g: { picture: paint(() => 'grass', 2) }, x: { picture: debris, setName },
        }).kindAt(2, 2, 30, 15);
        expect(surfaceOf('Civilian Rubble')).toBe(Surface.Hard);
        expect(surfaceOf('Dirt')).toBe(Surface.Soil);
    });

    test('a tile that the map calls water but shows a beach is marked as a whole', () => {
        const { parts, kindAt } = read(TheaterType.Temperate, TEMPERATE, ['wwww', 'wxww', 'wwww', 'wwww'], {
            w: { picture: paint(() => 'water', 2), terrainType: TerrainType.Water }, x: { picture: paint(() => 'sand', 3), terrainType: TerrainType.Water },
        });
        expect(parts.numbers[(1 + 4) * 2]).toBeGreaterThan(0);
        expect([kindAt(1, 1, 30, 15), kindAt(1, 1, 30, 4)]).toEqual([Surface.Sand, Surface.Sand]);
        expect(parts.numbers[0]).toBe(0);
        expect(parts.kinds[0]).toBe(Surface.Water);
    });

    test('what stands up from a tile covers its ground', () => {
        const wall = {
            ...paint(() => 'grass', 2), x: 0, y: 0, hasExtraData: true, extraX: 0, extraY: -20, extraWidth: 60, extraHeight: 34,
            extraData: paintWall(60, 34),
        };
        const { kindAt } = read(TheaterType.Temperate, TEMPERATE, clear, {
            g: { picture: paint(() => 'grass', 2) }, x: { picture: wall, terrainType: TerrainType.Cliff, setName: 'Cliff Set' },
        });
        // The rock ends 14 pixels below the top of the tile.
        expect([kindAt(2, 2, 30, 6), kindAt(2, 2, 30, 24)]).toEqual([Surface.Rock, Surface.Grass]);
    });
});

function paintWall(width: number, height: number): number[] {
    const random = new VfxRandom(9);
    return Array.from({ length: width * height }, () => colorOf('rock', random.next()));
}
