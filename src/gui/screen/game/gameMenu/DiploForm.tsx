import React from 'react';
import { AllianceStatus } from '@/game/Alliances';
import { OBS_COUNTRY_NAME, aiUiNames } from '@/game/gameopts/constants';
import { CountryIcon } from '@/gui/component/CountryIcon';
import { Chat } from '@/gui/component/Chat';
import { RECIPIENT_ALL, RECIPIENT_TEAM } from '@/network/gservConfig';
import { PingIndicator } from '@/gui/component/PingIndicator';
import type { WeatherMode } from '@/game/weather/WeatherMode';
import { WEATHER_CHOICES } from '@/gui/weatherChoices';
interface Color {
    asHexString(): string;
}
interface Country {
    name: string;
}
interface Player {
    name: string;
    color: Color;
    country?: Country;
    isAi: boolean;
    isObserver?: boolean;
    defeated: boolean;
    aiDifficulty?: string;
    getUnitsKilled(): number;
    isCombatant(): boolean;
}
interface Alliance {
    status: AllianceStatus;
    players: {
        first: Player;
        second: Player;
    };
}
interface PlayerInfo {
    player: Player;
    alliance?: Alliance;
    allianceToggleable: boolean;
    muted: boolean;
}
interface ConInfo {
    name: string;
    status: string;
    ping?: number;
}
interface GameMode {
    label: string;
}
interface GameModes {
    getById(id: string): GameMode;
}
interface GameOptions {
    gameMode: string;
    shortGame: boolean;
    cratesAppear: boolean;
    superWeapons: boolean;
    destroyableBridges: boolean;
    multiEngineer: boolean;
    noDogEngiKills: boolean;
    burningTrees?: boolean;
    breakableTerrain?: boolean;
    conduction?: boolean;
}
interface Strings {
    get(key: string, ...args: any[]): string;
}
interface ChatHistory {
    lastComposeTarget?: {
        value: {
            type: any;
            name: string;
        };
    };
}
interface DiploFormProps {
    strings: Strings;
    playerInfos: PlayerInfo[];
    localPlayer?: Player;
    taunts?: boolean;
    singlePlayer: boolean;
    alliancesAllowed: boolean;
    gameModes: GameModes;
    gameOpts: GameOptions;
    /** Undefined in recordings from before, where every display makes its own. */
    weather?: WeatherMode;
    mapName: string;
    messages?: any[];
    chatHistory?: ChatHistory;
    conInfos?: ConInfo[];
    onToggleTaunts: (enabled: boolean) => void;
    onToggleAlliance: (player: Player, enabled: boolean) => void;
    onToggleChat: (player: Player, enabled: boolean) => void;
    onSendMessage: (message: string) => void;
    onCancelMessage: () => void;
}
const PlayerConnectionStatus = {
    Connected: 'Connected',
    Disconnected: 'Disconnected',
    Lagging: 'Lagging'
};
export const DiploForm: React.FC<DiploFormProps> = ({ strings, playerInfos, localPlayer, taunts, singlePlayer, alliancesAllowed, gameModes, gameOpts, weather, mapName, messages, chatHistory, conInfos, onToggleTaunts, onToggleAlliance, onToggleChat, onSendMessage, onCancelMessage, }) => {
    const gameTypeLabel = strings.get(gameModes.getById(gameOpts.gameMode).label);
    const settings: [
        string,
        boolean
    ][] = [
        ["GUI:ShortGame", gameOpts.shortGame],
        ["GUI:CratesAppear", gameOpts.cratesAppear],
        ["GUI:SuperWeaponsAllowed", gameOpts.superWeapons],
        ["GUI:DestroyableBridges", gameOpts.destroyableBridges],
        ["GUI:MultiEngineer", gameOpts.multiEngineer],
        ["GUI:NoDogEngiKills", gameOpts.noDogEngiKills],
        ["TS:BurningTrees", !!gameOpts.burningTrees],
        ["TS:BreakableTerrain", !!gameOpts.breakableTerrain],
        ["TS:Conduction", !!gameOpts.conduction],
    ];
    const weatherLabel = WEATHER_CHOICES.find(([mode]) => mode === weather)?.[1];
    const localPlayerPing = conInfos?.find((info) => info.name === localPlayer?.name)?.ping;
    return (<div className={singlePlayer ? "diplo-form diplo-form-sp" : "diplo-form"}>
      <div className="players">
        <table>
          <thead>
            <tr>
              <th className="player-country"></th>
              <th className="player-ping"></th>
              <th className="player-name">{strings.get("GUI:Player")}</th>
              <th>{strings.get("GUI:Allies")}</th>
              {!singlePlayer && <th>{strings.get("GUI:Chat")}</th>}
              <th>{strings.get("GUI:Kills")}</th>
            </tr>
          </thead>
          <tbody>
            {localPlayer && (<tr className={localPlayer.defeated ? "player-defeated" : undefined} style={{
                color: localPlayer.defeated
                    ? "grey"
                    : localPlayer.color.asHexString(),
            }}>
                <td className="player-country">
                  <CountryIcon country={localPlayer.country
                ? localPlayer.country.name
                : OBS_COUNTRY_NAME}/>
                </td>
                <td className="player-ping">
                  {localPlayerPing !== undefined && (<PingIndicator ping={localPlayerPing} strings={strings}/>)}
                </td>
                <td className="player-name"><span className="player-tag"><span>{localPlayer.name}</span></span></td>
                <td></td>
                {!singlePlayer && <td></td>}
                <td>
                  {!localPlayer.isObserver || localPlayer.defeated
                ? localPlayer.getUnitsKilled()
                : undefined}
                </td>
              </tr>)}
            {playerInfos.map((playerInfo, index) => {
            const conInfo = conInfos?.find((info) => info.name === playerInfo.player.name);
            const ping = conInfo?.status === PlayerConnectionStatus.Connected
                ? conInfo.ping
                : undefined;
            return (<tr key={index} className={playerInfo.player.defeated ? "player-defeated" : undefined} style={{
                    color: playerInfo.player.defeated
                        ? "grey"
                        : playerInfo.player.color.asHexString(),
                }}>
                  <td className="player-country">
                    <CountryIcon country={playerInfo.player.country
                    ? playerInfo.player.country.name
                    : OBS_COUNTRY_NAME}/>
                  </td>
                  <td className="player-ping">
                    {ping !== undefined && (<PingIndicator ping={ping} strings={strings}/>)}
                  </td>
                  <td className="player-name">
                    <span className="player-tag"><span>
                      {playerInfo.player.isAi
                    ? strings.get(aiUiNames.get(playerInfo.player.aiDifficulty as any) || '')
                    : playerInfo.player.name}
                    </span></span>
                  </td>
                  <td>
                    {(!localPlayer?.isObserver || localPlayer.defeated) && (<input type="checkbox" name="alliance" className={playerInfo.alliance?.status === AllianceStatus.Requested
                        ? playerInfo.alliance.players.first === localPlayer
                            ? "semi-checked-left"
                            : "semi-checked-right"
                        : undefined} disabled={!alliancesAllowed ||
                        !playerInfo.allianceToggleable ||
                        !playerInfo.player.isCombatant()} checked={playerInfo.alliance?.status === AllianceStatus.Formed} onChange={() => onToggleAlliance(playerInfo.player, !(playerInfo.alliance?.status === AllianceStatus.Formed ||
                        (playerInfo.alliance?.status === AllianceStatus.Requested &&
                            playerInfo.alliance.players.first === localPlayer)))}/>)}
                  </td>
                  {!singlePlayer && (<td>
                      {!playerInfo.player.isAi && (<input type="checkbox" name="mute" checked={!playerInfo.muted} onChange={(e) => onToggleChat(playerInfo.player, e.target.checked)}/>)}
                    </td>)}
                  <td>
                    {!playerInfo.player.isObserver || playerInfo.player.defeated
                    ? playerInfo.player.getUnitsKilled()
                    : undefined}
                  </td>
                </tr>);
        })}
          </tbody>
        </table>
      </div>
      <div className="diplo-form-footer">
        <div className="game-settings fc-card">
          <div className="fc-heading">{strings.get("TXT_MAP", mapName)}</div>
          <div className="game-setting-list">
            <div className="game-setting game-setting-mode">{strings.get("GUI:GameType")}<b>{gameTypeLabel}</b></div>
            {weatherLabel && (<div className="game-setting game-setting-mode">{strings.get("TS:GfxWeather")}<b>{strings.get(weatherLabel)}</b></div>)}
            {settings.map(([label, enabled]) => (<div key={label} className={enabled ? "game-setting game-setting-on" : "game-setting"}>
              {strings.get(label)}<b>{strings.get(enabled ? "TXT_ON" : "TXT_OFF")}</b>
            </div>))}
          </div>
        </div>
        {!singlePlayer && (<div className="taunts-toggle" data-r-tooltip={strings.get("STT:TauntsOn")}>
            <label>
              <input type="checkbox" name="taunts" checked={!!taunts} disabled={taunts === undefined} onChange={(e) => onToggleTaunts(e.target.checked)}/>
              {" "}
              <span>{strings.get("GUI:TauntsOn")}</span>
            </label>
          </div>)}
        {!singlePlayer && messages && chatHistory && localPlayer && (<div className="chat">
            <Chat localUsername={localPlayer.name} messages={messages} chatHistory={chatHistory} channels={[RECIPIENT_ALL, RECIPIENT_TEAM]} strings={strings} userColors={new Map([localPlayer, ...playerInfos.map((info) => info.player)].map((player) => [
                player.name,
                player.color.asHexString(),
            ]))} onSendMessage={onSendMessage} onCancelMessage={onCancelMessage}/>
          </div>)}
      </div>
    </div>);
};
