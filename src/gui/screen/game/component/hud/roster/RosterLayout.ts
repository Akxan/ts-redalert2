export interface TileSize {
    readonly width: number;
    readonly height: number;
}
/** From the tiles that everybody can read to those for a whole arsenal, each with the number of rows it may fill. */
const STEPS: readonly { size: TileSize; rows: number }[] = [
    { size: { width: 62, height: 50 }, rows: 2 },
    { size: { width: 52, height: 42 }, rows: 3 },
    { size: { width: 42, height: 34 }, rows: Infinity },
];
export const TILE_GAP = 3;
/**
 * Places for a number of tiles above the lower left corner of the battlefield, which is the origin: up is negative.
 * The lowest row is the first, so nothing moves when another one is needed.
 */
export class RosterLayout {
    readonly size: TileSize;
    readonly columns: number;
    readonly rows: number;
    constructor(readonly count: number, maxWidth: number) {
        const countColumns = ({ width }: TileSize): number => Math.max(1, Math.floor((maxWidth + TILE_GAP) / (width + TILE_GAP)));
        const { size } = STEPS.find((step) => count <= step.rows * countColumns(step.size))!;
        this.size = size;
        this.columns = countColumns(size);
        this.rows = Math.ceil(count / this.columns);
    }
    get width(): number {
        return Math.max(0, Math.min(this.count, this.columns) * (this.size.width + TILE_GAP) - TILE_GAP);
    }
    get height(): number {
        return Math.max(0, this.rows * (this.size.height + TILE_GAP) - TILE_GAP);
    }
    /** Upper left corner of a tile. */
    getPlace(index: number): { x: number; y: number } {
        const { size: { width, height }, columns } = this;
        return {
            x: (index % columns) * (width + TILE_GAP),
            y: -height - Math.floor(index / columns) * (height + TILE_GAP),
        };
    }
    /** Whether a point is on the tiles or so near to them that it can only be meant for them. Everything below and on the left belongs to them, too. */
    covers(x: number, y: number): boolean {
        const { size: { width, height }, columns, count, rows } = this;
        if (!count) {
            return false;
        }
        const row = Math.max(0, Math.floor(-y / (height + TILE_GAP)));
        const tiles = row < rows - 1 ? columns : row < rows ? count - (rows - 1) * columns : 0;
        return x < tiles * (width + TILE_GAP);
    }
}
