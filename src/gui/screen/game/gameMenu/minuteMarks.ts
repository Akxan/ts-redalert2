import type { Tick } from '@/gui/shell/ruler';
import { formatTimeDuration } from '@/util/format';
/** The ruler ends at one of these minutes. */
const ENDS = [10, 20, 30, 45, 60, 90, 120, 180, 240];
/** How many minutes it measures: there is always something ahead of the match. */
export function rulerMinutes(seconds: number): number {
    const minutes = seconds / 60;
    return ENDS.find((end) => minutes < end * 0.92) ?? Math.ceil(minutes / 60 + 0.5) * 60;
}
/** Its marks: one for a minute, or for several if they would stand too close, and words at every fifth of them. */
export function minuteTicks(minutes: number, wide: number): Tick[] {
    const step = [1, 2, 5, 10, 30].find((one) => minutes / one <= 48) ?? 60, large = step * 5, ticks: Tick[] = [];
    for (let minute = 0; minute < minutes; minute += step) {
        ticks.push({ x: Math.round((minute / minutes) * wide), label: minute % large === 0 ? formatTimeDuration(minute * 60, true) : undefined });
    }
    return ticks;
}
