import { GRAVITY } from '@/engine/view3d/things/proportions';
import type { VfxRandom } from '../../core/VfxRandom';
import type { StoneBody } from './StoneBody';
import type { StoneGround } from './StoneGround';
const TILE = 256;
/** Seconds of a step at most: a stone must not go through the ground between two of them. */
const STEP = 0.0105;
/** The same while more stones than this are on their way: nobody can follow a single one then. */
const CROWD = 130, CROWD_STEP = 0.0175;
/** A place that is so much higher than a stone is no floor for it but a wall, in world units. */
const WALL = 64;
/** Share of its speed that a stone keeps when it hits the ground, below which speed it keeps nothing, and its friction. */
const BOUNCE = 0.24, LEAST_BOUNCE = 70, FRICTION = 0.62;
/** Of a stone that rolls: share of its speed and of its spin that it loses per second while it touches the ground. */
const DRAG = 1.1, SPIN_DRAG = 2.6;
/** Below this speed it finds hold between other stones, and stops this much sooner. */
const HOLDING = 75, HOLD_DRAG = 7;
/** Rubble swallows a hit: this share of the bounce is lost in it, and a stone finds hold there at so much more speed and so much faster. */
const SWALLOWED = 0.8, SOFT_HOLDING = 0.6, SOFT_DRAG = 1.6;
/** Seconds after which a stone that still trembles between others finds more and more hold, and how much more per second. */
const TIRING = 3.2, TIRED_DRAG = 3.5;
/** Half heights from its middle down to the ground at most, or it only hangs on a brink with a corner. Its weight pulls it over then, with this share of gravity. */
const HELD = 2.2, PULLED = 0.9;
/** World units per second at which it counts as still, at its middle and at its corners, and the seconds until it stays. */
const STILL = 17, STILL_CORNERS = 24, STILL_SECONDS = 0.25;
/** Loose rock does not rest on anything steeper than this, 39 degrees. Seen from the middle of a stone so many of its half heights away and at least so far, how fast it tips over then, and how often at most. */
const STEEPEST = 0.81, TIPPING_WAY = 1.7, LEAST_WAY = 48, TIPPING = [45, 95] as const, TIPS = 1;
/** Nobody waits longer than that for a stone that cannot find its place, and as much of it at most counts for its pieces as well. */
const LONGEST = 9, SPENT = 6;
/** Half height of a stone that rolls as the values above say, in world units. Smaller ones get stuck between others, large ones roll over them and get furthest. */
const ROLLING_SIZE = 30, GRIP = [0.3, 2.4] as const;
/** Share of its half height that a stone sinks into fresh rubble when it falls on it. */
const SINKS = [0.3, 0.95] as const;
/** Speed towards the ground at which a block falls apart, what is left of that for one full of fissures, and from how many pieces on it is one. */
const BREAKING = [120, 300] as const, ROTTEN = 0.4, ROTTEN_PIECES = 6;
/** How hard a block that is still whole when it comes to rest falls apart then: it crumbles where it lies. */
const CRUMBLING = 70;
/** Seconds after it began to move from which on a stone feels its neighbours: before that they touch all over. */
const LONELY = 0.2;
/** Half height in world units from which on a stone pushes others aside, 0.7 metres high. */
const BULKY = 15;
/** Speed at which a stone sinks in water, and how fast it is held up there. */
const SINKING = 70, WATER_DRAG = 5;
/** World units per second at which a stone goes into the ground when its time is over, at least, and the seconds that the way down from a high heap takes. */
const BURYING = 9, BURYING_SECONDS = 18;
/** Seconds from one look for stones whose heap has sunk away below them to the next, from which gap on they follow it and from which on they fall, and how fast they follow, in world units. */
const SAGGING = 0.25, HANGING = 9, UNHELD = 36, FOLLOWING = 15;
/** Stones that one frame looks at for that. */
const SAG_WORK = 45;
/** Seconds in which a stone that has settled goes along with ground that moves. Afterwards it finds its place again. */
const RIDING = 2.2;
/** Share of the stones that stay for good, as much of them as people and tracks can step over, and how unlike they are in that. */
const STAYING = 0.62, UNLIKE = [0.45, 1.35] as const;
/** Ways around a stone in which it can fall over. */
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]] as const;
/** The same share on firm ground. There a stone lies on top, or the grass would hide what is left of it. */
const STAYING_ON_TOP = 0.92;
export enum State {
    /** Part of the wall. */
    Waiting = 0,
    /** Leans out with its column. */
    Leaning = 1,
    Falling = 2,
    Lying = 3,
    /** Goes down in water. */
    Drowning = 4,
    /** Sinks into the rubble, until nobody sees it any more or only its top looks out. */
    Burying = 5,
    Gone = 6,
    /** Its top looks out of the rubble, and that is how it stays. */
    Settled = 7
}
/** A stone on its way down, and what it falls apart into. */
export class FallingStone {
    state = State.Waiting;
    /** Seconds since it moved, and in which it has hardly moved. */
    age = 0;
    quiet = 0;
    /** How often it has tipped over because it lay too steep. */
    tips = 0;
    /** Its pieces go on without it. */
    isInPieces = false;
    /** Seconds until it is drawn. The wall that it is a part of has a picture of its own, which goes down behind it. */
    hidden = 0;
    /** What it lay on goes down, and it goes along. */
    isHanging = false;
    /** World units from the ground to its middle when it had settled. */
    above = 0;
    /** It has settled on firm ground and not among rubble. */
    isInTheOpen = false;
    /** Speed towards the ground that it does not stand. */
    breaksAt: number;
    /** 0..1, its own number: whether it stays and how much of it looks out then. */
    own: number;
    /** Seconds for which the block that it is a piece of had been under way. */
    spent = 0;
    /** World units that it goes into fresh rubble, and how well it finds hold on the ground, 1 for a usual one. */
    readonly sinks: number;
    readonly grip: number;
    /**
     * @param wait Seconds until it breaks off, and later until it vanishes
     * @param pieces What is left of it after a hard hit. They have to be bodies of its own parts
     */
    constructor(readonly body: StoneBody, public wait: number, readonly pieces: readonly StoneBody[], random: VfxRandom) {
        this.breaksAt = pieces.length > 1 ? random.range(...BREAKING) * (pieces.length < ROTTEN_PIECES ? 1 : ROTTEN) : Infinity;
        this.own = random.next();
        this.sinks = body.inner * random.range(...SINKS);
        this.grip = Math.min(GRIP[1], Math.max(GRIP[0], ROLLING_SIZE / body.inner));
    }
}
/** Stones above each other that lean out of the wall together, turning around the foot of their column. */
export interface Column {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    /** Way in which it falls. */
    readonly outX: number;
    readonly outZ: number;
    readonly height: number;
    wait: number;
    angle: number;
    /** Radians per second. */
    speed: number;
    /** With the angle at which each of them loses its hold. */
    readonly stones: { readonly stone: FallingStone; readonly letsGo: number }[];
}
export interface FallListener {
    /** A stone has lost its hold. */
    loosened(stone: FallingStone): void;
    /** @param speed Towards what it hit, in world units per second */
    hit(stone: FallingStone, speed: number, x: number, y: number, z: number): void;
    /** It lies in pieces now. */
    broke(stone: FallingStone, pieces: readonly FallingStone[]): void;
    splashed(stone: FallingStone, level: number): void;
    /** It lies still. */
    settled(stone: FallingStone): void;
    /** The picture of it is not needed any more. */
    removed(stone: FallingStone): void;
}
/** Moves everything that breaks out of a cliff: columns that lean out, blocks that fall, tumble, burst, roll and pile up. */
export class StoneFall {
    readonly stones: FallingStone[] = [];
    private readonly columns: Column[] = [];
    /** Those of the present step that fly or roll. */
    private readonly falling: FallingStone[] = [];
    /** Those that have settled for good, the oldest first. */
    private readonly settled = new Set<FallingStone>();
    private most = 0;
    /** Something that others lay on has gone or goes down, and the seconds since that was looked at. */
    private isPileStale = false;
    private sagged = 0;
    /** Those that the heaps are made of, the lowest first, and how many of them have been looked at. */
    private readonly heap: FallingStone[] = [];
    private seen = 0;
    constructor(private readonly ground: StoneGround, private readonly random: VfxRandom, private readonly listener: FallListener) { }
    get mostSettled(): number {
        return this.most;
    }
    /** How many may stay for good. When there are more, those that are seen least sink as slowly as all others, see `findLeastSeen`. */
    set mostSettled(most: number) {
        this.most = most;
        this.thinOut();
    }
    get isBusy(): boolean {
        return this.stones.length > 0;
    }
    add(stone: FallingStone): void {
        this.stones.push(stone);
    }
    lean(column: Column): void {
        this.columns.push(column);
        column.stones.forEach(({ stone }) => {
            stone.state = State.Leaning;
            this.stones.push(stone);
        });
    }
    update(dt: number): void {
        const steps = Math.ceil(dt / (this.falling.length > CROWD ? CROWD_STEP : STEP)), h = dt / Math.max(1, steps);
        this.sagged += dt;
        if (this.heap.length || (this.sagged > SAGGING && this.isPileStale)) {
            this.sag();
        }
        // Most stones lie there or sink, which needs no small steps.
        for (const stone of this.stones) {
            this.goDown(stone, dt);
        }
        for (let step = 0; step < steps; step++) {
            this.falling.length = 0;
            for (let i = this.columns.length - 1; i >= 0; i--) {
                this.tip(this.columns[i], h);
                if (!this.columns[i].stones.length) {
                    this.columns.splice(i, 1);
                }
            }
            for (let i = 0; i < this.stones.length; i++) {
                this.move(this.stones[i], h);
            }
            this.keepApart();
        }
        for (let i = this.stones.length - 1; i >= 0; i--) {
            if (this.stones[i].state === State.Gone) {
                this.listener.removed(this.stones[i]);
                this.stones[i] = this.stones[this.stones.length - 1];
                this.stones.pop();
            }
        }
    }
    /** Heaps go down as a whole when the stones in them do: none is left hanging in the air. */
    private sag(): void {
        const { ground, heap } = this;
        if (!heap.length) {
            this.isPileStale = false;
            this.seen = 0;
            for (const stone of this.stones) {
                (stone.state === State.Lying || stone.state === State.Burying) && heap.push(stone);
            }
            heap.sort((a, b) => a.body.y - b.body.y);
            ground.startAnew();
        }
        for (const end = Math.min(heap.length, this.seen + SAG_WORK); this.seen < end; this.seen++) {
            const stone = heap[this.seen], isLying = stone.state === State.Lying;
            if (!isLying && stone.state !== State.Burying) {
                continue;
            }
            const gap = isLying ? -this.findDepth(stone, true) : 0;
            stone.isHanging = gap > HANGING;
            gap > UNHELD ? this.rouse(stone) : ground.pile(stone.body, true);
        }
        if (this.seen === heap.length) {
            ground.finishAnew();
            this.sagged = heap.length = 0;
        }
    }
    /** The ground of these cells has moved again: whatever lies there falls anew. */
    wake(isThere: (x: number, z: number) => boolean): void {
        for (const stone of this.stones) {
            if (isThere(stone.body.x, stone.body.z)) {
                // What has settled is held by the rubble around it and goes where that goes.
                stone.state === State.Settled ? stone.wait = RIDING : this.rouse(stone);
            }
        }
    }
    /** Something moves a stone that lies there. Whoever calls this gives it its speed. */
    rouse(stone: FallingStone): void {
        if (stone.state === State.Lying || stone.state === State.Settled) {
            this.isPileStale ||= stone.state === State.Lying;
            this.settled.delete(stone);
            stone.state = State.Falling;
            stone.isHanging = false;
            stone.age = LONELY;
            stone.spent = 0;
            stone.quiet = 0;
        }
    }
    /** Whoever builds on a place takes away what lies there. */
    clearCovered(): void {
        for (const stone of this.settled) {
            if (this.ground.isCovered(stone.body.x, stone.body.z)) {
                this.settled.delete(stone);
                stone.state = State.Gone;
            }
        }
    }
    /**
     * Something heavy goes over a stone that lies there and presses it into the ground, where it stays.
     * @param out World units that still look out in the end
     * @param share Of all the rest that goes down now
     */
    press(stone: FallingStone, out: number, share: number): void {
        const { body } = stone, deeper = (body.y + body.top - this.ground.floorAt(body.x, body.z, -Infinity) - out) * share;
        stone.wait = 0;
        if (deeper > 0.05) {
            body.y -= deeper;
            this.isPileStale = true;
        }
    }
    clear(): void {
        this.stones.forEach((stone) => this.listener.removed(stone));
        this.stones.length = this.columns.length = this.falling.length = this.heap.length = 0;
        this.settled.clear();
    }
    /** Lets the top of a stone look out that has sunk in deep enough. Firm ground carries what nobody stumbles over as it is. @returns Whether it stays */
    private settle(stone: FallingStone): boolean {
        const { body, own } = stone, { ground, settled } = this, floor = ground.floorAt(body.x, body.z, -Infinity), isFirm = ground.isFirm(body.x, body.z);
        if (!this.mostSettled || own > (isFirm ? STAYING_ON_TOP : STAYING)) {
            return false;
        }
        const room = ground.roomAt(body.x, body.z, body.reach) * (isFirm ? 1 : UNLIKE[0] + (UNLIKE[1] - UNLIKE[0]) * own / STAYING);
        if (room <= 0 || body.y + body.top - floor > room || ground.isBrink(body.x, body.z, body.reach)) {
            return false;
        }
        stone.state = State.Settled;
        stone.above = body.y - floor;
        stone.wait = 0;
        stone.isInTheOpen = isFirm;
        settled.add(stone);
        this.thinOut();
        return true;
    }
    /** When there are more that stay than there may be, some go for good. */
    private thinOut(): void {
        while (this.settled.size > this.most) {
            const least = this.findLeastSeen();
            this.settled.delete(least);
            least.state = State.Burying;
            least.own = 1;
        }
    }
    /** The oldest one among the rubble, where nobody misses it. Only when none is left there the oldest one in the open. */
    private findLeastSeen(): FallingStone {
        const [oldest] = this.settled;
        for (const stone of this.settled) {
            if (!stone.isInTheOpen) {
                return stone;
            }
        }
        return oldest;
    }
    private tip(column: Column, h: number): void {
        if ((column.wait -= h) > 0) {
            return;
        }
        const { x, y, z, outX, outZ, height } = column;
        // A tall slab that stands on its foot, the more it leans the faster it goes.
        column.speed += 1.5 * GRAVITY / height * Math.sin(column.angle + 0.13) * h;
        column.angle += column.speed * h;
        const sin = Math.sin(column.angle), cos = Math.cos(column.angle), half = Math.sin(column.angle / 2);
        for (let i = column.stones.length - 1; i >= 0; i--) {
            const { stone, letsGo } = column.stones[i], { body } = stone;
            const out = (body.homeX - x) * outX + (body.homeZ - z) * outZ, up = body.homeY - y, further = out * cos + up * sin - out;
            body.x = body.homeX + outX * further;
            body.y = y + up * cos - out * sin;
            body.z = body.homeZ + outZ * further;
            body.qx = outZ * half;
            body.qy = 0;
            body.qz = -outX * half;
            body.qw = Math.cos(column.angle / 2);
            if (column.angle > letsGo || (column.angle > 0.2 && this.findDepth(stone) > 6)) {
                // It goes on as it was moving.
                const { speed } = column, away = out + further, high = body.y - y;
                body.vx = outX * high * speed;
                body.vy = -away * speed;
                body.vz = outZ * high * speed;
                const spin = speed * this.random.range(0.7, 1.5);
                body.wx = outZ * spin + this.random.spread(0.5);
                body.wy = this.random.spread(0.6);
                body.wz = -outX * spin + this.random.spread(0.5);
                stone.state = State.Falling;
                column.stones.splice(i, 1);
                this.listener.loosened(stone);
            }
        }
    }
    /** @param isAnew Of a stone that lies there, see `StoneGround.startAnew` */
    private findDepth({ body, sinks }: FallingStone, isAnew = false): number {
        let depth = -Infinity;
        for (let i = 0; i < body.corners.length; i += 3) {
            const y = body.y + body.cornerY(i), own = this.ground.floorAt(body.x + body.cornerX(i), body.z + body.cornerZ(i), y, isAnew, sinks) - y;
            // A corner that scratches along a wall does not hold a stone up.
            depth = isAnew && own > WALL ? depth : Math.max(depth, own);
        }
        return depth;
    }
    private goDown(stone: FallingStone, dt: number): void {
        const { body } = stone;
        if (stone.state === State.Lying) {
            if (stone.isHanging) {
                body.y -= FOLLOWING * dt;
                this.isPileStale = true;
            }
            if ((stone.wait -= dt) < 0) {
                stone.state = State.Burying;
            }
        }
        else if (stone.state === State.Settled && stone.wait > 0) {
            body.y = this.ground.floorAt(body.x, body.z, -Infinity) + stone.above;
            if ((stone.wait -= dt) <= 0) {
                this.settled.delete(stone);
                stone.state = State.Burying;
            }
        }
        else if (stone.state === State.Burying) {
            const left = body.y + body.reach - this.ground.floorAt(body.x, body.z, -Infinity);
            body.y -= Math.max(BURYING, left / BURYING_SECONDS) * dt;
            this.isPileStale = true;
            if (!this.settle(stone) && left < 0) {
                stone.state = State.Gone;
            }
        }
    }
    private move(stone: FallingStone, h: number): void {
        const { body } = stone;
        switch (stone.state) {
            case State.Waiting:
                if ((stone.wait -= h) > 0) {
                    return;
                }
                stone.state = State.Falling;
                this.listener.loosened(stone);
                break;
            case State.Falling:
                break;
            case State.Drowning:
                this.drown(stone, h);
                return;
            default:
                return;
        }
        stone.age += h;
        body.vy -= GRAVITY * h;
        body.x += body.vx * h;
        body.y += body.vy * h;
        body.z += body.vz * h;
        body.turn(h);
        if (this.ground.isOutside(body.x, body.z)) {
            stone.state = State.Gone;
            return;
        }
        const water = this.ground.waterAt(body.x, body.z);
        if (water !== undefined && body.y < water + body.inner) {
            stone.state = State.Drowning;
            this.listener.splashed(stone, water);
            return;
        }
        this.falling.push(stone);
        this.meetGround(stone, h);
    }
    /** Every corner that is below the ground is pushed out again, with the speed that a hit leaves. */
    private meetGround(stone: FallingStone, h: number): void {
        const { body, sinks, grip } = stone, { ground } = this, { x, y, z, reach, inner } = body, soft = ground.softnessAt(x, z), bounce = BOUNCE * (1 - SWALLOWED * soft);
        const floorAt = (atX: number, atZ: number, atY: number) => ground.floorAt(atX, atZ, atY, false, sinks);
        const floor = floorAt(x, z, y), beside = inner * 0.6;
        const left = floorAt(x - beside, z, y), right = floorAt(x + beside, z, y), back = floorAt(x, z - beside, y), front = floorAt(x, z + beside, y);
        if (body.y - reach > Math.max(floor, left, right, back, front) && !this.isNearWall(body)) {
            stone.quiet = 0;
            return;
        }
        // The ground below it as one slope. A wall that rises beside it is none, but over a brink it slides.
        const flat = (a: number, b: number) => (a - floor > WALL && b - floor > WALL ? 0 : Math.max(-0.9, Math.min(0.9, a - floor > WALL ? (floor - b) / beside : b - floor > WALL ? (a - floor) / beside : (a - b) / (2 * beside))));
        const sx = flat(left, right), sz = flat(back, front);
        const size = 1 / Math.sqrt(sx * sx + 1 + sz * sz), slopeX = sx * size, slopeY = size, slopeZ = sz * size;
        const cellX = Math.floor(x / TILE), cellZ = Math.floor(z / TILE), speed = -(body.vx * slopeX + body.vy * slopeY + body.vz * slopeZ);
        let deepest = 0, hardest = 0, hitX = x, hitY = body.y, hitZ = z, isTouching = false;
        for (let i = 0; i < body.corners.length; i += 3) {
            const rx = body.cornerX(i), ry = body.cornerY(i), rz = body.cornerZ(i), px = x + rx, py = body.y + ry, pz = z + rz;
            const depth = floorAt(px, pz, py) - py;
            if (depth <= 0) {
                continue;
            }
            let nx = slopeX, ny = slopeY, nz = slopeZ;
            const outX = px < cellX * TILE ? cellX * TILE - px : px - (cellX + 1) * TILE, outZ = pz < cellZ * TILE ? cellZ * TILE - pz : pz - (cellZ + 1) * TILE;
            if (depth > WALL && (outX > 0 || outZ > 0)) {
                // It has run against a wall: out of it the way it came.
                const isX = outX > 0 && (outZ <= 0 || outX < outZ), push = isX ? outX : outZ;
                nx = isX ? Math.sign(x - px) : 0;
                ny = 0;
                nz = isX ? 0 : Math.sign(z - pz);
                body.x += nx * push * 0.5;
                body.z += nz * push * 0.5;
            }
            else {
                deepest = Math.max(deepest, Math.min(depth, WALL));
                isTouching = true;
            }
            const vx = body.vx + body.wy * rz - body.wz * ry, vy = body.vy + body.wz * rx - body.wx * rz, vz = body.vz + body.wx * ry - body.wy * rx;
            const towards = -(vx * nx + vy * ny + vz * nz);
            if (towards <= 0) {
                continue;
            }
            const push = towards * (towards > LEAST_BOUNCE ? 1 + bounce : 1) / body.yieldAt(nx, ny, nz, rx, ry, rz);
            body.push(nx * push, ny * push, nz * push, rx, ry, rz);
            // What slides along the ground is held back by as much as its weight allows.
            const tx = vx + nx * towards, ty = vy + ny * towards, tz = vz + nz * towards, along = Math.hypot(tx, ty, tz);
            if (along > 0.5) {
                const ux = tx / along, uy = ty / along, uz = tz / along, hold = -Math.min(FRICTION * push, along / body.yieldAt(ux, uy, uz, rx, ry, rz));
                body.push(ux * hold, uy * hold, uz * hold, rx, ry, rz);
            }
            if (towards > hardest) {
                hardest = towards;
                hitX = px;
                hitY = py;
                hitZ = pz;
            }
        }
        if (isTouching) {
            body.y += deepest * 0.4;
            const isHeld = floor > body.y - inner * HELD, hold = (body.speed < HOLDING * grip * (1 + SOFT_HOLDING * soft) ? HOLD_DRAG * (1 + SOFT_DRAG * soft) : 0) + (isHeld ? Math.max(0, stone.age + stone.spent - TIRING) * TIRED_DRAG : 0), keep = Math.max(0, 1 - (DRAG * grip + hold) * h), keepSpin = Math.max(0, 1 - (SPIN_DRAG + hold) * h);
            body.vx *= keep;
            body.vz *= keep;
            body.wx *= keepSpin;
            body.wy *= keepSpin;
            body.wz *= keepSpin;
            if (!isHeld && hitY < y) {
                const awayX = x - hitX, awayZ = z - hitZ, pull = PULLED * GRAVITY * h / (Math.hypot(awayX, awayZ) || 1);
                body.vx += awayX * pull;
                body.vz += awayZ * pull;
            }
        }
        if (hardest > LEAST_BOUNCE) {
            this.listener.hit(stone, hardest, hitX, hitY, hitZ);
        }
        if (speed > stone.breaksAt && isTouching) {
            this.shatter(stone, speed);
            return;
        }
        this.rest(stone, isTouching, h);
    }
    private isNearWall({ x, y, z, reach }: StoneBody): boolean {
        const { ground } = this, low = y - reach;
        return ground.floorAt(x - reach, z, y) > low || ground.floorAt(x + reach, z, y) > low || ground.floorAt(x, z - reach, y) > low || ground.floorAt(x, z + reach, y) > low;
    }
    private rest(stone: FallingStone, isTouching: boolean, h: number): void {
        const { body } = stone;
        stone.quiet = isTouching && body.speed < STILL && body.spin * body.reach < STILL_CORNERS ? stone.quiet + h : 0;
        if (stone.quiet > STILL_SECONDS || (stone.age + stone.spent > LONGEST && isTouching)) {
            if (stone.pieces.length > 1) {
                this.shatter(stone, CRUMBLING);
                return;
            }
            if (stone.age + stone.spent < LONGEST && this.tipOver(stone)) {
                return;
            }
            stone.state = State.Lying;
            stone.age = 0;
            body.vx = body.vy = body.vz = body.wx = body.wy = body.wz = 0;
            this.ground.pile(body);
            this.isPileStale = true;
            this.listener.settled(stone);
        }
    }
    /** @returns Whether it has started to roll again, because the heap falls off too steeply beside it */
    private tipOver(stone: FallingStone): boolean {
        const { body, sinks } = stone, { ground, random } = this, { x, y, z } = body, way = Math.max(LEAST_WAY, body.inner * TIPPING_WAY), floor = Math.max(y - body.inner * HELD, ground.floorAt(x, z, y, false, sinks));
        let lowest = floor - STEEPEST * way, outX = 0, outZ = 0;
        for (const [dx, dz] of AROUND) {
            const beside = ground.floorAt(x + dx * way, z + dz * way, y, false, sinks);
            if (beside < lowest) {
                lowest = beside;
                outX = dx;
                outZ = dz;
            }
        }
        if ((!outX && !outZ) || stone.tips++ >= TIPS) {
            return false;
        }
        const speed = random.range(...TIPPING);
        stone.quiet = 0;
        body.vx = outX * speed + random.spread(20);
        body.vz = outZ * speed + random.spread(20);
        body.vy = random.range(10, 40);
        body.wx = body.vz / body.inner;
        body.wz = -body.vx / body.inner;
        return true;
    }
    /** The fissures of a block give way, and its pieces go apart. */
    private shatter(stone: FallingStone, speed: number): void {
        const { body, pieces } = stone, { random } = this, parts: FallingStone[] = [];
        for (const piece of pieces) {
            const x = piece.homeX - body.homeX, y = piece.homeY - body.homeY, z = piece.homeZ - body.homeZ, { qx, qy, qz, qw } = body;
            const ax = qy * z - qz * y + qw * x, ay = qz * x - qx * z + qw * y, az = qx * y - qy * x + qw * z;
            const rx = x + 2 * (qy * az - qz * ay), ry = y + 2 * (qz * ax - qx * az), rz = z + 2 * (qx * ay - qy * ax);
            piece.x = body.x + rx;
            piece.y = body.y + ry;
            piece.z = body.z + rz;
            Object.assign(piece, { qx, qy, qz, qw, soot: body.soot, dust: body.dust });
            const far = Math.hypot(rx, ry, rz) || 1, kick = Math.min(150, speed * 0.3) * random.range(0.4, 1.3);
            piece.vx = body.vx + body.wy * rz - body.wz * ry + rx / far * kick;
            piece.vy = body.vy + body.wz * rx - body.wx * rz + Math.abs(ry / far) * kick * 0.6;
            piece.vz = body.vz + body.wx * ry - body.wy * rx + rz / far * kick;
            piece.wx = body.wx + random.spread(2.2);
            piece.wy = body.wy + random.spread(2.2);
            piece.wz = body.wz + random.spread(2.2);
            const part = new FallingStone(piece, 0, [piece], random);
            part.state = State.Falling;
            part.age = LONELY / 2;
            part.spent = Math.min(SPENT, stone.age + stone.spent);
            parts.push(part);
            this.stones.push(part);
        }
        stone.state = State.Gone;
        stone.isInPieces = true;
        this.listener.broke(stone, parts);
    }
    private drown(stone: FallingStone, h: number): void {
        const { body } = stone, keep = Math.max(0, 1 - WATER_DRAG * h);
        stone.age += h;
        body.vx *= keep;
        body.vz *= keep;
        body.vy += (-SINKING - body.vy) * (1 - keep);
        body.x += body.vx * h;
        body.y += body.vy * h;
        body.z += body.vz * h;
        body.turn(h);
        const water = this.ground.waterAt(body.x, body.z);
        if (water === undefined || body.y < water - body.reach * 1.4) {
            stone.state = State.Gone;
        }
    }
    /** Stones that fly or roll do not go through each other. Of two small ones nobody would see it. */
    private keepApart(): void {
        const { falling } = this, count = falling.length;
        for (let i = 0; i < count; i++) {
            const a = falling[i].body;
            if (a.inner < BULKY || falling[i].age < LONELY || falling[i].state !== State.Falling) {
                continue;
            }
            for (let k = 0; k < count; k++) {
                const b = falling[k].body, room = a.inner + b.inner, dx = b.x - a.x;
                if (dx > room || dx < -room || (k <= i && b.inner >= BULKY) || falling[k].age < LONELY || falling[k].state !== State.Falling) {
                    continue;
                }
                const dy = b.y - a.y, dz = b.z - a.z, square = dx * dx + dy * dy + dz * dz;
                if (square >= room * room || square < 1) {
                    continue;
                }
                const far = Math.sqrt(square), nx = dx / far, ny = dy / far, nz = dz / far, shareA = b.volume / (a.volume + b.volume), shareB = 1 - shareA;
                const push = (room - far) * 0.3, towards = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny + (a.vz - b.vz) * nz;
                a.x -= nx * push * shareA;
                a.y -= ny * push * shareA;
                a.z -= nz * push * shareA;
                b.x += nx * push * shareB;
                b.y += ny * push * shareB;
                b.z += nz * push * shareB;
                if (towards > 0) {
                    const jump = towards * 1.12;
                    a.vx -= nx * jump * shareA;
                    a.vy -= ny * jump * shareA;
                    a.vz -= nz * jump * shareA;
                    b.vx += nx * jump * shareB;
                    b.vy += ny * jump * shareB;
                    b.vz += nz * jump * shareB;
                }
            }
        }
    }
}
