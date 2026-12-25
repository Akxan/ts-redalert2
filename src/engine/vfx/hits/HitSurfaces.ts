import type { Figure } from "@/engine/view3d/model/Figure";
import { EventType } from "@/game/event/EventType";
import { BuildStatus } from "@/game/gameobject/Building";
import { getWorldPlace } from "../core/drawnPlace";
import type { GroundModel } from "../core/GroundModel";
import type { ModelPlaces } from "../core/ModelPlaces";
import { VfxRandom } from "../core/VfxRandom";
import type { VfxWorld } from "../core/VfxContext";
import { describeFootprint, describeSmallThing, getFabric } from "../wreck/match/describe";
import { HullFrame, type DrawnHull } from "./hull/HullFrame";
import type { Aim, HullModel } from "./hull/HullModel";
import { HullModels } from "./hull/HullModels";
import { Part, type SurfacePoint } from "./HitState";
import type { HitTarget } from "./matchTypes";
import { ModelTargets, type Build } from "./model/ModelTargets";
import type { WallModel } from "./wall/WallModel";
import { WallModels } from "./wall/WallModels";
const RADIANS = Math.PI / 180;
/** How steeply shots come down: direct ones a little. */
const FALL = -0.18;
const STEEP_FALL = -0.95;
/** How far splinters of a shot land from the place where it hits, 1 = anywhere on the target. */
const SPLINTER_SPREAD = 0.45;
/** What `HitSurfaces.find` needs to know about a shot. */
export interface Way {
    /** Along the ground, a unit vector. */
    readonly dx: number;
    readonly dz: number;
    readonly fromAbove: boolean;
    /** What was fired, if anybody has seen where it hits, see `HitSurfaces.remember`. */
    readonly shot?: object;
}
interface Point {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}
export interface Struck {
    /** In the space of the target. */
    readonly point: SurfacePoint;
    /** The same place in the world, and the direction out of the surface. */
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly outX: number;
    readonly outY: number;
    readonly outZ: number;
}
/** An entity in the scene that shows a unit. */
interface Drawn extends DrawnHull {
    lastDirection?: number;
    lastTurretFacing?: number;
}
/** Finds the place on a unit or building that a shot hits, so that flash, sparks and mark are in one place. */
export class HitSurfaces {
    private world?: VfxWorld;
    private hulls?: HullModels;
    private walls?: WallModels;
    private models?: ModelTargets;
    private frame = new HullFrame();
    private places = new WeakMap<object, Point>();
    connect(world: VfxWorld, models: ModelPlaces): void {
        if (!this.world) {
            const targets = new ModelTargets(models);
            this.world = world;
            this.hulls = new HullModels(world);
            this.walls = new WallModels(world);
            this.models = targets;
            world.on(EventType.ObjectDestroy, ({ target }: { target: object }) => targets.keep(target));
        }
    }
    /** Call it once per frame. */
    update(seconds: number): void {
        this.hulls?.update(seconds);
    }
    getHull(unit: HitTarget): HullModel | undefined {
        return this.hulls?.find(unit);
    }
    /** Colours of a unit as 0xRRGGBB for every number of its palette. */
    getPaint(unit: HitTarget): ArrayLike<number> | undefined {
        return this.hulls?.getPaint(unit);
    }
    getWall(building: HitTarget): WallModel | undefined {
        return this.walls?.find(building);
    }
    /** The model of the 3D view that shows a target. Undefined for everything that is shown as a picture. */
    getFigure(target: object): Figure | undefined {
        return this.models?.find(target);
    }
    /**
     * Where a shot goes into the model of a building.
     * @param way Places it has passed, the latest one last
     * @returns The place in the world, undefined if it touches nothing of the model
     */
    enter(building: object, way: readonly Point[], end: Point): Point | undefined {
        const figure = this.getFigure(building), struck = figure && this.models!.enter(figure, way, end);
        return struck && { x: struck.x, y: struck.y, z: struck.z };
    }
    getDrawn(target: HitTarget): any {
        return this.world?.renderableManager.getRenderableByGameObject(target);
    }
    /** Where a place above the feet of a unit is: in a crater, leaning, on its way from tick to tick. */
    getSpot(unit: HitTarget, height: number, ground: GroundModel): Point {
        return getWorldPlace(this.world ?? {}, ground, unit, height);
    }
    /** False while a tank poses as a tree and while a building goes up or is taken down: the scene shows something else then. */
    isShown(target: HitTarget): boolean {
        return target.isBuilding() ? (target.buildStatus ?? BuildStatus.Ready) === BuildStatus.Ready
            : (this.getDrawn(target) as Drawn | undefined)?.mainObj?.visible !== false;
    }
    /** From now on the marks of a shot are at the place in the world where it is seen to hit. */
    remember(shot: object, { x, y, z }: Point): void {
        this.places.set(shot, { x, y, z });
    }
    getPlace(shot: object | undefined): Point | undefined {
        return shot && this.places.get(shot);
    }
    /**
     * @param index Tells apart the places that one shot hits
     * @param step World units between them if they lie in a row
     */
    find(target: HitTarget, way: Way, index: number = 0, step: number = 0): Struck | undefined {
        const seed = ((target.id ?? 0) * 7919 + (this.world?.game.currentTick ?? 0)) * 131 + Math.round(way.dx * 40) * 17;
        const random = new VfxRandom(seed + (step ? 0 : index * 977));
        const place = this.getPlace(way.shot);
        const spread = place ? (index && !step ? SPLINTER_SPREAD : 0) : 1;
        const figure = this.getFigure(target);
        if (figure) {
            return this.models!.strike(figure, getDirection(way), { place, spread, shift: index * step }, random, getBuild(target));
        }
        const point = target.isBuilding() ? this.strikeWall(target, way, random, index * step, spread, place)
            : this.strikeHull(target, way, random, index * step, spread, place);
        return point && this.show(target, point);
    }
    /** Where a place on a target is right now, undefined if it is not drawn. */
    show(target: HitTarget, point: SurfacePoint): Struck | undefined {
        const { nx, ny, nz } = point;
        const figure = this.getFigure(target);
        if (figure) {
            return this.models!.show(figure, point);
        }
        if (target.isBuilding()) {
            const { x, y, z } = describeFootprint(target);
            return { point, x: x + point.x, y: y + point.y, z: z + point.z, outX: nx, outY: ny, outZ: nz };
        }
        const { frame } = this;
        if (!frame.read(this.getDrawn(target) as Drawn, point.part)) {
            return undefined;
        }
        const out = frame.turn(point, { x: 0, y: 0, z: 0 });
        return { point, ...frame.toWorld(point, { x: 0, y: 0, z: 0 }), outX: out.x, outY: out.y, outZ: out.z };
    }
    private strikeWall(target: HitTarget, way: Way, random: VfxRandom, shift: number, spread: number, place?: Point): SurfacePoint | undefined {
        const wall = this.getWall(target);
        if (!wall || !place) {
            return wall?.strike(way, random, shift);
        }
        const { x, y, z } = describeFootprint(target);
        return wall.strikeAt({ x: place.x - x, y: place.y - y, z: place.z - z }, random, shift, spread);
    }
    private strikeHull(target: HitTarget, way: Way, random: VfxRandom, shift: number, spread: number, place?: Point): SurfacePoint | undefined {
        const drawn = this.getDrawn(target) as Drawn | undefined;
        const model = drawn && this.getHull(target);
        if (!model || !this.frame.read(drawn, Part.Body)) {
            return undefined;
        }
        const aim: Aim = { shift, spread, at: place && this.frame.toPart(place, { x: 0, y: 0, z: 0 }) };
        const facing = drawn.lastDirection ?? target.direction ?? 0;
        const sin = Math.sin(facing * RADIANS);
        const cos = Math.cos(facing * RADIANS);
        const { x, y, z } = getDirection(way);
        const turretAngle = ((drawn.lastTurretFacing ?? facing) - facing) * RADIANS;
        return model.strike({ x: -(x * sin + z * cos), y, z: x * cos - z * sin }, turretAngle, random, aim);
    }
}
/** What a target is made of as a whole. Its model knows better what it is made of at one place. */
function getBuild(target: HitTarget): Build {
    const armor = target.rules?.armor;
    return target.isBuilding() ? { armor, fabric: getFabric(target) } : target.isOverlay() || target.isTerrain?.() ? { armor, fabric: describeSmallThing(target).fabric } : { armor };
}
/** Direction of a shot in the world, a unit vector. What comes from nowhere comes from above. */
export function getDirection({ dx, dz, fromAbove }: Way): Point {
    const fall = !dx && !dz ? -1 : fromAbove ? STEEP_FALL : FALL, level = Math.sqrt(1 - fall * fall);
    return { x: dx * level, y: fall, z: dz * level };
}
