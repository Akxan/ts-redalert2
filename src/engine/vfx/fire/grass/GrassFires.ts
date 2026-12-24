import type { QualityProfile } from "@/performance/quality/VisualQuality";
import { Surface } from "../../core/GroundModel";
import { createNoise } from "../../core/IndexedCanvas";
import type { VfxContext } from "../../core/VfxContext";
import { getTinder } from "../../weather/tinder";
import { WeatherKind } from "../../WeatherInfo";
import { ASH_SECONDS } from "../../terrain/turf/turfRules";
import { CELL_SIZE, type GrassField } from "./GrassField";
const TILE = 256;
const MAX_CELLS = 480;
const MAX_FIRES = 8;
/** For each quality tier: cells in flames, fires at the same time, cells that one fire may burn, burnt cells. */
const CELL_LIMITS = [0, 40, 90, 200, 340, MAX_CELLS];
const FIRE_LIMITS = [0, 1, 2, 4, 6, MAX_FIRES];
const BUDGETS = [0, 24, 50, 110, 170, 220];
const BURNT_LIMITS = [0, 120, 300, 700, 1200, 1800];
/** Seconds that a cell is in flames. */
const BURN_SECONDS = [2, 4] as const;
/** Until the ash of a place is gone and shoots hide what has burnt. */
const HEAL_SECONDS = [ASH_SECONDS * 0.4, ASH_SECONDS * 0.55] as const;
/** Seconds between two attempts of a burning cell to light one of its neighbours. */
const STEP = 0.1;
/** Neighbours lit by a cell per second in calm air. */
const SPREAD = 0.95;
/** World units per second of wind that double the speed of the fire. */
const BREEZE = 70;
/** Below this dryness nothing catches fire. */
const DAMP = 0.35;
/** A new fire this close to another one becomes part of it. */
const JOIN_DISTANCE = 330;
/** The slopes of a crater deeper than this are too damp. */
const CRATER = -16;
/** Less grass than this does not feed a fire. */
const THIN = 0.55;
/** Grass on ground that is softer than this is too wet. */
const SOAKED = 0.3;
const DIRECTIONS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]].map(([x, z]) => {
    const length = Math.hypot(x, z);
    return { x, z, dirX: x / length, dirZ: z / length, share: 1 / length };
});
/** One fire with all its cells. */
export interface GrassFire {
    /** Middle of its flames in world units. */
    x: number;
    z: number;
    /** Cells in flames. */
    count: number;
    /** Cells that it may still light. */
    budget: number;
    /** For whoever draws it. */
    clock: number;
}
/** Cells in flames. The first `count` entries of every array are in use. */
export class BurningCells {
    count = 0;
    readonly cell = new Int32Array(MAX_CELLS);
    /** Middle of the cell. */
    readonly x = new Float32Array(MAX_CELLS);
    readonly z = new Float32Array(MAX_CELLS);
    /** Share of its time that is over, 0 to 1. */
    readonly age = new Float32Array(MAX_CELLS);
    readonly life = new Float32Array(MAX_CELLS);
    /** 0 to 1, how high the grass stands. */
    readonly fuel = new Float32Array(MAX_CELLS);
    /** 0 to 255, so that no two cells look alike. */
    readonly seed = new Uint8Array(MAX_CELLS);
    readonly fire = new Uint8Array(MAX_CELLS);
    remove(i: number): void {
        const last = --this.count;
        for (const values of [this.cell, this.x, this.z, this.age, this.life, this.fuel, this.seed, this.fire]) {
            values[i] = values[last];
        }
    }
}
/** What the fires ask about a place. */
export interface GrassGround {
    /** Hidden places and those with somebody on them do not burn. */
    isFree(x: number, z: number): boolean;
    /** Undefined if only the kind of the whole tile is known. */
    hasGrass(x: number, z: number): boolean | undefined;
}
/**
 * Fires that eat their way through dry grass, faster with the wind, until they reach a road, sand, water or their
 * greatest size. The match knows nothing about them.
 */
export class GrassFires {
    readonly cells = new BurningCells();
    readonly fires: readonly GrassFire[] = Array.from({ length: MAX_FIRES }, () => ({ x: 0, z: 0, count: 0, budget: 0, clock: 0 }));
    /** Told for every cell that has burnt down, `isWet` when rain did it. */
    onBurntDown: (x: number, z: number, seconds: number, isWet: boolean) => void = () => { };
    private grass: (x: number, z: number) => number;
    private clock = 0;
    private cellLimit = 0;
    private fireLimit = 0;
    private budget = 0;
    constructor(private ctx: VfxContext, private field: GrassField, private ground: GrassGround) {
        this.grass = createNoise(ctx.random);
        this.applyQuality(ctx.quality);
    }
    applyQuality({ tier }: QualityProfile): void {
        this.cellLimit = CELL_LIMITS[tier];
        this.fireLimit = FIRE_LIMITS[tier];
        this.budget = BUDGETS[tier];
        this.field.limit = BURNT_LIMITS[tier];
    }
    /** 1 on a mild dry day, more in heat and strong wind. Rain, snow and ice make the grass wet, dew in the fog a little. */
    get dryness(): number {
        const { weather } = this.ctx;
        return getTinder(weather) * (weather.kind === WeatherKind.Fog ? 0.7 : 1);
    }
    /**
     * Lights the grass around a place if it is dry enough.
     * @param radius World units
     * @param inner Part of the radius in which nothing is lit, 0 to 1
     * @returns Cells that have caught fire
     */
    ignite(x: number, z: number, radius: number, count: number, inner = 0): number {
        if (this.dryness < DAMP || !this.fireLimit) {
            return 0;
        }
        const fire = this.findFire(x, z);
        let lit = 0;
        for (let n = 0; n < count && fire >= 0; n++) {
            const { random } = this.ctx;
            const angle = random.next() * Math.PI * 2;
            const distance = radius * (inner + (1 - inner) * Math.sqrt(random.next()));
            lit += this.light(x + Math.cos(angle) * distance, z + Math.sin(angle) * distance, fire) ? 1 : 0;
        }
        return lit;
    }
    update(dt: number): void {
        const { cells, ctx: { weather } } = this;
        const pace = 1 + weather.rain * 5 + weather.snowfall * 2;
        for (let i = cells.count - 1; i >= 0; i--) {
            const before = cells.age[i];
            cells.age[i] += (dt * pace) / cells.life[i];
            if (cells.age[i] >= 1) {
                this.burnDown(i, weather.rain > 0.2);
            }
            else if (before < 0.7 && cells.age[i] >= 0.7) {
                this.field.setFlames(cells.cell[i], 0.5);
            }
        }
        this.clock += dt;
        for (; this.clock >= STEP; this.clock -= STEP) {
            this.spread();
        }
        this.countFires();
    }
    /** Somebody stamps the flames out. */
    stampOut(isTrampled: (cell: number) => boolean): void {
        const { cells } = this;
        for (let i = cells.count - 1; i >= 0; i--) {
            if (isTrampled(cells.cell[i])) {
                this.burnDown(i, false);
            }
        }
    }
    /** Where the ground breaks, the flames are gone with the grass. */
    breakUp(): void {
        const { cells, field, ctx: { ground } } = this;
        for (let i = cells.count - 1; i >= 0; i--) {
            if (ground.breaksAt(cells.x[i], cells.z[i])) {
                cells.remove(i);
            }
        }
        for (const index of ground.motion.turned) {
            const x = (index % ground.width) * TILE, z = Math.floor(index / ground.width) * TILE;
            if (ground.breaksAt(x, z)) {
                field.wipe(x, z);
            }
        }
    }
    clear(): void {
        this.cells.count = 0;
        this.countFires();
        this.field.clear();
    }
    private burnDown(i: number, isWet: boolean): void {
        const { cells, ctx: { random } } = this;
        const seconds = random.range(...HEAL_SECONDS);
        const x = cells.x[i];
        const z = cells.z[i];
        this.field.burnDown(cells.cell[i], seconds);
        cells.remove(i);
        this.onBurntDown(x, z, seconds, isWet);
    }
    private spread(): void {
        const { cells, ctx: { random, wind }, dryness } = this;
        if (dryness < DAMP) {
            return;
        }
        const base = SPREAD * STEP * dryness * dryness;
        for (let i = cells.count - 1; i >= 0; i--) {
            const { x, z, dirX, dirZ, share } = DIRECTIONS[random.int(0, 7)];
            const push = (wind.x * dirX + wind.z * dirZ) / BREEZE;
            const chance = base * share * (0.5 + cells.fuel[i]) * (push > 0 ? 1 + push * 1.8 : 1 / (1 - push));
            if (random.chance(chance)) {
                this.light(cells.x[i] + x * CELL_SIZE, cells.z[i] + z * CELL_SIZE, cells.fire[i]);
            }
        }
    }
    private light(x: number, z: number, fire: number): boolean {
        const { cells, field, ctx: { random } } = this;
        const cell = field.cellAt(x, z);
        if (cell < 0 || !field.isGreen(cell) || cells.count >= this.cellLimit || this.fires[fire].budget <= 0) {
            return false;
        }
        const column = cell % field.width;
        const row = Math.floor(cell / field.width);
        const midX = (column + 0.5) * CELL_SIZE;
        const midZ = (row + 0.5) * CELL_SIZE;
        // Here and there is no grass that could burn, that makes the edge ragged and leaves green islands.
        const fuel = this.grass(column * 0.31, row * 0.31) * 0.75 + this.grass(column * 0.9 + 90, row * 0.9) * 0.45 - 0.1;
        if (fuel < 0.22 || !this.canBurn(midX, midZ)) {
            return false;
        }
        const i = cells.count++;
        cells.cell[i] = cell;
        cells.x[i] = midX;
        cells.z[i] = midZ;
        cells.age[i] = 0;
        cells.life[i] = random.range(...BURN_SECONDS) * (0.7 + fuel * 0.6);
        cells.fuel[i] = Math.min(1, fuel);
        cells.seed[i] = random.int(0, 255);
        cells.fire[i] = fire;
        this.fires[fire].budget--;
        this.fires[fire].count++;
        field.setFlames(cell, 1);
        return true;
    }
    private canBurn(x: number, z: number): boolean {
        const { ctx: { ground, terrain } } = this;
        const surface = ground.surfaceAt(x, z);
        // Grass grows up to the edge of a road or a path, in the middle of its tile.
        const isMeadow = surface === Surface.Grass || surface === Surface.Hard || surface === Surface.Soil || surface === Surface.Sand;
        return isMeadow && (this.ground.hasGrass(x, z) ?? surface === Surface.Grass) && !ground.hasRoof(x, z) && terrain.reliefAt(x, z) > CRATER &&
            terrain.turfAt(x, z) > THIN && terrain.waterAt(x, z) <= 0 && terrain.mudAt(x, z) < SOAKED && terrain.snowAt(x, z) < 0.25 && this.ground.isFree(x, z);
    }
    /** @returns A fire that burns here already or a new one, -1 if there are too many */
    private findFire(x: number, z: number): number {
        let free = -1;
        for (let i = 0; i < this.fireLimit; i++) {
            const fire = this.fires[i];
            if (fire.count && Math.hypot(fire.x - x, fire.z - z) < JOIN_DISTANCE) {
                return i;
            }
            if (!fire.count && free < 0) {
                free = i;
            }
        }
        if (free >= 0) {
            Object.assign(this.fires[free], { x, z, clock: 0, budget: Math.round(this.budget * this.ctx.random.range(0.45, 1)) });
        }
        return free;
    }
    private countFires(): void {
        const { cells, fires } = this;
        for (const fire of fires) {
            if (fire.count) {
                fire.count = fire.x = fire.z = 0;
            }
        }
        for (let i = 0; i < cells.count; i++) {
            const fire = fires[cells.fire[i]];
            fire.count++;
            fire.x += cells.x[i];
            fire.z += cells.z[i];
        }
        for (const fire of fires) {
            if (fire.count) {
                fire.x /= fire.count;
                fire.z /= fire.count;
            }
        }
    }
}
