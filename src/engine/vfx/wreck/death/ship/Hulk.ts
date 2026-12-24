import * as THREE from "three";
import type { VfxContext } from "../../../core/VfxContext";
import type { SkinFigures } from "../../skin/SkinFigures";
import type { Part } from "../../solid/Solid";
import type { Foundering } from "./Foundering";
import { HulkMeshes } from "./HulkMeshes";
import { breakSkin, HulkSkin } from "./HulkSkin";
import type { Bottom } from "./HullMaterial";
import type { HullShape, Slice } from "./HullShape";
/** Nothing of it is seen any more when its highest point is so deep. */
const GONE_DEPTH = 120;
const COOLING_SECONDS = 4.5;
const TAU = Math.PI * 2;
export interface HulkOptions {
    shape: HullShape;
    /** What is below the water. Nothing for things that do not swim. */
    keel?: THREE.BufferGeometry;
    bottom: Bottom;
    motion: Foundering;
    x: number;
    /** Height of the water. */
    level: number;
    z: number;
    /** See `getYaw`. */
    yaw: number;
    /** Left half or right half of a ship that broke, `x` in its own space. */
    cut?: { x: number; side: 1 | -1 };
    hole?: { x: number; y: number; z: number; radius: number };
    /** World units per second, dies out. */
    vx?: number;
    vz?: number;
    /** Radians per second. */
    turnSpeed?: number;
    soot?: number;
    heat?: number;
    /** Whether its shape is seen below the water. */
    hasDepth: boolean;
}
const matrix = new THREE.Matrix4();
const euler = new THREE.Euler();
const point = new THREE.Vector3();
/** A ship or half of one on its way down. It looks like the ship of the match that it takes over from. */
export class Hulk {
    readonly motion: Foundering;
    /** The slices of the ship that belong to this part. */
    readonly slices: readonly Slice[];
    /** Its ends in the space of the ship. */
    readonly rear: number;
    readonly front: number;
    soot: number;
    heat: number;
    x: number;
    z: number;
    yaw: number;
    readonly level: number;
    /** From the space of the ship to the world. */
    readonly place = new THREE.Matrix4();
    /** One of these shows it. */
    private readonly meshes?: HulkMeshes;
    private readonly skin?: HulkSkin;
    /** Middle of the part, around which it turns. */
    private pivot: number;
    private vx: number;
    private vz: number;
    private turnSpeed: number;
    private beat: number;
    constructor(private ctx: VfxContext, options: HulkOptions) {
        const { shape, motion, x, level, z, yaw, cut, hole, vx = 0, vz = 0, turnSpeed = 0, soot = 0, heat = 0 } = options;
        this.motion = motion;
        this.level = level;
        this.yaw = yaw;
        this.vx = vx;
        this.vz = vz;
        this.turnSpeed = turnSpeed;
        this.soot = soot;
        this.heat = heat;
        this.beat = ctx.random.next() * TAU;
        this.front = cut?.side === -1 ? cut.x : shape.front;
        this.rear = cut?.side === 1 ? cut.x : shape.rear;
        this.slices = shape.slices.filter((slice) => slice.x > this.rear && slice.x < this.front);
        this.pivot = (this.front + this.rear) / 2;
        // Of something that comes down nose first, the tail is higher.
        const ahead = Math.cos(motion.pitch) * this.pivot;
        motion.heave += Math.sin(motion.pitch) * this.pivot;
        this.x = x + Math.cos(yaw) * ahead;
        this.z = z - Math.sin(yaw) * ahead;
        if (shape.skin) {
            const { art, figure } = shape.skin, broken = cut && breakSkin(shape.skin, cut.x, ctx.random);
            const part = cut && broken ? cut.side > 0 ? broken.bow : broken.stern : art.whole;
            this.skin = part && new HulkSkin(shape.skin, part);
            if (hole) {
                this.skin?.tear(hole.x, hole.y, hole.z, hole.radius * figure.scale, ctx.random);
            }
        }
        else {
            this.meshes = new HulkMeshes(ctx, options);
        }
        this.move(0);
    }
    get isGone(): boolean {
        return this.motion.isGoingDown && this.findTop() < this.level - GONE_DEPTH;
    }
    update(dt: number): void {
        this.motion.update(dt);
        this.move(dt);
        this.heat = Math.max(0, this.heat - dt / COOLING_SECONDS);
        this.meshes?.paint(this.soot, this.heat, this.ctx.light.tintAt(this.x, this.z));
    }
    /** Shows its model in the 3D view. */
    show(figures: SkinFigures): void {
        this.skin?.show(figures, this.place, this.soot, this.heat);
    }
    /** An explosion tears a hole into it, only in the 3D view. Returns the pieces, with their places in the space of its solid. */
    tear(x: number, y: number, z: number, radius: number): Part[] {
        return this.skin?.tear(x, y, z, radius, this.ctx.random) ?? [];
    }
    /** From the space of the ship to the world, as it lies now. */
    toWorld(x: number, y: number, z: number, target: THREE.Vector3 = new THREE.Vector3()): THREE.Vector3 {
        return target.set(x, y, z).applyMatrix4(this.place);
    }
    /** Turns a direction of the world into one in the space of the ship. */
    toShip(direction: THREE.Vector3): THREE.Vector3 {
        return direction.transformDirection(matrix.copy(this.place).invert());
    }
    /** The outline of the ship at a place along its length. */
    sliceAt(x: number): Slice {
        return this.slices.reduce((best, each) => (Math.abs(each.x - x) < Math.abs(best.x - x) ? each : best));
    }
    dispose(): void {
        this.meshes?.dispose();
    }
    /** Height of its highest point. */
    private findTop(): number {
        let top = -Infinity;
        for (const { x, half, top: height } of this.slices) {
            for (const [y, z] of [[height, 0], [0, half], [0, -half], [-half * 0.6, 0]]) {
                top = Math.max(top, this.toWorld(x, y, z, point).y);
            }
        }
        return top;
    }
    private move(dt: number): void {
        const { motion, place, pivot } = this;
        const keep = Math.pow(0.45, dt);
        this.x += this.vx * dt;
        this.z += this.vz * dt;
        this.vx *= keep;
        this.vz *= keep;
        this.yaw += this.turnSpeed * dt;
        this.turnSpeed *= Math.pow(0.8, dt);
        // The sea does not hold still under it.
        const wave = Math.max(0, 1 + motion.heave / 60);
        const { age } = motion;
        const roll = motion.roll + Math.sin(age * 1.1 + this.beat) * 0.035 * wave;
        const pitch = motion.pitch + Math.sin(age * 0.8 + this.beat * 2) * 0.012 * wave;
        place.makeRotationY(this.yaw).multiply(matrix.makeRotationFromEuler(euler.set(roll, 0, pitch, "ZXY")));
        place.setPosition(this.x, this.level + motion.heave, this.z).multiply(matrix.makeTranslation(-pivot, 0, 0));
        this.meshes?.move(place);
    }
}
