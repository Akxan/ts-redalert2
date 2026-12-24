import { Vector4 } from 'three';
import { BREEZE_ACROSS, BREEZE_ALONG, WAVE_LENGTH } from '@/engine/vfx/terrain/paint/landBreeze';
/** World units between two samples of the gusts at least. A front is about four of them long. */
const FINEST = 380;
/** World units per second of wind at which gusts can be told apart in the grass, and at which they are all that counts. */
const FROM = 170;
const TO = 480;
/** How much faster the wind is in the middle of a gust than between them. */
const GUST = 1.7;
/** World units per second of the small waves in a wind of 100, and how much less than the wind they get faster. */
const RUN = 260;
const RUN_RESPONSE = 0.6;
/** World units per second of wind that presses grass seven tenths of the way to what a storm does, and how flat that is. */
const PRESSING = 900;
const FLATTEST = 0.82;
/** Seconds over which gusts are evened out: they come over the meadow in fronts, not everywhere at once. */
const STEADY_SECONDS = 5;
/** The foot of a tornado. */
export interface Funnel {
    readonly x: number;
    readonly z: number;
    readonly radius: number;
    readonly strength: number;
}
/** What the weather knows about the wind. */
interface Weather {
    readonly gustAt?: (x: number, z: number) => number;
    readonly whirl?: Funnel;
}
const pressOf = (speed: number) => (FLATTEST * speed) / Math.sqrt(speed * speed + PRESSING * PRESSING);
/**
 * Tells the shader of the land where the gusts of the weather are, so that they run over the meadow as one sees them in the trees and
 * the dust. A picture for that would be one too many for the graphics card, so it gets a coarse net of numbers that lies along the wind.
 */
export class MeadowWind {
    readonly uniforms = {
        uBreeze: { value: Array.from({ length: (BREEZE_ALONG * BREEZE_ACROSS) / 4 }, () => new Vector4()) },
        uBreezeWay: { value: new Vector4(1, 0, 0, 0) },
        uBreezeForm: { value: new Vector4(1, 1, 0, 0) },
        uBreezeForce: { value: new Vector4(1, 0, 0, 0) },
        uWhirl: { value: new Vector4(0, 0, 1, 0) },
    };
    /** The tornado, if there is one. */
    funnel?: Funnel;
    /** Radians. The net keeps the direction of the first wind: turned around the far corner of the map it would slide. */
    private direction?: number;
    private speed = 0;
    /**
     * @param focus Middle of the picture on the ground
     * @param reach World units from there to its farthest corner
     * @param dt Seconds, 0 while the match is paused
     */
    update({ gustAt, whirl }: Weather, wind: { readonly x: number; readonly z: number }, focus: { readonly x: number; readonly z: number }, reach: number, dt: number): void {
        const { uBreeze: { value: net }, uBreezeWay: { value: way }, uBreezeForm: { value: form }, uBreezeForce: { value: force }, uWhirl } = this.uniforms;
        this.funnel = whirl;
        if (whirl) {
            uWhirl.value.set(whirl.x, whirl.z, whirl.radius, whirl.strength);
        }
        else {
            uWhirl.value.w = 0;
        }
        const speed = Math.hypot(wind.x, wind.z);
        this.speed += (speed - this.speed) * (this.speed ? 1 - Math.exp(-dt / STEADY_SECONDS) : 1);
        if (this.direction === undefined && speed > 1) {
            this.direction = Math.atan2(wind.z, wind.x);
        }
        const direction = this.direction ?? 0, x = Math.cos(direction), z = Math.sin(direction);
        way.x = x;
        way.y = z;
        if (speed > 1) {
            force.x = wind.x / speed;
            force.y = wind.z / speed;
        }
        force.z = pressOf(this.speed);
        force.w = pressOf(this.speed * GUST) - force.z;
        form.w = (form.w + RUN * (this.speed / 100) ** RUN_RESPONSE * dt) % WAVE_LENGTH;
        const share = Math.min(1, Math.max(0, (this.speed - FROM) / (TO - FROM)));
        form.z = gustAt ? share : 0;
        if (!gustAt || !share) {
            return;
        }
        // The net lies still on the map while the camera moves over it, or the gusts would tremble.
        const stepAlong = Math.max(FINEST, Math.ceil((2 * reach) / (BREEZE_ALONG - 2) / 64) * 64), stepAcross = Math.max(2 * FINEST, Math.ceil((2 * reach) / (BREEZE_ACROSS - 2) / 64) * 64);
        const along = Math.round((focus.x * x + focus.z * z) / stepAlong - BREEZE_ALONG / 2 + 0.5) * stepAlong;
        const across = Math.round((focus.z * x - focus.x * z) / stepAcross - BREEZE_ACROSS / 2 + 0.5) * stepAcross;
        way.z = along;
        way.w = across;
        form.x = 1 / stepAlong;
        form.y = 1 / stepAcross;
        for (let i = 0; i < BREEZE_ALONG * BREEZE_ACROSS; i++) {
            const far = along + (i % BREEZE_ALONG) * stepAlong, aside = across + Math.floor(i / BREEZE_ALONG) * stepAcross;
            net[i >> 2].setComponent(i & 3, gustAt(far * x - aside * z, far * z + aside * x));
        }
    }
}
