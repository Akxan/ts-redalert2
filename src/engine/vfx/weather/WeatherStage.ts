import * as THREE from "three";
import { findGrain, Veil } from "@/engine/view3d/pipeline/Veil";
import { Paving, type Surface } from "../core/GroundModel";
import type { VfxContext } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import type { TileParts } from "../terrain/TileParts";
import { FogField } from "./FogField";
import { GroundTiles } from "./GroundTiles";
import { GustFront } from "./GustFront";
import type { Tone, Uniforms } from "./layers/WeatherLayer";
import { MarkMap } from "./MarkMap";
import { toPlace } from "./places";
import { PuddleMap } from "./PuddleMap";
import { TileMap } from "./TileMap";
import { createNoiseTexture } from "./weatherNoise";
/**
 * What lies on the ground is drawn right above the terrain (-1.5) and below everything that stands on it. The air is drawn
 * above the shadows of units (5) and below the light of explosions (6), so that fire lights up the fog. Flying snow and ice
 * come after the dim light of the sky: they shine in front of dark clouds, and only so white shows on white ground.
 */
export enum Order {
    Ground = -1.45,
    Ice = -1.4,
    Shimmer = 5.1,
    Sheet = 5.2,
    Fog = 5.3,
    Rain = 5.4,
    Motes = 5.45,
    Funnel = 5.47,
    Sky = 5.5,
    Pale = 5.51,
    Glow = 5.52,
    Bow = 5.55,
    Bolt = 5.6
}
export type Tones = readonly [Tone, Tone, Tone, Tone];
/** Dark to light. */
export const STEEL: Tones = [[0.4, 0.463, 0.498], [0.561, 0.62, 0.639], [0.737, 0.784, 0.784], [0.91, 0.937, 0.914]];
export const SNOW: Tones = [[0.525, 0.627, 0.698], [0.702, 0.788, 0.839], [0.859, 0.91, 0.933], [1, 1, 1]];
export const EARTH: Tones = [[0.553, 0.4, 0.161], [0.725, 0.561, 0.278], [0.863, 0.749, 0.49], [0.95, 0.85, 0.6]];
export const DUST: Tones = [[0.43, 0.29, 0.12], [0.62, 0.45, 0.2], [0.8, 0.66, 0.38], [0.93, 0.83, 0.58]];
/** Lookups of pits and standing water per frame on a good device. */
const PUDDLE_LOOKUPS = 450;
const LIGHT_SECONDS = 0.25;
/** What all parts of the weather share: the map as textures, noise, gusts and light. */
export class WeatherStage {
    readonly shared: Uniforms;
    /** Height of the highest ground in pixels. */
    readonly highest: number;
    readonly front: GustFront;
    /** The noise of `uNoise` for the processor. */
    readonly noise: Uint8Array;
    /** Where fog and dust are thin. */
    readonly field = new FogField();
    /** Broken ice and the trail of the tornado. */
    readonly marks: MarkMap;
    /** The player has asked the system for less motion: nothing flickers or wobbles. */
    readonly isGentle = !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    /** What fills the whole air of the 3D view: fog, and dust that the wind chases over the ground. Snow is brighter than the dim light of the sky. */
    readonly veil = new Veil(Order.Fog);
    readonly paleVeil = new Veil(Order.Pale);
    private tiles: TileMap;
    private grounds: GroundTiles;
    private puddles: PuddleMap;
    private light = new THREE.Vector3(1, 1, 1);
    private targetLight = new THREE.Vector3(1, 1, 1);
    private lightClock = LIGHT_SECONDS;
    /** @param windDirection Radians, where the wind blows during the whole match */
    constructor(private ctx: VfxContext, windDirection: number) {
        const { ground, terrain, view, light } = ctx;
        this.tiles = new TileMap(ground, terrain, view);
        this.highest = this.tiles.highest;
        this.grounds = new GroundTiles(ground, light, view, this.highest);
        ctx.root.add(this.veil.cover, this.paleVeil.cover);
        const isBridge = (x: number, z: number) => ground.pavingOf(ground.indexAt(x, z)) === Paving.LowBridge;
        this.puddles = new PuddleMap({
            waterAt: (x, z) => (isBridge(x, z) ? 0 : terrain.waterAt(x, z)),
            reliefAt: (x, z) => terrain.reliefAt(x, z),
            soilAt: (x, z) => terrain.soilAt(x, z),
        }, view, this.highest);
        const noise = createNoiseTexture();
        this.noise = noise.image.data as Uint8Array;
        this.front = new GustFront(ground, this.noise, windDirection);
        this.marks = new MarkMap(ground);
        this.shared = {
            uNoise: { value: noise },
            uTiles: { value: this.tiles.texture },
            uTileCount: { value: new THREE.Vector2(ground.width, ground.height) },
            uHoles: { value: this.field.texture },
            uHoleShift: { value: this.field.shift },
            uPuddles: { value: this.puddles.texture },
            uPuddleCorner: { value: this.puddles.corner },
            uWetBlocks: { value: this.puddles.wetBlocks },
            uLight: { value: this.light },
            uGentle: { value: this.isGentle ? 1 : 0 },
            ...this.front.uniforms,
            ...this.grounds.uniforms,
        };
    }
    /** Whether there is water on the ground in the view that one could see ripples on. */
    get hasPuddles(): boolean {
        return this.puddles.isWet;
    }
    /** Whether there is a sea, a lake or a river in the view, for what the wind tears off it. */
    get hasWater(): boolean {
        return this.grounds.hasWater;
    }
    /** What the ground looks like at a place: the map calls beaches and fields plain ground. */
    lookAt(x: number, z: number): Surface {
        return this.grounds.lookAt(x, z);
    }
    setParts(parts: TileParts): void {
        this.grounds.setParts(parts);
    }
    /**
     * @param seconds Match time, 0 while paused
     * @param isCovered Whether anything of the weather is drawn on the ground
     */
    update(seconds: number, realSeconds: number, isFoggy: boolean, isCovered: boolean): void {
        const { ground, quality: { tier, fogLayers, weatherDensity } } = this.ctx;
        this.veil.grain = this.paleVeil.grain = findGrain(tier);
        this.veil.follow(viewFrame.stage);
        this.paleVeil.follow(viewFrame.stage);
        if (ground.motion.turned.length) {
            this.puddles.hurry();
            ground.motion.turned.filter((index) => ground.looseOf(index)).forEach((index) => this.marks.wipe(index % ground.width, Math.floor(index / ground.width)));
        }
        this.tiles.update(realSeconds, fogLayers > 0 && isFoggy);
        this.grounds.update(realSeconds, !this.ctx.models.isShown);
        this.updateLight(realSeconds);
        if ((isCovered || this.marks.isUsed) && seconds > 0 && fogLayers > 0) {
            this.puddles.update(seconds, Math.round(PUDDLE_LOOKUPS * weatherDensity));
        }
    }
    /** Call after the GL context was lost. */
    invalidate(): void {
        this.marks.invalidate();
        this.grounds.invalidate();
    }
    dispose(): void {
        this.veil.dispose(viewFrame.stage);
        this.paleVeil.dispose(viewFrame.stage);
        for (const part of [this.tiles, this.grounds, this.puddles, this.front, this.field, this.marks, this.shared.uNoise.value]) {
            part.dispose();
        }
    }
    /** Fog and rain have no light of their own, they take the average of the map in the view. */
    private updateLight(seconds: number): void {
        this.lightClock += seconds;
        if (this.lightClock >= LIGHT_SECONDS) {
            this.lightClock = 0;
            const { view, light } = this.ctx;
            this.targetLight.set(0, 0, 0);
            for (let i = 0; i < 9; i++) {
                const { x, z } = toPlace(view.centerX + ((i % 3) - 1) * view.halfWidth * 0.6, view.centerY + (Math.floor(i / 3) - 1) * view.halfHeight * 0.6);
                const tint = light.tintAt(x, z);
                this.targetLight.x += (tint & 255) / (9 * 128);
                this.targetLight.y += ((tint >> 8) & 255) / (9 * 128);
                this.targetLight.z += ((tint >> 16) & 255) / (9 * 128);
            }
        }
        this.light.lerp(this.targetLight, 1 - Math.exp(-seconds * 4));
    }
}
