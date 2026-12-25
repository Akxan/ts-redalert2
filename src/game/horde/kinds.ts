/** The dead, by their names in the rules. */
export interface Kind {
    readonly names: readonly string[];
    /** What one of them takes from the strength of a wave. */
    readonly price: number;
    /** First wave in which they come. */
    readonly from: number;
    /** Share of a wave that they get, compared with the others: when they are new, and what it grows by in every wave after that. */
    readonly share: number;
    readonly growth: number;
    /** Share of a wave that they may have at most. */
    readonly most: number;
}
/** Those who walk: people of the towns, and soldiers who did not make it. */
export const WALKERS = ['ZCIVA', 'ZCIVB', 'ZCIVC', 'ZCIVD'] as const, SOLDIERS = ['ZSOLA', 'ZSOLB'] as const;
export const RUNNER = 'ZRUN', DOG = 'ZDOG', SPITTER = 'ZSPIT', BURSTER = 'ZBURST', BRUTE = 'ZBRUTE', BOSS = 'ZBOSS';
export const KINDS: readonly Kind[] = [
    { names: WALKERS, price: 1, from: 1, share: 10, growth: 0, most: 1 },
    { names: SOLDIERS, price: 1.8, from: 2, share: 3, growth: 0.4, most: 0.5 },
    { names: [DOG], price: 1.8, from: 2, share: 2, growth: 0.1, most: 0.25 },
    { names: [RUNNER], price: 2.2, from: 3, share: 2, growth: 0.45, most: 0.4 },
    { names: [SPITTER], price: 3.2, from: 4, share: 1.2, growth: 0.25, most: 0.25 },
    { names: [BURSTER], price: 3.5, from: 5, share: 1.2, growth: 0.25, most: 0.25 },
    { names: [BRUTE], price: 11, from: 6, share: 1.5, growth: 0.3, most: 0.35 },
];
/** One more boss in every fifth wave. */
export const BOSS_EVERY = 5;
export const ALL_KINDS: readonly string[] = [...KINDS.flatMap(({ names }) => names), BOSS];
const DEAD = new Set(ALL_KINDS);
/** Is it one of the dead? @param name Of the rules */
export const isDead = (name: string): boolean => DEAD.has(name);
const WORTH = new Map([...KINDS.flatMap(({ names, price }) => names.map((name) => [name, price * 100] as const)), [BOSS, 4000]]);
/** Nobody can buy them. What a unit of that strength would cost, for computers that reckon in credits. */
export const getWorth = (name: string): number => WORTH.get(name) ?? 0;
/** The eight kinds that people tell apart, by the names of their texts. */
export const KIND_NAMES = ['ZWALK', 'ZSOLDIER', 'ZDOG', 'ZRUN', 'ZSPIT', 'ZBURST', 'ZBRUTE', 'ZBOSS'] as const;
export type KindName = typeof KIND_NAMES[number];
export function getKindName(name: string): KindName {
    return (WALKERS as readonly string[]).includes(name) ? 'ZWALK' : (SOLDIERS as readonly string[]).includes(name) ? 'ZSOLDIER' : name as KindName;
}
/** Names of all warheads that the dead have. */
export const HORDE_WARHEADS = ['ZBiteWH', 'ZSmashWH', 'ZCrushWH', 'ZSpitWH', 'ZGasWH', 'ZAcidWH', 'ZFumeWH'] as const;
