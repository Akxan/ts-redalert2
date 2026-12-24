import { getModelLibrary } from '@/engine/view3d/model/ModelLibrary';
import { TheaterType } from '@/engine/TheaterType';
import { ObjectType } from '@/engine/type/ObjectType';
import { PointerType } from '@/engine/type/PointerType';
import { BuildStatus } from '@/game/gameobject/Building';
import { VeteranLevel } from '@/game/gameobject/unit/VeteranLevel';
import { OrderType } from '@/game/order/OrderType';
import { SuperWeaponStatus } from '@/game/SuperWeapon';
import { SuperWeaponsTrait } from '@/game/trait/SuperWeaponsTrait';
import { SuperWeaponType } from '@/game/type/SuperWeaponType';
import { PlacementGrid } from '@/gui/screen/game/worldInteraction/placementMode/PlacementGrid';
import { listExhibits } from '@/tools/models/exhibits';
import type { Language } from '@/tools/models/modelNames';
import { createNaming } from '@/tools/models/readLabels';
import { TestToolSupport, type TestToolRuntimeContext } from '@/tools/TestToolSupport';
import { remove } from '@/tools/world/createMatch';
import { isPassable, placeBuilding, placeUnit } from '@/tools/world/placing';
import type { StageOrder, WorldStage } from '@/tools/world/WorldStage';
import { buildCatalog, groupModels, typeOf, WEAPONS, type Catalog } from './catalog';
import { SandboxPanel, SandboxTask, type SandboxChoices } from './SandboxPanel';
const POINTERS: ReadonlyMap<SuperWeaponType, PointerType> = new Map([
    [SuperWeaponType.MultiMissile, PointerType.Nuke], [SuperWeaponType.LightningStorm, PointerType.Storm], [SuperWeaponType.IronCurtain, PointerType.Iron],
    [SuperWeaponType.ChronoSphere, PointerType.Chrono], [SuperWeaponType.ParaDrop, PointerType.Para], [SuperWeaponType.AmerParaDrop, PointerType.Para],
]);
/** What a key tells the selected units to do. */
const ORDERS: ReadonlyMap<string, OrderType> = new Map([['s', OrderType.Stop], ['g', OrderType.Guard], ['d', OrderType.DeploySelected], ['x', OrderType.Scatter]]);
const STARTS: ReadonlyMap<SandboxTask, string> = new Map([[SandboxTask.Place, 'TS:SandboxPlacing'], [SandboxTask.Demolish, 'TS:SandboxDemolishing'], [SandboxTask.Strike, 'TS:SandboxStriking']]);
/** What lies below the mouse, as the mouse handling of the match tells it. */
interface Hover {
    tile?: any;
    groundTile?: any;
    bridgeTile?: any;
    gameObject?: any;
}
/** A text with names or numbers in it. */
function say(key: string, ...parts: (string | number)[]): string {
    return parts.reduce<string>((text, part, i) => text.replace(`#${i + 1}`, String(part)), TestToolSupport.text(key));
}
/** A map on which everything can be put down, taken away, ordered about and bombed. */
export class Sandbox {
    /** Stays until the page is loaded anew. */
    private static readonly choices: SandboxChoices = {
        kind: 'vehicle', name: 'MTNK', isEnemy: false, level: VeteranLevel.None, health: 100, count: 1, pace: 1, weapon: SuperWeaponType.MultiMissile,
    };
    readonly panel: SandboxPanel;
    private stage?: WorldStage;
    private catalog?: Catalog;
    private task = SandboxTask.None;
    /** The task lasts only as long as the key is down. */
    private isHeld = false;
    private placed = 0;
    private message = 'TS:SandboxReady';
    /** Where the first click of a weapon went that needs two. */
    private firstTarget?: any;
    private readonly grid = { tiles: [] as any[], visible: false, rangeIndicator: undefined, rangeIndicatorColor: undefined };
    constructor(private readonly strings: TestToolRuntimeContext['strings'], private readonly language: Language) {
        this.panel = new SandboxPanel({
            choices: Sandbox.choices, onPick: () => this.begin(SandboxTask.Place), onClear: () => this.clear(), onPace: () => this.stage?.setPace(Sandbox.choices.pace),
            onTask: (task) => this.begin(task === this.task ? SandboxTask.None : task),
        });
    }
    /** A map is there. */
    async open(stage: WorldStage): Promise<void> {
        const { game, worldScene } = stage, plan = new PlacementGrid(this.grid, game.map.tiles);
        this.stage = stage;
        this.placed = 0;
        worldScene.add(plan);
        document.addEventListener('keydown', this.handleKey, true);
        document.addEventListener('keyup', this.handleKey, true);
        window.addEventListener('blur', this.release);
        stage.own(() => {
            document.removeEventListener('keydown', this.handleKey, true);
            document.removeEventListener('keyup', this.handleKey, true);
            window.removeEventListener('blur', this.release);
            this.begin(SandboxTask.None);
            this.stage = undefined;
            worldScene.remove(plan);
            plan.dispose();
        });
        stage.setPace(Sandbox.choices.pace);
        const library = getModelLibrary();
        // Without the index of the models the list has no groups.
        await library.open().catch(() => { });
        const catalog = this.catalog = buildCatalog(game, createNaming(this.strings, this.language), groupModels(listExhibits({ has: () => true, list: () => library.list() })));
        this.panel.setCatalog(catalog);
        this.tell('TS:SandboxReady');
    }
    /** The visitor gives the selected units an order. */
    obey(order: StageOrder): void {
        const stage = this.stage, units = stage?.getSelectedUnits() ?? [];
        if (!stage || !units.length) {
            return;
        }
        const accepted = stage.order(units, order);
        this.tell(accepted ? 'TS:SandboxOrdered' : 'TS:SandboxRefused', accepted);
    }
    fail(): void {
        this.tell('TS:SandboxFailed');
    }
    private begin(task: SandboxTask): void {
        const interaction = this.stage?.interaction;
        if (task === SandboxTask.None || !interaction) {
            interaction?.setMode(undefined);
            return;
        }
        interaction.setMode({
            enter: () => {
                this.task = task;
                this.firstTarget = undefined;
                this.tell(STARTS.get(task)!, this.panel.getEntry()?.label ?? '');
            },
            hover: (hover: Hover | undefined, isMinimap: boolean) => this.preview(isMinimap ? undefined : hover),
            // It goes on until the visitor ends it.
            execute: (hover: Hover | undefined, isMinimap: boolean) => {
                if (!isMinimap && hover?.tile) {
                    this.act(hover);
                    this.preview(hover);
                }
                return this.task === SandboxTask.None;
            },
            cancel: () => this.end(),
            dispose: () => this.end(),
        });
    }
    private end(): void {
        this.task = SandboxTask.None;
        this.isHeld = false;
        this.firstTarget = undefined;
        this.grid.visible = false;
        this.tell('TS:SandboxReady');
    }
    private preview(hover: Hover | undefined): void {
        const { stage, task, grid } = this, { choices } = Sandbox;
        if (!stage) {
            return;
        }
        const tile = hover && this.getTile(hover);
        grid.visible = task === SandboxTask.Place && !!tile;
        if (grid.visible) {
            grid.tiles = typeOf(choices.kind) === ObjectType.Building
                ? stage.game.getConstructionWorker(this.getOwner()).getPlacementPreview(choices.name, tile, { ignoreAdjacent: true })
                : [{ rx: tile.rx, ry: tile.ry, buildable: isPassable(stage.game, choices.name, typeOf(choices.kind), tile) }];
        }
        stage.pointer.setPointerType(task === SandboxTask.Demolish ? this.canDemolish(hover?.gameObject) ? PointerType.Sell : PointerType.NoSell
            : task === SandboxTask.Strike ? POINTERS.get(choices.weapon) ?? PointerType.Default : PointerType.Default);
    }
    private act(hover: Hover): void {
        switch (this.task) {
            case SandboxTask.Place:
                this.place(this.getTile(hover));
                break;
            case SandboxTask.Demolish:
                this.demolish(hover.gameObject);
                break;
            case SandboxTask.Strike:
                this.strike(hover.groundTile ?? hover.tile);
                break;
        }
    }
    /** Units stand on a bridge if there is one, buildings on the ground. */
    private getTile({ tile, groundTile, bridgeTile }: Hover): any {
        return (typeOf(Sandbox.choices.kind) === ObjectType.Building ? undefined : bridgeTile) ?? groundTile ?? tile;
    }
    private getOwner(): any {
        return Sandbox.choices.isEnemy ? this.stage!.enemy : this.stage!.player;
    }
    private place(tile: any): void {
        const { game } = this.stage!, { kind, name, count, level, health } = Sandbox.choices, entry = this.panel.getEntry(), type = typeOf(kind), placed: any[] = [];
        if (!entry) {
            return;
        }
        for (let i = 0; i < count; i++) {
            const added = type === ObjectType.Building ? placeBuilding(game, this.getOwner(), name, tile, i > 0) : [placeUnit(game, this.getOwner(), name, type, tile, placed.length)].filter(Boolean);
            if (!added.length) {
                break;
            }
            placed.push(...added);
        }
        for (const thing of placed) {
            thing.veteranTrait?.setVeteranLevel?.(level);
            if (thing.healthTrait) {
                thing.healthTrait.health = health;
            }
            const weapon = thing.superWeaponTrait?.getSuperWeapon?.(thing);
            if (weapon) {
                makeReady(weapon);
            }
        }
        if (!Sandbox.choices.isEnemy) {
            this.stage!.select(placed);
        }
        this.placed += placed.length;
        this.tell(placed.length ? 'TS:SandboxPlaced' : 'TS:SandboxNoRoom', ...placed.length ? [placed.length, entry.label] : [entry.label]);
    }
    private canDemolish(thing: any): boolean {
        const { player, enemy } = this.stage!;
        return !!thing?.isBuilding?.() && thing.isSpawned && !thing.isDestroyed && !thing.isCrashing && thing.buildStatus !== BuildStatus.BuildDown && !thing.rules.invisibleInGame && [player, enemy].includes(thing.owner);
    }
    private demolish(building: any): void {
        if (this.canDemolish(building)) {
            this.stage!.game.getConstructionWorker(building.owner).unplace(building, () => {
                building.dispose?.();
                this.placed = Math.max(0, this.placed - 1);
                this.show();
            });
            this.tell('TS:SandboxDemolished', createNaming(this.strings, this.language)(building.name, ObjectType.Building));
        }
    }
    /** Nobody has to build the weapon first. */
    private strike(tile: any): void {
        const { game, player } = this.stage!, type = Sandbox.choices.weapon, rules = [...game.rules.superWeaponRules.values()].find((one: any) => one.type === type);
        if (!rules) {
            return;
        }
        if (rules.preClick && !this.firstTarget) {
            this.firstTarget = tile;
            this.tell('TS:SandboxSecond');
            return;
        }
        const from = this.firstTarget, owned = player.superWeaponsTrait.getAll().find((one: any) => one.rules.type === type);
        this.firstTarget = undefined;
        if (owned) {
            makeReady(owned);
        }
        else {
            player.superWeaponsTrait.add(game.createSuperWeapon(rules.name, player, true));
        }
        game.traits.get(SuperWeaponsTrait).activateSuperWeapon(type, player, game, from ?? tile, from ? tile : undefined);
        this.tell('TS:SandboxFired', TestToolSupport.text(WEAPONS.find(([, weapon]) => weapon === type)![0]));
    }
    private clear(): void {
        const stage = this.stage;
        if (!stage) {
            return;
        }
        const { game, player, enemy } = stage;
        game.unitSelection.deselectAll();
        game.getWorld().getAllObjects().filter((thing: any) => thing.isTechno?.() && [player, enemy].includes(thing.owner)).forEach((thing: any) => remove(game, thing));
        this.placed = 0;
        this.tell('TS:SandboxCleared');
    }
    private readonly release = (): void => {
        if (this.isHeld) {
            this.begin(SandboxTask.None);
        }
    };
    private readonly handleKey = (event: KeyboardEvent): void => {
        const { target, type, ctrlKey, altKey, metaKey, repeat } = event;
        if (event.key === 'Shift' && !repeat) {
            if (type === 'keyup') {
                this.release();
            }
            else if (this.task === SandboxTask.None && !isTyping(target)) {
                this.begin(SandboxTask.Place);
                this.isHeld = true;
            }
            return;
        }
        if (type === 'keyup' || repeat || ctrlKey || altKey || metaKey || isTyping(target) || !this.press(event.key)) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
    };
    /** @returns Whether the key means something here */
    private press(name: string): boolean {
        const { stage, task } = this, key = name.toLowerCase(), orderType = ORDERS.get(key);
        if (!stage) {
            return false;
        }
        if (orderType !== undefined) {
            const units = stage.getSelectedUnits();
            if (units.length) {
                stage.order(units, { orderType, target: undefined });
            }
            this.tell(units.length ? 'TS:SandboxOrdered' : 'TS:SandboxNobody', units.length);
            return true;
        }
        switch (key) {
            case 'escape':
                this.begin(SandboxTask.None);
                return task !== SandboxTask.None;
            case 'h':
                this.goHome(stage);
                return true;
            case 'p':
                this.begin(SandboxTask.None);
                stage.interaction.unitSelectionHandler.selectCombatants();
                this.tell('TS:SandboxSelected');
                return true;
            case 'w':
                this.begin(task === SandboxTask.Strike ? SandboxTask.None : SandboxTask.Strike);
                return true;
            case 'c':
                this.begin(task === SandboxTask.Demolish ? SandboxTask.None : SandboxTask.Demolish);
                return true;
            default:
                return false;
        }
    }
    private goHome(stage: WorldStage): void {
        const { game, player } = stage, own: any[] = player.getOwnedObjects().filter((thing: any) => thing.tile), start = game.map.startingLocations[player.startLocation];
        const home = (own.find((thing) => thing.isBuilding?.()) ?? own[0])?.tile ?? (start && game.map.tiles.getByMapCoords(start.x, start.y));
        if (home) {
            stage.lookAt(home);
        }
    }
    private tell(key: string, ...parts: (string | number)[]): void {
        this.message = say(key, ...parts);
        this.show();
    }
    private show(): void {
        const { catalog, placed, task, message, stage } = this, { choices } = Sandbox;
        this.panel.show(task, message, say('TS:SandboxOnMap', placed), TestToolSupport.text('TS:SandboxKeys'));
        if (stage && catalog) {
            const { map } = stage.game;
            TestToolSupport.setState('scene-sandbox', {
                theater: TheaterType[map.getTheaterType?.()], catalogCounts: Object.fromEntries(Object.entries(catalog).map(([kind, entries]) => [kind, entries.length])),
                kind: choices.kind, objectName: choices.name, owner: choices.isEnemy ? 'enemy' : 'local', veteranLevel: VeteranLevel[choices.level], health: choices.health, count: choices.count,
                placementActive: task === SandboxTask.Place, demolitionActive: task === SandboxTask.Demolish, superWeaponTargetingActive: task === SandboxTask.Strike,
                tickMultiplier: choices.pace, spawnedCount: placed, message,
            });
        }
    }
}
function makeReady(weapon: any): void {
    weapon.status = SuperWeaponStatus.Ready;
    weapon.chargeTicks = 0;
}
function isTyping(target: EventTarget | null): boolean {
    return !!(target as HTMLElement | null)?.closest?.('input:not([type="range"]), textarea, [contenteditable="true"]');
}
