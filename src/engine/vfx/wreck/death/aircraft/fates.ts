import type { Cause } from "../blow";
import type { Chances } from "../Variety";
import type { CrashFate } from "./crashes";
export type CraftKind =
    /** Needs its speed to stay in the air. */
    | "plane"
    /** Hangs on its rotors or jets. */
    | "helicopter"
    /** Large and full of gas. */
    | "airship";
const USUAL: Record<CraftKind, Chances<CrashFate>> = {
    plane: { dive: 26, loseWing: 24, loseTail: 14, flatSpin: 14, glide: 16, burst: 14 },
    helicopter: { loseTailRotor: 28, loseRotor: 20, hardLanding: 24, burst: 14, dive: 12 },
    airship: { burnThrough: 34, fold: 24, sag: 22, bombsGoOff: 18 },
};
/** How much more often something happens after a certain kind of hit. */
const FAVOURED: Partial<Record<Cause, Chances<CrashFate>>> = {
    bullets: { dive: 1.6, glide: 2.2, hardLanding: 1.8, sag: 1.8, burst: 0.4 },
    laser: { loseWing: 2.6, loseTail: 2, loseTailRotor: 1.8, fold: 2 },
    tesla: { flatSpin: 2.4, loseTailRotor: 1.4, burnThrough: 1.8 },
    bomb: { burst: 2.6, loseWing: 1.4, bombsGoOff: 2 },
    nuke: { burst: 5, bombsGoOff: 5 },
    fire: { dive: 1.8, burnThrough: 2 },
};
export function getCrashChances(kind: CraftKind, cause: Cause, hasRotor: boolean): Chances<CrashFate> {
    const usual = USUAL[kind];
    const favoured = FAVOURED[cause] ?? {};
    const chances: Chances<CrashFate> = {};
    for (const fate of Object.keys(usual) as CrashFate[]) {
        chances[fate] = fate === "loseRotor" && !hasRotor ? 0 : usual[fate]! * (favoured[fate] ?? 1);
    }
    return chances;
}
