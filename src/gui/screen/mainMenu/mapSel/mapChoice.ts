import { compareTexts } from '@/language/formats';
import type { ListedMap } from '@/gui/shell/world';
/** Saved with the options of the player: the values stay. */
export enum SortType {
    None = '',
    NameAsc = 'nameAsc',
    NameDesc = 'nameDesc',
    MaxSlotsAsc = 'maxSlotsAsc',
    MaxSlotsDesc = 'maxSlotsDesc',
}
export interface MapEntry extends ListedMap {
    /** With the number of places, as it is shown everywhere. */
    title: string;
    maxSlots: number;
    /** Numbers of the kinds of match it is made for. */
    modes: readonly number[];
    isOfficial: boolean;
}
export interface MapFilter {
    /** Kind of match, all of them without it. */
    mode?: number;
    /** So many places, or only maps the player has added himself. */
    size?: number | 'own';
    search: string;
    sort: SortType;
}
/** The number has a column of its own in the list. */
export const nameOf = ({ title }: Pick<MapEntry, 'title'>): string => title.replace(/\s*[(（]\s*\d(\s*-\s*\d)?\s*[)）]\s*$/, '') || title;
export const sizeText = (maxSlots: number): string => (maxSlots > 2 ? `2-${maxSlots}` : String(maxSlots));
const ORDERS: Record<SortType, ((a: MapEntry, b: MapEntry) => number) | undefined> = {
    [SortType.None]: undefined,
    [SortType.NameAsc]: (a, b) => compareTexts(a.title, b.title),
    [SortType.NameDesc]: (a, b) => compareTexts(b.title, a.title),
    [SortType.MaxSlotsAsc]: (a, b) => a.maxSlots - b.maxSlots,
    [SortType.MaxSlotsDesc]: (a, b) => b.maxSlots - a.maxSlots,
};
/** What the list shows. */
export function pickMaps(maps: readonly MapEntry[], { mode, size, search, sort }: MapFilter): MapEntry[] {
    const wanted = search.trim().toLowerCase(), found = maps.filter((map) => (mode === undefined || map.modes.includes(mode)) && (size === undefined || (size === 'own' ? !map.isOfficial : map.maxSlots === size)) && map.title.toLowerCase().includes(wanted));
    const order = ORDERS[sort];
    return order ? found.sort(order) : found;
}
/** Numbers of places that there are, the small ones first. */
export const sizesOf = (maps: readonly MapEntry[]): number[] => [...new Set(maps.map(({ maxSlots }) => maxSlots))].sort((a, b) => a - b);
export function readSort(saved: string | undefined): SortType {
    return Object.values(SortType).find((sort) => sort === saved) ?? SortType.None;
}
