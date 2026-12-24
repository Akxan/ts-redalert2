import * as THREE from "three";
import type { PixelStrokes } from "./PixelStrokes";
import { StrokeFx } from "./StrokeFx";
import { SOUND } from "./sonic";
import type { Point } from "./ScreenLine";
/** World units between the arcs of the wave. */
const ARC_DISTANCE = 78;
const ARCS = 4;
const STEPS = 9;
/** Radius of the first arc at the weapon and after a long way, in world units. */
const START_RADIUS = 75;
const FULL_RADIUS = 175;
/** Half the angle of an arc. */
const REACH = 1.15;
const FADE_SECONDS = 0.22;
/** Wave of sound: arcs of compressed air that follow each other, light in front and dark behind. */
export class SonicFx extends StrokeFx {
    private place = new THREE.Vector3();
    private hasPlace = false;
    private fadeStart?: number;
    private isFading = false;
    /** @param getWave Where the projectile is drawn, undefined before it is on the screen */
    constructor(private source: Point, private getWave: () => THREE.Object3D | undefined) {
        super("fx_sonic", ARCS * STEPS * 3);
    }
    /** The projectile has hit something: the wave runs out. */
    finish(): void {
        this.isFading = true;
    }
    protected draw(strokes: PixelStrokes, seconds: number): boolean {
        if (this.isFading) {
            this.fadeStart ??= seconds;
        }
        const faded = this.fadeStart === undefined ? 0 : (seconds - this.fadeStart) / FADE_SECONDS;
        if (faded >= 1) {
            return false;
        }
        const wave = this.isFading ? undefined : this.getWave();
        if (wave) {
            wave.getWorldPosition(this.place);
            this.hasPlace = true;
        }
        if (this.hasPlace) {
            this.strokeWave(strokes, seconds, faded);
        }
        return true;
    }
    private strokeWave(strokes: PixelStrokes, seconds: number, faded: number): void {
        const { source, place } = this;
        const dx = place.x - source.x;
        const dz = place.z - source.z;
        const way = Math.hypot(dx, dz);
        const heading = Math.atan2(dz, dx);
        const pulse = Math.floor(seconds * 15) % 2;
        const size = Math.min(FULL_RADIUS, START_RADIUS + way * 0.12) * (1 + faded * 0.4);
        for (let arc = ARCS - 1; arc >= 0; arc--) {
            const at = way - arc * ARC_DISTANCE;
            const radius = size * (1 - arc * 0.13);
            if (at < 20) {
                continue;
            }
            // The arc bends around a point behind its front.
            const share = (at - radius) / way;
            const center = { x: source.x + dx * share, y: source.y + (place.y - source.y) * Math.max(0, share), z: source.z + dz * share };
            const coverage = (1 - arc * 0.2) * (1 - faded * 0.8);
            this.strokeArc(strokes, center, radius - 15, heading, 2, SOUND.dark, coverage * 0.8);
            this.strokeArc(strokes, center, radius - 7, heading, 1, SOUND.bright, coverage);
            this.strokeArc(strokes, center, radius, heading, arc % 2 === pulse ? 2 : 1, arc ? SOUND.light : SOUND.core, coverage);
        }
    }
    private strokeArc(strokes: PixelStrokes, { x, y, z }: Point, radius: number, heading: number, width: number, color: number, coverage: number): void {
        for (let step = 0; step < STEPS; step++) {
            const a = heading + ((step / STEPS) * 2 - 1) * REACH;
            const b = heading + (((step + 1) / STEPS) * 2 - 1) * REACH;
            // The ends of the front are thinner than its middle.
            const isEnd = step === 0 || step === STEPS - 1;
            strokes.add(x + Math.cos(a) * radius, y, z + Math.sin(a) * radius, x + Math.cos(b) * radius, y, z + Math.sin(b) * radius,
                width, color, isEnd ? coverage * 0.5 : coverage, 14);
        }
    }
}
