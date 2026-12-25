import { BridgeOverlayTypes, OverlayBridgeType } from "@/game/map/BridgeOverlayTypes";
import { Surface, type GroundObject } from "../../core/GroundModel";
import type { Underfoot } from "../../core/Underfoot";
import type { VfxContext } from "../../core/VfxContext";
import type { Footing } from "../Footing";
/** Mud that covers the ground, 0 to 1. */
const MUDDY = 0.2;
/** Blood that still runs, 0 to 1: a pool stays above it for about twenty seconds. */
export const FRESH_BLOOD = 0.16;
/** Ore from which on a sole finds nothing but stones. */
const STONY = 0.12;
/** With more snow than this the ground is frozen, as the terrain has it. */
const FREEZING_SNOW = 0.6;
const THAWING_RAIN = 0.3;
const SURFACES: Record<Surface, Underfoot> = {
    [Surface.Soil]: "earth",
    [Surface.Grass]: "grass",
    [Surface.Hard]: "paved",
    [Surface.Rock]: "rock",
    [Surface.Sand]: "sand",
    [Surface.Snow]: "snow",
    [Surface.Water]: "water",
};
/** Snow is grey and heavy in the rain, and thin snow while no new one falls. */
export function isThawing({ ground, weather }: VfxContext): boolean {
    return weather.rain > THAWING_RAIN || (!ground.isSnowy && weather.snow < FREEZING_SNOW && weather.snowfall < 0.05);
}
/** Names what a sole touches at a place, by what the picture shows there. */
export class GroundNames {
    /** Whether the bridge at a tile is made of wood. */
    private wooden = new Map<number, boolean>();
    private version = -1;
    constructor(private ctx: VfxContext) { }
    /** @param footing Must have read this place last */
    name(footing: Footing, x: number, z: number): Underfoot {
        // The topmost layer counts.
        if (footing.water) {
            return "water";
        }
        if (footing.puddle) {
            return "puddle";
        }
        if (footing.blood > FRESH_BLOOD) {
            return "blood";
        }
        if (footing.snow) {
            return footing.slush ? "slush" : "snow";
        }
        // A wet beach is no mud.
        if (footing.mud > MUDDY && footing.surface !== Surface.Sand) {
            return "mud";
        }
        if (!footing.onDeck && this.ctx.ore.richnessAt(x, z) > STONY) {
            return "gravel";
        }
        return footing.surface === Surface.Hard && this.isWooden(x, z) ? "wood" : SURFACES[footing.surface];
    }
    private isWooden(x: number, z: number): boolean {
        const { ground, source: { map } } = this.ctx;
        if (this.version !== ground.version) {
            this.version = ground.version;
            this.wooden.clear();
        }
        const index = ground.indexAt(x, z);
        let isWood = this.wooden.get(index);
        if (isWood === undefined) {
            const tile = map.tiles.getByMapCoords(Math.floor(x / 256), Math.floor(z / 256));
            isWood = !!tile && map.tileOccupation.getObjectsOnTile(tile).some(isWoodenBridge);
            this.wooden.set(index, isWood);
        }
        return isWood;
    }
}
function isWoodenBridge(object: GroundObject & { overlayId?: number }): boolean {
    return !!object.isBridge?.() && BridgeOverlayTypes.getOverlayBridgeType(object.overlayId ?? -1) === OverlayBridgeType.Wood;
}
