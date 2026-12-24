import * as THREE from "three";
import { dugGround } from "@/engine/gfx/material/dugGround";
import type { GroundModel, Surface } from "../core/GroundModel";
import { NEUTRAL_TINT, type LightGrid } from "../core/LightGrid";
import { PIXEL_IN_WORLD } from "../core/SpriteBatch";
import type { ViewWindow } from "../core/ViewWindow";
import { PitLayer } from "./crater/PitLayer";
import { BREAK_BITS, PLAIN_BIT } from "./paint/landKinds";
import { createLandMap } from "./paint/landMap";
import { createLandTones } from "./paint/landTones";
import { LandWind } from "./paint/LandWind";
import { type PageView, PageWriter, RIM_CELLS } from "./PageWriter";
import { ShaderSwap, type Defines } from "./ShaderSwap";
import { getPuddleLevel } from "./TerrainFlow";
import type { TerrainGrid } from "./TerrainGrid";
import { CELL, PAGE, PAGE_SIZE, PAGE_TILES, SIDES, STRIDE, type Side, type TerrainPage } from "./TerrainPage";
import { getTerrainNoise, NOISE_SIZE } from "./terrainNoise";
import { OVERLAP, RELIEF_ZERO, TERRAIN_FRAGMENT_SHADER, TERRAIN_VERTEX_SHADER } from "./terrainShader";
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
const MUD_BYTES = STRIDE * STRIDE * 2;
/** Real seconds between two uploads of the same page while liquids run, and while things fade. */
const FLOW_UPLOAD = 0.12;
const FADE_UPLOAD = 0.4;
/** The same while earth slides or waves run, in the rhythm of the match. */
const MOVING_UPLOAD = 0.064;
/** A page that nobody sees is written again after so many real seconds, when there is time. */
const HIDDEN_UPLOAD = 4;
/** What it takes to send a layer of a texture, in cells that are written. */
const LAYER_COST = 400;
/** Snow on the ground from which on it can be seen that tracks have less of it. */
const LEAST_SNOW = 0.003;
/** The bottom of the deepest hole is seen this many cells further down the screen. */
const PIT_CELLS = 14;
/** Rows of a chunk that get their light worked out again per frame. */
const LIGHT_ROWS = 14;
/** Above the map tiles, below ore, walls and small marks. */
const RENDER_ORDER = -1.5;
const viewport = new THREE.Vector4();
const origin = new THREE.Vector3();
/** Heights of the corners of a tile, and of its neighbour. */
const corners = [0, 0, 0, 0];
const others = [0, 0, 0, 0];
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
    /** Extra water in churned earth, and crust. */
    private muds: THREE.DataArrayTexture;
    private pits: PitLayer;
    /** All of these, in the order of `ALL_LAYERS`. */
    private layers: THREE.DataArrayTexture[];
    private pages: THREE.DataTexture;
    private tiles: THREE.DataTexture;
    private noise: THREE.DataTexture;
    private tones: THREE.DataTexture;
    private partNumbers: THREE.DataTexture;
    private parts: THREE.DataTexture;
    private landMap: THREE.DataTexture;
    private landTones: THREE.DataTexture;
    private kinds?: Uint8Array;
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
    private writer: PageWriter;
    private entriesOutdated = false;
    private clock = 0;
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
        this.muds = layer(MUD_BYTES, THREE.RGFormat);
        this.pits = new PitLayer(grid.maxPages);
        this.layers = [this.grounds, this.marks, this.muds, this.pits.texture];
        this.writer = new PageWriter(grid, this.grounds, this.marks, this.muds, this.pits);
        this.pages = createTable(new Uint8Array(this.pagesWide * 2 * this.pagesHigh * 4), this.pagesWide * 2, this.pagesHigh);
        this.tiles = createTable(new Uint8Array(width * height * 4).fill(128), width, height);
        this.noise = createTable(getTerrainNoise(), NOISE_SIZE, NOISE_SIZE);
        this.noise.magFilter = this.noise.minFilter = THREE.LinearFilter;
        this.noise.wrapS = this.noise.wrapT = THREE.RepeatWrapping;
        const tones = createToneTable();
        this.tones = createTable(tones.data, TONE_STEPS, tones.rows);
        this.partNumbers = createTable(new Uint8Array(width * height * 2), width, height, THREE.RGFormat);
        this.parts = createTable(new Uint8Array(1), 1, 1, THREE.RedFormat);
        this.landMap = createTable(new Uint8Array(width * height * 4).fill(255), width, height);
        this.landMap.magFilter = this.landMap.minFilter = THREE.LinearFilter;
        const landTones = createLandTones();
        this.landTones = createTable(landTones.data, landTones.width, landTones.height);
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
        (this.partNumbers.image.data as Uint8Array).set(parts.numbers);
        this.partNumbers.needsUpdate = true;
        this.parts.dispose();
        this.parts = createTable(parts.masks, PART_COLUMNS * PART_CELLS, parts.height, THREE.RedFormat);
        this.uniforms.uParts.value = this.parts;
        (this.landMap.image.data as Uint8Array).set(createLandMap(this.ground, parts));
        this.landMap.needsUpdate = true;
        this.kinds = parts.kinds;
        this.writeSurfaces();
    }
    addPage(page: TerrainPage, exists: boolean): void {
        if (exists) {
            this.writer.add(page);
        }
        else {
            this.writer.remove(page);
            this.writeEntry(page);
        }
        this.outdate(page);
    }
    isVisible = (page: TerrainPage): boolean => {
        const x = (page.px + 0.5) * PAGE_SIZE;
        const z = (page.pz + 0.5) * PAGE_SIZE;
        return this.view.contains(x, this.ground.mapY(x, z), z, 150);
    };
    /** After a lost GL context everything has to be sent again. */
    invalidate(): void {
        this.grounds.clearLayerUpdates();
        this.marks.clearLayerUpdates();
        this.muds.clearLayerUpdates();
        this.pits.texture.clearLayerUpdates();
        this.tiles.clearUpdateRanges();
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
        uMud.value = climate.mud;
        uFrozen.value = climate.frozen ? 1 : 0;
        uParched.value = climate.parched;
        // Small numbers keep the animation smooth in the shader.
        uTime.value = time % 2048;
        uWaves.value = waves;
        this.ambient = this.light.tintAt(this.reference.x, this.reference.z);
        uAmbient.value.set((this.ambient & 255) / 128, ((this.ambient >> 8) & 255) / 128, ((this.ambient >> 16) & 255) / 128);
        this.uploadPages(uploads);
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
    private uploadPages(budget: number): void {
        const { list } = this.grid;
        const isWhite = this.grid.climate.snow > LEAST_SNOW;
        for (const page of list) {
            this.writer.views[page.slot]!.rank = this.getRank(page, isWhite);
        }
        for (let page = this.findNext(); page && budget > 0; page = this.findNext()) {
            const view = this.writer.views[page.slot]!;
            // At most one that nobody sees, when nothing else is left to do.
            budget = view.rank < 1 ? 0 : budget;
            view.rank = 0;
            budget -= this.writer.write(page, isWhite) + this.send(page, view);
            view.writtenAt = this.clock;
        }
        for (const page of list) {
            const view = this.writer.views[page.slot]!;
            if (view.isStale && view.sum()) {
                this.outdate(page);
            }
        }
        if (this.entriesOutdated) {
            this.entriesOutdated = false;
            this.writeEntries();
        }
    }
    /** How long a page has waited, compared with how long it should before it is written. Below 1 if nobody sees it, 0 if it is not its turn. */
    private getRank(page: TerrainPage, isWhite: boolean): number {
        const { work } = page;
        const view = this.writer.views[page.slot]!;
        if (!work.isDirty && !view.isOwed(isWhite)) {
            return 0;
        }
        const waited = this.clock - view.writtenAt;
        const wait = page.moving ? MOVING_UPLOAD : work.isHasty ? FLOW_UPLOAD : FADE_UPLOAD;
        return waited < wait ? 0 : this.isVisible(page) ? waited / wait : waited > HIDDEN_UPLOAD ? 0.9 - HIDDEN_UPLOAD / waited / 2 : 0;
    }
    private findNext(): TerrainPage | undefined {
        let next: TerrainPage | undefined;
        let highest = 0;
        for (const page of this.grid.list) {
            const { rank } = this.writer.views[page.slot]!;
            if (rank > highest) {
                highest = rank;
                next = page;
            }
        }
        return next;
    }
    /** Sends the layers of a page that have changed. Returns what that costs, in cells. */
    private send(page: TerrainPage, view: PageView): number {
        const owed = view.settle();
        let cost = 0;
        for (let n = 0; n < this.layers.length; n++) {
            if ((owed >> n) & 1) {
                const texture = this.layers[n];
                // Before the first upload the whole texture is sent anyway, single layers would replace that.
                if (this.isUploaded(texture)) {
                    texture.addLayerUpdate(page.slot);
                }
                texture.needsUpdate = true;
                cost += LAYER_COST;
            }
        }
        return cost;
    }
    /** The entry of a page, and with it those of its neighbours, have to be written again. */
    private outdate(page: TerrainPage): void {
        this.entriesOutdated = true;
        for (let s = -1; s < SIDES.length; s++) {
            const other = s < 0 ? page : this.grid.neighbour(page, SIDES[s]);
            const view = other && this.writer.views[other.slot];
            if (view) {
                view.isOutdated = true;
            }
        }
    }
    /** Tells the shader where the pages are, how deep and high the ground is that is seen in their tiles, and whether anything dug is. */
    private writeEntries(): void {
        const isTurning = !this.root.visible;
        for (const page of this.grid.list) {
            const view = this.writer.views[page.slot]!;
            // A page without anything on the graphics card yet has no entry.
            if (!view.isOutdated || view.writtenAt === -Infinity) {
                continue;
            }
            view.isOutdated = false;
            let { depth, rim, isDug } = view;
            // Lines of sight go on into the pages behind this one, and pass over the rims of those in front of it. The 3D view looks from any side.
            for (const side of SIDES) {
                const { dx, dz } = side;
                const neighbour = this.grid.neighbour(page, side);
                const other = neighbour && this.writer.views[neighbour.slot];
                if (other && (isTurning || (dx <= 0 && dz <= 0)) && isNear(other, side, PIT_CELLS)) {
                    depth = Math.max(depth, other.depth);
                    isDug ||= other.isDug;
                }
                if (other && (isTurning || (dx >= 0 && dz >= 0)) && isNear(other, side, RIM_CELLS)) {
                    rim = Math.max(rim, other.rim);
                }
            }
            this.writeEntry(page, page.slot + 1, depth, rim, isDug, view.mask);
        }
    }
    /** Without anything but the page: there is none any more. */
    private writeEntry({ px, pz, coast }: TerrainPage, layer = 0, depth = 0, rim = 0, isDug = false, mask = 0): void {
        if (px >= this.pagesWide || pz >= this.pagesHigh) {
            return;
        }
        const data = this.pages.image.data as Uint8Array;
        const at = (px + pz * this.pagesWide) * 8;
        data[at] = layer;
        data[at + 1] = Math.min(255, depth);
        data[at + 2] = Math.min(255, rim);
        data[at + 3] = isDug ? 255 : 0;
        data[at + 4] = mask & 255;
        data[at + 5] = mask >> 8;
        data[at + 6] = layer ? coast & 255 : 0;
        data[at + 7] = layer ? coast >> 8 : 0;
        this.pages.needsUpdate = true;
    }
    /** Leaves the drawing to the 3D view, which goes on working with the textures. */
    set isDrawnIn3D(isDrawnIn3D: boolean) {
        this.root.visible = !isDrawnIn3D;
        this.entriesOutdated = true;
        this.writer.views.forEach((view) => view && (view.isOutdated = true));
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
            data[index * 4 + 3] = this.kindOf(index) | (this.isPlain(index) ? PLAIN_BIT : 0) | (ground.contains(index) ? this.findBreaks(index) : 0);
        }
        this.tiles.clearUpdateRanges();
        this.tiles.needsUpdate = true;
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
    /** Returns the number of rows it worked on. */
    private writeLight(chunk: Chunk, budget: number): number {
        const { width, height } = this.ground;
        const data = this.tiles.image.data as Uint8Array;
        const last = Math.min(CHUNK, height - chunk.top);
        const { ambient } = this;
        let done = 0;
        if (!chunk.lightRow) {
            chunk.passVersion = this.light.version;
        }
        for (; done < budget && chunk.lightRow < last; done++, chunk.lightRow++) {
            const ry = chunk.top + chunk.lightRow;
            const count = Math.min(CHUNK, width - chunk.left);
            for (let i = 0; i < count; i++) {
                const index = chunk.left + i + ry * width;
                if (this.ground.contains(index)) {
                    const tint = this.light.tintAt((chunk.left + i + 0.5) * TILE, (ry + 0.5) * TILE);
                    data[index * 4] = compare(tint & 255, ambient & 255);
                    data[index * 4 + 1] = compare((tint >> 8) & 255, (ambient >> 8) & 255);
                    data[index * 4 + 2] = compare((tint >> 16) & 255, (ambient >> 16) & 255);
                }
            }
            // Without ranges three.js sends the whole table, that is right while such an upload is waiting.
            if (this.isUploaded(this.tiles) && (this.tiles.updateRanges.length || this.tiles.version === this.tiles.userData.sent)) {
                this.tiles.addUpdateRange((chunk.left + ry * width) * 4, count * 4);
            }
        }
        this.tiles.needsUpdate = true;
        if (chunk.lightRow >= last) {
            chunk.lightRow = 0;
            chunk.lightVersion = chunk.passVersion;
        }
        return done;
    }
    private addChunk(left: number, top: number): void {
        const { ground } = this;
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
            return;
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
        geometry.setAttribute("aTile", new THREE.Uint16BufferAttribute(tiles, 2));
        geometry.setAttribute("aSlope", new THREE.BufferAttribute(Int8Array.from(slopes, (slope) => Math.round(slope * 127)), 2, true));
        geometry.setIndex(indices);
        geometry.computeBoundingSphere();
        const mesh = new THREE.Mesh(geometry, this.shader.current);
        // From the back to the front, for the blades that hide the ground behind a plateau.
        mesh.renderOrder = RENDER_ORDER + this.chunks.length * 0.001;
        mesh.matrixAutoUpdate = false;
        mesh.visible = false;
        mesh.raycast = () => { };
        mesh.onBeforeRender = (renderer, _scene, camera) => this.updateUniforms(renderer, camera);
        this.root.add(mesh);
        this.chunks.push({ mesh, left, top, lightVersion: 0, passVersion: 0, lightRow: 0 });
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
    private updateUniforms(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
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
/** Whether what is seen of a page is less than some cells away from the one that has it at this side. */
function isNear({ left, right, top, bottom }: PageView, { dx, dz }: Side, cells: number): boolean {
    return (!dx || (dx < 0 ? right > PAGE - cells : left <= cells)) && (!dz || (dz < 0 ? bottom > PAGE - cells : top <= cells));
}
/** Whether a tile with these corners is less than two pixels high on the screen, although it is thirty when it is level. */
function isSeenFromEdge([near, back, right, front]: number[]): boolean {
    const lowest = Math.max(15 - (Math.min(near, right) - back) / PIXEL_HEIGHT, 30 - (front - back) / PIXEL_HEIGHT);
    return lowest < 2;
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
