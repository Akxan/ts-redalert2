import { PACE } from "@/engine/view3d/things/proportions";
import type { Heavy, HeavyBlock, SolidPlace, SolidSize } from "../../core/BodyPool";
import type { VfxContext } from "../../core/VfxContext";
import type { DebrisTypes } from "../pieces/DebrisTypes";
import { floorBelow, hitsWall } from "../pieces/motion";
import type { Piece } from "./Piece";
import { rotateBy } from "./rotation";
/** Nobody on foot moves a wreck. 1 = a soldier. */
const VEHICLE = 4;
/** What gives half of its speed to a wreck, 1 = a soldier. */
const HALF_SPEED = 26;
/** Slower than this, in world units per second, a vehicle pushes nothing. It only makes room for itself: at this speed, and for so long. */
const CREEP = 14;
const EASE = 45;
const EASE_SECONDS = 4;
/** Lower things go under the wheels, and what is so much higher or lower than a vehicle is not in its way. In world units. */
const UNDER = 13;
const APART = 100;
/** Share of the way ahead by which something slides off to one side in front of a bow. */
const SLIP = 0.75;
/** Most radians that it turns in one frame. */
const MOST_TURN = 0.07;
/** World units of the way from one furrow in the ground to the next, and from one noise to the next. */
const FURROW = 24;
const NOISE = 85;
/** Points of a piece are looked at on their way to its middle too. */
const SHARES = [1, 0.5];
/** A push in world units along the ground, and where it meets the piece, from its middle. */
const push = { x: 0, z: 0, atX: 0, atZ: 0 };
/** Vehicles that drive into a wreck push it out of their way. Only what is a model moves, the classic view stays as it was. */
export class Shoving implements Heavy {
    /** World units that a piece has been pushed since its last furrow and its last noise. */
    private readonly ways = new WeakMap<Piece, { furrow: number; noise: number }>();
    /** Seconds for which a piece has made room for vehicles that stand still. */
    private readonly eased = new WeakMap<Piece, number>();
    /** @param pieces Those that lie on the ground @param getStep Seconds of the last frame */
    constructor(private readonly ctx: VfxContext, private readonly debris: DebrisTypes, private readonly pieces: () => readonly Piece[], private readonly getStep: () => number) { }
    meet(place: SolidPlace, size: SolidSize, mass: number): void {
        if (mass < VEHICLE) {
            return;
        }
        const stands = Math.hypot(place.vx, place.vz) < CREEP;
        const reach = Math.hypot(Math.max(size.front, size.rear), size.side);
        for (const piece of this.pieces()) {
            const { body: { x, y, z, radius } } = piece;
            const dx = x - place.x, dz = z - place.z, most = reach + radius;
            // Hundreds of pieces lie around, and few of them next to a vehicle.
            if (dx * dx + dz * dz < most * most && !piece.isFixed && piece.isSkinned && Math.abs(y - place.y) < APART && findPush(piece, place, size)) {
                if (stands) {
                    this.ease(piece);
                }
                else {
                    this.eased.delete(piece);
                    this.shove(piece, place, mass);
                }
            }
        }
    }
    each(visit: (block: HeavyBlock) => void): void {
        for (const piece of this.pieces()) {
            if (!piece.isFixed && piece.isSkinned && !piece.sunk) {
                visit(piece.body);
            }
        }
    }
    /** What fell on a standing vehicle, or beside it, slides off without a sound. Where it cannot, as in a narrow hole, it soon gives up. */
    private ease(piece: Piece): void {
        const seconds = this.getStep(), eased = this.eased.get(piece) ?? 0, way = Math.hypot(push.x, push.z), share = Math.min(1, EASE * seconds / way);
        if (eased < EASE_SECONDS) {
            this.eased.set(piece, eased + seconds);
            push.x *= share;
            push.z *= share;
            if (this.move(piece) !== undefined) {
                piece.body.wake();
            }
        }
    }
    /** @returns The level of the ground where it was, undefined if it cannot move or is in nobody's way */
    private move({ body, body: { x, y, z }, bottom, tallness }: Piece): number | undefined {
        const { ground } = this.ctx, floor = floorBelow(ground, x, y, z), nextX = x + push.x, nextZ = z + push.z;
        if (bottom + tallness - floor < UNDER || hitsWall(ground, nextX, y, nextZ)) {
            return undefined;
        }
        body.x = nextX;
        body.y += floorBelow(ground, nextX, y, nextZ) - floor;
        body.z = nextZ;
        return floor;
    }
    private shove(piece: Piece, { vx, vz }: SolidPlace, mass: number): void {
        const { body, body: { radius } } = piece, way = Math.hypot(push.x, push.z), floor = this.move(piece);
        if (floor === undefined) {
            return;
        }
        const dirX = push.x / way, dirZ = push.z / way;
        const turn = ((push.atZ * push.x - push.atX * push.z) / (radius * radius)) * 1.6;
        rotateBy(body.rotation, 0, Math.max(-MOST_TURN, Math.min(MOST_TURN, turn)), 0);
        // It slides on for a little when it is free.
        const speed = Math.max(0, vx * dirX + vz * dirZ) * (mass / (mass + HALF_SPEED)), slack = Math.max(0, speed - (body.vx * dirX + body.vz * dirZ));
        body.wake();
        body.vx += dirX * slack;
        body.vz += dirZ * slack;
        this.scratch(piece, dirX, dirZ, way, floor, speed);
    }
    /** It leaves a furrow, dust and noise behind. */
    scratch(piece: Piece, dirX: number, dirZ: number, way: number, floor: number, speed: number): void {
        const { ctx: { terrain }, debris } = this, { body: { x, z, radius }, material } = piece;
        const ways = this.ways.get(piece) ?? { furrow: 0, noise: NOISE * 0.7 };
        this.ways.set(piece, ways);
        ways.furrow += way;
        ways.noise += way;
        if (ways.furrow > FURROW) {
            ways.furrow = 0;
            terrain.press(x, z, dirX, dirZ, FURROW, radius * 0.45, 0.22);
        }
        if (ways.noise > NOISE) {
            ways.noise = 0;
            debris.hitHard(x, floor, z, 150 + Math.min(260, speed / PACE), material, Math.min(2, radius / 45), material === "metal" ? "scrap" : material === "stone" ? "rubble" : undefined);
        }
    }
}
/** The shortest way out of a vehicle. False if they do not touch. */
function findPush({ body: { x, z, support, rotation: r } }: Piece, { x: atX, z: atZ, dirX, dirZ }: SolidPlace, { front, rear, side }: SolidSize): boolean {
    const dx = x - atX, dz = z - atZ;
    let ahead = 0, left = 0, right = 0, points = 0, sumX = 0, sumZ = 0;
    for (const share of SHARES) {
        for (let i = 0; i < support.length; i += 3) {
            const px = (r[0] * support[i] + r[1] * support[i + 1] + r[2] * support[i + 2]) * share;
            const pz = (r[6] * support[i] + r[7] * support[i + 1] + r[8] * support[i + 2]) * share;
            const along = (dx + px) * dirX + (dz + pz) * dirZ, across = (dz + pz) * dirX - (dx + px) * dirZ;
            if (along < front && along > -rear && Math.abs(across) < side) {
                ahead = Math.max(ahead, front - along);
                left = Math.max(left, side + across);
                right = Math.max(right, side - across);
                points++;
                sumX += px;
                sumZ += pz;
            }
        }
    }
    if (!points) {
        return false;
    }
    push.atX = sumX / points;
    push.atZ = sumZ / points;
    // Across is positive to the right.
    const aside = left < right ? -left : right, isRight = dz * dirX - dx * dirZ >= 0;
    const along = ahead <= Math.abs(aside) ? ahead : 0, across = along ? (isRight ? 1 : -1) * ahead * SLIP : aside;
    push.x = dirX * along - dirZ * across;
    push.z = dirZ * along + dirX * across;
    return Math.hypot(push.x, push.z) > 0.01;
}
