import { performance } from 'node:perf_hooks';

const SLICE_BYTES = 16 * 1024;

/**
 * Keeps all downloads together below a rate while a match is running. Somebody who opens the page for the first time
 * would otherwise fill the line of the server, and the turns of the others would wait behind his files.
 */
export class DownloadPacer {
    private readonly bytesPerMilli: number;
    private freeAt = 0;

    constructor(megabitsPerSecond: number, private readonly isNeeded: () => boolean) {
        this.bytesPerMilli = megabitsPerSecond * 1000 / 8;
    }

    async *pace(chunks: AsyncIterable<Uint8Array>): AsyncGenerator<Uint8Array> {
        for await (const chunk of chunks) {
            if (!this.bytesPerMilli || !this.isNeeded()) {
                yield chunk;
                continue;
            }
            for (let at = 0; at < chunk.length; at += SLICE_BYTES) {
                const slice = chunk.subarray(at, at + SLICE_BYTES);
                await this.waitForTurn(slice.length);
                yield slice;
            }
        }
    }

    private waitForTurn(bytes: number): Promise<void> {
        const now = performance.now(), start = Math.max(now, this.freeAt);
        this.freeAt = start + bytes / this.bytesPerMilli;
        return new Promise((resolve) => setTimeout(resolve, start - now));
    }
}
