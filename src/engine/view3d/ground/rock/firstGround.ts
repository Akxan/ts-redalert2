import type { GroundModel } from '@/engine/vfx/core/GroundModel';
import type { BreachTrait } from '@/game/breach/BreachTrait';
import type { Corners } from '@/game/breach/ramps';
import { Coords } from '@/game/Coords';
import type { FirstGround } from './RockFaces';
const UNTOUCHED = new Map<number, never>();
/**
 * The ground as the map had it before anything broke. A view that is opened in the middle of a match has to know it too, or it
 * would take the walls of all cuts for old cliffs.
 */
export function findFirstGround(match: object, ground: GroundModel): FirstGround {
    const { breachTrait } = match as { breachTrait?: BreachTrait };
    const levels: Corners = [0, 0, 0, 0], level = Coords.tileHeightToWorld(1);
    return (index, target) => {
        // Made in the first tick of the match. Until then nothing has moved.
        const plan = breachTrait?.['excavation']?.plan;
        if (!plan) {
            ground.corners(index, target);
            return;
        }
        plan.readCorners(index, UNTOUCHED, levels);
        for (let corner = 0; corner < 4; corner++) {
            target[corner] = levels[corner] * level;
        }
    };
}
