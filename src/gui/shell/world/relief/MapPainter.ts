import type { Place } from '../geo';
import type { Lens } from '../MapCamera';
import type { NationId, NationSide } from '../nations';
/** Light on the map. The map lets these numbers glide from one page to the next. */
export interface MapLight {
    /** 1: it is night everywhere. */
    dim: number;
    /** Part of the sky that has clouds. */
    clouds: number;
    /** How much darker the left side is. */
    shade: number;
    /** Lines of the degrees on the sea. */
    grid: number;
    /** Strength of the lamp. */
    lamp: number;
    /** How brightly the countries shine that have been chosen, and those from before. */
    nations: number;
    former: number;
}
/** A pool of light in the night. Its place is in picture pixels, y grows downwards. */
export interface Lamp {
    x: number;
    y: number;
    /** In parts of the height of the picture. */
    size: number;
    power: number;
}
export interface MapScene {
    readonly lens: Lens;
    readonly light: Readonly<MapLight>;
    readonly lamp: Readonly<Lamp>;
    readonly sun: Place;
    /** Seconds; clouds and glints on the water hang on it. */
    readonly time: number;
}
export interface LitNation {
    readonly id: NationId;
    readonly side: NationSide;
}
/** Draws the land under everything else. */
export interface MapPainter {
    readonly element: HTMLElement;
    /** It can only show the map from straight above and without relief. */
    readonly isFlat: boolean;
    /** Height of the land at a place, 0..1. */
    readonly heightAt: (lon: number, lat: number) => number;
    /** The graphics card still works on the last picture: a weak one gets fewer pictures, never a queue of them. */
    readonly isBusy: boolean;
    /** @param unit Page pixels per picture pixel */
    resize(width: number, height: number, unit: number): void;
    /** From now on these countries shine; those from before become the former ones. */
    light(nations: readonly LitNation[]): void;
    /** @param hasMoved The camera is not where it was at the last picture */
    paint(scene: MapScene, hasMoved: boolean): void;
    /** Copies the picture that has just been painted: that is only possible at once. @returns Whether there is one */
    copyTo(pen: CanvasRenderingContext2D): boolean;
    dispose(): void;
}
