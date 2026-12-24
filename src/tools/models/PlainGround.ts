import * as THREE from 'three';
import { TheaterType } from '@/engine/TheaterType';
import { Surface } from '@/engine/vfx/core/GroundModel';
import { LAND_PAINTER } from '@/engine/vfx/terrain/paint/landPainter';
import { createLandTones } from '@/engine/vfx/terrain/paint/landTones';
import { LandWind } from '@/engine/vfx/terrain/paint/LandWind';
import { WATER_PAINTER } from '@/engine/vfx/terrain/paint/waterSurface';
import { createWaterTones } from '@/engine/vfx/terrain/paint/waterTones';
import { getTerrainNoise, NOISE_SIZE } from '@/engine/vfx/terrain/terrainNoise';
import { createSolidMesh, SolidMaterial } from '@/engine/view3d/material/SolidMaterial';
import type { ViewUniforms } from '@/engine/view3d/pipeline/ViewUniforms';
import { PressMap } from './PressMap';
/** World units from the middle to the edge. */
const REACH = 40000;
const DRIFT_WRAP = 65536;
const VERTEX_SHADER = `
in vec3 position;
uniform vec2 uMiddle;
out vec2 vPlace;
void main() {
    vPlace = position.xz * ${REACH}.0 + uMiddle;
    gl_Position = projectionMatrix * viewMatrix * vec4(vPlace.x, 0.0, vPlace.y, 1.0);
}`;
const LAND_SHADER = `
in vec2 vPlace;
uniform int uKind;
uniform sampler2D uPress;
uniform vec4 uPressArea;
uniform vec4 uClimate;
uniform float uNearer;
int kindAt(vec2 p) {
    return uKind;
}
vec2 beside(vec2 p, vec2 way) {
    return p + way;
}
${LAND_PAINTER}
void main() {
#ifndef SHADOW
    landPlain = true;
    landRain = uClimate.z;
    vec2 at = (vPlace - uPressArea.xy) / uPressArea.zw;
    float soil = all(lessThan(abs(at - 0.5), vec2(0.499))) ? textureLod(uPress, at, 0.0).r : 0.0;
    Ground g = paintLand(vPlace, uKind, soil, uKind == ${Surface.Soil} ? uClimate.y : soil * uClimate.y * 0.8, uClimate.y, uClimate.x);
    gl_FragDepth = gl_FragCoord.z - g.lift * uNearer;
    writeSurface(g.color, g.normal, g.gloss, 0.0, 0);
#endif
}`;
const WATER_SHADER = `
in vec2 vPlace;
uniform highp sampler2D uNoise;
uniform float uTime;
uniform vec4 uWind;
uniform vec2 uPixel3;
uniform vec2 uView;
uniform sampler2D uPress;
uniform vec4 uPressArea;
${WATER_PAINTER}
void main() {
#ifndef SHADOW
    vec2 at = (vPlace - uPressArea.xy) / uPressArea.zw;
    float foam = all(lessThan(abs(at - 0.5), vec2(0.499))) ? textureLod(uPress, at, 0.0).r : 0.0;
    Water water = paintWater(vPlace, Bank(6000.0, vec2(0.0), 0.0, 0.0), vec3(0.0, 0.0, foam));
    writeSurface(water.color, water.normal, water.gloss * 0.4, 0.0, 0);
#endif
}`;
/** A field or a sea without end, painted like the ground of the battlefield. */
export class PlainGround {
    readonly group = new THREE.Group();
    readonly wind = new LandWind();
    readonly press = new PressMap();
    private readonly kind: THREE.IUniform<number> = { value: Surface.Grass };
    private readonly middle: THREE.IUniform<THREE.Vector2> = { value: new THREE.Vector2() };
    private readonly drift = new THREE.Vector2();
    private readonly sea = new THREE.Vector3(0.15, 1, 0);
    private readonly land: THREE.Mesh;
    private readonly water: THREE.Mesh;
    constructor(uniforms: ViewUniforms) {
        const tones = createLandTones();
        const { uTime, uPixel3, uView, uReach, uClimate, uNearer } = uniforms;
        uniforms.uWind.value = this.wind.force;
        const shared = {
            uTime, uPixel3, uView, uReach, uClimate, uNearer, uWind: uniforms.uWind, uMiddle: this.middle,
            uNoise: { value: createTexture(getTerrainNoise(), NOISE_SIZE, NOISE_SIZE, true) },
            uPress: { value: this.press.texture }, uPressArea: { value: this.press.area },
        };
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0, 1]), 3));
        geometry.setIndex([0, 1, 2, 2, 1, 3]);
        this.land = createSolidMesh(geometry, new SolidMaterial({
            vertex: VERTEX_SHADER, fragment: LAND_SHADER, defines: { DETAIL: 2 }, side: THREE.DoubleSide,
            uniforms: {
                ...shared, uKind: this.kind, uWindWay: { value: this.wind.way },
                uLandTones: { value: createTexture(tones.data, tones.width, tones.height, false) },
                uGroundMap: { value: createTexture(new Uint8Array([Surface.Grass, 255, 255, 190]), 1, 1, false) },
            },
        }), false);
        this.water = createSolidMesh(geometry, new SolidMaterial({
            vertex: VERTEX_SHADER, fragment: WATER_SHADER, defines: { WATER_DETAIL: 2, WATER_RAIN: '' }, side: THREE.DoubleSide,
            uniforms: {
                ...shared, uDrift: { value: this.drift }, uSea: { value: this.sea }, uGlint: { value: new THREE.Vector3(1, 0.98, 0.86) },
                uWaterTones: { value: createWaterTones(TheaterType.Temperate) },
            },
        }), false);
        this.group.add(this.land, this.water);
        this.show(Surface.Grass);
    }
    show(kind: Surface): void {
        this.kind.value = kind;
        this.water.visible = kind === Surface.Water;
        this.land.visible = !this.water.visible;
    }
    /** @param dt Seconds */
    update(dt: number, middle: THREE.Vector3, wind: { x: number; z: number }, rain: number): void {
        this.wind.update(wind, dt);
        this.press.update(dt);
        this.sea.set(0.15 + rain * 0.5, 1 - rain * 0.7, rain);
        this.drift.set((this.drift.x + wind.x * dt * 0.35) % DRIFT_WRAP, (this.drift.y + wind.z * dt * 0.35) % DRIFT_WRAP);
        // In steps in which the noise repeats, so that the numbers stay small.
        this.middle.value.set(Math.round(middle.x / 4096) * 4096, Math.round(middle.z / 4096) * 4096);
    }
}
function createTexture(data: Uint8Array, width: number, height: number, tiles: boolean): THREE.DataTexture {
    const texture = new THREE.DataTexture(new Uint8Array(data), width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
    texture.minFilter = texture.magFilter = tiles ? THREE.LinearFilter : THREE.NearestFilter;
    texture.wrapS = texture.wrapT = tiles ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    texture.needsUpdate = true;
    return texture;
}
