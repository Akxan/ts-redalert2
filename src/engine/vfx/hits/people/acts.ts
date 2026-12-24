import type { Act } from "./Act";
import { LYING_ACTS, TURNED_OVER } from "./lyingActs";
import { BEAST_ACTS, BIRD_ACTS, DUG_ACTS, FLYING_ACTS, SEA_ACTS, SWIMMING_ACTS } from "./otherActs";
import { RISING_ACTS } from "./risingActs";
import { UPRIGHT_ACTS } from "./uprightActs";
import { WALKING_ACTS } from "./walkingActs";
/** All acts by their names. */
export const ACTS: Readonly<Record<string, Act>> = {
    ...UPRIGHT_ACTS, ...RISING_ACTS, ...WALKING_ACTS, ...LYING_ACTS, proneOver: TURNED_OVER, ...SWIMMING_ACTS, ...FLYING_ACTS, ...DUG_ACTS, ...BEAST_ACTS, ...SEA_ACTS, ...BIRD_ACTS,
};
