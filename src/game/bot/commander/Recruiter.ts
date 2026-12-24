import type { ActionsApi } from '@/game/api/ActionsApi';
import type { ProductionApi } from '@/game/api/ProductionApi';
import { QueueStatus, QueueType } from '@/game/player/production/ProductionQueue';
import type { Level } from './levels';
import { Need, type Purse } from './Purse';
import { minBy, type Sight, type Sighting } from './Sight';
import { AIR, armOf, hurtOf, KINDS, shareOf } from './strength';
/** How much of the army each unit should make up when nothing is known of the enemy. What is not here is never built for the troops. */
const MIX: Readonly<Record<string, number>> = {
    // Allies
    E1: 3, MTNK: 10, FV: 2, TNKD: 2, SREF: 3, MGTK: 10, JUMPJET: 3, ADOG: 1.5, SNIPE: 1.5, TANY: 1, ORCA: 2, BEAG: 2.5,
    // Soviets
    E2: 4, DOG: 0.8, HTNK: 10, HTK: 2, V3: 3, APOC: 8, TTNK: 5, DRON: 2.5, FLAKT: 1, SHK: 5, DESO: 2, TERROR: 1, DTRUCK: 1, ZEP: 2,
    // At sea
    DEST: 6, AEGIS: 1.5, CARRIER: 5, SUB: 5, HYD: 1.5, DRED: 6,
};
const SHIPS = /^(DEST|AEGIS|CARRIER|SUB|HYD|DRED)$/, PLANES = /^(ORCA|BEAG)$/, FLYERS = /^(JUMPJET|ZEP)$/;
/** At most so many of these, however many others there are. */
const MOST: Readonly<Record<string, number>> = { TANY: 1, DOG: 10, ADOG: 14, DTRUCK: 2, TERROR: 4, SNIPE: 4, DESO: 4, ZEP: 4, ORCA: 4, BEAG: 4, JUMPJET: 8, V3: 8, SREF: 10, AEGIS: 2, HYD: 3 };
/** Make-up of an enemy that nobody has seen yet: people, light and heavy vehicles, houses. */
const UNKNOWN: readonly number[] = Array.from({ length: KINDS }, (_, kind) => [0.12, 0.06, 0.04, 0.12, 0.08, 0.33, 0.05, 0.1, 0.1, 0, 0, 0][kind]);
/** How far knowledge of the enemy may change the share of a unit. */
const LEAST = 0.35, GREATEST = 2.6;
/** Share of what it knows of the armies of its enemies that it wants to have at least. */
const MATCH = 0.7;
/** So many miners come first where money is short, with that share of the usual guard. */
const MINERS_FIRST = 2, POOR_GUARD = 0.5;
const REFINERY_PRICE = 2000;
/** Price of an engineer. */
const ENGINEER = 500;
/** Dogs are good for nothing but people: they come when most of the enemies are people, and as long as there is no tank. */
const DOGS = /^A?DOG$/, DOG_SHARE = 0.7;
/** Against a crowd of soldiers the quick half-track is worth more than its flak: two of them roll over eighteen. */
const ROLLER = 4;
/** Buildings and vehicles in a queue at the same time. */
const AHEAD = 2;
/** Works out who is trained and built next. */
export class Recruiter {
    /** Somebody is wanted at once, whatever it costs. */
    isAlarmed = false;
    isPressed = false;
    /** There is no way to the enemy over land. */
    needsShips = false;
    engineersWanted = 0;
    scoutsWanted = 0;
    wantsYard = false;
    private worked = 0;
    private looks = 0;
    constructor(private readonly sight: Sight, private readonly actions: ActionsApi, private readonly production: ProductionApi, private readonly purse: Purse, private readonly level: Level) { }
    /** @param isGrown The base has all that makes money */
    update(isGrown: boolean): void {
        const { sight, level, production } = this;
        this.looks++;
        const units = sight.army.length + this.queued(), isFull = units >= level.mostUnits;
        // Some have to be there from the start, or the first ones to come walk right in.
        const hasFactory = sight.has(/^(GA|NA)WEAP$/), known = level.focuses ? [...sight.enemies.values()].reduce((sum, { isArmed, isBuilding, cost }) => sum + (isArmed && !isBuilding ? cost : 0), 0) : 0;
        // Where there is little ore the second miner is worth more than the third tank, unless the enemy is known to have more.
        const isPoor = level.focuses && sight.miners.length < Math.min(MINERS_FIRST, level.refineries * level.minersPerRefinery);
        const least = hasFactory ? Math.min(level.guard.most, Math.max(level.guard.growth * sight.tick / 900 * (isPoor ? POOR_GUARD : 1), known * MATCH)) : Math.max(level.watch, Math.min(level.watch * 2, known * MATCH)), owned = this.countOwned(), isBare = [...owned.values()].reduce((sum, worth) => sum + worth, 0) < least;
        const rests = !this.isAlarmed && this.worked > this.looks * level.diligence;
        if (this.savesForRefinery(hasFactory)) {
            return;
        }
        this.trainHelpers();
        if (isFull || rests) {
            return;
        }
        this.worked++;
        const against = this.findShare(), need = this.isAlarmed || isBare ? Need.Urgent : isGrown ? Need.Soon : Need.Useful;
        // Vehicles first, people for what is left of the money.
        const vehicles = production.getQueueData(QueueType.Vehicles).size;
        for (const queue of [QueueType.Vehicles, QueueType.Ships, QueueType.Aircrafts, QueueType.Infantry]) {
            const { status, size } = production.getQueueData(queue);
            if (status === QueueStatus.OnHold) {
                this.actions.resumeProduction(queue);
            }
            const isInfantry = queue === QueueType.Infantry, isWanted = !isInfantry || (hasFactory ? sight.credits > (this.isAlarmed || isBare ? 800 : 1500) || !vehicles : isBare || this.isAlarmed && !(level.drafts && sight.miners.length));
            if (size < (isInfantry && sight.credits < 3000 ? 1 : AHEAD) && isWanted) {
                const best = this.choose(queue, against, owned);
                best && this.purse.affords(best.cost, isInfantry && hasFactory ? Need.Nice : need) && this.order(queue, best);
            }
        }
    }
    /** Without a refinery every credit that goes into one more tank is a credit nearer to the end. */
    private savesForRefinery(hasFactory: boolean): boolean {
        const { sight, level, production, actions } = this, builds = production.getQueueData(QueueType.Structures).items[0]?.rules, price = builds && /REFN$/.test(builds.name) ? 0 : REFINERY_PRICE;
        if (!level.focuses || !hasFactory || !sight.buildings.some(({ rules }) => rules.constructionYard) || sight.has(/REFN$/) || sight.credits > price + 1500) {
            return false;
        }
        for (const queue of [QueueType.Vehicles, QueueType.Infantry, QueueType.Aircrafts, QueueType.Ships]) {
            const { status, items } = production.getQueueData(queue), first = items[0];
            // What is nearly paid for may be finished.
            if (status === QueueStatus.Active && first && first.spent < first.rules.cost * 0.7) {
                actions.pauseProduction(queue);
            }
        }
        return true;
    }
    private trainHelpers(): void {
        const { sight, level, production } = this, vehicles = production.getQueueData(QueueType.Vehicles), people = production.getQueueData(QueueType.Infantry);
        const isWaiting = (queue: typeof vehicles, test: (rules: any) => boolean): boolean => queue.items.some(({ rules }) => test(rules));
        const refineries = sight.count(/REFN$/), miners = sight.miners.length, wanted = Math.round(refineries * level.minersPerRefinery);
        // The first tanks come before one more miner: without them there is soon nothing left to mine for.
        const hasGuard = !miners || sight.army.filter(({ rules }) => rules.crusher).length >= Math.min(3, miners);
        const first = vehicles.items[0];
        if (this.isPressed && miners && first?.rules.harvester && first.spent < first.rules.cost * 0.5) {
            // A tank takes half the time of a miner, and there may be no base left to mine for.
            this.actions.unqueueFromProduction(QueueType.Vehicles, first.rules.name, first.rules.type, 1);
        }
        if (refineries && miners < wanted && hasGuard && !(this.isPressed && miners) && !isWaiting(vehicles, ({ harvester }) => harvester)) {
            const miner = production.getAvailableObjects(QueueType.Vehicles).find(({ harvester }: any) => harvester);
            if (miner && sight.ore.length > 20) {
                this.purse.affords(miner.cost, Need.Soon) ? this.order(QueueType.Vehicles, miner) : this.purse.save(miner.cost, Need.Soon);
            }
        }
        if (this.wantsYard && !isWaiting(vehicles, ({ deploysInto }) => !!deploysInto)) {
            const yard = production.getAvailableObjects(QueueType.Vehicles).find(({ name }: any) => /^[AS]MCV$/.test(name));
            yard && this.order(QueueType.Vehicles, yard);
        }
        const engineers = sight.others.filter(({ rules }) => rules.engineer).length;
        if (engineers < this.engineersWanted && !this.isPressed && !isWaiting(people, ({ engineer }) => engineer) && this.purse.affords(ENGINEER, Need.Soon)) {
            const engineer = production.getAvailableObjects(QueueType.Infantry).find(({ engineer }: any) => engineer);
            engineer && this.order(QueueType.Infantry, engineer);
        }
        if (this.scoutsWanted > 0 && !isWaiting(people, ({ name }) => /DOG$/.test(name))) {
            const dog = production.getAvailableObjects(QueueType.Infantry).find(({ name }: any) => /DOG$/.test(name));
            if (dog) {
                this.scoutsWanted--;
                this.order(QueueType.Infantry, dog);
            }
        }
    }
    private queued(): number {
        return [QueueType.Vehicles, QueueType.Infantry, QueueType.Aircrafts, QueueType.Ships].reduce((sum, queue) => sum + this.production.getQueueData(queue).size, 0);
    }
    /** Worth of each kind that is there or on its way. */
    private countOwned(): Map<string, number> {
        const owned = new Map<string, number>(), add = (name: string, cost: number) => owned.set(name, (owned.get(name) ?? 0) + cost);
        this.sight.army.forEach(({ name, cost }) => add(name, cost));
        for (const queue of [QueueType.Vehicles, QueueType.Infantry, QueueType.Aircrafts, QueueType.Ships]) {
            this.production.getQueueData(queue).items.forEach(({ rules, quantity }) => add(rules.name, rules.cost * quantity));
        }
        return owned;
    }
    /** What the enemies are made of. */
    private findShare(): readonly number[] {
        const known = [...this.sight.enemies.values()].filter(({ isArmed }) => isArmed);
        if (!this.level.counters || known.length < 4) {
            return UNKNOWN;
        }
        const share = shareOf(known);
        return share.map((part, kind) => part * 0.75 + UNKNOWN[kind] * 0.25);
    }
    private choose(queue: QueueType, against: readonly number[], owned: ReadonlyMap<string, number>): any {
        const { sight, needsShips, level } = this, isAlone = needsShips;
        const candidates = this.production.getAvailableObjects(queue).filter(({ name, cost }: any) => MIX[name] && (owned.get(name) ?? 0) < (MOST[name] ?? 99) * cost
            && (SHIPS.test(name) ? isAlone : !isAlone || FLYERS.test(name) || PLANES.test(name) || (owned.get(name) ?? 0) < 4 * cost) && (level.counters || !PLANES.test(name)));
        // Whoever is furthest behind his share.
        const hasFactory = sight.has(/^(GA|NA)WEAP$/), people = against === UNKNOWN ? 0 : against[0] + against[1] + against[2], needsDogs = people > DOG_SHARE && !sight.army.some(({ rules }) => rules.crusher);
        return minBy(candidates.filter(({ name }: any) => (!DOGS.test(name) || needsDogs) && (name !== 'SHK' || hasFactory)) as any[], (rules) => {
            const isRoller = level.crushes && people > DOG_SHARE && rules.name === 'HTK';
            return ((owned.get(rules.name) ?? 0) + rules.cost * 0.5) / (MIX[rules.name] * (isRoller ? ROLLER : 1) * this.valueAgainst(rules, against));
        });
    }
    /** How good a unit is against these, compared with an enemy that nobody knows. */
    private valueAgainst(rules: any, share: readonly number[]): number {
        if (share === UNKNOWN) {
            return 1;
        }
        const weapon = (name?: string) => name ? this.weaponOf(name) : undefined;
        const arm = armOf({ primaryWeapon: weapon(rules.primary), secondaryWeapon: weapon(rules.secondary) } as any), usual = hurtOf(arm, UNKNOWN);
        const change = usual ? hurtOf(arm, share) / usual : 1;
        const people = this.level.crushes && rules.crusher ? 1.5 * (share[0] + share[1] + share[2]) : 0;
        return Math.max(LEAST, Math.min(GREATEST, change + people)) * (1 + 3 * share[AIR] * Number(arm.hurts[AIR] > 0));
    }
    private weaponOf(name: string): any {
        const rulesApi = this.sight.api.rulesApi as any, rules = rulesApi.getWeapon(name);
        return { type: 0, rules, projectileRules: rulesApi.getProjectile(rules.projectile), warheadRules: rulesApi.getWarhead(rules.warhead), minRange: rules.minimumRange, maxRange: rules.range };
    }
    private order(queue: QueueType, { name, type, cost }: any): void {
        this.purse.spend(cost);
        this.actions.queueForProduction(queue, name, type, 1);
    }
}
/** Worth of all enemies in the air that are known. */
export function worthOfPlanes(enemies: Iterable<Sighting>): number {
    let worth = 0;
    for (const { kind, cost, name, isBuilding } of enemies) {
        // Planes on the ground count as well.
        if (!isBuilding && (kind === AIR || PLANES.test(name) || FLYERS.test(name))) {
            worth += cost;
        }
    }
    return worth;
}
