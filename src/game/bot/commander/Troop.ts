import type { Level } from './levels';
import { advance, openFire, withdraw } from './fire';
import type { Orders } from './Orders';
import { distance, middleOf, nearest, type Own, type Place, type Sight, type Sighting } from './Sight';
import { getOdds, leaveCrushed } from './strength';
export enum Stage {
    /** On its way together, from one place to the next. */
    March,
    Assault,
    /** It has lost too much and goes home. */
    Retreat
}
/** Cells around a troop in which it cares for enemies. */
const CONTACT = 12;
/** Share of a troop that has to be at a place before it goes on, and ticks that it waits for the others. */
const TOGETHER = 0.72, WAITING = 420;
/** Cells before the target at which the others are waited for once more. */
export const ASSEMBLY = 13;
/** Troops with less than that share of their first worth are spent. */
const SPENT = 0.3;
/** Some units that have one aim and stay together. */
export class Troop {
    readonly ids = new Set<number>();
    stage = Stage.March;
    units: Own[] = [];
    middle: Place;
    /** Ticks since the last enemy was near. */
    seenAt: number;
    private arrivedAt?: number;
    private readonly first: number;
    /**
     * @param way Places on the way to the target
     * @param target Where the enemy has something that has to go
     */
    constructor(units: readonly Own[], private way: Place[], public target: Place, readonly isRaid: boolean, private readonly since: number) {
        units.forEach(({ id }) => this.ids.add(id));
        this.units = [...units];
        this.middle = middleOf(units);
        this.first = worthOf(units);
        this.seenAt = since;
    }
    get isGone(): boolean {
        return !this.ids.size;
    }
    get worth(): number {
        return worthOf(this.units);
    }
    /** Another aim, straight away. */
    redirect(target: Place, way: Place[]): void {
        this.target = target;
        this.way = way;
        this.stage = Stage.March;
        this.arrivedAt = undefined;
    }
    join(other: Troop): void {
        other.ids.forEach((id) => this.ids.add(id));
        other.ids.clear();
    }
    update(sight: Sight, orders: Orders, level: Level, home: Place): void {
        this.units = sight.army.filter(({ id }) => this.ids.has(id));
        this.ids.clear();
        this.units.forEach(({ id }) => this.ids.add(id));
        const { units } = this;
        if (!units.length) {
            return;
        }
        this.middle = middleOf(units);
        if (this.stage === Stage.Retreat) {
            units.forEach((unit) => withdraw(unit, home, orders));
            return;
        }
        // Oil is worth more to an engineer than to a gun.
        const near = [...sight.enemies.values()].filter((enemy) => !(enemy.rules.produceCashAmount > 0) && (distance(enemy, this.middle) < CONTACT + Math.sqrt(units.length) || units.some((unit) => Math.abs(unit.rx - enemy.rx) < 8 && Math.abs(unit.ry - enemy.ry) < 8)));
        const armed = near.filter(({ isArmed }) => isArmed);
        if (near.length) {
            this.seenAt = sight.tick;
        }
        if (armed.length && this.shouldGoBack(armed, sight, level)) {
            this.stage = Stage.Retreat;
            units.forEach((unit) => withdraw(unit, home, orders));
            return;
        }
        // On the way only those that shoot back are worth a stop.
        const targets = this.stage === Stage.Assault || this.isRaid ? near : armed;
        const free = targets.length ? openFire(units, targets, orders, level, home) : units;
        if (this.stage === Stage.March) {
            this.march(free, armed.length > 0, sight.tick, orders);
        }
        else {
            const aim = nearest(targets, this.middle) ?? this.target;
            free.forEach((unit) => advance(unit, aim, orders));
        }
    }
    private shouldGoBack(armed: readonly Sighting[], { army, tick }: Sight, { retreatOdds, crushes }: Level): boolean {
        // Whoever of the others is close by helps.
        const friends = army.filter((unit) => this.ids.has(unit.id) || distance(unit, this.middle) < CONTACT);
        const odds = getOdds(friends, crushes ? leaveCrushed(friends, armed) : armed);
        return tick - this.since > 60 && (odds < retreatOdds || this.worth < this.first * SPENT && odds < 1.2);
    }
    private march(free: readonly Own[], isFighting: boolean, tick: number, orders: Orders): void {
        const { way, units } = this, next = way[0] ?? this.target, room = 3.5 + 1.2 * Math.sqrt(units.length);
        free.forEach((unit) => advance(unit, isFighting ? this.middle : next, orders));
        if (isFighting) {
            return;
        }
        const there = units.filter((unit) => distance(unit, next) <= room).length;
        if (there) {
            this.arrivedAt ??= tick;
        }
        if (there >= units.length * TOGETHER || this.arrivedAt !== undefined && tick - this.arrivedAt > WAITING) {
            way.shift();
            this.arrivedAt = undefined;
            if (!way.length) {
                this.stage = Stage.Assault;
            }
        }
    }
}
export const worthOf = (units: readonly Pick<Own, 'cost' | 'health'>[]): number => units.reduce((sum, { cost, health }) => sum + cost * (0.35 + 0.65 * health), 0);
