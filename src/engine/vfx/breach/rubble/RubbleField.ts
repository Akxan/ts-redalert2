import type * as THREE from 'three';
import type { Cover } from '@/engine/view3d/things/Cover';
import { hash } from '@/engine/view3d/things/hash';
import { packShares } from '@/engine/view3d/model/figureNumbers';
import { SolidMaterial } from '@/engine/view3d/material/SolidMaterial';
import type { ViewPipeline } from '@/engine/view3d/pipeline/ViewPipeline';
import { BreachCause } from '@/game/breach/groundTypes';
import { EventType } from '@/game/event/EventType';
import type { TerrainBreachEvent } from '@/game/event/TerrainBreachEvent';
import { EffectsQuality, type QualityTier } from '@/performance/quality/VisualQuality';
import type { Heavy, SolidPlace, SolidSize } from '../../core/BodyPool';
import type { ModelPlaces } from '../../core/ModelPlaces';
import { Signal } from '../../core/Signal';
import type { VfxContext, VfxWorld } from '../../core/VfxContext';
import { isWood } from '../../fire/match/matchFires';
import { getBreachSeconds, LOOSENING_SECONDS } from '../breachTiming';
import { findDelays, type Grit, GritPatch, gritNow, NO_GRIT, spreadGrit } from './GritPatch';
import { TILE } from './HeapField';
import { ALWAYS_SHOWN, HeapPlan, SHOWN, type Stone } from './heapPlan';
import { HeapWorld, type Lost } from './HeapWorld';
import { combine, type Extent, measure, type Turn, turnAround } from './pose';
import { Rockfall } from './Rockfall';
import { Fabric, STONE_FRAGMENT_SHADER, STONE_VERTEX_SHADER } from './rubbleShader';
import { StoneBatch } from './StoneBatch';
import { getStoneShapes, StoneSort } from './stoneShapes';
import { FALLING, type Trip, tumble, type Tumbling } from './tumble';
/** Cells along the side of a piece of the map that is shown or not as a whole. */
const PIECE = 8;
/** Cells around moved ground in which stones may come to rest. */
const SPILL = 2;
/** Milliseconds per frame for working out where stones lie. */
const PLANNING = 1.2;
/** Seconds until a break is grey, until moss begins to grow on it, and until it is overgrown. */
const FRESH_SECONDS = 240, BARE_SECONDS = 600, MOSS_SECONDS = 2400;
/** Places in the cell of a heap where its ground is felt, and by how many world units it has to change until the heap is laid anew. */
const FEELERS: readonly (readonly [number, number])[] = [[0.2, 0.35], [0.45, 0.85], [0.6, 0.15], [0.85, 0.6]], FELT = 0.8;
/** Seconds between two looks at snow, water and moss, and at the ground. */
const COVER_STEP = 0.7;
/** World units per pixel between which one after the other of the pebbles and of the small stones gets too small to be seen, and in how many steps. */
const PEBBLES_UNTIL = [8.3, 10.8] as const, SMALL_UNTIL = [11.5, 14.5] as const, SMALL = 15, STEPS = 12;
/** Stones that are drawn at once. If more are in view the smaller ones go first. */
const MOST_STONES: Record<QualityTier, number> = {
    [EffectsQuality.Minimal]: 500, [EffectsQuality.Low]: 900, [EffectsQuality.Medium]: 1800, [EffectsQuality.High]: 3200, [EffectsQuality.Ultra]: 5000,
};
/** Squares of the gravel along the side of a cell. */
const SQUARES: Record<QualityTier, number> = {
    [EffectsQuality.Minimal]: 3, [EffectsQuality.Low]: 4, [EffectsQuality.Medium]: 6, [EffectsQuality.High]: 8, [EffectsQuality.Ultra]: 8,
};
/** How finely the gravel is painted. */
const GRAIN: Record<QualityTier, number> = {
    [EffectsQuality.Minimal]: 0, [EffectsQuality.Low]: 0, [EffectsQuality.Medium]: 1, [EffectsQuality.High]: 2, [EffectsQuality.Ultra]: 2,
};
/** Mass from which on a unit breaks and pushes stones, 1 = a soldier. */
const VEHICLE = 4;
/** What lies lower than this goes under the tracks, and is ground to dust. */
const UNDER = 15;
/** World units per second below which a unit stands, at which stones that come down there give way to its hull, and after which way at most one of them breaks between hulls and walls. */
const STANDING = 14, YIELDING = 130, YIELDED = 170;
/** World units that a stone may reach into a hull that stands. */
const TOUCHING = 3;
/** Seconds after the rock has come loose in which the first gravel shows below the dust, and after the ground lies still in which the last one does. */
const GRAVEL_FROM = 0.3, GRAVEL_UNTIL = 1.1;
/** Seconds until a crushed stone is gone. */
const CRUSHED_SECONDS = 0.35;
/** Seconds within which small stones go or come, one after the other, when the device can show fewer or more of them, and that one of them takes to come. */
const CHANGING_SECONDS = 2.5, COMING_SECONDS = 3;
/** Seconds that a stone takes to come down when the one below it has gone, and how far it hops then. */
const DROP_SECONDS = 0.7, DROP_HOP = 5;
/** World units a pushed stone turns by one radian on, and the way from one furrow to the next. */
const FURROW = 26;
const MOST_SNOW = 1.3;
/** Numbers for the line around things. The walls of the land have the last ones. */
const OUTLINES = 249;
/** Of a blast of power 1: how far it throws stones. */
const BLAST_REACH = 105, BLAST_MORE = 75;
/** Height in world units that no rim of grit gets above, however many shells come down in one place. */
const HIGHEST_RIM = 17;
/** Force of a blast from which on stones up to this size burst, how much of one is left each time, and when nothing is. */
const BURSTING = 0.72, BURSTING_SIZE = 60, LEFT = 0.62, DUST = 0.45;
/** Seconds after a blast in which the ground around it still slides. */
const SLIDING = 2.5;
/** World units that a heavy stone rolls from one print to the next, share of them in which it is in the air, and from which share of its way on it digs itself in. */
const PRINT = 24, SKIPPED = 0.42, PLOUGHING = 0.9;
/** Stones and turf that lie flat slide, they do not roll. */
const FLAT: ReadonlySet<StoneSort> = new Set([StoneSort.Slab, StoneSort.Sod, StoneSort.Paving, StoneSort.Trunk, StoneSort.Plank]);
const FENCE = /^(CAFNC|FENCE)/i;
/** A stone hits the ground. */
export interface StoneHit {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    /** Its longest half in world units, 77 = three metres across. */
    readonly size: number;
}
/** A stone as it lies or rolls at the moment. */
interface Lying {
    readonly stone: Stone;
    /** The cell whose heap it belongs to. */
    heap: Heap;
    x: number;
    z: number;
    /** Of its middle, and of the ground under it, both in the world. */
    y: number;
    floor: number;
    lift: number;
    size: number;
    /** How much of that is the stone that it rests on, 0 as soon as that one has gone. */
    rise: number;
    /** Share of it that has not been blown off. */
    left: number;
    turn: Turn;
    trip?: Trip;
    /** The moment in which it began to break. */
    crushed?: number;
    /** World units that it has been pushed since its last furrow. */
    pushed: number;
    /** World units that it has given way to hulls that stand. */
    yielded?: number;
    /** It has moved from its place, and whatever rested on it has come down. */
    hasGone?: boolean;
    /** Where it made its last print while it rolled through the meadow. */
    print?: { x: number; z: number };
}
interface Heap extends Grit {
    readonly stones: Lying[];
    /** The moment in which the rock broke. */
    born: number;
    hasGrit: boolean;
    /** The ground under it still moves until then. */
    movesUntil: number;
    /** When its gravel begins to come up, and when all of it is there. */
    gravelFrom: number;
    gravelUntil: number;
    /** Heights of the ground when it was looked at last. Craters and ruts come and go, and with them what lies there moves. */
    readonly levels: number[];
}
interface Piece {
    readonly heaps: Heap[];
    readonly x: number;
    readonly z: number;
    /** Squares of its gravel along the side of a cell. */
    squares: number;
    patch?: GritPatch;
    cover?: Cover;
    /** What the weather had left on it when it was drawn last. */
    look: number;
    isSeen: boolean;
    /** Gravel has come or gone. */
    isOutdated: boolean;
}
interface Job {
    readonly plan: HeapPlan;
    readonly cells: number[];
    readonly fall?: Rockfall;
    /** Nothing has moved. The device can show more of what lies there. */
    readonly isMore?: boolean;
}
const spot: Tumbling = { x: 0, y: 0, z: 0, turn: [0, 0, 0, 1], size: 1 }, extent: Extent = { low: 0, high: 0, reach: 0 };
/**
 * All stones and all gravel that lie on a map after rock has fallen. `breach` hears of every fall, everything else goes by
 * itself: they come down with the clock of the match, lie there as long as the ground does, are crushed and pushed aside.
 * What lies where only depends on the ground, see `HeapPlan`. How it got there is only seen, never sent.
 */
export class RubbleField implements Heavy {
    /** Every larger stone that falls on the ground, for dust and noise. */
    readonly hits = new Signal<StoneHit>();
    private ctx?: VfxContext;
    private world?: VfxWorld;
    private land?: HeapWorld;
    private pipeline?: ViewPipeline;
    private material?: SolidMaterial;
    private batches: StoneBatch[] = [];
    /** Never seen: it has the shader of the grit drawn before the match. */
    private sample?: GritPatch;
    private readonly heaps = new Map<number, Heap>();
    private readonly pieces = new Map<number, Piece>();
    private readonly jobs: Job[] = [];
    private readonly events: TerrainBreachEvent[] = [];
    /** Everything that moves. */
    private readonly moving = new Set<Lying>();
    /** Heaps on ground that has not come to rest. */
    private readonly unsettled = new Set<Heap>();
    /** Cuts whose heaviest stones have rolled away already, and things of wood that lie in the rubble. */
    private readonly rolled = new Set<number | Lost>();
    /** Numbers of stones that were crushed, or that lie in another cell now. */
    private readonly gone = new Set<number>();
    /** When the rock of a cell broke, also while the heaps are made anew. */
    private readonly births = new Map<number, number>();
    /** What was destroyed in this tick. If the ground below it has fallen it lies in the rubble. */
    private felled: Lost[] = [];
    private time = 0;
    /** Seconds of the last frame. */
    private step = 0;
    private coverClock = 0;
    private groundVersion = 0;
    private lightVersion = 0;
    private isDirty = false;
    /** Which quarter of the sinking heaps is next. */
    private turn = 0;
    private unit = 6;
    /** Of the quality for which everything lies there. */
    private tier: QualityTier = EffectsQuality.Medium;
    private readonly groundAt = (x: number, z: number): number => this.ctx.ground.groundY(x, z);
    open(ctx: VfxContext): void {
        this.close();
        this.ctx = ctx;
        ctx.bodies.heavies.add(this);
    }
    connect(world: VfxWorld): void {
        const { ctx } = this;
        if (!world.game.breachTrait) {
            return;
        }
        this.world = world;
        this.land = new HeapWorld(ctx.ground, world.game);
        this.groundVersion = ctx.ground.version;
        ctx.signals.blast.on(({ x, z, power }) => this.blast(x, z, power));
        world.on(EventType.ObjectDestroy, ({ target }) => this.fell(target));
        this.lieDown();
    }
    /** Rock has fallen or was crushed, and the ground has its new shape already. */
    breach(event: TerrainBreachEvent): void {
        this.events.push(event);
    }
    update({ dt, time }: { readonly dt: number; readonly time: number }): void {
        this.time = time;
        this.step = dt;
        if (!this.land) {
            return;
        }
        this.attach(this.world.worldScene?.pipeline);
        if (this.events.length) {
            this.plan();
        }
        this.felled.length = 0;
        if (!this.pipeline || (!this.heaps.size && !this.jobs.length)) {
            return;
        }
        this.work();
        if (dt > 0) {
            this.move();
            this.weather(dt);
        }
        if (this.groundVersion !== this.ctx.ground.version) {
            this.groundVersion = this.ctx.ground.version;
            this.makeRoom();
        }
        this.look();
    }
    /** The shaders of the stones and of the grit between them, before anything has fallen. */
    rehearse(): void {
        this.attach(this.world?.worldScene?.pipeline);
        if (this.pipeline) {
            this.sample ??= this.createPatch();
        }
    }
    /** The device was given more or less to do. All stones that it goes on showing stay as they lie, the others go and come one by one. */
    changeQuality(): void {
        if (!this.pipeline || !this.land) {
            return;
        }
        const { tier } = this.ctx.quality, shown = SHOWN[tier], cells = new Set(this.jobs.flatMap(({ cells }) => cells));
        for (const [index, heap] of this.heaps) {
            cells.add(index);
            for (const lying of heap.stones) {
                const { id, rank, sort, own } = lying.stone;
                if (id >= 0 && rank >= shown[sort] && lying.crushed === undefined) {
                    this.crush(lying, false);
                    lying.crushed += own * CHANGING_SECONDS;
                    this.gone.delete(id);
                }
            }
        }
        for (const piece of this.pieces.values()) {
            this.changeGrit(piece, SQUARES[tier], GRAIN[tier]);
        }
        if (tier > this.tier && cells.size) {
            this.jobs.push({ plan: new HeapPlan(this.land, shown), cells: [...cells], isMore: true });
        }
        this.tier = tier;
    }
    private changeGrit(piece: Piece, squares: number, grain: number): void {
        piece.patch?.setGrain(grain);
        if (squares === piece.squares) {
            return;
        }
        piece.squares = squares;
        for (const heap of piece.heaps) {
            if (heap.lies.length) {
                heap.lies = spreadGrit(heap.lies, squares);
                heap.old &&= spreadGrit(heap.old, squares);
                heap.delays &&= spreadGrit(heap.delays, squares);
            }
        }
        piece.isOutdated ||= !!piece.patch;
    }
    close(): void {
        this.detach();
        this.ctx?.bodies.heavies.delete(this);
        this.heaps.clear();
        this.pieces.clear();
        this.jobs.length = this.events.length = 0;
        this.moving.clear();
        this.unsettled.clear();
        this.rolled.clear();
        this.gone.clear();
        this.births.clear();
        this.felled.length = 0;
        this.ctx = this.world = this.land = undefined;
    }
    /** Units drive over small stones and push larger ones out of their way. */
    meet({ x, y, z, dirX, dirZ, vx, vz }: SolidPlace, { front, rear, side }: SolidSize, mass: number): void {
        const isStanding = Math.hypot(vx, vz) < STANDING;
        // Stones still get their places, and some rest on others.
        if (mass < VEHICLE || !this.heaps.size || (isStanding && this.jobs.length)) {
            return;
        }
        const reach = Math.hypot(Math.max(front, rear), side), { ground } = this.ctx;
        for (let cz = Math.floor((z - reach) / TILE); cz <= Math.floor((z + reach) / TILE); cz++) {
            for (let cx = Math.floor((x - reach) / TILE); cx <= Math.floor((x + reach) / TILE); cx++) {
                const heap = this.heaps.get(cx + cz * ground.width);
                if (!heap) {
                    continue;
                }
                // A stone that is pushed over the border goes to the end of another list.
                for (let i = heap.stones.length - 1; i >= 0; i--) {
                    const lying = heap.stones[i];
                    if ((lying.trip && !isStanding) || lying.crushed !== undefined || Math.abs(lying.y - y) > (isStanding ? 90 + lying.size : 90)) {
                        continue;
                    }
                    const wayX = lying.x - x, wayZ = lying.z - z, along = wayX * dirX + wayZ * dirZ, across = wayZ * dirX - wayX * dirZ, wide = lying.stone.reach * lying.left * 0.62;
                    if (along > front + wide || along < -rear - wide || Math.abs(across) > side + wide) {
                        continue;
                    }
                    const isLow = lying.stone.top * lying.left < UNDER || lying.stone.sort === StoneSort.Heap, sign = across < 0 ? -1 : 1, beside = side + wide - Math.abs(across);
                    if (isStanding) {
                        const ahead = (along < 0 ? rear + along : front - along) + wide, isBeside = beside < ahead, way = along < 0 ? -1 : 1;
                        isLow || this.giveWay(lying, isBeside ? -dirZ * sign : dirX * way, isBeside ? dirX * sign : dirZ * way, Math.min(beside, ahead));
                    }
                    else if (isLow) {
                        this.press(lying, across, side);
                    }
                    else {
                        this.push(lying, -dirZ * sign, dirX * sign, Math.min(beside, 7), sign);
                    }
                }
            }
        }
    }
    /** Under a track a stone breaks, between the tracks it stays. */
    private press(lying: Lying, across: number, side: number): void {
        const { stone } = lying, isUnderTrack = Math.abs(across) > side * 0.35;
        if (!isUnderTrack) {
            return;
        }
        if (stone.sort === StoneSort.Heap || stone.sort === StoneSort.Sod) {
            // Pressed into the ground, a little deeper every time.
            const deepest = stone.lift - stone.top * 0.75;
            if (lying.lift > deepest) {
                lying.lift = Math.max(deepest, lying.lift - 0.7);
                lying.y = lying.floor + lying.lift;
                this.isDirty = true;
            }
            return;
        }
        this.crush(lying, stone.size > 16);
    }
    /** Rock comes down where a vehicle stands: it lands beside the hull, and what finds no room there breaks. */
    private giveWay(lying: Lying, wayX: number, wayZ: number, deep: number): void {
        const step = Math.min(deep, YIELDING * this.step), yielded = lying.yielded ?? 0;
        if (deep < TOUCHING || !step) {
            return;
        }
        if (yielded < YIELDED && this.push(lying, wayX, wayZ, step, 1)) {
            lying.yielded = yielded + step;
        }
        else if (!lying.trip) {
            this.crush(lying);
        }
    }
    /** @param spin To which side something flat turns while it slides. @returns False where it has no room */
    private push(lying: Lying, wayX: number, wayZ: number, step: number, spin: number): boolean {
        const { ctx } = this, x = lying.x + wayX * step, z = lying.z + wayZ * step;
        // It gives way until it leans against a wall or lies at the water.
        if (Math.abs(ctx.ground.mapY(x, z) - ctx.ground.mapY(lying.x, lying.z)) > 60 || ctx.ground.hasRoof(x, z) || ctx.ground.isAwash(x, z)) {
            return false;
        }
        this.letDown(lying);
        // Pushed off the one below it, it slides down beside it.
        const sunk = Math.min(lying.rise, step * 1.5);
        lying.rise -= sunk;
        lying.lift -= sunk;
        lying.x = x;
        lying.z = z;
        lying.turn = combine(FLAT.has(lying.stone.sort) ? turnAround(0, 1, 0, spin * step / lying.size * 0.3) : turnAround(wayZ, 0, -wayX, step / lying.size * 0.55), lying.turn);
        this.rehome(lying);
        this.settle(lying);
        this.isDirty = true;
        // Nothing is ploughed by what is still in the air.
        lying.pushed += lying.trip ? 0 : step;
        if (lying.pushed > FURROW) {
            lying.pushed = 0;
            ctx.terrain.press(x, z, wayX, wayZ, FURROW, lying.stone.reach * 0.4, 2);
            ctx.kit.burst(ctx.kit.dust, ctx.amount(0.8), x, lying.floor + 5, z, 40, 40, 0.7, ctx.kit.surfaceRow(ctx.ground.surfaceAt(x, z)));
        }
        return true;
    }
    private crush(lying: Lying, isSeen = true): void {
        if (lying.crushed !== undefined) {
            return;
        }
        this.letDown(lying);
        lying.crushed = this.time;
        this.gone.add(lying.stone.id);
        lying.trip = undefined;
        this.moving.add(lying);
        if (isSeen) {
            this.splinter(lying);
        }
    }
    /** What rested on a stone that leaves its place comes down. */
    private letDown(below: Lying): void {
        if (below.hasGone) {
            return;
        }
        below.hasGone = true;
        const { width } = this.ctx.ground, cx = Math.floor(below.stone.x / TILE), cz = Math.floor(below.stone.z / TILE);
        for (let dz = -1; dz <= 1; dz++) {
            for (let dx = -1; dx <= 1; dx++) {
                for (const lying of this.heaps.get(cx + dx + (cz + dz) * width)?.stones ?? []) {
                    if (lying.rise > 0 && lying.stone.on === below.stone.id && lying.crushed === undefined) {
                        this.drop(lying);
                    }
                }
            }
        }
    }
    private drop(lying: Lying): void {
        const { x, y, z, trip } = lying;
        this.letDown(lying);
        lying.lift -= lying.rise;
        lying.rise = 0;
        if (!trip) {
            lying.trip = { x, y, z, start: this.time, seconds: DROP_SECONDS, hop: DROP_HOP, hops: 1, wayX: 1, wayZ: 0, angle: 0, arc: 0, emerges: false, hasHit: false };
            this.moving.add(lying);
        }
    }
    private splinter({ x, y, z, size }: Lying): void {
        const { ctx } = this;
        if (ctx.view.contains(x, y, z, 30)) {
            const row = ctx.palette.row('dust');
            ctx.kit.burst(ctx.kit.dust, ctx.amount(0.5 + size / 40), x, y, z, 50, 60, 0.6 + size / 90, row);
            ctx.kit.burst(ctx.kit.chip, ctx.amount(0.6 + size / 28), x, y + 4, z, 120, 170, 0.8, row);
        }
    }
    /** An explosion throws the small ones away, shakes the large ones, and leaves a hole. */
    private blast(atX: number, atZ: number, power: number): void {
        if (!this.heaps.size) {
            return;
        }
        const { ground } = this.ctx, reach = Math.min(620, BLAST_REACH * Math.sqrt(power) + BLAST_MORE), cells = Math.ceil(reach / TILE);
        const middleX = Math.floor(atX / TILE), middleZ = Math.floor(atZ / TILE);
        for (let cz = middleZ - cells; cz <= middleZ + cells; cz++) {
            for (let cx = middleX - cells; cx <= middleX + cells; cx++) {
                const heap = this.heaps.get(cx + cz * ground.width);
                if (!heap) {
                    continue;
                }
                this.unsettle(heap, SLIDING);
                this.blowGrit(heap, atX, atZ, reach);
                // What flies far belongs to another heap from now on.
                for (const lying of [...heap.stones]) {
                    this.throwAway(lying, atX, atZ, reach);
                }
            }
        }
    }
    private throwAway(lying: Lying, atX: number, atZ: number, reach: number): void {
        const wayX = lying.x - atX, wayZ = lying.z - atZ, way = Math.hypot(wayX, wayZ) || 1, force = 1 - way / reach, { stone } = lying;
        if (force <= 0 || lying.trip || lying.crushed !== undefined) {
            return;
        }
        const draw = (kind: number) => hash(Math.round(lying.x), Math.round(lying.z), 700 + kind);
        if (force > BURSTING && draw(0) < 0.75 && lying.size < BURSTING_SIZE) {
            if (lying.left * LEFT < DUST || stone.sort === StoneSort.Heap) {
                this.crush(lying);
                return;
            }
            this.splinter(lying);
            this.letDown(lying);
            lying.left *= LEFT;
            lying.lift *= LEFT;
            lying.rise *= LEFT;
            lying.size = stone.size * lying.left;
        }
        // The heavier it is the less it moves.
        const far = force * reach * Math.min(1, 26 / lying.size) * (0.45 + 0.8 * draw(1));
        if (far < 7) {
            return;
        }
        const { ground } = this.ctx, turnBy = (draw(2) - 0.5) * 0.9, sin = Math.sin(turnBy), cos = Math.cos(turnBy);
        const outX = (wayX * cos - wayZ * sin) / way, outZ = (wayX * sin + wayZ * cos) / way, x = lying.x + outX * far, z = lying.z + outZ * far;
        if (Math.abs(ground.mapY(x, z) - ground.mapY(lying.x, lying.z)) > 110 || ground.isAwash(x, z)) {
            return;
        }
        // Turned over by half a turn each time, so that it lies as flat as before.
        this.letDown(lying);
        lying.lift -= lying.rise;
        lying.rise = 0;
        const from = { x: lying.x, y: lying.y, z: lying.z }, angle = stone.sort === StoneSort.Heap ? 0 : Math.PI * Math.min(3, Math.round(far / lying.size / 2));
        lying.x = x;
        lying.z = z;
        if (angle) {
            lying.turn = combine(turnAround(outZ, 0, -outX, angle), lying.turn);
            measure(getStoneShapes()[stone.shape], lying.turn, extent);
            lying.lift = (-extent.low - 0.16 * (extent.high - extent.low)) * lying.size;
        }
        this.rehome(lying);
        lying.trip = {
            ...from, start: this.time, seconds: 0.45 + far / 420, hop: Math.min(26, far * 0.12), hops: 2, wayX: outX, wayZ: outZ, angle, arc: Math.min(130, far * 0.42), emerges: false, hasHit: false,
        };
        this.moving.add(lying);
    }
    private blowGrit(heap: Heap, atX: number, atZ: number, reach: number): void {
        const row = Math.round(Math.sqrt(heap.lies.length)), step = TILE / (row - 1);
        heap.lies.forEach((lies, i) => {
            const way = Math.hypot(heap.cx * TILE + (i % row) * step - atX, heap.cz * TILE + Math.floor(i / row) * step - atZ) / reach;
            // Out of the hole, on to its rim.
            // The higher the rim is already, the less of what falls on it stays there: grit slides down and does not grow into towers.
            const moved = way < 0.45 ? -14 * (1 - way / 0.45) : way < 0.9 && lies > -4 ? 5 * (1 - Math.abs(way - 0.62) / 0.28) * Math.max(0, 1 - lies / HIGHEST_RIM) : 0;
            heap.lies[i] = Math.max(-20, lies + moved);
        });
    }
    /** Begins to work out what lies there after all falls of this tick. */
    private plan(): void {
        const { ctx, land, time } = this, events = this.events.splice(0), fall = new Rockfall(ctx.ground, land.cuts, time), cells = new Map<number, number>();
        for (const event of events) {
            land.note(event.cells);
            fall.note(event);
            land.lost.push(...this.felled.filter(({ cx, cz }) => event.cells.some(({ tile: { rx, ry } }) => rx === cx && ry === cz)));
            const { center, cause } = event, calm = getBreachSeconds(cause) + 0.1;
            // Below a single rock the ground is as it was.
            for (const { rx, ry } of [center, ...event.cells.map(({ tile }) => tile)]) {
                for (let dz = -SPILL; dz <= SPILL; dz++) {
                    for (let dx = -SPILL; dx <= SPILL; dx++) {
                        const index = land.indexOf(rx + dx, ry + dz), far = Math.hypot(rx + dx - center.rx, ry + dz - center.ry);
                        if (index >= 0) {
                            cells.set(index, Math.min(far, cells.get(index) ?? Infinity));
                        }
                    }
                }
                const heap = this.heaps.get(rx + ry * ctx.ground.width);
                heap && this.unsettle(heap, calm);
            }
            // A stone that lay there alone has burst, nothing else has moved.
            cause === BreachCause.Rock && land.crumble(center.rx, center.ry);
        }
        // From the middle outwards, so that the first stones are ready when the rock begins to move.
        this.jobs.push({ plan: new HeapPlan(land, SHOWN[ctx.quality.tier]), cells: [...cells.keys()].sort((a, b) => cells.get(b) - cells.get(a)), fall });
    }
    /** Remembers trees and fences until it is known whether the ground has taken them along. */
    private fell(thing: any): void {
        const isTree = thing.isTerrain() && isWood(thing), sort = isTree ? StoneSort.Trunk : thing.isOverlay() && FENCE.test(thing.name ?? '') ? StoneSort.Plank : undefined;
        if (sort !== undefined && thing.tile) {
            this.felled.push({ sort, cx: thing.tile.rx, cz: thing.tile.ry });
        }
    }
    /** Lets everything lie that a match has broken until now, without any fall. */
    private lieDown(): void {
        const { land, ctx } = this;
        this.tier = ctx.quality.tier;
        this.clear();
        if (!land || !this.pipeline) {
            return;
        }
        land.readAll();
        const cells = new Set<number>(), { width } = ctx.ground;
        for (const index of land.cells) {
            for (let dz = -SPILL; dz <= SPILL; dz++) {
                for (let dx = -SPILL; dx <= SPILL; dx++) {
                    cells.add(land.indexOf(index % width + dx, Math.floor(index / width) + dz));
                }
            }
        }
        cells.delete(-1);
        if (cells.size) {
            this.jobs.push({ plan: new HeapPlan(land, SHOWN[ctx.quality.tier]), cells: [...cells] });
        }
    }
    private clear(): void {
        for (const piece of this.pieces.values()) {
            piece.patch?.dispose();
        }
        this.pieces.clear();
        this.heaps.clear();
        this.jobs.length = 0;
        this.moving.clear();
        this.unsettled.clear();
        this.rolled.clear();
        this.gone.clear();
        this.isDirty = true;
    }
    private work(): void {
        const end = performance.now() + PLANNING;
        while (this.jobs.length && performance.now() < end) {
            const [job] = this.jobs, index = job.cells.pop();
            if (index === undefined) {
                this.jobs.shift();
                this.rollOut(job);
                continue;
            }
            const { width } = this.ctx.ground, cx = index % width, cz = Math.floor(index / width);
            // One thing after the other, or the first cell of a heap would take a whole frame.
            if (job.plan.prepare(cx, cz)) {
                job.cells.push(index);
                continue;
            }
            job.isMore ? this.layMore(cx, cz, job.plan.stonesOf(cx, cz)) : this.lay(cx, cz, job.plan.stonesOf(cx, cz), job);
        }
    }
    /** Small stones come up between those that lie there. */
    private layMore(cx: number, cz: number, stones: readonly Stone[]): void {
        const heap = this.heaps.get(cx + cz * this.ctx.ground.width);
        if (!heap) {
            return;
        }
        const known = new Set(heap.stones.map(({ stone: { id }, crushed }) => (crushed === undefined ? id : NaN)));
        for (const stone of stones) {
            if (!this.hasPlace(stone) || known.has(stone.id) || this.gone.has(stone.id)) {
                continue;
            }
            const { x, z, own } = stone;
            this.put(heap, stone, {
                x, y: this.groundAt(x, z) + stone.lift, z, start: this.time + own * CHANGING_SECONDS, seconds: COMING_SECONDS, hop: 0, hops: 1, wayX: 1, wayZ: 0, angle: 0, arc: 0, emerges: true, hasHit: true,
            });
        }
    }
    /** The device can show it, and nobody has built there. */
    private hasPlace({ x, z, sort, rank }: Stone): boolean {
        return rank < SHOWN[this.ctx.quality.tier][sort] && !this.ctx.ground.hasRoof(x, z);
    }
    private rollOut({ plan, fall }: Job): void {
        const put = (stone: Stone, trip?: Trip): Lying => this.put(this.heapAt(Math.floor(stone.x / TILE), Math.floor(stone.z / TILE)), stone, trip);
        for (const cut of this.land.cuts) {
            if (!this.rolled.has(cut.id)) {
                this.rolled.add(cut.id);
                for (const stone of plan.rollersOf(cut)) {
                    const lying = put(stone, fall?.release(stone, cut));
                    lying.print = { x: Infinity, z: 0 };
                }
            }
        }
        for (const lost of this.land.lost) {
            const stone = this.rolled.has(lost) ? undefined : plan.wreckOf(lost);
            this.rolled.add(lost);
            stone && put(stone, fall?.release(stone));
        }
    }
    /** Replaces what lies on a cell. What stays the same stays where it is. */
    private lay(cx: number, cz: number, planned: readonly Stone[], { plan, fall }: Job): void {
        const known = this.heaps.get(cx + cz * this.ctx.ground.width), { ctx: { ground, quality } } = this, isBuiltOver = ground.hasRoof((cx + 0.5) * TILE, (cz + 0.5) * TILE);
        const lies = isBuiltOver ? undefined : plan.gritOf(cx, cz, SQUARES[quality.tier]), stones = planned.filter((stone) => this.hasPlace(stone));
        if (!known && !stones.length && !lies) {
            return;
        }
        const heap = known ?? this.heapAt(cx, cz), olds = new Map(heap.stones.filter(({ stone, crushed }) => stone.id >= 0 && crushed === undefined).map((lying) => [lying.stone.id, lying]));
        const isBroken = fall?.hasMoved(cx, cz);
        if (isBroken) {
            heap.born = this.time;
            this.births.set(cx + cz * this.ctx.ground.width, heap.born);
            this.unsettle(heap, fall.calm);
        }
        const news: Stone[] = [];
        for (const stone of stones) {
            const old = olds.get(stone.id);
            this.gone.delete(stone.id);
            if (old?.stone.shape === stone.shape) {
                olds.delete(stone.id);
                this.shift(heap, old, stone);
            }
            else {
                news.push(stone);
            }
        }
        const lost = [...olds.values()];
        lost.forEach((lying) => this.crush(lying));
        for (const stone of news) {
            // Large ones burst into the small ones that lie there now.
            const source = isBroken && lost.length ? lost[Math.floor(stone.own * lost.length)] : undefined;
            this.put(heap, stone, source ? fall.burst(stone, source) : fall?.release(stone));
        }
        if (lies || heap.hasGrit) {
            const next = lies ?? new Float32Array(heap.lies.length).fill(NO_GRIT);
            fall && this.growGravel(heap, next, fall.calm);
            heap.lies = next;
            this.pieceOf(heap).isOutdated ||= heap.hasGrit !== !!lies;
            heap.hasGrit = !!lies;
            this.unsettle(heap, fall ? heap.gravelUntil - this.time : 0.05);
        }
        this.isDirty = true;
    }
    /** Gravel is not there at once: it runs out from below the dust while the ground sinks. */
    private growGravel(heap: Heap, next: Float32Array, calm: number): void {
        const { time } = this;
        heap.old = heap.lies.length === next.length ? heap.lies.map((_, i) => gritNow(heap, i)) : undefined;
        heap.delays = findDelays(heap, next);
        heap.grown = 0;
        heap.gravelFrom = time + LOOSENING_SECONDS + GRAVEL_FROM;
        heap.gravelUntil = time + calm + GRAVEL_UNTIL;
    }
    private put(heap: Heap, stone: Stone, trip?: Trip): Lying {
        const lying: Lying = { stone, heap, x: stone.x, z: stone.z, y: 0, floor: 0, lift: stone.lift, rise: stone.rise ?? 0, size: stone.size, left: 1, turn: [...stone.turn], trip, pushed: 0 };
        this.settle(lying);
        heap.stones.push(lying);
        trip && this.moving.add(lying);
        this.isDirty = true;
        return lying;
    }
    /** The same stone lies a little differently on its new ground. */
    private shift(heap: Heap, old: Lying, stone: Stone): void {
        // Whoever has been pushed or thrown stays as he lies now.
        const isMoved = old.x !== old.stone.x || old.z !== old.stone.z || old.rise < (old.stone.rise ?? 0);
        const pose = isMoved ? {} : { lift: stone.lift * old.left, rise: (stone.rise ?? 0) * old.left, turn: [...stone.turn] as Turn };
        const at = heap.stones.indexOf(old), next: Lying = { ...old, stone, ...pose };
        heap.stones[at] = next;
        this.moving.delete(old) && this.moving.add(next);
        this.settle(next);
    }
    private settle(lying: Lying): void {
        lying.floor = this.groundAt(lying.x, lying.z);
        lying.y = lying.floor + lying.lift;
    }
    /** It has crossed the border to another cell. */
    private rehome(lying: Lying): void {
        const cx = Math.floor(lying.x / TILE), cz = Math.floor(lying.z / TILE), { heap } = lying;
        if (cx !== heap.cx || cz !== heap.cz) {
            this.remove(lying);
            this.gone.add(lying.stone.id);
            lying.heap = this.heapAt(cx, cz);
            lying.heap.stones.push(lying);
        }
    }
    private unsettle(heap: Heap, seconds: number): void {
        heap.movesUntil = Math.max(heap.movesUntil, this.time + seconds);
        this.unsettled.add(heap);
    }
    private heapAt(cx: number, cz: number): Heap {
        const { width } = this.ctx.ground, index = cx + cz * width;
        let heap = this.heaps.get(index);
        if (!heap) {
            // What has always lain there is grey.
            const born = this.births.get(index) ?? (this.time > 5 ? this.time : -FRESH_SECONDS);
            heap = { cx, cz, lies: new Float32Array(0), stones: [], born, hasGrit: false, grown: 1, gravelFrom: 0, gravelUntil: 0, movesUntil: 0, levels: FEELERS.map(() => 0) };
            this.heaps.set(index, heap);
            this.pieceOf(heap).heaps.push(heap);
        }
        return heap;
    }
    private pieceOf({ cx, cz }: Heap): Piece {
        const px = Math.floor(cx / PIECE), pz = Math.floor(cz / PIECE), key = px + pz * 1024;
        let piece = this.pieces.get(key);
        if (!piece) {
            piece = { heaps: [], x: (px + 0.5) * PIECE * TILE, z: (pz + 0.5) * PIECE * TILE, squares: SQUARES[this.ctx.quality.tier], cover: this.expose(), look: 0, isSeen: false, isOutdated: false };
            this.pieces.set(key, piece);
        }
        return piece;
    }
    /** Snow, rain and dust on stones as on all other things of the 3D view. */
    private expose(): Cover | undefined {
        return (this.ctx as VfxContext & { readonly models: ModelPlaces }).models.source?.expose(MOST_SNOW);
    }
    private move(): void {
        const { time, moving, unsettled } = this;
        for (const lying of moving) {
            this.advance(lying);
        }
        this.isDirty ||= moving.size > 0;
        this.turn = (this.turn + 1) % 4;
        for (const heap of unsettled) {
            const isLast = time > heap.movesUntil, piece = this.pieceOf(heap);
            // What sinks slowly need not follow in every picture, and what nobody sees only in the end.
            if (!isLast && (!piece.isSeen || (heap.cx + heap.cz) % 2 !== this.turn % 2)) {
                continue;
            }
            for (const lying of heap.stones) {
                lying.trip || this.settle(lying);
            }
            heap.grown = heap.grown < 1 ? Math.min(1, Math.max(0, (time - heap.gravelFrom) / (heap.gravelUntil - heap.gravelFrom))) : 1;
            // Gravel has many corners. Half as often is enough for it.
            if (isLast || (heap.cx + heap.cz) % 4 === this.turn) {
                piece.isOutdated || piece.patch?.refresh(heap);
            }
            if (isLast) {
                unsettled.delete(heap);
                heap.old = heap.delays = undefined;
            }
            this.isDirty ||= piece.isSeen;
        }
    }
    private advance(lying: Lying): void {
        const { trip, stone, crushed } = lying;
        if (crushed !== undefined) {
            const share = Math.min(1, Math.max(0, this.time - crushed) / CRUSHED_SECONDS);
            lying.size = stone.size * lying.left * (1 - share * share);
            lying.y = lying.floor + lying.lift * (1 - share);
            if (share === 1) {
                this.moving.delete(lying);
                this.remove(lying);
            }
            return;
        }
        const share = (this.time - trip.start) / trip.seconds;
        if (share >= 1) {
            lying.trip = undefined;
            this.settle(lying);
            this.moving.delete(lying);
        }
        else if (share > FALLING) {
            if (!trip.hasHit) {
                trip.hasHit = true;
                this.hit(lying, trip);
            }
            lying.print && this.printInto(lying, trip, share);
        }
    }
    /** A block that rolls through the meadow strikes it with its edges: dents of all sizes with gaps between them, and at the end it ploughs a little. */
    private printInto(lying: Lying, trip: Trip, share: number): void {
        const { ctx } = this, { print, stone: { reach } } = lying, force = (share - FALLING) / (1 - FALLING);
        tumble(trip, share, lying, this.groundAt, spot);
        const { x, z } = spot;
        if (Math.hypot(x - print.x, z - print.z) < PRINT || this.land.looseOf(Math.floor(x / TILE), Math.floor(z / TILE))) {
            return;
        }
        print.x = x;
        print.z = z;
        const draw = (kind: number) => hash(Math.round(x), Math.round(z), 740 + kind), isPloughing = force > PLOUGHING;
        if (!isPloughing && draw(0) < SKIPPED) {
            return;
        }
        // The edge that comes down lies across its way, here more and there less.
        const turn = (draw(1) - 0.5) * 1.5, cos = Math.cos(turn), sin = Math.sin(turn), aside = (draw(2) - 0.5) * reach * 0.5;
        ctx.terrain.press(x - trip.wayZ * aside, z + trip.wayX * aside, trip.wayX * cos - trip.wayZ * sin, trip.wayZ * cos + trip.wayX * sin,
            PRINT * (0.35 + 0.5 * draw(3)), reach * (0.12 + 0.24 * draw(4)), isPloughing ? 7 : 2 + 6 * draw(5));
        ctx.kit.burst(ctx.kit.dust, ctx.amount(0.9), x, this.groundAt(x, z) + 6, z, 60, 50, 0.9, ctx.kit.surfaceRow(ctx.ground.surfaceAt(x, z)));
    }
    private hit({ stone: { size, lift }, x, z }: Lying, trip: Trip): void {
        if (size < 20) {
            return;
        }
        const { ctx } = this, atX = trip.x + (x - trip.x) * 0.3, atZ = trip.z + (z - trip.z) * 0.3, y = this.groundAt(atX, atZ);
        if (ctx.view.contains(atX, y + lift, atZ, 60)) {
            ctx.kit.burst(ctx.kit.dust, ctx.amount(0.3 + size / 70), atX, y + 6, atZ, 90, 45, 0.8 + size / 80, ctx.palette.row('dust'));
            this.hits.emit({ x: atX, y, z: atZ, size });
        }
    }
    private remove(lying: Lying): void {
        const { stones } = lying.heap, at = stones.indexOf(lying);
        at >= 0 && stones.splice(at, 1);
    }
    /** Something was built where stones lay. */
    private makeRoom(): void {
        const { ground } = this.ctx;
        for (const heap of this.heaps.values()) {
            // Some stones lie just beyond the border of their cell.
            heap.stones.forEach((lying) => ground.hasRoof(lying.x, lying.z) && this.crush(lying, false));
            if (heap.hasGrit && ground.hasRoof((heap.cx + 0.5) * TILE, (heap.cz + 0.5) * TILE)) {
                heap.hasGrit = false;
                this.pieceOf(heap).isOutdated = true;
            }
        }
    }
    private weather(dt: number): void {
        this.coverClock += dt;
        if (this.coverClock < COVER_STEP) {
            return;
        }
        const { version } = this.ctx.light, isRelit = version !== this.lightVersion;
        this.lightVersion = version;
        this.isDirty ||= isRelit;
        for (const piece of this.pieces.values()) {
            piece.cover ??= this.expose();
            piece.cover?.update(this.coverClock);
            const { snow, ice, wet, dust } = piece.cover ?? BARE, age = this.findAge(piece.heaps[0]);
            this.cover(piece);
            isRelit && !piece.isOutdated && piece.patch?.refresh();
            const look = packLook(snow, ice, wet, dust, age);
            this.isDirty ||= piece.isSeen && look !== piece.look;
            piece.look = look;
            piece.isSeen && this.feel(piece);
        }
        this.coverClock = 0;
    }
    /** Shows on the grit of a piece what the weather has left there. */
    private cover({ patch, cover, heaps }: Piece): void {
        if (patch) {
            const { snow, ice, wet, dust } = cover ?? BARE;
            patch.cover.value.set(snow, ice, wet, dust);
            patch.old.value = Math.max(0, -this.findAge(heaps[0]));
        }
    }
    /** Lets everything lie down again where the ground is no longer as it was. */
    private feel({ heaps }: Piece): void {
        for (const heap of heaps) {
            let change = 0;
            FEELERS.forEach(([dx, dz], i) => {
                const level = this.groundAt((heap.cx + dx) * TILE, (heap.cz + dz) * TILE);
                change += Math.abs(level - heap.levels[i]);
                heap.levels[i] = level;
            });
            change > FELT && this.unsettle(heap, COVER_STEP);
        }
    }
    /** 1 for a fresh break .. 0 for a grey one .. -1 for one that is covered with moss. */
    private findAge({ born }: Heap): number {
        const age = this.time - born;
        return age < FRESH_SECONDS ? 1 - age / FRESH_SECONDS : -Math.min(1, Math.max(0, age - BARE_SECONDS) / MOSS_SECONDS);
    }
    /** Shows what is in view, and only sends it to the graphics card when it is not the same as before. */
    private look(): void {
        const { view, ground } = this.ctx, half = PIECE * TILE / 2;
        const unit = this.pipeline.uniforms.uPixel3.value.x;
        this.isDirty ||= shareLeft(unit, PEBBLES_UNTIL) !== shareLeft(this.unit, PEBBLES_UNTIL) || shareLeft(unit, SMALL_UNTIL) !== shareLeft(this.unit, SMALL_UNTIL);
        this.unit = unit;
        for (const piece of this.pieces.values()) {
            const isSeen = view.contains(piece.x, ground.mapY(piece.x, piece.z), piece.z, half * 0.19 + 60);
            if (piece.isOutdated && isSeen) {
                this.buildPatch(piece);
            }
            if (piece.patch) {
                piece.patch.mesh.visible = isSeen && !piece.patch.isEmpty;
            }
            if (isSeen !== piece.isSeen) {
                piece.isSeen = isSeen;
                this.isDirty = true;
                isSeen && this.feel(piece);
            }
        }
        if (this.isDirty) {
            this.isDirty = false;
            this.show();
        }
    }
    private createPatch(): GritPatch {
        const { ctx, pipeline } = this, patch = new GritPatch(ctx!.ground, ctx!.light, pipeline!.uniforms, GRAIN[ctx!.quality.tier]);
        pipeline!.land.add(patch.mesh);
        return patch;
    }
    private buildPatch(piece: Piece): void {
        if (!piece.patch) {
            piece.patch = this.createPatch();
            // At once: until the next look at the weather it would lie there full of dust.
            this.cover(piece);
        }
        piece.isOutdated = false;
        piece.patch.build(piece.heaps.filter(({ hasGrit }) => hasGrit), piece.squares);
    }
    private show(): void {
        const { batches, pieces, time, unit } = this, pebbles = shareLeft(unit, PEBBLES_UNTIL), small = shareLeft(unit, SMALL_UNTIL);
        let count = 0;
        for (const { isSeen, heaps } of pieces.values()) {
            count += isSeen ? heaps.reduce((sum, { stones }) => sum + stones.length, 0) : 0;
        }
        const share = Math.min(1, MOST_STONES[this.ctx.quality.tier] / Math.max(1, count));
        batches.forEach((batch) => batch.begin());
        for (const { isSeen, heaps, cover } of pieces.values()) {
            if (!isSeen) {
                continue;
            }
            const cold = cover ? packShares(cover.snow, cover.ice) : 0, moist = cover ? packShares(cover.wet, cover.dust) : 0;
            for (const heap of heaps) {
                const age = this.findAge(heap);
                for (const lying of heap.stones) {
                    const { stone, trip } = lying;
                    if ((trip && time < trip.start) || (stone.sort === StoneSort.Heap ? stone.own >= pebbles : stone.size < SMALL && stone.own >= small)
                        || (stone.size < ALWAYS_SHOWN && Math.max(stone.rank, stone.held ?? 0) > share)) {
                        continue;
                    }
                    this.write(lying, batches[stone.shape], age, cold, moist);
                }
            }
        }
        batches.forEach((batch) => batch.end());
    }
    private write(lying: Lying, batch: StoneBatch, age: number, cold: number, moist: number): void {
        const { stone, trip } = lying, at = batch.add(), { values } = batch;
        let { x, y, z, turn, size } = lying;
        if (trip) {
            tumble(trip, Math.min(1, (this.time - trip.start) / trip.seconds), lying, this.groundAt, spot);
            ({ x, y, z, turn } = spot);
            size *= spot.size;
        }
        values[at] = x;
        values[at + 1] = y;
        values[at + 2] = z;
        values[at + 3] = size;
        values[at + 4] = turn[0];
        values[at + 5] = turn[1];
        values[at + 6] = turn[2];
        values[at + 7] = turn[3];
        values[at + 8] = stone.own;
        values[at + 9] = age;
        values[at + 10] = cold;
        values[at + 11] = moist;
        values[at + 12] = trip ? -1000 : lying.floor;
        values[at + 13] = 1 + Math.floor(stone.own * OUTLINES);
        values[at + 14] = stone.sort === StoneSort.Paving ? Fabric.Asphalt : Fabric.Wood;
        values[at + 15] = this.ctx.light.tintAt(x, z);
    }
    /** The 3D view comes and goes, and with it everything that belongs to its graphics card. */
    private attach(pipeline: ViewPipeline | undefined): void {
        if (pipeline === this.pipeline) {
            return;
        }
        this.detach();
        this.pipeline = pipeline;
        if (pipeline) {
            const { uPixel3 } = pipeline.uniforms;
            const material = this.material = new SolidMaterial({ vertex: STONE_VERTEX_SHADER, fragment: STONE_FRAGMENT_SHADER, uniforms: { uPixel3 } });
            this.batches = getStoneShapes().map((shape) => new StoneBatch(shape, material));
            pipeline.solids.add(...this.batches.map(({ mesh }) => mesh as THREE.Object3D));
            this.lieDown();
        }
    }
    private detach(): void {
        this.clear();
        this.batches.forEach((batch) => batch.dispose());
        this.batches = [];
        this.sample?.dispose();
        this.sample = undefined;
        this.material?.dispose();
        this.material = this.pipeline = undefined;
    }
}
const BARE = { snow: 0, ice: 0, wet: 0, dust: 0 };
/** Another number as soon as one of them has changed so much that one could see it. */
const packLook = (snow: number, ice: number, wet: number, dust: number, age: number): number => [snow, ice, wet, dust, age + 1].reduce((sum, share) => sum * 61 + Math.round(share * 30), 0);
const shareLeft = (unit: number, [from, to]: readonly [number, number]): number => Math.round(Math.min(1, Math.max(0, (to - unit) / (to - from))) * STEPS) / STEPS;
/** The rubble of the match that is on. */
export const rubbleField = new RubbleField();
