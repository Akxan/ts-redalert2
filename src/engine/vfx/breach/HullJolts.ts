import { FacingUtil } from '@/game/gameobject/unit/FacingUtil';
import { Vector2 } from '@/game/math/Vector2';
import type { TerrainBreachEvent } from '@/game/event/TerrainBreachEvent';
import type { VfxContext, VfxWorld } from '../core/VfxContext';
import { getBreachSeconds, LOOSENING_SECONDS } from './breachTiming';
import { findHold } from './findHold';
/** World units that a hull has to go down to be shaken, and those of a fall that shakes it as hard as anything can. */
const LEAST = 35, FAR = 320;
/** How hard a hull tips when its ground gives way and when it comes down, as the match counts it for a hit: 1 for the largest gun. */
const TIPS = 0.55, LANDS = 1;
/** Milliseconds by which the clock of a frame may be behind the real one. */
const BEHIND = 20;
/** What the display has for a vehicle. */
interface Hull {
    /** @param facing In degrees from the way it looks, `time` in milliseconds on the clock of the frames */
    startRocking?(facing: number, factor: number, time: number): void;
}
interface Falling {
    readonly unit: { readonly isSpawned: boolean };
    readonly hull: Hull;
    /** Side to which it nods next. */
    readonly facing: number;
    readonly force: number;
    wait: number;
}
/** Vehicles on ground that gives way tip over to the side where it breaks off, and nod back on their springs when they are down. */
export class HullJolts {
    private readonly falling: Falling[] = [];
    private world?: VfxWorld;
    constructor(private readonly ctx: VfxContext) { }
    connect(world: VfxWorld): void {
        this.world = world;
    }
    drop(event: TerrainBreachEvent): void {
        const { ctx: { source: { map } }, world } = this;
        for (const { tile } of event.cells) {
            for (const unit of map.tileOccupation.getObjectsOnTile(tile as never) as any[]) {
                if (!unit.isVehicle?.() || unit.tile !== tile || unit.onBridge) {
                    continue;
                }
                const hold = findHold(event, unit.position.worldPosition), hull: Hull | undefined = world?.renderableManager?.getRenderableByGameObject(unit);
                if (!hold || hold.sunk < LEAST || !hull?.startRocking) {
                    continue;
                }
                const facing = FacingUtil.fromMapCoords(new Vector2(hold.outX, hold.outZ)) - (unit.direction ?? 0), force = 0.35 + 0.65 * Math.min(1, hold.sunk / FAR);
                this.rock(hull, facing, TIPS * force);
                this.falling.push({ unit, hull, facing: facing + 180, force: LANDS * force, wait: getBreachSeconds(event.cause) - LOOSENING_SECONDS / 2 });
            }
        }
    }
    update(dt: number): void {
        for (let i = this.falling.length - 1; i >= 0; i--) {
            const one = this.falling[i];
            if ((one.wait -= dt) <= 0) {
                this.falling.splice(i, 1);
                one.unit.isSpawned && this.rock(one.hull, one.facing, one.force);
            }
        }
    }
    private rock(hull: Hull, facing: number, factor: number): void {
        hull.startRocking!(facing, factor, performance.now() - BEHIND);
    }
}
