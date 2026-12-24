import * as THREE from "three";
import { Surface } from "../../core/GroundModel";
import { viewFrame } from "../../core/ViewFrame";
import type { ViewWindow } from "../../core/ViewWindow";
import { landCovers } from "../../terrain/paint/LandCovers";
import { Face } from "../GroundTiles";
import { GroundLayer } from "./GroundLayer";
import type { Uniforms } from "./WeatherLayer";
/** Share of the ground that counts as the bottom of a dried up puddle. */
const MUDDY = 0.2;
const FRAGMENT_SHADER = `
uniform float uParched;
uniform float uHeat;
uniform float uTime;
uniform vec3 uView;
/** Plates of dry mud: distance to the crack between them, and a number for each. */
vec2 plates(vec2 at) {
    vec2 cell = floor(at);
    vec2 best = vec2(9.0);
    float number = 0.0;
    for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
            ivec2 other = ivec2(cell) + ivec2(x, y);
            vec2 away = vec2(other) + 0.1 + 0.8 * vec2(hash(ivec3(other, 51)), hash(ivec3(other, 52))) - at;
            float far = dot(away, away);
            if (far < best.x) {
                best = vec2(far, best.x);
                number = hash(ivec3(other, 53));
            }
            else {
                best.y = min(best.y, far);
            }
        }
    }
    return vec2(sqrt(best.y) - sqrt(best.x), number);
}
/** The sky that seems to lie on a hot road like water. In the classic view it moves away from whoever comes close. */
bool mirage() {
    float far = uSolid > 0.5 ? 0.6 : (uView.y - pixel.y) / uView.z;
    // The hot air shifts the rows against each other.
    float row = floor(pixel.y);
    float waver = textureLod(uNoise, vec2(row / 46.0 + uTime * 0.5, uTime * 0.11), 0.0).a - 0.5;
    vec2 seen = vec2(pixel.x + floor(waver * 22.0 + 0.5), row);
    float pool = textureLod(uNoise, seen / fineness() / vec2(420.0, 84.0) + 0.21, 0.0).r;
    float share = (pool - 1.0 + uHeat * 0.2 + min(far, 1.0) * 0.28) * 5.0;
    if (far < 0.15 || share < 0.0) {
        return false;
    }
    // At its edge the road shines through, and a dark line parts it from the sky.
    float spark = hash(ivec3(int(floor(seen.x / 4.0)), int(row), int(floor(uTime * 5.0))));
    vec3 sky = share < 0.12 ? vec3(0.08, 0.16, 0.36) : share > 0.3 && spark > 0.94 ? vec3(1.2) : mix(vec3(0.2, 0.52, 0.98), vec3(0.66, 0.9, 1.25), smoothstep(0.2, 0.8, share));
    // It has its light from the sky above it, not from the hot ground.
    lay(sky * dot(vLight, vec3(0.33)), (share < 0.12 ? 0.3 : 0.52) * uHeat);
    return true;
}
void main() {
    locate();
    if (isBare) {
        discard;
    }
    if (surface == ${Surface.Hard}) {
        if (uHeat < 0.05 || !mirage()) {
            discard;
        }
        return;
    }
    float rough = grain();
    vec4 lumps = textureLod(uNoise, tile / 8.0, 0.0);
    float level = hollow();
    if ((vCode & ${Face.Ramp}) == 0 && level + (rough - 0.5) * 0.03 < uParched * ${MUDDY}) {
        // Here a puddle has dried up.
        vec2 plane = vec2(tile.x - tile.y, tile.x + tile.y) * 30.0;
        vec2 plate = plates(plane / 11.0 + (lumps.rg - 0.5) * 1.4);
        float deep = 1.0 - level / ${MUDDY};
        float strength = clamp(uParched * 1.6 - level * 3.2, 0.0, 1.0);
        if (plate.x < 0.09 + deep * 0.07) {
            lay(vec3(0.24, 0.16, 0.1) * vLight, 0.78 * strength);
        }
        else {
            vec3 clay = plate.y > 0.62 ? vec3(0.75, 0.64, 0.45) : plate.y > 0.28 ? vec3(0.68, 0.56, 0.38) : vec3(0.6, 0.48, 0.32);
            // The edges of the plates roll up and catch the light.
            lay((plate.x < 0.24 ? clay * 1.16 : clay) * vLight, 0.78 * strength);
        }
        return;
    }
    if (surface != ${Surface.Grass}) {
        discard;
    }
    float dry = uParched * 1.25 - lumps.r * 0.55 - rough * 0.25;
    if (dry < 0.0) {
        discard;
    }
    int column = int(pixel.x);
    float blade = hash(ivec3(column, int(floor((pixel.y + hash(ivec3(column, 3, 1)) * 3.0) / 3.0)), 61));
    vec3 straw = blade > 0.78 ? vec3(0.86, 0.76, 0.42) : blade > 0.3 ? vec3(0.68, 0.58, 0.24) : vec3(0.42, 0.33, 0.12);
    lay(straw * vLight, min(0.62, dry * 0.75 + 0.1));
}`;
/** What a heat wave does to the ground: yellow grass, cracked mud where puddles were, false water on far roads. The land of the 3D view dries out itself. */
export class ParchedLayer extends GroundLayer {
    constructor(private seen: ViewWindow, highest: number, shared: Uniforms, renderOrder: number) {
        super(seen, highest, {
            surfaces: [Surface.Soil, Surface.Grass, Surface.Hard, Surface.Sand],
            fragmentShader: FRAGMENT_SHADER,
            uniforms: { ...shared, uParched: { value: 0 }, uHeat: { value: 0 }, uTime: { value: 0 }, uView: { value: new THREE.Vector3() } },
            renderOrder,
        });
    }
    /**
     * @param parched 0 to 1, how dry the ground is
     * @param heat 0 to 1, hot air right now
     */
    update(time: number, parched: number, heat: number): void {
        const { uParched, uHeat, uTime, uView } = this.uniforms;
        landCovers.parched = uParched.value = parched;
        uHeat.value = heat;
        uTime.value = time % 1024;
        uView.value.set(this.seen.centerX, this.seen.centerY, this.seen.halfHeight);
        this.cover((parched > 0.03 || heat > 0.05) && !viewFrame.isSolid);
    }
}
