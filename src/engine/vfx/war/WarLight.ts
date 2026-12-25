import * as THREE from "three";
import { TheaterType } from "@/engine/TheaterType";
import { EffectsQuality } from "@/performance/quality/VisualQuality";
import { waver } from "../core/fireLight";
import type { VfxContext } from "../core/VfxContext";
import { getGloom } from "../life/gloom";
import { WeatherLayer } from "../weather/layers/WeatherLayer";
import { toPlace } from "../weather/places";
import { CELL, Trace, type WarMap } from "./WarMap";
/** Below the light of the sky (5.5), above the smoke. */
const RENDER_ORDER = 5.45;
export const MAX_LAMPS = 6;
/** Light in the middle of a battle on a bright day, and on a dark one, when there is nothing left to darken. */
const DUSTY = new THREE.Vector3(0.9, 0.79, 0.61);
const DUSTY_SNOW = new THREE.Vector3(0.87, 0.82, 0.76);
const WARM = new THREE.Vector3(1.04, 0.95, 0.82);
const SHADER = `
uniform sampler2D uWar;
uniform vec2 uSize;
uniform float uFloor;
uniform vec3 uTint;
uniform int uCount;
uniform vec3 uLamps[${MAX_LAMPS}];
uniform vec3 uColors[${MAX_LAMPS}];
uniform vec4 uSide;
uniform vec3 uGlow;
uniform float uSolid;
in vec3 vNear;
in vec3 vFar;
in vec2 vScreen;
out vec4 fragColor;
/** The classic view has light in clear rings. */
float ring(float light, float rings) {
    return uSolid > 0.5 ? light : floor(light * rings + 0.5) / rings;
}
void main() {
    vec2 place = mix(vNear, vFar, (uFloor - vNear.y) / (vFar.y - vNear.y)).xz;
    vec3 light = mix(vec3(1.0), uTint, smoothstep(0.0, 0.85, texture(uWar, place / uSize).r));
    for (int i = 0; i < uCount; i++) {
        float nearness = max(0.0, 1.0 - length(place - uLamps[i].xy) * uLamps[i].z);
        light += uColors[i] * ring(nearness * nearness, 10.0);
    }
    float depth = max(0.0, dot(vScreen, uSide.xy) - uSide.z) / (1.42 - uSide.z);
    light += uGlow * ring(depth * depth, 12.0);
    // The blending doubles it, so that the light can also go up.
    fragColor = vec4(light * 0.5, 1.0);
}`;
/** Less than this is not worth a pass over the screen. */
const LEAST_HEAT = 0.04;
/** Share of its strength that an explosion shines with, on average. */
const SHINE = 0.86;
interface Lamp {
    x: number;
    z: number;
    radius: number;
    /** Brightness at the start, 1 doubles the light. */
    strength: number;
    color: THREE.Vector3;
    seconds: number;
    age: number;
}
const center = { x: 0, z: 0 };
/** Light that the war throws on the whole view: dust above battles, big explosions, flares and the glow of a far front. */
export class WarLight {
    /** Glow that comes in from one side of the view: its direction on the screen, y up, and its colour. */
    readonly glow = new THREE.Vector3();
    readonly side = new THREE.Vector4(0, 1, -0.3, 0);
    private layer: WeatherLayer;
    private tint = new THREE.Vector3(1, 1, 1);
    private floor = { value: 0 };
    private count = { value: 0 };
    private lamps: Lamp[] = [];
    private steady: Lamp[] = [];
    /** Place and one over the radius. */
    private places = Array.from({ length: MAX_LAMPS }, () => new THREE.Vector3());
    private colors = Array.from({ length: MAX_LAMPS }, () => new THREE.Vector3());
    private day: THREE.Vector3;
    constructor(private ctx: VfxContext, private map: WarMap) {
        this.day = ctx.source.theater === TheaterType.Snow ? DUSTY_SNOW : DUSTY;
        this.layer = new WeatherLayer({
            vertexShader: `
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
in vec2 corner;
out vec3 vNear;
out vec3 vFar;
out vec2 vScreen;
void main() {
    gl_Position = vec4(corner, 0.0, 1.0);
    vScreen = corner;
    mat4 toWorld = inverse(projectionMatrix * modelViewMatrix);
    vec4 near = toWorld * vec4(corner, -1.0, 1.0);
    vec4 far = toWorld * vec4(corner, 1.0, 1.0);
    vNear = near.xyz / near.w;
    vFar = far.xyz / far.w;
}`,
            fragmentShader: SHADER,
            uniforms: {
                uWar: { value: map.texture }, uSize: { value: new THREE.Vector2(map.columns * CELL, map.rows * CELL) }, uFloor: this.floor,
                uTint: { value: this.tint }, uCount: this.count, uLamps: { value: this.places }, uColors: { value: this.colors },
                uSide: { value: this.side }, uGlow: { value: this.glow },
            },
            renderOrder: RENDER_ORDER, depthTest: false, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor,
        });
        this.layer.mesh.geometry.setAttribute("corner", new THREE.BufferAttribute(new Float32Array([-1, -1, 3, -1, -1, 3]), 2));
        this.layer.mesh.geometry.setIndex([0, 1, 2]);
        ctx.root.add(this.layer.mesh);
    }
    /**
     * Lights up everything around a place, and fades.
     * @param strength 1 doubles the light
     */
    flash(x: number, z: number, radius: number, color: THREE.Vector3, seconds: number, strength: number): void {
        const lamp = { x, z, radius, color, seconds, strength, age: 0 };
        if (this.lamps.length < MAX_LAMPS) {
            this.lamps.push(lamp);
            return;
        }
        const weakest = this.lamps.reduce((found, other) => (getBrightness(other) < getBrightness(found) ? other : found));
        if (getBrightness(weakest) < strength) {
            this.lamps[this.lamps.indexOf(weakest)] = lamp;
        }
    }
    /** Lights up everything around a place in the next picture only. */
    shine(x: number, z: number, radius: number, color: THREE.Vector3, strength: number): void {
        this.steady.push({ x, z, radius, color, strength, seconds: Infinity, age: 0 });
    }
    update(dt: number): void {
        const { ctx, lamps, glow, tint, steady } = this;
        const { view, ground, quality } = ctx;
        for (let i = lamps.length - 1; i >= 0; i--) {
            lamps[i].age += dt;
            if (lamps[i].age >= lamps[i].seconds) {
                lamps.splice(i, 1);
            }
        }
        this.count.value = Math.min(MAX_LAMPS, steady.length + lamps.length);
        for (let i = 0; i < this.count.value; i++) {
            const lamp = steady[i] ?? lamps[i - steady.length];
            this.places[i].set(lamp.x, lamp.z, 1 / lamp.radius);
            this.colors[i].copy(lamp.color).multiplyScalar(getBrightness(lamp));
        }
        toPlace(view.centerX, view.centerY, center);
        this.floor.value = ground.groundY(center.x, center.z);
        tint.copy(this.day).lerp(WARM, getGloom(ctx, center.x, center.z));
        const isLit = this.count.value > 0 || glow.x + glow.y + glow.z > 0.005;
        steady.length = 0;
        this.layer.show(quality.tier > EffectsQuality.Minimal && (isLit || this.seesBattle()) ? 1 : 0);
    }
    private seesBattle(): boolean {
        const { map, ctx: { view } } = this;
        for (let i = 0; i < 9 && map.peak > LEAST_HEAT; i++) {
            toPlace(view.centerX + ((i % 3) - 1) * view.halfWidth, view.centerY + (Math.floor(i / 3) - 1) * view.halfHeight, center);
            if (map.at(Trace.Heat, center.x, center.z) > LEAST_HEAT) {
                return true;
            }
        }
        return false;
    }
    dispose(): void {
        this.layer.dispose();
    }
}
/** Bright at once, then it goes out evenly: light that goes up and down on its way makes all the ground around an explosion flicker. */
function getBrightness({ x, z, age, seconds, strength }: Lamp): number {
    if (seconds === Infinity) {
        return strength;
    }
    const rest = 1 - age / seconds;
    return SHINE * strength * rest * rest * waver(age, x + z);
}
