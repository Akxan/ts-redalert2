import { AttackTask } from '@/game/gameobject/task/AttackTask';
import { HarvesterStatus } from '@/game/gameobject/trait/HarvesterTrait';
import { OrderType } from '@/game/order/OrderType';
/** Milliseconds. An order needs a moment until the match knows it, a longer one if other computers take part. */
const DELIVERY_TIME = 1500;
/** Milliseconds. The second half of a double click is no second order. */
const DOUBLE_CLICK_TIME = 500;
/** Whether the unit is doing what somebody has told it. It does not have to finish what it has begun by itself, like shooting back or fetching ore. */
function isBusy({ unitOrderTrait, harvesterTrait }: any): boolean {
    if (unitOrderTrait.orders.length || unitOrderTrait.currentWaypoint) {
        return true;
    }
    if (harvesterTrait && harvesterTrait.status !== HarvesterStatus.Idle) {
        return false;
    }
    const task = unitOrderTrait.getCurrentTask();
    return !!task && !(task instanceof AttackTask && task.options.force === undefined);
}
const isAttack = (orderType: OrderType): boolean => orderType === OrderType.Attack || orderType === OrderType.ForceAttack;
/** Knows what a click with Shift means, which adds something to all that the units have to do already. */
export class OrderQueue {
    /** The last order that a unit got this way. */
    private readonly deliveries = new WeakMap<any, { orderType: OrderType; time: number }>();
    private lastOrder?: { orderType: OrderType; target: any; units: readonly any[]; time: number };
    /** @param longest Number of orders that a unit remembers at most */
    constructor(private readonly longest: number) { }
    /**
     * Notes the order.
     * @returns Whether the units have to finish something before
     */
    add(units: readonly any[], orderType: OrderType, target: any, time: number): boolean {
        const hasToWait = units.some((unit) => isBusy(unit) || !!this.getDelivery(unit, time));
        units.forEach((unit) => this.deliveries.set(unit, { orderType, time }));
        this.lastOrder = { orderType, target, units, time };
        return hasToWait;
    }
    /** Whether these units have just got the very same order. */
    isRepeated(units: readonly any[], orderType: OrderType, target: any, time: number): boolean {
        const { lastOrder } = this;
        return !!lastOrder && time - lastOrder.time < DOUBLE_CLICK_TIME && lastOrder.orderType === orderType && !!target && lastOrder.target?.equals(target) &&
            units.length === lastOrder.units.length && units.every((unit, i) => unit === lastOrder.units[i]);
    }
    /** @returns Name of the text that tells why nothing can be added, undefined if it can */
    getRefusal(units: readonly any[], time: number): string | undefined {
        for (const unit of units) {
            const { orders } = unit.unitOrderTrait;
            if (orders.length >= this.longest) {
                return 'TS:QueueFull';
            }
            if (orders[orders.length - 1]?.terminal) {
                return 'TS:QueueEnds';
            }
            if (unit.rules.manualReload && this.endsWithAttack(unit, time)) {
                return 'TS:QueueReload';
            }
        }
        return undefined;
    }
    /** After that a plane flies home for a new load and forgets what else it should do. */
    private endsWithAttack(unit: any, time: number): boolean {
        const { orders } = unit.unitOrderTrait;
        const last = this.getDelivery(unit, time) ?? orders[orders.length - 1];
        return last ? isAttack(last.orderType) : unit.unitOrderTrait.getCurrentTask() instanceof AttackTask;
    }
    /** An order that the match may not know yet. */
    private getDelivery(unit: any, time: number): { orderType: OrderType } | undefined {
        const delivery = this.deliveries.get(unit);
        return delivery && time - delivery.time < DELIVERY_TIME ? delivery : undefined;
    }
}
