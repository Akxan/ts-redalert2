import type { BoxedVar } from '@/util/BoxedVar';
import { ModelLibrary } from '@/engine/view3d/model/ModelLibrary';
import type { QualityProfile } from '@/performance/quality/VisualQuality';
import { element, key, press, type Text } from './elements';
import { findExhibit, gatherGroup, listExhibits, type ExhibitTab, type TabId } from './exhibits';
import { findName, nameOf, type Language } from './modelNames';
import { ModelStage } from './ModelStage';
import { ShowList, type Label, type Pick } from './ShowList';
import { ShowPanel } from './ShowPanel';
import { attachStageControls } from './stageControls';
import '@/tools/page/toolPage.css';
import './showRoom.css';
export interface ShowRoomHost {
    text: Text;
    language: Language;
    /** Buffer pixels per pixel of the page. */
    getOutputScale(): number;
    profile: BoxedVar<QualityProfile>;
    /** The name of the match, and other names under which somebody may look for a model. */
    findLabel?(id: string): Partial<Label> | undefined;
    /** Something else is on the stage. */
    onOpen?(pick: Pick): void;
}
/** Marks the address of a whole group. */
const GROUP_SIGN = '*';
/** Shows all models of the game: a list, a stage and everything one can do with what stands on it. */
export class ShowRoom {
    readonly element = element('div', 'tool-page show-room');
    /** Bar above everything, with room for ways out of here on both sides of the tabs. */
    readonly head = element('header', 'tool-head');
    readonly stage: ModelStage;
    private readonly tabs: readonly ExhibitTab[];
    private readonly tabKeys: HTMLButtonElement[];
    private readonly list: ShowList;
    private readonly panel: ShowPanel;
    private readonly place = element('main', 'show-stage');
    private readonly title = element('div', 'show-title');
    private readonly watcher: ResizeObserver;
    private readonly labels = new Map<string, Label>();
    private readonly detach: () => void;
    private frame = 0;
    private current?: Pick;
    private isDisposed = false;
    private constructor(parent: HTMLElement, private readonly library: ModelLibrary, private readonly host: ShowRoomHost) {
        const { text } = host, { place, title } = this;
        parent.append(this.element);
        this.tabs = listExhibits(library);
        this.stage = new ModelStage(place, library, host.getOutputScale);
        this.setQuality();
        host.profile.onChange.subscribe(this.setQuality);
        this.list = new ShowList(this.tabs, text, this.labelOf, (pick) => {
            this.showList(false);
            void this.open(pick);
        });
        this.panel = new ShowPanel(this.stage, text);
        this.tabKeys = this.tabs.map((tab) => key(text(tab.title), () => {
            this.list.openTab(tab);
            this.markTab(tab);
            const [group] = tab.groups;
            void this.open({ tab, group, exhibit: group.exhibits[0] });
        }));
        this.head.append(element('nav', 'tool-tabs', ...this.tabKeys));
        const opener = key(text('TS:ShowList'), () => this.showList(this.element.dataset.list !== 'open'), 'show-opener');
        const before = key('', () => this.step(-1), 'show-before'), next = key('', () => this.step(1), 'show-next');
        before.title = text('TS:ShowPrevious');
        next.title = text('TS:ShowNext');
        [before, next].forEach((node) => node.setAttribute('aria-label', node.title));
        place.append(element('div', 'show-caption', opener, before, title, next), element('p', 'show-hint', text('TS:ShowHint')));
        this.element.append(this.head, this.list.element, place, this.panel.element);
        this.detach = attachStageControls(this.stage, place, () => this.panel.stopCircling(), () => this.panel.resetView());
        window.addEventListener('keydown', this.handleKey);
        this.watcher = new ResizeObserver(this.resize);
        this.watcher.observe(place);
        this.resize();
        this.frame = requestAnimationFrame(this.draw);
    }
    /** @throws If the list of the models cannot be read */
    static async create(parent: HTMLElement, host: ShowRoomHost): Promise<ShowRoom> {
        // Its own library: the models go when the visitor does.
        const library = new ModelLibrary();
        await library.open();
        return new ShowRoom(parent, library, host);
    }
    /** Shows a model, an exhibit or a group by its address. */
    async openAddress(address: string, fallback: TabId): Promise<void> {
        const name = decodeURIComponent(address), all = this.tabs.flatMap((tab) => tab.groups.map((group) => ({ tab, group })));
        const whole = name.startsWith(GROUP_SIGN) ? all.find(({ tab, group }) => name === addressOf({ tab, group })) : undefined;
        const tab = this.tabs.find(({ id }) => id === fallback) ?? this.tabs[0];
        await this.open(whole ?? findExhibit(this.tabs, name) ?? { tab, group: tab.groups[0], exhibit: tab.groups[0].exhibits[0] });
    }
    async open(pick: Pick): Promise<void> {
        const { stage, list, title, host: { text, onOpen } } = this, { group, exhibit = gatherGroup(group), tab } = pick;
        this.current = pick;
        list.select(pick);
        this.markTab(tab);
        const name = pick.exhibit ? this.labelOf(exhibit.id).name : text(group.title);
        title.replaceChildren(element('b', '', name), element('small', '', text('TS:ShowLoading')));
        if (!await stage.show(exhibit, tab.id === 'people' && !pick.exhibit ? undefined : group.companion) || this.isDisposed) {
            return;
        }
        this.panel.fill();
        stage.fit();
        const code = pick.exhibit ? exhibit.id : `× ${group.exhibits.length}`;
        title.replaceChildren(element('b', '', name), ...code === name ? [] : [element('small', '', code)], element('span', '', this.describeSize()));
        onOpen?.(pick);
        this.prepareNext();
    }
    dispose(): void {
        this.isDisposed = true;
        cancelAnimationFrame(this.frame);
        window.removeEventListener('keydown', this.handleKey);
        this.host.profile.onChange.unsubscribe(this.setQuality);
        this.watcher.disconnect();
        this.detach();
        this.stage.dispose();
        this.element.remove();
    }
    /** Also after a change of the output scale. */
    readonly resize = (): void => {
        const { clientWidth, clientHeight } = this.place;
        if (clientWidth && clientHeight) {
            this.stage.setSize(clientWidth, clientHeight);
        }
    };
    private readonly draw = (time: number): void => {
        this.frame = requestAnimationFrame(this.draw);
        this.stage.update(time);
    };
    private readonly setQuality = (): void => {
        this.stage.setQuality(this.host.profile.value);
    };
    private readonly labelOf = (id: string): Label => {
        let label = this.labels.get(id);
        if (!label) {
            const { host } = this, found = host.findLabel?.(id);
            // Whoever knows the English name finds it as well.
            const others = [findName(id, 'zh'), findName(id, 'en'), ...found?.others ?? []].flatMap((name) => name ?? []);
            this.labels.set(id, label = { name: found?.name ?? nameOf(id, host.language), others });
        }
        return label;
    };
    private step(by: number): void {
        const pick = this.list.step(by);
        if (pick) {
            void this.open(pick);
        }
    }
    /** What the arrow keys lead to is there at once. */
    private prepareNext(): void {
        const near = [this.list.step(1), this.list.step(-1)];
        void this.library.need(near.flatMap((pick) => pick?.exhibit?.pieces.map(({ id }) => id) ?? []));
    }
    private describeSize(): string {
        const { measures: { x, y, z } } = this.stage, isSmall = Math.max(x, y, z) < 1;
        const show = (metres: number) => isSmall ? String(Math.max(1, Math.round(metres * 100))) : metres.toFixed(metres < 10 ? 1 : 0);
        return this.host.text(isSmall ? 'TS:ShowSizeSmall' : 'TS:ShowSize').replace('#1', show(x)).replace('#2', show(z)).replace('#3', show(y));
    }
    private markTab(tab: ExhibitTab): void {
        this.tabKeys.forEach((node, i) => press(node, this.tabs[i] === tab));
    }
    /** In narrow windows the list lies over the stage. */
    private showList(isOpen: boolean): void {
        this.element.dataset.list = isOpen ? 'open' : '';
    }
    private readonly handleKey = (event: KeyboardEvent): void => {
        if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) {
            return;
        }
        const { target, code } = event, isTyping = target === this.list.search;
        const by = code === 'ArrowDown' || code === 'ArrowRight' && !isTyping ? 1 : code === 'ArrowUp' || code === 'ArrowLeft' && !isTyping ? -1 : 0;
        if (target instanceof HTMLInputElement && !isTyping) {
            return;
        }
        if (by) {
            event.preventDefault();
            this.step(by);
        }
        else if (isTyping && code === 'Enter') {
            const { first } = this.list;
            if (first) {
                void this.open(first);
            }
        }
        else if (isTyping && code === 'Escape') {
            this.list.openTab(this.current?.tab ?? this.tabs[0]);
            this.list.search.blur();
        }
        else if (!isTyping && (code === 'Backspace' || code === 'Delete')) {
            event.preventDefault();
            this.panel.resetView();
        }
        else if (!isTyping && code === 'Space' && !(target instanceof HTMLButtonElement)) {
            event.preventDefault();
        }
    };
}
/** Names what is on the stage, for the address of the page. */
export function addressOf({ exhibit, group, tab }: Pick): string {
    return exhibit ? exhibit.id : `${GROUP_SIGN}${tab.id}/${group.title.replace(/^TS:Show/, '')}`;
}
