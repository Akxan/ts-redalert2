import { DeathType } from "@/game/gameobject/common/DeathType";
import { InfDeathType } from "@/game/gameobject/infantry/InfDeathType";
import { BOSS, BRUTE, isDead } from "@/game/horde/kinds";
import { StanceType } from "@/game/gameobject/infantry/StanceType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import type { SequenceType } from "@/game/art/SequenceType";
import type { GroundModel } from "../core/GroundModel";
import type { VfxWorld } from "../core/VfxContext";
import { findWhereabouts } from "../garrison/whereabouts";
import { restless } from "../horde/restless";
import type { Casualty } from "./Casualty";
import type { ShooterData } from "../combat/weaponClass";
import type { Vehicle } from "./CrushTrail";
import { DeathAnimation, findChute, type ShownSoldier } from "./DeathAnimation";
import { CHEST, Place, PRONE, SWIMMING } from "./deathPlan";
import type { UsedWeapon } from "./dying/harm";
import type { Push } from "./Fragments";
import { Helmet, Weapon } from "./goreSprites";
import type { ColorSource, Look, PictureFile, Sequence } from "./SoldierArt";
interface Point {
    x: number;
    y: number;
    z: number;
}
interface GamePalette {
    getColorAsHex(index: number): number;
    clone(): GamePalette;
    remap(color: unknown): GamePalette;
}
/** The parts of a soldier of the match that are read. */
export interface Soldier {
    readonly name: string;
    readonly isSpawned: boolean;
    readonly isCrashing?: boolean;
    readonly isMoving?: boolean;
    /** Degrees. */
    readonly direction?: number;
    readonly zone?: ZoneType;
    readonly stance?: StanceType;
    readonly deathType?: DeathType;
    readonly infDeathType?: InfDeathType;
    /** 0 to 100. */
    readonly healthTrait?: { readonly health: number };
    readonly cloakableTrait?: { isCloaked(): boolean };
    readonly position: { readonly worldPosition: Point };
    readonly owner?: { color?: { asHex(): number } };
    readonly art?: {
        imageName: string;
        useTheaterExtension: boolean;
        paletteType: unknown;
        customPaletteName?: string;
        sequences?: ReadonlyMap<SequenceType, Sequence>;
    };
    readonly rules?: { isHuman?: boolean; civilian?: boolean; primary?: string; ini?: { getBool(key: string): boolean } };
    isInfantry(): boolean;
    isBuilding(): boolean;
}
/** Who did it. Everything can be missing. */
export interface Attacker {
    readonly obj?: Vehicle & ShooterData & { isVehicle?(): boolean };
    readonly weapon?: UsedWeapon;
}
type Gear = Pick<Casualty, "helmet" | "weapon">;
const GEAR: Record<string, Gear> = {
    E1: { helmet: Helmet.Green, weapon: Weapon.Rifle },
    E2: { helmet: Helmet.Fur, weapon: Weapon.MachineGun },
    SHK: { helmet: Helmet.Steel },
    FLAKT: { helmet: Helmet.Steel, weapon: Weapon.Launcher },
    SNIPE: { weapon: Weapon.Rifle },
    GHOST: { helmet: Helmet.Steel, weapon: Weapon.MachineGun },
    CLEG: { helmet: Helmet.Steel, weapon: Weapon.Launcher },
    CCOMAND: { helmet: Helmet.Steel, weapon: Weapon.MachineGun },
    DESO: { helmet: Helmet.Green, weapon: Weapon.Launcher },
    JUMPJET: { helmet: Helmet.Steel, weapon: Weapon.JetPack },
    ENGINEER: { helmet: Helmet.Hard },
    SENGINEER: { helmet: Helmet.Hard },
    IVAN: { helmet: Helmet.Fur },
    CIVAN: { helmet: Helmet.Fur },
    TANY: { weapon: Weapon.Pistol },
    SPY: { weapon: Weapon.Pistol },
    SSRV: { weapon: Weapon.Pistol },
    PTROOP: { helmet: Helmet.Steel },
    YURI: {},
    YURIPR: {},
    TERROR: {},
    // Yuri's Revenge
    GGI: { helmet: Helmet.Green, weapon: Weapon.Launcher },
    LUNR: { helmet: Helmet.Steel },
    BORIS: { weapon: Weapon.MachineGun },
    VIRUS: { weapon: Weapon.Rifle },
    INIT: {},
    BRUTE: {},
    SLAV: {},
    ZSOLA: { helmet: Helmet.Green },
    ZSOLB: { helmet: Helmet.Fur },
};
/** Weight of the big ones among the dead, compared to a man. */
const HEFT: Record<string, number> = { [BRUTE]: 3, [BOSS]: 7 };
/** Bears and apes, which the rules count among the humans. */
const WILD = ["POLARB", "JOSH"];
const DEFAULT_OWNER = 0xa82d22;
const MAX_LOOKS = 64;
/** For soldiers that a mod adds. */
const USUAL_GEAR: Gear = { helmet: Helmet.Steel, weapon: Weapon.Rifle };
/** Higher above the ground than this: hangs on a parachute or lost the bridge below. */
const IN_THE_AIR = 80;
export function isMachine({ rules }: Soldier): boolean {
    return !!rules?.ini?.getBool("Cyborg");
}
/** What somebody wears on his head, undefined for hair and for animals. */
export function findHelmet({ name, rules }: Pick<Soldier, "name" | "rules">): Helmet | undefined {
    return rules?.isHuman === false ? undefined : findGear(name, rules).helmet;
}
function findGear(name: string, rules: Soldier["rules"]): Gear {
    return GEAR[name] ?? (isDead(name) ? {} : rules?.primary && !rules.civilian ? USUAL_GEAR : {});
}
/** Copies what matters of a soldier of the match. Any lookup in the data of the game may fail. */
export class CasualtyReader {
    private looks = new Map<string, Look>();
    constructor(private world: VfxWorld, private ground: GroundModel) { }
    /** Undefined when the player must not see it. */
    read(soldier: Soldier, attacker: Attacker | undefined): Casualty | undefined {
        const push = this.readPush(soldier, attacker);
        if (!push) {
            return undefined;
        }
        const { rules, deathType: way = DeathType.Normal, stance, isMoving, direction = 0 } = soldier;
        // Who carries a bomb to the enemy is hit by nobody, so the match lets him just fall over.
        const cause = (attacker?.obj as object) === soldier ? InfDeathType.Explode : soldier.infDeathType ?? InfDeathType.None;
        const look = this.readLook(soldier);
        const human = !look.animal;
        const place = this.findPlace(soldier, push);
        const shown = this.world.renderableManager?.getRenderableByGameObject(soldier) as ShownSoldier | undefined;
        const leavesBody = rules?.isHuman !== false && place === Place.Ground && (cause === InfDeathType.Gunfire || cause === InfDeathType.Explode);
        const killer = attacker?.obj;
        return {
            ...push, look, attacker, facing: getFacing(direction), height: push.y - this.findFloor(push), isMoving: !!isMoving, isProne: stance === StanceType.Prone,
            circumstances: { cause, way, place, human, machine: isMachine(soldier), crashed: !!soldier.isCrashing },
            isRestless: look.risen ? () => restless.has(soldier) : undefined,
            ...this.readGear(soldier, human),
            chute: stance === StanceType.Paradrop,
            canopy: shown && findChute(shown, look.owner),
            vehicle: way === DeathType.Crush && killer?.isVehicle?.() ? killer : undefined,
            animation: shown && soldier.isSpawned ? new DeathAnimation(shown, look, leavesBody) : undefined,
        };
    }
    /** Place of a soldier and the direction away from the attacker. Undefined when the player must not see it. */
    readPush(soldier: Soldier, attacker: Attacker | undefined): Push | undefined {
        const { x, y, z } = findWhereabouts(soldier) ?? soldier.position.worldPosition;
        if (!this.world.isRevealed(x, z)) {
            return undefined;
        }
        const from = attacker?.obj?.position?.worldPosition;
        const dx = from ? x - from.x : 0;
        const dz = from ? z - from.z : 0;
        const distance = Math.hypot(dx, dz) || 1;
        return { x, y, z, dirX: dx / distance, dirZ: dz / distance };
    }
    /** How high above the ground shots hit somebody. */
    readWound({ stance, zone, position }: Soldier): number {
        const { x, y, z } = position.worldPosition;
        return stance === StanceType.Prone ? PRONE : zone === ZoneType.Water && this.ground.isWater(x, z, y) ? SWIMMING : CHEST;
    }
    readLook({ name, art, owner, rules }: Soldier): Look {
        const color = owner?.color;
        const hex = color?.asHex() ?? DEFAULT_OWNER;
        const key = `${name}:${hex}`;
        let look = this.looks.get(key);
        if (!look) {
            const { imageFinder, theater } = this.world;
            const palette = attempt<GamePalette>(() => theater.getPalette(art?.paletteType, art?.customPaletteName));
            const colors: ColorSource | undefined = palette && color && {
                name: `${art?.paletteType}:${art?.customPaletteName ?? ""}`, owner: hex,
                create: () => palette.clone().remap(color),
            };
            look = {
                // The dead have models of their own, and only pictures of somebody else.
                name: isDead(name) ? name : art?.imageName ?? name, animal: rules?.isHuman === false || WILD.includes(name), owner: hex, colors,
                file: attempt<PictureFile>(() => imageFinder.findByObjectArt(art)),
                sequences: art?.sequences ?? new Map(), risen: isDead(name) ? name : undefined, heft: HEFT[name],
            };
            if (this.looks.size >= MAX_LOOKS) {
                this.looks.clear();
            }
            this.looks.set(key, look);
        }
        return look;
    }
    /** The match knows nothing of our craters. */
    private findFloor({ x, y, z }: Point): number {
        return Math.max(this.ground.mapY(x, z), this.ground.floorY(x, z, y));
    }
    private readGear({ name, rules }: Soldier, human: boolean): Gear {
        return human ? findGear(name, rules) : {};
    }
    private findPlace({ isSpawned, zone, stance, infDeathType, isCrashing }: Soldier, { x, y, z }: Point): Place {
        const { ground } = this;
        if (!isSpawned) {
            return Place.Inside;
        }
        const isHigh = zone === ZoneType.Air || stance === StanceType.Paradrop || y > this.findFloor({ x, y, z }) + IN_THE_AIR;
        if (isHigh && !isCrashing) {
            return infDeathType || !ground.isWater(x, z) ? Place.Air : Place.Water;
        }
        return ground.isWater(x, z, y) ? Place.Water : zone === ZoneType.Water ? Place.Shore : Place.Ground;
    }
}
/** The match turns its pictures of soldiers the same way. */
function getFacing(direction: number): number {
    return Math.round((((direction + 315) % 360) / 360) * 8) & 7;
}
function attempt<T>(find: () => T): T | undefined {
    try {
        return find();
    }
    catch {
        return undefined;
    }
}
