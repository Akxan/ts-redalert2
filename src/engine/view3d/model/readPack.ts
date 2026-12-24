import { parseModelPack, VERTEX_BYTES, VertexOffset, type ModelPack, type PackIndex } from './ModelPack';
import { findLoose } from './cloth/findLoose';
import { readPackPicture, type PackPicture } from './readPicture';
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
/** @param folder Address of the folder with the packs */
export async function readPack(folder: string, name: string): Promise<PackData> {
    const [json, bin, png] = await Promise.all(['json', 'bin', 'png'].map(async (type) => {
        const response = await fetch(`${folder}/${name}.${type}`);
        if (!response.ok) {
            throw new Error(`${name}.${type}: ${response.status}`);
        }
        return response.arrayBuffer();
    }));
    return arrangePack(parseModelPack(name, new TextDecoder().decode(json), bin), await readPackPicture(png));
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
    findLoose(index, indices, position, normal, part);
    return { name, index, picture, indices, position, part, normal, texel };
}
/** What can be handed over instead of being copied. */
export function getBuffers({ picture, indices, position, part, normal, texel }: PackData): ArrayBuffer[] {
    const arrays = [picture.full, picture.half, indices, position, part, normal, texel];
    return [...new Set(arrays.map(({ buffer }) => buffer as ArrayBuffer))];
}
