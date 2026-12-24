import React from 'react';
import { formatTimeDuration } from '@/util/format';
import { formatDateTime, formatLabel } from '@/language/formats';
interface Player {
    name: string;
    color: string;
}
interface ReplayDetails {
    engineVersion: string;
    durationSeconds?: number;
    gameId: string;
    gameTimestamp?: number;
    mapName?: string;
    players?: Player[];
}
interface ReplayDetailsPaneProps {
    replayDetails: ReplayDetails;
    strings: {
        get(key: string, ...args: any[]): string;
    };
}
export const ReplayDetailsPane: React.FC<ReplayDetailsPaneProps> = ({ replayDetails: { engineVersion, durationSeconds, gameId, gameTimestamp, mapName, players }, strings }) => (<div className="replay-details">
    <table>
      <tbody>
        {gameTimestamp ? (<tr>
            <td>{formatLabel(strings.get("GUI:ReplayTime"))}</td>
            <td dir="auto">
              {formatDateTime(gameTimestamp * (String(gameTimestamp).length < 13 ? 1000 : 1))}
            </td>
          </tr>) : null}
        <tr>
          <td>{formatLabel(strings.get("GUI:GameVersion"))}</td>
          <td>{engineVersion}</td>
        </tr>
        {gameId !== "0" ? (<tr>
            <td>{formatLabel(strings.get("GUI:GameID"))}</td>
            <td>{gameId}</td>
          </tr>) : null}
        {mapName !== undefined && (<tr>
            <td>{formatLabel(strings.get("GUI:Map"))}</td>
            <td>{mapName}</td>
          </tr>)}
        {players && (<tr>
            <td>{formatLabel(strings.get("GUI:Players"))}</td>
            <td>
              <div className="player-tags">
                {players.map((player) => (<span className="player-tag" key={player.name} style={{ color: player.color }}>
                    <span>{player.name}</span>
                  </span>))}
              </div>
            </td>
          </tr>)}
        {durationSeconds !== undefined && (<tr>
            <td>{formatLabel(strings.get("GUI:Duration"))}</td>
            <td>{formatTimeDuration(durationSeconds)}</td>
          </tr>)}
      </tbody>
    </table>
  </div>);
