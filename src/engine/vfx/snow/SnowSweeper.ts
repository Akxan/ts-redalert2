import { EffectsQuality, type QualityTier } from "@/performance/quality/VisualQuality";
import { AirKind, type Flow } from "../air/AirField";
import { TRAIL_SIZE, type AirSource } from "../air/AirSource";
import { COLUMN } from "../air/rotor";
import { getJetWidth, getTrailReach } from "../air/streams";
import type { VfxContext } from "../core/VfxContext";
import { readCrest } from "./crest";
import type { Crumbs } from "./Crumbs";
import type { PowderCloud } from "./PowderCloud";
import { BLOCK, BLOCK_SIZE, Channel, EVEN, FULL, SNOW_CELL, type SnowField } from "./SnowField";
import type { SnowPack } from "./SnowPack";
/** Blocks that are swept in a frame at most, by quality level. What is left has its turn in the next one. */
const BUDGET: Record<QualityTier, number> = {
    [EffectsQuality.Minimal]: 1, [EffectsQuality.Low]: 1, [EffectsQuality.Medium]: 2, [EffectsQuality.High]: 3, [EffectsQuality.Ultra]: 4,
};
/** Seconds between two looks at the same block, and the longest time that one of them makes up for. */
const STEP_SECONDS = 0.11;
const LONGEST_STEP = 0.35;
/** The air is asked at every second cell, in between it is the mean of its neighbours. */
const PROBE = 2;
const PROBES = BLOCK / PROBE + 1;
/** World units above the ground at which it is asked. */
const KNEE = 22;
/** World units per second at which fresh powder and packed snow begin to move, 5 and 20 m/s, and how much faster the air has to be to take all of it. */
const POWDER_START = 250;
const PACKED_START = 1050;
const RANGE = 720;
/** How fast it goes, per second. */
const RATE = 1.9;
/** The front of an explosion has gone in a moment: it has to be this much faster to take all of it, and tears it off at once. */
const FRONT_RANGE = 1500;
/** Radii of a front from which on it is looked at in larger steps. Those of guns leave nothing behind where nobody looks. */
const COARSE_FROM = [1900, 4200] as const;
const LASTING = 60;
/** Streams of gas that are looked at in a frame, and places along each of them. */
const JETS = 3;
const JET_STEPS = 14;
/** Share of the speed of something that passes which the air behind it keeps, see `air/streams.ts`. */
const DRAGGED = 0.4;
/** Snow that a ball of the cloud carries on the best device, in cells. */
const BALL = 0.45;
/** So full the cloud counts as at most: the fuller it is, the more a ball has to carry. */
const FULLEST = 0.12;
/** Share of the speed of the air at which it sets off, and how it is thrown up: by a steady stream, and by a front. */
const SET_OFF = [0.55, 0.36] as const;
const KICK = [0.16, 0.13] as const;
/** A front shakes it up everywhere at once: a sheet of wide thin clouds. Most of what it loosens falls back right there. */
const SHAKEN = 0.3;
const SHEET = [58, 138] as const;
/** The foot of a column of air dances about: world units, and how fast. So the calm spot in its middle is swept as well. */
const SWAY = 85;
const SWAY_RATE = 2.3;
/** Pixels around the view in which blocks are swept, and in which one sees what flies off. */
const AROUND = 420;
const SEEN = 160;
const flow: Flow = { x: 0, y: 0, z: 0 };
/** Moving air takes the snow from the ground and gives it to the cloud. What is left lies there as the field says. */
export class SnowSweeper {
    /** Blocks that something blows over, and when each of them was marked and swept. */
    private readonly awake: number[] = [];
    private readonly marks: Uint32Array;
    private readonly waits: Float32Array;
    private stamp = 0;
    private next = 0;
    private readonly speedX = new Float32Array(PROBES * PROBES);
    private readonly speedZ = new Float32Array(PROBES * PROBES);
    private jets = 0;
    private nextJet = 0;
    /** Of the block that is worked on. */
    private step = 0;
    private start = 0;
    private dt = 0;
    /** Snow that waits for enough to make a ball of. */
    private pending = 0;
    private pack!: SnowPack;
    constructor(private readonly ctx: VfxContext, private readonly field: SnowField, private readonly cloud: PowderCloud, private readonly crumbs: Crumbs) {
        const count = field.columns * field.rows;
        this.marks = new Uint32Array(count);
        this.waits = new Float32Array(count).fill(STEP_SECONDS);
    }
    /** Number of blocks that something blows over right now. */
    get busy(): number {
        return this.awake.length;
    }
    update(dt: number, pack: SnowPack): void {
        const { awake, waits, ctx: { air, quality, weather: { whirl } } } = this;
        this.pack = pack;
        this.dt = dt;
        this.start = POWDER_START + (PACKED_START - POWDER_START) * (1 - pack.powder);
        this.stamp++;
        awake.length = 0;
        if (pack.cover < 0.03 || !dt) {
            return;
        }
        air.forEachOf(AirKind.Blast, this.crossFront);
        air.forEachOf(AirKind.Wash, this.wakeWash);
        air.forEachOf(AirKind.Wake, this.wakeTrail);
        air.forEachOf(AirKind.Whirl, this.wakeWhirl);
        this.jets = 0;
        air.forEachOf(AirKind.Jet, this.brush);
        this.nextJet = this.jets ? (this.nextJet + JETS) % this.jets : 0;
        if (whirl) {
            this.mark(whirl.x, whirl.z, whirl.radius);
        }
        let budget = BUDGET[quality.tier];
        for (const block of awake) {
            waits[block] += dt;
        }
        for (let i = 0; i < awake.length && budget > 0; i++) {
            const block = awake[(this.next + i) % awake.length];
            if (waits[block] >= STEP_SECONDS) {
                this.sweep(block, Math.min(LONGEST_STEP, waits[block]), !!whirl);
                waits[block] = 0;
                if (--budget === 0) {
                    this.next = (this.next + i + 1) % awake.length;
                }
            }
        }
    }
    clear(): void {
        this.awake.length = 0;
        this.pending = 0;
    }
    /** Only as far as it is strong enough: its air gets slower with the distance. */
    private readonly wakeWash = ({ x, z, lagX, lagZ, radius, rush, reach }: Readonly<AirSource>): void => {
        if (rush > this.start) {
            this.mark(x + lagX, z + lagZ, Math.min(reach, radius * COLUMN * rush / this.start + SNOW_CELL + SWAY));
        }
    };
    private readonly wakeWhirl = ({ x, z, reach, speed, strength }: Readonly<AirSource>): void => {
        if (Math.abs(speed) * strength > this.start) {
            this.mark(x, z, reach);
        }
    };
    /** The air behind something that passes, all along its trail. Most vehicles are too slow for it, and most planes too high. */
    private readonly wakeTrail = (source: Readonly<AirSource>): void => {
        const { dirX, dirZ, trail, count, lift, floor, y } = source, high = Math.max(20, y - floor);
        if (trail && Math.max(DRAGGED * Math.hypot(dirX, dirZ) * Math.exp(-((high / (2 * source.radius)) ** 2)), lift / (Math.PI * high)) > this.start * 0.8) {
            const reach = getTrailReach(source);
            for (let i = 0; i < count; i += 2) {
                this.mark(trail[i * TRAIL_SIZE], trail[i * TRAIL_SIZE + 2], reach);
            }
        }
    };
    /** Gas from an engine or a muzzle that runs along the ground, a few of them in each frame. It may be over before a block has its turn. */
    private readonly brush = (jet: Readonly<AirSource>): void => {
        const number = this.jets++, { ctx: { air, ground, view }, start, field, pack } = this, { x, y, z, dirX, dirY, dirZ, radius, reach } = jet;
        if ((number - this.nextJet + this.jets) % Math.max(1, air.countOf(AirKind.Jet)) >= JETS || !view.contains(x, y, z, SEEN)) {
            return;
        }
        const often = Math.max(1, air.countOf(AirKind.Jet) / JETS), stride = Math.max(SNOW_CELL, Math.min(reach, 1400) / JET_STEPS);
        for (let along = stride / 2; along < reach && along < stride * JET_STEPS; along += stride) {
            const atX = x + dirX * along, atZ = z + dirZ * along, floor = ground.groundY(atX, atZ), wide = getJetWidth(radius, along), high = y + dirY * along - floor;
            if (high > wide || high < -KNEE) {
                if (dirY < -0.2 && high < 0) {
                    return;
                }
                continue;
            }
            const across = Math.min(3, Math.round(wide * 0.6 / SNOW_CELL));
            for (let side = -across; side <= across; side++) {
                const cellX = atX - dirZ * side * SNOW_CELL, cellZ = atZ + dirX * side * SNOW_CELL, cell = field.cellAt(cellX, cellZ);
                flow.x = flow.y = flow.z = 0;
                air.sourcesAt(cellX, floor + KNEE, cellZ, flow);
                const speed = Math.sqrt(flow.x * flow.x + flow.z * flow.z);
                if (cell >= 0 && speed > start) {
                    const force = Math.min(1.3, (speed - start) / RANGE);
                    this.step = this.dt * often;
                    this.take(cell, cellX, cellZ, flow.x, flow.z, speed, force, 1 - Math.exp(-3 * RATE * (0.3 + force) * (0.25 + 0.75 * pack.powder) * this.step), 0);
                }
            }
        }
    };
    /** All blocks around something that blows. */
    private mark(x: number, z: number, reach: number): void {
        const { field: { columns, rows }, marks, awake, stamp, ctx: { view } } = this;
        if (!view.contains(x, 0, z, AROUND + reach / 5)) {
            return;
        }
        const right = Math.min(columns - 1, Math.floor((x + reach) / BLOCK_SIZE)), bottom = Math.min(rows - 1, Math.floor((z + reach) / BLOCK_SIZE));
        for (let row = Math.max(0, Math.floor((z - reach) / BLOCK_SIZE)); row <= bottom; row++) {
            for (let column = Math.max(0, Math.floor((x - reach) / BLOCK_SIZE)); column <= right; column++) {
                const block = column + row * columns;
                if (marks[block] !== stamp) {
                    marks[block] = stamp;
                    awake.push(block);
                }
            }
        }
    }
    private sweep(block: number, seconds: number, hasWhirl: boolean): void {
        const { field, speedX, speedZ, start, ctx: { air, ground } } = this;
        const left = (block % field.columns) * BLOCK_SIZE, top = Math.floor(block / field.columns) * BLOCK_SIZE;
        const swayX = SWAY * Math.sin(air.time * SWAY_RATE), swayZ = SWAY * Math.cos(air.time * SWAY_RATE * 0.71);
        let isFelt = false;
        for (let row = 0, i = 0; row < PROBES; row++) {
            for (let column = 0; column < PROBES; column++, i++) {
                const x = left + column * PROBE * SNOW_CELL, z = top + row * PROBE * SNOW_CELL, y = ground.groundY(x, z) + KNEE;
                flow.x = flow.y = flow.z = 0;
                // What the wind of the weather does alone is seen everywhere: that belongs to the drifts.
                if (hasWhirl) {
                    air.extraAt(x, y, z, flow);
                }
                else {
                    air.sourcesAt(x + swayX, y, z + swayZ, flow);
                }
                speedX[i] = flow.x;
                speedZ[i] = flow.z;
                isFelt ||= flow.x * flow.x + flow.z * flow.z > start * start;
            }
        }
        if (isFelt) {
            this.step = seconds;
            field.forBlock(block, this.erode);
        }
    }
    /** Air takes snow from one cell, the more the faster it is, until only what it cannot move is left. */
    private readonly erode = (cell: number, x: number, z: number, column: number, row: number): void => {
        const { speedX, speedZ, start, step, pack } = this;
        const atX = (column + 0.5) / PROBE, atZ = (row + 0.5) / PROBE, i = Math.floor(atX) + Math.floor(atZ) * PROBES, shareX = atX % 1, shareZ = atZ % 1;
        const a = (1 - shareX) * (1 - shareZ), b = shareX * (1 - shareZ), c = (1 - shareX) * shareZ, d = shareX * shareZ;
        const wayX = speedX[i] * a + speedX[i + 1] * b + speedX[i + PROBES] * c + speedX[i + PROBES + 1] * d;
        const wayZ = speedZ[i] * a + speedZ[i + 1] * b + speedZ[i + PROBES] * c + speedZ[i + PROBES + 1] * d;
        const speed = Math.sqrt(wayX * wayX + wayZ * wayZ);
        if (speed > start) {
            const force = Math.min(1.3, (speed - start) / RANGE);
            this.take(cell, x, z, wayX, wayZ, speed, force, 1 - Math.exp(-RATE * (0.3 + force) * (0.25 + 0.75 * pack.powder) * step), 0);
        }
    };
    /** The front of an explosion does its work at once: it takes something from the whole ring that it has crossed since the last frame. */
    private readonly crossFront = (blast: Readonly<AirSource>): void => {
        const { x, z, before: from, front: to, radius, speed, strength } = blast, { field: { height }, ctx: { view } } = this;
        if (speed * strength < this.start || !view.contains(x, 0, z, SEEN + to / 5) && radius < LASTING) {
            return;
        }
        const stride = to > COARSE_FROM[1] ? 3 : to > COARSE_FROM[0] ? 2 : 1, size = SNOW_CELL * stride;
        const last = Math.min(Math.ceil(height / stride) - 1, Math.floor((z + to) / size));
        for (let row = Math.max(0, Math.floor((z - to) / size)); row <= last; row++) {
            const away = Math.abs((row + 0.5) * size - z);
            if (away < to) {
                const outer = Math.sqrt(to * to - away * away), inner = away < from ? Math.sqrt(from * from - away * away) : 0;
                this.sweepRow(blast, row, stride, x - outer, x - inner);
                this.sweepRow(blast, row, stride, x + inner, x + outer);
            }
        }
    };
    /** All steps of a row whose middle lies in between. */
    private sweepRow(blast: Readonly<AirSource>, row: number, stride: number, fromX: number, toX: number): void {
        const { start, field: { width, height }, ctx: { air, ground } } = this, size = SNOW_CELL * stride, z = (row + 0.5) * size;
        const last = Math.min(Math.ceil(width / stride) - 1, Math.ceil(toX / size - 0.5) - 1);
        for (let column = Math.max(0, Math.ceil(fromX / size - 0.5)); column <= last; column++) {
            const x = (column + 0.5) * size, { x: wayX, z: wayZ } = readCrest(air, blast, x, ground.groundY(x, z) + KNEE, z, flow), speed = Math.sqrt(wayX * wayX + wayZ * wayZ);
            if (speed > start) {
                const force = Math.min(1.3, (speed - start) / FRONT_RANGE);
                for (let i = 0; i < stride * stride; i++) {
                    const atX = column * stride + i % stride, atZ = row * stride + Math.floor(i / stride);
                    if (atX < width && atZ < height) {
                        this.take(atX + atZ * width, (atX + 0.5) * SNOW_CELL, (atZ + 0.5) * SNOW_CELL, wayX, wayZ, speed, force, 0.85, 1);
                    }
                }
            }
        }
    }
    /**
     * @param force How much stronger the air is than what the snow bears, 1 = it takes everything
     * @param share Of what it can take there, right now
     * @param way 0 = a steady stream, 1 = a front
     */
    private take(cell: number, x: number, z: number, wayX: number, wayZ: number, speed: number, force: number, share: number, way: 0 | 1): void {
        const { field, pack } = this, there = pack.amountAt(x, z);
        if (there < 0.04) {
            return;
        }
        // Loose snow goes down to what lies packed below it, fast air gets to the bare ground.
        const level = field.data[cell * 4], goal = EVEN - FULL * Math.min(1, force * (0.35 + 0.65 * pack.powder) + 0.1);
        if (level <= goal + 0.5) {
            return;
        }
        const next = level + (goal - level) * share;
        field.nudge(cell, Channel.Level, next);
        field.point(cell, wayX / speed, wayZ / speed, way ? 0.8 : Math.min(1, 2.2 * this.step));
        this.give((level - next) / FULL * there, x, z, wayX, wayZ, speed, way);
    }
    /** The snow of a cell flies off: as powder, or in lumps when it is wet or frozen. */
    private give(amount: number, x: number, z: number, wayX: number, wayZ: number, speed: number, way: 0 | 1): void {
        const { cloud, pack, crumbs, ctx: { random, ground, view, terrain } } = this;
        if (!view.contains(x, 0, z, SEEN)) {
            return;
        }
        if (pack.powder < 0.7) {
            crumbs.throw(amount * (1 - pack.powder), x, z, wayX, wayZ, speed);
        }
        const ball = BALL * cloud.coarseness / Math.max(FULLEST, cloud.room);
        this.pending += amount * pack.powder * (way ? SHAKEN : 1);
        if (this.pending >= ball) {
            this.pending -= ball;
            const atX = x + random.spread(SNOW_CELL), atZ = z + random.spread(SNOW_CELL), out = SET_OFF[way];
            // Craters and tracks have none left to give.
            const left = terrain.snowAt(atX, atZ);
            left > 0.1 && cloud.lift(atX, ground.groundY(atX, atZ) + 14, atZ, wayX * out, speed * KICK[way] * random.range(0.4, 1.6), wayZ * out, ball * left,
                way ? random.range(...SHEET) : undefined);
        }
    }
}
