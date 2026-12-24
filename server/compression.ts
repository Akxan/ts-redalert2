import { extname } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';

const compressBrotli = promisify(brotliCompress);
const compressGzip = promisify(gzip);

export type Encoding = 'br' | 'gzip';
/** Ending of a compressed copy that lies beside its file, best encoding first. */
export const COPY_SUFFIXES: Readonly<Record<Encoding, string>> = { br: '.br', gzip: '.gz' };

/** Other files, above all pictures and sounds, are compressed in themselves. */
const TYPES = new Set(['.html', '.js', '.mjs', '.css', '.json', '.map', '.txt', '.ini', '.svg', '.ttf', '.wasm', '.csf', '.mix', '.bin']);
const MIN_BYTES = 1024;

export function isWorthCompressing(path: string, size: number): boolean {
    return size >= MIN_BYTES && TYPES.has(extname(path).toLowerCase());
}

/**
 * @param brotliQuality 11 needs more than a second of processor time per megabyte, 9 a fifth of it
 * @returns Only the encodings that make the file smaller
 */
export async function compress(bytes: Uint8Array, brotliQuality: number): Promise<Partial<Record<Encoding, Uint8Array>>> {
    const [br, gz] = await Promise.all([
        compressBrotli(bytes, {
            params: { [constants.BROTLI_PARAM_QUALITY]: brotliQuality, [constants.BROTLI_PARAM_SIZE_HINT]: bytes.length },
        }),
        compressGzip(bytes, { level: 9 }),
    ]);
    return { ...(br.length < bytes.length && { br }), ...(gz.length < bytes.length && { gzip: gz }) };
}
