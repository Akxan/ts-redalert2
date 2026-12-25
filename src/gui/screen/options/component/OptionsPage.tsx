import React, { useLayoutEffect, useRef } from 'react';
import { Tabs } from '@/gui/shell/parts';
import { optionsTabs, type OptionsNeeds, type OptionsTab } from '../OptionsNeeds';
import { GameSheet } from './GameSheet';
import { KeySheet } from './KeySheet';
import { PictureSheet } from './PictureSheet';
import { ReportSheet } from './ReportSheet';
import { SoundSheet } from './SoundSheet';
import { StorageSheet } from './StorageSheet';
import '../options.css';
export interface OptionsPageProps {
    needs: OptionsNeeds;
    tab: OptionsTab;
    onTab(tab: OptionsTab): void;
    /** The foot says it. */
    onSay(text: string): void;
    startIn?: string;
    isWeatherGiven?: boolean;
    /** Something was written into the storage or deleted there. */
    onFilesChange(): void;
}
const NAMES: Record<OptionsTab, string> = { game: 'TS:OptionsGame', picture: 'TS:OptionsPicture', sound: 'TS:OptionsSound', keys: 'TS:OptionsKeys', report: 'TS:OptionsReport', storage: 'TS:OptionsStorage' };
/** The parts of the options in a column at the left, the open one beside it. */
export const OptionsPage: React.FC<OptionsPageProps> = ({ needs, tab, onTab, onSay, startIn, isWeatherGiven, onFilesChange }) => {
    const place = useRef<HTMLDivElement>(null), { strings, isInMatch } = needs;
    // The frame looks for the mark when the page comes, right after this.
    useLayoutEffect(() => place.current!.querySelector<HTMLElement>('.th-tab[aria-selected="true"]')?.setAttribute('data-autofocus', ''), []);
    return (<div ref={place} className="options">
      <Tabs label={strings.get('GUI:Options')} value={tab} onChange={onTab} tabs={optionsTabs.filter((id) => id !== 'storage' || !isInMatch).map((id) => ({ id, label: strings.get(NAMES[id]) }))}/>
      {tab === 'game' && <GameSheet {...needs}/>}
      {tab === 'picture' && <PictureSheet {...needs} isWeatherGiven={isWeatherGiven}/>}
      {tab === 'sound' && <SoundSheet {...needs}/>}
      {tab === 'keys' && <KeySheet {...needs} onSay={onSay}/>}
      {tab === 'report' && <ReportSheet strings={strings} onSay={onSay}/>}
      {tab === 'storage' && <StorageSheet strings={strings} messageBoxApi={needs.messageBoxApi} startIn={startIn} onSay={onSay} onChange={onFilesChange}/>}
    </div>);
};
