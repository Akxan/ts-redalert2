import { blownWater } from "../air/wet/BlownWater";
import type { Texture } from "three";
import { Loose } from "@/game/breach/GroundPlan";
import type { GroundModel } from "../core/GroundModel";
import { Paving, Surface } from "../core/GroundModel";
import { Demise, Fluid, type Furrow, type TerrainSurface } from "../core/Terrain";
import type { VfxRandom } from "../core/VfxRandom";
import type { RoadBed } from "../breach/road/RoadBed";
import { findCoast } from "./crater/coast";
import { Digging } from "./crater/Digging";
import { fillUp } from "./crater/foothold";
import { Landslides } from "./crater/Landslides";
import { createOutline } from "./crater/outline";
import { stepPits } from "./crater/pitFlow";
import { PoolWaves } from "./crater/PoolWaves";
import { RecentHits } from "./crater/RecentHits";
import { packDown } from "./crater/trench";
import type { GroundLook } from "./GroundLook";
import { getMud, getRoots, LIP_CELLS, RUT_SOIL, sinkIn, squeezeOut, SOFT } from "./MudFlow";
import { landPoison } from "./paint/LandPoison";
import { PageMemory } from "./PageMemory";
import { getPuddleDepth, getPuddleLevel, PUDDLE_DEPTH, stepPage, type Climate } from "./TerrainFlow";
import { Bed, CELL, getTileBit, PAGE, PAGE_SIZE, PAGE_TILES, reachesSide, SIDES, STRIDE, TerrainPage, TILE_CELLS, type Side } from "./TerrainPage";
import { hollowNoise } from "./terrainNoise";
import { getPartKind, type TileParts } from "./TileParts";
import { TurfMap } from "./turf/TurfMap";
import { OLD_SCAR, ROOTED, ROOTS, TORN_BESIDE, WEAR, WEAR_IN_MUD } from "./turf/turfRules";
const TILE = 256;
/** How much later ground on a slope gets soft: the water runs off. */
const SLOPE_FIRMNESS = 0.45;
/** Volume of `spill(…, 1)`: a pool of about 45 cells. */
const POOL = 22;
/** Height of the bumps in flat ground. */
const BUMPS = 9;
/** Match seconds between two steps of a page where liquids run, and of one that only dries and fades. */
const FLOW_SECONDS = 0.16;
const FADE_SECONDS = 1.4;
/** The same where only soot and bare earth are left. Nobody sees what fades in this time. */
const CALM_SECONDS = 5;
/** Seconds after which the turf hears again that water stands in a hole. */
const SOAKED_SECONDS = 4;
/** Liquid that has to cross the edge of a page to open the next one. */
const SPILL = 0.8;
/** Sum over the outermost cells of a side that has to change before the neighbour is drawn again. */
const SEAM = 0.4;
/** Work of a step that does not depend on the number of cells, in cells. */
const STEP_COST = 250;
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
/** Share of the soot of a fire that stays on broken rock. */
const SOOT_ON_ROCK = 0.45;
/** Blood and oil that are worth to be carried on. */
const TRACE = 0.01;
/** How far the ice of a pool breaks below a heavy tank in one place. It drives over several until it has passed. */
const CRACKS = 0.17;
/** Water is as brown as it can be from here on, and ice breaks into floes that still carry. Only a hit does more. */
const MOST_STIRRED = 0.6;
/** Ground with so much soot stays as it is below a new building. */
const BURNT = 0.35;
/** World units of ice that carry a vehicle. */
const CARRYING = 2;
/** Heavy rain lets the walls around some place slip so many times per second. */
const SLIPS = 0.5;
const SLIP_REACH = 190;
/** Radii of a crater up to which its dirt buries the grass. */
const DIRT_REACH = 2.9;
/** The strongest press of a track that counts for the grass below it. */
const MOST_WEARING = 2.8;
/** Seconds by which a page counts as younger when one has to be given up, because of its craters and because it is in view. */
const CRATER_WORTH = 3600;
const SEEN_WORTH = 1e6;
/** Milliseconds per frame for pages that come back into view. One of them always does. */
const RECALL_BUDGET = 3;
/** One cell of every tile that a page touches. What stands on the map covers whole tiles. */
const PROBES = [0, 9, 25, 41, 57, STRIDE - 1].flatMap((row, _, places) => places.map((column) => column + row * STRIDE));
type Stamp = (page: TerrainPage, index: number, x: number, z: number) => void;
/** Height field with water, snow, blood and dirt, stored in pages where the ground was changed. */
export class TerrainGrid implements TerrainSurface {
    readonly pages = new Map<number, TerrainPage>();
    readonly climate: Climate = { rain: 0, snowfall: 0, wetness: 0, snow: 0, mud: 0, frozen: false, heat: 0, parched: 0, gale: 0 };
    /** Match seconds. */
    time = 0;
    /** Set as soon as the pictures of the tiles are known: the map takes beaches, dirt and meadows for the same. */
    look?: GroundLook;
    /** Ground that shells have broken out of the rock. It keeps its craters when it moves. */
    road?: RoadBed;
    /** The picture shows craters without depth, so what is in them stands close to the surface. */
    isFlat = false;
    /** Tells the picture about new and removed pages. */
    onPage?: (page: TerrainPage, exists: boolean) => void;
    /** Craters of all pages that there is no room for. */
    readonly memory = new PageMemory();
    /** Whether a page is on the screen or close to it. */
    isNear: (px: number, pz: number) => boolean = () => false;
    readonly slides: Landslides;
    readonly waves = new PoolWaves(this);
    /** What is left of the grass. */
    readonly turf: TurfMap;
    /** Where explosions have changed the ground lately. */
    readonly hits = new RecentHits();
    private digging: Digging;
    private parts?: TileParts;
    private freeSlots: number[] = [];
    private pagesWide: number;
    private pagesHigh: number;
    private cursor = 0;
    private groundVersion: number;
    private recent?: TerrainPage;
    constructor(private ground: GroundModel, private random: VfxRandom, readonly maxPages: number) {
        this.pagesWide = Math.ceil(ground.width / PAGE_TILES) + 1;
        this.pagesHigh = Math.ceil(ground.height / PAGE_TILES) + 1;
        this.groundVersion = ground.version;
        this.digging = new Digging(this, random);
        this.slides = new Landslides(this);
        this.turf = new TurfMap(ground);
        for (let slot = maxPages - 1; slot >= 0; slot--) {
            this.freeSlots.push(slot);
        }
    }
    dig(x: number, z: number, radius: number, depth: number = radius / 3, isOld: boolean = false, furrow?: Furrow): void {
        const pool = this.waterAt(x, z);
        ({ x, z, radius, depth } = this.road?.strike(x, z, radius, depth) ?? { x, z, radius, depth });
        this.hits.note(x, z, this.time);
        this.digging.dig(x, z, radius, depth, furrow);
        this.road?.crush(x, z, radius);
        if (isOld) {
            this.slides.settle(x, z, radius * SLIDE_REACH);
            this.digging.age(x, z, radius);
            this.turf.follow(x, z, radius * DIRT_REACH, this.findPage, OLD_SCAR);
            return;
        }
        this.turf.follow(x, z, radius * DIRT_REACH, this.findPage);
        this.slides.start(x, z, radius * SLIDE_REACH);
        if (pool > 1) {
            this.waves.push(x, z, radius, depth * 0.4);
        }
    }
    cool(x: number, z: number, radius: number): void {
        this.digging.cool(x, z, radius);
    }
    scorch(x: number, z: number, radius: number, strength: number): void {
        const outline = createOutline(this.random, 0.38);
        this.hits.note(x, z, this.time);
        const heatAt = (dx: number, dz: number) => strength * (1 - (dx * dx + dz * dz) / (radius * outline(Math.atan2(dz, dx))) ** 2);
        this.stamp(x, z, radius * 1.4, (page, i, cx, cz) => {
            if (page.bed[i] >= Bed.Drain) {
                return;
            }
            const burnt = heatAt(cx - x, cz - z);
            if (burnt > 0) {
                const heat = Math.min(1, burnt * this.random.range(0.75, 1.15));
                page.burnt = true;
                // Nothing burns on broken rock.
                page.soot[i] = Math.max(page.soot[i], heat * (page.rubble && page.rubble[i] > 0 ? SOOT_ON_ROCK : 1));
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
        this.turf.burn(x, z, radius, strength, heatAt);
    }
    killTurf(x: number, z: number, radius: number, strength: number, demise: Demise = Demise.Torn): void {
        this.turf.kill(x, z, radius, strength, demise);
    }
    wearTurf(x: number, z: number, dirX: number, dirZ: number, halfLength: number, halfWidth: number, cost: number): void {
        this.turf.wear(x, z, dirX, dirZ, halfLength, halfWidth, cost);
    }
    turfAt(x: number, z: number): number {
        // On land that radiation has killed nothing lives, whatever has come up there before.
        return (1 - this.turf.bareAt(x, z)) * (1 - landPoison.deadAt(x, z));
    }
    get turfPicture(): Texture {
        return this.turf.texture;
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
        if (fluid !== Fluid.Water) {
            this.turf.wake(x, z, TILE);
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
        if (surface !== Surface.Hard && !(frozen && snow > 0.5)) {
            // Below a blanket of snow the grass is spared.
            this.turf.wear(x, z, dirX, dirZ, halfLength, halfWidth + TORN_BESIDE, WEAR * Math.min(MOST_WEARING, strength) * (1 + WEAR_IN_MUD * this.mudAt(x, z)) * (1 - 0.8 * snow));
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
            // Roots hold the earth as long as they live.
            const held = page.meadow[i] ? ROOTED + (1 - ROOTED) * this.turf.bareOf(page, i) : 1;
            page.soil[i] = Math.max(page.soil[i], Math.min(RUT_SOIL, bare * pressure * held));
            // Crumbles below the wheels.
            page.crust[i] *= Math.max(0, 1 - 0.3 * pressure);
            if (mud > SOFT) {
                sinkIn(page, i, mud, pressure);
            }
        });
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
        if (page && sample(page, x, z, page.water) > 1) {
            this.waves.wade(x, z, radius, depth);
            this.churn(x, z, radius * CLOUDS, SILT * depth);
        }
    }
    drift(x: number, z: number, wayX: number, wayZ: number, share: number): void {
        const from = this.pageAt(x, z);
        const at = from ? Math.floor(x / CELL) - from.px * PAGE + 1 + (Math.floor(z / CELL) - from.pz * PAGE + 1) * STRIDE : 0;
        const blood = from ? from.blood[at] * share : 0, oil = from ? from.oil[at] * share : 0;
        if (!from || blood + oil < TRACE) {
            return;
        }
        this.stamp(x + wayX, z + wayZ, 0, (page, i) => {
            if (page.bed[i] < Bed.Drain) {
                from.blood[at] -= blood;
                from.oil[at] -= oil;
                page.blood[i] += blood;
                page.oil[i] += oil;
            }
        });
        this.touch(from);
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
        const { blood, stain, redSnow, buried, fields } = new TerrainPage(0, 0);
        this.memory.wipe([blood, stain, redSnow, buried].map((field) => fields.indexOf(field)));
    }
    /** Smooths the ground for a new building. */
    level(rx: number, ry: number): void {
        const x = (rx + 0.5) * TILE;
        const z = (ry + 0.5) * TILE;
        const px = Math.floor(rx / PAGE_TILES), pz = Math.floor(ry / PAGE_TILES);
        const page = this.pageAt(x, z) ?? (this.memory.has(this.key(px, pz)) ? this.open(px, pz) : undefined);
        if (page) {
            const column = (rx % PAGE_TILES) * TILE_CELLS + 1;
            const row = (ry % PAGE_TILES) * TILE_CELLS + 1;
            // Its outline must not show on black earth when the building is gone one day.
            const { soot, soil, grit, cover } = page, colors = [soot, soil, grit, cover];
            for (let j = row; j < row + TILE_CELLS; j++) {
                for (let i = column; i < column + TILE_CELLS; i++) {
                    const k = i + j * STRIDE, isBurnt = soot[k] > BURNT;
                    for (const field of page.fields) {
                        if (!isBurnt || !colors.includes(field)) {
                            field[k] = field === cover ? 1 : 0;
                        }
                    }
                }
            }
            page.include(column, row, column + TILE_CELLS - 1, row + TILE_CELLS - 1);
        }
        this.road?.level(rx, ry);
        fillUp(this, x, z);
    }
    /** All that has happened to a tile, for `blendTile()`. Undefined if that is nothing. */
    readTile(rx: number, ry: number): Float32Array | undefined {
        const page = this.pageAt((rx + 0.5) * TILE, (ry + 0.5) * TILE);
        if (!page) {
            return undefined;
        }
        const from = (rx % PAGE_TILES) * TILE_CELLS + 1, values = new Float32Array(page.fields.length * TILE_CELLS * TILE_CELLS);
        page.fields.forEach((field, k) => {
            for (let j = 0; j < TILE_CELLS; j++) {
                const at = from + ((ry % PAGE_TILES) * TILE_CELLS + 1 + j) * STRIDE;
                values.set(field.subarray(at, at + TILE_CELLS), (k * TILE_CELLS + j) * TILE_CELLS);
            }
        });
        return values;
    }
    /** Lets a tile go a share of the way to what was read of it at another time, 1 = all of it. */
    blendTile(rx: number, ry: number, values: Float32Array, share: number): void {
        const page = this.pageAt((rx + 0.5) * TILE, (ry + 0.5) * TILE);
        if (!page) {
            return;
        }
        const column = (rx % PAGE_TILES) * TILE_CELLS + 1, row = (ry % PAGE_TILES) * TILE_CELLS + 1;
        let next = 0;
        for (const field of page.fields) {
            for (let j = row; j < row + TILE_CELLS; j++) {
                for (let at = column + j * STRIDE; at < column + TILE_CELLS + j * STRIDE; at++) {
                    field[at] += (values[next++] - field[at]) * share;
                }
            }
        }
        page.include(column, row, column + TILE_CELLS - 1, row + TILE_CELLS - 1);
        this.touch(page);
    }
    /** The ground of these cells has moved. What lay on it is gone where it has broken, and the pages copy the map again. */
    reshape(cells: readonly number[]): void {
        const { ground } = this, touched = new Set<TerrainPage>();
        for (const index of cells) {
            const rx = index % ground.width, ry = Math.floor(index / ground.width);
            // The floor of loose ground is on its way already, see `RoadBed`.
            if (ground.looseOf(index) && !this.road) {
                this.level(rx, ry);
            }
            // A page also holds the outermost cells of its neighbours.
            for (let pz = Math.floor((ry * TILE - CELL) / PAGE_SIZE); pz * PAGE_SIZE < (ry + 1) * TILE + CELL; pz++) {
                for (let px = Math.floor((rx * TILE - CELL) / PAGE_SIZE); px * PAGE_SIZE < (rx + 1) * TILE + CELL; px++) {
                    const page = this.pages.get(this.key(px, pz));
                    if (page) {
                        const column = (rx - px * PAGE_TILES) * TILE_CELLS + 1, row = (ry - pz * PAGE_TILES) * TILE_CELLS + 1;
                        this.readMap(page, column, row, column + TILE_CELLS - 1, row + TILE_CELLS - 1);
                        touched.add(page);
                    }
                }
            }
        }
        touched.forEach((page) => {
            // Rubble in the water is land, and where it has gone the sea is back.
            this.findCoast(page);
            this.touch(page);
        });
    }
    /** Tells what the picture of every tile shows, and where. */
    setParts(parts: TileParts): void {
        this.parts = parts;
        for (const page of this.pages.values()) {
            this.readMap(page);
            this.findCoast(page);
            page.dirty = true;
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
        return page ? sample(page, x, z, page.relief) : 0;
    }
    reliefAt(x: number, z: number): number {
        const page = this.pageAt(x, z);
        const ice = page && this.climate.frozen && !this.isCoast(page, x, z) ? sample(page, x, z, page.water) : 0;
        return page ? this.show(sample(page, x, z, page.relief) + sample(page, x, z, page.fill) + ice) : 0;
    }
    waterAt(x: number, z: number): number {
        const page = this.pageAt(x, z);
        const { frozen } = this.climate;
        if (frozen && !(page && this.isCoast(page, x, z))) {
            return 0;
        }
        const relief = page ? sample(page, x, z, page.relief) : 0;
        // Wind has driven some of it away, or here.
        const blown = blownWater.levelAt(x, z);
        const puddle = frozen ? 0 : getPuddleDepth(getPuddleLevel(this.climate) + blown, this.hollowAt(x, z), relief);
        const water = page ? Math.max(sample(page, x, z, page.water) + Math.min(0, blown) * PUDDLE_DEPTH, puddle) : puddle;
        return this.isFlat ? Math.max(Math.min(water, WET), this.show(relief + water) - this.show(relief)) : water;
    }
    iceAt(x: number, z: number): number {
        const page = this.climate.frozen ? this.pageAt(x, z) : undefined;
        return page && !this.isCoast(page, x, z) ? Math.min(1, sample(page, x, z, page.water) / CARRYING) : 0;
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
        const { mud } = this.climate, firmness = this.firmnessAt(x, z), soil = page ? sample(page, x, z, page.soil) : 0, mire = page ? sample(page, x, z, page.mire) : 0;
        return getMud(mud, firmness, soil, mire) && getMud(mud, firmness + this.rootsAt(x, z), soil, mire);
    }
    snowAt(x: number, z: number): number {
        const page = this.pageAt(x, z);
        const own = this.surfaceAt(x, z) === Surface.Snow ? 1 : this.climate.snow;
        return Math.min(1, own * (page ? sample(page, x, z, page.cover) : 1));
    }
    bloodAt(x: number, z: number): number {
        const page = this.pageAt(x, z);
        return page ? Math.min(1, sample(page, x, z, page.blood) + sample(page, x, z, page.redSnow) * 0.5) : 0;
    }
    soilAt(x: number, z: number): number {
        const page = this.pageAt(x, z);
        return page ? Math.min(1, sample(page, x, z, page.soil)) : 0;
    }
    sootAt(x: number, z: number): number {
        const page = this.pageAt(x, z);
        return page ? Math.min(1, sample(page, x, z, page.soot)) : 0;
    }
    /** What most of a tile is. */
    kindOf(index: number): Surface {
        return this.parts && this.ground.looseOf(index) ? this.parts.kinds[index] : this.look ? this.look.kindOf(index) : this.ground.surfaceOf(index);
    }
    /** Whether a shell has torn up the ground, in contrast to wheels. */
    isDug(x: number, z: number): boolean {
        const page = this.pageAt(x, z);
        return page !== undefined && sample(page, x, z, page.soil) > 0.85;
    }
    /** Lets time pass. `budget` is the number of cells that may be worked on. */
    update(dt: number, budget: number, isVisible: (page: TerrainPage) => boolean): void {
        this.time += dt;
        this.followMap();
        const all = [...this.pages.values()];
        for (const page of all) {
            page.moving = false;
        }
        this.road?.update(dt);
        if (all.length && this.climate.rain && !this.climate.frozen && this.random.chance(this.climate.rain * SLIPS * dt)) {
            this.slip(this.random.pick(all));
        }
        this.slides.update(dt, budget * SLIDE_WORK);
        this.waves.update(dt);
        this.turf.update(dt, this.climate, this.findPage, isVisible);
        for (let checked = 0; checked < all.length && budget > 0; checked++) {
            this.cursor = (this.cursor + 1) % all.length;
            const page = all[this.cursor];
            const age = this.time - page.steppedAt, rest = page.isCalm ? CALM_SECONDS : FADE_SECONDS;
            if (page.lively && age >= (page.flowing && isVisible(page) ? FLOW_SECONDS : rest)) {
                budget -= STEP_COST + (page.right - page.left + 3) * (page.bottom - page.top + 3);
                this.step(page, Math.min(2 * rest, age));
            }
        }
    }
    /** Pages that come into view again get back what lay on them. Goes on while the match pauses. */
    recall(): void {
        if (!this.memory.size) {
            return;
        }
        const end = performance.now() + RECALL_BUDGET;
        for (const key of this.memory.keys()) {
            const px = key % this.pagesWide, pz = Math.floor(key / this.pagesWide);
            if (this.isNear(px, pz)) {
                // Rather none at all than one for another that is in view as well: they would change places for ever.
                if (!this.freeSlots.length && !this.giveUp(false)) {
                    return;
                }
                this.open(px, pz);
                if (performance.now() > end) {
                    return;
                }
            }
        }
    }
    /** Whether the craters of a page that was given up will come back. */
    isKept(page: TerrainPage): boolean {
        return this.memory.has(this.key(page.px, page.pz));
    }
    private followMap(): void {
        if (this.ground.version !== this.groundVersion) {
            this.groundVersion = this.ground.version;
            for (const page of this.pages.values()) {
                if (PROBES.some((i) => page.bed[i] !== this.getBed(page, i))) {
                    this.readBeds(page);
                }
            }
        }
    }
    /** Soaked walls stand less steep than dry ones. */
    private slip(page: TerrainPage): void {
        const { random } = this;
        if (page.dug) {
            this.slides.start(page.px * PAGE_SIZE + random.range(page.left, page.right) * CELL, page.pz * PAGE_SIZE + random.range(page.top, page.bottom) * CELL, SLIP_REACH);
        }
    }
    /** Weather that changes the ground wakes up all pages. */
    wake(): void {
        for (const page of this.pages.values()) {
            this.stir(page);
        }
    }
    step(page: TerrainPage, dt: number): void {
        page.steppedAt = this.time;
        this.pullBorder(page);
        stepPage(page, dt, this.climate, this.turf);
        stepPits(page, dt, this.climate);
        if (page.isWet && this.time - page.soakedAt > SOAKED_SECONDS) {
            page.soakedAt = this.time;
            this.turf.soak(page);
        }
        this.pushBorder(page);
        page.dirty = true;
        for (let side = 0; side < 4; side++) {
            const { dx, dz } = SIDES[side];
            const sum = reachesSide(page, dx, dz) ? sumSide(page, SIDES[side]) : 0;
            if (Math.abs(sum - page.sideSums[side]) > SEAM) {
                page.sideSums[side] = sum;
                const other = this.neighbour(page, SIDES[side]);
                if (other) {
                    other.seamDirty = true;
                }
            }
        }
        if (!page.lively && page.isUntouched && !page.rubble) {
            this.remove(page);
        }
    }
    /** Copies the outermost cells of the neighbours, so that liquids and the picture have no seams. */
    pullBorder(page: TerrainPage): void {
        for (let s = 0; s < SIDES.length; s++) {
            const { dx, dz, start, step, count, shift } = SIDES[s];
            const other = this.neighbour(page, SIDES[s]);
            const filled = other !== undefined && reachesSide(other, -dx, -dz);
            if (!filled && !(page.filledSides & (1 << s))) {
                continue;
            }
            page.filledSides = filled ? page.filledSides | (1 << s) : page.filledSides & ~(1 << s);
            for (let f = 0; f < page.fields.length; f++) {
                const field = page.fields[f];
                const neutral = field === page.cover ? 1 : 0;
                const source = filled ? other.fields[f] : undefined;
                for (let k = 0, i = start; k < count; k++, i += step) {
                    field[i] = source ? source[i + shift] : neutral;
                }
            }
        }
    }
    /** The same for the waves alone. */
    pullWaves({ px, pz, swell }: TerrainPage): void {
        for (let s = 0; s < SIDES.length; s++) {
            const { dx, dz, start, step, count, shift } = SIDES[s];
            const other = this.pages.get(this.key(px + dx, pz + dz));
            if (other && reachesSide(other, -dx, -dz)) {
                for (let k = 0, i = start; k < count; k++, i += step) {
                    swell[i] = other.swell[i + shift];
                }
            }
        }
    }
    neighbour(page: TerrainPage, side: Side): TerrainPage | undefined {
        return this.pages.get(this.key(page.px + side.dx, page.pz + side.dz));
    }
    isInside(page: TerrainPage, x: number, z: number): boolean {
        return Math.floor(x / PAGE_SIZE) === page.px && Math.floor(z / PAGE_SIZE) === page.pz;
    }
    /** Height of the map without craters. */
    heightAt(x: number, z: number): number {
        return this.ground.levelY(x, z);
    }
    /** Pages that can still be opened without giving up another one that is in view. */
    get freePages(): number {
        let count = this.freeSlots.length;
        this.pages.forEach(({ px, pz }) => (count += this.isNear(px, pz) ? 0 : 1));
        return count;
    }
    pageAt(x: number, z: number): TerrainPage | undefined {
        const px = Math.floor(x / PAGE_SIZE);
        const pz = Math.floor(z / PAGE_SIZE);
        // Particles and bodies ask for places close to each other.
        if (this.recent?.px === px && this.recent.pz === pz) {
            return this.recent;
        }
        const page = this.pages.get(this.key(px, pz));
        this.recent = page ?? this.recent;
        return page;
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
    /** How much firmer the ground is by the roots in it. The shader computes the same. */
    private rootsAt(x: number, z: number): number {
        return this.kindAt(x, z) === Surface.Grass ? ROOTS * (1 - this.turf.bareAt(x, z)) : 0;
    }
    /** How soaked a cell is, see `getMud`. */
    mudOf(page: TerrainPage, i: number): number {
        const { mud, frozen } = this.climate;
        return frozen ? 0 : getMud(mud, page.firmness[i] + getRoots(page, i, this.turf), page.soil[i], page.mire[i]);
    }
    private readonly findPage = (px: number, pz: number): TerrainPage | undefined => this.pages.get(this.key(px, pz));
    private key(px: number, pz: number): number {
        return px < 0 || pz < 0 || px >= this.pagesWide || pz >= this.pagesHigh ? -1 : px + pz * this.pagesWide;
    }
    /** Calls `stamp` for all cells around a place and creates missing pages. */
    stamp(x: number, z: number, reach: number, stamp: Stamp): void {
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
                for (let row = r0; row <= r1; row++) {
                    for (let column = c0; column <= c1; column++) {
                        stamp(page, column - left + 1 + (row - top + 1) * STRIDE, (column + 0.5) * CELL, (row + 0.5) * CELL);
                    }
                }
                page.include(c0 - left + 1, r0 - top + 1, c1 - left + 1, r1 - top + 1);
                this.touch(page);
            }
        }
    }
    /** Like `stamp`, but only for cells from `inner` up to `outer` away from the place. Rings one after the other leave no cell out. */
    stampRing(x: number, z: number, inner: number, outer: number, stamp: Stamp): void {
        this.followMap();
        const lastX = Math.min(this.pagesWide - 1, Math.floor((x + outer) / PAGE_SIZE));
        const lastZ = Math.min(this.pagesHigh - 1, Math.floor((z + outer) / PAGE_SIZE));
        for (let pz = Math.max(0, Math.floor((z - outer) / PAGE_SIZE)); pz <= lastZ; pz++) {
            for (let px = Math.max(0, Math.floor((x - outer) / PAGE_SIZE)); px <= lastX; px++) {
                const left = px * PAGE_SIZE, top = pz * PAGE_SIZE;
                const nearest = Math.hypot(Math.max(left - x, 0, x - left - PAGE_SIZE), Math.max(top - z, 0, z - top - PAGE_SIZE));
                const furthest = Math.hypot(Math.max(x - left, left + PAGE_SIZE - x), Math.max(z - top, top + PAGE_SIZE - z));
                const page = nearest < outer && furthest >= inner ? this.open(px, pz) : undefined;
                if (!page) {
                    continue;
                }
                const run = (from: number, to: number, row: number): void => {
                    from = Math.max(0, from);
                    to = Math.min(PAGE - 1, to);
                    for (let column = from; column <= to; column++) {
                        stamp(page, column + 1 + (row + 1) * STRIDE, left + (column + 0.5) * CELL, top + (row + 0.5) * CELL);
                    }
                    if (from <= to) {
                        page.include(from + 1, row + 1, to + 1, row + 1);
                    }
                };
                const middle = (x - left) / CELL - 0.5;
                for (let row = 0; row < PAGE; row++) {
                    const across = (top + (row + 0.5) * CELL - z) ** 2;
                    if (across < outer * outer) {
                        const far = Math.sqrt(outer * outer - across) / CELL, near = Math.sqrt(Math.max(0, inner * inner - across)) / CELL;
                        run(Math.ceil(middle - far), Math.ceil(near ? middle - near + 1e-6 : middle) - 1, row);
                        run(Math.ceil(middle + near), Math.ceil(middle + far) - 1, row);
                    }
                }
                this.touch(page);
            }
        }
    }
    private stir(page: TerrainPage): void {
        page.isCalm = false;
        if (!page.lively) {
            page.steppedAt = this.time;
        }
        page.lively = page.flowing = true;
    }
    /** Something outside of the steps changed a page. */
    touch(page: TerrainPage): void {
        this.stir(page);
        page.touchedAt = this.time;
        page.dirty = true;
        for (const side of SIDES) {
            if (reachesSide(page, side.dx, side.dz)) {
                const other = this.neighbour(page, side);
                if (other) {
                    other.seamDirty = true;
                }
            }
        }
    }
    openPage(px: number, pz: number): TerrainPage | undefined {
        return this.open(px, pz);
    }
    /** The page at these page coordinates, a new one if there is room. */
    private open(px: number, pz: number): TerrainPage | undefined {
        const key = this.key(px, pz);
        const known = this.pages.get(key);
        if (known || key < 0 || !this.hasGround(px, pz)) {
            return known;
        }
        if (!this.freeSlots.length) {
            this.giveUp(true);
        }
        const slot = this.freeSlots.pop();
        if (slot === undefined) {
            return undefined;
        }
        const page = new TerrainPage(px, pz);
        page.slot = slot;
        page.steppedAt = page.touchedAt = this.time;
        this.readMap(page);
        this.findCoast(page);
        this.pages.set(key, page);
        this.onPage?.(page, true);
        if (this.memory.bring(key, page, this.time)) {
            page.burnt = true;
            SIDES.forEach((side) => {
                const other = this.neighbour(page, side);
                if (other) {
                    other.seamDirty = true;
                }
            });
        }
        this.road?.open(page);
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
    /**
     * Gives up the page that was left alone for longest, craters after tracks and what is in view last. Its craters come back with it.
     * @param canBeSeen Whether it may be one in view
     */
    private giveUp(canBeSeen: boolean): boolean {
        let oldest: TerrainPage | undefined;
        let lowest = canBeSeen ? Infinity : SEEN_WORTH / 2;
        for (const page of this.pages.values()) {
            const value = page.touchedAt + (page.dug || page.burnt ? CRATER_WORTH : 0) + (this.isNear(page.px, page.pz) ? SEEN_WORTH : 0);
            if (value < lowest) {
                lowest = value;
                oldest = page;
            }
        }
        if (oldest) {
            this.memory.keep(this.key(oldest.px, oldest.pz), oldest, this.time);
            this.remove(oldest);
        }
        return !!oldest;
    }
    private remove(page: TerrainPage): void {
        this.pages.delete(this.key(page.px, page.pz));
        this.recent = undefined;
        this.freeSlots.push(page.slot);
        this.onPage?.(page, false);
    }
    /** All of a page, or only some of its columns and rows. */
    private readMap(page: TerrainPage, left = 0, top = 0, right = STRIDE - 1, bottom = STRIDE - 1): void {
        for (let row = Math.max(0, top); row <= Math.min(STRIDE - 1, bottom); row++) {
            for (let column = Math.max(0, left); column <= Math.min(STRIDE - 1, right); column++) {
                const i = column + row * STRIDE, x = page.px * PAGE_SIZE + (column - 0.5) * CELL, z = page.pz * PAGE_SIZE + (row - 0.5) * CELL;
                const noise = hollowNoise(x, z);
                page.base[i] = this.ground.levelY(x, z) + BUMPS * noise;
                page.hollow[i] = this.hollowAt(x, z, noise);
                page.firmness[i] = this.firmnessAt(x, z, noise);
                page.bed[i] = this.getBed(page, i);
                page.meadow[i] = this.kindAt(x, z) === Surface.Grass ? 1 : 0;
            }
        }
    }
    private findCoast(page: TerrainPage): void {
        page.coast = findCoast(page.px, page.pz, (x, z) => this.kindAt(x, z));
    }
    private readBeds(page: TerrainPage): void {
        for (let i = 0; i < page.bed.length; i++) {
            page.bed[i] = this.getBed(page, i);
            page.meadow[i] = this.kindAt(page.px * PAGE_SIZE + ((i % STRIDE) - 0.5) * CELL, page.pz * PAGE_SIZE + (Math.floor(i / STRIDE) - 0.5) * CELL) === Surface.Grass ? 1 : 0;
        }
    }
    private getBed(page: TerrainPage, i: number): Bed {
        const x = page.px * PAGE_SIZE + ((i % STRIDE) - 0.5) * CELL;
        const z = page.pz * PAGE_SIZE + (Math.floor(i / STRIDE) - 0.5) * CELL;
        const index = this.ground.indexAt(x, z);
        if (index < 0 || this.ground.pavingOf(index) === Paving.LowBridge) {
            return Bed.Drain;
        }
        const kind = this.kindAt(x, z);
        if (this.ground.looseOf(index) === Loose.Rubble) {
            return Bed.Hard;
        }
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
            const side = SIDES[s];
            const { dx, dz, start, step, count, shift } = side;
            if (!reachesSide(page, dx, dz)) {
                continue;
            }
            let other = this.neighbour(page, side);
            if (!other) {
                let spilled = 0;
                for (const fluid of page.fluids) {
                    for (let k = 0, i = start; k < count; k++, i += step) {
                        spilled += fluid[i];
                    }
                }
                if (!spilled) {
                    continue;
                }
                other = spilled > SPILL ? this.open(page.px + dx, page.pz + dz) : undefined;
            }
            let moved = false;
            for (let f = 0; f < page.fluids.length; f++) {
                const fluid = page.fluids[f];
                const target = other?.fluids[f];
                for (let k = 0, i = start; k < count; k++, i += step) {
                    if (target) {
                        moved ||= target[i + shift] !== fluid[i];
                        target[i + shift] = fluid[i];
                    }
                    else {
                        // Not worth a new page yet, so it stays where it came from.
                        fluid[i - dx - dz * STRIDE] += fluid[i];
                        fluid[i] = 0;
                    }
                }
            }
            if (other && moved) {
                other.include(dx < 0 ? PAGE : 1, dz < 0 ? PAGE : 1, dx > 0 ? 1 : PAGE, dz > 0 ? 1 : PAGE);
                other.dirty = true;
                this.stir(other);
            }
        }
    }
}
/** How easily puddles form on flat ground of a kind, 0 to 1. */
export function getPuddleShare(surface: Surface): number {
    return surface === Surface.Hard ? 1 : surface === Surface.Soil ? 1 : surface === Surface.Grass ? 0.7 : 0;
}
function sumSide(page: TerrainPage, { start, step, count, dx, dz }: Side): number {
    let sum = 0;
    const inwards = -dx - dz * STRIDE;
    for (const field of page.fields) {
        for (let k = 0, i = start + inwards; k < count; k++, i += step) {
            sum += field[i];
        }
    }
    return sum;
}
/** Interpolates between cell centres, like the texture unit does. */
function sample(page: TerrainPage, x: number, z: number, field: Float32Array): number {
    const u = x / CELL - page.px * PAGE + 0.5;
    const v = z / CELL - page.pz * PAGE + 0.5;
    const column = Math.floor(u);
    const row = Math.floor(v);
    const fx = u - column;
    const fy = v - row;
    const i = column + row * STRIDE;
    return (field[i] * (1 - fx) + field[i + 1] * fx) * (1 - fy) + (field[i + STRIDE] * (1 - fx) + field[i + STRIDE + 1] * fx) * fy;
}
