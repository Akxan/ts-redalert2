import type { HealthTrait } from '@/game/gameobject/trait/HealthTrait';
interface Updatable {
    isSpawned: boolean;
    healthTrait?: HealthTrait;
    cachedTraits: { tick: any[] };
    isTerrain(): boolean;
    update(game: any): void;
}
/** An object and its place in the order. */
interface Turn {
    object: Updatable;
    order: number;
    isAwake: boolean;
    isGone: boolean;
    /** As long as it hears of the tick through nothing but its hit points. */
    canRest: boolean;
}
/**
 * What is told of every tick, in the order in which it came into the world. A tree that nobody hurt has nothing to do in a tick, and there
 * are thousands of them on a map: it is passed over until it wakes up, and then it has the turn among the others that it always had.
 */
export class UpdateOrder {
    private turns = new Map<Updatable, Turn>();
    private awake: Turn[] = [];
    /** Both since the last tick began: they are sorted in when the next one does. */
    private added: Turn[] = [];
    private woken: Turn[] = [];
    /** Woken by a turn before their own, so that they still have it in this tick. */
    private due: Turn[] = [];
    private nextOrder = 0;
    private currentOrder = Number.POSITIVE_INFINITY;
    private endOrder = 0;
    private mustTidyUp = false;
    get size(): number {
        return this.turns.size;
    }
    [Symbol.iterator](): IterableIterator<Updatable> {
        return this.turns.keys();
    }
    has(object: Updatable): boolean {
        return this.turns.has(object);
    }
    add(object: Updatable): void {
        if (this.turns.has(object)) {
            return;
        }
        const { healthTrait, cachedTraits: { tick } } = object;
        const canRest = object.isTerrain() && !!healthTrait && tick[0] === healthTrait;
        const isAwake = !canRest || !canRestNow(object);
        const turn: Turn = { object, order: this.nextOrder++, isAwake, isGone: false, canRest };
        this.turns.set(object, turn);
        if (isAwake) {
            this.added.push(turn);
        }
        if (canRest) {
            healthTrait.onUnsettled = () => this.wake(object);
        }
    }
    delete(object: Updatable): boolean {
        const turn = this.turns.get(object);
        if (!turn) {
            return false;
        }
        turn.isGone = true;
        this.mustTidyUp = true;
        return this.turns.delete(object);
    }
    /** From now on it takes part in the ticks again. */
    wake(object: Updatable): void {
        const turn = this.turns.get(object);
        if (!turn || turn.isAwake) {
            return;
        }
        turn.isAwake = true;
        this.woken.push(turn);
        if (turn.order > this.currentOrder && turn.order < this.endOrder) {
            insertTurn(this.due, turn);
        }
    }
    /** One tick. Who comes into the world while it runs has the first turn in the next one. */
    run(game: any): void {
        this.tidyUp();
        this.due.length = 0;
        this.endOrder = this.nextOrder;
        for (const turn of this.awake) {
            while (this.due.length && this.due[0].order < turn.order) {
                this.take(this.due.shift()!, game);
            }
            this.take(turn, game);
        }
        while (this.due.length) {
            this.take(this.due.shift()!, game);
        }
        this.currentOrder = Number.POSITIVE_INFINITY;
    }
    private take({ object, order }: Turn, game: any): void {
        this.currentOrder = order;
        if (object.isSpawned) {
            object.update(game);
        }
    }
    private tidyUp(): void {
        const { awake, added, woken } = this;
        if (this.mustTidyUp) {
            this.mustTidyUp = false;
            let count = 0;
            for (const turn of awake) {
                if (turn.isGone) {
                    continue;
                }
                if (turn.canRest) {
                    if (canRestNow(turn.object)) {
                        turn.isAwake = false;
                        continue;
                    }
                    this.mustTidyUp = true;
                }
                awake[count++] = turn;
            }
            awake.length = count;
        }
        for (const turn of added) {
            if (!turn.isGone) {
                awake.push(turn);
                this.mustTidyUp ||= turn.canRest;
            }
        }
        added.length = 0;
        for (const turn of woken) {
            if (!turn.isGone) {
                insertTurn(awake, turn);
                this.mustTidyUp = true;
            }
        }
        woken.length = 0;
    }
}
function canRestNow({ healthTrait, cachedTraits: { tick } }: Updatable): boolean {
    return tick.length === 1 && healthTrait!.isSettled();
}
function insertTurn(turns: Turn[], turn: Turn): void {
    let start = 0;
    let end = turns.length;
    while (start < end) {
        const middle = (start + end) >> 1;
        if (turns[middle].order < turn.order) {
            start = middle + 1;
        }
        else {
            end = middle;
        }
    }
    turns.splice(start, 0, turn);
}
