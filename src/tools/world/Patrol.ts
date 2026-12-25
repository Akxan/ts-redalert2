/** Units that go somewhere together, again and again. */
export interface Round<Place> {
    /** Nobody of them is on the way any more. */
    isIdle(): boolean;
    /** Where they are now. */
    getPlace(): Place;
    goTo(place: Place): void;
    /** Where they can go. */
    places: readonly Place[];
}
interface Point {
    rx: number;
    ry: number;
}
/** Tiles to go at least and at most. */
const NEAREST = 8, FARTHEST = 26;
/** Ticks of the clock that a group rests before it goes on. */
const REST = 3;
/** Keeps units moving, so that there is something to see before the visitor gives an order. */
export class Patrol<Place extends Point> {
    private readonly rests = new Map<Round<Place>, number>();
    /** @param random From 0 to 1, without 1 */
    constructor(private readonly rounds: readonly Round<Place>[], private readonly random: () => number = Math.random) {
        this.start();
    }
    start(): void {
        this.rounds.forEach((round) => this.rests.set(round, 0));
    }
    /** From now on somebody else decides where the group goes. */
    release(round: Round<Place>): void {
        this.rests.delete(round);
    }
    stop(): void {
        this.rests.clear();
    }
    /** @returns Whether the group goes round by itself */
    has(round: Round<Place>): boolean {
        return this.rests.has(round);
    }
    /** Called again and again by a clock. */
    update(): void {
        for (const [round, rest] of this.rests) {
            if (!round.isIdle()) {
                this.rests.set(round, REST);
            }
            else if (rest > 0) {
                this.rests.set(round, rest - 1);
            }
            else {
                const { rx, ry } = round.getPlace();
                const near = round.places.filter((place) => {
                    const way = Math.hypot(place.rx - rx, place.ry - ry);
                    return way >= NEAREST && way <= FARTHEST;
                });
                if (near.length) {
                    round.goTo(near[Math.floor(this.random() * near.length)]);
                }
            }
        }
    }
}
