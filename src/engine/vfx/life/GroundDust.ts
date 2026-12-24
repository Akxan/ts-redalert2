import { Surface } from "../core/GroundModel";
import type { VfxContext } from "../core/VfxContext";
import type { LifeTypes } from "./LifeTypes";
/** Above this wetness the ground holds its dust. */
const DAMP = 0.35;
/** Water of this depth in a crater splashes like a lake. */
const DEEP = 3;
/** What a knock on the ground raises: dust in its colour, snow powder, mud or a splash, as ground and weather have it. */
export class GroundDust {
    constructor(private ctx: VfxContext, private types: LifeTypes) { }
    /**
     * One puff that moves with the given speed.
     * @param surface What lies there, if it is something else than the bare ground
     */
    puff(x: number, z: number, vx: number, vy: number, vz: number, surface: Surface = this.ctx.ground.surfaceAt(x, z)): void {
        const { ground, terrain, weather, particles, kit, random, palette } = this.ctx;
        const y = ground.groundY(x, z);
        const pool = ground.poolDepth(x, z, y);
        if (surface === Surface.Water || pool > DEEP) {
            if (random.chance(0.35)) {
                kit.splash(x, y + pool, z, random.range(0.4, 1));
            }
        }
        else if (surface === Surface.Snow || terrain.snowAt(x, z) > 0.3) {
            particles.spawn(this.types.haze, x, y, z, vx, vy, vz, 1, palette.row("snow"));
        }
        else if (weather.wetness > DAMP || pool > 1) {
            if (random.chance(0.5)) {
                particles.spawn(kit.droplet, x, y + 4, z, vx, vy + 160, vz, 1, surface === Surface.Hard ? -1 : palette.row("dust"));
            }
        }
        else {
            particles.spawn(this.types.haze, x, y, z, vx, vy, vz, 1, kit.surfaceRow(surface));
        }
    }
}
