import * as THREE from "three";
import { Surface } from "../../core/GroundModel";
import { viewFrame } from "../../core/ViewFrame";
import type { ViewWindow } from "../../core/ViewWindow";
import { landCovers } from "../../terrain/paint/LandCovers";
import { MARK_PLACE } from "../../terrain/paint/LandSheet";
import { GroundLayer } from "./GroundLayer";
import type { Uniforms } from "./WeatherLayer";
const FRAGMENT_SHADER = `
uniform sampler2D uMarks;
uniform vec2 uTileCount;
${MARK_PLACE}
/** Dark and light strokes on soil, grass, roads, rock, sand and snow. */
const vec3 DARK[6] = vec3[6](vec3(0.17, 0.11, 0.07), vec3(0.1, 0.14, 0.05), vec3(0.24, 0.21, 0.17), vec3(0.2, 0.18, 0.15), vec3(0.45, 0.35, 0.2), vec3(0.5, 0.56, 0.62));
const vec3 LIGHT[6] = vec3[6](vec3(0.5, 0.38, 0.25), vec3(0.58, 0.61, 0.32), vec3(0.54, 0.49, 0.39), vec3(0.55, 0.5, 0.42), vec3(0.84, 0.72, 0.49), vec3(0.95, 0.97, 1.0));
void main() {
    locate();
    if (isPit) {
        discard;
    }
    vec4 mark = textureLod(uMarks, markPlace(tile, uTileCount), 0.0);
    float rough = textureLod(uNoise, tile / 6.0, 0.0).r;
    float strength = mark.g * 1.3 - rough * 0.35;
    if (strength < 0.03) {
        discard;
    }
    // Strokes along the way the wind took here: the same grains, smeared in that direction.
    vec2 way = mark.ba * 2.0 - 1.0;
    vec2 flow = normalize(vec2(way.x - way.y, (way.x + way.y) * 0.5) + vec2(0.001, 0.0));
    float smear = 0.0;
    for (int i = -5; i <= 5; i++) {
        smear += hash(ivec3(floor(pixel + flow * float(i) * 1.25 + 0.5), 101));
    }
    float tone = (smear / 11.0 - 0.5) * 3.6;
    int kind = min(surface, 5);
    float cover = min(1.0, strength) * (surface == ${Surface.Hard} || surface == ${Surface.Rock} ? 0.45 : 0.72);
    if (tone > 0.22) {
        lay(LIGHT[kind] * vLight, cover);
    }
    else if (tone < -0.2) {
        lay(DARK[kind] * vLight, cover);
    }
    else {
        lay(mix(DARK[kind], LIGHT[kind], 0.4) * vLight, cover * 0.45);
    }
}`;
/** The trail of the tornado: grass laid flat in its turning wind, scoured soil and sand. The land of the 3D view draws it itself. */
export class SweptLayer extends GroundLayer {
    constructor(view: ViewWindow, highest: number, marks: THREE.Texture, shared: Uniforms, renderOrder: number) {
        super(view, highest, {
            surfaces: [Surface.Soil, Surface.Grass, Surface.Hard, Surface.Rock, Surface.Sand, Surface.Snow],
            fragmentShader: FRAGMENT_SHADER,
            uniforms: { ...shared, uMarks: { value: marks } },
            renderOrder,
        });
    }
    update(isUsed: boolean): void {
        landCovers.isTrailed = isUsed;
        this.cover(isUsed && !viewFrame.isSolid);
    }
}
