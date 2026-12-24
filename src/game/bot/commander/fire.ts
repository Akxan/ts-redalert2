import { StanceType } from '@/game/gameobject/infantry/StanceType';
import { OrderType } from '@/game/order/OrderType';
import type { Level } from './levels';
import type { Orders } from './Orders';
import { distance, minBy, type Own, type Place, type Sighting } from './Sight';
import { AIR } from './strength';
/** Cells beyond its range in which a unit still goes for somebody. */
const EAGER = 5;
/** Ticks of fire that are planned ahead: more units than that kills are not needed for one target. */
const AHEAD = 90;
/** A unit stays with its target until another one is that much better. */
const LOYAL = 1.45;
/** Units with that range keep away from whoever comes closer than that. */
const FAR = 9, TOO_CLOSE = 5;
/** How much it matters that something goes. Whoever shoots back goes first. */
function worthOf({ isArmed, isBuilding, rules, arm, name }: Sighting): number {
    if (isArmed) {
        // Those that hurt much and stand far behind are dangerous.
        return (isBuilding ? 1.5 : 1.8) + (arm.range >= FAR ? 0.8 : 0);
    }
    if (!isBuilding) {
        return rules.harvester ? 1.5 : rules.engineer || rules.deploysInto ? 1.6 : 0.8;
    }
    return rules.constructionYard || rules.superWeapon ? 0.6 : rules.weaponsFactory || rules.refinery ? 0.5 : /POWR$|NANRCT/.test(name) ? 0.45 : 0.3;
}
/**
 * Gives everybody the target that he can hurt best, and several the same one if that kills it.
 * @returns Those that found nobody to shoot at
 */
export function openFire(units: readonly Own[], enemies: readonly Sighting[], orders: Orders, level: Level, home: Place): Own[] {
    const idle: Own[] = [];
    enemies.forEach((enemy) => (enemy.planned = 0));
    for (const unit of level.crushes ? crush(units, enemies, orders) : units) {
        const { arm, kind } = unit, reach = arm.range + EAGER, before = orders.targetOf(unit, OrderType.Attack);
        let best: Sighting | undefined, most = 0;
        for (const enemy of enemies) {
            const hurt = arm.hurts[enemy.kind];
            if (hurt <= 0 || Math.abs(enemy.rx - unit.rx) > reach + 2 || Math.abs(enemy.ry - unit.ry) > reach + 2) {
                continue;
            }
            const way = distance(unit, enemy) - (enemy.isBuilding ? 1.5 : 0);
            if (way > reach) {
                continue;
            }
            let worth = worthOf(enemy) * hurt / (1 + 0.45 * Math.max(0, way - arm.range));
            if (level.focuses) {
                // Weak ones first, but not all at the same.
                worth *= (0.6 + 40 * hurt / (enemy.hp + 60)) * (enemy.planned > enemy.hp ? 0.15 : enemy.planned ? 1.25 : 1);
            }
            else {
                worth = 1 / (1 + way) * (enemy.isArmed ? 2 : 1);
            }
            if (enemy.id === before) {
                worth *= LOYAL;
            }
            if (worth > most) {
                most = worth;
                best = enemy;
            }
        }
        if (!best) {
            idle.push(unit);
            continue;
        }
        best.planned += arm.hurts[best.kind] * AHEAD;
        const threat = level.focuses && arm.range >= FAR && unit.name !== 'SNIPE' && kind !== undefined ? minBy(enemies.filter(({ isArmed, isBuilding }) => isArmed && !isBuilding), (enemy) => distance(enemy, unit)) : undefined;
        if (threat && distance(threat, unit) < Math.max(arm.least, TOO_CLOSE)) {
            const way = Math.max(1, distance(unit, home));
            orders.move(unit, OrderType.Move, { rx: unit.rx + (home.rx - unit.rx) / way * 5, ry: unit.ry + (home.ry - unit.ry) / way * 5 });
        }
        else {
            shoot(unit, best, orders);
        }
    }
    return idle;
}
/** Cells in which a tank goes for people under its tracks, and in which more of them make a cell worth more. */
const CRUSH_REACH = 8, CRUSH_ROOM = 1.6;
/** So many people for each tank or tower of the enemy nearby make it worth to roll and not to shoot. */
const CROWD = 2.5;
/** Cells that a tank rolls on behind somebody, so that it does not stop on top of him. */
const ROLL_OUT = 1.4;
/**
 * Tanks roll over people who stand on the ground: that is quicker than shooting them one after the other.
 * @returns Those that have nobody to roll over
 */
export function crush(units: readonly Own[], enemies: readonly Sighting[], orders: Orders): Own[] {
    const people = enemies.filter(({ rules, kind }) => rules.crushable && kind <= 2), rest: Own[] = [], aimed = new Map<Sighting, number>();
    for (const unit of units) {
        if (!unit.rules.crusher || !people.length || !isCrowd(unit, enemies)) {
            rest.push(unit);
            continue;
        }
        let best: Sighting | undefined, most = 0;
        for (const one of people) {
            const way = distance(unit, one);
            if (way < CRUSH_REACH) {
                const crowd = people.reduce((sum, other) => sum + Number(distance(one, other) < CRUSH_ROOM), 0), worth = Math.sqrt(crowd) / (1.5 + way) / (1 + 0.6 * (aimed.get(one) ?? 0));
                if (worth > most) {
                    most = worth;
                    best = one;
                }
            }
        }
        if (!best) {
            rest.push(unit);
            continue;
        }
        const { rx, ry } = best, way = Math.max(0.5, distance(unit, best));
        people.forEach((other) => distance(best!, other) < CRUSH_ROOM && aimed.set(other, (aimed.get(other) ?? 0) + 1));
        orders.move(unit, OrderType.Move, { rx: rx + (rx - unit.rx) / way * ROLL_OUT, ry: ry + (ry - unit.ry) / way * ROLL_OUT });
    }
    return rest;
}
function isCrowd(unit: Own, enemies: readonly Sighting[]): boolean {
    let people = 0, others = 0;
    for (const { rules, kind, isArmed, rx, ry } of enemies) {
        if (Math.abs(rx - unit.rx) <= CRUSH_REACH && Math.abs(ry - unit.ry) <= CRUSH_REACH) {
            rules.crushable && kind <= 2 ? people++ : isArmed && kind !== AIR && others++;
        }
    }
    return people > others * CROWD;
}
/** Soldiers of the Allies shoot better out of a position. */
function shoot(unit: Own, target: Sighting, orders: Orders): void {
    if (unit.name === 'E1') {
        const isDug = unit.stance as unknown === StanceType.Deployed, reach = unit.secondaryWeapon?.maxRange ?? 5, isNear = distance(unit, target) <= reach - (isDug ? 0 : 0.5);
        if (isNear !== isDug) {
            orders.do(unit, OrderType.DeploySelected);
            return;
        }
        if (isDug) {
            return;
        }
    }
    orders.aim(unit, OrderType.Attack, target.id);
}
/** Sends somebody on his way, who shoots at what he meets. */
export function advance(unit: Own, to: Place, orders: Orders): void {
    if (unit.name === 'E1' && unit.stance as unknown === StanceType.Deployed) {
        orders.do(unit, OrderType.DeploySelected);
        return;
    }
    orders.move(unit, OrderType.AttackMove, to);
}
export function withdraw(unit: Own, to: Place, orders: Orders): void {
    if (unit.name === 'E1' && unit.stance as unknown === StanceType.Deployed) {
        orders.do(unit, OrderType.DeploySelected);
        return;
    }
    orders.move(unit, OrderType.Move, to);
}
