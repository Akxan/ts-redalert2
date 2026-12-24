import { afterEach, expect, test } from "bun:test";
import { LobbyType } from "@/gui/screen/mainMenu/lobby/component/viewmodel/lobby";

const { document, window } = globalThis;
globalThis.window ??= {} as typeof window;
const { MapPreviewRenderer } = await import("@/gui/screen/mainMenu/lobby/MapPreviewRenderer");
afterEach(() => {
    Object.assign(globalThis, { document, window });
});
/** Any element of the page. As a canvas it notes down which pixels are put on it. */
class FakeElement extends EventTarget {
    readonly style = {};
    readonly children: FakeElement[] = [];
    readonly painted: unknown[][] = [];
    width = 0;
    height = 0;
    readonly context = {
        canvas: this, scale: () => { }, drawImage: () => { }, createImageData: (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) }),
        getImageData: (...area: number[]) => ({ area }), putImageData: (...call: unknown[]) => void this.painted.push(call),
    };
    getContext(): object {
        return this.context;
    }
    setAttribute(): void { }
    appendChild(child: FakeElement): void {
        this.children.push(child);
    }
}
test("the finished preview of a map gets its picture back when the browser has lost it", () => {
    globalThis.document = { createElement: () => new FakeElement() } as unknown as Document;
    const map = {
        decodePreviewImage: () => ({ data: new Uint8Array(3 * 2 * 3), width: 3, height: 2 }),
        fullSize: { width: 50, height: 50 }, localSize: { x: 2, y: 2, width: 46, height: 46 }, startingLocations: [],
    };
    const preview = new MapPreviewRenderer({ get: (key: string) => key }).render(map, LobbyType.Singleplayer, { width: 300, height: 200 })!;
    const [canvas] = (preview.getHtmlContainer()!.getElement() as unknown as FakeElement).children;
    // The small picture of the file, four times as large.
    expect([canvas.width, canvas.height]).toEqual([12, 8]);
    expect(canvas.painted).toEqual([]);
    for (let times = 1; times < 3; times++) {
        canvas.dispatchEvent(new Event("contextrestored"));
        expect(canvas.painted).toEqual(Array(times).fill([{ area: [0, 0, 12, 8] }, 0, 0]));
    }
});
