import { ObjectType } from '@/engine/type/ObjectType';
import { getModelLibrary } from './model/ModelLibrary';
/** Packs whose things turn up in every match. */
const ALWAYS = ['people', 'animals', 'nature', 'ore', 'walls', 'bridges', 'shots', 'props', 'pieces'];
/** Loads the models of a match while the loading screen is shown. What is missing then keeps its picture until it arrives. */
export async function prepareModels(game: any, onProgress?: (share: number) => void): Promise<void> {
    const library = getModelLibrary();
    await library.open();
    await library.need(listNames(game), onProgress, ALWAYS);
}
/** Everything that stands on the map and everything that can be built or comes out of something else. */
function listNames({ rules, art, map }: any): Set<string> {
    const names = new Set<string>(), seen = new Set<unknown>();
    const addThing = (name: string, type: ObjectType): void => {
        if (name && rules.hasObject(name, type)) {
            add(rules.getObject(name, type));
        }
    };
    const add = (thing: any): void => {
        const { name, type } = thing;
        if (seen.has(thing) || !art.hasObject(name, type)) {
            return;
        }
        seen.add(thing);
        names.add(name.toUpperCase());
        names.add(art.getObject(name, type).imageName.toUpperCase());
        for (const other of [thing.freeUnit, thing.undeploysInto, thing.unloadingClass]) {
            addThing(other, ObjectType.Vehicle);
        }
        addThing(thing.deploysInto, ObjectType.Building);
    };
    for (const list of [rules.buildingRules, rules.infantryRules, rules.vehicleRules, rules.aircraftRules]) {
        for (const thing of list.values()) {
            if (thing.techLevel !== -1 || thing.spawned) {
                add(thing);
            }
        }
    }
    const { terrains, technos } = map.getInitialMapObjects();
    for (const { name, type } of technos) {
        addThing(name, type);
    }
    for (const { name } of terrains) {
        addThing(name, ObjectType.Terrain);
    }
    return names;
}
