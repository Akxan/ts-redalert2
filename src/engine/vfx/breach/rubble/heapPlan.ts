import { hash } from '@/engine/view3d/things/hash';
import { type Cut, fromFrame } from '@/game/breach/Cut';
import { Loose } from '@/game/breach/GroundPlan';
import { EffectsQuality, type QualityTier } from '@/performance/quality/VisualQuality';
import { type Bedding, clearanceAt, HeapField, type HeapSite, TILE } from './HeapField';
import type { Lost } from './HeapWorld';
import { combine, type Extent, leanWith, measure, type Turn, turnAround } from './pose';
import { getStoneShapes, listShapes, StoneSort } from './stoneShapes';
/** One stone at rest. */
export interface Stone {
    /** The same stone has the same number as long as it lies there. */
    readonly id: number;
    readonly shape: number;
    readonly sort: StoneSort;
    readonly x: number;
    readonly z: number;
    /** Height of its middle above the ground, and of its top. */
    readonly lift: number;
    readonly top: number;
    /** Its longest half, and how far it reaches along the ground. */
    readonly size: number;
    readonly reach: number;
    readonly turn: Readonly<Turn>;
    /** 0..1. The lower, the more levels of quality show it. */
    readonly rank: number;
    /** 0..1, for its colours. */
    readonly own: number;
    /** The stone that it has come to rest on, and by how much that lifts it. */
    readonly on?: number;
    readonly rise?: number;
    /** The highest rank of those below it that are too small to be shown in any case. */
    readonly held?: number;
}
/** Longest half in world units from which on a stone is always shown, however many others there are. */
export const ALWAYS_SHOWN = 38;
/** What one of the four sizes of stones is looked for with. */
interface Search {
    /** Places per cell. */
    readonly places: number;
    /** Numbers of the stones begin here. */
    readonly first: number;
}
const BIG: Search = { places: 3, first: 0 }, MIDDLE: Search = { places: 3, first: 3 }, SMALL: Search = { places: 5, first: 6 }, LOOSE: Search = { places: 4, first: 11 };
/** Blocks that lie across each other beside the way and below the walls. */
const PILED: Search = { places: 4, first: 15 };
const SOD_NUMBER = 20, NUMBERS = 32;
/** Share of the free cells that have such a pile, and where it lies in the cell: no soldier ever stands in this quarter. */
const PILES: Partial<Record<Bedding, number>> = { [Loose.Rubble]: 0.72, [Loose.Gravel]: 0.5, [Loose.Cleared]: 0.34 }, PILE_AT = 0.2, PILE_WIDTH = 0.31;
/** World units from a wall to the blocks that have piled up below it. */
const PILED_AT_WALL = [16, 100] as const;
/** How high a stone may lie on top of others, as a share of the room for a single one. */
const ON_TOP = 1.35, ON_PILE = 1.6;
/** Longest halves in world units of what lies on and beside the largest stone of a pile. */
const LEANING_SIZE = [15, 70] as const;
/** Longest halves in world units: 1.5 to 3 metres, 0.9 to 1.6, 0.4 to 0.9, and handfuls of pebbles. */
const BIG_SIZE = [38, 78] as const, MIDDLE_SIZE = [22, 40] as const, SMALL_SIZE = [10, 23] as const, LOOSE_SIZE = [26, 50] as const, SOD_SIZE = [30, 54] as const;
/** Where there is less room than this only slabs lie, flat. */
const FLAT_ROOM = 34;
/** Share of its height that a stone has sunk in at least, and at most where it would stand in the way otherwise. */
const SUNK = [0.16, 0.36] as const, DEEPEST = 0.55;
/** Share of the big ones that lie on their side, and of those at a wall that lean on it. */
const TURNED = 0.3, LEANING = 0.45;
/** Share of the largest blocks of a section that roll on into the open, for every column of it. */
const ROLLERS_PER_COLUMN = 0.75, MOST_ROLLERS = 6;
/** Cells that they roll from the wall, and how far from the way they come to rest. */
const ROLL = [3.1, 5.2] as const, ROLL_ASIDE = 0.5;
/** Cells between two of them. */
const ROLLED_APART = 1.7;
/** The foot of a tree with its roots and what is left of a fence: longest halves, and how far they slide in cells. */
const LOST_SIZE = { [StoneSort.Trunk]: [84, 122], [StoneSort.Plank]: [44, 58] } as const, SLID_DOWN = [0.15, 0.8] as const, FIRST_LOST = -1e6;
/** A tree lies on its roots and on the end where it broke. */
const TRUNK_LEAN = -0.2;
/** Share of the stones of each sort that is shown at each level of quality. The big ones make the picture, the small ones only finish it. */
export const SHOWN: Record<QualityTier, Record<StoneSort, number>> = {
    [EffectsQuality.Minimal]: shares(0.5, 0.3, 0.06, 0),
    [EffectsQuality.Low]: shares(0.7, 0.4, 0.14, 0.06),
    [EffectsQuality.Medium]: shares(0.9, 0.6, 0.3, 0.24),
    [EffectsQuality.High]: shares(1, 0.85, 0.62, 0.6),
    [EffectsQuality.Ultra]: shares(1, 1, 1, 1),
};
function shares(block: number, slab: number, rock: number, heap: number): Record<StoneSort, number> {
    return { [StoneSort.Block]: block, [StoneSort.Slab]: slab, [StoneSort.Rock]: rock, [StoneSort.Heap]: heap, [StoneSort.Sod]: slab, [StoneSort.Trunk]: 1, [StoneSort.Plank]: 1, [StoneSort.Paving]: slab };
}
const TIERS: readonly QualityTier[] = [EffectsQuality.Minimal, EffectsQuality.Low, EffectsQuality.Medium, EffectsQuality.High, EffectsQuality.Ultra];
/** No level of quality shows a stone without the one that it rests on. */
function leastRankOn(sort: StoneSort, below: Stone): number {
    const first = TIERS.findIndex((tier) => below.rank < SHOWN[tier][below.sort]);
    return first < 0 ? 1 : first ? SHOWN[TIERS[first - 1]][sort] : 0;
}
/** Where the gravel lies lower than this there is not a single stone of it left. */
const GRIT_SHOWS = -8.5;
const FULL = Math.PI * 2;
const between = ([from, to]: readonly [number, number], share: number): number => from + (to - from) * share;
const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));
const extent: Extent = { low: 0, high: 0, reach: 0 };
/**
 * Everything that lies there after rock has fallen, cell by cell. The same ground gives the same stones, for everybody
 * and whatever happened in between. Big blocks are laid first, smaller ones between and on top of them, and what is
 * smaller still runs down to their feet.
 */
export class HeapPlan {
    readonly field: HeapField;
    private readonly bigs = new Map<number, readonly Stone[]>();
    /** How each of the big ones has come to rest, nothing if there was no place for it. */
    private readonly rested = new Map<number, Stone | null>();
    private readonly candidates = new Map<number, readonly Stone[]>();
    private readonly middles = new Map<number, readonly Stone[]>();
    /** @param shown Share of the stones of each sort that is wanted, see `SHOWN` */
    constructor(private readonly site: HeapSite, private readonly shown = SHOWN[EffectsQuality.Ultra]) {
        this.field = new HeapField(site);
    }
    /**
     * Works out one more thing that a cell needs from the cells around it: small stones ask for the middle ones beside them,
     * those for the big ones, and those for whatever they could lie on.
     * @returns False when nothing is missing any more, and `stonesOf` is quick
     */
    prepare(cx: number, cz: number): boolean {
        return !this.isBare(cx, cz) && (this.findNext(this.candidates, cx, cz, 3, (x, z) => this.candidatesOf(x, z))
            || this.findNext(this.bigs, cx, cz, 2, (x, z) => this.bigOf(x, z)) || this.findNext(this.middles, cx, cz, 1, (x, z) => this.middleOf(x, z)));
    }
    private findNext(memory: ReadonlyMap<number, unknown>, cx: number, cz: number, far: number, find: (x: number, z: number) => unknown): boolean {
        for (let z = cz - far; z <= cz + far; z++) {
            for (let x = cx - far; x <= cx + far; x++) {
                if (!memory.has(placeOf(x, z))) {
                    find(x, z);
                    return true;
                }
            }
        }
        return false;
    }
    /** All stones that belong to a cell. Some of them lie just beyond its border. */
    stonesOf(cx: number, cz: number): Stone[] {
        if (this.isBare(cx, cz)) {
            return [];
        }
        return [...this.bigOf(cx, cz), ...this.middleOf(cx, cz), ...this.smallOf(cx, cz), ...this.looseOf(cx, cz), ...this.sodOf(cx, cz)].filter(({ sort, rank }) => rank < this.shown[sort]);
    }
    /** How high the gravel lies at the corners of the squares of a cell, row by row. Nothing if there is none. */
    gritOf(cx: number, cz: number, squares: number): Float32Array | undefined {
        if (this.isBare(cx, cz)) {
            return undefined;
        }
        const lies = new Float32Array((squares + 1) ** 2);
        let most = -Infinity;
        for (let j = 0, at = 0; j <= squares; j++) {
            for (let i = 0; i <= squares; i++, at++) {
                lies[at] = this.field.gritAt((cx + Math.min(i / squares, 0.9999)) * TILE, (cz + Math.min(j / squares, 0.9999)) * TILE);
                most = Math.max(most, lies[at]);
            }
        }
        return most > GRIT_SHOWS ? lies : undefined;
    }
    private isBare(cx: number, cz: number): boolean {
        return this.field.amountAt((cx + 0.5) * TILE, (cz + 0.5) * TILE) <= 0 && !this.site.looseOf(cx, cz);
    }
    /** The heaviest blocks of a cut, which have rolled on until they lay alone. */
    rollersOf(cut: Cut): Stone[] {
        const { site, field } = this, { direction, column, edges, hasHeap } = cut, columns = edges.length, stones: Stone[] = [];
        if (!hasHeap) {
            return stones;
        }
        const middle = column + columns / 2, edge = Math.min(...edges), count = Math.min(MOST_ROLLERS, Math.round(columns * ROLLERS_PER_COLUMN + 0.5));
        const start = fromFrame(direction, edge, column), first = hash(start.x, start.y, 899) < 0.5 ? 0 : 1;
        for (let i = 0; i < count; i++) {
            const draw = (kind: number) => hash(start.x, start.y, 900 + i * 16 + kind), side = (i + first) % 2 ? 1 : -1;
            const across = middle + side * (columns / 2 * (0.55 + 0.75 * draw(1)) + ROLL_ASIDE), along = edge - between(ROLL, draw(2));
            // It lies where four cells meet: units drive past it.
            const cornerX = Math.round(direction.x ? direction.x * along : across), cornerZ = Math.round(direction.x ? across : direction.y * along);
            const isOpen = [[0, 0], [-1, 0], [0, -1], [-1, -1]].every(([dx, dz]) => site.isFree(cornerX + dx, cornerZ + dz) && !site.looseOf(cornerX + dx, cornerZ + dz)
                && !field.wallsOf(cornerX + dx, cornerZ + dz).length);
            if (!isOpen) {
                continue;
            }
            const x = cornerX * TILE + (draw(3) - 0.5) * 34, z = cornerZ * TILE + (draw(4) - 0.5) * 34;
            const stone = this.lay(-1 - (cut.id * 16 + i), pick(StoneSort.Block, draw(5)), x, z, between([56, 80], draw(6)), 150, draw, { sunk: 0.22 });
            if (stone && !stones.some((other) => Math.hypot(other.x - stone.x, other.z - stone.z) < ROLLED_APART * TILE)) {
                stones.push(stone);
            }
        }
        return stones;
    }
    /** What is left of a thing that stood where the ground gave way. */
    wreckOf({ sort, cx, cz }: Lost): Stone | undefined {
        const { field } = this, draw = drawFor(cx, cz, sort === StoneSort.Trunk ? 21 : 22), [riseX, riseZ] = this.riseAt(cx, cz), rise = Math.hypot(riseX, riseZ) || 1;
        const slid = between(SLID_DOWN, draw(1)) * Math.min(1, rise * 4), x = (cx + 0.3 + 0.4 * draw(2) - riseX / rise * slid) * TILE, z = (cz + 0.3 + 0.4 * draw(3) - riseZ / rise * slid) * TILE;
        const size = between(LOST_SIZE[sort], draw(4)), angle = draw(7) * FULL, endX = Math.cos(angle) * size, endZ = -Math.sin(angle) * size;
        // The roots stand up the highest: they lie on the side where nobody drives.
        const isTurned = field.laneAt(x + endX, z + endZ) > field.laneAt(x - endX, z - endZ), yaw = turnAround(0, 1, 0, angle + (isTurned ? Math.PI : 0));
        const turn = combine(this.slopeAt(x, z), sort === StoneSort.Trunk ? combine(yaw, turnAround(0, 0, 1, TRUNK_LEAN)) : yaw);
        return this.lay(FIRST_LOST - (cz * 4096 + cx), pick(sort, draw(9)), x, z, size, Math.max(sort === StoneSort.Trunk ? size * 0.9 : 20, field.roomAt(x, z)), draw, { turn, sunk: sort === StoneSort.Trunk ? 0.3 : 0.12 });
    }
    /** Big ones that may lie at a cell, before they have been compared with each other. */
    private candidatesOf(cx: number, cz: number): readonly Stone[] {
        return remember(this.candidates, cx, cz, () => {
            const { field } = this, stones: Stone[] = [];
            for (let i = 0; i < BIG.places; i++) {
                const draw = drawFor(cx, cz, BIG.first + i), walls = field.wallsOf(cx, cz), wall = i && walls.length ? walls[Math.floor(draw(0) * walls.length)] : undefined;
                // The first one lies where four cells meet and in the quarter beside it, where no soldier ever stands.
                let x = (cx + (i ? 0.15 + 0.7 * draw(1) : 0.11 + 0.44 * (draw(1) - 0.5))) * TILE, z = (cz + (i ? 0.15 + 0.7 * draw(2) : 0.11 + 0.44 * (draw(2) - 0.5))) * TILE;
                if (wall) {
                    const side = draw(1) * 1.9 - 0.95, out = 14 + 46 * draw(2);
                    x = wall.x + wall.alongX * side + wall.outX * out;
                    z = wall.z + wall.alongZ * side + wall.outZ * out;
                }
                const verge = clamp01(field.laneAt(x, z) / 0.5), chance = wall ? 0.9 : i > 1 ? 0 : i ? 0.2 + 0.35 * verge : 0.28 + 0.62 * verge;
                const amount = field.amountAt(x, z), room = field.roomAt(x, z);
                if (draw(3) > chance * Math.sqrt(amount) || amount < 0.05) {
                    continue;
                }
                const leans = wall && draw(4) < LEANING && room > 40, isFlat = room < FLAT_ROOM || leans, size = between(BIG_SIZE, wall ? Math.sqrt(draw(5)) : draw(5)) * (0.75 + 0.25 * amount);
                const lean = leans ? combine(turnAround(wall.outZ, 0, -wall.outX, 1.02 + 0.26 * draw(6)), turnAround(0, 1, 0, draw(7) * FULL)) : undefined;
                const stone = this.lay(numberOf(cx, cz, BIG.first + i), pick(isFlat ? StoneSort.Slab : StoneSort.Block, draw(8)), x, z, size, room, draw, { turn: lean, sunk: leans ? 0.1 : undefined });
                if (stone && stone.size > 28) {
                    stones.push(stone);
                }
            }
            this.pileUp(cx, cz, stones);
            return stones;
        });
    }
    /** What has been pushed aside or came down along a wall lies there in a heap. */
    private pileUp(cx: number, cz: number, stones: Stone[]): void {
        const { field, site } = this, share = PILES[site.looseOf(cx, cz)], walls = field.wallsOf(cx, cz);
        if (!share) {
            return;
        }
        const verge = clamp01(field.laneAt((cx + PILE_AT) * TILE, (cz + PILE_AT) * TILE) / 0.5), hasPile = hash(cx, cz, 998) < share * verge;
        for (let i = 0; i < PILED.places; i++) {
            const draw = drawFor(cx, cz, PILED.first + i), wall = i % 2 && walls.length ? walls[Math.floor(draw(0) * walls.length)] : undefined;
            if (wall ? draw(3) > share : !hasPile) {
                continue;
            }
            const angle = draw(1) * FULL, away = PILE_WIDTH * Math.sqrt(draw(2)) * (i ? 1 : 0.3), side = draw(1) * 1.9 - 0.95, out = between(PILED_AT_WALL, draw(2));
            const x = wall ? wall.x + wall.alongX * side + wall.outX * out : (cx + PILE_AT + Math.cos(angle) * away) * TILE;
            const z = wall ? wall.z + wall.alongZ * side + wall.outZ * out : (cz + PILE_AT + Math.sin(angle) * away) * TILE;
            // The largest one is the foot of the pile. What lies on it and against it is seldom half as large, or it looks as if somebody had stacked it.
            const size = i ? between(LEANING_SIZE, draw(5) ** 1.5) : between(BIG_SIZE, 0.3 + 0.7 * draw(5)), sort = draw(8) < 0.3 ? StoneSort.Slab : StoneSort.Block;
            const stone = this.lay(numberOf(cx, cz, PILED.first + i), pick(sort, draw(9)), x, z, size, field.roomAt(x, z), draw);
            if (stone && stone.size > 13) {
                stones.push(stone);
            }
        }
    }
    /** Of two that would lie in each other one gives way, or it has come to rest on top of the other. */
    private bigOf(cx: number, cz: number): readonly Stone[] {
        return remember(this.bigs, cx, cz, () => this.candidatesOf(cx, cz).flatMap((stone) => this.comeToRest(stone) ?? []));
    }
    /** Larger ones lie there before it, and it only rests on what has found a place itself. */
    private comeToRest(stone: Stone): Stone | undefined {
        const known = this.rested.get(stone.id);
        if (known !== undefined) {
            return known ?? undefined;
        }
        const cell = Math.floor(stone.id / NUMBERS), isPiled = stone.id % NUMBERS >= PILED.first, below: Stone[] = [];
        for (const other of this.around(cell % 4096, Math.floor(cell / 4096), (x, z) => this.candidatesOf(x, z))) {
            const lower = other.id !== stone.id && isBefore(other, stone) && gapBetween(other, stone) < 0 ? this.comeToRest(other) : undefined;
            lower && below.push(lower);
        }
        let rested: Stone | undefined = stone;
        if (below.length) {
            const rises = below.map((other) => domeOf(other, stone.x, stone.z) * 0.8), rise = Math.max(...rises), other = below[rises.indexOf(rise)];
            const isHeld = isPiled ? below.length < 4 : below.length === 1 && stone.own < 0.5;
            rested = isHeld && rise + stone.top < this.field.roomAt(stone.x, stone.z) * (isPiled ? ON_PILE : ON_TOP) ? this.rest(stone, other, rise) : undefined;
        }
        this.rested.set(stone.id, rested ?? null);
        return rested;
    }
    private middleOf(cx: number, cz: number): readonly Stone[] {
        return remember(this.middles, cx, cz, () => {
            const { field } = this, stones: Stone[] = [];
            for (let i = 0; i < MIDDLE.places; i++) {
                const draw = drawFor(cx, cz, MIDDLE.first + i), [x, z] = spreadOut(cx, cz, i, MIDDLE.places, draw), amount = field.amountAt(x, z);
                const verge = clamp01(field.laneAt(x, z) / 0.5);
                if (draw(3) > amount * (0.44 + 0.26 * verge)) {
                    continue;
                }
                const sort = draw(8) < 0.42 ? StoneSort.Block : draw(8) < 0.6 ? StoneSort.Slab : StoneSort.Rock;
                const stone = this.lay(numberOf(cx, cz, MIDDLE.first + i), pick(sort, draw(9)), x, z, between(MIDDLE_SIZE, draw(5) ** 1.3), field.roomAt(x, z), draw);
                const settled = stone && this.settle(stone, this.around(cx, cz, (ox, oz) => this.bigOf(ox, oz)), 0.4);
                if (settled && !stones.some((other) => gapBetween(other, settled) < 0)) {
                    stones.push(settled);
                }
            }
            return stones;
        });
    }
    private smallOf(cx: number, cz: number): Stone[] {
        const { field } = this, stones: Stone[] = [], larger = () => [...this.around(cx, cz, (x, z) => this.bigOf(x, z)), ...this.around(cx, cz, (x, z) => this.middleOf(x, z))];
        let others: readonly Stone[] | undefined;
        for (let i = 0; i < SMALL.places; i++) {
            const draw = drawFor(cx, cz, SMALL.first + i), [x, z] = spreadOut(cx, cz, i, SMALL.places, draw), amount = field.amountAt(x, z);
            if (draw(3) > Math.sqrt(amount) * 0.38 || draw(10) >= this.shown[StoneSort.Slab]) {
                continue;
            }
            const stone = this.lay(numberOf(cx, cz, SMALL.first + i), pick(draw(8) < 0.8 ? StoneSort.Rock : StoneSort.Slab, draw(9)), x, z, between(SMALL_SIZE, draw(5) ** 1.5), field.roomAt(x, z), draw);
            const settled = stone && this.settle(stone, others ??= larger(), 0.14);
            if (settled) {
                stones.push(settled);
            }
        }
        return stones;
    }
    private looseOf(cx: number, cz: number): Stone[] {
        const { field, site } = this, stones: Stone[] = [], isCrushed = site.looseOf(cx, cz) === Loose.Gravel;
        let others: readonly Stone[] | undefined;
        for (let i = 0; i < LOOSE.places; i++) {
            const draw = drawFor(cx, cz, LOOSE.first + i), [x, z] = spreadOut(cx, cz, i, LOOSE.places, draw), amount = field.amountAt(x, z);
            // In the middle of a heap the grit shows as much, at its end they lie one by one.
            if (draw(3) > Math.sqrt(amount) * (0.92 - 0.62 * amount) || amount < 0.04 || field.isNoPlace(x, z) || draw(10) >= this.shown[StoneSort.Heap]) {
                continue;
            }
            // Crushed stones are smaller, and the last ones in the meadow lie far apart.
            const size = between(LOOSE_SIZE, draw(5)) * (isCrushed ? 0.74 : 1) * (0.75 + 0.25 * amount), slope = this.slopeAt(x, z);
            const stone: Stone = {
                id: numberOf(cx, cz, LOOSE.first + i), shape: pick(StoneSort.Heap, draw(9)), sort: StoneSort.Heap, x, z, lift: Math.max(0, field.gritAt(x, z)) * 0.8, top: size * 0.26,
                size, reach: size, turn: combine(slope, turnAround(0, 1, 0, draw(7) * FULL)), rank: draw(10), own: draw(11),
            };
            const settled = this.settle(stone, others ??= this.around(cx, cz, (ox, oz) => this.bigOf(ox, oz)), 0);
            if (settled) {
                stones.push(settled);
            }
        }
        return stones;
    }
    /** Lumps of the meadow that stood above. */
    private sodOf(cx: number, cz: number): Stone[] {
        const { site, field } = this, draw = drawFor(cx, cz, SOD_NUMBER);
        const x = (cx + draw(1)) * TILE, z = (cz + draw(2)) * TILE, chance = site.looseOf(cx, cz) === Loose.Rubble ? 0.34 : site.looseOf(cx, cz) === Loose.Gravel ? 0.12 : 0.2 * field.amountAt(x, z);
        const sort = draw(3) > chance ? undefined : site.findSod(cx, cz);
        if (sort === undefined) {
            return [];
        }
        const stone = this.lay(numberOf(cx, cz, SOD_NUMBER), pick(sort, draw(9)), x, z, between(SOD_SIZE, draw(5)), Math.max(30, field.roomAt(x, z)), draw, { sunk: 0.12 });
        const settled = stone && this.settle(stone, this.around(cx, cz, (ox, oz) => this.bigOf(ox, oz)), 0.5);
        return settled ? [settled] : [];
    }
    /**
     * Lays a stone on the ground so that no more of it looks out than there is room for.
     * @param more Its turn if it does not lie as it fell, and the share of its height that has sunk in
     */
    private lay(id: number, shape: number, x: number, z: number, size: number, room: number, draw: (kind: number) => number, more: { turn?: Turn; sunk?: number } = {}): Stone | undefined {
        if (this.field.isNoPlace(x, z)) {
            return undefined;
        }
        const form = getStoneShapes()[shape], isFlat = form.sort === StoneSort.Slab || form.sort === StoneSort.Sod || form.sort === StoneSort.Paving;
        let turn = more.turn;
        if (!turn) {
            const yaw = turnAround(0, 1, 0, draw(7) * FULL), axis = draw(12) * FULL, lean = isFlat ? 0.05 + 0.24 * draw(13) ** 1.5 : 0.08 + 0.42 * draw(13) ** 1.6;
            const own = !isFlat && draw(14) < TURNED ? combine(yaw, turnAround(1, 0, 0, Math.PI / 2)) : yaw;
            turn = combine(this.slopeAt(x, z), combine(turnAround(Math.cos(axis), 0, Math.sin(axis), lean), own));
        }
        measure(form, turn, extent);
        const height = extent.high - extent.low, least = more.sunk ?? between(SUNK, draw(15));
        // First it sinks deeper, then it has to be a smaller one.
        const most = Math.min(room, clearanceAt(x, z, extent.reach * Math.min(size, room / (height * (1 - DEEPEST))) * 0.85));
        const fitting = Math.min(size, most / (height * (1 - DEEPEST)));
        if (fitting < size * 0.42 || fitting < 6) {
            return undefined;
        }
        const sunk = Math.max(least, 1 - most / (height * fitting)), top = height * fitting * (1 - sunk), bedding = Math.max(0, this.field.gritAt(x, z)) * 0.45;
        return {
            id, shape, sort: form.sort, x, z, size: fitting, reach: extent.reach * fitting, turn, lift: -extent.low * fitting - sunk * height * fitting + bedding, top: top + bedding, rank: draw(10), own: draw(11),
        };
    }
    /** Lifts a stone on to the one that it has fallen on. It leans away from the middle of that one. */
    private rest(stone: Stone, below: Stone, rise: number): Stone {
        const wayX = stone.x - below.x, wayZ = stone.z - below.z, way = Math.hypot(wayX, wayZ) || 1, lean = Math.min(0.5, 0.75 * way / below.reach);
        const turn = combine(turnAround(wayZ / way, 0, -wayX / way, lean), stone.turn);
        return { ...stone, turn, lift: stone.lift + rise, top: stone.top + rise, rank: Math.max(stone.rank, leastRankOn(stone.sort, below)), on: below.id, rise, held: Math.max(below.held ?? 0, below.size < ALWAYS_SHOWN ? below.rank : 0) };
    }
    /**
     * Finds the place of a smaller stone among larger ones: on top of one of them, or at its foot where it has rolled down.
     * @param climbing Share of those that stay on top
     */
    private settle(stone: Stone, larger: readonly Stone[], climbing: number): Stone | undefined {
        let settled = stone;
        for (const other of larger) {
            if (other.id === stone.id || other.reach < stone.reach * 0.6) {
                continue;
            }
            const wayX = settled.x - other.x, wayZ = settled.z - other.z, way = Math.hypot(wayX, wayZ) || 1;
            if (way > other.reach * 0.92 + stone.reach * 0.3) {
                continue;
            }
            const rise = domeOf(other, settled.x, settled.z) * 0.82;
            if (stone.own < climbing && way < other.reach * 0.75 && rise + stone.top < this.field.roomAt(settled.x, settled.z) * 1.5) {
                return this.rest(settled, other, rise);
            }
            const out = other.reach * 0.92 + stone.reach * (0.32 + 0.4 * stone.own), x = other.x + wayX / way * out, z = other.z + wayZ / way * out;
            settled = { ...settled, x, z };
        }
        // Pushed aside it must not have ended on top of a third one, or over an edge.
        return settled === stone || !this.field.isNoPlace(settled.x, settled.z) && !larger.some((other) => other.id !== stone.id && Math.hypot(settled.x - other.x, settled.z - other.z) < other.reach * 0.62) ? settled : undefined;
    }
    private around(cx: number, cz: number, find: (x: number, z: number) => readonly Stone[]): Stone[] {
        const stones: Stone[] = [];
        for (let dz = -1; dz <= 1; dz++) {
            for (let dx = -1; dx <= 1; dx++) {
                stones.push(...find(cx + dx, cz + dz));
            }
        }
        return stones;
    }
    /** The turn that lays something along the slope of the match. */
    private slopeAt(x: number, z: number): Turn {
        const cx = Math.floor(x / TILE), cz = Math.floor(z / TILE), corners: number[] = [0, 0, 0, 0];
        if (!this.site.readCorners(cx, cz, corners)) {
            return [0, 0, 0, 1];
        }
        const [near, back, right, front] = corners, isUpper = z / TILE - cz >= x / TILE - cx;
        return leanWith((isUpper ? front - near : right - back) / TILE, (isUpper ? near - back : front - right) / TILE);
    }
    /** How much a cell rises along x and z. */
    private riseAt(cx: number, cz: number): [number, number] {
        const corners: number[] = [0, 0, 0, 0];
        this.site.readCorners(cx, cz, corners);
        const [near, back, right, front] = corners;
        return [(front - near + right - back) / 2 / TILE, (near - back + front - right) / 2 / TILE];
    }
}
function remember(memory: Map<number, readonly Stone[]>, cx: number, cz: number, find: () => readonly Stone[]): readonly Stone[] {
    const key = placeOf(cx, cz);
    let stones = memory.get(key);
    if (!stones) {
        stones = find();
        memory.set(key, stones);
    }
    return stones;
}
const placeOf = (cx: number, cz: number): number => (cx + 8) * 4096 + cz + 8;
const numberOf = (cx: number, cz: number, slot: number): number => (cz * 4096 + cx) * NUMBERS + slot;
const drawFor = (cx: number, cz: number, slot: number) => (kind: number): number => hash(cx, cz, 1000 + slot * 16 + kind);
/** Places that are spread over a cell, none too close to the next one, without any pattern. */
function spreadOut(cx: number, cz: number, i: number, count: number, draw: (kind: number) => number): [number, number] {
    const first = hash(cx, cz, 999), u = (i + 0.2 + 0.6 * draw(1)) / count, v = (first + i * 0.618034 + 0.24 * (draw(2) - 0.5)) % 1;
    return [(cx + u) * TILE, (cz + (v < 0 ? v + 1 : v)) * TILE];
}
function pick(sort: StoneSort, share: number): number {
    const shapes = listShapes(sort);
    return shapes[Math.min(shapes.length - 1, Math.floor(share * shapes.length))];
}
/** Larger stones come to rest first. */
const isBefore = (a: Stone, b: Stone): boolean => a.size > b.size || (a.size === b.size && a.id < b.id);
const gapBetween = (a: Stone, b: Stone): number => Math.hypot(a.x - b.x, a.z - b.z) - 0.72 * (a.reach + b.reach);
/** Height of the upper side of a stone at a place, as if it were a dome. */
function domeOf(stone: Stone, x: number, z: number): number {
    const way = Math.hypot(x - stone.x, z - stone.z) / stone.reach;
    return way >= 1 ? 0 : stone.top * Math.sqrt(1 - way * way);
}
