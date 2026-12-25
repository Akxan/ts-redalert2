import { ObjectType } from '@/engine/type/ObjectType';
import { HordeEvent, HordeNews } from '@/game/event/HordeEvent';
import { Infantry } from '@/game/gameobject/Infantry';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { WaitTicksTask } from '@/game/gameobject/task/system/WaitTicksTask';
import { GameSpeed } from '@/game/GameSpeed';
import type { Tile } from '@/game/map/TileCollection';
import type { Player } from '@/game/Player';
import { SpeedType } from '@/game/type/SpeedType';
import { NotifyDestroy } from '@/game/trait/interface/NotifyDestroy';
import { NotifyTick } from '@/game/trait/interface/NotifyTick';
import { WeatherKind } from '@/game/weather/WeatherKind';
import { fnv32a } from '@/util/math';
import { FlowField, type Goal } from './FlowField';
import { HordeMind } from './HordeMind';
import { Infection } from './Infection';
import { WALKERS } from './kinds';
import { distance, findPlaces } from './SpawnPlaces';
import { composeWave, countSides, getReward } from './waves';
import type { ZombieOpts } from './zombieOpts';
/** Time to get ready before the first wave and between two waves: so many ticks, but never fewer real seconds, however fast the match goes. */
const FIRST_BREAK = { ticks: 4200, seconds: 150 }, BREAK = { ticks: 1100, seconds: 45 };
/** A wave is as good as beaten when so few of it are left; the next break begins then. A wave that hides somewhere does not stop the others either. */
const FEW = 3, LONGEST = { ticks: 5400, seconds: 240 };
/** So many of them walk about at the same time, the others wait below the ground. */
const MOST = 260;
/** Ticks from one who comes out of the ground to the next at the same place, and how long he needs for it. */
const HURRY = 4, RISING = 28;
/** Ticks for which a way counts. */
const FLOW = 90;
/** Miners and people on their way are not worth as much of a detour as a house. */
const MINER = 25, PERSON = 40;
/** Sleepers on the map at the start, for each level, and how far from the players. */
const SLEEPERS = [6, 10, 16], SLEEPERS_AWAY = 34;
const GLOOMY: Partial<Record<WeatherKind, number>> = { [WeatherKind.Fog]: 1, [WeatherKind.Storm]: 0.7, [WeatherKind.Blizzard]: 1, [WeatherKind.Sand]: 0.8, [WeatherKind.Tornado]: 0.8 };
/** Name of the player who leads the dead, a key for the texts like those of the computers. */
export const HORDE_NAME = '@@HORDE@@';
export enum HordePhase {
    Break = 0,
    Wave = 1,
    Over = 2
}
/** Waves of the dead against all players together: when they come, who comes, where from, and when it is over. */
export class HordeTrait {
    phase = HordePhase.Break;
    /** The one that is here, or the one that comes next during a break. */
    wave = 1;
    /** Tick at which the break or the longest time of a wave ends. */
    phaseEnd = 0;
    /** They have lost, there is no further wave. */
    isBeaten = false;
    /** How many the present wave had, for display. */
    size = 0;
    private readonly waiting: string[] = [];
    private places: Tile[] = [];
    private turn = 0;
    private flowEnd = 0;
    private flow!: FlowField;
    private mind!: HordeMind;
    private readonly infection = new Infection();
    constructor(readonly owner: Player, readonly opts: ZombieOpts, private readonly gameSpeed: number) { }
    get isEndless(): boolean {
        return this.opts.waves === 0;
    }
    /** Those who are still to be beaten: who walks, who waits and who is about to get up. */
    get left(): number {
        return this.countDead() + this.waiting.length + this.infection.count;
    }
    init(game: any): void {
        this.flow = new FlowField(game.map);
        this.mind = new HordeMind(game, this.flow);
        this.phaseEnd = this.measure(FIRST_BREAK);
        this.scatterSleepers(game);
    }
    [NotifyTick.onTick](game: any): void {
        const { currentTick: tick } = game;
        if (this.phase === HordePhase.Over) {
            return;
        }
        if (this.phase === HordePhase.Break && tick >= this.phaseEnd) {
            this.beginWave(game);
        }
        else if (this.phase === HordePhase.Wave && !this.waiting.length) {
            this.checkWave(game);
        }
        this.infection.release(tick).forEach(({ name, tile }) => this.raise(name, tile, game, true));
        const dead = this.owner.getOwnedObjectsByType(ObjectType.Infantry);
        if (this.waiting.length && tick % HURRY === 0 && dead.length < MOST) {
            this.places.length && this.raise(this.waiting.pop()!, this.places[this.turn++ % this.places.length], game, false);
        }
        if (dead.length) {
            if (tick >= this.flowEnd) {
                this.updateFlow(game);
            }
            this.mind.update(dead, tick);
        }
    }
    [NotifyDestroy.onDestroy](object: any, game: any, killer: any): void {
        if (object.owner === this.owner) {
            this.mind.forget(object.id);
        }
        else if (this.opts.infection && killer?.player === this.owner && object.tile && this.phase !== HordePhase.Over) {
            this.infection.catch(object, game.currentTick, (min, max) => game.generateRandomInt(min, max));
        }
    }
    getHash(): number {
        const { phase, wave, phaseEnd, waiting, turn, size, infection, mind } = this;
        return fnv32a([phase, wave, phaseEnd, waiting.length, turn, size, infection.getHash(), mind?.sleepers.size ?? 0]);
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
        const isFree = (tile: Tile): boolean => !game.map.getGroundObjectsOnTile(tile).some((object: any) => object.isTechno());
        this.places = findPlaces(this.flow, rivals.flatMap((player) => [...player.buildings]) as any, countSides(wave, level), isFree, random);
        // Whoever comes first is taken from the end.
        waiting.push(...composeWave({ wave, level, players: rivals.length, gloom: this.measureGloom(game) }, random).reverse());
        this.size = waiting.length;
        this.phase = HordePhase.Wave;
        this.phaseEnd = game.currentTick + this.measure(LONGEST);
        wave === this.opts.waves && this.mind.wakeAll();
        game.events.dispatch(new HordeEvent(HordeNews.Begun, wave, this.places));
    }
    private checkWave(game: any): void {
        const { wave, opts: { waves }, left } = this, isLast = wave === waves;
        if (isLast ? left > 0 : left > FEW && game.currentTick < this.phaseEnd) {
            return;
        }
        // Whoever has come through gets something to build up again.
        this.listRivals(game).forEach((player) => (player.credits += getReward(wave)));
        game.events.dispatch(new HordeEvent(HordeNews.Beaten, wave));
        if (isLast) {
            this.phase = HordePhase.Over;
            this.isBeaten = true;
            game.events.dispatch(new HordeEvent(HordeNews.Over, wave));
            return;
        }
        this.wave++;
        this.phase = HordePhase.Break;
        this.phaseEnd = game.currentTick + this.measure(BREAK);
        game.events.dispatch(new HordeEvent(HordeNews.Coming, this.wave));
    }
    private listRivals(game: any): Player[] {
        return game.getCombatants().filter((player: Player) => player !== this.owner);
    }
    private updateFlow(game: any): void {
        this.flowEnd = game.currentTick + FLOW;
        const goals: Goal[] = [];
        for (const player of this.listRivals(game)) {
            // Nobody runs after those who fly or swim.
            for (const object of player.getOwnedObjects() as any[]) {
                if (object.isBuilding() ? !object.wallTrait : object.isUnit() && object.zone !== ZoneType.Air) {
                    goals.push({ object, handicap: object.isBuilding() ? 0 : object.rules.harvester ? MINER : PERSON });
                }
            }
        }
        this.flow.update(goals);
    }
    private measureGloom({ weather, currentTick }: any): number {
        const phase = weather?.phaseAt(currentTick);
        return phase ? (GLOOMY[phase.kind as WeatherKind] ?? 0) * phase.strength / 100 : 0;
    }
    /** Somebody comes out of the ground, or gets up, at that cell or beside it. */
    private raise(name: string, { rx, ry }: Tile, game: any, isBitten: boolean): any {
        const { map } = game;
        for (let reach = 0; reach < 6; reach++) {
            const first = game.generateRandomInt(0, 7);
            for (let k = 0; k < (reach ? 8 : 1); k++) {
                const [x, y] = AROUND[(first + k) % 8], tile = map.tiles.getByMapCoords(rx + x * reach, ry + y * reach), subCell = tile && this.findRoom(tile, map);
                if (subCell !== undefined) {
                    const unit = game.createUnitForPlayer(game.rules.getObject(name, ObjectType.Infantry), this.owner);
                    unit.position.subCell = subCell;
                    game.spawnObject(unit, tile);
                    unit.unitOrderTrait.addTask(new WaitTicksTask(RISING));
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
