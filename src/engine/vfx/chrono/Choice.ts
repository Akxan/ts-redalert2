import type { LampSink } from "../core/LampLight";
import { energyHum } from "../energy/energyHum";
import type { Rift } from "./Rifts";
const LIGHT = 0x7fc4ff;
/** Seconds in which the glass closes over a place, and in which it grows pale when the place is used or given up. */
const CLOSES = 0.5;
const PALES = 0.45;
interface Place {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}
/**
 * The first of the two places that a player chooses for the chronosphere: thin glass lies over everything that it is going to take along,
 * until he has chosen the second one. The hole in time opens in the same ball afterwards.
 */
export class Choice {
    readonly rift: Rift;
    private place?: Place;
    /** How far the glass has closed over the place, and how much of it one sees, 0..1. */
    private closed = 0;
    private shown = 0;
    private age = 0;
    constructor(private readonly radius: number) {
        this.rift = { x: 0, y: 0, z: 0, radius: 0, bend: 0, light: 0, fog: 0, hull: 0, arcs: 0, whirl: 0, seed: 11 };
    }
    get isSeen(): boolean {
        return this.shown > 0;
    }
    /** @param place What is chosen now. Without it the glass grows pale where it was */
    update(place: Place | undefined, dt: number): void {
        const { rift, radius } = this;
        if (place && place !== this.place) {
            this.closed = this.shown = this.age = 0;
            rift.x = place.x;
            rift.y = place.y + radius * 0.1;
            rift.z = place.z;
        }
        this.place = place;
        if (place) {
            this.closed = Math.min(1, this.closed + dt / CLOSES);
            this.shown = Math.min(1, this.shown + dt / (CLOSES * 0.5));
        }
        else if (this.shown <= 0) {
            return;
        }
        else {
            this.shown = Math.max(0, this.shown - dt / PALES);
        }
        this.age += dt;
        const { shown, age } = this, opens = this.closed - 1, breath = 0.5 + 0.5 * Math.sin(age * 2.4);
        // It springs a little beyond its size and comes back.
        rift.radius = radius * (1 + 2.2 * opens * opens * opens + 1.2 * opens * opens);
        rift.bend = 0.07 * shown;
        rift.fog = 0.05 * shown;
        rift.light = 0.02 * shown;
        rift.hull = shown * (0.4 + 0.12 * breath + 0.4 * Math.max(0, 1 - age / 0.8));
        rift.arcs = shown * (0.12 + 0.08 * breath);
        energyHum.add("riftField", rift.x, rift.y, rift.z, 0.1 * shown, 0.8);
    }
    light(lamps: LampSink): void {
        const { rift: { x, y, z }, radius, shown } = this;
        if (shown > 0) {
            lamps.add(x, y + radius * 0.4, z, radius * 1.7, LIGHT, 0.22 * shown);
        }
    }
}
