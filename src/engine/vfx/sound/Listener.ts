import type { ViewWindow } from "../core/ViewWindow";
/** Nothing comes from one side only, that is unpleasant with headphones. */
const WIDEST_PAN = 0.75;
/** What is left at the edge of the view. */
const EDGE = 0.6;
/** Seconds that sound needs for a pixel at zoom 1, a third of a second for hundred metres. */
const SLOWNESS = 0.000486;
/** Hears the battlefield from the middle of the view. */
export class Listener {
    /** No sound may tell what lies under the shroud. */
    isRevealed: (x: number, z: number) => boolean = () => true;
    constructor(private view: ViewWindow) { }
    getPan(x: number, z: number): number {
        const { view } = this;
        const side = (view.toScreenX(x, z) - view.centerX) / Math.max(1, view.halfWidth);
        return Math.max(-1, Math.min(1, side)) * WIDEST_PAN;
    }
    /** Pixels from the edge of the view, 0 inside of it. */
    getOutside(x: number, y: number, z: number): number {
        const { view } = this;
        return Math.max(0, Math.abs(view.toScreenX(x, z) - view.centerX) - view.halfWidth, Math.abs(view.toScreenY(x, y, z) - view.centerY) - view.halfHeight);
    }
    /** Seconds that sound needs until it comes into the view. What one sees is heard in its moment. @param outside Pixels, see `getOutside` */
    getLag(outside: number): number {
        return outside * SLOWNESS;
    }
    /** How much air is between the player and the battle: none until he zooms out. */
    get height(): number {
        return Math.max(0, 1 - this.view.zoom);
    }
    /**
     * Loudness by distance: 1 in the middle of the view, 0 from `reach` pixels outside of it on and under the shroud.
     * Things look smaller when the player zooms out, and are quieter as well.
     */
    getNearness(x: number, y: number, z: number, reach: number): number {
        const { view } = this;
        const dx = Math.abs(view.toScreenX(x, z) - view.centerX);
        const dy = Math.abs(view.toScreenY(x, y, z) - view.centerY);
        const outside = this.getOutside(x, y, z);
        if (outside >= reach || !this.isRevealed(x, z)) {
            return 0;
        }
        const inside = Math.min(1, Math.max(dx / Math.max(1, view.halfWidth), dy / Math.max(1, view.halfHeight)));
        return (1 - (1 - EDGE) * inside) * (1 - outside / reach) * Math.min(1, view.zoom);
    }
}
