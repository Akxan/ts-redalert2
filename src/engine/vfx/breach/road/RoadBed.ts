import type { BreachTrait } from '@/game/breach/BreachTrait';
import { BreachCause } from '@/game/breach/groundTypes';
import { Surface, type GroundModel } from '../../core/GroundModel';
import type { TerrainGrid } from '../../terrain/TerrainGrid';
import { PAGE, PAGE_SIZE, PAGE_TILES, STRIDE, type TerrainPage } from '../../terrain/TerrainPage';
import { MAX_DEPTH } from '../../terrain/crater/strata';
import { getMovedShare } from '../breachTiming';
import { LEAST_RUBBLE, ROAD_REACH, RoadSheet, RoadShape } from './roadShape';
import { hillsAt } from './roadNoise';
import { RoadPlan } from './RoadPlan';
import { ShellBook } from './ShellBook';
const CELLS = STRIDE * STRIDE;
/** Milliseconds of a frame for pages that get a new shape. One of them is always worked out. */
const BUDGET = 3;
/** Below loose ground everything is broken this deep. */
const BROKEN = 60;
/** Match seconds until most of the dust of a blast has blown away, and until heavy rain has washed it off. */
const DUST_SECONDS = 420, WASH_SECONDS = 40;
/** Seconds between two looks at the dust of a page, and at pages that have to come back. */
const DUST_STEP = 5, LOOK_STEP = 0.4;
/** Seconds between two steps of a page that is on its way. The pages take turns. */
const MOVE_STEP = 0.04, TURNS = 3;
/** A page of the terrain on the way to its new shape. */
interface Move {
    readonly px: number;
    readonly pz: number;
    /** Cells of the map that have moved. */
    readonly cells: ReadonlySet<number>;
    /** Nothing of it lies there yet, because the page has just been opened. */
    isWhole: boolean;
    /** Nothing moves, the page has only come back. */
    readonly isAtOnce: boolean;
    cause: BreachCause;
    /** Match seconds since the ground has moved, and until the next step. */
    age: number;
    rest: number;
    /** Share of its way that is done. */
    share: number;
    /** Filled as soon as there is time for it. */
    sheet?: RoadSheet;
}
/** What is known about a page as long as the match goes on. */
interface Bed {
    readonly px: number;
    readonly pz: number;
    /** Height of the loose ground in the relief of the page, without the holes in it. Nothing as long as nobody has seen the page. */
    laid?: Float32Array;
    isDusty: boolean;
    dustClock: number;
    /** Match seconds when its ground has moved for the last time, nothing if that was before anybody has watched. */
    movedAt?: number;
}
/**
 * Loose ground in the pages of the terrain: when rock breaks and moves, it gives them an uneven floor with the holes of the
 * shells in it, and writes it into the same fields as craters and tracks. So units rock on it, water runs over it and stays in
 * its hollows, and later shells go on digging there.
 */
export class RoadBed {
    private readonly plan: RoadPlan;
    private readonly shape: RoadShape;
    private readonly shells = new ShellBook();
    private readonly beds = new Map<number, Bed>();
    private readonly moves = new Map<number, Move>();
    private readonly spare: RoadSheet[] = [];
    private lookClock = 0;
    constructor(private readonly grid: TerrainGrid, private readonly ground: GroundModel, breach: BreachTrait, private readonly isVisible: (page: { px: number; pz: number }) => boolean) {
        this.plan = new RoadPlan(ground, breach);
        this.shape = new RoadShape(ground, this.plan);
        // Whoever begins to watch in the middle of a match finds everything as it is by now.
        this.forPages(this.plan.readAll(), (px, pz) => this.findBed(px, pz));
    }
    /** Whether the ground of a cell of the map is loose. */
    holds(index: number): boolean {
        return !!this.plan.at(index);
    }
    /** The match has moved the ground of these cells. What one sees of it follows in the next frames, as fast as the land goes down. */
    move(cells: readonly number[], cause: BreachCause): void {
        const own = cause === BreachCause.Rock ? this.plan.crush(cells) : this.plan.read(cells), moved = new Set(own.filter((index) => this.holds(index)));
        this.shells.bury((x, z) => moved.has(this.ground.indexAt(x, z)), this.grid.time);
        this.forPages(own, (px, pz) => {
            const key = keyOf(px, pz), move = this.moves.get(key);
            // What has been on its way goes on from where it is now.
            this.moves.set(key, { px, pz, cells: new Set([...move?.cells ?? NONE, ...moved]), isWhole: move?.isWhole ?? false, isAtOnce: false, cause, age: 0, rest: (this.moves.size % TURNS) * MOVE_STEP / TURNS, share: 0 });
            if (move?.sheet) {
                this.giveBack(key, move, move.sheet);
            }
        });
    }
    /** A page has been opened, or opened again after it had been given up. */
    open({ px, pz }: TerrainPage): void {
        const key = keyOf(px, pz);
        this.beds.get(key)?.laid?.fill(0);
        if (this.plan.size && this.plan.sidesNear(px * PAGE_TILES - ROAD_REACH, pz * PAGE_TILES - ROAD_REACH, PAGE_TILES + 2 * ROAD_REACH).length) {
            this.moves.set(key, { px, pz, cells: NONE, isWhole: true, isAtOnce: true, cause: BreachCause.Collapse, age: 0, rest: 0, share: 0 });
        }
    }
    /** A house levels a cell. */
    level(rx: number, ry: number): void {
        const bed = this.beds.get(keyOf(Math.floor(rx / PAGE_TILES), Math.floor(ry / PAGE_TILES)));
        for (let row = 0; bed?.laid && row < PAGE / PAGE_TILES; row++) {
            const first = (rx % PAGE_TILES) * (PAGE / PAGE_TILES) + 1 + ((ry % PAGE_TILES) * (PAGE / PAGE_TILES) + row + 1) * STRIDE;
            bed.laid.fill(0, first, first + PAGE / PAGE_TILES);
        }
    }
    /** A shell comes down. @returns The hole that it digs: on loose ground a little beside the last one, and wider in it */
    strike(x: number, z: number, radius: number, depth: number): { x: number; z: number; radius: number } {
        const { grid } = this, isLoose = this.holds(this.ground.indexAt(x, z));
        return this.shells.note(x, z, radius, depth, grid.time, !isLoose && grid.kindAt(x, z) === Surface.Rock, isLoose);
    }
    /** The same shell has dug: below loose ground there is broken rock, not the soil of a meadow, and it throws stones out. */
    crush(x: number, z: number, radius: number): void {
        if (!this.holds(this.ground.indexAt(x, z))) {
            return;
        }
        this.grid.stamp(x, z, radius * 2.2, ({ rubble, dust, grit, relief }, i, cx, cz) => {
            const way = Math.hypot(cx - x, cz - z) / radius;
            if (!rubble || !dust || !rubble[i] || way > 2.2) {
                return;
            }
            const uneven = hillsAt(cx, cz, 58, 51);
            grit[i] = Math.max(grit[i], Math.min(1, 0.42 + 0.3 * uneven - relief[i] / MAX_DEPTH));
            rubble[i] = way < 0.85 ? Math.max(LEAST_RUBBLE, rubble[i] * (0.35 + 0.5 * uneven)) : Math.min(1, rubble[i] + Math.max(0, 1.7 - way) * uneven);
            dust[i] = Math.min(1, dust[i] + 0.4 * Math.max(0, 1 - Math.abs(way - 1.3)) * uneven);
        });
    }
    /** Between two steps of the terrain. */
    update(dt: number): void {
        if (!this.beds.size && !this.moves.size) {
            return;
        }
        let spent = 0;
        for (const [key, move] of this.moves) {
            move.age += dt;
            move.rest -= dt;
            if (!move.sheet && spent < BUDGET) {
                const start = performance.now();
                this.prepare(key, move);
                spent += Math.max(0.001, performance.now() - start);
            }
            if (move.sheet && move.rest <= 0 && this.advance(move)) {
                this.spare.push(move.sheet);
                // The page may have been opened anew just now, and waits for all of its ground.
                if (this.moves.get(key) === move) {
                    this.moves.delete(key);
                }
            }
        }
        this.settleDust(dt);
        this.lookClock += dt;
        if (this.lookClock > LOOK_STEP) {
            this.lookClock = 0;
            this.bringBack();
        }
    }
    /** Something moves again that had not come to its end: what lies beside it has got only a part of its new level. */
    private giveBack(key: number, { share }: Move, sheet: RoadSheet): void {
        const laid = this.beds.get(key)?.laid;
        for (let i = 0; laid && i < CELLS; i++) {
            laid[i] -= sheet.owner[i] < 0 ? sheet.relief[i] * (1 - share) : 0;
        }
        this.spare.push(sheet);
    }
    /** All pages on which something of the loose ground of these cells can be seen. */
    private forPages(cells: readonly number[], act: (px: number, pz: number) => void): void {
        const { width, height } = this.ground, keys = new Set<number>();
        for (const index of cells) {
            const rx = index % width, ry = Math.floor(index / width);
            for (let pz = Math.floor(Math.max(0, ry - ROAD_REACH) / PAGE_TILES); pz <= Math.floor(Math.min(height - 1, ry + ROAD_REACH) / PAGE_TILES); pz++) {
                for (let px = Math.floor(Math.max(0, rx - ROAD_REACH) / PAGE_TILES); px <= Math.floor(Math.min(width - 1, rx + ROAD_REACH) / PAGE_TILES); px++) {
                    if (!keys.has(keyOf(px, pz))) {
                        keys.add(keyOf(px, pz));
                        act(px, pz);
                    }
                }
            }
        }
    }
    /** Works out the new shape. A page without anything of it is left alone from then on. */
    private prepare(key: number, move: Move): void {
        const { px, pz } = move, sheet = this.spare.pop() ?? new RoadSheet(), half = PAGE_SIZE / 2, x = px * PAGE_SIZE + half, z = pz * PAGE_SIZE + half;
        move.isWhole ||= !this.grid.pageAt(x, z);
        const page = this.grid.openPage(px, pz);
        // To open it has asked for a move of its own.
        this.moves.set(key, move);
        if (!page || !this.shape.fill(page, sheet, this.shells.near(x, z, half * 1.5))) {
            this.spare.push(sheet);
            this.moves.delete(key);
            return;
        }
        const bed = this.findBed(px, pz), laid = bed.laid ??= new Float32Array(CELLS);
        bed.isDusty = true;
        bed.movedAt = move.isAtOnce ? bed.movedAt : this.grid.time;
        const left = bed.movedAt === undefined ? 0 : Math.exp((bed.movedAt - this.grid.time) / DUST_SECONDS);
        page.loosen();
        move.sheet = sheet;
        for (let i = 0; i < CELLS; i++) {
            const level = sheet.relief[i];
            sheet.dust[i] *= left;
            if (sheet.owner[i] >= 0 && (move.isWhole || move.cells.has(sheet.owner[i]))) {
                sheet.relief[i] = level + RoadShape.limit(sheet.pit[i]);
            }
            else {
                // The ground stays where it is, only the edges of what has moved are other ones now.
                sheet.relief[i] = level - laid[i];
                sheet.owner[i] = -1;
            }
            laid[i] = level;
        }
        sheet.sort(page.rubble!);
    }
    /** Lets a page go on towards its new shape as fast as the land moves. @returns True when it is there */
    private advance(move: Move): boolean {
        const { px, pz, sheet, share } = move, page = this.grid.openPage(px, pz);
        move.rest = MOVE_STEP;
        if (!page?.rubble || !sheet) {
            return true;
        }
        const now = move.isAtOnce ? 1 : getMovedShare(move.cause, move.age);
        if (now > share) {
            blend(page, sheet, (now - share) / (1 - share), now - share);
            move.share = now;
            page.moving = page.dug = true;
            page.include(1, 1, PAGE, PAGE);
            this.grid.touch(page);
        }
        return now >= 1;
    }
    /** It blows away, or the rain washes it off. */
    private settleDust(dt: number): void {
        for (const [key, bed] of this.beds) {
            bed.dustClock += dt;
            if (!bed.isDusty || bed.dustClock < DUST_STEP || this.moves.has(key)) {
                continue;
            }
            const page = this.grid.pageAt((bed.px + 0.5) * PAGE_SIZE, (bed.pz + 0.5) * PAGE_SIZE), { rain, snowfall } = this.grid.climate;
            const kept = Math.exp(-bed.dustClock * (1 / DUST_SECONDS + Math.max(rain, snowfall) / WASH_SECONDS));
            bed.dustClock = 0;
            let most = 0;
            for (let i = 0; page?.dust && i < CELLS; i++) {
                most = Math.max(most, page.dust[i] *= kept);
            }
            bed.isDusty = most > 0.03;
            if (page) {
                page.dirty = true;
            }
            // One page per frame is enough for something so slow.
            return;
        }
    }
    /** Pages are given up when too many are in use. Those with loose ground come back as soon as somebody looks there. */
    private bringBack(): void {
        for (const bed of this.beds.values()) {
            if (!this.grid.pageAt((bed.px + 0.5) * PAGE_SIZE, (bed.pz + 0.5) * PAGE_SIZE) && this.isVisible(bed)) {
                this.grid.openPage(bed.px, bed.pz);
            }
        }
    }
    private findBed(px: number, pz: number): Bed {
        const key = keyOf(px, pz), bed = this.beds.get(key) ?? { px, pz, isDusty: true, dustClock: 0 };
        this.beds.set(key, bed);
        return bed;
    }
}
const NONE: ReadonlySet<number> = new Set();
const keyOf = (px: number, pz: number): number => px + pz * 4096;
/**
 * @param step Share of the way still left that fields take which go to a new value
 * @param part Share of the whole way that is added to what only gets higher or lower
 */
function blend(page: TerrainPage, sheet: RoadSheet, step: number, part: number): void {
    const { relief, firm, soil, grit, soot, packed, damp, stir, cover } = page, { cells, moved, torn, dusty } = sheet, rubble = page.rubble!, dust = page.dust!;
    const gone = [page.fill, page.water, page.blood, page.oil, page.stain, page.mire, page.crust, page.redSnow, page.buried, page.swell];
    for (let n = 0; n < moved; n++) {
        const i = cells[n];
        relief[i] += (sheet.relief[i] - relief[i]) * step;
        firm[i] = Math.min(-1, relief[i] - BROKEN);
        soil[i] += (sheet.soil[i] - soil[i]) * step;
        grit[i] += (sheet.grit[i] - grit[i]) * step;
        rubble[i] += (sheet.rubble[i] - rubble[i]) * step;
        soot[i] += (sheet.soot[i] - soot[i]) * step;
        packed[i] += (sheet.packed[i] - packed[i]) * step;
        damp[i] = Math.max(damp[i], 0.8 * (1 - sheet.grit[i]));
        cover[i] *= 1 - step;
        stir[i] = 0;
        // What has lain there is buried.
        for (const field of gone) {
            if (field[i]) {
                field[i] *= 1 - step;
            }
        }
    }
    for (let n = moved; n < torn; n++) {
        const i = cells[n];
        relief[i] += sheet.relief[i] * part;
        firm[i] = Math.min(firm[i], relief[i] - 1);
        soil[i] += Math.max(0, sheet.soil[i] - soil[i]) * step;
        grit[i] += Math.max(0, sheet.grit[i] - grit[i]) * step;
        rubble[i] += (sheet.rubble[i] - rubble[i]) * step;
    }
    for (let n = 0; n < dusty; n++) {
        const i = cells[n];
        dust[i] += Math.max(0, sheet.dust[i] - dust[i]) * step;
        if (n >= moved && sheet.dust[i] > 0.05) {
            cover[i] = Math.min(cover[i], 1 - 0.3 * sheet.dust[i]);
        }
    }
}
