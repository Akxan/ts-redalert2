import { toV } from '../geo';
import type { FlatWorld } from '../MapPilot';
import type { MapPainter, MapScene } from './MapPainter';
/** The world on the ready picture. It was taken from the relief: this part of the world from straight above, one pixel per map pixel, in the light of the main menu and without clouds. */
export const FLAT_WORLD: FlatWorld = { width: 1280, top: toV(78), bottom: toV(-58) };
/** Without a graphics card there is one ready picture of the whole world from straight above. It is pushed to and fro under the page. */
export class StillPainter implements MapPainter {
    readonly element = document.createElement('div');
    readonly isFlat = true;
    readonly heightAt = (): number => 0;
    readonly isBusy = false;
    private unit = 2;
    private height = 0;
    /** @returns With a picture, or in the plain colour of the night when even that one does not come */
    static async create(): Promise<StillPainter> {
        const painter = new StillPainter();
        try {
            const { default: url } = await import('../data/still.webp'), picture = new Image();
            picture.src = url;
            await picture.decode();
            painter.element.style.backgroundImage = `url("${url}")`;
        }
        catch (error) {
            console.warn('The map has no picture', error);
        }
        return painter;
    }
    private constructor() {
        this.element.className = 'world-still';
    }
    resize(_width: number, height: number, unit: number): void {
        this.height = height;
        this.unit = unit;
    }
    /** Countries cannot shine on a ready picture. */
    light(): void { }
    paint({ lens, light }: MapScene, hasMoved: boolean): void {
        const { style } = this.element, { unit } = this;
        if (hasMoved) {
            const x = lens.anchorX - lens.u * lens.scale, y = this.height - lens.anchorY - (lens.v - FLAT_WORLD.top) * lens.scale;
            style.backgroundSize = `${lens.scale * unit}px auto`;
            style.backgroundPosition = `${Math.round(x) * unit}px ${Math.round(y) * unit}px`;
        }
        style.setProperty('--night', light.dim.toFixed(2));
        style.setProperty('--words', light.shade.toFixed(2));
    }
    /** It costs nothing while a match is played: it stays as it is. */
    copyTo(): boolean {
        return false;
    }
    dispose(): void {
        this.element.remove();
    }
}
