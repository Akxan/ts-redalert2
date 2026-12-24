import { ChannelType } from "@/engine/sound/ChannelType";
import * as impacts from "./synth/impacts";
import * as weather from "./synth/weather";
import type { Recipe } from "./synth/Wave";
export interface SoundSpec {
    recipe: Recipe;
    channel: ChannelType;
    /** The game plays its explosions with about 0.85. Ambient sounds are louder here because their channel is quieter. */
    volume: number;
    /** How many different ones there are, so that a salvo does not sound like copies. */
    variants: number;
    /** Share by which the pitch varies. */
    spread: number;
    /** Seconds until the next one may start. */
    gap: number;
    /** How far outside of the view it can be heard, in pixels. */
    reach: number;
    /** Rare and important: gets the last free voice and is worth waiting for. */
    major: boolean;
}
function small(recipe: Recipe, volume: number, gap: number, variants = 3): SoundSpec {
    return { recipe, channel: ChannelType.Effect, volume, variants, spread: 0.08, gap, reach: 200, major: false };
}
function big(recipe: Recipe, volume: number, gap: number, channel: ChannelType): SoundSpec {
    return { recipe, channel, volume, variants: 2, spread: 0.1, gap, reach: 700, major: true };
}
const singles = {
    rumbleHuge: { ...big(weather.rumbleHuge, 0.9, 3, ChannelType.Effect), variants: 1 },
    thunderNear: big(weather.thunderNear, 1.5, 1.5, ChannelType.Ambient),
    rumble: big(weather.rumble, 0.55, 0.6, ChannelType.Effect),
    thunderFar: big(weather.thunderFar, 1, 3, ChannelType.Ambient),
    splashBig: small(impacts.splashBig, 0.45, 0.3, 2),
    breechClack: small(impacts.breechClack, 0.45, 0.35),
    glass: small(impacts.glass, 0.4, 0.25),
    metalOnStone: small(impacts.metalOnStone, 0.4, 0.26),
    metalOnSoil: small(impacts.metalOnSoil, 0.45, 0.24),
    stone: small(impacts.stone, 0.55, 0.22),
    wood: small(impacts.wood, 0.42, 0.24),
    flesh: small(impacts.flesh, 0.35, 0.24),
    magazineClick: small(impacts.magazineClick, 0.5, 0.28),
    brassOnStone: small(impacts.brassOnStone, 0.24, 0.22),
    brassOnSoil: small(impacts.brassOnSoil, 0.36, 0.22),
    splashSmall: small(impacts.splashSmall, 0.28, 0.16),
    sandPuff: small(impacts.sandPuff, 0.27, 0.2, 2),
    snowPuff: small(impacts.snowPuff, 0.35, 0.2, 2),
};
export type SoundName = keyof typeof singles;
export const SINGLES: Readonly<Record<SoundName, SoundSpec>> = singles;
interface LoopSpec {
    recipe: Recipe;
    volume: number;
}
const loops = {
    rainLight: { recipe: weather.rainLight, volume: 0.53 },
    rainHeavy: { recipe: weather.rainHeavy, volume: 0.7 },
    wind: { recipe: weather.wind, volume: 0.65 },
    sandHiss: { recipe: weather.sandHiss, volume: 0.6 },
    snowHiss: { recipe: weather.snowHiss, volume: 0.25 },
    fire: { recipe: weather.fire, volume: 0.9 },
};
export type LoopName = keyof typeof loops;
export const LOOPS: Readonly<Record<LoopName, LoopSpec>> = loops;
