import { findSidebarIcon } from '@/gui/screen/game/component/hud/icons/SidebarIcons';
/** Something with a build icon: an object or a super weapon of the rules. */
export interface IconOwner {
    /** Name of the build icon of the game, for example "gtnkicon". */
    cameo: string;
    /** Text key of the name. */
    uiName?: string;
    cost?: number;
    /** What the build list knows it by. */
    rules?: unknown;
}
export interface CatalogEntry extends IconOwner {
    name: string;
}
export interface CatalogGroup {
    title: string;
    entries: CatalogEntry[];
}
interface PanelItem {
    cameo: string;
    target: { rules: { uiName?: string; cost?: number } };
}
interface Names {
    has(key: string): boolean;
    get(key: string): string;
}
/** Titles of the groups, in the order of the tabs of the panel. */
const TAB_TITLES = ['TS:PanelStructures', 'TS:PanelArmory', 'TS:PanelInfantry', 'TS:PanelVehicles'];
/**
 * What the panel offers right now, tab by tab, and in a last group everything else that has an icon of ours.
 * @param tabs Contents of the build list
 * @param others Everything of the rules, the best owner of an icon first
 */
export function listIcons(tabs: readonly { readonly items: readonly PanelItem[] }[], others: Iterable<IconOwner>, strings: Names): CatalogGroup[] {
    const shown = new Set<number>();
    const nameOf = ({ uiName, cameo }: IconOwner) => uiName && strings.has(uiName) ? strings.get(uiName).trim() : cameo.replace(/(?:icon|u?ico)$/, '');
    const add = (owner: IconOwner): CatalogEntry[] => {
        const icon = findSidebarIcon(owner.cameo);
        if (!icon || shown.has(icon.index)) {
            return [];
        }
        shown.add(icon.index);
        return [{ ...owner, name: nameOf(owner) }];
    };
    const groups = tabs.map(({ items }, i) => ({
        title: TAB_TITLES[i], entries: items.flatMap(({ cameo, target: { rules } }) => add({ cameo, uiName: rules.uiName, cost: rules.cost, rules })),
    }));
    groups.push({ title: 'TS:PanelOthers', entries: [...others].flatMap(add) });
    return groups.filter(({ entries }) => entries.length);
}
interface Named {
    name: string;
    uiName?: string;
    cost?: number;
    techLevel?: number;
}
/** Everything of the rules that has a build icon. What can be built comes first: many things of campaigns borrow the icon of another one. */
export function collectOwners<T extends Named>(objects: Iterable<T>, cameoOf: (object: T) => string | undefined, weapons: Iterable<{ uiName?: string; sidebarImage: string }>): IconOwner[] {
    const owners = [...objects].flatMap((object) => {
        const cameo = cameoOf(object);
        return cameo ? [{ cameo, uiName: object.uiName, cost: object.cost, isBuildable: (object.techLevel ?? -1) >= 0 }] : [];
    });
    owners.sort((a, b) => Number(b.isBuildable) - Number(a.isBuildable));
    return [...[...weapons].map(({ uiName, sidebarImage }) => ({ cameo: sidebarImage, uiName })), ...owners.map(({ cameo, uiName, cost }) => ({ cameo, uiName, cost }))];
}
