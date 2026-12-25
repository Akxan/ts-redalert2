import { ObjectType } from '@/engine/type/ObjectType';
import type { GameApi } from '@/game/api/GameApi';
import { OrderType } from '@/game/order/OrderType';
import { SpeedType } from '@/game/type/SpeedType';
import { advance, crush, openFire } from './fire';
import type { Level } from './levels';
import type { Orders } from './Orders';
import { distance, minBy, nearest, type Own, type Place, type Rival, type Sight, type Sighting } from './Sight';
import { AIR, getOdds, leaveCrushed } from './strength';
import { ASSEMBLY, Stage, Troop, worthOf } from './Troop';
/** Cells around a house or a miner in which an enemy is a threat. */
const HOUSE_GUARD = 9, MINER_GUARD = 6;
/** People that are worth calling the miners for, how far away these may be, and how far from the yard the fight. */
const DRAFT_CROWD = 4, DRAFT_REACH = 42, DRAFT_ROOM = 17;
/** Cells between two enemies that belong together. */
const TOGETHER = 13;
/** Cells from one stop of a troop to the next. */
const STEP = 11;
/** Defenders are that much stronger than whoever comes. */
const ENOUGH = 1.7;
/** A smaller troop goes as well if it is worth that much in credits and the odds are so good. */
const BOLD = 2000, EASY = 2.6;
/** Below these odds defenders do not go out, unless the enemy is that close to the yard. */
const HOPELESS = 0.8, CORE = 7;
/** Units that wait this far from the rally point are called back. */
const LOOSE = 7;
/** Ticks without any enemy near after which a troop looks for another aim. */
const BORED = 150;
/** Below that health a vehicle goes to the depot, and above that one it is as good as new. */
const DAMAGED = 0.42, MENDED = 0.96;
/** Fast ones that find a miner alone. */
const RAIDERS = /^(HTNK|MTNK|FV|HTK|DRON|TNKD|TTNK)$/, RAID_SIZE = 4, RAID_PAUSE = 2200;
/** Those that go on their own. */
const SHIPS = /^(DEST|AEGIS|CARRIER|SUB|HYD|DRED)$/, PLANES = /^(ORCA|BEAG)$/, AIRSHIPS = /^ZEP$/;
const TICKS_PER_MINUTE = 900;
/** In a zombie match: cells around the base in which the dead are met, and the share of those with nothing to do that stay at home. */
const HUNT = 34, HOME_GUARD = 1 / 3;
/** Leads everybody who fights: guards the base, gathers troops, sends them and calls them back. */
export class General {
    readonly troops: Troop[] = [];
    /** Where those wait that have nothing to do. */
    rally: Place;
    isAlarmed = false;
    /** Attacks on the base that it could not stop at once. */
    fear = 0;
    /** Too few are left to hold the base: whatever does not fight has to wait. */
    isPressed = false;
    /** The enemy that is to be beaten first. */
    foe?: Rival;
    needsShips = false;
    /** Miners that help to defend the base. */
    readonly drafted = new Set<number>();
    private lastAttack = -Infinity;
    private lastRaid = 0;
    private lastFear = -Infinity;
    private readonly inDepot = new Set<number>();
    private checkedWay?: string;
    constructor(private readonly api: GameApi, private readonly sight: Sight, private readonly orders: Orders, private readonly level: Level) {
        this.rally = sight.home;
    }
    /** @param front Where the ways of the enemy come in */
    update(front: Place): void {
        const { sight, orders, level, troops } = this;
        this.rally = this.findRally(front);
        this.foe = this.chooseFoe();
        this.checkWay();
        for (const troop of troops) {
            troop.update(sight, orders, level, this.rally);
            this.lead(troop);
        }
        const tanks = sight.army.reduce((sum, { rules }) => sum + Number(rules.crusher), 0);
        this.isPressed = level.focuses && tanks < 3 && (this.isAlarmed || this.lastFear > sight.tick - TICKS_PER_MINUTE) && worthOf(sight.army) < 3000;
        for (let i = troops.length - 1; i >= 0; i--) {
            troops[i].isGone && troops.splice(i, 1);
        }
        const away = new Set(troops.flatMap(({ ids }) => [...ids])), special = (unit: Own) => PLANES.test(unit.name) || AIRSHIPS.test(unit.name) || SHIPS.test(unit.name);
        this.repair(away);
        const pool = sight.army.filter((unit) => !away.has(unit.id) && !special(unit) && !this.inDepot.has(unit.id));
        const free = this.defend(pool);
        if (!this.isAlarmed) {
            this.attack(free);
        }
        const sent = new Set(this.troops.flatMap(({ ids }) => [...ids]));
        for (const unit of free) {
            if (!sent.has(unit.id) && distance(unit, this.rally) > LOOSE && unit.isIdle) {
                advance(unit, this.rally, orders);
            }
        }
        this.fly(sight.army.filter(({ name }) => PLANES.test(name)));
        this.bomb(sight.army.filter(({ name }) => AIRSHIPS.test(name)));
        this.sail(sight.army.filter(({ name }) => SHIPS.test(name)));
    }
    private findRally(front: Place): Place {
        const { home } = this.sight, way = distance(home, front), share = way ? Math.min(1, 9 / way) : 0;
        return { rx: home.rx + (front.rx - home.rx) * share, ry: home.ry + (front.ry - home.ry) * share };
    }
    /** The nearest one, or the weakest if it is not far either. It stays the same one until it is beaten. */
    private chooseFoe(): Rival | undefined {
        const { sight } = this, rivals = sight.rivals, now = rivals.find(({ name }) => name === this.foe?.name);
        if (now) {
            return now;
        }
        const strength = (name: string) => worthOf([...sight.enemies.values()].filter(({ owner, isArmed }) => owner === name && isArmed).map(({ cost }) => ({ cost, health: 1 })));
        return minBy(rivals, (rival) => distance(rival, sight.home) + strength(rival.name) / 700);
    }
    /** Is there a way over land to the enemy? */
    private checkWay(): void {
        const { foe, sight: { home }, api } = this, key = foe && `${foe.name} ${home.rx} ${home.ry} ${Math.floor(api.getCurrentTick() / 1800)}`;
        if (!foe || foe.isHorde || key === this.checkedWay) {
            return;
        }
        this.checkedWay = key;
        const from = this.findLand(home), to = this.findLand(foe);
        this.needsShips = !!from && !!to && !api.mapApi.getReachabilityMap(SpeedType.Track, false).isReachable({ tile: from }, { tile: to });
    }
    private findLand({ rx, ry }: Place): any {
        const { mapApi } = this.api;
        for (let reach = 0; reach < 9; reach++) {
            for (let x = -reach; x <= reach; x++) {
                for (let y = -reach; y <= reach; y++) {
                    const tile = Math.max(Math.abs(x), Math.abs(y)) === reach ? mapApi.getTile(rx + x, ry + y) : undefined;
                    if (tile && mapApi.isPassableTile(tile, SpeedType.Track, false, false)) {
                        return tile;
                    }
                }
            }
        }
        return undefined;
    }
    // ------------------------------------------------------------ defence
    /** @returns Those that are not needed for it */
    private defend(pool: readonly Own[]): Own[] {
        const { sight, orders, level, troops } = this, threats = this.findThreats();
        this.isAlarmed = false;
        const wasDrafted = this.drafted.size > 0;
        this.drafted.clear();
        if (!threats.length) {
            return [...pool];
        }
        // The strongest group of them first, the others when somebody is left.
        const crowd = this.findCrowd(threats), spot = nearest(crowd, sight.home)!, byWay = [...pool].sort((a, b) => distance(a, spot) - distance(b, spot) || a.id - b.id), defenders: Own[] = [];
        const guns = sight.buildings.filter((house) => house.arm.range && distance(house, spot) < house.arm.range + 3);
        for (const unit of byWay) {
            if (defenders.length && this.compare(defenders, crowd, guns) > ENOUGH) {
                break;
            }
            defenders.push(unit);
        }
        const odds = this.compare(defenders, crowd, guns), isSmall = crowd.length < 3 && worthOf(crowd.map(({ cost }) => ({ cost, health: 1 }))) < 1000;
        this.isAlarmed = !isSmall && odds < 1.4;
        if (this.isAlarmed && sight.tick > this.lastFear + TICKS_PER_MINUTE) {
            this.lastFear = sight.tick;
            this.fear++;
        }
        if (odds < 1 && !isSmall) {
            // Everybody comes home who is not about to win over there.
            troops.filter((troop) => troop.stage !== Stage.Retreat && !troop.isRaid && (troop.stage === Stage.March || distance(troop.middle, sight.home) < 45)).forEach((troop) => (troop.stage = Stage.Retreat));
        }
        if (level.drafts && (odds < 1.2 || wasDrafted) && distance(spot, sight.home) < DRAFT_ROOM && pool.filter(({ rules }) => rules.crusher).length < 2) {
            this.draft(crowd, spot, wasDrafted);
        }
        // One after the other they would only fall one after the other: they wait at the yard until there are enough.
        const isHopeless = level.focuses && odds < HOPELESS && distance(spot, sight.home) > CORE;
        const free = isHopeless ? defenders : openFire(defenders, crowd, orders, level, sight.home);
        free.forEach((unit) => advance(unit, isHopeless ? sight.home : spot, orders));
        const busy = new Set(defenders.map(({ id }) => id));
        return byWay.filter(({ id }) => !busy.has(id));
    }
    /** An empty base needs its miners more than ore: their armor is thick and their tracks are wide. */
    private draft(crowd: readonly Sighting[], spot: Place, wasDrafted: boolean): void {
        const { sight, drafted, orders } = this, people = crowd.filter(({ rules }) => rules.crushable).length;
        if (people < (wasDrafted ? 1 : DRAFT_CROWD) || people < crowd.length * 0.75) {
            return;
        }
        const miners = sight.miners.filter((miner) => miner.rules.crusher && miner.health > 0.35 && distance(miner, spot) < DRAFT_REACH), rest = new Set(crush(miners, crowd, orders).map(({ id }) => id));
        for (const miner of miners) {
            drafted.add(miner.id);
            rest.has(miner.id) && orders.move(miner, OrderType.Move, spot);
        }
    }
    private findThreats(): Sighting[] {
        const { sight: { enemies, buildings, miners } } = this;
        return [...enemies.values()].filter((enemy) => (enemy.isArmed && !enemy.isBuilding || enemy.rules.engineer) && (buildings.some((house) => near(house, enemy, HOUSE_GUARD)) || miners.some((miner) => near(miner, enemy, MINER_GUARD))));
    }
    private findCrowd(threats: readonly Sighting[]): Sighting[] {
        let best: Sighting[] = [], most = -Infinity;
        for (const one of threats) {
            const crowd = threats.filter((other) => near(one, other, TOGETHER)), worth = crowd.reduce((sum, { cost }) => sum + cost, 0) - distance(one, this.sight.home);
            if (worth > most) {
                most = worth;
                best = crowd;
            }
        }
        return best;
    }
    private compare(ours: readonly Own[], theirs: readonly Sighting[], guns: readonly Own[] = []): number {
        return getOdds([...ours, ...guns], this.level.crushes ? leaveCrushed(ours, theirs) : theirs);
    }
    // ------------------------------------------------------------ the dead
    /** Nobody can go and end this war. Whoever has nothing to do at home helps a friend, or meets those that are on their way. */
    private hold(pool: readonly Own[]): void {
        const { level, troops, sight } = this, need = this.findNeed(sight.home);
        if (!need || troops.some(({ stage }) => stage !== Stage.Retreat)) {
            return;
        }
        const crowd = [...sight.enemies.values()].filter((enemy) => enemy.isArmed && near(enemy, need, TOGETHER)), most = Math.floor(pool.length * (1 - HOME_GUARD)), helpers: Own[] = [];
        for (const unit of [...pool].filter(({ health, arm }) => arm.range && (health > 0.5 || !level.repairs)).sort((a, b) => distance(a, need) - distance(b, need) || a.id - b.id).slice(0, most)) {
            if (helpers.length > 1 && this.compare(helpers, crowd) > ENOUGH) {
                break;
            }
            helpers.push(unit);
        }
        if (helpers.length > 1 && this.compare(helpers, crowd) >= level.attackOdds) {
            this.send(helpers, need, false);
        }
    }
    /** The dead at the houses of a friend, or else those that come near the own ones. */
    private findNeed(from: Place): Place | undefined {
        const { enemies, friends, home } = this.sight, dead = [...enemies.values()].filter(({ isArmed }) => isArmed);
        return nearest(dead.filter((one) => friends.some((house) => near(house, one, HOUSE_GUARD))), from) ?? nearest(dead.filter((one) => distance(one, home) < HUNT), from);
    }
    // ------------------------------------------------------------ attack
    private attack(pool: readonly Own[]): void {
        if (this.foe?.isHorde) {
            this.hold(pool);
            return;
        }
        const { sight, level, foe, troops, api, needsShips } = this, { tick } = sight, rate = api.getTickRate(), out = troops.filter(({ isRaid, stage }) => !isRaid && stage !== Stage.Retreat);
        if (!foe || needsShips || tick < Math.max(level.firstAttack.ticks, level.firstAttack.seconds * rate) || tick < this.lastAttack + level.pause * rate) {
            return;
        }
        const fit = pool.filter(({ health, arm }) => arm.range && (health > 0.5 || !level.repairs)), worth = worthOf(fit), { first, growth, most } = level.wave;
        // Whoever has just lost an attack has little to defend himself with.
        const chance = level.focuses ? Math.max(0.45, 1 - sight.slain / 4000) : 1;
        const needed = chance * Math.min(most, first + growth * Math.max(0, tick / TICKS_PER_MINUTE - 5)), isFull = sight.army.length >= level.mostUnits * 0.9;
        const main = out[0], target = main ? main.target : this.findTarget(foe);
        if (main) {
            // Those who are out there get help as soon as it is worth the way.
            if (out.length < level.troops && worth > Math.max(1800, Math.min(needed * 0.5, main.worth * 0.6)) && fit.length > 2) {
                this.send(fit, main.target, false);
            }
        }
        else if (fit.length > 1 && (worth >= Math.min(needed, level.focuses ? BOLD : Infinity) || isFull && worth > needed * 0.6)) {
            const guards = [...sight.enemies.values()].filter((enemy) => enemy.isArmed && (enemy.owner === foe.name || distance(enemy, target) < 15) && distance(enemy, target) < 26);
            const odds = this.compare(fit, guards);
            if (odds >= (worth >= needed ? level.attackOdds : EASY) || worth >= most * 0.95 || isFull) {
                this.send(fit, target, false);
                this.lastAttack = tick;
            }
        }
        if (level.raids && tick > this.lastRaid + RAID_PAUSE && tick > 3600) {
            this.raid(fit);
        }
    }
    /** What the next troop goes for: what is near its way in and keeps the enemy alive. */
    private findTarget(foe: { name: string } & Place, from: Place = this.sight.home): Place {
        const houses = [...this.sight.enemies.values()].filter(({ owner, isBuilding, rules }) => owner === foe.name && isBuilding && !rules.wall && !(rules.produceCashAmount > 0));
        const value = ({ rules }: Sighting) => rules.constructionYard ? 14 : rules.weaponsFactory ? 12 : rules.refinery ? 9 : rules.superWeapon ? 14 : 0;
        const best = minBy(houses, (house) => distance(house, from) - value(house));
        return best ?? this.explore(foe, from);
    }
    /** Nothing of the enemy is known: where he began, and then everywhere. */
    private explore(foe: Place, from: Place): Place {
        const { sight } = this;
        if (!sight.isSeen(foe)) {
            return foe;
        }
        const anybody = nearest([...sight.enemies.values()], from);
        if (anybody) {
            return anybody;
        }
        const { width, height } = this.api.mapApi.getRealMapSize(), places: Place[] = [];
        for (let rx = 6; rx < width; rx += 12) {
            for (let ry = 6; ry < height; ry += 12) {
                const tile = this.api.mapApi.getTile(rx, ry);
                if (tile && !sight.isSeen({ rx, ry }) && this.api.mapApi.isPassableTile(tile, SpeedType.Track, false, false)) {
                    places.push({ rx, ry });
                }
            }
        }
        return nearest(places, from) ?? foe;
    }
    private send(units: readonly Own[], target: Place, isRaid: boolean): void {
        const troop = new Troop(units, [], target, isRaid, this.sight.tick);
        troop.redirect(target, this.findStops(troop.middle, target, isRaid));
        this.troops.push(troop);
    }
    /** Where a troop waits for its last ones. */
    private findStops(from: Place, to: Place, isRaid: boolean): Place[] {
        const start = this.findLand(from), end = this.findLand(to), stops: Place[] = [];
        if (!start || !end) {
            return stops;
        }
        const nodes = this.api.mapApi.findPath(SpeedType.Track, false, { tile: start, onBridge: false }, { tile: end, onBridge: false }).map(({ tile }: any) => ({ rx: tile.rx, ry: tile.ry } as Place));
        if (nodes.length && distance(nodes[0], from) > distance(nodes[nodes.length - 1], from)) {
            nodes.reverse();
        }
        let last = from;
        for (const node of nodes) {
            if (distance(node, to) < (isRaid ? 5 : ASSEMBLY)) {
                break;
            }
            if (distance(node, last) >= (isRaid ? 2 * STEP : STEP)) {
                stops.push(node);
                last = node;
            }
        }
        return stops;
    }
    /** What a troop does when it has reached or lost its aim. */
    private lead(troop: Troop): void {
        const { sight, foe } = this;
        if (troop.isGone) {
            return;
        }
        if (troop.stage === Stage.Retreat) {
            if (distance(troop.middle, this.rally) < LOOSE + 3) {
                troop.ids.clear();
            }
            return;
        }
        const other = this.troops.find((candidate) => candidate !== troop && !candidate.isRaid && !troop.isRaid && candidate.stage !== Stage.Retreat && !candidate.isGone && distance(candidate.middle, troop.middle) < 9);
        if (other) {
            other.join(troop);
            return;
        }
        if (troop.stage === Stage.Assault && sight.tick - troop.seenAt > BORED) {
            if (troop.isRaid || !foe) {
                troop.stage = Stage.Retreat;
                return;
            }
            const target = foe.isHorde ? this.findNeed(troop.middle) : this.findTarget(foe, troop.middle);
            if (!target) {
                troop.stage = Stage.Retreat;
                return;
            }
            troop.redirect(target, this.findStops(troop.middle, target, false));
            troop.seenAt = sight.tick;
        }
    }
    private raid(fit: readonly Own[]): void {
        const { sight, foe } = this, miners = [...sight.enemies.values()].filter(({ rules, owner }) => rules.harvester && owner === foe!.name), raiders = fit.filter(({ name }) => RAIDERS.test(name)).slice(0, RAID_SIZE);
        const target = minBy(miners.filter((miner) => sight.dangersNear(miner, 11).length < 3), (miner) => distance(miner, sight.home));
        if (target && raiders.length === RAID_SIZE && !this.troops.some(({ isRaid }) => isRaid)) {
            this.lastRaid = sight.tick;
            this.send(raiders, target, true);
        }
    }
    // ------------------------------------------------------------ the others
    private repair(away: ReadonlySet<number>): void {
        const { sight, inDepot, orders, level } = this, depot = sight.buildings.find(({ rules }) => rules.unitRepair && /DEPT$/.test(rules.name));
        for (const unit of sight.army) {
            if (inDepot.has(unit.id) && (unit.health > MENDED || !depot)) {
                inDepot.delete(unit.id);
            }
        }
        if (!level.repairs || !depot || this.isAlarmed) {
            inDepot.clear();
            return;
        }
        for (const unit of sight.army) {
            if (unit.health < DAMAGED && (unit.type as unknown) === ObjectType.Vehicle && !unit.rules.naval && unit.kind !== AIR && !away.has(unit.id) && inDepot.size < 4) {
                inDepot.add(unit.id);
            }
            if (inDepot.has(unit.id)) {
                orders.aim(unit, OrderType.Dock, depot.id);
            }
        }
    }
    /** Planes hit what is dear and badly guarded, and fly back by themselves. */
    private fly(planes: readonly Own[]): void {
        const ready = planes.filter(({ ammo, isIdle }) => ammo && isIdle);
        if (ready.length < Math.min(2, planes.length) || !ready.length) {
            return;
        }
        const { sight, orders } = this, enemies = [...sight.enemies.values()], guards = enemies.filter(({ arm }) => arm.hurts[AIR] > 0);
        const target = minBy(enemies.filter(({ kind, rules }) => ready[0].arm.hurts[kind] > 0 && !rules.wall), (enemy) => {
            const { cost, hp, rules, isBuilding, arm } = enemy, worth = cost * (rules.harvester ? 1.6 : arm.range >= 9 ? 1.6 : isBuilding && rules.power > 0 ? 1.2 : isBuilding ? 0.5 : 0.8);
            return -worth / (300 + hp) + 0.9 * guards.filter((guard) => near(guard, enemy, 9)).length + distance(enemy, sight.home) / 200;
        });
        target && ready.forEach((plane) => orders.aim(plane, OrderType.Attack, target.id));
    }
    /** Airships go for houses, two at a time. */
    private bomb(ships: readonly Own[]): void {
        const { sight, orders, foe } = this, houses = [...sight.enemies.values()].filter(({ isBuilding, owner, rules }) => isBuilding && owner === foe?.name && !rules.wall);
        for (const ship of ships) {
            const guns = houses.filter(({ arm }) => arm.hurts[AIR] > 0);
            const target = minBy(houses, (house) => distance(house, ship) - (house.rules.weaponsFactory ? 14 : house.rules.constructionYard ? 10 : house.rules.power > 0 ? 6 : 0) + 6 * guns.filter((gun) => near(gun, house, 8)).length);
            const isReady = ships.length > 1 || distance(ship, sight.home) > 20;
            if (target && isReady) {
                if (orders.targetOf(ship, OrderType.Attack) === undefined || !houses.some(({ id }) => id === orders.targetOf(ship, OrderType.Attack))) {
                    orders.aim(ship, OrderType.Attack, target.id);
                }
            }
            else if (foe && isReady) {
                orders.move(ship, OrderType.AttackMove, foe);
            }
        }
    }
    /** Ships gather before their yard and shell what they reach from the water. */
    private sail(ships: readonly Own[]): void {
        const { sight, orders, level, foe, api } = this;
        if (!ships.length) {
            return;
        }
        const near = [...sight.enemies.values()].filter((enemy) => ships.some((ship) => distance(ship, enemy) < ship.arm.range + 5)), free = near.length ? openFire(ships, near, orders, level, sight.home) : [...ships];
        const target = foe && this.findTarget(foe), { first, seconds } = { first: level.wave.first, seconds: level.firstAttack.seconds };
        if (!target || worthOf(ships) < first || sight.tick < seconds * api.getTickRate()) {
            return;
        }
        const water = this.findWater(target, ships[0]);
        water && free.forEach((ship) => advance(ship, water, orders));
    }
    private findWater(to: Place, ship: Own): Place | undefined {
        const { mapApi } = this.api, regions = mapApi.getReachabilityMap(SpeedType.Float, false);
        for (let reach = 1; reach < 24; reach++) {
            for (let x = -reach; x <= reach; x++) {
                for (let y = -reach; y <= reach; y += Math.abs(x) === reach ? 1 : 2 * reach) {
                    const tile = mapApi.getTile(to.rx + x, to.ry + y);
                    if (tile && regions.isReachable({ tile: ship.tile }, { tile })) {
                        return { rx: tile.rx, ry: tile.ry };
                    }
                }
            }
        }
        return undefined;
    }
}
function near(a: Place, b: Place, reach: number): boolean {
    return Math.abs(a.rx - b.rx) <= reach && Math.abs(a.ry - b.ry) <= reach;
}
