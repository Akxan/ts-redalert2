import type { DustLook, DustTaker } from "../../core/ParticlePool";
import type { VfxPalette } from "../../core/VfxPalette";
import { viewFrame } from "../../core/ViewFrame";
import { type DustClouds, Grain } from "./DustClouds";
import type { DustLight } from "./DustLight";
import { getPale } from "./dustTones";
import type { LooseGround } from "./LooseGround";
/** Tone of the colour tables that dust in the air has. */
const TONE = 5;
/** How far the size and the thickness of clouds that something throws up may be off. */
const UNEVEN = 0.3;
/** Share of the room from which on what only drives past raises less. */
const SPARE = 0.35;
interface DustParts {
    readonly clouds: DustClouds;
    readonly loose: LooseGround;
    readonly light: DustLight;
    readonly palette: Pick<VfxPalette, "getColor">;
    readonly random: { next(): number };
}
/**
 * The dust in the air of the 3D view, for everything that throws some up by itself: wheels, falling walls, shells. What moving air
 * raises comes without a word, see `DustLifter`. The classic view knows nothing of it, there dust stays what it was.
 */
export class Dust implements DustTaker {
    private parts?: DustParts;
    private colors = new Map<number, number>();
    /** @param colors What is known already for `colorOf` */
    connect(parts: DustParts | undefined, colors = new Map<number, number>()): void {
        this.parts = parts;
        this.colors = colors;
    }
    /** Whether there are clouds now. If not, things have to draw their dust themselves. */
    get isShown(): boolean {
        return !!this.parts && viewFrame.isSolid;
    }
    /** 1 = there is room for much more, 0 = there are as many clouds as the device can bear. */
    get room(): number {
        return this.parts?.clouds.room ?? 0;
    }
    /** One cloud, see `DustClouds.raise`. @param color 0xRRGGBB as in full daylight, `colorOf` turns a colour table into one */
    raise(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, thickness: number, color: number, grain = Grain.Dust, isNeeded = false): boolean {
        return this.isShown && this.parts!.clouds.raise(x, y, z, vx, vy, vz, size, thickness, color, grain, isNeeded);
    }
    /** Takes over a particle that is dust, see `ParticleOptions.dust`. @returns False if it has to be drawn as a picture */
    take({ radius, thickness, grain = Grain.Dust, isNeeded = false }: DustLook, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, palette: number): boolean {
        const { parts } = this;
        if (!parts || !viewFrame.isSolid) {
            return false;
        }
        const { clouds, random } = parts;
        // When the air is full already nobody misses the dust of one more wheel.
        if (isNeeded || random.next() < clouds.room / SPARE) {
            const wide = 1 - UNEVEN + 2 * UNEVEN * random.next(), thick = 1 - UNEVEN + 2 * UNEVEN * random.next();
            clouds.raise(x, y, z, vx, vy, vz, radius * size * wide, thickness * thick, this.colorOf(palette), grain, isNeeded);
        }
        return true;
    }
    /** Dust that has come down and lies there until the next gust. @param amount 0 to 1 in the middle, @param color 0xRRGGBB */
    strew(x: number, z: number, radius: number, amount: number, color: number): void {
        if (this.isShown) {
            this.parts!.loose.strew(x, z, radius, amount, color);
        }
    }
    /** 0 to 1, how much dust hides a place: for people who cover their faces, cough and lose sight. */
    thicknessAt(x: number, y: number, z: number): number {
        return this.isShown ? this.parts!.light.thicknessAt(x, y, z) : 0;
    }
    /** The colour of dust in the air that comes from something with this colour table. */
    colorOf(row: number): number {
        let color = this.colors.get(row);
        if (color === undefined) {
            color = this.parts ? getPale(this.parts.palette.getColor(row, TONE)) : 0;
            this.colors.set(row, color);
        }
        return color;
    }
}
/** One battlefield at a time, so one air full of dust. `DustModule` fills it. */
export const dust = new Dust();
