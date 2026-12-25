import type { PixelIcon } from '@/engine/gfx/pixel/PixelIcons';
export type TooltipTone = 'plain' | 'cost' | 'good' | 'bad';
export interface TooltipRow {
    icon: PixelIcon;
    text: string;
    tone: TooltipTone;
}
/** Content of a detailed tooltip. UI objects offer it as `userData.tooltipDetails`, a function that is called while the tooltip is shown. */
export interface TooltipDetails {
    title: string;
    rows: TooltipRow[];
    /** A sentence below the rows. It has lines of its own when it is long. */
    note?: TooltipRow;
    /** Lower edge on the screen, for things that must not disappear below the tooltip. Otherwise it is beside the pointer. */
    bottom?: number;
    /** Bar under the title, 0 to 1. */
    health?: number;
}
