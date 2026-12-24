import { describe, expect, test } from 'bun:test';
import { DataStream } from '@/data/DataStream';
import { ShpFile } from '@/data/ShpFile';
import { VirtualFile } from '@/data/vfs/VirtualFile';

/** A sprite file with frames of 2 x 2 pixels, each of them stored as it is. */
function createFile(frames: number[][]): VirtualFile {
    const head = 8 + frames.length * 24, view = new DataView(new ArrayBuffer(head + frames.length * 4));
    [0, 2, 2, frames.length].forEach((value, i) => view.setInt16(i * 2, value, true));
    frames.forEach((pixels, i) => {
        const at = 8 + i * 24, start = head + i * 4;
        view.setInt16(at + 4, 2, true);
        view.setInt16(at + 6, 2, true);
        view.setUint8(at + 8, 1);
        view.setInt32(at + 20, start, true);
        pixels.forEach((color, pixel) => view.setUint8(start + pixel, color));
    });
    return new VirtualFile(new DataStream(view.buffer), 'test.shp');
}

describe('ShpFile', () => {
    test('unpacks a frame when somebody looks at it, and only once', () => {
        const file = createFile([[1, 2, 3, 4], [5, 6, 7, 8], [0, 9, 0, 9]]), stream = file.stream as DataStream;
        let reads = 0;
        const read = stream.readUint8Array.bind(stream);
        stream.readUint8Array = (...values: Parameters<typeof read>) => {
            reads++;
            return read(...values);
        };
        const shp = ShpFile.fromVirtualFile(file);
        expect([shp.numImages, shp.getImage(1).width, shp.getImage(1).isEmpty, reads]).toEqual([3, 2, false, 0]);
        expect([...shp.getImage(2).imageData]).toEqual([0, 9, 0, 9]);
        expect([...shp.getImage(1).imageData]).toEqual([5, 6, 7, 8]);
        expect(shp.getImage(1).imageData).toBe(shp.getImage(1).imageData);
        expect(reads).toBe(2);
    });

    test('a damaged frame is an empty one and does not stop the match', () => {
        const file = createFile([[1, 2, 3, 4]]), stream = file.stream as DataStream;
        const shp = ShpFile.fromVirtualFile(file);
        stream.readUint8Array = () => {
            throw new Error('damaged');
        };
        const { error } = console;
        console.error = () => { };
        try {
            expect([...shp.getImage(0).imageData]).toEqual([0, 0, 0, 0]);
        }
        finally {
            console.error = error;
        }
    });
});
