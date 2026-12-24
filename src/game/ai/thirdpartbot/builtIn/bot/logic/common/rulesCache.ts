import { GameApi, TechnoRules } from "../../../game-api";

// checking technorules directly reduces the amount of calls to getUnitData(), which is a relatively expensive function.
// A null value indicates an object that does not have TechnoRules.
// Every match has its own rules: with those of the match before, computers would come to different decisions.
const caches = new WeakMap<GameApi["rulesApi"], Map<string, TechnoRules | null>>();

export const getCachedTechnoRules = (gameApi: GameApi, unitId: any): TechnoRules | null => {
    const gameObject = gameApi.getGameObjectData(unitId);
    if (!gameObject) {
        return null;
    }
    const { rulesApi } = gameApi;
    const { name } = gameObject;
    let cache = caches.get(rulesApi);
    if (!cache) {
        cache = new Map();
        caches.set(rulesApi, cache);
    }
    let rules = cache.get(name);
    if (rules === undefined) {
        rules =
            rulesApi.aircraftRules.get(name) ??
            rulesApi.buildingRules.get(name) ??
            rulesApi.infantryRules.get(name) ??
            rulesApi.vehicleRules.get(name) ??
            null;
        cache.set(name, rules);
    }
    return rules;
};
