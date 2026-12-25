import * as THREE from 'three';
import { TheaterType } from '@/engine/TheaterType';
import { Surface } from '@/engine/vfx/core/GroundModel';
import { LAND_PAINTER } from '@/engine/vfx/terrain/paint/landPainter';
import { createLandTones } from '@/engine/vfx/terrain/paint/landTones';
import { LandWind } from '@/engine/vfx/terrain/paint/LandWind';
import { WATER_PAINTER } from '@/engine/vfx/terrain/paint/waterSurface';
import { createBankTones, createWaterTones } from '@/engine/vfx/terrain/paint/waterTones';
import { getTerrainNoise, NOISE_SIZE } from '@/engine/vfx/terrain/terrainNoise';
import { createSolidMesh, SolidMaterial } from '@/engine/view3d/material/SolidMaterial';
import type { ViewUniforms } from '@/engine/view3d/pipeline/ViewUniforms';
import { PIXEL_IN_WORLD } from '@/engine/vfx/core/SpriteBatch';
import { EffectsQuality, type QualityTier } from '@/performance/quality/VisualQuality';
import { PressMap } from './PressMap';
/** World units from the middle to the edge. */
const REACH = 40000;
/** Share of the height that grass has in the classic view, as on the battlefield. */
const MEADOW_HEIGHT = 0.52;
/** World units per pixel of the painting, for a view from afar and for one from close by. Smaller ones make thinner grass. */
const BRUSHES = [3, 1.6, 0.9, 0.45] as const;
const COARSE_BRUSH = 4;
const DRIFT_WRAP = 65536;
const VERTEX_SHADER = `
in vec3 position;
uniform vec2 uMiddle;
out vec2 vPlace;
void main() {
    vPlace = position.xz * ${REACH}.0 + uMiddle;
    gl_Position = projectionMatrix * viewMatrix * vec4(vPlace.x, 0.0, vPlace.y, 1.0);
}`;
export const LAND_SHADER = `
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
/** Open water: there is no bank whose bottom could show through. */
export const WATER_SHADER = `
in vec2 vPlace;
uniform highp sampler2D uNoise;
uniform float uTime;
uniform vec4 uWind;
uniform vec2 uPixel3;
uniform vec2 uView;
uniform sampler2D uPress;
uniform vec4 uPressArea;
${WATER_PAINTER}
vec3 waterShallows(vec2 p, Bank bank, vec3 color, vec2 waves, float churned, out float open, out float foam) {
    open = 1.0;
    foam = 0.0;
    return color;
}
vec3 waterShoals(vec2 p, float shore, vec3 color, out float open) {
    open = 1.0;
    return color;
}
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
    private readonly geometry = new THREE.BufferGeometry();
    private readonly textures: THREE.Texture[] = [];
    private tier: QualityTier = EffectsQuality.High;
    private brush: number = BRUSHES[0];
    constructor(uniforms: ViewUniforms) {
        const tones = createLandTones();
        const { uTime, uPixel3, uView, uReach, uClimate, uNearer } = uniforms;
        uniforms.uWind.value = this.wind.force;
        const shared = {
            uTime, uPixel3, uView, uReach, uClimate, uNearer, uWind: uniforms.uWind, uMiddle: this.middle,
            uNoise: { value: this.keep(createTexture(getTerrainNoise(), NOISE_SIZE, NOISE_SIZE, true)) },
            uPress: { value: this.press.texture }, uPressArea: { value: this.press.area },
        };
        const { geometry } = this;
        geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0, 1]), 3));
        geometry.setIndex([0, 1, 2, 2, 1, 3]);
        this.land = createSolidMesh(geometry, new SolidMaterial({
            vertex: VERTEX_SHADER, fragment: LAND_SHADER, defines: { DETAIL: 2, FINE_MEADOW: '' }, side: THREE.DoubleSide,
            uniforms: {
                ...shared, uKind: this.kind, uWindWay: { value: this.wind.way },
                uLandTones: { value: this.keep(createTexture(tones.data, tones.width, tones.height, false)) },
                uGroundMap: { value: this.keep(createTexture(new Uint8Array([0, 255, 0, 190]), 1, 1, false)) },
            },
        }), false);
        this.water = createSolidMesh(geometry, new SolidMaterial({
            vertex: VERTEX_SHADER, fragment: WATER_SHADER, defines: { WATER_DETAIL: 3, WATER_RAIN: '', WATER_SOFT: '' }, side: THREE.DoubleSide,
            uniforms: {
                ...shared, uDrift: { value: this.drift }, uSea: { value: this.sea }, uGlint: { value: new THREE.Vector3(1, 0.98, 0.86) },
                uWaterTones: { value: createWaterTones(TheaterType.Temperate) }, uBankTones: { value: createBankTones(TheaterType.Temperate) },
            },
        }), false);
        this.group.add(this.land, this.water);
        this.show(Surface.Grass);
        this.define();
    }
    setQuality(tier: QualityTier): void {
        this.tier = tier;
        this.define();
    }
    /** @param pixel World units per pixel of the screen at which the exhibit will mostly be looked at */
    setCloseness(pixel: number): void {
        this.brush = BRUSHES.find((brush) => brush <= pixel * 2.2) ?? BRUSHES[BRUSHES.length - 1];
        this.define();
    }
    dispose(): void {
        this.press.dispose();
        this.geometry.dispose();
        this.textures.forEach((texture) => texture.dispose());
        [this.land, this.water].forEach((mesh) => (mesh.userData.solid as SolidMaterial).dispose());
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
    /** The same fineness as on the battlefield, and more of it for small things. */
    private define(): void {
        const { tier } = this, land = this.land.userData.solid as SolidMaterial, water = this.water.userData.solid as SolidMaterial;
        const brush = tier <= EffectsQuality.Low ? PIXEL_IN_WORLD : tier === EffectsQuality.Medium ? Math.min(COARSE_BRUSH, this.brush * 1.3) : this.brush;
        land.define('DETAIL', tier <= EffectsQuality.Low ? 0 : tier === EffectsQuality.Medium ? 1 : 2);
        land.define('LAND_BRUSH', brush.toFixed(3));
        land.define('MEADOW_HEIGHT', (MEADOW_HEIGHT * PIXEL_IN_WORLD / brush).toFixed(3));
        water.define('WATER_DETAIL', tier <= EffectsQuality.Low ? 1 : tier === EffectsQuality.Medium ? 2 : 3);
    }
    private keep<T extends THREE.Texture>(texture: T): T {
        this.textures.push(texture);
        return texture;
    }
}
function createTexture(data: Uint8Array, width: number, height: number, tiles: boolean): THREE.DataTexture {
    const texture = new THREE.DataTexture(new Uint8Array(data), width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
    texture.minFilter = texture.magFilter = tiles ? THREE.LinearFilter : THREE.NearestFilter;
    texture.wrapS = texture.wrapT = tiles ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    texture.needsUpdate = true;
    return texture;
}
