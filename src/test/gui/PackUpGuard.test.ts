import { beforeEach, expect, test } from "bun:test";
import { UnitSelection } from "@/game/gameobject/selection/UnitSelection";
import { EventType } from "@/game/event/EventType";
import { PackUpGuard } from "@/gui/screen/game/worldInteraction/PackUpGuard";
import { UnitSelectionHandler } from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
const player = {}, other = {};
let selection: UnitSelection, handler: UnitSelectionHandler, unfold: (to: any) => void, warnings: number, changes: number, answers: number;
const create = (id: number, owner: object, rules: object = {}): any => ({ id, owner, rules: { selectable: true, ...rules }, isSpawned: true, isBuilding: () => "undeploysInto" in rules });
const createYard = (owner: object = player): any => create(1, owner, { undeploysInto: "MCV", constructionYard: true });
function setUp(mcvRepacks: boolean): void {
    selection = new UnitSelection();
    handler = new UnitSelectionHandler({}, {}, player, selection, {}, 2);
    warnings = changes = answers = 0;
    const events = { subscribe: (type: EventType, listener: any) => { expect(type).toBe(EventType.ObjectMorph); unfold = (to) => listener({ to }); return () => { }; } };
    new PackUpGuard({ events, gameOpts: { mcvRepacks } }, player, handler, () => void warnings++).init();
    handler.onUserSelectionChange.subscribe(() => void changes++);
    handler.onUserSelectionUpdate.subscribe(() => void answers++);
}
beforeEach(() => setUp(true));
test("a yard that has just unfolded is let go, other units stay selected, and nobody answers", () => {
    const yard = createYard(), tank = create(2, player);
    selection.addToSelection(yard);
    unfold(yard);
    expect(selection.getSelectedUnits()).toEqual([]);
    selection.addToSelection(tank);
    selection.addToSelection(yard);
    unfold(yard);
    expect(selection.getSelectedUnits()).toEqual([tank]);
    expect([changes, answers, warnings]).toEqual([2, 0, 0]);
});
test("yards of others, and those that nobody has selected, change nothing", () => {
    const tank = create(2, player);
    selection.addToSelection(tank);
    unfold(createYard());
    unfold(createYard(other));
    expect(selection.getSelectedUnits()).toEqual([tank]);
    expect(changes).toBe(0);
});
test("the player is told once what a click on the ground does with a selected yard", () => {
    const yard = createYard();
    for (const unit of [create(2, player), createYard(other), yard, create(3, player), yard]) {
        handler.selectSingleUnit(unit);
    }
    expect(warnings).toBe(1);
});
test("where the base has to stay there is nothing to guard", () => {
    setUp(false);
    const yard = createYard();
    handler.selectSingleUnit(yard);
    unfold(yard);
    expect(selection.getSelectedUnits()).toEqual([yard]);
    expect(warnings).toBe(0);
});
