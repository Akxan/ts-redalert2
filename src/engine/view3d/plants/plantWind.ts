import { Vector4 } from 'three';
import type { TreeSway } from './TreeSway';
/** World units per second of a storm, 32 m/s: the wind at which `PlantNature.supple` is measured. */
export const STORM = 1650;
/** Seconds over which gusts are evened out. */
const STEADY_SECONDS = 5;
/** From this wind on every tree in the picture gets its own gusts, and below the second one they sleep again. */
const STRONG = [300, 230] as const;
/** What a wind needs to push the boughs seven tenths of the way they can go. */
const STREAMING = 1200;
/** Share of the way that boughs are pushed by a wind, for each unit of its speed. The shader knows the same curve. */
export function getStream(speed: number): number {
    return 1 / Math.sqrt(speed * speed + STREAMING * STREAMING);
}
/**
 * The wind on everything that grows. Its steady part bends all plants on the graphics card and costs nothing. Only what is different
 * at a place (a gust that runs through the wood, a rotor, an explosion, a tornado) is worked out plant by plant, see `TreeSway`.
 */
class PlantWind {
    /** Direction on the ground (x, z), speed as a share of a storm, share by which ice holds everything. */
    readonly uniform = { value: new Vector4(1, 0, 0, 0) };
    /** World units per second, without gusts. */
    x = 0;
    z = 0;
    /** Do the gusts of the weather shake every tree on its own? */
    isStrong = false;
    /** Trees in the picture that something shook in the last frame: they lose leaves. */
    readonly shaken: TreeSway[] = [];
    /** Trees that have come into the picture. Whoever has seen to them empties the list. */
    readonly arrived: TreeSway[] = [];
    frame = 0;
    private isBeginning = true;
    /** Call it once per frame before the trees. @param ice On everything that stands around, 0..1 @param dt Seconds, 0 while the match is paused */
    update(wind: { readonly x: number; readonly z: number }, ice: number, dt: number): void {
        this.shaken.length = 0;
        this.frame++;
        const share = this.isBeginning ? 1 : 1 - Math.exp(-dt / STEADY_SECONDS);
        this.isBeginning = false;
        this.x += (wind.x - this.x) * share;
        this.z += (wind.z - this.z) * share;
        const speed = Math.hypot(this.x, this.z), { value } = this.uniform;
        if (speed > 1) {
            value.x = this.x / speed;
            value.y = this.z / speed;
        }
        value.z = speed / STORM;
        value.w = ice;
        this.isStrong = speed > STRONG[this.isStrong ? 1 : 0];
    }
    clear(): void {
        this.x = this.z = 0;
        this.isStrong = false;
        this.isBeginning = true;
        this.shaken.length = this.arrived.length = 0;
        this.uniform.value.set(1, 0, 0, 0);
    }
}
export const plantWind = new PlantWind();
