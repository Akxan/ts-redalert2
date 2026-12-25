import { EffectsQuality, type QualityTier } from "@/performance/quality/VisualQuality";
import type { Flow } from "../air/AirField";
import type { VfxContext } from "../core/VfxContext";
import { LandmarkKind, type Landmark } from "../outdoors/landmarks/Landmarks";
import { toPlace, type Place } from "../weather/places";
import type { PowderCloud } from "./PowderCloud";
import { createRoof, readRoof } from "./roofs";
import type { SnowLoads } from "./SnowLoads";
import type { SnowPack } from "./SnowPack";
/** Edges that smoke with snow at once by quality level, and how often one looks for a new one in a second. */
const MOST: Record<QualityTier, number> = {
    [EffectsQuality.Minimal]: 0, [EffectsQuality.Low]: 1, [EffectsQuality.Medium]: 3, [EffectsQuality.High]: 6, [EffectsQuality.Ultra]: 9,
};
const LOOKS = 26;
/** World units per second of a gust that draws snow over an edge, and how much more brings the thickest veils. */
const LIFTING = 470;
const RANGE = 700;
/** Seconds that a veil lasts, and between two balls of it. */
const SECONDS = [0.7, 2.4] as const;
const PACE = 0.1;
/** Snow in a ball, in cells of the ground, and its radius at the edge. */
const MASS = [0.16, 0.42] as const;
const RADIUS = [20, 34] as const;
/** The cloud keeps so much room for rotors and explosions. */
const ROOM = 0.45;
/** Share of the snow on a roof that one veil takes. */
const TAKEN = 0.015;
/** World units that the ground falls away behind the rim of a plateau, over how much way, and half the length of rim that one veil covers. */
const DROP = 70;
const STEP = 150;
const RIM = 130;
/** Over open snow it takes a harder gust. There it draws low wide clouds from the ground: how long the place is from which they come, their snow and their size. */
const OPEN = 640;
const OPEN_WIDE = 260;
const OPEN_MASS = 1.9;
const OPEN_SIZE = 2.6;
interface Veil {
    x: number;
    y: number;
    z: number;
    /** Half the length of the edge it comes from. */
    alongX: number;
    alongZ: number;
    /** It comes from open ground. */
    isLow: boolean;
    seconds: number;
    clock: number;
}
const flow: Flow = { x: 0, y: 0, z: 0 };
const place: Place = { x: 0, z: 0 };
const roof = createRoof();
/** Gusts draw veils of snow over the edges of roofs, out of crowns and off the rims of plateaus, and drive low clouds of it over open land. */
export class SnowVeils {
    private readonly veils: Veil[] = Array.from({ length: Math.max(...Object.values(MOST)) }, () => ({ x: 0, y: 0, z: 0, alongX: 0, alongZ: 0, isLow: false, seconds: 0, clock: 0 }));
    private due = 0;
    constructor(private readonly ctx: VfxContext, private readonly cloud: PowderCloud, private readonly loads: SnowLoads) { }
    update(dt: number, pack: SnowPack, landmarks: readonly Landmark[], buildings: readonly any[]): void {
        const { ctx: { wind, quality, random }, veils, cloud } = this;
        if (!dt || pack.powder < 0.2 || pack.onThings < 0.1 || Math.hypot(wind.x, wind.z) < LIFTING * 0.6 || cloud.room < ROOM) {
            this.due = 0;
            return;
        }
        const most = MOST[quality.tier];
        this.due += dt * LOOKS;
        for (; this.due > 1; this.due--) {
            const veil = veils.find((one, i) => i < most && one.seconds <= 0);
            // The rims of plateaus have to be found first, so most looks go there.
            const kind = random.next();
            const isFound = veil && (kind < 0.2 ? this.findRoof(veil, buildings) : kind < 0.45 ? this.findCrown(veil, landmarks) : kind < 0.62 ? this.findOpen(veil, pack) : this.findRim(veil));
            if (isFound) {
                veil.isLow = kind >= 0.45 && kind < 0.62;
                veil.seconds = random.range(...SECONDS);
                veil.clock = 0;
            }
        }
        for (const veil of veils) {
            if (veil.seconds > 0) {
                veil.seconds -= dt;
                veil.clock -= dt;
                if (veil.clock <= 0) {
                    veil.clock = PACE * random.range(0.6, 1.5);
                    this.draw(veil, pack.powder);
                }
            }
        }
    }
    private draw({ x, y, z, alongX, alongZ, isLow }: Veil, powder: number): void {
        const { ctx: { air, random }, cloud } = this;
        air.at(x, y + 10, z, flow);
        const force = Math.min(1, (Math.hypot(flow.x, flow.z) - LIFTING) / RANGE), at = random.spread(1);
        if (force > 0) {
            cloud.lift(x + alongX * at, y + random.range(2, 16), z + alongZ * at, flow.x * 0.6, isLow ? 45 : 20, flow.z * 0.6,
                (MASS[0] + (MASS[1] - MASS[0]) * force) * powder * (isLow ? OPEN_MASS : 1), random.range(...RADIUS) * (isLow ? OPEN_SIZE : 1));
        }
    }
    private isGusty(x: number, y: number, z: number): boolean {
        this.ctx.air.at(x, y, z, flow);
        return flow.x * flow.x + flow.z * flow.z > LIFTING * LIFTING;
    }
    /** The edge of a roof on the side to which the wind blows. */
    private findRoof(veil: Veil, buildings: readonly any[]): boolean {
        const { ctx, ctx: { random, view } } = this, building = buildings.length ? random.pick(buildings) : undefined;
        if (!building || !readRoof(ctx, building, 0.1, roof) || !view.contains(roof.x, roof.top, roof.z, 100) || !this.isGusty(roof.x, roof.top + 30, roof.z)) {
            return false;
        }
        const { x, z, halfX, halfZ, top } = roof, isAcrossX = random.chance(Math.abs(flow.x) / (Math.abs(flow.x) + Math.abs(flow.z)));
        const length = random.range(0.3, 0.6), at = random.spread(1 - length);
        veil.x = isAcrossX ? x + Math.sign(flow.x) * halfX * 0.92 : x + at * halfX;
        veil.z = isAcrossX ? z + at * halfZ : z + Math.sign(flow.z) * halfZ * 0.92;
        veil.y = top;
        veil.alongX = isAcrossX ? 0 : length * halfX;
        veil.alongZ = isAcrossX ? length * halfZ : 0;
        roof.cover.shake(TAKEN);
        return true;
    }
    private findCrown(veil: Veil, landmarks: readonly Landmark[]): boolean {
        const { ctx: { random, models, view }, loads } = this, tree = landmarks.length ? random.pick(landmarks) : undefined;
        const figure = tree?.kind === LandmarkKind.Tree && loads.leftOn(tree.thing) > 0.3 ? models.find(tree.thing) : undefined;
        if (!figure) {
            return false;
        }
        const { place: { x, y, z }, scale, model: { def: { bounds } } } = figure, high = (bounds[4] - bounds[1]) * scale, wide = Math.min(140, (bounds[3] - bounds[0]) * scale / 2);
        if (!view.contains(x, y, z, 60) || !this.isGusty(x, y + high * 0.7, z)) {
            return false;
        }
        const speed = Math.hypot(flow.x, flow.z), wayX = flow.x / speed, wayZ = flow.z / speed;
        veil.x = x + wayX * wide * 0.45;
        veil.z = z + wayZ * wide * 0.45;
        veil.y = y + high * random.range(0.5, 0.85);
        veil.alongX = -wayZ * wide * 0.4;
        veil.alongZ = wayX * wide * 0.4;
        return true;
    }
    /** Somewhere in the open, where a gust runs over loose snow. */
    private findOpen(veil: Veil, pack: SnowPack): boolean {
        const { ctx: { random, view, ground, terrain } } = this;
        const { x, z } = toPlace(view.centerX + random.spread(view.halfWidth), view.centerY + random.spread(view.halfHeight), place), y = ground.mapY(x, z);
        if (pack.amountAt(x, z) < 0.5 || terrain.snowAt(x, z) < 0.5 || !this.isGusty(x, y + 40, z)) {
            return false;
        }
        const speed = Math.hypot(flow.x, flow.z);
        if (speed < OPEN) {
            return false;
        }
        veil.x = x;
        veil.y = y;
        veil.z = z;
        veil.alongX = -flow.z / speed * OPEN_WIDE;
        veil.alongZ = flow.x / speed * OPEN_WIDE;
        return true;
    }
    /** Somewhere in the view where the ground falls away behind an edge. */
    private findRim(veil: Veil): boolean {
        const { ctx: { random, view, ground, wind } } = this, speed = Math.hypot(wind.x, wind.z), wayX = wind.x / speed, wayZ = wind.z / speed;
        const { x, z } = toPlace(view.centerX + random.spread(view.halfWidth), view.centerY + random.spread(view.halfHeight), place), y = ground.mapY(x, z);
        if (ground.indexAt(x, z) < 0 || ground.indexAt(x + wayX * STEP, z + wayZ * STEP) < 0 || y - ground.mapY(x + wayX * STEP, z + wayZ * STEP) < DROP || !this.isGusty(x, y + 20, z)) {
            return false;
        }
        let edge = 0;
        while (edge < STEP && y - ground.mapY(x + wayX * edge, z + wayZ * edge) < DROP / 3) {
            edge += 25;
        }
        veil.x = x + wayX * edge;
        veil.z = z + wayZ * edge;
        veil.y = y + 6;
        veil.alongX = -wayZ * RIM;
        veil.alongZ = wayX * RIM;
        return true;
    }
}
