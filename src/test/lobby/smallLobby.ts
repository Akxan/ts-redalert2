import { PregameController, type PregameLobbyFormOptions } from '@/gui/screen/mainMenu/lobby/PregameController';
import { LobbyType } from '@/gui/screen/mainMenu/lobby/component/viewmodel/lobby';
import type { LobbyFormModel } from '@/gui/screen/mainMenu/lobby/component/viewmodel/lobbyForm';
export const COUNTRIES = ['Americans', 'Alliance', 'French', 'Germans', 'British', 'Africans', 'Arabs', 'Confederation', 'Russians'];
const COLORS = { Gold: '#e0d020', DarkRed: '#f01010', DarkBlue: '#2060d0', DarkGreen: '#30d020', Orange: '#f09010', DarkSky: '#30d0e0', Purple: '#9020c0', Magenta: '#f090e0' };
/** The key itself, with what is put into it. */
export const strings = { get: (key: string, ...values: unknown[]): string => [key, ...values].join('|') };
export const smallRules = {
    getMultiplayerCountries: () => COUNTRIES.map((name) => ({ name, uiName: `Name:${name}`, uiTooltip: `STT:${name}` })),
    getMultiplayerColors: () => new Map(Object.entries(COLORS).map(([name, code]) => [name, { asHexString: () => code }])),
    mpDialogSettings: { minMoney: 5000, maxMoney: 10000, money: 10000, moneyIncrement: 100, minUnitCount: 0, maxUnitCount: 10, unitCount: 0, gameSpeed: 6 },
    general: {},
};
const FREE = { alliesAllowed: true, allyChangeAllowed: true, mustAlly: false, mcvRedeploys: true };
export const smallModes = [{ id: 1, label: 'GUI:Battle', mapFilter: 'standard' }, { id: 2, label: 'GUI:FreeForAll', mapFilter: 'standard' }, { id: 3, label: 'GUI:TeamGame', mapFilter: 'teamgame' }];
const settings: Record<number, object> = { 1: FREE, 2: { ...FREE, alliesAllowed: false }, 3: { ...FREE, mustAlly: true } };
export const gameModes = { getAll: () => smallModes.map(withSettings), getById: (id: number) => withSettings(smallModes.find((mode) => mode.id === id)!) };
function withSettings<T extends { id: number }>(mode: T): T & { mpDialogSettings: any } {
    return { ...mode, mpDialogSettings: settings[mode.id] };
}
export const smallMap = (fileName: string, maxSlots: number, modes = [1, 2, 3], official = true) => ({
    fileName, maxSlots, official, uiName: `Map:${fileName}`, gameModes: modes.map((id) => ({ id })), getFullMapTitle: () => `Map ${fileName} (2${maxSlots > 2 ? `-${maxSlots}` : ''})`,
});
export const listOf = (maps: ReturnType<typeof smallMap>[]) => ({ getAll: () => maps, getByName: (name: string) => maps.find(({ fileName }) => fileName === name) });
export const smallFile = (name: string): any => ({ filename: name, getSize: () => 5, readAsString: () => name, getBytes: () => new Uint8Array([1, 2, 3, 4, 5]) });
/** Prefs in memory. */
export const smallPrefs = (saved = new Map<string, string>()) => ({ saved, getItem: (key: string) => saved.get(key), setItem: (key: string, value: string) => void saved.set(key, value), removeItem: (key: string) => void saved.delete(key) });
/** A lobby with a map of eight places, the player and one computer. */
export async function openLobby(maxSlots = 8, options: Partial<PregameLobbyFormOptions> = {}): Promise<{ pregame: PregameController; form(): LobbyFormModel }> {
    const pregame = new PregameController(strings, smallRules, { load: async (name) => smallFile(name) }, listOf([smallMap('a.map', maxSlots)]) as never, gameModes as never, smallPrefs() as never, 'Player 1');
    await pregame.initialize();
    return { pregame, form: () => pregame.createLobbyFormProps({ lobbyType: LobbyType.Singleplayer, activeSlotIndex: 0, ...options }) };
}
