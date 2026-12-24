import type { VfxRandom } from '../../core/VfxRandom';
import type { Heavy, SolidPlace, SolidSize } from '../../core/BodyPool';
import { LOOSENING_SECONDS } from '../breachTiming';
import { type BoulderPart, RockSort } from './breakBoulder';
import { type Breakage, breakWall, createPebble, type WallBlock } from './breakWall';
import type { FallingWall } from './findFallingWalls';
import type { Coat, Stone } from './Stone';
import { type PlacedStone, StoneBody } from './StoneBody';
import { type FallListener, FallingStone, State, StoneFall } from './StoneFall';
import type { StoneGround } from './StoneGround';
/** World units per second at which the rock gives way from the hit outward, and the seconds in which the ends of a wide wall follow. */
const SPREADING = 1300, LATEST = 0.4;
/** Seconds after which blocks are drawn in any case: until then the wall itself stands before them, later it has sunk. */
const UNSEEN = 0.42;
/** Share of the columns that lean out as a whole. The others lose their hold and drop. */
const LEANING = 0.62;
/** A nuclear strike or a truck full of explosives gives blocks more than this speed. It grinds this share of them to dust, and the others hold together this much less. */
const GRINDING = 350, GROUND = 0.6, WEAKENED = [0.1, 0.5] as const;
/** Seconds after the front from which on what is behind it follows. */
const BEHIND = [0.22, 0.5] as const;
/** World units of a wall that count as one block along it and up, to tell how many there will be. */
const BLOCK_AREA = 122 * 104;
/** Splinters of a wall, in world units, and the stones that were thrown about on a slope. */
const CRUMB = [13, 34] as const, LUMP = [38, 96] as const;
/** A unit slower than this goes around the stones, and one that weighs less than that cannot move them. */
const CREEP = 20, LEAST_MASS = 3;
/** Share of its speed that a stone gets when a vehicle pushes it, and that it keeps when it falls on one. */
const PUSHED = 1.15, HULL_BOUNCE = 0.32;
/** Of a blast of power 1: how far it moves blocks that lie there, how fast one of a metre and a half goes then, and the least speed that moves one at all. */
const SHAKEN_REACH = 170, SHAKEN_SPEED = 230, UNMOVED = 55;
/** World units that a stone still looks out of the ground after a vehicle has gone over it, and how much of the rest one frame presses down. */
const PRESSED = 6, PRESSING = 0.25;
/** Seconds from one look for batches of which only stones that stay are left to the next. */
const TIDYING = 3;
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
}
export interface FallHandler extends Pick<FallListener, 'loosened' | 'hit' | 'broke' | 'splashed' | 'settled'> { }
/** Stones that were added together. */
interface Batch {
    first: number;
    left: number;
    readonly crumbs: FallingStone[];
    readonly topAt: (x: number, z: number) => number;
    readonly sort: RockSort;
    /** Nothing in it has gone yet since its stones have settled. */
    isTidy: boolean;
}
/** Rock that breaks out of walls and slopes, comes down and lies there for a while. */
export class RockFall implements Heavy {
    private readonly fall: StoneFall;
    private readonly batches = new Map<FallingStone, Batch>();
    private stay = 20;
    private untidy = 0;
    constructor(private readonly ground: StoneGround, private readonly stage: StoneStage, private readonly random: VfxRandom, handler: FallHandler) {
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
    private prepare({ stay, settled = 0 }: FallDetail): void {
        this.stay = stay;
        this.fall.mostSettled = settled;
    }
    get isBusy(): boolean {
        return this.fall.isBusy;
    }
    get stones(): readonly FallingStone[] {
        return this.fall.stones;
    }
    /**
     * @param cover What lies on top of it
     * @param hitAt World units along the wall to the place where it was hit
     */
    breakWall(wall: FallingWall, cover: Coat, hitAt: number, shock: Shock, detail: FallDetail): void {
        const { random } = this, isGround = shock.speed > GRINDING, expected = wall.length * (wall.top - wall.low) / BLOCK_AREA * (detail.isDeep ? 1.7 : 1) * (isGround ? 1 - GROUND : 1);
        const coarse = detail.coarse * Math.max(1, Math.sqrt(expected / detail.most));
        this.prepare(detail);
        const blocks = breakWall(wall, cover, random, { ...detail, coarse }).filter(() => !isGround || !random.chance(GROUND));
        const crumbs = blocks.flatMap((block) => Array.from({ length: random.round(detail.crumbs) }, () => this.chipOff(block)));
        const { x, z, outX, outZ, topAt } = wall;
        const batch = this.addBatch(blocks.map(({ fragments }) => fragments), crumbs, (px, pz) => topAt((pz - z) * outX - (px - x) * outZ));
        if (!batch) {
            return;
        }
        if (isGround) {
            batch.stones.forEach((stone) => (stone.breaksAt *= random.range(...WEAKENED)));
        }
        const columns = new Map<string, { block: WallBlock; stone: FallingStone }[]>();
        blocks.forEach((block, i) => {
            const key = `${block.column} ${block.isFront}`, column = columns.get(key), entry = { block, stone: batch.stones[i] };
            column ? column.push(entry) : columns.set(key, [entry]);
        });
        const spreading = Math.max(SPREADING, Math.max(hitAt, wall.length - hitAt) / LATEST);
        for (const column of columns.values()) {
            const { along, isFront } = column[0].block, wait = LOOSENING_SECONDS * random.range(0.2, 1) + Math.abs(along - hitAt) / spreading + random.range(0, 0.14) + (isFront ? 0 : random.range(...BEHIND));
            column.forEach(({ stone }) => (stone.hidden = Math.min(wait, UNSEEN)));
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
        const { random } = this, stones: Stone[][] = [];
        this.prepare(detail);
        for (let i = 0; i < places.length && stones.length < detail.most; i += 3) {
            const size = random.range(...LUMP) * (random.chance(0.3) ? 1.3 : 0.8);
            stones.push([createPebble(places[i], places[i + 1], places[i + 2], size, random)]);
        }
        const batch = this.addBatch(stones, [], () => Infinity);
        batch?.stones.forEach((stone) => {
            const { body } = stone;
            stone.wait = LOOSENING_SECONDS * random.range(0, 0.6) + Math.hypot(body.x - shock.x, body.z - shock.z) / SPREADING;
            this.kick(body, shock, random.range(0.5, 1.2));
            body.vx += downX * random.range(20, 130);
            body.vz += downZ * random.range(20, 130);
            body.vy += random.range(20, 200) * Math.min(1.6, shock.speed / 260);
            this.spin(body, 3);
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
            const { body, state } = stone, wayX = body.x - x, wayZ = body.z - z, isLying = state === State.Lying, isSettled = state === State.Settled;
            if (Math.abs(wayX) > reach + body.inner || Math.abs(wayZ) > reach + body.inner || (!isLying && !isSettled && state !== State.Falling) || (isLying && speed < CREEP)) {
                continue;
            }
            const along = wayX * dirX + wayZ * dirZ, across = wayZ * dirX - wayX * dirZ, sign = across < 0 ? -1 : 1;
            const ahead = (along > 0 ? front - along : rear + along) + body.inner, beside = side - Math.abs(across) + body.inner, above = y + top + body.inner - body.y;
            if (ahead <= 0 || beside <= 0 || above <= 0) {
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
            body.vx = Math.max(-420, Math.min(420, outX * out + vx * PUSHED * 0.6));
            body.vz = Math.max(-420, Math.min(420, outZ * out + vz * PUSHED * 0.6));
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
        if ((this.untidy += dt) > TIDYING) {
            this.untidy = 0;
            this.tidy();
        }
    }
    clear(): void {
        this.fall.clear();
        this.ground.clearAll();
    }
    private addBatch(blocks: readonly (readonly Stone[])[], crumbs: readonly Stone[], topAt: (x: number, z: number) => number, sort = RockSort.Cliff): { stones: FallingStone[] } | undefined {
        const all = [...blocks.flat(), ...crumbs], first = all.length ? this.stage.add(all, topAt, sort) : -1;
        if (first < 0) {
            return undefined;
        }
        let number = first;
        const place = (stone: Stone): PlacedStone => ({ stone, number: number++ });
        const batch: Batch = { first, left: blocks.length, crumbs: [], topAt, sort, isTidy: false };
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
    /** A batch keeps room for all that has ever been in it. Once only stones that stay are left, they get a smaller one. */
    private tidy(): void {
        const kept = new Map<Batch, FallingStone[]>();
        for (const stone of this.fall.stones) {
            const batch = this.batches.get(stone);
            if (batch && !batch.isTidy) {
                const stones = kept.get(batch);
                stones ? stones.push(stone) : kept.set(batch, [stone]);
            }
        }
        for (const [batch, stones] of kept) {
            const parts = stones.flatMap(({ body }) => body.parts), isStill = stones.every(({ state, wait }) => state === State.Settled && wait <= 0);
            const first = isStill ? this.stage.add(parts.map(({ stone }) => stone), batch.topAt, batch.sort) : -1;
            if (first < 0) {
                continue;
            }
            parts.forEach((part, i) => (part.number = first + i));
            stones.forEach(({ body }) => this.show(body));
            this.stage.release(batch.first);
            batch.first = first;
            batch.isTidy = true;
            batch.crumbs.length = 0;
        }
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
    private drop(stone: FallingStone, wait: number, { outX, outZ }: FallingWall, shock: Shock): void {
        const { random } = this, { body } = stone, out = random.range(15, 85);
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
