import { ObjectType } from "@/engine/type/ObjectType";
import { idleUnits } from "@/engine/renderable/entity/pip/idleUnits";
import { EventType } from "@/game/event/EventType";
import { CompositeDisposable } from "@/util/disposable/CompositeDisposable";
/** Milliseconds between two counts while nothing seems to happen. Nobody tells about repairs. */
const COUNT_INTERVAL = 250;
/** So long a kind keeps its place after the last unit is gone, or the next click would go to the kind that moves up. */
const FAREWELL_TIME = 3000;
/** How long an alarm lasts. The next hit during that time does not start it again. */
export const ALARM_TIME = 600;
const UNIT_TYPES = [ObjectType.Infantry, ObjectType.Vehicle, ObjectType.Aircraft];
/** In the order in which they are shown. */
export enum RosterBranch {
    Infantry = 0,
    Vehicle = 1,
    Aircraft = 2,
    Ship = 3
}
/** All units of the player that have the same name. */
export interface RosterKind {
    readonly name: string;
    readonly rules: any;
    /** Name of the build icon. */
    readonly cameo: string;
    readonly branch: RosterBranch;
    /** Those that can be selected right now. */
    readonly units: any[];
    /** How many of them are selected. */
    selected: number;
    /** Further ones inside of transports and buildings, out of reach. */
    aboard: number;
    /** How many of `units` should be working but do nothing. */
    idle: number;
    /** 0 to 1, of all `units` together. */
    health: number;
    /** When the last alarm began because one of them was hit. */
    alarmAt: number;
    /** Hit since the last update. */
    isHit: boolean;
    lostAt?: number;
}
function getBranch({ type, naval, consideredAircraft }: any): RosterBranch {
    if (type === ObjectType.Infantry) {
        return RosterBranch.Infantry;
    }
    if (naval) {
        return RosterBranch.Ship;
    }
    return type === ObjectType.Aircraft || consideredAircraft ? RosterBranch.Aircraft : RosterBranch.Vehicle;
}
/** What nobody can build comes last. */
function getTechLevel({ techLevel }: any): number {
    return techLevel >= 0 ? techLevel : Infinity;
}
/** Only depends on the rules, never on the number of units, so that the tiles stay in place. */
function compareKinds(a: RosterKind, b: RosterKind): number {
    return a.branch - b.branch || getTechLevel(a.rules) - getTechLevel(b.rules) || a.rules.index - b.rules.index || (a.name < b.name ? -1 : 1);
}
/** What the player has on the battlefield, kind by kind and always in the same order. It only reads the match. */
export class UnitRoster {
    private readonly kindsByName = new Map<string, RosterKind>();
    private readonly disposables = new CompositeDisposable();
    private sorted: RosterKind[] = [];
    private isOutdated = true;
    private countedAt = -Infinity;
    private selectionHash?: number;
    constructor(private readonly game: any, private readonly player: any) { }
    /** Without the kinds whose last unit is long gone. */
    get kinds(): readonly RosterKind[] {
        return this.sorted;
    }
    /** The match calls these handlers in the middle of a turn, so they only take a note. */
    init(): void {
        const { events } = this.game, world = this.game.getWorld();
        const handleChange = ({ owner }: any): void => {
            this.isOutdated ||= owner === this.player;
        };
        world.onObjectSpawned.subscribe(handleChange);
        world.onObjectRemoved.subscribe(handleChange);
        this.disposables.add(() => world.onObjectSpawned.unsubscribe(handleChange), () => world.onObjectRemoved.unsubscribe(handleChange), events.subscribe(EventType.ObjectOwnerChange, ({ target, prevOwner }: any) => {
            this.isOutdated ||= target.owner === this.player || prevOwner === this.player;
        }), events.subscribe(EventType.InflictDamage, ({ target }: any) => {
            const kind = target.owner === this.player && this.kindsByName.get(target.name);
            if (kind) {
                kind.isHit = true;
            }
        }));
    }
    /** Returns whether the units were counted again. */
    update(now: number): boolean {
        for (const kind of this.sorted) {
            if (kind.isHit) {
                kind.isHit = false;
                if (now - kind.alarmAt >= ALARM_TIME) {
                    kind.alarmAt = now;
                }
            }
        }
        if (!this.isOutdated && now - this.countedAt < COUNT_INTERVAL && this.game.getUnitSelection().getHash() === this.selectionHash) {
            return false;
        }
        this.count(now);
        return true;
    }
    count(now: number): void {
        const selection = this.game.getUnitSelection();
        this.isOutdated = false;
        this.countedAt = now;
        this.selectionHash = selection.getHash();
        for (const kind of this.sorted) {
            kind.units.length = kind.selected = kind.aboard = kind.idle = kind.health = 0;
        }
        for (const type of UNIT_TYPES) {
            // This one makes a copy. `getOrCreateObjectsForType` could add to the player, and the match would no longer be the same everywhere.
            for (const unit of this.player.getOwnedObjectsByType(type, true)) {
                this.countUnit(unit, selection);
            }
        }
        this.settle(now);
    }
    private countUnit(unit: any, selection: any): void {
        const { rules: { selectable, spawned } } = unit;
        // The planes of a carrier are a weapon, they do not take orders.
        if (!selectable || spawned || unit.isDestroyed || unit.isCrashing || unit.isDisposed) {
            return;
        }
        if (unit.limboData) {
            this.getKind(unit).aboard++;
        }
        else if (unit.isSpawned) {
            const kind = this.getKind(unit);
            kind.units.push(unit);
            kind.selected += Number(selection.isSelected(unit));
            kind.idle += Number(idleUnits.has(unit));
            kind.health += unit.healthTrait.health / 100;
        }
    }
    private getKind({ name, type, rules }: any): RosterKind {
        let kind = this.kindsByName.get(name);
        if (!kind) {
            kind = {
                name, rules, cameo: this.game.art.getObject(name, type).cameo, branch: getBranch(rules),
                units: [], selected: 0, aboard: 0, idle: 0, health: 0, alarmAt: -Infinity, isHit: false,
            };
            this.kindsByName.set(name, kind);
        }
        return kind;
    }
    private settle(now: number): void {
        const { kindsByName, sorted } = this, { size } = kindsByName;
        for (const kind of kindsByName.values()) {
            const { units } = kind;
            if (units.length || kind.aboard) {
                kind.lostAt = undefined;
                kind.health /= units.length || 1;
            }
            else if (now - (kind.lostAt ??= now) >= FAREWELL_TIME) {
                kindsByName.delete(kind.name);
            }
        }
        if (size !== sorted.length || size !== kindsByName.size) {
            this.sorted = [...kindsByName.values()].sort(compareKinds);
        }
    }
    dispose(): void {
        this.disposables.dispose();
    }
}
