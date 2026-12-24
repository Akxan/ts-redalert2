import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import atlas from "@/gui/screen/game/component/hud/icons/iconAtlas.json";
import { fitCaption, type CaptionMeasure } from "@/gui/screen/game/component/hud/icons/IconCaption";
import { findSidebarIcon, SidebarIcons } from "@/gui/screen/game/component/hud/icons/SidebarIcons";
import { GraphicsOptions } from "@/gui/screen/options/GraphicsOptions";
import { BoxedVar } from "@/util/BoxedVar";
const nameOf = (cameo: string): string | undefined => {
    const icon = findSidebarIcon(cameo);
    return icon && atlas.names[icon.index];
};
describe("findSidebarIcon", () => {
    test("knows the names of the game, whatever their ending", () => {
        expect(nameOf("mtnkicon")).toBe("mtnk");
        expect(nameOf("MTNKICON")).toBe("mtnk");
        expect(findSidebarIcon("mtnkicon")!.veteran).toBe(false);
    });
    test("shows veterans with the picture of the unit", () => {
        expect(findSidebarIcon("mtnkuico")).toEqual({ index: atlas.names.indexOf("mtnk"), veteran: true });
    });
    test("leaves everything else to the game", () => {
        for (const cameo of ["xxicon", "", "icon", "mymodtankicon"]) {
            expect(findSidebarIcon(cameo)).toBeUndefined();
        }
    });
});
describe("SidebarIcons", () => {
    const { fetch, createImageBitmap, document } = globalThis;
    const originalError = console.error;
    let requests: string[];
    let reported: number;
    let isOnline: boolean;
    const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
    beforeEach(() => {
        requests = [];
        reported = 0;
        isOnline = true;
        Object.assign(globalThis, {
            fetch: async (url: string) => {
                requests.push(url);
                return { ok: isOnline, status: isOnline ? 200 : 404, statusText: "", blob: async () => ({}) };
            },
            createImageBitmap: async (_blob: unknown, options: ImageBitmapOptions) => ({ width: options.resizeWidth, height: options.resizeHeight, close() { } }),
            document: {},
        });
        console.error = () => reported++;
    });
    afterEach(() => {
        Object.assign(globalThis, { fetch, createImageBitmap, document });
        console.error = originalError;
    });
    test("answers only when the pictures are there, so nobody sees an empty icon", async () => {
        const icons = new SidebarIcons();
        icons.configure(undefined, false);
        const { revision } = icons;
        expect(icons.find("mtnkicon")).toBeUndefined();
        await settle();
        expect(icons.revision).not.toBe(revision);
        expect(icons.find("mtnkicon")).toBeDefined();
        expect(icons.find("xxicon")).toBeUndefined();
        icons.configure(undefined, false);
        expect(requests.length).toBe(1);
    });
    test("obeys the option at once and loads nothing before it is switched on", async () => {
        const option = new BoxedVar(false);
        const icons = new SidebarIcons();
        icons.configure(option, false);
        await settle();
        expect(requests.length).toBe(0);
        option.value = true;
        await settle();
        expect(icons.find("mtnkicon")).toBeDefined();
        const { revision } = icons;
        option.value = false;
        expect(icons.revision).not.toBe(revision);
        expect(icons.find("mtnkicon")).toBeUndefined();
        expect(icons.enabled).toBe(false);
    });
    test("does not listen to the option of a match that is over", async () => {
        const [first, second] = [new BoxedVar(true), new BoxedVar(true)];
        const icons = new SidebarIcons();
        icons.configure(first, false);
        icons.configure(second, false);
        await settle();
        first.value = false;
        expect(icons.find("mtnkicon")).toBeDefined();
    });
    test("a mod keeps its own icons", async () => {
        const icons = new SidebarIcons();
        icons.configure(undefined, true);
        await settle();
        expect(icons.enabled).toBe(false);
        expect(requests.length).toBe(0);
        icons.configure(undefined, false);
        await settle();
        expect(icons.find("mtnkicon")).toBeDefined();
    });
    test("stays with the icons of the game when loading fails, and tries again in the next match", async () => {
        const icons = new SidebarIcons();
        isOnline = false;
        icons.configure(undefined, false);
        await settle();
        expect(reported).toBe(1);
        expect(icons.find("mtnkicon")).toBeUndefined();
        isOnline = true;
        icons.configure(undefined, false);
        await settle();
        expect(icons.find("mtnkicon")).toBeDefined();
    });
    test("cuts the picture out of the atlas without its neighbours", async () => {
        const icons = new SidebarIcons();
        icons.configure(undefined, false);
        await settle();
        const drawn: number[][] = [];
        const ctx = { drawImage: (_sheet: unknown, ...area: number[]) => drawn.push(area) } as unknown as CanvasRenderingContext2D;
        icons.draw(ctx, { index: 0, veteran: false }, 60, 48);
        icons.draw(ctx, { index: atlas.columns + 1, veteran: false }, 60, 48);
        // The sheet has the size of the screen, here 60 x 48 points for each icon and one point around it.
        expect(drawn).toEqual([[1, 1, 60, 48, 0, 0, 60, 48], [63, 51, 60, 48, 0, 0, 60, 48]]);
    });
});
describe("the option", () => {
    test("is on for new players and for settings from the time before it", () => {
        expect(new GraphicsOptions().hdIcons.value).toBe(true);
        expect(new GraphicsOptions().unserialize("1,1,1024x768,0,0,0,1,1").hdIcons.value).toBe(true);
    });
    test("is saved", () => {
        const options = new GraphicsOptions();
        options.hdIcons.value = false;
        expect(new GraphicsOptions().unserialize(options.serialize()).hdIcons.value).toBe(false);
    });
});
describe("fitCaption", () => {
    /** Chinese characters are as wide as the lettering is high, Latin ones half of it. */
    const measure: CaptionMeasure = (text, size) => [...text].reduce((width, char) => width + (char.charCodeAt(0) > 255 ? size : size / 2), 0);
    const fit = (name: string) => fitCaption(measure, name, 56);
    test("short names get one line in the usual size", () => {
        expect(fit("海豚")).toEqual({ lines: ["海豚"], size: 10.5 });
        expect(fit("  IFV ")).toEqual({ lines: ["IFV"], size: 10.5 });
    });
    test("longer ones get smaller before they are broken", () => {
        const { lines, size } = fit("盟军机动基地车");
        expect(lines).toEqual(["盟军机动基地车"]);
        expect(size).toBeLessThan(10.5);
    });
    test("two lines are broken between words where the longer one gets shortest", () => {
        expect(fit("Weather Control Device").lines).toEqual(["Weather", "Control Device"]);
        expect(fit("Soviet Tesla Reactor").lines).toEqual(["Soviet Tesla", "Reactor"]);
        expect(fit("多功能步兵战斗车").lines.join("")).toBe("多功能步兵战斗车");
    });
    test("only what is still too long gets shortened", () => {
        const { lines, size } = fit("Donaudampfschifffahrtsgesellschaft");
        expect(lines.length).toBe(1);
        expect(lines[0]).toMatch(/^Donau.*…$/);
        expect(measure(lines[0], size)).toBeLessThanOrEqual(56 / 0.84);
    });
    test("every line fits, whatever the name", () => {
        const names = ["", "A", "Allied Mobile Construction Vehicle", "超时空采矿车超时空采矿车超时空采矿车", "Aegis Cruiser", "Терминатор Терминатор"];
        for (const name of names) {
            const { lines, size } = fit(name);
            expect(lines.length).toBeLessThanOrEqual(2);
            for (const line of lines) {
                expect(measure(line, size)).toBeLessThanOrEqual(56 / 0.84 + 1e-9);
            }
        }
    });
});
