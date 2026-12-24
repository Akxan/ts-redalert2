import React from 'react';
import type { Strings } from '@/data/Strings';
import { GameResConfig } from '@/engine/gameRes/GameResConfig';
import { LANGUAGE_LABEL, LanguageChoice } from '@/gui/shell/LanguageChoice';
import type { MenuPage } from '@/gui/shell/MenuPage';
import { Plate, ScrollArea, Setting, Tabs, Words, type Tab } from '@/gui/shell/parts';
import { mapViews, type Place } from '@/gui/shell/world';
import { switchLanguage } from '@/language/languages';
import { StorageKey, type LocalPrefs } from '@/LocalPrefs';
import type { Screen } from '../../Controller';
import type { MainMenuController } from '../MainMenuController';
import './about.css';
import { legalTexts, type LegalText } from './legalTexts';
import { news } from './news';
export type AboutTab = 'news' | 'legal' | 'files';
interface AboutSources {
    /** Page with what is new, if the owner of the server has one. Otherwise the game tells it itself. */
    patchNotesUrl?: string;
    /** Whether the server has the self-made artwork. */
    hasArtwork: boolean;
    countMaps(): number;
    legal?: Record<LegalText, () => Promise<string>>;
    /** Leaves the game for another page of the same server. */
    go?(address: string): void;
}
const PLACE: Place = { lon: 6.1, lat: 46.2 };
const MIB = 1024 * 1024;
/** What is new, under which licence the game may be used, and which files it runs with. */
export class AboutScreen implements Screen {
    readonly title: string;
    private controller?: MainMenuController;
    private tab: AboutTab = 'news';
    private legal: LegalText | 'summary' = 'summary';
    private readonly texts: Partial<Record<LegalText, string>> = {};
    private usage?: number;
    private isOpen = false;
    constructor(private readonly strings: Strings, private readonly appVersion: string, private readonly prefs: Pick<LocalPrefs, 'getItem' | 'setItem'>, private readonly sources: AboutSources) {
        this.title = strings.get('TS:About');
    }
    setController(controller: MainMenuController): void {
        this.controller = controller;
    }
    onEnter(params?: { tab?: AboutTab }): void {
        this.tab = params?.tab ?? 'news';
        this.legal = 'summary';
        this.isOpen = true;
        this.show();
        navigator.storage?.estimate?.().then(({ usage }) => {
            this.usage = usage;
            this.isOpen && this.show();
        }).catch((error) => console.warn('[AboutScreen] The browser does not say how much it keeps', error));
    }
    onLeave(): void {
        this.isOpen = false;
    }
    onStack(): void {
        this.onLeave();
    }
    onUnstack(): void {
        this.isOpen = true;
        this.show();
    }
    private get usesArtwork(): boolean {
        const stored = this.prefs.getItem(StorageKey.GameRes), config = new GameResConfig('');
        if (!stored) {
            return false;
        }
        config.unserialize(stored);
        return config.isCdn();
    }
    private readonly show = (): void => {
        const { controller, strings, tab } = this, get = (key: string, ...args: unknown[]) => strings.get(key, ...args);
        const tabs: Tab<AboutTab>[] = [
            { id: 'news', icon: 'star', label: get('TS:AboutNews') }, { id: 'legal', icon: 'info', label: get('TS:AboutLegal') }, { id: 'files', icon: 'folder', label: get('TS:AboutFiles') },
        ];
        controller?.setPage({
            title: this.title,
            work: (<div className="about">
              <Tabs label={this.title} value={tab} tabs={tabs} onChange={(id) => {
                    this.tab = id;
                    this.show();
                }}/>
              <Plate className="shell-fill shell-pad">{tab === 'news' ? this.news() : tab === 'legal' ? this.legalPart() : this.files()}</Plate>
            </div>),
            side: (<Plate className="shell-pad about-side" title={get('TS:ShellName')}>
              <Setting label={get('TS:AboutVersion')}><span>v{this.appVersion}</span></Setting>
              <Setting label={LANGUAGE_LABEL}><LanguageChoice value={strings.locale} hint={get('STT:Language')} onChange={(locale) => switchLanguage(this.prefs, locale)}/></Setting>
              <Setting label={get('TS:AboutArtwork')}><span>{get(this.usesArtwork ? 'TS:AboutSelfMade' : 'TS:AboutOwnFiles')}</span></Setting>
            </Plate>),
            ...(tab === 'files' && this.fileActions()),
            view: mapViews.battlefield(PLACE),
            mark: PLACE,
            keys: [{ key: '↑ ↓', label: get('TS:ShellChoose') }, { key: 'Esc', label: get('GUI:MainMenu') }],
            back: { label: get('GUI:MainMenu'), onClick: () => void controller.leaveCurrentScreen() },
        });
    };
    private news(): React.ReactNode {
        const { strings, sources: { patchNotesUrl } } = this;
        if (patchNotesUrl) {
            return <iframe className="about-frame" title={strings.get('TS:AboutNews')} src={patchNotesUrl}/>;
        }
        return (<>
          <h2 className="th-heading">{strings.get('TS:AboutNewIn', this.appVersion)}</h2>
          <ScrollArea key="news" className="about-text" readable>
            {news.map(({ title, lines }) => (<section key={title}>
              <h3>{strings.get(title)}</h3>
              <ul>{lines.map((line) => <li key={line}>{strings.get(line)}</li>)}</ul>
            </section>))}
          </ScrollArea>
        </>);
    }
    private legalPart(): React.ReactNode {
        const { strings, legal } = this;
        return (<>
          <Words label={strings.get('TS:AboutLegal')} value={legal} onChange={(id) => void this.read(id)} tabs={[
                { id: 'summary', label: strings.get('TS:LegalSummary') }, { id: 'licence', label: strings.get('TS:LegalLicence') }, { id: 'notice', label: strings.get('TS:LegalNotice') },
            ]}/>
          <ScrollArea key={legal} className="about-text" readable>
            {legal === 'summary'
                ? ['TS:LegalFree', 'TS:LegalWarranty', 'TS:LegalSource', 'TS:LegalOwner'].map((key) => <p key={key}>{strings.get(key)}</p>)
                : <pre lang="en">{this.texts[legal] ?? strings.get('GUI:LoadingEx')}</pre>}
          </ScrollArea>
        </>);
    }
    private async read(id: AboutScreen['legal']): Promise<void> {
        this.legal = id;
        this.show();
        if (id !== 'summary' && !this.texts[id]) {
            try {
                this.texts[id] = await (this.sources.legal ?? legalTexts)[id]();
            }
            catch (error) {
                console.error('[AboutScreen] The text cannot be fetched', error);
                this.controller?.say(this.strings.get('TS:DownloadFailed'));
                return;
            }
            this.isOpen && this.show();
        }
    }
    private files(): React.ReactNode {
        const { strings, usage, usesArtwork } = this;
        const facts: [string, string][] = [
            ['TS:AboutArtwork', strings.get(usesArtwork ? 'TS:AboutSelfMade' : 'TS:AboutOwnFiles')],
            ['TS:AboutMaps', String(this.sources.countMaps())],
            ...(usage === undefined ? [] : [['TS:AboutKept', `${(usage / MIB).toFixed(0)} MiB`] as [string, string]]),
        ];
        return (<>
          <h2 className="th-heading">{strings.get('TS:AboutFiles')}</h2>
          {facts.map(([key, value]) => <Setting key={key} label={strings.get(key)}><span>{value}</span></Setting>)}
          <p className="about-words">{strings.get(usesArtwork ? 'TS:AboutSelfMadeDesc' : 'TS:AboutOwnFilesDesc')}</p>
        </>);
    }
    private fileActions(): Pick<MenuPage, 'primary' | 'second'> {
        const { strings, usesArtwork, sources: { hasArtwork, go = (address: string) => window.location.assign(address) } } = this;
        return {
            // The page behind it forgets the choice and asks for the files, or finds those that were imported before.
            primary: { label: strings.get('TS:AboutImport'), disabled: !usesArtwork, why: strings.get('TS:AboutImportDone'), onClick: () => go('/own.html') },
            second: { label: strings.get('TS:AboutUseSelfMade'), hint: strings.get('TS:AboutUseSelfMadeDesc'), disabled: usesArtwork || !hasArtwork, why: strings.get(usesArtwork ? 'TS:AboutSelfMadeAlready' : 'TS:AboutNoSelfMade'), onClick: () => go('/play.html') },
        };
    }
}
