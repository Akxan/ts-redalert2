import * as THREE from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import { getSurface, type ModelSpot, type ModelSurface } from "@/engine/view3d/model/ModelSurface";
import type { ModelPlaces } from "../../core/ModelPlaces";
import type { VfxRandom } from "../../core/VfxRandom";
import type { ArmorType } from "@/game/type/ArmorType";
import type { SmallFabric } from "../../wreck/death/fabric";
import { Part, type SurfacePoint } from "../HitState";
import type { Struck } from "../HitSurfaces";
import { findMatter, isLeaf } from "../matter";
import { findTrunks } from "./trunks";
interface Point {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}
/** Where shots land around the middle of a target, as shares of its half length, height and half width, and how high that middle is. */
const UNIT_SPREAD = { front: 0.62, up: 0.26, right: 0.6, middle: 0.5 };
const BUILDING_SPREAD = { front: 0.8, up: 0.34, right: 0.8, middle: 0.42 };
/** Trees and poles are hit where the guns of tanks aim, so many world units above the ground, and at their trunk: leaves stop nothing. */
const TRUNK_SPREAD = { front: 0.015, up: 0.07, right: 0.015 };
const GUN_HEIGHT = 88;
const TRUNK_SHARE = 0.42;
/** A shot that would miss the model is aimed closer to its middle, by these shares of the way. */
const CORRECTIONS = [0, 0.4, 0.75, 1];
/** Around a hit within this many world units the surface decides where sparks fly and how a mark lies. */
const UNIT_REACH = 13;
const BUILDING_REACH = 24;
/** What the rules say about the material of a target. */
export interface Build {
    readonly armor?: ArmorType;
    /** Of a structure. */
    readonly fabric?: SmallFabric;
}
/** Which part of a target a shot is aimed at. */
export interface ModelAim {
    /** Place in the world where the shot is seen to hit, left out for the middle of the target. */
    readonly place?: Point;
    /** 0 = exactly there, 1 = anywhere on the target. */
    readonly spread: number;
    /** World units beside the place that it would hit otherwise. */
    readonly shift: number;
}
/** The models of the 3D view as targets: what a shot hits on them, and where that place is while they move. */
export class ModelTargets {
    /** Models of what has just been destroyed: it is seen for another moment. */
    private readonly fallen = new WeakMap<object, Figure>();
    private readonly back = new THREE.Quaternion();
    private readonly way = new THREE.Vector3();
    private readonly at = new THREE.Vector3();
    private readonly out = new THREE.Vector3();
    constructor(private readonly models: ModelPlaces) { }
    /** Call it before the view lets go of something. */
    keep(target: object): void {
        const figure = this.models.find(target);
        if (figure) {
            this.fallen.set(target, figure);
        }
    }
    /** Undefined for whatever is shown as a picture. */
    find(target: object): Figure | undefined {
        const { models, fallen } = this, figure = models.isShown ? models.find(target) ?? fallen.get(target) : undefined;
        return figure?.isVisible ? figure : undefined;
    }
    /**
     * What a shot hits first.
     * @param way Its direction in the world, a unit vector
     */
    strike(figure: Figure, way: Point, { place, spread, shift }: ModelAim, random: VfxRandom, build: Build = {}): Struck | undefined {
        const surface = this.getSurface(figure), [min, max] = surface.bulk, { kind } = figure.model.def, isBuilding = kind === "building" || kind === "wall" || kind === "bridge";
        const trunks = findTrunks(figure.model, surface), trunk = trunks.length ? random.pick(trunks) : undefined, { front, up, right, middle } = isBuilding ? BUILDING_SPREAD : UNIT_SPREAD;
        const halfX = (max.x - min.x) / 2, height = max.y - min.y, halfZ = (max.z - min.z) / 2;
        const goal = trunk ? { ...trunk, y: Math.min(GUN_HEIGHT / figure.scale, height * TRUNK_SHARE) } : { x: min.x + halfX, y: min.y + height * middle, z: min.z + halfZ };
        const aim = place ? this.toModel(figure, place) : { ...goal };
        const { x: wayX, y: wayY, z: wayZ } = this.way.copy(way).applyQuaternion(this.back.copy(figure.turn).invert());
        aim.x += random.spread(trunk ? TRUNK_SPREAD.front : front) * spread * halfX;
        aim.y += random.spread(trunk ? TRUNK_SPREAD.up : up) * spread * height;
        aim.z += random.spread(trunk ? TRUNK_SPREAD.right : right) * spread * halfZ;
        // Across the shot, back towards the middle: a row must not leave the target.
        const across = shift / figure.scale * ((aim.x - goal.x) * wayZ - (aim.z - goal.z) * wayX > 0 ? -1 : 1);
        aim.x += wayZ * across;
        aim.z -= wayX * across;
        const far = Math.hypot(aim.x - goal.x, aim.y - goal.y, aim.z - goal.z) + Math.hypot(halfX, height, halfZ) + 1, direction = { x: wayX, y: wayY, z: wayZ };
        const matrices = getMatrices(figure);
        for (const share of CORRECTIONS) {
            const spot = surface.cast({
                x: aim.x + (goal.x - aim.x) * share - wayX * far, y: aim.y + (goal.y - aim.y) * share - wayY * far, z: aim.z + (goal.z - aim.z) * share - wayZ * far,
            }, direction, { matrices, passes: kind === "tree" ? isLeaf : undefined });
            if (spot) {
                return this.show(figure, toPoint(figure, surface.smooth(spot, direction, isBuilding ? BUILDING_REACH : UNIT_REACH, matrices), build, direction));
            }
        }
        return undefined;
    }
    /**
     * Where a shot goes into a model.
     * @param way Places it has passed, the latest one last
     * @returns Undefined if it touches nothing of it
     */
    enter(figure: Figure, way: readonly Point[], end: Point): Struck | undefined {
        const surface = this.getSurface(figure), matrices = getMatrices(figure);
        const back = this.back.copy(figure.turn).invert();
        let from = way[0] ?? end;
        for (let i = 1; i <= way.length; i++) {
            const to = way[i] ?? end, { x, y, z } = this.way.set(to.x - from.x, to.y - from.y, to.z - from.z), length = Math.hypot(x, y, z);
            const spot = length > 0 ? surface.cast(this.toModel(figure, from), this.way.divideScalar(length).applyQuaternion(back), { matrices, reach: length / figure.scale }) : undefined;
            if (spot) {
                return this.show(figure, toPoint(figure, spot, {}));
            }
            from = to;
        }
        return undefined;
    }
    /** Where a place on a model is in the world right now. */
    show(figure: Figure, point: SurfacePoint): Struck {
        const { at, out } = this, { turn, place, scale } = figure, { x, y, z, nx, ny, nz, piece } = point, matrices = getMatrices(figure);
        if (matrices && piece !== undefined) {
            const surface = this.getSurface(figure);
            surface.follow(point as ModelSpot, matrices, at);
            surface.turn(point as ModelSpot, matrices, out);
        }
        else {
            at.set(x, y, z);
            out.set(nx, ny, nz);
        }
        at.multiplyScalar(scale).applyQuaternion(turn).add(place);
        out.applyQuaternion(turn);
        return { point, x: at.x, y: at.y, z: at.z, outX: out.x, outY: out.y, outZ: out.z };
    }
    /** From the world to the space of a model. */
    private toModel({ place, turn, scale }: Figure, { x, y, z }: Point): { x: number; y: number; z: number } {
        const { at } = this;
        at.set(x - place.x, y - place.y, z - place.z).applyQuaternion(this.back.copy(turn).invert()).divideScalar(scale);
        return { x: at.x, y: at.y, z: at.z };
    }
    private getSurface({ model, state }: Figure): ModelSurface {
        return getSurface(model, state, this.models.isSimple);
    }
}
/** Undefined for a figure whose parts do not move on their own. Asking for its pose would give it one. */
function getMatrices(figure: Figure): Float32Array | undefined {
    return figure.hasOwnPose ? figure.pose.matrices : undefined;
}
/** @param way Direction of the shot in the space of the model as it stands now */
function toPoint(figure: Figure, { piece, x, y, z, nx, ny, nz, paint }: ModelSpot, { armor, fabric }: Build, way?: Point): SurfacePoint {
    const { model: { def } } = figure, { parts } = def, m = getMatrices(figure), at = piece * 12;
    let part = piece;
    while (part >= 0 && !parts[part].name.startsWith("turret")) {
        part = parts[part].parent;
    }
    return {
        part: part < 0 ? Part.Body : Part.Turret, piece, x, y, z, nx, ny, nz, matter: (paint && findMatter(def, paint, armor, fabric, ny)) || undefined, color: paint?.color,
        // The part has turned since it was built.
        way: !way ? undefined : !m ? [way.x, way.y, way.z] : [
            m[at] * way.x + m[at + 4] * way.y + m[at + 8] * way.z, m[at + 1] * way.x + m[at + 5] * way.y + m[at + 9] * way.z, m[at + 2] * way.x + m[at + 6] * way.y + m[at + 10] * way.z,
        ],
    };
}
