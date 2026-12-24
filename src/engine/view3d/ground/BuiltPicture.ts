import type { GroundModel } from '@/engine/vfx/core/GroundModel';
import { snowLand } from '@/engine/vfx/snow/SnowLand';
import { Coords } from '@/game/Coords';
const TILE = Coords.LEPTONS_PER_TILE;
/**
 * Where buildings stand and low bridges begin, one value per cell. Nothing grows through their floors. It is a part of the
 * picture of the moved snow, because the shader of the land has no texture to spare.
 */
export class BuiltPicture {
    private version = -1;
    constructor(private readonly ground: GroundModel) {
        this.update();
    }
    update(): void {
        const { ground } = this, { field } = snowLand;
        if (field && ground.version !== this.version) {
            this.version = ground.version;
            for (let ry = 0, i = 0; ry < ground.height; ry++) {
                for (let rx = 0; rx < ground.width; rx++, i++) {
                    const x = (rx + 0.5) * TILE, z = (ry + 0.5) * TILE;
                    // On the deck of a low bridge the ground below it counts as hard.
                    const isBridge = ground.surfaceAt(x, z, ground.mapY(x, z)) !== ground.surfaceOf(i);
                    field.setBuilt(rx, ry, ground.hasRoof(x, z) || isBridge ? 255 : 0);
                }
            }
            field.sendBuilt();
        }
    }
}
