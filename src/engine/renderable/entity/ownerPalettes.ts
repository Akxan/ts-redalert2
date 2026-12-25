import type { Color } from "@/util/Color";
import type { Palette } from "@/data/Palette";
/**
 * The palette of a thing in the colours of everybody who can own it: those of the players, and that of its owner now if it is none of them.
 * The dead who walk again have such a colour of their own.
 */
export function createOwnerPalettes(colors: ReadonlyMap<string, Color>, palette: Palette, owner: Color | undefined): Palette[] {
    const all = [...colors.values()];
    if (owner && !all.some((color) => color.asHex() === owner.asHex())) {
        all.push(owner);
    }
    return all.map((color) => palette.clone().remap(color));
}
