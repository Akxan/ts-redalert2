import * as THREE from "three";
import { PALETTE_SIZE } from "../../core/VfxPalette";
/** Every row of the palette of solids: one outline, then glowing, charred and snowy tones, then the paints in all steps of light. */
export const OUTLINE = 1;
export const GLOW = 2;
export const GLOW_TONES = 6;
export const CHAR = 8;
export const CHAR_TONES = 5;
export const SNOW = 13;
export const SNOW_TONES = 3;
export const PAINT = 16;
const ROWS = 64;
const LANES = 4;
const OUTLINE_COLOR = 0x12151d;
/** Dark to light: what shows inside, along breaks and below the soot. */
const CORES = {
    metal: [0x0d0d10, 0x19181a, 0x282423, 0x3b322b, 0x54473a],
    stone: [0x141317, 0x252324, 0x3f3b37, 0x655e55, 0x8f8678],
    wood: [0x120e0d, 0x231913, 0x3d2a1a, 0x624527, 0x8a6638],
};
export type Core = keyof typeof CORES;
const SNOW_COLORS = [0x8fa8ba, 0xc3d5df, 0xf2f8fa];
/** How the light of the map falls on something. */
export enum Shading {
    /** A model without any light of its own. */
    Model = 0,
    /** A picture that was painted in the light it stands in, so only turning it changes its tones. */
    Picture = 1,
    /** Broken pieces of such a picture that lie at any angle. */
    Rubble = 2,
    /** A model that was made out of pictures from all sides. */
    Carved = 3
}
/** As bright as the match draws its models, with a little more shade so that their shape shows while they turn. */
const MODEL_LIGHTS = [0.96, 1.13, 1.3, 1.46, 1.62, 1.77];
const PICTURE_LIGHTS = [0.5, 0.74, 1, 1.24];
/** Brightness of each step of light, 1 leaves the colour as it is. */
const LIGHTS: Record<Shading, readonly number[]> = {
    [Shading.Model]: MODEL_LIGHTS, [Shading.Picture]: PICTURE_LIGHTS, [Shading.Rubble]: PICTURE_LIGHTS,
    [Shading.Carved]: PICTURE_LIGHTS,
};
/** Step of a picture that has not been turned. */
export const PICTURE_STEP = 2;
/** What the hot places of something shine with. */
const GLOWS = {
    fire: [0x5c1507, 0xa52d09, 0xe2580d, 0xff9a20, 0xffd55c, 0xfff5cc],
    electric: [0x15285e, 0x2450a8, 0x3f8be0, 0x74c4ff, 0xb8ebff, 0xf6ffff],
    toxic: [0x26220a, 0x57590a, 0x93a60c, 0xccf000, 0xe6ff66, 0xfbffd9],
};
export type Glow = keyof typeof GLOWS;
/** Which colours of a palette of the game something consists of. */
export interface PaintSet {
    /** Index in the palette of the game for each paint. */
    colors: readonly number[];
    /** First tone of the paint for every index in the palette of the game. */
    tones: Uint8Array;
    /** What is left of each tone after a fire: bright places stay brighter than dark ones. */
    charred: Uint8Array;
    /** One tone darker, for creases. */
    darker: Uint8Array;
    shading: Shading;
    /** Steps of light of each paint. */
    steps: number;
    core: Core;
}
/** Picks the paints for something that uses the given colours, rare ones are replaced by the most similar. */
export function choosePaints(used: ArrayLike<number>, getColor: (index: number) => number, shading: Shading, core: Core): PaintSet {
    const lights = LIGHTS[shading];
    const most = Math.floor((PALETTE_SIZE - PAINT) / lights.length);
    const counts = new Uint32Array(PALETTE_SIZE);
    for (let i = 0; i < used.length; i++) {
        counts[used[i]]++;
    }
    const ordered = Array.from(counts.keys()).filter((index) => index && counts[index]).sort((a, b) => counts[b] - counts[a]);
    const colors: number[] = [];
    for (let least = 48; colors.length < Math.min(most, ordered.length); least = least > 2 ? least * 0.6 : 0) {
        for (const index of ordered) {
            if (colors.length < most && colors.every((color) => getDistance(getColor(color), getColor(index)) >= least && color !== index)) {
                colors.push(index);
            }
        }
    }
    const tones = new Uint8Array(PALETTE_SIZE).fill(CHAR + 2);
    for (const index of ordered) {
        const distances = colors.map((color) => getDistance(getColor(color), getColor(index)));
        tones[index] = PAINT + distances.indexOf(Math.min(...distances)) * lights.length;
    }
    return { colors, tones, charred: createCharred(colors.map(getColor), lights.length), darker: createDarker(lights.length), shading, steps: lights.length, core };
}
function createCharred(colors: readonly number[], steps: number): Uint8Array {
    const result = new Uint8Array(PALETTE_SIZE).fill(CHAR);
    colors.forEach((color, paint) => {
        const brightness = ((color >> 16) * 0.3 + ((color >> 8) & 255) * 0.59 + (color & 255) * 0.11) / 255;
        for (let step = 0; step < steps; step++) {
            const light = 0.4 + (step / (steps - 1)) * 0.88;
            result[PAINT + paint * steps + step] = CHAR + Math.min(CHAR_TONES - 1, Math.floor(light * (0.9 + 3.1 * Math.sqrt(brightness)) - 0.35));
        }
    });
    return result;
}
interface Row {
    index: number;
    users: number;
    owner?: number;
}
/** Colours of all solids, one row for each kind of thing and owner. Rows are used again when nothing needs them any more. */
export class SolidPalette {
    readonly texture: THREE.DataTexture;
    private data = new Uint8Array(PALETTE_SIZE * ROWS * LANES);
    private rows = new Map<string, Row>();
    constructor() {
        this.texture = new THREE.DataTexture(this.data, PALETTE_SIZE, ROWS, THREE.RGBAFormat, THREE.UnsignedByteType);
        this.texture.minFilter = this.texture.magFilter = THREE.NearestFilter;
        this.texture.generateMipmaps = false;
        this.texture.colorSpace = THREE.NoColorSpace;
    }
    /**
     * Undefined when all rows are in use. Every call needs one of `release`.
     * @param owner Colour of the player, 0xRRGGBB. Models only need that
     */
    take(type: string, paints: PaintSet, getColor: (index: number) => number, glow: Glow = "fire", owner?: number): number | undefined {
        const key = `${type}:${glow}`;
        let row = this.rows.get(key);
        if (!row) {
            const index = this.findRow();
            if (index === undefined) {
                return undefined;
            }
            row = { index, users: 0, owner };
            this.rows.set(key, row);
            this.fill(index, paints, paints.colors.map(getColor), glow);
        }
        row.users++;
        return row.index;
    }
    /** For another piece with the same colours. */
    share(index: number): void {
        this.find(index)!.users++;
    }
    release(index: number): void {
        this.find(index)!.users--;
    }
    /** Colour of the player whose things have this row. */
    getOwner(index: number): number | undefined {
        return this.find(index)?.owner;
    }
    getColor(row: number, index: number): number {
        const offset = (row * PALETTE_SIZE + index) * LANES;
        return (this.data[offset] << 16) | (this.data[offset + 1] << 8) | this.data[offset + 2];
    }
    dispose(): void {
        this.texture.dispose();
    }
    private find(index: number): Row | undefined {
        for (const row of this.rows.values()) {
            if (row.index === index) {
                return row;
            }
        }
        return undefined;
    }
    private findRow(): number | undefined {
        if (this.rows.size < ROWS) {
            return this.rows.size;
        }
        for (const [key, { index, users }] of this.rows) {
            if (!users) {
                this.rows.delete(key);
                return index;
            }
        }
        return undefined;
    }
    private fill(row: number, { shading, core }: PaintSet, colors: readonly number[], glow: Glow): void {
        const lights = LIGHTS[shading];
        const { data } = this;
        const set = (index: number, color: number, light = 1) => {
            const offset = (row * PALETTE_SIZE + index) * LANES;
            for (let channel = 0; channel < 3; channel++) {
                data[offset + channel] = Math.min(255, ((color >> (16 - channel * 8)) & 255) * light);
            }
            data[offset + 3] = 255;
        };
        set(OUTLINE, OUTLINE_COLOR);
        GLOWS[glow].forEach((color, i) => set(GLOW + i, color));
        CORES[core].forEach((color, i) => set(CHAR + i, color));
        SNOW_COLORS.forEach((color, i) => set(SNOW + i, color));
        colors.forEach((color, paint) => lights.forEach((light, step) => set(PAINT + paint * lights.length + step, color, light)));
        this.texture.needsUpdate = true;
    }
}
function createDarker(steps: number): Uint8Array {
    const result = Uint8Array.from({ length: PALETTE_SIZE }, (_, index) => index);
    for (let index = CHAR + 1; index < SNOW; index++) {
        result[index] = index - 1;
    }
    for (let index = PAINT; index < PALETTE_SIZE; index++) {
        if ((index - PAINT) % steps) {
            result[index] = index - 1;
        }
    }
    return result;
}
function getDistance(a: number, b: number): number {
    const red = (a >> 16) - (b >> 16);
    const green = ((a >> 8) & 255) - ((b >> 8) & 255);
    const blue = (a & 255) - (b & 255);
    return Math.sqrt(red * red * 0.9 + green * green * 1.3 + blue * blue * 0.7);
}
