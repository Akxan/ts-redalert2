import { BOSS, BOSS_EVERY, DOG, KINDS } from './kinds';
import type { ZombieLevel } from './zombieOpts';
/** Strength of the first wave for one player, and how it grows from wave to wave: by a share of the first one, and faster and faster. */
const FIRST = [8, 12, 17], GROWTH = [0.3, 0.55, 0.7], HASTE = [0.015, 0.05, 0.055];
/** What every further player adds: together they also have more guns at one place. */
const PER_PLAYER = 0.75;
/** Fog and storm bring more of them. */
const GLOOM = 0.25;
/** Dogs come in packs of that many. */
const PACK = 4;
export interface WaveInput {
    /** From 1 on. */
    readonly wave: number;
    readonly level: ZombieLevel;
    readonly players: number;
    /** 0 to 1, how badly one sees. */
    readonly gloom: number;
}
export function getStrength({ wave, level, players, gloom }: WaveInput): number {
    const n = wave - 1;
    return FIRST[level] * (1 + GROWTH[level] * n + HASTE[level] * n * n) * (1 + PER_PLAYER * (Math.max(1, players) - 1)) * (1 + GLOOM * gloom);
}
/** Waves with bosses until there is one more of them in it. */
const MORE_BOSSES = [4, 2, 2];
/** Bosses in a wave: one in every fifth, more in the later ones and for many players. */
export function countBosses({ wave, level, players }: WaveInput): number {
    return wave % BOSS_EVERY ? 0 : Math.min(6, Math.ceil(wave / BOSS_EVERY / MORE_BOSSES[level] * (1 + (players - 1) / 3)));
}
/**
 * Who comes in a wave, in the order in which they come: mixed, the bosses in the second half.
 * @param random Whole number between two others, both included
 */
export function composeWave(input: WaveInput, random: (min: number, max: number) => number): string[] {
    const { wave } = input, strength = getStrength(input), kinds = KINDS.filter(({ from }) => from <= wave);
    const shares = kinds.map(({ share, growth, from }) => share + growth * (wave - from)), all = shares.reduce((sum, share) => sum + share, 0);
    const crowd: string[] = [];
    let left = strength;
    // The dear ones first, whatever is left of the strength walks.
    for (let i = kinds.length - 1; i >= 0; i--) {
        const { names, price, most } = kinds[i], count = i ? Math.floor(strength * Math.min(most, shares[i] / all) / price) : Math.max(1, Math.round(left / price));
        left -= count * price;
        for (let k = 0; k < count; k++) {
            crowd.push(names[random(0, names.length - 1)]);
        }
    }
    for (let i = crowd.length - 1; i > 0; i--) {
        const j = random(0, i);
        [crowd[i], crowd[j]] = [crowd[j], crowd[i]];
    }
    gatherDogs(crowd);
    for (let i = countBosses(input); i > 0; i--) {
        crowd.splice(random(Math.floor(crowd.length / 2), crowd.length), 0, BOSS);
    }
    return crowd;
}
/** Every dog that comes first brings the rest of its pack along. */
function gatherDogs(crowd: string[]): void {
    const others = crowd.filter((name) => name !== DOG), places = crowd.flatMap((name, i) => name === DOG ? [i] : []);
    crowd.splice(0, crowd.length, ...others);
    for (let i = 0; i < places.length; i += PACK) {
        const pack = Math.min(PACK, places.length - i);
        crowd.splice(Math.min(crowd.length, places[i]), 0, ...Array<string>(pack).fill(DOG));
    }
}
/** Money for everybody who is still there when a wave is beaten. */
export function getReward(wave: number): number {
    return 500 + 150 * wave;
}
/** Directions from which a wave comes. */
export function countSides(wave: number, level: ZombieLevel): number {
    return Math.min(4, 1 + Math.floor((wave - 1 + level) / 3));
}
