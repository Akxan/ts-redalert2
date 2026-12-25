import type { Terrain } from "../core/Terrain";
import { layOn, type Rest } from "../traction/resting";
import type { MotionStage } from "./MotionStage";
import { Suspension, type Springs } from "./Suspension";
/** A standing unit looks for new craters below it this often. */
const LOOK_SECONDS = 0.25;
/** Tracks climb a wall no steeper than this, in radians. */
const STEEPEST = 0.52;
/** The deepest crater, in world units. */
const DEEPEST = 184;
/** World units of a hull that the near bank of a crater may hide. */
const HIDDEN = 14;
/** Ground clearance between the axles of a truck and below the belly of a tank, in world units. */
const BELLY = 12;
/** World units a corner can come up for each unit of way. Snow and ice around a hull that stands bury it instead. */
const CLIMB = 0.8;
/** Shallower than this and a hollow holds nothing but a puddle. */
const HOLLOW = -8;
/** An air cushion sinks into a hollow of the ground below it by this share, if the ground around it is higher. */
const CUSHION = 0.45;
/** World units around a hover craft that carry its cushion, and places there at which their height is taken. */
const SKIRT = 230;
const SKIRT_PLACES = 6;
/** World units of water or snow that show. */
const SHALLOW = 4;
/** Ground below a corner that is further up or down than a ramp could lead is a cliff, no hull rests on it. */
const STEEPEST_RAMP = 0.62;
const CLIFF = 90;
/** Places below each track at which its height is taken, from the tail to the nose. */
const PLACES = 7;
const CENTRE = (PLACES - 1) / 2;
/** What carries a hull and how. */
export interface Bearing {
    /** Half the length and the width of the part that touches the ground. */
    readonly length: number;
    readonly width: number;
    readonly springs: Springs;
    /** Touches the ground only at both ends, with wheels, and not all along a track. */
    readonly hasAxles?: boolean;
    /** Water carries it. */
    readonly floats?: boolean;
    /** World units of the hull that water or snow may cover at most. In a deeper pool it stands higher than the bottom. */
    readonly draught?: number;
}
/** How a hull rests on the ground below it: ramps of the map, craters, grooves. */
export class Footing {
    /** Direction and angle the hull leans to, in radians. */
    leanX = 0;
    leanZ = 0;
    /** How far the hull is above the place where the match has it, in world units. */
    rise = 0;
    /** It stands in water, snow or ice, and how high that reaches, measured like `rise`. */
    flooded = false;
    surface = 0;
    private atX = NaN;
    private atZ = NaN;
    private atHeading = NaN;
    /** Time of the last look at the ground. Nobody asks a hull that stands in every frame. */
    private lookedAt = 0;
    private readonly suspension: Suspension;
    /** Heights of what it rests on: below the left track and the right one from the tail to the nose, and below the middle. */
    private readonly rests = new Float32Array(2 * PLACES + 1);
    private readonly line = new Float32Array(PLACES);
    private readonly lies: Rest[] = [{ height: 0, slope: 0 }, { height: 0, slope: 0 }];
    private readonly corners = new Float64Array(4);
    /** Height of the ground around a hover craft, compared to the map. */
    private around = 0;
    private readonly reach: number;
    private readonly cliff: number;
    constructor(private readonly bearing: Bearing) {
        this.reach = Math.hypot(bearing.length, bearing.width);
        this.cliff = Math.min(CLIFF, this.reach * STEEPEST_RAMP);
        this.suspension = new Suspension(bearing.springs);
    }
    /** Whether its springs have come to rest. */
    get isSettled(): boolean {
        return this.suspension.isResting;
    }
    /**
     * @param heading Direction of the nose in radians
     * @param level Height of the map from which `rise` counts
     * @param fresh Take the place at once instead of settling
     */
    follow(stage: MotionStage, x: number, z: number, heading: number, level: number, fresh: boolean): void {
        if (x !== this.atX || z !== this.atZ || heading !== this.atHeading || stage.time - this.lookedAt >= LOOK_SECONDS) {
            const way = Math.abs(x - this.atX) + Math.abs(z - this.atZ) + Math.abs(heading - this.atHeading) * this.reach;
            this.lookedAt = stage.time;
            this.atX = x;
            this.atZ = z;
            this.atHeading = heading;
            this.feel(stage, x, z, Math.sin(heading), Math.cos(heading), level, fresh || Number.isNaN(way) ? Infinity : way * CLIMB);
        }
        this.settle(stage, heading, fresh);
    }
    /** Goes over to the lean the match has, for example on a bridge. */
    release(stage: MotionStage, heading: number, leanX: number, leanZ: number, fresh: boolean): void {
        this.atX = NaN;
        this.flooded = false;
        const sin = Math.sin(heading);
        const cos = Math.cos(heading);
        const angle = Math.sqrt(leanX * leanX + leanZ * leanZ);
        const steepness = angle > 0 ? Math.tan(angle) / angle : 0;
        this.lay((leanX * sin + leanZ * cos) * steepness, (leanZ * sin - leanX * cos) * steepness, 0);
        this.settle(stage, heading, fresh);
        if (this.suspension.isResting) {
            this.leanX = leanX;
            this.leanZ = leanZ;
            this.rise = 0;
        }
    }
    /** @param along Rise per world unit towards the nose, `across` towards the right side */
    private lay(along: number, across: number, height: number): void {
        const { corners, bearing: { length, width } } = this;
        corners[0] = height + along * length - across * width;
        corners[1] = height + along * length + across * width;
        corners[2] = height - along * length - across * width;
        corners[3] = height - along * length + across * width;
    }
    private settle(stage: MotionStage, heading: number, fresh: boolean): void {
        const { suspension, corners, bearing: { length, width } } = this;
        if (fresh) {
            suspension.place(corners);
        }
        else {
            suspension.step(stage.dt, corners);
        }
        const [frontLeft, frontRight, backLeft, backRight] = suspension.at;
        const along = (frontLeft + frontRight - backLeft - backRight) / (4 * length);
        const across = (frontRight + backRight - frontLeft - backLeft) / (4 * width);
        const steepness = Math.sqrt(along * along + across * across);
        const angle = steepness > 0 ? Math.min(STEEPEST, Math.atan(steepness)) / steepness : 0;
        const sin = Math.sin(heading);
        const cos = Math.cos(heading);
        this.leanX = (along * sin - across * cos) * angle;
        this.leanZ = (along * cos + across * sin) * angle;
        this.rise = (frontLeft + frontRight + backLeft + backRight) / 4;
    }
    private feel(stage: MotionStage, x: number, z: number, sin: number, cos: number, level: number, climb: number): void {
        const { line, lies, bearing: { length, width, hasAxles, floats, draught = Infinity } } = this;
        const middle = stage.ctx.ground.mapY(x, z);
        this.flooded = false;
        this.surface = Infinity;
        if (floats) {
            this.around = getMeanLevel(stage, x, z);
        }
        // The nose points to (-sin, -cos), its right side to (cos, -sin).
        for (let side = 0; side < 2; side++) {
            const out = side ? width : -width;
            for (let place = 0; place < PLACES; place++) {
                const along = (place / CENTRE - 1) * length;
                line[place] = this.touch(stage, side * PLACES + place, x - sin * along + cos * out, z - cos * along - sin * out, middle, climb) -
                    (hasAxles && place > 0 && place < PLACES - 1 ? BELLY : 0);
            }
            layOn(line, length, lies[side]);
        }
        const [left, right] = lies;
        const ridge = this.touch(stage, 2 * PLACES, x, z, middle, climb);
        const bank = stage.ctx.ground.bankY(x, z) - middle - HIDDEN;
        const height = Math.max(-DEEPEST, (left.height + right.height) / 2, ridge - BELLY, bank, this.flooded ? this.surface - draught : -Infinity);
        this.surface += middle - level;
        this.lay((left.slope + right.slope) / 2, (right.height - left.height) / (2 * width), height + middle - level);
    }
    /** @returns Height at which a part of the hull rests, compared to the map below its middle */
    private touch(stage: MotionStage, part: number, x: number, z: number, middle: number, climb: number): number {
        const { ground, terrain } = stage.ctx;
        const step = ground.mapY(x, z) - middle;
        const relief = terrain.reliefAt(x, z);
        const base = Math.abs(step) > this.cliff ? 0 : step;
        const level = getLevel(terrain, x, z, relief);
        if (this.bearing.floats) {
            return (this.rests[part] = base + this.around + (level - this.around) * CUSHION);
        }
        const height = base + relief;
        const surface = base + level;
        // Where the ground is untouched again nothing holds it down.
        const rest = relief === 0 ? surface : Math.min(height, this.rests[part] + climb);
        this.flooded ||= surface - rest > SHALLOW;
        this.surface = Math.min(this.surface, surface);
        return (this.rests[part] = rest);
    }
}
/** @returns Height of the ground at a place, or of the water that stands there, compared to the map */
function getLevel(terrain: Terrain, x: number, z: number, relief: number): number {
    return relief < HOLLOW ? relief + Math.min(-relief, terrain.waterAt(x, z)) : relief;
}
function getMeanLevel({ ctx: { terrain } }: MotionStage, x: number, z: number): number {
    let sum = 0;
    for (let i = 0; i < SKIRT_PLACES; i++) {
        const angle = (i / SKIRT_PLACES) * Math.PI * 2;
        const atX = x + Math.cos(angle) * SKIRT;
        const atZ = z + Math.sin(angle) * SKIRT;
        sum += getLevel(terrain, atX, atZ, terrain.reliefAt(atX, atZ));
    }
    return sum / SKIRT_PLACES;
}
