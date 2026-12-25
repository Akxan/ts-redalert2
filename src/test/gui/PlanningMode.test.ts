import { expect, test } from 'bun:test';
import { UnitSelection } from '@/game/gameobject/selection/UnitSelection';
import { ObjectType } from '@/engine/type/ObjectType';
import { PlanningMode } from '@/gui/screen/game/worldInteraction/PlanningMode';

function createMode(count: number) {
    const units: any[] = Array.from({ length: count }, (_, id) => ({ id, name: `tank ${id}`, isSpawned: true, rules: { selectable: true }, unitOrderTrait: {}, isUnit: () => true, isBuilding: () => false, isAircraft: () => false }));
    const selection = new UnitSelection(), event = { subscribe() { }, unsubscribe() { } }, scene = { add() { }, remove() { }, camera: {} };
    const player = { getOwnedObjectsByType: (type: ObjectType) => type === ObjectType.Vehicle ? units : [] };
    const mode = new PlanningMode(player, { addUiFeedbackMessage() { } }, { play() { } }, { get: (key: string) => key }, scene, selection, { getSelectedUnits: () => selection.getSelectedUnits(), deselectAll() { } }, { onFrame: event }, {}, 10);
    // These drive one way together.
    const sendTogether = (...group: any[]) => {
        const path = { units: group, waypoints: [{ target: { equals: () => false }, terminal: false }] };
        group.forEach((unit) => unit.unitOrderTrait.waypointPath = path);
    };
    return { units, selection, mode, sendTogether, names: () => selection.getSelectedUnits().map(({ id }: any) => id) };
}

test('planning marks all the units that will get the orders, already when it begins', () => {
    const { units, selection, mode, sendTogether, names } = createMode(4);
    sendTogether(units[0], units[1], units[2]);
    selection.addToSelection(units[0]);
    mode.enter();
    mode.updateSelection(selection.getSelectedUnits());
    expect(names()).toEqual([0, 1, 2]);
    mode.pushOrder(0, {}, false);
    expect([...mode.exit()[0].units].map(({ id }: any) => id)).toEqual(names());
});

test('units without a common way stay alone, and what sits in a vehicle is not marked', () => {
    const { units, selection, mode, sendTogether } = createMode(4);
    sendTogether(units[0], units[1]);
    units[1].isSpawned = false;
    selection.addToSelection(units[0]);
    selection.addToSelection(units[3]);
    mode.enter();
    mode.updateSelection(selection.getSelectedUnits());
    expect(units.map((unit) => selection.isSelected(unit))).toEqual([true, false, false, true]);
});
