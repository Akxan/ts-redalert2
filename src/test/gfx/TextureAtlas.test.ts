import { describe, expect, test } from 'bun:test';
import { IndexedBitmap } from '@/data/Bitmap';
import { TextureAtlas } from '@/engine/gfx/TextureAtlas';

/** A picture from text, "." is transparent and digits are palette indices. */
function draw(...rows: string[]): IndexedBitmap {
    return new IndexedBitmap(rows[0].length, rows.length, Uint8Array.from(rows.join(''), (char) => (char === '.' ? 0 : Number(char))));
}
function pack(...images: IndexedBitmap[]) {
    const atlas = new TextureAtlas();
    atlas.pack(images);
    const { data, width } = atlas.getTexture().image as unknown as { data: Uint8Array; width: number };
    const read = (image: IndexedBitmap, channel: number) => {
        const { x: left, y: top } = atlas.getImageRect(image);
        return Array.from({ length: image.height }, (_, y) =>
            Array.from({ length: image.width }, (_, x) => data[((top + y) * width + left + x) * 2 + channel]));
    };
    return { index: (image: IndexedBitmap) => read(image, 0), snow: (image: IndexedBitmap) => read(image, 1) };
}

describe('TextureAtlas', () => {
    test('keeps the palette indices of every picture', () => {
        const house = draw('..1..', '.232.', '44444');
        const mast = draw('5', '6', '7', '8');
        const { index } = pack(house, mast);
        expect(index(house)).toEqual([[0, 0, 1, 0, 0], [0, 2, 3, 2, 0], [4, 4, 4, 4, 4]]);
        expect(index(mast)).toEqual([[5], [6], [7], [8]]);
    });

    test('snow holds best on edges below the sky, less on walls and never where nothing is', () => {
        const tower = new IndexedBitmap(1, 200, new Uint8Array(200).fill(9));
        const [first, ...rest] = pack(tower).snow(tower).flat();
        expect(first).toBe(255);
        rest.reduce((previous, value) => {
            expect(value).toBeLessThanOrEqual(previous);
            return value;
        }, first);
        expect(rest.at(-1)).toBe(1);
        const house = draw('.1.', '111');
        expect(pack(house).snow(house)).toEqual([[0, 255, 0], [255, 230, 255]]);
    });

    test('a ledge under a real gap catches snow, one below a tiny hole does not', () => {
        const gap = draw('1', '.', '.', '1');
        const hole = draw('1', '.', '1');
        expect(pack(gap).snow(gap).flat()).toEqual([255, 0, 0, 255]);
        expect(pack(hole).snow(hole).flat()).toEqual([255, 0, 230]);
    });
});
