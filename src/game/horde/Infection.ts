import type { Tile } from '@/game/map/TileCollection';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { SideType } from '@/game/SideType';
import { fnv32a } from '@/util/math';
import { isDead, SOLDIERS, WALKERS } from './kinds';
/** Ticks until somebody who was bitten to death gets up again. */
const SLOWEST = 130, FASTEST = 70;
/** After the bite of a dog it goes that much faster. */
const QUICK = 0.35;
/** People who come out of a vehicle that the dead have broken, at most. */
const CREW = 2;
interface Riser {
    readonly name: string;
    /** One of the dead who gets up for the second time. */
    readonly isAgain: boolean;
    readonly tile: Tile;
    readonly at: number;
}
/** Those who were killed by the dead and get up again. */
export class Infection {
    private readonly risers: Riser[] = [];
    get count(): number {
        return this.risers.length;
    }
    add(name: string, tile: Tile, at: number): void {
        this.risers.push({ name, tile, at, isAgain: true });
    }
    /**
     * Somebody was killed by one of the dead.
     * @returns Ticks until the first one gets up there, nothing if nobody does
     */
    catch(victim: any, tick: number, random: (min: number, max: number) => number, isQuick = false): number | undefined {
        const { rules, tile, owner } = victim, { length } = this.risers, add = (name: string) => this.risers.push({ name, tile, isAgain: false, at: tick + Math.round(random(FASTEST, SLOWEST) * (isQuick ? QUICK : 1)) });
        if (victim.isInfantry()) {
            // Animals stay dead. Whoever was in the water has drowned.
            rules.isHuman && !isDead(rules.name) && victim.zone === ZoneType.Ground && add(rules.civilian ? WALKERS[random(0, WALKERS.length - 1)] : SOLDIERS[Number(owner.country?.side === SideType.Nod)]);
        }
        else if (victim.isVehicle() && rules.crewed) {
            for (let i = random(1, CREW); i > 0; i--) {
                add(SOLDIERS[Number(owner.country?.side === SideType.Nod)]);
            }
        }
        const news = this.risers.slice(length);
        return news.length ? Math.min(...news.map(({ at }) => at)) - tick : undefined;
    }
    /** Who gets up now. */
    release(tick: number): Riser[] {
        const due = this.risers.filter(({ at }) => at <= tick);
        due.length && this.risers.splice(0, this.risers.length, ...this.risers.filter(({ at }) => at > tick));
        return due;
    }
    getHash(): number {
        return fnv32a(this.risers.flatMap(({ at, isAgain, tile: { rx, ry } }) => [at, Number(isAgain), rx, ry]));
    }
}
