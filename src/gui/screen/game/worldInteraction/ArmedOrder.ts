/** The keys that make a special order out of a click. */
export interface OrderKeys {
    readonly ctrlKey: boolean;
    readonly shiftKey: boolean;
    readonly altKey: boolean;
    /** Whether the order comes after everything the units have to do already. Without a value Shift alone decides that. */
    readonly isQueued?: boolean;
}
/** Shift adds an order to the others. Together with Ctrl it means something else. */
export function isQueueing(keys: OrderKeys | undefined): boolean {
    return !!keys && (keys.isQueued ?? (keys.shiftKey && !keys.ctrlKey));
}
/** An order that waits for the click that gives it a place. Nobody has to hold two keys and aim at the same time. */
export interface ArmedOrder {
    /** Name of the text beside the pointer. */
    readonly caption: string;
    /** What would have to be held otherwise. */
    readonly keys: OrderKeys;
}
/** The units fight everything they meet on their way. */
export const attackMoveOrder: ArmedOrder = { caption: 'TS:AttackMove', keys: { ctrlKey: true, shiftKey: true, altKey: false } };
/** Straight there, over everything that can be crushed. */
export const forceMoveOrder: ArmedOrder = { caption: 'TS:ForceMove', keys: { ctrlKey: false, shiftKey: false, altKey: true } };
