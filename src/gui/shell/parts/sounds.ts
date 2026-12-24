/**
 * What is heard when something happens to a part:
 * hover pointer or focus is on it, press button, back one step back, tab other tab or filter, choose row of a list,
 * unfold / fold list of a select, open / close question, switch lamp, tick one step of a slider, denied not possible now.
 */
export type PartSound = 'hover' | 'press' | 'back' | 'tab' | 'choose' | 'unfold' | 'fold' | 'open' | 'close' | 'switch' | 'tick' | 'denied';
/** Name of the event by which the parts reach the sounds of the game, wherever they stand. */
export const PART_SOUND = 'partsound';
/** Milliseconds between two sounds of the same kind when a slider is drawn or a key is held. */
const GAPS: Partial<Record<PartSound, number>> = { hover: 70, tick: 35 };
const last: Partial<Record<PartSound, number>> = {};
/** The click is heard by itself for elements with `data-part-sound`; this is for everything that is not a click. */
export function playPartSound(sound: PartSound): void {
    const now = performance.now();
    if (now - (last[sound] ?? -Infinity) < (GAPS[sound] ?? 0)) {
        return;
    }
    last[sound] = now;
    document.dispatchEvent(new CustomEvent<PartSound>(PART_SOUND, { detail: sound }));
}
