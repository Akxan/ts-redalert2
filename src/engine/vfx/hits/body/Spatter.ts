import type { SceneScan } from "../../core/SceneScan";
import { describeFootprint } from "../../wreck/match/describe";
import { MarkKind, type SurfacePoint } from "../HitState";
import type { HitTools } from "../HitTools";
import type { HitTarget } from "../matchTypes";
import type { Blow } from "../MatchBlows";
import { createWound, MOST_WOUNDS } from "./Wounds";
/** World units that blood flies behind somebody, for a light and a heavy hit, and how far aside it reaches. */
const NEAR = 170;
const FAR = 380;
const WIDTH = 85;
/** Closer than this somebody stands beside him and not behind. */
const BESIDE = 20;
/** World units above the ground at which it lands. */
const LOW = 25;
const HIGH = 105;
const MOST_STAINED = 2;
/** Stains on the front of a vehicle that has run over somebody. */
const SMEARS = 3;
/** Blood of somebody else: on walls, hulls and comrades behind whoever was hit, and on what has run over him. */
export class Spatter {
    constructor(private tools: HitTools) { }
    /** Blood flies on along the way of the shot. */
    fly({ target, dx, dz, force }: Blow, { infantry, vehicles, buildings }: SceneScan): void {
        const { hits, ctx: { random } } = this.tools;
        const reach = NEAR + (FAR - NEAR) * force;
        let left = MOST_STAINED;
        const isBehind = (other: HitTarget) => {
            const from = target.position.worldPosition;
            const { x, y, z } = other.position.worldPosition;
            const along = (x - from.x) * dx + (z - from.z) * dz;
            return along > BESIDE && along < reach && Math.abs((x - from.x) * dz - (z - from.z) * dx) < WIDTH && Math.abs(y - from.y) < HIGH;
        };
        for (const soldier of infantry as readonly HitTarget[]) {
            if (left > 0 && soldier !== target && isBehind(soldier) && (hits.find(soldier)?.marks.length ?? 0) < MOST_WOUNDS) {
                hits.mark(soldier, { ...createWound(dx, dz, soldier.direction ?? 0, force * 0.6, random), kind: MarkKind.Blood });
                left--;
            }
        }
        for (const vehicle of vehicles as readonly HitTarget[]) {
            if (left > 0 && isBehind(vehicle)) {
                this.stain(vehicle, this.tools.surfaces.find(vehicle, { dx, dz, fromAbove: false })?.point, force);
                left--;
            }
        }
        for (const building of buildings as readonly HitTarget[]) {
            const shot = left > 0 && this.findWall(target, building, dx, dz, reach);
            if (shot) {
                this.tools.surfaces.remember(shot, shot);
                this.stain(building, this.tools.surfaces.find(building, { dx, dz, fromAbove: false, shot })?.point, force);
                left--;
            }
        }
    }
    /** @param vehicle Has just run over somebody */
    smear(vehicle: HitTarget): void {
        const heading = ((vehicle.direction ?? 0) * Math.PI) / 180;
        for (let i = 0; i < SMEARS; i++) {
            this.stain(vehicle, this.tools.surfaces.find(vehicle, { dx: Math.sin(heading), dz: Math.cos(heading), fromAbove: false }, i)?.point, 0.5);
        }
    }
    private stain(target: HitTarget, point: SurfacePoint | undefined, force: number): void {
        const { hits, ctx: { random } } = this.tools;
        if (point) {
            hits.mark(target, { ...point, kind: MarkKind.Blood, size: 0.8 + 0.6 * force, turn: 0, heat: 0, seed: random.int(1, 1e6) });
        }
    }
    /** Where the way from somebody meets a building: its model, or in its picture one of the two walls that the viewer sees. */
    private findWall({ position }: HitTarget, building: HitTarget, dx: number, dz: number, reach: number): { x: number; y: number; z: number } | undefined {
        const { surfaces, ctx: { random } } = this.tools;
        const from = position.worldPosition;
        if (surfaces.getFigure(building)) {
            const height = from.y + random.range(LOW, HIGH);
            return surfaces.enter(building, [{ x: from.x, y: height, z: from.z }], { x: from.x + dx * reach, y: height, z: from.z + dz * reach });
        }
        const { x, y, z, width, depth } = describeFootprint(building);
        const toRight = dx < 0 && from.x > x + width ? (x + width - from.x) / dx : Infinity;
        const toLeft = dz < 0 && from.z > z + depth ? (z + depth - from.z) / dz : Infinity;
        for (const way of [toRight, toLeft]) {
            const wallX = from.x + dx * way;
            const wallZ = from.z + dz * way;
            if (way < reach && wallX > x && wallX <= x + width + 1 && wallZ > z && wallZ <= z + depth + 1) {
                return { x: wallX, y: y + random.range(LOW, HIGH), z: wallZ };
            }
        }
        return undefined;
    }
}
