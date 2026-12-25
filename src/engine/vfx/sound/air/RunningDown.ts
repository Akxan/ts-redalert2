import type { AirSource } from "../../air/AirSource";
import type { VfxWorld } from "../../core/VfxContext";
import type { SoundTools } from "../SoundTools";
import type { Ear } from "./Ear";
/** World units per second: slower air does not come from a rotor but from below a hovercraft or a jetpack. */
const ROTOR = 430;
/** Lengths of a blade up to which the rotor of a machine that stands on the ground is above it. */
const LOW = 1.3;
/** World units around the rotor in which its machine stands. */
const NEAR = 120;
/**
 * With the last step of a helicopter that lands its recording ends in the game. But its blades still turn for seconds: the turbine sighs,
 * and they go by slower and slower, as one sees it (`RotorDrive`).
 */
export class RunningDown {
    scan?: VfxWorld["scan"];
    private seconds = 0;
    constructor(private tools: SoundTools, private ear: Ear) { }
    /** @param seconds Match time */
    update(seconds: number): void {
        this.seconds = seconds;
        this.tools.ctx.air.forEachWash(this.visit);
    }
    private visit = ({ x, y, z, floor, radius, speed, patience }: Readonly<AirSource>): void => {
        // Nobody has spoken for it for some frames: just now it counts as over.
        if (patience > 0 || patience + this.seconds <= 0 || speed < ROTOR || y - floor > LOW * radius || !this.isStanding(x, z)) {
            return;
        }
        this.tools.voices.play("rotorStops", { x, y, z }, 1, this.ear.getWayInView(x, z));
    };
    /** One that was shot down makes other sounds. */
    private isStanding(x: number, z: number): boolean {
        const { vehicles = [], aircraft = [] } = this.scan ?? {};
        for (const list of [vehicles, aircraft]) {
            for (const machine of list) {
                const { x: ownX, z: ownZ } = machine.position.worldPosition;
                if (machine.isSpawned && !machine.isDestroyed && Math.abs(ownX - x) < NEAR && Math.abs(ownZ - z) < NEAR) {
                    return true;
                }
            }
        }
        return false;
    }
}
