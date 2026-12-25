import * as THREE from "three";
import { WATER_DROP } from "@/engine/view3d/ground/waterShader";
import type { BodyType } from "../core/BodyPool";
import { Film, type Floater } from "../core/OpenWater";
import { Footing } from "../core/pieces/Footing";
import { UP, type LoosePiece } from "../core/pieces/LoosePiece";
import { BatchMode, PIXEL_RISE, SpriteBatch, SpriteFlag } from "../core/SpriteBatch";
import type { SpriteRef } from "../core/SpriteBank";
import type { VfxContext } from "../core/VfxContext";
import { getSeaRow } from "../wreck/sprites/seaSprites";
import { Bank, type Coastline } from "./Coastline";
import { FLOTSAM_VIEWS, type FlotsamKind } from "./flotsamArt";
import type { SeaFlow, Way } from "./SeaFlow";
import type { Slicks } from "./Slicks";
import { LINE_FRAMES, Waterlines, type Waterline } from "./Waterlines";
export enum Fate {
    Adrift = 0,
    /** Left by the waves on a beach. */
    Ashore = 1,
    Sinking = 2
}
/** Something that swims. Lengths are world units, angles radians. */
export interface Piece {
    readonly sprite: SpriteRef;
    readonly image: number;
    /** Images from all sides, 1 = the only picture is turned on the screen. */
    readonly views: number;
    readonly palette: number;
    readonly size: number;
    readonly flags: number;
    readonly isFlesh: boolean;
    readonly weight: number;
    readonly sail: number;
    /** The waves around it if it has several views, the others get usual ones. */
    readonly waterline?: Waterline;
    /** Its place in the rhythm of the waves. */
    readonly beat: number;
    x: number;
    y: number;
    z: number;
    /** What is left of the push that it got. */
    vx: number;
    vz: number;
    /** Its own way through the water: small changes that add up. */
    strayX: number;
    strayZ: number;
    turn: number;
    spin: number;
    /** How hard the air tosses it about, 0 to 1. */
    tossed: number;
    fate: Fate;
    /** Seconds since its fate changed, and until it changes again. */
    since: number;
    left: number;
    bleedIn: number;
    /** What it was as long as it flew, and which of its shapes. */
    readonly body?: BodyType;
    readonly variant: number;
    /** Its model in the 3D view. */
    solid?: LoosePiece;
}
/** After everything that lies on the ground, before the units. */
const RENDER_ORDER = -0.3;
/** Speed in world units per second and memory in seconds of the wandering. Together they say how fast things spread. */
const STRAY = 12;
const STRAY_SECONDS = 14;
/** Share of a push that is left after a second. */
const CALMING = 0.33;
/** Seconds that things swim, from the lightest to the heaviest. */
const LIGHT: readonly [number, number] = [150, 240];
const MIDDLE: readonly [number, number] = [75, 150];
const HEAVY: readonly [number, number] = [9, 30];
const FLESH: readonly [number, number] = [60, 110];
const ASHORE_SECONDS: readonly [number, number] = [55, 110];
const SINK_SECONDS = 2.4;
const FADE_SECONDS = 3;
/** A model is seen for longer on its way down, and turns over. World units that it gets below the water, besides its own height. */
const DROWN_SECONDS = 5;
const DROWN_DEPTH = 60;
const DROWN_TURN = 0.45;
/** Slope of the waves that tilt it, and how fast it follows them. */
const SWELL = 0.17;
/** How much steeper the waves get below a rotor or in a storm, how that spins it, and seconds until it lies calm again. */
const TOSSED = 2.6;
const TOSSED_SPIN = 3.4;
const TOSSED_SECONDS = 1.2;
/** Seconds between two looks at what the weather has left on the models. */
const WEATHER_SECONDS = 0.5;
const IN_WATER = { isInWater: true };
const SWELL_RATE = 4;
const SINK_SPEED = 15;
/** Things that have to make room for new ones go down within this time. */
const HURRY_SECONDS = 2;
/** World units that a wave carries something up a beach, and how far the next ones still move it. */
const SWASH: readonly [number, number] = [14, 46];
/** Share of it on ice, which ends like a wall. */
const ICE = 0.35;
const SWASH_SECONDS = 9;
const BLEED_SECONDS = 2.2;
const BLEED_LIFE = 24;
const TAU = Math.PI * 2;
const TURN_STEPS = 16 / TAU;
const LAP_FRAMES = 4;
const LAP_FPS = 3;
/** Widths in pixels up to which the small and the middle waves fit. */
const LAP_WIDTHS = [9, 18];
/** Share of its height that a thing without a waterline of its own is above the water. */
const DRAUGHT = 0.25;
const normal = new THREE.Vector3();
const across = new THREE.Vector3();
/** What swims after a ship or an animal is gone. Everything drifts on its own way, farther and farther apart. */
export class Flotsam {
    /** The oldest first. */
    readonly list: Piece[] = [];
    private order: Piece[] = [];
    private batch: SpriteBatch;
    private kinds: ReadonlyMap<string, FlotsamKind>;
    private waterlines: Waterlines;
    private water: number;
    private way: Way = { x: 0, z: 0 };
    private time = 0;
    private weathered = 0;
    private readonly footing: Footing;
    /** @param limit Pieces at once. The oldest make room */
    constructor(private ctx: VfxContext, private coast: Coastline, private flow: SeaFlow, private slicks: Slicks,
        kinds: ReadonlyMap<string, FlotsamKind>, private laps: readonly SpriteRef[], capacity: number, public limit: number) {
        this.water = getSeaRow(ctx.palette);
        this.footing = new Footing(ctx.ground, ctx.terrain);
        this.waterlines = new Waterlines(ctx.sprites);
        this.kinds = new Map([...kinds.values()].map((kind) => [kind.sprite.name, kind]));
        this.batch = new SpriteBatch(capacity * 2, ctx.sprites, ctx.palette, BatchMode.Solid, RENDER_ORDER, { depthWrite: false });
        ctx.root.add(this.batch.mesh);
    }
    /** Returns false when it is not on open water. */
    add(thing: Floater): boolean {
        const { random, ground } = this.ctx;
        if (!this.coast.isWater(thing.x, thing.z)) {
            return false;
        }
        const kind = this.kinds.get(thing.sprite.name);
        const { list } = this;
        const weight = kind?.weight ?? thing.weight;
        const views = kind ? FLOTSAM_VIEWS : thing.views ?? 1;
        const life = thing.isFlesh ? FLESH : weight > 1 ? HEAVY : weight > 0.58 ? MIDDLE : LIGHT;
        list.push({
            sprite: thing.sprite, image: kind ? 0 : thing.image, views, palette: thing.palette, size: thing.size ?? 1,
            flags: thing.flags ?? SpriteFlag.None, isFlesh: !!thing.isFlesh, weight, sail: kind?.sail ?? 0.014,
            waterline: views > 1 ? this.waterlines.find(thing.sprite) : undefined,
            beat: random.next() * TAU, x: thing.x, y: ground.mapY(thing.x, thing.z), z: thing.z, vx: thing.vx, vz: thing.vz,
            strayX: random.spread(STRAY), strayZ: random.spread(STRAY), turn: thing.turn ?? random.next() * TAU, spin: random.spread(0.7), tossed: 0,
            fate: Fate.Adrift, since: 0, left: thing.seconds ?? random.range(...life), bleedIn: thing.isFlesh && !thing.isDry ? 0.3 : Infinity,
            body: thing.body, variant: thing.body ? Math.floor(thing.image / thing.body.sprite.frames) : 0, solid: thing.solid,
        });
        for (let i = 0; i < list.length - this.limit; i++) {
            list[i].left = Math.min(list[i].left, HURRY_SECONDS);
        }
        if (list.length > this.batch.capacity / 2) {
            list.shift()!.solid?.remove();
        }
        return true;
    }
    update(dt: number): void {
        this.time += dt;
        this.weathered += dt;
        const { list } = this;
        if (this.weathered >= WEATHER_SECONDS) {
            list.forEach(({ solid, fate }) => solid?.expose(this.weathered, fate === Fate.Ashore ? undefined : IN_WATER));
            this.weathered = 0;
        }
        let kept = 0;
        for (const piece of list) {
            piece.since += dt;
            piece.left -= dt;
            if (this.live(piece, dt)) {
                list[kept++] = piece;
            }
            else {
                piece.solid?.remove();
            }
        }
        list.length = kept;
    }
    draw(): void {
        const { batch, order, ctx: { view, light, models, pieces } } = this;
        order.length = 0;
        for (const piece of this.list) {
            if (models.isShown && (piece.solid ??= piece.body && pieces.make(piece.body, piece.variant, piece.palette))) {
                this.show(piece, piece.solid);
            }
            else if (view.contains(piece.x, piece.y, piece.z, 40)) {
                order.push(piece);
            }
        }
        if (!order.length && !batch.mesh.visible) {
            return;
        }
        // They write no depth, so the nearer ones have to come later.
        order.sort((a, b) => a.x + a.z - b.x - b.z);
        batch.begin();
        for (const piece of order) {
            const { sprite, x, z, fate, since, left, flags, views } = piece;
            const tint = light.tintAt(x, z);
            const image = piece.image + (views > 1 ? mod(Math.round((piece.turn / TAU) * views), views) : 0);
            const turn = views > 1 ? 0 : Math.round(piece.turn * TURN_STEPS) / TURN_STEPS;
            const y = piece.y + (fate === Fate.Ashore ? 0 : Math.round(this.heave(piece)) * PIXEL_RISE);
            const coverage = fate === Fate.Sinking ? 1 - since / SINK_SECONDS : fate === Fate.Ashore ? Math.min(1, left / FADE_SECONDS) : 1;
            const nearer = sprite.h[image] * piece.size * 0.5 + 1;
            if (fate !== Fate.Ashore && coverage > 0.4) {
                this.drawWaves(piece, image, turn, tint, nearer);
            }
            batch.add(sprite, image, piece.palette, x, y, z, piece.size, turn, coverage, tint, nearer, flags);
        }
        batch.end();
    }
    /** An explosion on the water. Pieces are pushed away from it, those that lie on the beach stay there. */
    blast(x: number, z: number, power: number): void {
        const reach = 200 + 150 * Math.sqrt(power);
        for (const piece of this.list) {
            const dx = piece.x - x;
            const dz = piece.z - z;
            const distance = Math.hypot(dx, dz);
            if (distance < reach && piece.fate === Fate.Adrift) {
                const speed = (330 * Math.pow(power, 0.4) * (1 - distance / reach)) / (distance || 1) / (0.5 + piece.weight);
                piece.vx += dx * speed;
                piece.vz += dz * speed;
                piece.spin += this.ctx.random.spread(3);
            }
        }
    }
    /** The next body or part of one that swims around here. */
    findFlesh(x: number, z: number, reach: number): Piece | undefined {
        let nearest: Piece | undefined;
        let least = reach;
        for (const piece of this.list) {
            const distance = Math.hypot(piece.x - x, piece.z - z);
            if (piece.isFlesh && piece.fate === Fate.Adrift && distance < least) {
                nearest = piece;
                least = distance;
            }
        }
        return nearest;
    }
    clearFlesh(): void {
        const left = this.list.filter(({ isFlesh }) => !isFlesh);
        this.list.forEach(({ isFlesh, solid }) => isFlesh && solid?.remove());
        this.list.splice(0, this.list.length, ...left);
    }
    dispose(): void {
        this.list.forEach(({ solid }) => solid?.remove());
        this.ctx.root.remove(this.batch.mesh);
        this.batch.dispose();
    }
    /** Puts its model into the water as deep as it is heavy, or onto the beach. */
    private show(piece: Piece, solid: LoosePiece): void {
        const { x, y, z, fate, since, left, weight } = piece, { tumbler } = solid;
        if (fate === Fate.Ashore) {
            const { give } = this.footing.read(x, z, y);
            const lift = tumbler.reach(this.footing.normal) / this.footing.normal.y, gone = Math.max(0, 1 - left / FADE_SECONDS);
            solid.show(x, this.ctx.ground.groundY(x, z) + lift * (1 - 2 * give) - gone * gone * (2 * lift + 3), z);
            return;
        }
        const lift = tumbler.reach(UP), drowned = fate === Fate.Sinking ? (since / DROWN_SECONDS) ** 1.5 : 0;
        const draught = 0.15 + 0.65 * Math.min(1, weight);
        solid.show(x, y - WATER_DROP + this.heave(piece) * PIXEL_RISE * (1 - drowned) + lift * (1 - 2 * draught) - drowned * (2 * lift + DROWN_DEPTH), z);
    }
    /** Its flat side lies on the waves, or on the ground. */
    private turn({ x, y, z, spin, beat, tossed, solid }: Piece, fate: Fate, dt: number): void {
        if (!solid) {
            return;
        }
        const { tumbler } = solid;
        if (fate === Fate.Sinking) {
            tumbler.rotate(across.set(Math.cos(beat), 0, Math.sin(beat)), DROWN_TURN * dt);
        }
        else if (fate === Fate.Ashore) {
            tumbler.float(dt, this.footing.read(x, z, y).normal, SWELL_RATE);
        }
        else {
            const swell = (SWELL * (1 + TOSSED * tossed)) / (1 + tumbler.radius / 90);
            normal.set(Math.sin(this.time * 1.3 + beat) * swell, 1, Math.cos(this.time * 1.05 + beat * 1.7) * swell).normalize();
            tumbler.float(dt, normal, SWELL_RATE);
            tumbler.rotate(UP, spin * dt);
        }
    }
    /** They stay where they are while the thing goes up and down in front of them. */
    private drawWaves({ sprite, x, y, z, size, beat, waterline }: Piece, image: number, turn: number, tint: number, nearer: number): void {
        const { batch, water } = this;
        const step = Math.floor(this.time * LAP_FPS + beat);
        if (waterline) {
            batch.add(waterline.sprite, image * LINE_FRAMES + (step % LINE_FRAMES), water, x, y - waterline.drops[image] * size * PIXEL_RISE, z, size, 0, 0.9, tint, nearer);
            return;
        }
        const along = Math.abs(Math.cos(turn));
        const aside = Math.abs(Math.sin(turn));
        const wide = (along * sprite.w[image] + aside * sprite.h[image]) * size;
        const high = (aside * sprite.w[image] + along * sprite.h[image]) * size;
        const lap = this.laps[wide < LAP_WIDTHS[0] ? 0 : wide < LAP_WIDTHS[1] ? 1 : 2];
        batch.add(lap, step % LAP_FRAMES, water, x, y - high * DRAUGHT * PIXEL_RISE, z, 1, 0, 0.9, tint, nearer);
    }
    /** Pixels that the waves lift something at the moment. */
    private heave({ beat, weight }: Piece): number {
        return Math.sin(this.time * 1.7 + beat) * (0.95 - 0.25 * Math.min(1, weight)) + Math.sin(this.time * 0.73 + beat * 2) * 0.35;
    }
    /** Returns false when it is gone. */
    private live(piece: Piece, dt: number): boolean {
        this.turn(piece, piece.fate, dt);
        switch (piece.fate) {
            case Fate.Adrift:
                this.drift(piece, dt);
                if (piece.left <= 0) {
                    this.sink(piece);
                }
                return true;
            case Fate.Ashore:
                this.lie(piece, dt);
                return piece.left > 0;
            case Fate.Sinking:
                if (piece.solid) {
                    return piece.since < DROWN_SECONDS;
                }
                piece.y -= SINK_SPEED * dt;
                return piece.since < SINK_SECONDS;
        }
    }
    private drift(piece: Piece, dt: number): void {
        const { way, ctx: { random } } = this;
        const blown = this.flow.carry(piece.x, piece.z, piece.sail, way);
        piece.tossed = Math.max(blown, piece.tossed - dt / TOSSED_SECONDS);
        const churn = this.flow.stir(piece.x, piece.z, way);
        const forget = dt / STRAY_SECONDS;
        const nudge = STRAY * Math.sqrt(6 * forget);
        piece.strayX += random.spread(nudge) - piece.strayX * forget;
        piece.strayZ += random.spread(nudge) - piece.strayZ * forget;
        const keep = Math.pow(CALMING, dt);
        piece.vx *= keep;
        piece.vz *= keep;
        piece.spin += random.spread(0.5 + TOSSED_SPIN * piece.tossed) * Math.sqrt(dt) + (churn * dt * 2 - piece.spin * dt * 0.25);
        piece.turn += piece.spin * dt;
        const vx = piece.vx + piece.strayX + way.x;
        const vz = piece.vz + piece.strayZ + way.z;
        const x = piece.x + vx * dt;
        const z = piece.z + vz * dt;
        if (this.coast.isWater(x, z)) {
            piece.x = x;
            piece.z = z;
        }
        else {
            this.reachBank(piece, x, z, vx, vz);
        }
        if (piece.isFlesh) {
            this.bleed(piece, dt);
        }
    }
    private reachBank(piece: Piece, x: number, z: number, vx: number, vz: number): void {
        const { random, ground } = this.ctx;
        if (this.coast.bankAt(x, z) === Bank.Flat) {
            const speed = Math.hypot(vx, vz) || 1;
            const up = random.range(...SWASH) * (ground.isSnowy ? ICE : 1);
            const beachX = x + (vx / speed) * up;
            const beachZ = z + (vz / speed) * up;
            const isDry = !this.coast.isWater(beachX, beachZ) && this.coast.bankAt(beachX, beachZ) === Bank.Flat;
            piece.x = isDry ? beachX : x;
            piece.z = isDry ? beachZ : z;
            piece.y = ground.groundY(piece.x, piece.z);
            piece.vx = vx / speed;
            piece.vz = vz / speed;
            this.change(piece, Fate.Ashore, random.range(...ASHORE_SECONDS));
            return;
        }
        // Along a wall or a cliff, whichever way is open.
        if (this.coast.isWater(x, piece.z)) {
            piece.x = x;
        }
        else if (this.coast.isWater(piece.x, z)) {
            piece.z = z;
        }
        piece.vx *= -0.3;
        piece.vz *= -0.3;
        piece.strayX = -piece.strayX * random.range(0.3, 1);
        piece.strayZ = -piece.strayZ * random.range(0.3, 1);
    }
    /** The last waves still move it up and down a little. */
    private lie(piece: Piece, dt: number): void {
        if (piece.since < SWASH_SECONDS) {
            const pull = Math.cos(piece.since * 1.9) * 9 * (1 - piece.since / SWASH_SECONDS) * dt;
            piece.x += piece.vx * pull;
            piece.z += piece.vz * pull;
        }
    }
    private sink(piece: Piece): void {
        this.ctx.particles.spawn(this.ctx.kit.ripple, piece.x, piece.y, piece.z);
        this.change(piece, Fate.Sinking, SINK_SECONDS);
    }
    private bleed(piece: Piece, dt: number): void {
        piece.bleedIn -= dt;
        if (piece.bleedIn <= 0) {
            const left = 1 - piece.since / BLEED_LIFE;
            piece.bleedIn = left > 0 ? BLEED_SECONDS * (1.6 - left) : Infinity;
            this.slicks.spill(Film.Blood, piece.x, piece.z, 0.16 + 0.2 * Math.max(0, left));
        }
    }
    private change(piece: Piece, fate: Fate, seconds: number): void {
        piece.fate = fate;
        piece.since = 0;
        piece.left = seconds;
    }
}
function mod(value: number, count: number): number {
    return ((value % count) + count) % count;
}
