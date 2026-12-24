import * as THREE from 'three';
import type { GroundModel } from '@/engine/vfx/core/GroundModel';
import { PIXEL_IN_WORLD } from '@/engine/vfx/core/SpriteBatch';
import { rockMap } from '@/engine/vfx/breach/RockMap';
import { landAir } from '@/engine/vfx/terrain/paint/LandAir';
import { landPoison } from '@/engine/vfx/terrain/paint/LandPoison';
import { landCovers } from '@/engine/vfx/terrain/paint/LandCovers';
import { landScars } from '@/engine/vfx/terrain/paint/LandScars';
import type { TerrainModule } from '@/engine/vfx/terrain/TerrainModule';
import { EffectsQuality, type QualityProfile } from '@/performance/quality/VisualQuality';
import type { ViewArea } from '../camera/ViewArea';
import { createSolidMesh, SolidMaterial } from '../material/SolidMaterial';
import type { ViewUniforms } from '../pipeline/ViewUniforms';
import { createLandGeometry, createWallGeometry, createWaterGeometry } from './groundMesh';
import { LAND_FRAGMENT_SHADER, LAND_VERTEX_SHADER, WALL_FRAGMENT_SHADER, WALL_VERTEX_SHADER } from './landShader';
import { PressField } from './PressField';
import { Shore3D } from './shore/Shore3D';
import { SiteGround } from './SiteGround';
import { WATER_DROP, WATER_FRAGMENT_SHADER, WATER_VERTEX_SHADER } from './waterShader';
/** Tiles along one side of a piece of the mesh. */
const CHUNK = 32;
/** Share of the height that grass has in the classic view, where it cannot hide a soldier. */
const MEADOW_HEIGHT = 0.52;
/** A square of the land and what is dug there. */
interface Piece {
    land: THREE.Mesh;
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
    /** Tiles in reach of a crater are drawn with a shader of their own, so that all others are spared its work. They share the shadow. */
    private readonly land: SolidMaterial;
    private readonly dugLand: SolidMaterial;
    private readonly wall: SolidMaterial;
    private readonly water?: SolidMaterial;
    private readonly geometries = new Set<THREE.BufferGeometry>();
    private readonly pieces: Piece[] = [];
    /** Pieces with ground that has moved. */
    private readonly outdated = new Set<Piece>();
    private readonly walls: THREE.Mesh;
    /** The shader for dug land has been drawn with. */
    private isDugReady = false;
    /** Earth that is open around new buildings. */
    readonly sites = new SiteGround();
    /** @param shore The banks, missing on a map without water */
    constructor(private readonly terrain: TerrainModule, private readonly ground: GroundModel, view: ViewUniforms, private readonly shore?: Shore3D) {
        const { picture } = terrain;
        terrain.isDrawnIn3D = true;
        landAir.clear();
        landAir.isUsed = true;
        this.group.matrixAutoUpdate = false;
        const layer = terrain.water.layer;
        const { uTime, uPixel3, uView, uReach, uNearer, uClimate } = view;
        const own = { uTime, uPixel3, uView, uReach, uNearer, uClimate, ...landPoison.uniforms };
        const frosty = ground.isSnowy && { BED_FROST: '' };
        const createLand = (pits: number) => new SolidMaterial({
            vertex: LAND_VERTEX_SHADER, fragment: LAND_FRAGMENT_SHADER, defines: { DETAIL: 0, PITS: pits, FINE_MEADOW: '', ...(shore && { SHORE: '' }), ...frosty },
            uniforms: {
                ...picture.uniforms, ...shore?.uniforms, ...own,
                uPress: { value: this.press.texture }, ...landAir.uniforms, ...landCovers.uniforms, ...landScars.uniforms, ...rockMap.uniforms,
            },
        });
        this.land = createLand(0);
        this.dugLand = createLand(1);
        [this.land, this.dugLand].forEach(({ surface }) => Object.assign(surface.uniforms, this.sites.uniforms));
        shore?.plant(this.land.surface.uniforms);
        this.wall = new SolidMaterial({
            vertex: WALL_VERTEX_SHADER, fragment: WALL_FRAGMENT_SHADER, defines: { DETAIL: 0 }, side: THREE.DoubleSide,
            uniforms: { ...picture.uniforms, ...own, ...rockMap.uniforms },
        });
        for (const { surface } of [this.land, this.dugLand, this.wall]) {
            surface.uniforms.uFrost = view.uFrost;
        }
        for (let top = 0; top < ground.height; top += CHUNK) {
            for (let left = 0; left < ground.width; left += CHUNK) {
                const geometry = createLandGeometry(ground, left, top, CHUNK);
                const land = this.add(geometry, this.land), dug = this.add(geometry, this.dugLand, false);
                // The textures of the terrain may only be sent in parts once they have been drawn with.
                land.onBeforeRender = () => picture.noteUpload(false);
                dug.onBeforeRender = () => {
                    picture.noteUpload();
                    this.isDugReady = true;
                };
                this.pieces.push({ land, dug, left, top });
            }
        }
        this.walls = this.add(createWallGeometry(ground), this.wall);
        if (layer && shore) {
            const isWater = new Uint8Array(ground.width * ground.height);
            shore.tiles.forEach((index) => (isWater[index] = 1));
            this.water = new SolidMaterial({
                vertex: WATER_VERTEX_SHADER, fragment: WATER_FRAGMENT_SHADER, uniforms: { ...layer.uniforms, ...own, ...shore.uniforms, ...landAir.uniforms },
                defines: { WATER_DETAIL: 1, WATER_RAIN: '', WATER_SOFT: '', ...(shore.isRiver && { WATER_STREAM: '' }), ...(ground.isSnowy && { WATER_ICE: 1 }), ...frosty },
            });
            for (let top = 0; top < ground.height; top += CHUNK) {
                for (let left = 0; left < ground.width; left += CHUNK) {
                    const geometry = createWaterGeometry(ground, left, top, CHUNK, (index) => isWater[index] === 1, WATER_DROP, shore.bankAt);
                    this.add(geometry, this.water, false);
                    shore.addWater(geometry);
                }
            }
        }
        ground.onReshape.subscribe(this.handleReshape);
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
        [this.land, this.dugLand, this.water].forEach((material) => material?.define('BEACH_DETAIL', Shore3D.detailOf(tier)));
        this.shore?.setQuality(tier);
        this.isDugReady = false;
    }
    /**
     * @param area What the camera sees
     * @param dt Seconds since the last frame
     */
    update(area: ViewArea, dt: number): void {
        if (this.outdated.size) {
            this.rebuild();
        }
        const { focus } = area;
        this.press.follow(focus.x, focus.z);
        this.press.update(dt);
        landAir.update(dt, focus.x, focus.z);
        this.shore?.update(area, dt);
        this.sites.update(dt);
        for (const { dug, left, top } of this.pieces) {
            // Drawn once without any crater, or the graphics card would build the shader when the first shell hits.
            dug.visible = !this.isDugReady || this.terrain.picture.hasPits(left, top, CHUNK);
        }
    }
    /** Gives the drawing back to the effects of the terrain. */
    dispose(): void {
        this.ground.onReshape.unsubscribe(this.handleReshape);
        this.press.dispose();
        this.shore?.dispose();
        this.terrain.isDrawnIn3D = false;
        landAir.isUsed = false;
        landAir.clear();
        landCovers.clear();
        this.group.clear();
        this.geometries.forEach((geometry) => geometry.dispose());
        [this.land, this.dugLand, this.wall, this.water].forEach((material) => material?.dispose());
    }
    private readonly handleReshape = (cells: readonly number[]): void => {
        for (const index of cells) {
            const rx = index % this.ground.width, ry = Math.floor(index / this.ground.width);
            // The shade of a corner comes from all cells that meet there, so the next piece can be another one as well.
            this.pieces.filter(({ left, top }) => rx >= left - 1 && rx <= left + CHUNK && ry >= top - 1 && ry <= top + CHUNK)
                .forEach((piece) => this.outdated.add(piece));
        }
    };
    private rebuild(): void {
        for (const { land, dug, left, top } of this.outdated) {
            this.replace([land, dug], createLandGeometry(this.ground, left, top, CHUNK));
        }
        this.outdated.clear();
        this.replace([this.walls], createWallGeometry(this.ground));
    }
    private replace(meshes: THREE.Mesh[], geometry: THREE.BufferGeometry): void {
        const [{ geometry: old }] = meshes;
        this.geometries.delete(old);
        old.dispose();
        geometry.computeBoundingSphere();
        this.geometries.add(geometry);
        meshes.forEach((mesh) => (mesh.geometry = geometry));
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
