import { expect, test } from "bun:test";
import { ViewRig } from "@/engine/view3d/camera/ViewRig";
import { MapScrollHandler } from "@/gui/screen/game/worldInteraction/MapScrollHandler";
import { EventDispatcher } from "@/util/event";
/** @returns How far the view got while the pointer rested at a place for a second. */
function scroll(pointer: { x: number; y: number }, rig?: ViewRig): { x: number; y: number } {
    let pan = { x: 0, y: 0 };
    const frames = new EventDispatcher<unknown, number>();
    const cameraPan = { getPan: () => pan, setPan: (next: typeof pan) => (pan = next), getPanLimits: () => ({ x: -5000, y: -5000, width: 10000, height: 10000 }) };
    const worldScene = { cameraZoom: { getZoom: () => 1 }, onBeforeCameraUpdate: frames.asEvent(), ...(rig && { rig }) };
    const handler = new MapScrollHandler({ getSize: () => ({ width: 800, height: 600 }) }, cameraPan, { setPointerType: () => { } }, { value: 5 }, worldScene);
    handler.update(pointer);
    for (let time = 0; time <= 1000; time += 16) {
        frames.dispatch(undefined, time);
    }
    return pan;
}
for (const [name, rig] of [["flat view", undefined], ["view that can be turned", new ViewRig()]] as const) {
    test(`${name}: the pointer in the middle leaves the view alone, at the edge it moves it`, () => {
        expect(scroll({ x: 400, y: 300 }, rig)).toEqual({ x: 0, y: 0 });
        const way = scroll({ x: 799, y: 300 }, rig);
        expect(way.x).toBeGreaterThan(100);
        expect(Math.abs(way.y)).toBeLessThan(1);
    });
}
