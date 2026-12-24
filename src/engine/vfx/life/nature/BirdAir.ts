import type { Flow } from "../../air/AirField";
import type { VfxContext } from "../../core/VfxContext";
import type { Point } from "../Facade";
/** The air takes a bird along within this time in seconds: it is light and has large wings. */
const CARRYING = 0.16;
/** The front of an explosion does it so many times faster. */
const SHOCK = 3;
/** World units per second by which the air has to change at once to throw it over, and seconds until it has caught itself. */
const THROWN = 620;
const TUMBLING = 1.3;
/** Share of its strength that is left while it tumbles. */
const HELPLESS = 0.25;
/** Radians that a gust from the side rolls it, for each unit per second. */
const ROLL = 0.0011;
const MOST_ROLL = 0.75;
/** A wind below this pushes nobody about. */
const LIGHT = 60;
const flow: Flow = { x: 0, y: 0, z: 0 };
const clamp = (value: number, most: number) => Math.min(most, Math.max(-most, value));
/** What the air does to something small that flies: it is carried along at once, and fights against that with the strength that it has. */
export class BirdAir {
    /** World units per second that the air has given it. */
    x = 0;
    y = 0;
    z = 0;
    /** 0 to 1, how hard it has to fight to get where it wants. */
    effort = 0;
    /** 1 when it is thrown over, 0 when it flies straight again. */
    tumble = 0;
    /** Radians that a gust rolls it. */
    roll = 0;
    /** How much the air has changed since the last moment. */
    private gustX = 0;
    private gustZ = 0;
    private isNew = true;
    /** Reads the air at its place. */
    feel({ air }: VfxContext, { x, y, z }: Readonly<Point>, dt: number): void {
        air.at(x, y, z, flow);
        if (this.isNew) {
            // It has flown in this air for a while already.
            this.isNew = false;
            this.x = flow.x;
            this.y = flow.y;
            this.z = flow.z;
        }
        const shock = air.isCalm(x, z) ? 0 : air.shockAt(x, y, z), share = 1 - Math.exp((-dt / CARRYING) * (1 + SHOCK * shock));
        const dx = flow.x - this.x, dy = flow.y - this.y, dz = flow.z - this.z;
        this.x += dx * share;
        this.y += dy * share;
        this.z += dz * share;
        this.gustX += (dx - this.gustX) * share;
        this.gustZ += (dz - this.gustZ) * share;
        this.tumble = dx * dx + dy * dy + dz * dz > THROWN * THROWN ? 1 : Math.max(0, this.tumble - dt / TUMBLING);
    }
    /**
     * Works out how it has to fly. On its way it is carried by the air as well: add both.
     * @param wish Speed over the ground that it wants, changed to its speed through the air
     * @param most World units per second it can fly
     */
    fly(wish: Point, most: number, heading: number): void {
        wish.x -= this.x;
        wish.y -= this.y;
        wish.z -= this.z;
        const strength = most * (1 - (1 - HELPLESS) * this.tumble), speed = Math.sqrt(wish.x * wish.x + wish.y * wish.y + wish.z * wish.z);
        const wind = Math.sqrt(this.x * this.x + this.z * this.z);
        this.effort += ((wind > LIGHT ? Math.min(1, speed / strength) : 0) - this.effort) * 0.06;
        if (speed > strength) {
            const share = strength / speed;
            wish.x *= share;
            wish.y *= share;
            wish.z *= share;
        }
        // To its right a wing goes up when the gust comes from there.
        const across = this.gustX * Math.sin(heading) + this.gustZ * Math.cos(heading);
        this.roll = clamp(across * ROLL, MOST_ROLL);
    }
}
