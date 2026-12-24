import { findPath } from '../conduction/findPath';
import { getExposure } from '../conduction/getExposure';
import { getWetness } from '../conduction/wetness';
import { ConductionEvent, type ConductionStep, type ConductionVictim } from '../event/ConductionEvent';
import type { Game } from '../Game';
import type { GameObject } from '../gameobject/GameObject';
import { CollisionType } from '../gameobject/unit/CollisionType';
import { ZoneType } from '../gameobject/unit/ZoneType';
import type { Tile } from '../map/TileCollection';
import type { Vector3 } from '../math/Vector3';
import type { Target } from '../Target';
import type { Warhead } from '../Warhead';
import { getPuddleRank } from '../weather/hollows';
/** An electric shot or a stroke of lightning that has arrived, as `Warhead.detonate` knows it. */
export interface ElectricHit {
    readonly warhead: Warhead;
    readonly damage: number;
    readonly tile: Tile;
    readonly position: Vector3;
    readonly zone: ZoneType;
    readonly collisionType: CollisionType | undefined;
    readonly target: Target;
    /** The weapon and whose it is, as in `Game.destroyObject`. */
    readonly attacker: any;
    /** Whom the shot itself has reached. */
    readonly struck: ReadonlySet<GameObject>;
}
/**
 * Electric shots and lightning run on through water and wet ground and hurt whoever stands in it. The original game does not have this.
 * A match only has this trait when its options say so.
 */
export class ConductionTrait {
    constructor() {
        // The pattern of the ground takes almost a tenth of a second: while the match loads nobody notices it, at the first shot everybody would.
        getPuddleRank(0, 0);
    }
    /** See `Warhead.detonate`. */
    onHit(hit: ElectricHit, game: Game): void {
        if (staysAbove(hit)) {
            return;
        }
        const path = findPath(hit.tile, game.map, getWetness(game));
        if (!path.length) {
            return;
        }
        const { warhead, attacker } = hit, hurt = this.findVictims(hit, path, game);
        game.events.dispatch(new ConductionEvent(attacker?.obj, hit.position, hit.damage, path, hurt));
        for (const { obj, damage } of hurt) {
            // The end of one can be the end of another.
            if (canFeel(obj, warhead)) {
                warhead.inflictDamage(damage, obj as any, attacker, game as any, true);
            }
        }
    }
    private findVictims({ warhead, damage: power, attacker, struck }: ElectricHit, path: readonly ConductionStep[], game: Game): ConductionVictim[] {
        const hurt: ConductionVictim[] = [], owner = attacker?.player;
        path.forEach(({ tile, share }, step) => {
            for (const obj of game.map.getObjectsOnTile(tile)) {
                // Units on the move have the next cell already, but they are not there. One shot hurts nobody twice.
                if (!obj.isUnit() || obj.tile !== tile || struck.has(obj) || !canFeel(obj, warhead)) {
                    continue;
                }
                if (!warhead.rules.affectsAllies && owner && (obj.owner === owner || game.alliances.areAllied(obj.owner, owner))) {
                    continue;
                }
                // In whole percents, a fraction could end just below a whole number.
                const damage = warhead.computeDamage(power * Math.round(share * 100) * getExposure(obj) / 10000, obj, game as any);
                if (damage > 0) {
                    hurt.push({ obj, damage, step });
                }
            }
        });
        return hurt;
    }
}
/** What flies and what stands on a bridge keeps the shot up there. */
function staysAbove({ target, zone, collisionType }: ElectricHit): boolean {
    const { obj } = target;
    return obj?.isUnit() ? obj.onBridge || obj.zone === ZoneType.Air : target.isBridge() || zone === ZoneType.Air || collisionType === CollisionType.OnBridge;
}
function canFeel(obj: any, warhead: Warhead): boolean {
    return !obj.onBridge && warhead.canDamage(obj, obj.tile, ZoneType.Ground);
}
