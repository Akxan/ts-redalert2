import { describe, expect, test } from 'bun:test';
import { Budget } from '@/engine/vfx/combat/Budget';
import { Crowd } from '@/engine/vfx/combat/Crowd';
import { ReloadBook, ReloadStep } from '@/engine/vfx/combat/ReloadBook';
import { Timeline } from '@/engine/vfx/combat/Timeline';
import { WeaponClass } from '@/engine/vfx/combat/weaponClass';

/** Runs a book up to a tick and lists what happened when. */
function read(book: ReloadBook<{ weapon: WeaponClass }>, until: number): [number, ReloadStep][] {
    const steps: [number, ReloadStep][] = [];
    for (let tick = 0; tick <= until; tick++) {
        book.advance(tick, (step) => steps.push([tick, step]));
    }
    return steps;
}

describe('ReloadBook', () => {
    test('a tank gun throws its casing, opens the breech and is ready before the next shot', () => {
        const book = new ReloadBook(20);
        book.shoot({}, { weapon: WeaponClass.TankGun }, 0, 100, true);
        expect(read(book, 100)).toEqual([[16, ReloadStep.Casing], [50, ReloadStep.Breech], [86, ReloadStep.Ready]]);
        expect(book.count).toBe(0);
    });

    test('follows the real cooldown of the weapon', () => {
        const book = new ReloadBook(20);
        book.shoot({}, { weapon: WeaponClass.Artillery }, 0, 200, true);
        const steps = read(book, 200);
        expect(steps[0]).toEqual([0, ReloadStep.Vent]);
        expect(steps[steps.length - 1]).toEqual([172, ReloadStep.Ready]);
    });

    test('waits for the end of a burst', () => {
        const book = new ReloadBook(20);
        const tank = {};
        book.shoot(tank, { weapon: WeaponClass.TankGun }, 0, 4, false);
        expect(book.count).toBe(0);
        book.shoot(tank, { weapon: WeaponClass.TankGun }, 4, 100, true);
        expect(read(book, 104).map(([, step]) => step)).toEqual([ReloadStep.Casing, ReloadStep.Breech, ReloadStep.Ready]);
    });

    test('a rifleman changes the magazine after eight shots, each soldier counts his own', () => {
        const book = new ReloadBook(20);
        const [first, second] = [{}, {}];
        const shoot = (soldier: object) => book.shoot(soldier, { weapon: WeaponClass.Rifle }, 0, 40, true);
        for (let i = 0; i < 7; i++) {
            shoot(first);
        }
        shoot(second);
        expect(book.count).toBe(0);
        shoot(first);
        expect(read(book, 40)).toEqual([[10, ReloadStep.Magazine], [32, ReloadStep.Ready]]);
        shoot(first);
        expect(book.count).toBe(0);
    });

    test('changes the magazine at the end of the burst in which it ran empty', () => {
        const book = new ReloadBook(20);
        const soldier = {};
        for (let i = 0; i < 9; i++) {
            book.shoot(soldier, { weapon: WeaponClass.Rifle }, 0, 40, false);
        }
        expect(book.count).toBe(0);
        book.shoot(soldier, { weapon: WeaponClass.Rifle }, 0, 40, true);
        expect(book.count).toBe(2);
    });

    test('bombs and torpedoes have nothing to reload at the muzzle', () => {
        const book = new ReloadBook(20);
        book.shoot({}, { weapon: WeaponClass.Bomb }, 0, 40, true);
        book.shoot({}, { weapon: WeaponClass.Torpedo }, 0, 40, true);
        expect(book.count).toBe(0);
    });

    test('never holds more steps than it has room for', () => {
        const book = new ReloadBook(10);
        for (let i = 0; i < 50; i++) {
            book.shoot({}, { weapon: WeaponClass.TankGun }, 0, 100, true);
        }
        expect(book.count).toBe(10);
        book.clear();
        expect(read(book, 200)).toEqual([]);
    });

    test('goes on when a step plans another one', () => {
        const book = new ReloadBook<{ weapon: WeaponClass }>(20);
        book.shoot({}, { weapon: WeaponClass.Flak }, 0, 10, true);
        let runs = 0;
        book.advance(10, (_step, shot) => {
            if (runs++ < 3) {
                book.shoot({}, shot, 0, 10, true);
            }
        });
        expect(runs).toBe(4);
    });
});

describe('Timeline', () => {
    test('runs every action once, at once if there is nothing to wait for', () => {
        const timeline = new Timeline(10);
        const calls: string[] = [];
        timeline.after(0.2, () => calls.push('late'));
        timeline.after(0.1, () => calls.push('early'));
        timeline.after(0, () => calls.push('now'));
        expect(calls).toEqual(['now']);
        timeline.update(0.15);
        expect(calls).toEqual(['now', 'early']);
        timeline.update(0.15);
        timeline.update(1);
        expect(calls).toEqual(['now', 'early', 'late']);
        expect(timeline.count).toBe(0);
    });

    test('stands still in a pause and leaves out what does not fit', () => {
        const timeline = new Timeline(3);
        let calls = 0;
        for (let i = 0; i < 10; i++) {
            timeline.after(0.1, () => calls++);
        }
        for (let i = 0; i < 100; i++) {
            timeline.update(0);
        }
        expect(calls).toBe(0);
        timeline.update(0.1);
        expect(calls).toBe(3);
    });
});

describe('Budget', () => {
    test('gives a place back when its time is over', () => {
        const budget = new Budget(2);
        expect([budget.take(1), budget.take(2), budget.take(1)]).toEqual([true, true, false]);
        budget.update(1.5);
        expect([budget.take(1), budget.take(1)]).toEqual([true, false]);
    });

    test('has no places at limit 0', () => {
        expect(new Budget(0).take(1)).toBe(false);
    });
});

describe('Crowd', () => {
    test('makes explosions smaller the closer they come together', () => {
        const crowd = new Crowd();
        expect(crowd.enter(0, 0, 1)).toBe(1);
        const near = crowd.enter(60, 0, 1);
        const far = new Crowd();
        far.enter(0, 0, 1);
        const apart = far.enter(500, 0, 1);
        expect(near).toBeLessThan(apart);
        expect(apart).toBeLessThan(1);
        let share = 1;
        for (let i = 0; i < 30; i++) {
            share = crowd.enter(i * 5, 0, 1);
        }
        expect(share).toBeLessThan(0.2);
    });

    test('a lonely explosion later or far away has its full size', () => {
        const crowd = new Crowd();
        crowd.enter(0, 0, 1);
        expect(crowd.enter(3000, 0, 1)).toBe(1);
        crowd.update(2);
        expect(crowd.enter(0, 0, 1)).toBe(1);
    });

    test('small ones do not cover up a big one', () => {
        const big = new Crowd();
        big.enter(0, 0, 0.3);
        const small = new Crowd();
        small.enter(0, 0, 0.3);
        expect(big.enter(0, 0, 12)).toBeGreaterThan(small.enter(0, 0, 0.3));
    });
});
