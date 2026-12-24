import type { TerrainBreachEvent } from '@/game/event/TerrainBreachEvent';
import type { Blast } from '../../core/VfxSignals';
import type { Shock } from './RockFall';
const TILE = 256;
/** Seconds in which a blast can have been the one that broke the rock, and how far away it can have been, in world units. */
const RECENT = 0.4, NEAR = 1100;
/** Work of a shot that just brings down a piece of a cliff. */
const USUAL = 1000;
/** World units per second that such a shot gives to a block of a metre and a half right beside it, and at most. */
const SPEED = 215, MOST_SPEED = 1050;
/** How deep in the rock a shell goes off, in world units. */
const INSIDE = 45;
/** The last explosions, to find out which of them has moved the ground: the match does not tell where exactly it was. */
export class BlastMemory {
    private readonly blasts: (Blast & { age: number })[] = [];
    add({ x, y, z, power, kind }: Blast): void {
        this.blasts.push({ x, y, z, power, kind, age: 0 });
    }
    update(dt: number): void {
        for (let i = this.blasts.length - 1; i >= 0; i--) {
            if ((this.blasts[i].age += dt) > RECENT) {
                this.blasts.splice(i, 1);
            }
        }
    }
    /** The strongest one near a place, the nearer the better. */
    find(x: number, z: number): Blast | undefined {
        let best: Blast | undefined, most = 0;
        for (const blast of this.blasts) {
            const far = Math.hypot(blast.x - x, blast.z - z), reach = NEAR * Math.sqrt(Math.max(1, blast.power)), weight = blast.power * (1 - far / reach);
            if (weight > most) {
                most = weight;
                best = blast;
            }
        }
        return best;
    }
    clear(): void {
        this.blasts.length = 0;
    }
}
/** Where the push comes from that throws the rock about. @param at The middle of what breaks off, right in front of the rock */
export function findShock({ blow, power, direction }: Pick<TerrainBreachEvent, 'blow' | 'power' | 'direction'>, at: { x: number; y: number; z: number }, blast: Blast | undefined): Shock {
    const force = Math.sqrt(Math.max(0.5, power / USUAL)), speed = Math.min(MOST_SPEED, SPEED * force);
    if (blast && blast.power >= 2.5) {
        // Something large throws everything away from itself.
        return { x: blast.x, y: Math.min(blast.y, at.y) - 60, z: blast.z, speed, reach: TILE * (1 + force) };
    }
    // A shell goes off in the wall and blows it out, whichever way it came.
    const x = blast ? blast.x + (direction.x ? at.x - blast.x : 0) : at.x, z = blast ? blast.z + (direction.y ? at.z - blast.z : 0) : at.z;
    return { x: x + direction.x * INSIDE, y: Math.min(at.y, blast?.y ?? at.y) - (blow ? 0 : 40), z: z + direction.y * INSIDE, speed, reach: TILE * force };
}
