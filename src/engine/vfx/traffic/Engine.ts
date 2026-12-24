import * as THREE from "three";
import type { Mover } from "./Mover";
import { Puff, type TrafficKit } from "./TrafficKit";
import { getGauge } from "./Treads";
import { Drive, type UnitProfile } from "./UnitProfile";
const PUFF_SECONDS = 0.07;
/** So long an engine smokes when it has to get a vehicle going, and what deep mud adds for a heavy one. */
const REV_SECONDS = 0.45;
const STUCK_SECONDS = 0.7;
/** Speed of what spinning tracks and wheels throw out behind them. */
const SPIN = 330;
/** Above this weight the smoke of the engine is black. */
const HEAVY = 0.6;
const FAST = 700;
/** Throttle from which the smoke shows, and seconds between two thick bursts of it. */
const LABOUR = 0.45;
const BURST_SECONDS = 0.2;
const FLAME_CHANCE = 0.35;
/** Size of that flame, 1 = that of an aircraft. */
const PIPE_FIRE = 0.6;
const SIDES = [-1, 1];
const place = new THREE.Vector3();
/** Exhaust, brake dust and the jolt of the own gun. */
export class Engine {
    constructor(private kit: TrafficKit) { }
    update(mover: Mover): void {
        const { clock, unit: { profile } } = mover;
        if (mover.started) {
            mover.revving = REV_SECONDS + STUCK_SECONDS * profile.heft * this.kit.footing.read(mover.x, mover.y, mover.z).mud;
        }
        if (mover.stopped) {
            this.brake(mover);
        }
        if (mover.revving > 0) {
            mover.revving -= clock.length;
            for (let mark = clock.first(PUFF_SECONDS); mark <= clock.last(PUFF_SECONDS); mark++) {
                this.exhaust(mover, 0.35 + 0.65 * profile.heft);
                this.spin(mover, mark);
            }
        }
        else if (mover.traction.effort > LABOUR) {
            this.labour(mover);
        }
    }
    /** Full throttle up a slope: thick smoke in bursts, and now and then a flame. */
    private labour(mover: Mover): void {
        const { clock, traction: { effort }, unit: { profile } } = mover;
        const strength = effort * (0.3 + 0.7 * profile.heft);
        for (let mark = clock.first(PUFF_SECONDS); mark <= clock.last(PUFF_SECONDS); mark++) {
            this.exhaust(mover, strength);
        }
        for (let mark = clock.first(BURST_SECONDS); mark <= clock.last(BURST_SECONDS); mark++) {
            this.exhaust(mover, 3 * strength, true);
            if (profile.heft > HEAVY && this.kit.ctx.random.chance(FLAME_CHANCE * effort)) {
                this.flame(mover);
            }
        }
    }
    /**
     * A heavy gun was fired: the vehicle is pushed back and shakes the dust off the ground.
     * @param dirX Direction of the shot on the ground as a unit vector
     * @param power 1 = a big tank gun
     */
    recoil(x: number, y: number, z: number, dirX: number, dirZ: number, profile: UnitProfile, power: number): void {
        const { kit } = this;
        const { random } = kit.ctx;
        for (let i = kit.amount(3 + 5 * power); i > 0; i--) {
            // Mostly at the back, where the push goes into the ground.
            const angle = Math.atan2(-dirZ, -dirX) + random.spread(2);
            const outX = Math.cos(angle);
            const outZ = Math.sin(angle);
            const px = x + outX * profile.side * 1.15;
            const pz = z + outZ * profile.side * 1.15;
            const footing = kit.footing.read(px, y, pz);
            const speed = random.range(110, 210) * (0.6 + 0.4 * power);
            if (random.chance(Math.min(1, footing.dust * 1.6))) {
                kit.puff(footing, Puff.Usual, px, pz, outX * speed, outZ * speed, 30);
            }
            else if (footing.muddy || footing.wet > 0.35 || footing.flooded) {
                kit.drops(1, footing, px, pz, outX * speed * 0.7, outZ * speed * 0.7, 130);
            }
        }
        const footing = kit.footing.read(x, y, z);
        if (footing.flooded) {
            kit.float(kit.bigRing, footing, x, z);
        }
    }
    /** @param isBurst A thick cloud of a heavy engine */
    private exhaust(mover: Mover, strength: number, isBurst: boolean = false): void {
        const { kit } = this;
        const { random, particles } = kit.ctx;
        const { dirX, dirZ, vx, vz, unit: { profile } } = mover;
        const count = kit.amount(strength);
        if (!count) {
            return;
        }
        const type = profile.heft <= HEAVY ? kit.fumes : isBurst ? kit.belch : kit.soot;
        const pipe = this.findPipe(mover);
        for (let i = 0; i < count; i++) {
            const push = random.range(40, 90);
            particles.spawn(type, pipe.x + random.spread(6), pipe.y, pipe.z + random.spread(6),
                vx * 0.3 - dirX * push, isBurst ? random.range(260, 420) : random.range(70, 130), vz * 0.3 - dirZ * push);
        }
    }
    /** Where an exhaust pipe ends. A model may have several of them. */
    private findPipe(mover: Mover): { x: number; y: number; z: number } {
        const { models, random } = this.kit.ctx, { thing } = mover.unit;
        const model = thing && models.find(thing), count = model?.count("exhaust") ?? 0;
        return count && model!.locate("exhaust", place, random.int(0, count - 1)) || getPipe(mover);
    }
    private flame(mover: Mover): void {
        const { x, y, z } = this.findPipe(mover);
        this.kit.burn(x, y, z, mover.dirX, mover.dirZ, mover.vx, 0, mover.vz, PIPE_FIRE);
    }
    /** Tracks and wheels do not grab in mud: they dig themselves in and throw it out behind them. */
    private spin(mover: Mover, mark: number): void {
        const { kit } = this;
        const { profile } = mover.unit;
        const { dirX, dirZ } = mover;
        const side = SIDES[mark & 1];
        const outX = -dirZ * side;
        const outZ = dirX * side;
        const x = mover.x - dirX * profile.rear * 0.7 + outX * getGauge(profile.side);
        const z = mover.z - dirZ * profile.rear * 0.7 + outZ * getGauge(profile.side);
        const footing = kit.footing.read(x, mover.y, z);
        if (!footing.muddy) {
            return;
        }
        const force = footing.mud * (0.4 + 0.6 * profile.heft);
        kit.ctx.terrain.press(x, z, dirX, dirZ, profile.rear * 0.25, profile.side * (profile.drive === Drive.Tracks ? 0.24 : 0.14), 1.2 * force);
        kit.clods(kit.amount(3.5 * force), footing, x, z, outX * 40 - dirX * SPIN, outZ * 40 - dirZ * SPIN, 290);
        if (kit.amount(0.6 * force)) {
            kit.float(kit.spray, footing, x, z, -dirX * SPIN * 0.4, -dirZ * SPIN * 0.4);
        }
    }
    /** The tracks grab and slide on a little. */
    private brake(mover: Mover): void {
        const { kit } = this;
        const { profile } = mover.unit;
        const { dirX, dirZ } = mover;
        const force = Math.min(1.2, mover.lastSpeed / FAST) * (0.4 + 0.6 * profile.heft);
        for (const side of SIDES) {
            const x = mover.x + dirX * profile.front * 0.8 - dirZ * profile.side * 0.72 * side;
            const z = mover.z + dirZ * profile.front * 0.8 + dirX * profile.side * 0.72 * side;
            const footing = kit.footing.read(x, mover.y, z);
            for (let i = kit.amount(footing.dust * force * 3); i > 0; i--) {
                kit.puff(footing, Puff.Usual, x, z, dirX * mover.lastSpeed * 0.28, dirZ * mover.lastSpeed * 0.28, 40);
            }
            if (footing.puddle) {
                kit.sheet(footing, x, z, dirX, dirZ, force * 0.8);
            }
            else if (footing.mud || footing.snow) {
                kit.clods(kit.amount(force * 2), footing, x, z, dirX * mover.lastSpeed * 0.35, dirZ * mover.lastSpeed * 0.35, 150);
            }
        }
    }
}
/** Where the exhaust pipe ends on the screen. */
function getPipe({ dirX, dirZ, unit }: Mover): { x: number; y: number; z: number } {
    const { profile, position } = unit;
    const back = profile.rear * 0.8;
    const aside = profile.side * 0.45;
    const pipe = { x: position.x - dirX * back - dirZ * aside, y: position.y + profile.top * 0.55, z: position.z - dirZ * back + dirX * aside };
    unit.toDrawn?.(pipe);
    return pipe;
}
