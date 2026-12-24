import type { Cause } from "../blow";
import type { Chances } from "../Variety";
import type { Collapse } from "./acts";
/** What a building is for, as far as it changes the way it comes down. */
export type Purpose =
    /** People live in it. */
    | "house"
    /** Offices, barracks, factories and everything else. */
    | "hall"
    | "power"
    | "reactor"
    /** Refineries and stores of fuel. */
    | "tanks"
    /** Weapons that keep a charge at their top. */
    | "coil";
/** How often each cause leads to each end. What is missing never happens. */
const WIDE: Record<Cause, Chances<Collapse>> = {
    shell: { implode: 18, lean: 22, blowOut: 18, wingByWing: 22, caveIn: 16, burnDown: 10 },
    bomb: { blowOut: 32, implode: 20, lean: 18, wingByWing: 16, caveIn: 12 },
    bullets: { caveIn: 24, burnDown: 22, wingByWing: 18, implode: 16, lean: 14, crumble: 6 },
    laser: { slice: 46, lean: 14, burnDown: 14, implode: 12, wingByWing: 12, blowOut: 6 },
    tesla: { discharge: 30, burnDown: 20, blowOut: 16, implode: 14, wingByWing: 12, caveIn: 8 },
    fire: { burnDown: 52, caveIn: 18, implode: 14, blowOut: 10, wingByWing: 8 },
    toxic: { crumble: 30, burnDown: 18, implode: 16, caveIn: 16, lean: 10 },
    sonic: { crumble: 48, implode: 16, lean: 14, wingByWing: 12, caveIn: 10 },
    claws: { crumble: 26, caveIn: 24, wingByWing: 18, implode: 16, lean: 12 },
    nuke: { blowOut: 50, lean: 34, burnDown: 14, crumble: 14 },
};
/** What happens to slender buildings instead. */
const TOWER_INSTEAD: Partial<Record<Collapse, Chances<Collapse>>> = {
    lean: { topple: 1.6 }, wingByWing: { snap: 1.2, topple: 0.4 }, caveIn: { topple: 0.7, snap: 0.6 }, blowOut: { blowOut: 0.5, snap: 0.5 },
};
const ADDED: Partial<Record<Purpose, Chances<Collapse>>> = {
    house: { caveIn: 26, burnDown: 8 }, power: { discharge: 46 }, coil: { discharge: 80 }, tanks: { fireball: 80 }, reactor: { meltdown: 110 },
};
export function getCollapses(cause: Cause, purpose: Purpose, isTower: boolean): Chances<Collapse> {
    const table = WIDE[cause];
    const chances: Chances<Collapse> = { ...ADDED[purpose] };
    for (const way of Object.keys(table) as Collapse[]) {
        const others = (isTower && TOWER_INSTEAD[way]) || { [way]: 1 };
        for (const other of Object.keys(others) as Collapse[]) {
            chances[other] = (chances[other] ?? 0) + table[way]! * others[other]!;
        }
    }
    return chances;
}
