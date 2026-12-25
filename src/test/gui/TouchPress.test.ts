import { expect, test } from 'bun:test';
import * as THREE from 'three';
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
    return { act, seen };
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
