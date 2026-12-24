import * as THREE from "three";
import { hash, lumps } from "./noise";
import { WearAtlas } from "./WearAtlas";
export enum WeatheringLevel {
    /** Everything stays as it was built. */
    Off,
    /** Rust and snow in one tone each. */
    Simple,
    Full
}
/** Width and height of the pattern that makes two buildings of the same type different. */
const GRAIN = 64;
export const TONES = 8;
/** Colours the weather brings along, dark to light. The brightness of the place below decides which one is taken. */
const RAMPS = [
    /* rust */ [0x1d0b05, 0x321307, 0x4c1f0a, 0x692e0e, 0x874015, 0xa5591c, 0xc4773a, 0xdc9c62],
    /* snow */ [0x5d7488, 0x7389a0, 0x8fa6ba, 0xadc3d2, 0xc6d8e3, 0xdbe8ee, 0xeef5f8, 0xffffff],
    /* dirt */ [0x0e0b08, 0x1c1610, 0x2f261b, 0x453929, 0x5c4d39, 0x75644c, 0x8f7d62, 0xab997c],
    /* moss */ [0x0d1108, 0x161d0c, 0x222c12, 0x31401a, 0x435623, 0x586d2d, 0x72883b, 0x92a452],
    /* verdigris */ [0x0c1a17, 0x15302a, 0x20493f, 0x2f6455, 0x44806c, 0x5f9b85, 0x82b6a0, 0xaacfbc],
    /* old wood */ [0x141210, 0x25221f, 0x393530, 0x4f4a44, 0x67615a, 0x827b72, 0x9e978d, 0xbab3a8],
    /* soot */ [0x050506, 0x090909, 0x0f0e0d, 0x171513, 0x211e1b, 0x2d2925, 0x3c3731, 0x4e4841],
    /* dust */ [0x24170c, 0x3b2814, 0x57401f, 0x74592f, 0x927343, 0xaf8f5b, 0xc9ab77, 0xdfc798],
] as const;
export enum Tone {
    Rust,
    Snow,
    Dirt,
    Moss,
    Verdigris,
    OldWood,
    Soot,
    Dust
}
/**
 * State of an object: rust clock when it was new, fallen snow when it was free of it, how burnt it is from 0 to 1,
 * and a number for its pattern plus how much of the snow it has shaken off, below 1.
 */
export type Wear = THREE.Vector4;
/** As old as the match. */
export const PLAIN_WEAR: Wear = new THREE.Vector4();
/**
 * State of the weather for all materials that stand in the open. The materials share these uniforms, so nothing has
 * to be written per object while time goes by: an object only has its dates, see `Wear`.
 */
export const weathering = {
    atlas: new WearAtlas(2048),
    /** Rust clock, snow on the ground from 0 to 1, snow that has fallen since the start, `WeatheringLevel` */
    clock: { value: new THREE.Vector4(0, 0, 0, WeatheringLevel.Off) },
    /** Wetness, rain, dust, seconds */
    sky: { value: new THREE.Vector4() },
    /** Each from 0 to 1: water that runs down, marks it has left, icicles, whether things get wet or dry up */
    flow: { value: new THREE.Vector4() },
    /** Each from 0 to 1: ice on everything that stands, length of the icicles, how much light glitters in it */
    frost: { value: new THREE.Vector4() },
    grain: { value: createGrain() },
    tones: { value: createTones() },
};
function createGrain(): THREE.DataTexture {
    const data = new Uint8Array(GRAIN * GRAIN * 4);
    for (let y = 0, i = 0; y < GRAIN; y++) {
        for (let x = 0; x < GRAIN; x++) {
            data[i++] = 255 * (0.65 * lumps(x / 4, y / 2, 11, GRAIN / 4) + 0.35 * hash(x, y, 12));
            data[i++] = 255 * (0.7 * lumps(x / 16, y / 8, 13, 4) + 0.3 * lumps(x / 8, y / 4, 14, 8));
            data[i++] = 255 * hash(x, 0, 15);
            data[i++] = 255 * hash(x, y, 16);
        }
    }
    return createTable(data, GRAIN, GRAIN);
}
function createTones(): THREE.DataTexture {
    const data = new Uint8Array(RAMPS.length * TONES * 4);
    RAMPS.forEach((ramp, row) => ramp.forEach((color, tone) => {
        data.set([color >> 16, (color >> 8) & 255, color & 255, 255], (row * TONES + tone) * 4);
    }));
    const texture = createTable(data, TONES, RAMPS.length);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}
function createTable(data: Uint8Array, width: number, height: number): THREE.DataTexture {
    const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
    texture.minFilter = texture.magFilter = THREE.NearestFilter;
    texture.needsUpdate = true;
    return texture;
}
/** Hands the shared state to a compiled material. */
export function shareWeathering(uniforms: { [name: string]: THREE.IUniform }): void {
    uniforms.wearMap = weathering.atlas.texture;
    uniforms.wearGrain = weathering.grain;
    uniforms.wearTones = weathering.tones;
    uniforms.wearClock = weathering.clock;
    uniforms.wearSky = weathering.sky;
    uniforms.wearFlow = weathering.flow;
    uniforms.wearFrost = weathering.frost;
}
