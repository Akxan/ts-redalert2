import { describe, expect, spyOn, test } from 'bun:test';
import * as THREE from 'three';
import { PictureMapPainter } from '@/engine/gfx/weathering/PictureMap';
import { kindOfColor, readPalette, SurfaceKind } from '@/engine/gfx/weathering/SurfaceKind';
import { FACES_SKY } from '@/engine/gfx/weathering/SurfaceReader';
import { WearAtlas } from '@/engine/gfx/weathering/WearAtlas';
import { createPalette, drawBox, INK, metalBox, readSurface, type Picture } from './weatheringFixture';

const SIZE = 80, RISE = 34;
function paintMap(picture: Picture, originX = 0, originY = 0, isRoad = false) {
    const target = new Uint8Array(picture.width * picture.height * 4);
    for (const _ of new PictureMapPainter().paint(picture, readPalette(createPalette()), target, picture.width, 0, 0, originX, originY, isRoad)) {
        // Everything at once.
    }
    const at = (x: number, y: number) => {
        const [wear, snow, kind, shape] = target.subarray((y * picture.width + x) * 4);
        return { wear, snow, kind: kind >> 5, run: kind & 31, up: shape >> 4, foot: shape & 15 };
    };
    return { target, at };
}
/** Middle of a side of the box, moved by some pixels. */
const ROOF = [SIZE / 2, SIZE / 4], LEFT = [SIZE / 4, SIZE * 0.375 + RISE / 2], RIGHT = [SIZE * 0.75, SIZE * 0.375 + RISE / 2];

describe('Material by colour', () => {
    test('tells metal, stone, wood, glass, copper and lamps apart', () => {
        expect(kindOfColor(139, 150, 159)).toBe(SurfaceKind.Metal);
        expect(kindOfColor(168, 162, 148)).toBe(SurfaceKind.Masonry);
        expect(kindOfColor(138, 70, 50)).toBe(SurfaceKind.Masonry);
        expect(kindOfColor(122, 90, 58)).toBe(SurfaceKind.Wood);
        expect(kindOfColor(61, 93, 124)).toBe(SurfaceKind.Glass);
        expect(kindOfColor(176, 106, 52)).toBe(SurfaceKind.Copper);
        expect(kindOfColor(214, 165, 30)).toBe(SurfaceKind.Paint);
        expect(kindOfColor(255, 216, 128)).toBe(SurfaceKind.None);
    });
    test('joints are too dark to tell', () => {
        expect(kindOfColor(9, 8, 8)).toBe(-1);
    });
    test('player colours are paint whatever they look like, and read the same for every player', () => {
        const red = readPalette(createPalette([200, 30, 20])), blue = readPalette(createPalette([20, 60, 220]));
        for (let index = 16; index < 32; index++) {
            expect(red.kinds[index]).toBe(SurfaceKind.Paint);
            expect(blue.kinds[index]).toBe(SurfaceKind.Paint);
            expect(blue.tones[index]).toBe(red.tones[index]);
        }
    });
});

describe('SurfaceReader', () => {
    test('knows the roof of a box from its walls', () => {
        const { reader, at } = readSurface(metalBox(SIZE, RISE));
        for (const [dx, dy] of [[0, 0], [-6, 0], [6, 2], [0, -4]]) {
            expect(at(reader.up, ROOF[0] + dx, ROOF[1] + dy)).toBeGreaterThan(FACES_SKY);
            expect(at(reader.up, LEFT[0] + dx, LEFT[1] + dy)).toBeLessThan(FACES_SKY);
            expect(at(reader.up, RIGHT[0] + dx, RIGHT[1] + dy)).toBeLessThan(FACES_SKY);
        }
    });
    test('counts the rows from the ledge down and from the foot up', () => {
        const { reader, at } = readSurface(metalBox(SIZE, RISE));
        const [x, y] = LEFT;
        expect(at(reader.run, x, y + 5) - at(reader.run, x, y)).toBe(5);
        expect(at(reader.foot, x, y) - at(reader.foot, x, y + 5)).toBe(5);
        expect(at(reader.run, ROOF[0], ROOF[1])).toBe(0);
    });
    test('a dot of another colour belongs to what is around it, joints too', () => {
        const picture = drawBox(40, 20, (side, u, v) => (side === 'roof' ? INK.stone : u === 6 && v === 9 ? INK.wood : u === 12 ? INK.dark : INK.light));
        const { reader, at } = readSurface(picture);
        expect(at(reader.kind, 6, 10 + 3 + 9)).toBe(SurfaceKind.Metal);
        expect(at(reader.kind, 12, 16 + 8)).toBe(SurfaceKind.Metal);
        expect(at(reader.kind, 20, 10)).toBe(SurfaceKind.Masonry);
    });
    test('takes any picture, also empty and very small ones', () => {
        for (const [width, height] of [[1, 1], [2, 1], [1, 40], [300, 3]]) {
            for (const index of [0, INK.light]) {
                expect(() => readSurface({ imageData: new Uint8Array(width * height).fill(index), width, height })).not.toThrow();
            }
        }
    });
});

describe('Wear map', () => {
    const { target, at } = paintMap(metalBox(SIZE, RISE));
    test('every share of the surface can be reached', () => {
        const orders = Array.from({ length: target.length / 4 }, (_, i) => target[i * 4]).filter(Boolean).sort((a, b) => a - b);
        for (const share of [0.1, 0.25, 0.5, 0.75]) {
            const worn = orders.filter((order) => order > 255 * (1 - share)).length / orders.length;
            expect(Math.abs(worn - share)).toBeLessThan(0.03);
        }
    });
    test('snow lies on the roof and on the upper edge, and not on walls', () => {
        expect(at(ROOF[0], ROOF[1]).snow).toBeGreaterThan(0);
        expect(at(SIZE / 2, 0).snow).toBeGreaterThan(at(ROOF[0], ROOF[1] + 6).snow);
        expect(at(LEFT[0], LEFT[1]).snow).toBe(0);
        expect(at(RIGHT[0], RIGHT[1]).snow).toBe(0);
    });
    test('snow hangs over the edge and rounds the corners only when it is thick', () => {
        const edge = Math.floor(SIZE / 4 + LEFT[0] / 2);
        const overhang = Array.from({ length: 12 }, (_, dy) => at(LEFT[0], edge - 4 + dy)).find(({ run }) => run === 1)!;
        expect(overhang.snow).toBeGreaterThan(0);
        expect(overhang.snow).toBeLessThan(255 * 0.4);
        const corner = [0, 1, 2, 3].map((dy) => at(SIZE / 4, Math.floor(SIZE / 8) - 1 - dy).snow);
        expect(corner.some((snow) => snow > 0 && snow < 255 * 0.4)).toBe(true);
    });
    test('the warm mouth of a chimney stays free of snow', () => {
        const width = 40, imageData = new Uint8Array(width * 50);
        const fill = (left: number, top: number, right: number, bottom: number, index: number) => {
            for (let y = top; y < bottom; y++) {
                imageData.fill(index, y * width + left, y * width + right);
            }
        };
        fill(0, 30, 40, 50, INK.stone);
        fill(14, 4, 26, 30, INK.brick);
        fill(14, 4, 26, 11, INK.light);
        const closed = paintMap({ imageData: imageData.slice(), width, height: 50 });
        fill(17, 6, 23, 9, INK.dark);
        const open = paintMap({ imageData, width, height: 50 });
        expect(closed.at(20, 7).snow).toBeGreaterThan(0);
        expect([open.at(20, 7).snow, open.at(20, 5).snow]).toEqual([0, 0]);
    });
    test('the road on a bridge is no metal, and goes on where the picture ends', () => {
        const plate = drawBox(80, 0, () => INK.light), metal = paintMap(plate), road = paintMap(plate, 0, 0, true);
        expect(metal.at(40, 20).kind).toBe(SurfaceKind.Metal);
        expect(road.at(40, 20).kind).toBe(SurfaceKind.Masonry);
        const above = Math.floor(80 / 4 - 20 / 2) - 1;
        expect(metal.at(20, above).snow).toBeLessThan(255 * 0.4);
        expect(road.at(20, above).snow).toBe(255);
        expect(road.at(2, 2).snow).toBe(0);
    });
    test('glass, lamps and empty places never rust', () => {
        const pane = paintMap(drawBox(40, 20, (side) => (side === 'roof' ? INK.light : side === 'left' ? INK.glass : INK.lamp)));
        expect(pane.at(10, 25).wear).toBe(0);
        expect(pane.at(30, 25).wear).toBe(0);
        expect(pane.at(0, 0).wear).toBe(0);
        expect(pane.at(20, 10).wear).toBeGreaterThan(0);
    });
    test('the pattern goes on over the border of two pictures of the same object', () => {
        const box = metalBox(120, 20), cut = 40, width = box.width - cut;
        const rows = Array.from({ length: box.height }, (_, y) => [...box.imageData.subarray(y * box.width + cut, (y + 1) * box.width)]);
        const whole = paintMap(box, 7, 9), part = paintMap({ imageData: Uint8Array.from(rows.flat()), width, height: box.height }, 7 + cut, 9);
        let same = 0;
        for (let x = 10; x < 30; x++) {
            same += Math.abs(part.at(x, 30).snow - whole.at(x + cut, 30).snow) < 12 ? 1 : 0;
        }
        expect(same).toBeGreaterThan(17);
    });
});

describe('WearAtlas', () => {
    const FILLED = 7;
    const place = (atlas: WearAtlas, width: number, height: number, owner: object = {}) => atlas.place(owner, width, height, function* (target, targetWidth, left, top) {
        for (let y = 0; y < height; y++) {
            target.fill(FILLED, ((top + y) * targetWidth + left) * 4, ((top + y) * targetWidth + left + width) * 4);
            yield;
        }
    });
    test('gives every owner its own place and draws the maps later', () => {
        const atlas = new WearAtlas(1024), sizes = [[80, 30], [60, 40], [80, 30], [200, 3]], owners = sizes.map(() => ({}));
        const places = sizes.map(([width, height], i) => place(atlas, width, height, owners[i])!);
        expect(place(atlas, 80, 30, owners[0])).toBe(places[0]);
        expect(atlas.isBusy).toBe(true);
        while (atlas.isBusy) {
            atlas.work(5);
        }
        const { data, width } = atlas.texture.value.image as unknown as { data: Uint8Array; width: number };
        expect(width).toBe(1024);
        // No map covers a part of another one.
        expect(data.filter((value) => value === FILLED).length).toBe(4 * sizes.reduce((sum, [w, h]) => sum + w * h, 0));
    });
    test('sends the whole texture at first and after a lost context, then only the new maps', () => {
        const atlas = new WearAtlas(1024);
        const draw = (height: number) => {
            place(atlas, 500, height);
            while (atlas.isBusy) {
                atlas.work(5);
            }
            const { value: texture } = atlas.texture, parts = texture.updateRanges.length;
            texture.clearUpdateRanges();
            texture.onUpdate!(texture);
            return parts;
        };
        expect([draw(30), draw(20)]).toEqual([0, 20]);
        atlas.invalidate();
        expect([draw(10), draw(5)]).toEqual([0, 5]);
        // The larger texture is a new one for the graphics card, which needs the older maps as well.
        expect([400, 400, 200, 7].map(draw)).toEqual([400, 400, 0, 7]);
        expect(atlas.texture.value.image.height).toBe(1024);
    });
    test('has a limit', () => {
        const atlas = new WearAtlas(1024);
        expect(place(atlas, 600, 10)).toBeUndefined();
        const places = Array.from({ length: 12 }, () => place(atlas, 500, 400));
        expect(places.filter(Boolean).length).toBe(4);
        atlas.clear();
        expect(atlas.isBusy).toBe(false);
        expect(place(atlas, 500, 400)).toBeDefined();
    });
    test('takes the other half of its memory when it is needed, and loses no map on the way', () => {
        const atlas = new WearAtlas(1024), image = () => atlas.texture.value.image as unknown as { data: Uint8Array; height: number };
        place(atlas, 500, 400);
        place(atlas, 500, 400);
        let now = 0;
        const clock = spyOn(performance, 'now').mockImplementation(() => now++);
        atlas.work(10);
        clock.mockRestore();
        expect(atlas.isBusy).toBe(true);
        expect(image().height).toBe(512);
        // One map is half finished at this moment.
        place(atlas, 500, 200);
        while (atlas.isBusy) {
            atlas.work(5);
        }
        expect(image().height).toBe(1024);
        expect(image().data.filter((value) => value === FILLED).length).toBe(4 * 500 * 1000);
    });
    test('the materials see a new texture without being told', () => {
        const atlas = new WearAtlas(1024), uniform = atlas.texture;
        expect(uniform.value).toBeInstanceOf(THREE.DataTexture);
        const before = uniform.value;
        place(atlas, 10, 10);
        atlas.work(50);
        expect(atlas.texture).toBe(uniform);
        expect(uniform.value).not.toBe(before);
    });
});
