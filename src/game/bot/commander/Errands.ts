import type { ActionsApi } from '@/game/api/ActionsApi';
import type { GameApi } from '@/game/api/GameApi';
import { OrderType } from '@/game/order/OrderType';
import { SpeedType } from '@/game/type/SpeedType';
import { SuperWeaponType } from '@/game/type/SuperWeaponType';
import { SuperWeaponStatus } from '@/game/SuperWeapon';
import type { Level } from './levels';
import type { Orders } from './Orders';
import { distance, minBy, nearest, type Own, type Place, type Sight, type Sighting } from './Sight';
import { Stage, type Troop } from './Troop';
/** Cells around the base in which engineers look for oil. */
const OIL_REACH = 75, OIL_NEAR = 38;
/** Ticks from one look at the super weapons to the next, and from one look for oil. */
const WEAPON_CHECK = 30, OIL_CHECK = 300;
/** Cells around its middle that a great bomb destroys, and worth in credits below which it is kept. */
const BLAST = 5, WORTHWHILE = 3500;
/** Ticks in which those around a miner could destroy it: then it runs. */
const HUNT = 450;
/** Cells along the side of what counts as one field of ore, and ticks for one bale of it. */
const FIELD = 5, BALE = 18;
/** Ticks after which a yard that cannot unpack looks for another place. */
const UNPACKING = 40;
/** All that is neither building nor fighting: unpacks the yard, sends engineers and scouts, wakes up miners, fires the super weapons. */
export class Errands {
    /** Engineers that are needed for the oil that is left. */
    engineersWanted = 0;
    private readonly scouts = new Set<number>();
    private readonly visited = new Set<string>();
    /** Miners that know their field. */
    private readonly sent = new Set<number>();
    private weaponsAt = -Infinity;
    private oilAt = -Infinity;
    private oil: { id: number; rx: number; ry: number }[] = [];
    private unpackedAt = -Infinity;
    private tries = 0;
    constructor(private readonly api: GameApi, private readonly sight: Sight, private readonly orders: Orders, private readonly actions: ActionsApi, private readonly level: Level) { }
    /** @param drafted Miners that have something else to do */
    update(foe: ({ name: string } & Place) | undefined, troops: readonly Troop[], rally: Place, drafted: ReadonlySet<number>): void {
        this.unpack();
        this.gather(drafted);
        this.capture();
        this.explore();
        if (this.sight.tick >= this.weaponsAt + WEAPON_CHECK) {
            this.weaponsAt = this.sight.tick;
            this.fire(foe, troops, rally);
        }
    }
    // ------------------------------------------------------------ the yard
    private unpack(): void {
        const { sight, api, actions } = this, yard = sight.others.find(({ rules }) => rules.deploysInto && api.getGeneralRules().baseUnit.includes(rules.name));
        if (!yard || sight.buildings.some(({ rules }) => rules.constructionYard) || sight.tick < this.unpackedAt + UNPACKING) {
            return;
        }
        this.unpackedAt = sight.tick;
        if (++this.tries % 4) {
            actions.orderUnits([yard.id], OrderType.DeploySelected);
            return;
        }
        for (let reach = 2; reach <= 14; reach++) {
            for (let x = -reach; x <= reach; x++) {
                for (let y = -reach; y <= reach; y += Math.abs(x) === reach ? 1 : 2 * reach) {
                    const tile = api.mapApi.getTile(yard.rx + x, yard.ry + y);
                    if (tile && api.canPlaceBuilding(sight.name, yard.rules.deploysInto, tile)) {
                        actions.orderUnits([yard.id], OrderType.Move, tile.rx + 1, tile.ry + 1);
                        this.unpackedAt += 10 * UNPACKING;
                        return;
                    }
                }
            }
        }
        actions.orderUnits([yard.id], OrderType.Scatter);
    }
    // ------------------------------------------------------------ miners
    private gather(drafted: ReadonlySet<number>): void {
        const { sight, orders, level } = this, refineries = sight.buildings.filter(({ rules }) => rules.refinery);
        for (const miner of sight.miners) {
            if (drafted.has(miner.id)) {
                this.sent.delete(miner.id);
                continue;
            }
            const refuge = nearest(refineries, miner), isHunted = level.focuses && sight.dangersNear(miner, 7).reduce((sum, { arm }) => sum + arm.hurts[miner.kind], 0) * HUNT > miner.hp;
            if (isHunted && refuge && distance(miner, refuge) > 7) {
                orders.aim(miner, OrderType.Dock, refuge.id);
            }
            else if (refuge && (miner.isIdle || level.focuses && !this.sent.has(miner.id))) {
                this.sent.add(miner.id);
                const field = this.findField(miner, refineries);
                field && orders.move(miner, OrderType.Gather, field);
            }
        }
    }
    /** The ore that brings the most in a minute: rich, near a refinery and safe. */
    private findField(miner: Own, refineries: readonly Own[]): Place | undefined {
        const { sight, api } = this, land = api.mapApi.getReachabilityMap(SpeedType.Track, false), fields = new Map<string, { rx: number; ry: number; bales: number; worth: number }>(), pace = 256 / Math.max(1, miner.rules.speed), load = miner.rules.storage || 20;
        for (const { rx, ry, worth, bales } of sight.ore) {
            const key = `${Math.floor(rx / FIELD)},${Math.floor(ry / FIELD)}`, field = fields.get(key);
            if (field) {
                field.bales += bales;
                field.worth += worth;
            }
            else if (sight.isSeen({ rx, ry }) && land.isReachable({ tile: miner.tile }, { tile: api.mapApi.getTile(rx, ry) })) {
                fields.set(key, { rx, ry, bales, worth });
            }
        }
        return minBy([...fields.values()], (field) => {
            const { bales, worth } = field, back = distance(nearest(refineries, field)!, field) * pace, there = distance(miner, field) * pace;
            const cycle = BALE * load + back * (miner.rules.teleporter ? 1.1 : 2) + there * 0.3 + 90;
            return -(worth / bales) * Math.min(load, bales) / cycle * (sight.dangersNear(field, 9).length > 1 ? 0.2 : 1);
        });
    }
    // ------------------------------------------------------------ engineers
    private capture(): void {
        const { sight, api, orders, level } = this, engineers = sight.others.filter(({ rules }) => rules.engineer);
        if (!level.engineers) {
            return;
        }
        if (sight.tick >= this.oilAt + OIL_CHECK) {
            this.oilAt = sight.tick;
            const land = api.mapApi.getReachabilityMap(SpeedType.Foot, true), from = sight.buildings.length ? this.findWay(sight.home) : undefined;
            const lost = [...sight.enemies.values()].filter(({ rules }) => rules.capturable && rules.produceCashAmount > 0).map(({ id }) => id);
            this.oil = [...api.getNeutralUnits(({ capturable, produceCashAmount, needsEngineer }) => capturable && needsEngineer && produceCashAmount > 0), ...lost].filter((id) => api.getGameObjectData(id)).map((id) => ({ id, ...placeOf(api.getGameObjectData(id)!.tile) }))
                .filter((well) => distance(well, sight.home) < OIL_REACH && from && land.isReachable({ tile: from }, { tile: this.findWay(well) ?? from }));
        }
        const wells = this.oil.filter((well) => sight.dangersNear(well, 8).length < 2);
        // The first one pays for itself at once, the others have time until money comes in.
        const isFed = sight.miners.length > 1;
        this.engineersWanted = Math.min(wells.filter((well) => isFed || distance(well, sight.home) < OIL_NEAR).length, isFed ? level.engineers : Math.min(2, level.engineers));
        const taken = new Set<number>();
        for (const engineer of engineers) {
            const well = minBy(wells.filter(({ id }) => !taken.has(id)), (one) => distance(one, engineer));
            if (well) {
                taken.add(well.id);
                // Nobody can point at what he has not seen.
                sight.isSeen(well) ? orders.aim(engineer, OrderType.Capture, well.id) : orders.move(engineer, OrderType.Move, well);
            }
        }
    }
    private findWay({ rx, ry }: Place): any {
        for (let reach = 0; reach < 6; reach++) {
            for (let x = -reach; x <= reach; x++) {
                for (let y = -reach; y <= reach; y++) {
                    const tile = this.api.mapApi.getTile(rx + x, ry + y);
                    if (tile && this.api.mapApi.isPassableTile(tile, SpeedType.Foot, false, true)) {
                        return tile;
                    }
                }
            }
        }
        return undefined;
    }
    // ------------------------------------------------------------ scouts
    /** Dogs run to where the enemies began, and then to the ore. */
    private explore(): void {
        const { sight, orders, scouts, visited, level } = this;
        if (!level.scouts) {
            return;
        }
        for (const unit of [...sight.others, ...sight.army]) {
            if (/DOG$/.test(unit.name) && scouts.size < level.scouts) {
                scouts.add(unit.id);
            }
            if (scouts.has(unit.id)) {
                const goals = [...sight.rivals, ...sight.api.mapApi.getStartingLocations().map(({ x, y }) => ({ rx: x, ry: y }))].filter(({ rx, ry }) => !visited.has(`${rx},${ry}`) && !sight.isSeen({ rx, ry }));
                const goal = nearest(goals, unit);
                goal && distance(goal, unit) < 7 && visited.add(`${goal.rx},${goal.ry}`);
                orders.move(unit, OrderType.Move, goal ?? sight.home);
            }
        }
    }
    isScout(id: number): boolean {
        return this.scouts.has(id);
    }
    // ------------------------------------------------------------ super weapons
    private fire(foe: Place & { name: string } | undefined, troops: readonly Troop[], rally: Place): void {
        const { api, sight, level } = this, enemies = [...sight.enemies.values()];
        for (const { playerName, type, status } of api.getAllSuperWeaponData() as unknown as { playerName: string; type: SuperWeaponType; status: SuperWeaponStatus }[]) {
            if (playerName !== sight.name || status !== SuperWeaponStatus.Ready) {
                continue;
            }
            if (type === SuperWeaponType.MultiMissile || type === SuperWeaponType.LightningStorm) {
                const target = level.superWeapons ? this.findRichest(enemies, BLAST) : undefined;
                target && this.activate(type, target);
            }
            else if (type === SuperWeaponType.IronCurtain) {
                const troop = troops.find(({ stage, units, isRaid }) => stage === Stage.Assault && !isRaid && units.length > 3), fighters = troop?.units.filter((unit) => /^(HTNK|APOC|TTNK|HTK|V3)$/.test(unit.name) && sight.dangersNear(unit, 9).length > 1) ?? [];
                const spot = fighters.length > 2 ? crowdOf(fighters, 2) : undefined;
                spot && this.activate(type, spot);
            }
            else if (type === SuperWeaponType.ParaDrop || type === SuperWeaponType.AmerParaDrop) {
                const miner = enemies.find((enemy) => enemy.rules.harvester && enemy.owner === foe?.name && !sight.dangersNear(enemy, 9).length), front = troops.find(({ stage }) => stage === Stage.Assault);
                const spot = front?.middle ?? (level.raids ? miner : undefined) ?? rally;
                this.activate(type, spot);
            }
        }
    }
    private activate(type: SuperWeaponType, { rx, ry }: Place): void {
        const tile = this.api.mapApi.getTile(Math.round(rx), Math.round(ry));
        tile && this.actions.activateSuperWeapon(type, tile);
    }
    /** The middle of what is worth most, and never near friends. */
    private findRichest(enemies: readonly Sighting[], reach: number): Place | undefined {
        const { sight, api } = this, houses = enemies.filter(({ isBuilding, rules }) => isBuilding && !rules.wall), friends = [...sight.buildings, ...sight.army] as Place[];
        const allies = api.getVisibleUnits(sight.name, 'allied').map((id) => api.getGameObjectData(id)!).filter(Boolean).map(({ tile }) => placeOf(tile));
        const worth = (at: Place) => enemies.reduce((sum, { cost, rx, ry, rules }) => sum + (Math.abs(rx - at.rx) <= reach && Math.abs(ry - at.ry) <= reach ? cost * (rules.constructionYard ? 2 : rules.superWeapon ? 1.6 : rules.weaponsFactory ? 1.4 : 1) : 0), 0)
            - (allies.some((ally) => distance(ally, at) < reach + 2) || friends.some((own) => distance(own, at) < reach + 1) ? 1e6 : 0);
        const best = minBy(houses, (house) => -worth(house));
        return best && worth(best) >= WORTHWHILE ? best : undefined;
    }
}
const placeOf = ({ rx, ry }: { rx: number; ry: number }): Place => ({ rx, ry });
/** The one with the most others around. */
function crowdOf(units: readonly Own[], reach: number): Place | undefined {
    return minBy(units, (unit) => -units.filter((other) => Math.abs(other.rx - unit.rx) <= reach && Math.abs(other.ry - unit.ry) <= reach).length);
}
