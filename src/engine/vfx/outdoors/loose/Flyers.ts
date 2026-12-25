import * as THREE from "three";
import { GRAVITY, PACE } from "@/engine/view3d/things/proportions";
import { Footing } from "../../core/pieces/Footing";
import { UP, type LoosePiece, type PieceModel } from "../../core/pieces/LoosePiece";
import { SpriteFlag } from "../../core/SpriteBatch";
import type { SpriteRef } from "../../core/SpriteBank";
import type { VfxContext } from "../../core/VfxContext";
import type { Material } from "../../core/VfxSignals";
import type { Point } from "../../life/Facade";
import { floorBelow, hitsWall, snapTurn } from "../../wreck/pieces/motion";
import type { LocalAir } from "../LocalAir";
import type { OutdoorsStage } from "../OutdoorsStage";
/** How a loose thing behaves in the air. */
export interface LooseKind {
    readonly sprite: SpriteRef;
    /** In the 3D view, one for each variant of the picture. Fewer of them repeat. */
    readonly models?: readonly PieceModel[];
    /** World units per second at which it sinks in still air: the lighter and the larger, the slower. */
    readonly sink: number;
    /** How much of the pressure of the air lifts it while it turns over. */
    readonly lift: number;
    /** Turns over per second at most. */
    readonly tumble: number;
    /** Speed of the air that takes it along again when it lies on the ground. */
    readonly hold: number;
    readonly bounce: number;
    /** What it sounds like. Undefined for soft things. */
    readonly material?: Material;
    /** Pixels, for the shadow below it. None without a number. */
    readonly shadow?: number;
    /** Seconds it is seen. */
    readonly seconds: readonly [number, number];
}
interface Flyer extends Point {
    kind: LooseKind;
    piece?: LoosePiece;
    variant: number;
    vx: number;
    vy: number;
    vz: number;
    /** Half turns around its long axis. */
    turn: number;
    pace: number;
    lean: number;
    leanPace: number;
    age: number;
    /** Seconds until it breaks away. It shakes until then. */
    wait: number;
    left: number;
    flights: number;
    isLying: boolean;
}
/** Pieces at once by quality level from Minimal to Ultra. */
const MOST = [0, 0, 22, 70, 150, 230];
/** Air close to the ground is slower, up to this height. */
const LOW_AIR = 340;
const LOW_SHARE = 0.45;
/** How strongly the air moves up and down, as a share of its speed. */
const TURBULENCE = 0.22;
/** A piece lies down for good after so many flights. */
const MOST_FLIGHTS = 5;
const FADE_SECONDS = 1.2;
/** Height at which the shadow of a thing can no longer be seen. */
const SHADOW_HEIGHT = 900;
/** Steps of the shadow sprite, in pixels of width. */
const SHADOW_STEP = 9;
const MARGIN = 160;
/** Impacts slower than this are not heard. */
const QUIET = 140;
/** Radians that a model nods while it turns over, and how fast it lies down flat. */
const NODDING = 0.55;
const SETTLE_RATE = 11;
const LONG = new THREE.Vector3(1, 0, 0), ACROSS = new THREE.Vector3(0, 0, 1), step = new THREE.Quaternion();
/** Things that the wind has torn off: they turn over, are lifted, hit walls, clatter over the ground and lie down in the lee. */
export class Flyers {
    private readonly flyers: Flyer[] = [];
    private readonly footing: Footing;
    /** Of the view that the models belong to. */
    private version: number;
    constructor(private readonly ctx: VfxContext, private readonly air: LocalAir, private readonly stage: OutdoorsStage) {
        this.footing = new Footing(ctx.ground, ctx.terrain);
        this.version = ctx.pieces.version;
    }
    get count(): number {
        return this.flyers.length;
    }
    /** Share of the room that is taken. Small things should leave the last of it to the large ones. */
    get load(): number {
        const most = MOST[this.ctx.quality.tier];
        return most ? this.flyers.length / most : 1;
    }
    /** @param wait Seconds in which it only shakes where it is */
    launch(kind: LooseKind, { x, y, z }: Readonly<Point>, wait: number = 0, variant: number = this.ctx.random.int(0, kind.sprite.variants - 1)): void {
        const { random } = this.ctx;
        if (this.load < 1) {
            this.flyers.push({
                kind, variant, piece: this.makePiece(kind, variant), x, y, z, vx: random.spread(40), vy: PACE * random.range(20, 140), vz: random.spread(40),
                turn: random.next(), pace: random.range(0.5, 1) * kind.tumble * random.sign(), lean: random.spread(0.5), leanPace: random.spread(2.5),
                age: random.range(0, 6), wait, left: random.range(...kind.seconds), flights: 0, isLying: false,
            });
        }
    }
    update(dt: number): void {
        const { flyers, ctx: { view, pieces } } = this;
        if (this.version !== pieces.version) {
            this.version = pieces.version;
            for (const flyer of flyers) {
                flyer.piece?.remove();
                flyer.piece = this.makePiece(flyer.kind, flyer.variant);
            }
        }
        let kept = 0;
        for (const flyer of flyers) {
            if (this.move(flyer, dt) && view.contains(flyer.x, flyer.y, flyer.z, MARGIN)) {
                if (flyer.piece) {
                    this.show(flyer, flyer.piece, dt);
                }
                else {
                    this.draw(flyer);
                }
                flyers[kept++] = flyer;
            }
            else {
                flyer.piece?.remove();
            }
        }
        flyers.length = kept;
    }
    clear(): void {
        this.flyers.forEach(({ piece }) => piece?.remove());
        this.flyers.length = 0;
    }
    private makePiece({ models }: LooseKind, variant: number): LoosePiece | undefined {
        return models && this.ctx.pieces.pick([models[variant % models.length]]);
    }
    /** @returns False when it is gone */
    private move(flyer: Flyer, dt: number): boolean {
        const { air, ctx: { ground } } = this;
        const { kind, x, z } = flyer;
        flyer.age += dt;
        if (flyer.wait > 0) {
            flyer.wait -= dt;
            return true;
        }
        flyer.left -= dt;
        const wind = air.at(x, z, undefined, flyer.y);
        const speed = Math.hypot(wind.x, wind.z);
        if (flyer.isLying) {
            if (speed * LOW_SHARE < kind.hold || flyer.flights >= MOST_FLIGHTS) {
                return flyer.left > 0;
            }
            flyer.isLying = false;
            flyer.flights++;
            flyer.vy = PACE * this.ctx.random.range(90, 320);
        }
        const share = LOW_SHARE + (1 - LOW_SHARE) * Math.min(1, (flyer.y - floorBelow(ground, x, flyer.y, z)) / LOW_AIR);
        const rise = air.riseAt(x, flyer.y, z) + Math.sin(flyer.age * 2.3) * Math.sin(flyer.age * 0.9 + 1) * speed * TURBULENCE;
        const alongX = wind.x * share - flyer.vx, alongZ = wind.z * share - flyer.vz, up = rise * share - flyer.vy;
        // The drag of a plate grows with the square of the speed and holds its weight at the speed of sinking.
        const pressure = Math.hypot(alongX, up, alongZ) / kind.sink ** 2 * GRAVITY;
        const grip = 1 - Math.exp(-pressure * dt);
        flyer.vx += alongX * grip;
        flyer.vz += alongZ * grip;
        flyer.vy += up * grip - GRAVITY * dt;
        flyer.vy += Math.min(GRAVITY * 3, pressure * Math.hypot(alongX, alongZ) * kind.lift) * Math.sin(flyer.turn * Math.PI * 2) * dt;
        const pace = Math.min(1, 0.25 + Math.hypot(alongX, up, alongZ) / 700);
        flyer.turn += flyer.pace * pace * dt;
        flyer.lean += flyer.leanPace * pace * dt;
        return this.advance(flyer, dt) && flyer.left > 0;
    }
    private advance(flyer: Flyer, dt: number): boolean {
        const { ctx: { ground, random, kit, particles } } = this;
        const { kind } = flyer;
        const x = flyer.x + flyer.vx * dt, y = flyer.y + flyer.vy * dt, z = flyer.z + flyer.vz * dt;
        if (hitsWall(ground, x, y, z)) {
            this.clatter(flyer, Math.hypot(flyer.vx, flyer.vz));
            flyer.vx *= -0.2;
            flyer.vz *= -0.2;
            flyer.y = Math.max(y, ground.groundY(flyer.x, flyer.z));
            return true;
        }
        flyer.x = x;
        flyer.y = y;
        flyer.z = z;
        const floor = floorBelow(ground, x, y, z);
        if (y > floor) {
            return true;
        }
        flyer.y = floor;
        if (floor > ground.floorY(x, z, floor) + 1) {
            // Roofs are smooth: it slides on until it falls over the edge.
            flyer.vy = PACE * random.range(60, 160);
            flyer.left -= dt * 4;
            return true;
        }
        if (ground.isWater(x, z, floor)) {
            if (kind.shadow) {
                kit.splash(x, floor, z, 0.8);
            }
            else {
                particles.spawn(kit.ripple, x, floor, z, 0, 0, 0);
            }
            return false;
        }
        const impact = -flyer.vy;
        this.clatter(flyer, impact + Math.hypot(flyer.vx, flyer.vz) * 0.3);
        flyer.vx *= 0.55;
        flyer.vz *= 0.55;
        if (impact * kind.bounce > 60 * PACE) {
            flyer.vy = impact * kind.bounce * random.range(0.6, 1);
            flyer.pace *= random.range(0.6, 1.3) * random.sign();
        }
        else {
            flyer.vy = 0;
            flyer.isLying = Math.hypot(flyer.vx, flyer.vz) < 260;
        }
        return true;
    }
    private clatter({ kind: { material, shadow = 0 }, x, y, z }: Flyer, speed: number): void {
        const { signals, ground, kit, weather } = this.ctx;
        if (material && speed > QUIET) {
            const surface = ground.surfaceAt(x, z, y);
            signals.clatter.emit({ x, y, z, speed, material, surface, thing: material === "metal" ? "sheet" : material === "stone" ? "tile" : undefined });
            if (shadow > 6 && weather.wetness < 0.3 && speed > QUIET * 2) {
                kit.burst(kit.dust, 1, x, y + 6, z, 60, 40, 1, kit.surfaceRow(surface));
            }
        }
    }
    /** The model turns over around its long side while it flies, and comes to rest on a flat one. */
    private show(flyer: Flyer, piece: LoosePiece, dt: number): void {
        const { x, y, z, turn, lean, age, wait, left, isLying } = flyer, { tumbler } = piece;
        if (isLying) {
            const { normal, give } = this.footing.read(x, z, y);
            tumbler.float(dt, normal, SETTLE_RATE);
            const lift = tumbler.reach(normal) / normal.y, gone = Math.max(0, 1 - left / FADE_SECONDS);
            piece.show(x, y + lift * (1 - 2 * give) - gone * gone * (2 * lift + 2), z);
            return;
        }
        // An edge comes loose first and beats up and down.
        const flip = wait > 0 ? 0.06 + 0.06 * Math.sin(age * 31) : turn;
        tumbler.turn.setFromAxisAngle(UP as THREE.Vector3, lean + flyer.variant).multiply(step.setFromAxisAngle(LONG, flip * Math.PI * 2))
            .multiply(step.setFromAxisAngle(ACROSS, wait > 0 ? 0 : NODDING * Math.sin(age * 3.1)));
        piece.show(x, y + tumbler.reach(UP), z);
    }
    private draw({ kind: { sprite, shadow }, variant, x, y, z, turn, lean, age, wait, left, isLying }: Flyer): void {
        const { stage, ctx } = this;
        // An edge comes loose first and beats up and down.
        const beat = wait > 0 ? 0.12 + 0.12 * Math.sin(age * 31) : turn;
        const frame = isLying ? 0 : Math.floor((((beat % 1) + 1) % 1) * sprite.frames);
        stage.put(sprite, variant * sprite.frames + frame, { x, y, z }, isLying ? 2 : 6, {
            rotation: wait > 0 ? 0 : snapTurn(lean), flags: isLying ? SpriteFlag.Ground : SpriteFlag.None, coverage: Math.min(1, left / FADE_SECONDS),
        });
        const floor = shadow && !isLying && wait <= 0 ? floorBelow(ctx.ground, x, y, z) : y;
        if (y - floor > 12) {
            const { kit } = ctx;
            stage.put(kit.shadow, Math.min(kit.shadow.frames - 1, Math.floor(shadow! / SHADOW_STEP)), { x, y: floor, z }, 3, { coverage: 0.6 * (1 - (y - floor) / SHADOW_HEIGHT) });
        }
    }
}
