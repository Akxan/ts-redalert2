import type { IEvent } from "@/util/event";
import type * as THREE from "three";
import type { BoxedVar } from "@/util/BoxedVar";
import type { EventType } from "@/game/event/EventType";
import type { PixelFilter, QualityProfile, WeatherMode } from "@/performance/quality/VisualQuality";
import type { TheaterType } from "@/engine/TheaterType";
import type { AirField } from "../air/AirField";
import type { Traction } from "../traction/Traction";
import type { BodyPool } from "./BodyPool";
import type { DecalPool } from "./DecalPool";
import type { GroundMap, GroundModel } from "./GroundModel";
import type { GroundZeros } from "./GroundZeros";
import type { LampBatches } from "./LampLight";
import type { LightGrid, LightSource } from "./LightGrid";
import type { ModelPlaces } from "./ModelPlaces";
import type { OpenWater } from "./OpenWater";
import type { ParticlePool, Wind } from "./ParticlePool";
import type { PieceMaker } from "./pieces/PieceMaker";
import type { SceneScan } from "./SceneScan";
import type { SpriteBank } from "./SpriteBank";
import type { Terrain } from "./Terrain";
import type { VfxKit } from "./VfxKit";
import type { VfxPalette } from "./VfxPalette";
import type { VfxRandom } from "./VfxRandom";
import type { VfxSignals, WeatherState } from "./VfxSignals";
import type { LiveOreField } from "@/engine/view3d/ground/ore/LiveOreField";
import type { MatchWeather } from "../weather/WeatherDirector";
import type { ViewWindow } from "./ViewWindow";
import type { WeatherCovers } from "./WeatherCover";
import type { WeatherPose } from "./WeatherPose";
export interface VfxSettings {
    weather: BoxedVar<WeatherMode>;
    gore: BoxedVar<boolean>;
    screenShake: BoxedVar<boolean>;
    pixelFilter: BoxedVar<PixelFilter>;
}
/** What the effects need from the place they run in, a match or the test page. */
export interface VfxSource {
    map: GroundMap;
    theater: TheaterType;
    lighting: LightSource;
    /** `camera` and `viewport` of the world scene, and what it calls in every frame when the camera is where it will be. */
    scene: { camera: THREE.OrthographicCamera; viewport: { x: number; y: number; width: number; height: number }; onCameraUpdate?: IEvent<any, number> };
    /** Match speed, 2 is the usual one and almost 0 means paused. */
    speed: { readonly value: number };
    settings: VfxSettings;
    /** The weather that everybody in the match has. Without one the effects make their own, as `settings` wants it. */
    weather?: MatchWeather;
}
/** Tools shared by all effect modules. */
export interface VfxContext {
    readonly source: VfxSource;
    /** Never use the random source of the match. */
    readonly random: VfxRandom;
    readonly palette: VfxPalette;
    readonly sprites: SpriteBank;
    readonly ground: GroundModel;
    /** Gold and gems on the ground, see `OreField`. */
    readonly ore: LiveOreField;
    /** Craters, tracks, puddles, snow cover, blood. `ground` already contains its craters. */
    readonly terrain: Terrain;
    /** Blood and oil on rivers, lakes and the sea, and what floats there. */
    readonly water: OpenWater;
    readonly light: LightGrid;
    /** Whoever has a batch for pools of light tells it to this. */
    readonly lamps: LampBatches;
    readonly view: ViewWindow;
    /** World units per second. The weather sets it, particles with `wind` follow it. */
    readonly wind: Wind;
    /** All the air of the battlefield: gusts, tornado, rotors, explosions, engines, fires. Ask it for the wind at a place. */
    readonly air: AirField;
    readonly particles: ParticlePool;
    readonly bodies: BodyPool;
    readonly decals: DecalPool;
    /** The models of the 3D view that stand for things of the match, what the weather has left on them, and what cuts them into pieces. */
    readonly models: ModelPlaces;
    /** Only where models show it, everybody else reckons on their own. */
    covers?: WeatherCovers;
    readonly pieces: PieceMaker;
    /** How the units on the screen get on with the ground, by their id. The traffic module writes it, everyone may read it. */
    readonly traction: Map<number, Traction>;
    /** Ready-made sprites and particle types. */
    readonly kit: VfxKit;
    /** Messages between modules, so that they need not know each other. */
    readonly signals: VfxSignals;
    /** Where the strongest explosions hit, and what they do around that place. */
    readonly zeros: GroundZeros;
    readonly weather: WeatherState;
    /** How the weather bends and moves the units on the screen, by their id. */
    readonly weatherPoses: Map<number, WeatherPose>;
    /** Parent for meshes of a module. */
    readonly root: THREE.Object3D;
    readonly quality: QualityProfile;
    /** How many of `count` things to spawn on this device right now. */
    amount(count: number): number;
}
export interface VfxFrame {
    /** Seconds since the last frame at match speed, 0 while paused. */
    readonly dt: number;
    /** Sum of all `dt`. */
    readonly time: number;
    /** Real seconds since the last frame. */
    readonly realDt: number;
}
/** The match as effects may see it: look, do not touch. */
export interface VfxWorld {
    readonly game: any;
    readonly theater: any;
    readonly localPlayer: any;
    readonly renderer: any;
    readonly worldScene: any;
    readonly lighting: any;
    readonly lightingDirector: any;
    readonly renderableManager: any;
    readonly mapRenderable: any;
    /** Draws the explosions of the game, the effects tell it where. */
    readonly explosions?: any;
    readonly worldSound: any;
    readonly sound: any;
    readonly imageFinder: any;
    readonly palettes: any;
    readonly voxels: any;
    readonly voxelAnims: any;
    /** Units and buildings on the screen. */
    readonly scan: SceneScan;
    /** Subscribes to a match event. An error in the handler switches the module off, never the match. */
    on(type: EventType, handler: (event: any) => void): void;
    /** Wraps any other callback in the same way. After an error it answers `undefined`. */
    guard<T extends unknown[], R>(handler: (...args: T) => R): (...args: T) => R | undefined;
    /** Runs when the match view is closed. */
    onDispose(cleanup: () => void): void;
    /** False where the local player sees only shroud. */
    isRevealed(x: number, z: number): boolean;
}
export interface VfxModule {
    readonly name: string;
    /** Draw sprites, define types. Runs in a match and on the test page. */
    init(ctx: VfxContext): void;
    /** Subscribe to the events of a match. Not called on the test page. */
    connect?(world: VfxWorld): void;
    /**
     * For modules that make some of their meshes only when the match needs them: makes them all, hidden, so that the graphics card gets to
     * know their shaders behind the loading screen. They have to stay until the match is over. Not called without a loading screen.
     */
    rehearse?(): void;
    /**
     * Most matches never show it, or only after minutes: the loading screen does not wait for the shaders of what is still hidden then, see
     * `setLate`. Not for what draws into the surfaces of the ground and the things: Direct3D builds such shaders twice, the second time
     * when something is drawn, and that would be in the middle of the match.
     */
    readonly comesLate?: boolean;
    /** Runs in every frame, before particles and bodies move. */
    update?(frame: VfxFrame): void;
    /**
     * Moves small loose things. On a screen that is faster than 100 Hz they take turns, see `Turns`, and `frame` holds all the time since the last
     * one. Nothing that is large, that somebody watches or that clings to a unit belongs in here.
     */
    later?(frame: VfxFrame): void;
    /** After it in every frame: shows them on their way from the step before the last one to the last one. @param share 1 = all of it */
    between?(share: number): void;
    onQualityChange?(profile: QualityProfile): void;
    /** The graphics card has lost everything that lay on it: draw it anew. */
    onContextRestored?(): void;
    dispose?(): void;
}
