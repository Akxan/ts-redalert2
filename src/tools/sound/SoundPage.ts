import { element, key, press, slider, type Text } from '@/tools/models/elements';
import { foldText } from '@/tools/models/ShowList';
import '@/tools/page/toolPage.css';
import { sortCards, type SoundCard, type SoundEntry, type SoundLine } from './soundCatalog';
import { SOUND_GROUPS, type SoundGroup } from './soundNames';
import { SoundPlayer, type Part, type Playable } from './SoundPlayer';
import { BAR_STEP, drawWave, readPeaks } from './wave';
import './soundPage.css';
export interface SoundPageHost {
    text: Text;
    getOutputScale(): number;
    /** Where an entry can be heard. */
    sourceOf(entry: SoundEntry): Playable;
    onPick?(entry: SoundEntry): void;
}
const TITLES: Record<SoundGroup, string> = {
    weapons: 'TS:SoundWeapons', blasts: 'TS:SoundBlasts', vehicles: 'TS:SoundVehicles', buildings: 'TS:SoundBuildings', nature: 'TS:SoundNature',
    interface: 'TS:SoundInterface', music: 'TS:SoundMusic', voices: 'TS:SoundVoices',
};
/** Cards with more lines take the whole width and set them in columns. */
const MOST_LINES = 9;
const VOLUME = 0.7;
/** A sound on the page. */
interface Chip {
    readonly node: HTMLButtonElement;
    readonly entry: SoundEntry;
    readonly card: SoundCard;
    readonly line: SoundLine;
}
interface Row {
    readonly node: HTMLElement;
    readonly chips: readonly Chip[];
    /** Everything it can be found by. */
    readonly words: string;
}
interface Section {
    readonly node: HTMLElement;
    readonly tab: HTMLButtonElement;
    readonly counts: readonly HTMLElement[];
    readonly cards: readonly { node: HTMLElement; rows: readonly Row[] }[];
}
/** All sounds by who is heard. A click plays one, and what cannot be heard says why. */
export class SoundPage {
    readonly element = element('div', 'tool-page sound-page');
    readonly head = element('header', 'tool-head');
    private readonly search = element('input', 'tool-search');
    private readonly list = element('main', 'sound-list');
    private readonly nothing: HTMLElement;
    private readonly all: HTMLButtonElement;
    private readonly allCount = element('small');
    private readonly onlyAudible: HTMLButtonElement;
    private readonly sections: Section[] = [];
    private readonly chips: Chip[] = [];
    /** Those that can be seen and heard, in their order on the page. */
    private audible: Chip[] = [];
    /** Index of the section that is shown, undefined = all. */
    private tab?: number;
    private hidesSilent = false;
    private current?: Chip;
    private readonly player = new SoundPlayer(VOLUME);
    private readonly playKey: HTMLButtonElement;
    private readonly title = element('b');
    private readonly details = element('small');
    private readonly wave = element('div', 'sound-wave');
    private readonly waves = [element('canvas'), element('canvas', 'sound-heard')] as const;
    private readonly explanation = element('p', 'sound-explanation');
    private part?: Part;
    private frame = 0;
    constructor(parent: HTMLElement, cards: readonly SoundCard[], private readonly host: SoundPageHost) {
        const { search, list, wave, head } = this, { text } = host;
        search.type = 'search';
        search.placeholder = text('TS:SoundSearch');
        search.setAttribute('aria-label', search.placeholder);
        search.spellcheck = false;
        search.addEventListener('input', () => {
            // Whoever looks for something wants to find it everywhere.
            this.tab = search.value.trim() ? undefined : this.tab;
            this.filter();
        });
        this.all = this.createTab(text('TS:SoundAll'), this.allCount, undefined);
        this.onlyAudible = key(text('TS:SoundOnlyAudible'), () => {
            this.hidesSilent = !this.hidesSilent;
            this.filter();
        });
        this.nothing = element('p', 'sound-nothing', text('TS:SoundNothing'));
        list.append(this.createSummary(cards));
        const sorted = sortCards(cards);
        for (const group of SOUND_GROUPS) {
            const own = sorted.filter((card) => card.group === group);
            if (own.length) {
                this.sections.push(this.createSection(group, own));
            }
        }
        list.append(...this.sections.map(({ node }) => node), this.nothing);
        list.addEventListener('click', ({ target }) => {
            const chip = (target as Element).closest<HTMLButtonElement>('.sound-chip');
            if (chip) {
                void this.play(this.chips[Number(chip.dataset.at)]);
            }
        });
        head.append(element('nav', 'tool-tabs', this.all, ...this.sections.map(({ tab }) => tab)), element('div', 'tool-chips', this.onlyAudible), search);
        this.playKey = key(text('TS:SoundPlay'), () => this.player.isPlaying ? this.player.stop() : this.again(), 'sound-play');
        const volume = slider(text('TS:SoundVolume'), (value) => this.player.setVolume(value));
        volume.set(VOLUME);
        wave.append(...this.waves, this.explanation);
        wave.addEventListener('pointerdown', this.seek);
        this.element.append(head, list, element('footer', 'sound-player', this.playKey, element('div', 'sound-now', this.title, this.details), wave,
            element('label', 'sound-volume', text('TS:SoundVolume'), volume.element)));
        this.player.onChange = this.follow;
        this.title.textContent = text('TS:SoundPick');
        this.details.textContent = text('TS:SoundHint');
        parent.append(this.element);
        this.filter();
        this.follow();
        window.addEventListener('keydown', this.handleKey);
        window.addEventListener('keyup', this.keepSpace);
    }
    /** After a change of the window, also of its output scale. */
    readonly resize = (): void => {
        this.drawWaves();
    };
    dispose(): void {
        cancelAnimationFrame(this.frame);
        window.removeEventListener('keydown', this.handleKey);
        window.removeEventListener('keyup', this.keepSpace);
        this.player.dispose();
        this.element.remove();
    }
    private createSummary(cards: readonly SoundCard[]): HTMLElement {
        const { text } = this.host, entries = cards.flatMap(({ lines }) => lines.flatMap((line) => line.entries)), silent = entries.filter(({ needsOriginal }) => needsOriginal).length;
        const say = (name: string) => text(name).replace('#1', String(entries.length - silent)).replace('#2', String(silent));
        return element('p', 'sound-summary', say(silent ? 'TS:SoundSummary' : 'TS:SoundSummaryAll'));
    }
    private createTab(label: string, count: HTMLElement, tab: number | undefined): HTMLButtonElement {
        const node = key(label, () => {
            this.tab = tab;
            this.filter();
            this.list.scrollTop = 0;
        });
        node.append(' ', count);
        return node;
    }
    private createSection(group: SoundGroup, cards: readonly SoundCard[]): Section {
        const title = this.host.text(TITLES[group]), counts = [element('small'), element('small')], own = cards.map((card) => this.createCard(card));
        const node = element('section', 'sound-group', element('h3', '', title, counts[0]), element('div', 'sound-cards', ...own.map(({ node: card }) => card)));
        return { node, counts, cards: own, tab: this.createTab(title, counts[1], this.sections.length) };
    }
    private createCard(card: SoundCard): Section['cards'][number] {
        const { text } = this.host, rows = card.lines.map((line) => this.createRow(card, line));
        const node = element('article', `sound-card${card.lines.length > MOST_LINES ? ' is-wide' : ''}`, element('h4', '', card.owner, ...card.isOwn ? [element('small', '', text('TS:SoundOwn'))] : []),
            element('div', 'sound-lines', ...rows.map((row) => row.node)));
        return { node, rows };
    }
    private createRow(card: SoundCard, line: SoundLine): Row {
        const { text } = this.host, needsOriginal = text('TS:SoundNeedsOriginal'), isMusic = card.group === 'music';
        const chips = line.entries.map((entry) => {
            const node = element('button', `sound-chip${entry.needsOriginal ? ' is-silent' : ''}`, ...isMusic ? [] : [String(entry.number)], element('small', '', showSeconds(entry.seconds)));
            node.type = 'button';
            node.dataset.at = String(this.chips.length);
            node.title = [entry.code, ...entry.needsOriginal ? [needsOriginal] : []].join(' · ');
            node.setAttribute('aria-label', `${card.owner} ${line.use} ${entry.number}`);
            const chip = { node, entry, card, line };
            this.chips.push(chip);
            return chip;
        });
        const node = element('div', 'sound-line', element('span', 'sound-use', line.use), element('span', 'sound-chips', ...chips.map((chip) => chip.node)),
            ...chips.some(({ entry }) => entry.needsOriginal) ? [element('em', '', needsOriginal)] : []);
        return { node, chips, words: foldText([card.owner, line.use, text(TITLES[card.group]), ...line.entries.map(({ words }) => words)].join(' ')) };
    }
    /** Shows what belongs to the tab and to the words in the search field. */
    private filter(): void {
        const { sections, hidesSilent, search, tab } = this, words = foldText(search.value).split(/\s+/).filter(Boolean);
        this.audible = [];
        let total = 0;
        sections.forEach(({ node, counts, cards }, i) => {
            const isOpen = tab === undefined || tab === i;
            let hits = 0;
            for (const { node: card, rows } of cards) {
                let isEmpty = true;
                for (const { node: row, chips, words: all } of rows) {
                    const heard = chips.filter(({ entry }) => !entry.needsOriginal), fits = words.every((word) => all.includes(word)), isShown = fits && (heard.length > 0 || !hidesSilent);
                    row.hidden = !isShown;
                    if (isShown) {
                        isEmpty = false;
                        hits += hidesSilent ? heard.length : chips.length;
                        if (isOpen) {
                            this.audible.push(...heard);
                        }
                    }
                }
                card.hidden = isEmpty;
            }
            node.hidden = !isOpen || !hits;
            counts.forEach((count) => count.textContent = String(hits));
            total += isOpen ? hits : 0;
            press(sections[i].tab, tab === i);
        });
        this.allCount.textContent = String(sections.reduce((sum, { counts: [count] }) => sum + Number(count.textContent), 0));
        press(this.all, tab === undefined);
        press(this.onlyAudible, hidesSilent);
        this.element.classList.toggle('hides-silent', hidesSilent);
        this.nothing.hidden = total > 0;
    }
    private async play(chip: Chip, from: number = 0): Promise<void> {
        const { host, player } = this, { text } = host;
        this.select(chip);
        if (chip.entry.needsOriginal) {
            player.stop();
            this.explain(text('TS:SoundExplain'));
            return;
        }
        try {
            const part = await player.play(host.sourceOf(chip.entry), from);
            if (part && this.current === chip && this.part !== part) {
                this.part = part;
                this.drawWaves();
            }
        }
        catch (error) {
            console.error(`The sound "${chip.entry.code}" cannot be played`, error);
            if (this.current === chip) {
                this.explain(text('TS:SoundFailed'));
            }
        }
    }
    private again(): void {
        const chip = this.current && !this.current.entry.needsOriginal ? this.current : this.audible[0];
        if (chip) {
            void this.play(chip);
        }
    }
    private select(chip: Chip): void {
        const { current, title, details, host } = this, { entry, card, line, node } = chip;
        if (current === chip) {
            return;
        }
        current?.node.classList.remove('is-current');
        current?.node.style.removeProperty('--share');
        this.current = chip;
        node.classList.add('is-current');
        node.scrollIntoView({ block: 'nearest' });
        title.textContent = `${card.owner} · ${line.use}${line.entries.length > 1 ? ` ${entry.number}` : ''}`;
        // The length of the empty stand-in for a spoken line would only mislead.
        details.textContent = [entry.code, ...entry.needsOriginal ? [] : [showSeconds(entry.seconds)]].join(' · ');
        this.explain('');
        this.part = undefined;
        this.drawWaves();
        host.onPick?.(entry);
    }
    private explain(words: string): void {
        this.explanation.textContent = words;
    }
    private drawWaves(): void {
        const { part, waves, wave, host } = this, columns = Math.floor(wave.clientWidth / BAR_STEP), scale = host.getOutputScale();
        const { buffer, start = 0, seconds = 0 } = part ?? {}, style = getComputedStyle(this.element);
        const channels = buffer ? Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i)) : [], rate = buffer?.sampleRate ?? 0;
        const peaks = buffer && columns > 0 ? readPeaks(channels, Math.floor(start * rate), Math.floor((start + seconds) * rate), columns) : new Float32Array(0);
        drawWave(waves[0], peaks, style.getPropertyValue('--fc-steel1'), scale);
        drawWave(waves[1], peaks, style.getPropertyValue('--fc-accent'), scale);
        this.showShare();
    }
    /** Something has begun or ended. While it is heard the line moves on with every frame. */
    private readonly follow = (): void => {
        const { player, playKey, host: { text } } = this;
        cancelAnimationFrame(this.frame);
        playKey.textContent = text(player.isPlaying ? 'TS:SoundStop' : 'TS:SoundPlay');
        playKey.classList.toggle('is-playing', player.isPlaying);
        this.showShare();
        if (player.isPlaying) {
            this.frame = requestAnimationFrame(this.move);
        }
    };
    private readonly move = (): void => {
        this.frame = requestAnimationFrame(this.move);
        this.showShare();
    };
    private showShare(): void {
        const { player, waves, current } = this, share = player.isPlaying ? player.share : 0;
        waves[1].style.clipPath = `inset(0 ${(1 - share) * 100}% 0 0)`;
        current?.node.style.setProperty('--share', String(share));
    }
    private readonly seek = ({ clientX }: PointerEvent): void => {
        const { left, width } = this.wave.getBoundingClientRect(), { current } = this;
        if (current && this.part) {
            void this.play(current, Math.min(0.999, Math.max(0, (clientX - left) / width)));
        }
    };
    /** @param isRow Whether it goes on to the next line of a card */
    private step(by: number, isRow: boolean): void {
        const { audible, current } = this, from = current ? audible.indexOf(current) : -1;
        let to = from < 0 ? 0 : from + by;
        if (isRow && from >= 0) {
            while (audible[to]?.line === current!.line) {
                to += by;
            }
            // Always the first one of the line.
            while (by < 0 && to > 0 && audible[to - 1].line === audible[to].line) {
                to--;
            }
        }
        if (audible[to]) {
            void this.play(audible[to]);
        }
    }
    private readonly handleKey = (event: KeyboardEvent): void => {
        const { target, code } = event, { search } = this;
        if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || target instanceof HTMLInputElement && target !== search) {
            return;
        }
        if (target === search) {
            if (code === 'Enter' && this.audible[0]) {
                // From now on the keys belong to the sounds.
                search.blur();
                void this.play(this.audible[0]);
            }
            else if (code === 'Escape') {
                search.value = '';
                search.blur();
                this.filter();
            }
            return;
        }
        const act = {
            Space: () => event.repeat || this.again(), Escape: () => this.player.stop(), ArrowRight: () => this.step(1, false), ArrowLeft: () => this.step(-1, false),
            ArrowDown: () => this.step(1, true), ArrowUp: () => this.step(-1, true),
        }[code];
        // Without a sound to stop, Escape leads back.
        if (act && (code !== 'Escape' || this.player.isPlaying)) {
            event.preventDefault();
            act();
        }
    };
    /** A key of the page that was clicked last would be pressed again when the space bar comes up. */
    private readonly keepSpace = (event: KeyboardEvent): void => {
        if (event.code === 'Space' && !(event.target instanceof HTMLInputElement)) {
            event.preventDefault();
        }
    };
}
function showSeconds(seconds: number): string {
    return seconds < 60 ? `${seconds.toFixed(1)}s` : `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`;
}
