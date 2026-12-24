import { describe, expect, test } from 'bun:test';
import { MapClock, type ClockHost, type Pace } from '@/gui/shell/world/MapClock';
/** A browser that shows so many pictures a second. */
class Screen implements ClockHost {
    now = 0;
    private frames: ((now: number) => void)[] = [];
    private timers: { id: number; at: number; callback: () => void }[] = [];
    private ids = 0;
    constructor(private readonly rate = 60) { }
    requestAnimationFrame(callback: (now: number) => void): number { this.frames.push(callback); return ++this.ids; }
    cancelAnimationFrame(): void { this.frames = []; }
    setTimeout(callback: () => void, millis: number): number { this.timers.push({ id: ++this.ids, at: this.now + millis, callback }); return this.ids; }
    clearTimeout(id: number): void { this.timers = this.timers.filter((timer) => timer.id !== id); }
    get isAsleep(): boolean { return !this.frames.length && !this.timers.length; }
    run(millis: number, isVisible = true): void {
        for (const end = this.now + millis; this.now < end;) {
            this.now += 1000 / this.rate;
            const due = this.timers.filter(({ at }) => at <= this.now);
            this.timers = this.timers.filter(({ at }) => at > this.now);
            due.forEach(({ callback }) => callback());
            if (isVisible) {
                const frames = this.frames;
                this.frames = [];
                frames.forEach((frame) => frame(this.now));
            }
        }
    }
}
function create(rate?: number) {
    const screen = new Screen(rate), log: number[] = [], state = { pace: 'resting' as Pace }, clock = new MapClock((millis) => { log.push(millis); return state.pace; }, screen);
    clock.start();
    return { screen, log, state, clock };
}
describe('clock of the map', () => {
    test('about fifteen pictures a second at rest, sixty in a flight, also on a faster screen', () => {
        for (const rate of [60, 120]) {
            const { screen, log, state } = create(rate);
            screen.run(1000);
            expect(log.length).toBeWithin(12, 19);
            state.pace = 'flying';
            screen.run(200);
            log.length = 0;
            screen.run(1000);
            expect(log.length).toBeWithin(57, 63);
        }
    });
    test('nothing that moves: one picture after every change and then sleep', () => {
        const { screen, log, state, clock } = create();
        state.pace = 'still';
        screen.run(1000);
        expect([log.length, screen.isAsleep]).toEqual([1, true]);
        clock.wake();
        clock.wake();
        screen.run(1000);
        expect([log.length, screen.isAsleep]).toEqual([2, true]);
    });
    test('a hidden page gets no pictures, and nothing jumps when it comes back', () => {
        const { screen, log } = create();
        screen.run(500);
        log.length = 0;
        screen.run(60_000, false);
        expect(log).toEqual([]);
        screen.run(100);
        expect(log[0]).toBe(400);
    });
    test('while the graphics card is busy time goes on counting', () => {
        const { screen, log, state } = create();
        state.pace = 'busy';
        screen.run(100);
        state.pace = 'resting';
        log.length = 0;
        screen.run(20);
        expect(log[0]).toBeGreaterThan(100);
    });
    test('after the stop nothing is left behind', () => {
        const { screen, log, clock } = create();
        screen.run(300);
        clock.stop();
        log.length = 0;
        expect(screen.isAsleep).toBe(true);
        clock.wake();
        screen.run(300);
        expect(log).toEqual([]);
        clock.start();
        screen.run(300);
        expect(log.length).toBeGreaterThan(2);
    });
});
