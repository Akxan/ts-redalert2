import React from 'react';
import { KIND_NAMES } from '@/game/horde/kinds';
import { aiUiNames } from '@/game/gameopts/constants';
import { RankIndicator } from '@/gui/screen/mainMenu/lobby/component/RankIndicator';
import { Cell, Icon, NationFlag, PixelTitle, Plate, Row, StatBar, Table } from '@/gui/shell/parts';
import { useScale } from '@/gui/shell/parts/scale';
import { formatTimeDuration } from '@/util/format';
import { resultWord } from './resultWord';
import type { ScorePlayer, ScoreRow, ScoreSummary } from './scoreSummary';
import './result.css';
export interface ResultPageProps {
    summary: ScoreSummary;
    /** Nobody after a recording. */
    localPlayer?: ScorePlayer;
    /** Side of the player: his row has its colour. */
    side: 'allied' | 'soviet';
    mapTitle: string;
    /** The server has sent the ranks. */
    showsRank: boolean;
    strings: {
        get(key: string, ...args: any[]): string;
    };
}
const values = ['GUI:Score', 'TS:ScoreBuilt', 'GUI:Kills', 'GUI:Losses'];
const COLUMNS = 'minmax(0, 1.9fr) 10.6rem minmax(0, 1.2fr) repeat(3, minmax(0, 1fr))', RANK = ' 4rem';
/** The largest of the letters in which a word has room beside the facts, in rem. */
function sizeOf(text: string): number {
    const width = [...text].reduce((sum, letter) => sum + (letter > '\u2e7f' ? 1 : 0.52), 0);
    return [7.6, 6.4, 4.7].find((size) => size * width < 24.5) ?? 2.7;
}
/** The word, map and time over the table of the players. All of it stands on the foot of the page, more players let it grow upwards. */
export const ResultPage: React.FC<ResultPageProps> = ({ summary: { result, points, seconds, rows, best, horde }, localPlayer, side, mapTitle, showsRank, strings }) => {
    const { text, tone } = localPlayer ? resultWord(result) : { text: 'TS:ReplayFinished', tone: 'plain' as const }, word = strings.get(text);
    const columns = showsRank ? COLUMNS + RANK : COLUMNS, { px } = useScale();
    const renderRow = ({ player, color, country, winner, report, values: own }: ScoreRow, index: number) => (<Row key={`${index} ${player.name}`} own={player === localPlayer} shut={player.defeated}>
        <Cell strong className={player.isAi ? 'result-who computer' : 'result-who'} hint={winner ? strings.get('TS:ScoreWinner') : player.defeated ? strings.get('TS:ScoreDefeated') : undefined}>
          <i style={{ background: color }}/>
          <span>{player.isAi ? strings.get(aiUiNames.get(player.aiDifficulty!) ?? 'GUI:AIDummy') : player.name}</span>
          {winner ? <Icon name="star"/> : player.defeated && <Icon name="skull"/>}
        </Cell>
        <Cell>
          <NationFlag nation={player.country?.name}/>
          <span>{country && strings.get(country)}</span>
        </Cell>
        {values.map((label, column) => <StatBar key={label} label={strings.get(label)} value={own[column]} most={best[column]} colour={color} order={rows.length - 1 - index}/>)}
        {showsRank && <div className="result-rank" style={{ zoom: px }}>{report && <RankIndicator playerProfile={{ name: player.name, rankType: report.rank }} strings={strings}/>}</div>}
      </Row>);
    return (<div className="result" data-side={side} style={{ '--columns': columns } as React.CSSProperties}>
      <div className="result-head shell-rise">
        <PixelTitle text={word} size={sizeOf(word)} tone={tone} level={1}/>
        <Fact label={strings.get('GUI:Map')} text={mapTitle}/>
        <Fact label={strings.get('GUI:Time')} text={formatTimeDuration(seconds)}/>
        {points !== 0 && <Fact label={strings.get('TS:ScorePoints')} text={(points > 0 ? '+' : '−') + Math.abs(points)}/>}
      </div>
      {horde && <HordeResult horde={horde} strings={strings}/>}
      <Plate className="shell-rise">
        <Table lines label={strings.get('GUI:Score')} columns={columns} head={['GUI:Player', 'GUI:Country', ...values, ...(showsRank ? ['TS:ScoreRank'] : [])].map((key) => strings.get(key))}>
          {rows.map(renderRow)}
        </Table>
      </Plate>
    </div>);
};
/** How far they came against the dead, and what it has cost both sides. */
const HordeResult: React.FC<{ horde: NonNullable<ScoreSummary['horde']>; strings: ResultPageProps['strings'] }> = ({ horde: { tally: { waves, kills, infected }, opts }, strings }) => (<Plate className="result-horde shell-rise">
    <Fact label={strings.get('TS:ZombieSurvived')} text={opts.waves ? `${waves} / ${opts.waves}` : String(waves)}/>
    <Fact label={strings.get('TS:ZombieKills')} text={String(Object.values(kills).reduce((sum, count) => sum + count, 0))}/>
    <Fact label={strings.get('TS:ZombieLost')} text={String(infected)}/>
    <ul>
      {KIND_NAMES.map((kind) => (<li key={kind} className={kills[kind] ? undefined : 'none'}><span>{strings.get(`Name:${kind}`)}</span><b>{kills[kind]}</b></li>))}
    </ul>
  </Plate>);
const Fact: React.FC<{ label: string; text: string }> = ({ label, text }) => (<div className="result-fact">
    <span>{label}</span>
    <b title={text}>{text}</b>
  </div>);
