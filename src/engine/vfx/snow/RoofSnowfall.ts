import { AirKind, type Flow } from "../air/AirField";
import type { AirSource } from "../air/AirSource";
import type { VfxContext } from "../core/VfxContext";
import { readCrest } from "./crest";
import type { Crumbs } from "./Crumbs";
import type { PowderCloud } from "./PowderCloud";
import { createRoof, readRoof } from "./roofs";
import { SNOW_CELL } from "./SnowField";
import type { SnowPack } from "./SnowPack";
/** World units per second at which a roof begins to lose its snow, and how much more takes nearly all of it. Wet or frozen it holds on longer. */
const LOOSENING = 420;
const RANGE = 800;
const STICKY = 0.9;
/** How fast a steady stream sweeps it, per second. */
const RATE = 0.9;
/** Share of all snow on a roof that the front of the largest explosion throws off. */
const MOST_THROWN = 0.85;
/** Less than this on a roof is not worth a look. */
const FAINT = 0.05;
const STEP_SECONDS = 0.12;
/** Snow on a roof compared with the ground, what of it hangs over the edges and falls as lumps, and how many balls and lumps one house gives. */
const DEPTH = 0.4;
const LUMPS = 0.25;
const MOST_BALLS = 9;
const MOST_LUMPS = 14;
/** Places on a roof at which the air is asked, in shares of its half length and width. */
const PLACES = [[0, 0], [-0.7, -0.7], [0.7, -0.7], [0.7, 0.7], [-0.7, 0.7]] as const;
/** Pixels around the view in which it is seen. */
const SEEN = 260;
const flow: Flow = { x: 0, y: 0, z: 0 };
const roof = createRoof();
/** Snow comes down from roofs: rotors sweep it off as powder, the front of an explosion throws it over the edges all at once. */
export class RoofSnowfall {
    private buildings: readonly any[] = [];
    private pack!: SnowPack;
    private clock = 0;
    constructor(private readonly ctx: VfxContext, private readonly cloud: PowderCloud, private readonly crumbs: Crumbs) { }
    update(dt: number, pack: SnowPack, buildings: readonly any[]): void {
        if (pack.onThings < FAINT || !dt || !buildings.length) {
            return;
        }
        this.pack = pack;
        this.buildings = buildings;
        const { air } = this.ctx;
        air.forEachOf(AirKind.Blast, this.cross);
        this.clock += dt;
        if (this.clock > STEP_SECONDS) {
            if (air.countOf(AirKind.Wash) || air.countOf(AirKind.Jet) || air.countOf(AirKind.Whirl)) {
                for (const building of buildings) {
                    this.sweep(building, Math.min(0.4, this.clock));
                }
            }
            this.clock = 0;
        }
    }
    private readonly cross = (blast: Readonly<AirSource>): void => {
        const { before, front } = blast;
        for (const building of this.buildings) {
            const { x, z } = building.position.worldPosition, far = Math.hypot(x - blast.x, z - blast.z);
            if (far <= front && far >= before) {
                this.jolt(building, blast);
            }
        }
    };
    /** A stream blows over it. */
    private sweep(building: any, seconds: number): void {
        const { ctx: { air, view, random }, pack, cloud } = this, { x: middleX, y: middleY, z: middleZ } = building.position.worldPosition;
        if (air.isCalm(middleX, middleZ) || !view.contains(middleX, middleY, middleZ, SEEN) || !readRoof(this.ctx, building, FAINT, roof)) {
            return;
        }
        const { x, z, halfX, halfZ, top, cover } = roof, hold = LOOSENING * (1 + STICKY * (1 - pack.powder)), cells = 4 * halfX * halfZ / (SNOW_CELL * SNOW_CELL) * DEPTH;
        const ball = 2.4 * cloud.coarseness / Math.max(0.12, cloud.room);
        let gone = 0;
        for (const [shareX, shareZ] of PLACES) {
            const atX = x + shareX * halfX, atZ = z + shareZ * halfZ;
            air.sourcesAt(atX, top + 20, atZ, still());
            const speed = Math.hypot(flow.x, flow.z) + 0.5 * Math.max(0, -flow.y), force = Math.min(1.2, (speed - hold) / RANGE);
            if (force > 0) {
                const taken = (1 - Math.exp(-RATE * (0.2 + force) * seconds)) / PLACES.length;
                gone += taken;
                if (random.chance(taken * cover.snow * cells * pack.powder / ball)) {
                    cloud.lift(atX + random.spread(halfX * 0.3), top + 16, atZ + random.spread(halfZ * 0.3), flow.x * 0.5, speed * 0.12, flow.z * 0.5, ball);
                }
            }
        }
        if (gone) {
            cover.shake(gone);
        }
    }
    /** The front of an explosion has got there. */
    private jolt(building: any, blast: Readonly<AirSource>): void {
        const { ctx: { air, ground, random, view, amount }, pack, cloud, crumbs } = this;
        if (!readRoof(this.ctx, building, FAINT, roof)) {
            return;
        }
        const { x, z, halfX, halfZ, top, cover } = roof, wayX = x - blast.x, wayZ = z - blast.z, far = Math.hypot(wayX, wayZ) || 1;
        // The side that looks at it feels the most.
        readCrest(air, blast, x - wayX / far * halfX, top + 20, z - wayZ / far * halfZ, flow);
        const speed = Math.hypot(flow.x, flow.y, flow.z), share = Math.min(MOST_THROWN, (speed / (1 + STICKY * (1 - pack.powder)) - LOOSENING * 0.8) / RANGE);
        if (share <= 0.03) {
            return;
        }
        const thrown = 4 * halfX * halfZ / (SNOW_CELL * SNOW_CELL) * DEPTH * cover.snow * share, powder = thrown * (1 - LUMPS) * pack.powder;
        cover.shake(share);
        if (!view.contains(x, top, z, SEEN)) {
            return;
        }
        const least = 2.2 * cloud.coarseness / Math.max(0.15, cloud.room), balls = Math.min(MOST_BALLS, random.round(powder / least));
        for (let i = 0; i < balls; i++) {
            cloud.lift(x + random.spread(halfX * 0.9), top + random.range(8, 40), z + random.spread(halfZ * 0.9), flow.x * 0.4 + random.spread(60),
                random.range(30, 150) + 0.1 * speed, flow.z * 0.4 + random.spread(60), powder / balls);
        }
        for (let i = Math.min(MOST_LUMPS, amount(2 + thrown * 0.35)); i > 0; i--) {
            // Over any of its edges, most of it on the far side.
            const isAcrossX = random.chance(halfZ / (halfX + halfZ)), side = random.chance(0.7) ? 1 : -1, sideX = isAcrossX ? side * (Math.sign(wayX) || 1) : 0, sideZ = isAcrossX ? 0 : side * (Math.sign(wayZ) || 1);
            const atX = x + (sideX ? sideX * (halfX + 8) : random.spread(halfX)), atZ = z + (sideZ ? sideZ * (halfZ + 8) : random.spread(halfZ));
            if (ground.roofY(atX, atZ) < top - 20) {
                crumbs.fall(atX, top, atZ, sideX * 50 + flow.x * 0.06, random.range(-20, 60), sideZ * 50 + flow.z * 0.06);
            }
        }
    }
}
function still(): Flow {
    flow.x = flow.y = flow.z = 0;
    return flow;
}
