import { element } from '@/tools/models/elements';
/** Covers the empty page until its map can be seen. */
export interface Plate {
    readonly element: HTMLElement;
    /** Resolves when it can be seen. While a map loads, the page has no time left to bring a picture in. */
    readonly ready?: Promise<void>;
    /** @param share How much is there, 0 to 1 */
    show(share: number): void;
    leave(): void;
}
export class LoadingPlate implements Plate {
    private readonly bar = element('progress');
    readonly element: HTMLElement;
    constructor(label: string) {
        this.bar.max = 1;
        this.element = element('div', 'world-loading', element('span', '', label), this.bar);
    }
    show(share: number): void {
        this.bar.value = share;
    }
    /** The first two pictures take longest: everything is brought to the graphics card for them. */
    leave(): void {
        requestAnimationFrame(() => requestAnimationFrame(() => this.element.remove()));
    }
}
