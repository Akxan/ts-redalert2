import { describe, expect, test } from 'bun:test';
import { CameraPan } from '@/engine/renderable/CameraPan';
import { IsoCoords } from '@/engine/IsoCoords';
import { EventType } from '@/game/event/EventType';
import { QueueStatus, QueueType } from '@/game/player/production/ProductionQueue';
import { ObjectType } from '@/engine/type/ObjectType';
import { FactoryType } from '@/game/rules/TechnoRules';
import { CombatantSidebarModel } from '@/gui/screen/game/component/hud/viewmodel/CombatantSidebarModel';
import { SidebarCategory, SidebarModel } from '@/gui/screen/game/component/hud/viewmodel/SidebarModel';
import { ObserverUi } from '@/gui/screen/game/ObserverUi';
import { KeyCommandType } from '@/gui/screen/game/worldInteraction/keyboard/KeyCommandType';
import { BoxedVar } from '@/util/BoxedVar';
import { EventDispatcher } from '@/util/event';

IsoCoords.init({ x: 0, y: 0 });
const TANK = { name: 'MTNK', type: ObjectType.Vehicle, cost: 700, prerequisite: [], techLevel: 2 }, QUEUE = { type: QueueType.Vehicles, status: QueueStatus.Idle, maxSize: 30, currentSize: 0, find: () => [], getFirst: () => undefined };
function createPlayer(name: string, x: number) {
    const queues = new EventDispatcher<any, any>(), offers = [TANK];
    return {
        name, credits: 1000, buildings: new Set(), powerTrait: { power: 300, drain: 100 }, getOwnedObjectsByType: () => [], offers, queues,
        production: {
            onQueueUpdate: queues.asEvent(), getAvailableObjects: () => offers, getQueueTypeForObject: () => QUEUE.type, getQueueForObject: () => QUEUE, getFactoryTypeForQueueType: () => FactoryType.UnitType,
            hasVeteranType: () => false, getPrimaryFactory: () => ({ centerTile: { rx: x, ry: x } }),
        },
    };
}
/** A recording of two players, and the keys that whoever watches it can press. */
function setup() {
    const [red, blue] = [createPlayer('red', 10), createPlayer('blue', 60)], spawned = new EventDispatcher<any, any>(), removed = new EventDispatcher<any, any>(), frames = new EventDispatcher<any, any>();
    const listeners = new Set<(event: any) => void>(), commands = new Map<KeyCommandType, any>(), shrouds: unknown[] = [], shown: { player: any; sidebarModel: any }[] = [];
    const game = {
        map: { tiles: { getByMapCoords: () => ({ z: 0 }) } }, art: { getObject: () => ({ cameo: 'mtnkicon' }) }, rules: { general: { padAircraft: [], baseUnit: [] } },
        getWorld: () => ({ onObjectSpawned: spawned, onObjectRemoved: removed }), getCombatants: () => [red, blue], mapShroudTrait: { getPlayerShroud: ({ name }: any) => `what ${name} knows` },
        events: {
            subscribe(type: EventType, listener: (event: any) => void) {
                const own = (event: any) => event.type === type && listener(event);
                listeners.add(own);
                return () => listeners.delete(own);
            },
        },
    };
    const interaction: any = { init() { }, dispose() { }, unitSelectionHandler: {}, setShroud: (shroud: unknown) => shrouds.push(shroud), registerKeyCommand: (type: KeyCommandType, command: any) => (commands.set(type, command), interaction) };
    const cameraPan = new CameraPan(new BoxedVar(true)), hud = { onSidebarTabClick: new EventDispatcher() }, first = new SidebarModel(game);
    const ui = new ObserverUi(game, undefined, first, undefined, { onFrame: frames }, { cameraPan }, { play() { } }, { create: () => interaction }, {}, {}, {}, {}, {});
    ui.onPlayerChange.subscribe((change) => shown.push(change));
    ui.init(hud);
    const press = (type: KeyCommandType) => { const command = commands.get(type); typeof command === 'function' ? command() : command.execute(); };
    const last = () => shown[shown.length - 1];
    return { ui, red, blue, press, last, shrouds, cameraPan, frames, spawned, tell: (event: any) => listeners.forEach((listener) => listener(event)), listeners };
}

describe('whoever watches a recording', () => {
    test('sees with the number keys what one of the players has before him, and with the same key everything again', () => {
        const { press, last, shrouds, red, blue } = setup();
        press(KeyCommandType.TeamSelect_2);
        expect(last().player).toBe(blue);
        const { sidebarModel } = last();
        expect(sidebarModel).toBeInstanceOf(CombatantSidebarModel);
        expect([sidebarModel.credits, sidebarModel.powerGenerated, sidebarModel.powerDrained]).toEqual([1000, 300, 100]);
        expect(sidebarModel.tabs[SidebarCategory.Vehicles].items.map(({ cameo }: any) => cameo)).toEqual(['mtnkicon']);
        press(KeyCommandType.TeamSelect_1);
        expect(last().player).toBe(red);
        press(KeyCommandType.UnitTab);
        expect(last().sidebarModel.activeTabId).toBe(SidebarCategory.Vehicles);
        press(KeyCommandType.TeamSelect_9);
        expect(last().player).toBeUndefined();
        expect(last().sidebarModel).not.toBeInstanceOf(CombatantSidebarModel);
        expect(shrouds).toEqual(['what blue knows', 'what red knows', undefined]);
    });

    test('sees what that player builds and has', () => {
        const { ui, press, last, blue, spawned, frames, tell, listeners } = setup();
        press(KeyCommandType.TeamSelect_2);
        const { sidebarModel } = last(), tab = sidebarModel.tabs[SidebarCategory.Vehicles];
        blue.offers.push({ ...TANK, name: 'FV' });
        spawned.dispatch(undefined, { owner: blue });
        frames.dispatch(undefined, 0);
        expect(tab.items).toHaveLength(2);
        tell({ type: EventType.PowerChange, target: blue, power: 50, drain: 80 });
        expect([sidebarModel.powerGenerated, sidebarModel.powerDrained]).toEqual([50, 80]);
        tab.needsUpdate = false;
        blue.queues.dispatch(undefined, QUEUE);
        expect(tab.needsUpdate).toBe(true);
        ui.dispose();
        tab.needsUpdate = false;
        blue.queues.dispatch(undefined, QUEUE);
        expect([tab.needsUpdate, listeners.size]).toEqual([false, 0]);
    });

    test('can keep places of the map and go back to them', () => {
        const { press, cameraPan } = setup(), at = () => [cameraPan.getPan().x, cameraPan.getPan().y];
        cameraPan.setPan({ x: 40, y: 50 });
        press(KeyCommandType.SetView1);
        cameraPan.setPan({ x: 0, y: 0 });
        press(KeyCommandType.View1);
        expect(at()).toEqual([40, 50]);
        press(KeyCommandType.CenterBase);
        expect(at()).toEqual([40, 50]);
        press(KeyCommandType.TeamSelect_1);
        press(KeyCommandType.CenterBase);
        expect(at()).not.toEqual([40, 50]);
    });
});
