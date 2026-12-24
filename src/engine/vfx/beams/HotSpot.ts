import type { LampSink } from "../core/LampLight";
import { getBeamColors } from "../energy/beamColors";
import type { Point } from "../energy/ScreenLine";
import { MarkKind } from "../marks/SurfaceMarks";
import type { BeamAct, Beams } from "./Beams";
/** What a beam meets. */
export interface BeamHit {
    anchor: () => Point | undefined;
    shape: { width: number; height: number };
    isMetal: boolean;
    isFed?: boolean;
}
const known = new Map<number, number>();
/** Colour of the air around a beam: as bright as light can be in its colour, and not as a shirt. */
export function getGlowColor(color: number): number {
    let glow = known.get(color);
    if (glow === undefined) {
        const { bright } = getBeamColors(color), lift = (shift: number) => Math.min(255, Math.round((bright >> shift & 255) * 0.86 + 34)) << shift;
        known.set(color, glow = lift(16) | lift(8) | lift(0));
    }
    return glow;
}
/** The same for electricity in the air. Blue leans towards violet there, and never towards green. */
export function getSparkColor(color: number): number {
    const glow = getGlowColor(color), r = glow >> 16 & 255, g = glow >> 8 & 255, b = glow & 255;
    return b > r && b >= g ? Math.round(r * 0.72) << 16 | Math.round(g * 0.78) << 8 | 255 : glow;
}
/** The place on a hull that a beam has heated: white, yellow, red and dark again. It goes with the hull. */
export class HotSpot implements BeamAct {
    private age = 0;
    private x = 0;
    private y = 0;
    private z = 0;
    private heat = 1;
    private readonly offset: Point;
    constructor(private readonly anchor: () => Point | undefined, place: Point, private readonly seconds: number, private readonly size: number) {
        const at = anchor();
        this.offset = at ? { x: place.x - at.x, y: place.y - at.y, z: place.z - at.z } : { x: 0, y: 0, z: 0 };
    }
    play({ strokes }: Beams, dt: number): boolean {
        const at = this.anchor(), { offset, seconds, size } = this;
        this.age += dt;
        this.heat = 1 - this.age / seconds;
        if (!at || !strokes || this.heat <= 0) {
            return false;
        }
        this.x = at.x + offset.x;
        this.y = at.y + offset.y;
        this.z = at.z + offset.z;
        const { x, y, z, heat } = this, color = heat > 0.75 ? 0xffe9b0 : heat > 0.45 ? 0xffa030 : 0xe0401a;
        strokes.add(x, y, z, x, y, z, heat > 0.5 ? 5 * size : 0, 60 + 26 * size, color, heat * 0.9);
        return true;
    }
    shine(lamps: LampSink): void {
        const { x, y, z, heat, size } = this;
        if (heat > 0) {
            lamps.add(x, y + 20, z, 190 + 60 * size, 0xff9a4a, 0.7 * heat * heat * Math.min(1, this.age / 0.08));
        }
    }
}
/** The same on the ground: it glows, turns black, and the soot is all that stays. */
export class BurntSpot implements BeamAct {
    private age = 0;
    constructor(private readonly place: Point, private readonly radius: number, private readonly hot: number, private readonly seed: number, private readonly stays = 16) { }
    play({ marks }: Beams, dt: number): boolean {
        const { place: { x, y, z }, radius, hot, seed, stays } = this;
        this.age += dt;
        marks?.add(MarkKind.Burn, x, y, z, radius, Math.min(1, this.age / 0.1) * Math.min(1, (stays - this.age) / 6), Math.max(0, 1 - this.age / hot) ** 1.4, seed);
        return this.age < stays;
    }
    shine(lamps: LampSink): void {
        const { place: { x, y, z }, radius } = this, heat = 1 - this.age / this.hot;
        if (heat > 0) {
            lamps.add(x, y + 26, z, 130 + radius * 1.7, 0xff8a3a, 0.75 * heat * heat);
        }
    }
}
