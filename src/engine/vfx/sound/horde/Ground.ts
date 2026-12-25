import { SoundLoop } from "../SoundLoop";
import type { SoundTools } from "../SoundTools";
/** Seconds between two looks at the places, from silence to full loudness, and in which the side follows. */
const LOOK = 0.25, FADE = 0.8, FOLLOW = 0.4;
/** Pixels outside of the view. */
const REACH = 200;
/** Places of one kind that are known at the same time, the oldest ones make room. */
const MOST = 40;
/** World units within which it is the same place, and seconds at the end in which it dies down. */
const SAME = 128, ENDING = 2;
interface Spot {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly size: number;
    left: number;
}
/** Something that lies on the ground for a while and is heard as long: acid that boils, gas that creeps. All places of a kind share one loop. */
export class Ground {
    private readonly spots: Spot[] = [];
    private readonly loop: SoundLoop;
    private look = 0;
    private wanted = 0;
    private goal = 0;
    private pan = 0;
    constructor(name: "acidPool" | "gasHiss", private readonly tools: SoundTools) {
        this.loop = new SoundLoop(name, tools);
    }
    add(x: number, y: number, z: number, radius: number, seconds: number): void {
        const { spots } = this, old = spots.find((spot) => Math.abs(spot.x - x) < SAME && Math.abs(spot.z - z) < SAME);
        if (old) {
            old.left = Math.max(old.left, seconds);
            return;
        }
        if (spots.length >= MOST) {
            spots.shift();
        }
        spots.push({ x, y, z, size: 0.4 + 0.3 * radius, left: seconds });
        this.look = 0;
    }
    /** @param seconds Match time */
    update(seconds: number): void {
        const { spots, loop } = this;
        if (!spots.length && !loop.isPlaying) {
            return;
        }
        this.look -= seconds;
        if (this.look <= 0) {
            this.measure(LOOK);
            this.look = LOOK;
        }
        this.pan += (this.goal - this.pan) * (loop.isPlaying ? 1 - Math.exp(-seconds / FOLLOW) : 1);
        loop.update(seconds, this.wanted, FADE, this.pan);
    }
    stop(): void {
        this.loop.stop();
    }
    private measure(seconds: number): void {
        const { spots, tools: { listener } } = this;
        let sum = 0, side = 0;
        for (let i = spots.length - 1; i >= 0; i--) {
            const spot = spots[i];
            if ((spot.left -= seconds) <= 0) {
                spots.splice(i, 1);
                continue;
            }
            const heard = spot.size * Math.min(1, spot.left / ENDING) * listener.getNearness(spot.x, spot.y, spot.z, REACH);
            sum += heard;
            side += heard * listener.getPan(spot.x, spot.z);
        }
        // Many of them are not much louder than one.
        this.wanted = 1.5 * (1 - Math.exp(-sum));
        this.goal = sum > 0 ? side / sum : this.goal;
    }
}
