import { BreachCause } from '@/game/breach/groundTypes';
/** Seconds in which cracks run through the rock and the first stones drop, before anything big moves. */
export const LOOSENING_SECONDS = 0.18;
/** Seconds that the ground then moves. In the match it has moved at once, so this must be over soon. */
const MOVING_SECONDS: Record<BreachCause, number> = {
    [BreachCause.Collapse]: 1.1,
    [BreachCause.Crush]: 0.55,
    [BreachCause.Advance]: 0.9,
    [BreachCause.Breakthrough]: 1.3,
    [BreachCause.Rock]: 0.5,
};
/** Seconds of the match from the event until the ground lies still. */
export function getBreachSeconds(cause: BreachCause): number {
    return LOOSENING_SECONDS + MOVING_SECONDS[cause];
}
/**
 * Share of its way that the ground has moved some seconds after the event, 0..1. It gathers speed like everything that
 * falls and comes to rest all at once. The land, the stones, the dust and the sounds all follow this.
 */
export function getMovedShare(cause: BreachCause, seconds: number): number {
    const share = Math.min(1, Math.max(0, (seconds - LOOSENING_SECONDS) / MOVING_SECONDS[cause]));
    return share < 0.75 ? share * share * 1.52 : 1 - (1 - share) * (1 - share) * 2.32;
}
