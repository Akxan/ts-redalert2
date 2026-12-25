import { describe, expect, test } from 'bun:test';
import { EventType } from '@/game/event/EventType';
import { DestroyedBuildingsCondition } from '@/game/trigger/condition/DestroyedBuildingsCondition';
import { DestroyedUnitsCondition } from '@/game/trigger/condition/DestroyedUnitsCondition';

const house = { country: { id: 4, name: 'Russians' } }, enemy = { country: { id: 0, name: 'Americans' } }, civilians = {};
const lost = (owner: any, building: boolean) => ({ type: EventType.ObjectDestroy, target: { owner, isBuilding: () => building, isUnit: () => !building } });

describe.each([['buildings', DestroyedBuildingsCondition, true], ['units', DestroyedUnitsCondition, false]] as const)('a trigger that waits for lost %s', (_, Condition, building) => {
    const make = () => {
        const condition: any = new (Condition as any)({ params: [0, 2] }, { houseName: 'Russians' });
        condition.init({ getAllPlayers: () => [enemy, house] });
        return condition;
    };

    test('counts those of its own house', () => {
        const condition = make();
        expect(condition.check({}, [lost(house, building)])).toBeFalse();
        expect(condition.check({}, [lost(house, !building)])).toBeFalse();
        expect(condition.check({}, [lost(house, building)])).toBeTrue();
    });

    test('does not count those of others and of nobody', () => {
        expect(make().check({}, [civilians, enemy, civilians, enemy].map((owner) => lost(owner, building)))).toBeFalse();
    });
});
