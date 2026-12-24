import type { MenuPage } from './MenuPage';
/** Deeper into the menu, or one step out of it. */
export type Way = 'in' | 'back';
export interface PageLayer {
    /** Grows with every page that is opened: the same number is the same page, only with other contents. */
    readonly visit: number;
    readonly page: MenuPage;
    readonly way: Way;
    /** It fades and does nothing any more. */
    readonly isLeaving: boolean;
    /** Made for the frame with the red column. */
    readonly isOld: boolean;
}
export interface ShellState {
    /** The last one is the page in view, others are on their way out. */
    readonly layers: readonly PageLayer[];
    /** Another page has been asked for and is not there yet: the present one stays in view, but takes no clicks. */
    readonly isWaiting: boolean;
    /** A match begins: everything fades but the ruler. */
    readonly isDeparting: boolean;
}
/** Which pages the frame shows. The order of calls decides, not the time they take. */
export class ShellModel {
    private state: ShellState = { layers: [], isWaiting: false, isDeparting: false };
    private readonly listeners = new Set<() => void>();
    private visit = 0;
    private way: Way = 'in';
    private isPassing = false;
    readonly get = (): ShellState => this.state;
    readonly subscribe = (listener: () => void): (() => void) => {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    };
    get current(): PageLayer | undefined {
        const { layers } = this.state, layer = layers[layers.length - 1] as PageLayer | undefined;
        return layer?.isLeaving ? undefined : layer;
    }
    get isNew(): boolean {
        return this.current?.visit !== this.visit;
    }
    /** From now on a page that is shown is another one. */
    beginVisit(way: Way): void {
        this.visit++;
        this.way = way;
        if (this.current && !this.state.isWaiting) {
            this.set({ isWaiting: true });
        }
    }
    /** Pages that are only passed on the way somewhere else are not shown. */
    pass(isPassing: boolean): void {
        this.isPassing = isPassing;
    }
    show(page: MenuPage, isOld = false): void {
        if (this.state.isDeparting || this.isPassing) {
            return;
        }
        const layer: PageLayer = { visit: this.visit, page, way: this.isNew ? this.way : this.current!.way, isLeaving: false, isOld };
        const others = this.isNew ? this.leaving() : this.state.layers.slice(0, -1);
        this.set({ layers: [...others, layer], isWaiting: false });
    }
    /** Takes the page away before there is another one. */
    leave(): void {
        this.set({ layers: this.leaving(), isWaiting: false });
    }
    /** The page has faded. */
    drop(visit: number): void {
        const layers = this.state.layers.filter((layer) => !(layer.isLeaving && layer.visit === visit));
        if (layers.length !== this.state.layers.length) {
            this.set({ layers });
        }
    }
    depart(): void {
        this.set({ isDeparting: true });
    }
    private leaving(): PageLayer[] {
        return this.state.layers.map((layer) => (layer.isLeaving ? layer : { ...layer, isLeaving: true }));
    }
    private set(change: Partial<ShellState>): void {
        this.state = { ...this.state, ...change };
        this.listeners.forEach((listener) => listener());
    }
}
