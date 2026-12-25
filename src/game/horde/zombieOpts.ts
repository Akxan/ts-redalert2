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
    /** Seconds until the first wave comes, 0 = as long as it takes to put up a small base. */
    readonly start: number;
}
export const WAVE_CHOICES: readonly number[] = [5, 10, 15, 25, 0];
export const START_CHOICES: readonly number[] = [60, 0, 300, 480];
export const DEFAULT_ZOMBIES: ZombieOpts = { level: ZombieLevel.Normal, waves: 15, infection: true, start: 0 };
const MOST_WAVES = 99, LONGEST_START = 1800;
/** In few signs, for preferences and recordings. */
export const writeZombieOpts = ({ level, waves, infection, start }: ZombieOpts): string => [level, waves, Number(infection), start].join(',');
export function parseZombieOpts(text: string): ZombieOpts | undefined {
    const [level, waves, infection, start] = text.split(',').map((part) => part.trim() === '' ? NaN : Number(part));
    return readZombieOpts({ level, waves, infection: infection === 1 ? true : infection === 0 ? false : undefined, start });
}
/** Makes proper options of what came over the network or out of a file, or nothing if there is no sense in it. */
export function readZombieOpts(from: unknown): ZombieOpts | undefined {
    const { level, waves, infection, start = 0 } = (from ?? {}) as Partial<Record<keyof ZombieOpts, unknown>>;
    const isNumber = (value: unknown, most: number): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= most;
    return isNumber(level, ZombieLevel.Hard) && isNumber(waves, MOST_WAVES) && isNumber(start, LONGEST_START) && typeof infection === 'boolean' ? { level, waves, infection, start } : undefined;
}
