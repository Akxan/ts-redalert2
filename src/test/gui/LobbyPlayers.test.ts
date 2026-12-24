import { describe, expect, test } from 'bun:test';
import { StorageKey } from '@/LocalPrefs';
import { VirtualFile } from '@/data/vfs/VirtualFile';
import { AiDifficulty } from '@/game/gameopts/GameOpts';
import { NO_TEAM_ID, OBS_COUNTRY_ID, OBS_COUNTRY_NAME, RANDOM_COLOR_ID, RANDOM_COUNTRY_ID, RANDOM_START_POS } from '@/game/gameopts/constants';
import { CountrySelect } from '@/gui/component/CountrySelect';
import { PregameController } from '@/gui/screen/mainMenu/lobby/PregameController';
import { LobbyForm } from '@/gui/screen/mainMenu/lobby/component/LobbyForm';
import { LobbyType } from '@/gui/screen/mainMenu/lobby/component/viewmodel/lobby';
import { Serializer } from '@/network/gameopt/Serializer';

const settings = { alliesAllowed: true, allyChangeAllowed: true, mustAlly: false, mcvRedeploys: false, minMoney: 5000, money: 10000, minUnitCount: 1, unitCount: 10 };

async function openLobby(saved: Record<string, string> = {}): Promise<PregameController> {
    const prefs = new Map(Object.entries(saved));
    const map = { fileName: 'mp01t4.map', maxSlots: 4, official: true, gameModes: [{ mapFilter: 'standard' }], getFullMapTitle: () => 'Map (4)' };
    const mode = { id: 1, label: 'GUI:Battle', mapFilter: 'standard', mpDialogSettings: settings };
    const lobby = new PregameController(
        { get: (key: string) => key },
        {
            mpDialogSettings: settings,
            getMultiplayerCountries: () => ['Americans', 'Alliance', 'Russians'].map(name => ({ name, uiName: 'Name:' + name })),
            getMultiplayerColors: () => new Map(['#ff0000', '#00ff00', '#0000ff'].map((hex, i) => [i, { asHexString: () => hex }])),
        },
        { load: async name => VirtualFile.fromBytes(new TextEncoder().encode('[Map]\n'), name) },
        { getAll: () => [map], getByName: () => map },
        { getAll: () => [mode], getById: () => mode },
        { getItem: key => prefs.get(key), setItem: (key, value) => void prefs.set(key, value), removeItem: key => void prefs.delete(key) },
        'Player 1',
    );
    await lobby.initialize();
    return lobby;
}
/** The countries a slot of the lobby offers. */
function countriesOf(lobby: PregameController, slot: number): string[] {
    const props = lobby.createLobbyFormProps({ lobbyType: LobbyType.Singleplayer, activeSlotIndex: 0 });
    const row: any = new LobbyForm(props).renderPlayerSlot(props, props.playerSlots[slot], slot);
    return row.props.children.flat().find((child: any) => child?.type === CountrySelect).props.availableCountries;
}

describe('players of the lobby', () => {
    test('only people can watch, a match against a watching computer player is over at once', async () => {
        const lobby = await openLobby();
        expect(countriesOf(lobby, 0)).toContain(OBS_COUNTRY_NAME);
        expect(countriesOf(lobby, 1)).not.toContain(OBS_COUNTRY_NAME);
        expect(countriesOf(lobby, 1)).toContain('Russians');
    });
    test('a computer player saved as an observer comes back as an opponent', async () => {
        const watching = { difficulty: AiDifficulty.Normal, countryId: OBS_COUNTRY_ID, colorId: RANDOM_COLOR_ID, startPos: RANDOM_START_POS, teamId: NO_TEAM_ID };
        const saved = new Serializer().serializeAiOpts([undefined, watching, { ...watching, countryId: 2 }] as any);
        const lobby = await openLobby({ [StorageKey.LastBots]: saved });
        const { aiPlayers } = lobby.getGameOpts();
        expect(aiPlayers[1]).toMatchObject({ difficulty: AiDifficulty.Normal, countryId: RANDOM_COUNTRY_ID });
        expect(aiPlayers[2]).toMatchObject({ countryId: 2 });
    });
});
