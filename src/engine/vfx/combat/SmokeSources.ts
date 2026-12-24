import type { ParticlePool, ParticleType } from "../core/ParticlePool";
import type { VfxRandom } from "../core/VfxRandom";
export interface SmokeSource {
    type: ParticleType;
    x: number;
    y: number;
    z: number;
    seconds: number;
    /** Particles per second at the start, it fades to nothing. */
    perSecond: number;
    /** Radius of the place it comes from. */
    radius: number;
    /** Upward speed at the start. */
    rise: number;
    size?: number;
    palette?: number;
    /** Moves it along with something. Returns false when that is gone. */
    follow?: (source: SmokeSource) => boolean;
}
interface Running {
    source: SmokeSource;
    left: number;
    clock: number;
}
/** Places that keep smoking for a while: craters, hot barrels, wreckage. */
export class SmokeSources {
    private running: Running[] = [];
    constructor(private particles: ParticlePool, private random: VfxRandom, private capacity: number) { }
    get count(): number {
        return this.running.length;
    }
    add(source: SmokeSource): void {
        if (this.running.length >= this.capacity) {
            this.running.shift();
        }
        this.running.push({ source, left: source.seconds, clock: this.random.next() });
    }
    /** @param detail Share of the full amount of particles for this device */
    update(dt: number, detail: number): void {
        const { random, running } = this;
        for (let i = running.length - 1; i >= 0; i--) {
            const entry = running[i];
            const { source } = entry;
            entry.left -= dt;
            if (entry.left <= 0 || (source.follow && !source.follow(source))) {
                running.splice(i, 1);
                continue;
            }
            const strength = entry.left / source.seconds;
            entry.clock += source.perSecond * strength * detail * dt;
            while (entry.clock >= 1) {
                entry.clock -= 1;
                this.particles.spawn(source.type, source.x + random.spread(source.radius), source.y, source.z + random.spread(source.radius),
                    random.spread(18), source.rise * (0.5 + strength * 0.5) * random.range(0.7, 1.2), random.spread(18),
                    source.size ?? 1, source.palette ?? -1);
            }
        }
    }
    clear(): void {
        this.running.length = 0;
    }
}
