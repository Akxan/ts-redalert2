import { EventType } from '@/game/event/EventType';
import type { RockDamageEvent } from '@/game/event/RockDamageEvent';
import type { TerrainBreachEvent } from '@/game/event/TerrainBreachEvent';
import { SpeedType } from '@/game/type/SpeedType';
import type { HeadlessMatch } from './headlessMatch';

export interface Place {
    rx: number;
    ry: number;
}
export const at = (rx: number, ry: number): Place => ({ rx, ry });
export const tileAt = ({ game }: HeadlessMatch, { rx, ry }: Place): any => game.map.tiles.getByMapCoords(rx, ry);
/** An explosion that only rock feels. 1000 bring a piece of a cliff down. */
export const bomb = (match: HeadlessMatch, place: Place, power = 1000, radius = 0): void =>
    match.game.breachTrait!.strike({ power, falloff: 0.5, radius, isTotal: false, tile: tileAt(match, place) });
/** Everything that breaks and cracks from now on, with the tick in which it does. */
export function recordBreaches({ game }: HeadlessMatch): { breaches: { tick: number; event: TerrainBreachEvent }[]; cracks: RockDamageEvent[] } {
    const breaches: { tick: number; event: TerrainBreachEvent }[] = [], cracks: RockDamageEvent[] = [], start = game.currentTick;
    game.events.subscribe((event: any) => {
        if (event.type === EventType.TerrainBreach) {
            breaches.push({ tick: game.currentTick - start, event });
        }
        else if (event.type === EventType.RockDamage) {
            cracks.push(event);
        }
    });
    return { breaches, cracks };
}
export const canStand = (match: HeadlessMatch, place: Place, speedType: SpeedType): boolean =>
    match.game.map.terrain.getPassableSpeed(tileAt(match, place), speedType, speedType === SpeedType.Foot, false) > 0;
/** Whether the way finding knows that one can get from one place to the other. */
export function hasWay(match: HeadlessMatch, from: Place, to: Place, speedType: SpeedType): boolean {
    const islands = match.game.map.terrain.getIslandIdMap(speedType, speedType === SpeedType.Foot);
    const [start, end] = [from, to].map((place) => islands.get(tileAt(match, place), false));
    return start !== undefined && start === end;
}
/** Lets the match go on until something is true, or for that many ticks. */
export function stepUntil(match: HeadlessMatch, limit: number, isDone: () => boolean): number {
    let ticks = 0;
    for (; ticks < limit && !isDone(); ticks += 5) {
        match.step(5);
    }
    return ticks;
}
