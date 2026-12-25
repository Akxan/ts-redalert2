import { SUN_DIRECTION } from "@/engine/view3d/light/Sun";
import type { LampBatches, LampSink } from "../../core/LampLight";
import type { DustClouds } from "./DustClouds";
import { DARKEST } from "./dustShader";
/** World units per place of the map of shade, and places per side. It repeats itself, so it has no edge. */
const CELL = 180;
const CELLS = 64;
/** Difference in height that puts one cloud below the other. */
const APART = 130;
/** How well dust keeps the sun from what is below it. */
const SHADING = 0.75;
/** Fires and lamps that are thrown on the dust at once, and how much further than on solid things their light is seen on it. */
const MOST_LAMPS = 14;
const LAMP_FIELDS = 7;
const LAMP_REACH = 1.35;
const LAMP_LIGHT = 0.95;
/**
 * The light on the dust: how much of the sun the clouds leave each other, how dark the shadow of each of them may be so that all of
 * them together never make a black hole, and what fires and lamps throw on them. Everything is worked out per cloud, not per pixel.
 */
export class DustLight implements LampSink {
    /** Of every cloud: what lamps add to it. */
    readonly glow: Float32Array;
    private readonly sums = new Float32Array(CELLS * CELLS);
    private readonly heights = new Float32Array(CELLS * CELLS);
    private readonly lamps = new Float32Array(MOST_LAMPS * LAMP_FIELDS);
    private count = 0;
    private weakest = 0;
    constructor(private readonly clouds: DustClouds) {
        this.glow = new Float32Array(clouds.capacity * 3);
    }
    /** @param dt Seconds, light changes softly */
    update(dt: number, batches: LampBatches | undefined): void {
        this.shade(dt);
        this.count = 0;
        batches?.forEach((batch) => batch.light(this));
        this.shine();
    }
    /** A lamp as `Lamps` of the 3D view gets it. The strongest ones are kept. */
    add(x: number, y: number, z: number, reach: number, color: number, strength: number): void {
        const { lamps } = this, force = strength * reach;
        if (strength < 0.04 || (this.count === MOST_LAMPS && force <= this.forceOf(this.weakest))) {
            return;
        }
        const at = (this.count < MOST_LAMPS ? this.count++ : this.weakest) * LAMP_FIELDS;
        lamps[at] = x;
        lamps[at + 1] = y;
        lamps[at + 2] = z;
        lamps[at + 3] = reach * LAMP_REACH;
        lamps[at + 4] = ((color >> 16) & 255) / 255 * strength;
        lamps[at + 5] = ((color >> 8) & 255) / 255 * strength;
        lamps[at + 6] = (color & 255) / 255 * strength;
        this.weakest = 0;
        for (let i = 1; i < this.count; i++) {
            this.weakest = this.forceOf(i) < this.forceOf(this.weakest) ? i : this.weakest;
        }
    }
    /** 0 to 1, how much dust there is around a place. */
    thicknessAt(x: number, y: number, z: number): number {
        const { sums, heights } = this;
        if (!this.clouds.count) {
            return 0;
        }
        this.find(x, y, z);
        let sum = 0, height = 0;
        for (let k = 0; k < 4; k++) {
            sum += sums[place[k]] * share[k];
            height += heights[place[k]] * share[k];
        }
        return sum > 0.02 ? (1 - Math.exp(-sum)) * Math.max(0, 1 - Math.abs(height / sum - y) / (3 * APART)) : 0;
    }
    private forceOf(lamp: number): number {
        const { lamps } = this, at = lamp * LAMP_FIELDS;
        return Math.max(lamps[at + 4], lamps[at + 5], lamps[at + 6]) * lamps[at + 3];
    }
    /** All clouds that one ray of the sun goes through share a place in the map: where that ray would meet the height 0. */
    private shade(dt: number): void {
        const { sums, heights, clouds } = this, { x, y, z, size, light, dark, age } = clouds;
        sums.fill(0);
        heights.fill(0);
        for (let i = 0; i < clouds.count; i++) {
            const mass = clouds.thicknessOf(i) * coverOf(size[i]);
            this.find(x[i], y[i], z[i]);
            for (let k = 0; k < 4; k++) {
                sums[place[k]] += mass * share[k];
                heights[place[k]] += mass * share[k] * y[i];
            }
        }
        const soon = 1 - Math.exp(-dt * 7);
        for (let i = 0; i < clouds.count; i++) {
            this.find(x[i], y[i], z[i]);
            let sum = 0, height = 0;
            for (let k = 0; k < 4; k++) {
                sum += sums[place[k]] * share[k];
                height += heights[place[k]] * share[k];
            }
            const own = clouds.thicknessOf(i) * coverOf(size[i]), others = Math.max(0, sum - own * 0.5);
            const above = others * Math.min(1, Math.max(0, 0.5 + (height / Math.max(sum, 1e-4) - y[i]) / (2 * APART)));
            const through = Math.exp(-SHADING * above), all = Math.max(sum, 0.05);
            const depth = -Math.log(1 - DARKEST * (1 - Math.exp(-0.9 * all))) / all * 1.5, near = age[i] < 0.1 ? 1 : soon;
            light[i] += (through - light[i]) * near;
            dark[i] += (depth - dark[i]) * near;
        }
    }
    private shine(): void {
        const { clouds: { x, y, z, size, count }, lamps, glow } = this;
        for (let i = 0; i < count; i++) {
            let red = 0, green = 0, blue = 0;
            for (let at = 0; at < this.count * LAMP_FIELDS; at += LAMP_FIELDS) {
                const dx = x[i] - lamps[at], dy = y[i] - lamps[at + 1], dz = z[i] - lamps[at + 2], reach = lamps[at + 3] + size[i] * 0.5;
                const far = (dx * dx + dy * dy + dz * dz) / (reach * reach);
                if (far < 1) {
                    const near = (1 - Math.sqrt(far)) ** 2;
                    red += lamps[at + 4] * near;
                    green += lamps[at + 5] * near;
                    blue += lamps[at + 6] * near;
                }
            }
            glow[i * 3] = red * LAMP_LIGHT;
            glow[i * 3 + 1] = green * LAMP_LIGHT;
            glow[i * 3 + 2] = blue * LAMP_LIGHT;
        }
    }
    /** The four places around the ray of the sun through a point, and how much each of them counts. */
    private find(x: number, y: number, z: number): void {
        const px = (x - SLANT_X * y) / CELL, pz = (z - SLANT_Z * y) / CELL, column = Math.floor(px), row = Math.floor(pz), fx = px - column, fz = pz - row;
        const left = column & CELLS - 1, right = column + 1 & CELLS - 1, near = (row & CELLS - 1) * CELLS, far = (row + 1 & CELLS - 1) * CELLS;
        place[0] = left + near;
        place[1] = right + near;
        place[2] = left + far;
        place[3] = right + far;
        share[0] = (1 - fx) * (1 - fz);
        share[1] = fx * (1 - fz);
        share[2] = (1 - fx) * fz;
        share[3] = fx * fz;
    }
}
const SLANT_X = SUN_DIRECTION.x / SUN_DIRECTION.y;
const SLANT_Z = SUN_DIRECTION.z / SUN_DIRECTION.y;
const place = [0, 0, 0, 0];
const share = [0, 0, 0, 0];
/** Share of a place in the map that a cloud covers. */
const coverOf = (size: number) => Math.min(1, (size / CELL) ** 2 * 1.6);
