import { fnv32a } from '@/util/math';
import { RockDamageEvent } from '../event/RockDamageEvent';
import { TerrainBreachEvent } from '../event/TerrainBreachEvent';
import type { Game } from '../Game';
import { FacingUtil } from '../gameobject/unit/FacingUtil';
import type { Tile, TileCollection } from '../map/TileCollection';
import type { WarheadRules } from '../rules/WarheadRules';
import { NotifyTick } from '../trait/interface/NotifyTick';
import { LandTargeting } from '../type/LandTargeting';
import { type Cut, fromFrame } from './Cut';
import { Excavation, type MovedCells } from './Excavation';
import { DIRECTIONS, findWall, isEdge, WALL } from './findCut';
import { followSlope } from './followSlope';
import { GroundPlan, Loose } from './GroundPlan';
import { BreachCause, type Direction } from './groundTypes';
import { moveGround } from './moveGround';
import { RampPictures } from './RampPictures';
import { hitByRocks } from './rockFall';
import { addWork, CLIFF_STRENGTH, getHalfWidth, getPowerAt, getRockBlast, getStepWork, type RockBlast } from './rockPower';
import { Rocks } from './rocks';
import { createSite } from './site';
/** An explosion that rock feels. */
export interface Strike extends RockBlast {
    /** Where it went off. */
    readonly tile: Tile;
    /** Way of the shot in cells, nothing for what fell from above. */
    readonly blow?: { readonly x: number; readonly y: number };
    /** The weapon and whose it is, as in `Game.destroyObject`. */
    readonly attacker?: any;
}
/** Stages of the cracks in a wall until it falls. */
const STAGES = 4;
const NO_ROCKS: ReadonlyMap<number, string> = new Map();
/** Ticks until ground is tried again that something holds. */
const RETRY_TICKS = 30;
/**
 * How often the shape of the ground is worked out in one tick before the rest has to wait for the next one. A shell needs three at most,
 * a nuclear strike brings so many walls down that the match would stand still for a moment.
 */
const PLANS_PER_TICK = 4;
/** A wall, by the cell above it, or a cut that a strike sets in motion. */
interface Fall {
    readonly strike: Strike;
    readonly wall?: number;
    readonly cut?: Cut;
    readonly power?: number;
}
/** What a shot at a tile would work on, for the pointer and for hints. */
export interface RockState {
    /** A wall that still stands, a slope that can go on, or a single rock: a boulder, rocky ground or hard scenery. */
    readonly kind: 'wall' | 'slope' | 'rock';
    /** Share of the work that is done until it falls or goes on. */
    readonly damage: number;
    /** Something that stands there, or somebody who would be cut off, holds it at the moment. */
    readonly isHeld: boolean;
    /** It is held because it is the only way of somebody up there. */
    readonly isNeeded?: boolean;
    /** Steps until the way is level, for a slope. */
    readonly stepsLeft?: number;
}
/**
 * Cliffs that break down under fire and leave a slope, which more fire turns into a way into the high ground and through
 * it. The original game does not have this. A match only has this trait when its options say so: its state is a part of
 * the hash that players compare.
 *
 * While the shots of a tick are worked out, explosions are only noted down. The ground moves at the end of the tick, for
 * one explosion after the other. When a very big one brings many walls down, some of them fall in the next ticks.
 */
export class BreachTrait {
    private excavation?: Excavation;
    private rocks?: Rocks;
    private tiles?: TileCollection;
    private pictures?: RampPictures;
    private readonly strikes: Strike[] = [];
    /** Work done to the wall below a cell. */
    private readonly cracks = new Map<number, number>();
    /** Walls and cuts that could not move, with the tick in which they are tried again. */
    private readonly held = new Map<number | Cut, number>();
    /** Those of them that somebody needs who would be locked in. */
    private readonly needed = new Set<number | Cut>();
    /** What is about to move, one after the other. */
    private readonly falls: Fall[] = [];
    /** Plans of the ground that were made before this tick. */
    private plansBefore = 0;
    private hash = 0;
    get cuts(): readonly Cut[] {
        return this.excavation?.cuts ?? [];
    }
    /** Cells where a boulder was, with its name, or a rocky piece of ground, with nothing. */
    get brokenRocks(): ReadonlyMap<number, string> {
        return this.rocks?.broken ?? NO_ROCKS;
    }
    /** How far the wall below a tile has cracked, 0..1. */
    getDamage({ rx, ry }: Tile): number {
        return Math.min(1, (this.excavation && this.cracks.get(this.excavation.plan.indexOf(rx, ry)) || 0) / CLIFF_STRENGTH);
    }
    /** What a shot at a tile would do, nothing if it would do nothing. Only for the display. */
    describe(tile: Tile): RockState | undefined {
        if (!this.excavation) {
            return undefined;
        }
        const { rx, ry } = tile, { plan } = this.excavation, cut = this.findCut(plan.indexOf(rx, ry));
        if (cut) {
            return { kind: 'slope', damage: Math.min(1, cut.work / getStepWork(cut.progress)), isHeld: this.held.has(cut), isNeeded: this.needed.has(cut) || undefined, stepsLeft: cut.limit - cut.progress };
        }
        const walls = this.findWalls(rx, ry);
        if (walls.length) {
            return { kind: 'wall', damage: Math.min(1, Math.max(...walls.map((index) => this.cracks.get(index) ?? 0)) / CLIFF_STRENGTH), isHeld: walls.some((index) => this.held.has(index)), isNeeded: walls.some((index) => this.needed.has(index)) || undefined };
        }
        const damage = this.rocks.getDamage(tile);
        return damage === undefined ? undefined : { kind: 'rock', damage, isHeld: false };
    }
    /**
     * Where somebody on lower ground has to aim who wants to break the edge of a cliff: he cannot see it, only the wall under it.
     * @returns The cell before the wall that faces him most, nothing if there is none
     */
    findFoot({ rx, ry, z }: Tile, from: Tile): Tile | undefined {
        const rate = ({ x, y }: Direction) => x * (rx - from.rx) + y * (ry - from.ry);
        const [wall] = this.excavation && from.z < z
            ? DIRECTIONS.filter((direction) => rate(direction) > 0 && this.excavation.isBreakable(rx, ry, direction)).sort((a, b) => rate(b) - rate(a))
            : [];
        return wall && this.tiles.getByMapCoords(rx - wall.x, ry - wall.y);
    }
    /** See `Warhead.detonate`. */
    onBlast(warhead: WarheadRules, damage: number, spread: number, tile: Tile, attacker: any, game: Game): void {
        // Torpedoes, depth charges and squids work under water.
        if (attacker?.obj?.rules.landTargeting === LandTargeting.LandNotOk) {
            return;
        }
        const { ivanWarhead, c4Warhead } = game.rules.combatDamage;
        // Engineers and crates borrow the warhead of C4 without any explosion.
        const blast = getRockBlast(warhead, damage, spread, attacker?.weapon ? [ivanWarhead, c4Warhead] : [ivanWarhead]);
        // Most bullets fly where no rock is, and there are many of them.
        if (blast && !(blast.isGunfire && (this.describe(tile)?.kind ?? 'slope') === 'slope')) {
            this.strike({ ...blast, tile, attacker, blow: blast.isTotal ? undefined : findBlow(tile, attacker?.obj) });
        }
    }
    strike(strike: Strike): void {
        this.strikes.push(strike);
    }
    [NotifyTick.onTick](game: Game): void {
        this.excavation ??= this.prepare(game);
        if (this.strikes.length || this.falls.length) {
            this.plansBefore = this.excavation.plans;
            this.goOn(game);
            for (const strike of this.strikes.splice(0)) {
                this.resolve(strike, game);
            }
            this.hash = fnv32a([...this.excavation.toNumbers(), ...[...this.cracks].flat(), ...this.rocks.toNumbers()]);
        }
    }
    getHash(): number {
        return this.hash;
    }
    debugGetState(): object {
        return { cuts: this.cuts, cracks: [...this.cracks], held: [...this.held].map(([key, tick]) => [typeof key === 'number' ? key : `cut ${key.id}`, tick]),
            falls: this.falls.map(({ wall, cut, power }) => cut ? [`cut ${cut.id}`, power] : wall), rocks: this.rocks?.debugGetState() };
    }
    private prepare(game: Game): Excavation {
        const { tiles } = game.map, plan = new GroundPlan(tiles);
        this.pictures = new RampPictures(tiles);
        this.rocks = new Rocks(game, plan);
        this.tiles = tiles;
        tiles.brokenGround = {
            isWallBetween: (tile: Tile, neighbour: Tile) => {
                const index = plan.indexOf(tile.rx, tile.ry), other = plan.indexOf(neighbour.rx, neighbour.ry);
                return (plan.changed.has(index) || plan.changed.has(other)) && plan.findStep(index, other) >= WALL;
            },
            isEdge: ({ rx, ry }: Tile) => isEdge(plan, rx, ry),
            getLoose: ({ rx, ry }: Tile) => plan.changed.get(plan.indexOf(rx, ry))?.loose ?? Loose.None,
        };
        return new Excavation(createSite(game, plan));
    }
    private resolve(strike: Strike, game: Game): void {
        // Bullets do not move what lies on a slope.
        const cuts = strike.isGunfire ? [] : this.findCuts(strike);
        cuts.forEach(([cut, distance]) => this.falls.push({ strike, cut, power: getPowerAt(strike, distance) }));
        this.goOn(game);
        // What is aimed at a slope makes it longer, not wider.
        if (!cuts.length || strike.isTotal) {
            this.crack(strike, game);
            this.goOn(game);
        }
        forAround(strike, (x, y, distance) => {
            const tile = this.excavation.plan.indexOf(x, y) >= 0 && game.map.tiles.getByMapCoords(x, y);
            if (tile) {
                this.rocks.hit(tile, getPowerAt(strike, distance), strike);
            }
        });
    }
    /** Moves what is about to fall, as much of it as one tick can take. */
    private goOn(game: Game): void {
        while (this.falls.length && this.excavation.plans < this.plansBefore + PLANS_PER_TICK) {
            const { strike, wall, cut, power } = this.falls.shift();
            if (cut) {
                this.work(cut, power, strike, game);
            }
            else {
                this.collapse(wall, strike, game);
            }
        }
    }
    /** The cuts with loose ground in reach that can still go on, and how far away it is. */
    private findCuts(strike: Strike): [Cut, number][] {
        const { plan, cuts } = this.excavation, distances = new Map<Cut, number>();
        const add = (x: number, y: number, distance: number, axis?: Direction) => {
            const cut = this.findCut(plan.indexOf(x, y));
            if (cut && (!axis || Math.abs(axis.x) === Math.abs(cut.direction.x))) {
                distances.set(cut, Math.min(distance, distances.get(cut) ?? Infinity));
            }
        };
        forAround(strike, add);
        // One cell before a slope and one behind it still count, so that nobody has to aim anew after every step.
        const { rx, ry } = strike.tile;
        DIRECTIONS.forEach((axis) => add(rx + axis.x, ry + axis.y, 0, axis));
        return cuts.filter((cut) => distances.has(cut)).map((cut) => [cut, distances.get(cut)]);
    }
    /** The cut whose loose ground lies on a cell, if it can still go on. */
    private findCut(index: number): Cut | undefined {
        const { plan, cuts } = this.excavation, cell = plan.changed.get(index);
        const cut = cell && (cell.loose === Loose.Rubble || cell.loose === Loose.Gravel) ? cuts.find(({ id }) => id === cell.cut) : undefined;
        return cut && cut.progress < cut.limit ? cut : undefined;
    }
    /** The upper edges of the walls that a hit at a cell cracks. One at the foot of a wall counts as much as one on its edge. */
    private findWalls(x: number, y: number): number[] {
        const walls: number[] = [];
        for (const direction of DIRECTIONS) {
            for (const [edgeX, edgeY] of [[x, y], [x + direction.x, y + direction.y]]) {
                if (this.excavation.isBreakable(edgeX, edgeY, direction)) {
                    walls.push(this.excavation.plan.indexOf(edgeX, edgeY));
                }
            }
        }
        return walls;
    }
    private work(cut: Cut, power: number, strike: Strike, game: Game): void {
        const first = cut.progress;
        let steps = 0;
        if (this.isHeld(cut, game)) {
            return;
        }
        cut.work += power;
        while (first + steps < cut.limit && cut.work >= getStepWork(first + steps)) {
            cut.work -= getStepWork(first + steps);
            steps++;
        }
        // A big blow stops where the other side opens. The rest of its work comes after that.
        const last = this.excavation.findStepsToBack(cut, steps);
        for (; steps > last; steps--) {
            cut.work += getStepWork(first + steps - 1);
        }
        const advanced = steps ? this.excavation.advance(cut, steps) : undefined, { isNeeded } = this.excavation;
        const cells = advanced ?? (steps ? this.excavation.crush(cut) : undefined);
        if (cells) {
            const { edges, column, direction } = cut, middle = edges.length >> 1;
            this.move(first < 2 ? BreachCause.Crush : BreachCause.Advance, cells, cut, fromFrame(direction, edges[middle] + cut.progress, column + middle), strike, game);
            this.breakThrough(cut, strike, game);
            followSlope(game, this.excavation.plan, cut);
        }
        if (cut.progress === cut.limit) {
            cut.work = 0;
        }
        else if (cut.progress < first + steps) {
            // Something stands in the way. A later hit tries it again.
            cut.work = getStepWork(cut.progress) - 1;
            this.hold(cut, isNeeded, game);
        }
        else if (cut.progress < cut.limit && cut.work >= getStepWork(cut.progress)) {
            this.falls.push({ strike, cut, power: 0 });
        }
    }
    private isHeld(key: number | Cut, game: Game): boolean {
        const isWaiting = this.held.get(key) > game.currentTick;
        if (!isWaiting) {
            this.release(key);
        }
        return isWaiting;
    }
    private hold(key: number | Cut, isNeeded: boolean, game: Game): void {
        this.held.set(key, game.currentTick + RETRY_TICKS);
        isNeeded ? this.needed.add(key) : this.needed.delete(key);
    }
    private release(key: number | Cut): void {
        this.held.delete(key);
        this.needed.delete(key);
    }
    /** The slope has reached the other side of the high ground. What is left of it there cannot stand alone. */
    private breakThrough(cut: Cut, strike: Strike, game: Game): void {
        const wall = this.excavation.findBackWall(cut);
        const opened = wall && this.excavation.open(wall.x, wall.y, wall.direction, cut.edges.length >> 1);
        if (opened) {
            this.move(BreachCause.Breakthrough, opened.cells, opened.cut, wall, strike, game);
        }
    }
    private crack(strike: Strike, game: Game): void {
        const { plan } = this.excavation, distances = new Map<number, number>();
        forAround(strike, (x, y, distance) => this.findWalls(x, y).forEach((index) => distances.set(index, Math.min(distance, distances.get(index) ?? Infinity))));
        const broken: { index: number; damage: number }[] = [];
        for (const index of [...distances.keys()].filter((wall) => !this.isHeld(wall, game)).sort((a, b) => a - b)) {
            const before = this.cracks.get(index) ?? 0, damage = addWork(before, getPowerAt(strike, distances.get(index)), CLIFF_STRENGTH, strike.isGunfire);
            const stage = Math.floor(damage * STAGES / CLIFF_STRENGTH);
            this.cracks.set(index, damage);
            if (stage >= STAGES) {
                broken.push({ index, damage });
            }
            else if (stage > Math.floor(before * STAGES / CLIFF_STRENGTH)) {
                const { x, y } = plan.placeOf(index);
                game.events.dispatch(new RockDamageEvent(game.map.tiles.getByMapCoords(x, y), this.findDirection(x, y, strike), stage));
            }
        }
        broken.sort((a, b) => b.damage - a.damage || a.index - b.index).forEach(({ index }) => this.falls.push({ strike, wall: index }));
    }
    private collapse(index: number, strike: Strike, game: Game): void {
        const damage = this.cracks.get(index) ?? 0, place = this.excavation.plan.placeOf(index);
        const direction = damage >= CLIFF_STRENGTH && this.findDirection(place.x, place.y, strike);
        if (!direction) {
            // Another piece has taken this one along, or something holds it.
            return;
        }
        const opened = this.excavation.open(place.x, place.y, direction, getHalfWidth(strike));
        if (!opened) {
            // A building holds it. A later hit tries it again.
            this.cracks.set(index, CLIFF_STRENGTH - 1);
            this.hold(index, this.excavation.isNeeded, game);
            return;
        }
        this.move(BreachCause.Collapse, opened.cells, opened.cut, place, strike, game);
        this.breakThrough(opened.cut, strike, game);
        followSlope(game, this.excavation.plan, opened.cut);
        this.work(opened.cut, damage - CLIFF_STRENGTH, strike, game);
    }
    /** Into which high ground a wall breaks: along the shot, or else where it is highest. */
    private findDirection(x: number, y: number, { blow }: Strike): Direction | undefined {
        const rate = (direction: Direction) => {
            const { low, top } = findWall(this.excavation.plan, x, y, direction);
            return 100 * Math.abs(blow ? blow.x * direction.x + blow.y * direction.y : 0) + Math.max(top[0] - low[0], top[1] - low[1]);
        };
        return DIRECTIONS.filter((direction) => this.excavation.isBreakable(x, y, direction)).sort((a, b) => rate(b) - rate(a))[0];
    }
    private move(cause: BreachCause, cells: MovedCells, cut: Cut, center: { x: number; y: number }, strike: Strike, game: Game): void {
        const changes = moveGround(game, this.excavation.plan, cells, this.pictures);
        cells.forEach((index) => {
            this.cracks.delete(index);
            this.release(index);
        });
        const tile = game.map.tiles.getByMapCoords(center.x, center.y) ?? strike.tile;
        game.events.dispatch(new TerrainBreachEvent(cause, changes, tile, cut.direction, strike.blow, strike.power, cut.id));
        if (cause === BreachCause.Collapse || cause === BreachCause.Breakthrough) {
            hitByRocks(game, changes, strike.attacker);
        }
    }
}
/** The way of a shot, or the way in which a bomber flies that is right above. */
function findBlow({ rx, ry }: Tile, shooter?: any): { x: number; y: number } | undefined {
    if (!shooter?.tile) {
        return undefined;
    }
    const blow = { x: rx - shooter.tile.rx, y: ry - shooter.tile.ry };
    if (Math.abs(blow.x) + Math.abs(blow.y) > 1 || !shooter.isAircraft()) {
        return blow.x || blow.y ? blow : undefined;
    }
    const { x, y } = FacingUtil.toMapCoords(shooter.direction);
    return { x, y };
}
/** Calls back for all cells that an explosion reaches, row by row. */
function forAround({ tile, radius }: Strike, callback: (x: number, y: number, distance: number) => void): void {
    const reach = Math.floor(radius);
    for (let dy = -reach; dy <= reach; dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
            const distance = Math.sqrt(dx * dx + dy * dy);
            if (distance <= radius) {
                callback(tile.rx + dx, tile.ry + dy, distance);
            }
        }
    }
}
