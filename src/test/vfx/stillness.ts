import type { Figure } from '@/engine/view3d/model/Figure';

/** Pictures per second of a fast screen, and seconds after which its pace is known. */
export const FAST = 120, WARM = 1.5;
interface Way {
    pose: number[];
    /** How far the pose changed in each picture. */
    steps: number[];
}
/** Notes how everything looks in each picture and finds what stands still in one of them although it is on its way. */
export class Stillness {
    private readonly ways = new Map<unknown, Way>();
    note(who: unknown, pose: ArrayLike<number>): void {
        const way = this.ways.get(who), now = Array.from(pose);
        if (!way) {
            this.ways.set(who, { pose: now, steps: [] });
            return;
        }
        way.steps.push(Math.hypot(...now.map((value, i) => value - way.pose[i])));
        way.pose = now;
    }
    noteFigure(figure: Figure): void {
        const { place, turn, pose: { matrices } } = figure;
        // A turn counts as much as the way of a point that is 100 units away from the middle.
        this.note(figure, [...place.toArray(), ...turn.toArray().map((value) => value * 200), ...matrices]);
    }
    /** Pictures in which something moved, those in which it did not between two in which it did, and those with less than half the way of both around it. */
    count(): { moved: number; still: number; short: number } {
        const found = { moved: 0, still: 0, short: 0 };
        for (const { steps } of this.ways.values()) {
            for (let i = 1; i < steps.length - 1; i++) {
                const [before, here, after] = steps.slice(i - 1, i + 2);
                if (before && after) {
                    found.moved++;
                    found.still += Number(!here);
                    found.short += Number(here < (before + after) / 4);
                }
            }
        }
        return found;
    }
}
