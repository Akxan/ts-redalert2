import { Traction } from "../traction/Traction";
import { Progress } from "./Progress";
import { Soles } from "./Soles";
import type { TrafficUnit } from "./TrafficUnit";
import { Drive } from "./UnitProfile";
/** Further than this in one frame and a unit did not drive there. */
const JUMP = 1024;
/** Units of the match move in steps, so that they rest for a moment after each. */
const STILL_SECONDS = 0.09;
/** Shorter stops do not count as a new start. */
const REST_SECONDS = 0.4;
const SMOOTHING = 9;
/** Seconds after which nobody has to look any more at a unit that stands. */
const SLEEP_SECONDS = 1;
/** What only stirs up the ground where it moves. Air cushions, rotors and what swims below the surface do so on the spot. */
const SLEEPERS = new Set([Drive.None, Drive.Tracks, Drive.Wheels, Drive.Legs, Drive.Boots, Drive.Paws, Drive.Ship]);
/** World units that somebody on foot may lag behind. */
const FOOT_ROOM = 24;
/** Where a unit was, where it is and how it moves. Its speed comes from what can be seen, not from the match. */
export class Mover {
    /** Where it is seen. It can slide away from its place in the match. */
    x: number;
    y: number;
    z: number;
    fromX: number;
    fromZ: number;
    /** Its place in the match. */
    placeX = 0;
    placeZ = 0;
    /** Way on the ground in world units. */
    readonly way: Progress;
    /** Seconds since it came into view. */
    readonly clock: Progress;
    /** Degrees it turned to either side. */
    readonly turn = new Progress();
    readonly soles = new Soles();
    /** How its tracks or wheels get on with the ground. */
    readonly traction: Traction;
    /** Way at which it last touched deep water. */
    wetAt = -Infinity;
    /** Direction of the hull. */
    dirX = 0;
    dirZ = 1;
    /** Radians per second at which it turns to the left. */
    turning = 0;
    /** World units per second. */
    vx = 0;
    vy = 0;
    vz = 0;
    speed = 0;
    /** Speed at the last moment it moved. */
    lastSpeed = 0;
    moving = false;
    /** True in the frame in which a resting unit starts or a driving one stops. */
    started = false;
    stopped = false;
    parachuting: boolean;
    /** True in the frame in which its parachute touches the ground. */
    touchedDown = false;
    /** Seconds the engine still has to work hard. */
    revving = 0;
    /** Seconds in which water still falls off it, and the colour table of that water. */
    dripping = 0;
    dripRow = 0;
    /** How hard a plane turns, 0 to 1. */
    effort = 0;
    private direction: number;
    private still = 0;
    /** Nothing about it changes, see `sleeps`. */
    isAsleep = false;
    /** It is somebody else's turn in this frame, see `Crowd`, and seconds since his own last one. */
    waits = false;
    waited = 0;
    constructor(readonly unit: TrafficUnit) {
        const { x, y, z } = unit.position;
        this.x = this.fromX = this.placeX = x;
        this.y = y;
        this.z = this.fromZ = this.placeZ = z;
        // Different for every unit, so that a column does not leave its marks in step.
        this.way = new Progress((unit.id * 37) % 512);
        this.clock = new Progress((unit.id * 0.37) % 4);
        this.traction = createTraction(unit);
        this.direction = unit.direction;
        this.parachuting = !!unit.parachuting;
        this.setHeading(unit.direction);
    }
    /** Forgets the last position, so that nothing is left on the way to the new one. */
    reset(): void {
        const { x, y, z } = this.unit.position;
        this.x = this.fromX = this.placeX = x;
        this.y = y;
        this.z = this.fromZ = this.placeZ = z;
        this.vx = this.vy = this.vz = this.speed = this.turning = 0;
        this.moving = false;
        this.still = 0;
        this.traction.reset();
    }
    /**
     * Whether the unit stands and nothing about it would be another in this frame than in the last one. Most units of a long
     * match do. Then `update` and everything that follows from it can be left out until it is wanted again.
     */
    sleeps(dt: number): boolean {
        const { unit, unit: { position } } = this;
        const isIdle = position.x === this.placeX && position.z === this.placeZ && position.y === this.y && unit.direction === this.direction &&
            this.dripping <= 0 && !unit.work && !unit.parachuting;
        if (!isIdle) {
            this.isAsleep = false;
            return false;
        }
        if (!this.isAsleep) {
            if (this.moving || this.still < SLEEP_SECONDS || this.revving > 0 || !this.traction.isAtRest || !SLEEPERS.has(unit.profile.drive)) {
                return false;
            }
            this.isAsleep = true;
            this.traction.settle();
            this.x = this.fromX = this.placeX;
            this.z = this.fromZ = this.placeZ;
            this.vx = this.vy = this.vz = this.speed = this.turning = 0;
            this.started = this.stopped = this.touchedDown = false;
            this.way.advance(0);
            this.turn.advance(0);
        }
        this.still += dt;
        this.clock.advance(dt);
        return true;
    }
    /** Water with this colour table runs off it for so many seconds. */
    soak(seconds: number, row: number): void {
        if (seconds > this.dripping) {
            this.dripping = seconds;
            this.dripRow = row;
        }
    }
    /** Moves this frame's piece of the way over the ground, for something that belongs beside the real one. */
    shift(dx: number, dz: number): void {
        this.x += dx;
        this.z += dz;
        this.fromX += dx;
        this.fromZ += dz;
    }
    /** Call after its traction has moved on. */
    update(dt: number): void {
        const { unit, traction: { slide, drift } } = this;
        this.placeX = unit.position.x;
        this.placeZ = unit.position.z;
        const x = this.placeX + this.dirX * slide + this.dirZ * drift;
        const z = this.placeZ + this.dirZ * slide - this.dirX * drift;
        const { y } = unit.position;
        const dx = x - this.x;
        const dz = z - this.z;
        const length = Math.hypot(dx, dz);
        this.started = this.stopped = false;
        this.touchedDown = this.parachuting && !unit.parachuting;
        this.parachuting = !!unit.parachuting;
        this.clock.advance(dt);
        if (length > JUMP) {
            this.reset();
        }
        else {
            this.fromX = this.x;
            this.fromZ = this.z;
            const keep = Math.exp(-SMOOTHING * dt);
            this.vx = dx / dt + (this.vx - dx / dt) * keep;
            this.vy = (y - this.y) / dt + (this.vy - (y - this.y) / dt) * keep;
            this.vz = dz / dt + (this.vz - dz / dt) * keep;
            this.speed = Math.hypot(this.vx, this.vz);
            this.x = x;
            this.y = y;
            this.z = z;
            this.notice(length, dt);
        }
        this.way.advance(this.x === this.fromX && this.z === this.fromZ ? 0 : length);
        const turned = ((unit.direction - this.direction + 540) % 360) - 180;
        this.turn.advance(Math.abs(turned));
        this.turning += ((turned * Math.PI) / 180 / dt - this.turning) * (1 - Math.exp(-SMOOTHING * dt));
        this.direction = unit.direction;
        if (turned) {
            this.setHeading(unit.direction);
        }
    }
    private notice(length: number, dt: number): void {
        if (length > 0.01) {
            this.started = !this.moving && this.still > REST_SECONDS;
            this.moving = true;
            this.still = 0;
            this.lastSpeed = this.speed;
            return;
        }
        this.still += dt;
        if (this.moving && this.still > STILL_SECONDS) {
            this.moving = false;
            this.stopped = true;
        }
    }
    private setHeading(degrees: number): void {
        const angle = (degrees * Math.PI) / 180;
        this.dirX = -Math.sin(angle);
        this.dirZ = -Math.cos(angle);
    }
}
function createTraction({ id, profile: { drive, heft } }: TrafficUnit): Traction {
    // Legs have no more power for their weight than a heavy tank.
    return drive === Drive.Boots || drive === Drive.Paws ? new Traction(1, id, FOOT_ROOM) : new Traction(heft, id);
}
/** Remembers units while they are on the screen, and only so many. */
export class Roster {
    readonly movers = new Map<number, Mover>();
    private seen = new Set<number>();
    constructor(readonly limit: number) { }
    /** Call for every visible unit, then `sweep`. False if the unit is not known yet and there is room for it. */
    keep(id: number): boolean {
        this.seen.add(id);
        return this.movers.has(id) || this.movers.size >= this.limit;
    }
    add(unit: TrafficUnit): void {
        this.movers.set(unit.id, new Mover(unit));
    }
    /** Forgets everybody who was not seen since the last call. */
    sweep(): void {
        for (const id of this.movers.keys()) {
            if (!this.seen.has(id)) {
                this.movers.delete(id);
            }
        }
        this.seen.clear();
    }
    clear(): void {
        this.movers.clear();
        this.seen.clear();
    }
}
