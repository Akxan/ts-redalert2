import { describe, expect, test } from "bun:test";
import { ViewGlide } from "@/gui/screen/game/worldInteraction/ViewGlide";
import { CameraPan } from "@/engine/renderable/CameraPan";
/** A view that is drawn so many times per second. */
function show(rate: number) {
    const listeners = new Set<(time: number) => void>(), cameraPan = new CameraPan({ value: false } as any);
    cameraPan.setPanLimits({ x: 0, y: 0, width: 1000, height: 1000 });
    const glide = new ViewGlide({ cameraPan, rig: { focusHeight: 0 }, onBeforeCameraUpdate: { subscribe: (listener: any) => listeners.add(listener), unsubscribe: (listener: any) => listeners.delete(listener) } });
    let time = 0;
    const run = (millis: number): number[] => {
        const places: number[] = [];
        for (const end = time + millis; time < end;) {
            time += 1000 / rate;
            listeners.forEach((listener) => listener(time));
            places.push(cameraPan.getPan().x);
        }
        return places;
    };
    return { glide, cameraPan, run, isBusy: () => listeners.size > 0 };
}
describe("a view that follows the pointer on the minimap", () => {
    test("moves without steps although the places are far apart, and gets there", () => {
        const { glide, cameraPan, run, isBusy } = show(60), places: number[] = [];
        for (const x of [100, 180, 260, 340]) {
            glide.to({ x, y: 50, height: 10 });
            places.push(...run(50));
        }
        places.push(...run(800));
        const steps = places.slice(1).map((x, i) => x - places[i]);
        expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...steps)).toBeLessThan(60);
        expect(cameraPan.getPan()).toEqual({ x: 340, y: 50 });
        expect(cameraPan.takeHeight()).toBe(10);
        expect(isBusy()).toBe(false);
    });
    test("is as fast on every screen", () => {
        const [slow, fast] = [30, 144].map((rate) => {
            const { glide, run } = show(rate);
            glide.to({ x: 600, y: 0, height: 0 });
            run(1000 / rate);
            return run(100).at(-1)!;
        });
        expect(Math.abs(slow - fast)).toBeLessThan(25);
    });
    test("gives way to everything else that moves the view, and rests at the border of the map", () => {
        const { glide, cameraPan, run, isBusy } = show(60);
        glide.to({ x: 900, y: 0, height: 0 });
        run(50);
        cameraPan.setPan({ x: 5, y: 5 });
        run(200);
        expect(cameraPan.getPan()).toEqual({ x: 5, y: 5 });
        expect(isBusy()).toBe(false);
        glide.to({ x: 5000, y: 5, height: 0 });
        run(1000);
        expect(cameraPan.getPan()).toEqual({ x: 1000, y: 5 });
        expect(isBusy()).toBe(false);
    });
});
