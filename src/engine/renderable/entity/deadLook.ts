import { BOSS, BRUTE, BURSTER, DOG, RUNNER, SOLDIERS, SPITTER, WALKERS } from "@/game/horde/kinds";
/** Red, green and blue as shares of what the picture has, and the size compared with its usual one. */
export interface DeadLook {
    readonly light: readonly [red: number, green: number, blue: number];
    readonly size: number;
}
const PALLID: DeadLook = { light: [0.56, 0.98, 0.72], size: 1 }, ARMOURED: DeadLook = { light: [0.88, 0.94, 0.5], size: 1.04 };
/**
 * The dead who walk again have models of their own in the 3D view only. In the classic view they borrow the pictures of the living, so light
 * and size tell which of them it is: in the colours of the models, pallid walkers, raw red runners, black and fiery leaders.
 */
const LOOKS: ReadonlyMap<string, DeadLook> = new Map<string, DeadLook>([
    ...WALKERS.map((name): [string, DeadLook] => [name, PALLID]), ...SOLDIERS.map((name): [string, DeadLook] => [name, ARMOURED]),
    [RUNNER, { light: [1.5, 0.55, 0.5], size: 0.96 }], [DOG, { light: [1.5, 1.05, 1], size: 1.05 }], [SPITTER, { light: [0.95, 1.5, 0.45], size: 1 }],
    [BURSTER, { light: [1.15, 0.72, 1.5], size: 1.2 }], [BRUTE, { light: [0.85, 1.05, 1.4], size: 1.45 }], [BOSS, { light: [1.35, 0.5, 0.35], size: 1.95 }],
]);
/** Undefined for everybody who is alive. @param name Of the rules, not of the picture */
export function findDeadLook(name: string): DeadLook | undefined {
    return LOOKS.get(name);
}
