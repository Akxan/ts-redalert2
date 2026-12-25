/** Whether a part can be used, and what the foot of the page says about it. */
export interface Available {
    /** What it does. The foot of the page shows it while the pointer or the focus is on it. */
    hint?: string;
    disabled?: boolean;
    /** Why it cannot be used now. The foot shows this instead of the hint. */
    why?: string;
}
/**
 * Attributes for the element of a part. It is never `disabled` for the browser: such an element gets neither focus
 * nor pointer, and nobody could find out why it does not work.
 */
export function availability({ hint, disabled, why }: Available, name?: string): Record<string, string | undefined> {
    return {
        'data-r-tooltip': (disabled && why) || hint,
        'data-r-title': name,
        'aria-disabled': disabled ? 'true' : undefined,
    };
}
