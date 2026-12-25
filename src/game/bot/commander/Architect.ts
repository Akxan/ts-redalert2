import { ObjectType } from '@/engine/type/ObjectType';
import type { ActionsApi } from '@/game/api/ActionsApi';
import type { ProductionApi } from '@/game/api/ProductionApi';
import { QueueStatus, QueueType } from '@/game/player/production/ProductionQueue';
import type { Level } from './levels';
import { Need, type Purse } from './Purse';
import { minBy, type Place, type Sight } from './Sight';
import { findSite, Site } from './sites';
/** What houses are for. Each side has its own names for them. */
const POWER = /^(GAPOWR|NAPOWR|NANRCT)$/, REFINERY = /^(GA|NA)REFN$/, BARRACKS = /^(GAPILE|NAHAND)$/, FACTORY = /^(GA|NA)WEAP$/, RADAR = /^(GAAIRC|AMRADR|NARADR)$/, DEPOT = /^(GA|NA)DEPT$/;
const LABORATORY = /^(GA|NA)TECH$/, TOWER = /^(GAPILL|NALASR)$/, STRONG_TOWER = /^(ATESLA|TESLA|GTGCAN)$/, FLAK = /^(NASAM|NAFLAK)$/, BOMB = /^(GAWEAT|NAMISL)$/, SHIELD = /^NAIRON$/, PURIFIER = /^GAOREP$/, SHIPYARD = /^(GA|NA)YARD$/;
/** Towers before the factory stands: at most, and how much worth of soldiers one of them is for. Price of a refinery or a factory. */
const MOST_EARLY_TOWERS = 4, PEOPLE_PER_TOWER = 600, HOUSE_COST = 2000;
/** What is built even under attack. */
const BARE = /POWR$|NANRCT|PILE$|HAND$|WEAP$/;
/** Power that is left over when everything runs. */
const SPARE_POWER = 30;
/** Looks after which a house that finds no place is given up, and ticks until it is tried again. */
const PATIENCE = 12, LATER = 1800;
/** Below that share of its hit points a house is repaired. */
const SHABBY = 0.9;
/** Credits of an enemy's planes for one more gun against them. */
const PLANES_PER_GUN = 1400;
interface Wish {
    readonly what: RegExp;
    readonly site: Site;
    readonly need: Need;
}
/** Builds the base: what is needed next, where it goes, and what is mended. */
export class Architect {
    /** Whatever makes money and vehicles stands. */
    isGrown = false;
    /** An attack on the base has shown that more towers are needed. */
    fear = 0;
    /** All money goes to those who fight. */
    isPressed = false;
    /** The enemy can only be reached over the sea. */
    needsShips = false;
    /** Where an enemy would come from. */
    front: Place;
    private readonly misses = new Map<string, number>();
    private readonly givenUp = new Map<string, number>();
    constructor(private readonly sight: Sight, private readonly actions: ActionsApi, private readonly production: ProductionApi, private readonly purse: Purse, private readonly level: Level) {
        this.front = sight.home;
    }
    /** @param planes Worth of what the enemies have in the air */
    update(planes: number): void {
        const { sight, level } = this;
        this.isGrown = sight.count(REFINERY) >= Math.min(2, level.refineries) && sight.has(FACTORY) && sight.miners.length >= Math.min(3, level.refineries * level.minersPerRefinery);
        if (sight.buildings.some(({ rules }) => rules.constructionYard)) {
            this.run(QueueType.Structures, this.listHouses());
            this.run(QueueType.Armory, this.listGuns(planes));
        }
        this.mend();
    }
    /** What the base lacks, the most urgent first. */
    private listHouses(): Wish[] {
        const { sight, level, isGrown } = this, { credits, power } = sight, wishes: Wish[] = [], count = (what: RegExp) => sight.count(what);
        const want = (what: RegExp, number: number, site: Site, isWanted = true, need = Need.Useful): void => {
            isWanted && count(what) < number && wishes.push({ what, site, need });
        };
        want(POWER, 1, Site.Inside, true, Need.Urgent);
        want(BARRACKS, 1, Site.Open, true, Need.Urgent);
        want(REFINERY, 1, Site.Ore, true, Need.Urgent);
        want(FACTORY, 1, Site.Open, true, Need.Urgent);
        want(SHIPYARD, 1, Site.Water, this.needsShips && level.tech > 1);
        want(REFINERY, Math.min(2, level.refineries), Site.Ore, !level.focuses || this.hasTank() || credits > 3500, Need.Soon);
        // First what makes money, then what makes better weapons.
        const isFed = sight.miners.length >= Math.min(3, level.refineries * level.minersPerRefinery) || credits > 4000;
        want(RADAR, 1, Site.Inside, level.tech > 1 && isFed);
        want(REFINERY, Math.min(3, level.refineries), Site.Ore, count(REFINERY) > 1 && this.hasOre(), Need.Soon);
        want(DEPOT, 1, Site.Open, level.repairs && isGrown);
        want(LABORATORY, 1, Site.Inside, level.tech > 2 && isGrown);
        want(FACTORY, level.factories, Site.Open, isGrown && sight.miners.length > 3);
        want(PURIFIER, 1, Site.Inside, level.tech > 2 && isGrown && level.refineries > 2);
        want(REFINERY, level.refineries, Site.Ore, this.hasOre() && isGrown);
        want(BARRACKS, 2, Site.Open, level.factories > 1 && credits > 6000);
        want(FACTORY, level.factories + 1, Site.Open, level.factories > 1 && credits > 9000);
        const next = wishes.map(({ what }) => this.pick(QueueType.Structures, what)).find(Boolean);
        if (count(POWER) && (power.isLowPower || !this.isPressed && power.total - power.drain < SPARE_POWER + Math.max(0, -(next?.power ?? 0)))) {
            wishes.unshift({ what: POWER, site: Site.Inside, need: Need.Urgent });
        }
        return wishes;
    }
    private listGuns(planes: number): Wish[] {
        const { sight, level, isGrown, fear } = this, { credits, power } = sight, wishes: Wish[] = [], count = (what: RegExp) => sight.count(what);
        const towers = count(TOWER) + count(STRONG_TOWER), wanted = level.towers + (credits > 1500 ? Math.min(level.towers + 1, fear) : 0), hasPower = power.total - power.drain > 60;
        if (!sight.has(FACTORY)) {
            return this.wantsEarlyTower(towers) ? [{ what: TOWER, site: Site.Front, need: Need.Urgent }] : [];
        }
        if (planes && count(FLAK) < Math.min(5, Math.ceil(planes / PLANES_PER_GUN)) && hasPower) {
            wishes.push({ what: FLAK, site: Site.Middle, need: Need.Soon });
        }
        if (isGrown && level.superWeapons && credits > 2000) {
            count(BOMB) || wishes.push({ what: BOMB, site: Site.Inside, need: Need.Useful });
            count(SHIELD) || wishes.push({ what: SHIELD, site: Site.Inside, need: Need.Nice });
        }
        if (towers < wanted && (isGrown && sight.miners.length > 1 || fear > 1 && credits > 900)) {
            wishes.push({ what: hasPower && credits > 1200 && level.tech > 1 ? STRONG_TOWER : TOWER, site: Site.Front, need: Need.Nice }, { what: TOWER, site: Site.Front, need: fear > 1 ? Need.Soon : Need.Nice });
        }
        return wishes;
    }
    /**
     * Before the first tank a crowd of soldiers is the greatest danger. The barracks can only train one after the other,
     * but towers have a queue of their own, and at that time there is more money than work.
     */
    private wantsEarlyTower(towers: number): boolean {
        const { sight, level, fear } = this;
        if (!level.focuses) {
            return towers < fear && sight.credits > 5000;
        }
        const people = [...sight.enemies.values()].reduce((sum, { isArmed, rules, cost }) => sum + (isArmed && rules.crushable ? cost : 0), 0), ours = sight.army.reduce((sum, { cost }) => sum + cost, 0);
        const wanted = Math.min(MOST_EARLY_TOWERS, Math.max(1, fear, Math.ceil((people - ours) / PEOPLE_PER_TOWER)));
        // What the refinery and the factory will cost is not touched. If they are begun already, the purse has set their price aside.
        const { items } = this.production.getQueueData(QueueType.Structures), reserve = [REFINERY, FACTORY].reduce((sum, what) => sum + (sight.has(what) || items.some(({ rules }) => what.test(rules.name)) ? 0 : HOUSE_COST), 0);
        return towers < wanted && this.purse.leaves(reserve);
    }
    /** The first tank is there or paid for: whatever comes before it falls to the first soldiers that arrive. */
    private hasTank(): boolean {
        const { items } = this.production.getQueueData(QueueType.Vehicles);
        return this.sight.army.some(({ rules }) => rules.crusher) || items.some(({ rules, spent }) => rules.crusher && !rules.harvester && spent > rules.cost * 0.7);
    }
    /** There is ore for one more refinery. */
    private hasOre(): boolean {
        const { ore, home } = this.sight;
        return ore.reduce((sum, { rx, ry, worth }) => sum + (Math.abs(rx - home.rx) + Math.abs(ry - home.ry) < 60 ? worth : 0), 0) > 350 * this.sight.count(REFINERY);
    }
    private run(queue: QueueType, wishes: readonly Wish[]): void {
        const { production, actions, sight } = this, { status, items } = production.getQueueData(queue);
        if (status === QueueStatus.Idle) {
            for (const { what, need } of this.isPressed && sight.has(FACTORY) ? wishes.filter(({ need }) => need === Need.Urgent) : wishes) {
                const rules = this.pick(queue, what);
                if (rules) {
                    if (this.purse.affords(rules.cost, need)) {
                        this.purse.spend(rules.cost);
                        actions.queueForProduction(queue, rules.name, ObjectType.Building, 1);
                    }
                    else if (need <= Need.Soon) {
                        this.purse.save(rules.cost, need);
                    }
                    return;
                }
            }
        }
        else if (this.isPressed && items.length && sight.has(FACTORY) && !BARE.test(items[0].rules.name)) {
            status === QueueStatus.Active && actions.pauseProduction(queue);
        }
        else if (status === QueueStatus.OnHold) {
            actions.resumeProduction(queue);
        }
        else if (status === QueueStatus.Ready && items.length) {
            const { rules: { name } } = items[0], site = siteOf(name, wishes), tile = findSite(sight, name, site, this.front);
            if (tile) {
                actions.placeBuilding(name, tile.rx, tile.ry);
            }
            const misses = (this.misses.get(name) ?? 0) + 1;
            this.misses.set(name, tile ? 0 : misses);
            if (misses >= PATIENCE) {
                this.misses.delete(name);
                this.givenUp.set(name, sight.tick);
                actions.unqueueFromProduction(queue, name, ObjectType.Building, 1);
            }
        }
        else if (status === QueueStatus.Active && items.length && sight.power.isLowPower && wishes[0]?.what === POWER && !POWER.test(items[0].rules.name) && this.pick(queue, POWER)) {
            // Without power everything takes twice as long, the power plant included.
            actions.unqueueFromProduction(queue, items[0].rules.name, ObjectType.Building, 1);
        }
    }
    private pick(queue: QueueType, what: RegExp): any {
        const { production, sight: { tick } } = this;
        const list = production.getAvailableObjects(queue).filter(({ name, buildLimit }: any) => what.test(name) && !(tick < (this.givenUp.get(name) ?? -Infinity) + LATER) && (buildLimit > 900 || !buildLimit || this.sight.count(name) < buildLimit));
        // The strongest power plant and the strongest tower that there are.
        return minBy(list as any[], ({ power, cost }) => what === POWER ? -power : -cost);
    }
    private mend(): void {
        const { sight, actions } = this;
        if (sight.credits < 150) {
            return;
        }
        for (const { id, health, rules, hasWrenchRepair } of sight.buildings) {
            if (health < SHABBY && rules.repairable && !rules.wall && !hasWrenchRepair) {
                actions.toggleRepairWrench(id);
            }
        }
    }
}
/** What kind of place a house needs that is ready now. */
function siteOf(name: string, wishes: readonly Wish[]): Site {
    const wish = wishes.find(({ what }) => what.test(name));
    return wish ? wish.site : REFINERY.test(name) ? Site.Ore : SHIPYARD.test(name) ? Site.Water : TOWER.test(name) || STRONG_TOWER.test(name) ? Site.Front : FACTORY.test(name) || BARRACKS.test(name) ? Site.Open : FLAK.test(name) ? Site.Middle : Site.Inside;
}
