import { describe, expect, test } from 'bun:test';
import { AudioWaker } from '@/engine/sound/AudioWaker';
import { BoxedVar } from '@/util/BoxedVar';

/** Stays asleep like a browser until it is resumed within a gesture it accepts. */
class SleepingContext extends EventTarget {
    state = 'suspended';
    resumed = 0;
    accepts = true;
    async resume(): Promise<void> {
        this.resumed++;
        if (this.accepts) {
            this.change('running');
        }
    }
    change(state: string): void {
        this.state = state;
        this.dispatchEvent(new Event('statechange'));
    }
}
function createWaker() {
    const context = new SleepingContext();
    const page = new EventTarget();
    const isAwake = new BoxedVar(false);
    const unlocks: string[] = [];
    const waker = new AudioWaker(context as unknown as AudioContext, isAwake, () => unlocks.push(context.state), page);
    const make = (gesture: string) => page.dispatchEvent(new Event(gesture));
    return { context, isAwake, unlocks, waker, make };
}

describe('the audio wakes', () => {
    test.each(['pointerdown', 'touchend', 'keydown'])('with the first %s, and then leaves the gestures alone', (gesture) => {
        const { context, isAwake, unlocks, make } = createWaker();
        make('pointermove');
        make('wheel');
        expect(context.resumed).toBe(0);
        expect(isAwake.value).toBe(false);
        make(gesture);
        expect(isAwake.value).toBe(true);
        expect(unlocks).toHaveLength(1);
        make(gesture);
        make('pointerup');
        expect(context.resumed).toBe(1);
        expect(unlocks).toHaveLength(1);
    });

    test('with a later gesture when the browser does not accept the first', () => {
        const { context, isAwake, make } = createWaker();
        context.accepts = false;
        make('pointerdown');
        make('pointerup');
        expect(isAwake.value).toBe(false);
        context.accepts = true;
        make('keydown');
        expect(isAwake.value).toBe(true);
        expect(context.resumed).toBe(3);
    });

    test('again after the system took it away', () => {
        const { context, isAwake, make } = createWaker();
        make('pointerdown');
        context.change('interrupted');
        expect(isAwake.value).toBe(false);
        make('pointerdown');
        expect(isAwake.value).toBe(true);
    });

    test('never after the end of the audio system', () => {
        const { context, isAwake, waker, make } = createWaker();
        waker.dispose();
        make('pointerdown');
        context.change('running');
        expect(context.resumed).toBe(0);
        expect(isAwake.value).toBe(false);
    });
});
