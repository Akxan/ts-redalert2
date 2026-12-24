import { deflateRawSync, deflateSync } from 'node:zlib';
import { expect, test } from 'bun:test';
import { inflate } from '@/platform/inflate';

const content = new TextEncoder().encode('Kirov reporting. '.repeat(500));
const packed = { deflate: new Uint8Array(deflateSync(content)), 'deflate-raw': new Uint8Array(deflateRawSync(content)) };

for (const packing of ['deflate', 'deflate-raw'] as const) {
    test(`${packing}: the browser and our own program give the same bytes`, async () => {
        const bytes = packed[packing], parts = [bytes.subarray(0, 7), bytes.subarray(7)];
        expect(await inflate(parts, packing)).toEqual(content);
        expect(await inflate(parts, packing, null)).toEqual(content);
    });

    test(`${packing}: damaged bytes are an error in both`, async () => {
        const damaged = packed[packing].slice(0, 20);
        await expect(inflate([damaged], packing)).rejects.toThrow();
        await expect(inflate([damaged], packing, null)).rejects.toThrow();
    });
}
