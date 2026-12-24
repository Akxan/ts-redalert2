import * as THREE from 'three';
import type { GroundModel } from '@/engine/vfx/core/GroundModel';
import { EffectsQuality, type QualityTier } from '@/performance/quality/VisualQuality';
import { createSolidMesh, SolidMaterial } from '../../material/SolidMaterial';
import { createFaceGeometry, Face, type FaceArrays, FaceBuffer, type Stretch } from './FaceBuffer';
import { type Entry, meetTriangles, type ShotWay, shownWalls } from '@/engine/vfx/breach/shots/RockTargets';
import { smoothstep } from './placeNoise';
import { CORNERS, heightIn, RIM_PARTS, type RockPlace, RockRim, SIDES, TILE } from './RockRim';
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
/** World units between two heights that nobody sees. */
const LEAST_STEP = 1;
/** What closes the gap between two cells begins so far below the upper one: where both are equally high it has no height at all. */
const TUCK = 0.25;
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
/** Shares of the height of an old wall between which its end is bent, see `placeOn`. */
const BENDS = [1, 0.42, 0.21, 0] as const;
/** World units by which what closes the gap beside such an end reaches behind the old wall and behind those that stay, whose faces lie further in than their edge. */
const BEHIND_OLD = 14, BEHIND_NEW = 90;
/** How far below the grass it stays that runs over it, in world units, and by how much a slope goes down over that length at most: what is lower is the ground in front of the wall. */
const BELOW_TURF = 4, MOST_DIP = 60;
/** A wall within the numbers of its piece. */
interface BuiltWall extends Stretch {
    /** Heights of the corners of its upper cell when it was built. */
    readonly upper: readonly number[];
    /** How high it was at both ends then, and where its upper edge ended: x and z of both. */
    readonly high: readonly [from: number, to: number];
    readonly ends: readonly number[];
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
function findEnds(edge: Float64Array): readonly number[] {
    return [edge[0], edge[2], edge[3 * RIM_PARTS], edge[3 * RIM_PARTS + 2]];
}
/** An old wall of ground that is going down, with the numbers of the piece that had it. */
interface Sinking {
    readonly wall: BuiltWall;
    readonly arrays: FaceArrays;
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
    /** Old walls of cells that still move, numbered as in `Piece`, the mesh of all of them, and whether that has to be made again. */
    private readonly sinking = new Map<number, Sinking>();
    private falling?: THREE.Mesh;
    private hasFallen = false;
    /** Pieces that no longer fit the ground, and those that only have the wrong detail. */
    private readonly broken = new Set<Piece>();
    private readonly outdated = new Set<Piece>();
    /** Cells whose walls have to be made again. */
    private readonly spoiled = new Set<number>();
    /** Cells at the edge or at the foot of a wall, and those of them whose edge has to stay where it is. */
    private readonly edges = new Set<number>();
    private readonly held = new Set<number>();
    private readonly upper = [0, 0, 0, 0];
    private readonly lower = [0, 0, 0, 0];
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
        const { ground: { version }, broken, outdated } = this, moved = version === this.version ? [] : this.findHeld();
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
        this.fall();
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
        this.falling?.geometry.dispose();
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
                    const upper = old ? old.upper : [0, 0, 0, 0], high = old ? old.high : [wall!.highFrom - wall!.lowFrom, wall!.highTo - wall!.lowTo] as const;
                    const ends = old ? old.ends : findEnds(rim.findRim(wall!).edge);
                    if (old) {
                        buffer.append(arrays!, old);
                    }
                    else {
                        builder.build(wall!, detail);
                        ground.corners(index, upper as number[]);
                    }
                    walls.set(key, { vertex, vertexCount: buffer.vertexCount - vertex, index: first, indexCount: buffer.indexCount - first, upper, high, ends });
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
    /**
     * The match has taken the ground from under these walls already. One still sees them go down with it, see `aDrop` in the shader. What
     * hits the same ground once more before it lies still takes nothing away from them: they go on from where they are.
     */
    private sink(cells: readonly number[]): void {
        const { ground, pieces, sinking } = this, { width, motion } = ground, now = [0, 0, 0, 0];
        this.hasFallen ||= motion.isMoving;
        for (const index of cells) {
            if (!motion.isMovingAt(index)) {
                continue;
            }
            const rx = index % width, ry = Math.floor(index / width);
            const { walls, arrays } = pieces.find(({ left, top }) => rx >= left && rx < left + PIECE && ry >= top && ry < top + PIECE)!;
            ground.corners(index, now);
            for (let side = 0; side < SIDES.length; side++) {
                const key = 4 * index + side, wall = walls.get(key);
                if (wall && !sinking.has(key) && wall.upper.some((height, corner) => height - now[corner] >= LEAST_STEP)) {
                    sinking.set(key, { wall, arrays: arrays! });
                }
            }
        }
    }
    /** Makes the mesh of all that goes down, and takes it away when the ground lies still. */
    private fall(): void {
        const { ground: { motion }, sinking, falling } = this;
        for (const key of sinking.keys()) {
            if (!motion.isMovingAt(key >> 2)) {
                sinking.delete(key);
            }
        }
        if (motion.isMoving && !this.hasFallen) {
            return;
        }
        this.hasFallen = false;
        falling?.removeFromParent();
        falling?.geometry.dispose();
        this.falling = undefined;
        if (motion.isMoving) {
            const geometry = this.createFalling();
            geometry.boundingSphere!.radius += MOVING_ROOM;
            this.falling = createSolidMesh(geometry, this.material);
            this.falling.frustumCulled = true;
            this.group.add(this.falling);
        }
    }
    private createFalling(): THREE.BufferGeometry {
        const { ground, buffer, sinking } = this, { width, motion } = ground, now = [0, 0, 0, 0], drops: number[] = [];
        buffer.clear();
        for (const [key, { wall, arrays }] of sinking) {
            const index = key >> 2, rx = index % width, ry = Math.floor(index / width), first = buffer.vertexCount;
            ground.corners(index, now);
            buffer.append(arrays, wall);
            for (let i = first; i < buffer.vertexCount; i++) {
                const u = Math.min(1, Math.max(0, buffer.positions[3 * i] / TILE - rx)), v = Math.min(1, Math.max(0, buffer.positions[3 * i + 2] / TILE - ry));
                const drop = heightIn(wall.upper, u, v) - heightIn(now, u, v);
                buffer.positions[3 * i + 1] -= drop;
                drops.push(Math.max(1, drop));
            }
            this.joinEnds(index, key % 4, wall, now, drops);
        }
        for (const index of motion.moving) {
            for (let side = 0; side < SIDES.length; side++) {
                const { dx, dz } = SIDES[side], other = this.rim.indexOf(index % width + dx, Math.floor(index / width) + dz);
                if (other >= 0) {
                    this.close(index, side, other, drops);
                    // The neighbour does the same if it moves itself.
                    motion.isMovingAt(other) || this.close(other, (side + 2) % 4, index, drops);
                }
            }
        }
        const geometry = createFaceGeometry(buffer.finish());
        geometry.setAttribute('aDrop', new THREE.Float32BufferAttribute(drops, 1));
        return geometry;
    }
    /**
     * The walls that stay beside an old one have moved to the corner that they will have without it: what is left open between them goes
     * down with the old one.
     * @param now Corners of the cell above as the match has them
     */
    private joinEnds(index: number, side: number, { high, ends, upper }: BuiltWall, now: readonly number[], drops: number[]): void {
        const { buffer, ground, ground: { width }, rim } = this, { dx, dz, from, to } = SIDES[side], rx = index % width, ry = Math.floor(index / width);
        for (const [corner, end] of [[from, 0], [to, 1]]) {
            const [cx, cz] = CORNERS[corner], x = (rx + cx) * TILE, z = (ry + cz) * TILE, oldX = ends[2 * end], oldZ = ends[2 * end + 1];
            const edge = high[end] < LEAST_STEP ? null : rim.findEdgeAt(rx + cx, ry + cz), wayX = edge ? edge.x - oldX : 0, wayZ = edge ? edge.z - oldZ : 0, way = Math.hypot(wayX, wayZ);
            if (way < LEAST_STEP) {
                continue;
            }
            const first = buffer.vertexCount;
            Object.assign(buffer, { rx, ry, outX: dx, outZ: dz });
            for (const rise of BENDS) {
                const share = smoothstep(0, 0.42, rise);
                for (const along of [-BEHIND_OLD / way, 1 + BEHIND_NEW / way]) {
                    const px = x + (oldX + wayX * along - x) * share, pz = z + (oldZ + wayZ * along - z) * share;
                    const u = Math.min(1, Math.max(0, px / TILE - rx)), v = Math.min(1, Math.max(0, pz / TILE - ry));
                    // Where the land slopes down behind the edge nothing may look out of it.
                    const land = ground.mapY(px, pz), top = upper[corner] - land < MOST_DIP ? land - BELOW_TURF : Infinity, y = Math.min(upper[corner] - (1 - rise) * high[end], top);
                    buffer.vertex(px, y - heightIn(upper, u, v) + heightIn(now, u, v), pz, 0.8, 0.5, Face.Gap, 1, 1);
                    drops.push(1);
                }
            }
            for (let row = first; row < buffer.vertexCount - 2; row += 2) {
                buffer.quad(row, row + 2, row + 3, row + 1);
            }
        }
    }
    /** Two cells that go down at different times would leave a gap to look through, and so would an old wall whose foot sinks faster than itself. */
    private close(index: number, side: number, below: number, drops: number[]): void {
        const { ground, buffer, upper, lower } = this, { dx, dz, from, to, otherFrom, otherTo } = SIDES[side];
        ground.corners(index, upper);
        ground.corners(below, lower);
        if (upper[from] - lower[otherFrom] >= LEAST_STEP || upper[to] - lower[otherTo] >= LEAST_STEP) {
            // The new wall is there already, and its edge goes with the ground above.
            return;
        }
        const rx = index % ground.width, ry = Math.floor(index / ground.width), old = this.sinking.get(4 * index + side), first = buffer.vertexCount;
        Object.assign(buffer, { rx, ry, outX: dx, outZ: dz });
        for (const [corner, otherCorner, end] of [[from, otherFrom, 0], [to, otherTo, 1]]) {
            const [cx, cz] = CORNERS[corner], y = upper[corner] - Math.max(TUCK, old ? old.wall.high[end] : 0);
            for (const rise of [1, 0]) {
                buffer.vertex((rx + cx) * TILE, y, (ry + cz) * TILE, 0.8, 0.5, Face.Gap, rise, 1);
                drops.push(lower[otherCorner] - y);
            }
        }
        buffer.quad(first, first + 1, first + 3, first + 2);
    }
}
