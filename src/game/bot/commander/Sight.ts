import { ObjectType } from '@/engine/type/ObjectType';
import type { GameApi } from '@/game/api/GameApi';
import type { UnitData } from '@/game/api/interface/UnitData';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { getWorth } from '@/game/horde/kinds';
import { AIR, armOf, type Fighter } from './strength';
/** A cell of the map. */
export interface Place {
    readonly rx: number;
    readonly ry: number;
}
/** Own things, as they are in this moment. */
export interface Own extends UnitData, Fighter {
    readonly rx: number;
    readonly ry: number;
    readonly cost: number;
    /** What is left of it, 0 to 1. */
    readonly health: number;
}
/** An enemy that still plays, and where he began. */
export interface Rival extends Place {
    readonly name: string;
    /** The dead have no base that could be found and burnt: what counts is to hold out. */
    readonly isHorde: boolean;
}
/** Something of an enemy, as it was when it was seen last. */
export interface Sighting extends Fighter {
    readonly id: number;
    readonly name: string;
    readonly rules: any;
    readonly owner: string;
    readonly rx: number;
    readonly ry: number;
    readonly cost: number;
    readonly isBuilding: boolean;
    /** It can hurt somebody. */
    readonly isArmed: boolean;
    readonly seenAt: number;
    /** Damage that somebody is already about to do to it. */
    planned: number;
}
export interface Ore extends Place {
    /** What is there, and what it counts: a bale of gems is worth two of ore. */
    readonly bales: number;
    readonly worth: number;
}
/** Ticks after which a unit that is out of sight can be anywhere. */
const FORGOTTEN = 900;
/** What is left from one look to the next of the memory of a victory. */
const FADING = 0.996;
/** Ticks from one look for ore to the next. */
const ORE_CHECK = 600;
export const distance = (a: Place, b: Place): number => Math.sqrt((a.rx - b.rx) ** 2 + (a.ry - b.ry) ** 2);
export const nearest = <T extends Place>(list: readonly T[], to: Place): T | undefined => minBy(list, (item) => distance(item, to));
export function minBy<T>(list: readonly T[], worth: (item: T) => number): T | undefined {
    let best: T | undefined, least = Infinity;
    for (const item of list) {
        const now = worth(item);
        if (now < least) {
            least = now;
            best = item;
        }
    }
    return best;
}
export function middleOf(list: readonly Place[]): Place {
    const sum = list.reduce((at, { rx, ry }) => ({ rx: at.rx + rx, ry: at.ry + ry }), { rx: 0, ry: 0 });
    return { rx: Math.round(sum.rx / list.length), ry: Math.round(sum.ry / list.length) };
}
/** What a computer player knows. It sees no more than a person in its place. */
export class Sight {
    buildings: Own[] = [];
    /** Units that fight. */
    army: Own[] = [];
    miners: Own[] = [];
    others: Own[] = [];
    /** Houses of friends. Only a zombie match asks for them. */
    friends: Place[] = [];
    credits = 0;
    power = { total: 0, drain: 0, isLowPower: false };
    readonly enemies = new Map<number, Sighting>();
    ore: Ore[] = [];
    /** Worth of the enemies that died before its eyes not long ago. */
    slain = 0;
    /** Middle of the base, or where the player began. */
    home: Place;
    private oreAt = -Infinity;
    constructor(readonly api: GameApi, readonly name: string) {
        const { x, y } = api.getPlayerData(name).startLocation as { x: number; y: number };
        this.home = { rx: x, ry: y };
    }
    get tick(): number {
        return this.api.getCurrentTick();
    }
    get rivals(): Rival[] {
        const { api, name, home } = this;
        return api.getPlayers().filter((other) => other !== name && !api.areAlliedPlayers(name, other) && !api.isPlayerDefeated(other)).map((other) => api.getPlayerData(other))
            .filter(({ isCombatant }) => isCombatant).map(({ name: other, startLocation, isHorde }) => ({ name: other, isHorde, ...isHorde ? home : { rx: (startLocation as any).x, ry: (startLocation as any).y } }));
    }
    has(name: string | RegExp): boolean {
        return this.count(name) > 0;
    }
    count(name: string | RegExp): number {
        return this.buildings.filter((building) => typeof name === 'string' ? building.name === name : name.test(building.name)).length;
    }
    isSeen(place: Place): boolean {
        const tile = this.api.mapApi.getTile(place.rx, place.ry);
        return !tile || this.api.mapApi.isVisibleTile(tile, this.name);
    }
    update(): void {
        const { api, name } = this, data = api.getPlayerData(name);
        this.credits = data.credits;
        this.power = data.power;
        this.buildings = [];
        this.army = [];
        this.miners = [];
        this.others = [];
        for (const id of api.getVisibleUnits(name, 'self')) {
            const unit = api.getUnitData(id);
            if (unit && unit.hitPoints) {
                const own = describe(unit), { rules } = own;
                ((own.type as unknown) === ObjectType.Building ? this.buildings : rules.harvester ? this.miners : rules.isSelectableCombatant && !rules.engineer ? this.army : this.others).push(own);
            }
        }
        const yards = this.buildings.filter(({ rules }) => rules.constructionYard);
        if (yards.length || this.buildings.length) {
            this.home = middleOf(yards.length ? [yards[0]] : this.buildings);
        }
        this.lookAtEnemies();
        this.friends = this.rivals.some(({ isHorde }) => isHorde) ? api.getVisibleUnits(name, 'allied', ({ type, wall }) => type === ObjectType.Building && !wall).map((id) => api.getUnitData(id))
            .filter((unit) => unit && unit.owner !== name).map((unit) => ({ rx: unit!.tile.rx, ry: unit!.tile.ry })) : [];
        if (this.tick >= this.oreAt + ORE_CHECK) {
            this.oreAt = this.tick;
            // Some maps have ore beyond the edge that nobody can reach.
            this.ore = api.mapApi.getAllTilesResourceData().filter(({ tile, ore, gems }) => ore + gems > 0 && api.mapApi.getTile(tile.rx, tile.ry)).map(({ tile, ore, gems }) => ({ rx: tile.rx, ry: tile.ry, bales: ore + gems, worth: ore + 2 * gems }));
        }
    }
    /** Armed enemies near a place. */
    dangersNear(place: Place, reach: number): Sighting[] {
        return [...this.enemies.values()].filter((enemy) => enemy.isArmed && Math.abs(enemy.rx - place.rx) <= reach && Math.abs(enemy.ry - place.ry) <= reach && distance(enemy, place) <= reach);
    }
    private lookAtEnemies(): void {
        const { api, name, enemies, tick } = this, seen = new Set<number>();
        for (const id of api.getVisibleUnits(name, 'enemy')) {
            const unit = api.getUnitData(id);
            if (!unit?.hitPoints || unit.rules.wall || unit.rules.missileSpawn || unit.rules.spawned) {
                continue;
            }
            const { rules, owner, cost, arm, kind, hp, rx, ry, type } = describe(unit), isBuilding = (type as unknown) === ObjectType.Building;
            seen.add(id);
            enemies.set(id, { id, name: unit.name, rules, owner, rx, ry, cost, arm, kind, hp, isBuilding, seenAt: tick, planned: 0, isArmed: arm.range > 0 && !rules.harvester });
        }
        this.slain *= FADING;
        for (const [id, { seenAt, isBuilding, rx, ry, cost }] of enemies) {
            // Whoever is not where he was has gone or is dead.
            if (!seen.has(id) && (this.isSeen({ rx, ry }) || !isBuilding && tick - seenAt > FORGOTTEN)) {
                enemies.delete(id);
                this.slain += api.getGameObjectData(id) || isBuilding ? 0 : cost;
            }
        }
    }
}
export function describe(unit: UnitData): Own {
    const { tile: { rx, ry }, rules, hitPoints: hp = 0, maxHitPoints = 1, zone } = unit;
    return Object.assign(unit, { rx, ry, hp, health: hp / maxHitPoints, cost: rules.cost || getWorth(unit.name), arm: armOf(unit), kind: zone === ZoneType.Air ? AIR : rules.armor as number });
}
