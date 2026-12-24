import type { MapFlag, MapLabel, Point } from './WorldMap';
/** Map pixels from the ring to its words, beyond its echo, and how far below it they stand when there is no room beside it. */
const ASIDE = 17, BELOW = 14;
const ENTRANCE: [Keyframe[], KeyframeAnimationOptions] = [[{ opacity: 0, transform: 'translateX(-6px)' }, {}], { duration: 200, delay: 90, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'backwards' }];
interface Name {
    readonly element: HTMLElement;
    width: number;
    height: number;
}
/** Words on the map. They are real letters: those on the grid of the map would be too coarse to read. */
export class MapNotes {
    private readonly note = document.createElement('div');
    private readonly title = document.createElement('b');
    private readonly text = document.createElement('span');
    private names: Name[] = [];
    private readonly observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(() => this.measure());
    private width = 0;
    private height = 0;
    /** @param onMeasured Their size has changed, they have to be placed anew */
    constructor(private readonly host: HTMLElement, private readonly onMeasured: () => void) {
        this.note.className = 'world-note';
        this.note.append(this.title, this.text);
        host.append(this.note);
        this.observer?.observe(this.note);
    }
    label(label: MapLabel | undefined, isStill: boolean): void {
        this.title.textContent = label?.title ?? '';
        this.text.textContent = label?.text ?? '';
        this.note.style.visibility = label ? 'visible' : '';
        if (label && !isStill) {
            this.note.getAnimations?.().forEach((animation) => animation.cancel());
            this.note.animate?.(...ENTRANCE);
        }
    }
    flags(flags: readonly MapFlag[]): void {
        this.names.forEach(({ element }) => {
            this.observer?.unobserve(element);
            element.remove();
        });
        this.names = flags.map(({ name }) => {
            const element = document.createElement('div');
            element.className = 'world-name';
            element.textContent = name ?? '';
            element.hidden = !name;
            this.host.append(element);
            this.observer?.observe(element);
            return { element, width: 0, height: 0 };
        });
    }
    /**
     * @param ring Where the ring is, in page pixels
     * @param unit Page pixels per map pixel
     * @param line Height of a line of words
     */
    placeLabel(ring: Point, windowWidth: number, unit: number, line: number): void {
        const { width, height } = this, left = ring.x + ASIDE * unit, hasRoom = left + width < windowWidth - line;
        this.note.style.translate = hasRoom ? sharp(left, ring.y - height / 2) : sharp(windowWidth - width - line * 1.75, ring.y + BELOW * unit);
    }
    /** Beside the flags; where two would lie over each other the lower one gives way downwards. */
    placeNames(places: readonly Point[]): void {
        const taken: { left: number; top: number; right: number; bottom: number }[] = [];
        const order = places.map((_, i) => i).filter((i) => !this.names[i]?.element.hidden).sort((a, b) => places[a].y - places[b].y);
        for (const i of order) {
            const { element, width, height } = this.names[i], left = places[i].x, right = left + width;
            let top = places[i].y;
            for (const other of taken) {
                if (left < other.right && right > other.left && top < other.bottom && top + height > other.top) {
                    top = other.bottom + 2;
                }
            }
            taken.push({ left, top, right, bottom: top + height });
            element.style.translate = sharp(left, top);
        }
    }
    dispose(): void {
        this.observer?.disconnect();
    }
    private measure(): void {
        this.width = this.note.offsetWidth;
        this.height = this.note.offsetHeight;
        for (const name of this.names) {
            name.width = name.element.offsetWidth;
            name.height = name.element.offsetHeight;
        }
        this.onMeasured();
    }
}
/** On whole pixels of the screen, or lines and letters would be blurred. */
function sharp(x: number, y: number): string {
    const ratio = window.devicePixelRatio || 1;
    return `${Math.round(x * ratio) / ratio}px ${Math.round(y * ratio) / ratio}px`;
}
