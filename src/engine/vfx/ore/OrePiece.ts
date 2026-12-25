import * as THREE from "three";
import type { Exposure } from "@/engine/view3d/things/Cover";
import type { TakenGem } from "@/engine/view3d/ground/ore/GemStones";
import type { GemLook, LooseGems } from "@/engine/view3d/ground/ore/LooseGems";
import type { LooseStones, StoneLook } from "@/engine/view3d/ground/ore/LooseStones";
import { LooseThing, type LooseThings } from "@/engine/view3d/ground/ore/LooseThings";
import type { TakenStone } from "@/engine/view3d/ground/ore/OreStones";
import { listStoneCorners } from "@/engine/view3d/ground/ore/stoneCorners";
import type { StoneShape } from "@/engine/view3d/ground/ore/stoneShapes";
import type { ModelPlaces } from "../core/ModelPlaces";
import { LoosePiece, UP } from "../core/pieces/LoosePiece";
import { PieceShape } from "../core/pieces/PieceShape";
import type { VfxRandom } from "../core/VfxRandom";
import type { Fallen } from "../core/WeatherCover";
/** A shape counts in units of which its radius has this many: with a few of them it would be taken for a point. */
const UNITS = 16;
/** Steps of the two numbers that make a stone flat, long or leaning. What moves alike shares one measured shape. */
const KINDS = 4;
/** Width of a crystal as a share of its height, from the first of its shapes to the last one, and how high its shoulder is. */
const SLIM = [0.13, 0.33] as const;
const SHOULDER = 0.7;
const DEPTH = 0.78;
const TAU = Math.PI * 2;
const stoneShapes = new WeakMap<StoneShape, (PieceShape | undefined)[]>();
const gemShapes: (PieceShape | undefined)[] = [];
const across = new THREE.Vector3(), other = new THREE.Vector3(), axis = new THREE.Vector3(), turned = new THREE.Matrix4();
/** A stone or a crystal of ore that has come loose. It looks exactly as it did in the field, because the same shader draws it. */
export class OrePiece<Look> extends LoosePiece {
    private readonly thing: LooseThing<Look>;
    /**
     * @param list Draws it
     * @param size World units per unit of its shape
     * @param first How its shape was turned when it stood in the field, that is what the shader has as not turned at all
     */
    private constructor(models: ModelPlaces, private readonly list: LooseThings<Look>, look: Look, shape: PieceShape, size: number, random: VfxRandom, cover?: Fallen,
        private readonly first = new THREE.Quaternion()) {
        super(models, undefined, { size, rust: 0, isExact: true, cover }, undefined, random, shape);
        this.thing = new LooseThing(look);
    }
    static makeStone(models: ModelPlaces, list: LooseStones, look: StoneLook, random: VfxRandom, cover?: Fallen): OrePiece<StoneLook> {
        return new OrePiece(models, list, look, findStoneShape(list.shape, look.dice), look.radius / UNITS, random, cover);
    }
    static makeGem(models: ModelPlaces, list: LooseGems, look: GemLook, random: VfxRandom, cover?: Fallen): OrePiece<GemLook> {
        // The same axes as in the shader.
        axis.set(look.leanX, 1, look.leanZ).normalize();
        across.crossVectors(axis, other.set(Math.cos(look.seed * TAU), 0.01, Math.sin(look.seed * TAU))).normalize();
        other.crossVectors(across, axis);
        const piece = new OrePiece(models, list, look, findGemShape(look), look.height / UNITS, random, cover, new THREE.Quaternion().setFromRotationMatrix(turned.makeBasis(across, axis, other)));
        piece.first.invert();
        return piece;
    }
    /** Goes on with what lay in the field, from there and turned like that. */
    static takeStone(models: ModelPlaces, list: LooseStones, taken: TakenStone, random: VfxRandom, cover: Fallen): OrePiece<StoneLook> {
        const piece = OrePiece.makeStone(models, list, taken, random, cover);
        piece.stand(taken.x, taken.y, taken.z, taken.angle, UP);
        return piece;
    }
    static takeGem(models: ModelPlaces, list: LooseGems, taken: TakenGem, random: VfxRandom, cover: Fallen): OrePiece<GemLook> {
        const piece = OrePiece.makeGem(models, list, taken, random, cover);
        piece.pose(axis.set(taken.x, taken.y, taken.z), piece.first.clone().invert());
        return piece;
    }
    override show(x: number, y: number, z: number, turn: THREE.Quaternion = this.tumbler.turn): void {
        const { models, list, thing, tumbler: { shape: { centre }, scale } } = this;
        this.place.set(x, y, z);
        if (this.version !== models.version) {
            this.version = models.version;
            this.cover = this.beginCover();
            this.dress();
        }
        if (list.add(thing)) {
            thing.turn.copy(turn).multiply(this.first);
            thing.place.copy(centre).multiplyScalar(-scale).applyQuaternion(turn);
            thing.place.x += x;
            thing.place.y += y;
            thing.place.z += z;
        }
    }
    override raise(way: number): void {
        this.place.y += way;
        this.thing.place.y += way;
        this.list.change();
    }
    override expose(dt: number, exposure?: Exposure): void {
        if (this.cover) {
            this.cover.update(dt, exposure);
            this.dress();
        }
    }
    override remove(): void {
        this.list.remove(this.thing);
        this.version = -1;
    }
    /** Tells the shader what the weather has left on it. */
    private dress(): void {
        const { thing, cover } = this, snow = Math.min(1, cover?.snow ?? 0), dust = cover?.dust ?? 0;
        if (snow !== thing.snow || dust !== thing.dust) {
            thing.snow = snow;
            thing.dust = dust;
            if (thing.slot >= 0) {
                this.list.change();
            }
        }
    }
}
/** Small differences of the corners do not matter to the way it rolls, and measuring takes a while. */
function findStoneShape(shape: StoneShape, dice: Readonly<ArrayLike<number>>): PieceShape {
    let known = stoneShapes.get(shape);
    if (!known) {
        stoneShapes.set(shape, (known = new Array(KINDS * KINDS)));
    }
    const flat = Math.floor((dice[1] / 256) * KINDS), long = Math.floor((dice[2] / 256) * KINDS), index = flat * KINDS + long;
    const middle = (step: number) => Math.floor(((step + 0.5) / KINDS) * 255);
    return (known[index] ??= new PieceShape(listStoneCorners(shape, [index * 13 + 7, middle(flat), middle(long)]).map((value) => value * UNITS)));
}
/** A crystal in its own directions: six sides around the upright axis, a shoulder and a tip. Its foot is where it broke off. */
function findGemShape({ height, radius }: GemLook): PieceShape {
    const step = Math.min(KINDS - 1, Math.max(0, Math.floor(((radius / height - SLIM[0]) / (SLIM[1] - SLIM[0])) * KINDS)));
    return (gemShapes[step] ??= measureGem(SLIM[0] + ((step + 0.5) / KINDS) * (SLIM[1] - SLIM[0])));
}
function measureGem(slim: number): PieceShape {
    const at = (i: number, y: number, wide: number) => [Math.cos((i / 6) * TAU) * wide * slim, y, -Math.sin((i / 6) * TAU) * wide * slim * DEPTH], corners: number[] = [];
    const foot = -0.16, tip = [0, 1, 0], bottom = [0, foot, 0];
    for (let i = 0; i < 6; i++) {
        const low = at(i, foot, 0.9), next = at(i + 1, foot, 0.9), high = at(i, SHOULDER, 1), nextHigh = at(i + 1, SHOULDER, 1);
        corners.push(...low, ...next, ...high, ...next, ...nextHigh, ...high, ...high, ...nextHigh, ...tip, ...bottom, ...next, ...low);
    }
    return new PieceShape(corners.map((value) => value * UNITS));
}
