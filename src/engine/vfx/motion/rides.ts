import { LocomotorType } from "@/game/type/LocomotorType";
import { SpeedType } from "@/game/type/SpeedType";
import type { Springs } from "./Suspension";
import { SpringKind } from "./Swing";
/** What carries a vehicle at the moment. */
export enum Medium {
    Ground = 0,
    /** Of air, between a hover craft and the land. */
    Cushion = 1,
    Water = 2,
    Air = 3
}
/** How a kind of vehicle takes curves, bumps and knocks. Angles are radians, speeds world units per tick of the match. */
export interface Ride {
    /** Between the hull and the ground it rests on. */
    readonly springs: Springs;
    readonly lean: SpringKind;
    readonly shift: SpringKind;
    /** Nod for each unit of speed won or lost. */
    readonly nod: number;
    /** Lean out of a curve for each unit of sideways speed. */
    readonly curve: number;
    /** Lean into the direction of flight for each unit of speed. */
    readonly flight: number;
    /** How much of a rough ground arrives in the hull. */
    readonly bumps: number;
    /** Answer to shots, hits and blasts. */
    readonly give: number;
    /** Slow swaying of a hull that is carried by water or air. */
    readonly sway: number;
    /** Rides on air when it is on land. */
    readonly hovers?: boolean;
    /** Has wheels in front and at the back, and nothing in between. */
    readonly hasAxles?: boolean;
}
const HARD: Springs = { pace: 3.4, damping: 0.42 };
const SOFT: Springs = { pace: 2.7, damping: 0.3 };
const CUSHION: Springs = { pace: 1.5, damping: 0.45 };
/** The rides of one match, all springs of them are stepped together. */
export class Rides {
    readonly tracked: Ride = {
        springs: HARD, lean: new SpringKind(2.5, 0.3), shift: new SpringKind(3.2, 0.62),
        nod: 0.0034, curve: 0.0012, flight: 0, bumps: 0.6, give: 1, sway: 0,
    };
    readonly wheeled: Ride = {
        springs: SOFT, lean: new SpringKind(2.2, 0.24), shift: new SpringKind(3.2, 0.5),
        nod: 0.0023, curve: 0.0036, flight: 0, bumps: 1, give: 1.15, sway: 0, hasAxles: true,
    };
    readonly cushion: Ride = {
        springs: CUSHION, lean: new SpringKind(0.9, 0.3), shift: new SpringKind(1.4, 0.45),
        nod: 0.0022, curve: 0.003, flight: 0, bumps: 0, give: 1.1, sway: 0.7, hovers: true,
    };
    readonly ship: Ride = {
        springs: SOFT, lean: new SpringKind(0.62, 0.15), shift: new SpringKind(0.8, 0.3),
        nod: 0.001, curve: 0.0042, flight: 0, bumps: 0, give: 1.2, sway: 1,
    };
    readonly helicopter: Ride = {
        springs: SOFT, lean: new SpringKind(0.95, 0.5), shift: new SpringKind(1.1, 0.45),
        nod: 0.0075, curve: 0.012, flight: 0.0062, bumps: 0, give: 0.8, sway: 1,
    };
    readonly airship: Ride = {
        springs: SOFT, lean: new SpringKind(0.28, 0.5), shift: new SpringKind(0.4, 0.5),
        nod: 0.004, curve: 0.005, flight: 0.0018, bumps: 0, give: 0.35, sway: 0.7,
    };
    readonly jet: Ride = {
        springs: SOFT, lean: new SpringKind(1.5, 0.5), shift: new SpringKind(1.4, 0.5),
        nod: 0.002, curve: 0, flight: 0, bumps: 0, give: 0.6, sway: 0.35,
    };
    /** Sprites: counted in screen pixels, short and hard. */
    readonly sprite = new SpringKind(5.5, 0.55);
    private readonly all = [this.tracked, this.wheeled, this.cushion, this.ship, this.helicopter, this.airship, this.jet];
    prepare(dt: number): void {
        for (const { lean, shift } of this.all) {
            lean.prepare(dt);
            shift.prepare(dt);
        }
        this.sprite.prepare(dt);
    }
    find(rules: any): Ride {
        switch (rules.locomotor) {
            case LocomotorType.Ship:
                return this.ship;
            case LocomotorType.Hover:
                return this.cushion;
            case LocomotorType.Jumpjet:
                return rules.balloonHover ? this.airship : this.helicopter;
        }
        return rules.speedType === SpeedType.Wheel ? this.wheeled : this.tracked;
    }
}
