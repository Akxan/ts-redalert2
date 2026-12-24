import { AnimProps } from '@/engine/AnimProps';
import type { Point } from '@/engine/vfx/energy/ScreenLine';
import { clearPuffSheets } from '@/engine/vfx/energy/PixelPuffs';
import { SmokeFx, type SmokeLook } from '@/engine/vfx/energy/SmokeFx';
/** Trail of a rocket, of flying debris or of a ship. */
export class TrailerSmokeFx extends SmokeFx {
    static clearTextureCache(): void {
        clearPuffSheets();
    }
    /**
     * @param pos Followed for as long as the effect lives
     * @param spawnDelayFrames Images of the animation between two puffs
     */
    constructor(private pos: Point, private spawnDelayFrames: number, private smokeArt: any, private shpFile: any, palette: any, gameSpeed: any) {
        super('fx_trailer_smoke', shpFile, palette, gameSpeed);
    }
    protected createLook(): SmokeLook {
        const { art, translucent, translucency } = this.smokeArt;
        const { rate: frameRate, frameCount } = new AnimProps(art, this.shpFile);
        const rate = Math.max(1, frameRate);
        const isFloor = art.getBool('Flat');
        return {
            rate: ((art.getBool('Normalized') ? 2 : 1) * rate) / Math.max(1, this.spawnDelayFrames || 1),
            seconds: frameCount / rate,
            images: frameCount,
            rise: isFloor ? 0 : 12,
            density: translucent ? 1 : 1 - translucency,
            fadesFrom: translucent ? 0.3 : 1,
            isFloor,
        };
    }
    protected getSource(): Point {
        return this.pos;
    }
}
