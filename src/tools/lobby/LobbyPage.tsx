import { DEFAULT_ZOMBIES } from '@/game/horde/zombieOpts';
import React, { useState } from 'react';
import { AiDifficulty } from '@/game/gameopts/GameOpts';
import { AI_CHOICES, aiUiNames, NO_TEAM_ID, OBS_COUNTRY_NAME, OBS_COUNTRY_UI_NAME, RANDOM_COUNTRY_NAME, RANDOM_COUNTRY_UI_NAME, RANDOM_START_POS } from '@/game/gameopts/constants';
import type { Rules } from '@/game/rules/Rules';
import { PlayersPlate } from '@/gui/screen/mainMenu/lobby/component/PlayersPlate';
import { RulesPlate } from '@/gui/screen/mainMenu/lobby/component/RulesPlate';
import { LobbyType, PlayerStatus, SlotOccupation, SlotType } from '@/gui/screen/mainMenu/lobby/component/viewmodel/lobby';
import type { LobbyFormModel, PlayerSlot } from '@/gui/screen/mainMenu/lobby/component/viewmodel/lobbyForm';
import { RoomChat, toLines, type RoomMessage } from '@/gui/screen/mainMenu/room/RoomChat';
import { Words } from '@/gui/shell/parts';
import './lobbyPage.css';
interface Strings {
    get(key: string, ...args: unknown[]): string;
}
/** Start places of a map that is not there. */
const PLACES = 4;
const NAME = 'Player 1', GUEST = 'Player 2';
const VIEWS = [
    { id: LobbyType.MultiplayerHost, label: 'TS:LanHost' },
    { id: LobbyType.MultiplayerGuest, label: 'TS:LanMember' },
    { id: LobbyType.Singleplayer, label: 'GUI:SkirmishGame' },
];
const empty = (type: SlotType): PlayerSlot => ({
    type, occupation: SlotOccupation.Open, country: type === SlotType.Observer ? OBS_COUNTRY_NAME : RANDOM_COUNTRY_NAME, color: '', startPos: RANDOM_START_POS, team: NO_TEAM_ID, status: PlayerStatus.NotReady,
});
const person = (name: string, slot: Partial<PlayerSlot>): PlayerSlot => ({ ...empty(SlotType.Player), occupation: SlotOccupation.Occupied, name, ...slot });
/** The room in which players meet before a match, with the forms of the menus. Whatever is chosen in it is shown, but there is nobody at the other end. */
export const LobbyPage: React.FC<{ strings: Strings; rules: Rules }> = ({ strings, rules }) => {
    const colors = [...rules.getMultiplayerColors()].map(([name, color]) => ({ name, code: color.asHexString() })), countries = rules.getMultiplayerCountries();
    const [view, setView] = useState(LobbyType.MultiplayerHost);
    const [slots, setSlots] = useState<(PlayerSlot | undefined)[]>(() => [
        person(NAME, { country: 'French', color: colors[1]?.code ?? '', status: PlayerStatus.Host }),
        person(GUEST, { country: 'Russians', color: colors[0]?.code ?? '', startPos: 1, team: 0, status: PlayerStatus.Ready, ping: 300 }),
        empty(SlotType.Player), empty(SlotType.Player), empty(SlotType.Observer), undefined, undefined, undefined,
    ]);
    const [chosen, setChosen] = useState({
        shortGame: true, mcvRepacks: true, cratesAppear: true, superWeapons: true, buildOffAlly: true, hostTeams: false, destroyableBridges: true, multiEngineer: false, noDogEngiKills: false,
        burningTrees: true, breakableTerrain: true, conduction: true, weather: undefined as LobbyFormModel['weather'], zombies: undefined as LobbyFormModel['zombies'], gameSpeed: 6, credits: 10000, unitCount: 0,
    });
    const [said, setSaid] = useState<RoomMessage[]>(() => [{ text: strings.get('TS:LobbyJoined', GUEST) }, { from: GUEST, text: strings.get('TS:LobbyHello'), time: new Date() }]);
    const set = <T, >(name: keyof typeof chosen) => (value: T): void => setChosen((before) => ({ ...before, [name]: value }));
    const change = (seat: number, slot: Partial<PlayerSlot>): void => setSlots((before) => before.map((own, i) => (own && i === seat ? { ...own, ...slot } : own)));
    const free = <T, >(all: readonly T[], taken: (slot: PlayerSlot) => T): T[] => all.filter((one) => !slots.some((slot) => slot?.occupation === SlotOccupation.Occupied && taken(slot) === one));
    const form: LobbyFormModel = {
        strings, lobbyType: view, activeSlotIndex: view === LobbyType.MultiplayerGuest ? 1 : 0, playerSlots: slots,
        mpDialogSettings: rules.mpDialogSettings, mapTitle: strings.get('TS:TestLobby'), maxSlots: PLACES, maxTeams: 4, teamsAllowed: true, teamsRequired: false, multiEngineerCount: 3,
        countryUiNames: new Map([[RANDOM_COUNTRY_NAME, RANDOM_COUNTRY_UI_NAME], [OBS_COUNTRY_NAME, OBS_COUNTRY_UI_NAME], ...countries.map((country): [string, string] => [country.name, country.uiName])]),
        countryUiTooltips: new Map(countries.map((country: any): [string, string] => [country.name, country.uiTooltip]).filter(([, tooltip]) => tooltip)),
        availablePlayerCountries: [RANDOM_COUNTRY_NAME, OBS_COUNTRY_NAME, ...countries.map(({ name }) => name)],
        playerColors: colors, availablePlayerColors: free(colors.map(({ code }) => code), ({ color }) => color), availableStartPositions: free(Array.from({ length: PLACES }, (_, i) => i), ({ startPos }) => startPos),
        availableAiNames: new Map([...AI_CHOICES, AiDifficulty.Custom].map((difficulty) => [AiDifficulty[difficulty], aiUiNames.get(difficulty)!])),
        ...chosen,
        onCountrySelect: (country, seat) => change(seat, { country }),
        onColorSelect: (color, seat) => change(seat, { color }),
        onStartPosSelect: (startPos, seat) => change(seat, { startPos }),
        onTeamSelect: (team, seat) => change(seat, { team }),
        onSlotChange: (occupation, seat, aiDifficulty) => change(seat, {
            occupation, aiDifficulty, ping: undefined, status: PlayerStatus.NotReady, type: slots[seat]?.type === SlotType.Observer ? SlotType.Observer : occupation === SlotOccupation.Occupied && aiDifficulty !== undefined ? SlotType.Ai : SlotType.Player,
        }),
        onToggleShortGame: set('shortGame'), onToggleMcvRepacks: set('mcvRepacks'), onToggleCratesAppear: set('cratesAppear'), onToggleSuperWeapons: set('superWeapons'), onToggleBuildOffAlly: set('buildOffAlly'),
        onToggleHostTeams: set('hostTeams'), onToggleDestroyableBridges: set('destroyableBridges'), onToggleMultiEngineer: set('multiEngineer'), onToggleNoDogEngiKills: set('noDogEngiKills'),
        onToggleBurningTrees: set('burningTrees'), onToggleBreakableTerrain: set('breakableTerrain'), onToggleConduction: set('conduction'), onSelectWeather: set('weather'), onChangeZombies: set('zombies'), onToggleZombies: (isOn) => set('zombies')(isOn ? DEFAULT_ZOMBIES : undefined),
        onChangeGameSpeed: set('gameSpeed'), onChangeCredits: set('credits'), onChangeUnitCount: set('unitCount'),
    };
    return (<div className="lobby-page">
      <div className="lobby-page-work"><PlayersPlate form={form}/><RulesPlate form={form}/></div>
      <div className="lobby-page-side">
        <Words label={strings.get('GUI:Players')} tabs={VIEWS.map(({ id, label }) => ({ id: String(id), label: strings.get(label) }))} value={String(view)} onChange={(id) => setView(Number(id))}/>
        <RoomChat strings={strings} lines={toLines(said, slots.map((slot) => (slot?.name ? { name: slot.name, color: slot.color } : undefined)) as never)} maxLength={200} onSay={(text) => setSaid((before) => [...before, { from: form.activeSlotIndex ? GUEST : NAME, text, time: new Date() }])}/>
      </div>
    </div>);
};
