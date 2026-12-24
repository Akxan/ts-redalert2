import { IndexedBitmap } from "@/data/Bitmap";
import { TmpDrawable } from "@/engine/gfx/drawable/TmpDrawable";
import type { VfxWorld } from "../../core/VfxContext";
const TILE = 256;
const WIDTH = 60;
const HEIGHT = 30;
/** Parts along the edge of a tile that are told apart, and points along the edge of a part that are looked at. */
const PARTS = 4;
const POINTS = 4;
/** Share of the points that have to be green. */
const GREEN = 0.6;
interface TilePicture {
    tileData?: ArrayLike<number>;
}
/** Finds out from the pictures of the map where grass grows. The match knows a tile only as a whole. */
export class Meadows {
    private map: VfxWorld["game"]["map"];
    private tileSets: VfxWorld["theater"]["tileSets"];
    /** For every colour of the ground whether it is that of plants. */
    private greens: readonly boolean[];
    /** One bit per part. */
    private masks = new Map<TilePicture, number>();
    constructor({ game, theater }: Pick<VfxWorld, "game" | "theater">) {
        this.map = game.map;
        this.tileSets = theater.tileSets;
        this.greens = Array.from({ length: 256 }, (_, index) => {
            const { r, g, b } = theater.isoPalette.getColor(index);
            return g > r * 1.03 && g > b * 1.15;
        });
    }
    /** @returns Undefined if the picture of the tile is missing */
    hasGrass(x: number, z: number): boolean | undefined {
        const rx = Math.floor(x / TILE);
        const ry = Math.floor(z / TILE);
        const tile = this.map.tiles.getByMapCoords(rx, ry);
        const picture: TilePicture | undefined = tile && this.tileSets.getTile(tile.tileNum)?.files[0]?.images[tile.subTile];
        if (!picture?.tileData) {
            return undefined;
        }
        let mask = this.masks.get(picture);
        if (mask === undefined) {
            this.masks.set(picture, (mask = this.readMask(picture)));
        }
        const column = Math.floor((x / TILE - rx) * PARTS);
        const row = Math.floor((z / TILE - ry) * PARTS);
        return ((mask >> (column + row * PARTS)) & 1) === 1;
    }
    private readMask(picture: TilePicture): number {
        const { data } = drawTile(picture);
        let mask = 0;
        for (let part = 0; part < PARTS * PARTS; part++) {
            let green = 0;
            for (let point = 0; point < POINTS * POINTS; point++) {
                const x = ((part % PARTS) + ((point % POINTS) + 0.5) / POINTS) / PARTS;
                const z = (Math.floor(part / PARTS) + (Math.floor(point / POINTS) + 0.5) / POINTS) / PARTS;
                const at = Math.floor(WIDTH / 2 + ((x - z) * WIDTH) / 2) + Math.floor(((x + z) * HEIGHT) / 2) * WIDTH;
                green += this.greens[data[at]] ? 1 : 0;
            }
            if (green >= POINTS * POINTS * GREEN) {
                mask |= 1 << part;
            }
        }
        return mask;
    }
}
function drawTile(picture: TilePicture): IndexedBitmap {
    const bitmap = new IndexedBitmap(WIDTH, HEIGHT);
    new TmpDrawable().drawTileBlock(picture as any, bitmap, WIDTH, HEIGHT, 0, 0);
    return bitmap;
}
