import { Engine } from '@/engine/Engine';
import { ObjectType } from '@/engine/type/ObjectType';
import { Art } from '@/game/art/Art';
import { Rules } from '@/game/rules/Rules';
import type { TestToolRuntimeContext } from '@/tools/TestToolSupport';
import { collectLabels, type NamedObject } from './gameLabels';
import { nameOf, type Language } from './modelNames';
/** What the match calls the things that the models show. */
export function readLabels(strings: TestToolRuntimeContext['strings'], language: Language): ReturnType<typeof collectLabels> {
    const { has, get } = strings ?? {};
    if (!strings || !has || !get) {
        return new Map();
    }
    const rules = new Rules(Engine.getRules()) as any, art = new Art(rules, Engine.getArt(), undefined as any, console as any);
    const objects: NamedObject[] = [];
    for (const [type, all] of [
        [ObjectType.Vehicle, rules.vehicleRules], [ObjectType.Building, rules.buildingRules],
        [ObjectType.Infantry, rules.infantryRules], [ObjectType.Aircraft, rules.aircraftRules],
    ] as const) {
        for (const [name, { uiName }] of all as Map<string, { uiName?: string }>) {
            objects.push({ name, uiName, model: art.getObject(name, type).imageName.toUpperCase() });
        }
    }
    return collectLabels(objects, { has: (key) => has.call(strings, key), get: (key) => get.call(strings, key) }, language);
}
/** What a unit or a building of the rules is called. Its picture often has the code of another one. */
export function createNaming(strings: TestToolRuntimeContext['strings'], language: Language): (name: string, type: ObjectType) => string {
    const rules = new Rules(Engine.getRules()) as any, art = new Art(rules, Engine.getArt(), undefined as any, console as any), labels = readLabels(strings, language);
    return (name, type) => {
        const model = art.hasObject(name, type) ? art.getObject(name, type).imageName.toUpperCase() : name;
        return labels.get(model)?.name ?? nameOf(model, language);
    };
}
