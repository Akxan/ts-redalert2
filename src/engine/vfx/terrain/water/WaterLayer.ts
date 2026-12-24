import * as THREE from "three";
import type { VfxContext } from "../../core/VfxContext";
import { PIXEL_IN_WORLD } from "../../core/SpriteBatch";
import { WeatherKind } from "../../WeatherInfo";
import { landAir } from "../paint/LandAir";
import { BANK_REACH } from "../paint/waterBank";
import { createBankTones, createWaterTones } from "../paint/waterTones";
import { getTerrainNoise, NOISE_SIZE } from "../terrainNoise";
import { createShade, type Coast } from "./Coast";
import { Ripples } from "./Ripples";
import { SHORE_SAMPLES, type ShoreField } from "./ShoreField";
import { waterAir } from "./WaterAir";
import { WaterLight } from "./WaterLight";
import { createMeshes, findTiles } from "./waterMesh";
import { BANK_FRAGMENT_SHADER, WATER_FRAGMENT_SHADER, WATER_VERTEX_SHADER } from "./waterShader";
const TILE = 256;
/** Right above the ground layer, so that no land lies on the water, and below ore, walls and low bridges. */
const WATER_ORDER = -1.47;
const BANK_ORDER = -1.45;
/** Wind that leaves the sea calm, and wind that whips it up as far as it goes, in world units per second. */
const CALM_WIND = 100;
const STORM_WIND = 560;
/** Seconds until the sea has followed the wind, and until the light on it has followed the clouds. */
const SEA_SECONDS = 5;
const CLOUD_SECONDS = 4;
/** The painter repeats its patterns after this way. */
const DRIFT_WRAP = 65536;
const SUNLIGHT = new THREE.Vector3(0.98, 0.95, 0.82);
const MOONLIGHT = new THREE.Vector3(0.84, 0.94, 1.08);
const viewport = new THREE.Vector4();
const origin = new THREE.Vector3();
/** The painted water of the map, and the stones and sand along it. */
export class WaterLayer {
    readonly root = new THREE.Object3D();
    readonly ripples: Ripples;
    private light: WaterLight;
    private noise: THREE.DataTexture;
    private shore: THREE.DataTexture;
    /** The 3D view draws with them too. */
    readonly uniforms: Record<string, THREE.IUniform>;
    /** Numbers of the tiles that show water. */
    readonly tiles: readonly number[];
    private materials: THREE.RawShaderMaterial[];
    private meshes: THREE.Mesh[];
    private rough = 0;
    private sun = 1;
    private frame = -1;
    private groundVersion = -1;
    private bridges = "";
    constructor(private ctx: VfxContext, private coast: Coast, readonly field: ShoreField) {
        const { ground } = ctx;
        const tiles = findTiles(ground, field, BANK_REACH);
        this.tiles = tiles.water;
        this.light = new WaterLight(ground, ctx.light, Uint32Array.from(new Set([...tiles.water, ...tiles.bank])));
        this.noise = new THREE.DataTexture(getTerrainNoise(), NOISE_SIZE, NOISE_SIZE);
        this.noise.magFilter = this.noise.minFilter = THREE.LinearFilter;
        this.noise.wrapS = this.noise.wrapT = THREE.RepeatWrapping;
        this.noise.needsUpdate = true;
        this.shore = createShoreTexture(field);
        const area = new THREE.Vector4(field.left, field.top, field.columns, field.rows).multiplyScalar(TILE);
        const own = { uTime: { value: 0 }, uNoise: { value: this.noise }, ...waterAir.uniforms };
        this.ripples = new Ripples(this.shore, area, { ...own, ...landAir.uniforms });
        this.uniforms = {
            ...this.ripples.uniforms,
            ...own,
            uWind: { value: new THREE.Vector4(1, 0, 0, 0) },
            uPixel3: { value: new THREE.Vector2(PIXEL_IN_WORLD, PIXEL_IN_WORLD * 2) },
            uView: { value: new THREE.Vector2(-Math.SQRT1_2, -Math.SQRT1_2) },
            uShore: { value: this.shore },
            uField: { value: area },
            uLight: { value: this.light.texture },
            uAmbient: { value: this.light.ambient },
            uOrigin: { value: new THREE.Vector4() },
            uPixel: { value: 1 },
            uDrift: { value: new THREE.Vector2() },
            uSea: { value: new THREE.Vector3() },
            uSnow: { value: 0 },
            uGlint: { value: new THREE.Vector3() },
            uWaterTones: { value: createWaterTones(ctx.source.theater) },
            uBankTones: { value: createBankTones(ctx.source.theater) },
        };
        const water = this.createMaterial(WATER_FRAGMENT_SHADER);
        const bank = this.createMaterial(BANK_FRAGMENT_SHADER);
        this.materials = [water, bank];
        this.meshes = [...createMeshes(ground, tiles.water, water, WATER_ORDER), ...createMeshes(ground, tiles.bank, bank, BANK_ORDER)];
        this.root.name = "vfx_water";
        this.root.matrixAutoUpdate = false;
        for (const mesh of this.meshes) {
            mesh.onBeforeRender = (renderer, _scene, camera) => this.placeGrid(renderer, camera);
            this.root.add(mesh);
        }
    }
    /** @param detail See WATER_DETAIL of the painter, 3 shows the ripples too */
    setDetail(detail: number): void {
        for (const material of this.materials) {
            if (material.defines!.WATER_DETAIL !== detail) {
                material.defines!.WATER_DETAIL = detail;
                material.needsUpdate = true;
            }
        }
    }
    update(dt: number, time: number): void {
        const { wind, weather, ground } = this.ctx;
        const { uTime, uWind, uDrift, uSea, uSnow } = this.uniforms;
        this.light.update();
        this.placeGlints();
        if (this.groundVersion !== ground.version) {
            this.groundVersion = ground.version;
            this.placeBridges();
        }
        const force = Math.hypot(wind.x, wind.z);
        this.rough = ease(this.rough, Math.min(1, Math.max(0, (force - CALM_WIND) / (STORM_WIND - CALM_WIND))), dt / SEA_SECONDS);
        this.sun = ease(this.sun, weather.kind === WeatherKind.Clear ? 1 : 1 - 0.65 * weather.intensity, dt / CLOUD_SECONDS);
        const pace = ((10 + 40 * this.rough) * dt) / Math.max(1, force);
        uDrift.value.set((uDrift.value.x + wind.x * pace) % DRIFT_WRAP, (uDrift.value.y + wind.z * pace) % DRIFT_WRAP);
        // Small numbers keep the animation smooth in the shader.
        uTime.value = time % 2048;
        uWind.value.set(wind.x / Math.max(1, force), wind.z / Math.max(1, force), this.rough, 0);
        uSea.value.set(this.rough, this.sun, weather.rain);
        uSnow.value = ground.isSnowy ? 1 : weather.snow;
        waterAir.update(dt, this.ctx);
    }
    dispose(): void {
        for (const mesh of this.meshes) {
            mesh.geometry.dispose();
        }
        for (const part of [...this.materials, this.noise, this.shore, this.light, this.ripples]) {
            part.dispose();
        }
    }
    /** Warm by day and silver at night. The moon has to shine through the dark that lies on the whole map. */
    private placeGlints(): void {
        const { x, y, z } = this.light.ambient;
        const day = x * 0.3 + y * 0.59 + z * 0.11;
        const night = Math.min(1, Math.max(0, (0.88 - day) / 0.25));
        this.uniforms.uGlint.value.lerpVectors(SUNLIGHT, MOONLIGHT, night).multiplyScalar(1 + night * 0.25);
    }
    private placeBridges(): void {
        const bridges = this.coast.findBridges(this.field);
        const key = bridges.join();
        if (this.bridges !== key) {
            this.bridges = key;
            const shade = createShade(this.field, bridges, this.coast.width);
            const data = this.shore.image.data as unknown as Uint16Array;
            shade.forEach((value, i) => (data[i * 4 + 2] = THREE.DataUtils.toHalfFloat(value)));
            this.shore.needsUpdate = true;
        }
    }
    private createMaterial(fragmentShader: string): THREE.RawShaderMaterial {
        return new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3,
            vertexShader: WATER_VERTEX_SHADER,
            fragmentShader,
            defines: { WATER_DETAIL: 1, ...(this.ctx.ground.isSnowy && { WATER_ICE: 1 }) },
            uniforms: this.uniforms,
            side: THREE.DoubleSide,
            depthWrite: false,
            transparent: false,
            blending: THREE.CustomBlending,
            blendSrc: THREE.OneFactor,
            blendDst: THREE.OneMinusSrcAlphaFactor,
        });
    }
    private placeGrid(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
        if (this.frame === renderer.info.render.frame) {
            return;
        }
        this.frame = renderer.info.render.frame;
        renderer.getCurrentViewport(viewport);
        this.uniforms.uPixel.value = (viewport.z * camera.projectionMatrix.elements[0] * PIXEL_IN_WORLD) / 2;
        origin.setFromMatrixPosition(this.root.matrixWorld).project(camera);
        const x = viewport.x + (origin.x * 0.5 + 0.5) * viewport.z;
        const y = viewport.y + (origin.y * 0.5 + 0.5) * viewport.w;
        this.uniforms.uOrigin.value.set(x, y, Math.round(x), Math.round(y));
        for (const material of this.materials) {
            material.uniformsNeedUpdate = true;
        }
    }
}
function ease(value: number, target: number, share: number): number {
    return value + (target - value) * Math.min(1, share);
}
/** Distance, softness, shade, water in the picture. Half floats are smooth between the samples on every device. */
function createShoreTexture({ columns, rows, distance, softness, picture }: ShoreField): THREE.DataTexture {
    const data = new Uint16Array(distance.length * 4);
    for (let i = 0; i < distance.length; i++) {
        data[i * 4] = THREE.DataUtils.toHalfFloat(distance[i]);
        data[i * 4 + 1] = THREE.DataUtils.toHalfFloat(softness[i]);
        data[i * 4 + 3] = THREE.DataUtils.toHalfFloat(picture[i]);
    }
    const texture = new THREE.DataTexture(data, columns * SHORE_SAMPLES, rows * SHORE_SAMPLES, THREE.RGBAFormat, THREE.HalfFloatType);
    texture.magFilter = texture.minFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
}
