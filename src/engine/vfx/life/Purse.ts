import type { LifePlayer } from "./matchTypes";
/** Finds out what something paid by comparing the credits of a player before and after it. */
export class Purse {
    private before = new Map<LifePlayer, number>();
    /** Remembers what the players have now, everything noted earlier is forgotten. */
    note(players: Iterable<LifePlayer>): void {
        this.before.clear();
        for (const player of players) {
            this.before.set(player, player.credits ?? 0);
        }
    }
    /** What a player has got or spent since then, 0 for one that was not noted. Counts only once. */
    take(player: LifePlayer): number {
        const before = this.before.get(player);
        this.before.delete(player);
        return before === undefined ? 0 : (player.credits ?? 0) - before;
    }
}
