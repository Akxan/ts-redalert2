import type { Strings } from '@/data/Strings';
import { GraphicsState, type GraphicsHealth, type UnseenMatch } from '@/engine/gfx/recovery/GraphicsHealth';
import { NoticeBox } from '@/gui/shell/parts';
/** Milliseconds for which the note about the lower quality stays. */
const NOTE_TIME = 14000;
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
                this.show(createBlockedBox(strings, ways, match?.isSaved ? strings.get('TS:GraphicsMatchSaved') : undefined));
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
        this.note.show([]);
        this.element?.remove();
        this.element = element;
        if (element) {
            this.parent.appendChild(element);
        }
    }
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
