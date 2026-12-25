import { createRoot, type Root } from 'react-dom/client';
import { sleep } from '@puzzl/core/lib/async/sleep';
import { PixelTitle } from '@/gui/shell/parts';
import type { LetterTone } from '@/gui/shell/parts/letters';
import { overElement, rootElement } from '@/gui/shell/parts/rootElement';
import './matchCurtain.css';
export interface MatchCurtainOptions {
    /** How the match has ended, in the letters of the page that follows. */
    word?: string;
    tone?: LetterTone;
    /** Width of the bar at the right of the battle: the word stands in the middle of what is left. */
    bar?: number;
}
/** As long as the transitions in matchCurtain.css. */
const SHUT_MS = 240, LIFT_MS = 260;
/** If no page of the menus comes at all, whatever is there instead shall be seen. */
const PATIENCE_MS = 10000;
/**
 * Lies over a battle that is over: darkens it to a third, then covers it, while the match is taken down and the menu is built, and lifts
 * when the first page of the menu stands. So the way out has no empty moment. Questions and notices lie above it.
 */
export class MatchCurtain {
    private readonly element = document.createElement('div');
    private readonly root?: Root;
    private observer?: MutationObserver;
    private timer?: ReturnType<typeof setTimeout>;
    constructor({ word, tone, bar = 0 }: MatchCurtainOptions = {}) {
        const { element } = this;
        element.className = 'match-curtain';
        element.style.setProperty('--bar', `${bar}px`);
        overElement().append(element);
        if (word) {
            this.root = createRoot(element);
            this.root.render(<PixelTitle text={word} size={7.6} tone={tone} level={1}/>);
        }
    }
    /** Nothing of the battle can be seen when it resolves. From then on it waits for the menu. */
    async close(): Promise<void> {
        this.element.classList.add('closed');
        await sleep(SHUT_MS);
        this.observer = new MutationObserver(this.look);
        this.observer.observe(rootElement(), { childList: true, subtree: true });
        this.timer = setTimeout(this.lift, PATIENCE_MS);
        this.look();
    }
    private readonly look = (): void => {
        if (rootElement().querySelector('.shell-page:not(.leaving)')) {
            this.lift();
        }
    };
    readonly lift = (): void => {
        this.observer?.disconnect();
        clearTimeout(this.timer);
        this.element.classList.add('lifted');
        setTimeout(() => {
            this.root?.unmount();
            this.element.remove();
        }, LIFT_MS);
    };
}
/** Two pictures later the word can be seen. A busy computer takes a while for them, a hidden window draws none. */
function untilSeen(most = 2000): Promise<void> {
    return new Promise((resolve) => {
        window.requestAnimationFrame?.(() => window.requestAnimationFrame(() => resolve()));
        setTimeout(resolve, most);
    });
}
/** Waits so long at least from the moment on when it can be seen, and until the announcer has finished, but not forever. */
export async function hearOut(eva: { readonly isSpeaking: boolean } | undefined, least: number, most: number): Promise<void> {
    await untilSeen();
    await sleep(least);
    for (let waited = least; eva?.isSpeaking && waited < most; waited += 100) {
        await sleep(100);
    }
}
