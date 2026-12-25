import { describe, expect, test } from 'bun:test';
import { IniFile } from '@/data/IniFile';
import { TheaterType } from '@/engine/TheaterType';
import { Ground } from '@/gui/shell/parts/photo/paintPhoto';
import { fitLand } from '@/gui/shell/parts/photo/photographMap';
import { readGround, type PhotoMap } from '@/gui/shell/parts/photo/readGround';
/** One piece per set: 0 grass, 1 water, 2 coast, 3 street, 4 nothing. */
const pieces = new IniFile(['Clear', 'Water', 'Shore Pieces', 'Paved Roads', 'Blank'].map((name, i) => `[TileSet000${i}]\nSetName=${name}\nTilesInSet=1\n`).join('\n'));
const WIDTH = 20, HEIGHT = 16;
/** Cells as `MapFile` gives them: every second place of a row, the next row between them. */
function createMap(pieceAt: (dx: number, dy: number) => number, change: Partial<PhotoMap> = {}): PhotoMap {
    const tiles: { dx: number; dy: number; z: number; tileNum: number }[] = [];
    for (let dy = 0; dy < 2 * HEIGHT; dy++) {
        for (let dx = dy % 2; dx < 2 * WIDTH; dx += 2) {
            tiles.push({ dx, dy, z: 0, tileNum: pieceAt(dx, dy) });
        }
    }
    return { theaterType: TheaterType.Temperate, fullSize: { width: WIDTH }, localSize: { x: 0, y: 0, width: WIDTH, height: HEIGHT }, tiles, terrains: [], structures: [], overlays: [], startingLocations: [], ...change };
}
/** Cell of the game in the middle of a place seen from above. */
const cellAt = (dx: number, dy: number): { rx: number; ry: number } => ({ rx: (dx + dy) / 2 + 1, ry: (dy - dx) / 2 + WIDTH });
describe('ground of a real map', () => {
    test('the names of the pieces say what is water, street and land, without holes between the cells', () => {
        const { ground } = readGround(createMap((dx) => (dx < 10 ? 1 : dx > 30 ? 3 : 0)), pieces), { kinds, width, height } = ground;
        expect([width, height]).toEqual([2 * WIDTH, 2 * HEIGHT]);
        expect([4, 20, 36].map((column) => kinds[10 * width + column])).toEqual([Ground.Water, Ground.Clear, Ground.Road]);
        expect([4, 20, 36].map((column) => kinds[11 * width + column])).toEqual([Ground.Water, Ground.Clear, Ground.Road]);
    });
    test('a coast is water at the sea and sand at the land', () => {
        const { ground } = readGround(createMap((dx) => (dx < 16 ? 1 : dx < 22 ? 2 : 0)), pieces), row = 16 * ground.width;
        expect(ground.kinds[row + 16]).toBe(Ground.Water);
        expect(ground.kinds[row + 21]).toBe(Ground.Shore);
    });
    test('trees, ore and start places stand where the cells are, lamps are no houses', () => {
        const middle = cellAt(20, 16), { ground, starts } = readGround(createMap(() => 0, {
            terrains: [{ ...middle, name: 'TREE05' }, { ...middle, name: 'SIGN01' }],
            structures: [{ ...middle, name: 'CAHSE01' }, { ...middle, name: 'GALITE' }],
            overlays: [{ ...middle, id: 102 }, { ...middle, id: 27 }],
            startingLocations: [{ x: middle.rx, y: middle.ry }],
        }), pieces);
        expect([ground.trees.length, ground.houses.length, ground.ore.length, ground.gems.length]).toEqual([1, 1, 1, 1]);
        for (const { x, y } of [...ground.trees, ...ground.ore, ...starts]) {
            expect(Math.abs(x - 0.5)).toBeLessThan(0.05);
            expect(Math.abs(y - 0.5)).toBeLessThan(0.05);
        }
    });
    test('what lies outside of the part that is played on is not in the photo', () => {
        const { ground } = readGround(createMap(() => 0, { localSize: { x: 4, y: 4, width: 10, height: 8 }, terrains: [{ ...cellAt(2, 2), name: 'TREE01' }, { ...cellAt(16, 14), name: 'TREE01' }] }), pieces);
        expect([ground.width, ground.height, ground.trees.length]).toEqual([20, 16, 1]);
    });
    test('an unknown piece is open land', () => {
        expect(readGround(createMap(() => 999), pieces).ground.kinds.every((kind) => kind === Ground.Clear)).toBe(true);
    });
});
describe('land in its frame', () => {
    test('a little stretching fills the frame', () => {
        expect(fitLand(1.46, 232, 130)).toEqual({ across: 232, down: 130 });
        expect(fitLand(2.18, 232, 130)).toEqual({ across: 232, down: 130 });
    });
    test('more than a quarter is never stretched', () => {
        const tall = fitLand(0.8, 232, 130), flat = fitLand(4, 232, 130);
        expect(tall).toEqual({ across: 130, down: 130 });
        expect(flat).toEqual({ across: 232, down: 73 });
    });
});
