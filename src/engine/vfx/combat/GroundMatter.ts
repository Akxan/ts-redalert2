import { Surface } from "../core/GroundModel";
import type { VfxContext } from "../core/VfxContext";
import type { CombatPalettes } from "./combatPalettes";
/** Standing water deeper than this splashes instead of raising dust. */
export const SPLASH_DEPTH = 3;
const SNOW_COVER = 0.3;
/** Wetness that only colours the soil, and `Terrain.mudAt` from where on it is mud. */
const DARK = 0.35;
const MUDDY = 0.3;
/** What comes off the ground when something hits it or blows over it. */
export class GroundMatter {
    constructor(private ctx: VfxContext, private palettes: CombatPalettes) { }
    /** Height of the ground without its craters, which the match does not know. */
    getMapY(x: number, z: number): number {
        return this.ctx.ground.groundY(x, z) - this.ctx.terrain.reliefAt(x, z);
    }
    /** Depth of the water in a crater or puddle, 0 on a bridge above it. */
    getPoolDepth(x: number, z: number, y: number): number {
        const { ground, terrain } = this.ctx;
        return ground.floorY(x, z, y) > ground.groundY(x, z) ? 0 : terrain.waterAt(x, z);
    }
    /** On a lake or in a pool. */
    isFlooded(x: number, z: number, y: number): boolean {
        return this.ctx.ground.isAwash(x, z, y) || this.getPoolDepth(x, z, y) > SPLASH_DEPTH;
    }
    /** Height of the surface of the lake or pool. */
    getWaterY(x: number, z: number, y: number): number {
        return this.ctx.ground.floorY(x, z, y) + this.getPoolDepth(x, z, y);
    }
    isSnowy(x: number, z: number, surface: Surface): boolean {
        return (surface === Surface.Snow || this.ctx.terrain.snowAt(x, z) > SNOW_COVER) && !this.isMuddy(x, z, surface);
    }
    /** Soaked earth, also below melting snow: it flies in heavy lumps that stick, and raises no dust. */
    isMuddy(x: number, z: number, surface: Surface): boolean {
        return (surface === Surface.Grass || surface === Surface.Soil || surface === Surface.Snow) && this.ctx.terrain.mudAt(x, z) > MUDDY;
    }
    /** Colour table for lumps and crumbs. */
    getSoilRow(x: number, z: number, surface: Surface): number {
        const { palette, terrain, weather, kit } = this.ctx;
        if (this.isSnowy(x, z, surface)) {
            return palette.row("snow");
        }
        const wet = weather.wetness > DARK || terrain.waterAt(x, z) > 1;
        return this.isMuddy(x, z, surface) || (wet && (surface === Surface.Grass || surface === Surface.Soil)) ? this.palettes.mud : kit.surfaceRow(surface);
    }
    /** Colour table for what a pressure wave drives through the air: dust, sand, snow, spray. */
    getDustRow(x: number, z: number, surface: Surface): number {
        const { palette } = this.ctx;
        if (surface === Surface.Water) {
            return palette.row("steam");
        }
        return this.isSnowy(x, z, surface) ? palette.row("snow") : surface === Surface.Sand ? palette.row("sand") : this.palettes.dust;
    }
    /** Share of the dust of a dry day: wet ground makes none, loose snow always flies. */
    getDustShare(x: number, z: number, surface: Surface): number {
        return this.isSnowy(x, z, surface) ? 1 : this.isMuddy(x, z, surface) ? 0 : Math.max(0, 1 - this.ctx.weather.wetness * 1.6);
    }
}
export function isHard(surface: Surface): boolean {
    return surface === Surface.Hard || surface === Surface.Rock;
}
