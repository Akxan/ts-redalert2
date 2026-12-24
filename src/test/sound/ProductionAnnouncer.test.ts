import { describe, expect, test } from 'bun:test';
import { ProductionQueue, QueueStatus, QueueType } from '@/game/player/production/ProductionQueue';
import { createMatch, createPlayer } from './fixture';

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
