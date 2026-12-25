import { expect, test } from 'bun:test';
import * as THREE from 'three';
import { setMobileTouchButton } from '@/gui/MobileTouchControls';
import { PointerEvents } from '@/gui/PointerEvents';

/** Fingers on the canvas, and what the game hears of them. */
function setup() {
    const listeners = new Map<string, (event: unknown) => void>(), seen: string[] = [];
    const canvas = { addEventListener: (type: string, listener: (event: unknown) => void) => listeners.set(type, listener), removeEventListener() { } };
    const scene = new THREE.Scene(), viewport = { x: 0, y: 0, width: 100, height: 100 };
    const renderer = { getCanvas: () => canvas, getScenes: () => [{ scene, camera: new THREE.OrthographicCamera(), viewport, get3DObject: () => scene }] };
    const metrics = { toCanvasPosition: (x: number, y: number) => ({ x, y }), width: 100, height: 100 };
    const events = new PointerEvents(renderer as any, { x: 0, y: 0 }, {} as any, metrics as any);
    for (const type of ['mousedown', 'mouseup']) {
        events.addEventListener('canvas', type, ({ pointer: { x } }) => seen.push(`${type} ${x}`));
    }
    const finger = (pageX: number) => ({ identifier: 1, target: canvas, pageX, pageY: 10 });
    const act = (type: string, x: number) => listeners.get(type)!({ touches: type === 'touchend' || type === 'touchcancel' ? [] : [finger(x)], changedTouches: [finger(x)], timeStamp: 0, preventDefault() { } });
    /** Several fingers: the places of those that are down after that, by their numbers, and those that something happens to. */
    const move = (type: string, down: Record<number, number>, changed: Record<number, number>) => {
        const list = (fingers: Record<number, number>) => Object.entries(fingers).map(([id, x]) => ({ identifier: Number(id), target: canvas, pageX: x, pageY: 10, clientX: x, clientY: 10 }));
        listeners.get(type)!({ touches: list(down), changedTouches: list(changed), timeStamp: 0, preventDefault() { } });
    };
    return { act, move, seen, events };
}

test('a finger that stays down for a moment presses once', async () => {
    const { act, seen } = setup();
    act('touchstart', 20);
    await Bun.sleep(70);
    act('touchmove', 60);
    act('touchend', 60);
    act('touchstart', 30);
    act('touchend', 30);
    expect(seen).toEqual(['mousedown 20', 'mouseup 60', 'mousedown 30', 'mouseup 30']);
});

test('a press ends when the system takes the finger away', async () => {
    const { act, seen } = setup();
    act('touchstart', 20);
    await Bun.sleep(70);
    act('touchcancel', 20);
    act('touchstart', 40);
    act('touchcancel', 40);
    expect(seen).toEqual(['mousedown 20', 'mouseup 20']);
});

test('a second finger zooms whenever it comes, if whoever has the press gives it back', async () => {
    for (const isFree of [true, false]) {
        const { move, seen, events } = setup(), asked: number[] = [];
        let way = 0;
        events.addEventListener('canvas', 'wheel', ({ wheelDeltaY }) => (way += wheelDeltaY));
        events.letGo = ({ x }) => (asked.push(x), isFree);
        move('touchstart', { 5: 20 }, { 5: 20 });
        await Bun.sleep(70);
        move('touchstart', { 5: 22, 6: 60 }, { 6: 60 });
        expect(asked).toEqual([22]);
        move('touchmove', { 5: 22, 6: 98 }, { 6: 98 });
        expect(way).toBeCloseTo(isFree ? -360 : 0);
        // The second one may come again.
        move('touchend', { 5: 22 }, { 6: 98 });
        move('touchstart', { 5: 22, 7: 98 }, { 7: 98 });
        move('touchmove', { 5: 22, 7: 60 }, { 7: 60 });
        expect(way).toBeCloseTo(0);
        move('touchend', {}, { 5: 22, 7: 60 });
        expect(seen).toEqual(['mousedown 20', 'mouseup 22']);
        move('touchstart', { 8: 30 }, { 8: 30 });
        await Bun.sleep(70);
        move('touchmove', { 8: 90 }, { 8: 90 });
        expect(way).toBeCloseTo(0);
    }
});

test('what the system takes away is given back first, so that its end is no click', async () => {
    const { act, seen, events } = setup();
    events.letGo = ({ x }) => (seen.push(`letGo ${x}`), true);
    act('touchstart', 20);
    await Bun.sleep(70);
    act('touchcancel', 20);
    expect(seen).toEqual(['mousedown 20', 'letGo 20', 'mouseup 20']);
});

test('a finger lets go of the button that it has pressed, although the switch was turned meanwhile', async () => {
    const { act, events } = setup(), buttons: number[] = [];
    for (const type of ['mousedown', 'mouseup']) {
        events.addEventListener('canvas', type, ({ button }) => buttons.push(button));
    }
    act('touchstart', 20);
    await Bun.sleep(70);
    setMobileTouchButton(2);
    act('touchend', 20);
    act('touchstart', 20);
    act('touchend', 20);
    setMobileTouchButton(0);
    expect(buttons).toEqual([0, 0, 2, 2]);
});
