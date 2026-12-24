import type { PageScope } from './PageScope';
/**
 * While a question lies over the page it has the keys, and nothing behind it can be reached. Afterwards the focus goes back to where it was.
 * Open lists look after themselves: a click beside them shall reach what it was meant for.
 */
export class CoverWatch {
    private readonly observer = new MutationObserver(() => this.look());
    private question?: HTMLElement;
    private lastFocus?: HTMLElement;
    /** @param page Everything that is behind a question. A question may also stand in it */
    constructor(private readonly scope: Pick<PageScope, 'question'>, private readonly page: HTMLElement) { }
    /** @param place Where questions appear */
    start(place: HTMLElement): void {
        this.observer.observe(place, { childList: true, subtree: true });
        document.addEventListener('focusin', this.noteFocus);
    }
    stop(): void {
        this.observer.disconnect();
        document.removeEventListener('focusin', this.noteFocus);
        this.page.inert = false;
    }
    private readonly noteFocus = ({ target }: Event): void => {
        if (target instanceof HTMLElement && this.page.contains(target) && !this.scope.question?.contains(target)) {
            this.lastFocus = target;
        }
    };
    private look(): void {
        const { question } = this.scope;
        if (question === this.question) {
            return;
        }
        this.question = question;
        this.page.inert = !!question && !this.page.contains(question);
        if (question) {
            if (!question.contains(document.activeElement)) {
                question.querySelector<HTMLElement>('input, button')?.focus({ preventScroll: true });
            }
        }
        else if (!this.page.contains(document.activeElement) && this.lastFocus?.isConnected) {
            this.lastFocus.focus({ preventScroll: true });
        }
    }
}
