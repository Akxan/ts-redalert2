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
    const t = (key: string, ...args: unknown[]): string => strings.get(`TS:Report${key}`, ...args), [store] = useState(() => given ?? new ReportStore());
    const [reports, setReports] = useState(() => readReports(store, getCurrent())), [chosen, setChosen] = useState<number>();
    useEffect(() => {
        const timer = setInterval(() => getCurrent() && setReports(readReports(store, getCurrent())), REFRESH);
        return () => clearInterval(timer);
    }, []);
    const report = reports.find(({ at }) => at === chosen) ?? reports[0], summary = report && summarize(report);
    if (!report || !summary) {
        return (<Plate className="options-sheet fit one"><div>
          <h2 className="th-heading">{t('Title')}</h2>
          <p className="options-about">{t('Empty')}</p>
          <p className="options-report-note">{t('Private')}</p>
        </div></Plate>);
    }
    const levelOf = (name: string): string => strings.get(TIER_LABELS[EffectsQuality[name as keyof typeof EffectsQuality] as QualityTier] ?? 'TS:GfxQualityHigh').replace(/\s*[（(].*$/, '');
    const say = (action: Promise<unknown>, done: string, failed: string): void => void action.then(() => onSay(t(done)), () => onSay(t(failed)));
    const lines: [name: string, text: string][] = [
        ['Rate', t('RateText', whole(summary.fps), whole(summary.worst))],
        ['Gaps', t('GapsText', fine(summary.p95), whole(summary.longest))],
        ['Work', t('WorkText', fine(summary.turns), fine(summary.draw), fine(summary.gpu))],
    ];
    return (<Plate className="options-sheet options-report">
      <div>
        <h2 className="th-heading">{t('Title')}</h2>
        <Setting label={t('Match')}>
          <Select label={t('Match')} value={report.at} options={reports.map(({ at, map }) => ({ value: at, text: `${formatRecent(at)}　${map}` }))} onChange={setChosen}/>
        </Setting>
        {lines.map(([name, text]) => <p key={name} className="options-report-line"><b>{t(name)}</b><span>{text}</span></p>)}
        <p className="options-report-line"><b>{t('Card')}</b><span>{report.device.gpu || '—'}</span></p>
        <p className={`options-report-why${summary.brake === Brake.None || summary.brake === Brake.Limit ? ' good' : ''}`}>{t(`Why:${summary.brake}`)}{summary.losses ? ` ${t('Lost', summary.losses)}` : ''}</p>
        <div className="options-pair">
          <Button label={t('Copy')} onClick={() => say(copyText(writeReport(report)), 'Copied', 'NotCopied')}/>
          <Button onClick={() => say(giveFile(`performance-${new Date(report.at).toISOString().slice(0, 16).replace(/\D/g, '-')}.txt`, new Blob([writeReport(report)], { type: 'text/plain' })), 'Saved', 'NotSaved')} label={t('Save')}/>
          <Button label={t('Clear')} onClick={() => {
                store.clear();
                setReports(readReports(store, getCurrent()));
            }}/>
        </div>
        <p className="options-report-note">{t('Private')}</p>
      </div>
      <div>
        <h2 className="th-heading">{t('Course')}</h2>
        <ScrollArea className="options-report-rows">
          <Table lines label={t('Course')} columns="3.4rem 3.6rem 4.4rem 3.6rem 3.6rem 3.6rem minmax(0, 1fr)" head={['Time', 'Fps', 'Longest', 'Turns', 'Draw', 'CardMs', 'Level'].map((name) => t(name))}>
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
