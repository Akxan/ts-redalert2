import type { HordeTrait } from '@/game/horde/HordeTrait';
import { HordePhase } from '@/game/horde/HordeTrait';
import type { Fight } from './FightWatch';
import { RunningClock } from './RunningClock';
import { describeSides, findHome } from './sides';
/** Milliseconds for which a place is shown after the last one has come out of the ground there. */
const LINGER = 8000;
/** The dead come out of the ground there, soon or already. */
export interface Crowd {
    readonly tile: any;
    readonly wave: number;
    /** In words. */
    readonly from: string;
    /** The player has read of it. */
    isKnown: boolean;
}
export const isCrowd = (cause: Fight | Crowd): cause is Crowd => 'wave' in cause;
/** Knows the places from which a wave comes, from the warning until all of it is there. It only reads the match. */
export class WaveWatch {
    crowds: readonly Crowd[] = [];
    private places: readonly any[] = [];
    private shownUntil = -Infinity;
    private readonly clock: RunningClock;
    constructor(private readonly game: any, private readonly player: any, private readonly strings: { get(key: string, ...args: any[]): string }) {
        this.clock = new RunningClock(game);
    }
    /** For every picture. */
    update(now: number): void {
        const { clock, game, game: { hordeTrait } } = this, { places, isComing, phase, wave } = hordeTrait as HordeTrait;
        clock.update(now);
        if (places !== this.places) {
            this.places = places;
            const home = findHome(game, this.player);
            this.crowds = home ? places.map((tile) => ({ tile, wave, from: describeSides(this.strings, home, [tile]), isKnown: false })) : [];
        }
        if (isComing) {
            this.shownUntil = clock.time + LINGER;
        }
        if (this.crowds.length && (phase === HordePhase.Over || clock.time > this.shownUntil)) {
            this.crowds = [];
        }
    }
}
