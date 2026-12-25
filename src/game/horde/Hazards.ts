import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import type { Tile } from '@/game/map/TileCollection';
import type { Player } from '@/game/Player';
import { Warhead } from '@/game/Warhead';
import { fnv32a } from '@/util/math';
import { HordeSignal, HordeSignalEvent } from './hordeSignals';
import { isDead } from './kinds';
/** What the dead leave behind on the ground. */
export enum Hazard {
    Acid = 0,
    Gas = 1
}
interface HazardKind {
    readonly signal: HordeSignal;
    readonly warhead: string;
    readonly radius: number;
    readonly ticks: number;
    /** At the first moment in the middle, in one beat. */
    readonly damage: number;
    /** Ticks from one beat to the next. */
    readonly beat: number;
    /** So many at the same time, then the oldest one goes. */
    readonly most: number;
}
const KINDS: Record<Hazard, HazardKind> = {
    [Hazard.Acid]: { signal: HordeSignal.Puddle, warhead: 'ZAcidWH', radius: 1.3, ticks: 120, damage: 7, beat: 15, most: 40 },
    [Hazard.Gas]: { signal: HordeSignal.Gas, warhead: 'ZFumeWH', radius: 2.3, ticks: 150, damage: 11, beat: 15, most: 30 },
};
/** Acid makes armour worth so much less, and for so long after the last touch. A power of two: it goes away again without a trace. */
const SOFT = 0.5, SOFT_TICKS = 75;
interface Place {
    readonly kind: Hazard;
    readonly tile: Tile;
    end: number;
    beat: number;
}
/** Puddles of acid and clouds of poison: they hurt all who live and stand in them, and nobody of the dead. */
export class Hazards {
    private readonly places: Place[] = [];
    /** Whose armour is weak, and until when. */
    private readonly soft = new Map<any, number>();
    /** @param force Share of the full damage, less on the easy levels */
    constructor(private readonly game: any, private readonly owner: Player, private readonly force: number) { }
    get count(): number {
        return this.places.length;
    }
    add(kind: Hazard, tile: Tile, unit: any): void {
        const { game: { currentTick: tick, events } } = this, { signal, radius, ticks, beat, most } = KINDS[kind], known = this.places.find((place) => place.kind === kind && place.tile === tile);
        if (known) {
            known.end = tick + ticks;
        }
        else {
            const same = this.places.filter((place) => place.kind === kind);
            same.length >= most && this.places.splice(this.places.indexOf(same[0]), 1);
            this.places.push({ kind, tile, end: tick + ticks, beat: tick + beat });
        }
        events.dispatch(new HordeSignalEvent(signal, unit, tile, { radius, ticks }));
    }
    update(tick: number): void {
        for (const place of [...this.places]) {
            if (tick >= place.end) {
                this.places.splice(this.places.indexOf(place), 1);
            }
            else if (tick >= place.beat) {
                place.beat = tick + KINDS[place.kind].beat;
                this.hurt(place, tick);
            }
        }
        for (const [unit, end] of this.soft) {
            if (unit.isDestroyed || tick >= end) {
                this.soft.delete(unit);
                unit.isDestroyed || (unit.crateBonuses.armor /= SOFT);
            }
        }
    }
    getHash(): number {
        return fnv32a([...this.places.flatMap(({ kind, tile: { rx, ry }, end, beat }) => [kind, rx, ry, end, beat]), ...[...this.soft].flatMap(([{ id }, end]) => [id, end])]);
    }
    private hurt({ kind, tile }: Place, tick: number): void {
        const { game, owner } = this, { warhead: name, radius, damage } = KINDS[kind], warhead = new Warhead(game.rules.getWarhead(name)), reach = Math.ceil(radius), { x, y } = { x: tile.rx + 0.5, y: tile.ry + 0.5 };
        // Whoever dies of it died by the hand of the dead, but nobody in particular.
        const source = { player: owner, obj: undefined, minRange: 0, range: 0, warhead };
        for (let rx = tile.rx - reach; rx <= tile.rx + reach; rx++) {
            for (let ry = tile.ry - reach; ry <= tile.ry + reach; ry++) {
                const cell = game.map.tiles.getByMapCoords(rx, ry);
                if (!cell || Math.abs(cell.z - tile.z) > 1 || Math.hypot(rx + 0.5 - x, ry + 0.5 - y) > radius) {
                    continue;
                }
                for (const object of game.map.getGroundObjectsOnTile(cell) as any[]) {
                    // A house stands on many cells, but one hit in a beat is enough.
                    if (!object.isTechno() || object.owner === owner || object.tile !== cell && !(object.isBuilding() && cell === tile) || !warhead.canDamage(object, cell, object.zone ?? ZoneType.Ground) || object.isInfantry() && isDead(object.name)) {
                        continue;
                    }
                    kind === Hazard.Acid && object.isUnit() && this.soften(object, tick);
                    const loss = warhead.computeDamage(damage * this.force, object, game);
                    loss > 0 && warhead.inflictDamage(loss, object, source as any, game, true);
                }
            }
        }
    }
    private soften(unit: any, tick: number): void {
        this.soft.has(unit) || (unit.crateBonuses.armor *= SOFT);
        this.soft.set(unit, tick + SOFT_TICKS);
        this.game.events.dispatch(new HordeSignalEvent(HordeSignal.Corrode, undefined, unit.tile, { target: unit, ticks: SOFT_TICKS }));
    }
}
