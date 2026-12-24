import type { GameObject } from '../gameobject/GameObject';
import type { Tile } from '../map/TileCollection';
import type { Vector3 } from '../math/Vector3';
import { EventType } from './EventType';
/** What carries the current. */
export enum Liquid {
    Water = 0,
    /** Beach beside water, or a puddle on open ground. */
    Wet = 1
}
/** A cell that the current runs through. */
export interface ConductionStep {
    readonly tile: Tile;
    /** Index of the step it came from, -1 for the first. */
    readonly from: number;
    /** Steps from the cell that was hit, 0 to 4. */
    readonly steps: number;
    /** Part of the power that is left here, 0 to 1. */
    readonly share: number;
    readonly liquid: Liquid;
}
/** Somebody in the way of the current. */
export interface ConductionVictim {
    readonly obj: GameObject;
    /** Hit points it takes, armour is included already. */
    readonly damage: number;
    /** Index of the step in which it stands. */
    readonly step: number;
}
/**
 * An electric shot or a stroke of lightning has gone into water or wet ground and runs on through it. Sent once for
 * every such shot, also when nobody is in its way, and before anybody is hurt: all the victims still stand in their place.
 */
export class ConductionEvent {
    public readonly type: EventType;
    /**
     * @param source Who fired, nothing for lightning
     * @param position Where the shot went in, as in `WarheadDetonateEvent`
     * @param power Damage of the shot
     * @param path From the cell that was hit outwards, every cell comes after the one it was reached from
     */
    constructor(public readonly source: GameObject | undefined, public readonly position: Vector3, public readonly power: number,
        public readonly path: readonly ConductionStep[], public readonly hurt: readonly ConductionVictim[]) {
        this.type = EventType.Conduction;
    }
}
