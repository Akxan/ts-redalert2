import type { Strings } from '@/data/Strings';
import { askForContext, type Answer } from '@/engine/gfx/recovery/askForContext';
import { GraphicsState, type GraphicsHealth, type UnseenMatch } from '@/engine/gfx/recovery/GraphicsHealth';
import { NoticeBox } from '@/gui/shell/parts';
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
 * The box that explains why there is no picture any more.
 *
 * It has no button for reloading: Chrome goes on refusing if the page reloads itself, also after a click. It gives in only
 * if the player uses the button or the keys of the browser.
 * @param more What there is to say after the ways out
 */
function createBlockedBox(strings: Texts, ways: readonly string[], more?: string): HTMLElement {
    const saying = make('div', 'th-saying', make('p', '', strings.get('TS:GraphicsBlockedWhy')), make('ol', '', ...ways.map((way) => make('li', '', way))));
    if (more) {
        saying.append(make('p', '', more));
    }
    return createCover('error', strings.get('TS:GraphicsBlocked'), saying);
}
/**
 * Tells the player what has become of the picture. Plain HTML over the canvas: without a graphics card nothing else can
 * be seen, and browsers paint a canvas that has lost its picture white.
 */
export class GraphicsNotice {
    private readonly note = new NoticeBox();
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
                this.stopCounting = passesByItself ? countDown(box.querySelector('h2'), strings) : undefined;
                break;
            }
            case GraphicsState.Careful:
                this.show(undefined);
                this.note.show([strings.get('TS:GraphicsCareful')]);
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
        this.note.show([]);
        this.element?.remove();
        this.element = element;
        if (element) {
            this.parent.appendChild(element);
        }
    }
}
/**
 * For a page that got no picture when it was opened, because the browser has shut it out for a while: asks again and again, and
 * opens the page anew as soon as it may draw.
 * @param title Where the time that is left is written
 * @returns Ends it
 */
export function openWhenAllowed(title: Element | null, strings: Texts, ask: () => Answer = askForContext, reload: () => void = () => window.location.reload()): () => void {
    return countDown(title, strings, () => {
        const { isGranted } = ask();
        if (isGranted) {
            reload();
        }
        return isGranted;
    });
}
/**
 * Tells how long it still takes, behind the title.
 * @param isOver Is asked every few seconds
 * @returns Ends it
 */
function countDown(title: Element | null, strings: Texts, isOver?: () => boolean): () => void {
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
    title?.append(left);
    show();
    return () => clearInterval(timer);
}
function createLostCover(strings: Texts, match: UnseenMatch | undefined): HTMLElement {
    const saying = make('div', 'th-saying');
    if (match) {
        saying.append(make('p', '', strings.get(match.isHeld ? 'TS:GraphicsMatchHeld' : 'TS:GraphicsMatchRuns')));
    }
    saying.append(make('div', 'th-progress busy', make('i', '')));
    return createCover('wait', strings.get('TS:GraphicsLost'), saying);
}
/** Looks like a question of the menus, but React does not have to be alive for it. */
function createCover(kind: 'error' | 'wait', title: string, saying: HTMLElement): HTMLElement {
    const box = make('div', `th-plate th-question ${kind}`, make('h2', '', title), saying);
    box.setAttribute('role', kind === 'error' ? 'alertdialog' : 'status');
    box.setAttribute('aria-label', title);
    return make('div', 'graphics-notice graphics-notice-cover', box);
}
function make(tag: string, className: string, ...children: (Node | string)[]): HTMLElement {
    const element = document.createElement(tag);
    element.className = className;
    element.append(...children);
    return element;
}
