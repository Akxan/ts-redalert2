import { LightingFx, LightingFxPriority } from './LightingFx';
const GLARE = 1.5;
const RISE_SECONDS = 0.3;
const FALL_START_SECONDS = 3.3;
const FALL_SECONDS = 0.5;
/** Every step lights the whole map anew, so they are few. */
const STEPS = 5;
/** Glare of a nuclear explosion over the whole map. */
export class NukeLightingFx extends LightingFx {
    private initialAmbient?: number;
    /** Match time, stands still while the match is paused. */
    private seconds = 0;
    private lastTime?: number;
    constructor() {
        super();
        this.priority = LightingFxPriority.High;
    }
    update(time: number, gameSpeed: number): {
        done: boolean;
        updated: boolean;
    } {
        this.initialAmbient ??= this.mapLighting.ambient;
        this.seconds += ((time - (this.lastTime ?? time)) / 1000) * gameSpeed;
        this.lastTime = time;
        const { seconds } = this;
        const glare = Math.min(1, seconds / RISE_SECONDS, 1 - (seconds - FALL_START_SECONDS) / FALL_SECONDS);
        const ambient = this.initialAmbient + (GLARE * Math.max(0, Math.ceil(glare * STEPS))) / STEPS;
        const updated = ambient !== this.mapLighting.ambient;
        this.mapLighting.ambient = ambient;
        return { done: seconds >= FALL_START_SECONDS + FALL_SECONDS, updated };
    }
}
