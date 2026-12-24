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
}
