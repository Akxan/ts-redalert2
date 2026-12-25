import type { ActionsApi } from '@/game/api/ActionsApi';
import type { OrderType } from '@/game/order/OrderType';
import type { Own, Place } from './Sight';
interface Order {
    readonly type: OrderType;
    readonly x?: number;
    readonly y?: number;
    readonly units: number[];
}
/** Ticks after which somebody who does nothing hears the same order again. */
const PATIENCE = 45;
/** Tells units what to do, once and all that shall do the same together. */
export class Orders {
    private readonly given = new Map<number, { key: string; at: number }>();
    private readonly waiting = new Map<string, Order>();
    /** @param isOnMap Is there a cell at that place? */
    constructor(private readonly actions: ActionsApi, private readonly now: () => number, private readonly isOnMap: (rx: number, ry: number) => boolean) { }
    move(unit: Own, type: OrderType, { rx, ry }: Place): void {
        let x = Math.max(1, Math.round(rx)), y = Math.max(1, Math.round(ry));
        // Beyond the edge of the map: as far in that direction as there is ground.
        for (let i = 0; i < 6 && !this.isOnMap(x, y); i++) {
            x = Math.round((x + unit.rx) / 2);
            y = Math.round((y + unit.ry) / 2);
        }
        this.isOnMap(x, y) && this.give(unit, type, x, y);
    }
    /** @param target Number of the thing that the order is about */
    aim(unit: Own, type: OrderType, target: number): void {
        this.give(unit, type, target);
    }
    do(unit: Own, type: OrderType): void {
        this.give(unit, type);
    }
    /** What it was told last. */
    targetOf(unit: Own, type: OrderType): number | undefined {
        const [kind, x, y] = this.given.get(unit.id)?.key.split(' ') ?? [];
        return kind === String(type) && y === 'undefined' ? Number(x) : undefined;
    }
    flush(): void {
        for (const { type, x, y, units } of this.waiting.values()) {
            this.actions.orderUnits(units, type, x, y);
        }
        this.waiting.clear();
        if (this.given.size > 400) {
            const old = this.now() - 3000;
            this.given.forEach(({ at }, id) => at < old && this.given.delete(id));
        }
    }
    private give({ id, isIdle }: Own, type: OrderType, x?: number, y?: number): void {
        const key = `${type} ${x} ${y}`, last = this.given.get(id), now = this.now();
        if (last?.key === key && (!isIdle || now - last.at < PATIENCE)) {
            return;
        }
        this.given.set(id, { key, at: now });
        const order = this.waiting.get(key);
        order ? order.units.push(id) : this.waiting.set(key, { type, x, y, units: [id] });
    }
}
