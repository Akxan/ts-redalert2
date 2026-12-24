import { WeaponType } from "@/game/WeaponType";
import type { MatchObject, MatchProjectile } from "./matchTypes";
import type { Point } from "./Shot";
import type { WarheadData } from "./weaponClass";
/** Explosions set off explosions. More than this one inside the other do not matter. */
const MAX_NESTED = 8;
/** The match removes a projectile before it reports the detonation, and other ones can go off in between. */
export class EndingShots {
    private ending: MatchProjectile[] = [];
    private tick = -1;
    constructor(private game: { readonly currentTick: number }) { }
    /** Call it for everything that is destroyed. */
    add(object: MatchObject): void {
        if (!object.isProjectile() && !object.isDebris()) {
            return;
        }
        const { currentTick } = this.game;
        if (this.tick !== currentTick || this.ending.length >= MAX_NESTED) {
            this.tick = currentTick;
            this.ending.length = 0;
        }
        this.ending.push(object);
    }
    /** The projectile that belongs to a detonation. The innermost one is reported first. */
    take({ x, y, z }: Readonly<Point>, warhead: WarheadData): MatchProjectile | undefined {
        for (let i = this.ending.length - 1; i >= 0; i--) {
            const projectile = this.ending[i];
            const at = projectile.position.worldPosition;
            const weapon = projectile.fromWeapon;
            // The death weapon of a unit with a bomb on it detonates the bomb.
            const matches = !weapon || weapon.warhead?.rules === warhead || weapon.type === WeaponType.DeathWeapon;
            if (matches && at.x === x && Object.is(at.y, y) && at.z === z) {
                this.ending.length = i;
                return projectile;
            }
        }
        return undefined;
    }
}
