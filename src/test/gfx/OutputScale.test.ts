import { afterEach, describe, expect, test } from "bun:test";
import { computeOutputScale, getOutputScale, OutputScaleWatcher, type ViewSize } from "@/engine/gfx/OutputScale";
import { CanvasMetrics } from "@/gui/CanvasMetrics";
import { EffectsQuality, getQualityProfile, type QualityTier } from "@/performance/quality/VisualQuality";
import { BoxedVar } from "@/util/BoxedVar";
const view: ViewSize = { width: 1024, height: 768 };
describe("computeOutputScale", () => {
    test("gives every game pixel at least the pixels the screen shows for it", () => {
        expect([1, 1.25, 2, 2.4, 3].map((ratio) => computeOutputScale(ratio, view, 3))).toEqual([1, 2, 2, 3, 3]);
        expect(computeOutputScale(2, { ...view, scale: 0.5 }, 3)).toBe(1);
        expect(computeOutputScale(2, { ...view, scale: 0.8 }, 3)).toBe(2);
    });
    test("does not double the picture because of a rounding error of the browser", () => {
        expect(computeOutputScale(1.0000001, view, 3)).toBe(1);
        expect(computeOutputScale(2.0151, view, 3)).toBe(2);
    });
    test("stays within the limit of the quality level and of the memory", () => {
        expect(computeOutputScale(3, view, 1)).toBe(1);
        expect(computeOutputScale(4, view, 3)).toBe(3);
        expect(computeOutputScale(2, { width: 3840, height: 2160 }, 3)).toBe(1);
        expect(computeOutputScale(3, { width: 1920, height: 1080 }, 3)).toBe(2);
    });
    test("is 1 when the browser tells nothing useful", () => {
        expect(computeOutputScale(0, view, 3)).toBe(1);
        expect(computeOutputScale(NaN, view, 3)).toBe(1);
        expect(computeOutputScale(2, { width: 0, height: 0 }, 3)).toBe(2);
    });
});
function watch(devicePixelRatio: number, tier: QualityTier = EffectsQuality.High, getView: () => ViewSize = () => view) {
    const queries: { media: string; listener?: () => void }[] = [];
    const screen = {
        devicePixelRatio,
        matchMedia(media: string) {
            const query: (typeof queries)[number] = { media };
            queries.push(query);
            return {
                addEventListener: (_type: string, listener: () => void) => (query.listener = listener),
                removeEventListener: () => (query.listener = undefined),
            };
        },
    };
    const profile = new BoxedVar(getQualityProfile(tier));
    const changes: number[] = [];
    const watcher = new OutputScaleWatcher(screen as unknown as Window, getView, profile, () => changes.push(getOutputScale()));
    watcher.init();
    const moveToScreen = (ratio: number): void => {
        screen.devicePixelRatio = ratio;
        queries.at(-1)!.listener!();
    };
    return { changes, moveToScreen, profile, queries, watcher };
}
describe("OutputScaleWatcher", () => {
    afterEach(() => watch(1));
    test("follows the window from one screen to the next", () => {
        const { changes, moveToScreen, queries, watcher } = watch(2);
        expect(getOutputScale()).toBe(2);
        expect(changes).toEqual([]);
        moveToScreen(1);
        moveToScreen(3);
        expect(changes).toEqual([1, 3]);
        expect(queries.map(({ media }) => media)).toEqual(["(resolution: 2dppx)", "(resolution: 1dppx)", "(resolution: 3dppx)"]);
        watcher.dispose();
        expect(queries.at(-1)!.listener).toBeUndefined();
        expect(getOutputScale()).toBe(1);
    });
    test("reports a quality level only if the sharpness changes with it", () => {
        const { changes, profile, watcher } = watch(2);
        profile.value = getQualityProfile(EffectsQuality.Medium);
        expect(changes).toEqual([]);
        profile.value = getQualityProfile(EffectsQuality.Low);
        profile.value = getQualityProfile(EffectsQuality.High);
        expect(changes).toEqual([1, 2]);
        watcher.dispose();
        profile.value = getQualityProfile(EffectsQuality.Minimal);
        expect(changes).toEqual([1, 2]);
    });
    test("a picture that is only shown larger or smaller keeps up as well", () => {
        const shown: ViewSize = { ...view, scale: 0.5 };
        const { changes, watcher } = watch(2, EffectsQuality.High, () => shown);
        expect(getOutputScale()).toBe(1);
        shown.scale = 1;
        watcher.check();
        watcher.check();
        expect(changes).toEqual([2]);
        watcher.dispose();
    });
    test("the pointer goes on counting in game pixels", () => {
        watch(2);
        const canvas = { width: 2048, height: 1536, clientWidth: 1024, clientHeight: 768, getBoundingClientRect: () => ({ left: 10, top: 20, width: 1024, height: 768 }) };
        const metrics = new CanvasMetrics(canvas as unknown as HTMLCanvasElement, { scrollX: 0, scrollY: 0 } as Window);
        metrics.notifyViewportChange();
        expect(metrics.toCanvasPosition(10 + 512, 20 + 100)).toEqual({ x: 512, y: 100 });
        expect(metrics).toMatchObject({ width: 1024, height: 768 });
    });
});
