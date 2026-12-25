import * as THREE from "three";
import { Surface } from "../../core/GroundModel";
import { viewFrame } from "../../core/ViewFrame";
import type { ViewWindow } from "../../core/ViewWindow";
import { GUST_FRONTS } from "../GustFront";
import { toGroundPixels } from "../places";
import { RIPPLE_DEPTH } from "../PuddleMap";
import { GroundLayer } from "./GroundLayer";
import type { Uniforms } from "./WeatherLayer";
/** Less than that nobody would see. */
const WEAKEST = 0.05;
/** Pixels per second that ripples run over water, compared to the wind. */
const RIPPLE_PACE = 0.22;
const PERIOD = 80000;
const SECONDS_PERIOD = 1000;
const FRAGMENT_SHADER = `
uniform float uForce;
uniform float uSnow;
uniform float uTravel;
uniform float uTime;
uniform vec2 uAlong;
${GUST_FRONTS}
/** Which ripple a pixel belongs to: every one has a place of its own, moves with the wind and is another one after a moment. */
struct Ripple {
    /** Pixels from its middle, y down. */
    vec2 at;
    /** 0 to 1. */
    float age;
    float chance;
    float size;
};
Ripple findRipple(vec2 cell, float pace, int salt) {
    vec2 at = pixel - floor(uTravel * uAlong * fineness() + 0.5);
    int row = int(floor(at.y / cell.y));
    at.x += floor(hash(ivec3(row, salt, 1)) * cell.x * 5.0);
    ivec3 number = ivec3(int(floor(at.x / cell.x)), row, salt);
    float age = uTime * pace + hash(number) * 17.0;
    number.z += int(floor(age)) * 16;
    vec2 middle = floor(vec2(mix(0.3, 0.7, hash(number + ivec3(0, 0, 1))), hash(number + ivec3(0, 0, 2))) * (cell - vec2(0.0, 3.0)) + vec2(0.0, 1.0));
    return Ripple(mod(at, cell) - middle, fract(age), hash(number + ivec3(0, 0, 3)), hash(number + ivec3(0, 0, 4)));
}
/** Water gets dark and rough where the wind falls on it: short level ripples run over it, and on lakes the crests break. */
void ruffle(float gust, bool isLake) {
    gust = clamp(gust + (textureLod(uNoise, tile / 6.0, 0.0).r - 0.5) * 0.4, 0.0, 1.0);
    if (uSolid > 0.5) {
        // Lakes answer to gusts by themselves in the 3D view, see WATER_AIR. Over a puddle run fine waves, side by side.
        if (isLake) {
            discard;
        }
        vec2 at = vec2(tile.x - tile.y, (tile.x + tile.y) * 0.5) * 30.0 - uTravel * uAlong;
        float bent = textureLod(uNoise, tile * 1.7, 0.0).g + textureLod(uNoise, tile * 0.6 + 0.4, 0.0).r;
        float wave = 0.5 + 0.5 * sin(dot(at, uAlong) * 2.1 + bent * 11.0);
        lay(mix(vec3(0.03, 0.08, 0.13), vec3(0.62, 0.79, 0.86), wave * wave * wave) * vLight, gust * (0.2 + 0.2 * wave));
        return;
    }
    if (isLake) {
        Ripple crest = findRipple(vec2(44.0, 13.0), 0.6, 9);
        float reach = (4.0 + 8.0 * crest.size) * smoothstep(0.0, 0.3, crest.age);
        float arc = crest.at.y - floor(crest.at.x * crest.at.x * 0.018);
        // The foam stays behind and falls apart.
        float left = 1.0 - smoothstep(0.35, 1.0, crest.age);
        if (crest.chance < (gust - 0.42) * 0.9 && abs(crest.at.x) < reach && (arc == 0.0 || (arc == 1.0 && abs(crest.at.x) < reach - 2.0)) &&
            hash(ivec3(crest.at, 77)) < left * 1.2) {
            lay((arc == 0.0 ? vec3(0.95, 0.98, 0.99) : vec3(0.7, 0.84, 0.9)) * vLight, arc == 0.0 ? 0.9 : 0.6);
            return;
        }
    }
    Ripple ripple = findRipple(isLake ? vec2(17.0, 4.0) : vec2(9.0, 3.0), isLake ? 1.1 : 1.9, 3);
    float reach = (isLake ? 2.0 + 5.0 * ripple.size : 1.0 + 2.5 * ripple.size) * sin(ripple.age * 3.1416);
    if (ripple.chance < 0.15 + gust * 0.6 && abs(ripple.at.x) < reach) {
        if (ripple.at.y == 0.0) {
            lay(vec3(0.62, 0.79, 0.86) * vLight, 0.22 + gust * 0.34);
            return;
        }
        if (ripple.at.y == 1.0) {
            lay(vec3(0.02, 0.06, 0.1) * vLight, 0.16 + 0.22 * gust);
            return;
        }
    }
    lay(vec3(0.03, 0.08, 0.13) * vLight, floor(gust * 4.0 + 0.5) * 0.06);
}
void main() {
    locate();
    float gust = gustAt(tile) * uForce;
    if (gust < 0.05) {
        discard;
    }
    float depth = surface == ${Surface.Water} ? 9.0 : puddle;
    if (depth > ${RIPPLE_DEPTH}) {
        ruffle(gust, surface == ${Surface.Water});
        return;
    }
    // The meadow of the 3D view bends by itself.
    if (surface != ${Surface.Grass} || uSnow > 0.5 || uSolid > 0.5) {
        discard;
    }
    // Blades that bend show their light side: bands of it run over the grass with the gust.
    float far = uGustWay.w - dot(tile, uGustWay.xy);
    float across = dot(tile, vec2(-uGustWay.y, uGustWay.x));
    float wave = textureLod(uNoise, vec2(far / 11.0, across / 34.0), 0.0).r * 0.7 + textureLod(uNoise, vec2(far / 5.3, across / 15.0), 0.0).g * 0.3;
    // Strokes on the screen that follow the wind.
    vec2 at = vec2(dot(pixel, uAlong), dot(pixel, vec2(-uAlong.y, uAlong.x)));
    float column = floor(at.y);
    float blade = hash(ivec3(int(column), int(floor(at.x / 4.0 + hash(ivec3(int(column), 3, 5)))), 11));
    float bent = (wave - 0.56) * 3.4 + gust * 0.9 - 0.62;
    if (bent > blade * 1.25) {
        lay(vec3(0.76, 0.82, 0.5) * vLight, 0.3 + 0.2 * step(blade, 0.3));
    }
    else if (bent > 0.12) {
        lay(vec3(0.7, 0.76, 0.42) * vLight, bent > 0.4 ? 0.16 : 0.09);
    }
    else if (wave < 0.42 && blade < gust * 0.8) {
        lay(vec3(0.03, 0.06, 0.02) * vLight, 0.26);
    }
    else {
        discard;
    }
}`;
/** What a gust does to the ground it runs over: light bands in the grass, ripples on puddles, ruffled lakes. */
export class GustLayer extends GroundLayer {
    private travel = 0;
    private time = 0;
    /** @param direction Radians, the direction of the fronts */
    constructor(view: ViewWindow, highest: number, private direction: number, shared: Uniforms, renderOrder: number) {
        super(view, highest, {
            surfaces: [Surface.Soil, Surface.Grass, Surface.Hard, Surface.Sand, Surface.Water],
            isOnlyWet: true,
            fragmentShader: FRAGMENT_SHADER,
            uniforms: { ...shared, uForce: { value: 0 }, uSnow: { value: 0 }, uTravel: { value: 0 }, uTime: { value: 0 }, uAlong: { value: null } },
            renderOrder,
        });
        this.uniforms.uAlong.value = new THREE.Vector2();
    }
    /**
     * @param force 0 to 1, how strong the wind is
     * @param speed Pixels per second the air moves
     * @param snow 0 to 1, what covers the grass
     * @param hasPuddles In the 3D view the ripples on them are all that is drawn here
     */
    update(seconds: number, force: number, speed: number, snow: number, hasPuddles: boolean): void {
        this.travel = (this.travel + speed * RIPPLE_PACE * seconds) % PERIOD;
        this.time = (this.time + seconds) % SECONDS_PERIOD;
        this.uniforms.uForce.value = force;
        this.uniforms.uSnow.value = snow;
        this.uniforms.uTravel.value = this.travel;
        this.uniforms.uTime.value = this.time;
        // As the pixels of the ground run, see `GroundLayer`.
        const { x, y } = toGroundPixels(Math.cos(this.direction), Math.sin(this.direction));
        this.uniforms.uAlong.value.set(x, y / 2).normalize();
        this.cover(force > WEAKEST && (hasPuddles || !viewFrame.isSolid));
    }
}
