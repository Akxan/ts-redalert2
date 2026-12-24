import * as THREE from "three";
import type { VfxContext } from "../../core/VfxContext";
import type { WarLight } from "../WarLight";
import type { Horizon } from "./Horizon";
/** Seconds between two barrages at the beginning of a war and in a long one. */
const CALM_PAUSE = 70;
const HOT_PAUSE = 24;
const FIRST_PAUSE = 14;
/** Tiles to the guns. The sound needs some seconds for that. */
const DISTANCE: readonly [number, number] = [38, 62];
/** Light of the strongest shot at the edge of the view, by day and at night. */
const DAY = 0.22;
const NIGHT = 0.42;
const COLOR = new THREE.Vector3(1, 0.66, 0.34);
/** How far the light reaches into the picture: 1 is the edge, 0 the middle. */
const DEPTH = -0.1;
const FADE = 6.5;
/** For players who do not want things to flicker. */
const GENTLE_FADE = 1.1;
/** Artillery behind the horizon: its light flickers at one side of the view, the sound comes later. */
export class FarGuns {
    private pause = FIRST_PAUSE;
    private shots = 0;
    private light = 0;
    private shown = 0;
    constructor(private ctx: VfxContext, private war: WarLight, private horizon: Horizon, private isGentle: boolean) { }
    /** True in the frame in which a barrage begins. */
    update(dt: number, tension: number, gloom: number): boolean {
        const { random, signals } = this.ctx;
        const { glow, side } = this.war;
        this.pause -= dt;
        const begins = this.pause <= 0 && !this.shots;
        if (begins) {
            this.shots = random.int(3, 5 + Math.round(4 * tension));
        }
        if (this.pause <= 0) {
            this.shots--;
            this.pause = this.shots ? random.range(0.12, 0.75) : random.range(0.6, 1.5) * (CALM_PAUSE + (HOT_PAUSE - CALM_PAUSE) * tension);
            const strength = random.range(0.3, 1);
            const { x, z } = this.horizon.locate(random.range(...DISTANCE), random.spread(16));
            this.light = Math.max(this.light, strength);
            signals.farAction.emit({ kind: "gun", x, z, strength });
        }
        this.light *= Math.exp(-(this.isGentle ? GENTLE_FADE : FADE) * dt);
        this.shown = this.isGentle ? this.shown + (this.light - this.shown) * Math.min(1, dt * 3) : this.light;
        this.horizon.project(side);
        side.z = DEPTH;
        glow.copy(COLOR).multiplyScalar(this.shown < 0.02 ? 0 : this.shown * (DAY + (NIGHT - DAY) * gloom));
        return begins;
    }
}
