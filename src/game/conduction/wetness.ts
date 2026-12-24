import type { Game } from '../Game';
/** How wet the open ground of a match is, 0 dry to 100 soaked. Always dry in matches that have no weather of their own. */
export function getWetness(game: Game): number {
    return game.weather?.wetness ?? 0;
}
