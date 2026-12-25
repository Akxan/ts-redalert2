import React, { useReducer } from 'react';
import classNames from 'classnames';
import { OBS_COUNTRY_NAME } from '@/game/gameopts/constants';
import { getPingQuality, PingQuality } from '@/gui/component/pingQuality';
import { Cell, Icon, Lamp, NationFlag, Plate, Row, StatBar, Table } from '@/gui/shell/parts';
import { nationOfCountry, nations } from '@/gui/shell/world';
import type { ConnectionInfo } from './describeConnections';
import { describePlayers, type Alliance, type DiploPlayer, type DiploRow } from './diploRows';
import type { DiploNeeds, DiploParams } from './DiploScreen';
import { useBeat } from './useBeat';
interface MatchPlayersProps {
    needs: DiploNeeds;
    params: DiploParams;
}
/** What the lamp says about an alliance, and what pressing it does. */
const ALLIANCES: Record<Alliance, { word: string; hint: string }> = {
    none: { word: 'TS:MatchAlly', hint: 'TS:MatchAllyHint' },
    asked: { word: 'TS:MatchAsked', hint: 'TS:MatchAskedHint' },
    offered: { word: 'TS:MatchOffered', hint: 'TS:MatchOfferedHint' },
    formed: { word: 'TS:MatchAlly', hint: 'TS:MatchAlliedHint' },
};
const QUALITY: Record<PingQuality, string> = { [PingQuality.Good]: 'good', [PingQuality.Average]: 'fair', [PingQuality.Bad]: 'bad' };
/** A line longer than this fills its little ruler. */
const LONGEST_LINE = 400;
/** The players of the match, one row each: the flag, how one stands to them, whether they are heard, their line and what they have destroyed. */
export const MatchPlayers: React.FC<MatchPlayersProps> = ({ needs: { strings, mutedPlayers }, params }) => {
    const { game, localPlayer, isSinglePlayer, matchSession, onToggleAlliance } = params, [, redraw] = useReducer((count: number) => count + 1, 0);
    useBeat();
    const rows = describePlayers({ game, localPlayer, isSinglePlayer, matchSession, mutedPlayers });
    const most = Math.max(...rows.map(({ kills }) => kills ?? 0)), hasAllies = rows.some(({ alliance }) => alliance), hasChat = !isSinglePlayer && !!localPlayer, hasLines = !!matchSession;
    const nameOf = ({ name: { text, key } }: DiploRow): string => text ?? strings.get(key!);
    const hear = ({ name }: DiploPlayer, isHeard: boolean): void => {
        if (isHeard) {
            mutedPlayers.delete(name);
        }
        else {
            mutedPlayers.add(name);
        }
        redraw();
    };
    const columns = ['minmax(0, 1.4fr)', 'var(--land, 9.6rem)', ...(hasAllies ? ['8.6rem'] : []), ...(hasChat ? ['3.4rem'] : []), ...(hasLines ? ['5.6rem'] : []), 'minmax(4.4rem, .7fr)'];
    const head = ['GUI:Player', 'GUI:Country', ...(hasAllies ? ['GUI:Allies'] : []), ...(hasChat ? ['GUI:Chat'] : []), ...(hasLines ? ['TS:MatchDelay'] : []), 'GUI:Kills'];
    const own = nationOfCountry(localPlayer?.country?.name), side = own && nations[own].side === 'soviet' ? 'var(--red)' : 'var(--blue)';
    return (<Plate className={classNames('match-players', { full: hasChat && hasLines })} style={{ '--side': side } as React.CSSProperties}>
      <Table lines folds label={strings.get('GUI:Players')} head={head.map((key) => strings.get(key))} columns={columns.join(' ')}>
        {rows.map((row, i) => {
            const { player, isOwn, colour, country, alliance, isHeard, line, kills } = row, name = nameOf(row), { word, hint } = ALLIANCES[alliance?.state ?? 'none'];
            return (<Row key={`${i} ${player.name}`} own={isOwn} shut={player.defeated}>
              <Cell strong className={player.isAi ? 'match-who computer' : 'match-who'} hint={player.defeated ? strings.get('TS:MatchDefeated') : undefined}>
                <i style={{ background: colour }}/>
                <span>{name}</span>
                {player.defeated && <Icon name="skull"/>}
              </Cell>
              <Cell className="match-land" hint={strings.get(country ? country.key ?? country.name : 'GUI:Observer')}>
                {country && country.name !== OBS_COUNTRY_NAME ? <NationFlag nation={country.name} dim={player.defeated}/> : <span className="match-eye"><Icon name="eye"/></span>}
                <span>{strings.get(country ? country.key ?? country.name : 'GUI:Observer')}</span>
              </Cell>
              {hasAllies && (alliance
                    ? <Lamp className={`match-ally ${alliance.state}`} label={strings.get(word)} on={alliance.state === 'formed'} hint={strings.get(hint, name)} disabled={!!alliance.why} why={alliance.why && strings.get(alliance.why)} onChange={() => onToggleAlliance(player, alliance.state === 'none' || alliance.state === 'offered')}/>
                    : <Cell idle/>)}
              {hasChat && (isHeard !== undefined ? <Lamp hideLabel label={strings.get('TS:MatchHear', name)} on={isHeard} hint={strings.get('TS:MatchHearHint')} onChange={(on) => hear(player, on)}/> : <Cell idle/>)}
              {hasLines && <Line line={line} strings={strings}/>}
              {kills !== undefined ? <StatBar label={strings.get('GUI:Kills')} value={kills} most={most} colour={colour} order={i}/> : <Cell idle/>}
            </Row>);
        })}
      </Table>
    </Plate>);
};
/** How long an order takes to the others and back: the number, and below it a small ruler. */
const Line: React.FC<{ line?: ConnectionInfo; strings: DiploNeeds['strings'] }> = ({ line, strings }) => {
    if (line?.status === 'Disconnected') {
        return <Cell className="match-line away">{strings.get('TS:MatchAway')}</Cell>;
    }
    const delay = line?.ping;
    return delay === undefined ? <Cell idle/> : (<div className={`match-line ${QUALITY[getPingQuality(delay)]}`} style={{ '--v': Math.min(1, delay / LONGEST_LINE) } as React.CSSProperties}>
      <b>{strings.get('TS:PingValue', Math.round(delay))}</b>
      <s><i/></s>
    </div>);
};
