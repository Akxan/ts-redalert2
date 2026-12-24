import type { GroundModel } from "../core/GroundModel";
import { Paving, Surface } from "../core/GroundModel";
import { Fluid, type TerrainSurface } from "../core/Terrain";
import type { VfxRandom } from "../core/VfxRandom";
import { findCoast } from "./crater/coast";
import { Digging } from "./crater/Digging";
import { fillUp } from "./crater/foothold";
import { Landslides } from "./crater/Landslides";
import { createOutline } from "./crater/outline";
import { PoolWaves } from "./crater/PoolWaves";
import { packDown } from "./crater/trench";
import type { GroundLook } from "./GroundLook";
import { getMud, LIP_CELLS, RUT_SOIL, sinkIn, squeezeOut, SOFT } from "./MudFlow";
import { look } from "./noticing";
import { BLOCK, BLOCK_CELLS, BLOCK_COUNT, BLOCK_OF, BLOCKS, notes, PIECES_OF, SHORTEST, turns, type CellBox } from "./PageWork";
import { stepBlocks } from "./stepBlocks";
import { getPuddleDepth, getPuddleLevel, type Climate } from "./TerrainFlow";
import { Bed, CELL, getTileBit, PAGE, PAGE_SIZE, PAGE_TILES, SIDES, STRIDE, TerrainPage, TILE_CELLS, type Side } from "./TerrainPage";
import { hollowNoise } from "./terrainNoise";
import { getPartKind, type TileParts } from "./TileParts";
const TILE = 256;
/** How much later ground on a slope gets soft: the water runs off. */
const SLOPE_FIRMNESS = 0.45;
/** Volume of `spill(…, 1)`: a pool of about 45 cells. */
const POOL = 22;
/** Height of the bumps in flat ground. */
const BUMPS = 9;
/** Match seconds by which a page that nobody sees may be late. */
const HIDDEN_DELAY = 4;
/** Match seconds until ground that wheels have pressed gets a step: more of them follow, and nothing runs there. */
const PRESS_PAUSE = 0.5;
/** Rank of the pages that one sees among all that wait for a step. */
const SEEN = 1e6;
/** What has run into another page counts, even if nobody can see it. */
const MOMENT = 1e-6;
/** Liquid that has to cross the edge of a page to open the next one. */
const SPILL = 0.8;
/** Work of a step that does not depend on the number of cells, in cells. */
const STEP_COST = 100;
/** Share of the usual work that hits, wheels and spills may use to bring the blocks below them up to date. */
const CATCH_UP = 0.5;
/** Cells of sliding earth per cell of the usual work. They cost less than flowing water. */
const SLIDE_WORK = 1.5;
/** Depth of a crater in a picture without depth, how much of what is deeper is left, and water that counts as such in any case. */
const FLAT_PIT = 10;
const FLAT_SCALE = 0.08;
const WET = 3;
/** Radii around a hit where walls may give way. */
const SLIDE_REACH = 2.2;
/** What clouds a pool per world unit by which somebody pushes its water aside, and how much further than the water moves. */
const SILT = 0.2;
const CLOUDS = 1.5;
/** How far the ice of a pool breaks below a heavy tank in one place. It drives over several until it has passed. */
const CRACKS = 0.17;
/** Water is as brown as it can be from here on, and ice breaks into floes that still carry. Only a hit does more. */
const MOST_STIRRED = 0.6;
/** World units of ice that carry a vehicle. */
const CARRYING = 2;
/** Heavy rain lets the walls around some place slip so many times per second. */
const SLIPS = 0.5;
const SLIP_REACH = 190;
/** One cell of every tile that a page touches. What stands on the map covers whole tiles. */
const PROBES = [0, 9, 25, 41, 57, STRIDE - 1].flatMap((row, _, places) => places.map((column) => column + row * STRIDE));
type Stamp = (page: TerrainPage, index: number, x: number, z: number) => void;
/** Height field with water, snow, blood and dirt, stored in pages where the ground was changed. */
export class TerrainGrid implements TerrainSurface {
    readonly pages = new Map<number, TerrainPage>();
    /** The same pages one after the other, and by place. */
    readonly list: TerrainPage[] = [];
    private places: (TerrainPage | undefined)[];
    readonly climate: Climate = { rain: 0, snowfall: 0, wetness: 0, snow: 0, mud: 0, frozen: false, heat: 0, parched: 0, gale: 0 };
    /** Match seconds. */
    time = 0;
    /** Set as soon as the pictures of the tiles are known: the map takes beaches, dirt and meadows for the same. */
    look?: GroundLook;
    /** The picture shows craters without depth, so what is in them stands close to the surface. */
    isFlat = false;
    /** Tells the picture about new and removed pages. */
    onPage?: (page: TerrainPage, exists: boolean) => void;
    /** Something has just torn a hole into the ground. */
    onBlast?: (x: number, z: number, radius: number) => void;
    readonly slides: Landslides;
    readonly waves = new PoolWaves(this);
    private digging: Digging;
    private parts?: TileParts;
    private freeSlots: number[] = [];
    private pagesWide: number;
    private pagesHigh: number;
    /** Number of the last change of the outermost cells of any page. */
    private changes = 0;
    /** Cells that may still be brought up to date before something new comes to them. */
    private spare = 0;
    /** What falls from the sky, and roughly how wet, white and muddy the land is. */
    private sky = 0;
    private land = 0;
    /** Part of a page that is worked on. */
    private box: CellBox = { left: 0, right: 0, top: 0, bottom: 0 };
    private groundVersion: number;
    constructor(private ground: GroundModel, private random: VfxRandom, readonly maxPages: number) {
        this.pagesWide = Math.ceil(ground.width / PAGE_TILES) + 1;
        this.pagesHigh = Math.ceil(ground.height / PAGE_TILES) + 1;
        this.places = new Array(this.pagesWide * this.pagesHigh).fill(undefined);
        this.groundVersion = ground.version;
        this.digging = new Digging(this, random);
        this.slides = new Landslides(this);
        for (let slot = maxPages - 1; slot >= 0; slot--) {
            this.freeSlots.push(slot);
        }
    }
    dig(x: number, z: number, radius: number, depth: number = radius / 3, isOld: boolean = false): void {
        const pool = this.waterAt(x, z);
        this.digging.dig(x, z, radius, depth);
        if (isOld) {
            this.slides.settle(x, z, radius * SLIDE_REACH);
            this.digging.age(x, z, radius);
            return;
        }
        this.onBlast?.(x, z, radius);
        this.slides.start(x, z, radius * SLIDE_REACH);
        if (pool > 1) {
            this.waves.push(x, z, radius, depth * 0.4);
        }
    }
    scorch(x: number, z: number, radius: number, strength: number): void {
        const outline = createOutline(this.random, 0.38);
        this.stamp(x, z, radius * 1.4, (page, i, cx, cz) => {
            if (page.bed[i] >= Bed.Drain) {
                return;
            }
            const r = Math.hypot(cx - x, cz - z) / (radius * outline(Math.atan2(cz - z, cx - x)));
            if (r < 1) {
                const heat = Math.min(1, strength * (1 - r * r) * this.random.range(0.75, 1.15));
                page.soot[i] = Math.max(page.soot[i], heat);
                page.cover[i] = Math.min(page.cover[i], 1 - heat);
                page.oil[i] *= 1 - heat;
                const melted = Math.min(page.fill[i], heat * 20);
                page.fill[i] -= melted;
                page.water[i] += melted * 0.45;
                page.blood[i] += (page.redSnow[i] + page.buried[i]) * heat;
                page.redSnow[i] *= 1 - heat;
                page.buried[i] *= 1 - heat;
            }
        });
    }
    spill(fluid: Fluid, x: number, z: number, amount: number): void {
        const cells: [Float32Array, number][] = [];
        this.stamp(x, z, CELL * 1.6, (page, i, cx, cz) => {
            if (page.bed[i] < Bed.Drain && Math.hypot(cx - x, cz - z) <= CELL * 1.6) {
                cells.push([fluid === Fluid.Blood ? page.blood : fluid === Fluid.Oil ? page.oil : page.water, i]);
                if (fluid === Fluid.Oil) {
                    page.cover[i] = Math.min(page.cover[i], 0.4);
                }
            }
        });
        const volume = (amount * POOL * (fluid === Fluid.Water ? 3 : 1)) / Math.max(1, cells.length);
        for (const [field, i] of cells) {
            field[i] += volume;
        }
    }
    press(x: number, z: number, dirX: number, dirZ: number, halfLength: number, halfWidth: number, strength: number): void {
        const { wetness, snow, frozen } = this.climate;
        const surface = this.surfaceAt(x, z);
        const reach = halfLength + halfWidth + CELL * (this.climate.mud ? LIP_CELLS : 1);
        const depth = surface === Surface.Snow ? 5 : surface === Surface.Sand ? 2.6 : surface === Surface.Hard ? 0 : 1 + 3.2 * wetness;
        const bare = surface === Surface.Snow || surface === Surface.Hard ? 0 : surface === Surface.Sand ? 0.16 : 0.2 + 0.46 * wetness;
        if (!depth && snow < 0.1) {
            return;
        }
        this.stamp(x, z, reach, (page, i, cx, cz) => {
            const dx = cx - x;
            const dz = cz - z;
            const along = (halfLength + CELL / 2 - Math.abs(dx * dirX + dz * dirZ)) / CELL;
            const across = (halfWidth + CELL / 2 - Math.abs(dz * dirX - dx * dirZ)) / CELL;
            if (along <= 0 || across <= -LIP_CELLS || page.bed[i] >= Bed.Drain) {
                return;
            }
            const mud = this.mudOf(page, i);
            if (across <= 0) {
                if (mud > SOFT) {
                    squeezeOut(page, i, mud, Math.min(1, along) * strength);
                }
                return;
            }
            const pressure = Math.min(1, along) * Math.min(1, across) * strength;
            const target = -(depth + 4 * snow * page.cover[i]) * pressure;
            // The first vehicle packs the snow, the next ones reach the ground.
            page.cover[i] = Math.min(page.cover[i], Math.max(0.25, page.cover[i] - 0.2 * pressure));
            if (frozen && page.water[i] > CARRYING) {
                return;
            }
            if (page.grit[i] > 0) {
                packDown(this, page, i, cx, cz, dirX, dirZ, dz * dirX - dx * dirZ, halfWidth, pressure);
            }
            else if (page.relief[i] > target) {
                page.relief[i] = Math.max(target, page.relief[i] + target * 0.7);
            }
            page.soil[i] = Math.max(page.soil[i], Math.min(RUT_SOIL, bare * pressure));
            // Crumbles below the wheels.
            page.crust[i] *= Math.max(0, 1 - 0.3 * pressure);
            if (mud > SOFT) {
                sinkIn(page, i, mud, pressure);
            }
        }, PRESS_PAUSE);
    }
    burden(x: number, z: number, radius: number, weight: number): void {
        if (this.iceAt(x, z) === 1) {
            this.churn(x, z, radius, CRACKS * weight);
        }
        else if (this.pageAt(x, z)?.dug) {
            this.slides.load(x, z, radius, weight);
        }
    }
    wade(x: number, z: number, radius: number, depth: number): void {
        const page = this.pageAt(x, z);
        if (page && this.sample(page, x, z, page.water) > 1) {
            this.waves.wade(x, z, radius, depth);
            this.churn(x, z, radius * CLOUDS, SILT * depth);
        }
    }
    /** Clouds the water around a place, or breaks the ice there. */
    private churn(x: number, z: number, radius: number, strength: number): void {
        this.stamp(x, z, radius, (page, i, cx, cz) => {
            const near = 1 - Math.hypot(cx - x, cz - z) / radius;
            if (near > 0 && page.water[i] > 1) {
                const uneven = 0.4 + 1.2 * hollowNoise(cx * 5, cz * 5);
                page.stir[i] = Math.max(page.stir[i], Math.min(MOST_STIRRED, page.stir[i] + strength * uneven * Math.min(1, near * 2)));
            }
        });
    }
    wipeBlood(): void {
        for (const page of this.pages.values()) {
            for (const field of [page.blood, page.stain, page.redSnow, page.buried]) {
                field.fill(0);
            }
            this.touch(page);
        }
    }
    /** Smooths the ground for a new building. */
    level(rx: number, ry: number): void {
        const x = (rx + 0.5) * TILE;
        const z = (ry + 0.5) * TILE;
        const page = this.pageAt(x, z);
        if (page) {
            const column = (rx % PAGE_TILES) * TILE_CELLS + 1;
            const row = (ry % PAGE_TILES) * TILE_CELLS + 1;
            for (let j = row; j < row + TILE_CELLS; j++) {
                for (let i = column; i < column + TILE_CELLS; i++) {
                    for (const field of page.fields) {
                        field[i + j * STRIDE] = field === page.cover ? 1 : 0;
                    }
                }
            }
            page.include(column, row, column + TILE_CELLS - 1, row + TILE_CELLS - 1);
        }
        fillUp(this, x, z);
    }
    /** Tells what the picture of every tile shows, and where. */
    setParts(parts: TileParts): void {
        this.parts = parts;
        for (const page of this.pages.values()) {
            this.readMap(page);
            this.touch(page);
        }
    }
    /** What the ground is made of at a place, also in the middle of a tile. */
    kindAt(x: number, z: number): Surface {
        const index = this.ground.indexAt(x, z);
        return this.parts && index >= 0 ? getPartKind(this.parts, index, x, z) ?? this.parts.kinds[index] : this.ground.surfaceAt(x, z);
    }
    /** Level of the earth itself, without snow and ice on it. */
    dugAt(x: number, z: number): number {
        const page = this.pageAt(x, z);
        return page ? this.sample(page, x, z, page.relief) : 0;
    }
    reliefAt(x: number, z: number): number {
        const page = this.pageAt(x, z);
        const ice = page && this.climate.frozen && !this.isCoast(page, x, z) ? this.sample(page, x, z, page.water) : 0;
        return page ? this.show(this.sample(page, x, z, page.relief) + this.sample(page, x, z, page.fill) + ice) : 0;
    }
    waterAt(x: number, z: number): number {
        const page = this.pageAt(x, z);
        const { frozen } = this.climate;
        if (frozen && !(page && this.isCoast(page, x, z))) {
            return 0;
        }
        const relief = page ? this.sample(page, x, z, page.relief) : 0;
        const puddle = frozen ? 0 : getPuddleDepth(getPuddleLevel(this.climate), this.hollowAt(x, z), relief);
        const water = page ? Math.max(this.sample(page, x, z, page.water), puddle) : puddle;
        return this.isFlat ? Math.max(Math.min(water, WET), this.show(relief + water) - this.show(relief)) : water;
    }
    iceAt(x: number, z: number): number {
        const page = this.climate.frozen ? this.pageAt(x, z) : undefined;
        return page && !this.isCoast(page, x, z) ? Math.min(1, this.sample(page, x, z, page.water) / CARRYING) : 0;
    }
    private isCoast(page: TerrainPage, x: number, z: number): boolean {
        return (page.coast & getTileBit(Math.floor(x / CELL) - page.px * PAGE + 1, Math.floor(z / CELL) - page.pz * PAGE + 1)) !== 0;
    }
    /** Level at which the picture shows something. */
    private show(level: number): number {
        return this.isFlat && level < -FLAT_PIT ? (level + FLAT_PIT) * FLAT_SCALE - FLAT_PIT : level;
    }
    mudAt(x: number, z: number): number {
        const page = this.pageAt(x, z);
        if (this.climate.frozen || (!this.climate.mud && !page)) {
            return 0;
        }
        return getMud(this.climate.mud, this.firmnessAt(x, z), page ? this.sample(page, x, z, page.soil) : 0, page ? this.sample(page, x, z, page.mire) : 0);
    }
    snowAt(x: number, z: number): number {
        const page = this.pageAt(x, z);
        const own = this.surfaceAt(x, z) === Surface.Snow ? 1 : this.climate.snow;
        return Math.min(1, own * (page ? this.sample(page, x, z, page.cover) : 1));
    }
    bloodAt(x: number, z: number): number {
        const page = this.pageAt(x, z);
        return page ? Math.min(1, this.sample(page, x, z, page.blood) + this.sample(page, x, z, page.redSnow) * 0.5) : 0;
    }
    soilAt(x: number, z: number): number {
        const page = this.pageAt(x, z);
        return page ? Math.min(1, this.sample(page, x, z, page.soil)) : 0;
    }
    /** What most of a tile is. */
    kindOf(index: number): Surface {
        return this.look ? this.look.kindOf(index) : this.ground.surfaceOf(index);
    }
    /** Whether a shell has torn up the ground, in contrast to wheels. */
    isDug(x: number, z: number): boolean {
        const page = this.pageAt(x, z);
        return page !== undefined && this.sample(page, x, z, page.soil) > 0.85;
    }
    /** Lets time pass. `budget` is the number of cells that may be worked on. */
    update(dt: number, budget: number, isVisible: (page: TerrainPage) => boolean): void {
        const { list } = this;
        this.time += dt;
        this.followMap();
        this.followWeather();
        for (const page of list) {
            page.moving = false;
        }
        if (list.length && this.climate.rain && !this.climate.frozen && this.random.chance(this.climate.rain * SLIPS * dt)) {
            this.slip(this.random.pick(list));
        }
        this.slides.update(dt, budget * SLIDE_WORK);
        this.waves.update(dt, isVisible);
        this.spare = budget * CATCH_UP;
        for (const page of list) {
            page.work.rank = page.work.next <= this.time ? this.getRank(page, isVisible) : 0;
        }
        for (let page = this.findNext(); page && budget > 0; page = this.findNext()) {
            page.work.rank = 0;
            budget -= STEP_COST + this.step(page);
        }
    }
    /** What one sees comes first, and then what has waited longest compared with how long it could. */
    private getRank(page: TerrainPage, isVisible: (page: TerrainPage) => boolean): number {
        const { work } = page;
        return isVisible(page) ? SEEN + work.urgencyAt(this.time) : this.time - work.next > HIDDEN_DELAY ? work.urgencyAt(this.time) / SEEN : 0;
    }
    private findNext(): TerrainPage | undefined {
        let next: TerrainPage | undefined;
        for (const page of this.list) {
            next = page.work.rank > (next?.work.rank ?? 0) ? page : next;
        }
        return next;
    }
    private followMap(): void {
        if (this.ground.version !== this.groundVersion) {
            this.groundVersion = this.ground.version;
            for (const page of this.pages.values()) {
                if (PROBES.some((i) => page.bed[i] !== this.getBed(page, i))) {
                    this.readBeds(page);
                    page.work.wake(this.time, this.climate.mud, false);
                }
            }
        }
    }
    /** Whatever rests or waits has to notice that the weather has changed. */
    private followWeather(): void {
        const { rain, snowfall, wetness, snow, mud, frozen } = this.climate;
        const sky = (rain > 0.01 ? 1 : 0) + (snowfall > 0.01 ? 2 : 0) + (frozen ? 4 : 0);
        const land = Math.round(wetness * 8) + 16 * Math.round(snow * 8) + 256 * Math.round(mud * 8);
        if (sky !== this.sky || land !== this.land) {
            for (const { work } of this.list) {
                // What has just begun to fall did not do so before.
                work.wake(this.time, mud, sky !== this.sky);
            }
            this.sky = sky;
            this.land = land;
        }
    }
    /** Soaked walls stand less steep than dry ones. */
    private slip(page: TerrainPage): void {
        const { random } = this;
        if (page.dug) {
            this.slides.start(page.px * PAGE_SIZE + random.range(page.left, page.right) * CELL, page.pz * PAGE_SIZE + random.range(page.top, page.bottom) * CELL, SLIP_REACH);
        }
    }
    /** Lets all pages look at what the weather does to them, now. */
    wake(): void {
        for (const { work } of this.list) {
            work.wake(this.time, this.climate.mud, false);
        }
    }
    /** Gives the blocks of a page a step whose turn it is. Returns how much work that was, in cells. */
    step(page: TerrainPage): number {
        const cells = this.stepBlocks(page, page.work.choose(this.time));
        if (page.isUntouched) {
            this.remove(page);
        }
        return cells;
    }
    /** @param count Number of the blocks in `turns` */
    private stepBlocks(page: TerrainPage, count: number): number {
        this.pullBorder(page, count);
        const cells = stepBlocks(page, count, this.time, this.climate);
        if (notes.arrived[BLOCK_COUNT]) {
            this.pushBorder(page);
        }
        for (let b = 0; b < BLOCK_COUNT; b++) {
            if (notes.moved[b]) {
                this.passOn(page, b);
            }
        }
        return cells;
    }
    /** Notes that the cells of a block have changed, for the neighbour who looks at them. */
    private passOn(page: TerrainPage, block: number): void {
        const pieces = PIECES_OF[block];
        for (let k = 0; k < pieces.length; k++) {
            page.work.edges[pieces[k]] = ++this.changes;
        }
    }
    /** Copies the cells on the other side of the border next to the blocks in `turns` where they have changed, so that liquids find their way. */
    pullBorder(page: TerrainPage, count: number): void {
        const { work, shared } = page;
        for (let k = 0; k < count; k++) {
            const pieces = PIECES_OF[turns[k]];
            for (let n = 0; n < pieces.length; n++) {
                const piece = pieces[n];
                const side = SIDES[piece >> 3];
                const other = this.neighbour(page, side);
                const change = other ? other.work.edges[piece ^ BLOCKS] : 0;
                if (change === work.copied[piece]) {
                    continue;
                }
                work.copied[piece] = change;
                const first = side.start + (piece & 7) * BLOCK * side.step;
                for (let f = 0; f < shared.length; f++) {
                    const field = shared[f];
                    const source = other?.shared[f];
                    for (let i = first; i < first + BLOCK * side.step; i += side.step) {
                        field[i] = source ? source[i + side.shift] : 0;
                    }
                }
            }
        }
    }
    neighbour(page: TerrainPage, side: Side): TerrainPage | undefined {
        return this.pageOf(page.px + side.dx, page.pz + side.dz);
    }
    isInside(page: TerrainPage, x: number, z: number): boolean {
        return Math.floor(x / PAGE_SIZE) === page.px && Math.floor(z / PAGE_SIZE) === page.pz;
    }
    /** Height of the map without craters. */
    heightAt(x: number, z: number): number {
        return this.ground.mapY(x, z);
    }
    /** Pages that can still be opened without giving up another one. */
    get freePages(): number {
        return this.freeSlots.length;
    }
    pageAt(x: number, z: number): TerrainPage | undefined {
        return this.pageOf(Math.floor(x / PAGE_SIZE), Math.floor(z / PAGE_SIZE));
    }
    private pageOf(px: number, pz: number): TerrainPage | undefined {
        return px >= 0 && pz >= 0 && px < this.pagesWide && pz < this.pagesHigh ? this.places[px + pz * this.pagesWide] : undefined;
    }
    private surfaceAt(x: number, z: number): Surface {
        const index = this.ground.indexAt(x, z);
        return index < 0 ? Surface.Soil : this.kindOf(index);
    }
    /** Puddle level at which water starts to stand at a place. The shader computes the same. */
    private hollowAt(x: number, z: number, noise: number = hollowNoise(x, z)): number {
        const index = this.ground.indexAt(x, z);
        const share = index < 0 || this.ground.isRamp(index) ? 0 : getPuddleShare(this.kindOf(index));
        return share ? noise / share : Infinity;
    }
    /** See `TerrainPage.firmness`. The shader computes the same. */
    private firmnessAt(x: number, z: number, noise: number = hollowNoise(x, z)): number {
        const index = this.ground.indexAt(x, z);
        const surface = index < 0 ? Surface.Rock : this.kindOf(index);
        return surface === Surface.Soil || surface === Surface.Grass || surface === Surface.Snow
            ? 0.8 * noise + (this.ground.isRamp(index) ? SLOPE_FIRMNESS : 0) : Infinity;
    }
    /** How soaked a cell is, see `getMud`. */
    mudOf({ firmness, soil, mire }: TerrainPage, i: number): number {
        const { mud, frozen } = this.climate;
        return frozen ? 0 : getMud(mud, firmness[i], soil[i], mire[i]);
    }
    private key(px: number, pz: number): number {
        return px < 0 || pz < 0 || px >= this.pagesWide || pz >= this.pagesHigh ? -1 : px + pz * this.pagesWide;
    }
    /** Calls `stamp` for all cells around a place and creates missing pages. @param pause Match seconds until dry ground there gets a step */
    stamp(x: number, z: number, reach: number, stamp: Stamp, pause: number = SHORTEST): void {
        this.followMap();
        const x0 = Math.floor((x - reach) / CELL);
        const x1 = Math.floor((x + reach) / CELL);
        const z0 = Math.floor((z - reach) / CELL);
        const z1 = Math.floor((z + reach) / CELL);
        const lastX = Math.min(this.pagesWide - 1, Math.floor(x1 / PAGE));
        const lastZ = Math.min(this.pagesHigh - 1, Math.floor(z1 / PAGE));
        // Limited to the map, so that a wrong place (even an endless one) costs nothing.
        for (let pz = Math.max(0, Math.floor(z0 / PAGE)); pz <= lastZ; pz++) {
            for (let px = Math.max(0, Math.floor(x0 / PAGE)); px <= lastX; px++) {
                const page = this.open(px, pz);
                if (!page) {
                    continue;
                }
                const left = px * PAGE;
                const top = pz * PAGE;
                const c0 = Math.max(x0, left);
                const c1 = Math.min(x1, left + PAGE - 1);
                const r0 = Math.max(z0, top);
                const r1 = Math.min(z1, top + PAGE - 1);
                const { box } = this;
                box.left = c0 - left + 1;
                box.right = c1 - left + 1;
                box.top = r0 - top + 1;
                box.bottom = r1 - top + 1;
                this.catchUp(page, box);
                for (let row = r0; row <= r1; row++) {
                    for (let column = c0; column <= c1; column++) {
                        stamp(page, column - left + 1 + (row - top + 1) * STRIDE, (column + 0.5) * CELL, (row + 0.5) * CELL);
                    }
                }
                page.include(box.left, box.top, box.right, box.bottom);
                this.touch(page, box, pause);
            }
        }
    }
    /** What lies in a box has to go through what it has waited for before something new comes to it. */
    private catchUp(page: TerrainPage, box: CellBox): void {
        const { work } = page;
        const count = work.chooseBehind(box, this.time);
        if (count * BLOCK_CELLS > this.spare) {
            work.skip(count, this.time, this.climate.mud);
        }
        else if (count) {
            this.spare -= STEP_COST + this.stepBlocks(page, count);
        }
    }
    /** Something outside of the steps changed a page, or a part of it. @param pause Match seconds until dry ground there gets a step */
    touch(page: TerrainPage, box: CellBox = page, pause: number = SHORTEST): void {
        page.touchedAt = this.time;
        page.work.disturb(box, this.time, this.climate.mud, pause);
        page.work.mark(box);
        if (box.left > 1 && box.top > 1 && box.right < PAGE && box.bottom < PAGE) {
            return;
        }
        const last = (box.right - 1) >> 3;
        for (let row = (box.top - 1) >> 3; row <= (box.bottom - 1) >> 3; row++) {
            for (let b = ((box.left - 1) >> 3) + row * BLOCKS; b <= last + row * BLOCKS; b++) {
                this.passOn(page, b);
            }
        }
    }
    /** The page at these page coordinates, a new one if there is room. */
    private open(px: number, pz: number): TerrainPage | undefined {
        const key = this.key(px, pz);
        const known = this.pages.get(key);
        if (known || key < 0 || !this.hasGround(px, pz)) {
            return known;
        }
        const slot = this.freeSlots.pop() ?? this.reuseSlot();
        if (slot === undefined) {
            return undefined;
        }
        const page = new TerrainPage(px, pz);
        page.slot = slot;
        page.touchedAt = this.time;
        this.readMap(page);
        this.pages.set(key, page);
        this.list.push(page);
        this.places[key] = page;
        this.onPage?.(page, true);
        return page;
    }
    private hasGround(px: number, pz: number): boolean {
        for (let ry = pz * PAGE_TILES; ry < (pz + 1) * PAGE_TILES; ry++) {
            for (let rx = px * PAGE_TILES; rx < (px + 1) * PAGE_TILES; rx++) {
                if (this.ground.indexAt(rx * TILE, ry * TILE) >= 0) {
                    return true;
                }
            }
        }
        return false;
    }
    /** Gives up the page that was left alone for longest. Craters count more than tracks. */
    private reuseSlot(): number | undefined {
        let oldest: TerrainPage | undefined;
        let lowest = Infinity;
        for (const page of this.pages.values()) {
            const value = page.touchedAt + (page.dug ? 600 : 0);
            if (value < lowest) {
                lowest = value;
                oldest = page;
            }
        }
        if (oldest) {
            this.remove(oldest);
        }
        return this.freeSlots.pop();
    }
    private remove(page: TerrainPage): void {
        const key = this.key(page.px, page.pz);
        this.pages.delete(key);
        this.list.splice(this.list.indexOf(page), 1);
        this.places[key] = undefined;
        this.freeSlots.push(page.slot);
        this.onPage?.(page, false);
    }
    private readMap(page: TerrainPage): void {
        for (let i = 0; i < page.base.length; i++) {
            const x = page.px * PAGE_SIZE + ((i % STRIDE) - 0.5) * CELL;
            const z = page.pz * PAGE_SIZE + (Math.floor(i / STRIDE) - 0.5) * CELL;
            const noise = hollowNoise(x, z);
            page.base[i] = this.ground.mapY(x, z) + BUMPS * noise;
            page.hollow[i] = this.hollowAt(x, z, noise);
            page.firmness[i] = this.firmnessAt(x, z, noise);
        }
        page.coast = findCoast(page.px, page.pz, (x, z) => this.kindAt(x, z));
        this.readBeds(page);
    }
    private readBeds(page: TerrainPage): void {
        for (let i = 0; i < page.bed.length; i++) {
            page.bed[i] = this.getBed(page, i);
        }
        page.isSnowy = page.bed.includes(Bed.Snowy);
    }
    private getBed(page: TerrainPage, i: number): Bed {
        const x = page.px * PAGE_SIZE + ((i % STRIDE) - 0.5) * CELL;
        const z = page.pz * PAGE_SIZE + (Math.floor(i / STRIDE) - 0.5) * CELL;
        const index = this.ground.indexAt(x, z);
        if (index < 0 || this.ground.pavingOf(index) === Paving.LowBridge) {
            return Bed.Drain;
        }
        const kind = this.kindAt(x, z);
        // A picture may show stones in a meadow as well. Only cliffs stay as they are.
        const surface = kind === Surface.Rock ? this.ground.surfaceOf(index) : kind;
        switch (surface) {
            case Surface.Water:
                return Bed.Lake;
            case Surface.Rock:
                return Bed.Drain;
            default:
                return this.ground.hasRoof(x, z) ? Bed.Built
                    : surface === Surface.Hard ? Bed.Hard : surface === Surface.Snow ? Bed.Snowy : Bed.Open;
        }
    }
    /** What flowed over the edge belongs to the neighbour. */
    private pushBorder(page: TerrainPage): void {
        for (let s = 0; s < 4; s++) {
            const { dx, dz } = SIDES[s];
            let other = this.neighbour(page, SIDES[s]);
            if (!other) {
                let spilled = 0;
                for (let n = 0; n < BLOCKS; n++) {
                    spilled += notes.stepped[getOutermost(s, n)] ? sumPiece(page, SIDES[s], n) : 0;
                }
                other = spilled > SPILL ? this.open(page.px + dx, page.pz + dz) : undefined;
            }
            for (let n = 0; n < BLOCKS; n++) {
                // Only next to a block that had its turn the border is up to date.
                if (notes.stepped[getOutermost(s, n)]) {
                    this.pushPiece(page, other, SIDES[s], n);
                }
            }
        }
    }
    private pushPiece({ fluids }: TerrainPage, other: TerrainPage | undefined, { dx, dz, start, step, shift }: Side, piece: number): void {
        const first = start + piece * BLOCK * step;
        const water = other?.water;
        let most = 0;
        for (let f = 0; f < fluids.length; f++) {
            const fluid = fluids[f];
            const target = other?.fluids[f];
            for (let i = first; i < first + BLOCK * step; i += step) {
                const amount = fluid[i];
                if (target && water) {
                    if (amount !== target[i + shift]) {
                        most = Math.max(most, MOMENT, Math.abs(look(f, amount, water[i + shift]) - look(f, target[i + shift], water[i + shift])));
                        target[i + shift] = amount;
                    }
                }
                else if (amount) {
                    // Not worth a new page yet, so it stays where it came from.
                    fluid[i - dx - dz * STRIDE] += amount;
                    fluid[i] = 0;
                }
            }
        }
        if (other && most) {
            const block = BLOCK_OF[first + shift];
            other.work.receive(block, most, this.time, this.climate.mud);
            other.fit();
            this.passOn(other, block);
        }
    }
    /** Interpolates between cell centres, like the texture unit does. */
    private sample(page: TerrainPage, x: number, z: number, field: Float32Array): number {
        const u = x / CELL - page.px * PAGE + 0.5;
        const v = z / CELL - page.pz * PAGE + 0.5;
        const column = Math.floor(u);
        const row = Math.floor(v);
        const fx = u - column;
        const fy = v - row;
        const i = column + row * STRIDE;
        if (column < 1 || row < 1 || column >= PAGE || row >= PAGE) {
            const f = page.fields.indexOf(field);
            return (this.cellAt(page, i, f) * (1 - fx) + this.cellAt(page, i + 1, f) * fx) * (1 - fy) +
                (this.cellAt(page, i + STRIDE, f) * (1 - fx) + this.cellAt(page, i + STRIDE + 1, f) * fx) * fy;
        }
        return (field[i] * (1 - fx) + field[i + 1] * fx) * (1 - fy) + (field[i + STRIDE] * (1 - fx) + field[i + STRIDE + 1] * fx) * fy;
    }
    /** A cell of a page or, beyond its sides, of the next one. @param f Number of the field */
    private cellAt(page: TerrainPage, i: number, f: number): number {
        const dx = i % STRIDE < 1 ? -1 : i % STRIDE > PAGE ? 1 : 0;
        const dz = i < STRIDE ? -1 : i >= STRIDE * (PAGE + 1) ? 1 : 0;
        const other = dx || dz ? this.pageOf(page.px + dx, page.pz + dz) : page;
        return other ? other.fields[f][i - (dx + dz * STRIDE) * PAGE] : page.fields[f] === page.cover ? 1 : 0;
    }
}
/** The block next to a piece of a side. */
function getOutermost(side: number, piece: number): number {
    return side < 2 ? piece * BLOCKS + (side ? BLOCKS - 1 : 0) : piece + (side > 2 ? BLOCK_COUNT - BLOCKS : 0);
}
/** Liquid that has run over a piece of a side of a page. */
function sumPiece({ fluids }: TerrainPage, { start, step }: Side, piece: number): number {
    let sum = 0;
    for (const fluid of fluids) {
        for (let k = 0, i = start + piece * BLOCK * step; k < BLOCK; k++, i += step) {
            sum += fluid[i];
        }
    }
    return sum;
}
/** How easily puddles form on flat ground of a kind, 0 to 1. */
export function getPuddleShare(surface: Surface): number {
    return surface === Surface.Hard ? 1 : surface === Surface.Soil ? 1 : surface === Surface.Grass ? 0.7 : 0;
}
