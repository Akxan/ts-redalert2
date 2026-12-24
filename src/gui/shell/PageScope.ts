import type { FocusTarget, KeyScope } from './MenuKeys';
import type { Direction } from './nearest';
/** Things that lie over the page: open lists first, then questions. */
const LISTS = '.th-options, .select-layer', QUESTIONS = '[role="dialog"]';
const FOCUSABLE = 'button:not(:disabled):not([tabindex="-1"]), input:not(:disabled):not([type="hidden"]), textarea:not(:disabled), select:not(:disabled), a[href], [tabindex="0"]';
/** Kinds of fields in which nothing can be written. */
const NO_TEXT = new Set(['checkbox', 'radio', 'button', 'file', 'range', 'color', 'submit', 'reset']);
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
    /** Questions and lists hear the key themselves. The old windows of the local network only know a click beside them, that of the uploaded computer players no key once it has lost the focus. */
    closeCover(): void {
        this.cover?.closest<HTMLElement>('.lan-dialog-overlay, .bot-upload-dialog-overlay')?.click();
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
        return element instanceof HTMLInputElement && isSideways && (element.type === 'range' || this.isWriting());
    }
    isWriting(): boolean {
        return isForText(document.activeElement);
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
        return this.findLast(LISTS) ?? this.question;
    }
    /** The topmost thing that has to be answered. */
    get question(): HTMLElement | undefined {
        return this.findLast(QUESTIONS);
    }
    private findLast(kind: string): HTMLElement | undefined {
        const open = [...(this.root.closest('#ra2web-root') ?? document).querySelectorAll<HTMLElement>(kind)].filter(isReachable);
        return open[open.length - 1];
    }
}
/** Can something be written in it? */
export function isForText(element: Element | null): boolean {
    return element instanceof HTMLTextAreaElement || (element instanceof HTMLInputElement && !NO_TEXT.has(element.type));
}
export function findFocusable(place: HTMLElement): HTMLElement[] {
    return [...place.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(isReachable);
}
function isReachable(element: HTMLElement): boolean {
    return element.getClientRects().length > 0 && !element.closest('[inert]');
}
