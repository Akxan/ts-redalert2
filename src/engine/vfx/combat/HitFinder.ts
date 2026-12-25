import { ArmorType } from "@/game/type/ArmorType";
import { moveInSight, type GroundModel } from "../core/GroundModel";
import type { VfxRandom } from "../core/VfxRandom";
import type { HitSurfaces } from "../hits/HitSurfaces";
import type { HitTarget } from "../hits/matchTypes";
import type { BuildingEntry } from "./BuildingEntry";
import { HitMaterial } from "./ImpactFx";
import type { MatchObject } from "./matchTypes";
import type { Point } from "./Shot";
import type { StandingObjects } from "./StandingObjects";
import type { RockSpot, RockTargets } from "../breach/shots/RockTargets";
export interface Hit extends Point {
    material: HitMaterial;
    /** Stands where it hit and loses leaves and splinters. */
    tree: boolean;
    /** Rock that a bullet has hit. */
    rock?: RockSpot;
}
const TILE = 256;
const WALL_STEP = 32;
const MAX_WALL_STEPS = 40;
/** Further away from the middle of a unit than this a shot has missed it. */
const DIRECT_HIT = 150;
/** Middle of the hull above the ground. */
const HULL_HEIGHT = 34;
const HULL_RADIUS = 46;
/** Direct shots at a building spread over this share of its width and its height. */
const SPREAD = 0.6;
/** World units that a direct shot is followed back. */
const DIRECT_WAY = 1600;
/** World units above the roof of a model from which something falls on it: masts and chimneys are higher than the match says. */
const HIGH_ABOVE = 900;
/** Where a shot ends in the match, and how it got there. */
export interface Flight {
    readonly at: Readonly<Point>;
    /** Direction on the map, a unit vector. */
    readonly dx: number;
    readonly dz: number;
    /** Bombs and high shells come through the roof. */
    readonly fromAbove: boolean;
    /** It only chips rock, everything else goes off there. */
    readonly isBullet?: boolean;
    readonly target?: MatchObject;
    /** Places it passed, the latest one last. Without them it came in a straight line. */
    readonly way?: readonly Readonly<Point>[];
}
/** The match lets shots end in the middle of their target. This finds the outside, where they are seen to hit. */
export class HitFinder {
    private known = new WeakMap<object, Hit>();
    /**
     * @param entry Knows the pictures of buildings, without it they are simple blocks
     * @param surfaces Knows the hulls of units and all models of the 3D view, and has to know where every shot hits
     * @param rocks Knows boulders and walls of rock
     */
    constructor(private ground: GroundModel, private random: VfxRandom, private standing: StandingObjects, private entry?: BuildingEntry,
        private surfaces?: HitSurfaces, private rocks?: RockTargets) { }
    /** Tracer, sparks and explosion of one shot have to be in the same place, so it is looked for only once. */
    findOnce(shot: object, flight: Flight): Hit {
        let hit = this.known.get(shot);
        if (!hit) {
            this.known.set(shot, (hit = this.find(flight)));
            if (hit.material !== HitMaterial.Ground) {
                this.surfaces?.remember(shot, hit);
            }
        }
        return { ...hit };
    }
    find(flight: Flight): Hit {
        const { at, dx, dz, target } = flight;
        const hit: Hit = { x: at.x, y: at.y, z: at.z, material: HitMaterial.Ground, tree: false };
        if (target && (target.isVehicle() || target.isAircraft()) && getDistance(at, target.position.worldPosition) < DIRECT_HIT) {
            hit.x -= dx * HULL_RADIUS;
            hit.y = this.ground.shownY(at.x, at.z, at.y) + HULL_HEIGHT;
            hit.z -= dz * HULL_RADIUS;
            hit.material = HitMaterial.Metal;
            const { x, y, z } = this.surfaces?.find(target as HitTarget, flight) ?? hit;
            return Object.assign(hit, { x, y, z });
        }
        for (const object of this.standing.findAt(at.x, at.z)) {
            if (object.isBuilding() || (object.isOverlay() && object.rules?.wall)) {
                this.moveToSurface(hit, flight, object);
                break;
            }
            hit.tree ||= object.isTerrain() && /^tree/i.test(object.name ?? "");
            if (object === target && !flight.fromAbove && object.isTerrain()) {
                this.moveToTrunk(hit, flight, object);
            }
        }
        if (hit.material === HitMaterial.Ground) {
            const rock = target?.isInfantry() ? undefined : this.rocks?.find(flight);
            if (rock) {
                // What explodes there digs into the ground as well.
                return { ...hit, x: rock.x, y: rock.y, z: rock.z, ...(flight.isBullet && { material: HitMaterial.Stone, rock }) };
            }
            hit.y = this.findGroundY(at);
        }
        return hit;
    }
    /** Height at which something goes off on the ground: at the bottom of a crater, on the water in it, or where its near wall hides nothing. */
    findGroundY({ x, y, z }: Readonly<Point>): number {
        const { ground } = this;
        const shown = ground.shownY(x, z, y);
        return shown === y ? y : Math.max(shown + ground.poolDepth(x, z, shown), ground.bankY(x, z));
    }
    /** Moves a place in a crater nearer, for the pictures of the game: down there the flat map would cover them. On the screen it stays the same. */
    bringNearer(place: Point): Point {
        moveInSight(place, this.ground.depthBelow(place.x, place.y, place.z));
        return place;
    }
    /**
     * Point on the outside of a building.
     * @param x Any point inside
     * @param dx Direction from there to the outside
     */
    findWall(x: number, z: number, dx: number, dz: number, target: Point): void {
        const { ground, random, standing } = this;
        const roof = standing.roofY(x, z);
        target.x = x;
        target.z = z;
        for (let i = 0; i < MAX_WALL_STEPS && standing.hasRoof(target.x, target.z); i++) {
            target.x += dx * WALL_STEP;
            target.z += dz * WALL_STEP;
        }
        const floor = ground.groundY(target.x, target.z);
        // The far side is hidden behind the building, only what is high enough shows above the roof.
        target.y = floor + Math.max(30, roof - floor) * (dx + dz > 0 ? random.range(0.25, 0.7) : random.range(0.7, 0.9));
    }
    /**
     * The same for somebody in a house who fires out of it.
     * @param dx Direction to his target
     */
    findPort(house: MatchObject, x: number, z: number, dx: number, dz: number, target: Point): void {
        this.findWall(x, z, dx, dz, target);
        const { y } = target;
        Object.assign(target, this.surfaces?.enter(house, [{ x: x + dx * DIRECT_WAY, y, z: z + dz * DIRECT_WAY }], { x, y, z }));
    }
    /** In the 3D view the trunk of a tree and the post of a sign stop what was meant for them. */
    private moveToTrunk(hit: Hit, flight: Flight, object: MatchObject): void {
        const { surfaces } = this, struck = surfaces?.getFigure(object) && surfaces.find(object as HitTarget, flight);
        if (struck) {
            const { x, y, z } = struck;
            Object.assign(hit, { x, y, z, material: HitMaterial.Wood });
        }
    }
    private moveToSurface(hit: Hit, flight: Flight, object: MatchObject): void {
        const { standing } = this;
        const { dx, dz, fromAbove } = flight;
        const roof = standing.roofY(hit.x, hit.z);
        if (!standing.hasRoof(hit.x, hit.z) || hit.y > roof + HULL_HEIGHT) {
            return;
        }
        hit.material = getWallMaterial(object);
        const entry = object.isBuilding() || this.surfaces?.getFigure(object) ? this.findEntry(flight, object, roof) : undefined;
        if (entry) {
            Object.assign(hit, entry);
        }
        else if (fromAbove) {
            hit.y = roof;
        }
        else {
            this.findWall(hit.x, hit.z, -dx, -dz, hit);
        }
    }
    private findEntry(flight: Flight, building: MatchObject, roof: number): Point | undefined {
        const { entry, surfaces } = this;
        if (surfaces?.getFigure(building)) {
            // Where it stands on nothing but the ground, that is what is hit.
            return this.follow(flight, building, roof, roof + HIGH_ABOVE, (way, end) => surfaces.enter(building, way, end)) ?? flight.at;
        }
        return entry && this.follow(flight, building, roof, roof + HULL_HEIGHT, (way, end) => entry.find(building, way, end));
    }
    /** @param enter Tells where a way goes into the building, undefined if it does not */
    private follow({ at, dx, dz, fromAbove, way }: Flight, building: MatchObject, roof: number, top: number,
        enter: (way: readonly Readonly<Point>[], end: Readonly<Point>) => Point | undefined): Point | undefined {
        const { random } = this;
        const seen = way && enter(way, at);
        if (seen || way && !fromAbove) {
            return seen;
        }
        if (fromAbove) {
            return enter([{ x: at.x, y: top, z: at.z }], at);
        }
        const { width = 1, height = 1 } = building.art?.foundation ?? {};
        const aside = random.spread((SPREAD * TILE * Math.min(width, height)) / 2);
        const x = at.x - dz * aside;
        const y = at.y + (roof - at.y) * random.range(0.1, SPREAD);
        const z = at.z + dx * aside;
        return enter([{ x: x - dx * DIRECT_WAY, y, z: z - dz * DIRECT_WAY }], { x, y, z }) ??
            enter([{ x: at.x - dx * DIRECT_WAY, y: at.y, z: at.z - dz * DIRECT_WAY }], at);
    }
}
/** The armour of most houses says wood, but only farms and huts look like it. */
function getWallMaterial({ rules = {} }: MatchObject): HitMaterial {
    const { armor, techLevel = -1, wall } = rules;
    if (armor === ArmorType.Wood && (wall || techLevel <= 0)) {
        return HitMaterial.Wood;
    }
    return armor === ArmorType.Steel && techLevel > 0 ? HitMaterial.Metal : HitMaterial.Stone;
}
function getDistance(a: Readonly<Point>, b: Readonly<Point>): number {
    return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}
