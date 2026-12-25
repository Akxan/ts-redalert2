import type { Tile } from '@/game/map/TileCollection';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { SideType } from '@/game/SideType';
import { fnv32a } from '@/util/math';
import { isDead, SOLDIERS, WALKERS } from './kinds';
/** Ticks until somebody who was bitten to death gets up again. */
const SLOWEST = 130, FASTEST = 70;
/** People who come out of a vehicle that the dead have broken, at most. */
const CREW = 2;
interface Riser {
    readonly name: string;
    readonly tile: Tile;
    readonly at: number;
}
/** Those who were killed by the dead and get up again. */
export class Infection {
    private readonly risers: Riser[] = [];
    get count(): number {
        return this.risers.length;
    }
    /** Somebody was killed by one of the dead. */
    catch(victim: any, tick: number, random: (min: number, max: number) => number): void {
        const { rules, tile, owner } = victim, add = (name: string) => this.risers.push({ name, tile, at: tick + random(FASTEST, SLOWEST) });
        if (victim.isInfantry()) {
            // Animals stay dead. Whoever was in the water has drowned.
            rules.isHuman && !isDead(rules.name) && victim.zone === ZoneType.Ground && add(rules.civilian ? WALKERS[random(0, WALKERS.length - 1)] : SOLDIERS[Number(owner.country?.side === SideType.Nod)]);
        }
        else if (victim.isVehicle() && rules.crewed) {
            for (let i = random(1, CREW); i > 0; i--) {
                add(SOLDIERS[Number(owner.country?.side === SideType.Nod)]);
            }
        }
    }
    /** Who gets up now. */
    release(tick: number): Riser[] {
        const due = this.risers.filter(({ at }) => at <= tick);
        due.length && this.risers.splice(0, this.risers.length, ...this.risers.filter(({ at }) => at > tick));
        return due;
    }
    getHash(): number {
        return fnv32a(this.risers.flatMap(({ at, tile: { rx, ry } }) => [at, rx, ry]));
    }
}
