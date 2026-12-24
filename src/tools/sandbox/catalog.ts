import { ObjectType } from '@/engine/type/ObjectType';
import { SuperWeaponType } from '@/game/type/SuperWeaponType';
import type { ExhibitTab } from '@/tools/models/exhibits';
export type SpawnKind = 'vehicle' | 'naval' | 'infantry' | 'aircraft' | 'building' | 'superweapon';
/** Text key and kind. */
export const KINDS: readonly (readonly [label: string, kind: SpawnKind])[] = [
    ['TS:ShowVehicles', 'vehicle'], ['TS:ShowShips', 'naval'], ['TS:ShowPeople', 'infantry'], ['TS:ShowAircraft', 'aircraft'], ['TS:ShowBuildings', 'building'], ['TS:SandboxWeaponBuildings', 'superweapon'],
];
/** One of each kind has a key of its own: the first of these names that the rules know. */
const PRESETS: Readonly<Record<SpawnKind, readonly string[]>> = {
    infantry: ['E1', 'GGI', 'ENGINEER'], vehicle: ['MTNK', 'HTNK', 'APOC'], naval: ['DEST', 'LCRF', 'SAPC'], aircraft: ['ORCA', 'BEAG', 'ZEP'],
    building: ['GAPOWR', 'NAPOWR', 'GAREFN', 'GAWEAP'], superweapon: ['NAMISL', 'NAMSLO', 'NAIRON', 'GACSPH', 'GAWEAT'],
};
/** Text key and type. */
export const WEAPONS: readonly (readonly [label: string, type: SuperWeaponType])[] = [
    ['TS:SandboxNuke', SuperWeaponType.MultiMissile], ['TS:SandboxStorm', SuperWeaponType.LightningStorm], ['TS:SandboxCurtain', SuperWeaponType.IronCurtain],
    ['TS:SandboxChrono', SuperWeaponType.ChronoSphere], ['TS:SandboxPara', SuperWeaponType.ParaDrop], ['TS:SandboxAmerPara', SuperWeaponType.AmerParaDrop],
];
const BIG_WEAPONS: readonly (SuperWeaponType | undefined)[] = [SuperWeaponType.MultiMissile, SuperWeaponType.IronCurtain, SuperWeaponType.LightningStorm, SuperWeaponType.ChronoSphere];
/** A part of the list. */
interface Group {
    /** Text key. */
    title: string;
    place: number;
}
const OTHERS: Group = { title: 'TS:SandboxOthers', place: Infinity };
export interface CatalogEntry {
    /** Name in the rules. */
    name: string;
    label: string;
    group: Group;
}
export type Catalog = Readonly<Record<SpawnKind, readonly CatalogEntry[]>>;
/** The groups of the show room, by the names of their models. */
export function groupModels(tabs: readonly Pick<ExhibitTab, 'groups'>[]): Map<string, Group> {
    const groups = new Map<string, Group>();
    tabs.flatMap((tab) => tab.groups).forEach(({ title, exhibits }, place) => {
        for (const { id } of exhibits.flatMap(({ pieces }) => pieces)) {
            if (!groups.has(id)) {
                groups.set(id, { title, place });
            }
        }
    });
    return groups;
}
/** Everything that can be put on a map, in the order of the show room. */
export function buildCatalog({ rules, art }: { rules: any; art: any }, nameOf: (name: string, type: ObjectType) => string, groups: ReadonlyMap<string, Group>): Catalog {
    const list = (all: Map<string, any>, type: ObjectType, isWanted: (thing: any) => boolean = () => true): CatalogEntry[] => [...all]
        .filter(([name, thing]) => art.hasObject(name, type) && isWanted(thing))
        .map(([name]) => ({ name, label: nameOf(name, type), group: groups.get(art.getObject(name, type).imageName.toUpperCase()) ?? OTHERS }))
        .sort((a, b) => a.group.place === b.group.place ? a.label.localeCompare(b.label, 'zh-CN') || a.name.localeCompare(b.name) : a.group.place - b.group.place);
    const isShip = ({ naval, waterBound }: any) => !!(naval || waterBound);
    const building = list(rules.buildingRules, ObjectType.Building, ({ invisibleInGame }) => !invisibleInGame);
    return {
        vehicle: list(rules.vehicleRules, ObjectType.Vehicle, (thing) => !isShip(thing)), naval: list(rules.vehicleRules, ObjectType.Vehicle, isShip),
        infantry: list(rules.infantryRules, ObjectType.Infantry), aircraft: list(rules.aircraftRules, ObjectType.Aircraft), building,
        superweapon: building.filter(({ name }) => {
            const { superWeapon } = rules.getObject(name, ObjectType.Building);
            return !!superWeapon && BIG_WEAPONS.includes(findWeapon(rules, superWeapon)?.type);
        }),
    };
}
/** @returns undefined for a building that names a weapon the rules do not have */
function findWeapon(rules: any, name: string): { type?: SuperWeaponType } | undefined {
    try {
        return rules.getSuperWeapon(name);
    }
    catch {
        return undefined;
    }
}
export function pickPreset(catalog: Catalog, kind: SpawnKind): CatalogEntry | undefined {
    const entries = catalog[kind];
    return PRESETS[kind].map((wanted) => entries.find(({ name }) => name === wanted)).find(Boolean) ?? entries[0];
}
export function typeOf(kind: SpawnKind): ObjectType {
    switch (kind) {
        case 'infantry': return ObjectType.Infantry;
        case 'aircraft': return ObjectType.Aircraft;
        case 'building': case 'superweapon': return ObjectType.Building;
        default: return ObjectType.Vehicle;
    }
}
