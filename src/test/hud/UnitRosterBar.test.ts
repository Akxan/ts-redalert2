import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import * as THREE from "three";
import type { BatchedMesh } from "@/engine/gfx/batch/BatchedMesh";
import { UiObject } from "@/gui/UiObject";
import { ALARM_TIME, RosterBranch, type RosterKind } from "@/gui/screen/game/component/hud/roster/UnitRoster";
import { UnitRosterBar } from "@/gui/screen/game/component/hud/UnitRosterBar";
const { document, window } = globalThis;
let kinds: RosterKind[], heights: number[], clicks: string[], paints: number, bar: UnitRosterBar, board: THREE.Object3D, handlers: any;
function createKind(name: string, count = 1): RosterKind {
    const units = Array.from({ length: count }, () => ({}));
    return { name, units, rules: { uiName: "Name:" + name }, cameo: name + "icon", branch: RosterBranch.Vehicle, selected: 0, aboard: 0, idle: 0, health: 1, alarmAt: -Infinity, isHit: false };
}
let now = 0;
const showFrame = (): void => bar.onFrame(now += 1000);
const send = (type: string, index: number, others: object = {}): void =>
    handlers[type]({ button: 0, isTouch: false, shiftKey: false, intersection: { object: board.children[index] }, ...others });
const click = (index: number, others?: object): void => ["onMouseDown", "onMouseUp", "onClick"].forEach((type) => send(type, index, others));
beforeEach(() => {
    const page = { dataset: {} }, canvas = { width: 0, height: 0, getContext: (): any => ctx };
    const ctx: any = new Proxy(() => ctx, { get: (_, name) => name === "canvas" ? canvas : name === "save" ? () => void paints++ : ctx, set: () => true });
    Object.assign(globalThis, { document: { createElement: () => canvas, getElementById: () => page, documentElement: page }, window: {} });
    kinds = [createKind("MTNK", 3), createKind("HARV")];
    heights = [];
    clicks = [];
    paints = 0;
    const strings = { has: () => true, get: (key: string, ...values: unknown[]) => [key, ...values].join(" ") };
    bar = new UnitRosterBar({
        x: 8, bottom: 800, maxWidth: 448, strings, cameoImages: {} as any, cameoPalette: {} as any, cameoNameToIdMap: new Map(),
        onTileClick: ({ kind, isAdding }) => void clicks.push(kind.name + (isAdding ? "+" : "")), onHeightChange: (height) => void heights.push(height),
    });
    const [element] = bar.defineChildren() as any, container = new UiObject(new THREE.Object3D());
    handlers = element.props;
    element.ref(container);
    board = container.get3DObject()!;
    bar.setRoster({ update: () => true, get kinds() { return kinds; } } as any, { update: () => { } });
    showFrame();
});
afterEach(() => {
    Object.assign(globalThis, { document, window });
});
describe("UnitRosterBar", () => {
    test("one tile for each kind, and nothing remains of a tile that is no longer needed", () => {
        expect(board.children.map(({ userData }) => userData.tooltip)).toEqual(["Name:MTNK", "Name:HARV"]);
        kinds = [kinds[1]];
        showFrame();
        expect(board.children.map(({ userData }) => userData.tooltip)).toEqual(["Name:HARV"]);
        kinds = [];
        showFrame();
        expect(board.children).toEqual([]);
        expect(heights).toEqual([50, 0]);
    });
    test("paints a tile only when something on it is different", () => {
        const first = paints;
        showFrame();
        expect(paints).toBe(first);
        kinds[0].selected = 1;
        showFrame();
        const second = paints;
        expect(second).toBeGreaterThan(first);
        kinds[0].alarmAt = now;
        kinds[0].health = 0.9999;
        kinds[1].health = 1;
        showFrame();
        const third = paints;
        kinds[0].health = 0.9998;
        showFrame();
        expect(third).toBeGreaterThan(second);
        expect(paints).toBe(third);
    });
    test("a click counts when it begins and ends on the same tile", () => {
        click(1);
        click(0, { shiftKey: true });
        send("onMouseDown", 0);
        send("onClick", 1);
        click(0, { button: 2 });
        click(0, { button: 2, isTouch: true });
        expect(clicks).toEqual(["HARV", "MTNK+", "MTNK"]);
    });
    test("keeps the pointer away from the battlefield, but not while the menu is open", () => {
        expect([{ x: 20, y: 780 }, { x: 4, y: 805 }, { x: 200, y: 780 }, { x: 20, y: 740 }].map((point) => bar.covers(point))).toEqual([true, true, false, false]);
        bar.getUiObject().setVisible(false);
        expect(bar.covers({ x: 20, y: 780 })).toBe(false);
    });
    test("glows after a hit and then no longer", () => {
        const [alarm] = board.children[0].children as BatchedMesh[], isLit: boolean[] = [];
        kinds[0].alarmAt = now;
        for (const time of [0, ALARM_TIME / 2, ALARM_TIME]) {
            bar.onFrame(now + time);
            isLit.push(alarm.visible);
        }
        expect(isLit).toEqual([true, true, false]);
        expect(board.children[1].children[0].visible).toBe(false);
    });
    test("the tooltip ends above the highest tiles and tells only what is possible", () => {
        const getTexts = (index: number): string[] => board.children[index].userData.tooltipDetails().rows.map(({ text }: { text: string }) => text);
        expect(board.children[0].userData.tooltipDetails()).toMatchObject({ title: "Name:MTNK", bottom: 744 });
        expect([0, 1].map(getTexts)).toEqual([["TS:RosterClick", "TS:RosterDoubleClick 3"], ["TS:RosterClick"]]);
        Object.assign(kinds[1], { units: [], aboard: 2 });
        expect(getTexts(1)).toEqual(["TS:RosterAboard 2"]);
    });
});
