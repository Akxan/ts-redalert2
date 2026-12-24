import { GRAVITY, PACE } from '../proportions';
import { chance } from './blocks';
import type { PieceSink } from './PiecePen';
/** Seconds until the pieces go, and in which they get smaller until they are gone. */
const LYING = 0.9;
const GOING = 0.7;
/** World units per second at which they are thrown to the sides and upwards. */
const PUSH = 230 * PACE;
const LIFT = 420 * PACE;
/** Share of its speed that a piece keeps when it hits the ground. */
const BOUNCE = 0.28;
const MOST = 700;
/** kind, colour, place, size, rotation, row of the player's colour, speed, axis of its spin times half of its speed */
interface Bit {
    kind: number; paint: number; team: number;
    x: number; y: number; z: number;
    long: number; high: number; wide: number;
    qx: number; qy: number; qz: number; qw: number;
    vx: number; vy: number; vz: number;
    sx: number; sz: number;
}
/** What stood of an unfinished building when it was destroyed: walls, beams, boards and the crane come down. */
export class Wreckage implements PieceSink {
    private readonly bits: Bit[] = [];
    private age = 0;
    /** @param x @param z Middle of the building @param ground Height of the ground there */
    constructor(private readonly x: number, private readonly z: number, private readonly ground: number) { }
    get isFull(): boolean {
        return this.bits.length >= MOST;
    }
    add(kind: number, paint: number, x: number, y: number, z: number, long: number, high: number, wide: number, qx: number, qy: number, qz: number, qw: number, team: number): void {
        const { bits } = this, n = bits.length;
        if (this.isFull) {
            return;
        }
        const dx = x - this.x, dz = z - this.z, away = Math.hypot(dx, dz) || 1, push = PUSH * (0.3 + chance(n, 1, 0)), spin = (chance(n, 2, 0) - 0.5) * 7;
        bits.push({
            kind, paint, team, x, y, z, long, high, wide, qx, qy, qz, qw, vx: dx / away * push, vy: LIFT * (chance(n, 3, 0) - 0.35), vz: dz / away * push,
            sx: dz / away * spin / 2, sz: -dx / away * spin / 2,
        });
    }
    /** @returns Is there anything left? */
    show(dt: number, sink: PieceSink): boolean {
        this.age += dt;
        const size = Math.min(1, (LYING + GOING - this.age) / GOING);
        if (size <= 0) {
            return false;
        }
        for (const bit of this.bits) {
            this.move(bit, dt);
            const { kind, paint, x, y, z, long, high, wide, qx, qy, qz, qw, team } = bit;
            sink.add(kind, paint, x, y, z, long * size, high * size, wide * size, qx, qy, qz, qw, team);
        }
        return true;
    }
    private move(bit: Bit, dt: number): void {
        const { qx, qy, qz, qw, sx, sz } = bit, floor = this.ground + Math.min(bit.high, bit.wide, bit.long) / 2;
        bit.vy -= GRAVITY * dt;
        bit.x += bit.vx * dt;
        bit.y += bit.vy * dt;
        bit.z += bit.vz * dt;
        if (bit.y < floor && bit.vy < 0) {
            bit.y = floor;
            bit.vy *= -BOUNCE;
            bit.vx *= 0.5;
            bit.vz *= 0.5;
            bit.sx *= 0.4;
            bit.sz *= 0.4;
        }
        // Turns around a level axis.
        const x = qx + (sx * qw - sz * qy) * dt, y = qy + (sz * qx - sx * qz) * dt, z = qz + (sz * qw + sx * qy) * dt, w = qw - (sx * qx + sz * qz) * dt, one = 1 / Math.sqrt(x * x + y * y + z * z + w * w);
        bit.qx = x * one;
        bit.qy = y * one;
        bit.qz = z * one;
        bit.qw = w * one;
    }
}
