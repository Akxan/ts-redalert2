import type { RoomOptions, SeatChoice } from '@/network/online/gameOptions';
import type { ClientMessage, RoomState } from '@/network/online/protocol';

/** A slider sends every step it is dragged over; the server would take that for an attack. */
const OPTIONS_MILLIS = 200;
/** By then the answer of the server is here. */
const SETTLE_MILLIS = 1500;

/**
 * What this player wants in his room and the server has not confirmed yet. His fields show the wish at once, and
 * the next one builds on it; soon after, or when the server refuses, they show what holds.
 */
export class RoomWishes {
    private options?: RoomOptions;
    /** By the number of the seat. */
    private readonly choices = new Map<number, SeatChoice>();
    private optionsTimer?: ReturnType<typeof setTimeout>;
    private settleTimer?: ReturnType<typeof setTimeout>;
    private _revision = 0;

    constructor(private readonly tell: (message: ClientMessage) => void, private readonly onChange: () => void) { }

    /** Rises whenever the fields have to show again what holds. */
    get revision(): number {
        return this._revision;
    }

    send(wish: ClientMessage): void {
        if (wish.type === 'set-options') {
            this.options = wish.options;
            this.optionsTimer ??= setTimeout(() => this.flush(), OPTIONS_MILLIS);
        }
        else {
            this.flush();
            this.tell(wish);
        }
        if (wish.type === 'set-choice') {
            this.choices.set(wish.seat, wish.choice);
        }
        else if (wish.type === 'set-seat-kind') {
            this.choices.delete(wish.seat);
        }
        clearTimeout(this.settleTimer);
        this.settleTimer = setTimeout(() => this.settle(), SETTLE_MILLIS);
        this.onChange();
    }

    /** Rules that are still waiting go out now. */
    flush(): void {
        if (this.optionsTimer !== undefined) {
            clearTimeout(this.optionsTimer);
            this.optionsTimer = undefined;
            this.tell({ type: 'set-options', options: this.options! });
        }
    }

    settle(): void {
        clearTimeout(this.settleTimer);
        this.flush();
        this.options = undefined;
        this.choices.clear();
        this._revision++;
        this.onChange();
    }

    /** The room as it will be when the server agrees. */
    applyTo(room: RoomState): RoomState {
        return {
            ...room,
            options: this.options ?? room.options,
            seats: room.seats.map((seat, index) => seat.kind === 'player' || seat.kind === 'ai' ? { ...seat, ...this.choices.get(index) } : seat),
        };
    }
}
