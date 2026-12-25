import { describe, expect, setSystemTime, test } from 'bun:test';
import { ObjectType } from '@/engine/type/ObjectType';
import { FactoryProduceUnitEvent } from '@/game/event/FactoryProduceUnitEvent';
import { ProductionQueue, QueueStatus, QueueType } from '@/game/player/production/ProductionQueue';
import { createMatch, createObject, createPlayer } from './fixture';

const POWER_PLANT = { name: 'NAPOWR' };
const CONSCRIPT = { name: 'E2' };

function createProduction() {
    const production = { getAvailableObjects: () => [POWER_PLANT] };
    const { handler, takeNames } = createMatch({ player: createPlayer('me', { production }) });
    const createQueue = (type: QueueType) => {
        const queue = new ProductionQueue(type, 30, 30);
        queue.onUpdate.subscribe(() => handler.handleProductionQueueUpdate(queue));
        return queue;
    };
    return { handler, takeNames, createQueue };
}

describe('orders in the sidebar', () => {
    test('a building is started, stopped, continued and completed', () => {
        const { createQueue, takeNames } = createProduction();
        const queue = createQueue(QueueType.Structures);
        queue.push(POWER_PLANT, 1, 800);
        expect(takeNames()).toEqual(['EVA_Building']);
        queue.status = QueueStatus.OnHold;
        expect(takeNames()).toEqual(['EVA_OnHold']);
        queue.status = QueueStatus.Active;
        expect(takeNames()).toEqual(['EVA_Building']);
        queue.notifyUpdated();
        expect(takeNames()).toEqual([]);
        queue.status = QueueStatus.Ready;
        expect(takeNames()).toEqual(['EVA_ConstructionComplete']);
    });

    test('soldiers are in training, and the end of it is told by the unit itself', () => {
        const { createQueue, takeNames } = createProduction();
        const queue = createQueue(QueueType.Infantry);
        queue.push(CONSCRIPT, 1, 100);
        queue.push(CONSCRIPT, 1, 100);
        expect(takeNames()).toEqual(['EVA_Training', 'EVA_Training']);
        queue.status = QueueStatus.Ready;
        expect(takeNames()).toEqual([]);
    });

    test('units that come by themselves are news once a minute', () => {
        const { handler, takeNames, player, send } = createMatch();
        const conscript = createObject('E2', ObjectType.Infantry, player), engineer = createObject('ENGINEER', ObjectType.Infantry, player);
        const isRepeated = (rules: any) => rules === conscript.rules;
        const queue = new ProductionQueue(QueueType.Infantry, 30, 30);
        let isByHand = true;
        queue.onUpdate.subscribe(() => handler.handleProductionQueueUpdate(queue, !isByHand));
        queue.push(CONSCRIPT, 1, 100);
        isByHand = false;
        queue.push(CONSCRIPT, 1, 100);
        queue.push(CONSCRIPT, 1, 100);
        expect(takeNames()).toEqual(['EVA_Training']);
        const isReady = (unit: any) => send(new FactoryProduceUnitEvent(unit)).filter((name) => name.startsWith('EVA_'));
        expect([isReady(conscript), isReady(conscript)].flat()).toEqual(['EVA_UnitReady', 'EVA_UnitReady']);
        handler.repeats = { isOn: isRepeated };
        const start = Date.now();
        try {
            expect([isReady(conscript), isReady(conscript), isReady(engineer), isReady(conscript)].flat()).toEqual(['EVA_UnitReady', 'EVA_UnitReady']);
            setSystemTime(new Date(start + 61000));
            expect(isReady(conscript)).toEqual(['EVA_UnitReady']);
        }
        finally {
            setSystemTime();
        }
    });

    test('new construction options come with new objects only', () => {
        const { handler, takeNames } = createProduction();
        handler.handleAvailableObjectsUpdate([POWER_PLANT]);
        expect(takeNames()).toEqual([]);
        handler.handleAvailableObjectsUpdate([POWER_PLANT, CONSCRIPT]);
        expect(takeNames()).toEqual(['EVA_NewConstructionOptions']);
        handler.handleAvailableObjectsUpdate([POWER_PLANT]);
        expect(takeNames()).toEqual([]);
    });
});
