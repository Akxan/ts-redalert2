import type { Listener } from "./Listener";
const MAX_FIRES = 16;
const REACH = 150;
/** Share of its time in which a fire dies down to embers. */
const DYING = 0.5;
/** Seconds the common sound takes to follow when the view moves. */
const FOLLOW = 0.4;
interface Fire {
    x: number;
    y: number;
    z: number;
    size: number;
    seconds: number;
    secondsLeft: number;
}
/** Adds up the fires near the view to one crackle, however many there are. */
export class Crackle {
    /** 0 to 1 */
    level = 0;
    pan = 0;
    private fires: Fire[] = [];
    constructor(private listener: Listener, private isRevealed: (x: number, z: number) => boolean) { }
    /**
     * If there are too many, the one that would go out first makes room.
     * @param size 1 = a burning tank
     */
    add(x: number, y: number, z: number, seconds: number, size: number): void {
        const { fires } = this;
        if (fires.length >= MAX_FIRES) {
            const shortest = fires.reduce((least, fire) => (fire.secondsLeft < least.secondsLeft ? fire : least));
            fires.splice(fires.indexOf(shortest), 1);
        }
        fires.push({ x, y, z, size, seconds, secondsLeft: seconds });
    }
    /** @param rain 0 to 1, it puts them out sooner */
    update(seconds: number, rain: number): void {
        const { fires, listener } = this;
        let sum = 0;
        let side = 0;
        for (let i = fires.length - 1; i >= 0; i--) {
            const fire = fires[i];
            fire.secondsLeft -= seconds * (1 + 2 * rain);
            if (fire.secondsLeft <= 0) {
                fires.splice(i, 1);
                continue;
            }
            const { x, y, z } = fire;
            const nearness = listener.getNearness(x, y, z, REACH);
            if (nearness > 0 && this.isRevealed(x, z)) {
                const loudness = nearness * fire.size * Math.min(1, fire.secondsLeft / (fire.seconds * DYING));
                sum += loudness;
                side += loudness * listener.getPan(x, z);
            }
        }
        this.level = 1 - Math.exp(-sum);
        if (sum > 0) {
            this.pan += (side / sum - this.pan) * Math.min(1, seconds / FOLLOW);
        }
    }
}
