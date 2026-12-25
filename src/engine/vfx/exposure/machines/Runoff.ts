import { Detail } from "../Elements";
import type { ExposureKit } from "../ExposureKit";
import { TRICKLE_FRAMES, TRICKLE_LENGTHS } from "../exposureSprites";
import type { Craft } from "./Craft";
import type { HullModel, Point } from "./HullModel";
/** Seconds until water runs, and until the last drop has fallen. */
const FILL_SECONDS = 5;
const DRAIN_SECONDS = 11;
const FAINT = 0.06;
/** How much of it a thaw brings. */
const MELTWATER = 0.75;
/** Drops per second on a hull, from its edges and from its barrel. */
const HITS = 34;
const DRIPS = 9;
const BARREL_DRIPS = 1.6;
const STREAMS = 7;
/** Drops per second that air whips off the edges: with full force, and with the front of an explosion. How hard it has to blow for that. */
const WHIPPED = 85;
const SHAKEN = 420;
const BREEZE = 0.3;
const STREAM_PACE = 13;
/** World units of one voxel, and how much of a wall the camera sees. */
const VOXEL = 6.03;
const VISIBLE_HEIGHT = 0.86;
/** A wall counts as visible when it is turned towards the viewer by this much. */
const FACING = 0.2;
const spot: Point = { x: 0, y: 0, z: 0 };
const out: Point = { x: 0, y: 0, z: 0 };
/** Rain on a hull: it jumps off the armour, runs down the sides in small streams and drips from edges and barrel. So does the snow on it when it melts. */
export class Runoff {
    /** 0 to 1, how much water is on its way down. */
    private flow = 0;
    private readonly offset: number;
    constructor(private readonly kit: ExposureKit, craft: Craft) {
        this.offset = craft.random.int(0, 47);
    }
    /** A wave has washed over it. */
    flood(share: number): void {
        this.flow = Math.min(1.6, this.flow + share);
    }
    update(craft: Craft, model: HullModel): void {
        const { elements, ctx } = this.kit;
        const { dt, rain, detail, ice } = elements, goal = Math.max(Math.min(1, rain * 1.4), (craft.cover?.melting ?? 0) * MELTWATER);
        this.flow += (goal - this.flow) * (1 - Math.exp(-dt / (goal > this.flow ? FILL_SECONDS : DRAIN_SECONDS)));
        const { random } = ctx;
        if (rain > FAINT && dt > 0) {
            for (let i = random.round(ctx.amount(HITS) * rain * dt); i > 0; i--) {
                this.splash(model);
            }
        }
        if (this.flow < FAINT) {
            return;
        }
        this.drip(craft, model, dt, this.flow * (1 - ice * 0.7));
        if (this.kit.isSolid) {
            this.whip(craft, model, dt);
            return;
        }
        this.stream(craft, model, Math.round(STREAMS * Math.min(1, this.flow * 1.2) * (detail === Detail.Rich ? 1 : 0.6)));
    }
    private splash(model: HullModel): void {
        const { ctx: { particles, random }, crown } = this.kit;
        const { x, y, z } = model.pick(random).toDeck(random.int(0, 9999), spot);
        particles.spawn(crown, x, y, z);
    }
    private drip({ windX, windZ, pressure }: Craft, { body, barrel }: HullModel, dt: number, flow: number): void {
        const { ctx: { particles, random }, drip } = this.kit;
        const { rims, tip } = body.shape;
        for (let i = random.round(DRIPS * flow * dt); i > 0; i--) {
            const rim = random.pick(rims);
            const { x, y, z } = body.toWorld(rim.x, rim.y, rim.bottom, spot);
            particles.spawn(drip, x, y, z, windX * pressure * 60, random.range(-60, 0), windZ * pressure * 60);
        }
        if (barrel && random.chance(BARREL_DRIPS * flow * dt)) {
            const [tipX, tipY, tipZ] = barrel.shape.tip;
            const { x, y, z } = barrel.toWorld(tipX - random.range(0, 2), tipY, tipZ - 1, spot);
            particles.spawn(drip, x, y, z);
        }
        else if (!barrel && random.chance(BARREL_DRIPS * flow * dt)) {
            const { x, y, z } = body.toWorld(tip[0], tip[1], tip[2], spot);
            particles.spawn(drip, x, y, z);
        }
    }
    /** Rushing air takes the water along, and the hull gets dry from it. */
    private whip({ x, y, z, windX, windZ, airSpeed, pressure }: Craft, { body }: HullModel, dt: number): void {
        const { ctx: { particles, random, air, amount }, drip } = this.kit, shock = air.shockAt(x, y + 30, z);
        const force = WHIPPED * Math.max(0, pressure - BREEZE) + SHAKEN * shock;
        for (let i = amount(force * Math.min(1, this.flow) * dt); i > 0; i--) {
            const rim = random.pick(body.shape.rims), spot2 = body.toWorld(rim.x, rim.y, random.range(rim.bottom, rim.top), spot), fast = airSpeed * random.range(0.15, 0.5);
            particles.spawn(drip, spot2.x, spot2.y, spot2.z, windX * fast + random.spread(40), random.range(0, 130), windZ * fast + random.spread(40));
        }
        this.flow *= Math.exp(-dt * force / 60);
    }
    private stream({ id }: Craft, { body }: HullModel, count: number): void {
        const { kit } = this;
        const { elements: { viewer, time }, sprites: { trickle }, rows } = kit;
        const { rims } = body.shape;
        const step = Math.floor(time * STREAM_PACE);
        for (let i = 0; i < rims.length && count > 0; i++) {
            const rim = rims[(i + this.offset) % rims.length];
            body.outwards(rim, out);
            const height = (rim.top - rim.bottom) * VISIBLE_HEIGHT;
            if (out.x * viewer.x + out.y * viewer.y + out.z * viewer.z < FACING * VOXEL || height < TRICKLE_LENGTHS[0]) {
                continue;
            }
            let length = TRICKLE_LENGTHS.length - 1;
            while (TRICKLE_LENGTHS[length] > height) {
                length--;
            }
            const { x, y, z } = body.toWorld(rim.x + rim.outX * 0.5, rim.y + rim.outY * 0.5, (rim.top + rim.bottom) / 2, spot);
            kit.stick(trickle, length * TRICKLE_FRAMES + ((step + i * 5 + id) % TRICKLE_FRAMES), rows.snow, x, y, z, 0, false, 0.85, 3);
            count--;
        }
    }
}
