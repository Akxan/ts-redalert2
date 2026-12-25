import type { Mover } from "../Mover";
import type { TrafficKit } from "../TrafficKit";
import { Drive } from "../UnitProfile";
import type { SplashKit } from "./SplashKit";
import { getReach } from "./splashPhysics";
/** Seconds until the same vehicle can hit somebody again on the same side. */
const PAUSE = 0.16;
const MAX_HITS = 16;
/** Half the length of a sheet along the way of the vehicle. */
const LENGTH = 90;
/** Seconds that a unit drips after it was hit. */
const DRIPPING = 1.4;
interface Hit {
    victim: Mover;
    seconds: number;
    outX: number;
    outZ: number;
    force: number;
    palette: number;
}
/** Units that stand next to a vehicle in a puddle and get the water. */
export class Bystanders {
    private hits: Hit[] = [];
    private pauses = new Map<number, number>();
    private crowd: ReadonlyMap<number, Mover> = new Map();
    constructor(private kit: TrafficKit, private splash: SplashKit) { }
    /** Call once per frame, before the vehicles splash. */
    update(movers: ReadonlyMap<number, Mover>, dt: number): void {
        this.crowd = movers;
        for (const [id, seconds] of this.pauses) {
            if (seconds > dt) {
                this.pauses.set(id, seconds - dt);
            }
            else {
                this.pauses.delete(id);
            }
        }
        if (!this.hits.length) {
            return;
        }
        this.hits = this.hits.filter((hit) => {
            hit.seconds -= dt;
            if (hit.seconds <= 0) {
                this.drench(hit);
            }
            return hit.seconds > 0;
        });
    }
    /** A sheet leaves (x, z) to the side (outX, outZ). */
    reach(from: Mover, x: number, z: number, outX: number, outZ: number, force: number, palette: number): void {
        const key = from.unit.id * 2 + (outX * from.dirZ - outZ * from.dirX > 0 ? 1 : 0);
        if (force < 0.5 || this.hits.length >= MAX_HITS || this.pauses.has(key)) {
            return;
        }
        const reach = getReach(force);
        for (const victim of this.crowd.values()) {
            const dx = victim.x - x;
            const dz = victim.z - z;
            const out = dx * outX + dz * outZ;
            const along = dx * outZ - dz * outX;
            if (victim === from || out < 8 || out > reach + victim.unit.profile.side || Math.abs(along) > LENGTH || Math.abs(victim.y - from.y) > 60 ||
                victim.unit.silent || victim.unit.profile.drive > Drive.Hover || this.hits.length >= MAX_HITS) {
                continue;
            }
            this.pauses.set(key, PAUSE);
            this.hits.push({ victim, seconds: Math.min(0.5, (out / reach) * 0.45 * force), outX, outZ, force: force * (1 - (0.6 * out) / (reach + 60)), palette });
        }
    }
    private drench({ victim, outX, outZ, force, palette }: Hit): void {
        const { kit, splash } = this;
        const { random, particles } = kit.ctx;
        const { profile } = victim.unit;
        const x = victim.x - outX * profile.side;
        const z = victim.z - outZ * profile.side;
        // It may stand in a crater.
        const y = kit.footing.read(x, victim.y, z).y + Math.min(profile.top * 0.8, 40 + 60 * force) * random.range(0.5, 1);
        particles.spawn(splash.burst, x, y, z, victim.vx * 0.5, 0, victim.vz * 0.5, 1, palette);
        for (let i = kit.amount(4 * force); i > 0; i--) {
            splash.drip(x, y, z, -outX * random.range(20, 90) + random.spread(50), -outZ * random.range(20, 90) + random.spread(50), palette);
        }
        victim.soak(DRIPPING, palette);
    }
}
