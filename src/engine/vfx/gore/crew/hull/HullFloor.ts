import { Surface, type GroundModel } from "../../../core/GroundModel";
import type { Floor } from "../../doll/Ragdoll";
import type { Wreck } from "../ends/Wreck";
/** World units below the armour in which somebody still lies on it. Whoever is deeper is inside. */
const SKIN = 16;
/** World units that a wreck moves before those who lie on it fall once more, and looks until the next one at that. */
const MOVED = 3;
const LOOKS = 10;
/**
 * The ground together with a wreck that stands on it. Somebody who falls onto the wreck lies on its armour, slides off its
 * side or leans against it. Whoever comes out of it goes through it until all of him is outside.
 */
export class HullFloor implements Floor {
    private isInside = true;
    private wasInside = true;
    /** Something of him touches the wreck, and where that was then. */
    private isOnHull = false;
    private readonly at = { x: 0, y: 0, z: 0 };
    private looks = 0;
    constructor(private readonly ground: GroundModel, private readonly wreck: Wreck) { }
    /** He has got out on his own feet: whatever of him is in its side now has to come out of it. */
    leave(): void {
        this.isInside = false;
    }
    begin(): void {
        const { at, wreck, wreck: { hull } } = this;
        this.isInside &&= this.wasInside;
        this.wasInside = this.isOnHull = false;
        if (wreck.follow()) {
            at.x = hull.x;
            at.y = hull.y;
            at.z = hull.z;
        }
    }
    /** What he lay on goes down or away. */
    get hasMoved(): boolean {
        const { at, isOnHull, wreck, wreck: { hull } } = this;
        if (!isOnHull || this.looks++ % LOOKS) {
            return false;
        }
        return !wreck.follow() || Math.hypot(hull.x - at.x, hull.y - at.y, hull.z - at.z) > MOVED;
    }
    floorY(x: number, z: number, y: number): number {
        const floor = this.ground.floorY(x, z, y), deck = this.wreck.deckY(x, z);
        if (deck <= floor) {
            return floor;
        }
        if (y < deck - SKIN) {
            this.wasInside = true;
            if (this.isInside) {
                return floor;
            }
        }
        this.isOnHull = true;
        return deck;
    }
    isAwash(x: number, z: number, y: number): boolean {
        return this.ground.isAwash(x, z, y) && this.wreck.deckY(x, z) < y - SKIN;
    }
    poolDepth(x: number, z: number, y: number): number {
        return y > this.wreck.deckY(x, z) - SKIN && this.isOnHull ? 0 : this.ground.poolDepth(x, z, y);
    }
    surfaceAt(x: number, z: number, y: number): Surface {
        return Math.abs(y - this.wreck.deckY(x, z)) < SKIN ? Surface.Hard : this.ground.surfaceAt(x, z, y);
    }
    groundY(x: number, z: number): number {
        return this.ground.groundY(x, z);
    }
    roofY(x: number, z: number): number {
        return this.ground.roofY(x, z);
    }
    slope(x: number, z: number, target: { x: number; y: number }): void {
        this.ground.slope(x, z, target);
    }
}
