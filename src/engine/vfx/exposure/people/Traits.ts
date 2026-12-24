import { VfxRandom } from "../../core/VfxRandom";
/** What makes one soldier answer to the weather in another way than the next one. */
export interface Traits {
    /** Seconds until he has got used to a wind. */
    readonly habit: number;
    /** How far he leans and is thrown, 1 on average. */
    readonly give: number;
    /** How soon he looks for shelter or reaches for his hat, 1 on average. */
    readonly care: number;
    /** Which hand he uses. */
    readonly isLeftHanded: boolean;
    /** Shape of what flies in the wind, 0 = the skirt of a coat and 1 = a strap. */
    readonly cloth: number;
    /** 0 to 1, somewhere in every rhythm. */
    readonly phase: number;
}
/** The same soldier is always the same. */
export function createTraits(id: number): Traits {
    const random = VfxRandom.fromName("person" + id);
    return {
        habit: random.range(0.35, 0.95), give: random.range(0.75, 1.25), care: random.range(0.5, 1.6),
        isLeftHanded: random.chance(0.4), cloth: random.chance(0.6) ? 0 : 1, phase: random.next(),
    };
}
