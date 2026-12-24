/** How the bytes are packed: the inside of a PNG, or a file of a ZIP archive. */
export type Packing = 'deflate' | 'deflate-raw';
/** Safari can do it since 16.4 and Firefox since 113. Chrome learned the second kind later than the first. */
function createStream(packing: Packing): DecompressionStream | null {
    try {
        return new DecompressionStream(packing);
    }
    catch {
        return null;
    }
}
/**
 * Unpacks the parts of a file, one after the other as if they were one.
 * @param stream Works outside of the main thread. Without one our own program does it, which is loaded only then.
 */
export async function inflate(parts: Uint8Array[], packing: Packing = 'deflate', stream = createStream(packing)): Promise<Uint8Array> {
    const packed = new Blob(parts as BlobPart[]);
    if (stream) {
        return new Uint8Array(await new Response(packed.stream().pipeThrough(stream)).arrayBuffer());
    }
    const { inflateSync, unzlibSync } = await import('three/examples/jsm/libs/fflate.module.js');
    return (packing === 'deflate' ? unzlibSync : inflateSync)(new Uint8Array(await packed.arrayBuffer()));
}
