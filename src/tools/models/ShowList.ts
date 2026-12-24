import type { Exhibit, ExhibitGroup, ExhibitTab } from './exhibits';
import { element, press, type Text } from './elements';
/** What an exhibit is called. */
export interface Label {
    name: string;
    /** Other names one may look for, the code name among them. */
    others: readonly string[];
}
/** An exhibit and where it hangs. Without `exhibit` it is the whole group. */
export interface Pick {
    tab: ExhibitTab;
    group: ExhibitGroup;
    exhibit?: Exhibit;
}
/** Up to so many exhibits all groups of a tab are open. */
const FEW = 70;
interface Row {
    pick: Pick;
    node: HTMLButtonElement;
}
/** The exhibits of a tab by group, or what fits the words in the search field, from all tabs. */
export class ShowList {
    readonly element = element('aside', 'show-list');
    readonly search = element('input', 'tool-search');
    private readonly groups = element('div', 'show-groups');
    private rows: Row[] = [];
    private tab: ExhibitTab;
    private selected?: Pick;
    constructor(private readonly tabs: readonly ExhibitTab[], private readonly text: Text, private readonly labelOf: (id: string) => Label,
        private readonly onPick: (pick: Pick) => void) {
        const { search } = this;
        this.tab = tabs[0];
        search.type = 'search';
        search.placeholder = text('TS:ShowSearch');
        search.setAttribute('aria-label', text('TS:ShowSearch'));
        search.spellcheck = false;
        search.addEventListener('input', () => this.fill());
        this.element.append(search, this.groups);
    }
    get isSearching(): boolean {
        return this.search.value.trim() !== '';
    }
    /** Shows a tab and marks what is on the stage. */
    select(pick: Pick): void {
        const isOther = pick.tab !== this.tab;
        this.selected = pick;
        this.tab = pick.tab;
        if (isOther && !this.isSearching || !this.rows.length) {
            this.fill();
        }
        else {
            this.mark();
        }
    }
    openTab(tab: ExhibitTab): void {
        this.tab = tab;
        this.search.value = '';
        this.fill();
    }
    /** The next one or the one before, round and round. */
    step(by: number): Pick | undefined {
        const single = this.rows.filter(({ pick }) => pick.exhibit);
        const at = single.findIndex(({ pick }) => this.isSelected(pick));
        // After a whole group its first exhibit follows.
        const begin = at < 0 ? single.findIndex(({ pick }) => pick.group === this.selected?.group) - (by > 0 ? 1 : 0) : at;
        return single.length ? single[(Math.max(begin, at < 0 ? -1 : 0) + by + single.length) % single.length].pick : undefined;
    }
    /** The first one that fits the words in the search field. */
    get first(): Pick | undefined {
        return this.rows.find(({ pick }) => pick.exhibit)?.pick;
    }
    private isSelected({ group, exhibit }: Pick): boolean {
        const { selected } = this;
        return !!selected && selected.group === group && selected.exhibit === exhibit;
    }
    private fill(): void {
        const words = foldText(this.search.value).split(/\s+/).filter(Boolean), tabs = words.length ? this.tabs : [this.tab];
        const count = this.tab.groups.reduce((sum, { exhibits }) => sum + exhibits.length, 0);
        this.rows = [];
        const folds = tabs.flatMap((tab) => tab.groups.flatMap((group) => {
            const found = words.length ? group.exhibits.filter(({ id }) => this.fits(id, words)) : group.exhibits;
            if (!found.length) {
                return [];
            }
            const title = words.length ? `${this.text(tab.title)} · ${this.text(group.title)}` : this.text(group.title);
            const fold = element('details', 'show-group', element('summary', '', title, element('small', '', String(found.length))));
            fold.open = !!words.length || count <= FEW || group === this.selected?.group || group === tab.groups[0] && this.selected?.tab !== tab;
            if (!words.length && group.exhibits.length > 1) {
                fold.append(this.addRow({ tab, group }, this.text('TS:ShowAll'), ''));
            }
            fold.append(...found.map((exhibit) => this.addRow({ tab, group, exhibit }, this.labelOf(exhibit.id).name, exhibit.id)));
            return [fold];
        }));
        this.groups.replaceChildren(...folds.length ? folds : [element('p', 'show-none', this.text('TS:ShowNothing'))]);
        this.groups.scrollTop = 0;
        this.mark();
    }
    private addRow(pick: Pick, name: string, code: string): HTMLButtonElement {
        const node = element('button', pick.exhibit ? 'show-item' : 'show-item show-all', element('span', '', name));
        node.type = 'button';
        if (code) {
            node.append(element('small', '', code));
        }
        node.title = code ? `${name} (${code})` : name;
        node.addEventListener('click', () => this.onPick(pick));
        this.rows.push({ pick, node });
        return node;
    }
    private mark(): void {
        for (const { pick, node } of this.rows) {
            const isSelected = this.isSelected(pick);
            press(node, isSelected);
            if (isSelected) {
                node.closest('details')!.open = true;
                node.scrollIntoView({ block: 'nearest' });
            }
        }
    }
    private fits(id: string, words: readonly string[]): boolean {
        const { name, others } = this.labelOf(id), all = foldText([id, name, ...others].join(' '));
        return words.every((word) => all.includes(word));
    }
}
/** Without capital letters and accents. */
export function foldText(text: string): string {
    return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}
