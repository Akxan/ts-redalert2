import type { HitMaterial } from "../combat/ImpactFx";
import type { HitSource } from "../hits/HitSource";
import type { WeatherKind } from "../WeatherInfo";
import type { SmallFabric } from "../wreck/death/fabric";
import type { Surface } from "./GroundModel";
import { Signal } from "./Signal";
import type { Footfall, Jolt, Rolling } from "./Underfoot";
export type BlastKind = "shell" | "fire" | "building" | "electric" | "toxic" | "nuke";
export type Material = "metal" | "brass" | "stone" | "wood" | "glass" | "flesh";
/** Something blew up. `power`: 0.3 = grenade, 1 = tank, 3 = building, 12 = nuclear missile. */
export interface Blast {
    x: number;
    y: number;
    z: number;
    power: number;
    kind: BlastKind;
}
export interface Place {
    x: number;
    y: number;
    z: number;
}
/** A vehicle begins to fall apart, or an aircraft begins to fall. Explosions can follow later. */
export interface Ruin extends Place {
    /** Name of the way in which it happens, `gore/crew/ending.ts` knows them. */
    fate: string;
    /**
     * Place on what is left of it now, in shares of its half length, its half width and its height: 0 0 1 is the middle of the roof.
     * Undefined when it is in pieces.
     */
    locate?: (front: number, left: number, up: number) => Place | undefined;
    /** Only for aircraft: the one of the match, and whether the one that the player sees is still in the air. */
    unit?: object;
    isFalling?: () => boolean;
}
/** What a piece is, for those who hear it come down. Scrap and rubble do not fall, something pushes them over the ground. */
export type Thing = "tyre" | "wheel" | "links" | "engine" | "turret" | "plate" | "sheet" | "pipe" | "girder" | "drum" | "chunk" | "slab" | "brick" | "tile" | "stone" |
    "plank" | "splinter" | "log" | "bough" | "goods" | "window" | "helmet" | "rifle" | "magazine" | "shellCase" | "clod" | "sandbag" | "limb" | "scrap" | "rubble" | "soft";
/** A piece hit the ground, a wall or water. */
export interface Clatter {
    x: number;
    y: number;
    z: number;
    speed: number;
    material: Material;
    surface: Surface;
    /** 1 = a small part, 3 = a turret or a whole wall. */
    size?: number;
    /** Only if it cannot be told from the body that hits something, see `BodyPool.hitting`. */
    thing?: Thing;
}
/** A shot arrives on armour, on a wall or on a body. */
export interface Strike {
    x: number;
    y: number;
    z: number;
    /** 0 to 1, how hard. */
    force: number;
    material: Material;
    /** It glances off, the weapon can do nothing to its target. */
    isBlocked: boolean;
    source?: HitSource;
    /** Something beside it blew up and only splinters hit it. */
    isSplash?: boolean;
    /** What a building or a wall is made of. Units have armour. */
    fabric?: SmallFabric;
}
/** A bullet hits the ground or whatever stands in its way. */
export interface Shot extends Place {
    material: HitMaterial;
    /** One sees it fly on. */
    isDeflected?: boolean;
}
/** Something large gives way and comes down: a house, a wall, a tower, a bridge, a tree, a pole or the sign of a road. */
export interface Downfall extends Place {
    what: "house" | "bridge" | "tree" | "pole" | "sign";
    fabric: SmallFabric;
    /** 1 = a house on four tiles, a tree of nine metres. */
    size: number;
    /** Seconds until it hits the ground. */
    seconds: number;
}
/** The war beyond the edge of the map: one sees its light and hears it, but never gets there. */
export interface FarAction {
    /** A gun fires, or a formation of planes sets out to cross the map high above. */
    kind: "gun" | "planes";
    x: number;
    z: number;
    /** 0 to 1. */
    strength: number;
}
export class VfxSignals {
    readonly blast = new Signal<Blast>();
    /** Not every vehicle that dies tells how, some just explode. */
    readonly ruin = new Signal<Ruin>();
    readonly clatter = new Signal<Clatter>();
    /** Open water swings once and sends out waves. `height`: world units that it gives way within `radius`. */
    readonly ripple = new Signal<{ x: number; z: number; radius: number; height: number }>();
    /** Something fell into water. `size` 1 = a big splinter. */
    readonly splash = new Signal<{ x: number; y: number; z: number; size: number; isBody?: boolean }>();
    /** A weapon was reloaded. `heavy`: a gun breech instead of a magazine. */
    readonly reload = new Signal<{ x: number; y: number; z: number; heavy: boolean }>();
    /** A bolt from the sky, not from a weapon. `strength` 0 to 1. */
    readonly lightning = new Signal<{ x: number; z: number; strength: number }>();
    /** Something on the ground begins to burn for some seconds. `size` 1 = a tank. Oil and rubber smoke black. */
    readonly fire = new Signal<{ x: number; y: number; z: number; seconds: number; size: number; isOily?: boolean }>();
    readonly strike = new Signal<Strike>();
    readonly shot = new Signal<Shot>();
    readonly downfall = new Signal<Downfall>();
    /** A hull or a building that is badly damaged groans. `size` 1 = a tank. */
    readonly creak = new Signal<{ x: number; y: number; z: number; size: number; fabric?: SmallFabric }>();
    /** Somebody welds or hammers at a damaged place. */
    readonly mend = new Signal<{ x: number; y: number; z: number; material: Material }>();
    /** Current runs through everything around a place: lights flicker. `radius` in world units. */
    readonly surge = new Signal<{ x: number; z: number; radius: number; seconds: number }>();
    readonly farAction = new Signal<FarAction>();
    /** A heavy gun fired and shakes what hangs loose around it. `strength` 1 = like the explosion of a tank. */
    readonly shock = new Signal<{ x: number; y: number; z: number; strength: number }>();
    /** Somebody on the screen makes a step. */
    readonly step = new Signal<Footfall>();
    /** A unit on the screen drives or swims. Comes about five times a second as long as it moves. */
    readonly roll = new Signal<Rolling>();
    /** Something happens to a unit on the screen that drives over rough ground. */
    readonly jolt = new Signal<Jolt>();
    clear(): void {
        this.blast.clear();
        this.ruin.clear();
        this.clatter.clear();
        this.ripple.clear();
        this.splash.clear();
        this.reload.clear();
        this.lightning.clear();
        this.fire.clear();
        this.strike.clear();
        this.shot.clear();
        this.downfall.clear();
        this.creak.clear();
        this.mend.clear();
        this.surge.clear();
        this.farAction.clear();
        this.shock.clear();
        this.step.clear();
        this.roll.clear();
        this.jolt.clear();
    }
}
/** What the weather does to the ground right now. The weather module writes it, everyone may read it. */
export interface WeatherState {
    kind: WeatherKind;
    /** 0 to 1, how strong the current weather is. */
    intensity: number;
    /** 0 to 1, water that falls right now. */
    rain: number;
    /** 0 to 1, snow that falls right now. */
    snowfall: number;
    /** 0 to 1, wet ground after rain. */
    wetness: number;
    /** 0 to 1, fallen snow. */
    snow: number;
}
