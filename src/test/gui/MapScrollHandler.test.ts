import { expect, test } from "bun:test";
import { ViewRig } from "@/engine/view3d/camera/ViewRig";
import { ArrowScrollHandler } from "@/gui/screen/game/worldInteraction/ArrowScrollHandler";
import { MapScrollHandler } from "@/gui/screen/game/worldInteraction/MapScrollHandler";
import { EventDispatcher } from "@/util/event";
/** @param size Of the map in each direction */
function createView(size = 5000, rig?: ViewRig) {
    let pan = { x: 0, y: 0 }, now = 0;
    const frames = new EventDispatcher<unknown, number>();
    const cameraPan = { getPan: () => pan, setPan: (next: typeof pan) => (pan = next), getPanLimits: () => ({ x: -size, y: -size, width: 2 * size, height: 2 * size }) };
    const worldScene = { cameraZoom: { getZoom: () => 1 }, onBeforeCameraUpdate: frames.asEvent(), ...(rig && { rig }) };
    const pointer = { isAway: false, setPointerType: () => { } };
    const handler = new MapScrollHandler({ getSize: () => ({ width: 800, height: 600 }) }, cameraPan, pointer, { value: 5 }, worldScene);
    const jump = (x: number, y: number) => (pan = { x, y });
    /** @returns How far the view got in this time. */
    const wait = (millis: number): { x: number; y: number } => {
        const from = pan;
        for (const end = now + millis; now <= end; now += 16) {
            frames.dispatch(undefined, now);
        }
        return { x: pan.x - from.x, y: pan.y - from.y };
    };
    return { handler, wait, jump, pointer, isListening: () => !!(frames as any).listeners.size };
}
/** @returns How far the view got while the pointer rested at a place for a second. */
function scroll(pointer: { x: number; y: number }, rig?: ViewRig): { x: number; y: number } {
    const { handler, wait } = createView(undefined, rig);
    handler.update(pointer);
    return wait(1000);
}
for (const [name, rig] of [["flat view", undefined], ["view that can be turned", new ViewRig()]] as const) {
    test(`${name}: the pointer in the middle leaves the view alone, at the edge it moves it`, () => {
        expect(scroll({ x: 400, y: 300 }, rig)).toEqual({ x: 0, y: 0 });
        const way = scroll({ x: 799, y: 300 }, rig);
        expect(way.x).toBeGreaterThan(100);
        expect(Math.abs(way.y)).toBeLessThan(1);
    });
}
test("with two arrow keys the view goes across, and straight on when one of them is released", () => {
    const { handler, wait } = createView(), keys = new ArrowScrollHandler(handler);
    const send = (type: "handleKeyDown" | "handleKeyUp", key: string) => keys[type]({ key, preventDefault() { }, stopPropagation() { } } as any);
    send("handleKeyDown", "ArrowLeft");
    send("handleKeyDown", "ArrowUp");
    const across = wait(500);
    expect(across.x).toBeLessThan(-100);
    expect(across.y).toBeCloseTo(across.x);
    send("handleKeyUp", "ArrowUp");
    wait(500);
    const straight = wait(500);
    expect(straight.x).toBeLessThan(-100);
    expect(Math.abs(straight.y)).toBeLessThan(1);
    send("handleKeyDown", "ArrowRight");
    send("handleKeyUp", "ArrowLeft");
    wait(500);
    expect(wait(500).x).toBeGreaterThan(100);
    keys.cancel();
    wait(500);
    expect(wait(500)).toEqual({ x: 0, y: 0 });
});
test("a key that was held at the border of the map leaves nothing behind for the next scroll", () => {
    const { handler, wait } = createView(100), keys = new ArrowScrollHandler(handler);
    const event = { key: "ArrowUp", preventDefault() { }, stopPropagation() { } } as any;
    keys.handleKeyDown(event);
    wait(1000);
    keys.handleKeyUp(event);
    handler.update({ x: 0, y: 300 });
    expect(wait(1000).x).toBe(-100);
});
test("the edge goes on moving the view when something else has taken it away from the border of the map", () => {
    const { handler, wait, jump, pointer, isListening } = createView(100);
    handler.update({ x: 799, y: 300 });
    wait(1000);
    expect(wait(100)).toEqual({ x: 0, y: 0 });
    jump(-100, 0);
    expect(wait(1000).x).toBe(200);
    // A mouse that has left the page does not take back where a key has led to.
    pointer.isAway = true;
    jump(-100, 0);
    expect(wait(1000)).toEqual({ x: 0, y: 0 });
    pointer.isAway = false;
    handler.update({ x: 400, y: 300 });
    wait(1000);
    jump(-100, 0);
    expect(wait(1000)).toEqual({ x: 0, y: 0 });
    expect(isListening()).toBe(false);
});
test("a held key goes on too, and nothing is listened to when it is released at the border", () => {
    const { handler, wait, jump, isListening } = createView(100), keys = new ArrowScrollHandler(handler);
    const event = { key: "ArrowLeft", preventDefault() { }, stopPropagation() { } } as any;
    keys.handleKeyDown(event);
    wait(1000);
    jump(100, 0);
    expect(wait(1000).x).toBe(-200);
    keys.handleKeyUp(event);
    wait(100);
    expect(isListening()).toBe(false);
});
