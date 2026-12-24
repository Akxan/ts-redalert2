import { afterEach, expect, test } from 'bun:test';
import * as THREE from 'three';
import { getGraphicsHealth } from '@/engine/gfx/recovery/GraphicsHealth';
import { PointerEvents } from '@/gui/PointerEvents';
import { WorldInteraction } from '@/gui/screen/game/worldInteraction/WorldInteraction';

const health = getGraphicsHealth();
afterEach(() => health.recover());

test('what the mouse does while nobody can see it does not reach the game, but a pressed button may be let go', () => {
    const listeners = new Map<string, (event: unknown) => void>();
    const canvas = { addEventListener: (type: string, listener: (event: unknown) => void) => listeners.set(type, listener), removeEventListener() { } };
    const scene = new THREE.Scene(), viewport = { x: 0, y: 0, width: 100, height: 100 };
    const renderer = { getCanvas: () => canvas, getScenes: () => [{ scene, camera: new THREE.OrthographicCamera(), viewport, get3DObject: () => scene }] };
    const events = new PointerEvents(renderer as any, { x: 50, y: 50 }, { pointerLockElement: canvas } as any, {} as any);
    const seen: string[] = [];
    for (const type of ['mousedown', 'mouseup', 'click', 'wheel', 'dblclick']) {
        events.addEventListener('canvas', type, ({ button }) => seen.push(`${type} ${button}`));
    }
    const act = (type: string, button = 0) => listeners.get(type)!({ button, timeStamp: 0 });
    act('mousedown', 2);
    health.lose(0);
    act('mousedown');
    act('wheel');
    act('mouseup');
    act('dblclick');
    act('mouseup', 2);
    expect(seen).toEqual(['mousedown 2', 'mouseup 2', 'click 2']);
    health.recover();
    act('mousedown');
    act('mouseup');
    expect(seen.slice(3)).toEqual(['mousedown 0', 'mouseup 0', 'click 0']);
});

test('without a picture the keys belong to the browser, so that F5 reloads the page', () => {
    const seen: string[] = [], parts: Record<string, unknown> = {
        keyboardHandler: { handleKeyDown: ({ key }: KeyboardEvent) => seen.push(key) }, viewTurnHandler: { resetWith: () => false },
        arrowScrollHandler: { handleKeyDown() { } }, mapScrollHandler: { isScrolling: () => true },
    };
    const interaction = Object.assign(new (WorldInteraction as any)(), parts), press = (key: string) => interaction.handleKeyDown({ key });
    press('F5');
    health.lose(0);
    press('F5');
    press('x');
    expect(seen).toEqual(['F5']);
    health.recover();
    press('x');
    expect(seen).toEqual(['F5', 'x']);
});
