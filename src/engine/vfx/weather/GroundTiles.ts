import * as THREE from "three";
import { TextureParts } from "@/engine/gfx/TextureParts";
import { Coords } from "@/game/Coords";
import { Paving, Surface, type GroundModel } from "../core/GroundModel";
import type { LightGrid } from "../core/LightGrid";
import type { ViewWindow } from "../core/ViewWindow";
import { getTerrainNoise, NOISE_SIZE } from "../terrain/terrainNoise";
import { PART_CELLS, PART_COLUMNS, type TileParts } from "../terrain/TileParts";
import { HillRims } from "./HillRims";
import type { Uniforms } from "./layers/WeatherLayer";
import { toClassicPlace } from "./places";
const TILE = Coords.LEPTONS_PER_TILE;
const LEVEL = Coords.tileHeightToWorld(1);
const HEIGHT_STEPS = 8;
/** Bits next to the `Surface` in the alpha channel of `uFaces`. */
export enum Face {
    Ramp = 8,
    /** Something with a roof stands here. */
    Built = 16,
    /** A wall or a cliff rises behind the tile, or a building next to it. */
    Sheltered = 32,
    Missing = 64,
    /** A flat picture of a building lies on the ground, nothing may be painted over it. */
    Yard = 128
}
/** The bits of the `Surface` itself. */
const SURFACE = 7;
/** Tiles in the view whose light is checked per frame. */
const CHECKS = 260;
const UPLOAD_SECONDS = 0.1;
const TILE_WIDTH = Coords.ISO_TILE_SIZE * 2;
const ROW_HEIGHT = Coords.ISO_TILE_SIZE / 2;
const place = { x: 0, z: 0 };
const heights = [0, 0, 0, 0];
/**
 * Shape and light of the ground for everything that is drawn on it, one texel per tile.
 * `uCorners`: heights at (x, z+1), (x, z), (x+1, z), (x+1, z+1) in eighths of a level.
 * `uFaces`: light of the map, 0.5 is neutral, and in alpha the `Surface` with the bits of `Face`.
 */
export class GroundTiles {
    readonly uniforms: Uniforms;
    private corners: THREE.DataTexture;
    private faces: THREE.DataTexture;
    private numbers: THREE.DataTexture;
    private parts: THREE.DataTexture;
    private grain: THREE.DataTexture;
    private rims: HillRims;
    /** Changed corners for the graphics card. */
    private sunk: TextureParts;
    private tileParts?: TileParts;
    private data: Uint8Array;
    private stamps: Uint32Array;
    private version = -1;
    private cursor = 0;
    private clock = 0;
    private changed = true;
    /** Tiles looked at since the last one with water on it, and those in the view. */
    private sinceWater = Infinity;
    private inView = 0;
    /** @param highest Height of the highest ground in pixels */
    constructor(private ground: GroundModel, private light: LightGrid, private view: ViewWindow, private highest: number) {
        const { width, height } = ground;
        this.data = new Uint8Array(width * height * 4).fill(128);
        this.stamps = new Uint32Array(width * height);
        this.corners = createTable(new Uint8Array(width * height * 4), width, height);
        this.sunk = new TextureParts(this.corners);
        for (let index = 0; index < width * height; index++) {
            this.writeCorners(index);
        }
        this.faces = createTable(this.data, width, height);
        this.numbers = createTable(new Uint8Array(width * height * 2), width, height, THREE.RGFormat);
        this.parts = createTable(new Uint8Array(1), 1, 1, THREE.RedFormat);
        this.grain = createTable(getTerrainNoise(), NOISE_SIZE, NOISE_SIZE);
        this.grain.minFilter = this.grain.magFilter = THREE.LinearFilter;
        this.grain.wrapS = this.grain.wrapT = THREE.RepeatWrapping;
        this.rims = new HillRims(ground);
        this.uniforms = {
            uCorners: { value: this.corners }, uFaces: { value: this.faces }, uPartNumbers: { value: this.numbers },
            uParts: { value: this.parts }, uGrain: { value: this.grain }, ...this.rims.uniforms,
        };
        this.update(0);
    }
    /** Which parts of the tiles are water, sand, grass, soil and rock. */
    setParts(parts: TileParts): void {
        const { masks, height } = parts;
        this.tileParts = parts;
        this.writeCodes();
        this.writeNumbers();
        this.parts.dispose();
        this.parts = createTable(masks, PART_COLUMNS * PART_CELLS, height, THREE.RedFormat);
        this.uniforms.uParts.value = this.parts;
    }
    /** What the ground looks like at a place, finer than the map knows it. */
    lookAt(x: number, z: number): Surface {
        const { ground, tileParts } = this;
        const index = ground.indexAt(x, z);
        const numbers = this.numbers.image.data as Uint8Array;
        const number = index >= 0 ? numbers[index * 2] + numbers[index * 2 + 1] * 256 : 0;
        if (!tileParts || !number) {
            return index >= 0 ? this.kindOf(index) : ground.surfaceAt(x, z);
        }
        const column = ((number - 1) % PART_COLUMNS) * PART_CELLS + Math.floor((x / TILE - Math.floor(x / TILE)) * PART_CELLS);
        const row = Math.floor((number - 1) / PART_COLUMNS) * PART_CELLS + Math.floor((z / TILE - Math.floor(z / TILE)) * PART_CELLS);
        return tileParts.masks[column + row * PART_COLUMNS * PART_CELLS];
    }
    /** Whether there is a sea, a lake or a river in the view. It takes a moment until that is known. */
    get hasWater(): boolean {
        return this.sinceWater <= this.inView;
    }
    /** @param hasRims Whether the tiles are pictures, which reach a little over the edge of a hill */
    update(seconds: number, hasRims: boolean = true): void {
        const { ground, light, stamps, data } = this, view = this.view.classicBox;
        if (this.version !== ground.builds) {
            this.version = ground.builds;
            this.writeCodes();
            this.writeNumbers();
        }
        if (ground.motion.touched.length || ground.motion.turned.length) {
            this.followGround();
        }
        const top = view.centerY - view.halfHeight;
        const bottom = view.centerY + view.halfHeight + this.highest;
        const first = Math.floor(top / ROW_HEIGHT) - 1;
        this.rims.update(ground, first, hasRims ? Math.ceil(bottom / ROW_HEIGHT) : first);
        const columns = Math.ceil((view.halfWidth * 2) / TILE_WIDTH) + 2;
        const rows = Math.ceil((bottom - top) / ROW_HEIGHT) + 2;
        this.inView = columns * rows;
        for (let i = 0; i < CHECKS; i++) {
            this.cursor = (this.cursor + 1) % (columns * rows);
            const row = Math.floor(this.cursor / columns);
            toClassicPlace(view.centerX - view.halfWidth + ((this.cursor % columns) + (row % 2) / 2) * TILE_WIDTH, top + row * ROW_HEIGHT, place);
            const index = ground.indexAt(place.x, place.z);
            this.sinceWater = index >= 0 && (data[index * 4 + 3] & SURFACE) === Surface.Water ? 0 : this.sinceWater + 1;
            if (index >= 0 && stamps[index] !== light.version) {
                stamps[index] = light.version;
                const tint = light.tintAt(place.x, place.z);
                data[index * 4] = tint;
                data[index * 4 + 1] = tint >> 8;
                data[index * 4 + 2] = tint >> 16;
                this.changed = true;
            }
        }
        this.clock += seconds;
        if (this.changed && (this.clock > UPLOAD_SECONDS || !seconds)) {
            this.clock = 0;
            this.changed = false;
            this.faces.needsUpdate = true;
        }
    }
    /** Call after the GL context was lost. */
    invalidate(): void {
        this.sunk.sendAll();
    }
    dispose(): void {
        for (const table of [this.corners, this.faces, this.numbers, this.parts, this.grain, this.rims]) {
            table.dispose();
        }
    }
    private writeCorners(index: number): void {
        const { ground } = this;
        if (ground.contains(index)) {
            ground.shownCorners(index, heights);
            const data = this.corners.image.data as Uint8Array;
            heights.forEach((y, corner) => (data[index * 4 + corner] = Math.min(255, Math.round((y / LEVEL) * HEIGHT_STEPS))));
        }
    }
    /** Breaking ground takes along what the weather has put on it. Its new surface and the shelter of its walls show when it is halfway. */
    private followGround(): void {
        const { ground, sunk, rims } = this, { touched, turned } = ground.motion;
        for (const cells of [touched, turned]) {
            for (const index of cells) {
                this.writeCorners(index);
                sunk.add(index * 4, 4);
            }
        }
        if (turned.length) {
            for (const index of turned) {
                const rx = index % ground.width, ry = Math.floor(index / ground.width);
                this.writeCode(index);
                for (const other of [rx > 0 ? index - 1 : -1, rx < ground.width - 1 ? index + 1 : -1, index - ground.width, ry < ground.height - 1 ? index + ground.width : -1]) {
                    if (other >= 0) {
                        this.writeCode(other);
                    }
                }
            }
            this.changed = true;
            this.writeNumbers();
            rims.isOld = true;
        }
    }
    private writeCodes(): void {
        const { width, height } = this.ground;
        for (let index = 0; index < width * height; index++) {
            this.writeCode(index);
        }
        this.changed = true;
    }
    private writeCode(index: number): void {
        const { ground, data } = this;
        let code = Face.Missing;
        if (ground.contains(index)) {
            const x = ((index % ground.width) + 0.5) * TILE;
            const z = (Math.floor(index / ground.width) + 0.5) * TILE;
            const own = ground.levelY(x, z);
            const isBehind = (dx: number, dz: number) => ground.hasRoof(x + dx * TILE, z + dz * TILE) ||
                ground.levelY(x + dx * TILE, z + dz * TILE) > own + LEVEL * 1.4;
            const kind = this.kindOf(index);
            const isSheltered = kind !== Surface.Water &&
                (isBehind(-1, 0) || isBehind(0, -1) || isBehind(1, 0) || isBehind(0, 1));
            code = kind | (ground.isRamp(index) ? Face.Ramp : 0) | (ground.hasRoof(x, z) ? Face.Built : 0) |
                (ground.pavingOf(index) === Paving.Yard ? Face.Yard : 0) | (isSheltered ? Face.Sheltered : 0);
        }
        data[index * 4 + 3] = code;
    }
    /** What most of a tile is. Its picture does not count below a bridge. */
    private kindOf(index: number): Surface {
        const { ground, tileParts } = this;
        return !tileParts || ground.pavingOf(index) === Paving.LowBridge ? ground.surfaceOf(index) : tileParts.kinds[index];
    }
    private writeNumbers(): void {
        const numbers = this.numbers.image.data as Uint8Array;
        if (this.tileParts) {
            numbers.set(this.tileParts.numbers);
            for (let index = 0; index < numbers.length / 2; index++) {
                if (this.ground.pavingOf(index) === Paving.LowBridge) {
                    numbers[index * 2] = numbers[index * 2 + 1] = 0;
                }
            }
            this.numbers.needsUpdate = true;
        }
    }
}
function createTable(data: Uint8Array, width: number, height: number, format: THREE.PixelFormat = THREE.RGBAFormat): THREE.DataTexture {
    const texture = new THREE.DataTexture(data, width, height, format, THREE.UnsignedByteType);
    texture.minFilter = texture.magFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.unpackAlignment = 1;
    texture.colorSpace = THREE.NoColorSpace;
    texture.needsUpdate = true;
    return texture;
}
