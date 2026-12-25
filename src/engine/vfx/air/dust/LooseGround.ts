import { Surface } from "../../core/GroundModel";
import type { VfxContext } from "../../core/VfxContext";
import { Footing } from "../../traffic/Footing";
import { dust } from "./Dust";
import { Grain } from "./DustClouds";
/** Places per side of a tile. */
const PARTS = 2;
const PART = 256 / PARTS;
/** World units per second along the ground at which the air begins to take the grains of a ground along: 7 m/s for dry sand. */
const HOLDS: Readonly<Record<Surface, number>> = {
    [Surface.Soil]: 430, [Surface.Grass]: 620, [Surface.Hard]: 380, [Surface.Rock]: 470, [Surface.Sand]: 370, [Surface.Snow]: 1e6, [Surface.Water]: 1e6,
};
/** Share of what a wheel throws up on a meadow that the air alone gets out from between the blades. It takes torn blades along instead, see `TornGrass`. */
const MEADOW = 0.7;
/** What fell down fresh lies looser than anything else, and soot is lighter than earth. */
const FRESH_HOLDS = 260;
/** Share of what lies there that one gust takes along. Sand has no end. */
const USED_UP: Readonly<Record<Surface, number>> = {
    [Surface.Soil]: 0.35, [Surface.Grass]: 1, [Surface.Hard]: 1, [Surface.Rock]: 0.7, [Surface.Sand]: 0, [Surface.Snow]: 0, [Surface.Water]: 0,
};
/** Seconds after which it lies there as before. */
const RETURNS = 200;
/** Dust and leaves on a roof, compared with an open road. */
const ROOF = 0.1;
const ROOF_HOLDS = 520;
/** Soot from which on the dust of the ground is black, and its colour. */
const SOOTY = 0.3;
const SOOT = 0x35302c;
/** Usual filling of a place, 255 = as much as can lie there. */
const USUAL = 127;
const DECK = 60;
/**
 * What lies loose on the ground: how much, in which colour, and how hard the air has to blow until it flies. What has been blown off
 * is gone for some minutes, so a helicopter that hovers above a road raises one cloud and not one after the other, and the dust of a
 * house that has come down lies around it until the next gust takes it along.
 */
export class LooseGround {
    /** 0 to 1, how much of it flies at once. */
    amount = 0;
    /** Speed of the air at which it begins to fly. */
    holds = 0;
    /** 0xRRGGBB */
    color = 0;
    grain = Grain.Dust;
    /** Height of the ground, or of the roof there. */
    y = 0;
    /** What it consists of, for the things that jump on it. */
    surface = Surface.Soil;
    readonly footing: Footing;
    private readonly width: number;
    private readonly height: number;
    private readonly filling: Uint8Array;
    private readonly hues: Uint32Array;
    private readonly since: Float32Array;
    private place = -1;
    private time = 0;
    constructor(private readonly ctx: VfxContext) {
        this.footing = new Footing(ctx);
        this.width = ctx.ground.width * PARTS;
        this.height = ctx.ground.height * PARTS;
        this.filling = new Uint8Array(this.width * this.height).fill(USUAL);
        this.hues = new Uint32Array(this.width * this.height);
        this.since = new Float32Array(this.width * this.height).fill(-RETURNS);
    }
    update(dt: number): void {
        this.time += dt;
    }
    /** Looks at a place. The answer is in the fields until the next look. @returns Whether there is anything loose */
    read(x: number, z: number): boolean {
        const { ctx: { ground, terrain }, footing } = this, roof = ground.roofY(x, z), mapY = ground.mapY(x, z), isRoof = roof > mapY + DECK;
        const place = this.place = this.placeAt(x, z);
        this.amount = 0;
        if (place < 0) {
            return false;
        }
        footing.read(x, isRoof ? roof : mapY, z);
        this.surface = footing.surface;
        this.y = isRoof ? roof : footing.y;
        if (footing.flooded || footing.snow) {
            return false;
        }
        const filling = this.fillingAt(place), dry = Math.max(0, 1 - footing.wet * 1.8) * (1 - footing.ice), fresh = Math.max(0, (filling - USUAL) / (255 - USUAL)) * dry;
        const soot = isRoof || footing.onDeck ? 0 : terrain.sootAt(x, z), isSooty = soot > SOOTY && !footing.muddy;
        this.holds = isRoof ? ROOF_HOLDS : HOLDS[footing.surface];
        this.amount = (isRoof ? ROOF * dry : footing.dust) * Math.min(1, filling / USUAL);
        this.grain = footing.surface === Surface.Sand ? Grain.Sand : footing.surface === Surface.Grass && !isRoof ? Grain.Meadow : Grain.Dust;
        this.amount *= this.grain === Grain.Meadow ? MEADOW : 1;
        this.color = dust.colorOf(footing.dustRow);
        if (isSooty) {
            this.amount = Math.max(this.amount, 0.75 * dry * Math.min(1, filling / USUAL));
            this.color = mixColors(this.color, SOOT, Math.min(1, soot * 1.4));
            this.grain = Grain.Ash;
            this.holds = Math.min(this.holds, FRESH_HOLDS * 1.3);
        }
        if (fresh > 0.02) {
            this.amount = Math.min(1, this.amount + fresh);
            this.grain = this.grain === Grain.Meadow && fresh > 0.2 ? Grain.Dust : this.grain;
            this.color = mixColors(this.color, this.hues[place], fresh / this.amount);
            this.holds += (FRESH_HOLDS - this.holds) * fresh;
        }
        return this.amount > 0.01;
    }
    /** Something of it has flown away, at the place of the last look. @param share 0 to 1 */
    take(share: number): void {
        const { place } = this;
        if (place >= 0) {
            const filling = this.fillingAt(place);
            this.filling[place] = filling - filling * Math.min(1, share * (filling > USUAL ? 1 : USED_UP[this.surface]));
            this.since[place] = this.time;
        }
    }
    /** Dust has come down and lies there now. @param amount 0 to 1 in the middle, @param color 0xRRGGBB */
    strew(x: number, z: number, radius: number, amount: number, color: number): void {
        const { width, height, filling, since, hues, time } = this, reach = radius / PART, cx = x / PART, cz = z / PART;
        for (let row = Math.max(0, Math.floor(cz - reach)); row <= Math.min(height - 1, cz + reach); row++) {
            for (let column = Math.max(0, Math.floor(cx - reach)); column <= Math.min(width - 1, cx + reach); column++) {
                const near = 1 - Math.hypot(column + 0.5 - cx, row + 0.5 - cz) / (reach + 0.5), place = column + row * width;
                if (near > 0) {
                    const old = this.fillingAt(place), next = Math.min(255, old + amount * near * (255 - USUAL));
                    hues[place] = old > USUAL ? mixColors(hues[place], color, (next - old) / Math.max(1, next - USUAL)) : color;
                    filling[place] = next;
                    since[place] = time;
                }
            }
        }
    }
    private placeAt(x: number, z: number): number {
        const column = Math.floor(x / PART), row = Math.floor(z / PART);
        return column < 0 || row < 0 || column >= this.width || row >= this.height ? -1 : column + row * this.width;
    }
    /** The wind brings back what was blown away, and presses what lies there fresh. */
    private fillingAt(place: number): number {
        const filling = this.filling[place], share = Math.min(1, (this.time - this.since[place]) / RETURNS);
        return filling + (USUAL - filling) * share;
    }
}
/** @param share 0 = the first one .. 1 = the second one */
export function mixColors(first: number, second: number, share: number): number {
    const mix = (shift: number) => Math.round((first >> shift & 255) + ((second >> shift & 255) - (first >> shift & 255)) * share) << shift;
    return mix(16) | mix(8) | mix(0);
}
