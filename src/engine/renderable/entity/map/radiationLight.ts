import { mixPoison } from '@/engine/vfx/core/poisonColors';
interface RadiationRules {
    radColor: readonly number[];
    radLightFactor: number;
    radTintFactor: number;
}
/** What the light of a tile gets, see `Lighting.addTileLight`. */
export interface TileLight {
    intensity: number;
    red: number;
    green: number;
    blue: number;
}
/** Rules without a change have this one. It stood for a tile that got brighter, dead land gets darker. */
const USUAL_FACTOR = 0.1;
const DARKENING = 0.34;
/** How much of its colour the light gets, and what the others lose. */
const GAIN = 2.1;
const LOSS = 0.85;
/**
 * Light of contaminated ground in the classic view: dark, with the acid colour of the poison. A plain green would only make
 * a meadow look fresher. The 3D view needs none of it, the land itself glows there.
 * @param share 0 to 1, how strong the radiation is
 */
export function getRadiationLight({ radColor: [red, green, blue], radLightFactor, radTintFactor }: RadiationRules, share: number): TileLight {
    const { body } = mixPoison(red << 16 | green << 8 | blue), tint = share * radTintFactor;
    const channel = (part: number) => (part * part * (GAIN + LOSS) - LOSS) * tint;
    return { intensity: -DARKENING * radLightFactor / USUAL_FACTOR * share, red: channel(body.r), green: channel(body.g), blue: channel(body.b) };
}
