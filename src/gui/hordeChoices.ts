import { START_CHOICES, WAVE_CHOICES, ZombieLevel } from '@/game/horde/zombieOpts';
interface Strings {
    get(key: string, ...args: any[]): string;
}
export const HORDE_LEVELS: Record<ZombieLevel, string> = { [ZombieLevel.Easy]: 'TS:ZombieEasy', [ZombieLevel.Normal]: 'TS:ZombieNormal', [ZombieLevel.Hard]: 'TS:ZombieHard' };
/** "15 waves", or that they never end. */
export const describeWaves = (strings: Strings, waves: number): string => waves ? strings.get('TS:ZombieWaves', waves) : strings.get('TS:ZombieEndless');
const describeStart = (strings: Strings, seconds: number): string => seconds ? strings.get('TS:ZombieMinutes', seconds / 60) : strings.get('TS:ZombieStartUsual');
interface Choice {
    readonly value: number;
    readonly text: string;
}
/** A number that is not in the list, of a recording or another version, stands in it as well. */
const list = (choices: readonly number[], value: number, describe: (value: number) => string): Choice[] => (choices.includes(value) ? choices : [...choices, value]).map((choice) => ({ value: choice, text: describe(choice) }));
export const listLevels = (strings: Strings): Choice[] => Object.entries(HORDE_LEVELS).map(([level, key]) => ({ value: Number(level), text: strings.get(key) }));
export const listWaves = (strings: Strings, value: number): Choice[] => list(WAVE_CHOICES, value, (waves) => describeWaves(strings, waves));
export const listStarts = (strings: Strings, value: number): Choice[] => list(START_CHOICES, value, (seconds) => describeStart(strings, seconds));
