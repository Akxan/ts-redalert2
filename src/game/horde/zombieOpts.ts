/** How strong the dead are. */
export enum ZombieLevel {
    Easy = 0,
    Normal = 1,
    Hard = 2
}
/** All players together against the dead. A match without these options has none. */
export interface ZombieOpts {
    readonly level: ZombieLevel;
    /** Waves until the players have won, 0 = they come until nobody is left. */
    readonly waves: number;
    /** People killed by the dead rise again and join them. */
    readonly infection: boolean;
}
export const WAVE_CHOICES: readonly number[] = [5, 10, 15, 25, 0];
export const DEFAULT_ZOMBIES: ZombieOpts = { level: ZombieLevel.Normal, waves: 15, infection: true };
const MOST_WAVES = 99;
/** Makes proper options of what came over the network or out of a file, or nothing if there is no sense in it. */
export function readZombieOpts(from: unknown): ZombieOpts | undefined {
    const { level, waves, infection } = (from ?? {}) as Partial<Record<keyof ZombieOpts, unknown>>;
    const isNumber = (value: unknown, most: number): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= most;
    return isNumber(level, ZombieLevel.Hard) && isNumber(waves, MOST_WAVES) && typeof infection === 'boolean' ? { level, waves, infection } : undefined;
}
