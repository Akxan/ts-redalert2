import type { VfxContext } from "../core/VfxContext";
import { layOn, type Rest } from "../traction/resting";
import type { Footing } from "./Footing";
import { measureGround } from "./grip";
import type { Mover } from "./Mover";
import { Drive } from "./UnitProfile";
/** Places along a hull at which its height above the ground is taken. */
const PLACES = 5;
/** Share of its length that touches the ground. */
const BEARING = 0.8;
/** World units below the hull between two axles. */
const CLEARANCE = 12;
/** World units in front of the nose at which the crew sees an edge. */
const SIGHT = 60;
/** World units in front of and behind somebody on foot between which the slope below him is measured. */
const PACE = 24;
/** Seconds between two looks at what the ground is made of. */
const LOOK_SECONDS = 0.1;
/** Floors higher than this above the map belong to a bridge. */
const DECK = 60;
/** What is higher or lower than a ramp of this steepness could lead belongs to a cliff. */
const STEEPEST_RAMP = 0.62;
/** Share of a hollow that an air cushion sinks into. */
const CUSHION = 0.45;
/** Further than this in one frame and a unit did not drive there. */
const JUMP = 1024;
const TOUCHING = new Set([Drive.Tracks, Drive.Wheels, Drive.Legs, Drive.Boots, Drive.Paws]);
const SWIMMING = new Set([Drive.Ship, Drive.Fins]);
/** Feels the ground below units and lets their traction follow. */
export class Grounding {
    private readonly heights = new Float32Array(PLACES);
    private readonly rest: Rest = { height: 0, slope: 0 };
    constructor(private ctx: VfxContext, private footing: Footing) { }
    /**
     * Call once per frame, before the mover moves on.
     * @param maySlide False if nobody moves the picture of the unit
     */
    update(mover: Mover, dt: number, maySlide: boolean): void {
        const { traction, dirX, dirZ, clock, unit: { position, profile, load } } = mover;
        const isTouching = TOUCHING.has(profile.drive);
        const isSwimming = SWIMMING.has(profile.drive);
        if (!isTouching && !isSwimming && profile.drive !== Drive.Hover) {
            return;
        }
        const way = (position.x - mover.placeX) * dirX + (position.z - mover.placeZ) * dirZ;
        if (Math.abs(way) > JUMP) {
            return;
        }
        if (!isSwimming) {
            this.feel(mover);
        }
        if (clock.first(LOOK_SECONDS) <= clock.last(LOOK_SECONDS)) {
            const { x, y, z } = mover;
            measureGround(this.footing.read(x, y, z), this.ctx.terrain.reliefAt(x, z), mover);
        }
        traction.update(dt, way, mover.turning, profile.side * 0.72, load ?? 0, maySlide);
        if (!isTouching) {
            traction.slip = 0;
        }
    }
    private feel({ traction: { bed }, x, y, z, dirX, dirZ, unit: { profile } }: Mover): void {
        const { rest, heights, ctx: { ground } } = this;
        const level = ground.mapY(x, z);
        if (ground.floorY(x, z, y) - level >= DECK) {
            bed.slope = bed.ahead = 0;
            return;
        }
        const heightAt = (along: number) => this.getHeight(x + dirX * along, z + dirZ * along, level, Math.abs(along));
        if (profile.drive === Drive.Boots || profile.drive === Drive.Paws) {
            const front = heightAt(PACE);
            bed.slope = (front - heightAt(-PACE)) / (2 * PACE);
            bed.ahead = (heightAt(SIGHT) - front) / (SIGHT - PACE);
            return;
        }
        const reach = profile.front * BEARING;
        for (let place = 0; place < PLACES; place++) {
            const isCarried = profile.drive !== Drive.Wheels || place === 0 || place === PLACES - 1;
            heights[place] = heightAt(reach * ((place / (PLACES - 1)) * 2 - 1)) - (isCarried ? 0 : CLEARANCE);
        }
        rest.slope = bed.slope;
        layOn(heights, reach, rest);
        bed.slope = rest.slope;
        bed.ahead = (heightAt(reach + SIGHT) - heights[PLACES - 1]) / SIGHT;
        if (profile.drive === Drive.Hover) {
            bed.slope *= CUSHION;
            bed.ahead *= CUSHION;
        }
    }
    /** @returns Height above `level`, that of the map below the middle of the unit. Nobody drives over a cliff `distance` away */
    private getHeight(x: number, z: number, level: number, distance: number): number {
        const { ground, terrain } = this.ctx;
        const step = ground.mapY(x, z) - level;
        return (Math.abs(step) > distance * STEEPEST_RAMP + 1 ? 0 : step) + terrain.reliefAt(x, z);
    }
}
