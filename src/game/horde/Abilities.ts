import { DeathType } from '@/game/gameobject/common/DeathType';
import { InfDeathType } from '@/game/gameobject/infantry/InfDeathType';
import { WaitTicksTask } from '@/game/gameobject/task/system/WaitTicksTask';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import type { Tile } from '@/game/map/TileCollection';
import type { Player } from '@/game/Player';
import { ArmorType } from '@/game/type/ArmorType';
import { Warhead } from '@/game/Warhead';
import { fnv32a } from '@/util/math';
import type { FlowField } from './FlowField';
import { FlightTask, type Landing } from './FlightTask';
import { Hazard, Hazards } from './Hazards';
import { HordeSignal, type HordeSignalData, HordeSignalEvent } from './hordeSignals';
import { BOSS, BRUTE, BURSTER, DOG, RUNNER, SOLDIERS, SPITTER, WALKERS } from './kinds';
import { distance } from './SpawnPlaces';
import { attack, isPerson, listAround, pickNearest } from './surroundings';
/** Soldier: so many hits land on helmet and vest, and do only a part of their damage. */
const VEST = { hits: 5, armor: 4 };
/** Runner: cells of the way that he leaps over, ticks in the air, ticks until the next leap. */
const LEAP = { cells: 4, ticks: 13, height: 2, rest: 75 };
/** Dog: how far it smells people, how near the others of its pack are, how long it stays on one track, and when it tries again after a track without a way. */
const SCENT = { reach: 14, pack: 9, ticks: 450, rest: 120 };
/** Burster: a group is that many people, he runs for them from so far, and bursts when he is so near. */
const BURST = { group: 3, around: 2.5, reach: 7, near: 1.6, radius: 2.5, damage: 90 };
/** Brute: from where to where he storms, how much faster and stronger he is then, how long, and the rest after it. */
const CHARGE = { from: 3, to: 10, speed: 2.5, force: 2.5, ticks: 75, rest: 150 };
/** Brute and boss: vehicles with at most that many points of life fly up to so many cells, stand still for a moment, and lose a part of their life. */
const THROW = { strength: 420, cells: 3, ticks: 15, height: 2.6, stun: 20, loss: 0.15, rest: 90 };
/** Boss: from how far he sees somebody to roar at, how far it carries, what it does to the dead there, and how many come when he calls. */
const ROAR = { sight: 14, radius: 9, speed: 1.5, ticks: 75, rest: 240, calls: 3 };
/** Walker: in how many of a hundred cases he gets up again, and when. */
const AGAIN = { chance: [15, 25, 35], soonest: 60, latest: 120 };
/** How strong acid, gas and bursts are on each level. */
const FORCE = [0.5, 0.8, 1];
/** Whoever dies like this stays dead. */
const FINAL: readonly InfDeathType[] = [InfDeathType.Explode, InfDeathType.ExplodeAlt, InfDeathType.Fire, InfDeathType.Electro, InfDeathType.HeadExplode, InfDeathType.Nuke];
const LIGHT: readonly ArmorType[] = [ArmorType.None, ArmorType.Flak, ArmorType.Plate, ArmorType.Light, ArmorType.Medium];
/** What the abilities need from the one who leads the dead. */
export interface HordeHost {
    readonly level: number;
    /** Somebody comes out of the ground there or nearby. */
    raise(name: string, tile: Tile): any;
    /** Somebody gets up there later, for the second time. */
    raiseLater(name: string, tile: Tile, ticks: number): void;
    /** A free place for one person on that cell. */
    findRoom(tile: Tile): number | undefined;
}
interface Track {
    readonly target: any;
    readonly end: number;
}
/** What the different kinds of the dead can do besides walking and biting. */
export class Abilities {
    readonly hazards: Hazards;
    /** Hits that helmet and vest still take, by the number of the soldier. */
    private readonly vests = new Map<number, number>();
    /** Tick from which on somebody can do his thing again. */
    private readonly rests = new Map<number, number>();
    private readonly tracks = new Map<number, Track>();
    /** Who storms, and whom the roar has made faster, until when. */
    private readonly charges = new Map<any, number>();
    private readonly hasted = new Map<any, number>();
    /** Those who are up for the second time. */
    private readonly again = new Set<number>();
    constructor(private readonly game: any, private readonly owner: Player, private readonly flow: FlowField, private readonly host: HordeHost) {
        this.hazards = new Hazards(game, owner, FORCE[host.level]);
    }
    /** Somebody has come out of the ground. */
    equip(unit: any, isAgain: boolean): void {
        if (isAgain) {
            this.again.add(unit.id);
            unit.healthTrait.health = 50;
        }
        else if ((SOLDIERS as readonly string[]).includes(unit.name)) {
            this.vests.set(unit.id, VEST.hits);
            unit.crateBonuses.armor = VEST.armor;
        }
    }
    update(tick: number): void {
        this.hazards.update(tick);
        for (const states of [this.charges, this.hasted]) {
            for (const [unit, end] of states) {
                if (tick >= end || unit.isDestroyed) {
                    states.delete(unit);
                    states === this.charges && this.rests.set(unit.id, tick + CHARGE.rest);
                    unit.isDestroyed ? this.rests.delete(unit.id) : this.setPace(unit);
                }
            }
        }
    }
    /** One of them looks around. @returns Whether he knows what to do, so nobody needs to lead him */
    act(unit: any, tick: number): boolean {
        const task = unit.unitOrderTrait.getCurrentTask();
        // Whoever still digs himself out neither leaps, charges nor roars.
        if (task instanceof FlightTask || task instanceof WaitTicksTask) {
            return true;
        }
        switch (unit.name) {
            case RUNNER: return this.leap(unit, tick);
            case DOG: return this.hunt(unit, tick);
            case BURSTER: return this.rush(unit);
            case BRUTE: return this.charge(unit, tick);
            case BOSS: this.roar(unit, tick);
        }
        return false;
    }
    /** Something was hit, by one of them or one of them. */
    onHit(target: any, attacker: any): void {
        const isOurs = target.owner === this.owner;
        if (isOurs && this.vests.has(target.id)) {
            this.wearDown(target, attacker);
        }
        else if (!isOurs && attacker?.owner === this.owner) {
            attacker.name === SPITTER && this.spill(attacker, target);
            (attacker.name === BRUTE || attacker.name === BOSS) && this.smash(attacker, target);
        }
    }
    /** @returns Whether he will get up again */
    onDeath(unit: any): boolean {
        const { id, name, tile, infDeathType } = unit, wasAgain = this.again.delete(id);
        this.vests.delete(id);
        this.rests.delete(id);
        this.tracks.delete(id);
        if (name === BURSTER) {
            this.burst(unit);
        }
        else if ((WALKERS as readonly string[]).includes(name) && !wasAgain && !unit.onBridge && unit.deathType === DeathType.Normal && !FINAL.includes(infDeathType) && this.roll(1, 100) <= AGAIN.chance[this.host.level]) {
            const ticks = this.roll(AGAIN.soonest, AGAIN.latest);
            this.host.raiseLater(name, tile, ticks);
            this.tell(HordeSignal.Slump, unit, { ticks });
            return true;
        }
        return false;
    }
    getHash(): number {
        const list = (states: Map<any, number>) => [...states].flatMap(([{ id }, end]) => [id, end]);
        return fnv32a([this.hazards.getHash(), ...[...this.vests].flat(), ...[...this.rests].flat(), ...[...this.tracks].flatMap(([id, { target, end }]) => [id, target.id, end]), ...list(this.charges), ...list(this.hasted), ...this.again]);
    }
    private wearDown(soldier: any, attacker: any): void {
        const left = this.vests.get(soldier.id)! - 1;
        if (left > 0) {
            this.vests.set(soldier.id, left);
            this.tell(HordeSignal.VestHit, soldier, { target: attacker, strength: left / VEST.hits });
            return;
        }
        this.vests.delete(soldier.id);
        soldier.crateBonuses.armor = 1;
        this.tell(HordeSignal.VestBroken, soldier, { target: attacker });
    }
    private leap(runner: any, tick: number): boolean {
        const { flow, host } = this;
        if (!this.isReady(runner, tick) || runner.onBridge || runner.attackTrait?.currentTarget?.obj && distance(runner.attackTrait.currentTarget.obj.tile, runner.tile) <= 2) {
            return false;
        }
        const aim = (): Landing | undefined => {
            const { tile } = runner, stop = flow.follow(tile, false, LEAP.cells);
            // Over a wall that is right in front of him, or over whoever stands in the way.
            const to = stop?.wall ? distance(stop.wall.tile, tile) <= 2 ? stop.behind : undefined : stop && distance(stop.tile, tile) >= 2 && !stop.onBridge && this.isCrowded(tile, stop.tile) ? stop.tile : undefined;
            const subCell = to && Math.abs(to.z - tile.z) < 2 ? host.findRoom(to) : undefined;
            return subCell === undefined ? undefined : { to: to!, subCell };
        };
        if (!aim()) {
            return false;
        }
        const { ticks, height, rest } = LEAP;
        this.rests.set(runner.id, tick + rest);
        this.fly(runner, new FlightTask(this.game, { aim, ticks, height, onStart: ({ to }) => this.tell(HordeSignal.Leap, runner, { to, ticks }) }));
        return true;
    }
    /** Is there somebody between two cells whom he cannot walk through? */
    private isCrowded(from: Tile, to: Tile): boolean {
        const { map } = this.game, steps = Math.ceil(distance(from, to) * 2);
        for (let i = 1; i < steps; i++) {
            const tile = map.tiles.getByMapCoords(Math.round(from.rx + (to.rx - from.rx) * i / steps), Math.round(from.ry + (to.ry - from.ry) * i / steps));
            if (tile && tile !== from && tile !== to && map.getGroundObjectsOnTile(tile).some((object: any) => object.isTechno() && (object.isVehicle() || object.isInfantry() && object.owner !== this.owner))) {
                return true;
            }
        }
        return false;
    }
    private hunt(dog: any, tick: number): boolean {
        const { game, tracks } = this, known = tracks.get(dog.id);
        if (known) {
            if (isPerson(known.target) && tick < known.end && dog.unitOrderTrait.hasTasks()) {
                return true;
            }
            tracks.delete(dog.id);
            if (isPerson(known.target) && tick < known.end) {
                // It has given up, so there is no way to him.
                this.rests.set(dog.id, tick + SCENT.rest);
            }
        }
        if (!this.isReady(dog, tick)) {
            return false;
        }
        const around = listAround(game, dog.tile, SCENT.reach);
        const mate = around.find((other) => other.name === DOG && other !== dog && distance(other.tile, dog.tile) <= SCENT.pack && tracks.has(other.id) && isPerson(tracks.get(other.id)!.target));
        const target = mate ? tracks.get(mate.id)!.target : pickNearest(around.filter((object) => isPerson(object) && !game.areFriendly(object, dog)), dog.tile);
        if (!target) {
            return false;
        }
        dog.unitOrderTrait.cancelAllTasks();
        if (!attack(game, dog, target)) {
            this.rests.set(dog.id, tick + SCENT.rest);
            return false;
        }
        tracks.set(dog.id, { target, end: tick + SCENT.ticks });
        mate || this.tell(HordeSignal.Scent, dog, { target });
        return true;
    }
    private spill(spitter: any, target: any): void {
        const isFlying = target.isUnit?.() && target.zone !== ZoneType.Ground, { ticks } = SPIT;
        this.tell(HordeSignal.Spit, spitter, { target, ticks });
        isFlying || target.onBridge || this.hazards.add(Hazard.Acid, this.findNearestCell(target, spitter.tile), spitter);
    }
    /** The cell of something large that is nearest to somebody. */
    private findNearestCell(object: any, { rx, ry }: Tile): Tile {
        if (!object.isBuilding?.()) {
            return object.tile;
        }
        const { tile } = object, { width, height } = object.getFoundation(), clamp = (value: number, from: number, size: number) => Math.min(Math.max(value, from), from + size - 1);
        return this.game.map.tiles.getByMapCoords(clamp(rx, tile.rx, width), clamp(ry, tile.ry, height)) ?? tile;
    }
    private rush(burster: any): boolean {
        const { game, flow } = this, { tile } = burster, people = listAround(game, tile, BURST.reach).filter((object) => isPerson(object) && !game.areFriendly(object, burster));
        const middle = people.find((one) => people.filter((other) => distance(one.tile, other.tile) <= BURST.around).length >= BURST.group);
        const way = middle ? distance(middle.tile, tile) : flow.measure(tile, !!burster.onBridge) ?? Infinity, isAtHouse = !middle && way <= BURST.near && flow.findGoal(tile, !!burster.onBridge)?.isBuilding();
        if (middle ? way <= BURST.near : isAtHouse || flow.follow(tile, !!burster.onBridge, 1)?.wall) {
            burster.infDeathType = InfDeathType.Explode;
            game.destroyObject(burster);
            return true;
        }
        if (middle && this.tracks.get(burster.id)?.target !== middle) {
            burster.unitOrderTrait.cancelAllTasks();
            this.tracks.set(burster.id, { target: middle, end: 0 });
            return attack(game, burster, middle);
        }
        return false;
    }
    private burst(burster: any): void {
        const { game, owner } = this, { tile, position, zone, onBridge } = burster, { radius, damage } = BURST;
        this.tell(HordeSignal.Burst, burster, { radius });
        const warhead = new Warhead(game.rules.getWarhead('ZGasWH'));
        warhead.detonate(game, damage * FORCE[this.host.level], tile, position.tileElevation, position.worldPosition.clone(), zone, undefined, { obj: undefined, getBridge: () => undefined }, { ...warhead.createDummyWeaponInfo(), player: owner as any });
        onBridge || this.hazards.add(Hazard.Gas, tile, burster);
    }
    private charge(brute: any, tick: number): boolean {
        const { game, flow, charges } = this;
        if (charges.has(brute)) {
            return brute.unitOrderTrait.hasTasks();
        }
        if (!this.isReady(brute, tick) || brute.onBridge) {
            return false;
        }
        const { from, to, ticks } = CHARGE, isGoal = (object: any): boolean => object.owner !== this.owner && (object.isBuilding() ? object.owner.isCombatant() && !object.wallTrait : object.isVehicle() && object.zone === ZoneType.Ground) && !game.areFriendly(object, brute);
        const wall = flow.follow(brute.tile, false, to)?.wall, target = wall ?? pickNearest(listAround(game, brute.tile, to).filter(isGoal), brute.tile);
        if (!target || distance(target.tile, brute.tile) < from) {
            return false;
        }
        brute.unitOrderTrait.cancelAllTasks();
        if (!attack(game, brute, target)) {
            return false;
        }
        charges.set(brute, tick + ticks);
        this.setPace(brute);
        this.tell(HordeSignal.Charge, brute, { target, ticks });
        return true;
    }
    private smash(attacker: any, target: any): void {
        const isCharging = this.charges.has(attacker);
        this.tell(HordeSignal.Smash, attacker, { target, strength: isCharging ? 1 : 0.4 });
        if (isCharging) {
            // The next tick ends it, the blow itself is counted already.
            this.charges.set(attacker, 0);
        }
        this.throwAside(attacker, target);
    }
    private throwAside(attacker: any, target: any): void {
        const { game, rests } = this, { currentTick: tick } = game;
        // The number of the vehicle: nobody is thrown twice in a row.
        if (!this.isReady(target, tick) || !canFly(target)) {
            return;
        }
        const { tile: origin } = attacker, aim = (): Landing | undefined => {
            const { tile } = target, way = distance(origin, tile) || 1, x = (tile.rx - origin.rx) / way, y = (tile.ry - origin.ry) / way;
            for (let cells = THROW.cells; cells > 0; cells--) {
                const to = game.map.tiles.getByMapCoords(Math.round(tile.rx + x * cells), Math.round(tile.ry + y * cells));
                if (to && to !== tile && !to.rampType && Math.abs(to.z - tile.z) < 2 && game.map.terrain.getPassableSpeed(to, target.rules.speedType, false, false) > 0 && !game.map.getGroundObjectsOnTile(to).some((object: any) => object.isTechno())) {
                    return { to, subCell: 0 };
                }
            }
            return undefined;
        };
        if (!aim()) {
            return;
        }
        const { ticks, height, stun, loss, rest } = THROW;
        rests.set(target.id, tick + rest);
        this.fly(target, new FlightTask(game, {
            aim, ticks, height,
            onStart: ({ to }) => game.events.dispatch(new HordeSignalEvent(HordeSignal.Throw, attacker, origin, { target, to, ticks })),
            onLand: () => {
                const { healthTrait } = target, harm = Math.min(healthTrait.getHitPoints() - 1, Math.floor(target.rules.strength * loss)), warhead = new Warhead(game.rules.getWarhead('ZSmashWH'));
                game.events.dispatch(new HordeSignalEvent(HordeSignal.Land, undefined, target.tile, { target }));
                harm > 0 && warhead.inflictDamage(harm, target, { player: this.owner, obj: undefined } as any, game, true);
            },
        }));
        target.unitOrderTrait.addTask(new WaitTicksTask(stun));
    }
    private roar(boss: any, tick: number): void {
        const { game, host } = this, { sight, radius, ticks, rest, calls } = ROAR;
        if (!this.isReady(boss, tick) || !listAround(game, boss.tile, sight).some((object) => object.owner !== this.owner && object.owner.isCombatant())) {
            return;
        }
        this.rests.set(boss.id, tick + rest);
        for (const other of listAround(game, boss.tile, radius)) {
            if (other.owner === this.owner && other !== boss) {
                this.hasted.set(other, tick + ticks);
                this.setPace(other);
            }
        }
        this.tell(HordeSignal.Roar, boss, { radius, ticks });
        const called = Array.from({ length: calls + host.level }, () => host.raise(WALKERS[this.roll(0, WALKERS.length - 1)], boss.tile)).filter((unit) => unit);
        called.length && this.tell(HordeSignal.Call, boss, { tiles: called.map(({ tile }) => tile) });
    }
    private setPace(unit: any): void {
        const isCharging = this.charges.has(unit);
        unit.crateBonuses.speed = (isCharging ? CHARGE.speed : 1) * (this.hasted.has(unit) ? ROAR.speed : 1);
        unit.crateBonuses.firepower = isCharging ? CHARGE.force : 1;
    }
    private fly(unit: any, flight: FlightTask): void {
        unit.unitOrderTrait.cancelAllTasks();
        unit.unitOrderTrait.addTask(flight);
    }
    private isReady({ id }: any, tick: number): boolean {
        return tick >= (this.rests.get(id) ?? 0);
    }
    private roll(min: number, max: number): number {
        return this.game.generateRandomInt(min, max);
    }
    private tell(signal: HordeSignal, unit: any, more: HordeSignalData): void {
        this.game.events.dispatch(new HordeSignalEvent(signal, unit, unit.tile, more));
    }
}
/** Time that the picture of the acid may take on its way. */
const SPIT = { ticks: 6 };
/** Light enough to be thrown, on firm ground, and not in the middle of something that must not be interrupted. */
function canFly(target: any): boolean {
    return target.isVehicle?.() && !!target.healthTrait.health && !target.isDestroyed && target.zone === ZoneType.Ground && !target.onBridge && target.rules.speed > 0 && target.rules.strength <= THROW.strength && LIGHT.includes(target.rules.armor)
        && !target.rules.harvester && !target.rules.naval && !target.moveTrait.isDisabled() && !target.warpedOutTrait.isActive() && !target.invulnerableTrait.isActive() && !target.dockableTrait?.dock && !target.deployerTrait?.isDeployed?.()
        && !target.parasiteableTrait?.isInfested?.() && target.unitOrderTrait.getTasks().every((task: any) => task.cancellable);
}
