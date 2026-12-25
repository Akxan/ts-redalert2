import type { GroundModel } from "../../core/GroundModel";
import { NEUTRAL_TINT } from "../../core/LightGrid";
import { SpriteFlag } from "../../core/SpriteBatch";
import type { VfxContext } from "../../core/VfxContext";
import { viewFrame } from "../../core/ViewFrame";
import { landPoison } from "../../terrain/paint/LandPoison";
import { PIXEL_STEP, type Point } from "../Facade";
import { BirdKind, type LifeSprites } from "../lifeSprites";
import type { LifeStage } from "../LifeStage";
import { BirdAir } from "./BirdAir";
import { BirdModel } from "./BirdModel";
enum BirdState {
    Flying = 0,
    /** On its way down to its own spot. */
    Landing = 1,
    Feeding = 2,
    /** Every bird for itself. */
    Fleeing = 3,
    /** Radiation has got it. It drops out of the air, and lies there. */
    Falling = 4,
    Dead = 5
}
interface Bird extends Point {
    vx: number;
    vy: number;
    vz: number;
    /** Place in the formation, and later the spot on the ground. */
    slotX: number;
    slotY: number;
    slotZ: number;
    state: BirdState;
    /** Position of the wings. */
    beat: number;
    /** Seconds until it changes its pose or stops gliding. */
    clock: number;
    pose: number;
    isGliding: boolean;
    looksLeft: boolean;
    /** Direction it looks in, see `Figure.face`, and how much it leans into a turn. */
    heading: number;
    lean: number;
    model?: BirdModel;
    readonly air: BirdAir;
}
/** World units per second. */
const SPEED = 520;
const ALTITUDE = 720;
const FLEE_SPEED = 640;
/** Share of the wind that pushes birds aside in the air, as the classic view shows it. */
const WIND_SHARE = 0.3;
/** World units per second they can fly at most, and in fear. */
const STRENGTH = 800;
const FEAR_STRENGTH = 980;
/** Seconds they fight against a wind that is stronger than they are, before they turn and leave with it. */
const PATIENCE = 9;
/** Speeds of the air at which birds on the ground turn their beaks into it, and at which it lifts them off. */
const RUFFLING = 330;
const LIFTING = 760;
/** World units above the ground that a bird in the air keeps when it is pressed down. */
const CLEARANCE = 24;
const LAND_DISTANCE = 900;
const WING_BEATS = 3.2;
const WINGS = [0, 1, 2, 1];
const MODELS: Record<BirdKind, string> = { [BirdKind.Crow]: "CROW", [BirdKind.Gull]: "GULL" };
/** Movements of the models for the poses of a bird that feeds: looks up, pecks, looks around. */
const POSES = ["Ready", "Idle1", "Idle2"];
/** Depth of a puddle that is no obstacle for a bird. */
const WADING = 4;
/** A lost flock is given up after this time. */
const MAX_SECONDS = 70;
/** Level of radiation that a bird does not survive, how many of them it gets per second, and how high above the ground. */
const DEADLY = 0.3;
const STRICKEN = 2.2;
const REACH = 900;
/** World units per second squared at which one that is dead falls, and the radians per second by which it turns meanwhile. */
const DROPPING = 760;
const TUMBLING = [5, 9] as const;
/** Seconds that it lies there, the last of which it sinks into the ground, and how deep. */
const LYING = [9, 17] as const;
const SINKING = 4;
const GRAVE = 16;
export interface FlockPlan {
    kind: BirdKind;
    size: number;
    start: Point;
    /** Flight direction on the screen. */
    directionX: number;
    directionY: number;
    /** Where it comes down to feed, a flock without it only passes by. */
    landing?: Point;
}
const wish: Point = { x: 0, y: 0, z: 0 };
const flow = { x: 0, y: 0, z: 0 };
/** A few birds that belong together. They pass by or come down for a while, and leave when they are frightened. */
export class Flock {
    private birds: Bird[] = [];
    private center: Point;
    private dirX: number;
    private dirZ: number;
    private age = 0;
    private feedUntil = Infinity;
    /** Of the whole flock, for its way, and seconds that it has fought in vain. */
    private readonly air = new BirdAir();
    private struggle = 0;
    constructor(private ctx: VfxContext, private stage: LifeStage, private sprites: LifeSprites, private plan: FlockPlan) {
        const { random } = ctx;
        const { start, directionX, directionY, size, kind } = plan;
        const x = (directionX / 2 + directionY) * PIXEL_STEP;
        const z = (directionY - directionX / 2) * PIXEL_STEP;
        const length = Math.hypot(x, z);
        this.dirX = x / length;
        this.dirZ = z / length;
        this.center = { ...start };
        for (let i = 0; i < size; i++) {
            // Crows fly in a wedge, gulls as they like.
            const back = kind === BirdKind.Crow ? Math.ceil(i / 2) * 130 + random.spread(25) : random.range(0, 420);
            const side = kind === BirdKind.Crow ? Math.ceil(i / 2) * (i % 2 ? 110 : -110) + random.spread(20) : random.spread(260);
            const slotX = -this.dirX * back - this.dirZ * side;
            const slotZ = -this.dirZ * back + this.dirX * side;
            const slotY = random.spread(50);
            this.birds.push({
                x: start.x + slotX, y: start.y + slotY, z: start.z + slotZ, vx: this.dirX * SPEED, vy: 0, vz: this.dirZ * SPEED,
                slotX, slotY, slotZ, state: BirdState.Flying, beat: random.next(), clock: random.range(0.5, 3), pose: 0,
                isGliding: false, looksLeft: directionX < 0, heading: Math.atan2(-this.dirZ, this.dirX), lean: 0, air: new BirdAir(),
            });
        }
    }
    /** True as long as birds are left to look after. */
    get isAlive(): boolean {
        return this.birds.length > 0 && this.age < MAX_SECONDS;
    }
    get isFeeding(): boolean {
        return this.birds.some(({ state }) => state === BirdState.Feeding);
    }
    /** All birds that are nearer than `radius` fly up, and the others with them. */
    frighten(x: number, z: number, radius: number): void {
        if (this.birds.some((bird) => bird.state < BirdState.Fleeing && Math.hypot(bird.x - x, bird.z - z) < radius)) {
            for (const bird of this.birds) {
                if (bird.state < BirdState.Falling) {
                    this.takeOff(bird, x, z);
                }
            }
        }
    }
    update(dt: number): void {
        const { center, plan, ctx } = this;
        this.age += dt;
        if (this.age > this.feedUntil && this.isFeeding) {
            this.frighten(center.x - this.dirX * 500, center.z - this.dirZ * 500, Infinity);
        }
        this.advance(dt);
        const isLanding = !!plan.landing && this.feedUntil === Infinity &&
            Math.hypot(plan.landing.x - center.x, plan.landing.z - center.z) < LAND_DISTANCE;
        if (isLanding) {
            this.feedUntil = this.age + ctx.random.range(9, 22);
            this.land(plan.landing!);
        }
        for (const bird of this.birds) {
            this.move(bird, dt);
        }
        this.birds = this.birds.filter((bird) => {
            const { x, y, z, state } = bird;
            const stays = state === BirdState.Dead ? bird.clock > 0 : state === BirdState.Feeding || state === BirdState.Landing ||
                ctx.view.contains(x, y, z, 260) || state === BirdState.Flying && this.age < 6;
            if (!stays) {
                bird.model?.dispose();
            }
            return stays;
        });
    }
    /** The flock as a whole goes on, as fast as the wind lets it. */
    private advance(dt: number): void {
        const { center, dirX, dirZ, ctx, air } = this;
        wish.x = dirX * SPEED;
        wish.y = 0;
        wish.z = dirZ * SPEED;
        if (viewFrame.isSolid) {
            air.feel(ctx, center, dt);
            air.fly(wish, STRENGTH, 0);
            this.struggle = air.effort > 0.93 ? this.struggle + dt : Math.max(0, this.struggle - dt);
            if (this.struggle > PATIENCE) {
                this.frighten(center.x - air.x, center.z - air.z, Infinity);
            }
            wish.x += air.x;
            wish.z += air.z;
        }
        center.x += wish.x * dt;
        center.z += wish.z * dt;
    }
    /** Nobody sees it any more. */
    dispose(): void {
        for (const bird of this.birds) {
            bird.model?.dispose();
        }
        this.birds.length = 0;
    }
    /** @param dt Seconds since the last picture */
    draw(dt: number): void {
        const { sprites, stage, ctx } = this;
        const master = ctx.palette.row("master");
        for (const bird of this.birds) {
            const { x, y, z, state, beat, pose, isGliding, looksLeft } = bird;
            if (ctx.models.isShown) {
                const model = bird.model ??= new BirdModel(ctx.models, MODELS[this.plan.kind], ctx.random.next());
                const isFeeding = state === BirdState.Feeding;
                if (state >= BirdState.Falling) {
                    // It comes to rest at once in the last picture of the movement.
                    const isDead = state === BirdState.Dead;
                    model.show(bird, bird.heading, 0, isDead ? 0 : bird.lean, isDead ? LYING[1] : dt, isDead ? "Die1" : "Panic");
                    continue;
                }
                const { effort, tumble, roll } = bird.air, spin = tumble * tumble * Math.PI * 2 * (looksLeft ? -1 : 1);
                model.show(bird, bird.heading, isFeeding ? 0 : Math.atan2(bird.vy, SPEED) * 0.7 + tumble * 0.5, isFeeding ? 0 : bird.lean + roll + spin, dt * (1 + 0.5 * effort),
                    isFeeding ? POSES[pose] : tumble > 0.3 ? "Panic" : isGliding ? "Hover" : state === BirdState.Fleeing || effort > 0.8 ? "Panic" : "Fly");
                continue;
            }
            const tint = ctx.light.tintAt(x, z);
            const flags = looksLeft ? SpriteFlag.FlipX : SpriteFlag.None;
            if (state === BirdState.Feeding) {
                stage.put(sprites.perch, this.plan.kind * 3 + pose, master, x, y, z, 1, tint, 4, flags);
                continue;
            }
            const wings = isGliding || state >= BirdState.Falling ? 1 : WINGS[Math.floor(beat * WINGS.length) % WINGS.length];
            stage.put(sprites.bird, this.plan.kind * 3 + wings, master, x, y, z, 1, tint, 6, flags);
            stage.put(ctx.kit.shadow, 1, master, x, ctx.ground.groundY(x, z), z, 0.4, NEUTRAL_TINT, 3);
        }
    }
    private land(landing: Point): void {
        const { random, ground } = this.ctx;
        for (const bird of this.birds) {
            if (bird.state === BirdState.Flying) {
                const x = landing.x + random.spread(260);
                const z = landing.z + random.spread(260);
                const canStand = isDry(ground, x, z);
                bird.state = BirdState.Landing;
                bird.slotX = canStand ? x : landing.x + random.spread(30);
                bird.slotZ = canStand ? z : landing.z + random.spread(30);
                bird.slotY = ground.groundY(bird.slotX, bird.slotZ);
            }
        }
    }
    private takeOff(bird: Bird, x: number, z: number): void {
        const { random } = this.ctx;
        const away = Math.atan2(bird.z - z, bird.x - x) + random.spread(0.7);
        const speed = FLEE_SPEED * random.range(0.8, 1.15);
        bird.state = BirdState.Fleeing;
        bird.isGliding = false;
        bird.slotX = Math.cos(away) * speed;
        bird.slotZ = Math.sin(away) * speed;
        bird.slotY = random.range(260, 420);
        bird.vy = Math.max(bird.vy, 160);
    }
    private move(bird: Bird, dt: number): void {
        const { center, dirX, dirZ } = this;
        if (bird.state >= BirdState.Falling || this.isStricken(bird, dt)) {
            this.drop(bird, dt);
            return;
        }
        if (bird.state === BirdState.Feeding) {
            this.feed(bird, dt);
            return;
        }
        const floor = this.ctx.ground.groundY(bird.x, bird.z);
        let vx: number;
        let vy: number;
        let vz: number;
        if (bird.state === BirdState.Flying) {
            vx = dirX * SPEED + (center.x + bird.slotX - bird.x) * 0.9;
            vy = (floor + ALTITUDE + bird.slotY - bird.y) * 0.8;
            vz = dirZ * SPEED + (center.z + bird.slotZ - bird.z) * 0.9;
        }
        else if (bird.state === BirdState.Landing) {
            const dx = bird.slotX - bird.x;
            const dz = bird.slotZ - bird.z;
            const distance = Math.hypot(dx, dz);
            const speed = Math.min(SPEED, 70 + distance * 0.9);
            vx = (dx / (distance || 1)) * speed;
            vz = (dz / (distance || 1)) * speed;
            vy = (bird.slotY + distance * 0.55 - bird.y) * 2.4;
            if (distance < 14 && bird.y - bird.slotY < 16) {
                bird.state = BirdState.Feeding;
                bird.y = bird.slotY;
                return;
            }
        }
        else {
            // It levels off again, otherwise one that comes towards the viewer would stand still on the screen.
            vx = bird.slotX;
            vy = Math.min(bird.slotY, (floor + ALTITUDE - bird.y) * 1.2);
            vz = bird.slotZ;
        }
        const turn = Math.min(1, dt * 2.6), before = bird.heading, { air } = bird, { isSolid } = viewFrame;
        if (isSolid) {
            // It is carried by the air and flies against it, with its beak to where it flies and not to where it gets.
            air.feel(this.ctx, bird, dt);
            wish.x = vx;
            wish.y = vy;
            wish.z = vz;
            air.fly(wish, bird.state === BirdState.Fleeing ? FEAR_STRENGTH : STRENGTH, bird.heading);
            ({ x: vx, y: vy, z: vz } = wish);
        }
        bird.vx += (vx - bird.vx) * turn;
        bird.vy += (vy - bird.vy) * turn;
        bird.vz += (vz - bird.vz) * turn;
        const { wind } = this.ctx;
        const drift = isSolid || bird.state === BirdState.Landing ? 0 : WIND_SHARE;
        bird.x += (bird.vx + (isSolid ? air.x : wind.x * drift)) * dt;
        bird.y = Math.max(isSolid ? floor + CLEARANCE : -Infinity, bird.y + (bird.vy + (isSolid ? air.y : 0)) * dt);
        bird.z += (bird.vz + (isSolid ? air.z : wind.z * drift)) * dt;
        if (Math.hypot(bird.vx, bird.vz) > 30) {
            bird.heading = Math.atan2(-bird.vz, bird.vx);
        }
        const bend = Math.atan2(Math.sin(bird.heading - before), Math.cos(bird.heading - before)) / Math.max(dt, 0.001);
        bird.lean += (Math.max(-0.8, Math.min(0.8, bend * 0.5)) - bird.lean) * turn;
        this.flap(bird, dt);
    }
    private isStricken({ x, y, z }: Bird, dt: number): boolean {
        const { random, ground } = this.ctx, level = landPoison.glowAt(x, z);
        return level > DEADLY && y - ground.groundY(x, z) < REACH && random.chance(STRICKEN * level * dt);
    }
    /** Turns over and over until it hits the ground. */
    private drop(bird: Bird, dt: number): void {
        const { random, ground, kit } = this.ctx, floor = ground.groundY(bird.x, bird.z);
        if (bird.state < BirdState.Falling) {
            bird.state = BirdState.Falling;
            bird.isGliding = false;
            bird.beat = random.sign() * random.range(...TUMBLING);
        }
        if (bird.state === BirdState.Dead) {
            bird.clock -= dt;
            bird.y = floor - Math.max(0, 1 - bird.clock / SINKING) * GRAVE;
            return;
        }
        bird.vy -= DROPPING * dt;
        bird.vx *= Math.exp(-dt * 0.9);
        bird.vz *= Math.exp(-dt * 0.9);
        bird.x += bird.vx * dt;
        bird.y += bird.vy * dt;
        bird.z += bird.vz * dt;
        bird.lean += bird.beat * dt;
        bird.heading += bird.beat * 0.6 * dt;
        if (bird.y <= floor + 5) {
            bird.state = BirdState.Dead;
            bird.clock = random.range(...LYING);
            kit.burst(kit.droplet, 2, bird.x, floor + 6, bird.z, 60, 70, 1, this.ctx.palette.row("dust"));
        }
    }
    private flap(bird: Bird, dt: number): void {
        const { random } = this.ctx;
        const isFlying = bird.state === BirdState.Flying;
        bird.clock -= dt;
        if (bird.clock <= 0) {
            bird.isGliding = isFlying && !bird.isGliding;
            const isGull = this.plan.kind === BirdKind.Gull;
            bird.clock = bird.isGliding === isGull ? random.range(1.2, 2.8) : random.range(0.4, 1.1);
        }
        const right = bird.vx - bird.vz;
        if (Math.abs(right) > 40) {
            bird.looksLeft = right < 0;
        }
        bird.beat = (bird.beat + dt * (isFlying ? WING_BEATS : WING_BEATS * 1.7)) % 1;
    }
    /** Pecks, looks around, and hops a bit further. */
    private feed(bird: Bird, dt: number): void {
        const { random, ground, air } = this.ctx;
        if (viewFrame.isSolid) {
            air.at(bird.x, bird.y + CLEARANCE, bird.z, flow);
            const speed = Math.hypot(flow.x, flow.z);
            if (speed > LIFTING) {
                this.frighten(bird.x - flow.x, bird.z - flow.z, Infinity);
                return;
            }
            if (speed > RUFFLING) {
                const goal = Math.atan2(flow.z, -flow.x), way = Math.atan2(Math.sin(goal - bird.heading), Math.cos(goal - bird.heading));
                bird.heading += way * (1 - Math.exp(-dt * 5));
            }
        }
        bird.clock -= dt;
        if (bird.clock > 0) {
            return;
        }
        bird.pose = bird.pose === 0 ? random.int(1, 2) : 0;
        bird.clock = bird.pose === 1 ? random.range(0.12, 0.3) : random.range(0.3, 1.4);
        if (random.chance(0.22)) {
            bird.looksLeft = random.chance(0.5);
            const step = (bird.looksLeft ? -1 : 1) * random.range(8, 26);
            if (isDry(ground, bird.x + step, bird.z - step)) {
                bird.x += step;
                bird.z -= step;
                bird.y = ground.groundY(bird.x, bird.z);
                bird.heading = Math.atan2(step, step);
            }
        }
    }
}
/** Whether a bird can stand there, in a puddle at most. */
export function isDry(ground: GroundModel, x: number, z: number): boolean {
    return !ground.isWater(x, z) && ground.poolDepth(x, z, ground.groundY(x, z)) < WADING;
}
