import { parseModelPack, VERTEX_BYTES, VertexOffset, type ModelPack, type PackIndex } from './ModelPack';
import { createSizes, type PackPicture } from './readPicture';
import { unseal } from './unseal';
/** Older packs do not say how many sizes of their picture keep the models apart. */
const OLD_SIZES = 2;
/** A pack as it goes to the graphics card. Only plain arrays, so that a worker can make it and hand it over. */
export interface PackData {
    name: string;
    index: PackIndex;
    picture: PackPicture;
    indices: Uint16Array | Uint32Array;
    /** Four, four, four and two numbers per vertex. */
    position: Int16Array;
    part: Uint8Array;
    normal: Int8Array;
    texel: Uint16Array;
}
/** What is wanted of a pack. */
export interface PackOrder {
    name: string;
    /** Absolute address of its file. It has to change with the content: a file that the browser already has is not asked for again. */
    url: string;
    /** So many of the largest sizes of its picture are left out. */
    skip: number;
}
export async function readPack({ name, url, skip }: PackOrder): Promise<PackData> {
    const response = await fetch(url, { cache: 'force-cache' });
    if (!response.ok) {
        throw new Error(`${url}: ${response.status}`);
    }
    const { index, bin, picture } = await unseal(await response.arrayBuffer()), [width, height] = index.atlas;
    return arrangePack(parseModelPack(name, index, bin), createSizes(picture, width, height, index.pictureLevels ?? OLD_SIZES, skip));
}
export function arrangePack({ name, index, vertices: bytes, indices }: ModelPack, picture: PackPicture): PackData {
    const count = index.vertices, view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const position = new Int16Array(count * 4), part = new Uint8Array(count * 4), normal = new Int8Array(count * 4), texel = new Uint16Array(count * 2);
    for (let i = 0; i < count; i++) {
        const from = i * VERTEX_BYTES, to = i * 4;
        for (let axis = 0; axis < 3; axis++) {
            position[to + axis] = view.getInt16(from + VertexOffset.Position + axis * 2, true);
            normal[to + axis] = view.getInt8(from + VertexOffset.Normal + axis);
        }
        part[to] = bytes[from + VertexOffset.Part];
        part[to + 1] = bytes[from + VertexOffset.Kind];
        part[to + 2] = bytes[from + VertexOffset.Sway];
        texel[i * 2] = view.getUint16(from + VertexOffset.Texel, true);
        texel[i * 2 + 1] = view.getUint16(from + VertexOffset.Texel + 2, true);
    }
    return { name, index, picture, indices, position, part, normal, texel };
}
/** What can be handed over instead of being copied. */
export function getBuffers({ picture, indices, position, part, normal, texel }: PackData): ArrayBuffer[] {
    const arrays = [...picture.levels, indices, position, part, normal, texel];
    return [...new Set(arrays.map(({ buffer }) => buffer as ArrayBuffer))];
}
