import { Bed, STRIDE, type TerrainPage } from "./TerrainPage";
import type { Climate } from "./TerrainFlow";
import type { TurfMap } from "./turf/TurfMap";
import { ROOTS } from "./turf/turfRules";
/** Hollows are soft long before the whole ground is, and churned earth is softer than firm grass. */
const SOFTENING = 1.5;
const CHURNED = 0.6;
/** Ground that is more soaked than this gives way: it sinks in below wheels and flows. */
export const SOFT = 0.25;
/** Seconds of heavy rain that turn bare earth into mud, and until such a place is dry after everything around it. */
const WETTING_SECONDS = 45;
const DRYING_SECONDS = 330;
/** Seconds of thaw until trodden snow is brown slush. */
const SLUSH_SECONDS = 45;
/** How bare the earth gets below it. */
const SLUSH_SOIL = 0.55;
/** Mud gets a crust from this dampness on. Rain dissolves it within some seconds, otherwise it lasts for a quarter of an hour. */
const DAMP = 0.5;
const CRUST_WASH_SECONDS = 12;
const CRUST_SECONDS = 900;
/** Height by which soft ground may rise from cell to cell without sinking back: almost dry and liquid. */
const STEEP = 9;
const LIQUID = 2.2;
/** Share of what is too steep that flows on per second. */
const SLUMP = 0.005;
/** Depth in world units below which water comes out of soaked ground, and how fast it rises. */
const GROUND_WATER = -7;
const OOZE = 0.5;
/** Deepest rut, and what a heavy track adds to it with every press. */
const RUT_DEPTH = 24;
const SINK = 1.5;
/** Highest edge of pressed out mud beside a rut, and how many cells next to the rut get something of it. */
const LIP = 7;
export const LIP_CELLS = 1.3;
/** Bare soil of a rut. A little less than in a crater, so that it grows over one day. */
export const RUT_SOIL = 0.74;
/** How soaked a place is, 0 firm to 1 liquid. `terrainShader.ts` computes the same. @param firmness See `TerrainPage` */
export function getMud(climateMud: number, firmness: number, soil: number, mire: number): number {
    const mud = climateMud * (SOFTENING + CHURNED * soil) - firmness + mire;
    return mud >= 1 ? 1 : mud > 0 ? mud : 0;
}
/** How much firmer a cell is by the roots of what grows there, to be added to its firmness. */
export function getRoots(page: TerrainPage, i: number, turf: TurfMap): number {
    return page.meadow[i] ? ROOTS * (1 - turf.bareOf(page, i)) : 0;
}
/** Water that rises in a hole in soaked ground. */
export function getOoze(mud: number, surface: number, dt: number): number {
    return mud > 0.5 && surface < GROUND_WATER ? Math.min(GROUND_WATER - surface, (mud - 0.5) * OOZE * dt) : 0;
}
/** What a step of a page does to its churned and soft ground. */
export class MudFlow {
    private page?: TerrainPage;
    private turf?: TurfMap;
    private climateMud = 0;
    private lastMud = 0;
    private wetting = 0;
    private drying = 0;
    private thaw = 0;
    private crustWash = 1;
    private flow = 0;
    begin(page: TerrainPage, dt: number, { mud, rain, snowfall, frozen }: Climate, turf: TurfMap): void {
        this.page = page;
        this.turf = turf;
        this.climateMud = mud;
        // A new page knows nothing yet, and nothing has dried there.
        this.lastMud = page.mud ?? mud;
        page.mud = mud;
        this.wetting = frozen ? 0 : (rain * dt) / WETTING_SECONDS;
        // Earth stays wet as long as the ground around it is.
        this.drying = frozen || rain || snowfall ? 0 : ((1 - mud) ** 2 * dt) / DRYING_SECONDS;
        this.thaw = frozen || snowfall ? 0 : dt / SLUSH_SECONDS;
        this.crustWash = Math.exp(-dt * (rain / CRUST_WASH_SECONDS + (mud < DAMP ? 1 / CRUST_SECONDS : 0)));
        this.flow = frozen ? 0 : dt * SLUMP;
    }
    /** Whether nothing sinks that nobody has churned, however little grows there. */
    get isFirm(): boolean {
        return !this.flow || this.climateMud * SOFTENING <= SOFT;
    }
    /** It serves the ground of all matches, and would keep the last one in the memory. */
    end(): void {
        this.page = this.turf = undefined;
    }
    /**
     * Soaks, dries and moves the mud of one cell.
     * @param cold Snow on untouched ground here, 0 to 1
     * @returns How soaked it is now, see `getMud`
     */
    step(i: number, cold: number): number {
        const { page, climateMud } = this;
        const { soil, mire, crust, cover } = page;
        if (page.firmness[i] === Infinity) {
            return 0;
        }
        const firmness = page.firmness[i] + getRoots(page, i, this.turf);
        const trodden = this.thaw && cold > 0.05 ? 1 - cover[i] : 0;
        if (trodden > 0.1) {
            soil[i] = Math.max(soil[i], Math.min(SLUSH_SOIL, soil[i] + trodden * this.thaw));
            mire[i] = Math.max(mire[i], Math.min(trodden, mire[i] + trodden * this.thaw));
        }
        const bare = soil[i];
        if (bare || mire[i] || crust[i]) {
            const before = getMud(this.lastMud, firmness, bare, mire[i]);
            mire[i] = Math.max(0, Math.min(Math.max(mire[i], bare), mire[i] + this.wetting * bare) - this.drying);
            const now = getMud(climateMud, firmness, bare, mire[i]);
            const dried = (Math.min(DAMP, before) - Math.min(DAMP, now)) / DAMP;
            const left = (crust[i] + (dried > 0 ? dried * Math.min(1, bare * 1.6) : dried)) * this.crustWash;
            crust[i] = left > 0.02 || dried > 0 ? Math.min(1, left) : 0;
        }
        const mud = getMud(climateMud, firmness, bare, mire[i]);
        if (mud > SOFT && this.flow) {
            this.slump(i, mud);
        }
        return mud;
    }
    /** Soft ground sinks back until it is as flat as this mud has to be. */
    private slump(i: number, mud: number): void {
        const { relief, bed } = this.page;
        const own = relief[i];
        const steepest = STEEP + (LIQUID - STEEP) * mud;
        let gain = 0;
        for (let side = 0; side < 4; side++) {
            const n = side === 0 ? i + 1 : side === 1 ? i - 1 : side === 2 ? i + STRIDE : i - STRIDE;
            const rise = relief[n] - own;
            if ((rise > steepest || rise < -steepest) && bed[n] < Bed.Hard) {
                gain += rise > 0 ? rise - steepest : rise + steepest;
            }
        }
        relief[i] = own + gain * Math.min(0.2, this.flow * mud);
    }
}
/**
 * A wheel, track or boot presses on soft ground. It sinks in deeper every time, up to a limit,
 * and kneads the water into the earth.
 * @param pressure 1 = the track of a heavy tank
 */
export function sinkIn({ relief, soil, mire, crust }: TerrainPage, i: number, mud: number, pressure: number): void {
    const deepest = -RUT_DEPTH * mud;
    if (relief[i] > deepest) {
        relief[i] = Math.max(deepest, relief[i] - SINK * mud * pressure);
    }
    soil[i] = Math.max(soil[i], Math.min(RUT_SOIL, soil[i] + 0.14 * mud * pressure));
    mire[i] = Math.max(mire[i], Math.min(1, mire[i] + 0.06 * mud * pressure));
    crust[i] *= Math.max(0, 1 - 0.5 * pressure);
}
/** Mud that is pressed out of a rut onto the ground next to it, or into the next rut. */
export function squeezeOut({ relief, soil, mire }: TerrainPage, i: number, mud: number, pressure: number): void {
    if (relief[i] < LIP * mud) {
        relief[i] = Math.min(LIP * mud, relief[i] + SINK * 0.4 * mud * pressure);
    }
    soil[i] = Math.max(soil[i], Math.min(RUT_SOIL * 0.75, soil[i] + 0.1 * mud * pressure));
    mire[i] = Math.max(mire[i], Math.min(0.6, mire[i] + 0.03 * mud * pressure));
}
