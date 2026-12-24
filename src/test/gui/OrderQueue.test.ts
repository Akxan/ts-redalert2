import { beforeEach, describe, expect, test } from "bun:test";
import * as THREE from "three";
import { Coords } from "@/game/Coords";
import { AttackTask } from "@/game/gameobject/task/AttackTask";
import { HarvesterStatus } from "@/game/gameobject/trait/HarvesterTrait";
import { OrderType } from "@/game/order/OrderType";
import { getOrderRoutes, StepKind } from "@/engine/renderable/entity/orderRoutes";
import { isQueueing } from "@/gui/screen/game/worldInteraction/ArmedOrder";
import { ActionFilter, DefaultActionHandler } from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import { OrderQueue } from "@/gui/screen/game/worldInteraction/OrderQueue";
const tile = Coords.LEPTONS_PER_TILE;
const place = (x: number, y = 0): any => ({ getWorldCoords: () => new THREE.Vector3(x * tile, 0, y * tile), equals: (other: any) => other === undefined ? false : other.x === x, x });
const order = (orderType: OrderType, target: any, terminal = false) => ({ orderType, target, terminal });
/** @param task What the unit does now, with everything that waits after it */
const unit = (task?: any, orders: any[] = [], others: object = {}): any => ({ unitOrderTrait: { orders, getCurrentTask: () => task }, isUnit: () => true, rules: {}, ...others });
const attack = (options: object): any => Object.assign(Object.create(AttackTask.prototype), { options });
describe("an order that comes in addition", () => {
    let queue: OrderQueue;
    beforeEach(() => {
        queue = new OrderQueue(3);
    });
    test("waits for what the player has ordered, not for what a unit does by itself", () => {
        const hasToWait = (one: any): boolean => new OrderQueue(3).add([one], OrderType.Move, place(1), 0);
        expect(hasToWait(unit())).toBe(false);
        expect(hasToWait(unit({}))).toBe(true);
        expect(hasToWait(unit(undefined, [order(OrderType.Move, place(1))]))).toBe(true);
        expect(hasToWait(unit(attack({ force: false })))).toBe(true);
        expect(hasToWait(unit(attack({ passive: true, holdGround: true })))).toBe(false);
        expect(hasToWait(unit(attack({ holdGround: false })))).toBe(false);
        expect(hasToWait(unit({}, [], { harvesterTrait: { status: HarvesterStatus.Harvesting } }))).toBe(false);
        expect(hasToWait(unit({}, [], { harvesterTrait: { status: HarvesterStatus.Idle } }))).toBe(true);
    });
    test("also waits for one that is still on its way to the match", () => {
        const units = [unit(), unit()];
        expect(queue.add(units, OrderType.Move, place(1), 1000)).toBe(false);
        expect(queue.add(units, OrderType.Move, place(2), 1200)).toBe(true);
        expect(queue.add(units, OrderType.Move, place(3), 5000)).toBe(false);
    });
    test("is not given twice by a double click", () => {
        const units = [unit(), unit()];
        queue.add(units, OrderType.Move, place(1), 1000);
        expect(queue.isRepeated(units, OrderType.Move, place(1), 1200)).toBe(true);
        expect(queue.isRepeated(units, OrderType.Move, place(2), 1200)).toBe(false);
        expect(queue.isRepeated(units, OrderType.AttackMove, place(1), 1200)).toBe(false);
        expect(queue.isRepeated([units[0]], OrderType.Move, place(1), 1200)).toBe(false);
        expect(queue.isRepeated(units, OrderType.Move, place(1), 1800)).toBe(false);
    });
    test("is refused when the list is full or ends inside a building", () => {
        const move = order(OrderType.Move, place(1));
        expect(queue.getRefusal([unit(undefined, [move, move])], 0)).toBeUndefined();
        expect(queue.getRefusal([unit(), unit(undefined, [move, move, move])], 0)).toBe("TS:QueueFull");
        expect(queue.getRefusal([unit(undefined, [move, order(OrderType.Occupy, place(2), true)])], 0)).toBe("TS:QueueEnds");
    });
    test("is refused after the attack of a plane, which has to reload first", () => {
        const move = order(OrderType.Move, place(1)), planes = { rules: { manualReload: true } };
        expect(queue.getRefusal([unit({}, [move], planes)], 0)).toBeUndefined();
        expect(queue.getRefusal([unit(attack({ force: false }), [move], planes)], 0)).toBeUndefined();
        expect(queue.getRefusal([unit(attack({ force: false }), [], planes)], 0)).toBe("TS:QueueReload");
        expect(queue.getRefusal([unit({}, [move, order(OrderType.ForceAttack, place(2))], planes)], 0)).toBe("TS:QueueReload");
        expect(queue.getRefusal([unit(attack({ force: false }))], 0)).toBeUndefined();
        const plane = unit(undefined, [], planes);
        queue.add([plane], OrderType.Attack, place(2), 1000);
        expect(queue.getRefusal([plane], 1300)).toBe("TS:QueueReload");
        expect(queue.getRefusal([plane], 9000)).toBeUndefined();
    });
    test("is what Shift means, but not together with Ctrl, unless somebody says otherwise", () => {
        const keys = { ctrlKey: false, shiftKey: true, altKey: false };
        expect([undefined, keys, { ...keys, ctrlKey: true }, { ...keys, shiftKey: false }, { ...keys, ctrlKey: true, isQueued: true }].map(isQueueing)).toEqual([false, true, false, false, true]);
    });
});
describe("the ways of selected units", () => {
    const walk = (x: number, y: number): any => ({ targetTile: { rx: x - 0.5, ry: y - 0.5, z: 0 }, isAttackMove: true });
    const show = (units: any[]) => getOrderRoutes(units).map(({ kind, number, position, next }) => [StepKind[kind], number, +(position.x / tile).toFixed(2), next?.number]).sort((a: any, b: any) => a[1] - b[1]);
    test("nothing to see while only one thing is to do", () => {
        expect(getOrderRoutes([unit(), unit(walk(3, 0))])).toEqual([]);
    });
    test("a group shares its way, although each has a place of its own and one is a step ahead", () => {
        const then = (y: number) => [order(OrderType.Move, place(20, y)), order(OrderType.Attack, place(30))];
        expect(show([unit(walk(10, 0), then(0)), unit(walk(10, 1), then(1)), unit(undefined, then(2))])).toEqual([["AttackMove", 1, 10, 2], ["Move", 2, 20, 3], ["Attack", 3, 30, undefined]]);
    });
    test("ways that begin at different places meet", () => {
        const then = [order(OrderType.Move, place(40))];
        expect(show([unit(walk(0, 0), then), unit(walk(80, 0), then)])).toEqual([["AttackMove", 1, 0, 2], ["AttackMove", 1, 80, 2], ["Move", 2, 40, undefined]]);
    });
    test("a way back to the first place keeps its order", () => {
        const back = [order(OrderType.Move, place(20)), order(OrderType.Move, place(0)), order(OrderType.Occupy, place(20))];
        expect(show([unit(walk(0, 0), back)])).toEqual([["AttackMove", 1, 0, 2], ["Move", 2, 20, 3], ["Move", 3, 0, 4], ["Work", 4, 20, undefined]]);
    });
    test("a waypoint is where the player has clicked", () => {
        const one = unit({}, [order(OrderType.Move, place(9))]);
        one.unitOrderTrait.currentWaypoint = { orderType: OrderType.AttackMove, target: place(4) };
        expect(show([one])).toEqual([["AttackMove", 1, 4, 2], ["Move", 2, 9, undefined]]);
    });
});
describe("Shift and a click", () => {
    const me = {}, enemy = {};
    const thing = (owner: object, isUnit: boolean): any => ({ owner, isUnit: () => isUnit, isTechno: () => true, isOverlay: () => false, isBuilding: () => !isUnit, rules: { selectable: true, leadershipRating: 1 } });
    let handler: any, canWork: boolean, orders: any[], toggled: any[];
    const mine = thing(me, true), keys = { shiftKey: true, ctrlKey: false, altKey: false };
    const click = (gameObject: any, filter = ActionFilter.All, held: object = keys) => {
        orders = [];
        toggled = [];
        handler.execute({ gameObject, tile: {} }, [mine], filter, false, false, held);
        return toggled.length ? "selection" : orders.length ? orders[0].isQueued ? "one more" : "instead" : "nothing";
    };
    beforeEach(() => {
        canWork = true;
        const selection = { getSelectedUnits: () => [mine], toggleSelection: (one: any) => toggled.push(one), selectSingleUnit: (one: any) => toggled.push(one) };
        const work = { orderType: OrderType.Attack, set: () => work, isValid: () => canWork, isAllowed: () => true, target: {} };
        const move = { orderType: OrderType.Move, set: () => move, isValid: () => true, isAllowed: () => true, target: {} };
        // Only the handler of an observer does without a whole match.
        const { selectAction: { constructor: SelectAction } }: any = DefaultActionHandler.factory({}, undefined, selection, { isObserver: true }, {}, {}, {});
        const [select, toggle] = [false, true].map((isToggling) => new SelectAction({ areFriendly: () => false }, selection, me, isToggling));
        handler = Object.assign(new DefaultActionHandler({}, me, {}, { tileOccupation: {} }), { selectAction: select, selectToggleAction: toggle, defaultActions: [work, select, move] });
        handler.onOrder.subscribe((given: any) => orders.push(given));
    });
    test("adds an order, but own units join the selection", () => {
        expect(click(undefined)).toBe("one more");
        expect(click(thing(enemy, true))).toBe("one more");
        expect(click(thing(me, true))).toBe("selection");
        expect(click(undefined, ActionFilter.All, { ...keys, shiftKey: false })).toBe("instead");
        expect(click(undefined, ActionFilter.All, { ...keys, ctrlKey: true })).toBe("instead");
    });
    test("an own building is a place to go to, if there is something to do for the units", () => {
        expect(click(thing(me, false))).toBe("one more");
        canWork = false;
        expect(click(thing(me, false))).toBe("selection");
    });
    test("the button that only selects never gives an order, the other one never selects", () => {
        expect(click(thing(enemy, true), ActionFilter.SelectOnly)).toBe("selection");
        expect(click(thing(me, true), ActionFilter.NoSelect)).toBe("one more");
    });
});
