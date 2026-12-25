import { describe, expect, test } from 'bun:test';
import { BreachCause } from '@/game/breach/groundTypes';
import { getLandType } from '@/game/type/LandType';
import { TheaterType } from '@/engine/TheaterType';
import { TerrainType } from '@/engine/type/TerrainType';
import { GroundModel, Surface } from '@/engine/vfx/core/GroundModel';
import { LightGrid } from '@/engine/vfx/core/LightGrid';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { ViewWindow } from '@/engine/vfx/core/ViewWindow';
import { createLandMap } from '@/engine/vfx/terrain/paint/landMap';
import { TerrainGrid } from '@/engine/vfx/terrain/TerrainGrid';
import { TerrainPicture } from '@/engine/vfx/terrain/TerrainPicture';
import { Bed } from '@/engine/vfx/terrain/TerrainPage';
import { breakParts, PART_CELLS, PART_COLUMNS, type TileParts } from '@/engine/vfx/terrain/TileParts';
import { createLighting, createMap, createScene } from './fixture';

const SIZE = 48, STILL = { steps: 0, painted: 0 };
/** High ground behind a row of cliffs, with a lake at one side and a mask on every seventh tile. */
function createLand() {
    const world = createMap(SIZE, (rx, ry) => rx === 20 ? { terrainType: TerrainType.Cliff } : { z: rx > 20 ? 4 : 0, terrainType: ry > 40 ? TerrainType.Water : TerrainType.Clear });
    const ground = new GroundModel(world.map, TheaterType.Temperate), lighting = createLighting();
    const light = new LightGrid(SIZE, SIZE, world.map.tiles, lighting.source);
    const masks = new Uint8Array(PART_COLUMNS * PART_CELLS * PART_CELLS).fill(Surface.Grass);
    for (let row = 0; row < PART_CELLS; row++) {
        masks.fill(Surface.Rock, row * PART_COLUMNS * PART_CELLS, row * PART_COLUMNS * PART_CELLS + PART_CELLS / 2);
    }
    const count = SIZE * SIZE;
    const parts: TileParts = {
        kinds: Uint8Array.from({ length: count }, (_, index) => ground.surfaceOf(index)),
        numbers: Uint8Array.from({ length: count * 2 }, (_, i) => Number(i % 14 === 0)), masks, height: PART_CELLS,
    };
    const createPicture = (grid = new TerrainGrid(ground, new VfxRandom(1), 16)) => {
        const picture = new TerrainPicture(grid, ground, light, new ViewWindow(createScene()), STILL);
        picture.setParts(parts);
        return picture;
    };
    const breakUp = (cells: [rx: number, ry: number, z: number, terrainType?: TerrainType, rampType?: number][], cause?: BreachCause) => {
        const tiles = cells.map(([rx, ry, z, terrainType, rampType = 0]) => Object.assign(world.getTile(rx, ry)!, { z, rampType }, terrainType && { terrainType, landType: getLandType(terrainType) }));
        ground.reshape(tiles, cause);
        return tiles.map(({ rx, ry }) => rx + ry * SIZE);
    };
    return { ...world, ground, light, lighting, parts, createPicture, breakUp };
}
/** A way through the edge, with a wall that only leans in beside it. */
const CUT: Parameters<ReturnType<typeof createLand>['breakUp']>[0] = [
    [18, 10, 1, TerrainType.Rubble, 1], [19, 10, 2, TerrainType.Rubble, 1], [20, 10, 2, TerrainType.Gravel, 1], [21, 10, 3, TerrainType.Gravel, 1],
    [22, 10, 0, TerrainType.Dirt], [23, 11, 3, undefined, 5], [30, 30, 0, TerrainType.Dirt],
];
const read = (picture: TerrainPicture, name: string) => [...picture.uniforms[name].value.image.data as Uint8Array];
describe('painted ground that breaks', () => {
    test('is the same as if it had always been so', () => {
        const { ground, parts, createPicture, breakUp } = createLand(), picture = createPicture();
        const before = read(picture, 'uTiles');
        const cells = breakUp(CUT);
        breakParts(parts, ground, cells);
        picture.turn(cells);
        const fresh = createPicture();
        const code = (data: number[]) => data.filter((_, i) => i % 4 === 3);
        expect(code(read(picture, 'uTiles'))).toEqual(code(read(fresh, 'uTiles')));
        expect(code(before)).not.toEqual(code(read(picture, 'uTiles')));
        expect(read(picture, 'uPartNumbers')).toEqual(read(fresh, 'uPartNumbers'));
        expect(read(picture, 'uGroundMap')).toEqual([...createLandMap(ground, parts)]);
        // Rock has become earth. What was a meadow is torn by the pages of the ground, not by the edges of tiles. The pictures are gone, but a tile whose side has sunk keeps its own.
        expect(cells.map((index) => parts.kinds[index])).toEqual([Surface.Grass, Surface.Grass, Surface.Soil, Surface.Grass, Surface.Grass, Surface.Grass, Surface.Grass]);
        expect(cells.slice(0, 5).every((index) => !parts.numbers[index * 2])).toBe(true);
    });
    test('sends only the tiles concerned', () => {
        const { ground, parts, createPicture, breakUp } = createLand(), picture = createPicture();
        const tables = ['uPartNumbers', 'uGroundMap'].map((name) => picture.uniforms[name].value);
        tables.forEach((table) => table.onUpdate(table));
        picture.noteUpload();
        const cells = breakUp([[20, 10, 1, TerrainType.Gravel]]);
        breakParts(parts, ground, cells);
        picture.turn(cells);
        const sent = [...tables, picture.uniforms.uTiles.value].map((table) => table.updateRanges.reduce((sum: number, { count }: { count: number }) => sum + count, 0));
        // Two values per tile, but three.js reads the numbers of a part as if there were four.
        expect(sent[0]).toBe(4);
        expect(sent[1]).toBe(17 * 17 * 4);
        expect(sent[2]).toBeLessThan(9 * 4 * 2);
    });
    test('ground that a map brings along broken is painted so from the beginning', () => {
        const { map } = createMap(8, (rx) => ({ terrainType: rx === 3 ? TerrainType.Rubble : TerrainType.Clear })), ground = new GroundModel(map, TheaterType.Temperate);
        const parts = { kinds: new Uint8Array(64).fill(Surface.Grass).fill(Surface.Hard, 3, 4), numbers: new Uint8Array(128).fill(1), masks: new Uint8Array(0), height: 0 };
        breakParts(parts, ground, parts.kinds.keys());
        expect([parts.kinds[3], parts.kinds[4], parts.numbers[6], parts.numbers[8]]).toEqual([Surface.Soil, Surface.Grass, 0, 1]);
    });
    test('takes its light from its new height', () => {
        const { light, lighting, createPicture, breakUp } = createLand(), picture = createPicture();
        lighting.source.compute = ((_: unknown, tile: { z: number }) => ({ x: 1 + tile.z, y: 1, z: 1 })) as any;
        light.version++;
        light.tintAt(22.5 * 256, 10.5 * 256);
        const cells = breakUp([[22, 10, 0, TerrainType.Dirt]]), before = light.tintAt(22.5 * 256, 10.5 * 256) & 255;
        light.forget(cells);
        expect(light.tintAt(22.5 * 256, 10.5 * 256) & 255).toBeLessThan(before);
        picture.turn(cells);
        const tiles = picture.uniforms.uTiles.value.image.data;
        expect(tiles[cells[0] * 4]).toBe(light.tintAt(22.5 * 256, 10.5 * 256) & 255);
    });
});
describe('the mesh of the classic view', () => {
    const shapeOf = (picture: TerrainPicture) => (picture.root.children as any[]).map(({ geometry: { attributes: { position, aTile, aSlope }, index } }) =>
        [position, aTile, aSlope, index].map(({ array }) => [...array]));
    test('goes down with the ground and has its new edges when all is still', () => {
        const { ground, createPicture, breakUp } = createLand(), picture = createPicture();
        const [index] = breakUp(CUT, BreachCause.Collapse), { width, motion } = ground;
        const { geometry } = (picture.root.children as any[]).find(({ geometry }) => geometry.attributes.aTile.array.some((_: number, i: number, tiles: number[]) => i % 2 === 0 && tiles[i] === index % width && tiles[i + 1] === Math.floor(index / width)));
        const tiles = geometry.attributes.aTile, first = [...Array(tiles.count).keys()].find((i) => tiles.getX(i) === index % width && tiles.getY(i) === Math.floor(index / width))!;
        const corners = [0, 0, 0, 0];
        for (let i = 0; i < 60; i++) {
            motion.advance(1 / 60);
            picture.update(i / 60, 1 / 60, 0, 1);
            ground.shownCorners(index, corners);
            expect(geometry.attributes.position.getY(first)).toBeCloseTo(corners[0], 1);
            expect(geometry.attributes.position.getY(first + 2)).toBeCloseTo(corners[1], 1);
        }
        for (let i = 0; i < 60; i++) {
            motion.advance(1 / 60);
            picture.update(1 + i / 60, 1 / 60, 0, 1);
        }
        expect(shapeOf(picture)).toEqual(shapeOf(createPicture()));
    });
    test('is right again when the 3D view hands over, whatever has happened meanwhile', () => {
        const { ground, createPicture, breakUp } = createLand(), picture = createPicture();
        picture.isDrawnIn3D = true;
        picture.turn(breakUp(CUT));
        ground.motion.advance(0);
        picture.update(0, 1 / 60, 0, 1);
        expect(shapeOf(picture)).not.toEqual(shapeOf(createPicture()));
        picture.isDrawnIn3D = false;
        expect(shapeOf(picture)).toEqual(shapeOf(createPicture()));
    });
});
describe('pages of ground that breaks', () => {
    const at = (cell: number) => (cell + 0.5) * 256;
    test('copy the map again, and only marks on what has broken are gone', () => {
        const { ground, breakUp } = createLand(), grid = new TerrainGrid(ground, new VfxRandom(1), 16);
        for (const [rx, ry] of [[19, 10], [22, 10], [23, 11], [25, 11]]) {
            grid.scorch(at(rx), at(ry), 200, 1);
            grid.dig(at(rx), at(ry), 120, 40, true);
        }
        const kept = grid.reliefAt(at(25), at(11)), leaning = grid.reliefAt(at(23), at(11));
        grid.reshape(breakUp(CUT));
        const fresh = new TerrainGrid(ground, new VfxRandom(1), 16);
        for (const page of grid.pages.values()) {
            fresh.scorch((page.px + 0.5) * 1024, (page.pz + 0.5) * 1024, 1, 1);
            const other = fresh.pageAt((page.px + 0.5) * 1024, (page.pz + 0.5) * 1024)!;
            for (const name of ['base', 'hollow', 'firmness', 'bed'] as const) {
                expect([...page[name]]).toEqual([...other[name]]);
            }
            expect(page.coast).toBe(other.coast);
        }
        expect(grid.reliefAt(at(22), at(10))).toBe(0);
        expect(grid.soilAt(at(22), at(10))).toBe(0);
        expect(kept).toBeLessThan(-10);
        expect(grid.reliefAt(at(25), at(11))).toBe(kept);
        expect(grid.reliefAt(at(23), at(11))).toBe(leaning);
    });
    test('shells dig into rubble, which was a cliff', () => {
        const { ground, breakUp } = createLand(), grid = new TerrainGrid(ground, new VfxRandom(1), 16);
        grid.dig(at(20), at(10), 120, 40, true);
        const before = grid.reliefAt(at(20), at(10));
        grid.reshape(breakUp([[20, 9, 0, TerrainType.Rubble], [20, 10, 0, TerrainType.Rubble], [20, 11, 0, TerrainType.Rubble]]));
        const page = grid.pageAt(at(20), at(10))!, { bed } = page;
        expect(before).toBe(0);
        expect(bed.some((kind) => kind === Bed.Hard)).toBe(true);
        grid.dig(at(20), at(10), 120, 40, true);
        expect(grid.reliefAt(at(20), at(10))).toBeLessThan(-8);
    });
});
