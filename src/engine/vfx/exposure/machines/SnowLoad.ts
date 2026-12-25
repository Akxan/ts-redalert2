import type { ExposureKit } from "../ExposureKit";
import type { Craft } from "./Craft";
import type { HullModel, HullPart, Point } from "./HullModel";
/** Seconds of thick snow until a hull is covered, and until the sun has cleared it. */
const FILL_SECONDS = 75;
const THAW_SECONDS = 120;
const FAINT = 0.1;
const LUMPS = 9;
/** Share that falls off at once. */
const JOLT_SHARE = 0.4;
/** How often per second of a thaw something slides off by itself, and how much of it is seen. */
const SLIDES = 0.4;
const SLIDE_SHARE = 0.12;
/** Clouds of powder per second that a storm blows off the edges. */
const DRIFT = 16;
/** Cushions on the side where the wind comes from, and how much an edge has to be turned that way. */
const CUSHIONS = 11;
const WINDWARD = 0.35;
const spot: Point = { x: 0, y: 0, z: 0 };
const out: Point = { x: 0, y: 0, z: 0 };
/**
 * Snow on a hull: the wind packs it on one side, lumps fall off when it fires, starts or is hit,
 * and a storm blows powder off its edges.
 */
export class SnowLoad {
    /** Nothing at first, also where a vehicle has just been built: it gathers while it is seen. */
    private load = 0;
    private readonly offset: number;
    constructor(private readonly kit: ExposureKit, craft: Craft) {
        this.offset = craft.random.int(0, 47);
    }
    update(craft: Craft, model: HullModel): void {
        const { ctx: { random, particles }, elements: { dt, snowfall }, powder } = this.kit;
        this.load = craft.cover ? craft.cover.snow : snowfall > 0.03
            ? Math.min(1, this.load + (snowfall * dt) / FILL_SECONDS)
            : Math.max(0, this.load - dt / THAW_SECONDS);
        if (this.load < FAINT) {
            return;
        }
        if (craft.isJolted) {
            this.drop(model, JOLT_SHARE * 0.6);
        }
        if (craft.cover && random.chance(SLIDES * craft.cover.melting * this.load * dt)) {
            // Wet snow lets go of the armour. The cover knows by itself how fast it goes, or it would go faster on what one looks at.
            this.drop(model, SLIDE_SHARE);
        }
        const { pressure, windX, windZ, airSpeed } = craft;
        const { body } = model;
        if (!this.kit.isSolid) {
            this.pack(craft, body);
        }
        if (pressure > 0.2) {
            for (let i = random.round(DRIFT * this.load * pressure * dt); i > 0; i--) {
                const rim = random.pick(body.shape.rims);
                const { x, y, z } = body.toWorld(rim.x, rim.y, rim.top, spot);
                particles.spawn(powder, x, y + 3, z, windX * airSpeed * 0.2, random.range(-10, 40), windZ * airSpeed * 0.2);
            }
        }
    }
    private pack({ windX, windZ, pressure }: Craft, body: HullPart): void {
        const { kit, load, offset } = this;
        const { viewer } = kit.elements;
        const { rims } = body.shape;
        let count = Math.round(CUSHIONS * load * Math.min(1, pressure * 3));
        for (let i = 0; i < rims.length && count > 0; i++) {
            const rim = rims[(i + offset) % rims.length];
            body.outwards(rim, out);
            const length = Math.hypot(out.x, out.y, out.z);
            const isWindward = -(out.x * windX + out.z * windZ) > WINDWARD * length;
            if (isWindward && out.x * viewer.x + out.y * viewer.y + out.z * viewer.z > 0) {
                const { x, y, z } = body.toWorld(rim.x + rim.outX * 0.4, rim.y + rim.outY * 0.4, i % 3 === 0 ? (rim.top + rim.bottom) / 2 : rim.top, spot);
                kit.stick(kit.sprites.cushion, (i + offset) % kit.sprites.cushion.variants, kit.rows.snow, x, y, z, 0, false, 1, 3);
                count--;
            }
        }
    }
    /** @param share Of the snow that comes down now */
    drop({ body, turret }: HullModel, share: number = JOLT_SHARE): void {
        const { ctx: { random, particles }, lump } = this.kit;
        if (this.load < FAINT) {
            return;
        }
        for (let i = random.round(LUMPS * this.load * share * 2); i > 0; i--) {
            const part = turret && random.chance(0.35) ? turret : body;
            const rim = random.pick(part.shape.rims);
            const { x, y, z } = part.toWorld(rim.x, rim.y, rim.top, spot);
            particles.spawn(lump, x, y, z, random.spread(80), random.range(0, 60), random.spread(80));
        }
        this.load *= 1 - share;
    }
}
