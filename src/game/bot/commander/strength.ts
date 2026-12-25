import type { UnitData } from '@/game/api/interface/UnitData';
import { ArmorType } from '@/game/type/ArmorType';
/** Kinds of armor, and one more for whatever flies. */
export const AIR = ArmorType.Special_2 + 1, KINDS = AIR + 1;
/** What a weapon does per tick to each kind of armor. */
export interface Arm {
    readonly hurts: readonly number[];
    readonly range: number;
    readonly least: number;
}
/** Damage and ticks of weapons that start something which does the damage: rockets, planes and bombs have weapons of their own. */
const LAUNCHERS: Readonly<Record<string, { damage: number; ticks: number; soft?: number; hard?: number; range?: number }>> = {
    V3Launcher: { damage: 200, ticks: 160, soft: 1, hard: 0.75 }, DredLauncher: { damage: 400, ticks: 160, soft: 1, hard: 0.8 }, HornetLauncher: { damage: 300, ticks: 160, soft: 0.8, hard: 1 },
    ASWLauncher: { damage: 60, ticks: 150, soft: 0, hard: 1, range: 6 }, MindControl: { damage: 500, ticks: 220 }, SuperMindControl: { damage: 500, ticks: 220 }, IvanBomber: { damage: 200, ticks: 200 },
    NeutronRifle: { damage: 250, ticks: 160 }, SquidGrab: { damage: 200, ticks: 150, soft: 0 }, Comet: { damage: 130, ticks: 65, soft: 1.3, hard: 0.7 }, SuperComet: { damage: 180, ticks: 65, soft: 1.3, hard: 0.7 },
};
/** A splash hits more than one. */
const SPLASH = 0.35;
const known = new Map<string, Arm | undefined>();
function readWeapon(weapon: UnitData['primaryWeapon']): Arm | undefined {
    if (!weapon) {
        return undefined;
    }
    const key = `${weapon.type} ${weapon.rules.name}`, { rules, projectileRules, warheadRules } = weapon;
    if (!known.has(key)) {
        const launcher = LAUNCHERS[rules.name], ticks = Math.max(1, rules.rof), hurts = Array.from({ length: KINDS }, (_, kind) => {
            if (launcher) {
                const { damage, ticks, soft = 1, hard = 1 } = launcher;
                return kind === AIR ? 0 : damage / ticks * (kind <= ArmorType.Plate ? soft : hard);
            }
            const verses = kind === AIR ? warheadRules.verses.get(ArmorType.Light) ?? 0 : warheadRules.verses.get(kind) ?? 0;
            const reaches = kind === AIR ? projectileRules.isAntiAir : projectileRules.isAntiGround;
            return reaches && rules.damage > 1 ? rules.damage * Math.max(1, rules.burst) / ticks * verses * (1 + SPLASH * (warheadRules.cellSpread || 0)) : 0;
        });
        const range = Math.min(30, launcher?.range ?? weapon.maxRange);
        known.set(key, hurts.some(Boolean) ? { hurts, range, least: weapon.minRange || 0 } : undefined);
    }
    return known.get(key);
}
const NONE: Arm = { hurts: new Array(KINDS).fill(0), range: 0, least: 0 }, arms = new Map<string, Arm>();
/** The best of its weapons against each kind. */
export function armOf({ primaryWeapon, secondaryWeapon }: Pick<UnitData, 'primaryWeapon' | 'secondaryWeapon'>): Arm {
    const key = `${primaryWeapon?.type} ${primaryWeapon?.rules.name} ${secondaryWeapon?.type} ${secondaryWeapon?.rules.name}`;
    let arm = arms.get(key);
    if (!arm) {
        const first = readWeapon(primaryWeapon), second = readWeapon(secondaryWeapon);
        arm = first && second ? { hurts: first.hurts.map((hurt, kind) => Math.max(hurt, second.hurts[kind])), range: Math.max(first.range, second.range), least: first.least } : first ?? second ?? NONE;
        arms.set(key, arm);
    }
    return arm;
}
/** Somebody or something that can be shot at and may shoot. */
export interface Fighter {
    readonly arm: Arm;
    readonly kind: number;
    readonly hp: number;
}
/** People that one tank rolls over before they have harmed it much. */
const CRUSHED = 5;
/** Those that are left when our tanks have rolled over people. */
export function leaveCrushed<T extends Fighter & { readonly rules: any }>(ours: readonly { readonly rules: any }[], theirs: readonly T[]): T[] {
    let room = CRUSHED * ours.reduce((sum, { rules }) => sum + Number(rules.crusher), 0);
    return theirs.filter(({ rules, kind }) => !(rules.crushable && kind !== AIR && room-- > 0));
}
/** Who wins when all of these meet all of those: 1 = nobody, 2 = these with ease. Counts what each weapon does to what the other side is made of. */
export function getOdds(ours: readonly Fighter[], theirs: readonly Fighter[]): number {
    if (!theirs.length || !ours.length) {
        return theirs.length ? 0 : 9;
    }
    const us = measure(ours), them = measure(theirs), hitThem = hit(us.arms, them.share), hitUs = hit(them.arms, us.share);
    if (hitUs * them.hp <= 0) {
        return hitThem > 0 ? 9 : 1;
    }
    return Math.min(9, Math.sqrt(hitThem * us.hp / (hitUs * them.hp)));
}
/** @returns What a weapon does per tick to a crowd of that make-up */
export function hurtOf(arm: Arm, share: readonly number[]): number {
    let sum = 0;
    for (let kind = 0; kind < KINDS; kind++) {
        sum += arm.hurts[kind] * share[kind];
    }
    return sum;
}
/** Share of each kind of armor in the hit points. */
export function shareOf(fighters: readonly Fighter[]): number[] {
    return measure(fighters).share;
}
/** Who stands further away shoots first. */
const reachBonus = ({ range }: Arm): number => range >= 9 ? 1.35 : range >= 7 ? 1.15 : 1;
function hit(list: readonly Arm[], share: readonly number[]): number {
    return list.reduce((sum, arm) => sum + hurtOf(arm, share) * reachBonus(arm), 0);
}
function measure(fighters: readonly Fighter[]): { hp: number; share: number[]; arms: Arm[] } {
    const share: number[] = new Array(KINDS).fill(0);
    let hp = 0;
    for (const { kind, hp: own } of fighters) {
        hp += own;
        share[kind] += own;
    }
    return { hp, share: share.map((part) => hp ? part / hp : 0), arms: fighters.map(({ arm }) => arm) };
}
