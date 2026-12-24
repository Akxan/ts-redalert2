import type { RockPiece } from '@/engine/view3d/things/cutRock';
import { hash } from '@/engine/view3d/things/hash';
/** Stages of a boulder until it is rubble, see `RockDamageEvent`. */
export enum BoulderStage {
    Whole = 0,
    /** Fissures run through it, its joints gape a little. */
    Cracked = 1,
    /** Its pieces lean away from each other. */
    Split = 2
}
/** World units that its pieces move apart, and how far they lean in radians, for each stage. */
const APART = [0, 3.2, 15], LEAN = [0, 0.03, 0.17];
/** Seconds in which a fissure opens, and how far the pieces swing beyond their new place before they lie still. */
const OPENING = [0.1, 0.16, 0.34], SWING = 0.22, SWINGING = 17;
/** Seconds after which nothing moves any more. */
const CALM = 1.6;
/** Where a piece of a boulder is, relative to its place in the whole one: a turn around its foot and a shift. */
export interface PiecePose {
    x: number;
    y: number;
    z: number;
    /** Axis on the ground around which it leans, and the angle. */
    axisX: number;
    axisZ: number;
    angle: number;
}
/** A boulder that was hit so hard that one can see it. */
export class CrackedBoulder {
    stage = BoulderStage.Whole;
    /** Stage before the last hit, and the seconds since then. */
    private before = BoulderStage.Whole;
    private age = 0;
    /** Way of the shot that has cracked it, 0 if it came from above. */
    private blowX = 0;
    private blowZ = 0;
    /** @param rx Its cell on the map */
    constructor(readonly rx: number, readonly ry: number) { }
    get isMoving(): boolean {
        return this.age < CALM;
    }
    crack(stage: BoulderStage, blowX: number, blowZ: number): void {
        const length = Math.hypot(blowX, blowZ) || 1;
        this.before = this.stage;
        this.stage = Math.min(BoulderStage.Split, Math.max(this.stage, stage));
        this.age = 0;
        this.blowX = blowX / length;
        this.blowZ = blowZ / length;
    }
    update(dt: number): void {
        this.age += dt;
    }
    /** @param number Of the piece in its boulder */
    place({ outX, outZ, volume }: RockPiece, number: number, target: PiecePose): PiecePose {
        const { rx, ry, before, stage, age, blowX, blowZ } = this, draw = (kind: number) => hash(rx, ry, number * 8 + kind);
        const share = Math.min(1, age / OPENING[stage]), swing = SWING * Math.exp(-age * 5) * Math.sin(age * SWINGING);
        const open = share * share * (3 - 2 * share) * (1 + swing), at = (values: readonly number[]) => values[before] + (values[stage] - values[before]) * open;
        // What stands on the far side of the hit is pushed over, and light pieces give way more than heavy ones.
        const push = 1 + 0.55 * (outX * blowX + outZ * blowZ), light = Math.min(1.5, 70 / Math.max(30, Math.cbrt(volume)));
        const apart = at(APART) * push * (0.55 + 0.9 * draw(1)) * light, isSplit = outX !== 0 || outZ !== 0;
        const turn = (draw(2) - 0.5) * 0.9, cos = Math.cos(turn), sin = Math.sin(turn), wayX = outX * cos - outZ * sin, wayZ = outZ * cos + outX * sin;
        target.x = isSplit ? wayX * apart : 0;
        target.z = isSplit ? wayZ * apart : 0;
        target.y = 0;
        // It leans the way it goes, with its foot on the ground.
        target.axisX = wayZ;
        target.axisZ = -wayX;
        target.angle = isSplit ? at(LEAN) * push * (0.4 + 1.2 * draw(3)) * light : 0;
        return target;
    }
}
/** All boulders of the map that have cracked and still stand. What cracks them hears of the match, what shows them only looks here. */
export class BoulderMap {
    private readonly boulders = new Map<number, CrackedBoulder>();
    get size(): number {
        return this.boulders.size;
    }
    find(rx: number, ry: number): CrackedBoulder | undefined {
        return this.boulders.size ? this.boulders.get(keyOf(rx, ry)) : undefined;
    }
    crack(rx: number, ry: number, stage: number, blowX: number, blowZ: number): CrackedBoulder {
        let boulder = this.find(rx, ry);
        if (!boulder) {
            this.boulders.set(keyOf(rx, ry), (boulder = new CrackedBoulder(rx, ry)));
        }
        boulder.crack(stage, blowX, blowZ);
        return boulder;
    }
    /** It is not a boulder any more. */
    take(rx: number, ry: number): CrackedBoulder | undefined {
        const boulder = this.find(rx, ry);
        this.boulders.delete(keyOf(rx, ry));
        return boulder;
    }
    update(dt: number): void {
        for (const boulder of this.boulders.values()) {
            boulder.isMoving && boulder.update(dt);
        }
    }
    clear(): void {
        this.boulders.clear();
    }
}
/** @returns Which of its ways to split a boulder on a cell takes, see `cutRock` */
export function sortOf(rx: number, ry: number): number {
    return Math.floor(hash(rx, ry, 77) * SORTS);
}
const SORTS = 2;
const keyOf = (rx: number, ry: number): number => ry * 4096 + rx;
export const boulderMap = new BoulderMap();
