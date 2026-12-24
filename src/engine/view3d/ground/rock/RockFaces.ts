import * as THREE from 'three';
import type { GroundModel } from '@/engine/vfx/core/GroundModel';
import { EffectsQuality, type QualityTier } from '@/performance/quality/VisualQuality';
import { createSolidMesh, SolidMaterial } from '../../material/SolidMaterial';
import { createFaceGeometry, type FaceArrays, FaceBuffer, type Stretch } from './FaceBuffer';
import { type Entry, meetTriangles, type ShotWay, shownWalls } from '@/engine/vfx/breach/shots/RockTargets';
import { heightIn, type RockPlace, RockRim, SIDES, TILE } from './RockRim';
import { ROCK_FRAGMENT_SHADER, ROCK_VERTEX_SHADER } from './rockShader';
import { type RockDetail, WallBuilder } from './WallBuilder';
/** Cells along one side of a piece of the walls. What is not in the picture is not drawn. */
const PIECE = 16;
/** Milliseconds per frame for walls that can wait, because only their detail has changed. */
const BUDGET = 3;
/** Higher than any deck of a bridge. */
const ABOVE = 1e6;
/** Cells around a changed one whose walls and edges can look different then. */
const REACH = 2;
/** World units that a wall can be away from where it was measured while the ground moves. */
const MOVING_ROOM = 600;
/** Boards with a ragged edge for the weakest cards, which draw everything else in large pixels as well. */
const PLAIN: RockDetail = { layer: 209, folds: 3, extras: 0, hasLayers: false, hasFringe: false };
const FINE: RockDetail = { layer: 62, folds: 8, extras: 1, hasLayers: true, hasFringe: true };
const DETAILS: Record<QualityTier, RockDetail> = {
    [EffectsQuality.Minimal]: PLAIN,
    [EffectsQuality.Low]: { layer: 150, folds: 4, extras: 0, hasLayers: false, hasFringe: false },
    [EffectsQuality.Medium]: { layer: 96, folds: 5, extras: 0.6, hasLayers: true, hasFringe: true },
    [EffectsQuality.High]: FINE,
    [EffectsQuality.Ultra]: FINE,
};
/** A wall within the numbers of its piece. */
interface BuiltWall extends Stretch {
    /** Heights of the corners of its upper cell when it was built. */
    readonly upper: readonly number[];
}
interface Piece {
    readonly left: number;
    readonly top: number;
    /** By four times the number of the upper cell plus the side. */
    walls: ReadonlyMap<number, BuiltWall>;
    arrays?: FaceArrays;
    detail?: RockDetail;
    mesh?: THREE.Mesh;
}
/** Old walls of ground that is going down. */
interface Sinking {
    readonly mesh: THREE.Mesh;
    readonly cells: readonly number[];
}
/** Heights of the corners of a cell as the map had them in the beginning. */
export type FirstGround = (index: number, target: number[]) => void;
/** All walls of rock of a map: relief in pieces, of which only those walls are made again whose ground has changed. */
export class RockFaces {
    /** Belongs to the solid things: edges get their lines and forms their light. */
    readonly group = new THREE.Group();
    /** The land takes its edges from here. */
    readonly rim: RockRim;
    private readonly material: SolidMaterial;
    /** Everything that draws rock here. */
    get materials(): readonly SolidMaterial[] {
        return [this.material];
    }
    private readonly buffer = new FaceBuffer();
    private readonly builder: WallBuilder;
    private readonly pieces: Piece[] = [];
    private readonly sinking = new Set<Sinking>();
    /** Pieces that no longer fit the ground, and those that only have the wrong detail. */
    private readonly broken = new Set<Piece>();
    private readonly outdated = new Set<Piece>();
    /** Cells whose walls have to be made again. */
    private readonly spoiled = new Set<number>();
    /** Cells at the edge or at the foot of a wall, and those of them whose edge has to stay where it is. */
    private readonly edges = new Set<number>();
    private readonly held = new Set<number>();
    private version = -1;
    private detail = FINE;
    private hasAll = false;
    /**
     * @param uniforms Those of the land, of the view and of `rockMap`
     * @param first Without it the ground is taken to be as the map had it
     */
    constructor(private readonly ground: GroundModel, uniforms: Record<string, THREE.IUniform>, first?: FirstGround) {
        const { width, height } = ground;
        this.group.matrixAutoUpdate = false;
        this.material = new SolidMaterial({
            vertex: ROCK_VERTEX_SHADER, fragment: ROCK_FRAGMENT_SHADER, defines: { DETAIL: 0, FINE_MEADOW: '', ...ground.isSnowy && { WINTER: '' } },
            uniforms: { ...uniforms, ...ground.motion.uniforms }, side: THREE.DoubleSide,
        });
        // Only walls that sink have this number.
        const standing = { aDrop: [0] } as unknown as THREE.ShaderMaterial['defaultAttributeValues'];
        this.material.surface.defaultAttributeValues = this.material.shadow.defaultAttributeValues = standing;
        const place: RockPlace = { isHeld: (index) => this.held.has(index), firstCorners: first ?? ((index, target) => ground.corners(index, target)) };
        this.rim = new RockRim(ground, place);
        this.builder = new WallBuilder(ground, this.rim, this.buffer);
        for (let top = 0; top < height; top += PIECE) {
            for (let left = 0; left < width; left += PIECE) {
                const piece = { left, top, walls: new Map() };
                this.pieces.push(piece);
                this.outdated.add(piece);
            }
        }
        for (let index = 0; index < width * height; index++) {
            this.findEdges(index);
        }
        this.rim.forget(this.findHeld());
        shownWalls.owner = this;
    }
    /** @param brush World units per pixel of the painting, see the land */
    setQuality(tier: QualityTier, brush: number): void {
        const { material } = this;
        material.define('DETAIL', tier >= EffectsQuality.Medium ? 1 : 0);
        material.define('LAND_BRUSH', brush.toFixed(3));
        if (this.detail !== DETAILS[tier]) {
            this.detail = DETAILS[tier];
            this.pieces.forEach((piece) => this.outdated.add(piece));
        }
    }
    /** Call this before the land is made again: it asks for the new edge. */
    handleReshape(cells: readonly number[]): void {
        this.sink(cells);
        this.rim.forget(cells);
        cells.forEach((index) => this.forEachAround(index, 1, (near) => this.findEdges(near)));
        this.spoil(cells);
    }
    /**
     * Once per frame.
     * @returns Cells whose edge has moved because something was built there or has gone. The land has to follow
     */
    update(): readonly number[] {
        const { ground: { version, motion }, broken, outdated, sinking } = this, moved = version === this.version ? [] : this.findHeld();
        if (moved.length) {
            this.rim.forget(moved);
            this.spoil(moved);
        }
        if (broken.size) {
            broken.forEach((piece) => this.build(piece));
            broken.clear();
            this.spoiled.clear();
        }
        if (outdated.size) {
            // All of them behind the loading screen, later bit by bit.
            const end = performance.now() + BUDGET;
            for (const piece of outdated) {
                this.build(piece);
                if (this.hasAll && performance.now() > end) {
                    break;
                }
            }
            this.hasAll = true;
        }
        for (const old of sinking) {
            if (!old.cells.some((index) => motion.isMovingAt(index))) {
                this.drop(old);
            }
        }
        return moved;
    }
    /** Where a way that comes straight at a wall meets it. */
    meet(cell: number, outX: number, outZ: number, way: ShotWay): Entry | undefined {
        const { ground: { width } } = this, side = SIDES.findIndex(({ dx, dz }) => dx === outX && dz === outZ), left = Math.floor(cell % width / PIECE) * PIECE, top = Math.floor(cell / width / PIECE) * PIECE;
        const piece = this.pieces.find((one) => one.left === left && one.top === top), wall = piece?.walls.get(4 * cell + side);
        return wall && piece!.arrays && meetTriangles(piece!.arrays.positions, piece!.arrays.indices, wall.index, wall.indexCount, way);
    }
    dispose(): void {
        if (shownWalls.owner === this) {
            shownWalls.owner = undefined;
        }
        this.group.clear();
        this.sinking.forEach((old) => this.drop(old));
        this.pieces.forEach(({ mesh }) => mesh?.geometry.dispose());
        this.material.dispose();
    }
    private forEachAround(index: number, reach: number, visit: (index: number) => void): void {
        const { width, height } = this.ground, rx = index % width, ry = Math.floor(index / width);
        for (let y = Math.max(0, ry - reach); y <= Math.min(height - 1, ry + reach); y++) {
            for (let x = Math.max(0, rx - reach); x <= Math.min(width - 1, rx + reach); x++) {
                visit(x + y * width);
            }
        }
    }
    /** Walls next to these cells may look different now. */
    private spoil(cells: readonly number[]): void {
        const { spoiled, broken, pieces, ground: { width } } = this;
        cells.forEach((index) => this.forEachAround(index, REACH, (near) => spoiled.add(near)));
        for (const index of spoiled) {
            const rx = index % width, ry = Math.floor(index / width);
            broken.add(pieces.find(({ left, top }) => rx >= left && rx < left + PIECE && ry >= top && ry < top + PIECE)!);
        }
    }
    private findEdges(index: number): void {
        const { ground, edges, rim } = this;
        for (let side = 0; side < SIDES.length && ground.contains(index); side++) {
            if (rim.findWall(index, side)) {
                edges.add(index).add(index + SIDES[side].dx + SIDES[side].dz * ground.width);
            }
        }
    }
    /**
     * Looks where buildings stand and bridges begin at an edge.
     * @returns Cells where that has changed
     */
    private findHeld(): number[] {
        const { ground, held } = this, { width } = ground, moved: number[] = [];
        this.version = ground.version;
        for (const index of this.edges) {
            const x = (index % width + 0.5) * TILE, z = (Math.floor(index / width) + 0.5) * TILE;
            const isHeld = ground.hasRoof(x, z) || ground.floorY(x, z, ABOVE) > ground.groundY(x, z) + 1;
            if (isHeld !== held.has(index)) {
                isHeld ? held.add(index) : held.delete(index);
                moved.push(index);
            }
        }
        return moved;
    }
    private build(piece: Piece): void {
        const { ground, buffer, builder, rim, detail, spoiled } = this, { left, top, arrays } = piece, walls = new Map<number, BuiltWall>();
        // What has not changed is taken from what is there.
        const known = piece.detail === detail ? piece.walls : undefined;
        this.outdated.delete(piece);
        buffer.clear();
        for (let ry = top; ry < Math.min(top + PIECE, ground.height); ry++) {
            for (let rx = left; rx < Math.min(left + PIECE, ground.width); rx++) {
                const index = rx + ry * ground.width, kept = spoiled.has(index) ? undefined : known;
                for (let side = 0; side < SIDES.length && ground.contains(index); side++) {
                    const key = 4 * index + side, old = kept?.get(key), wall = kept ? undefined : rim.findWall(index, side), { vertexCount: vertex, indexCount: first } = buffer;
                    if (!old && !wall) {
                        continue;
                    }
                    const upper = old ? old.upper : [0, 0, 0, 0];
                    if (old) {
                        buffer.append(arrays!, old);
                    }
                    else {
                        builder.build(wall!, detail);
                        ground.corners(index, upper as number[]);
                    }
                    walls.set(key, { vertex, vertexCount: buffer.vertexCount - vertex, index: first, indexCount: buffer.indexCount - first, upper });
                }
            }
        }
        piece.mesh?.geometry.dispose();
        piece.walls = walls;
        piece.detail = detail;
        if (!buffer.indexCount) {
            piece.mesh?.removeFromParent();
            piece.mesh = piece.arrays = undefined;
            return;
        }
        const geometry = createFaceGeometry(piece.arrays = buffer.finish());
        geometry.boundingSphere!.radius += spoiled.size ? MOVING_ROOM : 0;
        if (piece.mesh) {
            piece.mesh.geometry = geometry;
        }
        else {
            piece.mesh = createSolidMesh(geometry, this.material);
            piece.mesh.frustumCulled = true;
            this.group.add(piece.mesh);
        }
    }
    /** The match has taken the ground from under these walls already. One still sees them go down with it, see `aDrop` in the shader. */
    private sink(cells: readonly number[]): void {
        const { ground, pieces, buffer, sinking } = this, { width, motion } = ground, now = [0, 0, 0, 0], drops: number[] = [];
        const moving = cells.filter((index) => motion.isMovingAt(index));
        sinking.forEach((old) => old.cells.some((index) => moving.includes(index)) && this.drop(old));
        buffer.clear();
        for (const index of moving) {
            const rx = index % width, ry = Math.floor(index / width);
            const { walls, arrays } = pieces.find(({ left, top }) => rx >= left && rx < left + PIECE && ry >= top && ry < top + PIECE)!;
            ground.corners(index, now);
            for (let side = 0; side < SIDES.length; side++) {
                const wall = walls.get(4 * index + side);
                if (!wall || wall.upper.every((height, corner) => height - now[corner] < 1)) {
                    continue;
                }
                const first = buffer.vertexCount;
                buffer.append(arrays!, wall);
                for (let i = first; i < buffer.vertexCount; i++) {
                    const u = Math.min(1, Math.max(0, buffer.positions[3 * i] / TILE - rx)), v = Math.min(1, Math.max(0, buffer.positions[3 * i + 2] / TILE - ry));
                    const drop = heightIn(wall.upper, u, v) - heightIn(now, u, v);
                    buffer.positions[3 * i + 1] -= drop;
                    drops.push(Math.max(1, drop));
                }
            }
        }
        if (buffer.indexCount) {
            const geometry = createFaceGeometry(buffer.finish());
            geometry.setAttribute('aDrop', new THREE.Float32BufferAttribute(drops, 1));
            geometry.boundingSphere!.radius += MOVING_ROOM;
            const mesh = createSolidMesh(geometry, this.material);
            mesh.frustumCulled = true;
            this.group.add(mesh);
            sinking.add({ mesh, cells: moving });
        }
    }
    private drop(old: Sinking): void {
        old.mesh.removeFromParent();
        old.mesh.geometry.dispose();
        this.sinking.delete(old);
    }
}
