import * as THREE from "three";
import { EffectsQuality } from "@/performance/quality/VisualQuality";
import { Surface } from "../core/GroundModel";
import type { VfxContext } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import { landPoison, POISON_UNIFORMS } from "../terrain/paint/LandPoison";
import { getTerrainNoise, NOISE_SIZE } from "../terrain/terrainNoise";
import { MAP_PIXELS, WeatherLayer } from "../weather/layers/WeatherLayer";
import type { Contamination } from "./Contamination";
const TILE = 256;
const CAPACITY = 4000;
/** Per cell: its place, the height of its corners, whether it is water. */
const FLOATS = 7;
/** Above the ground, the water and the traces of war, below ore, walls and marks. */
const RENDER_ORDER = -1.28;
const VERTEX_SHADER = `
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
in vec2 corner;
in vec3 aCell;
/** Of the corners (0, 1), (0, 0), (1, 0), (1, 1). */
in vec4 aHeights;
out vec2 vPlace;
out vec2 vMap;
flat out float vWater;
${MAP_PIXELS}
void main() {
    vPlace = aCell.xy + corner * ${TILE}.0;
    vWater = aCell.z;
    float height = corner.x < 0.5 ? (corner.y < 0.5 ? aHeights.y : aHeights.x) : (corner.y < 0.5 ? aHeights.z : aHeights.w);
    vec4 view = modelViewMatrix * vec4(vPlace.x, height, vPlace.y, 1.0);
    // In front of the pictures of the tiles and of what has changed on them.
    view.z += 18.0;
    gl_Position = projectionMatrix * view;
    vMap = toMapPixels(gl_Position.xy / gl_Position.w);
}`;
const FRAGMENT_SHADER = `
uniform sampler2D uNoise;
uniform float uTime;
uniform vec3 uLight;
uniform float uPixel;
${POISON_UNIFORMS}
in vec2 vPlace;
in vec2 vMap;
flat in float vWater;
out vec4 fragColor;
vec4 noiseAt(vec2 p, float size) {
    return textureLod(uNoise, p / size, 0.0);
}
/** How far it is from here to the next crack between two plates of the crust, in world units, and a number of the plate. */
vec2 plateAt(vec2 p, float size) {
    vec2 cell = floor(p / size), inside = p / size - cell;
    vec3 near = vec3(9.0, 9.0, 0.0);
    for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
            vec2 way = vec2(x, y), at = cell + way;
            vec3 r = fract(vec3(at.xyx) * vec3(0.1031, 0.1030, 0.0973));
            r += dot(r, r.yzx + 33.33);
            r = fract((r.xxy + r.yzz) * r.zyx);
            float far = length(way + 0.15 + 0.7 * r.xy - inside);
            near = far < near.x ? vec3(far, near.x, r.z) : vec3(near.x, min(near.y, far), near.z);
        }
    }
    return vec2((near.y - near.x) * 0.5 * size, near.z);
}
void main() {
    // The pixels of the map, as everything has them in this view.
    vec2 way = (floor(vMap) + 0.5 - vMap) * uPixel * vec2(1.0, -1.0);
    vec2 p = vPlace + mat2(dFdx(vPlace), dFdy(vPlace)) * way;
    vec4 poison = poisonAt(p);
    if (poison.g <= 0.0) {
        discard;
    }
    bool isWater = vWater > 0.5;
    vec2 drift = isWater ? vec2(6.0, 4.0) * uTime : vec2(0.0);
    vec4 lumps = noiseAt(p + drift + 333.0, 1900.0), fine = noiseAt(p + drift + 57.0, 520.0), grain = noiseAt(p + drift, 170.0);
    float need = 0.08 + 0.44 * noiseAt(p + 640.0, 1500.0).g + 0.2 * noiseAt(p, 460.0).b;
    float alive = 1.0 - (poison.b > 0.0 ? smoothstep(0.0, 0.2, poison.b * 1.35 - 0.8 * noiseAt(p + 99.0, 2600.0).r - 0.25 * fine.b) : 0.0);
    float dead = smoothstep(0.0, 0.3, poison.g * 1.22 - need) * alive, sick = smoothstep(0.0, 0.32, poison.g * 1.1 - 0.35 * need) * alive;
    float level = clamp(poison.r * (1.0 + 0.14 * breathAt(p)) + 0.4 * poison.a + (poison.r > 0.0 ? 0.5 * ringAt(p) : 0.0), 0.0, 1.0);
    // Four tones of a black and purple crust, or of water with scum on it. Every plate has its own.
    vec2 plate = isWater ? vec2(99.0, 0.5) : plateAt(p + (lumps.rg - 0.5) * 260.0 + (fine.rg - 0.5) * 60.0, 430.0);
    float tone = floor(clamp(1.35 + (lumps.b - 0.5) * 2.6 + (fine.b - 0.5) * 2.2 + (grain.g - 0.5) * 1.2 + (plate.y - 0.5) * 1.8, 0.0, 3.0) + 0.5) / 3.0;
    vec3 crust = isWater ? mix(vec3(0.045, 0.05, 0.05), vec3(0.25, 0.235, 0.15), tone * tone) : mix(vec3(0.055, 0.04, 0.065), vec3(0.24, 0.2, 0.22), tone);
    // At the border rust has eaten into all that grows, in clumps.
    float clump = fine.g * 0.6 + grain.b * 0.4;
    float cover = dead > clump * 0.6 + 0.1 ? (isWater ? 0.8 : 0.9) : 0.0;
    if (cover == 0.0 && sick * 0.8 > clump && !isWater) {
        crust = mix(vec3(0.27, 0.13, 0.05), vec3(0.5, 0.3, 0.12), tone);
        cover = 0.62;
    }
    // Cracks, and pools in the hollows. A dark rim keeps the light apart from what grows beside it.
    float wide = 5.0 + 17.0 * smoothstep(0.45, 0.8, lumps.r) * dead;
    float low = 0.62 * noiseAt(p, 4096.0).r + 0.38 * noiseAt(p / 11.3 + vec2(71.0, 23.0), 256.0).r, depth = 0.33 * sqrt(level) - low;
    float lit = clamp(level * 2.1 - 0.05 - 0.6 * lumps.g, 0.0, 1.0) * step(0.5, dead), heat = 0.0;
    if (cover > 0.7) {
        float crack = step(plate.x, wide), salt = 0.33 * dead - low;
        // Where the poison has stood salts are left on a black bottom.
        crust = !isWater && salt > 0.0 ? (salt < 0.035 && fine.b > 0.45 ? vec3(0.42, 0.39, 0.23) : crust * 0.55) : crust;
        crust *= 1.0 - 0.85 * crack;
        heat = lit * crack * (1.0 - 0.45 * plate.x / wide);
        float skin = smoothstep(0.42, 0.56, noiseAt(p + vec2(6.0, 4.0) * uTime, 420.0).r + 0.12);
        heat = depth > 0.0 && level > 0.05 ? mix(0.5 + 0.5 * level, 0.3, skin) : heat;
        crust *= depth > -0.03 && depth <= 0.0 ? 0.35 : 1.0;
        // In water it glows in veils.
        float veil = abs(noiseAt(p - vec2(9.0, 6.0) * uTime + (lumps.rg - 0.5) * 500.0, 1500.0).r - 0.5);
        heat = isWater ? level * (0.9 * (1.0 - smoothstep(0.0, 0.07, veil)) + 0.25 * smoothstep(0.4, 0.7, lumps.g)) : heat;
    }
    heat = floor(clamp(heat, 0.0, 1.0) * 6.0 + 0.5) / 6.0;
    vec3 color = crust * uLight;
    color = mix(color, poisonColor(heat), min(1.0, heat * 1.5)) + 0.1 * level * dead * uPoisonLight[1] * (1.0 - heat);
    if (cover == 0.0) {
        discard;
    }
    fragColor = vec4(color * cover, 1.0 - cover);
}`;
/**
 * The dead land as the classic view shows it: a sheet over the pictures of the tiles, painted in their pixels. The 3D view has
 * none of it, its painter of the land knows better. One draw call for all of it.
 */
export class DeadSheet extends WeatherLayer {
    private readonly buffer = new THREE.InstancedInterleavedBuffer(new Float32Array(CAPACITY * FLOATS), FLOATS, 1);
    private readonly noise: THREE.DataTexture;
    /** A cell that shows how light the map is. */
    private readonly reference = { x: 0, z: 0 };
    private readonly corners = [0, 0, 0, 0];
    private layout = -1;
    private filled = 0;
    constructor(private readonly ctx: VfxContext, private readonly land: Contamination) {
        const noise = new THREE.DataTexture(getTerrainNoise(), NOISE_SIZE, NOISE_SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
        noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
        noise.magFilter = noise.minFilter = THREE.LinearFilter;
        noise.needsUpdate = true;
        super({
            vertexShader: VERTEX_SHADER, fragmentShader: FRAGMENT_SHADER, renderOrder: RENDER_ORDER,
            uniforms: { ...landPoison.uniforms, uNoise: { value: noise }, uTime: { value: 0 }, uLight: { value: new THREE.Vector3(1, 1, 1) } },
        });
        this.noise = noise;
        const { geometry, buffer } = this, { ground } = ctx;
        buffer.setUsage(THREE.DynamicDrawUsage);
        // Bent along the same diagonal as the ground.
        geometry.setAttribute("corner", new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 1, 1]), 2));
        geometry.setIndex([1, 0, 3, 1, 3, 2]);
        geometry.setAttribute("aCell", new THREE.InterleavedBufferAttribute(buffer, 3, 0));
        geometry.setAttribute("aHeights", new THREE.InterleavedBufferAttribute(buffer, 4, 3));
        for (let index = 0; index < ground.width * ground.height; index++) {
            if (ground.contains(index)) {
                this.reference.x = (index % ground.width + 0.5) * TILE;
                this.reference.z = (Math.floor(index / ground.width) + 0.5) * TILE;
                break;
            }
        }
        ctx.root.add(this.mesh);
    }
    /** @param time Seconds */
    update(time: number): void {
        const { land, uniforms, ctx: { light, quality } } = this;
        if (viewFrame.isSolid || land.isClean) {
            this.show(0);
            return;
        }
        if (this.layout !== land.layout) {
            this.layout = land.layout;
            this.fill();
        }
        const tint = light.tintAt(this.reference.x, this.reference.z);
        uniforms.uLight.value.set((tint & 255) / 128, ((tint >> 8) & 255) / 128, ((tint >> 16) & 255) / 128);
        // Nothing moves in it on the weakest computers.
        uniforms.uTime.value = quality.tier === EffectsQuality.Minimal ? 0 : time % 4096;
        this.show(this.filled);
    }
    override dispose(): void {
        this.mesh.removeFromParent();
        this.noise.dispose();
        super.dispose();
    }
    private fill(): void {
        const { land, buffer, corners, ctx: { ground } } = this, values = buffer.array as Float32Array;
        let count = 0;
        for (const { index, x, z } of land.all) {
            // Cliffs are pictures that stand in front of their cells.
            const surface = ground.contains(index) ? ground.surfaceOf(index) : Surface.Rock;
            if (surface === Surface.Rock || count >= CAPACITY) {
                continue;
            }
            const at = count++ * FLOATS;
            ground.corners(index, corners);
            values[at] = x - TILE / 2;
            values[at + 1] = z - TILE / 2;
            values[at + 2] = surface === Surface.Water ? 1 : 0;
            values.set(corners, at + 3);
        }
        this.filled = count;
        buffer.clearUpdateRanges();
        buffer.addUpdateRange(0, count * FLOATS);
        buffer.needsUpdate = true;
    }
}
