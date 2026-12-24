import { MapLighting } from '@/data/map/MapLighting';
import { LightingFx } from './LightingFx';
/** Every step lights the whole map anew, so they are few and far apart. */
const FADE_STEPS = 4;
const FADE_SECONDS = 1.2;
const ROLL_SECONDS = 1.3;
/** Change of the ambient light while the clouds roll by. */
const ROLL = [0, -0.05, 0.02, -0.07, -0.02, 0.03];
/** The map gets dark in steps, the dark rolls with the clouds, and it clears up in steps. */
export class LightningStormFx extends LightingFx {
    private cloudAnims: any[] = [];
    private base?: MapLighting;
    /** Match time, stands still while the match is paused. */
    private seconds = 0;
    private lastTime?: number;
    private endSeconds?: number;
    private step = 0;
    private roll = 0;
    constructor(private durationGameSeconds: number, private ionLighting: MapLighting) {
        super();
    }
    waitForCloudAnim(anim: any): void {
        this.cloudAnims.push(anim);
    }
    update(time: number, gameSpeed: number): {
        done: boolean;
        updated: boolean;
    } {
        this.base ??= new MapLighting().copy(this.mapLighting);
        this.seconds += ((time - (this.lastTime ?? time)) / 1000) * gameSpeed;
        this.lastTime = time;
        const { seconds } = this;
        if (this.endSeconds === undefined && seconds > this.durationGameSeconds && this.cloudAnims.every(anim => anim.isAnimFinished())) {
            this.endSeconds = seconds;
        }
        const left = this.endSeconds === undefined ? 1 : 1 - (seconds - this.endSeconds) / FADE_SECONDS;
        const step = Math.ceil(Math.min(1, 0.01 + seconds / FADE_SECONDS, left) * FADE_STEPS);
        const roll = step < FADE_STEPS ? 0 : ROLL[Math.floor(seconds / ROLL_SECONDS) % ROLL.length];
        const updated = left > 0 && (step !== this.step || roll !== this.roll);
        if (updated) {
            this.step = step;
            this.roll = roll;
            this.apply(step / FADE_STEPS, roll);
        }
        return { done: left <= 0, updated };
    }
    private apply(share: number, roll: number): void {
        const { mapLighting, ionLighting, base } = this;
        for (const key of ['level', 'ambient', 'red', 'green', 'blue', 'ground'] as const) {
            mapLighting[key] = base![key] + (ionLighting[key] - base![key]) * share;
        }
        mapLighting.ambient += roll;
        mapLighting.forceTint = ionLighting.forceTint;
    }
}
