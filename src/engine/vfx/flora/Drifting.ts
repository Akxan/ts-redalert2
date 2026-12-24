import type { VfxContext } from "../core/VfxContext";
import { toPlace, toViewPixels, type Place } from "../weather/places";
import type { LeafBudget } from "./leafBudget";
import { LeafShape } from "./leafKinds";
import { leafSwarm } from "./LeafSwarm";
import { turnColor, type LostTree } from "./TreeLoss";
/** World units per second of wind from which it brings leaves, and at which it brings the most. */
const FROM = 260;
const FULL = 1100;
/** Leaves per second in the whole picture, at the budget of a good device. */
const PER_SECOND = 34;
const GOOD = 900;
/** Pixels outside of the picture where they come in, and world units above the ground. */
const MARGIN = 60;
const HEIGHT = [8, 330] as const;
const place: Place = { x: 0, z: 0 };
/** Leaves from trees beyond the edge of the picture: a storm drives them past even where nothing grows. */
export class Drifting {
    constructor(private readonly ctx: VfxContext) { }
    /** @param dt Seconds since the last frame @param trees All that were seen: the leaves look like theirs */
    update(dt: number, budget: LeafBudget, trees: readonly LostTree[]): void {
        const { wind, random, view, ground } = this.ctx, speed = Math.hypot(wind.x, wind.z);
        if (speed < FROM || !trees.length) {
            return;
        }
        const share = Math.min(1, (speed - FROM) / (FULL - FROM)), room = Math.max(0, 1 - 1.4 * leafSwarm.flying / budget.flying);
        for (let i = random.round(PER_SECOND * share * room * Math.min(2, budget.flying / GOOD) * dt); i > 0; i--) {
            const { crown } = random.pick(trees), k = random.int(0, crown.count - 1), shape = crown.shapes[k] as LeafShape;
            let mapX = view.centerX + random.spread(view.halfWidth + MARGIN), mapY = view.centerY + random.spread(view.halfHeight + MARGIN);
            // Back against the wind to the edge of the picture.
            const { x, y } = toViewPixels(wind.x, wind.z);
            const way = Math.min(
                x ? (mapX - view.centerX) / x + (view.halfWidth + MARGIN) / Math.abs(x) : Infinity,
                y ? (mapY - view.centerY) / y + (view.halfHeight + MARGIN) / Math.abs(y) : Infinity);
            mapX -= x * way;
            mapY -= y * way;
            toPlace(mapX, mapY, place);
            if (ground.indexAt(place.x, place.z) >= 0 && !ground.hasRoof(place.x, place.z)) {
                leafSwarm.launch(shape, turnColor(crown.colors[k], shape, random.next() * 0.6), place.x, ground.groundY(place.x, place.z) + random.range(HEIGHT[0], HEIGHT[1]) * random.next(), place.z,
                    wind.x * 0.8, 0, wind.z * 0.8, random);
            }
        }
    }
}
