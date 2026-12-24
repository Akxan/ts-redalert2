import type { FocusTarget, KeyScope } from './MenuKeys';
import type { Direction } from './nearest';
/** Things that lie over the page: open lists first, then questions. */
const LISTS = '.th-options, .select-layer', QUESTIONS = '[role="dialog"], .message-box';
const FOCUSABLE = 'button:not(:disabled):not([tabindex="-1"]), input:not(:disabled):not([type="hidden"]), textarea:not(:disabled), select:not(:disabled), a[href], [tabindex="0"]';
interface PageScopeActions {
    goBack(): void;
    isBusy(): boolean;
}
/** Finds in the document what the keys of the menu work on. */
export class PageScope implements KeyScope {
    constructor(private readonly root: HTMLElement, private readonly actions: PageScopeActions) { }
    isCovered(): boolean {
        return !!this.cover;
    }
    /** New questions and all lists hear the key themselves. The old message box does not: its last button is the one that changes nothing. */
    closeCover(): void {
        this.cover?.querySelector<HTMLElement>('.message-box-footer > :last-child')?.click();
    }
    targets(): FocusTarget[] {
        return findFocusable(this.cover ?? this.root).map((element) => ({
            rect: element.getBoundingClientRect(),
            hasFocus: element === document.activeElement,
            focus: () => {
                // Whoever moves without a mouse has to see where he is.
                element.focus({ preventScroll: true, focusVisible: true } as FocusOptions);
                element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            },
        }));
    }
    needsArrow(direction: Direction): boolean {
        const element = document.activeElement, isSideways = direction === 'left' || direction === 'right';
        if (element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) {
            return true;
        }
        return element instanceof HTMLInputElement && isSideways && !['checkbox', 'radio', 'button', 'file'].includes(element.type);
    }
    goBack(): void {
        this.actions.goBack();
    }
    confirm(): void {
        this.root.querySelector<HTMLElement>('.shell-page:not([inert]) .shell-primary')?.click();
    }
    isBusy(): boolean {
        return this.actions.isBusy();
    }
    /** The topmost thing over the page. */
    get cover(): HTMLElement | undefined {
        const place = this.root.closest('#ra2web-root') ?? document;
        for (const kind of [LISTS, QUESTIONS]) {
            const open = [...place.querySelectorAll<HTMLElement>(kind)].filter(isReachable);
            if (open.length) {
                return open[open.length - 1];
            }
        }
        return undefined;
    }
}
export function findFocusable(place: HTMLElement): HTMLElement[] {
    return [...place.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(isReachable);
}
function isReachable(element: HTMLElement): boolean {
    return element.getClientRects().length > 0 && !element.closest('[inert]');
}
