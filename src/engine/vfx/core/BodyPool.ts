import * as THREE from "three";
import { GRAVITY as PULL, PACE } from "@/engine/view3d/things/proportions";
import { airField, type Flow } from "../air/AirField";
import type { DecalPool } from "./DecalPool";
import { Surface, type GroundModel } from "./GroundModel";
import { NEUTRAL_TINT, type LightGrid } from "./LightGrid";
import type { ParticlePool, ParticleType } from "./ParticlePool";
import { getFallSpeed } from "./pieces/fallSpeed";
import { Footing } from "./pieces/Footing";
import { UP, type LoosePiece, type PieceLook, type PieceModel } from "./pieces/LoosePiece";
import type { PieceMaker } from "./pieces/PieceMaker";
import { NEARER_PER_DEPTH, PIXEL_RISE, type SpriteBatch } from "./SpriteBatch";
import type { SpriteRef } from "./SpriteBank";
import type { VfxRandom } from "./VfxRandom";
import type { ViewWindow } from "./ViewWindow";
export const GRAVITY = 1500;
export interface BodyImpact {
    x: number;
    y: number;
    z: number;
    /**
     * How hard it hits: the speed towards the surface that it would have under the stronger pull for which
     * sounds, dust and sparks were found. See `PACE`.
     */
    speed: number;
    surface: Surface;
    /** Which contact this is, 1 = first. */
    contact: number;
}
/** The body that hits something. */
export interface Hitter {
    readonly type: BodyType;
    readonly variant: number;
    readonly piece?: LoosePiece;
}
/** Speed of the air in world units per second. */
export interface Air {
    x: number;
    /** Upwards. */
    y: number;
    z: number;
}
/** A piece as the wind meets it. */
export interface Blown {
    x: number;
    y: number;
    z: number;
    /** World units per second. */
    speed: number;
    /** Share of its own speed that the air passes on per second, little for something heavy. */
    hold: number;
}
export interface BodyOptions {
    /** Frames are the views while it tumbles: first = broad side, last = edge. */
    sprite: SpriteRef;
    palette: number;
    /** Screen pixels per sprite pixel. */
    size?: number;
    /** World units, for contacts. One screen pixel is about 8.5. */
    radius: number;
    /** 1 = a lump of metal. Light things are thrown further. */
    weight?: number;
    bounce?: number;
    friction?: number;
    /** Slows it down in the air, for paper-like things. */
    drag?: number;
    /** Swims for a while before it goes down. */
    floats?: boolean;
    /** Part of a creature, it bleeds in water. */
    isFlesh?: boolean;
    /** The same images half under water. */
    afloat?: SpriteRef;
    lit?: boolean;
    shadow?: boolean;
    trail?: { type: ParticleType; perSecond: number; seconds: number };
    onImpact?: (impact: BodyImpact) => void;
    /** What happens after it came to rest. A decal stays and can be thrown up again. */
    after?: "decal" | "vanish";
    /** Seconds at rest before that. */
    rest?: number;
    /** A heavy vehicle rolled over it. Without this it does not break. */
    onBreak?: (x: number, y: number, z: number) => void;
    /**
     * What it is in the 3D view: one model for each variant of the sprite, then a second one for each, and so on.
     * Fewer than there are variants are used one after the other.
     */
    models?: readonly PieceModel[];
}
/** Where something solid stands that moves among the pieces: a soldier, a dog, a tank. */
export interface SolidPlace {
    x: number;
    /** Ground below it. */
    y: number;
    z: number;
    /** Direction of the hull as a unit vector. */
    dirX: number;
    dirZ: number;
    /** World units per second. */
    vx: number;
    vz: number;
}
/** Distances from the centre to the sides and the top. */
export interface SolidSize {
    front: number;
    rear: number;
    side: number;
    top: number;
}
/** Something heavy that lies there, turned as it likes. */
export interface HeavyBlock {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly radius: number;
    /** Rows of a matrix that turns its own space into the world. */
    readonly rotation: ArrayLike<number>;
    /** x, y, z of its corners in its own space. */
    readonly support: Float32Array;
}
/** Things too heavy for this pool that units push out of their way as well. */
export interface Heavy {
    /** @param mass Of the unit, 1 = a soldier */
    meet(place: SolidPlace, size: SolidSize, mass: number): void;
    /** All that lies around, for whatever the wind blows against it. */
    each?(visit: (block: HeavyBlock) => void): void;
}
/** Body description with all defaults filled in. */
export class BodyType {
    readonly sprite: SpriteRef;
    readonly palette: number;
    readonly size: number;
    readonly radius: number;
    readonly weight: number;
    readonly bounce: number;
    readonly friction: number;
    readonly drag: number;
    readonly floats: boolean;
    readonly isFlesh: boolean;
    readonly afloat?: SpriteRef;
    readonly lit: boolean;
    readonly shadow: boolean;
    readonly trail?: { type: ParticleType; perSecond: number; seconds: number };
    readonly onImpact?: (impact: BodyImpact) => void;
    readonly staysAsDecal: boolean;
    readonly rest: number;
    readonly onBreak?: (x: number, y: number, z: number) => void;
    readonly looks?: readonly PieceLook[];
    /** What it takes to move it, 1 = a plank. A soldier has 1 too. */
    readonly mass: number;
    constructor(options: BodyOptions) {
        this.sprite = options.sprite;
        this.palette = options.palette;
        this.size = options.size ?? 1;
        this.radius = options.radius;
        this.weight = options.weight ?? 1;
        this.bounce = options.bounce ?? 0.35;
        this.friction = options.friction ?? 0.45;
        this.drag = options.drag ?? 0;
        this.floats = options.floats ?? false;
        this.isFlesh = options.isFlesh ?? false;
        this.afloat = options.afloat;
        this.lit = options.lit ?? true;
        this.shadow = options.shadow ?? true;
        this.trail = options.trail;
        this.onImpact = options.onImpact;
        this.staysAsDecal = options.after !== "vanish";
        this.rest = options.rest ?? (this.staysAsDecal ? 1.5 : 4);
        this.onBreak = options.onBreak;
        this.looks = options.models?.map((look) => (typeof look === "string" ? { model: look } : look));
        this.mass = this.weight * (this.radius / 30) ** 2;
    }
}
enum State {
    Flying = 0,
    Sliding = 1,
    Resting = 2,
    Swimming = 3,
    Sinking = 4
}
const TAU = Math.PI * 2;
/** Numbers for a place and a turn. */
const WAS = 7;
const turned = new THREE.Quaternion();
const TURN_STEPS = 16 / TAU;
const FADE_SECONDS = 0.8;
const MAX_AGE = 25;
const CELL = 64;
const BUCKETS = 512;
/** Slower than this along the ground and it stays where it is. */
const REST_SPEED = 9;
/** Slower than this after a bounce and it only slides on. */
const SLIDE_SPEED = 40;
/** After so many of them nothing hops on. */
const MAX_CONTACTS = 14;
/** How fast the flat side of what swims goes down. */
const FLOAT_RATE = 2.2;
/** A model still hops on while its ends move faster than this. */
const HOP_SPEED = 95;
/** Seconds after which something that slides is held to lie, and those in which a model goes under in open water or in the ground. */
const SLIDE_SECONDS = 6;
const DROWN_SECONDS = 2.6;
const VANISH_SECONDS = 1.6;
/** Water in craters: things only notice it when it is deeper than this, and it is never deeper than that. */
const SHALLOW = 4;
const DEEPEST_POOL = 190;
const SINK_SPEED = 70;
/** Slower units go around the pieces. */
const CREEP = 40;
/** Whoever gets less than this share of his own speed into a piece steps over it. */
const MIN_SHARE = 0.4;
/** Units of this weight press what gets under them flat. */
const CRUSHING = 8;
/** Share of the pieces in front of a vehicle that get under it instead of flying aside. */
const UNDER = 0.4;
/** Half a vehicle at least. Smaller units have no deck on which something could land. */
const DECK = 30;
/** What is higher above the ground than this lies on a bridge or on a roof. */
const ON_GROUND = 24;
/** Seconds in which a piece is left alone after it was kicked, and after somebody went over it. */
const KICKED = 0.25;
const PASSED = 1.2;
/** World units of water above a thing that hide it as far as they can. */
export const MURKY_DEPTH = 14;
/** Share of the pixels that water in a crater hides. */
export const MURK = 0.5;
/** Share of its speed that the air passes on per second, for a thing of weight 1, and the push that gets a resting one going. */
const AIR_HOLD = 1.1;
const AIR_PUSH = 780;
/** World units per second it hops up. */
const HOP = [15, 90] as const;
/** How often per second a gust gets hold of a thing that lies or slides. */
const GRASPS = 5;
/** Air slower than this moves nothing, in world units per second. */
const FAINT = 60;
/** Frames until a piece that moves asks again how the air moves around it, and until one that lies does: powers of two, and half as many when frames take longer than that. */
const MOVING_ROUNDS = 2;
const LYING_ROUNDS = 4;
const LONG_FRAME = 0.025;
/** Along the ground the air meets a thing from its low side: share of its push compared with one that tumbles through the air. */
const LYING = 0.6;
/** It takes more to get a thing going than to keep it sliding. */
const STUCK = 1.2;
/** From this share of its weight on the wind gets under a thing and turns it over. */
const LIFTING = 0.8;
/** Share of the wind that drives along what swims. */
const DRIFT = 0.035;
const flow: Flow = { x: 0, y: 0, z: 0 };
/** Seconds in which the weather is added once to every model, and the speed towards the ground at which they lose all that lay on them. */
const WEATHER_SECONDS = 0.25;
const SHAKEN = 280;
const IN_WATER = { isInWater: true };
/** No ground rises more than this per world unit, but for the edges of tiles. */
const STEEPEST = 2.5;
/** World units that something moves on, and seconds that pass, before it feels the ground anew. Until then that is a plane. */
const NEAR = 8;
const FEELING_SECONDS = 0.2;
/** No tile has this number. */
const NOWHERE = -2;
/** Seconds of a frame up to which only every other body looks for contacts in it. */
const SHORT = 0.025;
/** What a body remembers of the ground that it felt last. */
enum Felt {
    X, Z, Tile, Seconds, Floor, Water, Bounce, Friction, Drag, Surface, NormalX, NormalY, NormalZ, Count
}
/** Pieces with real motion: they fall, bounce, roll down slopes, hit walls and each other, and sink. */
export class BodyPool {
    count = 0;
    /** Called when something falls into water. */
    onSplash?: (x: number, y: number, z: number, speed: number, radius: number) => void;
    /** Called when something that floats falls into open water. Whoever takes it over returns true. */
    onFloat?: (type: BodyType, image: number, palette: number, x: number, y: number, z: number, vx: number, vz: number, turn: number, piece?: LoosePiece) => boolean;
    /** Contacts between bodies, the costly part. Off on weak devices. */
    collisions = true;
    private limit: number;
    /** Place and turn of everything before the last step, whether they are known, 2 = both, and whether that step is seen in more than one frame. */
    private was: Float32Array;
    private isKnown: Uint8Array;
    private isShared = false;
    private x: Float32Array;
    private y: Float32Array;
    private z: Float32Array;
    private vx: Float32Array;
    private vy: Float32Array;
    private vz: Float32Array;
    private turn: Float32Array;
    private spin: Float32Array;
    private tumble: Float32Array;
    private tumbleSpeed: Float32Array;
    private age: Float32Array;
    private since: Float32Array;
    private clock: Float32Array;
    private state: Uint8Array;
    private contacts: Uint8Array;
    private variant: Uint8Array;
    private palette: Int16Array;
    private inside: Uint8Array;
    /** Water above it. */
    private sunk: Float32Array;
    /** Seconds in which units do not touch it. */
    private pause: Float32Array;
    readonly heavies = new Set<Heavy>();
    /** Bodies that a vehicle just crushed. */
    private crushed: number[] = [];
    /** Bodies on their way down in this frame, looked up when somebody asks for the first time. */
    private falling: number[] = [];
    private isFallingKnown = false;
    private types: BodyType[] = [];
    /** Their models in the 3D view, and how far the centre of each was above the ground when it touched it. */
    private pieces: (LoosePiece | undefined)[] = [];
    private lift: Float32Array;
    /** World units per second at which each falls evenly, see `getFallSpeed`. */
    private fall: Float32Array;
    /** Somebody else has moved it with the air already in this frame. */
    private carried: Uint8Array;
    private round = 0;
    /** Of the models. */
    private version = 0;
    /** When the weather was added to each of them, and whose turn it is. */
    private seen: Float64Array;
    private time = 0;
    private cursor = 0;
    /** Where the ground below something that flies was looked at last, on which tile, and how high something it could touch was there at most. */
    private lookedX: Float32Array;
    private lookedZ: Float32Array;
    private lookedTile: Int32Array;
    private reach: Float32Array;
    /** What a model close to the ground felt there, see `Felt`. */
    private felt: Float32Array;
    /** Where each model is shown. */
    private shown: Float32Array;
    private isOdd = 0;
    private readonly footing: Footing;
    private readonly velocity = new THREE.Vector3();
    private readonly place = new THREE.Vector3();
    private buckets = new Int32Array(BUCKETS);
    private chain: Int32Array;
    private bucketsValid = false;
    private slope = { x: 0, y: 0 };
    private readonly blown: Blown = { x: 0, y: 0, z: 0, speed: 0, hold: 0 };
    /** Of the body whose impact is being reported. */
    private hitter = -1;
    private impact: BodyImpact = { x: 0, y: 0, z: 0, speed: 0, surface: Surface.Soil, contact: 0 };
    constructor(readonly capacity: number, private ground: GroundModel, private light: LightGrid, private view: ViewWindow,
        private particles: ParticlePool, private decals: DecalPool, private random: VfxRandom, private shadow: SpriteRef, private shadowPalette: number,
        private maker?: PieceMaker, terrain?: ConstructorParameters<typeof Footing>[1]) {
        this.limit = capacity;
        this.version = maker?.version ?? 0;
        this.footing = new Footing(ground, terrain);
        this.lift = new Float32Array(capacity);
        this.fall = new Float32Array(capacity);
        this.carried = new Uint8Array(capacity);
        this.was = new Float32Array(capacity * WAS);
        this.isKnown = new Uint8Array(capacity);
        this.x = new Float32Array(capacity);
        this.y = new Float32Array(capacity);
        this.z = new Float32Array(capacity);
        this.vx = new Float32Array(capacity);
        this.vy = new Float32Array(capacity);
        this.vz = new Float32Array(capacity);
        this.turn = new Float32Array(capacity);
        this.spin = new Float32Array(capacity);
        this.tumble = new Float32Array(capacity);
        this.tumbleSpeed = new Float32Array(capacity);
        this.age = new Float32Array(capacity);
        this.since = new Float32Array(capacity);
        this.clock = new Float32Array(capacity);
        this.state = new Uint8Array(capacity);
        this.contacts = new Uint8Array(capacity);
        this.variant = new Uint8Array(capacity);
        this.palette = new Int16Array(capacity);
        this.inside = new Uint8Array(capacity);
        this.sunk = new Float32Array(capacity);
        this.pause = new Float32Array(capacity);
        this.chain = new Int32Array(capacity);
        this.seen = new Float64Array(capacity);
        this.lookedX = new Float32Array(capacity);
        this.lookedZ = new Float32Array(capacity);
        this.lookedTile = new Int32Array(capacity).fill(NOWHERE);
        this.reach = new Float32Array(capacity);
        this.felt = new Float32Array(capacity * Felt.Count).fill(NOWHERE);
        this.shown = new Float32Array(capacity * 3);
        decals.onFall = (type, image, palette, x, y, z, _rotation, piece) => this.spawn(type, x, y, z, 0, 0, 0, Math.floor(image / type.sprite.frames), palette, piece);
    }
    /** What hits something right now, for whoever hears of it while `onImpact` runs. */
    get hitting(): Hitter | undefined {
        const { hitter } = this;
        return hitter < 0 ? undefined : { type: this.types[hitter], variant: this.variant[hitter], piece: this.pieces[hitter] };
    }
    /** The model of a body, undefined in the classic view. */
    pieceOf(index: number): LoosePiece | undefined {
        return this.pieces[index];
    }
    setLimit(limit: number): void {
        this.limit = Math.min(limit, this.capacity);
        while (this.count > this.limit) {
            this.settle(this.count - 1);
        }
    }
    /**
     * @param variant Shape of the sprite, a random one if left out
     * @param palette Palette row instead of the one of the type
     * @param piece Its model if it has one already, turned and turning as it is
     */
    spawn(type: BodyType, x: number, y: number, z: number, vx: number, vy: number, vz: number,
        variant: number = -1, palette: number = -1, piece?: LoosePiece): boolean {
        if (this.count >= this.limit) {
            const oldest = this.findSettled();
            if (oldest < 0) {
                piece?.remove();
                return false;
            }
            this.settle(oldest);
        }
        const i = this.count++;
        const random = this.random;
        const speed = Math.hypot(vx, vy, vz);
        this.types[i] = type;
        this.x[i] = x;
        this.y[i] = y;
        this.z[i] = z;
        this.vx[i] = vx;
        this.vy[i] = vy;
        this.vz[i] = vz;
        this.turn[i] = random.next() * TAU;
        this.spin[i] = random.spread(3 + speed / 90);
        this.tumble[i] = random.next() * TAU;
        this.tumbleSpeed[i] = random.spread(4 + speed / 70);
        this.age[i] = 0;
        this.since[i] = 0;
        this.clock[i] = random.next();
        this.state[i] = State.Flying;
        this.contacts[i] = 0;
        this.variant[i] = variant >= 0 ? variant : random.int(0, type.sprite.variants - 1);
        this.palette[i] = palette >= 0 ? palette : type.palette;
        this.inside[i] = y < this.ground.roofY(x, z) ? 1 : 0;
        this.sunk[i] = 0;
        this.pause[i] = 0;
        this.lift[i] = 0;
        this.isKnown[i] = 0;
        this.seen[i] = this.time;
        this.lookedTile[i] = this.felt[i * Felt.Count + Felt.Tile] = NOWHERE;
        this.shown[i * 3] = NaN;
        this.bucketsValid = false;
        this.isFallingKnown = false;
        this.pieces[i] = piece ?? this.maker?.make(type, this.variant[i], this.palette[i]);
        this.fall[i] = getFallSpeed(type, this.pieces[i]);
        this.carried[i] = 0;
        if (!piece) {
            this.pieces[i]?.toss(random, speed);
        }
        return true;
    }
    /** Throws bodies and loose remains outwards. `power` is the speed in the centre. */
    blast(x: number, y: number, z: number, radius: number, power: number): void {
        for (let i = 0; i < this.count; i++) {
            const dx = this.x[i] - x;
            const dz = this.z[i] - z;
            const dy = this.y[i] - y;
            const distance = Math.hypot(dx, dy, dz);
            if (distance < radius) {
                this.throwUp(i, dx, dz, distance, (power * (1 - distance / radius)) / Math.max(0.3, this.types[i].weight));
            }
        }
        this.decals.lift(x, y, z, radius * 0.8, (type, image, palette, px, py, pz, _rotation, piece) => {
            if (this.spawn(type, px, py + 4, pz, 0, 0, 0, Math.floor(image / type.sprite.frames), palette, piece)) {
                const dx = px - x;
                const dz = pz - z;
                const distance = Math.hypot(dx, dz);
                this.throwUp(this.count - 1, dx, dz, distance, (power * (1 - distance / radius)) / Math.max(0.3, type.weight));
            }
        }, () => this.count < this.limit);
    }
    /** Turns the remains that lie in the way of a unit into bodies again, if it is strong enough to move them. */
    stir(x: number, y: number, z: number, radius: number, mass: number): void {
        this.decals.lift(x, y, z, radius, (type, image, palette, px, py, pz, rotation, piece) => {
            this.spawn(type, px, py, pz, 0, 0, 0, Math.floor(image / type.sprite.frames), palette, piece);
            this.turn[this.count - 1] = rotation;
            this.change(this.count - 1, State.Resting);
        }, (type) => this.count < this.limit && getShare(mass, type) >= MIN_SHARE);
    }
    /**
     * A unit among the pieces: what falls on it bounces off, what lies in its way is kicked aside,
     * and a heavy one breaks what gets under it.
     * @param mass 1 = a soldier
     */
    meet(place: SolidPlace, size: SolidSize, mass: number): void {
        this.heavies.forEach((heavy) => heavy.meet(place, size, mass));
        if (this.count) {
            this.fillBuckets();
            this.forEachNear(place.x, place.z, Math.max(size.front, size.rear, size.side) + CELL / 2, (i) => this.touch(i, place, size, mass));
            this.breakCrushed();
        }
    }
    /** Whether something comes down next to this place that could land on a unit of this size. One that stands still meets nothing else. */
    mayLandOn(x: number, z: number, { front, rear, side }: SolidSize): boolean {
        if (!this.count || side < DECK) {
            return false;
        }
        if (!this.isFallingKnown) {
            this.isFallingKnown = true;
            this.falling.length = 0;
            for (let i = 0; i < this.count; i++) {
                if (this.state[i] === State.Flying && this.vy[i] < 0) {
                    this.falling.push(i);
                }
            }
        }
        const reach = Math.max(front, rear) + side + CELL;
        for (const i of this.falling) {
            if (Math.abs(this.x[i] - x) < reach && Math.abs(this.z[i] - z) < reach) {
                return true;
            }
        }
        return false;
    }
    /** @param isShared This step is seen in more than one frame, see `draw` */
    update(dt: number, isShared = false): void {
        this.bucketsValid = false;
        this.isFallingKnown = false;
        if (this.maker && this.version !== this.maker.version) {
            this.changeView();
        }
        this.weather(dt);
        this.isShared = isShared;
        if (isShared) {
            this.remember();
        }
        if (this.ground.motion.touched.length) {
            this.ride();
        }
        this.drift(dt);
        for (let i = 0; i < this.count;) {
            const type = this.types[i];
            this.age[i] += dt;
            this.since[i] += dt;
            this.pause[i] -= dt;
            let alive = true;
            switch (this.state[i]) {
                case State.Flying:
                    this.fly(i, type, dt);
                    break;
                case State.Sliding:
                    this.slide(i, type, dt);
                    break;
                case State.Resting:
                    alive = this.since[i] < type.rest + (type.staysAsDecal ? 0 : this.pieces[i] ? VANISH_SECONDS : FADE_SECONDS);
                    if (!alive && type.staysAsDecal) {
                        this.settle(i);
                        continue;
                    }
                    break;
                case State.Swimming:
                    this.swim(i, type, dt);
                    break;
                case State.Sinking:
                    this.y[i] -= 30 * dt;
                    alive = this.since[i] < (this.pieces[i] ? DROWN_SECONDS : FADE_SECONDS);
                    this.pieces[i]?.tumbler.fall(dt);
                    break;
            }
            if (this.age[i] > MAX_AGE && this.age[i] < Infinity && type.staysAsDecal && (this.state[i] === State.Sliding || this.state[i] === State.Resting)) {
                // A storm that lasts keeps things moving: they stay where they are then instead of vanishing.
                this.settle(i);
                continue;
            }
            if (!alive || this.age[i] > MAX_AGE) {
                this.remove(i);
                continue;
            }
            if (type.trail && this.state[i] <= State.Sliding && this.age[i] < type.trail.seconds) {
                this.clock[i] += type.trail.perSecond * dt;
                while (this.clock[i] >= 1) {
                    this.clock[i] -= 1;
                    this.particles.spawn(type.trail.type, this.x[i], this.y[i] + 4, this.z[i],
                        this.vx[i] * 0.15, this.vy[i] * 0.15, this.vz[i] * 0.15);
                }
            }
            i++;
        }
        if (this.collisions && this.count > 1) {
            this.isOdd ^= 1;
            this.collide(dt < SHORT);
        }
    }
    /** Notes where everything is and how it is turned, before it moves on. */
    private remember(): void {
        const { was, isKnown, x, y, z, state, pieces } = this;
        for (let i = 0; i < this.count; i++) {
            const at = i * WAS;
            was[at] = x[i];
            was[at + 1] = y[i];
            was[at + 2] = z[i];
            const turn = state[i] === State.Resting ? undefined : pieces[i]?.tumbler.turn;
            isKnown[i] = turn ? 2 : 1;
            if (turn) {
                was[at + 3] = turn.x;
                was[at + 4] = turn.y;
                was[at + 5] = turn.z;
                was[at + 6] = turn.w;
            }
        }
    }
    /**
     * All air that moves pushes at every piece, with the square of its speed compared to the one at which the piece falls: a sheet of metal flies off,
     * a helmet rolls away in a storm, a limb slides below a rotor, a wheel stays where it is.
     */
    private drift(seconds: number): void {
        const { random, vx, vy, vz, carried } = this;
        if (airField.isStill || seconds <= 0) {
            return;
        }
        const round = (this.round = (this.round + 1) % LYING_ROUNDS), shorter = seconds > LONG_FRAME ? 2 : 1;
        for (let i = 0; i < this.count; i++) {
            const state = this.state[i], rounds = (state === State.Resting ? LYING_ROUNDS : MOVING_ROUNDS) / shorter, dt = seconds * rounds;
            if (((i + round) & (rounds - 1)) !== 0) {
                continue;
            }
            if (state === State.Sinking || carried[i]) {
                carried[i] = 0;
                continue;
            }
            const { x, y, z } = airField.at(this.x[i], this.y[i], this.z[i], flow), force = Math.sqrt(x * x + y * y + z * z);
            if (force < FAINT) {
                continue;
            }
            const type = this.types[i], fall = this.fall[i];
            if (state === State.Swimming) {
                const share = 1 - Math.exp(-dt);
                vx[i] += (x * DRIFT - vx[i]) * share;
                vz[i] += (z * DRIFT - vz[i]) * share;
                continue;
            }
            if (state !== State.Flying) {
                const push = LYING * (force / fall) ** 2;
                if (state === State.Resting && push < STUCK * type.friction && y < fall) {
                    continue;
                }
                if (y > fall || (push > LIFTING && random.chance(GRASPS * Math.min(3, push / LIFTING) * dt))) {
                    vy[i] = random.range(...HOP);
                    this.wake(i, force * 0.3);
                }
                else if (state === State.Resting) {
                    this.change(i, State.Sliding);
                }
            }
            const wayX = x - vx[i], wayY = y - vy[i], wayZ = z - vz[i], way = Math.sqrt(wayX * wayX + wayY * wayY + wayZ * wayZ);
            // Still air does not slow pieces down here, so slow air must not do it either, however fast they are.
            const own = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i] + vz[i] * vz[i]), part = own > force ? force / own : 1;
            const share = (1 - Math.exp((-PULL * way * (this.state[i] === State.Flying ? 1 : LYING) * dt) / (fall * fall))) * part;
            vx[i] += wayX * share;
            vz[i] += wayZ * share;
            if (this.state[i] === State.Flying) {
                vy[i] += wayY * share;
                if (type.drag) {
                    // It slows down in still air as well, see `fly`: that is what it takes over from air that moves.
                    const taken = 1 - Math.exp(-type.drag * dt);
                    vx[i] += x * taken;
                    vy[i] += y * taken;
                    vz[i] += z * taken;
                }
            }
        }
    }
    /**
     * For air of a special kind, such as the tornado that keeps pieces on a circle: whatever it lifts moves the way it says, light pieces as well,
     * which `airField` alone would throw out at once. Everything else is moved by the pool itself.
     */
    blow(dt: number, airAt: (piece: Readonly<Blown>) => Readonly<Air>): void {
        const { random, blown } = this;
        if (!airField.hasTornado) {
            return;
        }
        for (let i = 0; i < this.count; i++) {
            const state = this.state[i];
            if (state > State.Resting) {
                continue;
            }
            blown.x = this.x[i];
            blown.y = this.y[i];
            blown.z = this.z[i];
            blown.speed = Math.hypot(this.vx[i], this.vz[i]);
            const hold = (blown.hold = AIR_HOLD / (0.25 + this.types[i].weight));
            const air = airAt(blown);
            if (air.y <= 0) {
                continue;
            }
            this.carried[i] = 1;
            if (state !== State.Flying) {
                const push = Math.hypot(air.x, air.z);
                const isLifted = air.y * hold > PULL;
                if (!isLifted && push * hold < AIR_PUSH * (state === State.Resting ? random.range(1, 2.5) : 1)) {
                    continue;
                }
                if (isLifted || state === State.Resting) {
                    if (!random.chance(GRASPS * dt)) {
                        continue;
                    }
                    this.vy[i] = random.range(...HOP);
                    this.wake(i, push * 0.3);
                }
            }
            const share = 1 - Math.exp(-hold * dt);
            this.vx[i] += (air.x - this.vx[i]) * share;
            this.vz[i] += (air.z - this.vz[i]) * share;
            if (air.y > 0) {
                this.vy[i] += (air.y - this.vy[i]) * share;
            }
        }
    }
    /** @param share Of the way of the last step that everything has come, 1 = all of it */
    draw(batch: SpriteBatch, share = 1): void {
        const { shown, was, isKnown } = this, isBetween = this.isShared && share < 1;
        for (let i = 0; i < this.count; i++) {
            const type = this.types[i];
            const piece = this.pieces[i];
            let x = this.x[i], y = this.y[i], z = this.z[i], turn: THREE.Quaternion | undefined;
            if (isBetween && isKnown[i] && this.state[i] !== State.Resting) {
                const at = i * WAS;
                x = was[at] + (x - was[at]) * share;
                y = was[at + 1] + (y - was[at + 1]) * share;
                z = was[at + 2] + (z - was[at + 2]) * share;
                if (piece && isKnown[i] === 2) {
                    turn = turned.fromArray(was, at + 3).slerp(piece.tumbler.turn, share);
                }
            }
            if (piece) {
                if (this.state[i] !== State.Resting) {
                    piece.show(x, y, z, turn);
                    shown[i * 3] = NaN;
                    continue;
                }
                const gone = type.staysAsDecal ? 0 : Math.max(0, this.since[i] - type.rest) / VANISH_SECONDS;
                // What rests is shown already.
                if (gone || shown[i * 3] !== x || shown[i * 3 + 1] !== y || shown[i * 3 + 2] !== z) {
                    piece.show(x, y - gone * gone * (2 * this.lift[i] + 2), z);
                    shown[i * 3] = x;
                    shown[i * 3 + 1] = y;
                    shown[i * 3 + 2] = z;
                }
                continue;
            }
            if (!this.view.contains(x, y, z, 64)) {
                continue;
            }
            const sprite = type.sprite;
            const state = this.state[i];
            const image = this.variant[i] * sprite.frames + this.getFrame(i);
            const height = sprite.h[image] * type.size;
            const below = state === State.Sinking ? 0 : this.ground.depthBelow(x, y, z);
            if (this.ground.isBehindBank(x, z, below, height * PIXEL_RISE)) {
                continue;
            }
            const tint = type.lit ? this.light.tintAt(x, z) : NEUTRAL_TINT;
            let coverage = 1;
            if (state === State.Sinking) {
                coverage = 1 - this.since[i] / FADE_SECONDS;
            }
            else if (state === State.Resting && !type.staysAsDecal) {
                coverage = 1 - Math.max(0, this.since[i] - type.rest) / FADE_SECONDS;
            }
            coverage *= 1 - MURK * Math.min(1, this.sunk[i] / MURKY_DEPTH);
            batch.add(sprite, image, this.palette[i], x, y, z, type.size,
                Math.round(this.turn[i] * TURN_STEPS) / TURN_STEPS, coverage, tint, height * 0.5 + 2 + below * NEARER_PER_DEPTH);
            if (type.shadow && state === State.Flying) {
                const floor = this.ground.floorY(x, z, y);
                const rise = y - floor;
                if (rise > 8 && rise < 900) {
                    const step = Math.min(this.shadow.frames - 1, Math.floor((sprite.w[image] * type.size) / 6 + rise / 400));
                    batch.add(this.shadow, step, this.shadowPalette, x, floor, z, 1, 0, 0.55, NEUTRAL_TINT,
                        3 + this.ground.depthBelow(x, floor, z) * NEARER_PER_DEPTH);
                }
            }
        }
    }
    clear(): void {
        for (let i = 0; i < this.count; i++) {
            this.pieces[i]?.remove();
        }
        this.count = 0;
        this.types.length = this.pieces.length = 0;
    }
    /** Breaking ground takes along what lies on it. What moves finds the ground by itself. */
    private ride(): void {
        const { ground, place } = this;
        for (let i = 0; i < this.count; i++) {
            if (this.state[i] !== State.Resting) {
                continue;
            }
            place.set(this.x[i], this.y[i], this.z[i]);
            if (ground.carry(place, this.lift[i] + ON_GROUND)) {
                this.y[i] = place.y;
                if (ground.breaksAt(place.x, place.z)) {
                    this.change(i, State.Sliding);
                }
            }
        }
    }
    /** Snow, rain and dust gather on the models. That is slow, so they take turns. */
    private weather(dt: number): void {
        const { count, seen } = this;
        this.time += dt;
        for (let n = Math.min(count, Math.ceil((count * dt) / WEATHER_SECONDS)); n > 0; n--) {
            const i = (this.cursor = (this.cursor + 1) % count);
            this.pieces[i]?.expose(this.time - seen[i], this.sunk[i] > 0 || this.state[i] >= State.Swimming ? IN_WATER : undefined);
            seen[i] = this.time;
        }
    }
    private fly(i: number, type: BodyType, dt: number): void {
        const { ground } = this;
        if (type.drag) {
            const keep = Math.exp(-type.drag * dt);
            this.vx[i] *= keep;
            this.vy[i] *= keep;
            this.vz[i] *= keep;
        }
        this.vy[i] -= PULL * dt;
        const fromX = this.x[i];
        const fromY = this.y[i];
        const fromZ = this.z[i];
        let x = fromX + this.vx[i] * dt;
        let z = fromZ + this.vz[i] * dt;
        const y = fromY + this.vy[i] * dt;
        const piece = this.pieces[i];
        const tile = ground.indexAt(x, z);
        if (tile === this.lookedTile[i] && y > this.reach[i] + STEEPEST * (Math.abs(x - this.lookedX[i]) + Math.abs(z - this.lookedZ[i]))) {
            // It was so high above everything on this tile that it cannot have come down to it yet.
            this.x[i] = x;
            this.y[i] = y;
            this.z[i] = z;
            this.turn[i] += this.spin[i] * dt;
            this.tumble[i] += this.tumbleSpeed[i] * dt;
            piece?.tumbler.fall(dt);
            return;
        }
        let isKnown = !!piece && this.isSameGround(i, x, z, tile, dt);
        let floor = isKnown ? this.recallFloor(i, x, z) : ground.floorY(x, z, fromY);
        const roof = ground.roofY(x, z);
        let onRoof = false;
        if (y >= roof) {
            this.inside[i] = 0;
        }
        else if (!this.inside[i]) {
            if (fromY >= roof - 1) {
                floor = roof;
                onRoof = true;
            }
            else {
                // Hit a wall from the side: bounce off along the axis that was crossed.
                if (ground.roofY(x, fromZ) > y) {
                    this.vx[i] *= -type.bounce - 0.15;
                    x = fromX;
                }
                if (ground.roofY(fromX, z) > y || x !== fromX) {
                    this.vz[i] *= -type.bounce - 0.15;
                    z = fromZ;
                }
                this.spin[i] *= -0.7;
                piece?.tumbler.spin.multiplyScalar(-0.6);
                this.report(i, type, Math.hypot(this.vx[i], this.vz[i]) * 2, Surface.Hard);
                floor = ground.floorY(x, z, fromY);
                isKnown = false;
            }
        }
        this.x[i] = x;
        this.y[i] = y;
        this.z[i] = z;
        this.turn[i] += this.spin[i] * dt;
        this.tumble[i] += this.tumbleSpeed[i] * dt;
        this.sunk[i] = 0;
        piece?.tumbler.fall(dt);
        const isClose = !onRoof && y < floor + DEEPEST_POOL, depth = isClose ? this.findDepth(i, x, z, floor, isKnown) : 0;
        if (isClose && this.dive(i, type, dt, fromY, floor, depth)) {
            return;
        }
        const clearance = piece ? this.measureLift(i, piece, floor, depth, onRoof, isKnown) : type.radius * 0.35;
        if (this.y[i] > floor + clearance) {
            this.lookedX[i] = x;
            this.lookedZ[i] = z;
            this.lookedTile[i] = ground.indexAt(x, z);
            this.reach[i] = Math.max(roof, floor + (isClose || onRoof ? depth : DEEPEST_POOL), floor + (piece ? 2 * piece.tumbler.radius : clearance));
            return;
        }
        this.lookedTile[i] = NOWHERE;
        if (!onRoof && ground.isAwash(x, z, floor)) {
            this.enterWater(i, type, floor);
            return;
        }
        this.y[i] = floor + clearance;
        if (piece) {
            this.strike(i, type, piece);
        }
        else {
            this.bounceOff(i, type, onRoof);
        }
    }
    /** Water in a crater or a puddle. Where the ground is not lower than the map has it there is none worth mentioning. */
    private findDepth(i: number, x: number, z: number, floor: number, isKnown: boolean): number {
        const { ground, felt } = this;
        if (isKnown) {
            const at = i * Felt.Count, water = felt[at + Felt.Water];
            return water && Math.max(0, water + felt[at + Felt.Floor] - floor);
        }
        return floor > ground.mapY(x, z) - SHALLOW ? 0 : ground.poolDepth(x, z, floor);
    }
    /** How high the centre of a model is above the ground if it touches it the way it is turned now. 0 as long as it is far above it. */
    private measureLift(i: number, { tumbler }: LoosePiece, floor: number, depth: number, onRoof: boolean, isKnown: boolean): number {
        if (this.y[i] > floor + tumbler.radius * 2) {
            return 0;
        }
        const { normal } = isKnown ? this.recall(i) : this.feel(i, floor, depth, onRoof);
        return (this.lift[i] = tumbler.measure(normal) / normal.y);
    }
    /** A model hits the ground with the part of it that is lowest. `footing` knows the ground there. */
    private strike(i: number, type: BodyType, piece: LoosePiece): void {
        const { velocity, footing: { normal, bounce, friction, surface } } = this, { tumbler } = piece;
        velocity.set(this.vx[i], this.vy[i], this.vz[i]);
        tumbler.reach(normal);
        const towards = tumbler.strike(velocity, normal, Math.min(0.7, type.bounce * bounce), type.friction * friction);
        this.vx[i] = velocity.x;
        this.vy[i] = velocity.y;
        this.vz[i] = velocity.z;
        this.report(i, type, towards, surface);
        piece.shake(Math.min(0.9, towards / SHAKEN));
        if (velocity.dot(normal) < SLIDE_SPEED && (tumbler.spin.length() * tumbler.radius < HOP_SPEED || this.contacts[i] > MAX_CONTACTS)) {
            this.change(i, State.Sliding);
        }
    }
    /** Water in a crater slows a thing down. Returns whether it stays on top. */
    private dive(i: number, type: BodyType, dt: number, fromY: number, floor: number, depth: number): boolean {
        const surface = floor + depth;
        if (depth < SHALLOW || this.y[i] > surface) {
            return false;
        }
        if (fromY > surface && this.vy[i] < -SINK_SPEED) {
            this.onSplash?.(this.x[i], surface, this.z[i], -this.vy[i], type.radius * Math.min(1, depth / type.radius));
            this.vx[i] *= 0.35;
            this.vz[i] *= 0.35;
            this.spin[i] *= 0.3;
            this.tumbleSpeed[i] *= 0.3;
        }
        if (type.floats) {
            this.y[i] = surface;
            this.vy[i] = 0;
            this.change(i, State.Swimming);
            return true;
        }
        const keep = Math.exp(-5 * dt);
        this.vx[i] *= keep;
        this.vz[i] *= keep;
        this.vy[i] = Math.max(this.vy[i], -SINK_SPEED);
        this.y[i] = Math.max(this.y[i], Math.min(fromY, surface) - SINK_SPEED * dt);
        this.sunk[i] = surface - this.y[i];
        return false;
    }
    /** Drifts on a lake until it goes down, or on the water in a crater, where it stays. */
    private swim(i: number, type: BodyType, dt: number): void {
        const { ground } = this;
        this.pieces[i]?.tumbler.float(dt, UP, FLOAT_RATE);
        const x = this.x[i] + this.vx[i] * dt;
        const z = this.z[i] + this.vz[i] * dt;
        const onLake = ground.isAwash(x, z, this.y[i]);
        const depth = onLake ? 0 : ground.poolDepth(x, z, this.y[i]);
        if (!onLake && depth < SHALLOW) {
            this.change(i, State.Resting);
            return;
        }
        this.x[i] = x;
        this.z[i] = z;
        if (!onLake) {
            this.y[i] = ground.groundY(x, z) + depth;
            const keep = Math.exp(-1.5 * dt);
            this.vx[i] *= keep;
            this.vz[i] *= keep;
        }
        if (this.since[i] > type.rest) {
            this.change(i, onLake ? State.Sinking : State.Resting);
        }
    }
    private bounceOff(i: number, type: BodyType, onRoof: boolean): void {
        const { slope } = this;
        slope.x = slope.y = 0;
        if (!onRoof) {
            this.ground.slope(this.x[i], this.z[i], slope);
        }
        const length = Math.hypot(slope.x, 1, slope.y);
        const nx = -slope.x / length;
        const ny = 1 / length;
        const nz = -slope.y / length;
        const towards = -(this.vx[i] * nx + this.vy[i] * ny + this.vz[i] * nz);
        if (towards <= 0) {
            return;
        }
        const surface = onRoof ? Surface.Hard : this.ground.surfaceAt(this.x[i], this.z[i], this.y[i]);
        const softness = surface === Surface.Sand || surface === Surface.Snow ? 0.5 : surface === Surface.Hard ? 1.15 : 1;
        const bounce = type.bounce * softness;
        const push = (1 + bounce) * towards;
        this.vx[i] += push * nx;
        this.vy[i] += push * ny;
        this.vz[i] += push * nz;
        const keep = 1 - type.friction * Math.min(1, 0.4 + towards / 900);
        this.vx[i] *= keep;
        this.vz[i] *= keep;
        this.report(i, type, towards, surface);
        const roll = Math.hypot(this.vx[i], this.vz[i]) / Math.max(12, type.radius * 2);
        this.spin[i] = (this.vx[i] - this.vz[i] >= 0 ? 1 : -1) * roll * this.random.range(0.5, 1.1);
        this.tumbleSpeed[i] = this.tumbleSpeed[i] * 0.4 + this.random.spread(roll);
        if (towards * bounce < SLIDE_SPEED) {
            this.vy[i] = 0;
            this.change(i, State.Sliding);
        }
    }
    private slide(i: number, type: BodyType, dt: number): void {
        const { ground, slope } = this;
        const x = this.x[i] + this.vx[i] * dt;
        const z = this.z[i] + this.vz[i] * dt;
        const piece = this.pieces[i];
        if (piece && this.isSameGround(i, x, z, ground.indexAt(x, z), dt)) {
            const floor = this.recallFloor(i, x, z);
            this.x[i] = x;
            this.z[i] = z;
            this.slip(i, type, piece, floor, this.findDepth(i, x, z, floor, true), false, dt, true);
            return;
        }
        const clearance = piece ? this.lift[i] : type.radius * 0.35;
        const floorBefore = this.y[i] - clearance;
        const roof = ground.roofY(x, z);
        const onRoof = roof > floorBefore - 8 && roof < floorBefore + 8;
        if (roof > this.y[i] + 8 && !this.inside[i]) {
            this.vx[i] *= -0.3;
            this.vz[i] *= -0.3;
            this.report(i, type, Math.hypot(this.vx[i], this.vz[i]), Surface.Hard);
            return;
        }
        const floor = onRoof ? roof : ground.floorY(x, z, this.y[i] + 8);
        this.x[i] = x;
        this.z[i] = z;
        if (floor < floorBefore - 12) {
            // Went over an edge.
            this.change(i, State.Flying);
            return;
        }
        if (!onRoof && ground.isAwash(x, z, floor)) {
            this.enterWater(i, type, floor);
            return;
        }
        if (piece) {
            this.slip(i, type, piece, floor, onRoof ? 0 : this.findDepth(i, x, z, floor, false), onRoof, dt, false);
            return;
        }
        this.y[i] = floor + clearance;
        const depth = onRoof ? 0 : ground.poolDepth(x, z, floor);
        this.sunk[i] = depth < SHALLOW ? 0 : Math.max(0, depth - clearance);
        slope.x = slope.y = 0;
        if (!onRoof) {
            ground.slope(x, z, slope);
        }
        const keep = Math.exp(-(1.5 + type.friction * 7) * dt);
        this.vx[i] = this.vx[i] * keep - slope.x * PULL * 0.6 * dt;
        this.vz[i] = this.vz[i] * keep - slope.y * PULL * 0.6 * dt;
        this.turn[i] += this.spin[i] * dt;
        this.spin[i] *= keep;
        this.tumble[i] += this.tumbleSpeed[i] * dt;
        this.tumbleSpeed[i] *= keep;
        if (Math.hypot(this.vx[i], this.vz[i]) < REST_SPEED || this.since[i] > SLIDE_SECONDS) {
            this.change(i, State.Resting);
        }
    }
    /** Whether a model is still so close to where it felt the ground last that it need not do that again. */
    private isSameGround(i: number, x: number, z: number, tile: number, dt: number): boolean {
        const { felt } = this, at = i * Felt.Count;
        return felt[at + Felt.Tile] === tile && (felt[at + Felt.Seconds] += dt) < FEELING_SECONDS && Math.abs(x - felt[at + Felt.X]) + Math.abs(z - felt[at + Felt.Z]) < NEAR;
    }
    /** Feels the ground below a model, and remembers it. */
    private feel(i: number, floor: number, depth: number, onRoof: boolean): Footing {
        const { felt } = this, x = this.x[i], z = this.z[i], at = i * Felt.Count, footing = this.footing.read(x, z, this.y[i], onRoof);
        felt[at + Felt.X] = x;
        felt[at + Felt.Z] = z;
        felt[at + Felt.Tile] = onRoof ? NOWHERE : this.ground.indexAt(x, z);
        felt[at + Felt.Seconds] = 0;
        felt[at + Felt.Floor] = floor;
        felt[at + Felt.Water] = depth;
        felt[at + Felt.Bounce] = footing.bounce;
        felt[at + Felt.Friction] = footing.friction;
        felt[at + Felt.Drag] = footing.drag;
        felt[at + Felt.Surface] = footing.surface;
        footing.normal.toArray(felt, at + Felt.NormalX);
        return footing;
    }
    /** The ground that it felt a moment ago. */
    private recall(i: number): Footing {
        const { felt, footing } = this, at = i * Felt.Count;
        footing.bounce = felt[at + Felt.Bounce];
        footing.friction = felt[at + Felt.Friction];
        footing.drag = felt[at + Felt.Drag];
        footing.surface = felt[at + Felt.Surface];
        footing.normal.fromArray(felt, at + Felt.NormalX);
        return footing;
    }
    /** How high that ground is at a place next to it. */
    private recallFloor(i: number, x: number, z: number): number {
        const { felt } = this, at = i * Felt.Count;
        return felt[at + Felt.Floor] - ((x - felt[at + Felt.X]) * felt[at + Felt.NormalX] + (z - felt[at + Felt.Z]) * felt[at + Felt.NormalZ]) / felt[at + Felt.NormalY];
    }
    /**
     * A model on the ground: it tips over onto one of its sides and slides on, or it rolls.
     * @param isKnown It is still the ground that it felt last
     */
    private slip(i: number, type: BodyType, { tumbler }: LoosePiece, floor: number, depth: number, onRoof: boolean, dt: number, isKnown: boolean): void {
        const { velocity, place } = this;
        const { normal, friction, drag, surface } = isKnown ? this.recall(i) : this.feel(i, floor, depth, onRoof);
        velocity.set(this.vx[i], 0, this.vz[i]);
        velocity.y = -(velocity.x * normal.x + velocity.z * normal.z) / normal.y;
        // The part of its weight that points downhill.
        velocity.x += PULL * normal.y * normal.x * dt;
        velocity.y -= PULL * (1 - normal.y * normal.y) * dt;
        velocity.z += PULL * normal.y * normal.z * dt;
        const grip = type.friction * friction, steepness = Math.hypot(normal.x, normal.z);
        const rolls = tumbler.canRoll(normal, velocity);
        let isTurned = true;
        if (rolls) {
            tumbler.roll(dt, normal, velocity, grip, drag);
        }
        else {
            const speed = velocity.length();
            velocity.multiplyScalar(Math.max(0, speed - grip * PULL * normal.y * dt) / (speed || 1));
            // One that lies flat already only slides on.
            isTurned = !isKnown || !tumbler.isFlat;
            const hit = isTurned ? tumbler.lean(dt, normal, place.set(this.x[i], 0, this.z[i]), grip) : 0;
            if (isTurned) {
                this.x[i] = place.x;
                this.z[i] = place.z;
            }
            if (hit) {
                this.report(i, type, hit, surface);
            }
        }
        this.vx[i] = velocity.x;
        this.vz[i] = velocity.z;
        this.vy[i] = 0;
        if (isTurned) {
            this.lift[i] = tumbler.measure(normal) / normal.y;
        }
        this.y[i] = floor + this.lift[i];
        this.sunk[i] = depth < SHALLOW ? 0 : Math.max(0, depth - this.lift[i]);
        const isCalm = tumbler.isLying && velocity.length() < REST_SPEED && !(rolls && steepness > drag);
        if (isCalm || this.since[i] > (rolls ? 3 : 1) * SLIDE_SECONDS) {
            this.change(i, State.Resting);
        }
    }
    private enterWater(i: number, type: BodyType, level: number): void {
        this.onSplash?.(this.x[i], level, this.z[i], Math.max(60, -this.vy[i]), type.radius);
        this.y[i] = level + type.radius * 0.1;
        if (type.floats && this.onFloat?.(type, this.variant[i] * type.sprite.frames, this.palette[i], this.x[i], level, this.z[i],
            this.vx[i] * 0.5, this.vz[i] * 0.5, this.turn[i], this.pieces[i])) {
            this.age[i] = Infinity;
            this.pieces[i] = undefined;
            return;
        }
        this.vx[i] *= 0.15;
        this.vz[i] *= 0.15;
        this.vy[i] = 0;
        this.pieces[i]?.tumbler.spin.multiplyScalar(0.25);
        this.change(i, type.floats ? State.Swimming : State.Sinking);
    }
    private report(i: number, type: BodyType, speed: number, surface: Surface): void {
        const force = speed / PACE;
        if (type.onImpact && force > 50) {
            const { impact } = this;
            impact.x = this.x[i];
            impact.y = this.y[i];
            impact.z = this.z[i];
            impact.speed = force;
            impact.surface = surface;
            impact.contact = this.contacts[i] = Math.min(255, this.contacts[i] + 1);
            this.hitter = i;
            type.onImpact(impact);
            this.hitter = -1;
        }
    }
    /** @param isShort Only every other model looks for others in this frame: within two short ones nobody gets through another one */
    private collide(isShort: boolean): void {
        this.fillBuckets();
        const { x, y, z, vx, vy, vz, state, age, types, buckets, chain, count, pieces, isOdd } = this;
        for (let i = 0; i < count; i++) {
            if (state[i] > State.Sliding || age[i] < 0.15 || (isShort && (i & 1) !== isOdd && pieces[i])) {
                continue;
            }
            const { radius, weight } = types[i], px = x[i], py = y[i], pz = z[i], near = radius * 2;
            const maxX = Math.floor((px + near) / CELL), minZ = Math.floor((pz - near) / CELL), maxZ = Math.floor((pz + near) / CELL);
            for (let cx = Math.floor((px - near) / CELL); cx <= maxX; cx++) {
                for (let cz = minZ; cz <= maxZ; cz++) {
                    for (let j = buckets[hashCell(cx, cz)]; j >= 0; j = chain[j]) {
                        const dx = x[j] - px;
                        const dy = y[j] - py;
                        const dz = z[j] - pz;
                        const square = dx * dx + dy * dy + dz * dz;
                        const reach = radius + types[j].radius;
                        if (square > reach * reach || square < 0.01 || state[j] > State.Resting || (state[j] <= State.Sliding && j <= i) || age[j] < 0.15) {
                            continue;
                        }
                        // Another part of the map can share the bucket, and then this one comes up twice.
                        if (Math.floor(x[j] / CELL) !== cx || Math.floor(z[j] / CELL) !== cz) {
                            continue;
                        }
                        const distance = Math.sqrt(square);
                        const towards = ((vx[i] - vx[j]) * dx + (vy[i] - vy[j]) * dy + (vz[i] - vz[j]) * dz) / distance;
                        if (towards < 40) {
                            continue;
                        }
                        const mi = weight * radius;
                        const mj = types[j].weight * types[j].radius;
                        const share = ((1 + 0.3) * towards) / (mi + mj) / distance;
                        vx[i] -= share * mj * dx;
                        vy[i] -= share * mj * dy;
                        vz[i] -= share * mj * dz;
                        vx[j] += share * mi * dx;
                        // What lies there can only be thrown up. In the air it would be pushed up again and again by what falls on it.
                        vy[j] += share * mi * (state[j] === State.Flying ? dy : Math.abs(dy)) + towards * 0.15;
                        vz[j] += share * mi * dz;
                        this.wake(j, towards);
                    }
                }
            }
        }
    }
    private touch(i: number, place: SolidPlace, size: SolidSize, mass: number): void {
        const { random } = this;
        const type = this.types[i];
        const { dirX, dirZ, vx, vz } = place;
        const dx = this.x[i] - place.x;
        const dz = this.z[i] - place.z;
        const along = dx * dirX + dz * dirZ;
        const across = dz * dirX - dx * dirZ;
        const height = this.y[i] - place.y;
        const reach = type.radius * 0.5;
        if (this.pause[i] > 0 || this.state[i] > State.Resting || along > size.front + reach || along < -size.rear - reach ||
            Math.abs(across) > size.side + reach || height > size.top || height < -90) {
            return;
        }
        const side = across < 0 ? -1 : 1;
        if (this.state[i] === State.Flying) {
            if (size.side >= DECK && this.vy[i] < 0) {
                this.hitDeck(i, type, place, height > size.top * 0.5 ? place.y + size.top : this.y[i], -dirZ * side, dirX * side);
            }
            return;
        }
        const speed = Math.hypot(vx, vz);
        const share = getShare(mass, type);
        if (speed < CREEP) {
            return;
        }
        if (share < MIN_SHARE || (mass >= CRUSHING && random.chance(UNDER))) {
            this.pause[i] = PASSED;
            if (mass >= CRUSHING) {
                this.rollOver(i, type, speed);
            }
            return;
        }
        const ahead = random.range(0.7, 1.25) * share;
        const aside = random.range(0.2, 0.75) * share * speed * side;
        this.vx[i] = vx * ahead - dirZ * aside;
        this.vz[i] = vz * ahead + dirX * aside;
        this.vy[i] = Math.min(320, speed) * random.range(0.25, 0.75) * share;
        this.pause[i] = KICKED;
        this.report(i, type, speed * share, this.ground.surfaceAt(this.x[i], this.z[i], this.y[i]));
        this.wake(i, speed * share);
    }
    /** Something falls on a vehicle, bounces and rolls off to the side. */
    private hitDeck(i: number, type: BodyType, { vx, vz }: SolidPlace, y: number, outX: number, outZ: number): void {
        const speed = -this.vy[i];
        const roll = this.random.range(70, 160);
        this.y[i] = y;
        this.vy[i] = Math.max(60, speed * type.bounce);
        this.vx[i] = this.vx[i] * 0.4 + vx * 0.6 + outX * roll;
        this.vz[i] = this.vz[i] * 0.4 + vz * 0.6 + outZ * roll;
        this.pause[i] = KICKED;
        this.report(i, type, speed, Surface.Hard);
    }
    private rollOver(i: number, type: BodyType, speed: number): void {
        if (type.onBreak) {
            this.crushed.push(i);
        }
        else {
            this.report(i, type, 180 + speed * 0.5, this.ground.surfaceAt(this.x[i], this.z[i], this.y[i]));
        }
    }
    private breakCrushed(): void {
        const { crushed } = this;
        if (crushed.length) {
            // From the end, because the last body takes the place of one that is removed.
            for (const i of crushed.sort((a, b) => b - a)) {
                const { onBreak } = this.types[i];
                const x = this.x[i];
                const y = this.y[i];
                const z = this.z[i];
                this.remove(i);
                onBreak?.(x, y, z);
            }
            crushed.length = 0;
        }
    }
    private throwUp(i: number, dx: number, dz: number, distance: number, speed: number): void {
        if (this.state[i] > State.Resting || speed < 40) {
            return;
        }
        const flat = Math.hypot(dx, dz) || 1;
        const outwards = speed * this.random.range(0.35, 0.8) * Math.min(1, distance / 40 + 0.3);
        this.vx[i] += (dx / flat) * outwards + this.random.spread(speed * 0.15);
        this.vz[i] += (dz / flat) * outwards + this.random.spread(speed * 0.15);
        this.vy[i] = Math.max(this.vy[i], 0) + speed * this.random.range(0.5, 0.95);
        this.wake(i, speed);
    }
    private wake(i: number, speed: number): void {
        const { random } = this;
        this.spin[i] = random.spread(3 + speed / 60);
        this.tumbleSpeed[i] = random.spread(4 + speed / 60);
        const piece = this.pieces[i];
        if (piece) {
            // It tumbles over in the direction in which it flies.
            const { spin, radius } = piece.tumbler;
            spin.set(this.vz[i], 0, -this.vx[i]).multiplyScalar(random.range(0.3, 1.1) / Math.max(12, radius));
            spin.x += random.spread(1.5 + speed / 160);
            spin.y += random.spread(1.5 + speed / 160);
            spin.z += random.spread(1.5 + speed / 160);
        }
        this.age[i] = Math.min(this.age[i], MAX_AGE / 2);
        this.change(i, State.Flying);
    }
    private change(i: number, state: State): void {
        this.state[i] = state;
        this.since[i] = 0;
        this.lookedTile[i] = NOWHERE;
        if (state === State.Flying) {
            this.felt[i * Felt.Count + Felt.Tile] = NOWHERE;
        }
    }
    private getFrame(i: number): number {
        const frames = this.types[i].sprite.frames;
        if (frames < 2 || this.state[i] >= State.Resting) {
            return 0;
        }
        return Math.min(frames - 1, Math.floor(Math.abs(Math.sin(this.tumble[i])) * frames));
    }
    /** Turns a body into a mark on the ground, which costs nothing from then on. */
    private settle(i: number): void {
        const type = this.types[i];
        if (type.staysAsDecal && (this.state[i] === State.Resting || this.state[i] === State.Sliding)) {
            const sprite = type.sprite;
            this.decals.add({
                sprite, image: this.variant[i] * sprite.frames, palette: this.palette[i],
                x: this.x[i], y: this.y[i], z: this.z[i], size: type.size,
                rotation: Math.round(this.turn[i] * TURN_STEPS) / TURN_STEPS, loose: type, piece: this.pieces[i],
            });
            this.pieces[i] = undefined;
        }
        this.remove(i);
    }
    /** The 3D view has come or gone: models take the place of pictures or give it back. */
    private changeView(): void {
        this.version = this.maker!.version;
        for (let i = 0; i < this.count; i++) {
            this.pieces[i]?.remove();
            const piece = (this.pieces[i] = this.maker!.make(this.types[i], this.variant[i], this.palette[i]));
            this.fall[i] = getFallSpeed(this.types[i], piece);
            this.lift[i] = piece ? piece.lay(this.random, this.turn[i], UP) : 0;
            this.shown[i * 3] = NaN;
        }
    }
    private findSettled(): number {
        let best = -1;
        for (let i = 0; i < this.count; i++) {
            if (this.state[i] === State.Resting && (best < 0 || this.since[i] > this.since[best])) {
                best = i;
            }
        }
        return best;
    }
    private fillBuckets(): void {
        if (this.bucketsValid) {
            return;
        }
        this.bucketsValid = true;
        this.buckets.fill(-1);
        for (let i = 0; i < this.count; i++) {
            const bucket = hashCell(Math.floor(this.x[i] / CELL), Math.floor(this.z[i] / CELL));
            this.chain[i] = this.buckets[bucket];
            this.buckets[bucket] = i;
        }
    }
    private forEachNear(x: number, z: number, radius: number, visit: (index: number) => void): void {
        const minX = Math.floor((x - radius) / CELL);
        const maxX = Math.floor((x + radius) / CELL);
        const minZ = Math.floor((z - radius) / CELL);
        const maxZ = Math.floor((z + radius) / CELL);
        for (let cx = minX; cx <= maxX; cx++) {
            for (let cz = minZ; cz <= maxZ; cz++) {
                for (let i = this.buckets[hashCell(cx, cz)]; i >= 0; i = this.chain[i]) {
                    if (Math.floor(this.x[i] / CELL) === cx && Math.floor(this.z[i] / CELL) === cz) {
                        visit(i);
                    }
                }
            }
        }
    }
    private remove(i: number): void {
        const last = --this.count;
        this.bucketsValid = false;
        this.isFallingKnown = false;
        this.pieces[i]?.remove();
        this.pieces[i] = this.pieces[last];
        this.pieces[last] = undefined;
        if (i !== last) {
            this.lift[i] = this.lift[last];
            this.fall[i] = this.fall[last];
            this.carried[i] = this.carried[last];
            this.x[i] = this.x[last];
            this.y[i] = this.y[last];
            this.z[i] = this.z[last];
            this.vx[i] = this.vx[last];
            this.vy[i] = this.vy[last];
            this.vz[i] = this.vz[last];
            this.turn[i] = this.turn[last];
            this.spin[i] = this.spin[last];
            this.tumble[i] = this.tumble[last];
            this.tumbleSpeed[i] = this.tumbleSpeed[last];
            this.age[i] = this.age[last];
            this.since[i] = this.since[last];
            this.clock[i] = this.clock[last];
            this.state[i] = this.state[last];
            this.contacts[i] = this.contacts[last];
            this.variant[i] = this.variant[last];
            this.palette[i] = this.palette[last];
            this.inside[i] = this.inside[last];
            this.sunk[i] = this.sunk[last];
            this.pause[i] = this.pause[last];
            this.types[i] = this.types[last];
            this.seen[i] = this.seen[last];
            this.lookedX[i] = this.lookedX[last];
            this.lookedZ[i] = this.lookedZ[last];
            this.lookedTile[i] = this.lookedTile[last];
            this.reach[i] = this.reach[last];
            this.felt.copyWithin(i * Felt.Count, last * Felt.Count, (last + 1) * Felt.Count);
            this.shown.copyWithin(i * 3, last * 3, (last + 1) * 3);
            this.isKnown[i] = this.isKnown[last];
            this.was.copyWithin(i * WAS, last * WAS, (last + 1) * WAS);
        }
    }
}
/** How much of its speed a unit passes on to a piece. */
function getShare(mass: number, type: BodyType): number {
    return mass / (mass + type.mass);
}
function hashCell(x: number, z: number): number {
    return (Math.imul(x, 73856093) ^ Math.imul(z, 19349663)) & (BUCKETS - 1);
}
