import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Engine } from '@/engine/Engine';
import { LobbyForm } from '@/gui/screen/mainMenu/lobby/component/LobbyForm';
import { LobbyType } from '@/gui/screen/mainMenu/lobby/component/viewmodel/lobby';
import { PregameController } from '@/gui/screen/mainMenu/lobby/PregameController';
import { createRoomFormProps } from '@/gui/screen/mainMenu/lobby/roomForm';
import { cleanRoomOptions } from '@/network/online/gameOptions';
import type { ClientMessage } from '@/network/online/protocol';
import { Room } from '@/network/online/Room';
import { hasGameFiles, startMatch } from './headlessMatch';

const MAP = 'mp03t4.map';
const strings = { get: (key: string) => key, has: () => true };

/** What all lobbies have behind them. `storage` is what the browser keeps from one visit to the next. */
async function openLobby(storage = new Map<string, string>()): Promise<PregameController> {
    const { game: { rules } } = await startMatch(MAP);
    const modes = Engine.getMpModes(), file = { getBytes: () => new Uint8Array([1, 2, 3]), getSize: () => 3 };
    const map = { fileName: MAP, maxSlots: 4, official: true, gameModes: [modes.getById(1)], getFullMapTitle: () => 'Lake' };
    const lobby = new PregameController(strings, rules as any, { load: async () => file } as any, { getByName: () => map, getAll: () => [map] } as any, modes as any,
        { getItem: (key: string) => storage.get(key), setItem: (key: string, value: string) => void storage.set(key, value) } as any, 'one');
    await lobby.initialize();
    return lobby;
}
/** The switch as it is drawn: is it on, and can this player use it? */
function findSwitch(props: any): { checked: boolean; disabled: boolean; hint?: string } {
    const html = renderToStaticMarkup(createElement(LobbyForm, props)), [input] = html.match(/<input[^>]*name="conduction"[^>]*>/) ?? [''];
    expect(html).toContain('<span>TS:Conduction</span>');
    return { checked: input.includes('checked=""'), disabled: input.includes('disabled=""'), hint: html.slice(0, html.indexOf(input)).match(/data-r-tooltip="([^"]*)"><label>$/)?.[1] };
}

describe.skipIf(!hasGameFiles)('the switch for current in water', () => {
    test('is on in the skirmish lobby, and what the player chooses is still there the next time', async () => {
        const storage = new Map<string, string>(), lobby = await openLobby(storage);
        const form = (from = lobby) => from.createLobbyFormProps({ lobbyType: LobbyType.Singleplayer, activeSlotIndex: 0 } as any);
        expect(findSwitch(form())).toEqual({ checked: true, disabled: false, hint: 'TS:ConductionHint' });
        form().onToggleConduction(false);
        expect(findSwitch(form()).checked).toBe(false);
        expect(lobby.getSnapshot().gameOpts.conduction).toBe(false);
        const nextTime = await openLobby(storage);
        expect(findSwitch(form(nextTime)).checked).toBe(false);
        form(nextTime).onToggleConduction(true);
        expect((await openLobby(storage)).getGameOpts().conduction).toBe(true);
    }, 60_000);

    test('is up to the host in a room, direct or on a server, and everybody sees what he chose', async () => {
        const hosts = await openLobby(), guests = await openLobby();
        const fingerprint = {} as any, room = new Room('1', 'Room', { id: 'a', name: 'one', fingerprint }, cleanRoomOptions(hosts.getGameOpts()));
        room.join({ id: 'b', name: 'two', fingerprint });
        // Everything goes over the line as text.
        const send = (from: string) => (wish: ClientMessage) => room.apply(from, JSON.parse(JSON.stringify(wish)));
        const form = (id: string) => createRoomFormProps(id === 'a' ? hosts : guests, { strings, room: JSON.parse(JSON.stringify(room.describe())), memberId: id, send: send(id) } as any);
        for (const isOn of [true, false, true]) {
            if (room.gameOptions.conduction !== isOn) {
                form('a').onToggleConduction(isOn);
            }
            expect(room.gameOptions.conduction).toBe(isOn);
            expect(findSwitch(form('a'))).toMatchObject({ checked: isOn, disabled: false });
            expect(findSwitch(form('b'))).toMatchObject({ checked: isOn, disabled: true });
        }
        expect(() => form('b').onToggleConduction(false)).toThrow();
        expect(room.gameOptions.conduction).toBe(true);
    }, 60_000);
});
