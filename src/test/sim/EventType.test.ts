import { expect, test } from 'bun:test';
import { EventType } from '@/game/event/EventType';

test('no two events of a match share a number: whoever listens for one would get the other', () => {
    const names = Object.keys(EventType).filter((key) => Number.isNaN(Number(key))), numbers = names.map((name) => EventType[name as keyof typeof EventType]);
    expect(names.length).toBeGreaterThan(60);
    expect(names.filter((_, i) => numbers.indexOf(numbers[i]) !== i)).toEqual([]);
});
