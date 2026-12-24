import { Crc32 } from '@/data/Crc32';
import { ByteReader, ByteWriter, ProtocolError } from './ByteStream';
import { MAX_MAP_BYTES } from './gameOptions';

/** First byte of a message that carries a piece of a map; messages of a match use lower numbers. */
export const MAP_CHUNK_KIND = 64;
const CHUNK_BYTES = 32 * 1024;

export interface MapChunk {
    digest: string;
    size: number;
    offset: number;
    data: Uint8Array;
}

export function isMapChunk(bytes: Uint8Array): boolean {
    return bytes[0] === MAP_CHUNK_KIND;
}

/** One message of a map transfer; offsets go up in steps of the returned data length. */
export function encodeMapChunk(map: Uint8Array, digest: string, offset: number): Uint8Array {
    return new ByteWriter(CHUNK_BYTES + 32)
        .u8(MAP_CHUNK_KIND)
        .text(digest)
        .varint(map.length)
        .varint(offset)
        .block(map.subarray(offset, offset + CHUNK_BYTES))
        .finish();
}

export function nextMapOffset(offset: number): number {
    return offset + CHUNK_BYTES;
}

export function decodeMapChunk(bytes: Uint8Array): MapChunk {
    const input = new ByteReader(bytes);
    if (input.u8() !== MAP_CHUNK_KIND) {
        throw new ProtocolError('Not a piece of a map');
    }
    const chunk = {
        digest: input.text(8), size: input.varint(MAX_MAP_BYTES), offset: input.varint(MAX_MAP_BYTES), data: input.block(CHUNK_BYTES),
    };
    input.end();
    return chunk;
}

export function digestMap(bytes: Uint8Array): string {
    return Crc32.calculateCrc(bytes).toString(16);
}

/** Puts a map together again. Only the map that is expected is taken, and only complete and unchanged. */
export class MapReceiver {
    private readonly bytes: Uint8Array;
    private received = 0;

    constructor(readonly digest: string, size: number) {
        if (size < 1 || size > MAX_MAP_BYTES) {
            throw new ProtocolError(`Map of ${size} bytes`);
        }
        this.bytes = new Uint8Array(size);
    }

    get percent(): number {
        return Math.floor(this.received / this.bytes.length * 100);
    }

    /** Returns the map once its last piece has arrived. A transfer that begins again starts from the front. */
    add(chunk: MapChunk): Uint8Array | undefined {
        if (chunk.digest !== this.digest || chunk.size !== this.bytes.length) {
            throw new ProtocolError('Piece of another map');
        }
        if (chunk.offset === 0) {
            this.received = 0;
        }
        if (chunk.offset !== this.received || !chunk.data.length || chunk.offset + chunk.data.length > this.bytes.length) {
            throw new ProtocolError('Piece of a map in the wrong place');
        }
        this.bytes.set(chunk.data, chunk.offset);
        this.received += chunk.data.length;
        if (this.received < this.bytes.length) {
            return undefined;
        }
        if (digestMap(this.bytes) !== this.digest) {
            throw new ProtocolError('Map arrived damaged');
        }
        return this.bytes;
    }
}
