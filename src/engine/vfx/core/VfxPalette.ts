import * as THREE from "three";
import { getPoisonRamps, RAD_GREEN } from "./poisonColors";
/** The colours of the 8-bit style, dark to light. Effects use nothing else. */
export const RAMPS = {
    ink: [0x050608, 0x0b0e12, 0x141a20, 0x1f2830, 0x2e3a44],
    steel: [0x46545f, 0x66767f, 0x8f9ea3, 0xbcc8c8, 0xe8efe9],
    olive: [0x151a0e, 0x232c16, 0x39471f, 0x566b2c, 0x7f9640, 0xb0c35e],
    amber: [0x5a2f05, 0x94540a, 0xd1870f, 0xffb42a, 0xffd966, 0xfff3b8],
    red: [0x2a0606, 0x560d0b, 0x8e1712, 0xc92a1c, 0xef5136, 0xff8f62],
    blue: [0x07142b, 0x0f2a52, 0x1c4a86, 0x2f76bd, 0x5cabe6, 0xa9def7],
    green: [0x062312, 0x0c4722, 0x177a35, 0x33b34a, 0x7ee06a, 0xd0f8a6],
    fire: [0x3a0d05, 0x7d1c06, 0xc9400a, 0xf3790f, 0xffb52b, 0xffe777, 0xfffbe0],
    smoke: [0x12110f, 0x24221f, 0x3a3733, 0x55514b, 0x77726a, 0xa09b91, 0xcbc7bd],
    earth: [0x24170c, 0x40290f, 0x654419, 0x8d6629, 0xb98f47, 0xdcbf7d],
    snow: [0x5d7488, 0x86a0b2, 0xb3c9d6, 0xdbe8ee, 0xffffff],
    skin: [0x4a2616, 0x7d4a2b, 0xb87a4e, 0xe3b083],
    team: [0x3b1512, 0x6e201a, 0xa82d22, 0xd8432f, 0xf4745a],
} as const;
export type RampName = keyof typeof RAMPS;
/** Water with earth in it. */
const MURKY = [0x17130e, 0x231c15, 0x32281e, 0x43372a, 0x5a4a39, 0x776550, 0xa39079, 0xe4d8c3];
const OLD_BLOOD = [0x0a0304, 0x15060a, 0x24080c, 0x380d10];
/** The gas of rotten bodies. */
const ROTTEN_GAS = [0x12180b, 0x29331a, 0x475427, 0x687737, 0x89964b, 0xaab36c];
/** Water with a lot of blood in it. */
const BLOODY = [0x1c0505, 0x2f0908, 0x440e0b, 0x5a140f, 0x701d16, 0x872b21, 0xa24538, 0xc27464];
/** Position of every ramp colour in the master palette, e.g. `INK.steel[2]`. */
export const INK = (() => {
    const result = {} as Record<RampName, number[]>;
    let index = 1;
    for (const name of Object.keys(RAMPS) as RampName[]) {
        result[name] = RAMPS[name].map(() => index++);
    }
    return result;
})();
/** Shapes that are recoloured per use are drawn with the tones 1 to 8. */
export const TONES = 8;
export const PALETTE_SIZE = 256;
/** From here on a ramp runs through its colours once more, without steps and out of the dark: for light. */
const SOFT_TONES = 128;
export const MAX_ROWS = 128;
const DARK_STEPS = [0.3, 0.52, 0.76, 1, 1.28];
/** What the colours of a ramp stand for. The 3D view paints smoke in another way than fire or water. */
export enum Family {
    /** No ramp: the colours of things. */
    None = 0,
    /** Smoke, dust, steam, sand, snow. */
    Air = 1,
    Fire = 2,
    Water = 3,
    Blood = 4,
    Electric = 5
}
/** Colour tables of all effects: one row of 256 colours each, index 0 is empty. */
export class VfxPalette {
    readonly texture: THREE.DataTexture;
    private data = new Uint8Array(PALETTE_SIZE * MAX_ROWS * 4);
    private rows = new Map<string, number>();
    /** Colours of the owners by row. */
    private owners = new Map<number, number>();
    private families = new Uint8Array(MAX_ROWS);
    constructor() {
        this.texture = new THREE.DataTexture(this.data, PALETTE_SIZE, MAX_ROWS, THREE.RGBAFormat, THREE.UnsignedByteType);
        // Whoever wants one colour fetches it, whoever paints smoke has two neighbours mixed.
        this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
        this.texture.generateMipmaps = false;
        this.texture.colorSpace = THREE.NoColorSpace;
        this.addMaster("master", RAMPS.team);
        const { smoke, fire, earth, snow, red, blue, green, steel, ink, amber } = RAMPS;
        this.addRamp("smoke", smoke);
        this.addRamp("oil", [ink[0], ink[1], smoke[0], smoke[1], smoke[2], smoke[3], smoke[4]]);
        this.addRamp("diesel", [smoke[1], smoke[2], smoke[2], smoke[3], smoke[3], smoke[4], smoke[5]]);
        this.addRamp("steam", [smoke[3], smoke[4], smoke[5], smoke[6], steel[3], steel[4]]);
        this.addRamp("dust", earth);
        this.addRamp("sand", [earth[2], earth[3], earth[4], earth[5], snow[3]]);
        this.addRamp("snow", snow);
        this.addRamp("fire", fire, Family.Fire);
        this.addRamp("burn", [smoke[0], smoke[1], fire[0], fire[1], fire[2], fire[3], fire[5], fire[6]], Family.Fire);
        this.addRamp("ember", [fire[0], fire[1], fire[1], fire[2], fire[2], fire[3], fire[4], fire[4]], Family.Fire);
        this.addRamp("blood", red.slice(0, 4), Family.Blood);
        // Of those who have been dead for a while: nearly black.
        this.addRamp("old-blood", OLD_BLOOD, Family.Blood);
        this.addRamp("rotten-gas", ROTTEN_GAS);
        this.addRamp("water", [blue[1], blue[2], blue[3], blue[4], blue[5], snow[3], snow[4]], Family.Water);
        this.addRamp("murky", MURKY, Family.Water);
        this.addRamp("bloody", BLOODY, Family.Water);
        this.addRamp("toxic", green);
        const poison = getPoisonRamps(RAD_GREEN);
        this.addRamp("acid", poison.acid, Family.Fire);
        this.addRamp("acid-cold", poison["acid-cold"], Family.Electric);
        this.addRamp("acid-fume", poison["acid-fume"]);
        this.addRamp("acid-slime", poison["acid-slime"], Family.Blood);
        this.addRamp("electric", [blue[1], blue[2], blue[3], blue[4], blue[5], snow[4]], Family.Electric);
        this.addRamp("gold", amber, Family.Fire);
        this.addRamp("metal", [ink[1], ink[3], ...steel]);
    }
    /** Row of a named palette. */
    row(name: string): number {
        const row = this.rows.get(name);
        if (row === undefined) {
            throw new Error(`Unknown effect palette "${name}"`);
        }
        return row;
    }
    /**
     * Master palette with the team tones of a player colour (0xRRGGBB).
     * @param paint What has become of that colour, by soot for example
     */
    teamRow(color: number, paint = color): number {
        const key = "team:" + paint;
        let row = this.rows.get(key);
        if (row === undefined) {
            row = this.addMaster(key, DARK_STEPS.map((step) => scaleColor(paint, step)));
            if (row === undefined) {
                return this.row("master");
            }
            this.owners.set(row, color);
        }
        return row;
    }
    /** Whose things have the colours of a row, as the colour of the player. For models. */
    ownerOf(row: number): number | undefined {
        return this.owners.get(row);
    }
    /** Only the colours of a ramp, from dark to light, have something between two of them. */
    familyOf(row: number): Family {
        return this.families[row];
    }
    /** Spreads up to 8 colours over the tones 1 to 8. A name that exists already keeps its colours. */
    addRamp(name: string, colors: readonly number[], family: Family = Family.Air): number | undefined {
        const existing = this.rows.get(name);
        if (existing !== undefined) {
            return existing;
        }
        const row = this.allocate(name);
        if (row !== undefined) {
            this.families[row] = family;
            // Tells it to the shaders, too.
            this.data[row * PALETTE_SIZE * 4 + 3] = 255;
            this.paintRamp(row, colors);
        }
        return row;
    }
    /** Gives a ramp other colours, because the rules of the match say so. */
    repaint(name: string, colors: readonly number[]): void {
        this.paintRamp(this.row(name), colors);
        this.texture.needsUpdate = true;
    }
    private paintRamp(row: number, colors: readonly number[]): void {
        const place = (tone: number) => ((tone - 1) / (TONES - 1)) * (colors.length - 1);
        for (let index = 1; index < SOFT_TONES; index++) {
            this.set(row, index, colors[Math.round(place(Math.min(index, TONES)))]);
        }
        for (let index = SOFT_TONES; index < PALETTE_SIZE; index++) {
            const tone = ((index - SOFT_TONES) / (PALETTE_SIZE - 1 - SOFT_TONES)) * TONES;
            const at = place(Math.max(1, tone));
            const below = Math.floor(at);
            this.set(row, index, scaleColor(mixColors(colors[below], colors[Math.min(below + 1, colors.length - 1)], at - below), Math.min(1, tone)));
        }
    }
    /**
     * Copies a palette of the game, for sprites cut out of the game's own images.
     * @param owner Colour of the player whose things have these colours
     */
    addGamePalette(key: string, getColor: (index: number) => number, owner?: number): number | undefined {
        const existing = this.rows.get(key);
        if (existing !== undefined) {
            return existing;
        }
        const row = this.allocate(key);
        if (row !== undefined) {
            for (let index = 1; index < PALETTE_SIZE; index++) {
                this.set(row, index, getColor(index));
            }
            if (owner !== undefined) {
                this.owners.set(row, owner);
            }
        }
        return row;
    }
    getColor(row: number, index: number): number {
        const offset = (row * PALETTE_SIZE + index) * 4;
        return (this.data[offset] << 16) | (this.data[offset + 1] << 8) | this.data[offset + 2];
    }
    dispose(): void {
        this.texture.dispose();
    }
    private addMaster(name: string, team: readonly number[]): number | undefined {
        const row = this.allocate(name);
        if (row !== undefined) {
            for (const ramp of Object.keys(RAMPS) as RampName[]) {
                const colors = ramp === "team" ? team : RAMPS[ramp];
                INK[ramp].forEach((index, i) => this.set(row, index, colors[i]));
            }
        }
        return row;
    }
    private allocate(name: string): number | undefined {
        if (this.rows.size >= MAX_ROWS) {
            return undefined;
        }
        const row = this.rows.size;
        this.rows.set(name, row);
        this.texture.needsUpdate = true;
        return row;
    }
    private set(row: number, index: number, color: number): void {
        const offset = (row * PALETTE_SIZE + index) * 4;
        this.data[offset] = color >> 16;
        this.data[offset + 1] = (color >> 8) & 255;
        this.data[offset + 2] = color & 255;
        this.data[offset + 3] = 255;
    }
}
/** Colour of light for a tone from 0 to 8, which may lie between two tones. */
export function softTone(value: number): number {
    return SOFT_TONES + Math.round((Math.min(TONES, Math.max(0, value)) / TONES) * (PALETTE_SIZE - 1 - SOFT_TONES));
}
function mixColors(from: number, to: number, share: number): number {
    const channel = (shift: number) => {
        const start = (from >> shift) & 255;
        return Math.round(start + (((to >> shift) & 255) - start) * share);
    };
    return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}
function scaleColor(color: number, factor: number): number {
    const channel = (shift: number) => Math.min(255, Math.round(((color >> shift) & 255) * factor));
    return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}
