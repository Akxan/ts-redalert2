import { ObjectType } from '@/engine/type/ObjectType';
import { HordeEvent, HordeNews } from '@/game/event/HordeEvent';
import { Infantry } from '@/game/gameobject/Infantry';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { WaitTicksTask } from '@/game/gameobject/task/system/WaitTicksTask';
import { GameSpeed } from '@/game/GameSpeed';
import type { Tile } from '@/game/map/TileCollection';
import type { Player } from '@/game/Player';
import { SpeedType } from '@/game/type/SpeedType';
import { NotifyAttack } from '@/game/trait/interface/NotifyAttack';
import { NotifyDestroy } from '@/game/trait/interface/NotifyDestroy';
import { NotifyTick } from '@/game/trait/interface/NotifyTick';
import { WeatherKind } from '@/game/weather/WeatherKind';
import { fnv32a } from '@/util/math';
import { Abilities, type HordeHost } from './Abilities';
import { FlowField, type Goal } from './FlowField';
import { HordeMind } from './HordeMind';
import { Infection } from './Infection';
import { HordeSignal, HordeSignalEvent } from './hordeSignals';
import { BURSTER, DOG, getKindName, KIND_NAMES, type KindName, WALKERS } from './kinds';
import { distance, findPlaces } from './SpawnPlaces';
import { composeWave, countSides, getReward } from './waves';
import type { ZombieOpts } from './zombieOpts';
const CRAWL = 0.01;
/** Ticks after which the places of the last few are told again. */
const CALL = 150;
/** Time to get ready before the first wave and between two waves: so many ticks, but never fewer real seconds, however fast the match goes. */
const FIRST_BREAK = { ticks: 4200, seconds: 150 }, BREAK = { ticks: 1100, seconds: 45 };
/** So long before a wave everybody hears from where it will come. */
const WARNING = { ticks: 300, seconds: 20 };
/** A wave is as good as beaten when so few of it are left; the next break begins then. A wave that hides somewhere does not stop the others either. */
const FEW = 3, LONGEST = { ticks: 5400, seconds: 240 };
/** So many of them walk about at the same time, the others wait below the ground. */
const MOST = 260;
/** Ticks from one who comes out of the ground, until the next one does it at the same place. */
const HURRY = 4;
/** Ticks until one stands on his feet and walks, as long as one sees it: out of the ground, and after a bite. */
const RISING = 84, GETTING_UP = 56;
/** Ticks for which a way counts. */
const FLOW = 90;
/** So many looks at the ways in a row without one to anybody, and he goes back into the ground and comes out where the others did. */
const LOST = 5;
/** Miners and people on their way are not worth as much of a detour as a house. */
const MINER = 25, PERSON = 40;
/** Sleepers on the map at the start, for each level, and how far from the players. */
const SLEEPERS = [6, 10, 16], SLEEPERS_AWAY = 34;
const GLOOMY: Partial<Record<WeatherKind, number>> = { [WeatherKind.Fog]: 1, [WeatherKind.Storm]: 0.7, [WeatherKind.Blizzard]: 1, [WeatherKind.Sand]: 0.8, [WeatherKind.Tornado]: 0.8 };
/** Light of the map at which it is day, and at which it is night. */
const BRIGHT = 0.86, DARK = 0.5;
/** How many of a hundred victims get up again: on the easy level not everybody, or one bad moment takes the whole base along. */
const RISE = [50, 100, 100];
/** Name of the player who leads the dead, a key for the texts like those of the computers. */
export const HORDE_NAME = '@@HORDE@@';
export enum HordePhase {
    Break = 0,
    Wave = 1,
    Over = 2
}
/** What has happened so far, for the page at the end. */
export interface HordeTally {
    /** Waves that are beaten. */
    waves: number;
    /** The dead who were killed for good, by their kind. */
    readonly kills: Record<KindName, number>;
    /** People who were bitten to death and got up as one of them. */
    infected: number;
}
/** Waves of the dead against all players together: when they come, who comes, where from, and when it is over. */
export class HordeTrait {
    phase = HordePhase.Break;
    /** The one that is here, or the one that comes next during a break. */
    wave = 1;
    /** Tick at which the break or the longest time of a wave ends. */
    phaseEnd = 0;
    private phaseStart = 0;
    /** The present one, for display. */
    tick = 0;
    /** How fast the match goes, for display. */
    private speed = 1;
    /** They have lost, there is no further wave. */
    isBeaten = false;
    /** How many the present wave had, for display. */
    size = 0;
    /** Kinds that nobody has met before the present wave. */
    news: readonly KindName[] = [];
    private readonly known = new Set<KindName>(['ZWALK']);
    readonly tally: HordeTally = { waves: 0, kills: Object.fromEntries(KIND_NAMES.map((name) => [name, 0])) as Record<KindName, number>, infected: 0 };
    private readonly waiting: string[] = [];
    /** Where the next wave comes out of the ground, or the present one. Empty until it is known. */
    places: readonly Tile[] = [];
    private turn = 0;
    /** Who has no way to anybody, and for how many looks. */
    private readonly lost = new Map<number, number>();
    private flowEnd = 0;
    private flow!: FlowField;
    private mind!: HordeMind;
    private abilities!: Abilities;
    private readonly infection = new Infection();
    constructor(readonly owner: Player, readonly opts: ZombieOpts, private readonly gameSpeed: number) { }
    get isEndless(): boolean {
        return this.opts.waves === 0;
    }
    /** Those who are still to be beaten: who walks, who waits and who is about to get up. */
    get left(): number {
        return this.countDead() + this.waiting.length + this.infection.count;
    }
    /** Until the break is over, on the clock on the wall. */
    get secondsLeft(): number {
        return Math.max(0, this.phaseEnd - this.tick) / GameSpeed.BASE_TICKS_PER_SECOND / this.speed;
    }
    /** It is known from where they come, and not all of them are here yet. */
    get isComing(): boolean {
        return this.phase === HordePhase.Break ? this.places.length > 0 : this.waiting.length > 0;
    }
    /** Share of the present wave that is beaten, or of the break that is over, for display. */
    getProgress(tick: number): number {
        const { phase, phaseEnd, phaseStart, size, left } = this;
        return phase === HordePhase.Break ? (tick - phaseStart) / Math.max(1, phaseEnd - phaseStart) : phase === HordePhase.Over ? 1 : 1 - Math.min(1, left / Math.max(1, size));
    }
    init(game: any): void {
        this.flow = new FlowField(game.map);
        const host: HordeHost = {
            level: this.opts.level,
            raise: (name, tile) => this.owner.getOwnedObjectsByType(ObjectType.Infantry).length < MOST ? this.raise(name, tile, game, false) : undefined,
            raiseLater: (name, tile, ticks) => this.infection.add(name, tile, game.currentTick + ticks),
            findRoom: (tile) => this.findRoom(tile, game.map),
        };
        this.abilities = new Abilities(game, this.owner, this.flow, host);
        this.mind = new HordeMind(game, this.flow, this.abilities);
        this.phaseEnd = this.measure(this.opts.start ? { ticks: 0, seconds: this.opts.start } : FIRST_BREAK);
        this.scatterSleepers(game);
    }
    [NotifyTick.onTick](game: any): void {
        const { currentTick: tick } = game;
        this.tick = tick;
        // While it is paused a match crawls on.
        this.speed = game.speed.value > CRAWL ? game.speed.value : this.speed;
        if (this.phase === HordePhase.Over) {
            return;
        }
        if (this.phase === HordePhase.Break && tick >= this.phaseEnd) {
            this.beginWave(game);
        }
        else if (this.phase === HordePhase.Break && !this.places.length && tick === this.phaseEnd - this.measure(WARNING)) {
            this.updateFlow(game);
            this.choosePlaces(game);
        }
        else if (this.phase === HordePhase.Wave && !this.waiting.length) {
            this.checkWave(game);
        }
        this.abilities.update(tick);
        this.infection.release(tick).forEach(({ name, tile, isAgain }) => {
            if (this.raise(name, tile, game, !isAgain, isAgain) && !isAgain) {
                this.tally.infected++;
            }
        });
        const dead = this.owner.getOwnedObjectsByType(ObjectType.Infantry);
        if (this.waiting.length && tick % HURRY === 0 && dead.length < MOST) {
            const name = this.waiting.pop()!;
            this.places.length && this.raise(name, this.places[this.turn % this.places.length], game, false);
            // A pack stays together.
            name === DOG && this.waiting[this.waiting.length - 1] === DOG || this.turn++;
        }
        if (dead.length) {
            if (tick >= this.flowEnd) {
                this.updateFlow(game);
                this.phase === HordePhase.Wave && this.recall(dead, game);
            }
            this.mind.update(dead.filter((unit: any) => unit.isSpawned), tick);
            tick % CALL === 0 && this.tellLast(dead, game);
        }
    }
    [NotifyAttack.onAttack](target: any, attacker: any): void {
        this.phase === HordePhase.Over || this.abilities.onHit(target, attacker);
    }
    [NotifyDestroy.onDestroy](object: any, game: any, killer: any): void {
        if (this.phase === HordePhase.Over) {
            return;
        }
        if (object.owner === this.owner) {
            this.mind.forget(object.id);
            // Who has burst by himself was not killed by anybody.
            if (!this.abilities.onDeath(object) && (killer || object.name !== BURSTER)) {
                this.tally.kills[getKindName(object.name)]++;
            }
        }
        else if (this.opts.infection && killer?.player === this.owner && object.tile && (RISE[this.opts.level] >= 100 || game.generateRandomInt(1, 100) <= RISE[this.opts.level])) {
            const { currentTick: tick, events } = game, ticks = this.infection.catch(object, tick, (min, max) => game.generateRandomInt(min, max), killer.obj?.name === DOG);
            ticks === undefined || events.dispatch(new HordeSignalEvent(HordeSignal.Infected, killer.obj, object.tile, { target: object, ticks }));
        }
    }
    getHash(): number {
        const { phase, wave, phaseEnd, waiting, turn, size, infection, mind, abilities, places } = this;
        return fnv32a([phase, wave, phaseEnd, waiting.length, ...places.map(({ rx, ry }) => rx * 512 + ry), turn, size, infection.getHash(), mind?.sleepers.size ?? 0, this.lost.size, abilities?.getHash() ?? 0]);
    }
    debugGetState(): object {
        const { phase, wave, phaseEnd, size, left } = this;
        return { phase: HordePhase[phase], wave, phaseEnd, size, left };
    }
    private measure({ ticks, seconds }: { ticks: number; seconds: number }): number {
        return Math.max(ticks, Math.round(seconds * GameSpeed.computeGameSpeed(this.gameSpeed) * GameSpeed.BASE_TICKS_PER_SECOND));
    }
    private countDead(): number {
        return this.owner.getOwnedObjectsByType(ObjectType.Infantry).length - (this.mind?.sleepers.size ?? 0);
    }
    private beginWave(game: any): void {
        const { wave, opts: { level }, waiting } = this, random = (min: number, max: number) => game.generateRandomInt(min, max), rivals = this.listRivals(game);
        this.updateFlow(game);
        // Since they were chosen a bridge may have fallen or a wall may stand there.
        if (!this.places.length || this.places.some((place) => this.flow.measure(place, false) === undefined)) {
            this.choosePlaces(game);
        }
        // Whoever comes first is taken from the end.
        waiting.push(...composeWave({ wave, level, players: rivals.length, gloom: this.measureGloom(game) }, random).reverse());
        this.size = waiting.length;
        this.phase = HordePhase.Wave;
        this.phaseEnd = game.currentTick + this.measure(LONGEST);
        wave === this.opts.waves && this.mind.wakeAll();
        const kinds = [...new Set(waiting.map(getKindName))];
        this.news = kinds.filter((kind) => !this.known.has(kind));
        kinds.forEach((kind) => this.known.add(kind));
        game.events.dispatch(new HordeEvent(HordeNews.Begun, wave, this.places, undefined, false, kinds));
    }
    private choosePlaces(game: any): void {
        this.places = this.findPlaces(game);
        this.places.length && game.events.dispatch(new HordeEvent(HordeNews.Near, this.wave, this.places));
    }
    private findPlaces(game: any): Tile[] {
        const isFree = (tile: Tile): boolean => !game.map.getGroundObjectsOnTile(tile).some((object: any) => object.isTechno()), houses = this.listRivals(game).flatMap((player) => [...player.buildings]) as any;
        return findPlaces(this.flow, houses, countSides(this.wave, this.opts.level), isFree, (min, max) => game.generateRandomInt(min, max));
    }
    private checkWave(game: any): void {
        const { wave, opts: { waves }, left } = this, isLast = wave === waves;
        if (isLast ? left > 0 : left > FEW && game.currentTick < this.phaseEnd) {
            return;
        }
        // Whoever has come through gets something to build up again.
        this.listRivals(game).forEach((player) => (player.credits += getReward(wave)));
        this.tally.waves++;
        game.events.dispatch(new HordeEvent(HordeNews.Beaten, wave));
        if (isLast) {
            this.phase = HordePhase.Over;
            this.isBeaten = true;
            game.events.dispatch(new HordeEvent(HordeNews.Over, wave));
            return;
        }
        this.wave++;
        this.phase = HordePhase.Break;
        this.places = [];
        this.phaseStart = game.currentTick;
        this.phaseEnd = game.currentTick + this.measure(BREAK);
        game.events.dispatch(new HordeEvent(HordeNews.Coming, this.wave));
    }
    /** The match ends with the last one, so nobody should have to search the whole map for him. */
    private tellLast(dead: readonly any[], game: any): void {
        const { phase, wave, opts: { waves }, left, mind } = this, places = phase === HordePhase.Wave && wave === waves && left <= FEW ? dead.filter(({ id }) => !mind.sleepers.has(id)).map(({ tile }) => tile) : [];
        places.length && game.events.dispatch(new HordeEvent(HordeNews.Few, wave, places));
    }
    /** A cliff, a bridge that is gone: whoever is cut off would keep the wave from ever ending. */
    private recall(dead: readonly any[], game: any): void {
        const { flow, lost, mind } = this;
        for (const unit of dead) {
            const { id, name, tile, onBridge } = unit, looks = mind.sleepers.has(id) || unit.unitOrderTrait.hasTasks() || flow.measure(tile, !!onBridge) !== undefined ? 0 : (lost.get(id) ?? 0) + 1;
            lost.delete(id);
            if (looks < LOST) {
                looks && lost.set(id, looks);
                continue;
            }
            const place = this.places.find((other) => flow.measure(other, false) !== undefined) ?? this.findPlaces(game)[0], { health } = unit.healthTrait, risen = place && this.raise(name, place, game, false);
            if (risen) {
                risen.healthTrait.health = health;
                game.unspawnObject(unit);
            }
        }
    }
    private listRivals(game: any): Player[] {
        return game.getCombatants().filter((player: Player) => player !== this.owner);
    }
    private updateFlow(game: any): void {
        this.flowEnd = game.currentTick + FLOW;
        const goals: Goal[] = [], walls: any[] = [];
        for (const player of this.listRivals(game)) {
            // Nobody runs after those who fly or swim.
            for (const object of player.getOwnedObjects() as any[]) {
                if (object.wallTrait) {
                    walls.push(object);
                }
                else if (object.isBuilding() || object.isUnit() && object.zone !== ZoneType.Air) {
                    goals.push({ object, handicap: object.isBuilding() ? 0 : object.rules.harvester ? MINER : PERSON });
                }
            }
        }
        this.flow.update(goals, walls);
    }
    /** How badly one sees: fog and storm, and the night of a dark map. */
    private measureGloom({ weather, currentTick, map }: any): number {
        const phase = weather?.phaseAt(currentTick), { ambient = 1, red = 1, green = 1, blue = 1 } = map.getLighting() ?? {}, light = ambient * (red * 0.35 + green * 0.5 + blue * 0.15);
        const night = Math.min(1, Math.max(0, (BRIGHT - light) / (BRIGHT - DARK)));
        return Math.max(night, phase ? (GLOOMY[phase.kind as WeatherKind] ?? 0) * phase.strength / 100 : 0);
    }
    /** Somebody comes out of the ground, or gets up, at that cell or beside it. */
    private raise(name: string, { rx, ry }: Tile, game: any, isBitten: boolean, isAgain = false): any {
        const { map } = game;
        for (let reach = 0; reach < 6; reach++) {
            const first = game.generateRandomInt(0, 7);
            for (let k = 0; k < (reach ? 8 : 1); k++) {
                const [x, y] = AROUND[(first + k) % 8], tile = map.tiles.getByMapCoords(rx + x * reach, ry + y * reach), subCell = tile && this.findRoom(tile, map);
                if (subCell !== undefined) {
                    const unit = game.createUnitForPlayer(game.rules.getObject(name, ObjectType.Infantry), this.owner);
                    unit.position.subCell = subCell;
                    game.spawnObject(unit, tile);
                    this.abilities.equip(unit, isAgain);
                    unit.unitOrderTrait.addTask(new WaitTicksTask(isBitten ? GETTING_UP : RISING));
                    game.events.dispatch(new HordeEvent(HordeNews.Risen, this.wave, [tile], unit, isBitten));
                    return unit;
                }
            }
        }
        return undefined;
    }
    /** Three people fit on a cell. */
    private findRoom(tile: Tile, map: any): number | undefined {
        if (!map.isWithinBounds(tile) || !(map.terrain.getPassableSpeed(tile, SpeedType.Foot, true, false) > 0)) {
            return undefined;
        }
        const people = map.getGroundObjectsOnTile(tile).filter((object: any) => object.isTechno());
        return people.every((object: any) => object.isInfantry()) ? Infantry.SUB_CELLS.find((place: number) => !people.some(({ position }: any) => position.subCell === place)) : undefined;
    }
    /** Some of them stand about on the map from the start, far from everybody. */
    private scatterSleepers(game: any): void {
        const { map } = game, starts = this.listRivals(game).map(({ startLocation }) => map.startingLocations[startLocation]).map(({ x, y }: any) => ({ rx: x, ry: y }));
        const tiles = map.tiles.getAll().filter((tile: Tile) => this.findRoom(tile, map) !== undefined && starts.every((start) => distance(start, tile) > SLEEPERS_AWAY));
        for (let i = 0; i < SLEEPERS[this.opts.level] && tiles.length; i++) {
            const unit = this.raise(WALKERS[game.generateRandomInt(0, WALKERS.length - 1)], tiles[game.generateRandomInt(0, tiles.length - 1)], game, false);
            unit && this.mind.sleepers.add(unit.id);
        }
    }
}
/** The eight cells around one, clockwise. */
const AROUND = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]] as const;
