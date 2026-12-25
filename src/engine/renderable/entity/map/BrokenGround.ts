import type { GroundModel } from "@/engine/vfx/core/GroundModel";
import { Loose } from "@/game/breach/GroundPlan";
import type { LightGrid } from "@/engine/vfx/core/LightGrid";
import type { Palette } from "@/data/Palette";
import * as THREE from "three";
import { BROKEN_FRAGMENT_SHADER, BROKEN_VERTEX_SHADER, TONES } from "./brokenGroundShader";
import type { MapSurface } from "./MapSurface";
import type { MapTileLayer } from "./MapTileLayer";
const TILE = 256;
/** After the pictures of the map tiles, before what the terrain effects paint on the ground. */
const RENDER_ORDER = -1.9;
/** World units, about a pixel, by which a tile reaches over its neighbours, whose pictures end in steps. */
const OVERLAP = 14;
/**
 * World units by which the tops lie lower than the ground. The terrain effects paint grass and earth on the ground itself, and where a tile
 * reaches over one that slopes away from it, its rim would stand above that and show as a dark line.
 */
const TOP_DEPTH = 8;
/** World units by which a wall reaches over the picture of the cliff that goes on beside it, which begins at a slant. */
const WALL_OVERLAP = 64;
/** World units by which the foot of a cliff that is gone counts as sunk: its picture shows the earth that has lain before the wall. */
const FORMER_FOOT = 45;
/** World units between the ground on both sides of an edge from which on it is a wall. */
const LEAST_WALL = 40;
/** World units between two heights that nobody sees. */
const LEAST_STEP = 1;
/** Corners in the order of `GroundModel.corners`: near (x, z+1), back (x, z), right (x+1, z), front (x+1, z+1). */
const CORNERS = [[0, 1], [0, 0], [1, 0], [1, 1]] as const;
/** A side of a tile: the neighbour, the corners of the tile there and the same two of the neighbour. */
interface Side {
    readonly dx: number;
    readonly dz: number;
    readonly from: number;
    readonly to: number;
    readonly otherFrom: number;
    readonly otherTo: number;
}
/** The two that the viewer sees. */
const SIDES: readonly Side[] = [
    { dx: 1, dz: 0, from: 3, to: 2, otherFrom: 0, otherTo: 1 },
    { dx: 0, dz: 1, from: 0, to: 3, otherFrom: 1, otherTo: 2 },
];
/** Greys of rock where the map has no cliffs to learn them from. */
const PLAIN_ROCK = [[30, 28, 30], [48, 45, 46], [66, 62, 62], [84, 80, 78], [103, 98, 95], [124, 118, 113], [148, 142, 135], [178, 171, 162]];
/** What makes earth of the greys of rock, and snow in shade and in the sun. */
const EARTH = [1.04, 0.85, 0.66];
const SNOW = [[112, 126, 158], [138, 152, 182], [160, 174, 202], [182, 195, 219], [202, 213, 232], [219, 228, 242], [234, 240, 249], [248, 251, 255]];
/** Shares of the pixels of cliffs that are darker than each tone. */
const QUANTILES = [0.03, 0.14, 0.28, 0.43, 0.58, 0.72, 0.86, 0.96];
/** So many pixels of cliffs tell their colours. */
const ENOUGH_PIXELS = 400;
type Shared = "uNoise" | "uOrigin" | "uPixel" | "uWeather";
/** What the terrain effects know about the screen and the weather. */
export interface GroundPicture {
    readonly uniforms: Record<string, THREE.IUniform>;
    updateUniforms(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void;
}
interface Lists {
    positions: number[];
    cells: number[];
    pictures: number[];
    edges: number[];
    outs: number[];
    feet: number[];
    /** Column and row for the light of every vertex. */
    lit: number[];
    indices: number[];
}
/**
 * The classic view shows the map as pictures of its tiles, which know nothing of ground that breaks in a match. Tiles that have changed, and
 * the cliffs beside them, are drawn here instead: real tops and walls with stones, gravel, earth and layers of rock in the colours of the map.
 * All others stay as they are.
 */
export class BrokenGround {
    readonly root = new THREE.Object3D();
    private readonly material: THREE.RawShaderMaterial;
    private readonly mesh: THREE.Mesh;
    private readonly colors: THREE.DataTexture;
    private readonly stone: THREE.DataTexture;
    /** Cells that are drawn here. */
    private readonly cells = new Set<number>();
    /** Column and row of every vertex, for its light. */
    private lit: number[] = [];
    private lightVersion = -1;
    private isOutdated = false;
    /** Drawn once with nothing in it, or the graphics card would build the shader when the first cliff falls. */
    private hasShader = false;
    /** The 3D view has a ground of its own. */
    private isHidden = false;
    /** @param tileAt The tile of a column and a row of the map */
    constructor(private readonly ground: GroundModel, private readonly light: LightGrid, picture: GroundPicture, rock: Record<string, THREE.IUniform>,
        private readonly tiles: MapTileLayer, private readonly shadows: MapSurface, palette: Palette, private readonly tileAt: (rx: number, ry: number) => unknown) {
        const colors = Array.from({ length: 256 }, (_, index) => palette.getColor(index)).map(({ r, g, b }) => [r, g, b]);
        this.colors = createTable(colors, 256);
        this.stone = createTable(createTones(colors, tiles.countCliffColors()), TONES);
        const { uNoise, uOrigin, uPixel, uWeather } = picture.uniforms as Record<Shared, THREE.IUniform>;
        this.material = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3,
            vertexShader: BROKEN_VERTEX_SHADER,
            fragmentShader: BROKEN_FRAGMENT_SHADER,
            uniforms: { uNoise, uOrigin, uPixel, uWeather, ...rock, ...ground.motion.uniforms, uAtlas: { value: tiles.atlas }, uColors: { value: this.colors }, uStone: { value: this.stone } },
            side: THREE.DoubleSide,
        });
        this.mesh = new THREE.Mesh(createNothing(), this.material);
        this.mesh.name = "map_broken_ground";
        this.mesh.renderOrder = RENDER_ORDER;
        this.mesh.matrixAutoUpdate = this.root.matrixAutoUpdate = false;
        this.mesh.frustumCulled = false;
        this.mesh.raycast = () => { };
        this.mesh.onBeforeRender = (renderer, _scene, camera) => {
            picture.updateUniforms(renderer, camera);
            this.material.uniformsNeedUpdate = true;
            this.hasShader = true;
        };
        this.root.add(this.mesh);
        ground.onReshape.subscribe(this.show);
    }
    /** Cells that are drawn here instead of by the pictures of the map. */
    get size(): number {
        return this.cells.size;
    }
    set isDrawnIn3D(isDrawnIn3D: boolean) {
        this.isHidden = isDrawnIn3D;
        this.root.visible = !isDrawnIn3D;
        if (!isDrawnIn3D) {
            // Nobody has looked after the plane for the shadows meanwhile.
            this.moveShadows(this.cells);
        }
    }
    /** Between two frames. */
    update(): void {
        if (this.isHidden) {
            return;
        }
        if (this.isOutdated) {
            this.isOutdated = false;
            this.build();
        }
        this.mesh.visible = this.cells.size > 0 || !this.hasShader;
        if (this.lightVersion !== this.light.version || this.ground.motion.turned.length) {
            this.writeLight();
        }
        this.moveShadows(this.ground.motion.touched);
    }
    dispose(): void {
        this.ground.onReshape.unsubscribe(this.show);
        this.root.clear();
        this.mesh.geometry.dispose();
        this.material.dispose();
        this.colors.dispose();
        this.stone.dispose();
    }
    /** The match has given some cells another shape or surface. */
    readonly show = (cells: readonly number[]): void => {
        if (!cells.length) {
            return;
        }
        const { width, height } = this.ground;
        for (const index of cells) {
            this.take(index);
            // The picture of a cliff belongs to the tile at its foot and shows what may have fallen beside it.
            const rx = index % width, ry = Math.floor(index / width);
            for (let z = Math.max(0, ry - 1); z <= Math.min(height - 1, ry + 1); z++) {
                for (let x = Math.max(0, rx - 1); x <= Math.min(width - 1, rx + 1); x++) {
                    if (this.tiles.isCliff(this.tileAt(x, z))) {
                        this.take(x + z * width);
                    }
                }
            }
        }
        this.isOutdated = true;
        if (!this.isHidden) {
            this.moveShadows(cells);
        }
    };
    private take(index: number): void {
        if (!this.cells.has(index) && this.ground.contains(index)) {
            this.cells.add(index);
            this.tiles.hide(this.tileAt(index % this.ground.width, Math.floor(index / this.ground.width)));
        }
    }
    private moveShadows(cells: Iterable<number>): void {
        const { ground, shadows } = this, heights = [0, 0, 0, 0];
        for (const index of cells) {
            ground.shownCorners(index, heights);
            shadows.moveTile(this.tileAt(index % ground.width, Math.floor(index / ground.width)), heights);
        }
    }
    private build(): void {
        const lists: Lists = { positions: [], cells: [], pictures: [], edges: [], outs: [], feet: [], lit: [], indices: [] };
        const { ground, cells } = this, { width } = ground;
        for (const index of cells) {
            const rx = index % width, ry = Math.floor(index / width);
            this.addTop(lists, index);
            for (const side of SIDES) {
                this.addWall(lists, index, side);
                // The walls of the neighbours behind it, which are drawn by nobody else either.
                const other = index - side.dx - side.dz * width;
                if ((side.dx ? rx > 0 : ry > 0) && ground.contains(other) && !cells.has(other)) {
                    this.addWall(lists, other, side);
                }
            }
        }
        const { mesh } = this, geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.Float32BufferAttribute(lists.positions, 3));
        geometry.setAttribute("aCell", new THREE.Float32BufferAttribute(lists.cells, 2));
        geometry.setAttribute("aPicture", new THREE.Float32BufferAttribute(lists.pictures, 2));
        geometry.setAttribute("aEdge", new THREE.Float32BufferAttribute(lists.edges, 2));
        geometry.setAttribute("aOut", new THREE.Float32BufferAttribute(lists.outs, 2));
        geometry.setAttribute("aFoot", new THREE.Float32BufferAttribute(lists.feet, 2));
        geometry.setAttribute("aLight", new THREE.BufferAttribute(new Float32Array(lists.positions.length), 3));
        geometry.setIndex(lists.indices);
        this.lit = lists.lit;
        mesh.geometry.dispose();
        mesh.geometry = geometry;
        this.writeLight();
    }
    private addTop({ positions, cells, pictures, edges, outs, feet, lit, indices }: Lists, index: number): void {
        const { ground } = this, rx = index % ground.width, ry = Math.floor(index / ground.width), first = positions.length / 3;
        const heights = [0, 0, 0, 0], tile = this.tileAt(rx, ry), place = this.tiles.getPicture(tile), before = this.tiles.getFirstHeights(tile), around = this.lookAround(index);
        const sunk = around & 15 || !this.tiles.isCliff(tile) ? 0 : FORMER_FOOT;
        ground.corners(index, heights);
        CORNERS.forEach(([dx, dz], corner) => {
            positions.push((rx + dx) * TILE + (dx ? OVERLAP : -OVERLAP), heights[corner] - TOP_DEPTH, (ry + dz) * TILE + (dz ? OVERLAP : -OVERLAP));
            cells.push(rx, ry);
            pictures.push(place[corner * 2], place[corner * 2 + 1]);
            edges.push(before[corner] - heights[corner] + sunk, around);
            outs.push(0, 0);
            feet.push(rx, ry);
            lit.push(rx, ry);
        });
        // The same diagonal as the game: from the back corner to the front one.
        indices.push(first + 1, first, first + 3, first + 1, first + 3, first + 2);
    }
    /** Sides where the ground breaks off, 1 for x + 1, 2 for z + 1, 4 for x - 1, 8 for z - 1, and 16 times the coarsest that lies around it. */
    private lookAround(index: number): number {
        const { ground } = this, { width } = ground;
        let walls = 0, coarsest = 0;
        SIDES.forEach((side, bit) => {
            const step = side.dx + side.dz * width;
            walls |= (this.breaksOff(index, side) ? 1 << bit : 0) | (this.breaksOff(index - step, side) ? 4 << bit : 0);
        });
        for (let dz = -1; dz <= 1; dz++) {
            for (let dx = -1; dx <= 1; dx++) {
                const other = index + dx + dz * width, loose = ground.contains(other) ? ground.looseOf(other) : Loose.None;
                coarsest = Math.max(coarsest, loose && Loose.Cleared + 1 - loose);
            }
        }
        return walls + 16 * coarsest;
    }
    /** Whether there is a wall between a cell and its neighbour at this side, whichever of them is the higher one. */
    private breaksOff(index: number, { dx, dz, from, to, otherFrom, otherTo }: Side): boolean {
        const { ground } = this, other = index + dx + dz * ground.width, heights = [0, 0, 0, 0], others = [0, 0, 0, 0];
        if (!ground.contains(index) || !ground.contains(other)) {
            return false;
        }
        ground.corners(index, heights);
        ground.corners(other, others);
        return Math.abs(heights[from] - others[otherFrom]) > LEAST_WALL || Math.abs(heights[to] - others[otherTo]) > LEAST_WALL;
    }
    /** The wall between a cell and a lower one before it, also one that is about to vanish or to rise. */
    private addWall({ positions, cells, pictures, edges, outs, feet, lit, indices }: Lists, index: number, side: Side): void {
        const { dx, dz, from, to, otherFrom, otherTo } = side, { ground } = this, { width } = ground, rx = index % width, ry = Math.floor(index / width), x = rx + dx, z = ry + dz, other = x + z * width;
        if (x >= width || z >= ground.height || !ground.contains(other)) {
            return;
        }
        const heights = [0, 0, 0, 0], others = [0, 0, 0, 0], shown = [0, 0, 0, 0], othersShown = [0, 0, 0, 0];
        ground.corners(index, heights);
        ground.corners(other, others);
        ground.shownCorners(index, shown);
        ground.shownCorners(other, othersShown);
        if (heights[from] - others[otherFrom] < LEAST_STEP && heights[to] - others[otherTo] < LEAST_STEP &&
            shown[from] - othersShown[otherFrom] < LEAST_STEP && shown[to] - othersShown[otherTo] < LEAST_STEP) {
            return;
        }
        const isGoing = heights[from] <= others[otherFrom] && heights[to] <= others[otherTo];
        const first = positions.length / 3, place = this.tiles.getPicture(this.tileAt(rx, ry));
        for (const [corner, otherCorner] of [[from, otherFrom], [to, otherTo]]) {
            const [px, pz] = CORNERS[corner], high = heights[corner], low = isGoing ? others[otherCorner] : Math.min(others[otherCorner], high);
            // Along the wall there is the picture of a cliff, or another piece of this wall, or its end.
            const way = (corner === from) === (dx !== 0) ? 1 : -1, next = index + (dx ? way * width : way), foot = next + dx + dz * width;
            const reach = !this.cells.has(foot) && this.breaksOff(next, side) ? way * WALL_OVERLAP / TILE : 0, cx = px + (dx ? 0 : reach), cz = pz + (dx ? reach : 0);
            const size = Math.max(high - low, shown[corner] - othersShown[otherCorner]);
            positions.push((rx + cx) * TILE, high, (ry + cz) * TILE, (rx + cx) * TILE, low, (ry + cz) * TILE);
            // The upper end goes with the cell above, the lower one with that before it.
            cells.push(rx, ry, x, z);
            pictures.push(place[corner * 2], place[corner * 2 + 1], place[corner * 2], place[corner * 2 + 1]);
            edges.push(0, size, size, 0);
            outs.push(dx, dz, dx, dz);
            feet.push(x, z, x, z);
            lit.push(rx, ry, rx, ry);
        }
        indices.push(first, first + 1, first + 3, first, first + 3, first + 2);
    }
    private writeLight(): void {
        const light = this.mesh.geometry.getAttribute("aLight") as THREE.BufferAttribute | undefined, { lit } = this;
        this.lightVersion = this.light.version;
        if (!light || !lit.length) {
            return;
        }
        for (let vertex = 0; vertex < light.count; vertex++) {
            const tint = this.light.tintAt((lit[vertex * 2] + 0.5) * TILE, (lit[vertex * 2 + 1] + 0.5) * TILE);
            light.setXYZ(vertex, (tint & 255) / 128, ((tint >> 8) & 255) / 128, ((tint >> 16) & 255) / 128);
        }
        light.needsUpdate = true;
    }
}
/** One triangle without any size. */
function createNothing(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    for (const [name, size] of [["position", 3], ["aCell", 2], ["aPicture", 2], ["aEdge", 2], ["aOut", 2], ["aFoot", 2], ["aLight", 3]] as const) {
        geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(3 * size), size));
    }
    return geometry;
}
/** Tones of rock from the pictures of the cliffs on the map, of earth that belongs to them, and of snow. */
function createTones(colors: number[][], counts: Uint32Array): number[][] {
    const sum = ([r, g, b]: number[]) => r * 0.3 + g * 0.59 + b * 0.11;
    // Grass and snow hang over the edges of cliffs.
    const found = colors.map((color, index) => ({ color, count: counts[index] })).filter(({ color: [r, g, b], count }) => count > 0 && g < r * 1.06 + 4 && b < r * 1.12 + 6)
        .sort((a, b) => sum(a.color) - sum(b.color));
    const all = found.reduce((total, { count }) => total + count, 0);
    const rock = all < ENOUGH_PIXELS ? PLAIN_ROCK : QUANTILES.map((quantile) => {
        let left = quantile * all;
        return found.find(({ count }) => (left -= count) <= 0)!.color;
    });
    return [...rock, ...rock.map((color) => EARTH.map((share) => Math.min(255, sum(color) * share + 8))), ...SNOW];
}
function createTable(colors: number[][], width: number): THREE.DataTexture {
    const texture = new THREE.DataTexture(Uint8Array.from(colors.flatMap(([r, g, b]) => [r, g, b, 255])), width, colors.length / width, THREE.RGBAFormat, THREE.UnsignedByteType);
    texture.magFilter = texture.minFilter = THREE.NearestFilter;
    texture.colorSpace = THREE.NoColorSpace;
    texture.needsUpdate = true;
    return texture;
}
