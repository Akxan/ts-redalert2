import type { DeathFx } from "./DeathFx";
import { findOptions, type Option } from "./deathOptions";
import type { Harm } from "./harm";
import type { DeathScript } from "./moves";
import type { Victim } from "./Victim";
/** The last deaths of each kind, so that they do not repeat. */
export type Memory = Map<Harm, DeathScript[]>;
const REMEMBERED = 6;
/** Another death than the last times, one that suits what happened. */
export function chooseDeath(victim: Victim, fx: DeathFx, memory: Memory): DeathScript {
    const { harm, random } = victim;
    const options = findOptions(victim);
    const fitting = options.filter(({ fits, needsBlood }) => (!needsBlood || fx.isBloody) && (!fits || fits(victim)));
    const possible = fitting.length ? fitting : options;
    const recent = memory.get(harm) ?? [];
    const fresh = possible.filter(({ death }) => !recent.includes(death));
    const death = pick(fresh.length ? fresh : possible, random.next());
    recent.push(death);
    if (recent.length > Math.min(REMEMBERED, possible.length - 1)) {
        recent.shift();
    }
    memory.set(harm, recent);
    return death;
}
function pick(options: readonly Option[], chance: number): DeathScript {
    let rest = chance * options.reduce((sum, { weight }) => sum + weight, 0);
    for (const { death, weight } of options) {
        rest -= weight;
        if (rest <= 0) {
            return death;
        }
    }
    return options[options.length - 1].death;
}
