import type { Strings } from '@/data/Strings';
import { askForContext, type Answer } from '@/engine/gfx/recovery/askForContext';
import { GraphicsState, type GraphicsHealth, type UnseenMatch } from '@/engine/gfx/recovery/GraphicsHealth';
/** Milliseconds for which the note about the lower quality stays. */
const NOTE_TIME = 14000;
/** Seconds for which Chrome shuts out a page, and between two questions whether it still does. */
const BLOCK_SECONDS = 120, ASK_SECONDS = 3;
type Texts = Pick<Strings, 'get'>;
/**
 * What the player can do when the browser gives no picture any more, the most promising first.
 * @param isShutOut True if the browser is only angry with this page, and not without a graphics card
 */
export function listWaysOut(strings: Texts, isShutOut: boolean): string[] {
    const quit = strings.get('TS:GraphicsQuit'), reload = strings.get('TS:GraphicsReload');
    return isShutOut ? [reload, quit] : [quit, reload];
}
/**
 * The box that explains why there is no picture. Also for a page that did not get one at all.
 *
 * It has no button for reloading: Chrome goes on refusing if the page reloads itself, also after a click. It gives in only
 * if the player uses the button or the keys of the browser.
 * @param more What there is to say after the ways out
 */
export function createBlockedBox(strings: Texts, ways: readonly string[], more?: string): HTMLElement {
    const title = strings.get('TS:GraphicsBlocked');
    const content = make('div', 'message-box-content', make('p', '', strings.get('TS:GraphicsBlockedWhy')), make('ol', '', ...ways.map((way) => make('li', '', way))));
    if (more) {
        content.append(make('p', '', more));
    }
    const box = make('div', 'message-box message-box-error', make('div', 'message-box-title', title), content);
    box.setAttribute('role', 'alertdialog');
    box.setAttribute('aria-label', title);
    return make('div', 'graphics-notice graphics-notice-cover', box);
}
/**
 * Tells the player what has become of the picture. Plain HTML over the canvas: without a graphics card nothing else can
 * be seen, and browsers paint a canvas that has lost its picture white.
 */
export class GraphicsNotice {
    private element?: HTMLElement;
    private timer?: ReturnType<typeof setTimeout>;
    private stopCounting?: () => void;
    constructor(private readonly parent: HTMLElement, private readonly strings: Texts, private readonly health: GraphicsHealth) {
        health.state.onChange.subscribe(this.handleChange);
        if (health.isBroken) {
            this.handleChange(health.state.value);
        }
    }
    dispose(): void {
        this.health.state.onChange.unsubscribe(this.handleChange);
        this.show(undefined);
    }
    private readonly handleChange = (state: GraphicsState): void => {
        const { strings, health: { match, passesByItself } } = this;
        switch (state) {
            case GraphicsState.Lost:
                this.show(createLostCover(strings, match));
                break;
            case GraphicsState.Blocked: {
                const ways = listWaysOut(strings, passesByItself);
                if (passesByItself) {
                    ways.unshift(strings.get(match?.isHeld ? 'TS:GraphicsWaitMatch' : 'TS:GraphicsWait'));
                }
                const box = createBlockedBox(strings, ways, match?.isSaved ? strings.get('TS:GraphicsMatchSaved') : undefined);
                this.show(box);
                this.stopCounting = passesByItself ? countDown(box, strings) : undefined;
                break;
            }
            case GraphicsState.Careful:
                this.show(make('div', 'graphics-notice graphics-notice-note toasts', make('div', 'toast', strings.get('TS:GraphicsCareful'))));
                this.timer = setTimeout(() => this.show(undefined), NOTE_TIME);
                break;
            default:
                this.show(undefined);
        }
    };
    private show(element: HTMLElement | undefined): void {
        clearTimeout(this.timer);
        this.stopCounting?.();
        this.stopCounting = undefined;
        this.element?.remove();
        this.element = element;
        if (element) {
            element.setAttribute('role', element.getAttribute('role') ?? 'status');
            this.parent.appendChild(element);
        }
    }
}
/**
 * For a page that got no picture when it was opened. If the browser has only shut it out for a while, it asks again and again,
 * and opens the page anew as soon as it may draw.
 */
export function showBlockedPage(parent: HTMLElement, strings: Texts, isShutOut: boolean, ask: () => Answer = askForContext,
    reload: () => void = () => window.location.reload()): () => void {
    const ways = [...isShutOut ? [strings.get('TS:GraphicsWaitPage')] : [], ...listWaysOut(strings, isShutOut), strings.get('TS:GraphicsUpdate')];
    const box = createBlockedBox(strings, ways);
    parent.append(box);
    return isShutOut ? countDown(box, strings, () => {
        const { isGranted } = ask();
        if (isGranted) {
            reload();
        }
        return isGranted;
    }) : () => { };
}
/**
 * Tells how long it still takes, in the title of the box.
 * @param isOver Is asked every few seconds
 * @returns Ends it
 */
function countDown(box: HTMLElement, strings: Texts, isOver?: () => boolean): () => void {
    const left = make('span', 'graphics-notice-left'), begin = performance.now();
    let asked = 0;
    const show = (): void => {
        const seconds = Math.floor((performance.now() - begin) / 1000);
        left.textContent = seconds < BLOCK_SECONDS ? strings.get('TS:GraphicsWaitLeft', BLOCK_SECONDS - seconds) : strings.get('TS:GraphicsWaitSoon');
        if (isOver && seconds - asked >= ASK_SECONDS) {
            asked = seconds;
            if (isOver()) {
                clearInterval(timer);
            }
        }
    };
    const timer = setInterval(show, 1000);
    box.querySelector('.message-box-title')?.append(left);
    show();
    return () => clearInterval(timer);
}
function createLostCover(strings: Texts, match: UnseenMatch | undefined): HTMLElement {
    const panel = make('div', 'splash-panel', make('div', 'splash-emblem'), make('div', 'splash-text', strings.get('TS:GraphicsLost')));
    if (match) {
        panel.append(make('div', 'graphics-notice-match', strings.get(match.isHeld ? 'TS:GraphicsMatchHeld' : 'TS:GraphicsMatchRuns')));
    }
    panel.append(make('div', 'splash-bar splash-bar-busy', make('div', 'splash-bar-track', make('div', 'splash-bar-fill'))));
    return make('div', 'graphics-notice graphics-notice-cover', panel);
}
function make(tag: string, className: string, ...children: (Node | string)[]): HTMLElement {
    const element = document.createElement(tag);
    element.className = className;
    element.append(...children);
    return element;
}
