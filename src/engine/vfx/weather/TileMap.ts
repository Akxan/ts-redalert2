import * as THREE from "three";
import { Coords } from "@/game/Coords";
import { Surface, type GroundModel } from "../core/GroundModel";
import type { Terrain } from "../core/Terrain";
import type { ViewWindow } from "../core/ViewWindow";
import { toClassicPlace } from "./places";
import { average, raise } from "./tileFilters";
const TILE = Coords.LEPTONS_PER_TILE;
const LEVEL = Coords.tileHeightToWorld(1);
/** Screen pixels from one tile to the next in a row, and from row to row. */
const TILE_WIDTH = Coords.ISO_TILE_SIZE * 2;
const ROW_HEIGHT = Coords.ISO_TILE_SIZE / 2;
/** Height steps per level in the texture. */
const HEIGHT_STEPS = 8;
/** Screen pixels a level rises. */
const LEVEL_PIXELS = Coords.ISO_TILE_SIZE / 2;
/** Pixels of height for a texture value of 1. */
export const HEIGHT_RANGE = (255 / HEIGHT_STEPS) * LEVEL_PIXELS;
/** What a drop finds where it lands. */
export enum Landing {
    /** Outside the map. */
    Nothing = 0,
    Soft = 1,
    Hard = 2,
    Water = 3
}
const REFRESH_SECONDS = 0.5;
/** Rows of tiles that are checked for buildings per update, and tiles in the view that are checked for craters. */
const ROWS_PER_UPDATE = 24;
const TILES_PER_UPDATE = 60;
/** Tiles to both sides over which steps of the terrain are smoothed. */
const SMOOTH_REACH = 2;
const VALLEY_REACH = 7;
/** Levels below the surroundings that count as a deep valley. */
const VALLEY_DEPTH = 2.5;
/** Depth of a crater in world units that holds as much fog as a deep valley. */
const CRATER_DEPTH = 80;
const place = { x: 0, z: 0 };
/**
 * The map as the weather shaders need it, one texel per tile.
 * Red: height of whatever rain falls on. Green: what that is (`Landing`).
 * Blue: how much fog gathers here: in valleys, over water, in craters. Alpha: height of
 * a blanket that lies on the terrain and hangs over its edges without cutting into it.
 */
export class TileMap {
    readonly texture: THREE.DataTexture;
    /** Highest place of the terrain, in screen pixels. */
    readonly highest: number;
    private data: Uint8Array;
    /** Fog without the craters. */
    private gather: Uint8Array;
    private version = 0;
    private clock = 0;
    private row = 0;
    private cursor = 0;
    private changed = false;
    constructor(private ground: GroundModel, private terrain: Terrain, private view: ViewWindow) {
        const { width, height } = ground;
        this.data = new Uint8Array(width * height * 4);
        this.gather = new Uint8Array(width * height);
        const levels = new Float32Array(width * height);
        let highest = 0;
        for (let index = 0; index < levels.length; index++) {
            levels[index] = ground.contains(index) ? getCenterY(ground, index) / LEVEL : NaN;
            highest = Math.max(highest, levels[index] || 0);
        }
        this.highest = highest * LEVEL_PIXELS;
        this.fillTerrain(levels);
        this.texture = new THREE.DataTexture(this.data, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
        this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
        this.texture.generateMipmaps = false;
        this.texture.colorSpace = THREE.NoColorSpace;
        this.fillCover(height);
        this.upload();
    }
    /**
     * Looks for new and destroyed buildings now and then, some rows at a time.
     * @param isFoggy Whether craters matter
     */
    update(seconds: number, isFoggy: boolean): void {
        const { ground } = this;
        this.clock += seconds;
        if (this.row < ground.height) {
            this.fillCover(ROWS_PER_UPDATE);
        }
        else if (this.version !== ground.version) {
            this.version = ground.version;
            this.row = 0;
        }
        if (isFoggy) {
            this.fillCraters();
        }
        if (this.changed && this.clock >= REFRESH_SECONDS) {
            this.upload();
        }
    }
    dispose(): void {
        this.texture.dispose();
    }
    private fillTerrain(levels: Float32Array): void {
        const { ground, data } = this;
        const { width, height } = ground;
        // One tile more than the average takes in: the corner of a tile lies between four of them.
        const blanket = average(raise(levels, width, height, SMOOTH_REACH + 1), width, height, SMOOTH_REACH);
        const wide = average(average(levels, width, height, VALLEY_REACH), width, height, VALLEY_REACH);
        const water = average(Float32Array.from(levels, (_, index) =>
            ground.contains(index) ? Number(ground.surfaceOf(index) === Surface.Water) : NaN), width, height, SMOOTH_REACH);
        for (let index = 0; index < levels.length; index++) {
            const valley = (wide[index] - (levels[index] || 0)) / VALLEY_DEPTH;
            data[index * 4 + 2] = this.gather[index] = toByte(0.45 + valley * 0.45 + water[index] * 0.35);
            data[index * 4 + 3] = Math.min(255, Math.round(blanket[index] * HEIGHT_STEPS));
        }
    }
    private fillCover(rows: number): void {
        const { ground } = this;
        const { width, height } = ground;
        const end = Math.min(height, this.row + rows);
        for (let index = this.row * width; index < end * width; index++) {
            if (ground.contains(index)) {
                const surface = ground.surfaceOf(index);
                const terrain = getCenterY(ground, index);
                const cover = Math.max(terrain, ground.coverY(index));
                this.set(index * 4, Math.min(255, Math.round((cover / LEVEL) * HEIGHT_STEPS)));
                this.set(index * 4 + 1, surface === Surface.Hard || surface === Surface.Rock || cover > terrain + 1 ? Landing.Hard
                    : surface === Surface.Water ? Landing.Water : Landing.Soft);
            }
        }
        this.row = end;
    }
    private fillCraters(): void {
        const { ground, terrain, gather } = this, view = this.view.classicBox;
        const columns = Math.ceil((view.halfWidth * 2) / TILE_WIDTH) + 1;
        const rows = Math.ceil((view.halfHeight * 2 + this.highest) / ROW_HEIGHT) + 1;
        for (let i = 0; i < TILES_PER_UPDATE; i++) {
            this.cursor = (this.cursor + 1) % (columns * rows);
            const row = Math.floor(this.cursor / columns);
            toClassicPlace(view.centerX - view.halfWidth + ((this.cursor % columns) + (row % 2) / 2) * TILE_WIDTH,
                view.centerY - view.halfHeight + row * ROW_HEIGHT, place);
            const index = ground.indexAt(place.x, place.z);
            if (index >= 0) {
                const depth = -terrain.reliefAt((Math.floor(place.x / TILE) + 0.5) * TILE, (Math.floor(place.z / TILE) + 0.5) * TILE);
                this.set(index * 4 + 2, Math.min(255, gather[index] + toByte((depth / CRATER_DEPTH) * 0.45)));
            }
        }
    }
    private set(at: number, value: number): void {
        if (this.data[at] !== value) {
            this.data[at] = value;
            this.changed = true;
        }
    }
    private upload(): void {
        this.clock = 0;
        this.changed = false;
        this.texture.needsUpdate = true;
    }
}
function getCenterY(ground: GroundModel, index: number): number {
    return ground.mapY(((index % ground.width) + 0.5) * TILE, (Math.floor(index / ground.width) + 0.5) * TILE);
}
function toByte(value: number): number {
    return Math.round(Math.min(1, Math.max(0, value)) * 255);
}
