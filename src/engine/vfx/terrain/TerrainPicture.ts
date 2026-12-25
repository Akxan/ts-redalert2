import * as THREE from "three";
import { dugGround } from "@/engine/gfx/material/dugGround";
import { sendVertices } from "@/engine/gfx/sendVertices";
import { TextureParts } from "@/engine/gfx/TextureParts";
import type { GroundModel, Surface } from "../core/GroundModel";
import { NEUTRAL_TINT, type LightGrid } from "../core/LightGrid";
import { PIXEL_IN_WORLD } from "../core/SpriteBatch";
import type { ViewWindow } from "../core/ViewWindow";
import { PitLayer } from "./crater/PitLayer";
import { BREAK_BITS, PLAIN_BIT } from "./paint/landKinds";
import { moveFrost } from "./paint/frost";
import { createLandMap, getLandReach, LAND_REACH, writeLandMap, type TileBox } from "./paint/landMap";
import { createLandTones } from "./paint/landTones";
import { LandWind } from "./paint/LandWind";
import { ShaderSwap, type Defines } from "./ShaderSwap";
import { getPuddleLevel } from "./TerrainFlow";
import type { TerrainGrid } from "./TerrainGrid";
import { CELL, getTileBit, getTileBits, getTileLines, getTilesBeside, PAGE, PAGE_SIZE, PAGE_TILES, SIDES, STRIDE, type Side, type TerrainPage } from "./TerrainPage";
import { getTerrainNoise, NOISE_SIZE } from "./terrainNoise";
import { COVER_FULL, FLUID_SCALE, OVERLAP, RED_SCALE, RELIEF_ZERO, TERRAIN_FRAGMENT_SHADER, TERRAIN_VERTEX_SHADER, WATER_SCALE } from "./terrainShader";
import { createToneTable, TONE_STEPS } from "./terrainTones";
import { PART_CELLS, PART_COLUMNS, type TileParts } from "./TileParts";
const TILE = 256;
/** Way over the ground, along both axes, that the blades at the far edge of a plateau hide behind it. */
const RIM = 150;
/** Height of one pixel of the screen, and half the thickness of a tile that is seen from its edge. */
const PIXEL_HEIGHT = PIXEL_IN_WORLD * (2 / Math.sqrt(3));
const THIN = 8;
/** Tiles along one side of a piece of the mesh. */
const CHUNK = 32;
const PAGE_BYTES = STRIDE * STRIDE * 4;
const MUD_BYTES = STRIDE * STRIDE * 4;
/** Real seconds between two uploads of the same page while liquids run, while things fade, and for its seams. */
const FLOW_UPLOAD = 0.12;
const FADE_UPLOAD = 0.4;
/** The same while earth slides or waves run, in the rhythm of the match. */
const MOVING_UPLOAD = 0.064;
const SEAM_UPLOAD = 0.5;
/** The highest rim is seen this many cells further up the screen, the bottom of the deepest hole as many further down. */
const RIM_CELLS = 3;
/** Cells around a changed one that take something from it: colours go over into each other, and slopes are measured from one to the next. */
const SOFT_CELLS = 2;
/** Cells that something as high as 1 hides behind it at most, when the 3D view looks from as low as it can. */
const HIDDEN_CELLS = 3.1 / CELL;
const PIT_CELLS = 14;
/** Rows of a chunk that get their light worked out again per frame. */
const LIGHT_ROWS = 14;
/** Pixels around the screen where the ground is made ready before one sees it. */
const NEAR_VIEW = 420;
/** Above the map tiles, below ore, walls and small marks. */
const RENDER_ORDER = -1.5;
const viewport = new THREE.Vector4();
const origin = new THREE.Vector3();
/** Heights of the corners of a tile, and of its neighbour. */
const corners = [0, 0, 0, 0];
const others = [0, 0, 0, 0];
/** Filled while the cells of a page are written: changed tiles, those where shells have dug, deepest and highest place, and which layers have other bytes now, by their numbers. */
const found = { mask: 0, wide: 0, dug: 0, lowest: 0, highest: 0, layers: 0 };
/** Order of the layers of a page. */
const enum Layer { Grounds, Marks, Muds, Pits }
const ALL_LAYERS = 0b1111;
interface Upload {
    at: number;
    /** When its waves were sent the last time, alone or with everything else. */
    rippledAt: number;
    /** Box of the page as it was sent, see `TerrainPage`. */
    left: number;
    right: number;
    top: number;
    bottom: number;
    /** One bit per changed tile, depth of the deepest and height of the highest place. */
    mask: number;
    /** The same for the 3D view, which looks from any side: tiles in which anything is seen of what has changed. */
    wide: number;
    depth: number;
    rim: number;
    /** Those of them in which anything is seen of what shells have dug. */
    dug: number;
}
/** What the ground grid may know about mud. */
interface Muddy {
    mud?: number;
    mire?: Float32Array;
    crust?: Float32Array;
}
/** How much work the layer puts into its picture. */
export interface PictureDetail {
    /** Samples along a line of sight, 0 = craters without depth. */
    steps: number;
    /** 0 leaves the pictures of the map tiles, 1 still grass, 2 with wind, 3 everything. */
    painted: number;
}
interface Chunk {
    mesh: THREE.Mesh;
    left: number;
    top: number;
    /** The first of its vertices for every tile. */
    corners: ReadonlyMap<number, number>;
    /** Light version of the finished rows, and of the pass that is running. */
    lightVersion: number;
    passVersion: number;
    lightRow: number;
}
/** Draws the changed ground, wet ground and snow in one layer right above the map tiles. */
export class TerrainPicture {
    readonly root = new THREE.Object3D();
    readonly wind = new LandWind();
    private grounds: THREE.DataArrayTexture;
    private marks: THREE.DataArrayTexture;
    /** Extra water in churned earth, crust, broken stones and their dust. */
    private muds: THREE.DataArrayTexture;
    private pits: PitLayer;
    /** The bytes of the first three layers, all four of a place at once. */
    private places: Uint32Array[];
    private pages: THREE.DataTexture;
    private tiles: THREE.DataTexture;
    private noise: THREE.DataTexture;
    private tones: THREE.DataTexture;
    private partNumbers: THREE.DataTexture;
    private partRows: TextureParts;
    private parts: THREE.DataTexture;
    private landMap: THREE.DataTexture;
    private landRows: TextureParts;
    private landTones: THREE.DataTexture;
    private kinds?: Uint8Array;
    private tileParts?: TileParts;
    /** Pieces of the mesh whose ground has another shape now. */
    private readonly outdated = new Set<Chunk>();
    /** What the shaders need to know about the changes of the ground. The 3D view draws with them too. */
    readonly uniforms: Record<string, THREE.IUniform>;
    private shader: ShaderSwap;
    /** False when the graphics driver does not take the painter. */
    private canPaint = true;
    private chunks: Chunk[] = [];
    private pagesWide: number;
    private pagesHigh: number;
    /** Light at a fixed place. Tiles store their light compared with it, so that a flash reaches all of them at once. */
    private reference: { x: number; z: number };
    private ambient = NEUTRAL_TINT;
    private uploads = new Map<TerrainPage, Upload>();
    private entriesOutdated = false;
    private cursor = 0;
    private clock = 0;
    /** Share of the land that looks frozen, and seconds of the match at the last frame. */
    private frost = 0;
    private lastUpdate?: number;
    private frame = -1;
    constructor(private grid: TerrainGrid, private ground: GroundModel, private light: LightGrid, private view: ViewWindow, private detail: PictureDetail) {
        const { width, height } = ground;
        this.pagesWide = Math.ceil(width / PAGE_TILES);
        this.pagesHigh = Math.ceil(height / PAGE_TILES);
        this.reference = findMiddle(ground);
        const layer = (bytes: number = PAGE_BYTES, format: THREE.PixelFormat = THREE.RGBAFormat) => {
            const texture = new THREE.DataArrayTexture(new Uint8Array(bytes * grid.maxPages), STRIDE, STRIDE, grid.maxPages);
            texture.format = format;
            texture.magFilter = texture.minFilter = THREE.LinearFilter;
            texture.needsUpdate = true;
            return texture;
        };
        this.grounds = layer();
        this.marks = layer();
        this.muds = layer(MUD_BYTES);
        this.pits = new PitLayer(grid.maxPages);
        this.places = [this.grounds, this.marks, this.muds].map(({ image }) => new Uint32Array((image.data as Uint8Array).buffer));
        this.pages = createTable(new Uint8Array(this.pagesWide * 2 * this.pagesHigh * 4), this.pagesWide * 2, this.pagesHigh);
        this.tiles = createTable(new Uint8Array(width * height * 4).fill(128), width, height);
        this.noise = createTable(getTerrainNoise(), NOISE_SIZE, NOISE_SIZE);
        this.noise.magFilter = this.noise.minFilter = THREE.LinearFilter;
        this.noise.wrapS = this.noise.wrapT = THREE.RepeatWrapping;
        const tones = createToneTable();
        this.tones = createTable(tones.data, TONE_STEPS, tones.rows);
        this.partNumbers = createTable(new Uint8Array(width * height * 2), width, height, THREE.RGFormat);
        this.partRows = new TextureParts(this.partNumbers);
        this.parts = createTable(new Uint8Array(1), 1, 1, THREE.RedFormat);
        // No parts yet, and far from everything.
        this.landMap = createTable(new Uint8Array(width * height * 4).map((_, i) => (i % 2 ? 255 : 0)), width, height);
        this.landMap.magFilter = this.landMap.minFilter = THREE.LinearFilter;
        this.landRows = new TextureParts(this.landMap);
        const landTones = createLandTones();
        this.landTones = createTable(landTones.data, landTones.width, landTones.height);
        // Whoever wants a tone between two of them gets it in one reading.
        this.landTones.minFilter = this.landTones.magFilter = THREE.LinearFilter;
        dugGround.dugPages.value = this.pages;
        dugGround.dugLevels.value = this.grounds;
        dugGround.dugFormat.value.set(PAGE_SIZE, CELL, STRIDE, RELIEF_ZERO);
        this.uniforms = {
            uGround: { value: this.grounds },
            uMarks: { value: this.marks },
            uMuds: { value: this.muds },
            uPits: { value: this.pits.texture },
            uMud: { value: 0 },
            uPages: { value: this.pages },
            uTiles: { value: this.tiles },
            uPartNumbers: { value: this.partNumbers },
            uParts: { value: this.parts },
            uGroundMap: { value: this.landMap },
            uLandTones: { value: this.landTones },
            uNoise: { value: this.noise },
            uTurf: { value: grid.turf.texture },
            uTones: { value: this.tones },
            uOrigin: { value: new THREE.Vector4() },
            uPixel: { value: 1 },
            uWeather: { value: new THREE.Vector4() },
            uAmbient: { value: new THREE.Vector3(1, 1, 1) },
            uFrozen: { value: 0 },
            uParched: { value: 0 },
            uTime: { value: 0 },
            uWaves: { value: 0 },
            uAlone: { value: 0 },
            uWind: { value: this.wind.force },
            uWindWay: { value: this.wind.way },
            uPixel3: { value: new THREE.Vector2(PIXEL_IN_WORLD, PIXEL_IN_WORLD * 2) },
            uView: { value: new THREE.Vector2(-Math.SQRT1_2, -Math.SQRT1_2) },
            uReach: { value: Math.sqrt(3) },
        };
        this.shader = new ShaderSwap((defines) => new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3,
            vertexShader: TERRAIN_VERTEX_SHADER,
            fragmentShader: TERRAIN_FRAGMENT_SHADER,
            defines,
            uniforms: this.uniforms,
            side: THREE.DoubleSide,
            depthWrite: false,
            transparent: false,
            blending: THREE.CustomBlending,
            blendSrc: THREE.OneFactor,
            blendDst: THREE.OneMinusSrcAlphaFactor,
        }), this.getDefines());
        this.writeSurfaces();
        this.root.name = "vfx_terrain";
        this.root.matrixAutoUpdate = false;
        for (let top = 0; top < height; top += CHUNK) {
            for (let left = 0; left < width; left += CHUNK) {
                this.addChunk(left, top);
            }
        }
    }
    /** Whether the land is painted, instead of only changed on the pictures of the map. */
    get isPainted(): boolean {
        return this.shader.defines.PAINTED > 0;
    }
    /** Without the pictures of the map nothing else hides what lies behind a hill, so the hill has to do it itself. */
    setAlone(isAlone: boolean): void {
        const { current } = this.shader;
        current.depthWrite = isAlone;
        current.blending = isAlone ? THREE.NoBlending : THREE.CustomBlending;
        this.uniforms.uAlone.value = isAlone ? 1 : 0;
    }
    /** The surface of the land for another material. */
    createCover(material: THREE.Material): THREE.Object3D {
        const cover = new THREE.Object3D();
        cover.name = "vfx_terrain_cover";
        cover.matrixAutoUpdate = false;
        for (const { mesh: { geometry } } of this.chunks) {
            const mesh = new THREE.Mesh(geometry, material);
            mesh.renderOrder = RENDER_ORDER;
            mesh.matrixAutoUpdate = false;
            mesh.raycast = () => { };
            cover.add(mesh);
        }
        return cover;
    }
    setDetail(detail: PictureDetail): void {
        this.detail = detail;
        this.shader.request(this.getDefines());
    }
    /** Between two frames: brings in the shader for a new level of detail. Without a renderer it is not waited for. */
    updateShader(renderer?: THREE.WebGLRenderer): void {
        const isRefused = renderer && this.isPainted && this.shader.isRefused(renderer);
        if (isRefused) {
            console.warn("The graphics driver does not take the painted ground, the pictures of the map stay");
            this.canPaint = false;
            this.setDetail(this.detail);
        }
        // Nothing is on the screen meanwhile, so there is no use in waiting.
        if (this.shader.advance(isRefused ? undefined : renderer)) {
            for (const { mesh } of this.chunks) {
                mesh.material = this.shader.current;
            }
        }
    }
    /** Tells which parts of the tiles are what kind of ground. */
    setParts(parts: TileParts): void {
        this.tileParts = parts;
        (this.partNumbers.image.data as Uint8Array).set(parts.numbers);
        this.partRows.sendAll();
        this.parts.dispose();
        this.parts = createTable(parts.masks, PART_COLUMNS * PART_CELLS, parts.height, THREE.RedFormat);
        this.uniforms.uParts.value = this.parts;
        (this.landMap.image.data as Uint8Array).set(createLandMap(this.ground, parts));
        this.landRows.sendAll();
        this.kinds = parts.kinds;
        this.writeSurfaces();
    }
    /** The ground of some cells has broken: another kind lies there, and it goes on higher or lower beside them. */
    turn(cells: readonly number[]): void {
        const { width, height } = this.ground, { tileParts } = this, near = new Set<number>();
        for (const index of cells) {
            const rx = index % width, ry = Math.floor(index / width);
            for (let z = Math.max(0, ry - 1); z <= Math.min(height - 1, ry + 1); z++) {
                for (let x = Math.max(0, rx - 1); x <= Math.min(width - 1, rx + 1); x++) {
                    near.add(x + z * width);
                }
            }
        }
        if (tileParts) {
            const numbers = this.partNumbers.image.data as Uint8Array;
            for (const index of cells) {
                numbers[index * 2] = tileParts.numbers[index * 2];
                numbers[index * 2 + 1] = tileParts.numbers[index * 2 + 1];
                this.partRows.add(index * 2, 2);
            }
            for (const box of findBoxes(cells, width)) {
                const { left, top, right, bottom } = getLandReach(this.ground, box);
                writeLandMap(this.landMap.image.data as Uint8Array, this.ground, tileParts, { left, top, right, bottom });
                for (let ry = top; ry < bottom; ry++) {
                    this.landRows.add((left + ry * width) * 4, (right - left) * 4);
                }
            }
        }
        const data = this.tiles.image.data as Uint8Array;
        near.forEach((index) => {
            data[index * 4 + 3] = this.getCode(index);
            this.writeTint(index);
            this.sendTiles(index, 1);
        });
        this.tiles.needsUpdate = true;
        near.forEach((index) => this.outdate(index));
    }
    addPage(page: TerrainPage, exists: boolean): void {
        if (exists) {
            this.clearLayer(page.slot);
        }
        else {
            this.uploads.delete(page);
            this.entriesOutdated = true;
        }
    }
    isVisible = (page: Pick<TerrainPage, "px" | "pz">): boolean => {
        const x = (page.px + 0.5) * PAGE_SIZE;
        const z = (page.pz + 0.5) * PAGE_SIZE;
        return this.view.contains(x, this.ground.mapY(x, z), z, 150);
    };
    /** The same with some room around the screen. */
    isNear = (px: number, pz: number): boolean => {
        const x = (px + 0.5) * PAGE_SIZE, z = (pz + 0.5) * PAGE_SIZE;
        return this.view.contains(x, this.ground.mapY(x, z), z, NEAR_VIEW);
    };
    /** After a lost GL context everything has to be sent again. */
    invalidate(): void {
        this.grounds.clearLayerUpdates();
        this.marks.clearLayerUpdates();
        this.muds.clearLayerUpdates();
        this.pits.texture.clearLayerUpdates();
        this.tiles.clearUpdateRanges();
        this.partRows.sendAll();
        this.landRows.sendAll();
        for (const texture of this.textures) {
            texture.userData.uploaded = false;
            texture.needsUpdate = true;
        }
        this.shader.invalidate();
    }
    /** @param uploads Pages that may be sent in this frame, new ones not counted */
    update(time: number, realDt: number, waves: number, uploads: number): void {
        this.clock += realDt;
        const { climate } = this.grid;
        const { uWeather, uMud, uFrozen, uParched, uTime, uWaves, uAmbient } = this.uniforms;
        uWeather.value.set(climate.wetness * (1 - climate.snow), climate.snow, getPuddleLevel(climate), climate.rain);
        uMud.value = (climate as Muddy).mud ?? 0;
        uFrozen.value = this.frost = this.lastUpdate === undefined ? Number(climate.frozen) : moveFrost(this.frost, climate.frozen, time - this.lastUpdate);
        this.lastUpdate = time;
        uParched.value = climate.parched;
        // Small numbers keep the animation smooth in the shader.
        uTime.value = time % 2048;
        uWaves.value = waves;
        this.ambient = this.light.tintAt(this.reference.x, this.reference.z);
        uAmbient.value.set((this.ambient & 255) / 128, ((this.ambient >> 8) & 255) / 128, ((this.ambient >> 16) & 255) / 128);
        this.uploadPages(uploads);
        if (this.root.visible) {
            this.followGround();
        }
        const everywhere = this.isPainted || !this.root.visible || climate.wetness > 0.01 || climate.snow > 0.01 || uMud.value > 0.01 || waves > 0;
        let rows = LIGHT_ROWS;
        for (const chunk of this.chunks) {
            chunk.mesh.visible = everywhere || this.hasPages(chunk);
            if (rows > 0 && chunk.mesh.visible && chunk.lightVersion !== this.light.version && this.isChunkVisible(chunk)) {
                rows -= this.writeLight(chunk, rows);
            }
        }
    }
    dispose(): void {
        for (const { mesh } of this.chunks) {
            mesh.geometry.dispose();
        }
        this.shader.dispose();
        dugGround.dugPages.value = dugGround.dugLevels.value = null;
        for (const texture of this.textures) {
            texture.dispose();
        }
    }
    private getDefines(): Defines {
        const { steps, painted } = this.detail;
        const level = this.canPaint ? painted : 0;
        return { STEPS: steps, PAINTED: level, DETAIL: level - 1 };
    }
    private get textures(): THREE.DataTexture[] {
        return [...this.layers as unknown as THREE.DataTexture[], this.pages, this.tiles, this.noise, this.tones, this.partNumbers, this.parts,
            this.landMap, this.landTones];
    }
    /** Textures with one layer per page. */
    private get layers(): THREE.DataArrayTexture[] {
        return [this.grounds, this.marks, this.muds, this.pits.texture];
    }
    private uploadPages(budget: number): void {
        const pages = [...this.grid.pages.values()], first = this.cursor;
        for (let checked = 1; checked <= pages.length; checked++) {
            const at = (first + checked) % pages.length, page = pages[at];
            const last = this.uploads.get(page), isChanged = page.dirty || page.seamDirty;
            if (!isChanged && !page.rippled) {
                continue;
            }
            if (last) {
                const wait = page.moving ? MOVING_UPLOAD : !page.dirty ? SEAM_UPLOAD : page.flowing ? FLOW_UPLOAD : FADE_UPLOAD;
                const isDue = isChanged && this.clock - last.at >= wait;
                if (budget <= 0 || !(isDue || (page.rippled && this.clock - last.rippledAt >= MOVING_UPLOAD)) || !this.isVisible(page)) {
                    continue;
                }
                budget--;
                // The next frame goes on behind it, or pages that never rest would keep the others waiting.
                this.cursor = at;
                if (!isDue) {
                    this.writeWaves(page, last);
                    continue;
                }
            }
            this.grid.pullBorder(page);
            this.writePage(page, last);
            page.dirty = page.seamDirty = page.rippled = false;
        }
        if (this.entriesOutdated) {
            this.entriesOutdated = false;
            this.writeEntries();
        }
    }
    private clearLayer(slot: number): void {
        const grounds = this.grounds.image.data as Uint8Array;
        const marks = this.marks.image.data as Uint8Array;
        (this.muds.image.data as Uint8Array).fill(0, slot * MUD_BYTES, (slot + 1) * MUD_BYTES);
        for (let at = slot * PAGE_BYTES; at < (slot + 1) * PAGE_BYTES; at += 4) {
            grounds[at] = RELIEF_ZERO;
            grounds[at + 1] = grounds[at + 2] = grounds[at + 3] = 0;
            marks[at] = marks[at + 1] = marks[at + 3] = 0;
            marks[at + 2] = COVER_FULL;
        }
        this.pits.clear(slot);
    }
    private writePage(page: TerrainPage, last?: Upload): void {
        // What was sent before and has gone since then has to be wiped out too.
        const left = Math.min(page.left, last?.left ?? page.left);
        const right = Math.max(page.right, last?.right ?? page.right);
        const top = Math.min(page.top, last?.top ?? page.top);
        const bottom = Math.max(page.bottom, last?.bottom ?? page.bottom);
        found.mask = found.wide = found.dug = found.lowest = found.highest = 0;
        // The place of a new page is cleared, and what was there before is still on the card.
        found.layers = last ? 0 : ALL_LAYERS;
        for (let row = top; row <= bottom; row++) {
            this.writeCells(page, left, right, row);
        }
        for (const side of SIDES) {
            const column = side.start % STRIDE;
            const row = Math.floor(side.start / STRIDE);
            if (side.dz || side.count === 1) {
                this.writeCells(page, column, column + side.count - 1, row);
            }
            else {
                for (let k = 0; k < side.count; k++) {
                    this.writeCells(page, column, column, row + k);
                }
            }
        }
        this.uploads.set(page, {
            at: this.clock, rippledAt: this.clock, left: page.left, right: page.right, top: page.top, bottom: page.bottom,
            mask: found.mask, wide: found.wide, dug: found.dug, depth: Math.ceil(-found.lowest), rim: Math.ceil(found.highest),
        });
        this.entriesOutdated = true;
        // Water that rises and earth that dries need many frames for the next step of a byte.
        this.layers.forEach((texture, number) => {
            if (found.layers & 1 << number) {
                this.send(texture, page);
            }
        });
    }
    /** Waves change nothing but the height of the water, which is in the layer of the pits. */
    private writeWaves(page: TerrainPage, last: Upload): void {
        this.grid.pullWaves(page);
        let hasChanged = false;
        for (let row = Math.max(0, page.top - 1); row <= Math.min(STRIDE - 1, page.bottom + 1); row++) {
            hasChanged = this.pits.write(page, Math.max(0, page.left - 1), Math.min(STRIDE - 1, page.right + 1), row) || hasChanged;
        }
        if (hasChanged) {
            this.send(this.pits.texture, page);
        }
        last.rippledAt = this.clock;
        page.rippled = false;
    }
    private send(texture: THREE.DataArrayTexture, page: TerrainPage): void {
        // Before the first upload the whole texture is sent anyway, single layers would replace that.
        if (this.isUploaded(texture)) {
            texture.addLayerUpdate(page.slot);
        }
        texture.needsUpdate = true;
    }
    private writeCells(page: TerrainPage, from: number, to: number, row: number): void {
        const { relief, fill, water, blood, oil, stain, soot, soil, cover, redSnow, grit } = page;
        if (this.pits.write(page, from, to, row)) {
            found.layers |= 1 << Layer.Pits;
        }
        const grounds = this.grounds.image.data as Uint8Array;
        const marks = this.marks.image.data as Uint8Array;
        const muds = this.muds.image.data as Uint8Array;
        const [groundPlaces, markPlaces, mudPlaces] = this.places;
        const { mire, crust, rubble, dust } = page;
        let at = page.slot * PAGE_BYTES + (from + row * STRIDE) * 4;
        for (let column = from; column <= to; column++, at += 4) {
            const i = column + row * STRIDE, place = at >> 2, ground = groundPlaces[place], mark = markPlaces[place], muddy = mudPlaces[place];
            const level = relief[i] + fill[i];
            const red = redSnow[i];
            const lies = Math.min(1, cover[i]);
            grounds[at] = Math.max(0, Math.min(255, RELIEF_ZERO + level + 0.5));
            grounds[at + 1] = Math.min(255, water[i] * WATER_SCALE + 0.4);
            grounds[at + 2] = Math.min(255, soil[i] * 255);
            grounds[at + 3] = Math.min(255, soot[i] * 255);
            marks[at] = Math.min(255, blood[i] * FLUID_SCALE);
            marks[at + 1] = Math.min(255, oil[i] * FLUID_SCALE);
            marks[at + 2] = red > 0.02 ? COVER_FULL + 1 + Math.min(COVER_FULL, red * RED_SCALE) : lies * COVER_FULL;
            marks[at + 3] = Math.min(255, stain[i] * 255);
            const mud = mire?.[i] ?? 0;
            const dried = crust?.[i] ?? 0;
            muds[at] = Math.min(255, mud * 255);
            muds[at + 1] = Math.min(255, dried * 255);
            muds[at + 2] = rubble ? rubble[i] * 255 : 0;
            muds[at + 3] = dust ? dust[i] * 255 : 0;
            found.layers |= (groundPlaces[place] !== ground ? 1 << Layer.Grounds : 0) | (markPlaces[place] !== mark ? 1 << Layer.Marks : 0) | (mudPlaces[place] !== muddy ? 1 << Layer.Muds : 0);
            if (level || (dust && dust[i] > 0.02) || lies < 0.98 || water[i] > 0.1 || soil[i] > 0.02 || soot[i] > 0.02 || stain[i] > 0.02 || blood[i] > 0.01 ||
                oil[i] > 0.02 || red > 0.01 || mud > 0.02 || dried > 0.02) {
                found.lowest = Math.min(found.lowest, level);
                found.highest = Math.max(found.highest, level + water[i]);
                // The rim of a crater is seen a little further up the screen.
                found.mask |= getTileBit(column, row) | getTileBit(column - RIM_CELLS, row - RIM_CELLS);
                const seen = getTileBits(column, row, SOFT_CELLS + Math.ceil(Math.max(0, level + water[i]) * HIDDEN_CELLS));
                found.wide |= seen;
                found.dug |= grit[i] > 0 ? seen : 0;
            }
        }
    }
    /** Tells the shader where the pages are, how deep and high the ground is that is seen in their tiles, and where anything dug is. */
    private writeEntries(): void {
        const data = this.pages.image.data as Uint8Array, isTurning = !this.root.visible;
        data.fill(0);
        this.uploads.forEach(({ mask, wide, dug, depth, rim }, page) => {
            if (page.px >= this.pagesWide || page.pz >= this.pagesHigh) {
                return;
            }
            // Lines of sight go on into the pages behind this one, and pass over the rims of those in front of it. The 3D view looks from any side.
            for (const side of SIDES) {
                const { dx, dz } = side;
                const other = this.uploads.get(this.grid.neighbour(page, side)!);
                if (other && (isTurning || (dx <= 0 && dz <= 0)) && isNear(other, side, PIT_CELLS)) {
                    depth = Math.max(depth, other.depth);
                    // What is seen of it from here is seen through cells of this page, which count themselves.
                    dug ||= isTurning ? 0 : other.dug;
                }
                if (other && (isTurning || (dx >= 0 && dz >= 0)) && isNear(other, side, RIM_CELLS)) {
                    rim = Math.max(rim, other.rim);
                    if (other.rim > 0) {
                        wide |= getTilesBeside(other.wide, side);
                        dug = isTurning ? dug | getTilesBeside(other.dug, side) : dug || other.dug;
                    }
                }
            }
            mask = isTurning ? wide : mask;
            const entry = [page.slot + 1, Math.min(255, depth), Math.min(255, rim), isTurning ? getTileLines(dug) : dug && 255, mask & 255, mask >> 8, page.coast & 255, page.coast >> 8];
            data.set(entry, (page.px + page.pz * this.pagesWide) * 8);
        });
        this.pages.needsUpdate = true;
    }
    /** Leaves the drawing to the 3D view, which goes on working with the textures. */
    set isDrawnIn3D(isDrawnIn3D: boolean) {
        this.root.visible = !isDrawnIn3D;
        this.entriesOutdated = true;
        if (!isDrawnIn3D) {
            // Nobody has looked after the mesh meanwhile.
            this.followGround(Infinity);
        }
    }
    /** Whether shells have dug in a square of tiles, or so near that it is seen in one of them. */
    hasPits(left: number, top: number, size: number): boolean {
        const data = this.pages.image.data as Uint8Array;
        for (let pz = top / PAGE_TILES; pz < Math.min(this.pagesHigh, (top + size) / PAGE_TILES); pz++) {
            for (let px = left / PAGE_TILES; px < Math.min(this.pagesWide, (left + size) / PAGE_TILES); px++) {
                if (data[(px + pz * this.pagesWide) * 8 + 3]) {
                    return true;
                }
            }
        }
        return false;
    }
    private isUploaded(texture: THREE.Texture): boolean {
        return texture.userData.uploaded === true;
    }
    private hasPages({ left, top }: Chunk): boolean {
        for (const page of this.grid.pages.values()) {
            const x = page.px * PAGE_TILES;
            const z = page.pz * PAGE_TILES;
            if (x >= left && x < left + CHUNK && z >= top && z < top + CHUNK) {
                return true;
            }
        }
        return false;
    }
    private isChunkVisible({ mesh }: Chunk): boolean {
        const { center, radius } = mesh.geometry.boundingSphere!;
        return this.view.contains(center.x, center.y, center.z, radius * 0.17);
    }
    private writeSurfaces(): void {
        const { ground } = this;
        const data = this.tiles.image.data as Uint8Array;
        for (let index = 0; index < ground.width * ground.height; index++) {
            data[index * 4 + 3] = this.getCode(index);
        }
        this.tiles.clearUpdateRanges();
        this.tiles.needsUpdate = true;
    }
    /** What the alpha channel says about a tile, see `PLAIN_BIT`. */
    private getCode(index: number): number {
        return this.kindOf(index) | (this.isPlain(index) ? PLAIN_BIT : 0) | (this.ground.contains(index) ? this.findBreaks(index) : 0);
    }
    /** Without ranges three.js sends the whole table, that is right while such an upload is waiting. */
    private sendTiles(first: number, count: number): void {
        const { tiles } = this;
        if (this.isUploaded(tiles) && (tiles.updateRanges.length || tiles.version === tiles.userData.sent)) {
            tiles.addUpdateRange(first * 4, count * 4);
        }
    }
    private kindOf(index: number): Surface {
        return this.kinds ? this.kinds[index] : this.ground.surfaceOf(index);
    }
    /** Whether nothing but one kind of ground is in reach of a tile. */
    private isPlain(index: number): boolean {
        const { width, height } = this.ground;
        const numbers = this.partNumbers.image.data as Uint8Array;
        const x = index % width;
        const y = Math.floor(index / width);
        for (let ry = Math.max(0, y - 1); ry <= Math.min(height - 1, y + 1); ry++) {
            for (let rx = Math.max(0, x - 1); rx <= Math.min(width - 1, x + 1); rx++) {
                const other = rx + ry * width;
                if (this.ground.contains(other) && (this.kindOf(other) !== this.kindOf(index) || numbers[other * 2] + numbers[other * 2 + 1])) {
                    return false;
                }
            }
        }
        return true;
    }
    /** Sides of a tile where the ground goes on higher or lower, see `BREAK_BITS`. */
    private findBreaks(index: number): number {
        const x = index % this.ground.width;
        const y = Math.floor(index / this.ground.width);
        this.ground.corners(index, corners);
        const [near, back, right, front] = corners;
        const steps = [
            this.getStep(x - 1, y, back, near, 2, 3), this.getStep(x + 1, y, right, front, 1, 0),
            this.getStep(x, y - 1, back, right, 0, 3), this.getStep(x, y + 1, near, front, 1, 2),
        ];
        return BREAK_BITS.reduce((bits, bit, side) => bits | (steps[side] ? bit : 0), 0);
    }
    private writeTint(index: number): void {
        const { ground, ambient } = this, { width } = ground, data = this.tiles.image.data as Uint8Array;
        if (ground.contains(index)) {
            const tint = this.light.tintAt(((index % width) + 0.5) * TILE, (Math.floor(index / width) + 0.5) * TILE);
            data[index * 4] = compare(tint & 255, ambient & 255);
            data[index * 4 + 1] = compare((tint >> 8) & 255, (ambient >> 8) & 255);
            data[index * 4 + 2] = compare((tint >> 16) & 255, (ambient >> 16) & 255);
        }
    }
    /** Returns the number of rows it worked on. */
    private writeLight(chunk: Chunk, budget: number): number {
        const { width, height } = this.ground;
        const last = Math.min(CHUNK, height - chunk.top);
        let done = 0;
        if (!chunk.lightRow) {
            chunk.passVersion = this.light.version;
        }
        for (; done < budget && chunk.lightRow < last; done++, chunk.lightRow++) {
            const ry = chunk.top + chunk.lightRow;
            const count = Math.min(CHUNK, width - chunk.left);
            for (let i = 0; i < count; i++) {
                this.writeTint(chunk.left + i + ry * width);
            }
            this.sendTiles(chunk.left + ry * width, count);
        }
        this.tiles.needsUpdate = true;
        if (chunk.lightRow >= last) {
            chunk.lightRow = 0;
            chunk.lightVersion = chunk.passVersion;
        }
        return done;
    }
    /**
     * The mesh goes down with breaking ground. When all is still, it gets the edges that it has from then on.
     * @param pieces So many of them get their edges now
     */
    private followGround(pieces = 1): void {
        const { ground, outdated } = this, { motion } = ground;
        for (const index of motion.touched) {
            const chunk = this.outdate(index), first = chunk?.corners.get(index);
            if (chunk && first !== undefined) {
                this.moveCell(chunk.mesh.geometry, first, index);
            }
        }
        for (const chunk of outdated) {
            if (pieces > 0 && ![...motion.moving].some((index) => chunk.corners.has(index))) {
                outdated.delete(chunk);
                this.rebuild(chunk);
                pieces--;
            }
        }
    }
    private outdate(index: number): Chunk | undefined {
        const chunk = this.chunks.find(({ corners }) => corners.has(index));
        if (chunk) {
            this.outdated.add(chunk);
        }
        return chunk;
    }
    private moveCell({ attributes }: THREE.BufferGeometry, first: number, index: number): void {
        const position = attributes.position as THREE.BufferAttribute, { aTile } = attributes, { width } = this.ground;
        this.ground.shownCorners(index, corners);
        const [near, back, right, front] = corners, heights = [near, front, back, right];
        // The rim of an edge lies as high as the corners from which it goes out.
        const isRim = aTile.getX(first + 4) === index % width && aTile.getY(first + 4) === Math.floor(index / width);
        (isRim ? [...heights, near, back, right] : heights).forEach((height, i) => position.setY(first + i, height));
        sendVertices(position, first, first + (isRim ? 7 : 4));
    }
    private rebuild(chunk: Chunk): void {
        const { geometry } = chunk.mesh, made = this.createChunk(chunk.left, chunk.top);
        // Others draw the same mesh, so it stays the same one and only gets new contents. This frees the old ones.
        geometry.dispose();
        geometry.copy(made!.geometry);
        chunk.corners = made!.corners;
    }
    private addChunk(left: number, top: number): void {
        const made = this.createChunk(left, top);
        if (!made) {
            return;
        }
        const mesh = new THREE.Mesh(made.geometry, this.shader.current);
        // From the back to the front, for the blades that hide the ground behind a plateau.
        mesh.renderOrder = RENDER_ORDER + this.chunks.length * 0.001;
        mesh.matrixAutoUpdate = false;
        mesh.visible = false;
        mesh.raycast = () => { };
        mesh.onBeforeRender = (renderer, _scene, camera) => this.updateUniforms(renderer, camera);
        this.root.add(mesh);
        this.chunks.push({ mesh, left, top, corners: made.corners, lightVersion: 0, passVersion: 0, lightRow: 0 });
    }
    private createChunk(left: number, top: number): { geometry: THREE.BufferGeometry; corners: Map<number, number> } | undefined {
        const { ground } = this;
        const firsts = new Map<number, number>();
        const positions: number[] = [];
        const tiles: number[] = [];
        const slopes: number[] = [];
        const indices: number[] = [];
        const heights = [0, 0, 0, 0];
        for (let ry = top; ry < Math.min(top + CHUNK, ground.height); ry++) {
            for (let rx = left; rx < Math.min(left + CHUNK, ground.width); rx++) {
                const index = rx + ry * ground.width;
                if (!ground.contains(index)) {
                    continue;
                }
                ground.corners(index, heights);
                const [near, back, right, front] = heights;
                const x = rx * TILE;
                const z = ry * TILE;
                const first = positions.length / 3;
                firsts.set(index, first);
                const left = this.getStep(rx - 1, ry, back, near, 2, 3) < 0 ? OVERLAP : 0;
                const behind = this.getStep(rx, ry - 1, back, right, 0, 3) < 0 ? OVERLAP : 0;
                const isLine = isSeenFromEdge(heights);
                if (isLine) {
                    // A steep slope that faces away from the viewer: only a line of its picture is left.
                    positions.push(x, near - THIN, z + TILE, x + TILE, right - THIN, z, x, near + THIN, z + TILE, x + TILE, right + THIN, z);
                }
                else {
                    positions.push(x - left, near, z + TILE, x + TILE, front, z + TILE, x - left, back, z - behind, x + TILE, right, z - behind);
                }
                tiles.push(rx, ry, rx, ry, rx, ry, rx, ry);
                for (const [column, row, height] of [[rx, ry + 1, near], [rx + 1, ry + 1, front], [rx, ry, back], [rx + 1, ry, right]]) {
                    const slope = this.getCornerSlope(column, row, height);
                    slopes.push(slope.x, slope.y);
                }
                indices.push(first, first + 1, first + 2, first + 3, first + 2, first + 1);
                if ((left || behind) && !isLine) {
                    // Room up the screen for the blades that stand out over the edge.
                    for (const corner of [first, first + 2, first + 3]) {
                        positions.push(positions[corner * 3] - RIM, positions[corner * 3 + 1], positions[corner * 3 + 2] - RIM);
                        tiles.push(rx, ry);
                        slopes.push(slopes[corner * 2], slopes[corner * 2 + 1]);
                    }
                    if (left) {
                        indices.push(first, first + 2, first + 4, first + 5, first + 4, first + 2);
                    }
                    if (behind) {
                        indices.push(first + 2, first + 3, first + 5, first + 6, first + 5, first + 3);
                    }
                }
            }
        }
        if (!positions.length) {
            return undefined;
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
        geometry.setAttribute("aTile", new THREE.Uint16BufferAttribute(tiles, 2));
        geometry.setAttribute("aSlope", new THREE.BufferAttribute(Int8Array.from(slopes, (slope) => Math.round(slope * 127)), 2, true));
        geometry.setIndex(indices);
        geometry.computeBoundingSphere();
        return { geometry, corners: firsts };
    }
    /**
     * How the ground goes on in a neighbour, whose corners `a` and `b` should have these heights.
     * @return Below 0 where it is lower or the map ends, above 0 where it is only higher
     */
    private getStep(rx: number, ry: number, first: number, second: number, a: number, b: number): number {
        const index = rx + ry * this.ground.width;
        if (rx < 0 || ry < 0 || rx >= this.ground.width || !this.ground.contains(index)) {
            return -1;
        }
        this.ground.corners(index, others);
        return others[a] < first - 1 || others[b] < second - 1 ? -1 : others[a] > first + 1 || others[b] > second + 1 ? 1 : 0;
    }
    /** Mean slope of the tiles that meet at a corner of the map, so that hills are round. Cliffs stay sharp. */
    private getCornerSlope(column: number, row: number, height: number): { x: number; y: number } {
        const { ground } = this;
        const heights = [0, 0, 0, 0];
        let x = 0;
        let y = 0;
        let count = 0;
        for (let ry = row - 1; ry <= row; ry++) {
            for (let rx = column - 1; rx <= column; rx++) {
                const index = rx + ry * ground.width;
                if (rx < 0 || ry < 0 || rx >= ground.width || ry >= ground.height || !ground.contains(index)) {
                    continue;
                }
                ground.corners(index, heights);
                const [near, back, right, front] = heights;
                const own = ry < row ? (rx < column ? front : near) : rx < column ? right : back;
                if (Math.abs(own - height) > 1) {
                    continue;
                }
                x += (right - back + front - near) / 2;
                y += (near - back + front - right) / 2;
                count++;
            }
        }
        return { x: x / Math.max(1, count) / TILE, y: y / Math.max(1, count) / TILE };
    }
    /** Tells the shaders where the pixels of the map are on the screen. Call before something is drawn with `uniforms`. */
    updateUniforms(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
        if (this.frame === renderer.info.render.frame) {
            return;
        }
        this.frame = renderer.info.render.frame;
        const { uniforms } = this;
        renderer.getCurrentViewport(viewport);
        // Far away one pixel of the screen is one of the picture, smaller ones would flicker.
        const pixel = (viewport.z * camera.projectionMatrix.elements[0] * PIXEL_IN_WORLD) / 2;
        uniforms.uPixel.value = Math.max(1, pixel);
        const size = PIXEL_IN_WORLD / Math.min(1, pixel);
        uniforms.uPixel3.value.set(size, size * 2);
        origin.setFromMatrixPosition(this.root.matrixWorld).project(camera);
        const x = viewport.x + (origin.x * 0.5 + 0.5) * viewport.z;
        const y = viewport.y + (origin.y * 0.5 + 0.5) * viewport.w;
        uniforms.uOrigin.value.set(x, y, Math.round(x), Math.round(y));
        this.shader.current.uniformsNeedUpdate = true;
        this.noteUpload();
    }
    /**
     * Has to be called when the textures were drawn with, single layers are only sent from then on.
     * @param hasPits Whether the shader looks at the pits
     */
    noteUpload(hasPits = true): void {
        for (const texture of [...this.layers, this.tiles]) {
            if (hasPits || texture !== this.pits.texture) {
                texture.userData.uploaded = true;
                texture.userData.sent = texture.version;
            }
        }
    }
}
/** Whether what has changed in a page is less than some cells away from the one that has it at this side. */
function isNear({ left, right, top, bottom }: Upload, { dx, dz }: Side, cells: number): boolean {
    return (!dx || (dx < 0 ? right > PAGE - cells : left <= cells)) && (!dz || (dz < 0 ? bottom > PAGE - cells : top <= cells));
}
/** Whether a tile with these corners is less than two pixels high on the screen, although it is thirty when it is level. */
function isSeenFromEdge([near, back, right, front]: number[]): boolean {
    const lowest = Math.max(15 - (Math.min(near, right) - back) / PIXEL_HEIGHT, 30 - (front - back) / PIXEL_HEIGHT);
    return lowest < 2;
}
/** Boxes around tiles that are close to each other. */
function findBoxes(cells: readonly number[], width: number): TileBox[] {
    const boxes: TileBox[] = [];
    for (const index of cells) {
        const rx = index % width, ry = Math.floor(index / width);
        const at = boxes.findIndex(({ left, top, right, bottom }) => rx >= left - LAND_REACH && rx < right + LAND_REACH && ry >= top - LAND_REACH && ry < bottom + LAND_REACH);
        const { left, top, right, bottom } = boxes[at] ?? { left: rx, top: ry, right: rx, bottom: ry };
        boxes[at < 0 ? boxes.length : at] = { left: Math.min(left, rx), top: Math.min(top, ry), right: Math.max(right, rx + 1), bottom: Math.max(bottom, ry + 1) };
    }
    return boxes;
}
/** Light of a tile in 128ths of the light at the reference tile. */
function compare(light: number, ambient: number): number {
    return Math.min(255, Math.round((light * 128) / Math.max(1, ambient)));
}
/** A place on the map close to its middle. */
function findMiddle(ground: GroundModel): { x: number; z: number } {
    const middle = Math.floor(ground.width / 2) + Math.floor(ground.height / 2) * ground.width;
    let best = 0;
    for (let index = 0; index < ground.width * ground.height; index++) {
        if (ground.contains(index) && Math.abs(index - middle) < Math.abs(best - middle)) {
            best = index;
        }
    }
    return { x: ((best % ground.width) + 0.5) * TILE, z: (Math.floor(best / ground.width) + 0.5) * TILE };
}
function createTable(data: Uint8Array, width: number, height: number, format: THREE.PixelFormat = THREE.RGBAFormat): THREE.DataTexture {
    const texture = new THREE.DataTexture(data, width, height, format, THREE.UnsignedByteType);
    texture.magFilter = texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.NoColorSpace;
    texture.needsUpdate = true;
    return texture;
}
