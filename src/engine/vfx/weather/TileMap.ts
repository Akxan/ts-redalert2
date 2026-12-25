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
        this.highest = this.fillTerrain(0, 0, width - 1, height - 1) * LEVEL_PIXELS;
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
        const { ground } = this, { turned } = ground.motion;
        this.clock += seconds;
        if (turned.length) {
            const columns = turned.map((index) => index % ground.width), rows = turned.map((index) => Math.floor(index / ground.width));
            this.fillTerrain(Math.min(...columns), Math.min(...rows), Math.max(...columns), Math.max(...rows));
            this.changed = true;
        }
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
    /**
     * Works out everything that depends on the shape of some tiles, first and last ones given.
     * @returns The highest level that was seen
     */
    private fillTerrain(left: number, top: number, right: number, bottom: number): number {
        const { ground, data } = this;
        // Whoever is this far away from them still notices them, and what he sees comes from as far on the other side.
        const reach = 2 * VALLEY_REACH, from = { x: Math.max(0, left - 2 * reach), y: Math.max(0, top - 2 * reach) };
        const width = Math.min(ground.width - 1, right + 2 * reach) - from.x + 1, height = Math.min(ground.height - 1, bottom + 2 * reach) - from.y + 1;
        const levels = new Float32Array(width * height), wet = new Float32Array(width * height);
        let highest = 0;
        for (let i = 0; i < levels.length; i++) {
            const index = from.x + (i % width) + (from.y + Math.floor(i / width)) * ground.width;
            const isThere = ground.contains(index);
            levels[i] = isThere ? getCenterY(ground, index) / LEVEL : NaN;
            wet[i] = isThere ? Number(ground.surfaceOf(index) === Surface.Water) : NaN;
            highest = Math.max(highest, levels[i] || 0);
        }
        // One tile more than the average takes in: the corner of a tile lies between four of them.
        const blanket = average(raise(levels, width, height, SMOOTH_REACH + 1), width, height, SMOOTH_REACH);
        const wide = average(average(levels, width, height, VALLEY_REACH), width, height, VALLEY_REACH);
        const water = average(wet, width, height, SMOOTH_REACH);
        for (let ry = Math.max(0, top - reach); ry <= Math.min(ground.height - 1, bottom + reach); ry++) {
            for (let rx = Math.max(0, left - reach); rx <= Math.min(ground.width - 1, right + reach); rx++) {
                const i = rx - from.x + (ry - from.y) * width, index = rx + ry * ground.width;
                const valley = (wide[i] - (levels[i] || 0)) / VALLEY_DEPTH;
                data[index * 4 + 2] = this.gather[index] = toByte(0.45 + valley * 0.45 + water[i] * 0.35);
                data[index * 4 + 3] = Math.min(255, Math.round(blanket[i] * HEIGHT_STEPS));
            }
        }
        return highest;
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
    return ground.levelY(((index % ground.width) + 0.5) * TILE, (Math.floor(index / ground.width) + 0.5) * TILE);
}
function toByte(value: number): number {
    return Math.round(Math.min(1, Math.max(0, value)) * 255);
}
