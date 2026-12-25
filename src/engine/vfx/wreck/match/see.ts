import type { VfxContext } from "../../core/VfxContext";
import type { ObjectLook } from "../art/ArtSource";
/** Adds the model that the 3D view shows in the place of a thing, so that exactly what one saw is what breaks. */
export function see<T extends { look?: ObjectLook }>({ models }: VfxContext, thing: object, death: T): T {
    const { look } = death;
    const figure = look && models.find(thing);
    return figure ? { ...death, look: { ...look, figure, wounds: models.findWounds?.(thing) } } : death;
}
