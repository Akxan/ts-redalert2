import { TerrainType } from "@/engine/type/TerrainType";
import { Surface, type GroundMap, type GroundModel } from "../core/GroundModel";
interface Rgb {
    r: number;
    g: number;
    b: number;
}
/** The pictures of the map tiles, 60x30 pixels in the shape of a diamond. */
export interface TileArt {
    tileSets: { getTileImage(tileNum: number, subTile: number, pick: () => number): { tileData: ArrayLike<number> } };
    isoPalette: { getColor(index: number): Rgb };
}
const TILE = 256;
const HALF_WIDTH = 30;
const ROWS = 29;
const PIXELS = 900;
const UNKNOWN = 255;
/** Next to the surfaces: a tile where water and land meet, and one that is partly covered with snow. */
const SHORE = 7;
const PATCHY = 8;
/** So many samples of a tile may differ from the others. */
const OUTLIERS = 2;
/** Less colour than this share of the brightness is grey. */
const GREY = 0.16;
/** Brown ground that is brighter than this is sand. */
const PALE = 125;
/** Blue pixels with more red than this are snow, not water. */
const WATER_RED = 130;
const SAMPLES = 25;
const SAMPLE_STEP = 37;
const NEIGHBOURS = [[0, 0], [-3, 0], [3, 0], [0, -2], [0, 2]];
/**
 * Maps list grass, earth, sand and concrete all as open ground, bare earth in winter as snow, and
 * call a tile a beach although half of it is water. The pictures of the tiles tell what is really there.
 */
export class GroundLook {
    private art?: TileArt;
    /** Surface of open ground per tile, or `SHORE` or `PATCHY`. */
    private looks: Uint8Array;
    /** @param winter The open ground of this map is snow */
    constructor(private ground: GroundModel, private tiles: GroundMap["tiles"], private winter: boolean) {
        this.looks = new Uint8Array(ground.width * ground.height).fill(UNKNOWN);
    }
    setArt(art: TileArt | undefined): void {
        this.art = art;
        this.looks.fill(UNKNOWN);
    }
    surfaceAt(x: number, z: number, y: number): Surface {
        const surface = this.ground.surfaceAt(x, z, y);
        if (surface !== Surface.Grass && surface !== Surface.Sand && surface !== Surface.Snow) {
            return surface;
        }
        const look = this.lookAt(x, z);
        if (look === SHORE) {
            return this.vote(x, z, isWater) ? Surface.Water : this.winter ? Surface.Snow : Surface.Sand;
        }
        if (look === PATCHY) {
            return this.vote(x, z, isBare) ? Surface.Rock : Surface.Snow;
        }
        return surface === Surface.Sand ? surface : look;
    }
    /** The strip along a lake, where the ground never dries. */
    isShore(x: number, z: number): boolean {
        return this.lookAt(x, z) === SHORE;
    }
    private lookAt(x: number, z: number): number {
        const index = this.ground.indexAt(x, z);
        if (index < 0) {
            return Surface.Soil;
        }
        if (this.looks[index] === UNKNOWN) {
            this.looks[index] = this.judge(x, z);
        }
        return this.looks[index];
    }
    private judge(x: number, z: number): number {
        if (this.getTile(x, z)?.terrainType === TerrainType.Shore) {
            return SHORE;
        }
        const pixels = this.getPixels(x, z);
        const mean = { r: 0, g: 0, b: 0 };
        let bare = 0;
        for (let i = 0; pixels && i < SAMPLES; i++) {
            const color = this.art!.isoPalette.getColor(pixels[i * SAMPLE_STEP]);
            mean.r += color.r / SAMPLES;
            mean.g += color.g / SAMPLES;
            mean.b += color.b / SAMPLES;
            bare += isBare(color) ? 1 : 0;
        }
        if (this.winter) {
            return bare <= OUTLIERS ? Surface.Snow : bare >= SAMPLES - OUTLIERS ? Surface.Rock : PATCHY;
        }
        const { r, g, b } = mean;
        const brightest = Math.max(r, g, b);
        if (!brightest) {
            return Surface.Grass;
        }
        if (brightest - Math.min(r, g, b) < brightest * GREY) {
            return Surface.Hard;
        }
        return r <= g ? Surface.Grass : r > PALE ? Surface.Sand : Surface.Soil;
    }
    /** Whether most of the pixels at a place pass the test. */
    private vote(x: number, z: number, test: (color: Rgb) => boolean): boolean {
        const pixels = this.getPixels(x, z);
        if (!pixels) {
            return false;
        }
        const alongX = x / TILE - Math.floor(x / TILE);
        const alongZ = z / TILE - Math.floor(z / TILE);
        const column = HALF_WIDTH * (1 + alongX - alongZ);
        const row = (HALF_WIDTH / 2) * (alongX + alongZ);
        let votes = 0;
        for (const [dx, dy] of NEIGHBOURS) {
            votes += test(this.art!.isoPalette.getColor(pixels[getPixelIndex(column + dx, row + dy)])) ? 1 : 0;
        }
        return votes * 2 > NEIGHBOURS.length;
    }
    private getPixels(x: number, z: number): ArrayLike<number> | undefined {
        const tile = this.getTile(x, z);
        try {
            return tile && this.art?.tileSets.getTileImage(tile.tileNum, tile.subTile, () => 0).tileData;
        }
        catch {
            return undefined;
        }
    }
    private getTile(x: number, z: number): any {
        return this.tiles.getByMapCoords(Math.floor(x / TILE), Math.floor(z / TILE));
    }
}
function isWater({ r, b }: Rgb): boolean {
    return b > r * 1.15 && r < WATER_RED;
}
/** Earth is warmer than snow. */
function isBare({ r, b }: Rgb): boolean {
    return r > b;
}
/** The diamond is stored row by row: 4 pixels, 8, 12 and so on up to 60 and back. */
function getPixelIndex(column: number, row: number): number {
    row = Math.min(ROWS - 1, Math.max(0, Math.floor(row)));
    const width = 4 * (Math.min(row, ROWS - 1 - row) + 1);
    const start = row * 2 < ROWS ? 2 * row * (row + 1) : PIXELS - 2 * (ROWS - row) * (ROWS + 1 - row);
    return start + Math.min(width - 1, Math.max(0, Math.floor(column) - HALF_WIDTH + width / 2));
}
