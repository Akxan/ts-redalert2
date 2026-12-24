import * as THREE from "three";
import { Surface, type GroundModel } from "../../core/GroundModel";
import type { VfxContext } from "../../core/VfxContext";
import { getTerrainNoise, NOISE_SIZE } from "../../terrain/terrainNoise";
import { WeatherLayer } from "../../weather/layers/WeatherLayer";
import { toPlace } from "../../weather/places";
import { AREA, CELL, type WarMap } from "../WarMap";
import { SCAR_FRAGMENT_SHADER, SCAR_VERTEX_SHADER, Soil } from "./scarShader";
/** Above the changed ground (-1.5), below ore, walls and marks. */
const RENDER_ORDER = -1.3;
const TILE = 256;
/** Tiles along the side of an area. */
const TILES = (AREA * CELL) / TILE;
class ScarLayer extends WeatherLayer {
    constructor(uniforms: Record<string, THREE.IUniform>, positions: number[], soils: number[], indices: number[]) {
        super({ vertexShader: SCAR_VERTEX_SHADER, fragmentShader: SCAR_FRAGMENT_SHADER, uniforms, renderOrder: RENDER_ORDER });
        this.geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
        this.geometry.setAttribute("aSoil", new THREE.Float32BufferAttribute(soils, 1));
        this.geometry.setIndex(indices);
        this.geometry.computeBoundingSphere();
        this.mesh.frustumCulled = true;
    }
}
/** The ground of old and new battles: burnt and churned grass, ash, cartridge cases and splinters. */
export class GroundScars {
    private layers = new Map<number, ScarLayer | undefined>();
    /** A scar without any size that is never shown, so that the graphics card knows them before the war begins. */
    private sample: ScarLayer;
    private noise: THREE.DataTexture;
    private light = new THREE.Vector3(1, 1, 1);
    private uniforms: Record<string, THREE.IUniform>;
    private version = -1;
    constructor(private ctx: VfxContext, private map: WarMap) {
        this.noise = new THREE.DataTexture(getTerrainNoise(), NOISE_SIZE, NOISE_SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
        this.noise.wrapS = this.noise.wrapT = THREE.RepeatWrapping;
        this.noise.minFilter = this.noise.magFilter = THREE.LinearFilter;
        this.noise.colorSpace = THREE.NoColorSpace;
        this.noise.needsUpdate = true;
        this.uniforms = {
            uNoise: { value: this.noise }, uWar: { value: map.texture }, uLight: { value: this.light },
            uSize: { value: new THREE.Vector2(map.columns * CELL, map.rows * CELL) },
            uShore: { value: null }, uField: { value: new THREE.Vector4() }, uTurf: { value: null },
            uTurfSize: { value: new THREE.Vector2() },
        };
        this.sample = new ScarLayer(this.uniforms, new Array(9).fill(0), [0, 0, 0], [0, 1, 2]);
        this.sample.mesh.visible = false;
        ctx.root.add(this.sample.mesh);
    }
    update(isShown: boolean): void {
        const { map, ctx } = this;
        const { x, z } = toPlace(ctx.view.centerX, ctx.view.centerY);
        const tint = ctx.light.tintAt(x, z);
        this.light.set((tint & 255) / 128, ((tint >> 8) & 255) / 128, ((tint >> 16) & 255) / 128);
        const { shore } = ctx.water;
        this.uniforms.uShore.value = shore?.texture ?? null;
        const { turfPicture } = ctx.terrain, { width, height } = ctx.ground;
        this.uniforms.uTurf.value = turfPicture ?? null;
        turfPicture ? this.uniforms.uTurfSize.value.set(width * TILE, height * TILE) : this.uniforms.uTurfSize.value.set(0, 0);
        shore ? this.uniforms.uField.value.copy(shore.area) : this.uniforms.uField.value.set(0, 0, 0, 0);
        if (this.version === map.version && isShown) {
            return;
        }
        this.version = map.version;
        for (let area = 0; area < map.areas.length; area++) {
            const isUsed = isShown && map.areas[area] > 0;
            if (isUsed && !this.layers.has(area)) {
                this.layers.set(area, this.build(area));
            }
            this.layers.get(area)?.show(isUsed ? 1 : 0);
        }
    }
    dispose(): void {
        [this.sample, ...this.layers.values()].forEach((layer) => layer?.dispose());
        this.noise.dispose();
    }
    /** Makes the tiles of an area once, when the war gets there. */
    private build(area: number): ScarLayer | undefined {
        const { ground, root } = this.ctx;
        const left = (area % this.map.areaColumns) * TILES;
        const top = Math.floor(area / this.map.areaColumns) * TILES;
        const positions: number[] = [];
        const soils: number[] = [];
        const indices: number[] = [];
        const heights = [0, 0, 0, 0];
        for (let ry = top; ry < Math.min(top + TILES, ground.height); ry++) {
            for (let rx = left; rx < Math.min(left + TILES, ground.width); rx++) {
                const index = rx + ry * ground.width;
                const soil = ground.contains(index) ? getSoil(ground, index) : Soil.None;
                if (soil === Soil.None) {
                    continue;
                }
                ground.corners(index, heights);
                const [near, back, right, front] = heights;
                const first = positions.length / 3;
                positions.push(rx * TILE, near, (ry + 1) * TILE, (rx + 1) * TILE, front, (ry + 1) * TILE,
                    rx * TILE, back, ry * TILE, (rx + 1) * TILE, right, ry * TILE);
                soils.push(soil, soil, soil, soil);
                indices.push(first, first + 1, first + 2, first + 3, first + 2, first + 1);
            }
        }
        if (!indices.length) {
            return undefined;
        }
        const layer = new ScarLayer(this.uniforms, positions, soils, indices);
        root.add(layer.mesh);
        return layer;
    }
}
function getSoil(ground: GroundModel, index: number): Soil {
    switch (ground.surfaceOf(index)) {
        case Surface.Water:
        case Surface.Rock:
            return Soil.None;
        case Surface.Hard:
            return Soil.Hard;
        case Surface.Grass:
            return Soil.Grass;
        case Surface.Snow:
            return Soil.Snow;
        default:
            return Soil.Bare;
    }
}
