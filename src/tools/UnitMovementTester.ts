import { ObjectType } from '@/engine/type/ObjectType';
import { OrderType } from '@/game/order/OrderType';
import { LandType } from '@/game/type/LandType';
import { key, press } from '@/tools/models/elements';
import { createNaming } from '@/tools/models/readLabels';
import { TestToolSupport, type TestToolRuntimeContext } from '@/tools/TestToolSupport';
import type { StageMatch } from '@/tools/world/createMatch';
import { MapPage } from '@/tools/world/MapPage';
import { Patrol, type Round } from '@/tools/world/Patrol';
import { placeBuilding, placeUnit } from '@/tools/world/placing';
import { findSightOf } from '@/tools/world/sights';
import type { StageOrder, WorldStage } from '@/tools/world/WorldStage';
interface GroupPlan {
    /** Names in the rules. */
    name: string;
    type: ObjectType;
    count: number;
    /** Tiles from the middle of the page. */
    at: readonly [x: number, y: number];
    /** Tiles between two of them, for what is longer than a tile. */
    gap?: number;
    testId: string;
}
const GROUPS: readonly GroupPlan[] = [
    { name: 'E1', type: ObjectType.Infantry, count: 9, at: [0, 0], testId: 'infantry' },
    { name: 'ADOG', type: ObjectType.Infantry, count: 3, at: [4, -3], testId: 'dogs' },
    { name: 'MTNK', type: ObjectType.Vehicle, count: 5, at: [3, 4], testId: 'vehicle' },
    { name: 'DRON', type: ObjectType.Vehicle, count: 3, at: [-3, 3], testId: 'drones' },
    { name: 'SHAD', type: ObjectType.Vehicle, count: 2, at: [-5, -2], testId: 'copters' },
    { name: 'ORCA', type: ObjectType.Aircraft, count: 2, at: [-7, 5], testId: 'aircraft' },
    { name: 'DEST', type: ObjectType.Vehicle, count: 2, at: [0, 0], gap: 6, testId: 'ships' },
];
/** Planes need a place to land. */
const AIRFIELD = 'GAAIRC';
/** Milliseconds between two looks at who has arrived. */
const CLOCK = 400;
const LAND = [LandType.Clear, LandType.Road, LandType.Rough, LandType.Beach];
interface Group extends Round<any> {
    plan: GroupPlan;
    units: any[];
}
/** The test page of everything that walks, drives, flies and swims. */
export class UnitMovementTester {
    private static page?: MapPage;
    private static groups: Group[] = [];
    private static patrol?: Patrol<any>;
    private static keys = new Map<string, HTMLButtonElement>();
    private static patrolKey?: HTMLButtonElement;
    private static clock?: number;
    static async main(strings: any, context: TestToolRuntimeContext = {}): Promise<void> {
        const page = this.page = new MapPage({
            context, strings, title: 'TS:TestMovement', hint: 'TS:MoveHint',
            prepare: (match) => this.place(match), onOpen: (stage) => this.start(stage), onOrder: (order) => this.obey(order),
        });
        const nameOf = createNaming(context.strings, context.strings?.locale?.startsWith('zh') ? 'zh' : 'en');
        this.keys = new Map(GROUPS.map(({ name, type, testId }) => {
            const node = key(nameOf(name, type), () => this.pick(name));
            node.dataset.testid = `unitmovement-${testId}`;
            return [name, node];
        }));
        this.patrolKey = key(TestToolSupport.text('TS:MovePatrol'), () => this.togglePatrol(), 'world-order');
        this.patrolKey.dataset.testid = 'unitmovement-patrol';
        page.addGroup('TS:MoveSelect', ...this.keys.values(), this.patrolKey);
        this.clock = window.setInterval(() => {
            if (this.page?.stage) {
                this.patrol?.update();
                this.showState();
            }
        }, CLOCK);
        await page.open();
    }
    static destroy(): void {
        window.clearInterval(this.clock);
        this.page?.dispose();
        this.page = undefined;
        this.patrol = undefined;
        this.groups = [];
        TestToolSupport.clearState('unitmovement');
    }
    private static place({ game, player }: StageMatch): void {
        const { map } = game, tiles: any[] = map.tiles.getAll().filter((tile: any) => map.mapBounds.isWithinBounds(tile));
        const middle = findSightOf(game) ?? map.startingLocations[0];
        const middleTile = { rx: middle.rx ?? middle.x, ry: middle.ry ?? middle.y };
        const land = tiles.filter(({ landType }) => LAND.includes(landType)), water = tiles.filter(({ landType }) => landType === LandType.Water);
        const nearest = (places: any[], rx: number, ry: number) => places.reduce((best, tile) => Math.hypot(tile.rx - rx, tile.ry - ry) < Math.hypot(best.rx - rx, best.ry - ry) ? tile : best, places[0]);
        this.groups = GROUPS.flatMap((plan) => {
            if (!game.rules.hasObject(plan.name, plan.type)) {
                return [];
            }
            const isShip = !!game.rules.getObject(plan.name, plan.type).naval, places = isShip ? water : land;
            if (!places.length) {
                return [];
            }
            const home = nearest(places, middleTile.rx + plan.at[0], middleTile.ry + plan.at[1]);
            if (plan.type === ObjectType.Aircraft && game.rules.hasObject(AIRFIELD, ObjectType.Building)) {
                placeBuilding(game, player, AIRFIELD, home);
            }
            const units = Array.from({ length: plan.count }, (_, i) => plan.gap ? placeUnit(game, player, plan.name, plan.type, nearest(places, home.rx + plan.gap * i, home.ry + plan.gap * i))
                : placeUnit(game, player, plan.name, plan.type, home, i)).filter(Boolean);
            return units.length ? [this.createGroup(plan, units, places)] : [];
        });
    }
    private static createGroup(plan: GroupPlan, units: any[], places: any[]): Group {
        const { page } = this;
        return {
            plan, units, places,
            isIdle: () => units.every((unit) => unit.unitOrderTrait.isIdle()),
            getPlace: () => units[0].tile,
            goTo: (tile) => {
                const stage = page!.stage!;
                stage.order(units, { orderType: OrderType.Move, target: stage.game.createTarget(undefined, tile) });
            },
        };
    }
    private static start(stage: WorldStage): void {
        this.patrol = new Patrol(this.groups);
        for (const [name, node] of this.keys) {
            node.disabled = !this.groups.some(({ plan }) => plan.name === name);
        }
        const { width, height } = stage.game.map.mapBounds.getFullSize(), has = (type: ObjectType) => this.groups.some(({ plan }) => plan.type === type);
        const [first] = this.groups;
        if (first) {
            stage.lookAtUnit(first.units[0]);
        }
        TestToolSupport.setState('unitmovement', { mapWidth: width, mapHeight: height, hasInfantry: has(ObjectType.Infantry), hasVehicle: has(ObjectType.Vehicle), hasAircraft: has(ObjectType.Aircraft) });
        this.showState();
    }
    /** Selects a group and goes there. */
    private static pick(name: string): void {
        const stage = this.page?.stage, group = this.groups.find(({ plan }) => plan.name === name);
        if (stage && group) {
            stage.select(group.units);
            stage.lookAtUnit(group.units[0]);
            this.showState();
        }
    }
    /** Whoever gets an order from the visitor stays with it. */
    private static obey(order: StageOrder): void {
        const stage = this.page?.stage, units = stage?.getSelectedUnits() ?? [];
        if (units.length) {
            this.groups.filter((group) => group.units.some((unit) => units.includes(unit))).forEach((group) => this.patrol?.release(group));
            stage!.order(units, order);
            this.showState();
        }
    }
    private static togglePatrol(): void {
        const { patrol, groups } = this;
        if (patrol && groups.every((group) => patrol.has(group))) {
            patrol.stop();
        }
        else {
            patrol?.start();
        }
        this.showState();
    }
    private static showState(): void {
        const { patrol, groups } = this, selected = new Set(this.page?.stage?.getSelectedUnits());
        for (const [name, node] of this.keys) {
            press(node, groups.some(({ plan, units }) => plan.name === name && units.some((unit) => selected.has(unit))));
        }
        press(this.patrolKey!, !!patrol && groups.some((group) => patrol.has(group)));
    }
}
