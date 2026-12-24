/** What a shot does to the thing that fires it and to the thing it hits. */
export interface Shot {
    /** Push against the gun carriage, 1 = the cannon of a heavy tank. */
    readonly push: number;
    /** Short and fast fire that only makes the gun tremble. */
    readonly rapid: boolean;
    /** A howitzer presses its carriage into the ground. */
    readonly steep: boolean;
    /** How far the barrel slides back, in world units. */
    readonly slide: number;
    /** Until the barrel is back in place. */
    readonly seconds: number;
    /** Jolt of the target, for the same damage 1 = shell, 0 = beam. */
    readonly impact: number;
}
const TANK_GUN_DAMAGE = 90;
const TICKS_PER_SECOND = 30;
const ARTILLERY_RELOAD = 90;
export const NO_SHOT: Shot = { push: 0, rapid: false, steep: false, slide: 0, seconds: 0, impact: 0 };
/** A rocket as long as the truck that carries it. */
export const ROCKET_LAUNCH: Shot = { ...NO_SHOT, push: 0.8, steep: true };
const known = new WeakMap<object, Shot>();
/** Looks at the rules of a weapon once and remembers the answer. */
export function getShot(weapon: any): Shot {
    const rules = weapon?.rules;
    if (!rules) {
        return NO_SHOT;
    }
    let shot = known.get(rules);
    if (!shot) {
        shot = describe(rules, weapon.projectileRules ?? {}, weapon.warhead?.rules ?? {});
        known.set(rules, shot);
    }
    return shot;
}
function describe(rules: any, projectile: any, warhead: any): Shot {
    const damage = Number(rules.damage) || 0;
    if (damage <= 0 || rules.spawner || rules.isRadBeam || rules.isSonic || rules.areaFire || rules.limboLaunch || rules.suicide ||
        warhead.temporal || warhead.mindControl || warhead.parasite || warhead.ivanBomb || warhead.bombDisarm ||
        warhead.makesDisguise || warhead.radiation || warhead.psychicDamage) {
        return NO_SHOT;
    }
    if (rules.isLaser || rules.isElectricBolt) {
        return { ...NO_SHOT, impact: 0.4 };
    }
    const force = Math.min(1.6, Math.sqrt(damage / TANK_GUN_DAMAGE));
    const seconds = Math.min(0.55, Math.max(0.12, ((Number(rules.rof) || 0) / TICKS_PER_SECOND) * 0.3));
    if (warhead.bullets) {
        return { push: 0.12, rapid: true, steep: false, slide: 5, seconds: 0.1, impact: 0.3 };
    }
    if (projectile.vertical || projectile.iniRot === 1) {
        return { ...NO_SHOT, impact: 1.2 };
    }
    if (projectile.iniRot > 1) {
        return { push: force * 0.4, rapid: false, steep: false, slide: force * 6, seconds, impact: 1.1 };
    }
    const steep = !!projectile.arcing && rules.rof >= ARTILLERY_RELOAD;
    return { push: steep ? force * 1.25 : force, rapid: false, steep, slide: force * 26, seconds, impact: 1 };
}
