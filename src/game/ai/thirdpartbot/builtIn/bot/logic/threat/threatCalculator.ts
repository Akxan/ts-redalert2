import {
    GameApi,
    GameMath,
    MovementZone,
    ObjectType,
    PlayerData,
    ProjectileRules,
    UnitData,
    WeaponRules,
} from "../../../game-api";
import { GlobalThreat } from "./threat";
import { getCachedTechnoRules } from "../common/rulesCache";

export function calculateGlobalThreat(game: GameApi, playerData: PlayerData, visibleAreaPercent: number): GlobalThreat {
    // look once, then sort what was seen
    const enemies = game.getVisibleUnits(playerData.name, "enemy");
    const ours = game.getVisibleUnits(playerData.name, "self");
    const select = (unitIds: any[], filter: (r: any) => boolean) =>
        unitIds.filter((unitId) => filter(game.peekObject(unitId).rules));

    let groundUnits = select(enemies, (r) => r.type == ObjectType.Vehicle || r.type == ObjectType.Infantry);
    let airUnits = select(enemies, (r) => r.movementZone == MovementZone.Fly);
    let groundDefence = select(enemies, (r) => r.type == ObjectType.Building).filter((unitId) =>
        isAntiGround(game, unitId),
    );
    let antiAirPower = select(enemies, (r) => r.type != ObjectType.Building).filter((unitId) =>
        isAntiAir(game, unitId),
    );

    let ourAntiGroundUnits = select(ours, (r) => r.isSelectableCombatant).filter((unitId) =>
        isAntiGround(game, unitId),
    );
    let ourAntiAirUnits = select(ours, (r) => r.isSelectableCombatant || r.type === ObjectType.Building).filter(
        (unitId) => isAntiAir(game, unitId),
    );
    let ourGroundDefence = select(ours, (r) => r.type === ObjectType.Building).filter((unitId) =>
        isAntiGround(game, unitId),
    );
    let ourAirUnits = select(ours, (r) => r.movementZone == MovementZone.Fly && r.isSelectableCombatant);

    let observedGroundThreat = calculateFirepowerForUnits(game, groundUnits);
    let observedAirThreat = calculateFirepowerForUnits(game, airUnits);
    let observedAntiAirThreat = calculateFirepowerForUnits(game, antiAirPower);
    let observedGroundDefence = calculateFirepowerForUnits(game, groundDefence);

    let ourAntiGroundPower = calculateFirepowerForUnits(game, ourAntiGroundUnits);
    let ourAntiAirPower = calculateFirepowerForUnits(game, ourAntiAirUnits);
    let ourAirPower = calculateFirepowerForUnits(game, ourAirUnits);
    let ourGroundDefencePower = calculateFirepowerForUnits(game, ourGroundDefence);

    return new GlobalThreat(
        visibleAreaPercent,
        observedGroundThreat,
        observedAirThreat,
        observedAntiAirThreat,
        observedGroundDefence,
        ourGroundDefencePower,
        ourAntiGroundPower,
        ourAntiAirPower,
        ourAirPower,
    );
}

// For the purposes of determining if units can target air/ground, we look purely at the technorules and only the base weapon (not elite)
// This excludes some special cases such as IFVs changing turrets, but we have to deal with it for now.
function isAntiGround(gameApi: GameApi, unitId: any): boolean {
    return testProjectile(gameApi, unitId, (p) => p.isAntiGround);
}
function isAntiAir(gameApi: GameApi, unitId: any): boolean {
    return testProjectile(gameApi, unitId, (p) => p.isAntiAir);
}

function testProjectile(gameApi: GameApi, unitId: any, test: (p: ProjectileRules) => boolean) {
    const rules = getCachedTechnoRules(gameApi, unitId);
    if (!rules || !(rules.primary || rules.secondary)) {
        return false;
    }

    const primaryWeapon = rules.primary ? gameApi.rulesApi.getWeapon(rules.primary) : null;
    const primaryProjectile = getProjectileRules(gameApi, primaryWeapon);
    if (primaryProjectile && test(primaryProjectile)) {
        return true;
    }

    const secondaryWeapon = rules.secondary ? gameApi.rulesApi.getWeapon(rules.secondary) : null;
    const secondaryProjectile = getProjectileRules(gameApi, secondaryWeapon);
    if (secondaryProjectile && test(secondaryProjectile)) {
        return true;
    }

    return false;
}

function getProjectileRules(gameApi: GameApi, weapon: WeaponRules | null): ProjectileRules | null {
    const primaryProjectile = weapon ? gameApi.rulesApi.getProjectile(weapon.projectile) : null;
    return primaryProjectile;
}

function calculateFirepowerForUnit(gameApi: GameApi, unitId: any): number {
    const rules = getCachedTechnoRules(gameApi, unitId);
    if (!rules) {
        return 0;
    }
    const health = gameApi.peekObject(unitId).healthTrait;
    const currentHp = health?.getHitPoints() || 0;
    const maxHp = health?.maxHitPoints || 0;
    let threat = 0;
    const hpRatio = currentHp / Math.max(1, maxHp);

    if (rules.primary) {
        const weapon = gameApi.rulesApi.getWeapon(rules.primary);
        threat += (hpRatio * ((weapon.damage + 1) * GameMath.sqrt(weapon.range + 1))) / Math.max(weapon.rof, 1);
    }
    if (rules.secondary) {
        const weapon = gameApi.rulesApi.getWeapon(rules.secondary);
        threat += (hpRatio * ((weapon.damage + 1) * GameMath.sqrt(weapon.range + 1))) / Math.max(weapon.rof, 1);
    }
    return Math.min(800, threat);
}

function calculateFirepowerForUnits(game: GameApi, unitIds: any[]) {
    let threat = 0;
    unitIds.forEach((unitId) => {
        threat += calculateFirepowerForUnit(game, unitId);
    });
    return threat;
}
