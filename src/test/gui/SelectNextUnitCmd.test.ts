import { expect, test } from 'bun:test';
import { SelectNextUnitCmd } from '@/gui/screen/game/worldInteraction/keyboard/command/SelectNextUnitCmd';
import { EventDispatcher } from '@/util/event';

const player: any = {};
const create = (name: string, x: number): any => ({ name, owner: player, isSpawned: true, isUnit: () => true, isTechno: () => true, tile: { dx: x, dy: 0, rx: x, ry: 0 }, position: { subCell: 0 } });

test('the keys for the next and the last unit go on from the one that the player has chosen', () => {
    const units = ['a', 'b', 'c', 'd'].map(create), [a, b, c, d] = units;
    let selected: any[] = [];
    player.getOwnedObjects = () => units;
    const handler = { getSelectedUnits: () => selected, selectSingleUnit: (unit: any) => (selected = [unit]), getHash: () => selected.map(({ name }) => name).join() };
    const command = new SelectNextUnitCmd(handler, { computeCameraPanFromTile: () => ({}) }, { setPan() { } }, player, { onObjectSpawned: new EventDispatcher().asEvent() });
    const press = (isReverse = false): any => {
        command.setReverse(isReverse);
        command.execute();
        return selected[0];
    };
    expect([press(), press()]).toEqual([a, b]);
    selected = [c];
    expect([press(), press(), press()]).toEqual([d, a, b]);
    selected = [c];
    expect([press(true), press(true), press(true)]).toEqual([b, a, d]);
    b.isSpawned = false;
    selected = [a];
    expect(press()).toBe(c);
});
