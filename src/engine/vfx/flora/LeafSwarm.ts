import { airField, type Flow } from "../air/AirField";
import { Surface, type GroundModel } from "../core/GroundModel";
import type { VfxRandom } from "../core/VfxRandom";
import type { ViewWindow } from "../core/ViewWindow";
import { LEAF_MAKES, LeafShape, layDown, packLook, pickUp } from "./leafKinds";
/** Numbers per piece that go to the graphics card: place, size, turn around the vertical axis, tilt, roll, look. */
export const LEAF_FLOATS = 8;
/** More than any quality asks for. */
export const MOST_LEAVES = 6000;
enum State { Flying, Lying, Afloat, Fading }
/**
 * The air at a piece is asked for in every so many-th frame. Those that lie are looked at in every so many-th, less often if only the
 * weather blows: gusts take longer to come than an explosion.
 */
const ASKING = 3;
const LOOKING = 4;
const LOOKING_WINDY = 10;
const TIDYING = 24;
/** Seconds that one lies far from its tree until it has rotted or somebody has trodden it down, and until a fading one is gone. */
const ROTTEN = 150;
const FADE_SECONDS = 2.5;
/** Falling snow buries what lies there in so many seconds. */
const BURIED = 45;
/** Whirls that are smaller than the field knows: share of the speed of the air, and what there is always. */
const RAGGED = 0.24;
const RESTLESS = 12;
/** Share of the wind along the ground that throws up what it has taken along. */
const LIFT = 0.3;
/** World units above the ground at which the wind takes hold of what lies there. */
const HEIGHT = 10;
/** World units above the ground at which it lies: in a meadow the blades carry it. */
const RESTING = 1.4;
const ON_GRASS = 4;
/** A wall is what is so much higher than the piece. */
const WALL = 14;
/** World units in front of a wall in which a piece is pressed against it. */
const PRESSED = 34;
/** Share of the wind that takes along what floats, and seconds until it is soaked and sinks. */
const SAILING = 0.035;
const SOAKED = 26;
/** Share of the wind that picks it up below which it comes to rest again. */
const ROLLING = 0.8;
/** The wind takes its whirls along, only a little slower than itself. Radians per world unit, and world units after which they repeat. */
const DRIFT = 0.85;
const REPEAT = 4096;
const WHIRL = (Math.PI * 2 * 6) / REPEAT;
/**
 * The air of machines and explosions is torn into whirls of the size of a man, and they get below a leaf: speed of these whirls as a share
 * of its speed, at most this much and a smaller share, how much of its speed they count for what lies there, and radians per second.
 */
const CHURNED = [0.8, 130, 0.25] as const;
const GRIP = 0.8;
const OWN_WHIRL = 2.6;
/** World units above the ground in which the wind turns along it, and share of the whirls that go up and down above that. */
const LOW = 60;
const RISING = 0.85;
/** Seconds of its way within which a wall counts. */
const AHEAD = 0.05;
/** Eight directions on the ground in which pieces slip while they fall. */
const SIDES = Float32Array.from({ length: 16 }, (_, i) => (i & 1 ? Math.sin : Math.cos)(((i >> 1) / 8) * Math.PI * 2 + 0.3));
/** Pixels around the picture in which pieces go on. */
const MARGIN = 170;
/** What the swarm has to know of the weather. */
export interface SwarmSky {
    /** Steady wind, world units per second. */
    windX: number;
    windZ: number;
    /** Can the weather alone pick something up? */
    isWindy: boolean;
    /** Does anything else blow on the map? */
    isStirred: boolean;
    /** 0..1 */
    snowfall: number;
    /** So many may fly at once. */
    most: number;
}
const flow: Flow = { x: 0, y: 0, z: 0 };
/**
 * Leaves, petals, needles, blades of grass and twigs in the air and on the ground: thousands of light pieces that go where the air goes.
 * Those that lie cost nothing until something blows. All of them are drawn at once, see `LeafPicture` of the 3D view.
 */
export class LeafSwarm {
    /** See LEAF_FLOATS. */
    readonly shown = new Float32Array(MOST_LEAVES * LEAF_FLOATS);
    count = 0;
    flying = 0;
    /** Whether the graphics card has to get them again. */
    hasChanged = false;
    /** Called when the wind has taken a piece that lay below its tree. */
    onBlown?: (home: number) => void;
    private readonly speed = new Float32Array(MOST_LEAVES * 3);
    private readonly air = new Float32Array(MOST_LEAVES * 3);
    private readonly state = new Uint8Array(MOST_LEAVES);
    private readonly shape = new Uint8Array(MOST_LEAVES);
    /** A number of its own, 0..1. */
    private readonly seed = new Float32Array(MOST_LEAVES);
    private readonly floor = new Float32Array(MOST_LEAVES);
    /** Speed of the air along the ground at each of them, and whether a wall is right in front of it. */
    private readonly blows = new Float32Array(MOST_LEAVES);
    private readonly isPressed = new Uint8Array(MOST_LEAVES);
    /** By shape: share of the speed of the air that a piece takes on in this frame. */
    private readonly shares = new Float32Array(5);
    /** Seconds since it lies there or floats. */
    private readonly age = new Float32Array(MOST_LEAVES);
    /** Number of the tree below which it lies since the beginning, or -1. */
    private readonly home = new Int16Array(MOST_LEAVES);
    /** One number per piece in each of them. */
    private readonly lists = [this.state, this.shape, this.seed, this.floor, this.blows, this.isPressed, this.age, this.home];
    /** Trees that are out of the picture. */
    private readonly gone = new Set<number>();
    private frame = 0;
    private time = 0;
    /** How far the wind has carried its whirls along. */
    private driftX = 0;
    private driftZ = 0;
    /**
     * Puts a piece into the air.
     * @param size As a share of the usual one
     */
    launch(shape: LeafShape, color: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, random: VfxRandom, size = 1): void {
        const i = this.add(shape, color, x, y, z, random, size);
        if (i < 0) {
            return;
        }
        const { speed, shown } = this, at = i * LEAF_FLOATS;
        speed[i * 3] = vx;
        speed[i * 3 + 1] = vy;
        speed[i * 3 + 2] = vz;
        shown[at + 5] = random.spread(1.2);
        shown[at + 6] = random.next() * Math.PI * 2;
        this.state[i] = State.Flying;
        this.floor[i] = -Infinity;
        this.flying++;
    }
    /** Puts a piece on the ground. @param home Number of its tree */
    lay(shape: LeafShape, color: number, x: number, y: number, z: number, random: VfxRandom, home: number): void {
        const i = this.add(shape, color, x, y, z, random, 1);
        if (i >= 0) {
            this.home[i] = home;
            this.rest(i);
        }
    }
    /** @param dt Seconds since the last frame */
    update(dt: number, ground: GroundModel, view: ViewWindow, { windX, windZ, isWindy, isStirred, snowfall, most }: Readonly<SwarmSky>): void {
        this.frame++;
        this.time += dt;
        this.driftX = (this.driftX + windX * DRIFT * dt) % REPEAT;
        this.driftZ = (this.driftZ + windZ * DRIFT * dt) % REPEAT;
        const { frame, state, gone, shares } = this, looking = isWindy ? LOOKING_WINDY : LOOKING, looks = isWindy || isStirred;
        shares.forEach((_, shape) => (shares[shape] = 1 - Math.exp(-dt / LEAF_MAKES[shape as LeafShape].ease)));
        for (let i = this.count - 1; i >= 0; i--) {
            if (gone.size && gone.has(this.home[i])) {
                this.remove(i);
                continue;
            }
            switch (state[i]) {
                case State.Flying:
                    this.fly(i, dt, ground);
                    break;
                case State.Afloat:
                    this.float(i, dt, ground);
                    break;
                case State.Fading:
                    this.fade(i, dt);
                    continue;
                default:
                    if (looks && (i + frame) % looking === 0 && this.flying < most) {
                        this.look(i, ground, isWindy);
                    }
            }
            if ((i + frame) % TIDYING === 0) {
                this.tidy(i, dt * TIDYING, view, snowfall);
            }
        }
        gone.clear();
    }
    clear(): void {
        this.count = this.flying = 0;
        this.gone.clear();
        this.hasChanged = true;
    }
    /** What lies below this tree is out of the picture. */
    release(home: number): void {
        this.gone.add(home);
    }
    /** Makes room for new ones: a few that lie far from their trees fade away. @param count So many may stay */
    trim(count: number): void {
        let left = this.count - count;
        for (let i = 0; i < this.count && left > 0; i++) {
            if (this.state[i] === State.Lying && this.home[i] < 0) {
                this.state[i] = State.Fading;
                left--;
            }
            else if (this.state[i] === State.Fading) {
                left--;
            }
        }
    }
    /** Looks after one piece now and then. @param seconds Since the last time */
    private tidy(i: number, seconds: number, view: ViewWindow, snowfall: number): void {
        const { shown, state, home, seed } = this, at = i * LEAF_FLOATS;
        if (state[i] === State.Lying) {
            this.age[i] += seconds * (1 + snowfall * ROTTEN / BURIED);
            if (this.age[i] > ROTTEN * (0.6 + 0.8 * seed[i]) && (home[i] < 0 || snowfall > 0.05)) {
                state[i] = State.Fading;
            }
        }
        if (home[i] < 0 && !view.contains(shown[at], shown[at + 1], shown[at + 2], MARGIN)) {
            this.remove(i);
        }
    }
    private fade(i: number, dt: number): void {
        const { shown } = this, at = i * LEAF_FLOATS;
        shown[at + 3] -= shown[at + 3] * Math.min(1, dt * 2) + dt / FADE_SECONDS;
        // It also sinks, because the picture never shows less than a pixel of it.
        shown[at + 1] -= 3 * dt;
        this.hasChanged = true;
        if (shown[at + 3] < 0.4) {
            this.remove(i);
        }
    }
    private add(shape: LeafShape, color: number, x: number, y: number, z: number, random: VfxRandom, size: number): number {
        if (this.count >= MOST_LEAVES) {
            return -1;
        }
        const i = this.count++, at = i * LEAF_FLOATS, { shown } = this, { size: [from, to] } = LEAF_MAKES[shape];
        shown[at] = x;
        shown[at + 1] = y;
        shown[at + 2] = z;
        shown[at + 3] = random.range(from, to) * size;
        shown[at + 4] = random.next() * Math.PI * 2;
        shown[at + 7] = packLook(shape, color);
        this.shape[i] = shape;
        this.seed[i] = random.next();
        this.age[i] = 0;
        this.home[i] = -1;
        this.hasChanged = true;
        return i;
    }
    private rest(i: number): void {
        const { shown, seed } = this, at = i * LEAF_FLOATS;
        this.state[i] = State.Lying;
        shown[at + 5] = (seed[i] - 0.5) * 0.7;
        shown[at + 6] = seed[i] > 0.5 ? 0.15 : Math.PI - 0.15;
        shown[at + 7] = layDown(shown[at + 7]);
        this.speed.fill(0, i * 3, i * 3 + 3);
        this.age[i] = 0;
        this.hasChanged = true;
    }
    /** How high above the ground it comes to rest. */
    private carry(i: number, x: number, z: number, y: number, ground: GroundModel): number {
        return ground.surfaceAt(x, z, y) === Surface.Grass ? ON_GRASS * (1 + this.seed[i]) : RESTING;
    }
    /** Asks for the wind at a piece that lies there, and picks it up if that is strong enough. */
    private look(i: number, ground: GroundModel, isWindy: boolean): void {
        const { shown, speed, home, seed } = this, at = i * LEAF_FLOATS, x = shown[at], y = shown[at + 1], z = shown[at + 2];
        if (!isWindy && airField.isCalm(x, z)) {
            return;
        }
        const alien = this.churnAt(x, y + HEIGHT, z);
        airField.at(x, y + HEIGHT, z, flow);
        const needed = LEAF_MAKES[this.shape[i] as LeafShape].hold * (0.75 + 0.7 * seed[i]);
        const blows = Math.sqrt(flow.x * flow.x + flow.z * flow.z);
        if (blows + GRIP * alien < needed && flow.y < needed) {
            return;
        }
        // In front of the wall of a house it cannot go any further.
        if (this.isWall(x + flow.x / Math.max(1, blows) * PRESSED, z + flow.z / Math.max(1, blows) * PRESSED, y, ground)) {
            return;
        }
        this.state[i] = State.Flying;
        this.flying++;
        if (home[i] >= 0) {
            this.onBlown?.(home[i]);
            home[i] = -1;
        }
        speed[i * 3] = flow.x * 0.25;
        speed[i * 3 + 1] = 30 + blows * (0.1 + 0.2 * seed[i]);
        speed[i * 3 + 2] = flow.z * 0.25;
        shown[at + 7] = pickUp(shown[at + 7]);
        this.feel(i, ground);
        this.hasChanged = true;
    }
    /** Speed along the ground of what rotors, explosions and passing machines do there. `flow` is that alone. */
    private churnAt(x: number, y: number, z: number): number {
        flow.x = flow.y = flow.z = 0;
        return airField.sourcesAt(x, y, z, flow) ? Math.sqrt(flow.x * flow.x + flow.z * flow.z) : 0;
    }
    /** What the air does around a piece that flies, and what is below it and in its way. */
    private feel(i: number, ground: GroundModel): void {
        const { shown, speed, air, floor, seed, time } = this, at = i * LEAF_FLOATS, s = i * 3, x = shown[at], y = shown[at + 1], z = shown[at + 2], own = seed[i] * 6.2832;
        const alien = this.churnAt(x, y, z), churn = Math.min(CHURNED[0] * alien, CHURNED[1] + CHURNED[2] * alien);
        airField.at(x, y, z, flow);
        floor[i] = this.floorAt(x, y, z, ground) + this.carry(i, x, z, y, ground);
        const high = y - floor[i], isLow = high < LOW;
        const blows = Math.sqrt(flow.x * flow.x + flow.z * flow.z);
        // Whirls that pieces close to each other feel together: a cloud of leaves folds and tears instead of moving as one.
        const rough = RAGGED * (blows + Math.abs(flow.y)) + RESTLESS;
        const inX = (x - this.driftX) * WHIRL, inZ = (z - this.driftZ) * WHIRL;
        const whirlX = Math.sin(inZ + time * 1.7 + own * 0.35) + 0.5 * Math.sin(y * 0.021 - time * 4.1 + own);
        const whirlZ = Math.sin(inX - time * 2.1 + own * 0.35) + 0.5 * Math.sin(y * 0.019 + time * 3.7 - own);
        // Behind a machine and in an explosion each of them has a whirl of its own that takes it up for a while, or it would only run along the ground.
        const strange = Math.min(1, churn / (rough + 1)), rises = rough + churn;
        const whirlY = (1 - strange) * Math.sin(inX + inZ + time * 1.3 + own * 0.5) + strange * Math.sin(time * OWN_WHIRL * (0.7 + 0.6 * seed[i]) + own * 7);
        // Close to the ground the wind has no way down.
        const near = isLow ? Math.max(0, 1 - Math.max(0, high) / LOW) : 0;
        air[s] = flow.x + rough * whirlX;
        air[s + 1] = (flow.y < 0 ? flow.y * (1 - near) : flow.y) + rises * (near ? Math.max(0, whirlY) * (1 + near) : RISING * whirlY);
        air[s + 2] = flow.z + rough * whirlZ;
        this.blows[i] = blows;
        // Something that stands still in front of a wall is still pressed against it.
        const wayX = speed[s] + flow.x, wayZ = speed[s + 2] + flow.z, way = Math.sqrt(wayX * wayX + wayZ * wayZ), ahead = Math.max(PRESSED, way * AHEAD) / Math.max(1, way);
        this.isPressed[i] = way > RESTLESS && this.isWall(x + wayX * ahead, z + wayZ * ahead, y, ground) && !this.isWall(x, z, y, ground) ? 1 : 0;
    }
    private fly(i: number, dt: number, ground: GroundModel): void {
        const { shown, speed, air, floor, seed: seeds, isPressed } = this, at = i * LEAF_FLOATS, s = i * 3, shape = this.shape[i] as LeafShape;
        if ((i + this.frame) % ASKING === 0 || floor[i] === -Infinity) {
            this.feel(i, ground);
        }
        const { fall, swing, rate, hold, tumble } = LEAF_MAKES[shape], seed = seeds[i], share = this.shares[shape], side = (i & 7) * 2;
        const beat = Math.sin(this.time * rate * 6.2832 * (0.8 + 0.4 * seed) + seed * 31), aside = swing * beat;
        // It slips to one side and to the other, and falls fastest in between.
        const goalX = air[s] + SIDES[side] * aside, goalY = air[s + 1] - fall * (0.66 + 0.55 * Math.sqrt(1 - beat * beat)), goalZ = air[s + 2] + SIDES[side + 1] * aside;
        let vx = speed[s] + (goalX - speed[s]) * share, vy = speed[s + 1] + (goalY - speed[s + 1]) * share, vz = speed[s + 2] + (goalZ - speed[s + 2]) * share;
        if (isPressed[i]) {
            // It is pressed against the wall and slides down there.
            vx = vz = 0;
            vy = Math.min(vy, -0.5 * fall);
        }
        const blows = this.blows[i], spin = Math.min(1, (blows + Math.abs(air[s + 1])) / 700);
        let y = shown[at + 1] + vy * dt;
        shown[at] += vx * dt;
        shown[at + 2] += vz * dt;
        shown[at + 4] += (1.1 + 2.4 * spin) * (seed > 0.5 ? dt : -dt);
        shown[at + 5] += (0.75 * beat - shown[at + 5]) * Math.min(1, dt * 7);
        shown[at + 6] += tumble * (0.1 + spin) * (0.6 + 0.8 * seed) * dt;
        this.hasChanged = true;
        if (y <= floor[i]) {
            y = floor[i];
            if (ground.isAwash(shown[at], shown[at + 2], y)) {
                this.state[i] = State.Afloat;
                this.age[i] = 0;
                this.flying--;
                shown[at + 5] = (seed - 0.5) * 0.3;
                shown[at + 6] = seed > 0.5 ? 0 : Math.PI;
                shown[at + 7] = layDown(shown[at + 7]);
                vx = vy = vz = 0;
            }
            else if (isPressed[i] || (blows < hold * ROLLING * (0.75 + 0.7 * seed) && air[s + 1] < fall)) {
                this.flying--;
                shown[at + 1] = y;
                this.rest(i);
                return;
            }
            else {
                // On it goes, in hops.
                vy = Math.min(420, blows * LIFT * (0.2 + 0.9 * Math.abs(beat)));
            }
        }
        shown[at + 1] = y;
        speed[s] = vx;
        speed[s + 1] = vy;
        speed[s + 2] = vz;
    }
    private float(i: number, dt: number, ground: GroundModel): void {
        const { shown } = this, at = i * LEAF_FLOATS, x = shown[at], z = shown[at + 2];
        if ((this.age[i] += dt) > SOAKED * (0.6 + 0.8 * this.seed[i])) {
            // It has soaked itself full and goes down.
            shown[at + 1] -= 5 * dt;
            if (this.age[i] > SOAKED * 2) {
                this.remove(i);
                return;
            }
        }
        if ((i + this.frame) % ASKING === 0) {
            airField.at(x, shown[at + 1] + HEIGHT, z, flow);
            this.air[i * 3] = flow.x;
            this.air[i * 3 + 2] = flow.z;
        }
        const nextX = x + this.air[i * 3] * SAILING * dt, nextZ = z + this.air[i * 3 + 2] * SAILING * dt;
        if (ground.isAwash(nextX, nextZ, shown[at + 1])) {
            shown[at] = nextX;
            shown[at + 2] = nextZ;
        }
        shown[at + 4] += (this.seed[i] - 0.5) * 0.4 * dt;
        this.hasChanged = true;
    }
    private isWall(x: number, z: number, y: number, ground: GroundModel): boolean {
        return ground.roofY(x, z) > y + WALL;
    }
    /** The ground, or the roof of whatever it is above. */
    private floorAt(x: number, y: number, z: number, ground: GroundModel): number {
        const roof = ground.roofY(x, z);
        return roof > -1e5 && y > roof - WALL ? roof : ground.floorY(x, z, y);
    }
    /** The last one takes its place. */
    private remove(i: number): void {
        if (this.state[i] === State.Flying) {
            this.flying--;
        }
        const last = --this.count;
        this.hasChanged = true;
        if (i === last) {
            return;
        }
        this.shown.copyWithin(i * LEAF_FLOATS, last * LEAF_FLOATS, (last + 1) * LEAF_FLOATS);
        this.speed.copyWithin(i * 3, last * 3, last * 3 + 3);
        this.air.copyWithin(i * 3, last * 3, last * 3 + 3);
        for (const list of this.lists) {
            list[i] = list[last];
        }
    }
}
/** One battlefield at a time, so one swarm: the effects move it and the 3D view draws it. */
export const leafSwarm = new LeafSwarm();
