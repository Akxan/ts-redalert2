import { expect, test } from 'bun:test';
import { PictureRest, Stillness } from '../../engine/gfx/PictureRest';

function setup() {
    const listeners = new Map<string, (event: any) => void>();
    const state = { stillness: Stillness.None, place: 0, now: 1000 };
    const page = {
        addEventListener: (type: string, listener: (event: any) => void) => void listeners.set(type, listener),
        removeEventListener: (type: string) => void listeners.delete(type),
    };
    const rest = new PictureRest(page, () => state.stillness, () => state.place, () => state.now);
    rest.init();
    /** Pictures in this time on a screen with 100 of them per second. */
    const count = (millis: number): number => {
        let pictures = 0;
        for (const end = state.now + millis; state.now < end;) {
            state.now += 10;
            pictures += +rest.wantsPicture();
        }
        return pictures;
    };
    count(2000);
    return { state, rest, listeners, count };
}

test('a match that is played gets every picture', () => {
    const { rest, count } = setup();
    expect(count(1000)).toBe(100);
    expect(rest.isCalm).toBe(false);
});

test('behind a menu only a few pictures come, and moving the pointer over the menu changes nothing', () => {
    const { state, rest, listeners, count } = setup();
    state.stillness = Stillness.Covered;
    expect(count(3000)).toBeLessThanOrEqual(11);
    expect(rest.isCalm).toBe(true);
    listeners.get('pointermove')!({ buttons: 0 });
    expect(count(300)).toBeLessThanOrEqual(1);
    // A slider that is pulled may change the picture.
    listeners.get('pointermove')!({ buttons: 1 });
    expect(count(300)).toBe(30);
    state.stillness = Stillness.None;
    expect(count(100)).toBe(10);
    expect(rest.isCalm).toBe(false);
});

test('a match with others that goes on behind a menu gets as many pictures as it has turns, and all of them again without the menu', () => {
    const { state, rest, listeners, count } = setup();
    state.stillness = Stillness.Dimmed;
    count(1000);
    expect(count(1000)).toBeWithin(13, 17);
    expect(rest.isCalm).toBe(true);
    listeners.get('pointermove')!({ buttons: 0 });
    expect(count(500)).toBeLessThanOrEqual(8);
    listeners.get('pointerdown')!({});
    expect(count(400)).toBe(40);
    state.stillness = Stillness.None;
    expect(count(100)).toBe(10);
    expect(rest.isCalm).toBe(false);
});

test('whoever looks around in a paused match sees every picture of it', () => {
    const { state, listeners, count } = setup();
    state.stillness = Stillness.Paused;
    count(2000);
    expect(count(900)).toBeLessThanOrEqual(3);
    listeners.get('pointermove')!({ buttons: 0 });
    expect(count(1000)).toBeGreaterThanOrEqual(99);
    // The map scrolls on without another touch, as long as the pointer stays at the edge.
    for (let i = 0; i < 300; i++) {
        state.place++;
        expect(count(10)).toBe(1);
    }
    count(1500);
    expect(count(900)).toBeLessThanOrEqual(3);
});

test('leaves nothing behind', () => {
    const { rest, listeners } = setup();
    rest.dispose();
    expect(listeners.size).toBe(0);
});
