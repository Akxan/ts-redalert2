import type { ReactNode } from 'react';
import type { IconName } from './parts';
import type { MapView, Place } from './world';
/** The amber button at the foot of the right column. */
export interface PrimaryAction {
    label: string;
    disabled?: boolean;
    /** Why it cannot be used now. The foot says it. */
    why?: string;
    onClick(): void;
}
/** The quiet button at the left of the amber one, for a second thing one may want: a map of one's own, an invitation. */
export interface SecondAction extends PrimaryAction {
    icon?: IconName;
    /** What it does. The foot says it. */
    hint?: string;
}
export interface PageKey {
    /** As on the keyboard, several with spaces between them: `↑ ↓`. */
    key: string;
    label: string;
}
export interface WayBack {
    /** Word beside the arrow at the left: where it leads. Without it nothing is to be seen and only Esc does it. */
    label?: string;
    onClick(): void;
}
/** Everything the frame of the menus has to know about a page. A page hands over a new one whenever something in it has changed. */
export interface MenuPage {
    title: string;
    /** Left column: what one works on. */
    work?: ReactNode;
    /** Right column: what belongs to it. It stands above the amber button, the room that is left over shows the map. */
    side?: ReactNode;
    /** Both columns at once. */
    wide?: ReactNode;
    /** The whole window without any columns: start page, main menu, end of a match. */
    whole?: ReactNode;
    primary?: PrimaryAction;
    second?: SecondAction;
    /** What the map behind the page shows, a function if it hangs on the size of the window. The camera flies there whenever it changes. */
    view?: MapView | (() => MapView);
    /** How long the camera takes, in ms. Otherwise 720 for another page and 620 for another view of the same. */
    flight?: number;
    /** The place on the ruler, with its coordinates. Otherwise the one the map looks at; `null`: none. */
    mark?: Place | null;
    /** Tip or reason in the foot, as long as the pointer rests on nothing that has something to say itself. */
    tip?: string;
    /** Amber word in front of the tip, otherwise 小提示. */
    tipTitle?: string;
    /** Keys at the right of the foot. */
    keys?: readonly PageKey[];
    /** Also what Esc does. Without it there is no way back. */
    back?: WayBack;
}
