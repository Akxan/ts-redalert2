import type { PageScope } from './PageScope';
/** While a question lies over the page it has the keys, and nothing behind it can be reached. Afterwards the focus goes back to where it was. */
export class CoverWatch {
    private readonly observer = new MutationObserver(() => this.look());
    private cover?: HTMLElement;
    private lastFocus?: HTMLElement;
    /** @param page Everything that is behind a question. A question may also stand in it */
    constructor(private readonly scope: Pick<PageScope, 'cover'>, private readonly page: HTMLElement) { }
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
        const { cover } = this.scope;
        if (target instanceof HTMLElement && this.page.contains(target) && !cover?.contains(target)) {
            this.lastFocus = target;
        }
    };
    private look(): void {
        const { cover } = this.scope;
        if (cover === this.cover) {
            return;
        }
        this.cover = cover;
        this.page.inert = !!cover && !this.page.contains(cover);
        if (cover) {
            if (!cover.contains(document.activeElement)) {
                cover.querySelector<HTMLElement>('input, button')?.focus({ preventScroll: true });
            }
        }
        else if (!this.page.contains(document.activeElement) && this.lastFocus?.isConnected) {
            this.lastFocus.focus({ preventScroll: true });
        }
    }
}
