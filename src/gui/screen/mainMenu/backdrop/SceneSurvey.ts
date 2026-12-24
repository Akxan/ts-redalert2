import { DISTANCES, type LaneId } from "./Stage";
/** Engines on the ground, then what flies. */
export type MachineKind = "tank" | "heavyTank" | "truck" | "gunship" | "transport" | "airship" | "patrol";
export interface SceneMachine {
    kind: MachineKind;
    /** Stays the same as long as the machine is in the picture. */
    id: number;
    /** -1 left edge .. 1 right edge of the picture, more outside of it */
    column: number;
    /** 0 right in front of the viewer .. 1 horizon */
    distance: number;
    /** 0 ground .. 1 upper edge of the picture */
    height: number;
    /** Columns per second, positive to the right. */
    speed: number;
}
const MOST_MACHINES = 20;
/** Fires nearer than this belong to the field, the others to the ruins and the city. */
const NEAR = 0.5;
/** What goes on and on in the scene, for those who want to hear it. All amounts are 0..1 unless noted. */
export class SceneSurvey {
    rain = 0;
    snowfall = 0;
    dust = 0;
    fog = 0;
    storm = 0;
    /** Pixels per second, positive blows to the right. */
    wind = 0;
    wet = 0;
    darkness = 0;
    river = false;
    searchlights = 0;
    /** Crows that circle undisturbed. */
    crows = 0;
    crowColumn = 0;
    /** 1 is one burning tank, several fires add up. */
    fireNear = 0;
    fireFar = 0;
    fireNearColumn = 0;
    fireFarColumn = 0;
    machineCount = 0;
    private readonly machines: SceneMachine[] = Array.from({ length: MOST_MACHINES }, () => ({ kind: "tank", id: 0, column: 0, distance: 0, height: 0, speed: 0 }));
    /** Forgets fires and machines before they are counted again. */
    begin(): void {
        this.fireNear = this.fireFar = 0;
        this.fireNearColumn = this.fireFarColumn = 0;
        this.machineCount = 0;
    }
    addFire(lane: LaneId, column: number, size: number): void {
        const share = Math.min(1, Math.max(0, 1.6 - Math.abs(column)));
        if (DISTANCES[lane] < NEAR) {
            this.fireNear += size * share;
            this.fireNearColumn += column * size * share;
        }
        else {
            this.fireFar += size * share;
            this.fireFarColumn += column * size * share;
        }
    }
    addMachine(kind: MachineKind, id: number, column: number, distance: number, height: number, speed: number): void {
        if (this.machineCount < MOST_MACHINES) {
            const machine = this.machines[this.machineCount++];
            machine.kind = kind;
            machine.id = id;
            machine.column = column;
            machine.distance = distance;
            machine.height = height;
            machine.speed = speed;
        }
    }
    /** Turns the sums of the fires into their middle. */
    end(): void {
        this.fireNearColumn /= this.fireNear || 1;
        this.fireFarColumn /= this.fireFar || 1;
    }
    machineAt(index: number): SceneMachine {
        return this.machines[index];
    }
}
