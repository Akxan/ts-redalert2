import { AnimProps } from '@/engine/AnimProps';
import type { Point } from '@/engine/vfx/energy/ScreenLine';
import { clearPuffSheets } from '@/engine/vfx/energy/PixelPuffs';
import { SmokeFx, type SmokeLook } from '@/engine/vfx/energy/SmokeFx';
/** Column of smoke above something that is badly damaged. The wind bends it. */
export class DamageSmokeFx extends SmokeFx {
    static clearTextureCache(): void {
        clearPuffSheets();
    }
    constructor(private gameObject: any, private smokeArt: any, private shpFile: any, palette: any, gameSpeed: any) {
        super('fx_damage_smoke', shpFile, palette, gameSpeed);
    }
    protected createLook(): SmokeLook {
        const { art } = this.smokeArt;
        const { rate: frameRate, frameCount } = new AnimProps(art, this.shpFile);
        const rate = (art.getBool('Normalized') ? 2 : 1) * Math.max(1, frameRate);
        return {
            rate: rate / 10,
            seconds: (2 * frameCount) / Math.max(1, frameRate),
            images: frameCount,
            rise: 9 * rate,
            density: 0.9,
            fadesFrom: 0.25,
            isFloor: false,
        };
    }
    protected getSource(): Point {
        const { x, y, z } = this.gameObject.position.worldPosition;
        const offset = this.gameObject.rules.damageSmokeOffset;
        return { x: x + offset.x, y: y + offset.y, z: z + offset.z };
    }
}
