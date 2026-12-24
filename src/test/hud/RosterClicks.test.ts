import { beforeEach, describe, expect, test } from "bun:test";
import { UnitSelection } from "@/game/gameobject/selection/UnitSelection";
import { DOUBLE_CLICK_TIME, RosterClicks } from "@/gui/screen/game/component/hud/roster/RosterClicks";
import type { RosterKind } from "@/gui/screen/game/component/hud/roster/UnitRoster";
import { UnitSelectionHandler } from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
const player = {};
let selection: UnitSelection, handler: UnitSelectionHandler, clicks: RosterClicks;
/** Units the player can see, and those to which the camera went. */
let seen: Set<any>, views: any[], answers: number;
/** Units stand in a row, the camera looks at 0. */
function createKind(name: string, ...places: number[]): RosterKind {
    const units = places.map((x) => ({ id: selection.getHash() + x, name, x, owner: player, rules: { selectable: true }, isSpawned: true, isBuilding: () => false }));
    return { name, units } as unknown as RosterKind;
}
const getSelected = (): number[] => selection.getSelectedUnits().map((unit: any) => unit.x).sort((a, b) => a - b);
beforeEach(() => {
    selection = new UnitSelection();
    handler = new UnitSelectionHandler({}, {}, player, selection, {}, 2);
    seen = new Set();
    views = [];
    answers = 0;
    handler.onUserSelectionUpdate.subscribe(() => void answers++);
    clicks = new RosterClicks(handler, {
        getDistance: (unit, from) => Math.abs(unit.x - (from?.x ?? 0)),
        sees: (unit) => seen.has(unit),
        lookAt: (unit) => void views.push(unit.x),
    });
});
/** Clicks that are too far apart to be a double click. */
const clickSlowly = (kind: RosterKind, times: number, isAdding = false): number[][] => Array.from({ length: times }, () => {
    clicks.click(kind, isAdding, time += DOUBLE_CLICK_TIME);
    return getSelected();
});
let time = 0;
describe("clicks on the unit bar", () => {
    test("a single click selects the unit in front of the player, the next ones the others, one after the other", () => {
        const tanks = createKind("MTNK", 30, -5, 8, 12);
        expect(clickSlowly(tanks, 6)).toEqual([[-5], [8], [12], [30], [12], [8]]);
        expect(answers).toBe(6);
    });
    test("the tour starts anew when the player has selected something else meanwhile", () => {
        const tanks = createKind("MTNK", 30, -5, 8), dogs = createKind("DOG", 1);
        clickSlowly(tanks, 2);
        clickSlowly(dogs, 1);
        expect(clickSlowly(tanks, 1)).toEqual([[-5]]);
        handler.selectSingleUnit(tanks.units[2]);
        expect(clickSlowly(tanks, 1)).toEqual([[-5]]);
    });
    test("a double click selects all on the map, and more clicks do not take that back", () => {
        const tanks = createKind("MTNK", 30, -5, 8), dogs = createKind("DOG", 1);
        clicks.click(dogs, false, 0);
        for (const now of [1000, 1200, 1400, 1600]) {
            clicks.click(tanks, false, now);
        }
        expect(getSelected()).toEqual([-5, 8, 30]);
        for (let now = 1600; now < 4000; now += 100) {
            clicks.update(now);
        }
        expect(views).toEqual([]);
        clicks.click(tanks, false, 4000);
        expect(getSelected()).toEqual([-5]);
    });
    test("quick clicks on two tiles are no double click", () => {
        const tanks = createKind("MTNK", 30, -5), dogs = createKind("DOG", 1, 2);
        clicks.click(tanks, false, 1000);
        clicks.click(dogs, false, 1100);
        clicks.click(tanks, false, 1200);
        expect(getSelected()).toEqual([-5]);
    });
    test("the camera goes to a unit out of sight as soon as no double click can follow", () => {
        const tanks = createKind("MTNK", 30, 50);
        clicks.click(tanks, false, 1000);
        clicks.update(1000 + DOUBLE_CLICK_TIME - 1);
        expect(views).toEqual([]);
        clicks.update(1000 + DOUBLE_CLICK_TIME);
        clicks.update(2000);
        expect(views).toEqual([30]);
        seen.add(tanks.units[1]);
        clicks.click(tanks, false, 3000);
        clicks.update(4000);
        expect(getSelected()).toEqual([50]);
        expect(views).toEqual([30]);
    });
    test("the camera stays when the player does something else first", () => {
        const tanks = createKind("MTNK", 30);
        clicks.click(tanks, false, 1000);
        handler.deselectAll();
        clicks.update(2000);
        expect(views).toEqual([]);
    });
    test("Shift adds to the selection, one unit or all of them", () => {
        const tanks = createKind("MTNK", 30, -5, 8), dogs = createKind("DOG", 1);
        clicks.click(dogs, false, 0);
        expect(clickSlowly(tanks, 2, true)).toEqual([[-5, 1], [-5, 1, 8]]);
        clicks.click(tanks, true, time + 100);
        expect(getSelected()).toEqual([-5, 1, 8, 30]);
        expect(clickSlowly(tanks, 1, true)).toEqual([[-5, 1, 8, 30]]);
        clicks.update(time + 1000);
        expect(views).toEqual([]);
    });
    test("nothing happens when nobody can be reached", () => {
        const dogs = createKind("DOG", 1);
        expect(clicks.click(dogs, false, 0)).toBe(true);
        expect(clicks.click(createKind("MTNK"), false, 1000)).toBe(false);
        expect(getSelected()).toEqual([1]);
        clicks.update(5000);
        expect(answers).toBe(1);
    });
});
