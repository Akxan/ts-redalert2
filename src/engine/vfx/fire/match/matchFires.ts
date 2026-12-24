import { InfDeathType } from "@/game/gameobject/infantry/InfDeathType";
import type { Attacker, MatchObject } from "../../wreck/match/matchTypes";
/** A tree that burns in the match. */
export interface MatchFire {
    tree: MatchObject;
    /** Steps that it burns altogether. */
    steps: number;
    stepsLeft: number;
}
/** The parts of a match with trees that can burn. */
export interface MatchWithFires {
    treeFireTrait?: { fires: Iterable<MatchFire> };
}
const WOODEN = /^(TREE|POLE)/i;
/** Ways in which heat kills soldiers. What does that to them sets fire to the wood that it breaks. */
const BURNS: ReadonlySet<InfDeathType | undefined> = new Set([InfDeathType.Fire, InfDeathType.Electro, InfDeathType.Nuke]);
const NO_FIRES: readonly MatchFire[] = [];
/** Trees and poles, but no rocks, metal signs and ore trees. */
export function isWood({ name = "" }: MatchObject): boolean {
    return WOODEN.test(name);
}
/** None in a match without this rule. */
export function getFires({ treeFireTrait }: MatchWithFires): Iterable<MatchFire> {
    return treeFireTrait?.fires ?? NO_FIRES;
}
/** True while a tree burns in the match, up to the event that tells of its end. */
export function isAlight(tree: object, match: MatchWithFires): boolean {
    for (const fire of getFires(match)) {
        if (fire.tree === tree) {
            return true;
        }
    }
    return false;
}
/** It burns when it dies, or a weapon with great heat kills it at once. */
export function diesInFlames(tree: MatchObject, attacker: Attacker | undefined, match: MatchWithFires): boolean {
    return isAlight(tree, match) || (isWood(tree) && BURNS.has(attacker?.weapon?.warhead?.rules?.infDeath));
}
