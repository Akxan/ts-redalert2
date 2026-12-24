import React, { useEffect, useState } from "react";
import classnames from "classnames";
import { aiUiNames } from "@/game/gameopts/constants";
import { CountryIcon } from "@/gui/component/CountryIcon";
import { RankIndicator } from "@/gui/screen/mainMenu/lobby/component/RankIndicator";
import { WolGameReport, WolGameReportResult } from "@/network/WolGameReport";
import { formatTimeDuration } from "@/util/format";
import { alliedEmblem, silhouette, sovietEmblem, tarnish } from "../component/emblems";
import { motionAllowed } from "../component/motion";
import { PixelArt } from "../component/PixelArt";
import { SegmentBar } from "../component/SegmentBar";
import { defeatedSkull, winnerStar } from "./scoreArt";
import { countShare, countSteps, ScoreGame, ScorePlayer, ScoreRow, summarizeScore } from "./scoreSummary";
import { getMapTitle } from '@/gui/mapTitle';
import { formatLabel } from '@/language/formats';
export interface ScoreTableProps {
    game: ScoreGame;
    localPlayer: ScorePlayer;
    side: keyof typeof emblems;
    tournament: boolean;
    /** The server sends a report that decides the result. */
    awaitsReport: boolean;
    gameReport?: WolGameReport;
    playedSeconds?: number;
    /** Counts the values up instead of showing them at once. */
    animate: boolean;
    strings: {
        get(key: string, ...args: any[]): string;
    };
}
const STEP_MS = 50;
/** Way of the sparks around the emblem when the player has won, in CSS pixels. */
const sparks = Array.from({ length: 12 }, (_, i) => {
    const angle = i / 12 * Math.PI * 2;
    return { "--x": `${Math.round(Math.cos(angle) * 42) * 2}px`, "--y": `${Math.round(Math.sin(angle) * 42) * 2}px` } as React.CSSProperties;
});
const emblems = {
    allied: { plain: alliedEmblem, dull: tarnish(alliedEmblem), flash: silhouette(alliedEmblem) },
    soviet: { plain: sovietEmblem, dull: tarnish(sovietEmblem), flash: silhouette(sovietEmblem) },
};
const results = new Map<WolGameReportResult | undefined, {
    text: string;
    className: string;
}>()
    .set(WolGameReportResult.Win, { text: "GUI:GameResultVictory", className: "victory" })
    .set(WolGameReportResult.Loss, { text: "GUI:GameResultDefeat", className: "defeat" })
    .set(WolGameReportResult.Draw, { text: "GUI:GameResultDraw", className: "draw" })
    .set(undefined, { text: "TS:ScoreFinished", className: "finished" });
const columns = [
    { label: "GUI:Score", className: "score-col", segments: 14 },
    { label: "GUI:Kills", className: "units-col", segments: 10 },
    { label: "GUI:Losses", className: "buildings-col", segments: 10 },
];
/** Steps of the count-up that have passed, and a way to skip the rest. */
function useCount(total: number, animate: boolean): [number, () => void] {
    const [step, setStep] = useState(() => animate && motionAllowed() ? 0 : total);
    useEffect(() => {
        if (step < total) {
            const timer = window.setTimeout(() => setStep(step + 1), STEP_MS);
            return () => window.clearTimeout(timer);
        }
        return undefined;
    }, [step, total]);
    return [step, () => setStep(total)];
}
/** Result, map and time, and a table that counts up from the last place to the first. */
export const ScoreTable: React.FC<ScoreTableProps> = ({ game, localPlayer, side, tournament, awaitsReport, gameReport, playedSeconds, animate, strings }) => {
    const { result, points, seconds, rows } = summarizeScore(game, localPlayer, gameReport, playedSeconds);
    const [step, finish] = useCount(countSteps(rows.length), animate);
    const [lively] = useState(() => animate && motionAllowed());
    const { text, className } = results.get(result)!;
    const waiting = awaitsReport && !gameReport && (tournament || result === undefined);
    const showRank = tournament && !!gameReport;
    const won = result === WolGameReportResult.Win;
    const emblem = emblems[side];
    const renderRow = ({ player, color, values, shares, winner, report }: ScoreRow, index: number) => {
        const share = countShare(step, index, rows.length);
        return (<tr key={player.name} className={classnames({ "local-player": player === localPlayer, defeated: player.defeated, winner })} style={{ "--player": color } as React.CSSProperties}>
          <td className="player-col">
            <div className="score-name">
              <i className="color-indicator"/>
              <span>{player.isAi ? strings.get(aiUiNames.get(player.aiDifficulty!) || "GUI:AIDummy") : player.name}</span>
              {(winner || player.defeated) && (<span className="score-mark" data-r-tooltip={strings.get(winner ? "TS:ScoreWinner" : "TS:ScoreDefeated")}>
                  <PixelArt picture={winner ? winnerStar : defeatedSkull}/>
                </span>)}
            </div>
          </td>
          <td className="country-col">
            <CountryIcon country={player.country}/>
          </td>
          {columns.map((column, i) => (<td key={column.className} className={column.className}>
              <span className="score-number">{share < 1 ? Math.floor(values[i] * share) : values[i]}</span>
              <SegmentBar value={shares[i] * share} segments={column.segments} pitch={6} color={color}/>
            </td>))}
          {showRank && (<td className="rank-col">
              {report && <RankIndicator playerProfile={{ name: player.name, rankType: report.rank }} strings={strings}/>}
            </td>)}
        </tr>);
    };
    return (<div className="score-wrapper" data-ui-side={side} onPointerDown={finish}>
      <div className={classnames("score-banner", className)}>
        <div className="score-emblem">
          {won && lively && sparks.map((way, i) => (<i key={i} className="score-spark" style={way}/>))}
          <PixelArt picture={result === WolGameReportResult.Loss ? emblem.dull : emblem.plain}/>
          {won && lively && (<div className="score-flash">
              <PixelArt picture={emblem.flash}/>
            </div>)}
        </div>
        <div className="score-title">
          <div className="game-result">{strings.get(text)}</div>
          <div className="score-header">
            <span>{formatLabel(strings.get("GUI:Map"))}{game.gameOpts ? getMapTitle(game.gameOpts, strings) : ""}</span>
            <span>{formatLabel(strings.get("GUI:Time"))}{formatTimeDuration(seconds)}</span>
          </div>
          {waiting && <div className="pending-results">{strings.get("GUI:GameResultWaiting")}</div>}
        </div>
        {points !== 0 && (<div className={classnames("points-gain", { positive: points > 0 })}>
            {(points > 0 ? "+" : "") + points}
          </div>)}
      </div>
      <div className={classnames("score-table-wrapper", { roomy: rows.length <= 4 })}>
        <table className="score-table">
          <thead>
            <tr>
              <th className="player-col">{strings.get("GUI:Player")}</th>
              <th className="country-col">{strings.get("GUI:Country")}</th>
              {columns.map(({ label, className }) => (<th key={className} className={className}>{strings.get(label)}</th>))}
              {showRank && <th className="rank-col">{strings.get("TS:ScoreRank")}</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map(renderRow)}
          </tbody>
        </table>
      </div>
    </div>);
};
