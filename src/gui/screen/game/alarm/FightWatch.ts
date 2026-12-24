import { reportFailure } from "@/engine/gfx/pixel/reportFailure";
import { EventType } from "@/game/event/EventType";
import { RunningClock } from "./RunningClock";
/** Tiles between two hits that still belong to the same fight. */
const REACH = 12;
/** Milliseconds after the last hit when a fight is over. While the match stands still they do not count. */
const END_TIME = 6000;
/** Milliseconds in which a new fight at the same place is the old one again. */
const NEWS_TIME = 25000;
interface Tile {
    readonly rx: number;
    readonly ry: number;
}
/** Units or buildings of the player that are hit at one place. */
export interface Fight {
    /** The one that was hit last. */
    victim: any;
    readonly victims: Set<any>;
    /** Where that one was seen last. */
    tile: any;
    /** Time of the last hit. */
    hitAt: number;
    /** The player has heard of it, or of another one that was here a short time ago. */
    isKnown: boolean;
}
export const isNear = (a: Tile, b: Tile, reach = REACH): boolean => Math.max(Math.abs(a.rx - b.rx), Math.abs(a.ry - b.ry)) <= reach;
/** Remembers where the player is being attacked. It only reads the match. */
export class FightWatch {
    /** The newest one is the last. */
    fights: Fight[] = [];
    private readonly places: { tile: Tile; at: number }[] = [];
    private readonly clock: RunningClock;
    private unsubscribe?: () => void;
    constructor(private readonly game: any, private readonly player: any) {
        this.clock = new RunningClock(game);
    }
    init(): void {
        this.unsubscribe = this.game.events.subscribe(EventType.InflictDamage, ({ target, attacker }: any) => {
            // It comes from the middle of a turn, an error here would end the match.
            try {
                this.note(target, attacker);
            }
            catch (error) {
                reportFailure("Alarm", error);
            }
        });
    }
    /** For every picture. */
    update(now: number): void {
        this.clock.update(now);
        for (const fight of this.fights) {
            this.follow(fight);
        }
        if (this.fights.some((fight) => this.isOver(fight))) {
            this.fights = this.fights.filter((fight) => !this.isOver(fight));
        }
    }
    /** From 1 at the last hit to 0 when the fight is over. */
    getHeat({ hitAt }: Fight): number {
        return Math.max(0, 1 - (this.clock.time - hitAt) / END_TIME);
    }
    dispose(): void {
        this.unsubscribe?.();
        this.fights = [];
    }
    private isOver(fight: Fight): boolean {
        return this.clock.time - fight.hitAt >= END_TIME;
    }
    /** The place goes along with whoever was hit. After the end of that one it is another one who is still there. */
    private follow(fight: Fight): void {
        const isThere = (victim: any): boolean => !victim.isDestroyed && !victim.isDisposed && victim.owner === this.player;
        if (!isThere(fight.victim)) {
            fight.victim = [...fight.victims].find((victim) => isThere(victim) && isNear(victim.tile, fight.tile)) ?? fight.victim;
        }
        if (isThere(fight.victim)) {
            fight.tile = fight.victim.tile;
        }
    }
    private note(target: any, attacker: any): void {
        // The planes of a carrier are its weapon, and what the player does to his own is no attack.
        if (!target.isTechno?.() || target.owner !== this.player || target.rules.spawned || attacker?.player === this.player) {
            return;
        }
        const { tile } = target, { time } = this.clock, fight = this.fights.find((other) => other.victims.has(target) || isNear(other.tile, tile));
        if (fight) {
            fight.victim = target;
            fight.victims.add(target);
            fight.tile = tile;
            fight.hitAt = time;
        }
        else {
            this.fights.push({ victim: target, victims: new Set([target]), tile, hitAt: time, isKnown: this.isKnown(tile) });
        }
    }
    private isKnown(tile: Tile): boolean {
        const { places, clock: { time } } = this;
        while (places.length && time - places[0].at > NEWS_TIME) {
            places.shift();
        }
        const isKnown = places.some((place) => isNear(place.tile, tile));
        if (!isKnown) {
            places.push({ tile, at: time });
        }
        return isKnown;
    }
}
