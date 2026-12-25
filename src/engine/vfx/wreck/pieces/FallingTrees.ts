import * as THREE from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import { GRAVITY } from "@/engine/view3d/things/proportions";
import { LoosePiece } from "../../core/pieces/LoosePiece";
import { PIXEL_RISE, type SpriteBatch } from "../../core/SpriteBatch";
import type { VfxContext } from "../../core/VfxContext";
import type { HitMark } from "../../hits/HitState";
import type { TreeArt } from "../art/treeArt";
import type { Point } from "../match/matchTypes";
import { cutTree, type CutTree } from "../skin/cutTree";
import type { PieceGroup } from "./LargePieces";
import { liftOverMap } from "./motion";
import { findRest, LYING, tipOver, Toppling } from "./Toppling";
import { TreePose } from "./TreePose";
const MAX_TREES = 24;
const MARK_SECONDS = 80;
/** Share of its speed with which the crown of a model throws it back. */
const SPRING = 0.16;
/** From the foot to the place where the crown hits the ground, as a share of the length. */
const CROWN = 0.7;
/** Rise of the rubble on which a tree comes to lie that went over the edge of a cliff. */
const RUBBLE = -0.4;
export interface TreeFallOptions {
    art: TreeArt;
    row: number;
    /** The model that stood there in the 3D view. */
    figure?: Figure;
    /** Height at which it breaks, in the units of its model, left out for its foot. */
    struckAt?: number;
    /** Traces of the hits on it. */
    scars?: readonly HitMark[];
    /** Foot of the trunk. */
    x: number;
    y: number;
    z: number;
    /** Unit vector along the ground, the way it falls. */
    dirX: number;
    dirZ: number;
    /** Speed it starts to turn over with, radians per second. */
    push: number;
    /** The ground below it breaks away. */
    isTorn?: boolean;
    /** Called with the place where its crown hits the ground. */
    onLanded(x: number, y: number, z: number): void;
}
/** What falls in the 3D view. */
interface Trunk {
    piece: LoosePiece;
    figure: Figure;
    tree: CutTree;
}
interface Fall extends TreeFallOptions {
    motion: Toppling;
    trunk?: Trunk;
    /** World units by which its foot has gone down, and how fast it does. */
    sunk: number;
    sinking: number;
}
const place = new THREE.Vector3(), turn = new THREE.Quaternion();
/** Trees and poles that tip over around their foot. */
export class FallingTrees implements PieceGroup {
    private falls: Fall[] = [];
    private pose = new TreePose();
    private point: Point = { x: 0, y: 0, z: 0 };
    constructor(private ctx: VfxContext) { }
    get count(): number {
        return this.falls.length;
    }
    /** @returns Seconds until it hits the ground, 0 if there are too many of them */
    fell(options: TreeFallOptions): number {
        if (this.falls.length < MAX_TREES) {
            const { art, push, figure } = options, trunk = figure && this.saw(figure, options);
            const motion = trunk ? new Toppling(trunk.tree.height * trunk.figure.scale, push, findRest(trunk.tree, options.isTorn ? RUBBLE : this.findSlope(options, trunk)), SPRING)
                : new Toppling(art.height * PIXEL_RISE, push);
            this.falls.push({ ...options, motion, trunk, sunk: 0, sinking: 0 });
            return motion.secondsLeft;
        }
        return 0;
    }
    update(dt: number): void {
        for (let i = this.falls.length - 1; i >= 0; i--) {
            const fall = this.falls[i], { motion, trunk } = fall;
            const isDown = motion.update(dt);
            fall.isTorn && this.sink(fall, dt);
            if (trunk) {
                this.move(fall, trunk);
            }
            if (isDown) {
                const reach = (trunk ? trunk.tree.height * trunk.figure.scale : fall.art.height * PIXEL_RISE) * CROWN;
                const x = fall.x + fall.dirX * reach, z = fall.z + fall.dirZ * reach;
                fall.onLanded(x, trunk ? this.ctx.ground.floorY(x, z, fall.y) : fall.y, z);
            }
            if (motion.isAtRest && !fall.sinking) {
                this.falls.splice(i, 1);
                this.leave(fall);
            }
        }
    }
    draw(batch: SpriteBatch): void {
        for (const fall of this.falls) {
            if (fall.trunk && this.ctx.models.isShown) {
                continue;
            }
            const { x, y, z } = this.place(fall);
            batch.add(fall.art.image, 0, fall.row, x, y, z, 1, this.pose.rotation, 1, this.ctx.light.tintAt(fall.x, fall.z),
                fall.art.image.h[0] * 0.5 * Math.cos(fall.motion.lean) + 3 + liftOverMap(this.ctx.ground, x, y, z), 0, 1, this.pose.squash);
        }
    }
    /** Its foot falls with the ground that held it, but not faster than anything else. */
    private sink(fall: Fall, dt: number): void {
        const floor = this.ctx.ground.groundY(fall.x, fall.z);
        fall.sinking = fall.y > floor + 1 ? fall.sinking + GRAVITY * dt : 0;
        const down = Math.min(fall.sinking * dt, Math.max(0, fall.y - floor));
        fall.y -= down;
        fall.sunk += down;
    }
    /** Cuts the model of a tree above its roots, or where it was hit. */
    private saw(figure: Figure, { struckAt, scars }: TreeFallOptions): Trunk | undefined {
        const { models, random } = this.ctx, tree = cutTree(figure.model, struckAt), { scale, rust, soot } = figure;
        const piece = LoosePiece.create(models, { model: tree.model, state: "top", size: scale, rust, soot, isExact: true, cover: figure, scars }, random);
        return piece && { piece, figure, tree };
    }
    /** Of the ground on which it will lie, upwards. */
    private findSlope({ x, y, z, dirX, dirZ }: TreeFallOptions, { tree: { crown }, figure: { scale } }: Trunk): number {
        const reach = Math.max(1, crown.height * scale);
        return (this.ctx.ground.floorY(x + dirX * reach, z + dirZ * reach, y) - y) / reach;
    }
    private move({ dirX, dirZ, sunk, motion: { lean } }: Fall, { piece, figure, tree }: Trunk): void {
        tipOver(figure, tree, figure.scale, dirX, dirZ, lean, place, turn);
        place.y -= sunk;
        piece.pose(place, turn);
    }
    /** It lies there for a while. */
    private leave(fall: Fall): void {
        const { decals, models } = this.ctx, { art: { image }, row, trunk } = fall;
        const { x, y, z } = trunk && models.isShown ? trunk.piece.place : this.place(fall);
        decals.add({
            sprite: image, image: 0, palette: row, x, y, z, rotation: this.pose.rotation, squashY: this.pose.squash, seconds: MARK_SECONDS,
            piece: models.isShown ? trunk?.piece : undefined, isSunk: true,
        });
    }
    /** Where the middle of the picture is. Sets the pose as well. */
    private place({ art, x, y, z, dirX, dirZ, motion: { lean } }: Fall): Point {
        this.pose.set(dirX, dirZ, lean);
        // It turns over the stump and slides off it.
        const point = this.pose.place(art.centerX, -art.centerY - art.breaksAt, this.point);
        point.x += x;
        point.y += y + art.breaksAt * PIXEL_RISE * Math.max(0, 1 - lean / LYING);
        point.z += z;
        return point;
    }
}
