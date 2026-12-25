import { ObjectType } from '@/engine/type/ObjectType';
import { ALL_KINDS } from '@/game/horde/kinds';
import { BridgeOverlayTypes } from '@/game/map/BridgeOverlayTypes';
/** What effects ask for by name: the people who come out of something that breaks, what is left of people and trees in a fire, birds. */
const EFFECTS = `GI CONS INIT ENGINEER SEAL ROCK CLEG CIV1 CIV2 CIV3 CIVA CIVB CIVC CHARRED SKELETON PARACH
    BURNT_1 BURNT_2 STUMP_1 STUMP_2 STUMP_BURNT CROW GULL`.split(/\s+/);
const BRIDGES = ['LOBRDG01', 'LOBRDB01', 'BRIDGE_X', 'BRIDGB_X'];
/** Houses that stand in for buildings without a model, see `BuildingSkin`. */
const HOUSES = [1, 2, 3];
const LISTS = ['buildingRules', 'infantryRules', 'vehicleRules', 'aircraftRules'] as const;
interface Models {
    has(name: string): boolean;
}
/** Names of the models a match needs, by the time when they are needed. Names without a model may be among them. */
export class MatchModels {
    /** What somebody has begun to build so far. */
    private readonly begun = new Set<unknown>();
    /** @param models Those there are */
    constructor(private readonly game: any, private readonly models: Models) { }
    /** What stands on the map, what the players start with, and what may be needed at any moment. */
    listStart(): Set<string> {
        const { map, rules } = this.game, { terrains, technos, overlays } = map.getInitialMapObjects(), wanted = this.collect();
        EFFECTS.forEach((name) => wanted.names.add(name));
        technos.forEach(({ name, type }: any) => wanted.addNamed(name, type));
        terrains.forEach(({ name }: any) => wanted.addNamed(name, ObjectType.Terrain));
        for (const id of new Set<number>(overlays.map((one: any) => one.id))) {
            wanted.addNamed(rules.getOverlayName(id), ObjectType.Overlay);
            if (BridgeOverlayTypes.isBridge(id)) {
                BRIDGES.forEach((name) => wanted.names.add(name));
            }
        }
        this.listStartingUnits().forEach((unit) => wanted.add(unit));
        if (this.game.gameOpts?.zombies) {
            // They come out of the ground at any moment, and nobody builds them.
            ALL_KINDS.forEach((name) => wanted.names.add(name));
        }
        return wanted.names;
    }
    /** What the players can build and call, the early things first. */
    listLater(): Set<string> {
        const { rules } = this.game, { paradrop } = rules.general, wanted = this.collect();
        const things = LISTS.flatMap((list) => [...rules[list].values()]).filter((thing) => thing.techLevel !== -1 && this.belongsToSomebody(thing));
        things.sort((a, b) => a.techLevel - b.techLevel).forEach((thing) => wanted.add(thing));
        for (const { country } of this.players) {
            paradrop.getParadropSquads(country.side).forEach(({ inf }: any) => wanted.addNamed(inf, ObjectType.Infantry));
        }
        wanted.addNamed(paradrop.paradropPlane, ObjectType.Aircraft);
        return wanted.names;
    }
    /** What somebody has begun to build since the last time. */
    listBegun(): Set<string> {
        const wanted = this.collect();
        for (const { production } of this.players) {
            for (const queue of production?.getAllQueues() ?? []) {
                const thing = queue.getFirst()?.rules;
                if (thing && !this.begun.has(thing)) {
                    this.begun.add(thing);
                    wanted.add(thing);
                }
            }
        }
        return wanted.names;
    }
    private get players(): any[] {
        return this.game.getCombatants();
    }
    private collect(): Wanted {
        return new Wanted(this.game, this.models);
    }
    private belongsToSomebody(thing: any): boolean {
        return this.players.some(({ country }) => thing.hasOwner(country) && thing.isAvailableTo(country));
    }
    /** Those that `Game.createPlayerInitialUnits` picks from. */
    private listStartingUnits(): any[] {
        const { rules } = this.game, { techLevel } = rules.mpDialogSettings, bases: string[] = rules.general.baseUnit;
        return [...rules.infantryRules.values(), ...rules.vehicleRules.values()].filter((unit: any) => this.belongsToSomebody(unit) && (bases.includes(unit.name)
            || unit.allowedToStartInMultiplayer && !unit.naval && unit.techLevel !== -1 && unit.techLevel <= techLevel));
    }
}
/** Collects the models of things in all their shapes, and of what comes out of them. */
class Wanted {
    readonly names = new Set<string>();
    private readonly seen = new Set<unknown>();
    constructor(private readonly game: any, private readonly models: Models) { }
    addNamed(name: string, type: ObjectType): void {
        const { rules } = this.game;
        if (name && rules.hasObject(name, type)) {
            this.add(rules.getObject(name, type));
        }
    }
    add(thing: any): void {
        const { seen, names, models, game: { art } } = this, { name, type } = thing;
        if (seen.has(thing) || !art.hasObject(name, type)) {
            return;
        }
        seen.add(thing);
        const own = art.getObject(name, type), image = own.imageName.toUpperCase();
        // Walls have a model for every way in which they join.
        [image, `${image}_0`].forEach((shape) => names.add(shape));
        if (thing.spawns && thing.noSpawnAlt) {
            names.add(`${image}WO`);
        }
        if (type === ObjectType.Building && !models.has(image)) {
            const { width, height } = own.foundation;
            HOUSES.forEach((number) => names.add(`HOUSE_${width}x${height}_${number}`));
        }
        for (const other of [thing.freeUnit, thing.undeploysInto, thing.unloadingClass]) {
            this.addNamed(other, ObjectType.Vehicle);
        }
        this.addNamed(thing.deploysInto, ObjectType.Building);
        this.addNamed(thing.spawns, ObjectType.Aircraft);
    }
}
