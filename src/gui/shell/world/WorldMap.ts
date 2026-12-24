import type { EffectsQuality } from '@/performance/quality/VisualQuality';
import type { IEvent } from '@/util/event';
import type { Place } from './geo';
import type { NationId, NationSide } from './nations';
export type { Place } from './geo';
export type { NationId, NationSide } from './nations';
/** `half`: the sun stands over the east; `night`: everywhere; `morning`: day breaks over the place in view; `dusk`: it ends there. */
export type Daylight = 'half' | 'night' | 'morning' | 'dusk';
/** A place in the window in CSS pixels. */
export interface Point {
    readonly x: number;
    readonly y: number;
}
export interface Box extends Point {
    readonly width: number;
    readonly height: number;
}
/** What the map shows. The finished ones of `mapViews.ts` look as in the design; `lon`, `lat` and `width` are enough for any other. */
export interface MapView extends Place {
    /** Degrees of longitude in the free part of the window. */
    readonly width: number;
    readonly daylight?: Daylight;
    /** Part of the world square in the height of the window. It takes the place of `width` where the map has to look the same in windows of every form. */
    readonly span?: number;
    /** The same, but in the height of the free part, or of two fifths of the window: for something that has to be seen as a whole. */
    readonly freeSpan?: number;
    /** With `width`: never nearer than this part of the world square in the height of the window. */
    readonly minSpan?: number;
    /** Degrees by which the camera leans back from looking straight down. */
    readonly tilt?: number;
    /** Where in the window the place lies, in parts of its size. Otherwise in the middle of the free part. */
    readonly at?: Point;
    /** Where the sun stands, if `daylight` shall not decide it. */
    readonly sun?: Place;
    /** The camera starts fast and comes to rest slowly, as for a quick look. Otherwise it also starts slowly. */
    readonly isQuick?: boolean;
    /** Fronts, convoys and planes. Not wanted where the map is small beside plates. */
    readonly hasWar?: boolean;
    /** Lamp over the place in the night: 1 = as bright as over a battlefield. */
    readonly lamp?: number;
    /** Clouds, 0..1. */
    readonly clouds?: number;
    /** How much darker the left side is, so that words can be read on the bare map. */
    readonly shade?: number;
    /** How well the lines of the degrees can be seen on the sea. */
    readonly grid?: number;
    /** Width of the words that stand on the bare map at the left, in letters (rem): nothing drives over them. */
    readonly words?: number;
    /** The camera leans a little towards the pointer. */
    readonly isLeaning?: boolean;
}
export interface MapLabel {
    readonly title: string;
    readonly text?: string;
}
export interface MapFlag extends Place {
    readonly nation: NationId;
    /** Colour of the player. */
    readonly colour?: string;
    readonly name?: string;
    /** A golden arc joins the first flag to everybody who is ready, a dotted one to the others. Without it there is no arc. */
    readonly isReady?: boolean;
}
export interface MapPoint extends Place {
    /** The maps of the original shine golden, the others only glimmer. */
    readonly isOfficial?: boolean;
}
/**
 * The living map of the world behind every page of the menu. There is one of them as long as there is a menu: pages are laid over it
 * and tell it where to look. All places in the window are CSS pixels.
 */
export interface WorldMap {
    /** Fills the window. Nothing in it takes the pointer. */
    readonly element: HTMLElement;
    /** The camera has moved: whatever stands on a place of the map (ruler, words) has to be laid out again. At most once per picture. */
    readonly onMove: IEvent<WorldMap, void>;
    /** Moves the camera there; a newer flight takes over from where the camera is now. Without a time it jumps. */
    flyTo(view: MapView, ms?: number): void;
    /** The part of the window that is not covered by plates. Without one it is the whole window. */
    setFreePart(rect?: Box): void;
    /** These countries shine in the colour of their side, all others go out. */
    light(nations: readonly { readonly id: NationId; readonly side: NationSide }[], ms?: number): void;
    /** The mark of the chosen place, with words beside it. */
    ring(place?: Place, label?: MapLabel): void;
    /** A line leads to the ring: a golden one from beside a word (the point where the line begins), a dotted one from a picture (its box). */
    lead(from?: Point | Box): void;
    flags(list: readonly MapFlag[]): void;
    /** A point of light for every battlefield. */
    points(list: readonly MapPoint[]): void;
    setDaylight(kind: MapView['daylight'], ms?: number): void;
    /** A point of the window to which the camera leans over a little. Without one it stands straight. Views with `isLeaning` follow the pointer by themselves. */
    leanTo(point?: Point): void;
    /** Where a place lies in the window. */
    pointOf(place: Place): Point;
    /** The place under a point of the window. `turn` counts on beyond 180 degrees, so that a scale does not jump at the date line. */
    placeAt(x: number, y: number): Place & { readonly turn: number };
    setQuality(level: EffectsQuality): void;
    /** While it pauses nothing is drawn and the graphics card is given back: the last picture stays. To be called before a match starts. */
    pause(isPaused: boolean): void;
    /** The window or its scale has changed. */
    resize(): void;
    dispose(): void;
}
