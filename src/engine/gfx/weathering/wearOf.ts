import * as THREE from "three";
import { hash } from "./noise";
import { weathering, type Wear } from "./weathering";
/** Civilian houses and old walls have stood there for so many minutes of the rust clock when a match starts. */
const OLD_AGE = [16, 44] as const;
/** Different patterns for pictures of the same type. */
const PATTERNS = 64;
/** What the age of an object of the match depends on. Walls and barrels have no owner. */
interface Origin {
    readonly tile?: { readonly rx: number; readonly ry: number };
    readonly owner?: { readonly isNeutral: boolean };
}
export interface WearSet {
    readonly body: Wear;
    /** For what turns on top of it. It has the same age, but shakes off its own snow. */
    readonly turret: Wear;
}
const wears = new WeakMap<object, WearSet>();
/** The display remembers when it saw an object for the first time. The numbers stay the same objects, whoever draws them. */
export function wearOf(object: object): WearSet {
    let wear = wears.get(object);
    if (!wear) {
        const { tile, owner } = object as Origin, { x: now, z: fallen } = weathering.clock.value;
        const chance = hash(tile?.rx ?? 0, tile?.ry ?? 0, 21);
        const isOld = owner ? owner.isNeutral : now === 0;
        const body = isOld
            ? new THREE.Vector4(now - OLD_AGE[0] - (OLD_AGE[1] - OLD_AGE[0]) * chance, 0)
            : new THREE.Vector4(now, now ? fallen : 0);
        body.w = Math.floor(chance * PATTERNS);
        wear = { body, turret: body.clone() };
        wears.set(object, wear);
    }
    return wear;
}
