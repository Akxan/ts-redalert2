import { StanceType } from "@/game/gameobject/infantry/StanceType";
import { HarvesterStatus } from "@/game/gameobject/trait/HarvesterTrait";
import { toDrawn } from "../core/drawnPlace";
import type { VfxWorld } from "../core/VfxContext";
import { findWhereabouts } from "../garrison/whereabouts";
import type { UnitProfile } from "./UnitProfile";
export enum Work {
    None = 0,
    /** Takes up ore. */
    Harvesting = 1,
    /** Pours it out at the refinery. */
    Unloading = 2
}
/** A unit as the traffic effects see it. A match object in a match, a plain object on the test page. */
export interface TrafficUnit {
    readonly id: number;
    readonly profile: UnitProfile;
    /** May be the living position of a match object: read only. */
    readonly position: Readonly<{ x: number; y: number; z: number }>;
    /** Degrees: 0 points to the upper right of the screen, 90 to the upper left. */
    readonly direction: number;
    /** Gone, shot down, hidden or frozen in time. Leaves no traces and gives nothing away. */
    readonly silent?: boolean;
    readonly parachuting?: boolean;
    /** On the belly. */
    readonly crawling?: boolean;
    readonly work?: Work;
    /** A harvester that carries mostly gems. */
    readonly gems?: boolean;
    /** Of a harvester or truck, 0 = empty and 1 = full. */
    readonly load?: number;
    /** Moves a point of the unit to where it is on the screen. */
    toDrawn?(point: { x: number; y: number; z: number }): void;
    /** What the match calls it. Its model is found with this. */
    readonly thing?: object;
}
export class MatchUnit implements TrafficUnit {
    readonly id: number;
    constructor(private object: any, readonly profile: UnitProfile, private world: VfxWorld) {
        this.id = object.id;
    }
    get thing(): object {
        return this.object;
    }
    get position() {
        return this.object.position.worldPosition;
    }
    get direction(): number {
        return this.object.direction ?? 0;
    }
    get silent(): boolean {
        const { object } = this;
        return !object.isSpawned || object.isDestroyed || object.isCrashing || !!object.cloakableTrait?.isCloaked() ||
            !!object.submergibleTrait?.isSubmerged() || !!object.warpedOutTrait?.isActive() || !!findWhereabouts(object);
    }
    get parachuting(): boolean {
        return this.object.stance === StanceType.Paradrop;
    }
    get crawling(): boolean {
        const { stance, art } = this.object;
        return stance === StanceType.Prone && !!art?.crawls;
    }
    get work(): Work {
        switch (this.object.harvesterTrait?.status) {
            case HarvesterStatus.Harvesting:
                return Work.Harvesting;
            case HarvesterStatus.Unloading:
                return Work.Unloading;
            default:
                return Work.None;
        }
    }
    get load(): number {
        const { harvesterTrait, rules } = this.object;
        return harvesterTrait && rules?.storage ? Math.min(1, (harvesterTrait.ore + harvesterTrait.gems) / rules.storage) : 0;
    }
    get gems(): boolean {
        const { ore = 0, gems = 0 } = this.object.harvesterTrait ?? {};
        return gems > ore;
    }
    toDrawn(point: { x: number; y: number; z: number }): void {
        toDrawn(this.world, this.object, point);
    }
}
