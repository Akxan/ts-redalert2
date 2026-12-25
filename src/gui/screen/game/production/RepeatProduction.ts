import { ObjectType } from "@/engine/type/ObjectType";
import { UpdateType } from "@/game/action/UpdateQueueAction";
import { GameStatus } from "@/game/Game";
import { GameSpeed } from "@/game/GameSpeed";
import { type ProductionQueue, QueueStatus, type QueueType } from "@/game/player/production/ProductionQueue";
import { reportFailure } from "@/engine/gfx/pixel/reportFailure";
import { RepeatState } from "./RepeatState";
/** The switches as plain data. */
export interface SavedRepeats {
    kinds: { name: string; type: ObjectType }[];
}
/** Sends what a click on the icon would send. */
export type SendQueueUpdate = (queueType: QueueType, updateType: UpdateType, rules: any, quantity: number) => void;
/** An order on its way to the match. It arrives some ticks later, or much later on a slow line. */
interface SentOrder {
    /** Less than zero takes something out of the queue. */
    readonly quantity: number;
    readonly sentAt: number;
    /** The last time the match would have refused it. */
    refusedAt?: number;
}
interface RepeatedKind {
    readonly rules: any;
    readonly queue: ProductionQueue;
    /** How many are in the queue. */
    count: number;
    /** There is never more than one on its way, otherwise a slow answer would bring too many. */
    order?: SentOrder;
    /** The player has just switched it on and wants to hear that it begins. */
    isNew: boolean;
    /** Number of its last order, from a count of all orders. Zero before the first one. */
    turn: number;
    /** Switched off, but the last order is still on its way. */
    isEnding: boolean;
    factoryLostAt?: number;
    shownState?: RepeatState;
}
/** The one in the works and the next one. More would only make a wrong number on the icon. */
const AHEAD = 1;
/** Ticks between two looks at whatever a kind is waiting for. */
const CHECK_INTERVAL = 5;
/** Without any factory the player has other worries, and a new one much later should not begin to build by itself. */
const FACTORY_TICKS = 60 * GameSpeed.BASE_TICKS_PER_SECOND;
/** An order that the match may have refused is given up after the longest answer so far and this many ticks. */
const REFUSED_TICKS = 2 * GameSpeed.BASE_TICKS_PER_SECOND;
/** Any other order arrives, however slow the line is. This is only for one that got lost. */
const LOST_TICKS = 60 * GameSpeed.BASE_TICKS_PER_SECOND;
const countIn = (queue: ProductionQueue, rules: any): number => queue.find(rules).reduce((sum, { quantity }) => sum + quantity, 0);
/**
 * Builds chosen kinds of units again and again. It belongs to the page of the player: it only looks at the queues and
 * sends the same orders as clicks on the icons, so the match, its recording and the other players know nothing of it.
 */
export class RepeatProduction {
    private readonly kinds = new Map<any, RepeatedKind>();
    private checkedAt = -Infinity;
    private isDue = false;
    private longestAnswer = 0;
    private lastTurn = 0;
    /** @param onChange An icon of this queue looks different now */
    constructor(private readonly game: any, private readonly player: any, private readonly send: SendQueueUpdate, private readonly onChange: (queue: ProductionQueue) => void) { }
    canRepeat(rules: any): boolean {
        return rules.type !== ObjectType.Building && Math.abs(rules.buildLimit ?? Infinity) > 1;
    }
    isOn(rules: any): boolean {
        const kind = this.kinds.get(rules);
        return !!kind && !kind.isEnding;
    }
    getState(rules: any): RepeatState {
        if (!this.isOn(rules)) {
            return this.canRepeat(rules) ? RepeatState.Off : RepeatState.Impossible;
        }
        const { count, order } = this.kinds.get(rules)!;
        return count || order ? RepeatState.On : RepeatState.Waiting;
    }
    /** @returns Whether it is on now */
    toggle(rules: any): boolean {
        const isOn = !this.isOn(rules) && this.canRepeat(rules);
        if (isOn) {
            this.switchOn(rules, true);
        }
        else if (this.kinds.has(rules)) {
            this.kinds.get(rules)!.isEnding = true;
        }
        this.isDue = true;
        this.update();
        return isOn;
    }
    /** How many places of the queue an order by hand may take from the units that come by themselves. */
    getYieldingCount(queue: ProductionQueue): number {
        return this.getTail(queue).length;
    }
    /** An order by hand at the end of the queue. Whatever comes by itself goes behind it. */
    orderByHand(queue: ProductionQueue, rules: any, quantity: number): void {
        const waiting = this.getWaiting(queue);
        if (waiting.every((kind) => kind.rules === rules)) {
            this.send(queue.type, UpdateType.Add, rules, quantity);
            return;
        }
        // All these orders are carried out in one tick, nobody sees the queue in between.
        let room = queue.maxSize - queue.currentSize + this.getYieldingCount(queue) - quantity;
        waiting.forEach((kind) => this.send(queue.type, UpdateType.Cancel, kind.rules, 1));
        this.send(queue.type, UpdateType.Add, rules, quantity);
        waiting.forEach((kind) => room-- > 0 && this.send(queue.type, UpdateType.Add, kind.rules, 1));
    }
    /**
     * The player takes a kind out of the queue, which ends its repetition as well.
     * @returns How many have to go: one of his, and the one that has come by itself
     */
    cancel(queue: ProductionQueue, rules: any, isAll: boolean): number {
        const kind = this.kinds.get(rules), pending = Math.max(0, kind?.order?.quantity ?? 0), all = countIn(queue, rules) + pending;
        const own = kind && this.hasOwn(kind) ? 1 : 0;
        if (this.kinds.delete(rules)) {
            this.onChange(queue);
        }
        return isAll ? all : Math.min(all, 1 + own);
    }
    /**
     * Something has happened in a queue. This comes from the middle of a tick, so it only takes a note.
     * @returns Whether it grew by itself, which is no news for the player
     */
    notice(queue: ProductionQueue): boolean {
        try {
            return this.readQueue(queue);
        }
        catch (error) {
            this.giveUp(error);
            return false;
        }
    }
    private readQueue(queue: ProductionQueue): boolean {
        let isRepeated = false;
        for (const kind of this.kinds.values()) {
            if (kind.queue !== queue) {
                continue;
            }
            const { order } = kind, count = countIn(queue, kind.rules), growth = count - kind.count;
            kind.count = count;
            if (order && growth * order.quantity > 0) {
                this.longestAnswer = Math.max(this.longestAnswer, this.game.currentTick - order.sentAt);
                kind.order = undefined;
            }
            else if (order && this.isHeld(kind)) {
                order.refusedAt = this.game.currentTick;
            }
            if (growth > 0) {
                isRepeated ||= !kind.isNew;
                kind.isNew = false;
            }
            if (growth) {
                this.isDue = true;
            }
        }
        return isRepeated;
    }
    /** Between two ticks: gives the orders that are due. Costs nothing while no kind is switched on. */
    update(): void {
        if (!this.kinds.size) {
            return;
        }
        const { currentTick, status } = this.game;
        if (!this.isDue && currentTick - this.checkedAt < CHECK_INTERVAL) {
            return;
        }
        this.isDue = false;
        this.checkedAt = currentTick;
        try {
            const { defeated, resigned } = this.player, isOver = defeated || resigned || status === GameStatus.Ended;
            // Whoever had the last turn is asked last: on an airfield only one place may become free.
            for (const kind of [...this.kinds.values()].sort((a, b) => a.turn - b.turn)) {
                if (isOver || !this.goOn(kind, currentTick)) {
                    this.kinds.delete(kind.rules);
                }
                const state = this.getState(kind.rules);
                if (state !== kind.shownState) {
                    kind.shownState = state;
                    this.onChange(kind.queue);
                }
            }
        }
        catch (error) {
            this.giveUp(error);
        }
    }
    /** A match without this help is better than none. */
    private giveUp(error: unknown): void {
        this.kinds.clear();
        reportFailure("Repeated production", error);
    }
    read(): SavedRepeats {
        return { kinds: [...this.kinds.values()].filter(({ isEnding }) => !isEnding).map(({ rules: { name, type } }) => ({ name, type })) };
    }
    /** Takes the switches from `read()`. Whatever this match does not know is left out. */
    write(value: unknown): void {
        const queues = new Set([...this.kinds.values()].map(({ queue }) => queue)), kinds = (value as Partial<SavedRepeats> | undefined)?.kinds;
        this.kinds.clear();
        for (const { name, type } of Array.isArray(kinds) ? kinds.filter((kind) => !!kind) : []) {
            if (type !== ObjectType.Building && typeof name === "string" && this.game.rules.hasObject(name, type)) {
                const rules = this.game.rules.getObject(name, type);
                if (this.canRepeat(rules)) {
                    this.switchOn(rules, false);
                }
            }
        }
        this.isDue = true;
        queues.forEach((queue) => this.onChange(queue));
    }
    private switchOn(rules: any, isNew: boolean): void {
        const kind = this.kinds.get(rules);
        if (kind) {
            kind.isEnding = false;
            return;
        }
        const queue = this.player.production.getQueueForObject(rules);
        this.kinds.set(rules, { rules, queue, count: countIn(queue, rules), isNew, turn: 0, isEnding: false });
    }
    /** @returns False if the repetition of this kind is over */
    private goOn(kind: RepeatedKind, tick: number): boolean {
        const { rules } = kind, { production } = this.player;
        const isPossible = !kind.isEnding && production.isAvailableForProduction(rules);
        const room = isPossible ? this.getRoom(kind) : 0;
        if (kind.order && this.isOnItsWay(kind.order, kind.order.quantity > 0 && !kind.isEnding && room <= 0, tick)) {
            return true;
        }
        kind.order = undefined;
        if (kind.isEnding) {
            if (!this.hasOwn(kind)) {
                return false;
            }
            this.give(kind, -1, tick);
            return true;
        }
        if (isPossible || production.hasFactoryFor(rules)) {
            kind.factoryLostAt = undefined;
        }
        else if (tick - (kind.factoryLostAt ??= tick) >= FACTORY_TICKS) {
            return false;
        }
        const missing = AHEAD + Number(this.isNext(kind)) - kind.count, quantity = Math.min(missing, room);
        if (quantity > 0) {
            this.give(kind, quantity, tick);
        }
        return true;
    }
    private give(kind: RepeatedKind, quantity: number, tick: number): void {
        kind.order = { quantity, sentAt: tick };
        kind.turn = ++this.lastTurn;
        this.send(kind.queue.type, quantity > 0 ? UpdateType.Add : UpdateType.Cancel, kind.rules, Math.abs(quantity));
    }
    private isOnItsWay(order: SentOrder, isRefused: boolean, tick: number): boolean {
        if (isRefused) {
            order.refusedAt = tick;
        }
        return order.refusedAt === undefined ? tick - order.sentAt < LOST_TICKS : tick - order.refusedAt < REFUSED_TICKS + 2 * this.longestAnswer;
    }
    /** Whether this kind is in the works, or will be as soon as its order arrives. */
    private isNext({ rules, queue }: RepeatedKind): boolean {
        const first = queue.getFirst();
        return first ? first.rules === rules : ![...this.kinds.values()].some((other) => other.queue === queue && other.rules !== rules && other.order);
    }
    /** Whether the last one in the queue has come by itself. As long as nothing was ordered here, all of them are from the player. */
    private hasOwn(kind: RepeatedKind): boolean {
        return kind.turn > 0 && this.getWaiting(kind.queue).includes(kind);
    }
    /** The match takes no more of a kind that the player has stopped. */
    private isHeld({ rules, queue }: RepeatedKind): boolean {
        return queue.status === QueueStatus.OnHold && queue.getFirst()?.rules === rules;
    }
    /** How many the match would accept now. */
    private getRoom(kind: RepeatedKind): number {
        if (this.isHeld(kind)) {
            return 0;
        }
        const { rules, queue, count } = kind, { buildLimit } = rules;
        const onTheirWay = [...this.kinds.values()].reduce((sum, other) => sum + (other !== kind && other.queue === queue ? Math.max(0, other.order?.quantity ?? 0) : 0), 0);
        const room = queue.maxSize - queue.currentSize - onTheirWay;
        if (!Number.isFinite(buildLimit ?? Infinity)) {
            return room;
        }
        const built = buildLimit < 0
            ? this.player.getLimitedUnitsBuilt(rules.name)
            : this.player.getOwnedObjectsByType(rules.type, true).filter(({ name }: any) => name === rules.name).length;
        return Math.min(room, Math.abs(buildLimit) - built - count);
    }
    /** The kinds whose next unit has come by itself and waits at the end of the queue. */
    private getTail(queue: ProductionQueue): RepeatedKind[] {
        const tail: RepeatedKind[] = [], items = queue.getAll();
        for (let i = items.length - 1; i >= 0; i--) {
            const kind = this.kinds.get(items[i].rules), quantity = i ? items[i].quantity : items[i].quantity - 1;
            if (!kind || !quantity || tail.includes(kind)) {
                break;
            }
            tail.unshift(kind);
            if (quantity > AHEAD) {
                // The rest of them has been ordered by hand.
                break;
            }
        }
        return tail;
    }
    /** The same with those that are on their way there. */
    private getWaiting(queue: ProductionQueue): RepeatedKind[] {
        const waiting = this.getTail(queue);
        for (const kind of this.kinds.values()) {
            const { order } = kind;
            if (kind.queue === queue && order && order.quantity > 0 && order.refusedAt === undefined && !waiting.includes(kind)) {
                waiting.push(kind);
            }
        }
        return waiting;
    }
}
