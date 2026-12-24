import * as THREE from 'three';
import type { GroundModel } from '@/engine/vfx/core/GroundModel';
import { PIXEL_IN_WORLD } from '@/engine/vfx/core/SpriteBatch';
import { landAir } from '@/engine/vfx/terrain/paint/LandAir';
import { landCovers } from '@/engine/vfx/terrain/paint/LandCovers';
import type { TerrainModule } from '@/engine/vfx/terrain/TerrainModule';
import { shoreAt, softnessAt } from '@/engine/vfx/terrain/water/ShoreField';
import { EffectsQuality, type QualityProfile } from '@/performance/quality/VisualQuality';
import { createSolidMesh, SolidMaterial } from '../material/SolidMaterial';
import type { ViewUniforms } from '../pipeline/ViewUniforms';
import { BuiltPicture } from './BuiltPicture';
import { createLandGeometry, createWallGeometry, createWaterGeometry } from './groundMesh';
import { LAND_FRAGMENT_SHADER, LAND_VERTEX_SHADER, WALL_FRAGMENT_SHADER, WALL_VERTEX_SHADER } from './landShader';
import { MeadowEddies } from './MeadowEddies';
import { MeadowMemory } from './MeadowMemory';
import { MeadowWind } from './MeadowWind';
import { PressField } from './PressField';
import { WATER_DROP, WATER_FRAGMENT_SHADER, WATER_VERTEX_SHADER } from './waterShader';
/** Tiles along one side of a piece of the mesh. */
const CHUNK = 32;
/** Share of the height that grass has in the classic view, where it cannot hide a soldier. */
const MEADOW_HEIGHT = 0.52;
/** A square of the land and what is dug there. */
interface Piece {
    dug: THREE.Mesh;
    left: number;
    top: number;
}
interface Detail {
    /** See DETAIL of the painter of the land and WATER_DETAIL of the one of the water. */
    land: number;
    water: number;
    /** World units per pixel of the painting: smaller ones make thinner grass and finer grains. */
    brush: number;
}
const DETAILS: Record<QualityProfile['tier'], Detail> = {
    [EffectsQuality.Minimal]: { land: 0, water: 1, brush: PIXEL_IN_WORLD },
    [EffectsQuality.Low]: { land: 0, water: 1, brush: PIXEL_IN_WORLD },
    [EffectsQuality.Medium]: { land: 1, water: 2, brush: 4 },
    [EffectsQuality.High]: { land: 2, water: 3, brush: 3 },
    [EffectsQuality.Ultra]: { land: 2, water: 3, brush: 3 },
};
/**
 * The land and the water of the map as solid things. What has happened to them (craters, tracks, puddles, snow, blood)
 * comes from the terrain effects, which go on working while this draws in their place.
 */
export class Ground3D {
    readonly group = new THREE.Group();
    readonly press = new PressField();
    /** Gusts that run over the grass, and what rotors and explosions leave behind in it. */
    readonly breeze = new MeadowWind();
    private readonly memory = new MeadowMemory(this.press);
    private readonly eddies: MeadowEddies;
    /** Tiles in reach of a crater are drawn with a shader of their own, so that all others are spared its work. They share the shadow. */
    private readonly land: SolidMaterial;
    private readonly dugLand: SolidMaterial;
    private readonly wall: SolidMaterial;
    private readonly water?: SolidMaterial;
    private readonly geometries = new Set<THREE.BufferGeometry>();
    private readonly pieces: Piece[] = [];
    private readonly built: BuiltPicture;
    /** The shader for dug land has been drawn with. */
    private isDugReady = false;
    constructor(private readonly terrain: TerrainModule, ground: GroundModel, view: ViewUniforms) {
        const { picture } = terrain;
        terrain.isDrawnIn3D = true;
        landAir.clear();
        landAir.isUsed = true;
        this.group.matrixAutoUpdate = false;
        const layer = terrain.water.layer;
        const { uTime, uPixel3, uView, uReach, uNearer, uClimate } = view;
        this.built = new BuiltPicture(ground);
        this.eddies = new MeadowEddies(ground);
        const own = { uTime, uPixel3, uView, uReach, uNearer, uClimate };
        const createLand = (pits: number) => new SolidMaterial({
            vertex: LAND_VERTEX_SHADER, fragment: LAND_FRAGMENT_SHADER, defines: { DETAIL: 0, PITS: pits, FINE_MEADOW: '', ...(layer && { SHORE: '' }) },
            uniforms: {
                ...picture.uniforms, ...(layer && { uShore: layer.uniforms.uShore, uField: layer.uniforms.uField }), ...own,
                uBuilt: { value: this.built.texture }, uPress: { value: this.press.texture }, ...landAir.uniforms, ...landCovers.uniforms, ...this.breeze.uniforms, ...this.eddies.uniforms,
            },
        });
        this.land = createLand(0);
        this.dugLand = createLand(1);
        this.wall = new SolidMaterial({
            vertex: WALL_VERTEX_SHADER, fragment: WALL_FRAGMENT_SHADER, defines: { DETAIL: 0 }, side: THREE.DoubleSide,
            uniforms: { ...picture.uniforms, ...own },
        });
        for (let top = 0; top < ground.height; top += CHUNK) {
            for (let left = 0; left < ground.width; left += CHUNK) {
                const geometry = createLandGeometry(ground, left, top, CHUNK);
                const mesh = this.add(geometry, this.land), dug = this.add(geometry, this.dugLand, false);
                // The textures of the terrain may only be sent in parts once they have been drawn with.
                mesh.onBeforeRender = () => picture.noteUpload(false);
                dug.onBeforeRender = () => {
                    picture.noteUpload();
                    this.isDugReady = true;
                };
                this.pieces.push({ dug, left, top });
            }
        }
        this.add(createWallGeometry(ground), this.wall);
        if (layer) {
            const isWater = new Uint8Array(ground.width * ground.height), { field } = layer;
            layer.tiles.forEach((index) => (isWater[index] = 1));
            const bankAt = (x: number, z: number) => ({ distance: shoreAt(field, x, z), softness: softnessAt(field, x, z) });
            this.water = new SolidMaterial({
                vertex: WATER_VERTEX_SHADER, fragment: WATER_FRAGMENT_SHADER, uniforms: { ...layer.uniforms, ...own, ...landAir.uniforms },
                defines: { WATER_DETAIL: 1, WATER_RAIN: '', WATER_SOFT: '', ...(ground.isSnowy && { WATER_ICE: 1 }) },
            });
            for (let top = 0; top < ground.height; top += CHUNK) {
                for (let left = 0; left < ground.width; left += CHUNK) {
                    this.add(createWaterGeometry(ground, left, top, CHUNK, (index) => isWater[index] === 1, WATER_DROP, bankAt), this.water, false);
                }
            }
        }
    }
    setQuality({ tier }: QualityProfile): void {
        const { land, water, brush } = DETAILS[tier];
        for (const material of [this.land, this.dugLand]) {
            material.define('DETAIL', land);
            material.define('MEADOW_HEIGHT', (MEADOW_HEIGHT * PIXEL_IN_WORLD / brush).toFixed(3));
        }
        this.wall.define('DETAIL', Math.min(1, land));
        [this.land, this.dugLand, this.wall].forEach((material) => material.define('LAND_BRUSH', brush.toFixed(3)));
        this.water?.define('WATER_DETAIL', water);
        this.isDugReady = false;
    }
    /**
     * @param focus What the camera looks at
     * @param dt Seconds since the last frame
     */
    update(focus: THREE.Vector3, dt: number): void {
        this.built.update();
        this.press.follow(focus.x, focus.z);
        this.press.update(dt);
        landAir.update(dt, focus.x, focus.z);
        this.memory.update(dt, this.breeze.funnel);
        this.eddies.update(focus);
        for (const { dug, left, top } of this.pieces) {
            // Drawn once without any crater, or the graphics card would build the shader when the first shell hits.
            dug.visible = !this.isDugReady || this.terrain.picture.hasPits(left, top, CHUNK);
        }
    }
    /** Gives the drawing back to the effects of the terrain. */
    dispose(): void {
        this.built.dispose();
        this.press.dispose();
        this.terrain.isDrawnIn3D = false;
        landAir.isUsed = false;
        landAir.clear();
        landCovers.clear();
        this.group.clear();
        this.geometries.forEach((geometry) => geometry.dispose());
        [this.land, this.dugLand, this.wall, this.water].forEach((material) => material?.dispose());
    }
    private add(geometry: THREE.BufferGeometry, material: SolidMaterial, castsShadow = true): THREE.Mesh {
        this.geometries.add(geometry);
        const mesh = createSolidMesh(geometry, material, castsShadow);
        if (geometry.index!.count) {
            geometry.computeBoundingSphere();
            mesh.frustumCulled = true;
            this.group.add(mesh);
        }
        return mesh;
    }
}
