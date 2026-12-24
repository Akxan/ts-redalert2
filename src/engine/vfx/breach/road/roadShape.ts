import type { Cut } from '@/game/breach/Cut';
import { Loose } from '@/game/breach/GroundPlan';
import { Coords } from '@/game/Coords';
import type { GroundModel } from '../../core/GroundModel';
import { CELL, PAGE_SIZE, PAGE_TILES, STRIDE, TILE_CELLS } from '../../terrain/TerrainPage';
import { MAX_DEPTH } from '../../terrain/crater/strata';
import { Rim, type LooseCell, type RoadPlan, type Side } from './RoadPlan';
import { between, chanceAt, Hills, wavesAt } from './roadNoise';
import type { Hit } from './ShellBook';
const TILE = Coords.LEPTONS_PER_TILE, LEVEL = Coords.tileHeightToWorld(1), CELLS = STRIDE * STRIDE;
/** Loose ground is never further from the level of the match than this, 60 cm: whoever stands on it is drawn there. Holes of shells are deeper. */
export const MOST_RELIEF = 31;
/** Cells of the map around loose ground up to which something of it is seen. */
export const ROAD_REACH = 3;
/** World units by which the borders of loose ground leave the grid of the map: in broad bends, in lobes and in small ones. */
const BENDS = 96, LAPS = 62, FRAYS = 26;
/** Ground this much higher or lower is another one, on top of a wall or below it. */
const ELSEWHERE = 1.3 * LEVEL;
/** Least value of `rubble`: tells the picture that the ground has moved, even where no stone lies. */
export const LEAST_RUBBLE = 0.12;
/** What the stages of a match leave: how uneven the ground is, how much of it stones cover, how far it is worn into ruts. */
const STAGES: Record<Loose, { coarse: number; stones: number; worn: number }> = {
    [Loose.None]: { coarse: 0, stones: 0, worn: 0 },
    [Loose.Rubble]: { coarse: 1, stones: 0.9, worn: 0 },
    [Loose.Gravel]: { coarse: 0.78, stones: 0.55, worn: 0.55 },
    [Loose.Cleared]: { coarse: 0.5, stones: 0.26, worn: 1 },
};
/** Height of the layers of rock that stick out as sills across a slope, and share of it that is the flat top of one. */
const SILL = 66, TREAD = 0.8;
/** From the middle of a way to its ruts, and half their width. */
const RUT = 61, RUT_WIDTH = 17;
/** How far the rubble runs out over the meadow, and the dust of the blast. It has to end within `ROAD_REACH`, or one sees the border of a page. */
const TONGUE = [90, 330] as const, DUST = [455, 215] as const;
/** Deepest place that shells reach together in loose ground. They break the rock below it into small pieces. */
const DEEPEST_PIT = 118;
/** Cells of the map along a page and the borders of its neighbours. */
const TILES = PAGE_TILES + 2;
/** Every unevenness of the ground has a noise of its own: size of its hills in world units, and a number. */
const BEND_X = new Hills(330, 1), BEND_Z = new Hills(330, 3), LAP_X = new Hills(158, 5), LAP_Z = new Hills(158, 6), FRAY_X = new Hills(84, 2), FRAY_Z = new Hills(84, 4);
const HEAPS = new Hills(290, 11), BLOCKS = new Hills(118, 12), FOLDS = new Hills(520, 13), HARD = new Hills(250, 14), FURROWS = new Hills(88, 15), HOLLOWS = new Hills(380, 16);
const TALUS = new Hills(130, 19), LUMPS = new Hills(66, 20), NOTCHES = new Hills(96, 21), CLODS = new Hills(37, 27), STEPS = new Hills(210, 26), SCARPS = new Hills(190, 28);
const FINE = new Hills(74, 23), BROAD = new Hills(240, 24), SLIDES = new Hills(120, 25);
const LOBES = new Hills(210, 31), BITS = new Hills(64, 32), TORN = new Hills(104, 34);
/** Cracks along the edge: how far from it they run, how much they bend, and two noises for their way and for where there are any. */
const CRACKS = [[52, 46, new Hills(260, 35), new Hills(190, 37)], [128, 90, new Hills(260, 36), new Hills(190, 38)]] as const;
/** Half the width of such a crack, and how far from the edge the turf can be torn. */
const CRACK = 10, TORN_REACH = 125;
const ROUGH = new Hills(52, 41), RIMS = new Hills(46, 42);
/** Not the number of a cell, see `RoadSheet.owner`. */
export const FIRM = -1, STILL = -2;
/** What the ground of a page becomes where it has moved, and next to it. */
export class RoadSheet {
    readonly relief = new Float32Array(CELLS);
    readonly soil = new Float32Array(CELLS);
    /** See `TerrainPage.grit`. */
    readonly grit = new Float32Array(CELLS);
    /** Share of the ground that broken stones cover, `LEAST_RUBBLE` to 1. 0 = the ground of the map. */
    readonly rubble = new Float32Array(CELLS);
    /** Dust of stones on everything, 0..1. */
    readonly dust = new Float32Array(CELLS);
    /** How smooth the ruts are, see `TerrainPage.packed`. */
    readonly packed = new Float32Array(CELLS);
    /** Holes of shells, 0 or below, and what they have burnt. */
    readonly pit = new Float32Array(CELLS);
    readonly soot = new Float32Array(CELLS);
    /** Cells of the map that these cells belong to if loose ground lies there, `STILL` where it has not moved this time, `FIRM` elsewhere. */
    readonly owner = new Int32Array(CELLS);
    /** Where something changes: up to `moved` what goes down with the ground, up to `torn` what gets earth or another level beside it, up to `dusty` what only gets dust. */
    readonly cells = new Uint16Array(CELLS);
    moved = 0;
    torn = 0;
    dusty = 0;
    /** Makes that list. @param before Broken stones that lie there now */
    sort(before: Float32Array): void {
        const { owner, relief, rubble, dust, cells } = this, rest: number[] = [];
        let count = 0;
        for (let i = 0; i < CELLS; i++) {
            if (owner[i] >= 0) {
                cells[count++] = i;
            }
        }
        this.moved = count;
        for (let i = 0; i < CELLS; i++) {
            if (owner[i] < 0 && (relief[i] || rubble[i] > 0 || before[i] > 0)) {
                cells[count++] = i;
            }
            else if (owner[i] < 0 && dust[i] > 0) {
                rest.push(i);
            }
        }
        this.torn = count;
        cells.set(rest, count);
        this.dusty = count + rest.length;
    }
    clear(): void {
        for (const field of [this.relief, this.soil, this.grit, this.rubble, this.dust, this.packed, this.pit, this.soot]) {
            field.fill(0);
        }
        this.owner.fill(FIRM);
    }
}
/**
 * The ground of slopes and ways that shells have broken out of the rock: heaps, sills, hollows, furrows, ruts, torn edges and
 * a tongue of rubble at the foot. All of it hangs on the place in the world alone.
 */
export class RoadShape {
    /** Squared distances to the nearest side of each `Rim`. */
    private readonly ways = new Float32Array(5);
    private readonly near: Side[] = [];
    /** The page in work: its sheet, its place, what loose ground is around it, and the next cell of the map. */
    private sheet!: RoadSheet;
    private px = 0;
    private pz = 0;
    private sides: readonly Side[] = [];
    private next = 0;
    private isUsed = false;
    constructor(private readonly ground: GroundModel, private readonly plan: RoadPlan) { }
    /** Starts on a page. */
    begin({ px, pz }: { px: number; pz: number }, sheet: RoadSheet): void {
        sheet.clear();
        this.sheet = sheet;
        this.px = px;
        this.pz = pz;
        this.next = 0;
        this.isUsed = false;
        this.sides = this.plan.sidesNear(px * PAGE_TILES - ROAD_REACH, pz * PAGE_TILES - ROAD_REACH, PAGE_TILES + 2 * ROAD_REACH);
    }
    /** Goes on with it, one cell of the map after the other. @param until Moment of `performance.now()` at which the frame has no more time for it @returns Whether it is done */
    proceed(until: number): boolean {
        const { px, pz } = this;
        while (this.next < TILES * TILES) {
            // One more row and column of cells on every side repeats the neighbours.
            const tx = this.next % TILES - 1, tz = Math.floor(this.next / TILES) - 1, rx = px * PAGE_TILES + tx, ry = pz * PAGE_TILES + tz, index = rx + ry * this.ground.width;
            this.next++;
            if (rx < 0 || ry < 0 || rx >= this.ground.width || !this.ground.contains(index)) {
                continue;
            }
            this.findNear(this.sides, (rx + 0.5) * TILE, (ry + 0.5) * TILE);
            if (this.near.length || this.plan.at(index)) {
                this.isUsed = true;
                this.fillTile(px, pz, tx, tz, index);
                if (performance.now() > until) {
                    break;
                }
            }
        }
        return this.next >= TILES * TILES;
    }
    /** Digs the holes of shells into it. @returns Whether anything of loose ground is seen on the page */
    end(hits: readonly Hit[]): boolean {
        hits.forEach((hit) => this.dig(this.px, this.pz, hit));
        return this.isUsed;
    }
    private findNear(sides: readonly Side[], x: number, z: number): void {
        const reach = ROAD_REACH * TILE + TILE;
        this.near.length = 0;
        for (const side of sides) {
            if (Math.abs(side.x + side.alongX * TILE / 2 - x) < reach && Math.abs(side.z + side.alongZ * TILE / 2 - z) < reach) {
                this.near.push(side);
            }
        }
    }
    private fillTile(px: number, pz: number, tx: number, tz: number, index: number): void {
        const { ground, plan, sheet } = this, isBuilt = ground.hasRoof((index % ground.width + 0.5) * TILE, (Math.floor(index / ground.width) + 0.5) * TILE);
        const firstRow = Math.max(0, tz * TILE_CELLS + 1), lastRow = Math.min(STRIDE - 1, tz * TILE_CELLS + TILE_CELLS);
        const firstColumn = Math.max(0, tx * TILE_CELLS + 1), lastColumn = Math.min(STRIDE - 1, tx * TILE_CELLS + TILE_CELLS);
        const isLoose = !!plan.at(index);
        for (let row = firstRow; row <= lastRow; row++) {
            for (let column = firstColumn; column <= lastColumn; column++) {
                const i = column + row * STRIDE, x = px * PAGE_SIZE + (column - 0.5) * CELL, z = pz * PAGE_SIZE + (row - 0.5) * CELL;
                sheet.owner[i] = isLoose ? index : FIRM;
                if (isBuilt) {
                    continue;
                }
                const y = ground.levelY(x, z);
                let ax = x + swing(BEND_X.at(x, z)) * BENDS + swing(LAP_X.at(x, z)) * LAPS + (FRAY_X.at(x, z) - 0.5) * 2 * FRAYS;
                let az = z + swing(BEND_Z.at(x, z)) * BENDS + swing(LAP_Z.at(x, z)) * LAPS + (FRAY_Z.at(x, z) - 0.5) * 2 * FRAYS;
                if (Math.abs(ground.levelY(ax, az) - y) > ELSEWHERE) {
                    ax = x;
                    az = z;
                }
                this.measure(ax, az, y);
                const cell = plan.at(ground.indexAt(ax, az));
                if (cell) {
                    this.fillLoose(i, x, z, y, ax, az, cell);
                }
                else {
                    this.fillBeside(i, x, z);
                }
            }
        }
    }
    /** Distances from a place to the sides of the loose ground around it. */
    private measure(x: number, z: number, y: number): void {
        const { ways } = this;
        ways.fill(1e9);
        for (const side of this.near) {
            const alongX = x - side.x, alongZ = z - side.z, along = Math.min(TILE, Math.max(0, alongX * side.alongX + alongZ * side.alongZ));
            if (Math.abs(side.from + (side.to - side.from) * along / TILE - y) < ELSEWHERE) {
                const dx = alongX - along * side.alongX, dz = alongZ - along * side.alongZ, way = dx * dx + dz * dz;
                ways[side.rim] = Math.min(ways[side.rim], way);
            }
        }
        for (let rim = 0; rim < ways.length; rim++) {
            ways[rim] = Math.sqrt(ways[rim]);
        }
    }
    private fillLoose(i: number, x: number, z: number, y: number, ax: number, az: number, { cut }: LooseCell): void {
        const { sheet, ways, ground } = this;
        const upper = ways[Rim.Upper], foot = ways[Rim.Foot], beside = ways[Rim.Level], wall = ways[Rim.Wall];
        const mixed = this.mixStages(ax, az), { worn } = mixed, verge = cut ? vergeOf(cut, ax, az) : 0;
        // Only the way itself is cleared: beside it lies what was there before.
        const coarse = Math.max(mixed.coarse, 0.95 * verge), stones = Math.max(mixed.stones, 0.74 * verge);
        const index = ground.indexAt(x, z), isSlope = ground.isRamp(index) ? 1 : 0.3;
        // Heaps, and pieces of rock that stand at different heights.
        const steps = BLOCKS.at(x, z) * 3.6, step = Math.floor(steps) + between(0.32, 0.68, steps - Math.floor(steps)) - 1.8;
        let level = (HEAPS.at(x, z) - 0.5) * (34 + 22 * verge) * coarse + step * 8.5 * coarse;
        // Harder layers stick out of the slope as sills, and break off again and again.
        const hard = between(0.38, 0.62, HARD.at(x, z)) * isSlope, layers = (y + (FOLDS.at(x, z) - 0.5) * 80) / SILL, layer = layers - Math.floor(layers);
        level += (layer < TREAD ? 0.5 - layer / TREAD : (layer - TREAD) / (1 - TREAD) - 0.5) * 28 * hard * (0.5 + 0.5 * coarse);
        level -= 24 * between(0.64, 0.86, HOLLOWS.at(x, z)) * (0.55 + 0.45 * coarse);
        // Earth from above has slid over the rock in streaks down the slope.
        let smooth = 0, clean = 0, slid = SLIDES.at(x, z);
        if (cut) {
            const { direction, column, edges } = cut, along = direction.x ? x : z, across = direction.x ? z : x, half = edges.length * TILE / 2;
            // Their sides are bent like the outline of the loose ground, and on the floor they lie in patches.
            slid = SLIDES.at(direction.x ? az : ax, along / (isSlope === 1 ? 2.8 : 1.6)) + (CLODS.at(x, z) - 0.5) * 0.22;
            if (isSlope === 1) {
                // Water runs down the slope in furrows that it has washed out.
                const washed = 1 - Math.abs(2 * FURROWS.at(across, along / 7) - 1);
                level -= between(0.8, 1, washed) * 13 * (0.45 + 0.55 * coarse);
            }
            const middle = (column * TILE + half) + (wavesAt(along, 620, 17) - 0.5) * Math.max(40, half - 120), aside = across - middle;
            const rut = Math.exp(-(((Math.abs(aside) - RUT) / RUT_WIDTH) ** 2)) * worn * (0.55 + 0.75 * wavesAt(along + (aside > 0 ? 900 : 0), 210, 18));
            const lane = between(RUT + 60, RUT + 8, Math.abs(aside)) * worn;
            level = level * (1 - 0.45 * lane) - 15 * rut + 6 * worn * Math.exp(-((aside / 24) ** 2)) + 7 * worn * Math.exp(-(((Math.abs(aside) - RUT - 40) / 20) ** 2));
            smooth = Math.min(0.6, rut * 0.7);
            clean = Math.min(1, lane * 0.75 + rut * 0.4);
        }
        // What has come down from the walls lies at their foot.
        const talus = Math.max(0, 1 - wall / (46 + 100 * TALUS.at(x, z)));
        level += 26 * talus * (0.4 + 0.6 * LUMPS.at(x, z));
        // No kink at the upper end: the ground has broken off there, here in one step and there in lumps, and between them it has slid down without any.
        const broken = between(60 + 90 * STEPS.at(x, z), 0, upper), notch = NOTCHES.at(x, z) * 0.7 + CLODS.at(x, z) * 0.5, scarp = between(0.34, 0.6, SCARPS.at(x, z));
        level = level * (1 - 0.4 * broken) - broken * scarp * Math.max(0, 60 * notch - 8);
        level *= between(0, 60, beside);
        level += 7 * between(120, 0, foot);
        level = Math.min(MOST_RELIEF, Math.max(-MOST_RELIEF, level)) + (chanceAt(Math.floor(x / CELL), Math.floor(z / CELL), 22) - 0.5) * 5 * stones;
        sheet.relief[i] = level;
        sheet.soil[i] = 1;
        sheet.packed[i] = smooth;
        const fine = FINE.at(x, z), broad = BROAD.at(x, z), sunk = between(-3, -17, level);
        const heaped = stones + (fine - 0.5) * 0.7 + (broad - 0.5) * 0.5 + 0.35 * talus + 0.25 * between(160, 0, foot) - 0.2 * sunk - 0.45 * clean - 0.35 * broken * (1 - stones * 0.5);
        sheet.rubble[i] = Math.min(1, Math.max(LEAST_RUBBLE, heaped));
        // The hill shows its layers where the floor cuts through them, in front of it lies what has come down. Earth covers both in streaks that get
        // thinner downhill, and what is fine gathers in the hollows.
        const taken = this.plan.firstY(ground.indexAt(ax, az), ax, az) - y, depth = taken - level, earth = Math.max(between(0.46, 0.64, slid + 0.16 * broken + (fine - 0.5) * 0.3), 0.85 * sunk);
        const inside = Math.min(depth, 60 + (depth - 60) * (1 - 0.92 * earth)) + (fine - 0.5) * 34, fallen = MAX_DEPTH * (0.95 - 0.72 * earth), isHill = between(12, 70, taken);
        const origin = fallen + (inside - fallen) * isHill;
        sheet.grit[i] = Math.min(1, Math.max(0.03, origin / MAX_DEPTH));
        sheet.dust[i] = Math.min(1, 0.55 + 0.7 * (broad - 0.3)) * (1 - 0.5 * clean);
    }
    /** Values of the stages around a place, so that the border between two of them is no line. */
    private mixStages(x: number, z: number): { coarse: number; stones: number; worn: number } {
        const { mixed, ground: { width } } = this, u = x / TILE - 0.5, v = z / TILE - 0.5, column = Math.floor(u), row = Math.floor(v);
        let sum = 0;
        mixed.coarse = mixed.stones = mixed.worn = 0;
        for (let k = 0; k < 4; k++) {
            const dx = k & 1, dz = k >> 1, cell = this.plan.at(column + dx + (row + dz) * width);
            if (cell) {
                const weight = 0.001 + (dx ? u - column : 1 - u + column) * (dz ? v - row : 1 - v + row), { coarse, stones, worn } = STAGES[cell.loose];
                mixed.coarse += weight * coarse;
                mixed.stones += weight * stones;
                mixed.worn += weight * worn;
                sum += weight;
            }
        }
        mixed.coarse /= sum || 1;
        mixed.stones /= sum || 1;
        mixed.worn /= sum || 1;
        return mixed;
    }
    private readonly mixed = { coarse: 0, stones: 0, worn: 0 };
    private fillBeside(i: number, x: number, z: number): void {
        const { sheet, ways } = this;
        const upper = Math.min(ways[Rim.Upper], ways[Rim.Edge]), foot = ways[Rim.Foot], beside = Math.min(upper, foot, ways[Rim.Level]);
        if (beside > DUST[0] + DUST[1]) {
            return;
        }
        const broad = LOBES.at(x, z), fine = BITS.at(x, z);
        let level = 0, soil = 0, rubble = 0, origin = 0.12;
        const out = 1 - foot / (TONGUE[0] + TONGUE[1] * broad * broad * 1.4);
        if (out > 0) {
            // The rubble has run out in lobes, thick at first, then in single heaps.
            const lies = between(0.3, 0.62, fine * 0.75 + out * 0.6);
            level = lies * (5 + 19 * Math.sqrt(out)) * (0.75 + 0.5 * chanceAt(Math.floor(x / CELL), Math.floor(z / CELL), 33));
            soil = lies;
            rubble = lies * (0.45 + 0.5 * fine);
            origin = 0.35 + 0.6 * fine;
        }
        // The turf is torn at its edge, and cracks run along it.
        const edge = Math.min(upper, ways[Rim.Level] * 1.3);
        if (edge < TORN_REACH) {
            const bare = between(1.25, 0.7, edge / (20 + 78 * TORN.at(x, z)));
            soil = Math.max(soil, bare);
            rubble = Math.max(rubble, bare * (LEAST_RUBBLE + 0.25 * fine));
        }
        for (const [way, wide, bends, places] of CRACKS) {
            if (Math.abs(upper - way) > wide + CRACK) {
                continue;
            }
            const crack = Math.abs(upper - way - wide * (bends.at(x, z) - 0.5) * 2), runs = between(0.42, 0.6, places.at(x, z));
            if (crack < CRACK && runs > 0) {
                level -= (1 - crack / CRACK) * 25 * runs;
                soil = Math.max(soil, runs);
                rubble = Math.max(rubble, runs * LEAST_RUBBLE);
            }
        }
        const far = beside / (DUST[0] + DUST[1] * (broad - 0.5) * 2);
        sheet.relief[i] = level;
        sheet.soil[i] = soil;
        sheet.rubble[i] = rubble > 0.03 ? Math.max(LEAST_RUBBLE, rubble) : 0;
        sheet.grit[i] = soil > 0.02 ? origin : 0;
        sheet.dust[i] = far < 1 ? Math.min(1, (1 - far) ** 1.1 * (0.55 + fine)) : 0;
    }
    /** The hole of a shell in what lies there now. */
    private dig(px: number, pz: number, { x, z, radius, depth, share }: Hit): void {
        const { pit, soot, owner } = this.sheet, reach = radius * 1.55, seed = Math.round(x) * 7 + Math.round(z);
        const column = (at: number) => Math.min(STRIDE - 1, Math.max(0, Math.round(at)));
        const left = column((x - reach) / CELL - px * PAGE_SIZE / CELL + 0.5), right = column((x + reach) / CELL - px * PAGE_SIZE / CELL + 0.5);
        const top = column((z - reach) / CELL - pz * PAGE_SIZE / CELL + 0.5), bottom = column((z + reach) / CELL - pz * PAGE_SIZE / CELL + 0.5);
        for (let row = top; row <= bottom; row++) {
            for (let at = left; at <= right; at++) {
                const i = at + row * STRIDE, dx = px * PAGE_SIZE + (at - 0.5) * CELL - x, dz = pz * PAGE_SIZE + (row - 0.5) * CELL - z;
                if (owner[i] < 0) {
                    continue;
                }
                const way = Math.hypot(dx, dz), turn = Math.atan2(dz, dx), lobes = 0.84 + 0.2 * Math.sin(turn * 3 + seed) + 0.12 * Math.sin(turn * 5 + seed * 1.7), r = way / (radius * lobes);
                if (r < 1) {
                    pit[i] -= depth * share * (1 - r ** 2.2) * (0.82 + 0.36 * ROUGH.at(dx + x, dz + z));
                    soot[i] = Math.max(soot[i], share * (0.45 - 0.35 * r));
                }
                else if (r < 1.5) {
                    pit[i] += depth * share * 0.5 * (1 - (r - 1) / 0.5) * between(0.25, 0.75, RIMS.at(dx + x, dz + z));
                }
            }
        }
    }
    /** What many holes in one place come to. */
    static limit(level: number): number {
        return level < 0 ? -DEEPEST_PIT * (1 - Math.exp(level / DEEPEST_PIT)) : Math.min(level, 32);
    }
}
/** How far beside the way through a cut a place is, 0 on it to 1. */
function vergeOf({ direction, column, edges }: Cut, x: number, z: number): number {
    return between(RUT + 50, RUT + 170, Math.abs((direction.x ? z : x) - (column + edges.length / 2) * TILE));
}
/** From a noise, which is near its middle most of the time, to a way aside of -1 to 1, which seldom is. */
const swing = (noise: number): number => Math.min(1, Math.max(-1, (noise - 0.5) * 2.9));
