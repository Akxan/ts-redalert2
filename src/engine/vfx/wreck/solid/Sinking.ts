import type { VfxContext } from "../../core/VfxContext";
import type { GroundFires } from "../fire/GroundFires";
import type { DebrisTypes } from "../pieces/DebrisTypes";
import { VOXEL } from "../units";
import type { Piece } from "./Piece";
import { turnVector } from "./rotation";
import type { Place } from "./Solid";
/** Smaller pieces and thin ones hold no air, they are gone after the splash: pixels from the middle to the end, and voxels. */
const FLOATING_REACH = 9;
const FLOATING_VOXELS = 160;
/** Share of the speed of an impact that is left below the surface, and the most it can be. */
const DIVE_SHARE = 0.55;
const MAX_DIVE = 340;
/** How hard the water pushes it back to the depth it floats at, and how much it brakes. */
const LIFT = 9;
const DRAG = 2.4;
const DRIFT_DRAG = 1.5;
/** Radians per second at which one end goes down first. */
const MIN_LIST = 0.28;
const MAX_LIST = 0.62;
/** Seconds until a piece that has just hit the water is full of it. */
const MIN_SECONDS = 2.2;
const MAX_SECONDS = 4.4;
/** A fire goes on for so long above the surface. */
const BURN_SECONDS = 2.6;
/** Share of its heat that a piece keeps in a second. */
const QUENCHING = 0.12;
const HOT = 40;
const BOTTOMLESS = () => -Infinity;
/** The way of a large piece under the water. */
export interface Descent {
    /** Height of the surface. */
    level: number;
    /** World units below the surface at which its middle floats, and how much they grow per second. */
    depth: number;
    speed: number;
    /** Turns it until one end is down. */
    listX: number;
    listZ: number;
}
/** Lets large pieces float for a moment and go under with foam, bubbles and steam. */
export class Sinking {
    constructor(private ctx: VfxContext, private debris: DebrisTypes, private fires: GroundFires) { }
    /** A piece hits the water. False when that was the end of it. */
    begin(piece: Piece, level: number): boolean {
        const { debris, fires, ctx: { random } } = this;
        const { body, reach, burn } = piece;
        const { x, z, impact, radius } = body;
        const size = reach / 14;
        debris.plunge(x, level, z, Math.min(5, size * 1.8));
        if (burn > 0) {
            debris.hiss(x, level, z, 2);
        }
        if (reach < FLOATING_REACH || piece.voxels < FLOATING_VOXELS) {
            return false;
        }
        if (burn > 0 && size > 1.2) {
            fires.add({ x, y: level, z, size: Math.min(0.9, 0.3 * size), seconds: random.range(5, 9), isOily: true, isOnWater: true });
        }
        const long = findLongAxis(piece);
        // The end that is lower already goes down first.
        const list = (Math.sign(long.y) || random.sign()) * random.range(MIN_LIST, MAX_LIST);
        const depth = level - body.y;
        piece.descent = { level, depth, speed: (radius - depth) / random.range(MIN_SECONDS, MAX_SECONDS), listX: -long.z * list, listZ: long.x * list };
        piece.floor = level;
        piece.burn = Math.min(burn, BURN_SECONDS);
        piece.cooling = QUENCHING;
        body.weight = 0;
        body.vy = -Math.min(MAX_DIVE, impact * DIVE_SHARE);
        return true;
    }
    /** False when it is gone. */
    advance(piece: Piece, descent: Descent, dt: number): boolean {
        const { ctx: { random, particles, kit, amount }, debris } = this;
        const { body, reach, wear } = piece;
        const { level } = descent;
        const before = body.y;
        const drift = Math.exp(-DRIFT_DRAG * dt);
        const turning = 1 - Math.exp(-DRAG * dt);
        descent.depth += descent.speed * dt;
        body.vy += ((level - descent.depth - body.y) * LIFT - body.vy * DRAG) * dt;
        body.vx *= drift;
        body.vz *= drift;
        body.wx += (descent.listX - body.wx) * turning;
        body.wy -= body.wy * turning;
        body.wz += (descent.listZ - body.wz) * turning;
        body.move(dt, BOTTOMLESS);
        piece.turned += Math.hypot(body.wx, body.wy, body.wz) * dt;
        piece.isStale ||= Math.floor(before / VOXEL) !== Math.floor(body.y / VOXEL);
        const { x, y, z, radius } = body;
        const size = reach / 14;
        if (y + radius < level) {
            // The last air leaves it.
            debris.plunge(x, level, z, Math.min(2, size * 0.7));
            return false;
        }
        for (let n = random.round(amount(dt * (4 + 2.5 * size))); n > 0; n--) {
            const edge = this.findWaterline(piece, level);
            if (!edge) {
                continue;
            }
            particles.spawn(debris.foam, edge.x, level + 2, edge.z, 0, 0, 0);
            if (wear.heat > HOT || piece.burn > 0) {
                particles.spawn(kit.steam, edge.x, level + 8, edge.z, random.spread(30), random.range(60, 130), random.spread(30));
            }
        }
        for (let n = random.round(amount(dt * 12 * size)); n > 0; n--) {
            particles.spawn(debris.bubble, x + random.spread(radius * 0.8), level + 3, z + random.spread(radius * 0.8), 0, 0, 0, 1, -1, random.range(1, 2.4));
        }
        return true;
    }
    /** Somewhere on its outside where it comes out of the water. */
    private findWaterline({ body }: Piece, level: number): Place | undefined {
        const { random } = this.ctx;
        const { support, rotation, x, y, z } = body;
        const pick = (): Place => {
            const i = random.int(0, support.length / 3 - 1) * 3;
            const { x: rx, y: ry, z: rz } = turnVector(rotation, support[i], support[i + 1], support[i + 2]);
            return { x: x + rx, y: y + ry, z: z + rz };
        };
        const top = pick();
        const bottom = pick();
        if ((top.y - level) * (bottom.y - level) >= 0) {
            return undefined;
        }
        const share = (level - top.y) / (bottom.y - top.y);
        return { x: top.x + (bottom.x - top.x) * share, y: level, z: top.z + (bottom.z - top.z) * share };
    }
}
/** Its longest direction in the world. */
function findLongAxis({ body: { support, rotation } }: Piece): Place {
    let farthest = 0;
    let axis: Place = { x: 1, y: 0, z: 0 };
    for (let i = 0; i < support.length; i += 3) {
        const reach = Math.hypot(support[i], support[i + 1], support[i + 2]);
        if (reach > farthest) {
            farthest = reach;
            axis = turnVector(rotation, support[i] / reach, support[i + 1] / reach, support[i + 2] / reach);
        }
    }
    return axis;
}
