import * as THREE from 'three';
import type { GroundModel } from '@/engine/vfx/core/GroundModel';
import { PIXEL_IN_WORLD } from '@/engine/vfx/core/SpriteBatch';
import { blownWater } from '@/engine/vfx/air/wet/BlownWater';
import { squall } from '@/engine/vfx/air/wet/Squall';
import { tremors } from '@/engine/vfx/air/wet/Tremors';
import { rockMap } from '@/engine/vfx/breach/RockMap';
import { landAir } from '@/engine/vfx/terrain/paint/LandAir';
import { landPoison } from '@/engine/vfx/terrain/paint/LandPoison';
import { landCovers } from '@/engine/vfx/terrain/paint/LandCovers';
import { landScars } from '@/engine/vfx/terrain/paint/LandScars';
import { snowLand } from '@/engine/vfx/snow/SnowLand';
import type { TerrainModule } from '@/engine/vfx/terrain/TerrainModule';
import { type ShoreBox } from '@/engine/vfx/terrain/water/ShoreField';
import { EffectsQuality, type QualityProfile } from '@/performance/quality/VisualQuality';
import type { ViewArea } from '../camera/ViewArea';
import { createSolidMesh, SolidMaterial } from '../material/SolidMaterial';
import type { ViewUniforms } from '../pipeline/ViewUniforms';
import { CURTAIN_FRAGMENT_SHADER, CURTAIN_MARGIN, CURTAIN_VERTEX_SHADER } from './curtainShader';
import { coverLand, createLandGeometry, createWallGeometry, createWaterGeometry, moveLand, type LandGeometry } from './groundMesh';
import { LAND_FRAGMENT_SHADER, LAND_VERTEX_SHADER, WALL_FRAGMENT_SHADER, WALL_VERTEX_SHADER } from './landShader';
import { MeadowEddies } from './MeadowEddies';
import { MeadowMemory } from './MeadowMemory';
import { MeadowWind } from './MeadowWind';
import type { LiveOreField } from './ore/LiveOreField';
import { LotPicture } from './ore/LotPicture';
import { PressField } from './PressField';
import { type FirstGround, RockFaces } from './rock/RockFaces';
import { Shore3D } from './shore/Shore3D';
import { SiteGround } from './SiteGround';
import { WATER_DROP, WATER_FRAGMENT_SHADER, WATER_VERTEX_SHADER } from './waterShader';
/** Tiles along one side of a piece of the mesh. */
const CHUNK = 32;
/** Share of the height that grass has in the classic view, where it cannot hide a soldier. */
const MEADOW_HEIGHT = 0.52;
/** Milliseconds per frame for walls that have to be built again. One square of them is always built. */
const WALL_BUDGET = 3;
/** World units that ground on its way can be away from where its mesh was measured. */
const MOVING_ROOM = 600;
/** Cells around one that has changed whose shade or ragged edge depends on it. */
const REACH = 2;
/** A square of the land, what is dug there and the end of the map in it. */
interface Piece {
    readonly land: THREE.Mesh;
    readonly dug: THREE.Mesh;
    readonly walls: THREE.Mesh;
    tops: LandGeometry;
    /** Takes the place of the land below the shroud. */
    readonly curtain: THREE.Mesh;
    readonly left: number;
    readonly top: number;
    /** Cells that have moved and their neighbours, whose shade depends on them. */
    readonly moving: Set<number>;
    /** The ground breaks off along other lines now. */
    hasOldEdges: boolean;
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
    /** All walls of rock within the map. They also know the lines along which the land ends there. */
    readonly rocks: RockFaces;
    /** Gusts that run over the grass, and what rotors and explosions leave behind in it. */
    readonly breeze = new MeadowWind();
    private readonly memory = new MeadowMemory(this.press);
    private readonly eddies: MeadowEddies;
    /** Tiles in reach of a crater are drawn with a shader of their own, so that all others are spared its work. They share the shadow. */
    private readonly land: SolidMaterial;
    private readonly dugLand: SolidMaterial;
    private readonly wall: SolidMaterial;
    private readonly curtain = new SolidMaterial({ vertex: CURTAIN_VERTEX_SHADER, fragment: CURTAIN_FRAGMENT_SHADER, uniforms: {} });
    private readonly water?: SolidMaterial;
    private readonly geometries = new Set<THREE.BufferGeometry>();
    private readonly pieces: Piece[] = [];
    /** Pieces that need other walls. */
    private readonly outdated = new Set<Piece>();
    /** The ground has another shape and is not on its way there. */
    private hasNews = false;
    private leaveShore?: () => void;
    /** How far each cell is from the next one that the player has seen, see `ShroudPicture`. */
    private unseen?: Uint8Array;
    /** The shader for dug land has been drawn with. */
    private isDugReady = false;
    readonly lots: LotPicture;
    /** Earth that is open around new buildings. */
    readonly sites = new SiteGround();
    /**
     * @param shore The banks, missing on a map without water
     * @param first The ground as the map had it, if some of it may have broken already
     */
    constructor(private readonly terrain: TerrainModule, private readonly ground: GroundModel, ore: LiveOreField, view: ViewUniforms, private readonly shore?: Shore3D,
        first?: FirstGround) {
        const { picture } = terrain;
        terrain.isDrawnIn3D = true;
        landAir.clear();
        landAir.isUsed = true;
        blownWater.picture = this.press;
        squall.uniforms.uLandNoise.value = picture.uniforms.uNoise.value;
        this.group.matrixAutoUpdate = false;
        const layer = terrain.water.layer;
        const { uTime, uPixel3, uView, uReach, uNearer, uClimate, uKnown, uTurn } = view;
        this.lots = new LotPicture(ground, ore);
        this.eddies = new MeadowEddies(ground);
        const own = { uTime, uPixel3, uView, uReach, uNearer, uClimate, uKnown, uTurn, ...landPoison.uniforms };
        const frosty = ground.isSnowy && { BED_FROST: '' };
        const createLand = (pits: number) => new SolidMaterial({
            vertex: LAND_VERTEX_SHADER, fragment: LAND_FRAGMENT_SHADER, defines: { DETAIL: 0, PITS: pits, FINE_MEADOW: '', ...(shore && { SHORE: '' }), ...frosty },
            uniforms: {
                ...picture.uniforms, ...shore?.uniforms, ...own,
                uLots: { value: this.lots.texture }, uPress: { value: this.press.texture }, ...landAir.uniforms, ...landCovers.uniforms, ...landScars.uniforms, ...rockMap.uniforms,
                ...this.breeze.uniforms, ...this.eddies.uniforms, ...snowLand.uniforms,
                ...blownWater.uniforms, uSquall: squall.uniforms.uSquall, uSquallWay: squall.uniforms.uSquallWay, ...tremors.uniforms,
            },
        });
        this.land = createLand(0);
        this.dugLand = createLand(1);
        [this.land, this.dugLand].forEach(({ surface }) => Object.assign(surface.uniforms, this.sites.uniforms));
        shore?.plant(this.land.surface.uniforms);
        this.wall = new SolidMaterial({
            vertex: WALL_VERTEX_SHADER, fragment: WALL_FRAGMENT_SHADER, defines: { DETAIL: 0 }, side: THREE.DoubleSide,
            uniforms: { ...picture.uniforms, ...own, ...rockMap.uniforms, ...ground.motion.uniforms },
        });
        this.rocks = new RockFaces(ground, { ...picture.uniforms, ...own, ...rockMap.uniforms }, first);
        for (const { surface } of [this.land, this.dugLand, this.wall, ...this.rocks.materials]) {
            surface.uniforms.uFrost = view.uFrost;
        }
        for (let top = 0; top < ground.height; top += CHUNK) {
            for (let left = 0; left < ground.width; left += CHUNK) {
                const tops = createLandGeometry(ground, left, top, CHUNK, this.rocks.rim), { geometry } = tops;
                const land = this.add(geometry, this.land), dug = this.add(geometry, this.dugLand, false);
                const walls = this.add(createWallGeometry(ground, left, top, CHUNK, false), this.wall);
                // The textures of the terrain may only be sent in parts once they have been drawn with.
                land.onBeforeRender = (renderer) => {
                    picture.noteUpload(false);
                    this.press.send(renderer);
                };
                dug.onBeforeRender = () => {
                    picture.noteUpload();
                    this.isDugReady = true;
                };
                const curtain = createSolidMesh(tops.covered, this.curtain, false);
                curtain.renderOrder = -1;
                curtain.visible = false;
                this.geometries.add(tops.covered);
                this.group.add(curtain);
                this.pieces.push({ land, dug, walls, curtain, tops, left, top, moving: new Set(), hasOldEdges: false });
            }
        }
        if (layer && shore) {
            this.water = new SolidMaterial({
                vertex: WATER_VERTEX_SHADER, fragment: WATER_FRAGMENT_SHADER,
                uniforms: { ...layer.uniforms, ...own, ...shore.uniforms, ...landAir.uniforms, ...snowLand.uniforms, uLandWind: picture.uniforms.uWind, uWindWay: picture.uniforms.uWindWay },
                defines: { WATER_DETAIL: 1, WATER_RAIN: '', WATER_SOFT: '', ...(shore.isRiver && { WATER_STREAM: '' }), ...(ground.isSnowy && { WATER_ICE: 1 }), ...frosty },
            });
            const createSea = (left: number, top: number, tiles: ReadonlySet<number>) =>
                createWaterGeometry(ground, left, top, CHUNK, (index) => tiles.has(index), WATER_DROP, shore.bankAt);
            const tiles = new Set(shore.tiles), sea: { mesh: THREE.Mesh; left: number; top: number }[] = [];
            for (let top = 0; top < ground.height; top += CHUNK) {
                for (let left = 0; left < ground.width; left += CHUNK) {
                    const geometry = createSea(left, top, tiles);
                    sea.push({ mesh: this.add(geometry, this.water, false), left, top });
                    shore.addWater(geometry);
                }
            }
            // Rock that falls into the water takes some of it away.
            const handleShore = (box: ShoreBox) => {
                shore.reshape(box);
                const { left, top, columns, rows } = box, rest = new Set(shore.tiles);
                sea.filter((piece) => piece.left < left + columns && piece.left + CHUNK > left && piece.top < top + rows && piece.top + CHUNK > top).forEach(({ mesh, ...piece }) => {
                    const old = mesh.geometry, geometry = createSea(piece.left, piece.top, rest);
                    this.swap(mesh, geometry);
                    shore.swapWater(old, geometry);
                });
            };
            layer.onReshape.subscribe(handleShore);
            this.leaveShore = () => layer.onReshape.unsubscribe(handleShore);
        }
        ground.onReshape.subscribe(this.handleReshape);
        // The view may be changed in the middle of a collapse.
        this.handleReshape([...ground.motion.moving]);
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
        this.rocks.setQuality(tier, brush);
        this.isDugReady = false;
    }
    /**
     * @param area What the camera sees
     * @param dt Seconds since the last frame
     */
    update(area: ViewArea, dt: number): void {
        const { focus } = area;
        this.mark(this.rocks.update());
        this.move();
        this.buildWalls();
        this.press.follow(focus.x, focus.z);
        this.press.update(dt);
        landAir.update(dt, focus.x, focus.z);
        this.shore?.update(area, dt);
        this.sites.update(dt);
        this.memory.update(dt, this.breeze.funnel);
        this.eddies.update(focus, dt);
        for (const { dug, left, top } of this.pieces) {
            // Drawn once without any crater, or the graphics card would build the shader when the first shell hits.
            dug.visible = !this.isDugReady || this.terrain.picture.hasPits(left, top, CHUNK);
        }
    }
    /** The player has seen more of the map, or less. @param unseen Stays the same field for good */
    cover(unseen: Uint8Array): void {
        this.unseen = unseen;
        this.pieces.forEach((piece) => this.coverPiece(piece));
    }
    private coverPiece({ tops, land, curtain }: Piece): void {
        const { unseen } = this;
        if (unseen) {
            coverLand(tops, (index) => unseen[index] > CURTAIN_MARGIN);
            curtain.visible = tops.hidden.size > 0;
            curtain.geometry.boundingSphere = land.geometry.boundingSphere;
            curtain.frustumCulled = true;
        }
    }
    /** Only what has changed since would be sent otherwise. */
    handleContextRestored(): void {
        this.lots.invalidate();
        this.press.invalidate();
    }
    /** Gives the drawing back to the effects of the terrain. */
    dispose(): void {
        this.ground.onReshape.unsubscribe(this.handleReshape);
        this.leaveShore?.();
        this.lots.dispose();
        this.press.dispose();
        this.shore?.dispose();
        this.rocks.dispose();
        this.terrain.isDrawnIn3D = false;
        landAir.isUsed = false;
        landAir.clear();
        blownWater.clear();
        blownWater.picture = undefined;
        squall.clear();
        landCovers.clear();
        this.group.clear();
        this.geometries.forEach((geometry) => geometry.dispose());
        [this.land, this.dugLand, this.wall, this.curtain, this.water].forEach((material) => material?.dispose());
    }
    private readonly handleReshape = (cells: readonly number[]): void => {
        this.rocks.handleReshape(cells);
        this.mark(cells);
    };
    private mark(cells: readonly number[]): void {
        const { ground: { width, height }, pieces } = this;
        for (const index of cells) {
            const rx = index % width, ry = Math.floor(index / width);
            // The shade of a corner comes from all cells that meet there, a ragged edge from those a little further as well.
            for (let z = Math.max(0, ry - REACH); z <= Math.min(height - 1, ry + REACH); z++) {
                for (let x = Math.max(0, rx - REACH); x <= Math.min(width - 1, rx + REACH); x++) {
                    const piece = pieces.find(({ left, top }) => x >= left && x < left + CHUNK && z >= top && z < top + CHUNK)!;
                    piece.moving.add(x + z * width);
                    piece.hasOldEdges = true;
                    this.outdated.add(piece);
                }
            }
        }
        this.hasNews ||= cells.length > 0;
    }
    /** The tops go to where the ground is shown now. */
    private move(): void {
        const { ground, pieces } = this, { motion } = ground;
        if (!motion.touched.length && !this.hasNews) {
            return;
        }
        for (const piece of pieces) {
            const { moving } = piece;
            if (!moving.size) {
                continue;
            }
            if (piece.hasOldEdges) {
                this.cutEdges(piece);
            }
            const { tops } = piece, { geometry } = tops;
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
    private cutEdges(piece: Piece): void {
        const { land, dug, left, top, tops: { geometry: old } } = piece, tops = createLandGeometry(this.ground, left, top, CHUNK, this.rocks.rim);
        this.geometries.delete(old);
        old.dispose();
        this.geometries.add(land.geometry = dug.geometry = tops.geometry);
        this.geometries.delete(piece.tops.covered);
        piece.tops.covered.dispose();
        this.geometries.add(piece.curtain.geometry = tops.covered);
        piece.tops = tops;
        this.coverPiece(piece);
        piece.hasOldEdges = false;
    }
    /** Gives pieces their new walls, a few in each frame: a wall that rises has no height as long as nothing moves. */
    private buildWalls(): void {
        const { outdated, ground } = this, end = performance.now() + WALL_BUDGET;
        for (const piece of outdated) {
            const { walls, left, top } = piece;
            outdated.delete(piece);
            this.swap(walls, createWallGeometry(ground, left, top, CHUNK, false), piece.moving.size ? MOVING_ROOM : 0);
            if (performance.now() > end) {
                break;
            }
        }
    }
    private swap(mesh: THREE.Mesh, geometry: THREE.BufferGeometry, room = 0): void {
        const { geometries } = this;
        geometries.delete(mesh.geometry);
        mesh.geometry.dispose();
        geometries.add(geometry);
        mesh.geometry = geometry;
        this.measure(mesh, room);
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
        // Where nothing breaks off now, walls can still appear, and only a mesh in the group gets a new geometry seen.
        if (mesh.visible || material === this.wall || material === this.water) {
            this.group.add(mesh);
        }
        return mesh;
    }
}
