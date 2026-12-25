import type { VfxRandom } from '../../core/VfxRandom';
import type { Heavy, SolidPlace, SolidSize } from '../../core/BodyPool';
import { LOOSENING_SECONDS } from '../breachTiming';
import { type BoulderPart, RockSort } from './breakBoulder';
import { type Breakage, breakWall, createPebble, type WallBlock } from './breakWall';
import type { FallingWall } from './findFallingWalls';
import type { Flight } from './flingStones';
import type { Coat, Stone } from './Stone';
import { type PlacedStone, StoneBody } from './StoneBody';
import { type FallListener, FallingStone, State, StoneFall } from './StoneFall';
import type { StoneGround } from './StoneGround';
import { type SnowGauge, StoneSnow } from './StoneSnow';
/** World units per second at which the rock gives way from the hit outward, and the seconds in which the ends of a wide wall follow. */
const SPREADING = 1300, LATEST = 0.4;
/** Seconds after which blocks are drawn in any case: until then the wall itself stands before them, later it has sunk. */
const UNSEEN = 0.42;
/** Share of the columns that lean out as a whole. The others lose their hold and drop. */
const LEANING = 0.62;
/** A nuclear strike or a truck full of explosives gives blocks more than this speed. It grinds this share of them to dust, and the others hold together this much less. */
const GRINDING = 350, GROUND = 0.6, WEAKENED = [0.1, 0.5] as const;
/** World units per second with which single blocks leave a wall, those at its top. */
const CARRIED = [30, 185] as const;
/** Seconds after the front from which on what is behind it follows. */
const BEHIND = [0.22, 0.5] as const;
/** World units of a wall that count as one block along it and up, to tell how many there will be. */
const BLOCK_AREA = 122 * 104;
/** Splinters of a wall, in world units, and the stones that were thrown about on a slope. */
const CRUMB = [13, 34] as const, LUMP = [38, 96] as const;
/** A unit slower than this goes around the stones, and one that weighs less than that cannot move them. */
const CREEP = 20, LEAST_MASS = 3;
/** Share of its own half that a block reaches into a hull until it counts as inside. */
const INSIDE = 0.6;
/** Share of its speed that a stone gets when a vehicle pushes it, and that it keeps when it falls on one. */
const PUSHED = 1.15, HULL_BOUNCE = 0.32;
/** World units per second that it gets at most, or a fast tank would throw all of a slope up to its top. Those within this share of its half width go below it and not aside. */
const SHOVED = 180, UNDER = 0.65;
/** Of a blast of power 1: how far it moves blocks that lie there, how fast one of a metre and a half goes then, and the least speed that moves one at all. */
const SHAKEN_REACH = 170, SHAKEN_SPEED = 230, UNMOVED = 55;
/** World units that a stone still looks out of the ground after a vehicle has gone over it, and how much of the rest one frame presses down. */
const PRESSED = 6, PRESSING = 0.25;
/** Seconds from one look for batches with many stones that nobody needs any more to the next, and the share of theirs that is still in use then at most. */
const TIDYING = 3, WORTH = 0.75;
/** How much coarser a wall breaks each time that there is no room for its blocks. */
const COARSER = [1, 1.35, 1.9] as const;
/** Milliseconds of a frame in which walls are broken, after which the next one waits. */
const BREAKING = 4;
/** Who draws the stones. */
export interface StoneStage {
    /**
     * Nobody sees them before they are placed.
     * @param topAt Height of the ground above the rock that they come from: right below it is earth
     * @returns Number of the first one, the others follow, or -1 if there is no room
     */
    add(stones: readonly Stone[], topAt: (x: number, z: number) => number, sort?: RockSort): number;
    place(stone: number, body: StoneBody): void;
    hide(stone: number): void;
    /** All of them that were added together are gone. */
    release(first: number): void;
    /**
     * Of all that were added together only these are left, which look as before.
     * @param kept Their numbers, the lowest first
     * @returns New number of the first one, the others follow
     */
    pack(first: number, kept: readonly number[]): number;
}
/** What has broken the rock. */
export interface Shock {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    /** World units per second that it gives to a block right beside it, and the distance at which half of that is left. */
    readonly speed: number;
    readonly reach: number;
}
export interface FallDetail extends Breakage {
    /** Stones at once in a single fall. */
    readonly most: number;
    /** Splinters for every block. */
    readonly crumbs: number;
    /** Seconds that the stones lie there before they go into the rubble. */
    readonly stay: number;
    /** Stones on all of the map whose tops look out of it for good. */
    readonly settled?: number;
    /** Share of the usual number of stones that a hit throws into the open. */
    readonly thrown?: number;
}
export interface FallHandler extends Pick<FallListener, 'loosened' | 'hit' | 'broke' | 'splashed' | 'settled'> { }
/** Stones that were added together. */
interface Batch {
    first: number;
    left: number;
    /** Numbers that it takes. */
    room: number;
    readonly crumbs: FallingStone[];
}
/** Stones that are to be made. */
interface Order {
    readonly make: (late: number) => void;
    /** Seconds since the hit. */
    late: number;
}
/** Rock that breaks out of walls and slopes, comes down and lies there for a while. */
export class RockFall implements Heavy {
    private readonly fall: StoneFall;
    private readonly batches = new Map<FallingStone, Batch>();
    private readonly orders: Order[] = [];
    private readonly snow: StoneSnow;
    private stay = 20;
    private untidy = 0;
    constructor(private readonly ground: StoneGround, private readonly stage: StoneStage, private readonly random: VfxRandom, handler: FallHandler, gauge: () => SnowGauge | undefined = () => undefined) {
        this.snow = new StoneSnow(gauge);
        this.fall = new StoneFall(ground, random, {
            loosened: (stone) => {
                this.splinter(stone, 0.6);
                handler.loosened(stone);
            },
            hit: (stone, speed, x, y, z) => handler.hit(stone, speed, x, y, z),
            broke: (stone, pieces) => {
                const batch = this.batches.get(stone);
                pieces.forEach((piece) => batch && this.batches.set(piece, batch));
                batch && (batch.left += pieces.length);
                this.splinter(stone, 1);
                handler.broke(stone, pieces);
            },
            splashed: (stone, level) => handler.splashed(stone, level),
            settled: (stone) => {
                stone.wait = this.stay * random.range(0.6, 1.4);
                handler.settled(stone);
            },
            removed: (stone) => this.remove(stone),
        });
    }
    /** For the next falls. Whatever is on its way or lies there already goes on as it is, only too many of those that stay sink. */
    prepare({ stay, settled = 0 }: Pick<FallDetail, 'stay' | 'settled'>): void {
        this.stay = stay;
        this.fall.mostSettled = settled;
    }
    get isBusy(): boolean {
        return this.fall.isBusy || this.orders.length > 0;
    }
    get stones(): readonly FallingStone[] {
        return this.fall.stones;
    }
    /**
     * Its blocks are made in the frames after the hit, in which so much else has to be done. Until they are drawn the wall stands before them.
     * @param cover What lies on top of it
     * @param hitAt World units along the wall to the place where it was hit
     */
    breakWall(wall: FallingWall, cover: Coat, hitAt: number, shock: Shock, detail: FallDetail): void {
        this.orders.push({ late: 0, make: (late) => this.breakNow(wall, cover, hitAt, shock, detail, late) });
    }
    private work(dt: number): void {
        const { orders } = this, start = performance.now();
        while (orders.length && orders[0].late > 0 && performance.now() - start < BREAKING) {
            const { make, late } = orders.shift()!;
            make(late);
        }
        for (const order of orders) {
            order.late += dt;
        }
    }
    private breakNow(wall: FallingWall, cover: Coat, hitAt: number, shock: Shock, detail: FallDetail, late: number): void {
        const { random } = this, isGround = shock.speed > GRINDING, expected = wall.length * (wall.top - wall.low) / BLOCK_AREA * (detail.isDeep ? 1.7 : 1) * (isGround ? 1 - GROUND : 1);
        const coarse = detail.coarse * Math.max(1, Math.sqrt(expected / detail.most));
        this.prepare(detail);
        const { x, z, outX, outZ, topAt } = wall;
        let blocks: WallBlock[] = [], batch: { stones: FallingStone[] } | undefined;
        for (const coarser of COARSER) {
            blocks = breakWall(wall, cover, random, { ...detail, coarse: coarse * coarser }).filter(() => !isGround || !random.chance(GROUND));
            const crumbs = blocks.flatMap((block) => Array.from({ length: coarser > 1 ? 0 : random.round(detail.crumbs) }, () => this.chipOff(block)));
            batch = this.addBatch(blocks.map(({ fragments }) => fragments), crumbs, (px, pz) => topAt((pz - z) * outX - (px - x) * outZ));
            if (batch) {
                break;
            }
        }
        if (!batch) {
            return;
        }
        const { stones } = batch;
        if (isGround) {
            stones.forEach((stone) => (stone.breaksAt *= random.range(...WEAKENED)));
        }
        const columns = new Map<string, { block: WallBlock; stone: FallingStone }[]>();
        blocks.forEach((block, i) => {
            const key = `${block.column} ${block.isFront}`, column = columns.get(key), entry = { block, stone: stones[i] };
            column ? column.push(entry) : columns.set(key, [entry]);
        });
        const spreading = Math.max(SPREADING, Math.max(hitAt, wall.length - hitAt) / LATEST);
        for (const column of columns.values()) {
            const { along, isFront } = column[0].block, wait = LOOSENING_SECONDS * random.range(0.2, 1) + Math.abs(along - hitAt) / spreading + random.range(0, 0.14) + (isFront ? 0 : random.range(...BEHIND)) - late;
            column.forEach(({ stone }) => (stone.hidden = Math.min(wait, UNSEEN - late)));
            const isLeaning = isFront && column.length > 1 && random.chance(LEANING);
            isLeaning ? this.leanOut(wall, column.map(({ stone }) => stone), wait, shock) : column.forEach(({ stone }, level) => this.drop(stone, wait + level * random.range(0, 0.06), wall, shock));
        }
    }
    /**
     * Stones that a blast throws out of a slope of rubble.
     * @param places Where they lie, one after the other x, y, z
     * @param downX Way down the slope, of any length up to 1
     */
    throwOut(places: readonly number[], shock: Shock, downX: number, downZ: number, detail: FallDetail): void {
        this.orders.push({ late: 0, make: (late) => this.throwNow(places, shock, downX, downZ, detail, late) });
    }
    private throwNow(places: readonly number[], shock: Shock, downX: number, downZ: number, detail: FallDetail, late: number): void {
        const { random } = this, stones: Stone[][] = [];
        this.prepare(detail);
        for (let i = 0; i < places.length && stones.length < detail.most; i += 3) {
            const size = random.range(...LUMP) * (random.chance(0.3) ? 1.3 : 0.8);
            stones.push([createPebble(places[i], places[i + 1], places[i + 2], size, random)]);
        }
        const batch = this.addBatch(stones, [], () => Infinity);
        batch?.stones.forEach((stone) => {
            const { body } = stone;
            stone.wait = LOOSENING_SECONDS * random.range(0, 0.6) + Math.hypot(body.x - shock.x, body.z - shock.z) / SPREADING - late;
            this.kick(body, shock, random.range(0.5, 1.2));
            body.vx += downX * random.range(20, 130);
            body.vz += downZ * random.range(20, 130);
            body.vy += random.range(20, 200) * Math.min(1.6, shock.speed / 260);
            this.spin(body, 3);
            this.fall.add(stone);
        });
    }
    /**
     * Stones that a hit throws into the open. Some of them stay where they come down, also in a meadow.
     * @param cut Makes them in one of the next frames, as the blocks of a wall
     */
    fling(cut: () => readonly Flight[], detail: FallDetail): void {
        this.orders.push({ late: 0, make: () => this.flingNow(cut(), detail) });
    }
    private flingNow(flights: readonly Flight[], detail: FallDetail): void {
        this.prepare(detail);
        this.addBatch(flights.map(({ stone }) => [stone]), [], () => Infinity)?.stones.forEach((stone, i) => {
            const { body } = stone, { vx, vy, vz } = flights[i];
            Object.assign(body, { vx, vy, vz });
            this.spin(body, 7);
            this.fall.add(stone);
        });
    }
    /**
     * A boulder flies to pieces.
     * @param x Its middle on the ground
     */
    burst(parts: readonly BoulderPart[], sort: RockSort, x: number, z: number, shock: Shock, detail: FallDetail): void {
        const { random } = this, crumbs: Stone[] = [];
        this.prepare(detail);
        for (const { stone } of parts) {
            for (let i = random.round(detail.crumbs * 0.8); i > 0; i--) {
                crumbs.push(this.chipOff({ fragments: [stone] }));
            }
        }
        const batch = this.addBatch(parts.map(({ stone }) => [stone]), crumbs, () => Infinity, sort);
        batch?.stones.forEach((stone, i) => {
            const { body } = stone, { x: px, y: py, z: pz, turn: [qx, qy, qz, qw] } = parts[i], wayX = px - x, wayZ = pz - z, way = Math.hypot(wayX, wayZ) || 1;
            Object.assign(body, { x: px, y: py, z: pz, qx, qy, qz, qw });
            this.kick(body, shock, random.range(0.5, 1.15));
            // Whatever held it together is gone: it falls apart to all sides.
            const out = random.range(30, 120) * Math.min(1, way / 60);
            body.vx += wayX / way * out;
            body.vz += wayZ / way * out;
            body.vy += random.range(10, 130);
            this.spin(body, 2.4);
            this.fall.add(stone);
        });
    }
    /** Vehicles push stones out of their way, and what falls on one bounces off. */
    meet({ x, y, z, dirX, dirZ, vx, vz }: SolidPlace, { front, rear, side, top }: SolidSize, mass: number): void {
        if (mass < LEAST_MASS || !this.fall.isBusy) {
            return;
        }
        const reach = Math.hypot(Math.max(front, rear), side), speed = Math.hypot(vx, vz);
        for (const stone of this.fall.stones) {
            const { body, state } = stone, wayX = body.x - x, wayZ = body.z - z, isLying = state === State.Lying, isSinking = state === State.Burying, isSettled = state === State.Settled;
            if (Math.abs(wayX) > reach + body.inner || Math.abs(wayZ) > reach + body.inner || (!isLying && !isSinking && !isSettled && state !== State.Falling)) {
                continue;
            }
            const along = wayX * dirX + wayZ * dirZ, across = wayZ * dirX - wayX * dirZ, sign = across < 0 ? -1 : 1;
            const ahead = (along > 0 ? front - along : rear + along) + body.inner, beside = side - Math.abs(across) + body.inner, above = y + top + body.inner - body.y;
            // Of a heap all goes down that is in its way, or it would drive through below the upper ones.
            const isPressed = isSinking || (isLying && Math.abs(across) < side * UNDER);
            if (ahead <= 0 || beside <= 0 || (above <= 0 && !isPressed)) {
                continue;
            }
            if (isLying && speed < CREEP) {
                // It found no way out of a hull that stands. There it does not stay.
                if (above > 0 && Math.min(ahead, beside) > body.inner * INSIDE) {
                    stone.wait = 0;
                    stone.own = 1;
                }
                continue;
            }
            if (isSettled) {
                const deeper = (stone.above + body.top - PRESSED) * PRESSING;
                if (deeper > 0.05) {
                    stone.above -= deeper;
                    body.y -= deeper;
                    this.show(body);
                }
                continue;
            }
            if (isPressed) {
                this.fall.press(stone, PRESSED, PRESSING);
                continue;
            }
            this.fall.rouse(stone);
            if (body.vy < 0 && above < Math.min(ahead, beside) + body.inner) {
                body.y += above;
                body.vy *= -HULL_BOUNCE;
                body.vx += -dirZ * sign * this.random.range(20, 90);
                body.vz += dirX * sign * this.random.range(20, 90);
                this.spin(body, 1.6);
                continue;
            }
            // Out of the way to the side that is nearer, and on in front of it.
            const outX = -dirZ * sign, outZ = dirX * sign, push = Math.min(beside, 9), out = speed * 0.55 + 22;
            body.x += outX * push;
            body.z += outZ * push;
            body.vx = Math.max(-SHOVED, Math.min(SHOVED, outX * out + vx * PUSHED * 0.6));
            body.vz = Math.max(-SHOVED, Math.min(SHOVED, outZ * out + vz * PUSHED * 0.6));
            body.vy = Math.max(body.vy, Math.min(60, speed * 0.2));
            body.wx = body.vz / Math.max(18, body.inner) * 0.6;
            body.wz = -body.vx / Math.max(18, body.inner) * 0.6;
        }
    }
    /** An explosion among blocks that lie there. */
    shake({ x, y, z, power }: { x: number; y: number; z: number; power: number }): void {
        const force = Math.sqrt(power), shock: Shock = { x, y: y - 40, z, speed: Math.min(900, SHAKEN_SPEED * force), reach: SHAKEN_REACH * force };
        for (const stone of this.fall.stones) {
            const { body, state } = stone;
            if (state !== State.Lying && state !== State.Settled) {
                continue;
            }
            const speed = this.speedAt(shock, body.x, body.y, body.z) * lightness(body);
            if (speed > UNMOVED) {
                this.fall.rouse(stone);
                this.kick(body, shock, this.random.range(0.6, 1.2));
                body.vy = Math.max(body.vy, speed * this.random.range(0.35, 0.8));
                this.spin(body, 2.2);
            }
        }
    }
    /** The ground has moved below what lies there. */
    wake(isThere: (x: number, z: number) => boolean): void {
        this.fall.wake(isThere);
    }
    update(dt: number): void {
        if (this.orders.length) {
            this.work(dt);
        }
        if (!this.fall.isBusy) {
            return;
        }
        this.fall.update(dt);
        for (const stone of this.fall.stones) {
            if (stone.hidden > 0) {
                stone.hidden -= dt;
            }
            else if (stone.state === State.Lying ? stone.isHanging : stone.state !== State.Settled || stone.wait > 0) {
                this.show(stone.body);
            }
        }
        this.snow.update(dt, this.fall.stones, this.batchOf, this.showBody);
        if ((this.untidy += dt) > TIDYING) {
            this.untidy = this.tidy(false) ? TIDYING - 0.1 : 0;
        }
    }
    clear(): void {
        this.orders.length = 0;
        this.fall.clear();
        this.snow.clear();
        this.ground.clearAll();
    }
    private addBatch(blocks: readonly (readonly Stone[])[], crumbs: readonly Stone[], topAt: (x: number, z: number) => number, sort = RockSort.Cliff): { stones: FallingStone[] } | undefined {
        const all = [...blocks.flat(), ...crumbs], add = () => (all.length ? this.stage.add(all, topAt, sort) : -1);
        let first = add();
        if (first < 0 && all.length && this.tidy(true)) {
            first = add();
        }
        if (first < 0) {
            return undefined;
        }
        let number = first;
        const place = (stone: Stone): PlacedStone => ({ stone, number: number++ });
        const batch: Batch = { first, left: blocks.length, room: all.length, crumbs: [] };
        const stones = blocks.map((fragments) => {
            const parts = fragments.map(place), body = new StoneBody(parts);
            const stone = new FallingStone(body, 0, parts.length > 1 ? parts.map((part) => new StoneBody([part])) : [body], this.random);
            this.batches.set(stone, batch);
            return stone;
        });
        for (const crumb of crumbs) {
            batch.crumbs.push(new FallingStone(new StoneBody([place(crumb)]), 0, [], this.random));
        }
        return { stones };
    }
    /**
     * A batch keeps room for all that has ever been in it, until what is left moves together.
     * @param isUrgent All of them at once, otherwise only the next one of which most is not needed any more
     * @returns Whether there is more room now
     */
    private tidy(isUrgent: boolean): boolean {
        this.fall.clearCovered();
        const needed = new Map<Batch, PlacedStone[]>(), moving = new Set<Batch>();
        for (const stone of this.fall.stones) {
            const batch = this.batches.get(stone), parts = batch && needed.get(batch);
            if (batch) {
                parts ? parts.push(...stone.body.parts) : needed.set(batch, [...stone.body.parts]);
                stone.state < State.Lying && moving.add(batch);
            }
        }
        let isRoomier = false;
        for (const [batch, parts] of needed) {
            if (!moving.has(batch)) {
                batch.crumbs.length = 0;
            }
            parts.push(...batch.crumbs.flatMap(({ body }) => body.parts));
            if (parts.length > batch.room * (isUrgent ? 0.99 : WORTH)) {
                continue;
            }
            parts.sort((a, b) => a.number - b.number);
            batch.first = this.stage.pack(batch.first, parts.map(({ number }) => number));
            batch.room = parts.length;
            parts.forEach((part, i) => (part.number = batch.first + i));
            isRoomier = true;
            if (!isUrgent) {
                break;
            }
        }
        return isRoomier;
    }
    private leanOut(wall: FallingWall, stones: readonly FallingStone[], wait: number, shock: Shock): void {
        const { random } = this, { outX, outZ } = wall, sorted = [...stones].sort((a, b) => a.body.y - b.body.y), low = sorted[0].body, high = sorted[sorted.length - 1].body;
        const foot = low.y - low.inner, height = Math.max(120, high.y + high.inner - foot);
        const push = Math.min(1.1, this.speedAt(shock, low.x, high.y, low.z) / height * 0.8);
        // Its foot is crushed, so that it turns around a place somewhat inside of it.
        this.fall.lean({
            x: low.x + outX * low.inner * 0.35, y: foot, z: low.z + outZ * low.inner * 0.35, outX, outZ, height, wait, angle: 0, speed: random.range(0.12, 0.45) + push,
            stones: sorted.map((stone, i) => ({ stone, letsGo: random.range(0.2, 0.42) + 0.16 * (sorted.length - 1 - i) })),
        });
    }
    private drop(stone: FallingStone, wait: number, { outX, outZ, low, top }: FallingWall, shock: Shock): void {
        // The rock below it gives way outwards, and what comes from further up is carried along further.
        const { random } = this, { body } = stone, out = random.range(...CARRIED) * (0.4 + 0.6 * (body.y - low) / (top - low));
        stone.wait = wait;
        this.kick(body, shock, random.range(0.6, 1.2));
        body.vx += outX * out;
        body.vz += outZ * out;
        const spin = random.range(0, 1.1);
        body.wx += outZ * spin;
        body.wz -= outX * spin;
        this.spin(body, 0.35);
        this.fall.add(stone);
    }
    /** Speed that a blast gives to a stone. */
    private kick(body: StoneBody, shock: Shock, share: number): void {
        const dx = body.x - shock.x, dy = body.y - shock.y, dz = body.z - shock.z, far = Math.hypot(dx, dy, dz) || 1;
        const speed = this.speedAt(shock, body.x, body.y, body.z) * share * lightness(body);
        body.vx += dx / far * speed;
        body.vy += Math.max(-0.2, dy / far) * speed;
        body.vz += dz / far * speed;
    }
    private speedAt({ x, y, z, speed, reach }: Shock, toX: number, toY: number, toZ: number): number {
        const far = Math.hypot(toX - x, toY - y, toZ - z) / reach;
        return speed / (1 + far * far);
    }
    private spin(body: StoneBody, most: number): void {
        body.wx += this.random.spread(most);
        body.wy += this.random.spread(most);
        body.wz += this.random.spread(most);
    }
    /** A splinter that fits somewhere into a block, where the paint is that of the rock around it. */
    private chipOff({ fragments }: Pick<WallBlock, 'fragments'>): Stone {
        const { random } = this, { points } = random.pick(random.pick(fragments)), at = random.int(0, points.length / 3 - 1) * 3;
        return createPebble(points[at], points[at + 1], points[at + 2], random.range(...CRUMB) * (random.chance(0.2) ? 1.5 : 1), random, 4);
    }
    /** Splinters jump off a stone that broke out or burst. */
    private splinter(stone: FallingStone, share: number): void {
        const { random } = this, { body } = stone, batch = this.batches.get(stone);
        if (!batch?.crumbs.length || !body.parts[0]) {
            return;
        }
        for (let i = random.round(share * 2.2); i > 0 && batch.crumbs.length; i--) {
            const crumb = batch.crumbs.pop()!, corner = random.int(0, body.corners.length / 3 - 1) * 3, { body: small } = crumb;
            const rx = body.cornerX(corner), ry = body.cornerY(corner), rz = body.cornerZ(corner), far = Math.hypot(rx, ry, rz) || 1, speed = random.range(30, 190);
            small.x = body.x + rx * 0.85;
            small.y = body.y + ry * 0.85;
            small.z = body.z + rz * 0.85;
            small.vx = body.vx * 0.8 + rx / far * speed;
            small.vy = body.vy * 0.8 + Math.max(0.1, ry / far) * speed;
            small.vz = body.vz * 0.8 + rz / far * speed;
            this.spin(small, 9);
            crumb.state = State.Falling;
            batch.left++;
            this.batches.set(crumb, batch);
            this.fall.add(crumb);
        }
    }
    private readonly batchOf = (stone: FallingStone): Batch | undefined => this.batches.get(stone);
    private readonly showBody = (body: StoneBody): void => this.show(body);
    private show(body: StoneBody): void {
        for (const { number } of body.parts) {
            this.stage.place(number, body);
        }
    }
    private remove(stone: FallingStone): void {
        const batch = this.batches.get(stone);
        this.batches.delete(stone);
        if (!stone.isInPieces) {
            stone.body.parts.forEach(({ number }) => this.stage.hide(number));
        }
        if (batch && --batch.left === 0) {
            this.stage.release(batch.first);
        }
    }
}
/** Large ones are harder to move. */
const lightness = ({ volume }: StoneBody): number => Math.min(1.7, 90 / Math.cbrt(volume));
