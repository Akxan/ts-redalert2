import React, { useEffect, useState } from 'react';
import { Button, Cell, Plate, Row, ScrollArea, Select, Setting, Table } from '@/gui/shell/parts';
import { TIER_LABELS } from '@/gui/recovery/QualityNotice';
import { formatDecimal, formatRecent } from '@/language/formats';
import { Brake, summarize, writeReport } from '@/performance/report/judgeReport';
import { getMatchRecorder } from '@/performance/report/MatchRecorder';
import { ReportStore } from '@/performance/report/ReportStore';
import type { MatchReport } from '@/performance/report/reportTypes';
import { EffectsQuality, type QualityTier } from '@/performance/quality/VisualQuality';
import { copyText } from '@/platform/copyText';
import type { Words } from '../OptionsNeeds';
import { giveFile } from '../storage/exchangeFiles';
interface ReportSheetProps {
    strings: Words;
    onSay(text: string): void;
    store?: Pick<ReportStore, 'load' | 'clear'>;
    getCurrent?(): MatchReport | undefined;
}
const HEADS = ['TS:ReportTime', 'TS:ReportFps', 'TS:ReportLongest', 'TS:ReportTurns', 'TS:ReportDraw', 'TS:ReportCardMs', 'TS:ReportLevel'];
/** Why it was not faster. */
const WHY: Readonly<Record<Brake, string>> = {
    [Brake.None]: 'TS:ReportWhy:none', [Brake.Limit]: 'TS:ReportWhy:limit', [Brake.Card]: 'TS:ReportWhy:card', [Brake.Picture]: 'TS:ReportWhy:picture',
    [Brake.Turns]: 'TS:ReportWhy:turns', [Brake.Others]: 'TS:ReportWhy:others',
};
/** Milliseconds after which the lines of a match that goes on are read again. */
const REFRESH = 5000;
/** Newest first, the match of now as it is right now. */
function readReports(store: Pick<ReportStore, 'load'>, current: MatchReport | undefined): MatchReport[] {
    const kept = store.load().filter(({ at }) => at !== current?.at);
    return (current?.samples.length ? [current, ...kept] : kept).filter(({ samples }) => samples.length);
}
const whole = (value: number): string => formatDecimal(value, 0), fine = (value: number | undefined): string => value === undefined ? '—' : formatDecimal(value, 1);
/** How smoothly the last matches ran on this computer, and why not better. */
export const ReportSheet: React.FC<ReportSheetProps> = ({ strings, onSay, store: given, getCurrent = () => getMatchRecorder().current }) => {
    const t = (key: string, ...args: unknown[]): string => strings.get(key, ...args), [store] = useState(() => given ?? new ReportStore());
    const [reports, setReports] = useState(() => readReports(store, getCurrent())), [chosen, setChosen] = useState<number>();
    useEffect(() => {
        const timer = setInterval(() => getCurrent() && setReports(readReports(store, getCurrent())), REFRESH);
        return () => clearInterval(timer);
    }, []);
    const report = reports.find(({ at }) => at === chosen) ?? reports[0], summary = report && summarize(report);
    if (!report || !summary) {
        return (<Plate className="options-sheet fit one"><div>
          <h2 className="th-heading">{t('TS:ReportTitle')}</h2>
          <p className="options-about">{t('TS:ReportEmpty')}</p>
          <p className="options-report-note">{t('TS:ReportPrivate')}</p>
        </div></Plate>);
    }
    const levelOf = (name: string): string => strings.get(TIER_LABELS[EffectsQuality[name as keyof typeof EffectsQuality] as QualityTier] ?? 'TS:GfxQualityHigh').replace(/\s*[（(].*$/, '');
    const say = (action: Promise<unknown>, done: string, failed: string): void => void action.then(() => onSay(t(done)), () => onSay(t(failed)));
    const lines: [name: string, text: string][] = [
        ['TS:ReportRate', t('TS:ReportRateText', whole(summary.fps), whole(summary.worst))],
        ['TS:ReportGaps', t('TS:ReportGapsText', fine(summary.p95), whole(summary.longest))],
        ['TS:ReportWork', t('TS:ReportWorkText', fine(summary.turns), fine(summary.draw), fine(summary.gpu))],
    ];
    return (<Plate className="options-sheet options-report">
      <div>
        <h2 className="th-heading">{t('TS:ReportTitle')}</h2>
        <Setting label={t('TS:ReportMatch')}>
          <Select label={t('TS:ReportMatch')} value={report.at} options={reports.map(({ at, map }) => ({ value: at, text: `${formatRecent(at)}　${map}` }))} onChange={setChosen}/>
        </Setting>
        {lines.map(([name, text]) => <p key={name} className="options-report-line"><b>{t(name)}</b><span>{text}</span></p>)}
        <p className="options-report-line"><b>{t('TS:ReportCard')}</b><span>{report.device.gpu || '—'}</span></p>
        <p className={`options-report-why${summary.brake === Brake.None || summary.brake === Brake.Limit ? ' good' : ''}`}>{t(WHY[summary.brake])}{summary.losses ? ` ${t('TS:ReportLost', summary.losses)}` : ''}</p>
        <div className="options-pair">
          <Button label={t('TS:ReportCopy')} onClick={() => say(copyText(writeReport(report)), 'TS:ReportCopied', 'TS:ReportNotCopied')}/>
          <Button onClick={() => say(giveFile(`performance-${new Date(report.at).toISOString().slice(0, 16).replace(/\D/g, '-')}.txt`, new Blob([writeReport(report)], { type: 'text/plain' })), 'TS:ReportSaved', 'TS:ReportNotSaved')} label={t('TS:ReportSave')}/>
          <Button label={t('TS:ReportClear')} onClick={() => {
                store.clear();
                setReports(readReports(store, getCurrent()));
            }}/>
        </div>
        <p className="options-report-note">{t('TS:ReportPrivate')}</p>
      </div>
      <div>
        <h2 className="th-heading">{t('TS:ReportCourse')}</h2>
        <ScrollArea className="options-report-rows">
          <Table lines label={t('TS:ReportCourse')} columns="3.3rem 2.4rem 2.8rem 2.9rem 3.1rem 3.1rem minmax(0, 1fr)" head={HEADS.map((name) => t(name))}>
            {report.samples.map((sample) => (<Row key={sample.at}>
              <Cell>{`${Math.floor(sample.at / 60)}:${String(sample.at % 60).padStart(2, '0')}`}</Cell>
              <Cell strong={sample.fps < 40}>{whole(sample.fps)}</Cell>
              <Cell>{whole(sample.most)}</Cell>
              <Cell>{fine(sample.turns)}</Cell>
              <Cell>{fine(sample.draw)}</Cell>
              <Cell>{fine(sample.gpu)}</Cell>
              <Cell>{levelOf(sample.level)}</Cell>
            </Row>))}
          </Table>
        </ScrollArea>
      </div>
    </Plate>);
};
