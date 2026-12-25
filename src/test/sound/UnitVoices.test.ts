import { afterAll, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { ObjectType } from '@/engine/type/ObjectType';
import { InflictDamageEvent } from '@/game/event/InflictDamageEvent';
import { OrderFeedbackType } from '@/game/order/OrderFeedbackType';
import { OrderType } from '@/game/order/OrderType';
import { createMatch, createObject, createPlayer } from './fixture';

const { Infantry, Vehicle } = ObjectType;

describe('voices of units', () => {
    let now = 0;
    let clock: { mockRestore(): void };
    beforeAll(() => {
        clock = spyOn(Date, 'now').mockImplementation(() => now);
    });
    beforeEach(() => {
        now += 60000;
    });
    afterAll(() => clock.mockRestore());

    test.each([
        ['moves', 'E1', OrderFeedbackType.Move, ['GIMove']],
        ['attacks', 'E1', OrderFeedbackType.Attack, ['GIAttackCommand']],
        ['plants a bomb', 'GHOST', OrderFeedbackType.SpecialAttack, ['SealSpecialAttack']],
        ['captures', 'SENGINEER', OrderFeedbackType.Capture, ['EngSovAttackCommand']],
        ['occupies a house', 'E2', OrderFeedbackType.Capture, ['ConscriptMove']],
        ['gets into a transport', 'ENGINEER', OrderFeedbackType.Enter, ['EngAllMove']],
        ['gets into a transport without words of its own', 'E1', OrderFeedbackType.Enter, ['GIMove']],
        ['does something without an answer', 'E1', OrderFeedbackType.None, []],
    ])('a unit that %s', (_what, name, feedbackType, expected) => {
        const { handler, player, takeNames } = createMatch();
        handler.handleOrderPushed(createObject(name, Infantry, player), OrderType.Move, feedbackType);
        expect(takeNames()).toEqual(expected);
    });

    test.each([OrderType.Stop, OrderType.Guard, OrderType.Scatter])('command %d clicks instead of an answer', (orderType) => {
        const { handler, player, takeNames } = createMatch();
        handler.handleOrderPushed(createObject('E1', Infantry, player), orderType, OrderFeedbackType.None);
        expect(takeNames()).toEqual(['CommandBar']);
    });

    test('one speaks for a group, the one with the most to say', () => {
        const { handler, player, takeNames } = createMatch();
        handler.handleSelectionChangeEvent({ selection: ['SENGINEER', 'TANY', 'E1', 'E1'].map((name) => createObject(name, Infantry, player)) });
        expect(takeNames()).toEqual(['TanyaSelect']);
    });

    test('units of an enemy do not answer', () => {
        const { handler, enemy, takeNames } = createMatch();
        handler.handleSelectionChangeEvent({ selection: [createObject('E1', Infantry, enemy)] });
        expect(takeNames()).toEqual([]);
    });

    test('nobody answers a player who only watches', () => {
        const { handler, player, takeNames } = createMatch({ player: createPlayer('me', { isObserver: true }) });
        handler.handleSelectionChangeEvent({ selection: [createObject('E1', Infantry, player)] });
        handler.handleOrderPushed(createObject('E1', Infantry, player), OrderType.Move, OrderFeedbackType.Move);
        expect(takeNames()).toEqual([]);
    });

    test('a new answer cuts the last one', () => {
        const { handler, player, audioSystem, takeNames } = createMatch();
        const tank = createObject('HTNK', Vehicle, player);
        handler.handleSelectionChangeEvent({ selection: [tank] });
        handler.handleOrderPushed(tank, OrderType.Move, OrderFeedbackType.Move);
        now += 100;
        handler.handleOrderPushed(tank, OrderType.Attack, OrderFeedbackType.Attack);
        now += 200;
        handler.handleOrderPushed(tank, OrderType.Attack, OrderFeedbackType.Attack);
        expect(takeNames()).toEqual(['GenSovVehicleSelect', 'GenSovVehicleMove', 'GenSovVehicleAttackCommand']);
        expect(audioSystem.handles.map((handle) => handle.isPlaying())).toEqual([false, false, true]);
    });

    test('the wounded do not cry all the time', () => {
        const { player, enemy, send } = createMatch();
        const cry = () => send(new InflictDamageEvent(createObject('E2', Infantry, player), { player: enemy }, 10, 60, 70));
        expect(cry()).toEqual(['ConscriptFear']);
        now += 3000;
        expect(cry()).toEqual([]);
        now += 5000;
        expect(cry()).toEqual(['ConscriptFear']);
    });
});
