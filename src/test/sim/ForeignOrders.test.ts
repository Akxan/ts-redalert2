import { describe, expect, test } from "bun:test";
import { ObjectType } from "@/engine/type/ObjectType";
import { OrderUnitsAction } from "@/game/action/OrderUnitsAction";
import { UpdateQueueAction, UpdateType } from "@/game/action/UpdateQueueAction";
import { UnitOrderTrait } from "@/game/gameobject/trait/UnitOrderTrait";
import { OrderFactory } from "@/game/order/OrderFactory";
import { OrderType } from "@/game/order/OrderType";
import { Production } from "@/game/player/production/Production";
import { ProductionQueue, QueueType } from "@/game/player/production/ProductionQueue";

/** A soldier who can do whatever he is told, and the way an order from another computer takes to him. */
function createSoldier() {
    const player = {};
    const soldier: any = {
        owner: player, rules: {}, isSpawned: true, traits: { filter: () => [] }, warpedOutTrait: { isActive: () => false }, moveTrait: { isDisabled: () => false },
        isUnit: () => true, isTechno: () => true, isInfantry: () => true, isVehicle: () => false, isBuilding: () => false, resetGuardModeToIdle: () => { },
    };
    soldier.unitOrderTrait = new UnitOrderTrait(soldier);
    const map = { tiles: { getByMapCoords: (rx: number, ry: number) => ({ rx, ry }) }, tileOccupation: {} };
    const game: any = { map, mapShroudTrait: { getPlayerShroud: () => ({ isShrouded: () => false }) }, createTarget: (_object: unknown, tile: object) => ({ tile }) };
    const selections = { getOrCreateSelection: () => ({ getSelectedUnits: () => [soldier] }) };
    return {
        waiting: soldier.unitOrderTrait.orders as unknown[],
        order: (orderType: OrderType, target?: { tile: { rx: number; ry: number } }, queue = false) => {
            const action: any = new OrderUnitsAction(game, map, selections, new OrderFactory(game, map));
            action.unserialize(OrderUnitsAction.encodePayload({ orderType, target, queue }));
            action.player = player;
            action.process();
        },
    };
}

describe("orders from other computers", () => {
    test("without the goal they need never reach a unit, where they would end the match", () => {
        const { order, waiting } = createSoldier();
        for (const type of [OrderType.Move, OrderType.AttackMove, OrderType.GuardArea]) {
            order(type);
        }
        expect(waiting).toBeEmpty();
        order(OrderType.Guard);
        expect(waiting).toHaveLength(1);
    });

    test("do not pile up without an end", () => {
        const { order, waiting } = createSoldier();
        for (let count = 0; count < 500; count++) {
            order(OrderType.GuardArea, { tile: { rx: count, ry: 0 } }, true);
        }
        expect(waiting).toHaveLength(128);
        order(OrderType.Guard);
        expect(waiting).toHaveLength(1);
    });

    test("build a thing only where such things are built", () => {
        const player: any = { getOwnedObjectsByType: () => [] };
        const soldier = { index: 1, name: "E1", type: ObjectType.Infantry, cost: 200, buildLimit: Infinity };
        const production = player.production = new Production(player, 10, {}, {}, [soldier]);
        production.isAvailableForProduction = () => true;
        for (const type of [QueueType.Infantry, QueueType.Aircrafts]) {
            production.addQueue(type, new ProductionQueue(type, 5, 5));
        }
        const order = (queueType: QueueType) => {
            const action: any = new UpdateQueueAction({ rules: { getTechnoByInternalId: () => soldier } } as any);
            action.unserialize(UpdateQueueAction.encodePayload({ queueType, updateType: UpdateType.Add, item: { id: 1, type: ObjectType.Infantry, quantity: 1 } }));
            action.player = player;
            action.process();
            return production.getQueue(queueType).currentSize;
        };
        expect(order(QueueType.Aircrafts)).toBe(0);
        expect(order(QueueType.Infantry)).toBe(1);
    });
});
