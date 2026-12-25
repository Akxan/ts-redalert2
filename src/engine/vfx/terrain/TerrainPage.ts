/** Edge length of a grid cell in world units: about 4x2 screen pixels. */
export const CELL = 16;
/** Cells along one side of a page. */
export const PAGE = 64;
/** With a border that repeats the first cells of the neighbours. */
export const STRIDE = PAGE + 2;
/** Edge length of a page in world units, four tiles. */
export const PAGE_SIZE = PAGE * CELL;
export const PAGE_TILES = 4;
/** Cells along one side of a tile. */
export const TILE_CELLS = PAGE / PAGE_TILES;
const CELLS = STRIDE * STRIDE;
/** What a cell lets happen. */
export enum Bed {
    Open = 0,
    /** Always covered with snow. */
    Snowy = 1,
    /** Paved: shallow craters, no tracks. */
    Hard = 2,
    /** Cliffs: nothing stays. */
    Drain = 3,
    /** Open water of the map. Swallows liquids and floods hollows next to it. */
    Lake = 4,
    /** Below a building. */
    Built = 5
}
/** A square piece of changed ground. Only places where something happened have one. */
export class TerrainPage {
    /** Dug or raised by this many world units. */
    readonly relief = new Float32Array(CELLS);
    /** Snow that lies in a hollow and makes it shallower. */
    readonly fill = new Float32Array(CELLS);
    /** Depth of standing water in world units. */
    readonly water = new Float32Array(CELLS);
    /** Thickness of liquid blood, 1 is a deep pool. */
    readonly blood = new Float32Array(CELLS);
    readonly oil = new Float32Array(CELLS);
    /** Dried blood, 0 to 1. */
    readonly stain = new Float32Array(CELLS);
    /** 0 to 1. */
    readonly soot = new Float32Array(CELLS);
    /** Bare, churned earth, 0 to 1. */
    readonly soil = new Float32Array(CELLS);
    /** Water that was kneaded or rained into churned earth, on top of what is in untouched ground. */
    readonly mire = new Float32Array(CELLS);
    /** Dried mud, 0 to 1: light, cracked and hard. Tracks in it stay for a long time. */
    readonly crust = new Float32Array(CELLS);
    /** Snow cover compared with untouched ground next to it, 1 = the same. */
    readonly cover = new Float32Array(CELLS).fill(1);
    /** Blood that the snow soaked up, and blood below fresh snow. Comes back when the snow melts. */
    readonly redSnow = new Float32Array(CELLS);
    readonly buried = new Float32Array(CELLS);
    /** Level of the ground that nothing has moved yet, 0 or below. Above it lies loose earth. */
    readonly firm = new Float32Array(CELLS);
    /** Where dug or thrown earth comes from: 1 = `MAX_DEPTH` below the surface, 0 = no hit has moved anything here. */
    readonly grit = new Float32Array(CELLS);
    /** How fresh the last hit is, 1 falls to 0: splinters glow, water is brown. */
    readonly stir = new Float32Array(CELLS);
    /** Damp earth, 1 falls to 0. Dug up a short time ago, or water stood on it. */
    readonly damp = new Float32Array(CELLS);
    /** Dug earth that tracks have pressed smooth, 1 falls to 0 while it crumbles. */
    readonly packed = new Float32Array(CELLS);
    /** Waves in a pool: height above its level, and how fast that rises. */
    readonly swell = new Float32Array(CELLS);
    readonly surge = new Float32Array(CELLS);
    /** Height of the map itself with the small bumps that lead liquids into puddles. */
    readonly base = new Float32Array(CELLS);
    /** Puddle level at which water starts to stand here. */
    readonly hollow = new Float32Array(CELLS);
    /** What `Climate.mud` has to overcome until untouched ground gets soft here. Endless on roads, rock and sand. */
    readonly firmness = new Float32Array(CELLS);
    readonly bed = new Uint8Array(CELLS);
    /** 1 where a meadow is at home. How much of it is left knows the `TurfMap`. */
    readonly meadow = new Uint8Array(CELLS);
    /** Tiles near open water, one bit each: the sea fills their hollows and does not freeze there. */
    coast = 0;
    /** Layer of the textures. */
    slot = -1;
    /** Changed since the last upload, itself or in the cells it repeats from its neighbours. */
    dirty = true;
    seamDirty = false;
    /** Liquids, snow or fading marks change by themselves. */
    lively = true;
    /** Something runs or rises right now. Otherwise things only dry and fade slowly. */
    flowing = true;
    /** Only soot, dried blood and bare earth are left, which take many minutes to go. */
    isCalm = false;
    /** Earth slides: the picture has to keep up. */
    moving = false;
    /** Waves have run over the water in it since the last upload. They are in one layer of the picture only. */
    rippled = false;
    /** Has a crater. Such pages are kept longer. */
    dug = false;
    /** Water stands in a hole of it, and match seconds when the turf has been told so the last time. */
    isWet = false;
    soakedAt = -Infinity;
    /** One of the strongest explosions has blackened it, and its border would show if it went alone. */
    burnt = false;
    /** `Climate.mud` at the last flow step. */
    mud?: number;
    /** Match seconds of the last flow step and of the last change from outside. */
    steppedAt = 0;
    touchedAt = 0;
    /** Until then the bottom of its hole is molten and lets no ground water in. */
    sealedUntil = 0;
    /** Everything that differs from untouched ground lies in this box, columns and rows count from 1 to PAGE. */
    left = PAGE + 1;
    right = 0;
    top = PAGE + 1;
    bottom = 0;
    /** Sides whose border cells hold something of the neighbour, one bit each. */
    filledSides = 0;
    /** Sum of the outermost cells per side, to notice changes that the neighbour has to repeat. */
    readonly sideSums = [0, 0, 0, 0];
    constructor(readonly px: number, readonly pz: number) { }
    /** All fields that are shared across the border. */
    readonly fields = [
        this.relief, this.fill, this.water, this.blood, this.oil, this.stain, this.soot, this.soil, this.mire, this.crust,
        this.cover, this.redSnow, this.buried, this.firm, this.grit, this.stir, this.damp, this.packed, this.swell,
    ];
    /** Only where rock has broken and moved: share of the ground that broken stones cover, 0 = ground of the map, and dust of stones, 0 to 1. */
    rubble?: Float32Array;
    dust?: Float32Array;
    /** Makes room for loose ground. */
    loosen(): void {
        if (!this.rubble) {
            this.fields.push((this.rubble = new Float32Array(CELLS)), (this.dust = new Float32Array(CELLS)));
        }
    }
    /** Those that can run over the border. */
    readonly fluids = [this.water, this.blood, this.oil, this.redSnow];
    get isUntouched(): boolean {
        return this.left > this.right;
    }
    include(left: number, top: number, right: number, bottom: number): void {
        this.left = Math.min(this.left, Math.max(1, left));
        this.top = Math.min(this.top, Math.max(1, top));
        this.right = Math.max(this.right, Math.min(PAGE, right));
        this.bottom = Math.max(this.bottom, Math.min(PAGE, bottom));
    }
}
/** Bit of the tile that a cell belongs to, 0 outside of the page. */
export function getTileBit(column: number, row: number): number {
    const tx = Math.floor((column - 1) / TILE_CELLS);
    const ty = Math.floor((row - 1) / TILE_CELLS);
    return tx < 0 || ty < 0 || tx >= PAGE_TILES || ty >= PAGE_TILES ? 0 : 1 << (tx + ty * PAGE_TILES);
}
/** Bits of all tiles that are not further away from a cell than some others, at least one. */
export function getTileBits(column: number, row: number, reach: number): number {
    const left = Math.max(0, Math.floor((column - 1 - reach) / TILE_CELLS)), right = Math.min(PAGE_TILES - 1, Math.floor((column - 1 + reach) / TILE_CELLS));
    const top = Math.max(0, Math.floor((row - 1 - reach) / TILE_CELLS)), bottom = Math.min(PAGE_TILES - 1, Math.floor((row - 1 + reach) / TILE_CELLS));
    const line = (2 << right) - (1 << left);
    let bits = 0;
    for (let ty = top; ty <= bottom; ty++) {
        bits |= line << (ty * PAGE_TILES);
    }
    return bits;
}
/** The tiles of a page that lie beside the marked ones of the next page on a side of it: what is high there is seen in them too. */
export function getTilesBeside(bits: number, { dx, dz }: Pick<Side, "dx" | "dz">): number {
    bits = dx > 0 ? (bits & 0x1111) << 3 : dx < 0 ? (bits & 0x8888) >> 3 : bits;
    return dz > 0 ? (bits & 0xf) << 12 : dz < 0 ? bits >> 12 & 0xf : bits;
}
/** Columns and rows of the tiles of a page in which any bit is set, four bits each: as much as fits into one channel of a texture. */
export function getTileLines(bits: number): number {
    const columns = (bits | bits >> 4 | bits >> 8 | bits >> 12) & 15;
    let rows = 0;
    for (let ty = 0; ty < PAGE_TILES; ty++) {
        rows |= (bits >> (ty * PAGE_TILES) & 15 ? 1 : 0) << ty;
    }
    return columns | rows << 4;
}
/** One side or corner of a page: its border cells and, `shift` further, the cells of the neighbour they repeat. */
export interface Side {
    dx: number;
    dz: number;
    start: number;
    step: number;
    count: number;
    shift: number;
}
/** Left, right, up, down, then the corners. */
export const SIDES: readonly Side[] = [
    { dx: -1, dz: 0, start: STRIDE, step: STRIDE, count: PAGE, shift: PAGE },
    { dx: 1, dz: 0, start: PAGE + 1 + STRIDE, step: STRIDE, count: PAGE, shift: -PAGE },
    { dx: 0, dz: -1, start: 1, step: 1, count: PAGE, shift: PAGE * STRIDE },
    { dx: 0, dz: 1, start: 1 + (PAGE + 1) * STRIDE, step: 1, count: PAGE, shift: -PAGE * STRIDE },
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([dx, dz]) => ({
        dx, dz, start: (dx < 0 ? 0 : PAGE + 1) + (dz < 0 ? 0 : PAGE + 1) * STRIDE, step: 1, count: 1, shift: -dx * PAGE - dz * PAGE * STRIDE,
    })),
];
/** Whether a page has something in its outermost cells that the page on this side of it repeats. */
export function reachesSide(page: TerrainPage, dx: number, dz: number): boolean {
    return (dx >= 0 || page.left === 1) && (dx <= 0 || page.right === PAGE) && (dz >= 0 || page.top === 1) && (dz <= 0 || page.bottom === PAGE);
}
