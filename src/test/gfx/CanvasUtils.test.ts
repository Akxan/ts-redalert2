import { expect, test } from "bun:test";
import { CanvasUtils } from "@/engine/gfx/CanvasUtils";
test("a finished canvas gets its picture back when the browser has lost it", () => {
    const canvas = Object.assign(new EventTarget(), { width: 3, height: 2 }), painted: unknown[][] = [];
    const ctx = { canvas, getImageData: (...area: number[]) => ({ area }), putImageData: (...call: unknown[]) => painted.push(call) };
    CanvasUtils.keepPixels(ctx as unknown as CanvasRenderingContext2D);
    expect(painted).toEqual([]);
    canvas.dispatchEvent(new Event("contextrestored"));
    expect(painted).toEqual([[{ area: [0, 0, 3, 2] }, 0, 0]]);
});
