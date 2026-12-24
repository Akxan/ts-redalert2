import * as THREE from "three";
import { PIXEL_IN_WORLD, PIXEL_RISE } from "../../core/SpriteBatch";
import { viewFrame } from "../../core/ViewFrame";
import { toGlsl, MAP_PIXELS, MAP_PLACES, QuadLayer, type Tone } from "./WeatherLayer";
/** From the outer edge to the inner one, as the sun has it. */
const SPECTRUM: readonly Tone[] = [
    [0.85, 0.06, 0.05], [1, 0.3, 0.02], [1, 0.62, 0.03], [0.95, 0.92, 0.1], [0.4, 0.95, 0.12], [0.08, 0.85, 0.35], [0.05, 0.72, 0.8], [0.1, 0.4, 1], [0.27, 0.16, 0.95], [0.5, 0.1, 0.85],
];
/** Radii in the sky: the bow from 40.6 to 42.4 degrees, a second one in the reverse order from 50.4 to 53.6. */
const RED = 42.4;
const BOW = [40.6 / RED, 1] as const;
const SECOND = [50.4 / RED, 53.6 / RED] as const;
/** The sky is a little brighter inside the bow. */
const GLOW_INSIDE = 0.8;
const SEGMENTS = 40;
/** Pieces of one colour, in pixels. */
const BLOCK = 2;
/** Share of its radius that the middle of the bow lies below the ground in the 3D view, and pixels per tile. */
export const SUNK = 0.34;
const PIXELS_PER_TILE = 256 / PIXEL_IN_WORLD;
const VERTEX_SHADER = `
uniform vec3 uBow;
/** In the 3D view: the place on the map below its middle, and the direction in which it stands there, in tiles. Height of the ground in pixels. */
uniform vec4 uStand;
uniform float uFoot;
in vec2 corner;
out vec2 vAt;
${MAP_PIXELS}
${MAP_PLACES}
void main() {
    float angle = (float(gl_InstanceID) + corner.x) / ${SEGMENTS}.0 * 3.14159265;
    float radius = uBow.z * mix(${GLOW_INSIDE}, ${(SECOND[1] + 0.03).toFixed(4)}, corner.y);
    vAt = vec2(cos(angle), -sin(angle)) * radius;
    if (uSolid > 0.5) {
        // Upright in the landscape. Hills and houses stand in front of it or behind it.
        vec2 place = fromTile(uStand.xy + uStand.zw * vAt.x / ${PIXELS_PER_TILE.toFixed(3)});
        float height = uFoot - (vAt.y + uBow.z * ${SUNK}) * ${(PIXEL_IN_WORLD / PIXEL_RISE).toFixed(5)};
        gl_Position = vec4(toClip(lift(place, height)), toDepth(place, height, 0.0), 1.0);
        return;
    }
    gl_Position = vec4(toClip(uBow.xy + vAt), 0.0, 1.0);
}`;
const FRAGMENT_SHADER = `
uniform sampler2D uNoise;
uniform vec3 uBow;
uniform float uStrength;
uniform float uTime;
uniform float uSolid;
in vec2 vAt;
out vec4 fragColor;
const vec3 SPECTRUM[${SPECTRUM.length}] = vec3[${SPECTRUM.length}](${toGlsl(SPECTRUM)});
/** Light of a bow, its colours run into each other. @param at 0 at the first colour, 1 at the last */
vec3 bow(float at) {
    float place = clamp(at, 0.0, 1.0) * ${SPECTRUM.length - 1}.0;
    int index = min(int(place), ${SPECTRUM.length - 2});
    return mix(SPECTRUM[index], SPECTRUM[index + 1], place - float(index)) * smoothstep(-0.12, 0.22, at) * smoothstep(1.16, 0.7, at);
}
void main() {
    vec2 at = uSolid > 0.5 ? vAt : (floor(vAt / ${BLOCK}.0) + 0.5) * ${BLOCK}.0;
    float radius = length(at) / uBow.z;
    float height = -at.y / uBow.z;
    vec3 light = bow((1.0 - radius) / ${(BOW[1] - BOW[0]).toFixed(5)});
    light += bow((radius - ${SECOND[0].toFixed(5)}) / ${(SECOND[1] - SECOND[0]).toFixed(5)}) * 0.3;
    light += vec3(0.16, 0.17, 0.18) * smoothstep(${GLOW_INSIDE}, 0.96, radius) * step(radius, ${BOW[0].toFixed(5)});
    if (uSolid > 0.5) {
        // Light in falling drops: pale colours that run into each other, and nothing where it touches the ground.
        float veil = textureLod(uNoise, vec2(atan(at.y, at.x) * 0.9 + uTime * 0.004, radius * 0.7 + uTime * 0.02), 0.0).r;
        light = mix(light, vec3(dot(light, vec3(0.38, 0.42, 0.2))), 0.32) * uStrength * (0.6 + 0.6 * veil) * smoothstep(${SUNK}, ${SUNK + 0.26}, height);
        fragColor = vec4(light, 1.0 - 0.4 * max(light.r, max(light.g, light.b)));
        return;
    }
    // It is as bright as the rain that carries it is thick, and it fades towards its feet.
    float rain = textureLod(uNoise, vec2(atan(at.y, at.x) * 0.9 + uTime * 0.004, uTime * 0.011), 0.0).r;
    float share = uStrength * (0.55 + 0.75 * rain) * smoothstep(0.0, 0.24, height);
    vec3 color = floor(light * share * 64.0 + 0.5) / 64.0;
    // On bright sand it would only be white if it did not take a little of what is behind it.
    fragColor = vec4(color, 1.0 - 0.6 * max(color.r, max(color.g, color.b)));
}`;
/** A bow in the rain with a faint second one around it. It stands upright at a place of the map. */
export class RainbowLayer extends QuadLayer {
    constructor(noise: THREE.IUniform, renderOrder: number) {
        super({
            vertexShader: VERTEX_SHADER,
            fragmentShader: FRAGMENT_SHADER,
            uniforms: { uNoise: noise, uBow: { value: new THREE.Vector3(0, 0, 1) }, uStand: { value: new THREE.Vector4(0, 0, 1, 0) }, uFoot: { value: 0 }, uStrength: { value: 0 }, uTime: { value: 0 } },
            renderOrder,
            depthTest: false,
        });
    }
    /**
     * Where it stands in the 3D view.
     * @param x Below its middle, in tiles
     * @param acrossX Direction of its feet, length 1
     * @param ground Height there in pixels
     */
    stand(x: number, z: number, acrossX: number, acrossZ: number, ground: number): void {
        this.uniforms.uStand.value.set(x, z, acrossX, acrossZ);
        this.uniforms.uFoot.value = ground;
    }
    /**
     * @param x Middle of the circle in map pixels
     * @param radius Pixels
     * @param strength 0 to 1, how much light it adds
     */
    update(time: number, x: number, y: number, radius: number, strength: number): void {
        const { uBow, uStrength, uTime } = this.uniforms;
        uBow.value.set(x, y, radius);
        uStrength.value = strength;
        uTime.value = time;
        (this.mesh.material as THREE.Material).depthTest = viewFrame.isSolid;
        this.show(strength > 0.005 ? SEGMENTS : 0);
    }
}
