import type { DustLook, DustTaker } from "../../core/ParticlePool";
import type { VfxPalette } from "../../core/VfxPalette";
import { viewFrame } from "../../core/ViewFrame";
import { type DustClouds, Grain } from "./DustClouds";
import type { DustLight } from "./DustLight";
import { getPale } from "./dustTones";
import type { LooseGround } from "./LooseGround";
/** Tone of the colour tables that dust in the air has. */
const TONE = 5;
/** Dust that something throws up comes as several tongues: how many, the size of the least one and what the largest adds, and how far their way and their speed are off. */
const TONGUES = { count: 2, least: 0.35, more: 0.75, turn: 0.45, pace: 0.45 } as const;
/** Radius in world units from which on the dust of something that breaks down is a heap. */
const HEAPS = 60;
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
            // Only the dust of a whole wall is so heavy that it wells up in heaps. What a single piece throws up when it lands is not.
            const full = radius * size, isWhole = isNeeded || (grain === Grain.Rubble && full > HEAPS), color = this.colorOf(palette), kind = isWhole || grain !== Grain.Rubble ? grain : Grain.Dust;
            for (let i = isWhole ? 1 : TONGUES.count; i > 0; i--) {
                const large = random.next(), wide = full * (isWhole ? 0.7 + 0.6 * large : TONGUES.least + TONGUES.more * large * large);
                const turn = (random.next() * 2 - 1) * TONGUES.turn, pace = 1 + (random.next() * 2 - 1) * TONGUES.pace, off = (random.next() - 0.5) * full, aside = (random.next() - 0.5) * full;
                clouds.raise(x + off, y, z + aside, (vx - vz * turn) * pace, vy * pace, (vz + vx * turn) * pace, wide, thickness * (1.3 - 0.6 * large), color, kind, isNeeded);
            }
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
