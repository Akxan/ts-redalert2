import * as THREE from 'three';
import type { GroundModel } from '@/engine/vfx/core/GroundModel';
import { PIXEL_IN_WORLD } from '@/engine/vfx/core/SpriteBatch';
import { rockMap } from '@/engine/vfx/breach/RockMap';
import { landAir } from '@/engine/vfx/terrain/paint/LandAir';
import { landCovers } from '@/engine/vfx/terrain/paint/LandCovers';
import type { TerrainModule } from '@/engine/vfx/terrain/TerrainModule';
import { shoreAt, softnessAt } from '@/engine/vfx/terrain/water/ShoreField';
import { EffectsQuality, type QualityProfile } from '@/performance/quality/VisualQuality';
import { createSolidMesh, SolidMaterial } from '../material/SolidMaterial';
import type { ViewUniforms } from '../pipeline/ViewUniforms';
import { BuiltPicture } from './BuiltPicture';
import { createLandGeometry, createWallGeometry, createWaterGeometry, moveLand, type LandGeometry } from './groundMesh';
import { LAND_FRAGMENT_SHADER, LAND_VERTEX_SHADER, WALL_FRAGMENT_SHADER, WALL_VERTEX_SHADER } from './landShader';
import { PressField } from './PressField';
import { WATER_DROP, WATER_FRAGMENT_SHADER, WATER_VERTEX_SHADER } from './waterShader';
/** Tiles along one side of a piece of the mesh. */
const CHUNK = 32;
/** Share of the height that grass has in the classic view, where it cannot hide a soldier. */
const MEADOW_HEIGHT = 0.52;
/** Milliseconds per frame for walls that have to be built again. One square of them is always built. */
const WALL_BUDGET = 3;
/** World units that ground on its way can be away from where its mesh was measured. */
const MOVING_ROOM = 600;
/** A square of the land, what is dug there and the walls in it. */
interface Piece {
    readonly land: THREE.Mesh;
    readonly dug: THREE.Mesh;
    readonly walls: THREE.Mesh;
    readonly tops: LandGeometry;
    readonly left: number;
    readonly top: number;
    /** Cells that have moved and their neighbours, whose shade depends on them. */
    readonly moving: Set<number>;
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
    /** Pieces that need other walls. */
    private readonly outdated = new Set<Piece>();
    /** The ground has another shape and is not on its way there. */
    private hasNews = false;
    private readonly built: BuiltPicture;
    /** The shader for dug land has been drawn with. */
    private isDugReady = false;
    constructor(private readonly terrain: TerrainModule, private readonly ground: GroundModel, view: ViewUniforms) {
        const { picture } = terrain;
        terrain.isDrawnIn3D = true;
        landAir.clear();
        landAir.isUsed = true;
        this.group.matrixAutoUpdate = false;
        const layer = terrain.water.layer;
        const { uTime, uPixel3, uView, uReach, uNearer, uClimate } = view;
        this.built = new BuiltPicture(ground);
        const own = { uTime, uPixel3, uView, uReach, uNearer, uClimate };
        const createLand = (pits: number) => new SolidMaterial({
            vertex: LAND_VERTEX_SHADER, fragment: LAND_FRAGMENT_SHADER, defines: { DETAIL: 0, PITS: pits, FINE_MEADOW: '', ...(layer && { SHORE: '' }) },
            uniforms: {
                ...picture.uniforms, ...(layer && { uShore: layer.uniforms.uShore, uField: layer.uniforms.uField }), ...own,
                uBuilt: { value: this.built.texture }, uPress: { value: this.press.texture }, ...landAir.uniforms, ...landCovers.uniforms, ...rockMap.uniforms,
            },
        });
        this.land = createLand(0);
        this.dugLand = createLand(1);
        this.wall = new SolidMaterial({
            vertex: WALL_VERTEX_SHADER, fragment: WALL_FRAGMENT_SHADER, defines: { DETAIL: 0 }, side: THREE.DoubleSide,
            uniforms: { ...picture.uniforms, ...own, ...rockMap.uniforms, ...ground.motion.uniforms },
        });
        for (let top = 0; top < ground.height; top += CHUNK) {
            for (let left = 0; left < ground.width; left += CHUNK) {
                const tops = createLandGeometry(ground, left, top, CHUNK), { geometry } = tops;
                const land = this.add(geometry, this.land), dug = this.add(geometry, this.dugLand, false);
                const walls = this.add(createWallGeometry(ground, left, top, CHUNK), this.wall);
                // The textures of the terrain may only be sent in parts once they have been drawn with.
                land.onBeforeRender = () => picture.noteUpload(false);
                dug.onBeforeRender = () => {
                    picture.noteUpload();
                    this.isDugReady = true;
                };
                this.pieces.push({ land, dug, walls, tops, left, top, moving: new Set() });
            }
        }
        if (layer) {
            const isWater = new Uint8Array(ground.width * ground.height), { field } = layer;
            layer.tiles.forEach((index) => (isWater[index] = 1));
            const bankAt = (x: number, z: number) => ({ distance: shoreAt(field, x, z), softness: softnessAt(field, x, z) });
            this.water = new SolidMaterial({
                vertex: WATER_VERTEX_SHADER, fragment: WATER_FRAGMENT_SHADER, uniforms: { ...layer.uniforms, ...own },
                defines: { WATER_DETAIL: 1, WATER_RAIN: '', WATER_SOFT: '', ...(ground.isSnowy && { WATER_ICE: 1 }) },
            });
            for (let top = 0; top < ground.height; top += CHUNK) {
                for (let left = 0; left < ground.width; left += CHUNK) {
                    this.add(createWaterGeometry(ground, left, top, CHUNK, (index) => isWater[index] === 1, WATER_DROP, bankAt), this.water, false);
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
        this.isDugReady = false;
    }
    /**
     * @param focus What the camera looks at
     * @param dt Seconds since the last frame
     */
    update(focus: THREE.Vector3, dt: number): void {
        this.move();
        this.buildWalls();
        this.built.update();
        this.press.follow(focus.x, focus.z);
        this.press.update(dt);
        landAir.update(dt, focus.x, focus.z);
        for (const { dug, left, top } of this.pieces) {
            // Drawn once without any crater, or the graphics card would build the shader when the first shell hits.
            dug.visible = !this.isDugReady || this.terrain.picture.hasPits(left, top, CHUNK);
        }
    }
    /** Gives the drawing back to the effects of the terrain. */
    dispose(): void {
        this.ground.onReshape.unsubscribe(this.handleReshape);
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
    private readonly handleReshape = (cells: readonly number[]): void => {
        const { ground: { width, height }, pieces } = this;
        for (const index of cells) {
            const rx = index % width, ry = Math.floor(index / width);
            // The shade of a corner comes from all cells that meet there.
            for (let z = Math.max(0, ry - 1); z <= Math.min(height - 1, ry + 1); z++) {
                for (let x = Math.max(0, rx - 1); x <= Math.min(width - 1, rx + 1); x++) {
                    const piece = pieces.find(({ left, top }) => x >= left && x < left + CHUNK && z >= top && z < top + CHUNK)!;
                    piece.moving.add(x + z * width);
                    this.outdated.add(piece);
                }
            }
        }
        this.hasNews = true;
    };
    /** The tops go to where the ground is shown now. */
    private move(): void {
        const { ground, pieces } = this, { motion } = ground;
        if (!motion.touched.length && !this.hasNews) {
            return;
        }
        for (const piece of pieces) {
            const { tops, moving } = piece, { geometry } = tops;
            if (!moving.size) {
                continue;
            }
            moveLand(tops, ground, moving);
            let isStill = true;
            moving.forEach((index) => (isStill &&= !motion.isMovingAt(index)));
            if (isStill || this.hasNews) {
                geometry.computeBoundingSphere();
                geometry.boundingSphere!.radius += isStill ? 0 : MOVING_ROOM;
            }
            if (isStill) {
                moving.clear();
                // The walls that were still there until now have no height any more.
                this.outdated.add(piece);
            }
        }
        this.hasNews = false;
    }
    /** Gives pieces their new walls, a few in each frame: a wall that rises has no height as long as nothing moves. */
    private buildWalls(): void {
        const { outdated, ground, geometries } = this, end = performance.now() + WALL_BUDGET;
        for (const piece of outdated) {
            const { walls, left, top } = piece, { geometry: old } = walls, geometry = createWallGeometry(ground, left, top, CHUNK);
            outdated.delete(piece);
            geometries.delete(old);
            old.dispose();
            geometries.add(geometry);
            walls.geometry = geometry;
            this.measure(walls, piece.moving.size ? MOVING_ROOM : 0);
            if (performance.now() > end) {
                break;
            }
        }
    }
    /** @param room World units around it that it may need while it moves */
    private measure(mesh: THREE.Mesh, room = 0): void {
        const { geometry } = mesh;
        geometry.computeBoundingSphere();
        geometry.boundingSphere!.radius += room;
        mesh.frustumCulled = true;
        mesh.visible = geometry.index!.count > 0;
    }
    private add(geometry: THREE.BufferGeometry, material: SolidMaterial, castsShadow = true): THREE.Mesh {
        this.geometries.add(geometry);
        const mesh = createSolidMesh(geometry, material, castsShadow);
        this.measure(mesh);
        // Where nothing breaks off now, walls can still appear.
        if (mesh.visible || material === this.wall) {
            this.group.add(mesh);
        }
        return mesh;
    }
}
