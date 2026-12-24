import type { MapFile } from '@/data/MapFile';
import { Engine } from '@/engine/Engine';
import { TheaterType } from '@/engine/TheaterType';
import { ObjectType } from '@/engine/type/ObjectType';
import { UpdateQueueAction, UpdateType } from '@/game/action/UpdateQueueAction';
import { Alliances } from '@/game/Alliances';
import { Art } from '@/game/art/Art';
import { Country } from '@/game/Country';
import { Game } from '@/game/Game';
import { GameMap } from '@/game/GameMap';
import { ObjectFactory } from '@/game/gameobject/ObjectFactory';
import { UnitSelection } from '@/game/gameobject/selection/UnitSelection';
import { GameModeType } from '@/game/ini/GameModeType';
import { QueueStatus, type ProductionQueue } from '@/game/player/production/ProductionQueue';
import { PlayerFactory } from '@/game/player/PlayerFactory';
import { PlayerList } from '@/game/PlayerList';
import { Rules } from '@/game/rules/Rules';
import { SideType } from '@/game/SideType';
import { SuperWeapon, SuperWeaponStatus } from '@/game/SuperWeapon';
import { MapShroudTrait } from '@/game/trait/MapShroudTrait';
import { SellTrait } from '@/game/trait/SellTrait';
import { World } from '@/game/World';
import { estimateBuildSeconds } from '@/gui/screen/game/component/hud/SidebarItemTooltip';
import { CombatantSidebarModel } from '@/gui/screen/game/component/hud/viewmodel/CombatantSidebarModel';
import { SidebarItemTargetType } from '@/gui/screen/game/component/hud/viewmodel/SidebarModel';
import { BoxedVar } from '@/util/BoxedVar';
import { getRandomInt } from '@/util/math';
/** Sides with a command panel of their own. */
export type PanelSide = SideType.GDI | SideType.Nod;
/** What the panel tells about a click on one of its icons. */
export interface SlotClick {
    target: { type: SidebarItemTargetType; rules: any };
    button: number;
    shiftKey?: boolean;
    ctrlKey?: boolean;
}
/** Something worth a message. */
export type PanelEvent = 'built' | 'unit' | 'weapon' | 'income' | 'refused';
/** Everything that opens a part of the build list, and power for it. */
const BUILDINGS: Record<PanelSide, readonly string[]> = {
    [SideType.GDI]: ['GACNST', 'GAPOWR', 'GAREFN', 'GAPILE', 'GAWEAP', 'GAAIRC', 'GAYARD', 'GADEPT', 'GATECH', 'GAOREP', 'GACSPH', 'GAWEAT'],
    [SideType.Nod]: ['NACNST', 'NAPOWR', 'NAREFN', 'NAHAND', 'NAWEAP', 'NARADR', 'NAYARD', 'NADEPT', 'NATECH', 'NANRCT', 'NAIRON', 'NAMISL'],
};
const PLAYERS: Record<PanelSide, { country: string; color: string; credits: number; power: readonly [made: number, used: number] }> = {
    [SideType.GDI]: { country: 'Americans', color: 'DarkBlue', credits: 24500, power: [1200, 850] },
    [SideType.Nod]: { country: 'Russians', color: 'DarkRed', credits: 24500, power: [1500, 1025] },
};
const TICK = 1 / 15;
/** Nobody wants to wait a minute for a building in a show room. */
const BUILD_HASTE = 5;
const WEAPON_HASTE = 45;
/** Share of the power that is left when the visitor turns it off. */
const LOW_POWER = 0.45;
/** Credits below which the miners bring more, and how much. */
const POOR = 6000, LOAD = 2500;
/** A match of which only the command panel can be seen: real prices, queues and names, and nobody who fights. */
export class PanelMatch {
    readonly rules: any;
    readonly art: any;
    readonly game: any;
    readonly player: any;
    readonly model: CombatantSidebarModel;
    /** Told about everything that happens by itself or after a click. */
    onEvent?: (event: PanelEvent, rules?: any) => void;
    private readonly power: [made: number, used: number];
    private isPowerLow = false;
    private rest = 0;
    private sinceWeapons = 0;
    private constructor(readonly side: PanelSide, map: MapFile, theater: any) {
        const rules: any = this.rules = new Rules(Engine.getRules()), art: any = this.art = new Art(rules, Engine.getArt(), undefined as any, undefined as any);
        const { country, color, credits, power } = PLAYERS[side], random = (low: number, high: number) => getRandomInt(low, high);
        const options: any = { superWeapons: true, gameSpeed: 5 }, everything = [rules.buildingRules, rules.infantryRules, rules.vehicleRules, rules.aircraftRules].flatMap((all: Map<string, any>) => [...all.values()]);
        const gameMap: any = new GameMap(map as any, theater.tileSets, rules, random);
        const colors: Map<string, any> = rules.getMultiplayerColors(), player: any = new PlayerFactory(rules, options, everything).createCombatant('Player', Country.factory(country, rules), undefined, colors.get(color) ?? [...colors.values()][0], false, undefined);
        const players = new PlayerList(), alliances = new Alliances(players), nextId = new BoxedVar(1);
        const objects: any = new ObjectFactory(gameMap.tiles, gameMap.tileOccupation, gameMap.bridges, nextId);
        const game: any = new Game(new World(), gameMap, rules, art, null as any, '0', 0, options, GameModeType.Battle, players, new UnitSelection(), alliances, nextId, objects, null as any);
        game.addPlayer(player);
        game.mapShroudTrait = new MapShroudTrait(gameMap, alliances);
        game.sellTrait = new SellTrait(game, rules.general);
        game.traits.add(game.mapShroudTrait);
        game.traits.add(game.sellTrait);
        this.game = game;
        this.player = player;
        this.power = [...power];
        player.credits = credits;
        player.radarTrait.setDisabled(false);
        for (const name of BUILDINGS[side].filter((name) => rules.buildingRules.has(name))) {
            const building = objects.create(ObjectType.Building, name, rules, art);
            player.addOwnedObject(building);
            if (building.rules.factory) {
                player.production.incrementFactoryCount(building.rules.factory);
            }
        }
        this.unlockCountries();
        this.addSuperWeapons();
        this.model = new CombatantSidebarModel(player, game);
        player.production.onQueueUpdate.subscribe((queue: ProductionQueue) => this.model.updateFromQueue(queue));
        this.showPower();
        this.model.updateAvailableObjects(art);
    }
    static async create(side: PanelSide, map: MapFile): Promise<PanelMatch> {
        return new PanelMatch(side, map, await Engine.loadTheater(TheaterType.Temperate));
    }
    /** @param seconds Since the last call */
    update(seconds: number): void {
        this.rest = Math.min(1, this.rest + seconds);
        while (this.rest >= TICK) {
            this.rest -= TICK;
            this.tick();
        }
    }
    /** What a match does after a click on the build list. */
    click({ target: { type, rules }, button, shiftKey = false, ctrlKey = false }: SlotClick): void {
        if (type === SidebarItemTargetType.Special) {
            this.fire(rules);
            return;
        }
        const queue: any = this.player.production.getQueueForObject(rules), entries = queue.find(rules), isFirst = !!entries.length && entries[0] === queue.getFirst();
        const count = entries.reduce((sum: number, { quantity }: { quantity: number }) => sum + quantity, 0), many = shiftKey ? 5 : 1;
        if (button === 0) {
            if (queue.status === QueueStatus.Ready && rules.type === ObjectType.Building) {
                if (isFirst) {
                    this.place(queue, rules);
                }
                else {
                    this.onEvent?.('refused', rules);
                }
            }
            else if (queue.status === QueueStatus.OnHold && isFirst) {
                this.change(queue, UpdateType.Resume);
            }
            else {
                const room = Math.min(queue.maxSize - queue.currentSize, queue.maxItemQuantity - count, many);
                if (room > 0) {
                    this.change(queue, ctrlKey ? UpdateType.AddNext : UpdateType.Add, rules, room);
                }
                else {
                    this.onEvent?.('refused', rules);
                }
            }
        }
        else if (button === 2 && count) {
            if (queue.status === QueueStatus.Active && isFirst) {
                this.change(queue, UpdateType.Pause);
            }
            else {
                this.change(queue, UpdateType.Cancel, rules, Math.min(count, shiftKey ? count : 1));
            }
        }
    }
    /** @returns False if this side cannot build it */
    order(rules: any): boolean {
        const tab = this.model.tabs.find(({ items }) => items.some((item: any) => item.target.rules === rules));
        const item: any = tab?.items.find((entry: any) => entry.target.rules === rules);
        if (!tab || !item) {
            return false;
        }
        this.model.selectTab(tab.id);
        this.click({ target: item.target, button: 0 });
        return true;
    }
    setLowPower(isLow: boolean): void {
        this.isPowerLow = isLow;
        this.showPower();
    }
    setRadar(isOn: boolean): void {
        this.player.radarTrait.setDisabled(!isOn);
    }
    /** All units leave the factory as veterans: they have an icon of their own then. */
    setVeterans(isOn: boolean): void {
        this.player.production.hasVeteranType = () => isOn;
        this.model.updateAvailableObjects(this.art);
    }
    dispose(): void {
        this.onEvent = undefined;
        this.player.dispose?.();
    }
    /** The build list shows what all countries of the side can have, not only one of them. Of two things that look the same it shows one. */
    private unlockCountries(): void {
        const { rules, art, player, side } = this, { production } = player, own = player.country, unlocked = new Map<string, unknown>();
        const unlock = () => production.getAvailableObjects().forEach((object: any) => {
            const look = `${object.uiName} ${art.getObject(object.name, object.type).cameo}`;
            unlocked.set(look, unlocked.get(look) ?? object);
        });
        unlock();
        for (const country of rules.getMultiplayerCountries().filter((entry: { side: SideType }) => entry.side === side)) {
            player.country = new Country(country);
            unlock();
        }
        player.country = own;
        const offered = new Set(unlocked.values());
        production.isAvailableForProduction = (object: unknown) => offered.has(object);
    }
    private addSuperWeapons(): void {
        const { rules, player } = this, share = [0.96, 0.6, 0.3, 0.1];
        const names = new Set<string>(player.production.getAvailableObjects().flatMap(({ superWeapon }: { superWeapon?: string }) => superWeapon ?? []));
        [...names].filter((name) => rules.superWeaponRules.has(name)).forEach((name, i) => {
            const weapon = new SuperWeapon(name, rules.superWeaponRules.get(name), player);
            weapon.chargeTicks = Math.ceil(weapon.rechargeTicks * (1 - share[i % share.length]));
            player.superWeaponsTrait.add(weapon);
        });
    }
    private tick(): void {
        const { player, rules: { general } } = this, { production } = player;
        this.game.currentTime += TICK * 1000;
        for (const queue of production.getAllQueues()) {
            const first = queue.getFirst();
            if (!first || queue.status !== QueueStatus.Active) {
                continue;
            }
            const seconds = estimateBuildSeconds(first.rules, first.creditsEach, production, general) / BUILD_HASTE || 1;
            const step = Math.min(TICK / seconds, 1 - first.progress), price = first.creditsEach * step;
            // Without money the work stands still, as in a match.
            if (player.credits < price) {
                continue;
            }
            player.credits -= price;
            first.creditsSpent += price;
            first.progress += step;
            if (first.progress < 1 - 1e-6) {
                queue.notifyUpdated();
            }
            else {
                this.finish(queue, first);
            }
        }
        if (player.credits < POOR) {
            player.credits += LOAD;
            this.onEvent?.('income', LOAD);
        }
        this.charge();
    }
    private finish(queue: any, first: any): void {
        if (first.rules.type === ObjectType.Building) {
            first.progress = 1;
            queue.status = QueueStatus.Ready;
            this.onEvent?.('built', first.rules);
            return;
        }
        // The next one of the same kind begins from the start.
        first.progress = 0;
        first.creditsSpent = 0;
        queue.shift(first.rules, 1);
        this.onEvent?.('unit', first.rules);
    }
    private charge(): void {
        let isCharging = false;
        for (const weapon of this.player.superWeaponsTrait.getAll() as SuperWeapon[]) {
            if (weapon.status === SuperWeaponStatus.Charging) {
                isCharging = true;
                weapon.chargeTicks = Math.max(0, weapon.chargeTicks - WEAPON_HASTE * (this.isPowerLow ? 0 : 1));
                if (!weapon.chargeTicks) {
                    weapon.resumeTimer();
                    this.model.updateSuperWeapons();
                    this.onEvent?.('weapon', weapon.rules);
                }
            }
        }
        this.sinceWeapons += TICK;
        if (isCharging && this.sinceWeapons > 0.25) {
            this.sinceWeapons = 0;
            this.model.updateSuperWeapons();
        }
    }
    private fire(rules: any): void {
        const weapon = (this.player.superWeaponsTrait.getAll() as SuperWeapon[]).find((entry) => entry.rules === rules);
        if (weapon?.status === SuperWeaponStatus.Ready) {
            weapon.resetTimer();
            this.model.updateSuperWeapons();
        }
        else {
            this.onEvent?.('refused', rules);
        }
    }
    /** A finished building leaves the list. In a match one would look for a place for it now. */
    private place(queue: any, rules: any): void {
        queue.shift(rules, 1);
        const { power = 0 } = rules;
        this.power[power > 0 ? 0 : 1] += Math.abs(power);
        this.showPower();
    }
    private showPower(): void {
        const { model, power: [made, used], isPowerLow } = this;
        model.powerDrained = used;
        model.powerGenerated = isPowerLow ? Math.round(used * LOW_POWER) : made;
    }
    private change(queue: ProductionQueue, updateType: UpdateType, item?: any, quantity?: number): void {
        const action: any = new UpdateQueueAction(this.game);
        Object.assign(action, { player: this.player, queueType: queue.type, updateType, item, quantity });
        action.process();
    }
}
