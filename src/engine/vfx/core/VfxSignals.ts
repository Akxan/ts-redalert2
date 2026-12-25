import type { Matrix4 } from "three";
import type { MudClimate } from "@/game/weather/MudClimate";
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
/** A turret that has left its hull, for those who sat in it. */
export interface Thrown {
    readonly isGone: boolean;
    /** It lies on the ground and does not move any more. */
    readonly isResting: boolean;
    /** Place on the line through its hatch and its ring, in shares of half its height: 1 = its roof, -1 = the ring below it. */
    locate(up: number): Place;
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
    /** Its turret as soon as that has come off. */
    turret?: () => Thrown | undefined;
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
/** How blood leaves a body: a bullet, one of many, one that goes right through him, teeth and saws, an explosion, what the heart pumps out afterwards, and what drops out later. */
export type WoundKind = "shot" | "stitch" | "pierced" | "torn" | "blown" | "pulse" | "drip";
/** Something draws blood from somebody whom a model shows. */
export interface Wound extends Place {
    /** Way of the shot along the ground, a unit vector, 0/0 = to all sides. */
    dirX: number;
    dirZ: number;
    /** 0 to 1. */
    strength: number;
    kind: WoundKind;
    /** The blood of somebody who was dead before: thick and nearly black. */
    isRotten?: boolean;
}
/** What is heard of the body of somebody: hits, falls, what he wears and carries. Never a voice. */
export type BodySound = "bullet" | "pierce" | "blow" | "tear" | "helmet" | "helmetDrop" | "hatDrop" | "gear" | "cloth" | "fall" | "knees" | "breath" | "rifle" | "pat" | "whip" | "arc";
export interface BodyNoise extends Place {
    sound: BodySound;
    /** 0 to 1, how hard. */
    force: number;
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
    /** What exactly it is made of at this place if a model can tell, see `hits/matter.ts`, and whether the shot slid along it. */
    matter?: string;
    isFlat?: boolean;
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
/** What the iron curtain does. The iron rises and slams together, its device shoots or fails for lack of power, shells crack, rain hisses on them, people freeze, fall and break. */
export type IronEvent = "rise" | "slam" | "shot" | "fail" | "arc" | "ricochet" | "crack" | "hiss" | "freeze" | "fall" | "break";
/** The war beyond the edge of the map: one sees its light and hears it, but never gets there. */
export interface FarAction {
    /** A gun fires, or a formation of planes sets out to cross the map high above. */
    kind: "gun" | "planes";
    x: number;
    z: number;
    /** 0 to 1. */
    strength: number;
}
/** Time opens, claps shut, bursts open, lets a single thing jump and land; pieces come loose; bolts, machines, rays and foreign wills; canopies that open and fall together; the arms of a squid. */
export type EnergyNoise = "riftOpen" | "riftClap" | "riftBurst" | "timeJump" | "timeLand" | "timeErase" | "cubeTick" | "arcSnap" | "skyCrack" | "steamBurst" | "machineFire" | "stormThrow"
    | "mirageShift" | "mindTake" | "mindBreak" | "sensePulse" | "grind" | "chuteOpen" | "chuteFall" | "tentacleSlap";
/** Rock gives way. */
export interface RockNote extends Place {
    /** A hit chips something off, a fissure runs, a boulder splits, a wall falls, a block lands, small stones run after it, loose stones are crushed, or a unit moves on them. */
    kind: "hit" | "crack" | "split" | "fall" | "thud" | "trickle" | "crush" | "grind";
    /** 1 = a tank shell in a cliff, a section of three cells that falls, a block of a metre. */
    size: number;
}
/** Something drops into water. `size` 1 = a big splinter. */
export interface Splash extends Place {
    size: number;
    /** Somebody, alive or dead. */
    isBody?: boolean;
}
/** A bullet hits rock. */
export interface RockShot extends Place {
    /** Out of the rock, of length 1. */
    readonly nx: number;
    readonly ny: number;
    readonly nz: number;
    /** Cell of the boulder, or the one above the wall. */
    readonly rx: number;
    readonly ry: number;
    /** Where the place is now, if it can move. */
    readonly locate?: () => { readonly x: number; readonly y: number; readonly z: number; readonly outX: number; readonly outY: number; readonly outZ: number } | undefined;
}
/** Something happens to ore on the ground. */
export interface OreEvent extends Place {
    /**
     * A miner digs it up with a drum or pours it out, both about five times a second as long as it goes on. A shovel goes into it,
     * a track grinds it, the ground opens above ore that grows, stones that were thrown up come down.
     */
    what: "dig" | "pour" | "scoop" | "crush" | "crack" | "fall";
    /** 0 to 1. */
    strength: number;
    isGem?: boolean;
    /** Of the miner. */
    id?: number;
}
/** Somebody gets up from where he has died. */
export interface WakeCall {
    readonly x: number;
    readonly z: number;
    /** He has been one of the dead already. */
    readonly isRisen: boolean;
    /** Where the body lay, and the direction in which its head points, in radians like those of a figure. Missing if there was none. */
    body?: { readonly x: number; readonly z: number; readonly head?: number };
}
export class VfxSignals {
    readonly blast = new Signal<Blast>();
    /** The air claps together or bursts apart. It pushes and shakes like an explosion, but nothing burns and nobody is hurt. */
    readonly gust = new Signal<Blast>();
    /** Not every vehicle that dies tells how, some just explode. */
    readonly ruin = new Signal<Ruin>();
    readonly clatter = new Signal<Clatter>();
    /** Open water swings once and sends out waves. `height`: world units that it gives way within `radius`. */
    readonly ripple = new Signal<{ x: number; z: number; radius: number; height: number }>();
    /** Something fell into water. `size` 1 = a big splinter. */
    readonly splash = new Signal<Splash>();
    /** A weapon was reloaded. `heavy`: a gun breech instead of a magazine. */
    readonly reload = new Signal<{ x: number; y: number; z: number; heavy: boolean }>();
    /** A bolt from the sky, not from a weapon. `strength` 0 to 1. `isMade`: by a machine, it thunders when there is no weather as well. */
    readonly lightning = new Signal<{ x: number; z: number; strength: number; isMade?: boolean }>();
    /** `strength` 0 to 1. */
    readonly energy = new Signal<Place & { noise: EnergyNoise; strength: number }>();
    /** Something on the ground begins to burn for some seconds. `size` 1 = a tank. Oil and rubber smoke black. */
    readonly fire = new Signal<{ x: number; y: number; z: number; seconds: number; size: number; isOily?: boolean }>();
    readonly strike = new Signal<Strike>();
    readonly wound = new Signal<Wound>();
    readonly body = new Signal<BodyNoise>();
    /** A bolt or a ray burns the bare ground. `power` 1 to 4, `isBolt`: it runs on through the ground. */
    readonly scald = new Signal<{ x: number; y: number; z: number; power: number; isBolt: boolean }>();
    readonly shot = new Signal<Shot>();
    readonly downfall = new Signal<Downfall>();
    /** A hull or a building that is badly damaged groans. `size` 1 = a tank. */
    readonly creak = new Signal<{ x: number; y: number; z: number; size: number; fabric?: SmallFabric }>();
    /** Somebody welds or hammers at a damaged place. */
    readonly mend = new Signal<{ x: number; y: number; z: number; material: Material }>();
    /** Current runs through everything around a place: lights flicker. `radius` in world units. */
    readonly surge = new Signal<{ x: number; z: number; radius: number; seconds: number }>();
    /** Something that lives in the sea pulls a ship down. `hull`: from the space of the ship to the world, moves on with it. `seconds` until its last air is gone. */
    readonly founder = new Signal<{ x: number; z: number; hull: Matrix4; seconds: number }>();
    /** A bolt has gone into a tree of the match and killed it. `x` and `z`: where it went in. */
    readonly cleave = new Signal<{ tree: object; x: number; z: number }>();
    readonly farAction = new Signal<FarAction>();
    /** A heavy gun fired and shakes what hangs loose around it. `strength` 1 = like the explosion of a tank. */
    readonly shock = new Signal<{ x: number; y: number; z: number; strength: number }>();
    /** Radiation eats into something. `strength` 1 = a desolator poisons the land around him, less than that = drops, bodies. */
    readonly corrode = new Signal<{ x: number; y: number; z: number; strength: number }>();
    /** A charged coil at rest spits a small spark into the damp air. `size` 1 = a Tesla coil. */
    readonly sputter = new Signal<{ x: number; y: number; z: number; size: number }>();
    /** Something bright and loud that breaks nothing: whatever has wings flies up. `radius` in world units. */
    readonly fright = new Signal<{ x: number; z: number; radius: number }>();
    /** A rocket rises from its place: its fire hits the ground. `strength` 1 = one that carries a warhead as heavy as a man. */
    readonly launch = new Signal<{ x: number; y: number; z: number; strength: number }>();
    /** Somebody on the screen makes a step. */
    readonly step = new Signal<Footfall>();
    /** A unit on the screen drives or swims. Comes about five times a second as long as it moves. */
    readonly roll = new Signal<Rolling>();
    /** Something happens to a unit on the screen that drives over rough ground. */
    readonly jolt = new Signal<Jolt>();
    /** `strength` 0 to 1. */
    readonly iron = new Signal<Place & { kind: IronEvent; strength: number }>();
    readonly rock = new Signal<RockNote>();
    readonly rockShot = new Signal<RockShot>();
    /** The ground trembles without any explosion. `strength` 1 = as next to a tank that blows up. */
    readonly tremor = new Signal<{ x: number; y: number; z: number; strength: number; seconds: number }>();
    readonly ore = new Signal<OreEvent>();
    /** Somebody who lies dead at this place gets up as another one: his body is not needed any more. Whoever has had it says in `body` where it lay. */
    readonly wake = new Signal<WakeCall>();
    /** The helmet of a unit is broken and flies off, to where dx and dz point. */
    readonly unhelm = new Signal<{ unit: object; dx: number; dz: number }>();
    clear(): void {
        this.blast.clear();
        this.gust.clear();
        this.ruin.clear();
        this.clatter.clear();
        this.ripple.clear();
        this.splash.clear();
        this.reload.clear();
        this.lightning.clear();
        this.energy.clear();
        this.fire.clear();
        this.strike.clear();
        this.wound.clear();
        this.body.clear();
        this.scald.clear();
        this.shot.clear();
        this.downfall.clear();
        this.creak.clear();
        this.mend.clear();
        this.surge.clear();
        this.founder.clear();
        this.cleave.clear();
        this.farAction.clear();
        this.shock.clear();
        this.corrode.clear();
        this.sputter.clear();
        this.fright.clear();
        this.launch.clear();
        this.step.clear();
        this.roll.clear();
        this.jolt.clear();
        this.iron.clear();
        this.rock.clear();
        this.rockShot.clear();
        this.tremor.clear();
        this.ore.clear();
        this.wake.clear();
        this.unhelm.clear();
    }
}
/** A tornado: everything within `radius` world units is drawn to it. `strength` 0 to 1. */
export interface Whirl {
    readonly x: number;
    readonly z: number;
    readonly radius: number;
    readonly strength: number;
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
    /** 0 to 1, hail that falls right now. */
    hail: number;
    /** 0 to 1, ice on everything after freezing rain. */
    ice: number;
    /** 0 to 1, heat that lets the air above the ground waver. */
    heat: number;
    /** 0 to 1, how dry the ground has become. */
    parched: number;
    /** 0 to 1, how much of what lies loose the wind takes along. */
    gale: number;
    whirl?: Whirl;
    /** 0 to 1, how far a gust has built up at a place. */
    gustAt?: (x: number, z: number) => number;
    /** 0 to 1, share of the drops, flakes and hailstones that the player wants to see fall. All of them where nothing is given. */
    falling?: number;
    /** How soaked the ground is in the weather of the match. Undefined where every display makes a weather of its own. */
    soil?: MudClimate;
    /** Air that has run over dry ground leaves a swept place there, see `MarkMap.comb`. */
    comb?: (x: number, z: number, radius: number, strength: number, wayX: number, wayZ: number) => void;
}
