import * as THREE from "three";
import { Footing } from "../core/pieces/Footing";
import { UP, type LoosePiece, type PieceModel } from "../core/pieces/LoosePiece";
import type { VfxContext } from "../core/VfxContext";
import type { LitterName } from "./litterArt";
/** Blades, leaves, twigs and single planks are too thin for a line around them. */
const fine = (model: string, size = 1, snow = 0): PieceModel => ({ model, size, isFine: true, ...(snow && { cover: { snow, ice: 0, wet: 0, dust: 0 } }) });
/** What stands for the pictures of the classic view, one of them for each piece. */
const MODELS: Partial<Record<LitterName, readonly PieceModel[]>> = {
    leaf: [fine("PC_LEAF_DRY"), fine("PC_LEAF"), fine("PC_LEAF_DRY", 0.8), fine("PC_LEAF", 0.75)],
    straw: [fine("PC_SPLINTER", 0.5), fine("PC_TUFT_DRY", 0.55), fine("PC_SPLINTER", 0.38)],
    paper: [fine("PC_PAPER")],
    bag: [fine("PC_PAPER", 1.15), fine("PC_RAG", 0.6)],
    twig: [fine("PC_SPLINTER"), fine("PC_BRANCH_DRY", 0.42)],
    clump: [fine("PC_TUFT_DRY", 0.6, 0.75)],
    bush: [fine("PC_TUMBLEWEED"), fine("PC_TUMBLEWEED", 0.78)],
    plank: [fine("PC_PLANK_SHORT"), fine("PC_PLANK", 0.8), { model: "PC_BOARDS", size: 0.8 }],
    sheet: [{ model: "PC_SHEET_RIBBED", size: 0.8 }, { model: "PC_SHEET", size: 0.8 }],
};
/** Radians per second they turn over in the air when they fly fast, and how far the axis is off the line across their way. */
const TUMBLE: Partial<Record<LitterName, number>> = { leaf: 8, straw: 7, paper: 5, bag: 3.5, twig: 8, clump: 6, bush: 5, plank: 5, sheet: 4 };
const TILT = 0.7;
/** Speed in world units per second at which they turn as fast as they can. */
const FAST = 700;
/** Faster than this they would flicker while they tumble over the ground. */
const MOST_SPIN = 13;
/** How fast they lie down on a flat side, and seconds in which they come out of the grass and sink into it again. */
const SETTLE_RATE = 9;
const RISE_SECONDS = 0.5;
const SINK_SECONDS = 1;
/** A thing that the wind carries, as far as its model needs to know. */
export interface Carried {
    readonly kind: LitterName;
    readonly variant: number;
    x: number;
    /** Of its lowest point. */
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    /** A number of its own, 0 to 2 pi. */
    phase: number;
    /** Seconds since it appeared, and until it is gone. */
    shown: number;
    left: number;
    model?: LoosePiece;
}
const axis = new THREE.Vector3();
/** Angle that something with this radius turns while it moves on: rolling on the ground, faster or slower in the air. */
export function getTumble(speed: number, radius: number, most: number, isOnGround: boolean, dt: number): number {
    return Math.min(isOnGround ? speed / Math.max(radius, 1) : most * Math.min(1, speed / FAST), isOnGround ? MOST_SPIN : most) * dt;
}
/** Share of its own height that a thing is still or already below the ground. */
export function getSunk(shown: number, left: number): number {
    return Math.min(1, Math.max(0, 1 - shown / RISE_SECONDS, 1 - left / SINK_SECONDS));
}
/**
 * The litter of the 3D view: leaves, straw, paper and bushes as they are. They turn over in the air, tumble end over end
 * along the ground, and lie down flat when the gust has passed.
 */
export class LitterModels {
    private readonly footing: Footing;
    /** Of the view that the models belong to. */
    private version: number;
    constructor(private readonly ctx: VfxContext) {
        this.footing = new Footing(ctx.ground, ctx.terrain);
        this.version = ctx.pieces.version;
    }
    /** Models of another view are of no use any more. */
    refresh(things: readonly Carried[]): void {
        const { version } = this.ctx.pieces;
        if (this.version !== version) {
            this.version = version;
            things.forEach((thing) => this.drop(thing));
        }
    }
    drop(thing: Carried): void {
        thing.model?.remove();
        thing.model = undefined;
    }
    show(thing: Carried, dt: number): void {
        const { x, y, z, vx, vz, phase, kind, variant, shown, left } = thing, { ground, pieces } = this.ctx;
        const looks = MODELS[kind];
        const model = (thing.model ??= looks && pieces.pick([looks[variant % looks.length]]));
        if (!model) {
            return;
        }
        const { tumbler } = model, speed = Math.hypot(vx, vz), isOnGround = y <= ground.floorY(x, z, y) + 2;
        if (speed > 12 || !isOnGround) {
            axis.set(vz, 0, -vx);
            if (!isOnGround && kind !== "bush") {
                axis.normalize().add(UP.clone().set(Math.cos(phase * 3), Math.sin(phase * 5), Math.sin(phase * 3)).multiplyScalar(TILT));
            }
            tumbler.rotate(axis, getTumble(speed + Math.abs(thing.vy), tumbler.radius, TUMBLE[kind] ?? 5, isOnGround, dt));
            model.show(x, y + tumbler.reach(UP) * (1 - 2 * getSunk(shown, left)), z);
            return;
        }
        const { normal, give } = this.footing.read(x, z, y);
        tumbler.float(dt, normal, SETTLE_RATE);
        model.show(x, y + (tumbler.reach(normal) / normal.y) * (1 - 2 * Math.max(give, getSunk(shown, left))), z);
    }
}
