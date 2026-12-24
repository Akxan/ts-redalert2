/** Miners, engineers and the vehicles that unfold into a base. */
const isWorker = ({ rules, attackTrait }: any): boolean => rules.harvester || rules.engineer || (!!rules.deploysInto && !attackTrait);
/** The same units that the key for all fighters selects. */
const isFighter = (unit: any): boolean => unit.isUnit?.() && unit.rules.isSelectableCombatant && !!unit.attackTrait && !isWorker(unit);
/**
 * Whom the player means with a frame around units of his own. Workers stay at work if there are fighters among them,
 * and buildings only count alone.
 */
export function pickFromBox(units: readonly any[]): any[] {
    const mobile = units.length === 1 ? units : units.filter((unit) => !unit.isBuilding?.());
    return mobile.some(isFighter) ? mobile.filter((unit) => !isWorker(unit)) : [...mobile];
}
