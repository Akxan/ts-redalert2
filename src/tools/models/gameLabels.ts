import type { Label } from './ShowList';
import type { Language } from './modelNames';
/** An object of the rules, as far as its name goes. */
export interface NamedObject {
    /** Code name in the rules. */
    name: string;
    /** Key of the name that the player reads. */
    uiName?: string;
    /** Model that shows it. */
    model: string;
}
interface Names {
    has(key: string): boolean;
    get(key: string): string;
}
/** What stands in towns: the match calls nearly all of it "Building". */
const TOWN = /^(CA|CITY|CIV)/;
const CHINESE = /[\u3400-\u9fff]/;
/**
 * What the match calls the models. Other names of the same thing help to find it.
 *
 * Many files of the game know only one language. A name in another one than that of the player is of no use as a title.
 */
export function collectLabels(objects: Iterable<NamedObject>, strings: Names, language: Language): Map<string, Partial<Label>> {
    const labels = new Map<string, { name?: string; others: string[] }>();
    for (const { name, uiName, model } of objects) {
        const label = labels.get(model) ?? { others: [] }, shown = uiName && strings.has(uiName) ? strings.get(uiName).trim() : '';
        labels.set(model, label);
        label.others.push(name, ...shown ? [shown] : []);
        // Whoever only borrows the model has another name than the model itself.
        if (shown && name.toUpperCase() === model && !TOWN.test(model) && CHINESE.test(shown) === (language === 'zh')) {
            label.name = shown;
        }
    }
    // The full and the empty miner have the same name in the match. The table tells them apart.
    const names = [...labels.values()].map(({ name }) => name);
    for (const label of labels.values()) {
        if (names.indexOf(label.name) !== names.lastIndexOf(label.name)) {
            delete label.name;
        }
    }
    return labels;
}
