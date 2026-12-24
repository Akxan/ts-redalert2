import * as THREE from "three";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import { EffectsQuality, type QualityProfile } from "@/performance/quality/VisualQuality";
import type { BodyType } from "../core/BodyPool";
import { LoosePiece, type PieceLook } from "../core/pieces/LoosePiece";
import type { VfxContext } from "../core/VfxContext";
import { VfxRandom } from "../core/VfxRandom";
import type { Material } from "../core/VfxSignals";
import { MarkKind, type HitMark } from "./HitState";
import type { Struck } from "./HitSurfaces";
import { isMetal, type Matter } from "./matter";
import type { MatterPieces } from "./MatterPieces";
import { createCable, createCurtains } from "./model/hangingModels";
import type { MarkPicture } from "./model/MarkPicture";
/** At the same time on the whole screen. */
const MOST: Record<EffectsQuality, number> = {
    [EffectsQuality.Auto]: 0, [EffectsQuality.Minimal]: 0, [EffectsQuality.Low]: 6, [EffectsQuality.Medium]: 16, [EffectsQuality.High]: 32, [EffectsQuality.Ultra]: 48,
};
/** World units per second squared, true to scale. */
const GRAVITY = 502;
/** Share of its swing that is lost per second, and what is left of it after a knock against the wall. */
const DAMPING = 0.9;
const REBOUND = 0.35;
/** Tangent of the angle by which something hangs from the vertical, at most. */
const WIDEST = 1.1;
/** World units per second of a storm, and how far a curtain leans in it. */
const STORM = 200;
const LEAN = 0.9;
/** World units per second squared that a hull can pull at what hangs on it: more is a jump, not a movement. */
const HARDEST_PULL = 1400;
/** Something heavier than a rag is heard when it knocks against the wall faster than this, and not again for so many seconds. */
const LOUD_KNOCK = 0.5;
const SILENCE = 3;
/** Things hang on walls, not on roofs and floors. */
const STEEPEST = 0.6;
/** World units between a wall and what hangs in front of it. */
const GAP = 2;
/** Of a chain, how much later the lower end follows. */
const LAG = 7;
/** One thing that can hang. */
interface Kind {
    /** From top to bottom. */
    readonly looks: readonly PieceLook[];
    /** How easily the wind moves it, 1 = a curtain. */
    readonly light: number;
    /** Its end is bare copper. */
    readonly isWire?: boolean;
    /** What it sounds like at the wall. */
    readonly sound?: Material;
    /** What falls to the ground when it comes off. */
    readonly falls?: BodyType;
}
type Kinds = Record<"metal" | "stone" | "wood" | "frame" | "unit", readonly Kind[]>;
interface Hanging {
    readonly target: object;
    readonly kind: Kind;
    readonly pieces: readonly LoosePiece[];
    /** How each piece hangs in still air, and from there to its middle. */
    readonly rests: readonly THREE.Quaternion[];
    readonly halves: readonly number[];
    /** Where it is fixed, and how fast that moves. */
    readonly anchor: THREE.Vector3;
    readonly speed: THREE.Vector3;
    /** Sideways per unit down, how fast that changes, and the same for the lower end of a chain. */
    x: number;
    z: number;
    vx: number;
    vz: number;
    tipX: number;
    tipZ: number;
    /** Where it ends. */
    readonly tip: THREE.Vector3;
    readonly seed: number;
    silence: number;
    /** Number of the last frame in which it was shown. */
    seen: number;
}
const down = new THREE.Vector3(0, -1, 0), way = new THREE.Vector3(), at = new THREE.Vector3(), swing = new THREE.Quaternion(), turned = new THREE.Quaternion();
/** What hangs in shreds where something was torn open, in the 3D view: cables, sheets, lumps on their steel rods, curtains. It swings in the wind, with every blow and with whatever it hangs on. */
export class Hangings {
    private readonly known = new Map<HitMark, Hanging>();
    private readonly curtains: readonly Kind[];
    private readonly made: LoadedModel[] = [];
    private readonly kinds: Kinds;
    private most = 0;
    private frame = 0;
    private time = 0;
    private readonly random = VfxRandom.fromName("hits.hanging");
    constructor(private readonly ctx: VfxContext, picture: MarkPicture, pieces: MatterPieces) {
        const cable = createCable(picture, this.random), curtains = createCurtains(picture, this.random);
        this.made.push(cable.piece, cable.end, ...curtains);
        const wire = (count: number): Kind => ({ looks: [...Array.from({ length: count }, () => ({ model: cable.piece, isExact: true, rust: 0 })), { model: cable.end, isExact: true, rust: 0 }], light: 0.25, isWire: true });
        this.curtains = curtains.map((model) => ({ looks: [{ model, isExact: true, rust: 0, soot: 0.25 }], light: 1 }));
        const sheet = (model: string, size: number): Kind => ({ looks: [{ model, size, soot: 0.35, rust: 0.4 }], light: 0.3, sound: "metal", falls: pieces.sheets });
        this.kinds = {
            metal: [sheet("PC_SHEET", 0.9), sheet("PC_SHEET_RIBBED", 0.7), wire(2), sheet("PC_SHEET", 0.6), { looks: [{ model: "PC_PIPE_BENT", size: 0.7 }], light: 0.05, sound: "metal", falls: pieces.bolts }],
            stone: [{ looks: [{ model: cable.piece, isExact: true, rust: 0.8 }, { model: "PC_CONCRETE2", size: 0.55 }], light: 0.02, sound: "stone", falls: pieces.concrete }, wire(2), { looks: [{ model: "PC_PIPE", size: 0.7 }], light: 0.05, sound: "metal", falls: pieces.bolts }, wire(3)],
            wood: [{ looks: [{ model: "PC_PLANK", size: 0.7 }], light: 0.12, sound: "wood", falls: pieces.boards }, { looks: [{ model: "PC_BOARDS", size: 0.6 }], light: 0.1, sound: "wood", falls: pieces.boards }, wire(2)],
            frame: [{ looks: [{ model: "PC_WINDOW", size: 0.8 }], light: 0.15, sound: "wood", falls: pieces.frames }],
            unit: [wire(1), sheet("PC_SHEET", 0.45), wire(1), { looks: [{ model: "PC_SHEET_RIBBED", size: 0.35 }], light: 0.2, sound: "metal", falls: pieces.sheets }],
        };
    }
    applyQuality({ tier }: QualityProfile): void {
        this.most = MOST[tier];
    }
    /** Call it once per frame, before anything is shown. */
    begin(dt: number): void {
        this.frame++;
        this.time += dt;
    }
    /** Shows what hangs at a mark. Call it with every frame in which that is seen. */
    hang(target: object, mark: HitMark, struck: Struck, dt: number, isUnit: boolean): void {
        const one = this.known.get(mark) ?? this.create(target, mark, struck, isUnit);
        if (one) {
            one.seen = this.frame;
            this.move(one, struck, dt);
        }
    }
    /** Everything that was not shown since `begin` disappears. What came off its wall falls. @param isGone Whether a mark is no longer there */
    end(isGone: (target: object, mark: HitMark) => boolean): void {
        for (const [mark, one] of this.known) {
            if (one.seen !== this.frame) {
                const { kind: { falls }, tip, vx, vz } = one;
                if (falls && isGone(one.target, mark)) {
                    this.ctx.bodies.spawn(falls, tip.x, tip.y + 10, tip.z, vx * 20, 0, vz * 20);
                }
                one.pieces.forEach((piece) => piece.remove());
                this.known.delete(mark);
            }
        }
    }
    /** A blow lets everything swing that hangs on its target. @param force 0 to 1 */
    push(target: object, dx: number, dz: number, force: number): void {
        for (const one of this.known.values()) {
            if (one.target === target) {
                one.vx += (dx + this.random.spread(0.4)) * force * 5;
                one.vz += (dz + this.random.spread(0.4)) * force * 5;
            }
        }
    }
    /** Where the thing at a mark ends, undefined if nothing hangs there. */
    findTip(mark: HitMark): Readonly<THREE.Vector3> | undefined {
        return this.known.get(mark)?.tip;
    }
    /** The same for a cable, undefined for everything else. */
    findWire(mark: HitMark): Readonly<THREE.Vector3> | undefined {
        const one = this.known.get(mark);
        return one?.kind.isWire ? one.tip : undefined;
    }
    dispose(): void {
        for (const { pieces } of this.known.values()) {
            pieces.forEach((piece) => piece.remove());
        }
        this.known.clear();
        this.made.forEach((model) => this.ctx.models.forget(model));
    }
    private choose({ kind, seed, matter = "concrete" }: HitMark, isUnit: boolean): Kind {
        const { kinds, curtains } = this, pick = (list: readonly Kind[]) => list[seed % list.length];
        return kind === MarkKind.Cloth ? pick(curtains) : isUnit ? pick(kinds.unit) : pick(findList(kinds, matter));
    }
    private create(target: object, mark: HitMark, { x, y, z, outX, outY, outZ }: Struck, isUnit: boolean): Hanging | undefined {
        const { ctx: { models, ground }, known, most } = this, across = Math.hypot(outX, outZ);
        if (known.size >= most || Math.abs(outY) > STEEPEST) {
            return undefined;
        }
        const kind = this.choose(mark, isUnit), random = new VfxRandom(mark.seed), pieces: LoosePiece[] = [], rests: THREE.Quaternion[] = [], halves: number[] = [], high = y - ground.groundY(x, z);
        let long = 0;
        for (const look of kind.looks) {
            const piece = LoosePiece.create(models, look, random);
            // Its model is on its way.
            if (!piece) {
                return undefined;
            }
            const { shape: { half }, scale } = piece.tumbler, reach = Math.max(half.x, half.y, half.z) * scale;
            // Nothing hangs down into the ground.
            if (long && long + reach * 2 > high) {
                break;
            }
            long += reach * 2;
            pieces.push(piece);
            halves.push(reach);
            rests.push(findRest(half, outX / across, outZ / across, kind.sound ? random.spread(0.4) : 0, typeof look.model !== "string"));
        }
        const one = {
            target, kind, pieces, rests, halves, anchor: new THREE.Vector3(x, y, z), speed: new THREE.Vector3(), x: outX * 0.3, z: outZ * 0.3, vx: random.spread(1.5), vz: random.spread(1.5), tipX: 0, tipZ: 0,
            tip: new THREE.Vector3(x, y - long, z), seed: mark.seed % 97, silence: 1, seen: 0,
        };
        known.set(mark, one);
        return one;
    }
    private move(one: Hanging, { x, y, z, outX, outZ }: Struck, dt: number): void {
        const { ctx: { wind }, time } = this, { anchor, speed, pieces, halves, rests, kind: { light }, seed } = one;
        const long = halves.reduce((sum, half) => sum + half * 2, 0), stiff = GRAVITY / long, across = Math.hypot(outX, outZ) || 1, nx = outX / across, nz = outZ / across;
        if (dt > 0) {
            const step = Math.min(dt, 0.05), vx = (x - anchor.x) / dt, vz = (z - anchor.z) / dt, gust = light * LEAN * stiff / STORM * (0.62 + 0.38 * Math.sin(time * 1.3 + seed) * Math.sin(time * 2.9 + seed * 3) + 0.2 * Math.sin(time * 5.3 + seed * 7));
            const pullX = limit((vx - speed.x) / dt, HARDEST_PULL) / long, pullZ = limit((vz - speed.z) / dt, HARDEST_PULL) / long, less = Math.exp(-DAMPING * step);
            speed.set(vx, 0, vz);
            one.vx = (one.vx + (wind.x * gust - pullX - one.x * stiff) * step) * less;
            one.vz = (one.vz + (wind.z * gust - pullZ - one.z * stiff) * step) * less;
            one.x = limit(one.x + one.vx * step, WIDEST);
            one.z = limit(one.z + one.vz * step, WIDEST);
            this.knock(one, nx, nz, step);
            const follow = 1 - Math.exp(-LAG * step);
            one.tipX += (one.x * 1.5 - one.tipX) * follow;
            one.tipZ += (one.z * 1.5 - one.tipZ) * follow;
        }
        anchor.set(x, y, z);
        at.set(x + nx * GAP, y, z + nz * GAP);
        pieces.forEach((piece, i) => {
            const share = pieces.length > 1 ? i / (pieces.length - 1) : 0;
            way.set(one.x + (one.tipX - one.x) * share, -1, one.z + (one.tipZ - one.z) * share).normalize();
            turned.multiplyQuaternions(swing.setFromUnitVectors(down, way), rests[i]);
            piece.tumbler.turn.copy(turned);
            at.addScaledVector(way, halves[i]);
            piece.show(at.x, at.y, at.z);
            at.addScaledVector(way, halves[i]);
        });
        one.tip.copy(at);
    }
    /** The wall is in the way on one side. */
    private knock(one: Hanging, nx: number, nz: number, dt: number): void {
        const { signals, ground } = this.ctx, into = one.x * nx + one.z * nz, fast = one.vx * nx + one.vz * nz, { sound } = one.kind, { tip } = one;
        one.silence -= dt;
        if (into >= 0) {
            return;
        }
        one.x -= nx * into;
        one.z -= nz * into;
        if (fast < 0) {
            one.vx -= nx * fast * (1 + REBOUND);
            one.vz -= nz * fast * (1 + REBOUND);
        }
        if (sound && -fast > LOUD_KNOCK && one.silence <= 0) {
            one.silence = SILENCE * this.random.range(0.6, 1.6);
            signals.clatter.emit({ x: tip.x, y: tip.y, z: tip.z, speed: 60 + 60 * Math.min(1, -fast), material: sound, surface: ground.surfaceAt(tip.x, tip.z, tip.y) });
        }
    }
}
function findList(kinds: Kinds, matter: Matter): readonly Kind[] {
    return isMetal(matter) ? kinds.metal : matter === "wood" ? kinds.wood : matter === "glass" ? kinds.frame : kinds.stone;
}
/** Turns a piece so that its longest side points down and its flat one to the wall. @param askew Radians, it hangs from one corner only @param isHung It was built hanging already */
function findRest(half: Readonly<THREE.Vector3>, nx: number, nz: number, askew: number, isHung: boolean): THREE.Quaternion {
    const sizes = [half.x, half.y, half.z], order = [0, 1, 2].sort((a, b) => sizes[b] - sizes[a]), [long, , thin] = isHung ? [1, 0, 2] : order, axes = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    axes[long].set(0, isHung ? 1 : -1, 0);
    axes[thin].set(nx, 0, nz);
    const middle = 3 - long - thin;
    axes[middle].crossVectors(axes[(middle + 1) % 3], axes[(middle + 2) % 3]);
    const rest = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(axes[0], axes[1], axes[2]));
    return rest.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(nx, 0, nz), askew));
}
function limit(value: number, most: number): number {
    return Math.min(most, Math.max(-most, value));
}
