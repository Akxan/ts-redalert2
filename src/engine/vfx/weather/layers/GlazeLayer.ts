import * as THREE from "three";
import { Surface } from "../../core/GroundModel";
import { viewFrame } from "../../core/ViewFrame";
import type { ViewWindow } from "../../core/ViewWindow";
import { landCovers } from "../../terrain/paint/LandCovers";
import { MARK_PLACE } from "../../terrain/paint/LandSheet";
import { GroundLayer } from "./GroundLayer";
import { toGlsl, type Uniforms } from "./WeatherLayer";
const ICE = [[0.13, 0.19, 0.23], [0.29, 0.39, 0.45], [0.48, 0.59, 0.65], [0.72, 0.82, 0.86], [0.96, 0.985, 1]] as const;
const FROST = [[0.4, 0.52, 0.48], [0.68, 0.79, 0.77], [0.94, 0.98, 0.98]] as const;
const FRAGMENT_SHADER = `
uniform sampler2D uMarks;
uniform vec2 uTileCount;
${MARK_PLACE}
uniform float uIce;
uniform float uTime;
const vec3 ICE[5] = vec3[5](${toGlsl(ICE)});
const vec3 FROST[3] = vec3[3](${toGlsl(FROST)});
/** Shards of about seven pixels: distance to the gap between them, and a number for each. */
vec2 shards(vec2 at) {
    at /= vec2(8.0, 5.0);
    vec2 cell = floor(at);
    vec2 best = vec2(9.0);
    float number = 0.0;
    for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
            ivec2 other = ivec2(cell) + ivec2(x, y);
            vec2 away = vec2(other) + 0.15 + 0.7 * vec2(hash(ivec3(other, 1)), hash(ivec3(other, 2))) - at;
            float far = dot(away, away);
            if (far < best.x) {
                best = vec2(far, best.x);
                number = hash(ivec3(other, 3));
            }
            else {
                best.y = min(best.y, far);
            }
        }
    }
    return vec2(sqrt(best.y) - sqrt(best.x), number);
}
/** Steps between two tones without a pattern: single pixels at the seam. */
int toStep(float tone, float rough) {
    return int(clamp(floor(tone + (rough - 0.5) * 0.35), 0.0, 4.0));
}
void iceOnWater(float depth, float frozen, float broken, vec4 lumps, float rough) {
    float light = textureLod(uGrain, tile / 13.0, 0.0).b;
    float tone = 2.5 - min(depth, 24.0) * 0.045 + (light - 0.5) * 1.7;
    tone += depth < 0.9 ? 1.1 : 0.0;
    tone += frozen - depth < 0.8 && uIce < 0.97 ? 1.4 : 0.0;
    float crack = abs(textureLod(uGrain, tile / 5.7, 0.0).g - 0.5);
    float fine = abs(textureLod(uGrain, tile / 2.9 + 0.37, 0.0).g - 0.52);
    tone += crack < 0.022 ? 2.4 : fine < 0.014 ? 1.3 : 0.0;
    vec2 at = floor(pixel / fineness());
    vec2 cell = floor(at / vec2(5.0, 4.0));
    float chance = hash(ivec3(cell, 21));
    if (chance < 0.2) {
        // Bubbles of air below the ice.
        vec2 away = at - cell * vec2(5.0, 4.0) - vec2(1.0) - floor(vec2(hash(ivec3(cell, 22)), hash(ivec3(cell, 23))) * 2.0);
        float ring = max(abs(away.x), abs(away.y));
        tone += chance < 0.07 ? (ring == 1.0 && abs(away.x) + abs(away.y) < 2.0 ? 1.6 : 0.0) : (ring < 0.5 ? 1.8 : 0.0);
    }
    if (broken > 0.12) {
        vec2 shard = shards(pixel / fineness() + (lumps.rg - 0.5) * 6.0);
        if (shard.x < broken * 0.3) {
            lay(mix(ICE[0], vec3(0.05, 0.09, 0.12), 0.6) * vLight, 0.88);
            return;
        }
        tone += (shard.y - 0.45) * 2.2 + (shard.x < broken * 0.3 + 0.16 ? 1.3 : 0.0);
    }
    lay(ICE[toStep(tone, rough)] * vLight, 0.88);
}
void main() {
    locate();
    float broken = textureLod(uMarks, markPlace(tile, uTileCount), 0.0).r;
    float rough = grain();
    vec4 lumps = textureLod(uNoise, tile / 9.0, 0.0);
    float frozen = uIce * uIce * 60.0 + (lumps.r - 0.45) * 5.0 * uIce;
    if (puddle > 0.3) {
        if (puddle > frozen) {
            discard;
        }
        iceOnWater(puddle, frozen, broken, lumps, rough);
        return;
    }
    if (isPit) {
        discard;
    }
    float glaze = clamp((uIce + (lumps.r - 0.5) * 0.5) * 2.2 - 0.12, 0.0, 1.0);
    if (surface == ${Surface.Grass}) {
        // Every blade stands stiffly in a sheath of ice.
        float white = glaze * 1.2 - lumps.r * 0.5 - rough * 0.2 - broken * 1.3;
        if (white < 0.0) {
            discard;
        }
        int column = int(pixel.x);
        float blade = hash(ivec3(column, int(floor((pixel.y + hash(ivec3(column, 7, 1)) * 3.0) / 3.0)), 5));
        lay(FROST[blade > 0.82 ? 2 : blade > 0.34 ? 1 : 0] * vLight, min(0.62, white * 0.8 + 0.08));
        return;
    }
    if (glaze < 0.04) {
        discard;
    }
    if (broken > 0.1 && surface != ${Surface.Snow}) {
        // Crushed ice: crumbs, and the wet ground between them.
        float crumb = hash(ivec3(floor(pixel / fineness() / vec2(2.0, 1.0)), 31));
        if (crumb < broken * 0.42 * glaze) {
            lay(ICE[crumb < broken * 0.12 ? 4 : 3] * vLight, 0.82);
            return;
        }
    }
    float sparkle = hash(ivec3(pixel, 41));
    if (sparkle > 0.9965 && fract(sparkle * 970.0 + uTime * 0.35) < 0.3 && broken < 0.3) {
        lay(vec3(1.0) * max(vec3(0.8), vLight), glaze);
        return;
    }
    // The mirrored sky lies still, or its light would run over the ground whenever the camera moves.
    vec2 sky = level();
    float shine = textureLod(uNoise, sky / vec2(620.0, 980.0), 0.0).r + (rough - 0.5) * 0.06 - broken * 0.3;
    float lamp = max(vLight.r, max(vLight.g, vLight.b));
    shine += clamp((lamp - 1.0) * 0.5, -0.05, 0.3);
    if (surface == ${Surface.Snow}) {
        lay(ICE[4] * vLight, shine + (lumps.r - 0.5) * 0.4 > 0.62 ? 0.3 * glaze : 0.0);
        return;
    }
    if (surface != ${Surface.Hard}) {
        float level = hollow();
        tile.x -= 0.07;
        float slope = level - hollow();
        tile.x += 0.07;
        // The hollows are full of ice.
        float seep = glaze * 0.95 - 0.5 + (0.5 - level) * 2.6 + (lumps.r - 0.5) * 0.7 - broken;
        if (seep > 0.32) {
            iceOnWater((seep - 0.32) * 12.0, 40.0, broken, lumps, rough);
        }
        else if (seep > 0.25) {
            lay(ICE[4] * vLight, 0.7 * glaze);
        }
        else {
            // A film of it on all the rest: darker like wet ground, and every bump shines on the side of the light.
            float gloss = slope * 9.0 + (shine - 0.5) * 1.3 + (rough - 0.5) * 0.5;
            lay(gloss > 0.42 ? ICE[4] * vLight : gloss > 0.24 ? ICE[3] * vLight : vec3(0.04, 0.07, 0.1), (gloss > 0.42 ? 0.62 : gloss > 0.24 ? 0.34 : 0.17) * glaze);
        }
        return;
    }
    // A dark mirror. The sky shines in it in level strokes, torn by the ripples in which the water froze.
    int row = int(pixel.y);
    float stroke = hash(ivec3(int(floor((pixel.x + hash(ivec3(row, 43, 0)) * 11.0) / 9.0)), row, 42));
    shine = textureLod(uNoise, sky / vec2(560.0, 620.0), 0.0).r + (shine - 0.5) * 0.3 + (stroke - 0.5) * 0.13 - broken * 0.4;
    float crack = abs(textureLod(uGrain, tile / 6.1, 0.0).g - 0.5);
    if (crack < 0.012) {
        lay(ICE[4] * vLight, 0.55 * glaze);
    }
    else if (shine > 0.68) {
        lay(ICE[4] * vLight, 0.56 * glaze);
    }
    else if (shine > 0.58) {
        lay(ICE[3] * vLight, 0.44 * glaze);
    }
    else if (shine > 0.5) {
        lay(ICE[2] * vLight, 0.34 * glaze);
    }
    else {
        lay(vec3(0.03, 0.05, 0.075), 0.34 * glaze);
    }
}`;
/** Ice of freezing rain on everything that lies flat: mirrors on roads, frozen puddles, white grass. Tracks and shells break it. The land of the 3D view draws it itself. */
export class GlazeLayer extends GroundLayer {
    constructor(view: ViewWindow, highest: number, marks: THREE.Texture, shared: Uniforms, renderOrder: number) {
        super(view, highest, {
            surfaces: [Surface.Soil, Surface.Grass, Surface.Hard, Surface.Rock, Surface.Sand, Surface.Snow],
            fragmentShader: FRAGMENT_SHADER,
            uniforms: { ...shared, uMarks: { value: marks }, uIce: { value: 0 }, uTime: { value: 0 } },
            renderOrder,
        });
        const { x, y } = shared.uTileCount.value as THREE.Vector2;
        landCovers.setTrails(marks, x, y);
    }
    /** @param ice 0 to 1, how thick it is */
    update(time: number, ice: number): void {
        const { uIce, uTime } = this.uniforms;
        landCovers.ice = uIce.value = ice;
        uTime.value = time % 1024;
        this.cover(ice > 0.02 && !viewFrame.isSolid);
    }
}
