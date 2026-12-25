import { expect, test } from 'bun:test';
import { findDeadLook } from '@/engine/renderable/entity/deadLook';
import { ALL_KINDS, BOSS, BRUTE, RUNNER, SPITTER, WALKERS } from '@/game/horde/kinds';

test('the classic view tells every kind of the dead by light and size, and leaves the living as they are', () => {
    const looks = ALL_KINDS.map((name) => JSON.stringify(findDeadLook(name)));
    expect(looks).not.toContain(undefined);
    // Four walkers and two soldiers are one kind each.
    expect(new Set(looks).size).toBe(8);
    expect(findDeadLook(BOSS)!.size).toBeGreaterThan(findDeadLook(BRUTE)!.size);
    expect(findDeadLook(BRUTE)!.size).toBeGreaterThan(findDeadLook(WALKERS[0])!.size * 1.3);
    const [red, green] = findDeadLook(RUNNER)!.light, [, acid, blue] = findDeadLook(SPITTER)!.light;
    expect(red / green).toBeGreaterThan(2);
    expect(acid / blue).toBeGreaterThan(2);
    for (const name of ['E1', 'CIVA', 'DOG', 'SHK', '']) {
        expect(findDeadLook(name)).toBeUndefined();
    }
});
