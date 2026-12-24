import { ChannelType } from "@/engine/sound/ChannelType";
import type { SingleSpec } from "../levels";
import type { SINGLES } from "./rockRecordings";
/** Pixels outside of the view. */
const NEAR = 170, FAR = 340, FARTHEST = 640;
/** What comes later than this no longer belongs to what one sees. */
const PROMPT = 0.06;
/** What breaks off and what lands, loud enough to be a warning and never as loud as the gun that did it. */
function rock(level: number, gap: number, reach: number, major = false): SingleSpec {
    return { bus: ChannelType.Effect, level, spread: 0.09, gap, reach, major, patience: PROMPT };
}
/** See `SINGLE_SPECS`. The weapons of the game are expected around -15. */
export const ROCK_SPECS: Readonly<Record<keyof typeof SINGLES, SingleSpec>> = {
    rockCrack: rock(-22, 0.12, FAR),
    rockSplit: rock(-19, 0.15, FAR, true),
    cliffFall: { ...rock(-15.5, 0.35, FARTHEST, true), patience: 0.12 },
    rubbleSlide: rock(-20, 0.3, FAR, true),
    blockLand: rock(-23, 0.09, FAR),
    rockTrickle: rock(-32, 0.3, NEAR),
};
